import { fileURLToPath } from 'node:url';
import express from 'express';
import { createApiRouter } from './api/app.js';
import { createBot } from './bot.js';
import { ALLOWED_UPDATES, publishCommands, setMenuButton } from './config/bot.js';
import { connectDatabase, disconnectDatabase, isDatabaseReady } from './config/database.js';
import { loadEnv } from './config/env.js';
import { seed } from './seeds/initialProducts.js';
import { applyPaymentDetails } from './services/payment/index.js';
import { createPollingLock } from './services/polling-lock.service.js';
import { escapeHTML } from './utils/escapeHTML.js';
import { logger } from './utils/logger.js';
import { sleep } from './utils/sleep.js';

const PUBLIC_DIR = fileURLToPath(new URL('../public/', import.meta.url));

const SHUTDOWN_TIMEOUT_MS = 15_000;

const state = { telegramReady: false, polling: false, stopping: false };
let server;
let botApp;
let lock;
let pollingDone;

/**
 * The HTTP server: the health check (a new deployment is healthy even while it waits for the old one to stop
 * polling), the Mini App's signed API, and the Mini App's static files. The bot keeps working with or without it.
 */
function startWebServer(port, { bot, notifier, secrets, broadcaster }, env) {
  const app = express();
  app.disable('x-powered-by');
  app.get('/health', (req, res) => {
    const healthy = isDatabaseReady() && state.telegramReady && !state.stopping;
    res.status(healthy ? 200 : 503).json({
      status: healthy ? 'ok' : 'unavailable',
      database: isDatabaseReady() ? 'connected' : 'disconnected',
      bot: state.polling ? 'polling' : 'waiting',
      uptime: Math.round(process.uptime()),
    });
  });
  app.use('/api', createApiRouter({ env, telegram: bot.telegram, notifier, secrets, broadcaster }));
  // The Mini App front-end. index.html is served at "/" so WEBAPP_URL can point at the domain root.
  // No caching: the files are tiny and Telegram's in-app browser must always get the latest version.
  app.use(express.static(PUBLIC_DIR, { index: 'index.html', etag: true, setHeaders: (res) => res.setHeader('Cache-Control', 'no-cache') }));
  return new Promise((resolve, reject) => {
    server = app.listen(port, (error) => (error ? reject(error) : resolve()));
  });
}

/** Checks the token; retries while Telegram is unreachable, gives up at once if the token is wrong. */
async function connectTelegram(bot) {
  for (let attempt = 1; !state.stopping; attempt += 1) {
    try {
      bot.botInfo = await bot.telegram.getMe();
      state.telegramReady = true;
      return;
    } catch (error) {
      if ([401, 404].includes(error.response?.error_code)) throw new Error('Telegram rejected BOT_TOKEN');
      logger.error('Telegram is unreachable, retrying', error);
      await sleep(Math.min(attempt * 2000, 30_000));
    }
  }
}

/** Keeps long polling alive until shutdown. */
async function poll(bot) {
  while (!state.stopping) {
    try {
      const polling = bot.launch({ allowedUpdates: ALLOWED_UPDATES });
      state.polling = true;
      logger.info(`Bot @${bot.botInfo.username} is polling`);
      await polling;
    } catch (error) {
      const code = error.response?.error_code;
      if (code === 401) throw new Error('Telegram rejected BOT_TOKEN');
      if (code === 409) logger.error('Another program is using this BOT_TOKEN (409 Conflict), retrying');
      else logger.error('Polling stopped unexpectedly, restarting', error);
    }
    state.polling = false;
    if (!state.stopping) await sleep(5000);
  }
}

/** Returns false while Telegraf is still launching and cannot be stopped yet. */
function stopPolling(bot, reason) {
  try {
    bot.stop(reason);
    return true;
  } catch {
    return false;
  }
}

