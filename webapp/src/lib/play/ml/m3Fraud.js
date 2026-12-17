// The arithmetic of the class-imbalance lab (Track 03, module 06): what a threshold on a fraud score does to precision, recall and cost when the fraud rate or the cost ratio changes.
import { FRAUD, LEGIT, LOW, STEP } from './fraudScores.js';

export const BINS = LEGIT.length;
export const N_FRAUD = FRAUD.reduce((a, b) => a + b, 0);
export const N_LEGIT = LEGIT.reduce((a, b) => a + b, 0);
/** Fraud share of the test transactions the scores come from. */
export const SAMPLE_RATE = N_FRAUD / (N_FRAUD + N_LEGIT);

export const logit = (p) => Math.log(p / (1 - p));
export const prob = (t) => 1 / (1 + Math.exp(-t));
export const edge = (k) => LOW + STEP * k;

/** The first bin that a threshold on the logit scale flags (bins from there up are flagged; the bin width of 0.5 is the resolution). */
export function firstFlagged(t) {
  return Math.min(BINS, Math.max(0, Math.ceil((t - LOW) / STEP - 1e-9)));
}

/** Frauds and legitimate transactions flagged, out of the test transactions. */
export function counts(t) {
  const k = firstFlagged(t);
  return { tp: FRAUD.slice(k).reduce((a, b) => a + b, 0), fp: LEGIT.slice(k).reduce((a, b) => a + b, 0) };
}

/**
 * What happens per 100,000 transactions when `rate` of them are fraud and the model flags every score at or above the logit t.
 * The two score distributions are the ones measured on the test set; only the mix changes.
 */
export function outcome(t, rate, ratio) {
  const { tp, fp } = counts(t);
  const recall = tp / N_FRAUD;
  const fpRate = fp / N_LEGIT;
  const positives = 1e5 * rate;
  const negatives = 1e5 - positives;
  const hit = positives * recall;
  const alarm = negatives * fpRate;
  const miss = positives - hit;
  return { flagged: hit + alarm, hit, alarm, miss, precision: hit + alarm > 0 ? hit / (hit + alarm) : NaN, recall, cost: alarm + ratio * miss };
}

/** The threshold (a bin edge on the logit scale) with the lowest cost, the first one when several tie. */
export function bestThreshold(rate, ratio) {
  let best = null;
  for (let k = 0; k <= BINS; k++) {
    const cost = outcome(edge(k), rate, ratio).cost;
    if (best === null || cost < best.cost - 1e-12) best = { cost, t: edge(k) };
  }
  return best;
}

/** The weight on the fraud class at which "weighted probability at least 0.5" flags the same as "probability at least p" does for a calibrated model. */
export const equivalentWeight = (p) => (1 - p) / p;

/** The probability a model trained with weight w on the fraud class reports for a case whose real probability is p. */
export const weightedProbability = (p, w) => (w * p) / (w * p + 1 - p);
