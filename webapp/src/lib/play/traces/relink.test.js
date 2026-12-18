import test from 'node:test';
import assert from 'node:assert/strict';
import { relinkRun } from './relink.js';

test('places 2 to 5 of 1..7 give 1 5 4 3 2 6 7 after 4 flips, the same as the lecture program', () => {
  const run = relinkRun([1, 2, 3, 4, 5, 6, 7], 2, 5);
  assert.deepEqual(run.order, [1, 5, 4, 3, 2, 6, 7]);
  assert.equal(run.flips, 4);
});

test('the whole list is reversed and the head moves', () => {
  const run = relinkRun([1, 2, 3], 1, 3);
  assert.deepEqual(run.order, [3, 2, 1]);
  assert.equal(run.steps[run.steps.length - 1].head, 2);
});

test('after the flips and before the joins the list is cut: the front still points at the old first node of the range', () => {
  const run = relinkRun([1, 2, 3, 4, 5, 6, 7], 2, 5);
  const afterFlips = run.steps[4];
  assert.equal(afterFlips.kind, 'flip');
  assert.equal(afterFlips.next[0], 1);
  assert.equal(afterFlips.next[1], -1);
});

test('the run agrees with reversing a slice on every range of every list up to 8 nodes', () => {
  for (let size = 1; size <= 8; size++) {
    for (let m = 1; m <= size; m++) {
      for (let n = m; n <= size; n++) {
        const values = Array.from({ length: size }, (_, i) => i);
        const want = [...values.slice(0, m - 1), ...values.slice(m - 1, n).reverse(), ...values.slice(n)];
        assert.deepEqual(relinkRun(values, m, n).order, want, `${size} ${m} ${n}`);
      }
    }
  }
});
