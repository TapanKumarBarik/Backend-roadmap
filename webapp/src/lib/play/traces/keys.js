// The step-by-step runs behind the interactive pieces of More Problems on Hashing (lecture 20). Each is the real algorithm, run once, with every state it passes through written
// down, so a piece only draws what it is told and can never show something the code would not do. The lecture prints the same numbers and keys.test.js holds them together.

/**
 * Counting the runs of a list that add up to k with a map of running totals. P[b] - P[a] is the sum of the values at places a to b - 1, so a run that ends at place b and adds up to k
 * starts at every earlier place a with P[a] = P[b] - k. The map holds how many times each total has appeared, starts with the total 0, and is asked BEFORE the new total is stored.
 *
 * @param {number[]} values
 * @param {number} k
 */
export function prefixCount(values, k) {
  /** @type {Map<number, number[]>} */
  const places = new Map([[0, [0]]]);
  const totals = [0];
  const table = () => [...places].map(([total, at]) => /** @type {[number, number]} */ ([total, at.length]));
  /** @type {Array<{ kind: 'start' | 'value' | 'done', i: number, x?: number, total: number, need?: number, hits: number, starts: number[], runs: Array<[number, number]>, count: number, seen: Array<[number, number]> }>} */
  const steps = [{ kind: 'start', i: 0, total: 0, hits: 0, starts: [], runs: [], count: 0, seen: table() }];
  let total = 0;
  let count = 0;
  for (let i = 1; i <= values.length; i += 1) {
    const x = values[i - 1];
    total += x;
    totals.push(total);
    const need = total - k;
    const starts = places.get(need) ?? [];
    count += starts.length;
    // the run from place a to place i has the values at places a .. i - 1
    const runs = /** @type {Array<[number, number]>} */ (starts.map((a) => [a, i - 1]));
    places.set(total, [...(places.get(total) ?? []), i]);
    steps.push({ kind: 'value', i, x, total, need, hits: starts.length, starts: starts.slice(), runs, count, seen: table() });
  }
  steps.push({ kind: 'done', i: values.length, total, hits: 0, starts: [], runs: [], count, seen: table() });
  return { totals, steps, count };
}

/**
 * The longest run of consecutive whole numbers (x, x + 1, x + 2, ...) among numbers given in any order. Every number is visited once, in the order of the list (repeats are skipped:
 * the numbers go into a set first). With `onlyStarts` a number first asks whether x - 1 is in the set, and if it is the number is in the middle of a run and is skipped; without it every
 * number counts upward on its own. `looks` counts the questions "is this number in the set?" the way the lecture's program does.
 *
 * @param {number[]} values
 * @param {boolean} onlyStarts
 */
export function runStarts(values, onlyStarts) {
  const order = [...new Set(values)];
  const set = new Set(order);
  /** @type {Array<{ kind: 'start' | 'skip' | 'walk' | 'done', x?: number, run?: number[], length?: number, spent: number, looks: number, best: number, bestRun: number[] }>} */
  const steps = [{ kind: 'start', spent: 0, looks: 0, best: 0, bestRun: [] }];
  let looks = 0;
  let best = 0;
  /** @type {number[]} */
  let bestRun = [];
  for (const x of order) {
    let spent = 0;
    if (onlyStarts) {
      spent += 1;
      if (set.has(x - 1)) {
        looks += spent;
        steps.push({ kind: 'skip', x, spent, looks, best, bestRun: bestRun.slice() });
        continue;
      }
    }
    let length = 1;
    spent += 1;
    while (set.has(x + length)) {
      length += 1;
      spent += 1;
    }
    looks += spent;
    const run = Array.from({ length }, (_, i) => x + i);
    if (length > best) {
      best = length;
      bestRun = run;
    }
    steps.push({ kind: 'walk', x, run, length, spent, looks, best, bestRun: bestRun.slice() });
  }
  steps.push({ kind: 'done', spent: 0, looks, best, bestRun: bestRun.slice() });
  return { distinct: [...set].sort((a, b) => a - b), order, steps, best, bestRun, looks };
}

/**
 * How many different numbers are in each window of k neighbours, with a map from each number to how often it is in the window. A step adds the number entering on the right and removes
 * the number leaving on the left (the key goes when its count reaches 0, or the size of the map would count it). `updates` counts the additions and the removals.
 *
 * @param {number[]} values
 * @param {number} k
 */
export function windowCounts(values, k) {
  /** @type {Map<number, number>} */
  const count = new Map();
  const table = () => [...count];
  /** @type {Array<{ kind: 'start' | 'step' | 'done', i: number, added?: number, addedCount?: number, removed?: number, removedCount?: number, deleted?: boolean, window: [number, number] | null, distinct: number | null, answers: number[], updates: number, table: Array<[number, number]> }>} */
  const steps = [{ kind: 'start', i: -1, window: null, distinct: null, answers: [], updates: 0, table: [] }];
  /** @type {number[]} */
  const answers = [];
  let updates = 0;
  for (let i = 0; i < values.length; i += 1) {
    const added = values[i];
    count.set(added, (count.get(added) ?? 0) + 1);
    updates += 1;
    const addedCount = /** @type {number} */ (count.get(added));
    /** @type {number | undefined} */
    let removed;
    /** @type {number | undefined} */
    let removedCount;
    let deleted = false;
    if (i >= k) {
      removed = values[i - k];
      removedCount = /** @type {number} */ (count.get(removed)) - 1;
      updates += 1;
      if (removedCount === 0) {
        count.delete(removed);
        deleted = true;
      } else {
        count.set(removed, removedCount);
      }
    }
    const complete = i >= k - 1;
    if (complete) answers.push(count.size);
    steps.push({ kind: 'step', i, added, addedCount, removed, removedCount, deleted, window: complete ? [i - k + 1, i] : [0, i], distinct: complete ? count.size : null, answers: answers.slice(), updates, table: table() });
  }
  steps.push({ kind: 'done', i: values.length - 1, window: null, distinct: null, answers: answers.slice(), updates, table: table() });
  return { steps, answers, updates, windows: answers.length };
}
