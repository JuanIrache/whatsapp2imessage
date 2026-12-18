import { languageCode } from './language.js';

const notices = {
  en: ['Driving mode is on. The time is', 'Choose a contact. Reply with a letter and your message.', 'Finish the current recipient selection first.', 'Message selection cancelled.', 'Delivery could not be confirmed. Check WhatsApp before retrying.'],
  es: ['Modo conducción activado. Son las', 'Elige un contacto. Responde con una letra y tu mensaje.', 'Termina primero la selección actual.', 'Selección cancelada.', 'No se pudo confirmar la entrega. Revisa WhatsApp antes de reintentar.'],
  fr: ['Mode conduite activé. Il est', 'Choisissez un destinataire. Répondez avec une lettre et votre message.', 'Terminez la sélection en cours.', 'Sélection annulée.', 'Livraison non confirmée. Vérifiez WhatsApp avant de réessayer.'],
  de: ['Fahrmodus ist aktiv. Es ist', 'Wähle einen Empfänger. Antworte mit einem Buchstaben und deiner Nachricht.', 'Beende zuerst die aktuelle Auswahl.', 'Auswahl abgebrochen.', 'Zustellung nicht bestätigt. Prüfe WhatsApp vor einem neuen Versuch.'],
  it: ['Modalità guida attiva. Sono le', 'Scegli un destinatario. Rispondi con una lettera e il messaggio.', 'Completa prima la selezione in corso.', 'Selezione annullata.', 'Consegna non confermata. Controlla WhatsApp prima di riprovare.'],
  pt: ['Modo de condução ativo. São', 'Escolha um destinatário. Responda com uma letra e a mensagem.', 'Termine primeiro a seleção atual.', 'Seleção cancelada.', 'Entrega não confirmada. Verifique o WhatsApp antes de tentar novamente.'],
  nl: ['Rijmodus is aan. Het is', 'Kies een ontvanger. Antwoord met een letter en je bericht.', 'Rond eerst de huidige keuze af.', 'Keuze geannuleerd.', 'Bezorging niet bevestigd. Controleer WhatsApp voordat je opnieuw probeert.'],
  ca: ['Mode de conducció activat. Són les', 'Tria un destinatari. Respon amb una lletra i el missatge.', 'Acaba primer la selecció actual.', 'Selecció cancel·lada.', 'No s’ha pogut confirmar el lliurament. Revisa WhatsApp abans de tornar-ho a provar.']
};
const jokes = {
  en: ['Why did the bicycle fall over? It was two tired.', 'What do clouds wear? Thunderwear.', 'Why was the calendar nervous? Its days were numbered.'],
  es: ['¿Qué hace una abeja en el gimnasio? ¡Zum-ba!', '¿Qué le dice un techo a otro? Techo de menos.', '¿Qué hace un pez? Nada.'],
  fr: ['Que dit une imprimante à une autre ? Tu as du papier ou c’est juste une impression ?', 'Que fait une fraise sur un cheval ? Tagada, tagada !'],
  de: ['Was macht ein Keks unter einem Baum? Krümel.', 'Was ist orange und wandert durch die Berge? Eine Wanderine.'],
  it: ['Cosa dice una mucca con gli occhi chiusi? Il latte concentrato.', 'Cosa fa una pecora sull’erba? Il prato.'],
  pt: ['O que o zero disse para o oito? Belo cinto!', 'O que a parede disse para a outra? A gente se encontra na esquina.'],
  nl: ['Wat zegt de ene muur tegen de andere? Ik zie je op de hoek.', 'Wat is groen en zit op een hek? Kermit met hoogtevrees.'],
  ca: ['Què fa una abella al gimnàs? Zum-ba!', 'Què fa un peix? Neda.']
};
const lastJoke = new Map();

function nextJoke(language) {
  const choices = jokes[language].filter(joke => joke !== lastJoke.get(language));
  const joke = choices[Math.floor(Math.random() * choices.length)];
  lastJoke.set(language, joke);
  return joke;
}

export function notice(kind, language = 'en') {
  return notices[languageCode(language)][kind];
}

const emptyContacts = {
  en: 'No recent WhatsApp conversations are available.',
  es: 'No hay conversaciones recientes de WhatsApp disponibles.',
  fr: 'Aucune conversation WhatsApp récente disponible.',
  de: 'Keine aktuellen WhatsApp Gespräche verfügbar.',
  it: 'Nessuna conversazione WhatsApp recente disponibile.',
  pt: 'Não há conversas recentes do WhatsApp disponíveis.',
  nl: 'Er zijn geen recente WhatsApp gesprekken beschikbaar.',
  ca: 'No hi ha converses recents de WhatsApp disponibles.'
};
const noMatches = {
  en: 'No matching WhatsApp contacts were found.', es: 'No se encontraron contactos de WhatsApp que coincidan.',
  fr: 'Aucun contact WhatsApp correspondant.', de: 'Keine passenden WhatsApp Kontakte gefunden.',
  it: 'Nessun contatto WhatsApp corrispondente.', pt: 'Nenhum contato do WhatsApp correspondente.',
  nl: 'Geen overeenkomende WhatsApp contacten gevonden.', ca: 'No s’han trobat contactes de WhatsApp coincidents.'
};

