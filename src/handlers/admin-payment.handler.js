import { cancelFormRow, confirmRows, paymentDetailsRows } from '../keyboards/admin.keyboard.js';
import { getPaymentDetails, PAYMENT_DETAILS_KEY } from '../services/payment/index.js';
import { changeSetting } from '../services/setting.service.js';
import { endConversation, setConversation } from '../utils/conversation.js';
import { escapeHTML } from '../utils/escapeHTML.js';
import { render } from '../utils/telegram.js';
import { parsePaymentDetails } from '../utils/validateInput.js';

const FLOW = 'admin:payment';

/** The card customers pay to. Without it the shop runs in DEMO mode. */
export function registerAdminPaymentHandlers(bot, { env, flows }) {
  async function showDetails(ctx, notice = '') {
    const details = await getPaymentDetails();
    const text = details
      ? `Mijozlar shu ma’lumotlar bo‘yicha to‘laydi va chek rasmini yuboradi:\n\n<code>${escapeHTML(details)}</code>`
      : '🧪 Hali kiritilmagan, shuning uchun bot DEMO rejimda: buyurtmalar to‘lovsiz qabul qilinadi.';
    await render(ctx, `${notice}💳 <b>To‘lov ma’lumotlari</b>\n\n${text}`, paymentDetailsRows(Boolean(details)));
  }

  bot.action('a:y', (ctx) => showDetails(ctx));

  bot.action('a:y:e', async (ctx) => {
    await render(
      ctx,
      `💳 Mijozlar ko‘radigan to‘lov ma’lumotlarini bitta xabarda yuboring. Namuna:

<code>8600 0000 0000 0000
Ism Familiya</code>

🔒 PIN-kod, CVV yoki SMS-kod yozmang: bu matnni barcha mijozlar ko‘radi.`,
      [cancelFormRow()],
    );
    setConversation(ctx, FLOW);
  });

  flows.set(FLOW, {
    async handle(ctx, text) {
      await changeSetting(PAYMENT_DETAILS_KEY, parsePaymentDetails(text), env.ADMIN_TELEGRAM_ID);
      endConversation(ctx);
      await showDetails(ctx, '✅ Saqlandi. Raqamni yana bir bor tekshiring!\n\n');
    },
  });

  bot.action('a:y:d', async (ctx) => {
    await render(
      ctx,
      '🗑 To‘lov ma’lumotlari o‘chirilsinmi?\n\nBot DEMO rejimga qaytadi: yangi buyurtmalar to‘lovsiz qabul qilinadi.',
      confirmRows('🗑 Ha, o‘chirish', 'a:y:D', 'a:y'),
    );
  });

  bot.action('a:y:D', async (ctx) => {
    await changeSetting(PAYMENT_DETAILS_KEY, null, env.ADMIN_TELEGRAM_ID);
    await showDetails(ctx, '✅ O‘chirildi.\n\n');
  });
}
