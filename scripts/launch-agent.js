import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const label = 'local.whatsapp-imessage-bridge';
const escapeXml = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');

export function makePlist({ project, node, logs }) {
  const string = value => '<string>' + escapeXml(value) + '</string>';
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key>${string(label)}
  <key>ProgramArguments</key><array>
    ${string('/usr/bin/caffeinate')}${string('-is')}${string(node)}${string(path.join(project, 'src/index.js'))}
  </array>
  <key>WorkingDirectory</key>${string(project)}
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>Umask</key><integer>63</integer>
  <key>StandardOutPath</key>${string(path.join(logs, 'stdout.log'))}
  <key>StandardErrorPath</key>${string(path.join(logs, 'stderr.log'))}
</dict></plist>
`;
}

function main(action) {
  if (process.platform !== 'darwin') throw new Error('Launch agents require macOS');
  const domain = 'gui/' + process.getuid();
  const agents = path.join(os.homedir(), 'Library/LaunchAgents');
  const plist = path.join(agents, label + '.plist');
  const logs = path.join(os.homedir(), 'Library/Logs/whatsapp-imessage-bridge');
  const loaded = () => spawnSync('/bin/launchctl', ['print', domain + '/' + label], { stdio: 'ignore' }).status === 0;
  function launchctl(args) {
    const result = spawnSync('/bin/launchctl', args, { stdio: 'inherit' });
    if (result.error || result.status !== 0) throw new Error('launchctl failed');
  }
  if (action === 'status') {
    console.log(loaded() ? 'Bridge launch agent is loaded.' : 'Bridge launch agent is not loaded.');
  } else if (action === 'install') {
    if (fs.existsSync(plist) || loaded()) throw new Error('Agent already exists. Uninstall it before reinstalling.');
    const project = process.cwd();
    if (!fs.existsSync(path.join(project, '.env'))) throw new Error('Configure .env before installing the agent.');
    fs.mkdirSync(agents, { recursive: true, mode: 0o700 });
    fs.mkdirSync(logs, { recursive: true, mode: 0o700 });
    fs.writeFileSync(plist, makePlist({ project, node: process.execPath, logs }), { mode: 0o600, flag: 'wx' });
    try { launchctl(['bootstrap', domain, plist]); }
    catch (error) { fs.unlinkSync(plist); throw error; }
    console.log('Launch agent installed. Logs:', logs);
  } else if (action === 'uninstall') {
    if (loaded()) launchctl(['bootout', domain + '/' + label]);
    if (fs.existsSync(plist)) fs.unlinkSync(plist);
    console.log('Launch agent removed. Logs remain in', logs);
  } else throw new Error('Use install, uninstall or status');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(process.argv[2]); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
