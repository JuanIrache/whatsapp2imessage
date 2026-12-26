// Debug is opt-in. Only explicitly listed fields are logged, and text is bounded.
const languages = new Set(['eng', 'spa', 'fra', 'deu', 'ita', 'por', 'nld', 'cat', 'und']);
const schemas = {
  'settings': { messageLanguage: ['en', 'es', 'fr', 'de', 'it', 'pt', 'nl', 'ca'],
    imageDescriptions: 'boolean', imageTranslation: 'boolean', imageOcr: 'boolean', voiceTranscription: 'boolean',
    syncFullHistory: 'boolean', ignoreMuted: 'boolean', managedVision: 'boolean', composeEnabled: 'boolean', macContacts: 'boolean',
    drivingConfirmation: 'boolean', forwardOriginalUrls: 'boolean', videoDescriptions: 'boolean', videoTranscription: 'boolean' },
  'contact.resolve': { idType: ['phone', 'lid', 'other'], source: ['mac', 'saved', 'profile', 'verified', 'fallback', 'empty'],
    macEnabled: 'boolean', phoneMapped: 'boolean', macMatch: ['disabled', 'no-phone', 'not-found', 'matched', 'not-loaded', 'ambiguous', 'invalid-phone'],
    macState: ['disabled', 'loading', 'loaded', 'failed'], countryCodeConfigured: 'boolean',
    id: 'text', phone: 'text', macName: 'text', savedName: 'text', profileName: 'text', fallbackName: 'text' },
  'contacts.read': { outcome: ['started', 'loaded', 'empty', 'timeout', 'automation-denied', 'output-too-large', 'invalid-output', 'osascript-failed'],
    people: 'count', uniquePhones: 'count', withoutName: 'count', withoutPhones: 'count',
    unreadable: 'count', invalidPhones: 'count', ambiguousPhones: 'count', elapsedMs: 'count', countryCodeConfigured: 'boolean' },
  'vision.language': { requested: ['en', 'es', 'fr', 'de', 'it', 'pt', 'nl', 'ca'],
    detected: languages, stage: ['initial', 'translation'] },
  'vision.translation': { requested: ['en', 'es', 'fr', 'de', 'it', 'pt', 'nl', 'ca'],
    outcome: ['disabled', 'translated', 'inconclusive', 'english-fallback', 'timeout', 'unavailable', 'exit-failed', 'invalid-output', 'failed'],
    original: 'text', translated: 'text' },
  'mute.sync': { chat: 'text', source: ['history', 'upsert', 'update'], hasMute: 'boolean', until: 'text' },
  'mute.check': { chat: 'text', source: ['message', 'reaction'], status: ['unknown', 'muted', 'unmuted', 'expired'],
    outcome: ['skipped', 'allowed'], enabled: 'boolean' },
  'mute.decision': { chat: 'text', outcome: ['skipped'] },
  'ocr.result': { foundText: 'boolean', failed: 'boolean' }
};

export function createDebug(enabled, write = console.log) {
  if (!enabled) return () => {};
  return (event, fields = {}) => {
    if (!Object.hasOwn(schemas, event)) return;
    const schema = schemas[event];
    const safe = {};
    for (const [key, rule] of Object.entries(schema)) {
      const value = fields[key];
      if (rule === 'text') {
        if (typeof value === 'string') safe[key] = value.slice(0, 500);
      } else if (rule === 'count' ? Number.isSafeInteger(value) && value >= 0 : rule === 'boolean' ? typeof value === 'boolean' :
        (Array.isArray(rule) ? rule.includes(value) : rule.has(value))) safe[key] = value;
    }
    write('[debug] ' + event + ' ' + JSON.stringify(safe));
  };
}
