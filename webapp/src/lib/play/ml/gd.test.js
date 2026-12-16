import test from 'node:test';
import assert from 'node:assert/strict';
import { DATASETS, VIEWS, contour, curvature, gap, gradient, optimum, rate, run, stepsToShrink, viewOf } from './gd.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} is not within ${tol} of ${b}`);
const rel = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), `${msg}: ${a} is not within ${tol * 100}% of ${b}`);
const five = (kind) => viewOf(DATASETS.five, kind);
const engel = (kind) => viewOf(DATASETS.engel, kind);

test('the five points: the same line in three coordinate systems, with the condition numbers the lesson quotes', () => {
  const raw = curvature(five('raw'));
  near(raw.lo, 0.3381, 1e-4, 'raw smallest curvature');
  near(raw.hi, 23.6619, 1e-4, 'raw largest curvature');
  near(raw.kappa, 69.99, 0.01, 'raw kappa');
  near(raw.limit, 0.0845, 1e-4, 'raw 2/largest');
  const centred = curvature(five('centred'));
  near(centred.lo, 2, 1e-12, 'centred smallest');
  near(centred.hi, 4, 1e-12, 'centred largest');
  near(centred.kappa, 2, 1e-12, 'centred kappa');
  near(centred.best, 1 / 3, 1e-12, 'centred best step');
  const standard = curvature(five('standardised'));
  near(standard.kappa, 1, 1e-12, 'standardised kappa');
  near(standard.best, 0.5, 1e-12, 'standardised best step');
});

test('the minimum is the least-squares line of Module 03.00: slope 0.9, intercept 1.3 (4.0 once x is centred)', () => {
  const raw = optimum(five('raw'));
  near(raw.b, 1.3, 1e-12, 'raw intercept');
  near(raw.w, 0.9, 1e-12, 'raw slope');
  const centred = optimum(five('centred'));
  near(centred.b, 4, 1e-12, 'centred intercept is the mean of y');
  near(centred.w, 0.9, 1e-12, 'centred slope');
  const standard = optimum(five('standardised'));
  near(standard.w, 0.9 * Math.SQRT2, 1e-12, 'standardised slope');
  const fit = optimum(engel('raw'));
  near(fit.b, 147.4754, 1e-3, 'Engel intercept');
  near(fit.w, 0.485178, 1e-6, 'Engel slope');
});

test('the gradient is zero at the minimum, and J minus its minimum is the quadratic form', () => {
  for (const data of Object.values(DATASETS)) {
    for (const kind of VIEWS) {
      const v = viewOf(data, kind);
      const at = optimum(v);
      const g = gradient(v, at.b, at.w);
      const scale = Math.max(1, Math.abs(v.my), Math.abs(v.mxy));
      near(g.gb, 0, 1e-9 * scale, `${data.id} ${kind} gb`);
      near(g.gw, 0, 1e-9 * scale, `${data.id} ${kind} gw`);
    }
  }
  // J(0,0) = mean(y^2); the minimum of J is RSS / n = 1.9 / 5 for the five points, so the gap at the start is 18 - 0.38.
  near(gap(five('raw'), optimum(five('raw')), 0, 0), 18 - 1.9 / 5, 1e-12, 'gap at the origin');
});

test('the first step by hand: centred five points, step 1/3 from (0, 0) land on intercept 8/3 and slope 1.2', () => {
  const v = five('centred');
  const { path } = run(v, { b: 0, w: 0 }, 1 / 3, 1);
  near(path[1].b, 8 / 3, 1e-12, 'intercept after one step');
  near(path[1].w, 1.2, 1e-12, 'slope after one step');
  const two = run(v, { b: 0, w: 0 }, 1 / 3, 2).path[2];
  near(two.b, 32 / 9, 1e-12, 'intercept after two steps');
  near(two.w, 0.8, 1e-12, 'slope after two steps (it overshoots to 1.2, then comes back)');
});

test('standardised five points: with a spherical bowl the best step lands on the minimum in one step', () => {
  const v = five('standardised');
  const curve = curvature(v);
  const at = optimum(v);
  const { path } = run(v, { b: 0, w: 0 }, curve.best, 1);
  near(path[1].b, at.b, 1e-12, 'intercept');
  near(path[1].w, at.w, 1e-12, 'slope');
});

test('just under 2 / largest curvature converges, just over diverges', () => {
  const v = five('centred');
  const curve = curvature(v);
  const at = optimum(v);
  const under = run(v, { b: 0, w: 0 }, 0.99 * curve.limit, 3000);
  assert.ok(!under.blown);
  const last = under.path[under.path.length - 1];
  near(last.b, at.b, 1e-6, 'under: intercept');
  const over = run(v, { b: 0, w: 0 }, 1.05 * curve.limit, 5000);
  assert.ok(over.blown, 'a step above 2/largest must blow up');
});

test('the predicted rate matches the measured one', () => {
  const v = five('raw');
  const curve = curvature(v);
  const at = optimum(v);
  const eta = curve.best;
  near(rate(eta, curve), (curve.kappa - 1) / (curve.kappa + 1), 1e-9, 'rho = (kappa - 1) / (kappa + 1) at the best step');
  const predicted = stepsToShrink(eta, curve, 1e6);
  const { path } = run(v, { b: 0, w: 0 }, eta, Math.ceil(predicted) * 2);
  const g0 = Math.sqrt(gap(v, at, 0, 0));
  let reached = -1;
  for (let t = 0; t < path.length; t++) {
    if (Math.sqrt(gap(v, at, path[t].b, path[t].w)) <= g0 * 1e-6) { reached = t; break; }
  }
  assert.ok(reached > 0, 'the run must reach a millionth of the starting error');
  assert.ok(reached <= predicted * 1.5 + 20 && reached >= predicted * 0.5 - 20, `reached at ${reached}, predicted ${predicted}`);
});

test('Engel raw is a needle: condition number about 5.7 million, and centring helps but does not finish the job', () => {
  rel(curvature(engel('raw')).kappa, 5.66964e6, 1e-3, 'raw kappa');
  rel(curvature(engel('centred')).kappa, 268453, 1e-3, 'centred kappa');
  near(curvature(engel('standardised')).kappa, 1, 1e-9, 'standardised kappa');
  rel(curvature(engel('raw')).limit, 8.106e-7, 1e-3, 'raw limit');
  assert.equal(stepsToShrink(1, curvature(engel('raw'))), Infinity, 'a step of 1 is far past the limit');
});

test('a contour passes through the points where J is `level` above its minimum', () => {
  for (const kind of VIEWS) {
    const v = engel(kind);
    const curve = curvature(v);
    const at = optimum(v);
    const level = 123;
    for (const p of contour(v, at, curve, level, 24)) near(gap(v, at, p.b, p.w) / level, 1, 1e-6, `${kind}: gap at a contour point`);
  }
});
