import { AsyncLocalStorage } from 'node:async_hooks';
import { EN } from '../locales/en.js';
import { RU } from '../locales/ru.js';

/** The languages customers can choose. The source texts are Uzbek; the admin panel is always Uzbek. */
export const LANGUAGES = Object.freeze(['uz', 'ru', 'en']);
const DICTIONARIES = { ru: RU, en: EN };
const current = new AsyncLocalStorage();

/** Runs `work` (also everything it awaits) in the given language. */
export const inLanguage = (language, work) => current.run(language ?? 'uz', work);

/**
 * The customer's own choice. Until they choose, a Russian Telegram means Russian. An English one means nothing:
 * many Uzbek customers use Telegram in English.
 */
export const languageOf = (user) => user?.language ?? (/^ru\b/i.test(user?.languageCode ?? '') ? 'ru' : 'uz');

const fill = (text, values) => text.replace(/\{(\d)\}/g, (match, index) => String(values[index] ?? match));

/**
 * Translates an Uzbek text into the current language: a template tagged with t, or t(field.label).
 * In the dictionary the template's values are {0}, {1}… A text without a translation stays Uzbek; tests/i18n.test.js finds those.
 */
export function t(source, ...values) {
  const text = Array.isArray(source) ? source.reduce((all, part, index) => `${all}{${index - 1}}${part}`) : source;
  return fill(DICTIONARIES[current.getStore()]?.get(text) ?? text, values);
}
