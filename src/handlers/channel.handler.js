import { isAdmin } from '../middlewares/admin.middleware.js';
import { channelRows } from '../keyboards/user.keyboard.js';
import { checkSubscriptions, confirmChannels } from '../services/channel.service.js';
import { endConversation } from '../utils/conversation.js';
import { render } from '../utils/telegram.js';
import { showMainMenu } from './start.handler.js';

const showChannels = (ctx, channels) =>
  render(
    ctx,
    '📢 <b>Telegram kanallarimizga obuna bo‘ling</b>\n\nBotdan foydalanish uchun quyidagi kanallarga obuna bo‘ling, keyin <b>✅ Obuna bo‘ldim</b> tugmasini bosing 👇',
    channelRows(channels),
  );

// Only the ways into the shop. Open orders, receipts and codes keep working for everybody.
const opensShop = (ctx) => ['m', 'c'].includes(ctx.callbackQuery?.data) || /^\/start\b/.test(ctx.message?.text ?? '');

export function registerChannelHandlers(bot, { env }) {
  bot.use(async (ctx, next) => {
    if (!opensShop(ctx) || isAdmin(ctx, env.ADMIN_TELEGRAM_ID)) return next();
    const { missing, unknown } = await checkSubscriptions(ctx.telegram, ctx.from.id);
    const channels = ctx.user.channelsConfirmedAt ? missing : [...missing, ...unknown];
    if (channels.length === 0) return next();
    endConversation(ctx);
    return showChannels(ctx, channels);
  });

  bot.action('j', async (ctx) => {
    const { missing } = await checkSubscriptions(ctx.telegram, ctx.from.id);
    if (missing.length > 0) {
      await showChannels(ctx, missing);
      await ctx.answerCbQuery('❗️ Hali hamma kanallarga obuna bo‘lmadingiz.', { show_alert: true });
      return;
    }
    await confirmChannels(ctx.user._id);
    await showMainMenu(ctx);
  });
}
