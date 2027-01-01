import { t } from './i18n.js';

/** 1200000 -> "1 200 000 so‘m" (non-breaking spaces keep the price on one line). */
export function formatPrice(amount) {
  return `${String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0')}\u00A0${t`so‘m`}`;
}
