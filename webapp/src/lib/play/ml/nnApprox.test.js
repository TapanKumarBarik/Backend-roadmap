import test from 'node:test';
import assert from 'node:assert/strict';
import { TARGETS, buildInterpolant, evaluate, maxError, parameterCount, tentCorners, tentFacts, tentIterate } from './nnApprox.js';

test('the hand-built network of the lesson: 0.5 relu(x) + 1.0 relu(x - 0.5) interpolates x squared at 0, 1/2 and 1', () => {
  const model = buildInterpolant(TARGETS.parabola, 2);
  assert.deepEqual(model.kinks, [0, 0.5]);
  assert.equal(model.y0, 0);
  assert.ok(Math.abs(model.weights[0] - 0.5) < 1e-12);
  assert.ok(Math.abs(model.weights[1] - 1) < 1e-12);
  assert.ok(Math.abs(evaluate(model, 0.25) - 0.125) < 1e-12);
  assert.ok(Math.abs(evaluate(model, 0.75) - 0.625) < 1e-12);
});

test('the error of the x squared interpolant is 1 / (4 m^2) up to the grid spacing, as printed by the lesson program', () => {
  for (const m of [1, 2, 4, 8, 16, 32, 64]) {
    assert.ok(Math.abs(maxError(TARGETS.parabola, m, 4001) - 1 / (4 * m * m)) < 1e-7, `m = ${m}`);
  }
});

test('the sine interpolant matches the numbers in the lesson table', () => {
  assert.ok(Math.abs(maxError(TARGETS.sine, 4, 4001) - 0.210514) < 5e-6);
  assert.ok(Math.abs(maxError(TARGETS.sine, 16, 4001) - 0.018846) < 5e-6);
  assert.ok(Math.abs(maxError(TARGETS.sine, 64, 4001) - 0.001203) < 5e-6);
});

test('parameter count of a 1 - m - 1 network', () => {
  assert.equal(parameterCount(1), 4);
  assert.equal(parameterCount(64), 193);
});

test('tent corners and counts agree with the tent iterated', () => {
  for (let k = 1; k <= 8; k += 1) {
    for (const { x, y } of tentCorners(k)) assert.ok(Math.abs(tentIterate(x, k) - y) < 1e-12, `k = ${k}, x = ${x}`);
    assert.equal(tentCorners(k).length, 2 ** k + 1);
  }
  assert.deepEqual(tentFacts(3), { pieces: 8, deepUnits: 6, shallowAtLeast: 7 });
  assert.deepEqual(tentFacts(8), { pieces: 256, deepUnits: 16, shallowAtLeast: 255 });
});
