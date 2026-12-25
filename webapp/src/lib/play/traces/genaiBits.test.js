import test from 'node:test';
import assert from 'node:assert/strict';
import { FORMATS, SPECIAL_FP16, decode, encode, formula, fromHex, repr, rounding, split, stepAt, toHex } from './genaiBits.js';

// The expected values are what lesson 06 of the GPU track printed (Section 5 Program 1, and lab Step 1 and Step 2), pasted from its output.

const text = (bits, key) => { const f = split(bits, key); return [f.sign.join(''), f.exp.join(''), f.man.join('')]; };
const row = (x, key) => { const bits = encode(x, key); return [...text(bits, key), repr(decode(bits, key).value)]; };

test('Program 1, value 1.0: the exponent field is the bias and the mantissa is all zeros, in every format', () => {
  assert.deepEqual(row(1.0, 'fp32'), ['0', '01111111', '00000000000000000000000', '1.0']);
  assert.deepEqual(row(1.0, 'fp16'), ['0', '01111', '0000000000', '1.0']);
  assert.deepEqual(row(1.0, 'bf16'), ['0', '01111111', '0000000', '1.0']);
});

test('Program 1, value -2.5', () => {
  assert.deepEqual(row(-2.5, 'fp32'), ['1', '10000000', '01000000000000000000000', '-2.5']);
  assert.deepEqual(row(-2.5, 'fp16'), ['1', '10000', '0100000000', '-2.5']);
  assert.deepEqual(row(-2.5, 'bf16'), ['1', '10000000', '0100000', '-2.5']);
});

test('Program 1, value 0.1: not exact anywhere (0.10000000149011612, 0.0999755859375, 0.10009765625)', () => {
  assert.deepEqual(row(0.1, 'fp32'), ['0', '01111011', '10011001100110011001101', '0.10000000149011612']);
  assert.deepEqual(row(0.1, 'fp16'), ['0', '01011', '1001100110', '0.0999755859375']);
  assert.deepEqual(row(0.1, 'bf16'), ['0', '01111011', '1001101', '0.10009765625']);
});

test('Program 1, value 65504: the largest finite FP16 value, and BF16 rounds it up to 65536', () => {
  assert.deepEqual(row(65504, 'fp32'), ['0', '10001110', '11111111110000000000000', '65504.0']);
  assert.deepEqual(row(65504, 'fp16'), ['0', '11110', '1111111111', '65504.0']);
  assert.deepEqual(row(65504, 'bf16'), ['0', '10001111', '0000000', '65536.0']);
});

test('Program 1, the special FP16 patterns, with the lesson\'s own values and kinds', () => {
  const want = {
    '+0': '0.0', '-0': '-0.0', 'smallest subnormal': '5.960464477539063e-08', 'largest subnormal': '6.097555160522461e-05',
    'smallest normal': '6.103515625e-05', 'largest finite': '65504.0', '+inf': 'inf', 'a NaN': 'nan'
  };
  const fields = { '+0': '0 00000 0000000000', '-0': '1 00000 0000000000', 'smallest subnormal': '0 00000 0000000001', 'largest subnormal': '0 00000 1111111111', 'smallest normal': '0 00001 0000000000', 'largest finite': '0 11110 1111111111', '+inf': '0 11111 0000000000', 'a NaN': '0 11111 1000000000' };
  for (const [name, hex] of SPECIAL_FP16) {
    const bits = fromHex(hex, 'fp16');
    assert.equal(repr(decode(bits, 'fp16').value), want[name], name);
    assert.equal(text(bits, 'fp16').join(' '), fields[name], name);
  }
  assert.deepEqual(SPECIAL_FP16.map((s) => decode(fromHex(s[1], 'fp16'), 'fp16').kind), ['zero', 'zero', 'subnormal', 'subnormal', 'normal', 'normal', 'inf', 'nan']);
});

test('Program 1: the formula agrees with a reference on all 65,536 FP16 patterns and all 65,536 BF16 patterns, and encode gives each finite pattern back', () => {
  const buf = new DataView(new ArrayBuffer(4));
  let bad = 0;
  for (let p = 0; p < 65536; p++) {
    const hex = p.toString(16).padStart(4, '0');
    // BF16 reference: the pattern is the top half of an FP32 word
    buf.setUint32(0, p << 16 >>> 0);
    const refBf = buf.getFloat32(0);
    const gotBf = decode(fromHex(hex, 'bf16'), 'bf16').value;
    if (!(gotBf === refBf || (Number.isNaN(gotBf) && Number.isNaN(refBf)))) bad++;
    // FP16 reference: the exponent and mantissa written out by hand, independently of decode()
    const s = p >> 15 ? -1 : 1, e = (p >> 10) & 31, m = p & 1023;
    const refH = e === 31 ? (m ? NaN : s * Infinity) : e === 0 ? s * m * 2 ** -24 : s * (1024 + m) * 2 ** (e - 25);
    const gotH = decode(fromHex(hex, 'fp16'), 'fp16').value;
    if (!(gotH === refH || (Number.isNaN(gotH) && Number.isNaN(refH)))) bad++;
    if (!Number.isNaN(gotH) && toHex(encode(gotH, 'fp16')) !== hex.toUpperCase()) bad++;
    if (!Number.isNaN(gotBf) && toHex(encode(gotBf, 'bf16')) !== hex.toUpperCase()) bad++;
  }
  assert.equal(bad, 0);
});

