import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXP_LIMIT, crossEntropy, gradient, naiveNanCount, naiveSoftmax, ovrScores, overflowShift, stableSoftmax } from './m3Softmax.js';

const close = (a, b, tol = 5e-5) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

// The numbers of the lesson's programs (scikit-learn 1.10 and the standard library).
test('exercise 1: logits 2, 3, 1 give 0.2447, 0.6652, 0.0900, gradient p - y and loss 0.4076', () => {
  const p = stableSoftmax([2, 3, 1]);
  [0.2447, 0.6652, 0.09].forEach((v, i) => close(p[i], v));
  [0.2447, -0.3348, 0.09].forEach((v, i) => close(gradient([2, 3, 1], 1)[i], v));
  close(crossEntropy([2, 3, 1], 1), 0.4076);
  close(gradient([2, 3, 1], 1).reduce((a, b) => a + b, 0), 0, 1e-12);
});

test('the iris flower of the lesson: logits -8.555, 5.045, 3.483 give 0, 0.8266, 0.1734 and a loss of 1.7524 for the true class 2', () => {
  const z = [-8.555, 5.045, 3.483];
  const p = stableSoftmax(z);
  close(p[1], 0.8266);
  close(p[2], 0.1734);
  close(crossEntropy(z, 2), 1.7524, 5e-4);
});

// The ten logits of the first test digit of the lesson's workflow (a 1), rounded to four places.
const digit = [-6.8083, 10.3641, -4.2817, 1.5851, 3.8102, -8.7459, -1.2126, 0.4328, 7.3318, -2.4757];

test('digit logits: the stable softmax gives 0.952522 to the 1 and does not change when every logit is shifted', () => {
  close(stableSoftmax(digit)[1], 0.952522, 5e-6);
  for (const c of [100, 700, 1000, -1000]) close(stableSoftmax(digit.map((v) => v + c))[1], 0.952522, 5e-6);
});

test('digit logits: the naive formula first breaks at c = 699.4, with 1 NaN at c = 700, 5 at 710 and 10 at 1000', () => {
  assert.equal(naiveNanCount(digit), 0);
  assert.equal(naiveNanCount(digit.map((v) => v + 100)), 0);
  close(overflowShift(digit), 699.4, 0.05);
  assert.equal(naiveNanCount(digit.map((v) => v + 700)), 1);
  assert.equal(naiveNanCount(digit.map((v) => v + 710)), 5);
  assert.equal(naiveNanCount(digit.map((v) => v + 1000)), 10);
  assert.ok(naiveSoftmax(digit.map((v) => v + 1000)).every(Number.isNaN));
  close(EXP_LIMIT, 709.782712893384, 1e-9);
});

test('digit logits read as one-vs-rest scores add up to 4.736, not 1', () => {
  close(ovrScores(digit).reduce((a, b) => a + b, 0), 4.7358, 5e-5);
  close(ovrScores(digit)[1], 0.999968, 5e-6);
});

test('the cross-entropy stays finite where the probability underflows', () => {
  close(crossEntropy([0, -800, -900], 2), 900, 1e-9);
  assert.ok(Number.isFinite(crossEntropy([1000, 0, -1000], 2)));
});
