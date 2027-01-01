import { logger } from '../utils/logger.js';
import { inLanguage, t } from '../utils/i18n.js';

export const isAdmin = (ctx, adminId) => ctx.from?.id === adminId;

/** Stops the update unless it comes from the Super Admin's numeric Telegram ID. The admin panel is in Uzbek. */
export const adminOnly = (adminId) => async (ctx, next) => {
  if (isAdmin(ctx, adminId)) return inLanguage('uz', next);
  logger.warn('Unauthorized admin access attempt', { telegramId: ctx.from?.id });
  if (ctx.callbackQuery) return ctx.answerCbQuery(t`⛔️ Ruxsat yo‘q.`, { show_alert: true });
  return ctx.reply(t`⛔️ Sizda bu bo‘limga kirish huquqi yo‘q.`);
};
