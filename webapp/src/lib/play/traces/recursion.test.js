import test from 'node:test';
import assert from 'node:assert/strict';
import { callTrace, distinctSubsequences, fibCalls, grayBuild, hanoiTrace, kthTrace, powerCalls, queensTrace, SEARCH_CASES, subsequenceSearch, subsetChoices, subsetWalk, symbolRows, treeLevels, treeMax } from './recursion.js';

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

// Lecture 23. The counts below are the ones its examples print, and the functions are run for real to check the counts the piece draws.

test("power: the calls of peeling, halving and asking for the half twice are the lecture's 11, 5, 31; 101, 8, 255; 501, 10, 1,023", () => {
  const row = (n) => { const r = powerCalls(n); return [r.peel, r.halve, r.twice]; };
  assert.deepEqual(row(10), [11, 5, 31]);
  assert.deepEqual(row(100), [101, 8, 255]);
  assert.deepEqual(row(500), [501, 10, 1023]);
  assert.equal(powerCalls(1000).twice, 2047, 'the practice answer');
  assert.equal(powerCalls(10 ** 6).halve, 21, 'the 21 calls for n = 1,000,000');
});

test('power: the counts agree with the three functions run for real, for every n up to 300', () => {
  let calls = 0;
  const peel = (n) => { calls += 1; return n === 0 ? 1n : 2n * peel(n - 1); };
  const halve = (n) => { calls += 1; if (n === 0) return 1n; const half = halve(Math.floor(n / 2)); return n % 2 === 0 ? half * half : 2n * half * half; };
  const twice = (n) => {
    calls += 1;
    if (n === 0) return 1n;
    return n % 2 === 0 ? twice(Math.floor(n / 2)) * twice(Math.floor(n / 2)) : 2n * twice(Math.floor(n / 2)) * twice(Math.floor(n / 2));
  };
  for (let n = 0; n <= 300; n += 1) {
    const want = powerCalls(n);
    for (const [fn, expected] of [[peel, want.peel], [halve, want.halve], [twice, want.twice]]) {
      calls = 0;
      assert.equal(fn(n), 2n ** BigInt(n));
      assert.equal(calls, expected, `n = ${n}`);
    }
  }
});

test('power: the chain of exponents is n, n // 2, ... 1, 0 and the odd ones are marked; 10^15 is still instant and exact', () => {
  const r = powerCalls(13);
  assert.deepEqual(r.chain, [{ n: 13, odd: true }, { n: 6, odd: false }, { n: 3, odd: true }, { n: 1, odd: true }, { n: 0, odd: false }]);
  assert.equal(r.odd, 3);
  assert.equal(powerCalls(0).halve, 1);
  assert.equal(powerCalls(10 ** 15).halve, 51, '10^15 has 50 bits and the base case');
});

test("kth symbol: the rows are the lecture's five rows, and the answers come from the parents", () => {
  assert.deepEqual(symbolRows(5), ['0', '01', '0110', '01101001', '0110100110010110']);
  for (let n = 1; n <= 8; n += 1) {
    const text = symbolRows(n)[n - 1];
    for (let k = 1; k <= text.length; k += 1) assert.equal(kthTrace(n, k).answer, Number(text[k - 1]), `row ${n}, place ${k}`);
  }
});

test('kth symbol (4, 6): asks places 6, 3, 2, 1, answers 0, then flips, keeps, flips to 0 (the practice answer)', () => {
  const run = kthTrace(4, 6);
  assert.deepEqual(run.path, [{ row: 4, place: 6 }, { row: 3, place: 3 }, { row: 2, place: 2 }, { row: 1, place: 1 }]);
  assert.equal(run.calls, 4);
  assert.equal(run.answer, 0);
  assert.deepEqual(run.steps.map((s) => s.kind), ['start', 'ask', 'ask', 'ask', 'base', 'answer', 'answer', 'answer']);
  const answers = run.steps.filter((s) => s.kind === 'answer').map((s) => [s.row, s.place, s.parent, s.flipped, s.symbol]);
  assert.deepEqual(answers, [[2, 2, 0, true, 1], [3, 3, 1, false, 1], [4, 6, 1, true, 0]]);
  assert.equal(run.steps.at(-1).known.length, 4, 'every place on the way is known at the end');
});

