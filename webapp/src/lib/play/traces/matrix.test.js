import test from 'node:test';
import assert from 'node:assert/strict';
import { spiralRun, transposed, rotationStages, rotatedCell, lineCells, lineCount, groupLines, rectSumSteps } from './matrix.js';

const grid = (n, m) => Array.from({ length: n }, (_, i) => Array.from({ length: m }, (_, j) => i * m + j + 1));

test('spiral order prints what the lecture prints for the 3 × 4, the taller-than-wide and the single row', () => {
  assert.deepEqual(spiralRun(grid(3, 4)).order, [1, 2, 3, 4, 8, 12, 11, 10, 9, 5, 6, 7]);
  assert.deepEqual(spiralRun(grid(3, 2)).order, [1, 2, 4, 6, 5, 3]);
  assert.deepEqual(spiralRun([[1, 2, 3]]).order, [1, 2, 3]);
  // every cell is read once, on any shape
  for (const [n, m] of [[1, 1], [1, 5], [5, 1], [2, 2], [4, 3], [5, 5], [3, 7]]) {
    const run = spiralRun(grid(n, m));
    assert.equal(run.steps.length, n * m);
    assert.equal(new Set(run.steps.map((s) => `${s.i},${s.j}`)).size, n * m);
  }
});

test('the walls shrink after each side: top 0 at first, 1 once the top row is read', () => {
  const steps = spiralRun(grid(3, 4)).steps;
  assert.deepEqual(steps[0].walls, { top: 0, bottom: 2, left: 0, right: 3 });
  const sides = steps.map((s) => s.side).filter((side, k, all) => side !== all[k - 1]); // each side once, in the order it is walked
  assert.deepEqual(sides, ['top', 'right', 'bottom', 'left', 'top']);
  assert.equal(steps[4].side, 'right');
  assert.deepEqual(steps[4].walls, { top: 1, bottom: 2, left: 0, right: 3 });
});

test('a quarter turn is a transpose and a reversal, and every cell lands on (j, n − 1 − i) clockwise; four turns give the matrix back', () => {
  const M = grid(3, 3);
  const [original, T, clockwise] = rotationStages(M, true);
  assert.deepEqual(original, M);
  assert.deepEqual(T, [[1, 4, 7], [2, 5, 8], [3, 6, 9]]);
  assert.deepEqual(clockwise, [[7, 4, 1], [8, 5, 2], [9, 6, 3]]);
  assert.deepEqual(rotationStages(M, false)[2], [[3, 6, 9], [2, 5, 8], [1, 4, 7]]);
  for (const dir of [true, false]) {
    const turned = rotationStages(M, dir)[2];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const [a, b] = rotatedCell(i, j, 3, dir);
      assert.equal(turned[a][b], M[i][j]);
    }
  }
  let R = M;
  for (let k = 0; k < 4; k++) R = rotationStages(R, true)[2];
  assert.deepEqual(R, M);
  assert.deepEqual(transposed([[1, 2, 3], [4, 5, 6]]), [[1, 4], [2, 5], [3, 6]]);
});

test('the lines through a grid: the lecture groups a 3 × 3 by i + j and i − j, and an n × m has n + m − 1 diagonals', () => {
  const M = grid(3, 3);
  assert.deepEqual(groupLines(M, 'anti-diagonal').map((g) => g.cells), [[1], [2, 4], [3, 5, 7], [6, 8], [9]]);
  assert.deepEqual(groupLines(M, 'diagonal').map((g) => [g.key, g.cells]), [[-2, [3]], [-1, [2, 6]], [0, [1, 5, 9]], [1, [4, 8]], [2, [7]]]);
  for (const kind of ['row', 'column', 'diagonal', 'anti-diagonal']) for (const [n, m] of [[3, 3], [3, 4], [1, 5], [5, 2]]) {
    assert.equal(groupLines(grid(n, m), kind).length, lineCount(kind, n, m), `${kind} ${n}x${m}`);
  }
  assert.deepEqual(lineCells(3, 4, 'diagonal', 1, 2), [[0, 1], [1, 2], [2, 3]]);
  assert.deepEqual(lineCells(3, 4, 'anti-diagonal', 1, 2), [[0, 3], [1, 2], [2, 1]]);
  assert.deepEqual(lineCells(3, 4, 'row', 1, 2), [[1, 0], [1, 1], [1, 2], [1, 3]]);
  assert.deepEqual(lineCells(3, 4, 'column', 1, 2), [[0, 2], [1, 2], [2, 2]]);
});

test('the rectangle of rows 1..2 and columns 1..2 of the 4 x 4 grid of 1 to 16 is 54 - 6 - 15 + 1 = 34, as the lecture prints', () => {
  const m = grid(4, 4);
  const run = rectSumSteps(m, 1, 1, 2, 2);
  assert.deepEqual(run.steps.map((s) => s.kind), ['start', 'whole', 'above', 'left', 'corner']);
  assert.deepEqual(run.steps.slice(1).map((s) => [s.rows, s.cols, s.sign, s.value]), [[3, 3, 1, 54], [1, 3, -1, 6], [3, 1, -1, 15], [1, 1, 1, 1]]);
  assert.deepEqual(run.steps.map((s) => s.running), [0, 54, 48, 33, 34]);
  assert.equal(run.sum, 34);
  assert.equal(rectSumSteps(m, 2, 0, 3, 1).sum, 46, 'the lecture prints 46 for rows 2..3 and columns 0..1');
  assert.equal(rectSumSteps(m, 0, 0, 3, 3).sum, 136, 'and 136 for the whole grid');
  assert.deepEqual(rectSumSteps(m, 0, 0, 3, 3).steps.slice(2).map((s) => s.value), [0, 0, 0], 'a rectangle at the corner has nothing to cut away');
});

test('the four blocks give the sum of every rectangle of 300 random grids', () => {
  let seed = 5;
  const next = () => { seed = (seed * 75 + 74) % 65537; return seed; };
  for (let t = 0; t < 300; t++) {
    const h = 1 + (next() % 6);
    const w = 1 + (Math.floor(seed / 7) % 6);
    const m = Array.from({ length: h }, () => Array.from({ length: w }, () => (next() % 21) - 10));
    for (let r1 = 0; r1 < h; r1++) for (let r2 = r1; r2 < h; r2++) for (let c1 = 0; c1 < w; c1++) for (let c2 = c1; c2 < w; c2++) {
      let slow = 0;
      for (let i = r1; i <= r2; i++) for (let j = c1; j <= c2; j++) slow += m[i][j];
      assert.equal(rectSumSteps(m, r1, c1, r2, c2).sum, slow);
    }
  }
});
