import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { stickerFrame } from '../src/sticker.js';

test('extracts one frame locally and removes temporary files', async () => {
  let directory;
  const result = await stickerFrame(Buffer.from('sticker'), '/custom/ffmpeg', async (bin, args, options) => {
    assert.equal(bin, '/custom/ffmpeg');
    assert.equal(args[args.indexOf('-frames:v') + 1], '1');
    assert.equal(options.timeout, 30000);
    const input = args[args.indexOf('-i') + 1];
    directory = path.dirname(input);
    assert.equal(await fs.readFile(input, 'utf8'), 'sticker');
    await fs.writeFile(args.at(-1), 'png');
  });
  assert.equal(result.toString(), 'png');
  await assert.rejects(fs.stat(directory));
});

test('removes temporary files after conversion errors', async () => {
  let directory;
  await assert.rejects(stickerFrame(Buffer.from('bad'), 'ffmpeg', async (_bin, args) => {
    directory = path.dirname(args[args.indexOf('-i') + 1]);
    throw new Error('conversion failed');
  }), /conversion failed/);
  await assert.rejects(fs.stat(directory));
});
