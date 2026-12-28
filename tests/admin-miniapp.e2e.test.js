import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ADMIN_ID, TOKEN, freshDatabase, seedDatabase, skip, startFakeTelegram, startServer, waitFor } from './helpers.js';

function signInitData(user, token = TOKEN) {
  const params = new URLSearchParams();
  params.set('auth_date', String(Math.floor(Date.now() / 1000)));
  params.set('query_id', 'AAE');
  params.set('user', JSON.stringify(user));
  const dcs = [...params.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(token).digest();
  params.set('hash', createHmac('sha256', secret).update(dcs).digest('hex'));
  return params.toString();
}

if (!skip) {
  let telegram, database, server, db, admin, customer;
  const base = () => `http://127.0.0.1:${server.port}`;
  const keyOf = () => Math.random().toString(16).slice(2).padEnd(16, '0').slice(0, 24);

  const call = async (initData, path, { method = 'GET', body, raw, rawType } = {}) => {
    const headers = { 'x-telegram-init-data': initData };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (rawType) headers['content-type'] = rawType;
    const res = await fetch(`${base()}${path}`, { method, headers, body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined) });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  };
  const asAdmin = (path, opts) => call(admin, path, opts);
  const asCustomer = (path, opts) => call(customer, path, opts);

  // Places a Roblox order (needs login data) as the customer and returns its id + number.
  const placeRoblox = async () => {
    const catalog = await asCustomer('/api/catalog');
    const rbx = catalog.data.games.find((g) => g.slug === 'roblox').products[0];
    const create = await call(customer, '/api/orders', { method: 'POST', body: { items: [{ productId: rbx.id, quantity: 1, price: rbx.price }], answers: { roblox_username: 'Builder_2026' }, idempotencyKey: keyOf() } });
    assert.equal(create.status, 200, JSON.stringify(create.data));
    return create.data.order;
  };

  before(async () => {
    telegram = await startFakeTelegram();
    database = await freshDatabase('admin-miniapp');
    db = database.db;
    await seedDatabase(database.uri);
    server = await startServer({ telegram, uri: database.uri, env: { PAYMENT_DETAILS: '8600123412341234|FUZZY PAY' } });
    await server.ready();
    admin = signInitData({ id: ADMIN_ID, first_name: 'Admin', username: 'admin' });
    customer = signInitData({ id: 7001, first_name: 'Mini', username: 'mini_user' });
  });
  after(async () => {
    assert.equal(await server.stop(), 0, server.output());
    assert.doesNotMatch(server.output(), / ERROR /, server.output());
    assert.deepEqual(telegram.problems, []);
    telegram.close();
    await database.close();
  });

  test('the admin panel is closed to non-admins', async () => {
    for (const path of ['/api/admin/stats', '/api/admin/orders', '/api/admin/products', '/api/admin/customers']) {
      const res = await asCustomer(path);
      assert.equal(res.status, 400, `${path} must be refused`);
    }
    const write = await asCustomer('/api/admin/broadcast', { method: 'POST', body: { text: 'hi', idempotencyKey: keyOf() } });
    assert.equal(write.status, 400);
  });

  test('the admin sees statistics and the order list', async () => {
    const order = await placeRoblox();
    const stats = await asAdmin('/api/admin/stats');
    assert.equal(stats.status, 200, JSON.stringify(stats.data));
    assert.ok(Number.isInteger(stats.data.stats.total));
    assert.ok(stats.data.stats.total >= 1);

    const list = await asAdmin('/api/admin/orders?status=all&page=1');
    assert.equal(list.status, 200);
    assert.ok(list.data.orders.some((o) => o.id === order.id), 'the new order is listed');

    const detail = await asAdmin(`/api/admin/orders/${order.id}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.data.order.id, order.id);
    assert.ok(detail.data.order.actions, 'actions are serialized');
    assert.ok(detail.data.order.customer, 'the customer is included for the admin');
  });

  test('the admin confirms an order, requests a code, and reveals the values', async () => {
    const order = await placeRoblox();
    // The customer sets the automatic Roblox password before payment.
    const pass = await call(customer, `/api/orders/${order.id}/secret`, { method: 'POST', body: { key: 'roblox_password', value: 'my-strong-pass' } });
    assert.equal(pass.status, 200, JSON.stringify(pass.data));

    // The admin starts work on the unpaid order.
    const confirm = await asAdmin(`/api/admin/orders/${order.id}/confirm-manual`, { method: 'POST' });
    assert.equal(confirm.status, 200, JSON.stringify(confirm.data));
    assert.equal(confirm.data.order.status, 'confirmed');

    // The admin asks for the email code; the customer sends it; the admin reads it back.
    const ask = await asAdmin(`/api/admin/orders/${order.id}/request-secret`, { method: 'POST', body: { key: 'roblox_code' } });
    assert.equal(ask.status, 200, JSON.stringify(ask.data));
    const sendCode = await call(customer, `/api/orders/${order.id}/secret`, { method: 'POST', body: { key: 'roblox_code', value: '123456' } });
    assert.equal(sendCode.status, 200, JSON.stringify(sendCode.data));

    const code = await asAdmin(`/api/admin/orders/${order.id}/secret/roblox_code`);
    assert.equal(code.status, 200, JSON.stringify(code.data));
    assert.equal(code.data.value, '123456');
    const password = await asAdmin(`/api/admin/orders/${order.id}/secret/roblox_password`);
    assert.equal(password.status, 200);
    assert.equal(password.data.value, 'my-strong-pass');

    // A non-admin can never read a secret.
    const stolen = await asCustomer(`/api/admin/orders/${order.id}/secret/roblox_code`);
    assert.equal(stolen.status, 400);
  });

  test('the admin changes a product price', async () => {
    const products = await asAdmin('/api/admin/products');
    assert.equal(products.status, 200);
    const product = products.data.games[0].products[0];
    const newPrice = product.price + 1000;

    const stale = await asAdmin(`/api/admin/products/${product.id}/price`, { method: 'POST', body: { expectedPrice: product.price + 7, newPrice } });
    assert.equal(stale.status, 400, 'a wrong current price is refused');

    const ok = await asAdmin(`/api/admin/products/${product.id}/price`, { method: 'POST', body: { expectedPrice: product.price, newPrice } });
    assert.equal(ok.status, 200, JSON.stringify(ok.data));
    assert.equal(ok.data.product.price, newPrice);
  });

  test('the admin uploads, serves and removes a product photo', async () => {
    const product = (await asAdmin('/api/admin/products')).data.games[0].products[0];
    assert.equal(product.image, null, 'a product starts with no custom photo');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

    // A non-admin cannot upload.
    const blocked = await asCustomer(`/api/admin/products/${product.id}/image`, { method: 'POST', raw: png, rawType: 'image/png' });
    assert.equal(blocked.status, 400);

    // The admin uploads a photo.
    const up = await asAdmin(`/api/admin/products/${product.id}/image`, { method: 'POST', raw: png, rawType: 'image/png' });
    assert.equal(up.status, 200, JSON.stringify(up.data));
    assert.ok(up.data.product.image, 'the product now carries an image url');

    // It is served publicly (an <img> tag sends no Telegram signature).
    const img = await fetch(`${base()}/api/img/product/${product.id}`);
    assert.equal(img.status, 200);
    assert.equal(img.headers.get('content-type'), 'image/png');
    assert.equal(Buffer.from(await img.arrayBuffer()).length, png.length);

    // The shop shows the url to customers.
    const shop = await asCustomer('/api/catalog');
    assert.ok(shop.data.games.flatMap((g) => g.products).find((p) => p.id === product.id).image);

    // A wrong content type is refused.
    const badType = await asAdmin(`/api/admin/products/${product.id}/image`, { method: 'POST', raw: Buffer.from('x'), rawType: 'text/plain' });
    assert.equal(badType.status, 400);

    // Remove it.
    const del = await asAdmin(`/api/admin/products/${product.id}/image`, { method: 'DELETE' });
    assert.equal(del.status, 200);
    assert.equal(del.data.product.image, null);
    assert.equal((await fetch(`${base()}/api/img/product/${product.id}`)).status, 404);
  });

  test('the admin creates, edits and deletes categories and products', async () => {
    // A non-admin cannot write to the catalog.
    const blocked = await asCustomer('/api/admin/games', { method: 'POST', body: { name: 'X', emoji: '🎮', requiredField: 'game_id' } });
    assert.equal(blocked.status, 400);

    // The management list carries the form options.
    const meta = (await asAdmin('/api/admin/products')).data.meta;
    assert.ok(meta.productTypes.length > 0 && meta.fields.length > 0);

    // Create a category.
    const game = await asAdmin('/api/admin/games', { method: 'POST', body: { name: 'Mobile Legends', emoji: '🎮', description: 'MLBB', requiredField: 'game_id' } });
    assert.equal(game.status, 200, JSON.stringify(game.data));
    const gameId = game.data.game.id;

    // Create a product; it inherits the category's required field.
    const product = await asAdmin('/api/admin/products', { method: 'POST', body: { gameId, name: '100 Diamonds', amount: '100', price: 25000, productType: 'currency' } });
    assert.equal(product.status, 200, JSON.stringify(product.data));
    const productId = product.data.product.id;
    assert.equal(product.data.product.price, 25000);
    assert.deepEqual(product.data.product.requiredFields, ['game_id']);

    // A wrong product type is refused.
    const badType = await asAdmin('/api/admin/products', { method: 'POST', body: { gameId, name: 'Y', amount: '1', price: 1, productType: 'nope' } });
    assert.equal(badType.status, 400);

    // The new product shows up in the shop.
    const shop = await asCustomer('/api/catalog');
    assert.equal(shop.data.games.find((g) => g.id === gameId)?.products.some((p) => p.id === productId), true);

    // Edit the product and the category.
    assert.equal((await asAdmin(`/api/admin/products/${productId}`, { method: 'POST', body: { name: '110 Diamonds', amount: '110' } })).status, 200);
    assert.equal((await asAdmin(`/api/admin/games/${gameId}`, { method: 'POST', body: { name: 'MLBB', emoji: '🔥', defaultRequiredFields: ['game_id'] } })).status, 200);

    // Delete the product -> gone from the shop.
    assert.equal((await asAdmin(`/api/admin/products/${productId}`, { method: 'DELETE' })).status, 200);
    const shop2 = await asCustomer('/api/catalog');
    assert.notEqual(shop2.data.games.find((g) => g.id === gameId)?.products.some((p) => p.id === productId), true);

    // Delete the category -> gone from the shop.
    assert.equal((await asAdmin(`/api/admin/games/${gameId}`, { method: 'DELETE' })).status, 200);
    assert.equal((await asCustomer('/api/catalog')).data.games.some((g) => g.id === gameId), false);
  });

  test('the admin reorders categories', async () => {
    const before = (await asAdmin('/api/admin/products')).data.games.map((g) => g.id);
    assert.ok(before.length >= 2);
    const reordered = [before[before.length - 1], ...before.slice(0, before.length - 1)];

    const blocked = await asCustomer('/api/admin/games/reorder', { method: 'POST', body: { ids: reordered } });
    assert.equal(blocked.status, 400, 'a non-admin cannot reorder');

    const res = await asAdmin('/api/admin/games/reorder', { method: 'POST', body: { ids: reordered } });
    assert.equal(res.status, 200, JSON.stringify(res.data));

    const after = (await asAdmin('/api/admin/products')).data.games.map((g) => g.id);
    assert.deepEqual(after, reordered, 'the management list follows the new order');
    assert.equal((await asCustomer('/api/catalog')).data.games[0].id, reordered[0], 'the shop reflects it');
  });

  test('a category with more than one page of products is listed completely, each product once', async () => {
    const game = (await asAdmin('/api/admin/games', { method: 'POST', body: { name: 'Many Products', emoji: '🔥', requiredField: 'game_id' } })).data.game;
    const expected = [];
    for (let i = 1; i <= 21; i += 1) {
      const created = await asAdmin('/api/admin/products', { method: 'POST', body: { gameId: game.id, name: `${i} Gem`, amount: String(i), price: i * 1000, productType: 'currency' } });
      assert.equal(created.status, 200, JSON.stringify(created.data));
      expected.push(created.data.product.id);
    }
    const idsIn = (games) => games.find((g) => g.id === game.id).products.map((p) => p.id);
    assert.deepEqual(idsIn((await asCustomer('/api/catalog')).data.games), expected, 'the shop catalog');
    assert.deepEqual((await asCustomer(`/api/games/${game.id}/products`)).data.products.map((p) => p.id), expected, 'the category itself');
    assert.deepEqual(idsIn((await asAdmin('/api/admin/products')).data.games), expected, 'the admin catalog');
    assert.equal((await asAdmin(`/api/admin/games/${game.id}`, { method: 'DELETE' })).status, 200);
  });

  test('the admin adds a list of products: all of them or none', async () => {
    const game = (await asAdmin('/api/admin/games', { method: 'POST', body: { name: 'List Game', emoji: '🔥', requiredField: 'game_id' } })).data.game;
    const send = (items, as = asAdmin) => as('/api/admin/products/list', { method: 'POST', body: { gameId: game.id, items } });
    const names = async () => (await asAdmin('/api/admin/products')).data.games.find((g) => g.id === game.id).products.map((p) => p.name);
    const item = (n) => ({ name: `${n} Almaz`, amount: String(n), price: n * 100, productType: 'currency' });

    const added = await send([item(100), item(310), { name: 'Elite Pass', amount: '1', price: 50_000, productType: 'pass' }]);
    assert.equal(added.status, 200, JSON.stringify(added.data));
    assert.deepEqual(added.data.products.map((p) => [p.name, p.price, p.requiredFields[0]]), [['100 Almaz', 10_000, 'game_id'], ['310 Almaz', 31_000, 'game_id'], ['Elite Pass', 50_000, 'game_id']]);
    const before = await names();
    assert.equal(before.length, 3);

    for (const [why, items] of [
      ['a name that already exists', [item(520), { ...item(100), name: '100 almaz' }]],
      ['the same name twice', [item(520), item(520)]],
      ['a wrong price', [item(520), { ...item(1060), price: 0 }]],
      ['an unknown type', [item(520), { ...item(1060), productType: 'x' }]],
      ['an empty list', []],
      ['too many', Array.from({ length: 51 }, (_, i) => item(1000 + i))],
      ['no list', undefined],
    ]) {
      assert.equal((await send(items)).status, 400, why);
      assert.deepEqual(await names(), before, `${why} must add nothing`);
    }
    assert.equal((await send([item(520)], asCustomer)).status, 400, 'customers are refused');
    const most = await send(Array.from({ length: 50 }, (_, i) => item(1000 + i)));
    assert.equal(most.status, 200, JSON.stringify(most.data));
    assert.equal((await names()).length, 53);
    assert.equal((await asAdmin(`/api/admin/games/${game.id}`, { method: 'DELETE' })).status, 200);
  });

  test('the admin lists, bans and unbans a customer', async () => {
    const list = await asAdmin('/api/admin/customers?page=1');
    assert.equal(list.status, 200);
    const target = list.data.customers.find((c) => c.telegramId === 7001);
    assert.ok(target, 'the customer is listed');

    const ban = await asAdmin(`/api/admin/customers/${target.id}/ban`, { method: 'POST', body: { banned: true } });
    assert.equal(ban.status, 200);
    assert.equal(ban.data.customer.banned, true);

    const unban = await asAdmin(`/api/admin/customers/${target.id}/ban`, { method: 'POST', body: { banned: false } });
    assert.equal(unban.status, 200);
    assert.equal(unban.data.customer.banned, false);
  });

  test('order and customer lists start with the newest entries and count pages from 1', async () => {
    const buyer = signInitData({ id: 7050, first_name: 'Pager' });
    const steam = (await call(buyer, '/api/catalog')).data.games.find((g) => g.slug === 'steam').products[0];
    const newestFirst = [];
    for (let i = 0; i < 9; i += 1) {
      const res = await call(buyer, '/api/orders', { method: 'POST', body: { items: [{ productId: steam.id, quantity: 1, price: steam.price }], answers: { steam_account: 'steam_login' }, idempotencyKey: keyOf() } });
      assert.equal(res.status, 200, JSON.stringify(res.data));
      newestFirst.unshift(res.data.order.id);
    }
    const first = (await call(buyer, '/api/orders?page=1')).data;
    const second = (await call(buyer, '/api/orders?page=2')).data;
    assert.deepEqual([first.page, first.pages, second.page], [1, 2, 2]);
    assert.deepEqual([...first.orders, ...second.orders].map((o) => o.id), newestFirst);
    assert.deepEqual((await call(buyer, '/api/orders')).data.orders, first.orders, 'the first page is the default');

    const admins = (await asAdmin('/api/admin/orders?status=all&page=1')).data;
    assert.equal(admins.page, 1);
    assert.deepEqual(admins.orders.map((o) => o.id), newestFirst.slice(0, admins.orders.length));

    for (let id = 7051; id < 7060; id += 1) await call(signInitData({ id, first_name: `C${id}` }), '/api/config');
    const pages = [];
    for (let page = 1; page === 1 || page <= pages[0].pages; page += 1) pages.push((await asAdmin(`/api/admin/customers?page=${page}`)).data);
    assert.ok(pages.length > 1);
    assert.deepEqual(pages.map((p) => p.page), pages.map((_, i) => i + 1));
    const ids = pages.flatMap((p) => p.customers.map((c) => c.id));
    assert.equal(ids.length, pages[0].total);
    assert.equal(new Set(ids).size, ids.length, 'nobody is skipped or listed twice');
  });

  test('the admin deletes all orders, and only the orders', async () => {
    const clear = (body, as = asAdmin) => as('/api/admin/orders/clear', { method: 'POST', body });
    const order = await placeRoblox();
    await call(customer, `/api/orders/${order.id}/secret`, { method: 'POST', body: { key: 'roblox_password', value: 'my-strong-pass' } });
    await asAdmin(`/api/admin/orders/${order.id}/confirm-manual`, { method: 'POST' });
    await db.collection('orders').updateOne({ orderNumber: order.orderNumber }, { $set: { secretMessageIds: [4321] } });

    const info = (await asAdmin('/api/admin/orders/clear')).data;
    assert.equal(info.total, await db.collection('orders').countDocuments());
    assert.ok(info.open >= 1 && info.paid >= 1 && info.total >= info.open && info.open >= info.paid, JSON.stringify(info));

    for (const [why, body, as] of [
      ['a customer', { word: info.word, total: info.total }, asCustomer],
      ['no word', { total: info.total }],
      ['a wrong word', { word: 'ha', total: info.total }],
      ['a number that is not current', { word: info.word, total: info.total - 1 }],
      ['no number', { word: info.word }],
    ]) {
      assert.equal((await clear(body, as)).status, 400, why);
      assert.equal(await db.collection('orders').countDocuments(), info.total, `${why} must delete nothing`);
    }
    assert.equal((await asCustomer('/api/admin/orders/clear')).status, 400);

    const others = async () => Object.fromEntries(await Promise.all(['products', 'games', 'users', 'settings', 'productimages', 'pricehistories'].map(async (name) => [name, await db.collection(name).find().sort({ _id: 1 }).project({ updatedAt: 0, lastActiveAt: 0, lastSeenAt: 0 }).toArray()])));
    const before = await others();
    const done = await clear({ word: info.word, total: info.total });
    assert.equal(done.status, 200, JSON.stringify(done.data));
    assert.equal(done.data.deleted, info.total);
    assert.equal(await db.collection('orders').countDocuments(), 0);
    assert.deepEqual(await others(), before, 'everything else stays');
    assert.ok(telegram.calls.some((c) => c.method === 'deleteMessage' && c.message_id === 4321), 'login data in the chat is removed');
    assert.equal((await asAdmin('/api/admin/stats')).data.stats.total, 0);
    assert.equal((await clear({ word: info.word, total: info.total })).status, 400, 'a second press does nothing');

    const next = await placeRoblox();
    assert.ok(next.orderNumber > order.orderNumber, 'the numbers go on');
  });

  test('the admin starts a broadcast to all customers', async () => {
    const info = await asAdmin('/api/admin/broadcast');
    assert.equal(info.status, 200);
    assert.ok(info.data.recipients >= 1);

    const before = telegram.calls.length;
    const sent = await asAdmin('/api/admin/broadcast', { method: 'POST', body: { text: 'Aksiya boshlandi!', idempotencyKey: keyOf() } });
    assert.equal(sent.status, 200, JSON.stringify(sent.data));
    assert.equal(sent.data.started, true);
    // The customer's copy is delivered in the background.
    await waitFor(
      () => telegram.calls.slice(before).some((c) => c.method === 'copyMessage' && c.chat_id === 7001),
      'the broadcast copy to the customer',
    );
  });
}
