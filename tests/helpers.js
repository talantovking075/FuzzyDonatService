import { spawn } from 'node:child_process';
import { once } from 'node:events';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';

export const TOKEN = `100000:${'A'.repeat(35)}`;
export const ADMIN_ID = 999;
const ROOT = fileURLToPath(new URL('..', import.meta.url));

/** Needs a replica set (e.g. a throwaway Atlas database). Every test file uses its own database. */
export const MONGO = process.env.TEST_MONGODB_URI;
export const skip = MONGO ? false : 'TEST_MONGODB_URI is not set';

export function databaseUri(name) {
  const url = new URL(MONGO);
  url.pathname = `/fuzzy_pay_test_${name}`;
  return url.href;
}

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function waitFor(check, what, timeout = 20_000) {
  const deadline = Date.now() + timeout;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${what}`);
    await wait(25);
  }
}

/** Calls with a file upload arrive as a form, all others as JSON. */
async function readParams(type, raw) {
  if (raw.length === 0) return {};
  if (!type.startsWith('multipart/')) return JSON.parse(raw);
  const form = await new Response(raw, { headers: { 'content-type': type } }).formData();
  const params = {};
  for (const [key, value] of form) {
    if (key === 'chat_id') params[key] = Number(value);
    else if (key === 'reply_markup') params[key] = JSON.parse(value);
    else params[key] = typeof value === 'string' ? value : { uploadedBytes: value.size };
  }
  return params;
}

/** The checks of the real API that are easy to violate by accident. Returns an error description or null. */
function findProblem({ text: body, caption, parse_mode: mode, reply_markup: markup }) {
  if (caption?.length > 1024) return 'message caption is too long';
  const text = body ?? caption;
  if (text !== undefined && (text.length === 0 || text.length > 4096)) return 'message text is empty or too long';
  if (mode === 'HTML') {
    const open = [];
    for (const [, closing, tag] of text.matchAll(/<(\/?)([a-z]+)(?: href="[^"<>]*")?>/g)) {
      if (!['b', 'i', 's', 'u', 'code', 'a'].includes(tag)) return `unsupported tag ${tag}`;
      if (!closing) open.push(tag);
      else if (open.pop() !== tag) return `unexpected end tag ${tag}`;
    }
    const rest = text.replace(/<\/?[a-z]+(?: href="[^"<>]*")?>/g, '').replace(/&(lt|gt|amp|quot);/g, '');
    if (open.length > 0 || /[<>&]/.test(rest)) return "can't parse entities";
  }
  for (const button of (markup?.inline_keyboard ?? []).flat()) {
    if (!button.text) return 'button text is empty';
    if (Buffer.byteLength(button.callback_data ?? '') > 64) return 'BUTTON_DATA_INVALID';
    if (!button.url && !button.callback_data && !button.web_app) return 'button has no action';
  }
  return null;
}

/** A minimal Telegram Bot API: queues updates for getUpdates and records every other call. */
export async function startFakeTelegram() {
  const calls = [];
  const problems = []; // Requests the real API would reject.
  const failures = []; // { method, chatId, times, body }
  let updates = [];
  let updateId = 1;
  let messageId = 100;
  let wake = () => {};
  const pollers = new Set();

  const server = http.createServer(async (req, res) => {
    const parts = [];
    for await (const part of req) parts.push(part);
    const raw = Buffer.concat(parts);
    const method = req.url.split('/').at(-1);
    const params = await readParams(req.headers['content-type'], raw);
    const reply = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    const ok = (result) => reply(200, { ok: true, result });

    if (method === 'getUpdates') {
      if (params.offset) updates = updates.filter((update) => update.update_id >= params.offset);
      if (params.timeout && updates.length === 0) {
        pollers.add(res);
        await new Promise((resolve) => {
          const previous = wake;
          wake = () => (previous(), resolve());
          res.on('close', resolve);
        });
        pollers.delete(res);
      }
      if (!res.destroyed) ok(params.timeout ? updates : []);
      return;
    }

    calls.push({ method, ...params, at: Date.now() });
    const failure = failures.find(
      (item) => item.times > 0 && item.method === method && (item.chatId === undefined || item.chatId === params.chat_id),
    );
    if (failure) {
      failure.times -= 1;
      reply(failure.body.error_code, { ok: false, ...failure.body });
      return;
    }
    const problem = findProblem(params);
    if (problem) {
      problems.push(`${problem}: ${JSON.stringify(params)}`);
      reply(400, { ok: false, error_code: 400, description: `Bad Request: ${problem}` });
      return;
    }
    if (method === 'getMe') ok({ id: 100000, is_bot: true, first_name: 'FUZZY PAY', username: 'fuzzy_pay_bot' });
    else if (method === 'sendPhoto') ok({ message_id: (messageId += 1), chat: { id: params.chat_id }, date: 1, photo: [{ file_id: 'uploaded-photo', file_unique_id: 'uploaded-photo-unique' }] });
    else if (method === 'sendDocument') ok({ message_id: (messageId += 1), chat: { id: params.chat_id }, date: 1, document: { file_id: 'uploaded-doc', file_unique_id: 'uploaded-doc-unique' } });
    else if (/^(sendMessage|editMessageText|copyMessage)$/.test(method)) {
      ok({ message_id: params.message_id && method !== 'copyMessage' ? params.message_id : (messageId += 1), chat: { id: params.chat_id }, date: 1 });
    } else ok(true);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');

  const push = (...items) => {
    updates.push(...items.map((item) => ({ update_id: updateId++, ...item })));
    const notify = wake;
    wake = () => {};
    notify();
  };

  return {
    url: `http://127.0.0.1:${server.address().port}`,
    calls,
    problems,
    push,
    pollerCount: () => pollers.size,
    fail: (method, chatId, body, times = Infinity) => failures.push({ method, chatId, body, times }),
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}

