// The words of the pieces about prefix sums and carry forward (lectures 11 and 12). Kept apart from the other groups so that the first piece a reader opens loads only the words of its own group.

import { signed } from '../lib/play/format.js';

export const PLAY_PREFIX = {
  // lecture 11: range sums from a prefix array
  range: {
    values: [3, -1, 4, 1, 5, -9, 2],
    arrayLabel: 'The array a',
    prefixLabel: 'The prefix array P: one slot more than a',
    choose: "The lecture's questions",
    ask: (l, r) => `a[${l}..${r}]`,
    asked: [[0, 6], [2, 4], [3, 3], [1, 5]],
    hint: 'Click an item to start a range, then click the item where it ends.',
    started: (i) => `The range starts at a[${i}]. Click the item where it ends.`,
    line: (l, r, high, low, total, count) => `sum(a[${l}..${r}]) = P[${r + 1}] − P[${l}] = ${high} − ${low} = ${total}. Adding up the ${count === 1 ? 'one item' : `${count} items`} would take ${count} step${count === 1 ? '' : 's'}; the prefix array answers with one subtraction, however long the range is.`
  },

  // lecture 11: carry forward, counting A-before-G pairs
  carry: {
    presets: ['GAXAGAG', 'AAAGGG', 'GGGAAA'],
    choose: 'The string',
    own: 'Or type your own',
    unit: 'Character',
    row: 'The string',
    seen: "A's seen so far",
    pairs: 'pairs found',
    start: (s) => `Count the pairs i < j with s[i] = "A" and s[j] = "G" in ${s}. Carry one number as you go: how many A's have been seen.`,
    step: (st) => {
      if (st.kind === 'first') return `s[${st.i}] = A: one more A seen, ${st.seen} so far.`;
      if (st.kind === 'second') return st.seen ? `s[${st.i}] = G: it pairs with each of the ${st.seen} A's before it, so pairs grows by ${st.seen}, to ${st.pairs}.` : `s[${st.i}] = G: no A before it, so it ends no pair. Pairs stays ${st.pairs}.`;
      return `s[${st.i}] = ${st.ch}: neither an A nor a G, so nothing changes.`;
    },
    done: (n, pairs) => ` One pass of ${n} steps found ${pairs} pair${pairs === 1 ? '' : 's'}. Trying every pair of positions would make ${(n * (n - 1)) / 2} comparisons.`
  },

  // lecture 11: the difference array
  diff: {
    n: 8,
    updates: [[1, 4, 10], [3, 7, 5], [0, 2, -3], [6, 6, 2]],
    unit: 'Update',
    dLabel: 'D, the difference array: one slot more than the array',
    arrayLabel: 'The array so far: the running sum of D',
    slow: 'item updates, done one by one',
    fast: 'writes into D',
    start: 'The array is eight zeros. D has one extra slot, so D[r + 1] always exists. Each update below is recorded in D, two writes, and the running sum of D gives the array.',
    step: (u) => `Update ${u.k + 1}: add ${u.v} to a[${u.l}..${u.r}]. Write ${signed(u.v)} in D[${u.l}] and ${signed(-u.v)} in D[${u.r + 1}]: two writes, where the slow way touches ${u.r - u.l + 1} items. The running sum carries ${signed(u.v)} from index ${u.l} on, and the ${signed(-u.v)} cancels it from index ${u.r + 1} on.`,
    done: (slow) => ` Reading the array back is one pass over D. The slow way touched ${slow} items here; with 10⁵ updates on 10⁵ slots it is up to 10¹⁰ against about 3 × 10⁵ steps.`
  },
  // lecture 12: carrying from the right, the towers that see the sea
  leaders: {
    presets: [
      { label: "The lecture's towers", heights: [4, 7, 3, 6, 2, 5, 1] },
      { label: 'Rising', heights: [1, 2, 3, 4, 5, 6, 7] },
      { label: 'Falling', heights: [7, 6, 5, 4, 3, 2, 1] }
    ],
    choose: 'The towers',
    unit: 'Tower',
    row: 'The towers, the sea on the right',
    tallest: 'tallest so far',
    found: 'sees the sea, found so far',
    nothing: '—',
    start: 'The sea is at the right-hand end, so walk from there and carry one number: the tallest tower met so far. Nothing is carried yet.',
    first: (i, height) => `Tower ${i}, height ${height}: the tower next to the sea always sees it. Tallest so far: ${height}.`,
    leader: (i, height, before) => `Tower ${i}, height ${height}: taller than the tallest to its right (${before}), so it sees the sea. Tallest so far: ${height}.`,
    hidden: (i, height, before) => `Tower ${i}, height ${height}: not taller than ${before}, a tower to its right, so it has no view. The tallest stays ${before}.`,
    done: (n, leaders, brute) => ` One walk of ${n} steps. The towers that see the sea, left to right: ${leaders.join(', ')}. Looking right from every tower makes ${brute} comparisons here, and about n² / 2 for a long row.`
  },

  // lecture 12: every window of k items by sliding
  window: {
    values: [5, 2, 8, 1, 1, 9, 3, 4],
    sizes: [2, 3, 4],
    choose: 'Window length k',
    unit: 'Window',
    row: 'The array a',
    sum: 'window sum',
    least: 'least sum so far',
    start: (k, n) => `${n - k + 1} windows of ${k} items. Add the first one up once, then slide: each step adds the item that comes in and takes away the one that leaves.`,
    first: (start, end, parts, sum) => `The first window, a[${start}..${end}] = ${parts.join(' + ')} = ${sum}, added up once.`,
    slide: (step, k, value, gone, before) => `Slide right: a[${step.entering}] = ${value} comes in, a[${step.leaving}] = ${gone} leaves. ${before} + ${value} − ${gone} = ${step.sum}. That is also P[${step.start + k}] − P[${step.start}].`,
    done: (k, least, part) => ` The least sum is ${least.sum}, from the window starting at ${least.start}: [${part.join(', ')}]. Every window has the same length, so that is also the least average, ${(Math.round(least.average * 100) / 100).toFixed(2)}, with no division.`
  },

  // lecture 12: counting subarrays by pairing prefixes
  pairs: {
    values: [4, -1, 2, 5, -3, 1, 6],
    unit: 'Prefix',
    row: 'The prefix array P of [4, −1, 2, 5, −3, 1, 6]',
    evens: 'even prefixes',
    odds: 'odd prefixes',
    total: 'even-sum subarrays so far',
    start: 'The sum of a[l..r] is P[r + 1] − P[l], and a difference is even exactly when both prefixes have the same parity. So read the prefixes one at a time and pair each with the earlier prefixes of its own parity.',
    first: 'P[0] = 0 is even. There is no earlier prefix to pair it with.',
    step: (st, subarrays) => `P[${st.k}] = ${st.p} is ${st.parity ? 'odd' : 'even'}. ${st.same.length ? `Earlier ${st.parity ? 'odd' : 'even'} prefixes: ${st.same.map((j) => `P[${j}]`).join(', ')}. Each makes one subarray with an even sum: ${subarrays.join(', ')}. ${st.total} so far.` : `No earlier ${st.parity ? 'odd' : 'even'} prefix, so it starts a new group and makes no pair yet.`}`,
    done: (e, o, total) => ` ${e} even prefixes make ${(e * (e - 1)) / 2} pairs and ${o} odd ones make ${(o * (o - 1)) / 2}: ${total} subarrays with an even sum, counted without listing one.`
  }
};
