import test from 'node:test';
import assert from 'node:assert/strict';
import { PRINTED, costToReach, costWith, formula, printedTable, simulate } from './genaiLcRepair.js';

// Every expected value is a row of Program 6 of lesson 04 (cascade.py), formula and simulation (n = 200,000, seed 0), pasted from its run. The simulation is CPython's random.Random in JavaScript.

test('the formula column of all twelve rows is the lesson\'s, to the digits it printed', () => {
  for (const [p, r, fc, , ff] of PRINTED) {
    const f = formula(p, r);
    assert.equal(f.calls.toFixed(3), fc, `p ${p} r ${r} calls`);
    assert.equal(f.fail.toFixed(4), ff, `p ${p} r ${r} fail`);
  }
});

test('the simulated column of all twelve rows is the lesson\'s too: the same seed gives the same draws', () => {
  assert.deepEqual(printedTable().map((row) => row.slice(2)), PRINTED.map((row) => row.slice(2)));
});

test('the lesson\'s readings: one repair at 0.95 gives 1.05 calls and cuts failures from 5% to 0.25%; five repairs at 0.35 average 2.64 calls and still fail 7.5%', () => {
  assert.equal(formula(0.95, 0).fail.toFixed(4), '0.0500');
  assert.equal(formula(0.95, 1).calls.toFixed(2), '1.05');
  assert.equal(formula(0.95, 1).fail.toFixed(4), '0.0025');
  assert.equal(formula(0.35, 5).calls.toFixed(2), '2.64');
  assert.equal((formula(0.35, 5).fail * 100).toFixed(1), '7.5');
});

test('a repair call has to cost about 1.8 first calls for 0.35 with five repairs to reach 4, as the lesson says; with equal costs it is 2.64', () => {
  assert.equal(costToReach(0.35, 5, 4).toFixed(1), '1.8');
  assert.equal(costWith(0.35, 5, 1).toFixed(3), '2.642');
  assert.equal(costWith(0.35, 5, costToReach(0.35, 5, 4)).toFixed(6), '4.000000');
  assert.equal(costToReach(0.95, 0, 4), Infinity);
});

test('with no repairs allowed a request is one call and fails with chance 1 - p', () => {
  assert.deepEqual(formula(0.6, 0), { calls: 1, fail: 1 - 0.6 });
  assert.equal(simulate(0.6, 0).calls, 1);
});

test('the simulation is deterministic: the same inputs give the same numbers', () => {
  assert.deepEqual(simulate(0.35, 2, 5000), simulate(0.35, 2, 5000));
});

test('a repair call that costs 1.8 first calls, at 0.35 with five repairs, makes the expected cost 3.955 (the slider of the piece)', () => {
  assert.equal(costWith(0.35, 5, 1.8).toFixed(3), '3.955');
});
