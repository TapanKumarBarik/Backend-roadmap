// The capacity arithmetic and the auxiliary loss of lesson 13 of the landmark-models track (MoE routing and load balancing): Section 3's table of what a capacity factor does to a request,
// lab Step 2's search for the smallest factor that drops under 5% of the tokens, the Switch auxiliary loss N * sum(f_i * P_i), and Section 4's router (random.Random(3), 64 tokens, 4
// experts) before and after 200 steps of training on that loss alone, repeated with CPython's own random numbers so `lessonAux()` prints the lesson's numbers.
import { pyRandom } from './genaiPyRandom.js';

/** The requests of the lesson: Section 3's skewed one, lab Step 2's hot expert, and an even one. All are 64 tokens over 4 experts, top-1. */
export const REQUESTS = {
  even: [16, 16, 16, 16],
  section3: [3, 17, 18, 26],
  hot: [10, 10, 10, 34]
};
export const FACTORS = [1.0, 1.25, 1.5, 2.0];

/** Section 3: each expert has ceil(factor * T / N) slots; a token beyond them is dropped (it skips the layer), and a slot with no token is padding. */
export function capacityFor(counts, factor) {
  const total = counts.reduce((a, b) => a + b, 0);
  const n = counts.length;
  const cap = Math.ceil(factor * total / n);
  let dropped = 0;
  let empty = 0;
  for (const c of counts) { dropped += Math.max(0, c - cap); empty += Math.max(0, cap - c); }
  const slots = cap * n;
  return { factor, total, n, capacity: cap, slots, dropped, empty, droppedShare: total ? dropped / total : 0, emptyShare: slots ? empty / slots : 0, kept: total - dropped };
}

/** Lab Step 2: the smallest factor on the grid 1.00, 1.05 ... 3.00 (step * 0.05, as the lesson computes it) that drops under 5% of the tokens; null if none does. */
export function smallestFactor(counts) {
  for (let step = 20; step <= 60; step += 1) {
    const factor = step * 0.05;
    const r = capacityFor(counts, factor);
    if (r.total && r.dropped / r.total < 0.05) return r;
  }
  return null;
}

/** Switch Equations 4 to 6 without alpha: f_i the fraction of tokens whose top choice is i, P_i the mean router probability of i, loss = N * sum f_i * P_i. */
export function auxLoss(f, P) {
  const n = f.length;
  let s = 0;
  for (let i = 0; i < n; i += 1) s += f[i] * P[i];
  return n * s;
}

/** The counts as fractions f. */
export function fractions(counts) {
  const total = counts.reduce((a, b) => a + b, 0);
  return counts.map((c) => (total ? c / total : 0));
}

/** Three readings of P for a count vector that has no router behind it: P follows f (a router sure of its choices), P even, P all on the experts that got no token (Going deeper). */
export function pFor(counts, mode) {
  const f = fractions(counts);
  const n = counts.length;
  if (mode === 'even') return counts.map(() => 1 / n);
  if (mode === 'idle') {
    const idle = counts.filter((c) => c === 0).length;
    return idle ? counts.map((c) => (c === 0 ? 1 / idle : 0)) : f;
  }
  return f;
}

// ---- Section 4's router: 64 tokens of width 8 over 4 experts, trained on the auxiliary loss alone -----------------------------------------------------------------------------------
const N = 4;
const D = 8;
const T = 64;

function softmax(row) {
  let top = -Infinity;
  for (const v of row) if (v > top) top = v;
  const e = row.map((v) => Math.exp(v - top));
  let s = 0;
  for (const v of e) s += v;
  return e.map((v) => v / s);
}

function route(w, tokens) {
  const probs = tokens.map((x) => softmax(Array.from({ length: N }, (_, e) => { let s = 0; for (let i = 0; i < D; i += 1) s += x[i] * w[i][e]; return s; })));
  const counts = new Array(N).fill(0);
  for (const p of probs) { let best = 0; for (let e = 1; e < N; e += 1) if (p[e] > p[best]) best = e; counts[best] += 1; }
  return { probs, counts };
}

function measure(w, tokens) {
  const { probs, counts } = route(w, tokens);
  const f = counts.map((c) => c / probs.length);
  const P = Array.from({ length: N }, (_, i) => { let s = 0; for (const p of probs) s += p[i]; return s / probs.length; });
  return { counts, f, P, loss: auxLoss(f, P) };
}

let cached = null;
/** Section 4's program: the router before training, and after `steps` (200) steps of gradient descent on the auxiliary loss with f held constant. */
export function lessonAux(steps = 200) {
  if (cached && steps === 200) return cached;
  const rng = pyRandom(3);
  const tokens = Array.from({ length: T }, () => Array.from({ length: D }, () => rng.gauss(0, 1)));
  const w = Array.from({ length: D }, () => Array.from({ length: N }, () => rng.gauss(0, 1)));
  const before = measure(w, tokens);
  const lr = 2.0;
  for (let step = 0; step < steps; step += 1) {
    const { probs, counts } = route(w, tokens);
    const f = counts.map((c) => c / T);
    const grad = Array.from({ length: D }, () => new Array(N).fill(0));
    for (let t = 0; t < T; t += 1) {
      const x = tokens[t];
      const p = probs[t];
      let mix = 0;
      for (let i = 0; i < N; i += 1) mix += f[i] * p[i];
      for (let j = 0; j < N; j += 1) {
        const g = (N / T) * p[j] * (f[j] - mix);
        for (let i = 0; i < D; i += 1) grad[i][j] += x[i] * g;
      }
    }
    for (let i = 0; i < D; i += 1) for (let j = 0; j < N; j += 1) w[i][j] -= lr * grad[i][j];
  }
  const after = measure(w, tokens);
  const result = { before, after, steps };
  if (steps === 200) cached = result;
  return result;
}

/** The loss for a count vector, with the lesson's measured P when the counts are the lesson's own before (9, 21, 24, 10) or after (16, 16, 16, 16) and the chosen reading of P otherwise. */
export function auxFor(counts, mode = 'follows') {
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  if (mode === 'measured') {
    const { before, after } = lessonAux();
    for (const m of [before, after]) if (same(counts, m.counts)) return { loss: m.loss, f: m.f, P: m.P, source: 'measured' };
  }
  const f = fractions(counts);
  const eff = mode === 'measured' ? 'follows' : mode;
  const P = pFor(counts, eff);
  return { loss: auxLoss(f, P), f, P, source: eff };
}

/** Which counts have a P measured by the lesson's router. */
export function hasMeasuredP(counts) {
  const { before, after } = lessonAux();
  return [before, after].some((m) => m.counts.length === counts.length && m.counts.every((v, i) => v === counts[i]));
}
