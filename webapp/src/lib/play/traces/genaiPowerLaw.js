// The two fits of lesson 03 of track 04 (Scaling Laws), as a piece: a plain power law L = a * N^-b and a power law with a floor, L = e + a * N^-b, fitted to the first k runs
// and used to predict the rest. Two data sets, both the lesson's own: the six real small runs of Section 5 (non-embedding parameters and held-out loss of two seeds, 600 steps
// each) and the constructed data of Program 2 (a law with a floor of 1.7, seven noisy measurements drawn with random.Random(0).gauss(0, noise), as the program draws them).
// The fit and the floor search are the lesson's `fit_loglog` and `fit_with_floor`, line for line (a grid of floors 0.00 to 1.59 in steps of 0.01, the first best one).
import { pyRandom } from './genaiPyRandom.js';

/** The table printed by Section 5, step 2: width, non-embedding parameters, held-out loss for seed 0 and for seed 1. */
export const REAL_RUNS = [[16, 6560, 2.449, 2.482], [32, 25408, 2.313, 2.322], [48, 56544, 2.132, 2.127], [64, 99968, 1.919, 1.933], [96, 223680, 1.644, 1.673], [128, 396544, 1.548, 1.552]];

export const CONSTRUCTED = { floor: 1.7, alpha: 0.34, anchorLoss: 4.5, anchorN: 1e6, sizes: [1e5, 3e5, 1e6, 3e6, 1e7, 3e7, 1e8], targets: [1e8, 1e9, 1e10, 1e11, 1e12], seed: 0, noise: 0.01 };
export const NOISE_MAX = 0.1;

/** Least squares of ln L on ln N, as the lesson's fit_loglog: returns { a, b } for L = a * N^-b. */
export function fitLogLog(points) {
  const xs = points.map((p) => Math.log(p.n));
  const ys = points.map((p) => Math.log(p.loss));
  const mx = xs.reduce((s, v) => s + v, 0) / xs.length;
  const my = ys.reduce((s, v) => s + v, 0) / ys.length;
  let num = 0;
  let den = 0;
  for (let i = 0; i < xs.length; i += 1) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) ** 2; }
  const slope = num / den;
  return { a: Math.exp(my - slope * mx), b: -slope };
}

/** The lesson's fit_with_floor: floors e = 0.00, 0.01, ... while every loss stays above the floor, the smallest sum of squared log residuals wins (the first of equals). */
export function fitWithFloor(points) {
  let best = null;
  for (let k = 0; k < 160; k += 1) {
    const e = k * 0.01;
    if (points.some((p) => p.loss - e <= 0)) break;
    const { a, b } = fitLogLog(points.map((p) => ({ n: p.n, loss: p.loss - e })));
    let sse = 0;
    for (const p of points) sse += (Math.log(p.loss - e) - Math.log(a * p.n ** -b)) ** 2;
    if (best === null || sse < best.sse) best = { sse, e, a, b };
  }
  return { e: best.e, a: best.a, b: best.b };
}

/** The constructed law: E + (Nc / N)^alpha with Nc chosen so that the loss at 1e6 is 4.5. */
export function constructedTruth() {
  const { floor, alpha, anchorLoss, anchorN } = CONSTRUCTED;
  const nc = (anchorLoss - floor) ** (1 / alpha) * anchorN;
  return (n) => floor + (nc / n) ** alpha;
}

/** The measured points of the constructed data at a noise level: truth plus the i-th draw of random.Random(0).gauss(0, noise). */
export function constructedPoints(noise = CONSTRUCTED.noise) {
  const truth = constructedTruth();
  const rnd = pyRandom(CONSTRUCTED.seed);
  return CONSTRUCTED.sizes.map((n) => ({ n, loss: truth(n) + rnd.gauss(0, noise) }));
}

/** The real runs as points: seed 0, seed 1 or the mean of the two. */
export function realPoints(which = 'mean') {
  return REAL_RUNS.map(([, n, a, b]) => ({ n, loss: which === 'seed0' ? a : which === 'seed1' ? b : (a + b) / 2 }));
}

/** The local exponent between neighbouring sizes: ln(L0 / L1) / ln(N1 / N0). A straight line in log-log has the same one everywhere. */
export function localExponents(points) {
  return points.slice(1).map((p, i) => ({ from: points[i].n, to: p.n, exponent: Math.log(points[i].loss / p.loss) / Math.log(p.n / points[i].n) }));
}

/** The smallest number of runs a fit may use (a line needs two, a floor search needs a third to mean anything). */
export const MIN_RUNS = 3;

/**
 * Fits the first `k` runs two ways and predicts the targets. For the real runs the targets are the six measured sizes (the first k were fitted, the others are held out and
 * their "truth" is the measurement); for the constructed data they are the sizes 1e8 to 1e12, graded against the law that made the data.
 * @param {{ data: 'real' | 'constructed', which?: 'seed0' | 'seed1' | 'mean', noise?: number, k: number }} s
 */
export function analyse({ data, which = 'mean', noise = CONSTRUCTED.noise, k }) {
  const points = data === 'real' ? realPoints(which) : constructedPoints(noise);
  const used = Math.min(points.length, Math.max(MIN_RUNS, Math.round(k)));
  const fitted = points.slice(0, used);
  const plain = fitLogLog(fitted);
  const floored = fitWithFloor(fitted);
  const truth = constructedTruth();
  const plainAt = (n) => plain.a * n ** -plain.b;
  const flooredAt = (n) => floored.e + floored.a * n ** -floored.b;
  const targets = (data === 'real' ? points.map((p) => p.n) : CONSTRUCTED.targets).map((n, i) => {
    const actual = data === 'real' ? points[i].loss : truth(n);
    const plainLoss = plainAt(n);
    const flooredLoss = flooredAt(n);
    return { n, actual, fitted: data === 'real' && i < used, plain: plainLoss, plainError: plainLoss - actual, floored: flooredLoss, flooredError: flooredLoss - actual };
  });
  return { points, used, plain, floored, plainAt, flooredAt, targets, local: localExponents(points), truthAt: data === 'real' ? null : truth };
}
