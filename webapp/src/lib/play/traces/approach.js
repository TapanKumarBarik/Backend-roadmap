// The runs behind the pieces of the problem-solving session (lecture 18): counting the pairs under a limit by a scan from both ends of a sorted list, the cost of making
// every height equal as the target moves, and the subsets in which each value of a sorted list is the largest or the smallest. Each is the algorithm itself, run on the
// list the reader picks, so the pieces show what the lecture's own programs do.

const ascending = (values) => values.slice().sort((x, y) => x - y);

/**
 * Counting the pairs i < j with a[i] + a[j] <= limit, the way the lecture does it: sort, put one pointer at each end, and in every step either take a whole block of
 * pairs and move the left pointer right, or drop the right value and move the right pointer left. Frame 0 is the start; each later frame is one comparison of the values
 * under `lo` and `hi` (`take` adds `hi - lo` pairs, `drop` adds none); the last frame is the moment the pointers meet.
 *
 * @param {number[]} input
 * @param {number} limit
 */
export function pairScan(input, limit) {
  const sorted = ascending(input);
  let lo = 0;
  let hi = sorted.length - 1;
  let count = 0;
  const steps = [{ kind: 'start', lo, hi, count, added: 0, sum: 0 }];
  while (lo < hi) {
    const sum = sorted[lo] + sorted[hi];
    if (sum <= limit) {
      const added = hi - lo;
      count += added;
      steps.push({ kind: 'take', lo, hi, count, added, sum });
      lo++;
    } else {
      steps.push({ kind: 'drop', lo, hi, count, added: 0, sum });
      hi--;
    }
  }
  steps.push({ kind: 'done', lo, hi, count, added: 0, sum: 0 });
  return { sorted, steps, count };
}

/** The moves to bring every height to `target`: how far each one is, and the total. */
export function moveCost(values, target) {
  const distances = values.map((v) => Math.abs(v - target));
  return { distances, total: distances.reduce((sum, d) => sum + d, 0) };
}

/** The targets that cost least: every value from `low` to `high` (the two middle values of the sorted list; one value when the count is odd), at `cost` moves. */
export function bestTargets(values) {
  const sorted = ascending(values);
  const low = sorted[Math.floor((sorted.length - 1) / 2)];
  const high = sorted[Math.floor(sorted.length / 2)];
  return { low, high, cost: moveCost(values, low).total };
}

/** The whole number nearest to the average: the tempting target, and the wrong one when a height is far from the rest. */
export const meanTarget = (values) => Math.round(values.reduce((sum, v) => sum + v, 0) / values.length);

/**
 * The total cost at every height where the cost bends, which is the heights themselves: between two neighbouring heights the cost is a straight line, so a line through
 * these points is the whole curve, with no sampling.
 */
export function costCurve(values) {
  const heights = [...new Set(ascending(values))];
  return heights.map((t) => ({ t, cost: moveCost(values, t).total }));
}

/**
 * Every non-empty subset of a sorted list, and for each value the subsets in which it is the largest (the value with the highest position in the subset) and in which it
 * is the smallest. The sum of (largest - smallest) over all the subsets is built up one value at a time as `b[i] * (2^i - 2^(n-1-i))`, and `brute` is the same sum worked
 * out subset by subset. Equal values are told apart by position.
 *
 * @param {number[]} input
 */
export function subsetRoles(input) {
  const sorted = ascending(input);
  const n = sorted.length;
  const subsets = [];
  for (let mask = 1; mask < 1 << n; mask++) {
    const items = [];
    for (let i = 0; i < n; i++) if ((mask >> i) & 1) items.push(i);
    subsets.push({ mask, items, high: items[items.length - 1], low: items[0] });
  }
  let running = 0;
  const steps = sorted.map((value, i) => {
    const asMax = subsets.filter((s) => s.high === i).map((s) => s.mask);
    const asMin = subsets.filter((s) => s.low === i).map((s) => s.mask);
    const contribution = value * (asMax.length - asMin.length);
    running += contribution;
    return { i, value, asMax, asMin, contribution, running };
  });
  const brute = subsets.reduce((sum, s) => sum + sorted[s.high] - sorted[s.low], 0);
  return { sorted, subsets, steps, total: running, brute };
}
