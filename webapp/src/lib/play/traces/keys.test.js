import test from 'node:test';
import assert from 'node:assert/strict';
import { prefixCount, runStarts, windowCounts } from './keys.js';

// The numbers below are the ones lecture 20 prints (its first program, the longest run and the sliding window), so the pieces and the lecture cannot drift apart.

/** The slow way: try every run. */
const runsWithSum = (values, k) => {
  let n = 0;
  for (let a = 0; a < values.length; a += 1) {
    let sum = 0;
    for (let b = a; b < values.length; b += 1) {
      sum += values[b];
      if (sum === k) n += 1;
    }
  }
  return n;
};

test('the stall\'s eight takings with k = 4: totals 0 2 1 4 5 3 7 7 10 and four runs, found one place at a time', () => {
  const values = [2, -1, 3, 1, -2, 4, 0, 3];
  const run = prefixCount(values, 4);
  assert.deepEqual(run.totals, [0, 2, 1, 4, 5, 3, 7, 7, 10]);
  assert.equal(run.count, 4);
  const rows = run.steps.filter((s) => s.kind === 'value').map((s) => [s.x, s.total, s.need, s.hits, s.count]);
  assert.deepEqual(rows, [[2, 2, -2, 0, 0], [-1, 1, -3, 0, 0], [3, 4, 0, 1, 1], [1, 5, 1, 1, 2], [-2, 3, -1, 0, 2], [4, 7, 3, 1, 3], [0, 7, 3, 1, 4], [3, 10, 6, 0, 4]], 'the table the lecture prints');
  const found = run.steps.filter((s) => s.runs.length).map((s) => s.runs);
  assert.deepEqual(found, [[[0, 2]], [[2, 3]], [[5, 5]], [[5, 6]]], 'the runs 2 -1 3, 3 1, 4 and 4 0, as places of the values');
  assert.equal(run.steps.length, 1 + 8 + 1, 'a start, a step for each value, the end');
  assert.deepEqual(run.steps[0].seen, [[0, 1]], 'the map starts with the total 0 seen once');
  assert.deepEqual(run.steps.at(-1).seen.find(([t]) => t === 7), [7, 2], 'the total 7 has appeared twice');
});

test('the order is look first, then store: with k = 0 a place never counts itself', () => {
  const run = prefixCount([2, -1, 3, 1, -2, 4, 0, 3], 0);
  assert.equal(run.count, 1, 'only the single 0 adds up to 0');
  assert.equal(prefixCount([0, 0, 0, 0], 0).count, 10, 'every run of four zeros: 4 + 3 + 2 + 1');
  assert.equal(prefixCount([], 0).count, 0);
  assert.equal(prefixCount([5], 5).count, 1, 'a run that starts at the first value needs the total 0 in the map');
});

test('the count is the same as trying every run, on small lists with negative numbers and zeros', () => {
  let seed = 7;
  const next = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed; };
  for (let t = 0; t < 400; t += 1) {
    const n = next() % 9;
    const values = Array.from({ length: n }, () => (next() % 13) - 6);
    const k = (next() % 11) - 5;
    assert.equal(prefixCount(values, k).count, runsWithSum(values, k), `${values.join(' ')} with k = ${k}`);
  }
});

test('the longest run of 5 | 7 8 9 | 40 41 42 43 | 100 is 4, and only the run starts walk', () => {
  const values = [41, 7, 40, 9, 8, 100, 42, 5, 43];
  const run = runStarts(values, true);
  assert.equal(run.best, 4);
  assert.deepEqual(run.bestRun, [40, 41, 42, 43]);
  assert.deepEqual(run.distinct, [5, 7, 8, 9, 40, 41, 42, 43, 100]);
  const kinds = run.steps.filter((s) => s.x !== undefined).map((s) => [s.x, s.kind]);
  assert.deepEqual(kinds, [[41, 'skip'], [7, 'walk'], [40, 'walk'], [9, 'skip'], [8, 'skip'], [100, 'walk'], [42, 'skip'], [5, 'walk'], [43, 'skip']]);
  assert.equal(run.looks, 9 + 1 + 3 + 4 + 1, 'nine "does it start a run?" questions, and the walks of the four starts: 1, 3, 4 and 1');
  assert.equal(runStarts(values, false).looks, 18, 'counting from every number: 1 + (3 + 2 + 1) + (4 + 3 + 2 + 1) + 1');
  assert.equal(runStarts(values, false).best, 4);
});

