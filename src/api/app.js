import express from 'express';
import { setMenuButton } from '../config/bot.js';
import { isDatabaseReady } from '../config/database.js';
import { PAYMENT_STATUS } from '../config/constants.js';
import { LOGIN_APPROVAL } from '../config/secretFields.js';
import {
  cancelUnpaidOrder,
  createOrder,
  getCustomerOrder,
  getCustomerSummary,
  isUnpaid,
  listCustomerOrders,
  submitPaymentProof,
} from '../services/order.service.js';
import { getActiveGame, listActiveGames } from '../services/game.service.js';
import { getProductImage, listActiveProducts } from '../services/product.service.js';
import { getPaymentDetails, getPaymentProvider } from '../services/payment/index.js';
import { registerUser, setLanguage } from '../services/user.service.js';
import { AppError } from '../utils/AppError.js';
import { verifyInitData } from '../utils/initData.js';
import { logger } from '../utils/logger.js';
import { collectPages, pageFromQuery, pageInfo } from '../utils/paginate.js';
import { createAdminRouter } from './admin.js';
import { fieldMeta, serializeGame, serializeOrder } from './serialize.js';
import { inLanguage, LANGUAGES, languageOf, t } from '../utils/i18n.js';

/** Every active product of a category, following the catalog's own pagination. */
const allActiveProducts = (gameId) => collectPages((page) => listActiveProducts(gameId, page));

const RECEIPT_MAX_BYTES = 10 * 1024 * 1024;
const RECEIPT_TYPES = { 'image/jpeg': 'photo', 'image/png': 'photo', 'image/webp': 'photo', 'application/pdf': 'document' };

/** Fixed-window per-user limiter. Keeps the Mini App from being used to flood Telegram or the database. */
function createLimiter() {
  const windows = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of windows) if (entry.resetAt <= now) windows.delete(key);
  }, 60_000).unref();
  return (key, max, windowMs) => {
    const now = Date.now();
    const entry = windows.get(key);
    if (!entry || entry.resetAt <= now) {
      windows.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    if (entry.count >= max) return false;
    entry.count += 1;
    return true;
  };
}

/**
 * The HTTP API behind the Telegram Mini App. Every request is signed by Telegram; the bot token only ever
 * recomputes the signature here and is never sent to the browser. All amounts and answers are re-checked
 * against the database, exactly like the bot's own order flow.
 */
