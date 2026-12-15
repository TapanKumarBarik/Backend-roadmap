// Mutants for the SDE Program's track 04, lecture 33 problems (scripts/dev/problem-sources/sde-04-03-arrays-3.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly: a mutant that only a timeout would catch is not listed.
// Left out on purpose: dropping `seen[j] = True` in the cycle walk (it loops for ever), and `if k == 0: return 0` in Minimum Swaps (a window of 0 places gives 0 anyway), and `lo[i] = a[i]` in Max Distance (the answer is still right with `hi` alone: `j` never has to go back, because a smaller start later could only have been
// reached by a pair that an earlier start did better).
export default {
  'sub-matrix-sum-queries': [
    ['the corner is not put back', '- s[r2 + 1][c1] + s[r1][c1]', '- s[r2 + 1][c1]'],
    ['the corner is taken away again', '- s[r2 + 1][c1] + s[r1][c1]', '- s[r2 + 1][c1] - s[r1][c1]'],
    ['the strip above is not taken away', 's[r2 + 1][c2 + 1] - s[r1][c2 + 1] - s[r2 + 1][c1]', 's[r2 + 1][c2 + 1] - s[r2 + 1][c1]'],
    ['the strip to the left is one column too wide', '- s[r2 + 1][c1] +', '- s[r2 + 1][c1 + 1] +'],
    ['the rectangle stops one row early', 's[r2 + 1][c2 + 1] - s[r1][c2 + 1]', 's[r2][c2 + 1] - s[r1][c2 + 1]'],
    ['the shared corner is not taken away when building', '+ s[i + 1][j] - s[i][j]', '+ s[i + 1][j]'],
    ['the shared corner is added when building', '+ s[i + 1][j] - s[i][j]', '+ s[i + 1][j] + s[i][j]'],
    ['the cell is not added when building', 's[i + 1][j + 1] = matrix[i][j] + s[i][j + 1]', 's[i + 1][j + 1] = s[i][j + 1]'],
  ],
  'maximum-sum-square-submatrix': [
    ['the corner is not put back', '- s[i + b][j] + s[i][j]', '- s[i + b][j]'],
    ['the corner is taken away again', '- s[i + b][j] + s[i][j]', '- s[i + b][j] - s[i][j]'],
    ['the last row of positions is missed', 'for i in range(n - b + 1):', 'for i in range(n - b):'],
    ['the last column of positions is missed', 'for j in range(m - b + 1):', 'for j in range(m - b):'],
    ['the smallest is kept', 'if best is None or total > best:', 'if best is None or total < best:'],
    ['the best starts at 0', 'best = None', 'best = 0'],
    ['only the first position counts', 'if best is None or total > best:', 'if best is None:'],
    ['the square is one column too narrow', 's[i + b][j + b] - s[i][j + b]', 's[i + b][j + b - 1] - s[i][j + b]'],
    ['the shared corner is not taken away when building', '+ s[i + 1][j] - s[i][j]', '+ s[i + 1][j]'],
  ],
  'sum-of-all-submatrices': [
    ['the top-left choices are counted from 0', '(i + 1) * (j + 1)', 'i * (j + 1)'],
    ['the left choices are counted from 0', '(i + 1) * (j + 1)', '(i + 1) * j'],
    ['the bottom choices are one short', '(n - i) * (m - j)', '(n - i - 1) * (m - j)'],
    ['the right choices are one short', '(n - i) * (m - j)', '(n - i) * (m - j - 1)'],
    ['the value is not used', 'matrix[i][j] * (i + 1)', '(i + 1)'],
    ['only the last cell is added', 'total += matrix', 'total = matrix'],
  ],
  'max-distance': [
    ['no running maximum', 'hi[j] = max(hi[j + 1], a[j])', 'hi[j] = a[j]'],
    ['equal items cannot be a pair', 'if lo[i] <= hi[j]:', 'if lo[i] < hi[j]:'],
    ['both pointers move on a match', 'best = max(best, j - i)\n            j += 1', 'best = max(best, j - i)\n            j += 1\n            i += 1'],
    ['the wrong pointer moves on a miss', 'else:\n            i += 1', 'else:\n            j += 1'],
    ['the last pair is taken, not the best', 'best = max(best, j - i)', 'best = j - i'],
    ['the first minimum is 0', 'lo[0] = a[0]', 'lo[0] = 0'],
    ['the last maximum is 0', 'hi[n - 1] = a[n - 1]', 'hi[n - 1] = 0'],
  ],
  'minimum-swaps': [
    ['the good items are those below b', 'if x <= b)', 'if x < b)'],
    ['the window never drops an item', 'bad += (a[i] > b) - (a[i - k] > b)', 'bad += (a[i] > b)'],
    ['the window has the wrong sign', 'bad += (a[i] > b) - (a[i - k] > b)', 'bad += (a[i - k] > b) - (a[i] > b)'],
    ['the most bad items is kept', 'if bad < best:', 'if bad > best:'],
    ['the first window is not counted', 'best = bad\n    for', 'best = len(a)\n    for'],
    ['the window never takes an item', 'bad += (a[i] > b) - (a[i - k] > b)', 'bad -= (a[i - k] > b)'],
    ['the first window is counted one item short', 'bad = sum(1 for x in a[:k] if x > b)', 'bad = sum(1 for x in a[:k - 1] if x > b)'],
  ],
  'minimum-swaps-2': [
    ['the cycles are the answer', 'return len(a) - cycles', 'return cycles'],
    ['one swap too many', 'return len(a) - cycles', 'return len(a) - cycles + 1'],
    ['no cycle is counted', 'cycles += 1', 'pass'],
    ['every index is a cycle', 'if not seen[i]:', 'if True:'],
    ['cycles of one are not counted', 'cycles += 1', 'cycles += 1 if a[i] != i else 0'],
    ['the arrows go the wrong way', 'j = a[j]', 'j = (j + 1) % len(a)'],
  ],
};
