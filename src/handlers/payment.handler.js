import { missingSecret } from '../config/secretFields.js';
import { cancelOrderRows, orderStatusRows, paymentRows, unpaidOrderRows } from '../keyboards/user.keyboard.js';
import { cancelUnpaidOrder, findOrderByAlbum, getCustomerOrder, isUnpaid, listUnpaidOrders, submitPaymentProof } from '../services/order.service.js';
import { getPaymentDetails } from '../services/payment/index.js';
import { AppError } from '../utils/AppError.js';
import { endConversation, getConversation, setConversation } from '../utils/conversation.js';
import { escapeHTML } from '../utils/escapeHTML.js';
import { formatPrice } from '../utils/formatPrice.js';
import { render } from '../utils/telegram.js';
import { customerOrderText } from '../utils/views.js';
import { askSecret } from './secret.handler.js';
import { t } from '../utils/i18n.js';

const FLOW = 'payment';

/** Shows where to pay and starts waiting for the receipt. Login data the delivery needs is asked first. */
export async function showPayment(ctx, order, title = '') {
  const key = missingSecret(order);
  if (key) {
    await askSecret(ctx, order, key, title);
    return;
  }
  const details = await getPaymentDetails();
  if (!details) throw new AppError(t`To‘lov ma’lumotlari hozircha yo‘q. Adminga yozing.`);
  const lines = details.split('\n').map((line) => `<code>${escapeHTML(line)}</code>`);
  await render(
    ctx,
    title + t`💳 <b>Buyurtma ${order.orderNumber}: to‘lov</b>

Summa: <b>${formatPrice(order.priceSnapshot)}</b>

To‘lov ma’lumotlari:
${lines.join('\n')}

1. Aynan shu summani o‘tkazing.
2. To‘lov cheki rasmini (skrinshot) shu yerga yuboring.

🔒 Karta PIN-kodi, CVV yoki SMS-kodni hech kimga yubormang.`,
    paymentRows(order),
  );
  setConversation(ctx, FLOW, { orderId: order.id });
}

/** The receipt in a message: a photo, or an image/PDF sent as a file. */
function readProof({ photo, document, media_group_id: mediaGroupId }) {
  const album = mediaGroupId && { mediaGroupId };
  if (photo) return { kind: 'photo', fileId: photo.at(-1).file_id, fileUniqueId: photo.at(-1).file_unique_id, ...album };
  if (document && /^(image\/|application\/pdf$)/.test(document.mime_type ?? '')) {
    return { kind: 'document', fileId: document.file_id, fileUniqueId: document.file_unique_id, ...album };
  }
  return null;
}

export function registerPaymentHandlers(bot, { flows, notifier }) {
  async function acceptProof(ctx, orderId, proof) {
    const order = await submitPaymentProof(ctx.user._id, orderId, proof);
    endConversation(ctx);
    await notifier.newOrder(order, ctx.user);
    // Only if the receipt arrived without the conversation, or the login data expired in the meantime.
    const key = missingSecret(order);
    if (key) {
      await askSecret(ctx, order, key, t`✅ <b>Chek qabul qilindi!</b> Oxirgi qadam:\n\n`);
      return;
    }
    await render(ctx, t`✅ <b>Chek qabul qilindi!</b>\n\n${customerOrderText(order)}`, orderStatusRows(order));
  }

  bot.action(/^y:([a-f\d]{24})$/, async (ctx) => {
    const order = await getCustomerOrder(ctx.user._id, ctx.match[1]);
    if (!isUnpaid(order)) throw new AppError(t`Bu buyurtma uchun to‘lov kutilmayapti.`);
    await showPayment(ctx, order);
  });

  flows.set(FLOW, {
    anyMessage: true,
    async handle(ctx) {
      const proof = readProof(ctx.message);
      if (!proof) throw new AppError(t`To‘lov chekining rasmini yuboring (skrinshot yoki PDF).`);
      await acceptProof(ctx, getConversation(ctx, FLOW).orderId, proof);
    },
  });

  // Several pictures sent together arrive as separate messages. All of them belong to the order of the first one,
  // otherwise the second picture would count as the receipt of another unpaid order.
  bot.on('message', async (ctx, next) => {
    const proof = ctx.message.media_group_id ? readProof(ctx.message) : null;
    const order = proof && (await findOrderByAlbum(ctx.user._id, proof.mediaGroupId));
    if (!order) return next();
    await notifier.morePaymentProof(order, proof);
  });

  // Paying can take longer than the conversation lives, so a receipt is also accepted without one.
  bot.on('message', async (ctx, next) => {
    const proof = ctx.session ? null : readProof(ctx.message);
    const orders = proof ? await listUnpaidOrders(ctx.user._id) : [];
    if (orders.length === 0) return next();
    if (orders.length === 1) return acceptProof(ctx, orders[0].id, proof);
    return render(ctx, t`🧾 Bu chek qaysi buyurtma uchun? Buyurtmani tanlang va chekni qayta yuboring.`, unpaidOrderRows(orders));
  });

  bot.action(/^x:([a-f\d]{24})$/, async (ctx) => {
    const order = await getCustomerOrder(ctx.user._id, ctx.match[1]);
    if (!isUnpaid(order)) throw new AppError(t`Bu buyurtmani endi bekor qilib bo‘lmaydi. Adminga yozing.`);
    await render(
      ctx,
      t`❓ <b>${order.orderNumber}</b> bekor qilinsinmi?\n\n⚠️ Pul o‘tkazgan bo‘lsangiz, bekor qilmang, chekni yuboring.`,
      cancelOrderRows(order),
    );
  });

  bot.action(/^X:([a-f\d]{24})$/, async (ctx) => {
    const order = await cancelUnpaidOrder(ctx.user._id, ctx.match[1]);
    await render(ctx, customerOrderText(order), orderStatusRows(order));
  });
}
