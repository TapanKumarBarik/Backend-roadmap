// The kernel lab's maths: a decision value is a sum of kernel terms over the support vectors, f(x) = sum_i coef_i K(x_i, x) + b.
// The models (support vectors, coefficients, intercepts) were fitted by scikit-learn and are stored in m3KernelSurfaceData.js; nothing here fits a model.
import { CS, GAMMAS, LINEAR, POINTS, RBF, TEST_SIZE } from './m3KernelSurfaceData.js';

export { CS, GAMMAS, POINTS, TEST_SIZE };

/** The RBF kernel for a squared distance. */
export const rbf = (gamma, d2) => Math.exp(-gamma * d2);

/**
 * The stored model for a kernel ('rbf' or 'linear'), gamma index and C index (gamma is ignored for 'linear').
 * @returns {any} a linear model has w and b, an RBF model has g, b and sv
 */
export function model(kind, gi, ci) {
  return kind === 'linear' ? { kind, ...LINEAR[ci] } : { kind, ...RBF[gi * CS.length + ci] };
}

/** The decision value f(x) of a stored model at the point (x1, x2). */
export function decision(m, x1, x2) {
  if (m.kind === 'linear') return m.w[0] * x1 + m.w[1] * x2 + m.b;
  let f = m.b;
  for (const [a, b, c] of m.sv) f += c * rbf(m.g, (a - x1) * (a - x1) + (b - x2) * (b - x2));
  return f;
}

/** The terms of f(x): for an RBF model one per support vector (its coefficient times its kernel value), largest first; for a linear model one per coordinate. */
export function terms(m, x1, x2) {
  if (m.kind === 'linear') return [{ label: 'x1', value: m.w[0] * x1 }, { label: 'x2', value: m.w[1] * x2 }];
  return m.sv.map(([a, b, c], k) => ({ index: k, at: [a, b], coef: c, similarity: rbf(m.g, (a - x1) * (a - x1) + (b - x2) * (b - x2)), value: c * rbf(m.g, (a - x1) * (a - x1) + (b - x2) * (b - x2)) }))
    .sort((p, q) => Math.abs(q.value) - Math.abs(p.value));
}

/** The share of the 114 training tumours a stored model classifies correctly, recomputed from the points. */
export function trainAccuracy(m) {
  let right = 0;
  for (const [a, b, y] of POINTS) right += (decision(m, a, b) > 0) === (y === 1) ? 1 : 0;
  return right / POINTS.length;
}
