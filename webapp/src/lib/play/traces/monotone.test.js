import test from 'node:test';
import assert from 'node:assert/strict';
import { monotoneRun } from './monotone.js';

const slow = (a) => a.map((v, i) => { const later = a.slice(i + 1).find((w) => w > v); return later === undefined ? -1 : later; });

test('the example of the lecture: 4 5 2 10 gives 5 10 10 -1', () => {
  const run = monotoneRun([4, 5, 2, 10]);
  assert.deepEqual(run.answers, [5, 10, 10, -1]);
});

test('a descending list pops nothing: every value waits to the end and none has an answer', () => {
  const run = monotoneRun([9, 7, 5, 3, 1]);
  assert.deepEqual(run.answers, [-1, -1, -1, -1, -1]);
  assert.equal(run.pops, 0);
  assert.equal(run.pushes, 5);
  assert.deepEqual(run.steps.at(-1).left, [0, 1, 2, 3, 4]);
});

test('the values in the stack never go up from the bottom to the top, at every step', () => {
  const values = [2, 7, 4, 3, 5, 1, 6, 6, 8];
  for (const step of monotoneRun(values).steps) {
    const inStack = step.stack.map((p) => values[p]);
    for (let k = 1; k < inStack.length; k++) assert.ok(inStack[k - 1] >= inStack[k], `${inStack}`);
  }
});

test('every value is pushed once and popped at most once, so the steps are at most 2n + 2', () => {
  const run = monotoneRun([2, 7, 4, 3, 5, 1, 6]);
  assert.equal(run.pushes, 7);
  assert.ok(run.pops <= 7);
  assert.equal(run.steps.length, 2 + run.pushes + run.pops);
});

test('the run agrees with looking to the right for each value, on every list of up to 6 values from 0 to 3', () => {
  const walk = (prefix, left) => {
    assert.deepEqual(monotoneRun(prefix).answers, slow(prefix), prefix.join());
    if (left) for (let v = 0; v < 4; v++) walk([...prefix, v], left - 1);
  };
  walk([], 6);
});
