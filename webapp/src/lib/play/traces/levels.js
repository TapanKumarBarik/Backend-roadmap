// The run behind the level queue piece (lecture 59): the queue walk of a binary tree, one node at a time, with three ways of writing a level down.

/**
 * Walks a binary tree given level by level (`null` for a missing child, as in the lecture) with a queue, one level at a time. A node is named by its position in `values`. Every step carries `queue`
 * (positions, the front first), `level` (the positions of the level being taken off), `out` (the positions written so far, in the order they are written) and `size`. Kinds: 'start', 'level' (a level
 * starts: `size` nodes are in the queue), 'pop' (the node at the front is taken off and its children go in at the back), 'close' (the level is written down: `added` holds the positions that went into
 * `out`) and 'done'. `mode` is 'levels' (the level as it came), 'zigzag' (every second level turned round) or 'right' (only the last node of the level).
 *
 * @param {Array<number | null>} values
 * @param {string} mode 'levels', 'zigzag' or 'right'
 */
export function levelRun(values, mode) {
  const left = values.map(() => -1);
  const right = values.map(() => -1);
  const root = values.findIndex((v) => v !== null);
  const kids = values.map((v, i) => i).slice(1);
  const nodes = values.map((v, i) => i).filter((i) => values[i] !== null);
  let next = 0;
  for (const p of nodes) {
    if (next < kids.length) { const c = kids[next++]; left[p] = values[c] === null ? -1 : c; }
    if (next < kids.length) { const c = kids[next++]; right[p] = values[c] === null ? -1 : c; }
  }
  /** @type {number[]} */
  const queue = root === -1 ? [] : [root];
  /** @type {number[]} */
  let level = [];
  /** @type {number[]} */
  const out = [];
  let depth = 0;
  let pops = 0;
  /** @type {Array<Record<string, any>>} */
  const steps = [];
  const snap = (kind, extra = {}) => steps.push({ kind, queue: queue.slice(), level: level.slice(), out: out.slice(), pops, ...extra });
  snap('start', { at: -1, depth: -1 });
  while (queue.length) {
    const size = queue.length;
    level = [];
    snap('level', { at: -1, depth, size });
    for (let k = 0; k < size; k++) {
      const at = /** @type {number} */ (queue.shift());
      level.push(at);
      pops++;
      const pushed = [];
      if (left[at] !== -1) { queue.push(left[at]); pushed.push(left[at]); }
      if (right[at] !== -1) { queue.push(right[at]); pushed.push(right[at]); }
      snap('pop', { at, depth, size, pushed });
    }
    const added = mode === 'right' ? [level[level.length - 1]] : mode === 'zigzag' && depth % 2 === 1 ? level.slice().reverse() : level.slice();
    out.push(...added);
    snap('close', { at: -1, depth, size, added });
    depth++;
  }
  level = [];
  snap('done', { at: -1, depth, levels: depth });
  return { steps, out: out.slice(), pops, levels: depth };
}
