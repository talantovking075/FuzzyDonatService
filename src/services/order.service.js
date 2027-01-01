import { CURRENCY, MAX_OPEN_ORDERS, ORDER_STATUS, ORDER_TRANSITIONS, PAYMENT_STATUS, REMINDERS } from '../config/constants.js';
import { CUSTOMER_FIELDS, parseCustomerField } from '../config/customerFields.js';
import { Order } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { isDuplicateKey, withTransaction } from '../utils/database.js';
import { generateOrderNumber } from '../utils/generateOrderNumber.js';
import { paginate } from '../utils/paginate.js';
import { logAdminAction } from './admin-log.service.js';
import { resolveLines } from './product.service.js';
import { t } from '../utils/i18n.js';

const OPEN_STATUSES = [ORDER_STATUS.PENDING, ORDER_STATUS.CONFIRMED, ORDER_STATUS.PROCESSING];
/** A finished order keeps what was bought and the price; all account data is erased. */
const ERASED = { customerInfo: [], secrets: [], secretRequests: [] };
const newestFirst = { createdAt: -1, _id: -1 };

/** Every piece of information the ordered products need, each asked only once. */
export const requiredFieldsOf = (lines) => [...new Set(lines.flatMap(({ product }) => product.requiredFields))];

/** Re-validates every field on the server, whatever the conversation contained. */
export const buildCustomerInfo = (requiredFields, answers) =>
  requiredFields.map((key) => ({
    key,
    label: CUSTOMER_FIELDS[key].label,
    value: parseCustomerField(key, answers[key]),
  }));

export const toOrderItems = (lines) =>
  lines.map(({ product, game, quantity }) => ({
    productId: product._id,
    gameName: game.name,
    productName: product.name,
    amount: product.amount,
    price: product.price,
    quantity,
  }));

export const totalOf = (items) => items.reduce((sum, { price, quantity }) => sum + price * quantity, 0);

/** Identifies exactly what the customer saw on the confirmation screen, including every single price. */
export const offerOf = (lines) => lines.map(({ product, quantity }) => `${product.id}:${quantity}:${product.price}`).join('|');

function orderTitle([first, ...others]) {
  const quantity = first.quantity > 1 ? ` ×${first.quantity}` : '';
  return `${first.productName}${quantity}${others.length > 0 ? ` +${others.length}` : ''}`;
}

export const findByIdempotencyKey = (userId, idempotencyKey) => Order.findOne({ userId, idempotencyKey });

/** Order lines from current database values; fails if anything is not sold any more. */
export async function getOrderLines(items) {
  const lines = await resolveLines(items);
  if (lines.length === 0 || lines.length !== items.length) {
    throw new AppError(t`Tanlangan mahsulotlardan biri endi sotuvda yo‘q. 🧺 Savatni qaytadan oching.`);
  }
  return lines;
}

/**
 * Creates the order from current database values. `shownOffer` is only compared: if anything changed
 * since the customer saw it, nothing is created and { changed: true } is returned.
 */
export async function createOrder({ user, items, shownOffer, answers, idempotencyKey, paymentProvider }) {
  const existing = await findByIdempotencyKey(user._id, idempotencyKey);
  if (existing) return { order: existing, created: false };

  const lines = await getOrderLines(items);
  if (offerOf(lines) !== shownOffer) return { changed: true, created: false };
  const customerInfo = buildCustomerInfo(requiredFieldsOf(lines), answers);
  const orderItems = toOrderItems(lines);

  const openOrders = await Order.countDocuments({ userId: user._id, status: { $in: OPEN_STATUSES } });
  if (openOrders >= MAX_OPEN_ORDERS) {
    throw new AppError(t`Sizda ${openOrders} ta yakunlanmagan buyurtma bor. Avval ularni yakunlang yoki bekor qiling.`);
  }

  for (let attempt = 1; ; attempt += 1) {
    try {
      const order = await Order.create({
        orderNumber: await generateOrderNumber(),
        userId: user._id,
        items: orderItems,
        productNameSnapshot: orderTitle(orderItems),
        priceSnapshot: totalOf(orderItems),
        currency: CURRENCY,
        customerInfo,
        paymentProvider: paymentProvider.name,
        paymentStatus: paymentProvider.initialStatus,
        ...(paymentProvider.initialStatus === PAYMENT_STATUS.AWAITING && { awaitingSince: new Date() }),
        idempotencyKey,
        // An unpaid order does not concern the admin yet; they are told once the receipt arrives.
        adminNotified: paymentProvider.initialStatus === PAYMENT_STATUS.AWAITING,
      });
      return { order, created: true };
    } catch (error) {
      if (isDuplicateKey(error, 'idempotencyKey')) {
        return { order: await findByIdempotencyKey(user._id, idempotencyKey), created: false };
      }
      // Only possible if the counter in the settings collection was reset by hand.
      if (!isDuplicateKey(error, 'orderNumber') || attempt >= 5) throw error;
    }
  }
}

