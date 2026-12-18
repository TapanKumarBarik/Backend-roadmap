// The runs behind the counting pieces (lecture 49): the same loops as the lecture's programs, run on the lists the reader picks, with every step recorded.

/**
 * Sort Array in given Order by counting (the second step of the first ladder): count every number of `a` once, walk `b` writing each counted number as often as it was counted and
 * deleting it from the table, then write what is left smallest first. Every step is kind 'walk' (a number of `b`: `c` is how often it was counted, 0 when `a` has none), kind 'rest'
 * (a number that is not in `b`) or the last, 'done'; `out` is what has been written so far, `table` what is still counted. `slow` is the looks of picking the items of `a` out once for every
 * number of `b`.
 *
 * @param {number[]} a
 * @param {number[]} b  different numbers
 */
export function orderRun(a, b) {
  const count = new Map();
  for (const x of a) count.set(x, (count.get(x) || 0) + 1);
  const table = () => [...count.entries()].map(([value, c]) => ({ value, c }));
  /** @type {number[]} */
  const out = [];
  const steps = [{ kind: 'start', out: [], table: table(), looks: a.length }];
  let looks = a.length;
  const write = (x, c) => { for (let k = 0; k < c; k++) out.push(x); };
  for (const x of b) {
    looks++;
    const c = count.get(x) || 0;
    write(x, c);
    count.delete(x);
    steps.push({ kind: 'walk', x, c, out: out.slice(), table: table(), looks });
  }
  for (const x of [...count.keys()].sort((p, q) => p - q)) {
    const c = count.get(x);
    write(x, c);
    count.delete(x);
    steps.push({ kind: 'rest', x, c, out: out.slice(), table: table(), looks });
  }
  steps.push({ kind: 'done', out: out.slice(), table: [], looks, slow: a.length * b.length });
  return { steps, out, looks, slow: a.length * b.length };
}
