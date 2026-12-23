import test from 'node:test';
import assert from 'node:assert/strict';
import { medianRun } from './median.js';

/** @param {number[]} stream */
const slow = (stream) => stream.map((_, k) => [...stream.slice(0, k + 1)].sort((p, q) => p - q)[k >> 1]);

test('the lecture streams: 2 7 4 1 8 gives 2 2 4 2 4 and 5 15 1 3 gives 5 5 5 3', () => {
  assert.deepEqual(medianRun([2, 7, 4, 1, 8]).medians, [2, 2, 4, 2, 4]);
  assert.deepEqual(medianRun([5, 15, 1, 3]).medians, [5, 5, 5, 3]);
});

test('the piece\'s own example: 5 15 1 3 8 2 gives 5 5 5 3 5 3', () => {
  assert.deepEqual(medianRun([5, 15, 1, 3, 8, 2]).medians, [5, 5, 5, 3, 5, 3]);
});

test('the heap operations are 3 for each number and 2 more for every second number: 21 for five numbers, 4,005 for 1,001', () => {
  assert.equal(medianRun([2, 7, 4, 1, 8]).ops, 21);
  let seed = 3;
  const rnd = (/** @type {number} */ m) => { seed = (seed * 7919 + 13) % 1000003; return seed % m; };
  const big = medianRun(Array.from({ length: 1001 }, () => rnd(1000000)));
  assert.equal(big.ops, 3 * 1001 + 2 * 501);
  assert.equal(big.ops, 4005);
});

test('on 400 random streams the medians equal the sorted way, and after every number the halves are in order and at most one apart', () => {
  let seed = 9;
  const rnd = (/** @type {number} */ m) => { seed = (seed * 7919 + 13) % 1000003; return seed % m; };
  for (let t = 0; t < 400; t++) {
    const stream = Array.from({ length: rnd(14) }, () => rnd(12));
    const run = medianRun(stream);
    assert.deepEqual(run.medians, slow(stream));
    for (const s of run.steps) {
      if (s.kind !== 'back' && s.kind !== 'even') continue;
      assert.ok(s.low.length === s.high.length || s.low.length === s.high.length + 1, JSON.stringify(s));
      if (s.high.length) assert.ok(Math.max(...s.low) <= Math.min(...s.high), JSON.stringify(s));
      assert.equal(s.median, Math.max(...s.low));
    }
  }
});

test('the three preset streams fit two trees of 5 places, and have 3 steps for each number plus the start and the end', () => {
  for (const stream of [[5, 15, 1, 3, 8, 2], [1, 2, 3, 4, 5, 6, 7], [7, 6, 5, 4, 3, 2, 1]]) {
    const run = medianRun(stream);
    assert.equal(run.steps.length, 3 * stream.length + 2);
    for (const s of run.steps) assert.ok(s.low.length <= 5 && s.high.length <= 5);
  }
});
