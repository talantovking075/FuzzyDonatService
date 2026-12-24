import { ORDER_STATUS } from './constants.js';

/** Accepts "123456" and "123 456", also inside a copied sentence, as long as there is only one such number. */
const fiveDigits = (raw) => {
  const code = raw.replace(/[\s-]/g, '');
  return /^\d{5}$/.test(code) ? code : null;
};

const sixDigits = (raw) => {
  const code = raw.replace(/[\s-]/g, '');
  if (/^\d{6}$/.test(code)) return code;
  const found = [...raw.matchAll(/(?<!\d)(\d{3})[ \u00A0-]?(\d{3})(?!\d)/g)];
  return found.length === 1 ? found[0][1] + found[0][2] : null;
};

/** One saved Roblox backup code. Its exact format is not documented, so only the length and the characters are checked. */
const backupCode = (raw) => {
  const code = raw.replace(/[\s-]/g, '');
  return /^(?=.*\d)[A-Za-z\d]{8,12}$/.test(code) ? code : null;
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
  // Roblox accepts one of these (or an approval on the phone, see below), depending on how the account is protected.
  roblox_code: {
    label: 'Roblox email kod',
    choice: '📧 Emailga kod yubordi',
    group: 'roblox',
    neededWith: 'roblox_username',
    automatic: false,
    recognizable: true,
    ttlMs: 15 * 60 * 1000,
    prompt:
      'Admin hozir akkauntingizga kiryapti va Roblox <b>emailingizga</b> 6 xonali kod yubordi. Emailni oching (kelmasa, <b>Spam</b> papkasini ham ko‘ring) va <b>Roblox kodini</b> darhol yuboring. Kod tez eskiradi.',
    error: 'Kod 6 ta raqamdan iborat bo‘lishi kerak, masalan: 123456',
    parse: sixDigits,
  },
  roblox_app_code: {
    label: 'Roblox authenticator kod',
    choice: '🔐 Authenticator kodini so‘rayapti',
    group: 'roblox',
    neededWith: 'roblox_username',
    automatic: false,
    recognizable: true,
    // Such a code changes every 30 seconds.
    ttlMs: 5 * 60 * 1000,
    prompt:
      'Admin hozir akkauntingizga kiryapti. <b>Autentifikator ilovangizni</b> (masalan, Google Authenticator) oching va Roblox qatoridagi 6 xonali <b>kodni</b> darhol yuboring. Kod har 30 soniyada almashadi, shuning uchun endigina yangilangan kodni yuboring.',
    error: 'Kod 6 ta raqamdan iborat bo‘lishi kerak, masalan: 123456',
    parse: sixDigits,
  },
  roblox_backup_code: {
    label: 'Roblox zaxira kod',
    choice: '🆘 Zaxira kod (Backup Code)',
    group: 'roblox',
    neededWith: 'roblox_username',
    automatic: false,
    recognizable: true,
    ttlMs: 15 * 60 * 1000,
    prompt:
      'Admin hozir akkauntingizga kiryapti. Roblox’da saqlab qo‘ygan zaxira kodlaringizdan (<b>Backup Codes</b>) faqat <b>bittasini</b> yuboring. U bir marta ishlaydi.\n\n⚠️ Qolgan kodlarni hech kimga, shu botga ham yubormang.',
    error: 'Faqat bitta zaxira kodni yuboring (8–12 ta harf va raqam).',
    parse: backupCode,
  },
  // Telegram Stars/Premium delivered by logging in to the customer's own account.
  telegram_login_code: {
    label: 'Telegram kod',
    group: 'telegram',
    neededWith: 'telegram_phone',
    automatic: false,
    recognizable: true,
    // Telegram invalidates the code quickly and a new login attempt replaces it.
    ttlMs: 5 * 60 * 1000,
    prompt:
      'Admin hozir akkauntingizga kirmoqda. Telegram <b>ilovangizga</b> (yoki SMS orqali) 5 xonali <b>kod</b> keldi. Uni <b>darhol</b> yuboring, kod tez eskiradi.\n\n⚠️ Telegram kodini odatda hech kimga bermaysiz. Buni faqat hozir, biz yetkazishni boshlaganimiz uchun yuboryapsiz. Buyurtma tugagach, Telegram → Sozlamalar → Qurilmalar bo‘limidan boshqa sessiyalarni yopib qo‘ying.',
    error: 'Kod 5 ta raqamdan iborat bo‘lishi kerak, masalan: 12345',
    parse: fiveDigits,
  },
  telegram_cloud_password: {
    label: 'Telegram 2-bosqich parol',
    group: 'telegram',
    neededWith: 'telegram_phone',
    automatic: false,
    // Only accounts with two-step verification have it; the customer can say they have none.
    optional: true,
    missingLabel: '❌ Menda bunday parol yo‘q',
    ttlMs: 30 * 60 * 1000,
    prompt:
      'Akkauntingizda <b>2-bosqichli tasdiqlash (cloud password)</b> yoqilgan bo‘lsa, Telegram hozir shu <b>parolni</b> so‘rayapti. Uni yuboring.\n\nAgar bunday parolingiz bo‘lmasa, pastdagi tugmani bosing.\n\n⚠️ Bu — Telegramdagi 2-bosqich parolingiz, akkauntingiz PIN-kodi emas. Buyurtma tugagach, uni almashtirib qo‘yishingizni tavsiya qilamiz.',
    error: 'Parolni bitta qatorda yuboring (1–256 belgi).',
    // A password is kept as typed, only a trailing newline is dropped.
    parse: (raw) => {
      const value = raw.replace(/\n+$/, '');
      return /^[^\n]{1,256}$/.test(value) ? value : null;
    },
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

/** The codes Roblox can ask for; the admin sees on the login screen which one. */
export const ROBLOX_CODES = Object.keys(SECRET_FIELDS).filter((key) => SECRET_FIELDS[key].group === 'roblox');
export const TELEGRAM_CODES = Object.keys(SECRET_FIELDS).filter((key) => SECRET_FIELDS[key].group === 'telegram');

export const canAskApproval = (order) => isInWork(order) && has(order.customerInfo, 'roblox_username');

// Telegram Stars/Premium delivered by logging in: the admin asks for the code and the cloud password together.
export const canAskTelegram = (order) => isInWork(order) && has(order.customerInfo, 'telegram_phone');

/** True while the customer can still answer. */
export const isApprovalOpen = (order) =>
  canAskApproval(order) &&
  order.loginApproval?.requestedAt > new Date(Date.now() - LOGIN_APPROVAL_TTL_MS) &&
  order.loginApproval.answer !== LOGIN_APPROVAL.APPROVED;
