import { createTelegraf } from './config/bot.js';
import { registerAdminHandlers } from './handlers/admin.handler.js';
import { registerAdminCustomerHandlers } from './handlers/admin-customer.handler.js';
import { registerAdminGameHandlers } from './handlers/admin-game.handler.js';
import { registerAdminOrderHandlers } from './handlers/admin-order.handler.js';
import { registerAdminPaymentHandlers } from './handlers/admin-payment.handler.js';
import { registerAdminProductHandlers } from './handlers/admin-product.handler.js';
import { registerAdminStatisticsHandlers } from './handlers/admin-statistics.handler.js';
import { registerCatalogHandlers } from './handlers/catalog.handler.js';
import { registerHistoryHandlers } from './handlers/history.handler.js';
import { registerOrderHandlers } from './handlers/order.handler.js';
import { registerPaymentHandlers } from './handlers/payment.handler.js';
import { registerProductHandlers } from './handlers/product.handler.js';
import { registerAdminReviewHandlers, registerReviewHandlers } from './handlers/review.handler.js';
import { registerAdminRulesHandlers, registerRulesHandlers } from './handlers/rules.handler.js';
import { registerSecretHandlers } from './handlers/secret.handler.js';
import { registerStartHandlers, showMainMenu } from './handlers/start.handler.js';
import { adminOnly, isAdmin } from './middlewares/admin.middleware.js';
import { answerCallbacks, handleUnexpectedError, showAppErrors } from './middlewares/error.middleware.js';
import { session } from './middlewares/session.middleware.js';
import { loadUser, oneAtATime, privateChatsOnly, rateLimit, rejectBanned, speakLanguage, trackBlocking } from './middlewares/user.middleware.js';
import { createBroadcastService } from './services/broadcast.service.js';
import { createNotificationService } from './services/notification.service.js';
import { createReminderService } from './services/reminder.service.js';
import { createSecretService } from './services/secret.service.js';
import { AppError } from './utils/AppError.js';
import { endConversation } from './utils/conversation.js';
import { inLanguage, t } from './utils/i18n.js';

/** Builds the bot with all handlers. Does not connect to anything yet. */
export function createBot(env) {
  const bot = createTelegraf(env);
  const adminId = env.ADMIN_TELEGRAM_ID;
  const notifier = createNotificationService({ telegram: bot.telegram, adminId });
  const broadcaster = createBroadcastService({ telegram: bot.telegram, adminId, notifier });
  // Conversation name -> { handle(ctx, text), anyMessage?, rawText? }. Names starting with "admin:" are admin-only.
  const flows = new Map();
  const secrets = createSecretService({ telegram: bot.telegram, adminId, botToken: env.BOT_TOKEN, notifier });
  const reminders = createReminderService({ notifier });
  const deps = { env, flows, notifier, broadcaster, secrets };

  bot.catch(handleUnexpectedError);
  // So keyboards can offer the Mini App button without threading env through every handler.
  bot.use((ctx, next) => ((ctx.webAppUrl = env.WEBAPP_URL || null), next()));
  bot.use(privateChatsOnly, rateLimit(adminId), oneAtATime(), trackBlocking, answerCallbacks, loadUser, speakLanguage, rejectBanned(adminId), session, showAppErrors);

  // Every admin command and button passes this guard before any admin handler can see it.
  bot.command('admin', adminOnly(adminId));
  bot.action(/^af?(:|$)/, adminOnly(adminId));

  registerStartHandlers(bot, deps);
  registerCatalogHandlers(bot, deps);
  registerProductHandlers(bot, deps);
  registerOrderHandlers(bot, deps);
  registerPaymentHandlers(bot, deps);
  registerSecretHandlers(bot, deps);
  registerHistoryHandlers(bot, deps);
  registerRulesHandlers(bot);
  registerReviewHandlers(bot, deps);
  registerAdminHandlers(bot, deps);
  registerAdminCustomerHandlers(bot, deps);
  registerAdminGameHandlers(bot, deps);
  registerAdminProductHandlers(bot, deps);
  registerAdminOrderHandlers(bot, deps);
  registerAdminStatisticsHandlers(bot, deps);
  registerAdminPaymentHandlers(bot, deps);
  registerAdminRulesHandlers(bot, deps);
  registerAdminReviewHandlers(bot, deps);

  bot.action('noop', () => {});
  bot.on('callback_query', () => {
    throw new AppError(t`Bu tugma eskirgan. /start buyrug‘ini yuboring.`);
  });

  bot.on('message', async (ctx) => {
    const text = ctx.message.text;
    const flowName = ctx.session?.flow;
    const flow = flows.get(flowName);
    if (!flow || (flowName.startsWith('admin:') && !isAdmin(ctx, adminId))) {
      endConversation(ctx);
      if (ctx.sessionExpired) await ctx.reply(t`⌛️ Oldingi amal muddati tugagan. Qaytadan boshlang.`);
      await showMainMenu(ctx);
      return;
    }
    if (text?.startsWith('/') && !flow.rawText) throw new AppError(t`Avval joriy amalni yakunlang yoki /cancel yuboring.`);
    if (!text && !flow.anyMessage) throw new AppError(t`Iltimos, matn yuboring.`);
    await (flowName.startsWith('admin:') ? inLanguage('uz', () => flow.handle(ctx, text)) : flow.handle(ctx, text));
  });

  return { bot, notifier, broadcaster, reminders, secrets };
}
