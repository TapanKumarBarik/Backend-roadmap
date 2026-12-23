import test from 'node:test';
import assert from 'node:assert/strict';
import { FLOAT16_MAX, LESSON_X, describe, hasNaN, hugeStream, layerNorm, length, meanShare, rmsNorm, transform } from './genaiNorm.js';

// The expected values are what the programs of lesson 13 printed (Sections 3 and 3b and its "change one thing" box), pasted from their runs.

const r4 = (v) => v.map((t) => Math.round(t * 1e4) / 1e4);

test('Section 3: x = (2, -1, 3, -2) has mean 0.5, variance 4.25, mean square 4.5; LayerNorm gives (0.7276, -0.7276, 1.2127, -1.2127), RMSNorm (0.9428, -0.4714, 1.4142, -0.9428)', () => {
  const ln = layerNorm(LESSON_X);
  const rn = rmsNorm(LESSON_X);
  assert.equal(ln.mean, 0.5);
  assert.equal(ln.variance, 4.25);
  assert.equal(rn.meanSquare, 4.5);
  assert.deepEqual(r4(ln.out), [0.7276, -0.7276, 1.2127, -1.2127]);
  assert.deepEqual(r4(rn.out), [0.9428, -0.4714, 1.4142, -0.9428]);
});

test('after LayerNorm the mean is 0 and the variance 0.999998; after RMSNorm the mean is 0.235702 and the mean square 0.999998 (the 1e-5 in the denominator)', () => {
  const a = describe(layerNorm(LESSON_X).out);
  const b = describe(rmsNorm(LESSON_X).out);
  assert.ok(Math.abs(a.mean) < 1e-12);
  assert.equal(a.meanSquare.toFixed(6), '0.999998');
  assert.equal(b.mean.toFixed(6), '0.235702');
  assert.equal(b.meanSquare.toFixed(6), '0.999998');
});

test('Section 3: multiplying x by 10 changes neither norm; adding 100 changes only RMSNorm, to (1.0147, 0.9849, 1.0247, 0.9749)', () => {
  const ln10 = layerNorm(transform(LESSON_X, 10)).out;
  const rn10 = rmsNorm(transform(LESSON_X, 10)).out;
  assert.deepEqual(r4(ln10), [0.7276, -0.7276, 1.2127, -1.2127]);
  assert.deepEqual(r4(rn10), [0.9428, -0.4714, 1.4142, -0.9428]);
  assert.deepEqual(r4(layerNorm(transform(LESSON_X, 1, 100)).out), [0.7276, -0.7276, 1.2127, -1.2127]);
  assert.deepEqual(r4(rmsNorm(transform(LESSON_X, 1, 100)).out), [1.0147, 0.9849, 1.0247, 0.9749]);
});

test('"change one thing": with x + 100000 every RMSNorm entry is within 0.00003 of 1 and LayerNorm still keeps the pattern', () => {
  const rn = rmsNorm(transform(LESSON_X, 1, 100000)).out;
  assert.ok(rn.every((v) => Math.abs(v - 1) < 0.00003));
  assert.deepEqual(r4(layerNorm(transform(LESSON_X, 1, 100000)).out), [0.7276, -0.7276, 1.2127, -1.2127]);
});

test('Section 3b: gamma = 2 and beta = 1 on LayerNorm(x) give (2.4552, -0.4552, 3.4254, -1.4254)', () => {
  assert.deepEqual(r4(layerNorm(LESSON_X, { gamma: 2, beta: 1 }).out), [2.4552, -0.4552, 3.4254, -1.4254]);
});

test('Section 3b: the constant input (5, 5, 5, 5) gives LayerNorm (0, 0, 0, 0) and RMSNorm (1, 1, 1, 1)', () => {
  assert.deepEqual(layerNorm([5, 5, 5, 5]).out, [0, 0, 0, 0]);
  assert.deepEqual(r4(rmsNorm([5, 5, 5, 5]).out), [1, 1, 1, 1]);
});

test('Section 3b: the length of the normalized vector at input scales 100, 1, 0.01, 0.003, 0.001, 0.0001 (ideal 2.0)', () => {
  const rows = [[100, 2.0, 2.0], [1, 2.0, 2.0], [0.01, 1.9769, 1.9781], [0.003, 1.7807, 1.7911], [0.001, 1.0922, 1.1142], [0.0001, 0.1301, 0.1339]];
  for (const [scale, ln, rn] of rows) {
    assert.equal(length(layerNorm(transform(LESSON_X, scale)).out).toFixed(4), ln.toFixed(4), `LayerNorm at ${scale}`);
    assert.equal(length(rmsNorm(transform(LESSON_X, scale)).out).toFixed(4), rn.toFixed(4), `RMSNorm at ${scale}`);
  }
});

test('with epsilon 0 a constant input is 0 / 0 for LayerNorm (NaN) and fine for RMSNorm; with 1e-12 (BERT) the lesson tiny-scale lengths come back near 2', () => {
  assert.equal(hasNaN(layerNorm([5, 5, 5, 5], { eps: 0 }).out), true);
  assert.equal(hasNaN(rmsNorm([5, 5, 5, 5], { eps: 0 }).out), false);
  assert.equal(length(layerNorm(transform(LESSON_X, 0.0001), { eps: 1e-12 }).out).toFixed(3), '2.000');
});

test('mean square = variance + mean squared, so the mean is 5.6% of the mean square of x and 99.96% of that of x + 100', () => {
  assert.equal((meanShare(LESSON_X) * 100).toFixed(1), '5.6');
  assert.equal((meanShare(transform(LESSON_X, 1, 100)) * 100).toFixed(2), '99.96');
  const ln = layerNorm(LESSON_X);
  assert.ok(Math.abs(rmsNorm(LESSON_X).meanSquare - (ln.variance + ln.mean ** 2)) < 1e-12);
  assert.equal(meanShare([0, 0, 0, 0]), 0);
});

test('the float16 checkpoint: an entry of 300 squares to 90,000, above the largest float16 of 65,504, so even one square is inf', () => {
  const h = hugeStream(LESSON_X, 2, 300);
  assert.equal(FLOAT16_MAX, 65504);
  assert.equal(h.square, 90000);
  assert.equal(h.overflowsFloat16, true);
  assert.equal(hugeStream(LESSON_X, 2, 255).overflowsFloat16, false);
  assert.equal(hugeStream(LESSON_X, 2, 256).overflowsFloat16, true, '256 squared is 65,536');
  assert.deepEqual(h.stream, [2, -1, 300, -2]);
});

test('with one huge entry both norms push the other entries toward 0 and the huge one toward 2 (the square root of 4) for RMSNorm', () => {
  const stream = hugeStream(LESSON_X, 2, 300).stream;
  const rn = rmsNorm(stream).out;
  assert.ok(Math.abs(rn[2] - 2) < 0.001);
  assert.ok(rn.filter((_, i) => i !== 2).every((v) => Math.abs(v) < 0.02));
  const ln = layerNorm(stream).out;
  assert.ok(ln[2] > 1.7);
});
