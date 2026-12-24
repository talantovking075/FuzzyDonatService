export const CURRENCY = 'UZS';
export const TIMEZONE = 'Asia/Tashkent';

export const PAGE_SIZE = 8;
export const PRODUCTS_PER_PAGE = 10;

/** A customer cannot have more unfinished orders than this at once. */
export const MAX_OPEN_ORDERS = 10;
/** Different products per cart and pieces per product. */
export const CART_LIMITS = { products: 10, quantity: 20 };
export const MAX_PRICE = 1_000_000_000;

/** Unfinished conversations (order drafts, admin forms) expire after this time. */
export const CONVERSATION_TTL_MS = 30 * 60 * 1000;

/** Per-user flood limit: at most `max` updates per `windowMs`. */
export const RATE_LIMIT = { max: 25, windowMs: 10_000 };

/** Telegram allows about 30 messages/second per bot; stay below it so normal replies still fit. */
export const BROADCAST = { batchSize: 20, batchIntervalMs: 1000, maxAttempts: 4 };

/** Only the holder of this lease may poll Telegram, see polling-lock.service.js. */
export const POLLING_LOCK = { leaseMs: 30_000, renewMs: 10_000, retryMs: 3_000 };

/** Orders that stand still, see reminder.service.js. The shop's rules give customers two days to pay. */
export const REMINDERS = {
  intervalMs: 60_000,
  unpaidMs: 60 * 60 * 1000,
  reviewMs: 15 * 60 * 1000,
  cancelMs: 2 * 24 * 60 * 60 * 1000,
  // Nothing is cancelled sooner than this after the reminder, also if the bot was offline for days.
  graceMs: 24 * 60 * 60 * 1000,
};

/** How long login data stays visible in the admin's chat. */
export const SECRET_VISIBLE_MS = 2 * 60 * 1000;

/** The shop's rules only accept receipts within this time; later ones are flagged for the admin. */
export const RECEIPT_MAX_AGE_MS = 2 * 24 * 60 * 60 * 1000;

export const ORDER_STATUS = Object.freeze({
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
});

export const ORDER_STATUS_LABEL = Object.freeze({
  pending: '⏳ Kutilmoqda',
  confirmed: '✅ Tasdiqlangan',
  processing: '⚙️ Bajarilmoqda',
  completed: '🎉 Bajarilgan',
  cancelled: '❌ Bekor qilingan',
});

/** The only allowed status changes. Completed and cancelled orders are final. */
export const ORDER_TRANSITIONS = Object.freeze({
  pending: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'completed', 'cancelled'],
  processing: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
});

export const PAYMENT_STATUS = Object.freeze({
  DEMO: 'demo',
  AWAITING: 'awaiting',
  REVIEW: 'review',
  PAID: 'paid',
  FAILED: 'failed',
  REFUNDED: 'refunded',
});

export const PAYMENT_STATUS_LABEL = Object.freeze({
  demo: '🧪 DEMO (to‘lov olinmagan)',
  awaiting: '⏳ To‘lov kutilmoqda',
  review: '🧾 Chek tekshirilmoqda',
  paid: '✅ To‘lov tasdiqlangan',
  failed: '⚠️ To‘lov topilmadi',
  refunded: '↩️ Qaytarilgan',
});

export const REVIEW_STATUS = Object.freeze({
  RATED: 'rated', // Only stars, no text.
  PENDING: 'pending',
  PUBLISHED: 'published',
  HIDDEN: 'hidden',
});

// The keys sort alphabetically in the order they should be listed in the catalog.
export const PRODUCT_TYPE_LABEL = Object.freeze({
  currency: '💎 Paket',
  pass: '🎟 Pass',
  subscription: '🌟 Obuna',
});
