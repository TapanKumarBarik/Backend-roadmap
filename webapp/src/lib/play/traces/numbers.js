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

/**
 * The sieve of Eratosthenes, one step for each prime p with p * p <= n that is still standing (lecture 36). `newly` are the multiples of p from p * p on that were not crossed out yet, `already` the ones that a smaller prime had crossed out
 * (they are visited all the same, which is what the program counts), and `visited` is the running count of both. The last step has no prime: it holds the primes left standing.
 *
 * @param {number} n
 */
export function sieveSteps(n) {
  const crossed = new Array(n + 1).fill(false);
  /** @type {Array<{ p: number | null, newly: number[], already: number[], visited: number, primes: number[] | null }>} */
  const steps = [{ p: null, newly: [], already: [], visited: 0, primes: null }];
  let visited = 0;
  for (let p = 2; p * p <= n; p++) {
    if (crossed[p]) continue;
    const newly = [];
    const already = [];
    for (let m = p * p; m <= n; m += p) {
      (crossed[m] ? already : newly).push(m);
      crossed[m] = true;
    }
    visited += newly.length + already.length;
    steps.push({ p, newly, already, visited, primes: null });
  }
  const primes = [];
  for (let x = 2; x <= n; x++) if (!crossed[x]) primes.push(x);
  steps.push({ p: null, newly: [], already: [], visited, primes });
  return { steps, primes, visited };
}

/**
 * The smallest prime factor of every number from 0 to `limit` (0 and 1 get 0), by the same sieve, which writes a prime into a cell only the first time it reaches it (lecture 36).
 *
 * @param {number} limit
 */
export function smallestPrimeFactors(limit) {
  const spf = Array.from({ length: limit + 1 }, (_, i) => (i < 2 ? 0 : i));
  for (let p = 2; p * p <= limit; p++) {
    if (spf[p] !== p) continue;
    for (let m = p * p; m <= limit; m += p) if (spf[m] === m) spf[m] = p;
  }
  return spf;
}

/**
 * Factorizing x by reading the smallest prime factor, dividing it out and reading again (lecture 36). One step per prime factor with repeats: `x` is the number read, `p` its table entry, `rest` what is left.
 * `divisors` is the product of (exponent + 1) over the primes.
 *
 * @param {number} x
 * @param {number} limit the table covers 0 .. limit
 */
export function spfFactorSteps(x, limit) {
  const spf = smallestPrimeFactors(limit);
  /** @type {Array<{ x: number, p: number | null, rest: number, found: number[] }>} */
  const steps = [{ x, p: null, rest: x, found: [] }];
  /** @type {number[]} */
  const found = [];
  let rest = x;
  while (rest > 1) {
    const p = spf[rest];
    found.push(p);
    steps.push({ x: rest, p, rest: rest / p, found: [...found] });
    rest /= p;
  }
  /** @type {Array<[number, number]>} */
  const powers = [];
  for (const p of found) {
    const last = powers[powers.length - 1];
    if (last && last[0] === p) last[1] += 1;
    else powers.push([p, 1]);
  }
  const divisors = powers.reduce((product, [, e]) => product * (e + 1), 1);
  return { steps, spf, found, powers, divisors };
}

/**
 * Binomial coefficients with one row, kept in place (lecture 37): after item i the cell j holds C(i, j) mod m, for j up to r. The cells are updated from the right, so the cell to the left still has its old value.
 * `changed` lists the cells updated at this step, from the right.
 *
 * @param {number} n
 * @param {number} r
 * @param {number} m
 */
export function pascalRowSteps(n, r, m) {
  const row = new Array(r + 1).fill(0);
  row[0] = 1 % m;
  /** @type {Array<{ i: number, row: number[], changed: number[] }>} */
  const steps = [{ i: 0, row: [...row], changed: [] }];
  for (let i = 1; i <= n; i++) {
    const changed = [];
    for (let j = Math.min(i, r); j >= 1; j--) {
      row[j] = (row[j] + row[j - 1]) % m;
      changed.push(j);
    }
    steps.push({ i, row: [...row], changed });
  }
  return { steps, value: row[r] };
}

