import { MAX_PRICE } from '../config/constants.js';
import { AppError } from './AppError.js';
import { t } from './i18n.js';

/** One-line text between `min` and `max` characters. */
export function parseText(raw, { label = 'Matn', min = 1, max = 64 } = {}) {
  const value = raw.normalize('NFC').replace(/[\p{Cc}\s]+/gu, ' ').trim();
  if (value.length < min || value.length > max) {
    throw new AppError(t`${label} ${min}–${max} ta belgidan iborat bo‘lishi kerak.`);
  }
  return value;
}

/** Text with paragraphs. Leaves room for a heading within Telegram's limit of 4096 characters. */
export function parseLongText(raw) {
  const value = raw.normalize('NFC').trim();
  if (value.length < 10 || value.length > 3500) throw new AppError('Matn 10–3500 ta belgidan iborat bo‘lishi kerak.');
  return value;
}

/** Up to a few lines of text, e.g. a card number and the holder's name. */
export function parsePaymentDetails(raw) {
  const lines = raw.normalize('NFC').split('\n').map((line) => line.trim()).filter(Boolean);
  const value = lines.join('\n');
  if (!/\d{4}/.test(value) || value.length < 8 || value.length > 300 || lines.length > 8) {
    throw new AppError('Karta yoki hisob raqamini va egasining ismini yuboring (300 belgigacha, 8 qatorgacha).');
  }
  return value;
}

/** Accepts "16000", "16 000", "16,000" and "16.000". Rejects fractions and anything ambiguous. */
export function parsePrice(raw) {
  const value = raw.trim().replace(/\s*(so[‘’'`ʻ]?m|uzs)$/i, '');
  const valid = /^\d+$/.test(value) || /^\d{1,3}([ \u00A0.,])\d{3}(\1\d{3})*$/.test(value);
  const price = valid ? Number(value.replace(/\D/g, '')) : NaN;
  if (!Number.isSafeInteger(price) || price < 1 || price > MAX_PRICE) {
    throw new AppError('Narx noto‘g‘ri. Faqat butun son kiriting, masalan: 16000');
  }
  return price;
}

export function parseSortOrder(raw) {
  const value = raw.trim();
  if (!/^\d{1,4}$/.test(value)) throw new AppError('Tartib raqami 0 dan 9999 gacha butun son bo‘lishi kerak.');
  return Number(value);
}

export function parseEmoji(raw) {
  const value = raw.trim();
  if (value.length > 16 || !/^(\p{Extended_Pictographic}|\p{Regional_Indicator})/u.test(value) || /[\p{L}\s]/u.test(value)) {
    throw new AppError('Bitta emoji yuboring, masalan: 🎮');
  }
  return value;
}

export function parseImageUrl(raw) {
  const value = raw.trim();
  if (value === '-') return null;
  if (value.length > 500 || !URL.canParse(value) || new URL(value).protocol !== 'https:') {
    throw new AppError('https:// bilan boshlanadigan rasm havolasini yuboring yoki o‘chirish uchun "-" yozing.');
  }
  return value;
}
