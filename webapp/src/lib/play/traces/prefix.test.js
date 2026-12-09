import test from 'node:test';
import assert from 'node:assert/strict';
import { prefixArray, rangeSum, carryForwardPairs, differenceRun, leaderRun, leaderBruteComparisons, windowRun, evenPairRun, parity } from './prefix.js';

test('the prefix array and the four range sums are the ones the lecture prints', () => {
  const a = [3, -1, 4, 1, 5, -9, 2];
  const P = prefixArray(a);
  assert.deepEqual(P, [0, 3, 2, 6, 7, 12, 3, 5]);
  const asked = [[0, 6], [2, 4], [3, 3], [1, 5]].map(([l, r]) => rangeSum(P, l, r).total);
  assert.deepEqual(asked, [5, 10, 1, 0]);
  // and a prefix array agrees with adding the range up item by item, for every range
  for (let l = 0; l < a.length; l++) for (let r = l; r < a.length; r++) assert.equal(rangeSum(P, l, r).total, a.slice(l, r + 1).reduce((x, y) => x + y, 0));
});

test('carry forward counts the A-before-G pairs of GAXAGAG as 5, carrying the A count', () => {
  const run = carryForwardPairs('GAXAGAG');
  assert.deepEqual(run.map((s) => s.seen), [0, 1, 1, 2, 2, 3, 3]);
  assert.deepEqual(run.map((s) => s.pairs), [0, 0, 0, 0, 2, 2, 5]);
  assert.deepEqual(run.map((s) => s.kind), ['second', 'first', 'other', 'first', 'second', 'first', 'second']);
  // against trying every pair
  const s = 'GAXAGAG';
  let brute = 0;
  for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) if (s[i] === 'A' && s[j] === 'G') brute += 1;
  assert.equal(run.at(-1).pairs, brute);
});

test('the difference array of the lecture ends as D = [-3, 10, 0, 8, 0, -10, 2, -2, -5] and the array [-3, 7, 7, 15, 15, 5, 7, 5]', () => {
  const updates = [[1, 4, 10], [3, 7, 5], [0, 2, -3], [6, 6, 2]];
  const run = differenceRun(8, updates);
  assert.equal(run.steps.length, 5);
  assert.deepEqual(run.D, [-3, 10, 0, 8, 0, -10, 2, -2, -5]);
  assert.deepEqual(run.final, [-3, 7, 7, 15, 15, 5, 7, 5]);
  assert.equal(run.steps[4].naiveSteps, 13);
  assert.equal(run.steps[4].diffSteps, 8);
  // every step is the array you would get by doing the updates the slow way
  const naive = new Array(8).fill(0);
  updates.forEach(([l, r, v], k) => {
    for (let i = l; i <= r; i++) naive[i] += v;
    assert.deepEqual(run.steps[k + 1].array, naive);
  });
});

test('the leaders of the towers are 7, 6, 5, 1 and carrying from the right looks at 7 towers, where looking right from every tower makes 12 comparisons', () => {
  const h = [4, 7, 3, 6, 2, 5, 1];
  const run = leaderRun(h);
  assert.deepEqual(run.leaders, [7, 6, 5, 1]);
  assert.deepEqual(run.indexes, [1, 3, 5, 6]);
  assert.deepEqual(run.steps.slice(1).map((s) => s.tallest), [1, 5, 5, 6, 6, 7, 7]); // the "tallest from here to the end" column the lecture prints
  assert.equal(run.steps.length, 8);
  assert.equal(leaderBruteComparisons(h), 12);
});

test('the window sums are the ones the lecture prints, and the least average is the window starting at 2: [8, 1, 1], sum 10, average 3.33', () => {
  const a = [5, 2, 8, 1, 1, 9, 3, 4];
  const run = windowRun(a, 3);
  assert.deepEqual(run.sums, [15, 11, 10, 11, 13, 16]);
  assert.deepEqual(run.least, { start: 2, sum: 10, average: 10 / 3 });
  assert.equal(run.least.average.toFixed(2), '3.33');
  assert.deepEqual(run.steps[1], { start: 1, sum: 11, entering: 3, leaving: 0 });
  // and every window length agrees with the prefix array
  const P = prefixArray(a);
  for (const k of [1, 2, 3, 4, 8]) assert.deepEqual(windowRun(a, k).sums, Array.from({ length: a.length - k + 1 }, (_, i) => P[i + k] - P[i]));
});

test('the even-sum subarrays of [4, -1, 2, 5, -3, 1, 6] number 13, from 5 even and 3 odd prefixes, and the count agrees with trying every subarray', () => {
  const a = [4, -1, 2, 5, -3, 1, 6];
  const run = evenPairRun(a);
  assert.deepEqual(run.P, [0, 4, 3, 5, 10, 7, 8, 14]);
  assert.deepEqual([run.evens, run.odds], [5, 3]);
  assert.equal(run.total, 13);
  assert.deepEqual(run.steps.map((s) => s.total), [0, 1, 1, 2, 4, 6, 9, 13]);
  for (const array of [a, [1], [2, 2, 2], [-1, -3, 4, 7, -8], [3, 5, 7, 9, 11, 13]]) {
    let brute = 0;
    for (let i = 0; i < array.length; i++) for (let j = i; j < array.length; j++) if (parity(array.slice(i, j + 1).reduce((x, y) => x + y, 0)) === 0) brute += 1;
    assert.equal(evenPairRun(array).total, brute);
  }
});
