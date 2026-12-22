import { emptyHistoryRows, historyRows, orderStatusRows } from '../keyboards/user.keyboard.js';
import { getCustomerOrder, listCustomerOrders } from '../services/order.service.js';
import { render } from '../utils/telegram.js';
import { customerOrderText } from '../utils/views.js';

export function registerHistoryHandlers(bot, { paymentProvider }) {
  bot.action(/^h:(\d{1,5})$/, async (ctx) => {
    const orders = await listCustomerOrders(ctx.user._id, Number(ctx.match[1]));
    if (orders.total === 0) {
      await render(ctx, '📦 <b>Mening buyurtmalarim</b>\n\nSizda hali buyurtma yo‘q.', emptyHistoryRows());
      return;
    }
    await render(
      ctx,
      `📦 <b>Mening buyurtmalarim</b>\n\nJami: ${orders.total}\nBatafsil ko‘rish uchun buyurtmani tanlang 👇`,
      historyRows(orders),
    );
  });

  bot.action(/^o:([a-f\d]{24})$/, async (ctx) => {
    const order = await getCustomerOrder(ctx.user._id, ctx.match[1]);
    await render(ctx, customerOrderText(order, paymentProvider), orderStatusRows(order));
  });
}
