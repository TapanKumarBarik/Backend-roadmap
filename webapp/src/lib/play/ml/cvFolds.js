// The maths of the cross-validation lab: cut the 150 iris flowers into k folds in one of three ways, classify each fold with a model trained on the other
// folds, and report the score of every fold. Pure functions; the fold scores are checked against scikit-learn in cvFolds.test.js.
import { IRIS_X, IRIS_Y } from './irisData.js';

export const N = IRIS_Y.length;
export const MODELS = ['one', 'five', 'majority'];
export const SPLITS = ['file', 'shuffled', 'stratified'];
export const K_MIN = 2;
export const K_MAX = 30;

/** A small seeded generator (mulberry32): the same seed gives the same shuffle in every browser and in the tests. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A shuffled copy of `items` (Fisher-Yates). */
export function shuffle(items, seed) {
  const out = items.slice();
  const next = rng(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The sizes of k folds of n rows: the first n mod k folds have one more row. */
export function foldSizes(n, k) {
  return Array.from({ length: k }, (_, f) => Math.floor(n / k) + (f < n % k ? 1 : 0));
}

function blocks(order, k) {
  const out = [];
  let at = 0;
  for (const size of foldSizes(order.length, k)) {
    out.push(order.slice(at, at + size));
    at += size;
  }
  return out;
}

/**
 * The test rows of each of k folds.
 * file: consecutive blocks of the file, as KFold(k) does without shuffling. shuffled: consecutive blocks of a shuffled order.
 * stratified: the rows are ordered by species (shuffled within a species) and dealt out one by one, so every fold has nearly the same mix.
 */
export function makeFolds(k, split, seed = 0, labels = IRIS_Y) {
  const n = labels.length;
  if (split === 'file') return blocks(Array.from({ length: n }, (_, i) => i), k);
  if (split === 'shuffled') return blocks(shuffle(Array.from({ length: n }, (_, i) => i), seed), k);
  const next = rng(seed);
  const ordered = [];
  for (const c of [...new Set(labels)].sort((a, b) => a - b)) {
    const members = [];
    labels.forEach((l, i) => { if (l === c) members.push(i); });
    for (let i = members.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [members[i], members[j]] = [members[j], members[i]];
    }
    ordered.push(...members);
  }
  const out = Array.from({ length: k }, () => []);
  ordered.forEach((row, p) => out[p % k].push(row));
  return out.map((f) => f.sort((a, b) => a - b));
}

const dist2 = (i, j) => {
  let d = 0;
  for (let f = 0; f < 4; f++) d += (IRIS_X[i][f] - IRIS_X[j][f]) ** 2;
  return d;
};

/** The species a model predicts for flower `i` when it has seen only the flowers in `train` (ascending row numbers). */
export function predict(model, train, i) {
  if (model === 'majority') {
    const counts = [0, 0, 0];
    for (const j of train) counts[IRIS_Y[j]]++;
    return counts.indexOf(Math.max(...counts));
  }
  const near = train.map((j) => [dist2(i, j), j]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, model === 'one' ? 1 : 5);
  const votes = [0, 0, 0];
  for (const [, j] of near) votes[IRIS_Y[j]]++;
  return votes.indexOf(Math.max(...votes));
}

/** The accuracy of every fold, and the usual summary of them. */
export function evaluate(model, k, split, seed = 0) {
  const folds = makeFolds(k, split, seed);
  const accs = folds.map((test) => {
    const held = new Set(test);
    const train = [];
    for (let i = 0; i < N; i++) if (!held.has(i)) train.push(i);
    const right = test.filter((i) => predict(model, train, i) === IRIS_Y[i]).length;
    return { size: test.length, right, acc: right / test.length, trainSize: train.length };
  });
  const mean = accs.reduce((a, f) => a + f.acc, 0) / k;
  const spread = Math.sqrt(accs.reduce((a, f) => a + (f.acc - mean) ** 2, 0) / (k - 1));
  return { folds: accs, mean, spread, bar: (1.96 * spread) / Math.sqrt(k), low: Math.min(...accs.map((f) => f.acc)), high: Math.max(...accs.map((f) => f.acc)) };
}

/** The mean over `repeats` different shuffles, and how much it moves. */
export function overShuffles(model, k, split, repeats = 20) {
  const means = Array.from({ length: repeats }, (_, s) => evaluate(model, k, split, s).mean);
  const m = means.reduce((a, b) => a + b, 0) / repeats;
  return { mean: m, spread: Math.sqrt(means.reduce((a, b) => a + (b - m) ** 2, 0) / (repeats - 1)) };
}
