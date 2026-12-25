'use strict';

const tg = window.Telegram?.WebApp;
const screen = document.getElementById('screen');
const toastEl = document.getElementById('toast');

const state = {
  catalog: null, // { games, fields }
  cart: new Map(), // productId -> { product, quantity }
  stack: [], // view history: { name, ...params }
  config: null,
};

/* ---------- helpers ---------- */

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => `${Number(n).toLocaleString('ru-RU')} so‘m`;

// Game logos bundled with the app (by slug). Falls back to a DB imageUrl, then the emoji.
const LOGOS = {
  'brawl-stars': 'logos/brawl-stars.png',
  'pubg-mobile': 'logos/pubg-mobile.png',
  'standoff-2': 'logos/standoff-2.png',
  roblox: 'logos/roblox.png',
  steam: 'logos/steam.png',
  'telegram-stars': 'logos/telegram-stars.png',
  'telegram-premium': 'logos/telegram-premium.png',
};
const logoOf = (game) => LOGOS[game.slug] || game.imageUrl || null;

// Per-product artwork (by game slug). A product matches by exact name first, then by its type
// (so every currency pack shares one image). Falls back to null → no thumbnail.
const PRODUCT_IMG = {
  'brawl-stars': {
    currency: 'products/brawl-gems.webp',
    'Brawl Pass': 'products/brawl-pass.webp',
    'Brawl Pass Plus': 'products/brawl-pass-plus.webp',
    'Pro Pass': 'products/brawl-pro-pass.webp',
  },
  'pubg-mobile': { currency: 'products/pubg-uc.webp' },
  'standoff-2': { currency: 'products/standoff-gold.png', pass: 'products/standoff-gold-pass.png' },
  roblox: { currency: 'products/roblox-robux.png' },
  steam: { currency: 'products/steam-usd.png' },
  'telegram-stars': { currency: 'products/tg-stars.png' },
  'telegram-premium': { subscription: 'products/tg-premium.png' },
};
function productImg(gameSlug, product) {
  const map = PRODUCT_IMG[gameSlug];
  if (!map) return null;
  return map[product.name] || map[product.productType] || null;
}

let toastTimer;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toastEl.hidden = true), 2600);
}

function fail(message) {
  if (tg?.showAlert) tg.showAlert(message);
  else toast(message);
}

async function api(path, { method = 'GET', json, raw, rawType } = {}) {
  const headers = { 'X-Telegram-Init-Data': tg?.initData ?? '' };
  let body;
  if (json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(json);
  } else if (raw !== undefined) {
    headers['Content-Type'] = rawType;
    body = raw;
  }
  const res = await fetch(`/api${path}`, { method, headers, body });
  let data = {};
  try {
    data = await res.json();
  } catch {
    /* non-JSON */
  }
  if (!res.ok) {
    const error = new Error(data.error || 'Xatolik yuz berdi.');
    error.status = res.status;
    error.changed = data.changed;
    throw error;
  }
  return data;
}

function loading() {
  screen.innerHTML = '<div class="spinner"></div>';
}

/* ---------- cart storage ---------- */

function cartKey() {
  return `fuzzy_cart_${state.config?.user?.telegramId ?? 'anon'}`;
}
function saveCart() {
  try {
    const items = [...state.cart.values()].map(({ product, quantity }) => ({ productId: product.id, quantity }));
    localStorage.setItem(cartKey(), JSON.stringify(items));
  } catch {
    /* storage may be unavailable in the webview */
  }
}
function restoreCart() {
  const byId = new Map();
  for (const game of state.catalog.games) for (const product of game.products) byId.set(product.id, { ...product, gameName: game.name, gameSlug: game.slug });
  let saved = [];
  try {
    saved = JSON.parse(localStorage.getItem(cartKey()) || '[]');
  } catch {
    saved = [];
  }
  state.cart = new Map();
  for (const { productId, quantity } of saved) {
    const product = byId.get(productId);
    if (product && quantity > 0) state.cart.set(productId, { product, quantity: Math.min(quantity, 20) });
  }
  state.productIndex = byId;
}
const cartCount = () => [...state.cart.values()].reduce((n, e) => n + e.quantity, 0);
const cartTotal = () => [...state.cart.values()].reduce((n, e) => n + e.product.price * e.quantity, 0);

