import test from 'node:test';
import assert from 'node:assert/strict';
import { growthRun, reverseSteps, rotationPhases, rotationWrites, referenceRun, REFERENCE_SCENARIOS, subarraySums, contributions, kadaneSteps, rainPointersSteps, firstMissingSteps, pickSidesSteps } from './arrays.js';

test('a dynamic array doubles when it is full, as the lecture prints: size and capacity after appending 5, 7, 9, 11, 13', () => {
  const run = growthRun([5, 7, 9, 11, 13]);
  assert.deepEqual(run.map((s) => [s.size, s.capacity]), [[1, 1], [2, 2], [3, 4], [4, 4], [5, 8]]);
  assert.deepEqual(run.map((s) => s.copied), [0, 1, 2, 0, 4], 'the append that finds the block full copies every item it holds');
  assert.deepEqual(run[4].block, [5, 7, 9, 11, 13, null, null, null]);
  assert.deepEqual(run[4].old, [5, 7, 9, 11]);
  assert.equal(run[3].old, null, 'no new block when there was room');
  const long = growthRun(Array.from({ length: 100 }, (_, i) => i));
  assert.equal(long.at(-1).copiedTotal, 127, 'the lecture before counted 127 moves for 100 appends');
});

test('reversing in place swaps the two ends and steps inwards, as the lecture prints', () => {
  assert.deepEqual(reverseSteps([1, 2, 3, 4, 5], [[0, 4]]).map((s) => s.array), [[1, 2, 3, 4, 5], [5, 2, 3, 4, 1], [5, 4, 3, 2, 1]]);
  assert.deepEqual(reverseSteps([1, 2, 3, 4, 5, 6, 7, 8], [[2, 5]]).map((s) => s.array).slice(1), [[1, 2, 6, 4, 5, 3, 7, 8], [1, 2, 6, 5, 4, 3, 7, 8]]);
  assert.equal(reverseSteps(Array.from({ length: 10 }, (_, i) => i), [[0, 9]]).length - 1, 5, 'n items take n / 2 swaps');
  assert.equal(reverseSteps([1, 2, 3, 4, 5], [[0, 4]]).at(-1).lo, 1);
});

test('three reversals rotate left by k: [1..7] by 3 gives [4, 5, 6, 7, 1, 2, 3] through the two halves the lecture shows', () => {
  const seven = [1, 2, 3, 4, 5, 6, 7];
  const steps = reverseSteps(seven, rotationPhases(7, 3));
  const afterPhase = (p) => steps.filter((s) => s.phase === p).at(-1).array;
  assert.deepEqual(afterPhase(0), [3, 2, 1, 4, 5, 6, 7]);
  assert.deepEqual(afterPhase(1), [3, 2, 1, 7, 6, 5, 4]);
  assert.deepEqual(afterPhase(2), [4, 5, 6, 7, 1, 2, 3]);
  assert.deepEqual(rotationPhases(7, 10), rotationPhases(7, 3), 'k = 10 is k = 3');
  assert.deepEqual(rotationPhases(7, 0), []);
  assert.deepEqual(rotationPhases(7, 7), [], 'rotating by n changes nothing');
  assert.deepEqual(rotationPhases(0, 5), [], 'an empty array has nothing to rotate');
  for (let n = 1; n <= 12; n++) for (let k = 0; k <= 15; k++) {
    const a = Array.from({ length: n }, (_, i) => i);
    const want = [...a.slice(k % n), ...a.slice(0, k % n)];
    assert.deepEqual(reverseSteps(a, rotationPhases(n, k)).at(-1).array, want, `n = ${n}, k = ${k}`);
  }
});

test('the writes of the three ways of rotating match the lecture for n = 10,000 and k = 1,000', () => {
  assert.deepEqual(rotationWrites(10000, 1000), { copy: 10000, stepByStep: 10000000, reversals: 20000 });
});

test('names and boxes: "=" makes a second name for one list, a slice makes a new box, a shallow copy shares the inner lists', () => {
  const lists = referenceRun(REFERENCE_SCENARIOS.lists);
  const last = lists.at(-1);
  assert.deepEqual(last.env, { prices: [999, 200, 300], alias: [999, 200, 300], copy: [100, 200, 300] }, 'the lecture prints prices [999, 200, 300] and copy [100, 200, 300]');
  assert.deepEqual(last.names, [{ name: 'prices', box: 'A' }, { name: 'alias', box: 'A' }, { name: 'copy', box: 'B' }]);
  assert.equal(last.same, true, 'same list? True');
  assert.equal(lists[2].boxes.length, 1, 'after alias = prices there is still one box');
  assert.equal(lists[3].boxes.length, 2, 'after the slice there are two');
  const nested = referenceRun(REFERENCE_SCENARIOS.nested);
  assert.equal(nested[2].boxes.length, 4, 'the outer lists (two) and the two inner lists');
  assert.deepEqual(nested[3].env.grid, [[99, 2], [3, 4]], 'the shared inner list changed for grid too');
  assert.deepEqual(nested[3].env.shallow, [[99, 2], [3, 4]]);
  assert.deepEqual(nested[4].env.grid, [[99, 2], [3, 4]], 'rebinding an item of the copy leaves grid alone');
  assert.deepEqual(nested[4].env.shallow, [[99, 2], [7, 8]]);
});

