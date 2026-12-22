import { randomBytes } from 'node:crypto';
import { CUSTOMER_FIELDS, parseCustomerField } from '../config/customerFields.js';
import { orderConfirmRows, orderInputRows } from '../keyboards/product.keyboard.js';
import { orderStatusRows } from '../keyboards/user.keyboard.js';
import { buildCustomerInfo, createOrder, findByIdempotencyKey } from '../services/order.service.js';
import { getPurchasable } from '../services/product.service.js';
import { AppError } from '../utils/AppError.js';
import { endConversation, getConversation, setConversation } from '../utils/conversation.js';
import { escapeHTML } from '../utils/escapeHTML.js';
import { formatPrice } from '../utils/formatPrice.js';
import { render } from '../utils/telegram.js';
import { customerOrderText, orderSummary } from '../utils/views.js';
import { showMainMenu } from './start.handler.js';

const FLOW = 'order';

export function registerOrderHandlers(bot, { flows, notifier, paymentProvider }) {
  /** Asks for the next missing answer, or shows the confirmation once everything is known. */
  async function showNextStep(ctx, draft, notice = '') {
    const { product, game } = await getPurchasable(draft.productId);
    const missing = product.requiredFields.find((key) => !draft.answers[key]);
    if (missing) {
      const field = CUSTOMER_FIELDS[missing];
      Object.assign(draft, { step: 'input', field: missing });
      await render(
        ctx,
        `🛒 <b>${escapeHTML(game.name)} — ${escapeHTML(product.name)}</b>
💰 ${formatPrice(product.price)}

${field.prompt}
Namuna: <code>${escapeHTML(field.example)}</code>

🔒 Parol, tiklash kodi yoki SMS-kodni hech qachon yubormang!`,
        orderInputRows(field.offerOwnUsername ? ctx.from.username : null),
      );
      return;
    }
    Object.assign(draft, { step: 'confirm', shownPrice: product.price });
    const summary = orderSummary({
      gameName: game.name,
      productName: product.name,
      amount: product.amount,
      price: product.price,
      customerInfo: buildCustomerInfo(product.requiredFields, draft.answers),
    });
    await render(
      ctx,
      `${notice}📝 <b>Buyurtmani tasdiqlang</b>\n\n${summary}\n\n${paymentProvider.customerNotice}\n\nMa’lumotlar to‘g‘riligini tekshiring.`,
      orderConfirmRows(draft.token),
    );
  }

  async function saveAnswer(ctx, draft, raw) {
    draft.answers[draft.field] = parseCustomerField(draft.field, raw);
    await showNextStep(ctx, draft);
  }

  const showOrder = (ctx, order, title) =>
    render(ctx, `${title}\n\n${customerOrderText(order, paymentProvider)}`, orderStatusRows(order));

  bot.action(/^b:([a-f\d]{24})$/, async (ctx) => {
    const draft = { token: randomBytes(8).toString('hex'), productId: ctx.match[1], answers: {} };
    await showNextStep(ctx, draft);
    setConversation(ctx, FLOW, draft);
  });

  flows.set(FLOW, {
    async handle(ctx, text) {
      const draft = getConversation(ctx, FLOW);
      if (draft.step !== 'input') throw new AppError('Yuqoridagi tugmalar orqali buyurtmani tasdiqlang yoki bekor qiling.');
      await saveAnswer(ctx, draft, text);
    },
  });

  bot.action('f:me', async (ctx) => {
    const draft = getConversation(ctx, FLOW);
    if (draft?.step !== 'input' || !CUSTOMER_FIELDS[draft.field]?.offerOwnUsername) {
      throw new AppError('Bu tugma eskirgan. Buyurtmani qaytadan boshlang.');
    }
    if (!ctx.from.username) throw new AppError('Profilingizda username yo‘q. Username’ni qo‘lda yozing.');
    await saveAnswer(ctx, draft, ctx.from.username);
  });

  bot.action(/^f:edit:([a-f\d]{16})$/, async (ctx) => {
    const draft = getConversation(ctx, FLOW);
    if (draft?.token !== ctx.match[1]) throw new AppError('Bu buyurtma muddati tugagan. Qaytadan boshlang.');
    draft.answers = {};
    await showNextStep(ctx, draft);
  });

  bot.action(/^f:ok:([a-f\d]{16})$/, async (ctx) => {
    const token = ctx.match[1];
    const draft = getConversation(ctx, FLOW);
    if (draft?.token !== token || draft.step !== 'confirm') {
      // A second tap on a confirmation that already went through simply shows the order.
      const existing = await findByIdempotencyKey(ctx.user._id, token);
      if (!existing) throw new AppError('Bu buyurtma muddati tugagan. Qaytadan boshlang.');
      await showOrder(ctx, existing, 'ℹ️ Bu buyurtma avval qabul qilingan.');
      return;
    }

    const result = await createOrder({
      user: ctx.user,
      productId: draft.productId,
      shownPrice: draft.shownPrice,
      answers: draft.answers,
      idempotencyKey: token,
      paymentProvider,
    });
    if (result.priceChanged) {
      await showNextStep(ctx, draft, '⚠️ <b>Narx o‘zgardi!</b> Yangi narxni tekshiring.\n\n');
      return;
    }
    endConversation(ctx);
    if (result.created) await notifier.newOrder(result.order, ctx.user);
    await showOrder(ctx, result.order, '✅ <b>Buyurtmangiz qabul qilindi!</b>\nHolat o‘zgarganda xabar beramiz.');
  });

  bot.action('f:x', async (ctx) => {
    if (getConversation(ctx, FLOW)) {
      endConversation(ctx);
      await ctx.answerCbQuery('❌ Bekor qilindi');
    }
    await showMainMenu(ctx);
  });
}
