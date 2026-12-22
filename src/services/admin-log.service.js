import { AdminLog } from '../models/index.js';
import { paginate } from '../utils/paginate.js';

/** Pass `session` to store the entry atomically with the change it describes. */
export async function logAdminAction(entry, session) {
  const { adminId, action, targetType, targetId, targetLabel, oldValue = null, newValue = null } = entry;
  await AdminLog.create(
    [{ adminTelegramId: adminId, action, targetType, targetId: String(targetId), targetLabel, oldValue, newValue }],
    { session },
  );
}

export const listAdminLogs = (page) => paginate(AdminLog, {}, { sort: { createdAt: -1, _id: -1 }, page });
