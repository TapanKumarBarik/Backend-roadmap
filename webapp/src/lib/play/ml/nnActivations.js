// The activation functions of the activation lab (widgets/nnActivationLab.js): each one and its slope as pure functions, where the slope is nearly flat or exactly zero, and the slope multiplied over layers.

export const IDS = ['sigmoid', 'tanh', 'relu', 'leaky', 'gelu', 'silu'];
/** The slope below which a region is called flat in the lab: a number chosen for the picture, not a law. */
export const FLAT = 0.05;
export const LEAKY_SLOPE = 0.01;
export const Z_RANGE = [-8, 8];

const SQRT_2PI = Math.sqrt(2 * Math.PI);

const sigmoid = (z) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));

/** The standard normal density. */
export const pdf = (z) => Math.exp(-0.5 * z * z) / SQRT_2PI;

/** The standard normal distribution function, Abramowitz and Stegun 26.2.17: absolute error below 7.5e-8. */
export function cdf(z) {
  const x = Math.abs(z);
  const t = 1 / (1 + 0.2316419 * x);
  const poly = t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const upper = pdf(x) * poly; // 1 - cdf(|z|)
  return z >= 0 ? 1 - upper : upper;
}

const FUNCTIONS = {
  sigmoid: { f: sigmoid, df: (z) => sigmoid(z) * (1 - sigmoid(z)) },
  tanh: { f: Math.tanh, df: (z) => 1 - Math.tanh(z) ** 2 },
  relu: { f: (z) => Math.max(0, z), df: (z) => (z > 0 ? 1 : 0) },
  leaky: { f: (z) => (z > 0 ? z : LEAKY_SLOPE * z), df: (z) => (z > 0 ? 1 : LEAKY_SLOPE) },
  gelu: { f: (z) => z * cdf(z), df: (z) => cdf(z) + z * pdf(z) },
  silu: { f: (z) => z * sigmoid(z), df: (z) => sigmoid(z) * (1 + z * (1 - sigmoid(z))) }
};

export function value(id, z) {
  return FUNCTIONS[id].f(z);
}

/** The slope. For ReLU the slope at exactly 0 is taken as 0, the usual convention of the frameworks. */
export function slope(id, z) {
  return FUNCTIONS[id].df(z);
}

/** 'dead': the slope is exactly 0; 'flat': it is below FLAT in size; 'live': it is not. */
export function kind(id, z) {
  const d = Math.abs(slope(id, z));
  if (d === 0) return 'dead';
  return d < FLAT ? 'flat' : 'live';
}

/** The slope multiplied once for each of n layers (every layer taken to sit at the same z), the part of a gradient that comes from the activations alone. */
export function chain(id, z, n) {
  return slope(id, z) ** n;
}

/** The stretches of [lo, hi] where the slope is dead or flat, as { from, to, dead } sampled on `steps` intervals. */
export function regions(id, lo = Z_RANGE[0], hi = Z_RANGE[1], steps = 1600) {
  const out = [];
  let open = null;
  for (let i = 0; i <= steps; i += 1) {
    const z = lo + ((hi - lo) * i) / steps;
    const k = kind(id, z);
    if (k !== 'live') {
      if (!open || open.dead !== (k === 'dead')) {
        if (open) out.push(open);
        open = { from: z, to: z, dead: k === 'dead' };
      } else open.to = z;
    } else if (open) {
      out.push(open);
      open = null;
    }
  }
  if (open) out.push(open);
  return out;
}

/** n + 1 points of the function and of its slope between lo and hi. */
export function curve(id, lo = Z_RANGE[0], hi = Z_RANGE[1], n = 160) {
  const z = [];
  for (let i = 0; i <= n; i += 1) z.push(lo + ((hi - lo) * i) / n);
  return { z, f: z.map((v) => value(id, v)), df: z.map((v) => slope(id, v)) };
}
