import { RATE_LIMIT } from '../config/constants.js';
import { markBlocked, registerUser } from '../services/user.service.js';
import { inLanguage, languageOf, t } from '../utils/i18n.js';

/** The shop only works in private chats, where chat ID and user ID are the same person. */
export const privateChatsOnly = async (ctx, next) => {
  if (ctx.chat?.type === 'private' && ctx.from && !ctx.from.is_bot) await next();
};

/** Keeps track of users who block or unblock the bot. */
export const trackBlocking = async (ctx, next) => {
  if (!ctx.myChatMember) return next();
  return markBlocked(ctx.from.id, ctx.myChatMember.new_chat_member.status === 'kicked');
};

export const loadUser = async (ctx, next) => {
  ctx.user = await registerUser(ctx.from);
  return next();
};

/** Everything after this answers in the customer's language. */
export const speakLanguage = (ctx, next) => inLanguage(languageOf(ctx.user), next);

/** Banned customers cannot do anything in the bot, but they learn why and whom to write to. */
export const rejectBanned = (adminId) => async (ctx, next) => {
  if (!ctx.user.bannedAt || ctx.from.id === adminId) return next();
  if (ctx.callbackQuery) return ctx.answerCbQuery(t`🚫 Siz bloklangansiz. Sababini admindan so‘rang.`, { show_alert: true });
  return ctx.reply(t`🚫 <b>Siz bloklangansiz</b> va botdan foydalana olmaysiz.\n\nXato deb hisoblasangiz, <a href="tg://user?id=${adminId}">adminga</a> yozing.`, {
    parse_mode: 'HTML',
  });
};

/** Drops updates from a user who floods the bot; warns once per window. */
export function rateLimit(adminId, { max, windowMs } = RATE_LIMIT) {
  const windows = new Map();
  return async (ctx, next) => {
    const id = ctx.from.id;
    if (id === adminId) return next();
    const now = Date.now();
    if (windows.size > 10_000) {
      for (const [key, entry] of windows) if (now - entry.startedAt >= windowMs) windows.delete(key);
    }
    let entry = windows.get(id);
    if (!entry || now - entry.startedAt >= windowMs) {
      entry = { startedAt: now, count: 0 };
      windows.set(id, entry);
    }
    entry.count += 1;
    if (entry.count <= max) return next();
    if (entry.count > max + 1) return undefined;
    const warning = inLanguage(languageOf({ languageCode: ctx.from.language_code }), () => t`🐢 Juda tez! Bir necha soniya kuting.`);
    return ctx.callbackQuery ? ctx.answerCbQuery(warning, { show_alert: true }) : ctx.reply(warning);
  };
}

/**
 * Telegraf handles the updates of one polling batch concurrently. This queue handles the updates of
 * one user strictly one after another, so a double tap can never race against itself.
 */
export function oneAtATime() {
  const queue = new Map();
  return async (ctx, next) => {
    const id = ctx.from.id;
    const previous = queue.get(id) ?? Promise.resolve();
    const { promise: current, resolve: done } = Promise.withResolvers();
    queue.set(id, current);
    try {
      await previous;
      await next();
    } finally {
      done();
      if (queue.get(id) === current) queue.delete(id);
    }
  };
}
