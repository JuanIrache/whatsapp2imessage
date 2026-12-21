import { spawn } from 'node:child_process';

const targets = new Set(['es', 'fr', 'de', 'it', 'pt', 'nl', 'ca']);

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
    } catch { reject(new Error('Translation unavailable')); return; }
    let output = '';
    let failed = false;
    const fail = () => {
      if (failed) return;
      failed = true;
      clearTimeout(timer);
      child.kill();
      reject(new Error('Translation unavailable'));
    };
    const timer = setTimeout(fail, config.timeout * 1000);
    child.on('error', fail);
    child.stdin.on('error', fail);
    child.stdout.on('data', chunk => {
      output += chunk.toString('utf8');
      if (Buffer.byteLength(output) > 2048) fail();
    });
    child.on('close', code => {
      clearTimeout(timer);
      if (failed) return;
      const result = output.replace(/\s+/gu, ' ').trim();
      if (code !== 0 || !result || result.length > 500) { fail(); return; }
      resolve(result);
    });
    child.stdin.end(text);
  });
}
