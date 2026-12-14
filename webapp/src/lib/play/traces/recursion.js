// The runs behind the interactive pieces of Recursion 1, 2 and 3 and of Subsets (lectures 22 to 25). Each is the real recursion, run once, with every call and every return written down, so a piece only
// draws what it is told. The lecture prints the same numbers and recursion.test.js holds them together.

/**
 * The calls and returns of a recursive function, one step for each: a call puts a frame on the stack, a base case answers at once, a return takes the frame off. `stack` holds the
 * calls that are waiting, the newest last; in a 'return' step the returning call is still the last one (the next step has it gone).
 *
 * @param {string} kind 'factorial', 'digits' or 'fibonacci'
 * @param {number} n
 */
export function callTrace(kind, n) {
  /** @type {Array<{ kind: 'start' | 'call' | 'base' | 'return' | 'done', label?: string, value?: number, expr?: string, stack: string[], calls: number, deepest: number }>} */
  const steps = [{ kind: 'start', stack: [], calls: 0, deepest: 0 }];
  /** @type {string[]} */
  const stack = [];
  let calls = 0;
  let deepest = 0;
  /** @type {Record<string, string>} */
  const names = { factorial: 'factorial', digits: 'digit_sum', fibonacci: 'fib' };
  const name = names[kind];
  const record = (/** @type {'call' | 'base' | 'return'} */ type, /** @type {string} */ label, /** @type {number | undefined} */ value, /** @type {string | undefined} */ expr) => {
    steps.push({ kind: type, label, value, expr, stack: stack.slice(), calls, deepest });
  };

  /** @param {number} k @returns {number} */
  function run(k) {
    const label = `${name}(${k})`;
    stack.push(label);
    calls += 1;
    deepest = Math.max(deepest, stack.length);
    record('call', label, undefined, undefined);
    let value;
    let expr;
    if (kind === 'factorial') {
      if (k === 0) { value = 1; record('base', label, value, undefined); expr = 'the base case'; } else { const rest = run(k - 1); value = k * rest; expr = `${k} × ${rest}`; }
    } else if (kind === 'digits') {
      if (k < 10) { value = k; record('base', label, value, undefined); expr = 'one digit'; } else { const rest = run(Math.floor(k / 10)); value = (k % 10) + rest; expr = `${k % 10} + ${rest}`; }
    } else if (k < 2) {
      value = k; record('base', label, value, undefined); expr = 'a base case';
    } else {
      const a = run(k - 1);
      const b = run(k - 2);
      value = a + b;
      expr = `${a} + ${b}`;
    }
    record('return', label, value, expr);
    stack.pop();
    return value;
  }

  const answer = run(n);
  steps.push({ kind: 'done', value: answer, stack: [], calls, deepest });
  return { steps, answer, calls, deepest };
}

/**
 * Plain recursive Fibonacci against the same function with a note of the answers it has already found: how many calls each makes, and how often each fib(k) is asked for.
 * The counts come from the structure of the recursion (fib(k) is called once for each call of fib(k + 1) and of fib(k + 2)), not from running it, so n = 30 is instant.
 *
 * @param {number} n
 */
export function fibCalls(n) {
  const asked = new Array(n + 1).fill(0);
  asked[n] = 1;
  for (let k = n; k >= 2; k -= 1) {
    asked[k - 1] += asked[k];
    asked[k - 2] += asked[k];
  }
  const plain = asked.reduce((sum, c) => sum + c, 0);
  let a = 0;
  let b = 1;
  for (let i = 0; i < n; i += 1) [a, b] = [b, a + b];
  // with a note of the answers: fib(n) asks for fib(n - 1) (which does all the work) and fib(n - 2) (which is found at once), down to the base cases
  const memo = n < 2 ? 1 : 2 * n - 1;
  return { value: a, asked, plain, memo };
}

