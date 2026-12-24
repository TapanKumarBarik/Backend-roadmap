import test from 'node:test';
import assert from 'node:assert/strict';
import { NEG, SCORES, SHAPE_N, TYPES, allowedGrid, countAllowed, emptyRows, leakTests, maskedWeights, softmaxRow } from './genaiMask.js';

// The expected numbers are what the program of lesson 07 (Section 4 parts 1 to 3, and lab Step 1 and Step 2) printed.
const r = (x, k) => Math.round(x * 10 ** k) / 10 ** k;

test('the five mask types of the piece', () => {
  assert.deepEqual(TYPES, ['none', 'causal', 'padding', 'window', 'prefix']);
});

test('part 1: weight on the future with -inf is 0.0% in every row; with 0 it is 21.4%, 6.8%, 10.5% and 0.0%', () => {
  const causal = allowedGrid('causal', 4);
  const good = maskedWeights(SCORES, causal, NEG);
  const bad = maskedWeights(SCORES, causal, 0);
  assert.deepEqual(good.map((x) => x.forbidden), [0, 0, 0, 0]);
  assert.deepEqual(bad.map((x) => r(x.forbidden * 100, 1)), [21.4, 6.8, 10.5, 0]);
});

test('part 1: the row weights with 0 written (0.786 0.071 0.071 0.071 / 0.102 0.831 0.034 0.034 / 0.064 0.128 0.703 0.105 / 0.013 0.003 0.09 0.894)', () => {
  const bad = maskedWeights(SCORES, allowedGrid('causal', 4), 0);
  const printed = [[0.786, 0.071, 0.071, 0.071], [0.102, 0.831, 0.034, 0.034], [0.064, 0.128, 0.703, 0.105], [0.013, 0.003, 0.09, 0.894]];
  bad.forEach((x, i) => assert.deepEqual(x.weights.map((w) => r(w, 3)), printed[i], `row ${i}`));
  assert.deepEqual(maskedWeights(SCORES, allowedGrid('causal', 4), NEG)[0].weights, [1, 0, 0, 0], 'with -inf row 0 reads only itself');
});

test('Section 2: row 0 with 0 is exp(2.4) / (exp(2.4) + 3) = 0.786, because three forbidden keys count as e^0 = 1 against e^2.4 = 11.02', () => {
  assert.equal(r(Math.exp(2.4), 2), 11.02);
  assert.equal(r(Math.exp(2.4) / (Math.exp(2.4) + 3), 3), 0.786);
});

test('part 2: edit the last token. No mask moves rows 0-2 by 3.3718, 3.8675, 3.6199; causal with 0 by 0.2008, 0.2008, 0.0107; causal with -inf by exactly 0', () => {
  assert.deepEqual(leakTests(allowedGrid('none', 4), NEG).lastToken.map((x) => r(x, 4)), [3.3718, 3.8675, 3.6199]);
  assert.deepEqual(leakTests(allowedGrid('causal', 4), 0).lastToken.map((x) => r(x, 4)), [0.2008, 0.2008, 0.0107]);
  assert.deepEqual(leakTests(allowedGrid('causal', 4), NEG).lastToken, [0, 0, 0]);
});

test('part 3: change the pad slot. Causal only moves rows 1-3 by 16.1116, 16.0908, 16.131; causal + padding moves them by exactly 0, and row 0 has nothing to read', () => {
  assert.deepEqual(leakTests(allowedGrid('causal', 4), NEG).padSlot.map((x) => r(x, 4)), [16.1116, 16.0908, 16.131]);
  const withPad = allowedGrid('causal', 4, { pad: 1 });
  assert.deepEqual(leakTests(withPad, NEG).padSlot, [0, 0, 0]);
  assert.deepEqual(emptyRows(withPad), [0]);
});

test('part 3 with the future written as 0 (the same program run with fill 0): changing the pad slot moves rows 1-3 by 16.0502, 16.0879, 16.131', () => {
  assert.deepEqual(leakTests(allowedGrid('causal', 4), 0).padSlot.map((x) => r(x, 4)), [16.0502, 16.0879, 16.131]);
});

