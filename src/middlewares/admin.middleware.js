import { logger } from '../utils/logger.js';

export const isAdmin = (ctx, adminId) => ctx.from?.id === adminId;

/** Stops the update unless it comes from the Super Admin's numeric Telegram ID. */
export const adminOnly = (adminId) => async (ctx, next) => {
  if (isAdmin(ctx, adminId)) return next();
  logger.warn('Unauthorized admin access attempt', { telegramId: ctx.from?.id });
  if (ctx.callbackQuery) return ctx.answerCbQuery('⛔️ Ruxsat yo‘q.', { show_alert: true });
  return ctx.reply('⛔️ Sizda bu bo‘limga kirish huquqi yo‘q.');
};
