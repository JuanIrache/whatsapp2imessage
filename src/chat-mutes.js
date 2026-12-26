import fs from 'node:fs';
import path from 'node:path';
import { contactId } from './contact-names.js';

// WhatsApp supplies an expiry timestamp, or a very large value for an indefinite mute.
export function muteUntil(value) {
  if (value === null || value === 0 || value === '0') return 0;
  if (value === undefined) return null;
  const number = Number(typeof value === 'object' ? value.toString() : value);
  if (!Number.isFinite(number)) return null;
  if (number < 0 || number >= 1e15) return -1;
  if (number === 0) return 0;
  return Math.round(number < 1e12 ? number * 1000 : number);
}

export class ChatMutes {
  constructor(dir, debug = () => {}) {
    this.debug = debug;
    this.file = path.join(dir, 'chat-mutes.json');
    this.entries = new Map();
    this.aliases = new Map();
    if (fs.existsSync(this.file)) {
      const saved = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.entries = new Map(Object.entries(saved.entries || {}));
      this.aliases = new Map(Object.entries(saved.aliases || {}));
    }
  }
  save() {
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ entries: Object.fromEntries(this.entries),
      aliases: Object.fromEntries(this.aliases) }), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
  }
  key(id) {
    const normalized = contactId(id);
    return this.aliases.get(normalized) || normalized;
  }
  link(...ids) {
    if (this.linkIds(ids)) this.save();
  }
  linkIds(ids) {
    const keys = [...new Set(ids.map(id => this.key(id)).filter(Boolean))];
    if (keys.length < 2) return false;
    const primary = keys[0];
    const latest = keys.map(key => this.entries.get(key)).filter(Boolean)
      .sort((a, b) => b.updated - a.updated)[0];
    if (latest) this.entries.set(primary, latest);
    for (const key of keys.slice(1)) {
      this.entries.delete(key);
      for (const [alias, target] of this.aliases) if (target === key) this.aliases.set(alias, primary);
      this.aliases.set(key, primary);
    }
    return true;
  }
  update(chats, snapshot = false, source = snapshot ? 'history' : 'update') {
    let changed = false;
    for (const chat of chats || []) {
      if (!chat?.id) continue;
      if (this.linkIds([chat.id, chat.lidJid, chat.pnJid])) changed = true;
      const key = this.key(chat.id);
      const hasMute = Object.hasOwn(chat, 'muteEndTime') && chat.muteEndTime !== undefined;
      if (!hasMute && !snapshot) continue;
      // Baileys emits null for an unmute and 0 when a mute action has no expiry.
      // A history snapshot may also contain 0 for an unmuted chat.
      const until = hasMute && source === 'update' && chat.muteEndTime === 0 ? -1 :
        hasMute ? muteUntil(chat.muteEndTime) : 0;
      this.debug('mute.sync', { chat: chat.id, source, hasMute,
        until: until === null ? 'invalid' : String(until) });
      if (until === null) continue;
      if (this.entries.get(key)?.until === until) continue;
      this.entries.set(key, { until, updated: Date.now() });
      changed = true;
    }
    if (changed) this.save();
  }
  status(id, now = Date.now()) {
    const until = this.entries.get(this.key(id))?.until;
    if (typeof until !== 'number') return 'unknown';
    if (until === -1 || until > now) return 'muted';
    return until === 0 ? 'unmuted' : 'expired';
  }
  isMuted(id, now = Date.now()) {
    return this.status(id, now) === 'muted';
  }
}
