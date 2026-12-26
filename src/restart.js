import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const restartExitCode = 75;
const helper = fileURLToPath(new URL('../scripts/restart-bridge.js', import.meta.url));

// Older installations run directly under the launch agent, often through caffeinate.
export function isLaunchAgent() {
  if (process.platform !== 'darwin' || !process.getuid) return false;
  if (process.env.XPC_SERVICE_NAME === 'local.whatsapp-imessage-bridge') return true;
  try {
    const job = execFileSync('/bin/launchctl',
      ['print', 'gui/' + process.getuid() + '/local.whatsapp-imessage-bridge'],
      { encoding: 'utf8', timeout: 2000, stdio: ['ignore', 'pipe', 'ignore'] });
    const pid = Number(job.match(/^\s*pid = (\d+)\s*$/m)?.[1]);
    return Boolean(pid && [process.pid, process.ppid].includes(pid));
  } catch { return false; }
}

export async function requestBridgeRestart(environment) {
  const child = spawn(process.execPath, [helper, String(process.pid), ...process.execArgv, ...process.argv.slice(1)], {
    env: environment, cwd: process.cwd(), detached: true, stdio: ['ignore', 'inherit', 'inherit']
  });
  await new Promise((resolve, reject) => {
    child.once('spawn', resolve);
    child.once('error', reject);
  });
  child.unref();
}
