// NF4, the 4-bit data type of the QLoRA paper, rebuilt the way lesson 13 of the training track rebuilds it in nf4_from_scratch.py: 16 levels from quantiles of a normal
// distribution (8 above zero, 7 below, an exact 0), scaled to [-1, 1]; blocks of weights, one absmax scale per block; the round-trip error against 16 evenly spaced levels.
// Pure functions, no DOM. genaiNf4.test.js pins them to the lesson's printed output. The weights are random.Random(0).gauss(0, 0.02), as the lesson draws them.

import { pyRandom } from './genaiPyRandom.js';

// Python's statistics.NormalDist().inv_cdf: Wichura's Algorithm AS241, with the coefficients CPython uses (the central branch, and the two tail branches).
const C_NUM = [2509.0809287301227, 33430.57558358813, 67265.7709270087, 45921.95393154987, 13731.69376550946, 1971.5909503065513, 133.14166789178438, 3.3871328727963665];
const C_DEN = [5226.495278852854, 28729.085735721943, 39307.89580009271, 21213.794301586597, 5394.196021424751, 687.1870074920579, 42.31333070160091, 1.0];
const M_NUM = [0.0007745450142783414, 0.022723844989269184, 0.2417807251774506, 1.2704582524523684, 3.6478483247632045, 5.769497221460691, 4.630337846156546, 1.4234371107496835];
const M_DEN = [1.0507500716444169e-09, 0.0005475938084995345, 0.015198666563616457, 0.14810397642748008, 0.6897673349851, 1.6763848301838038, 2.053191626637759, 1.0];
const T_NUM = [2.0103343992922881e-07, 2.7115555687434876e-05, 0.0012426609473880784, 0.026532189526576124, 0.29656057182850487, 1.7848265399172913, 5.463784911164114, 6.657904643501103];
const T_DEN = [2.0442631033899397e-15, 1.421511758316446e-07, 1.8463183175100548e-05, 0.0007868691311456133, 0.014875361290850615, 0.1369298809227358, 0.599832206555888, 1.0];
const horner = (c, r) => c.reduce((acc, k) => acc * r + k);

export function invCdf(p) {
  const q = p - 0.5;
  if (Math.abs(q) <= 0.425) {
    const r = 0.180625 - q * q;
    return (horner(C_NUM, r) * q) / horner(C_DEN, r);
  }
  let r = Math.sqrt(-Math.log(q <= 0 ? p : 1 - p));
  let x;
  if (r <= 5) { r -= 1.6; x = horner(M_NUM, r) / horner(M_DEN, r); } else { r -= 5; x = horner(T_NUM, r) / horner(T_DEN, r); }
  return q < 0 ? -x : x;
}

/** Appendix E of the QLoRA paper: the 16 NF4 levels. */
export const PAPER = [-1.0, -0.6961928009986877, -0.5250730514526367, -0.39491748809814453, -0.28444138169288635, -0.18477343022823334, -0.09105003625154495, 0.0, 0.07958029955625534,
  0.16093020141124725, 0.24611230194568634, 0.33791524171829224, 0.44070982933044434, 0.5626170039176941, 0.7229568362236023, 1.0];

const lin = (a, b, n) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));

/** The 16 levels rebuilt from the recipe (the spacing constant 0.9677083 is the one the lesson uses). */
export function nf4(offset = 0.9677083) {
  const pos = lin(offset, 0.5, 9).slice(0, -1).map(invCdf);
  const neg = lin(offset, 0.5, 8).slice(0, -1).map((p) => -invCdf(p));
  const codes = [...neg, 0, ...pos].sort((a, b) => a - b);
  const top = Math.max(...codes.map(Math.abs));
  return codes.map((c) => c / top);
}

export const NF4 = nf4();
export const UNIFORM = Array.from({ length: 16 }, (_, i) => -1 + (2 * i) / 15);
export const BLOCKS = [64, 256, 4096, 16384];
export const OUTLIER = { index: 5, value: 0.4 };

/** The largest gap between the rebuilt levels and the paper's table. */
export const paperGap = () => Math.max(...NF4.map((v, i) => Math.abs(v - PAPER[i])));

/** The index of the level nearest to v (the first one on a tie below, as the lesson's bisect version does). */
export function nearest(levels, v) {
  let lo = 0;
  let hi = levels.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (levels[mid] < v) lo = mid + 1; else hi = mid; }
  if (lo === 0) return 0;
  if (lo === levels.length) return levels.length - 1;
  return Math.abs(levels[lo] - v) < Math.abs(levels[lo - 1] - v) ? lo : lo - 1;
}

/** What one weight becomes in a block whose largest magnitude is `scale`: the level it rounds to, and the value it comes back as. */
export function roundOne(levels, v, scale) {
  const index = nearest(levels, v / scale);
  return { index, level: levels[index], back: scale * levels[index] };
}

/** Quantize and restore every block of `w` with one absmax scale per block. */
export function roundtrip(w, levels, block) {
  const out = [];
  for (let s = 0; s < w.length; s += block) {
    const b = w.slice(s, s + block);
    const scale = Math.max(...b.map(Math.abs)) || 1;
    for (const v of b) out.push(scale * levels[nearest(levels, v / scale)]);
  }
  return out;
}

export function rmse(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i += 1) s += (a[i] - b[i]) ** 2;
  return Math.sqrt(s / a.length);
}

/** The lesson's stand-in weight matrix: 16,384 numbers from random.Random(0).gauss(0, 0.02). */
export function weights(n = 16384) {
  const rng = pyRandom(0);
  return Array.from({ length: n }, () => rng.gauss(0, 0.02));
}

const cache = new Map();
/** The error of NF4 and of 16 even levels at one block size, with and without the single outlier (measured on the other weights, as the lesson does). */
export function errorAt(block, outlier) {
  const key = `${block}/${outlier}`;
  if (cache.has(key)) return cache.get(key);
  if (!cache.has('w')) cache.set('w', weights());
  const w0 = cache.get('w');
  const w = outlier ? w0.map((v, i) => (i === OUTLIER.index ? OUTLIER.value : v)) : w0;
  const keep = w.map((_, i) => i).filter((i) => !(outlier && i === OUTLIER.index));
  const part = (a) => keep.map((i) => a[i]);
  const result = {};
  for (const [name, levels] of [['nf4', NF4], ['uniform', UNIFORM]]) result[name] = rmse(part(w), part(roundtrip(w, levels, block)));
  cache.set(key, result);
  return result;
}

/** Bits a weight costs: a 4-bit code plus one 32-bit scale for each block (lesson 13's qlora_memory.py). */
export const bitsPerWeight = (block) => 4 + 32 / block;

/** How the levels sit: the distance between each level and the next. */
export const gaps = (levels) => levels.slice(1).map((v, i) => v - levels[i]);

/**
 * The first block (it holds weight 5, where the outlier sits when it is switched on): its scale (the largest magnitude in it), the first level above zero in the units of
 * the weights (scale x 0.0796 for NF4), and how many of its weights come back as exactly zero.
 */
export function outlierBlock(block, outlier) {
  errorAt(block, outlier);
  const w0 = weights();
  const w = outlier ? w0.map((v, i) => (i === OUTLIER.index ? OUTLIER.value : v)) : w0;
  const part = w.slice(0, block);
  const scale = Math.max(...part.map(Math.abs));
  const zeros = (levels) => part.filter((v) => levels[nearest(levels, v / scale)] === 0).length;
  return { size: block, scale, stepNf4: scale * NF4[8], zerosNf4: zeros(NF4) };
}
