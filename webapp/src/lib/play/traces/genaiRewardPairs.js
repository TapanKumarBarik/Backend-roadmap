// The reward-model loss of lesson 08 of track 04 (RLHF part 1): Bradley-Terry, the loss -log sigmoid(d), its gradient, the 10% random-slip variant, and the mean loss over
// the C(K, 2) pairs of a ranking. Written to print the numbers of that lesson's own programs 1 and 2, and nothing else.

export const sigmoid = (x) => 1 / (1 + Math.exp(-x));

/** The chance of a random slip the lesson's program 2 assumes (Christiano et al., 2017, Section 2.2.3). */
export const SLIP = 0.1;

/** The gaps the two tables of the lesson print. */
export const LESSON_GAPS = [-6, -3, -2, -1, 0, 0.5, 1, 2, 4, 6, 12];

/** The scores of the four answers of the lesson's worked example, ranked A > B > C > D. */
export const LESSON_SCORES = [2.1, 0.7, -0.4, -1.5];
export const NAMES = ['A', 'B', 'C', 'D'];

/**
 * One comparison with score gap d = r_w - r_l. `plain`: P(w > l) = sigmoid(d). With a slip of `eps` the label is a coin flip with that chance, so
 * P = (1 - eps) sigmoid(d) + eps / 2, which never exceeds 1 - eps / 2. The gradient is d loss / d d, in closed form (the lesson checks it against a finite difference).
 */
export function gapRow(d, eps = 0) {
  const s = sigmoid(d);
  const p = (1 - eps) * s + eps * 0.5;
  return { d, p, loss: -Math.log(p), grad: -((1 - eps) * s * (1 - s)) / p };
}

/** The pairs a ranking of K answers gives, best first: [0, 1], [0, 2], ... */
export function pairsOf(k) {
  const out = [];
  for (let i = 0; i < k; i += 1) for (let j = i + 1; j < k; j += 1) out.push([i, j]);
  return out;
}

/** The mean loss of a ranking `scores` (best first), after adding `shift` to every score, with each pair's gap, probability and loss. */
export function ranking(scores, shift = 0) {
  const shifted = scores.map((x) => x + shift);
  const rows = pairsOf(scores.length).map(([i, j]) => ({ i, j, ...gapRow(shifted[i] - shifted[j]) }));
  const mean = rows.reduce((total, r) => total + r.loss, 0) / rows.length;
  return { rows, mean, wrong: rows.filter((r) => r.d < 0).length };
}

/** Reward-model evaluations for K ranked answers: each pair scored on its own (two per pair) against all answers in one batch element (one per answer). */
export function passes(k) {
  const pairs = (k * (k - 1)) / 2;
  return { pairs, separate: 2 * pairs, batched: k };
}
