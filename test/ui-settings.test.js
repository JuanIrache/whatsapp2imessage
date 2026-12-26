import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fields, readSettings, saveSettings, validateValue } from '../src/ui-settings.js';

test('settings validate types and limits', () => {
  assert.ok(fields.has('WHATSAPP_SYNC_FULL_HISTORY'));
  assert.ok(fields.has('BLUEBUBBLES_PASSWORD'));
  assert.throws(() => validateValue('UNKNOWN', 'x'));
  assert.throws(() => validateValue('IGNORE_MUTED_CHATS', 'yes'));
  assert.throws(() => validateValue('MEDIA_MAX_MB', '101'));
  assert.throws(() => validateValue('FORWARD_REACTIONS', 'some'));
  assert.throws(() => validateValue('DATA_DIR', 'a\nb'));
  validateValue('MEDIA_FORWARD_TYPES', 'image,voice');
});

test('saves settings privately and preserves unrelated entries and comments', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bridge-ui-'));
  const file = path.join(dir, '.env');
  try {
    await fs.writeFile(file, '# private config\nBLUEBUBBLES_PASSWORD=old\nOTHER=keep\n');
    await saveSettings(file, { MESSAGE_LANGUAGE: 'es', DATA_DIR: '/Users/test/My # data', BLUEBUBBLES_PASSWORD: "a'b" });
    const parsed = await readSettings(file);
    assert.equal(parsed.BLUEBUBBLES_PASSWORD, "a'b");
    assert.equal(parsed.DATA_DIR, '/Users/test/My # data');
    assert.equal(parsed.OTHER, 'keep');
    assert.equal(parsed.MESSAGE_LANGUAGE, 'es');
    assert.match(await fs.readFile(file, 'utf8'), /# private config/);
    assert.equal((await fs.stat(file)).mode & 0o777, 0o600);
    await assert.rejects(saveSettings(file, { DATA_DIR: 'bad\nVALUE=x' }));
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});
