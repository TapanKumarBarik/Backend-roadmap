import test from 'node:test';
import assert from 'node:assert/strict';
import { SETS, attend, compare, countDistinct, factorial, orderingWords, permutationAt, pool } from './genaiPosition.js';

// The expected values are what the programs of lesson 09 (Section 4 and lab Steps 2 and 3, Transformer architecture track) printed, pasted from their runs; the lesson's text says
// the same numbers. The piece pastes the lesson's own seed-3 draws, so the arithmetic here is the lesson's arithmetic.

const round4 = (v) => v.map((t) => Math.round(t * 1e4) / 1e4);
const close = (a, b, eps) => a.every((v, i) => Math.abs(v - b[i]) < eps);

test('Section 4 part 1: with no positions and no mask, "man" gets [-0.1063, 0.3936, 1.2843, -1.7829] as the object and as the subject, a difference of exactly 0', () => {
  const dogBitesMan = attend('three', ['dog', 'bites', 'man'], 'bare').rows;
  const manBitesDog = attend('three', ['man', 'bites', 'dog'], 'bare').rows;
  assert.deepEqual(round4(dogBitesMan[2]), [-0.1063, 0.3936, 1.2843, -1.7829]);
  assert.deepEqual(round4(manBitesDog[0]), [-0.1063, 0.3936, 1.2843, -1.7829]);
  assert.ok(Math.max(...dogBitesMan[2].map((v, i) => Math.abs(v - manBitesDog[0][i]))) < 1e-12);
  const c = compare('three', 5, 'bare'); // ordering 6 of 6 is man bites dog
  assert.deepEqual(c.sentence, ['man', 'bites', 'dog']);
  assert.equal(c.same, true);
  assert.equal(c.pooledSame, true);
});

test('Section 4 part 2: with a position vector added, "man" is [-1.2472, -0.2437, 1.2698, -1.5864] last and [-0.3867, 0.0109, -0.068, 0.0946] first, largest difference 1.681, cosine 0.251', () => {
  const a = attend('three', ['dog', 'bites', 'man'], 'positions').rows[2];
  const b = attend('three', ['man', 'bites', 'dog'], 'positions').rows[0];
  assert.deepEqual(round4(a), [-1.2472, -0.2437, 1.2698, -1.5864]);
  assert.deepEqual(round4(b), [-0.3867, 0.0109, -0.068, 0.0946]);
  assert.equal(Math.max(...a.map((v, i) => Math.abs(v - b[i]))).toFixed(3), '1.681');
  const cos = a.reduce((s, v, i) => s + v * b[i], 0) / (Math.hypot(...a) * Math.hypot(...b));
  assert.equal(cos.toFixed(3), '0.251');
  const c = compare('three', 5, 'positions');
  assert.equal(c.same, false);
  assert.equal(c.rows[0].word, 'man');
  assert.equal(c.rows[0].gap.toFixed(3), '1.681');
});

test('Section 4 part 3: of the 6 orderings of three words bare attention gives 1 distinct pooled vector, a causal mask 6, the distance penalty 3, added positions 6', () => {
  assert.deepEqual(countDistinct('three', 'bare'), { distinct: 1, total: 6 });
  assert.deepEqual(countDistinct('three', 'causal'), { distinct: 6, total: 6 });
  assert.deepEqual(countDistinct('three', 'distance'), { distinct: 3, total: 6 });
  assert.deepEqual(countDistinct('three', 'positions'), { distinct: 6, total: 6 });
});

test('"Change one thing and predict": the signed penalty (i - j) separates all 6 orderings of three words', () => {
  assert.deepEqual(countDistinct('three', 'signed'), { distinct: 6, total: 6 });
});

test('lab Step 2: four words give 1, 24 and 12 distinct of 24 for bare, causal and the distance penalty, and a position table with 3 rows cannot place a fourth word', () => {
  assert.deepEqual(countDistinct('four', 'bare'), { distinct: 1, total: 24 });
  assert.deepEqual(countDistinct('four', 'causal'), { distinct: 24, total: 24 });
  assert.deepEqual(countDistinct('four', 'distance'), { distinct: 12, total: 24 });
  assert.deepEqual(countDistinct('four', 'signed'), { distinct: 24, total: 24 });
  const err = countDistinct('four', 'positions');
  assert.match(err.error, /position table has 3 rows and the sentence has 4 words/);
  assert.ok('error' in compare('four', 3, 'positions'));
});

test('lab Step 3: five words give 1, 120, 60 and 120 distinct of 120 for bare, causal, the distance penalty and added position vectors', () => {
  assert.deepEqual(countDistinct('five', 'bare'), { distinct: 1, total: 120 });
  assert.deepEqual(countDistinct('five', 'causal'), { distinct: 120, total: 120 });
  assert.deepEqual(countDistinct('five', 'distance'), { distinct: 60, total: 120 });
  assert.deepEqual(countDistinct('five', 'positions'), { distinct: 120, total: 120 });
  assert.equal(factorial(5), 120);
});

test('a sentence and its reverse give the same pooled vector under the symmetric penalty, and the signed one tells them apart', () => {
  const rev = (set) => factorial(SETS[set].words.length) - 1; // the last ordering is the reverse of the first
  assert.equal(compare('five', rev('five'), 'distance').pooledSame, true);
  assert.equal(compare('five', rev('five'), 'signed').pooledSame, false);
  assert.equal(compare('five', rev('five'), 'causal').pooledSame, false);
});

test('every ordering of 5 words: bare attention only moves rows (the proof of Section 2), the other modes change the words', () => {
  for (let k = 0; k < 120; k += 1) {
    assert.equal(compare('five', k, 'bare').same, true, `ordering ${k + 1}`);
  }
  assert.equal(compare('five', 0, 'bare').rows.length, 5);
  assert.equal(compare('five', 0, 'causal').same, true, 'the first ordering is the written one');
  assert.equal(compare('five', 1, 'causal').same, false);
  assert.equal(compare('five', 1, 'positions').same, false);
});

test('orderings come in the order of Python itertools.permutations', () => {
  assert.deepEqual(permutationAt(3, 0), [0, 1, 2]);
  assert.deepEqual(permutationAt(3, 1), [0, 2, 1]);
  assert.deepEqual(permutationAt(3, 5), [2, 1, 0]);
  assert.deepEqual(orderingWords('five', 119), ['loudly', 'today', 'man', 'bites', 'dog']);
  const seen = new Set(Array.from({ length: 24 }, (_, k) => permutationAt(4, k).join('')));
  assert.equal(seen.size, 24);
});

test('with a causal mask the first word sees only itself: its output is its own value row', () => {
  const rows = attend('three', ['dog', 'bites', 'man'], 'causal').rows;
  const set = SETS.three;
  const x = set.vec[0];
  const v = set.wv[0].map((_, c) => x.reduce((s, t, i) => s + t * set.wv[i][c], 0));
  assert.ok(close(rows[0], v, 1e-12));
  assert.equal(pool(rows).length, 4);
});
