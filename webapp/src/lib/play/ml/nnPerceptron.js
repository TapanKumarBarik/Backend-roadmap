// The arithmetic of the perceptron trainer (lib/play/widgets/nnPerceptronTrainer.js), kept apart from the page so a test can check it in plain Node.
// Rosenblatt's rule on labelled points (label +1 or -1): on a mistake (label * (w.x + b) <= 0) add label * x to w and label to b. The bias is the weight of an
// extra input that is always 1, which is why the radius R below is measured on (x1, x2, 1).
import { IRIS_X, IRIS_Y } from './irisData.js';

/** A small seeded generator (mulberry32), so a dataset or an order is the same every time. */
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

function normal(random) {
  const u = Math.max(random(), 1e-12);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
}

/** Two seeded Gaussian clouds, `n` points each, with spread `sd`: label -1 around `low` = [x, y] and label +1 around `high`. */
export function clouds(seed, n, low, high, sd) {
  const random = rng(seed);
  const points = [];
  for (let i = 0; i < n; i += 1) {
    points.push({ x: low[0] + sd * normal(random), y: low[1] + sd * normal(random), label: -1 });
    points.push({ x: high[0] + sd * normal(random), y: high[1] + sd * normal(random), label: 1 });
  }
  return points;
}

const irisPoints = (a, b) => IRIS_Y.flatMap((species, i) => (species === a ? [{ x: IRIS_X[i][2], y: IRIS_X[i][3], label: -1 }] : species === b ? [{ x: IRIS_X[i][2], y: IRIS_X[i][3], label: 1 }] : []));

/** The datasets of the lab. `box` is the part of the plane that is drawn: [xmin, xmax, ymin, ymax]. */
export const DATASETS = {
  wide: { box: [-2, 5, -2, 5], ticks: [-2, 0, 2, 4], points: clouds(7, 15, [0, 0.3], [3, 3], 0.55) },
  narrow: { box: [-2, 5, -2, 5], ticks: [-2, 0, 2, 4], points: clouds(22, 15, [0.4, 0.4], [1.2, 1.3], 0.2) },
  iris: { box: [0.5, 5.5, 0, 2.8], ticks: [1, 2, 3, 4, 5], points: irisPoints(0, 1) },
  overlap: { box: [2.5, 7.5, 0.5, 3], ticks: [3, 4, 5, 6, 7], points: irisPoints(1, 2) },
  xor: { box: [-0.5, 1.5, -0.5, 1.5], ticks: [0, 1], points: [{ x: 0, y: 0, label: -1 }, { x: 1, y: 0, label: 1 }, { x: 0, y: 1, label: 1 }, { x: 1, y: 1, label: -1 }] }
};

/** The score w.x + b of a point. */
export const score = (state, p) => state.w[0] * p.x + state.w[1] * p.y + state.b;

/** The start: w = 0, b = 0, about to look at the first point in the order. */
export const initial = () => ({ w: [0, 0], b: 0, position: 0, updates: 0, epochs: 0, quiet: 0, converged: false, last: null });

/**
 * Walk through the points in `order` (a list of indexes, used round and round) until the next mistake, apply the update for it and return the new state.
 * `quiet` counts the points in a row that were right; when it reaches the number of points a whole pass had no mistake and the run is `converged`.
 * `epochs` counts finished passes. The state is not changed in place.
 */
export function nextUpdate(state, points, order, eta = 1) {
  if (state.converged) return state;
  const n = order.length;
  let { position, quiet, epochs } = state;
  for (let looked = 0; looked < n; looked += 1) {
    const p = points[order[position]];
    const wrong = p.label * score(state, p) <= 0;
    const index = order[position];
    position = (position + 1) % n;
    if (position === 0) epochs += 1;
    if (wrong) {
      return {
        w: [state.w[0] + eta * p.label * p.x, state.w[1] + eta * p.label * p.y],
        b: state.b + eta * p.label,
        position, updates: state.updates + 1, epochs, quiet: 0, converged: false,
        last: { index, before: p.label * score(state, p) }
      };
    }
    quiet += 1;
    if (quiet >= n) return { ...state, position, epochs, quiet, converged: true, last: null };
  }
  return { ...state, position, epochs, quiet, converged: false, last: null };
}

