const describe = (error) => error?.response?.description ?? error?.message ?? '';

export const isBlockedByUser = (error) => error?.response?.error_code === 403;

const isNotModified = (error) => /message is not modified/i.test(describe(error));
const isNotEditable = (error) => /message (can't be edited|to edit not found)/i.test(describe(error));

export const messageOptions = (rows = [], imageUrl = null) => ({
  parse_mode: 'HTML',
  reply_markup: { inline_keyboard: rows },
  link_preview_options: imageUrl
    ? { url: imageUrl, prefer_large_media: true, show_above_text: true }
    : { is_disabled: true },
});

/** Removes the message whose button was pressed, after its replacement was sent. */
export const removePressedMessage = (ctx) => ctx.deleteMessage().catch(() => {}); // Older than 48 hours: it just stays.

/** Updates the message whose button was pressed; for commands and typed text sends a new message. */
export async function render(ctx, text, rows = [], { imageUrl } = {}) {
  const options = messageOptions(rows, imageUrl);
  const pressed = ctx.callbackQuery?.message;
  if (pressed?.photo) {
    // A picture cannot be turned into a text message.
    const message = await ctx.reply(text, options);
    await removePressedMessage(ctx);
    return message;
  }
  if (pressed) {
    try {
      return await ctx.editMessageText(text, options);
    } catch (error) {
      if (isNotModified(error)) return null;
      if (!isNotEditable(error)) throw error;
    }
  }
  return ctx.reply(text, options);
}
