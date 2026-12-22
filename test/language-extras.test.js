import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { formatMessage } from '../src/core.js';
import { replyContext } from '../src/reply-context.js';
import { profanityFilter } from '../src/filter.js';
import { ocrConfig, textFromTsv, recognizeImage } from '../src/ocr.js';
import { nextJoke } from '../src/jokes.js';

test('quoted messages identify the author without repeating the quote', () => {
  const info = { participant: '123@s.whatsapp.net', quotedMessage: { conversation: 'private quote' } };
  assert.equal(replyContext({ extendedTextMessage: { contextInfo: info } }), info);
  assert.equal(replyContext({ conversation: 'hello' }), null);
  assert.equal(formatMessage('Ana', 'Family', 'Hello', 'en', { name: 'John Doe' }),
    'Ana (Family) replied to John Doe: Hello');
  assert.equal(formatMessage('Ana', '', 'Hi', 'en', { own: true }), 'Ana replied to you: Hi');
  assert.equal(formatMessage('Ana', '', 'Hola', 'es', { name: '' }), 'Ana respondió a un mensaje: Hola');
});

test('filter is opt-in, matches whole words across languages and preserves replacement literally', () => {
  assert.equal(profanityFilter()('shit'), 'shit');
  const filter = profanityFilter('$BEEP');
  assert.equal(filter('Shit, mierda! collons. class'), '$BEEP, $BEEP! $BEEP. class');
  assert.equal(filter(null), null);
});

test('OCR requires confident, substantial text and cleans temporary files', async () => {
  const header = 'level page block par line word left top width height conf text'.split(' ').join('\t');
  const rows = ['1\t1\t0\t0\t0\t0\t0\t0\t1000\t1000\t-1\t'];
  for (let i = 1; i <= 3; i++)
    rows.push(['5', '1', '1', '1', String(i), '1', '0', '0', '800', '80', '95', 'Newspaper headline text here'].join('\t'));
  const tsv = [header, ...rows].join('\n');
  assert.match(textFromTsv(tsv), /Newspaper headline/);
  assert.equal(textFromTsv(header + '\n' + rows[0]), null);
  assert.deepEqual(ocrConfig({}, 'es'), { enabled: false });
  assert.equal(ocrConfig({ IMAGE_OCR: 'true' }, 'es').languages, 'spa');
  assert.equal(ocrConfig({ IMAGE_OCR: 'true', TESSERACT_LANGUAGES: 'chi_sim+eng' }, 'en').languages, 'chi_sim+eng');
  assert.throws(() => ocrConfig({ IMAGE_OCR: 'true', TESSERACT_LANGUAGES: '../bad' }, 'en'));
  let input;
  const result = await recognizeImage(Buffer.from('test'), { binary: 'tesseract', languages: 'eng', timeout: 1 },
    async (binary, args) => { input = args[0]; assert.equal(binary, 'tesseract'); return { stdout: tsv }; });
  assert.match(result, /Newspaper/);
  await assert.rejects(fs.stat(input), { code: 'ENOENT' });
});

test('each language has unique jokes and does not repeat within a cycle', async () => {
  const jokes = JSON.parse(await fs.readFile(new URL('../assets/jokes.json', import.meta.url), 'utf8'));
  for (const [language, entries] of Object.entries(jokes)) {
    assert.ok(entries.length >= 10, language);
    assert.ok(entries.every(joke => typeof joke === 'string' && joke.trim()), language);
    const drawn = new Set(entries.map(() => nextJoke(language)));
    assert.equal(drawn.size, entries.length);
  }
});
