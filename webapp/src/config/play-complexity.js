// The words of the pieces of lectures 7 and 8 (time and space complexity). Kept apart from config/play.js so that the first piece a reader opens loads only its own words.

import { num } from '../lib/play/format.js';

export const PLAY_COMPLEXITY = {
  // lecture 7: how much of 3n² + 5n + 7 is the biggest term
  terms: {
    size: 'Size of the input, n',
    presets: [10, 100, 1000, 1000000],
    names: ['3n²', '5n', '7'],
    notes: ['grows fastest', 'grows with n', 'never changes'],
    heading: 'The program does exactly 3n² + 5n + 7 steps',
    line: (n, total, share) => `With n = ${num(n)} the program does ${num(total)} steps, and 3n² is ${share.toFixed(2)}% of them. ${share >= 99 ? 'The rest is too small to see, so we write O(n²).' : 'The other two terms still show, which is why Big-O is about large n.'}`,
    row: (name, value, share) => `${name}: ${num(value)} steps, ${share.toFixed(2)}% of the total`
  },

  // lecture 7: how many times can you halve n before you reach 1
  halving: {
    number: 'Start from n',
    tryThese: 'Try these',
    presets: [16, 1000, 1000000, 1000000000, 1000000000000],
    unit: 'Halving',
    max: 1000000000000,
    start: (n) => (n === 1 ? '1 is already there, so there is nothing to halve: 0 halvings.' : `Start with ${num(n)}. Halve it, rounding down, again and again until it reaches 1, and count the halvings.`),
    step: (i, from, to) => `Halving ${i}: ${num(from)} ÷ 2 is ${num(to)}${from % 2 ? ' (rounded down)' : ''}.`,
    done: (n, count, log) => ` ${num(n)} reached 1 after ${count} halvings. The exact log₂ ${num(n)} is ${log.toFixed(2)}, ${Number.isInteger(log) ? 'so the count is exactly that.' : 'so the count is the whole number just under it.'}`,
    left: 'left',
    history: 'so far'
  },

  // lecture 7: six loop shapes, counted by running them
  loops: {
    size: 'Size of the input, n',
    presets: [10, 100, 1000],
    max: 1500,
    shapes: {
      step: { name: 'i += 3', way: 'a fixed step', big: 'O(n)' },
      triangle: { name: 'j from i to n', way: 'a row shorter each time', big: 'O(n²)' },
      doubles: { name: 'i *= 2', way: 'doubles until n', big: 'O(log n)' },
      nlogn: { name: 'n × doubling', way: 'a doubling loop inside n', big: 'O(n log n)' },
      sqrt: { name: 'i × i ≤ n', way: 'stops at √n', big: 'O(√n)' },
      small: { name: 'n × 10 × 10', way: 'two loops to 10 inside n', big: 'O(n)' }
    },
    rounds: 'rounds',
    growth: 'when n doubles',
    axis: 'rounds, on a log scale',
    row: (name, way, got, formula, ratio) => `${name} (${way}): ${num(got)} rounds, formula ${num(formula)}, ${ratio} when n doubles`,
    ratio: (r) => `×${r < 10 ? r.toFixed(1) : Math.round(r)}`,
    line: (n) => `Every count is the real loop run for n = ${num(n)}, and it equals its formula. Double n and look at the last column: about ×2 is linear, about ×4 is quadratic, and a loop that barely moves is logarithmic.`
  },
  // lecture 8: the call stack, a recursion, one frame at a time
  stack: {
    choose: 'Run',
    unit: 'Step',
    presets: [
      { kind: 'sum', n: 5, label: 'sum_to(5)' },
      { kind: 'sum', n: 10, label: 'sum_to(10)' },
      { kind: 'halving', n: 1000, label: 'halvings(1,000)' },
      { kind: 'halving', n: 1000000000000, label: 'halvings(10¹²)' }
    ],
    visible: 9,
    heading: 'The call stack (newest frame on top)',
    start: (label) => `${label} is about to run, and the call stack is empty.`,
    call: (label, depth) => `${label} is called. A frame for it goes on top of the stack, which is now ${depth} deep.`,
    ret: (label, value, depth) => `${label} returns ${num(value)}, and its frame comes off the stack, which is now ${depth - 1} deep.`,
    done: (label, result, deepest) => ` ${label} is ${num(result)}, and the stack was never more than ${deepest} frames deep: that is the memory the recursion used.`,
    below: (count) => `… ${count} more frame${count === 1 ? '' : 's'} below`,
    meter: (depth, deepest) => `Stack now: ${depth} · deepest so far: ${deepest}`
  },

  // lecture 8: a set trades memory for time
  pairs: {
    choose: 'Try',
    unit: 'Look',
    presets: [
      { label: 'a pair exists', nums: [4, 9, 2, 7, 5], target: 12 },
      { label: 'no pair', nums: [1, 3, 5, 9, 11], target: 7 }
    ],
    list: 'The numbers',
    seen: 'The set: what has been seen so far',
    empty: 'nothing yet',
    start: (target) => `Find two numbers that add up to ${target}. Go through the list once, and keep every number you have looked at in a set.`,
    hit: (x, need, target) => `${x} needs ${need} to make ${target}, and ${need} is in the set. The pair is ${need} + ${x}.`,
    miss: (x, need, target) => `${x} needs ${need} to make ${target}, and ${need} is not in the set. Remember ${x}, and go on.`,
    done: (found, steps, kept, brute) => ` ${found ? 'Found' : 'No pair'} after ${steps} looks, with ${kept} number${kept === 1 ? '' : 's'} kept. Comparing every pair takes ${brute} comparison${brute === 1 ? '' : 's'} for this list and keeps nothing: that is the trade.`
  },

  // lecture 8: the cost of appends, one at a time
  appends: {
    unit: 'Append',
    n: 100,
    choose: 'The block grows',
    kinds: [{ key: 'double', label: 'by doubling' }, { key: 'plus10', label: 'by 10 slots' }],
    axis: 'items moved by each append',
    average: 'average so far',
    start: 'An empty list with room for one item. An append that finds the block full moves every item into a bigger block.',
    step: (i, cost, capacity, total, average) => `Append ${i}: ${cost ? `the block was full, so ${num(cost)} items moved into a block of ${num(capacity)}.` : 'there was room, so nothing moved.'} Moves so far: ${num(total)}, ${average.toFixed(2)} per append.`,
    done: (n, kind, total, average) => ` ${num(n)} appends cost ${num(total)} moves in all, ${average.toFixed(2)} each${kind === 'double' ? ': under 2 however long the list gets.' : ', and that average keeps growing with n.'}`
  }
};
