import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { after, before, test } from 'node:test';
import { EN } from '../src/locales/en.js';
import { ADMIN_ID, createPerson, freshDatabase, seedDatabase, skip, startFakeTelegram, startServer, TOKEN } from './helpers.js';

// Customers who read Russian or English and the Uzbek-speaking admin of the same order.
if (!skip) {
  let telegram, database, server, db, admin;

  /** Latin text a Russian message may contain: names of games, products, companies and people, commands and data. */
  const NAMES =
    /<[^>]+>|https?:\S+|@\w+|\/(start|cancel)\b|\b(FUZZY|PAY|FZ-\d+|PUBG|Mobile|UC|Brawl|Stars|Gems|Pass|Plus|Pro|LVL|Roblox|Robux|Standoff|Gold|Steam|USD|Telegram|Premium|Player|Tag|ID|Supercell|Gmail|email|username|display|name|Builder_\w+|Google|Authenticator|Backup|Codes|Approve|Deny|Are you trying to log in( to a new device)?|PIN|CVV|SMS|PDF|JPG|PNG|Mini|App|Ali|Valiyev|Ivan|Month|Months|ism@gmail\.com|steam_login)\b|O‘zbek tili|🇬🇧 English/gi;
  const uzbekIn = (text) => (text ?? '').replace(NAMES, ' ').match(/[a-z‘’]{2,}/gi) ?? [];
  const textsOf = (message) => [message.text, message.caption, ...(message.reply_markup?.inline_keyboard ?? []).flat().map((button) => button.text)];

  // English and Uzbek share the alphabet, so words that occur only on one side of the dictionary tell them apart.
  const wordsOf = (texts) => new Set(texts.flatMap((text) => text.replace(/<[^>]+>|https?:\S+/g, ' ').toLowerCase().match(/[a-z‘’]{3,}/g) ?? []));
  const [uzbekWords, englishWords] = [wordsOf([...EN.keys()]), wordsOf([...EN.values()])];
  const onlyIn = (words, others, text) => [...wordsOf([text ?? ''])].filter((word) => words.has(word) && !others.has(word));
  const leftIn = {
    ru: uzbekIn,
    en: (text) => onlyIn(uzbekWords, englishWords, (text ?? '').replace('O‘zbek tili', '')),
  };
  function assertTranslated(language, messages) {
    for (const message of messages) for (const text of textsOf(message)) assert.deepEqual(leftIn[language](text), [], text);
  }

  const signed = (user) => {
    const params = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), query_id: 'AAA', user: JSON.stringify(user) });
    const check = [...params.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, value]) => `${key}=${value}`).join('\n');
    params.set('hash', createHmac('sha256', createHmac('sha256', 'WebAppData').update(TOKEN).digest()).update(check).digest('hex'));
    return params.toString();
  };
  async function call(initData, path, { method = 'GET', body } = {}) {
    const res = await fetch(`http://127.0.0.1:${server.port}/api${path}`, {
      method,
      headers: { 'x-telegram-init-data': initData, 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    return { status: res.status, data: await res.json() };
  }

  before(async () => {
    telegram = await startFakeTelegram();
    database = await freshDatabase('language');
    db = database.db;
    await seedDatabase(database.uri);
    server = await startServer({ telegram, uri: database.uri, env: { PAYMENT_DETAILS: '8600 1111 2222 3333|Ali Valiyev' } });
    await server.ready();
    admin = createPerson(telegram, { id: ADMIN_ID });
  });
  after(async () => {
    assert.equal(await server.stop(), 0, server.output());
    assert.doesNotMatch(server.output(), / ERROR /, server.output());
    assert.deepEqual(telegram.problems, []);
    telegram.close();
    await database.close();
  });

  const product = (seedKey) => db.collection('products').findOne({ seedKey });
  const newest = () => db.collection('orders').find().sort({ _id: -1 }).next();

  const WALKS = {
    ru: {
      review: 'Всё отлично, спасибо',
      invalid: /Неверно указано/,
      confirm: /Подтвердите заказ[\s\S]*сум/,
      pay: /Данные для оплаты/,
      changed: /Статус вашего заказа изменился[\s\S]*Подтверждён/,
      onlyThree: /только 3/,
      rate: /Вам понравился наш сервис/,
    },
    en: {
      review: 'Great, thanks a lot',
      invalid: /is not valid/,
      confirm: /Confirm your order[\s\S]*UZS/,
      pay: /Payment details/,
      changed: /Your order status has changed[\s\S]*Confirmed/,
      onlyThree: /only 3/,
      rate: /Did you like our service/,
    },
  };
  for (const [language, expected] of Object.entries(WALKS)) test(`a customer goes all the way in their language without one Uzbek word, while the admin reads Uzbek: ${language}`, async () => {
    const seenByAdmin = admin.messages().length;
    const buyer = createPerson(telegram, { id: language === 'ru' ? 501 : 505, firstName: 'Ivan', username: `ivan_${language}`, languageCode: language });
    if (language !== 'ru') await buyer.pressData(`l:${language}`); // only Russian is recognized from Telegram
    await buyer.say('/start');
    for (const data of ['u', 's', 'j', 'i', 'r', 'v:0', 'h:0', 'k', 'c']) await buyer.pressData(data);
    for (const game of await db.collection('games').find().toArray()) await buyer.pressData(`g:${game._id}:0`);
    await buyer.pressData('k:go');
    assert.deepEqual(leftIn[language](buyer.alert()), []);

    await buyer.startOrder((await product('roblox:80-robux'))._id);
    await buyer.say('x'); // refused
    assert.match(buyer.last().text, expected.invalid);
    await buyer.say('Builder_2026');
    assert.match(buyer.last().text, expected.confirm);
    await buyer.pressData(buyer.buttons()[0].callback_data);
    await buyer.say('12'); // too short
    await buyer.say('Parol12345');
    assert.match(buyer.last().text, expected.pay);
    await buyer.sendPhoto(`receipt-${language}`);
    const order = await newest();

    // The admin hears about the same order in Uzbek.
    const announced = admin.messages().slice(seenByAdmin).find(({ text }) => text?.includes('YANGI BUYURTMA'));
    assert.match(announced.text, /Holat: <b>⏳ Kutilmoqda<\/b>[\s\S]*To‘lov: 🧾 Chek tekshirilmoqda/);
    assert.match(announced.text, /so‘m/);

    // What the admin does reaches the customer in their language.
    await admin.pressData(`a:o:s:${order._id}:confirmed`);
    assert.match(buyer.last().text, expected.changed);
    assert.match(admin.last().text, /Tasdiqlangan/, 'the admin still sees Uzbek');
    for (const key of ['roblox_code', 'roblox_app_code', 'roblox_backup_code', 'roblox_password']) await admin.pressData(`a:o:q:${order._id}:${key}`);
    await admin.pressData(`a:o:q:${order._id}:roblox_code`);
    await buyer.pressData(`z:${order._id}:roblox_code`);
    await buyer.say('12'); // refused
    await buyer.say('123456');
    assert.match(admin.messages().at(-1).text, /Roblox email kod keldi/);
    await admin.pressData(`a:o:q:${order._id}:roblox_backup_code`);
    await buyer.pressData(`w:${order._id}:no:roblox_backup_code`);
    await admin.pressData(`a:o:g:${order._id}`);
    await buyer.pressData(`w:${order._id}:missing`);
    await buyer.pressData(`w:${order._id}:approved`);
    await admin.pressData(`a:o:xp:${order._id}`);
    await admin.sendPhoto('six-games');
    for (const n of [1, 2, 3, 4]) await buyer.pressData(`w:${order._id}:xp:${n}`);
    assert.match(buyer.alert(), expected.onlyThree);
    await buyer.pressData(`w:${order._id}:xpok`);
    await buyer.pressData(`o:${order._id}`);
    await admin.pressData(`a:o:s:${order._id}:completed`);
    assert.match(buyer.last().text, expected.rate);
    await buyer.pressData(`e:${order._id}:5`);
    await buyer.pressData('f:an');
    await buyer.say(expected.review);
    await buyer.pressData('no-such-button');
    await buyer.say('/cancel');

    assertTranslated(language, buyer.messages());
    assert.ok(buyer.messages().length > 40, String(buyer.messages().length));
    const adminTexts = admin.messages().slice(seenByAdmin).flatMap(textsOf).filter(Boolean).join('\n').replaceAll(expected.review, '');
    assert.doesNotMatch(adminTexts, /[а-яё]{3,}/i, 'nothing in Russian reaches the admin');
    for (const text of Object.values(expected)) if (text instanceof RegExp) assert.doesNotMatch(adminTexts, text, 'nothing translated reaches the admin');
  });

  test('deliveries by logging in to Telegram are asked for in Russian too', async () => {
    await db.collection('products').updateOne({ seedKey: 'telegram-stars:50-stars' }, { $set: { requiredFields: ['telegram_phone'] } });
    const buyer = createPerson(telegram, { id: 502, firstName: 'Ivan', languageCode: 'ru' });
    await buyer.startOrder((await product('telegram-stars:50-stars'))._id);
    await buyer.say('+998901234567');
    await buyer.press('Подтвердить');
    const order = await newest();
    await buyer.pressData(`x:${order._id}`);
    await buyer.pressData(`y:${order._id}`);
    await buyer.sendPhoto('receipt-ru-2');
    await admin.pressData(`a:o:n:${order._id}`); // the money was not found
    assert.match(buyer.last().text, /не нашёл вашу оплату/);
    await buyer.sendPhoto('receipt-ru-3');
    await admin.pressData(`a:o:s:${order._id}:confirmed`);
    await admin.pressData(`a:o:tg:${order._id}`);
    assert.match(buyer.last().text, /Облачный пароль/);
    await buyer.pressData(`z:${order._id}:telegram_login_code`);
    await buyer.pressData(`z:${order._id}:telegram_cloud_password`);
    assertTranslated('ru', buyer.messages());
  });

  test('one tap changes the language, in the bot and in the Mini App', async () => {
    const user = { id: 503, first_name: 'Ivan', language_code: 'en' };
    const buyer = createPerson(telegram, { id: 503, firstName: 'Ivan', languageCode: 'en' });
    const init = signed(user);
    await buyer.say('/start');
    assert.match(buyer.last().caption, /Xush kelibsiz/);
    await buyer.press('Русский язык');
    assert.match(buyer.last().caption, /Добро пожаловать/);
    await buyer.say('/start');
    assert.match(buyer.last().caption, /Добро пожаловать/, 'remembered');

    assert.equal((await call(init, '/config')).data.language, 'ru', 'the Mini App opens in the same language');
    const shop = (await call(init, '/catalog')).data;
    assert.equal(shop.fields.roblox_username.label, 'Имя пользователя Roblox');
    assert.equal(shop.games.find(({ slug }) => slug === 'steam').description, 'Пополнение Steam в USD');
    for (const { label, prompt } of Object.values(shop.fields)) assert.deepEqual([...uzbekIn(label), ...uzbekIn(prompt)], []);
    const refused = await call(init, '/orders', { method: 'POST', body: {} });
    assert.equal(refused.status, 400);
    assert.match(refused.data.error, /Начните оформление/);

    const commands = () => telegram.calls.findLast((c) => c.method === 'setMyCommands' && c.scope?.chat_id === 503).commands;
    assert.equal(commands()[0].description, 'Главное меню');
    assert.deepEqual((await call(init, '/language', { method: 'POST', body: { language: 'en' } })).data, { language: 'en' });
    const english = (await call(init, '/catalog')).data;
    assert.equal(english.games.find(({ slug }) => slug === 'steam').description, 'Steam balance top-up in USD');
    for (const { label, prompt } of Object.values(english.fields)) assert.deepEqual([...leftIn.en(label), ...leftIn.en(prompt)], []);
    await buyer.say('/start');
    assert.match(buyer.last().caption, /Welcome, Ivan!/);
    assert.deepEqual(buyer.buttons().slice(-2).map((b) => b.text), ['🇺🇿 O‘zbek tili', '🇷🇺 Русский язык']);
    assert.equal(commands()[0].description, 'Main menu', 'the / commands follow');

    assert.equal((await call(init, '/language', { method: 'POST', body: { language: 'de' } })).status, 400);
    assert.deepEqual((await call(init, '/language', { method: 'POST', body: { language: 'uz' } })).data, { language: 'uz' });
    assert.equal((await call(init, '/config')).data.language, 'uz');
    assert.equal((await call(init, '/catalog')).data.fields.roblox_username.label, 'Roblox username');
    await buyer.say('/start');
    assert.match(buyer.last().caption, /Xush kelibsiz/, 'the bot follows the Mini App');
  });

  test('the admin panel stays Uzbek for an admin with a Russian Telegram', async () => {
    const init = signed({ id: ADMIN_ID, first_name: 'Admin', language_code: 'ru' });
    const orders = (await call(init, '/admin/orders')).data.orders;
    assert.ok(orders.length > 0);
    assert.doesNotMatch(JSON.stringify(orders), /[а-яё]{3,}/i);
    const russianAdmin = createPerson(telegram, { id: ADMIN_ID, languageCode: 'ru' });
    for (const data of ['a', 'a:o', 'a:r', 'a:p', 'a:s']) await russianAdmin.pressData(data);
    assert.doesNotMatch(russianAdmin.messages().slice(-5).flatMap(textsOf).filter(Boolean).join('\n'), /[а-яё]{3,}/i);
  });

  test('a rule the admin has rewritten is shown as written', async () => {
    const { value } = await db.collection('settings').findOne({ key: 'rules_text' });
    await db.collection('settings').updateOne({ key: 'rules_text' }, { $set: { value: `${value}\n\nYangi qoida` } });
    const buyer = createPerson(telegram, { id: 504, firstName: 'Ivan', languageCode: 'ru' });
    await buyer.pressData('r');
    assert.match(buyer.last().text, /Деньги не возвращаются[\s\S]*Yangi qoida/);
  });
}
