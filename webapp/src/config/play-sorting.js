// The words of the pieces about sorting (lecture 17). Kept apart from the other groups so that the first piece a reader opens loads only the words of its own group.

/** 1st, 2nd, 3rd, 4th, ... 11th, 12th, 13th, ... 21st: the number with the ending an English reader expects. */
const ordinal = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10 > 3 ? 0 : n % 10]}`;

/** The operations 'push v' for each value, and n pops, for the heap piece. */
const push = (...values) => values.map((v) => ['push', v]);
const pops = (n) => Array.from({ length: n }, () => ['pop']);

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
  },

  // halving a sorted list (lecture 45)
  halving: {
    presets: [
      { label: 'Distinct values', values: [2, 5, 8, 12, 16, 23, 38, 56, 72, 91], target: 23 },
      { label: 'Repeated values', values: [5, 7, 7, 8, 8, 8, 10, 12], target: 8 }
    ],
    targets: [5, 8, 23, 24, 91],
    chooseList: 'The sorted list',
    chooseMode: 'The question',
    targetLabel: 'Target',
    tryLabel: 'Try',
    modes: { find: 'Is it here?', first: 'First place not smaller', bigger: 'First place bigger' },
    unit: 'Look',
    row: 'The sorted list being searched',
    meters: { looks: 'looks', left: 'places in range', scan: 'reading from the left' },
    zones: { range: 'still possible', now: 'the middle: looked at', out: 'thrown away' },
    start: (s) => (s.mode === 'find'
      ? `${s.n} items, sorted. Is ${s.target} in the list? lo and hi are the first and last place that are still possible: places 0 to ${s.n - 1}.`
      : `${s.n} items, sorted. Find the first place whose item is ${s.mode === 'first' ? 'not smaller than' : 'bigger than'} ${s.target}. lo is 0 and hi is ${s.n}: one past the end, because every item may be ${s.mode === 'first' ? 'smaller' : 'not bigger'}, and then the answer is the end of the list.`),
    look: (s) => {
      if (s.mode === 'find') {
        if (s.outcome === 'found') return `Look at the middle, place ${s.mid}: ${s.x}. That is the target ${s.target}: found, after ${s.looks} look${s.looks === 1 ? '' : 's'}.`;
        if (s.outcome === 'smaller') return `Look at the middle, place ${s.mid}: ${s.x} is smaller than ${s.target}, so everything up to place ${s.mid} is too small. lo moves to ${s.mid + 1}.`;
        return `Look at the middle, place ${s.mid}: ${s.x} is bigger than ${s.target}, so everything from place ${s.mid} on is too big. hi moves to ${s.mid - 1}.`;
      }
      const word = s.mode === 'first' ? 'not smaller than' : 'bigger than';
      return s.outcome === 'yes'
        ? `Look at the middle, place ${s.mid}: ${s.x} is ${word} ${s.target} (yes), so the answer is at ${s.mid} or before. hi moves to ${s.mid}.`
        : `Look at the middle, place ${s.mid}: ${s.x} is not ${word} ${s.target} (no), so the answer is after it. lo moves to ${s.mid + 1}.`;
    },
    done: (s) => {
      const base = `${s.looks} look${s.looks === 1 ? '' : 's'}; reading from the left takes ${s.scan}.`;
      if (s.mode === 'find') return s.result === -1 ? `lo has passed hi: nothing is left, so ${s.target} is not in the list. ${base}` : `${s.target} is at place ${s.result}. ${base}`;
      const word = s.mode === 'first' ? 'not smaller than' : 'bigger than';
      return `lo and hi meet at ${s.result}: that is the first place whose item is ${word} ${s.target}${s.result === s.n ? ' (the end: every item is smaller)' : ''}. ${base}`;
    }
  },

  // the single element of sorted pairs (lecture 45)
  singlePairs: {
    presets: [
      { label: 'Single in the middle', values: [1, 1, 2, 3, 3, 4, 4, 8, 8] },
      { label: 'Single at the start', values: [2, 3, 3, 5, 5, 9, 9, 12, 12] },
      { label: 'Single at the end', values: [1, 1, 3, 3, 6, 6, 7, 7, 10] }
    ],
    chooseList: 'The sorted list',
    unit: 'Look',
    row: 'The sorted list with one single item',
    meters: { looks: 'looks', left: 'pairs in range', scan: 'reading the pairs from the left' },
    zones: { range: 'pairs still possible', now: 'the pair looked at', out: 'thrown away' },
    start: (n, hi) => `${n} items. Pair k is the places 2k and 2k + 1, so the pairs 0 to ${hi} are still possible (the last one is the last place on its own).`,
    look: (s) => (s.same
      ? `Pair ${s.mid} is places ${2 * s.mid} and ${2 * s.mid + 1}: ${s.a} and ${s.b} match. Every pair up to here is in step, so the single item is after this pair. lo moves to ${s.mid + 1}.`
      : `Pair ${s.mid} is places ${2 * s.mid} and ${2 * s.mid + 1}: ${s.a} and ${s.b} differ. The pairs have slipped by one place, so the single item is in this pair or before it. hi moves to ${s.mid}.`),
    done: (s) => `lo and hi meet at pair ${s.lo}: its first item, ${s.value} at place ${s.place}, is the single one. ${s.looks} look${s.looks === 1 ? '' : 's'}; reading the pairs from the left takes ${s.scan}.`
  },

  // the smallest item of a rotated sorted list (lecture 46)
  rotated: {
    presets: [
      { label: 'Cut at place 4', values: [4, 5, 6, 7, 0, 1, 2] },
      { label: 'Cut at place 6', values: [3, 4, 5, 6, 7, 8, 1, 2] },
      { label: 'Not rotated', values: [1, 2, 3, 4, 5, 6, 7] }
    ],
    chooseList: 'The rotated list',
    unit: 'Look',
    row: 'The rotated sorted list',
    meters: { looks: 'looks', left: 'places in range' },
    zones: { range: 'still possible', now: 'looked at', out: 'thrown away' },
    start: (n, last) => `${n} items: a sorted list that was cut at some place, with the two parts swapped. The last item is ${last}. Ask of each item: is it at most ${last}? The answers run no, no, ..., yes, yes, ..., yes, and the first yes is the smallest item.`,
    look: (s) => (s.yes
      ? `Look at place ${s.mid}: ${s.x} is at most ${s.last} (yes), so the smallest item is at ${s.mid} or before it. hi moves to ${s.mid}.`
      : `Look at place ${s.mid}: ${s.x} is bigger than ${s.last} (no), so it is in the first run and the smallest item is after it. lo moves to ${s.mid + 1}.`),
    done: (s, n) => `lo and hi meet at place ${s.place}: the smallest item is ${s.value}. ${s.looks} look${s.looks === 1 ? '' : 's'}. The sorted list starts there: its place k is the item at (${s.place} + k) mod ${n}.`
  },

  // binary search on the answer (lecture 46)
  answer: {
    presets: [
      { label: 'Square root of 50', kind: 'sqrt', params: { n: 50 } },
      { label: 'Square root of 30', kind: 'sqrt', params: { n: 30 } },
      { label: '6th number divisible by 2 or 3', kind: 'magical', params: { a: 6, b: 2, c: 3 } },
      { label: '10th number divisible by 3 or 5', kind: 'magical', params: { a: 10, b: 3, c: 5 } }
    ],
    chooseProblem: 'The problem',
    unit: 'Look',
    row: 'The candidates for the answer',
    meters: { looks: 'looks', left: 'candidates unknown' },
    zones: { no: 'no (too small)', yes: 'yes', unknown: 'not known yet', now: 'tried now' },
    question: (kind, p) => (kind === 'sqrt' ? `is x × x bigger than ${p.n}?` : `are there at least ${p.a} numbers up to x that ${p.b} or ${p.c} divides?`),
    start: (s) => `${s.count} candidates for the answer, ${s.first} to ${s.bound}. For each one: ${s.question} The answers run no, ..., no, yes, ..., yes as the candidate grows, so the first yes is found by halving. The last candidate, ${s.bound}, is a yes.`,
    look: (s) => {
      if (s.problem === 'sqrt') {
        return `Try ${s.mid}: ${s.mid} × ${s.mid} = ${s.detail}. ${s.yes ? `That is bigger than ${s.params.n} (yes), so the first yes is at ${s.mid} or before it. hi moves to ${s.mid}.` : `That is not bigger than ${s.params.n} (no), so the first yes is after ${s.mid}. lo moves to ${s.mid + 1}.`}`;
      }
      return `Try ${s.mid}: ${s.detail} number${s.detail === 1 ? '' : 's'} up to ${s.mid} ${s.detail === 1 ? 'is' : 'are'} divisible by ${s.params.b} or ${s.params.c}. ${s.yes ? `At least ${s.params.a} (yes), so the first yes is at ${s.mid} or before it. hi moves to ${s.mid}.` : `Fewer than ${s.params.a} (no), so the first yes is after ${s.mid}. lo moves to ${s.mid + 1}.`}`;
    },
    done: (s) => (s.problem === 'sqrt'
      ? `lo and hi meet at ${s.lo}: the first candidate whose square is bigger than ${s.params.n}. The square root, rounded down, is the candidate before it: ${s.result}. ${s.looks} look${s.looks === 1 ? '' : 's'}, where counting up from 0 takes ${s.result} steps.`
      : `lo and hi meet at ${s.lo}: the ${ordinal(s.params.a)} number divisible by ${s.params.b} or ${s.params.c}. ${s.looks} look${s.looks === 1 ? '' : 's'}, where counting up from 1 takes ${s.result} steps.`)
  },

  // allocating books by halving on the limit (lecture 47)
  split: {
    presets: [
      { label: 'Four books, 2 students', pages: [12, 34, 67, 90], students: 2 },
      { label: 'Six books, 3 students', pages: [10, 20, 30, 40, 50, 60], students: 3 },
      { label: 'One huge book, 3 students', pages: [5, 17, 100, 11, 8], students: 3 }
    ],
    chooseList: 'The books and the students',
    unit: 'Question',
    row: 'The books in a row, each student reading a block',
    meters: { looks: 'questions', students: 'students needed', limit: 'limit tried' },
    zones: { odd: 'students 1, 3, ...', even: 'students 2, 4, ...', left: 'no cut shown' },
    start: (s) => `${s.n} books, ${s.students} students, each reading books next to each other. Try a limit x on the pages of one student: give a student books until the next one would go over x, then start the next student, and count the students. No limit below ${s.lo} (the biggest book) works, and ${s.hi} (all the pages) always does. The answers to "are ${s.students} students enough?" run no, ..., no, yes, ..., yes.`,
    look: (s) => `Try the limit ${s.mid}: the students read ${s.loads.join(', ')} pages, so ${s.needed} student${s.needed === 1 ? '' : 's'} ${s.needed === 1 ? 'is' : 'are'} needed. ${s.ok ? `That is at most ${s.students} (yes), so ${s.mid} is enough and the answer is ${s.mid} or less. hi moves to ${s.mid}.` : `That is more than ${s.students} (no), so ${s.mid} is too small. lo moves to ${s.mid + 1}.`}`,
    done: (s) => `lo and hi meet at ${s.limit}: the smallest limit that ${s.students} students can keep, which is the most pages any student has to read. ${s.looks} question${s.looks === 1 ? '' : 's'}, each one a single pass over the ${s.n} books.`
  },

  // two pointers from the two ends of a sorted list (lecture 48)
  pairTarget: {
    presets: [
      { label: 'Seven numbers', values: [1, 2, 3, 4, 5, 6, 7], target: 8 },
      { label: 'Four even numbers', values: [2, 4, 6, 8], target: 7 },
      { label: 'Five odd numbers', values: [1, 3, 5, 7, 9], target: 12 }
    ],
    targets: [7, 8, 10, 12],
    chooseList: 'The sorted list',
    targetLabel: 'Target sum',
    tryLabel: 'Try',
    unit: 'Look',
    row: 'The sorted list with a pointer at each end',
    meters: { pairs: 'pairs found', looks: 'looks', slow: 'every pair would take' },
    zones: { range: 'still to look at', now: 'the two being added', pair: 'a pair that was found', out: 'given up' },
    start: (s) => `${s.n} different numbers, sorted. Find the pairs that add up to ${s.target}. L is at the smallest number and R at the biggest.`,
    look: (s) => {
      const base = `${s.a} + ${s.b} = ${s.sum}`;
      if (s.outcome === 'low') return `${base}, below ${s.target}. ${s.a} needs a bigger partner than ${s.b}, and ${s.b} is the biggest number left: ${s.a} can pair with nothing. L moves on.`;
      if (s.outcome === 'high') return `${base}, above ${s.target}. ${s.b} is too big for every number left (${s.a} is the smallest of them): ${s.b} can pair with nothing. R moves in.`;
      return `${base}, which is the target: a pair. Count it. The numbers are different, so neither can pair again: both pointers move.`;
    },
    done: (s) => `L and R have met: ${s.pairs} pair${s.pairs === 1 ? '' : 's'} after ${s.looks} look${s.looks === 1 ? '' : 's'}. Looking at every pair takes ${s.slow}.`
  },

  // sorting by a given order with a table of counts (lecture 49)
  orderTally: {
    presets: [
      { label: 'The lecture list', a: [5, 3, 9, 3, 7, 5, 1, 9], b: [9, 3, 5] },
      { label: 'A number b lacks', a: [4, 2, 2, 8, 6], b: [2, 3] },
      { label: 'An empty order', a: [6, 1, 6, 3], b: [] }
    ],
    choose: 'The list and the order',
    unit: 'Step',
    inRow: 'The list to sort',
    outRow: 'The sorted list, written so far',
    meters: { looks: 'looks', slow: 'one pass over the list for each number of the order would take' },
    zones: { now: 'the number being written', written: 'already written', waiting: 'not written yet' },
    order: (b) => (b.length ? `The order: ${b.join(', ')}.` : 'The order is empty.'),
    table: (items) => (items.length ? `Counted and not yet written: ${items.map((e) => `${e.value} × ${e.c}`).join(', ')}.` : 'Nothing is left in the table.'),
    start: (s) => `${s.n} numbers are counted once: ${s.table.map((e) => `${e.value} × ${e.c}`).join(', ')}. The order of the list no longer matters, only which number it is.`,
    walk: (s) => (s.c === 0
      ? `${s.x} is next in the order, but the table does not have it: nothing is written.`
      : `${s.x} is next in the order and was counted ${s.c} time${s.c === 1 ? '' : 's'}: write it ${s.c} time${s.c === 1 ? '' : 's'} and delete it from the table.`),
    rest: (s) => `The order is used up. ${s.x} is not in it, and it is the smallest number left in the table: write it ${s.c} time${s.c === 1 ? '' : 's'}.`,
    done: (s) => `All ${s.n} numbers are written after ${s.looks} look${s.looks === 1 ? '' : 's'}: one pass over the list, one over the order, and the numbers that are left. Picking the items out once for every number of the order takes ${s.slow}.`
  },

  // the most points on one line, by directions (lecture 50)
  lineDirections: {
    presets: [
      { label: 'The lecture points', points: [[1, 1], [2, 2], [3, 3], [4, 1], [2, 3], [5, 5]] },
      { label: 'A vertical line', points: [[2, 0], [2, 2], [2, 4], [0, 1], [4, 3], [5, 5]] },
      { label: 'The anchor in the middle', points: [[2, 2], [0, 0], [1, 1], [3, 3], [5, 5], [0, 4]] }
    ],
    choose: 'The points',
    unit: 'Look',
    grid: 'The points on a grid, y growing upwards',
    meters: { best: 'most on one line', looks: 'looks', slow: 'every pair against every point would take' },
    zones: { anchor: 'the point being fixed', other: 'the point being looked at', same: 'seen in the same direction', rest: 'other points' },
    table: (items) => `Directions from the fixed point: ${items.map((e) => `(${e.key[0]}, ${e.key[1]}) × ${e.c}`).join(', ')}.`,
    start: (s) => `${s.n} points. Fix each point in turn, and look at the points after it. Every point on one line through the fixed point lies in the same direction from it.`,
    look: (s) => `${s.first ? 'A new fixed point, with an empty table. ' : ''}From (${s.a[0]}, ${s.a[1]}) to (${s.b[0]}, ${s.b[1]}) the step is (${s.dx}, ${s.dy}). ${s.g > 1 ? `Divide by the gcd ${s.g}: (${s.flipped ? -s.ndx : s.ndx}, ${s.flipped ? -s.ndy : s.ndy}).` : 'The gcd is 1.'}${s.flipped ? ` Turn it round, so that opposite sides give one key: (${s.ndx}, ${s.ndy}).` : ''} The direction (${s.ndx}, ${s.ndy}) has been seen ${s.count} time${s.count === 1 ? '' : 's'}, so ${s.count + 1} points are on that line, the fixed one included.`,
    done: (s) => `The most points on one line is ${s.best}, after ${s.looks} look${s.looks === 1 ? '' : 's'}. Checking every pair of points against every point takes ${s.slow}.`
  },

  // searching with the lps array (lecture 51)
  kmpMatch: {
    presets: [
      { label: 'abra in abracabra', text: 'abracabra', pattern: 'abra' },
      { label: 'A pattern with a long border', text: 'abababcab', pattern: 'ababcab' },
      { label: 'Almost matching', text: 'aaaaaaaab', pattern: 'aaab' }
    ],
    choose: 'The text and the pattern',
    unit: 'Look',
    text: 'The text',
    pattern: 'The pattern',
    lps: 'The lps array of the pattern',
    meters: { found: 'places found', looks: 'looks', slow: 'trying every start place would take' },
    zones: { now: 'the two letters being compared', matched: 'matched so far', found: 'a place found', rest: 'letters that differ' },
    start: (s) => `The text has ${s.n} letters and the pattern ${s.m}. The lps array of the pattern is ${s.lps.join(' ')}: how long a start of the pattern is also the end of what is matched. The place in the text only moves forward.`,
    match: (s) => `Text place ${s.i} is ${s.a} and pattern place ${s.j} is ${s.b}: they are the same. ${s.j + 1} letter${s.j === 0 ? ' is' : 's are'} matched now; move to the next text place.`,
    found: (s) => `Text place ${s.i} is ${s.a} and pattern place ${s.j} is ${s.b}: the same, and that is the last letter of the pattern. The pattern is found at place ${s.found}. Fall back to lps[${s.m - 1}] = ${s.next.j}, so that a match that overlaps this one is not missed.`,
    fall: (s) => `Text place ${s.i} is ${s.a} and pattern place ${s.j} is ${s.b}: different. ${s.j} letter${s.j === 1 ? ' was' : 's were'} matched. ${s.lpsAt === 0 ? 'No start of the pattern is also the end of what is matched' : s.lpsAt === 1 ? 'The lps array says that the last letter of what is matched is also the start of the pattern' : `The lps array says that the last ${s.lpsAt} letters of what is matched are also the start of the pattern`}. Keep the text place, and go on from pattern place ${s.next.j}.`,
    skip: (s) => `Text place ${s.i} is ${s.a} and pattern place 0 is ${s.b}: different, and nothing is matched. Move to the next text place.`,
    done: (s) => `The text is read to the end after ${s.looks} look${s.looks === 1 ? '' : 's'}: ${s.found.length === 0 ? 'the pattern is not in it' : `the pattern is at ${s.found.length === 1 ? 'place' : 'places'} ${s.found.join(', ')}`}. Trying every start place and comparing from the first letter takes ${s.slow}.`
  },

  // the shortest window that holds the needed letters (lecture 52)
  windowShrink: {
    presets: [
      { label: 'abc in aabdec', text: 'aabdec', needed: 'abc' },
      { label: 'ab in xabyba', text: 'xabyba', needed: 'ab' },
      { label: 'abc in abaacbab', text: 'abaacbab', needed: 'abc' }
    ],
    choose: 'The text and the needed letters',
    unit: 'Move',
    text: 'The text',
    meters: { missing: 'letters still missing', best: 'shortest window so far', moves: 'moves' },
    zones: { window: 'the window', taken: 'the letter just taken in', best: 'the shortest window so far', given: 'the letter just let go' },
    table: (items) => {
      const left = items.filter((e) => e[1] > 0);
      return left.length ? `Still needed: ${left.map((e) => `${e[0]} × ${e[1]}`).join(', ')}.` : 'Nothing is still needed.';
    },
    start: (s) => `The text has ${s.n} letters, and the window must hold ${s.needed.length} needed letter${s.needed.length === 1 ? '' : 's'}: ${s.needed.split('').join(', ')}. The window is empty, and all of them are missing.`,
    take: (s) => `Take ${s.c} in on the right (place ${s.r}). ${s.useful ? 'It was still needed: one less is missing.' : 'It is not needed, or there is enough of it already: nothing is missing less.'} ${s.missing === 0 ? 'Nothing is missing now.' : `${s.missing} still missing.`}`,
    note: (s) => `Nothing is missing: the window ${s.word} (places ${s.l} to ${s.r}) holds everything and is ${s.size} long. ${s.better ? 'It is the shortest so far: note it.' : 'It is not shorter than the one noted.'} Now try to let the first letter go.`,
    give: (s) => `Let ${s.d} go on the left. ${s.lost ? 'It was needed, and something is missing again: take letters in on the right.' : 'The window still holds everything, so go on shrinking.'}`,
    done: (s) => `The text is read to the end after ${s.moves} move${s.moves === 1 ? '' : 's'}. ${s.answer ? `The shortest window is ${s.answer}.` : 'No window holds every needed letter.'} Every letter came in once and went out at most once.`
  },

  // reversing the nodes from place m to place n of a linked list (lecture 53)
  reverseRange: {
    presets: [
      { label: 'Places 2 to 5 of 7', values: [1, 2, 3, 4, 5, 6, 7], m: 2, n: 5 },
      { label: 'The whole list', values: [1, 2, 3, 4, 5], m: 1, n: 5 },
      { label: 'The end of the list', values: [1, 2, 3, 4, 5, 6], m: 4, n: 6 }
    ],
    choose: 'The list and the range',
    unit: 'Step',
    nodes: 'The nodes, in the order they were made',
    links: 'Where the next link of each node points',
    none: '∅',
    meters: { flips: 'links turned round' },
    zones: { cur: 'the node being flipped', prev: 'the node it will point at', range: 'the range to reverse' },
    read: (values) => (values.length ? `Reading the list from the head: ${values.join(' → ')} → ∅` : 'Reading the list from the head: nothing.'),
    start: (s) => `Reverse places ${s.m} to ${s.n}, ${s.count} node${s.count === 1 ? '' : 's'}. ${s.front === null ? 'The range starts at the head, so a dummy node in front of it plays the node before.' : `The node before the range holds ${s.front}.`} Each flip turns one next link round to point at the node before it in the range; the first one points at nothing for now.`,
    flip: (s) => `Flip the node ${s.flipped}: its next link, which pointed at ${s.after === null ? 'nothing' : s.after}, is turned to point at ${s.to === null ? 'nothing' : s.to}. The rest of the list was kept in a pointer first, so it is not lost.`,
    'join-end': (s) => `The old first node of the range, ${s.first}, is now the last of it: link it to the node after the range${s.after === null ? ' (there is none: it points at nothing)' : `, ${s.after}`}.`,
    'join-front': (s) => `${s.front === null ? 'The head is now the old last node of the range' : `Link the node before the range, ${s.front}, to the old last node of the range`}, ${s.last}. The list is whole again.`,
    done: (s) => `The list reads ${s.order.join(' → ')} after ${s.flips} link${s.flips === 1 ? '' : 's'} turned round, and no value was copied.`
  },

  // finding where a cycle begins in a linked list (lecture 54)
  floydMeet: {
    presets: [
      { label: 'Eight nodes, back to 3', n: 8, pos: 3 },
      { label: 'No cycle', n: 6, pos: -1 },
      { label: 'Back to the head', n: 5, pos: 0 }
    ],
    choose: 'The list',
    unit: 'Move',
    nodes: 'The nodes in order (the number is the node)',
    meters: { rounds: 'rounds of the first loop', walks: 'steps of the walk' },
    zones: { slow: 'the slow pointer', fast: 'the fast pointer (or the walker, after the meeting)', start: 'the start of the cycle' },
    shape: (n, pos) => (pos === -1 ? `The last node, ${n - 1}, points at nothing: the list has no cycle.` : `The last node, ${n - 1}, points back at node ${pos}: the cycle is the nodes ${pos} to ${n - 1}${pos === 0 ? ', and no node comes before it.' : `, and the ${pos} node${pos === 1 ? '' : 's'} before it ${pos === 1 ? 'is' : 'are'} the tail.`}`),
    start: () => `Both pointers start at the head. The slow one will move one node and the fast one two nodes each round, for as long as the fast one has somewhere to go.`,
    move: (s) => (s.fast === -1 ? `Round ${s.rounds}: the slow pointer is on node ${s.slow}, and the fast one has run off the end of the list.` : `Round ${s.rounds}: the slow pointer is on node ${s.slow}, the fast one on node ${s.fast}. They are on different nodes, so go on.`),
    meet: (s) => `Round ${s.rounds}: both are on node ${s.slow}. The fast pointer has come up behind the slow one inside the cycle, so there is a cycle. This is not yet where it begins.`,
    end: (s) => `The fast pointer reached the end of the list after ${s.rounds} round${s.rounds === 1 ? '' : 's'}: there is no cycle.`,
    phase2: (s) => `Now put a walker back at the head (node 0) and leave the slow pointer at the meeting node, ${s.slow}. Both will move one node at a time. They are on the same node only at the start of the cycle.`,
    walk: (s) => `Walk ${s.walks}: the walker is on node ${s.walker} and the other pointer is on node ${s.slow}. Not the same node, so go on.`,
    found: (s) => `After ${s.walks} walk${s.walks === 1 ? '' : 's'} both are on node ${s.start}: the cycle begins at node ${s.start}.`
  },

  // a cache that drops the entry used least recently (lecture 55)
  lruOrder: {
    presets: [
      {
        label: 'Room for two',
        capacity: 2,
        ops: [{ kind: 'put', key: 'a', value: 1 }, { kind: 'put', key: 'b', value: 2 }, { kind: 'get', key: 'a' }, { kind: 'put', key: 'c', value: 3 }, { kind: 'get', key: 'b' }, { kind: 'get', key: 'a' }]
      },
      {
        label: 'Room for three',
        capacity: 3,
        ops: [{ kind: 'put', key: 'a', value: 1 }, { kind: 'put', key: 'b', value: 2 }, { kind: 'put', key: 'c', value: 3 }, { kind: 'get', key: 'a' }, { kind: 'put', key: 'd', value: 4 }, { kind: 'put', key: 'b', value: 9 }, { kind: 'put', key: 'e', value: 5 }, { kind: 'get', key: 'c' }]
      }
    ],
    choose: 'The operations',
    unit: 'Operation',
    slots: 'The keys, from the least recently used to the most recent',
    empty: '·',
    oldest: 'oldest',
    newest: 'newest',
    meters: { hits: 'hits', misses: 'misses', evictions: 'evictions' },
    zones: { touched: 'the key just used' },
    ops: (list) => `The operations: ${list.join(', ')}.`,
    start: (s) => `The cache holds at most ${s.capacity} entries and is empty. The left end is the entry used longest ago, and the right end the one used last.`,
    'put-new': (s) => `Put ${s.key} = ${s.value}: it is a new key. ${s.evicted ? `The cache is full, so the oldest entry, ${s.evicted}, is dropped to make room.` : 'There is room.'} ${s.key} goes in at the most recent end.`,
    'put-old': (s) => `Put ${s.key} = ${s.value}: ${s.key} is already there, so its value is replaced and nothing is dropped. It counts as a use, so it moves to the most recent end.`,
    'get-hit': (s) => `Get ${s.key}: found, ${s.result}. A hit counts as a use, so ${s.key} moves to the most recent end.`,
    'get-miss': (s) => `Get ${s.key}: not in the cache, so the answer is none and nothing moves.`,
    done: (s) => `The keys, oldest first: ${s.order.join(', ')}. ${s.hits} hit${s.hits === 1 ? '' : 's'}, ${s.misses} miss${s.misses === 1 ? '' : 'es'}, ${s.evictions} eviction${s.evictions === 1 ? '' : 's'}.`
  },

  // checking a string of brackets with a stack (lecture 56)
  bracketStack: {
    presets: [
      { label: 'Balanced', text: '([]{})' },
      { label: 'Wrong kind', text: '([)]' },
      { label: 'Never closed', text: '(()' },
      { label: 'Extra closer', text: '())' }
    ],
    choose: 'The string',
    unit: 'Character',
    string: 'The string, one character at a time',
    stack: 'The stack of brackets that are still open (the top is the most recent)',
    empty: '·',
    meters: { pushes: 'pushes', pops: 'pops', deepest: 'deepest stack' },
    zones: { now: 'the character, and the top of the stack', done: 'already read, or still open below the top' },
    start: (s) => `The string is ${s.text}. The stack is empty. Read one character at a time: an opening bracket is pushed, and a closing bracket has to close the one on top.`,
    push: (s) => `${s.ch} opens something, so push it. ${s.stack.length === 1 ? 'It is the only bracket open.' : `${s.stack.length} brackets are open now, ${s.stack.join(' ')} with the most recent last.`}`,
    match: (s) => `${s.ch} closes the bracket on top, ${s.opener}: they are the same kind, so pop it. ${s.stack.length ? `Still open: ${s.stack.join(' ')}.` : 'Nothing is open now.'}`,
    wrong: (s) => `${s.ch} has to close the bracket on top, which is ${s.opener}, and it is a different kind. The string is not balanced, and the rest of it need not be read.`,
    stray: (s) => `${s.ch} closes something, but nothing is open. The string is not balanced.`,
    balanced: (s) => `The string is read and the stack is empty: every bracket was closed by the right kind, in the right order. The stack was never deeper than ${s.deepest}.`,
    open: (s) => `The string is read, but ${s.stack.join(' ')} ${s.stack.length === 1 ? 'is' : 'are'} still open, so it is not balanced: an empty stack is part of the answer.`
  },

  // the next greater value with a monotonic stack (lecture 57)
  monotoneStack: {
    presets: [
      { label: 'The lecture example', values: [4, 5, 2, 10] },
      { label: 'Up and down', values: [2, 7, 4, 3, 5, 1, 6] },
      { label: 'Going down', values: [9, 7, 5, 3, 1] }
    ],
    choose: 'The values',
    unit: 'Step',
    values: 'The values, from left to right',
    answers: 'The next greater value to the right (? while it is still waiting, - for none)',
    stack: 'The stack of values that are still waiting (the most recent on top)',
    unknown: '?',
    none: '-',
    empty: '·',
    meters: { pushes: 'pushes', pops: 'pops' },
    zones: { now: 'the value being read, the answer just found, and the top of the stack', done: 'answered, or waiting below the top' },
    start: (s) => `${s.n} values, left to right. The stack holds the values that have not found a greater value to their right yet. Its values only go down from the bottom to the top.`,
    pop: (s) => `${s.value} is greater than the top of the stack, ${s.poppedValue}: so ${s.value} is the next greater value of ${s.poppedValue}. Pop it, and look at the new top.`,
    push: (s) => `${s.value} is not greater than the top, or the stack is empty, so nothing more is answered. ${s.value} starts to wait: push it. The stack is now ${s.stackValues.join(', ')} with the most recent last.`,
    done: (s) => `The values are all read. ${s.leftValues.length ? `${s.leftValues.join(', ')} ${s.leftValues.length === 1 ? 'is' : 'are'} still waiting: nothing greater comes after ${s.leftValues.length === 1 ? 'it' : 'them'}, so the answer is none.` : 'Nothing is waiting.'}`
  },

  // the three depth-first orders of a binary tree with one stack (lecture 58)
  traversalStack: {
    presets: [
      { label: 'Preorder', order: 'preorder', values: [1, 2, 3, 4, 5, null, 6] },
      { label: 'Inorder', order: 'inorder', values: [1, 2, 3, 4, 5, null, 6] },
      { label: 'Postorder', order: 'postorder', values: [1, 2, 3, 4, 5, null, 6] },
      { label: 'Postorder, one right branch', order: 'postorder', values: [1, null, 2, null, 3] }
    ],
    choose: 'The order',
    unit: 'Step',
    tree: 'The tree, level by level (· for a missing child)',
    stack: 'The stack of nodes that are not finished (the most recent on top)',
    order: 'The order so far',
    empty: '·',
    zones: { now: 'the node being handled, and the top of the stack', done: 'already in the order, or waiting below the top' },
    start: (s) => `A tree of ${s.n} nodes, read as ${s.order}. One stack replaces the recursion: it holds the nodes that are not finished.`,
    push: (s) => `Go down to the left: ${s.value} waits on the stack until its left side is done. The stack is now ${s.stackValues.join(', ')}.`,
    visit: (s) => `${s.value} is finished: it goes into the order.${s.pushed.length ? ` Its children ${s.pushed.join(' and ')} now wait on the stack (the left one on top).` : ''} The order so far is ${s.seen.join(', ')}.`,
    turn: (s) => `${s.value} has a right child, ${s.to}, that is not done yet: go there first. ${s.value} stays on the stack.`,
    done: (s) => `The stack is empty. The order is ${s.seen.join(', ')}: every node was visited once, with no recursion.`
  },

  // the levels of a binary tree with a queue (lecture 59)
  levelQueue: {
    presets: [
      { label: 'Level order', mode: 'levels', values: [1, 2, 3, 4, 5, null, 6] },
      { label: 'Zigzag', mode: 'zigzag', values: [1, 2, 3, 4, 5, null, 6] },
      { label: 'Right view', mode: 'right', values: [1, 2, 3, 4, null, null, null, 5] }
    ],
    choose: 'What to write',
    unit: 'Step',
    tree: 'The tree, level by level (· for a missing child)',
    queue: 'The queue (the front on the left)',
    out: {
      levels: 'The levels written so far, left to right',
      zigzag: 'The levels written so far (every second level turned round)',
      right: 'The right view so far (the last node of each level)'
    },
    empty: '·',
    zones: { now: 'the node taken off the queue, and the level that is being taken off', done: 'already written, or waiting in the queue' },
    start: (s) => `A tree of ${s.n} nodes. The queue starts with the root. Each round takes off exactly the nodes that are in the queue when it starts: one level.`,
    level: (s) => `Level ${s.depth + 1} starts: the queue holds ${s.size} node${s.size === 1 ? '' : 's'}, and they are exactly this level. Take that many off the front; whatever they add goes in behind.`,
    pop: (s) => `Take ${s.value} off the front.${s.pushed.length ? ` Its children ${s.pushed.join(' and ')} go in at the back.` : ' It has no children.'}`,
    close: (s) => s.mode === 'right'
      ? `The level is done. The node you see from the right is the last one: ${s.added.join(', ')}.`
      : `The level is done. It is written ${s.mode === 'zigzag' && s.depth % 2 === 1 ? 'from right to left' : 'from left to right'}: ${s.added.join(', ')}.`,
    done: (s) => `The queue is empty: ${s.levels} levels, and the nodes were taken off the queue once each. Written: ${s.seen.join(', ')}.`
  },

  // a queue kept in a ring of cells (lecture 60)
  ringQueue: {
    presets: [
      { label: 'Join and serve', capacity: 4, ops: [10, 20, 30, 'out', 'out', 40] },
      { label: 'Wrap round', capacity: 4, ops: [10, 20, 30, 40, 'out', 'out', 50, 60] },
      { label: 'Full and empty', capacity: 3, ops: [1, 2, 3, 4, 'out', 'out', 'out', 'out'] }
    ],
    choose: 'What happens',
    unit: 'Step',
    cells: 'The cells of the queue (head = the front, tail = the next free cell)',
    served: 'Served so far, in order',
    blank: '·',
    meters: { waiting: 'People waiting' },
    zones: { now: 'the cell written or served now', done: 'a person who is waiting', stale: 'a cell served already (its old value stays, and will be written over)' },
    start: (s) => `A queue with room for ${s.capacity}. The front (head) is cell ${s.head}, and the next free cell (tail) is cell ${s.tail}. The cells are a ring: after the last one comes cell 0.`,
    enqueue: (s) => `${s.value} joins the back, in cell ${s.at}${s.wrapped ? ', which is cell 0 again: the tail went past the last cell and wrapped round' : ''}. No one is moved.`,
    dequeue: (s) => `${s.value} is served from the front, cell ${s.at}. The head moves on to cell ${s.head}${s.wrapped ? ', wrapping round to the start' : ''}. Nothing is shifted: the old value just stays in its cell until it is written over.`,
    full: (s) => `The queue is full (${s.count} of ${s.capacity}). ${s.value} cannot join: nothing is added, and nothing is lost.`,
    empty: () => 'The queue is empty: there is no one to serve, and the head stays where it is.',
    done: (s) => `Done. ${s.served.length ? `Served in the order they joined: ${s.served.join(', ')}.` : 'No one was served.'} ${s.count} still waiting. Every operation took the same few steps, however full the ring was.`
  },

  // the maximum of every window with a deque (lecture 61)
  monotoneDeque: {
    presets: [
      { label: 'The lecture example', values: [1, 3, -1, -3, 5, 3, 6, 7], k: 3 },
      { label: 'Falling numbers', values: [9, 7, 6, 4, 3, 1], k: 3 },
      { label: 'Rising numbers', values: [1, 2, 3, 4, 5, 6], k: 3 }
    ],
    choose: 'The numbers',
    unit: 'Step',
    row: 'The numbers (the window is the last k up to the one that has just arrived)',
    deque: 'The deque (values, the front has the largest)',
    answers: 'The maximum of each window',
    blank: '·',
    meters: { looks: 'items moved in or out of the deque', slow: 'looks at every number of every window' },
    zones: { window: 'the current window', now: 'the number that has just arrived', kept: 'a number in the deque' },
    start: (s) => `${s.n} numbers and windows of ${s.k}. The deque starts empty. It will hold the numbers that could still be the maximum of a window, the largest at the front.`,
    popBack: (s) => `${s.gone} is at the back of the deque, and it is not larger than ${s.value}, which has just arrived. While ${s.value} is in the window it can never be the maximum, because ${s.value} is as big and stays longer: drop it from the back.`,
    push: (s) => `${s.value} goes in at the back. The deque now has ${s.size} number${s.size === 1 ? '' : 's'}, each smaller than the one before it.`,
    expire: (s) => `${s.gone} is at the front but has left the window, which is only the last ${s.k} numbers: drop it from the front.`,
    answer: (s) => `The window ends at ${s.value}. The front of the deque is the largest number in it: ${s.max}. Written: ${s.out.join(', ')}.`,
    done: (s) => `Done. ${s.out.length} maxima, after ${s.looks} moves in or out of the deque. Looking at every number of every window takes ${s.slow}.`
  },

  // the container with the most water (lecture 48)
  water: {
    presets: [
      { label: 'The classic nine walls', heights: [1, 8, 6, 2, 5, 4, 8, 3, 7] },
      { label: 'Tall walls at the ends', heights: [4, 3, 2, 1, 4] },
      { label: 'Tall wall in the middle', heights: [2, 3, 10, 5, 7, 8, 9] }
    ],
    chooseList: 'The walls',
    unit: 'Look',
    row: 'The heights of the walls',
    meters: { area: 'water here', best: 'best so far', looks: 'looks' },
    zones: { range: 'walls still in play', now: 'the two walls', out: 'given up' },
    start: (s) => `${s.n} walls. Two walls and the ground hold min(height, height) × (distance) of water. Start with the two outer walls: the widest container.`,
    look: (s) => `Walls ${s.a} and ${s.b}, ${s.width} apart: ${s.low} × ${s.width} = ${s.area} of water. The best so far is ${s.best}. The shorter wall (${s.low}) cannot do better with any wall that is left, because the width only shrinks and the height stays at most ${s.low}: give it up, ${s.moves} moves in.`,
    done: (s) => `The pointers have met. The most water is ${s.best}, after ${s.looks} look${s.looks === 1 ? '' : 's'}; trying every pair takes ${s.slow}.`
  },
  // a heap, one swap at a time (lecture 68)
  heapSift: {
    presets: [
      { label: 'The lecture example', ops: [...push(5, 3, 8, 1, 2), ...pops(5)] },
      { label: 'Rising numbers', ops: [...push(1, 2, 3, 4, 5, 6, 7), ...pops(3)] },
      { label: 'Falling numbers', ops: [...push(7, 6, 5, 4, 3, 2, 1), ...pops(3)] }
    ],
    choose: 'The numbers',
    unit: 'Step',
    tree: 'The heap as a tree',
    row: 'The same heap as an array (the children of place i are 2i+1 and 2i+2)',
    out: 'Taken out so far, in order',
    blank: '·',
    zones: { now: 'the value that is moving', range: 'the value it swapped with' },
    meters: { swaps: 'swaps', size: 'values in the heap' },
    start: 'An empty min-heap. A new value goes at the end and is swapped up while it is smaller than its parent. The smallest is always at the front: take it, put the last value in its place, and swap that down while a child is smaller.',
    push: (s) => `Push ${s.value}: it goes at the end of the array, the first free place of the bottom level.`,
    up: (s) => `${s.value} is smaller than its parent ${s.other}: swap them. ${s.value} is one level higher.`,
    rest: (s) => (s.parent === null ? `${s.value} is at the top, and cannot go higher.` : `${s.value} is not smaller than its parent ${s.parent}: it stays. The heap is in order again.`),
    pop: (s) => (s.size === 0 ? `Pop: ${s.value} was the only value, and it is taken out.` : `Pop: the front, ${s.value}, is the smallest, and it is taken out. The last value, ${s.moved}, takes its place at the top.`),
    down: (s) => `${s.value} is larger than its smaller child ${s.other}: swap them. ${s.value} is one level lower.`,
    settle: (s) => `${s.value} is not larger than any child it has: it stays. The heap is in order again.`,
    done: (s) => (s.out.length
      ? `Done. ${s.out.length} value${s.out.length === 1 ? '' : 's'} taken out, in order: ${s.out.join(', ')}. ${s.swaps} swap${s.swaps === 1 ? '' : 's'} in all.`
      : `Done. ${s.size} values in the heap, the smallest, ${s.front}, at the front, after ${s.swaps} swap${s.swaps === 1 ? '' : 's'}.`)
  },

  // the b smallest of a stream, with a heap of b (lecture 68)
  topB: {
    presets: [
      { label: 'The lecture example', values: [10, 8, 89, 1, 25, 4, 2, 50], b: 3 },
      { label: 'Rising values', values: [1, 2, 3, 4, 5, 6, 7, 8], b: 3 },
      { label: 'Falling values', values: [9, 8, 7, 6, 5, 4, 3, 2], b: 3 }
    ],
    choose: 'The stream',
    unit: 'Step',
    stream: 'The stream (the value that has just arrived is marked)',
    tree: 'The heap of the best so far: the largest of them is at the top, the one to beat',
    kept: 'The values kept, smallest first',
    blank: '·',
    zones: { now: 'the value that has just arrived', hit: 'a value that was let in' },
    meters: { entered: 'values that went into the heap', swaps: 'swaps' },
    start: (s) => `${s.n} values, and the ${s.b} smallest are wanted. The heap keeps the ${s.b} smallest so far, with the largest of them at the top: that is the one a new value has to beat.`,
    push: (s) => `${s.value} arrives and the heap is not full yet (fewer than ${s.b}): it goes in.`,
    replace: (s) => `${s.value} is smaller than ${s.gone}, the largest of the ${s.b} kept: ${s.gone} is taken out and ${s.value} goes in.`,
    skip: (s) => `${s.value} is not smaller than ${s.worst}, the largest of the ${s.b} kept: it can never be one of the ${s.b} smallest, so it is passed over and the heap does not change.`,
    done: (s) => `Done. The ${s.b} smallest are ${s.kept.join(', ')}. Only ${s.entered} of the ${s.n} values went into the heap, after ${s.swaps} swap${s.swaps === 1 ? '' : 's'}.`
  },

  // the running median with two heaps (lecture 69)
  twoHeaps: {
    presets: [
      { label: 'The lecture example', values: [5, 15, 1, 3, 8, 2] },
      { label: 'Rising numbers', values: [1, 2, 3, 4, 5, 6, 7] },
      { label: 'Falling numbers', values: [7, 6, 5, 4, 3, 2, 1] }
    ],
    choose: 'The numbers',
    unit: 'Step',
    stream: 'The stream (the number that has just arrived is marked)',
    low: 'The lower half: a max-heap, the largest on top',
    high: 'The upper half: a min-heap, the smallest on top',
    medians: 'The medians so far',
    blank: '·',
    zones: { now: 'the number that has just moved', range: 'the median' },
    meters: { median: 'median', ops: 'heap operations' },
    start: (s) => `${s.n} numbers will arrive. The lower half keeps the smaller numbers and the upper half the larger ones, and the lower half has the same count or one more. The median is the top of the lower half.`,
    arrive: (s) => `${s.value} arrives and goes into the lower half.`,
    lift: (s) => `The largest of the lower half, ${s.value}, moves to the upper half. Now no number of the lower half is larger than a number of the upper half.`,
    back: (s) => `The upper half has more numbers than the lower half, so its smallest, ${s.value}, moves back to the lower half. The median of the ${s.count} number${s.count === 1 ? '' : 's'} so far is ${s.median}.`,
    even: (s) => `The lower half has the same count as the upper half, or one more: nothing moves. The median of the ${s.count} number${s.count === 1 ? '' : 's'} so far is ${s.median}.`,
    done: (s) => `Done. The medians are ${s.medians.join(', ')}, after ${s.ops} heap operations.`
  },

  // merging sorted lists with a heap of their fronts (lecture 69)
  kWay: {
    presets: [
      { label: 'The lecture example', lists: [[1, 4, 5], [1, 3, 4], [2, 6]] },
      { label: 'Lists side by side', lists: [[1, 2, 3], [4, 5, 6], [7, 8, 9]] },
      { label: 'Lists taking turns', lists: [[1, 4, 7], [2, 5, 8], [3, 6, 9]] }
    ],
    choose: 'The lists',
    unit: 'Step',
    list: (n) => `List ${n}`,
    heap: 'The heap of fronts: the smallest on top',
    out: 'The merged list',
    blank: '·',
    zones: { now: 'the number just taken', hit: 'a number in the heap' },
    meters: { ops: 'heap operations', size: 'numbers in the heap' },
    start: (s) => `${s.k} sorted lists. The heap holds the front number of each list, and its top is the smallest of them: the next number of the answer.`,
    take: (s) => `Take ${s.value}, the top of the heap, into the answer. It came from list ${s.list + 1}.`,
    next: (s) => `List ${s.list + 1} shows its next number, ${s.value}: it goes into the heap.`,
    last: (s) => `List ${s.list + 1} has no more numbers: nothing goes into the heap.`,
    done: (s) => `Done. ${s.out.length} numbers merged in ${s.ops} heap operations, and the heap never held more than ${s.biggest}.`
  }
};

