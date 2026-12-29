import test from 'node:test';
import assert from 'node:assert/strict';
import { LAB_STEPS, PROGRAM2, crash, program2Calls, stepNames, table } from './genaiLcCrash.js';

// The expected figures are the lab table and Program 2's output printed in lesson 11 of the LangChain and LangGraph track (run by the writer on langgraph 1.3.6,
// and run again here on the same version before this test was written: the same table, the same call lists).

test('Lab step 1: five steps, the chain makes 6, 7, 8, 9, 10 calls and the graph makes 6 every time', () => {
  assert.equal(LAB_STEPS, 5);
  assert.deepEqual(table().map((r) => r.chain), [6, 7, 8, 9, 10]);
  assert.deepEqual(table().map((r) => r.graph), [6, 6, 6, 6, 6]);
  assert.deepEqual(table().map((r) => r.k), [1, 2, 3, 4, 5]);
  assert.equal(crash(5, 3).clean, 5, 'a job with no failure makes 5 calls');
});

test('Program 2: the chain call list, the graph call list and the paid calls repeated (2 against 0)', () => {
  const p = program2Calls();
  assert.deepEqual(p.chain, ['research', 'draft', 'publish', 'research', 'draft', 'publish']);
  assert.deepEqual(p.graph, ['research', 'draft', 'publish', 'publish']);
  assert.equal(p.chainRepeatedPaid, 2);
  assert.equal(p.graphRepeatedPaid, 0);
  assert.deepEqual(PROGRAM2, ['research', 'draft', 'publish']);
});

test('the second run of the chain starts over and the graph resumes at the failing step', () => {
  const c = crash(5, 4);
  assert.deepEqual(c.first.map((x) => x.name), ['s1', 's2', 's3', 's4']);
  assert.deepEqual(c.first.filter((x) => x.fails).map((x) => x.name), ['s4']);
  assert.deepEqual(c.chain.second.map((x) => x.name), ['s1', 's2', 's3', 's4', 's5']);
  assert.deepEqual(c.chain.second.filter((x) => x.again).map((x) => x.name), ['s1', 's2', 's3', 's4']);
  assert.deepEqual(c.graph.second.map((x) => x.name), ['s4', 's5']);
  assert.deepEqual(c.graph.second.filter((x) => x.again).map((x) => x.name), ['s4']);
});

test('a crash at step 1 costs the same either way (nothing had been paid yet)', () => {
  const c = crash(5, 1);
  assert.equal(c.chain.calls, c.graph.calls);
  assert.equal(c.chain.finishedAgain, 0);
});

test('other job lengths follow the same counting: n + k for the chain, n + 1 for the graph', () => {
  for (let n = 2; n <= 10; n += 1) for (let k = 1; k <= n; k += 1) {
    const c = crash(n, k);
    assert.equal(c.chain.calls, n + k);
    assert.equal(c.graph.calls, n + 1);
    assert.equal(c.chain.finishedAgain, k - 1);
  }
});

test('names: Program 2 names for three steps when asked, s1 to sn otherwise', () => {
  assert.deepEqual(stepNames(3, true), ['research', 'draft', 'publish']);
  assert.deepEqual(stepNames(3), ['s1', 's2', 's3']);
  assert.deepEqual(stepNames(4, true), ['s1', 's2', 's3', 's4']);
});
