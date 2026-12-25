import test from 'node:test';
import assert from 'node:assert/strict';
import { LESSON_GAPS, LESSON_SCORES, SLIP, gapRow, pairsOf, passes, ranking, sigmoid } from './genaiRewardPairs.js';

// The expected values are what the programs of lesson 08 of track 04 (Section 4, programs 1 and 2) printed when they were run; the lesson's text quotes the same numbers.
const f4 = (x) => x.toFixed(4);

test('program 1: P(w > l) from the exp ratio and from sigmoid(rw - rl) are both 0.710950 at rw = 1.3, rl = 0.4', () => {
  const direct = Math.exp(1.3) / (Math.exp(1.3) + Math.exp(0.4));
  assert.equal(direct.toFixed(6), '0.710950');
  assert.equal(sigmoid(1.3 - 0.4).toFixed(6), '0.710950');
});

test('program 1: the gradient table, d = -3 -1 0 0.5 1 2 4 (P, loss, dloss/dd)', () => {
  const printed = { '-3': ['0.0474', '3.0486', '-0.9526'], '-1': ['0.2689', '1.3133', '-0.7311'], 0: ['0.5000', '0.6931', '-0.5000'], 0.5: ['0.6225', '0.4741', '-0.3775'], 1: ['0.7311', '0.3133', '-0.2689'], 2: ['0.8808', '0.1269', '-0.1192'], 4: ['0.9820', '0.0181', '-0.0180'] };
  for (const [d, want] of Object.entries(printed)) {
    const r = gapRow(Number(d));
    assert.deepEqual([f4(r.p), f4(r.loss), f4(r.grad)], want, `d = ${d}`);
  }
});

test('the closed-form gradient equals a central finite difference to four decimals, plain and with the slip', () => {
  for (const eps of [0, SLIP]) {
    for (const d of LESSON_GAPS) {
      const h = 1e-6;
      const fd = (gapRow(d + h, eps).loss - gapRow(d - h, eps).loss) / (2 * h);
      assert.equal(f4(gapRow(d, eps).grad), f4(fd), `d = ${d}, eps = ${eps}`);
    }
  }
});

test('program 2: plain and noisy P, loss and gradient at d = -6 -2 0 2 6 12, and the floor -log 0.95 = 0.0513', () => {
  const printed = {
    '-6': ['0.0025', '6.0025', '-0.9975', '0.0522', '2.9522', '-0.0425'],
    '-2': ['0.1192', '2.1269', '-0.8808', '0.1573', '1.8497', '-0.6008'],
    0: ['0.5000', '0.6931', '-0.5000', '0.5000', '0.6931', '-0.4500'],
    2: ['0.8808', '0.1269', '-0.1192', '0.8427', '0.1711', '-0.1121'],
    6: ['0.9975', '0.0025', '-0.0025', '0.9478', '0.0536', '-0.0023'],
    12: ['1.0000', '0.0000', '-0.0000', '0.9500', '0.0513', '-0.0000']
  };
  for (const [d, want] of Object.entries(printed)) {
    const a = gapRow(Number(d), 0);
    const b = gapRow(Number(d), SLIP);
    assert.deepEqual([f4(a.p), f4(a.loss), f4(a.grad), f4(b.p), f4(b.loss), f4(b.grad)], want, `d = ${d}`);
  }
  assert.equal(f4(-Math.log(0.95)), '0.0513');
});

test('program 1, part 3: the ranking A > B > C > D has 6 pairs and mean loss 0.167670, and 0.167670 again after adding 100 to every score', () => {
  assert.equal(pairsOf(4).length, 6);
  assert.deepEqual(pairsOf(4), [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]]);
  assert.equal(ranking(LESSON_SCORES, 0).rows.length, 6);
  assert.equal(ranking(LESSON_SCORES, 0).mean.toFixed(6), '0.167670');
  assert.equal(ranking(LESSON_SCORES, 100).mean.toFixed(6), '0.167670');
  assert.equal(ranking(LESSON_SCORES, -37.5).mean.toFixed(6), '0.167670');
  assert.equal(ranking(LESSON_SCORES, 0).wrong, 0);
});

test('a ranking the scores get wrong has a larger loss and counts the pairs in the wrong order', () => {
  const r = ranking([0.7, 2.1, -0.4, -1.5]);
  assert.equal(r.wrong, 1);
  assert.ok(r.mean > ranking(LESSON_SCORES).mean);
  assert.equal(r.rows.find((x) => x.i === 0 && x.j === 1).d.toFixed(1), '-1.4');
});

test('program 1, part 4: forward passes for K = 4, 6, 9 are 6 / 12 / 4, 15 / 30 / 6 and 36 / 72 / 9', () => {
  assert.deepEqual(passes(4), { pairs: 6, separate: 12, batched: 4 });
  assert.deepEqual(passes(6), { pairs: 15, separate: 30, batched: 6 });
  assert.deepEqual(passes(9), { pairs: 36, separate: 72, batched: 9 });
});
