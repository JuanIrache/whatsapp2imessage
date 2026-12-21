// Only predefined fields and values can be logged. Never pass message content or IDs.
const languages = new Set(['eng', 'spa', 'fra', 'deu', 'ita', 'por', 'nld', 'cat', 'und']);
const schemas = {
  'settings': { messageLanguage: ['en', 'es', 'fr', 'de', 'it', 'pt', 'nl', 'ca'],
    imageDescriptions: 'boolean', imageTranslation: 'boolean', imageOcr: 'boolean', voiceTranscription: 'boolean',
    managedVision: 'boolean', composeEnabled: 'boolean', macContacts: 'boolean',
    drivingConfirmation: 'boolean', forwardOriginalUrls: 'boolean' },
  'contact.resolve': { idType: ['phone', 'lid', 'other'], source: ['mac', 'saved', 'profile', 'verified', 'fallback', 'empty'],
    macEnabled: 'boolean', phoneMapped: 'boolean', macMatch: ['disabled', 'no-phone', 'not-found', 'matched'] },
  'vision.language': { requested: ['en', 'es', 'fr', 'de', 'it', 'pt', 'nl', 'ca'],
    detected: languages, stage: ['initial', 'translation'] },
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
      if (rule === 'boolean' ? typeof value === 'boolean' :
        (Array.isArray(rule) ? rule.includes(value) : rule.has(value))) safe[key] = value;
    }
    write('[debug] ' + event + ' ' + JSON.stringify(safe));
  };
}
