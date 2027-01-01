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
/* ---------- language ---------- */

// The texts are Uzbek; ru.js and en.js hold the translations. Until the server tells the customer's choice, the last
// one used on this device counts, then a Russian Telegram means Russian. The admin panel is always Uzbek.
const DICTIONARIES = { ru: window.RU, en: window.EN };
let language = savedLanguage() ?? (/^ru\b/i.test(tg?.initDataUnsafe?.user?.language_code ?? '') ? 'ru' : 'uz');

function savedLanguage() {
  try {
    return localStorage.getItem('fuzzy_language');
  } catch {
    return null;
  }
}

/** Translates an Uzbek text: a template tagged with t, or t(label). Without a translation it stays Uzbek. */
function t(source, ...values) {
  const text = Array.isArray(source) ? source.reduce((all, part, index) => `${all}{${index - 1}}${part}`) : source;
  return (DICTIONARIES[language]?.get(text) ?? text).replace(/\{(\d)\}/g, (match, index) => String(values[index] ?? match));
}

/** Uses the language for everything outside the views: header, tab bar, <html lang>. */
function useLanguage(next) {
  language = next;
  try {
    localStorage.setItem('fuzzy_language', next);
  } catch {
    /* storage may be unavailable in the webview */
  }
  document.documentElement.lang = next;
  document.querySelectorAll('[data-t]').forEach((el) => (el.textContent = t(el.dataset.t)));
  document.querySelectorAll('[data-lang]').forEach((el) => {
    el.classList.toggle('on', el.dataset.lang === next);
    el.setAttribute('aria-pressed', String(el.dataset.lang === next));
  });
}

/** The customer picks a language. The server remembers it, so the bot writes to them in the same one. */
async function chooseLanguage(next) {
  if (next === language || !state.config) return;
  const before = language;
  useLanguage(next); // at once, the screen follows when the translated data is here
  screen.classList.add('busy');
  try {
    await api('/language', { method: 'POST', json: { language: next } });
    answers.clear(); // these hold labels in the other language
    await bootstrapCatalog();
  } catch (error) {
    useLanguage(before);
    fail(error.message);
  }
  render();
}

const money = (n) => `${Number(n).toLocaleString('ru-RU')} ${t`so‘m`}`;

// Inline SVG icons (Lucide-style, single stroke) so the UI reads as a product, not a chat full of emoji.
const ICON_PATHS = {
  cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
  box: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5"/><path d="M12 3v12"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  chart: '<path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
  edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4Z"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  chevronUp: '<path d="m18 15-6-6-6 6"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  megaphone: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
  key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
  image: '<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8"/><path d="M8 11h8"/><path d="M8 15h5"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  phone: '<rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/>',
  gamepad: '<line x1="6" x2="10" y1="12" y2="12"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="15" x2="15.01" y1="13" y2="13"/><line x1="18" x2="18.01" y1="11" y2="11"/><rect width="20" height="12" x="2" y="6" rx="2"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/>',
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
};
function icon(name, cls = '') {
  const p = ICON_PATHS[name];
  if (!p) return '';
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
}
const isAdmin = () => Boolean(state.config && state.config.user && state.config.user.telegramId === state.config.admin);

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
  if (product?.image) return product.image; // an admin-uploaded photo wins over the bundled one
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
    const error = new Error(t(data.error || 'Xatolik yuz berdi.'));
    error.status = res.status;
    error.changed = data.changed;
    throw error;
  }
  return data;
}

// Fetches a binary response (the experience screenshot) with the signed header an <img> tag cannot send itself.
async function apiBlob(path) {
  const res = await fetch(`/api${path}`, { headers: { 'X-Telegram-Init-Data': tg?.initData ?? '' } });
  if (!res.ok) throw new Error(t`Rasmni yuklab bo‘lmadi.`);
  return res.blob();
}

