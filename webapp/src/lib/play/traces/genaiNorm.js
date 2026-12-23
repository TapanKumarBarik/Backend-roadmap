// LayerNorm and RMSNorm of one token, as lesson 13 of the Transformer architecture track writes them (its Sections 2, 3 and 3b and its float16 checkpoint). Pure functions.

export const LESSON_X = [2, -1, 3, -2];
export const FLOAT16_MAX = 65504;

/** The epsilons the lesson meets: GPT-2 and Llama 3 (1e-5), T5 (1e-6), BERT (1e-12), the 1e-8 that is 0 in float16, and none at all. */
export const EPSILONS = [1e-5, 1e-6, 1e-8, 1e-12, 0];

/** x scaled and then shifted: `scale * x + offset`, entry by entry. */
export const transform = (x, scale = 1, offset = 0) => x.map((v) => scale * v + offset);

export const length = (v) => Math.sqrt(v.reduce((s, t) => s + t * t, 0));

/** LayerNorm: subtract the token's mean, divide by sqrt(variance + eps), then gamma times it plus beta. A variance of 0 with eps 0 divides 0 by 0 (NaN), as it would in any language. */
export function layerNorm(x, { eps = 1e-5, gamma = 1, beta = 0 } = {}) {
  const n = x.length;
  const mean = x.reduce((a, b) => a + b, 0) / n;
  const variance = x.reduce((s, v) => s + (v - mean) ** 2, 0) / n;
  const scale = Math.sqrt(variance + eps);
  return { out: x.map((v) => (gamma * (v - mean)) / scale + beta), mean, variance };
}

/** RMSNorm: divide by sqrt(mean of the squares + eps), then gamma times it. No mean subtracted, no beta. */
export function rmsNorm(x, { eps = 1e-5, gamma = 1 } = {}) {
  const meanSquare = x.reduce((s, v) => s + v * v, 0) / x.length;
  const scale = Math.sqrt(meanSquare + eps);
  return { out: x.map((v) => (gamma * v) / scale), meanSquare };
}

/** What a normalized vector looks like from the outside: its mean, its mean of squares, its length (ideal sqrt(n)). */
export function describe(v) {
  const n = v.length;
  return { mean: v.reduce((a, b) => a + b, 0) / n, meanSquare: v.reduce((s, t) => s + t * t, 0) / n, length: length(v) };
}

/** The part of the mean square that is the mean: mean^2 / mean square. RMSNorm divides by the whole thing, LayerNorm by the rest (the variance); mean square = variance + mean^2. */
export function meanShare(x) {
  const n = x.length;
  const mean = x.reduce((a, b) => a + b, 0) / n;
  const ms = x.reduce((s, v) => s + v * v, 0) / n;
  return ms === 0 ? 0 : (mean * mean) / ms;
}

/** A residual stream whose entry `index` has grown to `size` (the others unchanged), and what that does: that entry's share of the sum of squares, and whether its square fits float16. */
export function hugeStream(x, index, size) {
  const stream = x.slice();
  stream[index] = size;
  const total = stream.reduce((s, v) => s + v * v, 0);
  return { stream, share: (size * size) / total, square: size * size, overflowsFloat16: size * size > FLOAT16_MAX };
}

/** Whether a norm output has any entry that is not a finite number. */
export const hasNaN = (v) => v.some((t) => !Number.isFinite(t));
