import { randomBytes } from 'node:crypto';
import { PRODUCT_TYPE_LABEL } from '../config/constants.js';
import { CUSTOMER_FIELDS } from '../config/customerFields.js';
import { cancelFormRow, confirmRows } from '../keyboards/admin.keyboard.js';
import { btn } from '../keyboards/common.keyboard.js';
import { customerFieldRows } from '../keyboards/game.keyboard.js';
import { adminProductGamesRows, adminProductListRows, adminProductRows, productTypeRows } from '../keyboards/product.keyboard.js';
import { getGame, listAllGames } from '../services/game.service.js';
import * as products from '../services/product.service.js';
import { AppError } from '../utils/AppError.js';
import { endConversation, getConversation, setConversation } from '../utils/conversation.js';
import { escapeHTML } from '../utils/escapeHTML.js';
import { formatDate } from '../utils/formatDate.js';
import { formatPrice } from '../utils/formatPrice.js';
import { render } from '../utils/telegram.js';
import { parsePrice, parseText } from '../utils/validateInput.js';

const ADD = 'admin:product:add';
const EDIT = 'admin:product:edit';
const PRICE = 'admin:product:price';

const EDIT_FIELDS = {
  name: { prompt: 'Yangi nomni yuboring, masalan: 60 UC', parse: (raw) => parseText(raw, { label: 'Nom', max: 64 }) },
  amount: { prompt: 'Yangi miqdorni yuboring, masalan: 60', parse: (raw) => parseText(raw, { label: 'Miqdor', max: 32 }) },
};

