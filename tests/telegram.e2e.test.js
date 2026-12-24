import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ADMIN_ID, createPerson, freshDatabase, skip, startFakeTelegram, startServer } from './helpers.js';

// Telegram Stars/Premium delivered by logging in to the customer's own Telegram account.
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

  const usePhone = async (seedKey) => {
    const item = await product(seedKey);
    await db.collection('products').updateOne({ _id: item._id }, { $set: { requiredFields: ['telegram_phone'] } });
    return item;
  };

  async function inWork(seedKey, phone = '+998 90 123 45 67') {
    const buyer = createPerson(telegram, { id: (nextId += 1) });
    const item = await usePhone(seedKey);
    await buyer.startOrder(item._id);
    await buyer.say(phone);
    await buyer.press('Tasdiqlash');
    const order = await orders().find().sort({ _id: -1 }).next();
    await buyer.sendPhoto(`receipt-${nextId}`);
    await admin.pressData(`a:o:s:${order._id}:confirmed`);
    return { buyer, order };
  }

  test('the admin can require the phone and it is normalized', async () => {
    const item = await product('telegram-stars:50-stars');
    await admin.pressData(`a:p:f:${item._id}`);
    assert.ok(admin.buttons().some((b) => /Telegram raqam/.test(b.text)), 'the field is offered');
    await admin.pressData(`a:p:F:${item._id}:telegram_phone`);
    assert.deepEqual((await product('telegram-stars:50-stars')).requiredFields, ['telegram_phone']);
    const { order } = await inWork('telegram-stars:50-stars');
    assert.equal(order.customerInfo[0].value, '+998901234567');
    assert.match(admin.last().text, /Telegram kod: kerak bo‘lsa so‘rang/);
  });

  test('the login code is requested, typed without the button, and the cloud password follows', async () => {
    const { buyer, order } = await inWork('telegram-premium:1-month');
    await admin.pressData(`a:o:q:${order._id}:telegram_login_code`);
    assert.match(admin.last().text, /Telegram kod: ⏳ so‘raldi/);
    assert.match(buyer.last().text, /5 xonali/);
    const calls = await buyer.say('1 2 3 4 5');
    assert.ok(calls.some((c) => c.method === 'deleteMessage' && c.chat_id === buyer.id), 'the code leaves the chat');
    assert.match(admin.last().text, /Telegram kod keldi/);
    assert.ok(!(await reload(order)).secrets.find((s) => s.key === 'telegram_login_code')?.data.includes('12345'), 'stored encrypted');
    await admin.press('ko‘rish');
    assert.match(admin.last().text, /<code>12345<\/code>\n🕒 hozirgina/);

    await admin.pressData(`a:o:q:${order._id}:telegram_cloud_password`);
    assert.match(buyer.last().text, /2-bosqich/);
    await buyer.press('kiritish');
    await buyer.say('My Secret Pass 1');
    assert.match(admin.last().text, /Telegram 2-bosqich parol keldi/);
    await admin.press('ko‘rish');
    assert.match(admin.last().text, /<code>My Secret Pass 1<\/code>/);
    assert.deepEqual(await keys(order), ['telegram_cloud_password', 'telegram_login_code']);
  });

  test('the customer can answer that they have no cloud password, and it is reported once', async () => {
    const { buyer, order } = await inWork('telegram-stars:50-stars');
    await admin.pressData(`a:o:q:${order._id}:telegram_cloud_password`);
    assert.ok(buyer.buttons().some((b) => /Menda bunday parol yo‘q/.test(b.text)));
    const reported = () => admin.messages().filter((m) => /2-bosqich parol» kelmadi/.test(m.text)).length;
    await buyer.press('Menda bunday parol yo‘q');
    assert.match(buyer.last().text, /Adminga xabar berdik/);
    assert.equal(reported(), 1);
    await buyer.pressData(`w:${order._id}:no:telegram_cloud_password`);
    assert.equal(reported(), 1, 'reported only once');
    await admin.pressData(`a:o:v:${order._id}`);
    assert.match(admin.last().text, /2-bosqich parol: ❓ mijozda yo‘q/);
  });

  test('a completed order erases the phone, the code and the password', async () => {
    const { buyer, order } = await inWork('telegram-stars:50-stars');
    await admin.pressData(`a:o:q:${order._id}:telegram_login_code`);
    await buyer.say('54321');
    for (const status of ['processing', 'completed']) await admin.pressData(`a:o:s:${order._id}:${status}`);
    const done = await reload(order);
    assert.deepEqual([done.customerInfo, done.secrets, done.secretRequests], [[], [], []]);
  });
} else {
  test('telegram login delivery', { skip });
}