// A game-styled loader: a glowing gamepad in a spinning fire-colored ring, with an equalizer and animated dots.
function gameLoader(text = t`Yuklanmoqda`) {
  return `
    <div class="loader">
      <div class="loader-badge">
        <div class="loader-ring"></div>
        <div class="loader-core"><img src="brand.jpg?v=1" alt="FUZZY" /></div>
      </div>
      <div class="loader-bars"><span></span><span></span><span></span><span></span><span></span></div>
      <div class="loader-text">${esc(text)}<span class="loader-dots"><i></i><i></i><i></i></span></div>
    </div>`;
}
function loading(text) {
  painted = null;
  screen.classList.remove('still');
  screen.innerHTML = gameLoader(text);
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
function productsById() {
  const byId = new Map();
  for (const game of state.catalog.games) for (const product of game.products) byId.set(product.id, { ...product, gameName: game.name, gameSlug: game.slug });
  return byId;
}
function restoreCart() {
  const byId = productsById();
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

const topView = () => state.stack[state.stack.length - 1];

function go(view) {
  if (topView()) topView().scroll = window.scrollY; // back() returns to the same place
  state.stack.push(view);
  render();
  window.scrollTo(0, 0);
}
function replace(view) {
  state.stack[state.stack.length - 1] = view;
  render();
  window.scrollTo(0, 0);
}
function back() {
  if (state.stack.length > 1) {
    state.stack.pop();
    render();
    window.scrollTo(0, topView().scroll ?? 0);
  }
}
function root(view) {
  state.stack = [view];
  render();
  window.scrollTo(0, 0);
}

const ROOT_TAB = {
  catalog: 'shop', game: 'shop', cart: 'shop', checkout: 'shop', payment: 'shop',
  orders: 'orders', order: 'orders', profile: 'profile',
  adminHome: 'admin', adminOrders: 'admin', adminOrder: 'admin', adminProducts: 'admin', adminGame: 'admin', adminCustomers: 'admin', adminBroadcast: 'admin',
};

function updateTabbar(name) {
  const active = ROOT_TAB[name] || 'shop';
  document.querySelectorAll('.tab-item').forEach((el) => el.classList.toggle('active', el.dataset.tab === active));
}

// Bumped on every render. An async view checks it after loading, so a slow answer never paints over a newer screen.
let renderRun = 0;
function staleCheck() {
  const run = renderRun;
  return () => run !== renderRun;
}

// The view whose content is on the screen now; null while the loader is shown.
let painted = null;
const LOCAL_VIEWS = new Set(['catalog', 'game', 'cart', 'checkout', 'payment']); // painted without a request

/** Paints the current view. With `once`, data that is already here is used as it is, without asking the server again. */
function render(once = false) {
  renderRun += 1;
  const view = topView();
  if (tg?.BackButton) state.stack.length > 1 ? tg.BackButton.show() : tg.BackButton.hide();
  updateTabbar(view.name);
  const views = {
    catalog: viewCatalog, game: viewGame, cart: viewCart, checkout: viewCheckout, payment: viewPayment,
    orders: viewOrders, order: viewOrder, profile: viewProfile,
    adminHome: viewAdminHome, adminOrders: viewAdminOrders, adminOrder: viewAdminOrder,
    adminProducts: viewAdminProducts, adminGame: viewAdminGame, adminCustomers: viewAdminCustomers, adminBroadcast: viewAdminBroadcast,
  };
  screen.classList.remove('busy');
  // The entry animations only play when a screen opens, not when it is painted again after an action.
  screen.classList.toggle('still', painted === view.name);
  if (LOCAL_VIEWS.has(view.name)) painted = view.name;
  return (views[view.name] || viewCatalog)(view, once);
}

/** Repaints without losing what the user is typing. */
function keepInputs(paint) {
  const kept = [];
  for (const el of screen.querySelectorAll('input:not([type=file]), textarea')) {
    const selector = el.dataset.secret ? `[data-secret="${CSS.escape(el.dataset.secret)}"]` : el.id && `#${CSS.escape(el.id)}`;
    if (selector && (el.value || el === document.activeElement)) kept.push({ selector, value: el.value, focused: el === document.activeElement });
  }
  paint();
  for (const { selector, value, focused } of kept) {
    const el = screen.querySelector(selector);
    if (!el) continue;
    el.value = value;
    if (focused) el.focus({ preventScroll: true });
  }
}

const answers = new Map(); // the last answer per API path

/**
 * Shows a view that needs data. What is known already is painted at once and checked in the background; the screen is
 * only painted again if something really changed. The full-screen loader is left for data that was never loaded.
 * Resolves to true once the screen shows fresh data.
 */
async function showData({ view, once, path, paint, failText }) {
  const stale = staleCheck();
  const known = answers.get(path);
  const draw = (data) => {
    screen.classList.remove('busy');
    const again = painted === view.name;
    screen.classList.toggle('still', again);
    painted = view.name;
    if (again) keepInputs(() => paint(data, view));
    else paint(data, view);
  };
  if (known) draw(known);
  else if (painted === view.name) screen.classList.add('busy'); // e.g. another page of the same list
  else loading();
  if (known && once) return true;

  let data;
  try {
    data = await api(path);
  } catch (error) {
    if (stale()) return false;
    screen.classList.remove('busy');
    if (known) {
      toast(error.message);
      return false;
    }
    fail(error.message);
    painted = null;
    if (failText) screen.innerHTML = `<div class="empty">${failText}</div>`;
    else back();
    return false;
  }
  if (stale()) return false; // may be older than an action that happened meanwhile
  answers.set(path, data);
  if (!known || JSON.stringify(known) !== JSON.stringify(data)) draw(data);
  return true;
}

/** The answer of an action already holds the new order: shows it right away instead of loading the screen again. */
function applyOrder(viewName, data) {
  const { id } = data.order;
  const path = `${viewName === 'adminOrder' ? '/admin' : ''}/orders/${id}`;
  answers.set(path, { ...answers.get(path), ...data });
  if (topView().name === viewName && topView().orderId === id) render(true);
}

/** For the refresh buttons: says that it worked, since an unchanged screen does not move. */
async function refreshView() {
  if (await render()) toast(t`✅ Yangilandi`);
}

/* ---------- views ---------- */

function cartBar() {
  const count = cartCount();
  if (count === 0) return '';
  return `<div class="cartbar"><button class="btn gold cart-btn" id="goCart">
      <span class="cart-l">${icon('cart')} ${t`Savat · ${count}`}</span>
      <span class="cart-r">${money(cartTotal())} ${icon('arrow')}</span>
    </button></div>`;
}

function bindCartBar() {
  const goCart = document.getElementById('goCart');
  if (goCart) goCart.addEventListener('click', () => go({ name: 'cart' }));
}

function viewCatalog() {
  const games = state.catalog.games;
  if (games.length === 0) {
    screen.innerHTML = `<div class="empty"><div class="big">${icon('bag', 'big-ic')}</div>${t`Hozircha mahsulotlar yo‘q. Keyinroq urinib ko‘ring.`}</div>`;
    return;
  }
  screen.innerHTML = `<div class="section-title">${t`Kategoriyalar`}</div><div class="grid">${games.map(gameCard).join('')}</div>${cartBar()}`;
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
      <div><div class="gname">${esc(game.name)}</div><div class="gsub">${esc(game.description || t`To‘ldirish xizmati`)}</div></div>
      <div class="gcard-foot">
        <div class="gprice">${t`<span class="from">dan</span>${money(min)}`}</div>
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
    return unit || products[0]?.productTypeLabel || t`Paketlar`;
  }
  return (products[0]?.productTypeLabel || type).replace(/^[^\p{L}\d]+/u, '').trim() || products[0]?.productTypeLabel;
}

function viewGame(view) {
  const game = state.catalog.games.find((g) => g.id === view.gameId);
  if (!game) return root({ name: 'catalog' });
  const sections = sectionsOf(game);
  const logo = logoOf(game);
  const ptIcon = logo ? `<span class="pt-logo"><img src="${esc(logo)}" alt="" /></span>` : `<span class="pt-emoji">${esc(game.emoji)}</span>`;
  // Show every product of the category, grouped by type. No tabs: a tab used to hide products of the other
  // types, which looked like an added product "not showing up" in the shop.
  const body =
    sections.length > 1
      ? sections
          .map(
            (s) => `<div class="shop-sec"><div class="shop-sec-head">${esc(s.label)}</div>${s.products.map((p) => productRow(p, game.slug)).join('')}</div>`,
          )
          .join('')
      : (sections[0]?.products ?? []).map((p) => productRow(p, game.slug)).join('');
  screen.innerHTML = `
    <div class="page-title">${ptIcon}${esc(game.name)}</div>
    ${body}
    ${cartBar()}`;
  screen.querySelectorAll('[data-add]').forEach((el) => el.addEventListener('click', () => changeQty(el.dataset.add, 1)));
  screen.querySelectorAll('[data-sub]').forEach((el) => el.addEventListener('click', () => changeQty(el.dataset.sub, -1)));
  bindCartBar();
}

const viewProfile = (view, once) => showData({ view, once, path: '/profile', paint: paintProfile, failText: t`Profilni yuklab bo‘lmadi.` });

function paintProfile(data) {
  const u = data.user;
  const name = esc(u.firstName || t`Mijoz`);
  const initial = esc((u.firstName || 'F').trim().charAt(0).toUpperCase());
  screen.innerHTML = `
    <div class="profile-head">
      <div class="avatar">${initial}</div>
      <div><div class="profile-name">${name}</div><div class="profile-id">${u.username ? '@' + esc(u.username) + ' · ' : ''}ID ${esc(u.telegramId)}</div></div>
    </div>
    <div class="stats">
      <div class="stat"><div class="n">${data.summary.total}</div><div class="l">${t`Jami`}</div></div>
      <div class="stat"><div class="n">${data.summary.open}</div><div class="l">${t`Jarayonda`}</div></div>
      <div class="stat"><div class="n">${data.summary.completed}</div><div class="l">${t`Bajarilgan`}</div></div>
    </div>
    <button class="btn secondary" id="toOrders">${icon('box')} ${t`Buyurtmalarim`}</button>
    <button class="btn secondary" id="toShop">${icon('bag')} ${t`Xaridni boshlash`}</button>
    <div class="notice info" style="margin-top:14px">${icon('lock')} ${t`Parol va kodlarni faqat bot ichida, so‘ralgan paytda kiriting. Chatda so‘ragan odamga, o‘zini admin desa ham, bermang.`}</div>`;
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
        <div class="product-price">${money(product.price)}</div>
      </div>
      <div class="product-right">
        ${controls}
      </div>
    </div>`;
}

function changeQty(productId, delta) {
  const current = state.cart.get(productId)?.quantity ?? 0;
  setQuantity(productId, current + delta);
  if (tg?.HapticFeedback) tg.HapticFeedback.selectionChanged();
  // Re-render the current view so the stepper, the totals and the cart bar stay in sync.
  if (['game', 'cart'].includes(topView().name)) render();
}

function viewCart() {
  const entries = [...state.cart.values()];
  if (entries.length === 0) {
    screen.innerHTML = `<div class="empty"><div class="big">${icon('cart', 'big-ic')}</div>${t`Savat bo‘sh.<br />Mahsulot tanlab, qaytib keling.`}</div><button class="btn secondary" id="toCatalog">${icon('bag')} ${t`Katalogga o‘tish`}</button>`;
    document.getElementById('toCatalog').addEventListener('click', () => root({ name: 'catalog' }));
    return;
  }
  const rows = entries
    .map(
      ({ product, quantity }) => {
        const img = productImg(product.gameSlug, product);
        const thumb = img
          ? `<div class="pthumb"><img src="${esc(img)}" alt="" loading="lazy" /></div>`
          : `<div class="pthumb pthumb-empty">${icon('cart')}</div>`;
        return `
      <div class="citem">
        ${thumb}
        <div class="citem-info">
          <div class="citem-name">${esc(product.name)}</div>
          <div class="citem-meta">${esc(product.gameName)} · ${esc(product.amount)}</div>
          <div class="citem-line">${money(product.price)} × ${quantity} = <b>${money(product.price * quantity)}</b></div>
        </div>
        <div class="citem-side">
          <button class="citem-del" data-del="${product.id}" title="${t`O‘chirish`}">${icon('trash')}</button>
          <div class="qty"><button data-sub="${product.id}">−</button><span class="qty-val">${quantity}</span><button class="add" data-add="${product.id}">+</button></div>
        </div>
      </div>`;
      },
    )
    .join('');
  screen.innerHTML = `
    <div class="page-title">${icon('cart')} ${t`Savat`}</div>
    <div class="cart-list">${rows}</div>
    <div class="cart-summary">
      <div class="cs-row"><span>${t`Mahsulotlar`}</span><span>${t`${cartCount()} ta`}</span></div>
      <div class="cs-row cs-total"><span>${t`Jami`}</span><span>${money(cartTotal())}</span></div>
    </div>
    <button class="btn gold" id="checkout">${icon('check')} ${t`Buyurtma berish`} · ${money(cartTotal())}</button>
    <button class="btn ghost" id="addMore">${icon('plus')} ${t`Yana mahsulot qo‘shish`}</button>`;
  screen.querySelectorAll('[data-add]').forEach((el) => el.addEventListener('click', () => changeQty(el.dataset.add, 1)));
  screen.querySelectorAll('[data-sub]').forEach((el) => el.addEventListener('click', () => changeQty(el.dataset.sub, -1)));
  screen.querySelectorAll('[data-del]').forEach((el) => el.addEventListener('click', () => { setQuantity(el.dataset.del, 0); render(); }));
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
      const chip = meta.offerOwnUsername && username ? `<span class="chip" data-fill="${key}" data-value="@${esc(username)}">${t`@${esc(username)} — o‘zim`}</span>` : '';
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
    <div class="section-title">${t`Ma’lumotlar`}</div>
    <div class="notice info">${icon('lock')} ${t`Parol yoki maxfiy kodni bu yerga yozmang — ular kerak bo‘lsa bot ichida, shifrlangan holda so‘raladi.`}</div>
    ${fields || `<div class="card">${t`Qo‘shimcha ma’lumot talab qilinmaydi.`}</div>`}
    <div class="card"><div class="total"><span class="k">${t`To‘lanadi`}</span><span class="v">${money(cartTotal())}</span></div></div>
    <button class="btn" id="place">${icon('cart')} ${t`Buyurtmani tasdiqlash`}</button>`;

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
    if (!String(view.answers[key] ?? '').trim()) return fail(t`«${state.catalog.fields[key]?.label ?? key}» to‘ldirilmagan.`);
  }
  view.idempotencyKey = view.idempotencyKey ?? (crypto.randomUUID?.() ?? `${Date.now()}${Math.random()}`).replace(/[^a-f\d]/gi, '').slice(0, 32).padEnd(32, '0');
  const items = [...state.cart.values()].map(({ product, quantity }) => ({ productId: product.id, quantity, price: product.price }));
  const btn = document.getElementById('place');
  if (btn) btn.disabled = true;
  try {
    const data = await api('/orders', { method: 'POST', json: { items, answers: view.answers, idempotencyKey: view.idempotencyKey } });
    localStorage.removeItem(cartKey());
    state.cart.clear();
    // The order screen shows the next step itself: a login password, the payment, or the finished order.
    answers.set(`/orders/${data.order.id}`, { order: data.order, paymentDetails: data.paymentDetails });
    root({ name: 'order', orderId: data.order.id });
    toast(t`✅ Buyurtma qabul qilindi!`);
  } catch (error) {
    if (btn) btn.disabled = false;
    if (error.changed) {
      fail(t`Narx yoki mahsulot o‘zgardi. Katalog yangilanadi.`);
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
      <div class="row"><span class="k">${t`Buyurtma`}</span><span class="v">${esc(order.orderNumber)}</span></div>
      <div class="total"><span class="k">${t`To‘lov summasi`}</span><span class="v">${money(order.total)}</span></div>
    </div>
    <div class="section-title">${t`To‘lov ma’lumotlari`}</div>
    ${details ? `<div class="pay-details" id="payDetails">${esc(details)}</div><button class="btn ghost" id="copyDetails">${icon('copy')} ${t`Nusxa olish`}</button>` : `<div class="card">${t`To‘lov ma’lumotlari hozircha yo‘q. Admin bilan bog‘laning.`}</div>`}
    <div class="notice warn">${t`1. Aynan <b>${money(order.total)}</b> o‘tkazing.<br />2. Chek rasmini (skrinshot) yoki PDF’ni pastdan yuklang.`}<br />${icon('lock')} ${t`Karta PIN, CVV yoki SMS-kodni hech kimga bermang.`}</div>
    <input type="file" id="receiptFile" class="file-input" accept="image/jpeg,image/png,image/webp,application/pdf" />
    <button class="btn" id="uploadReceipt">${icon('upload')} ${t`To‘lov chekini yuklash`}</button>`;
}

function viewPayment(view) {
  const order = view.order;
  screen.innerHTML = `
    <div class="section-title">${t`To‘lov`}</div>
    <div class="notice info">${icon('check')} ${t`Buyurtma yaratildi. To‘lovni amalga oshirib, chekni yuklang.`}</div>
    ${paymentBlock(order, view.paymentDetails)}
    <button class="btn secondary" id="later">${icon('box')} ${t`Keyinroq — Buyurtmalarimga o‘tish`}</button>`;
  wirePayment(view, order);
  document.getElementById('later').addEventListener('click', () => root({ name: 'orders' }));
}

function wirePayment(view, order) {
  const copy = document.getElementById('copyDetails');
  if (copy) copy.addEventListener('click', () => {
    const text = document.getElementById('payDetails').textContent;
    navigator.clipboard?.writeText(text).then(() => toast(t`📋 Nusxa olindi`), () => toast(text));
  });
  const file = document.getElementById('receiptFile');
  const upload = document.getElementById('uploadReceipt');
  upload.addEventListener('click', () => file.click());
  file.addEventListener('change', () => uploadReceipt(order.id, file.files[0], upload));
}

async function uploadReceipt(orderId, fileObj, btn) {
  if (!fileObj) return;
  if (fileObj.size === 0 || fileObj.size > 10 * 1024 * 1024) return fail(t`Fayl hajmi 10 MB dan oshmasligi kerak.`);
  btn.disabled = true;
  btn.innerHTML = `${icon('clock')} ${t`Yuklanmoqda...`}`;
  try {
    const buffer = await fileObj.arrayBuffer();
    const type = /pdf$/i.test(fileObj.type) ? 'application/pdf' : fileObj.type || 'image/jpeg';
    const data = await api(`/orders/${orderId}/receipt`, { method: 'POST', raw: buffer, rawType: type });
    applyOrder('order', { order: data.order, paymentDetails: null });
    window.scrollTo(0, 0);
    toast(t`✅ Chek qabul qilindi!`);
  } catch (error) {
    fail(error.message);
    btn.disabled = false;
    btn.innerHTML = `${icon('upload')} ${t`To‘lov chekini yuklash`}`;
  }
}

const viewOrders = (view, once) => showData({ view, once, path: `/orders?page=${view.page || 1}`, paint: paintOrders, failText: t`Yuklab bo‘lmadi.` });

function paintOrders({ orders, page, pages }) {
  if (orders.length === 0) {
    screen.innerHTML = `<div class="empty"><div class="big">${icon('box', 'big-ic')}</div>${t`Hali buyurtmangiz yo‘q.`}</div><button class="btn secondary" id="toCatalog">${icon('bag')} ${t`Xaridni boshlash`}</button>`;
    document.getElementById('toCatalog').addEventListener('click', () => root({ name: 'catalog' }));
    return;
  }
  screen.innerHTML =
    `<div class="section-title">${t`Buyurtmalarim`}</div>` +
    orders
      .map(
        (o) => `
        <div class="order-item" data-order="${o.id}">
          <div><div class="on">${esc(o.orderNumber)} · ${esc(o.title)}</div><div class="ot">${money(o.total)}</div></div>
          <span class="badge" style="background:${statusColor(o.status)}1f;color:${statusColor(o.status)}">${esc(o.statusLabel)}</span>
        </div>`,
      )
      .join('') +
    (pages > 1
      ? `<div class="pager">
        <button class="btn ghost" id="prevPage" ${page <= 1 ? 'disabled' : ''}>${t`← Oldingi`}</button>
        <span class="pager-info">${page}/${pages}</span>
        <button class="btn ghost" id="nextPage" ${page >= pages ? 'disabled' : ''}>${t`Keyingi →`}</button>
      </div>`
      : '');
  screen.querySelectorAll('[data-order]').forEach((el) => el.addEventListener('click', () => go({ name: 'order', orderId: el.dataset.order })));
  document.getElementById('prevPage')?.addEventListener('click', () => replace({ name: 'orders', page: page - 1 }));
  document.getElementById('nextPage')?.addEventListener('click', () => replace({ name: 'orders', page: page + 1 }));
}

function statusColor(status) {
  return { pending: '#f39c12', confirmed: '#3498db', processing: '#9b59b6', completed: '#2ecc71', cancelled: '#e74c3c' }[status] || '#8a90a2';
}

const viewOrder = (view, once) => showData({ view, once, path: `/orders/${view.orderId}`, paint: (data) => paintOrder(data, once) });

function paintOrder({ order, paymentDetails }, once) {
  const items = order.items
    .map((it) => `<div class="row"><span class="k">${esc(it.productName)} ×${it.quantity}</span><span class="v">${money(it.price * it.quantity)}</span></div>`)
    .join('');
  const info = order.customerInfo.map((c) => `<div class="row"><span class="k">${esc(c.label)}</span><span class="v">${esc(c.value)}</span></div>`).join('');

  const step = order.loginStep;
  // An automatically-asked password (Roblox) comes before the payment, exactly like the bot.
  const holdPayment = Boolean(step && step.type === 'secret' && step.automatic);
  let actions = '';
  if (step) actions += loginStepBlock(step);
  if (order.isUnpaid && !holdPayment) {
    actions += paymentBlock(order, paymentDetails) + `<button class="btn danger" id="cancelOrder">${icon('x')} ${t`Buyurtmani bekor qilish`}</button>`;
  }

  screen.innerHTML = `
    <div class="section-title">${esc(order.orderNumber)}</div>
    <div class="card">
      <div class="row"><span class="k">${t`Holat`}</span><span class="v"><span class="badge" style="background:${statusColor(order.status)}1f;color:${statusColor(order.status)}">${esc(order.statusLabel)}</span></span></div>
      <div class="row"><span class="k">${t`To‘lov`}</span><span class="v">${esc(order.paymentStatusLabel)}</span></div>
      ${items}
      ${info}
      <div class="total"><span class="k">${t`Jami`}</span><span class="v">${money(order.total)}</span></div>
    </div>
    ${actions}
    <button class="btn ghost" id="refresh">${icon('refresh')} ${t`Holatni yangilash`}</button>`;

  if (step) wireLoginStep(order, step, once);
  if (order.isUnpaid && !holdPayment) {
    wirePayment({ order, paymentDetails }, order);
    document.getElementById('cancelOrder').addEventListener('click', () => cancelOrder(order));
  }
  document.getElementById('refresh').addEventListener('click', refreshView);
}

/* ---------- login steps (password, codes, approval, Roblox experiences) ---------- */

/** Renders the current login step. Prompts come from the server (our own trusted text), so they keep their formatting. */
function loginStepBlock(step) {
  if (step.type === 'secret') {
    const intro = `<div class="notice warn">${icon('lock')} ${t`Yetkazish uchun oxirgi qadam. Ma’lumot shifrlab saqlanadi, faqat admin ko‘radi va buyurtma tugashi bilan o‘chiriladi.`}</div>`;
    const blocks = step.secrets
      .map((s) => {
        const isPass = /password/.test(s.key);
        const input = `<input class="secret-input" data-secret="${esc(s.key)}" type="${isPass ? 'password' : 'text'}" ${isPass ? '' : 'inputmode="numeric"'} autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${isPass ? '••••••' : '123456'}" />`;
        const missing =
          s.recognizable || s.optional
            ? `<button class="btn secondary" data-secret-missing="${esc(s.key)}">${esc(s.missingLabel || t`❓ Kod kelmadi / menda yo‘q`)}</button>`
            : '';
        return `
          <div class="card secret-card">
            <div class="field">
              <label>${esc(s.label)}</label>
              <p class="hint">${s.prompt}</p>
              ${input}
            </div>
            <button class="btn gold" data-secret-save="${esc(s.key)}">${icon('send')} ${t`Yuborish`}</button>
            ${missing}
          </div>`;
      })
      .join('');
    return intro + blocks;
  }
  if (step.type === 'approval') {
    return `
      <div class="notice warn">${icon('shield')} ${t`Admin hozir Roblox akkauntingizga kiryapti. Telefoningizda <b>«Are you trying to log in?»</b> oynasi chiqsa, <b>Approve</b> bosing va bu yerda tasdiqlang.`}</div>
      <button class="btn gold" id="approveYes">${icon('check')} ${t`«Approve»ni bosdim`}</button>
      <button class="btn secondary" id="approveNo">${icon('x')} ${t`Bunday oyna chiqmadi`}</button>`;
  }
  // experience
  const selected = step.selected ?? [];
  const cells = [1, 2, 3, 4, 5, 6]
    .map((n) => `<button class="xp-cell ${selected.includes(n) ? 'on' : ''}" data-xp="${n}">${selected.includes(n) ? icon('check') + ' ' : ''}${n}</button>`)
    .join('');
  const confirm =
    selected.length === 3
      ? `<button class="btn gold" id="xpConfirm">${icon('check')} ${t`Tasdiqlash`}</button>`
      : `<div class="notice info">${t`3 ta o‘yinni tanlang (${selected.length}/3).`}</div>`;
  return `
    <div class="notice info">${t`Rasmdagi o‘yinlardan oxirgi 7 kunda <b>o‘zingiz o‘ynagan 3 tasini</b> tanlang.`}</div>
    <div class="xp-photo" id="xpPhoto"><div class="spinner"></div></div>
    <div class="xp-grid">${cells}</div>
    ${confirm}`;
}

