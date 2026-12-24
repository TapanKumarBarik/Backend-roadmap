import { pyRandom } from './genaiPyRandom.js';
import { choice } from './genaiPyDraw.js';

// BERT's input corruption of lesson 01 of the landmark-models track, written the way its program (bert_masking.py) writes it: choose each word with chance `rate`, and of the
// chosen 80% become [MASK], 10% a random word of VOCAB, 10% stay. [CLS] and [SEP] are never chosen. The generator is CPython's Mersenne Twister, so the same seed gives the
// numbers the lesson printed. Pure functions, no page.

export const MASK = '[MASK]';
export const SPECIAL = ['[CLS]', '[SEP]'];
export const VOCAB = ('the capital of france is paris and its largest river seine a cat sat on mat '
  + 'dog ran in park he she it they bank water fish swim cash teller').split(' ');
export const LESSON_SENTENCE = 'the capital of france is paris and its largest river is the seine';
export const LESSON_SEED = 7;
export const LESSON_RATE = 0.3;
export const BERT_RATE = 0.15;
export const STREAM_SEED = 0;
export const STREAM_SIZES = [100, 1000, 10000, 100000];
export const MAX_WORDS = 20;
export const MAX_DRAWS = 8;

/** The words of a typed sentence, lower case, with [CLS] in front and [SEP] behind as the lesson's program has them. */
export function framed(text, max = MAX_WORDS) {
  const words = String(text).toLowerCase().split(/\s+/).filter((w) => w && !SPECIAL.includes(w.toUpperCase())).slice(0, max);
  return ['[CLS]', ...words, '[SEP]'];
}

/**
 * corrupt(tokens, rng, rate) of the lesson. Returns the model input, the label of each place (null: not scored), and for each chosen place which branch it took
 * ('mask', 'random' or 'keep'). The generator is only asked for a number at a place that is not [CLS] or [SEP], as in Python (`tok in SPECIAL or rng.random() >= rate`).
 */
export function corrupt(tokens, rng, rate = BERT_RATE) {
  const inputs = tokens.slice();
  const labels = tokens.map(() => null);
  const kinds = tokens.map(() => null);
  tokens.forEach((tok, i) => {
    if (SPECIAL.includes(tok) || rng.random() >= rate) return;
    labels[i] = tok;
    const draw = rng.random();
    if (draw < 0.8) { inputs[i] = MASK; kinds[i] = 'mask'; } else if (draw < 0.9) { inputs[i] = choice(rng, VOCAB); kinds[i] = 'random'; } else kinds[i] = 'keep';
  });
  return { inputs, labels, kinds };
}

/** The first `count` draws the lesson's loop makes for one sentence: one generator for all of them, so draw 2 continues where draw 1 stopped. */
export function drawsFor(tokens, seed, rate, count) {
  const rng = pyRandom(seed);
  return Array.from({ length: count }, () => {
    const { inputs, labels, kinds } = corrupt(tokens, rng, rate);
    const scored = labels.flatMap((label, i) => (label === null ? [] : [{ index: i, word: label, kind: kinds[i], shown: inputs[i] }]));
    return { inputs, scored, text: inputs.join(' '), list: `[${scored.map((s) => `(${s.index}, '${s.word}')`).join(', ')}]` };
  });
}

/**
 * The count of the lesson's second half: a stream of `size` words from random.Random(seed).choice(VOCAB), then the corruption of that stream at `rate` with the same
 * generator. A chosen place is counted as masked, random or unchanged by comparing what it became with the original, so a random draw that equals the word counts as
 * unchanged, as the lesson's program counts it.
 */
export function streamCounts(size, seed = STREAM_SEED, rate = BERT_RATE) {
  const rng = pyRandom(seed);
  const stream = Array.from({ length: size }, () => choice(rng, VOCAB));
  const { inputs, labels } = corrupt(stream, rng, rate);
  let chosen = 0; let masked = 0; let random = 0; let unchanged = 0; let literal = 0;
  for (let i = 0; i < size; i += 1) {
    if (inputs[i] === MASK) literal += 1;
    if (labels[i] === null) continue;
    chosen += 1;
    if (inputs[i] === MASK) masked += 1;
    else if (inputs[i] === stream[i]) unchanged += 1;
    else random += 1;
  }
  const share = (n, of) => (of ? n / of : 0);
  return { size, chosen, masked, random, unchanged, literal, chosenShare: share(chosen, size), maskedShare: share(masked, chosen), randomShare: share(random, chosen), unchangedShare: share(unchanged, chosen), literalShare: share(literal, size) };
}

/** Section 4's last line: the expected number of scored places in a sequence of `length` tokens at the BERT rate. */
export const expectedScored = (length, rate = BERT_RATE) => rate * length;
