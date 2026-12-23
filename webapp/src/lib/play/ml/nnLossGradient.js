// One logit z, three ways to score it when the right answer is "positive":
//   mse  : a sigmoid output p = sigmoid(z) scored by the squared error 0.5 (p - 1)^2
//   bce  : the same sigmoid output scored by the binary cross-entropy -ln p
//   ce3  : a softmax over three classes where z is the logit of the right class and the other two logits are 0, scored by -ln p_right
// For each: the loss and the slope dL/dz. Used by the lab of module 04 of the neural-networks track; the lesson's first program prints the same numbers for the first two.

export const KINDS = ['mse', 'bce', 'ce3'];

/** The logistic function, written so that exp never gets a positive argument. */
export const sigmoid = (z) => {
  if (z >= 0) return 1 / (1 + Math.exp(-z));
  const e = Math.exp(z);
  return e / (1 + e);
};

/** Probability the model gives the right answer: the sigmoid for mse and bce, the softmax share of the right class for ce3. */
export function probability(kind, z) {
  return kind === 'ce3' ? sigmoid(z - Math.log(2)) : sigmoid(z); // e^z / (e^z + 2) = sigmoid(z - ln 2)
}

/** log of the probability of the right answer, without ever taking the log of a number that has underflowed. */
const logProbability = (kind, z) => {
  const shift = kind === 'ce3' ? Math.log(2) : 0; // e^z / (e^z + 2) = sigmoid(z - ln 2)
  const t = z - shift;
  return -(Math.max(-t, 0) + Math.log1p(Math.exp(-Math.abs(t))));
};

/** The loss at z. */
export function loss(kind, z) {
  if (kind === 'mse') return 0.5 * (sigmoid(z) - 1) ** 2;
  return -logProbability(kind, z);
}

/** The slope dL/dz at z. For mse the error times the sigmoid's own slope; for bce and ce3 just p - 1. */
export function slope(kind, z) {
  const p = probability(kind, z);
  if (kind === 'mse') return (p - 1) * p * (1 - p);
  return p - 1;
}

/** Plain gradient descent on z itself: z moves by -eta times the slope, `steps` times. Returns every value of z, the start included. */
export function descend(kind, z0, eta, steps) {
  const path = [z0];
  let z = z0;
  for (let i = 0; i < steps; i++) {
    z -= eta * slope(kind, z);
    path.push(z);
  }
  return path;
}

/**
 * The toy neuron of chapter 3 of Nielsen's book: one input x = 1, target 0, weight and bias both start at 2.0, learning rate 0.15.
 * Returns the number of updates until the output first drops below 0.5, for the squared error ('mse') or the cross-entropy ('bce').
 */
export function updatesUntilHalf(kind, eta = 0.15) {
  let w = 2;
  let b = 2;
  for (let epoch = 0; epoch < 100000; epoch++) {
    const a = sigmoid(w + b);
    if (a < 0.5) return epoch;
    const g = kind === 'mse' ? a * a * (1 - a) : a; // the slope with respect to z when the target is 0: (a - 0) times a (1 - a) for the squared error, a - 0 for the cross-entropy
    w -= eta * g;
    b -= eta * g;
  }
  return null;
}
