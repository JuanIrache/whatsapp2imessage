import fs from 'node:fs';
import path from 'node:path';

export class Store {
  constructor(dir) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    this.file = path.join(dir, 'state.json');
    this.data = { until: 0, recent: [], contacts: null, seen: [], countDay: '', count: 0 };
    if (fs.existsSync(this.file)) Object.assign(this.data, JSON.parse(fs.readFileSync(this.file, 'utf8')));
    delete this.data.cost;
    if (!Array.isArray(this.data.contacts)) {
      const chats = new Set();
      this.data.contacts = [...this.data.recent].sort((a, b) => b.at - a.at).filter(item => {
        if (!item.chat || chats.has(item.chat)) return false;
        chats.add(item.chat);
        return true;
      }).slice(0, 100);
    }
    // Require a fresh activation after every restart.
    this.data.until = 0;
    this.save();
  }
  save() {
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
  }
  active() { return this.data.until > 0; }
  activate(hours) { if (!this.active()) this.data.recent = []; this.data.until = Date.now() + hours * 3600000; this.save(); }
  extendUntil(until) { this.data.until = until; this.save(); }
  stop() { this.data.until = 0; this.save(); }
  remember(chat, sender, group) {
    this.data.recent = this.data.recent.filter(x => !(x.chat === chat && x.sender === sender));
    this.data.recent.push({ chat, sender, group, at: Date.now() });
    this.data.recent = this.data.recent.slice(-100);
    this.save();
  }
  recent(hours) { return this.data.recent.filter(x => Date.now() - x.at < hours * 3600000); }
  trackContact(chat, sender, group) {
    if (!chat) return;
    const previous = this.data.contacts.find(item => item.chat === chat);
    this.data.contacts = this.data.contacts.filter(item => item.chat !== chat);
    const fallback = chat.split('@')[0];
    this.data.contacts.unshift({ chat, sender: (sender && sender !== fallback ? sender : previous?.sender) || fallback,
      group: (group && group !== chat ? group : previous?.group || group) || '',
      at: Date.now(), count: (previous?.count || 0) + 1 });
    this.data.contacts = this.data.contacts.slice(0, 100);
    this.save();
  }
  recentContacts() { return this.data.contacts.map(item => ({ ...item })); }
  mergeContacts(items) {
    const contacts = new Map(this.data.contacts.map(item => [item.chat, item]));
    for (const item of items) {
      const previous = contacts.get(item.chat);
      if (!previous || item.at > previous.at) contacts.set(item.chat, {
        ...item, sender: item.sender || previous?.sender || '', group: item.group || previous?.group || '',
        count: Math.max(item.count || 0, previous?.count || 0)
      });
      else if ((item.count || 0) > (previous.count || 0)) previous.count = item.count;
    }
    this.data.contacts = [...contacts.values()].sort((a, b) => b.at - a.at).slice(0, 100);
    this.save();
  }
  has(id) { return this.data.seen.includes(id); }
  mark(id) { this.data.seen.push(id); this.data.seen = this.data.seen.slice(-2000); this.save(); }
  reserve(limit) {
    const day = new Date().toISOString().slice(0, 10);
    if (this.data.countDay !== day) { this.data.countDay = day; this.data.count = 0; }
    if (this.data.count >= limit) return false;
    this.data.count++;
    this.save();
    return true;
  }
}
