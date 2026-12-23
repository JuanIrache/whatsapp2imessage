import test from 'node:test';
import assert from 'node:assert/strict';
import { questionWindow, updateQuestionWindow, questionExpired } from '../src/question-window.js';
import { messageDate } from '../src/messages-db.js';

test('response window begins at delivery even after a delay', () => {
  const window = questionWindow({ afterRow: 1, text: 'Question', responseMs: 120000, deliveryMs: 900000, now: 1000 });
  assert.equal(questionExpired(window, 200000), false);
  updateQuestionWindow(window, { guid: 'message', deliveredAt: 421000 }, 422000);
  assert.equal(window.deadline, 541000);
  assert.equal(questionExpired(window, 540999), false);
  assert.equal(questionExpired(window, 541000), true);
});

test('missing receipts have a bounded wait and database failures use submission time', () => {
  const window = questionWindow({ afterRow: 1, text: 'Question', responseMs: 120, deliveryMs: 900, now: 100 });
  updateQuestionWindow(window, null, 1000);
  assert.equal(window.deadline, 1120);
  assert.equal(window.outcome, 'delivery wait expired');
  const fallback = questionWindow({ afterRow: null, text: 'Question', responseMs: 120, deliveryMs: 900, now: 100 });
  assert.equal(fallback.deadline, 220);
});

test('converts Messages timestamps in seconds and nanoseconds', () => {
  assert.equal(messageDate(750000000), 1728307200000);
  assert.equal(messageDate(750000000000000000), 1728307200000);
  assert.equal(messageDate(0), null);
  assert.equal(messageDate(null), null);
});
