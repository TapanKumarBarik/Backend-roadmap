// Blank out part of one real column (body-mass index of the diabetes table) and see what each way of handling the blanks does to its mean, its spread and its link to
// disease progression. Pure functions for the missing-values lab. The random numbers come from a small seeded generator, so a draw can be repeated.
import { BMI, BP, PROGRESS } from './diabetesData.js';

export const MECHANISMS = ['random', 'high', 'low'];
export const SHARES = [0.1, 0.2, 0.3, 0.4];
export const METHODS = ['drop', 'mean', 'median', 'regress'];
export const N = BMI.length;

/** A seeded generator (mulberry32): the same seed gives the same sequence in every browser. */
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

export const mean = (x) => x.reduce((a, b) => a + b, 0) / x.length;
export const sd = (x) => {
  const m = mean(x);
  return Math.sqrt(x.reduce((a, b) => a + (b - m) * (b - m), 0) / (x.length - 1));
};
export const median = (x) => {
  const s = [...x].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};
export function corr(x, y) {
  const mx = mean(x);
  const my = mean(y);
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < x.length; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) * (x[i] - mx);
    syy += (y[i] - my) * (y[i] - my);
  }
  return sxy / Math.sqrt(sxx * syy);
}

/** Where each patient stands in the bmi order, from 0 (lowest) to 1 (highest); ties share the average position, like pandas rank(pct=True) scaled to 0 to 1. */
const RANK = (() => {
  const order = BMI.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
  const r = new Array(N);
  let i = 0;
  while (i < N) {
    let j = i;
    while (j + 1 < N && order[j + 1][0] === order[i][0]) j++;
    const pos = (i + j) / 2 / (N - 1);
    for (let k = i; k <= j; k++) r[order[k][1]] = pos;
    i = j + 1;
  }
  return r;
})();

/** The chance that each value goes blank. The average over the rows is the share, for every mechanism (up to 40%). */
export function chances(mechanism, share) {
  return RANK.map((r) => {
    if (mechanism === 'high') return Math.min(1, 2 * share * r);
    if (mechanism === 'low') return Math.min(1, 2 * share * (1 - r));
    return share;
  });
}

/** One draw: which rows are blank. */
export function draw(seed, mechanism, share) {
  const next = rng(seed);
  return chances(mechanism, share).map((p) => next() < p);
}

/** Simple least-squares line of y on x, fitted on the rows where both are given. */
function line(x, y) {
  const mx = mean(x);
  const my = mean(y);
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < x.length; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) * (x[i] - mx);
  }
  const slope = sxy / sxx;
  return (v) => my + slope * (v - mx);
}

/** The column after a method has dealt with the blanks. `drop` leaves the blanks as null; `regress` predicts each blank from blood pressure. */
export function handle(method, blank) {
  const seen = BMI.filter((_, i) => !blank[i]);
  const fill = {
    drop: null,
    mean: mean(seen),
    median: median(seen),
    regress: line(BP.filter((_, i) => !blank[i]), seen),
  }[method];
  return BMI.map((v, i) => {
    if (!blank[i]) return v;
    if (method === 'drop') return null;
    return method === 'regress' ? fill(BP[i]) : fill;
  });
}

/** Mean, standard deviation and correlation with progress of what is left after the method; `kept` is the number of rows that take part. */
export function evaluate(method, blank) {
  const col = handle(method, blank);
  const idx = col.map((v, i) => (v === null ? -1 : i)).filter((i) => i >= 0);
  const x = idx.map((i) => col[i]);
  return { mean: mean(x), sd: sd(x), corr: corr(x, idx.map((i) => PROGRESS[i])), kept: idx.length };
}

export const TRUTH = { mean: mean(BMI), sd: sd(BMI), corr: corr(BMI, PROGRESS) };
