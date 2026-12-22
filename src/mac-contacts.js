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

// Do not print osascript stderr, which can include contact information.
export function contactReadFailure(error) {
  const detail = String(error?.stderr || '') + ' ' + String(error?.message || '');
  if (error?.killed || error?.code === 'ETIMEDOUT') return 'timeout';
  if (error?.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') return 'output-too-large';
  if (/-1743|-1744|not authorized|not permitted|not allowed/i.test(detail)) return 'automation-denied';
  if (/-1712|timed out/i.test(detail)) return 'timeout';
  if (error instanceof SyntaxError) return 'invalid-output';
  return 'osascript-failed';
}

export class MacContacts {
  constructor(countryCode = '', run = exec, debug = () => {}) {
    if (countryCode && !/^\d{1,3}$/.test(countryCode)) throw new Error('Invalid MAC_CONTACTS_COUNTRY_CODE');
    this.countryCode = countryCode;
    this.run = run;
    this.debug = debug;
    this.state = 'loading';
    this.names = new Map();
  }
  async refresh() {
    const started = Date.now();
    const countryCodeConfigured = Boolean(this.countryCode);
    this.debug('contacts.read', { outcome: 'started', countryCodeConfigured });
    try {
      const { stdout } = await this.run('/usr/bin/osascript', ['-l', 'JavaScript', script],
        { timeout: 180000, maxBuffer: 16 * 1024 * 1024 });
      const data = JSON.parse(stdout);
      const contacts = Array.isArray(data) ? data : data.contacts;
      const stats = { people: data.stats?.people ?? contacts.length, unreadable: data.stats?.unreadable ?? 0,
        withoutName: data.stats?.withoutName ?? 0, withoutPhones: data.stats?.withoutPhones ?? 0,
        invalidPhones: 0, ambiguousPhones: 0 };
      const names = new Map();
      for (const contact of contacts) {
        const name = String(contact.name || '').replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/gu, ' ').trim().slice(0, 120);
        if (!name) continue;
        for (const phone of contact.phones || []) {
          const key = phoneKey(phone, this.countryCode);
          if (!key) { stats.invalidPhones++; continue; }
          if (names.has(key) && names.get(key) !== name) names.set(key, '');
          else if (!names.has(key)) names.set(key, name);
        }
      }
      this.names = names;
      const count = [...names.values()].filter(Boolean).length;
      stats.ambiguousPhones = [...names.values()].filter(value => !value).length;
      this.state = 'loaded';
      this.debug('contacts.read', { outcome: count ? 'loaded' : 'empty', ...stats, uniquePhones: count,
        elapsedMs: Date.now() - started, countryCodeConfigured });
      if (count) console.log('Mac Contacts loaded:', count, 'unique phone numbers');
      else console.warn('Mac Contacts returned no unique phone numbers. Counts:', JSON.stringify(stats),
        'Check Contacts sync, country code and Automation permissions.');
    } catch (error) {
      const outcome = contactReadFailure(error);
      this.state = 'failed';
      this.debug('contacts.read', { outcome, elapsedMs: Date.now() - started, countryCodeConfigured });
      console.warn('Mac Contacts could not be read (' + outcome + '). Check Contacts and Automation permissions.');
    }
  }
  lookup(id) { return this.names.get(phoneKey(id, this.countryCode)) || ''; }
  matchStatus(id) {
    if (this.state !== 'loaded') return 'not-loaded';
    const key = phoneKey(id, this.countryCode);
    if (!key) return 'invalid-phone';
    if (!this.names.has(key)) return 'not-found';
    return this.names.get(key) ? 'matched' : 'ambiguous';
  }
}
