import test from 'node:test';
import assert from 'node:assert/strict';
import { createDebug } from '../src/debug.js';

test('debug is opt-in and only logs allowlisted values', () => {
  const lines = [];
  createDebug(false, line => lines.push(line))('contact.resolve', { source: 'mac' });
  assert.deepEqual(lines, []);
  const debug = createDebug(true, line => lines.push(line));
  debug('contact.resolve', { source: 'mac', idType: 'lid', macEnabled: true, phoneMapped: false,
    name: 'Private Name', phone: '+123456789', sourceText: 'private message' });
  debug('vision.language', { requested: 'es', detected: 'eng', stage: 'initial', text: 'private message' });
  debug('unknown', { password: 'secret' });
  debug('contact.resolve', { source: 'private name', idType: 'private ID' });
  assert.equal(lines.length, 3);
  assert.match(lines[0], /"source":"mac"/);
  assert.match(lines[1], /"detected":"eng"/);
  assert.match(lines[0], /123456789/);
  assert.doesNotMatch(lines.join(' '), /Private|private|secret/);
});

test('translation text and contact names are bounded and JSON escaped in debug mode', () => {
  const lines = [];
  const debug = createDebug(true, line => lines.push(line));
  debug('vision.translation', { requested: 'es', outcome: 'timeout', original: 'hello\nworld' });
  debug('contact.resolve', { id: 'a'.repeat(600), macName: 'Joe' });
  assert.match(lines[0], /hello\\nworld/);
  assert.equal(JSON.parse(lines[1].split(' ').at(-1)).id.length, 500);
});

test('settings diagnostics omit credentials, paths and arbitrary values', () => {
  const lines = [];
  createDebug(true, line => lines.push(line))('settings', {
    messageLanguage: 'es', imageDescriptions: true, macContacts: false,
    password: 'secret', address: 'private', visionUrl: 'http://private', composeEnabled: 'private'
  });
  assert.match(lines[0], /"messageLanguage":"es"/);
  assert.match(lines[0], /"imageDescriptions":true/);
  assert.doesNotMatch(lines[0], /secret|private|password/);
});
