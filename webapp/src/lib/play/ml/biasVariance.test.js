import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { N, evaluate, fitSample, polyAt, polyFit, rmse, sampleOf } from './biasVariance.js';

// What NumPy 2.5 (np.polynomial.polynomial.polyfit on the scaled body-mass index) gave for the same samples (a program wrote them; see biasVariance.cases.json).
const cases = JSON.parse(readFileSync(new URL('./biasVariance.cases.json', import.meta.url), 'utf8'));

test('the coefficients and both errors equal NumPy on every fixture', () => {
  assert.ok(cases.length >= 30);
  for (const c of cases) {
    const { idx, coef } = fitSample(c.degree, c.n, c.seed);
    assert.equal(idx.length, c.n);
    coef.forEach((v, i) => assert.ok(Math.abs(v - c.coef[i]) <= 1e-6 * Math.max(1, Math.abs(c.coef[i])), `${c.n} ${c.degree} ${c.seed} coef ${i}: ${v} against ${c.coef[i]}`));
    const chosen = new Set(idx);
    const rest = Array.from({ length: N }, (_, i) => i).filter((i) => !chosen.has(i));
    assert.ok(Math.abs(rmse(coef, idx) - c.train) < 1e-6 * Math.max(1, c.train), `train ${c.n} ${c.degree} ${c.seed}`);
    assert.ok(Math.abs(rmse(coef, rest) - c.test) < 1e-6 * Math.max(1, c.test), `test ${c.n} ${c.degree} ${c.seed}`);
  }
});

test('a polynomial of degree d through d + 1 points is exact; a line through a line is the line', () => {
  const xs = [20, 25, 30, 35];
  const ys = [100, 150, 120, 300];
  const coef = polyFit(xs, ys, 3);
  xs.forEach((x, i) => assert.ok(Math.abs(polyAt(coef, x) - ys[i]) < 1e-6));
  const line = polyFit([20, 30, 40], [50, 100, 150], 1);
  assert.ok(Math.abs(polyAt(line, 35) - 125) < 1e-9);
});

test('a sample is repeatable, has no repeated patient, and another seed gives another one', () => {
  assert.deepEqual(sampleOf(30, 3), sampleOf(30, 3));
  assert.equal(new Set(sampleOf(30, 3)).size, 30);
  assert.notDeepEqual(sampleOf(30, 3), sampleOf(30, 4));
});

test('the training error never rises with the degree on one sample, and the fits spread more as the degree grows', () => {
  let last = Infinity;
  for (let d = 0; d <= 6; d++) {
    const r = evaluate(d, 30, 2, 8);
    assert.ok(r.train <= last + 1e-9, `degree ${d}`);
    last = r.train;
  }
  assert.ok(evaluate(6, 30, 2, 12).spread > 3 * evaluate(1, 30, 2, 12).spread);
  assert.ok(evaluate(5, 30, 2, 12).spread > 2 * evaluate(5, 150, 2, 12).spread);
});

test('twenty fits are made, and the average test error is larger than the spread of the fits alone', () => {
  const r = evaluate(2, 40, 5, 20);
  assert.ok(r.averageTest > r.spread);
  assert.equal(r.fits.length, 20);
});
