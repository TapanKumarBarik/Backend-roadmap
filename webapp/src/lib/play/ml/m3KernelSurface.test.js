import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CS, GAMMAS, POINTS, TEST_SIZE, decision, model, rbf, terms, trainAccuracy } from './m3KernelSurface.js';
import { LINEAR, PROBES, RBF } from './m3KernelSurfaceData.js';

test('114 real tumours, 455 held out, sixteen RBF models and four linear ones', () => {
  assert.equal(POINTS.length, 114);
  assert.equal(TEST_SIZE, 455);
  assert.equal(RBF.length, GAMMAS.length * CS.length);
  assert.equal(LINEAR.length, CS.length);
  assert.ok(POINTS.every(([a, b, y]) => Number.isFinite(a) && Number.isFinite(b) && (y === 0 || y === 1)));
});

test('the RBF kernel is 1 at distance 0, falls with distance and is symmetric in the points', () => {
  assert.equal(rbf(10, 0), 1);
  assert.ok(rbf(1, 1) > rbf(1, 4) && rbf(1, 4) > 0);
  assert.ok(Math.abs(rbf(0.5, 2) - Math.exp(-1)) < 1e-12);
});

test("every stored model reproduces scikit-learn's decision values at five probe points (to 1e-3, the rounding of the stored numbers)", () => {
  for (let gi = 0; gi < GAMMAS.length; gi++) {
    for (let ci = 0; ci < CS.length; ci++) {
      const m = model('rbf', gi, ci);
      m.probe.forEach((want, k) => assert.ok(Math.abs(decision(m, PROBES[k][0], PROBES[k][1]) - want) < 1e-3, `rbf ${gi} ${ci} probe ${k}`));
    }
  }
  for (let ci = 0; ci < CS.length; ci++) {
    const m = model('linear', 0, ci);
    m.probe.forEach((want, k) => assert.ok(Math.abs(decision(m, PROBES[k][0], PROBES[k][1]) - want) < 1e-3, `linear ${ci} probe ${k}`));
  }
});

test('the training accuracy recomputed from the points equals the stored one (four decimals), for all twenty models', () => {
  for (let gi = 0; gi < GAMMAS.length; gi++) for (let ci = 0; ci < CS.length; ci++) assert.ok(Math.abs(trainAccuracy(model('rbf', gi, ci)) - model('rbf', gi, ci).train) < 6e-5);
  for (let ci = 0; ci < CS.length; ci++) assert.ok(Math.abs(trainAccuracy(model('linear', 0, ci)) - model('linear', 0, ci).train) < 6e-5);
});

test('the terms of an RBF decision add up to the decision value minus the intercept, largest first', () => {
  const m = model('rbf', 1, 1);
  const t = terms(m, 0.5, 1.0);
  const sum = t.reduce((s, x) => s + x.value, 0);
  assert.ok(Math.abs(sum + m.b - decision(m, 0.5, 1.0)) < 1e-9);
  assert.ok(Math.abs(t[0].value) >= Math.abs(t[t.length - 1].value));
});

test('a very large gamma makes the model memorise: gamma 100 with C 100 fits all training tumours and misses many of the others', () => {
  const m = model('rbf', 3, 3);
  assert.equal(m.train, 1);
  assert.ok(m.test < 0.7);
});
