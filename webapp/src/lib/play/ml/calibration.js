// The maths of the calibration lab: how reliable a model's probabilities are (a reliability table, the expected calibration error, the Brier score, the log loss) and the two
// calibrators fitted on held-out predictions (Platt scaling and isotonic regression). Pure functions; the predictions come from calibrationData.js.

export const SCHEMES = ['width', 'count'];
export const METHODS = ['none', 'platt', 'isotonic'];

const EPS = 1e-6;

export const sigmoid = (x) => 1 / (1 + Math.exp(-x));

/** The mean squared gap between the probability and what happened (1 or 0). */
export function brier(p, y) {
  let total = 0;
  for (let i = 0; i < p.length; i++) total += (p[i] - y[i]) * (p[i] - y[i]);
  return total / p.length;
}

/** The mean negative log of the probability given to what happened, with probabilities held away from 0 and 1. */
export function logLoss(p, y) {
  let total = 0;
  for (let i = 0; i < p.length; i++) {
    const q = Math.min(1 - EPS, Math.max(EPS, p[i]));
    total -= y[i] * Math.log(q) + (1 - y[i]) * Math.log(1 - q);
  }
  return total / p.length;
}

/**
 * The reliability table: per bin, how many predictions, their mean and the share that really were positive.
 * `width` cuts [0, 1] into equal pieces; `count` sorts the predictions and cuts them into pieces with (nearly) the same number of cases.
 */
export function reliability(p, y, bins, scheme = 'width') {
  const table = Array.from({ length: bins }, () => ({ n: 0, mean: 0, share: 0, low: 0, high: 0 }));
  if (scheme === 'count') {
    const order = p.map((_, i) => i).sort((i, j) => p[i] - p[j] || i - j);
    order.forEach((index, rank) => {
      const cell = table[Math.min(bins - 1, Math.floor((rank * bins) / p.length))];
      cell.n += 1;
      cell.mean += p[index];
      cell.share += y[index];
    });
  } else {
    p.forEach((value, i) => {
      const cell = table[Math.min(bins - 1, Math.floor(value * bins))];
      cell.n += 1;
      cell.mean += value;
      cell.share += y[i];
    });
  }
  return table.map((c, index) => (c.n ? { n: c.n, mean: c.mean / c.n, share: c.share / c.n, index } : { n: 0, mean: 0, share: 0, index }));
}

/** The expected calibration error: the gap between prediction and outcome in each bin, weighted by the number of cases in it. */
export function ece(p, y, bins, scheme = 'width') {
  let total = 0;
  for (const c of reliability(p, y, bins, scheme)) if (c.n) total += (c.n / p.length) * Math.abs(c.mean - c.share);
  return total;
}

/** Platt scaling: a and b so that sigmoid(a x score + b) has the least log loss on the calibration cases (Newton's method; a tiny ridge keeps a step finite). */
export function fitPlatt(scores, labels) {
  let a = 0;
  let b = 0;
  for (let iteration = 0; iteration < 60; iteration++) {
    let ga = 0;
    let gb = 0;
    let haa = 1e-9;
    let hab = 0;
    let hbb = 1e-9;
    for (let i = 0; i < scores.length; i++) {
      const p = sigmoid(a * scores[i] + b);
      const w = p * (1 - p);
      ga += (p - labels[i]) * scores[i];
      gb += p - labels[i];
      haa += w * scores[i] * scores[i];
      hab += w * scores[i];
      hbb += w;
    }
    const det = haa * hbb - hab * hab;
    if (!(Math.abs(det) > 1e-18)) break;
    const da = (hbb * ga - hab * gb) / det;
    const db = (haa * gb - hab * ga) / det;
    const scale = Math.max(1, Math.max(Math.abs(da), Math.abs(db)) / 20);
    a -= da / scale;
    b -= db / scale;
  }
  return { a, b };
}

/** Isotonic regression by pooling adjacent violators: equal scores are merged first, then neighbouring blocks until the rates rise. A rising staircase of [lowest score, rate]. */
export function fitIsotonic(scores, labels) {
  const order = scores.map((_, i) => i).sort((i, j) => scores[i] - scores[j] || i - j);
  const groups = [];
  for (const i of order) {
    const last = groups[groups.length - 1];
    if (last && last.start === scores[i]) {
      last.sum += labels[i];
      last.count += 1;
    } else {
      groups.push({ sum: labels[i], count: 1, start: scores[i] });
    }
  }
  const blocks = [];
  for (const g of groups) {
    blocks.push({ ...g });
    while (blocks.length > 1 && blocks[blocks.length - 1].sum / blocks[blocks.length - 1].count < blocks[blocks.length - 2].sum / blocks[blocks.length - 2].count) {
      const top = blocks.pop();
      const below = blocks[blocks.length - 1];
      below.sum += top.sum;
      below.count += top.count;
    }
  }
  return blocks.map((b) => ({ start: b.start, rate: b.sum / b.count }));
}

export function isotonicPredict(steps, score) {
  let value = steps[0].rate;
  for (const step of steps) if (step.start <= score) value = step.rate;
  return value;
}

/** The test predictions after a calibrator fitted on the calibration predictions: `none`, `platt` or `isotonic`. Also what was fitted, for display. */
export function calibrate(method, calScores, calLabels, testScores) {
  if (method === 'platt') {
    const { a, b } = fitPlatt(calScores, calLabels);
    return { p: testScores.map((v) => sigmoid(a * v + b)), a, b, steps: null };
  }
  if (method === 'isotonic') {
    const steps = fitIsotonic(calScores, calLabels);
    return { p: testScores.map((v) => isotonicPredict(steps, v)), a: null, b: null, steps };
  }
  return { p: testScores.slice(), a: null, b: null, steps: null };
}

/** What a decision rule "call it positive at or above t" gives. */
export function atThreshold(p, y, t) {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  for (let i = 0; i < p.length; i++) {
    const called = p[i] >= t;
    if (called && y[i] === 1) tp++;
    else if (called) fp++;
    else if (y[i] === 1) fn++;
    else tn++;
  }
  return { tp, fp, fn, tn, called: tp + fp, accuracy: (tp + tn) / p.length, precision: tp + fp ? tp / (tp + fp) : null, recall: tp + fn ? tp / (tp + fn) : null };
}

/** A seeded generator (mulberry32), so a redraw can be repeated. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The expected calibration error of a model that is calibrated by construction: the labels are drawn again from the probabilities themselves, `draws` times.
 * Returns the mean. This is what a test set of this size measures for a model whose probabilities are exactly right.
 */
export function noiseFloor(p, bins, scheme = 'width', draws = 200, seed = 1) {
  const next = rng(seed);
  let total = 0;
  for (let d = 0; d < draws; d++) {
    const y = p.map((q) => (next() < q ? 1 : 0));
    total += ece(p, y, bins, scheme);
  }
  return total / draws;
}
