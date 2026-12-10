// The words of the pieces of Introduction to Hashing (lecture 19). Kept apart from the other groups so that the first piece a reader opens loads only the words of its own group.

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
  }
};
