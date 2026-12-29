// Lesson 03 of the embeddings track: the worked example of Section 3 and the first program of Section 4 written out in JavaScript. One query and four documents are scored by three metrics, which
// can give three different orders; after dividing every vector by its length they give one. The threshold table of Part 2 (cosine, cosine distance, L2 distance for unit vectors) is here too.

import { dot, l2, norm, unit } from './genaiEmbMath.js';

export const QUERY = [1.0, 0.2];
/** The four documents of the worked example. */
export const DOCS = [
  { id: 'A', v: [4.0, 0.8] },
  { id: 'B', v: [0.9, 0.2] },
  { id: 'C', v: [2.0, 1.5] },
  { id: 'D', v: [0.3, 0.9] }
];
/** The lab's "change one thing": document B with about half the length. */
export const LAB_B = [0.5, 0.1];
/** The cosine thresholds Part 2 prints. */
export const THRESHOLDS = [0.95, 0.9, 0.85, 0.8, 0.7, 0.5, 0.0];

export { dot, l2, norm, unit };
/** Cosine; a vector of length 0 has no direction, so the toy gives it 0 instead of NaN. */
export const cos = (a, b) => (norm(a) === 0 || norm(b) === 0 ? 0 : dot(a, b) / (norm(a) * norm(b)));

/** The table of the program: one row per document with its length, dot product, cosine and L2 distance to the query, and the three rankings (dot and cosine largest first, L2 smallest first; ties keep the order of the list). */
export function score(query, docs, normalise = false) {
  const q = normalise ? unit(query) : query;
  const rows = docs.map(({ id, v }) => {
    const w = normalise ? unit(v) : v;
    return { id, v: w, norm: norm(w), dot: dot(q, w), cos: cos(q, w), l2: l2(q, w) };
  });
  const order = (key, sign) => rows.slice().sort((a, b) => sign * (a[key] - b[key])).map((r) => r.id);
  return { query: q, rows, rankings: { dot: order('dot', -1), cosine: order('cos', -1), l2: order('l2', 1) } };
}

/** True when the three metrics give the same order. */
export const agree = ({ dot: a, cosine: b, l2: c }) => a.join() === b.join() && b.join() === c.join();

/** One line of the conversion table for unit vectors: cosine t is the cosine distance 1 - t and the L2 distance sqrt(2 - 2t); an L2 limit with the same number t admits every cosine from 1 - t^2 / 2 up. */
export const convert = (t) => ({ cosine: t, distance: 1 - t, l2: Math.sqrt(2 - 2 * t), admitted: 1 - (t * t) / 2 });
