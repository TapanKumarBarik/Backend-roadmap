import test from 'node:test';
import assert from 'node:assert/strict';
import { LAB_HOPS, LIST_REDUCERS, PROGRAM2_HOPS, doubling, listLength, parallelWrites, row } from './genaiLcReducer.js';

// The expected numbers are the tables of lesson 12 (Program 2 part 2, Lab step 1, and the answer of "change one thing and predict"), copied from the lesson text.

test('Program 2: returning only the update grows by one a hop, returning the whole state gives 1, 3, 7, ... 1023', () => {
  assert.deepEqual(PROGRAM2_HOPS.map((t) => row(t).partial), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(PROGRAM2_HOPS.map((t) => row(t).whole), [1, 3, 7, 15, 31, 63, 127, 255, 511, 1023]);
});

test('2^t - 1 for every row, and 1,048,575 entries after twenty hops', () => {
  for (let t = 1; t <= 20; t += 1) assert.equal(row(t).whole, doubling(t));
  assert.equal(row(20).whole, 1048575);
});

test('Lab step 1: operator.add, keep last 20 and keep last 5 at 4, 8, 12, 16 and 20 hops', () => {
  const [add, last20, last5] = LIST_REDUCERS;
  assert.deepEqual(LAB_HOPS.map((t) => row(t, add.cap).whole), [15, 255, 4095, 65535, 1048575]);
  assert.deepEqual(LAB_HOPS.map((t) => row(t, last20.cap).whole), [15, 20, 20, 20, 20]);
  assert.deepEqual(LAB_HOPS.map((t) => row(t, last5.cap).whole), [5, 5, 5, 5, 5]);
});

test('a bounded reducer hides the bug: 15 entries at 4 hops under keep-last-20, the same as unbounded', () => {
  assert.equal(listLength(4, true, 20), listLength(4, true, null));
  assert.notEqual(listLength(5, true, 20), listLength(5, true, null));
});

test('the partial update fits under any cap until the cap is reached', () => {
  assert.equal(listLength(3, false, 5), 3);
  assert.equal(listLength(12, false, 5), 5);
  assert.equal(listLength(12, false, null), 12);
});

test('two parallel writes of 3 and 5: add gives 8, the builtin max raises ValueError, the max lambda 5, the min lambda 0 (the channel starts at 0), take-the-new 5', () => {
  const r = Object.fromEntries(['add', 'builtinMax', 'lambdaMax', 'lambdaMin', 'lambdaNew'].map((id) => [id, parallelWrites(3, 5, id)]));
  assert.equal(r.add.result, 8);
  assert.equal(r.builtinMax.error, 'ValueError: no signature found for builtin <built-in function max>');
  assert.equal(r.lambdaMax.result, 5);
  assert.equal(r.lambdaMin.result, 0);
  assert.equal(r.lambdaNew.result, 5);
  assert.deepEqual(r.add.steps, [0, 3, 8]);
  assert.deepEqual(r.lambdaMin.steps, [0, 0, 0]);
});