function wireLoginStep(order, step, once) {
  if (step.type === 'secret') {
    screen.querySelectorAll('[data-secret-save]').forEach((btn) => {
      const key = btn.dataset.secretSave;
      const input = screen.querySelector(`[data-secret="${CSS.escape(key)}"]`);
      const submit = () => submitSecret(order.id, key, input.value, btn);
      btn.addEventListener('click', submit);
      input.addEventListener('keydown', (e) => e.key === 'Enter' && submit());
    });
    screen.querySelectorAll('[data-secret-missing]').forEach((btn) =>
      btn.addEventListener('click', () => reportMissingSecret(order.id, btn.dataset.secretMissing)),
    );
    return;
  }
  if (step.type === 'approval') {
    document.getElementById('approveYes').addEventListener('click', () => answerApproval(order.id, 'approved'));
    document.getElementById('approveNo').addEventListener('click', () => answerApproval(order.id, 'missing'));
    return;
  }
  // experience
  loadExperiencePhoto(order.id, once);
  screen.querySelectorAll('[data-xp]').forEach((btn) => btn.addEventListener('click', () => toggleExperience(order.id, Number(btn.dataset.xp))));
  const confirm = document.getElementById('xpConfirm');
  if (confirm) confirm.addEventListener('click', () => confirmExperience(order.id));
}

async function submitSecret(orderId, key, value, btn) {
  if (!String(value ?? '').trim()) return fail(t`Ma’lumotni kiriting.`);
  if (btn) btn.disabled = true;
  try {
    const data = await api(`/orders/${orderId}/secret`, { method: 'POST', json: { key, value } });
    toast(t`✅ Qabul qilindi va shifrlandi.`);
    applyOrder('order', data);
  } catch (error) {
    if (btn) btn.disabled = false;
    fail(error.message);
  }
}

async function reportMissingSecret(orderId, key) {
  try {
    const data = await api(`/orders/${orderId}/secret-missing`, { method: 'POST', json: { key } });
    toast(t`📨 Adminga xabar berdik.`);
    applyOrder('order', data);
  } catch (error) {
    fail(error.message);
  }
}

async function answerApproval(orderId, answer) {
  try {
    const data = await api(`/orders/${orderId}/approval`, { method: 'POST', json: { answer } });
    toast(answer === 'approved' ? t`✅ Rahmat! Adminga xabar berdik.` : t`📨 Adminga xabar berdik.`);
    applyOrder('order', data);
  } catch (error) {
    fail(error.message);
  }
}

async function toggleExperience(orderId, n) {
  try {
    const data = await api(`/orders/${orderId}/experience/toggle`, { method: 'POST', json: { n } });
    applyOrder('order', data);
  } catch (error) {
    fail(error.message);
  }
}

async function confirmExperience(orderId) {
  try {
    const data = await api(`/orders/${orderId}/experience/confirm`, { method: 'POST' });
    toast(t`✅ Tanlovingiz yuborildi!`);
    applyOrder('order', data);
  } catch (error) {
    fail(error.message);
  }
}

let xpPhoto = null; // { orderId, url } of the screenshot on the screen

/** Picking a game repaints the order (`once`) and keeps the picture; otherwise it is loaded, the admin may have sent another. */
async function loadExperiencePhoto(orderId, once) {
  const el = document.getElementById('xpPhoto');
  if (!el) return;
  const show = () => (el.innerHTML = `<img src="${xpPhoto.url}" alt="" />`);
  if (xpPhoto?.orderId === orderId) {
    show();
    if (once) return;
  }
  try {
    const blob = await apiBlob(`/orders/${orderId}/experience-photo`);
    if (xpPhoto) URL.revokeObjectURL(xpPhoto.url);
    xpPhoto = { orderId, url: URL.createObjectURL(blob) };
    show();
  } catch {
    el.innerHTML = `<div class="notice warn">${t`Rasmni yuklab bo‘lmadi. «Holatni yangilash»ni bosing.`}</div>`;
  }
}

