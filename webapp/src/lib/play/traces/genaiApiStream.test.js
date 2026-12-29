import test from 'node:test';
import assert from 'node:assert/strict';
import { BYTE_ROWS, PREFILL, TIMING_ROWS, timing, timingLine, wire, wireLine } from './genaiApiStream.js';

// Expected lines are what Section 3 of lesson 03 printed (and what running its program here printed).
const TIMING = [
  '     50      20/s           2.80 s               0.35 s                2.80 s',
  '     50      80/s           0.93 s               0.31 s                0.93 s',
  '    200      20/s          10.30 s               0.35 s               10.30 s',
  '    200      80/s           2.80 s               0.31 s                2.80 s',
  '    800      20/s          40.30 s               0.35 s               40.30 s',
  '    800      80/s          10.30 s               0.31 s               10.30 s'
];
const BYTES = [
  '  50 tokens: streamed   7290 bytes, one response   343 bytes, ratio 21.3x (146 bytes per token)',
  ' 200 tokens: streamed  29290 bytes, one response  1043 bytes, ratio 28.1x (146 bytes per token)',
  ' 800 tokens: streamed 117490 bytes, one response  4043 bytes, ratio 29.1x (147 bytes per token)'
];

test('the six timing rows of the lesson are reproduced character for character', () => {
  assert.equal(PREFILL, 0.3);
  assert.equal(TIMING_ROWS.length, 6);
  TIMING_ROWS.forEach(([n, r], i) => assert.equal(timingLine(n, r), TIMING[i]));
});

test('the three byte rows are reproduced character for character: 7,290 / 343, 29,290 / 1,043 and 117,490 / 4,043 bytes', () => {
  assert.deepEqual(BYTE_ROWS, [50, 200, 800]);
  BYTE_ROWS.forEach((n, i) => assert.equal(wireLine(n), BYTES[i]));
  assert.deepEqual([50, 200, 800].map((n) => [wire(n).streamed, wire(n).one]), [[7290, 343], [29290, 1043], [117490, 4043]]);
});

test('streaming changes the first token and never the end: 200 tokens at 20 per second wait 10.30 s without and 0.35 s with', () => {
  const t = timing(200, 20);
  assert.equal(t.total.toFixed(2), '10.30');
  assert.equal(t.first.toFixed(2), '0.35');
  for (const [n, r] of TIMING_ROWS) assert.equal(timing(n, r).total, PREFILL + n / r, 'the whole answer arrives at the same time either way');
});

test('the short fast answer gains little: 50 tokens at 80 per second fall only from 0.93 s to 0.31 s', () => {
  const t = timing(50, 80);
  assert.deepEqual([t.total.toFixed(2), t.first.toFixed(2)], ['0.93', '0.31']);
});

test('a different prefill moves both waits and keeps the gap between them: 0 s of prefill at 200 tokens and 20 per second is 10.00 s and 0.05 s', () => {
  const t = timing(200, 20, 0);
  assert.deepEqual([t.total.toFixed(2), t.first.toFixed(2)], ['10.00', '0.05']);
});
