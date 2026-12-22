import { Setting } from '../models/index.js';
import { withTransaction } from '../utils/database.js';
import { logAdminAction } from './admin-log.service.js';

export const RULES_KEY = 'rules_text';

export async function getSetting(key, fallback = null) {
  const setting = await Setting.findOne({ key });
  return setting?.value ?? fallback;
}

/** Changes a setting on behalf of the admin; null removes it. */
export async function changeSetting(key, value, adminId) {
  await withTransaction(async (session) => {
    const before = await Setting.findOneAndUpdate({ key }, { $set: { value } }, { session, upsert: true, returnDocument: 'before' });
    await logAdminAction(
      { adminId, action: 'setting.update', targetType: 'Setting', targetId: key, targetLabel: key, oldValue: before?.value ?? null, newValue: value },
      session,
    );
  });
}
