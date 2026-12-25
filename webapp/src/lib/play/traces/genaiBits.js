// The bit fields of FP32, FP16 and BF16 (lesson 06 of the GPU track): rebuild a number from its sign, exponent and mantissa, and round a number to the nearest pattern, ties to even.
// The lesson's own Python (Program 1, lab Step 1) does the same; the test file pastes what it printed. No DOM here.

export const FORMATS = {
  fp32: { name: 'FP32', ebits: 8, mbits: 23 },
  fp16: { name: 'FP16', ebits: 5, mbits: 10 },
  bf16: { name: 'BF16', ebits: 8, mbits: 7 }
};

const bias = (f) => 2 ** (f.ebits - 1) - 1;
const width = (f) => 1 + f.ebits + f.mbits;

/** Round half to even, the way hardware rounds. */
function roundEven(x) {
  const r = Math.round(x);
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
}

/** The three fields of a pattern given as a 0/1 array (first element = sign). */
export function split(bits, key) {
  const f = FORMATS[key];
  return { sign: bits.slice(0, 1), exp: bits.slice(1, 1 + f.ebits), man: bits.slice(1 + f.ebits) };
}

const toInt = (bits) => bits.reduce((n, b) => n * 2 + b, 0);

/** What a pattern means: its value, which kind of number it is, and the formula that rebuilds it. */
export function decode(bits, key) {
  const f = FORMATS[key];
  const { sign, exp, man } = split(bits, key);
  const e = toInt(exp);
  const m = toInt(man);
  const b = bias(f);
  const s = sign[0] ? -1 : 1;
  const top = 2 ** f.ebits - 1;
  const den = 2 ** f.mbits;
  if (e === top) return { kind: m === 0 ? 'inf' : 'nan', value: m === 0 ? s * Infinity : NaN, e, m, bias: b, den };
  if (e === 0) return { kind: m === 0 ? 'zero' : 'subnormal', value: s * (m / den) * 2 ** (1 - b), e, m, bias: b, den };
  return { kind: 'normal', value: s * (1 + m / den) * 2 ** (e - b), e, m, bias: b, den };
}

/** The pattern nearest to x (ties to even); infinity when x is too large, NaN as the quiet NaN. */
export function encode(x, key) {
  const f = FORMATS[key];
  const b = bias(f);
  const out = new Array(width(f)).fill(0);
  const put = (neg, e, m) => {
    out[0] = neg ? 1 : 0;
    for (let i = 0; i < f.ebits; i++) out[1 + i] = (e >> (f.ebits - 1 - i)) & 1;
    for (let i = 0; i < f.mbits; i++) out[1 + f.ebits + i] = Math.floor(m / 2 ** (f.mbits - 1 - i)) % 2;
    return out;
  };
  if (Number.isNaN(x)) return put(false, 2 ** f.ebits - 1, 2 ** (f.mbits - 1));
  const neg = x < 0 || Object.is(x, -0);
  let a = Math.abs(x);
  if (key === 'bf16') a = Math.fround(a); // the lesson's BF16 is FP32 rounded again: the same two steps, so the same last digit
  if (a === Infinity) return put(neg, 2 ** f.ebits - 1, 0);
  if (a === 0) return put(neg, 0, 0);
  let e = Math.floor(Math.log2(a));
  if (2 ** e > a) e -= 1;
  if (2 ** (e + 1) <= a) e += 1;
  if (e < 1 - b) { // subnormal range: one fixed step
    const q = roundEven(a / 2 ** (1 - b - f.mbits));
    return q === 2 ** f.mbits ? put(neg, 1, 0) : put(neg, 0, q);
  }
  let q = roundEven(a / 2 ** (e - f.mbits));
  if (q === 2 ** (f.mbits + 1)) { e += 1; q = 2 ** f.mbits; }
  if (e + b >= 2 ** f.ebits - 1) return put(neg, 2 ** f.ebits - 1, 0);
  return put(neg, e + b, q - 2 ** f.mbits);
}

/** A pattern from a hexadecimal word such as 0x4680. */
export function fromHex(hex, key) {
  const n = BigInt(`0x${hex}`);
  const w = width(FORMATS[key]);
  return Array.from({ length: w }, (_, i) => Number((n >> BigInt(w - 1 - i)) & 1n));
}

/** The pattern as hexadecimal digits, padded to the format's width. */
export function toHex(bits) {
  let n = 0n;
  for (const b of bits) n = n * 2n + BigInt(b);
  return n.toString(16).toUpperCase().padStart(Math.ceil(bits.length / 4), '0');
}

/** The gap between this value and the next one up: 2^(e - m) for a normal number, the fixed subnormal step below the smallest normal one. */
export function stepAt(bits, key) {
  const f = FORMATS[key];
  const d = decode(bits, key);
  if (d.kind === 'inf' || d.kind === 'nan') return null;
  const e = d.kind === 'normal' ? d.e : 1;
  return 2 ** (e - bias(f) - f.mbits);
}

/** The formula that rebuilds the number, as the lesson writes it: (1 + 640/1024) × 2^(17 − 15). */
export function formula(bits, key) {
  const d = decode(bits, key);
  const sign = bits[0] ? '−' : '';
  if (d.kind === 'inf') return `${sign}infinity: every exponent bit is 1 and the mantissa is 0`;
  if (d.kind === 'nan') return 'not a number: every exponent bit is 1 and the mantissa is not 0';
  if (d.kind === 'zero') return `${sign}0: every exponent bit and every mantissa bit is 0`;
  if (d.kind === 'subnormal') return `${sign}(${d.m}/${d.den}) × 2^(1 − ${d.bias}), no hidden 1`;
  return `${sign}(1 + ${d.m}/${d.den}) × 2^(${d.e} − ${d.bias})`;
}

/** A number the way Python's repr writes it (the lesson prints these): shortest digits that read back the same, an exponent below 1e-4 and from 1e16. */
export function repr(v) {
  if (Number.isNaN(v)) return 'nan';
  if (!Number.isFinite(v)) return v > 0 ? 'inf' : '-inf';
  const a = Math.abs(v);
  if (a !== 0 && (a < 1e-4 || a >= 1e16)) return v.toExponential().replace(/e([+-])(\d)$/, 'e$10$2');
  return Number.isInteger(v) ? `${Object.is(v, -0) ? '-' : ''}${v}.0` : String(v);
}

/** The lesson's four values and its special FP16 patterns. */
export const EXAMPLES = [1.0, -2.5, 0.1, 65504, Math.PI];
export const SPECIAL_FP16 = [
  ['+0', '0000'], ['-0', '8000'], ['smallest subnormal', '0001'], ['largest subnormal', '03FF'],
  ['smallest normal', '0400'], ['largest finite', '7BFF'], ['+inf', '7C00'], ['a NaN', '7E00']
];

/** What rounding x to this format did. */
export function rounding(x, key) {
  const bits = encode(x, key);
  const stored = decode(bits, key).value;
  const error = Number.isFinite(stored) && Number.isFinite(x) ? Math.abs(x - stored) : null;
  return { bits, stored, error, relative: error !== null && x !== 0 ? error / Math.abs(x) : null };
}
