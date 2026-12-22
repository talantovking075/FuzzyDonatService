import { isUnpaid } from '../services/order.service.js';
import { orderEmoji } from '../utils/views.js';
import { btn, mainMenuButton, pagerRow } from './common.keyboard.js';

export const mainMenuRows = () => [
  [btn('🎮 Donat xizmatlari', 'c')],
  [btn('🧺 Savat', 'k')],
  [btn('📦 Mening buyurtmalarim', 'h:0')],
  [btn('📞 Admin bilan aloqa', 's'), btn('ℹ️ Biz haqimizda', 'i')],
];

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

export const orderStatusRows = (order) => [
  ...(isUnpaid(order)
    ? [[btn('💳 To‘lov qilish / chek yuborish', `y:${order.id}`)], [btn('❌ Buyurtmani bekor qilish', `x:${order.id}`)]]
    : []),
  [btn('🔄 Holatni yangilash', `o:${order.id}`)],
  [btn('📦 Mening buyurtmalarim', 'h:0'), mainMenuButton()],
];
