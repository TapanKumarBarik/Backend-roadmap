// What the first lesson of the transformer track measures about one attention row and the score table: with every other score at 0, the weight on one position of score s
// among n positions is e^s / (e^s + n - 1) (lesson 00, Section 3 and the second program's part 2), and the table of scores is n x n (the "Going deeper" table). The cost
// comparison is the lesson's third table (d = 512, constants dropped). Written to print the lesson's own numbers.

export const D_MODEL = 512;

/** Weight on the position whose score is s, and on each of the other n - 1 positions, when those others all have score 0. Exact softmax: exp(s - top) with top = max(s, 0). */
export function dilution(n, s) {
  const top = Math.max(s, 0);
  const first = Math.exp(s - top);
  const rest = Math.exp(0 - top);
  const total = first + (n - 1) * rest;
  const weight = first / total;
  const each = rest / total;
  return { n, s, weight, each, others: (n - 1) * each };
}

/** The length at which the weight on the position falls to exactly one half: n - 1 = e^s. */
export function halfLength(s) { return 1 + Math.exp(s); }

/** The score that position needs to keep `target` of the weight among n positions: e^s / (e^s + n - 1) = target gives s = ln(target (n - 1) / (1 - target)). */
export function scoreNeeded(n, target) {
  if (n <= 1) return 0;
  return Math.log((target * (n - 1)) / (1 - target));
}

/** The table of the lesson (Section 3 and the program's part 2): rows n, columns s. */
export const DILUTION_N = [8, 64, 512, 4096];
export const DILUTION_S = [5, 10, 15];
export function dilutionTable() {
  return DILUTION_N.map((n) => ({ n, cells: DILUTION_S.map((s) => dilution(n, s).weight) }));
}

/** The score table of one head of one layer: n x n numbers, and its size at `bytesEach` bytes (the lesson's Going deeper table uses 16-bit numbers, 2 bytes). */
export function scoreMatrix(n, bytesEach = 2) {
  const scores = n * n;
  const bytes = scores * bytesEach;
  return { n, scores, bytes, mib: bytes / 2 ** 20, gib: bytes / 2 ** 30 };
}

/** The lesson's rows of that table. */
export const MEMORY_N = [512, 4096, 32768, 131072];

/** Per-layer cost with width d, units of multiply-adds, constants dropped: attention n^2 d against a recurrent layer n d^2 (the third table of the program). */
export function layerCost(n, d = D_MODEL) {
  return { n, d, attention: n * n * d, recurrent: n * d * d, ratio: n / d };
}
export const COST_N = [64, 512, 4096];

/** The sequence lengths the slider offers: 2^3 to 2^17 (8 to 131,072), which holds every row of the lesson's tables. */
export const MIN_EXP = 3;
export const MAX_EXP = 17;
