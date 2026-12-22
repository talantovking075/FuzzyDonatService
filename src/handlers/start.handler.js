import { backToMainRows, mainMenuRows, supportRows } from '../keyboards/user.keyboard.js';
import { getSetting } from '../services/setting.service.js';
import { findByTelegramId } from '../services/user.service.js';
import { endConversation } from '../utils/conversation.js';
import { escapeHTML } from '../utils/escapeHTML.js';
import { render } from '../utils/telegram.js';

const WELCOME = `⚡ <b>FUZZY PAY</b>

FUZZY PAY'ga xush kelibsiz!

Quyidan kerakli xizmatni tanlang 👇`;

const ABOUT = 'FUZZY PAY — o‘yinlar uchun donat va raqamli mahsulotlar do‘koni.';

export const showMainMenu = (ctx) => render(ctx, WELCOME, mainMenuRows());

export function registerStartHandlers(bot, { env }) {
  bot.start(async (ctx) => {
    endConversation(ctx);
    await showMainMenu(ctx);
  });

  bot.command('cancel', async (ctx) => {
    if (ctx.session) await ctx.reply('❌ Amal bekor qilindi.');
    endConversation(ctx);
    await showMainMenu(ctx);
  });

  bot.action('m', showMainMenu);

  bot.action('s', async (ctx) => {
    const admin = await findByTelegramId(env.ADMIN_TELEGRAM_ID);
    const link = admin?.username ? '' : `\n\n👤 <a href="tg://user?id=${env.ADMIN_TELEGRAM_ID}">Admin</a>`;
    await render(
      ctx,
      `📞 <b>Admin bilan aloqa</b>

Savol yoki muammo bo‘lsa, adminga yozing. Buyurtma bo‘yicha yozayotganda buyurtma raqamini ham yuboring (masalan, FZ-000001).${link}

🔒 Admin hech qachon parol yoki tasdiqlash kodini so‘ramaydi.`,
      supportRows(admin?.username),
    );
  });

  bot.action('i', async (ctx) => {
    await render(ctx, `ℹ️ <b>Biz haqimizda</b>\n\n${escapeHTML(await getSetting('about_text', ABOUT))}`, backToMainRows());
  });
}