function setQuantity(productId, quantity) {
  const entry = state.cart.get(productId) ?? { product: state.productIndex.get(productId), quantity: 0 };
  if (!entry.product) return;
  entry.quantity = Math.max(0, Math.min(20, quantity));
  if (entry.quantity === 0) state.cart.delete(productId);
  else state.cart.set(productId, entry);
  saveCart();
}

/* ---------- navigation ---------- */

function go(view) {
  state.stack.push(view);
  render();
}
function replace(view) {
  state.stack[state.stack.length - 1] = view;
  render();
}
function back() {
  if (state.stack.length > 1) {
    state.stack.pop();
    render();
  }
}
function root(view) {
  state.stack = [view];
  render();
}

const ROOT_TAB = { catalog: 'shop', game: 'shop', cart: 'shop', checkout: 'shop', payment: 'shop', orders: 'orders', order: 'orders', profile: 'profile' };

function updateTabbar(name) {
  const active = ROOT_TAB[name] || 'shop';
  document.querySelectorAll('.tab-item').forEach((el) => el.classList.toggle('active', el.dataset.tab === active));
}

function render() {
  const view = state.stack[state.stack.length - 1];
  if (tg?.BackButton) state.stack.length > 1 ? tg.BackButton.show() : tg.BackButton.hide();
  updateTabbar(view.name);
  const views = { catalog: viewCatalog, game: viewGame, cart: viewCart, checkout: viewCheckout, payment: viewPayment, orders: viewOrders, order: viewOrder, profile: viewProfile };
  (views[view.name] || viewCatalog)(view);
}

/* ---------- views ---------- */

function cartBar() {
  const count = cartCount();
  if (count === 0) return '';
  return `<div class="cartbar"><button class="btn gold" id="goCart">🧺 Savat (${count}) · ${money(cartTotal())}</button></div>`;
}

function bindCartBar() {
  const goCart = document.getElementById('goCart');
  if (goCart) goCart.addEventListener('click', () => go({ name: 'cart' }));
}

function viewCatalog() {
  const games = state.catalog.games;
  if (games.length === 0) {
    screen.innerHTML = '<div class="empty"><div class="big">🧺</div>Hozircha mahsulotlar yo‘q. Keyinroq urinib ko‘ring.</div>';
    return;
  }
  screen.innerHTML = `<div class="section-title">Populyar o‘yinlar</div><div class="grid">${games.map(gameCard).join('')}</div>${cartBar()}`;
  screen.querySelectorAll('[data-game]').forEach((el) => el.addEventListener('click', () => go({ name: 'game', gameId: el.dataset.game })));
  bindCartBar();
}

function gameCard(game) {
  const min = Math.min(...game.products.map((p) => p.price));
  const logo = logoOf(game);
  const icon = logo ? `<img src="${esc(logo)}" alt="" loading="lazy" />` : `<span class="gemoji">${esc(game.emoji)}</span>`;
  return `
    <div class="gcard" data-game="${game.id}" data-emoji="${esc(game.emoji)}">
      <div class="gicon${logo ? ' has-logo' : ''}">${icon}</div>
      <div><div class="gname">${esc(game.name)}</div><div class="gsub">${esc(game.description || 'To‘ldirish xizmati')}</div></div>
      <div class="gcard-foot">
        <div class="gprice"><span class="from">dan</span>${money(min)}</div>
        <div class="garrow">→</div>
      </div>
    </div>`;
}

