import { randomBytes } from 'node:crypto';
import { adminBackRow, adminMenuRows, adminPagedRows, broadcastConfirmRows, cancelFormRow } from '../keyboards/admin.keyboard.js';
import { listAdminLogs } from '../services/admin-log.service.js';
import { getPaymentDetails } from '../services/payment/index.js';
import { countUnverified } from '../services/product.service.js';
import { listCustomers } from '../services/user.service.js';
import { AppError } from '../utils/AppError.js';
import { endConversation, getConversation, setConversation } from '../utils/conversation.js';
import { escapeHTML } from '../utils/escapeHTML.js';
import { formatDate } from '../utils/formatDate.js';
import { logger } from '../utils/logger.js';
import { render } from '../utils/telegram.js';
import { userLink } from '../utils/views.js';

const BROADCAST_FLOW = 'admin:broadcast';

const ACTION_LABEL = {
  'game.create': '➕ Kategoriya yaratildi',
  'game.update': '✏️ Kategoriya o‘zgartirildi',
  'game.delete': '🗑 Kategoriya o‘chirildi',
  'product.create': '➕ Mahsulot yaratildi',
  'product.update': '✏️ Mahsulot o‘zgartirildi',
  'product.price': '💰 Narx o‘zgartirildi',
  'product.verify_price': '✅ Narx tasdiqlandi',
  'product.delete': '🗑 Mahsulot o‘chirildi',
  'order.status': '🛒 Buyurtma holati o‘zgardi',
  'order.payment': '⚠️ To‘lov rad etildi',
  'order.secret_view': '🔑 Login ma’lumoti ko‘rildi',
  'setting.update': '⚙️ Sozlama o‘zgartirildi',
  'broadcast.start': '📢 Tarqatma boshlandi',
  'broadcast.completed': '📢 Tarqatma yakunlandi',
  'broadcast.interrupted': '⏸ Tarqatma to‘xtab qoldi',
  'broadcast.failed': '❌ Tarqatma amalga oshmadi',
};

function formatLogValue(value) {
  if (value === null || value === undefined) return '—';
  const text =
    typeof value === 'object'
      ? Object.entries(value)
          .map(([key, item]) => `${key}: ${item ?? '—'}`)
          .join(', ')
      : String(value);
  return escapeHTML(text.length > 120 ? `${text.slice(0, 120)}…` : text);
}

const formatLog = (log) =>
  `<b>${ACTION_LABEL[log.action] ?? escapeHTML(log.action)}</b>${log.targetLabel ? ` · ${escapeHTML(log.targetLabel)}` : ''}
${formatLogValue(log.oldValue)} → ${formatLogValue(log.newValue)}
🕒 ${formatDate(log.createdAt)} · 🆔 <code>${log.adminTelegramId}</code>`;

export async function showAdminMenu(ctx) {
  const unverified = await countUnverified();
  const warning =
    unverified > 0
      ? `\n\n⚠️ <b>${unverified} ta mahsulot narxi tekshirilmagan.</b>\nHaqiqiy savdodan oldin 📦 Mahsulotlar bo‘limida tasdiqlang.`
      : '';
  const demo = (await getPaymentDetails()) ? '' : '\n\n🧪 <b>DEMO rejim:</b> to‘lov qabul qilish uchun 💳 To‘lov ma’lumotlari bo‘limida kartani kiriting.';
  await render(ctx, `⚙️ <b>ADMIN PANEL</b>${warning}${demo}`, adminMenuRows());
}

export function registerAdminHandlers(bot, { env, flows, broadcaster }) {
  const adminId = env.ADMIN_TELEGRAM_ID;

  bot.command('admin', async (ctx) => {
    endConversation(ctx);
    await showAdminMenu(ctx);
  });
  bot.action('a', showAdminMenu);

  // "Cancel" of every admin form.
  bot.action('af:x', async (ctx) => {
    if (ctx.session) await ctx.answerCbQuery('❌ Bekor qilindi');
    endConversation(ctx);
    await showAdminMenu(ctx);
  });

  bot.action(/^a:u:(\d{1,5})$/, async (ctx) => {
    const customers = await listCustomers(adminId, Number(ctx.match[1]));
    const list = customers.items
      .map(
        ({ user, orderCount }) =>
          `${userLink(user)}${user.username ? ` · @${escapeHTML(user.username)}` : ''}${user.isBlocked ? ' · 🚫' : ''}
🆔 <code>${user.telegramId}</code> · 📦 ${orderCount} · 📅 ${formatDate(user.createdAt)}`,
      )
      .join('\n\n');
    await render(
      ctx,
      `👥 <b>Mijozlar</b> (${customers.total})\n\n${list || 'Hozircha mijozlar yo‘q.'}`,
      adminPagedRows('a:u', customers),
    );
  });

  bot.action(/^a:l:(\d{1,5})$/, async (ctx) => {
    const logs = await listAdminLogs(Number(ctx.match[1]));
    const list = logs.items.map(formatLog).join('\n\n');
    await render(ctx, `📜 <b>Amallar tarixi</b> (${logs.total})\n\n${list || 'Hozircha bo‘sh.'}`, adminPagedRows('a:l', logs));
  });

  bot.action('a:b', async (ctx) => {
    await render(
      ctx,
      `📢 <b>Xabar tarqatish</b>

Mijozlarga yuboriladigan xabarni shu yerga yuboring (matn, rasm, video…).
👥 Qabul qiluvchilar: <b>${await broadcaster.countRecipients()}</b>`,
      [cancelFormRow()],
    );
    setConversation(ctx, BROADCAST_FLOW, {});
  });

  flows.set(BROADCAST_FLOW, {
    anyMessage: true,
    async handle(ctx) {
      const messageId = ctx.message.message_id;
      try {
        await ctx.copyMessage(ctx.chat.id); // Preview, exactly as customers will see it.
      } catch (error) {
        logger.warn('Broadcast preview failed', { reason: error.message });
        throw new AppError('Bu turdagi xabarni tarqatib bo‘lmaydi. Boshqa xabar yuboring.');
      }
      const token = randomBytes(8).toString('hex');
      setConversation(ctx, BROADCAST_FLOW, { messageId, token });
      await render(
        ctx,
        `☝️ Mijozlar xabarni shunday ko‘radi.\n\n👥 Qabul qiluvchilar: <b>${await broadcaster.countRecipients()}</b>\n\nYuborilsinmi?`,
        broadcastConfirmRows(token),
      );
    },
  });

  const showStarted = (ctx, title, broadcast) =>
    render(ctx, `⏳ <b>${title}</b>\n\n👥 Jami: ${broadcast.total}\nYakunlangach, natijani yuboraman.`, [adminBackRow()]);

  bot.action(/^af:bc:([a-f\d]{16})$/, async (ctx) => {
    const data = getConversation(ctx, BROADCAST_FLOW);
    if (data?.token !== ctx.match[1]) throw new AppError('Bu tugma eskirgan. Xabarni qaytadan yuboring.');
    const broadcast = await broadcaster.start({
      fromChatId: ctx.chat.id,
      messageId: data.messageId,
      idempotencyKey: data.token,
    });
    endConversation(ctx);
    await showStarted(ctx, 'Xabar tarqatilmoqda', broadcast);
  });

  bot.action(/^a:b:res:([a-f\d]{24})$/, async (ctx) => {
    await showStarted(ctx, 'Tarqatma davom etmoqda', await broadcaster.resume(ctx.match[1]));
  });
}
