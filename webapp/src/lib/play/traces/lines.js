// The run behind the line piece (lecture 50): the same loops as the lecture's programs for Points on same line, run on the points the reader picks, with every look recorded.

const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));

/**
 * The most points on one line by directions: for each point (the anchor), the direction to every later point, divided by the gcd and turned to point one way, is the key of a count; the best
 * line through the anchor has one more point than the biggest count. Every step is kind 'look' (an anchor `i`, the point `j`, the step `(dx, dy)`, the gcd `g`, the direction `(ndx, ndy)`,
 * whether it was turned round (`flipped`), `count` of the key so far, `same` the points counted under it, `table` of the anchor so far, `best` so far and the `looks`) or the last, kind 'done'. `slow` is the looks of the cross
 * product of every pair of points against every point.
 *
 * @param {Array<[number, number]>} points  different points
 */
export function lineRun(points) {
  const n = points.length;
  const steps = [{ kind: 'start', best: Math.min(n, 2), looks: 0 }];
  let best = Math.min(n, 2);
  let looks = 0;
  if (n >= 3) {
    for (let i = 0; i < n; i++) {
      /** @type {Map<string, number>} */
      const count = new Map();
      /** @type {Map<string, number[]>} */
      const members = new Map();
      for (let j = i + 1; j < n; j++) {
        looks++;
        let dx = points[j][0] - points[i][0];
        let dy = points[j][1] - points[i][1];
        const g = gcd(Math.abs(dx), Math.abs(dy));
        dx /= g;
        dy /= g;
        const flipped = dx < 0 || (dx === 0 && dy < 0);
        if (flipped) { dx = -dx; dy = -dy; }
        const key = `${dx},${dy}`;
        const seen = (count.get(key) || 0) + 1;
        count.set(key, seen);
        members.set(key, [...(members.get(key) || []), j]);
        best = Math.max(best, seen + 1);
        const table = [...count.entries()].map(([k, c]) => ({ key: k.split(',').map(Number), c }));
        steps.push({ kind: 'look', i, j, dx: points[j][0] - points[i][0], dy: points[j][1] - points[i][1], g, ndx: dx, ndy: dy, flipped, count: seen, same: members.get(key).slice(), table, best, looks, first: j === i + 1 });
      }
    }
  }
  steps.push({ kind: 'done', best, looks, slow: n < 3 ? 0 : (n * (n - 1) / 2) * n });
  return { steps, best, looks, slow: n < 3 ? 0 : (n * (n - 1) / 2) * n };
}
