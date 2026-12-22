import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ADMIN_ID, createPerson, freshDatabase, seedDatabase, skip, startFakeTelegram, startServer, waitFor } from './helpers.js';

if (!skip) {
  let telegram, database, server;
  const channelButtons = (person) => person.buttons().map((b) => b.url ?? b.text);

  before(async () => {
    telegram = await startFakeTelegram();
    database = await freshDatabase('channels');
    await seedDatabase(database.uri);
    server = await startServer({ telegram, uri: database.uri });
    await server.ready();
  });
  after(async () => {
    assert.equal(await server.stop(), 0, server.output());
    assert.doesNotMatch(server.output(), / ERROR /, server.output());
    assert.deepEqual(telegram.problems, []);
    telegram.close();
    await database.close();
  });

  test('the shop opens only after joining every channel', async () => {
    const buyer = createPerson(telegram, { id: 1 });
    telegram.left.add('@FUZZY_PAY:1').add('@FUZZYuz:1');
    await buyer.say('/start');
    assert.match(buyer.last().text, /kanallarimizga obuna bo‘ling/);
    assert.deepEqual(channelButtons(buyer), ['https://t.me/FUZZY_PAY', 'https://t.me/FUZZYuz', '✅ Obuna bo‘ldim']);

    telegram.left.delete('@FUZZY_PAY:1');
    await buyer.press('Obuna bo‘ldim');
    assert.match(buyer.alert(), /Hali hamma kanallarga/);
    assert.deepEqual(channelButtons(buyer), ['https://t.me/FUZZYuz', '✅ Obuna bo‘ldim']);

    telegram.left.delete('@FUZZYuz:1');
    await buyer.press('Obuna bo‘ldim');
    assert.match(buyer.last().text, /Xush kelibsiz[^]*PUBG Mobile UC/);

    telegram.left.add('@FUZZYuz:1');
    await buyer.press('Xaridni boshlash');
    assert.match(buyer.last().text, /kanallarimizga/, 'leaving a channel closes the shop again');
    await buyer.pressData('h:0');
    assert.doesNotMatch(buyer.last().text, /kanallarimizga/, 'orders stay open');
  });

  test('the admin is never asked', async () => {
    telegram.left.add(`@FUZZYuz:${ADMIN_ID}`);
    const admin = createPerson(telegram, { id: ADMIN_ID });
    await admin.say('/start');
    assert.match(admin.last().text, /Xush kelibsiz/);
  });

  test('a channel the bot cannot check is asked once and never locks customers out', async () => {
    telegram.fail('getChatMember', '@Clime_reall', { error_code: 400, description: 'Bad Request: member list is inaccessible' });
    const buyer = createPerson(telegram, { id: 2 });
    await buyer.say('/start');
    assert.deepEqual(channelButtons(buyer), ['https://t.me/Clime_reall', '✅ Obuna bo‘ldim']);
    await buyer.press('Obuna bo‘ldim');
    assert.match(buyer.last().text, /Xush kelibsiz/);
    await buyer.say('/start');
    assert.match(buyer.last().text, /Xush kelibsiz/);
  });

  test('the log names the channels where the bot is not an administrator', async () => {
    assert.equal(await server.stop(), 0);
    server = await startServer({ telegram, uri: database.uri });
    await server.ready();
    await waitFor(() => /administrator[^\n]*Clime_reall/.test(server.output()), 'the warning');
  });
}
