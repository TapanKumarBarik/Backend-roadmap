import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, GPT2_RUNS, LESSON_ROWS, attentionWork, counter, fedAt, fedTotal, prefixMean, pyRound, readsTimes, strip, supervised } from './genaiSupervised.js';

// The expected numbers are what `supervised_positions_and_attention_work.py` of lesson 10 (track 03, Section 2) printed when run (n = 512: 511 / 99.8%, 255.3 / 49.9%, 77 / 15.0%, 6.6 times;
// the generation table 286,650 / 7,050 / 40.7, 23,433,250 / 135,250 / 173.3, 395,833,250 / 625,250 / 633.1), what its "Change one thing" answer prints at 40% (205 positions, 2.5 times),
// and the cache program of Section 4 on GPT-2 (6 prompt tokens: 35 and 615 positions fed at 30 new tokens, 95 and 4,545 at 90, 155 and 12,075 at 150; ratios 17.6, 47.8, 77.9).
// The prefix means for other lengths come from the lesson's own sampling loop run in Python for those lengths.
const f1 = (x) => x.toFixed(1);

test('512 tokens: causal 511 positions (99.8%), prefix 255.3 (49.9%), masked 77 (15.0%), and masked modeling reads about 6.6 times as much text', () => {
  const s = supervised(DEFAULTS.n, DEFAULTS.rate);
  assert.equal(s.causal.positions, 511);
  assert.equal(f1(100 * s.causal.share), '99.8');
  assert.equal(f1(s.prefix.positions), '255.3');
  assert.equal(f1(100 * s.prefix.share), '49.9');
  assert.equal(s.masked.positions, 77);
  assert.equal(f1(100 * s.masked.share), '15.0');
  assert.equal(f1(readsTimes(512, 0.15)), '6.6');
});

test('at a 40% masking rate: 205 positions (40.0%) and about 2.5 times as much text, as the lesson\'s answer prints', () => {
  const s = supervised(512, 0.4);
  assert.equal(s.masked.positions, 205);
  assert.equal(f1(100 * s.masked.share), '40.0');
  assert.equal(f1(readsTimes(512, 0.4)), '2.5');
});

test('the prefix mean reproduces the lesson\'s Random(0) sampling for other lengths (2: 1.0, 16: 7.97, 100: 50.2769, 256: 127.6247, 1024: 510.5771, 4096: 2043.1349)', () => {
  const ref = { 2: 1.0, 16: 7.97, 100: 50.2769, 256: 127.6247, 512: 255.3329, 1024: 510.5771, 4096: 2043.1349 };
  for (const [n, mean] of Object.entries(ref)) assert.equal(Number(prefixMean(Number(n)).toFixed(4)), mean, `n = ${n}`);
});

test('Python rounding: halves go to even, as round(0.15 * 100) = 15, round(2.5) = 2, round(3.5) = 4, round(0.05 * 512) = 26', () => {
  assert.deepEqual([pyRound(2.5), pyRound(3.5), pyRound(0.5), pyRound(1.5), pyRound(76.8), pyRound(204.8)], [2, 4, 0, 2, 77, 205]);
  assert.deepEqual([0.05, 0.1, 0.15, 0.25, 0.5].map((r) => supervised(512, r).masked.positions), [26, 51, 77, 128, 256]);
  assert.equal(supervised(100, 0.15).masked.positions, 15);
  assert.equal(supervised(10, 0.15).masked.positions, 2);
});

test('the generation table: prompt 20 / 100 new = 286,650 and 7,050 (40.7), 20 / 500 = 23,433,250 and 135,250 (173.3), 1000 / 500 = 395,833,250 and 625,250 (633.1)', () => {
  const printed = [[286650, 7050, '40.7'], [23433250, 135250, '173.3'], [395833250, 625250, '633.1']];
  LESSON_ROWS.forEach(({ prompt, generated }, i) => {
    const w = attentionWork(prompt, generated);
    assert.deepEqual([w.recompute, w.keep, f1(w.ratio)], printed[i]);
  });
});

test('the cache program on GPT-2 (6 prompt tokens): positions fed 35 / 615, 95 / 4,545, 155 / 12,075, ratios 17.6, 47.8, 77.9', () => {
  const printed = [[35, 615, '17.6'], [95, 4545, '47.8'], [155, 12075, '77.9']];
  GPT2_RUNS.forEach(({ prompt, generated }, i) => {
    const c = counter(prompt, generated, generated);
    assert.deepEqual([c.on, c.off, f1(c.ratio)], printed[i]);
  });
});

test('step by step the counter adds up to the same totals: the prompt then one position with the cache, the whole text so far without it', () => {
  for (const { prompt, generated } of [...LESSON_ROWS, ...GPT2_RUNS]) {
    let on = 0;
    let off = 0;
    for (let t = 0; t < generated; t += 1) { on += fedAt(prompt, t, true); off += fedAt(prompt, t, false); }
    assert.equal(on, fedTotal(prompt, generated, true));
    assert.equal(off, fedTotal(prompt, generated, false));
  }
  const c = counter(6, 30, 1);
  assert.deepEqual([c.on, c.off, c.latestOn, c.latestOff], [6, 6, 6, 6]);
  const d = counter(6, 30, 2);
  assert.deepEqual([d.on, d.off, d.latestOn, d.latestOff], [7, 13, 1, 7]);
  assert.deepEqual([counter(6, 30, 0).on, counter(6, 30, 0).ratio], [0, null]);
});

test('the lesson\'s Step 3 prediction: adding 250 new tokens after 20 prompt tokens gives the ratio from the sums', () => {
  const w = attentionWork(20, 250);
  assert.equal(w.recompute, [...Array(250).keys()].reduce((s, t) => s + ((20 + t) * (21 + t)) / 2, 0));
  assert.equal(w.keep, 250 * 20 + (250 * 251) / 2);
});

test('the picture: causal leaves only the first cell without a loss, prefix the first half, masked a share of cells near the rate', () => {
  const c = strip(512, 'causal', 0.15);
  assert.equal(c.length, 64);
  assert.equal(c.filter(Boolean).length, 63);
  assert.equal(c[0], false);
  const p = strip(512, 'prefix', 0.15);
  assert.equal(p.filter(Boolean).length, 32);
  assert.equal(p[31], false);
  assert.equal(p[32], true);
  const m = strip(512, 'masked', 0.15);
  assert.equal(m.filter(Boolean).length, 10, 'round(0.15 x 64) = 10');
  assert.equal(strip(10, 'causal', 0.15).length, 10);
});
