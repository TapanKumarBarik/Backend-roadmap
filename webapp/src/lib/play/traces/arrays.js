// The algorithms behind the pieces about arrays (lectures 9 to 15), as plain functions the pieces draw and arrays.test.js checks against the numbers the lectures print.

// ── lecture 9: a dynamic array growing, reversing and rotating in place, names and boxes ──

/** Appending `values` one at a time to a dynamic array that starts with room for one item and doubles when full. Every step says what the block looked like after it. */
export function growthRun(values) {
  let capacity = 1;
  let block = [null];
  let size = 0;
  let copiedTotal = 0;
  return values.map((value) => {
    let copied = 0;
    let old = null;
    if (size === capacity) {
      old = block;
      block = new Array(capacity * 2).fill(null);
      for (let i = 0; i < size; i++) block[i] = old[i];
      copied = size;
      copiedTotal += copied;
      capacity *= 2;
    }
    block[size] = value;
    size += 1;
    return { value, size, capacity, copied, copiedTotal, block: [...block], old: old ? [...old] : null };
  });
}

/** Reversing each `[lo, hi]` of `phases` in place, one swap at a time. `steps[0]` is the array before any swap. */
export function reverseSteps(values, phases) {
  const a = [...values];
  const steps = [{ array: [...a], phase: -1, lo: -1, hi: -1 }];
  phases.forEach(([from, to], phase) => {
    for (let lo = from, hi = to; lo < hi; lo++, hi--) {
      [a[lo], a[hi]] = [a[hi], a[lo]];
      steps.push({ array: [...a], phase, lo, hi });
    }
  });
  return steps;
}

/** The three reversals that rotate n items left by k (lecture 9): the first k, the rest, then all of them. k is reduced mod n first. */
export function rotationPhases(n, k) {
  const shift = n === 0 ? 0 : ((k % n) + n) % n;
  return shift === 0 ? [] : [[0, shift - 1], [shift, n - 1], [0, n - 1]];
}

/** Writes made by the three ways of rotating n items left by k that the lecture compares. */
export function rotationWrites(n, k) {
  const shift = n === 0 ? 0 : k % n;
  const swaps = rotationPhases(n, k).reduce((total, [lo, hi]) => total + Math.floor((hi - lo + 1) / 2), 0);
  return { copy: n, stepByStep: n * shift, reversals: 2 * swaps };
}

/**
 * A few lines of code run for real on real arrays, and after each line the names, the boxes they point to and what is in each box. A box keeps its letter for the
 * whole run (by identity, not by what it holds), so two names for one list show as two names on one box.
 */
export function referenceRun(lines) {
  const env = {};
  const letters = new Map();
  const letterOf = (array) => {
    if (!letters.has(array)) letters.set(array, String.fromCharCode(65 + letters.size));
    return letters.get(array);
  };
  const steps = [{ code: '', names: [], boxes: [] }];
  for (const [code, run] of lines) {
    run(env);
    const names = Object.entries(env).map(([name, value]) => ({ name, box: letterOf(value) }));
    const boxes = [];
    const visit = (array) => {
      const id = letterOf(array);
      if (boxes.some((box) => box.id === id)) return;
      const box = { id, items: array.map((item) => (Array.isArray(item) ? { ref: letterOf(item) } : item)) };
      boxes.push(box);
      array.forEach((item) => { if (Array.isArray(item)) visit(item); });
    };
    Object.values(env).forEach(visit);
    boxes.sort((a, b) => a.id.localeCompare(b.id));
    steps.push({ code, names, boxes, env: Object.fromEntries(Object.entries(env).map(([k, v]) => [k, JSON.parse(JSON.stringify(v))])), same: Object.values(env).some((v, i, all) => all.indexOf(v) !== i) });
  }
  return steps;
}

/** The two runs of the references piece: the lecture's prices, alias and copy; and a copy of a list of lists, which shares the inner lists. */
export const REFERENCE_SCENARIOS = {
  lists: [
    ['prices = [100, 200, 300]', (e) => { e.prices = [100, 200, 300]; }],
    ['alias = prices', (e) => { e.alias = e.prices; }],
    ['copy = prices[:]', (e) => { e.copy = e.prices.slice(); }],
    ['alias[0] = 999', (e) => { e.alias[0] = 999; }]
  ],
  nested: [
    ['grid = [[1, 2], [3, 4]]', (e) => { e.grid = [[1, 2], [3, 4]]; }],
    ['shallow = grid[:]', (e) => { e.shallow = e.grid.slice(); }],
    ['shallow[0][0] = 99', (e) => { e.shallow[0][0] = 99; }],
    ['shallow[1] = [7, 8]', (e) => { e.shallow[1] = [7, 8]; }]
  ]
};

// ── lecture 10: subarrays, the contribution of each item, and Kadane's algorithm ──

/** The sum of a[i..j] for every subarray, as `sums[i][j]` (only j >= i is set), found by extending a running sum. */
export function subarraySums(a) {
  return a.map((_, i) => {
    const row = new Array(a.length).fill(null);
    let sum = 0;
    for (let j = i; j < a.length; j++) {
      sum += a[j];
      row[j] = sum;
    }
    return row;
  });
}

