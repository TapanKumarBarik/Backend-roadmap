import test from 'node:test';
import assert from 'node:assert/strict';
import { staircaseRun, ringRotateRun, rainWater, euclidRun, columnNumberRun, columnTitleRun, sharedRectangle } from './problems.js';
import { rotationStages } from './matrix.js';

const price = [[120, 180, 260, 340], [150, 230, 310, 420], [210, 300, 390, 480], [260, 360, 470, 590]];

test('the staircase search finds 390 at (2, 2) in 4 looks and 360 at (3, 1) in 6, and 250 is not there after 7 looks', () => {
  const find = (t) => { const run = staircaseRun(price, t); return [run.found, run.steps.length]; };
  assert.deepEqual(find(390), [[2, 2], 4]);
  assert.deepEqual(find(360), [[3, 1], 6]);
  assert.deepEqual(find(250), [null, 7]);
  // from the top-right, left and down only: never more than n + m - 1 looks, and every value in the grid is found
  for (const row of price) for (const v of row) assert.ok(staircaseRun(price, v).found && staircaseRun(price, v).steps.length <= 7);
  // 340 is too small (down), 420 too big (left), 310 too small (down), then 390
  assert.deepEqual(staircaseRun(price, 390).steps.map((s) => s.action), ['down', 'left', 'down', 'found']);
});

test('rotating in place, ring by ring, gives the lecture\'s matrix and agrees with transpose-then-reverse for every size', () => {
  const M = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16]];
  const run = ringRotateRun(M);
  assert.deepEqual(run.result, [[13, 9, 5, 1], [14, 10, 6, 2], [15, 11, 7, 3], [16, 12, 8, 4]]);
  assert.equal(run.steps.length, 5); // the start, then three four-cell cycles on the outer ring and one on the inner
  assert.deepEqual(run.steps.map((s) => s.cycle && [s.cycle.layer, s.cycle.k]), [null, [0, 0], [0, 1], [0, 2], [1, 0]]);
  for (let n = 1; n <= 7; n++) {
    const grid = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => i * n + j + 1));
    assert.deepEqual(ringRotateRun(grid).result, rotationStages(grid, true)[2], `n = ${n}`);
  }
  // each cycle moves the top value to the right side
  const first = run.steps[1].cycle;
  assert.equal(run.steps[1].matrix[first.cells.right[0]][first.cells.right[1]], first.before.top);
});

test('the rain water over the lecture\'s bars is 0, 3, 1, 3, 0, 2, 3, 1, 0, 0: 13 in all', () => {
  const run = rainWater([3, 0, 2, 0, 4, 1, 0, 2, 3, 1]);
  assert.deepEqual(run.left, [3, 3, 3, 3, 4, 4, 4, 4, 4, 4]);
  assert.deepEqual(run.right, [4, 4, 4, 4, 4, 3, 3, 3, 3, 1]);
  assert.deepEqual(run.water, [0, 3, 1, 3, 0, 2, 3, 1, 0, 0]);
  assert.equal(run.total, 13);
});

test('Euclid: gcd(1071, 462) takes three divisions to reach 21, and the least common multiples are the ones the lecture prints', () => {
  const run = euclidRun(1071, 462);
  assert.deepEqual(run.steps, [{ a: 1071, b: 462, q: 2, r: 147 }, { a: 462, b: 147, q: 3, r: 21 }, { a: 147, b: 21, q: 7, r: 0 }]);
  assert.equal(run.gcd, 21);
  assert.equal(run.lcm, 23562);
  assert.deepEqual([[4, 6], [21, 6], [5, 7], [12, 12]].map(([a, b]) => euclidRun(a, b).lcm), [12, 42, 35, 12]);
  // a smaller first number just swaps the pair in the first division
  assert.deepEqual(euclidRun(462, 1071).steps[0], { a: 462, b: 1071, q: 0, r: 462 });
  assert.equal(euclidRun(462, 1071).gcd, 21);
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  for (const [a, b] of [[1, 1], [17, 5], [100, 75], [99999, 33333], [97, 89]]) assert.equal(euclidRun(a, b).gcd, gcd(a, b));
});

test('spreadsheet columns: the lecture\'s titles and numbers both ways, and 1 to 20,000 survive the round trip', () => {
  const asked = ['A', 'Z', 'AA', 'AZ', 'BA', 'ZZ', 'AAA', 'XFD'];
  assert.deepEqual(asked.map((t) => columnNumberRun(t).number), [1, 26, 27, 52, 53, 702, 703, 16384]);
  assert.deepEqual([1, 26, 27, 52, 53, 702, 703, 16384].map((n) => columnTitleRun(n).title), asked);
  assert.deepEqual(columnNumberRun('AB').steps, [{ ch: 'A', digit: 1, before: 0, after: 1 }, { ch: 'B', digit: 2, before: 1, after: 28 }]);
  assert.deepEqual(columnTitleRun(28).steps.map((s) => [s.n, s.shifted, s.quotient, s.digit, s.letter]), [[28, 27, 1, 1, 'B'], [1, 0, 0, 0, 'A']]);
  for (let k = 1; k < 20000; k++) assert.equal(columnNumberRun(columnTitleRun(k).title).number, k);
});

test('two rectangles overlap when their x ranges and their y ranges do: the lecture\'s six cases, and touching is not overlapping', () => {
  const cases = [[[0, 0, 4, 3], [2, 1, 6, 5], true, 4], [[0, 0, 2, 2], [2, 0, 4, 2], false, 0], [[0, 0, 2, 2], [2, 2, 3, 3], false, 0], [[0, 0, 9, 9], [3, 3, 5, 4], true, 2], [[0, 0, 2, 2], [5, 0, 7, 2], false, 0], [[0, 0, 2, 2], [0, 5, 2, 7], false, 0]];
  for (const [a, b, overlap, area] of cases) {
    const result = sharedRectangle(a, b);
    assert.equal(result.overlap, overlap);
    assert.equal(result.area, area);
  }
  assert.deepEqual(sharedRectangle([0, 0, 4, 3], [2, 1, 6, 5]).box, [2, 1, 4, 3]);
  assert.equal(sharedRectangle([0, 0, 2, 2], [2, 0, 4, 2]).box, null);
});
