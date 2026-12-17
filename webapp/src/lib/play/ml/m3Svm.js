// A linear support vector machine solved in the dual by sequential minimal optimisation with the most-violating pair (the working-set rule of LIBSVM's first order),
// for the margin lab of Track 03 module 07. Small on purpose: a few hundred points in two dimensions.
import { IRIS_X, IRIS_Y } from './irisData.js';

/** The 100 versicolor (label -1) and virginica (label +1) flowers: petal length and petal width in cm. */
export const FLOWERS = IRIS_X.map((r, i) => ({ x: [r[2], r[3]], y: IRIS_Y[i] === 2 ? 1 : -1, species: IRIS_Y[i] })).filter((f) => f.species >= 1);

/**
 * Solve  min 1/2 |w|^2 + C sum(hinge)  for points `pts` = [{ x: [a, b], y: -1 | 1 }].
 * Returns the weights w, the bias b, the multipliers alpha (0 for a point that does not matter), the indices of the support vectors and the iteration count.
 */
export function fitSvm(pts, C, tol = 1e-6, maxIter = 100000) {
  const n = pts.length;
  const alpha = new Array(n).fill(0);
  const G = new Array(n).fill(-1); // gradient of the dual objective 1/2 a'Qa - e'a
  const dot = (i, j) => pts[i].x[0] * pts[j].x[0] + pts[i].x[1] * pts[j].x[1];
  let iter = 0;
  let m = 0;
  let M = 0;
  for (; iter < maxIter; iter++) {
    let i = -1;
    let j = -1;
    m = -Infinity;
    M = Infinity;
    for (let t = 0; t < n; t++) {
      const v = -pts[t].y * G[t];
      const up = (pts[t].y === 1 && alpha[t] < C) || (pts[t].y === -1 && alpha[t] > 0);
      const low = (pts[t].y === 1 && alpha[t] > 0) || (pts[t].y === -1 && alpha[t] < C);
      if (up && v > m) { m = v; i = t; }
      if (low && v < M) { M = v; j = t; }
    }
    if (i < 0 || j < 0 || m - M < tol) break;
    const yi = pts[i].y;
    const yj = pts[j].y;
    const quad = Math.max(dot(i, i) + dot(j, j) - 2 * yi * yj * dot(i, j), 1e-12);
    // move alpha_i by yi*step and alpha_j by -yj*step, staying in the box
    let step = (m - M) / quad;
    const roomI = yi === 1 ? C - alpha[i] : alpha[i];
    const roomJ = yj === 1 ? alpha[j] : C - alpha[j];
    step = Math.min(step, roomI, roomJ);
    const dI = yi * step;
    const dJ = -yj * step;
    alpha[i] += dI;
    alpha[j] += dJ;
    for (let t = 0; t < n; t++) G[t] += pts[t].y * step * (dot(t, i) - dot(t, j));
  }
  const w = [0, 0];
  for (let t = 0; t < n; t++) {
    w[0] += alpha[t] * pts[t].y * pts[t].x[0];
    w[1] += alpha[t] * pts[t].y * pts[t].x[1];
  }
  // bias: average over the points strictly inside the box, else the middle of the violating pair's bounds
  let sum = 0;
  let free = 0;
  for (let t = 0; t < n; t++) {
    if (alpha[t] > 1e-9 && alpha[t] < C - 1e-9) { sum += pts[t].y - (w[0] * pts[t].x[0] + w[1] * pts[t].x[1]); free++; }
  }
  const b = free > 0 ? sum / free : -(m + M) / 2;
  const support = [];
  alpha.forEach((a, t) => { if (a > 1e-9) support.push(t); });
  return { w, b, alpha, support, iterations: iter };
}

/** The margin width 2 / |w|. */
export const marginWidth = (w) => 2 / Math.hypot(w[0], w[1]);

/** How many points lie inside the street or on the wrong side (y f(x) < 1), and how many are on the wrong side (y f(x) < 0). */
export function violations(pts, fit) {
  let inside = 0;
  let wrong = 0;
  for (const p of pts) {
    const z = p.y * (fit.w[0] * p.x[0] + fit.w[1] * p.x[1] + fit.b);
    if (z < 1 - 1e-6) inside++;
    if (z < 0) wrong++;
  }
  return { inside, wrong };
}
