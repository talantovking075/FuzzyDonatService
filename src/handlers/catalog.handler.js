import { catalogRows } from '../keyboards/game.keyboard.js';
import { productListRows } from '../keyboards/product.keyboard.js';
import { getActiveGame, listActiveGames } from '../services/game.service.js';
import { listActiveProducts } from '../services/product.service.js';
import { escapeHTML } from '../utils/escapeHTML.js';
import { render } from '../utils/telegram.js';
import { t } from '../utils/i18n.js';

export function registerCatalogHandlers(bot) {
  bot.action('c', async (ctx) => {
    const games = await listActiveGames();
    const hint = games.length > 0 ? t`Kategoriyani tanlang 👇` : t`Hozircha kategoriyalar yo‘q. Keyinroq qaytib keling.`;
    await render(ctx, t`🎮 <b>Donat xizmatlari</b>\n\n${hint}`, catalogRows(games));
  });

  bot.action(/^g:([a-f\d]{24}):(\d{1,4})$/, async (ctx) => {
    const game = await getActiveGame(ctx.match[1]);
    const products = await listActiveProducts(game._id, Number(ctx.match[2]));
    const description = game.description ? `\n${escapeHTML(t(game.description))}\n` : '';
    const hint = products.total > 0 ? t`Mahsulotni tanlang 👇` : t`Hozircha mahsulotlar yo‘q.`;
    await render(
      ctx,
      `${escapeHTML(game.emoji)} <b>${escapeHTML(game.name)}</b>\n${description}\n${hint}`,
      productListRows(game.id, products),
      { imageUrl: game.imageUrl },
    );
  });
}
