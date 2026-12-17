/** The maths of the matrix-map lab: a 2 by 2 matrix applied to the unit square and to three real irises (Fisher, 1936: petal length and width in cm). */

/** The first flower of each species: [petal length, petal width]. */
export const FLOWERS = [
  { name: 'setosa', x: [1.4, 0.2] },
  { name: 'versicolor', x: [4.7, 1.4] },
  { name: 'virginica', x: [6.0, 2.5] }
];

/** Matrices as [[a, b], [c, d]]; the columns (a, c) and (b, d) are where e1 and e2 go. */
export const PRESETS = [
  { id: 'identity', m: [[1, 0], [0, 1]] },
  { id: 'lesson', m: [[1, 1], [1, -1]] },
  { id: 'stretch', m: [[1.5, 0], [0, 0.5]] },
  { id: 'rotate', m: [[Math.cos(Math.PI / 6), -Math.sin(Math.PI / 6)], [Math.sin(Math.PI / 6), Math.cos(Math.PI / 6)]] },
  { id: 'shear', m: [[1, 1], [0, 1]] },
  { id: 'project', m: [[0.5, 0.5], [0.5, 0.5]] }
];

export const apply = (m, v) => [m[0][0] * v[0] + m[0][1] * v[1], m[1][0] * v[0] + m[1][1] * v[1]];
export const det = (m) => m[0][0] * m[1][1] - m[0][1] * m[1][0];

/** The two singular values of a 2 by 2 matrix, largest first: the square roots of the eigenvalues of M^T M. */
export function singularValues(m) {
  const [[a, b], [c, d]] = m;
  const p = a * a + b * b + c * c + d * d; // the trace of M^T M
  const q = det(m) ** 2; // the determinant of M^T M
  const disc = Math.sqrt(Math.max(0, (p * p) / 4 - q));
  const hi = p / 2 + disc;
  const lo = Math.max(0, p / 2 - disc);
  return [Math.sqrt(hi), Math.sqrt(lo)];
}

/** Rank 2, 1 or 0, with a tolerance relative to the largest singular value. */
export function rank(m, tol = 1e-9) {
  const [s1, s2] = singularValues(m);
  if (s1 <= tol) return 0;
  return s2 <= tol * Math.max(1, s1) ? 1 : 2;
}

/** The four corners of the unit square after the map, in order, and the largest coordinate that must fit in a picture. */
export function squareImage(m) {
  return [[0, 0], [1, 0], [1, 1], [0, 1]].map((p) => apply(m, p));
}

export function extent(m, withFlowers = false) {
  const pts = [...squareImage(m), [1, 0], [0, 1]];
  if (withFlowers) pts.push(...FLOWERS.map((f) => apply(m, f.x)), ...FLOWERS.map((f) => f.x));
  const biggest = Math.max(...pts.flat().map(Math.abs), 1);
  return Math.max(2, Math.ceil(biggest));
}

/** One sentence about what the matrix does to areas and to directions. */
export function verdict(m) {
  const r = rank(m);
  if (r === 0) return 'zero';
  if (r === 1) return 'flat';
  return det(m) < 0 ? 'flips' : 'keeps';
}
