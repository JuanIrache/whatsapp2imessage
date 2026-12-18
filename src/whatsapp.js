import fs from 'node:fs/promises';
import path from 'node:path';
import makeWASocket, { useMultiFileAuthState, DisconnectReason, downloadMediaMessage, normalizeMessageContent } from '@whiskeysockets/baileys';
import QRCode from 'qrcode';
import { extractContent } from './core.js';
import { collectMedia } from './media.js';
import { ContactNames } from './contact-names.js';
import { MacContacts } from './mac-contacts.js';

const quiet = { level: 'silent', trace() {}, debug() {}, info() {}, warn() {}, error() {}, fatal() {},
  child() { return this; } };

export async function startWhatsApp({ dir, onMessage, onActivity = () => {}, onHistory = () => {},
  useMacContacts = false, countryCode = '' }) {
  const authDir = path.join(dir, 'whatsapp-auth');
  const qrFile = path.join(dir, 'pairing.png');
  await fs.mkdir(authDir, { recursive: true, mode: 0o700 });
  await fs.rm(qrFile, { force: true });
  const { state, saveCreds } = await useMultiFileAuthState(authDir);
  let current = null;
  let connected = false;
  let retry = null;
  const seen = new Set();
  const macContacts = useMacContacts ? new MacContacts(countryCode) : null;
  const contactNames = new ContactNames(dir, macContacts);
  if (macContacts) {
    void macContacts.refresh();
    setInterval(() => void macContacts.refresh(), 30 * 60 * 1000).unref();
  }

  function connect() {
    current = makeWASocket({ auth: state, logger: quiet, markOnlineOnConnect: false,
      syncFullHistory: false, generateHighQualityLinkPreview: false });
    const instance = current;
    const updateNames = contacts => contactNames.update(contacts);
    instance.ev.on('contacts.upsert', updateNames);
    instance.ev.on('contacts.update', updateNames);
    instance.ev.on('messaging-history.set', ({ chats, contacts }) => {
      updateNames(contacts || []);
      onHistory(chats || [], contacts || []);
    });
    instance.ev.on('creds.update', () => saveCreds().catch(err => console.error('Credential save failed:', err.message)));
    instance.ev.on('connection.update', async update => {
      if (instance !== current) return;
      if (update.qr) {
        try {
          await QRCode.toFile(qrFile + '.tmp', update.qr, { type: 'png', width: 600, mode: 0o600 });
          await fs.chmod(qrFile + '.tmp', 0o600);
          await fs.rename(qrFile + '.tmp', qrFile);
          console.log('WhatsApp pairing QR updated:', qrFile, '(copy securely over SSH)');
          if (process.stdout.isTTY) console.log(await QRCode.toString(update.qr, { type: 'terminal', small: true }));
        } catch (err) { console.error('QR generation failed:', err.message); }
      }
      if (update.connection === 'open') {
        connected = true;
        await fs.rm(qrFile, { force: true });
        console.log('WhatsApp connected');
      }
      if (update.connection === 'close') {
        connected = false;
        await fs.rm(qrFile, { force: true });
        const status = update.lastDisconnect?.error?.output?.statusCode;
        if (status === DisconnectReason.loggedOut) {
          console.error('WhatsApp logged out. Stop the service and remove the saved auth directory to pair again.');
          return;
        }
        console.warn('WhatsApp disconnected; reconnecting');
        clearTimeout(retry);
        retry = setTimeout(connect, 5000);
      }
    });
    instance.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return;
      for (const msg of messages) {
        const chat = msg.key?.remoteJid;
        if (!chat || chat === 'status@broadcast' || chat.endsWith('@newsletter') || chat.endsWith('@broadcast')) continue;
        const id = chat + ':' + msg.key.id;
        if (seen.has(id)) continue;
        seen.add(id);
        if (seen.size > 2000) seen.delete(seen.values().next().value);
        const content = extractContent(msg.message);
        if (!content) continue;
        let group = '';
        if (chat.endsWith('@g.us')) {
          try { group = (await instance.groupMetadata(chat)).subject || chat; }
          catch { group = chat; }
        }
        if (msg.key.fromMe) {
          onActivity({ chat, sender: contactNames.resolve(chat), group });
          continue;
        }
        const senderId = group ? msg.key.participant : chat;
        const sender = contactNames.resolve(senderId, msg.pushName || (senderId || chat).split('@')[0]);
        const mediaMessage = normalizeMessageContent(msg.message);
        const file = mediaMessage?.imageMessage || mediaMessage?.stickerMessage || mediaMessage?.audioMessage ||
          mediaMessage?.videoMessage || mediaMessage?.documentMessage;
        const download = file && !content.viewOnce && !file.viewOnce ? async maxBytes => {
          if (file.fileLength && Number(file.fileLength.toString()) > maxBytes) throw new Error('Attachment exceeds size limit');
          const stream = await downloadMediaMessage(msg, 'stream',
            { options: { signal: AbortSignal.timeout(60000) } },
            { logger: quiet, reuploadRequest: m => instance.updateMediaMessage(m) });
          return { bytes: await collectMedia(stream, maxBytes), mime: file.mimetype };
        } : null;
        try { await onMessage({ chat, sender, group, ...content, download }); }
        catch (err) { console.error('WhatsApp forwarding failed:', err.message); }
      }
    });
  }
  connect();
  return {
    contactName(id, fallback = '') { return contactNames.resolve(id, fallback); },
    async sendMessage(chat, content) {
      if (!connected) throw new Error('WhatsApp is disconnected');
      return current.sendMessage(chat, content);
    }
  };
}
