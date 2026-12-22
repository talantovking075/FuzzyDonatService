import { RECEIPT_MAX_AGE_MS } from '../config/constants.js';
import { SECRET_FIELDS } from '../config/secretFields.js';
import { adminOrderRows, secretReceivedRows } from '../keyboards/admin.keyboard.js';
import { orderStatusRows, secretRequestRows } from '../keyboards/user.keyboard.js';
import { logger } from '../utils/logger.js';
import { isBlockedByUser, messageOptions } from '../utils/telegram.js';
import { adminOrderText, customerOrderText } from '../utils/views.js';
import { findReusedProof, listUnnotifiedOrders, markAdminNotified } from './order.service.js';
import { markBlocked } from './user.service.js';

/** Messages the bot sends on its own. A delivery failure never breaks the action that caused it. */
export function createNotificationService({ telegram, adminId }) {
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

  /** Sends the receipt on its own, because a caption is too short for a whole order. */
  async function paymentProof(order) {
    const { fileId, kind } = order.paymentProof;
    const extra = { caption: `🧾 To‘lov cheki: ${order.orderNumber}` };
    try {
      if (kind === 'photo') await telegram.sendPhoto(adminId, fileId, extra);
      else await telegram.sendDocument(adminId, fileId, extra);
      return true;
    } catch (error) {
      logger.warn('Receipt was not delivered to the admin', { order: order.orderNumber, reason: error.message });
      return false;
    }
  }

  async function newOrder(order, user) {
    if (order.paymentProof && !(await paymentProof(order))) return;
    const reused = await findReusedProof(order);
    let warning = reused ? `\n\n🚨 <b>Diqqat:</b> aynan shu chek ${reused.orderNumber} buyurtmada ham yuborilgan!` : '';
    if (order.paymentProof?.submittedAt - order.createdAt > RECEIPT_MAX_AGE_MS) {
      warning += '\n\n⏰ <b>Diqqat:</b> chek buyurtmadan 2 kundan ko‘p vaqt o‘tib yuborildi.';
    }
    const text = `🔔 <b>YANGI BUYURTMA</b>\n\n${adminOrderText(order, user)}${warning}`;
    if (await send(adminId, text, adminOrderRows(order))) await markAdminNotified(order._id);
  }

  return {
    newOrder,
    paymentProof,
    admin: (text, rows) => send(adminId, text, rows),

    secretReceived: (order, key) =>
      send(adminId, `🔑 <b>${order.orderNumber}</b>: ${SECRET_FIELDS[key].label} keldi.`, secretReceivedRows(order, key)),

    /** Resolves to false if the customer could not be reached, like the next one. */
    secretRequested: (order, key) =>
      send(
        order.userId.telegramId,
        `🔑 <b>Buyurtma ${order.orderNumber}</b>\n\nAdmin buyurtmangizni bajarmoqda va sizdan <b>${SECRET_FIELDS[key].label}</b> kerak. Tugmani bosib kiriting 👇`,
        secretRequestRows(order, key),
      ),

    unbanned: (user) => send(user.telegramId, '✅ Siz blokdan chiqarildingiz. Botdan yana foydalanishingiz mumkin: /start'),

    orderStatusChanged: (order) =>
      send(
        order.userId.telegramId,
        `🔔 <b>Buyurtmangiz holati o‘zgardi</b>\n\n${customerOrderText(order)}`,
        orderStatusRows(order),
      ),

    /** Orders whose notification failed or was cut off by a restart. */
    async retryNewOrders() {
      for (const order of await listUnnotifiedOrders()) await newOrder(order, order.userId);
    },
  };
}
