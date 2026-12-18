// The runs behind the binary search pieces (lecture 45): the same loops as the lecture's programs, run on the list the reader picks, with every look recorded.

/** The three questions a halving can ask of a sorted list (lecture 45). */
/** @type {Array<'find' | 'first' | 'bigger'>} */
export const HALVING_MODES = ['find', 'first', 'bigger'];

/**
 * A binary search, step by step. `mode` says what is asked:
 *   'find'    is `target` in the list? `lo` and `hi` are both included and the loop runs while lo <= hi (step 2 of the lecture's first section)
 *   'first'   the first place whose item is not smaller than `target`: `hi` starts at n, the loop runs while lo < hi (Sorted Insert Position)
 *   'bigger'  the first place whose item is bigger than `target`: the same loop with > in place of >=
 * Every step is the range before the look (`lo`, `hi`), the place looked at (`mid`) and its item (`x`), what the look said (`outcome`: 'found', 'smaller' or 'bigger' for
 * 'find'; 'yes' or 'no' for the others) and the number of looks so far. The last step is kind 'done'. `scan` is what reading from the left would have cost.
 *
 * @param {number[]} values  sorted, smallest first
 * @param {number} target
 * @param {'find' | 'first' | 'bigger'} mode
 */
export function halvingRun(values, target, mode) {
  const n = values.length;
  const steps = [];
  let looks = 0;
  let lo = 0;
  let hi = mode === 'find' ? n - 1 : n;
  const open = () => (mode === 'find' ? lo <= hi : lo < hi);
  steps.push({ kind: 'start', lo, hi, looks });
  let place = -1;
  while (open()) {
    const mid = Math.floor((lo + hi) / 2);
    const x = values[mid];
    looks++;
    /** @type {string} */
    let outcome;
    const before = { lo, hi };
    if (mode === 'find') {
      outcome = x === target ? 'found' : x < target ? 'smaller' : 'bigger';
      if (outcome === 'found') place = mid;
      else if (outcome === 'smaller') lo = mid + 1;
      else hi = mid - 1;
    } else {
      outcome = (mode === 'first' ? x >= target : x > target) ? 'yes' : 'no';
      if (outcome === 'yes') hi = mid;
      else lo = mid + 1;
    }
    steps.push({ kind: 'look', ...before, mid, x, outcome, looks, nextLo: lo, nextHi: hi });
    if (outcome === 'found') break;
  }
  const result = mode === 'find' ? place : lo;
  // reading from the left: the first item not smaller than the target (find: also stopping at a bigger one), or the whole list
  let scan = n;
  for (let i = 0; i < n; i++) {
    if (mode === 'bigger' ? values[i] > target : values[i] >= target) { scan = i + 1; break; }
  }
  steps.push({ kind: 'done', lo, hi, looks, result });
  return { steps, looks, result, scan };
}

/**
 * The single element of a sorted list in which every value stands twice except one (lecture 45): halving on the pair numbers, where pair k is the places 2k and 2k + 1. Every
 * step is the range of pairs before the look (`lo`, `hi`), the pair looked at (`mid`), its two items (`a`, `b`), whether they match, and the looks so far; the last step is
 * kind 'done', with the single `value` and its `place`.
 *
 * @param {number[]} values
 */
export function singlePairsRun(values) {
  const steps = [];
  let lo = 0;
  let hi = (values.length - 1) >> 1;
  let looks = 0;
  steps.push({ kind: 'start', lo, hi, looks });
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    looks++;
    const a = values[2 * mid];
    const b = values[2 * mid + 1];
    const same = a === b;
    const before = { lo, hi };
    if (same) lo = mid + 1;
    else hi = mid;
    steps.push({ kind: 'look', ...before, mid, a, b, same, looks, nextLo: lo, nextHi: hi });
  }
  const place = 2 * lo;
  steps.push({ kind: 'done', lo, hi, looks, value: values[place], place });
  // reading the pairs from the left: one look per pair until a pair does not match (the last item stands alone)
  let scan = 0;
  for (let i = 0; i < values.length - 1; i += 2) {
    scan++;
    if (values[i] !== values[i + 1]) break;
  }
  return { steps, looks, value: values[place], place, scan };
}
