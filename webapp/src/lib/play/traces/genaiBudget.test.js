import test from 'node:test';
import assert from 'node:assert/strict';
import { BUDGETS, best, clampSize, curve, loss, rules, scan, split } from './genaiBudget.js';

// The expected values are what the lesson's own programs printed when run (lesson 04 of track 04: the worked example of Section 3, Program 1 `allocator.py` and Program 2
// `loss_tradeoffs.py` of Section 4); the programs were run again for this piece and printed the same text.
const r = (x, k) => Number(x.toFixed(k));

test('worked example, budget 1e22: 3B, 6B, 9.1B (D = 20 N), 15B and 30B give 556B, 278B, 183B, 111B, 56B tokens, ratios 185, 46, 20, 7, 2 and losses 2.145, 2.139, 2.146, 2.163, 2.204', () => {
  const rows = [3e9, 6e9, Math.sqrt(1e22 / 120), 15e9, 30e9].map((n) => split(1e22, n));
  assert.deepEqual(rows.map((s) => r(s.d / 1e9, 0)), [556, 278, 183, 111, 56]);
  assert.deepEqual(rows.map((s) => r(s.ratio, 0)), [185, 46, 20, 7, 2]);
  assert.deepEqual(rows.map((s) => r(s.loss, 3)), [2.145, 2.139, 2.146, 2.163, 2.204]);
  assert.deepEqual(rows.map((s) => r(s.serve / 1e21, 2)), [6, 12, 18.26, 30, 60], 'FLOPs to serve 1e12 tokens: 6.00e+21, 1.20e+22, 1.83e+22, 3.00e+22, 6.00e+22');
  assert.equal(r(Math.sqrt(1e22 / 120) / 1e9, 1), 9.1);
});

test('Program 1: the four rules at the four budgets give the printed N (billions), D (billions) and tokens per parameter', () => {
  const ref = {
    head: [[7.8, 38.7, 5.0], [2.9, 58.3, 20.3], [1.8, 91.4, 50.1], [2.9, 57.7, 20.0]],
    gpt3: [[516.8, 183.0, 0.4], [49.7, 1096.5, 22.1], [24.5, 2139.3, 87.4], [51.2, 1023.5, 20.0]],
    gopher: [[804.3, 215.5, 0.3], [67.0, 1500.0, 22.4], [32.2, 2982.3, 92.6], [69.3, 1385.6, 20.0]],
    llama3: [[17121.0, 667.9, 0.0], [547.3, 11579.5, 21.2], [213.5, 29666.5, 139.0], [562.7, 11254.6, 20.0]]
  };
  for (const [name, expected] of Object.entries(ref)) {
    const got = rules(BUDGETS[name]).map((x) => [r(x.n / 1e9, 1), r(x.d / 1e9, 1), r(x.ratio, 1)]);
    assert.deepEqual(got, expected, name);
  }
  assert.deepEqual(rules(1e21).map((x) => x.key), ['kaplan', 'table3', 'parametric', 'twenty']);
});

test('Program 1 budgets: 1e21 is 12 petaflop/s-days, GPT-3 is 3.14e23, Gopher 5.76e23, Llama 3 405B 3.8e25', () => {
  assert.equal(r(BUDGETS.head / 8.64e19, 0), 12);
  assert.equal(BUDGETS.gpt3.toExponential(2), '3.14e+23');
  assert.equal(BUDGETS.gopher, 5.76e23);
});

test('Program 2 part 1: Gopher (280B on 300B tokens) 1.993 and Chinchilla (70B on 1.4T tokens) 1.937, at 5.04e23 and 5.88e23 FLOPs', () => {
  assert.equal(r(loss(280e9, 300e9), 3), 1.993);
  assert.equal(r(loss(70e9, 1.4e12), 3), 1.937);
  assert.equal((6 * 280e9 * 300e9).toExponential(2), '5.04e+23');
  assert.equal((6 * 70e9 * 1.4e12).toExponential(2), '5.88e+23');
});

test('Program 2 part 2: along 5.76e23 the thirteen sizes give losses 1.951, 1.942, 1.935, 1.932, 1.931, 1.933, 1.938, 1.945, 1.955, 1.968, 1.984, 2.003, 2.025', () => {
  const rows = scan(5.76e23);
  assert.deepEqual(rows.map((s) => r(s.loss, 3)), [1.951, 1.942, 1.935, 1.932, 1.931, 1.933, 1.938, 1.945, 1.955, 1.968, 1.984, 2.003, 2.025]);
  assert.deepEqual(rows.map((s) => r(s.n / 1e9, 1)), [8.8, 12.4, 17.5, 24.7, 35.0, 49.5, 70.0, 99.0, 140.0, 198.0, 280.0, 396.0, 560.0]);
  assert.deepEqual(rows.map((s) => r(s.ratio, 1)), [1253.9, 626.9, 313.5, 156.7, 78.4, 39.2, 19.6, 9.8, 4.9, 2.4, 1.2, 0.6, 0.3]);
  assert.equal(r(rows[4].d / 1e12, 2), 2.74);
  const lowest = rows.reduce((a, b) => (b.loss < a.loss ? b : a));
  assert.equal(r(lowest.n / 1e9, 1), 35);
});

test('the exact minimum of the fitted formula at 5.76e23 is 32.2B on 2.98T tokens (loss 1.931), the grid\'s 35B being the nearest point; it is the "parametric" rule', () => {
  const b = best(5.76e23);
  assert.equal(r(b.n / 1e9, 1), 32.2);
  assert.equal(r(b.d / 1e12, 2), 2.98);
  assert.equal(r(b.loss, 3), 1.931);
  for (const c of [1e20, 1e22, 1e24, 1e26]) {
    const n = best(c).n;
    assert.ok(best(c).loss <= split(c, n * 1.05).loss && best(c).loss <= split(c, n / 1.05).loss, `a minimum at ${c}`);
  }
});

test('the curve is a U: it falls to the minimum and rises again, and the budget is spent exactly (6 N D = C)', () => {
  const pts = curve(1e22, 8, 12, 80);
  const lowest = pts.reduce((a, b, i) => (b.loss < pts[a].loss ? i : a), 0);
  assert.ok(lowest > 5 && lowest < 75);
  assert.ok(pts[0].loss > pts[lowest].loss && pts.at(-1).loss > pts[lowest].loss);
  for (const [c, n] of [[1e22, 3e9], [5.76e23, 70e9]]) { const s = split(c, n); assert.ok(Math.abs((6 * s.n * s.d) / c - 1) < 1e-12); }
});

test('a size is kept between 10 million and 100 trillion parameters and never beyond one token each', () => {
  assert.equal(clampSize(1, 1e22), 1e7);
  assert.equal(clampSize(1e20, 1e22), 1e14);
  assert.equal(clampSize(1e12, 1e9), 1e9 / 6);
  assert.equal(clampSize(5e9, 1e22), 5e9);
});
