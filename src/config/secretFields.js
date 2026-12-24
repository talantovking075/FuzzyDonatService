import { ORDER_STATUS } from './constants.js';

/** Accepts "123456" and "123 456", also inside a copied sentence, as long as there is only one such number. */
const sixDigits = (raw) => {
  const code = raw.replace(/[\s-]/g, '');
  if (/^\d{6}$/.test(code)) return code;
  const found = [...raw.matchAll(/(?<!\d)(\d{3})[ \u00A0-]?(\d{3})(?!\d)/g)];
  return found.length === 1 ? found[0][1] + found[0][2] : null;
};

/**
 * Login data some deliveries need. Unlike customerFields these values are encrypted, never appear in order
 * texts, logs or the session, expire on their own and are erased as soon as the order is finished.
 */
export const SECRET_FIELDS = Object.freeze({
  roblox_password: {
    label: 'Roblox parol',
    neededWith: 'roblox_username',
    // Asked when the order is placed, before the payment; the others only when the admin requests them.
    automatic: true,
    ttlMs: 3 * 24 * 60 * 60 * 1000,
    prompt:
      'Roblox akkauntingiz <b>parolini</b> yuboring.\n\nℹ️ Roblox kirishda kod yoki telefoningizda tasdiqlash (Approve) so‘rasa, shu bot orqali xabar beramiz. Xabarlarni kuzatib turing.',
    error: 'Parol 6–100 ta belgidan iborat bo‘lishi kerak.',
    parse: (raw) => (/^[^\n]{6,100}$/.test(raw.trim()) ? raw.trim() : null),
  },
  roblox_code: {
    label: 'Roblox kod',
    neededWith: 'roblox_username',
    automatic: false,
    recognizable: true,
    ttlMs: 15 * 60 * 1000,
    prompt:
      'Admin hozir akkauntingizga kiryapti. Emailingizga yoki autentifikator ilovangizga kelgan 6 xonali <b>Roblox tasdiqlash kodini</b> darhol yuboring. Kod tez eskiradi.',
    error: 'Kod 6 ta raqamdan iborat bo‘lishi kerak, masalan: 123456',
    parse: sixDigits,
  },
  supercell_code: {
    label: 'Supercell kod',
    neededWith: 'supercell_email',
    automatic: false,
    // A code can be told apart from ordinary text, so it is also accepted without pressing the button first.
    recognizable: true,
    ttlMs: 30 * 60 * 1000,
    prompt: 'Emailingizga kelgan 6 xonali <b>Supercell ID kodini</b> darhol yuboring. Kod tez eskiradi.',
    error: 'Kod 6 ta raqamdan iborat bo‘lishi kerak, masalan: 123456',
    parse: sixDigits,
  },
});

const has = (list, key) => (list ?? []).some((entry) => entry.key === key);

/** Keys of the login data this order can need. */
export const secretKeysOf = (order) =>
  Object.keys(SECRET_FIELDS).filter((key) => has(order.customerInfo, SECRET_FIELDS[key].neededWith));

export const hasSecret = (order, key) => (order.secrets ?? []).some((entry) => entry.key === key && entry.expiresAt > new Date());

const OPEN = [ORDER_STATUS.PENDING, ORDER_STATUS.CONFIRMED, ORDER_STATUS.PROCESSING];

/** Nothing is collected for finished orders. */
export const SECRETS_ACCEPTED = { status: { $in: OPEN } };
export const acceptsSecrets = (order) => OPEN.includes(order.status);

/** The login data the customer should enter now without being asked by the admin, if any. */
export const missingSecret = (order) =>
  acceptsSecrets(order) ? secretKeysOf(order).find((key) => SECRET_FIELDS[key].automatic && !hasSecret(order, key)) : undefined;

/** The admin works on an accepted order, so only then login data can be read or requested. */
export const isInWork = ({ status }) => status === ORDER_STATUS.CONFIRMED || status === ORDER_STATUS.PROCESSING;

/** Login data the admin asked for and the customer has not sent yet. */
export const requestedSecrets = (order) =>
  isInWork(order) ? (order.secretRequests ?? []).map(({ key }) => key).filter((key) => SECRET_FIELDS[key] && !hasSecret(order, key)) : [];

// --- "Are you trying to log in to a new device?": Roblox shows this on the customer's phone when the admin logs in.

/** Roblox drops its question after a few minutes; an answer that comes much later says nothing about it. */
export const LOGIN_APPROVAL_TTL_MS = 15 * 60 * 1000;
export const LOGIN_APPROVAL = Object.freeze({ APPROVED: 'approved', MISSING: 'missing' });

export const canAskApproval = (order) => isInWork(order) && has(order.customerInfo, 'roblox_username');

/** True while the customer can still answer. */
export const isApprovalOpen = (order) =>
  canAskApproval(order) &&
  order.loginApproval?.requestedAt > new Date(Date.now() - LOGIN_APPROVAL_TTL_MS) &&
  order.loginApproval.answer !== LOGIN_APPROVAL.APPROVED;
