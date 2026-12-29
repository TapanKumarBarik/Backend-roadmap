import test from 'node:test';
import assert from 'node:assert/strict';
import { pyFixed } from './genaiPromptFormat.js';
import { LESSON_GATE, PRINTED_1, PRINTED_2, gated, perStage, plain, pruned, simulate, transcript, transcriptClosed } from './genaiPromptChain.js';

// Expected values are what lesson 10 printed: Program 1 (40,000 simulated runs per cell, seed 0) and Program 2, checked against a run of the lesson's own programs.

const pct = (x) => pyFixed(100 * x, 1);

test('Program 1: p = 0.95 and p = 0.90 without a gate, simulated and p^k, equal the printed cells for k = 1, 2, 4, 6, 8', () => {
  for (const row of PRINTED_1) {
    assert.equal(pct(simulate(row.k, 0.95).success), row.a.toFixed(1), `0.95 simulated, k=${row.k}`);
    assert.equal(pct(plain(row.k, 0.95)), row.ak.toFixed(1), `0.95^k, k=${row.k}`);
    assert.equal(pct(simulate(row.k, 0.9).success), row.b.toFixed(1), `0.90 simulated, k=${row.k}`);
    assert.equal(pct(plain(row.k, 0.9)), row.bk.toFixed(1), `0.90^k, k=${row.k}`);
  }
});

test('Program 1: the gated chain (p 0.90, d 0.9, R 2) simulated, its formula and the mean calls equal the printed cells', () => {
  const { p, d, r } = LESSON_GATE;
  for (const row of PRINTED_1) {
    const sim = simulate(row.k, p, d, r);
    assert.equal(pct(sim.success), row.gated.toFixed(1), `gated simulated, k=${row.k}`);
    assert.equal(pct(gated(row.k, p, d, r)), row.formula.toFixed(1), `gated formula, k=${row.k}`);
    assert.equal(sim.calls.toFixed(2), row.calls.toFixed(2), `calls, k=${row.k}`);
  }
});

test('the sentences of the worked example: 0.9^8 = 0.430, 0.95^8 = 0.663, one gated stage is 0.988 and eight of them 0.910, at 8.42 calls', () => {
  assert.equal(plain(8, 0.9).toFixed(3), '0.430');
  assert.equal(plain(8, 0.95).toFixed(3), '0.663');
  assert.equal(perStage(0.9, 0.9, 2).toFixed(3), '0.988');
  assert.equal(gated(8, 0.9, 0.9, 2).toFixed(3), '0.910');
  assert.equal(simulate(8, 0.9, 0.9, 2).calls.toFixed(2), '8.42');
});

test('a gate that never notices (d = 0) leaves p^k, and a gate with no retries (R = 0) too', () => {
  assert.equal(perStage(0.9, 0, 5), 0.9);
  assert.equal(perStage(0.9, 0.9, 0), 0.9);
  assert.equal(gated(8, 0.9, 0, 2), plain(8, 0.9));
});

test('Program 2: the transcript and pruned sums equal the printed table, and the closed form for k = 8 is 11,600', () => {
  for (const row of PRINTED_2) {
    assert.equal(transcript(row.k), row.t, `transcript, k=${row.k}`);
    assert.equal(pruned(row.k), row.p, `pruned, k=${row.k}`);
    assert.equal((transcript(row.k) / pruned(row.k)).toFixed(2), row.ratio.toFixed(2), `ratio, k=${row.k}`);
  }
  assert.equal(transcriptClosed(8), 11600);
  for (let k = 1; k <= 12; k += 1) assert.equal(transcriptClosed(k), transcript(k), `closed form, k=${k}`);
});

test('settings the lesson did not print still equal a run of the lesson\'s own run_chain in Python (seed 0, 40,000 runs): success and mean calls', () => {
  const cases = [[8, 0.9, 0, 0, 0.429325, 5.677], [3, 0.7, 0.5, 1, 0.519625, 2.81655], [10, 0.5, 1, 4, 0.7273, 16.836775]];
  for (const [k, p, d, r, success, calls] of cases) {
    const s = simulate(k, p, d, r);
    assert.equal(s.success, success, `success k=${k} p=${p} d=${d} R=${r}`);
    assert.equal(s.calls, calls, `calls k=${k} p=${p} d=${d} R=${r}`);
  }
});
