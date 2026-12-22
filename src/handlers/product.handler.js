import { productRows } from '../keyboards/product.keyboard.js';
import { getPurchasable } from '../services/product.service.js';
import { escapeHTML } from '../utils/escapeHTML.js';
import { formatPrice } from '../utils/formatPrice.js';
import { render } from '../utils/telegram.js';

export function registerProductHandlers(bot) {
  bot.action(/^p:([a-f\d]{24})$/, async (ctx) => {
    const { product, game } = await getPurchasable(ctx.match[1]);
    await render(
      ctx,
      `${escapeHTML(game.emoji)} <b>${escapeHTML(game.name)}</b>

📦 Mahsulot: <b>${escapeHTML(product.name)}</b>
💰 Narx: <b>${formatPrice(product.price)}</b>`,
      productRows(product),
    );
  });
}
