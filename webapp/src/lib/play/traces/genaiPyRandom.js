// CPython's random.Random, written out in JavaScript: the Mersenne Twister (MT19937) seeded the way random.seed(n) seeds it, random() as 53 bits from two draws, and
// gauss() with its cached second value. It exists so that a piece can repeat a lesson's own Python program, `random.seed(0)` and `random.gauss(0, 1)`, and print the very
// numbers the lesson printed. The sequence is the one Python gives for the same seed; a test pins the first values against Python's.

const N = 624;
const M = 397;

export function pyRandom(seed) {
  const mt = new Uint32Array(N);
  let index = N;
  let gaussNext = null;

  function initGenrand(s) {
    mt[0] = s >>> 0;
    for (let i = 1; i < N; i += 1) {
      const prev = mt[i - 1] ^ (mt[i - 1] >>> 30);
      mt[i] = (Math.imul(1812433253, prev) + i) >>> 0;
    }
  }

  function initByArray(key) {
    initGenrand(19650218);
    let i = 1;
    let j = 0;
    for (let k = Math.max(N, key.length); k > 0; k -= 1) {
      const prev = mt[i - 1] ^ (mt[i - 1] >>> 30);
      mt[i] = ((mt[i] ^ Math.imul(prev, 1664525)) + key[j] + j) >>> 0;
      i += 1; j += 1;
      if (i >= N) { mt[0] = mt[N - 1]; i = 1; }
      if (j >= key.length) j = 0;
    }
    for (let k = N - 1; k > 0; k -= 1) {
      const prev = mt[i - 1] ^ (mt[i - 1] >>> 30);
      mt[i] = ((mt[i] ^ Math.imul(prev, 1566083941)) - i) >>> 0;
      i += 1;
      if (i >= N) { mt[0] = mt[N - 1]; i = 1; }
    }
    mt[0] = 0x80000000;
  }

  function twist() {
    let y;
    let kk = 0;
    for (; kk < N - M; kk += 1) {
      y = (mt[kk] & 0x80000000) | (mt[kk + 1] & 0x7fffffff);
      mt[kk] = mt[kk + M] ^ (y >>> 1) ^ ((y & 1) ? 0x9908b0df : 0);
    }
    for (; kk < N - 1; kk += 1) {
      y = (mt[kk] & 0x80000000) | (mt[kk + 1] & 0x7fffffff);
      mt[kk] = mt[kk + (M - N)] ^ (y >>> 1) ^ ((y & 1) ? 0x9908b0df : 0);
    }
    y = (mt[N - 1] & 0x80000000) | (mt[0] & 0x7fffffff);
    mt[N - 1] = mt[M - 1] ^ (y >>> 1) ^ ((y & 1) ? 0x9908b0df : 0);
    index = 0;
  }

  function uint32() {
    if (index >= N) twist();
    let y = mt[index]; index += 1;
    y ^= y >>> 11;
    y ^= (y << 7) & 0x9d2c5680;
    y ^= (y << 15) & 0xefc60000;
    y ^= y >>> 18;
    return y >>> 0;
  }

  /** A float in [0, 1) with 53 random bits, as Python's random.random(). */
  function random() {
    const a = uint32() >>> 5;
    const b = uint32() >>> 6;
    return (a * 67108864 + b) * (1 / 9007199254740992);
  }

  /** A normal number as Python's random.gauss(mu, sigma): two numbers per pair of draws, the second one kept for the next call. */
  function gauss(mu = 0, sigma = 1) {
    let z = gaussNext;
    gaussNext = null;
    if (z === null) {
      const x2pi = random() * 2 * Math.PI;
      const g2rad = Math.sqrt(-2 * Math.log(1 - random()));
      z = Math.cos(x2pi) * g2rad;
      gaussNext = Math.sin(x2pi) * g2rad;
    }
    return mu + z * sigma;
  }

  // random.seed(n) for a non-negative integer: the key is n in 32-bit pieces, least significant first, and at least one piece.
  let rest = Math.abs(Math.trunc(seed));
  const key = [];
  do { key.push(rest % 4294967296); rest = Math.floor(rest / 4294967296); } while (rest > 0);
  initByArray(key);

  return { random, gauss, uint32 };
}
