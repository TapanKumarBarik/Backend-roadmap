// The runs behind the interactive piece of Linked List Basics (lecture 30): a singly linked list in which every pointer change is one step, so a piece only draws what it is told.
// The lecture prints the same lists (5, 10, 20, 30 with 15 put after the 10; 1, 2, 3, 4 with 99 put after the 2 in the wrong order; 10, 20, 30, 40 with the 30 removed and then reversed),
// and lists.test.js holds them together.

/** @typedef {{ id: number, value: number, next: number | null }} ListNode */
/** @typedef {{ kind: string, nodes: ListNode[], head: number | null, tags: Record<string, number | null>, changed: number | null, info: Record<string, number | string | null> }} ListStep */

/** @type {Array<'insert' | 'wrong' | 'delete' | 'reverse'>} */
export const LIST_OPS = ['insert', 'wrong', 'delete', 'reverse'];

/** @param {number[]} values  a chain of nodes with ids 0, 1, 2, ... */
const chain = (values) => values.map((value, id) => ({ id, value, next: id + 1 < values.length ? id + 1 : null }));

/** The ids that can be reached from `head`, in order, and whether the chain loops back on itself. @param {ListNode[]} nodes @param {number | null} head */
export function walk(nodes, head) {
  /** @type {number[]} */
  const seen = [];
  let at = head;
  while (at !== null && !seen.includes(at)) {
    seen.push(at);
    at = nodes[at].next;
  }
  return { ids: seen, loops: at !== null };
}

/**
 * One operation on a small list, one pointer change per step. `insert` puts a new node after a node we hold (copy the old next into the new node, then link it), `wrong` does the same
 * with the two changes the wrong way round (the rest of the list is lost and the new node points at itself), `delete` makes a node's next skip the node after it, and `reverse` turns every
 * link round with the three variables of the lecture (previous, current, following).
 *
 * @param {'insert' | 'wrong' | 'delete' | 'reverse'} op
 */
export function listSteps(op) {
  const values = { insert: [5, 10, 20, 30], wrong: [1, 2, 3, 4], delete: [10, 20, 30, 40], reverse: [10, 20, 30, 40] }[op];
  /** @type {ListNode[]} */
  const nodes = chain(values);
  /** @type {number | null} */
  let head = 0;
  /** @type {Record<string, number | null>} */
  const tags = {};
  /** @type {ListStep[]} */
  const steps = [];
  /** @param {string} kind @param {number | null} changed @param {Record<string, number | string | null>} [info] */
  const record = (kind, changed, info = {}) => steps.push({ kind, nodes: nodes.map((n) => ({ ...n })), head, tags: { ...tags }, changed, info });

  if (op === 'insert' || op === 'wrong') {
    const current = 1; // the node we hold: the 10, or the 2
    const added = nodes.length;
    const value = op === 'insert' ? 15 : 99;
    tags.cur = current;
    record('start', null, { cur: nodes[current].value, value });
    nodes.push({ id: added, value, next: null });
    tags.new = added;
    record('make', null, { value });
    if (op === 'insert') {
      nodes[added].next = nodes[current].next;
      record('copy', added, { value, to: nodes[/** @type {number} */ (nodes[added].next)].value });
      nodes[current].next = added;
      record('link', current, { cur: nodes[current].value, value });
    } else {
      nodes[current].next = added;
      record('link-first', current, { cur: nodes[current].value, value });
      nodes[added].next = nodes[current].next;
      record('copy-late', added, { value });
    }
  } else if (op === 'delete') {
    tags.cur = 1;
    record('start', null, { cur: nodes[1].value, gone: nodes[2].value });
    nodes[1].next = nodes[2].next;
    record('skip', 1, { cur: nodes[1].value, gone: nodes[2].value, to: nodes[/** @type {number} */ (nodes[1].next)].value });
  } else {
    tags.prev = null;
    tags.cur = 0;
    tags.next = null;
    record('start', null, {});
    while (tags.cur !== null) {
      const current = /** @type {number} */ (tags.cur);
      tags.next = nodes[current].next;
      record('remember', null, { cur: nodes[current].value, following: tags.next === null ? null : nodes[tags.next].value });
      nodes[current].next = tags.prev;
      record('turn', current, { cur: nodes[current].value, to: tags.prev === null ? null : nodes[tags.prev].value });
      tags.prev = current;
      tags.cur = tags.next;
      tags.next = null;
      record('advance', null, { prev: nodes[current].value, cur: tags.cur === null ? null : nodes[tags.cur].value });
    }
    head = /** @type {number} */ (tags.prev);
    record('done', null, { head: nodes[head].value });
  }
  return { op, steps, values };
}