/**
 * How many calls x^n takes by taking one factor off (peel), by halving the exponent once (halve) and by halving it but asking for the half twice (twice), and the
 * exponents the halving visits (lecture 23). The counts follow from the shape of the recursion, so n up to 10^15 is instant; recursion.test.js runs the real functions for
 * small n and checks that they agree with these, and with the numbers the lecture prints (n = 10, 100 and 500).
 *
 * @param {number} n  a whole number from 0 to 9,007,199,254,740,991
 */
export function powerCalls(n) {
  /** @type {Array<{ n: number, odd: boolean }>} */
  const chain = [];
  for (let k = n; k > 0; k = Math.floor(k / 2)) chain.push({ n: k, odd: k % 2 === 1 });
  chain.push({ n: 0, odd: false });
  const bits = chain.length - 1;
  return {
    n,
    peel: n + 1,
    halve: chain.length,
    // two calls on the half at every level: 1 + 2 + 4 + ... = 2^(bits + 1) - 1
    twice: 2 ** (bits + 1) - 1,
    bits,
    chain,
    odd: chain.filter((c) => c.odd).length
  };
}

/**
 * The rows of the grammar 0 -> 01, 1 -> 10, row 1 first (lecture 23). Row r is a text of 2^(r-1) symbols.
 *
 * @param {number} n  the number of rows
 */
export function symbolRows(n) {
  const rows = ['0'];
  for (let r = 1; r < n; r += 1) rows.push([...rows[r - 1]].map((c) => (c === '0' ? '01' : '10')).join(''));
  return rows;
}

/**
 * The calls of kth_symbol(n, k) one step at a time: each call asks the place above it in the row above ((k + 1) // 2), the call in row 1 answers 0, and the answers come back down
 * one row at a time, kept for an odd place and flipped for an even one. `path[i]` is the place asked in row n - i; `known` holds the symbols already worked out, as { row, place, symbol }.
 *
 * @param {number} n  the row, 1 or more
 * @param {number} k  the place in it, from 1 to 2^(n-1)
 */
export function kthTrace(n, k) {
  /** @type {Array<{ row: number, place: number }>} */
  const path = [];
  for (let row = n, place = k; row >= 1; row -= 1, place = Math.floor((place + 1) / 2)) path.push({ row, place });
  /** @type {Array<{ kind: 'start' | 'ask' | 'base' | 'answer', row?: number, place?: number, symbol?: number, parent?: number, flipped?: boolean, asked: typeof path, known: Array<{ row: number, place: number, symbol: number }> }>} */
  const steps = [{ kind: 'start', asked: [], known: [] }];
  for (let i = 0; i < path.length - 1; i += 1) steps.push({ kind: 'ask', ...path[i], asked: path.slice(0, i + 1), known: [] });
  const symbols = new Array(path.length);
  symbols[path.length - 1] = 0;
  const top = path[path.length - 1];
  steps.push({ kind: 'base', ...top, symbol: 0, asked: path, known: [{ ...top, symbol: 0 }] });
  for (let i = path.length - 2; i >= 0; i -= 1) {
    const parent = symbols[i + 1];
    const flipped = path[i].place % 2 === 0;
    symbols[i] = flipped ? 1 - parent : parent;
    steps.push({
      kind: 'answer', ...path[i], symbol: symbols[i], parent, flipped, asked: path,
      known: path.slice(i).map((cell, j) => ({ ...cell, symbol: symbols[i + j] }))
    });
  }
  return { n, k, path, steps, answer: symbols[0], calls: path.length };
}

/**
 * The Gray code of n bits built level by level (lecture 23): for each level, the list of the level before, then that list written backwards, then the leading bit written on both
 * halves (0 on the first, 1 on the reflected one). `list` is the numbers; `changed` is the most bits that differ between two neighbours (0 where the middle two numbers are the same).
 *
 * @param {number} n  from 1 to 5
 */
