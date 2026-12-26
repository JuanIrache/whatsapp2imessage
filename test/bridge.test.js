import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { cleanName, formatMessage, formatMedia, extractText, extractContent } from '../src/core.js';
import { languageCode } from '../src/language.js';
import { DrivingSignals, startupDrivingSettings, parseControl, validatePrefix } from '../src/driving.js';
import { BlueBubbles, normalizeHandle } from '../src/imessage.js';
import { Store } from '../src/store.js';
import { makePlist } from '../scripts/launch-agent.js';

test('driving events work in either order and stop independently', () => {
  const signals = new DrivingSignals();
  assert.equal(signals.update('BTON'), false);
  assert.equal(signals.update('LEAVE'), true);
  assert.equal(signals.update('BTOFF'), false);
  assert.equal(signals.away, true);
  assert.equal(signals.update('BTON'), true);
  assert.equal(signals.update('ARRIVE'), false);
  assert.equal(signals.bluetooth, true);
  const reverse = new DrivingSignals();
  assert.equal(reverse.update('LEAVE'), false);
  assert.equal(reverse.update('BTON'), true);
  assert.throws(() => reverse.update('UNKNOWN'));
});

test('direct controls always require the prefix', () => {
  const prefix = validatePrefix('!tesla-abc');
  assert.equal(parseControl('ON', prefix), null);
  assert.equal(parseControl('OFF', prefix), null);
  assert.equal(parseControl(' on ', prefix), null);
  assert.equal(parseControl('LEAVE', prefix), null);
  assert.deepEqual(parseControl('!tesla-abc ON', prefix), { command: 'ON' });
  assert.deepEqual(parseControl('!tesla-abc OFF', prefix), { command: 'OFF' });
  assert.deepEqual(parseControl('!tesla-abc bton', prefix), { command: 'BTON' });
  assert.deepEqual(parseControl('!tesla-abc typo', prefix), { invalid: true });
  assert.equal(parseControl('Ana !tesla-abc ON', prefix), null);
  assert.throws(() => validatePrefix('two words'));
});

test('formatting preserves text', () => {
  assert.equal(formatMessage('Ana', 'Familia', '¿Vienes? 🙂'), 'Ana (Familia) says: ¿Vienes? 🙂');
  assert.equal(formatMessage('Ana', '', 'Hola!', 'es'), 'Ana dice: Hola!');
  assert.equal(extractText({ ephemeralMessage: { message: { conversation: 'hola' } } }), 'hola');
});

