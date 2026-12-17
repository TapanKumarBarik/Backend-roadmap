import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { N, T, Y, correct, derivatives, gradientStep, loss, mle, newtonStep, oddsRatioColder, prob, sigmoid } from './logitFit.js';

const cases = JSON.parse(readFileSync(new URL('./logitFit.cases.json', import.meta.url), 'utf8'));
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} is not within ${tol} of ${b}`);

test('the data: 23 flights, 7 with a ring in distress, 53 to 81 F', () => {
  assert.equal(N, 23);
  assert.equal(Y.reduce((a, v) => a + v, 0), 7);
  assert.equal(Math.min(...T), 53);
  assert.equal(Math.max(...T), 81);
});

test('the maximum-likelihood fit, standard errors and loss agree with statsmodels', () => {
  const fit = mle();
  near(fit.b, cases.mle.b, 1e-9, 'intercept (log-odds at 70 F)');
  near(fit.w, cases.mle.w, 1e-9, 'slope per 10 F');
  near(fit.seB, cases.mle.seB, 1e-6, 'standard error of the intercept');
  near(fit.seW, cases.mle.seW, 1e-6, 'standard error of the slope');
  near(fit.loss, cases.mle.loss, 1e-9, 'mean log-loss');
  near(fit.b - fit.w * 7, 15.0429, 1e-4, 'intercept in degrees Fahrenheit');
  near(fit.w / 10, -0.23216, 1e-5, 'slope per degree');
});

test('the odds ratio for 10 F colder and its Wald interval: 10.19, 1.22 to 85.03', () => {
  const fit = mle();
  const r = oddsRatioColder(fit.w, fit.seW);
  near(r.value, cases.or, 1e-9, 'odds ratio');
  near(r.low, cases.orLow, 1e-6, 'lower end');
  near(r.high, cases.orHigh, 1e-4, 'upper end');
});

test('loss and gradient agree with an independent computation at six settings, including extreme ones', () => {
  for (const c of cases.points) {
    near(loss(c.b, c.w), c.loss, 1e-9, `loss at (${c.b}, ${c.w})`);
    const { g } = derivatives(c.b, c.w);
    near(g[0], c.grad[0], 1e-9, `gradient b at (${c.b}, ${c.w})`);
    near(g[1], c.grad[1], 1e-9, `gradient w at (${c.b}, ${c.w})`);
  }
  assert.ok(Number.isFinite(loss(500, -900)), 'no overflow far from the fit');
});

test('predicted probabilities: 31 F is far outside the data and nearly 1', () => {
  const fit = mle();
  for (const [t, p] of Object.entries(cases.prob)) near(prob(fit.b, fit.w, Number(t)), p, 1e-9, `probability at ${t} F`);
  assert.ok(prob(fit.b, fit.w, 31) > 0.999);
  near(sigmoid(0), 0.5, 1e-15, 'sigmoid(0)');
});

test('Newton from zero: first step as in the lesson, converged in a handful of steps; gradient descent with the safe step is slower', () => {
  const first = newtonStep(0, 0);
  near(first.b, cases.newton1[0], 1e-9, 'Newton step 1, b');
  near(first.w, cases.newton1[1], 1e-9, 'Newton step 1, w');
  near(first.b, -0.8476, 5e-5, 'the lesson table: b after one step');
  near(first.w, -1.4952, 5e-5, 'the lesson table: w after one step');
  const fit = mle();
  let at = { b: 0, w: 0 };
  let steps = 0;
  while (loss(at.b, at.w) - fit.loss >= 1e-6 && steps < 100) { at = newtonStep(at.b, at.w); steps++; }
  assert.equal(steps, 4, 'Newton: 4 steps to get within 1e-6 of the best loss');
  at = { b: 0, w: 0 };
  steps = 0;
  while (loss(at.b, at.w) - fit.loss >= 1e-6 && steps < 1000) { at = gradientStep(at.b, at.w, fit.safeStep); steps++; }
  assert.equal(steps, 18, 'gradient descent with step 1/lambda_max: 18 steps');
});

test('flights called correctly at 0.5: 20 of 23 at the best fit, 16 of 23 for the constant model', () => {
  const fit = mle();
  assert.equal(correct(fit.b, fit.w), cases.correct_at_mle);
  assert.equal(correct(fit.b, fit.w), 20);
  assert.equal(correct(-5, 0), 16);
});
