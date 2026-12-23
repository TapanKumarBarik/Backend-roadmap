import test from 'node:test';
import assert from 'node:assert/strict';
import { DESIGNS, FIXED_DESIGNS, callsCost, layerTable, loop, policy } from './genaiStackLoad.js';

// The expected numbers are the ones printed in lesson 11 (Section 3 and the lab), and, for the expected waiting time (the lesson prints none), a Python recursion over the
// attempts that does not use the closed sum of the code under test.
const near = (a, b, eps = 5e-7) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`);

test('step 1: four passages make a 1,450-token prompt, 5.703 s in all, $0.00245, and the model call is 96.4% of the time', () => {
  const t = layerTable();
  assert.equal(t.inTokens, 1450);
  near(t.totalSeconds, 5.703, 1e-9);
  near(t.totalDollars, 0.00245, 1e-12);
  assert.equal(Math.round(t.modelShare * 1000) / 10, 96.4);
  assert.equal(t.modelMoneyShare, 1, 'the model is all of the money in the sketch');
  assert.deepEqual(t.layers.map((l) => [l.id, l.layer, Math.round(l.seconds * 1000) / 1000]), [['gateway', 2, 0.002], ['retrieval', 4, 0.08], ['prompt', 3, 0.001], ['model', 1, 5.5], ['guardrail', 7, 0.12]]);
  assert.deepEqual(t.layers.map((l) => Math.round(l.share * 1000) / 10), [0, 1.4, 0, 96.4, 2.1]);
});

test('change one thing: eight passages make the prompt 2,450 tokens and the cost $0.00345 (41% more) and the time stays 5.703 s', () => {
  const t = layerTable({ passages: 8 });
  assert.equal(t.inTokens, 2450);
  near(t.totalDollars, 0.00345, 1e-12);
  near(t.totalSeconds, 5.703, 1e-9);
  assert.equal(Math.round((t.totalDollars / layerTable().totalDollars - 1) * 100), 41);
});

test('expected calls per request: the lesson table for p = 0.01, 0.10, 0.50, 1.00 and R = 0 to 3', () => {
  const printed = { 0.01: [1.0, 1.01, 1.01, 1.01], 0.1: [1.0, 1.1, 1.11, 1.111], 0.5: [1.0, 1.5, 1.75, 1.875], 1: [1.0, 2.0, 3.0, 4.0] };
  for (const [p, row] of Object.entries(printed)) row.forEach((x, r) => assert.equal(policy({ p: Number(p), retries: r }).expectedCalls.toFixed(3), x.toFixed(3), `p ${p}, R ${r}`)); // the lesson prints three decimals
  assert.equal(policy({ p: 0.1, retries: 2 }).expectedCalls.toFixed(3), '1.110');
  assert.equal(policy({ p: 0.5, retries: 3 }).expectedCalls.toFixed(3), '1.875');
  assert.equal(policy({ p: 1, retries: 3 }).expectedCalls, 4, 'the provider is down: every request sends R + 1 calls');
});

test('worst-case wait with a 3.0 s timeout and a doubling 0.5 s backoff: 3.5, 7.5, 15.0, 25.0 and 37.5 s for the five designs', () => {
  assert.deepEqual(DESIGNS.map(([providers, retries]) => policy({ providers, retries }).worstWait), [3.5, 7.5, 15.0, 25.0, 37.5]);
});

test('cache: a hit rate of 0, 10, 30 and 50% takes $3.20 per 1,000 requests to $3.20, $2.88, $2.24, $1.60 (no failures, so one call per miss)', () => {
  [[0, 3.2], [0.1, 2.88], [0.3, 2.24], [0.5, 1.6]].forEach(([hit, per1000]) => {
    const r = policy({ p: 0, retries: 0, hit });
    near(r.dollarsPer1000, per1000, 1e-9);
    near(r.dollarsPerRequest, per1000 / 1000, 1e-12);
  });
  const r = policy({ p: 0.5, retries: 3, hit: 0.5 });
  near(r.expectedCallsWithCache, 1.875 / 2);
  assert.equal(r.worstWait, 3.5 + 4 + 5 + 7, 'the worst case is the one of a miss');
});

test('expected waiting time (a failed attempt runs to its timeout) agrees with a Python recursion over the attempts', () => {
  const cases = [[0.1, 1, 2, 2.393], [0.5, 2, 1, 5.3125], [1.0, 1, 1, 7.5], [1.0, 3, 2, 37.5], [0.0, 2, 2, 2.0], [0.25, 3, 2, 3.22221]];
  cases.forEach(([p, providers, retries, wait]) => near(policy({ p, providers, retries }).expectedWait, wait, 5e-6));
  assert.equal(policy({ p: 1, providers: 3, retries: 2 }).expectedWait, policy({ p: 1, providers: 3, retries: 2 }).worstWait, 'when every attempt fails the expected wait is the worst case');
});

test('with fallback providers the request only fails when every attempt of the chain failed: p to the number of attempts', () => {
  near(policy({ p: 0.5, providers: 2, retries: 1 }).allFail, 0.0625, 1e-12);
  assert.equal(policy({ p: 0.5, providers: 2, retries: 1 }).attempts, 4);
  near(policy({ p: 0.5, providers: 2, retries: 1 }).expectedCalls, 1 + 0.5 + 0.25 + 0.125, 1e-12);
});

test('the review loop: 3 rounds = 9 calls, $0.0288, 18 s, $28.80 a day; 10 rounds = 30 calls, $0.096, 60 s; 85 rounds = 255 calls, $0.816, 510 s, $816 a day; 28.3 times the capped loop', () => {
  assert.deepEqual([3, 10, 85].map((n) => loop(n).calls), [9, 30, 255]);
  near(loop(3).dollars, 0.0288, 1e-12);
  near(loop(10).dollars, 0.096, 1e-12);
  near(loop(85).dollars, 0.816, 1e-12);
  assert.deepEqual([3, 10, 85].map((n) => loop(n).seconds), [18, 60, 510]);
  near(loop(3).perDay, 28.8, 1e-9);
  near(loop(85).perDay, 816, 1e-9);
  near(loop(1).perCall, 0.0032, 1e-12);
  assert.equal(loop(85).timesThreeRounds.toFixed(1), '28.3');
});

test('the first four designs of the lesson table: 1, 1, 2 and 3 calls cost $0.0032, $0.0032, $0.0064, $0.0096, wait 2, 2, 4 and 6 s and cost $3.20, $3.20, $6.40, $9.60 a day', () => {
  const rows = FIXED_DESIGNS.map(([, calls]) => callsCost(calls));
  assert.deepEqual(rows.map((r) => r.calls), [1, 1, 2, 3]);
  assert.deepEqual(rows.map((r) => Math.round(r.dollars * 1e4) / 1e4), [0.0032, 0.0032, 0.0064, 0.0096]);
  assert.deepEqual(rows.map((r) => r.seconds), [2, 2, 4, 6]);
  assert.deepEqual(rows.map((r) => Math.round(r.perDay * 100) / 100), [3.2, 3.2, 6.4, 9.6]);
});
