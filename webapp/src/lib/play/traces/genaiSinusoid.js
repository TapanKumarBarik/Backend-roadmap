// The sinusoidal table of "Attention Is All You Need" as lesson 10 of track 02 computes it: PE(pos, 2i) = sin(pos / base^(2i/d)), PE(pos, 2i+1) = cos(same angle), for i = 0 .. d/2 - 1.
// Everything here is the lesson's own arithmetic (its Section 4 program), parameterised by d_model and the base so a reader can move them.

export const D_CHOICES = [8, 16, 32, 64, 128, 256, 512];
export const BASES = [100, 1000, 10000, 100000, 500000, 1000000];
export const LESSON = { d: 512, base: 10000 };

/** The paper's row for one position: [sin, cos] for pair 0, then pair 1, and so on. */
export function peRow(pos, d, base = 10000) {
  const row = [];
  for (let i = 0; i < d / 2; i += 1) {
    const angle = pos / base ** ((2 * i) / d);
    row.push(Math.sin(angle), Math.cos(angle));
  }
  return row;
}

/** The rows for positions 0 .. count - 1. */
export const peTable = (count, d, base = 10000) => Array.from({ length: count }, (_, pos) => peRow(pos, d, base));

/** The speed of pair i in radians per position: base^(-2i/d). */
export const speed = (i, d, base = 10000) => 1 / base ** ((2 * i) / d);

/** The wavelength of pair i: positions per full turn, 2 pi x base^(2i/d). */
export const wavelength = (i, d, base = 10000) => 2 * Math.PI * base ** ((2 * i) / d);

export const wavelengths = (d, base = 10000) => Array.from({ length: d / 2 }, (_, i) => wavelength(i, d, base));

/** The three pairs the lesson prints at d = 512 (pair 0, pair 128, the last), plus how many pairs complete a turn inside `window` positions. */
export function wavelengthFacts(d, base, window) {
  const w = wavelengths(d, base);
  const middle = Math.round(w.length / 2);
  return {
    pairs: w.length,
    first: w[0],
    middle: { index: middle, value: w[middle] },
    last: { index: w.length - 1, value: w[w.length - 1] },
    limit: 2 * Math.PI * base,
    turned: w.filter((x) => x <= window).length
  };
}

export const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);

/** The paper's property for one position and one offset: row(pos + k) against row(pos) turned pair by pair through the angle k x speed. Per pair, the angle and the gap. */
export function shiftTest(pos, k, d, base = 10000) {
  const a = peRow(pos, d, base);
  const b = peRow(pos + k, d, base);
  const pairs = [];
  let worst = 0;
  for (let i = 0; i < d / 2; i += 1) {
    const w = speed(i, d, base);
    const s = a[2 * i];
    const c = a[2 * i + 1];
    const rotSin = s * Math.cos(k * w) + c * Math.sin(k * w);
    const rotCos = c * Math.cos(k * w) - s * Math.sin(k * w);
    const gap = Math.max(Math.abs(rotSin - b[2 * i]), Math.abs(rotCos - b[2 * i + 1]));
    worst = Math.max(worst, gap);
    pairs.push({ i, angle: k * w, turns: (k * w) / (2 * Math.PI), wavelength: wavelength(i, d, base), sin: s, cos: c, nextSin: b[2 * i], nextCos: b[2 * i + 1], rotSin, rotCos, gap });
  }
  return { pairs, worst, dotNow: dot(a, b), dotAtZero: dot(peRow(0, d, base), peRow(k, d, base)) };
}

/** The lesson's check: the largest gap over `positions` positions and offsets 1 .. `offsets` (100 x 20 at d = 64 in the lesson). */
export function worstGap(d, base = 10000, positions = 100, offsets = 20) {
  let worst = 0;
  for (let pos = 0; pos < positions; pos += 1) {
    for (let k = 1; k <= offsets; k += 1) worst = Math.max(worst, shiftTest(pos, k, d, base).worst);
  }
  return worst;
}

/** The dot product of two position vectors, divided by d/2: 1 at offset 0, falling as the offset grows (the lesson prints d = 128 for k = 0 .. 256). */
export const similarity = (k, d, base = 10000) => dot(peRow(0, d, base), peRow(k, d, base)) / (d / 2);

/** The table cells for a picture: value in [-1, 1] for each position and dimension. */
export const cell = (pos, dim, d, base) => {
  const i = Math.floor(dim / 2);
  const angle = pos / base ** ((2 * i) / d);
  return dim % 2 === 0 ? Math.sin(angle) : Math.cos(angle);
};
