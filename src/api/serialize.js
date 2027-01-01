import {
  CURRENCY,
  ORDER_STATUS_LABEL,
  ORDER_TRANSITIONS,
  PAYMENT_STATUS_LABEL,
  PRODUCT_TYPE_LABEL,
} from '../config/constants.js';
import { CUSTOMER_FIELDS } from '../config/customerFields.js';
import {
  canAskApproval,
  canAskTelegram,
  hasSecret,
  isApprovalOpen,
  isInWork,
  missingSecret,
  requestedSecrets,
  ROBLOX_CODES,
  SECRET_FIELDS,
  secretKeysOf,
  TELEGRAM_CODES,
} from '../config/secretFields.js';
import { isUnpaid } from '../services/order.service.js';
import { t } from '../utils/i18n.js';

/** Field metadata the Mini App needs to render an input. No parsing rules or secrets leave the server. */
export const fieldMeta = (key) => {
  const field = CUSTOMER_FIELDS[key];
  return field && { key, label: t(field.label), prompt: t(field.prompt), example: field.example, offerOwnUsername: Boolean(field.offerOwnUsername) };
};

/** The public URL of a product's uploaded photo, with a cache-busting stamp, or null when it has none. */
const productImage = (product) =>
  product.imageUpdatedAt ? `/api/img/product/${product.id}?v=${new Date(product.imageUpdatedAt).getTime()}` : null;

export const serializeProduct = (product) => ({
  id: product.id,
  name: product.name,
  amount: product.amount,
  price: product.price,
  currency: product.currency ?? CURRENCY,
  productType: product.productType,
  productTypeLabel: t(PRODUCT_TYPE_LABEL[product.productType] ?? product.productType),
  requiredFields: product.requiredFields ?? [],
  image: productImage(product),
});

export const serializeGame = (game, products) => ({
  id: game.id,
  slug: game.slug,
  name: game.name,
  emoji: game.emoji,
  description: t(game.description ?? ''),
  imageUrl: game.imageUrl ?? null,
  products: products.map(serializeProduct),
});

