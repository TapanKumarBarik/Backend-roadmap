// The run behind the reversal piece (lecture 53): the same loop as the lecture's program for reversing the nodes from place m to place n of a linked list, run on the list the reader picks, with every change of a link recorded.

/**
 * Reverses places `m` to `n` (counting from 1) of a list whose nodes are the places 0 to N - 1 (node i holds `values[i]`, and starts with `next` = i + 1). Every step carries a snapshot `next` of all the links
 * (-1 is "nothing"), the `head`, and the pointers `before` (the node before the range, -1 for the dummy node in front of the head), `prev`, `cur` and `nxt` (each -1 when it is not set). Kinds: 'start', 'flip' (the
 * link of `cur` is turned to point at `prev`, then `prev` and `cur` move on), 'join-end' (the old first node of the range is linked to the node after the range), 'join-front' (the node before the range, or
 * the head, is linked to the old last node of the range) and 'done'.
 *
 * @param {number[]} values
 * @param {number} m
 * @param {number} n
 */
export function relinkRun(values, m, n) {
  const size = values.length;
  const next = values.map((_, i) => (i + 1 < size ? i + 1 : -1));
  let head = 0;
  const before = m - 2;
  let prev = -1;
  let cur = m - 1;
  let flips = 0;
  /** @type {Array<Record<string, any>>} */
  const steps = [];
  const snap = (kind, extra = {}) => steps.push({ kind, next: next.slice(), head, before, prev, cur, nxt: -1, flips, ...extra });
  snap('start');
  for (let k = 0; k < n - m + 1; k++) {
    const nxt = next[cur];
    next[cur] = prev;
    flips++;
    const flipped = cur;
    const target = prev;
    prev = cur;
    cur = nxt;
    snap('flip', { flipped, nxt, target });
  }
  // the old first node of the range is the one at place m - 1; it must point at the node after the range
  next[m - 1] = cur;
  snap('join-end');
  if (before >= 0) next[before] = prev;
  else head = prev;
  snap('join-front');
  const order = [];
  for (let at = head, guard = 0; at !== -1 && guard <= size; at = next[at], guard++) order.push(values[at]);
  steps.push({ kind: 'done', next: next.slice(), head, before, prev, cur, nxt: -1, flips, order });
  return { steps, order, flips };
}
