import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ADMIN_ID, createPerson, freshDatabase, skip, startFakeTelegram, startServer, waitFor } from './helpers.js';

if (!skip) {
  let telegram, database, server, db, buyer, admin;
  const product = (seedKey) => db.collection('products').findOne({ seedKey });
  const orderBy = (orderNumber) => db.collection('orders').findOne({ orderNumber });
  const toAdmin = (method) => telegram.calls.filter((c) => c.method === method && c.chat_id === ADMIN_ID);

  before(async () => {
    telegram = await startFakeTelegram();
    database = await freshDatabase('payment');
    db = database.db;
    server = await startServer({ telegram, uri: database.uri });
    await server.ready();
    buyer = createPerson(telegram, { id: 1, username: 'buyer_one' });
    admin = createPerson(telegram, { id: ADMIN_ID });
  });
  after(async () => {
    assert.equal(await server.stop(), 0, server.output());
    assert.doesNotMatch(server.output(), / ERROR /, server.output());
    assert.deepEqual(telegram.problems, []);
    telegram.close();
    await database.close();
  });

  const PASSWORD = '/S3cret <&> parol';
  const order = async (seedKey, answer, password = PASSWORD) => {
    await buyer.startOrder((await product(seedKey))._id);
    await buyer.say(answer);
    await buyer.press('Tasdiqlash');
    if (password) await buyer.say(password);
  };
  /** Everything the database holds, to prove that a value is nowhere in clear text. */
  const dump = async () => {
    const collections = await db.collections();
    return JSON.stringify(await Promise.all(collections.map((c) => c.find().toArray())));
  };

  test('cart: several products and quantities, plus, minus, limits', async () => {
    const [robux, uc, pass] = await Promise.all(['roblox:80-robux', 'pubg-mobile:60-uc', 'brawl-stars:pro-pass'].map(product));
    await buyer.pressData(`k:a:${robux._id}`);
    await buyer.pressData(`k:a:${uc._id}`);
    await buyer.pressData(`k:a:${pass._id}`);
    await buyer.press('Savatga o‘tish');
    await buyer.pressData(`k:p:${robux._id}`);
    assert.match(buyer.last().text, /80 Robux<\/b> × 2 = 38\u00A0000/);
    assert.match(buyer.last().text, /Jami: <b>221\u00A0000/);
    await buyer.pressData(`k:m:${pass._id}`);
    assert.match(buyer.last().text, /Jami: <b>51\u00A0000/);
    await db.collection('carts').updateOne({ telegramId: 1, 'items.productId': robux._id }, { $set: { 'items.$.quantity': 20 } });
    await buyer.pressData(`k:p:${robux._id}`);
    assert.match(buyer.alert(), /ko‘pi bilan 20/);
    await db.collection('carts').updateOne({ telegramId: 1, 'items.productId': robux._id }, { $set: { 'items.$.quantity': 2 } });
  });

  test('a product that is taken off sale leaves the cart', async () => {
    const steam = await product('steam:1-usd');
    await buyer.pressData(`k:a:${steam._id}`);
    await db.collection('products').updateOne({ _id: steam._id }, { $set: { isActive: false } });
    await buyer.pressData('k');
    assert.match(buyer.last().text, /savatdan chiqarildi/);
    assert.doesNotMatch(buyer.last().text, /1 USD/);
  });

  test('the admin enters the card, which ends DEMO mode', async () => {
    await admin.say('/admin');
    await admin.press('To‘lov ma’lumotlari');
    assert.match(admin.last().text, /DEMO/);
    await admin.press('Kiritish');
    await admin.say('salom');
    assert.match(admin.last().text, /⚠️ Karta/);
    await admin.say('8600 1111 2222 3333\nAli <Valiyev>');
    assert.match(admin.last().text, /Saqlandi/);
    assert.equal((await db.collection('adminlogs').findOne({ action: 'setting.update' })).targetId, 'payment_details');
  });

  test('checkout asks for each kind of information once, then for the password, then for the receipt', async () => {
    await buyer.pressData('k');
    await buyer.press('Buyurtma berish');
    assert.match(buyer.last().text, /Roblox <b>username/);
    await buyer.say('Builder_2026');
    assert.match(buyer.last().text, /Player ID/);
    await buyer.say('5123456789');
    assert.match(buyer.last().text, /Jami: <b>51\u00A0000/);
    const confirm = buyer.data('Tasdiqlash');
    await buyer.act([buyer.pressUpdate(confirm), buyer.pressUpdate(confirm)]);
    assert.match(buyer.last().text, /Roblox akkauntingiz <b>parolini/);
    assert.doesNotMatch(buyer.last().text, /8600/, 'the password comes before the payment');
    await buyer.say('123');
    assert.match(buyer.last().text, /6–100/);
    const calls = await buyer.say(PASSWORD);
    assert.ok(calls.some((c) => c.method === 'deleteMessage' && c.chat_id === 1), 'the typed password leaves the chat');
    assert.ok(!(await dump()).includes('S3cret'), 'the password is only stored encrypted');
    assert.ok(!toAdmin('sendMessage').some((c) => /S3cret|keldi/.test(c.text)));
    assert.match(buyer.last().text, /8600 1111 2222 3333[^]*Ali &lt;Valiyev&gt;/);
    assert.match(buyer.last().text, /51\u00A0000/);
    const saved = await orderBy('FZ-000001');
    assert.equal(await db.collection('orders').countDocuments(), 1);
    assert.deepEqual([saved.priceSnapshot, saved.paymentStatus, saved.status, saved.productNameSnapshot], [51000, 'awaiting', 'pending', '80 Robux ×2 +1']);
    assert.deepEqual(saved.items.map((i) => [i.productName, i.price, i.quantity]), [['80 Robux', 19000, 2], ['60 UC', 13000, 1]]);
    assert.deepEqual(saved.customerInfo.map((i) => i.value), ['Builder_2026', '5123456789']);
    assert.ok(!toAdmin('sendMessage').some((c) => /YANGI BUYURTMA/.test(c.text)), 'the admin hears about it once it is paid');
  });

  test('an unpaid order cannot be confirmed; a price change does not touch it', async () => {
    const saved = await orderBy('FZ-000001');
    await db.collection('products').updateOne({ seedKey: 'pubg-mobile:60-uc' }, { $set: { price: 99000 } });
    await admin.pressData(`a:o:s:${saved._id}:confirmed`);
    assert.match(admin.alert(), /chekini yubormagan/);
    await buyer.say('tolov qildim');
    assert.match(buyer.last().text, /chekining rasmini/);
    assert.equal((await orderBy('FZ-000001')).paymentStatus, 'awaiting');
  });

  test('receipt, rejection, second receipt, confirmation, completion', async () => {
    const { _id } = await orderBy('FZ-000001');
    await buyer.sendPhoto('receipt-1');
    assert.match(buyer.last().text, /Chek qabul qilindi/);
    assert.equal(toAdmin('sendPhoto').at(-1).photo, 'receipt-1');
    assert.match(admin.last().text, /YANGI BUYURTMA[^]*soxta/);
    await admin.press('Pul tushmagan');
    assert.equal((await orderBy('FZ-000001')).paymentStatus, 'failed');
    assert.match(buyer.last().text, /to‘lovni topa olmadi/);
    await admin.pressData(`a:o:n:${_id}`);
    assert.match(admin.alert(), /allaqachon/);

    await buyer.press('chek yuborish');
    await buyer.sendMedia({ document: { file_id: 'zip', file_unique_id: 'z', mime_type: 'application/zip' } });
    assert.match(buyer.last().text, /rasmini yuboring/);
    await buyer.sendMedia({ document: { file_id: 'pdf-1', file_unique_id: 'p', mime_type: 'application/pdf' } });
    assert.equal(toAdmin('sendDocument').at(-1).document, 'pdf-1');
    await admin.pressData(`a:o:k:${_id}:roblox_password`);
    assert.match(admin.alert(), /tasdiqlangan/, 'not readable before the money was confirmed');
    await admin.press('Pul tushdi');
    assert.deepEqual([(await orderBy('FZ-000001')).status, (await orderBy('FZ-000001')).paymentStatus], ['confirmed', 'paid']);
    assert.match(buyer.last().text, /Tasdiqlangan[^]*To‘lov tasdiqlangan/);
    await admin.press('Bajarishni boshlash');
    assert.match(buyer.last().text, /Bajarilmoqda/);
    const stranger = createPerson(telegram, { id: 3 });
    await stranger.pressData(`a:o:k:${_id}:roblox_password`);
    assert.ok(!stranger.messages().some((m) => /S3cret/.test(m.text)));
    const view = admin.data('Bajarildi');
    await admin.press('Roblox parolni ko‘rish');
    assert.match(admin.last().text, /<code>\/S3cret &lt;&amp;&gt; parol<\/code>/);
    assert.equal((await orderBy('FZ-000001')).secretMessageIds.length, 1);
    await admin.pressData(`a:o:q:${_id}:roblox_code`);
    assert.match(buyer.last().text, /Roblox kodini<\/b> darhol/);
    await buyer.press('Roblox email kodni kiritish');
    assert.match(buyer.last().text, /Roblox kodini/);
    await buyer.say('654 321');
    assert.match(admin.last().text, /Roblox email kod keldi/);
    await admin.press('ko‘rish');
    assert.match(admin.last().text, /<code>654321<\/code>/);
    assert.deepEqual((await orderBy('FZ-000001')).secrets.map((s) => s.key).sort(), ['roblox_code', 'roblox_password']);
    await admin.pressData(view);
    const calls = await admin.press('Ha: ');
    assert.ok(calls.some((c) => c.method === 'deleteMessage' && c.chat_id === ADMIN_ID), 'the shown password leaves the admin chat');
    assert.match(buyer.messages().at(-2).text, /Bajarilgan/);
    const finished = await orderBy('FZ-000001');
    assert.deepEqual([finished.customerInfo, finished.secrets, finished.secretMessageIds], [[], [], []]);
    assert.deepEqual(Object.keys(finished.paymentProof).sort(), ['fileUniqueId', 'submittedAt']);
    assert.deepEqual([finished.productNameSnapshot, finished.priceSnapshot], ['80 Robux ×2 +1', 51000]);
    assert.ok(!/Builder_2026|5123456789/.test(await dump()));
    assert.ok(!admin.buttons().some((b) => /Chekni|parol/.test(b.text)));
    await buyer.pressData(`z:${_id}:roblox_password`);
    assert.match(buyer.alert(), /endi kerak emas/);
    await admin.pressData('a:s');
    assert.match(admin.last().text, /to‘lovi tasdiqlangan: <b>51\u00A0000/);
  });

  test('a late receipt is accepted without the conversation; a reused picture is flagged', async () => {
    await order('roblox:40-robux', 'Builder_2026');
    await db.collection('sessions').updateOne({ telegramId: 1 }, { $set: { expiresAt: new Date(0) } });
    await buyer.sendPhoto('receipt-1b');
    assert.equal((await orderBy('FZ-000002')).paymentStatus, 'review');
    await order('roblox:40-robux', 'Builder_2026');
    await db.collection('orders').updateOne({ orderNumber: 'FZ-000003' }, { $set: { createdAt: new Date(Date.now() - 3 * 86_400_000) } });
    await buyer.sendPhoto('receipt-1b');
    assert.match(admin.last().text, /🚨[^]*FZ-000002[^]*⏰/);
  });

  test('the Supercell code is requested by the admin and expires', async () => {
    await db.collection('orders').updateMany({ status: 'pending' }, { $set: { status: 'cancelled' } });
    await order('brawl-stars:30-gems', 'ism@gmail.com', null);
    assert.match(buyer.last().text, /8600/, 'no code is asked in advance');
    await buyer.sendPhoto('receipt-code');
    await admin.press('Pul tushdi');
    await admin.press('Supercell kod so‘rash');
    await buyer.press('Supercell kodni kiritish');
    await buyer.say('12-34');
    assert.match(buyer.last().text, /6 ta raqam/);
    await buyer.say('123 456');
    assert.match(admin.last().text, /Supercell kod keldi/);
    await admin.press('ko‘rish');
    assert.match(admin.last().text, /<code>123456<\/code>/);
    const saved = await db.collection('orders').findOne({ 'customerInfo.value': 'ism@gmail.com' });
    await db.collection('orders').updateOne({ _id: saved._id }, { $set: { 'secrets.0.expiresAt': new Date(0) } });
    await admin.pressData(`a:o:k:${saved._id}:supercell_code`);
    assert.match(admin.alert(), /muddati tugagan/);
    await admin.pressData(`a:o:s:${saved._id}:cancelled`);
    const cancelled = await db.collection('orders').findOne({ _id: saved._id });
    assert.deepEqual([cancelled.status, cancelled.customerInfo, cancelled.secrets, cancelled.paymentProof.fileId], ['cancelled', [], [], 'receipt-code']);
  });

  test('with several unpaid orders the customer picks one; unpaid orders can be cancelled', async () => {
    await order('roblox:40-robux', 'Builder_2026');
    await order('roblox:80-robux', 'Builder_2026');
    await buyer.pressData('m');
    await buyer.sendPhoto('receipt-2');
    assert.match(buyer.last().text, /qaysi buyurtma/);
    await buyer.press('FZ-000005');
    await buyer.sendPhoto('receipt-2');
    assert.equal((await orderBy('FZ-000005')).paymentStatus, 'review');
    assert.equal((await orderBy('FZ-000006')).paymentStatus, 'awaiting');
    const inReview = await orderBy('FZ-000005');
    await buyer.pressData(`X:${inReview._id}`);
    assert.match(buyer.alert(), /bekor qilib bo‘lmaydi/);
    const stranger = createPerson(telegram, { id: 2 });
    const { _id } = await orderBy('FZ-000006');
    for (const data of [`y:${_id}`, `X:${_id}`]) {
      await stranger.pressData(data);
      assert.ok(stranger.alert(), data);
    }
    await buyer.pressData(`y:${_id}`);
    await buyer.press('bekor qilish');
    await buyer.press('Ha, bekor');
    assert.equal((await orderBy('FZ-000006')).status, 'cancelled');
  });

  test('a restart removes expired login data and messages that still show some', async () => {
    const { _id } = await orderBy('FZ-000002');
    const old = { key: 'roblox_password', data: 'x', expiresAt: new Date(0) };
    await db.collection('orders').updateOne({ _id }, { $set: { secrets: [old], secretMessageIds: [4242] } });
    assert.equal(await server.stop(), 0, server.output());
    server = await startServer({ telegram, uri: database.uri });
    await server.ready();
    const cleaned = await waitFor(async () => {
      const order = await db.collection('orders').findOne({ _id });
      return order.secrets.length + order.secretMessageIds.length === 0 && order;
    }, 'the cleanup');
    assert.ok(cleaned);
    assert.ok(toAdmin('deleteMessage').some((c) => c.message_id === 4242));
  });

  test('orders from before the cart are still shown', async () => {
    const user = await db.collection('users').findOne({ telegramId: 1 });
    const { insertedId } = await db.collection('orders').insertOne({
      orderNumber: 'FZ-000900', userId: user._id, productId: (await product('roblox:40-robux'))._id, gameNameSnapshot: 'PUBG Mobile',
      productNameSnapshot: '325 UC', amountSnapshot: '325', priceSnapshot: 62000, currency: 'UZS', customerInfo: [{ key: 'pubg_player_id', label: 'Player ID', value: '5123456789' }],
      status: 'pending', paymentProvider: 'demo', paymentStatus: 'demo', idempotencyKey: 'old', adminNotified: true, createdAt: new Date(), updatedAt: new Date(),
    });
    await buyer.pressData(`o:${insertedId}`);
    assert.match(buyer.last().text, /PUBG Mobile — <b>325 UC<\/b> = 62\u00A0000/);
    await admin.pressData(`a:o:s:${insertedId}:confirmed`);
    const old = await db.collection('orders').findOne({ _id: insertedId });
    assert.deepEqual([old.status, old.paymentStatus], ['confirmed', 'demo']);
  });
} else {
  test('payment flow', { skip });
}
