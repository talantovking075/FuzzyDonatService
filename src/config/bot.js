import https from 'node:https';
import { Telegraf } from 'telegraf';
import { logger } from '../utils/logger.js';
import { inLanguage, t } from '../utils/i18n.js';

export const ALLOWED_UPDATES = ['message', 'callback_query', 'my_chat_member'];

export function createTelegraf(env) {
  const bot = new Telegraf(env.BOT_TOKEN, {
    telegram: {
      apiRoot: env.TELEGRAM_API_ROOT,
      // IPv4 only. With both address families Node.js gives each connection attempt just 250 ms, so on hosts
      // without IPv6 that are far from Telegram requests fail at random with an empty reason.
      agent: new https.Agent({ family: 4, keepAlive: true, keepAliveMsecs: 10_000 }),
    },
    handlerTimeout: 60_000,
  });

  // Telegraf silently retries when it cannot fetch updates; without this the logs would look healthy.
  const callApi = bot.telegram.callApi.bind(bot.telegram);
  bot.telegram.callApi = async (method, ...args) => {
    try {
      return await callApi(method, ...args);
    } catch (error) {
      if (method === 'getUpdates' && error.name === 'FetchError') {
        logger.warn('Telegram is unreachable, retrying', { code: error.code, reason: error.message });
      }
      throw error;
    }
  };
  return bot;
}

/** The "/" command menu. /admin is only shown to the Super Admin. */
export async function publishCommands(telegram, adminId) {
  const commands = [
    { command: 'start', description: 'Asosiy menyu' },
    { command: 'cancel', description: 'Joriy amalni bekor qilish' },
  ];
  await telegram.setMyCommands(commands);
  const russian = inLanguage('ru', () => commands.map(({ command, description }) => ({ command, description: t(description) })));
  await telegram.setMyCommands(russian, { language_code: 'ru' });
  await telegram.setMyCommands([...commands, { command: 'admin', description: 'Admin panel' }], {
    scope: { type: 'chat', chat_id: adminId },
  });
}

/** Points the chat menu button at the Mini App, so every user has a one-tap entry to the shop. With `chatId` only for that customer. */
export const setMenuButton = (telegram, url, chatId) =>
  telegram.setChatMenuButton({ ...(chatId && { chatId }), menuButton: { type: 'web_app', text: t`🛍 Do‘kon`, web_app: { url } } });
