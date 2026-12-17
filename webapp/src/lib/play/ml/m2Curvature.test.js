import test from 'node:test';
import assert from 'node:assert/strict';
import { bestStep, classify, eigen, f, hessian, path, stepLimit, stepsToShrink } from './m2Curvature.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} is not within ${tol} of ${b}`);

test('the rotated Hessian keeps its eigenvalues and is symmetric', () => {
  for (const angle of [0, 17, 45, 90]) {
    const h = hessian(100, 1, angle);
    near(h[0][1], h[1][0], 1e-12, 'symmetric');
    const [lo, hi] = eigen(h);
    near(lo, 1, 1e-9, 'smallest eigenvalue');
    near(hi, 100, 1e-9, 'largest eigenvalue');
  }
  const diag = hessian(100, 1, 0);
  assert.deepEqual(diag, [[100, 0], [0, 1]]);
});

test('Rosenbrock at its minimum: [[802, -400], [-400, 200]] has eigenvalues 0.3994 and 1001.6006 (the lesson program)', () => {
  const [lo, hi] = eigen([[802, -400], [-400, 200]]);
  near(lo, 0.399361, 1e-5, 'smallest');
  near(hi, 1001.600639, 1e-5, 'largest');
  near(hi / lo, 2508.01, 0.01, 'condition number');
  assert.equal(classify(lo, hi), 'minimum');
});

test('the four kinds of stationary point', () => {
  assert.equal(classify(1, 3), 'minimum');
  assert.equal(classify(-3, -1), 'maximum');
  assert.equal(classify(-38, 200), 'saddle');
  assert.equal(classify(0, 2), 'flat');
});

test('Drill 2 of the lesson: H = diag(100, 1): step limit 0.02, best step 2/101, 691 steps for a 1e-6 shrink', () => {
  const [lo, hi] = [1, 100];
  near(stepLimit(hi), 0.02, 1e-15, 'limit');
  near(bestStep(lo, hi), 2 / 101, 1e-15, 'best step');
  assert.equal(stepsToShrink(hessian(100, 1, 0), 2 / 101, 1e-6, 100000, [1, 1]), 691);
  assert.equal(stepLimit(-1), null);
});

test('above the limit gradient descent diverges, at the limit it flips sign for ever, below it converges', () => {
  const h = hessian(100, 1, 0);
  assert.equal(stepsToShrink(h, 0.021, 1e-3, 100000), Infinity);
  assert.equal(stepsToShrink(h, 0.02, 1e-3, 5000), Infinity);
  assert.ok(Number.isFinite(stepsToShrink(h, 0.019, 1e-3, 100000)));
  const p = path(h, 0.02, 10);
  near(Math.abs(p[10][0]), 0.9, 1e-12, 'x1 only changes sign at the limit');
});

test('on a saddle the value goes to minus infinity along the negative direction', () => {
  const h = hessian(1, -1, 0);
  const p = path(h, 0.1, 50, [0.1, 0.1]);
  assert.ok(f(h, p[50]) < -1, 'f falls below zero without bound');
  assert.ok(Math.abs(p[50][1]) > 10 * Math.abs(p[0][1]), 'the y coordinate grows');
  assert.ok(Math.abs(p[50][0]) < Math.abs(p[0][0]), 'the x coordinate shrinks');
});
