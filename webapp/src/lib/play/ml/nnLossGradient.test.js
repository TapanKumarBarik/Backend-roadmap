import test from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, descend, loss, probability, sigmoid, slope, updatesUntilHalf } from './nnLossGradient.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} is not within ${tol} of ${b}`);

test('the rows of the lesson table: the slopes at z = -6 and z = -2 for the target 1', () => {
  near(sigmoid(-6), 0.0025, 5e-5, 'p at -6');
  near(slope('mse', -6), -0.00246, 5e-6, 'mse at -6');
  near(slope('bce', -6), -0.99753, 5e-6, 'bce at -6');
  near(slope('mse', -2), -0.09248, 5e-6, 'mse at -2');
  near(slope('bce', -2), -0.8808, 5e-5, 'bce at -2');
  near(slope('bce', -6) / slope('mse', -6), 405.4, 0.05, 'the ratio at -6');
  near(loss('mse', -6), 0.4975, 5e-5, 'mse loss at -6');
  near(loss('bce', -6), 6.0025, 5e-5, 'bce loss at -6');
});

test('every slope is the derivative of its loss: central differences agree to 1e-7 on a grid of logits', () => {
  for (const kind of KINDS) {
    for (let z = -12; z <= 12; z += 0.75) {
      const h = 1e-5;
      const numeric = (loss(kind, z + h) - loss(kind, z - h)) / (2 * h);
      near(slope(kind, z), numeric, 1e-7, `${kind} at ${z}`);
    }
  }
});

test('the three-class loss is -ln of e^z / (e^z + 2), and equals the binary loss shifted by ln 2', () => {
  for (const z of [-5, -1, 0, 0.5, 3]) {
    near(loss('ce3', z), -Math.log(Math.exp(z) / (Math.exp(z) + 2)), 1e-12, `ce3 at ${z}`);
    near(loss('ce3', z), loss('bce', z - Math.log(2)), 1e-12, `shift at ${z}`);
    near(probability('ce3', z), Math.exp(z) / (Math.exp(z) + 2), 1e-12, `p at ${z}`);
  }
});

test('no loss or slope overflows or becomes NaN for logits of any size', () => {
  for (const kind of KINDS) {
    for (const z of [-1000, -745, -100, 100, 745, 1000]) {
      assert.ok(Number.isFinite(loss(kind, z)) && Number.isFinite(slope(kind, z)), `${kind} at ${z}`);
    }
  }
  near(loss('bce', -1000), 1000, 1e-9, 'bce at -1000 is 1000, not infinity');
});

test('the cross-entropy slope tends to -1 for a wrong logit and to 0 for a right one; the squared error tends to 0 for both', () => {
  near(slope('bce', -50), -1, 1e-12, 'bce wrong');
  near(slope('ce3', -50), -1, 1e-12, 'ce3 wrong');
  near(slope('bce', 50), 0, 1e-12, 'bce right');
  near(slope('mse', -50), 0, 1e-12, 'mse wrong');
  near(slope('mse', 50), 0, 1e-12, 'mse right');
});

test('the squared-error slope is largest in size at z = -ln 2, where p = 1/3, and never above 0.15', () => {
  let best = 0;
  let at = 0;
  for (let z = -10; z <= 10; z += 0.01) {
    const a = Math.abs(slope('mse', z));
    if (a > best) { best = a; at = z; }
  }
  near(at, -Math.log(2), 0.01, 'argmax');
  near(best, 4 / 27, 1e-4, 'largest size is 4/27');
  assert.ok(best < 0.15);
});

test('descent on z: 50 steps of 0.5 from -6 barely move the squared error and move the cross-entropy by about 25', () => {
  const mse = descend('mse', -6, 0.5, 50);
  const bce = descend('bce', -6, 0.5, 50);
  assert.equal(mse.length, 51);
  assert.ok(mse[50] - mse[0] < 0.5);
  assert.ok(bce[50] - bce[0] > 5);
  assert.ok(bce.every((z, i) => i === 0 || z > bce[i - 1]), 'the cross-entropy path rises at every step');
});

test("Nielsen's toy neuron (weight and bias 2.0, learning rate 0.15): 232 updates with the squared error, 17 with the cross-entropy", () => {
  assert.equal(updatesUntilHalf('mse'), 232);
  assert.equal(updatesUntilHalf('bce'), 17);
});
