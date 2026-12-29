// Lesson 10 of the Prompt Engineering track: Programs 1 and 2 in JavaScript. A chain of k stages; each stage is right with probability p. A gate after a stage notices a wrong output with probability d and then
// retries that stage, at most R times. `runChain` and `simulate` are Program 1 written out with CPython's random.Random (genaiPyRandom.js), so the same seed gives the lesson's printed cells to the digit.
// `transcript` and `pruned` are Program 2's input-token sums, with the lesson's made-up sizes.
import { pyRandom } from './genaiPyRandom.js';

/** Program 1's N: simulated runs per cell. */
export const N = 40000;
/** Program 2's made-up sizes: instructions + task per stage, one stage's output, the pruned state passed on. */
export const BASE = 400;
export const OUT = 300;
export const STATE = 60;
/** The gate of the lesson's "gated" column: p = 0.90, d = 0.9, R = 2. */
export const LESSON_GATE = { p: 0.9, d: 0.9, r: 2 };
export const LESSON_K = [1, 2, 4, 6, 8];

/** Program 1's run_chain(rng, k, p, d, R): returns whether every stage was right and how many model calls were made. A wrong output the gate misses moves on wrong and spoils the chain;
 *  a stage whose retries are all noticed-but-wrong stops it. Note that, as in the lesson, the gate's draw is made even when d = 0. */
export function runChain(rng, k, p, d = 0, r = 0) {
  let calls = 0;
  for (let s = 0; s < k; s += 1) {
    let ok = false;
    for (let attempt = 0; attempt <= r; attempt += 1) {
      calls += 1;
      if (rng.random() < p) { ok = true; break; }
      if (rng.random() >= d) break;
    }
    if (!ok) return { ok: false, calls };
  }
  return { ok: true, calls };
}

/** N runs from random.Random(seed): the share that finished right and the mean number of calls per run. */
export function simulate(k, p, d = 0, r = 0, n = N, seed = 0) {
  const rng = pyRandom(seed);
  let good = 0;
  let calls = 0;
  for (let i = 0; i < n; i += 1) {
    const res = runChain(rng, k, p, d, r);
    if (res.ok) good += 1;
    calls += res.calls;
  }
  return { success: good / n, calls: calls / n };
}

/** The chance that one stage is right once the gate retries: p x (1 + (1 - p) d + ((1 - p) d)^2 + ...) up to R retries. */
export function perStage(p, d, r) {
  let sum = 0;
  for (let i = 0; i <= r; i += 1) sum += ((1 - p) * d) ** i;
  return p * sum;
}

/** The closed forms: p^k with no gate, and (per-stage chance)^k with the gate. */
export const plain = (k, p) => p ** k;
export const gated = (k, p, d, r) => perStage(p, d, r) ** k;

/** Program 2: the input tokens of a k-stage chain whose every stage re-reads all earlier outputs, against one that passes on a small typed state. */
export const transcript = (k) => { let t = 0; for (let j = 0; j < k; j += 1) t += BASE + OUT * j; return t; };
export const pruned = (k) => { let t = 0; for (let j = 0; j < k; j += 1) t += BASE + (j ? STATE : 0); return t; };
/** The closed form of the transcript sum: BASE x k + OUT x k (k - 1) / 2. */
export const transcriptClosed = (k) => BASE * k + (OUT * k * (k - 1)) / 2;

/** Program 1's printed table: for k = 1, 2, 4, 6, 8, in percent: p = 0.95 simulated and p^k, p = 0.90 simulated and p^k, gated simulated and formula, and the mean calls of the gated run. */
export const PRINTED_1 = [
  { k: 1, a: 95.1, ak: 95.0, b: 90.0, bk: 90.0, gated: 98.9, formula: 98.8, calls: 1.10 },
  { k: 2, a: 90.3, ak: 90.2, b: 81.0, bk: 81.0, gated: 97.7, formula: 97.7, calls: 2.18 },
  { k: 4, a: 81.4, ak: 81.5, b: 65.4, bk: 65.6, gated: 95.3, formula: 95.4, calls: 4.32 },
  { k: 6, a: 73.5, ak: 73.5, b: 52.9, bk: 53.1, gated: 93.0, formula: 93.2, calls: 6.40 },
  { k: 8, a: 66.4, ak: 66.3, b: 42.9, bk: 43.0, gated: 90.8, formula: 91.0, calls: 8.42 }
];
/** Program 2's printed table: stages, transcript tokens, pruned tokens, ratio. */
export const PRINTED_2 = [
  { k: 1, t: 400, p: 400, ratio: 1.0 },
  { k: 2, t: 1100, p: 860, ratio: 1.28 },
  { k: 3, t: 2100, p: 1320, ratio: 1.59 },
  { k: 4, t: 3400, p: 1780, ratio: 1.91 },
  { k: 6, t: 6900, p: 2700, ratio: 2.56 },
  { k: 8, t: 11600, p: 3620, ratio: 3.2 }
];
