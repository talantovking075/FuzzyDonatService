import { SECRET_VISIBLE_MS } from '../config/constants.js';
import {
  canAskApproval,
  hasSecret,
  isApprovalOpen,
  isInWork,
  requestedSecrets,
  ROBLOX_CODES,
  TELEGRAM_CODES,
  SECRET_FIELDS,
  secretKeysOf,
  SECRETS_ACCEPTED,
} from '../config/secretFields.js';
import { Order } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { escapeHTML } from '../utils/escapeHTML.js';
import { logger } from '../utils/logger.js';
import { createSecretBox } from '../utils/secretBox.js';
import { logAdminAction } from './admin-log.service.js';
import { getCustomerOrder, getOrder } from './order.service.js';
import { t } from '../utils/i18n.js';

const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
const BANNED = 'Mijoz bloklangan, u javob bera olmaydi. Avval blokdan chiqaring.';
const UNREACHABLE = 'Mijozga xabar yetib bormadi: u botni bloklagan bo‘lishi mumkin.';
/** How long typed text is taken for the answer to a request; the button works longer. */
const REQUEST_FRESH_MS = 15 * 60 * 1000;
const contextOf = (orderId, key) => `${orderId}:${key}`;

export function createSecretService({ telegram, adminId, botToken, notifier }) {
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
      if (!value) throw new AppError(t(field.error));
      const order = await Order.findOne({ _id: orderId, userId, ...SECRETS_ACCEPTED });
      if (!order || !secretKeysOf(order).includes(key)) throw new AppError(t`Bu buyurtma uchun ma’lumot endi kerak emas.`);
      const entry = { key, data: box.seal(value, contextOf(orderId, key)), expiresAt: new Date(Date.now() + field.ttlMs) };
      const updated = await Order.findOneAndUpdate(
        // The status is checked again: a finished order must never get login data back.
        { _id: orderId, ...SECRETS_ACCEPTED },
        {
          $set: { secrets: [...order.secrets.filter((item) => item.key !== key), entry] },
          $pull: { secretRequests: { key } },
        },
        { returnDocument: 'after' },
      );
      if (!updated) throw new AppError(t`Bu buyurtma uchun ma’lumot endi kerak emas.`);
      return updated;
    },

    /** Shows the value to the admin in a message that deletes itself. Viewing is logged, the value is not. */
    async reveal(orderId, key) {
      const order = await getOrderInWork(orderId, key);
      const entry = order.secrets.find((item) => item.key === key);
      const value = hasSecret(order, key) ? box.open(entry.data, contextOf(orderId, key)) : null;
      if (value === null) throw new AppError('Ma’lumot yo‘q yoki muddati tugagan. Mijozdan qayta so‘rang.');
      const { label, ttlMs } = SECRET_FIELDS[key];
      const minutes = Math.floor((Date.now() - (entry.expiresAt - ttlMs)) / 60_000);
      const age = minutes < 1 ? 'hozirgina keldi' : `${minutes} daqiqa oldin keldi`;
      const message = await telegram.sendMessage(
        adminId,
        `🔑 ${order.orderNumber} · ${label}:\n<code>${escapeHTML(value)}</code>${SECRET_FIELDS[key].automatic ? '' : `\n🕒 ${age}`}\n\n⏱ Bu xabar ${SECRET_VISIBLE_MS / 60_000} daqiqadan keyin o‘chadi.`,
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

    /**
     * Returns the value to the admin panel (Mini App) over HTTPS, instead of a self-deleting chat message.
     * Same checks as reveal: the order must be in work and still hold the value. The view is logged; the value is not.
     */
    async peek(orderId, key) {
      const order = await getOrderInWork(orderId, key);
      const entry = order.secrets.find((item) => item.key === key);
      const value = hasSecret(order, key) ? box.open(entry.data, contextOf(orderId, key)) : null;
      if (value === null) throw new AppError('Ma’lumot yo‘q yoki muddati tugagan. Mijozdan qayta so‘rang.');
      const { label, ttlMs, automatic } = SECRET_FIELDS[key];
      const ageMinutes = Math.max(0, Math.floor((Date.now() - (entry.expiresAt - ttlMs)) / 60_000));
      await logAdminAction({ adminId, action: 'order.secret_view', targetType: 'Order', targetId: orderId, targetLabel: order.orderNumber, newValue: label });
      return { key, label, value, ageMinutes, automatic: Boolean(automatic) };
    },

    /** Asks the customer for a (new) value. The current one is only forgotten if the customer was reached. */
    async request(orderId, key) {
      const order = await getOrderInWork(orderId, key);
      if (order.userId?.bannedAt) throw new AppError(BANNED);
      const current = order.secrets.find((item) => item.key === key);
      // Stored before the message is sent, because the answer can arrive at once.
      // Roblox wants one kind of code at a time, so an earlier request for another kind is over.
      const replaced = ROBLOX_CODES.includes(key) ? ROBLOX_CODES : [key];
      const others = order.secretRequests.filter((item) => !replaced.includes(item.key));
      await Order.updateOne({ _id: orderId }, { $set: { secretRequests: [...others, { key, requestedAt: new Date() }] } });
      if (!(await notifier.secretRequested(order, key, Boolean(current)))) {
        await Order.updateOne({ _id: orderId }, { $pull: { secretRequests: { key } } });
        throw new AppError(UNREACHABLE);
      }
      if (current) await Order.updateOne({ _id: orderId }, { $pull: { secrets: { key, data: current.data } } });
    },

    /** One admin action asks the customer for the login code and the cloud password at once. */
    async requestTelegramLogin(orderId) {
      const order = await getOrderInWork(orderId, TELEGRAM_CODES[0]);
      if (order.userId?.bannedAt) throw new AppError(BANNED);
      const stored = order.secrets.filter((item) => TELEGRAM_CODES.includes(item.key));
      const others = order.secretRequests.filter((item) => !TELEGRAM_CODES.includes(item.key));
      const now = new Date();
      await Order.updateOne({ _id: orderId }, { $set: { secretRequests: [...others, ...TELEGRAM_CODES.map((key) => ({ key, requestedAt: now }))] } });
      if (!(await notifier.telegramLoginRequested(order))) {
        await Order.updateOne({ _id: orderId }, { $pull: { secretRequests: { key: { $in: TELEGRAM_CODES } } } });
        throw new AppError(UNREACHABLE);
      }
      // Any earlier values are dropped so the fresh code and password replace them.
      if (stored.length > 0) await Order.updateOne({ _id: orderId }, { $pull: { secrets: { key: { $in: TELEGRAM_CODES } } } });
    },

    /** What the admin is waiting for from this customer and `text` could be the answer to: [{ order, key }]. */
    async findRequested(userId, text) {
      const orders = await Order.find({ userId, 'secretRequests.0': { $exists: true }, ...SECRETS_ACCEPTED }).sort({ _id: -1 });
      const isFresh = (order, key) => {
        const { requestedAt } = order.secretRequests.find((item) => item.key === key);
        return Date.now() - requestedAt < Math.max(SECRET_FIELDS[key].ttlMs, REQUEST_FRESH_MS);
      };
      return orders.flatMap((order) =>
        requestedSecrets(order)
          .filter((key) => isFresh(order, key) && SECRET_FIELDS[key].parse(text))
          .map((key) => ({ order, key })),
      );
    },

    /** The customer has no such code. The admin is told once per request. */
    async reportMissing(userId, orderId, key) {
      const order = await getCustomerOrder(userId, orderId);
      if (!requestedSecrets(order).includes(key)) throw new AppError(t`Bu so‘rov eskirgan.`);
      const { modifiedCount } = await Order.updateOne(
        { _id: orderId, secretRequests: { $elemMatch: { key, missing: { $ne: true } } } },
        { $set: { 'secretRequests.$.missing': true } },
      );
      if (modifiedCount > 0) await notifier.secretMissing(order, key);
      return order;
    },

    /** Roblox's "Which experiences have you joined?": send the admin's screenshot, the customer picks 3. */
    async requestExperiences(orderId, photoFileId) {
      const order = await getOrder(orderId);
      if (!canAskApproval(order)) throw new AppError('Bu faqat bajarilayotgan Roblox buyurtmasida ishlaydi.');
      if (order.userId?.bannedAt) throw new AppError(BANNED);
      await Order.updateOne({ _id: orderId }, { $set: { experienceCheck: { requestedAt: new Date(), photoFileId, selected: [] } } });
      const fresh = await getOrder(orderId);
      if (!(await notifier.experienceRequested(fresh, photoFileId))) {
        await Order.updateOne({ _id: orderId }, { $unset: { experienceCheck: 1 } });
        throw new AppError(UNREACHABLE);
      }
    },

    async toggleExperience(userId, orderId, n) {
      const order = await getCustomerOrder(userId, orderId);
      if (!order.experienceCheck || order.experienceCheck.answeredAt) throw new AppError(t`Bu so‘rov eskirgan.`);
      const selected = order.experienceCheck.selected ?? [];
      if (!selected.includes(n) && selected.length >= 3) throw new AppError(t`Faqat 3 ta tanlang. Avval bittasini olib tashlang.`);
      const next = selected.includes(n) ? selected.filter((x) => x !== n) : [...selected, n];
      const updated = await Order.findOneAndUpdate(
        { _id: orderId, userId, 'experienceCheck.answeredAt': { $exists: false } },
        { $set: { 'experienceCheck.selected': next } },
        { returnDocument: 'after' },
      );
      if (!updated) throw new AppError(t`Bu so‘rov eskirgan.`);
      return updated;
    },

    async confirmExperience(userId, orderId) {
      const order = await getCustomerOrder(userId, orderId);
      if (!order.experienceCheck || order.experienceCheck.answeredAt) throw new AppError(t`Bu so‘rov eskirgan.`);
      const updated = await Order.findOneAndUpdate(
        { _id: orderId, userId, 'experienceCheck.answeredAt': { $exists: false }, 'experienceCheck.selected': { $size: 3 } },
        { $set: { 'experienceCheck.answeredAt': new Date() } },
        { returnDocument: 'after' },
      );
      if (!updated) throw new AppError(t`Avval aynan 3 ta o‘yinni tanlang.`);
      await notifier.experienceAnswered(updated);
      return updated;
    },

    /** Tells the customer that the admin is logging in now and that Roblox will ask them to approve it. */
    async requestApproval(orderId) {
      const order = await getOrder(orderId);
      if (!canAskApproval(order)) throw new AppError('Kirishni tasdiqlatish faqat bajarilayotgan Roblox buyurtmasida ishlaydi.');
      if (order.userId?.bannedAt) throw new AppError(BANNED);
      await Order.updateOne({ _id: orderId }, { $set: { loginApproval: { requestedAt: new Date() } } });
      if (!(await notifier.approvalRequested(order))) {
        await Order.updateOne({ _id: orderId }, { $unset: { loginApproval: 1 } });
        throw new AppError(UNREACHABLE);
      }
      await logAdminAction({ adminId, action: 'order.login_approval', targetType: 'Order', targetId: orderId, targetLabel: order.orderNumber });
    },

    /** Stores the customer's answer. The admin hears about each new answer once, however often it is tapped. */
    async answerApproval(userId, orderId, answer) {
      const order = await getCustomerOrder(userId, orderId);
      if (order.loginApproval?.answer === answer) return order;
      if (!isApprovalOpen(order)) throw new AppError(t`Bu so‘rov eskirgan. Kerak bo‘lsa, admin qayta so‘raydi.`);
      const updated = await Order.findOneAndUpdate(
        { _id: orderId, userId, 'loginApproval.requestedAt': order.loginApproval.requestedAt, ...SECRETS_ACCEPTED },
        { $set: { 'loginApproval.answer': answer } },
        { returnDocument: 'after' },
      );
      if (!updated) throw new AppError(t`Bu so‘rov eskirgan. Kerak bo‘lsa, admin qayta so‘raydi.`);
      await notifier.approvalAnswered(updated);
      return updated;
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
