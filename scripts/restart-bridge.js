import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const [pidText, ...args] = process.argv.slice(2);
const pid = Number(pidText);
if (!Number.isSafeInteger(pid) || pid <= 1 || !args.length) process.exit(1);
for (let i = 0; i < 300; i++) {
  try { process.kill(pid, 0); }
  catch (error) {
    if (error.code !== 'ESRCH') throw error;
    const child = spawn(process.execPath, args, { cwd: process.cwd(), env: process.env, stdio: 'inherit' });
    child.on('error', err => { console.error('Could not restart bridge:', err.message); process.exitCode = 1; });
    await new Promise(resolve => child.once('spawn', resolve).once('error', resolve));
    child.unref();
    process.exit(process.exitCode || 0);
  }
  await delay(100);
}
console.error('Bridge did not stop; restart cancelled');
process.exitCode = 1;
