import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { MessagesDb } from '../src/messages-db.js';

const exec = promisify(execFile);
const sqlite = '/usr/bin/sqlite3';

test('reads only new direct iMessages from the configured sender', { skip: !fs.existsSync(sqlite) }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'messages-test-'));
  const dbPath = path.join(dir, 'chat.db');
  const sql = statement => exec(sqlite, [dbPath, statement]);
  try {
    await sql(`
      CREATE TABLE message (guid TEXT, text TEXT, handle_id INTEGER, is_from_me INTEGER,
        service TEXT, associated_message_type INTEGER);
      CREATE TABLE handle (id TEXT);
      CREATE TABLE chat (guid TEXT);
      CREATE TABLE chat_message_join (chat_id INTEGER, message_id INTEGER);
      INSERT INTO handle VALUES ('+34100000123'), ('+34000000999');
      INSERT INTO chat VALUES ('iMessage;-;+34100000123'), ('iMessage;+;chat123');
      INSERT INTO message VALUES ('old', 'old', 1, 0, 'iMessage', 0);
      INSERT INTO chat_message_join VALUES (1, 1);
    `);
    const db = new MessagesDb({ address: '+34100000123', dbPath });
    await db.initialize();
    await sql(`
      INSERT INTO message VALUES
        ('new', '!tesla BTON', 1, 0, 'iMessage', 0),
        ('out', 'outgoing', 1, 1, 'iMessage', 0),
        ('other', 'other sender', 2, 0, 'iMessage', 0),
        ('group', 'group message', 1, 0, 'iMessage', 0),
        ('sms', 'SMS', 1, 0, 'SMS', 0),
        ('late', NULL, 1, 0, 'iMessage', 0);
      INSERT INTO chat_message_join VALUES (1,2), (1,3), (1,4), (2,5), (1,6), (1,7);
    `);
    const received = [];
    const receive = message => received.push(message);
    await db.pollOnce(receive);
    await db.pollOnce(receive);
    assert.deepEqual(received, [{ id: 'imessage:new', from: '+34100000123', text: '!tesla BTON' }]);
    await sql("UPDATE message SET text = 'later' WHERE guid = 'late';");
    await db.pollOnce(receive);
    assert.equal(received[1].text, 'later');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('reports database errors without exposing query details', async () => {
  const db = new MessagesDb({ address: 'test@example.com', run: async () => { throw new Error('private data'); } });
  await assert.rejects(db.initialize(), /Cannot read Messages database/);
});

test('tracks the outgoing question and its later delivery', { skip: !fs.existsSync(sqlite) }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'messages-delivery-'));
  const dbPath = path.join(dir, 'chat.db');
  const sql = statement => exec(sqlite, [dbPath, statement]);
  try {
    await sql(`CREATE TABLE message (guid TEXT, text TEXT, is_from_me INTEGER, service TEXT, date_delivered INTEGER);
      CREATE TABLE chat (guid TEXT);
      CREATE TABLE chat_message_join (chat_id INTEGER, message_id INTEGER);
      INSERT INTO chat VALUES ('iMessage;-;+34100000123'), ('iMessage;+;group');
      INSERT INTO message VALUES ('old', 'Who?', 1, 'iMessage', 0);
      INSERT INTO chat_message_join VALUES (1, 1);`);
    const db = new MessagesDb({ address: '+34100000123', dbPath });
    const afterRow = await db.outgoingBaseline();
    await sql(`INSERT INTO message VALUES ('group', 'Who?', 1, 'iMessage', 0), ('new', 'Who?', 1, 'iMessage', 0);
      INSERT INTO chat_message_join VALUES (2, 2), (1, 3);`);
    assert.deepEqual(await db.questionDelivery({ afterRow, text: 'Who?' }), { guid: 'new', deliveredAt: null });
    await sql("UPDATE message SET date_delivered = 750000000000000000 WHERE guid = 'new';");
    assert.deepEqual(await db.questionDelivery({ afterRow, guid: 'new', text: 'Who?' }),
      { guid: 'new', deliveredAt: 1728307200000 });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
