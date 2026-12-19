import { readFileSync } from 'node:fs';

const lists = JSON.parse(readFileSync(new URL('../assets/profanity.json', import.meta.url), 'utf8'));
const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function profanityFilter(replacement = '') {
  if (!replacement) return value => value;
  const words = [...new Set(Object.values(lists).flat().map(word => word.trim()).filter(Boolean))]
    .sort((a, b) => b.length - a.length);
  const pattern = new RegExp('(?<![\\p{L}\\p{N}_])(?:' + words.map(escape).join('|') + ')(?![\\p{L}\\p{N}_])', 'giu');
  return value => typeof value === 'string' ? value.replace(pattern, () => replacement) : value;
}
