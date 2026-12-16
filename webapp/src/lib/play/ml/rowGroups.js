// How many Parquet row groups can a filter skip? Each row group stores the minimum and the maximum of every column; a reader skips a group whose range cannot
// contain a match. The statistics are those of a real table (the pixels of china.jpg), see photoStats.js. Pure functions for the row-group lab.
import { COLUMNS, GROUP_SIZES, HIST, LAYOUTS, ROWS } from './photoStats.js';

export { COLUMNS, GROUP_SIZES, ROWS };
export const ORDERS = ['photo', 'sorted'];
export const RANGES = { x: [0, 639], y: [0, 426], r: [0, 255], g: [0, 255], b: [0, 255] };
export const DEFAULT_FILTER = { x: [0, 50], y: [0, 30], r: [250, 255], g: [250, 255], b: [250, 255] };

/** Rows in group g (the last group is shorter). */
export const groupRows = (size, g) => Math.min(size, ROWS - g * size);

/** Clamp a bound to the range of its column; an empty or non-numeric input falls back to the given value. */
export function bound(value, column, fallback) {
  const n = Math.round(Number(value));
  if (value === '' || value == null || !Number.isFinite(n)) return fallback;
  return Math.min(RANGES[column][1], Math.max(RANGES[column][0], n));
}

/**
 * Filter low <= column <= high on a table stored in `order` with row groups of `size` rows, reading the columns in `wanted` (the filter column is always read too).
 * Returns which groups are read, the rows and values decoded, and the exact number of matching rows.
 */
export function prune({ order, size, column, low, high, wanted }) {
  const layout = LAYOUTS[`${order}${size}`];
  const read = [];
  for (let g = 0; g < layout.groups; g++) read.push(layout.max[column][g] >= low && layout.min[column][g] <= high);
  const readGroups = read.filter(Boolean).length;
  let rowsRead = 0;
  read.forEach((r, g) => { if (r) rowsRead += groupRows(size, g); });
  const columns = new Set([...wanted, column]).size;
  let matches = 0;
  for (let v = Math.max(low, 0); v <= Math.min(high, HIST[column].length - 1); v++) matches += HIST[column][v];
  return { read, groups: layout.groups, readGroups, rowsRead, columns, values: rowsRead * columns, wholeTable: ROWS * COLUMNS.length, matches };
}
