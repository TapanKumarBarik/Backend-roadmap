import test from 'node:test';
import assert from 'node:assert/strict';
import { ACTIVATIONS, EXAMPLE, NAMES, backward, forward, loss, maxGradientGap, numericGradient, update } from './nnBackprop.js';

const { theta, x, y } = EXAMPLE;
const near = (a, b, tol = 5e-5) => assert.ok(Math.abs(a - b) < tol, `${a} is not within ${tol} of ${b}`);

test('forward pass of the lesson network matches the numbers printed by the lesson program', () => {
  const p = forward(theta, x);
  near(p.z1[0], 0.6);
  near(p.z1[1], -0.05);
  near(p.a1[0], 0.6457);
  near(p.a1[1], 0.4875);
  near(p.z2, 0.1936);
  near(p.a2, 0.5483);
  near(loss(theta, x, y), 0.6010);
});

test('deltas and gradients match the lesson program (computed in Python)', () => {
  const b = backward(theta, x, y);
  near(b.delta2, -0.4517);
  near(b.delta1[0], -0.0620);
  near(b.delta1[1], 0.0564);
  const expected = [-0.062011, 0.056432, -0.031005, 0.028216, -0.062011, 0.056432, -0.291669, -0.220224, -0.45174];
  assert.equal(b.grads.length, NAMES.length);
  b.grads.forEach((g, k) => near(g, expected[k], 5e-6));
});

test('backprop agrees with finite differences for both hidden activations and both targets', () => {
  for (const act of Object.keys(ACTIVATIONS)) {
    for (const target of [0, 1]) {
      assert.ok(maxGradientGap(theta, x, target, act) < 1e-8, `${act}, y = ${target}`);
    }
  }
});

test('a step against the gradient lowers the loss by the amount the lesson prints, and a zero rate changes nothing', () => {
  const b = backward(theta, x, y);
  const next = update(theta, b.grads, 0.5);
  assert.ok(loss(next, x, y) < loss(theta, x, y));
  near(loss(next, x, y), 0.4427, 5e-5);
  // a zero learning rate changes nothing
  assert.deepEqual(update(theta, b.grads, 0), theta);
});

test('the bias of the output has gradient a2 - y, and numeric gradients have the same length as the parameters', () => {
  const b = backward(theta, x, y);
  assert.equal(b.grads[8], b.delta2);
  assert.equal(numericGradient(theta, x, y).length, theta.length);
});

test('a hidden unit with a zero output weight gets a zero delta and a zero gradient on its incoming weights', () => {
  const t = theta.slice();
  t[6] = 0;
  const b = backward(t, x, y);
  for (const g of [b.delta1[0], b.grads[0], b.grads[2], b.grads[4]]) assert.equal(Math.abs(g), 0);
});
