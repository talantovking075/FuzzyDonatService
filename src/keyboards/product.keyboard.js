import { PRODUCT_TYPE_LABEL } from '../config/constants.js';
import { formatPrice } from '../utils/formatPrice.js';
import { btn, mainMenuButton, pagerRow } from './common.keyboard.js';
import { t } from '../utils/i18n.js';

export const productListRows = (gameId, result) => [
  ...result.items.map((product) => [btn(`${product.name} — ${formatPrice(product.price)}`, `p:${product.id}`)]),
  ...pagerRow(`g:${gameId}`, result),
  [btn(t`🧺 Savat`, 'k')],
  [btn(t`🔙 Kategoriyalar`, 'c'), mainMenuButton()],
];

export const productRows = (product, cartSize) => [
  [btn(t`➕ Savatga qo‘shish`, `k:a:${product.id}`)],
  ...(cartSize > 0 ? [[btn(t`🧺 Savatga o‘tish`, 'k')]] : []),
  [btn(t`🔙 Yana tanlash`, `g:${product.gameId}:0`), mainMenuButton()],
];

export const cartRows = (lines) => [
  ...lines.map(({ product, quantity }) => [
    btn('➖', `k:m:${product.id}`),
    btn(`${product.name} × ${quantity}`, `p:${product.id}`),
    btn('➕', `k:p:${product.id}`),
  ]),
  [btn(t`✅ Buyurtma berish`, 'k:go')],
  [btn(t`🎮 Yana tanlash`, 'c'), btn(t`🗑 Tozalash`, 'k:x')],
  [mainMenuButton()],
];

export const emptyCartRows = () => [[btn(t`🎮 Donat xizmatlari`, 'c')], [mainMenuButton()]];

export const orderInputRows = (ownUsername) => [
  ...(ownUsername ? [[btn(t`👤 O‘zimga: @${ownUsername}`, 'f:me')]] : []),
  [btn(t`❌ Bekor qilish`, 'f:x')],
];

export const orderConfirmRows = (token) => [
  [btn(t`✅ Tasdiqlash`, `f:ok:${token}`)],
  [btn(t`📜 Qoidalar`, 'f:r'), btn(t`✏️ Ma’lumotni o‘zgartirish`, `f:edit:${token}`)],
  [btn(t`❌ Bekor qilish`, 'f:x')],
];

export const adminProductGamesRows = (games) => [
  ...games.map((game) => [btn(`${game.isActive ? '' : '🔴 '}${game.emoji} ${game.name}`, `a:p:l:${game.id}:0`)]),
  [btn('⚙️ Admin panel', 'a')],
];

export const adminProductListRows = (gameId, result, unverified) => [
  ...result.items.map((product) => [
    btn(
      `${product.priceVerified ? '' : '⚠️ '}${product.name} — ${formatPrice(product.price)}`,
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
  [btn('🗑 O‘chirish', `a:p:d:${product.id}`)],
  [btn('🔙 Mahsulotlar', `a:p:l:${gameId}:0`)],
];

export const productTypeRows = (prefix, backRow) => [
  Object.entries(PRODUCT_TYPE_LABEL).map(([type, label]) => btn(label, `${prefix}:${type}`)),
  backRow,
];
