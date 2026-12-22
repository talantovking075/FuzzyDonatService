import { PRODUCT_TYPE_LABEL } from '../config/constants.js';
import { formatPrice } from '../utils/formatPrice.js';
import { btn, mainMenuButton, pagerRow } from './common.keyboard.js';

export const productListRows = (gameId, result) => [
  ...result.items.map((product) => [btn(`${product.name} — ${formatPrice(product.price)}`, `p:${product.id}`)]),
  ...pagerRow(`g:${gameId}`, result),
  [btn('🧺 Savat', 'k')],
  [btn('🔙 Kategoriyalar', 'c'), mainMenuButton()],
];

export const productRows = (product, cartSize) => [
  [btn('➕ Savatga qo‘shish', `k:a:${product.id}`)],
  ...(cartSize > 0 ? [[btn('🧺 Savatga o‘tish', 'k')]] : []),
  [btn('🔙 Yana tanlash', `g:${product.gameId}:0`), mainMenuButton()],
];

export const cartRows = (lines) => [
  ...lines.map(({ product, quantity }) => [
    btn('➖', `k:m:${product.id}`),
    btn(`${product.name} × ${quantity}`, `p:${product.id}`),
    btn('➕', `k:p:${product.id}`),
  ]),
  [btn('✅ Buyurtma berish', 'k:go')],
  [btn('🎮 Yana tanlash', 'c'), btn('🗑 Tozalash', 'k:x')],
  [mainMenuButton()],
];

export const emptyCartRows = () => [[btn('🎮 Donat xizmatlari', 'c')], [mainMenuButton()]];

export const orderInputRows = (ownUsername) => [
  ...(ownUsername ? [[btn(`👤 O‘zimga: @${ownUsername}`, 'f:me')]] : []),
  [btn('❌ Bekor qilish', 'f:x')],
];

export const orderConfirmRows = (token) => [
  [btn('✅ Tasdiqlash', `f:ok:${token}`)],
  [btn('📜 Qoidalar', 'f:r'), btn('✏️ Ma’lumotni o‘zgartirish', `f:edit:${token}`)],
  [btn('❌ Bekor qilish', 'f:x')],
];

export const adminProductGamesRows = (games) => [
  ...games.map((game) => [btn(`${game.isActive ? '' : '🔴 '}${game.emoji} ${game.name}`, `a:p:l:${game.id}:0`)]),
  [btn('⚙️ Admin panel', 'a')],
];

export const adminProductListRows = (gameId, result, unverified) => [
  ...result.items.map((product) => [
    btn(
      `${product.isActive ? '🟢' : '🔴'}${product.priceVerified ? '' : '⚠️'} ${product.name} — ${formatPrice(product.price)}`,
      `a:p:v:${product.id}`,
    ),
  ]),
  ...pagerRow(`a:p:l:${gameId}`, result),
  ...(unverified > 0 ? [[btn(`✅ Barcha narxlarni tasdiqlash (${unverified})`, `a:p:va:${gameId}`)]] : []),
  [btn('➕ Mahsulot qo‘shish', `a:p:add:${gameId}`)],
  [btn('🔙 Kategoriyalar', 'a:p'), btn('⚙️ Admin panel', 'a')],
];

export const adminProductRows = (product, gameId) => [
  [btn('💰 Narxni o‘zgartirish', `a:p:e:price:${product.id}`)],
  ...(product.priceVerified ? [] : [[btn('✅ Narx to‘g‘ri, tasdiqlash', `a:p:ok:${product.id}`)]]),
  [btn('✏️ Nomi', `a:p:e:name:${product.id}`), btn('🔢 Miqdori', `a:p:e:amount:${product.id}`)],
  [btn('🏷 Turi', `a:p:y:${product.id}`), btn('👤 Mijoz ma’lumoti', `a:p:f:${product.id}`)],
  [btn('📈 Narxlar tarixi', `a:p:h:${product.id}`)],
  [
    product.isActive ? btn('🔴 O‘chirib qo‘yish', `a:p:off:${product.id}`) : btn('🟢 Yoqish', `a:p:on:${product.id}`),
    btn('🗑 O‘chirish', `a:p:d:${product.id}`),
  ],
  [btn('🔙 Mahsulotlar', `a:p:l:${gameId}:0`)],
];

export const productTypeRows = (prefix, backRow) => [
  Object.entries(PRODUCT_TYPE_LABEL).map(([type, label]) => btn(label, `${prefix}:${type}`)),
  backRow,
];
