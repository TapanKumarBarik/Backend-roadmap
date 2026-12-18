import test from 'node:test';
import assert from 'node:assert/strict';
import { floydRun } from './floyd.js';

test('six nodes with the last pointing at node 2: the pointers meet and the walk finds node 2', () => {
  const run = floydRun(6, 2);
  assert.equal(run.start, 2);
  assert.equal(run.steps[run.steps.length - 1].kind, 'found');
});

test('a list with no cycle ends with the fast pointer off the end', () => {
  const run = floydRun(6, -1);
  assert.equal(run.start, -1);
  assert.equal(run.steps[run.steps.length - 1].kind, 'end');
});

test('the run agrees with the lecture program: every list of up to 24 nodes and every start', () => {
  for (let n = 1; n < 25; n++) {
    assert.equal(floydRun(n, -1).start, -1, `${n} none`);
    for (let pos = 0; pos < n; pos++) assert.equal(floydRun(n, pos).start, pos, `${n} ${pos}`);
  }
});

test('the programs of the lecture meet after 4 rounds on six nodes with the last pointing at node 2', () => {
  assert.equal(floydRun(6, 2).rounds, 4);
  assert.equal(floydRun(6, -1).rounds, 3);
});

test('one node pointing at itself meets at once', () => {
  const run = floydRun(1, 0);
  assert.equal(run.start, 0);
  assert.equal(run.rounds, 1);
});
