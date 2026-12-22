import { TIMEZONE } from '../config/constants.js';

const formatter = new Intl.DateTimeFormat('ru-RU', { timeZone: TIMEZONE, dateStyle: 'short', timeStyle: 'short' });

export const formatDate = (date) => formatter.format(date).replace(',', '');

/** Midnight of the current day in Tashkent (UTC+5 all year). */
export function startOfToday(now = new Date()) {
  const offset = 5 * 60 * 60 * 1000;
  const day = 24 * 60 * 60 * 1000;
  return new Date(Math.floor((now.getTime() + offset) / day) * day - offset);
}