const UNPAID = { status: ORDER_STATUS.PENDING, paymentStatus: { $in: [PAYMENT_STATUS.AWAITING, PAYMENT_STATUS.FAILED] } };

export const isUnpaid = (order) =>
  order.status === UNPAID.status && UNPAID.paymentStatus.$in.includes(order.paymentStatus);

export const listUnpaidOrders = (userId) => Order.find({ userId, ...UNPAID }).sort(newestFirst);

export async function submitPaymentProof(userId, orderId, proof) {
  const order = await Order.findOneAndUpdate(
    { _id: orderId, userId, ...UNPAID },
    { $set: { paymentStatus: PAYMENT_STATUS.REVIEW, paymentProof: { ...proof, submittedAt: new Date() }, adminNotified: false }, $unset: { reviewRemindedAt: 1 } },
    { runValidators: true, returnDocument: 'after' },
  );
  if (!order) throw new AppError(t`Bu buyurtma uchun chek kutilmayapti. 📦 Mening buyurtmalarim bo‘limini tekshiring.`);
  return order;
}

/** The order whose receipt was the first picture of this album, if any. */
export const findOrderByAlbum = (userId, mediaGroupId) => Order.findOne({ userId, 'paymentProof.mediaGroupId': mediaGroupId });

/** Another order that was submitted with the very same picture, if any. */
export const findReusedProof = (order) =>
  order.paymentProof &&
  Order.findOne({ _id: { $ne: order._id }, 'paymentProof.fileUniqueId': order.paymentProof.fileUniqueId });

export async function cancelUnpaidOrder(userId, orderId) {
  const order = await Order.findOneAndUpdate(
    { _id: orderId, userId, ...UNPAID },
    { $set: { status: ORDER_STATUS.CANCELLED, ...ERASED } },
    { returnDocument: 'after', overwriteImmutable: true },
  );
  if (!order) throw new AppError(t`Bu buyurtmani endi bekor qilib bo‘lmaydi. Adminga yozing.`);
  return order;
}

const unpaidSince = (time) => ({ $or: [{ awaitingSince: { $lte: time } }, { awaitingSince: null, createdAt: { $lte: time } }] });
const ago = (ms) => new Date(Date.now() - ms);

export const listUnpaidToRemind = () =>
  Order.find({ ...UNPAID, unpaidRemindedAt: null, ...unpaidSince(ago(REMINDERS.unpaidMs)) }).sort({ _id: 1 }).populate('userId');

export const markUnpaidReminded = (id) => Order.updateOne({ _id: id }, { $set: { unpaidRemindedAt: new Date() } });

/** Cancels unpaid orders whose time is over and returns them. A receipt that arrives at the same moment wins or loses as a whole. */
export async function expireUnpaidOrders() {
  const due = { ...UNPAID, unpaidRemindedAt: { $lte: ago(REMINDERS.graceMs) }, ...unpaidSince(ago(REMINDERS.cancelMs)) };
  const expired = [];
  for (const { _id } of await Order.find(due, '_id')) {
    const order = await Order.findOneAndUpdate(
      { _id, ...due },
      { $set: { status: ORDER_STATUS.CANCELLED, expiredAt: new Date(), ...ERASED } },
      { returnDocument: 'after', overwriteImmutable: true },
    ).populate('userId');
    if (order) expired.push(order);
  }
  return expired;
}

/** Receipts the admin has been told about but has not looked at. */
export const listReceiptsToRemind = () =>
  Order.find({
    status: ORDER_STATUS.PENDING,
    paymentStatus: PAYMENT_STATUS.REVIEW,
    adminNotified: true,
    reviewRemindedAt: null,
    'paymentProof.submittedAt': { $lte: ago(REMINDERS.reviewMs) },
  }).sort({ 'paymentProof.submittedAt': 1 });

export const markReceiptsReminded = (orders) =>
  Order.updateMany({ _id: { $in: orders.map((order) => order._id) } }, { $set: { reviewRemindedAt: new Date() } });

/** The admin did not find the money: the customer may send another receipt. */
export async function rejectPayment(id, adminId) {
  await withTransaction(async (session) => {
    const order = await Order.findOneAndUpdate(
      { _id: id, status: ORDER_STATUS.PENDING, paymentStatus: PAYMENT_STATUS.REVIEW },
      { $set: { paymentStatus: PAYMENT_STATUS.FAILED, awaitingSince: new Date() }, $unset: { unpaidRemindedAt: 1 } },
      { session },
    );
    if (!order) throw new AppError('Buyurtma holati allaqachon o‘zgargan.');
    await logAdminAction(
      { adminId, action: 'order.payment', targetType: 'Order', targetId: id, targetLabel: order.orderNumber, oldValue: PAYMENT_STATUS.REVIEW, newValue: PAYMENT_STATUS.FAILED },
      session,
    );
  });
  return getOrder(id);
}

export const listCustomerOrders = (userId, page) => paginate(Order, { userId }, { sort: newestFirst, page });

