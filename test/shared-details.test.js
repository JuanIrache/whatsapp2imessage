import test from 'node:test';
import assert from 'node:assert/strict';
import { extractContent, formatMedia } from '../src/core.js';

test('reads shared contact names without forwarding the full card', () => {
  const content = extractContent({ contactMessage: {
    displayName: 'Ana García', vcard: 'BEGIN:VCARD\nFN:Ana García\nTEL:+34000000789\nEND:VCARD'
  } });
  assert.deepEqual(content, { text: null, media: 'contact', detail: 'Ana García' });
  assert.equal(formatMedia('John', '', content.media, content.detail, 'es'),
    'John compartió un contacto: Ana García');
  assert.equal(extractContent({ contactMessage: { vcard: 'BEGIN:VCARD\nN:García;Ana;;;\nEND:VCARD' } }).detail, 'Ana García');
  assert.equal(extractContent({ contactsArrayMessage: { contacts: [
    { displayName: 'Ana' }, { displayName: 'Luis' }
  ] } }).detail, 'Ana, Luis');
});

test('uses supplied location names or addresses and leaves coordinates unnamed', () => {
  assert.equal(extractContent({ locationMessage: { name: 'Central Café', address: 'Main Street' } }).detail, 'Central Café');
  assert.equal(extractContent({ locationMessage: { address: 'Main Street' } }).detail, 'Main Street');
  assert.equal(extractContent({ liveLocationMessage: { caption: 'Meeting point' } }).detail, 'Meeting point');
  assert.deepEqual(extractContent({ locationMessage: { degreesLatitude: 40, degreesLongitude: -3 } }),
    { text: null, media: 'location' });
});
