// Python's random.randrange(n) and random.choice(seq) on top of the Mersenne Twister of genaiPyRandom.js, so a piece can repeat a lesson's own `rng.randrange(...)` and `rng.choice(...)`
// and print what Python printed. CPython draws a number below n by taking k = n.bit_length() random bits and drawing again while the result is not below n.

/** getrandbits(k) for 1 <= k <= 32: the top k bits of the next 32-bit draw. */
const bits = (rng, k) => rng.uint32() >>> (32 - k);

/** random.Random._randbelow(n): a whole number from 0 to n - 1. */
export function randBelow(rng, n) {
  if (!(n >= 1) || n > 4294967295) throw new RangeError(`randBelow needs 1 <= n < 2^32, got ${n}`);
  const k = 32 - Math.clz32(n); // n.bit_length() for n < 2^32
  let r = bits(rng, k);
  while (r >= n) r = bits(rng, k);
  return r;
}

/** random.Random.randrange(n). */
export const randRange = (rng, n) => randBelow(rng, n);

/** random.Random.choice(items). */
export const choice = (rng, items) => items[randBelow(rng, items.length)];