/** How many subarrays contain each item, (i + 1) × (n - i), and the total of all subarray sums that comes from adding each item's value that many times. */
export function contributions(a) {
  const n = a.length;
  const counts = a.map((_, i) => (i + 1) * (n - i));
  return { counts, parts: a.map((v, i) => v * counts[i]), total: a.reduce((sum, v, i) => sum + v * counts[i], 0) };
}

/** Kadane's algorithm: the best sum of a subarray that ends at each index, and the best sum anywhere (the lecture's trace). `fresh` marks where it starts a new run. */
export function kadaneSteps(a) {
  let here = a[0];
  let best = a[0];
  let start = 0;
  let bestStart = 0;
  let bestEnd = 0;
  const steps = [{ i: 0, value: a[0], previous: null, here, best, start, fresh: true, improved: false, bestStart, bestEnd }];
  for (let i = 1; i < a.length; i++) {
    const previous = here;
    const fresh = here < 0;
    if (fresh) { here = a[i]; start = i; } else here += a[i];
    const improved = here > best;
    if (improved) { best = here; bestStart = start; bestEnd = i; }
    steps.push({ i, value: a[i], previous, here, best, start, fresh, improved, bestStart, bestEnd });
  }
  return { steps, best, lo: bestStart, hi: bestEnd };
}

// ── lecture 31: rain water with two pointers, and the first missing positive by swaps ──

/**
 * Rain water with two pointers and three numbers (lecture 31): work in from both ends, and always move the end whose bar is lower (the left one when they are equal). The bar it
 * leaves holds `tallest so far on that side − its own height`. The two pointers end on the same bar, a tallest bar of the row, which holds nothing.
 * `water[k]` is null until bar k has been worked out.
 *
 * @param {number[]} heights
 */
export function rainPointersSteps(heights) {
  let lo = 0;
  let hi = heights.length - 1;
  let left = 0;
  let right = 0;
  let total = 0;
  /** @type {Array<number | null>} */
  const water = heights.map(() => null);
  /** @type {Array<{ kind: 'start' | 'left' | 'right' | 'meet', lo: number, hi: number, left: number, right: number, at: number | null, add: number, total: number, water: Array<number | null>, tall: number | null, other: number | null }>} */
  const steps = [{ kind: 'start', lo, hi, left, right, at: null, add: 0, total, water: [...water], tall: null, other: null }];
  while (lo < hi) {
    /** @type {'left' | 'right'} */
    let kind;
    let at;
    let add;
    let other;
    if (heights[lo] <= heights[hi]) {
      kind = 'left';
      other = heights[hi];
      left = Math.max(left, heights[lo]);
      add = left - heights[lo];
      at = lo;
      lo++;
    } else {
      kind = 'right';
      other = heights[lo];
      right = Math.max(right, heights[hi]);
      add = right - heights[hi];
      at = hi;
      hi--;
    }
    water[at] = add;
    total += add;
    steps.push({ kind, lo, hi, left, right, at, add, total, water: [...water], tall: kind === 'left' ? left : right, other });
  }
  if (heights.length > 0) {
    water[lo] = 0;
    steps.push({ kind: 'meet', lo, hi, left, right, at: lo, add: 0, total, water: [...water], tall: null, other: null });
  }
  return { steps, total };
}

/**
 * The first missing positive by putting each value v in 1..n at index v − 1 (lecture 31). A step is one swap (the value now at `j` is home for good) and the last step is the scan
 * for the first index whose value is not index + 1. `i` is the index the loop is working on.
 *
 * @param {number[]} values
 */
export function firstMissingSteps(values) {
  const a = [...values];
  const n = a.length;
  /** @type {Array<{ kind: 'start' | 'swap' | 'answer', a: number[], i: number | null, j: number | null, answer: number | null }>} */
  const steps = [{ kind: 'start', a: [...a], i: null, j: null, answer: null }];
  for (let i = 0; i < n; i++) {
    while (a[i] >= 1 && a[i] <= n && a[a[i] - 1] !== a[i]) {
      const j = a[i] - 1;
      [a[i], a[j]] = [a[j], a[i]];
      steps.push({ kind: 'swap', a: [...a], i, j, answer: null });
    }
  }
  let answer = n + 1;
  for (let i = 0; i < n; i++) {
    if (a[i] !== i + 1) { answer = i + 1; break; }
  }
  steps.push({ kind: 'answer', a: [...a], i: null, j: null, answer });
  return { steps, answer, swaps: steps.length - 2 };
}

// ── lecture 32: picking B items from the two ends ──

/**
 * Taking exactly `b` items from the ends of `a`: `k` from the front and `b - k` from the back (lecture 32). It starts with all `b` from the front and moves one item at a time
 * from the front to the back, so each step changes the total by two numbers: `+ the new back item − the front item let go`. `back` is the index of the item that came in.
 *
 * @param {number[]} a
 * @param {number} b
 */
export function pickSidesSteps(a, b) {
  const n = a.length;
  let total = 0;
  for (let i = 0; i < b; i++) total += a[i];
  let best = total;
  let bestK = b;
  /** @type {Array<{ k: number, total: number, best: number, bestK: number, out: number | null, back: number | null }>} */
  const steps = [{ k: b, total, best, bestK, out: null, back: null }];
  for (let k = b - 1; k >= 0; k--) {
    const back = n - (b - k);
    total += a[back] - a[k];
    if (total > best) { best = total; bestK = k; }
    steps.push({ k, total, best, bestK, out: k, back });
  }
  return { steps, best, bestK };
}