test('1,000 numbers that make one run: 500,500 looks from every number, 2,000 from the starts', () => {
  const scrambled = Array.from({ length: 1000 }, (_, i) => (i * 7) % 1000);
  assert.equal(new Set(scrambled).size, 1000);
  const every = runStarts(scrambled, false);
  const starts = runStarts(scrambled, true);
  assert.equal(every.best, 1000);
  assert.equal(starts.best, 1000);
  assert.equal(every.looks, 500_500);
  assert.equal(starts.looks, 2000);
});

test('repeated numbers count once, so the longest run of 1 2 2 3 is 3; an empty list has none', () => {
  assert.equal(runStarts([1, 2, 2, 3], true).best, 3);
  assert.equal(runStarts([1, 2, 2, 3], false).best, 3);
  assert.equal(runStarts([], true).best, 0);
  assert.equal(runStarts([7, 7, 7], true).best, 1);
  assert.equal(runStarts([-2, -1, 0, 1, -3], true).best, 5, 'negative numbers are fine');
});

test('distinct numbers in windows of 4: 3 4 4 3 3 2 2, and the 1 is deleted when its count reaches 0', () => {
  const values = [1, 2, 1, 3, 4, 2, 3, 3, 3, 5];
  const run = windowCounts(values, 4);
  assert.deepEqual(run.answers, [3, 4, 4, 3, 3, 2, 2]);
  assert.equal(run.windows, 7);
  assert.equal(run.updates, 10 + 6, 'ten additions and six removals');
  const deleted = run.steps.filter((s) => s.deleted).map((s) => [s.i, s.removed]);
  assert.deepEqual(deleted, [[6, 1], [8, 4], [9, 2]], 'three keys are deleted in all; at the first, where [1, 3, 4, 2] slides to [3, 4, 2, 3] the only 1 leaves');
  const sixth = run.steps.find((s) => s.i === 6);
  assert.deepEqual(sixth.table.slice().sort((a, b) => a[0] - b[0]), [[2, 1], [3, 2], [4, 1]], 'the key 1 is gone, so the map has 3 keys and not 4');
  assert.equal(sixth.distinct, 3);
});

test('a count that does not reach 0 keeps its key, and the first windows are not complete until k values are in', () => {
  const run = windowCounts([4, 5, 4, 6, 6, 6], 3);
  assert.deepEqual(run.answers, [2, 3, 2, 1]);
  assert.deepEqual(run.steps.slice(1, 4).map((s) => s.distinct), [null, null, 2], 'two values in: no window yet');
  const second = run.steps.find((s) => s.i === 3);
  assert.deepEqual([second.added, second.removed, second.removedCount, second.deleted], [6, 4, 1, false], 'one of the two 4s leaves, the key stays');
  assert.deepEqual(windowCounts([7, 7, 7, 7, 7], 2).answers, [1, 1, 1, 1]);
  assert.deepEqual(windowCounts([1, 2, 3], 3).answers, [3]);
  assert.deepEqual(windowCounts([1, 2], 3).answers, [], 'a window larger than the list has no answers');
});

test('1,000 numbers with windows of 100: 1,900 updates, against 90,100 additions when every window is counted again', () => {
  const values = Array.from({ length: 1000 }, (_, i) => i % 37);
  const run = windowCounts(values, 100);
  assert.equal(run.updates, 1000 + 900);
  assert.equal(run.windows, 901);
  assert.equal(100 * run.windows, 90_100);
  // against a set built for each window
  const slow = [];
  for (let i = 0; i + 100 <= values.length; i += 1) slow.push(new Set(values.slice(i, i + 100)).size);
  assert.deepEqual(run.answers, slow);
});
