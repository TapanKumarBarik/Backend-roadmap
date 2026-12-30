// Lesson 09 of the Agent Orchestration track (conflict resolution and consensus): Program 1's exact arithmetic for the majority of n calls on a question with two answers (computed here, the same
// formulas and the same midpoint rule as the lesson), beside Program 3's measured vote on real samples of a 0.5B model (a recorded run, never recomputed).

/** The numbers of calls the lesson prints, and the odd numbers a reader may choose (a tie of two answers is impossible only for odd n). */
export const NS = [1, 3, 5, 9];
export const MAX_N = 25;

/** n choose k as a float; exact for the n of this piece (at most 25). */
function comb(n, k) {
  let c = 1;
  for (let i = 1; i <= k; i += 1) c = (c * (n - k + i)) / i;
  return Math.round(c);
}

/** The chance that more than half of n independent calls are right when each is right with probability q (n odd, two possible answers). */
export function maj(n, q) {
  let total = 0;
  for (let k = Math.floor(n / 2) + 1; k <= n; k += 1) total += comb(n, k) * q ** k * (1 - q) ** (n - k);
  return total;
}

const logFactorial = (m) => { let s = 0; for (let i = 2; i <= m; i += 1) s += Math.log(i); return s; };

/** The average of maj(n, q) over q drawn from Beta(a, b) (a and b whole numbers here), by the midpoint rule on `grid` slices, as Program 1 does. */
export function betaMix(n, a, b, grid = 4000) {
  const lb = logFactorial(a - 1) + logFactorial(b - 1) - logFactorial(a + b - 1);
  let total = 0;
  for (let j = 0; j < grid; j += 1) {
    const q = (j + 0.5) / grid;
    total += (Math.exp((a - 1) * Math.log(q) + (b - 1) * Math.log(1 - q) - lb) / grid) * maj(n, q);
  }
  return total;
}

/** A share of the questions with one chance of a right call and the rest with another: the "two kinds" row of Program 1. */
export function twoKinds(n, share, qEasy, qHard) {
  return share * maj(n, qEasy) + (1 - share) * maj(n, qHard);
}

/** The average chance that one call is right across two kinds of question. */
export const meanAccuracy = (share, qEasy, qHard) => share * qEasy + (1 - share) * qHard;

/** The defaults of Program 1: every question q = 0.75; Beta(15, 5); Beta(3, 1); 70 percent of questions at 0.99 and 30 percent at 0.20. */
export const DEFAULTS = { q: 0.75, share: 0.7, qEasy: 0.99, qHard: 0.2 };

/** The four situations of Program 1 (c) for the numbers of calls `ns`, as chances between 0 and 1. */
export function situations(ns, s = DEFAULTS) {
  return [
    { id: 'alike', values: ns.map((n) => maj(n, s.q)) },
    { id: 'mild', values: ns.map((n) => betaMix(n, 15, 5)) },
    { id: 'wide', values: ns.map((n) => betaMix(n, 3, 1)) },
    { id: 'two', values: ns.map((n) => twoKinds(n, s.share, s.qEasy, s.qHard)), mean: meanAccuracy(s.share, s.qEasy, s.qHard) }
  ];
}

/**
 * Program 3 as printed, a recorded run: Qwen2.5-0.5B-Instruct, 40 constructed arithmetic test questions, 9 samples each at temperature 0.7. The majority of n calls is averaged over every subset of n of
 * the nine samples. `averageAccuracy` is the printed 70.0 percent of one sampled call.
 */
export const RECORDED = {
  questions: 40,
  samples: 9,
  averageAccuracy: 0.7,
  majority: { 1: 0.7, 3: 0.699, 5: 0.697, 9: 0.7 },
  split: { never: 7, some: 6, most: 2, always: 25 },
  passAt9: 33,
  majorityOf9Right: 28,
  phi: 0.85
};

/** What independence would give from the measured average accuracy (the Condorcet line of Program 3), as chances. */
export const independenceFromAverage = (ns, q = RECORDED.averageAccuracy) => ns.map((n) => maj(n, q));
