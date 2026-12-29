// Lesson 13 of the embeddings track: the toy index of Section 4 written out in JavaScript (CPython's random.seed(13), gauss, choice and sample are reproduced, see genaiPyRandom.js). 2,000 unit
// vectors in 16 dimensions come in 30 loose clusters; 30 random data points are the centres of 30 lists; a query probes the lists whose centres are nearest to it and scores only the vectors in them.
// The piece steps through the probes of one query and shows the mean recall@10 of all 50 queries at each nprobe.
import { pyRandom } from './genaiPyRandom.js';
import { dot, unit } from './genaiEmbMath.js';

export const DIM = 16;
export const CLUSTERS = 30;
export const N = 2000;
export const NQ = 50;
export const K = 10;
export const LISTS = 30;
/** The nprobe values the lesson prints. */
export const NPROBES = [1, 2, 4, 8];

const bitLength = (n) => n.toString(2).length;
/** random._randbelow for n > 0: draw k = bit_length(n) bits and try again while the number is not below n. */
function randbelow(rng, n) {
  const k = bitLength(n);
  let r;
  do r = rng.uint32() >>> (32 - k); while (r >= n);
  return r;
}

/** random.sample(range(n), k) for the case the lesson meets (n much larger than k, so CPython picks by trying indices and skipping the taken ones). */
function sampleRange(rng, n, k) {
  const taken = new Set();
  const out = [];
  for (let i = 0; i < k; i += 1) {
    let j = randbelow(rng, n);
    while (taken.has(j)) j = randbelow(rng, n);
    taken.add(j);
    out.push(j);
  }
  return out;
}

let cache = null;

/** Builds the data in the order of the program: the centres of the clusters, the 2,000 vectors, the 50 queries, then the 30 list centres; fills the lists and finds each query's exact top 10. Computed once. */
export function build() {
  if (cache) return cache;
  const rng = pyRandom(13);
  const centres = Array.from({ length: CLUSTERS }, () => unit(Array.from({ length: DIM }, () => rng.gauss(0, 1))));
  const sample = () => { const c = centres[randbelow(rng, CLUSTERS)]; return unit(c.map((x) => x + rng.gauss(0, 0.35))); };
  const data = Array.from({ length: N }, sample);
  const queries = Array.from({ length: NQ }, sample);
  const cent = sampleRange(rng, N, LISTS);
  const lists = new Map(cent.map((c) => [c, []]));
  const listOf = new Array(N);
  data.forEach((v, i) => {
    let best = cent[0];
    let top = dot(v, data[best]);
    for (const c of cent) { const s = dot(v, data[c]); if (s > top) { top = s; best = c; } }
    lists.get(best).push(i);
    listOf[i] = best;
  });
  const byScore = (scores, ids) => ids.slice().sort((a, b) => scores[b] - scores[a]);
  const per = queries.map((q) => {
    const exact = byScore(data.map((v) => dot(q, v)), Array.from({ length: N }, (_, i) => i)).slice(0, K);
    const order = byScore(Object.fromEntries(cent.map((c) => [c, dot(q, data[c])])), cent);
    return { q, exact, order };
  });
  cache = { data, queries, cent, lists, listOf, per };
  return cache;
}

/** Probe number `nprobe` (1-based) for query `qi`: the list probed, its size, how many of the query's exact top 10 live in it, and the totals so far. */
export function probes(qi) {
  const { lists, listOf, per } = build();
  const { exact, order } = per[qi];
  let hits = 0;
  let scored = LISTS; // the 30 comparisons with the list centres that pick the lists
  return order.map((centre, i) => {
    const size = lists.get(centre).length;
    const found = exact.filter((id) => listOf[id] === centre).length;
    hits += found;
    scored += size;
    return { probe: i + 1, centre, size, found, hits, scored, recall: hits / K };
  });
}

/** What the 50 queries average at one nprobe: the mean recall@10, the mean vectors scored (30 centre comparisons included) and that as a share of the 2,000 an exact scan scores. */
export function meanAt(nprobe) {
  let recall = 0;
  let scored = 0;
  for (let qi = 0; qi < NQ; qi += 1) { const p = probes(qi)[nprobe - 1]; recall += p.recall; scored += p.scored; }
  return { nprobe, recall: recall / NQ, scored: scored / NQ, share: scored / NQ / N };
}

/** The smallest and the largest list. */
export function listSizes() {
  const sizes = [...build().lists.values()].map((l) => l.length);
  return { min: Math.min(...sizes), max: Math.max(...sizes) };
}
