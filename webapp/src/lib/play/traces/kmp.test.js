import test from 'node:test';
import assert from 'node:assert/strict';
import { kmpRun, lpsOf } from './kmp.js';

test('the lps array of abacaba is 0 0 1 0 1 2 3, the same as the lecture program', () => {
  assert.deepEqual(lpsOf('abacaba'), [0, 0, 1, 0, 1, 2, 3]);
  assert.deepEqual(lpsOf('aaaa'), [0, 1, 2, 3]);
  assert.deepEqual(lpsOf('abcd'), [0, 0, 0, 0]);
});

test('abracadabra has abra at 0 and 7, found with 13 looks (the 16 of the lecture also counts the 3 of the lps array of abra)', () => {
  const run = kmpRun('abracadabra', 'abra');
  assert.deepEqual(run.found, [0, 7]);
  assert.equal(run.looks, 13);
});

test('the number of looks never passes twice the length of the text', () => {
  const run = kmpRun('a'.repeat(200), 'a'.repeat(99) + 'b');
  assert.ok(run.looks <= 400);
  assert.equal(run.found.length, 0);
});

test('the search agrees with indexOf at every place on random strings', () => {
  let seed = 5;
  const next = () => (seed = (seed * 75 + 74) % 65537);
  for (let round = 0; round < 500; round++) {
    let text = '';
    let pattern = '';
    for (let k = 0, n = 1 + (next() % 14); k < n; k++) text += 'ab'[next() % 2];
    for (let k = 0, m = 1 + (next() % 4); k < m; k++) pattern += 'ab'[next() % 2];
    const want = [];
    for (let s = 0; s + pattern.length <= text.length; s++) if (text.startsWith(pattern, s)) want.push(s);
    const run = kmpRun(text, pattern);
    assert.deepEqual(run.found, want, `${text} ${pattern}`);
    assert.ok(run.looks <= 2 * text.length);
    const last = run.steps[run.steps.length - 1];
    assert.equal(last.kind, 'done');
  }
});
