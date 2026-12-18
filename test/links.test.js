import test from 'node:test';
import assert from 'node:assert/strict';
import { describeLinks } from '../src/links.js';

test('describes links by domain and preserves originals separately', () => {
  assert.deepEqual(describeLinks('See https://www.example.com/a?x=1 and youtube.com/watch?v=abc.'), {
    text: 'See link to example.com and link to youtube.com.',
    urls: ['https://www.example.com/a?x=1', 'youtube.com/watch?v=abc']
  });
  assert.deepEqual(describeLinks('(https://example.com/a_(b))', 'es'), {
    text: '(enlace a example.com)', urls: ['https://example.com/a_(b)']
  });
});

test('leaves email addresses alone and deduplicates originals', () => {
  assert.deepEqual(describeLinks('Email ana@example.com'), { text: 'Email ana@example.com', urls: [] });
  assert.deepEqual(describeLinks('www.example.com www.example.com'), {
    text: 'link to example.com link to example.com', urls: ['www.example.com']
  });
  assert.deepEqual(describeLinks(null), { text: null, urls: [] });
});
