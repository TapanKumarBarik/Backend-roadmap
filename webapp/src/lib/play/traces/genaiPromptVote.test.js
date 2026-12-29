import test from 'node:test';
import assert from 'node:assert/strict';
import { N_COLUMNS, P_A, P_B, PRINTED_A, PRINTED_B, effect, majorityTwoWay, plurality } from './genaiPromptVote.js';

// Expected values are what lesson 05 printed in its worked example (tables A and B, p and n as the lesson's columns), checked against a run of the lesson's own program.

test('table A: the exact majority sum equals every printed cell, to three decimals (25 cells)', () => {
  P_A.forEach((p, i) => N_COLUMNS.forEach((n, j) => {
    assert.equal(majorityTwoWay(p, n).toFixed(3), PRINTED_A[i][j].toFixed(3), `p=${p} n=${n}`);
  }));
});

test('table B: the seeded plurality simulation (20,000 trials, seed 0, 10 wrong values) equals every printed cell (25 cells)', () => {
  P_B.forEach((p, i) => N_COLUMNS.forEach((n, j) => {
    assert.equal(plurality(p, n, 10).toFixed(3), PRINTED_B[i][j].toFixed(3), `p=${p} n=${n}`);
  }));
});

test('the sentences of the lesson: p = 0.55 gives 0.550, 0.575, 0.593, 0.633 and 0.679; p = 0.45 falls to 0.321; p = 0.30 falls to 0.026', () => {
  assert.deepEqual([1, 3, 5, 11, 21].map((n) => majorityTwoWay(0.55, n).toFixed(3)), ['0.550', '0.575', '0.593', '0.633', '0.679']);
  assert.equal(majorityTwoWay(0.45, 21).toFixed(3), '0.321');
  assert.equal(majorityTwoWay(0.3, 21).toFixed(3), '0.026');
});

test('the sentences about scattered wrong answers: p = 0.30 goes 0.299 -> 0.849, p = 0.20 goes 0.201 -> 0.525, p = 0.10 goes 0.099 -> 0.119', () => {
  assert.equal(plurality(0.3, 1, 10).toFixed(3), '0.299');
  assert.equal(plurality(0.3, 21, 10).toFixed(3), '0.849');
  assert.equal(plurality(0.2, 1, 10).toFixed(3), '0.201');
  assert.equal(plurality(0.2, 21, 10).toFixed(3), '0.525');
  assert.equal(plurality(0.1, 21, 10).toFixed(3), '0.119');
});

test('one chain is p itself in the exact sum, and an odd number of chains is a fair contest at p = 0.5', () => {
  for (const p of [0.1, 0.5, 0.77]) assert.ok(Math.abs(majorityTwoWay(p, 1) - p) < 1e-12);
  for (const n of [3, 5, 11, 21, 31]) assert.ok(Math.abs(majorityTwoWay(0.5, n) - 0.5) < 1e-12, `n=${n}`);
});

test('effect says whether the vote beat one chain at three decimals', () => {
  assert.equal(effect(0.55, 0.679), 'better');
  assert.equal(effect(0.45, 0.321), 'worse');
  assert.equal(effect(0.9, 0.9), 'same');
});

test('the simulation is deterministic: the same arguments give the same number', () => {
  assert.equal(plurality(0.3, 5, 10), plurality(0.3, 5, 10));
});

test('settings the lesson did not print still equal a run of the lesson\'s own plurality() in Python (seed 0, 20,000 trials)', () => {
  assert.equal(plurality(0.37, 7, 4), 0.5454);
  assert.equal(plurality(0.5, 31, 20), 1);
  assert.equal(plurality(0.3, 9, 1), 0.09705);
  assert.equal(plurality(0.01, 3, 20), 0.0095);
});
