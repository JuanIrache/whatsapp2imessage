import test from 'node:test';
import assert from 'node:assert/strict';
import { MessageAuthors, reactionMode } from '../src/reactions.js';
import { formatReaction, formatMessage, formatMedia } from '../src/core.js';

test('reaction settings default to mine and reject unknown values', () => {
  assert.equal(reactionMode(), 'mine');
  for (const mode of ['none', 'mine', 'all']) assert.equal(reactionMode(mode), mode);
  assert.throws(() => reactionMode('some'), /FORWARD_REACTIONS/);
});

test('identify quoted and reacted-to messages, including device-qualified own IDs', () => {
  const authors = new MessageAuthors(2);
  const chat = '123@g.us';
  authors.remember({ remoteJid: chat, id: 'mine', fromMe: true });
  authors.remember({ remoteJid: chat, id: 'other', fromMe: false, participant: '456@lid' });
  assert.deepEqual(authors.resolve({ id: 'mine' }, chat), { own: true });
  assert.deepEqual(authors.resolve({ id: 'other' }, chat), { own: false, id: '456@lid' });
  assert.deepEqual(authors.resolve({ participant: '789:2@lid' }, chat, ['789@lid']), { own: true });
  assert.deepEqual(authors.resolve({ fromMe: true }, chat), { own: true });
  assert.equal(authors.resolve({ id: 'unknown' }, chat), null);
  authors.remember({ remoteJid: chat, id: 'third', fromMe: true });
  assert.equal(authors.resolve({ id: 'mine' }, chat), null);
});

test('format reactions and replies to the user in the configured language', () => {
  assert.equal(formatReaction('Ana', 'Family', { emoji: '👍', own: true }, 'es'), 'Ana (Family) reaccionó 👍 a tu mensaje.');
  assert.equal(formatReaction('Ana', '', { emoji: '❤️', author: 'José' }, 'es'), 'Ana reaccionó ❤️ a un mensaje de José.');
  assert.equal(formatReaction('Ana', '', { emoji: '👍' }), 'Ana reacted 👍 to a message.');
  assert.equal(formatMessage('Ana', '', 'Hola', 'es', { own: true }), 'Ana te respondió: Hola');
});

test('labels media replies to your messages', () => {
  assert.equal(formatMedia('Ana', '', 'image', '', 'en', { own: true }), 'Ana replied to you: sent an image');
});
