// The run behind the monotonic stack piece (lecture 57): the same rules as the lecture's program for the next greater value, one value at a time, with a stack of the positions that have not found theirs yet.

/**
 * Finds, for each value, the next value to its right that is greater, left to right with a stack of the positions that are still waiting. Every step carries `stack` (the waiting positions, the
 * most recent last; their values never go up from the bottom of the stack to the top), `answers` (a value, `-1` for none, or `null` while a position is still waiting) and the counts `pushes` and
 * `pops`. Kinds: 'start', 'pop' (the value at `i` is greater than the top of the stack: that position gets its answer, `popped` is its position), 'push' (the position `i` starts to wait) and 'done'
 * (what is left in the stack has no greater value to its right).
 *
 * @param {number[]} values
 */
export function monotoneRun(values) {
  /** @type {number[]} */
  const stack = [];
  /** @type {Array<number | null>} */
  const answers = values.map(() => null);
  let pushes = 0;
  let pops = 0;
  /** @type {Array<Record<string, any>>} */
  const steps = [];
  const snap = (kind, extra = {}) => steps.push({ kind, stack: stack.slice(), answers: answers.slice(), pushes, pops, ...extra });
  snap('start', { i: -1 });
  for (let i = 0; i < values.length; i++) {
    while (stack.length && values[stack[stack.length - 1]] < values[i]) {
      const popped = /** @type {number} */ (stack.pop());
      answers[popped] = values[i];
      pops++;
      snap('pop', { i, popped });
    }
    stack.push(i);
    pushes++;
    snap('push', { i });
  }
  const left = stack.slice();
  for (const p of left) answers[p] = -1;
  snap('done', { i: values.length, left });
  return { steps, answers: /** @type {number[]} */ (answers), pushes, pops };
}
