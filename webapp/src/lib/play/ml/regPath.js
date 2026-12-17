// The arithmetic of the ridge-and-lasso path lab (lib/play/widgets/regPathLab.js), kept apart from the page so a test can check it in plain Node.
// The model is the elastic net of scikit-learn: minimise 1/(2n) |y - b - Xw|^2 + lambda * (rho |w|_1 + (1 - rho)/2 |w|_2^2). rho = 1 is the lasso, rho = 0 ridge
// (scikit-learn's Ridge has alpha = n * lambda). Everything is computed from X'X, X'y and the sums of the table and of each cross-validation fold (regPathData.js).
import { FOLDS, NAMES, TOTAL } from './regPathData.js';

export { NAMES };
export const P = NAMES.length;
export const GRID = Array.from({ length: 51 }, (_, i) => 10 ** (-3 + i * 0.1)); // lambda from 0.001 to 100, ten steps per power of ten
export const RHOS = { ridge: 0, mixed: 0.5, lasso: 1 };

const soft = (z, t) => (z > t ? z - t : z < -t ? z + t : 0);
const sub = (a, b) => ({
  n: a.n - b.n,
  sx: a.sx.map((v, i) => v - b.sx[i]),
  sy: a.sy - b.sy,
  sxx: a.sxx.map((v, i) => v - b.sxx[i]),
  sxy: a.sxy.map((v, i) => v - b.sxy[i]),
  syy: a.syy - b.syy
});

/** Centred second moments of a set of rows: the covariance matrix C, the covariances with y, and the means. */
export function moments(st) {
  const mean = st.sx.map((v) => v / st.n);
  const my = st.sy / st.n;
  const C = Array.from({ length: P }, (_, i) => Array.from({ length: P }, (_, j) => st.sxx[i * P + j] / st.n - mean[i] * mean[j]));
  const c = st.sxy.map((v, i) => v / st.n - mean[i] * my);
  return { C, c, mean, my };
}

/** Coordinate descent on the centred problem. Returns the weights (all of them, zeros included). */
export function fit(mom, lambda, rho) {
  const { C, c } = mom;
  const w = new Array(P).fill(0);
  const l1 = lambda * rho;
  const l2 = lambda * (1 - rho);
  for (let sweep = 0; sweep < 20000; sweep++) {
    let change = 0;
    for (let j = 0; j < P; j++) {
      let z = c[j];
      for (let k = 0; k < P; k++) if (k !== j) z -= C[j][k] * w[k];
      const next = soft(z, l1) / (C[j][j] + l2);
      change = Math.max(change, Math.abs(next - w[j]));
      w[j] = next;
    }
    if (change < 1e-12) break;
  }
  return w;
}

export const intercept = (mom, w) => mom.my - mom.mean.reduce((a, m, i) => a + m * w[i], 0);

/** Mean squared error of the model (b, w) on the rows summarised by `st`. */
export function mse(st, w, b) {
  let quad = 0;
  let lin = 0;
  let lsum = 0;
  for (let i = 0; i < P; i++) {
    lin += w[i] * st.sxy[i];
    lsum += w[i] * st.sx[i];
    for (let j = 0; j < P; j++) quad += w[i] * w[j] * st.sxx[i * P + j];
  }
  return (st.syy + quad + st.n * b * b - 2 * lin - 2 * b * st.sy + 2 * b * lsum) / st.n;
}

const total = moments(TOTAL);
const folds = FOLDS.map((f) => ({ val: f, mom: moments(sub(TOTAL, f)) }));

/** The cross-validated root-mean-square error of one setting, and the standard error of the fold errors for the one-standard-error rule. */
export function cross(lambda, rho) {
  const errs = folds.map(({ val, mom }) => {
    const w = fit(mom, lambda, rho);
    return mse(val, w, intercept(mom, w));
  });
  const mean = errs.reduce((a, v) => a + v, 0) / errs.length;
  const sd = Math.sqrt(errs.reduce((a, v) => a + (v - mean) ** 2, 0) / errs.length);
  return { rmse: Math.sqrt(mean), mean, se: sd / Math.sqrt(errs.length) };
}

/** Effective degrees of freedom: tr(C_AA (C_AA + lambda (1 - rho) I)^-1) over the active set A (the lasso's count of non-zero weights, ridge's trace formula). */
export function dof(w, lambda, rho) {
  const A = w.map((v, i) => i).filter((i) => Math.abs(w[i]) > 1e-12);
  if (!A.length) return 0;
  const l2 = lambda * (1 - rho);
  if (l2 === 0) return A.length;
  const m = A.map((i) => A.map((j) => total.C[i][j] + (i === j ? l2 : 0)));
  // tr(C (C + l2 I)^-1) = |A| - l2 tr((C + l2 I)^-1); invert by Gauss-Jordan
  const n = A.length;
  const aug = m.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let k = 0; k < n; k++) {
    let piv = k;
    for (let r = k + 1; r < n; r++) if (Math.abs(aug[r][k]) > Math.abs(aug[piv][k])) piv = r;
    [aug[k], aug[piv]] = [aug[piv], aug[k]];
    const d = aug[k][k];
    aug[k] = aug[k].map((v) => v / d);
    for (let r = 0; r < n; r++) {
      if (r === k) continue;
      const f = aug[r][k];
      aug[r] = aug[r].map((v, i) => v - f * aug[k][i]);
    }
  }
  let trace = 0;
  for (let i = 0; i < n; i++) trace += aug[i][n + i];
  return n - l2 * trace;
}

/** Everything the lab shows for one setting. */
export function evaluate(lambda, rho) {
  const w = fit(total, lambda, rho);
  const b = intercept(total, w);
  return {
    w,
    b,
    nonzero: w.filter((v) => Math.abs(v) > 1e-9).length,
    l1: w.reduce((a, v) => a + Math.abs(v), 0),
    dof: dof(w, lambda, rho),
    trainRmse: Math.sqrt(mse(TOTAL, w, b)),
    cv: cross(lambda, rho)
  };
}

/** The cross-validation curve over the grid for one mixing, with the best point and the largest lambda within one standard error of it. */
export function curve(rho) {
  const points = GRID.map((lambda) => cross(lambda, rho));
  let best = 0;
  points.forEach((p, i) => { if (p.mean < points[best].mean) best = i; });
  let simplest = best;
  for (let i = points.length - 1; i >= 0; i--) if (points[i].mean <= points[best].mean + points[best].se) { simplest = i; break; }
  return { points, best, simplest };
}
