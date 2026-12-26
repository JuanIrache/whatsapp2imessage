import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ChatMutes, muteUntil } from '../src/chat-mutes.js';

test('normalizes mute timestamps and indefinite mutes', () => {
  assert.equal(muteUntil(1700000000), 1700000000000);
  assert.equal(muteUntil(1700000000000), 1700000000000);
  assert.equal(muteUntil({ toString: () => '9223372036854775807' }), -1);
  assert.equal(muteUntil(null), 0);
  assert.equal(muteUntil(undefined), null);
});

test('persists mutes, handles expiry and unmute, and links phone and lid identities', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-mutes-'));
  try {
    const mutes = new ChatMutes(dir);
    mutes.update([{ id: 'group@g.us', muteEndTime: 1700000000 }, { id: '123@lid', muteEndTime: -1 }]);
    mutes.link('123@lid', '34123456789@s.whatsapp.net');
    assert.equal(mutes.isMuted('group@g.us', 1699999999999), true);
    assert.equal(mutes.isMuted('group@g.us', 1700000000000), false);
    const restored = new ChatMutes(dir);
    assert.equal(restored.isMuted('34123456789@s.whatsapp.net'), true);
    restored.update([{ id: '123@lid', name: 'Other update' }]);
    assert.equal(restored.isMuted('123@lid'), true);
    restored.update([{ id: '123@lid', muteEndTime: null }]);
    assert.equal(restored.isMuted('34123456789@s.whatsapp.net'), false);
    assert.equal(restored.isMuted('unknown@g.us'), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('a full chat snapshot clears an old mute when the field is absent', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-mutes-'));
  try {
    const mutes = new ChatMutes(dir);
    mutes.update([{ id: 'group@g.us', muteEndTime: -1 }]);
    mutes.update([{ id: 'group@g.us' }], true);
    assert.equal(mutes.isMuted('group@g.us'), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('treats a mute update without an expiry as indefinite and null as unmute', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-mutes-'));
  try {
    const mutes = new ChatMutes(dir);
    mutes.update([{ id: 'group@g.us', muteEndTime: 0 }]);
    assert.equal(mutes.isMuted('group@g.us'), true);
    mutes.update([{ id: 'group@g.us', muteEndTime: null }]);
    assert.equal(mutes.isMuted('group@g.us'), false);
    mutes.update([{ id: 'group@g.us', muteEndTime: 0 }], true);
    assert.equal(mutes.isMuted('group@g.us'), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('logs the origin and interpretation of synced mute settings', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-mutes-'));
  const events = [];
  try {
    const mutes = new ChatMutes(dir, (event, fields) => events.push({ event, ...fields }));
    assert.equal(mutes.status('unknown@g.us'), 'unknown');
    mutes.update([{ id: 'group@g.us', muteEndTime: -1 }], true);
    assert.deepEqual(events[0], { event: 'mute.sync', chat: 'group@g.us', source: 'history', hasMute: true, until: '-1' });
    assert.equal(mutes.status('group@g.us'), 'muted');
    mutes.update([{ id: 'group@g.us', muteEndTime: null }], false, 'update');
    assert.equal(mutes.status('group@g.us'), 'unmuted');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
