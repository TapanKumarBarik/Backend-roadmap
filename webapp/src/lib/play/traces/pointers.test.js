import test from 'node:test';
import assert from 'node:assert/strict';
import { pairRun, waterRun } from './pointers.js';

test('the pair search finds 3 pairs of [1, 2, 3, 4, 5, 6, 7] for 8 in 3 looks, as the lecture prints, and tries 21 pairs the slow way', () => {
  const run = pairRun([1, 2, 3, 4, 5, 6, 7], 8);
  assert.equal(run.pairs, 3);
  assert.equal(run.looks, 3);
  assert.equal(run.slow, 21);
  assert.deepEqual(run.found, [[0, 6], [1, 5], [2, 4]]);
  assert.equal(pairRun([2, 4, 6, 8], 7).pairs, 0);
  assert.equal(pairRun([2, 4, 6, 8], 7).looks, 3);
  assert.equal(pairRun([1, 3, 5, 7, 9], 12).pairs, 2);
  const big = Array.from({ length: 100000 }, (_, i) => 2 * i);
  const long = pairRun(big, 100000);
  assert.equal(long.pairs, 25000);
  assert.equal(long.looks, 74999);
});

test('the pair search agrees with trying every pair on random sorted lists of different numbers', () => {
  let seed = 5;
  const next = () => (seed = (seed * 75 + 74) % 65537);
  for (let round = 0; round < 300; round++) {
    const set = new Set();
    const size = next() % 12;
    while (set.size < size) set.add(next() % 40);
    const list = [...set].sort((x, y) => x - y);
    for (let target = 0; target < 80; target += 3) {
      let slow = 0;
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (list[i] + list[j] === target) slow++;
      assert.equal(pairRun(list, target).pairs, slow, `${list} ${target}`);
    }
  }
});

test('the container search finds 49 for [1, 8, 6, 2, 5, 4, 8, 3, 7] in 8 looks, 16 for [4, 3, 2, 1, 4] in 4, as the lecture prints', () => {
  const run = waterRun([1, 8, 6, 2, 5, 4, 8, 3, 7]);
  assert.equal(run.best, 49);
  assert.equal(run.looks, 8);
  assert.equal(run.slow, 36);
  assert.equal(waterRun([4, 3, 2, 1, 4]).best, 16);
  assert.equal(waterRun([4, 3, 2, 1, 4]).looks, 4);
  assert.equal(waterRun([1, 1]).best, 1);
  const first = run.steps.find((s) => s.kind === 'look');
  assert.equal(first.area, 8, 'the two outer walls: min(1, 7) * 8');
  assert.equal(first.moves, 'left', 'the shorter wall is the left one');
});

test('the container search agrees with trying every pair on random lists', () => {
  let seed = 7;
  const next = () => (seed = (seed * 75 + 74) % 65537);
  for (let round = 0; round < 500; round++) {
    const heights = Array.from({ length: next() % 12 }, () => next() % 15);
    let slow = 0;
    for (let i = 0; i < heights.length; i++) for (let j = i + 1; j < heights.length; j++) slow = Math.max(slow, Math.min(heights[i], heights[j]) * (j - i));
    assert.equal(waterRun(heights).best, slow, `${heights}`);
  }
});
