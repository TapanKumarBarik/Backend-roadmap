// Mutants for the SDE Program's track 02, lecture 11 problems (scripts/dev/problem-sources/sde-02-11-problems-on-arrays.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test. None of them is a slow but
// correct version: those fail only by running out of time, which says nothing about the tests.
export default {
  'search-row-and-column-sorted-matrix': [
    ['no step left over copies', '            while j > 0 and M[i][j - 1] == target:\n                j -= 1               # the first copy in this row\n', ''],
    ['stops one copy short', 'while j > 0 and M[i][j - 1] == target:', 'while j > 1 and M[i][j - 1] == target:'],
    ['never looks at column 0', 'while i < n and j >= 0:', 'while i < n and j > 0:'],
    ['never looks at the last row', 'while i < n and j >= 0:', 'while i < n - 1 and j >= 0:'],
    ['equal counts as bigger', 'if M[i][j] > target:', 'if M[i][j] >= target:'],
    ['column first', 'return [i, j]', 'return [j, i]'],
  ],
  'length-of-longest-consecutive-ones': [
    ['always adds one', 'joined + 1 if joined < total else joined', 'joined + 1'],
    ['cap off by one', 'joined < total', 'joined <= total'],
    ['no all-ones case', '    if total == n:\n        return n                    # all 1s: nothing to fill\n', ''],
    ['left run not carried', 'left[i] = left[i - 1] + 1', 'left[i] = 1'],
    ['right run not carried', 'right[i] = right[i + 1] + 1', 'right[i] = 1'],
    ['right run misses index 0', 'for i in range(n - 2, -1, -1):', 'for i in range(n - 2, 0, -1):'],
    ['only the left run', 'joined = left[i] + right[i]', 'joined = left[i]'],
  ],
  'spiral-order-matrix-ii': [
    ['shared rows', 'M = [[0] * n for _ in range(n)]', 'M = [[0] * n] * n'],
    ['starts at 0', 'value = 1\n', 'value = 0\n'],
    ['bottom row one short', 'for j in range(right, left - 1, -1):', 'for j in range(right, left, -1):'],
    ['left column overshoots', 'for i in range(bottom, top - 1, -1):', 'for i in range(bottom, top - 2, -1):'],
    ['top wall never moves', 'top += 1\n', 'top += 0\n'],
    ['centre cell skipped', 'while top <= bottom and left <= right:', 'while top < bottom and left < right:'],
  ],
  'row-with-maximum-number-of-ones': [
    ['never looks at column 0', 'while j >= 0 and', 'while j > 0 and'],
    ['j restarts in every row', '    for i in range(n):\n', '    for i in range(n):\n        j = m - 1\n'],
    ['no 1s gives -1', 'best, j = 0, m - 1', 'best, j = -1, m - 1'],
    ['counts zeros', 'M[i][j] == 1', 'M[i][j] == 0'],
    ['ties go to the later row', '    return best', '    counts = [sum(r) for r in M]\n    return max(range(n), key=lambda i: (counts[i], i))'],
  ],
  'rotate-matrix': [
    ['swaps every pair', 'for j in range(i + 1, n):', 'for j in range(n):'],
    ['skips the cells next to the diagonal', 'for j in range(i + 1, n):', 'for j in range(i + 2, n):'],
    ['no reversal', '        row.reverse()', '        pass'],
    ['anticlockwise', '    for row in M:                       # 2. reverse every row\n        row.reverse()', '    M.reverse()'],
    ['turns a copy', '    n = len(M)\n', '    M = [row[:] for row in M]\n    n = len(M)\n'],
  ],
  'pairs-within-budget': [
    ['counts j, not j + 1', 'count += j + 1', 'count += j'],
    ['equal to the budget does not fit', 'a + B[j] > budget', 'a + B[j] >= budget'],
    ['never drops the last bag', 'while j >= 0 and', 'while j > 0 and'],
    ['starts one bag short', 'count, j = 0, len(B) - 1', 'count, j = 0, len(B) - 2'],
  ],
};
