import test from 'node:test';
import assert from 'node:assert/strict';
import { BATCHES, EXPERT_BYTES, atBatch, formula, lessonSequence, makeSampler, readGb } from './genaiExpertsTouched.js';
import { pyRandom } from './genaiPyRandom.js';

// The expected numbers are what lab Step 1 of lesson 14 printed for `N_EXPERTS, TOP_K = 8, 2`, and what its "change one thing" answer printed for `8, 1` (Python 3.13, random.Random(0)).
const f2 = (x) => x.toFixed(2);
const f1 = (x) => x.toFixed(1);

test('CPython\'s random.sample(range(8), 2) from random.Random(0): the first draws are the ones Python gives', () => {
  // Python 3.13: r = random.Random(0); [r.sample(range(8), 2) for _ in range(4)]
  const sample = makeSampler(pyRandom(0));
  assert.deepEqual([sample(8, 2), sample(8, 2), sample(8, 2), sample(8, 2)], [[6, 7], [6, 0], [4, 7], [7, 3]]);
});

test('lab Step 1 (8 experts, top-2): 2.00 3.49 5.46 7.22 7.92 8.00 experts per layer, formula 2.00 3.50 5.47 7.20 7.92 8.00, expert weights read 22.5 39.4 61.6 81.5 89.3 90.2 GB', () => {
  const seq = lessonSequence(8, 2, 0);
  assert.deepEqual(BATCHES, [1, 2, 4, 8, 16, 64]);
  assert.equal(seq.fromLesson, true);
  assert.deepEqual(seq.rows.map((r) => f2(r.avg)), ['2.00', '3.49', '5.46', '7.22', '7.92', '8.00']);
  assert.deepEqual(seq.rows.map((r) => f2(r.formula)), ['2.00', '3.50', '5.47', '7.20', '7.92', '8.00']);
  assert.deepEqual(seq.rows.map((r) => f1(r.gb)), ['22.5', '39.4', '61.6', '81.5', '89.3', '90.2']);
  assert.equal(f1(seq.allGb), '90.2');
  assert.equal(f1(seq.topKGb), '22.5');
});

test('the "change one thing" answer (8 experts, top-1): 1.00 1.88 3.31 5.24 7.05 8.00, formula 1.00 1.88 3.31 5.25 7.06 8.00, 11.3 21.1 37.3 59.1 79.5 90.2 GB, and 11.3 GB for one per layer', () => {
  const seq = lessonSequence(8, 1, 0);
  assert.equal(seq.fromLesson, true);
  assert.deepEqual(seq.rows.map((r) => f2(r.avg)), ['1.00', '1.88', '3.31', '5.24', '7.05', '8.00']);
  assert.deepEqual(seq.rows.map((r) => f2(r.formula)), ['1.00', '1.88', '3.31', '5.25', '7.06', '8.00']);
  assert.deepEqual(seq.rows.map((r) => f1(r.gb)), ['11.3', '21.1', '37.3', '59.1', '79.5', '90.2']);
  assert.equal(f1(seq.topKGb), '11.3');
});

test('the formula: 7.92 of 8 experts at batch 16 with top-2, 5.25 at batch 8 with top-1, and one expert is 352,321,536 bytes (176,160,768 numbers in bf16)', () => {
  assert.equal(f2(formula(8, 2, 16)), '7.92');
  assert.equal(f2(formula(8, 1, 8)), '5.25');
  assert.equal(formula(8, 2, 1), 2);
  assert.equal(EXPERT_BYTES, 352_321_536);
  assert.equal(f1(readGb(2)), '22.5');
  assert.equal(f1(readGb(8)), '90.2');
});

test('the lesson\'s statements: by 16 tokens the traffic is about fourfold one token\'s, and bytes read per token in the batch fall as the batch grows', () => {
  const seq = lessonSequence(8, 2, 0);
  const one = seq.rows[0];
  const sixteen = seq.rows.find((r) => r.batch === 16);
  assert.ok(Math.abs(sixteen.gb / one.gb - 3.97) < 0.01);
  assert.ok(seq.rows.every((r, i) => i === 0 || r.perToken < seq.rows[i - 1].perToken));
  assert.equal(f1(seq.rows[0].perToken), '22.5');
});

test('a batch that is not in the lesson\'s table is simulated on its own stream, close to the formula, and says it is not a lesson row; other expert counts work the same way', () => {
  const r = atBatch(8, 2, 12, 0);
  assert.equal(r.inTable, false);
  assert.equal(r.fromLesson, false);
  assert.ok(Math.abs(r.avg - formula(8, 2, 12)) < 0.1);
  const lessonRow = atBatch(8, 2, 16, 0);
  assert.equal(lessonRow.inTable, true);
  assert.equal(lessonRow.fromLesson, true);
  assert.equal(f2(lessonRow.avg), '7.92');
  const big = atBatch(64, 2, 8, 0);
  assert.equal(big.fromLesson, false);
  assert.ok(Math.abs(big.avg - formula(64, 2, 8)) < 0.15);
  const k4 = atBatch(8, 4, 4, 0);
  assert.ok(Math.abs(k4.avg - formula(8, 4, 4)) < 0.05);
});
