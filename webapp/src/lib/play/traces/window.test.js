import test from 'node:test';
import assert from 'node:assert/strict';
import { windowRun } from './window.js';

test('aabdec with abc gives abdec after 8 moves, the same as the lecture program', () => {
  const run = windowRun('aabdec', 'abc');
  assert.equal(run.answer, 'abdec');
  assert.equal(run.moves, 8);
});

test('xabyba with ab gives ab, the leftmost of the two windows that are as short', () => {
  const run = windowRun('xabyba', 'ab');
  assert.equal(run.answer, 'ab');
  assert.deepEqual(run.best, { start: 1, size: 2 });
  assert.equal(run.moves, 11);
});

test('repeats are counted: ab with aa gives nothing', () => {
  assert.equal(windowRun('ab', 'aa').answer, '');
  assert.equal(windowRun('abca', 'aa').answer, 'abca');
});

test('an empty needed string gives nothing and no moves', () => {
  const run = windowRun('abc', '');
  assert.equal(run.answer, '');
  assert.equal(run.moves, 0);
});

test('the run agrees with trying every window on random strings, and never moves more than twice the text', () => {
  let seed = 5;
  const next = () => (seed = (seed * 75 + 74) % 65537);
  for (let round = 0; round < 500; round++) {
    let text = '';
    let needed = '';
    for (let k = 0, n = next() % 14; k < n; k++) text += 'abc'[next() % 3];
    for (let k = 0, m = next() % 5; k < m; k++) needed += 'abc'[next() % 3];
    let want = '';
    if (needed !== '') {
      for (let i = 0; i < text.length; i++) {
        for (let j = i + 1; j <= text.length; j++) {
          const part = text.slice(i, j);
          const ok = [...new Set(needed)].every((c) => part.split(c).length - 1 >= needed.split(c).length - 1);
          if (ok && (want === '' || part.length < want.length)) want = part;
        }
      }
    }
    const run = windowRun(text, needed);
    assert.equal(run.answer, want, `${text} ${needed}`);
    assert.ok(run.moves <= 2 * text.length);
    assert.equal(run.steps[run.steps.length - 1].kind, 'done');
  }
});
