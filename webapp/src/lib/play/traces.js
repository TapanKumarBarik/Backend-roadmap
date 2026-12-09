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
