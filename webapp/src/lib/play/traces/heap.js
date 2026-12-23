// The runs behind the heap pieces (lecture 68): a min-heap that is pushed to and popped from, one swap at a time, and a heap of the b best items of a stream.

/**
 * Runs a list of operations on a min-heap kept in an array (the children of i are 2i+1 and 2i+2). Every step carries `a` (the array, as a copy), `kind`, `at` (the place that the step is about),
 * `from` (the place it came from, for a swap), `swaps` (the swaps so far) and `out` (the values popped so far, in order).
 * Kinds: 'start', 'push' (the value is put at the end), 'up' (a value swapped with a larger parent), 'rest' (a value stopped, because its parent is not larger, or it is the root), 'pop' (the root
 * is taken out, and the last value takes its place), 'down' (a value swapped with its smaller child), 'settle' (a value stopped, because no child is smaller), 'done'.
 *
 * @param {Array<['push', number] | ['pop']>} ops
 */
export function heapRun(ops) {
  /** @type {number[]} */
  const a = [];
  /** @type {number[]} */
  const out = [];
  /** @type {Array<Record<string, any>>} */
  const steps = [];
  let swaps = 0;
  const snap = (kind, at = -1, extra = {}) => steps.push({ kind, at, from: -1, a: a.slice(), swaps, out: out.slice(), ...extra });
  snap('start');
  for (const op of ops) {
    if (op[0] === 'push') {
      a.push(op[1]);
      let i = a.length - 1;
      snap('push', i, { value: op[1] });
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (a[p] <= a[i]) break;
        [a[p], a[i]] = [a[i], a[p]];
        swaps++;
        snap('up', p, { from: i, value: a[p], other: a[i] });
        i = p;
      }
      snap('rest', i, { value: a[i], parent: i > 0 ? a[(i - 1) >> 1] : null });
    } else if (a.length) {
      const top = a[0];
      const last = /** @type {number} */ (a.pop());
      out.push(top);
      if (a.length) a[0] = last;
      snap('pop', 0, { value: top, moved: last });
      let i = 0;
      while (a.length) {
        const l = 2 * i + 1;
        let m = i;
        if (l < a.length && a[l] < a[m]) m = l;
        if (l + 1 < a.length && a[l + 1] < a[m]) m = l + 1;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        swaps++;
        snap('down', m, { from: i, value: a[m], other: a[i] });
        i = m;
      }
      if (a.length) snap('settle', i, { value: a[i] });
    }
  }
  snap('done');
  return { steps, out: out.slice(), swaps, a: a.slice() };
}

/**
 * Keeps the b smallest values of a stream in a max-heap whose front is the worst of them. For each value: while the heap has fewer than b, the value is pushed ('push'); then a value that is smaller
 * than the front takes the front's place ('replace') and any other is passed over ('skip'). Every step carries `heap` (the array), `i` (the place in the stream, -1 at the start), `kept` (the values
 * kept, smallest first), `entered` (how many values have gone in) and `swaps`.
 *
 * @param {number[]} values
 * @param {number} b
 */
export function topBRun(values, b) {
  /** @type {number[]} */
  const heap = [];
  /** @type {Array<Record<string, any>>} */
  const steps = [];
  let entered = 0;
  let swaps = 0;
  const snap = (kind, i, extra = {}) => steps.push({ kind, i, heap: heap.slice(), kept: heap.slice().sort((p, q) => p - q), entered, swaps, worst: heap.length ? heap[0] : null, ...extra });
  const up = (/** @type {number} */ start) => {
    let i = start;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p] >= heap[i]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      swaps++;
      i = p;
    }
  };
  const down = () => {
    let i = 0;
    for (;;) {
      const l = 2 * i + 1;
      let m = i;
      if (l < heap.length && heap[l] > heap[m]) m = l;
      if (l + 1 < heap.length && heap[l + 1] > heap[m]) m = l + 1;
      if (m === i) return;
      [heap[i], heap[m]] = [heap[m], heap[i]];
      swaps++;
      i = m;
    }
  };
  snap('start', -1);
  values.forEach((v, i) => {
    if (heap.length < b) {
      heap.push(v);
      up(heap.length - 1);
      entered++;
      snap('push', i, { value: v });
    } else if (v < heap[0]) {
      const gone = heap[0];
      heap[0] = v;
      down();
      entered++;
      snap('replace', i, { value: v, gone });
    } else {
      snap('skip', i, { value: v });
    }
  });
  snap('done', values.length - 1);
  return { steps, kept: heap.slice().sort((p, q) => p - q), entered, swaps };
}