export function grayBuild(n) {
  /** @type {Array<{ kind: 'start' | 'copy' | 'reflect' | 'prefix', level: number, list: number[], width: number, split: number, changed: number }>} */
  const steps = [];
  const most = (/** @type {number[]} */ list) => list.reduce((max, x, i) => (i === 0 ? max : Math.max(max, popcount(x ^ list[i - 1]))), 0);
  let list = [0];
  steps.push({ kind: 'start', level: 0, list, width: 0, split: 1, changed: 0 });
  for (let level = 1; level <= n; level += 1) {
    const top = 2 ** (level - 1);
    steps.push({ kind: 'copy', level, list, width: level - 1, split: list.length, changed: most(list) });
    const doubled = list.concat([...list].reverse());
    steps.push({ kind: 'reflect', level, list: doubled, width: level - 1, split: list.length, changed: most(doubled) });
    list = list.concat([...list].reverse().map((x) => top + x));
    steps.push({ kind: 'prefix', level, list, width: level, split: list.length / 2, changed: most(list) });
  }
  return { n, steps, code: list };
}

/** @param {number} x */
function popcount(x) {
  let count = 0;
  for (let v = x; v > 0; v = Math.floor(v / 2)) count += v % 2;
  return count;
}

/**
 * The Tower of Hanoi (lecture 24): the real recursion, run once, with the pegs written down after every move. `steps[0]` is the start and `steps[k]` is the position after move k,
 * so there are 2^n steps. `zeros` is the number of 0 bits at the end of k in binary: the disk that moves is `zeros + 1`.
 *
 * @param {number} n  the number of disks
 */
export function hanoiTrace(n) {
  /** @type {{ A: number[], B: number[], C: number[] }} */
  const pegs = { A: Array.from({ length: n }, (_, i) => n - i), B: [], C: [] };
  const snapshot = () => ({ A: pegs.A.slice(), B: pegs.B.slice(), C: pegs.C.slice() });
  /** @type {Array<{ kind: 'start' | 'move', k: number, disk?: number, from?: 'A' | 'B' | 'C', to?: 'A' | 'B' | 'C', zeros?: number, pegs: { A: number[], B: number[], C: number[] } }>} */
  const steps = [{ kind: 'start', k: 0, pegs: snapshot() }];
  let calls = 0;
  let waiting = 0;
  let deepest = 0;
  /** @param {number} m @param {'A' | 'B' | 'C'} from @param {'A' | 'B' | 'C'} to @param {'A' | 'B' | 'C'} via */
  function go(m, from, to, via) {
    calls += 1;
    waiting += 1;
    deepest = Math.max(deepest, waiting);
    if (m > 0) {
      go(m - 1, from, via, to);
      const disk = /** @type {number} */ (pegs[from].pop());
      pegs[to].push(disk);
      const k = steps.length;
      steps.push({ kind: 'move', k, disk, from, to, zeros: 31 - Math.clz32(k & -k), pegs: snapshot() });
      go(m - 1, via, to, from);
    }
    waiting -= 1;
  }
  go(n, 'A', 'C', 'B');
  return { n, moves: steps.length - 1, calls, deepest, steps };
}

/** @typedef {'halve-one' | 'halve-n' | 'split-one' | 'split-n' | 'hanoi' | 'slices'} TreeShape */

/** The recurrences the tree piece offers: how many calls each call makes, how the size changes, and the work a call does outside its own calls (lecture 24). */
/** @type {Record<TreeShape, { branches: number, next: (size: number) => number, work: (size: number) => number, max: number }>} */
const RULES = {
  'halve-one': { branches: 1, next: (/** @type {number} */ size) => Math.floor(size / 2), work: () => 1, max: 1048576 },
  'halve-n': { branches: 1, next: (/** @type {number} */ size) => Math.floor(size / 2), work: (/** @type {number} */ size) => size, max: 1048576 },
  'split-one': { branches: 2, next: (/** @type {number} */ size) => Math.floor(size / 2), work: () => 1, max: 1048576 },
  'split-n': { branches: 2, next: (/** @type {number} */ size) => Math.floor(size / 2), work: (/** @type {number} */ size) => size, max: 1048576 },
  hanoi: { branches: 2, next: (/** @type {number} */ size) => size - 1, work: () => 1, max: 20 },
  slices: { branches: 1, next: (/** @type {number} */ size) => size - 1, work: (/** @type {number} */ size) => size, max: 20 }
};

