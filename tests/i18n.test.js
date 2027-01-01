import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL, PRODUCT_TYPE_LABEL } from '../src/config/constants.js';
import { CUSTOMER_FIELDS } from '../src/config/customerFields.js';
import { SECRET_FIELDS } from '../src/config/secretFields.js';
import { EN } from '../src/locales/en.js';
import { RU } from '../src/locales/ru.js';
import { CATALOG, SETTINGS } from '../src/seeds/initialProducts.js';
import { demoProvider } from '../src/services/payment/demo.provider.js';
import { manualProvider } from '../src/services/payment/manual.provider.js';
import { inLanguage, languageOf, t } from '../src/utils/i18n.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const files = readdirSync(new URL('../src', import.meta.url), { recursive: true }).filter((name) => name.endsWith('.js') && !name.startsWith('locales'));

/** The dictionary keys a source file needs: t`…` with its values as {0}, {1}… and t('…'). */
function keysIn(source) {
  const unescape = (text) => text.replace(/\\n/g, '\n').replace(/\\(.)/g, '$1');
  const keys = [];
  // Values may themselves contain a translated text, but no other braces.
  for (const start of source.matchAll(/(?<![\w$.`])t`/g)) {
    let at = start.index + 2;
    let key = '';
    let index = 0;
    while (source[at] !== '`') {
      if (source.startsWith('${', at)) {
        at = source.indexOf('}', at) + 1;
        key += `{${index++}}`;
      } else if (source[at] === '\\') {
        key += unescape(source.slice(at, at + 2));
        at += 2;
      } else key += source[at++];
    }
    keys.push(key);
  }
  for (const [, text] of source.matchAll(/(?<![\w$.])t\('((?:[^'\\]|\\.)*)'\)/g)) keys.push(unescape(text));
  return keys;
}

const values = (text) => [...text.matchAll(/\{\d\}/g)].map(String).sort();
const tags = (text) => [...text.matchAll(/<\/?[a-z]+/g)].map(String).sort();

function checkPairs(dictionary, needed) {
  const missing = [...new Set(needed)].filter((key) => key.trim() && !dictionary.has(key));
  assert.deepEqual(missing, [], 'texts without a translation');
  assert.deepEqual([...dictionary.keys()].filter((key) => !needed.includes(key)), [], 'translations nobody uses any more');
  for (const [uz, ru] of dictionary) {
    assert.doesNotMatch(ru, /[og]‘/i, 'an Uzbek word in a translation');
    assert.deepEqual(values(ru), values(uz), `values of: ${uz}`);
    assert.deepEqual(tags(ru), tags(uz), `HTML tags of: ${uz}`);
  }
}

for (const [language, dictionary] of Object.entries({ ru: RU, en: EN })) test(`every customer text of the bot has a complete translation: ${language}`, () => {
  const fields = [...Object.values(CUSTOMER_FIELDS), ...Object.values(SECRET_FIELDS)];
  checkPairs(dictionary, [
    ...files.flatMap((name) => keysIn(read(`src/${name}`))),
    ...[ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL, PRODUCT_TYPE_LABEL].flatMap(Object.values),
    ...fields.flatMap(({ label, prompt, error, missingLabel }) => [label, prompt, error, missingLabel].filter(Boolean)),
    demoProvider.customerNotice,
    manualProvider.customerNotice,
    ...CATALOG.map(({ description }) => description),
    ...Object.values(SETTINGS).flatMap((text) => [text, ...text.split('\n')]).filter((text) => dictionary.has(text)),
    ...['❓ Kod kelmadi / menda yo‘q', 'Hali kiritilmagan.', 'Asosiy menyu', 'Joriy amalni bekor qilish', 'FUZZY PAY — o‘yinlar uchun donat va raqamli mahsulotlar do‘koni.'],
  ]);
  for (const line of SETTINGS.rules_text.split('\n').filter(Boolean)) assert.ok(dictionary.has(line), `rule without a translation: ${line}`);
  assert.ok(dictionary.has(SETTINGS.about_text));
});

for (const language of ['ru', 'en']) test(`every customer text of the Mini App has a complete translation: ${language}`, () => {
  const context = { window: {} };
  vm.runInNewContext(read(`public/${language}.js`), context);
  const html = [...read('public/index.html').matchAll(/data-t="([^"]+)"/g)].map(([, text]) => text);
  const fromServer = ['Xatolik yuz berdi.', 'Mini App ma’lumotlari tasdiqlanmadi. Botni qaytadan oching.', 'Mini App sessiyasi eskirgan. Botni qaytadan oching.', 'Server tayyorlanmoqda. Birozdan so‘ng urinib ko‘ring.', 'Juda ko‘p so‘rov. Biroz kuting.'];
  checkPairs(new Map(context.window[language.toUpperCase()]), [...keysIn(read('public/app.js')), ...html, ...fromServer]);
});

test('translations fit where Telegram shows them', () => {
  // A picture's caption holds 1024 characters, a pop-up over the chat 200.
  for (const [uz, ru] of [...RU, ...EN]) if (/^👋|^📲 <b>Buyurtma|^🎮 <b>Buyurtma/.test(uz)) assert.ok(ru.length < 950, `${ru.length}: ${ru}`);
  for (const text of files.flatMap((name) => [...read(`src/${name}`).matchAll(/AppError\(t`([^`]+)`/g)].map(([, text]) => text))) {
    for (const dictionary of [RU, EN]) assert.ok((dictionary.get(text.replace(/\$\{[^}]*\}/g, () => '{0}')) ?? '').length <= 200, text);
  }
});

test('the customer’s choice wins over the language of their Telegram', async () => {
  assert.equal(languageOf({ languageCode: 'ru' }), 'ru');
  assert.equal(languageOf({ languageCode: 'ru-RU' }), 'ru');
  assert.equal(languageOf({ languageCode: 'run' }), 'uz');
  assert.equal(languageOf({ languageCode: 'en' }), 'uz', 'many Uzbek customers use Telegram in English');
  assert.equal(languageOf({ languageCode: 'ru', language: 'en' }), 'en');
  assert.equal(languageOf({ languageCode: 'ru', language: 'uz' }), 'uz');
  assert.equal(languageOf(null), 'uz');
  // Two customers at the same moment do not get each other's language.
  const ask = (language) => inLanguage(language, async () => (await new Promise((done) => setTimeout(done, 5)), t`so‘m`));
  assert.deepEqual(await Promise.all([ask('ru'), ask('uz'), ask('en')]), ['сум', 'so‘m', 'UZS']);
  assert.equal(t`Jami: ${5}`, 'Jami: 5');
});
