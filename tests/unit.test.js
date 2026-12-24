import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTelegraf } from '../src/config/bot.js';
import { EnvError, loadEnv } from '../src/config/env.js';
import { parseCustomerField } from '../src/config/customerFields.js';
import { rateLimit } from '../src/middlewares/user.middleware.js';
import { CATALOG } from '../src/seeds/initialProducts.js';
import { escapeHTML } from '../src/utils/escapeHTML.js';
import { startOfToday } from '../src/utils/formatDate.js';
import { formatPrice } from '../src/utils/formatPrice.js';
import { formatOrderNumber } from '../src/utils/generateOrderNumber.js';
import { slugify } from '../src/utils/slugify.js';
import { parseEmoji, parseImageUrl, parsePrice, parseSortOrder, parseText } from '../src/utils/validateInput.js';
import { createSecretBox } from '../src/utils/secretBox.js';

test('formatting', () => {
  assert.equal(formatPrice(16000), '16\u00A0000\u00A0so‘m');
  assert.equal(formatPrice(4800000), '4\u00A0800\u00A0000\u00A0so‘m');
  assert.equal(formatOrderNumber(1), 'FZ-000001');
  assert.equal(formatOrderNumber(1234567), 'FZ-1234567');
  assert.equal(escapeHTML('<b>"A&B"</b>'), '&lt;b&gt;&quot;A&amp;B&quot;&lt;/b&gt;');
  assert.equal(startOfToday(new Date('2026-01-01T20:00:00Z')).toISOString(), '2026-01-01T19:00:00.000Z');
  assert.equal(startOfToday(new Date('2026-01-01T18:59:59Z')).toISOString(), '2025-12-31T19:00:00.000Z');
});

test('prices: unambiguous whole numbers only', () => {
  for (const raw of ['16000', '16 000', '16,000', '16.000', ' 16\u00A0000 so‘m', "16000 so'm", '16000 UZS']) {
    assert.equal(parsePrice(raw), 16000, raw);
  }
  assert.equal(parsePrice('1 200 000'), 1200000);
  for (const raw of ['', '0', '-5', '12.5', '1,50', '1.000,000', '1e5', '16000abc', '١٦٠٠٠', '1000000001', '99999999999999999999']) {
    assert.throws(() => parsePrice(raw), { name: 'AppError' }, raw);
  }
});

test('admin text input', () => {
  assert.equal(parseText('  A \n B  '), 'A B');
  assert.throws(() => parseText('   '), { name: 'AppError' });
  assert.throws(() => parseText('x'.repeat(65)), { name: 'AppError' });
  assert.equal(parseSortOrder(' 7 '), 7);
  assert.throws(() => parseSortOrder('-1'), { name: 'AppError' });
  for (const emoji of ['🎮', '⭐', '⚔️', '🇺🇿', '👨‍👩‍👧']) assert.equal(parseEmoji(emoji), emoji);
  for (const bad of ['a', '🎮 game', '']) assert.throws(() => parseEmoji(bad), { name: 'AppError' });
  assert.equal(parseImageUrl('https://example.com/a.png'), 'https://example.com/a.png');
  assert.equal(parseImageUrl('-'), null);
  assert.throws(() => parseImageUrl('javascript:alert(1)'), { name: 'AppError' });
});

test('customer information', () => {
  const valid = [
    ['pubg_player_id', ' 5123456789 ', '5123456789'],
    ['brawl_player_tag', '2ppOlyq8', '#2PP0LYQ8'],
    ['supercell_email', ' ism.familiya+1@gmail.com ', 'ism.familiya+1@gmail.com'],
    ['standoff_player_id', '12345678', '12345678'],
    ['roblox_username', '@Builder_2026', 'Builder_2026'],
    ['steam_account', 'gaben_1', 'gaben_1'],
    ['steam_account', 'https://steamcommunity.com/id/gaben/', 'https://steamcommunity.com/id/gaben/'],
    ['telegram_username', 'durov', '@durov'],
    ['telegram_username', 'https://t.me/durov', '@durov'],
    ['telegram_phone', '+998 90 123 45 67', '+998901234567'],
    ['telegram_phone', '998901234567', '+998901234567'],
    ['delivery_info', 'ID:  42', 'ID: 42'],
  ];
  for (const [key, raw, expected] of valid) assert.equal(parseCustomerField(key, raw), expected);
  const invalid = [
    ['pubg_player_id', 'abc'],
    ['pubg_player_id', '123'],
    ['brawl_player_tag', '#ABC'],
    ['supercell_email', 'gmail.com'],
    ['supercell_email', 'a b@gmail.com'],
    ['roblox_username', '_x_'],
    ['steam_account', 'https://evil.com/id/x'],
    ['telegram_username', '@a b'],
    ['telegram_phone', '12345'],
    ['telegram_phone', '+12345678901234567'],
    ['delivery_info', 'login: x parol: 123'],
    ['delivery_info', undefined],
    ['unknown', 'x'],
  ];
  for (const [key, raw] of invalid) assert.throws(() => parseCustomerField(key, raw), { name: 'AppError' }, `${key} ${raw}`);
});

