// The runs behind the interactive pieces of Recursion 1 (lecture 22). Each is the real recursion, run once, with every call and every return written down, so a piece only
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
