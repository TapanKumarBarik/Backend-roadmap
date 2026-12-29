import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LIMIT, ENDINGS, SCENARIOS, doubling, modelCalls, promptAt, runaway, steps, toolRuns, totalSent } from './genaiLcRunaway.js';

// The expected values are what lesson 10's Program 2 (the stubborn model: a typo in the item name) and its lab (a tool that answers a 70-token paragraph) printed.
const typo = SCENARIOS.find((s) => s.id === 'typo');
const paragraph = SCENARIOS.find((s) => s.id === 'paragraph');

test('Program 2: the default limit of 9,999 means 5,000 model calls and 50,010,000 tokens sent', () => {
  assert.equal(DEFAULT_LIMIT, 9999);
  const r = runaway(DEFAULT_LIMIT, typo);
  assert.deepEqual([r.calls, r.tools, r.total], [5000, 4999, 50010000]);
  assert.equal(r.lastToolRan, false);
});

test('Program 2: recursion_limit=8 ends after 4 model calls with 40 tokens sent; three model calls send 24', () => {
  assert.deepEqual([runaway(8, typo).calls, runaway(8, typo).total], [4, 40]);
  assert.equal(totalSent(3, typo), 24);
  assert.deepEqual(ENDINGS.filter((e) => [3, 4, 6, 7].includes(e.id)).map((e) => [e.calls, e.tokens]), [[3, 24], [3, 24], [3, 24], [3, 24]]);
  assert.deepEqual([ENDINGS[0].calls, ENDINGS[0].tokens], [runaway(DEFAULT_LIMIT, typo).calls, runaway(DEFAULT_LIMIT, typo).total]);
  assert.deepEqual([ENDINGS[1].calls, ENDINGS[1].tokens], [runaway(8, typo).calls, runaway(8, typo).total]);
});

test('Program 2\'s seven endings, as printed', () => {
  assert.deepEqual(ENDINGS.map((e) => [e.id, e.result, e.calls, e.tokens]), [
    [1, 'RAISED GraphRecursionError', 5000, 50010000],
    [2, 'RAISED GraphRecursionError', 4, 40],
    [3, 'returned', 3, 24],
    [4, 'RAISED ModelCallLimitExceededError', 3, 24],
    [5, 'RAISED GraphRecursionError', 5, 84],
    [6, 'returned', 3, 24],
    [7, 'returned', 3, 24]
  ]);
  assert.equal(ENDINGS[0].seconds, 78.4);
  assert.equal(totalSent(5, typo), 60, 'row 5 is not the formula: the lesson recorded 84');
});

test('lab step 1: recursion_limit against model calls and tool runs', () => {
  const printed = [[1, 1, 0], [2, 1, 1], [3, 2, 1], [5, 3, 2], [8, 4, 4], [9, 5, 4], [20, 10, 10]];
  for (const [limit, calls, tools] of printed) assert.deepEqual([modelCalls(limit), toolRuns(limit)], [calls, tools], `limit ${limit}`);
  assert.equal(runaway(2, paragraph).lastToolRan, true);
  assert.equal(runaway(9, paragraph).lastToolRan, false);
});

test('lab step 2: limits 10, 20, 40, 80 give 5, 10, 20, 40 calls; the last call is sent 283, 633, 1,333, 2,733 tokens; all together 715, 3,180, 13,360, 54,720', () => {
  const rows = [10, 20, 40, 80].map((l) => { const r = runaway(l, paragraph); return [l, r.calls, r.last, r.total]; });
  assert.deepEqual(rows, [[10, 5, 283, 715], [20, 10, 633, 3180], [40, 20, 1333, 13360], [80, 40, 2733, 54720]]);
});

test('doubling the calls multiplied the tokens by about four each time (4.4, 4.2, 4.1)', () => {
  assert.deepEqual([5, 10, 20].map((n) => doubling(n, paragraph).toFixed(1)), ['4.4', '4.2', '4.1']);
});

test('the same formula fits both scenarios: a = 4, b = 4 and a = 3, b = 70', () => {
  assert.deepEqual([typo.a, typo.b, paragraph.a, paragraph.b], [4, 4, 3, 70]);
  assert.equal(promptAt(1, paragraph), 3);
  assert.equal(promptAt(5, paragraph), 283);
  assert.equal(promptAt(4, typo), 16);
});

test('stepping: step s is a model call when s is odd and a tool run when even; the running total ends at the formula', () => {
  const list = steps(8, typo);
  assert.deepEqual(list.map((x) => x.kind), ['model', 'tools', 'model', 'tools', 'model', 'tools', 'model', 'tools']);
  assert.deepEqual(list.filter((x) => x.kind === 'model').map((x) => x.tokens), [4, 8, 12, 16]);
  assert.equal(list[list.length - 1].sent, 40);
  assert.equal(steps(9, paragraph)[8].sent, runaway(9, paragraph).total);
  assert.equal(steps(80, paragraph, 6).length, 6);
});
