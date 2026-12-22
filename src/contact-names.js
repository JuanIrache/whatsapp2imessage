import fs from 'node:fs';
import path from 'node:path';

// Device-qualified JIDs can refer to the same contact as the bare JID.
export function contactId(value) {
  return typeof value === 'string' ? value.replace(/:\d+(?=@(?:s\.whatsapp\.net|c\.us|hosted|lid)$)/, '') : '';
}

export function linkPhoneIdentity(names, id, alternate) {
  const pair = [contactId(id), contactId(alternate)];
  const lid = pair.find(value => /^\d+@lid$/.test(value));
  const phone = pair.find(value => /^\d+@(?:s\.whatsapp\.net|c\.us|hosted)$/.test(value));
  if (lid && phone) names.update([{ id: lid, phoneNumber: phone }]);
}

function clean(value) {
  return typeof value === 'string' ? value.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/gu, ' ').trim().slice(0, 120) : '';
}

export class ContactNames {
  constructor(dir, macContacts = null, debug = () => {}) {
    this.file = path.join(dir, 'contact-names.json');
    this.macContacts = macContacts;
    this.debug = debug;
    this.names = new Map();
    if (fs.existsSync(this.file)) {
      for (const [id, value] of Object.entries(JSON.parse(fs.readFileSync(this.file, 'utf8')))) this.names.set(id, value);
    }
  }
  update(contacts) {
    let changed = false;
    for (const contact of contacts) {
      let ids = [...new Set([contact.id, contact.lid, contact.phoneNumber].map(contactId).filter(id => typeof id === 'string' && id))];
      if (!ids.length) continue;
      const previous = ids.map(id => this.names.get(id)).filter(Boolean);
      const entry = {};
      for (const old of previous) {
        for (const [key, value] of Object.entries(old)) {
          if (key !== 'ids' && value && !entry[key]) entry[key] = value;
        }
      }
      ids = [...new Set([...ids, ...previous.flatMap(item => item.ids || [])])].sort();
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
    const entry = this.names.get(contactId(id)) || this.names.get(id) || {};
    const macName = this.macContacts?.lookup(entry.phone || id);
    const fallbackName = clean(fallback);
    const source = macName ? 'mac' : entry.saved ? 'saved' : entry.publicName ? 'profile' :
      entry.verified ? 'verified' : fallbackName ? 'fallback' : 'empty';
    const idType = /@lid$/.test(contactId(id)) ? 'lid' :
      /@(?:s\.whatsapp\.net|c\.us|hosted)$/.test(contactId(id)) ? 'phone' : 'other';
    const phoneMapped = Boolean(entry.phone) || idType === 'phone';
    const macMatch = !this.macContacts ? 'disabled' : macName ? 'matched' :
      !phoneMapped ? 'no-phone' : this.macContacts.matchStatus(entry.phone || id);
    this.debug('contact.resolve', { idType, source, macEnabled: Boolean(this.macContacts), phoneMapped, macMatch,
      macState: this.macContacts?.state || 'disabled', countryCodeConfigured: Boolean(this.macContacts?.countryCode),
      id, phone: entry.phone || (idType === 'phone' ? id : ''), macName: macName || '',
      savedName: entry.saved || '', profileName: entry.publicName || '', fallbackName });
    return macName || entry.saved || entry.publicName || entry.verified || fallbackName;
  }
}
