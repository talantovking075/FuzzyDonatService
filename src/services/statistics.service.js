import { ORDER_STATUS, PAYMENT_STATUS } from '../config/constants.js';
import { Order, User } from '../models/index.js';
import { startOfToday } from '../utils/formatDate.js';

export async function getStatistics(adminId) {
  const [customers, today, byStatus] = await Promise.all([
    User.countDocuments({ telegramId: { $ne: adminId } }),
    Order.countDocuments({ createdAt: { $gte: startOfToday() } }),
    Order.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          value: { $sum: '$priceSnapshot' },
          paid: { $sum: { $cond: [{ $eq: ['$paymentStatus', PAYMENT_STATUS.PAID] }, '$priceSnapshot', 0] } },
        },
      },
    ]),
  ]);
  const count = (status) => byStatus.find((row) => row._id === status)?.count ?? 0;
  return {
    customers,
    today,
    total: byStatus.reduce((sum, row) => sum + row.count, 0),
    pending: count(ORDER_STATUS.PENDING),
    confirmed: count(ORDER_STATUS.CONFIRMED),
    processing: count(ORDER_STATUS.PROCESSING),
    completed: count(ORDER_STATUS.COMPLETED),
    cancelled: count(ORDER_STATUS.CANCELLED),
    // Only completed orders count as sales.
    completedValue: byStatus.find((row) => row._id === ORDER_STATUS.COMPLETED)?.value ?? 0,
    completedPaidValue: byStatus.find((row) => row._id === ORDER_STATUS.COMPLETED)?.paid ?? 0,
  };
}
