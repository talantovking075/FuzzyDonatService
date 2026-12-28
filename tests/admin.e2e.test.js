import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ADMIN_ID, createPerson, freshDatabase, seedDatabase, skip, startFakeTelegram, startServer } from './helpers.js';

if (!skip) {
  let telegram, database, server, db, buyer, admin;
  const product = (seedKey) => db.collection('products').findOne({ seedKey });
  const lastLog = () => db.collection('adminlogs').find().sort({ _id: -1 }).next();

  async function order(seedKey, answer) {
    await buyer.startOrder((await product(seedKey))._id);
    await buyer.say(answer);
    await buyer.press('Tasdiqlash');
    return db.collection('orders').find().sort({ _id: -1 }).next();
  }

  before(async () => {
    telegram = await startFakeTelegram();
    database = await freshDatabase('admin');
    db = database.db;
    await seedDatabase(database.uri);
    assert.equal(await db.collection('products').countDocuments({ priceVerified: true }), 69);
    server = await startServer({ telegram, uri: database.uri });
    await server.ready();
    await db.collection('products').updateMany({}, { $set: { priceVerified: false } });
    buyer = createPerson(telegram, { id: 1, username: 'buyer_one' });
    admin = createPerson(telegram, { id: ADMIN_ID, username: 'shop_admin' });
    await buyer.say('/start');
  });
  after(async () => {
    assert.equal(await server.stop(), 0, server.output());
    assert.doesNotMatch(server.output(), / ERROR /, server.output());
    assert.deepEqual(telegram.problems, []);
    telegram.close();
    await database.close();
  });

  test('/admin opens the panel and warns about unverified prices', async () => {
    await admin.say('/admin');
    assert.match(admin.last().text, /ADMIN PANEL/);
    assert.match(admin.last().text, /69 ta mahsulot narxi tekshirilmagan/);
    assert.equal(admin.buttons().length, 11);
    assert.match(admin.last().text, /DEMO rejim/);
  });

  test('price change: confirm, history, log, and old orders keep their price', async () => {
    const old = await order('pubg-mobile:60-uc', '5123456789');
    const { _id } = await product('pubg-mobile:60-uc');
    await admin.pressData('a:p');
    await admin.press('PUBG Mobile');
    await admin.press('60 UC');
    await admin.press('Narxni o‘zgartirish');
    assert.match(admin.last().text, /Hozirgi narx: <b>13\u00A0000/);
    await admin.say('12.5');
    assert.match(admin.last().text, /Narx noto‘g‘ri/);
    await admin.say('13000');
    assert.match(admin.last().text, /bir xil/);
    await admin.say('14 500');
    assert.match(admin.last().text, /<s>13\u00A0000[^]*14\u00A0500/);
    assert.equal((await product('pubg-mobile:60-uc')).price, 13000, 'nothing is saved before confirmation');
    const confirm = admin.data('Ha, o‘zgartirish');
    await admin.act([admin.pressUpdate(confirm), admin.pressUpdate(confirm)]);
    assert.equal((await product('pubg-mobile:60-uc')).price, 14500);
    assert.equal((await product('pubg-mobile:60-uc')).priceVerified, true);
    const history = await db.collection('pricehistories').find({ productId: _id }).toArray();
    assert.equal(history.length, 1);
    assert.deepEqual([history[0].oldPrice, history[0].newPrice, history[0].adminTelegramId], [13000, 14500, ADMIN_ID]);
    assert.equal((await lastLog()).action, 'product.price');
    assert.equal((await db.collection('orders').findOne({ _id: old._id })).priceSnapshot, 13000);
    await admin.pressData(`a:p:h:${_id}`);
    assert.match(admin.last().text, /13\u00A0000.*14\u00A0500/);
    await buyer.pressData(`p:${_id}`);
    assert.match(buyer.last().text, /14\u00A0500/);
  });

  test('a price that changed meanwhile is not overwritten and leaves no history', async () => {
    const { _id } = await product('pubg-mobile:120-uc');
    await admin.pressData(`a:p:e:price:${_id}`);
    await admin.say('27000');
    await db.collection('products').updateOne({ _id }, { $set: { price: 26500 } });
    await admin.press('Ha, o‘zgartirish');
    assert.match(admin.alert(), /allaqachon o‘zgargan/);
    assert.equal((await product('pubg-mobile:120-uc')).price, 26500);
    assert.equal(await db.collection('pricehistories').countDocuments({ productId: _id }), 0);
  });

  test('order status: valid transitions only, customer is notified', async () => {
    const { _id } = await db.collection('orders').findOne({ orderNumber: 'FZ-000001' });
    await admin.pressData('a:o');
    await admin.press('Kutilmoqda');
    await admin.press('FZ-000001');
    await admin.pressData(`a:o:s:${_id}:completed`);
    assert.match(admin.alert(), /ruxsat yo‘q/);
    const step = async (label, status) => {
      await admin.press(label);
      assert.equal((await db.collection('orders').findOne({ _id })).status, status);
    };
    await step('Tasdiqlash', 'confirmed');
    assert.match(buyer.last().text, /holati o‘zgardi[^]*Tasdiqlangan/);
    await step('Bajarishni boshlash', 'processing');
    await admin.press('Bajarildi');
    assert.match(admin.last().text, /qaytarib bo‘lmaydi/);
    await step('Ha: ', 'completed');
    assert.match(buyer.messages().at(-2).text, /Bajarilgan/);
    assert.match(buyer.last().text, /baholang/);
    await admin.pressData(`a:o:s:${_id}:cancelled`);
    assert.match(admin.alert(), /ruxsat yo‘q/);
    const logs = await db.collection('adminlogs').find({ action: 'order.status' }).toArray();
    assert.deepEqual(logs.map((l) => [l.oldValue, l.newValue]), [['pending', 'confirmed'], ['confirmed', 'processing'], ['processing', 'completed']]);
  });

  test('two simultaneous status clicks: only one wins', async () => {
    const { _id } = await order('steam:1-usd', 'gaben');
    const data = `a:o:s:${_id}:confirmed`;
    await admin.act([admin.pressUpdate(data), admin.pressUpdate(data)]);
    assert.equal(await db.collection('adminlogs').countDocuments({ targetId: String(_id) }), 1);
  });

  test('statistics do not count cancelled orders as sales', async () => {
    const { _id } = await order('steam:20-usd', 'gaben');
    await admin.pressData(`a:o:s:${_id}:cancelled`);
    await admin.pressData('a:s');
    const text = admin.last().text;
    assert.match(text, /Mijozlar: <b>1</);
    assert.match(text, /Jami buyurtmalar: <b>3</);
    assert.match(text, /Bugungi buyurtmalar: <b>3</);
    assert.match(text, /Bajarilgan: <b>1</);
    assert.match(text, /Bekor qilingan: <b>1</);
    assert.match(text, /qiymati: <b>13\u00A0000/);
    assert.match(text, /to‘lovi tasdiqlangan: <b>0/, 'demo orders are not payments');
  });

  test('games: add, edit, disable, delete; the customer catalog follows', async () => {
    await admin.pressData('a:g');
    await admin.press('Kategoriya qo‘shish');
    await admin.say('Mobile <Legends>');
    await admin.say('not emoji');
    assert.match(admin.last().text, /emoji yuboring/);
    await admin.say('⚔️');
    await admin.say('-');
    await admin.press('O‘yin ID');
    const game = await db.collection('games').findOne({ slug: 'mobile-legends' });
    assert.equal(game.sortOrder, 8);
    assert.deepEqual(game.defaultRequiredFields, ['game_id']);
    await admin.press('Tartib raqami');
    await admin.say('0');
    await admin.pressData(`a:g:e:imageUrl:${game._id}`);
    await admin.say('https://example.com/ml.png');
    await buyer.pressData('c');
    assert.match(buyer.buttons()[0].text, /Mobile <Legends>/);

    await admin.pressData(`a:p:add:${game._id}`);
    await admin.say('100/110 Diamonds');
    await admin.say('100/110');
    await admin.press('Paket');
    await admin.say('25,000');
    const added = await db.collection('products').findOne({ gameId: game._id });
    assert.deepEqual([added.amount, added.price, added.requiredFields[0], added.priceVerified], ['100/110', 25000, 'game_id', true]);
    await buyer.press('Mobile');
    assert.equal(buyer.last().link_preview_options.url, 'https://example.com/ml.png');
    assert.match(buyer.last().text, /Mobile &lt;Legends&gt;/);
    await buyer.press('100/110 Diamonds');

    await admin.pressData(`a:g:off:${game._id}`);
    await buyer.press('Savatga qo‘shish');
    assert.match(buyer.alert(), /sotuvda yo‘q/);
    await admin.pressData(`a:g:on:${game._id}`);
    await admin.press('🗑 O‘chirish');
    await admin.press('Ha, o‘chirish');
    assert.ok((await db.collection('games').findOne({ _id: game._id })).deletedAt);
    assert.ok((await db.collection('products').findOne({ gameId: game._id })).deletedAt);

    // The same name can be used again although the deleted category keeps its slug.
    await admin.press('Kategoriya qo‘shish');
    for (const text of ['Mobile <Legends>', '⚔️', 'Tavsif']) await admin.say(text);
    await admin.press('O‘yin ID');
    assert.equal(await db.collection('games').countDocuments({ slug: /^mobile-legends/ }), 2);
  });

  test('products: edit, verify, delete; re-seeding changes nothing', async () => {
    const { _id, gameId } = await product('roblox:400-500-robux');
    await admin.pressData(`a:p:e:name:${_id}`);
    await admin.say('Robux 400/500');
    await admin.press('tasdiqlash');
    await admin.press('Turi');
    await admin.press('Obuna');
    await admin.press('Mijoz ma’lumoti');
    await admin.press('Yetkazish');
    const edited = await product('roblox:400-500-robux');
    assert.deepEqual(
      // Products have no hide flag any more: an edited product stays active (isActive true).
      [edited.name, edited.priceVerified, edited.productType, edited.requiredFields[0], edited.isActive],
      ['Robux 400/500', true, 'subscription', 'delivery_info', true],
    );
    await admin.press('🗑 O‘chirish');
    await admin.press('Ha, o‘chirish');
    await admin.press('Barcha narxlarni tasdiqlash');
    await admin.press('Ha, hammasi');
    assert.equal(await db.collection('products').countDocuments({ gameId, deletedAt: null, priceVerified: false }), 0);

    const count = await db.collection('products').countDocuments();
    await db.collection('products').updateOne({ seedKey: 'steam:5-usd' }, { $set: { price: 76000 } });
    assert.match(await seedDatabase(database.uri), /0 of 69 products added/);
    assert.equal(await db.collection('products').countDocuments(), count);
    assert.ok((await product('roblox:400-500-robux')).deletedAt);
    assert.equal((await product('pubg-mobile:60-uc')).price, 14500);
    assert.equal((await product('steam:10-usd')).priceVerified, true, 'the checked price is confirmed');
    const changed = await product('steam:5-usd');
    assert.deepEqual([changed.price, changed.priceVerified], [76000, false], 'another price is neither reset nor confirmed');
  });

  test('existing Telegram Stars and Premium products switch to the phone once, a later choice of the admin stays', async () => {
    const field = (seedKey) => product(seedKey).then((p) => p.requiredFields);
    const reset = () => db.collection('products').updateMany({ seedKey: /^telegram-(premium|stars):/ }, { $set: { requiredFields: ['telegram_username'] } });
    await reset();
    await db.collection('settings').deleteOne({ key: 'migration:telegram-login' });
    await seedDatabase(database.uri);
    assert.deepEqual(await field('telegram-premium:1-month'), ['telegram_phone']);
    assert.deepEqual(await field('telegram-stars:50-stars'), ['telegram_phone']);
    assert.deepEqual(await field('pubg-mobile:60-uc'), ['pubg_player_id'], 'other games are untouched');
    await reset();
    await seedDatabase(database.uri);
    assert.deepEqual(await field('telegram-premium:1-month'), ['telegram_username'], 'the migration runs only once');
  });

  test('the refund exception is added once to the original rules', async () => {
    const settings = db.collection('settings');
    const { value: current } = await settings.findOne({ key: 'rules_text' });
    assert.match(current, /^🟢 Pul hech qanday yo‘l bilan qaytarilmaydi\. Mahsulot yetkazib berilmagan buyurtmalar bundan mustasno\.\n/);
    const original = current.replace(' Mahsulot yetkazib berilmagan buyurtmalar bundan mustasno.', '');
    for (const [before, expected] of [[original, current], ['Admin yozgan qoida', 'Admin yozgan qoida']]) {
      await settings.updateOne({ key: 'rules_text' }, { $set: { value: before } });
      await settings.deleteOne({ key: 'migration:refund-exception' });
      await seedDatabase(database.uri);
      assert.equal((await settings.findOne({ key: 'rules_text' })).value, expected);
    }
  });

  test('rules can be edited and survive a re-seed', async () => {
    await admin.pressData('a:r');
    await admin.press('O‘zgartirish');
    await admin.say('Yangi <qoida>:\n\n1. Halol bo‘ling');
    assert.match(admin.last().text, /Yangi &lt;qoida&gt;:\n\n1\. Halol/);
    await seedDatabase(database.uri);
    await buyer.pressData('r');
    assert.match(buyer.last().text, /Halol/);
  });

  test('existing Brawl Stars products switch to the email once, a later choice of the admin stays', async () => {
    const field = async () => (await product('brawl-stars:30-gems')).requiredFields;
    const reset = () => db.collection('products').updateMany({ seedKey: /^brawl-stars:/ }, { $set: { requiredFields: ['brawl_player_tag'] } });
    await reset();
    await db.collection('settings').deleteOne({ key: 'migration:brawl-stars-email' });
    await seedDatabase(database.uri);
    assert.deepEqual(await field(), ['supercell_email']);
    await reset();
    await seedDatabase(database.uri);
    assert.deepEqual(await field(), ['brawl_player_tag']);
  });

  test('a customer can be banned from an order and unbanned from the customer list', async () => {
    const order = await db.collection('orders').findOne({}, { sort: { createdAt: 1 } });
    const user = () => db.collection('users').findOne({ telegramId: buyer.id });
    const orders = await db.collection('orders').countDocuments();
    await admin.pressData(`a:o:v:${order._id}`);
    await admin.press('Mijozni bloklash');
    assert.match(admin.last().text, /bloklansinmi/);
    await admin.press('Yo‘q');
    assert.match(admin.last().text, new RegExp(order.orderNumber));
    assert.equal((await user()).bannedAt, null);
    await admin.press('Mijozni bloklash');
    const confirm = admin.data('Ha, bloklansin');
    await admin.press('Ha, bloklansin');
    assert.match(admin.last().text, /Mijoz bloklandi/);
    await admin.pressData(confirm);
    assert.match(admin.alert(), /allaqachon/);

    const before = buyer.messages().length;
    for (const data of ['m', 'c', 'k', 'k:go', `o:${order._id}`]) {
      await buyer.pressData(data);
      assert.match(buyer.alert(), /bloklangansiz/, data);
    }
    assert.equal(buyer.messages().length, before);
    for (const text of ['/start', 'salom', '/admin']) {
      await buyer.say(text);
      assert.match(buyer.last().text, /bloklangansiz/, text);
    }
    await buyer.sendPhoto('banned');
    assert.match(buyer.last().text, /bloklangansiz/);
    assert.equal(await db.collection('orders').countDocuments(), orders);
    await admin.pressData('a:b');
    assert.match(admin.last().text, /Qabul qiluvchilar: <b>0</);
    await admin.press('Bekor qilish');

    await admin.pressData('a:u:0');
    assert.match(admin.last().text, /🚫 bloklangan/);
    await admin.press('Bloklanganlar (1)');
    await admin.press(buyer.from.first_name);
    await admin.press('Blokdan chiqarish');
    assert.match(buyer.last().text, /blokdan chiqarildingiz/);
    assert.equal((await user()).bannedAt, null);
    await buyer.say('/start');
    assert.match(buyer.last().text, /Xush kelibsiz/);

    const self = await db.collection('users').findOne({ telegramId: ADMIN_ID });
    await admin.pressData(`a:c:B:${self._id}`);
    assert.match(admin.alert(), /bloklab bo‘lmaydi/);
    const logs = await db.collection('adminlogs').find({ targetType: 'User' }).sort({ createdAt: 1 }).toArray();
    assert.deepEqual(logs.map((log) => log.action), ['user.ban', 'user.unban']);
  });

  test('customers and activity log', async () => {
    await admin.pressData('a:u:0');
    assert.match(admin.last().text, /Mijozlar<\/b> \(1\)[^]*@buyer_one[^]*<code>1<\/code> · 📦 3/);
    await admin.pressData('a:l:0');
    assert.match(admin.last().text, /Amallar tarixi/);
    await admin.press('➡️');
    assert.match(admin.last().text, /Amallar tarixi/);
  });
} else {
  test('admin panel', { skip });
}
