import { ORDER_STATUS, ORDER_STATUS_LABEL, PAYMENT_STATUS, PAYMENT_STATUS_LABEL } from '../config/constants.js';
import { acceptsSecrets, canAskApproval, canAskTelegram, hasSecret, LOGIN_APPROVAL, requestedSecrets, SECRET_FIELDS, secretKeysOf } from '../config/secretFields.js';
import { demoProvider } from '../services/payment/demo.provider.js';
import { escapeHTML } from './escapeHTML.js';
import { formatDate } from './formatDate.js';
import { formatPrice } from './formatPrice.js';
import { t } from './i18n.js';

// Message texts that are shared between handlers and notifications.

const customerInfoLines = (customerInfo) =>
  customerInfo.length > 0
    ? customerInfo.map(({ label, value }) => `👤 ${escapeHTML(t(label))}: <code>${escapeHTML(value)}</code>`).join('\n')
    : t`🗑 Akkaunt ma’lumotlari o‘chirilgan`;

// Most names already contain the amount ("60 UC"), and passes have the amount "1".
const amountLabel = ({ productName, amount }) => (amount === '1' || productName.includes(amount) ? '' : ` (${escapeHTML(amount)})`);

const itemLine = ({ gameName, productName, amount, price, quantity }) =>
  `• ${escapeHTML(gameName)} — <b>${escapeHTML(productName)}</b>${amountLabel({ productName, amount })}${
    quantity > 1 ? ` × ${quantity} = ${formatPrice(price * quantity)}` : ` = ${formatPrice(price)}`
  }`;

export const itemsSummary = (items, total) => `${items.map(itemLine).join('\n')}\n\n${t`💰 Jami: <b>${formatPrice(total)}</b>`}`;

export const orderSummary = ({ items, total, customerInfo }) => `${itemsSummary(items, total)}\n${customerInfoLines(customerInfo)}`;

const snapshotSummary = (order) =>
  orderSummary({
    items:
      order.items.length > 0
        ? order.items
        : [{ gameName: order.gameNameSnapshot, productName: order.productNameSnapshot, amount: order.amountSnapshot, price: order.priceSnapshot, quantity: 1 }],
    total: order.priceSnapshot,
    customerInfo: order.customerInfo,
  });

/** Emoji for order lists: unfinished payments stand out from orders that wait for the admin. */
export function orderEmoji({ status, paymentStatus }) {
  if (status === ORDER_STATUS.PENDING) {
    if (paymentStatus === PAYMENT_STATUS.REVIEW) return '🧾';
    if (paymentStatus !== PAYMENT_STATUS.DEMO) return '💳';
  }
  return ORDER_STATUS_LABEL[status].split(' ')[0];
}

export const stars = (rating) => '⭐'.repeat(rating);

export const ratingSummary = ({ average, count }) => (count > 0 ? t`📊 O‘rtacha baho: <b>${average.toFixed(1)}</b> / 5 (${count} ta)` : t`📊 Hali baho yo‘q`);

const reviewBody = (order) => `${stars(order.review.rating)} · ${escapeHTML(order.productNameSnapshot)}\n«${escapeHTML(order.review.text)}»`;

/** What everybody sees. Neither the order number nor the username is shown. */
export function publicReviewText(order) {
  const name = order.review.anonymous ? '' : order.userId?.firstName;
  return `${reviewBody(order)}\n— ${escapeHTML(name || t`Mijoz`)}`;
}

export const adminReviewText = (order) =>
  `💬 <b>Fikr: ${order.orderNumber}</b>\n\n${reviewBody(order)}\n\n🙋 Mijoz: ${order.userId ? userLink(order.userId) : 'noma’lum'}${
    order.review.anonymous ? '\n🙈 Ismi ko‘rsatilmasin degan' : ''
  }`;

const orderFooter = (order) =>
  [
    t`📌 Holat: <b>${t(ORDER_STATUS_LABEL[order.status])}</b>`,
    t`💳 To‘lov: ${t(PAYMENT_STATUS_LABEL[order.paymentStatus])}`,
    t`🕒 Sana: ${formatDate(order.createdAt)}`,
  ].join('\n');

const isMoneyInvolved = ({ paymentStatus }) => [PAYMENT_STATUS.REVIEW, PAYMENT_STATUS.PAID].includes(paymentStatus);

