import { adminRulesRows, cancelFormRow } from '../keyboards/admin.keyboard.js';
import { backToMainRows } from '../keyboards/user.keyboard.js';
import { changeSetting, getSetting, RULES_KEY } from '../services/setting.service.js';
import { endConversation, setConversation } from '../utils/conversation.js';
import { escapeHTML } from '../utils/escapeHTML.js';
import { messageOptions, render } from '../utils/telegram.js';
import { parseLongText } from '../utils/validateInput.js';
import { t } from '../utils/i18n.js';

const FLOW = 'admin:rules';

/** Translated paragraph by paragraph: one the admin has rewritten stays as written, the others are still translated. */
const rulesText = async () => {
  const rules = (await getSetting(RULES_KEY, 'Hali kiritilmagan.')).split('\n').map((line) => t(line));
  return `${t`📜 <b>Qoidalar. O‘qishingiz shart!</b>`}\n\n${escapeHTML(rules.join('\n'))}`;
};

export function registerRulesHandlers(bot) {
  bot.action('r', async (ctx) => render(ctx, await rulesText(), backToMainRows()));

  // From the order form: a separate message, so the form stays open.
  bot.action('f:r', async (ctx) => {
    await ctx.reply(await rulesText(), messageOptions());
  });
}

export function registerAdminRulesHandlers(bot, { env, flows }) {
  const showRules = async (ctx, notice = '') => render(ctx, notice + (await rulesText()), adminRulesRows());

  bot.action('a:r', (ctx) => showRules(ctx));

  bot.action('a:r:e', async (ctx) => {
    await render(ctx, '✏️ Qoidalarning yangi matnini to‘liq, bitta xabarda yuboring. Eski matn o‘rniga shu yoziladi.', [cancelFormRow()]);
    setConversation(ctx, FLOW);
  });

  flows.set(FLOW, {
    async handle(ctx, text) {
      await changeSetting(RULES_KEY, parseLongText(text), env.ADMIN_TELEGRAM_ID);
      endConversation(ctx);
      await showRules(ctx, '✅ Saqlandi\n\n');
    },
  });
}
