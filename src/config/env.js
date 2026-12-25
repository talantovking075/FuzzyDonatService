import dotenv from 'dotenv';

dotenv.config({ quiet: true });

export class EnvError extends Error {
  constructor(problems) {
    super(`Invalid environment configuration:\n - ${problems.join('\n - ')}`);
    this.name = 'EnvError';
  }
}

// Each rule returns the parsed value or throws with a message that never contains the value itself.
const RULES = {
  BOT_TOKEN: {
    parse(raw) {
      if (!/^\d{5,}:[\w-]{30,}$/.test(raw)) throw new Error('must look like 123456789:AA... (from @BotFather)');
      return raw;
    },
  },
  MONGODB_URI: {
    parse(raw) {
      if (!/^mongodb(\+srv)?:\/\/\S+$/.test(raw)) throw new Error('must start with mongodb+srv:// or mongodb://');
      return raw;
    },
  },
  ADMIN_TELEGRAM_ID: {
    parse(raw) {
      if (!/^[1-9]\d{0,14}$/.test(raw)) throw new Error('must be a numeric Telegram user ID, not a username');
      return Number(raw);
    },
  },
  PORT: {
    fallback: '3000',
    parse(raw) {
      const port = Number(raw);
      if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('must be a port number (1-65535)');
      return port;
    },
  },
  NODE_ENV: { fallback: 'development', parse: (raw) => raw },
  // Optional. The public HTTPS address of this server, used to open the Telegram Mini App. Set it to the
  // Railway domain (e.g. your-app.up.railway.app); a missing https:// is added. A value that is still not a
  // valid https URL only turns the Mini App off — it never stops the bot from starting.
  WEBAPP_URL: {
    fallback: '',
    parse(raw) {
      let value = raw.trim().replace(/\/+$/, '');
      if (!value) return '';
      if (!/^https?:\/\//i.test(value)) value = `https://${value}`;
      return /^https:\/\/[^\s/]+(\/\S*)?$/.test(value) ? value : '';
    },
  },
  // Optional. Checked in payment/index.js: a typo in it must not keep the whole shop offline.
  PAYMENT_DETAILS: { fallback: '', parse: (raw) => raw },
  // Optional. Set it only when using a self-hosted Bot API server.
  TELEGRAM_API_ROOT: {
    fallback: 'https://api.telegram.org',
    parse(raw) {
      if (!/^https?:\/\/\S+$/.test(raw)) throw new Error('must be an http(s) URL');
      return raw.replace(/\/+$/, '');
    },
  },
};

/** Validates all (or only the named) environment variables and reports every problem at once. */
export function loadEnv(names = Object.keys(RULES), source = process.env) {
  const env = {};
  const problems = [];
  for (const name of names) {
    const { parse, fallback } = RULES[name];
    const raw = source[name]?.trim() || fallback;
    if (raw === undefined) {
      problems.push(`${name} is required but not set`);
      continue;
    }
    try {
      env[name] = parse(raw);
    } catch (error) {
      problems.push(`${name} ${error.message}`);
    }
  }
  if (problems.length > 0) throw new EnvError(problems);
  return Object.freeze(env);
}