/** Splits a game's products into sections by type (Gems, Pass, Robux, Obuna…), keeping catalog order. */
function sectionsOf(game) {
  const order = [];
  const byType = new Map();
  for (const p of game.products) {
    if (!byType.has(p.productType)) {
      byType.set(p.productType, []);
      order.push(p.productType);
    }
    byType.get(p.productType).push(p);
  }
  return order.map((type) => ({ type, label: sectionLabel(type, byType.get(type)), products: byType.get(type) }));
}

function sectionLabel(type, products) {
  if (type === 'currency') {
    const unit = (products[0]?.name || '').replace(/^[\d.,/\s]+/, '').trim();
    return unit || products[0]?.productTypeLabel || 'Paketlar';
  }
  return (products[0]?.productTypeLabel || type).replace(/^[^\p{L}\d]+/u, '').trim() || products[0]?.productTypeLabel;
}

function viewGame(view) {
  const game = state.catalog.games.find((g) => g.id === view.gameId);
  if (!game) return root({ name: 'catalog' });
  const sections = sectionsOf(game);
  const active = sections.find((s) => s.type === view.tab) ?? sections[0];
  const tabs =
    sections.length > 1
      ? `<div class="tabs">${sections.map((s) => `<button class="tab ${s === active ? 'active' : ''}" data-tab="${s.type}">${esc(s.label)}</button>`).join('')}</div>`
      : '';
  const logo = logoOf(game);
  const ptIcon = logo ? `<span class="pt-logo"><img src="${esc(logo)}" alt="" /></span>` : `<span class="pt-emoji">${esc(game.emoji)}</span>`;
  screen.innerHTML = `
    <div class="page-title">${ptIcon}${esc(game.name)}</div>
    ${tabs}
    ${active.products.map((p) => productRow(p, game.slug)).join('')}
    ${cartBar()}`;
  screen.querySelectorAll('[data-tab]').forEach((el) => el.addEventListener('click', () => { view.tab = el.dataset.tab; viewGame(view); }));
  screen.querySelectorAll('[data-add]').forEach((el) => el.addEventListener('click', () => changeQty(el.dataset.add, 1)));
  screen.querySelectorAll('[data-sub]').forEach((el) => el.addEventListener('click', () => changeQty(el.dataset.sub, -1)));
  bindCartBar();
}

async function viewProfile() {
  loading();
  let data;
  try {
    data = await api('/profile');
  } catch (error) {
    fail(error.message);
    screen.innerHTML = '<div class="empty">Profilni yuklab bo‘lmadi.</div>';
    return;
  }
  const u = data.user;
  const name = esc(u.firstName || 'Mijoz');
  const initial = esc((u.firstName || 'F').trim().charAt(0).toUpperCase());
  screen.innerHTML = `
    <div class="profile-head">
      <div class="avatar">${initial}</div>
      <div><div class="profile-name">${name}</div><div class="profile-id">${u.username ? '@' + esc(u.username) + ' · ' : ''}ID ${esc(u.telegramId)}</div></div>
    </div>
    <div class="stats">
      <div class="stat"><div class="n">${data.summary.total}</div><div class="l">Jami</div></div>
      <div class="stat"><div class="n">${data.summary.open}</div><div class="l">Jarayonda</div></div>
      <div class="stat"><div class="n">${data.summary.completed}</div><div class="l">Bajarilgan</div></div>
    </div>
    <button class="btn secondary" id="toOrders">📦 Buyurtmalarim</button>
    <button class="btn secondary" id="toShop">🛍 Xaridni boshlash</button>
    <div class="notice info" style="margin-top:14px">🔒 Parol va kodlarni faqat bot ichida, so‘ralgan paytda kiriting. Chatda so‘ragan odamga, o‘zini admin desa ham, bermang.</div>`;
  document.getElementById('toOrders').addEventListener('click', () => root({ name: 'orders' }));
  document.getElementById('toShop').addEventListener('click', () => root({ name: 'catalog' }));
}