function customerHint(order) {
  if (order.expiredAt) return t`⌛️ To‘lov cheki o‘z vaqtida kelmagani uchun buyurtma bekor bo‘ldi. Pul o‘tkazgan bo‘lsangiz, adminga yozing.`;
  if (order.status === ORDER_STATUS.CANCELLED) return isMoneyInvolved(order) ? t`💬 To‘lovingiz bo‘yicha adminga yozing.` : '';
  if (order.status === ORDER_STATUS.COMPLETED) return t`🔐 Parol bergan bo‘lsangiz, uni endi almashtirib qo‘ying.`;
  if (order.paymentStatus === PAYMENT_STATUS.DEMO) return t(demoProvider.customerNotice);
  if (order.status !== ORDER_STATUS.PENDING) return '';
  return {
    [PAYMENT_STATUS.AWAITING]: t`👉 To‘lovni amalga oshirib, chek rasmini yuboring. 2 kun ichida to‘lanmasa, buyurtma o‘zi bekor bo‘ladi.`,
    [PAYMENT_STATUS.REVIEW]: t`Admin to‘lovni tekshirmoqda. Natija haqida xabar beramiz.`,
    [PAYMENT_STATUS.FAILED]: t`👉 Admin to‘lovni topa olmadi. To‘lovni tekshirib, to‘g‘ri chekni yuboring yoki adminga yozing.`,
  }[order.paymentStatus];
}

export function customerOrderText(order) {
  const hint = customerHint(order);
  return `${t`🧾 <b>Buyurtma ${order.orderNumber}</b>`}\n\n${snapshotSummary(order)}\n\n${orderFooter(order)}${hint ? `\n\n${hint}` : ''}`;
}

export const userLink = (user) =>
  `<a href="tg://user?id=${user.telegramId}">${escapeHTML(user.firstName || 'Foydalanuvchi')}</a>`;

const isMissing = (order, key) => order.secretRequests.some((item) => item.key === key && item.missing);
/** The Roblox codes are alternatives, so only those that are in use are listed. */
const isListed = (order, key) => !SECRET_FIELDS[key].group || hasSecret(order, key) || requestedSecrets(order).includes(key);

function secretState(order, key) {
  if (hasSecret(order, key)) return '✅ keldi';
  if (requestedSecrets(order).includes(key)) return isMissing(order, key) ? '❓ mijozda yo‘q' : '⏳ so‘raldi, kutilmoqda';
  return SECRET_FIELDS[key].automatic ? '— hali yo‘q' : 'kerak bo‘lsa so‘rang';
}

const APPROVAL_STATE = {
  [LOGIN_APPROVAL.APPROVED]: '✅ mijoz «Approve»ni bosdim dedi',
  [LOGIN_APPROVAL.MISSING]: '❓ mijozda oyna chiqmadi',
};

const approvalState = ({ loginApproval }) => APPROVAL_STATE[loginApproval.answer] ?? '⏳ so‘raldi, kutilmoqda';

export function adminOrderText(order, user) {
  const buyer = user
    ? `${userLink(user)}${user.username ? ` (@${escapeHTML(user.username)})` : ''}\n🆔 <code>${user.telegramId}</code>`
    : 'noma’lum';
  let hint = acceptsSecrets(order)
    ? secretKeysOf(order).filter((key) => isListed(order, key)).map((key) => `\n🔑 ${SECRET_FIELDS[key].label}: ${secretState(order, key)}`).join('')
    : '';
  if (canAskApproval(order)) hint += order.loginApproval ? `\n📲 Approve: ${approvalState(order)}` : '\n🛡 Kirishda Roblox tasdiqlash so‘rasa, pastdagi tugmani bosing';
  if (canAskTelegram(order) && secretKeysOf(order).filter((key) => isListed(order, key)).length === 0) hint += '\n🔓 Akkauntga kirib, pastdagi tugma bilan kod va 2-bosqich parolni so‘rang';
  if (order.experienceCheck) hint += `\n🎮 Experiences: ${order.experienceCheck.answeredAt ? `✅ ${order.experienceCheck.selected.join(', ')}` : '⏳ mijoz tanlamoqda'}`;
  if (order.status === ORDER_STATUS.PENDING && order.paymentStatus === PAYMENT_STATUS.REVIEW) {
    hint += '\n\n❗️ Avval bank ilovangizda pul tushganini tekshiring: chek rasmi soxta bo‘lishi mumkin.';
  } else if (order.status === ORDER_STATUS.CANCELLED && isMoneyInvolved(order)) {
    hint += '\n\n↩️ Mijoz pul o‘tkazgan bo‘lsa, uni o‘zingiz qaytaring.';
  }
  return `🧾 <b>Buyurtma ${order.orderNumber}</b>\n\n${snapshotSummary(order)}\n\n🙋 Mijoz: ${buyer}\n\n${orderFooter(order)}${hint}`;
}

const BROADCAST_TITLE = {
  running: '⏳ Tarqatilmoqda',
  completed: '✅ Tarqatma yakunlandi',
  interrupted: '⏸ Tarqatma to‘xtab qoldi',
  failed: '❌ Tarqatma amalga oshmadi: asl xabar topilmadi',
};

export const broadcastResultText = ({ status, total, sent, blocked, failed }) =>
  `📢 <b>${BROADCAST_TITLE[status]}</b>\n\n👥 Jami: ${total}\n✅ Yuborildi: ${sent}\n🚫 Botni bloklagan: ${blocked}\n⚠️ Xato: ${failed}`;
