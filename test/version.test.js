import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { bridgeVersion, formatVersion } from '../src/version.js';

const root = fileURLToPath(new URL('../', import.meta.url));

test('reports the package version and revision, including tracked changes', () => {
  const run = (_bin, args) => args[0] === 'status' ? ' M src/index.js' :
    args.includes('--show-toplevel') ? root : 'abc1234';
  const info = bridgeVersion(root, run);
  assert.equal(info.commit, 'abc1234');
  assert.equal(info.dirty, true);
  assert.match(formatVersion(info), /^\d+\.\d+\.\d+ \(abc1234, modified\)$/);
});

test('works without Git metadata', () => {
  const info = bridgeVersion(root, () => { throw new Error('git unavailable'); });
  assert.equal(info.commit, null);
  assert.match(formatVersion(info), /Git revision unavailable/);
});

test('does not use a parent repository revision', () => {
  const info = bridgeVersion(root, () => '/tmp');
  assert.equal(info.commit, null);
});
