// The numbers behind the threshold lab: the rule "malignant if the mean radius is above t", learned on one part of the 569 breast-cancer samples and scored on the
// other part. Pure functions.
import { DIAGNOSIS, RADIUS, SPLIT0 } from './tumourData.js';
import { mulberry32 } from './splitStory.js';

export const N = RADIUS.length;
export const LOW = 6;
export const HIGH = 29;

/** The share of samples the rule gets right: radius above t is called malignant (0), anything else benign (1). */
export function accuracy(t, radius, label) {
  let right = 0;
  for (let i = 0; i < radius.length; i++) if ((radius[i] > t ? 0 : 1) === label[i]) right++;
  return radius.length ? right / radius.length : 0;
}

/** How many samples the rule gets wrong. */
export function mistakes(t, radius, label) {
  let wrong = 0;
  for (let i = 0; i < radius.length; i++) if ((radius[i] > t ? 0 : 1) !== label[i]) wrong++;
  return wrong;
}

/**
 * The threshold with the fewest mistakes, tried at the midpoint between each pair of neighbouring radii; the lowest one when several tie. The samples are sorted
 * once and the count is updated by one sample at a time, as the lesson's sweep does.
 */
export function bestThreshold(radius, label) {
  const order = radius.map((_, i) => i).sort((a, b) => radius[a] - radius[b] || a - b);
  let wrong = 0;
  for (const i of order) if (label[i] === 1) wrong++; // a threshold below every radius calls everything malignant
  let best = Infinity;
  let at = radius[order[0]] - 1;
  for (let k = 0; k < order.length - 1; k++) {
    wrong += label[order[k]] === 0 ? 1 : -1; // sample k moves to the benign side
    const here = radius[order[k]];
    const next = radius[order[k + 1]];
    if (here !== next && wrong < best) {
      best = wrong;
      at = (here + next) / 2;
    }
  }
  return at;
}

/** Cut the 569 samples into two lists. Seed 0 is the split the lesson's programs use; any other seed is a new random split with the same stratified shares. */
export function split(seed) {
  const test = new Array(N).fill(false);
  if (seed === 0) {
    for (let i = 0; i < N; i++) test[i] = SPLIT0[i] === '1';
  } else {
    const rand = mulberry32(seed * 7919 + 13);
    for (const cls of [0, 1]) {
      const ids = [];
      for (let i = 0; i < N; i++) if (+DIAGNOSIS[i] === cls) ids.push(i);
      for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [ids[i], ids[j]] = [ids[j], ids[i]];
      }
      for (const i of ids.slice(0, Math.ceil(ids.length * 0.25))) test[i] = true;
    }
  }
  const out = { train: { radius: [], label: [] }, test: { radius: [], label: [] } };
  for (let i = 0; i < N; i++) {
    const part = test[i] ? out.test : out.train;
    part.radius.push(RADIUS[i]);
    part.label.push(+DIAGNOSIS[i]);
  }
  return out;
}

/** Counts per bin of the radius, malignant and benign, from `lo` in steps of `step`. */
export function histogram(radius, label, lo = LOW, hi = HIGH, step = 1) {
  const bins = Math.round((hi - lo) / step);
  const out = Array.from({ length: bins }, () => [0, 0]);
  for (let i = 0; i < radius.length; i++) {
    const k = Math.min(bins - 1, Math.max(0, Math.floor((radius[i] - lo) / step)));
    out[k][label[i]]++;
  }
  return out;
}

/** The share of the second class (benign) among the samples: the accuracy of always saying benign. */
export const benignShare = (label) => (label.length ? label.filter((v) => v === 1).length / label.length : 0);