/** What the Mini App needs to render one login-data input. No parse rules or stored values leave the server. */
const secretMeta = (key) => {
  const field = SECRET_FIELDS[key];
  return {
    key,
    label: t(field.label),
    prompt: t(field.prompt),
    optional: Boolean(field.optional),
    missingLabel: field.missingLabel ? t(field.missingLabel) : null,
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
  if (step.type === 'secret') return step.secrets[0].label;
  if (step.type === 'approval') return t`Roblox kirishini tasdiqlash`;
  return t`Roblox: 6 o‘yindan 3 tasini tanlash`;
}

export const serializeOrder = (order) => ({
  id: order.id,
  orderNumber: order.orderNumber,
  status: order.status,
  statusLabel: t(ORDER_STATUS_LABEL[order.status] ?? order.status),
  paymentStatus: order.paymentStatus,
  paymentStatusLabel: t(PAYMENT_STATUS_LABEL[order.paymentStatus] ?? order.paymentStatus),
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
  customerInfo: (order.customerInfo ?? []).map(({ label, value }) => ({ label: t(label), value })),
  isUnpaid: isUnpaid(order),
  hasReceipt: Boolean(order.paymentProof),
  pendingLoginStep: pendingLoginStep(order),
  loginStep: loginStep(order),
  createdAt: order.createdAt,
});

// --- Admin panel serialization. Only reached after the admin-only gate; mirrors the bot's admin keyboard. ---

const STATUS_ACTION = { confirmed: 'Tasdiqlash', processing: 'Bajarishni boshlash', completed: 'Bajarildi', cancelled: 'Bekor qilish' };

/** The status buttons the bot would show, with whether each is final (needs a confirm) and its label. */
const adminTransitions = (order) => {
  const inReview = order.status === 'pending' && order.paymentStatus === 'review';
  return ORDER_TRANSITIONS[order.status]
    .filter((next) => next !== 'confirmed' || !isUnpaid(order))
    .map((next) => ({
      status: next,
      label: inReview && next === 'confirmed' ? 'Pul tushdi, tasdiqlash' : STATUS_ACTION[next],
      final: ORDER_TRANSITIONS[next].length === 0,
    }));
};

/** Everything the admin UI needs to render the same actions as the bot's adminOrderRows. */
const adminActions = (order) => {
  const requested = requestedSecrets(order);
  const secretRow = (key) => ({ key, label: SECRET_FIELDS[key].label, has: hasSecret(order, key), requested: requested.includes(key) });
  return {
    transitions: adminTransitions(order),
    canConfirmManual: isUnpaid(order),
    inReview: order.status === 'pending' && order.paymentStatus === 'review',
    hasReceipt: Boolean(order.paymentProof?.fileId),
    inWork: isInWork(order),
    // The non-Roblox secrets shown directly on the order (Roblox codes have their own menu).
    secrets: secretKeysOf(order)
      .filter((key) => !SECRET_FIELDS[key].group || hasSecret(order, key))
      .map(secretRow),
    canAskApproval: canAskApproval(order),
    canAskTelegram: canAskTelegram(order),
    telegramRequested: requested.some((key) => TELEGRAM_CODES.includes(key)),
    robloxCodes: ROBLOX_CODES.map((key) => ({ key, choice: SECRET_FIELDS[key].choice, label: SECRET_FIELDS[key].label, has: hasSecret(order, key), requested: requested.includes(key) })),
    approval: order.loginApproval
      ? { requested: true, answer: order.loginApproval.answer ?? null, open: isApprovalOpen(order) }
      : { requested: false, answer: null, open: false },
    experience: order.experienceCheck
      ? { requested: true, answered: Boolean(order.experienceCheck.answeredAt), selected: order.experienceCheck.selected ?? [] }
      : { requested: false, answered: false, selected: [] },
  };
};

const adminCustomer = (userId) =>
  userId && typeof userId === 'object' && userId._id
    ? { id: String(userId._id), telegramId: userId.telegramId, username: userId.username ?? null, firstName: userId.firstName ?? null, banned: Boolean(userId.bannedAt) }
    : null;

export const serializeAdminOrder = (order) => ({
  ...serializeOrder(order),
  customer: adminCustomer(order.userId),
  actions: adminActions(order),
});

/** Compact row for the admin order list. */
export const serializeAdminOrderRow = (order) => ({
  id: order.id,
  orderNumber: order.orderNumber,
  title: order.productNameSnapshot,
  status: order.status,
  statusLabel: t(ORDER_STATUS_LABEL[order.status] ?? order.status),
  paymentStatusLabel: t(PAYMENT_STATUS_LABEL[order.paymentStatus] ?? order.paymentStatus),
  total: order.priceSnapshot,
  currency: order.currency,
  pendingLoginStep: pendingLoginStep(order),
  createdAt: order.createdAt,
});

export const serializeAdminProduct = (product) => ({
  id: product.id,
  name: product.name,
  amount: product.amount,
  price: product.price,
  currency: product.currency ?? CURRENCY,
  productType: product.productType,
  productTypeLabel: t(PRODUCT_TYPE_LABEL[product.productType] ?? product.productType),
  requiredFields: product.requiredFields ?? [],
  isActive: product.isActive !== false,
  priceVerified: Boolean(product.priceVerified),
  image: productImage(product),
});

/** A category as the admin panel edits it (all fields, active flag included). */
export const serializeAdminGame = (game) => ({
  id: game.id,
  slug: game.slug,
  name: game.name,
  emoji: game.emoji,
  description: game.description ?? '',
  imageUrl: game.imageUrl ?? null,
  isActive: game.isActive !== false,
  sortOrder: game.sortOrder ?? 0,
  defaultRequiredFields: game.defaultRequiredFields ?? [],
});

/** Options the catalog forms need: product types and the customer fields a product can require. */
export const catalogMeta = () => ({
  productTypes: Object.entries(PRODUCT_TYPE_LABEL).map(([value, label]) => ({ value, label })),
  fields: Object.entries(CUSTOMER_FIELDS).map(([key, field]) => ({ key, label: field.label })),
});

export const serializeAdminCustomer = (user, summary) => ({
  id: String(user._id ?? user.id),
  telegramId: user.telegramId,
  username: user.username ?? null,
  firstName: user.firstName ?? null,
  banned: Boolean(user.bannedAt),
  blocked: Boolean(user.isBlocked),
  createdAt: user.createdAt,
  ...(summary ? { summary } : {}),
});
