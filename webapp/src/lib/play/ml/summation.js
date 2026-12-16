// Four ways to add n copies of one number, and how far each ends from the exact sum. float32 arithmetic is done with Math.fround after every operation, so the
// results are what a 32-bit machine would get. Pure functions for the sum lab.

export const METHODS = ['naive32', 'pairwise32', 'kahan32', 'naive64'];
export const ADDENDS = { tenth: 0.1, half: 0.5, third: 1 / 3 };
export const COUNTS = [1000, 10000, 100000, 1000000, 10000000];

const f32 = Math.fround;
const BLOCK = 128; // like NumPy: blocks of 128 are added one by one, the blocks are combined in pairs

/** Left to right in float32: every partial sum is rounded to 24 bits. */
function naive32(x, n) {
  let s = 0;
  for (let i = 0; i < n; i++) s = f32(s + x);
  return s;
}

/** Halve the range until it is small, add the small ones one by one, and combine the halves: a value passes through about log2(n) additions. */
function pairwise32(x, n) {
  if (n <= BLOCK) return naive32(x, n);
  const half = Math.floor(n / 2);
  return f32(pairwise32(x, half) + pairwise32(x, n - half));
}

/** Kahan's compensated sum in float32: carry the low-order part that each addition loses. */
function kahan32(x, n) {
  let s = 0;
  let c = 0;
  for (let i = 0; i < n; i++) {
    const y = f32(x - c);
    const t = f32(s + y);
    c = f32(f32(t - s) - y);
    s = t;
  }
  return s;
}

function naive64(x, n) {
  let s = 0;
  for (let i = 0; i < n; i++) s += x;
  return s;
}

/**
 * The sum of n copies of `value` by `method`, and the exact sum of the numbers that were actually added (a 32-bit method adds float32(value), so its
 * target is n * float32(value), which is exact because both factors are short enough). `error` is the relative difference.
 */
export function sumCopies(method, value, n) {
  const stored = method === 'naive64' ? value : f32(value);
  const got = { naive32, pairwise32, kahan32, naive64 }[method](stored, n);
  const exact = n * stored;
  return { method, got, exact, error: exact === 0 ? 0 : Math.abs(got - exact) / exact };
}

/** Correct decimal digits for a relative error (16 is the most a double can show). */
export const digitsOf = (error) => (error === 0 ? 16 : Math.min(16, Math.max(0, -Math.log10(error))));
