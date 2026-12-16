import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLUMNS, ROWS, bound, groupRows, prune } from './rowGroups.js';

const base = { order: 'photo', size: 10000, wanted: ['r'] };

test('the photograph table has 273,280 rows in 28 row groups of 10,000 (the last one has 3,280)', () => {
  assert.equal(ROWS, 273280);
  assert.equal(prune({ ...base, column: 'y', low: 0, high: 426 }).groups, 28);
  assert.equal(groupRows(10000, 27), 3280);
});

test('numbers of row groups read agree with what Polars reported for the same files in the lesson', () => {
  const read = (order, column, low, high) => prune({ ...base, order, column, low, high }).readGroups;
  assert.equal(read('photo', 'y', 0, 30), 2);
  assert.equal(read('photo', 'x', 0, 50), 28);
  assert.equal(read('photo', 'r', 250, 32767), 27);
  assert.equal(read('photo', 'r', 100, 110), 27);
  assert.equal(read('sorted', 'y', 0, 30), 19);
  assert.equal(read('sorted', 'x', 0, 50), 25);
  assert.equal(read('sorted', 'r', 250, 32767), 2);
  assert.equal(read('sorted', 'r', 100, 110), 2);
});

test('matching rows are exact counts of the real pixels', () => {
  assert.equal(prune({ ...base, column: 'y', low: 0, high: 30 }).matches, 19840);
  assert.equal(prune({ ...base, column: 'x', low: 0, high: 50 }).matches, 21777);
  assert.equal(prune({ ...base, column: 'r', low: 250, high: 255 }).matches, 5408);
  assert.equal(prune({ ...base, column: 'r', low: 100, high: 110 }).matches, 9517);
});

test('values decoded count the filter column once, and a full scan decodes every value', () => {
  const one = prune({ ...base, column: 'y', low: 0, high: 30 });
  assert.equal(one.columns, 2);
  assert.equal(one.values, 20000 * 2);
  const all = prune({ ...base, wanted: [...COLUMNS], column: 'r', low: 0, high: 255 });
  assert.equal(all.values, ROWS * 5);
  assert.equal(all.wholeTable, ROWS * 5);
});

test('bounds are clamped to the column and bad input falls back', () => {
  assert.equal(bound('900', 'x', 5), 639);
  assert.equal(bound('-4', 'r', 5), 0);
  assert.equal(bound('', 'y', 7), 7);
  assert.equal(bound('abc', 'y', 7), 7);
});
