import test from 'node:test';
import assert from 'node:assert/strict';
import { DEGREES, TOKENS, blockSize, commCost, dataParallelGB, divides, erf, fitsAt, mlpSplit, statesGiB } from './genaiTpSplit.js';

// The expected numbers are what the programs of lesson 10 printed: Program 1 (the MLP split and the real-size block), Program 3 (communication), Program 4 (model states) and tp_check.py.

test('erf agrees with the values Python gives to 1e-15', () => {
  const python = [[0.3, 0.3286267594591274], [1.2345, 0.9191623964135659], [-2.1, -0.997020533343667], [0.01, 0.01128341555584962], [0, 0]];
  for (const [x, want] of python) assert.ok(Math.abs(erf(x) - want) < 1e-15, `erf(${x})`);
});

test('Program 1: A cut by columns and B by rows reproduces the unsplit MLP to rounding for P = 1, 2, 4, 8 (the lesson printed 0 and then 8.9e-16; the last digits depend on the maths library, so only the size is pinned)', () => {
  assert.equal(mlpSplit(1, 'columns').error, 0);
  for (const P of [2, 4, 8]) assert.ok(mlpSplit(P, 'columns').error < 2e-15, `P ${P}`);
});

test('Program 1: A cut by rows (GeLU on partial sums) is off by 3.55 at P = 2, the number the lesson printed', () => {
  assert.equal(mlpSplit(2, 'rows').error.toFixed(2), '3.55');
  assert.ok(mlpSplit(4, 'rows').error > 1 && mlpSplit(8, 'rows').error > 1);
  assert.equal(mlpSplit(1, 'rows').error, 0, 'one GPU holds the whole sum');
  assert.deepEqual([mlpSplit(2, 'columns').reduces, mlpSplit(2, 'rows').reduces], [1, 2]);
});

test('Program 1, last table: weights per GPU 134,217,728 / 67,108,864 / 33,554,432 / 16,777,216 = 256, 128, 64, 32 MiB; the all-reduce payload stays 64 MiB', () => {
  const printed = [[134217728, 256], [67108864, 128], [33554432, 64], [16777216, 32]];
  DEGREES.forEach((P, k) => {
    const b = blockSize(P);
    assert.deepEqual([b.weights, b.weightsMiB, b.payloadMiB], [printed[k][0], printed[k][1], 64]);
  });
});

test('Program 3: Mistral-7B and Qwen2.5-7B at 8,192 tokens, P = 2, 4, 8: tensor MiB, a layer\'s four per GPU, and GB for the whole step', () => {
  const printed = [['mistral', 2, 64, 256, '8.59'], ['mistral', 4, 64, 384, '12.88'], ['mistral', 8, 64, 448, '15.03'], ['qwen', 2, 56, 224, '6.58'], ['qwen', 4, 56, 336, '9.87'], ['qwen', 8, 56, 392, '11.51']];
  for (const [model, P, tensor, layer, step] of printed) {
    const c = commCost(model, P, TOKENS);
    assert.deepEqual([c.tensorMiB, c.perLayerMiB, c.stepGB.toFixed(2)], [tensor, layer, step], `${model} P ${P}`);
  }
});

test('Program 3: Mistral-7B at P = 8 takes at least 25.1 ms over NVLink 600 GB/s and 234.9 ms over PCIe 64 GB/s; 128 all-reduces; data parallelism moves 25.35 GB', () => {
  const c = commCost('mistral', 8);
  assert.deepEqual([c.nvlinkMs.toFixed(1), c.pcieMs.toFixed(1), c.allReduces], ['25.1', '234.9', 128]);
  assert.equal(dataParallelGB(8).toFixed(2), '25.35');
  assert.equal(commCost('mistral', 1).stepGB, 0);
  // the payload grows with tokens, not with P
  assert.equal(commCost('mistral', 8, 16384).tensorMiB, 128);
});

test('Program 4: Mistral-7B states 107.9, 54.0, 27.0, 13.5 GiB; 13B 193.7, 96.9, 48.4, 24.2; 70B 1043.1 ... 130.4; they fit 80 GiB at P = 2, 4 and not at all', () => {
  const printed = { mistral: ['107.9', '54.0', '27.0', '13.5'], b13: ['193.7', '96.9', '48.4', '24.2'], b70: ['1043.1', '521.5', '260.8', '130.4'] };
  for (const [size, row] of Object.entries(printed)) assert.deepEqual(DEGREES.map((P) => statesGiB(size, P).toFixed(1)), row, size);
  assert.deepEqual([fitsAt('mistral'), fitsAt('b13'), fitsAt('b70')], [2, 4, null]);
});

test('tp_check.py: Mistral divides by 2, 4, 8; Qwen2.5-7B fails at 8 on heads (3.50) and kv heads (0.50); Pythia-160M fails at 8 on 1.50 twice', () => {
  for (const P of [2, 4, 8]) assert.deepEqual(divides('mistral', P).bad, []);
  assert.deepEqual(divides('qwen', 4).bad, []);
  assert.deepEqual(divides('qwen', 8).bad.map((b) => [b.field, b.quotient]), [['heads', 3.5], ['kv heads', 0.5]]);
  assert.deepEqual(divides('pythia', 8).bad.map((b) => [b.field, b.quotient]), [['heads', 1.5], ['kv heads', 1.5]]);
  assert.deepEqual(divides('pythia', 4).bad, []);
});