/** The largest size the tree piece draws for a rule: a rule that takes 1 off the size has a level for every step, so it stops at 20 levels. */
export const treeMax = (/** @type {TreeShape} */ shape) => RULES[shape].max;

/**
 * The tree of calls of a recurrence, one level at a time (lecture 24): the calls on the level, the size of each, the work each does outside its own calls, and the cost of the level.
 * 'halve-one' is T(n / 2) + 1, 'halve-n' T(n / 2) + n, 'split-one' 2T(n / 2) + 1, 'split-n' 2T(n / 2) + n, 'hanoi' 2T(n - 1) + 1 and 'slices' T(n - 1) + n, each stopping at size 1.
 * `kind` says who pays: the 'top' level costs more than all the others together, the 'bottom' one does, or 'every' level pays; 'one' is a tree of a single level.
 *
 * @param {TreeShape} shape
 * @param {number} n  at least 1
 */
export function treeLevels(shape, n) {
  const rule = RULES[shape];
  /** @type {Array<{ calls: number, size: number, work: number, cost: number }>} */
  const levels = [];
  let calls = 1;
  let size = n;
  while (size >= 1) {
    const work = rule.work(size);
    levels.push({ calls, size, work, cost: calls * work });
    calls *= rule.branches;
    size = rule.next(size);
  }
  const total = levels.reduce((sum, level) => sum + level.cost, 0);
  const first = levels[0].cost;
  const last = levels[levels.length - 1].cost;
  const kind = levels.length === 1 ? 'one' : first >= total - first ? 'top' : last >= total - last ? 'bottom' : 'every';
  return { shape, n, levels, total, kind };
}

/**
 * The take-or-leave recursion over n items (lecture 25), one step for each call and one for each undo. A call decides about item `i`: it first leaves the item out, then takes it
 * (`path` holds the choice made for each item before `i`), and at i === n it has found a subset. `undo` steps are the moment a taken item is removed again after the second call.
 * `found` holds the subsets found so far as texts of letters ('' is the empty subset).
 *
 * @param {number} n  the number of items, up to 26
 */
export function subsetChoices(n) {
  /** @type {Array<'leave' | 'take'>} */
  const path = [];
  /** @type {string[]} */
  const found = [];
  /** @type {Array<{ kind: 'start' | 'call' | 'leaf' | 'undo', i: number, path: Array<'leave' | 'take'>, found: string[], calls: number, waiting: number, subset?: string }>} */
  const steps = [{ kind: 'start', i: 0, path: [], found: [], calls: 0, waiting: 0 }];
  let calls = 0;
  let waiting = 0;
  let deepest = 0;
  const letter = (/** @type {number} */ j) => String.fromCharCode(97 + j);
  /** @param {number} i */
  function decide(i) {
    calls += 1;
    waiting += 1;
    deepest = Math.max(deepest, waiting);
    if (i === n) {
      const subset = path.map((choice, j) => (choice === 'take' ? letter(j) : '')).join('');
      found.push(subset);
      steps.push({ kind: 'leaf', i, path: path.slice(), found: found.slice(), calls, waiting, subset });
    } else {
      steps.push({ kind: 'call', i, path: path.slice(), found: found.slice(), calls, waiting });
      path.push('leave');
      decide(i + 1);
      path.pop();
      path.push('take');
      decide(i + 1);
      path.pop();
      steps.push({ kind: 'undo', i, path: path.slice(), found: found.slice(), calls, waiting });
    }
    waiting -= 1;
  }
  decide(0);
  return { n, steps, calls, deepest, subsets: found };
}

/** The items the walk piece adds up, by item number: the first n of these (lecture 25). */
export const WALK_VALUES = [3, 5, 9, 2];