function productRow(product, gameSlug) {
  const qty = state.cart.get(product.id)?.quantity ?? 0;
  const controls =
    qty > 0
      ? `<div class="qty"><button data-sub="${product.id}">−</button><span class="qty-val">${qty}</span><button class="add" data-add="${product.id}">+</button></div>`
      : `<div class="qty"><button class="add" data-add="${product.id}">+</button></div>`;
  const img = productImg(gameSlug, product);
  const thumb = img ? `<div class="pthumb"><img src="${esc(img)}" alt="" loading="lazy" /></div>` : '';
  return `
    <div class="product">
      ${thumb}
      <div class="product-info">
        <div class="product-name">${esc(product.name)}</div>
        <div class="product-meta">${esc(product.productTypeLabel)} · ${esc(product.amount)}</div>
      </div>
      <div class="product-right">
        <div class="product-price">${money(product.price)}</div>
        ${controls}
      </div>
    </div>`;
}

function changeQty(productId, delta) {
  const current = state.cart.get(productId)?.quantity ?? 0;
  setQuantity(productId, current + delta);
  if (tg?.HapticFeedback) tg.HapticFeedback.selectionChanged();
  // Re-render the current view so the stepper, the totals and the cart bar stay in sync.
  const top = state.stack[state.stack.length - 1];
  if (top.name === 'game') viewGame(top);
  else if (top.name === 'cart') viewCart();
}

function viewCart() {
  const entries = [...state.cart.values()];
  if (entries.length === 0) {
    screen.innerHTML = '<div class="empty"><div class="big">🧺</div>Savat bo‘sh.<br />Mahsulot tanlab, qaytib keling.</div><button class="btn secondary" id="toCatalog">🛍 Katalogga o‘tish</button>';
    document.getElementById('toCatalog').addEventListener('click', () => root({ name: 'catalog' }));
    return;
  }
  const rows = entries
    .map(
      ({ product, quantity }) => {
        const img = productImg(product.gameSlug, product);
        const thumb = img ? `<div class="pthumb"><img src="${esc(img)}" alt="" loading="lazy" /></div>` : '';
        return `
      <div class="product">
        ${thumb}
        <div class="product-info">
          <div class="product-name">${esc(product.name)}</div>
          <div class="product-meta">${esc(product.gameName)} · ${esc(product.amount)} · ${money(product.price)}</div>
        </div>
        <div class="qty"><button data-sub="${product.id}">−</button><span class="qty-val">${quantity}</span><button class="add" data-add="${product.id}">+</button></div>
      </div>`;
      },
    )
    .join('');
  screen.innerHTML = `
    <div class="section-title">Savat</div>
    ${rows}
    <div class="card"><div class="total"><span class="k">Jami</span><span class="v">${money(cartTotal())}</span></div></div>
    <button class="btn" id="checkout">✅ Buyurtma berish</button>
    <button class="btn ghost" id="addMore">+ Yana mahsulot qo‘shish</button>`;
  screen.querySelectorAll('[data-add]').forEach((el) => el.addEventListener('click', () => changeQty(el.dataset.add, 1)));
  screen.querySelectorAll('[data-sub]').forEach((el) => el.addEventListener('click', () => changeQty(el.dataset.sub, -1)));
  document.getElementById('addMore').addEventListener('click', () => root({ name: 'catalog' }));
  document.getElementById('checkout').addEventListener('click', () => go({ name: 'checkout' }));
}

function requiredFieldKeys() {
  const keys = new Set();
  for (const { product } of state.cart.values()) for (const key of product.requiredFields ?? []) keys.add(key);
  return [...keys];
}

