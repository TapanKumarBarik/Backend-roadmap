import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PRESETS, NA_VALUES, parseCells, pyFloat, readColumn } from './csvGuess.js';

// What pandas 3.1.2 returned for each column in each setting (written by a program that calls pd.read_csv; see csvGuess.cases.json).
const cases = JSON.parse(readFileSync(new URL('./csvGuess.cases.json', import.meta.url), 'utf8'));

test('the model gives the dtype and the cells pandas gave, in every setting, for every column of the pandas run', () => {
  assert.ok(cases.length >= 90);
  for (const c of cases) {
    const r = readColumn(c.values, { declared: c.declared, keepDefaultNa: c.keep });
    const label = JSON.stringify(c);
    assert.equal(r.dtype, c.dtype, `dtype: ${label}`);
    assert.deepEqual(r.cells.map((x) => x.shown), c.shown, `cells: ${label}`);
  }
});

test('pandas has 19 default missing-value strings', () => {
  assert.equal(NA_VALUES.length, 19);
});

test('the lesson sample: 11 of the 24 cells of the sample change with the defaults (clone ids 4, sample ids 4, zip 1, country 2) and none when declared', () => {
  const total = (opts) => PRESETS.filter((p) => ['gene', 'clone_id', 'sample_id', 'zip', 'country', 'expression'].includes(p.id)).reduce((n, p) => n + readColumn(p.values, opts).changed, 0);
  assert.equal(total({}), 11);
  assert.equal(total({ declared: true, keepDefaultNa: false }), 0);
});

test('python-style floats', () => {
  assert.equal(pyFloat(2.310009e19), '2.310009e+19');
  assert.equal(pyFloat(12.5), '12.5');
  assert.equal(pyFloat(1000), '1000.0');
  assert.equal(pyFloat(1e-5), '1e-05');
});

test('parseCells trims, keeps empty cells, and refuses empty or long input', () => {
  assert.deepEqual(parseCells('SEPT2, , 007'), ['SEPT2', '', '007']);
  assert.equal(parseCells('  '), null);
  assert.equal(parseCells('1,2,3,4,5,6,7,8,9,10,11,12,13'), null);
});
