import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LIMIT, PROGRAM2_KS, agentRun, neverStops, runAt, runsNeeded, smallestLimit, split } from './genaiLcRecursion.js';

// The expected figures are the lesson's own: Program 1 (default 10,007, remaining_steps), Program 2's table, Program 3's thresholds at limit 12, and lesson 11's lab step 2.
// The extra limits in the soft-landing grid come from running Program 3's code here on langgraph 1.3.6 / langchain-core 1.9.7 with other recursion limits.

test('Program 2: k = 0, 1, 2, 3, 5, 8 need 1, 3, 5, 7, 11, 17 node runs and a limit of 2, 4, 6, 8, 12, 18', () => {
  assert.deepEqual(PROGRAM2_KS.map(runsNeeded), [1, 3, 5, 7, 11, 17]);
  assert.deepEqual(PROGRAM2_KS.map(smallestLimit), [2, 4, 6, 8, 12, 18]);
  for (const k of PROGRAM2_KS) {
    assert.equal(agentRun(k, smallestLimit(k)).finished, true);
    assert.equal(agentRun(k, smallestLimit(k) - 1).finished, false, `k=${k} at one less`);
  }
});

test('the worked example: three tool calls run the agent 4 times and tools 3 times, 7 node runs; a limit of 7 raises GraphRecursionError on its last step, 8 finishes', () => {
  const ok = agentRun(3, 8);
  assert.deepEqual([ok.needed, ok.finished, ok.outcome, ok.ran], [7, true, 'answer', 7]);
  assert.deepEqual(split(ok.ran), { agent: 4, tools: 3 });
  const bad = agentRun(3, 7);
  assert.deepEqual([bad.finished, bad.outcome, bad.ran], [false, 'GraphRecursionError', 7]);
});

test('Program 1: with the default limit the loop makes 10,007 node runs; first runs agent 10006, tools 10005, agent 10004; last runs tools 1, agent 0', () => {
  assert.equal(DEFAULT_LIMIT, 10007);
  const r = neverStops(DEFAULT_LIMIT);
  assert.deepEqual([r.ran, r.outcome], [10007, 'GraphRecursionError']);
  assert.deepEqual([0, 1, 2].map((i) => runAt(i, DEFAULT_LIMIT)).map((x) => [x.node, x.remaining]), [['agent', 10006], ['tools', 10005], ['agent', 10004]]);
  assert.deepEqual([10005, 10006].map((i) => runAt(i, DEFAULT_LIMIT)).map((x) => [x.node, x.remaining]), [['tools', 1], ['agent', 0]]);
});

test('Program 1: the first remaining_steps for limits 1, 2, 5, 10, 25 is 0, 1, 4, 9, 24', () => {
  assert.deepEqual([1, 2, 5, 10, 25].map((l) => runAt(0, l).remaining), [0, 1, 4, 9, 24]);
});

test('lesson 11 lab step 2: a loop with no cap of its own makes limit node runs: 4 (2+2), 5 (3+2), 10 (5+5), 25 (13+12)', () => {
  assert.deepEqual([4, 5, 10, 25].map((l) => neverStops(l).ran), [4, 5, 10, 25]);
  assert.deepEqual([4, 5, 10, 25].map((l) => [split(l).agent, split(l).tools]), [[2, 2], [3, 2], [5, 5], [13, 12]]);
  assert.ok([4, 5, 10, 25].every((l) => neverStops(l).outcome === 'GraphRecursionError'));
});

test('Program 3 at limit 12: without a soft landing GraphRecursionError; thresholds 0, 1, 2, 3 give error, 12, 12, 10 messages; the answer lists 5 lookups', () => {
  assert.equal(neverStops(12).outcome, 'GraphRecursionError');
  assert.deepEqual([0, 1, 2, 3].map((t) => neverStops(12, t).messages), [null, 12, 12, 10]);
  assert.equal(neverStops(12, 2).lookups, 5);
});

test('Program 3 run here at other limits: messages for no soft landing, thresholds 0, 1, 2, 3 (E = GraphRecursionError)', () => {
  const printed = { 6: ['E', 'E', 6, 6, 4], 7: ['E', 'E', 'E', 6, 6], 8: ['E', 'E', 8, 8, 6], 9: ['E', 'E', 'E', 8, 8], 10: ['E', 'E', 10, 10, 8], 11: ['E', 'E', 'E', 10, 10], 13: ['E', 'E', 'E', 12, 12] };
  for (const [limit, want] of Object.entries(printed)) {
    const got = [null, 0, 1, 2, 3].map((t) => neverStops(Number(limit), t).messages ?? 'E');
    assert.deepEqual(got, want, `limit ${limit}`);
  }
});

test('Program 2 run here with the agent node counted: k=3 at limit 7 ran the agent 4 times and failed, at 6 ran it 3 times and failed; k=1 at limit 3 ran it twice and failed', () => {
  assert.deepEqual([agentRun(3, 7).ran, agentRun(3, 7).finished], [7, false]);
  assert.equal(split(agentRun(3, 7).ran).agent, 4);
  assert.equal(split(agentRun(3, 6).ran).agent, 3);
  assert.equal(split(agentRun(1, 3).ran).agent, 2);
  assert.equal(split(agentRun(0, 1).ran).agent, 1);
});
