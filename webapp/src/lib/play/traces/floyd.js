// The run behind the cycle piece (lecture 54): the same loops as the lecture's programs for finding where a cycle begins in a linked list, run on the list the reader picks, one move at a time.

/**
 * A list of `n` nodes (node i holds the value i, and its next is i + 1) whose last node points back at node `pos` (-1: it points at nothing, so there is no cycle). Phase 1: the slow pointer moves one node and the
 * fast one two, until they meet or the fast one runs off the end. Phase 2 (only after a meeting): one pointer starts again at the head and the other stays at the meeting node, both move one node, until they
 * are on the same node: the start of the cycle. Kinds: 'start', 'move' (phase 1), 'meet', 'end' (no cycle), 'phase2' (the walker is put back at the head), 'walk' (phase 2) and 'found'. Every step carries `slow`, `fast` and `walker` (-1 when it is not used),
 * and the counts `rounds` and `walks`.
 *
 * @param {number} n
 * @param {number} pos
 */
export function floydRun(n, pos) {
  const next = (i) => (i + 1 < n ? i + 1 : pos);
  let slow = 0;
  let fast = 0;
  let walker = -1;
  let rounds = 0;
  let walks = 0;
  /** @type {Array<Record<string, any>>} */
  const steps = [];
  const snap = (kind, extra = {}) => steps.push({ kind, slow, fast, walker, rounds, walks, ...extra });
  snap('start');
  let met = false;
  while (fast !== -1 && next(fast) !== -1) {
    slow = next(slow);
    fast = next(next(fast));
    rounds++;
    if (slow === fast) {
      met = true;
      snap('meet');
      break;
    }
    snap('move');
  }
  if (!met) {
    snap('end');
    return { steps, start: -1, rounds, walks };
  }
  walker = 0;
  snap('phase2');
  while (walker !== slow) {
    walker = next(walker);
    slow = next(slow);
    walks++;
    if (walker !== slow) snap('walk');
  }
  snap('found', { start: walker });
  return { steps, start: walker, rounds, walks };
}
