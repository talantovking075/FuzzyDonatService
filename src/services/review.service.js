import { REVIEW_CHANNEL } from '../config/channels.js';
import { ORDER_STATUS, REVIEW_STATUS } from '../config/constants.js';
import { Order } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { logger } from '../utils/logger.js';
import { messageOptions } from '../utils/telegram.js';
import { paginate } from '../utils/paginate.js';
import { publicReviewText } from '../utils/views.js';
import { logAdminAction } from './admin-log.service.js';
import { getCustomerOrder, getOrder } from './order.service.js';
import { t } from '../utils/i18n.js';

const WITH_TEXT = { 'review.text': { $exists: true } };
const newestFirst = { 'review.createdAt': -1, _id: -1 };

/** Stores the stars. They can be changed until the customer has written something. */
export async function rateOrder(userId, orderId, rating) {
  const order = await Order.findOneAndUpdate(
    { _id: orderId, userId, status: ORDER_STATUS.COMPLETED, 'review.status': { $in: [null, REVIEW_STATUS.RATED] } },
    { $set: { review: { rating, status: REVIEW_STATUS.RATED, createdAt: new Date() } } },
    { returnDocument: 'after', runValidators: true },
  );
  if (order) return order;
  await getCustomerOrder(userId, orderId);
  throw new AppError(t`Bu buyurtma allaqachon baholangan yoki hali bajarilmagan.`);
}

export async function addReviewText(userId, orderId, { text, anonymous }) {
  const order = await Order.findOneAndUpdate(
    { _id: orderId, userId, 'review.status': REVIEW_STATUS.RATED },
    { $set: { 'review.text': text, 'review.anonymous': anonymous, 'review.status': REVIEW_STATUS.PENDING } },
    { returnDocument: 'after', runValidators: true },
  );
  if (!order) throw new AppError(t`Bu buyurtma uchun fikr allaqachon yuborilgan.`);
  return order;
}

/** The average counts every rating, not only the published ones. */
export async function getRating() {
  const [row] = await Order.aggregate([
    { $match: { 'review.createdAt': { $exists: true } } },
    { $group: { _id: null, average: { $avg: '$review.rating' }, count: { $sum: 1 } } },
  ]);
  return { average: row?.average ?? 0, count: row?.count ?? 0 };
}

export const listPublishedReviews = (page, size = 5) =>
  paginate(Order, { ...WITH_TEXT, 'review.status': REVIEW_STATUS.PUBLISHED }, { sort: newestFirst, page, size, populate: 'userId' });

export const listReviews = (page) => paginate(Order, WITH_TEXT, { sort: newestFirst, page });

async function setStatus(orderId, from, status, adminId, action) {
  const order = await Order.findOneAndUpdate(
    { _id: orderId, ...WITH_TEXT, 'review.status': { $in: from } },
    { $set: { 'review.status': status } },
    { returnDocument: 'before' },
  );
  if (!order) throw new AppError('Bu fikr holati allaqachon o‘zgargan.');
  await logAdminAction({ adminId, action, targetType: 'Order', targetId: orderId, targetLabel: order.orderNumber, oldValue: order.review.status, newValue: status });
  return order;
}

/** Shows the review in the bot and posts it to the channel. `posted` is false if the channel did not accept it. */
export async function publishReview({ telegram, botUsername, orderId, adminId }) {
  await setStatus(orderId, [REVIEW_STATUS.PENDING, REVIEW_STATUS.HIDDEN], REVIEW_STATUS.PUBLISHED, adminId, 'review.publish');
  const order = await getOrder(orderId);
  try {
    const rows = [[{ text: '🛍 Buyurtma berish', url: `https://t.me/${botUsername}` }]];
    const message = await telegram.sendMessage(`@${REVIEW_CHANNEL}`, publicReviewText(order), messageOptions(rows));
    await Order.updateOne({ _id: orderId }, { $set: { 'review.channelMessageId': message.message_id } });
    return { order, posted: true };
  } catch (error) {
    logger.warn('The review was not posted to the channel', { channel: REVIEW_CHANNEL, reason: error.message });
    return { order, posted: false };
  }
}

/** Takes the review out of the bot and, if Telegram still allows it, out of the channel. */
export async function hideReview({ telegram, orderId, adminId }) {
  const before = await setStatus(orderId, [REVIEW_STATUS.PENDING, REVIEW_STATUS.PUBLISHED], REVIEW_STATUS.HIDDEN, adminId, 'review.hide');
  const { channelMessageId } = before.review;
  const removed = !channelMessageId || (await telegram.deleteMessage(`@${REVIEW_CHANNEL}`, channelMessageId).then(() => true, () => false));
  await Order.updateOne({ _id: orderId }, { $unset: { 'review.channelMessageId': 1 } });
  return { order: await getOrder(orderId), removed };
}
