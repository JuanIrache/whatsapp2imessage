import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

export function visionServerSettings(env) {
  const root = (env.LLAMA_CPP_DIR || '').trim();
  if (env.IMAGE_DESCRIPTIONS !== 'true' || !root) return null;
  if (!path.isAbsolute(root)) throw new Error('LLAMA_CPP_DIR must be an absolute path');
  const url = new URL(env.VISION_SERVER_URL || 'http://127.0.0.1:8080');
  if (url.protocol !== 'http:' || !['127.0.0.1', '[::1]'].includes(url.hostname) ||
      url.username || url.password || url.pathname !== '/' || url.search || url.hash)
    throw new Error('VISION_SERVER_URL must be a loopback HTTP origin');
  return {
    binary: path.join(root, 'build/bin/llama-server'),
    model: path.join(root, 'models/SmolVLM-500M-Instruct-Q8_0.gguf'),
    projector: path.join(root, 'models/mmproj-SmolVLM-500M-Instruct-Q8_0.gguf'),
    health: new URL('/health', url).href,
    host: url.hostname.replace(/^\\[|\\]$/g, ''),
    port: url.port || '80'
  };
}

// Own only the process we launch. An already-running server is left alone.
export async function startVisionServer(settings, deps = {}) {
  if (!settings) return () => {};
  const request = deps.request || fetch;
  const launch = deps.spawn || spawn;
  const exists = deps.exists || fs.existsSync;
  const log = deps.log || console;
  try {
    const response = await request(settings.health, { redirect: 'error', signal: AbortSignal.timeout(1500) });
    if (response.ok || response.status === 503) {
      log.log('Local vision server already running');
      return () => {};
    }
  } catch { /* No server detected. */ }
  for (const file of [settings.binary, settings.model, settings.projector]) {
    if (!exists(file)) {
      log.warn('Local vision server not started; missing:', file);
      return () => {};
    }
  }
  let child;
  try {
    child = launch(settings.binary, ['-m', settings.model, '--mmproj', settings.projector,
      '--host', settings.host, '--port', settings.port, '--alias', 'local', '-c', '2048', '-ngl', '0', '-np', '1'],
    { stdio: ['ignore', 'ignore', 'inherit'] });
  } catch {
    log.warn('Could not launch local vision server');
    return () => {};
  }
  child.on('error', () => log.warn('Could not launch local vision server'));
  child.on('exit', code => { if (code) log.warn('Local vision server exited with code', code); });
  log.log('Local vision server starting');
  let stopped = false;
  const stop = () => {
    stopped = true;
    if (child.exitCode === null && !child.killed) child.kill();
  };
  stop.ready = (async () => {
    const deadline = Date.now() + 180000;
    while (!stopped && child.exitCode === null && Date.now() < deadline) {
      try {
        const response = await request(settings.health, { redirect: 'error', signal: AbortSignal.timeout(1500) });
        if (response.ok) return true;
      } catch { /* The server may still be loading. */ }
      await delay(1000, undefined, { ref: false });
    }
    return false;
  })();
  return stop;
}
