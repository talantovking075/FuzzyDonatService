import { CART_LIMITS } from '../config/constants.js';
import { Cart } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { getPurchasable, resolveLines } from './product.service.js';
import { t } from '../utils/i18n.js';

// Updates of one user are handled one after another (see oneAtATime), so read-then-write is safe here.
const load = async (telegramId) =>
  ((await Cart.findOne({ telegramId }))?.items ?? []).map(({ productId, quantity }) => ({ productId: String(productId), quantity }));

const save = (telegramId, items) =>
  items.length > 0
    ? Cart.updateOne({ telegramId }, { $set: { items } }, { upsert: true, runValidators: true })
    : Cart.deleteOne({ telegramId });

/** Current contents with current prices. Products that are no longer sold are dropped and counted in `removed`. */
export async function getCart(telegramId) {
  const items = await load(telegramId);
  const lines = await resolveLines(items);
  const removed = items.length - lines.length;
  if (removed > 0) await save(telegramId, lines.map(({ product, quantity }) => ({ productId: product.id, quantity })));
  return { lines, removed };
}

/** Adds (or with a negative `change` removes) pieces of a product and returns its new quantity. */
export async function changeQuantity(telegramId, productId, change) {
  const items = await load(telegramId);
  let item = items.find((entry) => entry.productId === productId);
  if (change > 0) {
    await getPurchasable(productId);
    if (!item) {
      if (items.length >= CART_LIMITS.products) throw new AppError(t`Savatga ko‘pi bilan ${CART_LIMITS.products} xil mahsulot sig‘adi.`);
      item = { productId, quantity: 0 };
      items.push(item);
    }
    if (item.quantity + change > CART_LIMITS.quantity) throw new AppError(t`Bitta mahsulotdan ko‘pi bilan ${CART_LIMITS.quantity} ta olish mumkin.`);
  }
  if (!item) return 0;
  item.quantity += change;
  await save(telegramId, items.filter((entry) => entry.quantity > 0));
  return Math.max(0, item.quantity);
}

export const clearCart = (telegramId) => Cart.deleteOne({ telegramId });
