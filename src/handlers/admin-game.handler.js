import { CUSTOMER_FIELDS } from '../config/customerFields.js';
import { cancelFormRow, confirmRows } from '../keyboards/admin.keyboard.js';
import { btn } from '../keyboards/common.keyboard.js';
import { adminGameRows, adminGamesRows, customerFieldRows } from '../keyboards/game.keyboard.js';
import { createGame, deleteGame, getGame, listAllGames, updateGame } from '../services/game.service.js';
import { AppError } from '../utils/AppError.js';
import { endConversation, getConversation, setConversation } from '../utils/conversation.js';
import { escapeHTML } from '../utils/escapeHTML.js';
import { render } from '../utils/telegram.js';
import { parseEmoji, parseImageUrl, parseSortOrder, parseText } from '../utils/validateInput.js';

const ADD = 'admin:game:add';
const EDIT = 'admin:game:edit';

const parseName = (raw) => parseText(raw, { label: 'Nom', min: 2, max: 64 });
const parseDescription = (raw) => (raw.trim() === '-' ? '' : parseText(raw, { label: 'Tavsif', max: 500 }));

const EDIT_FIELDS = {
  name: { prompt: 'Yangi nomni yuboring.', parse: parseName },
  emoji: { prompt: 'Yangi emojini yuboring.', parse: parseEmoji },
  description: { prompt: 'Yangi tavsifni yuboring. O‘chirish uchun "-" yozing.', parse: parseDescription },
  imageUrl: { prompt: 'Rasm havolasini (https://…) yuboring. O‘chirish uchun "-" yozing.', parse: parseImageUrl },
  sortOrder: { prompt: 'Yangi tartib raqamini yuboring. Kichik raqam yuqorida turadi.', parse: parseSortOrder },
};

const ADD_STEPS = {
  name: { parse: parseName, next: 'emoji', nextPrompt: '2/4. Emojini yuboring, masalan: 🎮' },
  emoji: { parse: parseEmoji, next: 'description', nextPrompt: '3/4. Tavsifni yuboring. Kerak bo‘lmasa "-" yozing.' },
  description: { parse: parseDescription, next: 'requiredField' },
};