function cancelOrder(order) {
  const run = async () => {
    try {
      const data = await api(`/orders/${order.id}/cancel`, { method: 'POST' });
      applyOrder('order', data);
      toast(t`Buyurtma bekor qilindi.`);
    } catch (error) {
      fail(error.message);
    }
  };
  if (tg?.showConfirm) tg.showConfirm(t`Buyurtma bekor qilinsinmi? To‘lagan bo‘lsangiz, chekni yuboring.`, (ok) => ok && run());
  else run();
}

/* ---------- admin panel (admin ID only) ---------- */

const ADMIN_STATUS_FILTERS = [
  { key: 'all', label: 'Barchasi' },
  { key: 'pending', label: 'Kutilmoqda' },
  { key: 'confirmed', label: 'Tasdiqlangan' },
  { key: 'processing', label: 'Bajarilmoqda' },
  { key: 'completed', label: 'Bajarilgan' },
  { key: 'cancelled', label: 'Bekor' },
];

function adminError(error, fallback) {
  fail(error.message || fallback || 'Xatolik yuz berdi.');
}

function statCard(iconName, value, label) {
  return `<div class="astat"><div class="astat-ic">${icon(iconName)}</div><div><div class="astat-n">${esc(value)}</div><div class="astat-l">${esc(label)}</div></div></div>`;
}

const viewAdminHome = (view, once) => showData({ view, once, path: '/admin/stats', paint: paintAdminHome, failText: 'Statistikani yuklab bo‘lmadi.' });

function paintAdminHome(data) {
  const s = data.stats;
  screen.innerHTML = `
    <div class="page-title">${icon('shield')} Admin panel</div>
    <div class="astat-grid">
      ${statCard('box', s.today, 'Bugun')}
      ${statCard('chart', s.total, 'Jami buyurtma')}
      ${statCard('users', s.customers, 'Mijozlar')}
      ${statCard('wallet', money(s.completedPaidValue), 'Daromad')}
    </div>
    <div class="card">
      <div class="row"><span class="k">${icon('clock')} Kutilmoqda</span><span class="v">${s.pending}</span></div>
      <div class="row"><span class="k">${icon('check')} Tasdiqlangan</span><span class="v">${s.confirmed}</span></div>
      <div class="row"><span class="k">${icon('refresh')} Bajarilmoqda</span><span class="v">${s.processing}</span></div>
      <div class="row"><span class="k">${icon('box')} Bajarilgan</span><span class="v">${s.completed}</span></div>
      <div class="row"><span class="k">${icon('x')} Bekor qilingan</span><span class="v">${s.cancelled}</span></div>
    </div>
    <button class="btn" id="aOrders">${icon('cart')} Buyurtmalar</button>
    <button class="btn secondary" id="aProducts">${icon('box')} Mahsulot va kategoriya</button>
    <button class="btn secondary" id="aCustomers">${icon('users')} Mijozlar</button>
    <button class="btn secondary" id="aBroadcast">${icon('megaphone')} Xabar tarqatish</button>
    ${s.total > 0 ? `<button class="btn danger" id="aClear">${icon('trash')} Buyurtmalarni tozalash</button>` : ''}
    <button class="btn ghost" id="aRefresh">${icon('refresh')} Yangilash</button>`;
  document.getElementById('aClear')?.addEventListener('click', adminClearOrders);
  document.getElementById('aOrders').addEventListener('click', () => go({ name: 'adminOrders', status: 'all', page: 1 }));
  document.getElementById('aProducts').addEventListener('click', () => go({ name: 'adminProducts' }));
  document.getElementById('aCustomers').addEventListener('click', () => go({ name: 'adminCustomers', page: 1, banned: false }));
  document.getElementById('aBroadcast').addEventListener('click', () => go({ name: 'adminBroadcast' }));
  document.getElementById('aRefresh').addEventListener('click', refreshView);
}

const viewAdminOrders = (view, once) =>
  showData({ view, once, path: `/admin/orders?status=${encodeURIComponent(view.status || 'all')}&page=${view.page || 1}`, paint: paintAdminOrders, failText: 'Yuklab bo‘lmadi.' });

function paintAdminOrders(data, view) {
  const status = view.status || 'all';
  const page = view.page || 1;
  const counts = data.counts || {};
  const chips = ADMIN_STATUS_FILTERS.map((f) => {
    const n = f.key === 'all' ? Object.values(counts).reduce((a, b) => a + b, 0) : counts[f.key] ?? 0;
    return `<button class="chip-tab ${f.key === status ? 'active' : ''}" data-status="${f.key}">${esc(f.label)} (${n})</button>`;
  }).join('');
  const rows = data.orders.length
    ? data.orders
        .map(
          (o) => `
          <div class="order-item" data-order="${o.id}">
            <div><div class="on">${esc(o.orderNumber)} · ${esc(o.title)}</div><div class="ot">${money(o.total)}${o.pendingLoginStep ? ` · ${icon('key')} ${esc(o.pendingLoginStep)}` : ''}</div></div>
            <span class="badge" style="background:${statusColor(o.status)}1f;color:${statusColor(o.status)}">${esc(o.statusLabel)}</span>
          </div>`,
        )
        .join('')
    : '<div class="empty">Bu bo‘limda buyurtma yo‘q.</div>';
  const pager =
    data.pages > 1
      ? `<div class="pager">
          <button class="btn ghost" id="prevPage" ${page <= 1 ? 'disabled' : ''}>← Oldingi</button>
          <span class="pager-info">${page}/${data.pages}</span>
          <button class="btn ghost" id="nextPage" ${page >= data.pages ? 'disabled' : ''}>Keyingi →</button>
        </div>`
      : '';
  screen.innerHTML = `
    <div class="page-title">${icon('cart')} Buyurtmalar</div>
    <div class="chip-tabs">${chips}</div>
    ${rows}
    ${pager}`;
  screen.querySelectorAll('[data-status]').forEach((el) => el.addEventListener('click', () => replace({ name: 'adminOrders', status: el.dataset.status, page: 1 })));
  screen.querySelectorAll('[data-order]').forEach((el) => el.addEventListener('click', () => go({ name: 'adminOrder', orderId: el.dataset.order })));
  const prev = document.getElementById('prevPage');
  const next = document.getElementById('nextPage');
  if (prev) prev.addEventListener('click', () => replace({ name: 'adminOrders', status, page: page - 1 }));
  if (next) next.addEventListener('click', () => replace({ name: 'adminOrders', status, page: page + 1 }));
}

const viewAdminOrder = (view, once) => showData({ view, once, path: `/admin/orders/${view.orderId}`, paint: paintAdminOrder });

function paintAdminOrder({ order }) {
  const a = order.actions;
  const items = order.items.map((it) => `<div class="row"><span class="k">${esc(it.productName)} ×${it.quantity}</span><span class="v">${money(it.price * it.quantity)}</span></div>`).join('');
  const info = order.customerInfo.map((c) => `<div class="row"><span class="k">${esc(c.label)}</span><span class="v">${esc(c.value)}</span></div>`).join('');
  const cust = order.customer;
  const custRow = cust
    ? `<div class="row"><span class="k">${icon('user')} Mijoz</span><span class="v">${cust.username ? '@' + esc(cust.username) : esc(cust.firstName || cust.telegramId)}${cust.banned ? ' · ' + icon('ban') : ''}</span></div>`
    : '';

  // Status transitions.
  let btns = a.transitions
    .map((t) => `<button class="btn ${t.status === 'cancelled' ? 'danger' : t.status === 'completed' ? 'gold' : ''}" data-status="${t.status}" data-final="${t.final ? 1 : 0}">${icon(t.status === 'cancelled' ? 'x' : 'check')} ${esc(t.label)}</button>`)
    .join('');
  if (a.canConfirmManual) btns += `<button class="btn secondary" id="confirmManual">${icon('check')} Buyurtma bilan ishlash</button>`;
  if (a.inReview) btns += `<button class="btn secondary" id="rejectPayment">${icon('alert')} Pul tushmagan</button>`;
  if (a.hasReceipt) btns += `<button class="btn secondary" id="viewReceipt">${icon('receipt')} Chekni ko‘rish</button>`;

  // Non-Roblox secrets (direct on the order).
  let secretBtns = '';
  for (const sct of a.secrets) {
    if (sct.has) {
      secretBtns += `<div class="arow"><button class="btn gold" data-reveal="${esc(sct.key)}">${icon('eye')} ${esc(sct.label)}ni ko‘rish</button><button class="btn secondary sm" data-ask="${esc(sct.key)}">${icon('refresh')}</button></div>`;
    } else {
      secretBtns += `<button class="btn secondary" data-ask="${esc(sct.key)}">${icon('key')} ${esc(sct.label)} so‘rash${sct.requested ? ' (so‘raldi)' : ''}</button>`;
    }
  }

  // Roblox login menu.
  let roblox = '';
  if (a.canAskApproval) {
    const codeBtns = a.robloxCodes
      .map((c) =>
        c.has
          ? `<div class="arow"><button class="btn gold" data-reveal="${esc(c.key)}">${icon('eye')} ${esc(c.label)}</button><button class="btn secondary sm" data-ask="${esc(c.key)}">${icon('refresh')}</button></div>`
          : `<button class="btn secondary" data-ask="${esc(c.key)}">${esc(c.choice)}${c.requested ? ' (so‘raldi)' : ''}</button>`,
      )
      .join('');
    roblox = `
      <div class="section-title">${icon('shield')} Roblox kirish</div>
      <div class="notice info">Kirish ekranida ko‘rganingizni tanlang — mijozga mos ko‘rsatma boradi.</div>
      <button class="btn" id="askApproval">${icon('phone')} ${a.approval.requested ? '«Approve»ni qayta so‘rash' : 'Telefonda «Approve» so‘rash'}</button>
      ${codeBtns}
      <button class="btn secondary" id="askExperiences">${icon('gamepad')} 6 o‘yindan 3 tasi (Experiences)</button>
      <input type="file" id="xpFile" class="file-input" accept="image/jpeg,image/png,image/webp" />`;
  }

  // Telegram login (account delivery), if that method is in use.
  let telegramBtn = '';
  if (a.canAskTelegram) {
    telegramBtn = `<button class="btn" id="askTelegram">${icon('key')} ${a.telegramRequested ? 'Kod/parolni qayta so‘rash' : 'Kirdim — kod va parol so‘rash'}</button>`;
  }

  const banBtn = cust
    ? `<button class="btn ${cust.banned ? 'secondary' : 'danger'}" id="banCustomer">${icon('ban')} ${cust.banned ? 'Blokdan chiqarish' : 'Mijozni bloklash'}</button>`
    : '';

  screen.innerHTML = `
    <div class="section-title">${esc(order.orderNumber)}</div>
    <div class="card">
      <div class="row"><span class="k">Holat</span><span class="v"><span class="badge" style="background:${statusColor(order.status)}1f;color:${statusColor(order.status)}">${esc(order.statusLabel)}</span></span></div>
      <div class="row"><span class="k">To‘lov</span><span class="v">${esc(order.paymentStatusLabel)}</span></div>
      ${custRow}
      ${items}
      ${info}
      <div class="total"><span class="k">Jami</span><span class="v">${money(order.total)}</span></div>
    </div>
    <div id="revealBox"></div>
    ${btns}
    ${secretBtns}
    ${telegramBtn}
    ${roblox}
    ${banBtn}
    <button class="btn ghost" id="refresh">${icon('refresh')} Yangilash</button>`;

  screen.querySelectorAll('[data-status]').forEach((el) =>
    el.addEventListener('click', () => adminSetStatus(order, el.dataset.status, el.dataset.final === '1')),
  );
  const confirmManual = document.getElementById('confirmManual');
  if (confirmManual) confirmManual.addEventListener('click', () => adminConfirmManual(order));
  const rejectPayment = document.getElementById('rejectPayment');
  if (rejectPayment) rejectPayment.addEventListener('click', () => adminRejectPayment(order));
  const viewReceipt = document.getElementById('viewReceipt');
  if (viewReceipt) viewReceipt.addEventListener('click', () => adminViewReceipt(order.id));
  screen.querySelectorAll('[data-ask]').forEach((el) => el.addEventListener('click', () => adminRequestSecret(order.id, el.dataset.ask)));
  screen.querySelectorAll('[data-reveal]').forEach((el) => el.addEventListener('click', () => adminRevealSecret(order.id, el.dataset.reveal)));
  const askApproval = document.getElementById('askApproval');
  if (askApproval) askApproval.addEventListener('click', () => adminRequestApproval(order.id));
  const askTelegram = document.getElementById('askTelegram');
  if (askTelegram) askTelegram.addEventListener('click', () => adminRequestTelegram(order.id));
  const askExperiences = document.getElementById('askExperiences');
  const xpFile = document.getElementById('xpFile');
  if (askExperiences && xpFile) {
    askExperiences.addEventListener('click', () => xpFile.click());
    xpFile.addEventListener('change', () => adminRequestExperiences(order.id, xpFile.files[0], askExperiences));
  }
  if (banBtn) document.getElementById('banCustomer').addEventListener('click', () => adminBanCustomer(cust, render));
  document.getElementById('refresh').addEventListener('click', refreshView);
}

