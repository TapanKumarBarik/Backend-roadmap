// The run behind the running-median piece (lecture 69): the numbers of a stream go into two heaps, the lower half (a max-heap) and the upper half (a min-heap), and the median is the front of the lower half.

/**
 * Runs a stream through the two heaps, one move at a time. For every number there are three steps: 'arrive' (it goes into the lower half), 'lift' (the largest of the lower half moves to the upper half,
 * so no number of the lower half is larger than a number of the upper half) and then either 'back' (the upper half has more numbers than the lower half, so its smallest moves back) or 'even' (it does not).
 * Every step carries `low` and `high` (the arrays of the two heaps, as copies), `i` (the place in the stream, -1 at the start), `medians` (the medians so far), `ops` (the heap operations so far: a push or
 * a pop is one) and, for a step that ends a number, `median` and `count`. With an even count the median is the smaller of the two middle numbers.
 *
 * @param {number[]} values
 */
export function medianRun(values) {
  /** @type {number[]} */
  const low = [];
  /** @type {number[]} */
  const high = [];
  /** @type {number[]} */
  const medians = [];
  /** @type {Array<Record<string, any>>} */
  const steps = [];
  let ops = 0;
  const maxFirst = (/** @type {number} */ p, /** @type {number} */ q) => p > q;
  const minFirst = (/** @type {number} */ p, /** @type {number} */ q) => p < q;
  const snap = (/** @type {string} */ kind, /** @type {number} */ i, extra = {}) => steps.push({ kind, i, low: low.slice(), high: high.slice(), medians: medians.slice(), ops, ...extra });
  const push = (/** @type {number[]} */ a, /** @type {number} */ v, /** @type {(p: number, q: number) => boolean} */ first) => {
    a.push(v);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!first(a[i], a[p])) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  };
  const pop = (/** @type {number[]} */ a, /** @type {(p: number, q: number) => boolean} */ first) => {
    const top = a[0];
    const last = /** @type {number} */ (a.pop());
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        let m = i;
        if (l < a.length && first(a[l], a[m])) m = l;
        if (l + 1 < a.length && first(a[l + 1], a[m])) m = l + 1;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  };
  snap('start', -1);
  values.forEach((v, i) => {
    push(low, v, maxFirst);
    ops += 1;
    snap('arrive', i, { value: v, side: 'low' });
    const lifted = pop(low, maxFirst);
    push(high, lifted, minFirst);
    ops += 2;
    snap('lift', i, { value: lifted, side: 'high' });
    if (high.length > low.length) {
      const back = pop(high, minFirst);
      push(low, back, maxFirst);
      ops += 2;
      medians.push(low[0]);
      snap('back', i, { value: back, side: 'low', median: low[0], count: i + 1 });
    } else {
      medians.push(low[0]);
      snap('even', i, { median: low[0], count: i + 1 });
    }
  });
  snap('done', values.length - 1);
  return { steps, medians: medians.slice(), ops };
}
