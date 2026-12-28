import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, RECORDED, BREAK_EVEN_ROWS, attempts, breakEvenFix, delta, formulaAccuracy, pass, recordedFinal, simulate } from './genaiAgentReflect.js';

// The expected text is what Program 1 of lesson 12 printed (and the lab's Step 3), and the recorded run of Section 5 (Step 2, the three summary lines).

test('the break-even fix rate of the four rows of Program 1: 0.100, 0.400, 0.560 and 1.061 (more than 1: it cannot break even)', () => {
  const printed = ['0.100', '0.400', '0.560', '1.061'];
  BREAK_EVEN_ROWS.forEach(([acc0, pb], i) => assert.equal(breakEvenFix(acc0, pb).toFixed(3), printed[i]));
  assert.equal(pass(0.955, 0.5, 0.05, false).canPay, false);
  assert.equal(pass(0.8, 0.5, 0.14, false).canPay, true);
});

test('the formula column of the Monte Carlo table: 0.738, 0.555 and 0.850', () => {
  const rows = [PRESETS.blind80, PRESETS.blind50, PRESETS.gated80];
  const formula = rows.map((r) => formulaAccuracy(r.acc0, r.pFix, r.pBreak, r.gate).toFixed(3));
  assert.deepEqual(formula, ['0.738', '0.555', '0.850']);
});

test('the simulated column, from the same random stream (seed 7, 100,000 answers): 0.739, 0.555 and 0.850', () => {
  const rows = [PRESETS.blind80, PRESETS.blind50, PRESETS.gated80];
  assert.deepEqual(rows.map((r) => simulate(r.acc0, r.pFix, r.pBreak, r.gate).toFixed(3)), ['0.739', '0.555', '0.850']);
});

test('the blind pass at 80% ends below where it started, the same pass at 50% above it, and the gate is worth more than the critique skill', () => {
  const a = pass(0.8, 0.25, 0.14, false);
  const b = pass(0.5, 0.25, 0.14, false);
  const g = pass(0.8, 0.25, 0.14, true);
  assert.ok(a.simulated < 0.8 && a.change < 0 && !a.pays);
  assert.ok(b.simulated > 0.5 && b.change > 0 && b.pays);
  assert.ok(g.simulated > 0.8 && g.pays && g.gate);
  assert.ok(g.change >= 0, 'a gated pass cannot lose');
});

test('the lab Step 1: at 85% and a 12% break rate the pass must fix more than 0.68, and the sweep crosses 0.85 between 0.65 and 0.70', () => {
  assert.equal(breakEvenFix(0.85, 0.12).toFixed(2), '0.68');
  const below = formulaAccuracy(0.85, 0.65, 0.12, false);
  const above = formulaAccuracy(0.85, 0.7, 0.12, false);
  assert.ok(below < 0.85 && above > 0.85);
  assert.ok(simulate(0.85, 0.65, 0.12, false) < 0.85 && simulate(0.85, 0.7, 0.12, false) > 0.85, 'the simulated sweep crosses in the same interval');
});

test('the lab Step 3: K = 1, 2, 3 and 5 attempts at p = 0.72 with a repair costing 1.5 first calls', () => {
  const printed = { 1: ['1.000', '0.0', '28.00'], 2: ['1.420', '42.0', '7.84'], 3: ['1.538', '53.8', '2.20'], 5: ['1.580', '58.0', '0.17'] };
  for (const [K, [cost, plus, unresolved]] of Object.entries(printed)) {
    const r = attempts(0.72, Number(K), 1.5);
    assert.deepEqual([r.cost.toFixed(3), ((r.cost - 1) * 100).toFixed(1), (r.unresolved * 100).toFixed(2)], [cost, plus, unresolved], `K = ${K}`);
  }
  // Section 6: the unresolved share from 28.0% to 7.8% to 2.2%.
  assert.deepEqual([1, 2, 3].map((K) => (attempts(0.72, K, 1.5).unresolved * 100).toFixed(1)), ['28.0', '7.8', '2.2']);
});

test('Checkpoint 1: a = 0.82, f = 0.25, b = 0.12 is -5.3 points; the Section 3 inequality at 0.80 and 0.14', () => {
  assert.equal((delta(0.82, 0.25, 0.12) * 100).toFixed(1), '-5.3');
  assert.equal(breakEvenFix(0.8, 0.14).toFixed(2), '0.56');
});

test('the recorded run: 4 of 12 first time; the blind pass ends at 3, the gated loop at 5 (1 of the 8 wrong ones fixed)', () => {
  assert.equal(RECORDED.firstRight + RECORDED.firstWrong, RECORDED.tasks);
  assert.equal(recordedFinal(RECORDED.blind.rightToWrong, RECORDED.blind.wrongToRight), RECORDED.blind.final);
  assert.equal(recordedFinal(RECORDED.gated.rightToWrong, RECORDED.gated.fixed), RECORDED.gated.final);
  assert.deepEqual([RECORDED.blind.final, RECORDED.gated.final], [3, 5]);
});
