import { randomBytes } from 'node:crypto';
import { CUSTOMER_FIELDS, parseCustomerField } from '../config/customerFields.js';
import { PAYMENT_STATUS } from '../config/constants.js';
import { missingSecret } from '../config/secretFields.js';
import { orderConfirmRows, orderInputRows } from '../keyboards/product.keyboard.js';
import { orderStatusRows } from '../keyboards/user.keyboard.js';
import { clearCart, getCart } from '../services/cart.service.js';
import {
  buildCustomerInfo,
  createOrder,
  findByIdempotencyKey,
  getOrderLines,
  offerOf,
  requiredFieldsOf,
  toOrderItems,
  totalOf,
} from '../services/order.service.js';
import { getPaymentProvider } from '../services/payment/index.js';
import { AppError } from '../utils/AppError.js';
import { endConversation, getConversation, setConversation } from '../utils/conversation.js';
import { escapeHTML } from '../utils/escapeHTML.js';
import { render } from '../utils/telegram.js';
import { customerOrderText, itemsSummary, orderSummary } from '../utils/views.js';
import { showPayment } from './payment.handler.js';
import { askSecret } from './secret.handler.js';
import { showMainMenu } from './start.handler.js';
import { t } from '../utils/i18n.js';

const FLOW = 'checkout';

export function registerOrderHandlers(bot, { flows, notifier }) {
  /** Asks for the next missing answer, or shows the confirmation once everything is known. */
  async function showNextStep(ctx, draft, notice = '') {
    const lines = await getOrderLines(draft.items);
    const items = toOrderItems(lines);
    const total = totalOf(items);
    const requiredFields = requiredFieldsOf(lines);
    const missing = requiredFields.find((key) => !draft.answers[key]);
    if (missing) {
      const field = CUSTOMER_FIELDS[missing];
      Object.assign(draft, { step: 'input', field: missing });
      await render(
        ctx,
        t`🛒 <b>Buyurtma</b>

${itemsSummary(items, total)}

${t(field.prompt)}
Namuna: <code>${escapeHTML(field.example)}</code>

🔒 Bu yerga parol yoki kod yozmang, faqat so‘ralgan ma’lumotni yuboring.`,
        orderInputRows(field.offerOwnUsername ? ctx.from.username : null),
      );
      return;
    }
    Object.assign(draft, { step: 'confirm', shownOffer: offerOf(lines) });
    const summary = orderSummary({ items, total, customerInfo: buildCustomerInfo(requiredFields, draft.answers) });
    const { customerNotice } = await getPaymentProvider();
    await render(
      ctx,
      notice + t`📝 <b>Buyurtmani tasdiqlang</b>\n\n${summary}\n\n${t(customerNotice)}\n\nMa’lumotlar to‘g‘riligini tekshiring. Tasdiqlash orqali 📜 <b>Qoidalar</b>ga rozilik bildirasiz.`,
      orderConfirmRows(draft.token),
    );
  }

  async function saveAnswer(ctx, draft, raw) {
    draft.answers[draft.field] = parseCustomerField(draft.field, raw);
    await showNextStep(ctx, draft);
  }

  const showOrder = (ctx, order, title) => render(ctx, `${title}\n\n${customerOrderText(order)}`, orderStatusRows(order));

  bot.action('k:go', async (ctx) => {
    const { lines } = await getCart(ctx.from.id);
    if (lines.length === 0) throw new AppError(t`Savat bo‘sh. Avval mahsulot tanlang.`);
    const draft = {
      token: randomBytes(8).toString('hex'),
      items: lines.map(({ product, quantity }) => ({ productId: product.id, quantity })),
      answers: {},
    };
    await showNextStep(ctx, draft);
    setConversation(ctx, FLOW, draft);
  });

  flows.set(FLOW, {
    async handle(ctx, text) {
      const draft = getConversation(ctx, FLOW);
      if (draft.step !== 'input') throw new AppError(t`Yuqoridagi tugmalar orqali buyurtmani tasdiqlang yoki bekor qiling.`);
      await saveAnswer(ctx, draft, text);
    },
  });

  bot.action('f:me', async (ctx) => {
    const draft = getConversation(ctx, FLOW);
    if (draft?.step !== 'input' || !CUSTOMER_FIELDS[draft.field]?.offerOwnUsername) {
      throw new AppError(t`Bu tugma eskirgan. Buyurtmani qaytadan boshlang.`);
    }
    if (!ctx.from.username) throw new AppError(t`Profilingizda username yo‘q. Username’ni qo‘lda yozing.`);
    await saveAnswer(ctx, draft, ctx.from.username);
  });

  bot.action(/^f:edit:([a-f\d]{16})$/, async (ctx) => {
    const draft = getConversation(ctx, FLOW);
    if (draft?.token !== ctx.match[1]) throw new AppError(t`Bu buyurtma muddati tugagan. Qaytadan boshlang.`);
    draft.answers = {};
    await showNextStep(ctx, draft);
  });

  bot.action(/^f:ok:([a-f\d]{16})$/, async (ctx) => {
    const token = ctx.match[1];
    const draft = getConversation(ctx, FLOW);
    if (draft?.token !== token || draft.step !== 'confirm') {
      // A second tap on a confirmation that already went through simply shows the order again.
      const existing = await findByIdempotencyKey(ctx.user._id, token);
      if (!existing) throw new AppError(t`Bu buyurtma muddati tugagan. Qaytadan boshlang.`);
      if (existing.paymentStatus === PAYMENT_STATUS.AWAITING && getConversation(ctx, 'payment')) return;
      if (getConversation(ctx, 'secret')) return;
      await showOrder(ctx, existing, t`ℹ️ Bu buyurtma avval qabul qilingan.`);
      return;
    }

    const { order, created, changed } = await createOrder({
      user: ctx.user,
      items: draft.items,
      shownOffer: draft.shownOffer,
      answers: draft.answers,
      idempotencyKey: token,
      paymentProvider: await getPaymentProvider(),
    });
    if (changed) {
      await showNextStep(ctx, draft, t`⚠️ <b>Narx o‘zgardi!</b> Yangi narxni tekshiring.\n\n`);
      return;
    }
    endConversation(ctx);
    await clearCart(ctx.from.id);
    if (order.paymentStatus === PAYMENT_STATUS.AWAITING) {
      await showPayment(ctx, order, t`✅ <b>Buyurtma yaratildi.</b>\n\n`);
      return;
    }
    if (created) await notifier.newOrder(order, ctx.user);
    const key = missingSecret(order);
    if (key) {
      await askSecret(ctx, order, key, t`✅ <b>Buyurtmangiz qabul qilindi!</b> Oxirgi qadam:\n\n`);
      return;
    }
    await showOrder(ctx, order, t`✅ <b>Buyurtmangiz qabul qilindi!</b>\nHolat o‘zgarganda xabar beramiz.`);
  });

  bot.action('f:x', async (ctx) => {
    if (getConversation(ctx, FLOW)) {
      endConversation(ctx);
      await ctx.answerCbQuery(t`❌ Bekor qilindi. Mahsulotlar savatda qoldi.`);
    }
    await showMainMenu(ctx);
  });
}