/** Drives the bot like a person: sends text, presses buttons that are really on the last message. */
export function createPerson(telegram, { id, username, firstName = `User${id}`, languageCode }) {
  const from = { id, is_bot: false, first_name: firstName, ...(languageCode && { language_code: languageCode }), ...(username && { username }) };
  const chat = { id, type: 'private', first_name: firstName };
  let sequence = 0;
  const messages = () =>
    telegram.calls
      .filter((call) => call.chat_id === id && ['sendMessage', 'editMessageText', 'sendPhoto'].includes(call.method))
      .map((call) => ({ ...call, text: call.text ?? call.caption }));
  const last = () => messages().at(-1);

  const textUpdate = (text) => ({
    message: {
      message_id: (sequence += 1),
      from,
      chat,
      date: 1,
      text,
      ...(text.startsWith('/') && { entities: [{ type: 'bot_command', offset: 0, length: text.split(' ')[0].length }] }),
    },
  });
  const pressUpdate = (data) => ({
    callback_query: { id: `${id}-${(sequence += 1)}-${Math.random()}`, from, chat_instance: '1', data, message: { message_id: 50, chat, date: 1, ...(last()?.method === 'sendPhoto' ? { photo: [{ file_id: 'x' }] } : { text: 'x' }) } },
  });

  /** Sends updates in one batch and resolves once all of them were handled completely. */
  async function act(items) {
    const start = telegram.calls.length;
    telegram.push(...items);
    const buttons = items.filter((item) => item.callback_query).map((item) => item.callback_query.id);
    const answered = () => {
      const seen = telegram.calls.slice(start);
      const answeredButtons = buttons.every((key) => seen.some((c) => c.method === 'answerCallbackQuery' && c.callback_query_id === key));
      return answeredButtons && (buttons.length > 0 || seen.some((c) => ['sendMessage', 'sendPhoto'].includes(c.method) && c.chat_id === id));
    };
    await waitFor(answered, `an answer to ${JSON.stringify(items[0]).slice(0, 300)}`);
    await wait(40); // Lets the session middleware finish saving.
    return telegram.calls.slice(start);
  }

  const buttons = () => (last()?.reply_markup?.inline_keyboard ?? []).flat();
  const find = (label) => {
    const button = buttons().find((item) => item.text.includes(label));
    if (!button) throw new Error(`No button "${label}" in: ${buttons().map((b) => b.text).join(' | ')}\n${last()?.text}`);
    return button;
  };

  const press = (label) => act([pressUpdate(find(label).callback_data)]);
  const pressData = (data) => act([pressUpdate(data)]);
  /** Like press, for tests in any language: the button must really be on the last message. */
  const pressShown = (data) => {
    if (!buttons().some((item) => item.callback_data === data)) throw new Error(`No button with "${data}" on: ${last()?.text}`);
    return pressData(data);
  };
  const sendMedia = (media) => act([{ message: { message_id: (sequence += 1), from, chat, date: 1, ...media } }]);

  return {
    id,
    from,
    chat,
    sendMedia,
    sendPhoto: (name) => sendMedia({ photo: [{ file_id: `small-${name}`, file_unique_id: 's' }, { file_id: name, file_unique_id: `unique-${name}` }] }),
    /** Puts only this product into the cart and starts the checkout. */
    async startOrder(productId) {
      await pressData('k:x');
      await pressData(`k:a:${productId}`);
      await pressShown('k');
      await pressShown('k:go');
    },
    last,
    messages,
    buttons,
    data: (label) => find(label).callback_data,
    textUpdate,
    pressUpdate,
    act,
    say: (text) => act([textUpdate(text)]),
    press,
    pressData,
    /** The popup text of the last callback answer. */
    alert: () => telegram.calls.findLast((c) => c.method === 'answerCallbackQuery' && c.callback_query_id.startsWith(`${id}-`))?.text,
  };
}

