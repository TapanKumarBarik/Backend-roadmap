import test from 'node:test';
import assert from 'node:assert/strict';
import { pairRemainderSteps } from './numbers.js';

const slowPairs = (a, m) => {
  let count = 0;
  for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) if ((a[i] + a[j]) % m === 0) count += 1;
  return count;
};

test('the pairs of [1, 2, 3, 4, 5, 6] with a sum divisible by 3 are counted as the lecture prints: 0, 1, 1, 2, 4, 5', () => {
  const run = pairRemainderSteps([1, 2, 3, 4, 5, 6], 3);
  assert.deepEqual(run.steps.map((s) => s.total), [0, 0, 1, 1, 2, 4, 5]);
  assert.deepEqual(run.steps.slice(1).map((s) => [s.r, s.need, s.earlier]), [[1, 2, 0], [2, 1, 1], [0, 0, 0], [1, 2, 1], [2, 1, 2], [0, 0, 1]]);
  assert.deepEqual(run.steps[6].seen, [2, 2, 2]);
  assert.equal(run.total, 5);
});

test('a remainder that pairs with itself (0, or half of m) pairs only with earlier items, never with itself', () => {
  assert.equal(pairRemainderSteps([5, 10, 15, 20, 25], 5).total, 10, 'five items with remainder 0: 5 x 4 / 2 pairs');
  assert.equal(pairRemainderSteps([2, 6, 10, 14], 4).total, 6, 'four items with remainder 2 (half of 4): every pair sums to a multiple of 4');
  assert.equal(pairRemainderSteps([7], 7).total, 0, 'one item has no pair');
});

test('the carried counts agree with trying every pair, on 600 random lists', () => {
  let seed = 8;
  const next = () => { seed = (seed * 75 + 74) % 65537; return seed; };
  for (let t = 0; t < 600; t++) {
    const items = Array.from({ length: 1 + (next() % 14) }, () => next() % 50);
    const m = 1 + (next() % 9);
    assert.equal(pairRemainderSteps(items, m).total, slowPairs(items, m), JSON.stringify([items, m]));
  }
});
