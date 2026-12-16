import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apply, baseLayout, defaultStrides, isCContiguous, isFContiguous } from './strides.js';

const base = baseLayout(3, 4, 4, 'C'); // np.arange(12, dtype=np.int32).reshape(3, 4)

test('a 3 by 4 int32 array has strides (16, 4), as NumPy reports', () => {
  assert.deepEqual(base.strides, [16, 4]);
  assert.deepEqual(baseLayout(3, 4, 4, 'F').strides, [4, 12]);
});

test('a transpose swaps shape and strides and copies nothing', () => {
  const t = apply(base, 'transpose');
  assert.deepEqual(t.shape, [4, 3]);
  assert.deepEqual(t.strides, [4, 16]);
  assert.equal(t.copy, false);
  assert.equal(t.cContiguous, false);
  assert.equal(t.fContiguous, true);
  assert.deepEqual(t.elements.slice(0, 3).map((e) => e.byte), [0, 16, 32]); // the first row of the transpose is the first column
});

test('a row is one block of bytes and a column is a stride apart', () => {
  const row = apply(base, 'row', { row: 1, col: 0 });
  assert.deepEqual(row.elements.map((e) => e.byte), [16, 20, 24, 28]);
  assert.equal(row.cContiguous, true);
  const column = apply(base, 'column', { row: 0, col: 2 });
  assert.deepEqual(column.elements.map((e) => e.byte), [8, 24, 40]);
  assert.deepEqual(column.strides, [16]);
  assert.equal(column.cContiguous, false);
});

test('every other column is a view with a doubled column stride, as in the lesson', () => {
  const v = apply(base, 'everyOther');
  assert.deepEqual(v.shape, [3, 2]);
  assert.deepEqual(v.strides, [16, 8]);
  assert.equal(v.copy, false);
  assert.equal(v.cContiguous, false);
});

test('integer-array indexing always copies, and the copy is C-contiguous', () => {
  const f = apply(base, 'fancy');
  assert.equal(f.copy, true);
  assert.equal(f.cContiguous, true);
  assert.deepEqual(f.strides, [16, 4]);
});

test('ravel of a transpose copies in a C array and is a view in an F array', () => {
  assert.equal(apply(base, 'ravelT').copy, true);
  assert.equal(apply(baseLayout(3, 4, 4, 'F'), 'ravelT').copy, false);
});

test('cache lines: a float32 row of 16 is one fetch, a column of 16 is sixteen, and a transposed ravel fetches a line for every number', () => {
  const big = baseLayout(16, 16, 4, 'C');
  assert.equal(apply(big, 'row', { row: 5, col: 0 }).fetches, 1);
  assert.equal(apply(big, 'column', { row: 0, col: 5 }).fetches, 16);
  assert.equal(apply(big, 'column', { row: 0, col: 5 }).useful, 16 * 4 / (16 * 64));
  assert.equal(apply(big, 'ravelT').fetches, 256);
});

test('the contiguity tests ignore axes of length one and agree with default strides', () => {
  assert.equal(isCContiguous([1, 4], [999, 4], 4), true);
  assert.equal(isFContiguous([4, 1], [4, 999], 4), true);
  assert.deepEqual(defaultStrides([4, 5, 6], 1), [30, 6, 1]);
});
