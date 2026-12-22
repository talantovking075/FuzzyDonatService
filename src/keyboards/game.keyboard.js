import { CUSTOMER_FIELDS } from '../config/customerFields.js';
import { btn, chunk, mainMenuButton } from './common.keyboard.js';

export const catalogRows = (games) => [
  ...chunk(games.map((game) => btn(`${game.emoji} ${game.name}`, `g:${game.id}:0`)), 2),
  [mainMenuButton()],
];

export const adminGamesRows = (games) => [
  ...games.map((game) => [
    btn(`${game.isActive ? '🟢' : '🔴'} ${game.sortOrder}. ${game.emoji} ${game.name}`, `a:g:v:${game.id}`),
  ]),
  [btn('➕ Kategoriya qo‘shish', 'a:g:add')],
  [btn('⚙️ Admin panel', 'a')],
];

export const adminGameRows = (game) => [
  [btn('✏️ Nomi', `a:g:e:name:${game.id}`), btn('😀 Emoji', `a:g:e:emoji:${game.id}`)],
  [btn('📝 Tavsif', `a:g:e:description:${game.id}`), btn('🖼 Rasm', `a:g:e:imageUrl:${game.id}`)],
  [btn('🔢 Tartib raqami', `a:g:e:sortOrder:${game.id}`), btn('👤 Mijoz ma’lumoti', `a:g:f:${game.id}`)],
  [game.isActive ? btn('🔴 O‘chirib qo‘yish', `a:g:off:${game.id}`) : btn('🟢 Yoqish', `a:g:on:${game.id}`)],
  [btn('📦 Mahsulotlari', `a:p:l:${game.id}:0`), btn('🗑 O‘chirish', `a:g:d:${game.id}`)],
  [btn('🔙 Kategoriyalar', 'a:g')],
];

/** Choice of the customer information type; `prefix` receives the field key. */
export const customerFieldRows = (prefix, backRow) => [
  ...Object.entries(CUSTOMER_FIELDS).map(([key, field]) => [
    btn(`${field.label} (${field.example})`, `${prefix}:${key}`),
  ]),
  backRow,
];