test('FP32 encode and decode agree with the hardware float32 on the lesson values and on 2000 patterns', () => {
  const buf = new DataView(new ArrayBuffer(4));
  for (const x of [1, -2.5, 0.1, 65504, Math.PI, 1e-45, 3.4028234663852886e38, 16777217]) {
    buf.setFloat32(0, x);
    assert.equal(toHex(encode(x, 'fp32')), buf.getUint32(0).toString(16).toUpperCase().padStart(8, '0'), String(x));
  }
  let seed = 12345;
  for (let i = 0; i < 2000; i++) {
    seed = (seed * 1103515245 + 12345) >>> 0;
    const u = (seed ^ (seed << 7)) >>> 0;
    buf.setUint32(0, u);
    const ref = buf.getFloat32(0);
    if (Number.isNaN(ref)) continue;
    assert.equal(decode(fromHex(u.toString(16).padStart(8, '0'), 'fp32'), 'fp32').value, ref);
    assert.equal(toHex(encode(ref, 'fp32')), u.toString(16).toUpperCase().padStart(8, '0'));
  }
});

test('lab Step 1: 0 10001 1010000000 is (1 + 640/1024) x 2^(17 - 15) = 6.5 and the word is 0x4680; pi in BF16 is 0x4049 = 3.140625', () => {
  const bits = [0, 1, 0, 0, 0, 1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0];
  assert.equal(toHex(bits), '4680');
  assert.equal(decode(bits, 'fp16').value, 6.5);
  assert.equal(formula(bits, 'fp16'), '(1 + 640/1024) × 2^(17 − 15)');
  const pi = rounding(Math.PI, 'bf16');
  assert.equal(toHex(pi.bits), '4049');
  assert.equal(pi.stored, 3.140625);
  assert.equal(pi.error.toFixed(6), '0.000968');
  assert.equal(pi.relative.toExponential(2), '3.08e-4');
  // the fp32 word is 0x40490FDB; BF16 keeps 0x4049 and drops 0x0FDB = 4059 of 65536
  assert.equal(toHex(encode(Math.PI, 'fp32')), '40490FDB');
});

test('ties go to the even neighbour (lab Step 2: 2048, 2049, 2050, 2051 are stored as 2048, 2048, 2050, 2052 in FP16) and the first integer that is lost is 2^(m+1) + 1', () => {
  assert.deepEqual([2048, 2049, 2050, 2051].map((n) => rounding(n, 'fp16').stored), [2048, 2048, 2050, 2052]);
  const firstLost = (key) => { let n = 1; while (rounding(n, key).stored === n) n++; return n; };
  assert.deepEqual([firstLost('fp16'), firstLost('bf16')], [2049, 257]);
  assert.deepEqual([16777216, 16777217].map((n) => rounding(n, 'fp32').stored), [16777216, 16777216]);
});

test('the step above 1.0 is 2^-m (the lesson\'s table: 1.19e-7, 9.77e-4, 7.81e-3) and the step in [2048, 4096) is 2 for FP16', () => {
  assert.deepEqual(['fp32', 'fp16', 'bf16'].map((k) => stepAt(encode(1, k), k)), [2 ** -23, 2 ** -10, 2 ** -7]);
  assert.equal(stepAt(encode(2048, 'fp16'), 'fp16'), 2);
  assert.equal(stepAt(fromHex('0001', 'fp16'), 'fp16'), 2 ** -24);
  assert.equal(stepAt(fromHex('7C00', 'fp16'), 'fp16'), null);
});

test('the edges of FP16: 65504 is the largest, 65520 and up round to infinity, 2^-25 rounds to 0 and 2^-24 is the smallest subnormal', () => {
  assert.equal(repr(rounding(65504, 'fp16').stored), '65504.0');
  assert.equal(rounding(65519, 'fp16').stored, 65504);
  assert.equal(rounding(65520, 'fp16').stored, Infinity);
  assert.equal(rounding(2 ** -25, 'fp16').stored, 0);
  assert.equal(rounding(2 ** -24, 'fp16').stored, 2 ** -24);
  assert.equal(rounding(1e5, 'fp16').stored, Infinity);
  assert.equal(rounding(1e5, 'bf16').stored, 99840);
  assert.equal(FORMATS.fp16.ebits + FORMATS.fp16.mbits + 1, 16);
});

test('the formula text for each kind of pattern', () => {
  assert.equal(formula(fromHex('0000', 'fp16'), 'fp16'), '0: every exponent bit and every mantissa bit is 0');
  assert.match(formula(fromHex('0001', 'fp16'), 'fp16'), /^\(1\/1024\) × 2\^\(1 − 15\), no hidden 1$/);
  assert.match(formula(fromHex('7C00', 'fp16'), 'fp16'), /^infinity/);
  assert.match(formula(fromHex('FC00', 'fp16'), 'fp16'), /^−infinity/);
  assert.match(formula(fromHex('7E00', 'fp16'), 'fp16'), /^not a number/);
  assert.equal(formula(encode(-2.5, 'fp16'), 'fp16'), '−(1 + 256/1024) × 2^(16 − 15)');
});
