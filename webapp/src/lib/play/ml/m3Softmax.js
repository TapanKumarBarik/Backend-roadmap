// The arithmetic behind the softmax lab (Track 03, module 05): a stable softmax, the naive one that overflows, one-vs-rest sigmoids, the cross-entropy loss and its gradient.

/** Largest argument for which exp() is still finite in 64-bit floats. */
export const EXP_LIMIT = Math.log(Number.MAX_VALUE);

/** The softmax with the largest logit subtracted first, so no exponent is above zero. */
export function stableSoftmax(z) {
  const c = Math.max(...z);
  const e = z.map((v) => Math.exp(v - c));
  const sum = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / sum);
}

/** The textbook formula exp(z) / sum(exp(z)), with no shift: NaN where an exponential overflows. */
export function naiveSoftmax(z) {
  const e = z.map((v) => Math.exp(v));
  const sum = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / sum);
}

/** How many of the probabilities the naive formula returns as NaN. */
export function naiveNanCount(z) {
  return naiveSoftmax(z).filter((v) => Number.isNaN(v)).length;
}

/** The shift c that puts the largest logit exactly at the overflow limit (the naive formula breaks above it). */
export function overflowShift(z) {
  return EXP_LIMIT - Math.max(...z);
}

export const sigmoid = (t) => (t >= 0 ? 1 / (1 + Math.exp(-t)) : Math.exp(t) / (1 + Math.exp(t)));

/** One-vs-rest scores: each logit read on its own as a binary logistic regression would. */
export function ovrScores(z) {
  return z.map(sigmoid);
}

/** -log p_true by the log-sum-exp form, never taking the log of zero. */
export function crossEntropy(z, trueClass) {
  const c = Math.max(...z);
  const lse = c + Math.log(z.reduce((a, v) => a + Math.exp(v - c), 0));
  return lse - z[trueClass];
}

/** The gradient of the loss with respect to the logits: p - y. */
export function gradient(z, trueClass) {
  return stableSoftmax(z).map((p, k) => p - (k === trueClass ? 1 : 0));
}
