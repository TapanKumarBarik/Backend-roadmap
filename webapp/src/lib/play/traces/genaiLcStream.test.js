import test from 'node:test';
import assert from 'node:assert/strict';
import { VARIANTS, emitted, firstAt, received, schedule, shown, timeOf } from './genaiLcStream.js';

// Expected values are Program 2 of lesson 05: chunk counts 11, 1, 11, 10 and the measured first-chunk and total times (66/521, 506/507, 51/506, 507/507 ms), pasted from its run.
// The schedule is the ideal one of the lesson's diagram: ten chunks 50 ms apart, so about 50 ms to the first chunk when the stream flows and about 500 ms when a step buffers.

const byId = Object.fromEntries(VARIANTS.map((v) => [v.id, v]));

test('the chunk counts are the ones the lesson printed: 11, 1, 11 and 10', () => {
  assert.deepEqual(VARIANTS.map((v) => v.chunks), [11, 1, 11, 10]);
  for (const v of VARIANTS) assert.equal(schedule(v).length, v.chunks, v.id);
});

test('the lesson\'s measured times are kept as a recorded run', () => {
  assert.deepEqual(VARIANTS.map((v) => [v.recorded.first, v.recorded.total]), [[66, 521], [506, 507], [51, 506], [507, 507]]);
});

test('a flowing stream gives its first chunk at 50 ms and a buffering step at 500 ms (the lesson\'s "about 50 ms" and "about 500 ms")', () => {
  assert.deepEqual(VARIANTS.map(firstAt), [50, 500, 50, 500]);
});

test('ten words 50 ms apart, then an empty closing chunk: eleven chunks for a stream that flows', () => {
  const s = schedule('parser');
  assert.deepEqual(s.slice(0, 3), [{ t: 50, text: 'w0 ' }, { t: 100, text: 'w1 ' }, { t: 150, text: 'w2 ' }]);
  assert.deepEqual(s[9], { t: 500, text: 'w9 ' });
  assert.deepEqual(s[10], { t: 500, text: '' });
});

test('RunnableLambda(func) collects everything and emits once, upper-cased; the generator function emits ten chunks at once after the whole input', () => {
  assert.deepEqual(schedule('lambda'), [{ t: 500, text: 'W0 W1 W2 W3 W4 W5 W6 W7 W8 W9 ' }]);
  const g = schedule('genfunc');
  assert.equal(g.length, 10);
  assert.ok(g.every((c) => c.t === 500));
  assert.equal(g[0].text, 'W0 ');
});

test('RunnableGenerator keeps the stream: upper-cased words at the model\'s own pace', () => {
  assert.deepEqual(schedule('generator').slice(0, 2), [{ t: 50, text: 'W0 ' }, { t: 100, text: 'W1 ' }]);
});

test('at 250 ms five words are out: the parser and the generator have passed on five, the two buffering steps none', () => {
  assert.equal(emitted(250), 5);
  assert.deepEqual(VARIANTS.map((v) => received(v, 250).length), [5, 0, 5, 0]);
  assert.equal(shown('parser', 250), 'w0 w1 w2 w3 w4 ');
  assert.equal(shown('lambda', 250), '');
});

test('at 500 ms the model is done and every chain has delivered all its chunks', () => {
  assert.equal(emitted(500), 10);
  assert.deepEqual(VARIANTS.map((v) => received(v, 500).length), [11, 1, 11, 10]);
  assert.equal(shown('genfunc', 500), 'W0 W1 W2 W3 W4 W5 W6 W7 W8 W9 ');
});

test('the step-through has eleven moments, 0 to 500 ms in steps of 50', () => {
  assert.deepEqual([0, 1, 10].map(timeOf), [0, 50, 500]);
  assert.equal(byId.parser.kind, 'pass');
});
