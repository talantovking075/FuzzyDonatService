const describe = (error) => error?.response?.description ?? error?.message ?? '';

export const isBlockedByUser = (error) => error?.response?.error_code === 403;

const isNotModified = (error) => /message is not modified/i.test(describe(error));
const isNotEditable = (error) => /message (can't be edited|to edit not found)|no text in the message/i.test(describe(error));

export const messageOptions = (rows = [], imageUrl = null) => ({
  parse_mode: 'HTML',
  reply_markup: { inline_keyboard: rows },
  link_preview_options: imageUrl
    ? { url: imageUrl, prefer_large_media: true, show_above_text: true }
    : { is_disabled: true },
});

/** Updates the message whose button was pressed; for commands and typed text sends a new message. */
export async function render(ctx, text, rows = [], { imageUrl } = {}) {
  const options = messageOptions(rows, imageUrl);
  if (ctx.callbackQuery?.message) {
    try {
      return await ctx.editMessageText(text, options);
    } catch (error) {
      if (isNotModified(error)) return null;
      if (!isNotEditable(error)) throw error;
    }
  }
  return ctx.reply(text, options);
}
