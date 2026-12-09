// The algorithms behind the pieces of lectures 7 and 8 (time and space complexity), as plain functions: the pieces draw what these return, and
// complexity.test.js checks them against the numbers the lectures print. Nothing here knows about the page.

// ── lecture 7: the term that wins, halving, and six loop shapes ──

/** The three terms of 3n² + 5n + 7 for one n, their total, and how much of it the first term is. */
export function termShares(n) {
  const terms = [3 * n * n, 5 * n, 7];
  const total = terms[0] + terms[1] + terms[2];
  return { n, terms, total, shares: terms.map((t) => (t / total) * 100) };
}

/** Halving n (rounding down) until it reaches 1: every value on the way, and how many halvings that took. */
export function halvingRun(n) {
  const values = [n];
  for (let m = n; m > 1;) {
    m = Math.floor(m / 2);
    values.push(m);
  }
  return { values, halvings: values.length - 1, log2: Math.log2(n) };
}

/** The six loop shapes of the lecture, each with the loop itself run for n and the formula the lecture checks it against. */
export const LOOP_KEYS = ['step', 'triangle', 'doubles', 'nlogn', 'sqrt', 'small'];

export function loopCounts(n) {
  const run = {};
  let c = 0;
  for (let i = 0; i < n; i += 3) c += 1;
  run.step = c;
  c = 0;
  for (let i = 0; i < n; i++) for (let j = i; j < n; j++) c += 1;
  run.triangle = c;
  c = 0;
  for (let i = 1; i < n; i *= 2) c += 1;
  run.doubles = c;
  c = 0;
  for (let i = 0; i < n; i++) for (let j = 1; j < n; j *= 2) c += 1;
  run.nlogn = c;
  c = 0;
  for (let i = 1; i * i <= n; i++) c += 1;
  run.sqrt = c;
  c = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < 10; j++) for (let k = 0; k < 10; k++) c += 1;
  run.small = c;
  const formula = {
    step: Math.ceil(n / 3),
    triangle: (n * (n + 1)) / 2,
    doubles: Math.ceil(Math.log2(n)),
    nlogn: n * Math.ceil(Math.log2(n)),
    sqrt: Math.floor(Math.sqrt(n)),
    small: 100 * n
  };
  return LOOP_KEYS.map((key) => ({ key, got: run[key], formula: formula[key] }));
}

// ── lecture 8: the call stack, a set that trades memory for time, and the cost of appends ──

/**
 * A recursion run as a debugger shows it: every call pushes a frame, every return pops one. `states[k]` is the stack after the k-th event (states[0] is the empty
 * stack before the first call), so a piece can draw any step without replaying the run. `kind` is 'sum' (sum_to) or 'halving' (the halvings count).
 */
export function callTrace(kind, n) {
  const events = [];
  const stack = [];
  const states = [{ stack: [], event: null }];
  let deepest = 0;
  const call = (label, body) => {
    stack.push(label);
    deepest = Math.max(deepest, stack.length);
    events.push({ type: 'call', label });
    states.push({ stack: [...stack], event: { type: 'call', label } });
    const value = body();
    stack.pop();
    events.push({ type: 'return', label, value });
    states.push({ stack: [...stack], event: { type: 'return', label, value } });
    return value;
  };
  const sumTo = (m) => call(`sum_to(${m})`, () => (m === 0 ? 0 : m + sumTo(m - 1)));
  const halvings = (m) => call(`halvings(${m})`, () => (m <= 1 ? 0 : 1 + halvings(Math.floor(m / 2))));
  const result = kind === 'sum' ? sumTo(n) : halvings(n);
  return { states, result, deepest, label: kind === 'sum' ? `sum_to(${n})` : `halvings(${n})` };
}

/** Does any pair add up to the target? Every pair, one after the other: `steps` comparisons, and nothing kept. */
export function pairBrute(nums, target) {
  let steps = 0;
  for (let i = 0; i < nums.length; i++) {
    for (let j = i + 1; j < nums.length; j++) {
      steps += 1;
      if (nums[i] + nums[j] === target) return { found: true, steps, kept: 0, pair: [nums[i], nums[j]] };
    }
  }
  return { found: false, steps, kept: 0, pair: null };
}

/** The same question with a set of the numbers seen so far: one look per number. `trace[k]` is the k-th look, with the set as it was before it. */
export function pairSet(nums, target) {
  const seen = new Set();
  const trace = [];
  for (const x of nums) {
    const need = target - x;
    const hit = seen.has(need);
    trace.push({ x, need, hit, seen: [...seen] });
    if (hit) return { found: true, steps: trace.length, kept: seen.size, pair: [need, x], trace };
    seen.add(x);
  }
  return { found: false, steps: trace.length, kept: seen.size, pair: null, trace };
}

/** The cost of n appends to a list whose block grows by doubling ('double') or by 10 slots ('plus10'): the items moved by each append, and the capacity after it. */
export function appendRun(n, kind) {
  const grow = kind === 'double' ? (c) => 2 * c : (c) => c + 10;
  let capacity = 1;
  let size = 0;
  let moves = 0;
  const costs = new Array(n);
  const capacities = new Array(n);
  for (let i = 0; i < n; i++) {
    let cost = 0;
    if (size === capacity) {
      cost = size;
      moves += size;
      capacity = grow(capacity);
    }
    size += 1;
    costs[i] = cost;
    capacities[i] = capacity;
  }
  return { costs, capacities, moves, perAppend: moves / n };
}
