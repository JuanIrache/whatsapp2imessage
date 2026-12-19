import { readFileSync } from 'node:fs';
import { randomInt } from 'node:crypto';

const jokes = JSON.parse(readFileSync(new URL('../assets/jokes.json', import.meta.url), 'utf8'));
const bags = new Map();
const last = new Map();

// Shuffle without replacement so a language's entire collection is used before repeating.
export function nextJoke(language) {
  let bag = bags.get(language);
  if (!bag?.length) {
    bag = [...jokes[language]];
    for (let i = bag.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    if (bag.length > 1 && bag.at(-1) === last.get(language))
      [bag[0], bag[bag.length - 1]] = [bag.at(-1), bag[0]];
    bags.set(language, bag);
  }
  const joke = bag.pop();
  last.set(language, joke);
  return joke;
}
