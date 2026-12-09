// What the interactive pieces of the lectures compute, with no page in it: each step of a step-through is produced by running the algorithm itself, never typed
// in, and traces.test.js holds every one to the answers the lectures print. Plain functions, so a test (or the build) can run them in Node.

const DIGITS = '0123456789ABCDEF';

// ── bits ──

/** The eight-bit operations of the bit toggler, each as `(a, b) => result` on whole numbers 0 to 255. */
export const BIT_OPS = {
  and: { label: 'A & B', binary: true, run: (a, b) => a & b },
  or: { label: 'A | B', binary: true, run: (a, b) => a | b },
  xor: { label: 'A ^ B', binary: true, run: (a, b) => a ^ b },
  not: { label: '~A', binary: false, run: (a) => ~a & 255 },
  shl: { label: 'A << 1', binary: false, run: (a) => (a << 1) & 255 },
  shr: { label: 'A >> 1', binary: false, run: (a) => a >> 1 }
};

/** The bits of `value`, the highest first: bitsOf(90) is [0, 1, 0, 1, 1, 0, 1, 0]. */
export const bitsOf = (value, width = 8) => Array.from({ length: width }, (_, i) => (value >> (width - 1 - i)) & 1);

/** The value of a row of bits, the highest first. */
export const valueOf = (bits) => bits.reduce((sum, bit) => sum * 2 + bit, 0);

/** An eight-bit value read as signed (two's complement): 255 is -1. */
export const signed8 = (value) => (value > 127 ? value - 256 : value);

/** How an eight-bit value is written in the bases the lectures use. */
export function writtenAs(value) {
  return {
    unsigned: String(value),
    signed: String(signed8(value)),
    binary: value.toString(2).padStart(8, '0'),
    octal: '0o' + value.toString(8).padStart(3, '0'),
    hex: '0x' + value.toString(16).toUpperCase().padStart(2, '0')
  };
}

/**
 * Converting `n` to `base` by repeated division, the way the lecture does it by hand: every step divides, keeps the remainder, and goes on with the quotient.
 * `digits` is the remainders read backwards.
 */
export function divisionSteps(n, base) {
  if (!Number.isInteger(n) || n < 0) throw new RangeError('n is a whole number from 0');
  if (!Number.isInteger(base) || base < 2 || base > 16) throw new RangeError('the base is from 2 to 16');
  const steps = [];
  let value = n;
  if (value === 0) steps.push({ value: 0, quotient: 0, remainder: 0, digit: '0' });
  while (value > 0) {
    const remainder = value % base;
    const quotient = (value - remainder) / base;
    steps.push({ value, quotient, remainder, digit: DIGITS[remainder] });
    value = quotient;
  }
  return { steps, digits: steps.map((step) => step.digit).reverse().join('') };
}

/**
 * XOR a list from the left: for each number, the running value before and after, and which bits of the two met and cancelled (set in both, so off in the result).
 * When every number but one has a partner, the last `after` is the one that has none.
 */
export function xorSteps(values) {
  let running = 0;
  return values.map((value) => {
    const before = running;
    running ^= value;
    return { value, before, after: running, cancelled: before & value };
  });
}

// ── remainders ──

/** a mod m that is never negative, whatever the sign of a (JavaScript's % is negative for a negative a). */
export const mod = (a, m) => ((a % m) + m) % m;

/** What a hand does after `a` steps round a clock of `m` positions: the full laps, and where it stops. */
export function clockFacts(a, m) {
  return { laps: Math.floor(a / m), at: mod(a, m) };
}

// ── the circle of people ──

/**
 * People 1 to n stand in a circle and, counting from person 1, every k-th leaves, and counting starts again with the next person, until one is left. Each step says
 * who was counted, who left, and who is still there afterwards.
 */
