// Lesson 05 of the Prompt Engineering track: the program of its worked example, in JavaScript. A model answers right with probability p in one chain; draw n chains and take the answer with the most votes.
// `majorityTwoWay` is the lesson's exact binomial sum (every wrong chain says the same wrong answer). `plurality` is its seeded simulation (wrong chains spread over `spread` wrong answers),
// written out with CPython's random.Random (genaiPyRandom.js) so that the same seed gives the same draws and the lesson's table B comes out to the digit.
import { pyRandom } from './genaiPyRandom.js';

/** The chain counts and the chances of one chain the lesson tabulated. */
export const N_COLUMNS = [1, 3, 5, 11, 21];
export const P_A = [0.3, 0.45, 0.55, 0.7, 0.9];
export const P_B = [0.1, 0.2, 0.3, 0.45, 0.7];
export const TRIALS = 20000;

function comb(n, k) {
  let c = 1;
  for (let i = 1; i <= k; i += 1) c = (c * (n - k + i)) / i;
  return Math.round(c);
}

/** The lesson's majority_two_way(p, n): the chance that the right answer gets more than half of n votes (n odd), each vote right with probability p. */
export function majorityTwoWay(p, n) {
  let sum = 0;
  for (let k = Math.floor(n / 2) + 1; k <= n; k += 1) sum += comb(n, k) * p ** k * (1 - p) ** (n - k);
  return sum;
}

/** The lesson's plurality(p, n, spread, trials, seed): each vote is right with probability p, a wrong vote lands on one of `spread` wrong values with equal chance; the most voted value wins and ties are
 *  broken at random. Python's random.randint(1, spread) and random.choice(winners) are written out with their getrandbits draws, so every draw is the one Python made. */
export function plurality(p, n, spread, trials = TRIALS, seed = 0) {
  const rng = pyRandom(seed);
  const below = (m) => {
    const k = m.toString(2).length;
    let r = rng.uint32() >>> (32 - k);
    while (r >= m) r = rng.uint32() >>> (32 - k);
    return r;
  };
  let wins = 0;
  for (let t = 0; t < trials; t += 1) {
    const votes = new Array(spread + 1).fill(0);
    for (let i = 0; i < n; i += 1) votes[rng.random() < p ? 0 : 1 + below(spread)] += 1;
    const top = Math.max(...votes);
    const winners = [];
    votes.forEach((v, i) => { if (v === top) winners.push(i); });
    if (winners[below(winners.length)] === 0) wins += 1;
  }
  return wins / trials;
}

/** The numbers the lesson printed (three decimals), table A and table B: rows by p, columns by N_COLUMNS. */
export const PRINTED_A = [
  [0.3, 0.216, 0.163, 0.078, 0.026],
  [0.45, 0.425, 0.407, 0.367, 0.321],
  [0.55, 0.575, 0.593, 0.633, 0.679],
  [0.7, 0.784, 0.837, 0.922, 0.974],
  [0.9, 0.972, 0.991, 1.0, 1.0]
];
export const PRINTED_B = [
  [0.099, 0.101, 0.105, 0.104, 0.119],
  [0.201, 0.216, 0.271, 0.383, 0.525],
  [0.299, 0.347, 0.467, 0.659, 0.849],
  [0.449, 0.55, 0.713, 0.914, 0.99],
  [0.696, 0.844, 0.952, 0.998, 1.0]
];

/** What a vote does against one chain at the same p: it helps, hurts or does nothing visible at three decimals. */
export const effect = (one, vote) => (vote.toFixed(3) === one.toFixed(3) ? 'same' : vote > one ? 'better' : 'worse');
