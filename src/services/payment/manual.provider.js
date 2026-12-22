import { PAYMENT_STATUS } from '../../config/constants.js';

/**
 * The customer transfers money to the shop's card and sends a picture of the receipt. A receipt is only a
 * claim: the order becomes "paid" when the admin has seen the money and confirms it (changeOrderStatus).
 */
export const manualProvider = {
  name: 'manual',
  initialStatus: PAYMENT_STATUS.AWAITING,
  customerNotice: '💳 Tasdiqlaganingizdan so‘ng to‘lov ma’lumotlari ko‘rsatiladi.',
};
