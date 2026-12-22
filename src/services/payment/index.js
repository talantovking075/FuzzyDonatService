import { Setting } from '../../models/index.js';
import { withTransaction } from '../../utils/database.js';
import { parsePaymentDetails } from '../../utils/validateInput.js';
import { getSetting } from '../setting.service.js';
import { demoProvider } from './demo.provider.js';
import { manualProvider } from './manual.provider.js';

export const PAYMENT_DETAILS_KEY = 'payment_details';
export const getPaymentDetails = () => getSetting(PAYMENT_DETAILS_KEY);

const APPLIED_KEY = 'payment_details_from_env';

/**
 * Takes over the PAYMENT_DETAILS variable, where "|" separates lines. A new or changed value is applied once,
 * so what the admin sets in the panel afterwards stays. Returns the details if they were applied, else null.
 */
export async function applyPaymentDetails(raw) {
  if (!raw) return null;
  const details = parsePaymentDetails(raw.replaceAll('|', '\n'));
  if ((await getSetting(APPLIED_KEY)) === details) return null;
  await withTransaction(async (session) => {
    for (const key of [PAYMENT_DETAILS_KEY, APPLIED_KEY]) {
      await Setting.updateOne({ key }, { $set: { value: details } }, { upsert: true, session });
    }
  });
  return details;
}

/**
 * Payment provider contract
 *   name            stored in Order.paymentProvider
 *   initialStatus   Order.paymentStatus of a new order (never "paid")
 *   customerNotice  HTML line shown on the confirmation screen
 *
 * An automatic provider additionally needs a checkout step and a server-side callback that verifies the
 * signature, the amount, the currency and the order, and that is idempotent per provider transaction.
 * Only such a verified callback may set paymentStatus to "paid". See "Payments" in README.md.
 */
export const getPaymentProvider = async () => ((await getPaymentDetails()) ? manualProvider : demoProvider);
