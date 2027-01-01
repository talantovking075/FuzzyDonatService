import { ORDER_STATUS, RECEIPT_MAX_AGE_MS } from '../config/constants.js';
import { LOGIN_APPROVAL, SECRET_FIELDS } from '../config/secretFields.js';
import { adminOrderRows, adminReviewRows, approvalAnsweredRows, secretMissingRows, secretReceivedRows, waitingReceiptRows } from '../keyboards/admin.keyboard.js';
import { approvalRows, experiencePrompt, experienceRows, noCodeRows, orderStatusRows, ratingRows, secretRequestRows } from '../keyboards/user.keyboard.js';
import { createPhoto } from '../utils/photo.js';
import { logger } from '../utils/logger.js';
import { isBlockedByUser, messageOptions } from '../utils/telegram.js';
import { adminOrderText, adminReviewText, customerOrderText, stars, userLink } from '../utils/views.js';
import { findReusedProof, listUnnotifiedOrders, markAdminNotified } from './order.service.js';
import { markBlocked } from './user.service.js';
import { inLanguage, languageOf, t } from '../utils/i18n.js';

const RETRY_INTERVAL_MS = 2 * 60 * 1000;
const approvalPhoto = createPhoto('roblox-approve.jpg');

/** Messages the bot sends on its own. A delivery failure never breaks the action that caused it. */
export function createNotificationService({ telegram, adminId }) {
  let retryTimer = null;

  async function send(chatId, text, rows) {
    try {
      await telegram.sendMessage(chatId, text, messageOptions(rows));
      return true;
    } catch (error) {
      if (isBlockedByUser(error)) await markBlocked(chatId).catch(() => {});
      logger.warn('Notification was not delivered', { chatId, reason: error.message });
      return false;
    }
  }

  /** Sends the receipt on its own, because a caption is too short for a whole order. */
  async function paymentProof(order, { fileId, kind } = order.paymentProof, title = 'To‘lov cheki') {
    const extra = { caption: `🧾 ${title}: ${order.orderNumber}` };
    try {
      if (kind === 'photo') await telegram.sendPhoto(adminId, fileId, extra);
      else await telegram.sendDocument(adminId, fileId, extra);
      return true;
    } catch (error) {
      logger.warn('Receipt was not delivered to the admin', { order: order.orderNumber, reason: error.message });
      return false;
    }
  }

  async function newOrder(order, user) {
    // The admin must hear about the order even if Telegram does not deliver the picture.
    const proofMissing = order.paymentProof?.fileId && !(await paymentProof(order));
    const reused = await findReusedProof(order);
    let warning = proofMissing ? '\n\n⚠️ Chek rasmini yuborib bo‘lmadi. 🧾 «Chekni ko‘rish» tugmasini bosib ko‘ring.' : '';
    warning += reused ? `\n\n🚨 <b>Diqqat:</b> aynan shu chek ${reused.orderNumber} buyurtmada ham yuborilgan!` : '';
    if (order.paymentProof?.submittedAt - order.createdAt > RECEIPT_MAX_AGE_MS) {
      warning += '\n\n⏰ <b>Diqqat:</b> chek buyurtmadan 2 kundan ko‘p vaqt o‘tib yuborildi.';
    }
    const text = `🔔 <b>YANGI BUYURTMA</b>\n\n${adminOrderText(order, user)}${warning}`;
    if (await send(adminId, text, adminOrderRows(order))) await markAdminNotified(order._id);
  }

  const messages = {
    newOrder,
    paymentProof,
    /** Another picture of the album the receipt came in. */
    morePaymentProof: (order, proof) => paymentProof(order, proof, 'Chekning qo‘shimcha rasmi'),
    admin: (text, rows) => send(adminId, text, rows),

    secretReceived: (order, key) =>
      send(adminId, `🔑 <b>${order.orderNumber}</b>: ${SECRET_FIELDS[key].label} keldi.`, secretReceivedRows(order, key)),

    /** Resolves to false if the customer could not be reached, like the next one. */
    secretRequested(order, key, again) {
      const { label, prompt, recognizable } = SECRET_FIELDS[key];
      const problem = again ? t`⚠️ Oldin yuborgan ma’lumotingiz to‘g‘ri kelmadi yoki eskirdi. ` : '';
      const request = recognizable
        ? t`${t(prompt)}\n\nKodni shu yerga yozing 👇`
        : t`Admin buyurtmangizni bajarmoqda va sizdan ${again ? t('yangi ') : ''}<b>${t(label)}</b> kerak. Tugmani bosib kiriting 👇`;
      return send(
        order.userId.telegramId,
        `${t`🔑 <b>Buyurtma ${order.orderNumber}</b>`}\n\n${problem}${request}`,
        [...secretRequestRows(order, key), ...noCodeRows({ id: order.id, status: order.status, secretRequests: [{ key }] }, key)],
      );
    },

    /** Resolves to false if the customer could not be reached. The code and the cloud password are asked together. */
    telegramLoginRequested: (order) =>
      send(
        order.userId.telegramId,
        t`🔐 <b>Buyurtma ${order.orderNumber}</b>

Admin akkauntingizga kirmoqda. Yetkazish uchun 2 narsa kerak:

1️⃣ <b>Kirish kodi</b> — Telegram ilovangizga (yoki SMS orqali) kelgan 5 xonali kod. Uni shu yerga yozsangiz ham bo‘ladi.
2️⃣ <b>2-bosqichli parol</b> — akkauntingizda shunday parol bo‘lsa, tugma orqali yuboring. Bo‘lmasa, «Menda bunday parol yo‘q» tugmasini bosing.

🔐 Hammasi shifrlanadi, faqat admin ko‘radi va buyurtma tugashi bilan o‘chadi.`,
        [
          ...secretRequestRows(order, 'telegram_login_code'),
          ...secretRequestRows(order, 'telegram_cloud_password'),
          ...noCodeRows({ id: order.id, status: order.status, secretRequests: [{ key: 'telegram_cloud_password' }] }, 'telegram_cloud_password'),
          [{ text: t`⏭ Keyinroq`, callback_data: `o:${order.id}` }],
        ],
      ),

    secretMissing: (order, key) =>
      send(adminId, `❓ <b>${order.orderNumber}</b>: mijoz «${SECRET_FIELDS[key].label}» kelmadi yoki menda yo‘q dedi.`, secretMissingRows(order, key)),

    unpaidReminder: (order) =>
      send(
        order.userId.telegramId,
        t`⏰ <b>Buyurtmangiz to‘lovni kutmoqda</b>\n\nTo‘lagan bo‘lsangiz, chek rasmini yuboring. Fikringizdan qaytgan bo‘lsangiz, bekor qiling.\n\n${customerOrderText(order)}`,
        orderStatusRows(order),
      ),

    receiptsWaiting: (orders) =>
      send(adminId, `⏰ <b>${orders.length} ta chek javobingizni kutmoqda</b>\n\nMijozlar pul o‘tkazib, kutib turibdi. Tekshirib, tasdiqlang yoki rad eting 👇`, waitingReceiptRows(orders)),

    askRating: (order) =>
      send(order.userId.telegramId, t`⭐ <b>Xizmatimiz yoqdimi?</b>\n\n${order.orderNumber} buyurtmasini baholang 👇`, ratingRows(order)),

    lowRating: (order, user) =>
      send(adminId, `⚠️ <b>${order.orderNumber}</b> past baholandi: ${stars(order.review.rating)}\n\n🙋 Mijoz: ${userLink(user)}. Nima yoqmaganini so‘rab ko‘ring.`, [
        [{ text: '🛒 Buyurtmani ochish', callback_data: `a:o:v:${order.id}` }],
      ]),

    reviewReceived: (order) => send(adminId, `${order.review.rating <= 3 ? '⚠️ ' : ''}${adminReviewText(order)}`, adminReviewRows(order)),

    /** Resolves to false if the customer could not be reached. Sends the screenshot, then the pick-3 buttons. */
    async experienceRequested(order, photoFileId) {
      const { telegramId } = order.userId;
      try {
        await telegram.sendPhoto(telegramId, photoFileId, {
          caption: t`🎮 <b>Buyurtma ${order.orderNumber}: qaysi o‘yinlarni o‘ynagansiz?</b>\n\nRoblox xavfsizlik uchun so‘rayapti. Rasmda 6 ta o‘yin bor (1–6).`,
          parse_mode: 'HTML',
        });
      } catch (error) {
        if (isBlockedByUser(error)) await markBlocked(telegramId).catch(() => {});
        return false;
      }
      return send(telegramId, experiencePrompt(), experienceRows(order));
    },

    experienceAnswered: (order) =>
      send(
        adminId,
        `🎮 <b>${order.orderNumber}</b>: mijoz o‘ynagan deb <b>${order.experienceCheck.selected.join(', ')}</b> -raqamli o‘yinlarni tanladi. Roblox ekranida shularni belgilang.`,
        [[{ text: '🛒 Buyurtmani ochish', callback_data: `a:o:v:${order.id}` }]],
      ),

    /** Resolves to false if the customer could not be reached. */
    async approvalRequested(order) {
      const { telegramId } = order.userId;
      const text = t`📲 <b>Buyurtma ${order.orderNumber}: kirishni tasdiqlang</b>

Admin hozir buyurtmangizni bajarish uchun Roblox akkauntingizga kiryapti. Telefoningizda <b>Roblox ilovasini oching</b>: «Are you trying to log in to a new device?» degan oyna chiqadi.

1. <b>Approve</b> tugmasini bosing.
2. Shu yerga qaytib, pastdagi yashil tugmani bosing.

🔒 Faqat shu xabardan keyin, hozir chiqqan bitta oynani tasdiqlang. Bot so‘ramagan paytda chiqsa, <b>Deny</b> bosing va parolingizni almashtiring.`;
      try {
        if (await approvalPhoto.send(telegram, telegramId, text, approvalRows(order))) return true;
      } catch {
        await markBlocked(telegramId).catch(() => {});
        return false;
      }
      return send(telegramId, text, approvalRows(order));
    },

    approvalAnswered: (order) =>
      send(
        adminId,
        order.loginApproval.answer === LOGIN_APPROVAL.APPROVED
          ? `✅ <b>${order.orderNumber}</b>: mijoz «Approve»ni bosganini aytdi. Kirishni davom ettiring.`
          : `❓ <b>${order.orderNumber}</b>: mijozning telefonida tasdiqlash oynasi chiqmadi. Qayta kirib ko‘ring yoki boshqa usulni tanlang.`,
        approvalAnsweredRows(order),
      ),

    unbanned: (user) => send(user.telegramId, t`✅ Siz blokdan chiqarildingiz. Botdan yana foydalanishingiz mumkin: /start`),

    orderStatusChanged: (order) =>
      send(
        order.userId.telegramId,
        `${
          order.status === ORDER_STATUS.COMPLETED
            ? t`🎉 <b>Buyurtmangiz bajarildi!</b>\n\n✅ Iltimos, akkauntingizni yoki mahsulotni tekshirib ko‘ring.`
            : t`🔔 <b>Buyurtmangiz holati o‘zgardi</b>`
        }\n\n${customerOrderText(order)}`,
        orderStatusRows(order),
      ),
  };

  // Every message is written in the language of whoever reads it, not of whoever caused it: an order placed by a
  // Russian-speaking customer is announced to the admin in Uzbek, and the other way round.
  const TO_CUSTOMER = ['secretRequested', 'telegramLoginRequested', 'unpaidReminder', 'askRating', 'experienceRequested', 'approvalRequested', 'orderStatusChanged', 'unbanned'];
  for (const [name, message] of Object.entries(messages)) {
    const languageFor = TO_CUSTOMER.includes(name) ? (target) => languageOf(target.userId ?? target) : () => 'uz';
    messages[name] = (...args) => inLanguage(languageFor(args[0]), () => message(...args));
  }

  return {
    ...messages,

    /** Orders whose notification failed or was cut off by a restart. */
    async retryNewOrders(quietMs = 0) {
      for (const order of await listUnnotifiedOrders(quietMs)) await messages.newOrder(order, order.userId);
    },

    /** Keeps trying while the bot runs, so a short Telegram outage does not hide a paid order until the next restart. */
    startRetrying() {
      let busy = false;
      retryTimer = setInterval(async () => {
        if (busy) return;
        busy = true;
        await this.retryNewOrders(RETRY_INTERVAL_MS / 2).catch((error) => logger.error('Orders could not be announced', error));
        busy = false;
      }, RETRY_INTERVAL_MS);
    },
    stopRetrying: () => clearInterval(retryTimer),
  };
}