test('kth symbol: row 30, place 1,000,000 takes 30 calls and the answer 0, as the lecture prints', () => {
  const run = kthTrace(30, 1_000_000);
  assert.equal(run.calls, 30);
  assert.equal(run.answer, 0);
});

test("Gray code: each level is the list, the list backwards, then the leading bit; the result is the lecture's 0, 1, 3, 2, 6, 7, 5, 4", () => {
  const run = grayBuild(3);
  assert.deepEqual(run.code, [0, 1, 3, 2, 6, 7, 5, 4]);
  assert.deepEqual(run.steps.map((s) => s.kind), ['start', 'copy', 'reflect', 'prefix', 'copy', 'reflect', 'prefix', 'copy', 'reflect', 'prefix']);
  const level2 = run.steps.filter((s) => s.level === 2);
  assert.deepEqual(level2[0].list, [0, 1]);
  assert.deepEqual(level2[1].list, [0, 1, 1, 0], 'reflected: the middle two numbers are the same, so nothing changes there');
  assert.deepEqual(level2[2].list, [0, 1, 3, 2]);
  assert.equal(level2[1].changed, 1);
  assert.equal(run.steps.at(-1).changed, 1, 'every step of the finished code changes one bit');
  assert.deepEqual(grayBuild(4).code.slice(8), [12, 13, 15, 14, 10, 11, 9, 8], 'the practice answer');
});

test('Gray code: the code is i ^ (i >> 1), has 2^n different numbers, and each step changes one bit, for n up to 5', () => {
  for (let n = 1; n <= 5; n += 1) {
    const { code, steps } = grayBuild(n);
    assert.deepEqual(code, Array.from({ length: 2 ** n }, (_, i) => i ^ (i >> 1)));
    assert.equal(new Set(code).size, 2 ** n);
    assert.equal(steps.at(-1).changed, 1);
  }
});

// Lecture 24: the numbers below are the ones its examples print (the seven moves of three disks, 2^n - 1 moves, the rules at n = 16), so the pieces and the lecture cannot drift apart.

test('Hanoi: three disks make the lecture\'s seven moves, 1 2 1 3 1 2 1, and move 4 is the biggest disk going A to C', () => {
  const run = hanoiTrace(3);
  assert.equal(run.moves, 7);
  const moves = run.steps.slice(1);
  assert.deepEqual(moves.map((s) => `${s.disk} ${s.from}${s.to}`), ['1 AC', '2 AB', '1 CB', '3 AC', '1 BA', '2 BC', '1 AC']);
  assert.deepEqual(moves.map((s) => s.disk), [1, 2, 1, 3, 1, 2, 1]);
  assert.deepEqual(run.steps[0].pegs, { A: [3, 2, 1], B: [], C: [] });
  assert.deepEqual(run.steps[3].pegs, { A: [3], B: [2, 1], C: [] }, 'before the biggest disk moves, the others are on the spare peg');
  assert.deepEqual(run.steps[7].pegs, { A: [], B: [], C: [3, 2, 1] });
});

