// Lesson 12 of the Retrieval-Augmented Generation track: Program 1's six retrieval metrics (hit rate, recall, precision, reciprocal rank, average precision, nDCG in three conventions) on the constructed
// query with graded labels, and the slice gate on constructed counts. The metrics are the lesson's functions, ported line for line; every number is computed here.

/** The five documents of the lesson's constructed query. */
export const DOCS = ['d1', 'd2', 'd4', 'd7', 'd9'];
/** 3 = answers the question, 2 = supports it, 1 = mentions the entity, 0 = not relevant. */
export const GRADES = { d1: 3, d2: 0, d4: 2, d7: 1, d9: 0 };
export const RUN_A = ['d4', 'd9', 'd1', 'd2', 'd7'];
export const RUN_B = ['d1', 'd9', 'd4', 'd7', 'd2'];

const grade = (rel, d) => rel[d] || 0;

export const hitRate = (ranked, rel, k) => (ranked.slice(0, k).some((d) => grade(rel, d) > 0) ? 1 : 0);

export function recall(ranked, rel, k) {
  const good = Object.keys(rel).filter((d) => rel[d] > 0);
  return good.length ? ranked.slice(0, k).filter((d) => good.includes(d)).length / good.length : 0;
}

export const precision = (ranked, rel, k) => ranked.slice(0, k).filter((d) => grade(rel, d) > 0).length / k;

export function rr(ranked, rel, k) {
  const i = ranked.slice(0, k).findIndex((d) => grade(rel, d) > 0);
  return i < 0 ? 0 : 1 / (i + 1);
}

/** Average precision: the mean of precision at each rank holding a relevant document, divided by min(number relevant, k). */
export function ap(ranked, rel, k) {
  const good = Object.values(rel).filter((g) => g > 0).length;
  let hits = 0;
  let total = 0;
  ranked.slice(0, k).forEach((d, i) => { if (grade(rel, d) > 0) { hits += 1; total += hits / (i + 1); } });
  return good ? total / Math.min(good, k) : 0;
}

export const CONVENTIONS = ['exp', 'linear', 'paper'];

/**
 * The three DCGs that circulate under one name: "paper" (Jarvelin and Kekalainen 2002: gain = grade, divide by log2 of the rank from rank 2 on), "linear" (trec_eval and scikit-learn: gain = grade,
 * divide by log2(rank + 1)) and "exp" (gain = 2^grade - 1, divide by log2(rank + 1), the one the lesson uses from there on).
 */
export function dcg(grades, conv = 'exp') {
  let total = 0;
  grades.forEach((g, i0) => {
    const i = i0 + 1;
    if (conv === 'paper') total += i === 1 ? g : g / Math.log2(i);
    else if (conv === 'linear') total += g / Math.log2(i + 1);
    else total += (2 ** g - 1) / Math.log2(i + 1);
  });
  return total;
}

export const idealGrades = (rel, k) => Object.values(rel).sort((a, b) => b - a).slice(0, k);

export function ndcg(ranked, rel, k, conv = 'exp') {
  const got = dcg(ranked.slice(0, k).map((d) => grade(rel, d)), conv);
  const ideal = dcg(idealGrades(rel, k), conv);
  return ideal ? got / ideal : 0;
}

/** Every metric of one ranked list at cutoff k. */
export function metrics(ranked, rel, k) {
  return { hit: hitRate(ranked, rel, k), recall: recall(ranked, rel, k), precision: precision(ranked, rel, k), rr: rr(ranked, rel, k), ap: ap(ranked, rel, k),
    ndcg: Object.fromEntries(CONVENTIONS.map((c) => [c, ndcg(ranked, rel, k, c)])) };
}

/** The terms of DCG for a list at k: rank, document, grade, gain and the discounted value, as the lesson printed them for run A. */
export function dcgPieces(ranked, rel, k) {
  return ranked.slice(0, k).map((d, i) => { const g = grade(rel, d); return { rank: i + 1, doc: d, grade: g, gain: 2 ** g - 1, value: (2 ** g - 1) / Math.log2(i + 2) }; });
}

/** The slice gate of Program 1: constructed hit@5 counts as (queries, hits before, hits after). */
export const SLICES = { prose: [80, 60, 72], sku: [20, 18, 8] };
export const MAX_DROP = 0.03;

/** Per slice and over all queries: hit rates before and after and the change; the slices that drop by more than MAX_DROP fail the gate. */
export function sliceGate(slices = SLICES, maxDrop = MAX_DROP) {
  const rows = Object.entries(slices).map(([name, [q, b, a]]) => ({ name, queries: q, before: b / q, after: a / q, change: a / q - b / q }));
  const n = rows.reduce((s, r) => s + r.queries, 0);
  const all = { name: 'all', queries: n, before: Object.values(slices).reduce((s, v) => s + v[1], 0) / n, after: Object.values(slices).reduce((s, v) => s + v[2], 0) / n };
  all.change = all.after - all.before;
  const failed = rows.filter((r) => r.change < -maxDrop).map((r) => r.name);
  return { rows, all, failed, pass: failed.length === 0 };
}
