import { fileURLToPath } from 'node:url';
import { logger } from './logger.js';
import { isBlockedByUser, messageOptions } from './telegram.js';

const PHOTO = fileURLToPath(new URL('../assets/welcome.jpg', import.meta.url));

// Telegram returns an ID for the uploaded picture, so it is uploaded only once per start of the bot.
let fileId = null;

/** Sends the welcome picture with a caption. Returns false if Telegram did not accept it. */
export async function sendWelcomePhoto(ctx, caption, rows) {
  const { parse_mode, reply_markup } = messageOptions(rows);
  try {
    const message = await ctx.replyWithPhoto(fileId ?? { source: PHOTO }, { caption, parse_mode, reply_markup });
    fileId = message.photo?.at(-1)?.file_id ?? fileId;
    return true;
  } catch (error) {
    if (isBlockedByUser(error)) throw error;
    fileId = null;
    logger.warn('The welcome picture was not sent, using text instead', { reason: error.message });
    return false;
  }
}