test('Hanoi: 2^n - 1 moves, 2^(n+1) - 1 calls and n + 1 waiting at most (the lecture table, 1 to 10 disks), the disk of move k is 1 + the zeros at the end of k, no disk ever sits on a smaller one', () => {
  for (let n = 1; n <= 10; n += 1) {
    const run = hanoiTrace(n);
    assert.equal(run.moves, 2 ** n - 1);
    assert.equal(run.calls, 2 ** (n + 1) - 1);
    assert.equal(run.deepest, n + 1);
    for (const step of run.steps.slice(1)) {
      assert.equal(step.disk, step.zeros + 1, `move ${step.k}`);
      assert.equal(step.disk, ((step.k & -step.k).toString(2).length), 'the same rule as the lecture, bit_length of k & -k');
    }
  }
  const run = hanoiTrace(6);
  for (const step of run.steps) {
    for (const peg of Object.values(step.pegs)) assert.deepEqual(peg, peg.slice().sort((a, b) => b - a), 'a bigger disk is always below');
  }
  assert.equal(hanoiTrace(1).steps.length, 2);
});

test('Hanoi: the biggest disk moves once, in the middle, and move 12 moves disk 3, move 24 disk 4, move 32 disk 6 (the practice answers)', () => {
  const run = hanoiTrace(6);
  assert.deepEqual(run.steps.filter((s) => s.disk === 6).map((s) => s.k), [32]);
  assert.equal(run.steps[12].disk, 3);
  assert.equal(run.steps[24].disk, 4);
  assert.equal(run.steps[40].disk, 4);
});

test('trees: at n = 16 the rules cost what the lecture prints, and the levels are the lecture\'s', () => {
  const total = (shape, n = 16) => treeLevels(shape, n).total;
  assert.equal(total('halve-one'), 5);
  assert.equal(total('halve-n'), 31);
  assert.equal(total('split-one'), 31);
  assert.equal(total('split-n'), 80);
  assert.equal(total('hanoi'), 65535);
  assert.equal(total('slices'), 136);
  const costs = (shape, n = 16) => treeLevels(shape, n).levels.map((l) => l.cost);
  assert.deepEqual(costs('split-n'), [16, 16, 16, 16, 16]);
  assert.deepEqual(costs('split-one'), [1, 2, 4, 8, 16]);
  assert.deepEqual(costs('halve-n'), [16, 8, 4, 2, 1]);
  assert.deepEqual(treeLevels('split-n', 16).levels.map((l) => [l.calls, l.size]), [[1, 16], [2, 8], [4, 4], [8, 2], [16, 1]]);
  assert.equal(treeLevels('split-n', 8).total, 32, 'the diagram of the lecture: 8, 8, 8, 8');
  assert.equal(treeLevels('split-n', 27).total, treeLevels('split-n', 27).levels.reduce((s, l) => s + l.cost, 0));
});

test('trees: the closed forms hold for every power of two up to 1,024, and for Hanoi and slicing up to 20', () => {
  for (let k = 0; k <= 10; k += 1) {
    const n = 2 ** k;
    assert.equal(treeLevels('halve-one', n).total, k + 1);
    assert.equal(treeLevels('halve-n', n).total, 2 * n - 1);
    assert.equal(treeLevels('split-one', n).total, 2 * n - 1);
    assert.equal(treeLevels('split-n', n).total, n * k + n);
  }
  for (let n = 1; n <= 20; n += 1) {
    assert.equal(treeLevels('hanoi', n).total, 2 ** n - 1);
    assert.equal(treeLevels('slices', n).total, (n * (n + 1)) / 2);
  }
  assert.equal(treeMax('hanoi'), 20);
  assert.equal(treeMax('split-n'), 1048576);
});

test('trees: who pays is decided as the lecture says, the top, every level or the bottom', () => {
  assert.equal(treeLevels('halve-n', 16).kind, 'top');
  assert.equal(treeLevels('split-n', 16).kind, 'every');
  assert.equal(treeLevels('halve-one', 16).kind, 'every');
  assert.equal(treeLevels('split-one', 16).kind, 'bottom');
  assert.equal(treeLevels('hanoi', 10).kind, 'bottom');
  assert.equal(treeLevels('slices', 16).kind, 'every');
  assert.equal(treeLevels('split-n', 1).kind, 'one');
});

