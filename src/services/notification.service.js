import { adminOrderRows } from '../keyboards/admin.keyboard.js';
import { orderStatusRows } from '../keyboards/user.keyboard.js';
import { logger } from '../utils/logger.js';
import { isBlockedByUser, messageOptions } from '../utils/telegram.js';
import { adminOrderText, customerOrderText } from '../utils/views.js';
import { listUnnotifiedOrders, markAdminNotified } from './order.service.js';
import { markBlocked } from './user.service.js';

/** Messages the bot sends on its own. A delivery failure never breaks the action that caused it. */
export function createNotificationService({ telegram, adminId, paymentProvider }) {
  async function send(chatId, text, rows) {
    try {
      await telegram.sendMessage(chatId, text, messageOptions(rows));
      return true;
    } catch (error) {
      if (isBlockedByUser(error)) await markBlocked(chatId).catch(() => {});
      logger.warn('Notification was not delivered', { chatId, reason: error.message });
      return false;
    }
  }

  async function newOrder(order, user) {
    const sent = await send(adminId, `🔔 <b>YANGI BUYURTMA</b>\n\n${adminOrderText(order, user)}`, adminOrderRows(order));
    if (sent) await markAdminNotified(order._id);
  }

  return {
    newOrder,
    admin: (text, rows) => send(adminId, text, rows),

    /** Resolves to false if the customer could not be reached. */
    orderStatusChanged: (order) =>
      send(
        order.userId.telegramId,
        `🔔 <b>Buyurtmangiz holati o‘zgardi</b>\n\n${customerOrderText(order, paymentProvider)}`,
        orderStatusRows(order),
      ),

    /** Orders whose notification failed or was cut off by a restart. */
    async retryNewOrders() {
      for (const order of await listUnnotifiedOrders()) await newOrder(order, order.userId);
    },
  };
}
