import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LIMIT, LIMIT, REPLY, run } from './genaiMaPingPong.js';

// The expected values are what lesson 03's Program 3 printed (copied from the lesson text): the naive run's counts and its last five node runs, and the guarded run's eight log lines.

test('the naive supervisor: 25 node runs, 13 supervisor decisions, 6 billing, 6 compliance, and the last five are supervisor, billing, supervisor, compliance, supervisor', () => {
  const r = run('naive');
  assert.equal(LIMIT, 25);
  assert.equal(r.steps.length, 25);
  assert.equal(r.status, 'limit');
  assert.deepEqual([r.counts.supervisor, r.counts.billing, r.counts.compliance], [13, 6, 6]);
  assert.deepEqual(r.lastFive, ['supervisor', 'billing', 'supervisor', 'compliance', 'supervisor']);
  assert.deepEqual(r.steps.slice(0, 6).map((s) => s.line), ['supervisor: start with billing', 'billing ran', 'supervisor: route to compliance', 'compliance ran', 'supervisor: route to billing', 'billing ran']);
});

test('the guarded supervisor: 8 node runs, the lesson\'s log line for line', () => {
  const r = run('guarded');
  assert.equal(r.status, 'escalated');
  assert.deepEqual(r.steps.map((s) => s.line), [
    'supervisor: start with billing',
    'billing ran',
    'supervisor: route to compliance',
    'compliance ran',
    'supervisor: route to billing',
    'billing ran',
    'supervisor: no progress (compliance again with the same input), escalate',
    'escalated to a human with the full trace'
  ]);
  assert.equal(r.steps.length, 8);
});

test('the guard counts the pair, not the worker: billing is asked twice and that is fine, the same pair twice is the trip', () => {
  const r = run('guarded');
  assert.deepEqual(r.steps[2].seen, [{ pair: 'compliance | needs compliance sign-off', count: 1 }]);
  assert.deepEqual(r.steps[4].seen.map((x) => x.count), [1, 1]);
  assert.equal(r.steps[4].seen[1].pair, 'billing | needs billing figures first');
  assert.equal(r.steps[6].tripped, 'compliance | needs compliance sign-off');
  assert.deepEqual(r.steps[6].seen.map((x) => x.count), [2, 1]);
  assert.equal(r.steps.filter((s) => s.node === 'billing').length, 2, 'billing ran twice and that was allowed');
});

test('the workers answer the same way every time, and the default limit of the installed langgraph is about 400 times the run\'s 25', () => {
  assert.deepEqual(REPLY, { billing: 'needs compliance sign-off', compliance: 'needs billing figures first' });
  assert.equal(DEFAULT_LIMIT, 10007);
  assert.equal(Math.round(DEFAULT_LIMIT / LIMIT), 400);
  assert.ok(run('naive').steps.filter((s) => s.node !== 'supervisor').every((s) => s.answer === REPLY[s.node]));
});
