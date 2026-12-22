import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { videoConfig, videoFrames, videoSummary, describeVideo } from '../src/video.js';

test('video options are independent and validate limits', () => {
  assert.deepEqual(videoConfig({}), { enabled: false });
  const frames = videoConfig({ VIDEO_DESCRIPTIONS: 'true' });
  assert.equal(frames.vision.enabled, true);
  assert.equal(frames.audioEnabled, false);
  assert.throws(() => videoConfig({ VIDEO_DESCRIPTIONS: 'true', VIDEO_DESCRIPTION_FRAMES: '6' }));
  assert.throws(() => videoConfig({ VIDEO_TRANSCRIPTION: 'true' }), /WHISPER_CPP_MODEL/);
  const audio = videoConfig({ VIDEO_TRANSCRIPTION: 'true', WHISPER_CPP_MODEL: '/tmp/model' });
  assert.equal(audio.framesEnabled, false);
  assert.equal(audio.audio.enabled, true);
});

test('samples bounded midpoints and removes temporary files', async () => {
  let directory;
  const seeks = [];
  const frames = await videoFrames(Buffer.from('video'), { frames: 3, maxSeconds: 30, ffprobe: 'probe', ffmpeg: 'mpeg' },
    async (bin, args) => {
      if (bin === 'probe') {
        directory = path.dirname(args.at(-1));
        return { stdout: JSON.stringify({ streams: [{ codec_type: 'video', duration: '90' }] }) };
      }
      seeks.push(args[args.indexOf('-ss') + 1]);
      await fs.writeFile(args.at(-1), 'frame');
    });
  assert.deepEqual(seeks, ['5.000', '15.000', '25.000']);
  assert.equal(frames.length, 3);
  await assert.rejects(fs.stat(directory));
});

test('combines scenes and speech into one localized message', async () => {
  const config = { framesEnabled: true, audioEnabled: true, maxSeconds: 60, audio: { maxSeconds: 20 } };
  const result = await describeVideo(Buffer.from('video'), config, 'es', {
    extract: async () => [1, 2], describe: async () => 'Una playa.',
    transcribe: async (_bytes, _config, _run, limit) => { assert.equal(limit, 20); return 'Hola.'; }
  });
  assert.equal(result, 'Escenas: Una playa.\nVoz: Hola.');
  assert.equal(videoSummary([], 'Hello.', 'en'), 'Speech: Hello.');
  assert.equal(videoSummary([], '', 'en'), null);
});

test('audio still works when frame extraction fails', async () => {
  const result = await describeVideo(Buffer.from('video'), { framesEnabled: true, audioEnabled: true,
    maxSeconds: 60, audio: { maxSeconds: 60 } }, 'en', {
    extract: async () => { throw new Error('failed'); }, transcribe: async () => 'Hello.'
  });
  assert.equal(result, 'Speech: Hello.');
});
