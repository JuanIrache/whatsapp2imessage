import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pairingQr } from '../src/pairing-qr.js';

test('refreshes private QR files and opens a fresh preview on macOS', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pairing-test-'));
  const opened = [];
  try {
    const pairing = pairingQr(dir, { platform: 'darwin', open: async (command, args) => {
      assert.equal(command, '/usr/bin/open');
      assert.deepEqual(args.slice(0, 2), ['-a', 'Preview']);
      opened.push(args[2]);
    } });
    await pairing.clear();
    await pairing.update('first synthetic pairing code');
    await pairing.update('second synthetic pairing code');
    assert.equal(opened.length, 2);
    assert.notEqual(opened[0], opened[1]);
    assert.equal((await fs.stat(path.join(dir, 'pairing.png'))).mode & 0o777, 0o600);
    await assert.rejects(fs.stat(opened[0]), { code: 'ENOENT' });
    await pairing.clear();
    assert.deepEqual(await fs.readdir(dir), []);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});
