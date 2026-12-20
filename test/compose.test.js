import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { composeList, drivingConfirmation, historyContacts, parseComposeCommand, parseComposedMessage, selectContacts } from '../src/compose.js';
import { Store } from '../src/store.js';

test('recognizes the spoken prefix with an optional contact name', () => {
  assert.deepEqual(parseComposeCommand('Hey WhatsApp', 'Hey WhatsApp'), { type: 'message', query: '' });
  assert.deepEqual(parseComposeCommand('hey whatsapp, Anna.', 'Hey WhatsApp'), { type: 'message', query: 'Anna' });
  assert.deepEqual(parseComposeCommand('Hey WhatsApp cancel', 'Hey WhatsApp'), { type: 'cancel' });
  assert.deepEqual(parseComposeCommand('Hey WhatsApp Family group', 'Hey WhatsApp'), { type: 'message', query: 'Family group' });
  assert.equal(parseComposeCommand('Hey WhatsAppening', 'Hey WhatsApp'), null);
  assert.deepEqual(parseComposeCommand('Hello chat, Ana', 'Hello chat'), { type: 'message', query: 'Ana' });
});

test('ranks common contacts and searches names with small spelling differences', () => {
  const contacts = [
    { chat: '1', sender: 'Anna García', count: 2, at: 30 },
    { chat: '2', sender: 'Annd Jones', count: 5, at: 20 },
    { chat: '3', sender: 'John', count: 10, at: 10 }
  ];
  assert.deepEqual(selectContacts(contacts).map(x => x.chat), ['3', '2', '1']);
  assert.deepEqual(selectContacts(contacts, 'anna').map(x => x.chat), ['1', '2']);
  assert.deepEqual(selectContacts(contacts, 'garcia').map(x => x.chat), ['1']);
  assert.deepEqual(selectContacts(contacts, 'nobody'), []);
});

test('composes only to a selected letter in the displayed snapshot', () => {
  const choices = [{ chat: 'john', sender: 'John' }, { chat: 'anna', sender: 'Anna' }];
  assert.match(composeList(choices), /A\) John\nB\) Anna/);
  assert.deepEqual(parseComposedMessage('B: hola cómo estás?', choices), { chat: 'anna', body: 'hola cómo estás?' });
  assert.deepEqual(parseComposedMessage('Bravo hola', choices), { chat: 'anna', body: 'hola' });
  assert.deepEqual(parseComposedMessage('B: colon is a word', choices), { chat: 'anna', body: 'colon is a word' });
  assert.equal(parseComposedMessage('T: hello', choices), null);
  assert.equal(parseComposedMessage('Anna hello', choices), null);
  assert.equal(parseComposedMessage('B:', choices), null);
});

test('uses dated chat metadata from history without treating broadcasts as contacts', () => {
  const at = Math.floor(Date.now() / 1000) - 60;
  assert.deepEqual(historyContacts([
    { id: '123@s.whatsapp.net', lastMsgTimestamp: at },
    { id: 'group@g.us', conversationTimestamp: at, name: 'Family' },
    { id: 'status@broadcast', lastMsgTimestamp: at }
  ], [{ id: '123@s.whatsapp.net', name: 'Anna' }]), [
    { chat: '123@s.whatsapp.net', sender: 'Anna', group: '', at: at * 1000, count: 0 },
    { chat: 'group@g.us', sender: '', group: 'Family', at: at * 1000, count: 0 }
  ]);
});

test('confirmation uses the selected language and optional joke', () => {
  const now = new Date(2026, 0, 1, 14, 30);
  assert.match(drivingConfirmation('es', false, now), /Modo conducción activado.*14:30/);
  assert.equal(drivingConfirmation('en', true, now).split('\n').length, 2);
  assert.match(drivingConfirmation('es', false, now, 'Hola WhatsApp'), /responde a este mensaje con 'Hola WhatsApp' o 'Hola WhatsApp' y el nombre de la persona/);
  assert.match(drivingConfirmation('en', false, now, 'Hey WhatsApp'), /reply to this message with 'Hey WhatsApp' or 'Hey WhatsApp' and the name of the person/);
  assert.doesNotMatch(drivingConfirmation('en', false, now), /Message/);
});

test('recent contacts survive restart and are ordered by chat activity', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-contacts-'));
  try {
    const store = new Store(dir);
    store.trackContact('1', 'John', '');
    store.trackContact('2', 'Anna', '');
    store.trackContact('1', '', '');
    assert.deepEqual(store.recentContacts().map(x => x.sender), ['John', 'Anna']);
    assert.deepEqual(new Store(dir).recentContacts().map(x => x.chat), ['1', '2']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
