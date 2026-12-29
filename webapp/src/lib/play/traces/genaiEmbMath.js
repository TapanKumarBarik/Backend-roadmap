// Small numeric helpers shared by the embeddings pieces (lessons 03, 04, 08 and 13), written to give the numbers Python 3.13 gives: its sum() adds floats with a running compensation
// (since Python 3.12), so a dot product here is summed the same way and a close ranking is not decided by the last bit of a plain loop.

/** Python's sum() of a list of floats: Neumaier's compensated sum, as CPython 3.12 and later do it. */
export function pySum(items) {
  let total = 0;
  let c = 0;
  for (const x of items) {
    const t = total + x;
    if (Math.abs(total) >= Math.abs(x)) c += (total - t) + x;
    else c += (x - t) + total;
    total = t;
  }
  return c !== 0 && Number.isFinite(c) ? total + c : total;
}

export const dot = (a, b) => pySum(a.map((x, i) => x * b[i]));
export const norm = (a) => Math.sqrt(dot(a, a));
export const unit = (a) => { const n = norm(a); return n === 0 ? a.slice() : a.map((x) => x / n); };
export const l2 = (a, b) => Math.sqrt(pySum(a.map((x, i) => (x - b[i]) * (x - b[i]))));

/** log of the gamma function for x > 0 (Lanczos), enough for the ball volumes of lesson 04 to one decimal in log10. */
export function lgamma(x) {
  const g = 7;
  const coef = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  const z = x - 1;
  let a = coef[0];
  const t = z + g + 0.5;
  for (let i = 1; i < g + 2; i += 1) a += coef[i] / (z + i);
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(a);
}

/** Python's format(x, '.nf'): the same as toFixed except on an exact tie such as 0.0625 to 3 places, where Python rounds half to even ('0.062') and toFixed rounds up ('0.063'). */
export function pyFixed(x, n) {
  if (!Number.isFinite(x)) return String(x);
  const long = Math.abs(x).toFixed(n + 30);
  const digits = long.replace('.', '');
  const keep = digits.length - 30;
  let whole = BigInt(digits.slice(0, keep));
  if (/^50*$/.test(digits.slice(keep)) && whole % 2n === 1n) whole += 1n;
  else if (!/^50*$/.test(digits.slice(keep))) return x.toFixed(n);
  const text = whole.toString().padStart(n + 1, '0');
  const out = n === 0 ? text : `${text.slice(0, text.length - n)}.${text.slice(text.length - n)}`;
  return x < 0 && Number(out) !== 0 ? `-${out}` : out;
}
