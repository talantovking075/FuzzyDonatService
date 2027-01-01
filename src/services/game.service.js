import { randomBytes } from 'node:crypto';
import { Game, Product } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { isDuplicateKey, withTransaction } from '../utils/database.js';
import { slugify } from '../utils/slugify.js';
import { logAdminAction } from './admin-log.service.js';
import { t } from '../utils/i18n.js';

const NOT_FOUND = 'Kategoriya topilmadi yoki o‘chirilgan.';
const EDITABLE = ['name', 'emoji', 'description', 'imageUrl', 'sortOrder', 'defaultRequiredFields', 'isActive'];
const bySortOrder = { sortOrder: 1, _id: 1 };

export const listActiveGames = () => Game.find({ deletedAt: null, isActive: true }).sort(bySortOrder);
export const listAllGames = () => Game.find({ deletedAt: null }).sort(bySortOrder);

export async function getActiveGame(id) {
  const game = await Game.findOne({ _id: id, deletedAt: null, isActive: true });
  if (!game) throw new AppError(t`Bu kategoriya hozircha mavjud emas.`);
  return game;
}

export async function getGame(id) {
  const game = await Game.findOne({ _id: id, deletedAt: null });
  if (!game) throw new AppError(NOT_FOUND);
  return game;
}

export async function createGame({ name, emoji, description, requiredField }, adminId) {
  const last = await Game.findOne({ deletedAt: null }).sort({ sortOrder: -1 });
  const base = slugify(name) || 'category';
  const create = (slug) =>
    withTransaction(async (session) => {
      const [game] = await Game.create(
        [{ name, slug, emoji, description, sortOrder: (last?.sortOrder ?? 0) + 1, defaultRequiredFields: [requiredField] }],
        { session },
      );
      await logAdminAction(
        { adminId, action: 'game.create', targetType: 'Game', targetId: game.id, targetLabel: name, newValue: { name, emoji } },
        session,
      );
      return game;
    });
  try {
    return await create(base);
  } catch (error) {
    // The slug may belong to a deleted category, which still has to keep it.
    if (isDuplicateKey(error, 'slug')) return create(`${base}-${randomBytes(3).toString('hex')}`);
    throw error;
  }
}

export async function updateGame(id, field, value, adminId) {
  if (!EDITABLE.includes(field)) throw new Error(`Game.${field} is not editable`);
  return withTransaction(async (session) => {
    const before = await Game.findOneAndUpdate(
      { _id: id, deletedAt: null },
      { $set: { [field]: value } },
      { session, runValidators: true, returnDocument: 'before' },
    );
    if (!before) throw new AppError(NOT_FOUND);
    await logAdminAction(
      {
        adminId,
        action: 'game.update',
        targetType: 'Game',
        targetId: id,
        targetLabel: before.name,
        oldValue: { [field]: before.toObject()[field] },
        newValue: { [field]: value },
      },
      session,
    );
  });
}

/** Reorders every category at once: the given ids must be exactly the active categories, in the new order. */
export async function reorderGames(ids, adminId) {
  const games = await listAllGames();
  const known = new Set(games.map((game) => game.id));
  const ordered = [...new Set(ids)].filter((id) => known.has(id));
  if (ordered.length !== games.length) throw new AppError('Tartib ro‘yxati noto‘g‘ri.');
  return withTransaction(async (session) => {
    for (let i = 0; i < ordered.length; i += 1) {
      await Game.updateOne({ _id: ordered[i], deletedAt: null }, { $set: { sortOrder: i } }, { session });
    }
    await logAdminAction(
      { adminId, action: 'game.reorder', targetType: 'Game', targetId: ordered[0], targetLabel: 'Katalog tartibi', newValue: { count: ordered.length } },
      session,
    );
  });
}

/** Soft deletion: the category and its products disappear from the shop, existing orders stay intact. */
export async function deleteGame(id, adminId) {
  return withTransaction(async (session) => {
    const deletedAt = new Date();
    const game = await Game.findOneAndUpdate(
      { _id: id, deletedAt: null },
      { $set: { isActive: false, deletedAt } },
      { session },
    );
    if (!game) throw new AppError(NOT_FOUND);
    const products = await Product.updateMany(
      { gameId: id, deletedAt: null },
      { $set: { isActive: false, deletedAt } },
      { session },
    );
    await logAdminAction(
      {
        adminId,
        action: 'game.delete',
        targetType: 'Game',
        targetId: id,
        targetLabel: game.name,
        oldValue: { name: game.name, products: products.modifiedCount },
      },
      session,
    );
    return game;
  });
}
