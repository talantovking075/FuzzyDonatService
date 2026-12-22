import { pathToFileURL } from 'node:url';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { loadEnv } from '../config/env.js';
import { Game, Product, Setting } from '../models/index.js';
import { logger } from '../utils/logger.js';
import { slugify } from '../utils/slugify.js';

// Prices were supplied as screenshots. Every seeded product has priceVerified: false, and the shop owner
// has to confirm it in the admin panel before real sales.
//
// Not included: Standoff 2 "Battle Pass" (standalone). Its price is not confirmed.

/** [amount, price] packages that are named "<amount> <unit>". */
const packs = (unit, rows) => rows.map(([amount, price]) => ({ name: `${amount} ${unit}`, amount: String(amount), price, productType: 'currency' }));
const passes = (rows) => rows.map(([name, price]) => ({ name, amount: '1', price, productType: 'pass' }));

export const CATALOG = [
  {
    name: 'Brawl Stars',
    emoji: '💎',
    description: 'Gems va Brawl Pass',
    requiredFields: ['brawl_player_tag'],
    products: [
      ...packs('Gems', [[30, 16_000], [80, 38_000], [170, 70_000], [360, 140_000], [950, 350_000], [2000, 700_000]]),
      ...passes([['Brawl Pass', 65_000], ['Brawl Pass Plus', 95_000], ['Pro Pass', 170_000]]),
    ],
  },
  {
    name: 'PUBG Mobile',
    emoji: '💰',
    description: 'UC Player ID orqali',
    requiredFields: ['pubg_player_id'],
    products: packs('UC', [
      [60, 13_000], [120, 26_000], [180, 39_000], [325, 62_000], [385, 75_000], [660, 120_000],
      [720, 133_000], [985, 182_000], [1320, 240_000], [1800, 310_000], [2125, 370_000], [2460, 430_000],
      [3850, 580_000], [5650, 890_000], [8100, 1_200_000], [16200, 2_400_000], [24300, 3_600_000], [32400, 4_800_000],
    ]),
  },
  {
    name: 'Standoff 2',
    emoji: '🔫',
    description: 'Gold va Gold Pass',
    requiredFields: ['standoff_player_id'],
    products: [
      ...packs('Gold', [[100, 25_000], [500, 97_000], [1000, 180_000], [3000, 390_000], [6000, 780_000], [9000, 1_150_000]]),
      ...passes([['GOLD PASS', 120_000], ['GOLD PASS +10 LVL', 220_000]]),
    ],
  },
  {
    name: 'Roblox',
    emoji: '👾',
    description: 'Robux',
    requiredFields: ['roblox_username'],
    products: packs('Robux', [
      [40, 10_000], [80, 19_000], [120, 29_000], [160, 39_000], [200, 49_000], ['400/500', 82_000],
      [580, 99_000], [620, 109_000], ['800/1000', 160_000], ['1700/2000', 315_000], ['4500/5250', 782_000], ['10000/11000', 1_639_000],
    ]),
  },
  {
    name: 'Steam',
    emoji: '🎮',
    description: 'Steam hisobini USD’da to‘ldirish',
    requiredFields: ['steam_account'],
    products: packs('USD', [[1, 15_000], [2.5, 37_500], [5, 75_000], [10, 150_000], [15, 225_000], [20, 295_000]]),
  },
  {
    name: 'Telegram Stars',
    emoji: '⭐',
    description: 'Telegram Stars username orqali',
    requiredFields: ['telegram_username'],
    products: packs('Stars', [
      [50, 15_000], [75, 23_000], [100, 28_000], [150, 40_000], [200, 54_000], [250, 67_000],
      [350, 93_000], [500, 128_000], [750, 189_000], [1000, 245_000], [2500, 600_000], [5000, 1_180_000],
    ]),
  },
  {
    name: 'Telegram Premium',
    emoji: '🌟',
    description: 'Telegram Premium obunasi username orqali',
    requiredFields: ['telegram_username'],
    products: [['1 Month', 55_000], ['3 Months', 175_000], ['6 Months', 230_000], ['12 Months', 350_000]].map(
      ([name, price]) => ({ name, amount: name, price, productType: 'subscription' }),
    ),
  },
];

const SETTINGS = {
  about_text:
    'FUZZY PAY — o‘yinlar uchun donat va raqamli mahsulotlar do‘koni.\n\nBrawl Stars, PUBG Mobile, Standoff 2, Roblox, Steam, Telegram Stars va Telegram Premium xizmatlari bir joyda.',
};

/** Adds only what is missing, so it never overwrites changes made by the admin and is safe to repeat. */
export async function seed() {
  let created = 0;
  for (const [index, { products, requiredFields, ...game }] of CATALOG.entries()) {
    const slug = slugify(game.name);
    const gameDoc = await Game.findOneAndUpdate(
      { slug },
      { $setOnInsert: { ...game, defaultRequiredFields: requiredFields, sortOrder: index + 1 } },
      { upsert: true, returnDocument: 'after', runValidators: true },
    );
    // Do not bring products back into a category that the admin deleted.
    if (gameDoc.deletedAt) continue;
    const result = await Product.bulkWrite(
      products.map((product) => ({
        updateOne: {
          filter: { seedKey: `${slug}:${slugify(product.name)}` },
          update: { $setOnInsert: { ...product, gameId: gameDoc._id, requiredFields, priceVerified: false } },
          upsert: true,
        },
      })),
    );
    created += result.upsertedCount;
  }
  for (const [key, value] of Object.entries(SETTINGS)) {
    await Setting.updateOne({ key }, { $setOnInsert: { value } }, { upsert: true });
  }
  return { created, total: CATALOG.reduce((sum, game) => sum + game.products.length, 0) };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    await connectDatabase(loadEnv(['MONGODB_URI']).MONGODB_URI);
    const { created, total } = await seed();
    logger.info(`Seed finished: ${created} of ${total} products added, existing ones were left unchanged`);
  } catch (error) {
    logger.error('Seed failed', error);
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}
