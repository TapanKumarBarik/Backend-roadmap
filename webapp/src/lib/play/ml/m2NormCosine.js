/** The maths of the norm-and-cosine lab: one query vector, three candidates (two fixed, one set by an angle and a length), and the ways to rank them. */

export const QUERY = [4, 3];
export const FIXED = [
  { id: 'A', v: [8, 6] }, // the query's direction, twice as long
  { id: 'B', v: [4, 2] } // a different direction, close by
];

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
export const l2 = (a) => Math.hypot(a[0], a[1]);
export const l1 = (a) => Math.abs(a[0]) + Math.abs(a[1]);
export const linf = (a) => Math.max(Math.abs(a[0]), Math.abs(a[1]));
export const minus = (a, b) => [a[0] - b[0], a[1] - b[1]];

/** Cosine with the guard of the lesson: a vector of length 0 has no direction, and scores 0 instead of NaN. */
export function cosine(a, b, eps = 1e-12) {
  return dot(a, b) / (Math.max(l2(a), eps) * Math.max(l2(b), eps));
}

export function angleDegrees(a, b) {
  return (Math.acos(Math.max(-1, Math.min(1, cosine(a, b)))) * 180) / Math.PI;
}

/** The candidate set by an angle (degrees, counter-clockwise from the x axis) and a length. */
export function fromPolar(angle, length) {
  const t = (angle * Math.PI) / 180;
  return [length * Math.cos(t), length * Math.sin(t)];
}

export function measures(q, v) {
  const d = minus(q, v);
  return { dot: dot(q, v), cosine: cosine(q, v), angle: angleDegrees(q, v), l2: l2(d), l1: l1(d), linf: linf(d) };
}

/** The candidates' ids, nearest first, by one rule: 'euclid' (smallest L2 distance), 'cosine' (largest cosine) or 'dot' (largest dot product). */
export function ranking(q, candidates, rule) {
  const score = (c) => {
    const m = measures(q, c.v);
    return rule === 'euclid' ? m.l2 : rule === 'cosine' ? -m.cosine : -m.dot;
  };
  return [...candidates].sort((x, y) => score(x) - score(y)).map((c) => c.id);
}
