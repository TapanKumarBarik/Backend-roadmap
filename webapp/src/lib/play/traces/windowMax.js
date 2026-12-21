// The run behind the monotone deque piece (lecture 61): the maximum of every window of k numbers, with a deque of positions kept in decreasing order of value.

/**
 * Runs the sliding window maximum. The deque holds positions, and the values at those positions go down from the front to the back. For each new number i: every position at the back whose value is
 * not larger than the new one is dropped ('popBack'), the new position goes in ('push'), a front position that has left the window is dropped ('expire'), and once the window is full the front's
 * value is the answer ('answer'). Every step carries `deque` (positions, front first), `i` (the number that has just arrived, -1 at the start), `out` (the maxima so far) and `looks` (how many times
 * a number was compared or moved, to set against the k looks per window of the slow way).
 *
 * @param {number[]} values
 * @param {number} k
 */
export function windowMaxRun(values, k) {
  /** @type {number[]} */
  const deque = [];
  /** @type {number[]} */
  const out = [];
  /** @type {Array<Record<string, any>>} */
  const steps = [];
  let looks = 0;
  const snap = (kind, i, extra = {}) => steps.push({ kind, i, deque: deque.slice(), out: out.slice(), looks, at: -1, ...extra });
  snap('start', -1);
  for (let i = 0; i < values.length; i++) {
    while (deque.length && values[deque[deque.length - 1]] <= values[i]) {
      const at = /** @type {number} */ (deque.pop());
      looks++;
      snap('popBack', i, { at });
    }
    deque.push(i);
    looks++;
    snap('push', i, { at: i });
    if (deque[0] <= i - k) {
      const at = /** @type {number} */ (deque.shift());
      looks++;
      snap('expire', i, { at });
    }
    if (i >= k - 1) {
      out.push(values[deque[0]]);
      snap('answer', i, { at: deque[0], max: values[deque[0]] });
    }
  }
  snap('done', values.length - 1);
  return { steps, out: out.slice(), looks, slowLooks: Math.max(0, values.length - k + 1) * k };
}
