import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { languageCode } from './language.js';
import { transcribeVoice, transcriptionConfig } from './transcription.js';
import { describeImage, visionConfig } from './vision.js';

const exec = promisify(execFile);

export function videoConfig(env) {
  const framesEnabled = env.VIDEO_DESCRIPTIONS === 'true';
  const audioEnabled = env.VIDEO_TRANSCRIPTION === 'true';
  if (!framesEnabled && !audioEnabled) return { enabled: false };
  const frames = Number(env.VIDEO_DESCRIPTION_FRAMES || 3);
  const maxSeconds = Number(env.VIDEO_DESCRIPTION_MAX_SECONDS || 60);
  if (!Number.isSafeInteger(frames) || frames < 1 || frames > 5)
    throw new Error('VIDEO_DESCRIPTION_FRAMES must be between 1 and 5');
  if (!Number.isSafeInteger(maxSeconds) || maxSeconds < 1 || maxSeconds > 600)
    throw new Error('VIDEO_DESCRIPTION_MAX_SECONDS must be between 1 and 600');
  const ffmpeg = env.FFMPEG_BIN || 'ffmpeg';
  const ffprobe = env.FFPROBE_BIN || (path.dirname(ffmpeg) === '.' ? 'ffprobe' : path.join(path.dirname(ffmpeg), 'ffprobe'));
  return { enabled: true, framesEnabled, audioEnabled, frames, maxSeconds, ffmpeg, ffprobe,
    vision: framesEnabled ? visionConfig({ ...env, IMAGE_DESCRIPTIONS: 'true' }) : null,
    audio: audioEnabled ? transcriptionConfig({ ...env, VOICE_TRANSCRIPTION: 'true' }) : null };
}

// Sample the first bounded portion of a video at evenly spaced midpoints.
export async function videoFrames(bytes, config, run = exec) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bridge-video-'));
  const input = path.join(dir, 'input');
  try {
    await fs.chmod(dir, 0o700);
    await fs.writeFile(input, bytes, { mode: 0o600 });
    const options = { timeout: 30000, maxBuffer: 1024 * 1024 };
    const { stdout } = await run(config.ffprobe, ['-v', 'error', '-protocol_whitelist', 'file,pipe',
      '-show_entries', 'format=duration:stream=codec_type,duration', '-of', 'json', input], options);
    const info = JSON.parse(stdout);
    const stream = info.streams?.find(item => item.codec_type === 'video');
    const duration = Number(stream?.duration || info.format?.duration);
    if (!stream || !Number.isFinite(duration) || duration <= 0) throw new Error('Invalid video duration');
    const span = Math.min(duration, config.maxSeconds);
    const frames = [];
    for (let i = 0; i < config.frames; i++) {
      const output = path.join(dir, 'frame-' + i + '.jpg');
      const seconds = span * (i + 0.5) / config.frames;
      await run(config.ffmpeg, ['-nostdin', '-hide_banner', '-loglevel', 'error', '-y',
        '-protocol_whitelist', 'file,pipe', '-ss', seconds.toFixed(3), '-i', input,
        '-frames:v', '1', '-vf', "scale=w='min(1024,iw)':h='min(1024,ih)':force_original_aspect_ratio=decrease",
        '-q:v', '3', output], options);
      const stat = await fs.stat(output);
      if (!stat.size || stat.size > 10 * 1024 * 1024) throw new Error('Invalid video frame');
      frames.push(await fs.readFile(output));
    }
    return frames;
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
}

const labels = {
  en: ['Scenes', 'Speech'], es: ['Escenas', 'Voz'], fr: ['Scènes', 'Paroles'],
  de: ['Szenen', 'Sprache'], it: ['Scene', 'Voce'], pt: ['Cenas', 'Fala'],
  nl: ['Beelden', 'Spraak'], ca: ['Escenes', 'Veu']
};

export function videoSummary(scenes, speech, language) {
  const [visual, audio] = labels[languageCode(language)];
  const distinct = [...new Set(scenes.map(text => text.trim()).filter(Boolean))];
  const parts = [];
  if (distinct.length) parts.push(visual + ': ' + distinct.join(' '));
  if (speech?.trim()) {
    const text = speech.trim().replace(/\s+/gu, ' ');
    parts.push(audio + ': ' + (text.length > 1500 ? text.slice(0, 1500) + '…' : text));
  }
  return parts.join('\n') || null;
}

// Visual and speech processing can succeed independently, including silent videos.
export async function describeVideo(bytes, config, language, { debug = () => {}, ready = async () => true,
  active = () => true, extract = videoFrames, describe = describeImage, transcribe = transcribeVoice } = {}) {
  const scenes = [];
  let speech = '';
  if (config.framesEnabled) {
    try {
      if (!await ready()) throw new Error('Vision server unavailable');
      const frames = await extract(bytes, config);
      for (const frame of frames) {
        if (!active()) return null;
        try { scenes.push(await describe(frame, config.vision, language, undefined, debug)); }
        catch { console.warn('Video frame description failed'); }
      }
    } catch { console.warn('Video frame extraction or vision failed'); }
  }
  if (config.audioEnabled && active()) {
    try {
      const limit = Math.min(config.maxSeconds, config.audio.maxSeconds);
      speech = await transcribe(bytes, config.audio, undefined, limit);
    } catch { console.warn('Video audio transcription failed or no speech track was available'); }
  }
  return videoSummary(scenes, speech, language);
}