export function noContacts(language = 'en', searching = false) {
  return (searching ? noMatches : emptyContacts)[languageCode(language)];
}

export function drivingConfirmation(language = 'en', includeJoke = false, now = new Date()) {
  const code = languageCode(language);
  const time = new Intl.DateTimeFormat(code, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
  return notice(0, code) + ' ' + time + '.' + (includeJoke ? '\n' + nextJoke(code) : '');
}

function escapeRegex(value) { return value.replace(/[.*+?^{}()|[\]\\$]/g, '\\$&'); }

export function parseComposeCommand(text, prefix) {
  const words = prefix.trim().split(/\s+/).map(escapeRegex).join('\\s+');
  const input = String(text || '').trim();
  const prefixMatch = input.match(new RegExp('^' + words + '(?:[\\s.,!?]+(.*))?$', 'iu'));
  if (!prefixMatch) return null;
  const command = (prefixMatch[1] || '').trim().replace(/[.!?,]+$/u, '').trim();
  if (/^(cancel|cancelar)$/iu.test(command)) return { type: 'cancel' };
  const match = command.match(/^(?:message|mensaje|missatge)(?:[\s.,!?]+(.+))?$/iu);
  return match ? { type: 'message', query: (match[1] || '').trim() } : { type: 'invalid' };
}

function searchText(value) {
  return String(value || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

function editDistance(a, b) {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++)
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    previous = current;
  }
  return previous[b.length];
}

function matchScore(name, query) {
  const words = searchText(name).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const terms = searchText(query).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (!terms.length) return Infinity;
  let score = 0;
  for (const term of terms) {
    const best = Math.min(...words.map(word => {
      if (word === term) return 0;
      if (word.startsWith(term)) return 1;
      const limit = term.length >= 7 ? 2 : term.length >= 4 ? 1 : 0;
      if (!limit || Math.abs(word.length - term.length) > limit) return Infinity;
      const distance = editDistance(word, term);
      return distance <= limit ? 1 + distance : Infinity;
    }));
    score += best;
  }
  return score;
}

export function selectContacts(contacts, query = '') {
  const term = String(query || '').trim();
  if (term.length > 60) return [];
  return contacts.map(contact => ({
    contact, score: term ? matchScore(contact.group || contact.sender, term) : 0
  })).filter(item => Number.isFinite(item.score))
    .sort((a, b) => a.score - b.score || (b.contact.count || 0) - (a.contact.count || 0) || b.contact.at - a.contact.at)
    .slice(0, 20).map(item => ({ ...item.contact }));
}

const phonetic = ['alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot', 'golf', 'hotel', 'india', 'juliet',
  'kilo', 'lima', 'mike', 'november', 'oscar', 'papa', 'quebec', 'romeo', 'sierra', 'tango'];

export function parseComposedMessage(text, choices) {
  const input = String(text || '').trim();
  const match = input.match(/^([a-t]|alpha|bravo|charlie|delta|echo|foxtrot|golf|hotel|india|juliet|kilo|lima|mike|november|oscar|papa|quebec|romeo|sierra|tango)(\s*[:.,-]\s*|\s+)(.+)$/isu);
  if (!match) return null;
  const token = match[1].toLowerCase();
  const index = token.length === 1 ? token.charCodeAt(0) - 97 : phonetic.indexOf(token);
  const body = (/\S/u.test(match[2]) ? match[3] : match[3].replace(/^(?:colon|dos puntos)\s+/iu, '')).trim();
  return choices[index] && body ? { chat: choices[index].chat, body } : null;
}

export function composeList(contacts, language = 'en') {
  return notice(1, language) + '\n' + contacts.slice(0, 20).map((contact, index) => {
    const name = String(contact.group || contact.sender || '').replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/gu, ' ').trim().slice(0, 60);
    return String.fromCharCode(65 + index) + ') ' + (name || '—');
  }).join('\n');
}

// Use only chat metadata from the history supplied by WhatsApp.
export function historyContacts(chats = [], contacts = []) {
  const names = new Map(contacts.map(contact => [contact.id, contact.name || contact.notify || contact.verifiedName]));
  return chats.flatMap(chat => {
    const id = chat.id;
    if (!id || !/@(?:s\.whatsapp\.net|lid|g\.us)$/.test(id)) return [];
    const raw = [chat.lastMsgTimestamp, chat.lastMessageRecvTimestamp, chat.conversationTimestamp]
      .map(Number).find(value => Number.isFinite(value) && value > 0);
    const at = raw < 1e12 ? raw * 1000 : raw;
    if (!Number.isSafeInteger(at) || at <= 0 || at > Date.now()) return [];
    const name = names.get(id) || chat.name || chat.displayName || id.split('@')[0];
    return [{ chat: id, sender: id.endsWith('@g.us') ? '' : name, group: id.endsWith('@g.us') ? name : '',
      at, count: Array.isArray(chat.messages) ? chat.messages.length : 0 }];
  });
}
