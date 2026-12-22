import { ORDER_STATUS_LABEL, PAYMENT_STATUS, PAYMENT_STATUS_LABEL } from '../config/constants.js';
import { escapeHTML } from './escapeHTML.js';
import { formatDate } from './formatDate.js';
import { formatPrice } from './formatPrice.js';

// Message texts that are shared between handlers and notifications.

const customerInfoLines = (customerInfo) =>
  customerInfo.map(({ label, value }) => `👤 ${escapeHTML(label)}: <code>${escapeHTML(value)}</code>`).join('\n');

export const orderSummary = ({ gameName, productName, amount, price, customerInfo }) =>
  [
    `🎮 Kategoriya: <b>${escapeHTML(gameName)}</b>`,
    `📦 Mahsulot: <b>${escapeHTML(productName)}</b>`,
    `🔢 Miqdor: <b>${escapeHTML(amount)}</b>`,
    `💰 Narx: <b>${formatPrice(price)}</b>`,
    customerInfoLines(customerInfo),
  ].join('\n');

const snapshotSummary = (order) =>
  orderSummary({
    gameName: order.gameNameSnapshot,
    productName: order.productNameSnapshot,
    amount: order.amountSnapshot,
    price: order.priceSnapshot,
    customerInfo: order.customerInfo,
  });

const orderFooter = (order) =>
  [
    `📌 Holat: <b>${ORDER_STATUS_LABEL[order.status]}</b>`,
    `💳 To‘lov: ${PAYMENT_STATUS_LABEL[order.paymentStatus]}`,
    `🕒 Sana: ${formatDate(order.createdAt)}`,
  ].join('\n');

export function customerOrderText(order, paymentProvider) {
  const notice = order.paymentStatus === PAYMENT_STATUS.DEMO ? `\n\n${paymentProvider.customerNotice}` : '';
  return `🧾 <b>Buyurtma ${order.orderNumber}</b>\n\n${snapshotSummary(order)}\n\n${orderFooter(order)}${notice}`;
}

export const userLink = (user) =>
  `<a href="tg://user?id=${user.telegramId}">${escapeHTML(user.firstName || 'Foydalanuvchi')}</a>`;

export function adminOrderText(order, user) {
  const buyer = user
    ? `${userLink(user)}${user.username ? ` (@${escapeHTML(user.username)})` : ''}\n🆔 <code>${user.telegramId}</code>`
    : 'noma’lum';
  return `🧾 <b>Buyurtma ${order.orderNumber}</b>\n\n${snapshotSummary(order)}\n\n🙋 Mijoz: ${buyer}\n\n${orderFooter(order)}`;
}

const BROADCAST_TITLE = {
  running: '⏳ Tarqatilmoqda',
  completed: '✅ Tarqatma yakunlandi',
  interrupted: '⏸ Tarqatma to‘xtab qoldi',
  failed: '❌ Tarqatma amalga oshmadi: asl xabar topilmadi',
};

export const broadcastResultText = ({ status, total, sent, blocked, failed }) =>
  `📢 <b>${BROADCAST_TITLE[status]}</b>\n\n👥 Jami: ${total}\n✅ Yuborildi: ${sent}\n🚫 Botni bloklagan: ${blocked}\n⚠️ Xato: ${failed}`;
