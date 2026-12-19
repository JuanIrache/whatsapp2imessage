import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const exec = promisify(execFile);
const script = fileURLToPath(new URL('../scripts/read-contacts.js', import.meta.url));

export function phoneKey(value, countryCode = '') {
  const input = String(value || '').trim();
  const jid = input.match(/^(\d+)(?::\d+)?@(?:s\.whatsapp\.net|c\.us|hosted)$/);
  if (jid) return '+' + jid[1];
  if (input.includes('@') || !/^[+\d\s().-]+$/.test(input)) return '';
  let digits = input.replace(/\D/g, '');
  if (input.startsWith('00')) digits = digits.slice(2);
  else if (!input.startsWith('+')) {
    if (!countryCode) return '';
    digits = countryCode + digits.replace(/^0/, '');
  }
  return /^\d{7,15}$/.test(digits) ? '+' + digits : '';
}

export class MacContacts {
  constructor(countryCode = '', run = exec) {
    if (countryCode && !/^\d{1,3}$/.test(countryCode)) throw new Error('Invalid MAC_CONTACTS_COUNTRY_CODE');
    this.countryCode = countryCode;
    this.run = run;
    this.names = new Map();
  }
  async refresh() {
    try {
      const { stdout } = await this.run('/usr/bin/osascript', ['-l', 'JavaScript', script],
        { timeout: 180000, maxBuffer: 16 * 1024 * 1024 });
      const names = new Map();
      for (const contact of JSON.parse(stdout)) {
        const name = String(contact.name || '').replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/gu, ' ').trim().slice(0, 120);
        if (!name) continue;
        for (const phone of contact.phones || []) {
          const key = phoneKey(phone, this.countryCode);
          if (!key) continue;
          if (names.has(key) && names.get(key) !== name) names.set(key, '');
          else if (!names.has(key)) names.set(key, name);
        }
      }
      this.names = names;
      const count = [...names.values()].filter(Boolean).length;
      if (count) console.log('Mac Contacts loaded:', count, 'unique phone numbers');
      else console.warn('Mac Contacts returned no unique phone numbers. Check Contacts sync, country code and permissions.');
    } catch { console.warn('Mac Contacts could not be read. Check Contacts and Automation permissions.'); }
  }
  lookup(id) { return this.names.get(phoneKey(id, this.countryCode)) || ''; }
}
