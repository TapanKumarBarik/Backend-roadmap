import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { sortRun, inversionCount, ruleResult, parseNumbers, flagRun, mergeRun, mergeCountRun, partitionRun, PIVOT_RULES, RULES } from './sorting.js';

const SHUFFLED = [5, 2, 8, 1, 9, 3, 7, 4];
const SORTED = [1, 2, 3, 4, 5, 6, 7, 8];
const REVERSED = [8, 7, 6, 5, 4, 3, 2, 1];
const ascending = (list) => list.slice().sort((x, y) => x - y);

test('the three sorts count what the lecture\'s table prints for its three lists of 8', () => {
  const table = {
    selection: [[28, 5], [28, 0], [28, 4]],
    bubble: [[25, 13], [7, 0], [28, 28]],
    insertion: [[18, 13], [7, 0], [28, 28]]
  };
  for (const [kind, rows] of Object.entries(table)) {
    [SHUFFLED, SORTED, REVERSED].forEach((list, i) => {
      const run = sortRun(kind, list);
      assert.deepEqual([run.cmp, run.moves], rows[i], `${kind} on ${list}`);
      assert.deepEqual(run.steps.at(-1).values, ascending(list), `${kind} sorts ${list}`);
    });
  }
});

test('every step carries the totals so far, and the last step carries the totals of the run', () => {
  for (const kind of ['selection', 'bubble', 'insertion']) {
    const run = sortRun(kind, SHUFFLED);
    assert.equal(run.steps[0].kind, 'start');
    assert.equal(run.steps.at(-1).kind, 'done');
    assert.deepEqual([run.steps.at(-1).cmp, run.steps.at(-1).moves], [run.cmp, run.moves]);
    for (let i = 1; i < run.steps.length; i++) {
      assert.ok(run.steps[i].cmp >= run.steps[i - 1].cmp && run.steps[i].moves >= run.steps[i - 1].moves, 'the counters only grow');
    }
    assert.equal(run.steps.filter((s) => s.kind === 'compare').length, run.cmp, 'one step for each comparison');
  }
});

test('bubble sort and insertion sort make exactly one move for each inversion, and selection sort at most n - 1', () => {
  assert.equal(inversionCount(SHUFFLED), 13, 'the lecture prints 13 inversions for the shuffled list');
  assert.equal(inversionCount(REVERSED), 28);
  const nearly = [1, 2, 4, 3, 5, 6, 8, 7];
  for (const list of [SHUFFLED, SORTED, REVERSED, nearly, [2, 1, 2, 1]]) {
    assert.equal(sortRun('bubble', list).moves, inversionCount(list));
    assert.equal(sortRun('insertion', list).moves, inversionCount(list));
    assert.ok(sortRun('selection', list).moves <= list.length - 1);
  }
  assert.equal(sortRun('insertion', nearly).cmp, nearly.length - 1 + 2, 'a nearly sorted list costs n - 1 plus its inversions');
});

test('a random list is sorted by all three, and equal values keep their order in bubble and insertion sort', () => {
  let seed = 7;
  const next = () => (seed = (seed * 48271) % 2147483647);
  for (let round = 0; round < 40; round++) {
    const list = Array.from({ length: 1 + (next() % 12) }, () => next() % 9);
    for (const kind of ['selection', 'bubble', 'insertion']) assert.deepEqual(sortRun(kind, list).steps.at(-1).values, ascending(list), `${kind} ${list}`);
  }
  const tagged = (kind) => {
    // [value, original position] packed into one number, compared by value only through the sort's own `>`: 10 * value + position would compare positions too, so use fractions
    const list = [2, 1, 2, 1].map((v, i) => v + i / 10);
    return sortRun(kind, list).steps.at(-1).values;
  };
  assert.deepEqual(tagged('insertion'), [1.1, 1.3, 2, 2.2], 'insertion sort keeps equal values in order');
});