/**
 * The rank of a word with different letters among its permutations in dictionary order (lecture 37), one position at a time: the letters after position i that are smaller than the letter at i each start (n - 1 - i)! permutations that come before.
 * `smallerAt` are the places of those letters, `add` is their count times (n - 1 - i)!, and `rank` is 1 plus everything added so far.
 *
 * @param {string} word letters that are all different, and few enough for the numbers to stay exact
 */
export function permRankSteps(word) {
  const n = word.length;
  const fact = [1];
  for (let k = 1; k <= n; k++) fact.push(fact[k - 1] * k);
  let rank = 1;
  /** @type {Array<{ i: number | null, smallerAt: number[], factor: number, add: number, rank: number }>} */
  const steps = [{ i: null, smallerAt: [], factor: 0, add: 0, rank }];
  for (let i = 0; i < n; i++) {
    const smallerAt = [];
    for (let j = i + 1; j < n; j++) if (word[j] < word[i]) smallerAt.push(j);
    const factor = fact[n - 1 - i];
    const add = smallerAt.length * factor;
    rank += add;
    steps.push({ i, smallerAt, factor, add, rank });
  }
  return { steps, rank };
}

/**
 * Adding two numbers with XOR and AND (lecture 38): a + b = (a ^ b) + ((a & b) << 1), the sum with every carry forgotten plus the carries moved to the place they are added in. One step for each round, until no carry is left.
 * `from` is the pair the round started from, and `both` the places where both had a 1 (before they move one place left).
 *
 * @param {number} a
 * @param {number} b
 */
export function carryAddSteps(a, b) {
  /** @type {Array<{ round: number, sum: number, carry: number, from: [number, number], both: number }>} */
  const steps = [{ round: 0, sum: a, carry: b, from: [a, b], both: 0 }];
  let x = a;
  let y = b;
  let round = 0;
  while (y) {
    const both = x & y;
    steps.push({ round: ++round, sum: x ^ y, carry: both << 1, from: [x, y], both });
    [x, y] = [x ^ y, both << 1];
  }
  return { steps, value: x };
}

/**
 * The sum of the differing bits over all ordered pairs, one bit position at a time (lecture 38): in position `bit`, `ones` numbers have a 1 and `zeros` a 0, so 2 * ones * zeros ordered pairs differ there.
 *
 * @param {number[]} numbers
 * @param {number} width the number of bit positions to look at
 */
export function bitColumnSteps(numbers, width) {
  const n = numbers.length;
  let total = 0;
  /** @type {Array<{ bit: number | null, ones: number, zeros: number, add: number, total: number }>} */
  const steps = [{ bit: null, ones: 0, zeros: 0, add: 0, total }];
  for (let bit = 0; bit < width; bit++) {
    let ones = 0;
    for (const x of numbers) ones += (x >> bit) & 1;
    const zeros = n - ones;
    const add = 2 * ones * zeros;
    total += add;
    steps.push({ bit, ones, zeros, add, total });
  }
  return { steps, total };
}

/**
 * The 1 bits of the numbers 0 to `a`, one bit position at a time (lecture 39): bit b repeats every 2^(b+1) numbers, 2^b zeros and then 2^b ones, so a column has `cycles` full cycles of 2^b ones each, and the partial cycle of `rest` numbers
 * adds the part that is past the first 2^b zeros.
 *
 * @param {number} a
 * @param {number} width the number of bit positions to show
 */