test('state resets on restart while volume caps persist', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-test-'));
  try {
    const store = new Store(dir);
    store.activate(5);
    store.remember('chat', 'Ana', '');
    store.mark('id');
    assert.equal(store.reserve(2), true);
    assert.equal(store.reserve(2), true);
    assert.equal(store.reserve(2), false);
    const restarted = new Store(dir);
    assert.equal(restarted.active(), false);
    assert.equal(restarted.recent(5)[0].chat, 'chat');
    assert.equal(restarted.has('id'), true);
    assert.equal(restarted.reserve(2), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

const address = '+34100000123';
const config = { url: 'http://127.0.0.1:1234', password: 'test-password', address };

test('normalizes iMessage handles', () => {
  assert.equal(normalizeHandle(' Test@Example.com '), 'test@example.com');
  assert.equal(normalizeHandle('0034100000123'), address);
});

test('sends through BlueBubbles with a temporary GUID', async () => {
  const original = globalThis.fetch;
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return { ok: true, json: async () => ({ status: 200 }) };
  };
  try {
    await new BlueBubbles(config).send('Hola');
    const body = JSON.parse(request.options.body);
    assert.equal(request.url.pathname, '/api/v1/message/text');
    assert.equal(body.message, 'Hola');
    assert.match(body.tempGuid, /^temp-/);
  } finally { globalThis.fetch = original; }
});

test('launch agent escapes paths and uses the selected Node executable', () => {
  const plist = makePlist({ project: '/tmp/a & b', node: '/node', logs: '/tmp/logs' });
  assert.match(plist, /a &amp; b/);
  assert.match(plist, /<string>\/node<\/string>/);
  assert.match(plist, /caffeinate/);
});

test('names remove emoji up to half of visible graphemes', () => {
  assert.equal(cleanName('Ana 🙂'), 'Ana');
  assert.equal(cleanName('A🙂'), 'A');
  assert.equal(cleanName('A🙂🙂'), 'A🙂🙂');
  assert.equal(cleanName('👨‍👩‍👧‍👦'), '👨‍👩‍👧‍👦');
  assert.equal(cleanName('Ana 🇪🇸'), 'Ana');
  assert.equal(formatMessage('Ana 🙂', 'Familia ❤️', 'Hola 🙂', 'es'), 'Ana (Familia) dice: Hola 🙂');
});

test('languages and media notices', () => {
  assert.equal(languageCode(), 'en');
  assert.equal(languageCode('es-ES'), 'es');
  assert.throws(() => languageCode('xx'));
  assert.equal(formatMedia('John', '', 'sticker', null), 'John sent a sticker');
  assert.equal(formatMedia('John', 'Family', 'voice', null, 'es'), 'John (Family) envió una nota de voz');
  assert.equal(formatMedia('John', '', 'image', 'Hi 🙂'), 'John sent an image: Hi 🙂');
  assert.deepEqual(extractContent({ audioMessage: { ptt: true } }), { text: null, media: 'voice' });
  assert.deepEqual(extractContent({ ephemeralMessage: { message: { stickerMessage: {} } } }), { text: null, media: 'sticker' });
  assert.deepEqual(extractContent({ imageMessage: { caption: 'Hi 🙂' } }), { text: 'Hi 🙂', media: 'image' });
});

test('media configuration and bounded downloads', async () => {
  const { parseMediaTypes, mediaFileType, collectMedia } = await import('../src/media.js');
  const { Readable } = await import('node:stream');
  assert.deepEqual([...parseMediaTypes('image, voice')], ['image', 'voice']);
  assert.throws(() => parseMediaTypes('location'));
  assert.deepEqual(mediaFileType('audio/ogg; codecs=opus'), { mime: 'audio/ogg', name: 'attachment.ogg' });
  assert.deepEqual(mediaFileType('../../evil'), { mime: 'application/octet-stream', name: 'attachment.bin' });
  assert.equal((await collectMedia(Readable.from([Buffer.from('abc')]), 3)).toString(), 'abc');
  await assert.rejects(collectMedia(Readable.from([Buffer.from('abcd')]), 3), /size limit/);
  await assert.rejects(collectMedia(Readable.from([]), 3), /Empty/);
  assert.equal(extractContent({ viewOnceMessageV2: { message: { imageMessage: {} } } }).viewOnce, true);
});

test('uploads attachment to the configured direct chat using a safe filename', async () => {
  const original = globalThis.fetch;
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return { ok: true, json: async () => ({ status: 200 }) };
  };
  try {
    await new BlueBubbles(config).sendAttachment({ bytes: Buffer.from('abc'), mime: 'image/png' });
    assert.equal(request.url.pathname, '/api/v1/message/attachment');
    const form = request.options.body;
    assert.equal(form.get('chatGuid'), 'iMessage;-;' + address);
    assert.equal(form.get('name'), 'attachment.png');
    assert.equal(form.get('attachment').name, 'attachment.png');
    assert.equal(await form.get('attachment').text(), 'abc');
  } finally { globalThis.fetch = original; }
});

test('startup driving settings initialize independent signals', () => {
  assert.deepEqual(startupDrivingSettings({}), { driving: false, home: true, bluetooth: false });
  const start = startupDrivingSettings({ START_DRIVING_ON: 'false', START_AT_HOME: 'false',
    START_BLUETOOTH_CONNECTED: 'true' });
  assert.deepEqual(start, { driving: false, home: false, bluetooth: true });
  const signals = new DrivingSignals({ bluetooth: start.bluetooth, away: !start.home });
  assert.equal(signals.update('BTON'), true);
  assert.throws(() => startupDrivingSettings({ START_AT_HOME: 'unknown' }), /START_AT_HOME/);
  assert.equal(startupDrivingSettings({ START_DRIVING_ON: 'true' }).driving, true);
});
