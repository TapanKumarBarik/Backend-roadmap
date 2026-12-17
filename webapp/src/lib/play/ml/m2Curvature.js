// Curvature of a quadratic bowl f(x) = 1/2 x^T H x in two dimensions. H = R diag(a, b) R^T: its eigenvalues are a and b, rotated by `angle` degrees.

export const START = [0.9, 0.9];

/** The Hessian with eigenvalues a and b whose first eigenvector points `angle` degrees from the x axis. */
export function hessian(a, b, angle) {
  const t = (angle * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  return [[a * c * c + b * s * s, (a - b) * c * s], [(a - b) * c * s, a * s * s + b * c * c]];
}

/** Eigenvalues of a symmetric 2x2 matrix, smallest first. */
export function eigen(h) {
  const mid = (h[0][0] + h[1][1]) / 2;
  const rad = Math.hypot((h[0][0] - h[1][1]) / 2, h[0][1]);
  return [mid - rad, mid + rad];
}

/** What the stationary point at the origin is, from the signs of the eigenvalues. */
export function classify(lo, hi, tol = 1e-9) {
  if (lo > tol) return 'minimum';
  if (hi < -tol) return 'maximum';
  if (lo < -tol && hi > tol) return 'saddle';
  return 'flat';
}

/** The largest safe fixed step 2 / lambda_max, or null when no direction curves upwards. */
export const stepLimit = (hi) => (hi > 0 ? 2 / hi : null);

export const f = (h, x) => 0.5 * (x[0] * (h[0][0] * x[0] + h[0][1] * x[1]) + x[1] * (h[1][0] * x[0] + h[1][1] * x[1]));

/** `steps` steps of gradient descent from `start`; the first point is the start. */
export function path(h, eta, steps, start = START) {
  const pts = [start];
  let x = start;
  for (let i = 0; i < steps; i++) {
    x = [x[0] - eta * (h[0][0] * x[0] + h[0][1] * x[1]), x[1] - eta * (h[1][0] * x[0] + h[1][1] * x[1])];
    pts.push(x);
    if (!Number.isFinite(x[0]) || Math.hypot(x[0], x[1]) > 1e12) break;
  }
  return pts;
}

/** Steps until the distance to the minimum has shrunk by `factor`; Infinity if it never does within `cap`. */
export function stepsToShrink(h, eta, factor = 1e-3, cap = 100000, start = START) {
  const target = Math.hypot(...start) * factor;
  let x = start;
  for (let i = 1; i <= cap; i++) {
    x = [x[0] - eta * (h[0][0] * x[0] + h[0][1] * x[1]), x[1] - eta * (h[1][0] * x[0] + h[1][1] * x[1])];
    if (Math.hypot(x[0], x[1]) < target) return i;
    if (!Number.isFinite(x[0]) || Math.hypot(x[0], x[1]) > 1e12) return Infinity;
  }
  return Infinity;
}

/** The fixed step that contracts the slowest direction the most: 2 / (lambda_max + lambda_min). */
export const bestStep = (lo, hi) => 2 / (hi + lo);
