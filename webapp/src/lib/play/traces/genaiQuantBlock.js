// GGML's Q8_0 and Q4_0 block formats as lesson 15 of the training track implements them in ggml_blocks.py (the reference code in llama.cpp's ggml-quants.c): 32 weights share one
// 16-bit scale; Q8_0 stores each weight as an int8, Q4_0 as a nibble. Pure functions, no DOM. genaiQuantBlock.test.js pins them to the lesson's printed output.
// The weights are random.Random(0).gauss(0, 0.02), 16,384 of them, as the lesson draws them.

import { pyRandom } from './genaiPyRandom.js';

export const QK = 32;
export const SPREAD = 0.02;
export const FORMATS = ['q8_0', 'q4_0'];

/** C's roundf: half away from zero. */
export const roundf = (v) => (v >= 0 ? Math.floor(v + 0.5) : -Math.floor(-v + 0.5));

/** The exponent e with 2^e <= a < 2^(e+1), for a > 0. */
function exponentOf(a) {
  let e = Math.floor(Math.log2(a));
  if (2 ** e > a) e -= 1;
  if (2 ** (e + 1) <= a) e += 1;
  return e;
}

/** The IEEE half-precision number nearest to x (ties to even): what struct.pack("<e", x) keeps. Returns { value, bits }. */
export function toHalf(x) {
  if (x === 0 || !Number.isFinite(x)) return { value: x, bits: x === 0 && Object.is(x, -0) ? 0x8000 : 0 };
  const neg = x < 0;
  const a = Math.abs(x);
  const sign = neg ? 0x8000 : 0;
  if (a >= 65520) return { value: neg ? -Infinity : Infinity, bits: sign | 0x7c00 };
  const e = Math.max(-14, exponentOf(a));
  const quantum = 2 ** (e - 10);
  const m = a / quantum;
  const lo = Math.floor(m);
  const diff = m - lo;
  const r = diff > 0.5 ? lo + 1 : diff < 0.5 ? lo : (lo % 2 === 0 ? lo : lo + 1);
  const value = (neg ? -1 : 1) * r * quantum;
  // a normal number has r in [1024, 2048]; r = 2048 carries into the next exponent
  const bits = r < 1024 ? sign | r : r >= 2048 ? sign | ((e + 1 + 15) << 10) : sign | ((e + 15) << 10) | (r - 1024);
  return { value, bits };
}

const hex2 = (b) => b.toString(16).padStart(2, '0');
const scaleBytes = (bits) => [bits & 255, bits >> 8]; // little endian, as "<e"

/** Q8_0: one block of 32 floats to { d (exact), scale (the fp16 that is stored), codes (int8), bytes (34) }. */
export function q8(x) {
  const amax = Math.max(...x.map(Math.abs));
  const d = amax / 127;
  const inv = d ? 1 / d : 0;
  const codes = x.map((v) => roundf(v * inv));
  const half = toHalf(d);
  return { amax, d, scale: half.value, codes, bytes: [...scaleBytes(half.bits), ...codes.map((c) => c & 255)] };
}

/** Q4_0: one block of 32 floats to { signed (the weight of largest magnitude, sign kept), d, scale, nibbles (0 to 15), bytes (18) }. */
export function q4(x) {
  let amax = 0;
  let signed = 0;
  for (const v of x) if (amax < Math.abs(v)) { amax = Math.abs(v); signed = v; }
  const d = signed / -8;
  const inv = d ? 1 / d : 0;
  const nib = (v) => Math.min(15, Math.trunc(v * inv + 8.5));
  const nibbles = x.map(nib);
  const half = toHalf(d);
  const packed = Array.from({ length: 16 }, (_, j) => nibbles[j] | (nibbles[j + 16] << 4));
  return { amax, signed, d, scale: half.value, nibbles, codes: nibbles.map((n) => n - 8), bytes: [...scaleBytes(half.bits), ...packed] };
}

/** The 32 numbers a stored block gives back: the fp16 scale times each integer code. */
export const restore = (q) => q.codes.map((c) => q.scale * c);

export const quantize = (format, x) => (format === 'q8_0' ? q8(x) : q4(x));
export const hex = (bytes) => bytes.map(hex2).join('');

/** The lesson's stand-in weights: random.Random(0).gauss(0, 0.02). */
export function weights(n = 32 * 512) {
  const rng = pyRandom(0);
  return Array.from({ length: n }, () => rng.gauss(0, SPREAD));
}

const cache = new Map();
/** Quantizes all of the 512 blocks: bytes, bits a weight, RMS error, and the error relative to the weights' spread. */
export function wholeMatrix(format) {
  if (cache.has(format)) return cache.get(format);
  const w = weights();
  let bytes = 0;
  let sq = 0;
  for (let s = 0; s < w.length; s += QK) {
    const block = w.slice(s, s + QK);
    const q = quantize(format, block);
    bytes += q.bytes.length;
    const back = restore(q);
    for (let i = 0; i < QK; i += 1) sq += (block[i] - back[i]) ** 2;
  }
  const rmse = Math.sqrt(sq / w.length);
  const result = { blocks: w.length / QK, bytesPerBlock: bytes / (w.length / QK), bytes, bits: (8 * bytes) / w.length, rmse, relative: rmse / SPREAD, fp16Bytes: 2 * w.length };
  cache.set(format, result);
  return result;
}

/** The first block of the matrix, the one lesson 15 prints. */
export const firstBlock = () => weights(QK);
