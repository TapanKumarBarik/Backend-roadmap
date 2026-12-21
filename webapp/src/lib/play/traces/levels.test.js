import test from 'node:test';
import assert from 'node:assert/strict';
import { levelRun } from './levels.js';

const tree = [1, 2, 3, 4, 5, null, 6];
const names = (values, run) => run.out.map((i) => values[i]);

test('the three ways of writing the levels of the lecture tree', () => {
  assert.deepEqual(names(tree, levelRun(tree, 'levels')), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(names(tree, levelRun(tree, 'zigzag')), [1, 3, 2, 4, 5, 6]);
  assert.deepEqual(names(tree, levelRun(tree, 'right')), [1, 3, 6]);
});

test('the right view takes a node of the left side when the right side is not as deep', () => {
  const t = [1, 2, 3, 4, null, null, null, 5];
  assert.deepEqual(names(t, levelRun(t, 'right')), [1, 3, 4, 5]);
});

test('every node is taken off the queue exactly once, and the queue is empty at the end', () => {
  const run = levelRun(tree, 'levels');
  assert.equal(run.pops, 6);
  assert.equal(run.levels, 3);
  assert.deepEqual(run.steps.at(-1).queue, []);
});

test('at the start of each level the queue holds exactly that level', () => {
  const run = levelRun(tree, 'levels');
  const sizes = run.steps.filter((s) => s.kind === 'level').map((s) => s.size);
  assert.deepEqual(sizes, [1, 2, 3]);
});

test('an empty tree has no levels', () => {
  assert.deepEqual(levelRun([], 'levels').out, []);
});
