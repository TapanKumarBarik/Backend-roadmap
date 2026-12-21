// The run behind the tree traversal piece (lecture 58): the three depth-first orders of a binary tree, each with one explicit stack and no recursion.

/**
 * Walks a binary tree given level by level (`null` for a missing child, as in the lecture) in preorder, inorder or postorder, with a stack of the nodes that are not finished. A node is named
 * by its position in `values`. Every step carries `stack` (positions, the most recent last), `order` (positions visited so far) and `visits`. Kinds: 'start', 'push' (go down to the left and
 * wait), 'visit' (a node is finished and goes to the order; for preorder `pushed` holds the children that now wait), 'turn' (postorder only: the left side is done, go to the right child) and
 * 'done'.
 *
 * @param {Array<number | null>} values
 * @param {string} order  'preorder', 'inorder' or 'postorder'
 */
export function traversalRun(values, order) {
  const left = values.map(() => -1);
  const right = values.map(() => -1);
  const root = values.findIndex((v) => v !== null);
  // build: every non-null node takes the next two entries as its children, in order
  const kids = values.map((v, i) => i).slice(1);
  const nodes = values.map((v, i) => i).filter((i) => values[i] !== null);
  let next = 0;
  for (const p of nodes) {
    if (next < kids.length) { const c = kids[next++]; left[p] = values[c] === null ? -1 : c; }
    if (next < kids.length) { const c = kids[next++]; right[p] = values[c] === null ? -1 : c; }
  }
  /** @type {number[]} */
  const stack = [];
  /** @type {number[]} */
  const seen = [];
  /** @type {Array<Record<string, any>>} */
  const steps = [];
  const snap = (kind, extra = {}) => steps.push({ kind, stack: stack.slice(), order: seen.slice(), visits: seen.length, ...extra });
  snap('start', { at: -1 });
  if (order === 'preorder') {
    if (root !== -1) stack.push(root);
    while (stack.length) {
      const at = /** @type {number} */ (stack.pop());
      seen.push(at);
      const pushed = [];
      if (right[at] !== -1) { stack.push(right[at]); pushed.push(right[at]); }
      if (left[at] !== -1) { stack.push(left[at]); pushed.push(left[at]); }
      snap('visit', { at, pushed });
    }
  } else if (order === 'inorder') {
    let cur = root;
    while (cur !== -1 || stack.length) {
      while (cur !== -1) { stack.push(cur); snap('push', { at: cur }); cur = left[cur]; }
      const at = /** @type {number} */ (stack.pop());
      seen.push(at);
      snap('visit', { at });
      cur = right[at];
    }
  } else {
    let cur = root;
    let last = -1;
    while (cur !== -1 || stack.length) {
      while (cur !== -1) { stack.push(cur); snap('push', { at: cur }); cur = left[cur]; }
      const top = stack[stack.length - 1];
      if (right[top] !== -1 && right[top] !== last) {
        cur = right[top];
        snap('turn', { at: top, to: cur });
      } else {
        stack.pop();
        seen.push(top);
        last = top;
        snap('visit', { at: top });
      }
    }
  }
  snap('done', { at: values.length });
  return { steps, order: seen.slice(), peak: Math.max(...steps.map((s) => s.stack.length)) };
}
