// pandas groupby("key")["value"].agg(size, count, sum, mean) as pure functions for the groupby lab: what happens to a missing key, the difference between rows
// and values, and the three ways to average the groups. Checked against pandas 3.1.2 on the cases in groupSummary.test.js.

/** Tables to start from. Text is one row per line: "key, value". An empty key is a missing key, an empty value a missing value. */
export const PRESETS = [
  { id: 'orders', text: 'north, 4\nnorth, 6\nnorth, 12\nsouth, 5\nsouth,\n, 7\neast, 30' },
  { id: 'patients', text: '50s, 32.1\n40s, 21.6\n70s, 30.5\n20s, 25.3\n50s, 23.0\n20s, 22.6\n30s, 22.0\n60s, 26.2\n60s, 32.1\n20s, 30.0\n20s, 18.6\n50s, 28.0' },
  { id: 'wine', text: 'class_0, 1065\nclass_0, 1310\nclass_0, 1285\nclass_0, 1080\nclass_1, 680\nclass_1, 428\nclass_1, 480\nclass_1, 315\nclass_1, 625\nclass_2, 695\nclass_2, 500\nclass_2, 520' }
];

/** "north, 4" lines as rows [key or null, value or null]; or { error: line number } for a line that is not a key and a number. At most 40 rows. */
export function parseRows(text) {
  const lines = String(text).split('\n').filter((l, i, all) => !(l.trim() === '' && i === all.length - 1));
  if (lines.length === 0 || lines.length > 40) return { error: 0 };
  const rows = [];
  for (let i = 0; i < lines.length; i++) {
    const at = lines[i].lastIndexOf(',');
    if (at < 0) return { error: i + 1 };
    const key = lines[i].slice(0, at).trim();
    const raw = lines[i].slice(at + 1).trim();
    const value = raw === '' ? null : Number(raw);
    if (value !== null && !Number.isFinite(value)) return { error: i + 1 };
    rows.push([key === '' ? null : key, value]);
  }
  return { rows };
}

const sum = (xs) => xs.reduce((a, b) => a + b, 0);

/**
 * The groups in pandas order (keys sorted, a missing key last) with their size (rows), count (values that are not missing), sum and mean (null with no values), and the
 * totals the lab reconciles: the sum of every value, the sum of the group sums, and the mean of the rows that are in a group, of the group means, and of the group means
 * weighted by count.
 */
export function summarise(rows, { dropna = true } = {}) {
  const byKey = new Map();
  for (const [key, value] of rows) {
    if (key === null && dropna) continue;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(value);
  }
  const keys = [...byKey.keys()].sort((a, b) => (a === null ? 1 : b === null ? -1 : a < b ? -1 : a > b ? 1 : 0));
  const groups = keys.map((key) => {
    const values = byKey.get(key).filter((v) => v !== null);
    return { key, size: byKey.get(key).length, count: values.length, sum: sum(values), mean: values.length ? sum(values) / values.length : null };
  });
  const inside = groups.reduce((n, g) => n + g.count, 0);
  const means = groups.filter((g) => g.mean !== null);
  return {
    groups,
    total: sum(rows.filter((r) => r[1] !== null).map((r) => r[1])),
    sumOfGroups: sum(groups.map((g) => g.sum)),
    missingKeyRows: rows.filter((r) => r[0] === null).length,
    meanOfRows: inside ? sum(groups.map((g) => g.sum)) / inside : null,
    meanOfMeans: means.length ? sum(means.map((g) => g.mean)) / means.length : null,
    weightedMean: inside ? sum(means.map((g) => g.mean * g.count)) / inside : null
  };
}
