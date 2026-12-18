import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { transcriptionConfig, transcribeVoice } from '../src/transcription.js';
import { formatMedia } from '../src/core.js';

const config = () => transcriptionConfig({ VOICE_TRANSCRIPTION: 'true', WHISPER_CPP_MODEL: '/models/base.bin' });

test('transcription is opt-in and validates settings', () => {
  assert.deepEqual(transcriptionConfig({}), { enabled: false });
  assert.equal(config().language, 'auto');
  assert.throws(() => transcriptionConfig({ VOICE_TRANSCRIPTION: 'true' }), /WHISPER_CPP_MODEL/);
  assert.throws(() => transcriptionConfig({ VOICE_TRANSCRIPTION: 'true', WHISPER_CPP_MODEL: '/m', TRANSCRIPTION_MAX_SECONDS: '0' }), /MAX_SECONDS/);
  assert.throws(() => transcriptionConfig({ VOICE_TRANSCRIPTION: 'true', WHISPER_CPP_MODEL: '/m', TRANSCRIPTION_LANGUAGE: '../es' }), /LANGUAGE/);
});

test('converts and transcribes locally, then removes temporary files', async () => {
  let directory;
  const calls = [];
  const transcript = await transcribeVoice(Buffer.from('audio'), config(), async (command, args) => {
    calls.push(command);
    if (command === 'ffmpeg') {
      const wav = args.at(-1);
      directory = path.dirname(wav);
      assert.equal((await fs.readFile(path.join(directory, 'input'))).toString(), 'audio');
      await fs.writeFile(wav, Buffer.alloc(32044));
    } else {
      assert.equal(args[args.indexOf('-l') + 1], 'auto');
      await fs.writeFile(args[args.indexOf('-of') + 1] + '.txt', ' Hola Ana.\n');
    }
  });
  assert.deepEqual(calls, ['ffmpeg', 'whisper-cli']);
  assert.equal(transcript, 'Hola Ana.');
  await assert.rejects(fs.stat(directory), { code: 'ENOENT' });
  assert.equal(formatMedia('Ana', 'Familia', 'voice', transcript), 'Ana (Familia) sent a voice memo: Hola Ana.');
  assert.equal(formatMedia('Ana', 'Familia', 'voice', transcript, 'es'), 'Ana (Familia) envió una nota de voz: Hola Ana.');
});

test('oversized audio is rejected and temporary files are removed', async () => {
  let directory;
  await assert.rejects(transcribeVoice(Buffer.from('audio'), { ...config(), maxSeconds: 1 }, async (command, args) => {
    assert.equal(command, 'ffmpeg');
    directory = path.dirname(args.at(-1));
    await fs.writeFile(args.at(-1), Buffer.alloc(64044));
  }), /duration limit/);
  await assert.rejects(fs.stat(directory), { code: 'ENOENT' });
});
