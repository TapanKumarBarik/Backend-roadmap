// Lesson 07 of the Retrieval-Augmented Generation track: Program 1's constructed scores for the query "ERR_4092 rate limit" over five chunks, merged by reciprocal rank fusion and by a convex
// combination of min-max scores, with and without the stuffed page F. The arithmetic is the lesson's (fusion.py); every number is computed here, none typed in.

/** The constructed scores: chunk A holds the exact code, the embedding likes B, C and D. Insertion order is the lesson's (A to E), which breaks exact ties. */
export const BM25 = { A: 14.0, B: 3.1, C: 3.0, D: 2.9, E: 0.0 };
export const DENSE = { B: 0.71, C: 0.66, D: 0.6, A: 0.55, E: 0.5 };
/** The lesson's outlier: a chunk F with a BM25 score of 40 (a page stuffed with the keyword) that the embedding put at 0.52. */
export const OUTLIER = { id: 'F', bm25: 40.0, dense: 0.52 };

/** The two score lists, with the outlier added at the end when asked. */
export function inputs(withOutlier) {
  return withOutlier ? { bm25: { ...BM25, [OUTLIER.id]: OUTLIER.bm25 }, dense: { ...DENSE, [OUTLIER.id]: OUTLIER.dense } } : { bm25: { ...BM25 }, dense: { ...DENSE } };
}

/** 1 for the highest score. Ties keep the order of the keys (Python's sorted is stable). */
export function ranks(scores) {
  const order = Object.keys(scores).sort((a, b) => scores[b] - scores[a]);
  return Object.fromEntries(order.map((d, i) => [d, i + 1]));
}

/** Rescales a list to 0..1 with its own lowest and highest score. */
export function minmax(scores) {
  const v = Object.values(scores);
  const lo = Math.min(...v);
  const hi = Math.max(...v);
  return Object.fromEntries(Object.entries(scores).map(([d, s]) => [d, hi > lo ? (s - lo) / (hi - lo) : 0]));
}

const best = (scores) => Object.entries(scores).sort((a, b) => b[1] - a[1]).map(([id, score]) => ({ id, score }));

/** Reciprocal rank fusion: 1 / (k + rank in the keyword list) + 1 / (k + rank in the vector list), best first. */
export function rrf(bm25, dense, k) {
  const rb = ranks(bm25);
  const rd = ranks(dense);
  return best(Object.fromEntries(Object.keys(bm25).map((d) => [d, 1 / (k + rb[d]) + 1 / (k + rd[d])])));
}

/** alpha x dense + (1 - alpha) x keyword, each list min-max scaled first, best first. */
export function convex(bm25, dense, alpha) {
  const nb = minmax(bm25);
  const nd = minmax(dense);
  return best(Object.fromEntries(Object.keys(bm25).map((d) => [d, alpha * nd[d] + (1 - alpha) * nb[d]])));
}

/** Everything the piece shows for a setting. */
export function merge(withOutlier, k, alpha) {
  const { bm25, dense } = inputs(withOutlier);
  return { bm25, dense, rb: ranks(bm25), rd: ranks(dense), nb: minmax(bm25), nd: minmax(dense), rrf: rrf(bm25, dense, k), convex: convex(bm25, dense, alpha) };
}
