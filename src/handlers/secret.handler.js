import { acceptsSecrets, LOGIN_APPROVAL, SECRET_FIELDS, secretKeysOf } from '../config/secretFields.js';
import { approvalRows, experiencePrompt, experienceRows, orderStatusRows, secretInputRows, secretRequestRows } from '../keyboards/user.keyboard.js';
import { getCustomerOrder, isUnpaid } from '../services/order.service.js';
import { AppError } from '../utils/AppError.js';
import { endConversation, getConversation, setConversation } from '../utils/conversation.js';
import { render } from '../utils/telegram.js';
import { customerOrderText } from '../utils/views.js';
import { showPayment } from './payment.handler.js';
import { t } from '../utils/i18n.js';

const FLOW = 'secret';
/** While these conversations wait for something else, a requested code is still recognized. */
const SIDE_FLOWS = ['payment', 'review'];

/** Asks the customer for login data. They are told who sees it and what happens to it. */
export async function askSecret(ctx, order, key, title = '') {
  await render(
    ctx,
    title + t`🔑 <b>Buyurtma ${order.orderNumber}</b>

${t(SECRET_FIELDS[key].prompt)}

🔐 Ma’lumot shifrlab saqlanadi, uni faqat admin ko‘radi. Buyurtma tugashi bilan o‘chiriladi, yuborgan xabaringiz ham chatdan o‘chadi.
⚠️ Buyurtma bajarilgach, parolingizni almashtirib qo‘ying.`,
    secretInputRows(order, key),
  );
  setConversation(ctx, FLOW, { orderId: order.id, key });
}

export function registerSecretHandlers(bot, { flows, notifier, secrets }) {
  /** Stores the value and shows the customer what comes next. */
  async function accept(ctx, orderId, key, text) {
    const order = await secrets.save(ctx.user._id, orderId, key, text);
    const title = t`✅ <b>Qabul qilindi va shifrlandi.</b> Xabaringiz chatdan o‘chirildi.\n\n`;
    // A code sent while something else is awaited must not end that conversation.
    if (!SIDE_FLOWS.includes(ctx.session?.flow)) endConversation(ctx);
    if (isUnpaid(order)) {
      // The admin hears about the order once the receipt arrives.
      await showPayment(ctx, order, title);
      return;
    }
    await notifier.secretReceived(order, key);
    await render(ctx, `${title}${customerOrderText(order)}`, orderStatusRows(order));
  }

  bot.action(/^z:([a-f\d]{24}):(\w+)$/, async (ctx) => {
    const [, id, key] = ctx.match;
    const order = await getCustomerOrder(ctx.user._id, id);
    if (!acceptsSecrets(order) || !secretKeysOf(order).includes(key)) throw new AppError(t`Bu buyurtma uchun ma’lumot endi kerak emas.`);
    await askSecret(ctx, order, key);
  });

  flows.set(FLOW, {
    rawText: true, // A password may start with "/".
    async handle(ctx, text) {
      const { orderId, key } = getConversation(ctx, FLOW);
      // Removed from the chat first, even if it turns out to be invalid.
      await ctx.deleteMessage().catch(() => {});
      await accept(ctx, orderId, key, text);
    },
  });

  // Customers often type the requested code right away instead of pressing the button first, or come back after
  // leaving the form.
  bot.on('message', async (ctx, next) => {
    const text = ctx.message.text;
    const flow = ctx.session?.flow;
    if (!text || text.startsWith('/') || (flow && !SIDE_FLOWS.includes(flow))) return next();
    const wanted = await secrets.findRequested(ctx.user._id, text);
    const codes = wanted.filter(({ key }) => SECRET_FIELDS[key].recognizable);
    const candidates = codes.length > 0 ? codes : flow ? [] : wanted;
    if (candidates.length === 0) return next();
    await ctx.deleteMessage().catch(() => {});
    const [{ order, key }] = candidates;
    if (candidates.length > 1) {
      const rows = candidates.flatMap((item) => secretRequestRows(item.order, item.key, item.order.orderNumber));
      return render(ctx, t`🔑 Bu qaysi buyurtma uchun? Tanlang va qayta yuboring. Xabaringiz chatdan o‘chirildi.`, rows);
    }
    // Any text could be a password, so the customer is asked to send it once more on purpose.
    if (!SECRET_FIELDS[key].recognizable) return askSecret(ctx, order, key);
    return accept(ctx, order.id, key, text);
  });

  bot.action(/^w:([a-f\d]{24}):no:(\w+)$/, async (ctx) => {
    const [, id, key] = ctx.match;
    const order = await secrets.reportMissing(ctx.user._id, id, key);
    await render(
      ctx,
      t`📨 <b>Adminga xabar berdik.</b>

U boshqa usulni tanlaydi yoki qayta so‘raydi. Shu orada kodni topsangiz, shu yerga yozing.`,
      orderStatusRows(order),
    );
  });

  // --- Roblox "Which experiences have you joined?": pick 3 of 6
  bot.action(/^w:([a-f\d]{24}):xp:([1-6])$/, async (ctx) => {
    const order = await secrets.toggleExperience(ctx.user._id, ctx.match[1], Number(ctx.match[2]));
    await render(ctx, experiencePrompt(), experienceRows(order));
  });

  bot.action(/^w:([a-f\d]{24}):xpok$/, async (ctx) => {
    const order = await secrets.confirmExperience(ctx.user._id, ctx.match[1]);
    await render(
      ctx,
      t`✅ <b>Rahmat!</b> Tanlovingiz (${order.experienceCheck.selected.join(', ')}) adminga yuborildi.\n\n${customerOrderText(order)}`,
      orderStatusRows(order),
    );
  });

  // --- Approving the login on the customer's phone
  bot.action(new RegExp(`^w:([a-f\\d]{24}):(${Object.values(LOGIN_APPROVAL).join('|')})$`), async (ctx) => {
    const [, id, answer] = ctx.match;
    const order = await secrets.answerApproval(ctx.user._id, id, answer);
    if (answer === LOGIN_APPROVAL.APPROVED) {
      await render(ctx, t`✅ <b>Rahmat! Adminga xabar berdik.</b>\n\n${customerOrderText(order)}`, orderStatusRows(order));
      return;
    }
    await render(
      ctx,
      t`❓ <b>Oyna chiqmadimi?</b>

1. Roblox ilovasini to‘liq yopib, qayta oching.
2. Unda <b>shu buyurtmadagi akkauntga</b> kirganingizni tekshiring.
3. Oyna chiqsa, <b>Approve</b> tugmasini bosing va bu yerga qaytib tasdiqlang.

Adminga ham xabar berdik. U qayta kirib ko‘radi yoki sizdan kod so‘raydi.`,
      [...approvalRows(order).slice(0, 1), ...orderStatusRows(order).slice(-2)],
    );
  });
}
