import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ADMIN_ID, createPerson, freshDatabase, skip, startFakeTelegram, startServer } from './helpers.js';

// Telegram Stars/Premium deliver by username by default. The account-login method (phone + code + cloud
// password) stays available for the admin to choose, and is exercised here by forcing a product onto it.
if (!skip) {
  let telegram, database, server, db, admin;
  let nextId = 20;
  const orders = () => db.collection('orders');
  const reload = ({ _id }) => orders().findOne({ _id });
  const product = (seedKey) => db.collection('products').findOne({ seedKey });
  const keys = async (item) => (await reload(item)).secrets.map(({ key }) => key).sort();

  before(async () => {
    telegram = await startFakeTelegram();
    database = await freshDatabase('telegram');
    db = database.db;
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

  async function inWork(seedKey, phone = '+998 90 123 45 67') {
    const buyer = createPerson(telegram, { id: (nextId += 1) });
    const item = await product(seedKey);
    // Force the account-login method so these tests cover that still-available flow, whatever the seeded default.
    await db.collection('products').updateOne({ _id: item._id }, { $set: { requiredFields: ['telegram_phone'] } });
    await buyer.startOrder(item._id);
    await buyer.say(phone);
    await buyer.press('Tasdiqlash');
    const order = await orders().find().sort({ _id: -1 }).next();
    await buyer.sendPhoto(`receipt-${nextId}`);
    await admin.pressData(`a:o:s:${order._id}:confirmed`);
    return { buyer, order };
  }

  test('Telegram products deliver by username by default; the login method still normalizes the phone', async () => {
    assert.deepEqual((await product('telegram-premium:1-month')).requiredFields, ['telegram_username']);
    assert.deepEqual((await product('telegram-stars:50-stars')).requiredFields, ['telegram_username']);
    const { order } = await inWork('telegram-stars:50-stars');
    assert.equal(order.customerInfo[0].value, '+998901234567');
    // The admin sees one combined button and a hint, not a request button per secret.
    assert.ok(admin.buttons().some((b) => /Kirdim/.test(b.text)));
    assert.doesNotMatch(admin.last().text, /Telegram kod:/);
    assert.match(admin.last().text, /pastdagi tugma bilan kod va 2-bosqich/);
  });

  test('one admin action asks the customer for the code and the cloud password together', async () => {
    const { buyer, order } = await inWork('telegram-premium:1-month');
    await admin.press('Kirdim');
    assert.match(buyer.last().text, /Kirish kodi[^]*2-bosqichli parol/);
    assert.ok(buyer.buttons().some((b) => /Menda bunday parol yo‘q/.test(b.text)));
    assert.match(admin.last().text, /Telegram kod: ⏳[^]*2-bosqich parol: ⏳/);

    const calls = await buyer.say('1 2 3 4 5');
    assert.ok(calls.some((c) => c.method === 'deleteMessage' && c.chat_id === buyer.id), 'the code leaves the chat');
    assert.match(admin.last().text, /Telegram kod keldi/);
    await buyer.press('2-bosqich parolni kiritish');
    await buyer.say('My Secret Pass 1');
    assert.match(admin.last().text, /2-bosqich parol keldi/);
    assert.deepEqual(await keys(order), ['telegram_cloud_password', 'telegram_login_code']);

    await admin.pressData(`a:o:k:${order._id}:telegram_login_code`);
    assert.match(admin.last().text, /<code>12345<\/code>/);
    await admin.pressData(`a:o:k:${order._id}:telegram_cloud_password`);
    assert.match(admin.last().text, /<code>My Secret Pass 1<\/code>/);
  });

  test('the customer can answer that there is no cloud password, and it is reported once', async () => {
    const { buyer, order } = await inWork('telegram-stars:50-stars');
    await admin.pressData(`a:o:tg:${order._id}`);
    const reported = () => admin.messages().filter((m) => /2-bosqich parol» kelmadi/.test(m.text)).length;
    await buyer.press('Menda bunday parol yo‘q');
    assert.match(buyer.last().text, /Adminga xabar berdik/);
    assert.equal(reported(), 1);
    await buyer.pressData(`w:${order._id}:no:telegram_cloud_password`);
    assert.equal(reported(), 1, 'reported only once');
    await admin.pressData(`a:o:v:${order._id}`);
    assert.match(admin.last().text, /2-bosqich parol: ❓ mijozda yo‘q/);
    assert.ok(admin.data('Kod/parolni qayta so‘rash'), 'the pair can be asked again');
  });

  test('the admin can finish a confirmed order directly, and the customer is told to check it', async () => {
    const { buyer, order } = await inWork('telegram-stars:50-stars');
    assert.ok(admin.buttons().some((b) => /Bajarildi/.test(b.text)), 'offered without starting processing first');
    await admin.press('Bajarildi');
    assert.match(admin.last().text, /qaytarib bo‘lmaydi/);
    await admin.press('Ha: ');
    assert.equal((await reload(order)).status, 'completed');
    assert.match(buyer.messages().at(-2).text, /bajarildi[^]*tekshir/i);
    assert.match(buyer.last().text, /baholang/);
  });

  test('the admin can confirm an unpaid order by hand, then work on it', async () => {
    const buyer = createPerson(telegram, { id: (nextId += 1) });
    await buyer.startOrder((await product('pubg-mobile:60-uc'))._id);
    await buyer.say('5123456789');
    await buyer.press('Tasdiqlash');
    const o = await orders().find().sort({ _id: -1 }).next();
    assert.equal(o.paymentStatus, 'awaiting', 'no receipt yet');
    await admin.pressData(`a:o:v:${o._id}`);
    assert.ok(admin.buttons().some((b) => /Buyurtma bilan ishlash/.test(b.text)));
    await admin.press('Buyurtma bilan ishlash');
    assert.match(admin.last().text, /chek yubormagan/);
    await admin.press('ishlashni boshlayman');
    const done = await reload(o);
    assert.deepEqual([done.status, done.paymentStatus], ['confirmed', 'paid']);
    assert.match(buyer.last().text, /holati o‘zgardi[^]*Tasdiqlangan/);
    assert.ok(admin.buttons().some((b) => /Bajarildi/.test(b.text)), 'the work buttons are now open');
  });

  test('a completed order erases the phone, the code and the password', async () => {
    const { buyer, order } = await inWork('telegram-stars:50-stars');
    await admin.pressData(`a:o:tg:${order._id}`);
    await buyer.say('54321');
    await buyer.press('2-bosqich parolni kiritish');
    await buyer.say('pw pw pw');
    for (const status of ['processing', 'completed']) await admin.pressData(`a:o:s:${order._id}:${status}`);
    const done = await reload(order);
    assert.deepEqual([done.customerInfo, done.secrets, done.secretRequests], [[], [], []]);
  });
} else {
  test('telegram login delivery', { skip });
}
