import { ORDER_STATUS_LABEL } from '../config/constants.js';
import { adminOrderRows, confirmRows, orderListRows, ordersMenuRows } from '../keyboards/admin.keyboard.js';
import { changeOrderStatus, countOrdersByStatus, getOrder, listOrders } from '../services/order.service.js';
import { render } from '../utils/telegram.js';
import { adminOrderText } from '../utils/views.js';

const STATUS = '(confirmed|processing|completed|cancelled)';

export function registerAdminOrderHandlers(bot, { env, notifier }) {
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

  bot.action(new RegExp(`^a:o:s:([a-f\\d]{24}):${STATUS}$`), async (ctx) => {
    const [, id, next] = ctx.match;
    const order = await changeOrderStatus(id, next, env.ADMIN_TELEGRAM_ID);
    const reached = await notifier.orderStatusChanged(order);
    await showOrder(ctx, order, reached ? '' : '⚠️ Holat saqlandi, lekin mijozga xabar yetib bormadi.\n\n');
  });
}
