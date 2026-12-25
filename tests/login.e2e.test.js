import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ADMIN_ID, createPerson, freshDatabase, skip, startFakeTelegram, startServer, wait } from './helpers.js';

// Orders that are delivered by logging in to the customer's account: Brawl Stars (Supercell code) and Roblox.
if (!skip) {
  let telegram, database, server, db, admin;
  let nextId = 10;
  const orders = () => db.collection('orders');
  const reload = ({ _id }) => orders().findOne({ _id });
  const toAdmin = () => admin.messages();

  before(async () => {
    telegram = await startFakeTelegram();
    database = await freshDatabase('login');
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

  async function order(buyer, seedKey, answer, password) {
    await buyer.startOrder((await db.collection('products').findOne({ seedKey }))._id);
    await buyer.say(answer);
    await buyer.press('Tasdiqlash');
    if (password) await buyer.say(password);
    return orders().find().sort({ _id: -1 }).next();
  }
  /** A new customer whose order is paid and confirmed. */
  async function inWork(...args) {
    const buyer = createPerson(telegram, { id: (nextId += 1) });
    const created = await order(buyer, ...args);
    await buyer.sendPhoto(`receipt-${nextId}`);
    await admin.pressData(`a:o:s:${created._id}:confirmed`);
    return { buyer, order: created };
  }
  const brawl = () => inWork('brawl-stars:30-gems', 'ism@gmail.com');
  const roblox = () => inWork('roblox:80-robux', 'Builder_2026', 'Parol12345');
  const ask = (item, key) => admin.pressData(`a:o:q:${item._id}:${key}`);
  const askApproval = (item) => admin.pressData(`a:o:g:${item._id}`);
  const keys = async (item) => (await reload(item)).secrets.map(({ key }) => key);

  test('Roblox experiences: the admin sends the 6-game photo, the customer picks 3, the admin is told', async () => {
    const { buyer, order: item } = await roblox();
    await admin.pressData(`a:o:h:${item._id}`);
    await admin.press('Experiences');
    assert.match(admin.last().text, /skrinshotni/);
    await admin.say('shu'); // a non-photo answer is refused, the flow stays open
    assert.match(admin.last().text, /rasm/);
    await admin.sendPhoto('six-games');
    assert.match(admin.last().text, /mijozga yuborildi/);
    assert.equal(buyer.messages().at(-2).method, 'sendPhoto', 'the screenshot reached the customer');
    assert.match(buyer.last().text, /o‘ynagan 3 tasini/);
    assert.ok(buyer.buttons().some((b) => /^1$/.test(b.text)) && buyer.buttons().some((b) => /^6$/.test(b.text)), 'six numbered buttons');

    await buyer.pressData(`w:${item._id}:xp:2`);
    await buyer.pressData(`w:${item._id}:xp:4`);
    const hasConfirm = () => buyer.buttons().some((b) => /Tasdiqlash/.test(b.text));
    assert.ok(!hasConfirm(), 'confirm appears only at three');
    await buyer.pressData(`w:${item._id}:xp:6`);
    assert.ok(hasConfirm());
    await buyer.pressData(`w:${item._id}:xp:1`);
    assert.match(buyer.alert(), /3 ta/, 'a fourth pick is refused');
    await buyer.pressData(`w:${item._id}:xp:4`); // deselect 4 -> 2, 6
    assert.ok(!hasConfirm(), 'back to two');
    await buyer.pressData(`w:${item._id}:xp:5`); // 2, 6, 5
    await buyer.press('Tasdiqlash');
    assert.match(buyer.last().text, /Rahmat/);
    const done = await reload(item);
    assert.deepEqual([...done.experienceCheck.selected].sort(), [2, 5, 6]);
    assert.ok(done.experienceCheck.answeredAt);
    assert.match(admin.last().text, /2, 6, 5/);
    await admin.pressData(`a:o:v:${item._id}`);
    assert.match(admin.last().text, /Experiences: ✅ 2, 6, 5/);
  });

  test('a code typed without pressing the button is accepted and leaves the chat', async () => {
    const { buyer, order: item } = await brawl();
    await ask(item, 'supercell_code');
    assert.match(admin.last().text, /Supercell kod: ⏳ so‘raldi/);
    const calls = await buyer.say('Kod: 123 456');
    assert.ok(calls.some((c) => c.method === 'deleteMessage' && c.chat_id === buyer.id));
    assert.match(buyer.last().text, /Qabul qilindi/);
    assert.match(admin.last().text, /Supercell kod keldi/);
    await admin.press('ko‘rish');
    assert.match(admin.last().text, /<code>123456<\/code>/);
    assert.deepEqual((await reload(item)).secretRequests, []);
    await buyer.say('654321');
    assert.match(buyer.last().text, /Xush kelibsiz/, 'nothing is collected that nobody asked for');
  });

  test('leaving the form keeps the button for the requested code', async () => {
    const { buyer, order: item } = await brawl();
    await ask(item, 'supercell_code');
    await buyer.press('Supercell kodni kiritish');
    await buyer.press('Keyinroq');
    await buyer.press('Supercell kodni kiritish');
    await buyer.say('/start');
    await buyer.say('salom');
    assert.match(buyer.last().text, /Xush kelibsiz/, 'ordinary text is not taken for a code');
    await buyer.pressData(`o:${item._id}`);
    await buyer.press('Supercell kodni kiritish');
    await buyer.say('111222');
    assert.deepEqual(await keys(item), ['supercell_code']);
    assert.ok(!buyer.buttons().some((b) => /kiritish/.test(b.text)));
  });

  test('a code is accepted while the receipt of another order is awaited', async () => {
    const { buyer, order: item } = await brawl();
    const other = await order(buyer, 'pubg-mobile:60-uc', '5123456789');
    await ask(item, 'supercell_code');
    await buyer.say('salom');
    assert.match(buyer.last().text, /chekining rasmini/);
    await buyer.say('123456');
    assert.deepEqual(await keys(item), ['supercell_code']);
    await buyer.sendPhoto('receipt-other');
    assert.equal((await reload(other)).paymentStatus, 'review', 'the receipt is still expected afterwards');
  });

  test('two requested codes: the customer picks the order; an old request takes no text', async () => {
    const { buyer, order: first } = await brawl();
    const second = await order(buyer, 'brawl-stars:80-gems', 'ism@gmail.com');
    await buyer.sendPhoto('receipt-second');
    await admin.pressData(`a:o:s:${second._id}:confirmed`);
    await ask(first, 'supercell_code');
    await ask(second, 'supercell_code');
    await buyer.say('123456');
    assert.match(buyer.last().text, /qaysi buyurtma/);
    await buyer.press(first.orderNumber);
    await buyer.say('123456');
    assert.deepEqual([await keys(first), await keys(second)], [['supercell_code'], []]);
    await orders().updateOne({ _id: second._id }, { $set: { 'secretRequests.0.requestedAt': new Date(0) } });
    await buyer.say('654321');
    assert.deepEqual(await keys(second), []);
  });

  test('a wrong password is asked again, but only forgotten once the customer was reached', async () => {
    const { buyer, order: item } = await roblox();
    telegram.fail('sendMessage', buyer.id, { error_code: 403, description: 'Forbidden: bot was blocked by the user' }, 1);
    await ask(item, 'roblox_password');
    assert.match(admin.alert(), /yetib bormadi/);
    assert.deepEqual([await keys(item), (await reload(item)).secretRequests], [['roblox_password'], []]);
    await ask(item, 'roblox_password');
    assert.match(buyer.last().text, /to‘g‘ri kelmadi/);
    assert.deepEqual(await keys(item), []);
    await buyer.say('YangiParol1');
    assert.match(buyer.last().text, /parolini<\/b> yuboring/, 'any text could be a password, so it is asked for on purpose');
    assert.deepEqual(await keys(item), []);
    await buyer.say('YangiParol1');
    assert.deepEqual(await keys(item), ['roblox_password']);
  });

  test('Roblox: the customer is asked to approve the login and the admin hears the answer once', async () => {
    const { buyer, order: item } = await roblox();
    await admin.pressData(`a:o:v:${item._id}`);
    await admin.press('Roblox tasdiqlash so‘rayapti');
    await admin.press('«Approve» kutyapti');
    assert.match(admin.last().text, /Approve: ⏳/);
    assert.equal(buyer.last().method, 'sendPhoto');
    assert.match(buyer.last().text, new RegExp(`${item.orderNumber}[^]*Approve[^]*Deny`));
    const approved = buyer.data('Approve»ni bosdim');
    await buyer.press('oyna chiqmadi');
    assert.match(buyer.last().text, /qayta oching/);
    assert.match(admin.last().text, /oynasi chiqmadi/);
    assert.ok(admin.data('Boshqa usulni tanlash'));
    await buyer.press('Approve»ni bosdim');
    assert.match(buyer.last().text, /Rahmat/);
    const count = toAdmin().length;
    assert.match(admin.last().text, /bosganini aytdi/);
    await buyer.pressData(approved);
    assert.equal(toAdmin().length, count, 'a second tap is not reported again');
    await admin.press('Buyurtmani ochish');
    assert.match(admin.last().text, /Approve: ✅/);
    assert.ok(await db.collection('adminlogs').findOne({ action: 'order.login_approval', targetId: String(item._id) }));
  });

  test('Roblox: the admin picks the kind of code; only one is asked for at a time', async () => {
    const { buyer, order: item } = await roblox();
    await admin.pressData(`a:o:v:${item._id}`);
    assert.doesNotMatch(admin.last().text, /authenticator|zaxira/);
    await admin.press('Roblox tasdiqlash so‘rayapti');
    assert.match(admin.last().text, /Passkey/);
    await admin.press('Emailga kod');
    assert.match(buyer.last().text, /Spam/);
    await buyer.press('Kod kelmadi');
    assert.match(buyer.last().text, /Adminga xabar berdik/);
    assert.match(admin.last().text, /Roblox email kod» kelmadi/);
    const count = toAdmin().length;
    await buyer.pressData(`w:${item._id}:no:roblox_code`);
    assert.equal(toAdmin().length, count, 'reported once');

    await admin.press('Boshqa usulni tanlash');
    await admin.press('Authenticator');
    assert.match(admin.last().text, /authenticator kod: ⏳/);
    assert.doesNotMatch(admin.last().text, /email kod/);
    assert.match(buyer.last().text, /Google Authenticator/);
    await buyer.pressData(`w:${item._id}:no:roblox_code`);
    assert.match(buyer.alert(), /eskirgan/);
    await buyer.say('123456');
    assert.deepEqual((await keys(item)).sort(), ['roblox_app_code', 'roblox_password']);
    await admin.press('ko‘rish');
    assert.match(admin.last().text, /123456<\/code>\n🕒 hozirgina/);

    await ask(item, 'roblox_backup_code');
    assert.match(buyer.last().text, /bittasini/);
    await buyer.press('Roblox zaxira kodni kiritish');
    await buyer.say('1e3 4b6 7a9 2c4 5d6 8f0');
    assert.match(buyer.last().text, /Faqat bitta/);
    await buyer.say('1e3 4b6 7a9');
    assert.ok((await keys(item)).includes('roblox_backup_code'));
    const other = await brawl();
    await admin.pressData(`a:o:h:${other.order._id}`);
    assert.match(admin.alert(), /Roblox buyurtmasida/);
    await ask(other.order, 'supercell_code');
    await other.buyer.press('Kod kelmadi');
    assert.ok(admin.data('Qayta so‘rash'));
  });

  test('the approval survives navigation, does not end a form, expires and is protected', async () => {
    const { buyer, order: item } = await roblox();
    await askApproval(item);
    await buyer.pressData(`o:${item._id}`);
    const approve = buyer.data('Approve»ni bosdim');
    await buyer.startOrder((await db.collection('products').findOne({ seedKey: 'pubg-mobile:60-uc' }))._id);
    const stranger = createPerson(telegram, { id: 900 });
    await stranger.pressData(approve);
    assert.match(stranger.alert(), /topilmadi/);
    await stranger.pressData(`a:o:g:${item._id}`);
    assert.match(stranger.alert(), /Ruxsat yo‘q/);
    await buyer.pressData(approve);
    await buyer.say('5123456789');
    assert.match(buyer.last().text, /Buyurtmani tasdiqlang/, 'the open order form is not lost');

    await askApproval(item);
    await orders().updateOne({ _id: item._id }, { $set: { 'loginApproval.requestedAt': new Date(0) } });
    await buyer.pressData(approve);
    assert.match(buyer.alert(), /eskirgan/);
    await admin.pressData(`a:o:s:${item._id}:cancelled`);
    await askApproval(item);
    assert.match(admin.alert(), /faqat bajarilayotgan/);

    const other = await brawl();
    await askApproval(other.order);
    assert.match(admin.alert(), /faqat bajarilayotgan/);
    assert.ok(!admin.buttons().some((b) => /Approve/.test(b.text)));
  });

  test('an approval request reaches the customer without the picture, or the admin learns that it did not', async () => {
    const { buyer, order: item } = await roblox();
    telegram.fail('sendPhoto', buyer.id, { error_code: 400, description: 'Bad Request: PHOTO_INVALID' }, 1);
    await askApproval(item);
    assert.equal(buyer.last().method, 'sendMessage');
    assert.ok(buyer.data('Approve»ni bosdim'));
    telegram.fail('sendPhoto', buyer.id, { error_code: 403, description: 'Forbidden: bot was blocked by the user' }, 1);
    await askApproval(item);
    assert.match(admin.alert(), /yetib bormadi/);
    assert.equal((await reload(item)).loginApproval, undefined);
  });

  test('an album is one receipt: its other pictures never pay for another order', async () => {
    const buyer = createPerson(telegram, { id: (nextId += 1) });
    const first = await order(buyer, 'pubg-mobile:60-uc', '5123456789');
    const second = await order(buyer, 'pubg-mobile:120-uc', '5123456789');
    const picture = (name) => ({
      message: { message_id: 1, from: buyer.from, chat: buyer.chat, date: 1, media_group_id: 'album', photo: [{ file_id: name, file_unique_id: name }] },
    });
    await buyer.act([picture('album-1'), picture('album-2')]);
    await wait(200);
    assert.deepEqual([(await reload(first)).paymentStatus, (await reload(second)).paymentStatus], ['awaiting', 'review']);
    const extra = telegram.calls.findLast((c) => c.method === 'sendPhoto' && c.chat_id === ADMIN_ID);
    assert.equal(extra.photo, 'album-2');
    assert.match(extra.caption, new RegExp(`qo‘shimcha rasmi: ${second.orderNumber}`));
  });

  test('the admin hears about a paid order even if the picture of the receipt is not delivered', async () => {
    const buyer = createPerson(telegram, { id: (nextId += 1) });
    const item = await order(buyer, 'pubg-mobile:60-uc', '5123456789');
    telegram.fail('sendPhoto', ADMIN_ID, { error_code: 400, description: 'Bad Request: wrong file identifier' }, 1);
    await buyer.sendPhoto('receipt-lost');
    assert.match(admin.last().text, /YANGI BUYURTMA[^]*Chek rasmini yuborib bo‘lmadi/);
    assert.ok(admin.data('Chekni ko‘rish'));
    assert.equal((await reload(item)).adminNotified, true);
  });
} else {
  test('login flow', { skip });
}