test('lab Step 1: a row that may read nothing gives NaN with -inf (the row maximum is -inf, and -inf minus -inf is NaN) and a plain 0.25 with 0 written', () => {
  const grid = allowedGrid('causal', 4, { pad: 1 });
  const rows = maskedWeights(SCORES, grid, NEG);
  assert.equal(rows[0].nothingToRead, true);
  assert.ok(rows[0].weights.every(Number.isNaN));
  assert.ok(Number.isNaN(rows[0].forbidden));
  const zero = maskedWeights(SCORES, grid, 0);
  assert.deepEqual(zero[0].weights, [0.25, 0.25, 0.25, 0.25]);
  assert.equal(zero[0].forbidden, 1);
  assert.ok(rows.slice(1).every((x) => x.weights.every((w) => !Number.isNaN(w))));
  assert.ok(softmaxRow([NEG, NEG, NEG, NEG]).every(Number.isNaN));
});

test('lab Step 2: at 8 tokens the causal mask allows 36 of 64 cells, a window of 3 allows 21, a prefix of 3 allows 39 and a prefix of 8 allows all 64', () => {
  assert.equal(SHAPE_N, 8);
  assert.equal(countAllowed(allowedGrid('causal', 8)), 36);
  assert.equal(countAllowed(allowedGrid('window', 8, { window: 3 })), 21);
  assert.equal(countAllowed(allowedGrid('prefix', 8, { prefix: 3 })), 39);
  assert.equal(countAllowed(allowedGrid('prefix', 8, { prefix: 8 })), 64);
  assert.equal(countAllowed(allowedGrid('none', 8)), 64);
  assert.equal(countAllowed(allowedGrid('prefix', 8, { prefix: 0 })), 36, 'a prefix of length 0 is the plain causal mask');
});

test('lab Step 2: the rows of the grids are the ones printed (window row 3 reads columns 1 to 3, prefix row 0 reads columns 0 to 2)', () => {
  const cells = (g) => g.map((row) => row.map((v) => (v ? '#' : '.')).join(' '));
  assert.equal(cells(allowedGrid('window', 8, { window: 3 }))[3], '. # # # . . . .');
  assert.equal(cells(allowedGrid('window', 8, { window: 3 }))[0], '# . . . . . . .');
  assert.equal(cells(allowedGrid('prefix', 8, { prefix: 3 }))[0], '# # # . . . . .');
  assert.equal(cells(allowedGrid('prefix', 8, { prefix: 3 }))[7], '# # # # # # # #');
  assert.equal(cells(allowedGrid('causal', 8))[7], '# # # # # # # #');
});

test('masks combine by "and": padding slots are removed from every type, and the padding type with one slot hides only column 0', () => {
  const g = allowedGrid('padding', 4, { pad: 1 });
  assert.deepEqual(g.map((row) => row.filter(Boolean).length), [3, 3, 3, 3]);
  assert.equal(countAllowed(allowedGrid('causal', 4, { pad: 2 })), 3, 'row 2 reads column 2, row 3 reads columns 2 and 3, rows 0 and 1 read nothing');
  assert.equal(countAllowed(allowedGrid('window', 4, { window: 2, pad: 1 })), 5, 'rows 1, 2, 3 read 1, 2, 2 cells; row 0 reads nothing');
});

test('a window of 1 reads only itself and a window wider than the sequence is the causal mask', () => {
  assert.equal(countAllowed(allowedGrid('window', 6, { window: 1 })), 6);
  assert.equal(countAllowed(allowedGrid('window', 6, { window: 6 })), countAllowed(allowedGrid('causal', 6)));
});

test('the leak test on a sliding window or a prefix: a window that cannot see the last token passes; a full-length prefix leaks', () => {
  assert.deepEqual(leakTests(allowedGrid('window', 4, { window: 2 }), NEG).lastToken, [0, 0, 0]);
  assert.ok(leakTests(allowedGrid('prefix', 4, { prefix: 4 }), NEG).lastToken.some((x) => x > 1));
});
