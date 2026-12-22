import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ADMIN_ID, createPerson, freshDatabase, skip, startFakeTelegram, startServer, waitFor } from './helpers.js';

if (!skip) {
  let telegram, database, server, db, admin;

  before(async () => {
    telegram = await startFakeTelegram();
    database = await freshDatabase('broadcast');
    db = database.db;
    server = await startServer({ telegram, uri: database.uri });
    await server.ready();
    admin = createPerson(telegram, { id: ADMIN_ID });
    const users = Array.from({ length: 45 }, (_, i) => ({ telegramId: i + 1, username: null, firstName: `U${i + 1}`, isBlocked: i === 44, createdAt: new Date() }));
    await db.collection('users').insertMany(users);
  });
  after(async () => {
    assert.equal(await server.stop(), 0, server.output());
    assert.deepEqual(telegram.problems, []);
    telegram.close();
    await database.close();
  });

  const start = async (text) => {
    await admin.pressData('a:b');
    await admin.say(text);
    const confirm = admin.data('Yuborish');
    const from = telegram.calls.length;
    await admin.act([admin.pressUpdate(confirm), admin.pressUpdate(confirm)]);
    return from;
  };
  const finished = (status) => waitFor(() => db.collection('broadcasts').findOne({ status }), `a ${status} broadcast`);

  test('sends once to everybody, survives rate limits, blocked users and errors', async () => {
    telegram.fail('copyMessage', 3, { error_code: 403, description: 'Forbidden: bot was blocked by the user' });
    telegram.fail('copyMessage', 4, { error_code: 400, description: 'Bad Request: chat not found' });
    telegram.fail('copyMessage', 5, { error_code: 429, description: 'Too Many Requests: retry after 1', parameters: { retry_after: 1 } }, 1);
    const from = await start('Yangilik!');
    const result = await finished('completed');
    assert.deepEqual([result.total, result.sent, result.blocked, result.failed], [44, 42, 1, 1]);

    const copies = telegram.calls.slice(from).filter((c) => c.method === 'copyMessage');
    const perUser = Map.groupBy(copies, (c) => c.chat_id);
    assert.equal(perUser.size, 44);
    assert.ok(!perUser.has(45), 'users who blocked the bot are skipped');
    assert.ok(!perUser.has(ADMIN_ID));
    for (const [id, list] of perUser) assert.equal(list.length, id === 5 ? 2 : 1, `user ${id}`);
    for (const { at } of copies) {
      assert.ok(copies.filter((c) => c.at >= at && c.at < at + 900).length <= 30, 'stays below 30 messages per second');
    }
    assert.equal((await db.collection('users').findOne({ telegramId: 3 })).isBlocked, true);
    await waitFor(() => /Tarqatma yakunlandi/.test(admin.last().text), 'the report');
    const log = await db.collection('adminlogs').findOne({ action: 'broadcast.completed' });
    assert.deepEqual(log.newValue, { total: 44, sent: 42, blocked: 1, failed: 1 });
  });

  test('a restart interrupts it cleanly and it resumes without duplicates', async () => {
    const from = await start('Ikkinchi xabar');
    await waitFor(() => telegram.calls.slice(from).filter((c) => c.method === 'copyMessage').length >= 20, 'the first batch');
    assert.equal(await server.stop(), 0, server.output());
    const paused = await finished('interrupted');
    assert.ok(paused.sent < paused.total);
    server = await startServer({ telegram, uri: database.uri });
    await server.ready();
    await admin.press('Davom ettirish');
    await waitFor(() => db.collection('broadcasts').findOne({ _id: paused._id, status: 'completed' }), 'completion');
    const ids = telegram.calls.slice(from).filter((c) => c.method === 'copyMessage').map((c) => c.chat_id);
    assert.equal(ids.length, 43);
    assert.equal(new Set(ids).size, 43);
  });

  test('a user who blocks and unblocks the bot is tracked', async () => {
    const chat = { id: 7, type: 'private' };
    const change = (status) => ({ my_chat_member: { chat, from: { id: 7, is_bot: false, first_name: 'U7' }, date: 1, new_chat_member: { status, user: { id: 100000 } }, old_chat_member: { status: 'member', user: { id: 100000 } } } });
    const isBlocked = async () => (await db.collection('users').findOne({ telegramId: 7 })).isBlocked;
    telegram.push(change('kicked'));
    await waitFor(isBlocked, 'blocked');
    telegram.push(change('member'));
    await waitFor(async () => !(await isBlocked()), 'unblocked');
  });
} else {
  test('broadcast', { skip });
}
