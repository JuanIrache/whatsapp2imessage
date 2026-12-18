import { randomUUID } from 'node:crypto';
import { normalizePhone } from './core.js';
import { mediaFileType } from './media.js';

export function normalizeHandle(value) {
  const handle = String(value || '').trim();
  return handle.includes('@') ? handle.toLowerCase() : normalizePhone(handle);
}

export function validHandle(handle) {
  return /^\+[1-9]\d{6,14}$/.test(handle) || /^[^\s@;]+@[^\s@;]+\.[^\s@;]+$/.test(handle);
}

export class BlueBubbles {
  constructor({ url, password, address, chatGuid }) {
    this.url = new URL(url);
    if (!['http:', 'https:'].includes(this.url.protocol) || this.url.username || this.url.password ||
        this.url.search || this.url.hash) throw new Error('Invalid BLUEBUBBLES_URL');
    this.address = normalizeHandle(address);
    if (!validHandle(this.address)) throw new Error('Set IMESSAGE_ADDRESS to your iPhone number or email');
    if (!password) throw new Error('Set BLUEBUBBLES_PASSWORD');
    this.password = password;
    this.chatGuid = chatGuid || 'iMessage;-;' + this.address;
    if (!this.chatGuid.startsWith('iMessage;-;') ||
        normalizeHandle(this.chatGuid.slice('iMessage;-;'.length)) !== this.address)
      throw new Error('IMESSAGE_CHAT_GUID must be a direct iMessage chat for IMESSAGE_ADDRESS');
  }
  async send(text) {
    const url = new URL(this.url.toString().replace(/\/$/, '') + '/api/v1/message/text');
    url.searchParams.set('guid', this.password);
    let response;
    try {
      response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chatGuid: this.chatGuid, message: text, method: 'apple-script', tempGuid: 'temp-' + randomUUID() }),
        signal: AbortSignal.timeout(30000), redirect: 'error' });
    } catch { throw new Error('BlueBubbles request failed (check URL and connectivity)'); }
    if (!response.ok) throw new Error('BlueBubbles HTTP ' + response.status);
    const result = await response.json();
    if (result.status && result.status >= 400) throw new Error('BlueBubbles rejected message');
  }
  async sendAttachment({ bytes, mime }) {
    const file = mediaFileType(mime);
    const url = new URL(this.url.toString().replace(/\/$/, '') + '/api/v1/message/attachment');
    url.searchParams.set('guid', this.password);
    const form = new FormData();
    form.set('chatGuid', this.chatGuid);
    form.set('tempGuid', 'temp-' + randomUUID());
    form.set('method', 'apple-script');
    form.set('name', file.name);
    form.set('attachment', new Blob([bytes], { type: file.mime }), file.name);
    let response;
    try {
      response = await fetch(url, { method: 'POST', body: form, signal: AbortSignal.timeout(120000), redirect: 'error' });
    } catch { throw new Error('BlueBubbles attachment request failed'); }
    if (!response.ok) throw new Error('BlueBubbles attachment HTTP ' + response.status);
    const result = await response.json();
    if (result.status && result.status >= 400) throw new Error('BlueBubbles rejected attachment');
  }
}
