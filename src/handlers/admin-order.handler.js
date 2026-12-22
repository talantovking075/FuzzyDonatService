import { ORDER_STATUS_LABEL, ORDER_TRANSITIONS } from '../config/constants.js';
import { adminOrderRows, confirmRows, orderListRows, ordersMenuRows } from '../keyboards/admin.keyboard.js';
import { changeOrderStatus, countOrdersByStatus, getOrder, listOrders, rejectPayment } from '../services/order.service.js';
import { AppError } from '../utils/AppError.js';
import { render } from '../utils/telegram.js';
import { adminOrderText } from '../utils/views.js';

const STATUS = '(confirmed|processing|completed|cancelled)';

export function registerAdminOrderHandlers(bot, { env, notifier, secrets }) {
  const showOrder = (ctx, order, notice = '') =>
    render(ctx, notice + adminOrderText(order, order.userId), adminOrderRows(order));

  bot.action('a:o', async (ctx) => {
    await render(ctx, '🛒 <b>Buyurtmalar</b>\n\nQaysi buyurtmalarni ko‘rsatay?', ordersMenuRows(await countOrdersByStatus()));
  });

  bot.action(/^a:o:l:(all|pending|confirmed|processing|completed|cancelled):(\d{1,5})$/, async (ctx) => {
    const [, filter, page] = ctx.match;
    const orders = await listOrders(filter === 'all' ? null : filter, Number(page));
    const title = filter === 'all' ? '📋 Barcha buyurtmalar' : ORDER_STATUS_LABEL[filter];
    await render(ctx, `🛒 <b>${title}</b>\n\nJami: ${orders.total}`, orderListRows(filter, orders));
  });

  bot.action(/^a:o:v:([a-f\d]{24})$/, async (ctx) => showOrder(ctx, await getOrder(ctx.match[1])));

  bot.action(new RegExp(`^a:o:c:([a-f\\d]{24}):${STATUS}$`), async (ctx) => {
    const [, id, next] = ctx.match;
    const order = await getOrder(id);
    await render(
      ctx,
      `${adminOrderText(order, order.userId)}\n\n❓ Yangi holat: <b>${ORDER_STATUS_LABEL[next]}</b>. Buni ortga qaytarib bo‘lmaydi. Davom etilsinmi?`,
      confirmRows(`Ha: ${ORDER_STATUS_LABEL[next]}`, `a:o:s:${id}:${next}`, `a:o:v:${id}`),
    );
  });

  bot.action(/^a:o:r:([a-f\d]{24})$/, async (ctx) => {
    const order = await getOrder(ctx.match[1]);
    if (!order.paymentProof?.fileId) throw new AppError('Bu buyurtmada chek yo‘q.');
    if (!(await notifier.paymentProof(order))) throw new AppError('Chekni yuborib bo‘lmadi. Qayta urinib ko‘ring.');
  });

  /** Tells the customer about a change and shows the updated order. */
  async function announce(ctx, order) {
    const reached = await notifier.orderStatusChanged(order);
    await showOrder(ctx, order, reached ? '' : '⚠️ Holat saqlandi, lekin mijozga xabar yetib bormadi.\n\n');
  }

  bot.action(/^a:o:n:([a-f\d]{24})$/, async (ctx) => announce(ctx, await rejectPayment(ctx.match[1], env.ADMIN_TELEGRAM_ID)));

  bot.action(new RegExp(`^a:o:s:([a-f\\d]{24}):${STATUS}$`), async (ctx) => {
    const [, id, next] = ctx.match;
    const order = await changeOrderStatus(id, next, env.ADMIN_TELEGRAM_ID);
    if (ORDER_TRANSITIONS[next].length === 0) await secrets.hideMessages(order);
    await announce(ctx, order);
  });

  bot.action(/^a:o:k:([a-f\d]{24}):(\w+)$/, (ctx) => secrets.reveal(ctx.match[1], ctx.match[2]));

  bot.action(/^a:o:q:([a-f\d]{24}):(\w+)$/, async (ctx) => {
    const [, id, key] = ctx.match;
    if ((await getOrder(id)).userId?.bannedAt) throw new AppError('Mijoz bloklangan, u javob bera olmaydi. Avval blokdan chiqaring.');
    const reached = await notifier.secretRequested(await secrets.reset(id, key), key);
    if (!reached) throw new AppError('Mijozga xabar yetib bormadi: u botni bloklagan bo‘lishi mumkin.');
    await ctx.answerCbQuery('📩 Mijozdan so‘raldi. Kelganda xabar beraman.');
    await showOrder(ctx, await getOrder(id));
  });
}