/** Deletes all orders. Shows first what will be lost, and only works after the admin typed the word. */
async function adminClearOrders() {
  let info;
  try {
    info = await api('/admin/orders/clear');
  } catch (error) {
    return adminError(error);
  }
  const overlay = document.createElement('div');
  overlay.className = 'form-overlay';
  overlay.innerHTML = `
    <div class="form-card">
      <div class="form-title">Buyurtmalarni tozalash</div>
      <div class="clear-text"><b>${info.total} ta buyurtma</b> butunlay o‘chadi: mijoz ma’lumotlari, cheklar, daromad statistikasi va fikrlar ham. Qaytarib bo‘lmaydi.</div>
      ${
        info.open > 0
          ? `<div class="notice warn">${icon('alert')} <b>${info.open} ta buyurtma hali yakunlanmagan</b>${info.paid > 0 ? `, shundan ${info.paid} tasida mijoz pul to‘lagan yoki chek yuborgan` : ''}. Ular ham o‘chadi.</div>`
          : ''
      }
      <div class="clear-text">Mahsulotlar, kategoriyalar va mijozlar ro‘yxati qoladi.</div>
      <label class="fl">Tasdiqlash uchun ${esc(info.word)} deb yozing
        <input id="clearWord" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" />
      </label>
      <div class="form-actions">
        <button class="btn secondary" data-cancel>${icon('x')} Bekor</button>
        <button class="btn danger" data-clear disabled>${icon('trash')} O‘chirish</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  const input = overlay.querySelector('#clearWord');
  const button = overlay.querySelector('[data-clear]');
  const word = () => input.value.trim().toUpperCase();
  input.addEventListener('input', () => (button.disabled = word() !== info.word));
  overlay.querySelector('[data-cancel]').onclick = () => overlay.remove();
  button.onclick = async () => {
    button.disabled = true;
    try {
      const { deleted } = await api('/admin/orders/clear', { method: 'POST', json: { word: word(), total: info.total } });
      answers.clear(); // no list or order from before may be shown again
      toast(`🗑 ${deleted} ta buyurtma o‘chirildi.`);
      render();
    } catch (error) {
      adminError(error);
    }
    overlay.remove(); // after an error too: the numbers on it may be old
  };
}

async function adminSetStatus(order, status, final) {
  const run = async () => {
    try {
      const data = await api(`/admin/orders/${order.id}/status`, { method: 'POST', json: { status } });
      toast(data.reached ? '✅ Holat o‘zgardi, mijozga xabar berildi.' : '⚠️ Holat saqlandi, mijozga yetib bormadi.');
      applyOrder('adminOrder', { order: data.order });
    } catch (error) {
      adminError(error);
    }
  };
  if (final) {
    const msg = `Buyurtma «${status === 'completed' ? 'Bajarilgan' : 'Bekor qilingan'}» bo‘ladi. Buni ortga qaytarib bo‘lmaydi. Davom etilsinmi?`;
    if (tg?.showConfirm) tg.showConfirm(msg, (ok) => ok && run());
    else run();
  } else {
    run();
  }
}

async function adminConfirmManual(order) {
  const run = async () => {
    try {
      const data = await api(`/admin/orders/${order.id}/confirm-manual`, { method: 'POST' });
      toast('✅ Tasdiqlandi. Endi kod/parol so‘rash mumkin.');
      applyOrder('adminOrder', { order: data.order });
    } catch (error) {
      adminError(error);
    }
  };
  const msg = 'Mijoz chek yubormagan bo‘lishi mumkin. Pul tushganiga ishonchingiz komilmi? Buyurtma «Tasdiqlangan» bo‘ladi.';
  if (tg?.showConfirm) tg.showConfirm(msg, (ok) => ok && run());
  else run();
}

async function adminRejectPayment(order) {
  try {
    const data = await api(`/admin/orders/${order.id}/reject-payment`, { method: 'POST' });
    toast(data.reached ? '📨 Mijozga xabar berildi.' : 'Holat saqlandi.');
    applyOrder('adminOrder', { order: data.order });
  } catch (error) {
    adminError(error);
  }
}

async function adminRequestSecret(orderId, key) {
  try {
    const data = await api(`/admin/orders/${orderId}/request-secret`, { method: 'POST', json: { key } });
    toast('📩 Mijozdan so‘raldi. Kelganda ko‘rinadi.');
    applyOrder('adminOrder', { order: data.order });
  } catch (error) {
    adminError(error);
  }
}

async function adminRequestTelegram(orderId) {
  try {
    const data = await api(`/admin/orders/${orderId}/request-telegram`, { method: 'POST' });
    toast('📩 Kod va parol so‘raldi.');
    applyOrder('adminOrder', { order: data.order });
  } catch (error) {
    adminError(error);
  }
}

async function adminRequestApproval(orderId) {
  try {
    const data = await api(`/admin/orders/${orderId}/request-approval`, { method: 'POST' });
    toast('📲 Mijozga yuborildi.');
    applyOrder('adminOrder', { order: data.order });
  } catch (error) {
    adminError(error);
  }
}

async function adminRequestExperiences(orderId, fileObj, btn) {
  if (!fileObj) return;
  if (fileObj.size === 0 || fileObj.size > 10 * 1024 * 1024) return fail('Rasm hajmi 10 MB dan oshmasligi kerak.');
  btn.disabled = true;
  try {
    const buffer = await fileObj.arrayBuffer();
    const data = await api(`/admin/orders/${orderId}/request-experiences`, { method: 'POST', raw: buffer, rawType: fileObj.type || 'image/jpeg' });
    toast('📨 Rasm mijozga yuborildi.');
    applyOrder('adminOrder', { order: data.order });
  } catch (error) {
    btn.disabled = false;
    adminError(error);
  }
}

async function adminRevealSecret(orderId, key) {
  const boxEl = document.getElementById('revealBox');
  try {
    const data = await api(`/admin/orders/${orderId}/secret/${encodeURIComponent(key)}`);
    if (boxEl) {
      boxEl.innerHTML = `
        <div class="card reveal-card">
          <div class="row"><span class="k">${icon('key')} ${esc(data.label)}</span><span class="v muted">${data.automatic ? '' : esc(data.ageMinutes) + ' daq oldin'}</span></div>
          <div class="reveal-value" id="revealValue">${esc(data.value)}</div>
          <button class="btn secondary" id="copyReveal">${icon('copy')} Nusxa olish</button>
        </div>`;
      document.getElementById('copyReveal').addEventListener('click', () => {
        navigator.clipboard?.writeText(data.value).then(() => toast('📋 Nusxa olindi'), () => toast(data.value));
      });
      boxEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  } catch (error) {
    adminError(error);
  }
}

async function adminViewReceipt(orderId) {
  toast('Chek yuklanmoqda...');
  try {
    const blob = await apiBlob(`/admin/orders/${orderId}/receipt`);
    // Telegram serves files without a useful type, so a PDF is recognized by its first bytes.
    const isPdf = (await blob.slice(0, 5).text()) === '%PDF-';
    if (isPdf) showPdfOverlay(URL.createObjectURL(new Blob([blob], { type: 'application/pdf' })));
    else showImageOverlay(URL.createObjectURL(blob));
  } catch (error) {
    adminError(error, 'Chekni ko‘rib bo‘lmadi.');
  }
}

function showImageOverlay(url) {
  showOverlay(`<img src="${url}" alt="" />`);
}

// A PDF cannot be shown in an <img>. Not every Telegram app opens files from the Mini App, so the chat is named too.
function showPdfOverlay(url) {
  showOverlay(`
    <div class="card">Chek PDF ko‘rinishida yuborilgan. Fayl ochilmasa, uni bot chatidagi buyurtma xabaridan oching.</div>
    <a class="btn gold" href="${url}" target="_blank" download="chek.pdf">${icon('receipt')} PDF chekni ochish</a>`);
}

function showOverlay(content) {
  const overlay = document.createElement('div');
  overlay.className = 'img-overlay';
  overlay.innerHTML = `<div class="img-overlay-inner">${content}<button class="btn secondary" id="closeOverlay">${icon('x')} Yopish</button></div>`;
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay || e.target.id === 'closeOverlay' || e.target.closest('#closeOverlay')) overlay.remove();
  });
  document.body.appendChild(overlay);
}

async function adminBanCustomer(cust, reload) {
  const run = async () => {
    try {
      await api(`/admin/customers/${cust.id}/ban`, { method: 'POST', json: { banned: !cust.banned } });
      toast(cust.banned ? '✅ Blokdan chiqarildi.' : '🚫 Bloklandi.');
      reload();
    } catch (error) {
      adminError(error);
    }
  };
  const msg = cust.banned ? 'Mijoz blokdan chiqarilsinmi?' : 'Mijoz bloklansinmi? U buyurtma bera olmaydi.';
  if (tg?.showConfirm) tg.showConfirm(msg, (ok) => ok && run());
  else run();
}

/** A small modal form overlay. Telegram's WebApp has no multi-field popup, so we render our own. */
function showForm(title, fields, onSubmit, link) {
  const overlay = document.createElement('div');
  overlay.className = 'form-overlay';
  const body = fields
    .map((f) => {
      const id = `f_${f.name}`;
      const flid = `fl_${f.name}`;
      const hide = f.hidden ? ' style="display:none"' : '';
      if (f.type === 'select') {
        const opts = f.options
          .map((o) => `<option value="${esc(o.value)}"${String(o.value) === String(f.value) ? ' selected' : ''}>${esc(o.label)}</option>`)
          .join('');
        return `<label class="fl" id="${flid}"${hide}>${esc(f.label)}<select id="${id}">${opts}</select></label>`;
      }
      if (f.type === 'textarea') return `<label class="fl" id="${flid}"${hide}>${esc(f.label)}<textarea id="${id}" rows="2" maxlength="${f.max || 500}">${esc(f.value || '')}</textarea></label>`;
      if (f.type === 'checkbox') return `<label class="fl fl-row" id="${flid}"${hide}><input type="checkbox" id="${id}"${f.value ? ' checked' : ''} /> ${esc(f.label)}</label>`;
      return `<label class="fl" id="${flid}"${hide}>${esc(f.label)}<input id="${id}" type="text"${f.inputmode ? ` inputmode="${f.inputmode}"` : ''} value="${esc(f.value ?? '')}" maxlength="${f.max || 64}" placeholder="${esc(f.placeholder || '')}" />${f.hint ? `<span class="fl-hint" id="h_${f.name}">${esc(f.hint)}</span>` : ''}</label>`;
    })
    .join('');
  overlay.innerHTML = `
    <div class="form-card">
      <div class="form-title">${esc(title)}</div>
      ${body}
      <div class="form-actions">
        <button class="btn secondary" data-cancel>${icon('x')} Bekor</button>
        <button class="btn gold" data-save>${icon('check')} Saqlash</button>
      </div>
      ${link ? `<button class="btn ghost form-link" data-link>${esc(link.label)}</button>` : ''}
    </div>`;
  document.body.appendChild(overlay);
  // Reactive fields: f.onChange(value, overlay) can show/hide or prefill other fields, or update a hint.
  for (const f of fields) {
    if (!f.onChange) continue;
    const el = overlay.querySelector(`#f_${f.name}`);
    el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => f.onChange(el.value, overlay));
    f.onChange(el.value, overlay);
  }
  const close = () => overlay.remove();
  overlay.querySelector('[data-cancel]').onclick = close;
  if (link) {
    overlay.querySelector('[data-link]').onclick = () => {
      close();
      link.run(overlay);
    };
  }
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
  const saveBtn = overlay.querySelector('[data-save]');
  saveBtn.onclick = async () => {
    const values = {};
    for (const f of fields) {
      const el = overlay.querySelector(`#f_${f.name}`);
      values[f.name] = f.type === 'checkbox' ? el.checked : el.value.trim();
    }
    saveBtn.disabled = true;
    const result = await Promise.resolve(onSubmit(values)).catch((error) => {
      adminError(error);
      return false;
    });
    saveBtn.disabled = false;
    if (result !== false) close();
  };
  overlay.querySelector('input, select, textarea')?.focus();
}