test('environment validation reports every problem without leaking values', () => {
  assert.throws(
    () => loadEnv(undefined, { BOT_TOKEN: 'secret-value', ADMIN_TELEGRAM_ID: '@admin' }),
    (error) => {
      assert.ok(error instanceof EnvError);
      assert.match(error.message, /BOT_TOKEN/);
      assert.match(error.message, /MONGODB_URI is required/);
      assert.match(error.message, /ADMIN_TELEGRAM_ID/);
      assert.doesNotMatch(error.message, /secret-value/);
      return true;
    },
  );
});

test('Telegram is reached over IPv4 only', () => {
  const bot = createTelegraf({ BOT_TOKEN: 'x', TELEGRAM_API_ROOT: 'https://api.telegram.org' });
  assert.equal(bot.telegram.options.agent.options.family, 4);
});

test('rate limit warns once, then stays silent; the admin is exempt', async () => {
  const limiter = rateLimit(999, { max: 2, windowMs: 60_000 });
  const replies = [];
  let handled = 0;
  const update = (id) => limiter({ from: { id }, reply: (text) => replies.push(text) }, () => (handled += 1));
  for (let i = 0; i < 6; i += 1) await update(1);
  assert.equal(handled, 2);
  assert.equal(replies.length, 1);
  for (let i = 0; i < 6; i += 1) await update(999);
  assert.equal(handled, 8);
});

// The numbers below are copied from the specification, independently of the seed file.
test('seed catalog equals the specification', () => {
  const spec = {
    'Brawl Stars 💎': '30 Gems 16000|80 Gems 38000|170 Gems 70000|360 Gems 140000|950 Gems 350000|2000 Gems 700000|Brawl Pass 65000|Brawl Pass Plus 95000|Pro Pass 170000',
    'PUBG Mobile 💰': '60 UC 13000|120 UC 26000|180 UC 39000|325 UC 62000|385 UC 75000|660 UC 120000|720 UC 133000|985 UC 182000|1320 UC 240000|1800 UC 310000|2125 UC 370000|2460 UC 430000|3850 UC 580000|5650 UC 890000|8100 UC 1200000|16200 UC 2400000|24300 UC 3600000|32400 UC 4800000',
    'Standoff 2 🔫': '100 Gold 25000|500 Gold 97000|1000 Gold 180000|3000 Gold 390000|6000 Gold 780000|9000 Gold 1150000|GOLD PASS 120000|GOLD PASS +10 LVL 220000',
    'Roblox 👾': '40 Robux 10000|80 Robux 19000|120 Robux 29000|160 Robux 39000|200 Robux 49000|400/500 Robux 82000|800/1000 Robux 160000|1700/2000 Robux 315000|4500/5250 Robux 782000|10000/11000 Robux 1639000|580 Robux 99000|620 Robux 109000',
    'Steam 🎮': '1 USD 15000|2.5 USD 37500|5 USD 75000|10 USD 150000|15 USD 225000|20 USD 295000',
    'Telegram Stars ⭐': '50 Stars 15000|75 Stars 23000|100 Stars 28000|150 Stars 40000|200 Stars 54000|250 Stars 67000|350 Stars 93000|500 Stars 128000|750 Stars 189000|1000 Stars 245000|2500 Stars 600000|5000 Stars 1180000',
    'Telegram Premium 🌟': '1 Month 55000|3 Months 175000|6 Months 230000|12 Months 350000',
  };
  assert.deepEqual(CATALOG.map((game) => `${game.name} ${game.emoji}`), Object.keys(spec));
  for (const game of CATALOG) {
    const actual = game.products.map((product) => `${product.name} ${product.price}`).sort();
    assert.deepEqual(actual, spec[`${game.name} ${game.emoji}`].split('|').sort(), game.name);
    const slugs = new Set(game.products.map((product) => slugify(product.name)));
    assert.equal(slugs.size, game.products.length, `${game.name}: seed keys must be unique`);
  }
});

test('login data only opens with the same bot token and order', () => {
  const box = createSecretBox('1:token');
  const sealed = box.seal('parol 123', 'order1:roblox_password');
  assert.ok(!Buffer.from(sealed, 'base64').toString('latin1').includes('parol'));
  assert.notEqual(sealed, box.seal('parol 123', 'order1:roblox_password'));
  assert.equal(box.open(sealed, 'order1:roblox_password'), 'parol 123');
  assert.equal(box.open(sealed, 'order2:roblox_password'), null);
  assert.equal(createSecretBox('1:other').open(sealed, 'order1:roblox_password'), null);
  assert.equal(box.open('broken', 'order1:roblox_password'), null);
});
