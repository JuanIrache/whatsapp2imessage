import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);

export function transcriptionConfig(env) {
  const enabled = env.VOICE_TRANSCRIPTION === 'true';
  const engine = env.TRANSCRIPTION_ENGINE || 'whisper-cpp';
  const language = (env.TRANSCRIPTION_LANGUAGE || 'auto').toLowerCase();
  const maxSeconds = Number(env.TRANSCRIPTION_MAX_SECONDS || 120);
  const timeout = Number(env.TRANSCRIPTION_TIMEOUT_SECONDS || 180);
  if (!enabled) return { enabled: false };
  if (engine !== 'whisper-cpp') throw new Error('TRANSCRIPTION_ENGINE must be whisper-cpp');
  if (!/^(auto|[a-z]{2,3})$/.test(language)) throw new Error('Invalid TRANSCRIPTION_LANGUAGE');
  if (!Number.isSafeInteger(maxSeconds) || maxSeconds < 1 || maxSeconds > 600)
    throw new Error('TRANSCRIPTION_MAX_SECONDS must be between 1 and 600');
  if (!Number.isSafeInteger(timeout) || timeout < 1 || timeout > 1800)
    throw new Error('TRANSCRIPTION_TIMEOUT_SECONDS must be between 1 and 1800');
  if (!env.WHISPER_CPP_MODEL) throw new Error('Set WHISPER_CPP_MODEL to the local model file');
  return { enabled, engine, language, maxSeconds, timeout,
    whisper: env.WHISPER_CPP_BIN || 'whisper-cli', model: path.resolve(env.WHISPER_CPP_MODEL),
    ffmpeg: env.FFMPEG_BIN || 'ffmpeg' };
}

// Work in a private temporary directory and remove audio and transcripts even on failure.
export async function transcribeVoice(bytes, config, run = exec, clipSeconds = null) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bridge-voice-'));
  const input = path.join(dir, 'input');
  const wav = path.join(dir, 'voice.wav');
  const output = path.join(dir, 'transcript');
  try {
    await fs.chmod(dir, 0o700);
    await fs.writeFile(input, bytes, { mode: 0o600 });
    const options = { timeout: config.timeout * 1000, maxBuffer: 2 * 1024 * 1024 };
    await run(config.ffmpeg, ['-nostdin', '-hide_banner', '-loglevel', 'error', '-y',
      '-protocol_whitelist', 'file,pipe', '-i', input, '-t', String(clipSeconds || config.maxSeconds + 1),
      '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', wav], options);
    // 16 kHz mono 16-bit PCM uses 32,000 bytes per second, plus the WAV header.
    const size = (await fs.stat(wav)).size;
    if (size > config.maxSeconds * 32000 + 4096) throw new Error('Voice memo exceeds duration limit');
    await run(config.whisper, ['-m', config.model, '-f', wav, '-l', config.language,
      '-otxt', '-of', output, '-nt'], options);
    const result = await fs.stat(output + '.txt');
    if (result.size > 65536) throw new Error('Transcript exceeds size limit');
    const text = (await fs.readFile(output + '.txt', 'utf8')).trim();
    if (!text) throw new Error('Empty transcript');
    return text;
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
}