export function josephus(n, k) {
  if (!Number.isInteger(n) || n < 1) throw new RangeError('n is a whole number from 1');
  if (!Number.isInteger(k) || k < 1) throw new RangeError('k is a whole number from 1');
  const ring = Array.from({ length: n }, (_, i) => i + 1);
  const steps = [];
  let from = 0;
  while (ring.length > 1) {
    const counted = Array.from({ length: k }, (_, i) => ring[(from + i) % ring.length]); // a person is counted again when k is more than the people left
    const at = (from + k - 1) % ring.length;
    const out = ring[at];
    ring.splice(at, 1);
    steps.push({ counted, out, left: [...ring] });
    from = at % ring.length;
  }
  return { steps, survivor: ring[0], order: steps.map((step) => step.out) };
}

/** The survivor when every second person leaves, without simulating: write n = 2^a + L, and the survivor is 2L + 1. */
export function josephusEverySecond(n) {
  const power = 2 ** Math.floor(Math.log2(n));
  return 2 * (n - power) + 1;
}

// ── the doors ──

/**
 * n doors, all shut. On pass p every p-th door is flipped. Each pass says which doors it flipped and which doors are open afterwards; `touched[d]` is how many
 * times door d was flipped, which is its number of divisors.
 */
export function doorPasses(n) {
  const open = new Array(n + 1).fill(false);
  const touched = new Array(n + 1).fill(0);
  const passes = [];
  for (let pass = 1; pass <= n; pass += 1) {
    const flipped = [];
    for (let door = pass; door <= n; door += pass) {
      open[door] = !open[door];
      touched[door] += 1;
      flipped.push(door);
    }
    passes.push({ pass, flipped, open: open.reduce((all, isOpen, door) => (isOpen ? [...all, door] : all), []) });
  }
  return { passes, touched, openAtEnd: passes[passes.length - 1].open };
}

/** The numbers from 1 to n that divide d. */
export const divisorsOf = (d) => Array.from({ length: d }, (_, i) => i + 1).filter((x) => d % x === 0);

// ── the work a loop does (lecture 4) ──

/** About how many simple steps a plain loop does in a second: the planning figure of the lecture's budget table, not a measurement. */
export const STEPS_PER_SECOND = 1e8;

/** The ways the work of a solution can grow with the size n of its input, from the slowest-growing to the fastest. */
export const GROWTH = [
  { key: 'log', label: 'log n', steps: (n) => Math.max(1, Math.ceil(Math.log2(n))) },
  { key: 'sqrt', label: '√n', steps: (n) => Math.floor(Math.sqrt(n)) },
  { key: 'n', label: 'n', steps: (n) => n },
  { key: 'nlogn', label: 'n log n', steps: (n) => Math.round(n * Math.log2(n)) },
  { key: 'n2', label: 'n²', steps: (n) => n * n }
];

/** For a problem of size n: each way's step count, the seconds it needs, and whether it fits the budget of about one second. */
export function workFor(n) {
  if (!(n >= 2)) throw new RangeError('n is at least 2');
  return GROWTH.map(({ key, label, steps }) => {
    const count = steps(n);
    return { key, label, steps: count, seconds: count / STEPS_PER_SECOND, fits: count <= STEPS_PER_SECOND };
  });
}

const SUPERSCRIPT = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '-': '⁻' };
const power = (e) => String(e).split('').map((c) => SUPERSCRIPT[c]).join('');

/** A count of steps as a reader wants it: whole numbers up to a million, then 3.2 × 10¹⁰. */
export function formatSteps(count) {
  if (count < 1e6) return Math.round(count).toLocaleString('en-US');
  let e = Math.floor(Math.log10(count));
  let m = Math.round((count / 10 ** e) * 10) / 10; // one decimal
  if (m >= 10) { m = 1; e += 1; } // 9.96 × 10⁹ is 10¹⁰
  return m === 1 ? `10${power(e)}` : `${m} × 10${power(e)}`;
}

