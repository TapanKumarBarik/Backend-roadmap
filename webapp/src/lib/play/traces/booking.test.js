import test from 'node:test';
import assert from 'node:assert/strict';
import { scheduleTrace } from './booking.js';

test('finish order keeps touching sessions, skips E and preserves earlier frames', () => {
  const frames = scheduleTrace(true);
  assert.deepEqual(frames.map((f) => f.free), [0, 3, 3, 5, 7, 7]);
  assert.deepEqual(frames[1].kept, ['B']);
  assert.deepEqual(frames.at(-1).kept, ['B', 'C', 'D']);
  assert.equal(frames.at(-1).fee, 120);
});

test('start order takes the long, high-fee job instead', () => {
  const last = scheduleTrace(false).at(-1);
  assert.deepEqual(last.kept, ['A']);
  assert.equal(last.fee, 200);
});
