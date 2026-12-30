import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, IDS, KS, TOKENS, budget, counts, extremes, ratios, tokensAt } from './genaiMaShapes.js';
import { pyFixed } from './genaiPromptFormat.js';

// Expected values: the Worked Example of lesson 14 and what Programs 1 and 2 printed (copied from the lesson text).

const col = (k, f) => IDS.map((id) => f(counts(id, k)));

test('the worked example: calls at k = 4 are 5, 4, 5, 6, 9, 8, 4 and at k = 8 are 9, 8, 9, 10, 17, 16, 8', () => {
  assert.deepEqual(col(4, (c) => c.calls), [5, 4, 5, 6, 9, 8, 4]);
  assert.deepEqual(col(8, (c) => c.calls), [9, 8, 9, 10, 17, 16, 8]);
});

test('Program 1 at k = 8: the levels, so only fan-out (2) and orchestrator-workers (3) do not grow with k', () => {
  assert.deepEqual(col(8, (c) => c.levels), [9, 8, 2, 3, 17, 16, 8]);
  assert.deepEqual(col(32, (c) => c.levels), [33, 32, 2, 3, 65, 64, 32]);
});

test('Program 1: six turns of a chat, to compare with lesson 12: 6 calls for the swarm and 12 for the group chat with a selector', () => {
  assert.equal(counts('swarm', 6).calls, 6);
  assert.equal(counts('groupchat', 6).calls, 12);
});

test('Program 2 at k = 8, 2 s a call, p = 0.99 and 0.95, and 90 percent overall', () => {
  assert.deepEqual(DEFAULTS, { k: 8, seconds: 2, p1: 0.99, p2: 0.95, target: 0.9 });
  const rows = IDS.map((id) => budget(id, 8));
  assert.deepEqual(rows.map((r) => pyFixed(r.seconds, 1)), ['18.0', '16.0', '4.0', '6.0', '34.0', '32.0', '16.0']);
  assert.deepEqual(rows.map((r) => pyFixed(r.ok1, 3)), ['0.914', '0.923', '0.914', '0.904', '0.843', '0.851', '0.923']);
  assert.deepEqual(rows.map((r) => pyFixed(r.ok2, 3)), ['0.630', '0.663', '0.630', '0.599', '0.418', '0.440', '0.663']);
  assert.deepEqual(rows.map((r) => pyFixed(r.needed, 4)), ['0.9884', '0.9869', '0.9884', '0.9895', '0.9938', '0.9934', '0.9869']);
});

test('Program 2: another setting moves the numbers (5 s a call, p = 0.9)', () => {
  const r = budget('fanout', 8, { seconds: 5, p1: 0.9 });
  assert.equal(r.seconds, 10);
  assert.equal(pyFixed(r.ok1, 3), pyFixed(0.9 ** 9, 3));
});

test('Program 1: prompt tokens at k = 2, 4, 8, 16, 32 and the ratios as k doubles', () => {
  assert.deepEqual(KS, [2, 4, 8, 16, 32]);
  assert.deepEqual(IDS.map((id) => tokensAt(id, 8)), [856, 633, 479, 582, 1531, 1978, 729]);
  assert.deepEqual(TOKENS.groupchat, [196, 590, 1978, 7154, 27106]);
  assert.equal(tokensAt('fanout', 3), null);
  const fmt = (id) => ratios(id).map((r) => pyFixed(r, 2));
  assert.deepEqual(fmt('single'), ['2.23', '2.71', '3.16', '3.50']);
  assert.deepEqual(fmt('pipeline'), ['3.00', '3.35', '3.62', '3.79']);
  assert.deepEqual(fmt('fanout'), ['1.78', '1.88', '1.94', '1.97']);
  assert.deepEqual(fmt('orchestrator'), ['1.68', '1.81', '1.89', '1.94']);
  assert.deepEqual(fmt('supervisor'), ['2.48', '2.93', '3.32', '3.61']);
  assert.deepEqual(fmt('groupchat'), ['3.01', '3.35', '3.62', '3.79']);
  assert.deepEqual(fmt('swarm'), ['2.72', '3.08', '3.40', '3.65']);
});

test('the reading: at k = 8 fan-out used 479 tokens in 2 levels and the supervisor 1,531 in 17; the group chat is about four times the fan-out, and at k = 32 about fifteen times', () => {
  assert.equal(Math.round((tokensAt('groupchat', 8) / tokensAt('fanout', 8)) * 10) / 10, 4.1);
  assert.equal(Math.round(tokensAt('groupchat', 32) / tokensAt('fanout', 32)), 15);
  assert.deepEqual(extremes(8), { fewest: ['fanout'], most: ['supervisor'], lo: 2, hi: 17 });
  assert.deepEqual(extremes(1).fewest, ['pipeline', 'swarm']);
});
