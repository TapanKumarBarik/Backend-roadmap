// The experiment of lesson 06 of the transformer track (scaled dot-product attention), Section 4: random queries and keys with independent unit-variance entries, the spread
// of q . k against sqrt(d_k), how peaked the softmax of 8 random keys is with and without the divisor, and one saturated row with the slope of the runner-up's weight.
// `lessonRun()` repeats the lesson's program step for step with CPython's own random numbers (random.seed(0), random.gauss), so it prints the lesson's numbers; any other width
// or seed runs the same experiment on a fresh stream.
import { pyRandom } from './genaiPyRandom.js';

export const LESSON_WIDTHS = [4, 16, 64, 256, 1024];
export const WIDTHS = [4, 8, 16, 32, 64, 128, 256, 512, 1024];

function softmax(scores) {
  let top = -Infinity;
  for (const s of scores) if (s > top) top = s;
  const e = scores.map((s) => Math.exp(s - top));
  let total = 0;
  for (const v of e) total += v;
  return e.map((v) => v / total);
}

function dot(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i += 1) s += a[i] * b[i];
  return s;
}

function randvec(rng, d) {
  const v = new Array(d);
  for (let i = 0; i < d; i += 1) v[i] = rng.gauss(0, 1);
  return v;
}

function std(xs) {
  let m = 0;
  for (const x of xs) m += x;
  m /= xs.length;
  let v = 0;
  for (const x of xs) v += (x - m) ** 2;
  return Math.sqrt(v / xs.length);
}

/** Table 1: the standard deviation of q . k over `pairs` random pairs, and of q . k / sqrt(d_k). */
export function spread(rng, d, pairs = 1000) {
  const dots = [];
  for (let i = 0; i < pairs; i += 1) { const q = randvec(rng, d); const k = randvec(rng, d); dots.push(dot(q, k)); }
  const root = Math.sqrt(d);
  return { d, std: std(dots), root, stdScaled: std(dots.map((x) => x / root)) };
}

/** Table 2: one query against `keys` random keys, `queries` times: the mean top weight and the share of queries whose top weight is above 0.99, without and with the divisor. */
export function saturation(rng, d, queries = 300, keys = 8) {
  const root = Math.sqrt(d);
  const topU = [];
  const topS = [];
  for (let n = 0; n < queries; n += 1) {
    const q = randvec(rng, d);
    const raw = [];
    for (let j = 0; j < keys; j += 1) raw.push(dot(q, randvec(rng, d)));
    topU.push(Math.max(...softmax(raw)));
    topS.push(Math.max(...softmax(raw.map((s) => s / root))));
  }
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const frac = (xs) => xs.filter((x) => x > 0.99).length / xs.length;
  return { d, queries, keys, meanTopU: mean(topU), meanTopS: mean(topS), fracU: frac(topU), fracS: frac(topS) };
}

/** Table 3: one query against 5 random keys at width d; the scores, the weights and the slope of the second-largest weight, p (1 - p), without and with the divisor. */
export function oneRow(rng, d, keys = 5) {
  const q = randvec(rng, d);
  const raw = [];
  for (let j = 0; j < keys; j += 1) raw.push(dot(q, randvec(rng, d)));
  const view = (scores) => {
    const weights = softmax(scores);
    const order = [...weights.keys()].sort((a, b) => weights[a] - weights[b]); // ascending; stable, as Python's sorted
    const runner = order[order.length - 2];
    return { scores, weights, runner, slope: weights[runner] * (1 - weights[runner]) };
  };
  return { d, unscaled: view(raw), scaled: view(raw.map((s) => s / Math.sqrt(d))) };
}

/** The lesson's program, parts 1 to 3, in the order it draws its random numbers. */
export function lessonRun() {
  const rng = pyRandom(0);
  const table1 = LESSON_WIDTHS.map((d) => spread(rng, d));
  const table2 = LESSON_WIDTHS.map((d) => saturation(rng, d));
  const row = oneRow(rng, 1024);
  return { table1, table2, row };
}

/** What the lesson's program printed (seed 0), at full precision: running it takes over a second, so the piece keeps the result; the test runs `lessonRun()` again and requires the same numbers. */
export const LESSON = {"table1":[{"d":4,"std":1.9962112886785943,"stdScaled":0.9981056443392972},{"d":16,"std":3.8256067114686205,"stdScaled":0.9564016778671551},{"d":64,"std":8.002972945705277,"stdScaled":1.0003716182131597},{"d":256,"std":16.343188891849582,"stdScaled":1.021449305740599},{"d":1024,"std":31.282190619579602,"stdScaled":0.9775684568618626}],"table2":[{"d":4,"meanTopU":0.5193641373157513,"meanTopS":0.3376461586147785,"fracU":0.0033333333333333335,"fracS":0},{"d":16,"meanTopU":0.768155789443176,"meanTopS":0.3799274665516943,"fracU":0.13666666666666666,"fracS":0},{"d":64,"meanTopU":0.863104043981031,"meanTopS":0.3649822214664037,"fracU":0.37333333333333335,"fracS":0},{"d":256,"meanTopU":0.9303333767791581,"meanTopS":0.3498493615155962,"fracU":0.5933333333333334,"fracS":0},{"d":1024,"meanTopU":0.9692458273280139,"meanTopS":0.3616174388064177,"fracU":0.8066666666666666,"fracS":0}],"row":{"unscaled":{"scores":[26.995762386891055,-41.22777364020604,-0.7970273355637036,5.745188864597908,-45.819005261828195],"weights":[0.9999999994089575,2.3490635564760156e-30,8.506380133513582e-13,5.901918142988286e-10,2.382035386221188e-32],"runner":3,"slope":5.901918139505022e-10},"scaled":{"scores":[0.8436175745903455,-1.2883679262564387,-0.02490710423636574,0.17953715201868461,-1.431843914432131],"weights":[0.46389336786765223,0.05501848470637946,0.1946357837313517,0.23878756149358102,0.04766480220103556],"runner":3,"slope":0.18176806196953027}}};

/** What the piece shows for width d. The lesson's own run is used when seed is 0 and d is one of its five widths; every other case runs the same experiment on its own stream. */
const cache = new Map();

/** True when measure(d, seed) answers at once (the lesson's own run, or one already drawn); false when it has to draw random vectors first, which can take most of a second at the widest heads. */
export function isReady(d, seed = 0) {
  return (seed === 0 && LESSON_WIDTHS.includes(d)) || cache.has(`${d}/${seed}`);
}

export function measure(d, seed = 0) {
  const key = `${d}/${seed}`;
  if (cache.has(key)) return cache.get(key);
  let result;
  if (seed === 0 && LESSON_WIDTHS.includes(d)) {
    const i = LESSON_WIDTHS.indexOf(d);
    const t1 = LESSON.table1[i];
    const t2 = LESSON.table2[i];
    const fromLesson = d === 1024;
    result = {
      d, seed, fromLesson: true,
      spread: { d, std: t1.std, root: Math.sqrt(d), stdScaled: t1.stdScaled },
      saturation: { d, queries: 300, keys: 8, meanTopU: t2.meanTopU, meanTopS: t2.meanTopS, fracU: t2.fracU, fracS: t2.fracS },
      row: fromLesson ? { d, ...LESSON.row } : oneRow(pyRandom(1000 + d), d),
      rowFromLesson: fromLesson
    };
  } else {
    const rng = pyRandom((seed + 1) * 100003 + d);
    result = { d, seed, fromLesson: false, spread: spread(rng, d), saturation: saturation(rng, d), row: oneRow(rng, d), rowFromLesson: false };
  }
  cache.set(key, result);
  return result;
}
