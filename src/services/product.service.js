import { PRODUCTS_PER_PAGE } from '../config/constants.js';
import { Game, PriceHistory, Product, ProductImage } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { withTransaction } from '../utils/database.js';
import { paginate } from '../utils/paginate.js';
import { logAdminAction } from './admin-log.service.js';
import { t } from '../utils/i18n.js';

const NOT_FOUND = 'Mahsulot topilmadi yoki o‘chirilgan.';
// The price is not here on purpose: it can only change through changePrice().
// Products are always visible: there is no hide/"yashirin" flag to toggle. (deleteProduct still soft-deletes.)
const EDITABLE = ['name', 'amount', 'productType', 'requiredFields'];
const catalogOrder = { productType: 1, price: 1, _id: 1 };

export const listActiveProducts = (gameId, page) =>
  paginate(Product, { gameId, deletedAt: null, isActive: true }, { sort: catalogOrder, page, size: PRODUCTS_PER_PAGE });

export const listAllProducts = (gameId, page) =>
  paginate(Product, { gameId, deletedAt: null }, { sort: catalogOrder, page, size: PRODUCTS_PER_PAGE });

export const countUnverified = (filter = {}) => Product.countDocuments({ ...filter, deletedAt: null, priceVerified: false });

/** The product with its category, only if a customer may buy it right now. */
export async function getPurchasable(id) {
  const product = await Product.findOne({ _id: id, deletedAt: null, isActive: true });
  const game = product && (await Game.findOne({ _id: product.gameId, deletedAt: null, isActive: true }));
  if (!game) throw new AppError(t`Bu mahsulot hozircha sotuvda yo‘q.`);
  return { product, game };
}

/** Turns [{ productId, quantity }] into lines with the current product and category. Skips what is not sold now. */
export async function resolveLines(items) {
  const available = { deletedAt: null, isActive: true };
  const products = await Product.find({ ...available, _id: { $in: items.map((item) => item.productId) } });
  const games = await Game.find({ ...available, _id: { $in: products.map((product) => product.gameId) } });
  return items.flatMap(({ productId, quantity }) => {
    const product = products.find((entry) => entry.id === productId);
    const game = product && games.find((entry) => entry.id === String(product.gameId));
    return game ? [{ product, game, quantity }] : [];
  });
}

export async function getProduct(id) {
  const product = await Product.findOne({ _id: id, deletedAt: null }).populate('gameId');
  if (!product) throw new AppError(NOT_FOUND);
  return product;
}

/** Adds one product to a category inside a transaction, with its AdminLog record. */
async function insertProduct(game, { name, amount, price, productType }, adminId, session) {
  const [product] = await Product.create(
    [{ gameId: game._id, name, amount, price, productType, requiredFields: game.defaultRequiredFields, priceVerified: true }],
    { session },
  );
  await logAdminAction(
    {
      adminId,
      action: 'product.create',
      targetType: 'Product',
      targetId: product.id,
      targetLabel: `${game.name} / ${name}`,
      newValue: { name, amount, price },
    },
    session,
  );
  return product;
}

async function gameForNewProduct(gameId, session) {
  const game = await Game.findOne({ _id: gameId, deletedAt: null }).session(session);
  if (!game) throw new AppError('Kategoriya topilmadi yoki o‘chirilgan.');
  return game;
}

export async function createProduct({ gameId, ...data }, adminId) {
  return withTransaction(async (session) => insertProduct(await gameForNewProduct(gameId, session), data, adminId, session));
}

const nameKey = (name) => name.toLowerCase();

/** Adds a whole list or nothing at all. A name the category already has is refused, so a list sent twice adds nothing twice. */
export async function createProducts({ gameId, items }, adminId) {
  return withTransaction(async (session) => {
    const game = await gameForNewProduct(gameId, session);
    const taken = new Set((await Product.find({ gameId, deletedAt: null }, 'name').session(session)).map((product) => nameKey(product.name)));
    const products = [];
    for (const item of items) {
      if (taken.has(nameKey(item.name))) throw new AppError(`«${item.name}» bu kategoriyada allaqachon bor.`);
      taken.add(nameKey(item.name));
      products.push(await insertProduct(game, item, adminId, session));
    }
    return products;
  });
}

export async function updateProduct(id, field, value, adminId) {
  if (!EDITABLE.includes(field)) throw new Error(`Product.${field} is not editable`);
  return withTransaction(async (session) => {
    const before = await Product.findOneAndUpdate(
      { _id: id, deletedAt: null },
      { $set: { [field]: value } },
      { session, runValidators: true, returnDocument: 'before' },
    );
    if (!before) throw new AppError(NOT_FOUND);
    await logAdminAction(
      {
        adminId,
        action: 'product.update',
        targetType: 'Product',
        targetId: id,
        targetLabel: before.name,
        oldValue: { [field]: before.toObject()[field] },
        newValue: { [field]: value },
      },
      session,
    );
  });
}

