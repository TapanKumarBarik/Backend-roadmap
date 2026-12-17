// Three optimisers on one shared bowl f(x) = 1/2 x^T H x with H = R diag(1, 1/kappa) R^T, started at (1, 0.5).
// lambda_max is 1 and lambda_min is 1/kappa, so kappa is the condition number.

export const START = [1, 0.5];
export const STEPS = 600;
export const GOAL = 1e-6; // the loss, as a share of the starting loss

export function hessian(kappa, angle) {
  const t = (angle * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  const a = 1;
  const b = 1 / kappa;
  return [[a * c * c + b * s * s, (a - b) * c * s], [(a - b) * c * s, a * s * s + b * c * c]];
}

const f = (h, x) => 0.5 * (x[0] * (h[0][0] * x[0] + h[0][1] * x[1]) + x[1] * (h[1][0] * x[0] + h[1][1] * x[1]));
const grad = (h, x) => [h[0][0] * x[0] + h[0][1] * x[1], h[1][0] * x[0] + h[1][1] * x[1]];

/** The settings the lesson uses: the best fixed step for gradient descent and Polyak's tuned step and momentum. */
export function tuned(kappa) {
  const lo = 1 / kappa;
  const root = Math.sqrt(kappa);
  return { gdStep: 2 / (1 + lo), momentumStep: 4 / (1 + Math.sqrt(lo)) ** 2, momentum: ((root - 1) / (root + 1)) ** 2 };
}

/** Each run is the list of points visited, the start first. */
export function runGd(h, kappa, steps = STEPS) {
  const { gdStep } = tuned(kappa);
  let x = START;
  const pts = [x];
  for (let k = 0; k < steps; k++) {
    const g = grad(h, x);
    x = [x[0] - gdStep * g[0], x[1] - gdStep * g[1]];
    pts.push(x);
  }
  return pts;
}

export function runMomentum(h, kappa, steps = STEPS) {
  const { momentumStep, momentum } = tuned(kappa);
  let x = START;
  let v = [0, 0];
  const pts = [x];
  for (let k = 0; k < steps; k++) {
    const g = grad(h, x);
    v = [momentum * v[0] + g[0], momentum * v[1] + g[1]];
    x = [x[0] - momentumStep * v[0], x[1] - momentumStep * v[1]];
    pts.push(x);
  }
  return pts;
}

export function runAdam(h, lr, steps = STEPS) {
  let x = START;
  let m = [0, 0];
  let v = [0, 0];
  const pts = [x];
  for (let k = 1; k <= steps; k++) {
    const g = grad(h, x);
    m = [0.9 * m[0] + 0.1 * g[0], 0.9 * m[1] + 0.1 * g[1]];
    v = [0.999 * v[0] + 0.001 * g[0] * g[0], 0.999 * v[1] + 0.001 * g[1] * g[1]];
    x = x.map((xi, i) => xi - (lr * (m[i] / (1 - 0.9 ** k))) / (Math.sqrt(v[i] / (1 - 0.999 ** k)) + 1e-8));
    pts.push(x);
  }
  return pts;
}

/** The loss along a run as a share of the starting loss. */
export const losses = (h, pts) => {
  const f0 = f(h, START);
  return pts.map((p) => f(h, p) / f0);
};

/** The first step at which the loss share is at or below GOAL, or null. */
export function stepsToGoal(series, goal = GOAL) {
  const i = series.findIndex((v) => v <= goal);
  return i < 0 ? null : i;
}

export function race(kappa, angle, adamLr, steps = STEPS) {
  const h = hessian(kappa, angle);
  const runs = { gd: runGd(h, kappa, steps), momentum: runMomentum(h, kappa, steps), adam: runAdam(h, adamLr, steps) };
  const series = Object.fromEntries(Object.entries(runs).map(([k, pts]) => [k, losses(h, pts)]));
  return { h, runs, series, steps: Object.fromEntries(Object.entries(series).map(([k, s]) => [k, stepsToGoal(s)])) };
}
