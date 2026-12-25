import { ORDER_STATUS, ORDER_STATUS_LABEL, ORDER_TRANSITIONS } from '../config/constants.js';
import { adminOrderRows, confirmRows, loginCheckRows, orderListRows, ordersMenuRows } from '../keyboards/admin.keyboard.js';
import { canAskApproval, canAskTelegram } from '../config/secretFields.js';
import { changeOrderStatus, countOrdersByStatus, getOrder, isUnpaid, listOrders, rejectPayment } from '../services/order.service.js';
import { AppError } from '../utils/AppError.js';
import { endConversation, getConversation, setConversation } from '../utils/conversation.js';
import { render } from '../utils/telegram.js';
import { adminOrderText } from '../utils/views.js';

const STATUS = '(confirmed|processing|completed|cancelled)';

const EXPERIENCES_FLOW = 'admin:experiences';

export function registerAdminOrderHandlers(bot, { env, flows, notifier, secrets }) {
  const showOrder = (ctx, order, notice = '') =>
    render(ctx, notice + adminOrderText(order, order.userId), adminOrderRows(order));

  bot.action('a:o', async (ctx) => {
    await render(ctx, '🛒 <b>Buyurtmalar</b>\n\nQaysi buyurtmalarni ko‘rsatay?', ordersMenuRows(await countOrdersByStatus()));
  });

  bot.action(/^a:o:l:(all|pending|confirmed|processing|completed|cancelled):(\d{1,5})$/, async (ctx) => {
    const [, filter, page] = ctx.match;
    const orders = await listOrders(filter === 'all' ? null : filter, Number(page));
    const title = filter === 'all' ? '📋 Barcha buyurtmalar' : ORDER_STATUS_LABEL[filter];
    await render(ctx, `🛒 <b>${title}</b>\n\nJami: ${orders.total}`, orderListRows(filter, orders));
  });

  bot.action(/^a:o:v:([a-f\d]{24})$/, async (ctx) => showOrder(ctx, await getOrder(ctx.match[1])));

  bot.action(new RegExp(`^a:o:c:([a-f\\d]{24}):${STATUS}$`), async (ctx) => {
    const [, id, next] = ctx.match;
    const order = await getOrder(id);
    await render(
      ctx,
      `${adminOrderText(order, order.userId)}\n\n❓ Yangi holat: <b>${ORDER_STATUS_LABEL[next]}</b>. Buni ortga qaytarib bo‘lmaydi. Davom etilsinmi?`,
      confirmRows(`Ha: ${ORDER_STATUS_LABEL[next]}`, `a:o:s:${id}:${next}`, `a:o:v:${id}`),
    );
  });

  bot.action(/^a:o:r:([a-f\d]{24})$/, async (ctx) => {
    const order = await getOrder(ctx.match[1]);
    if (!order.paymentProof?.fileId) throw new AppError('Bu buyurtmada chek yo‘q.');
    if (!(await notifier.paymentProof(order))) throw new AppError('Chekni yuborib bo‘lmadi. Qayta urinib ko‘ring.');
  });

  /** Tells the customer about a change and shows the updated order. */
  async function announce(ctx, order) {
    const reached = await notifier.orderStatusChanged(order);
    if (reached && order.status === ORDER_STATUS.COMPLETED) await notifier.askRating(order);
    await showOrder(ctx, order, reached ? '' : '⚠️ Holat saqlandi, lekin mijozga xabar yetib bormadi.\n\n');
  }

  bot.action(/^a:o:n:([a-f\d]{24})$/, async (ctx) => announce(ctx, await rejectPayment(ctx.match[1], env.ADMIN_TELEGRAM_ID)));

  bot.action(/^a:o:mc:([a-f\d]{24})$/, async (ctx) => {
    const order = await getOrder(ctx.match[1]);
    if (!isUnpaid(order)) throw new AppError('Bu buyurtma allaqachon tasdiqlangan yoki to‘langan.');
    await render(
      ctx,
      `${adminOrderText(order, order.userId)}\n\n🛠 <b>Buyurtma bilan ishlashni boshlaysizmi?</b>\nBuyurtma «Tasdiqlangan» bo‘ladi va kod/parol so‘rash hamda yetkazish tugmalari ochiladi.\n\n⚠️ Mijoz hali chek yubormagan. Shuni «to‘langan» deb belgilaymiz, shuning uchun pul tushganiga ishonch hosil qiling.`,
      confirmRows('🛠 Ha, ishlashni boshlayman', `a:o:MC:${order.id}`, `a:o:v:${order.id}`),
    );
  });

  bot.action(/^a:o:MC:([a-f\d]{24})$/, async (ctx) => {
    await announce(ctx, await changeOrderStatus(ctx.match[1], ORDER_STATUS.CONFIRMED, env.ADMIN_TELEGRAM_ID, { manual: true }));
  });

  bot.action(new RegExp(`^a:o:s:([a-f\\d]{24}):${STATUS}$`), async (ctx) => {
    const [, id, next] = ctx.match;
    const order = await changeOrderStatus(id, next, env.ADMIN_TELEGRAM_ID);
    if (ORDER_TRANSITIONS[next].length === 0) await secrets.hideMessages(order);
    await announce(ctx, order);
  });

  bot.action(/^a:o:k:([a-f\d]{24}):(\w+)$/, (ctx) => secrets.reveal(ctx.match[1], ctx.match[2]));

  bot.action(/^a:o:q:([a-f\d]{24}):(\w+)$/, async (ctx) => {
    const [, id, key] = ctx.match;
    await secrets.request(id, key);
    await ctx.answerCbQuery('📩 Mijozdan so‘raldi. Kelganda xabar beraman.');
    await showOrder(ctx, await getOrder(id));
  });

  bot.action(/^a:o:h:([a-f\d]{24})$/, async (ctx) => {
    const order = await getOrder(ctx.match[1]);
    if (!canAskApproval(order)) throw new AppError('Bu faqat bajarilayotgan Roblox buyurtmasida ishlaydi.');
    await render(
      ctx,
      `🛡 <b>${order.orderNumber}: Roblox nima so‘rayapti?</b>

Kirish ekranida ko‘rganingizni tanlang, mijozga aynan shunga mos yo‘riqnoma boradi.

📲 <b>Approve</b>: mijoz telefonidagi oynani tasdiqlaydi. Muddati o‘tsa, qayta kiring va qayta so‘rang.
📧 <b>Email</b>: ekranda «Email Me a Code» bo‘lsa, avval uni bosing.
🔐 <b>Authenticator</b>: kod 30 soniyada almashadi, shuning uchun kod kelishi bilan darhol kiriting.
🆘 <b>Zaxira kod</b>: boshqa usul ishlamasa. Bir marta ishlaydi.
🎮 <b>Experiences</b>: «Which experiences have you joined» chiqsa — 6 ta o‘yin skrinshotini yuborasiz, mijoz 3 tasini tanlaydi.

🗝 <b>Passkey yoki Security Key</b> so‘rasa, uni masofadan yuborib bo‘lmaydi: ekrandagi boshqa usulni tanlang.
🔑 <b>Parol noto‘g‘ri</b> desa: buyurtmaga qaytib, parol yonidagi «Qayta so‘rash»ni bosing.`,
      loginCheckRows(order),
    );
  });

  bot.action(/^a:o:tg:([a-f\d]{24})$/, async (ctx) => {
    const order = await getOrder(ctx.match[1]);
    if (!canAskTelegram(order)) throw new AppError('Bu faqat bajarilayotgan Telegram buyurtmasida ishlaydi.');
    await secrets.requestTelegramLogin(order.id);
    await ctx.answerCbQuery('📩 Mijozdan kod va parol so‘raldi. Kelganda xabar beraman.');
    await showOrder(ctx, await getOrder(order.id));
  });

  bot.action(/^a:o:xp:([a-f\d]{24})$/, async (ctx) => {
    const order = await getOrder(ctx.match[1]);
    if (!canAskApproval(order)) throw new AppError('Bu faqat bajarilayotgan Roblox buyurtmasida ishlaydi.');
    setConversation(ctx, EXPERIENCES_FLOW, { orderId: order.id });
    await render(
      ctx,
      `🎮 <b>${order.orderNumber}: Experiences tekshiruvi</b>\n\nRoblox ekranidagi <b>6 ta o‘yin</b> ko‘rinib turgan skrinshotni shu yerga <b>rasm</b> qilib yuboring. Men uni mijozga yuboraman, u o‘ynagan 3 tasini belgilaydi.`,
      [[{ text: '❌ Bekor qilish', callback_data: `a:o:v:${order.id}` }]],
    );
  });

  flows.set(EXPERIENCES_FLOW, {
    anyMessage: true,
    async handle(ctx) {
      const { orderId } = getConversation(ctx, EXPERIENCES_FLOW);
      const fileId = ctx.message.photo?.at(-1)?.file_id;
      if (!fileId) throw new AppError('Iltimos, 6 ta o‘yin ko‘rinib turgan skrinshotni <b>rasm</b> sifatida yuboring.');
      await secrets.requestExperiences(orderId, fileId);
      endConversation(ctx);
      await showOrder(ctx, await getOrder(orderId), '📨 Rasm mijozga yuborildi. Mijoz 3 ta o‘yinni tanlaganda xabar beraman.\n\n');
    },
  });

  bot.action(/^a:o:g:([a-f\d]{24})$/, async (ctx) => {
    await secrets.requestApproval(ctx.match[1]);
    await ctx.answerCbQuery('📲 Mijozga yuborildi. Javobi kelganda xabar beraman.');
    await showOrder(ctx, await getOrder(ctx.match[1]));
  });
}
