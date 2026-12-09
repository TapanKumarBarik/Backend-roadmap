import test from 'node:test';
import assert from 'node:assert/strict';
import { termShares, halvingRun, loopCounts, LOOP_KEYS, callTrace, pairBrute, pairSet, appendRun } from './complexity.js';

test('the share of 3n² in 3n² + 5n + 7 is what the lecture prints for n = 10, 100, 1,000 and 1,000,000', () => {
  const printed = [[10, 357, '84.03'], [100, 30507, '98.34'], [1000, 3005007, '99.83'], [1000000, 3000005000007, '100.00']];
  for (const [n, total, share] of printed) {
    const run = termShares(n);
    assert.equal(run.total, total, `total for n = ${n}`);
    assert.equal(run.shares[0].toFixed(2), share, `share of 3n² for n = ${n}`);
    assert.ok(Math.abs(run.shares.reduce((a, b) => a + b, 0) - 100) < 1e-9, 'the three shares add up to the whole');
  }
});

test('halving counts are floor(log2 n), as the lecture prints them for 16, 1,000, 10^6, 10^9 and 10^12', () => {
  const printed = [[16, 4, '4.0'], [1000, 9, '10.0'], [1e6, 19, '19.9'], [1e9, 29, '29.9'], [1e12, 39, '39.9']];
  for (const [n, halvings, log] of printed) {
    const run = halvingRun(n);
    assert.equal(run.halvings, halvings, `halvings of ${n}`);
    assert.equal(run.log2.toFixed(1), log);
    assert.equal(run.halvings, Math.floor(run.log2), 'the count is the whole number just under log2 n');
    assert.equal(run.values[0], n);
    assert.equal(run.values.at(-1), 1);
  }
  assert.deepEqual(halvingRun(16).values, [16, 8, 4, 2, 1]);
  assert.deepEqual(halvingRun(1).values, [1], '1 is already there: no halving');
  assert.deepEqual(halvingRun(1000).values, [1000, 500, 250, 125, 62, 31, 15, 7, 3, 1], 'rounds down: 125 halves to 62');
});

test('six loop shapes for n = 1,000 count what the lecture prints, and every loop agrees with its formula for every n', () => {
  const counts = loopCounts(1000);
  assert.deepEqual(counts.map((c) => c.key), LOOP_KEYS);
  assert.deepEqual(counts.map((c) => c.got), [334, 500500, 10, 10000, 31, 100000]);
  for (let n = 2; n <= 300; n++) for (const c of loopCounts(n)) assert.equal(c.got, c.formula, `${c.key} for n = ${n}`);
  // doubling n: a loop that adds 3 about doubles, the triangle quadruples, the doubling loop gains one round
  const [a, b] = [loopCounts(1000), loopCounts(2000)];
  assert.ok(Math.abs(b[0].got / a[0].got - 2) < 0.02);
  assert.ok(Math.abs(b[1].got / a[1].got - 4) < 0.02);
  assert.equal(b[2].got - a[2].got, 1);
});

test('the call stack is as deep as the lecture prints: sum_to(n) needs n + 1 frames, halvings(n) about log2 n', () => {
  const printed = [['sum', 10, 55, 11], ['sum', 100, 5050, 101], ['sum', 500, 125250, 501], ['halving', 1000, 9, 10], ['halving', 1e6, 19, 20], ['halving', 1e12, 39, 40]];
  for (const [kind, n, result, deepest] of printed) {
    const run = callTrace(kind, n);
    assert.equal(run.result, result, `${kind}(${n})`);
    assert.equal(run.deepest, deepest, `deepest stack of ${kind}(${n})`);
    assert.equal(run.states.length, 2 * deepest + 1, 'one call and one return per frame, plus the empty start');
    assert.deepEqual(run.states[0].stack, []);
    assert.deepEqual(run.states.at(-1).stack, [], 'the stack is empty again at the end');
    assert.equal(Math.max(...run.states.map((s) => s.stack.length)), deepest);
  }
  const small = callTrace('sum', 2);
  assert.deepEqual(small.states.map((s) => s.stack.length), [0, 1, 2, 3, 2, 1, 0]);
  assert.equal(small.states[3].event.label, 'sum_to(0)');
  assert.deepEqual(small.states[4].event, { type: 'return', label: 'sum_to(0)', value: 0 });
});

test('the pair search counts what the lecture prints for 1,000 and 2,000 odd numbers, and finds a pair when there is one', () => {
  for (const [n, brute] of [[1000, 499500], [2000, 1999000]]) {
    const nums = Array.from({ length: n }, (_, i) => 2 * i + 1); // odd numbers and an odd target: no pair, so both must look at everything
    assert.deepEqual([pairBrute(nums, 7).steps, pairBrute(nums, 7).kept], [brute, 0]);
    assert.deepEqual([pairSet(nums, 7).steps, pairSet(nums, 7).kept], [n, n]);
    assert.equal(pairSet(nums, 7).found, false);
  }
  const found = pairSet([4, 9, 2, 7, 5], 12);
  assert.deepEqual([found.found, found.steps, found.kept, found.pair], [true, 5, 4, [7, 5]]);
  assert.deepEqual(found.trace[4].seen, [4, 9, 2, 7]);
  assert.equal(pairBrute([4, 9, 2, 7, 5], 12).steps, 10);
  const none = pairSet([1, 3, 5, 9, 11], 7);
  assert.deepEqual([none.found, none.steps, none.kept], [false, 5, 5]);
});

test('n appends cost what the lecture prints: doubling moves less than 2n items in all, growing by 10 moves about n² / 20', () => {
  const printed = [[100, 127, 460], [10000, 16383, 4996000], [1e6, 1048575, 49999600000]];
  for (const [n, doubling, plus10] of printed) {
    assert.equal(appendRun(n, 'double').moves, doubling, `doubling, n = ${n}`);
    assert.equal(appendRun(n, 'plus10').moves, plus10, `plus 10, n = ${n}`);
    assert.ok(appendRun(n, 'double').perAppend < 2, 'under two moves per append');
  }
  assert.equal(appendRun(100, 'double').perAppend.toFixed(2), '1.27');
  assert.equal(appendRun(100, 'plus10').perAppend.toFixed(1), '4.6');
  const run = appendRun(100, 'double');
  assert.deepEqual(run.costs.map((c, i) => (c ? i + 1 : 0)).filter(Boolean), [2, 3, 5, 9, 17, 33, 65], 'a resize when the block is full: after 1, 2, 4, 8, 16, 32 and 64 items');
  assert.equal(run.costs.reduce((a, b) => a + b, 0), run.moves);
  assert.equal(run.capacities.at(-1), 128);
});
