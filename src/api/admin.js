import express from 'express';
import { ORDER_STATUS, ORDER_TRANSITIONS } from '../config/constants.js';
import {
  changeOrderStatus,
  clearOrders,
  countOrdersByStatus,
  getClearSummary,
  getOrder,
  isUnpaid,
  listOrders,
  listOrdersWithSecretMessages,
  rejectPayment,
} from '../services/order.service.js';
import { createGame, deleteGame, listAllGames, reorderGames, updateGame } from '../services/game.service.js';
import { changePrice, createProduct, createProducts, deleteProduct, deleteProductImage, listAllProducts, setProductImage, updateProduct } from '../services/product.service.js';
import { getStatistics } from '../services/statistics.service.js';
import { countBanned, getCustomer, listCustomers, setBanned } from '../services/user.service.js';
import { getCustomerSummary } from '../services/order.service.js';
import { CUSTOMER_FIELD_KEYS } from '../config/customerFields.js';
import { MAX_PRICE, PRODUCT_TYPE_LABEL } from '../config/constants.js';
import { AppError } from '../utils/AppError.js';
import { logger } from '../utils/logger.js';
import { collectPages, pageFromQuery, pageInfo } from '../utils/paginate.js';
import {
  catalogMeta,
  serializeAdminCustomer,
  serializeAdminGame,
  serializeAdminOrder,
  serializeAdminOrderRow,
  serializeAdminProduct,
} from './serialize.js';

/** The admin has to type this word before all orders are deleted. */
const CLEAR_WORD = 'TOZALASH';
const MAX_LIST_ITEMS = 50;
const PRODUCT_TYPES = new Set(Object.keys(PRODUCT_TYPE_LABEL));
const FIELD_KEYS = new Set(CUSTOMER_FIELD_KEYS);

/** Trims a required text field and enforces a maximum length, or rejects it. */
function text(value, { label, max, min = 1 }) {
  const trimmed = String(value ?? '').trim();
  if (trimmed.length < min) throw new AppError(`${label} bo‘sh bo‘lmasin.`);
  if (trimmed.length > max) throw new AppError(`${label} juda uzun (${max} belgigacha).`);
  return trimmed;
}

/** A whole-som price inside the allowed range, or an error. */
function priceOf(value) {
  const price = Number(value);
  if (!Number.isInteger(price) || price < 1 || price > MAX_PRICE) {
    throw new AppError(`Narx 1 so‘mdan ${MAX_PRICE.toLocaleString('ru-RU')} so‘mgacha butun son bo‘lsin.`);
  }
  return price;
}

/** The checked fields of a new product. */
function newProductOf(body) {
  const name = text(body?.name, { label: 'Nom', max: 64 });
  const amount = text(body?.amount, { label: 'Miqdor', max: 32 });
  const price = priceOf(body?.price);
  const productType = String(body?.productType ?? 'currency');
  if (!PRODUCT_TYPES.has(productType)) throw new AppError('Mahsulot turi noto‘g‘ri.');
  return { name, amount, price, productType };
}

const OBJECT_ID = /^[a-f\d]{24}$/i;
const STATUSES = new Set(Object.values(ORDER_STATUS));
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const SCREENSHOT_MAX_BYTES = 10 * 1024 * 1024;

const requireId = (id) => {
  if (!OBJECT_ID.test(id ?? '')) throw new AppError('Noto‘g‘ri havola.');
  return id;
};

/** Streams a stored Telegram file (receipt) through the server so the bot token never reaches the browser. */
async function streamTelegramFile(telegram, fileId, res, fallbackType) {
  let link;
  try {
    link = await telegram.getFileLink(fileId);
  } catch (error) {
    logger.warn('Admin file link could not be fetched', { reason: error.message });
    throw new AppError('Faylni yuklab bo‘lmadi.');
  }
  const upstream = await fetch(String(link));
  if (!upstream.ok) throw new AppError('Faylni yuklab bo‘lmadi.');
  res.setHeader('Content-Type', upstream.headers.get('content-type') ?? fallbackType);
  res.setHeader('Cache-Control', 'no-store');
  res.end(Buffer.from(await upstream.arrayBuffer()));
}

