import { CHANNELS } from '../config/channels.js';
import { ORDER_STATUS, REVIEW_STATUS } from '../config/constants.js';
import { isApprovalOpen, LOGIN_APPROVAL, missingSecret, requestedSecrets, SECRET_FIELDS } from '../config/secretFields.js';
import { isUnpaid } from '../services/order.service.js';
import { orderEmoji } from '../utils/views.js';
import { btn, mainMenuButton, pagerRow } from './common.keyboard.js';

export function mainMenuRows(botUsername, webAppUrl = null) {
  const share = new URLSearchParams({
    url: `https://t.me/${botUsername}`,
    text: 'FUZZY PAY — o‘yin donatlari, Telegram Stars va Premium do‘koni',
  });
  return [
    ...(webAppUrl ? [[{ text: '🛍 Do‘konni ochish (ilova)', web_app: { url: webAppUrl }, style: 'primary' }]] : []),
    [{ ...btn('🛍 Xaridni boshlash', 'c'), style: 'primary' }],
    [btn('👤 Profil', 'u'), btn('📦 Buyurtmalarim', 'h:0')],
    [btn('🧺 Savat', 'k'), { text: '🎁 Do‘stga ulashish', url: `https://t.me/share/url?${share.toString().replaceAll('+', '%20')}` }],
    [btn('📢 Kanallarimiz', 'j'), btn('⭐ Mijozlar fikri', 'v:0')],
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

/** For codes only: the customer may not have the kind of code the admin asked for. */
export const noCodeRows = (order, key) => {
  const field = SECRET_FIELDS[key];
  return (field.recognizable || field.optional) && requestedSecrets(order).includes(key)
    ? [[btn(field.missingLabel ?? '❓ Kod kelmadi / menda yo‘q', `w:${order.id}:no:${key}`)]]
    : [];
};

export const secretInputRows = (order, key) => [...noCodeRows(order, key), [btn('⏭ Keyinroq', `o:${order.id}`)]];

export const experiencePrompt = '👇 Rasmдаги o‘yinlardan oxirgi 7 kunda <b>o‘zingiz o‘ynagan 3 tasini</b> tanlang:';

/** Pick-3-of-6 toggles under the screenshot; the confirm button appears only at exactly three. */
export const experienceRows = (order) => {
  const selected = order.experienceCheck?.selected ?? [];
  const cell = (n) => btn(`${selected.includes(n) ? '✅ ' : ''}${n}`, `w:${order.id}:xp:${n}`);
  return [
    [1, 2, 3].map(cell),
    [4, 5, 6].map(cell),
    ...(selected.length === 3 ? [[{ ...btn('✅ Tasdiqlash', `w:${order.id}:xpok`), style: 'success' }]] : []),
  ];
};

export const ratingRows = (order) => [
  [5, 4].map((rating) => btn('⭐'.repeat(rating), `e:${order.id}:${rating}`)),
  [3, 2, 1].map((rating) => btn('⭐'.repeat(rating), `e:${order.id}:${rating}`)),
];

export const reviewInputRows = (order, anonymous) => [
  [btn(anonymous ? '👤 Ismim ko‘rinsin' : '🙈 Ismim ko‘rinmasin', 'f:an')],
  [btn('⏭ Fikrsiz tugatish', `o:${order.id}`)],
];

export const publicReviewsRows = (result) => [...pagerRow('v', result), [btn('🛍 Xaridni boshlash', 'c')], [mainMenuButton()]];

const canReview = ({ status, review }) => status === ORDER_STATUS.COMPLETED && (!review || review.status === REVIEW_STATUS.RATED);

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
  ...(canReview(order) ? [[btn(order.review ? '✍️ Fikr yozish' : '⭐ Baholash', `e:${order.id}`)]] : []),
  [btn('🔄 Holatni yangilash', `o:${order.id}`)],
  [btn('📦 Mening buyurtmalarim', 'h:0'), mainMenuButton()],
];
