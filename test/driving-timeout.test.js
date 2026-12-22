import test from 'node:test';
import assert from 'node:assert/strict';
import { expiryAction, shutdownAnswer, shutdownWarning } from '../src/driving-timeout.js';
import { drivingEnded } from '../src/driving.js';

test('driving end confirmations identify the cause in the configured language', () => {
  assert.equal(drivingEnded('OFF'), 'Driving mode ended (OFF command).');
  assert.equal(drivingEnded('BTOFF', 'es'), 'Modo conducción desactivado (Bluetooth desconectado).');
  assert.equal(drivingEnded('ARRIVE', 'es'), 'Modo conducción desactivado (llegada a casa).');
  assert.throws(() => drivingEnded('timeout'));
});

test('recent replies postpone warning until the activity window ends', () => {
  assert.deepEqual(expiryAction({ deadline: 100, lastReplyAt: 90 }, 99, 30), { type: 'wait' });
  assert.deepEqual(expiryAction({ deadline: 100, lastReplyAt: 90 }, 100, 30), { type: 'defer', until: 120 });
  assert.deepEqual(expiryAction({ deadline: 120, lastReplyAt: 90 }, 120, 30), { type: 'warn' });
});

test('warning waits for its response deadline', () => {
  assert.deepEqual(expiryAction({ deadline: 100, warningDeadline: 200 }, 199, 30), { type: 'wait' });
  assert.deepEqual(expiryAction({ deadline: 100, warningDeadline: 200 }, 200, 30), { type: 'stop' });
});

test('warning and explicit answers support configured languages', () => {
  assert.equal(shutdownWarning(1, 'en'), 'Driving mode will shut down soon. Do you want to keep it on for another 1 hour?');
  assert.match(shutdownWarning(2, 'es'), /¿Quieres.*2 horas más\?$/);
  assert.equal(shutdownAnswer('Sí!'), 'yes');
  assert.equal(shutdownAnswer('NEIN.'), 'no');
  assert.equal(shutdownAnswer('yes tell John'), null);
});