// Lecture 25: the numbers below are the ones its examples print (the take-or-leave order, the calls of 1 to 10 items, the Gray walk of 3, 5 and 9), so the pieces and the lecture cannot drift apart.

test('take or leave: three items give the lecture\'s order - c b bc a ac ab abc, and 15 calls, 4 waiting at most', () => {
  const run = subsetChoices(3);
  assert.deepEqual(run.subsets, ['', 'c', 'b', 'bc', 'a', 'ac', 'ab', 'abc']);
  assert.equal(run.calls, 15);
  assert.equal(run.deepest, 4);
});

test('take or leave: 2^(n+1) - 1 calls, 2^n subsets and n + 1 waiting at most for 1 to 10 items (the lecture table), each taken item is undone, and the leaves are the subsets', () => {
  for (let n = 1; n <= 10; n += 1) {
    const run = subsetChoices(n);
    assert.equal(run.calls, 2 ** (n + 1) - 1);
    assert.equal(run.deepest, n + 1);
    assert.equal(run.subsets.length, 2 ** n);
    assert.equal(new Set(run.subsets).size, 2 ** n, 'no subset twice');
    assert.equal(run.subsets.reduce((sum, s) => sum + s.length, 0), n * 2 ** (n - 1), 'the items in all the subsets: n * 2^(n-1)');
    assert.equal(run.steps.filter((s) => s.kind === 'leaf').length, 2 ** n);
    assert.equal(run.steps.filter((s) => s.kind === 'undo').length, 2 ** n - 1, 'one undo for every call that is not a leaf');
    assert.equal(run.steps.length, 1 + run.calls + 2 ** n - 1);
  }
});

test('take or leave: the path of choices has one entry per item decided, and an undo steps back to the path the caller had', () => {
  const run = subsetChoices(3);
  const call = run.steps.filter((s) => s.kind === 'call');
  for (const step of call) assert.equal(step.path.length, step.i);
  const leaf = run.steps.find((s) => s.kind === 'leaf');
  assert.deepEqual(leaf && leaf.path, ['leave', 'leave', 'leave']);
  const firstUndo = run.steps.findIndex((s) => s.kind === 'undo');
  assert.deepEqual(run.steps[firstUndo].path, ['leave', 'leave'], 'the first undo is back in the call for item c, which had decided a and b');
  assert.deepEqual(run.steps.at(-1).path, [], 'at the end nothing is taken');
});

test('walk: Gray order changes one item at each step, the item is the lowest 1 bit of k, 2^n - 1 changes in all (3, 7, 15, 31 for 2 to 5 items)', () => {
  for (let n = 1; n <= 4; n += 1) {
    const run = subsetWalk(n, 'gray');
    assert.equal(run.flips, 2 ** n - 1);
    assert.equal(run.biggest, 1);
    for (const step of run.steps.slice(1)) assert.deepEqual(step.flipped, [31 - Math.clz32(step.k & -step.k)], `step ${step.k}`);
  }
  assert.deepEqual(subsetWalk(3, 'gray').steps.map((s) => s.mask), [0, 1, 3, 2, 6, 7, 5, 4], 'the Gray code of the last lecture');
});

test('walk: counting order flips 2^(n+1) - n - 2 bits in all (11 for 3 items, 26 for 4) and n at the biggest step; the sums of both orders are the same subsets', () => {
  assert.equal(subsetWalk(3, 'count').flips, 11);
  assert.equal(subsetWalk(4, 'count').flips, 26);
  for (let n = 1; n <= 4; n += 1) {
    const run = subsetWalk(n, 'count');
    assert.equal(run.flips, 2 ** (n + 1) - n - 2);
    assert.equal(run.biggest, n);
    const gray = subsetWalk(n, 'gray');
    assert.deepEqual(run.steps.map((s) => s.sum).sort((a, b) => a - b), gray.steps.map((s) => s.sum).sort((a, b) => a - b));
  }
});

