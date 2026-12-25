import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ADMIN_ID, TOKEN, freshDatabase, seedDatabase, skip, startFakeTelegram, startServer, waitFor } from './helpers.js';

/** Signs a Telegram Web App initData string exactly as a real client would, using the bot token. */
function signInitData(user, token = TOKEN) {
  const params = new URLSearchParams();
  params.set('auth_date', String(Math.floor(Date.now() / 1000)));
  params.set('query_id', 'AAE');
  params.set('user', JSON.stringify(user));
  const dcs = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(token).digest();
  params.set('hash', createHmac('sha256', secret).update(dcs).digest('hex'));
  return params.toString();
}

// Valid sample answers for every customer field, so any seeded product can be ordered.
const ANSWERS = {
  delivery_info: 'ID: 123456',
  pubg_player_id: '5123456789',
  brawl_player_tag: '#2PP0LYQ8',
  supercell_email: 'test@gmail.com',
  standoff_player_id: '12345678',
  roblox_username: 'Builder_2026',
  steam_account: 'steam_login',
  telegram_username: '@username',
  telegram_phone: '+998901234567',
  game_id: '123456789',
};

if (!skip) {
  let telegram, database, server, db, initData;
  const base = () => `http://127.0.0.1:${server.port}`;

  const call = async (path, { method = 'GET', headers = {}, body, raw } = {}) => {
    const res = await fetch(`${base()}${path}`, {
      method,
      headers: { 'x-telegram-init-data': initData, ...headers },
      body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  };
  const postJson = (path, obj) => call(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: obj });

  // The first orderable product, with valid answers for its required fields.
  let product;
  const answersFor = (p) => Object.fromEntries(p.requiredFields.map((key) => [key, ANSWERS[key]]));
  const keyOf = () => Math.random().toString(16).slice(2).padEnd(16, '0').slice(0, 24);

  before(async () => {
    telegram = await startFakeTelegram();
    database = await freshDatabase('miniapp');
    db = database.db;
    await seedDatabase(database.uri);
    server = await startServer({
      telegram,
      uri: database.uri,
      env: { PAYMENT_DETAILS: '8600123412341234|FUZZY PAY', WEBAPP_URL: 'https://fuzzy.example.com' },
    });
    await server.ready();
    initData = signInitData({ id: 7001, first_name: 'Mini', username: 'mini_user' });
  });
  after(async () => {
    assert.equal(await server.stop(), 0, server.output());
    assert.doesNotMatch(server.output(), / ERROR /, server.output());
    assert.deepEqual(telegram.problems, []);
    telegram.close();
    await database.close();
  });

  test('rejects requests without a valid signature', async () => {
    const res = await fetch(`${base()}/api/config`);
    assert.equal(res.status, 400);
    const tampered = await call('/api/config', { headers: { 'x-telegram-init-data': `${initData}0` } });
    assert.equal(tampered.status, 400);
  });

  test('config and catalog come from the database', async () => {
    const { status, data } = await call('/api/config');
    assert.equal(status, 200);
    assert.equal(data.shopName, 'FUZZY PAY');
    assert.equal(data.user.telegramId, 7001);
    assert.equal(data.admin, ADMIN_ID);

    const catalog = await call('/api/catalog');
    assert.equal(catalog.status, 200);
    assert.ok(catalog.data.games.length > 0, 'games are listed');
    assert.ok(typeof catalog.data.fields === 'object');
    product = catalog.data.games[0].products[0];
    assert.ok(product.id && product.price > 0);
    // Every required field has rendering metadata.
    for (const key of product.requiredFields) assert.ok(catalog.data.fields[key]?.label, `field meta for ${key}`);

    const user = await db.collection('users').findOne({ telegramId: 7001 });
    assert.equal(user.username, 'mini_user');
  });

  test('creates an order that awaits payment, then accepts a receipt', async () => {
    const idempotencyKey = keyOf();
    const create = await postJson('/api/orders', {
      items: [{ productId: product.id, quantity: 2, price: product.price }],
      answers: answersFor(product),
      idempotencyKey,
    });
    assert.equal(create.status, 200, JSON.stringify(create.data));
    assert.equal(create.data.needsPayment, true);
    assert.equal(create.data.created, true);
    assert.match(create.data.paymentDetails, /8600/);
    const order = create.data.order;
    assert.equal(order.status, 'pending');
    assert.equal(order.paymentStatus, 'awaiting');
    assert.equal(order.total, product.price * 2);

    // Same key is idempotent: no second order.
    const again = await postJson('/api/orders', {
      items: [{ productId: product.id, quantity: 2, price: product.price }],
      answers: answersFor(product),
      idempotencyKey,
    });
    assert.equal(again.data.created, false);
    assert.equal(again.data.order.id, order.id);

    // Upload a receipt as raw image bytes.
    const before = telegram.calls.length;
    const receipt = await call(`/api/orders/${order.id}/receipt`, {
      method: 'POST',
      headers: { 'content-type': 'image/png' },
      raw: Buffer.from('fake-png-bytes'),
    });
    assert.equal(receipt.status, 200, JSON.stringify(receipt.data));
    assert.equal(receipt.data.order.paymentStatus, 'review');
    assert.equal(receipt.data.order.hasReceipt, true);

    // The admin was told about the new paid order.
    await waitFor(
      () => telegram.calls.slice(before).some((c) => c.method === 'sendMessage' && c.chat_id === ADMIN_ID && /YANGI BUYURTMA/.test(c.text ?? '')),
      'the admin notification',
    );
    const stored = await db.collection('orders').findOne({ orderNumber: order.orderNumber });
    assert.equal(stored.paymentStatus, 'review');
    assert.ok(stored.paymentProof?.fileId, 'the receipt file is stored');
  });

  test('refuses a stale price and refuses bad input', async () => {
    const changed = await postJson('/api/orders', {
      items: [{ productId: product.id, quantity: 1, price: product.price + 1 }],
      answers: answersFor(product),
      idempotencyKey: keyOf(),
    });
    assert.equal(changed.status, 409);
    assert.equal(changed.data.changed, true);

    const bad = await postJson('/api/orders', {
      items: [{ productId: 'not-an-id', quantity: 1, price: product.price }],
      answers: answersFor(product),
      idempotencyKey: keyOf(),
    });
    assert.equal(bad.status, 400);
  });

  test('lists the customer orders and cancels an unpaid one', async () => {
    const list = await call('/api/orders?page=1');
    assert.equal(list.status, 200);
    assert.ok(list.data.orders.length >= 1);

    const create = await postJson('/api/orders', {
      items: [{ productId: product.id, quantity: 1, price: product.price }],
      answers: answersFor(product),
      idempotencyKey: keyOf(),
    });
    const cancel = await call(`/api/orders/${create.data.order.id}/cancel`, { method: 'POST' });
    assert.equal(cancel.status, 200);
    assert.equal(cancel.data.order.status, 'cancelled');
  });

  test('sets the Mini App menu button on startup', async () => {
    assert.ok(
      telegram.calls.some((c) => c.method === 'setChatMenuButton'),
      'the chat menu button was configured',
    );
  });
}
