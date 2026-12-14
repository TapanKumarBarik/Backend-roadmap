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
  },

  // a step-through: the Tower of Hanoi move by move, and why each move is the disk it is (lecture 24)
  hanoi: {
    disks: 'The number of disks',
    label: 'The Tower of Hanoi, move by move',
    unit: 'Move',
    peg: (name) => `peg ${name}`,
    meters: { moves: 'moves made', total: 'moves in all', disk: 'disk this move carries' },
    none: '–',
    start: (n, total) => `${n} disks sit on peg A and all of them have to reach peg C, one disk at a time and never a disk on a smaller one. The recursion makes ${fmt(total)} moves. Step through them.`,
    move: (s, run) => {
      const spare = ['A', 'B', 'C'].find((peg) => peg !== s.from && peg !== s.to);
      const base = `Move ${s.k} of ${fmt(run.moves)}: disk ${s.disk} goes from peg ${s.from} to peg ${s.to}. ${s.k} is ${s.k.toString(2)} in binary, with ${s.zeros} zero${s.zeros === 1 ? '' : 's'} at the end, so the disk is ${s.zeros} + 1 = ${s.disk}.`;
      return s.disk === run.n ? `${base} It is the biggest disk, so the other ${run.n - 1} are all on peg ${spare}, and they will have to come back on top of it.` : base;
    },
    done: (s, run) => `Move ${s.k} of ${fmt(run.moves)}: disk ${s.disk} goes from peg ${s.from} to peg ${s.to}, and all ${run.n} disks are on peg C. ${fmt(run.moves)} moves is 2^${run.n} − 1. The recursion made ${fmt(run.calls)} calls and never had more than ${run.deepest} waiting.`
  },

  // a playground: the tree of calls of a recurrence, one level at a time, and who pays (lecture 24)
  tree: {
    rule: 'The rule',
    shapes: [
      { id: 'halve-one', label: 'T(n / 2) + 1', like: 'binary search: one call on half the input and a step of work' },
      { id: 'halve-n', label: 'T(n / 2) + n', like: 'one call on half the input and a pass over all of it' },
      { id: 'split-one', label: '2T(n / 2) + 1', like: 'summing a list by halves: two calls on halves and a step of work' },
      { id: 'split-n', label: '2T(n / 2) + n', like: 'merge sort: two calls on halves and a pass to join them' },
      { id: 'hanoi', label: '2T(n − 1) + 1', like: 'Tower of Hanoi: two calls on one disk fewer' },
      { id: 'slices', label: 'T(n − 1) + n', like: 'one call on n − 1 and a copy of the rest, as with slices' }
    ],
    n: 'The size (n)',
    tryN: 'Try a size',
    presets: { halve: [4, 16, 256, 1048576], step: [4, 8, 16, 20] },
    like: (shape) => `Like ${shape.like}.`,
    meters: { levels: 'levels', total: 'steps in all', ratio: 'steps in all ÷ n' },
    levelsLabel: 'The tree, one level at a time',
    level: (i) => `level ${i}`,
    note: (l) => `${fmt(l.calls)} call${l.calls === 1 ? '' : 's'} of size ${fmt(l.size)}, ${fmt(l.work)} step${l.work === 1 ? '' : 's'} each`,
    ratio: (r) => (r.total / r.n).toLocaleString('en-US', { maximumFractionDigits: 2 }),
    verdict: (r) => {
      const first = r.levels[0].cost;
      const last = r.levels[r.levels.length - 1].cost;
      if (r.kind === 'one') return `With a size of 1 the tree is a single call, and it costs ${fmt(r.total)}.`;
      if (r.kind === 'top') return `The top level costs ${fmt(first)}, as much as all the other levels together (${fmt(r.total - first)}): the top pays.`;
      if (r.kind === 'bottom') return `The bottom level costs ${fmt(last)}, as much as all the other levels together (${fmt(r.total - last)}): the bottom pays.`;
      return `No level costs as much as all the others together, so every level pays: ${fmt(r.total)} steps over ${r.levels.length} levels.`;
    }
  },

  // a step-through: the take-or-leave recursion over items a, b, c ..., one call at a time, with the take undone on the way back (lecture 25)
  choices: {
    items: 'The number of items',
    label: 'Take or leave each item',
    unit: 'Step',
    state: { leave: 'left out', take: 'taken', now: 'deciding', later: 'not yet' },
    foundLabel: 'The subsets found so far (– is the empty subset)',
    none: 'none yet',
    dash: '–',
    meters: { calls: 'calls so far', waiting: 'calls waiting now', found: 'subsets found' },
    name: (j) => String.fromCharCode(97 + j),
    start: (n, subsets) => `${n} items, a to ${String.fromCharCode(96 + n)}. Each one is left out or taken, so there are ${fmt(subsets)} subsets. The recursion decides about one item at a time: first leave it out, then take it. Step through it.`,
    decided: (s, name) => (s.path.length ? s.path.map((c, j) => `${name(j)} ${c === 'take' ? 'taken' : 'left out'}`).join(', ') : 'nothing decided yet'),
    call: (s, name, decided) => `A call decides about item ${name(s.i)}. So far: ${decided}. It will leave ${name(s.i)} out first, and then take it.`,
    leaf: (s, name, k) => `Every item is decided: ${s.subset ? `${[...s.subset].join(', ')} taken` : 'nothing taken'}. That is subset number ${k}. The call returns.`,
    undo: (s, name) => (s.i === 0
      ? 'Both choices for the first item are done, and the first call returns: the recursion is finished.'
      : `Both choices for item ${name(s.i)} are done, and ${name(s.i)} is no longer taken, so the call for item ${name(s.i - 1)} finds the list as it left it.`),
    done: (run) => `All ${fmt(run.subsets.length)} subsets were found in ${fmt(run.calls)} calls, and never more than ${run.deepest} were waiting at once.`
  },

  // a step-through: all the masks of n items in counting order or in Gray order, and how many items change at each step (lecture 25)
  walk: {
    items: 'The number of items',
    order: 'The order of the masks',
    orders: { count: 'Counting', gray: 'Gray' },
    label: 'Walking through all the subsets',
    unit: 'Step',
    name: (j) => String.fromCharCode(97 + j),
    meters: { changed: 'items changed by this step', total: 'changes so far', sum: 'sum of the subset' },
    none: '–',
    start: (run) => `${run.n} items worth ${run.values.join(', ')}, so ${fmt(2 ** run.n)} masks. ${run.order === 'gray' ? 'In Gray order each mask is k xor (k >> 1)' : 'In counting order each mask is k'}. Step through them from the empty subset and watch how many items change each time.`,
    list: (items, run) => items.map((b) => `item ${String.fromCharCode(97 + b)} (${run.values[b]})`).join(', '),
    move: (s, run, bin) => {
      const list = (items) => items.map((b) => `item ${String.fromCharCode(97 + b)} (${run.values[b]})`).join(', ');
      const parts = [];
      if (s.entered.length) parts.push(`${list(s.entered)} ${s.entered.length === 1 ? 'enters' : 'enter'}`);
      if (s.left.length) parts.push(`${list(s.left)} ${s.left.length === 1 ? 'leaves' : 'leave'}`);
      const head = run.order === 'gray'
        ? `Step ${s.k}: the mask is ${s.k} xor ${s.k >> 1} = ${bin(s.mask)}, one item changes: the lowest 1 bit of ${s.k} (${bin(s.k)}) is bit ${s.flipped[0]}.`
        : `Step ${s.k}: the mask counts from ${bin(s.k - 1)} to ${bin(s.mask)}, and ${s.flipped.length} item${s.flipped.length === 1 ? '' : 's'} change${s.flipped.length === 1 ? 's' : ''}.`;
      const said = parts.join(' and ');
      return `${head} ${said.charAt(0).toUpperCase()}${said.slice(1)}. The sum is ${s.sum}.`;
    },
    done: (run) => `All ${fmt(2 ** run.n)} subsets are visited, with ${fmt(run.flips)} changes in all${run.order === 'gray' ? ': one for every step' : `, and at most ${run.biggest} at once`}.`
  },

  // a step-through: the search for a subsequence of positive numbers with a given sum, with and without the cuts (lecture 26)
  search: {
    label: 'Searching for a sum',
    unit: 'Call',
    cases: 'The numbers and the target',
    cuts: 'Cuts',
    modes: ['No cut', 'Cut when over', 'Both cuts'],
    state: { take: 'taken', leave: 'left out', now: 'deciding', later: 'not yet' },
    verdicts: { go: 'goes on', found: 'found it', end: 'no numbers left', over: 'cut: over the target', short: 'cut: cannot reach the target' },
    meters: { calls: 'calls so far', sum: 'sum so far', whole: 'calls of the whole tree' },
    caseName: (c) => `${c.numbers.join(', ')} to make ${c.target}`,
    modeText: ['Nothing is cut, so every branch is followed to the end.', 'A branch is cut as soon as its sum is over the target.', 'A branch is cut when its sum is over the target, or when the numbers still to come cannot bring it up to the target.'],
    start: (run, modeText) => `The numbers are ${run.numbers.join(', ')} and the target is ${run.target}. Each call decides about one number: it takes it first, then leaves it. ${modeText} The whole tree would be ${fmt(run.whole)} calls. Step through the search.`,
    decided: (s, numbers) => (s.path.length ? s.path.map((c, j) => `${numbers[j]} ${c === 'take' ? 'taken' : 'left out'}`).join(', ') : 'nothing decided yet'),
    go: (s, numbers, decided) => `Call ${s.calls}: ${decided}, so the sum is ${s.total}. It takes ${numbers[s.i]} first, and leaves it afterwards.`,
    found: (s, taken) => `Call ${s.calls}: the sum is ${s.total}, the target. Found: ${taken.join(' + ')}. The search stops.`,
    end: (s, target) => `Call ${s.calls}: every number is decided and the sum is ${s.total}, not ${target}. This call goes back.`,
    over: (s, target) => `Call ${s.calls}: the sum is ${s.total}, past ${target}. The numbers are positive, so taking more only makes it bigger: cut, with no calls below.`,
    short: (s, rest, target) => `Call ${s.calls}: the sum is ${s.total} and the numbers still to come add up to ${rest}, so at most ${s.total + rest}, which is under ${target}: cut, with no calls below.`,
    done: (run) => (run.found
      ? `Found ${run.taken.join(' + ')} = ${run.target} in ${fmt(run.calls)} calls, of the ${fmt(run.whole)} calls of the whole tree.`
      : `No subsequence adds up to ${run.target}: ${fmt(run.calls)} calls, of the ${fmt(run.whole)} calls of the whole tree.`)
  },

  // a step-through: counting the different subsequences of a word, a letter at a time (lecture 26)
  distinct: {
    label: 'Counting the different subsequences',
    unit: 'Letter',
    words: 'The word',
    listLabel: 'The different subsequences so far (– is the empty one)',
    dash: '–',
    state: { read: 'read', now: 'reading', later: 'not yet' },
    meters: { read: 'letters read', total: 'different so far', again: 'made again, not counted' },
    start: (word) => `The word is ${word}. So far the only subsequence is the empty one, so the count is 1. A new letter goes after every subsequence so far, which doubles the count, except for the results that are already there.`,
    first: (s) => `Letter ${s.letter}, the first time: it goes after all ${fmt(s.previous)} subsequences, and none of the results were there before. ${fmt(s.previous)} + ${fmt(s.previous)} = ${fmt(s.total)}.`,
    again: (s) => `Letter ${s.letter}: it goes after all ${fmt(s.previous)} subsequences, but ${fmt(s.again)} of the results were made the last time ${s.letter} was read, when the count was ${fmt(s.last)}. So ${fmt(s.previous)} + (${fmt(s.previous)} − ${fmt(s.last)}) = 2 × ${fmt(s.previous)} − ${fmt(s.last)} = ${fmt(s.total)}.`,
    done: (run) => ` That was the last letter: ${fmt(run.total)} different subsequences, ${fmt(run.total - 1)} without the empty one.`
  },

  // a step-through: the search for n queens that attack no one, one row at a time, with the undo and the dead ends (lecture 28)
  queens: {
    label: 'Placing queens row by row',
    unit: 'Event',
    size: 'The size of the board',
    meters: { calls: 'calls so far', placed: 'queens on the board', solutions: 'solutions found' },
    start: (n) => `An empty ${n} by ${n} board. The search puts one queen in each row, from the top, and tries the columns from the left. A square is used only if no queen already placed shares its column or a diagonal.`,
    safe: (s) => `Row ${s.row + 1}, column ${s.col + 1}: no queen shares its column or a diagonal, so the square is safe.`,
    clash: (s) => `Row ${s.row + 1}, column ${s.col + 1}: the queen in row ${s.clash[0] + 1}, column ${s.clash[1] + 1} is on ${s.clash[1] === s.col ? 'the same column' : 'a diagonal'}, so this square is skipped.`,
    place: (s, n) => `A queen goes on row ${s.row + 1}, column ${s.col + 1}. ${s.row + 1 === n ? 'Every row has a queen.' : `On to row ${s.row + 2}.`}`,
    undo: (s) => `The search comes back from the next row: the queen on row ${s.row + 1}, column ${s.col + 1} is taken off, and the next column of row ${s.row + 1} is tried.`,
    dead: (s) => `No square of row ${s.row + 1} is safe, so nothing is placed here: a dead end. The search goes back and moves the queen of row ${s.row}.`,
    solution: (s) => `Every row has a queen and none attacks another: solution number ${s.solutions}. The search goes back to look for more.`,
    last: (s, run) => `The queen on row 1, column ${s.col + 1} is taken off, and row 1 has no column left to try. The search is over: ${run.solutions.length} ${run.solutions.length === 1 ? 'solution' : 'solutions'}, found in ${fmt(run.calls)} calls.`
  }
};
