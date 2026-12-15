// The algorithms behind the pieces about matrices (lectures 13 and 14), as plain functions the pieces draw and matrix.test.js checks against the numbers the lectures print.

// ── lecture 13: spiral order, rotating by 90 degrees, the lines through a grid ──

/** Reading a matrix in spiral order, one cell at a time. Every step says which cell, on which side of the ring, and where the four walls are while it is read. */
export function spiralRun(M) {
  const steps = [];
  let top = 0;
  let bottom = M.length - 1;
  let left = 0;
  let right = M[0].length - 1;
  const read = (i, j, side) => steps.push({ i, j, value: M[i][j], side, walls: { top, bottom, left, right } });
  while (top <= bottom && left <= right) {
    for (let j = left; j <= right; j++) read(top, j, 'top');
    top += 1;
    for (let i = top; i <= bottom; i++) read(i, right, 'right');
    right -= 1;
    if (top <= bottom) {
      for (let j = right; j >= left; j--) read(bottom, j, 'bottom');
      bottom -= 1;
    }
    if (left <= right) {
      for (let i = bottom; i >= top; i--) read(i, left, 'left');
      left += 1;
    }
  }
  return { steps, order: steps.map((s) => s.value) };
}

/** A matrix with its rows made columns: an n × m matrix becomes m × n. */
export const transposed = (M) => M[0].map((_, j) => M.map((row) => row[j]));

/** The three pictures of a quarter turn: the matrix, its transpose, and the transpose with each row reversed (clockwise) or the order of the rows reversed (anticlockwise). */
export function rotationStages(M, clockwise = true) {
  const T = transposed(M);
  const turned = clockwise ? T.map((row) => [...row].reverse()) : [...T].reverse();
  return [M, T, turned];
}

/** Where the cell (i, j) of an n × n matrix lands after a quarter turn: (j, n − 1 − i) clockwise, (n − 1 − j, i) anticlockwise. */
export const rotatedCell = (i, j, n, clockwise = true) => (clockwise ? [j, n - 1 - i] : [n - 1 - j, i]);

/** The four kinds of straight line through a grid, and the number that stays the same along each. */
export const LINE_KINDS = ['row', 'column', 'diagonal', 'anti-diagonal'];
const KEEP = { row: (i) => i, column: (i, j) => j, diagonal: (i, j) => i - j, 'anti-diagonal': (i, j) => i + j };

/** The number that every cell on the line through (i, j) shares. */
export const lineKey = (kind, i, j) => KEEP[kind](i, j);

/** Every cell of an n × m grid on the same line of `kind` as (i, j), top to bottom. */
export function lineCells(n, m, kind, i, j) {
  const key = lineKey(kind, i, j);
  const cells = [];
  for (let a = 0; a < n; a++) for (let b = 0; b < m; b++) if (lineKey(kind, a, b) === key) cells.push([a, b]);
  return cells;
}

/** How many lines of `kind` cross an n × m grid: n rows, m columns, n + m − 1 of each diagonal. */
export const lineCount = (kind, n, m) => (kind === 'row' ? n : kind === 'column' ? m : n + m - 1);

/** Every cell of M grouped by the number it keeps, in order of that number: `{ key, cells }` for each line. */
export function groupLines(M, kind) {
  const groups = new Map();
  M.forEach((row, i) => row.forEach((value, j) => {
    const key = lineKey(kind, i, j);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(value);
  }));
  return [...groups.entries()].sort((x, y) => x[0] - y[0]).map(([key, cells]) => ({ key, cells }));
}

// ── lecture 33: the sum of a rectangle from 2D prefix sums ──

/**
 * The sum of the rectangle of rows r1..r2 and columns c1..c2 (counted from 0, both ends included) as four blocks that start at the top-left corner (lecture 33): the block down
 * to the rectangle's bottom-right corner, less the block above it, less the block to its left, plus the corner that both cuts took away. `rows` and `cols` are how far each
 * block reaches (0 means the block is empty); `value` is the sum of the block (a prefix sum `S[rows][cols]`).
 *
 * @param {number[][]} m
 * @param {number} r1
 * @param {number} c1
 * @param {number} r2
 * @param {number} c2
 */
export function rectSumSteps(m, r1, c1, r2, c2) {
  const block = (rows, cols) => {
    let sum = 0;
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) sum += m[i][j];
    return sum;
  };
  /** @type {Array<{ kind: 'start' | 'whole' | 'above' | 'left' | 'corner', rows: number, cols: number, sign: number, value: number, running: number }>} */
  const steps = [{ kind: 'start', rows: 0, cols: 0, sign: 0, value: 0, running: 0 }];
  /** @type {Array<['whole' | 'above' | 'left' | 'corner', number, number, number]>} */
  const parts = [['whole', r2 + 1, c2 + 1, 1], ['above', r1, c2 + 1, -1], ['left', r2 + 1, c1, -1], ['corner', r1, c1, 1]];
  let running = 0;
  for (const [kind, rows, cols, sign] of parts) {
    const value = block(rows, cols);
    running += sign * value;
    steps.push({ kind, rows, cols, sign, value, running });
  }
  return { steps, sum: running };
}
