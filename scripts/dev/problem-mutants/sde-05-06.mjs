// Mutants for the SDE Program's track 05, lecture 50 problems (scripts/dev/problem-sources/sde-05-06-hashing-2.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly: a mutant that only a timeout would catch is not listed.
// Left out on purpose: removing the length check of Compare Sorted Subarrays (runs of different lengths have different totals anyway, so the answers are the same), and a start of 1 for the best line (every pair already gives at least 2).
export default {
  'count-right-triangles': [
    ['the corner is counted in its row and column', 'total += (in_row[y] - 1) * (in_col[x] - 1)', 'total += in_row[y] * in_col[x]'],
    ['the counts are added, not multiplied', 'total += (in_row[y] - 1) * (in_col[x] - 1)', 'total += (in_row[y] - 1) + (in_col[x] - 1)'],
    ['only the row is used', 'total += (in_row[y] - 1) * (in_col[x] - 1)', 'total += in_row[y] - 1'],
    ['the rows are keyed by x', 'in_row[y] = in_row.get(y, 0) + 1', 'in_row[x] = in_row.get(x, 0) + 1'],
    ['the columns are keyed by y', 'in_col[x] = in_col.get(x, 0) + 1', 'in_col[y] = in_col.get(y, 0) + 1'],
  ],
  'count-rectangles': [
    ['the heights of a column are not sorted', 'ys.sort()', 'pass'],
    ['the pair is counted after it is increased', 'total += seen.get(key, 0)\n                seen[key] = seen.get(key, 0) + 1', 'seen[key] = seen.get(key, 0) + 1\n                total += seen.get(key, 0)'],
    ['one per shared pair', 'total += seen.get(key, 0)', 'total += 1 if key in seen else 0'],
    ['the key is one height', 'key = (ys[a], ys[b])', 'key = ys[a]'],
    ['the pair is a pair of widths: the column is forgotten', 'key = (ys[a], ys[b])', 'key = (ys[a], ys[b], len(ys))'],
    ['the count is not increased', 'seen[key] = seen.get(key, 0) + 1', 'seen[key] = 1'],
    ['a column is paired with itself', 'for b in range(a + 1, len(ys)):', 'for b in range(a, len(ys)):'],
  ],
  'points-on-same-line': [
    ['a decimal slope for the key', 'key = (dx, dy)', "key = dy / dx if dx else 'vertical'"],
    ['the direction is not made one way', 'if dx < 0 or (dx == 0 and dy < 0):', 'if False:'],
    ['the direction is not in lowest terms', 'g = gcd(abs(dx), abs(dy))', 'g = 1'],
    ['the point itself is not counted', 'if count[key] + 1 > best:', 'if count[key] > best:'],
    ['one or two points give two', 'if n < 3:\n        return n', 'if n < 3:\n        return 2'],
    ['the sign flips only dx', 'dx, dy = -dx, -dy', 'dx = -dx'],
  ],
  'compare-sorted-subarrays': [
    ['the values are the weights', 'weight[v] = rng.getrandbits(61)', 'weight[v] = v'],
    ['a value gets a new weight every time', 'if v not in weight:', 'if True:'],
    ['every query with equal lengths is equal', 'elif prefix[r1 + 1] - prefix[l1] == prefix[r2 + 1] - prefix[l2]:', 'elif True:'],
    ['the first run is the second', 'prefix[r2 + 1] - prefix[l2]:', 'prefix[r1 + 1] - prefix[l1]:'],
    ['the first run stops one early', 'elif prefix[r1 + 1] - prefix[l1]', 'elif prefix[r1] - prefix[l1]'],
    ['the lengths are compared by their ends', 'if r1 - l1 != r2 - l2:', 'if r1 != r2:'],
  ],
}
