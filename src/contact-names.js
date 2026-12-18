import fs from 'node:fs';
import path from 'node:path';

function clean(value) {
  return typeof value === 'string' ? value.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/gu, ' ').trim().slice(0, 120) : '';
}

export class ContactNames {
  constructor(dir, macContacts = null) {
    this.file = path.join(dir, 'contact-names.json');
    this.macContacts = macContacts;
    this.names = new Map();
    if (fs.existsSync(this.file)) {
      for (const [id, value] of Object.entries(JSON.parse(fs.readFileSync(this.file, 'utf8')))) this.names.set(id, value);
    }
  }
  update(contacts) {
    let changed = false;
    for (const contact of contacts) {
      let ids = [...new Set([contact.id, contact.lid, contact.phoneNumber].filter(id => typeof id === 'string' && id))];
      if (!ids.length) continue;
      const previous = ids.map(id => this.names.get(id)).find(Boolean) || {};
      const entry = { ...previous };
      ids = [...new Set([...ids, ...(previous.ids || [])])].sort();
      entry.ids = ids;
      if (contact.name !== undefined) entry.saved = clean(contact.name);
      if (contact.notify !== undefined) entry.publicName = clean(contact.notify);
      if (contact.verifiedName !== undefined) entry.verified = clean(contact.verifiedName);
      const phone = ids.find(id => /@(?:s\.whatsapp\.net|c\.us|hosted)$/.test(id)) ||
        (typeof contact.phoneNumber === 'string' && contact.phoneNumber.startsWith('+') ? contact.phoneNumber : '');
      if (phone) entry.phone = phone;
      for (const id of ids) {
        if (JSON.stringify(this.names.get(id)) !== JSON.stringify(entry)) {
          this.names.set(id, entry);
          changed = true;
        }
      }
    }
    if (changed) {
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(Object.fromEntries(this.names)), { mode: 0o600 });
      fs.renameSync(tmp, this.file);
    }
  }
  resolve(id, fallback = '') {
    const entry = this.names.get(id) || {};
    const macName = this.macContacts?.lookup(entry.phone || id);
    return macName || entry.saved || entry.publicName || entry.verified || clean(fallback);
  }
}
