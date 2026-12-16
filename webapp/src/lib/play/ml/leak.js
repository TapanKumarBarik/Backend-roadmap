// The numbers behind the leak lab: pure-noise features and random labels, so the true accuracy is 0.5, scored by 5-fold cross-validation with the features chosen
// either on all the samples before the folds are cut (a leak) or again inside every fold from its training samples only. Pure functions.
import { mulberry32 } from './splitStory.js';

export const FOLDS = 5;

/** n samples with p standard-normal features each, and balanced random labels. The features are stored row by row. */
export function makeData(n, p, seed) {
  const rand = mulberry32(seed * 104729 + 7);
  const normal = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  const x = new Float64Array(n * p);
  for (let i = 0; i < x.length; i++) x[i] = normal();
  /** @type {number[]} */
  const y = Array.from({ length: n }, (_, i) => (i < n / 2 ? 0 : 1));
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [y[i], y[j]] = [y[j], y[i]];
  }
  return { x, y, n, p };
}

/** How different the two classes look on each feature, over the given rows: the difference of the class means divided by its standard error. */
export function featureScores(data, rows) {
  const { x, y, p } = data;
  const sum = [new Float64Array(p), new Float64Array(p)];
  const sq = [new Float64Array(p), new Float64Array(p)];
  const count = [0, 0];
  for (const r of rows) {
    const c = y[r];
    count[c]++;
    for (let j = 0; j < p; j++) {
      const v = x[r * p + j];
      sum[c][j] += v;
      sq[c][j] += v * v;
    }
  }
  const score = new Float64Array(p);
  for (let j = 0; j < p; j++) {
    const m0 = sum[0][j] / count[0];
    const m1 = sum[1][j] / count[1];
    const v0 = sq[0][j] / count[0] - m0 * m0;
    const v1 = sq[1][j] / count[1] - m1 * m1;
    score[j] = Math.abs(m1 - m0) / Math.sqrt((v0 / count[0] + v1 / count[1]) || 1);
  }
  return score;
}

/** The k features with the largest scores. */
export function topK(score, k) {
  return Array.from(score.keys()).sort((a, b) => score[b] - score[a] || a - b).slice(0, k);
}

/** Train a nearest-centroid rule on the training rows with the chosen features and return its accuracy on the test rows. */
export function nearestCentroid(data, features, train, test) {
  const { x, y, p } = data;
  const centre = [new Float64Array(features.length), new Float64Array(features.length)];
  const count = [0, 0];
  for (const r of train) {
    count[y[r]]++;
    features.forEach((j, f) => { centre[y[r]][f] += x[r * p + j]; });
  }
  for (const c of [0, 1]) for (let f = 0; f < features.length; f++) centre[c][f] /= count[c] || 1;
  let right = 0;
  for (const r of test) {
    const d = [0, 0];
    features.forEach((j, f) => { for (const c of [0, 1]) d[c] += (x[r * p + j] - centre[c][f]) ** 2; });
    if ((d[1] < d[0] ? 1 : 0) === y[r]) right++;
  }
  return right / test.length;
}

/** Mean accuracy over the 5 folds. With `leak` the features are chosen once on all the rows; without it, again in each fold from its training rows. */
export function crossValidate(data, k, leak, seed) {
  const rand = mulberry32(seed * 31 + 5);
  const order = Array.from({ length: data.n }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const once = leak ? topK(featureScores(data, order), k) : null;
  let total = 0;
  for (let f = 0; f < FOLDS; f++) {
    const test = order.filter((_, i) => i % FOLDS === f);
    const train = order.filter((_, i) => i % FOLDS !== f);
    total += nearestCentroid(data, once || topK(featureScores(data, train), k), train, test);
  }
  return total / FOLDS;
}

const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const sd = (v) => Math.sqrt(mean(v.map((a) => (a - mean(v)) ** 2)));

/** The two accuracies over several random data sets: the leaky one, the honest one, and their spreads. */
export function experiment(n, p, k, draws = 8, seed = 1) {
  const leaky = [];
  const honest = [];
  for (let d = 0; d < draws; d++) {
    const data = makeData(n, p, seed * 1000 + d);
    leaky.push(crossValidate(data, k, true, d));
    honest.push(crossValidate(data, k, false, d));
  }
  return { leaky: mean(leaky), honest: mean(honest), leakySd: sd(leaky), honestSd: sd(honest), draws };
}