export async function getCustomerSummary(userId) {
  const count = (filter) => Order.countDocuments({ userId, ...filter });
  const [total, open, completed] = await Promise.all([
    count({}),
    count({ status: { $in: OPEN_STATUSES } }),
    count({ status: ORDER_STATUS.COMPLETED }),
  ]);
  return { total, open, completed };
}

export async function getCustomerOrder(userId, orderId) {
  const order = await Order.findOne({ _id: orderId, userId });
  if (!order) throw new AppError(t`Buyurtma topilmadi.`);
  return order;
}

export const listOrders = (status, page) =>
  paginate(Order, status ? { status } : {}, { sort: newestFirst, page });

export async function countOrdersByStatus() {
  const rows = await Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]);
  return Object.fromEntries(rows.map(({ _id, count }) => [_id, count]));
}

/** What clearing all orders would remove. `paid` are unfinished orders whose customer paid or sent a receipt. */
export async function getClearSummary() {
  const unfinished = { status: { $in: OPEN_STATUSES } };
  const [total, open, paid] = await Promise.all([
    Order.countDocuments(),
    Order.countDocuments(unfinished),
    Order.countDocuments({ ...unfinished, paymentStatus: { $in: [PAYMENT_STATUS.PAID, PAYMENT_STATUS.REVIEW] } }),
  ]);
  return { total, open, paid };
}

export const listOrdersWithSecretMessages = () => Order.find({ 'secretMessageIds.0': { $exists: true } });

/**
 * Deletes every order for good, with everything stored in it (account data, receipts, reviews). Nothing else is touched;
 * the order counter goes on, so a new order never gets the number of a deleted one. `expected` is the number the admin
 * confirmed: if an order arrived since then, nothing is deleted.
 */
export async function clearOrders(expected, adminId) {
  return withTransaction(async (session) => {
    const { deletedCount } = await Order.deleteMany({}, { session });
    if (deletedCount !== expected) throw new AppError('Buyurtmalar soni o‘zgardi, hech narsa o‘chirilmadi. Qaytadan tekshiring.');
    await logAdminAction(
      { adminId, action: 'order.clear', targetType: 'Order', targetId: 'all', targetLabel: 'Barcha buyurtmalar', oldValue: deletedCount, newValue: 0 },
      session,
    );
    return deletedCount;
  });
}

export async function getOrder(id) {
  const order = await Order.findById(id).populate('userId');
  if (!order) throw new AppError(t`Buyurtma topilmadi.`);
  return order;
}

/** Atomic status change: two simultaneous clicks cannot both succeed. */
export async function changeOrderStatus(id, nextStatus, adminId, { manual = false } = {}) {
  const allowedFrom = Object.keys(ORDER_TRANSITIONS).filter((from) => ORDER_TRANSITIONS[from].includes(nextStatus));
  await withTransaction(async (session) => {
    const current = await Order.findOne({ _id: id, status: { $in: allowedFrom } }).session(session);
    const isFinal = ORDER_TRANSITIONS[nextStatus].length === 0;
    const update = { status: nextStatus, ...(isFinal && ERASED) };
    // Accepting an order that needs payment means: the admin has seen the money.
    if (nextStatus === ORDER_STATUS.CONFIRMED && current && current.paymentStatus !== PAYMENT_STATUS.DEMO) {
      // A manual confirmation is the admin vouching that the money arrived another way, without a receipt.
      if (!manual && current.paymentStatus !== PAYMENT_STATUS.REVIEW) throw new AppError('Mijoz hali to‘lov chekini yubormagan.');
      update.paymentStatus = PAYMENT_STATUS.PAID;
    }
    const before =
      current &&
      (await Order.findOneAndUpdate(
        { _id: id, status: current.status, paymentStatus: current.paymentStatus },
        // A cancelled order keeps its receipt, the admin needs it to settle the money.
        { $set: update, ...(nextStatus === ORDER_STATUS.COMPLETED && { $unset: { 'paymentProof.fileId': 1, 'paymentProof.kind': 1 } }) },
        { session, runValidators: true, returnDocument: 'before', overwriteImmutable: isFinal },
      ));
    if (!before) throw new AppError('Buyurtma holati allaqachon o‘zgargan yoki bu amalga ruxsat yo‘q.');
    await logAdminAction(
      {
        adminId,
        action: 'order.status',
        targetType: 'Order',
        targetId: id,
        targetLabel: before.orderNumber,
        oldValue: before.status,
        newValue: nextStatus,
      },
      session,
    );
  });
  return getOrder(id);
}

/** Orders the admin does not know about. `quietMs` skips those that are probably being announced right now. */
export const listUnnotifiedOrders = (quietMs = 0) =>
  Order.find({ adminNotified: false, updatedAt: { $not: { $gt: new Date(Date.now() - quietMs) } } }).sort({ createdAt: 1 }).populate('userId');
export const markAdminNotified = (id) => Order.updateOne({ _id: id }, { $set: { adminNotified: true } });
