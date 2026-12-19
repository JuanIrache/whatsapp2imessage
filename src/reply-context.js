import { languageCode } from './language.js';

const phrases = {
  en: ['replied to a message', 'replied to a message from'],
  es: ['respondió a un mensaje', 'respondió a un mensaje de'],
  fr: ['a répondu à un message', 'a répondu à un message de'],
  de: ['hat auf eine Nachricht geantwortet', 'hat auf eine Nachricht geantwortet von'],
  it: ['ha risposto a un messaggio', 'ha risposto a un messaggio di'],
  pt: ['respondeu a uma mensagem', 'respondeu a uma mensagem de'],
  nl: ['heeft op een bericht geantwoord', 'heeft op een bericht geantwoord van'],
  ca: ['ha respost a un missatge', 'ha respost a un missatge de']
};

export function replyContext(message) {
  if (!message) return null;
  for (const part of Object.values(message)) {
    if (part?.contextInfo?.quotedMessage) return part.contextInfo;
  }
  return null;
}

const yourself = { en: 'you', es: 'ti', fr: 'vous', de: 'dir', it: 'te', pt: 'você', nl: 'jou', ca: 'tu' };

export function replyPhrase(sender, language, quotedName = '', own = false) {
  const code = languageCode(language);
  if (own) quotedName = yourself[code];
  const [generic, named] = phrases[code];
  return sender + ' ' + (quotedName ? named + ' ' + quotedName : generic);
}
