import test from 'node:test';
import assert from 'node:assert/strict';
import { visionConfig, describeImage } from '../src/vision.js';
import { formatMedia } from '../src/core.js';

const config = () => visionConfig({ IMAGE_DESCRIPTIONS: 'true' });
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00]);

test('vision is opt-in and restricted to a local server', () => {
  assert.deepEqual(visionConfig({}), { enabled: false });
  assert.equal(config().url, 'http://127.0.0.1:8080/v1/chat/completions');
  for (const url of ['https://example.com', 'http://192.168.1.1:8080', 'http://user@127.0.0.1:8080',
    'http://127.0.0.1:8080/path']) {
    assert.throws(() => visionConfig({ IMAGE_DESCRIPTIONS: 'true', VISION_SERVER_URL: url }), /loopback/);
  }
  assert.throws(() => visionConfig({ IMAGE_DESCRIPTIONS: 'true', VISION_TIMEOUT_SECONDS: '0' }), /TIMEOUT/);
});

test('sends image data to the local server with the selected language', async () => {
  const result = await describeImage(jpeg, config(), 'es', async (url, options) => {
    assert.equal(url, config().url);
    assert.equal(options.redirect, 'error');
    const body = JSON.parse(options.body);
    assert.equal(body.stream, false);
    assert.match(body.messages[0].content[0].text, /Spanish/);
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
