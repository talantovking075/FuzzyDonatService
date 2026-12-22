import { Setting } from '../models/index.js';

export const formatOrderNumber = (sequence) => `FZ-${String(sequence).padStart(6, '0')}`;

/** Atomic counter in the settings collection, so two orders can never get the same number. */
export async function generateOrderNumber() {
  const counter = await Setting.findOneAndUpdate(
    { key: 'order_counter' },
    { $inc: { value: 1 } },
    { upsert: true, returnDocument: 'after' },
  );
  return formatOrderNumber(counter.value);
}
