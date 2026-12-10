// The step-by-step runs behind the interactive pieces of Introduction to Hashing (lecture 19). Each is the real algorithm, run once, with every state it passes through written
// down, so a piece only draws what it is told and can never show something the code would not do. The lecture prints the same numbers and hashing.test.js holds them together.

/**
 * Putting keys into a table of `m` buckets, key mod m, each bucket a list of the keys that landed in it (a hash set with chaining). Keys are distinct whole numbers of 0 or more.
 * Finding the key at place p of its bucket takes p looks, so `looks` (all the keys found once each) is the sum over buckets of c(c + 1) / 2.
 *
 * @param {number[]} keys
 * @param {number} m
 */
export function hashTable(keys, m) {
  /** @type {number[][]} */
  const buckets = Array.from({ length: m }, () => []);
  const copy = () => buckets.map((b) => b.slice());
  /** @type {Array<{ kind: 'start' | 'put' | 'done', key?: number, bucket?: number, before?: number[], collided?: boolean, buckets: number[][], collisions: number, longest: number }>} */
  const steps = [{ kind: 'start', buckets: copy(), collisions: 0, longest: 0 }];
  let collisions = 0;
  let longest = 0;
  for (const key of keys) {
    const bucket = key % m;
    const before = buckets[bucket].slice();
    buckets[bucket].push(key);
    const collided = before.length > 0;
    if (collided) collisions += 1;
    longest = Math.max(longest, buckets[bucket].length);
    steps.push({ kind: 'put', key, bucket, before, collided, buckets: copy(), collisions, longest });
  }
  const used = buckets.filter((b) => b.length > 0).length;
  const looks = buckets.reduce((sum, b) => sum + (b.length * (b.length + 1)) / 2, 0);
  steps.push({ kind: 'done', buckets: copy(), collisions, longest });
  return { m, keys, steps, buckets, collisions, longest, used, looks };
}

/** How many keys a lookup compares in a table made by `hashTable` before it knows the answer. */
export function lookup(buckets, key) {
  const chain = buckets[key % buckets.length];
  const at = chain.indexOf(key);
  return at === -1 ? { found: false, looks: chain.length } : { found: true, looks: at + 1 };
}

/**
 * Finding two values that add up to `target` in one pass: for each value, look up `target - value` among the values already passed (value -> index), and only then store the value,
 * so a value never pairs with itself.
 *
 * @param {number[]} values
 * @param {number} target
 */
export function pairLookup(values, target) {
  /** @type {Map<number, number>} */
  const seen = new Map();
  const table = () => [...seen];
  /** @type {Array<{ kind: 'start' | 'miss' | 'found' | 'none', j?: number, value?: number, need?: number, at?: number, seen: Array<[number, number]> }>} */
  const steps = [{ kind: 'start', seen: [] }];
  for (let j = 0; j < values.length; j += 1) {
    const value = values[j];
    const need = target - value;
    const at = seen.get(need);
    if (at !== undefined) {
      steps.push({ kind: 'found', j, value, need, at, seen: table() });
      return { steps, pair: [at, j], lookups: j + 1 };
    }
    steps.push({ kind: 'miss', j, value, need, seen: table() });
    seen.set(value, j);
  }
  steps.push({ kind: 'none', seen: table() });
  return { steps, pair: null, lookups: values.length };
}

/**
 * The longest run of a list that adds up to zero, found by running totals: P[k] is the sum of the first k values, and the values between two equal totals add up to zero. A map from
 * each total to the FIRST k it appeared at is all the memory it needs (the first gives the longest run).
 *
 * @param {number[]} values
 */
export function totalTwice(values) {
  /** @type {Map<number, number>} */
  const first = new Map([[0, 0]]);
  const totals = [0];
  /** @type {Array<{ kind: 'start' | 'new' | 'repeat' | 'done', k: number, total: number, start?: number, length?: number, better?: boolean, best: number, where: [number, number] | null }>} */
  const steps = [{ kind: 'start', k: 0, total: 0, best: 0, where: null }];
  let total = 0;
  let best = 0;
  /** @type {[number, number] | null} */
  let where = null;
  for (let k = 1; k <= values.length; k += 1) {
    total += values[k - 1];
    totals.push(total);
    const start = first.get(total);
    if (start === undefined) {
      first.set(total, k);
      steps.push({ kind: 'new', k, total, best, where });
    } else {
      const length = k - start;
      const better = length > best;
      if (better) { best = length; where = [start, k - 1]; }
      steps.push({ kind: 'repeat', k, total, start, length, better, best, where });
    }
  }
  steps.push({ kind: 'done', k: values.length, total, best, where });
  return { totals, steps, best, where };
}