export function bitCycleSteps(a, width) {
  let total = 0;
  /** @type {Array<{ bit: number | null, period: number, cycles: number, rest: number, ones: number, total: number }>} */
  const steps = [{ bit: null, period: 0, cycles: 0, rest: 0, ones: 0, total }];
  for (let bit = 0; bit < width; bit++) {
    const period = 2 ** (bit + 1);
    const cycles = Math.floor((a + 1) / period);
    const rest = (a + 1) % period;
    const ones = cycles * (period / 2) + Math.max(0, rest - period / 2);
    total += ones;
    steps.push({ bit, period, cycles, rest, ones, total });
  }
  return { steps, total };
}

/**
 * Binary long division of two non-negative numbers (lecture 39): for k from width - 1 down to 0, the piece b * 2^k is taken away if it fits in what is left, and bit k of the quotient is set.
 * `before` is what was left before the piece was tried.
 *
 * @param {number} a the dividend
 * @param {number} b the divisor, above 0
 * @param {number} width the number of quotient bits to decide
 */
export function longDivisionSteps(a, b, width) {
  let rest = a;
  let quotient = 0;
  /** @type {Array<{ k: number | null, piece: number, fits: boolean, before: number, rest: number, quotient: number }>} */
  const steps = [{ k: null, piece: 0, fits: false, before: a, rest, quotient }];
  for (let k = width - 1; k >= 0; k--) {
    const piece = b * 2 ** k;
    const before = rest;
    const fits = rest >= piece;
    if (fits) { rest -= piece; quotient += 2 ** k; }
    steps.push({ k, piece, fits, before, rest, quotient });
  }
  return { steps, quotient, remainder: rest };
}

/**
 * Fibonacci by doubling (lecture 40): the pair (F(k), F(k + 1)) for n comes from the pair for n // 2, so the calls go down n, n // 2, ... 0 and the pairs are made on the way back up, F(2k) = a (2b - a) and F(2k + 1) = a² + b² for the pair (a, b) of k.
 * `levels` are the values of n from the top call to the bottom one. Step 0 has nothing worked out, step 1 is the base case (n = 0), and each later step works out one level, from the bottom to the top.
 *
 * @param {number} n small enough for the numbers to stay exact (up to 70)
 */
export function fibDoublingSteps(n) {
  /** @type {number[]} */
  const levels = [];
  for (let k = n; ; k = Math.floor(k / 2)) {
    levels.push(k);
    if (k === 0) break;
  }
  const last = levels.length - 1;
  /** @type {Array<{ level: number | null, n: number, from: [number, number] | null, c: number, d: number, odd: boolean, pair: [number, number] | null }>} */
  const steps = [{ level: null, n, from: null, c: 0, d: 0, odd: false, pair: null }];
  steps.push({ level: last, n: 0, from: null, c: 0, d: 0, odd: false, pair: [0, 1] });
  let [a, b] = [0, 1];
  for (let level = last - 1; level >= 0; level--) {
    const c = a * (2 * b - a);
    const d = a * a + b * b;
    const odd = levels[level] % 2 === 1;
    /** @type {[number, number]} */
    const pair = odd ? [d, c + d] : [c, d];
    steps.push({ level, n: levels[level], from: [a, b], c, d, odd, pair });
    [a, b] = pair;
  }
  return { levels, steps, value: a, calls: levels.length };
}

/**
 * The Gray code of n bits as i ^ (i >> 1) (lecture 41): for each i, the number shifted right once, the XOR, and the single bit that changed since the code before it, which is the number of zeros at the end of i in binary.
 *
 * @param {number} n
 */
export function grayXorSteps(n) {
  /** @type {Array<{ i: number, shifted: number, gray: number, prev: number | null, bit: number | null }>} */
  const steps = [];
  for (let i = 0; i < 2 ** n; i++) {
    const gray = i ^ (i >> 1);
    const prev = i === 0 ? null : (i - 1) ^ ((i - 1) >> 1);
    const bit = prev === null ? null : Math.log2(gray ^ prev);
    steps.push({ i, shifted: i >> 1, gray, prev, bit });
  }
  return { steps };
}
