import { test } from 'node:test';
import assert from 'node:assert/strict';
import { N, accuracy, benignShare, bestThreshold, histogram, mistakes, split } from './threshold.js';

// The numbers of the lesson's program (scikit-learn 1.10, train_test_split(test_size=0.25, stratify=y, random_state=0)).
const lesson = split(0);

test('the data are the 569 breast-cancer samples, cut into 426 and 143 as in the lesson', () => {
  assert.equal(N, 569);
  assert.equal(lesson.train.radius.length, 426);
  assert.equal(lesson.test.radius.length, 143);
  assert.equal(lesson.train.label.filter((v) => v === 0).length + lesson.test.label.filter((v) => v === 0).length, 212);
  assert.ok(Math.abs(benignShare(lesson.test.label) - 0.629) < 0.0005);
});

test('the threshold learned on the training samples is 15.05 with 46 mistakes, and scores 0.892 on them and 0.881 on the unseen samples', () => {
  const t = bestThreshold(lesson.train.radius, lesson.train.label);
  assert.ok(Math.abs(t - 15.05) < 0.0005, String(t));
  assert.equal(mistakes(t, lesson.train.radius, lesson.train.label), 46);
  assert.ok(Math.abs(accuracy(t, lesson.train.radius, lesson.train.label) - 0.892) < 0.0005);
  assert.ok(Math.abs(accuracy(t, lesson.test.radius, lesson.test.label) - 0.881) < 0.0005);
});

test('chosen on the unseen samples the best threshold is 14.98 and scores 0.888 on them; the hand-written rule radius > 15 also scores 0.888', () => {
  const t = bestThreshold(lesson.test.radius, lesson.test.label);
  assert.ok(Math.abs(t - 14.98) < 0.0005, String(t));
  assert.ok(Math.abs(accuracy(t, lesson.test.radius, lesson.test.label) - 0.888) < 0.0005);
  assert.ok(Math.abs(accuracy(15, lesson.test.radius, lesson.test.label) - 0.888) < 0.0005);
});

test('the best threshold is never beaten by any other threshold on the samples it was chosen on', () => {
  for (const seed of [0, 1, 2, 3]) {
    const { train } = split(seed);
    const t = bestThreshold(train.radius, train.label);
    const best = accuracy(t, train.radius, train.label);
    for (let u = 6; u <= 29; u += 0.05) assert.ok(accuracy(u, train.radius, train.label) <= best + 1e-12, `seed ${seed} t ${u}`);
  }
});

test('a new seed gives a new split of the same size and stratified shares, and the same seed gives the same split', () => {
  const a = split(5);
  const b = split(5);
  const c = split(6);
  assert.deepEqual(a.test.radius, b.test.radius);
  assert.notDeepEqual(a.test.radius, c.test.radius);
  assert.equal(a.test.radius.length, 143);
  assert.equal(a.test.label.filter((v) => v === 0).length, 53);
});

test('a threshold below every radius calls everything malignant, one above every radius calls everything benign', () => {
  assert.ok(Math.abs(accuracy(0, lesson.test.radius, lesson.test.label) - (1 - 0.629)) < 0.001);
  assert.ok(Math.abs(accuracy(99, lesson.test.radius, lesson.test.label) - 0.629) < 0.001);
});

test('the histogram counts every sample once', () => {
  const bins = histogram(lesson.train.radius, lesson.train.label);
  assert.equal(bins.length, 23);
  assert.equal(bins.reduce((a, [m, b]) => a + m + b, 0), 426);
});
