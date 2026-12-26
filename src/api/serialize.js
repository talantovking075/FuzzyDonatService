import {
  CURRENCY,
  ORDER_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  PRODUCT_TYPE_LABEL,
} from '../config/constants.js';
import { CUSTOMER_FIELDS } from '../config/customerFields.js';
import { isApprovalOpen, missingSecret, requestedSecrets, SECRET_FIELDS } from '../config/secretFields.js';
import { isUnpaid } from '../services/order.service.js';

/** Field metadata the Mini App needs to render an input. No parsing rules or secrets leave the server. */
export const fieldMeta = (key) => {
  const field = CUSTOMER_FIELDS[key];
  return field && { key, label: field.label, prompt: field.prompt, example: field.example, offerOwnUsername: Boolean(field.offerOwnUsername) };
};

export const serializeProduct = (product) => ({
  id: product.id,
  name: product.name,
  amount: product.amount,
  price: product.price,
  currency: product.currency ?? CURRENCY,
  productType: product.productType,
  productTypeLabel: PRODUCT_TYPE_LABEL[product.productType] ?? product.productType,
  requiredFields: product.requiredFields ?? [],
});

export const serializeGame = (game, products) => ({
  id: game.id,
  slug: game.slug,
  name: game.name,
  emoji: game.emoji,
  description: game.description ?? '',
  imageUrl: game.imageUrl ?? null,
  products: products.map(serializeProduct),
});

/** What the Mini App needs to render one login-data input. No parse rules or stored values leave the server. */
const secretMeta = (key) => {
  const field = SECRET_FIELDS[key];
  return {
    key,
    label: field.label,
    prompt: field.prompt,
    optional: Boolean(field.optional),
    missingLabel: field.missingLabel ?? null,
    recognizable: Boolean(field.recognizable),
  };
};

/**
 * The login step the customer still has to do: a password (asked automatically), a code or cloud password the
 * admin requested, a phone approval, or the Roblox "which experiences" pick-3. The Mini App renders these itself
 * now; the values are still validated, encrypted, short-lived and erased exactly like the bot's own flow.
 */
function loginStep(order) {
  const auto = missingSecret(order);
  if (auto) return { type: 'secret', automatic: true, secrets: [secretMeta(auto)] };
  const requested = requestedSecrets(order);
  if (requested.length > 0) return { type: 'secret', automatic: false, secrets: requested.map(secretMeta) };
  if (isApprovalOpen(order)) return { type: 'approval' };
  if (order.experienceCheck && !order.experienceCheck.answeredAt) {
    return { type: 'experience', selected: order.experienceCheck.selected ?? [], hasPhoto: Boolean(order.experienceCheck.photoFileId) };
  }
  return null;
}

/** A short label for the step, kept for order lists and notices. */
function pendingLoginStep(order) {
  const step = loginStep(order);
  if (!step) return null;
  if (step.type === 'secret') return SECRET_FIELDS[step.secrets[0].key].label;
  if (step.type === 'approval') return 'Roblox kirishini tasdiqlash';
  return 'Roblox: 6 o‘yindan 3 tasini tanlash';
}

export const serializeOrder = (order) => ({
  id: order.id,
  orderNumber: order.orderNumber,
  status: order.status,
  statusLabel: ORDER_STATUS_LABEL[order.status] ?? order.status,
  paymentStatus: order.paymentStatus,
  paymentStatusLabel: PAYMENT_STATUS_LABEL[order.paymentStatus] ?? order.paymentStatus,
  title: order.productNameSnapshot,
  total: order.priceSnapshot,
  currency: order.currency,
  items: (order.items ?? []).map((item) => ({
    productName: item.productName,
    gameName: item.gameName,
    amount: item.amount,
    price: item.price,
    quantity: item.quantity,
  })),
  customerInfo: (order.customerInfo ?? []).map(({ label, value }) => ({ label, value })),
  isUnpaid: isUnpaid(order),
  hasReceipt: Boolean(order.paymentProof),
  pendingLoginStep: pendingLoginStep(order),
  loginStep: loginStep(order),
  createdAt: order.createdAt,
});
