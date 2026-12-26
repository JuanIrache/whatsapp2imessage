import fs from 'node:fs/promises';
import path from 'node:path';
import makeWASocket, { useMultiFileAuthState, DisconnectReason, downloadMediaMessage, normalizeMessageContent } from '@whiskeysockets/baileys';
import { pairingQr } from './pairing-qr.js';
import { extractContent } from './core.js';
import { replyContext } from './reply-context.js';
import { collectMedia } from './media.js';
import { ContactNames, contactId, linkPhoneIdentity } from './contact-names.js';
import { MacContacts } from './mac-contacts.js';
import { ChatMutes } from './chat-mutes.js';
import { MessageAuthors, reactionMode } from './reactions.js';

const quiet = { level: 'silent', trace() {}, debug() {}, info() {}, warn() {}, error() {}, fatal() {},
  child() { return this; } };

export async function startWhatsApp({ dir, onMessage, onActivity = () => {}, onHistory = () => {},
  useMacContacts = false, countryCode = '', ignoreMuted = true, syncFullHistory = false, reactions = 'mine',
  onStatus = () => {}, onQr = () => {}, openPreview = true, debug = () => {} }) {
  const authDir = path.join(dir, 'whatsapp-auth');
  const pairing = pairingQr(dir, { openPreview });
  await fs.mkdir(authDir, { recursive: true, mode: 0o700 });
  await pairing.clear();
  const { state, saveCreds } = await useMultiFileAuthState(authDir);
  let current = null;
  let connected = false;
  let retry = null;
  const seen = new Set();
  const authors = new MessageAuthors();
  const reactionSetting = reactionMode(reactions);
  const seenReactions = new Set();
  const macContacts = useMacContacts ? new MacContacts(countryCode, undefined, debug) : null;
  const contactNames = new ContactNames(dir, macContacts, debug);
  const mutes = new ChatMutes(dir, debug);
  const contactsReady = macContacts?.refresh();
  if (macContacts) {
    setInterval(() => void macContacts.refresh(), 30 * 60 * 1000).unref();
  }

  function connect() {
    current = makeWASocket({ auth: state, logger: quiet, markOnlineOnConnect: false,
      syncFullHistory, ...(syncFullHistory ? { shouldSyncHistoryMessage: () => true } : {}),
      generateHighQualityLinkPreview: false });
    const instance = current;
    const updateNames = contacts => contactNames.update(contacts);
    instance.ev.on('contacts.upsert', updateNames);
    instance.ev.on('contacts.update', updateNames);
    instance.ev.on('lid-mapping.update', ({ lid, pn }) => {
      linkPhoneIdentity(contactNames, lid, pn);
      mutes.link(lid, pn);
    });
    instance.ev.on('chats.upsert', chats => mutes.update(chats, false, 'upsert'));
    instance.ev.on('chats.update', chats => mutes.update(chats, false, 'update'));
    instance.ev.on('messaging-history.set', ({ chats, contacts, messages }) => {
      for (const msg of messages || []) authors.remember(msg.key);
      updateNames(contacts || []);
      mutes.update(chats || [], true);
      onHistory(chats || [], contacts || []);
    });
    instance.ev.on('creds.update', () => saveCreds().catch(err => console.error('Credential save failed:', err.message)));
    instance.ev.on('connection.update', async update => {
      if (instance !== current) return;
      if (update.qr) {
        onStatus('pairing');
        void onQr(update.qr);
        await pairing.update(update.qr);
      }
      if (update.connection === 'open') {
        connected = true;
        onStatus('connected');
        void onQr(null);
        await pairing.clear();
        console.log('WhatsApp connected');
      }
      if (update.connection === 'close') {
        connected = false;
        onStatus('disconnected');
        void onQr(null);
        await pairing.clear();
        const status = update.lastDisconnect?.error?.output?.statusCode;
        if (status === DisconnectReason.loggedOut) {
          onStatus('logged out');
          console.error('WhatsApp logged out. Stop the service and remove the saved auth directory to pair again.');
          return;
        }
        console.warn('WhatsApp disconnected; reconnecting');
        clearTimeout(retry);
        retry = setTimeout(connect, 5000);
      }
    });
    const ownIds = () => [instance.user?.id, instance.user?.lid, state.creds.me?.id, state.creds.me?.lid]
      .filter(Boolean).map(contactId);
    async function resolveName(id, alternate = '', fallback = '') {
      if (!alternate && /@lid$/.test(id || '')) {
        try { alternate = await instance.signalRepository.lidMapping.getPNForLID(id); }
        catch { /* No locally available phone mapping. */ }
      }
      linkPhoneIdentity(contactNames, id, alternate);
      return contactNames.resolve(id, fallback || (id || '').split('@')[0]);
    }
    function skipMuted(chat, source) {
      const status = mutes.status(chat);
      const skipped = ignoreMuted && status === 'muted';
      debug('mute.check', { chat, source, status, outcome: skipped ? 'skipped' : 'allowed', enabled: ignoreMuted });
      return skipped;
    }
    instance.ev.on('messages.reaction', async events => {
      if (reactionSetting === 'none') return;
      for (const { key, reaction } of events) {
        const chat = key?.remoteJid;
        const actor = reaction?.key;
        if (!chat || !actor || actor.fromMe || !reaction.text ||
          chat === 'status@broadcast' || chat.endsWith('@newsletter') || chat.endsWith('@broadcast')) continue;
        const eventId = chat + ':' + (actor.id || '') + ':' + reaction.text;
        if (actor.id && seenReactions.has(eventId)) continue;
        if (actor.id) {
          seenReactions.add(eventId);
          if (seenReactions.size > 2000) seenReactions.delete(seenReactions.values().next().value);
        }
        const target = authors.resolve(key, chat, ownIds());
        if (reactionSetting === 'mine' && !target?.own) continue;
        if (skipMuted(chat, 'reaction')) continue;
        try {
          await contactsReady;
          let group = '';
          if (chat.endsWith('@g.us')) {
            try { group = (await instance.groupMetadata(chat)).subject || chat; }
            catch { group = chat; }
          }
          const sender = await resolveName(group ? actor.participant : chat, group ? actor.participantAlt : actor.remoteJidAlt);
          const author = target?.id ? await resolveName(target.id) : '';
          await onMessage({ chat, sender, group, reaction: { emoji: reaction.text, own: Boolean(target?.own), author } });
        } catch (err) { console.error('WhatsApp reaction forwarding failed:', err.message); }
      }
    });
    instance.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return;
      for (const msg of messages) {
        authors.remember(msg.key);
        const chat = msg.key?.remoteJid;
        if (!chat || chat === 'status@broadcast' || chat.endsWith('@newsletter') || chat.endsWith('@broadcast')) continue;
        if (!chat.endsWith('@g.us')) mutes.link(chat, msg.key.remoteJidAlt);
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
        if (!msg.key.fromMe && skipMuted(chat, 'message')) {
          debug('mute.decision', { chat, outcome: 'skipped' });
          onActivity({ chat, sender: contactNames.resolve(chat), group });
          continue;
        }
        if (msg.key.fromMe) {
          onActivity({ chat, sender: contactNames.resolve(chat), group });
          continue;
        }
        await contactsReady;
        const senderId = group ? msg.key.participant : chat;
        let alternate = group ? msg.key.participantAlt : msg.key.remoteJidAlt;
        if (!alternate && /@lid$/.test(senderId || '')) {
          try { alternate = await instance.signalRepository.lidMapping.getPNForLID(senderId); }
          catch { /* No locally available phone mapping. */ }
        }
        linkPhoneIdentity(contactNames, senderId, alternate);
        const sender = contactNames.resolve(senderId, msg.pushName || (senderId || chat).split('@')[0]);
        const mediaMessage = normalizeMessageContent(msg.message);
        const context = replyContext(mediaMessage);
        let reply = null;
        if (context) {
          const target = authors.resolve({ id: context.stanzaId, participant: context.participant }, chat, ownIds());
          const own = Boolean(target?.own);
          const name = !own && target?.id ? await resolveName(target.id) : '';
          reply = { name, own };
        }
        const file = mediaMessage?.imageMessage || mediaMessage?.stickerMessage || mediaMessage?.audioMessage ||
          mediaMessage?.videoMessage || mediaMessage?.documentMessage;
        const download = file && !content.viewOnce && !file.viewOnce ? async maxBytes => {
          if (file.fileLength && Number(file.fileLength.toString()) > maxBytes) throw new Error('Attachment exceeds size limit');
          const stream = await downloadMediaMessage(msg, 'stream',
            { options: { signal: AbortSignal.timeout(60000) } },
            { logger: quiet, reuploadRequest: m => instance.updateMediaMessage(m) });
          return { bytes: await collectMedia(stream, maxBytes), mime: file.mimetype };
        } : null;
        try { await onMessage({ chat, sender, group, ...content, reply, download }); }
        catch (err) { console.error('WhatsApp forwarding failed:', err.message); }
      }
    });
  }
  connect();
  return {
    contactName(id, fallback = '') { return contactNames.resolve(id, fallback); },
    isChatMuted(chat) { return ignoreMuted && mutes.isMuted(chat); },
    async sendMessage(chat, content) {
      if (!connected) throw new Error('WhatsApp is disconnected');
      const sent = await current.sendMessage(chat, content);
      authors.remember(sent?.key);
      return sent;
    }
  };
}
