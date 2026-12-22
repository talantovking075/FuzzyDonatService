import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';

/**
 * Authenticated encryption. The key is derived from the bot token, which is never stored in MongoDB, so a
 * leaked database alone reveals nothing. `context` binds a value to its order: it cannot be moved to another one.
 */
export function createSecretBox(botToken) {
  const key = Buffer.from(hkdfSync('sha256', botToken, 'fuzzy-pay', 'order-secrets-v1', 32));
  return {
    seal(text, context) {
      const iv = randomBytes(12);
      const cipher = createCipheriv(ALGORITHM, key, iv).setAAD(Buffer.from(context));
      const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
    },
    /** Returns null if the value cannot be decrypted, e.g. after the bot token was replaced. */
    open(sealed, context) {
      try {
        const raw = Buffer.from(sealed, 'base64');
        const decipher = createDecipheriv(ALGORITHM, key, raw.subarray(0, 12)).setAAD(Buffer.from(context));
        decipher.setAuthTag(raw.subarray(12, 28));
        return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
      } catch {
        return null;
      }
    },
  };
}
