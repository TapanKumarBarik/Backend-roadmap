// The words of the pieces about sorting (lecture 17). Kept apart from the other groups so that the first piece a reader opens loads only the words of its own group.

export const PLAY_SORTING = {
  // the three simple sorts, counted
  lab: {
    sorts: { selection: 'Selection', bubble: 'Bubble', insertion: 'Insertion' },
    sortLabel: 'The sort',
    listLabel: 'The list',
    lists: [
      { label: 'Shuffled', values: [5, 2, 8, 1, 9, 3, 7, 4] },
      { label: 'Already sorted', values: [1, 2, 3, 4, 5, 6, 7, 8] },
      { label: 'Reversed', values: [8, 7, 6, 5, 4, 3, 2, 1] },
      { label: 'Nearly sorted', values: [1, 2, 4, 3, 5, 6, 8, 7] }
    ],
    unit: 'Step',
    row: 'The list being sorted',
    meters: { cmp: 'comparisons', moves: 'moves', wrong: 'pairs out of order' },
    start: {
      selection: (n) => `Selection sort: each pass finds the smallest value that is not in place yet and swaps it to the front. ${n} values.`,
      bubble: (n) => `Bubble sort: walk along the list and swap any two neighbours that are out of order; each walk stops one place earlier. ${n} values.`,
      insertion: (n) => `Insertion sort: take each value in turn and slide it left, past every larger value, into the sorted part. ${n} values.`
    },
    // one step of a compare; `s` is the step the trace made
    selectionLook: (s) => (s.smaller
      ? `Look at a[${s.j}] = ${s.x}: it is smaller than ${s.y}, the smallest so far, so the smallest so far is now a[${s.j}].`
      : `Look at a[${s.j}] = ${s.x}: it is not smaller than ${s.y}, the smallest so far, so nothing changes.`),
    selectionPlace: (s) => (s.swap
      ? `The pass is over. The smallest value is at position ${s.low}; swap it with position ${s.i}. That is one move.`
      : `The pass is over. The smallest value is already at position ${s.i}, so no swap and no move.`),
    neighbours: (s) => (s.swap
      ? `Compare ${s.x} and ${s.y}: ${s.x} is larger, so swap them. One move, and exactly one pair is no longer out of order.`
      : `Compare ${s.x} and ${s.y}: they are in order, so leave them.`),
    insertionStop: ' This value has stopped: everything to its left is smaller or equal, so the sorted part has grown by one.',
    bubbleDone: ' The largest value that was not in place has reached the end of this walk.',
    done: (kind, n, cmp, moves) => {
      const base = ` Sorted: ${cmp} comparisons and ${moves} move${moves === 1 ? '' : 's'}.`;
      if (kind === 'selection') return `${base} Selection sort always makes ${(n * (n - 1)) / 2} comparisons for ${n} values, however the list starts, and at most ${n - 1} moves.`;
      return `${base} Each move removed exactly one pair that was out of order, so the moves equal the pairs that were out of order at the start.`;
    }
  },

  // one list, several rules
  rules: {
    presets: [
      { label: "The lecture's five", text: '3, 30, 34, 5, 9' },
      { label: 'Mixed lengths', text: '10, 9, 100, 25, 1' },
      { label: 'A prefix', text: '824, 8247' },
      { label: 'All zeros', text: '0, 0, 0' }
    ],
    choose: 'The list (up to 8 whole numbers)',
    own: 'Or type your own',
    rule: 'Sort by',
    rules: {
      ascending: 'Value, small to large',
      descending: 'Value, large to small',
      text: 'Text, A to Z',
      textDown: 'Text, Z to A',
      digits: 'Digits, then value',
      largest: 'a + b beats b + a'
    },
    explain: {
      ascending: 'Compare the numbers as numbers: a goes before b when a < b.',
      descending: 'Compare the numbers as numbers: a goes before b when a > b. The biggest number first is not the biggest number written out.',
      text: "Compare the numbers as text, letter by letter, the way JavaScript's sort() does when it is given no comparator: \"100\" < \"25\" because \"1\" < \"2\".",
      textDown: 'Compare the numbers as text and put the larger text first. Close, but a number that is the start of another one (3 and 30) goes wrong.',
      digits: 'Two keys: fewer digits first, and the value only when the digit counts are equal. This is the order of a sort with the key (len(text), value).',
      largest: 'Put a before b when the text a + b is larger than the text b + a. This is a comparator, a rule about a pair, not a key you can work out for one number.'
    },
    order: 'The order',
    joined: 'Written one after another',
    best: 'The largest number the same numbers can make',
    isBest: 'This rule gives it.',
    notBest: (best) => `This rule does not: the best order gives ${best}.`,
    needTwo: 'Type at least two whole numbers.',
    emptyHint: 'Type at least two numbers, separated by spaces or commas.'
  },

  // 0s, 1s and 2s in one pass
  flag: {
    presets: [
      { label: "The lecture's list", text: '202110' },
      { label: 'Worked example', text: '120120' },
      { label: 'All 2s', text: '222222' },
      { label: 'Already sorted', text: '001122' }
    ],
    choose: 'The list of 0s, 1s and 2s',
    own: 'Or type your own (0, 1, 2)',
    unit: 'Look',
    row: 'The list',
    meters: { swaps: 'swaps' },
    zones: { zero: '0s, before lo', one: '1s, from lo to mid − 1', unseen: 'not looked at, mid to hi', two: '2s, after hi' },
    start: (n) => `Three pointers on a list of ${n}: lo is where the next 0 goes, mid is the value being looked at, hi is where the next 2 goes. Everything before lo is a 0, everything after hi is a 2.`,
    step: (s) => {
      if (s.seen === 0) {
        return s.from === s.to
          ? `a[${s.from}] = 0: it belongs in the front block, and it is already at lo, so it swaps with itself. lo and mid both move on.`
          : `a[${s.from}] = 0: swap it with a[${s.to}], the front of the unsorted part, then move lo and mid on.`;
      }
      if (s.seen === 1) return `a[${s.from}] = 1: it is already in the middle block. Move mid on. No swap.`;
      return s.from === s.to
        ? `a[${s.from}] = 2: it is the last value left to look at, so it swaps with itself. Move hi back.`
        : `a[${s.from}] = 2: swap it with a[${s.to}], the back of the unsorted part, and move hi back. mid stays, because the value swapped in has not been looked at yet.`;
    },
    done: (n, looks, swaps) => ` mid has passed hi, so nothing is left to look at: the list is sorted after ${looks} looks and ${swaps} swap${swaps === 1 ? '' : 's'}, with no sort() and no extra list. At most ${n} looks for ${n} values.`,
    invalid: 'Type 2 to 8 digits, each 0, 1 or 2.'
  },

  // two sorted runs into one (lecture 42)
  merge: {
    presets: [
      { label: 'Two runs of four', a: [2, 5, 8, 11], b: [1, 4, 6, 12] },
      { label: 'Taking turns', a: [1, 3, 5, 7], b: [2, 4, 6, 8] },
      { label: 'A all before B', a: [1, 2, 3, 4], b: [5, 6, 7, 8] },
      { label: 'Unequal runs', a: [3, 9], b: [1, 4, 6, 8, 10] },
      { label: 'Repeated values', a: [2, 4, 4, 7], b: [4, 4, 5, 9] }
    ],
    choose: 'The two sorted runs',
    unit: 'Step',
    rows: { a: 'Run A', b: 'Run B', out: 'The merged list' },
    meters: { cmp: 'comparisons', placed: 'values placed' },
    start: (la, lb) => `Two sorted runs, ${la} and ${lb} values. Each step looks at the front of both runs (the first value not placed yet), and the smaller goes to the merged list.`,
    take: (s) => {
      if (s.x === s.y) return `Compare ${s.x} (front of A) with ${s.y} (front of B): equal, so the one from run A goes first. Equal values keep the order they had.`;
      return s.side === 'a'
        ? `Compare ${s.x} (front of A) with ${s.y} (front of B): ${s.x} is smaller, so it goes next, and A moves on.`
        : `Compare ${s.x} (front of A) with ${s.y} (front of B): ${s.y} is smaller, so it goes next, and B moves on.`;
    },
    copy: (s) => `Run ${s.side === 'a' ? 'B' : 'A'} is used up, so ${s.out[s.out.length - 1]} comes across from run ${s.side.toUpperCase()} with no comparison: everything left in it is larger and already in order.`,
    done: (n, cmp) => ` Merged: ${n} values in ${cmp} comparison${cmp === 1 ? '' : 's'}. Every comparison places one value, and the last values of one run need none, so a merge takes at most ${n - 1} comparisons and at least as many as the shorter run has values.`
  },

  // the same merge, counting the pairs (lecture 43)
  mergeCount: {
    presets: [
      { label: 'Two runs of four', a: [2, 5, 8, 11], b: [1, 4, 6, 12] },
      { label: 'B all before A', a: [5, 6, 7, 8], b: [1, 2, 3, 4] },
      { label: 'A all before B', a: [1, 2, 3, 4], b: [5, 6, 7, 8] },
      { label: 'Repeated values', a: [2, 4, 4, 7], b: [4, 4, 5, 9] },
      { label: 'Unequal runs', a: [3, 9], b: [1, 4, 6, 8, 10] }
    ],
    choose: 'The two sorted runs',
    unit: 'Step',
    rows: { a: 'Run A', b: 'Run B', out: 'The merged list' },
    meters: { pairs: 'pairs counted', cmp: 'comparisons' },
    start: (la, lb) => `Two sorted runs, ${la} and ${lb} values. A pair is a value of A that is bigger than a value of B. The merge will count them without looking at each pair.`,
    takeA: (s) => (s.x === s.y
      ? `Compare ${s.x} (front of A) with ${s.y} (front of B): equal, so the one from A goes first, and equal values are no pair. Nothing is counted.`
      : `Compare ${s.x} (front of A) with ${s.y} (front of B): ${s.x} is smaller, so it goes next. It is not bigger than anything in B that is left, so nothing is counted.`),
    takeB: (s) => `Compare ${s.x} (front of A) with ${s.y} (front of B): ${s.y} is smaller, so it goes next. ${s.x} and every value after it in A is bigger than ${s.y}, because A is sorted: ${s.jump} pair${s.jump === 1 ? '' : 's'} at once.`,
    copy: (s) => `Run ${s.side === 'a' ? 'B' : 'A'} is used up, so ${s.out[s.out.length - 1]} comes across from run ${s.side.toUpperCase()}. A value of A that is left is not bigger than anything in B that is left (nothing is left), so nothing is counted.`,
    done: (pairs, la, lb, cmp) => ` The merge counted ${pairs} pair${pairs === 1 ? '' : 's'} with ${cmp} comparison${cmp === 1 ? '' : 's'}. Looking at every pair of A and B would take ${la * lb} looks: the sorted order is what lets one step count several pairs.`
  },

  // one partition around a pivot (lecture 44)
  partition: {
    presets: [
      { label: 'Shuffled', values: [5, 2, 8, 1, 9, 3, 7, 4] },
      { label: 'Already sorted', values: [1, 2, 3, 4, 5, 6, 7, 8] },
      { label: 'Reversed', values: [8, 7, 6, 5, 4, 3, 2, 1] },
      { label: 'All equal', values: [4, 4, 4, 4, 4, 4, 4, 4] }
    ],
    chooseList: 'The list',
    chooseRule: 'The pivot is the',
    rules: { first: 'First item', middle: 'Middle item', last: 'Last item' },
    unit: 'Step',
    row: 'The list being partitioned',
    meters: { cmp: 'comparisons', left: 'left of the pivot', right: 'right of the pivot' },
    zones: { small: 'smaller than the pivot', rest: 'not smaller', unseen: 'not looked at', pivot: 'the pivot' },
    start: (n, rule, pivot, at) => `${n} values. The pivot is the ${rule} item, ${pivot} (at place ${at}). Partitioning puts every smaller value before it and every other value after it.`,
    move: (s) => `Swap the pivot ${s.pivot} with the last item, so that it is out of the way. i is where the next value smaller than the pivot will go.`,
    look: (s) => (s.smaller
      ? `Look at ${s.x}: it is smaller than the pivot ${s.pivot}, so swap it to place ${s.i - 1}, the front of the part that is not smaller, and i moves on.`
      : `Look at ${s.x}: it is not smaller than the pivot ${s.pivot}, so it stays. i stays too.`),
    place: (s) => `Every value has been looked at. Swap the pivot ${s.pivot} into place ${s.place}: it is where it will be in the sorted list.`,
    done: (left, right, n) => {
      if (left === 0 || right === 0) {
        return ` One side is empty and the other holds ${n - 1} values: quicksort would have to sort ${n - 1} values again, one fewer. A pivot that splits like this every time makes quicksort quadratic.`;
      }
      return ` ${left} value${left === 1 ? '' : 's'} on the left and ${right} on the right: each side is a smaller list to sort the same way. The closer the split is to half and half, the fewer levels there are.`;
    }
  }
};
