import { CHANNELS } from '../config/channels.js';
import { isApprovalOpen, LOGIN_APPROVAL, missingSecret, requestedSecrets, SECRET_FIELDS } from '../config/secretFields.js';
import { isUnpaid } from '../services/order.service.js';
import { orderEmoji } from '../utils/views.js';
import { btn, mainMenuButton, pagerRow } from './common.keyboard.js';

export function mainMenuRows(botUsername) {
  const share = new URLSearchParams({
    url: `https://t.me/${botUsername}`,
    text: 'FUZZY PAY — o‘yin donatlari, Telegram Stars va Premium do‘koni',
  });
  return [
    [{ ...btn('🛍 Xaridni boshlash', 'c'), style: 'primary' }],
    [btn('👤 Profil', 'u'), btn('📦 Buyurtmalarim', 'h:0')],
    [btn('🧺 Savat', 'k'), { text: '🎁 Do‘stga ulashish', url: `https://t.me/share/url?${share.toString().replaceAll('+', '%20')}` }],
    [btn('📢 Kanallarimiz', 'j')],
    [btn('📜 Qoidalar', 'r'), btn('ℹ️ Biz haqimizda', 'i')],
    [{ ...btn('💬 Qo‘llab-quvvatlash', 's'), style: 'success' }],
  ];
}

export const channelRows = () => [
  ...CHANNELS.map((channel) => [{ text: `📢 @${channel}`, url: `https://t.me/${channel}` }]),
  [mainMenuButton()],
];

export const profileRows = () => [[btn('📦 Buyurtmalarim', 'h:0'), btn('🧺 Savat', 'k')], [mainMenuButton()]];

export const backToMainRows = () => [[mainMenuButton()]];

export const supportRows = (username) => [
  ...(username ? [[{ text: '💬 Adminga yozish', url: `https://t.me/${username}` }]] : []),
  [mainMenuButton()],
];

const orderButton = (order, data) => btn(`${orderEmoji(order)} ${order.orderNumber} · ${order.productNameSnapshot}`, data);

export const historyRows = (result) => [
  ...result.items.map((order) => [orderButton(order, `o:${order.id}`)]),
  ...pagerRow('h', result),
  [mainMenuButton()],
];

export const emptyHistoryRows = () => [[btn('🎮 Donat xizmatlari', 'c')], [mainMenuButton()]];

export const unpaidOrderRows = (orders) => [...orders.map((order) => [orderButton(order, `y:${order.id}`)]), [mainMenuButton()]];

export const paymentRows = (order) => [
  [btn('❌ Buyurtmani bekor qilish', `x:${order.id}`)],
  [btn('📦 Mening buyurtmalarim', 'h:0'), mainMenuButton()],
];

export const cancelOrderRows = (order) => [
  [btn('❌ Ha, bekor qilish', `X:${order.id}`)],
  [btn('💳 Yo‘q, to‘lovga qaytish', `y:${order.id}`)],
];

export const secretRequestRows = (order, key, prefix = '') => [[{ ...btn(`🔑 ${prefix ? `${prefix}: ` : ''}${SECRET_FIELDS[key].label}ni kiritish`, `z:${order.id}:${key}`), style: 'primary' }]];

export const secretInputRows = (order) => [[btn('⏭ Keyinroq', `o:${order.id}`)]];

export const approvalRows = (order) => [
  [{ ...btn('✅ «Approve»ni bosdim', `w:${order.id}:${LOGIN_APPROVAL.APPROVED}`), style: 'success' }],
  [btn('❓ Bunday oyna chiqmadi', `w:${order.id}:${LOGIN_APPROVAL.MISSING}`)],
];

/** Login data the customer should enter now: what is always needed, then what the admin asked for. */
const wantedSecrets = (order) => [...new Set([isUnpaid(order) ? undefined : missingSecret(order), ...requestedSecrets(order)])].filter(Boolean);

export const orderStatusRows = (order) => [
  ...wantedSecrets(order).flatMap((key) => secretRequestRows(order, key)),
  ...(isApprovalOpen(order) ? approvalRows(order) : []),
  ...(isUnpaid(order)
    ? [[btn('💳 To‘lov qilish / chek yuborish', `y:${order.id}`)], [btn('❌ Buyurtmani bekor qilish', `x:${order.id}`)]]
    : []),
  [btn('🔄 Holatni yangilash', `o:${order.id}`)],
  [btn('📦 Mening buyurtmalarim', 'h:0'), mainMenuButton()],
];
