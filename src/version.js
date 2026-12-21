import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));

export function bridgeVersion(directory = root, run = execFileSync) {
  const pkg = JSON.parse(fs.readFileSync(path.join(directory, 'package.json'), 'utf8'));
  const git = args => run('git', args, { cwd: directory, encoding: 'utf8', timeout: 3000,
    stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  try {
    // Avoid reporting the revision of an unrelated parent repository.
    if (fs.realpathSync(git(['rev-parse', '--show-toplevel'])) !== fs.realpathSync(directory))
      return { version: pkg.version, commit: null, dirty: false };
    const commit = git(['rev-parse', '--short', 'HEAD']);
    const dirty = Boolean(git(['status', '--porcelain', '--untracked-files=no']));
    return { version: pkg.version, commit, dirty };
  } catch {
    return { version: pkg.version, commit: null, dirty: false };
  }
}

export function formatVersion({ version, commit, dirty }) {
  return version + ' (' + (commit || 'Git revision unavailable') + (dirty ? ', modified' : '') + ')';
}
