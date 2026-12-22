import { getSetting } from '../setting.service.js';
import { demoProvider } from './demo.provider.js';
import { manualProvider } from './manual.provider.js';

export const PAYMENT_DETAILS_KEY = 'payment_details';
export const getPaymentDetails = () => getSetting(PAYMENT_DETAILS_KEY);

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
