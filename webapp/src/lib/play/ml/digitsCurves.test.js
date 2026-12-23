import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIGITS_CURVES as D } from './digitsCurvesData.js';
import { atEpoch, diagnose, finalAccuracyGrid, getRun, linePath, parameterCount, runKey, summarize } from './digitsCurves.js';

test('the data has every pair of learning rate and hidden size, each with epochs + 1 points per series', () => {
  assert.equal(Object.keys(D.runs).length, D.learningRates.length * D.hiddenSizes.length);
  for (const hidden of D.hiddenSizes) {
    for (const lr of D.learningRates) {
      const run = getRun(D, lr, hidden);
      assert.ok(run, `${lr} ${hidden}`);
      for (const series of [run.trainLoss, run.testLoss, run.trainAcc, run.testAcc]) assert.equal(series.length, D.epochs + 1);
      assert.ok(run.trainAcc.every((a) => a >= 0 && a <= 1));
      assert.ok(run.trainLoss.every(Number.isFinite));
    }
  }
  assert.equal(getRun(D, 5, 5), null);
  assert.equal(runKey(0.1, 32), '0.1|32');
});

test('the split of the data sums to the 1,797 images of the scikit-learn digits set', () => {
  assert.equal(D.train + D.test, 1797);
  assert.equal(D.epochs, 40);
});

test('parameterCount: 64-H-10 with biases is 75 H + 10', () => {
  assert.equal(parameterCount(2), 160);
  assert.equal(parameterCount(32), 2410);
  assert.equal(parameterCount(128), 9610);
});

test('atEpoch returns the values after that many epochs and clamps the epoch to the run', () => {
  const run = getRun(D, 0.1, 32);
  assert.deepEqual(atEpoch(run, 0), { epoch: 0, trainLoss: run.trainLoss[0], testLoss: run.testLoss[0], trainAcc: run.trainAcc[0], testAcc: run.testAcc[0] });
  assert.equal(atEpoch(run, 999).epoch, D.epochs);
  assert.equal(atEpoch(run, -3).epoch, 0);
  assert.equal(atEpoch(run, 12.4).epoch, 12);
});

test('summarize finds the best moments of a made-up run', () => {
  const run = { trainLoss: [2, 1, 0.5, 0.25, 0.2, 0.18, 0.17], testLoss: [2, 1.1, 0.6, 0.4, 0.45, 0.5, 0.55], trainAcc: [0.1, 0.5, 0.8, 0.9, 0.95, 0.96, 0.97], testAcc: [0.1, 0.4, 0.7, 0.85, 0.84, 0.83, 0.82] };
  const s = summarize(run);
  assert.equal(s.epochs, 6);
  assert.equal(s.minTestLoss, 0.4);
  assert.equal(s.minTestLossEpoch, 3);
  assert.equal(s.bestTestAcc, 0.85);
  assert.equal(s.bestTestAccEpoch, 3);
  assert.equal(s.finalTestAcc, 0.82);
  assert.ok(Math.abs(s.recentDrop - (1 - 0.17) / 0.17) < 1e-9);
});

test('diagnose names what the 20 runs of the grid do', () => {
  const rows = D.hiddenSizes.map((hidden) => D.learningRates.map((lr) => diagnose(getRun(D, lr, hidden))));
  assert.deepEqual(rows, [
    ['unfinished', 'unfinished', 'unfinished', 'unstable', 'chance'],
    ['unfinished', 'unfinished', 'flat', 'unstable', 'chance'],
    ['unfinished', 'good', 'good', 'good', 'unstable'],
    ['unfinished', 'good', 'good', 'overfit', 'overfit']
  ]);
});

test('diagnose on made-up runs: chance, unstable, overfit and good', () => {
  const flat = (v, n = 41) => Array.from({ length: n }, () => v);
  assert.equal(diagnose({ trainLoss: flat(2.3), testLoss: flat(2.3), trainAcc: flat(0.1), testAcc: flat(0.1) }), 'chance');
  const bounce = { trainLoss: flat(0.3), testLoss: [...flat(0.2, 40), 1.4], trainAcc: flat(0.95), testAcc: flat(0.9) };
  assert.equal(diagnose(bounce), 'unstable');
  assert.equal(diagnose({ trainLoss: flat(0.02), testLoss: flat(0.12), trainAcc: flat(0.999), testAcc: flat(0.96) }), 'overfit');
  assert.equal(diagnose({ trainLoss: flat(0.05), testLoss: flat(0.07), trainAcc: flat(0.99), testAcc: flat(0.98) }), 'good');
});

test('linePath draws the first points up to a given epoch, clamped to the top of the chart', () => {
  assert.equal(linePath([1, 0.5, 0], 2, 100, 50, 1), 'M0.0 0.0 L50.0 25.0 L100.0 50.0');
  assert.equal(linePath([1, 0.5, 0], 1, 100, 50, 1), 'M0.0 0.0 L50.0 25.0');
  assert.equal(linePath([9, 0], 1, 10, 10, 3), 'M0.0 0.0 L10.0 10.0');
});

test('finalAccuracyGrid has one row per hidden size and one cell per learning rate', () => {
  const grid = finalAccuracyGrid(D);
  assert.equal(grid.length, 4);
  assert.ok(grid.every((row) => row.length === 5));
  assert.equal(grid[2][2].acc, getRun(D, 0.1, 32).testAcc[40]);
  assert.equal(grid[2][2].hidden, 32);
});
