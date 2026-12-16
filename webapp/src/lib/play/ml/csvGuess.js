// What pandas read_csv does to one column of text, as pure functions for the CSV lab. Only the main rules are modelled: the 19 default missing-value
// strings, whole numbers (leading zeros dropped, int64 then uint64 then text when too big), decimal and exponent numbers, True/False words, and everything else as text. Spaces around a value,
// thousands separators, infinity and dates are not modelled. The rules were checked against pandas 3.1.2 on the cases in csvGuess.test.js.

/** The 19 strings read_csv treats as missing unless keep_default_na=False. */
export const NA_VALUES = ['', '#N/A', '#N/A N/A', '#NA', '-1.#IND', '-1.#QNAN', '-NaN', '-nan', '1.#IND', '1.#QNAN', '<NA>', 'N/A', 'NA', 'NULL', 'NaN', 'None', 'n/a', 'nan', 'null'];
const NA = new Set(NA_VALUES);
const BOOLS = new Set(['True', 'False', 'TRUE', 'FALSE', 'true', 'false']);
const INT = /^[+-]?\d+$/;
const FLOAT = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

/** The columns of the lesson's sample file, and a few more that show the other rules. */
export const PRESETS = [
  { id: 'gene', values: ['SEPT2', 'MARCH1', 'DEC1', 'TP53'] },
  { id: 'clone_id', values: ['2310009E13', '4930430E12', '1110059E24', '5730409E11'] },
  { id: 'sample_id', values: ['007', '008', '009', '010'] },
  { id: 'zip', values: ['02134', '10001', '94103', '60601'] },
  { id: 'country', values: ['NA', 'US', 'IN', 'NA'] },
  { id: 'expression', values: ['12.5', '3.25', '', '0.75'] },
  { id: 'flag', values: ['TRUE', 'FALSE', 'TRUE', ''] }
];

/** A float the way Python prints it: shortest digits that read back, and an exponent from 1e16 up or below 1e-4. */
export function pyFloat(x) {
  if (!Number.isFinite(x)) return x > 0 ? 'inf' : x < 0 ? '-inf' : 'nan';
  const [mant, expText] = x.toExponential().split('e');
  const exp = Number(expText);
  if (exp < -4 || exp >= 16) return `${mant}e${exp < 0 ? '-' : '+'}${String(Math.abs(exp)).padStart(2, '0')}`;
  const text = String(x);
  return /^-?\d+$/.test(text) ? `${text}.0` : text;
}

/** The dtype read_csv gives a column, the cells as it holds them (null for missing), and how many cells no longer say what the file said. */
export function readColumn(values, { declared = false, keepDefaultNa = true } = {}) {
  const isNa = (v) => keepDefaultNa && NA.has(v);
  const present = values.filter((v) => !isNa(v));
  const gaps = values.length - present.length;
  let dtype;
  let shown;
  if (declared) {
    dtype = 'string';
    shown = values.map((v) => (isNa(v) ? null : v));
  } else if (present.length === 0) {
    dtype = 'float64';
    shown = values.map(() => null);
  } else if (present.every((v) => INT.test(v))) {
    const nums = present.map((v) => BigInt(v));
    const lo = nums.reduce((a, b) => (b < a ? b : a));
    const hi = nums.reduce((a, b) => (b > a ? b : a));
    if (gaps) {
      dtype = 'float64';
      shown = values.map((v) => (isNa(v) ? null : pyFloat(Number(v))));
    } else if (lo >= -(2n ** 63n) && hi < 2n ** 63n) {
      dtype = 'int64';
      shown = values.map((v) => String(BigInt(v)));
    } else if (lo >= 0n && hi < 2n ** 64n) {
      dtype = 'uint64';
      shown = values.map((v) => String(BigInt(v)));
    } else {
      dtype = 'object'; // too big for any integer dtype: the text is kept
      shown = values.slice();
    }
  } else if (present.every((v) => FLOAT.test(v))) {
    dtype = 'float64';
    shown = values.map((v) => (isNa(v) ? null : pyFloat(Number(v))));
  } else if (present.every((v) => BOOLS.has(v))) {
    dtype = gaps ? 'object' : 'bool';
    shown = values.map((v) => (isNa(v) ? null : v.toLowerCase() === 'true' ? 'True' : 'False'));
  } else {
    dtype = 'str';
    shown = values.map((v) => (isNa(v) ? null : v));
  }
  const cells = values.map((text, i) => ({ text, shown: shown[i], missing: shown[i] === null }));
  const changed = cells.filter((c) => (c.missing ? c.text !== '' : c.shown !== c.text)).length;
  return { dtype, cells, changed, gaps };
}

/** "SEPT2, MARCH1, ,TP53" as a list of cells (trimmed, empty ones kept), or null when it is empty or has more than 12 cells. */
export function parseCells(text) {
  const t = String(text).replace(/\s+$/, '');
  if (t.trim() === '') return null;
  const cells = t.split(',').map((c) => c.trim());
  return cells.length <= 12 ? cells : null;
}
