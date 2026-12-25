import test from 'node:test';
import assert from 'node:assert/strict';
import { QK, firstBlock, hex, q4, q8, restore, roundf, toHalf, weights, wholeMatrix } from './genaiQuantBlock.js';

// The expected values are the output lesson 15 of the training track pasted from running ggml_blocks.py (Section 4); the bytes and codes of Q8_0 were read from the same
// program run again for this piece.

test('ggml_blocks.py: Q8_0 is 512 blocks x 34 bytes = 17,408 bytes, 8.50 bits a weight, RMS error 0.00011, relative 0.0054', () => {
  const m = wholeMatrix('q8_0');
  assert.equal(m.blocks, 512);
  assert.equal(m.bytesPerBlock, 34);
  assert.equal(m.bytes, 17408);
  assert.equal(m.bits.toFixed(2), '8.50');
  assert.equal(m.rmse.toFixed(5), '0.00011');
  assert.equal(m.relative.toFixed(4), '0.0054');
});

test('ggml_blocks.py: Q4_0 is 512 blocks x 18 bytes = 9,216 bytes, 4.50 bits a weight, RMS error 0.00172, relative 0.0858; fp16 is 32,768 bytes', () => {
  const m = wholeMatrix('q4_0');
  assert.equal(m.bytesPerBlock, 18);
  assert.equal(m.bytes, 9216);
  assert.equal(m.bits.toFixed(2), '4.50');
  assert.equal(m.rmse.toFixed(5), '0.00172');
  assert.equal(m.relative.toFixed(4), '0.0858');
  assert.equal(m.fp16Bytes, 32768);
});

test('ggml_blocks.py, the first Q4_0 block: bytes start 289e05dd5af7, scale d = -0.006011962890625, weight 0 +0.01883 -> +0.01804, the largest weight 0.04808238664597139 takes nibble 0', () => {
  const x = firstBlock();
  assert.equal(x.length, QK);
  const q = q4(x);
  assert.equal(q.bytes.length, 18);
  assert.equal(hex(q.bytes.slice(0, 6)), '289e05dd5af7');
  assert.equal(q.scale, -0.006011962890625);
  assert.equal(x[0].toFixed(5), '0.01883');
  assert.equal(restore(q)[0].toFixed(5), '0.01804');
  const big = x.indexOf(q.signed);
  assert.equal(q.signed, 0.04808238664597139);
  assert.equal(q.nibbles[big], 0);
  // the byte that holds it: weight j in the low nibble, weight j + 16 in the high nibble
  assert.equal((q.bytes[2 + (big % 16)] >> (4 * Math.floor(big / 16))) & 15, 0);
  assert.ok(q.d < 0, 'the scale is negative because the largest weight is positive');
  assert.equal(hex(q.bytes), '289e05dd5af7ab3847bbac87c56a19d3fa7a');
  assert.equal(restore(q)[1].toFixed(5), '-0.03006', 'weight 1 is -0.02793 and comes back as -0.03006: the biggest error of the block is 0.00295');
  const errs = x.map((v, i) => Math.abs(v - restore(q)[i]));
  assert.equal(Math.max(...errs).toFixed(5), '0.00295');
  assert.equal(errs.indexOf(Math.max(...errs)), 29, 'weights 25 and 29 both show 0.00295; 29 is the larger by a hair');
});

test('Q8_0 on the same block: scale amax / 127 stored as fp16, 34 bytes, codes in -127..127, the largest weight is +-127 (run in Python for this piece)', () => {
  const x = firstBlock();
  const q = q8(x);
  assert.equal(q.bytes.length, 34);
  assert.equal(q.amax, 0.04808238664597139);
  assert.equal(q.d, 0.04808238664597139 / 127);
  assert.equal(Math.max(...q.codes.map(Math.abs)), 127);
  assert.equal(q.scale, 0.00037860870361328125);
  assert.equal(restore(q)[0].toFixed(5), '0.01893');
  assert.deepEqual(q.codes.slice(0, 6), [50, -74, -36, 20, -54, -4]);
  assert.equal(hex(q.bytes), '340e32b6dc14cafc09d4bb0a34deee57e2e57faf2a96e04f41d0e804be1d76b8970f');
});

test('half precision: the scale of the first Q4_0 block, ties to even, the largest finite value, and tiny numbers', () => {
  assert.equal(toHalf(-0.006011962890625).value, -0.006011962890625);
  assert.equal(toHalf(-0.006011962890625).bits, 0x9e28);
  assert.equal(toHalf(1).bits, 0x3c00);
  assert.equal(toHalf(65504).value, 65504);
  assert.equal(toHalf(65520).value, Infinity);
  assert.equal(toHalf(1 + 2 ** -11).value, 1, 'a tie between 1 and 1 + 2^-10 goes to the even one');
  assert.equal(toHalf(1 + 3 * 2 ** -11).value, 1 + 2 ** -9, 'a tie goes up when the lower one is odd');
  assert.equal(toHalf(2 ** -24).value, 2 ** -24, 'the smallest subnormal');
  assert.equal(toHalf(2 ** -26).value, 0);
  assert.equal(roundf(2.5), 3);
  assert.equal(roundf(-2.5), -3);
  assert.equal(weights().length, 16384);
});