test('each item of [3, 1, 4, 1, 5] is in the number of subarrays the lecture prints, and they add up to 92', () => {
  const run = contributions([3, 1, 4, 1, 5]);
  assert.deepEqual(run.counts, [5, 8, 9, 8, 5]);
  assert.deepEqual(run.parts, [15, 8, 36, 8, 25]);
  assert.equal(run.total, 92);
  const sums = subarraySums([3, 1, 4, 1, 5]);
  assert.deepEqual(sums[0], [3, 4, 8, 9, 14]);
  assert.equal(sums.flat().filter((v) => v !== null).length, 15, 'n(n + 1) / 2 subarrays');
  assert.equal(sums.flat().filter((v) => v !== null).reduce((a, b) => a + b, 0), 92, 'the same total, found the slow way');
  const thousand = contributions(Array.from({ length: 1000 }, (_, i) => i + 1));
  assert.equal(thousand.total, 83667083500, 'the lecture prints this for the values 1 to 1000');
  for (const a of [[2], [1, 2], [5, -3, 4, 0, 7, 1]]) {
    assert.equal(contributions(a).total, subarraySums(a).flat().filter((v) => v !== null).reduce((x, y) => x + y, 0));
  }
});

test("Kadane's algorithm prints the lecture's table for [-2, 1, -3, 4, -1, 2, 1, -5, 4], and handles an all-negative list and 200 numbers", () => {
  const run = kadaneSteps([-2, 1, -3, 4, -1, 2, 1, -5, 4]);
  assert.deepEqual(run.steps.map((s) => s.here), [-2, 1, -2, 4, 3, 5, 6, 1, 5]);
  assert.deepEqual(run.steps.map((s) => s.best), [-2, 1, 1, 4, 4, 5, 6, 6, 6]);
  assert.deepEqual([run.best, run.lo, run.hi], [6, 3, 6]);
  assert.deepEqual(run.steps.map((s) => s.fresh), [true, true, false, true, false, false, false, false, false]);
  const negative = kadaneSteps([-3, -1, -2]);
  assert.deepEqual([negative.best, negative.lo, negative.hi], [-1, 1, 1]);
  const big = kadaneSteps(Array.from({ length: 200 }, (_, i) => ((i * 37) % 21) - 10));
  assert.deepEqual([big.best, big.lo, big.hi], [23, 9, 18]);
  assert.equal(big.steps.length - 1, 199, 'in 199 steps');
});

test('rain water with two pointers prints the lecture\'s table for [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]: 6 in all, and the pointers meet on the 3', () => {
  const run = rainPointersSteps([0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]);
  const moves = run.steps.filter((s) => s.kind === 'left' || s.kind === 'right');
  assert.deepEqual(moves.map((s) => `${s.kind}${s.at}`), ['left0', 'left1', 'left2', 'right11', 'left3', 'left4', 'left5', 'left6', 'right10', 'right9', 'right8']);
  assert.deepEqual(moves.map((s) => s.add), [0, 0, 1, 0, 0, 1, 2, 1, 0, 1, 0]);
  assert.deepEqual(moves.map((s) => s.total), [0, 0, 1, 1, 1, 2, 4, 5, 5, 6, 6]);
  assert.deepEqual(moves.map((s) => [s.left, s.right]), [[0, 0], [1, 0], [1, 0], [1, 1], [2, 1], [2, 1], [2, 1], [2, 1], [2, 2], [2, 2], [2, 2]]);
  assert.equal(run.total, 6);
  const last = run.steps[run.steps.length - 1];
  assert.equal(last.kind, 'meet');
  assert.equal(last.lo, 7);
  assert.equal(last.hi, 7);
  assert.equal(last.water[7], 0, 'the bar they meet on is a tallest bar and holds nothing');
});

