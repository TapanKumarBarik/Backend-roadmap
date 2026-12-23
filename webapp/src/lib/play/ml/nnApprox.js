/* Maths of the width and depth lab (lesson neural-networks/00/07).
   Width: a one-hidden-layer ReLU network that passes through a target at m + 1 equally spaced knots.
   Depth: the triangle ("tent") function composed with itself k times. */

export const TARGETS = {
  sine: (x) => Math.sin(2 * Math.PI * x),
  parabola: (x) => x * x,
  bump: (x) => Math.exp(-(((x - 0.5) / 0.12) ** 2))
};

const relu = (z) => (z > 0 ? z : 0);

/** Kinks, start value and output weights of the m-unit interpolant of f on [0, 1]. */
export function buildInterpolant(f, m) {
  const h = 1 / m;
  const knots = Array.from({ length: m + 1 }, (_, i) => i * h);
  const ys = knots.map(f);
  const slopes = Array.from({ length: m }, (_, i) => (ys[i + 1] - ys[i]) / h);
  const weights = slopes.map((s, i) => (i === 0 ? s : s - slopes[i - 1]));
  return { kinks: knots.slice(0, m), y0: ys[0], weights };
}

export function evaluate(model, x) {
  let y = model.y0;
  for (let i = 0; i < model.kinks.length; i += 1) y += model.weights[i] * relu(x - model.kinks[i]);
  return y;
}

/** Largest gap between the target and the interpolant over a grid of `points` points on [0, 1]. */
export function maxError(f, m, points = 2001) {
  const model = buildInterpolant(f, m);
  let worst = 0;
  for (let j = 0; j < points; j += 1) {
    const x = j / (points - 1);
    worst = Math.max(worst, Math.abs(evaluate(model, x) - f(x)));
  }
  return worst;
}

/** Number of numbers in a 1 - m - 1 network (m weights and m biases in, m weights and one bias out). */
export const parameterCount = (m) => 3 * m + 1;

export const tent = (x) => (x < 0.5 ? 2 * x : 2 * (1 - x));

export function tentIterate(x, k) {
  let v = x;
  for (let i = 0; i < k; i += 1) v = tent(v);
  return v;
}

/** The corners of the k-fold tent: at j / 2^k the value is 1 for odd j and 0 for even j. */
export function tentCorners(k) {
  const n = 2 ** k;
  return Array.from({ length: n + 1 }, (_, j) => ({ x: j / n, y: j % 2 }));
}

export const tentFacts = (k) => ({
  pieces: 2 ** k,
  deepUnits: 2 * k,
  // one hidden layer with m units has at most m kinks, hence at most m + 1 pieces
  shallowAtLeast: 2 ** k - 1
});
