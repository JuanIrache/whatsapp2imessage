import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);

// The vision server accepts PNG and JPEG. Extract the first sticker frame locally.
export async function stickerFrame(bytes, ffmpeg = 'ffmpeg', run = exec) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bridge-sticker-'));
  const input = path.join(dir, 'input');
  const output = path.join(dir, 'frame.png');
  try {
    await fs.chmod(dir, 0o700);
    await fs.writeFile(input, bytes, { mode: 0o600 });
    await run(ffmpeg, ['-nostdin', '-hide_banner', '-loglevel', 'error',
      '-protocol_whitelist', 'file,pipe', '-i', input, '-frames:v', '1',
      '-vf', "scale=w='min(1024,iw)':h='min(1024,ih)':force_original_aspect_ratio=decrease",
      output], { timeout: 30000, maxBuffer: 1024 * 1024 });
    const stat = await fs.stat(output);
    if (!stat.size || stat.size > 10 * 1024 * 1024) throw new Error('Invalid sticker frame size');
    return await fs.readFile(output);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
}
