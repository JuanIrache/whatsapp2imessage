import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { visionServerSettings, startVisionServer } from '../src/vision-server.js';

const settings = () => visionServerSettings({
  IMAGE_DESCRIPTIONS: 'true', LLAMA_CPP_DIR: '/Users/you/llama.cpp'
});
const log = { log() {}, warn() {} };

test('managed vision uses expected checkout paths and validates configuration', () => {
  assert.equal(visionServerSettings({ IMAGE_DESCRIPTIONS: 'true' }), null);
  assert.equal(visionServerSettings({ LLAMA_CPP_DIR: '/tmp/llama' }), null);
  assert.throws(() => visionServerSettings({ IMAGE_DESCRIPTIONS: 'true', LLAMA_CPP_DIR: 'relative' }));
  assert.equal(settings().binary, '/Users/you/llama.cpp/build/bin/llama-server');
  assert.match(settings().projector, /models\/mmproj-.*\.gguf$/);
});

test('existing server is left alone', async () => {
  const stop = await startVisionServer(settings(), {
    request: async () => ({ ok: true }), spawn: () => { throw Error('unexpected'); }, log
  });
  stop();
});

test('managed server launches with local arguments and stops its child', async () => {
  const child = new EventEmitter();
  child.exitCode = null;
  let killed = false;
  child.kill = () => { killed = true; child.killed = true; };
  let requests = 0;
  const stop = await startVisionServer(settings(), {
    request: async () => { if (!requests++) throw Error('not running'); return { ok: true }; },
    exists: () => true,
    spawn: (binary, args) => {
      assert.equal(binary, settings().binary);
      assert.ok(args.includes(settings().model));
      assert.ok(args.includes(settings().projector));
      return child;
    }, log
  });
  assert.equal(await stop.ready, true);
  stop();
  assert.equal(killed, true);
});

test('missing files do not prevent bridge startup', async () => {
  const stop = await startVisionServer(settings(), {
    request: async () => { throw Error('offline'); }, exists: () => false, log
  });
  stop();
});
