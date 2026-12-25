import { createHmac, timingSafeEqual } from 'node:crypto';
import { AppError } from './AppError.js';

/** initData older than this is rejected, so a leaked string cannot be replayed for long. */
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

const invalid = () => new AppError('Mini App ma’lumotlari tasdiqlanmadi. Botni qaytadan oching.');

/**
 * Verifies a Telegram Web App `initData` string and returns its user.
 * The bot token never leaves the server: it is only used to recompute the HMAC and compare it, in
 * constant time, with the hash Telegram signed. Throws if the signature, the shape or the age is wrong.
 * See https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */
export function verifyInitData(initData, botToken, maxAgeMs = MAX_AGE_MS) {
  if (typeof initData !== 'string' || initData.length === 0 || initData.length > 4096) throw invalid();

  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash || !/^[a-f\d]{64}$/i.test(hash)) throw invalid();

  // Every field except the hash, sorted by key, as "key=value" lines.
  const dataCheckString = [...params.entries()]
    .filter(([key]) => key !== 'hash')
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');

  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expected = createHmac('sha256', secretKey).update(dataCheckString).digest();
  const actual = Buffer.from(hash, 'hex');
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) throw invalid();

  const authDate = Number(params.get('auth_date')) * 1000;
  if (!Number.isFinite(authDate) || Date.now() - authDate > maxAgeMs) {
    throw new AppError('Mini App sessiyasi eskirgan. Botni qaytadan oching.');
  }

  let user;
  try {
    user = JSON.parse(params.get('user') ?? 'null');
  } catch {
    throw invalid();
  }
  if (!user || !Number.isInteger(user.id) || user.id <= 0) throw invalid();
  return user;
}
