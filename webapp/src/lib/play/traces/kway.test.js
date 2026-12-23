import test from 'node:test';
import assert from 'node:assert/strict';
import { kwayRun } from './kway.js';

test('the lecture example merges to 1 1 2 3 4 4 5 6 after 16 heap operations', () => {
  const run = kwayRun([[1, 4, 5], [1, 3, 4], [2, 6]]);
  assert.deepEqual(run.out, [1, 1, 2, 3, 4, 4, 5, 6]);
  assert.equal(run.ops, 16);
  assert.equal(run.biggest, 3);
});

test('ties go to the earlier list, so equal numbers come out in the order of their lists', () => {
  const run = kwayRun([[1, 4, 5], [1, 3, 4], [2, 6]]);
  const takes = run.steps.filter((s) => s.kind === 'take');
  assert.deepEqual(takes.slice(0, 2).map((s) => [s.value, s.list]), [[1, 0], [1, 1]]);
});

test('on 300 random inputs the answer equals sorting everything, and the heap never holds more than one number from each list', () => {
  let seed = 4;
  const rnd = (/** @type {number} */ m) => { seed = (seed * 7919 + 13) % 1000003; return seed % m; };
  for (let t = 0; t < 300; t++) {
    const lists = Array.from({ length: rnd(6) }, () => Array.from({ length: rnd(5) }, () => rnd(15)).sort((p, q) => p - q));
    const run = kwayRun(lists);
    assert.deepEqual(run.out, lists.flat().sort((p, q) => p - q));
    for (const s of run.steps) assert.ok(s.heap.length <= lists.length);
    assert.equal(run.ops, 2 * run.out.length);
  }
});

test('the preset lists give 8, 9 and 9 numbers, so the answer row has the right length', () => {
  assert.equal(kwayRun([[1, 4, 5], [1, 3, 4], [2, 6]]).out.length, 8);
  assert.equal(kwayRun([[1, 2, 3], [4, 5, 6], [7, 8, 9]]).out.length, 9);
  assert.equal(kwayRun([[1, 4, 7], [2, 5, 8], [3, 6, 9]]).out.length, 9);
});
