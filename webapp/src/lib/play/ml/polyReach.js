// The arithmetic of the polynomial-reach lab (lib/play/widgets/polyReachLab.js), kept apart from the page so a test can check it in plain Node:
// least-squares polynomials through a singular value decomposition, the way numpy.linalg.lstsq does it, on the 392 cars of the UCI Auto MPG table.
import { HP, MPG } from './autoMpgData.js';

export const BASES = ['raw', 'scaled', 'legendre'];
export const HP_MIN = 46;
export const HP_MAX = 230;
export const DEGREE_MAX = 12;
export const EPS = 2.220446049250313e-16;

/** Horsepower mapped linearly onto [-1, 1] (46 hp is -1, 230 hp is +1), whatever the training range is. */
export const toUnit = (hp) => (2 * (hp - HP_MIN)) / (HP_MAX - HP_MIN) - 1;

/** One row of the design matrix: powers of horsepower as measured, powers of t in [-1, 1], or Legendre polynomials of t. */
export function row(hp, degree, basis) {
  const out = new Array(degree + 1);
  if (basis === 'raw') {
    out[0] = 1;
    for (let j = 1; j <= degree; j++) out[j] = out[j - 1] * hp;
    return out;
  }
  const t = toUnit(hp);
  out[0] = 1;
  if (basis === 'scaled') {
    for (let j = 1; j <= degree; j++) out[j] = out[j - 1] * t;
    return out;
  }
  if (degree >= 1) out[1] = t;
  for (let j = 2; j <= degree; j++) out[j] = ((2 * j - 1) * t * out[j - 1] - (j - 1) * out[j - 2]) / j;
  return out;
}

/**
 * Singular values and right singular vectors of an m by n matrix (rows given as arrays) by one-sided Jacobi rotations. Returns { s, V, U } with U's columns
 * scaled to unit length (zero columns where a singular value is zero), and s sorted from large to small.
 */
export function svd(rows) {
  const m = rows.length;
  const n = rows[0].length;
  const cols = Array.from({ length: n }, (_, j) => Float64Array.from(rows, (r) => r[j]));
  const V = Array.from({ length: n }, (_, i) => Float64Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 60; sweep++) {
    let rotated = false;
    for (let p = 0; p < n - 1; p++) {
      for (let q = p + 1; q < n; q++) {
        let a = 0;
        let b = 0;
        let c = 0;
        for (let i = 0; i < m; i++) { a += cols[p][i] * cols[p][i]; b += cols[q][i] * cols[q][i]; c += cols[p][i] * cols[q][i]; }
        if (c === 0 || Math.abs(c) <= 1e-15 * Math.sqrt(a * b)) continue;
        rotated = true;
        const zeta = (b - a) / (2 * c);
        const t = Math.sign(zeta || 1) / (Math.abs(zeta) + Math.sqrt(1 + zeta * zeta));
        const cs = 1 / Math.sqrt(1 + t * t);
        const sn = cs * t;
        for (let i = 0; i < m; i++) { const x = cols[p][i]; const y = cols[q][i]; cols[p][i] = cs * x - sn * y; cols[q][i] = sn * x + cs * y; }
        for (let i = 0; i < n; i++) { const x = V[i][p]; const y = V[i][q]; V[i][p] = cs * x - sn * y; V[i][q] = sn * x + cs * y; }
      }
    }
    if (!rotated) break;
  }
  const norms = cols.map((c) => Math.sqrt(c.reduce((acc, v) => acc + v * v, 0)));
  const order = norms.map((_, j) => j).sort((x, y) => norms[y] - norms[x]);
  return {
    s: order.map((j) => norms[j]),
    V: V.map((r) => order.map((j) => r[j])),
    U: order.map((j) => (norms[j] > 0 ? Array.from(cols[j], (v) => v / norms[j]) : new Array(m).fill(0)))
  };
}

/** Least squares by the SVD with numpy's default cutoff: singular values below eps * max(m, n) * largest are treated as zero. Returns { w, rank, cond }. */
export function lstsq(rows, y) {
  const m = rows.length;
  const n = rows[0].length;
  const { s, V, U } = svd(rows);
  const cutoff = EPS * Math.max(m, n) * s[0];
  const w = new Array(n).fill(0);
  let rank = 0;
  for (let k = 0; k < n; k++) {
    if (s[k] <= cutoff) continue;
    rank++;
    const coef = U[k].reduce((acc, v, i) => acc + v * y[i], 0) / s[k];
    for (let i = 0; i < n; i++) w[i] += V[i][k] * coef;
  }
  return { w, rank, cond: s[n - 1] > 0 ? s[0] / s[n - 1] : Infinity };
}

/** Prediction of a fitted polynomial at one horsepower. */
export const predict = (fit, hp, degree, basis) => row(hp, degree, basis).reduce((acc, v, j) => acc + v * fit.w[j], 0);

const rmse = (idx, fit, degree, basis) => Math.sqrt(idx.reduce((acc, i) => acc + (predict(fit, HP[i], degree, basis) - MPG[i]) ** 2, 0) / idx.length);

/** Fit on the cars with at most `cut` horsepower; judge on the rest. With a cut of 230 or more every car is a training car and `held` is empty. */
export function evaluate(degree, basis, cut) {
  const train = [];
  const held = [];
  HP.forEach((hp, i) => (hp <= cut ? train : held).push(i));
  const fit = lstsq(train.map((i) => row(HP[i], degree, basis)), train.map((i) => MPG[i]));
  return {
    fit,
    train: train.length,
    held: held.length,
    trainError: rmse(train, fit, degree, basis),
    heldError: held.length ? rmse(held, fit, degree, basis) : null,
    at230: predict(fit, 230, degree, basis)
  };
}
