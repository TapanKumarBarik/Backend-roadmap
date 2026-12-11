// The words of the pieces of Introduction to Hashing (lecture 19) and More Problems on Hashing (lecture 20). Kept apart from the other groups so that the first piece a reader opens loads only the words of its own group.

const list = (items) => items.join(', ');

export const PLAY_HASHING = {
  // keys landing in the buckets of a hash table, key mod m, each bucket a chain
  table: {
    presets: [
      { label: "The lecture's eight", keys: [18, 41, 22, 44, 59, 32, 31, 73], m: 7 },
      { label: 'Eight in a row', keys: [10, 11, 12, 13, 14, 15, 16, 17], m: 7 },
      { label: 'Multiples of seven', keys: [7, 14, 21, 28, 35, 42, 49, 56], m: 7 }
    ],
    choose: 'The keys',
    buckets: 'Buckets (m)',
    tryBuckets: 'Try a number of buckets',
    sizes: [1, 4, 7, 12],
    unit: 'Key',
    keysRow: 'The keys, in the order they arrive',
    bucketNo: 'Bucket',
    empty: 'empty',
    meters: { load: 'load: keys ÷ buckets', longest: 'longest chain', collisions: 'keys that joined a used bucket' },
    start: (n, m) => `${n} keys will go into a table of ${m} bucket${m === 1 ? '' : 's'}. Each key goes to the bucket numbered key mod ${m}: the remainder when it is divided by ${m}. Step through to see where they land.`,
    alone: (key, m, bucket) => `${key} mod ${m} = ${bucket}. Bucket ${bucket} is empty, so ${key} goes in alone.`,
    collision: (key, m, bucket, before) => `${key} mod ${m} = ${bucket}. Bucket ${bucket} already holds ${list(before)}: a collision. ${key} joins the chain, and finding it later will take ${before.length + 1} looks.`,
    done: (n, m, used, longest, looks) => ` All ${n} keys are in, spread over ${used} of ${m} bucket${m === 1 ? '' : 's'}. The longest chain has ${longest}. Finding every key once takes ${looks} looks in all; one plain list of ${n} would take ${(n * (n + 1)) / 2}.`
  },

  // two values that add up to a target, looked up in a table of the values already passed
  lookup: {
    presets: [
      { label: "The lecture's four", values: [2, 7, 11, 15], target: 9 },
      { label: 'Not with itself', values: [3, 2, 4], target: 6 },
      { label: 'Two equal', values: [3, 3], target: 6 },
      { label: 'No pair', values: [1, 2, 3], target: 7 },
      { label: 'Six values', values: [5, 1, 8, 3, 9, 4], target: 12 }
    ],
    choose: 'The list',
    target: 'Target sum',
    tryTarget: 'Try a target',
    targets: [6, 9, 12],
    unit: 'Value',
    row: 'The list',
    tableLabel: 'The table of values seen so far (value → index)',
    tableEmpty: 'empty',
    meters: { lookups: 'lookups so far', pairs: 'sums a double loop may try' },
    start: (n, target) => `Find two values that add up to ${target}. Go left to right. For each value, ask the table of the values already passed for the other half, target − value. Only then store the value. ${n} values.`,
    miss: (s, target) => `${s.value}: the other half is ${target} − ${s.value} = ${s.need}. ${s.seen.length ? `Is ${s.need} in the table? No.` : 'The table is empty, so no.'} Store ${s.value} at index ${s.j}.`,
    found: (s, target) => `${s.value}: the other half is ${target} − ${s.value} = ${s.need}. Is ${s.need} in the table? Yes, at index ${s.at}. So the values at ${s.at} and ${s.j}, ${s.need} and ${s.value}, add up to ${target}.`,
    none: (n, target) => `The end of the list, and no pair adds up to ${target}. ${n} lookups; a double loop would have tried ${(n * (n - 1)) / 2} sums.`,
    foundDone: (lookups, n) => ` ${lookups} lookup${lookups === 1 ? '' : 's'} so far; a double loop could need up to ${(n * (n - 1)) / 2} sums.`
  },

  // running totals: two equal totals mean the values between them add up to zero
  totals: {
    presets: [
      { label: "The lecture's nine", values: [3, 4, -7, 1, 3, 3, 1, -4, 5] },
      { label: 'Zero straight away', values: [2, -2, 5, 1] },
      { label: 'A zero by itself', values: [5, 0, 2] },
      { label: 'No zero-sum run', values: [1, 2, 3, 4] }
    ],
    choose: 'The list',
    unit: 'Value',
    row: 'The list',
    totalsRow: 'The running totals, P[0] to P[n]',
    notYet: '·',
    meters: { longest: 'longest zero-sum run', repeats: 'repeated totals' },
    keys: { now: 'the total just made', hit: 'two equal totals', range: 'the values between them' },
    start: (n) => `P[0] = 0 is the sum of no values. For each of the ${n} values, add it to the running total and ask whether that total has been seen before. A map from each total to the first place it appeared is all the memory needed.`,
    fresh: (s) => `Total ${s.total} after ${s.k} value${s.k === 1 ? '' : 's'}: new. Store it, with its place ${s.k}.`,
    repeat: (s, values) => `Total ${s.total} after ${s.k} value${s.k === 1 ? '' : 's'}: seen before, at place ${s.start}. The values between them (${list(values.slice(s.start, s.k))}) add up to zero: a run of ${s.length}. ${s.better ? 'The longest so far.' : 'Not longer than the best.'}`,
    done: (best, where, values) => (best === 0
      ? ' No total came round again, so no run of these values adds up to zero.'
      : ` The longest run that adds up to zero is a[${where[0]}..${where[1]}], ${list(values.slice(where[0], where[1] + 1))}: ${best} value${best === 1 ? '' : 's'}.`)
  },
  // lecture 20: counting the runs that add up to k with a map of running totals
  count: {
    presets: [
      { label: "The stall's eight", values: [2, -1, 3, 1, -2, 4, 0, 3], k: 4 },
      { label: 'A run of zeros', values: [0, 0, 0, 0], k: 0 },
      { label: 'All positive', values: [1, 2, 3, 4, 5], k: 5 },
      { label: 'No run', values: [1, 1, 1], k: 7 }
    ],
    choose: 'The list',
    k: 'Sum to find (k)',
    tryK: 'Try a sum',
    ks: [0, 4, 7],
    unit: 'Value',
    row: 'The list',
    totalsRow: 'The running totals, P[0] to P[n]',
    mapLabel: 'The map of totals seen so far (total → how many times)',
    notYet: '·',
    meters: { found: 'runs found so far', pairs: 'runs a double loop would try' },
    keys: { now: 'the total just made', hit: 'an earlier total that matches', range: 'the values of a run found here' },
    start: (n, k) => `Count the runs of these ${n} values that add up to ${k}. The map starts with the total 0, seen once. For each value: add it to the running total, look up the total minus ${k} among the earlier totals, and only then store the new total.`,
    value: (s, k, values) => {
      const found = s.hits === 0
        ? `${s.need} is not in the map, so no run ends here.`
        : `${s.need} has been seen ${s.hits} time${s.hits === 1 ? '' : 's'}, so ${s.hits} run${s.hits === 1 ? '' : 's'} that add${s.hits === 1 ? 's' : ''} up to ${k} end${s.hits === 1 ? 's' : ''} here: ${s.runs.map(([a, b]) => list(values.slice(a, b + 1))).join(' and ')}.`;
      return `${s.x}: the total becomes ${s.total}. Look for ${s.total} − ${k} = ${s.need}. ${found} Then store ${s.total}.`;
    },
    done: (count, n) => ` All ${n} value${n === 1 ? '' : 's'} are in: ${count} run${count === 1 ? '' : 's'} add${count === 1 ? 's' : ''} up to the sum, found with ${n} lookup${n === 1 ? '' : 's'}. A double loop would try ${(n * (n + 1)) / 2} runs.`
  },

  // lecture 20: the longest run of consecutive numbers, counted only from the numbers that start a run
  starts: {
    presets: [
      { label: "The lecture's nine", values: [41, 7, 40, 9, 8, 100, 42, 5, 43] },
      { label: 'Two runs', values: [20, 3, 21, 4, 19, 5, 22, 23, 2] },
      { label: 'One scrambled run', values: [0, 7, 4, 1, 8, 5, 2, 9, 6, 3] }
    ],
    choose: 'The numbers',
    mode: 'Count upward',
    modes: { starts: 'only from run starts', every: 'from every number' },
    unit: 'Number',
    row: 'The different numbers, sorted',
    meters: { looks: 'looks so far', best: 'longest run so far', other: 'looks the other way, in all' },
    keys: { now: 'the number being looked at', range: 'the run being counted', hit: 'the longest run' },
    start: (n, only) => `${n} different numbers, in the order they come. ${only ? 'For each, first ask whether the number before it is in the set. If it is, the number is in the middle of a run and is skipped; if not, it starts a run and the program counts upward from it.' : 'For each, count upward while the next number is in the set, whether or not it starts a run.'} A look is one question "is this number in the set?".`,
    skip: (s) => `${s.x}: ${s.x - 1} is in the set, so ${s.x} is in the middle of a run. Skip it: 1 look.`,
    walk: (s, only) => `${s.x}: ${only ? `${s.x - 1} is not in the set, so ${s.x} starts a run. ` : ''}Count up ${list(s.run)}, and ${s.x + s.length} is not in the set: a run of ${s.length}, ${s.spent} look${s.spent === 1 ? '' : 's'}.`,
    done: (s, other) => ` Done. The longest run is ${list(s.bestRun)}, ${s.best} number${s.best === 1 ? '' : 's'}, found with ${s.looks} look${s.looks === 1 ? '' : 's'}. Counted the other way it would take ${other}.`
  },

  // lecture 20: how many different numbers are in each window, with a map of counts that slides
  window: {
    presets: [
      { label: "The lecture's ten", values: [1, 2, 1, 3, 4, 2, 3, 3, 3, 5], k: 4 },
      { label: 'Deletes at zero', values: [4, 5, 4, 6, 6, 6], k: 3 },
      { label: 'All the same', values: [7, 7, 7, 7, 7], k: 2 }
    ],
    choose: 'The list',
    k: 'Window size (k)',
    tryK: 'Try a size',
    ks: [2, 3, 4],
    unit: 'Step',
    row: 'The list',
    mapLabel: 'The map for the window (number → how many times)',
    mapEmpty: 'empty',
    answersLabel: 'The answers so far',
    meters: { distinct: 'different numbers in this window', updates: 'updates so far', again: 'additions if every window were counted again' },
    keys: { range: 'the window', now: 'the number entering' },
    start: (n, k) => `Windows of ${k} neighbours over ${n} numbers. The map holds how often each number is in the window. Each step adds the number entering on the right and, once the window is full, removes the number leaving on the left. A key whose count reaches 0 is deleted, because the size of the map is the answer.`,
    step: (s, values) => {
      const adds = `Add ${s.added}: its count is now ${s.addedCount}.`;
      const removes = s.removed === undefined ? '' : s.deleted
        ? ` Remove the ${s.removed} that leaves: its count falls to 0, so the key is deleted.`
        : ` Remove the ${s.removed} that leaves: its count is now ${s.removedCount}.`;
      const where = s.distinct === null
        ? ' The window is not full yet.'
        : ` The window ${list(values.slice(s.window[0], s.window[1] + 1))} holds ${s.distinct} different number${s.distinct === 1 ? '' : 's'}.`;
      return adds + removes + where;
    },
    done: (run, k) => (run.windows === 0
      ? ` The list is shorter than the window of ${k}, so there is no window and no answer.`
      : ` Done: ${list(run.answers)}. ${run.updates} updates in all; counting each of the ${run.windows} windows again would add ${k * run.windows} numbers.`)
  }
};
