import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ADMIN_ID, createPerson, freshDatabase, run, seedDatabase, skip, startFakeTelegram, startServer, TOKEN, wait, waitFor } from './helpers.js';

test('refuses to start with a missing configuration', async () => {
  const app = run('src/server.js', { MONGODB_URI: ' ', ADMIN_TELEGRAM_ID: 'x' });
  assert.equal(await app.exited, 1);
  assert.match(app.output(), /MONGODB_URI is required/);
  assert.match(app.output(), /ADMIN_TELEGRAM_ID/);
});

test('only one instance polls; the next one takes over after shutdown, drafts survive', { skip }, async () => {
  const telegram = await startFakeTelegram();
  const { uri, db, close } = await freshDatabase('lifecycle');
  await seedDatabase(uri);
  const first = await startServer({ telegram, uri });
  await first.ready();
  await waitFor(() => telegram.pollerCount() === 1, 'polling');
  const buyer = createPerson(telegram, { id: 1 });
  const { _id } = await db.collection('products').findOne({ seedKey: 'pubg-mobile:60-uc' });
  await buyer.startOrder(_id);

  const second = await startServer({ telegram, uri });
  await waitFor(() => second.output().includes('Another instance is polling'), 'the second instance to wait');
  const health = await second.health();
  assert.deepEqual([health.status, health.bot], ['ok', 'waiting'], 'a waiting instance must be healthy, or deployments deadlock');
  assert.equal(telegram.pollerCount(), 1);

  // The admin could not be reached before the restart: the notification is retried afterwards.
  await db.collection('orders').insertOne({
    orderNumber: 'FZ-900000', userId: (await db.collection('users').findOne({ telegramId: 1 }))._id, productId: _id,
    gameNameSnapshot: 'G', productNameSnapshot: 'P', amountSnapshot: '1', priceSnapshot: 1, currency: 'UZS', customerInfo: [],
    status: 'pending', paymentProvider: 'demo', paymentStatus: 'demo', idempotencyKey: 'k', adminNotified: false, createdAt: new Date(),
  });
  assert.equal(await first.stop(), 0, first.output());
  await second.ready();
  await waitFor(() => telegram.calls.some((c) => c.chat_id === ADMIN_ID && /FZ-900000/.test(c.text)), 'the retried notification');
  await buyer.say('5123456789');
  assert.match(buyer.last().text, /Buyurtmani tasdiqlang/, 'the draft survived the restart');

  assert.equal(await second.stop('SIGINT'), 0, second.output());
  assert.equal(await db.collection('settings').countDocuments({ key: 'polling_lock' }), 0, 'the lock is released');
  assert.ok(!`${first.output()}${second.output()}`.includes(TOKEN));
  telegram.close();
  await close();
});

test('a first start with an empty database fills the catalog; a restart adds nothing', { skip }, async () => {
  const telegram = await startFakeTelegram();
  const { uri, db, close } = await freshDatabase('empty');
  const first = await startServer({ telegram, uri });
  await first.ready();
  const person = createPerson(telegram, { id: 1 });
  await person.pressData('c');
  assert.equal(person.buttons().length, 8, '7 categories and the main menu');
  await person.press('Brawl Stars');
  assert.ok(person.data('30 Gems'));
  await db.collection('games').updateOne({ slug: 'steam' }, { $set: { isActive: false, deletedAt: new Date() } });
  assert.equal(await first.stop(), 0, first.output());
  const second = await startServer({ telegram, uri });
  await second.ready();
  assert.match(second.output(), /0 of 69 products added/);
  await person.pressData('c');
  assert.equal(person.buttons().length, 7, 'a deleted category does not come back');
  assert.equal(await second.stop(), 0, second.output());
  telegram.close();
  await close();
});

test('PAYMENT_DETAILS ends DEMO mode once; the choice of the admin stays; a typo does not stop the bot', { skip }, async () => {
  const telegram = await startFakeTelegram();
  const { uri, db, close } = await freshDatabase('card');
  const details = async () => (await db.collection('settings').findOne({ key: 'payment_details' }))?.value;
  const restart = async (PAYMENT_DETAILS) => {
    const app = await startServer({ telegram, uri, env: { PAYMENT_DETAILS } });
    await app.ready();
    return app;
  };
  const card = 'UZCARD | 8600 1111 2222 3333 | Ali <Valiyev>';
  let app = await restart(card);
  assert.equal(await details(), 'UZCARD\n8600 1111 2222 3333\nAli <Valiyev>');
  await waitFor(() => telegram.calls.some((c) => c.chat_id === ADMIN_ID && /8600 1111 2222 3333/.test(c.text)), 'the notice to the admin');
  const buyer = createPerson(telegram, { id: 1 });
  await buyer.startOrder((await db.collection('products').findOne({ seedKey: 'pubg-mobile:60-uc' }))._id);
  await buyer.say('5123456789');
  assert.doesNotMatch(buyer.last().text, /DEMO/);
  await buyer.press('Tasdiqlash');
  assert.match(buyer.last().text, /<code>8600 1111 2222 3333<\/code>\n<code>Ali &lt;Valiyev&gt;<\/code>/);
  assert.equal((await db.collection('orders').findOne()).paymentStatus, 'awaiting');
  assert.equal(await app.stop(), 0, app.output());
  assert.ok(!app.output().includes('8600'), 'the card does not reach the logs');

  await db.collection('settings').updateOne({ key: 'payment_details' }, { $set: { value: '9860 Admin' } });
  app = await restart(card);
  assert.equal(await details(), '9860 Admin');
  assert.equal(await app.stop(), 0, app.output());
  app = await restart('x');
  assert.equal(await details(), '9860 Admin');
  assert.match(app.output(), /PAYMENT_DETAILS could not be applied/);
  assert.equal(await app.stop(), 0, app.output());
  assert.deepEqual(telegram.problems, []);
  telegram.close();
  await close();
});

test('unexpected Telegram errors do not stop the bot; the token never reaches the logs', { skip }, async () => {
  const telegram = await startFakeTelegram();
  const { uri, close } = await freshDatabase('errors');
  const app = await startServer({ telegram, uri });
  await app.ready();
  const person = createPerson(telegram, { id: 1 });
  telegram.fail('sendPhoto', 1, { error_code: 400, description: 'Bad Request: PHOTO_INVALID' }, 2);
  telegram.fail('sendMessage', 1, { error_code: 400, description: `Bad Request: https://api/bot${TOKEN}/x` }, 1);
  await person.say('/start');
  assert.match(person.last().text, /Kutilmagan xatolik/);
  await person.say('/start');
  assert.match(person.last().text, /Xush kelibsiz/);
  assert.equal(person.last().method, 'sendMessage', 'text is the fallback when the picture is refused');
  assert.match(app.output(), /\[BOT_TOKEN\]/);
  assert.ok(!app.output().includes(TOKEN));
  assert.equal(await app.stop(), 0);
  telegram.close();
  await close();
});

test('a rejected token exits with an error', { skip }, async () => {
  const telegram = await startFakeTelegram();
  telegram.fail('getMe', undefined, { error_code: 401, description: 'Unauthorized' });
  const { uri, close } = await freshDatabase('token');
  const app = await startServer({ telegram, uri });
  assert.equal(await app.exited, 1);
  assert.match(app.output(), /rejected BOT_TOKEN/);
  await wait(0);
  telegram.close();
  await close();
});