/** Updates the price together with its PriceHistory and AdminLog records, or changes nothing at all. */
export async function changePrice({ productId, expectedPrice, newPrice, adminId }) {
  return withTransaction(async (session) => {
    const product = await Product.findOneAndUpdate(
      { _id: productId, deletedAt: null, price: expectedPrice },
      { $set: { price: newPrice, priceVerified: true } },
      { session, runValidators: true, returnDocument: 'after' },
    );
    if (!product) throw new AppError('Mahsulot yoki uning narxi allaqachon o‘zgargan. Qaytadan urinib ko‘ring.');
    await PriceHistory.create([{ productId, oldPrice: expectedPrice, newPrice, adminTelegramId: adminId }], { session });
    await logAdminAction(
      {
        adminId,
        action: 'product.price',
        targetType: 'Product',
        targetId: productId,
        targetLabel: product.name,
        oldValue: expectedPrice,
        newValue: newPrice,
      },
      session,
    );
    return product;
  });
}

export const listPriceHistory = (productId, limit = 10) =>
  PriceHistory.find({ productId }).sort({ changedAt: -1 }).limit(limit);

export async function verifyPrice(id, adminId) {
  const product = await Product.findOneAndUpdate({ _id: id, deletedAt: null }, { $set: { priceVerified: true } });
  if (!product) throw new AppError(NOT_FOUND);
  if (product.priceVerified) return;
  await logAdminAction({
    adminId,
    action: 'product.verify_price',
    targetType: 'Product',
    targetId: id,
    targetLabel: product.name,
    newValue: product.price,
  });
}

export async function verifyAllPrices(gameId, adminId) {
  const game = await Game.findOne({ _id: gameId, deletedAt: null });
  if (!game) throw new AppError('Kategoriya topilmadi yoki o‘chirilgan.');
  const { modifiedCount } = await Product.updateMany(
    { gameId, deletedAt: null, priceVerified: false },
    { $set: { priceVerified: true } },
  );
  if (modifiedCount > 0) {
    await logAdminAction({
      adminId,
      action: 'product.verify_price',
      targetType: 'Game',
      targetId: gameId,
      targetLabel: game.name,
      newValue: { products: modifiedCount },
    });
  }
  return modifiedCount;
}

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
export const MAX_IMAGE_BYTES = 1_500_000;

/** Stores (or replaces) a product's custom photo in its own collection and stamps the product for cache-busting. */
export async function setProductImage(id, data, contentType, adminId) {
  if (!IMAGE_TYPES.has(contentType)) throw new AppError('Faqat JPG, PNG yoki WEBP rasm yuboring.');
  if (!Buffer.isBuffer(data) || data.length === 0) throw new AppError('Rasm bo‘sh.');
  if (data.length > MAX_IMAGE_BYTES) throw new AppError('Rasm hajmi 1.5MB dan oshmasligi kerak.');
  return withTransaction(async (session) => {
    const product = await Product.findOne({ _id: id, deletedAt: null }).session(session);
    if (!product) throw new AppError(NOT_FOUND);
    await ProductImage.findOneAndUpdate({ productId: id }, { $set: { data, contentType } }, { upsert: true, session });
    product.imageUpdatedAt = new Date();
    await product.save({ session });
    await logAdminAction(
      { adminId, action: 'product.image', targetType: 'Product', targetId: id, targetLabel: product.name, newValue: { bytes: data.length } },
      session,
    );
    return product;
  });
}

/** Removes a product's custom photo; the shop falls back to the bundled image or the emoji. */
export async function deleteProductImage(id, adminId) {
  return withTransaction(async (session) => {
    const product = await Product.findOne({ _id: id, deletedAt: null }).session(session);
    if (!product) throw new AppError(NOT_FOUND);
    await ProductImage.deleteOne({ productId: id }, { session });
    product.imageUpdatedAt = null;
    await product.save({ session });
    await logAdminAction(
      { adminId, action: 'product.image_delete', targetType: 'Product', targetId: id, targetLabel: product.name },
      session,
    );
    return product;
  });
}

export const getProductImage = (id) => ProductImage.findOne({ productId: id });

/** Soft deletion: orders keep referring to the product. */
export async function deleteProduct(id, adminId) {
  return withTransaction(async (session) => {
    const product = await Product.findOneAndUpdate(
      { _id: id, deletedAt: null },
      { $set: { isActive: false, deletedAt: new Date() } },
      { session },
    );
    if (!product) throw new AppError(NOT_FOUND);
    await logAdminAction(
      {
        adminId,
        action: 'product.delete',
        targetType: 'Product',
        targetId: id,
        targetLabel: product.name,
        oldValue: { name: product.name, amount: product.amount, price: product.price },
      },
      session,
    );
    return product;
  });
}
