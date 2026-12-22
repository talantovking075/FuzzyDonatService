import { ORDER_STATUS_LABEL } from '../config/constants.js';
import { btn, mainMenuButton, pagerRow } from './common.keyboard.js';

export const mainMenuRows = () => [
  [btn('🎮 Donat xizmatlari', 'c')],
  [btn('📦 Mening buyurtmalarim', 'h:0')],
  [btn('📞 Admin bilan aloqa', 's'), btn('ℹ️ Biz haqimizda', 'i')],
];

export const backToMainRows = () => [[mainMenuButton()]];

export const supportRows = (username) => [
  ...(username ? [[{ text: '💬 Adminga yozish', url: `https://t.me/${username}` }]] : []),
  [mainMenuButton()],
];

const statusEmoji = (status) => ORDER_STATUS_LABEL[status].split(' ')[0];

export const historyRows = (result) => [
  ...result.items.map((order) => [
    btn(`${statusEmoji(order.status)} ${order.orderNumber} · ${order.productNameSnapshot}`, `o:${order.id}`),
  ]),
  ...pagerRow('h', result),
  [mainMenuButton()],
];

export const emptyHistoryRows = () => [[btn('🎮 Donat xizmatlari', 'c')], [mainMenuButton()]];

export const orderStatusRows = (order) => [
  [btn('🔄 Holatni yangilash', `o:${order.id}`)],
  [btn('📦 Mening buyurtmalarim', 'h:0'), mainMenuButton()],
];