/**
 * A walk through all the masks of n items (lecture 25), in counting order (k) or Gray order (k ^ (k >> 1)). `steps[0]` is the empty subset and `steps[k]` is the k-th mask;
 * `flipped` holds the items that change from the step before (as item numbers), `flips` the changes so far, and `sum` the sum of the items in the subset.
 *
 * @param {number} n  the number of items, up to 4
 * @param {'count' | 'gray'} order
 */
export function subsetWalk(n, order) {
  const values = WALK_VALUES.slice(0, n);
  const maskAt = (/** @type {number} */ k) => (order === 'gray' ? k ^ (k >> 1) : k);
  /** @type {Array<{ k: number, mask: number, flipped: number[], entered: number[], left: number[], flips: number, sum: number }>} */
  const steps = [{ k: 0, mask: 0, flipped: [], entered: [], left: [], flips: 0, sum: 0 }];
  let flips = 0;
  for (let k = 1; k < 2 ** n; k += 1) {
    const mask = maskAt(k);
    const changed = mask ^ maskAt(k - 1);
    const flipped = values.map((_, b) => b).filter((b) => (changed >> b) & 1);
    flips += flipped.length;
    const sum = values.reduce((total, v, b) => total + (((mask >> b) & 1) ? v : 0), 0);
    steps.push({ k, mask, flipped, entered: flipped.filter((b) => (mask >> b) & 1), left: flipped.filter((b) => !((mask >> b) & 1)), flips, sum });
  }
  return { n, order, values, steps, flips, biggest: Math.max(...steps.map((step) => step.flipped.length)) };
}

/** The lists the search piece offers, each with its target (lecture 26): the three the lecture's table counts calls for. */
export const SEARCH_CASES = [
  { numbers: [3, 34, 4, 12, 5, 2], target: 9 },
  { numbers: [4, 18, 6, 20, 8, 22], target: 31 },
  { numbers: [7, 5, 11, 3, 9, 6], target: 40 }
];

/**
 * The search of lecture 26 for a subsequence of positive numbers with a given sum, one call at a time. A call is told how many numbers have been decided (`i`) and the sum so far, and gets a
 * verdict: 'found' (the sum is the target: the search stops), 'end' (no numbers left), 'over' (cut: the sum is past the target), 'short' (cut: even with every number still to come the sum
 * cannot reach the target) or 'go' (it takes its number first, then leaves it). `mode` 0 makes no cut, 1 makes the 'over' cut, 2 makes both.
 *
 * @param {number[]} numbers  positive
 * @param {number} target
 * @param {0 | 1 | 2} mode
 */
export function subsequenceSearch(numbers, target, mode) {
  const n = numbers.length;
  const rest = new Array(n + 1).fill(0);
  for (let i = n - 1; i >= 0; i -= 1) rest[i] = rest[i + 1] + numbers[i];
  /** @type {Array<'take' | 'leave'>} */
  const path = [];
  /** @type {Array<{ kind: 'start' | 'call' | 'done', i: number, total: number, path: Array<'take' | 'leave'>, calls: number, verdict?: 'go' | 'found' | 'end' | 'over' | 'short' }>} */
  const steps = [{ kind: 'start', i: 0, total: 0, path: [], calls: 0 }];
  let calls = 0;
  /**
   * @param {number} i
   * @param {number} total
   * @returns {boolean}
   */
  function decide(i, total) {
    calls += 1;
    /** @type {'go' | 'found' | 'end' | 'over' | 'short'} */
    let verdict = 'go';
    if (total === target) verdict = 'found';
    else if (i === n) verdict = 'end';
    else if (mode >= 1 && total > target) verdict = 'over';
    else if (mode >= 2 && total + rest[i] < target) verdict = 'short';
    steps.push({ kind: 'call', i, total, path: path.slice(), calls, verdict });
    if (verdict === 'found') return true;
    if (verdict !== 'go') return false;
    path.push('take');
    if (decide(i + 1, total + numbers[i])) return true;
    path[path.length - 1] = 'leave';
    if (decide(i + 1, total)) return true;
    path.pop();
    return false;
  }
  const found = decide(0, 0);
  const taken = found ? numbers.filter((_, j) => path[j] === 'take') : [];
  steps.push({ kind: 'done', i: n, total: found ? target : 0, path: path.slice(), calls });
  return { numbers, target, mode, steps, calls, found, taken, whole: 2 ** (n + 1) - 1 };
}

