import test from 'node:test';
import assert from 'node:assert/strict';
import { COST_N, DILUTION_N, DILUTION_S, MEMORY_N, dilution, dilutionTable, halfLength, layerCost, scoreMatrix, scoreNeeded } from './genaiDilution.js';

// The expected numbers are what the lesson's own program printed (lesson 00 of the transformer track, Section 4 part 2 and part 3, and the table of "Going deeper"); the same
// formulas were run in Python 3.13 again for this test and agree to the digits shown.
const f4 = (x) => x.toFixed(4);

test('part 2 of the first program: the weight on position 0 for n = 8, 64, 512, 4096 and s = 5, 10, 15', () => {
  const printed = {
    8: ['0.9550', '0.9997', '1.0000'],
    64: ['0.7020', '0.9971', '1.0000'],
    512: ['0.2251', '0.9773', '0.9998'],
    4096: ['0.0350', '0.8432', '0.9987']
  };
  assert.deepEqual(DILUTION_N, [8, 64, 512, 4096]);
  assert.deepEqual(DILUTION_S, [5, 10, 15]);
  for (const row of dilutionTable()) assert.deepEqual(row.cells.map(f4), printed[row.n], `n = ${row.n}`);
});

test('the weight is e^s / (e^s + n - 1) and the other n - 1 positions share the rest equally', () => {
  const r = dilution(4096, 10);
  assert.equal(f4(r.weight), '0.8432');
  assert.ok(Math.abs(r.weight + r.others - 1) < 1e-12);
  assert.ok(Math.abs(r.each * 4095 - r.others) < 1e-12);
  assert.ok(Math.abs(r.weight - Math.exp(10) / (Math.exp(10) + 4095)) < 1e-12);
});

test('a score of 0 gives every position 1/n, and a very large score leaves 1 and 0 without overflow', () => {
  assert.equal(dilution(8, 0).weight, 1 / 8);
  const big = dilution(1000, 700);
  assert.equal(big.weight, 1);
  assert.ok(Number.isFinite(big.each));
});

test('"Change one thing and predict": at s = 10 the weight is one half at n = 22,027 (0.500005 there)', () => {
  assert.equal(Math.round(halfLength(10)), 22027);
  assert.equal(dilution(22027, 10).weight.toFixed(6), '0.500005');
});

test('the score that keeps 90% of the weight is lower at n = 8 than at n = 4,096, and it round-trips through the formula', () => {
  assert.ok(scoreNeeded(8, 0.9) < scoreNeeded(4096, 0.9));
  assert.ok(Math.abs(dilution(4096, scoreNeeded(4096, 0.9)).weight - 0.9) < 1e-12);
  assert.equal(scoreNeeded(1, 0.9), 0);
});

test('"Going deeper": scores and memory of one head of one layer at 16 bits (0.5 MiB, 32 MiB, 2,048 MiB, 32,768 MiB)', () => {
  assert.deepEqual(MEMORY_N, [512, 4096, 32768, 131072]);
  const printed = [[262144, 0.5], [16777216, 32], [1073741824, 2048], [17179869184, 32768]];
  MEMORY_N.forEach((n, i) => {
    const m = scoreMatrix(n);
    assert.equal(m.scores, printed[i][0]);
    assert.equal(m.mib, printed[i][1]);
  });
  assert.equal(scoreMatrix(8192).scores, 67108864);
  assert.equal(scoreMatrix(8192).mib, 128, 'the 128 MiB per head of lesson 06 at 8,192 tokens');
});

test('each factor of 8 in the length is a factor of 64 in the scores', () => {
  assert.equal(scoreMatrix(4096).scores / scoreMatrix(512).scores, 64);
  assert.equal(scoreMatrix(32768).scores / scoreMatrix(4096).scores, 64);
});

test('part 3 of the first program: n^2 d against n d^2 at d = 512 (2,097,152 / 16,777,216, equal at n = 512, 8 times at n = 4,096)', () => {
  assert.deepEqual(COST_N, [64, 512, 4096]);
  const printed = [[2097152, 16777216, 0.125], [134217728, 134217728, 1], [8589934592, 1073741824, 8]];
  COST_N.forEach((n, i) => {
    const c = layerCost(n);
    assert.deepEqual([c.attention, c.recurrent, c.ratio], printed[i]);
  });
});

test('Checkpoint 1: at n = 2,000 and d = 512 attention does 2,048,000,000 and the recurrent layer 524,288,000, a ratio of 3.9', () => {
  const c = layerCost(2000);
  assert.equal(c.attention, 2048000000);
  assert.equal(c.recurrent, 524288000);
  assert.equal(c.ratio.toFixed(1), '3.9');
});
