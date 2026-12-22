import { ORDER_STATUS, ORDER_STATUS_LABEL, ORDER_TRANSITIONS } from '../config/constants.js';
import { btn, chunk, pagerRow } from './common.keyboard.js';

export const adminMenuRows = () => [
  [btn('🎮 Kategoriyalar', 'a:g'), btn('📦 Mahsulotlar', 'a:p')],
  [btn('🛒 Buyurtmalar', 'a:o'), btn('👥 Mijozlar', 'a:u:0')],
  [btn('📊 Statistika', 'a:s'), btn('📢 Xabar tarqatish', 'a:b')],
  [btn('📜 Amallar tarixi', 'a:l:0')],
  [btn('🔙 Asosiy menyu', 'm')],
];

export const adminBackRow = () => [btn('⚙️ Admin panel', 'a')];
export const adminPagedRows = (prefix, result) => [...pagerRow(prefix, result), adminBackRow()];
export const cancelFormRow = () => [btn('❌ Bekor qilish', 'af:x')];
export const statisticsRows = () => [[btn('🔄 Yangilash', 'a:s')], adminBackRow()];

export const confirmRows = (label, data, backData) => [[btn(label, data)], [btn('🔙 Yo‘q, orqaga', backData)]];

export const ordersMenuRows = (counts) => {
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  const filters = Object.values(ORDER_STATUS).map((status) =>
    btn(`${ORDER_STATUS_LABEL[status]} (${counts[status] ?? 0})`, `a:o:l:${status}:0`),
  );
  return [[btn(`📋 Barchasi (${total})`, 'a:o:l:all:0')], ...chunk(filters, 2), adminBackRow()];
};

export const orderListRows = (filter, result) => [
  ...result.items.map((order) => [
    btn(
      `${ORDER_STATUS_LABEL[order.status].split(' ')[0]} ${order.orderNumber} · ${order.productNameSnapshot}`,
      `a:o:v:${order.id}`,
    ),
  ]),
  ...pagerRow(`a:o:l:${filter}`, result),
  [btn('🔙 Buyurtmalar', 'a:o'), btn('⚙️ Admin panel', 'a')],
];

const STATUS_ACTION = {
  confirmed: '✅ Tasdiqlash',
  processing: '⚙️ Bajarishni boshlash',
  completed: '🎉 Bajarildi',
  cancelled: '❌ Bekor qilish',
};

/** Final statuses cannot be undone, so they ask for confirmation (a:o:c) instead of applying at once (a:o:s). */
export const adminOrderRows = (order) => [
  ...ORDER_TRANSITIONS[order.status].map((next) => [
    btn(STATUS_ACTION[next], `a:o:${ORDER_TRANSITIONS[next].length === 0 ? 'c' : 's'}:${order.id}:${next}`),
  ]),
  [btn('🔄 Yangilash', `a:o:v:${order.id}`), btn('🛒 Buyurtmalar', 'a:o')],
];

export const broadcastConfirmRows = (token) => [[btn('📢 Yuborish', `af:bc:${token}`)], cancelFormRow()];