/** Fills an empty catalog, so the shop works without running the seed script by hand. */
async function prepareCatalog() {
  try {
    const { created, verified, total } = await seed();
    logger.info(`Catalog is ready: ${created} of ${total} products added, ${verified} prices confirmed`);
  } catch (error) {
    logger.error('The catalog could not be prepared', error);
  }
}

/** Returns the card details if the PAYMENT_DETAILS variable is new or was changed. */
async function preparePayment(raw) {
  try {
    const details = await applyPaymentDetails(raw);
    if (details) logger.info('Payment details were taken from PAYMENT_DETAILS');
    return details;
  } catch (error) {
    logger.error('PAYMENT_DETAILS could not be applied, the current payment details stay', error);
    return null;
  }
}

async function shutdown(reason, exitCode = 0) {
  if (state.stopping) return;
  state.stopping = true;
  logger.info(`Shutting down: ${reason}`);
  setTimeout(() => {
    logger.error('Shutdown took too long, forcing exit');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS).unref();

  try {
    server?.close();
    // Stops fetching updates; pollingDone resolves after running handlers finished and the offset is saved.
    while (state.polling && !stopPolling(botApp.bot, reason)) await sleep(100);
    await pollingDone?.catch(() => {});
    botApp?.secrets.stopCleanup();
    botApp?.notifier.stopRetrying();
    await botApp?.reminders.stop();
    await botApp?.broadcaster.stop();
    if (isDatabaseReady()) await lock?.release();
    await disconnectDatabase();
    logger.info('Shutdown complete');
  } catch (error) {
    logger.error('Error during shutdown', error);
  }
  process.exit(exitCode);
}

async function main() {
  const env = loadEnv();
  botApp = createBot(env);
  const { bot, notifier, broadcaster, reminders, secrets } = botApp;

  await startWebServer(env.PORT, botApp, env);
  logger.info(`HTTP server is listening on port ${env.PORT}${env.WEBAPP_URL ? ` (Mini App: ${env.WEBAPP_URL})` : ''}`);
  await connectDatabase(env.MONGODB_URI);
  await connectTelegram(bot);

  lock = createPollingLock();
  const acquired = await lock.acquire(() => state.stopping);
  if (!acquired || state.stopping) return;
  lock.keepAlive(() => shutdown('polling lock was taken over by another instance', 1));

  await prepareCatalog();
  const newPaymentDetails = await preparePayment(env.PAYMENT_DETAILS);
  if (state.stopping) return;
  pollingDone = poll(bot);
  pollingDone.catch((error) => {
    logger.error('Polling failed', error);
    shutdown('polling failed', 1);
  });

  reminders.start();

  // Not essential for serving customers, so failures are only logged.
  const followUps = [publishCommands(bot.telegram, env.ADMIN_TELEGRAM_ID), broadcaster.recover(), notifier.retryNewOrders().finally(() => notifier.startRetrying()), secrets.startCleanup()];
  // Makes the chat "menu" button open the Mini App for every user. BotFather can set the same URL by hand.
  if (env.WEBAPP_URL) followUps.push(setMenuButton(bot.telegram, env.WEBAPP_URL));
  if (newPaymentDetails) {
    // A changed card must never go unnoticed.
    followUps.push(notifier.admin(`💳 <b>To‘lov ma’lumotlari server sozlamasi orqali o‘zgartirildi</b>\n\nMijozlar endi shu kartaga to‘laydi:\n<code>${escapeHTML(newPaymentDetails)}</code>\n\nTekshiring. O‘zgartirish: /admin → 💳 To‘lov ma’lumotlari.`));
  }
  for (const result of await Promise.allSettled(followUps)) {
    if (result.status === 'rejected') logger.warn('Startup task failed', { reason: result.reason.message });
  }
}

process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (error) => {
  logger.error('Unhandled rejection', error);
  shutdown('unhandled rejection', 1);
});
process.on('uncaughtException', (error) => {
  logger.error('Uncaught exception', error);
  shutdown('uncaught exception', 1);
});

main().catch((error) => {
  logger.error('Startup failed', error);
  shutdown('startup failed', 1);
});
