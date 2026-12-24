import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ADMIN_ID, createPerson, freshDatabase, skip, startFakeTelegram, startServer, wait, waitFor } from './helpers.js';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

// Reminders about orders that stand still, and reviews of completed orders.
if (!skip) {
  let telegram, database, server, db, admin;
  let nextId = 10;
  const orders = () => db.collection('orders');
  const reload = ({ _id }) => orders().findOne({ _id });
  const past = (ms) => new Date(Date.now() - ms);
  const set = ({ _id }, values) => orders().updateOne({ _id }, { $set: values });
  const messagesTo = (person, pattern) => person.messages().filter((m) => pattern.test(m.text));

  before(async () => {
    telegram = await startFakeTelegram();
    database = await freshDatabase('engagement');
    db = database.db;
    server = await startServer({
      telegram,
      uri: database.uri,
      env: { PAYMENT_DETAILS: '8600 1111 2222 3333|Ali Valiyev', TEST_REMINDER_INTERVAL_MS: '100' },
    });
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

  async function order(buyer = createPerson(telegram, { id: (nextId += 1), firstName: 'Ali <b>' })) {
    await buyer.startOrder((await db.collection('products').findOne({ seedKey: 'pubg-mobile:60-uc' }))._id);
    await buyer.say('5123456789');
    await buyer.press('Tasdiqlash');
    return { buyer, order: await orders().find().sort({ _id: -1 }).next() };
  }
  async function completed() {
    const result = await order();
    await result.buyer.sendPhoto(`receipt-${nextId}`);
    for (const status of ['confirmed', 'processing', 'completed']) await admin.pressData(`a:o:s:${result.order._id}:${status}`);
    return result;
  }

  test('an unpaid order is reminded once and cancelled after two days, never without a reminder first', async () => {
    const { buyer, order: item } = await order();
    await set(item, { awaitingSince: past(50 * MINUTE) });
    await wait(400);
    assert.equal(messagesTo(buyer, /to‘lovni kutmoqda/).length, 0);
    await set(item, { awaitingSince: past(3 * DAY) });
    await waitFor(() => messagesTo(buyer, /to‘lovni kutmoqda/).length, 'the reminder');
    await wait(400);
    assert.equal(messagesTo(buyer, /to‘lovni kutmoqda/).length, 1);
    assert.equal((await reload(item)).status, 'pending', 'there is a day left after the reminder');
    assert.ok(buyer.data('chek yuborish'));
    await set(item, { unpaidRemindedAt: past(1.1 * DAY) });
    await waitFor(async () => (await reload(item)).status === 'cancelled', 'the cancellation');
    await waitFor(() => /o‘z vaqtida kelmagani/.test(buyer.last().text), 'the message about it');
    assert.deepEqual((await reload(item)).customerInfo, []);
  });

  test('orders from before the reminders count from their creation; a rejected receipt starts the time again', async () => {
    const { buyer, order: item } = await order();
    await orders().updateOne({ _id: item._id }, { $unset: { awaitingSince: 1 }, $set: { createdAt: past(2 * 60 * MINUTE) } });
    await waitFor(() => messagesTo(buyer, /to‘lovni kutmoqda/).length, 'the reminder');
    await buyer.sendPhoto('receipt-rejected');
    await admin.pressData(`a:o:n:${item._id}`);
    const rejected = await reload(item);
    assert.ok(Date.now() - rejected.awaitingSince < MINUTE);
    assert.equal(rejected.unpaidRemindedAt, undefined);
  });

  test('a paid order is never cancelled; the admin is reminded once about a waiting receipt', async () => {
    const { buyer, order: item } = await order();
    await buyer.sendPhoto('receipt-waiting');
    await set(item, { awaitingSince: past(5 * DAY), unpaidRemindedAt: past(3 * DAY) });
    await wait(300);
    assert.equal(messagesTo(admin, /javobingizni kutmoqda/).length, 0);
    await set(item, { 'paymentProof.submittedAt': past(16 * MINUTE) });
    await waitFor(() => messagesTo(admin, /1 ta chek javobingizni kutmoqda/).length, 'the reminder');
    await wait(300);
    assert.equal(messagesTo(admin, /javobingizni kutmoqda/).length, 1);
    await admin.press(item.orderNumber);
    assert.equal((await reload(item)).status, 'pending');
  });

  test('a completed order is rated, reviewed, approved, posted and taken back', async () => {
    const { buyer, order: item } = await completed();
    assert.match(buyer.last().text, /yoqdimi/);
    const five = buyer.data('⭐⭐⭐⭐⭐');
    await buyer.press('⭐⭐⭐⭐⭐');
    assert.match(buyer.last().text, /ismingiz bilan/);
    assert.equal((await reload(item)).review.rating, 5);
    await buyer.say('a');
    assert.match(buyer.last().text, /Fikr 3–500/);
    await buyer.say('Tez <va> ishonchli');
    assert.match(buyer.last().text, /Fikringiz uchun rahmat/);
    assert.match(admin.last().text, /Tez &lt;va&gt; ishonchli/);
    await buyer.pressData(five.replace(':5', ':1'));
    assert.match(buyer.alert(), /allaqachon/, 'the stars cannot change after the text');

    await buyer.pressData('v:0');
    assert.match(buyer.last().text, /5\.0<\/b> \/ 5 \(1 ta\)[^]*Hali fikrlar yo‘q/, 'nothing is shown before the approval');
    await admin.press('Kanalga chiqarish');
    assert.match(admin.last().text, /✅ Botda va @FUZZY_PAY/);
    const post = telegram.calls.find((c) => c.method === 'sendMessage' && c.chat_id === '@FUZZY_PAY');
    assert.match(post.text, /Tez &lt;va&gt; ishonchli[^]*Ali &lt;b&gt;/);
    assert.ok(!post.text.includes(item.orderNumber));
    await buyer.pressData('v:0');
    assert.match(buyer.last().text, /ishonchli/);
    await admin.press('Yashirish');
    assert.ok(telegram.calls.some((c) => c.method === 'deleteMessage' && c.chat_id === '@FUZZY_PAY'));
    await buyer.pressData('v:0');
    assert.doesNotMatch(buyer.last().text, /ishonchli/);
  });

  test('anonymous review; a channel that refuses the bot; a low rating is reported once', async () => {
    const { buyer, order: item } = await completed();
    const two = buyer.data('⭐⭐');
    await buyer.pressData(`e:${item._id}:2`);
    assert.ok(two);
    const reports = () => messagesTo(admin, /past baholandi/).length;
    assert.equal(reports(), 1);
    await buyer.pressData(`e:${item._id}:2`);
    assert.equal(reports(), 1);
    await buyer.press('Ismim ko‘rinmasin');
    assert.match(buyer.last().text, /ismingizsiz/);
    await buyer.say('Biroz kutib qoldim');
    telegram.fail('sendMessage', '@FUZZY_PAY', { error_code: 403, description: 'Forbidden: bot is not a member of the channel chat' }, 1);
    await admin.press('Kanalga chiqarish');
    assert.match(admin.last().text, /kanalga yuborib bo‘lmadi[^]*admin/);
    await buyer.pressData('v:0');
    assert.match(buyer.last().text, /kutib qoldim[^]*— Mijoz/);
    await admin.pressData('a:w:0');
    await admin.press('kutib qoldim');
    await admin.pressData('a:s');
    assert.match(admin.last().text, /3\.5<\/b> \/ 5 \(2 ta\)/);
  });

  test('only the customer can rate, and only a completed order; others cannot approve', async () => {
    const { order: open } = await order();
    const { buyer, order: item } = await completed();
    const stranger = createPerson(telegram, { id: 900 });
    for (const data of [`e:${item._id}`, `e:${item._id}:5`]) {
      await stranger.pressData(data);
      assert.match(stranger.alert(), /topilmadi/);
    }
    await stranger.pressData(`a:w:p:${item._id}`);
    assert.match(stranger.alert(), /Ruxsat yo‘q/);
    const owner = createPerson(telegram, { id: nextId - 1 });
    await owner.pressData(`e:${open._id}:5`);
    assert.match(owner.alert(), /hali bajarilmagan/);
    await admin.pressData(`a:w:p:${item._id}`);
    assert.match(admin.alert(), /o‘zgargan/, 'nothing to publish yet');
    await buyer.pressData(`o:${item._id}`);
    await buyer.press('Baholash');
    await buyer.press('⭐⭐⭐⭐⭐');
    await buyer.press('Fikrsiz tugatish');
    assert.ok(buyer.data('Fikr yozish'));
  });
} else {
  test('reminders and reviews', { skip });
}