function viewCheckout(view) {
  const keys = requiredFieldKeys();
  view.answers = view.answers ?? {};
  const username = tg?.initDataUnsafe?.user?.username;
  const fields = keys
    .map((key) => {
      const meta = state.catalog.fields[key];
      if (!meta) return '';
      const value = esc(view.answers[key] ?? '');
      const chip = meta.offerOwnUsername && username ? `<span class="chip" data-fill="${key}" data-value="@${esc(username)}">@${esc(username)} — o‘zim</span>` : '';
      return `
        <div class="field">
          <label>${esc(meta.label)}</label>
          <p class="hint">${meta.prompt}</p>
          <input type="text" data-key="${esc(key)}" value="${value}" placeholder="${esc(meta.example)}" autocomplete="off" />
          ${chip}
        </div>`;
    })
    .join('');

  screen.innerHTML = `
    <div class="section-title">Ma’lumotlar</div>
    <div class="notice info">🔒 Parol yoki maxfiy kodni bu yerga yozmang — ular kerak bo‘lsa bot ichida, shifrlangan holda so‘raladi.</div>
    ${fields || '<div class="card">Qo‘shimcha ma’lumot talab qilinmaydi.</div>'}
    <div class="card"><div class="total"><span class="k">To‘lanadi</span><span class="v">${money(cartTotal())}</span></div></div>
    <button class="btn" id="place">🛒 Buyurtmani tasdiqlash</button>`;

  screen.querySelectorAll('input[data-key]').forEach((input) => input.addEventListener('input', () => (view.answers[input.dataset.key] = input.value)));
  screen.querySelectorAll('[data-fill]').forEach((chip) =>
    chip.addEventListener('click', () => {
      view.answers[chip.dataset.fill] = chip.dataset.value;
      render();
    }),
  );
  document.getElementById('place').addEventListener('click', () => placeOrder(view));
}

async function placeOrder(view) {
  const keys = requiredFieldKeys();
  for (const key of keys) {
    if (!String(view.answers[key] ?? '').trim()) return fail(`«${state.catalog.fields[key]?.label ?? key}» to‘ldirilmagan.`);
  }
  view.idempotencyKey = view.idempotencyKey ?? (crypto.randomUUID?.() ?? `${Date.now()}${Math.random()}`).replace(/[^a-f\d]/gi, '').slice(0, 32).padEnd(32, '0');
  const items = [...state.cart.values()].map(({ product, quantity }) => ({ productId: product.id, quantity, price: product.price }));
  const btn = document.getElementById('place');
  if (btn) btn.disabled = true;
  try {
    const data = await api('/orders', { method: 'POST', json: { items, answers: view.answers, idempotencyKey: view.idempotencyKey } });
    localStorage.removeItem(cartKey());
    state.cart.clear();
    if (data.needsPayment) root({ name: 'payment', order: data.order, paymentDetails: data.paymentDetails });
    else root({ name: 'order', orderId: data.order.id, order: data.order });
    toast('✅ Buyurtma qabul qilindi!');
  } catch (error) {
    if (btn) btn.disabled = false;
    if (error.changed) {
      fail('Narx yoki mahsulot o‘zgardi. Katalog yangilanadi.');
      await bootstrapCatalog();
      root({ name: 'cart' });
      return;
    }
    fail(error.message);
  }
}

function paymentBlock(order, details) {
  return `
    <div class="card">
      <div class="row"><span class="k">Buyurtma</span><span class="v">${esc(order.orderNumber)}</span></div>
      <div class="total"><span class="k">To‘lov summasi</span><span class="v">${money(order.total)}</span></div>
    </div>
    <div class="section-title">To‘lov ma’lumotlari</div>
    ${details ? `<div class="pay-details" id="payDetails">${esc(details)}</div><button class="btn ghost" id="copyDetails">📋 Nusxa olish</button>` : '<div class="card">To‘lov ma’lumotlari hozircha yo‘q. Admin bilan bog‘laning.</div>'}
    <div class="notice warn">1. Aynan <b>${money(order.total)}</b> o‘tkazing.<br />2. Chek rasmini (skrinshot) yoki PDF’ni pastdan yuklang.<br />🔒 Karta PIN, CVV yoki SMS-kodni hech kimga bermang.</div>
    <input type="file" id="receiptFile" class="file-input" accept="image/jpeg,image/png,image/webp,application/pdf" />
    <button class="btn" id="uploadReceipt">📤 To‘lov chekini yuklash</button>`;
}

