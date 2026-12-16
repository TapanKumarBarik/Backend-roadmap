import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PRESETS, parseRows, summarise } from './groupSummary.js';

// What pandas 3.1.2 returned for groupby("key")["value"].agg(...) on these tables (written by a program; see groupSummary.cases.json).
const cases = JSON.parse(readFileSync(new URL('./groupSummary.cases.json', import.meta.url), 'utf8'));
const close = (a, b, label) => (a === null || b === null ? assert.equal(a, b, label) : assert.ok(Math.abs(a - b) < 1e-9, `${label}: ${a} against ${b}`));

test('the groups, their size, count, sum and mean match pandas on every table, with and without dropna', () => {
  assert.equal(cases.length, 14);
  for (const c of cases) {
    const r = summarise(c.rows, { dropna: c.dropna });
    assert.equal(r.groups.length, c.groups.length);
    c.groups.forEach((g, i) => {
      assert.equal(r.groups[i].key, g.key);
      assert.equal(r.groups[i].size, g.size);
      assert.equal(r.groups[i].count, g.count);
      close(r.groups[i].sum, g.sum, 'sum');
      close(r.groups[i].mean, g.mean, 'mean');
    });
    close(r.meanOfMeans, c.meanOfMeans, 'mean of means');
    close(r.meanOfRows, c.meanOfRows, 'mean of rows');
    close(r.total, c.total, 'total');
    close(r.sumOfGroups, c.sumOfGroups, 'sum of groups');
  }
});

test("the lesson's orders: group sums add up to 57 of 64 until the missing key is kept", () => {
  const { rows } = parseRows(PRESETS[0].text);
  const dropped = summarise(rows);
  assert.equal(dropped.total, 64);
  assert.equal(dropped.sumOfGroups, 57);
  assert.equal(dropped.missingKeyRows, 1);
  assert.equal(summarise(rows, { dropna: false }).sumOfGroups, 64);
  assert.ok(Math.abs(dropped.meanOfMeans - 14.111) < 5e-4);
  assert.ok(Math.abs(dropped.meanOfRows - 11.4) < 1e-9);
  assert.ok(Math.abs(dropped.weightedMean - 11.4) < 1e-9);
});

test('the 12 patients by decade: the mean of the six group means is 25.846 and the mean of the rows is 26', () => {
  const r = summarise(parseRows(PRESETS[1].text).rows);
  assert.equal(r.groups.length, 6);
  assert.ok(Math.abs(r.meanOfMeans - 25.846) < 5e-4);
  assert.ok(Math.abs(r.meanOfRows - 26) < 1e-9);
});

test('parseRows: empty keys and values are missing; a line that is not key and number is reported', () => {
  assert.deepEqual(parseRows('a, 1\n, 2\nb,').rows, [['a', 1], [null, 2], ['b', null]]);
  assert.equal(parseRows('a, 1\nb 2').error, 2);
  assert.equal(parseRows('a, x').error, 1);
  assert.equal(parseRows('').error, 0);
});
