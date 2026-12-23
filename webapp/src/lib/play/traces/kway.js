// The run behind the K-way merge piece (lecture 69): a heap holds the front number of every sorted list, and the smallest is taken, again and again.

/**
 * Merges sorted lists with a heap of their fronts. Every step carries `heap` (the numbers in the heap, in heap order), `out` (the answer so far), `ops` (heap operations so far), `inHeap` (for each list, the
 * place of its number that is in the heap, or -1), `used` (for each list, how many of its numbers have been taken) and `biggest` (the most the heap has held).
 * Kinds: 'start' (the front of every list is in), 'take' (the top is taken into the answer: `list`, `at` and `value` say which), 'next' (that list shows its next number, which goes in: `list`, `at`, `value`),
 * 'last' (that list has no more numbers) and 'done'.
 *
 * @param {number[][]} lists
 */
export function kwayRun(lists) {
  /** @type {Array<[number, number, number]>} */
  const heap = [];
  /** @type {number[]} */
  const out = [];
  /** @type {Array<Record<string, any>>} */
  const steps = [];
  const inHeap = lists.map(() => -1);
  const used = lists.map(() => 0);
  let ops = 0;
  let biggest = 0;
  const before = (/** @type {[number, number, number]} */ p, /** @type {[number, number, number]} */ q) => p[0] < q[0] || (p[0] === q[0] && p[1] < q[1]);
  const snap = (/** @type {string} */ kind, extra = {}) => steps.push({ kind, heap: heap.map((e) => e[0]), out: out.slice(), ops, inHeap: inHeap.slice(), used: used.slice(), biggest, ...extra });
  const push = (/** @type {[number, number, number]} */ e) => {
    heap.push(e);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!before(heap[i], heap[p])) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
    inHeap[e[1]] = e[2];
    ops++;
    biggest = Math.max(biggest, heap.length);
  };
  const pop = () => {
    const top = heap[0];
    const last = /** @type {[number, number, number]} */ (heap.pop());
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        let m = i;
        if (l < heap.length && before(heap[l], heap[m])) m = l;
        if (l + 1 < heap.length && before(heap[l + 1], heap[m])) m = l + 1;
        if (m === i) break;
        [heap[i], heap[m]] = [heap[m], heap[i]];
        i = m;
      }
    }
    inHeap[top[1]] = -1;
    ops++;
    return top;
  };
  lists.forEach((row, l) => { if (row.length) push([row[0], l, 0]); });
  snap('start');
  while (heap.length) {
    const [value, l, at] = pop();
    out.push(value);
    used[l] = at + 1;
    snap('take', { list: l, at, value });
    if (at + 1 < lists[l].length) {
      push([lists[l][at + 1], l, at + 1]);
      snap('next', { list: l, at: at + 1, value: lists[l][at + 1] });
    } else {
      snap('last', { list: l });
    }
  }
  snap('done');
  return { steps, out: out.slice(), ops, biggest };
}