function viewPayment(view) {
  const order = view.order;
  screen.innerHTML = `
    <div class="section-title">To‘lov</div>
    <div class="notice info">✅ Buyurtma yaratildi. To‘lovni amalga oshirib, chekni yuklang.</div>
    ${paymentBlock(order, view.paymentDetails)}
    <button class="btn secondary" id="later">📦 Keyinroq — Buyurtmalarimga o‘tish</button>`;
  wirePayment(view, order);
  document.getElementById('later').addEventListener('click', () => root({ name: 'orders' }));
}

function wirePayment(view, order) {
  const copy = document.getElementById('copyDetails');
  if (copy) copy.addEventListener('click', () => {
    const text = document.getElementById('payDetails').textContent;
    navigator.clipboard?.writeText(text).then(() => toast('📋 Nusxa olindi'), () => toast(text));
  });
  const file = document.getElementById('receiptFile');
  const upload = document.getElementById('uploadReceipt');
  upload.addEventListener('click', () => file.click());
  file.addEventListener('change', () => uploadReceipt(order.id, file.files[0], upload));
}

async function uploadReceipt(orderId, fileObj, btn) {
  if (!fileObj) return;
  if (fileObj.size === 0 || fileObj.size > 10 * 1024 * 1024) return fail('Fayl hajmi 10 MB dan oshmasligi kerak.');
  btn.disabled = true;
  btn.textContent = '⏳ Yuklanmoqda...';
  try {
    const buffer = await fileObj.arrayBuffer();
    const type = /pdf$/i.test(fileObj.type) ? 'application/pdf' : fileObj.type || 'image/jpeg';
    const data = await api(`/orders/${orderId}/receipt`, { method: 'POST', raw: buffer, rawType: type });
    root({ name: 'order', orderId: data.order.id, order: data.order });
    toast('✅ Chek qabul qilindi!');
  } catch (error) {
    fail(error.message);
    btn.disabled = false;
    btn.textContent = '📤 To‘lov chekini yuklash';
  }
}

async function viewOrders() {
  loading();
  try {
    const { orders } = await api('/orders?page=1');
    if (orders.length === 0) {
      screen.innerHTML = '<div class="empty"><div class="big">📦</div>Hali buyurtmangiz yo‘q.</div><button class="btn secondary" id="toCatalog">🛍 Xaridni boshlash</button>';
      document.getElementById('toCatalog').addEventListener('click', () => root({ name: 'catalog' }));
      return;
    }
    screen.innerHTML =
      '<div class="section-title">Buyurtmalarim</div>' +
      orders
        .map(
          (o) => `
          <div class="order-item" data-order="${o.id}">
            <div><div class="on">${esc(o.orderNumber)} · ${esc(o.title)}</div><div class="ot">${money(o.total)}</div></div>
            <span class="badge" style="background:${statusColor(o.status)}1f;color:${statusColor(o.status)}">${esc(o.statusLabel)}</span>
          </div>`,
        )
        .join('');
    screen.querySelectorAll('[data-order]').forEach((el) => el.addEventListener('click', () => go({ name: 'order', orderId: el.dataset.order })));
  } catch (error) {
    fail(error.message);
    screen.innerHTML = '<div class="empty">Yuklab bo‘lmadi.</div>';
  }
}

function statusColor(status) {
  return { pending: '#f39c12', confirmed: '#3498db', processing: '#9b59b6', completed: '#2ecc71', cancelled: '#e74c3c' }[status] || '#8a90a2';
}

