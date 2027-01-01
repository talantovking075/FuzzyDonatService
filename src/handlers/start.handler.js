import { setMenuButton, translateChat } from '../config/bot.js';
import { backToMainRows, channelRows, mainMenuRows, profileRows, supportRows } from '../keyboards/user.keyboard.js';
import { getCustomerSummary } from '../services/order.service.js';
import { getSetting } from '../services/setting.service.js';
import { findByTelegramId, setLanguage } from '../services/user.service.js';
import { endConversation } from '../utils/conversation.js';
import { escapeHTML } from '../utils/escapeHTML.js';
import { formatDate } from '../utils/formatDate.js';
import { removePressedMessage, render } from '../utils/telegram.js';
import { createPhoto } from '../utils/photo.js';
import { inLanguage, LANGUAGES, languageOf, t } from '../utils/i18n.js';

const welcomeText = (name) => t`👋 <b>Xush kelibsiz${name ? ', ' + escapeHTML(name) : ''}!</b>

<b>FUZZY PAY</b> — Donat Servis sizga o‘z xizmatlarini taqdim etadi!

💎 Brawl Stars Gems
💰 PUBG Mobile UC
👾 Roblox Robux
🔫 Standoff 2 Gold
🎮 Steam
⭐ Telegram Stars va Premium

Arzon narxlar, sifatli va ishonchli xizmat.

⚡ Bir nechta mahsulotni bitta savatda buyurtma qiling
⚡ Buyurtma holatini botda kuzatib boring
⚡ Login ma’lumotlari shifrlanadi va buyurtma tugagach o‘chiriladi

🛍 Pastdagi tugmani bosing va boshlang 👇`;

const welcomePhoto = createPhoto('welcome.jpg');

const ABOUT = 'FUZZY PAY — o‘yinlar uchun donat va raqamli mahsulotlar do‘koni.';

export async function showMainMenu(ctx) {
  const text = welcomeText(ctx.from.first_name);
  const rows = mainMenuRows(ctx.me, ctx.webAppUrl, languageOf(ctx.user));
  if (!(await welcomePhoto.send(ctx.telegram, ctx.chat.id, text, rows))) {
    await render(ctx, text, rows);
    return;
  }
  if (ctx.callbackQuery) await removePressedMessage(ctx);
}

/** The shop button next to the text field. Only a label, so a failure does not matter. */
const translateMenuButton = async (ctx) => ctx.webAppUrl && setMenuButton(ctx.telegram, ctx.webAppUrl, ctx.chat.id).catch(() => {});

export function registerStartHandlers(bot, { env }) {
  bot.start(async (ctx) => {
    endConversation(ctx);
    await showMainMenu(ctx);
    if (languageOf(ctx.user) !== 'uz') await translateMenuButton(ctx);
  });

  bot.action(new RegExp(`^l:(${LANGUAGES.join('|')})$`), async (ctx) => {
    ctx.user = await setLanguage(ctx.user._id, ctx.match[1]);
    await inLanguage(ctx.user.language, async () => {
      await showMainMenu(ctx);
      await translateChat(ctx.telegram, env, ctx.chat.id);
    });
  });

  bot.command('cancel', async (ctx) => {
    if (ctx.session) await ctx.reply(t`❌ Amal bekor qilindi.`);
    endConversation(ctx);
    await showMainMenu(ctx);
  });

  bot.action('m', showMainMenu);

  bot.action('u', async (ctx) => {
    const { total, open, completed } = await getCustomerSummary(ctx.user._id);
    const username = ctx.user.username ? `\n🔗 Username: @${escapeHTML(ctx.user.username)}` : '';
    await render(
      ctx,
      t`👤 <b>Profil</b>

🙋 Ism: <b>${escapeHTML(ctx.user.firstName)}</b>${username}
🆔 Telegram ID: <code>${ctx.user.telegramId}</code>
📅 Ro‘yxatdan o‘tgan: ${formatDate(ctx.user.createdAt)}

📦 Jami buyurtmalar: <b>${total}</b>
⏳ Jarayonda: <b>${open}</b>
🎉 Bajarilgan: <b>${completed}</b>`,
      profileRows(),
    );
  });

  bot.action('s', async (ctx) => {
    const admin = await findByTelegramId(env.ADMIN_TELEGRAM_ID);
    const link = admin?.username ? '' : `\n\n👤 <a href="tg://user?id=${env.ADMIN_TELEGRAM_ID}">${t`Admin`}</a>`;
    await render(
      ctx,
      t`📞 <b>Admin bilan aloqa</b>

Savol yoki muammo bo‘lsa, adminga yozing. Buyurtma bo‘yicha yozayotganda buyurtma raqamini ham yuboring (masalan, FZ-000001).${link}

🔒 Parol yoki kodni faqat buyurtma ichida, shu bot so‘raganda kiriting. Chatda so‘ragan odamga, o‘zini admin desa ham, yubormang.`,
      supportRows(admin?.username),
    );
  });

  bot.action('j', async (ctx) => {
    await render(ctx, t`📢 <b>Kanallarimiz</b>\n\nYangiliklar va aksiyalarni o‘tkazib yubormaslik uchun obuna bo‘ling 👇`, channelRows());
  });

  bot.action('i', async (ctx) => {
    await render(ctx, `${t`ℹ️ <b>Biz haqimizda</b>`}\n\n${escapeHTML(t(await getSetting('about_text', ABOUT)))}`, backToMainRows());
  });
}
