import { cancelFormRow } from '../keyboards/admin.keyboard.js';
import { btn } from '../keyboards/common.keyboard.js';
import { AppError } from '../utils/AppError.js';
import { logger } from '../utils/logger.js';
import { isBlockedByUser } from '../utils/telegram.js';
import { inLanguage, languageOf, t } from '../utils/i18n.js';

/** Every button press gets an answer, otherwise Telegram keeps showing a loading spinner. */
export const answerCallbacks = async (ctx, next) => {
  if (!ctx.callbackQuery) return next();
  const answer = ctx.answerCbQuery.bind(ctx);
  let answered = false;
  // An answer can fail only because the query is too old, which must not break the handler.
  ctx.answerCbQuery = async (...args) => {
    answered = true;
    return answer(...args).catch((error) => logger.warn('Callback query was not answered', { reason: error.message }));
  };
  try {
    return await next();
  } finally {
    if (!answered) await ctx.answerCbQuery();
  }
};

/** Shows expected problems to the user and lets them try the same step again. */
export const showAppErrors = async (ctx, next) => {
  try {
    await next();
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    if (ctx.callbackQuery) {
      await ctx.answerCbQuery(error.message, { show_alert: true });
      return;
    }
    const flow = ctx.session?.flow;
    const cancelRow = flow?.startsWith('admin:') ? cancelFormRow() : [btn(t`❌ Bekor qilish`, 'f:x')];
    await ctx.reply(`⚠️ ${error.message}`, flow ? { reply_markup: { inline_keyboard: [cancelRow] } } : undefined);
  }
};

/** Last resort: log the details, tell the user something neutral. */
export async function handleUnexpectedError(error, ctx) {
  if (isBlockedByUser(error)) {
    logger.info('User blocked the bot', { telegramId: ctx.from?.id });
    return;
  }
  logger.error(`Update ${ctx.update.update_id} (${ctx.updateType}) from ${ctx.from?.id} failed`, error);
  try {
    const text = inLanguage(languageOf(ctx.user), () => t`😔 Kutilmagan xatolik yuz berdi. Birozdan so‘ng qayta urinib ko‘ring.`);
    if (ctx.callbackQuery) await ctx.telegram.answerCbQuery(ctx.callbackQuery.id, text, { show_alert: true }).catch(() => {});
    if (ctx.chat?.type === 'private') await ctx.reply(text);
  } catch (replyError) {
    logger.warn('The user could not be informed about the error', { reason: replyError.message });
  }
}
