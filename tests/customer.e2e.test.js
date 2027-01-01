import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ADMIN_ID, createPerson, freshDatabase, seedDatabase, skip, startFakeTelegram, startServer } from './helpers.js';

if (!skip) {
  let telegram, database, server, db, buyer, admin;

  before(async () => {
    telegram = await startFakeTelegram();
    database = await freshDatabase('customer');
    db = database.db;
    await seedDatabase(database.uri);
    server = await startServer({ telegram, uri: database.uri });
    await server.ready();
    buyer = createPerson(telegram, { id: 1, username: 'buyer_one', firstName: '<b>Ali & Co' });
    admin = createPerson(telegram, { id: ADMIN_ID, username: 'shop_admin' });
  });
  after(async () => {
    assert.equal(await server.stop(), 0, server.output());
    assert.doesNotMatch(server.output(), / ERROR /, server.output());
    assert.deepEqual(telegram.problems, []);
    telegram.close();
    await database.close();
  });

  test('/start registers the user and shows the main menu', async () => {
    await buyer.say('/start');
    assert.match(buyer.last().text, /FUZZY PAY/);
    assert.deepEqual(buyer.buttons().map((b) => b.text), ['🛍 Xaridni boshlash', '👤 Profil', '📦 Buyurtmalarim', '🧺 Savat', '🎁 Do‘stga ulashish', '📢 Kanallarimiz', '⭐ Mijozlar fikri', '📜 Qoidalar', 'ℹ️ Biz haqimizda', '💬 Qo‘llab-quvvatlash', '🇷🇺 Русский язык', '🇬🇧 English']);
    const user = await db.collection('users').findOne({ telegramId: 1 });
    assert.equal(user.username, 'buyer_one');
    assert.equal(buyer.last().method, 'sendPhoto');
    assert.ok(buyer.last().photo.uploadedBytes > 10_000, 'the picture is uploaded');
    assert.match(buyer.last().text, /Xush kelibsiz, &lt;b&gt;Ali &amp; Co!/);
    const share = new URL(buyer.buttons().find((b) => b.text.includes('ulashish')).url);
    assert.equal(share.searchParams.get('url'), 'https://t.me/fuzzy_pay_bot');

    await buyer.press('Qoidalar');
    assert.match(buyer.last().text, /O‘qishingiz shart[^]*qaytarilmaydi[^]*BLOK/);
    await buyer.press('Asosiy menyu');
    const calls = await buyer.press('Profil');
    assert.match(buyer.last().text, /<code>1<\/code>[^]*Jami buyurtmalar: <b>0/);
    assert.deepEqual(calls.filter((c) => c.chat_id === 1).map((c) => c.method), ['sendMessage', 'deleteMessage'], 'text replaces the picture');
    await buyer.press('Asosiy menyu');
    assert.equal(buyer.last().photo, 'uploaded-photo', 'the picture is not uploaded again');
    await buyer.press('Kanallarimiz');
    assert.deepEqual(buyer.buttons().slice(0, 2).map((b) => b.url), ['https://t.me/FUZZY_PAY', 'https://t.me/FUZZYuz']);
    await buyer.press('Asosiy menyu');
    await buyer.press('Biz haqimizda');
    assert.match(buyer.last().text, /raqamli mahsulotlar/);
  });

  test('support links to the admin', async () => {
    await buyer.pressData('s');
    assert.match(buyer.last().text, new RegExp(`tg://user\\?id=${ADMIN_ID}`));
    await admin.say('/start');
    await buyer.pressData('s');
    assert.equal(buyer.buttons()[0].url, 'https://t.me/shop_admin');
  });

  test('the catalog comes from MongoDB', async () => {
    await buyer.pressData('c');
    assert.deepEqual(
      buyer.buttons().slice(0, 7).map((b) => b.text),
      ['💎 Brawl Stars', '💰 PUBG Mobile', '🔫 Standoff 2', '👾 Roblox', '🎮 Steam', '⭐ Telegram Stars', '🌟 Telegram Premium'],
    );
    await buyer.press('PUBG Mobile');
    assert.equal(buyer.buttons().filter((b) => b.text.includes('UC')).length, 10);
    await buyer.press('➡️');
    assert.equal(buyer.buttons().filter((b) => b.text.includes('UC')).length, 8);
    await db.collection('games').updateOne({ slug: 'steam' }, { $set: { name: 'Steam X' } });
    await buyer.pressData('c');
    assert.ok(buyer.data('Steam X'));
  });

  test('full order flow with validation, a changed answer and a double tap', async () => {
    await buyer.press('PUBG Mobile');
    await buyer.press('60 UC — 13');
    assert.match(buyer.last().text, /13\u00A0000/);
    await buyer.press('Savatga qo‘shish');
    assert.match(buyer.last().text, /Savatda: <b>1 ta/);
    await buyer.press('Savatga o‘tish');
    await buyer.press('Buyurtma berish');
    assert.match(buyer.last().text, /Player ID/);
    assert.match(buyer.last().text, /Bu yerga parol yoki kod yozmang/);
    await buyer.say('not an id');
    assert.match(buyer.last().text, /⚠️ Player ID noto‘g‘ri/);
    await buyer.say('5123456789');
    assert.match(buyer.last().text, /Buyurtmani tasdiqlang/);
    assert.match(buyer.last().text, /DEMO/);
    const confirmation = buyer.data('o‘zgartirish');
    await buyer.press('Qoidalar');
    assert.match(buyer.last().text, /O‘qishingiz shart/);
    await buyer.pressData(confirmation);
    await buyer.say('5000000001');
    assert.match(buyer.last().text, /5000000001/);

    // Both taps arrive in the same polling batch, which Telegraf handles concurrently.
    const confirm = buyer.data('Tasdiqlash');
    const calls = await buyer.act([buyer.pressUpdate(confirm), buyer.pressUpdate(confirm)]);
    assert.equal(calls.filter((c) => c.chat_id === ADMIN_ID && /YANGI BUYURTMA/.test(c.text)).length, 1);
    const orders = await db.collection('orders').find().toArray();
    assert.equal(orders.length, 1);
    const [order] = orders;
    assert.equal(order.orderNumber, 'FZ-000001');
    assert.equal(order.priceSnapshot, 13000);
    assert.equal(order.productNameSnapshot, '60 UC');
    assert.equal(order.items.length, 1);
    assert.deepEqual([order.items[0].productName, order.items[0].amount, order.items[0].price, order.items[0].quantity], ['60 UC', '60', 13000, 1]);
    assert.equal(await db.collection('carts').countDocuments(), 0, 'the cart is empty after ordering');
    assert.equal(order.status, 'pending');
    assert.equal(order.paymentStatus, 'demo');
    assert.equal(order.adminNotified, true);
    assert.deepEqual(order.customerInfo, [{ key: 'pubg_player_id', label: 'Player ID', value: '5000000001' }]);
    assert.match(admin.last().text, /&lt;b&gt;Ali &amp; Co/);
    assert.match(buyer.last().text, /FZ-000001/);
  });

  test('a price change before confirmation is shown to the customer, never applied silently', async () => {
    const product = await db.collection('products').findOne({ seedKey: 'telegram-stars:100-stars' });
    // Telegram now logs in by default; this product is put back on the username field to cover that path.
    await db.collection('products').updateOne({ _id: product._id }, { $set: { requiredFields: ['telegram_username'] } });
    await buyer.startOrder(product._id);
    await buyer.press('O‘zimga: @buyer_one');
    assert.match(buyer.last().text, /28\u00A0000/);
    await db.collection('products').updateOne({ _id: product._id }, { $set: { price: 30000 } });
    await buyer.press('Tasdiqlash');
    assert.match(buyer.last().text, /Narx o‘zgardi/);
    assert.match(buyer.last().text, /30\u00A0000/);
    assert.equal(await db.collection('orders').countDocuments(), 1);
    await buyer.press('Tasdiqlash');
    const order = await db.collection('orders').findOne({ orderNumber: 'FZ-000002' });
    assert.equal(order.priceSnapshot, 30000);
    assert.equal(order.customerInfo[0].value, '@buyer_one');
  });

  test('inactive products and forged buttons are rejected', async () => {
    const product = await db.collection('products').findOne({ seedKey: 'steam:5-usd' });
    await buyer.startOrder(product._id);
    await buyer.say('gaben');
    await db.collection('products').updateOne({ _id: product._id }, { $set: { isActive: false } });
    await buyer.press('Tasdiqlash');
    assert.match(buyer.alert(), /sotuvda yo‘q/);
    for (const data of ['p:000000000000000000000000', 'g:000000000000000000000000:0', 'f:ok:0123456789abcdef', 'k:a:000000000000000000000000', 'y:000000000000000000000000', 'X:000000000000000000000000', 'whatever', 'o:000000000000000000000000']) {
      await buyer.pressData(data);
      assert.ok(buyer.alert(), data);
    }
    assert.equal(await db.collection('orders').countDocuments(), 2);
  });

  test('customers see only their own orders', async () => {
    await buyer.pressData('h:0');
    await buyer.press('FZ-000001');
    assert.match(buyer.last().text, /Kutilmoqda/);
    const order = await db.collection('orders').findOne({ orderNumber: 'FZ-000001' });
    const stranger = createPerson(telegram, { id: 2 });
    await stranger.pressData(`o:${order._id}`);
    assert.match(stranger.alert(), /topilmadi/);
    assert.equal(stranger.last(), undefined);
    await stranger.pressData('h:0');
    assert.match(stranger.last().text, /hali buyurtma yo‘q/);
  });

  test('leaving the form, /cancel and expiry end the conversation', async () => {
    const product = await db.collection('products').findOne({ seedKey: 'pubg-mobile:60-uc' });
    await buyer.startOrder(product._id);
    await buyer.pressData('m');
    await buyer.say('5123456789');
    assert.match(buyer.last().text, /Xush kelibsiz/);

    await buyer.startOrder(product._id);
    await buyer.say('/cancel');
    assert.equal(await db.collection('sessions').countDocuments({ telegramId: 1 }), 0);

    await buyer.startOrder(product._id);
    await db.collection('sessions').updateOne({ telegramId: 1 }, { $set: { expiresAt: new Date(0) } });
    const calls = await buyer.say('5123456789');
    assert.ok(calls.some((c) => /muddati tugagan/.test(c.text)));
  });

  test('non-admins cannot reach any admin function', async () => {
    await buyer.say('/admin');
    assert.match(buyer.last().text, /huquqi yo‘q/);
    const order = await db.collection('orders').findOne({ orderNumber: 'FZ-000001' });
    const before = buyer.messages().length;
    for (const data of ['a', 'a:g', 'a:p', 'a:o', 'a:u:0', `a:c:B:${order.userId}`, 'a:s', 'a:b', 'a:l:0', `a:o:s:${order._id}:confirmed`, `a:p:D:${order.items[0].productId}`, 'a:y', 'a:y:e', 'a:y:D', `a:o:r:${order._id}`, `a:o:n:${order._id}`, 'af:x']) {
      await buyer.pressData(data);
      assert.match(buyer.alert(), /Ruxsat yo‘q/, data);
    }
    assert.equal(buyer.messages().length, before);
    assert.equal((await db.collection('orders').findOne({ _id: order._id })).status, 'pending');
    assert.equal(await db.collection('adminlogs').countDocuments(), 0);
  });

  test('group chats are ignored', async () => {
    const before = telegram.calls.length;
    const update = buyer.textUpdate('/start');
    update.message.chat = { id: -5, type: 'group', title: 'G' };
    telegram.push(update);
    await buyer.say('/start');
    assert.ok(!telegram.calls.slice(before).some((c) => c.chat_id === -5));
  });

  test('open orders are limited', async () => {
    const user = await db.collection('users').findOne({ telegramId: 1 });
    const { _id, ...template } = await db.collection('orders').findOne({ userId: user._id, orderNumber: 'FZ-000001' });
    await db.collection('orders').insertMany(
      Array.from({ length: 8 }, (_, i) => ({ ...template, orderNumber: `X-${i}`, idempotencyKey: `x${i}` })),
    );
    await buyer.startOrder(template.items[0].productId);
    await buyer.say('5123456789');
    await buyer.press('Tasdiqlash');
    assert.match(buyer.alert(), /yakunlanmagan/);
  });
} else {
  test('customer flow', { skip });
}
