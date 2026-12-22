import { ORDER_STATUS } from './constants.js';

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
    prompt: 'Roblox akkauntingiz <b>parolini</b> yuboring.',
    error: 'Parol 6–100 ta belgidan iborat bo‘lishi kerak.',
    parse: (raw) => (/^[^\n]{6,100}$/.test(raw.trim()) ? raw.trim() : null),
  },
  supercell_code: {
    label: 'Supercell kod',
    neededWith: 'supercell_email',
    automatic: false,
    ttlMs: 30 * 60 * 1000,
    prompt: 'Emailingizga kelgan 6 xonali <b>Supercell ID kodini</b> darhol yuboring. Kod tez eskiradi.',
    error: 'Kod 6 ta raqamdan iborat bo‘lishi kerak, masalan: 123456',
    parse: (raw) => {
      const code = raw.replace(/[\s-]/g, '');
      return /^\d{6}$/.test(code) ? code : null;
    },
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
