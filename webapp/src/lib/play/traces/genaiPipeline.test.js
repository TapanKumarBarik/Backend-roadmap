import test from 'node:test';
import assert from 'node:assert/strict';
import { bubble, bubbleOfIdeal, microBatchesFor, rows, simulate, text } from './genaiPipeline.js';

// The expected text is what pipeline_sim.py (lesson 11, Program A) printed, and the picture of 1F1B in section 1.

test('GPipe, p = 4, m = 4: 21 ticks, ideal 12, idle 0.4286, held 4, and the four timelines of the lesson', () => {
  const r = simulate(4, 4, 'gpipe');
  assert.deepEqual([r.makespan, r.ideal, r.idle.toFixed(4), r.held], [21, 12, '0.4286', 4]);
  assert.deepEqual(text(r), ['0123.........aabbccdd', '.0123......aabbccdd..', '..0123...aabbccdd....', '...0123aabbccdd......']);
  assert.equal(bubble(4, 4).toFixed(4), '0.4286');
  const dots = rows(r).flat().filter((c) => c === null).length;
  assert.equal(dots, 36, '36 of the 84 stage-ticks are idle: 3/7');
  assert.equal(r.p * r.makespan, 84);
});

test('1F1B, p = 4, m = 8: 33 ticks, idle 0.2727, held 4; GPipe on the same m holds 8 and idles the same', () => {
  const r = simulate(4, 8, '1f1b');
  assert.deepEqual([r.makespan, r.idle.toFixed(4), r.held], [33, '0.2727', 4]);
  assert.deepEqual(text(r), ['0123......aa4bb5cc6dd7ee.ff.gg.hh', '.012....aa3bb4cc5dd6ee7ff.gg.hh..', '..01..aa2bb3cc4dd5ee6ff7gg.hh....', '...0aa1bb2cc3dd4ee5ff6gg7hh......']);
  const g = simulate(4, 8, 'gpipe');
  assert.deepEqual([g.makespan, g.idle.toFixed(4), g.held], [33, '0.2727', 8]);
});

test('the table of the lesson: (p - 1) / (m + p - 1), the simulation and (p - 1) / m for p = 4 and 8', () => {
  const printed = [[4, 1, '0.7500', '3.0000'], [4, 4, '0.4286', '0.7500'], [4, 16, '0.1579', '0.1875'], [4, 64, '0.0448', '0.0469'], [8, 1, '0.8750', '7.0000'], [8, 4, '0.6364', '1.7500'], [8, 16, '0.3043', '0.4375'], [8, 64, '0.0986', '0.1094']];
  for (const [p, m, formula, ofIdeal] of printed) {
    assert.equal(bubble(p, m).toFixed(4), formula, `p ${p} m ${m}`);
    assert.equal(simulate(p, m, 'gpipe').idle.toFixed(4), formula);
    assert.equal(bubbleOfIdeal(p, m).toFixed(4), ofIdeal);
  }
});

test('the simulation equals the formula over the 84 combinations of the lesson, to 5.6e-17', () => {
  let worst = 0;
  let checked = 0;
  for (const p of [2, 4, 8, 16]) for (const m of [1, 4, 8, 16, 32, 64, 128]) for (const [tF, tB] of [[1, 2], [1, 1], [2, 3]]) {
    worst = Math.max(worst, Math.abs(simulate(p, m, 'gpipe', tF, tB).idle - bubble(p, m)));
    checked += 1;
  }
  assert.equal(checked, 84);
  assert.equal(worst.toExponential(1), '5.6e-17');
});

test('micro-batches for under 5% idle: 58 at p = 4, 134 at p = 8, 286 at p = 16; the worked example p = 4, m = 16 is 3/19 = 0.1579', () => {
  assert.deepEqual([4, 8, 16].map((p) => microBatchesFor(p)), [58, 134, 286]);
  assert.equal(bubble(4, 16).toFixed(4), '0.1579');
});

test('1F1B never holds more than p micro-batches, GPipe holds all m; both idle the same share; one micro-batch idles (p - 1) / p', () => {
  for (const p of [2, 3, 4, 8]) for (const m of [1, 2, 5, 16, 32]) {
    const a = simulate(p, m, '1f1b');
    const g = simulate(p, m, 'gpipe');
    assert.ok(a.held <= p && a.held === Math.min(p, m), `1f1b p ${p} m ${m} held ${a.held}`);
    assert.equal(g.held, m);
    assert.ok(Math.abs(a.idle - g.idle) < 1e-12 && Math.abs(a.idle - bubble(p, m)) < 1e-12);
  }
  assert.equal(simulate(4, 1, 'gpipe').idle, 0.75);
  assert.equal(simulate(1, 5, 'gpipe').idle, 0);
});

test('forward digits and backward letters: micro-batch 10 shows as 0 and as k; every stage runs each micro-batch once forward and once backward', () => {
  const r = simulate(2, 12, 'gpipe');
  const cells = rows(r)[0];
  assert.equal(cells.filter((c) => c && c.op === 'F').length, 12);
  assert.equal(cells.filter((c) => c && c.op === 'B').length, 24);
  assert.equal(text(r)[0].slice(0, 12), '012345678901');
  assert.ok(text(r)[0].includes('kk'));
});