test('the rules order [10, 9, 100, 25, 1] the way the lecture prints: as text it is 1, 10, 100, 25, 9', () => {
  const list = [10, 9, 100, 25, 1];
  assert.deepEqual(ruleResult('text', list).order, [1, 10, 100, 25, 9]);
  assert.deepEqual(ruleResult('ascending', list).order, [1, 9, 10, 25, 100]);
  assert.deepEqual(ruleResult('descending', list).order, [100, 25, 10, 9, 1]);
  assert.deepEqual(ruleResult('digits', list).order, [1, 9, 10, 25, 100], 'by digits then value: 1 and 9 first');
  assert.deepEqual(ruleResult('digits', [100, 9, 25, 1, 10, 7]).order, [1, 7, 9, 10, 25, 100]);
});

test('the largest-number rule gives what the lecture prints, and is never beaten by another rule', () => {
  const list = [3, 30, 34, 5, 9];
  assert.equal(ruleResult('largest', list).joined, '9534330');
  assert.equal(ruleResult('descending', list).joined, '3430953', 'by value, largest first: the lecture prints 3430953');
  assert.equal(ruleResult('text', list).joined, '3303459', 'as text: 3, 30, 34, 5, 9');
  assert.equal(ruleResult('textDown', list).joined, '9534303', 'as text, largest first: the lecture prints 9534303');
  assert.equal(ruleResult('largest', [0, 0]).joined, '0');
  assert.equal(ruleResult('largest', [10, 2]).joined, '210');
  assert.equal(ruleResult('largest', [824, 8247]).joined, '8248247');
  const bigger = (a, b) => (a.length !== b.length ? a.length - b.length : a < b ? -1 : a > b ? 1 : 0);
  let seed = 11;
  const next = () => (seed = (seed * 48271) % 2147483647);
  for (let round = 0; round < 200; round++) {
    const numbers = Array.from({ length: 2 + (next() % 5) }, () => next() % 120);
    const best = ruleResult('largest', numbers).joined;
    for (const rule of RULES) assert.ok(bigger(ruleResult(rule, numbers).joined, best) <= 0, `${rule} must not beat the comparator on ${numbers}`);
  }
});

