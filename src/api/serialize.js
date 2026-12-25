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

/**
 * A login step the customer still has to do in the bot chat (password, a code, phone approval or the Roblox
 * "which experiences" screen). These stay in the bot on purpose: they are encrypted, short-lived and sensitive.
 */
function pendingLoginStep(order) {
  if (missingSecret(order)) return SECRET_FIELDS[missingSecret(order)].label;
  const requested = requestedSecrets(order);
  if (requested.length > 0) return SECRET_FIELDS[requested[0]].label;
  if (isApprovalOpen(order)) return 'Roblox kirishini tasdiqlash';
  if (order.experienceCheck && !order.experienceCheck.answeredAt) return 'Roblox: 6 o‘yindan 3 tasini tanlash';
  return null;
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
  createdAt: order.createdAt,
});