function confirmAction(message, run) {
  if (tg?.showConfirm) tg.showConfirm(message, (ok) => ok && run());
  else if (window.confirm(message)) run();
}

/** A bottom sheet with worded actions, so a list row does not need a line of unexplained icons. */
function showSheet(title, actions) {
  const overlay = document.createElement('div');
  overlay.className = 'sheet-overlay';
  overlay.innerHTML = `
    <div class="sheet" role="dialog" aria-label="${esc(title)}">
      <div class="sheet-title">${esc(title)}</div>
      ${actions
        .map((a, i) => `<button class="sheet-item${a.danger ? ' danger' : ''}" data-i="${i}"${a.disabled ? ' disabled' : ''}>${icon(a.icon)}<span>${esc(a.label)}</span></button>`)
        .join('')}
      <button class="btn secondary" data-close>Yopish</button>
    </div>`;
  overlay.addEventListener('click', (e) => {
    const item = e.target.closest('[data-i]');
    if (!item && e.target !== overlay && !e.target.closest('[data-close]')) return;
    overlay.remove();
    if (item) actions[Number(item.dataset.i)].run();
  });
  document.body.appendChild(overlay);
}

/* The admin catalog has two screens: a grid of categories, and one category with its products. Both paint from the
   same answer, so moving between them is instant. */

const ADMIN_CATALOG = '/admin/products';

/** After a change: loads the catalog behind the current screen and repaints it once the new data is here. */
async function reloadAdminCatalog() {
  renderRun += 1; // an answer from before the change must not be used any more
  refreshCatalog();
  try {
    answers.set(ADMIN_CATALOG, await api(ADMIN_CATALOG));
  } catch (error) {
    toast(error.message);
    return;
  }
  // The admin may already be on another screen.
  if (['adminProducts', 'adminGame'].includes(topView().name)) render(true);
}

const gameIcon = (game) => {
  const logo = logoOf(game);
  return `<span class="tile-icon">${logo ? `<img src="${esc(logo)}" alt="" />` : esc(game.emoji || '')}</span>`;
};

const addProductBar = () => `<div class="cartbar"><button class="btn gold" id="addProduct">${icon('plus')} Yangi mahsulot qo‘shish</button></div>`;

const viewAdminProducts = (view, once) => showData({ view, once, path: ADMIN_CATALOG, paint: paintAdminProducts, failText: 'Yuklab bo‘lmadi.' });

function paintAdminProducts(data) {
  const { games, meta } = data;
  const user = state.config.user;
  const name = user.firstName || 'Admin';
  const tiles = games
    .map(
      (g) => `
      <button class="tile${g.isActive ? '' : ' off'}" data-game="${g.id}">
        ${gameIcon(g)}
        <span class="tile-name">${esc(g.name)}</span>
        <span class="tile-sub">${g.products.length} ta mahsulot${g.isActive ? '' : ' · yashirin'}</span>
      </button>`,
    )
    .join('');
  screen.innerHTML = `
    <div class="admin-card">
      <div class="avatar">${esc(name.trim().charAt(0).toUpperCase() || 'A')}</div>
      <div class="admin-who"><div class="profile-name">${esc(name)}</div><div class="profile-id">${user.username ? `@${esc(user.username)} · ` : ''}Admin</div></div>
      <div class="admin-num"><b>${games.length}</b>kategoriya</div>
      <div class="admin-num"><b>${games.reduce((n, g) => n + g.products.length, 0)}</b>mahsulot</div>
    </div>
    <div class="tiles">
      ${tiles}
      <button class="tile tile-new" id="addGame"><span class="tile-icon">${icon('plus')}</span><span class="tile-name">Yangi kategoriya</span></button>
    </div>
    ${games.length ? addProductBar() : ''}`;
  screen.querySelectorAll('[data-game]').forEach((el) => el.addEventListener('click', () => go({ name: 'adminGame', gameId: el.dataset.game })));
  document.getElementById('addGame').addEventListener('click', () => adminAddGame(meta, reloadAdminCatalog));
  document.getElementById('addProduct')?.addEventListener('click', () => adminAddProduct(null, data, reloadAdminCatalog));
}

const viewAdminGame = (view) => showData({ view, once: true, path: ADMIN_CATALOG, paint: paintAdminGame, failText: 'Yuklab bo‘lmadi.' });

function paintAdminGame(data, view) {
  const { games, meta } = data;
  const index = games.findIndex((g) => g.id === view.gameId);
  const game = games[index];
  if (!game) return back(); // it was deleted
  const rows = game.products
    .map((p) => {
      const img = productImg(game.slug, p);
      return `
      <button class="prow" data-product="${p.id}">
        <span class="pthumb${img ? '' : ' pthumb-empty'}">${img ? `<img src="${esc(img)}" alt="" loading="lazy" />` : icon('image')}</span>
        <span class="product-info">
          <span class="product-name">${esc(p.name)}</span>
          <span class="product-price">${money(p.price)}</span>
          ${p.priceVerified ? '' : `<span class="prow-warn">${icon('alert')} Narxi tekshirilmagan</span>`}
        </span>
        <span class="prow-edit">${icon('edit')}</span>
      </button>`;
    })
    .join('');
  screen.innerHTML = `
    <div class="game-head">
      ${gameIcon(game)}
      <div class="admin-who"><div class="profile-name">${esc(game.name)}</div><div class="profile-id">${game.products.length} ta mahsulot${game.isActive ? '' : ' · do‘konda yashirin'}</div></div>
      <button class="iconbtn" id="gameMenu" aria-label="Kategoriya sozlamalari">${icon('settings')}</button>
    </div>
    ${rows || '<div class="empty">Bu kategoriyada hali mahsulot yo‘q.<br />Pastdagi tugma bilan birinchisini qo‘shing.</div>'}
    ${addProductBar()}`;

  document.getElementById('addProduct').addEventListener('click', () => adminAddProduct(game, data, reloadAdminCatalog));
  document.getElementById('gameMenu').addEventListener('click', () =>
    showSheet(game.name, [
      { icon: 'edit', label: 'Nomi va sozlamalarini o‘zgartirish', run: () => adminEditGame(game, meta, reloadAdminCatalog) },
      { icon: 'chevronUp', label: 'Ro‘yxatda oldinga surish', disabled: index === 0, run: () => adminMoveGame(games, index, -1, reloadAdminCatalog) },
      { icon: 'chevronDown', label: 'Ro‘yxatda orqaga surish', disabled: index === games.length - 1, run: () => adminMoveGame(games, index, 1, reloadAdminCatalog) },
      { icon: 'trash', label: 'Kategoriyani o‘chirish', danger: true, run: () => adminDeleteGame(game, reloadAdminCatalog) },
    ]),
  );
  screen.querySelectorAll('[data-product]').forEach((el) =>
    el.addEventListener('click', () => {
      const product = game.products.find((p) => p.id === el.dataset.product);
      showSheet(`${product.name} — ${money(product.price)}`, [
        { icon: 'wallet', label: 'Narxini o‘zgartirish', run: () => adminEditPrice(product, reloadAdminCatalog) },
        { icon: 'edit', label: 'Nomi va miqdorini o‘zgartirish', run: () => adminEditProduct(product, meta, reloadAdminCatalog) },
        { icon: 'image', label: product.image ? 'Rasmini almashtirish' : 'Rasm qo‘yish', run: () => adminUploadProductImage(product, reloadAdminCatalog) },
        { icon: 'trash', label: 'Mahsulotni o‘chirish', danger: true, run: () => adminDeleteProduct(product, reloadAdminCatalog) },
      ]);
    }),
  );
}

function fieldOptions(meta) {
  return meta.fields.map((f) => ({ value: f.key, label: f.label }));
}

// Moves a category up (dir -1) or down (dir +1) and saves the whole new order atomically.
async function adminMoveGame(games, index, dir, reload) {
  const j = index + dir;
  if (j < 0 || j >= games.length) return;
  const ids = games.map((g) => g.id);
  [ids[index], ids[j]] = [ids[j], ids[index]];
  try {
    await api('/admin/games/reorder', { method: 'POST', json: { ids } });
    reload();
  } catch (error) {
    adminError(error);
  }
}

