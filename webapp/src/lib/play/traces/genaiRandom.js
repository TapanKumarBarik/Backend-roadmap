// A small seeded random generator (mulberry32) so a piece shows the same numbers on every machine and every visit: the same seed gives the same sequence, which is also
// what lets a test compare it with an independent version written in Python.

/** A function that returns the next number in [0, 1) of the sequence for `seed`. */
export function mulberry32(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A normal (bell curve) number with the given spread from two uniform ones (Box-Muller). */
export function normal(random, std = 1) {
  const u1 = 1 - random(); // in (0, 1], so the logarithm is finite
  const u2 = random();
  return std * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}
