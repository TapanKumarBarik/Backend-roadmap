import test from 'node:test';
import assert from 'node:assert/strict';
import { randBelow } from './genaiPyDraw.js';
import { pyRandom } from './genaiPyRandom.js';
import { LESSON_HELD_OUT, LESSON_SENTENCE, LESSON_SEED, causalPairs, corpusCounts, leakDemo, maskedPair, pyRound, wordsOf } from './genaiPairs.js';

// The expected numbers are what the program of lesson 00 of the landmark-models track (free_labels.py, Section 4) printed, run with Python 3.13 (the vocabulary, the
// causal pairs, the masked pair of random.Random(3), 199,000 and 30,000, and the four losses). The draws below were printed by Python 3.13 for random.Random(seed).randrange(6).

test('randrange(6) is Python\'s: seeds 0 to 5 give 3, 1, 0, 1, 1, 4', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((seed) => randBelow(pyRandom(seed), 6)), [3, 1, 0, 1, 1, 4]);
});

test('the causal pairs of "the cat sat on the mat": five pairs, each the words so far and the next word', () => {
  const pairs = causalPairs(wordsOf(LESSON_SENTENCE));
  assert.equal(pairs.length, 5);
  assert.deepEqual(pairs.map((p) => `${p.context.join(' ')} -> ${p.target}`), ['the -> cat', 'the cat -> sat', 'the cat sat -> on', 'the cat sat on -> the', 'the cat sat on the -> mat']);
  assert.deepEqual(causalPairs(['one']), [], 'one word gives no pair');
});

test('the masked pair with seed 3 hides "cat" in "the [MASK] sat on the mat", the lesson\'s output', () => {
  const m = maskedPair(wordsOf(LESSON_SENTENCE), LESSON_SEED);
  assert.equal(m.position, 1);
  assert.equal(m.masked.join(' '), 'the [MASK] sat on the mat');
  assert.equal(m.target, 'cat');
  assert.equal(maskedPair(wordsOf(LESSON_SENTENCE), 0).target, 'on');
  assert.equal(maskedPair([], 3), null);
});

test('the corpus counts: 1000 documents of 200 tokens give 1,000 labels, 199,000 causal pairs and 30,000 masked targets; Python\'s round() takes halves to the even number', () => {
  assert.deepEqual(corpusCounts(1000, 200), { humanLabels: 1000, causal: 199000, masked: 30000 });
  assert.deepEqual([0.5, 1.5, 2.5, 3.5, 2.4, 2.6].map(pyRound), [0, 2, 2, 4, 2, 3]);
  assert.equal(corpusCounts(50000, 120).causal, 5950000, 'Section 3: 50,000 tickets of 120 tokens');
  assert.equal(corpusCounts(50000, 120).masked, 900000);
});

test('the leak demo with the lesson\'s held-out sentence: vocabulary 10, blind guess 2.303, shifted 0.792 and 1.696, unshifted 0.025 and 0.030', () => {
  const d = leakDemo(LESSON_HELD_OUT);
  const f = (x) => x.toFixed(3);
  assert.equal(d.V, 10);
  assert.equal(f(d.blind), '2.303');
  assert.deepEqual([f(d.shifted.train), f(d.shifted.held)], ['0.792', '1.696']);
  assert.deepEqual([f(d.unshifted.train), f(d.unshifted.held)], ['0.025', '0.030']);
  assert.equal(d.rows.length, 9, "nine words: eight shifted pairs and nine unshifted ones");
  assert.equal(d.rows.at(-1).correctTarget, null, 'the last word has no next word, so the correct labels have no pair there');
  assert.equal(d.rows.every((r) => r.bugTarget === r.input), true, 'the bug asks each word for itself');
  assert.deepEqual(d.unseen, []);
});

test('the per-place losses average to the lesson\'s held-out losses', () => {
  const d = leakDemo(LESSON_HELD_OUT);
  const shifted = d.rows.filter((r) => r.correctLoss !== null).map((r) => r.correctLoss);
  assert.equal(shifted.length, 8);
  assert.ok(Math.abs(shifted.reduce((a, b) => a + b, 0) / 8 - d.shifted.held) < 1e-12);
  assert.ok(Math.abs(d.rows.reduce((a, r) => a + r.bugLoss, 0) / 9 - d.unshifted.held) < 1e-12);
});

test('a typed sentence with a word the training text never had adds it to the vocabulary and costs the blind guess ln V under the bug', () => {
  const d = leakDemo(['the', 'cat', 'sat', 'zebra']);
  assert.equal(d.V, 11);
  assert.deepEqual(d.unseen, ['zebra']);
  const zebra = d.rows.at(-1);
  assert.ok(Math.abs(zebra.bugLoss - Math.log(11)) < 1e-12, 'no row for an unseen word: smoothing gives 1/V');
  assert.equal(leakDemo(['cat']).shifted.held, null, 'one word has no pair to score');
});
