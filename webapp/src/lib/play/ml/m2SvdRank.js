/** The maths of the SVD rank lab: an 8 by 8 digit image, image = U diag(s) V^T, and its rank-k copy, the sum of the first k terms s_i u_i v_i^T (Eckart-Young: the best rank-k copy). */
import { DIGITS } from './m2SvdDigits.js';

export { DIGITS };
export const SIZE = 8;
export const FULL = SIZE * SIZE;

/** The numbers a rank-k copy stores: k columns of U, k rows of V^T and k singular values. */
export const stored = (k) => k * (2 * SIZE + 1);

/** The rank-k copy of digit d, as an 8 by 8 array. */
export function reconstruct(d, k) {
  const out = Array.from({ length: SIZE }, () => new Array(SIZE).fill(0));
  for (let i = 0; i < k; i++) {
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) out[r][c] += d.s[i] * d.u[r][i] * d.vt[i][c];
    }
  }
  return out;
}

const sq = (x) => x * x;

/** The share of the squared size of the image (the sum of squared singular values) that the first k terms keep. */
export function energy(d, k) {
  const total = d.s.reduce((a, v) => a + sq(v), 0);
  return d.s.slice(0, k).reduce((a, v) => a + sq(v), 0) / total;
}

/** The size of the error divided by the size of the image, in the Frobenius norm: the square root of the energy that was dropped. */
export const relativeError = (d, k) => Math.sqrt(Math.max(0, 1 - energy(d, k)));

/** The measured error of the actual rank-k copy, to check against the formula. */
export function measuredError(d, k) {
  const approx = reconstruct(d, k);
  let num = 0;
  let den = 0;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      num += sq(d.image[r][c] - approx[r][c]);
      den += sq(d.image[r][c]);
    }
  }
  return Math.sqrt(num / den);
}
