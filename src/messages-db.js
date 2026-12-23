import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import os from 'node:os';
import path from 'node:path';
import { normalizeHandle } from './imessage.js';

const exec = promisify(execFile);
const sqlString = value => "'" + value.replaceAll("'", "''") + "'";

// Messages uses seconds or nanoseconds since 2001, depending on macOS.
export function messageDate(raw) {
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return null;
  const milliseconds = 978307200000 + (value > 1e12 ? value / 1e6 : value * 1000);
  return Number.isSafeInteger(Math.round(milliseconds)) ? Math.round(milliseconds) : null;
}

function directChat(chat, address) {
  if (typeof chat !== 'string') return false;
  const match = chat.match(/^(?:iMessage|any);-;(.+)$/i);
  return Boolean(match && normalizeHandle(match[1]) === address);
}

function databaseMessage(row, address) {
  const from = normalizeHandle(row.sender);
  if (from !== address || !row.guid || typeof row.text !== 'string' || !row.text.trim()) return null;
  let chat = row.chat;
  // Some direct chats use the "any" prefix in the database.
  if (typeof chat === 'string' && chat.startsWith('any;-;')) chat = 'iMessage;-;' + chat.slice(6);
  if (typeof chat !== 'string' || !chat.startsWith('iMessage;-;') ||
      normalizeHandle(chat.slice('iMessage;-;'.length)) !== from) return null;
  return { id: 'imessage:' + row.guid, from, text: row.text };
}

// Use SQLite's read-only connection so committed WAL entries are visible too.
export class MessagesDb {
  constructor({ address, dbPath = path.join(os.homedir(), 'Library/Messages/chat.db'), run = exec }) {
    this.address = normalizeHandle(address);
    this.dbPath = dbPath;
    this.run = run;
    this.baseline = 0;
    this.cursor = 0;
    this.seen = new Set();
  }
  async query(sql) {
    try {
      const { stdout } = await this.run('/usr/bin/sqlite3',
        ['-readonly', '-json', '-cmd', '.timeout 2000', this.dbPath, sql],
        { timeout: 10000, maxBuffer: 8 * 1024 * 1024 });
      return stdout.trim() ? JSON.parse(stdout) : [];
    } catch (error) {
      // sqlite errors can contain SQL and private identifiers.
      throw new Error('Cannot read Messages database. Check Full Disk Access, database path and sqlite3 compatibility.');
    }
  }
  async initialize() {
    const rows = await this.query('SELECT COALESCE(MAX(ROWID), 0) AS id FROM message;');
    const id = Number(rows[0]?.id);
    if (!Number.isSafeInteger(id) || id < 0) throw new Error('Invalid Messages database cursor');
    this.baseline = this.cursor = id;
  }
  async outgoingBaseline() {
    const rows = await this.query('SELECT COALESCE(MAX(ROWID), 0) AS id FROM message;');
    const id = Number(rows[0]?.id);
    if (!Number.isSafeInteger(id) || id < 0) throw new Error('Invalid Messages database cursor');
    return id;
  }
  async questionDelivery({ afterRow, guid, text }) {
    if (!Number.isSafeInteger(afterRow) || afterRow < 0) return null;
    const match = guid ? `m.guid = ${sqlString(guid)}` : `m.ROWID > ${afterRow} AND m.text = ${sqlString(text)}`;
    const rows = await this.query(`
      SELECT m.guid, m.date_delivered AS delivered, c.guid AS chat
      FROM message m JOIN chat_message_join j ON j.message_id = m.ROWID
      JOIN chat c ON c.ROWID = j.chat_id
      WHERE ${match} AND m.is_from_me = 1 AND m.service = 'iMessage'
      ORDER BY m.ROWID ASC LIMIT 100;`);
    const row = rows.find(item => item.guid && directChat(item.chat, this.address));
    return row ? { guid: row.guid, deliveredAt: messageDate(row.delivered) } : null;
  }
  async pollOnce(onMessage) {
    // Revisit recent rows in case text or chat links were added after insertion.
    const floor = Math.max(this.baseline, this.cursor - 100);
    const rows = await this.query(`
      SELECT m.ROWID AS id, m.guid, m.text, h.id AS sender, c.guid AS chat
      FROM message m
      JOIN handle h ON h.ROWID = m.handle_id
      JOIN chat_message_join j ON j.message_id = m.ROWID
      JOIN chat c ON c.ROWID = j.chat_id
      WHERE m.ROWID > ${floor} AND m.is_from_me = 0
        AND m.service = 'iMessage' AND COALESCE(m.associated_message_type, 0) = 0
        AND lower(h.id) = lower(${sqlString(this.address)})
      ORDER BY m.ROWID ASC;`);
    for (const row of rows) {
      const id = Number(row.id);
      if (!Number.isSafeInteger(id) || id <= floor) continue;
      if (id > this.cursor && row.text == null)
        console.warn('Messages database: incoming text is stored in an unsupported format');
      this.cursor = Math.max(this.cursor, id);
      if (this.seen.has(id)) continue;
      const message = databaseMessage(row, this.address);
      if (!message) continue;
      await onMessage(message);
      this.seen.add(id);
    }
    for (const id of this.seen) if (id <= floor) this.seen.delete(id);
  }
  async listen(onMessage, interval = 1000) {
    if (!Number.isSafeInteger(interval) || interval < 500) throw new Error('Database poll interval must be at least 500 ms');
    await this.initialize();
    let busy = false;
    let lastError = 0;
    const poll = async () => {
      if (busy) return;
      busy = true;
      try { await this.pollOnce(onMessage); }
      catch (error) {
        if (Date.now() - lastError > 30000) {
          console.error('Messages database poll failed:', error.message);
          lastError = Date.now();
        }
      } finally { busy = false; }
    };
    const timer = setInterval(poll, interval);
    console.log('Messages database polling every', interval, 'ms');
    return { close() { clearInterval(timer); } };
  }
}
