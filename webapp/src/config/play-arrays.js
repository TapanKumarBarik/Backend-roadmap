// The words of the pieces about arrays (lectures 9 to 15). Kept apart from config/play.js so that the first piece a reader opens loads only the words of its own group.

import { num } from '../lib/play/format.js';

export const PLAY_ARRAYS = {
  // lecture 9: a dynamic array growing
  growth: {
    values: [5, 7, 9, 11, 13, 15, 17, 19, 21], // the lecture appends 5, 7, 9, 11, 13; these go on to the ninth append, where the block doubles for the fourth time
    unit: 'Append',
    block: (capacity) => `The block, with room for ${capacity}`,
    old: (capacity) => `The old block, with room for ${capacity}, which is freed`,
    empty: 'free',
    start: 'An empty list whose block has room for one item. Append the numbers one at a time.',
    step: (value, size, capacity, copied) => (copied
      ? `Append the number ${value}: the block was full, so a new block with room for ${capacity} was made and all ${copied} items were copied into it before ${value} was written.`
      : `Append the number ${value}: there was room, so ${value} goes into the next free slot and nothing is copied.`) + ` Size ${size}, capacity ${capacity}.`,
    done: (n, total) => ` ${n} appends, ${total} items copied in all: fewer than 2 per append, which is why an append is O(1) amortised.`,
    meter: (size, capacity, total) => `size ${size} · capacity ${capacity} · copied so far ${total}`
  },

  // lecture 9: reversing in place, and rotating by three reversals
  reverse: {
    choose: 'Run',
    unit: 'Swap',
    presets: [
      { label: 'Reverse [1, 2, 3, 4, 5]', values: [1, 2, 3, 4, 5], k: null },
      { label: 'Rotate [1 … 7] left by 3', values: [1, 2, 3, 4, 5, 6, 7], k: 3 },
      { label: 'Rotate [1 … 7] left by 10', values: [1, 2, 3, 4, 5, 6, 7], k: 10 }
    ],
    phases: (n, shift) => [`Reverse the first ${shift} items`, `Reverse the other ${n - shift}`, 'Reverse the whole array'],
    whole: 'Reverse the whole array',
    start: (preset, shift) => (preset.k == null
      ? 'Reverse the array in place: swap the two ends, step both inwards, and stop when they meet.'
      : `Rotate left by ${preset.k}.${preset.k !== shift ? ` ${preset.k} % ${preset.values.length} is ${shift}, so this is a rotation by ${shift}.` : ''} Three reversals do it with no extra memory: the first ${shift} items, then the rest, then everything.`),
    swap: (phase, lo, hi) => `${phase}: swap positions ${lo} and ${hi}.`,
    done: (preset, array, writes) => ` Done: [${array.join(', ')}].${preset.k == null ? '' : ` That took ${writes.reversals} writes. Rotating by one place, k times, would write ${num(writes.stepByStep)}. Copying into a new list writes ${writes.copy}, but needs a whole new list.`}`
  },

  // lecture 9: names, boxes and copies
  refs: {
    choose: 'Run',
    unit: 'Line',
    presets: [
      { key: 'lists', label: 'A name is not a copy' },
      { key: 'nested', label: 'A copy of a list of lists' }
    ],
    code: 'The code, one line at a time',
    names: 'Names',
    boxes: 'Lists in memory',
    start: 'Nothing exists yet. Each line really runs, and the boxes show which lists there are and which names point at them.',
    notes: {
      lists: [
        'prices is a name for a new list: box A.',
        '= does not copy. alias is a second name for the same box A.',
        'prices[:] makes a new list, box B, holding the same numbers. copy is its name.',
        'The change goes into box A. prices and alias are both names for it, so both show 999. copy is another box and still shows 100.'
      ],
      nested: [
        'grid is a list of two lists. Three boxes: the outer list, and one for each inner list.',
        'grid[:] copies only the outer list, box D. Its two items are still the same two inner lists, B and C.',
        'shallow[0] is the very same inner list as grid[0], so writing 99 into it changes what grid shows too.',
        'This puts a new list into the outer box D only. grid keeps its own two inner lists.'
      ]
    },
    done: { lists: ' alias is prices: yes. This prints prices [999, 200, 300] and copy [100, 200, 300], as the lecture says.', nested: '' },
    ref: (id) => `→ ${id}`,
    points: (name, box) => `${name} → ${box}`
  },
  // lecture 10: how many subarrays an item is in
  contribution: {
    values: [3, 1, 4, 1, 5],
    choose: 'Pick an item',
    heading: 'Every subarray, as its sum',
    start: 'start i',
    end: 'end j',
    line: (n, k, value, counts, total) => `a[${k}] = ${value} is in ${counts[k]} subarrays: a start from 0 to ${k} (${k + 1} choices) and an end from ${k} to ${n - 1} (${n - k} choices). It adds ${value} × ${counts[k]} = ${value * counts[k]} to the sum of all the subarray sums, which is ${total}.`,
    sum: (values, counts, total) => `${values.map((v, i) => `${v}×${counts[i]}`).join(' + ')} = ${total}`,
    cell: (i, j, sum, inside) => `a[${i}..${j}] sums to ${sum}${inside ? ', and contains the picked item' : ''}`
  },

  // lecture 10: Kadane's algorithm, one index at a time
  kadane: {
    choose: 'The list',
    unit: 'Index',
    presets: [
      { label: "The lecture's list", values: [-2, 1, -3, 4, -1, 2, 1, -5, 4] },
      { label: 'All negative', values: [-3, -1, -2] }
    ],
    here: 'best sum ending here',
    best: 'best sum so far',
    start: 'Find the largest sum of any non-empty subarray. At each index keep the best sum of a subarray that ENDS there: start fresh, or extend the one that ended just before.',
    first: (value) => `a[0] = ${value}: the first item is both the best sum ending here and the best so far.`,
    step: (s) => `a[${s.i}] = ${s.value}: the best sum ending at ${s.i - 1} was ${s.previous}, which is ${s.fresh ? `negative, so drop it and start fresh at ${s.i}` : 'not negative, so extend it'}. Ending here: ${s.here}. ${s.improved ? `That beats the best so far: now ${s.best}.` : `The best so far stays ${s.best}.`}`,
    done: (best, lo, hi, slice) => ` The largest sum is ${best}, from a[${lo}]${lo === hi ? '' : ` to a[${hi}]`} = [${slice.join(', ')}].`
  },
  rainPointers: {
    choose: 'The bars',
    unit: 'Step',
    presets: [
      { label: 'Both sides move', values: [1, 0, 2, 0, 3, 0, 1, 0] },
      { label: 'A deep valley', values: [5, 2, 1, 2, 4] },
      { label: 'A tall bar in the middle', values: [3, 0, 2, 0, 4, 1, 0, 2] }
    ],
    bars: 'Height of each bar',
    water: 'Water above each bar',
    left: 'tallest seen from the left',
    right: 'tallest seen from the right',
    total: 'water in all so far',
    none: '·',
    start: 'Two pointers, lo at the first bar and hi at the last. Each step works out the bar at the LOWER end and moves that pointer inwards (the left one when the ends are equal).',
    left_step: (s, heights) => `Bar ${s.at}, height ${heights[s.at]}, is the lower end (the other end is ${s.other}). The tallest seen from the left is ${s.left}. Some bar on the right is at least that tall, since the left pointer only moves past bars no taller than the right end. So the left wall is the lower one: ${s.left} − ${heights[s.at]} = ${s.add}. ${s.total} in all so far.`,
    right_step: (s, heights) => `Bar ${s.at}, height ${heights[s.at]}, is the lower end (the other end is ${s.other}). The tallest seen from the right is ${s.right}. Some bar on the left is at least that tall, since the right pointer only moves past bars lower than the left end. So the right wall is the lower one: ${s.right} − ${heights[s.at]} = ${s.add}. ${s.total} in all so far.`,
    meet: (s, heights) => `The pointers meet on bar ${s.at}, height ${heights[s.at]}: a tallest bar of the whole row, which holds nothing. ${s.total} units in all, from n − 1 moves and three numbers, with no arrays of maximums.`
  },
  firstMissing: {
    choose: 'The list',
    unit: 'Swap',
    presets: [
      { label: "The lecture's list", values: [3, 4, -1, 1] },
      { label: 'A shuffled run', values: [4, 3, 2, 1, 6] },
      { label: 'Repeats', values: [1, 1, 2, 2] }
    ],
    answer: 'first missing positive',
    start: (values) => `The list has ${values.length} items, so the answer is at most ${values.length + 1} and only the values 1 to ${values.length} matter. Each one will be swapped to its own place: value v goes to index v − 1. A cell turns solid when it holds its own number.`,
    swap: (s) => `Index ${s.i} holds ${s.j + 1}, which belongs at index ${s.j}: swap them. The ${s.j + 1} is home for good, and index ${s.i} now holds ${s.a[s.i]}${s.a[s.i] >= 1 && s.a[s.i] <= s.a.length && s.a[s.a[s.i] - 1] !== s.a[s.i] ? ', which is not home either, so look at it again' : ', which does not need moving'}.`,
    done: (s, n) => (s.answer <= n ? `Nothing more to swap. The first cell that does not hold its own number is index ${s.answer - 1}, so ${s.answer} is the first missing positive.` : `Nothing more to swap. Every cell holds its own number, so the answer is ${n + 1}.`)
  },
  pickSides: {
    choose: 'The list',
    unit: 'Move',
    presets: [
      { label: "The lecture's list", values: [5, -2, 3, 1, 2], take: 3 },
      { label: 'Ends beat the middle', values: [6, 1, -5, -4, 2, 7], take: 3 },
      { label: 'All from one side', values: [1, 2, 3, 4, 5], take: 2 }
    ],
    total: 'total of the items taken',
    best: 'best total so far',
    start: (step, b) => `Take exactly ${b} items from the two ends. Start with all ${b} from the front (the solid cells): the total is ${step.total}. Each move lets go of the last item taken at the front and takes the next item from the back.`,
    move: (step, values, b) => `${b - step.k} from the back now: let go of the ${values[step.out]} at index ${step.out} and take the ${values[step.back]} at index ${step.back}. The total changes by ${values[step.back]} minus ${values[step.out]}, which is ${values[step.back] - values[step.out]}, and is now ${step.total}. ${step.total === step.best && step.bestK === step.k ? `A new best: ${step.best}.` : `The best so far stays ${step.best}.`}`,
    done: (step, b) => ` Every split has been seen. The best total is ${step.best}, with ${step.bestK} from the front and ${b - step.bestK} from the back.`
  }
};
