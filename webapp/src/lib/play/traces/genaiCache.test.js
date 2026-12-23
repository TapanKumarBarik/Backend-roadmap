import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, LIFETIMES, breakEven, burst, cachedTotal, oneRequest, requestUnits, stream } from './genaiCache.js';

// The expected numbers are the ones printed by the lesson's own programs (lesson 12 of track 01, Section 5 and Steps 1 to 3), which were run again with Python 3.13 for this test;
// the cases the lesson only describes in words (reads at 0.5x, a write with no fee) were run with the lesson's functions and a changed argument.
const p = DEFAULTS;
const W5 = LIFETIMES['5-minute'].write;
const W60 = LIFETIMES['1-hour'].write;

test('Section 5: no caching 16,250 units, a warm cache 3,650 (4.45x less), a prefix that changes every call 19,750 (5.41x the warm cost)', () => {
  const r = oneRequest(p, W5);
  assert.deepEqual([r.none, r.warm, r.busted], [16250, 3650, 19750]);
  assert.equal(r.noneVsWarm.toFixed(2), '4.45');
  assert.equal(r.bustedVsWarm.toFixed(2), '5.41');
  assert.equal(r.bustedVsNone.toFixed(2), '1.22');
  assert.equal(requestUnits(p, 'read', W5), 250 + 14000 * 0.1 + 400 * 5, 'the lesson writes it as 250 + 1,400 + 2,000');
});

test('Step 1: the break-even table, 5-minute and 1-hour writes, requests 1 to 5', () => {
  const none = (n) => n * requestUnits(p, 'none', W5);
  assert.deepEqual([1, 2, 3, 4, 5].map(none), [16250, 32500, 48750, 65000, 81250]);
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => cachedTotal(p, n, W5)), [19750, 23400, 27050, 30700, 34350]);
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => cachedTotal(p, n, W60)), [30250, 33900, 37550, 41200, 44850]);
  assert.equal(breakEven(p, W5), 2);
  assert.equal(breakEven(p, W60), 3);
  assert.equal((cachedTotal(p, 5, W5) / none(5)).toFixed(2), '0.42', 'by request 5 the 5-minute option costs 42% of no caching');
});

test('Change one thing and predict: reads at 0.5x move the 1-hour break-even to request 4 (a tie at 3, which is not a saving)', () => {
  const dear = { ...p, read: 0.5 };
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => cachedTotal(dear, n, W60)), [30250, 39500, 48750, 58000, 67250]);
  assert.equal(cachedTotal(dear, 3, W60), 3 * requestUnits(dear, 'none', W60), 'the tie at request 3');
  assert.equal(breakEven(dear, W60), 4);
  assert.equal(requestUnits(dear, 'read', W60), 9250);
});

test('with a write multiplier of 1.0 (a provider with no write fee) the cache cannot lose: the first request costs the same as with no cache, and it wins from request 2', () => {
  assert.deepEqual([1, 2, 3].map((n) => cachedTotal(p, n, 1)), [16250, 19900, 23550]);
  assert.equal(breakEven(p, 1), 2);
  assert.equal(requestUnits(p, 'write', 1), requestUnits(p, 'none', 1));
  assert.equal(breakEven({ ...p, read: 1 }, 1.25), null, 'a read at full price never pays the write back');
});

test('Step 2: 20 requests, one every gap minutes; 5-minute and 1-hour caches (units, hits, cost against no caching)', () => {
  const expected = [
    [1, 89100, 19, 0.27, 99600, 19, 0.31],
    [4, 89100, 19, 0.27, 99600, 19, 0.31],
    [6, 395000, 0, 1.22, 99600, 19, 0.31],
    [30, 395000, 0, 1.22, 99600, 19, 0.31],
    [90, 395000, 0, 1.22, 605000, 0, 1.86]
  ];
  for (const [gap, t5, h5, r5, t60, h60, r60] of expected) {
    const a = stream(p, { gap, requests: 20, ttl: 5, write: W5 });
    const b = stream(p, { gap, requests: 20, ttl: 60, write: W60 });
    assert.deepEqual([a.total, a.hitCount, a.vsNone.toFixed(2)], [t5, h5, r5.toFixed(2)], `gap ${gap}, 5-minute`);
    assert.deepEqual([b.total, b.hitCount, b.vsNone.toFixed(2)], [t60, h60, r60.toFixed(2)], `gap ${gap}, 1-hour`);
    assert.equal(a.none, 325000);
  }
});

test('the lifetime is a strict inequality, as in the lesson\'s run(): a gap of exactly the lifetime is a miss (5 minutes: 395,000; 60 minutes: 605,000)', () => {
  assert.equal(stream(p, { gap: 5, requests: 20, ttl: 5, write: W5 }).total, 395000);
  assert.equal(stream(p, { gap: 60, requests: 20, ttl: 60, write: W60 }).total, 605000);
  assert.equal(stream(p, { gap: 4.99, requests: 20, ttl: 5, write: W5 }).total, 89100);
  assert.deepEqual(stream(p, { gap: 1, requests: 4, ttl: 5, write: W5 }).hits, [false, true, true, true]);
});

test('a prefix that changes on every request (the cache-busting line) never hits and costs 5.41x the warm cost, 1.22x no caching', () => {
  const s = stream(p, { gap: 1, requests: 20, ttl: 5, write: W5, busted: true });
  assert.deepEqual([s.hitCount, s.total, s.vsNone.toFixed(2)], [0, 395000, '1.22']);
  assert.equal((s.total / 20 / requestUnits(p, 'read', W5)).toFixed(2), '5.41');
});

test('Step 3: ten requests at once cost 197,500 units, one first and nine after it 52,600 (27%)', () => {
  const b = burst(p, 10, W5);
  assert.deepEqual([b.parallel, b.staggered], [197500, 52600]);
  assert.equal(Math.round(b.ratio * 100), 27);
});

test('a batch API at 50% off halves every total and changes no ratio', () => {
  const half = { ...p, batch: 0.5 };
  assert.deepEqual(['none', 'read', 'write'].map((k) => requestUnits(half, k, W5)), [8125, 1825, 9875]);
  assert.equal(breakEven(half, W5), breakEven(p, W5));
  assert.equal(stream(half, { gap: 4, requests: 20, ttl: 5, write: W5 }).total, 44550);
  assert.equal(stream(half, { gap: 4, requests: 20, ttl: 5, write: W5 }).vsNone, stream(p, { gap: 4, requests: 20, ttl: 5, write: W5 }).vsNone);
});
