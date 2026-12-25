// Online softmax (lesson 08 of the GPU track): the logits arrive in chunks, and the pair (m, d) = (running maximum, running sum of exp(x - m)) is updated by one rule. The lesson's own
// Python (Program 1 and lab Step 1) does the same; the test file pastes what it printed. No DOM here.
import { pyRandom } from './genaiPyRandom.js';

export const LESSON_LOGITS = [2, 1, 3, 0.5, 4, 1];
export const BIG_LOGITS = [1000, 1001, 1002];

/** The lesson's Program 1 row: random.seed(0) then 1,000 values of random.gauss(0, 3). */
export function randomLogits(n = 1000) {
  const rng = pyRandom(0);
  return Array.from({ length: n }, () => rng.gauss(0, 3));
}

/**
 * One pass over x in chunks of `chunk`. Each step has the chunk, its maximum, the new maximum, the factor exp(m_old - m_new) that the old sum is multiplied by (0 on the first chunk), and the
 * running sum. With `rescale: false` the factor is left out (the bug the lesson shows), so d is wrong whenever a later chunk has a bigger maximum.
 */
export function onlineSteps(x, chunk, { rescale = true } = {}) {
  let m = -Infinity;
  let d = 0;
  const steps = [];
  for (let lo = 0; lo < x.length; lo += chunk) {
    const c = x.slice(lo, lo + chunk);
    const chunkMax = Math.max(...c);
    const mNew = Math.max(m, chunkMax);
    const scale = Math.exp(m - mNew); // exp(-inf) is 0 on the first chunk
    const dBefore = d;
    const chunkSum = c.reduce((s, v) => s + Math.exp(v - mNew), 0);
    d = (rescale ? d * scale : d) + chunkSum;
    steps.push({ lo, size: c.length, chunkMax, mOld: m, m: mNew, scale: rescale ? scale : 1, risen: mNew > m, dBefore, chunkSum, d });
    m = mNew;
  }
  return { steps, m, d };
}

/** The softmax of x from a final (m, d), the way the second pass does it. */
export const softmaxFrom = (x, m, d) => x.map((v) => Math.exp(v - m) / d);

/** The three-pass version: maximum, sum, divide. */
export function safeSoftmax(x) {
  const m = Math.max(...x);
  const d = x.reduce((s, v) => s + Math.exp(v - m), 0);
  return { y: softmaxFrom(x, m, d), m, d };
}

/** Memory accesses per element, counted from the algorithms (reads of x and writes of y): the lesson's last line of Program 1. */
export const ACCESSES = { safe: { reads: 3, writes: 1 }, online: { reads: 2, writes: 1 } };

/** The statistics of two halves merged into the statistics of the whole. */
export function mergeStats(a, b) {
  const m = Math.max(a.m, b.m);
  return { m, d: a.d * Math.exp(a.m - m) + b.d * Math.exp(b.m - m) };
}

/** The naive softmax exp(x) / sum exp(x), which overflows for logits near 1,000. */
export function naiveSoftmax(x) {
  const e = x.map((v) => Math.exp(v));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s);
}
