import { CONVERSATION_TTL_MS } from '../config/constants.js';
import { Session } from '../models/index.js';

/** Loads ctx.session (the current conversation, or null) from MongoDB and saves it after the handler. */
export const session = async (ctx, next) => {
  const telegramId = ctx.from.id;
  const stored = await Session.findOne({ telegramId }).lean();
  const isValid = stored !== null && stored.expiresAt > new Date();
  ctx.session = isValid ? stored.state : null;
  ctx.sessionExpired = stored !== null && !isValid;

  // Navigating away with a menu button leaves the form, so later text is not mistaken for an answer.
  const data = ctx.callbackQuery?.data;
  if (data !== undefined && data !== 'noop' && !/^(a?f|w):/.test(data)) ctx.session = null;

  await next();

  if (ctx.session) {
    await Session.updateOne(
      { telegramId },
      { $set: { state: ctx.session, expiresAt: new Date(Date.now() + CONVERSATION_TTL_MS) } },
      { upsert: true },
    );
  } else if (stored) {
    await Session.deleteOne({ telegramId });
  }
};
