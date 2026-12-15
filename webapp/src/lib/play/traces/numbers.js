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
