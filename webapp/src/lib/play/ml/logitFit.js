// The arithmetic of the shuttle logistic-regression lab (lib/play/widgets/logitOddsLab.js), kept apart from the page so a test can check it in plain Node.
// 23 flights before the Challenger accident (UCI repository, Draper 1993; Dalal, Fowlkes and Hoadley 1989): launch temperature in F, and whether any of the 6 O-rings
// showed thermal distress. The model is p = sigmoid(b + w * x) with x = (temperature - 70) / 10, so b is the log-odds at 70 F and w the change in log-odds per 10 F.

/** [temperature in F, O-rings in distress out of 6] for each of the 23 flights. */
export const FLIGHTS = [[66, 0], [70, 1], [69, 0], [68, 0], [67, 0], [72, 0], [73, 0], [70, 0], [57, 1], [63, 1], [70, 1], [78, 0], [67, 0], [53, 2], [67, 0], [75, 0], [70, 0],
  [81, 0], [76, 0], [79, 0], [75, 2], [76, 0], [58, 1]];
export const T = FLIGHTS.map(([t]) => t);
export const Y = FLIGHTS.map(([, k]) => (k > 0 ? 1 : 0));
export const N = FLIGHTS.length;
export const T_MIN = Math.min(...T);
export const T_MAX = Math.max(...T);

export const sigmoid = (z) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));
export const xOf = (t) => (t - 70) / 10;
export const prob = (b, w, t) => sigmoid(b + w * xOf(t));

/** log(1 + exp(z)) without overflow. */
const softplus = (z) => (z > 30 ? z : Math.log1p(Math.exp(z)));

/** Mean log-loss of the model (b, w), computed from the log-odds so that nothing overflows. */
export function loss(b, w) {
  let total = 0;
  for (let i = 0; i < N; i++) {
    const z = b + w * xOf(T[i]);
    total += Y[i] ? softplus(-z) : softplus(z);
  }
  return total / N;
}

/** Gradient and Hessian of the mean log-loss. */
export function derivatives(b, w) {
  let g0 = 0;
  let g1 = 0;
  let h00 = 0;
  let h01 = 0;
  let h11 = 0;
  for (let i = 0; i < N; i++) {
    const x = xOf(T[i]);
    const p = sigmoid(b + w * x);
    const s = p * (1 - p);
    g0 += p - Y[i];
    g1 += (p - Y[i]) * x;
    h00 += s;
    h01 += s * x;
    h11 += s * x * x;
  }
  return { g: [g0 / N, g1 / N], h: [h00 / N, h01 / N, h11 / N] };
}

/** One step of Newton's method. */
export function newtonStep(b, w) {
  const { g, h } = derivatives(b, w);
  const det = h[0] * h[2] - h[1] * h[1];
  return { b: b - (h[2] * g[0] - h[1] * g[1]) / det, w: w - (-h[1] * g[0] + h[0] * g[1]) / det };
}

/** One step of gradient descent with step size eta. */
export function gradientStep(b, w, eta) {
  const { g } = derivatives(b, w);
  return { b: b - eta * g[0], w: w - eta * g[1] };
}

/** The maximum-likelihood fit, by Newton's method from zero, with the standard errors of the weights and the safe gradient step 1 / lambda_max at the minimum. */
export function mle() {
  let at = { b: 0, w: 0 };
  for (let k = 0; k < 30; k++) at = newtonStep(at.b, at.w);
  const { h } = derivatives(at.b, at.w);
  const det = h[0] * h[2] - h[1] * h[1];
  const lambdaMax = 0.5 * (h[0] + h[2] + Math.sqrt((h[0] - h[2]) ** 2 + 4 * h[1] * h[1]));
  return { ...at, loss: loss(at.b, at.w), seB: Math.sqrt(h[2] / det / N), seW: Math.sqrt(h[0] / det / N), safeStep: 1 / lambdaMax };
}

/** The odds ratio for 10 F colder, exp(-w), with the Wald 95% interval from the standard error of w at the best fit. */
export function oddsRatioColder(w, seW) {
  return { value: Math.exp(-w), low: seW === undefined ? undefined : Math.exp(-(w + 1.959964 * seW)), high: seW === undefined ? undefined : Math.exp(-(w - 1.959964 * seW)) };
}

/** Flights whose call at a threshold of 0.5 matches what happened. */
export const correct = (b, w) => T.filter((t, i) => (prob(b, w, t) > 0.5) === (Y[i] === 1)).length;
