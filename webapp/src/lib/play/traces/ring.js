// The run behind the ring queue piece (lecture 60): a queue kept in a fixed row of cells with a head and a count, one operation at a time.

/**
 * Runs a list of operations on a ring queue with `capacity` cells. An operation is a number (that person joins the back) or 'out' (the front is served). Every step carries `items` (the cells,
 * `null` for a cell never written; a served cell keeps its old value, as it does in memory), `head`, `count`, `tail` (the cell the next person would go in), `live` (which cells hold someone who is
 * waiting) and `served`. Kinds: 'start', 'enqueue' (`at` is the cell written, `wrapped` says the tail went past the last cell), 'dequeue' (`at` is the cell served, `value` who), 'full' (nobody is
 * added) and 'empty' (nobody is served), and 'done'.
 *
 * @param {number} capacity
 * @param {Array<number | string>} ops
 */
export function ringRun(capacity, ops) {
  /** @type {Array<number | null>} */
  const items = Array.from({ length: capacity }, () => null);
  let head = 0;
  let count = 0;
  /** @type {number[]} */
  const served = [];
  /** @type {Array<Record<string, any>>} */
  const steps = [];
  const live = () => items.map((_, i) => count > 0 && (i - head + capacity) % capacity < count);
  const snap = (kind, extra = {}) => steps.push({ kind, items: items.slice(), head, count, tail: (head + count) % capacity, live: live(), served: served.slice(), at: -1, ...extra });
  snap('start');
  for (const op of ops) {
    if (op === 'out') {
      if (count === 0) { snap('empty'); continue; }
      const at = head;
      const value = /** @type {number} */ (items[at]);
      head = (head + 1) % capacity;
      count--;
      served.push(value);
      snap('dequeue', { at, value, wrapped: head === 0 });
    } else if (count === capacity) {
      snap('full', { value: Number(op) });
    } else {
      const wrapped = head + count >= capacity;
      const at = (head + count) % capacity;
      items[at] = Number(op);
      count++;
      snap('enqueue', { at, value: Number(op), wrapped });
    }
  }
  snap('done');
  return { steps, served: served.slice(), items: items.slice(), head, count };
}