test('rain water with two pointers agrees with the slow way on 600 random rows, and every bar is worked out once', () => {
  let seed = 5;
  const next = () => { seed = (seed * 75 + 74) % 65537; return seed; };
  for (let t = 0; t < 600; t++) {
    const bars = Array.from({ length: 1 + (next() % 14) }, () => next() % 7);
    const slow = bars.reduce((sum, h, i) => sum + Math.max(0, Math.min(Math.max(...bars.slice(0, i + 1)), Math.max(...bars.slice(i))) - h), 0);
    const run = rainPointersSteps(bars);
    assert.equal(run.total, slow, JSON.stringify(bars));
    const final = run.steps[run.steps.length - 1];
    assert.ok(final.water.every((w) => w !== null), 'every bar has an answer');
    assert.equal(final.water.reduce((x, y) => x + y, 0), slow);
    assert.equal(run.steps.length - 1, bars.length, 'one step per bar, the last one for the bar the pointers meet on');
  }
});

test('the first missing positive by swaps prints the lecture\'s steps for [3, 4, -1, 1]: three swaps, [1, -1, 3, 4], answer 2', () => {
  const run = firstMissingSteps([3, 4, -1, 1]);
  assert.deepEqual(run.steps.filter((s) => s.kind === 'swap').map((s) => [s.i, s.j, s.a.join(',')]), [[0, 2, '-1,4,3,1'], [1, 3, '-1,1,3,4'], [1, 0, '1,-1,3,4']]);
  assert.equal(run.swaps, 3);
  assert.equal(run.answer, 2);
  assert.deepEqual(run.steps[run.steps.length - 1].a, [1, -1, 3, 4]);
  assert.equal(firstMissingSteps([1, 2, 0]).answer, 3);
  assert.equal(firstMissingSteps([7, 8, 9, 11, 12]).answer, 1);
  assert.equal(firstMissingSteps([1, 1, 2, 2]).answer, 3, 'repeats are left where they are and never loop');
  assert.equal(firstMissingSteps([1, 1, 2, 2]).swaps, 1);
  assert.equal(firstMissingSteps([4, 3, 2, 1, 6]).answer, 5);
  assert.equal(firstMissingSteps([2, 1]).answer, 3);
  assert.equal(firstMissingSteps([]).answer, 1);
  const reversed = firstMissingSteps(Array.from({ length: 1000 }, (_, i) => 1000 - i));
  assert.deepEqual([reversed.answer, reversed.swaps], [1001, 500], 'n numbers in reverse order take n / 2 swaps (the lecture prints 50000 for n = 100000)');
});

test('the first missing positive by swaps agrees with a set on 600 random lists and never swaps more than n times', () => {
  let seed = 13;
  const next = () => { seed = (seed * 75 + 74) % 65537; return seed; };
  for (let t = 0; t < 600; t++) {
    const n = next() % 12;
    const items = Array.from({ length: n }, () => (next() % (n + 4)) - 2);
    const seen = new Set(items);
    let k = 1;
    while (seen.has(k)) k++;
    const run = firstMissingSteps(items);
    assert.equal(run.answer, k, JSON.stringify(items));
    assert.ok(run.swaps <= n, `${run.swaps} swaps for ${n} items`);
  }
});

test('picking 3 items from the ends of [5, -2, 3, 1, 2] gives the table of the lecture: totals 6, 5, 8, 6, best 8 with one item from the front', () => {
  const run = pickSidesSteps([5, -2, 3, 1, 2], 3);
  assert.deepEqual(run.steps.map((s) => [s.k, s.total]), [[3, 6], [2, 5], [1, 8], [0, 6]]);
  assert.deepEqual([run.best, run.bestK], [8, 1]);
  assert.deepEqual(run.steps.map((s) => [s.out, s.back]), [[null, null], [2, 4], [1, 3], [0, 2]], 'each move lets go of a front item and takes the next item from the back');
  assert.deepEqual(run.steps.map((s) => s.best), [6, 6, 8, 8]);
});

test('picking from the ends agrees with the slow way and with the smallest middle block on 600 random lists', () => {
  let seed = 8;
  const next = () => { seed = (seed * 75 + 74) % 65537; return seed; };
  const sum = (xs) => xs.reduce((x, y) => x + y, 0);
  for (let t = 0; t < 600; t++) {
    const n = 1 + (next() % 12);
    const items = Array.from({ length: n }, () => (next() % 21) - 10);
    const b = 1 + (next() % n);
    let slow = -Infinity;
    for (let k = 0; k <= b; k++) slow = Math.max(slow, sum(items.slice(0, k)) + (b - k ? sum(items.slice(n - (b - k))) : 0));
    let smallest = Infinity;
    for (let i = 0; i <= b; i++) smallest = Math.min(smallest, sum(items.slice(i, i + n - b)));
    const run = pickSidesSteps(items, b);
    assert.equal(run.best, slow, JSON.stringify([items, b]));
    assert.equal(run.best, sum(items) - smallest);
    assert.equal(run.steps.length, b + 1);
    assert.equal(sum(items.slice(0, run.bestK)) + (b - run.bestK ? sum(items.slice(n - (b - run.bestK))) : 0), run.best);
  }
});
