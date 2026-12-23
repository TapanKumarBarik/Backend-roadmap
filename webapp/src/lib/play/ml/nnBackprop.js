// The arithmetic of the backpropagation stepper (lib/play/widgets/nnBackpropStepper.js), kept apart from the page so a test can check it in plain Node.
// The network is the 2-2-1 one of the lesson: two inputs, two hidden units (sigmoid or tanh), one sigmoid output, binary cross-entropy.
// The nine parameters are one flat list: W1 row by row (input 0 to hidden 0, input 0 to hidden 1, input 1 to hidden 0, input 1 to hidden 1), b1 (2), W2 (2), b2.

export const NAMES = ['W1[0][0]', 'W1[0][1]', 'W1[1][0]', 'W1[1][1]', 'b1[0]', 'b1[1]', 'W2[0]', 'W2[1]', 'b2'];
export const EXAMPLE = { theta: [0.4, -0.3, 0.2, 0.7, 0.1, -0.1, 0.6, -0.5, 0.05], x: [1, 0.5], y: 1 };

const sigmoid = (z) => 1 / (1 + Math.exp(-z));

/** Hidden activations: the function and its slope written in terms of the activation a = f(z). */
export const ACTIVATIONS = {
  sigmoid: { f: sigmoid, slope: (a) => a * (1 - a) },
  tanh: { f: Math.tanh, slope: (a) => 1 - a * a }
};

/** Forward pass: every intermediate value is returned, because the backward pass needs them. */
export function forward(theta, x, act = 'sigmoid') {
  const [w11, w12, w21, w22, b1a, b1b, v1, v2, c] = theta;
  const f = ACTIVATIONS[act].f;
  const z1 = [x[0] * w11 + x[1] * w21 + b1a, x[0] * w12 + x[1] * w22 + b1b];
  const a1 = z1.map(f);
  const z2 = a1[0] * v1 + a1[1] * v2 + c;
  return { z1, a1, z2, a2: sigmoid(z2) };
}

/** Binary cross-entropy of one example. */
export function loss(theta, x, y, act = 'sigmoid') {
  const { a2 } = forward(theta, x, act);
  return -(y * Math.log(a2) + (1 - y) * Math.log(1 - a2));
}

/** Backward pass: the output delta a2 - y, the hidden deltas, and the gradient of every parameter (in the order of NAMES). */
export function backward(theta, x, y, act = 'sigmoid') {
  const pass = forward(theta, x, act);
  const slope = ACTIVATIONS[act].slope;
  const v = [theta[6], theta[7]];
  const delta2 = pass.a2 - y;
  const delta1 = [0, 1].map((j) => delta2 * v[j] * slope(pass.a1[j]));
  const grads = [x[0] * delta1[0], x[0] * delta1[1], x[1] * delta1[0], x[1] * delta1[1], delta1[0], delta1[1], pass.a1[0] * delta2, pass.a1[1] * delta2, delta2];
  return { ...pass, loss: loss(theta, x, y, act), delta2, delta1, grads };
}

/** The slow way: two forward passes per parameter, with central differences. */
export function numericGradient(theta, x, y, act = 'sigmoid', eps = 1e-5) {
  return theta.map((_, k) => {
    const up = theta.slice();
    const down = theta.slice();
    up[k] += eps;
    down[k] -= eps;
    return (loss(up, x, y, act) - loss(down, x, y, act)) / (2 * eps);
  });
}

/** One step of gradient descent: every parameter moves against its gradient. */
export const update = (theta, grads, rate) => theta.map((p, k) => p - rate * grads[k]);

/** The largest gap between backprop and the slow way over all parameters. */
export function maxGradientGap(theta, x, y, act = 'sigmoid') {
  const exact = backward(theta, x, y, act).grads;
  const numeric = numericGradient(theta, x, y, act);
  return Math.max(...exact.map((g, k) => Math.abs(g - numeric[k])));
}
