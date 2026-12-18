import test from 'node:test';
import assert from 'node:assert/strict';
import { orderRun } from './tally.js';

test('the order run gives the lecture example, 9 9 3 3 5 5 1 7, and the one-pass looks', () => {
  const run = orderRun([5, 3, 9, 3, 7, 5, 1, 9], [9, 3, 5]);
  assert.deepEqual(run.out, [9, 9, 3, 3, 5, 5, 1, 7]);
  assert.equal(run.slow, 24);
  const kinds = run.steps.map((s) => s.kind).join(' ');
  assert.equal(kinds, 'start walk walk walk rest rest done');
  assert.deepEqual(run.steps[1].table.map((e) => e.value), [5, 3, 7, 1], 'the 9s are deleted after the first walk');
  assert.equal(run.steps[4].x, 1, 'the rest starts with the smallest number left');
});

test('the order run agrees with one sort on random lists', () => {
  let seed = 5;
  const next = () => (seed = (seed * 75 + 74) % 65537);
  for (let round = 0; round < 300; round++) {
    const a = Array.from({ length: next() % 14 }, () => (next() % 9) - 3);
    const b = [];
    for (let v = -4; v < 7; v++) if (next() % 3 === 0) b.push(v);
    if (next() % 2 === 0) b.reverse();
    const rank = new Map(b.map((v, i) => [v, i]));
    const slow = a.slice().sort((p, q) => (rank.has(p) ? rank.get(p) : b.length) - (rank.has(q) ? rank.get(q) : b.length) || p - q);
    assert.deepEqual(orderRun(a, b).out, slow, `${a} | ${b}`);
  }
});

test('a number of b that a does not have writes nothing, and an empty b writes the sorted list', () => {
  const run = orderRun([4, 2, 2, 8], [2, 3]);
  assert.equal(run.steps[2].c, 0);
  assert.deepEqual(run.out, [2, 2, 4, 8]);
  assert.deepEqual(orderRun([6, 1, 6], []).out, [1, 6, 6]);
});
