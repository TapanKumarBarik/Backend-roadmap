// Gradient descent on the mean squared error of one straight line, J(b, w) = mean((b + w*x - y)^2).
// For this loss the data enter only through five averages, so the whole lab runs from them: no rows are needed, and the gradient is the exact one.

// The five points of the lesson (Module 03.00) and the 235 households of the Engel data (statsmodels), as averages of x, x*x, y, x*y and y*y.
export const DATASETS = {
  five: { id: 'five', mx: 3, mxx: 11, my: 4, mxy: 13.8, myy: 18 },
  engel: { id: 'engel', mx: 982.4730439931191, mxx: 1233706.7504169897, my: 624.1501113133555, mxy: 743458.4903238474, myy: 465666.60527870845 }
};

export const VIEWS = ['raw', 'centred', 'standardised'];

/** The same data in three coordinate systems for x: as measured, with the mean subtracted, and with the mean subtracted and the spread divided out. */
export function viewOf(data, kind) {
  const variance = data.mxx - data.mx * data.mx;
  const c = kind === 'raw' ? 0 : data.mx;
  const s = kind === 'standardised' ? Math.sqrt(variance) : 1;
  const mean = (data.mx - c) / s;
  const spread = variance / (s * s); // the variance of the transformed x, computed without cancelling two large numbers
  return { kind, mean, spread, mxx: spread + mean * mean, cov: (data.mxy - data.mx * data.my) / s, my: data.my, mxy: (data.mxy - c * data.my) / s, myy: data.myy };
}

/** The Hessian of J is 2 [[1, m], [m, mxx]]. Its eigenvalues set the speed limit (2 / largest) and the pace (the ratio). */
export function curvature(v) {
  const a = 2;
  const b = 2 * v.mean;
  const d = 2 * v.mxx;
  const det = 4 * v.spread;
  const mid = (a + d) / 2;
  const radius = Math.hypot((a - d) / 2, b);
  const hi = mid + radius;
  const lo = det / hi;
  return { hi, lo, kappa: hi / lo, limit: 2 / hi, best: 2 / (hi + lo), angle: 0.5 * Math.atan2(2 * b, a - d) };
}

/** The line that minimises J, as (intercept, slope) in this view. */
export function optimum(v) {
  const w = v.cov / v.spread;
  return { b: v.my - w * v.mean, w };
}

/** The exact gradient of J at (b, w). */
export function gradient(v, b, w) {
  return { gb: 2 * (b + w * v.mean - v.my), gw: 2 * (b * v.mean + w * v.mxx - v.mxy) };
}

/** How far J is above its minimum: (theta - theta*)' (H/2) (theta - theta*), which has no cancellation. */
export function gap(v, at, b, w) {
  const db = b - at.b;
  const dw = w - at.w;
  return db * db + 2 * v.mean * db * dw + v.mxx * dw * dw;
}

/** The factor by which the error shrinks each step along the worst direction: max |1 - eta * lambda|. */
export function rate(eta, curve) {
  return Math.max(Math.abs(1 - eta * curve.lo), Math.abs(1 - eta * curve.hi));
}

/** Steps to cut the error by `factor`, from the rate; Infinity when the rate is 1 or more. */
export function stepsToShrink(eta, curve, factor = 1000) {
  const r = rate(eta, curve);
  if (r >= 1) return Infinity;
  if (r === 0) return 1;
  return Math.log(1 / factor) / Math.log(r);
}

/** Run `steps` steps from `start`; stops early when the numbers blow up. Returns every point, the start first. */
export function run(v, start, eta, steps) {
  const path = [{ b: start.b, w: start.w }];
  let { b, w } = start;
  for (let t = 0; t < steps; t++) {
    const { gb, gw } = gradient(v, b, w);
    b -= eta * gb;
    w -= eta * gw;
    if (!Number.isFinite(b) || !Number.isFinite(w) || Math.abs(b) > 1e150 || Math.abs(w) > 1e150) return { path, blown: true };
    path.push({ b, w });
  }
  return { path, blown: false };
}

/** The contour of J at `level` above the minimum, as points (theta* + R(angle) diag(a1, a2) (cos t, sin t)). */
export function contour(v, at, curve, level, points = 96) {
  // J - J* = (theta - theta*)' A (theta - theta*) with A = H / 2 = [[1, m], [m, mxx]]: the steep direction has the larger eigenvalue of A.
  const bigA = (1 + v.mxx) / 2 + Math.hypot((1 - v.mxx) / 2, v.mean);
  const smallA = v.spread / bigA;
  const along = Math.sqrt(level / bigA);
  const across = Math.sqrt(level / smallA);
  const cos = Math.cos(curve.angle);
  const sin = Math.sin(curve.angle);
  return Array.from({ length: points + 1 }, (_, k) => {
    const t = (2 * Math.PI * k) / points;
    const p = along * Math.cos(t);
    const q = across * Math.sin(t);
    return { b: at.b + cos * p - sin * q, w: at.w + sin * p + cos * q };
  });
}
