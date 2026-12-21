import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough, Writable } from 'node:stream';
import { translateDescription } from '../src/translation.js';

test('passes text privately through stdin and validates translator output', async () => {
  let input = '';
  const result = await translateDescription('A dog sleeps.', 'es', { binary: 'argos', timeout: 1 },
    (binary, args, options) => {
      assert.equal(binary, 'argos');
      assert.equal(options.env.ARGOS_CHUNK_TYPE, 'MINISBD');
      assert.deepEqual(args, ['--from-lang', 'en', '--to-lang', 'es']);
      const child = new EventEmitter();
      child.stdout = new PassThrough();
      child.stdin = new Writable({ write(chunk, _encoding, done) { input += chunk; done(); } });
      child.kill = () => {};
      child.stdin.on('finish', () => {
        child.stdout.write('Un perro duerme.');
        child.emit('close', 0);
      });
      return child;
    });
  assert.equal(input, 'A dog sleeps.');
  assert.equal(result, 'Un perro duerme.');
});

test('rejects unsupported targets', async () => {
  await assert.rejects(translateDescription('Hello', 'xx', {}), /Invalid translation input/);
});

test('passes the configured sentence splitter to Argos', async () => {
  const result = await translateDescription('Hello.', 'es', { binary: 'argos', timeout: 1, chunkType: 'NONE' },
    (_binary, _args, options) => {
      assert.equal(options.env.ARGOS_CHUNK_TYPE, 'NONE');
      const child = new EventEmitter();
      child.stdout = new PassThrough();
      child.stdin = new Writable({ write(_chunk, _encoding, done) { done(); } });
      child.kill = () => {};
      child.stdin.on('finish', () => { child.stdout.write('Hola.'); child.emit('close', 0); });
      return child;
    });
  assert.equal(result, 'Hola.');
});
