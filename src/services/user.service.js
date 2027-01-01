import { Order, User } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { isDuplicateKey, withTransaction } from '../utils/database.js';
import { paginate } from '../utils/paginate.js';
import { logAdminAction } from './admin-log.service.js';

/** Registers the user on first contact and keeps their name up to date afterwards. */
export async function registerUser(from) {
  const upsert = () =>
    User.findOneAndUpdate(
      { telegramId: from.id },
      { $set: { username: from.username ?? null, firstName: from.first_name ?? '', languageCode: from.language_code ?? null, isBlocked: false } },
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

export const setLanguage = (id, language) => User.findByIdAndUpdate(id, { $set: { language } }, { returnDocument: 'after', runValidators: true });

export const findByTelegramId = (telegramId) => User.findOne({ telegramId });

/** Customers with their number of orders, newest first. The Super Admin is not a customer. */
export async function listCustomers(adminId, page, bannedOnly = false) {
  const filter = { telegramId: { $ne: adminId }, ...(bannedOnly && { bannedAt: { $ne: null } }) };
  const result = await paginate(User, filter, { sort: { createdAt: -1, _id: -1 }, page });
  const counts = await Order.aggregate([
    { $match: { userId: { $in: result.items.map((user) => user._id) } } },
    { $group: { _id: '$userId', count: { $sum: 1 } } },
  ]);
  const byUser = new Map(counts.map(({ _id, count }) => [String(_id), count]));
  return { ...result, items: result.items.map((user) => ({ user, orderCount: byUser.get(user.id) ?? 0 })) };
}

export const countBanned = () => User.countDocuments({ bannedAt: { $ne: null } });

export async function getCustomer(id) {
  const user = await User.findById(id);
  if (!user) throw new AppError('Mijoz topilmadi.');
  return user;
}

/** Bans or unbans a customer. Their orders are not touched. */
export async function setBanned(id, banned, adminId) {
  await withTransaction(async (session) => {
    const user = await User.findOneAndUpdate(
      { _id: id, telegramId: { $ne: adminId }, bannedAt: banned ? null : { $ne: null } },
      { $set: { bannedAt: banned ? new Date() : null } },
      { session },
    );
    if (!user) throw new AppError(banned ? 'Bu mijozni bloklab bo‘lmaydi yoki u allaqachon bloklangan.' : 'Bu mijoz bloklanmagan.');
    await logAdminAction(
      { adminId, action: banned ? 'user.ban' : 'user.unban', targetType: 'User', targetId: id, targetLabel: user.firstName, newValue: `ID ${user.telegramId}` },
      session,
    );
  });
  return getCustomer(id);
}
