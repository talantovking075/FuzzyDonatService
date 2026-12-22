import { Telegraf } from 'telegraf';

export const ALLOWED_UPDATES = ['message', 'callback_query', 'my_chat_member'];

export function createTelegraf(env) {
  return new Telegraf(env.BOT_TOKEN, {
    telegram: { apiRoot: env.TELEGRAM_API_ROOT },
    handlerTimeout: 60_000,
  });
}

/** The "/" command menu. /admin is only shown to the Super Admin. */
export async function publishCommands(telegram, adminId) {
  const commands = [
    { command: 'start', description: 'Asosiy menyu' },
    { command: 'cancel', description: 'Joriy amalni bekor qilish' },
  ];
  await telegram.setMyCommands(commands);
  await telegram.setMyCommands([...commands, { command: 'admin', description: 'Admin panel' }], {
    scope: { type: 'chat', chat_id: adminId },
  });
}
