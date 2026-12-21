import test from 'node:test';
import assert from 'node:assert/strict';
import { visionConfig, describeImage } from '../src/vision.js';
import { formatMedia } from '../src/core.js';

const config = () => visionConfig({ IMAGE_DESCRIPTIONS: 'true' });
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00]);

test('vision is opt-in and restricted to a local server', () => {
  assert.deepEqual(visionConfig({}), { enabled: false });
  assert.equal(config().translation.chunkType, 'MINISBD');
  assert.throws(() => visionConfig({ IMAGE_DESCRIPTIONS: 'true', ARGOS_CHUNK_TYPE: 'invalid' }), /ARGOS_CHUNK_TYPE/);
  assert.equal(config().url, 'http://127.0.0.1:8080/v1/chat/completions');
  for (const url of ['https://example.com', 'http://192.168.1.1:8080', 'http://user@127.0.0.1:8080',
    'http://127.0.0.1:8080/path']) {
    assert.throws(() => visionConfig({ IMAGE_DESCRIPTIONS: 'true', VISION_SERVER_URL: url }), /loopback/);
  }
  assert.throws(() => visionConfig({ IMAGE_DESCRIPTIONS: 'true', VISION_TIMEOUT_SECONDS: '0' }), /TIMEOUT/);
});

test('sends image data to the local server in English', async () => {
  const result = await describeImage(jpeg, config(), 'es', async (url, options) => {
    assert.equal(url, config().url);
    assert.equal(options.redirect, 'error');
    const body = JSON.parse(options.body);
    assert.equal(body.stream, false);
    assert.match(body.messages[0].content[0].text, /English/);
    assert.equal(body.messages[0].content[1].image_url.url, 'data:image/jpeg;base64,' + jpeg.toString('base64'));
    return { ok: true, json: async () => ({ choices: [{ message: { content: ' Un perro.\n' } }] }) };
  });
  assert.equal(result, 'Un perro.');
  assert.equal(formatMedia('Ana', 'Familia', 'image', result, 'es'), 'Ana (Familia) envió una imagen: Un perro.');
});

test('rejects unsupported images and invalid server results', async () => {
  await assert.rejects(describeImage(Buffer.from('not an image'), config()), /JPEG and PNG/);
  await assert.rejects(describeImage(jpeg, config(), 'en', async () => ({ ok: false })), /request failed/);
  await assert.rejects(describeImage(jpeg, config(), 'en', async () => ({
    ok: true, json: async () => ({ choices: [] })
  })), /Invalid image description/);
});

test('translates an English description with the dedicated translator', async () => {
  const vision = visionConfig({ IMAGE_DESCRIPTIONS: 'true', IMAGE_TRANSLATION: 'true' });
  let calls = 0;
  const result = await describeImage(jpeg, vision, 'es', async (_url, options) => {
    const body = JSON.parse(options.body);
    assert.match(body.messages[0].content[0].text, /English/);
    return { ok: true, json: async () => ({ choices: [{ message: {
      content: 'A bearded man in a green jacket looks out the window in a car.'
    } }] }) };
  }, () => {}, async (text, target, settings) => {
    calls++;
    assert.match(text, /bearded man/);
    assert.equal(target, 'es');
    assert.equal(settings.binary, 'argos-translate');
    return 'Un hombre con barba y una chaqueta verde mira por la ventana de un coche.';
  });
  assert.equal(calls, 1);
  assert.match(result, /hombre con barba/);
});

test('keeps the original when translation fails or is disabled', async () => {
  const request = async () => ({ ok: true, json: async () => ({ choices: [{ message: {
    content: 'A bearded man in a green jacket looks out the window in a car.'
  } }] }) });
  const vision = visionConfig({ IMAGE_DESCRIPTIONS: 'true', IMAGE_TRANSLATION: 'true' });
  const result = await describeImage(jpeg, vision, 'es', request, () => {}, async () => { throw new Error('offline'); });
  assert.match(result, /A bearded man/);
  const disabled = await describeImage(jpeg, config(), 'es', request, () => {}, async () => {
    throw new Error('should not be called');
  });
  assert.match(disabled, /A bearded man/);
});