export function registerAdminGameHandlers(bot, { env, flows }) {
  const adminId = env.ADMIN_TELEGRAM_ID;

  async function showGame(ctx, id, notice = '') {
    const game = await getGame(id);
    const fields = game.defaultRequiredFields.map((key) => CUSTOMER_FIELDS[key].label).join(', ');
    await render(
      ctx,
      `${notice}${escapeHTML(game.emoji)} <b>${escapeHTML(game.name)}</b>

🔗 Slug: <code>${escapeHTML(game.slug)}</code>
📌 Holat: ${game.isActive ? '🟢 Faol' : '🔴 Nofaol'}
🔢 Tartib: ${game.sortOrder}
📝 Tavsif: ${escapeHTML(game.description) || '—'}
🖼 Rasm: ${game.imageUrl ? escapeHTML(game.imageUrl) : '—'}
👤 Yangi mahsulotlar uchun mijoz ma’lumoti: ${escapeHTML(fields)}`,
      adminGameRows(game),
    );
  }

  bot.action('a:g', async (ctx) => {
    await render(ctx, '🎮 <b>Kategoriyalar</b>\n\nBoshqarish uchun kategoriyani tanlang 👇', adminGamesRows(await listAllGames()));
  });

  bot.action(/^a:g:v:([a-f\d]{24})$/, (ctx) => showGame(ctx, ctx.match[1]));

  bot.action(/^a:g:(on|off):([a-f\d]{24})$/, async (ctx) => {
    await updateGame(ctx.match[2], 'isActive', ctx.match[1] === 'on', adminId);
    await showGame(ctx, ctx.match[2]);
  });

  bot.action(/^a:g:f:([a-f\d]{24})$/, async (ctx) => {
    const game = await getGame(ctx.match[1]);
    await render(
      ctx,
      `👤 <b>${escapeHTML(game.name)}</b>\n\nMijozdan qanday ma’lumot so‘ralsin?\nBu sozlama faqat yangi qo‘shiladigan mahsulotlarga ta’sir qiladi.`,
      customerFieldRows(`a:g:F:${game.id}`, [btn('🔙 Orqaga', `a:g:v:${game.id}`)]),
    );
  });

  bot.action(/^a:g:F:([a-f\d]{24}):(\w+)$/, async (ctx) => {
    const [, id, key] = ctx.match;
    if (!Object.hasOwn(CUSTOMER_FIELDS, key)) throw new AppError('Noma’lum ma’lumot turi.');
    await updateGame(id, 'defaultRequiredFields', [key], adminId);
    await showGame(ctx, id, '✅ Saqlandi\n\n');
  });

  // --- Edit one field
  bot.action(/^a:g:e:(\w+):([a-f\d]{24})$/, async (ctx) => {
    const [, field, id] = ctx.match;
    if (!Object.hasOwn(EDIT_FIELDS, field)) throw new AppError('Bu maydonni o‘zgartirib bo‘lmaydi.');
    const game = await getGame(id);
    const current = escapeHTML(game[field] ?? '') || '—';
    await render(ctx, `✏️ <b>${escapeHTML(game.name)}</b>\n\nHozirgi qiymat: ${current}\n\n${EDIT_FIELDS[field].prompt}`, [cancelFormRow()]);
    setConversation(ctx, EDIT, { id, field });
  });

  flows.set(EDIT, {
    async handle(ctx, text) {
      const { id, field } = getConversation(ctx, EDIT);
      await updateGame(id, field, EDIT_FIELDS[field].parse(text), adminId);
      endConversation(ctx);
      await showGame(ctx, id, '✅ Saqlandi\n\n');
    },
  });

  // --- Add
  bot.action('a:g:add', async (ctx) => {
    await render(ctx, '➕ <b>Yangi kategoriya</b>\n\n1/4. Kategoriya nomini yuboring.', [cancelFormRow()]);
    setConversation(ctx, ADD, { step: 'name', input: {} });
  });

  flows.set(ADD, {
    async handle(ctx, text) {
      const data = getConversation(ctx, ADD);
      const step = ADD_STEPS[data.step];
      if (!step) throw new AppError('Yuqoridagi tugmalardan birini tanlang.');
      data.input[data.step] = step.parse(text);
      data.step = step.next;
      if (step.nextPrompt) {
        await render(ctx, step.nextPrompt, [cancelFormRow()]);
      } else {
        await render(ctx, '4/4. Buyurtma berishda mijozdan qanday ma’lumot so‘ralsin?', customerFieldRows('af:gf', cancelFormRow()));
      }
    },
  });

  bot.action(/^af:gf:(\w+)$/, async (ctx) => {
    const data = getConversation(ctx, ADD);
    const key = ctx.match[1];
    if (data?.step !== 'requiredField' || !Object.hasOwn(CUSTOMER_FIELDS, key)) throw new AppError('Bu tugma eskirgan.');
    const game = await createGame({ ...data.input, requiredField: key }, adminId);
    endConversation(ctx);
    await showGame(ctx, game.id, '✅ Kategoriya yaratildi. Endi unga mahsulot qo‘shing.\n\n');
  });

  // --- Delete
  bot.action(/^a:g:d:([a-f\d]{24})$/, async (ctx) => {
    const game = await getGame(ctx.match[1]);
    await render(
      ctx,
      `🗑 <b>${escapeHTML(game.name)}</b> kategoriyasi va uning barcha mahsulotlari do‘kondan olib tashlansinmi?\n\nMavjud buyurtmalar saqlanib qoladi.`,
      confirmRows('🗑 Ha, o‘chirish', `a:g:D:${game.id}`, `a:g:v:${game.id}`),
    );
  });

  bot.action(/^a:g:D:([a-f\d]{24})$/, async (ctx) => {
    const game = await deleteGame(ctx.match[1], adminId);
    await render(ctx, `✅ <b>${escapeHTML(game.name)}</b> o‘chirildi.`, adminGamesRows(await listAllGames()));
  });
}
