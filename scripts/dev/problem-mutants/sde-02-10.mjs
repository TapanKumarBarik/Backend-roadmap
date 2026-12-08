// Mutants for the SDE Program's track 02, lecture 10 problems (scripts/dev/problem-sources/sde-02-10-matrices.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test. None of them is a slow but
// correct version: those fail only by running out of time, which says nothing about the tests.
export default {
  'add-the-matrices': [
    ['shared rows', '    return [[A[i][j] + B[i][j] for j in range(m)] for i in range(n)]', '    C = [[0] * m] * n\n    for i in range(n):\n        for j in range(m):\n            C[i][j] = A[i][j] + B[i][j]\n    return C'],
    ['writes into A', '    return [[A[i][j] + B[i][j] for j in range(m)] for i in range(n)]', '    for i in range(n):\n        for j in range(m):\n            A[i][j] += B[i][j]\n    return A'],
    ['bounds swapped', 'for j in range(m)] for i in range(n)]', 'for j in range(n)] for i in range(m)]'],
    ['subtracts', 'A[i][j] + B[i][j]', 'A[i][j] - B[i][j]'],
  ],
  'matrix-subtraction': [
    ['B - A', 'A[i][j] - B[i][j]', 'B[i][j] - A[i][j]'],
    ['writes into A', '    return [[A[i][j] - B[i][j] for j in range(m)] for i in range(n)]', '    for i in range(n):\n        for j in range(m):\n            A[i][j] -= B[i][j]\n    return A'],
    ['bounds swapped', 'for j in range(m)] for i in range(n)]', 'for j in range(n)] for i in range(m)]'],
    ['absolute difference', 'A[i][j] - B[i][j]', 'abs(A[i][j] - B[i][j])'],
  ],
  'matrix-scalar-product': [
    ['scales M in place', '    return [[k * x for x in row] for row in M]   # new rows, M untouched', '    for row in M:\n        for j in range(len(row)):\n            row[j] *= k\n    return M'],
    ['new list, old rows', '    return [[k * x for x in row] for row in M]   # new rows, M untouched', '    C = [row for row in M]\n    for row in C:\n        for j in range(len(row)):\n            row[j] *= k\n    return C'],
    ['adds k', '[[k * x for x in row]', '[[k + x for x in row]'],
    ['first row everywhere', 'for x in row] for row in M]', 'for x in M[0]] for row in M]'],
  ],
  'are-matrices-same': [
    ['no row-count check', '    if len(A) != len(B):              # different number of rows\n        return False\n', ''],
    ['no row-length check', '        if len(row_a) != len(row_b):  # different row length\n            return False\n', ''],
    ['stops at the first equal cell', '            if x != y:\n                return False', '            if x == y:\n                return True'],
    ['first row only', '    for row_a, row_b in zip(A, B):', '    for row_a, row_b in zip(A[:1], B[:1]):'],
  ],
  'row-sum': [
    ['total never reset', '    out = []\n    for row in M:\n        total = 0', '    out = []\n    total = 0\n    for row in M:'],
    ['one grand total', '    return out', '    return [sum(out)]'],
    ['skips the first value', 'for x in row:', 'for x in row[1:]:'],
  ],
  'column-sum': [
    ['n totals', 'totals = [0] * m', 'totals = [0] * n'],
    ['j over the rows', '        for j in range(m):', '        for j in range(n):'],
    ['reads M[j][i]', 'totals[j] += M[i][j]', 'totals[j] += M[j][i]'],
    ['row totals', 'totals[j] += M[i][j]', 'totals[i % m] += M[i][j]'],
  ],
  'main-diagonal-sum': [
    ['the minor diagonal', 'total += M[i][i]', 'total += M[i][len(M) - 1 - i]'],
    ['misses the last cell', 'for i in range(len(M)):', 'for i in range(len(M) - 1):'],
    ['the first row', 'total += M[i][i]', 'total += M[0][i]'],
  ],
  'minor-diagonal-sum': [
    ['off by one', 'M[i][n - 1 - i]', 'M[i][n - i - 2]'],
    ['the main diagonal', 'M[i][n - 1 - i]', 'M[i][i]'],
    ['misses the last row', 'for i in range(n):', 'for i in range(n - 1):'],
  ],
  'matrix-transpose': [
    ['shape kept', '    return [[M[i][j] for i in range(n)] for j in range(m)]', '    return [[M[i][j] for j in range(m)] for i in range(n)]'],
    ['bounds swapped', 'for i in range(n)] for j in range(m)]', 'for i in range(m)] for j in range(n)]'],
    ['copies M', '    return [[M[i][j] for i in range(n)] for j in range(m)]', '    return [row[:] for row in M]'],
  ],
  'anti-diagonals': [
    ['2n - 1 lists', 'range(n + m - 1)', 'range(2 * n - 1)'],
    ['bottom to top', '    for i in range(n):                   # top to bottom', '    for i in range(n - 1, -1, -1):       # top to bottom'],
    ['groups by i - j', 'out[i + j].append(M[i][j])', 'out[i - j + m - 1].append(M[i][j])'],
    ['drops the last one', '    return out', '    return out[:-1]'],
  ],
  'matrix-multiplication': [
    ['B read across', 'C[i][j] += a * B[k][j]', 'C[i][j] += a * B[j][k]'],
    ['shared rows', 'C = [[0] * p for _ in range(n)]', 'C = [[0] * p] * n'],
    ['overwrites instead of adding', 'C[i][j] += a * B[k][j]', 'C[i][j] = a * B[k][j]'],
    ['misses the last k', 'for k in range(m):', 'for k in range(m - 1):'],
    ['n x m answer', 'C = [[0] * p for _ in range(n)]', 'C = [[0] * m for _ in range(n)]'],
  ],
  'sparse-matrix-product': [
    ['skips the nonzero values', 'if a == 0:', 'if a != 0:'],
    ['stops at the first zero', '                continue', '                break'],
    ['shared rows', 'C = [[0] * p for _ in range(n)]', 'C = [[0] * p] * n'],
    ['overwrites instead of adding', 'row_c[j] += a * row_b[j]', 'row_c[j] = a * row_b[j]'],
  ],
};