export function registerAdminProductHandlers(bot, { env, flows }) {
  const adminId = env.ADMIN_TELEGRAM_ID;

  async function showList(ctx, gameId, page = 0, notice = '') {
    const game = await getGame(gameId);
    const result = await products.listAllProducts(game._id, page);
    const unverified = await products.countUnverified({ gameId: game._id });
    const legend = unverified > 0 ? '\n⚠️ — narxi hali tekshirilmagan' : '';
    await render(
      ctx,
      `${notice}📦 <b>${escapeHTML(game.name)}</b>: ${result.total} ta mahsulot${legend}`,
      adminProductListRows(game.id, result, unverified),
    );
  }

  async function showProduct(ctx, id, notice = '') {
    const product = await products.getProduct(id);
    const fields = product.requiredFields.map((key) => CUSTOMER_FIELDS[key].label).join(', ');
    await render(
      ctx,
      `${notice}📦 <b>${escapeHTML(product.name)}</b>

🎮 Kategoriya: ${escapeHTML(product.gameId.name)}
🔢 Miqdor: ${escapeHTML(product.amount)}
💰 Narx: <b>${formatPrice(product.price)}</b> ${product.priceVerified ? '✅' : '\n⚠️ Narx skrinshotdan olingan, hali tekshirilmagan'}
🏷 Turi: ${PRODUCT_TYPE_LABEL[product.productType]}
👤 Mijoz ma’lumoti: ${escapeHTML(fields)}
📌 Holat: ${product.isActive ? '🟢 Faol' : '🔴 Nofaol'}`,
      adminProductRows(product, product.gameId.id),
    );
  }

  bot.action('a:p', async (ctx) => {
    await render(ctx, '📦 <b>Mahsulotlar</b>\n\nKategoriyani tanlang 👇', adminProductGamesRows(await listAllGames()));
  });

  bot.action(/^a:p:l:([a-f\d]{24}):(\d{1,4})$/, (ctx) => showList(ctx, ctx.match[1], Number(ctx.match[2])));
  bot.action(/^a:p:v:([a-f\d]{24})$/, (ctx) => showProduct(ctx, ctx.match[1]));

  bot.action(/^a:p:(on|off):([a-f\d]{24})$/, async (ctx) => {
    await products.updateProduct(ctx.match[2], 'isActive', ctx.match[1] === 'on', adminId);
    await showProduct(ctx, ctx.match[2]);
  });

  // --- Customer information and type
  bot.action(/^a:p:f:([a-f\d]{24})$/, async (ctx) => {
    const id = ctx.match[1];
    await products.getProduct(id);
    await render(ctx, '👤 Mijozdan qanday ma’lumot so‘ralsin?', customerFieldRows(`a:p:F:${id}`, [btn('🔙 Orqaga', `a:p:v:${id}`)]));
  });

  bot.action(/^a:p:F:([a-f\d]{24}):(\w+)$/, async (ctx) => {
    const [, id, key] = ctx.match;
    if (!Object.hasOwn(CUSTOMER_FIELDS, key)) throw new AppError('Noma’lum ma’lumot turi.');
    await products.updateProduct(id, 'requiredFields', [key], adminId);
    await showProduct(ctx, id, '✅ Saqlandi\n\n');
  });

  bot.action(/^a:p:y:([a-f\d]{24})$/, async (ctx) => {
    const id = ctx.match[1];
    await products.getProduct(id);
    await render(ctx, '🏷 Mahsulot turini tanlang:', productTypeRows(`a:p:Y:${id}`, [btn('🔙 Orqaga', `a:p:v:${id}`)]));
  });

  bot.action(/^a:p:Y:([a-f\d]{24}):(\w+)$/, async (ctx) => {
    const [, id, type] = ctx.match;
    if (!Object.hasOwn(PRODUCT_TYPE_LABEL, type)) throw new AppError('Noma’lum mahsulot turi.');
    await products.updateProduct(id, 'productType', type, adminId);
    await showProduct(ctx, id, '✅ Saqlandi\n\n');
  });

  // --- Price: show current -> ask new -> confirm -> save
  bot.action(/^a:p:e:price:([a-f\d]{24})$/, async (ctx) => {
    const product = await products.getProduct(ctx.match[1]);
    await render(
      ctx,
      `💰 <b>${escapeHTML(product.gameId.name)} — ${escapeHTML(product.name)}</b>\n\nHozirgi narx: <b>${formatPrice(product.price)}</b>\n\nYangi narxni so‘mda yuboring, masalan: 16000`,
      [cancelFormRow()],
    );
    setConversation(ctx, PRICE, { id: product.id });
  });

  flows.set(PRICE, {
    async handle(ctx, text) {
      const { id } = getConversation(ctx, PRICE);
      const newPrice = parsePrice(text);
      const product = await products.getProduct(id);
      if (product.price === newPrice) throw new AppError('Bu narx hozirgi narx bilan bir xil. Boshqa narx kiriting.');
      const token = randomBytes(8).toString('hex');
      setConversation(ctx, PRICE, { id, token, newPrice, expectedPrice: product.price });
      await render(
        ctx,
        `💰 <b>${escapeHTML(product.gameId.name)} — ${escapeHTML(product.name)}</b>

Eski narx: <s>${formatPrice(product.price)}</s>
Yangi narx: <b>${formatPrice(newPrice)}</b>

Narx o‘zgartirilsinmi?`,
        [[btn('✅ Ha, o‘zgartirish', `af:pr:${token}`)], cancelFormRow()],
      );
    },
  });

  bot.action(/^af:pr:([a-f\d]{16})$/, async (ctx) => {
    const data = getConversation(ctx, PRICE);
    if (data?.token !== ctx.match[1]) throw new AppError('Bu tugma eskirgan. Narxni qaytadan kiriting.');
    // Whatever the outcome, this confirmation is used up.
    endConversation(ctx);
    await products.changePrice({
      productId: data.id,
      expectedPrice: data.expectedPrice,
      newPrice: data.newPrice,
      adminId,
    });
    await showProduct(
      ctx,
      data.id,
      `✅ <b>Narx yangilandi:</b> ${formatPrice(data.expectedPrice)} → ${formatPrice(data.newPrice)}\n\n`,
    );
  });

  bot.action(/^a:p:h:([a-f\d]{24})$/, async (ctx) => {
    const product = await products.getProduct(ctx.match[1]);
    const history = await products.listPriceHistory(product._id);
    const lines = history.map(
      (entry) => `${formatDate(entry.changedAt)}: ${formatPrice(entry.oldPrice)} → <b>${formatPrice(entry.newPrice)}</b>`,
    );
    await render(
      ctx,
      `📈 <b>${escapeHTML(product.name)}</b>: narxlar tarixi\n\n${lines.join('\n') || 'Narx hali o‘zgartirilmagan.'}`,
      [[btn('🔙 Orqaga', `a:p:v:${product.id}`)]],
    );
  });

  // --- Verification of seeded prices
  bot.action(/^a:p:ok:([a-f\d]{24})$/, async (ctx) => {
    await products.verifyPrice(ctx.match[1], adminId);
    await showProduct(ctx, ctx.match[1]);
  });

  bot.action(/^a:p:va:([a-f\d]{24})$/, async (ctx) => {
    const game = await getGame(ctx.match[1]);
    await render(
      ctx,
      `✅ <b>${escapeHTML(game.name)}</b>: barcha narxlarni tekshirib chiqdingizmi?\n\nTasdiqlansa, ⚠️ belgisi olib tashlanadi. Narxlar o‘zgarmaydi.`,
      confirmRows('✅ Ha, hammasi to‘g‘ri', `a:p:VA:${game.id}`, `a:p:l:${game.id}:0`),
    );
  });

  bot.action(/^a:p:VA:([a-f\d]{24})$/, async (ctx) => {
    const count = await products.verifyAllPrices(ctx.match[1], adminId);
    await showList(ctx, ctx.match[1], 0, `✅ ${count} ta narx tasdiqlandi.\n\n`);
  });

  // --- Edit name or amount
  bot.action(/^a:p:e:(name|amount):([a-f\d]{24})$/, async (ctx) => {
    const [, field, id] = ctx.match;
    const product = await products.getProduct(id);
    await render(
      ctx,
      `✏️ <b>${escapeHTML(product.name)}</b>\n\nHozirgi qiymat: ${escapeHTML(product[field])}\n\n${EDIT_FIELDS[field].prompt}`,
      [cancelFormRow()],
    );
    setConversation(ctx, EDIT, { id, field });
  });

  flows.set(EDIT, {
    async handle(ctx, text) {
      const { id, field } = getConversation(ctx, EDIT);
      await products.updateProduct(id, field, EDIT_FIELDS[field].parse(text), adminId);
      endConversation(ctx);
      await showProduct(ctx, id, '✅ Saqlandi\n\n');
    },
  });

  // --- Add: name -> amount -> type -> price
  bot.action(/^a:p:add:([a-f\d]{24})$/, async (ctx) => {
    const game = await getGame(ctx.match[1]);
    await render(ctx, `➕ <b>${escapeHTML(game.name)}: yangi mahsulot</b>\n\n1/4. Nomini yuboring, masalan: 60 UC`, [cancelFormRow()]);
    setConversation(ctx, ADD, { step: 'name', gameId: game.id });
  });

  flows.set(ADD, {
    async handle(ctx, text) {
      const data = getConversation(ctx, ADD);
      if (data.step === 'name') {
        data.name = EDIT_FIELDS.name.parse(text);
        data.step = 'amount';
        await render(ctx, '2/4. Miqdorini yuboring, masalan: 60', [cancelFormRow()]);
      } else if (data.step === 'amount') {
        data.amount = EDIT_FIELDS.amount.parse(text);
        data.step = 'type';
        await render(ctx, '3/4. Mahsulot turini tanlang:', productTypeRows('af:pt', cancelFormRow()));
      } else if (data.step === 'price') {
        const { gameId, name, amount, productType } = data;
        const product = await products.createProduct({ gameId, name, amount, productType, price: parsePrice(text) }, adminId);
        endConversation(ctx);
        await showProduct(ctx, product.id, '✅ Mahsulot qo‘shildi\n\n');
      } else {
        throw new AppError('Yuqoridagi tugmalardan birini tanlang.');
      }
    },
  });

  bot.action(/^af:pt:(\w+)$/, async (ctx) => {
    const data = getConversation(ctx, ADD);
    const type = ctx.match[1];
    if (data?.step !== 'type' || !Object.hasOwn(PRODUCT_TYPE_LABEL, type)) throw new AppError('Bu tugma eskirgan.');
    data.productType = type;
    data.step = 'price';
    await render(ctx, '4/4. Narxini so‘mda yuboring, masalan: 16000', [cancelFormRow()]);
  });

  // --- Delete
  bot.action(/^a:p:d:([a-f\d]{24})$/, async (ctx) => {
    const product = await products.getProduct(ctx.match[1]);
    await render(
      ctx,
      `🗑 <b>${escapeHTML(product.name)}</b> o‘chirilsinmi?\n\nMavjud buyurtmalar saqlanib qoladi.`,
      confirmRows('🗑 Ha, o‘chirish', `a:p:D:${product.id}`, `a:p:v:${product.id}`),
    );
  });

  bot.action(/^a:p:D:([a-f\d]{24})$/, async (ctx) => {
    const product = await products.deleteProduct(ctx.match[1], adminId);
    await showList(ctx, String(product.gameId), 0, `✅ ${escapeHTML(product.name)} o‘chirildi.\n\n`);
  });
}
