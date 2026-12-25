import test from 'node:test';
import assert from 'node:assert/strict';
import { BETAS, CHECKPOINTS, REF, REWARD, STEPS, constantSpread, implicit, optimum, run } from './genaiDpoTabular.js';

// The expected values are what program 1 of lesson 10 of track 04 printed (Section 3 shows the same block); the rows for beta 0.1 and 2.0 and the extra checkpoints are the
// same program run again with that beta, in Python.
const r = (xs, k = 3) => xs.map((x) => Number(x.toFixed(k)));
const f4 = (x) => x.toFixed(4);

test('the closed-form optimum at beta 0.5: pi* = 0.0074 0.0411 0.2027 0.7488 with Z = 53.8792', () => {
  const { pi, Z } = optimum(0.5);
  assert.deepEqual(r(pi, 4), [0.0074, 0.0411, 0.2027, 0.7488]);
  assert.equal(f4(Z), '53.8792');
});

test('the implicit reward of pi* is the reward minus one constant, -beta log Z = -1.9934: -1.9934 -0.9934 0.0066 1.0066', () => {
  const { pi, Z } = optimum(0.5);
  assert.deepEqual(r(implicit(pi, 0.5), 4), [-1.9934, -0.9934, 0.0066, 1.0066]);
  assert.deepEqual(r(implicit(pi, 0.5).map((x, i) => x - REWARD[i]), 4), [-1.9934, -1.9934, -1.9934, -1.9934]);
  assert.equal(f4(-0.5 * Math.log(Z)), '-1.9934');
  assert.ok(constantSpread(pi, 0.5) < 1e-12);
});

test('the start: at pi = reference the margin is 0 and the loss is log 2 = 0.6931', () => {
  const rec = run(0.5);
  assert.equal(rec.length, STEPS + 1);
  assert.deepEqual(rec[0].pi, REF);
  assert.equal(f4(rec[0].loss), '0.6931');
  assert.equal(f4(Math.log(2)), '0.6931');
});

test('the lesson\'s rows at beta 0.5: steps 1, 10, 100, 500, 2000 (loss, pi, max |pi - pi*|)', () => {
  const rec = run(0.5);
  const want = {
    1: ['0.6931', [0.388, 0.3, 0.206, 0.106], '0.6427'],
    10: ['0.6259', [0.294, 0.286, 0.255, 0.165], '0.5837'],
    100: ['0.4623', [0.037, 0.105, 0.295, 0.563], '0.1855'],
    500: ['0.4447', [0.008, 0.043, 0.206, 0.743], '0.0058'],
    2000: ['0.4447', [0.007, 0.041, 0.203, 0.749], '0.0000']
  };
  for (const [step, [loss, pi, gap]] of Object.entries(want)) {
    const x = rec[Number(step)];
    assert.equal(x.step, Number(step));
    assert.deepEqual([f4(x.loss), r(x.pi), f4(x.gap)], [loss, pi, gap], `step ${step}`);
  }
});

test('the other checkpoints of the piece at beta 0.5 (Python run): 2, 5, 20, 50, 200, 1000', () => {
  const rec = run(0.5);
  const want = { 2: ['0.6844', [0.377, 0.299, 0.212, 0.112], '0.6365'], 5: ['0.6601', [0.344, 0.295, 0.229, 0.131], '0.6173'], 20: ['0.5753', [0.216, 0.259, 0.292, 0.234], '0.5150'], 50: ['0.5003', [0.094, 0.177, 0.324, 0.406], '0.3432'], 200: ['0.4474', [0.015, 0.062, 0.243, 0.681], '0.0680'], 1000: ['0.4447', [0.007, 0.041, 0.203, 0.749], '0.0001'] };
  for (const [step, [loss, pi, gap]] of Object.entries(want)) assert.deepEqual([f4(rec[Number(step)].loss), r(rec[Number(step)].pi), f4(rec[Number(step)].gap)], [loss, pi, gap], `step ${step}`);
  assert.deepEqual(CHECKPOINTS.filter((s) => s > 0 && s < 5), [1, 2]);
});

test('beta 0.1 is slower (loss 0.5722 and distance 0.1783 at step 500, 0.4716 and 0.0049 at 2000) and beta 2.0 is there by step 50; the loss floor is 0.4447 for every beta', () => {
  assert.ok(BETAS.includes(0.1) && BETAS.includes(0.5) && BETAS.includes(2));
  const slow = run(0.1);
  assert.deepEqual([f4(slow[500].loss), f4(slow[500].gap), f4(slow[2000].loss), f4(slow[2000].gap)], ['0.5722', '0.1783', '0.4716', '0.0049']);
  const fast = run(2);
  assert.deepEqual([f4(fast[20].loss), f4(fast[20].gap), f4(fast[50].gap)], ['0.4450', '0.0065', '0.0001']);
  assert.deepEqual(r(optimum(2).pi), [0.212, 0.262, 0.288, 0.238]);
  assert.equal(f4(optimum(2).Z), '1.8864');
  assert.equal(f4(run(0.5)[2000].loss), f4(fast[2000].loss));
});

test('the spread of "implicit reward minus reward" shrinks toward 0 as the policy reaches the optimum', () => {
  const rec = run(0.5);
  assert.ok(constantSpread(rec[0].pi, 0.5) > 1);
  assert.ok(constantSpread(rec[100].pi, 0.5) < constantSpread(rec[10].pi, 0.5));
  assert.ok(constantSpread(rec[2000].pi, 0.5) < 1e-3);
});
