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

/**
 * The smallest item of a rotated sorted list of different numbers, by halving (lecture 46): the question "is a[i] <= the last item?" answers no for the first run and yes from the
 * smallest item on, so the first yes is the rotation point. Every step is the range before the look (`lo`, `hi`), the place looked at (`mid`), its item (`x`), the answer (`yes`)
 * and the looks so far; the last step is kind 'done' with the place of the smallest item.
 *
 * @param {number[]} values
 */
export function rotatedRun(values) {
  const last = values[values.length - 1];
  const steps = [];
  let lo = 0;
  let hi = values.length - 1;
  let looks = 0;
  steps.push({ kind: 'start', lo, hi, looks, last });
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    looks++;
    const x = values[mid];
    const yes = x <= last;
    const before = { lo, hi };
    if (yes) hi = mid;
    else lo = mid + 1;
    steps.push({ kind: 'look', ...before, mid, x, yes, looks, last, nextLo: lo, nextHi: hi });
  }
  steps.push({ kind: 'done', lo, hi, looks, last, place: lo, value: values[lo] });
  return { steps, looks, place: lo, value: values[lo] };
}

/** The questions the answer piece searches (lecture 46): the answer is a number, and the candidates are 0, 1, 2, ... or 1, 2, 3, ... up to a bound. */
/** @type {Array<'sqrt' | 'magical'>} */
export const ANSWER_KINDS = ['sqrt', 'magical'];

const gcd = (p, q) => (q === 0 ? p : gcd(q, p % q));

/**
 * A binary search on the answer, step by step (lecture 46). Each candidate gets a yes/no question that only turns from no to yes as the candidate grows, and the first yes is
 * found by halving, as in the first place not smaller than a target:
 *   'sqrt'     params { n }: is x * x bigger than n? The root is the candidate before the first yes. Candidates 0 .. n + 1 (at most 16 are drawn, so n <= 224).
 *   'magical'  params { a, b, c }: are there at least a numbers up to x divisible by b or c? The a-th such number is the first yes. Candidates 1 .. a * min(b, c).
 * Every step is the candidates still possible (`lo`, `hi`), the candidate tried (`mid`), a `detail` number (x * x, or how many up to x), and the answer to the question.
 *
 * @param {'sqrt' | 'magical'} kind
 * @param {{ n?: number, a?: number, b?: number, c?: number }} params
 */
export function answerRun(kind, params) {
  const first = kind === 'sqrt' ? 0 : 1;
  const bound = kind === 'sqrt' ? (params.n ?? 0) + 1 : (params.a ?? 1) * Math.min(params.b ?? 1, params.c ?? 1);
  /** @param {number} x */
  const detail = (x) => {
    if (kind === 'sqrt') return x * x;
    const b = params.b ?? 1;
    const c = params.c ?? 1;
    return Math.floor(x / b) + Math.floor(x / c) - Math.floor(x / ((b * c) / gcd(b, c)));
  };
  /** @param {number} x */
  const yes = (x) => (kind === 'sqrt' ? detail(x) > (params.n ?? 0) : detail(x) >= (params.a ?? 1));
  const steps = [];
  let lo = first;
  let hi = bound;
  let looks = 0;
  steps.push({ kind: 'start', lo, hi, looks });
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2); // not a shift: the candidates can pass 2^31
    looks++;
    const answer = yes(mid);
    const before = { lo, hi };
    if (answer) hi = mid;
    else lo = mid + 1;
    steps.push({ kind: 'look', ...before, mid, detail: detail(mid), yes: answer, looks, nextLo: lo, nextHi: hi });
  }
  const result = kind === 'sqrt' ? lo - 1 : lo;
  steps.push({ kind: 'done', lo, hi, looks, result });
  return { steps, looks, result, first, bound };
}

/**
 * Allocate Books by halving on the limit (lecture 47). For a limit x on the pages of one student, the greedy cut reads the books in order and starts a new student when the next book would
 * go over x; `needed` is how many students that takes. The question "do `students` students suffice for x?" answers no, ..., no, yes, ..., yes as x grows, and the first yes is the answer.
 * Every look step is the range of limits before it (`lo`, `hi`), the limit tried (`mid`), the student each book went to (`group`, from 0), the pages each student reads (`loads`), the
 * number of students needed, whether that is enough (`ok`) and the looks so far; the last step is kind 'done' with the smallest limit.
 *
 * @param {number[]} pages
 * @param {number} students
 */
export function splitRun(pages, students) {
  let lo = Math.max(...pages);
  let hi = pages.reduce((sum, p) => sum + p, 0);
  const steps = [];
  let looks = 0;
  steps.push({ kind: 'start', lo, hi, looks });
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    looks++;
    /** @type {number[]} */
    const group = [];
    /** @type {number[]} */
    const loads = [0];
    for (const p of pages) {
      if (loads[loads.length - 1] + p > mid) loads.push(0);
      loads[loads.length - 1] += p;
      group.push(loads.length - 1);
    }
    const needed = loads.length;
    const ok = needed <= students;
    const before = { lo, hi };
    if (ok) hi = mid;
    else lo = mid + 1;
    steps.push({ kind: 'look', ...before, mid, group, loads, needed, ok, looks, nextLo: lo, nextHi: hi });
  }
  steps.push({ kind: 'done', lo, hi, looks, limit: lo });
  return { steps, looks, limit: lo };
}
