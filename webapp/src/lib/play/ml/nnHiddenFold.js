// The arithmetic of the hidden-layer lab (lib/play/widgets/nnHiddenFold.js), kept apart from the page so a test can check it in plain Node.
// Two hidden units look at the four XOR inputs (x1, x2) in {0,1}^2: h_j = act(w_j1 * x1 + w_j2 * x2 + b_j). The output unit can only draw a straight line in
// the (h1, h2) plane, so the question the lab asks is: how many of the four points can the best straight line get right there?
import { rng } from './nnPerceptron.js';

export { rng };

/** The activations the lab offers. The step is 1 above 0 and 0 otherwise, the same convention as the lesson's programs. */
export const ACTIVATIONS = {
  identity: (z) => z,
  step: (z) => (z > 0 ? 1 : 0),
  sigmoid: (z) => 1 / (1 + Math.exp(-z)),
  tanh: (z) => Math.tanh(z),
  relu: (z) => Math.max(0, z)
};

/** The four inputs in the lesson's order, with the XOR label (1 for the two corners where exactly one input is on). */
export const INPUTS = [
  { x: 0, y: 0, label: 0, name: '00' },
  { x: 0, y: 1, label: 1, name: '01' },
  { x: 1, y: 0, label: 1, name: '10' },
  { x: 1, y: 1, label: 0, name: '11' }
];

/** Weights are [w11, w12, b1, w21, w22, b2]: unit 1 has weights w11, w12 and bias b1, unit 2 the next three. */
export const PRESETS = {
  orNand: { act: 'step', p: [-1, -1, 1.5, 1, 1, -0.5] }, // h1 = NAND, h2 = OR
  reluFold: { act: 'relu', p: [2, -2, 0, -1, 2, 0] }, // h1 = relu(2 x1 - 2 x2), h2 = relu(2 x2 - x1): the square is folded along its diagonal
  tanhFold: { act: 'tanh', p: [2, 2, -1, 2, 2, -3] },
  linear: { act: 'identity', p: [1, -1, 0, 0.5, 1.5, -0.5] }
};

/** The hidden coordinates [h1, h2] of one input. */
export function hidden(p, act, x, y) {
  const f = ACTIVATIONS[act];
  return [f(p[0] * x + p[1] * y + p[2]), f(p[3] * x + p[4] * y + p[5])];
}

/**
 * The best straight line for labelled points `pts` ({ x, y, label } with label 0 or 1): the most points it can put on the right side, and one line that does it.
 * The line is { nx, ny, c }: the points with nx * x + ny * y > c are called 1. Points at the same place (within 1e-9 along the line's normal) cannot be split
 * by it. Candidate directions are 720 evenly spaced ones plus, for every pair of points, the direction that makes the pair tie, nudged to either side:
 * for a handful of points that covers every way a line can split them. `separable` is true when all of them are right.
 */
export function bestLine(pts) {
  const n = pts.length;
  const angles = [];
  for (let k = 0; k < 720; k += 1) angles.push((k * Math.PI * 2) / 720);
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const dx = pts[j].x - pts[i].x;
      const dy = pts[j].y - pts[i].y;
      if (Math.hypot(dx, dy) < 1e-9) continue;
      const a = Math.atan2(dx, -dy); // the direction perpendicular to the segment between the two points
      angles.push(a - 1e-6, a + 1e-6);
    }
  }
  let best = { correct: -1, gap: -1, nx: 1, ny: 0, c: 0 };
  const positives = pts.reduce((s, p) => s + p.label, 0);
  for (const a of angles) {
    const nx = Math.cos(a);
    const ny = Math.sin(a);
    const t = pts.map((p) => ({ v: nx * p.x + ny * p.y, label: p.label })).sort((u, w) => u.v - w.v);
    // A cut is allowed between two neighbours that are apart; "above the cut is class 1" counts the ones above and the zeros below.
    let onesBelow = 0;
    let zerosBelow = 0;
    // Among the lines that get the same number right the one with the widest gap between the two neighbouring points is kept, so the line drawn is not a hair's breadth from a point.
    const consider = (cut, ones, zeros, gap) => {
      const above = ones; // class-1 points above the cut
      const right = above + zeros;
      if (right > best.correct || (right === best.correct && gap > best.gap)) best = { correct: right, gap, nx, ny, c: cut };
      const flipped = n - right; // the other orientation: class 1 below the cut
      if (flipped > best.correct || (flipped === best.correct && gap > best.gap)) best = { correct: flipped, gap, nx: -nx, ny: -ny, c: -cut };
    };
    consider(t[0].v - 1, positives, 0, 0);
    for (let i = 0; i < n; i += 1) {
      if (t[i].label) onesBelow += 1;
      else zerosBelow += 1;
      const last = i === n - 1;
      if (last) consider(t[i].v + 1, positives - onesBelow, zerosBelow, 0);
      else if (t[i + 1].v - t[i].v > 1e-9) consider((t[i].v + t[i + 1].v) / 2, positives - onesBelow, zerosBelow, t[i + 1].v - t[i].v);
    }
  }
  return { correct: best.correct, separable: best.correct === n, line: { nx: best.nx, ny: best.ny, c: best.c } };
}

/** The four inputs as points in hidden space, labelled with the XOR target. */
export function hiddenPoints(p, act) {
  return INPUTS.map((i) => {
    const [x, y] = hidden(p, act, i.x, i.y);
    return { x, y, label: i.label, name: i.name };
  });
}

/** Everything the lab shows for one setting of the six weights and one activation. */
export function analyse(p, act) {
  const pts = hiddenPoints(p, act);
  const fold = bestLine(pts);
  const raw = bestLine(INPUTS);
  const distinct = pts.filter((a, i) => pts.findIndex((b) => Math.hypot(a.x - b.x, a.y - b.y) < 1e-9) === i).length;
  return { points: pts, fold, raw, distinct };
}

/** A seeded set of six weights from -2 to 2 in steps of 0.1. */
export function randomWeights(seed) {
  const random = rng(seed);
  return Array.from({ length: 6 }, () => Math.round((random() * 4 - 2) * 10) / 10);
}

/** The image of the grid lines x = v and y = v of the input square under the hidden map: { vertical: [polyline], horizontal: [polyline] }, each polyline a list of [h1, h2]. */
export function meshImage(p, act, lo = -0.25, hi = 1.25, lines = 7, samples = 40) {
  const at = (k) => lo + ((hi - lo) * k) / (lines - 1);
  const run = (fixed, vertical) => Array.from({ length: samples + 1 }, (_, s) => {
    const t = lo + ((hi - lo) * s) / samples;
    return vertical ? hidden(p, act, fixed, t) : hidden(p, act, t, fixed);
  });
  return {
    vertical: Array.from({ length: lines }, (_, k) => run(at(k), true)),
    horizontal: Array.from({ length: lines }, (_, k) => run(at(k), false))
  };
}

/** Which side of the best hidden-plane line an input-plane point (x, y) falls on, 1 or 0, for the tint of the input panel. */
export function sideOf(p, act, line, x, y) {
  const [a, b] = hidden(p, act, x, y);
  return line.nx * a + line.ny * b > line.c ? 1 : 0;
}
