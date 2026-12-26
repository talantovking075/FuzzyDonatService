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

  // --- login data (same flow as the bot, now done inside the Mini App) ---

  const robloxProduct = async () => {
    const catalog = await call('/api/catalog');
    const game = catalog.data.games.find((g) => g.slug === 'roblox');
    assert.ok(game, 'the Roblox game is listed');
    return game.products[0];
  };
  const placeRoblox = async () => {
    const rbx = await robloxProduct();
    const create = await postJson('/api/orders', {
      items: [{ productId: rbx.id, quantity: 1, price: rbx.price }],
      answers: { roblox_username: ANSWERS.roblox_username },
      idempotencyKey: keyOf(),
    });
    assert.equal(create.status, 200, JSON.stringify(create.data));
    return create.data.order;
  };
  // A stored password, so missingSecret is satisfied and the next step (code/approval/experience) is the one shown.
  const withPassword = { key: 'roblox_password', data: { v: 1 }, expiresAt: new Date(Date.now() + 3_600_000) };

  test('a Roblox order asks for the password, stores it encrypted, and rejects a bad one', async () => {
    const order = await placeRoblox();
    assert.equal(order.loginStep?.type, 'secret');
    assert.equal(order.loginStep.automatic, true);
    assert.equal(order.loginStep.secrets[0].key, 'roblox_password');

    const bad = await postJson(`/api/orders/${order.id}/secret`, { key: 'roblox_password', value: 'x' });
    assert.equal(bad.status, 400);

    const ok = await postJson(`/api/orders/${order.id}/secret`, { key: 'roblox_password', value: 'my-strong-pass' });
    assert.equal(ok.status, 200, JSON.stringify(ok.data));
    assert.equal(ok.data.order.loginStep, null, 'nothing else is pending before payment');
    assert.ok(ok.data.paymentDetails, 'still unpaid, so payment details come back');

    const stored = await db.collection('orders').findOne({ orderNumber: order.orderNumber });
    const entry = (stored.secrets ?? []).find((s) => s.key === 'roblox_password');
    assert.ok(entry, 'the password is stored');
    assert.ok(!JSON.stringify(entry.data).includes('my-strong-pass'), 'the password is encrypted, not plaintext');
  });

  test('a requested Roblox code can be reported missing from the Mini App', async () => {
    const order = await placeRoblox();
    await db.collection('orders').updateOne(
      { orderNumber: order.orderNumber },
      { $set: { status: 'confirmed', secrets: [withPassword], secretRequests: [{ key: 'roblox_code', requestedAt: new Date() }] } },
    );
    const detail = await call(`/api/orders/${order.id}`);
    assert.equal(detail.data.order.loginStep?.type, 'secret');
    assert.equal(detail.data.order.loginStep.secrets[0].key, 'roblox_code');

    const before = telegram.calls.length;
    const miss = await postJson(`/api/orders/${order.id}/secret-missing`, { key: 'roblox_code' });
    assert.equal(miss.status, 200, JSON.stringify(miss.data));
    const stored = await db.collection('orders').findOne({ orderNumber: order.orderNumber });
    assert.ok(stored.secretRequests.find((r) => r.key === 'roblox_code')?.missing, 'the request is marked missing');
    await waitFor(
      () => telegram.calls.slice(before).some((c) => c.method === 'sendMessage' && c.chat_id === ADMIN_ID),
      'the admin is told the code is missing',
    );
  });

  test('a Roblox login approval can be answered from the Mini App', async () => {
    const order = await placeRoblox();
    await db.collection('orders').updateOne(
      { orderNumber: order.orderNumber },
      { $set: { status: 'confirmed', secrets: [withPassword], loginApproval: { requestedAt: new Date() } } },
    );
    const detail = await call(`/api/orders/${order.id}`);
    assert.equal(detail.data.order.loginStep?.type, 'approval');

    const before = telegram.calls.length;
    const ans = await postJson(`/api/orders/${order.id}/approval`, { answer: 'approved' });
    assert.equal(ans.status, 200, JSON.stringify(ans.data));
    const stored = await db.collection('orders').findOne({ orderNumber: order.orderNumber });
    assert.equal(stored.loginApproval.answer, 'approved');
    await waitFor(
      () => telegram.calls.slice(before).some((c) => c.method === 'sendMessage' && c.chat_id === ADMIN_ID),
      'the admin hears about the approval',
    );

    const bad = await postJson(`/api/orders/${order.id}/approval`, { answer: 'nonsense' });
    assert.equal(bad.status, 400);
  });

  test('the Roblox experience pick-3 can be answered from the Mini App', async () => {
    const order = await placeRoblox();
    await db.collection('orders').updateOne(
      { orderNumber: order.orderNumber },
      { $set: { status: 'confirmed', secrets: [withPassword], experienceCheck: { requestedAt: new Date(), photoFileId: 'photo-xyz', selected: [] } } },
    );
    const detail = await call(`/api/orders/${order.id}`);
    assert.equal(detail.data.order.loginStep?.type, 'experience');

    await postJson(`/api/orders/${order.id}/experience/toggle`, { n: 1 });
    await postJson(`/api/orders/${order.id}/experience/toggle`, { n: 3 });
    const third = await postJson(`/api/orders/${order.id}/experience/toggle`, { n: 5 });
    assert.deepEqual(third.data.order.loginStep.selected, [1, 3, 5]);

    // A fourth pick is refused.
    const fourth = await postJson(`/api/orders/${order.id}/experience/toggle`, { n: 2 });
    assert.equal(fourth.status, 400);

    const before = telegram.calls.length;
    const confirm = await call(`/api/orders/${order.id}/experience/confirm`, { method: 'POST' });
    assert.equal(confirm.status, 200, JSON.stringify(confirm.data));
    assert.equal(confirm.data.order.loginStep, null);
    const stored = await db.collection('orders').findOne({ orderNumber: order.orderNumber });
    assert.ok(stored.experienceCheck.answeredAt, 'the answer is recorded');
    assert.deepEqual(stored.experienceCheck.selected, [1, 3, 5]);
    await waitFor(
      () => telegram.calls.slice(before).some((c) => c.method === 'sendMessage' && c.chat_id === ADMIN_ID),
      'the admin hears about the experience answer',
    );
  });
}
