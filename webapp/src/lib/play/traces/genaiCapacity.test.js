import test from 'node:test';
import assert from 'node:assert/strict';
import { FACTORS, REQUESTS, auxFor, auxLoss, capacityFor, fractions, hasMeasuredP, lessonAux, pFor, smallestFactor } from './genaiCapacity.js';

// The expected numbers are what the programs of lesson 13 printed: Section 3 (the capacity table for [3, 17, 18, 26]), Section 4 (the auxiliary loss, before and after 200 steps), "Going deeper"
// (three readings of P for f = [0.5, 0.5, 0, 0]) and lab Step 2 (the smallest factor under 5% dropped).
const pct = (x) => (x * 100).toFixed(1);

test('Section 3: factors 1.0, 1.25, 1.5, 2.0 on [3, 17, 18, 26] give capacity 16, 20, 24, 32, dropped 13, 6, 2, 0 (20.3%, 9.4%, 3.1%, 0.0%) and empty slots 13, 22, 34, 64', () => {
  const printed = [[16, 13, '20.3', 13], [20, 6, '9.4', 22], [24, 2, '3.1', 34], [32, 0, '0.0', 64]];
  assert.deepEqual(FACTORS, [1.0, 1.25, 1.5, 2.0]);
  FACTORS.forEach((f, i) => {
    const r = capacityFor(REQUESTS.section3, f);
    assert.deepEqual([r.capacity, r.dropped, pct(r.droppedShare), r.empty], printed[i], `factor ${f}`);
  });
  const r = capacityFor(REQUESTS.section3, 2.0);
  assert.equal(r.slots, 128); // "of the 4 x 32 = 128 slots, 64 hold no token"
  assert.equal(r.total, 64);
  const tight = capacityFor(REQUESTS.section3, 1.0);
  assert.deepEqual([17 - tight.capacity, 18 - tight.capacity, 26 - tight.capacity], [1, 2, 10]); // "overflow by 1, 2 and 10"
});

test('lab Step 2: the smallest factor under 5% dropped is 1.00, 1.40 (3 dropped, 31 empty, 34%) and 1.90 (3 dropped, 63 empty, 51%)', () => {
  const printed = { even: [1.0, 0, 0, '0'], section3: [1.4, 3, 31, '34'], hot: [1.9, 3, 63, '51'] };
  for (const [name, counts] of Object.entries(REQUESTS)) {
    const r = smallestFactor(counts);
    assert.deepEqual([Number(r.factor.toFixed(2)), r.dropped, r.empty, (r.emptyShare * 100).toFixed(0)], printed[name], name);
  }
  assert.equal(smallestFactor([0, 0, 0, 0]), null);
});

test('Section 4: the router of random.Random(3) sends [9, 21, 24, 10] tokens, f = 0.141 0.328 0.375 0.156, P = 0.146 0.308 0.353 0.194, loss 1.1361; after 200 steps [16, 16, 16, 16] and 1.0000', () => {
  const { before, after } = lessonAux();
  assert.deepEqual(before.counts, [9, 21, 24, 10]);
  assert.equal(before.loss.toFixed(4), '1.1361');
  assert.deepEqual(before.f.map((v) => v.toFixed(3)), ['0.141', '0.328', '0.375', '0.156']);
  assert.deepEqual(before.P.map((v) => v.toFixed(3)), ['0.146', '0.308', '0.353', '0.194']);
  assert.deepEqual(after.counts, [16, 16, 16, 16]);
  assert.equal(after.loss.toFixed(4), '1.0000');
});

test('the loss is 1.0 for even routing whatever the number of experts and 4.0 for everything going to one expert (N)', () => {
  assert.equal(auxLoss([0.25, 0.25, 0.25, 0.25], [0.25, 0.25, 0.25, 0.25]), 1);
  assert.equal(auxLoss([1, 0, 0, 0], [1, 0, 0, 0]), 4);
  assert.equal(auxFor([16, 16, 16, 16], 'follows').loss, 1);
  assert.equal(auxFor([64, 0, 0, 0], 'follows').loss, 4);
  assert.equal(auxFor([8, 8, 8, 8, 8, 8, 8, 8], 'follows').loss, 1);
});

test('"Going deeper": f = [0.5, 0.5, 0, 0] with P following f is 2.0, P even 1.0, P moved to the idle experts 0.0; balanced f = P is 1.0', () => {
  const counts = [32, 32, 0, 0];
  assert.deepEqual(fractions(counts), [0.5, 0.5, 0, 0]);
  assert.equal(auxFor(counts, 'follows').loss, 2.0);
  assert.equal(auxFor(counts, 'even').loss, 1.0);
  assert.equal(auxFor(counts, 'idle').loss, 0.0);
  assert.deepEqual(pFor(counts, 'idle'), [0, 0, 0.5, 0.5]);
  assert.equal(auxFor([16, 16, 16, 16], 'follows').loss, 1.0);
  assert.deepEqual(pFor([16, 16, 16, 16], 'idle'), [0.25, 0.25, 0.25, 0.25]); // no idle expert: falls back to P = f
});

test('P measured by the lesson\'s router is used only for the lesson\'s own counts; any other counts fall back to the reading chosen', () => {
  assert.equal(hasMeasuredP([9, 21, 24, 10]), true);
  assert.equal(hasMeasuredP([16, 16, 16, 16]), true);
  assert.equal(hasMeasuredP([3, 17, 18, 26]), false);
  assert.equal(auxFor([9, 21, 24, 10], 'measured').loss.toFixed(4), '1.1361');
  assert.equal(auxFor([9, 21, 24, 10], 'measured').source, 'measured');
  assert.equal(auxFor([9, 21, 24, 10], 'follows').source, 'follows');
  assert.equal(auxFor([3, 17, 18, 26], 'measured').source, 'follows');
  assert.equal(auxFor([9, 21, 24, 10], 'follows').loss.toFixed(4), '1.1699'); // P = f: 4 * sum(f^2), a different number than the router's own P gives
});
