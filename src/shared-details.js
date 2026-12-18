function cleanDetail(value) {
  return typeof value === 'string'
    ? value.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/gu, ' ').trim().slice(0, 240) : '';
}

function unescapeVcard(value) {
  return value.replace(/\\([nN,;\\])/g, (_, char) => /[nN]/.test(char) ? ' ' : char);
}

function contactName(contact) {
  const displayName = cleanDetail(contact?.displayName);
  if (displayName) return displayName;
  const card = typeof contact?.vcard === 'string' ? contact.vcard : '';
  const lines = card.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const formatted = lines.map(line => /^FN(?:;[^:]*)?:(.*)$/i.exec(line)).find(Boolean);
  if (formatted) return cleanDetail(unescapeVcard(formatted[1]));
  const structured = lines.map(line => /^N(?:;[^:]*)?:(.*)$/i.exec(line)).find(Boolean);
  if (!structured) return '';
  const [family, given, additional, prefix, suffix] = structured[1].split(';').map(unescapeVcard);
  return cleanDetail([prefix, given, additional, family, suffix].filter(Boolean).join(' '));
}

export function sharedDetail(message, media) {
  if (media === 'contact') {
    if (message.contactMessage) return contactName(message.contactMessage) || null;
    const array = message.contactsArrayMessage;
    const names = (array?.contacts || []).map(contactName).filter(Boolean);
    if (names.length) return names.slice(0, 10).join(', ') + (names.length > 10 ? ', …' : '');
    return cleanDetail(array?.displayName) || null;
  }
  if (media === 'location') {
    const location = message.locationMessage;
    return cleanDetail(location?.name) || cleanDetail(location?.address) ||
      cleanDetail(message.liveLocationMessage?.caption) || null;
  }
  return null;
}
