import test from 'node:test';
import assert from 'node:assert/strict';
import { CUSTOMERS, bestCut, candidateCuts, classCounts, cut, evaluateCut, gini, grow, irisDataset, leaves, newTree, predict, treeScore, undo } from './treeBuilder.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} is not within ${tol} of ${b}`);
const customers = () => CUSTOMERS.rows;

test('Gini of a group: 0 when everyone is alike, 0.5 for an even mix of two classes, 2/3 for an even mix of three', () => {
  assert.equal(gini([5, 0]), 0);
  assert.equal(gini([0, 0]), 0);
  near(gini([5, 5]), 0.5, 1e-12, 'even mix');
  near(gini([50, 50, 50]), 2 / 3, 1e-12, 'three classes');
  near(gini([4, 1]), 0.32, 1e-12, 'four to one');
});

test('the numbers worked by hand in the lesson: ten customers, rule A (7.5 days) and rule B (13 days)', () => {
  const parent = evaluateCut(customers(), 0, 7.5, 2);
  near(parent.giniParent, 0.5, 1e-12, 'parent');
  assert.deepEqual(parent.leftCounts, [4, 1]);
  assert.deepEqual(parent.rightCounts, [1, 4]);
  near(parent.giniLeft, 0.32, 1e-12, 'A left');
  near(parent.weighted, 0.32, 1e-12, 'A weighted');
  near(parent.drop, 0.18, 1e-12, 'A drop');
  const b = evaluateCut(customers(), 0, 13, 2);
  assert.deepEqual(b.leftCounts, [5, 2]);
  assert.deepEqual(b.rightCounts, [0, 3]);
  near(b.giniLeft, 20 / 49, 1e-12, 'B left');
  near(b.giniRight, 0, 1e-12, 'B right');
  near(b.weighted, 0.2857142857, 1e-9, 'B weighted');
  near(b.drop, 0.2142857143, 1e-9, 'B drop');
});

test('the best cut of the ten customers is 13 days; the nine candidate cuts are the midpoints', () => {
  assert.deepEqual(candidateCuts(customers(), 0), [1.5, 2.5, 4, 5.5, 7.5, 10.5, 13, 17, 22.5]);
  const best = bestCut(customers(), 1, 2);
  assert.equal(best.feature, 0);
  assert.equal(best.threshold, 13);
});

test('a cut never has a negative drop, on any cut of any dataset (the weighted average of children cannot be more mixed than the parent)', () => {
  for (const data of [{ rows: customers(), n: 1, c: 2 }, { rows: irisDataset().rows, n: 2, c: 3 }]) {
    for (let f = 0; f < data.n; f++) {
      for (const t of candidateCuts(data.rows, f)) assert.ok(evaluateCut(data.rows, f, t, data.c).drop >= -1e-12, `feature ${f}, cut ${t}`);
    }
  }
});

test('counts are conserved by a cut', () => {
  const iris = irisDataset();
  const e = evaluateCut(iris.rows, 0, 4.75, 3);
  assert.equal(e.left.length + e.right.length, 150);
  for (let k = 0; k < 3; k++) assert.equal(e.leftCounts[k] + e.rightCounts[k], 50);
});

test('iris: the root cut isolates the 50 setosa (petal length 2.45, which ties with petal width 0.8), Gini 2/3 falls to 1/3', () => {
  const iris = irisDataset();
  assert.equal(iris.rows.length, 150);
  assert.deepEqual(classCounts(iris.rows, 3), [50, 50, 50]);
  const best = bestCut(iris.rows, 2, 3);
  assert.equal(best.feature, 0, 'the first feature wins a tie');
  near(best.threshold, 2.45, 1e-9, 'threshold');
  near(best.weighted, 1 / 3, 1e-12, 'weighted');
  near(best.drop, 1 / 3, 1e-12, 'drop');
  const width = evaluateCut(iris.rows, 1, 0.8, 3);
  near(width.weighted, 1 / 3, 1e-12, 'petal width 0.8 gives the same weighted Gini');
});

test('growing a tree by hand on the customers: the depth-1 tree has two leaves and two mistakes, the full tree none', () => {
  const tree = newTree(customers(), 2);
  cut(tree, 0, 0, 13);
  assert.deepEqual(leaves(tree), [1, 2]);
  let score = treeScore(tree);
  assert.equal(score.leaves, 2);
  assert.equal(score.wrong, 2);
  near(score.weighted, 0.2857142857, 1e-9, 'weighted Gini of the leaves');
  assert.equal(predict(tree, [10]), 0, '10 days: stays');
  assert.equal(predict(tree, [20]), 1, '20 days: cancels');
  const full = grow(customers(), 1, 2, 10);
  score = treeScore(full);
  assert.equal(score.wrong, 0);
  assert.equal(score.leaves, 6, 'the same six leaves scikit-learn grows');
  assert.equal(treeScore(grow(customers(), 1, 2, 1)).wrong, 2);
});

test('iris, depth 2: six flowers wrong out of 150 (training accuracy 0.96), as scikit-learn reports', () => {
  const iris = irisDataset();
  const tree = grow(iris.rows, 2, 3, 2);
  assert.equal(treeScore(tree).leaves, 3);
  assert.equal(treeScore(tree).wrong, 6);
});

test('undo removes the most recent cut, and a cut that leaves one side empty is refused', () => {
  const tree = newTree(customers(), 2);
  cut(tree, 0, 0, 13);
  cut(tree, 1, 0, 2.5);
  assert.equal(tree.nodes.length, 5);
  undo(tree);
  assert.equal(tree.nodes.length, 3);
  assert.equal(tree.nodes[1].kids, null);
  undo(tree);
  assert.equal(tree.nodes.length, 1);
  undo(tree);
  assert.equal(tree.nodes.length, 1);
  assert.throws(() => cut(tree, 0, 0, 100), /both sides/);
});

test('a constant feature offers no cut', () => {
  const rows = [1, 2, 3].map((y) => ({ x: [7], y: y % 2 }));
  assert.deepEqual(candidateCuts(rows, 0), []);
  assert.equal(bestCut(rows, 1, 2), null);
});
