import test from 'node:test';
import assert from 'node:assert/strict';
import { CHECKS, DEFAULTS, NEED_HANDOFFS, NEED_STAGES, RECORDED_SIMULATION, chainSuccess, describe, neededStage, stageWithCheck } from './genaiMaChain.js';

// The expected values are what lesson 00's Program 2 printed (copied from the lesson text): the closed-form column, the "how good must each specialist be" table and the check table.
const four = (x) => x.toFixed(4);

test('the closed-form column for p = 0.92, c = 0.95', () => {
  assert.deepEqual(DEFAULTS, { p: 0.92, c: 0.95, n: 5, single: 0.8 });
  const printed = { 1: '0.9200', 2: '0.8041', 3: '0.7028', 5: '0.5368', 8: '0.3584' };
  for (const [n, text] of Object.entries(printed)) assert.equal(four(chainSuccess(0.92, 0.95, Number(n))), text, `${n} stages`);
});

test('the worked example: five specialists at 0.92 and four handoffs at 0.95 work 0.537 of the time, so one agent at 0.80 is better', () => {
  const d = describe(DEFAULTS);
  assert.equal(d.chain.toFixed(3), '0.537');
  assert.equal(d.beatsSingle, false);
  assert.equal(describe({ ...DEFAULTS, n: 1 }).chain, 0.92);
});

test('the lesson\'s simulation is recorded as printed and the closed form agrees with it to about 0.001', () => {
  for (const [n, sim] of Object.entries(RECORDED_SIMULATION)) assert.ok(Math.abs(chainSuccess(0.92, 0.95, Number(n)) - sim) < 0.0011, `${n} stages`);
  assert.equal(RECORDED_SIMULATION[5], 0.5376);
});

test('how good must each specialist be to match one agent at 0.80: the lesson\'s table, with its impossible cells', () => {
  const printed = {
    2: ['0.8944', '0.9035', '0.9177', '0.9428'],
    3: ['0.9283', '0.9409', '0.9606', '0.9959'],
    5: ['0.9564', '0.9719', '0.9964', 'impossible'],
    8: ['0.9725', '0.9898', 'impossible', 'impossible']
  };
  const d = describe(DEFAULTS);
  assert.deepEqual(d.need.map((r) => r.n), NEED_STAGES);
  for (const row of d.need) assert.deepEqual(row.cells.map((x) => (x.need === null ? 'impossible' : four(x.need))), printed[row.n], `${row.n} stages`);
  assert.deepEqual(NEED_HANDOFFS, [1, 0.98, 0.95, 0.9]);
  // the reason the lesson gives for the impossible cell at eight stages and c = 0.95: 0.95^7 is already 0.698
  assert.equal((0.95 ** 7).toFixed(3), '0.698');
  assert.equal(neededStage(0.8, 0.95, 8), null);
});

test('what a check and one retry buys: the lesson\'s three rows', () => {
  assert.deepEqual(CHECKS, [0, 0.5, 0.9]);
  const printed = [['0.9200', '0.5368'], ['0.9568', '0.6531'], ['0.9862', '0.7600']];
  const d = describe(DEFAULTS);
  d.checks.forEach((row, i) => { assert.equal(four(row.stage), printed[i][0]); assert.equal(four(row.chain), printed[i][1]); });
  assert.equal(stageWithCheck(0.92, 0), 0.92);
});

test('the ceiling a perfect set of specialists cannot rise above is c^(n-1)', () => {
  const d = describe({ p: 1, c: 0.95, n: 8, single: 0.8 });
  assert.equal(d.chain, 0.95 ** 7);
  assert.equal(d.ceiling, 0.95 ** 7);
});
