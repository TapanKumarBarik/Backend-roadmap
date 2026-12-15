// The traces behind the pieces of the number lectures of Advanced DSA 1 (modular arithmetic, GCD, primes, combinatorics). Plain functions of numbers, so that a test can check them against what a lecture prints.

/**
 * Counting the pairs i < j whose sum is divisible by `m`, one item at a time (lecture 34): an item with remainder r pairs with every earlier item whose remainder is (m − r) mod m, so the program carries how many items had each remainder.
 * `earlier` is the number of earlier items that pair with this one, `seen` the counts after this item has been counted.
 *
 * @param {number[]} values
 * @param {number} m
 */
export function pairRemainderSteps(values, m) {
  const seen = new Array(m).fill(0);
  let total = 0;
  /** @type {Array<{ i: number | null, r: number | null, need: number | null, earlier: number, total: number, seen: number[] }>} */
  const steps = [{ i: null, r: null, need: null, earlier: 0, total, seen: [...seen] }];
  values.forEach((x, i) => {
    const r = x % m;
    const need = (m - r) % m;
    const earlier = seen[need];
    total += earlier;
    seen[r] += 1;
    steps.push({ i, r, need, earlier, total, seen: [...seen] });
  });
  return { steps, total };
}

/**
 * Deleting one item to leave the biggest gcd (lecture 35): the gcd of everything but a[i] is the gcd of the part before i and the part after i, so two arrays carry the gcd of every prefix and every suffix.
 * `prefix[i]` is the gcd of a[0 .. i − 1] and `suffix[i]` the gcd of a[i .. n − 1] (both 0 for an empty part). One step per deleted item: `without` = gcd(prefix[i], suffix[i + 1]); `best` and `at` are the winner so far.
 *
 * @param {number[]} values
 */
export function deleteOneSteps(values) {
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const n = values.length;
  const prefix = new Array(n + 1).fill(0);
  const suffix = new Array(n + 1).fill(0);
  for (let i = 0; i < n; i++) prefix[i + 1] = gcd(prefix[i], values[i]);
  for (let i = n - 1; i >= 0; i--) suffix[i] = gcd(suffix[i + 1], values[i]);
  let best = 0;
  let at = 0;
  /** @type {Array<{ i: number | null, left: number, right: number, without: number, best: number, at: number }>} */
  const steps = [{ i: null, left: 0, right: 0, without: 0, best, at }];
  values.forEach((_, i) => {
    const without = gcd(prefix[i], suffix[i + 1]);
    if (without > best) { best = without; at = i; }
    steps.push({ i, left: prefix[i], right: suffix[i + 1], without, best, at });
  });
  return { steps, prefix, suffix, best, at };
}