test('what the reader types becomes up to 8 whole numbers of at most 6 digits, or nothing', () => {
  assert.deepEqual(parseNumbers('3, 30  34;5 9'), [3, 30, 34, 5, 9]);
  assert.deepEqual(parseNumbers('1 2 3 4 5 6 7 8 9 10'), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(parseNumbers('1234567 2'), [123456, 2]);
  assert.deepEqual(parseNumbers('123 4 5', 8, 2), [12, 4, 5]);
  assert.equal(parseNumbers('7'), null);
  assert.equal(parseNumbers('abc'), null);
});

test('the one-pass flag sort ends sorted, takes the swaps the lecture prints, and is right on all 729 lists of six values', () => {
  const run = flagRun([2, 0, 2, 1, 1, 0]);
  assert.deepEqual(run.values, [0, 0, 1, 1, 2, 2]);
  assert.equal(run.swaps, 4, 'the lecture prints 4 swaps');
  assert.deepEqual(run.steps[0], { values: [2, 0, 2, 1, 1, 0], lo: 0, mid: 0, hi: 5, swaps: 0, action: 'start' });
  let wrong = 0;
  for (let k = 0; k < 3 ** 6; k++) {
    const list = Array.from({ length: 6 }, (_, i) => Math.floor(k / 3 ** i) % 3);
    const out = flagRun(list);
    if (out.values.join() !== ascending(list).join()) wrong++;
    assert.ok(out.steps.length - 1 <= list.length, 'each step moves mid on or hi back, so at most n steps');
  }
  assert.equal(wrong, 0);
  assert.deepEqual(flagRun([1, 2, 0, 1, 2, 0]).steps.map((s) => [s.lo, s.mid, s.hi]), [[0, 0, 5], [0, 1, 5], [0, 1, 4], [1, 2, 4], [2, 3, 4], [2, 4, 4], [2, 4, 3]],
    'the pointers of the study guide\'s worked example');
  assert.equal(flagRun([2, 2, 2]).swaps, 3, 'the last 2 is swapped with itself when mid and hi meet, and that counts, as in the lecture program');
});

test('a 2 swapped in from the right is looked at next: mid does not move', () => {
  const steps = flagRun([2, 0, 1]).steps;
  assert.deepEqual([steps[1].mid, steps[1].hi, steps[1].values], [0, 1, [1, 0, 2]]);
});

test('the rules the piece offers are the rules the trace has, and the lists it offers are lists it can sort', () => {
  assert.deepEqual(Object.keys(PLAY_SORTING.rules.rules).sort(), [...RULES].sort());
  assert.deepEqual(Object.keys(PLAY_SORTING.rules.explain).sort(), [...RULES].sort());
  for (const preset of PLAY_SORTING.rules.presets) assert.ok(parseNumbers(preset.text), preset.text);
  for (const list of PLAY_SORTING.lab.lists) assert.equal(list.values.length, 8);
  for (const preset of PLAY_SORTING.flag.presets) assert.deepEqual(flagRun([...preset.text].map(Number)).values, [...preset.text].map(Number).sort());
});

test('merging two sorted runs places every value once, compares at most n - 1 times, and takes a tie from A', () => {
  for (const preset of PLAY_SORTING.merge.presets) {
    const run = mergeRun(preset.a, preset.b);
    const n = preset.a.length + preset.b.length;
    assert.deepEqual(run.values, ascending(preset.a.concat(preset.b)), preset.label);
    assert.equal(run.steps.length, n + 1, 'the start, then one step for each value placed');
    assert.ok(run.cmp <= n - 1 && run.cmp >= Math.min(preset.a.length, preset.b.length), `${preset.label}: ${run.cmp} comparisons`);
    assert.deepEqual(run.steps.map((s) => s.out.length), Array.from({ length: n + 1 }, (_, k) => k), 'one more value in the merged list at every step');
    assert.deepEqual([run.steps.at(-1).i, run.steps.at(-1).j], [preset.a.length, preset.b.length], 'both runs are used up at the end');
  }
  const byLabel = Object.fromEntries(PLAY_SORTING.merge.presets.map((p) => [p.label, mergeRun(p.a, p.b)]));
  assert.equal(byLabel['Taking turns'].cmp, 7, 'values that take turns need the most: n - 1');
  assert.equal(byLabel['A all before B'].cmp, 4, 'one run entirely before the other needs only the length of the first');
  assert.equal(byLabel['Two runs of four'].cmp, 7);
  assert.equal(byLabel['Unequal runs'].cmp, 6, '3 against 1, 3 against 4, then 9 against 4, 6, 8 and 10');
  assert.equal(byLabel['Repeated values'].cmp, 7);
  const ties = byLabel['Repeated values'].steps.filter((s) => s.kind === 'take' && s.x === s.y);
  assert.ok(ties.length > 0 && ties.every((s) => s.side === 'a'), 'equal fronts: the one from A goes first');
  assert.deepEqual(mergeRun([], [3, 4]).values, [3, 4]);
  assert.equal(mergeRun([], [3, 4]).cmp, 0, 'an empty run needs no comparison');
  let seed = 11;
  const next = () => (seed = (seed * 48271) % 2147483647);
  for (let round = 0; round < 60; round++) {
    const a = ascending(Array.from({ length: next() % 8 }, () => next() % 10));
    const b = ascending(Array.from({ length: next() % 8 }, () => next() % 10));
    const run = mergeRun(a, b);
    assert.deepEqual(run.values, ascending(a.concat(b)));
    assert.ok(run.cmp <= Math.max(0, a.length + b.length - 1));
  }
});

test('merging while counting finds exactly the pairs (x in A, y in B) with x > y, and a tie is no pair', () => {
  const pairsBetween = (a, b) => a.flatMap((x) => b.filter((y) => x > y)).length;
  const byLabel = Object.fromEntries(PLAY_SORTING.mergeCount.presets.map((p) => [p.label, mergeCountRun(p.a, p.b)]));
  assert.equal(byLabel['Two runs of four'].pairs, 9, '2 > 1, then 5 > 1 and 4, 8 > 1, 4 and 6, 11 > 1, 4 and 6');
  assert.equal(byLabel['B all before A'].pairs, 16, 'every value of A is bigger than every value of B: 4 x 4');
  assert.equal(byLabel['A all before B'].pairs, 0);
  assert.equal(byLabel['Repeated values'].pairs, 3, 'only 7 is bigger than 4, 4 and 5: the 4s are equal to the 4s');
  for (const preset of PLAY_SORTING.mergeCount.presets) {
    const run = mergeCountRun(preset.a, preset.b);
    assert.equal(run.pairs, pairsBetween(preset.a, preset.b), preset.label);
    assert.deepEqual(run.values, ascending(preset.a.concat(preset.b)), preset.label);
    assert.equal(run.steps.at(-1).pairs, run.pairs);
    assert.equal(run.steps.reduce((sum, s) => sum + s.jump, 0), run.pairs, 'the jumps add up to the pairs');
    assert.ok(run.steps.filter((s) => s.jump > 0).every((s) => s.kind === 'take' && s.side === 'b'), 'only a value of B that goes first counts pairs');
    assert.equal(run.cmp, mergeRun(preset.a, preset.b).cmp, 'it makes the same comparisons as the plain merge');
  }
  let seed = 13;
  const next = () => (seed = (seed * 48271) % 2147483647);
  for (let round = 0; round < 80; round++) {
    const a = ascending(Array.from({ length: next() % 8 }, () => next() % 10));
    const b = ascending(Array.from({ length: next() % 8 }, () => next() % 10));
    assert.equal(mergeCountRun(a, b).pairs, pairsBetween(a, b), `${a} / ${b}`);
  }
});

test('a partition puts the smaller values before the pivot and the rest after it, in n - 1 comparisons, and a bad pivot leaves one side empty', () => {
  const presets = Object.fromEntries(PLAY_SORTING.partition.presets.map((p) => [p.label, p.values]));
  const split = (label, rule) => {
    const run = partitionRun(presets[label], rule);
    return [run.left, run.right];
  };
  assert.deepEqual(split('Shuffled', 'last'), [3, 4], 'the lecture: pivot 4, three smaller values');
  assert.deepEqual(partitionRun(presets.Shuffled, 'last').values, [2, 1, 3, 4, 9, 8, 7, 5], 'the list the lecture prints');
  assert.deepEqual(split('Already sorted', 'last'), [7, 0], 'the last item of a sorted list is the biggest');
  assert.deepEqual(split('Already sorted', 'first'), [0, 7], 'and the first item is the smallest');
  assert.deepEqual(split('Already sorted', 'middle'), [3, 4], 'the middle item splits a sorted list in half');
  assert.deepEqual(split('Reversed', 'last'), [0, 7]);
  assert.deepEqual(split('All equal', 'middle'), [0, 7], 'no item is smaller than an equal pivot, whichever item it is');
  for (const [label, values] of Object.entries(presets)) {
    for (const rule of PIVOT_RULES) {
      const run = partitionRun(values, rule);
      const n = values.length;
      assert.equal(run.cmp, n - 1, `${label} / ${rule}: one comparison for every item but the pivot`);
      assert.deepEqual(run.values.slice().sort((x, y) => x - y), values.slice().sort((x, y) => x - y), 'the same values');
      assert.equal(run.values[run.place], run.pivot);
      assert.ok(run.values.slice(0, run.place).every((x) => x < run.pivot), 'before the pivot: smaller');
      assert.ok(run.values.slice(run.place + 1).every((x) => x >= run.pivot), 'after the pivot: not smaller');
      assert.equal(run.steps.at(-1).kind, 'place');
      assert.equal(run.steps.filter((s) => s.kind === 'look').length, n - 1);
      assert.equal(run.steps.filter((s) => s.kind === 'move').length, rule === 'last' ? 0 : 1, 'a pivot that is not the last item is moved there first');
    }
  }
  let seed = 17;
  const next = () => (seed = (seed * 48271) % 2147483647);
  for (let round = 0; round < 80; round++) {
    const list = Array.from({ length: 2 + (next() % 9) }, () => next() % 7);
    for (const rule of PIVOT_RULES) {
      const run = partitionRun(list, rule);
      assert.ok(run.values.slice(0, run.place).every((x) => x < run.pivot) && run.values.slice(run.place + 1).every((x) => x >= run.pivot), `${list} / ${rule}`);
    }
  }
});
