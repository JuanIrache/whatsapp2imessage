import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough, Writable } from 'node:stream';
import { translateDescription } from '../src/translation.js';

test('passes text privately through stdin and validates translator output', async () => {
  let input = '';
  const result = await translateDescription('A dog sleeps.', 'es', { binary: 'argos', timeout: 1 },
    (binary, args) => {
      assert.equal(binary, 'argos');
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
