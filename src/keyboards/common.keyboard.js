import { t } from '../utils/i18n.js';

// Every keyboard function returns rows, i.e. the value of Telegram's `inline_keyboard`.
//
// Callback data prefixes:
//   f:   step of the customer's order form      af:  step of an admin form
//   w:   answer to "approve the login"           a:   admin panel
//   anything else: customer navigation
// Pressing any button without the f:/af:/w: prefix leaves the current form (see session.middleware.js).

export const btn = (text, data) => ({ text, callback_data: data });

export const mainMenuButton = () => btn(t`🏠 Asosiy menyu`, 'm');

/** Previous/next row; empty when everything fits on one page. */
export function pagerRow(prefix, { page, pages }) {
  if (pages <= 1) return [];
  const row = [];
  if (page > 0) row.push(btn('⬅️', `${prefix}:${page - 1}`));
  row.push(btn(`${page + 1}/${pages}`, 'noop'));
  if (page < pages - 1) row.push(btn('➡️', `${prefix}:${page + 1}`));
  return [row];
}

export function chunk(items, size) {
  const rows = [];
  for (let i = 0; i < items.length; i += size) rows.push(items.slice(i, i + size));
  return rows;
}
