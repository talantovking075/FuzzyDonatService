import { MAX_OPEN_ORDERS, ORDER_STATUS, ORDER_TRANSITIONS } from '../config/constants.js';
import { CUSTOMER_FIELDS, parseCustomerField } from '../config/customerFields.js';
import { Order } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { isDuplicateKey, withTransaction } from '../utils/database.js';
import { generateOrderNumber } from '../utils/generateOrderNumber.js';
import { paginate } from '../utils/paginate.js';
import { logAdminAction } from './admin-log.service.js';
import { getPurchasable } from './product.service.js';

const OPEN_STATUSES = [ORDER_STATUS.PENDING, ORDER_STATUS.CONFIRMED, ORDER_STATUS.PROCESSING];
const newestFirst = { createdAt: -1, _id: -1 };

/** Re-validates every field on the server, whatever the conversation contained. */
export const buildCustomerInfo = (requiredFields, answers) =>
  requiredFields.map((key) => ({
    key,
    label: CUSTOMER_FIELDS[key].label,
    value: parseCustomerField(key, answers[key]),
  }));

export const findByIdempotencyKey = (userId, idempotencyKey) => Order.findOne({ userId, idempotencyKey });

/**
 * Creates the order from current database values. `shownPrice` is only compared: if the price changed
 * since the customer saw it, nothing is created and { priceChanged: true } is returned.
 */
export async function createOrder({ user, productId, shownPrice, answers, idempotencyKey, paymentProvider }) {
  const existing = await findByIdempotencyKey(user._id, idempotencyKey);
  if (existing) return { order: existing, created: false };

  const { product, game } = await getPurchasable(productId);
  if (product.price !== shownPrice) return { priceChanged: true, created: false };
  const customerInfo = buildCustomerInfo(product.requiredFields, answers);

  const openOrders = await Order.countDocuments({ userId: user._id, status: { $in: OPEN_STATUSES } });
  if (openOrders >= MAX_OPEN_ORDERS) {
    throw new AppError(`Sizda ${openOrders} ta yakunlanmagan buyurtma bor. Avval ular bajarilishini kuting.`);
  }

  for (let attempt = 1; ; attempt += 1) {
    try {
      const order = await Order.create({
        orderNumber: await generateOrderNumber(),
        userId: user._id,
        productId: product._id,
        gameNameSnapshot: game.name,
        productNameSnapshot: product.name,
        amountSnapshot: product.amount,
        priceSnapshot: product.price,
        currency: product.currency,
        customerInfo,
        paymentProvider: paymentProvider.name,
        paymentStatus: paymentProvider.initialStatus,
        idempotencyKey,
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

export const listCustomerOrders = (userId, page) => paginate(Order, { userId }, { sort: newestFirst, page });

export async function getCustomerOrder(userId, orderId) {
  const order = await Order.findOne({ _id: orderId, userId });
  if (!order) throw new AppError('Buyurtma topilmadi.');
  return order;
}

export const listOrders = (status, page) =>
  paginate(Order, status ? { status } : {}, { sort: newestFirst, page });

export async function countOrdersByStatus() {
  const rows = await Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]);
  return Object.fromEntries(rows.map(({ _id, count }) => [_id, count]));
}

export async function getOrder(id) {
  const order = await Order.findById(id).populate('userId');
  if (!order) throw new AppError('Buyurtma topilmadi.');
  return order;
}

/** Atomic status change: two simultaneous clicks cannot both succeed. */
export async function changeOrderStatus(id, nextStatus, adminId) {
  const allowedFrom = Object.keys(ORDER_TRANSITIONS).filter((from) => ORDER_TRANSITIONS[from].includes(nextStatus));
  await withTransaction(async (session) => {
    const before = await Order.findOneAndUpdate(
      { _id: id, status: { $in: allowedFrom } },
      { $set: { status: nextStatus } },
      { session, runValidators: true, returnDocument: 'before' },
    );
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

export const listUnnotifiedOrders = () => Order.find({ adminNotified: false }).sort({ createdAt: 1 }).populate('userId');
export const markAdminNotified = (id) => Order.updateOne({ _id: id }, { $set: { adminNotified: true } });
