// The runs behind the interactive pieces of Recursion 1 and 2 (lectures 22 and 23). Each is the real recursion, run once, with every call and every return written down, so a piece only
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