async function viewOrder(view) {
  loading();
  let order;
  let paymentDetails = null;
  try {
    const data = await api(`/orders/${view.orderId}`);
    order = data.order;
    paymentDetails = data.paymentDetails;
  } catch (error) {
    fail(error.message);
    return back();
  }
  const items = order.items
    .map((it) => `<div class="row"><span class="k">${esc(it.productName)} ×${it.quantity}</span><span class="v">${money(it.price * it.quantity)}</span></div>`)
    .join('');
  const info = order.customerInfo.map((c) => `<div class="row"><span class="k">${esc(c.label)}</span><span class="v">${esc(c.value)}</span></div>`).join('');

  let actions = '';
  if (order.pendingLoginStep) {
    actions += `<div class="notice warn">🔐 Admin yetkazish uchun <b>${esc(order.pendingLoginStep)}</b> so‘rayapti. Buni bot ichida, xavfsiz tarzda kiritasiz.</div><button class="btn" id="openBot">💬 Botni ochib davom etish</button>`;
  }
  if (order.isUnpaid) {
    actions += paymentBlock(order, paymentDetails) + '<button class="btn danger" id="cancelOrder">❌ Buyurtmani bekor qilish</button>';
  }

  screen.innerHTML = `
    <div class="section-title">${esc(order.orderNumber)}</div>
    <div class="card">
      <div class="row"><span class="k">Holat</span><span class="v"><span class="badge" style="background:${statusColor(order.status)}1f;color:${statusColor(order.status)}">${esc(order.statusLabel)}</span></span></div>
      <div class="row"><span class="k">To‘lov</span><span class="v">${esc(order.paymentStatusLabel)}</span></div>
      ${items}
      ${info}
      <div class="total"><span class="k">Jami</span><span class="v">${money(order.total)}</span></div>
    </div>
    ${actions}
    <button class="btn ghost" id="refresh">🔄 Holatni yangilash</button>`;

  const openBot = document.getElementById('openBot');
  if (openBot) openBot.addEventListener('click', () => tg?.close());
  if (order.isUnpaid) {
    wirePayment({ order, paymentDetails }, order);
    document.getElementById('cancelOrder').addEventListener('click', () => cancelOrder(order));
  }
  document.getElementById('refresh').addEventListener('click', () => render());
}

function cancelOrder(order) {
  const run = async () => {
    try {
      const data = await api(`/orders/${order.id}/cancel`, { method: 'POST' });
      replace({ name: 'order', orderId: data.order.id });
      toast('Buyurtma bekor qilindi.');
    } catch (error) {
      fail(error.message);
    }
  };
  if (tg?.showConfirm) tg.showConfirm('Buyurtma bekor qilinsinmi? To‘lagan bo‘lsangiz, chekni yuboring.', (ok) => ok && run());
  else run();
}

/* ---------- boot ---------- */

async function bootstrapCatalog() {
  state.catalog = await api('/catalog');
  restoreCart();
}

async function boot() {
  if (!tg) {
    screen.innerHTML = '<div class="empty">Bu sahifa faqat Telegram ichida ishlaydi. Botni oching va «🛍 Do‘kon» tugmasini bosing.</div>';
    return;
  }
  tg.ready();
  tg.expand();
  try {
    tg.setHeaderColor?.('secondary_bg_color');
  } catch {
    /* older clients */
  }
  tg.BackButton?.onClick(back);
  document.querySelectorAll('.tab-item').forEach((el) =>
    el.addEventListener('click', () => {
      const dest = { shop: 'catalog', orders: 'orders', profile: 'profile' }[el.dataset.tab];
      if (state.stack.length !== 1 || state.stack[0].name !== dest) root({ name: dest });
    }),
  );

  loading();
  try {
    state.config = await api('/config');
    await bootstrapCatalog();
    root({ name: 'catalog' });
  } catch (error) {
    screen.innerHTML = `<div class="empty"><div class="big">⚠️</div>${esc(error.message)}<br /><br />Botni qaytadan oching.</div>`;
  }
}

boot();
