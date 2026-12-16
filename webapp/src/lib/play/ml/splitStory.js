// The numbers behind the split lab: a model that predicts US real GDP from the quarter number alone, tested on a random part of the quarters and on the last
// part. Pure functions.
// US real GDP, 203 quarters from 1959Q1 to 2009Q3, in billions of chained 2005 dollars, rounded to one decimal (the macrodata set of statsmodels, compiled
// from FRED, the Federal Reserve Bank of St. Louis).
export const GDP = [
  2710.3, 2778.8, 2775.5, 2785.2, 2847.7, 2834.4, 2839.0, 2802.6, 2819.3, 2872.0, 2918.4, 2977.8, 3031.2, 3064.7, 3093.0, 3100.6, 3141.1, 3180.4,
  3240.3, 3265.0, 3338.2, 3376.6, 3422.5, 3432.0, 3516.3, 3564.0, 3636.3, 3724.0, 3815.4, 3828.1, 3853.3, 3884.5, 3918.7, 3919.6, 3950.8, 3981.0,
  4063.0, 4132.0, 4160.3, 4178.3, 4244.1, 4256.5, 4283.4, 4263.3, 4256.6, 4264.3, 4302.3, 4256.6, 4374.0, 4398.8, 4433.9, 4446.3, 4525.8, 4633.1,
  4677.5, 4754.5, 4876.2, 4932.6, 4906.3, 4953.0, 4909.6, 4922.2, 4873.5, 4854.3, 4795.3, 4831.9, 4913.3, 4977.5, 5090.7, 5128.9, 5154.1, 5191.5,
  5251.8, 5356.1, 5451.9, 5450.8, 5469.4, 5684.6, 5740.3, 5816.2, 5825.9, 5831.4, 5873.3, 5889.5, 5908.5, 5787.4, 5776.6, 5883.5, 6005.7, 5957.8,
  6030.2, 5955.1, 5857.3, 5889.1, 5866.4, 5871.0, 5944.0, 6077.6, 6197.5, 6325.6, 6448.3, 6559.6, 6623.3, 6677.3, 6740.3, 6797.3, 6903.5, 6955.9,
  7022.8, 7051.0, 7119.0, 7153.4, 7193.0, 7269.5, 7332.6, 7458.0, 7496.6, 7592.9, 7632.1, 7734.0, 7806.6, 7865.0, 7927.4, 7944.7, 8027.7, 8059.6,
  8059.5, 7988.9, 7950.2, 8003.8, 8037.5, 8069.0, 8157.6, 8244.3, 8329.4, 8417.0, 8432.5, 8486.4, 8531.1, 8643.8, 8727.9, 8847.3, 8904.3, 9003.2,
  9025.3, 9044.7, 9120.7, 9184.3, 9247.2, 9407.1, 9488.9, 9592.5, 9666.2, 9809.6, 9932.7, 10008.9, 10103.4, 10194.3, 10328.8, 10507.6, 10601.2,
  10684.0, 10819.9, 11014.3, 11043.0, 11258.5, 11267.9, 11334.5, 11297.2, 11371.3, 11340.1, 11380.1, 11477.9, 11538.8, 11596.4, 11598.8, 11645.8,
  11738.7, 11935.5, 12042.8, 12127.6, 12213.8, 12303.5, 12410.3, 12534.1, 12587.5, 12683.2, 12748.7, 12915.9, 12962.5, 12965.9, 13060.7, 13099.9,
  13204.0, 13321.1, 13391.2, 13366.9, 13415.3, 13324.6, 13141.9, 12925.4, 12901.5, 12990.3
];

export const MODELS = ['line', 'nearest', 'five'];

/** A small seeded generator (mulberry32), so a shuffle can be repeated. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Number of test quarters for a test share: what is left after the training part is rounded down, as the lesson's program does (int(n * 0.75) quarters of training). */
export const testCount = (n, share) => n - Math.floor(n * (1 - share) + 1e-9);

/** Hold out a random set of quarters. Both lists are in time order. */
export function randomSplit(n, nTest, seed) {
  const rand = mulberry32(seed);
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const test = order.slice(0, nTest).sort((a, b) => a - b);
  const train = order.slice(nTest).sort((a, b) => a - b);
  return { train, test };
}

/** Hold out the last quarters. */
export function timeSplit(n, nTest) {
  const cut = n - nTest;
  return { train: Array.from({ length: cut }, (_, i) => i), test: Array.from({ length: nTest }, (_, i) => cut + i) };
}

/** Ordinary least squares of y on the quarter number; returns the predictor. */
export function fitLine(xs, ys) {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
  }
  const slope = sxy / sxx;
  return (x) => my + slope * (x - mx);
}

/** The mean of the k training quarters nearest in time (the earlier one wins a tie); k = 1 is the value of the nearest quarter. */
export function fitNearest(xs, ys, k) {
  return (x) => {
    const order = xs.map((v, i) => i).sort((a, b) => Math.abs(xs[a] - x) - Math.abs(xs[b] - x) || xs[a] - xs[b]);
    const near = order.slice(0, k);
    return near.reduce((s, i) => s + ys[i], 0) / near.length;
  };
}

export const r2 = (actual, predicted) => {
  const mean = actual.reduce((a, b) => a + b, 0) / actual.length;
  const ssTot = actual.reduce((s, v) => s + (v - mean) ** 2, 0);
  const ssRes = actual.reduce((s, v, i) => s + (v - predicted[i]) ** 2, 0);
  return 1 - ssRes / ssTot;
};
export const meanError = (actual, predicted) => actual.reduce((s, v, i) => s + Math.abs(v - predicted[i]), 0) / actual.length;

/** Fit `model` on the training quarters and score it on both parts. */
export function evaluate(model, split, share, seed, y = GDP) {
  const n = y.length;
  const nTest = testCount(n, share);
  const { train, test } = split === 'time' ? timeSplit(n, nTest) : randomSplit(n, nTest, seed);
  const ys = train.map((i) => y[i]);
  const predict = model === 'line' ? fitLine(train, ys) : fitNearest(train, ys, model === 'five' ? 5 : 1);
  const predTrain = train.map(predict);
  const predTest = test.map(predict);
  const actualTest = test.map((i) => y[i]);
  return {
    train, test, predTrain, predTest, predict,
    r2Train: r2(ys, predTrain),
    r2Test: r2(actualTest, predTest),
    errorTest: meanError(actualTest, predTest),
    trainMax: Math.max(...ys),
    testMax: Math.max(...actualTest),
    testMin: Math.min(...actualTest)
  };
}
