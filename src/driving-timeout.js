import { languageCode } from './language.js';

const prompts = {
  en: ['Driving mode will shut down soon. Reply YES to keep it on for another', 'hour', 'hours', 'or NO to turn it off now.'],
  es: ['El modo conducción se apagará pronto. Responde SÍ para mantenerlo activo durante', 'hora más', 'horas más', 'o NO para apagarlo ahora.'],
  fr: ['Le mode conduite va bientôt s’arrêter. Répondez OUI pour le garder actif pendant', 'heure de plus', 'heures de plus', 'ou NON pour l’arrêter maintenant.'],
  de: ['Der Fahrmodus wird bald beendet. Antworte JA, um ihn weiter aktiv zu halten für', 'Stunde', 'Stunden', 'oder NEIN, um ihn jetzt zu beenden.'],
  it: ['La modalità guida si spegnerà presto. Rispondi SÌ per mantenerla attiva per', 'altra ora', 'altre ore', 'o NO per spegnerla ora.'],
  pt: ['O modo de condução vai desligar em breve. Responda SIM para o manter ativo por mais', 'hora', 'horas', 'ou NÃO para desligar agora.'],
  nl: ['De rijmodus stopt binnenkort. Antwoord JA om deze actief te houden voor', 'uur', 'uur', 'of NEE om nu te stoppen.'],
  ca: ['El mode de conducció s’apagarà aviat. Respon SÍ per mantenir-lo actiu durant', 'hora més', 'hores més', 'o NO per apagar-lo ara.']
};
const yes = new Set(['yes', 'si', 'oui', 'ja', 'sim']);
const no = new Set(['no', 'non', 'nein', 'nao', 'nee']);

export function shutdownWarning(hours, language = 'en') {
  const [start, one, many, end] = prompts[languageCode(language)];
  return start + ' ' + hours + ' ' + (hours === 1 ? one : many) + ' ' + end;
}

export function shutdownAnswer(text) {
  const value = String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/[.!?,]+$/u, '').trim();
  return yes.has(value) ? 'yes' : no.has(value) ? 'no' : null;
}

// A recent successful reply postpones expiry until the activity window ends.
export function expiryAction({ deadline, lastReplyAt = 0, warningDeadline = 0 }, now, activityWindow) {
  if (warningDeadline) return now >= warningDeadline ? { type: 'stop' } : { type: 'wait' };
  if (now < deadline) return { type: 'wait' };
  if (lastReplyAt && now < lastReplyAt + activityWindow)
    return { type: 'defer', until: lastReplyAt + activityWindow };
  return { type: 'warn' };
}
