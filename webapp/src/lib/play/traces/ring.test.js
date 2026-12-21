import test from 'node:test';
import assert from 'node:assert/strict';
import { ringRun } from './ring.js';

test('the lecture example: four cells, four join, two are served, two more join and wrap round', () => {
  const run = ringRun(4, [10, 20, 30, 40, 'out', 'out', 50, 60]);
  assert.deepEqual(run.items, [50, 60, 30, 40]);
  assert.equal(run.head, 2);
  assert.equal(run.count, 4);
  assert.deepEqual(run.served, [10, 20]);
});

test('the 50 and the 60 are written in cells 0 and 1, and the first of them is the step that wraps', () => {
  const run = ringRun(4, [10, 20, 30, 40, 'out', 'out', 50, 60]);
  const writes = run.steps.filter((s) => s.kind === 'enqueue');
  assert.deepEqual(writes.map((s) => s.at), [0, 1, 2, 3, 0, 1]);
  assert.deepEqual(writes.map((s) => s.wrapped), [false, false, false, false, true, true]);
});

test('a person who comes to a full queue is not added, and nobody is served from an empty one', () => {
  const run = ringRun(2, [1, 2, 3, 'out', 'out', 'out']);
  assert.deepEqual(run.steps.map((s) => s.kind), ['start', 'enqueue', 'enqueue', 'full', 'dequeue', 'dequeue', 'empty', 'done']);
  assert.deepEqual(run.served, [1, 2]);
  assert.equal(run.count, 0);
});

test('people are served in the order they joined, however often the ring wraps', () => {
  const ops = [];
  for (let i = 1; i <= 30; i++) { ops.push(i); if (i > 2) ops.push('out'); }
  const run = ringRun(3, ops);
  assert.deepEqual(run.served, Array.from({ length: 28 }, (_, i) => i + 1));
});

test('the live cells are exactly the ones from the head, count of them', () => {
  const run = ringRun(4, [10, 20, 30, 40, 'out', 'out', 50]);
  const last = run.steps.at(-1);
  assert.deepEqual(last.live, [true, false, true, true]);
});
