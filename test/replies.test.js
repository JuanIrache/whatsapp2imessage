import test from 'node:test';
import assert from 'node:assert/strict';
import { planReply, question, selectChoice, failureMessage } from '../src/replies.js';

const now = 100000;
const john = { chat: 'john', sender: 'John', group: '', at: now - 1000 };
const anna = { chat: 'anna', sender: 'Anna', group: 'Family', at: now - 2000 };

test('only the latest chat receives an unprefixed reply when unambiguous', () => {
  assert.deepEqual(planReply('John hello', [john, { ...anna, at: now - 31000 }], now),
    { type: 'send', chat: 'john', body: 'John hello' });
  assert.deepEqual(planReply('hello', [], now), { type: 'none' });
  assert.equal(planReply('hello', [john, { ...john, sender: 'Other', at: now - 2000 }], now).type, 'send');
});

test('multiple recently updated chats prompt with a stable choice list', () => {
  const plan = planReply('hello', [anna, john], now);
  assert.equal(plan.type, 'ask');
  assert.equal(plan.body, 'hello');
  assert.equal(question(plan.choices), 'Who were you replying to?\nA) John\nB) Family');
  assert.match(question(plan.choices, 'es'), /¿A quién respondías\?/);
  assert.deepEqual(selectChoice('option B', plan.choices), plan.choices[1]);
  assert.deepEqual(selectChoice('a John', plan.choices), plan.choices[0]);
  assert.deepEqual(selectChoice('Family please', plan.choices), plan.choices[1]);
  assert.equal(selectChoice('Anna', plan.choices), null);
  assert.equal(selectChoice('A) Family', plan.choices), null);
  assert.equal(selectChoice('B John', plan.choices), null);
  assert.equal(selectChoice('John or Family', plan.choices), null);
  assert.equal(selectChoice('not John', plan.choices), null);
  assert.equal(selectChoice('something else', plan.choices), null);
  assert.match(failureMessage('es'), /No se pudo enviar/);
});

test('duplicate names require a letter and too many choices fail safely', () => {
  const plan = planReply('hello', [john, { ...anna, sender: 'John', group: '' }], now);
  assert.equal(selectChoice('John', plan.choices), null);
  assert.equal(selectChoice('B', plan.choices).chat, 'anna');
  const many = Array.from({ length: 27 }, (_, i) => ({ chat: String(i), sender: 'Person', at: now }));
  assert.equal(planReply('hello', many, now).type, 'failed');
});
