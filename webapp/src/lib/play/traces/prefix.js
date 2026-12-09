// The algorithms behind the pieces about prefix sums and carry forward (lectures 11 and 12), as plain functions the pieces draw and prefix.test.js checks against the numbers the lectures print.

// ── lecture 11: prefix sums, carry forward, the difference array ──

/** P[0] = 0 and P[k + 1] = P[k] + a[k]: P[k] is the sum of the first k items. */
export function prefixArray(a) {
  const P = [0];
  for (const x of a) P.push(P[P.length - 1] + x);
  return P;
}

/** The sum of a[l..r], both ends included, from the prefix array: the first r + 1 items minus the first l. */
export function rangeSum(P, l, r) {
  return { total: P[r + 1] - P[l], high: P[r + 1], low: P[l] };
}

/** Counting the pairs i < j with s[i] === first and s[j] === second, one character at a time, carrying how many `first` have been seen. */
export function carryForwardPairs(s, first = 'A', second = 'G') {
  let seen = 0;
  let pairs = 0;
  return [...s].map((ch, i) => {
    const before = pairs;
    if (ch === first) seen += 1;
    else if (ch === second) pairs += seen;
    return { i, ch, seen, pairs, gained: pairs - before, kind: ch === first ? 'first' : ch === second ? 'second' : 'other' };
  });
}

/** Many "add v to a[l..r]" updates on n zeros. `steps[k]` is the state after the first k updates: the difference array D and the array it stands for (the prefix sums of D). */
export function differenceRun(n, updates) {
  const D = new Array(n + 1).fill(0);
  const steps = [{ update: null, D: [...D], array: new Array(n).fill(0), touched: [], naiveSteps: 0, diffSteps: 0 }];
  let naiveSteps = 0;
  let diffSteps = 0;
  updates.forEach(([l, r, v], k) => {
    D[l] += v;
    D[r + 1] -= v;
    naiveSteps += r - l + 1;
    diffSteps += 2;
    let running = 0;
    const array = D.slice(0, n).map((d) => (running += d));
    steps.push({ update: { l, r, v, k }, D: [...D], array, touched: [l, r + 1], naiveSteps, diffSteps });
  });
  return { steps, final: steps[steps.length - 1].array, D };
}

// ── lecture 12: leaders, windows, pairs of prefixes ──

/** Walking the towers from the sea (the right end), carrying the tallest seen so far. `steps[k]` is the state after the first k towers have been looked at; `steps[0]` is before any. */
export function leaderRun(heights) {
  const n = heights.length;
  const steps = [{ i: null, tallest: null, leader: false, found: [] }];
  let tallest = -Infinity;
  const found = [];
  for (let i = n - 1; i >= 0; i--) {
    const leader = heights[i] > tallest;
    if (leader) {
      found.push(i);
      tallest = heights[i];
    }
    steps.push({ i, tallest, leader, found: [...found] });
  }
  return { steps, leaders: found.map((i) => heights[i]).reverse(), indexes: [...found].reverse() };
}

/** How many comparisons looking to the right from every tower makes (stopping at the first tower that blocks the view). */
export function leaderBruteComparisons(heights) {
  let steps = 0;
  for (let i = 0; i < heights.length; i++) {
    for (let j = i + 1; j < heights.length; j++) {
      steps += 1;
      if (heights[j] >= heights[i]) break;
    }
  }
  return steps;
}

/** Every window of k items by sliding: the first window added up once, then each step adds the item that comes in and takes away the one that leaves. */
export function windowRun(a, k) {
  const steps = [];
  let sum = a.slice(0, k).reduce((x, y) => x + y, 0);
  steps.push({ start: 0, sum, entering: null, leaving: null });
  for (let i = k; i < a.length; i++) {
    sum += a[i] - a[i - k];
    steps.push({ start: i - k + 1, sum, entering: i, leaving: i - k });
  }
  const sums = steps.map((s) => s.sum);
  const least = sums.indexOf(Math.min(...sums));
  return { steps, sums, least: { start: least, sum: sums[least], average: sums[least] / k } };
}

/** The remainder of x mod 2, 0 or 1, even for a negative x (JavaScript's % is not). */
export const parity = (x) => ((x % 2) + 2) % 2;

/** Counting the subarrays with an even sum by reading the prefix sums one at a time: a prefix pairs with every earlier prefix of its own parity. `steps[k]` has read P[0..k]. */
export function evenPairRun(a) {
  const P = prefixArray(a);
  const counts = [0, 0];
  let total = 0;
  const steps = P.map((p, k) => {
    const same = [];
    for (let j = 0; j < k; j++) if (parity(P[j]) === parity(p)) same.push(j);
    counts[parity(p)] += 1;
    total += same.length;
    return { k, p, parity: parity(p), same, total, evens: counts[0], odds: counts[1] };
  });
  return { P, steps, total, evens: counts[0], odds: counts[1] };
}
