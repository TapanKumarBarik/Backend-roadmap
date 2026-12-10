// The words of the pieces of the problem-solving session (lecture 18). Kept apart from the other groups so that the first piece a reader opens loads only the words of its own group.

const group = (n) => n.toLocaleString('en-US');
const sup = (n) => String(n).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]);

export const PLAY_APPROACH = {
  // counting pairs under a limit from both ends of a sorted list
  scan: {
    presets: [
      { label: "The lecture's six", values: [4, 9, 1, 7, 3, 6], limit: 10 },
      { label: 'Four equal', values: [5, 5, 5, 5], limit: 10 },
      { label: 'Nothing fits', values: [8, 9, 7, 6, 9], limit: 10 },
      { label: 'Everything fits', values: [3, 1, 2, 2, 1], limit: 10 }
    ],
    choose: 'The list',
    limit: 'Limit T (largest allowed sum)',
    tryLimit: 'Try a limit',
    limits: [6, 10, 14],
    unit: 'Look',
    row: 'The sorted list',
    meters: { pairs: 'pairs counted', looks: 'comparisons' },
    zones: { now: 'the two values being added', hit: 'the values lo was just counted with', range: 'still in play', gone: 'finished' },
    start: (n, limit) => `The list is sorted. A pair is allowed when its sum is at most ${limit}. Put one pointer on the smallest value (lo) and one on the largest (hi), and look at their sum. ${n} values.`,
    take: (s, a, b) => `${a} + ${b} = ${s.sum}, within the limit. Every value between lo and hi is at most ${b}, so ${a} also fits with all of them: ${s.added} pair${s.added === 1 ? '' : 's'} at once. Move lo right.`,
    drop: (s, a, b) => `${a} + ${b} = ${s.sum}, over the limit. ${b} is too big even for ${a}, the smallest value still in play, so it fits with nobody left. Move hi left.`,
    done: (count, looks, n) => ` The pointers have met: ${group(count)} pair${count === 1 ? '' : 's'} in ${looks} comparison${looks === 1 ? '' : 's'}. Trying every pair would take ${group((n * (n - 1)) / 2)}.`
  },

  // the cost of making every height equal
  height: {
    presets: [
      { label: 'Five heights', values: [7, 1, 9, 4, 4] },
      { label: 'Four heights', values: [2, 10, 4, 8] },
      { label: 'One far away', values: [1, 1, 1, 1000] }
    ],
    choose: 'The heights',
    target: 'Target height',
    toMedian: 'Go to the median',
    toMean: 'Go to the average',
    rows: 'The distance from each height to the target',
    hint: 'Each row is a height, a bar for how far it is from the target, and the moves that takes.',
    total: 'moves in all',
    curve: 'The total moves for every target height',
    axis: { from: (v) => group(v), label: 'target height', to: (v) => group(v) },
    keys: { now: 'your target', best: 'the cheapest targets', mean: 'the average, rounded' },
    best: (low, high, cost) => (low === high
      ? `The cheapest target is the middle value, ${group(low)}: ${group(cost)} moves.`
      : `Any target from ${group(low)} to ${group(high)}, the two middle values, is cheapest: ${group(cost)} moves. Between them, what one height gains the other loses.`),
    atBest: (cost) => `This target is as cheap as it gets: ${group(cost)} moves.`,
    above: (extra) => `This target costs ${group(extra)} move${extra === 1 ? '' : 's'} more than the cheapest.`,
    mean: (mean, cost, best) => (cost > best
      ? `The average, rounded, is ${group(mean)}, and it costs ${group(cost)} moves, ${group(cost - best)} more than the median.`
      : `The average, rounded, is ${group(mean)}, and here it costs the same as the median.`)
  },

  // which subsets a value is the largest or the smallest of
  subsets: {
    presets: [
      { label: 'Three values', values: [1, 2, 3] },
      { label: 'Four values', values: [1, 3, 4, 8] },
      { label: 'Five values', values: [2, 3, 5, 8, 9] }
    ],
    choose: 'The values',
    unit: 'Value',
    row: 'The sorted values',
    keys: { max: 'the largest in the subset', min: 'the smallest in the subset', both: 'both (a subset of one)', none: 'neither' },
    meters: { max: 'largest in', min: 'smallest in', adds: 'adds', total: 'total so far' },
    start: (n, count) => `The values are sorted. ${n} values have ${count} non-empty subsets, and each has one largest and one smallest value. We want the sum of (largest − smallest) over all of them. Step through the values to see where each one is the largest and where it is the smallest.`,
    step: (s, n) => `${s.value} is the largest in ${s.asMax.length} subset${s.asMax.length === 1 ? '' : 's'}: it may take any of the ${s.i} smaller value${s.i === 1 ? '' : 's'}, or none, which is 2${sup(s.i)}. It is the smallest in ${s.asMin.length}: any of the ${n - 1 - s.i} larger value${n - 1 - s.i === 1 ? '' : 's'}, which is 2${sup(n - 1 - s.i)}. It adds ${s.value} × ${s.asMax.length} − ${s.value} × ${s.asMin.length} = ${s.contribution}.`,
    done: (total) => ` The total is ${total}, the same as adding up (largest − smallest) subset by subset.`
  }
};
