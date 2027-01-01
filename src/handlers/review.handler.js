import { REVIEW_CHANNEL } from '../config/channels.js';
import { ORDER_STATUS } from '../config/constants.js';
import { adminReviewListRows, adminReviewRows } from '../keyboards/admin.keyboard.js';
import { orderStatusRows, publicReviewsRows, ratingRows, reviewInputRows } from '../keyboards/user.keyboard.js';
import { getCustomerOrder, getOrder } from '../services/order.service.js';
import { addReviewText, getRating, hideReview, listPublishedReviews, listReviews, publishReview, rateOrder } from '../services/review.service.js';
import { AppError } from '../utils/AppError.js';
import { endConversation, getConversation, setConversation } from '../utils/conversation.js';
import { render } from '../utils/telegram.js';
import { parseText } from '../utils/validateInput.js';
import { adminReviewText, customerOrderText, publicReviewText, ratingSummary, stars } from '../utils/views.js';
import { t } from '../utils/i18n.js';

const FLOW = 'review';
/** The admin hears about these at once, also without a text. */
const LOW_RATING = 3;

export function registerReviewHandlers(bot, { flows, notifier }) {
  // --- What others say
  bot.action(/^v:(\d{1,4})$/, async (ctx) => {
    const [rating, reviews] = await Promise.all([getRating(), listPublishedReviews(Number(ctx.match[1]))]);
    const list = reviews.items.map(publicReviewText).join('\n\n➖➖➖\n\n');
    await render(ctx, `${t`⭐ <b>Mijozlar fikri</b>`}\n${ratingSummary(rating)}\n\n${list || t`Hali fikrlar yo‘q. Birinchi bo‘lib siz yozing!`}`, publicReviewsRows(reviews));
  });

  // --- Rating a completed order
  bot.action(/^e:([a-f\d]{24})$/, async (ctx) => {
    const order = await getCustomerOrder(ctx.user._id, ctx.match[1]);
    if (order.status !== ORDER_STATUS.COMPLETED) throw new AppError(t`Buyurtma bajarilgach baholaysiz.`);
    await render(ctx, t`⭐ <b>Buyurtma ${order.orderNumber}</b>\n\nXizmatimizni baholang 👇`, ratingRows(order));
  });

  const askText = (ctx, order, anonymous) =>
    render(
      ctx,
      t`${stars(order.review.rating)}\n<b>Rahmat, bahoingiz saqlandi!</b>

✍️ Endi ikki og‘iz fikr yozing (500 belgigacha). Yozmasangiz ham bo‘ladi.

📢 Admin tasdiqlasa, fikringiz botda va @${REVIEW_CHANNEL} kanalida <b>${anonymous ? t('ismingizsiz') : t('ismingiz bilan')}</b> chiqadi. Parol, telefon yoki karta raqamini yozmang.`,
      reviewInputRows(order, anonymous),
    );

  bot.action(/^e:([a-f\d]{24}):([1-5])$/, async (ctx) => {
    const previous = (await getCustomerOrder(ctx.user._id, ctx.match[1])).review?.rating;
    const order = await rateOrder(ctx.user._id, ctx.match[1], Number(ctx.match[2]));
    await askText(ctx, order, false);
    if (order.review.rating <= LOW_RATING && order.review.rating !== previous) await notifier.lowRating(order, ctx.user);
    setConversation(ctx, FLOW, { orderId: order.id, anonymous: false });
  });

  bot.action('f:an', async (ctx) => {
    const data = getConversation(ctx, FLOW);
    if (!data) throw new AppError(t`Bu tugma eskirgan.`);
    data.anonymous = !data.anonymous;
    await askText(ctx, await getCustomerOrder(ctx.user._id, data.orderId), data.anonymous);
  });

  flows.set(FLOW, {
    async handle(ctx, text) {
      const { orderId, anonymous } = getConversation(ctx, FLOW);
      const order = await addReviewText(ctx.user._id, orderId, { text: parseText(text, { label: t`Fikr`, min: 3, max: 500 }), anonymous });
      endConversation(ctx);
      await notifier.reviewReceived(await getOrder(order.id));
      await render(ctx, t`✅ <b>Fikringiz uchun rahmat!</b>\n\n${customerOrderText(order)}`, orderStatusRows(order));
    },
  });
}

export function registerAdminReviewHandlers(bot, { env }) {
  const adminId = env.ADMIN_TELEGRAM_ID;

  const showReview = (ctx, order, notice = '') => {
    if (!order.review?.text) throw new AppError('Fikr topilmadi.');
    return render(ctx, notice + adminReviewText(order), adminReviewRows(order));
  };

  bot.action(/^a:w:(\d{1,5})$/, async (ctx) => {
    const [rating, reviews] = await Promise.all([getRating(), listReviews(Number(ctx.match[1]))]);
    await render(ctx, `⭐ <b>Fikrlar</b> (${reviews.total})\n${ratingSummary(rating)}\n\n⏳ yangi · 📢 chiqarilgan · 🙈 yashirilgan`, adminReviewListRows(reviews));
  });

  bot.action(/^a:w:v:([a-f\d]{24})$/, async (ctx) => showReview(ctx, await getOrder(ctx.match[1])));

  bot.action(/^a:w:p:([a-f\d]{24})$/, async (ctx) => {
    const { order, posted } = await publishReview({ telegram: ctx.telegram, botUsername: ctx.me, orderId: ctx.match[1], adminId });
    await showReview(
      ctx,
      order,
      posted
        ? `✅ Botda va @${REVIEW_CHANNEL} kanalida chiqdi.\n\n`
        : `⚠️ Botda chiqdi, lekin kanalga yuborib bo‘lmadi. Botni @${REVIEW_CHANNEL} kanaliga <b>admin</b> qiling (xabar yozish huquqi bilan), keyin yashirib, qayta chiqaring.\n\n`,
    );
  });

  bot.action(/^a:w:h:([a-f\d]{24})$/, async (ctx) => {
    const { order, removed } = await hideReview({ telegram: ctx.telegram, orderId: ctx.match[1], adminId });
    await showReview(ctx, order, removed ? '🙈 Yashirildi.\n\n' : '🙈 Botda yashirildi. Kanaldagi xabarni o‘zingiz o‘chiring.\n\n');
  });
}