// Popular categories to pick from when adding one, each with a sensible emoji. "Boshqa" lets the admin type a custom name.
const POPULAR_GAMES = [
  { name: 'PUBG Mobile', emoji: '🔫' },
  { name: 'Free Fire', emoji: '🔥' },
  { name: 'Mobile Legends', emoji: '⚔️' },
  { name: 'Standoff 2', emoji: '🎯' },
  { name: 'Brawl Stars', emoji: '💎' },
  { name: 'Clash of Clans', emoji: '🏰' },
  { name: 'Clash Royale', emoji: '👑' },
  { name: 'Roblox', emoji: '👾' },
  { name: 'Genshin Impact', emoji: '🌀' },
  { name: 'Call of Duty Mobile', emoji: '🎯' },
  { name: 'Valorant', emoji: '🎯' },
  { name: 'Steam', emoji: '🎮' },
  { name: 'Telegram Stars', emoji: '⭐' },
  { name: 'Telegram Premium', emoji: '🌟' },
  { name: 'Instagram', emoji: '📸' },
  { name: 'TikTok', emoji: '🎵' },
];

function adminAddGame(meta, reload) {
  const nameOptions = [
    ...POPULAR_GAMES.map((g) => ({ value: g.name, label: `${g.emoji} ${g.name}` })),
    { value: '__other__', label: '✏️ Boshqa (o‘zim yozaman)' },
  ];
  const emojiByName = Object.fromEntries(POPULAR_GAMES.map((g) => [g.name, g.emoji]));
  showForm(
    'Yangi kategoriya',
    [
      {
        name: 'name',
        label: 'Nomi',
        type: 'select',
        options: nameOptions,
        value: POPULAR_GAMES[0].name,
        // Show the free-text field only for "Boshqa", and prefill the emoji from the chosen game.
        onChange: (val, overlay) => {
          overlay.querySelector('#fl_nameCustom').style.display = val === '__other__' ? '' : 'none';
          const emojiEl = overlay.querySelector('#f_emoji');
          if (val !== '__other__' && emojiByName[val] && emojiEl) emojiEl.value = emojiByName[val];
        },
      },
      { name: 'nameCustom', label: 'Kategoriya nomi', max: 64, placeholder: 'Masalan: Mobile Legends', hidden: true },
      { name: 'emoji', label: 'Emoji', max: 16, value: POPULAR_GAMES[0].emoji, placeholder: '🎮' },
      { name: 'description', label: 'Tavsif (ixtiyoriy)', type: 'textarea', max: 500 },
      { name: 'requiredField', label: 'Mijozdan so‘raladigan maʼlumot', type: 'select', options: fieldOptions(meta), value: 'game_id' },
    ],
    async (v) => {
      const name = v.name === '__other__' ? v.nameCustom : v.name;
      if (!name || !v.emoji) return fail('Nom va emoji kerak.') ?? false;
      await api('/admin/games', { method: 'POST', json: { name, emoji: v.emoji, description: v.description, requiredField: v.requiredField } });
      toast('✅ Kategoriya qo‘shildi.');
      reload();
    },
  );
}

function adminEditGame(game, meta, reload) {
  if (!game) return;
  showForm(
    'Kategoriya',
    [
      { name: 'name', label: 'Nomi', max: 64, value: game.name },
      { name: 'emoji', label: 'Emoji', max: 16, value: game.emoji },
      { name: 'description', label: 'Tavsif', type: 'textarea', max: 500, value: game.description },
      { name: 'requiredField', label: 'Mijozdan so‘raladigan maʼlumot', type: 'select', options: fieldOptions(meta), value: game.defaultRequiredFields?.[0] || 'game_id' },
      { name: 'isActive', label: 'Faol (do‘konda ko‘rinadi)', type: 'checkbox', value: game.isActive },
    ],
    async (v) => {
      if (!v.name || !v.emoji) return fail('Nom va emoji kerak.') ?? false;
      await api(`/admin/games/${game.id}`, {
        method: 'POST',
        json: { name: v.name, emoji: v.emoji, description: v.description, defaultRequiredFields: [v.requiredField], isActive: v.isActive },
      });
      toast('✅ Saqlandi.');
      reload();
    },
  );
}

function adminDeleteGame(game, reload) {
  if (!game) return;
  confirmAction(`«${game.name}» kategoriyasi va uning barcha mahsulotlari do‘kondan o‘chiriladi. Davom etasizmi?`, async () => {
    try {
      await api(`/admin/games/${game.id}`, { method: 'DELETE' });
      toast('🗑 Kategoriya o‘chirildi.');
      reload();
    } catch (error) {
      adminError(error);
    }
  });
}

/** The most frequent value of a list, or undefined. */
const mostCommon = (values) => [...new Set(values)].sort((x, y) => values.filter((v) => v === y).length - values.filter((v) => v === x).length)[0];

/**
 * Names a new product from the one thing the admin types. A bare number gets the unit the category already uses
 * ("80" → "80 Gems"), or the category's name while it has none; a text such as "Brawl Pass" is the name itself.
 */
function nameProduct(game, typed, productType) {
  const text = typed.trim().replace(/\s+/g, ' ');
  if (!text) return null;
  if (/^[\d.,/ ]+$/.test(text)) {
    const amount = text.replace(/ /g, '');
    const unit = mostCommon(game.products.map((p) => p.name.match(/^[\d.,/ ]+(\D.*)$/)?.[1].trim()).filter(Boolean));
    const name = unit ? `${amount} ${unit}` : `${game.name} ${amount}`;
    return { name, amount: productType === 'subscription' ? name.slice(0, 32) : amount };
  }
  const number = text.match(/^\d[\d.,/ ]*/)?.[0].replace(/ /g, '');
  if (productType === 'pass' || !number) return { name: text, amount: '1' };
  return { name: text, amount: (productType === 'subscription' ? text : number).slice(0, 32) };
}

/** Without a category (opened from the grid) the form asks for it first, and the new product's category opens after saving. */
function adminAddProduct(game, { games, meta }, reload) {
  const HINT = 'Nomi avtomatik qo‘yiladi. Pass bo‘lsa, nomini yozing: Brawl Pass';
  const typeOf = (g) => mostCommon(g.products.map((p) => p.productType)) ?? 'currency';
  const chosen = (overlay) => game ?? games.find((g) => g.id === overlay.querySelector('#f_gameId').value);
  // Shows the name customers will see while the admin is typing.
  const preview = (overlay) => {
    const result = nameProduct(chosen(overlay), overlay.querySelector('#f_amount').value, overlay.querySelector('#f_productType').value);
    const hint = overlay.querySelector('#h_amount');
    hint.textContent = result ? `Do‘konda: ${result.name}` : HINT;
    hint.classList.toggle('on', Boolean(result));
  };
  const pickGame = {
    name: 'gameId',
    label: 'Kategoriya',
    type: 'select',
    options: games.map((g) => ({ value: g.id, label: `${g.emoji} ${g.name}` })),
    value: games[0]?.id,
    onChange: (_, overlay) => {
      overlay.querySelector('#f_productType').value = typeOf(chosen(overlay));
      preview(overlay);
    },
  };
  showForm(
    game ? `Yangi mahsulot — ${game.name}` : 'Yangi mahsulot',
    [
      ...(game ? [] : [pickGame]),
      { name: 'amount', label: 'Miqdor', max: 64, placeholder: 'Masalan: 800', hint: HINT, onChange: (_, overlay) => preview(overlay) },
      { name: 'price', label: 'Narx (so‘m)', inputmode: 'numeric', max: 12, placeholder: '59000' },
      { name: 'productType', label: 'Turi', type: 'select', options: meta.productTypes, value: typeOf(game ?? games[0]), onChange: (_, overlay) => preview(overlay) },
    ],
    async (v) => {
      const target = game ?? games.find((g) => g.id === v.gameId);
      const named = nameProduct(target, v.amount, v.productType);
      const price = parseInt(String(v.price).replace(/\D/g, ''), 10);
      if (!named) return fail('Miqdorni yozing.') ?? false;
      if (!Number.isInteger(price) || price < 1) return fail('Narx noto‘g‘ri.') ?? false;
      await api('/admin/products', { method: 'POST', json: { gameId: target.id, ...named, price, productType: v.productType } });
      toast(`✅ ${named.name} qo‘shildi.`);
      if (!game) go({ name: 'adminGame', gameId: target.id });
      reload();
    },
    { label: 'Ro‘yxat bilan qo‘shish', run: (overlay) => adminAddList(chosen(overlay), reload) },
  );
}

const LIST_MAX = 50; // the server's limit (MAX_LIST_ITEMS)
const PRICE = '\\d+|\\d{1,3}(?:[ .,]\\d{3})+'; // 12000, 12 000, 12.000 — but not 12.5 or 12k, which could be misread

/** Splits "100 Almaz - 12 000" into what is sold and its price, or returns null when that is not certain. */
function splitListLine(line) {
  const text = line
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .replace(/^\d{1,2}\) /, '') // "1) 100 Almaz"
    .replace(/ ?(so.?m|sum|uzs|сум|сўм)\.?$/iu, '')
    .trim();
  const match = text.match(new RegExp(`^(.+?) ?[-–—=:] ?(${PRICE})$`)) ?? text.match(new RegExp(`^(.*[^\\d ]) (${PRICE})$`));
  return match && { what: match[1].trim(), price: Number(match[2].replace(/\D/g, '')) };
}

/** Reads the pasted list: one entry per line with the product to create, or a note on why it is not. */
function parseProductList(game, value) {
  const lines = value.split('\n').map((line) => line.trim()).filter(Boolean);
  const split = lines.map(splitListLine);
  const isPass = (what) => /\bpass\b/i.test(what);
  const type = mostCommon(game.products.map((p) => p.productType).filter((t) => t !== 'pass')) ?? 'currency';
  // "100 Almaz" on one line also gives the unit for the lines that only have a number.
  const named = split.filter((s) => s && !isPass(s.what)).map((s) => ({ name: s.what }));
  const known = { ...game, products: [...game.products, ...named] };
  const taken = new Set(game.products.map((p) => p.name.toLowerCase()));
  return lines.map((line, i) => {
    if (!split[i]) return { line, error: 'Namuna: 100 - 12 000' };
    const productType = isPass(split[i].what) ? 'pass' : type;
    const item = { ...nameProduct(known, split[i].what, productType), price: split[i].price, productType };
    if (item.price < 1) return { line, error: 'Narx noto‘g‘ri' };
    if (item.name.length > 64) return { line, error: 'Nomi juda uzun' };
    const key = item.name.toLowerCase();
    if (taken.has(key)) return { line, item, skip: true };
    taken.add(key);
    return { line, item };
  });
}

