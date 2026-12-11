// The words of the pieces of Recursion 1 and 2 (lectures 22 and 23). Kept apart from the other groups so that the first piece a reader opens loads only the words of its own group.

const fmt = (n) => n.toLocaleString('en-US');

export const PLAY_RECURSION = {
  // a step-through: the calls and returns of a recursive function, and the stack of calls that are waiting
  trace: {
    functions: [
      { id: 'factorial', label: 'factorial(n)', n: 4, min: 0, max: 7, presets: [3, 5, 7] },
      { id: 'digits', label: 'digit_sum(n)', n: 1729, min: 0, max: 99999, presets: [1729, 405, 99999] },
      { id: 'fibonacci', label: 'fib(n)', n: 4, min: 0, max: 6, presets: [3, 4, 6] }
    ],
    choose: 'The function',
    n: 'Its input (n)',
    tryN: 'Try an input',
    unit: 'Step',
    stackLabel: 'The call stack: the calls that are waiting, the newest on top',
    emptyStack: 'no call is waiting',
    meters: { depth: 'calls waiting now', deepest: 'most waiting at once', calls: 'calls so far' },
    frame: { called: 'just called', waits: (child) => `waits for ${child}`, base: (value) => `base case: answers ${value} at once`, returns: (value, expr) => `returns ${value}${expr ? ` (${expr})` : ''}` },
    start: (label) => `${label} will call itself on a smaller input until a call reaches a base case. Each call puts a frame on the stack, and each return takes one off. Step through to watch.`,
    call: (s) => {
      const by = s.stack.length > 1 ? ` by ${s.stack[s.stack.length - 2]}` : '';
      return `${s.label} is called${by}. Its frame goes on top of the stack: ${s.stack.length} call${s.stack.length === 1 ? ' is' : 's are'} waiting.`;
    },
    base: (s) => `${s.label} is a base case: it knows its answer, ${s.value}, without calling anything.`,
    ret: (s) => {
      const to = s.stack.length > 1 ? ` to ${s.stack[s.stack.length - 2]}` : '';
      return `${s.label} returns ${s.value}${s.expr && !/^(the base case|one digit|a base case)$/.test(s.expr) ? ` (${s.expr})` : ''}${to}. Its frame comes off the stack.`;
    },
    done: (s) => `The first call has returned ${fmt(s.value)}. ${fmt(s.calls)} call${s.calls === 1 ? '' : 's'} in all, and at most ${s.deepest} waiting at once.`
  },

  // a playground: how many calls plain recursive Fibonacci makes, against the same function that writes its answers down
  repeats: {
    choose: 'The size',
    n: 'Which Fibonacci number (n)',
    tryN: 'Try a size',
    presets: [5, 10, 20, 30],
    meters: { value: 'fib(n)', plain: 'calls, plain recursion', memo: 'calls, answers written down', ratio: 'times as many calls' },
    chipsLabel: 'How many times each value is asked for in plain recursion',
    tooMany: 'Choose n of 12 or less to list them all.',
    chip: (k, count) => `fib(${k}) × ${count}`,
    summary: (n, run) => {
      if (n < 2) return `fib(${n}) is a base case: one call, nothing to repeat.`;
      const worst = run.asked[1];
      return `Plain recursion calls the function ${fmt(run.plain)} times for fib(${n}). fib(1) alone is asked for ${fmt(worst)} times. Writing each answer down the first time makes it ${fmt(run.memo)} calls.`;
    },
    ratio: (run) => (run.memo ? fmt(Math.round(run.plain / run.memo)) : '1')
  },

  // a playground: how many calls x^n takes by peeling one factor off, by halving the exponent, and by halving it but asking for the half twice (lecture 23)
  power: {
    n: 'The exponent (n)',
    tryN: 'Try an exponent',
    presets: [10, 100, 1000, 1000000, 1000000000, 1000000000000000],
    meters: { peel: 'calls, one factor at a time', halve: 'calls, halving the exponent', twice: 'calls, the half asked for twice', ratio: 'times fewer calls by halving' },
    chainLabel: 'The exponents the halving visits (an odd one needs one more multiplication)',
    chip: (k) => fmt(k),
    more: (count) => `${fmt(count)} more`,
    summary: (r) => {
      if (r.n === 0) return 'x to the power 0 is 1: the base case, one call.';
      return `Taking one factor off at a time makes ${fmt(r.peel)} calls, all waiting at once. Halving the exponent makes ${fmt(r.halve)}: ${fmt(r.bits)} halvings, and the base case. Asking for the half twice at every level makes ${fmt(r.twice)}: about twice as many calls as the exponent.`;
    },
    ratio: (r) => fmt(Math.round(r.peel / r.halve))
  },

  // a step-through: the kth symbol of a row of the grammar 0 -> 01, 1 -> 10, found by asking the parent in the row above (lecture 23)
  kth: {
    rows: 'The rows (n)',
    rowsLabel: (n) => `${n} rows`,
    k: 'The place in the last row (k)',
    tryK: 'Try a place',
    unit: 'Step',
    rowLabel: (row) => `row ${row}`,
    unknown: '?',
    meters: { calls: 'calls so far', answer: 'the kth symbol' },
    notYet: 'not yet',
    start: (n, k) => `Which symbol is at place ${k} of row ${n}? The program does not build the rows (the ones drawn here are only for you to check against). It asks the place above, until row 1. Step through to watch.`,
    ask: (s) => `Place ${s.place} of row ${s.row} came from place ${Math.floor((s.place + 1) / 2)} of row ${s.row - 1}: (${s.place} + 1) // 2. It asks that place.`,
    base: (s) => `Row 1 is just 0, so place ${s.place} of row 1 answers 0 at once. Now the answers come back down.`,
    answer: (s) => `Place ${s.place} of row ${s.row} is ${s.place % 2 === 1 ? 'odd' : 'even'}, so it is the ${s.place % 2 === 1 ? 'first' : 'second'} child of its parent, ${s.parent}: ${s.flipped ? `the other symbol, ${s.symbol}` : `the same symbol, ${s.symbol}`}.`,
    done: (s, run) => `Place ${run.k} of row ${run.n} is ${s.symbol}, found in ${run.calls} calls and without building a row.`
  },

  // a step-through: the Gray code of n bits, built from the code of n - 1 bits by reflecting it (lecture 23)
  gray: {
    n: 'The number of bits (n)',
    tryN: 'Try a size',
    unit: 'Step',
    listLabel: 'The list so far, in binary',
    none: '(no bits yet)',
    key: { old: 'the list of the level before', mirror: 'the same list backwards', seam: 'the two numbers at the seam' },
    meters: { count: 'numbers in the list', changed: 'most bits that change between neighbours' },
    start: (n) => `The Gray code of 0 bits has one number, 0, which has no bits. Each level makes the code for one more bit out of the code for one bit fewer. Step through ${n} levels to watch.`,
    copy: (s) => `Level ${s.level} starts from the code for ${s.level - 1} bit${s.level === 2 ? '' : 's'}: ${s.list.length} number${s.list.length === 1 ? '' : 's'}.`,
    reflect: () => `Write the same list backwards after it. The two numbers at the seam are now the same number, so nothing changes between them.`,
    prefix: () => `Give the first half a leading 0 and the reflected half a leading 1. At the seam the two numbers now differ only in that new bit, and no two neighbours differ in more than one.`
  }
};
