// The maths of the threshold lab: the confusion counts of the 569 breast cancer tumours at a threshold on their cross-validated malignant probability, and the same
// counts as they would be if malignant tumours were a different share of the people tested (the two rates stay, the mix changes). Pure functions; the counts and
// the metrics are checked against scikit-learn in thresholdMetrics.test.js.
import { LABELS, SCORES } from './cancerScores.js';

export const N = SCORES.length;
export const POS = LABELS.reduce((a, b) => a + b, 0);
export const NEG = N - POS;
export const SHARES = [POS / N, 0.1, 0.03, 0.01, 0.001];
export const COSTS = [1, 10, 50];
export const PER = 10000;

/** Confusion counts when every tumour with a score at or above the threshold is called malignant. */
export function counts(threshold) {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  for (let i = 0; i < N; i++) {
    const called = SCORES[i] >= threshold - 1e-9;
    if (called) { if (LABELS[i]) tp++; else fp++; } else if (LABELS[i]) fn++; else tn++;
  }
  return { tp, fp, fn, tn };
}

/** What the counts become among `per` people of whom a share `share` are malignant: the recall and the false alarm rate are kept. */
export function atShare(threshold, share, per = PER) {
  const c = counts(threshold);
  const recall = c.tp / POS;
  const fpr = c.fp / NEG;
  const tp = per * share * recall;
  const fn = per * share * (1 - recall);
  const fp = per * (1 - share) * fpr;
  const tn = per * (1 - share) * (1 - fpr);
  const precision = tp + fp ? tp / (tp + fp) : 0;
  const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
  return { tp, fp, fn, tn, precision, recall, fpr, f1, accuracy: (tp + tn) / per };
}

/** The cost among `per` people: a miss costs `miss`, a false alarm costs 1. */
export const cost = (threshold, share, miss, per = PER) => {
  const a = atShare(threshold, share, per);
  return a.fn * miss + a.fp;
};

/** The threshold (0.01 to 0.99 in steps of 0.01) with the lowest cost; the lowest threshold wins a tie. */
export function cheapest(share, miss) {
  let best = { threshold: 0.01, cost: Infinity };
  for (let step = 1; step <= 99; step++) {
    const threshold = step / 100;
    const c = cost(threshold, share, miss);
    if (c < best.cost - 1e-9) best = { threshold, cost: c };
  }
  return best;
}

/** How many benign and how many malignant tumours have a score in each of `bins` equal bins of 0 to 1. */
export function histogram(bins = 20) {
  const neg = new Array(bins).fill(0);
  const pos = new Array(bins).fill(0);
  for (let i = 0; i < N; i++) (LABELS[i] ? pos : neg)[Math.min(bins - 1, Math.floor(SCORES[i] * bins))]++;
  return { neg, pos };
}
