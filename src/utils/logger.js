// Bot tokens and MongoDB credentials can show up inside library error messages.
const redact = (text) =>
  text
    .replace(/\d{5,}:[\w-]{30,}/g, '[BOT_TOKEN]')
    .replace(/(mongodb(?:\+srv)?:\/\/)[^@\s/]+@/g, '$1[CREDENTIALS]@');

function describe(detail) {
  if (detail === undefined) return '';
  if (detail instanceof Error) return ` | ${detail.stack ?? detail.message}`;
  return ` | ${JSON.stringify(detail)}`;
}

const write = (stream, level) => (message, detail) =>
  stream.write(redact(`${new Date().toISOString()} ${level} ${message}${describe(detail)}\n`));

export const logger = {
  info: write(process.stdout, 'INFO'),
  warn: write(process.stderr, 'WARN'),
  error: write(process.stderr, 'ERROR'),
};
