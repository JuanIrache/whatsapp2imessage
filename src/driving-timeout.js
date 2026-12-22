import { languageCode } from './language.js';

const prompts = {
  en: ['Driving mode will shut down soon. Do you want to keep it on for another', 'hour', 'hours'],
  es: ['El modo conducción se apagará pronto. ¿Quieres mantenerlo activo durante', 'hora más', 'horas más'],
  fr: ['Le mode conduite va bientôt s’arrêter. Voulez-vous le garder actif pendant', 'heure de plus', 'heures de plus'],
  de: ['Der Fahrmodus wird bald beendet. Möchtest du ihn weiter aktiv halten für', 'Stunde', 'Stunden'],
  it: ['La modalità guida si spegnerà presto. Vuoi mantenerla attiva per', 'un’altra ora', 'altre ore'],
  pt: ['O modo de condução vai desligar em breve. Quer mantê-lo ativo por mais', 'hora', 'horas'],
  nl: ['De rijmodus stopt binnenkort. Wil je deze actief houden voor', 'uur', 'uur'],
  ca: ['El mode de conducció s’apagarà aviat. Vols mantenir-lo actiu durant', 'una hora més', 'hores més']
};

const yes = new Set(['yes', 'si', 'oui', 'ja', 'sim']);
const no = new Set(['no', 'non', 'nein', 'nao', 'nee']);

export function shutdownWarning(hours, language = 'en') {
  const code = languageCode(language);
  const [start, one, many] = prompts[code];
  const duration = hours === 1 ? one : many;
  const question = start + ' ' + (hours === 1 && ['it', 'ca'].includes(code) ? duration : hours + ' ' + duration);
  return question + '?';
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
