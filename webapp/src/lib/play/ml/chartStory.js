// The numbers behind the chart-story lab: the same data told two ways. Pure functions.
// Petal lengths of the 150 flowers of Fisher's iris data, in tenths of a centimetre (whole numbers, so no rounding decides a bin).
export const PETALS = [
  14, 14, 13, 15, 14, 17, 14, 15, 14, 15, 15, 16, 14, 11, 12, 15, 13, 14, 17, 15, 17, 15, 10, 17, 19, 16, 16,
  15, 14, 16, 16, 15, 15, 14, 15, 12, 13, 14, 13, 15, 13, 13, 13, 16, 19, 14, 16, 14, 15, 14, 47, 45, 49, 40,
  46, 45, 47, 33, 46, 39, 35, 42, 40, 47, 36, 44, 45, 41, 45, 39, 48, 40, 49, 47, 43, 44, 48, 50, 45, 35, 38,
  37, 39, 51, 45, 45, 47, 44, 41, 40, 44, 46, 40, 33, 42, 42, 42, 43, 30, 41, 60, 51, 59, 56, 58, 66, 45, 63,
  58, 61, 51, 53, 55, 50, 51, 53, 55, 67, 69, 50, 57, 49, 67, 49, 57, 60, 48, 49, 56, 58, 61, 64, 56, 51, 56,
  61, 56, 55, 48, 54, 56, 51, 51, 59, 57, 52, 50, 52, 54, 51
];
export const LOW = 10; // the shortest petal, in tenths of a cm: the first bin starts here

/** Counts per bin of `width` tenths of a cm, starting at 1.0 cm. */
export function histogram(values, width) {
  const bins = Math.floor((Math.max(...values) - LOW) / width) + 1;
  const counts = new Array(bins).fill(0);
  for (const v of values) counts[Math.floor((v - LOW) / width)] += 1;
  return counts;
}

/** Bins taller than both neighbours. */
export function peaks(counts) {
  let n = 0;
  for (let i = 1; i < counts.length - 1; i++) if (counts[i] > counts[i - 1] && counts[i] > counts[i + 1]) n += 1;
  return n;
}

/** Empty bins with flowers on both sides: a gap in the data. */
export function emptyInside(counts) {
  const first = counts.findIndex((c) => c > 0);
  const last = counts.length - 1 - [...counts].reverse().findIndex((c) => c > 0);
  return counts.slice(first, last + 1).filter((c) => c === 0).length;
}

/** What a reader would take from the histogram: one hump, two groups, or a forest of peaks. */
export function verdict(counts) {
  if (peaks(counts) >= 6) return 'noise';
  return emptyInside(counts) > 0 ? 'two' : 'one';
}

// Disease progression of the 442 patients of scikit-learn's diabetes data, split by the two codes of the sex column (n = 235 and 207).
export const MEANS = { a: 149.02127659574467, b: 155.66666666666666 };
export const INTERVAL = { low: -7.85, high: 20.94 }; // 95% bootstrap interval for the difference of the means, from the lesson's program

/** How the second bar looks next to the first when the axis starts at `base`, and by what factor the chart exaggerates the true difference. */
export function baselineStory(base) {
  const seen = (MEANS.b - base) / (MEANS.a - base);
  const truth = MEANS.b / MEANS.a;
  return { seen, truth, lie: (seen - 1) / (truth - 1) };
}
