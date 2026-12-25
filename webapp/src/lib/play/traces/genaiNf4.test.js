import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOCKS, NF4, OUTLIER, outlierBlock, PAPER, UNIFORM, bitsPerWeight, errorAt, gaps, invCdf, nearest, paperGap, roundOne, roundtrip, weights } from './genaiNf4.js';

// The expected values are what nf4_from_scratch.py printed when the lesson was written (lesson 13 of the training track, Section 4; also run again here, with the
// outlier line repeated for blocks 256 and 4096), and the bits-per-weight line of qlora_memory.py.

const f5 = (x) => x.toFixed(5);

test('nf4_from_scratch.py: the rebuilt levels match the paper\'s Appendix E table to 1.1e-07, and zero is a level', () => {
  assert.equal(paperGap().toExponential(1), '1.1e-7');
  assert.equal(NF4.length, 16);
  assert.ok(NF4.includes(0));
  assert.equal(NF4[0], -1);
  assert.equal(NF4[15], 1);
  assert.equal(PAPER.length, 16);
  assert.equal(NF4.filter((v) => v > 0).length, 8);
  assert.equal(NF4.filter((v) => v < 0).length, 7);
});

test('the normal quantile function agrees with the values CPython gives (0.975, 0.5, 0.9677083 and one in the far tail)', () => {
  assert.ok(Math.abs(invCdf(0.975) - 1.959963984540054) < 1e-12);
  assert.equal(invCdf(0.5), 0);
  assert.ok(Math.abs(invCdf(0.9677083) - 1.8484) < 1e-3);
  assert.ok(Math.abs(invCdf(1e-10) + 6.361340902404056) < 1e-9);
});

test('nf4_from_scratch.py: the first weights are from random.Random(0).gauss(0, 0.02) and the stand-in matrix has 16,384 of them', () => {
  const w = weights();
  assert.equal(w.length, 16384);
  // pinned to the first-block figures lesson 15 prints for the same generator
  assert.ok(Math.abs(w[0] - 0.01883) < 5e-6, `weight 0 is +0.01883 in lesson 15's output, got ${w[0]}`);
  assert.ok(Math.abs(Math.max(...w.slice(0, 32).map(Math.abs)) - 0.04808238664597139) < 1e-15, 'lesson 15 prints the largest magnitude of the first 32 weights');
});

test('nf4_from_scratch.py: RMS error of a 4-bit round trip on Gaussian weights, NF4 against 16 even levels, at blocks 64, 256, 4096, 16384', () => {
  assert.deepEqual(BLOCKS, [64, 256, 4096, 16384]);
  const want = { 64: ['0.00181', '0.00200'], 256: ['0.00196', '0.00234'], 4096: ['0.00212', '0.00277'], 16384: ['0.00224', '0.00303'] };
  for (const b of BLOCKS) {
    const e = errorAt(b, false);
    assert.deepEqual([f5(e.nf4), f5(e.uniform)], want[b], `block ${b}`);
    assert.ok(e.nf4 < e.uniform, `NF4 is the lower at block ${b}`);
  }
});

test('nf4_from_scratch.py: one outlier at 0.4 (weight 5) leaves the other 63 weights of its block at 0.00191 but the 16,383 of one big block at 0.00986', () => {
  assert.deepEqual([OUTLIER.index, OUTLIER.value], [5, 0.4]);
  assert.equal(f5(errorAt(64, true).nf4), '0.00191');
  assert.equal(f5(errorAt(16384, true).nf4), '0.00986');
  // the same two further block sizes and the even levels, run in Python for this piece
  assert.equal(f5(errorAt(256, true).nf4), '0.00233');
  assert.equal(f5(errorAt(4096, true).nf4), '0.00524');
  assert.deepEqual(BLOCKS.map((b) => f5(errorAt(b, true).uniform)), ['0.00221', '0.00305', '0.00838', '0.01602']);
  assert.ok(errorAt(16384, true).nf4 / errorAt(64, true).nf4 > 5, 'five times worse, as the lesson says');
});

test('qlora_memory.py: a 4-bit code and one 32-bit scale per block of 64 is 4.5 bits a weight', () => {
  assert.equal(bitsPerWeight(64), 4.5);
  assert.equal(bitsPerWeight(16384).toFixed(4), '4.0020');
});

test('rounding one weight: the block\'s largest magnitude maps to +-1 exactly, a weight near zero to the zero level, and a tie goes to the lower level', () => {
  assert.deepEqual(roundOne(NF4, 0.04, 0.04), { index: 15, level: 1, back: 0.04 });
  assert.equal(roundOne(NF4, 0.0001, 0.04).level, 0);
  assert.equal(nearest([0, 1], 0.5), 0);
  assert.equal(nearest(NF4, -5), 0);
  assert.equal(nearest(NF4, 5), 15);
  const back = roundtrip([0.01, -0.02, 0.0], NF4, 3);
  assert.equal(back[2], 0, 'zero comes back as zero');
  assert.equal(Math.min(...back), -0.02);
});

test('the NF4 levels are close together near zero and far apart in the tails; the even levels are 2/15 apart', () => {
  const g = gaps(NF4);
  assert.ok(g[7] < 0.1 && g[0] > 0.3, `gap beside zero ${g[7]}, gap at the end ${g[0]}`);
  assert.ok(gaps(UNIFORM).every((x) => Math.abs(x - 2 / 15) < 1e-12));
});

test('the first block, with and without the outlier (run in Python for this piece): scale, the first level above zero in weight units, and how many of its weights come back as zero', () => {
  const want = [
    [false, 64, '0.05223', '0.00416', 5], [false, 256, '0.07143', '0.00568', 29], [false, 4096, '0.07143', '0.00568', 500], [false, 16384, '0.07930', '0.00631', 2204],
    [true, 64, '0.40000', '0.03183', 32], [true, 256, '0.40000', '0.03183', 154], [true, 4096, '0.40000', '0.03183', 2457], [true, 16384, '0.40000', '0.03183', 9939]
  ];
  for (const [outlier, block, scale, step, zeros] of want) {
    const o = outlierBlock(block, outlier);
    assert.deepEqual([o.scale.toFixed(5), o.stepNf4.toFixed(5), o.zerosNf4], [scale, step, zeros], `block ${block}, outlier ${outlier}`);
  }
  assert.ok(outlierBlock(16384, true).stepNf4 > 0.02, 'with the outlier the first step above zero is bigger than the weights\' own spread (0.02)');
});
