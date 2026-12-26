import { languageCode } from './language.js';

export const drivingEvents = new Set(['BTON', 'BTOFF', 'LEAVE', 'ARRIVE']);
const controls = new Set([...drivingEvents, 'ON', 'OFF', 'STATUS']);

const endReasons = {
  en: ['Driving mode ended', 'OFF command', 'Bluetooth disconnected', 'arrived home'],
  es: ['Modo conducción desactivado', 'comando OFF', 'Bluetooth desconectado', 'llegada a casa'],
  fr: ['Mode conduite arrêté', 'commande OFF', 'Bluetooth déconnecté', 'retour à la maison'],
  de: ['Fahrmodus beendet', 'OFF-Befehl', 'Bluetooth getrennt', 'zu Hause angekommen'],
  it: ['Modalità guida disattivata', 'comando OFF', 'Bluetooth disconnesso', 'arrivo a casa'],
  pt: ['Modo de condução desativado', 'comando OFF', 'Bluetooth desligado', 'chegada a casa'],
  nl: ['Rijmodus gestopt', 'OFF-opdracht', 'Bluetooth verbroken', 'thuis aangekomen'],
  ca: ['Mode de conducció desactivat', 'ordre OFF', 'Bluetooth desconnectat', 'arribada a casa']
};

export function drivingEnded(reason, language = 'en') {
  const [message, off, bluetooth, home] = endReasons[languageCode(language)];
  const detail = { OFF: off, BTOFF: bluetooth, ARRIVE: home }[reason];
  if (!detail) throw new Error('Unknown driving end reason');
  return message + ' (' + detail + ').';
}

export function validatePrefix(prefix) {
  if (!/^\S{1,64}$/.test(prefix)) throw new Error('CONTROL_PREFIX must be 1–64 non-whitespace characters');
  return prefix;
}

// Ordinary messages, including bare control words, remain WhatsApp replies.
export function parseControl(text, prefix) {
  const input = text.trim();
  if (input === prefix) return { invalid: true };
  if (!input.startsWith(prefix) || !/\s/.test(input[prefix.length] || '')) return null;
  const command = input.slice(prefix.length).trim().toUpperCase();
  return controls.has(command) ? { command } : { invalid: true };
}

export function startupDrivingSettings(env) {
  function boolean(key, fallback) {
    const value = env[key] || String(fallback);
    if (!['true', 'false'].includes(value)) throw new Error(key + ' must be true or false');
    return value === 'true';
  }
  return {
    driving: boolean('START_DRIVING_ON', false),
    home: boolean('START_AT_HOME', true),
    bluetooth: boolean('START_BLUETOOTH_CONNECTED', false)
  };
}

export class DrivingSignals {
  constructor({ bluetooth = false, away = false } = {}) {
    this.bluetooth = bluetooth;
    this.away = away;
  }
  update(event) {
    switch (event) {
      case 'BTON': this.bluetooth = true; break;
      case 'BTOFF': this.bluetooth = false; break;
      case 'LEAVE': this.away = true; break;
      case 'ARRIVE': this.away = false; break;
      default: throw new Error('Unknown driving event');
    }
    return this.bluetooth && this.away;
  }
}
