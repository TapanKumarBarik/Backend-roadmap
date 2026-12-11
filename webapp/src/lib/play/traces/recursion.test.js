import test from 'node:test';
import assert from 'node:assert/strict';
import { callTrace, fibCalls } from './recursion.js';

// The numbers below are the ones lecture 22 prints (factorial(4)'s calls, the digit sum of 1729, and the Fibonacci call counts), so the pieces and the lecture cannot drift apart.

test('factorial(4): five calls waiting at the deepest point, the same ten lines the lecture traces, the answer 24', () => {
  const run = callTrace('factorial', 4);
  assert.equal(run.answer, 24);
  assert.equal(run.calls, 5);
  assert.equal(run.deepest, 5);
  const lines = run.steps.filter((s) => s.kind === 'call' || s.kind === 'return').map((s) => (s.kind === 'call' ? `${s.label} called` : `${s.label} returns ${s.value}`));
  assert.deepEqual(lines, ['factorial(4) called', 'factorial(3) called', 'factorial(2) called', 'factorial(1) called', 'factorial(0) called', 'factorial(0) returns 1', 'factorial(1) returns 1', 'factorial(2) returns 2', 'factorial(3) returns 6', 'factorial(4) returns 24']);
  assert.equal(run.steps.filter((s) => s.kind === 'base').length, 1, 'one base case, factorial(0)');
  assert.deepEqual(run.steps.at(-1), { kind: 'done', value: 24, stack: [], calls: 5, deepest: 5 });
});

test('the stack grows by one at each call and shrinks by one at each return, and is empty at the start and the end', () => {
  for (const [kind, n] of [['factorial', 6], ['digits', 98765], ['fibonacci', 5]]) {
    const run = callTrace(kind, n);
    let depth = 0;
    let deepest = 0;
    for (const step of run.steps) {
      if (step.kind === 'call') depth += 1;
      assert.equal(step.stack.length, step.kind === 'start' || step.kind === 'done' ? 0 : depth, `${kind}(${n}) ${step.kind}`);
      deepest = Math.max(deepest, depth);
      if (step.kind === 'return') depth -= 1;
    }
    assert.equal(depth, 0);
    assert.equal(deepest, run.deepest);
  }
});

test('a return step still shows the returning call as the last one on the stack, and a base step is the last call too', () => {
  const run = callTrace('factorial', 2);
  const ret = run.steps.find((s) => s.kind === 'return' && s.label === 'factorial(1)');
  assert.deepEqual(ret.stack, ['factorial(2)', 'factorial(1)']);
  assert.equal(ret.expr, '1 × 1');
  const base = run.steps.find((s) => s.kind === 'base');
  assert.deepEqual(base.stack, ['factorial(2)', 'factorial(1)', 'factorial(0)']);
  assert.equal(base.value, 1);
});

test('digit_sum(1729): four calls, 9 + 7 + 2 + 1 = 19, and one digit is the base case', () => {
  const run = callTrace('digits', 1729);
  assert.equal(run.answer, 19);
  assert.equal(run.calls, 4);
  assert.equal(run.deepest, 4);
  assert.deepEqual(run.steps.filter((s) => s.kind === 'call').map((s) => s.label), ['digit_sum(1729)', 'digit_sum(172)', 'digit_sum(17)', 'digit_sum(1)']);
  const first = run.steps.find((s) => s.kind === 'return' && s.label === 'digit_sum(1729)');
  assert.equal(first.expr, '9 + 10');
  assert.equal(callTrace('digits', 0).answer, 0);
  assert.equal(callTrace('digits', 9).calls, 1);
});

test('fib(4): nine calls and a stack that never holds more than four, fib(5) takes fifteen calls', () => {
  const run = callTrace('fibonacci', 4);
  assert.equal(run.answer, 3);
  assert.equal(run.calls, 9);
  assert.equal(run.deepest, 4, 'the chain fib(4), fib(3), fib(2), fib(1)');
  assert.equal(callTrace('fibonacci', 5).calls, 15);
  assert.equal(callTrace('fibonacci', 0).calls, 1);
  assert.equal(callTrace('fibonacci', 1).answer, 1);
});

test('the call counts the lecture prints: 15, 177, 1,973, 21,891 and 242,785 for plain recursion, 9 to 49 with a note of the answers', () => {
  const table = [[5, 5, 15, 9], [10, 55, 177, 19], [15, 610, 1973, 29], [20, 6765, 21891, 39], [25, 75025, 242785, 49]];
  for (const [n, value, plain, memo] of table) {
    const run = fibCalls(n);
    assert.deepEqual([run.value, run.plain, run.memo], [value, plain, memo], `fib(${n})`);
  }
  assert.equal(fibCalls(30).plain, 2_692_537, 'fib(30) takes 2,692,537 calls');
  assert.equal(fibCalls(30).value, 832_040);
});

test('the counts agree with really running the recursion, for every n up to 22', () => {
  for (let n = 0; n <= 22; n += 1) {
    let plain = 0;
    const fib = (k) => { plain += 1; return k < 2 ? k : fib(k - 1) + fib(k - 2); };
    const value = fib(n);
    let memo = 0;
    const known = new Map();
    const fibMemo = (k) => { memo += 1; if (k < 2) return k; if (!known.has(k)) known.set(k, fibMemo(k - 1) + fibMemo(k - 2)); return known.get(k); };
    fibMemo(n);
    const run = fibCalls(n);
    assert.deepEqual([run.value, run.plain, run.memo], [value, plain, memo], `n = ${n}`);
  }
});

test('how often each value is asked for: fib(5) asks for fib(3) twice, fib(2) three times, fib(1) five times and fib(0) three times', () => {
  const run = fibCalls(5);
  assert.deepEqual(run.asked, [3, 5, 3, 2, 1, 1], 'asked[k] is how many times fib(k) is called');
  assert.equal(run.asked.reduce((a, b) => a + b, 0), 15);
  assert.deepEqual(fibCalls(0).asked, [1]);
  assert.deepEqual(fibCalls(1).asked, [0, 1]);
});
