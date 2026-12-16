import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crossValidate, experiment, featureScores, makeData, nearestCentroid, topK } from './leak.js';

test('the data are balanced random labels and standard-normal features, and the same seed gives the same data', () => {
  const a = makeData(60, 30, 1);
  const b = makeData(60, 30, 1);
  assert.deepEqual(Array.from(a.x), Array.from(b.x));
  assert.equal(a.y.filter((v) => v === 1).length, 30);
  const m = a.x.reduce((s, v) => s + v, 0) / a.x.length;
  const v = a.x.reduce((s, q) => s + (q - m) ** 2, 0) / a.x.length;
  assert.ok(Math.abs(m) < 0.1 && Math.abs(v - 1) < 0.15, `${m} ${v}`);
});

test('a feature built from the label scores far above noise, and topK returns it first', () => {
  const d = makeData(80, 20, 2);
  for (let r = 0; r < d.n; r++) d.x[r * d.p + 7] = d.y[r] * 3 + d.x[r * d.p + 7] * 0.3;
  const rows = Array.from({ length: d.n }, (_, i) => i);
  assert.equal(topK(featureScores(d, rows), 3)[0], 7);
  assert.ok(nearestCentroid(d, [7], rows.slice(0, 60), rows.slice(60)) > 0.9);
});

test('with the features chosen inside each fold the accuracy on random labels is about 0.5', () => {
  const e = experiment(60, 1000, 10, 40, 3);
  assert.ok(Math.abs(e.honest - 0.5) < 0.03, String(e.honest));
});

test('with the features chosen before the folds the accuracy on random labels is far above 0.5', () => {
  const e = experiment(60, 1000, 10, 20, 4);
  assert.ok(e.leaky > 0.75, String(e.leaky));
});

test('the leak grows with the number of features to choose from and shrinks with the number of samples', () => {
  const few = experiment(60, 50, 10, 20, 5).leaky;
  const many = experiment(60, 2000, 10, 20, 5).leaky;
  const big = experiment(300, 2000, 10, 8, 5).leaky;
  assert.ok(many > few + 0.1, `${few} ${many}`);
  assert.ok(big < many - 0.1, `${big} ${many}`);
});

test('crossValidate is repeatable', () => {
  const d = makeData(60, 100, 9);
  assert.equal(crossValidate(d, 5, true, 1), crossValidate(d, 5, true, 1));
});