/**
 * The admin-only API behind the Mini App admin panel. It is mounted after the shared signature check, so req.user
 * is already the verified caller; here the first gate rejects anyone but the configured admin. Every action reuses
 * the bot's own services, so the Mini App and the bot can never drift apart in behaviour or security.
 */
export function createAdminRouter({ env, route, limit, telegram, notifier, secrets, broadcaster }) {
  const router = express.Router();
  const adminId = env.ADMIN_TELEGRAM_ID;
  const guard = (req) => {
    if (!limit(`adm:${req.tgUser.id}`, 240, 60_000)) throw new AppError('Juda ko‘p so‘rov. Biroz kuting.');
  };

  // Admin-only gate: the signature was already verified upstream; only the configured admin may go further.
  router.use(
    route(async (req, res, next) => {
      if (req.user.telegramId !== adminId) throw new AppError('Bu bo‘lim faqat admin uchun.');
      next();
    }),
  );

  const json = express.json({ limit: '4kb' });

  /** Tells the customer about a status change and returns the fresh order. */
  async function announce(order) {
    const reached = await notifier.orderStatusChanged(order);
    if (reached && order.status === ORDER_STATUS.COMPLETED) await notifier.askRating(order);
    return reached;
  }

  router.get(
    '/stats',
    route(async (req, res) => {
      guard(req);
      const [stats, counts] = await Promise.all([getStatistics(adminId), countOrdersByStatus()]);
      res.json({ stats, counts });
    }),
  );

  router.get(
    '/orders',
    route(async (req, res) => {
      guard(req);
      const status = req.query.status && req.query.status !== 'all' ? String(req.query.status) : null;
      if (status && !STATUSES.has(status)) throw new AppError('Noto‘g‘ri holat.');
      const page = pageFromQuery(req.query.page);
      const result = await listOrders(status, page);
      res.json({ orders: result.items.map(serializeAdminOrderRow), ...pageInfo(result), counts: await countOrdersByStatus() });
    }),
  );

  // Deleting all orders: first what would go, then the deletion itself. Registered before /orders/:id.
  router.get(
    '/orders/clear',
    route(async (req, res) => {
      guard(req);
      res.json({ ...(await getClearSummary()), word: CLEAR_WORD });
    }),
  );

  router.post(
    '/orders/clear',
    json,
    route(async (req, res) => {
      guard(req);
      const { word, total } = req.body ?? {};
      if (word !== CLEAR_WORD) throw new AppError(`Tasdiqlash uchun ${CLEAR_WORD} deb yozing.`);
      if (!Number.isInteger(total) || total < 1) throw new AppError('O‘chiriladigan buyurtma yo‘q.');
      const withMessages = await listOrdersWithSecretMessages();
      const deleted = await clearOrders(total, adminId);
      // The orders remembered which chat messages show login data; those must not stay behind.
      for (const order of withMessages) await secrets.hideMessages(order);
      res.json({ deleted });
    }),
  );

  router.get(
    '/orders/:id',
    route(async (req, res) => {
      guard(req);
      res.json({ order: serializeAdminOrder(await getOrder(requireId(req.params.id))) });
    }),
  );

  router.post(
    '/orders/:id/status',
    json,
    route(async (req, res) => {
      guard(req);
      const id = requireId(req.params.id);
      const { status } = req.body ?? {};
      if (!STATUSES.has(status)) throw new AppError('Noto‘g‘ri holat.');
      const order = await changeOrderStatus(id, status, adminId);
      if (ORDER_TRANSITIONS[status].length === 0) await secrets.hideMessages(order);
      const reached = await announce(order);
      res.json({ order: serializeAdminOrder(order), reached });
    }),
  );

  router.post(
    '/orders/:id/confirm-manual',
    route(async (req, res) => {
      guard(req);
      const id = requireId(req.params.id);
      const current = await getOrder(id);
      if (!isUnpaid(current)) throw new AppError('Bu buyurtma allaqachon tasdiqlangan yoki to‘langan.');
      const order = await changeOrderStatus(id, ORDER_STATUS.CONFIRMED, adminId, { manual: true });
      const reached = await announce(order);
      res.json({ order: serializeAdminOrder(order), reached });
    }),
  );

  router.post(
    '/orders/:id/reject-payment',
    route(async (req, res) => {
      guard(req);
      const order = await rejectPayment(requireId(req.params.id), adminId);
      const reached = await announce(order);
      res.json({ order: serializeAdminOrder(order), reached });
    }),
  );

  router.get(
    '/orders/:id/receipt',
    route(async (req, res) => {
      guard(req);
      const order = await getOrder(requireId(req.params.id));
      const proof = order.paymentProof;
      if (!proof?.fileId) throw new AppError('Bu buyurtmada chek yo‘q.');
      await streamTelegramFile(telegram, proof.fileId, res, proof.kind === 'document' ? 'application/pdf' : 'image/jpeg');
    }),
  );

  // --- Login data: request a code/approval/experiences from the customer, or read a value they sent. ---

  router.post(
    '/orders/:id/request-secret',
    json,
    route(async (req, res) => {
      guard(req);
      const id = requireId(req.params.id);
      const { key } = req.body ?? {};
      if (typeof key !== 'string') throw new AppError('Noto‘g‘ri so‘rov.');
      await secrets.request(id, key);
      res.json({ order: serializeAdminOrder(await getOrder(id)) });
    }),
  );

  router.post(
    '/orders/:id/request-telegram',
    route(async (req, res) => {
      guard(req);
      const id = requireId(req.params.id);
      await secrets.requestTelegramLogin(id);
      res.json({ order: serializeAdminOrder(await getOrder(id)) });
    }),
  );

  router.post(
    '/orders/:id/request-approval',
    route(async (req, res) => {
      guard(req);
      const id = requireId(req.params.id);
      await secrets.requestApproval(id);
      res.json({ order: serializeAdminOrder(await getOrder(id)) });
    }),
  );

  router.post(
    '/orders/:id/request-experiences',
    express.raw({ type: () => true, limit: SCREENSHOT_MAX_BYTES }),
    route(async (req, res) => {
      guard(req);
      const id = requireId(req.params.id);
      const type = (req.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
      if (!IMAGE_TYPES.has(type)) throw new AppError('Faqat rasm (JPG/PNG) yuboring.');
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) throw new AppError('Rasm bo‘sh.');
      // The screenshot is sent to the admin's own chat to obtain a Telegram file_id, then the bot's own
      // requestExperiences forwards it to the customer — exactly as when the admin sends it in the chat.
      let message;
      try {
        message = await telegram.sendPhoto(adminId, { source: req.body }, { caption: '🎮 Experiences skrinshoti (Mini App)' });
      } catch (error) {
        logger.warn('Experience screenshot upload failed', { reason: error.message });
        throw new AppError('Rasmni yuklab bo‘lmadi. Qayta urinib ko‘ring.');
      }
      await secrets.requestExperiences(id, message.photo.at(-1).file_id);
      res.json({ order: serializeAdminOrder(await getOrder(id)) });
    }),
  );

  // Returns the decrypted value to the admin panel over HTTPS (no-store). The view is logged; the value is not.
  router.get(
    '/orders/:id/secret/:key',
    route(async (req, res) => {
      guard(req);
      const revealed = await secrets.peek(requireId(req.params.id), req.params.key);
      res.setHeader('Cache-Control', 'no-store');
      res.json(revealed);
    }),
  );

  // --- Catalog management: categories (games) and products, full CRUD. ---

  // The whole catalog, including inactive categories and products, so the admin can manage everything.
  router.get(
    '/products',
    route(async (req, res) => {
      guard(req);
      const games = await listAllGames();
      const catalog = [];
      for (const game of games) {
        const items = await collectPages((page) => listAllProducts(game.id, page));
        catalog.push({ ...serializeAdminGame(game), products: items.map(serializeAdminProduct) });
      }
      res.json({ games: catalog, meta: catalogMeta() });
    }),
  );

  // Create a product in a category. The required fields are copied from the category's default.
  router.post(
    '/products',
    json,
    route(async (req, res) => {
      guard(req);
      const gameId = requireId(req.body?.gameId);
      const product = await createProduct({ gameId, ...newProductOf(req.body) }, adminId);
      res.json({ product: serializeAdminProduct(product) });
    }),
  );

  // Create a list of products in a category: all of them or none. Registered before /products/:id.
  router.post(
    '/products/list',
    express.json({ limit: '32kb' }),
    route(async (req, res) => {
      guard(req);
      const gameId = requireId(req.body?.gameId);
      const items = req.body?.items;
      if (!Array.isArray(items) || items.length === 0) throw new AppError('Ro‘yxat bo‘sh.');
      if (items.length > MAX_LIST_ITEMS) throw new AppError(`Bir martada ${MAX_LIST_ITEMS} tagacha mahsulot qo‘shing.`);
      const products = await createProducts({ gameId, items: items.map(newProductOf) }, adminId);
      res.json({ products: products.map(serializeAdminProduct) });
    }),
  );

  // Edit a product's text fields (name, amount, type). Price has its own endpoint for the price history.
  router.post(
    '/products/:id',
    json,
    route(async (req, res) => {
      guard(req);
      const id = requireId(req.params.id);
      const updates = {};
      if (req.body?.name !== undefined) updates.name = text(req.body.name, { label: 'Nom', max: 64 });
      if (req.body?.amount !== undefined) updates.amount = text(req.body.amount, { label: 'Miqdor', max: 32 });
      if (req.body?.productType !== undefined) {
        if (!PRODUCT_TYPES.has(req.body.productType)) throw new AppError('Mahsulot turi noto‘g‘ri.');
        updates.productType = req.body.productType;
      }
      for (const [field, value] of Object.entries(updates)) await updateProduct(id, field, value, adminId);
      res.json({ ok: true });
    }),
  );

  router.post(
    '/products/:id/price',
    json,
    route(async (req, res) => {
      guard(req);
      const id = requireId(req.params.id);
      const expectedPrice = Number(req.body?.expectedPrice);
      if (!Number.isInteger(expectedPrice) || expectedPrice < 0) throw new AppError('Joriy narx noto‘g‘ri.');
      const newPrice = priceOf(req.body?.newPrice);
      const product = await changePrice({ productId: id, expectedPrice, newPrice, adminId });
      res.json({ product: serializeAdminProduct(product) });
    }),
  );

  router.delete(
    '/products/:id',
    route(async (req, res) => {
      guard(req);
      await deleteProduct(requireId(req.params.id), adminId);
      res.json({ ok: true });
    }),
  );

  // Upload (or replace) a product's photo. The raw image bytes are stored in the ProductImage collection.
  router.post(
    '/products/:id/image',
    express.raw({ type: () => true, limit: 2 * 1024 * 1024 }),
    route(async (req, res) => {
      guard(req);
      const id = requireId(req.params.id);
      const type = (req.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
      if (!IMAGE_TYPES.has(type)) throw new AppError('Faqat JPG, PNG yoki WEBP rasm yuboring.');
      const product = await setProductImage(id, req.body, type, adminId);
      res.json({ product: serializeAdminProduct(product) });
    }),
  );

  router.delete(
    '/products/:id/image',
    route(async (req, res) => {
      guard(req);
      const product = await deleteProductImage(requireId(req.params.id), adminId);
      res.json({ product: serializeAdminProduct(product) });
    }),
  );

  // Create a category. A new category starts with one required customer field.
  router.post(
    '/games',
    json,
    route(async (req, res) => {
      guard(req);
      const name = text(req.body?.name, { label: 'Nom', max: 64 });
      const emoji = text(req.body?.emoji, { label: 'Emoji', max: 16 });
      const description = String(req.body?.description ?? '').trim().slice(0, 500);
      const requiredField = String(req.body?.requiredField ?? 'delivery_info');
      if (!FIELD_KEYS.has(requiredField)) throw new AppError('Mijoz maydoni noto‘g‘ri.');
      const game = await createGame({ name, emoji, description, requiredField }, adminId);
      res.json({ game: serializeAdminGame(game) });
    }),
  );

  // Reorder categories. The body carries every category id in the new order. Registered before /games/:id.
  router.post(
    '/games/reorder',
    json,
    route(async (req, res) => {
      guard(req);
      const ids = [].concat(req.body?.ids ?? []).map((id) => requireId(id));
      await reorderGames(ids, adminId);
      res.json({ ok: true });
    }),
  );

  // Edit a category's fields (name, emoji, description, active flag, default required field).
  router.post(
    '/games/:id',
    json,
    route(async (req, res) => {
      guard(req);
      const id = requireId(req.params.id);
      const updates = {};
      if (req.body?.name !== undefined) updates.name = text(req.body.name, { label: 'Nom', max: 64 });
      if (req.body?.emoji !== undefined) updates.emoji = text(req.body.emoji, { label: 'Emoji', max: 16 });
      if (req.body?.description !== undefined) updates.description = String(req.body.description).trim().slice(0, 500);
      if (req.body?.isActive !== undefined) updates.isActive = Boolean(req.body.isActive);
      if (req.body?.defaultRequiredFields !== undefined) {
        const fields = [].concat(req.body.defaultRequiredFields).map(String);
        if (fields.length === 0 || !fields.every((key) => FIELD_KEYS.has(key))) throw new AppError('Mijoz maydoni noto‘g‘ri.');
        updates.defaultRequiredFields = fields;
      }
      for (const [field, value] of Object.entries(updates)) await updateGame(id, field, value, adminId);
      res.json({ ok: true });
    }),
  );

  router.delete(
    '/games/:id',
    route(async (req, res) => {
      guard(req);
      await deleteGame(requireId(req.params.id), adminId);
      res.json({ ok: true });
    }),
  );

  router.get(
    '/customers',
    route(async (req, res) => {
      guard(req);
      const page = pageFromQuery(req.query.page);
      const bannedOnly = req.query.banned === '1';
      const [result, banned] = await Promise.all([listCustomers(adminId, page, bannedOnly), countBanned()]);
      res.json({
        customers: result.items.map(({ user, orderCount }) => ({ ...serializeAdminCustomer(user), orderCount })),
        ...pageInfo(result),
        banned,
      });
    }),
  );

  router.get(
    '/customers/:id',
    route(async (req, res) => {
      guard(req);
      const user = await getCustomer(requireId(req.params.id));
      const summary = await getCustomerSummary(user._id);
      res.json({ customer: serializeAdminCustomer(user, summary) });
    }),
  );

  router.post(
    '/customers/:id/ban',
    json,
    route(async (req, res) => {
      guard(req);
      const id = requireId(req.params.id);
      const banned = Boolean(req.body?.banned);
      await setBanned(id, banned, adminId);
      const user = await getCustomer(id);
      res.json({ customer: serializeAdminCustomer(user) });
    }),
  );

  router.get(
    '/broadcast',
    route(async (req, res) => {
      guard(req);
      res.json({ recipients: await broadcaster.countRecipients() });
    }),
  );

  router.post(
    '/broadcast',
    json,
    route(async (req, res) => {
      guard(req);
      const text = String(req.body?.text ?? '').trim();
      if (text.length < 1 || text.length > 4000) throw new AppError('Xabar 1–4000 ta belgidan iborat bo‘lsin.');
      const idempotencyKey = String(req.body?.idempotencyKey ?? '');
      if (!/^[a-f\d]{16,64}$/i.test(idempotencyKey)) throw new AppError('Xabarni qaytadan yuboring.');
      // A source message is created in the admin's own chat, then copied to everyone — the bot's broadcast flow.
      let message;
      try {
        message = await telegram.sendMessage(adminId, text);
      } catch (error) {
        logger.warn('Broadcast source message failed', { reason: error.message });
        throw new AppError('Xabarni tayyorlab bo‘lmadi. Qayta urinib ko‘ring.');
      }
      const broadcast = await broadcaster.start({ fromChatId: adminId, messageId: message.message_id, idempotencyKey });
      res.json({ started: true, total: broadcast.total });
    }),
  );

  return router;
}
