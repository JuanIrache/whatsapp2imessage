import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { restartExitCode } from '../src/restart.js';

const entry = fileURLToPath(new URL('../src/index.js', import.meta.url));
let child;
let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => { stopping = true; child?.kill(signal); });
}
function start() {
  child = spawn(process.execPath, [...process.execArgv, entry, ...process.argv.slice(2)], {
    stdio: 'inherit', env: { ...process.env, BRIDGE_SUPERVISED: '1' }
  });
  child.on('error', error => { console.error('Could not start bridge:', error.message); process.exitCode = 1; });
  child.on('exit', (code, signal) => {
    if (!stopping && code === restartExitCode) start();
    else process.exitCode = code ?? (signal ? 1 : 0);
  });
}
start();
