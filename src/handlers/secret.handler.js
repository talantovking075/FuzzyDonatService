import { acceptsSecrets, SECRET_FIELDS, secretKeysOf } from '../config/secretFields.js';
import { orderStatusRows, secretInputRows } from '../keyboards/user.keyboard.js';
import { getCustomerOrder, isUnpaid } from '../services/order.service.js';
import { AppError } from '../utils/AppError.js';
import { endConversation, getConversation, setConversation } from '../utils/conversation.js';
import { render } from '../utils/telegram.js';
import { customerOrderText } from '../utils/views.js';
import { showPayment } from './payment.handler.js';

const FLOW = 'secret';

/** Asks the customer for login data. They are told who sees it and what happens to it. */
export async function askSecret(ctx, order, key, title = '') {
  await render(
    ctx,
    `${title}🔑 <b>Buyurtma ${order.orderNumber}</b>

${SECRET_FIELDS[key].prompt}

🔐 Ma’lumot shifrlab saqlanadi, uni faqat admin ko‘radi. Buyurtma tugashi bilan o‘chiriladi, yuborgan xabaringiz ham chatdan o‘chadi.
⚠️ Buyurtma bajarilgach, parolingizni almashtirib qo‘ying.`,
    secretInputRows(order),
  );
  setConversation(ctx, FLOW, { orderId: order.id, key });
}

export function registerSecretHandlers(bot, { flows, notifier, secrets }) {
  bot.action(/^z:([a-f\d]{24}):(\w+)$/, async (ctx) => {
    const [, id, key] = ctx.match;
    const order = await getCustomerOrder(ctx.user._id, id);
    if (!acceptsSecrets(order) || !secretKeysOf(order).includes(key)) throw new AppError('Bu buyurtma uchun ma’lumot endi kerak emas.');
    await askSecret(ctx, order, key);
  });

  flows.set(FLOW, {
    rawText: true, // A password may start with "/".
    async handle(ctx, text) {
      const { orderId, key } = getConversation(ctx, FLOW);
      // Removed from the chat first, even if it turns out to be invalid.
      await ctx.deleteMessage().catch(() => {});
      const order = await secrets.save(ctx.user._id, orderId, key, text);
      endConversation(ctx);
      if (isUnpaid(order)) {
        // The admin hears about the order once the receipt arrives.
        await showPayment(ctx, order, '✅ <b>Qabul qilindi va shifrlandi.</b> Xabaringiz chatdan o‘chirildi.\n\n');
        return;
      }
      await notifier.secretReceived(order, key);
      await render(ctx, `✅ <b>Qabul qilindi va shifrlandi.</b> Xabaringiz chatdan o‘chirildi.\n\n${customerOrderText(order)}`, orderStatusRows(order));
    },
  });
}
