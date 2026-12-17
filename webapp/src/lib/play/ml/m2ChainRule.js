// The chain rule on one tumour: the graph  z = w1 x1 + w2 x2 + b,  p = sigmoid(z),  L = -ln p  (the true label is malignant).
// Tumour 0 of scikit-learn's breast cancer set: mean radius 17.99 and mean texture 10.38, standardised over the 569 tumours and rounded.

export const TUMOUR = { x1: 1.1, x2: -2.07, y: 1 };

export const sigmoid = (z) => 1 / (1 + Math.exp(-z));

/** Forward pass: every node value of the graph. */
export function forward(w1, w2, b) {
  const { x1, x2 } = TUMOUR;
  const a1 = w1 * x1;
  const a2 = w2 * x2;
  const z = a1 + a2 + b;
  const p = sigmoid(z);
  return { a1, a2, z, p, loss: -Math.log(p) };
}

export const loss = (w1, w2, b) => forward(w1, w2, b).loss;

/** Backward pass: dL/dnode for every node, built by multiplying local slopes along each path. `flip` plants the bug: the sign of dL/dz is reversed. */
export function backward(w1, w2, b, flip = false) {
  const { x1, x2 } = TUMOUR;
  const { p } = forward(w1, w2, b);
  const dp = -1 / p; // dL/dp
  const dz0 = dp * p * (1 - p); // times dp/dz; this equals p - 1
  const dz = flip ? -dz0 : dz0;
  return { p: dp, z: dz, a1: dz, a2: dz, w1: dz * x1, w2: dz * x2, b: dz };
}

/** Central differences, 2 loss evaluations per parameter. */
export function numeric(w1, w2, b, h = 1e-5) {
  const at = (i, d) => {
    const q = [w1, w2, b];
    q[i] += d;
    return loss(...q);
  };
  return [0, 1, 2].map((i) => (at(i, h) - at(i, -h)) / (2 * h));
}

/** The comparison of the check: the largest relative error over the parameters, with the symmetric formula of CS231n. */
export function relativeError(analytic, numerical) {
  return Math.max(...analytic.map((a, i) => {
    const n = numerical[i];
    const top = Math.max(Math.abs(a), Math.abs(n));
    return top === 0 ? 0 : Math.abs(a - n) / top;
  }));
}

/** Verdict thresholds from the CS231n notes: above 1e-2 probably wrong, down to 1e-4 uncomfortable, 1e-7 and below happy. */
export function verdict(error) {
  if (error > 1e-2) return 'wrong';
  if (error > 1e-4) return 'doubtful';
  if (error > 1e-7) return 'fine';
  return 'excellent';
}

/** `steps` steps of gradient descent from (w1, w2, b), using the chosen gradient. */
export function descend(w1, w2, b, steps, rate, flip = false) {
  let q = [w1, w2, b];
  for (let i = 0; i < steps; i++) {
    const g = backward(...q, flip);
    q = [q[0] - rate * g.w1, q[1] - rate * g.w2, q[2] - rate * g.b];
  }
  return { w1: q[0], w2: q[1], b: q[2], loss: loss(...q) };
}
