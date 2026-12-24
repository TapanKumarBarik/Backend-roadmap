import { pyRandom } from './genaiPyRandom.js';
import { randRange } from './genaiPyDraw.js';

// The free training pairs of lesson 00 of the landmark-models track (the pretraining paradigm), built the way its program (free_labels.py) builds them: the causal pairs
// of one sentence, the one masked pair chosen by random.Random(seed).randrange, the count of free labels in a corpus, and the bigram model that is trained twice, once with
// the labels shifted by one place and once with the unshifted bug. Pure functions, no page.

export const LESSON_SENTENCE = 'the cat sat on the mat';
export const LESSON_SEED = 3;
export const LESSON_DOCUMENTS = 1000;
export const LESSON_TOKENS = 200;
export const MASK = '[MASK]';
export const MASK_RATE = 0.15;
export const ALPHA = 0.01;
export const MAX_WORDS = 12;

export const LESSON_TRAIN = ('the cat sat on the mat . the dog sat on the rug . a cat saw the dog . '
  + 'the dog saw a cat on the mat . a dog sat on a mat .').split(' ');
export const LESSON_HELD_OUT = 'the cat saw a dog on the rug .'.split(' ');

/** The words of a typed sentence: lower case, split on spaces, at most MAX_WORDS of them (the lesson's corpus is lower case with the full stop as a word of its own). */
export function wordsOf(text, max = MAX_WORDS) {
  return String(text).toLowerCase().split(/\s+/).filter(Boolean).slice(0, max);
}

/** The causal pairs: the words up to place i are the input and word i + 1 is the target, for every i but the last (a sentence of n words gives n - 1 pairs). */
export function causalPairs(words) {
  return words.slice(0, -1).map((_, i) => ({ position: i, context: words.slice(0, i + 1), target: words[i + 1] }));
}

/** The one masked pair of the lesson's program: random.Random(seed).randrange(n) picks the place, which is replaced by [MASK] and becomes the target. */
export function maskedPair(words, seed) {
  if (!words.length) return null;
  const position = randRange(pyRandom(seed), words.length);
  return { position, masked: words.map((w, i) => (i === position ? MASK : w)), target: words[position] };
}

/** Python's round(): halves go to the even neighbour. */
export function pyRound(x) {
  const floor = Math.floor(x);
  const diff = x - floor;
  if (diff < 0.5) return floor;
  if (diff > 0.5) return floor + 1;
  return floor % 2 === 0 ? floor : floor + 1;
}

/** Section 2 of the lesson's program: how many free labels a corpus of `documents` documents of `tokens` tokens gives. */
export function corpusCounts(documents, tokens) {
  return {
    humanLabels: documents,
    causal: documents * Math.max(0, tokens - 1),
    masked: pyRound(documents * tokens * MASK_RATE)
  };
}

/** The bigram model of Section 3: counts of (given, target), a loss with a little smoothing. */
export function fitBigram(pairs) {
  const counts = new Map();
  for (const [given, target] of pairs) {
    if (!counts.has(given)) counts.set(given, new Map());
    const row = counts.get(given);
    row.set(target, (row.get(target) ?? 0) + 1);
  }
  return counts;
}

/** The loss of one pair: minus the log of the smoothed probability the model gives the target after `given`. */
export function pairLoss(counts, given, target, V) {
  const row = counts.get(given);
  const seen = row ? (row.get(target) ?? 0) : 0;
  let total = 0;
  if (row) for (const n of row.values()) total += n;
  return -Math.log((seen + ALPHA) / (total + ALPHA * V));
}

export const shiftedPairs = (seq) => seq.slice(0, -1).map((w, i) => [w, seq[i + 1]]); // token t predicts token t + 1
export const unshiftedPairs = (seq) => seq.map((w) => [w, w]); // token t predicts token t: the bug

function meanLoss(counts, pairs, V) {
  if (!pairs.length) return null;
  let total = 0;
  for (const [given, target] of pairs) total += pairLoss(counts, given, target, V);
  return total / pairs.length;
}

/**
 * Section 3 of the lesson's program for any held-out sentence (the lesson's is "the cat saw a dog on the rug ."): the vocabulary, the blind-guess cost, the loss of the two
 * models on the training text and on the held-out text, and one row per place of the held-out text with the loss of each model there.
 */
export function leakDemo(held = LESSON_HELD_OUT, train = LESSON_TRAIN) {
  const vocab = [...new Set([...train, ...held])].sort();
  const V = vocab.length;
  const shifted = fitBigram(shiftedPairs(train));
  const unshifted = fitBigram(unshiftedPairs(train));
  const rows = held.map((word, i) => {
    const next = i + 1 < held.length ? held[i + 1] : null;
    return {
      input: word,
      correctTarget: next,
      correctLoss: next === null ? null : pairLoss(shifted, word, next, V),
      bugTarget: word,
      bugLoss: pairLoss(unshifted, word, word, V)
    };
  });
  return {
    V,
    blind: Math.log(V),
    shifted: { train: meanLoss(shifted, shiftedPairs(train), V), held: meanLoss(shifted, shiftedPairs(held), V) },
    unshifted: { train: meanLoss(unshifted, unshiftedPairs(train), V), held: meanLoss(unshifted, unshiftedPairs(held), V) },
    unseen: held.filter((w) => !train.includes(w)),
    rows
  };
}
