// NumPy's broadcasting rule as pure functions for the broadcast lab: shapes are lined up on the right, and each pair of sizes must be equal or contain a 1.

export const PRESETS = [
  { id: 'colrow', a: [3, 1], b: [1, 4] },
  { id: 'mean', a: [5, 3], b: [3] },
  { id: 'perrow', a: [4, 3], b: [4] },
  { id: 'perrowfix', a: [4, 3], b: [4, 1] },
  { id: 'image', a: [256, 256, 3], b: [3] },
  { id: 'pairs', a: [8, 1, 6, 1], b: [7, 1, 5] }
];

/** "3, 1", "(3, 1)" or "4," as a list of sizes, or null when the text is not a shape of whole numbers from 1 to 10,000,000. */
export function parseShape(text) {
  const inner = String(text).trim().replace(/^\(|\)$/g, '').trim();
  if (inner === '') return null;
  const parts = inner.split(',').map((p) => p.trim()).filter((p, i, all) => !(p === '' && i === all.length - 1));
  if (!parts.length || parts.length > 6) return null;
  const sizes = parts.map((p) => (/^\d+$/.test(p) ? Number(p) : NaN));
  return sizes.every((n) => Number.isInteger(n) && n >= 1 && n <= 10000000) ? sizes : null;
}

/** `(3, 1)`, and `(4,)` for one dimension, as NumPy prints it. */
export const showShape = (shape) => `(${shape.join(', ')}${shape.length === 1 ? ',' : ''})`;

/**
 * Line the two shapes up on the right. `rows` has one entry per axis of the result, from the left: the size in a (null where a has no such axis), the size in b,
 * the size of the result or null, whether the pair is compatible and why. `shape` is the result, or null when some pair is not compatible.
 */
export function broadcast(a, b) {
  const n = Math.max(a.length, b.length);
  const rows = [];
  let ok = true;
  for (let k = 0; k < n; k++) {
    const ia = k - (n - a.length);
    const ib = k - (n - b.length);
    const x = ia >= 0 ? a[ia] : null;
    const y = ib >= 0 ? b[ib] : null;
    let out = null;
    let why;
    if (x === null) { out = y; why = 'missing'; }
    else if (y === null) { out = x; why = 'missing'; }
    else if (x === y) { out = x; why = 'equal'; }
    else if (x === 1) { out = y; why = 'stretch-a'; }
    else if (y === 1) { out = x; why = 'stretch-b'; }
    else { why = 'clash'; ok = false; }
    rows.push({ a: x, b: y, out, why, fromRight: n - k });
  }
  return { rows, shape: ok ? rows.map((r) => r.out) : null };
}

export const countOf = (shape) => shape.reduce((p, s) => p * s, 1);
