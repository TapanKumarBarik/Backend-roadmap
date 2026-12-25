import test from 'node:test';
import assert from 'node:assert/strict';
import { IGNORE, MICRO, PAIRS, analyse, buildExample, denominators, makeVocab, padBatch } from './genaiSftMask.js';

// The expected values are what the lesson's program printed when run (lesson 05 of track 04, Section 4): the two padded rows of input_ids and labels, 11 of 27 real tokens,
// and the denominators block. The program was run again for this piece and printed the same text.
const r = (x, k) => Number(x.toFixed(k));

test('the lesson\'s batch: input_ids and labels of both rows are the printed lists, 17 positions wide', () => {
  const { rows } = analyse();
  assert.deepEqual(rows[0].ids, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 4, 5, 6, 2, 10, 11, 12]);
  assert.deepEqual(rows[0].labels, [-100, -100, -100, -100, -100, -100, -100, -100, -100, 9, 4, 5, 6, 2, 10, 11, 12]);
  assert.deepEqual(rows[1].ids, [0, 13, 14, 15, 16, 11, 8, 17, 11, 12, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(rows[1].labels, [-100, -100, -100, -100, -100, -100, -100, 17, 11, 12, -100, -100, -100, -100, -100, -100, -100]);
});

test('the lesson\'s count: a 9-token prompt and an 8-token answer, a 7-token prompt and a 3-token answer; 11 of 27 real tokens carry a label (41%)', () => {
  const out = analyse();
  assert.deepEqual(out.rows.map((x) => [x.prompt, x.answer, x.real]), [[9, 8, 17], [7, 3, 10]]);
  assert.equal(out.scored, 11);
  assert.equal(out.real, 27);
  assert.equal(Math.round(out.share * 100), 41);
});

test('the pad id 0 is also the id of "Instruction:", so the mask, not the id, says what counts: padding labels are -100 whatever the id', () => {
  const { rows, vocab } = analyse();
  assert.equal(vocab[0][0], 'Instruction:');
  assert.equal(vocab[0][1], 0);
  assert.ok(rows[1].labels.slice(10).every((l) => l === IGNORE));
  assert.deepEqual(rows[1].tokens.slice(10, 12), ['<pad>', '<pad>']);
});

test('no end token: the answer loses its last label (the stop) and the scored count falls by one per example: 9 of 25', () => {
  const out = analyse(PAIRS, { eos: false });
  assert.deepEqual(out.rows.map((x) => x.answer), [7, 2]);
  assert.equal(out.scored, 9);
  assert.equal(out.real, 25);
  assert.ok(!out.rows[0].tokens.includes('<eos>'));
});

test('the prompt left in the loss (the mistake): every real position has a label, 27 of 27, and the padding still has none', () => {
  const out = analyse(PAIRS, { maskPrompt: false });
  assert.equal(out.scored, 27);
  assert.deepEqual(out.rows[0].labels, out.rows[0].ids);
  assert.ok(out.rows[1].labels.slice(10).every((l) => l === IGNORE));
});

test('the boundary: the first scored position of each example is the first answer word, at index prompt length', () => {
  const { rows } = analyse();
  for (const row of rows) assert.equal(row.labels.findIndex((l) => l !== IGNORE), row.prompt);
});

test('ids are given in order of first sight, shared by the two examples ("." and "capital" repeat); extra whitespace and an empty answer are handled', () => {
  const v = makeVocab();
  const a = buildExample(v, '  a   b ', '', { eos: true });
  assert.deepEqual(a.tokens, ['Instruction:', 'a', 'b', 'Response:', '<eos>']);
  assert.deepEqual(a.ids, [0, 1, 2, 3, 4]);
  assert.deepEqual(a.labels, [-100, -100, -100, -100, 4]);
  const b = buildExample(v, 'b a', 'a', { eos: true });
  assert.deepEqual(b.ids, [0, 2, 1, 3, 1, 4]);
  assert.deepEqual(padBatch([a, b]).map((x) => x.ids.length), [6, 6]);
  assert.deepEqual(padBatch([]), []);
});

test('the denominators block: mean over all 15 tokens 1.200, mean of the two means 1.500, sum 18.000, weights 0.167 and 0.042, ratio 4 to 1', () => {
  const d = denominators(MICRO);
  assert.equal(d.tokens, 15);
  assert.equal(r(d.mean, 3), 1.2);
  assert.equal(r(d.naive, 3), 1.5);
  assert.equal(r(d.sum, 3), 18);
  assert.deepEqual(d.weights.map((w) => r(w, 3)), [0.167, 0.042]);
  assert.equal(r(d.ratio, 6), 4);
});

test('equal-sized micro-batches agree (naive equals the mean, ratio 1), and one micro-batch has nothing to disagree with', () => {
  const same = denominators([{ tokens: 8, loss: 2 }, { tokens: 8, loss: 1 }]);
  assert.equal(same.mean, same.naive);
  assert.equal(same.ratio, 1);
  assert.equal(denominators([{ tokens: 5, loss: 3 }]).ratio, 1);
  assert.deepEqual([denominators([{ tokens: 0, loss: 3 }]).mean, denominators([]).naive], [0, 0]);
});
