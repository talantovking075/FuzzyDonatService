const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

/** Escapes any value for Telegram's HTML parse mode. */
export const escapeHTML = (value) => String(value ?? '').replace(/[&<>"]/g, (char) => ENTITIES[char]);
