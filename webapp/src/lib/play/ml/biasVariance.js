// The maths of the bias-variance lab: fit a polynomial of a chosen degree to a random sample of the 442 diabetes patients (body-mass index against progression),
// score it on the patients that were not in the sample, and measure how much the fitted curve moves from sample to sample. Pure functions; checked against NumPy in biasVariance.test.js.
import { BMI, PROGRESS } from './diabetesData.js';
import { shuffle } from './cvFolds.js';

export const N = BMI.length;
export const DEGREE_MAX = 8;
export const N_MIN = 10;
export const N_MAX = 200;
export const DRAWS = 20;
export const X_RANGE = [18, 42];
const scale = (b) => (b - 30) / 12;

/** Least-squares polynomial coefficients (lowest power first) by the normal equations with partial pivoting; a singular system gives a zero coefficient. */
export function polyFit(xs, ys, degree) {
  const m = degree + 1;
  const a = Array.from({ length: m }, (_, i) => {
    const row = Array.from({ length: m }, (_, j) => xs.reduce((s, x) => s + scale(x) ** (i + j), 0));
    row.push(xs.reduce((s, x, k) => s + scale(x) ** i * ys[k], 0));
    return row;
  });
  for (let c = 0; c < m; c++) {
    let p = c;
    for (let r = c + 1; r < m; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    [a[c], a[p]] = [a[p], a[c]];
    if (Math.abs(a[c][c]) < 1e-14) continue;
    for (let r = 0; r < m; r++) {
      if (r === c) continue;
      const f = a[r][c] / a[c][c];
      for (let k = c; k <= m; k++) a[r][k] -= f * a[c][k];
    }
  }
  return a.map((row, i) => (Math.abs(row[i]) < 1e-14 ? 0 : row[m] / row[i]));
}

export const polyAt = (coef, x) => coef.reduce((s, c, i) => s + c * scale(x) ** i, 0);

/** The patients in a sample of n, drawn with the seed (the first n of a shuffled list). */
export const sampleOf = (n, seed) => shuffle(Array.from({ length: N }, (_, i) => i), seed).slice(0, n);

export function fitSample(degree, n, seed) {
  const idx = sampleOf(n, seed);
  return { idx, coef: polyFit(idx.map((i) => BMI[i]), idx.map((i) => PROGRESS[i]), degree) };
}

export const rmse = (coef, idx) => Math.sqrt(idx.reduce((s, i) => s + (polyAt(coef, BMI[i]) - PROGRESS[i]) ** 2, 0) / idx.length);

/** One sample (the seed) and `draws` samples in all: the errors of the first, and the average error and the spread over all of them. */
export function evaluate(degree, n, seed, draws = DRAWS) {
  const fits = Array.from({ length: draws }, (_, d) => fitSample(degree, n, seed + d));
  const main = fits[0];
  const chosen = new Set(main.idx);
  const rest = [];
  for (let i = 0; i < N; i++) if (!chosen.has(i)) rest.push(i);
  let mse = 0;
  let varSum = 0;
  for (let i = 0; i < N; i++) {
    const preds = [];
    for (const f of fits) if (!f.idx.includes(i)) preds.push(polyAt(f.coef, BMI[i]));
    if (!preds.length) continue;
    const mu = preds.reduce((a, b) => a + b, 0) / preds.length;
    varSum += preds.reduce((a, p) => a + (p - mu) ** 2, 0) / preds.length;
    mse += preds.reduce((a, p) => a + (p - PROGRESS[i]) ** 2, 0) / preds.length;
  }
  return { fits, train: rmse(main.coef, main.idx), test: rmse(main.coef, rest), averageTest: Math.sqrt(mse / N), spread: Math.sqrt(varSum / N) };
}
