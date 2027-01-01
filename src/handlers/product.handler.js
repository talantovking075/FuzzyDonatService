import { cartRows, emptyCartRows, productRows } from '../keyboards/product.keyboard.js';
import { changeQuantity, clearCart, getCart } from '../services/cart.service.js';
import { getPurchasable } from '../services/product.service.js';
import { toOrderItems, totalOf } from '../services/order.service.js';
import { escapeHTML } from '../utils/escapeHTML.js';
import { formatPrice } from '../utils/formatPrice.js';
import { render } from '../utils/telegram.js';
import { itemsSummary } from '../utils/views.js';
import { t } from '../utils/i18n.js';

async function showProduct(ctx, productId) {
  const { product, game } = await getPurchasable(productId);
  const { lines } = await getCart(ctx.from.id);
  const inCart = lines.find((line) => line.product.id === product.id)?.quantity ?? 0;
  await render(
    ctx,
    `${escapeHTML(game.emoji)} <b>${escapeHTML(game.name)}</b>

${t`📦 Mahsulot: <b>${escapeHTML(product.name)}</b>
💰 Narx: <b>${formatPrice(product.price)}</b>`}${inCart > 0 ? `\n${t`🧺 Savatda: <b>${inCart} ta</b>`}` : ''}`,
    productRows(product, lines.length),
  );
}

async function showCart(ctx) {
  const { lines, removed } = await getCart(ctx.from.id);
  const notice = removed > 0 ? t`⚠️ Sotuvdan olingan mahsulotlar savatdan chiqarildi.\n\n` : '';
  if (lines.length === 0) {
    await render(ctx, notice + t`🧺 <b>Savat bo‘sh</b>\n\nMahsulot tanlang va savatga qo‘shing.`, emptyCartRows());
    return;
  }
  const items = toOrderItems(lines);
  await render(ctx, `${notice}${t`🧺 <b>Savat</b>`}\n\n${itemsSummary(items, totalOf(items))}`, cartRows(lines));
}

export function registerProductHandlers(bot) {
  bot.action(/^p:([a-f\d]{24})$/, (ctx) => showProduct(ctx, ctx.match[1]));

  bot.action(/^k:a:([a-f\d]{24})$/, async (ctx) => {
    const quantity = await changeQuantity(ctx.from.id, ctx.match[1], 1);
    await ctx.answerCbQuery(t`✅ Savatga qo‘shildi (${quantity} ta)`);
    await showProduct(ctx, ctx.match[1]);
  });

  bot.action('k', showCart);

  bot.action(/^k:(p|m):([a-f\d]{24})$/, async (ctx) => {
    await changeQuantity(ctx.from.id, ctx.match[2], ctx.match[1] === 'p' ? 1 : -1);
    await showCart(ctx);
  });

  bot.action('k:x', async (ctx) => {
    await clearCart(ctx.from.id);
    await showCart(ctx);
  });

  // "Order" button of messages from before the cart existed.
  bot.action(/^b:([a-f\d]{24})$/, async (ctx) => {
    await changeQuantity(ctx.from.id, ctx.match[1], 1);
    await showCart(ctx);
  });
}