/** A time in seconds as a reader wants it: "under a millisecond", "3 hours", "11 days", "3.2 × 10²⁰ years". */
export function formatTime(seconds) {
  if (seconds < 0.001) return 'under a millisecond';
  if (seconds < 1) return `${Math.round(seconds * 1000)} ms`;
  const unit = (value, name) => `${value < 10 ? value.toFixed(1).replace(/\.0$/, '') : Math.round(value)} ${name}${Math.round(value) === 1 && value < 1.05 ? '' : 's'}`;
  if (seconds < 60) return unit(seconds, 'second');
  if (seconds < 3600) return unit(seconds / 60, 'minute');
  if (seconds < 86400) return unit(seconds / 3600, 'hour');
  if (seconds < 86400 * 365) return unit(seconds / 86400, 'day');
  const years = seconds / (86400 * 365);
  return years < 1e6 ? unit(years, 'year') : `${formatSteps(years)} years`;
}

/**
 * Counting the factors of n with the pairs loop of the lecture: i from 1 while i × i ≤ n, and every i that divides n gives two factors, i and n / i, or one when
 * they are the same. Each step says what was tried and how many factors are known so far; `slowSteps` is what the loop over 1 to n would take.
 */
export function factorScan(n) {
  if (!Number.isInteger(n) || n < 1) throw new RangeError('n is a whole number from 1');
  const steps = [];
  let count = 0;
  for (let i = 1; i * i <= n; i += 1) {
    const divides = n % i === 0;
    const square = divides && i * i === n;
    if (divides) count += square ? 1 : 2;
    steps.push({ i, divides, other: divides ? n / i : null, square, count });
  }
  const factors = steps.filter((s) => s.divides).flatMap((s) => (s.square ? [s.i] : [s.i, s.other])).sort((a, b) => a - b);
  return { steps, count, factors, slowSteps: n };
}

/**
 * Is n prime, by the lecture's trial division: below 2 is not, 2 and 3 are, any other even number is not (the factor 2), and otherwise try the odd i from 3 while
 * i × i ≤ n, stopping at the first that divides. `reason` says which of those decided it, and the steps are the i that were tried.
 */
export function primeScan(n) {
  if (!Number.isInteger(n) || n < 0) throw new RangeError('n is a whole number from 0');
  if (n < 2) return { prime: false, reason: 'below', steps: [], factor: null };
  if (n < 4) return { prime: true, reason: 'small', steps: [], factor: null };
  if (n % 2 === 0) return { prime: false, reason: 'even', steps: [], factor: 2 };
  const steps = [];
  for (let i = 3; i * i <= n; i += 2) {
    const divides = n % i === 0;
    steps.push({ i, divides });
    if (divides) return { prime: false, reason: 'factor', steps, factor: i };
  }
  return { prime: true, reason: 'none', steps, factor: null };
}

// ── the lowest 1 bit, and subsets as masks (lecture 6) ──

/** The two tricks of the lecture on an eight-bit n: n - 1, n & (n - 1) (the lowest 1 cleared), -n, and n & -n (only the lowest 1). */
export function lowestBitRows(n) {
  const byte = (v) => v & 255;
  return { n: byte(n), minusOne: byte(n - 1), cleared: byte(n & (n - 1)), negated: byte(-n), isolated: byte(n & -n) };
}

/** Kernighan's loop on an eight-bit n: every step clears one 1 bit, so it runs once per 1 bit. */
export function kernighanSteps(n) {
  const steps = [];
  let value = n & 255;
  while (value > 0) {
    const minusOne = value - 1;
    const after = value & minusOne;
    steps.push({ before: value, minusOne, after, count: steps.length + 1 });
    value = after;
  }
  return { steps, ones: steps.length };
}

/** Every subset of `items`, by counting from 0 to 2ⁿ − 1: bit i of the mask says whether item i is in. */
export function subsetMasks(items) {
  const n = items.length;
  return Array.from({ length: 2 ** n }, (_, mask) => ({ mask, bits: mask.toString(2).padStart(n, '0'), chosen: items.filter((_, i) => (mask >> i) & 1) }));
}
