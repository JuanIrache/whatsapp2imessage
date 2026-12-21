import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ContactNames, contactId, linkPhoneIdentity } from '../src/contact-names.js';
import { MacContacts, phoneKey, contactReadFailure } from '../src/mac-contacts.js';

test('prefers saved names and keeps aliases across partial updates and restarts', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-names-'));
  try {
    const names = new ContactNames(dir);
    names.update([{ id: '123@lid', phoneNumber: '34100000123@s.whatsapp.net', name: 'Joe plumber', notify: 'Joe Smith' }]);
    names.update([{ id: '123@lid', notify: 'Joseph' }]);
    assert.equal(names.resolve('34100000123@s.whatsapp.net'), 'Joe plumber');
    assert.equal(new ContactNames(dir).resolve('123@lid'), 'Joe plumber');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('Mac Contacts matches phone numbers and rejects ambiguous matches', async () => {
  const contacts = new MacContacts('34', async () => ({ stdout: JSON.stringify([
    { name: 'Joe plumber', phones: ['100 000 123'] },
    { name: 'One', phones: ['+34 000 000 456'] }, { name: 'Two', phones: ['+34 000 000 456'] }
  ]) }));
  await contacts.refresh();
  assert.equal(contacts.lookup('34100000123@s.whatsapp.net'), 'Joe plumber');
  assert.equal(contacts.lookup('34000000456@s.whatsapp.net'), '');
  assert.equal(phoneKey('123@lid', '34'), '');
  assert.equal(phoneKey('600123456'), '');
});

test('links alternate phone IDs without losing the saved name', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-aliases-'));
  try {
    const mac = new MacContacts('34');
    mac.names.set('+34100000123', 'Joe plumber');
    const names = new ContactNames(dir, mac);
    names.update([{ id: '123@lid', notify: 'Joe Smith' }]);
    names.update([{ id: '34100000123@s.whatsapp.net', name: 'Saved Joe' }]);
    linkPhoneIdentity(names, '123:2@lid', '34100000123:4@s.whatsapp.net');
    assert.equal(contactId('123:2@lid'), '123@lid');
    assert.equal(names.resolve('123:2@lid'), 'Joe plumber');
    assert.equal(new ContactNames(dir).resolve('123@lid'), 'Saved Joe');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('classifies contact read failures without exposing stderr', () => {
  assert.equal(contactReadFailure({ stderr: 'private details (-1743)' }), 'automation-denied');
  assert.equal(contactReadFailure({ killed: true }), 'timeout');
  assert.equal(contactReadFailure({ code: 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER' }), 'output-too-large');
  assert.equal(contactReadFailure(new SyntaxError()), 'invalid-output');
});
