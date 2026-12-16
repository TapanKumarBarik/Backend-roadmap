import { test } from 'node:test';
import assert from 'node:assert/strict';
import { broadcast, countOf, parseShape, showShape } from './broadcast.js';

test('the lesson example: (8, 1, 6, 1) with (7, 1, 5) is (8, 7, 6, 5)', () => {
  assert.deepEqual(broadcast([8, 1, 6, 1], [7, 1, 5]).shape, [8, 7, 6, 5]);
});

test('a per-feature value lines up with the columns and a per-row value does not', () => {
  assert.deepEqual(broadcast([5, 3], [3]).shape, [5, 3]);
  assert.equal(broadcast([4, 3], [4]).shape, null);
  assert.deepEqual(broadcast([4, 3], [4, 1]).shape, [4, 3]);
});

test('a column and a row make a table', () => {
  const r = broadcast([3, 1], [1, 4]);
  assert.deepEqual(r.shape, [3, 4]);
  assert.deepEqual(r.rows.map((x) => x.why), ['stretch-b', 'stretch-a']);
});

test('the pair that fails is named, counted from the right', () => {
  const r = broadcast([4, 3], [4]);
  const clash = r.rows.find((x) => x.why === 'clash');
  assert.deepEqual([clash.a, clash.b, clash.fromRight], [3, 4, 1]);
});

test('a missing axis counts as 1 and the image example keeps its shape', () => {
  assert.deepEqual(broadcast([256, 256, 3], [3]).shape, [256, 256, 3]);
  assert.equal(broadcast([2, 1], [8, 4, 3]).shape, null);
});

test('shapes are read as NumPy writes them, and rubbish is refused', () => {
  assert.deepEqual(parseShape('(3, 1)'), [3, 1]);
  assert.deepEqual(parseShape('4,'), [4]);
  assert.deepEqual(parseShape(' 8,1,6,1 '), [8, 1, 6, 1]);
  assert.equal(parseShape(''), null);
  assert.equal(parseShape('3, x'), null);
  assert.equal(parseShape('0, 2'), null);
  assert.equal(showShape([4]), '(4,)');
  assert.equal(countOf([8, 7, 6, 5]), 1680);
});
