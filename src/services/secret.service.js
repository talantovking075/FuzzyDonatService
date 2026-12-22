import { SECRET_VISIBLE_MS } from '../config/constants.js';
import { hasSecret, isInWork, SECRET_FIELDS, secretKeysOf, SECRETS_ACCEPTED } from '../config/secretFields.js';
import { Order } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { escapeHTML } from '../utils/escapeHTML.js';
import { logger } from '../utils/logger.js';
import { createSecretBox } from '../utils/secretBox.js';
import { logAdminAction } from './admin-log.service.js';
import { getOrder } from './order.service.js';

const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
const contextOf = (orderId, key) => `${orderId}:${key}`;

export function createSecretService({ telegram, adminId, botToken }) {
  const box = createSecretBox(botToken);
  let timer = null;

  /** Removes messages with login data from the admin's chat. */
  async function hideMessages(order) {
    const ids = order.secretMessageIds ?? [];
    if (ids.length === 0) return;
    const results = await Promise.allSettled(ids.map((id) => telegram.deleteMessage(adminId, id)));
    // Without an answer from Telegram the message may still be there: it is tried again later.
    const done = ids.filter((_, i) => results[i].status === 'fulfilled' || results[i].reason.response?.error_code === 400);
    await Order.updateOne({ _id: order._id }, { $pull: { secretMessageIds: { $in: done } } });
  }

  async function getOrderInWork(orderId, key) {
    const order = await getOrder(orderId);
    if (!isInWork(order) || !secretKeysOf(order).includes(key)) {
      throw new AppError('Login ma’lumotlari faqat tasdiqlangan, hali tugamagan buyurtmada ishlatiladi.');
    }
    return order;
  }

  async function removeExpired() {
    const now = new Date();
    await Order.updateMany({ 'secrets.expiresAt': { $lte: now } }, { $pull: { secrets: { expiresAt: { $lte: now } } } });
  }

  return {
    hideMessages,

    /** Stores what the customer typed; replaces an earlier value. */
    async save(userId, orderId, key, raw) {
      const field = SECRET_FIELDS[key];
      const value = field.parse(raw);
      if (!value) throw new AppError(field.error);
      const order = await Order.findOne({ _id: orderId, userId, ...SECRETS_ACCEPTED });
      if (!order || !secretKeysOf(order).includes(key)) throw new AppError('Bu buyurtma uchun ma’lumot endi kerak emas.');
      const entry = { key, data: box.seal(value, contextOf(orderId, key)), expiresAt: new Date(Date.now() + field.ttlMs) };
      const updated = await Order.findOneAndUpdate(
        // The status is checked again: a finished order must never get login data back.
        { _id: orderId, ...SECRETS_ACCEPTED },
        { $set: { secrets: [...order.secrets.filter((item) => item.key !== key), entry] } },
        { returnDocument: 'after' },
      );
      if (!updated) throw new AppError('Bu buyurtma uchun ma’lumot endi kerak emas.');
      return updated;
    },

    /** Shows the value to the admin in a message that deletes itself. Viewing is logged, the value is not. */
    async reveal(orderId, key) {
      const order = await getOrderInWork(orderId, key);
      const entry = order.secrets.find((item) => item.key === key);
      const value = hasSecret(order, key) ? box.open(entry.data, contextOf(orderId, key)) : null;
      if (value === null) throw new AppError('Ma’lumot yo‘q yoki muddati tugagan. Mijozdan qayta so‘rang.');
      const { label } = SECRET_FIELDS[key];
      const message = await telegram.sendMessage(
        adminId,
        `🔑 ${order.orderNumber} · ${label}:\n<code>${escapeHTML(value)}</code>\n\n⏱ Bu xabar ${SECRET_VISIBLE_MS / 60_000} daqiqadan keyin o‘chadi.`,
        { parse_mode: 'HTML' },
      );
      // Remembered in the database, so it is also removed after a restart.
      await Order.updateOne({ _id: orderId }, { $push: { secretMessageIds: message.message_id } });
      setTimeout(() => {
        hideMessages({ _id: order._id, secretMessageIds: [message.message_id] }).catch((error) =>
          logger.warn('A message with login data was not removed yet', { reason: error.message }),
        );
      }, SECRET_VISIBLE_MS).unref();
      await logAdminAction({ adminId, action: 'order.secret_view', targetType: 'Order', targetId: orderId, targetLabel: order.orderNumber, newValue: label });
    },

    /** Forgets the current value and returns the order, so the customer can be asked for a new one. */
    async reset(orderId, key) {
      const order = await getOrderInWork(orderId, key);
      await Order.updateOne({ _id: orderId }, { $pull: { secrets: { key } } });
      return order;
    },

    async startCleanup() {
      const clean = () => removeExpired().catch((error) => logger.error('Expired login data could not be removed', error));
      timer = setInterval(clean, CLEANUP_INTERVAL_MS);
      await clean();
      for (const order of await Order.find({ 'secretMessageIds.0': { $exists: true } })) await hideMessages(order);
    },
    stopCleanup: () => clearInterval(timer),
  };
}
