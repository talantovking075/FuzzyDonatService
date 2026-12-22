import { PAYMENT_STATUS } from '../../config/constants.js';

/** Accepts orders without taking any money. Active until the admin enters payment details. */
export const demoProvider = {
  name: 'demo',
  initialStatus: PAYMENT_STATUS.DEMO,
  customerNotice: '🧪 <b>DEMO rejim:</b> hozircha bot orqali to‘lov qabul qilinmaydi.',
};
