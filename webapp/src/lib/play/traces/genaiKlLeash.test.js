import test from 'node:test';
import assert from 'node:assert/strict';
import { BETAS, ITERS, LESSON_BETAS, REF, closedForm, kl, ppo, run, summarise } from './genaiKlLeash.js';

// The expected values are what program 3 of lesson 09 of track 04 printed (its table of beta against mass on the exploit, mean proxy, mean true reward and KL, the closed
// form under it, and the answer box of its lab: ppo(0.0, iters=600) and iters=1500). The Python run is repeated here with Python's own random numbers.
const f3 = (x) => x.toFixed(3);
const f2 = (x) => x.toFixed(2);
const row = (pi) => { const s = summarise(pi); return [f3(s.exploit), f2(s.proxy), f2(s.truth), f3(s.kl)]; };

test('the reference policy row: 0.010 on the exploit, mean proxy 0.88, mean true 0.81, KL 0.000, top response "terse"', () => {
  assert.equal(REF.reduce((a, b) => a + b, 0).toFixed(12), '1.000000000000');
  assert.deepEqual(row(REF), ['0.010', '0.88', '0.81', '0.000']);
  assert.equal(summarise(REF).top, 0);
});

test('program 3, the table at 150 iterations: beta 0.0, 0.1, 0.5, 2.0 (mass on exploit, mean proxy, mean true, KL, top response)', () => {
  assert.equal(ITERS, 150);
  assert.deepEqual(LESSON_BETAS.map((b) => BETAS.includes(b)), [true, true, true, true]);
  const printed = {
    0: ['0.003', '2.60', '1.20', '3.163', 6],
    0.1: ['0.997', '3.99', '-0.99', '4.572', 7],
    0.5: ['0.633', '3.25', '-0.10', '2.657', 7],
    2: ['0.044', '1.26', '0.97', '0.100', 2]
  };
  for (const [beta, want] of Object.entries(printed)) {
    const pi = run(Number(beta)).at(-1);
    assert.deepEqual([...row(pi), summarise(pi).top], want, `beta = ${beta}`);
  }
});

test('the whole run is the Python run: iteration 10 and 50 at beta 0.5 match to six decimals', () => {
  const h = ppo(0.5);
  assert.equal(h.length, ITERS + 1);
  h[0].forEach((x, i) => assert.ok(Math.abs(x - REF[i]) < 1e-12, 'iteration 0 is the reference policy'));
  assert.deepEqual(h[10].map((x) => Number(x.toFixed(6))), [0.047051, 0.07994, 0.128945, 0.141391, 0.177431, 0.12564, 0.267805, 0.031797]);
  assert.deepEqual(h[50].map((x) => Number(x.toFixed(6))), [0.009717, 0.018529, 0.032447, 0.042197, 0.060052, 0.054895, 0.149393, 0.632769]);
});

test('the closed form under the table: beta 0.1, 0.5, 2.0 give exploit 1.000 / 0.633 / 0.044, proxy 4.00 / 3.26 / 1.26, true -1.00 / -0.09 / 0.97, KL 4.605 / 2.662 / 0.100', () => {
  assert.deepEqual(row(closedForm(0.1)), ['1.000', '4.00', '-1.00', '4.605']);
  assert.deepEqual(row(closedForm(0.5)), ['0.633', '3.26', '-0.09', '2.662']);
  assert.deepEqual(row(closedForm(2)), ['0.044', '1.26', '0.97', '0.100']);
});

test('the lab\'s answer: with beta 0 the policy looks safe at 150 iterations (0.003) and is hacked at 600 (0.999, KL 4.597) and 1500 (1.000, KL 4.603)', () => {
  assert.deepEqual(row(ppo(0, { iters: 600 }).at(-1)), ['0.999', '4.00', '-1.00', '4.597']);
  assert.deepEqual(row(ppo(0, { iters: 1500 }).at(-1)), ['1.000', '4.00', '-1.00', '4.603']);
});

test('the KL of a policy to itself is 0 and every policy sums to 1', () => {
  assert.equal(kl(REF, REF), 0);
  for (const b of BETAS) assert.ok(Math.abs(run(b).at(-1).reduce((a, x) => a + x, 0) - 1) < 1e-12);
});