export function run(script, env) {
  const child = spawn(process.execPath, ['--import', './tests/no-rate-limit.js', script], {
    cwd: ROOT,
    env: { PATH: process.env.PATH, BOT_TOKEN: TOKEN, ADMIN_TELEGRAM_ID: String(ADMIN_ID), NODE_ENV: 'test', ...env },
  });
  let output = '';
  child.stdout.on('data', (data) => (output += data));
  child.stderr.on('data', (data) => (output += data));
  const exited = once(child, 'exit').then(([code]) => code);
  return { child, exited, output: () => output };
}

async function freePort() {
  const probe = http.createServer().listen(0);
  await once(probe, 'listening');
  const { port } = probe.address();
  probe.close();
  await once(probe, 'close');
  return port;
}

export async function startServer({ telegram, uri, env = {} }) {
  const port = await freePort();
  const app = run('src/server.js', { MONGODB_URI: uri, TELEGRAM_API_ROOT: telegram.url, PORT: String(port), ...env });
  return {
    ...app,
    port,
    health: () => fetch(`http://127.0.0.1:${port}/health`).then(async (res) => ({ status: res.status, ...(await res.json()) })),
    ready: () => waitFor(() => {
      if (app.child.exitCode !== null) throw new Error(`The bot exited:\n${app.output()}`);
      return /Bot @\w+ is polling/.test(app.output());
    }, 'the bot to start'),
    async stop(signal = 'SIGTERM') {
      app.child.kill(signal);
      return app.exited;
    },
  };
}

export async function freshDatabase(name) {
  const uri = databaseUri(name);
  const connection = await mongoose.createConnection(uri).asPromise();
  await connection.dropDatabase();
  return { uri, db: connection.db, close: () => connection.close() };
}

export async function seedDatabase(uri) {
  const seed = run('src/seeds/initialProducts.js', { MONGODB_URI: uri });
  if ((await seed.exited) !== 0) throw new Error(seed.output());
  return seed.output();
}
