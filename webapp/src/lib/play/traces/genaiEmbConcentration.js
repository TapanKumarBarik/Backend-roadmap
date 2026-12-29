// Lesson 04 of the embeddings track: the first program of Section 4 written out in JavaScript (random.Random(0) and random.gauss are CPython's own, see genaiPyRandom.js). It prints the share of a cube
// inside its ball, the share of a ball inside its outer shell, how the distances from a query to 120 random points bunch together as the dimension grows, and what the same test gives on points that
// have only 5 degrees of freedom stored in 512 numbers.
import { pyRandom } from './genaiPyRandom.js';
import { lgamma, pySum } from './genaiEmbMath.js';

export const SIZES = [2, 8, 32, 128, 512, 1024];
export const BALL_DIMS = [2, 3, 5, 10, 20, 50, 384];
export const N = 120; // random points per row
export const Q = 6; // queries per row
export const SHEET_AMBIENT = 512;
export const SHEET_FREEDOM = 5;

/** Where the volume goes: log10 of the share of the cube [-0.5, 0.5]^d that its inscribed ball fills, and the percent of a unit ball within 1 percent of its surface. */
export function volume(d) {
  const log10Ball = (d / 2 * Math.log(Math.PI) - lgamma(d / 2 + 1) + d * Math.log(0.5)) / Math.log(10);
  return { d, log10Ball, shell: 100 * (1 - 0.99 ** d) };
}

/** The relative spread of the distance between two random points that the lesson derives: 1 / sqrt(2 d). */
export const predictedSpread = (d) => 1 / Math.sqrt(2 * d);

const mean = (xs) => pySum(xs) / xs.length;

/** One query against a set of points: the distances, their mean, std / mean and the contrast (farthest - nearest) / nearest. */
function oneQuery(q, pts) {
  const ds = pts.map((p) => Math.sqrt(pySum(q.map((a, j) => (a - p[j]) * (a - p[j])))));
  const m = pySum(ds) / pts.length;
  const sd = Math.sqrt(pySum(ds.map((x) => (x - m) * (x - m))) / pts.length);
  const lo = Math.min(...ds);
  return { ds, mean: m, ratio: sd / m, contrast: (Math.max(...ds) - lo) / lo };
}

function summarise(d, points, queries) {
  const per = queries.map((q) => oneQuery(q, points));
  const first = per[0].ds;
  return { d, mean: mean(per.map((p) => p.mean)), ratio: mean(per.map((p) => p.ratio)), contrast: mean(per.map((p) => p.contrast)), first, firstMean: per[0].mean };
}

let cache = null;
/** The whole program, in its own order (one generator for all rows, so each row draws the numbers after the one before it): six rows of random points, then the sheet. Computed once. */
export function simulate() {
  if (cache) return cache;
  const rng = pyRandom(0);
  const gauss = (n, sigma = 1) => Array.from({ length: n }, () => rng.gauss(0, sigma));
  const rows = SIZES.map((d) => {
    const pts = Array.from({ length: N }, () => gauss(d));
    const queries = Array.from({ length: Q }, () => gauss(d));
    return summarise(d, pts, queries);
  });
  const basis = Array.from({ length: SHEET_FREEDOM }, () => gauss(SHEET_AMBIENT));
  const lift = (z) => Array.from({ length: SHEET_AMBIENT }, (_, j) => pySum(z.map((zi, k) => zi * basis[k][j])) + rng.gauss(0, 0.05));
  const pts = Array.from({ length: N }, () => lift(gauss(SHEET_FREEDOM)));
  const queries = Array.from({ length: Q }, () => lift(gauss(SHEET_FREEDOM)));
  const sheet = summarise(SHEET_AMBIENT, pts, queries);
  cache = { rows, sheet };
  return cache;
}
