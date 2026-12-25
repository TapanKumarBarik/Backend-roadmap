import test from 'node:test';
import assert from 'node:assert/strict';
import { GRAD_BYTES, cost, owner, ringFactor, ringSteps, rootFactor, sentPerRank, startData } from './genaiRing.js';

// The expected tables are what lesson 09 of the GPU track printed: lab Step 1 (4 ranks, rank r starts with [r+1] x [1, 10, 100, 1000]) and Section 5 Program 2 (the sent counts, the
// factors 1.0000 .. 1.9980 and the 7,241,732,096-parameter gradient in BF16). Python 3.13, the outputs pasted into the lesson.

test('lab Step 1: the start is rank 0 [1, 10, 100, 1000] up to rank 3 [4, 40, 400, 4000]', () => {
  assert.deepEqual(startData(4), [[1, 10, 100, 1000], [2, 20, 200, 2000], [3, 30, 300, 3000], [4, 40, 400, 4000]]);
});

test('lab Step 1: the three reduce-scatter steps give the lesson\'s three printed lines', () => {
  const { steps } = ringSteps(4);
  assert.deepEqual(steps[1].grid, [[1, 10, 100, 5000], [3, 20, 200, 2000], [3, 50, 300, 3000], [4, 40, 700, 4000]]);
  assert.deepEqual(steps[2].grid, [[1, 10, 800, 5000], [3, 20, 200, 7000], [6, 50, 300, 3000], [4, 90, 700, 4000]]);
  assert.deepEqual(steps[3].grid, [[1, 100, 800, 5000], [3, 20, 1000, 7000], [6, 50, 300, 10000], [10, 90, 700, 4000]]);
  assert.deepEqual(steps.slice(1, 4).map((s) => s.phase), ['reduce', 'reduce', 'reduce']);
});

test('lab Step 1: the three all-gather steps end with every rank at [10, 100, 1000, 10000]', () => {
  const { steps, total } = ringSteps(4);
  assert.deepEqual(steps[4].grid, [[10, 100, 800, 5000], [3, 100, 1000, 7000], [6, 50, 1000, 10000], [10, 90, 700, 10000]]);
  assert.deepEqual(steps[5].grid, [[10, 100, 800, 10000], [10, 100, 1000, 7000], [6, 100, 1000, 10000], [10, 90, 1000, 10000]]);
  assert.deepEqual(steps[6].grid, [[10, 100, 1000, 10000], [10, 100, 1000, 10000], [10, 100, 1000, 10000], [10, 100, 1000, 10000]]);
  assert.deepEqual(total, [10, 100, 1000, 10000]);
  assert.equal(steps.length, 7);
});

test('lab Step 1: after the reduce-scatter rank r owns the full sum of chunk (r + 1) mod 4, and each rank sent 6 numbers = 2 (P - 1) / P x 4', () => {
  const { steps, total } = ringSteps(4);
  const after = steps[3].grid;
  assert.deepEqual(owner(4).map((c, r) => after[r][c]), [100, 1000, 10000, 10]);
  assert.deepEqual(owner(4).map((c, r) => after[r][c] === total[c]), [true, true, true, true]);
  assert.deepEqual(steps.at(-1).sent, [6, 6, 6, 6]);
  assert.equal(sentPerRank(4), 6);
  assert.equal(ringFactor(4) * 4, 6);
});

test('every rank ends with the sum on every rank count from 2 to 8, having sent 2 (P - 1) numbers', () => {
  for (let P = 2; P <= 8; P++) {
    const { steps, total } = ringSteps(P);
    assert.equal(steps.length, 1 + 2 * (P - 1));
    assert.ok(steps.at(-1).grid.every((row) => row.every((v, c) => v === total[c])), `P = ${P}`);
    assert.deepEqual(steps.at(-1).sent, new Array(P).fill(2 * (P - 1)));
    for (const s of steps.slice(1)) assert.equal(s.moves.length, P, 'every rank sends one chunk in every step');
  }
});

test('Program 2: 1,000 numbers per rank would need 1,000, 1,333, 1,500 and 1,750 sent for 2, 3, 4 and 8 ranks, and the factors are 1.0000, 1.5000, 1.7500, 1.9688, 1.9980', () => {
  assert.deepEqual([2, 3, 4, 8].map((P) => Math.round(ringFactor(P) * 1000)), [1000, 1333, 1500, 1750]);
  assert.deepEqual([2, 4, 8, 64, 1024].map((P) => ringFactor(P).toFixed(4)), ['1.0000', '1.5000', '1.7500', '1.9688', '1.9980']);
  assert.deepEqual([2, 4, 8, 64, 1024].map(rootFactor), [1, 3, 7, 63, 1023]);
});

test('Program 2: the 7B gradient is 14.48 GB in BF16; per GPU 14.48, 21.73, 25.35, 28.51 GB; at 600 GB/s 24.1, 36.2, 42.2, 47.5 ms; at 64 GB/s 226.3, 339.5, 396.0, 445.5 ms', () => {
  assert.equal((GRAD_BYTES / 1e9).toFixed(2), '14.48');
  const rows = [2, 4, 8, 64].map(cost);
  assert.deepEqual(rows.map((r) => (r.bytes / 1e9).toFixed(2)), ['14.48', '21.73', '25.35', '28.51']);
  assert.deepEqual(rows.map((r) => r.nvlinkMs.toFixed(1)), ['24.1', '36.2', '42.2', '47.5']);
  assert.deepEqual(rows.map((r) => r.pcieMs.toFixed(1)), ['226.3', '339.5', '396.0', '445.5']);
});
