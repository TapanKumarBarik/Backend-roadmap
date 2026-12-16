// The arithmetic of the least-squares lab (lib/play/widgets/olsFitLab.js), kept apart from the page so a test can check it in plain Node.

/** Anscombe's quartet (Anscombe 1973, The American Statistician 27(1):17-21): four datasets with the same least-squares line. */
export const ANSCOMBE = {
  I: { x: [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5], y: [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68] },
  II: { x: [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5], y: [9.14, 8.14, 8.74, 8.77, 9.26, 8.1, 6.13, 3.1, 9.13, 7.26, 4.74] },
  III: { x: [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5], y: [7.46, 6.77, 12.74, 7.11, 7.81, 8.84, 6.08, 5.39, 8.15, 6.42, 5.73] },
  IV: { x: [8, 8, 8, 8, 8, 8, 8, 19, 8, 8, 8], y: [6.58, 5.76, 7.71, 8.84, 8.47, 7.04, 5.25, 12.5, 5.56, 7.91, 6.89] }
};

/** The points of one set as [{x, y}]. */
export const pointsOf = (name) => ANSCOMBE[name].x.map((x, i) => ({ x, y: ANSCOMBE[name].y[i] }));

/** Residual sum of squares of the line y = intercept + slope * x. */
export function rss(points, slope, intercept) {
  let total = 0;
  for (const p of points) total += (p.y - (intercept + slope * p.x)) ** 2;
  return total;
}

/**
 * The least-squares line through the points: slope = Sxy / Sxx, intercept = mean(y) - slope * mean(x). With every x equal (or fewer than two points) there is no
 * slope to find: the line is flat at the mean of y and `defined` is false.
 */
export function olsFit(points) {
  const n = points.length;
  if (n === 0) return { slope: 0, intercept: 0, rss: 0, r2: 0, sum: 0, orth: 0, defined: false };
  const mx = points.reduce((a, p) => a + p.x, 0) / n;
  const my = points.reduce((a, p) => a + p.y, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (const p of points) {
    sxx += (p.x - mx) ** 2;
    sxy += (p.x - mx) * (p.y - my);
    syy += (p.y - my) ** 2;
  }
  const defined = n >= 2 && sxx > 1e-12;
  const slope = defined ? sxy / sxx : 0;
  const intercept = my - slope * mx;
  const fit = rss(points, slope, intercept);
  let sum = 0;
  let orth = 0;
  for (const p of points) {
    const e = p.y - (intercept + slope * p.x);
    sum += e;
    orth += p.x * e;
  }
  return { slope, intercept, rss: fit, r2: syy > 1e-12 ? 1 - fit / syy : 0, sum, orth, defined };
}