test('walk: the Gray walk over 3, 5 and 9 has the lecture\'s items 0, 1, 0, 2, 0, 1, 0 and the sums 0, 3, 8, 5, 14, 17, 12, 9; every step enters or leaves the items it says', () => {
  const run = subsetWalk(3, 'gray');
  assert.deepEqual(run.values, [3, 5, 9]);
  assert.deepEqual(run.steps.slice(1).map((s) => s.flipped[0]), [0, 1, 0, 2, 0, 1, 0]);
  assert.deepEqual(run.steps.map((s) => s.sum), [0, 3, 8, 5, 14, 17, 12, 9]);
  assert.deepEqual(run.steps.slice(1).map((s) => (s.entered.length ? 'add' : 'remove')), ['add', 'add', 'remove', 'add', 'add', 'remove', 'remove']);
  const count = subsetWalk(3, 'count');
  assert.deepEqual(count.steps[4].flipped, [0, 1, 2], 'from 011 to 100, all three items change');
  assert.deepEqual(count.steps[4].entered, [2]);
  assert.deepEqual(count.steps[4].left, [0, 1]);
});

// Lecture 26 (Subsequences): the numbers below are the ones the lecture's examples print.

test('lecture 26: searching [3, 34, 4, 12, 5, 2] for the sum 9 takes 3, 4 and 2, in 48 calls with no cut and 10 with the cuts', () => {
  const [first] = SEARCH_CASES;
  const none = subsequenceSearch(first.numbers, first.target, 0);
  const over = subsequenceSearch(first.numbers, first.target, 1);
  const both = subsequenceSearch(first.numbers, first.target, 2);
  assert.deepEqual([none.calls, over.calls, both.calls], [48, 10, 10]);
  for (const run of [none, over, both]) {
    assert.equal(run.found, true);
    assert.deepEqual(run.taken, [3, 4, 2]);
    assert.equal(run.whole, 127, 'the whole tree of 6 numbers: 2 ** 7 - 1 calls');
  }
  assert.equal(both.steps.filter((s) => s.verdict === 'over').length, 3);
  assert.equal(both.steps.at(-1).kind, 'done');
});

test('lecture 26: the two cuts on the lists that cannot make their target: 127, 93, 83 and 127, 127, 13 calls', () => {
  const counts = SEARCH_CASES.slice(1).map(({ numbers, target }) => [0, 1, 2].map((mode) => subsequenceSearch(numbers, target, /** @type {0 | 1 | 2} */ (mode)).calls));
  assert.deepEqual(counts, [[127, 93, 83], [127, 127, 13]]);
  for (const { numbers, target } of SEARCH_CASES.slice(1)) {
    const run = subsequenceSearch(numbers, target, 2);
    assert.equal(run.found, false);
    assert.deepEqual(run.taken, []);
    assert.equal(subsequenceSearch(numbers, target, 0).calls, run.whole, 'with no cut and no answer, every call of the tree is made');
  }
});

test('lecture 26: every call step has a verdict, the calls count up one at a time, and a cut or an end call goes no deeper', () => {
  const run = subsequenceSearch([7, 5, 11, 3, 9, 6], 30, 2);
  const calls = run.steps.filter((s) => s.kind === 'call');
  assert.deepEqual(calls.map((s) => s.calls), calls.map((_, k) => k + 1));
  assert.equal(run.calls, 16);
  assert.deepEqual(run.taken, [7, 5, 3, 9, 6]);
  calls.forEach((step, k) => {
    if (step.verdict === 'over' || step.verdict === 'short' || step.verdict === 'end') {
      const next = calls[k + 1];
      assert.ok(!next || next.path.length <= step.path.length, 'after a cut the search goes back up');
    }
  });
  assert.equal(calls.find((s) => s.verdict === 'found')?.total, 30);
});