/** Adds many products to one category from a typed or pasted list. The result is shown before anything is saved. */
function adminAddList(game, reload) {
  const overlay = document.createElement('div');
  overlay.className = 'form-overlay';
  overlay.innerHTML = `
    <div class="form-card">
      <div class="form-title">Ro‘yxat bilan qo‘shish — ${esc(game.name)}</div>
      <label class="fl">Har qatorga bittadan: miqdor - narx
        <textarea id="listText" rows="6" placeholder="100 - 12 000&#10;310 - 35 000&#10;520 - 58 000"></textarea>
      </label>
      <div class="list-preview" id="listPreview"></div>
      <div class="form-actions">
        <button class="btn secondary" data-cancel>${icon('x')} Bekor</button>
        <button class="btn gold" data-save></button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  const input = overlay.querySelector('#listText');
  const saveBtn = overlay.querySelector('[data-save]');
  let items = [];
  const paint = () => {
    const rows = parseProductList(game, input.value);
    const errors = rows.filter((r) => r.error).length;
    items = rows.filter((r) => r.item && !r.skip).map((r) => r.item);
    const tooMany = items.length > LIST_MAX;
    overlay.querySelector('#listPreview').innerHTML =
      (tooMany ? `<div class="lrow bad"><span>Bir martada ${LIST_MAX} tagacha mahsulot qo‘shing</span></div>` : '') +
      rows
        .map((r) =>
          r.error
            ? `<div class="lrow bad"><span>${esc(r.line)}</span><span>${esc(r.error)}</span></div>`
            : `<div class="lrow${r.skip ? ' skip' : ''}"><span>${esc(r.item.name)}</span><b>${r.skip ? 'allaqachon bor' : money(r.item.price)}</b></div>`,
        )
        .join('');
    saveBtn.disabled = errors > 0 || items.length === 0 || tooMany;
    saveBtn.innerHTML = errors > 0 ? 'Xatoni tuzating' : `${icon('check')} Saqlash${items.length ? ` (${items.length} ta)` : ''}`;
  };
  input.addEventListener('input', paint);
  overlay.querySelector('[data-cancel]').onclick = () => overlay.remove();
  saveBtn.onclick = async () => {
    saveBtn.disabled = true;
    try {
      const { products } = await api('/admin/products/list', { method: 'POST', json: { gameId: game.id, items } });
      overlay.remove();
      toast(`✅ ${products.length} ta mahsulot qo‘shildi.`);
      if (topView().name === 'adminProducts') go({ name: 'adminGame', gameId: game.id });
      reload();
    } catch (error) {
      saveBtn.disabled = false;
      adminError(error);
    }
  };
  paint();
  input.focus();
}

function adminEditProduct(product, meta, reload) {
  if (!product) return;
  const fields = [
    { name: 'name', label: 'Nomi', max: 64, value: product.name },
    { name: 'amount', label: 'Miqdor', max: 32, value: product.amount },
    { name: 'productType', label: 'Turi', type: 'select', options: meta.productTypes, value: product.productType },
  ];
  if (product.image) fields.push({ name: 'removeImage', label: 'Yuklangan rasmni o‘chirish', type: 'checkbox', value: false });
  showForm(
    'Mahsulot',
    fields,
    async (v) => {
      if (!v.name || !v.amount) return fail('Nom va miqdor kerak.') ?? false;
      await api(`/admin/products/${product.id}`, { method: 'POST', json: { name: v.name, amount: v.amount, productType: v.productType } });
      if (v.removeImage) await api(`/admin/products/${product.id}/image`, { method: 'DELETE' });
      toast('✅ Saqlandi.');
      reload();
    },
  );
}

const PHOTO_MAX_BYTES = 1_500_000; // the server's limit (MAX_IMAGE_BYTES)
const PHOTO_MAX_SIDE = 1200;

/** Phone photos are larger than the server accepts: scales such a photo down to a JPEG. Small files stay as they are. */
async function shrinkPhoto(file) {
  if (file.size <= PHOTO_MAX_BYTES) return file;
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; // JPEG has no transparency
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (!blob || blob.size > PHOTO_MAX_BYTES) throw new Error('too large');
    return blob;
  } catch {
    throw new Error('Rasmni tayyorlab bo‘lmadi. Boshqa rasm tanlang.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Opens a file picker and uploads the chosen photo for a product (raw bytes, like the receipt upload).
function adminUploadProductImage(product, reload) {
  if (!product) return;
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/jpeg,image/png,image/webp';
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      toast('Rasm yuklanmoqda...');
      const photo = await shrinkPhoto(file);
      const buffer = await photo.arrayBuffer();
      await api(`/admin/products/${product.id}/image`, { method: 'POST', raw: buffer, rawType: photo.type || 'image/jpeg' });
      toast('✅ Rasm qo‘shildi.');
      reload();
    } catch (error) {
      adminError(error);
    }
  };
  input.click();
}

function adminDeleteProduct(product, reload) {
  if (!product) return;
  confirmAction(`«${product.name}» mahsuloti o‘chirilsinmi?`, async () => {
    try {
      await api(`/admin/products/${product.id}`, { method: 'DELETE' });
      toast('🗑 Mahsulot o‘chirildi.');
      reload();
    } catch (error) {
      adminError(error);
    }
  });
}

function adminEditPrice(product, reload) {
  if (!product) return;
  showForm(
    `Narx — ${product.name}`,
    [{ name: 'price', label: 'Yangi narx (so‘m)', inputmode: 'numeric', max: 12, value: String(product.price) }],
    async (v) => {
      const newPrice = parseInt(String(v.price).replace(/\D/g, ''), 10);
      if (!Number.isInteger(newPrice) || newPrice < 1) return fail('Narx noto‘g‘ri.') ?? false;
      if (newPrice === product.price) return;
      await api(`/admin/products/${product.id}/price`, { method: 'POST', json: { expectedPrice: product.price, newPrice } });
      toast('✅ Narx yangilandi.');
      reload();
    },
  );
}

const viewAdminCustomers = (view, once) =>
  showData({ view, once, path: `/admin/customers?page=${view.page || 1}${view.banned ? '&banned=1' : ''}`, paint: paintAdminCustomers, failText: 'Yuklab bo‘lmadi.' });

function paintAdminCustomers(data, view) {
  const page = view.page || 1;
  const banned = Boolean(view.banned);
  const rows = data.customers.length
    ? data.customers
        .map(
          (c) => `
          <div class="acust">
            <div><div class="on">${c.banned ? icon('ban') + ' ' : icon('user') + ' '}${esc(c.username ? '@' + c.username : c.firstName || c.telegramId)}</div><div class="ot">ID ${esc(c.telegramId)} · ${c.orderCount} buyurtma</div></div>
            <button class="btn ${c.banned ? 'secondary' : 'danger'} sm" data-ban="${c.id}" data-state="${c.banned ? 1 : 0}">${icon('ban')}</button>
          </div>`,
        )
        .join('')
    : '<div class="empty">Mijoz yo‘q.</div>';
  const pager =
    data.pages > 1
      ? `<div class="pager">
          <button class="btn ghost" id="prevPage" ${page <= 1 ? 'disabled' : ''}>←</button>
          <span class="pager-info">${page}/${data.pages}</span>
          <button class="btn ghost" id="nextPage" ${page >= data.pages ? 'disabled' : ''}>→</button>
        </div>`
      : '';
  screen.innerHTML = `
    <div class="page-title">${icon('users')} Mijozlar (${data.total})</div>
    <div class="chip-tabs">
      <button class="chip-tab ${banned ? '' : 'active'}" id="allCust">Barchasi</button>
      <button class="chip-tab ${banned ? 'active' : ''}" id="bannedCust">Bloklanganlar (${data.banned})</button>
    </div>
    ${rows}
    ${pager}`;
  document.getElementById('allCust').addEventListener('click', () => replace({ name: 'adminCustomers', page: 1, banned: false }));
  document.getElementById('bannedCust').addEventListener('click', () => replace({ name: 'adminCustomers', page: 1, banned: true }));
  screen.querySelectorAll('[data-ban]').forEach((el) =>
    el.addEventListener('click', () => adminBanCustomer({ id: el.dataset.ban, banned: el.dataset.state === '1' }, () => render())),
  );
  const prev = document.getElementById('prevPage');
  const next = document.getElementById('nextPage');
  if (prev) prev.addEventListener('click', () => replace({ name: 'adminCustomers', page: page - 1, banned }));
  if (next) next.addEventListener('click', () => replace({ name: 'adminCustomers', page: page + 1, banned }));
}

const viewAdminBroadcast = (view, once) => showData({ view, once, path: '/admin/broadcast', paint: paintAdminBroadcast, failText: 'Yuklab bo‘lmadi.' });

function paintAdminBroadcast({ recipients }) {
  screen.innerHTML = `
    <div class="page-title">${icon('megaphone')} Xabar tarqatish</div>
    <div class="notice info">Xabar barcha mijozlarga (${recipients} ta) yuboriladi. Matnni yozing.</div>
    <div class="field"><textarea id="bcText" class="bc-text" rows="6" placeholder="Xabar matni..."></textarea></div>
    <button class="btn" id="bcSend">${icon('send')} Yuborish</button>`;
  document.getElementById('bcSend').addEventListener('click', () => adminSendBroadcast());
}

async function adminSendBroadcast() {
  const text = document.getElementById('bcText').value.trim();
  if (text.length < 1) return fail('Xabar matnini yozing.');
  const run = async () => {
    const btn = document.getElementById('bcSend');
    btn.disabled = true;
    try {
      const key = (crypto.randomUUID?.() ?? `${Date.now()}${Math.random()}`).replace(/[^a-f\d]/gi, '').slice(0, 32).padEnd(32, '0');
      const data = await api('/admin/broadcast', { method: 'POST', json: { text, idempotencyKey: key } });
      toast(`📢 Yuborish boshlandi (${data.total} ta).`);
      back();
    } catch (error) {
      btn.disabled = false;
      adminError(error);
    }
  };
  const msg = 'Xabar barcha mijozlarga yuborilsinmi?';
  if (tg?.showConfirm) tg.showConfirm(msg, (ok) => ok && run());
  else run();
}

/* ---------- boot ---------- */

async function bootstrapCatalog() {
  state.catalog = await api('/catalog');
  restoreCart();
}

// Re-fetches the shop catalog (the boot copy is cached) and re-renders if the shop is on screen.
async function refreshCatalog() {
  let fresh;
  try {
    fresh = await api('/catalog');
  } catch {
    return; // a transient error: keep the cached catalog
  }
  if (JSON.stringify(fresh) === JSON.stringify(state.catalog)) return; // nothing changed: leave the screen alone
  state.catalog = fresh;
  // The cart must know the new products and prices too, otherwise a new product could be seen but not added.
  state.productIndex = productsById();
  for (const [id, entry] of state.cart) {
    const product = state.productIndex.get(id);
    if (product) entry.product = product;
    else state.cart.delete(id);
  }
  if (['catalog', 'game', 'cart'].includes(topView()?.name)) render();
}

async function boot() {
  useLanguage(language);
  if (!tg) {
    screen.innerHTML = `<div class="empty">${t`Bu sahifa faqat Telegram ichida ishlaydi. Botni oching va «🛍 Do‘kon» tugmasini bosing.`}</div>`;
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
      const dest = { shop: 'catalog', orders: 'orders', profile: 'profile', admin: 'adminHome' }[el.dataset.tab];
      if (state.stack.length !== 1 || state.stack[0].name !== dest) root({ name: dest });
      // The shop catalog is cached from boot; refresh it in the background so admin-added products show up here too.
      if (dest === 'catalog') refreshCatalog();
    }),
  );

  document.querySelectorAll('[data-lang]').forEach((el) => el.addEventListener('click', () => chooseLanguage(el.dataset.lang)));

  loading();
  try {
    state.config = await api('/config');
    if (state.config.language !== language) useLanguage(state.config.language);
    if (isAdmin()) document.getElementById('adminTab')?.removeAttribute('hidden');
    await bootstrapCatalog();
    root({ name: 'catalog' });
  } catch (error) {
    screen.innerHTML = `<div class="empty"><div class="big">${icon('alert', 'big-ic')}</div>${esc(error.message)}<br /><br />${t`Botni qaytadan oching.`}</div>`;
  }
}

boot();
