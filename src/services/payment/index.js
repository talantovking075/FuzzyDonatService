import { demoProvider } from './demo.provider.js';

/**
 * Payment provider contract
 *   name            stored in Order.paymentProvider
 *   initialStatus   Order.paymentStatus of a new order (never "paid")
 *   customerNotice  HTML line shown on the confirmation and order screens
 *
 * A real provider additionally needs a checkout step and a server-side callback that verifies the
 * signature, the amount, the currency and the order, and that is idempotent per provider transaction.
 * Only such a verified callback may set paymentStatus to "paid". See "Payments" in README.md.
 */
const providers = new Map([demoProvider].map((provider) => [provider.name, provider]));

export function getPaymentProvider(name) {
  const provider = providers.get(name);
  if (!provider) throw new Error(`Unknown PAYMENT_PROVIDER "${name}". Available: ${[...providers.keys()].join(', ')}`);
  return provider;
}
