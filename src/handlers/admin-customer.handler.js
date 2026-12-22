import { banConfirmRows, customerListRows, customerRows } from '../keyboards/admin.keyboard.js';
import { getCustomerSummary } from '../services/order.service.js';
import { countBanned, getCustomer, listCustomers, setBanned } from '../services/user.service.js';
import { AppError } from '../utils/AppError.js';
import { escapeHTML } from '../utils/escapeHTML.js';
import { formatDate } from '../utils/formatDate.js';
import { render } from '../utils/telegram.js';
import { userLink } from '../utils/views.js';

const nameOf = (user) => `${userLink(user)}${user.username ? ` · @${escapeHTML(user.username)}` : ''}`;
const marksOf = (user) => `${user.bannedAt ? ' · 🚫 bloklangan' : ''}${user.isBlocked ? ' · 🔕 botni to‘xtatgan' : ''}`;

export function registerAdminCustomerHandlers(bot, { env, notifier }) {
  const adminId = env.ADMIN_TELEGRAM_ID;

  // a:u:<page> lists everyone, a:u:b:<page> only banned customers.
  bot.action(/^a:u:(b:)?(\d{1,5})$/, async (ctx) => {
    const bannedOnly = Boolean(ctx.match[1]);
    const [customers, banned] = await Promise.all([listCustomers(adminId, Number(ctx.match[2]), bannedOnly), countBanned()]);
    const list = customers.items
      .map(
        ({ user, orderCount }) =>
          `${nameOf(user)}${marksOf(user)}
🆔 <code>${user.telegramId}</code> · 📦 ${orderCount} · 📅 ${formatDate(user.createdAt)}`,
      )
      .join('\n\n');
    await render(
      ctx,
      `${bannedOnly ? '🚫 <b>Bloklangan mijozlar</b>' : '👥 <b>Mijozlar</b>'} (${customers.total})\n\n${list || 'Hozircha hech kim yo‘q.'}`,
      customerListRows(customers, { bannedOnly, banned }),
    );
  });

  // The optional second ID is the order the admin came from.
  const action = (name) => new RegExp(`^a:c:${name}:([a-f\\d]{24})(?::([a-f\\d]{24}))?$`);

  async function showCustomer(ctx, user, orderId, notice = '') {
    const { total, open, completed } = await getCustomerSummary(user._id);
    await render(
      ctx,
      `${notice}👤 <b>Mijoz</b>

${nameOf(user)}${marksOf(user)}
🆔 <code>${user.telegramId}</code>
📅 Ro‘yxatdan o‘tgan: ${formatDate(user.createdAt)}
📦 Buyurtmalar: ${total} · ⏳ ochiq: ${open} · 🎉 bajarilgan: ${completed}${user.bannedAt ? `\n🚫 Bloklangan: ${formatDate(user.bannedAt)}` : ''}`,
      customerRows(user, orderId),
    );
  }

  bot.action(action('v'), async (ctx) => showCustomer(ctx, await getCustomer(ctx.match[1]), ctx.match[2]));

  bot.action(action('b'), async (ctx) => {
    const [, id, orderId] = ctx.match;
    const user = await getCustomer(id);
    if (user.telegramId === adminId) throw new AppError('O‘zingizni bloklab bo‘lmaydi.');
    const { open } = await getCustomerSummary(user._id);
    await render(
      ctx,
      `🚫 <b>Mijoz bloklansinmi?</b>

${nameOf(user)}
🆔 <code>${user.telegramId}</code>

U botdan foydalana olmaydi va tarqatma xabarlarni olmaydi. Istagan payt blokdan chiqarasiz.${
        open > 0 ? `\n\n⚠️ Ochiq buyurtmalari: <b>${open}</b>. Ular o‘zi bekor bo‘lmaydi, ularni alohida yakunlang yoki bekor qiling.` : ''
      }`,
      banConfirmRows(user, orderId),
    );
  });

  bot.action(action('B'), async (ctx) => {
    await showCustomer(ctx, await setBanned(ctx.match[1], true, adminId), ctx.match[2], '✅ Mijoz bloklandi.\n\n');
  });

  bot.action(action('U'), async (ctx) => {
    const user = await setBanned(ctx.match[1], false, adminId);
    const reached = await notifier.unbanned(user);
    await showCustomer(ctx, user, ctx.match[2], `✅ Mijoz blokdan chiqarildi${reached ? ', unga xabar yuborildi' : ''}.\n\n`);
  });
}
