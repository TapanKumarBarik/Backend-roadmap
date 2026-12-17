import test from 'node:test';
import assert from 'node:assert/strict';
import { GOAL, START, hessian, race, stepsToGoal, tuned } from './m2OptimizerRace.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} is not within ${tol} of ${b}`);

// the reference numbers come from an independent standard-library Python implementation of the same three optimisers
test('the start and the goal', () => {
  assert.deepEqual(START, [1, 0.5]);
  assert.equal(GOAL, 1e-6);
});

test('tuned settings: kappa 100 gives the best fixed step 2/(1 + 1/kappa) and Polyak momentum ((k - 1)/(k + 1))^2 with k the root of kappa', () => {
  const t = tuned(100);
  near(t.gdStep, 2 / 1.01, 1e-12, 'gd step');
  near(t.momentum, (9 / 11) ** 2, 1e-12, 'momentum');
  near(t.momentumStep, 4 / 1.1 ** 2, 1e-12, 'momentum step');
});

test('the Hessian has eigenvalues 1 and 1/kappa at any angle', () => {
  for (const angle of [0, 30, 60, 90]) {
    const h = hessian(100, angle);
    const tr = h[0][0] + h[1][1];
    const det = h[0][0] * h[1][1] - h[0][1] * h[1][0];
    near(tr, 1.01, 1e-12, 'trace');
    near(det, 0.01, 1e-12, 'determinant');
  }
});

test('kappa 100, axes aligned: steps to a 1e-6 share of the loss are 346, 58 and 82', () => {
  const r = race(100, 0, 0.1);
  assert.deepEqual(r.steps, { gd: 346, momentum: 58, adam: 82 });
});

test('turning the bowl does not change gradient descent or momentum but does change Adam', () => {
  for (const [angle, adam] of [[30, 334], [60, 297], [90, 95]]) {
    const r = race(100, angle, 0.1);
    assert.equal(r.steps.gd, 346);
    assert.equal(r.steps.momentum, 58);
    assert.equal(r.steps.adam, adam);
  }
});

test('kappa 1000: gradient descent does not get there in 600 steps, momentum needs 204, Adam 82 aligned and not in 600 when turned 30 degrees', () => {
  assert.deepEqual(race(1000, 0, 0.1).steps, { gd: null, momentum: 204, adam: 82 });
  assert.deepEqual(race(1000, 30, 0.1).steps, { gd: null, momentum: 204, adam: null });
});

test('a round bowl: gradient descent and momentum finish in one step, Adam needs 111', () => {
  assert.deepEqual(race(1, 0, 0.1).steps, { gd: 1, momentum: 1, adam: 111 });
});

test('Adam learning rate matters: 0.01 is not there in 600 steps at kappa 100 turned 30 degrees, 0.5 takes 95', () => {
  assert.equal(race(100, 30, 0.01).steps.adam, null);
  assert.equal(race(100, 30, 0.5).steps.adam, 95);
});

test('stepsToGoal finds the first step at or below the goal, or null', () => {
  assert.equal(stepsToGoal([1, 0.5, 1e-6, 1e-7]), 2);
  assert.equal(stepsToGoal([1, 0.5]), null);
});
