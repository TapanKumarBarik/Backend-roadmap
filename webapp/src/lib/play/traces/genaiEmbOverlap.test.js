import test from 'node:test';
import assert from 'node:assert/strict';
import { ANSWERS, N, OVERLAPS, WINDOW, cost, firstCut, holder, survives, windows } from './genaiEmbOverlap.js';

// Expected values are what lesson 08 printed: the table of Section 4 (document of 2,000 tokens, windows of 64), the worked example of Section 3 and the two lines under the table.

test('Section 4 table: chunks and inflation for O = 0, 8, 16, 32, 48 are 32, 36, 42, 62, 122 and 1.00, 1.14, 1.33, 2.00, 4.00', () => {
  const rows = OVERLAPS.map((O) => cost(N, WINDOW, O));
  assert.deepEqual(rows.map((r) => r.chunks), [32, 36, 42, 62, 122]);
  assert.deepEqual(rows.map((r) => r.stride), [64, 56, 48, 32, 16]);
  assert.deepEqual(rows.map((r) => r.inflation.toFixed(2)), ['1.00', '1.14', '1.33', '2.00', '4.00']);
});

test('Section 4 table: the survival of answers of 16, 33, 48 and 64 tokens, row by row', () => {
  const printed = [
    [0.766, 0.504, 0.270, 0.016],
    [0.877, 0.573, 0.305, 0.018],
    [1.000, 0.667, 0.357, 0.021],
    [1.000, 1.000, 0.531, 0.031],
    [1.000, 1.000, 1.000, 0.063]
  ];
  OVERLAPS.forEach((O, i) => assert.deepEqual(ANSWERS.map((L) => Number(survives(N, WINDOW, O, L).toFixed(3))), printed[i], `O = ${O}`));
});

test('Section 3: with O = 16 there are 42 chunks (1 + ceil((2000 - 64) / 48)), the 16-token answer always survives, 33 tokens survive 66.7 percent, and 50.4 percent with no overlap', () => {
  assert.equal(windows(N, 64, 16).length, 1 + Math.ceil((2000 - 64) / 48));
  assert.equal(survives(N, 64, 16, 16), 1);
  assert.equal((survives(N, 64, 16, 33) * 100).toFixed(1), '66.7');
  assert.equal((survives(N, 64, 0, 33) * 100).toFixed(1), '50.4');
  assert.equal((survives(N, 64, 0, 16) * 100).toFixed(1), '76.6');
});

test('Section 3: making a 33-token answer safe takes O = 32 and doubles the index', () => {
  assert.equal(survives(N, 64, 32, 33), 1);
  assert.equal(cost(N, 64, 32).inflation, 2);
});

test('the rule: every L up to O + 1 survives at every position, and the smallest length that can be cut is O + 2 (2, 10, 18, 34 for O = 0, 8, 16, 32)', () => {
  for (let O = 0; O < 60; O += 4) for (let L = 1; L <= Math.min(O + 1, 64); L += 1) assert.equal(survives(N, 64, O, L), 1, `O = ${O}, L = ${L}`);
  assert.deepEqual([0, 8, 16, 32].map((O) => firstCut(N, 64, O)), [2, 10, 18, 34]);
});

test('windows are [start, end): the first covers 0 to 64, the next starts one stride on, and the last one is cut at the end of the document', () => {
  const ws = windows(N, 64, 16);
  assert.deepEqual(ws.slice(0, 2), [[0, 64], [48, 112]]);
  assert.equal(ws.at(-1)[1], N);
});

test('holder finds the first window holding the answer whole, and -1 when it is cut', () => {
  const ws = windows(N, 64, 16);
  assert.equal(holder(ws, 0, 33), 0);
  assert.equal(holder(ws, 50, 16), 1);
  assert.equal(holder(ws, 40, 16), 0);
  assert.equal(holder(ws, 40, 33), -1);
});

test('the rule L <= O + 1 also holds for other windows than the lesson\'s 64 (what the piece\'s sliders allow), and O + 2 can already be cut', () => {
  for (const W of [16, 40, 128]) {
    for (const O of [0, Math.floor((W - 16) / 2), W - 16]) {
      assert.equal(survives(N, W, O, Math.min(O + 1, W)), 1, `W = ${W}, O = ${O}`);
      if (O + 2 <= W) assert.ok(survives(N, W, O, O + 2) < 1, `W = ${W}, O = ${O}`);
    }
  }
});
