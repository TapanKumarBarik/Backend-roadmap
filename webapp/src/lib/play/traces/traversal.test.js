import test from 'node:test';
import assert from 'node:assert/strict';
import { traversalRun } from './traversal.js';

const tree = [1, 2, 3, 4, 5, null, 6];
const names = (values, run) => run.order.map((i) => values[i]);

test('the three orders of the lecture tree', () => {
  assert.deepEqual(names(tree, traversalRun(tree, 'preorder')), [1, 2, 4, 5, 3, 6]);
  assert.deepEqual(names(tree, traversalRun(tree, 'inorder')), [4, 2, 5, 1, 3, 6]);
  assert.deepEqual(names(tree, traversalRun(tree, 'postorder')), [4, 5, 2, 6, 3, 1]);
});

test('a missing child is skipped, and a node with only a right child works in all three orders', () => {
  const t = [1, null, 2, null, 3];
  assert.deepEqual(names(t, traversalRun(t, 'preorder')), [1, 2, 3]);
  assert.deepEqual(names(t, traversalRun(t, 'inorder')), [1, 2, 3]);
  assert.deepEqual(names(t, traversalRun(t, 'postorder')), [3, 2, 1]);
});

test('every node is visited exactly once, and the stack is empty at the end', () => {
  for (const order of ['preorder', 'inorder', 'postorder']) {
    const run = traversalRun(tree, order);
    assert.equal(run.order.length, 6);
    assert.equal(new Set(run.order).size, 6);
    assert.deepEqual(run.steps.at(-1).stack, []);
  }
});

test('a left chain makes the stack as tall as the chain in inorder', () => {
  const chain = [4, 3, null, 2, null, 1];
  assert.equal(traversalRun(chain, 'inorder').peak, 4);
});

test('an empty tree has nothing to visit', () => {
  assert.deepEqual(traversalRun([], 'preorder').order, []);
});
