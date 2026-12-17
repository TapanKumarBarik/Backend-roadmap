import test from 'node:test';
import assert from 'node:assert/strict';
import { TUMOUR, backward, descend, forward, loss, numeric, relativeError, verdict } from './m2ChainRule.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} is not within ${tol} of ${b}`);

test('the lesson hand example: w = (0.5, -0.3), b = 0.1', () => {
  const f = forward(0.5, -0.3, 0.1);
  near(f.z, 1.271, 1e-9, 'z');
  near(f.p, 0.7809, 1e-4, 'p');
  near(f.loss, 0.2473, 1e-4, 'loss');
  const g = backward(0.5, -0.3, 0.1);
  near(g.z, -0.2191, 1e-4, 'dL/dz is p - 1');
  near(g.w1, -0.2410, 1e-4, 'dL/dw1');
  near(g.w2, 0.4535, 1e-4, 'dL/dw2');
  near(g.b, -0.2191, 1e-4, 'dL/db');
  assert.equal(TUMOUR.y, 1);
});

test('the chain rule agrees with central differences everywhere on a grid, to 1e-7', () => {
  for (const w1 of [-2, -0.5, 0, 1.3, 2]) {
    for (const w2 of [-2, 0.2, 1.5]) {
      for (const b of [-1, 0, 2]) {
        const g = backward(w1, w2, b);
        const e = relativeError([g.w1, g.w2, g.b], numeric(w1, w2, b));
        assert.ok(e < 1e-7, `relative error ${e} at ${w1}, ${w2}, ${b}`);
        near(g.w1, g.z * TUMOUR.x1, 1e-12, 'dL/dw1 = dL/dz x1');
      }
    }
  }
});

test('the flipped sign gives finite, non-zero gradients of the right size and a relative error of 2', () => {
  const g = backward(0.5, -0.3, 0.1, true);
  assert.ok([g.w1, g.w2, g.b].every((v) => Number.isFinite(v) && v !== 0));
  near(relativeError([g.w1, g.w2, g.b], numeric(0.5, -0.3, 0.1)), 2, 1e-6, 'relative error of the bug');
});

test('the verdict follows the CS231n thresholds', () => {
  assert.equal(verdict(2), 'wrong');
  assert.equal(verdict(1e-3), 'doubtful');
  assert.equal(verdict(1e-6), 'fine');
  assert.equal(verdict(1e-9), 'excellent');
});

test('descent: 50 steps of 0.5 lower the loss with the right gradient and raise it with the flipped one', () => {
  const ok = descend(0.5, -0.3, 0.1, 50, 0.5);
  const bad = descend(0.5, -0.3, 0.1, 50, 0.5, true);
  assert.ok(ok.loss < loss(0.5, -0.3, 0.1));
  assert.ok(bad.loss > 10 * loss(0.5, -0.3, 0.1));
});
