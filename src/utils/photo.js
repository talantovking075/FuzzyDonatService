import { fileURLToPath } from 'node:url';
import { logger } from './logger.js';
import { isBlockedByUser, messageOptions } from './telegram.js';

/** A picture from src/assets that is sent with a caption and buttons. */
export function createPhoto(name) {
  const source = fileURLToPath(new URL(`../assets/${name}`, import.meta.url));
  // Telegram returns an ID for the uploaded picture, so it is uploaded only once per start of the bot.
  let fileId = null;
  return {
    /** Returns false if Telegram did not accept the picture; throws if the user blocked the bot. */
    async send(telegram, chatId, caption, rows) {
      const { parse_mode, reply_markup } = messageOptions(rows);
      try {
        const message = await telegram.sendPhoto(chatId, fileId ?? { source }, { caption, parse_mode, reply_markup });
        fileId = message.photo?.at(-1)?.file_id ?? fileId;
        return true;
      } catch (error) {
        if (isBlockedByUser(error)) throw error;
        fileId = null;
        logger.warn('A picture was not sent, using text instead', { picture: name, reason: error.message });
        return false;
      }
    },
  };
}
