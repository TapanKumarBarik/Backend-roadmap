// The run behind the LRU cache piece (lecture 55): the same rules as the lecture's programs for a cache that drops the entry used least recently, run on the operations the reader picks.

/**
 * @typedef {{ kind: string, key: string, value?: number }} LruOp
 */

/**
 * Runs `ops` on a cache of at most `capacity` entries. Every step carries `order` (the keys, least recently used first), the `values` of the keys, and the counts `hits`, `misses` and `evictions`. Kinds: 'start',
 * 'put-new' (a key that was not there, with `evicted` the key that was dropped to make room, or null), 'put-old' (the key was there: its value is replaced and it becomes the most recent), 'get-hit' (with `result`),
 * 'get-miss' and 'done'.
 *
 * @param {number} capacity
 * @param {LruOp[]} ops
 */
export function lruRun(capacity, ops) {
  /** @type {string[]} */
  let order = [];
  /** @type {Record<string, number>} */
  const data = {};
  let hits = 0;
  let misses = 0;
  let evictions = 0;
  /** @type {Array<Record<string, any>>} */
  const steps = [];
  const snap = (kind, extra = {}) => steps.push({ kind, order: order.slice(), values: { ...data }, hits, misses, evictions, ...extra });
  snap('start');
  for (const op of ops) {
    const { key } = op;
    if (op.kind === 'get') {
      if (key in data) {
        hits++;
        order = [...order.filter((k) => k !== key), key];
        snap('get-hit', { key, result: data[key] });
      } else {
        misses++;
        snap('get-miss', { key });
      }
    } else if (key in data) {
      data[key] = /** @type {number} */ (op.value);
      order = [...order.filter((k) => k !== key), key];
      snap('put-old', { key, value: op.value });
    } else {
      let evicted = null;
      if (order.length === capacity) {
        evicted = order[0];
        order = order.slice(1);
        delete data[evicted];
        evictions++;
      }
      data[key] = /** @type {number} */ (op.value);
      order = [...order, key];
      snap('put-new', { key, value: op.value, evicted });
    }
  }
  snap('done');
  return { steps, order, hits, misses, evictions };
}
