import { Setting } from '../models/index.js';

export async function getSetting(key, fallback = null) {
  const setting = await Setting.findOne({ key });
  return setting?.value ?? fallback;
}