/**
 * The different subsequences of a word, the empty one included, a letter at a time (lecture 26). A new letter c goes after every subsequence so far; the results that were already there
 * (`again`) were made at the last visit of c, so they are as many as the count just before that visit (`last`), and the count becomes 2 × before − last.
 *
 * @param {string} word
 */
export function distinctSubsequences(word) {
  const letters = [...word];
  /** @type {string[]} */
  let all = [''];
  /** @type {Map<string, number>} */
  const before = new Map();
  /** @type {Array<{ index: number, letter: string, previous: number, last: number, again: number, total: number, added: string[], list: string[] }>} */
  const steps = [{ index: 0, letter: '', previous: 1, last: 0, again: 0, total: 1, added: [], list: [''] }];
  letters.forEach((letter, k) => {
    const previous = all.length;
    const have = new Set(all);
    const extended = all.map((s) => s + letter);
    const added = extended.filter((s) => !have.has(s));
    const last = before.get(letter) ?? 0;
    before.set(letter, previous);
    all = [...all, ...added];
    steps.push({ index: k + 1, letter, previous, last, again: extended.length - added.length, total: all.length, added, list: all.slice() });
  });
  return { word, steps, total: all.length };
}

/**
 * The search for n queens that attack no one (lecture 28), one event at a time. One queen goes in each row, from the top, and the columns are tried from the left. A 'try' is a column
 * being looked at (`clash` is the queen already placed, as [row, column], that shares its column or a diagonal, or null when the square is safe), a 'place' puts a queen on a safe
 * square, an 'undo' takes it off again when the search comes back, a 'dead' says that no square of the row was safe, and a 'solution' says that every row is filled. `queens`
 * holds the column of the queen in each row placed so far.
 *
 * @param {number} n  the size of the board, 4 to 6
 */
export function queensTrace(n) {
  /** @type {number[]} */
  const cols = [];
  /** @type {number[][]} */
  const found = [];
  /** @type {Array<{ kind: 'start' | 'try' | 'place' | 'undo' | 'dead' | 'solution', row: number, col: number, queens: number[], clash: [number, number] | null, calls: number, solutions: number }>} */
  const steps = [{ kind: 'start', row: 0, col: 0, queens: [], clash: null, calls: 0, solutions: 0 }];
  let calls = 0;
  /** @param {'try' | 'place' | 'undo' | 'dead' | 'solution'} kind @param {number} row @param {number} col @param {[number, number] | null} clash */
  const snapshot = (kind, row, col, clash = null) => steps.push({ kind, row, col, queens: cols.slice(), clash, calls, solutions: found.length });
  /** @param {number} row */
  function place(row) {
    calls += 1;
    if (row === n) {
      found.push(cols.slice());
      snapshot('solution', row, 0);
      return;
    }
    let placed = false;
    for (let col = 0; col < n; col += 1) {
      /** @type {[number, number] | null} */
      let clash = null;
      for (let r2 = 0; r2 < cols.length && !clash; r2 += 1) {
        if (cols[r2] === col || Math.abs(cols[r2] - col) === row - r2) clash = [r2, cols[r2]];
      }
      snapshot('try', row, col, clash);
      if (!clash) {
        placed = true;
        cols.push(col);
        snapshot('place', row, col);
        place(row + 1);
        cols.pop();
        snapshot('undo', row, col);
      }
    }
    if (!placed) snapshot('dead', row, 0);
  }
  place(0);
  return { n, steps, calls, solutions: found };
}
