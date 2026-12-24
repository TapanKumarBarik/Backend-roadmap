// The counts of lesson 10 of track 03 (Section 2, `supervised_positions_and_attention_work.py`) and the position counts of its Section 4 cache program.
// Training signal: for a text of n tokens, how many positions have a loss under a causal language model (n - 1), BERT's masked language model (round(rate x n), 15% in BERT)
// and a prefix language model (the part after a random split, 10,000 samples of CPython's random.Random(0), as the lesson draws them).
// Generation: to produce g tokens after a prompt of p, the attention score entries summed over the steps with and without keeping earlier keys and values (the lesson's two
// sums), and the token positions the network is fed (Section 4: with the cache the prompt once and then one position per step; without it the whole text so far at every step).
import { pyRandom } from './genaiPyRandom.js';

export const OBJECTIVES = ['causal', 'masked', 'prefix'];
export const DEFAULTS = { n: 512, rate: 0.15, prompt: 20, generated: 100 };
/** The three rows of the lesson's generation table, and the three GPT-2 runs of its cache program (a prompt of 6 tokens). */
export const LESSON_ROWS = [{ prompt: 20, generated: 100 }, { prompt: 20, generated: 500 }, { prompt: 1000, generated: 500 }];
export const GPT2_RUNS = [{ prompt: 6, generated: 30 }, { prompt: 6, generated: 90 }, { prompt: 6, generated: 150 }];
export const SAMPLES = 10000;

/** Python's round(): halves go to the even number (round(2.5) is 2), as the lesson's `round(0.15 * n)` does. */
export function pyRound(x) {
  const f = Math.floor(x);
  const diff = x - f;
  if (diff < 0.5) return f;
  if (diff > 0.5) return f + 1;
  return f % 2 === 0 ? f : f + 1;
}

/** random.randint(1, n - 1) on CPython: `1 + _randbelow(n - 1)`, which draws getrandbits(k) with k the bit length of n - 1 until the draw is below n - 1. */
function randint1(rng, top) {
  const width = top;
  const k = width.toString(2).length;
  let r;
  do { r = rng.uint32() >>> (32 - k); } while (r >= width);
  return 1 + r;
}

const prefixCache = new Map();

/** The mean number of positions with a loss under prefix language modeling when the split is chosen at random: mean of n - randint(1, n - 1) over 10,000 draws of Random(0). */
export function prefixMean(n) {
  if (!prefixCache.has(n)) {
    const rng = pyRandom(0);
    let sum = 0;
    for (let i = 0; i < SAMPLES; i += 1) sum += n - randint1(rng, n - 1);
    prefixCache.set(n, sum / SAMPLES);
  }
  return prefixCache.get(n);
}

/** Positions with a loss for a text of n tokens under each objective, and their share of the text. */
export function supervised(n, rate) {
  const causal = n - 1;
  const masked = pyRound(rate * n);
  const prefix = prefixMean(n);
  const row = (positions) => ({ positions, share: positions / n, timesCausal: positions > 0 ? causal / positions : null });
  return { n, rate, causal: row(causal), masked: row(masked), prefix: row(prefix) };
}

/** The lesson's "masked modeling reads about X times as much text as causal modeling for the same number of supervised positions": causal positions over masked positions. */
export const readsTimes = (n, rate) => (pyRound(rate * n) > 0 ? (n - 1) / pyRound(rate * n) : null);

/** Attention score entries summed over the generated steps. Without the cache step t re-scores a causal square of size p + t; with it one new row of p + t + 1 keys. */
export function attentionWork(prompt, generated) {
  let recompute = 0;
  let keep = 0;
  for (let t = 0; t < generated; t += 1) {
    recompute += ((prompt + t) * (prompt + t + 1)) / 2;
    keep += prompt + t + 1;
  }
  return { recompute, keep, ratio: keep > 0 ? recompute / keep : null };
}

/** Token positions the network is fed at generation step t (0 is the first generated token). With the cache: the whole prompt once, then one new position per step. Without: p + t. */
export const fedAt = (prompt, t, cache) => (cache ? (t === 0 ? prompt : 1) : prompt + t);

/** Positions fed over `steps` generation steps (the first `steps` of the run). With the cache p + (steps - 1); without it steps x p + steps (steps - 1) / 2. */
export function fedTotal(prompt, steps, cache) {
  if (steps <= 0) return 0;
  return cache ? prompt + (steps - 1) : steps * prompt + (steps * (steps - 1)) / 2;
}

/** The counter of the piece at step `steps` of `generated`: what each setting fed in total, the feed at the latest step and the ratio. */
export function counter(prompt, generated, steps) {
  const on = fedTotal(prompt, steps, true);
  const off = fedTotal(prompt, steps, false);
  return {
    steps,
    on,
    off,
    ratio: on > 0 ? off / on : null,
    latestOn: steps > 0 ? fedAt(prompt, steps - 1, true) : 0,
    latestOff: steps > 0 ? fedAt(prompt, steps - 1, false) : 0,
    attention: attentionWork(prompt, generated)
  };
}

/** The cells of the picture of one text: which of up to 64 cells have a loss. Illustrative: masked cells are spread evenly (BERT picks them at random), the prefix is the first half. */
export function strip(n, objective, rate) {
  const m = Math.min(n, 64);
  const cells = new Array(m).fill(false);
  if (objective === 'causal') for (let i = 0; i < m - 1; i += 1) cells[i + 1] = true;
  if (objective === 'prefix') for (let i = Math.floor(m / 2); i < m; i += 1) cells[i] = true;
  if (objective === 'masked') {
    const k = pyRound(rate * m);
    for (let j = 0; j < k; j += 1) cells[Math.min(m - 1, Math.floor(((j + 0.5) * m) / k))] = true;
  }
  return cells;
}
