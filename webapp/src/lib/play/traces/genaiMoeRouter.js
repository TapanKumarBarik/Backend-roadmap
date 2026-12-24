// The counting of lesson 12 of the landmark-models track (Mixture of Experts: the core idea): the tiny layer of Section 4 (d_model 8, d_ff 16, biases, experts and a router), the real
// Mixtral count of "Going deeper" (and of lesson 14, Step 2, which changes the number of experts and k), the gate of one token (softmax over the k chosen scores only), and the
// unevenness of an untrained random router of lab Step 2. `lessonLayer()` repeats the program of Section 4 step for step with CPython's own random numbers (random.Random(0)), so the
// six tokens' router scores are the ones that program computed; `routerTally(seed, tokens)` repeats lab Step 2.
import { pyRandom } from './genaiPyRandom.js';

export const D_MODEL = 8;
export const D_FF = 16;
export const EXPERT_CHOICES = [2, 4, 8];
export const TALLY_SEEDS = [0, 1, 2, 3, 4, 5];
export const TALLY_SIZES = [6, 600];

/** One feed-forward block with biases: d_model to d_ff, then d_ff to d_model. */
export function ffnParams(dModel = D_MODEL, dFf = D_FF) {
  return (dModel * dFf + dFf) + (dFf * dModel + dModel);
}

/** The router: one linear layer with a bias (no router at all for a single expert). */
export function routerParams(dModel, experts) {
  return experts > 1 ? dModel * experts + experts : 0;
}

/** Section 4 and lab Step 1: total and active numbers of the tiny layer, and the expert runs for `tokens` tokens against an ensemble that runs every expert. */
export function tinyCounts(experts, topK, tokens = 6) {
  const dense = ffnParams();
  const router = routerParams(D_MODEL, experts);
  const total = experts * dense + router;
  const active = topK * dense + router;
  return { experts, topK, dense, router, total, active, totalX: total / dense, activeX: active / dense, share: active / total, runs: tokens * topK, ensembleRuns: tokens * experts };
}

/** Lab Step 1 of lesson 12: the rows the lesson prints (experts 1, 4, 8, 64 with top-1 and top-2; one expert has no top-2). */
export function tinyTable() {
  const rows = [];
  for (const e of [1, 4, 8, 64]) for (const k of (e === 1 ? [1] : [1, 2])) rows.push(tinyCounts(e, k));
  return rows;
}

export const MIXTRAL = { hidden: 4096, ffn: 14336, layers: 32, heads: 32, kvHeads: 8, vocab: 32000 };
const FILES_BYTES = 93_405_585_408; // metadata.total_size of mistralai/Mixtral-8x7B-v0.1's model.safetensors.index.json, as the lesson prints it

/** "Going deeper" and lesson 14 Step 2: Mixtral 8x7B's widths with a chosen number of experts and top-k (SwiGLU experts without biases, untied embeddings). */
export function mixtralCounts(experts, topK, base = MIXTRAL) {
  const { hidden, ffn, layers, heads, kvHeads, vocab } = base;
  const head = hidden / heads;
  const attention = 2 * hidden * hidden + 2 * hidden * kvHeads * head;
  const expert = 3 * hidden * ffn;
  const router = hidden * experts;
  const norms = 2 * hidden;
  const shared = attention + router + norms;
  const embed = 2 * vocab * hidden + hidden;
  const total = layers * (shared + experts * expert) + embed;
  const active = layers * (shared + topK * expert) + embed;
  return {
    experts, topK, expert, allExperts: experts * expert, total, active, bf16Bytes: total * 2, share: active / total,
    expertShare: (layers * experts * expert) / total, gb: total * 2 / 1e9, gib: total * 2 / 2 ** 30, activeGb: active * 2 / 1e9, activeGib: active * 2 / 2 ** 30,
    matchesFiles: experts === 8 ? total * 2 - FILES_BYTES : null
  };
}

/** The gate of one token: the k highest scores (ties go to the lower number, as Python's stable sort does), a softmax over those k alone, and zero for every other expert. */
export function gate(scores, topK) {
  const order = scores.map((_, e) => e).sort((a, b) => scores[b] - scores[a] || a - b);
  const chosen = order.slice(0, topK);
  const top = scores[chosen[0]];
  const exps = chosen.map((e) => Math.exp(scores[e] - top));
  let z = 0;
  for (const v of exps) z += v;
  const weights = scores.map(() => 0);
  chosen.forEach((e, i) => { weights[e] = exps[i] / z; });
  return { chosen, weights, picked: scores.map((_, e) => chosen.includes(e)) };
}

/** Section 4's program with random.Random(0): 4 experts of random numbers (drawn but only their count matters here), a router, 6 tokens; the six tokens' scores and the top-1/top-2 tally. */
export function lessonLayer() {
  const rng = pyRandom(0);
  const experts = 4;
  for (let e = 0; e < experts; e += 1) for (let i = 0; i < 2 * D_MODEL * D_FF; i += 1) rng.gauss(0, 0.5); // w1 and w2 of every expert
  const router = Array.from({ length: D_MODEL }, () => Array.from({ length: experts }, () => rng.gauss(0, 1)));
  const tokens = Array.from({ length: 6 }, () => Array.from({ length: D_MODEL }, () => rng.gauss(0, 1)));
  const scores = tokens.map((x) => Array.from({ length: experts }, (_, e) => { let s = 0; for (let i = 0; i < D_MODEL; i += 1) s += x[i] * router[i][e]; return s; }));
  const tallies = {};
  for (const k of [1, 2]) {
    const tally = new Array(experts).fill(0);
    for (const row of scores) for (const e of gate(row, k).chosen) tally[e] += 1;
    tallies[k] = { runs: tally.reduce((a, b) => a + b, 0), tally };
  }
  return { scores, tallies, token0: gate(scores[0], 2) };
}

/** Lab Step 2: an untrained random router of 4 experts, `tokens` tokens, top-1. Returns the tokens each expert got, how many experts were idle and the busiest expert's count. */
export function routerTally(seed, tokens) {
  const experts = 4;
  const rng = pyRandom(seed);
  const w = Array.from({ length: D_MODEL }, () => Array.from({ length: experts }, () => rng.gauss(0, 1)));
  const counts = new Array(experts).fill(0);
  for (let t = 0; t < tokens; t += 1) {
    const x = Array.from({ length: D_MODEL }, () => rng.gauss(0, 1));
    let best = 0;
    let bestScore = -Infinity;
    for (let e = 0; e < experts; e += 1) {
      let s = 0;
      for (let i = 0; i < D_MODEL; i += 1) s += x[i] * w[i][e];
      if (s > bestScore) { bestScore = s; best = e; }
    }
    counts[best] += 1;
  }
  return { seed, tokens, counts, idle: counts.filter((c) => c === 0).length, busiest: Math.max(...counts), even: tokens / experts };
}

/** All six seeds at one token count: the lesson prints them for 6 tokens, and seeds 0 to 2 for 600. */
export function tallyTable(tokens) {
  return TALLY_SEEDS.map((seed) => routerTally(seed, tokens));
}
