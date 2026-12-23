import { contactId } from './contact-names.js';
import { languageCode } from './language.js';

export function reactionMode(value = 'mine') {
  if (!['none', 'mine', 'all'].includes(value)) throw new Error('FORWARD_REACTIONS must be none, mine or all');
  return value;
}

// Keep only author metadata, never message bodies.
export class MessageAuthors {
  constructor(limit = 5000) { this.limit = limit; this.entries = new Map(); }
  remember(key) {
    if (!key?.remoteJid || !key.id || typeof key.fromMe !== 'boolean') return;
    const id = key.remoteJid + ':' + key.id;
    this.entries.set(id, key.fromMe ? { own: true } :
      { own: false, id: contactId(key.participant || (!key.remoteJid.endsWith('@g.us') ? key.remoteJid : '')) });
    if (this.entries.size > this.limit) this.entries.delete(this.entries.keys().next().value);
  }
  resolve(key, chat, ownIds = []) {
    if (!key) return null;
    const participant = contactId(key.participant);
    if (key.fromMe === true || (participant && ownIds.map(contactId).includes(participant))) return { own: true };
    const cached = this.entries.get((chat || key.remoteJid) + ':' + key.id);
    if (cached) return cached;
    if (participant) return { own: false, id: participant };
    if (key.fromMe === false && chat && !chat.endsWith('@g.us')) return { own: false, id: chat };
    return null;
  }
}

const reactions = {
  en: ['reacted', 'to your message', 'to a message from', 'to a message'],
  es: ['reaccionó', 'a tu mensaje', 'a un mensaje de', 'a un mensaje'],
  fr: ['a réagi', 'à votre message', 'à un message de', 'à un message'],
  de: ['reagierte', 'auf deine Nachricht', 'auf eine Nachricht von', 'auf eine Nachricht'],
  it: ['ha reagito', 'al tuo messaggio', 'a un messaggio di', 'a un messaggio'],
  pt: ['reagiu', 'à tua mensagem', 'a uma mensagem de', 'a uma mensagem'],
  nl: ['reageerde', 'op je bericht', 'op een bericht van', 'op een bericht'],
  ca: ['ha reaccionat', 'al teu missatge', 'a un missatge de', 'a un missatge']
};

export function reactionText(label, { emoji, own, author }, language = 'en') {
  const [verb, yours, named, generic] = reactions[languageCode(language)];
  return label + ' ' + verb + ' ' + emoji + ' ' + (own ? yours : author ? named + ' ' + author : generic) + '.';
}
