import { ORDER_STATUS, ORDER_STATUS_LABEL, ORDER_TRANSITIONS, PAYMENT_STATUS, REVIEW_STATUS } from '../config/constants.js';
import { canAskApproval, canAskTelegram, hasSecret, isInWork, LOGIN_APPROVAL, requestedSecrets, ROBLOX_CODES, SECRET_FIELDS, secretKeysOf, TELEGRAM_CODES } from '../config/secretFields.js';
import { isUnpaid } from '../services/order.service.js';
import { orderEmoji } from '../utils/views.js';
import { btn, chunk, pagerRow } from './common.keyboard.js';

export const adminMenuRows = () => [
  [btn('🎮 Kategoriyalar', 'a:g'), btn('📦 Mahsulotlar', 'a:p')],
  [btn('🛒 Buyurtmalar', 'a:o'), btn('👥 Mijozlar', 'a:u:0')],
  [btn('📊 Statistika', 'a:s'), btn('📢 Xabar tarqatish', 'a:b')],
  [btn('💳 To‘lov ma’lumotlari', 'a:y'), btn('📋 Qoidalar', 'a:r')],
  [btn('⭐ Fikrlar', 'a:w:0'), btn('📜 Amallar tarixi', 'a:l:0')],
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
      `${orderEmoji(order)} ${order.orderNumber} · ${order.productNameSnapshot}`,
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

const secretViewButton = (order, key) => btn(`🔑 ${SECRET_FIELDS[key].label}ni ko‘rish`, `a:o:k:${order.id}:${key}`);

export const secretReceivedRows = (order, key) => [
  ...(isInWork(order) ? [[secretViewButton(order, key)]] : []),
  [btn('🛒 Buyurtmani ochish', `a:o:v:${order.id}`)],
];

const askSecretButton = (order, key) => btn(`📩 ${SECRET_FIELDS[key].label} so‘rash`, `a:o:q:${order.id}:${key}`);

const loginCheckButton = (order, label = '🛡 Roblox tasdiqlash so‘rayapti') => btn(label, `a:o:h:${order.id}`);

const telegramLoginButton = (order) =>
  btn(requestedSecrets(order).some((key) => TELEGRAM_CODES.includes(key)) ? '🔁 Kod/parolni qayta so‘rash' : '🔓 Kirdim — kod va parol so‘rash', `a:o:tg:${order.id}`);

/** What Roblox can show after the password. The admin picks what they see, the customer gets matching instructions. */
export const loginCheckRows = (order) => [
  [btn(order.loginApproval ? '🔁 «Approve»ni qayta so‘rash' : '📲 Telefonda «Approve» kutyapti', `a:o:g:${order.id}`)],
  ...ROBLOX_CODES.map((key) => [btn(SECRET_FIELDS[key].choice, `a:o:q:${order.id}:${key}`)]),
  [btn('🎮 6 o‘yindan 3 tasi (Experiences)', `a:o:xp:${order.id}`)],
  [btn('🔙 Buyurtmaga qaytish', `a:o:v:${order.id}`)],
];

export const secretMissingRows = (order, key) => [
  [SECRET_FIELDS[key].group === 'roblox' ? loginCheckButton(order, '🛡 Boshqa usulni tanlash') : btn('🔁 Qayta so‘rash', `a:o:q:${order.id}:${key}`)],
  [btn('🛒 Buyurtmani ochish', `a:o:v:${order.id}`)],
];

export const waitingReceiptRows = (orders) => orders.slice(0, 10).map((order) => [btn(`🧾 ${order.orderNumber} · ${order.productNameSnapshot}`, `a:o:v:${order.id}`)]);

const REVIEW_MARK = { [REVIEW_STATUS.PENDING]: '⏳', [REVIEW_STATUS.PUBLISHED]: '📢', [REVIEW_STATUS.HIDDEN]: '🙈' };

export const adminReviewListRows = (result) => [
  ...result.items.map((order) => [btn(`${REVIEW_MARK[order.review.status]} ${order.review.rating}⭐ ${order.review.text.slice(0, 40)}`, `a:w:v:${order.id}`)]),
  ...pagerRow('a:w', result),
  adminBackRow(),
];

export const adminReviewRows = (order) => [
  ...(order.review.status === REVIEW_STATUS.PUBLISHED ? [] : [[btn('📢 Kanalga chiqarish', `a:w:p:${order.id}`)]]),
  ...(order.review.status === REVIEW_STATUS.HIDDEN ? [] : [[btn('🙈 Yashirish', `a:w:h:${order.id}`)]]),
  [btn('⭐ Barcha fikrlar', 'a:w:0'), btn('🛒 Buyurtma', `a:o:v:${order.id}`)],
];

/** After the customer answered. Without the question on their phone another way is needed. */
export const approvalAnsweredRows = (order) => [
  ...(order.loginApproval.answer === LOGIN_APPROVAL.MISSING ? [[loginCheckButton(order, '🛡 Boshqa usulni tanlash')]] : []),
  [btn('🛒 Buyurtmani ochish', `a:o:v:${order.id}`)],
];

const secretRows = (order) =>
  // The Roblox codes are requested from their own menu.
  secretKeysOf(order).filter((key) => !SECRET_FIELDS[key].group || hasSecret(order, key)).map((key) =>
    hasSecret(order, key)
      ? [secretViewButton(order, key), btn('🔁 Qayta so‘rash', `a:o:q:${order.id}:${key}`)]
      : [askSecretButton(order, key)],
  );

// userId is the customer or, right after the order was placed, only their ID.
const banRow = ({ id, userId }) => {
  if (!userId) return [];
  const target = `${userId._id}:${id}`;
  return [[userId.bannedAt ? btn('✅ Mijozni blokdan chiqarish', `a:c:U:${target}`) : btn('🚫 Mijozni bloklash', `a:c:b:${target}`)]];
};

/** Final statuses cannot be undone, so they ask for confirmation (a:o:c) instead of applying at once (a:o:s). */
export function adminOrderRows(order) {
  const inReview = order.status === ORDER_STATUS.PENDING && order.paymentStatus === PAYMENT_STATUS.REVIEW;
  const actions = ORDER_TRANSITIONS[order.status].filter((next) => next !== ORDER_STATUS.CONFIRMED || !isUnpaid(order));
  const label = (next) => (inReview && next === ORDER_STATUS.CONFIRMED ? '✅ Pul tushdi, tasdiqlash' : STATUS_ACTION[next]);
  return [
    ...actions.map((next) => [btn(label(next), `a:o:${ORDER_TRANSITIONS[next].length === 0 ? 'c' : 's'}:${order.id}:${next}`)]),
    ...(isUnpaid(order) ? [[btn('🛠 Buyurtma bilan ishlash', `a:o:mc:${order.id}`)]] : []),
    ...(isInWork(order) ? secretRows(order) : []),
    ...(canAskApproval(order) ? [[loginCheckButton(order)]] : []),
    ...(canAskTelegram(order) ? [[telegramLoginButton(order)]] : []),
    ...(inReview ? [[btn('⚠️ Pul tushmagan', `a:o:n:${order.id}`)]] : []),
    ...(order.paymentProof?.fileId ? [[btn('🧾 Chekni ko‘rish', `a:o:r:${order.id}`)]] : []),
    ...banRow(order),
    [btn('🔄 Yangilash', `a:o:v:${order.id}`), btn('🛒 Buyurtmalar', 'a:o')],
  ];
}

export const customerListRows = (result, { bannedOnly, banned }) => [
  ...chunk(
    result.items.map(({ user }) => btn(`${user.bannedAt ? '🚫' : '👤'} ${user.firstName || user.telegramId}`, `a:c:v:${user.id}`)),
    2,
  ),
  ...pagerRow(bannedOnly ? 'a:u:b' : 'a:u', result),
  [bannedOnly ? btn('👥 Barcha mijozlar', 'a:u:0') : btn(`🚫 Bloklanganlar (${banned})`, 'a:u:b:0')],
  adminBackRow(),
];

export const customerRows = (user, orderId) => {
  const target = orderId ? `${user.id}:${orderId}` : user.id;
  return [
    [user.bannedAt ? btn('✅ Blokdan chiqarish', `a:c:U:${target}`) : btn('🚫 Bloklash', `a:c:b:${target}`)],
    [orderId ? btn('🛒 Buyurtmaga qaytish', `a:o:v:${orderId}`) : btn('👥 Mijozlar', 'a:u:0'), ...adminBackRow()],
  ];
};

export const banConfirmRows = (user, orderId) =>
  orderId
    ? confirmRows('Ha, bloklansin', `a:c:B:${user.id}:${orderId}`, `a:o:v:${orderId}`)
    : confirmRows('Ha, bloklansin', `a:c:B:${user.id}`, `a:c:v:${user.id}`);

export const adminRulesRows = () => [[btn('✏️ O‘zgartirish', 'a:r:e')], adminBackRow()];

export const paymentDetailsRows = (exists) => [
  [btn(exists ? '✏️ O‘zgartirish' : '➕ Kiritish', 'a:y:e'), ...(exists ? [btn('🗑 O‘chirish', 'a:y:d')] : [])],
  adminBackRow(),
];

export const broadcastConfirmRows = (token) => [[btn('📢 Yuborish', `af:bc:${token}`)], cancelFormRow()];