test('lecture 26: abcab has 1, 2, 4, 8, 15 and 28 different subsequences after each letter; aab has 6 and aaa has 4', () => {
  const run = distinctSubsequences('abcab');
  assert.deepEqual(run.steps.map((s) => s.total), [1, 2, 4, 8, 15, 28]);
  assert.equal(run.total, 28);
  assert.equal(distinctSubsequences('aab').total, 6);
  assert.equal(distinctSubsequences('aaa').total, 4);
  assert.equal(distinctSubsequences('abc').total, 8);
  assert.equal(distinctSubsequences('aaaaa').total, 6);
});

test('lecture 26: the results made again are as many as the count before the letter was last seen, and total = 2 x before - that', () => {
  for (const word of ['abcab', 'aab', 'abacaba', 'aaaa', 'abcdef']) {
    const run = distinctSubsequences(word);
    run.steps.slice(1).forEach((step) => {
      assert.equal(step.again, step.last, `${word}, letter ${step.index}`);
      assert.equal(step.total, 2 * step.previous - step.last);
      assert.equal(step.list.length, step.total);
      assert.equal(new Set(step.list).size, step.total, 'the list has no repeats');
    });
  }
  const second = distinctSubsequences('abcab').steps[4];
  assert.deepEqual([second.letter, second.previous, second.last, second.again], ['a', 8, 1, 1]);
  assert.equal(second.added.length, 7, 'a: 8 subsequences extended, 1 was there already (just a)');
});

// Lecture 28 (Problem Solving 2): the numbers below are the ones the lecture's queens example prints.

test('lecture 28: the queens search finds 2, 10 and 4 solutions on boards of 4, 5 and 6, in 17, 54 and 153 calls', () => {
  const rows = [4, 5, 6].map((n) => {
    const run = queensTrace(n);
    return [run.solutions.length, run.calls];
  });
  assert.deepEqual(rows, [[2, 17], [10, 54], [4, 153]]);
  assert.deepEqual(queensTrace(4).solutions, [[1, 3, 0, 2], [2, 0, 3, 1]]);
});

test('lecture 28: every queen placed is a safe try just before it, every undo takes off the queen last placed, and the board ends empty', () => {
  for (const n of [4, 5, 6]) {
    const run = queensTrace(n);
    const placed = run.steps.filter((s) => s.kind === 'place').length;
    const undone = run.steps.filter((s) => s.kind === 'undo').length;
    assert.equal(placed, run.calls - 1, 'every call but the first follows a placed queen');
    assert.equal(undone, placed);
    run.steps.forEach((step, k) => {
      if (step.kind === 'place') {
        const before = run.steps[k - 1];
        assert.equal(before.kind, 'try');
        assert.equal(before.clash, null);
        assert.deepEqual([before.row, before.col], [step.row, step.col]);
        assert.equal(step.queens.length, step.row + 1);
      }
      if (step.kind === 'solution') assert.equal(step.queens.length, n);
      if (step.kind === 'try' && step.clash) {
        const [r2, c2] = step.clash;
        assert.ok(c2 === step.col || Math.abs(c2 - step.col) === step.row - r2, 'the queen named really attacks the square');
      }
    });
    assert.deepEqual(run.steps.at(-1).queens, []);
    assert.equal(run.steps.filter((s) => s.kind === 'solution').length, run.solutions.length);
  }
});

test('lecture 28: a row with no safe square is a dead end: all four columns were tried and every one is attacked', () => {
  const run = queensTrace(4);
  const dead = run.steps.filter((s) => s.kind === 'dead');
  assert.ok(dead.length > 0);
  for (const step of dead) {
    const tries = run.steps.filter((s) => s.kind === 'try' && s.row === step.row && s.queens.join() === step.queens.join());
    assert.equal(tries.length, 4, 'all four columns were tried');
    assert.ok(tries.every((t) => t.clash), 'and every one is attacked');
  }
});
