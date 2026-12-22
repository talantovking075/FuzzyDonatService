import { Order, User } from '../models/index.js';
import { isDuplicateKey } from '../utils/database.js';
import { paginate } from '../utils/paginate.js';

/** Registers the user on first contact and keeps their name up to date afterwards. */
export async function registerUser(from) {
  const upsert = () =>
    User.findOneAndUpdate(
      { telegramId: from.id },
      { $set: { username: from.username ?? null, firstName: from.first_name ?? '', isBlocked: false } },
      { upsert: true, returnDocument: 'after' },
    );
  try {
    return await upsert();
  } catch (error) {
    if (isDuplicateKey(error)) return upsert();
    throw error;
  }
}

export const markBlocked = (telegramId, isBlocked = true) => User.updateOne({ telegramId }, { $set: { isBlocked } });

export const findByTelegramId = (telegramId) => User.findOne({ telegramId });

/** Customers with their number of orders, newest first. The Super Admin is not a customer. */
export async function listCustomers(adminId, page) {
  const result = await paginate(User, { telegramId: { $ne: adminId } }, { sort: { createdAt: -1, _id: -1 }, page });
  const counts = await Order.aggregate([
    { $match: { userId: { $in: result.items.map((user) => user._id) } } },
    { $group: { _id: '$userId', count: { $sum: 1 } } },
  ]);
  const byUser = new Map(counts.map(({ _id, count }) => [String(_id), count]));
  return { ...result, items: result.items.map((user) => ({ user, orderCount: byUser.get(user.id) ?? 0 })) };
}