export function createApiRouter({ env, telegram, notifier, secrets, broadcaster }) {
  const router = express.Router();
  const rateLimit = createLimiter();
  const route = (handler) => (req, res, next) => {
    Promise.resolve(inLanguage(req.language, () => handler(req, res, next))).catch((error) => {
      if (error instanceof AppError) return res.status(400).json({ error: error.message });
      logger.error('Mini App request failed', error);
      res.status(500).json({ error: inLanguage(req.language, () => t`Kutilmagan xatolik. Birozdan so‘ng urinib ko‘ring.`) });
    });
  };

  // The Mini App must always see fresh data. Without this, Telegram's in-app WebView caches API GETs such as
  // /catalog, so a product the admin added after the app was opened never showed up in the shop (the bot, which
  // reads MongoDB directly, always showed it). The product-image route below opts its bytes back into caching.
  router.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  router.use((req, res, next) => {
    if (!isDatabaseReady()) return res.status(503).json({ error: 'Server tayyorlanmoqda. Birozdan so‘ng urinib ko‘ring.' });
    next();
  });

  // A product's photo. Public and cacheable on purpose: an <img> tag cannot send the Telegram signature, and a
  // shop photo is not sensitive. Registered before the auth gate. The bytes live in the ProductImage collection.
  router.get(
    '/img/product/:id',
    route(async (req, res) => {
      const image = /^[a-f\d]{24}$/i.test(req.params.id) ? await getProductImage(req.params.id) : null;
      if (!image) return res.status(404).end();
      res.setHeader('Content-Type', image.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
      res.end(image.data);
    }),
  );

  // Authenticates every call: a valid Telegram signature, then the matching customer record.
  router.use(
    route(async (req, res, next) => {
      const tgUser = verifyInitData(req.get('x-telegram-init-data'), env.BOT_TOKEN);
      if (!rateLimit(`r:${tgUser.id}`, 150, 60_000)) throw new AppError('Juda ko‘p so‘rov. Biroz kuting.');
      const user = await registerUser({ id: tgUser.id, username: tgUser.username, first_name: tgUser.first_name, language_code: tgUser.language_code });
      req.language = languageOf(user);
      if (user.bannedAt) throw new AppError(inLanguage(req.language, () => t`Akkauntingiz bloklangan. Admin bilan bog‘laning.`));
      req.user = user;
      req.tgUser = tgUser;
      next();
    }),
  );

  // The admin panel: only reachable by the configured admin; the gate lives inside the admin router.
  const inUzbek = (req, res, next) => {
    req.language = 'uz';
    next();
  };
  if (broadcaster) router.use('/admin', inUzbek, createAdminRouter({ env, route, limit: rateLimit, telegram, notifier, secrets, broadcaster }));

  const write = (req) => {
    if (!rateLimit(`w:${req.tgUser.id}`, 20, 60_000)) throw new AppError(t`Juda tez-tez buyurtma qilyapsiz. Biroz kuting.`);
  };
  // Lighter limit for the interactive login steps (toggling experiences, tapping approve, sending a code).
  const interact = (req) => {
    if (!rateLimit(`a:${req.tgUser.id}`, 60, 60_000)) throw new AppError(t`Juda ko‘p urinish. Biroz kuting.`);
  };

  router.get(
    '/config',
    route((req, res) => {
      res.json({
        shopName: 'FUZZY PAY',
        admin: env.ADMIN_TELEGRAM_ID,
        user: { telegramId: req.user.telegramId, firstName: req.user.firstName, username: req.user.username },
        language: req.language,
      });
    }),
  );

  router.post(
    '/language',
    express.json({ limit: '1kb' }),
    route(async (req, res) => {
      interact(req);
      const { language } = req.body ?? {};
      if (!LANGUAGES.includes(language)) throw new AppError(t`Ma’lumot noto‘g‘ri yuborildi.`);
      await setLanguage(req.user._id, language);
      if (env.WEBAPP_URL) inLanguage(language, () => setMenuButton(telegram, env.WEBAPP_URL, req.user.telegramId)).catch(() => {});
      res.json({ language });
    }),
  );

  router.get(
    '/profile',
    route(async (req, res) => {
      const summary = await getCustomerSummary(req.user._id);
      res.json({ user: { telegramId: req.user.telegramId, firstName: req.user.firstName, username: req.user.username, createdAt: req.user.createdAt }, summary });
    }),
  );

  router.get(
    '/catalog',
    route(async (req, res) => {
      const games = await listActiveGames();
      const catalog = [];
      for (const game of games) {
        const items = await allActiveProducts(game.id);
        if (items.length > 0) catalog.push(serializeGame(game, items));
      }
      const fieldKeys = [...new Set(catalog.flatMap((game) => game.products.flatMap((product) => product.requiredFields)))];
      const fields = Object.fromEntries(fieldKeys.map((key) => [key, fieldMeta(key)]).filter(([, meta]) => meta));
      res.json({ games: catalog, fields });
    }),
  );

  router.get(
    '/games/:id/products',
    route(async (req, res) => {
      const game = await getActiveGame(req.params.id);
      res.json(serializeGame(game, await allActiveProducts(game.id)));
    }),
  );

  router.get(
    '/orders',
    route(async (req, res) => {
      const result = await listCustomerOrders(req.user._id, pageFromQuery(req.query.page));
      res.json({ orders: result.items.map(serializeOrder), ...pageInfo(result) });
    }),
  );

  router.get(
    '/orders/:id',
    route(async (req, res) => {
      const order = await getCustomerOrder(req.user._id, req.params.id);
      res.json({ order: serializeOrder(order), paymentDetails: isUnpaid(order) ? await getPaymentDetails() : null });
    }),
  );

  router.post(
    '/orders',
    express.json({ limit: '32kb' }),
    route(async (req, res) => {
      write(req);
      const { items, answers, idempotencyKey } = req.body ?? {};
      if (!/^[a-f\d]{16,64}$/i.test(idempotencyKey ?? '')) throw new AppError(t`Buyurtmani qaytadan boshlang.`);
      if (!Array.isArray(items) || items.length === 0 || items.length > 10) throw new AppError(t`Savat bo‘sh yoki juda katta.`);
      const clean = items.map((item) => {
        const quantity = Number(item?.quantity);
        const price = Number(item?.price);
        if (!/^[a-f\d]{24}$/i.test(item?.productId ?? '') || !Number.isInteger(quantity) || quantity < 1 || quantity > 20 || !Number.isInteger(price) || price < 1) {
          throw new AppError(t`Savat ma’lumotlari noto‘g‘ri. Savatni qaytadan oching.`);
        }
        return { productId: String(item.productId), quantity, price };
      });

      const shownOffer = clean.map((item) => `${item.productId}:${item.quantity}:${item.price}`).join('|');
      const { order, created, changed } = await createOrder({
        user: req.user,
        items: clean.map(({ productId, quantity }) => ({ productId, quantity })),
        shownOffer,
        answers: answers ?? {},
        idempotencyKey,
        paymentProvider: await getPaymentProvider(),
      });
      if (changed) return res.status(409).json({ changed: true, error: t`Narx yoki mahsulot o‘zgardi. Savatni qaytadan oching.` });

      const needsPayment = order.paymentStatus === PAYMENT_STATUS.AWAITING;
      if (!needsPayment && created) await notifier.newOrder(order, req.user);
      res.json({
        order: serializeOrder(order),
        created,
        needsPayment,
        paymentDetails: needsPayment ? await getPaymentDetails() : null,
      });
    }),
  );

  router.post(
    '/orders/:id/receipt',
    express.raw({ type: () => true, limit: RECEIPT_MAX_BYTES }),
    route(async (req, res) => {
      write(req);
      const kind = RECEIPT_TYPES[(req.get('content-type') ?? '').split(';')[0].trim().toLowerCase()];
      if (!kind) throw new AppError(t`Faqat rasm (JPG/PNG) yoki PDF yuboring.`);
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) throw new AppError(t`Chek fayli bo‘sh.`);

      // Confirm the order is this customer's and still awaiting payment before spending a Telegram upload on it.
      const order = await getCustomerOrder(req.user._id, req.params.id);
      if (!isUnpaid(order)) throw new AppError(t`Bu buyurtma uchun to‘lov kutilmayapti.`);

      const file = { source: req.body };
      const caption = t`🧾 Chek: ${order.orderNumber}`;
      let message;
      try {
        message =
          kind === 'photo'
            ? await telegram.sendPhoto(req.user.telegramId, file, { caption })
            : await telegram.sendDocument(req.user.telegramId, { ...file, filename: 'chek.pdf' }, { caption });
      } catch (error) {
        logger.warn('Mini App receipt upload could not be delivered', { order: order.orderNumber, reason: error.message });
        throw new AppError(t`Chekni yuklab bo‘lmadi. Botni oching va chekni chatga yuboring.`);
      }
      const sent = kind === 'photo' ? message.photo.at(-1) : message.document;
      const proof = { kind, fileId: sent.file_id, fileUniqueId: sent.file_unique_id };
      const updated = await submitPaymentProof(req.user._id, order.id, proof);
      await notifier.newOrder(updated, req.user);
      res.json({ order: serializeOrder(updated) });
    }),
  );

  router.post(
    '/orders/:id/cancel',
    route(async (req, res) => {
      write(req);
      const order = await cancelUnpaidOrder(req.user._id, req.params.id);
      res.json({ order: serializeOrder(order) });
    }),
  );

  // --- Login data (passwords, codes, cloud password). Validated, encrypted and short-lived like the bot's flow.
  router.post(
    '/orders/:id/secret',
    express.json({ limit: '4kb' }),
    route(async (req, res) => {
      write(req);
      const { key, value } = req.body ?? {};
      if (typeof key !== 'string' || typeof value !== 'string') throw new AppError(t`Ma’lumot noto‘g‘ri yuborildi.`);
      // secrets.save re-checks that this order still needs this key and validates the value (throws on a bad one).
      const order = await secrets.save(req.user._id, req.params.id, key, value);
      if (!isUnpaid(order)) await notifier.secretReceived(order, key);
      res.json({ order: serializeOrder(order), paymentDetails: isUnpaid(order) ? await getPaymentDetails() : null });
    }),
  );

  // The customer has no such code / cloud password; the admin is told, as in the bot.
  router.post(
    '/orders/:id/secret-missing',
    express.json({ limit: '2kb' }),
    route(async (req, res) => {
      interact(req);
      const { key } = req.body ?? {};
      if (typeof key !== 'string') throw new AppError(t`Ma’lumot noto‘g‘ri yuborildi.`);
      const order = await secrets.reportMissing(req.user._id, req.params.id, key);
      res.json({ order: serializeOrder(order) });
    }),
  );

  // Roblox phone approval: "I pressed Approve" / "no such window appeared".
  router.post(
    '/orders/:id/approval',
    express.json({ limit: '2kb' }),
    route(async (req, res) => {
      interact(req);
      const { answer } = req.body ?? {};
      if (!Object.values(LOGIN_APPROVAL).includes(answer)) throw new AppError(t`Ma’lumot noto‘g‘ri yuborildi.`);
      const order = await secrets.answerApproval(req.user._id, req.params.id, answer);
      res.json({ order: serializeOrder(order) });
    }),
  );

  // Roblox "which experiences have you played": toggle one of the six, then confirm exactly three.
  router.post(
    '/orders/:id/experience/toggle',
    express.json({ limit: '2kb' }),
    route(async (req, res) => {
      interact(req);
      const n = Number(req.body?.n);
      if (!Number.isInteger(n) || n < 1 || n > 6) throw new AppError(t`Ma’lumot noto‘g‘ri yuborildi.`);
      const order = await secrets.toggleExperience(req.user._id, req.params.id, n);
      res.json({ order: serializeOrder(order) });
    }),
  );

  router.post(
    '/orders/:id/experience/confirm',
    route(async (req, res) => {
      interact(req);
      const order = await secrets.confirmExperience(req.user._id, req.params.id);
      res.json({ order: serializeOrder(order) });
    }),
  );

  // The admin's screenshot for the experience question, streamed through the server so the bot token stays private.
  router.get(
    '/orders/:id/experience-photo',
    route(async (req, res) => {
      const order = await getCustomerOrder(req.user._id, req.params.id);
      const fileId = order.experienceCheck && !order.experienceCheck.answeredAt ? order.experienceCheck.photoFileId : null;
      if (!fileId) throw new AppError(t`Rasm topilmadi.`);
      let link;
      try {
        link = await telegram.getFileLink(fileId);
      } catch (error) {
        logger.warn('Experience photo link could not be fetched', { order: order.orderNumber, reason: error.message });
        throw new AppError(t`Rasmni yuklab bo‘lmadi.`);
      }
      const upstream = await fetch(String(link));
      if (!upstream.ok) throw new AppError(t`Rasmni yuklab bo‘lmadi.`);
      res.setHeader('Content-Type', upstream.headers.get('content-type') ?? 'image/jpeg');
      res.setHeader('Cache-Control', 'no-store');
      const buffer = Buffer.from(await upstream.arrayBuffer());
      res.end(buffer);
    }),
  );

  return router;
}