/** Run to the end (or until `cap` updates). Returns the final state; `converged` is false when the cap was hit. */
export function runToEnd(points, order, cap = 5000, eta = 1) {
  let state = initial();
  while (!state.converged && state.updates < cap) state = nextUpdate(state, points, order, eta);
  return state;
}

/** R: the largest length of (x1, x2, 1) over the points. */
export const radius = (points) => Math.max(...points.map((p) => Math.hypot(p.x, p.y, 1)));

/**
 * The widest margin of a separating (w1, w2, b) of unit length, found by trying directions on the sphere one degree apart and then refining around the best.
 * Returns { gamma, u } for the best direction tried; gamma <= 0 means none of the directions tried separates the labels.
 */
export function bestMargin(points) {
  const margin = (u) => Math.min(...points.map((p) => p.label * (u[0] * p.x + u[1] * p.y + u[2])));
  const unit = (theta, phi) => [Math.sin(theta) * Math.cos(phi), Math.sin(theta) * Math.sin(phi), Math.cos(theta)];
  let best = { gamma: -Infinity, theta: 0, phi: 0 };
  const scan = (t0, t1, p0, p1, step) => {
    for (let t = t0; t <= t1 + 1e-12; t += step) {
      for (let f = p0; f <= p1 + 1e-12; f += step) {
        const g = margin(unit(t, f));
        if (g > best.gamma) best = { gamma: g, theta: t, phi: f };
      }
    }
  };
  const deg = Math.PI / 180;
  scan(0, Math.PI, 0, 2 * Math.PI - deg, deg);
  const { theta, phi } = best;
  scan(theta - deg, theta + deg, phi - deg, phi + deg, deg / 20);
  return { gamma: best.gamma, u: unit(best.theta, best.phi) };
}

/** Novikoff's bound (R / gamma)^2, or null when no separating direction was found. */
export function novikoffBound(points) {
  const { gamma } = bestMargin(points);
  return gamma > 0 ? (radius(points) / gamma) ** 2 : null;
}

/** The number of updates to convergence for `tries` random orders of the points: { min, max, median, capped } (capped: how many orders hit the cap). */
export function orderSpread(points, tries = 100, seed = 1, cap = 5000) {
  const random = rng(seed);
  const counts = [];
  let capped = 0;
  for (let t = 0; t < tries; t += 1) {
    const order = points.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const end = runToEnd(points, order, cap);
    if (end.converged) counts.push(end.updates);
    else capped += 1;
  }
  counts.sort((a, b) => a - b);
  return { min: counts[0] ?? null, max: counts[counts.length - 1] ?? null, median: counts.length ? counts[Math.floor(counts.length / 2)] : null, capped };
}

/** The two ends of the line w1 x + w2 y + b = 0 where it crosses the rectangle `box` = [xmin, xmax, ymin, ymax], or null when it misses it (or w is zero). */
export function lineEnds(w, b, box) {
  const [x0, x1, y0, y1] = box;
  const found = [];
  const add = (x, y) => {
    if (x >= x0 - 1e-9 && x <= x1 + 1e-9 && y >= y0 - 1e-9 && y <= y1 + 1e-9 && !found.some((q) => Math.hypot(q[0] - x, q[1] - y) < 1e-9)) found.push([x, y]);
  };
  if (Math.abs(w[1]) > 1e-12) for (const x of [x0, x1]) add(x, -(w[0] * x + b) / w[1]);
  if (Math.abs(w[0]) > 1e-12) for (const y of [y0, y1]) add(-(w[1] * y + b) / w[0], y);
  return found.length >= 2 ? [found[0], found[1]] : null;
}
