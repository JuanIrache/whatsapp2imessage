import { spawn } from 'node:child_process';

const targets = new Set(['es', 'fr', 'de', 'it', 'pt', 'nl', 'ca']);
function translationError(code) {
  return Object.assign(new Error('Translation ' + code), { code });
}

// Send private text through stdin rather than exposing it in process arguments.
export function translateDescription(text, target, config, launch = spawn) {
  if (!targets.has(target) || typeof text !== 'string' || !text.trim() || text.length > 500)
    return Promise.reject(new Error('Invalid translation input'));
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = launch(config.binary, ['--from-lang', 'en', '--to-lang', target],
        { stdio: ['pipe', 'pipe', 'ignore'],
          env: { ...process.env, ARGOS_CHUNK_TYPE: config.chunkType || 'MINISBD' } });
    } catch { reject(translationError('unavailable')); return; }
    let output = '';
    let failed = false;
    const fail = (code = 'unavailable') => {
      if (failed) return;
      failed = true;
      clearTimeout(timer);
      child.kill();
      reject(translationError(code));
    };
    const timer = setTimeout(() => fail('timeout'), config.timeout * 1000);
    child.on('error', () => fail('unavailable'));
    child.stdin.on('error', () => fail('unavailable'));
    child.stdout.on('data', chunk => {
      output += chunk.toString('utf8');
      if (Buffer.byteLength(output) > 2048) fail('invalid-output');
    });
    child.on('close', code => {
      clearTimeout(timer);
      if (failed) return;
      const result = output.replace(/\s+/gu, ' ').trim();
      if (code !== 0) { fail('exit-failed'); return; }
      if (!result || result.length > 500) { fail('invalid-output'); return; }
      resolve(result);
    });
    child.stdin.end(text);
  });
}
