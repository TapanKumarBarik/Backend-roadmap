import test from 'node:test';
import assert from 'node:assert/strict';
import { ACCESSES, BIG_LOGITS, LESSON_LOGITS, mergeStats, naiveSoftmax, onlineSteps, randomLogits, safeSoftmax, softmaxFrom } from './genaiOnlineSoftmax.js';

// The expected values are what lesson 08 of the GPU track printed: lab Step 1 (the six logits, two at a time) and Section 5 Program 1 (1,000 logits from random.seed(0),
// random.gauss(0, 3), in chunks of 1, 7, 64 and 1,000). Python 3.13, the outputs pasted into the lesson.

const f4 = (x) => x.toFixed(4);

test('lab Step 1: the rescale factors are 0.0000, 0.3679, 0.3679, the maxima 2, 3, 4 and the running sums 1.3679, 1.5853, 1.6330', () => {
  const { steps } = onlineSteps(LESSON_LOGITS, 2);
  assert.deepEqual(steps.map((s) => s.chunkMax), [2, 3, 4]);
  assert.deepEqual(steps.map((s) => s.m), [2, 3, 4]);
  assert.deepEqual(steps.map((s) => f4(s.scale)), ['0.0000', '0.3679', '0.3679']);
  assert.deepEqual(steps.map((s) => f4(s.d)), ['1.3679', '1.5853', '1.6330']);
});

test('lab Step 1: the final sum equals the two-pass sum with the true maximum 4.0, and the softmax is the lesson\'s six numbers', () => {
  const { m, d } = onlineSteps(LESSON_LOGITS, 2);
  const two = safeSoftmax(LESSON_LOGITS);
  assert.equal(two.m, 4);
  assert.equal(f4(two.d), '1.6330');
  assert.ok(Math.abs(d - two.d) < 1e-12);
  assert.deepEqual(softmaxFrom(LESSON_LOGITS, m, d).map((v) => Number(v.toFixed(4))), [0.0829, 0.0305, 0.2253, 0.0185, 0.6124, 0.0305]);
});

test('whatever the chunk size, the final (m, d) is the same: 2, 3 and 6 logits at a time end at m = 4 and d = 1.6330', () => {
  for (const chunk of [1, 2, 3, 6]) {
    const r = onlineSteps(LESSON_LOGITS, chunk);
    assert.equal(r.m, 4);
    assert.equal(f4(r.d), '1.6330', `chunk ${chunk}`);
    assert.equal(r.steps.length, Math.ceil(6 / chunk));
  }
});

test('Program 1: the 1,000 random logits give (m, d) = (10.7148, 2.2628) for chunks of 1, 7, 64 and 1,000, and differ from the three-pass softmax by under 1e-15', () => {
  const x = randomLogits();
  assert.equal(x.length, 1000);
  const ref = safeSoftmax(x);
  for (const chunk of [1, 7, 64, 1000]) {
    const r = onlineSteps(x, chunk);
    assert.equal(f4(r.m), '10.7148', `chunk ${chunk}`);
    assert.equal(f4(r.d), '2.2628', `chunk ${chunk}`);
    const y = softmaxFrom(x, r.m, r.d);
    const diff = Math.max(...y.map((v, i) => Math.abs(v - ref.y[i])));
    assert.ok(diff < 1e-15, `chunk ${chunk}: ${diff}`);
  }
});

test('Program 1: without the rescale term d = 6.5702 instead of 2.2628 and the first output is 0.000057 instead of 0.000166', () => {
  const x = randomLogits();
  const good = onlineSteps(x, 64);
  const bug = onlineSteps(x, 64, { rescale: false });
  assert.equal(f4(bug.d), '6.5702');
  assert.equal(f4(good.d), '2.2628');
  assert.equal((Math.exp(x[0] - bug.m) / bug.d).toFixed(6), '0.000057');
  assert.equal(safeSoftmax(x).y[0].toFixed(6), '0.000166');
  assert.ok(bug.steps.some((s) => s.risen && s.scale === 1), 'a step where the maximum rose and the sum was not rescaled');
});

test('Program 1: the statistics of two halves merge into the statistics of the whole, (10.7148, 2.2628)', () => {
  const x = randomLogits();
  const half = (c) => { const m = Math.max(...c); return { m, d: c.reduce((s, v) => s + Math.exp(v - m), 0) }; };
  const merged = mergeStats(half(x.slice(0, 500)), half(x.slice(500)));
  const whole = half(x);
  assert.deepEqual([f4(merged.m), f4(merged.d)], ['10.7148', '2.2628']);
  assert.deepEqual([f4(whole.m), f4(whole.d)], ['10.7148', '2.2628']);
});

test('Program 1: the logits 1000, 1001, 1002 give 0.09, 0.2447, 0.6652 online, and the naive exp(x) form overflows (NaN)', () => {
  const r = onlineSteps(BIG_LOGITS, 1);
  assert.deepEqual(softmaxFrom(BIG_LOGITS, r.m, r.d).map((v) => Number(v.toFixed(4))), [0.09, 0.2447, 0.6652]);
  assert.ok(naiveSoftmax(BIG_LOGITS).every(Number.isNaN));
  assert.equal(Math.exp(1000), Infinity);
});

test('Program 1: memory accesses per element are 3 reads and 1 write (4) for safe softmax and 2 reads and 1 write (3) for online softmax', () => {
  assert.deepEqual(ACCESSES, { safe: { reads: 3, writes: 1 }, online: { reads: 2, writes: 1 } });
});
