// Python's f"{x:.{digits}f}" rounds an exact tie to the even digit (90.25 gives "90.2"); JavaScript's toFixed rounds it up ("90.3"). The lessons print Python's, so a piece that shows a number the
// lesson printed formats it the way Python did. Only numbers that are exact ties in binary differ (90.25, 0.0625); every other number rounds the same in both.

/** x with `digits` decimals, rounding an exact tie to even, as Python does. */
export function pyFixed(x, digits) {
  if (!Number.isFinite(x)) return String(x);
  const exact = Math.abs(x).toFixed(Math.min(100, digits + 30));
  const cut = exact.length - 30;
  const rest = exact.slice(cut);
  const head = exact.slice(0, cut).replace(/\.$/, '');
  const isTie = /^50*$/.test(rest);
  if (!isTie) return x.toFixed(digits);
  const lastDigit = Number(head.replace('.', '').slice(-1));
  const down = lastDigit % 2 === 0; // the even neighbour is the one below: keep the digits as they are
  return down ? `${x < 0 ? '-' : ''}${head}` : x.toFixed(digits);
}
