import { languageCode } from './language.js';

const wording = {
  en: ['Who were you replying to?', 'Message could not be sent because the recipient was unclear.'],
  es: ['¿A quién respondías?', 'No se pudo enviar el mensaje porque el destinatario no estaba claro.'],
  fr: ['À qui répondiez-vous ?', 'Le message n’a pas pu être envoyé car le destinataire était ambigu.'],
  de: ['Wem hast du geantwortet?', 'Die Nachricht konnte wegen eines unklaren Empfängers nicht gesendet werden.'],
  it: ['A chi stavi rispondendo?', 'Impossibile inviare il messaggio perché il destinatario era ambiguo.'],
  pt: ['A quem estava a responder?', 'Não foi possível enviar a mensagem porque o destinatário era incerto.'],
  nl: ['Aan wie antwoordde je?', 'Het bericht kon niet worden verzonden omdat de ontvanger onduidelijk was.'],
  ca: ['A qui responies?', 'No s’ha pogut enviar el missatge perquè el destinatari era ambigu.']
};

export const CHOICE_WINDOW_MS = 30000;
export const CHOICE_EXPIRY_MS = 120000;

function label(value) {
  return String(value || '').replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/gu, ' ').trim().slice(0, 60);
}

// Each chat appears once, even when several people post in the same group.
export function planReply(text, recent, now = Date.now()) {
  const body = String(text || '').trim();
  const sorted = [...recent].sort((a, b) => b.at - a.at);
  const seen = new Set();
  const chats = sorted.filter(item => {
    if (!item.chat || seen.has(item.chat)) return false;
    seen.add(item.chat);
    return true;
  });
  if (!body || !chats.length) return { type: 'none' };
  const fresh = chats.filter(item => now - item.at >= 0 && now - item.at <= CHOICE_WINDOW_MS);
  if (fresh.length < 2) return { type: 'send', chat: chats[0].chat, body };
  if (fresh.length > 26) return { type: 'failed' };
  return { type: 'ask', body, choices: fresh.map(item => ({
    chat: item.chat, sender: item.group ? '' : label(item.sender), group: label(item.group)
  })) };
}

export function question(choices, language = 'en') {
  const [prompt] = wording[languageCode(language)];
  return prompt + '\n' + choices.map((item, index) =>
    String.fromCharCode(65 + index) + ') ' + (item.group || item.sender || '—')
  ).join('\n');
}

export function failureMessage(language = 'en') {
  return wording[languageCode(language)][1];
}

function normalized(value) {
  return String(value).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

function containsName(answer, name) {
  const escaped = normalized(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!escaped) return false;
  return new RegExp('(?:^|[^\\p{L}\\p{N}])' + escaped + '(?=$|[^\\p{L}\\p{N}])', 'u').test(answer);
}

// Accept a letter or a name in a short selection. Conflicting matches are rejected.
export function selectChoice(answer, choices) {
  const input = normalized(answer);
  if (!input || input.length > 120 || /\b(not|no|never|neither|ninguno|ninguna|pas|nicht)\b/u.test(input)) return null;
  const matches = new Set();
  const letter = input.match(/^(?:(?:option|opcion|opción|letter|letra|choose|elijo|to|para)\s+)?([a-z])(?:\s*[).,:;!?-]|\s+|$)/u);
  if (letter) {
    const index = letter[1].charCodeAt(0) - 97;
    if (index >= 0 && index < choices.length) matches.add(index);
  }
  choices.forEach((item, index) => {
    if (containsName(input, item.group || item.sender)) matches.add(index);
  });
  return matches.size === 1 ? choices[[...matches][0]] : null;
}
