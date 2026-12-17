/** Three screening "tests" made from the Wisconsin breast-cancer data (569 tumours, 212 malignant, 357 benign): a measurement and a cut-off each.
 *  CELLS holds the real counts [malignant, benign] for every combination of the three results, key = A, B, C as 1 (positive) or 0 (negative). */
export const TESTS = [
  { key: 'A', name: 'mean concave points of at least 0.05' },
  { key: 'B', name: 'worst radius of at least 16' },
  { key: 'C', name: 'mean texture of at least 20' }
];

export const CELLS = {
  111: [117, 0], 110: [60, 7], 101: [11, 3], 100: [5, 20],
  '011': [10, 6], '010': [4, 24], '001': [4, 74], '000': [1, 223]
};

export const MAL = 212;
export const BEN = 357;
export const DATA_RATE = MAL / (MAL + BEN);
export const RATES = [DATA_RATE, 0.05, 0.01, 0.001];

/** results: an array of three entries, each 1 (positive), 0 (negative) or null (the test was not run). */
export function matching(results) {
  let mal = 0;
  let ben = 0;
  for (const [key, [m, b]] of Object.entries(CELLS)) {
    if (results.every((r, i) => r === null || r === Number(key[i]))) { mal += m; ben += b; }
  }
  return { mal, ben };
}

/** Sensitivity and specificity of one test taken alone. */
export function single(index) {
  const pos = matching(results1(index, 1));
  return { sens: pos.mal / MAL, spec: 1 - pos.ben / BEN };
}

function results1(index, value) {
  const r = [null, null, null];
  r[index] = value;
  return r;
}

const odds = (p) => p / (1 - p);
const prob = (o) => (Number.isFinite(o) ? o / (1 + o) : 1);

/** The posterior after the chosen results at a base rate, two ways: counting the tumours that had exactly this pattern, and multiplying each test's own likelihood ratio (which assumes the tests are independent given the diagnosis). */
export function posterior(results, rate) {
  const { mal, ben } = matching(results);
  const counted = mal / MAL / (ben / BEN);
  let product = 1;
  results.forEach((r, i) => {
    if (r === null) return;
    const { sens, spec } = single(i);
    product *= r === 1 ? sens / (1 - spec) : (1 - sens) / spec;
  });
  const prior = odds(rate);
  return { mal, ben, countedRatio: counted, productRatio: product, counted: prob(prior * counted), product: prob(prior * product), n: mal + ben };
}

/** Out of `people` tested at the base rate: how many have this pattern, and how many of those are sick. */
export function perPeople(results, rate, people = 10000) {
  const { mal, ben } = matching(results);
  const sick = people * rate * (mal / MAL);
  const healthy = people * (1 - rate) * (ben / BEN);
  return { sick, healthy };
}
