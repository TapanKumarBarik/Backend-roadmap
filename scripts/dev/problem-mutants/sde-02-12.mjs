// Mutants for the SDE Program's track 02, lecture 12 problems (scripts/dev/problem-sources/sde-02-12-arrays-and-maths.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test. None of them is a slow but
// correct version: those fail only by running out of time, which says nothing about the tests.
export default {
  'excel-column-number': [
    ['A counts as 0', '(ord(ch) - ord("A") + 1)', '(ord(ch) - ord("A"))'],
    ['base 25', 'n = n * 26 +', 'n = n * 25 +'],
    ['base 27', 'n = n * 26 +', 'n = n * 27 +'],
    ['read right to left', 'for ch in title:', 'for ch in reversed(title):'],
  ],
  'repeat-and-missing-number-array': [
    ['answers swapped', 'return [(d1 + s) // 2, (s - d1) // 2]', 'return [(s - d1) // 2, (d1 + s) // 2]'],
    ['wrong sum of 1..n', 'd1 = sum(A) - n * (n + 1) // 2', 'd1 = sum(A) - n * (n - 1) // 2'],
    ['wrong sum of squares', '(2 * n + 1) // 6', '(2 * n - 1) // 6'],
    ['sums, not squares', 'sum(v * v for v in A)', 'sum(v + v for v in A)'],
    ['sorts A in place', '    n = len(A)\n', '    A.sort()\n    n = len(A)\n'],
  ],
  'a-b-and-modulo': [
    ['no abs', 'return abs(A - B)', 'return A - B'],
    ['the larger number', 'return abs(A - B)', 'return max(A, B)'],
    ['one less', 'return abs(A - B)', 'return abs(A - B) - 1'],
  ],
  'divisibility-by-8': [
    ['last two digits', 'int(s[-3:]) % 8 == 0', 'int(s[-2:]) % 8 == 0'],
    ['first three digits', 'int(s[-3:]) % 8 == 0', 'int(s[:3]) % 8 == 0'],
    ['divisible by 4', 'int(s[-3:]) % 8 == 0', 'int(s[-3:]) % 4 == 0'],
    ['returns the remainder', 'return int(s[-3:]) % 8 == 0', 'return int(s[-3:]) % 8'],
  ],
  'concatenate-three-numbers': [
    ['largest first', 'sorted([A, B, C])', 'sorted([A, B, C], reverse=True)'],
    ['shift by one digit', 'a * 10000 + b * 100 + c', 'a * 100 + b * 10 + c'],
    ['returns a string', 'return a * 10000 + b * 100 + c', 'return f"{a}{b}{c}"'],
    ['input order', 'a, b, c = sorted([A, B, C])', 'a, b, c = A, B, C'],
  ],
  'find-if-two-rectangles-overlap': [
    ['shared x edge counts', 'max(x1, a1) < min(x2, a2)', 'max(x1, a1) <= min(x2, a2)'],
    ['shared y edge counts', 'max(y1, b1) < min(y2, b2)', 'max(y1, b1) <= min(y2, b2)'],
    ['either axis', ') and max(y1', ') or max(y1'],
    ['x only', ' and max(y1, b1) < min(y2, b2)', ''],
    ['wrong end', 'min(x2, a2)', 'max(x2, a2)'],
  ],
  'leap-year-iii': [
    ['no 400 exception', ' or year % 400 == 0', ''],
    ['no century rule', 'year % 4 == 0 and (year % 100 != 0 or year % 400 == 0)', 'year % 4 == 0'],
    ['every second year', 'year % 4 == 0 and', 'year % 2 == 0 and'],
    ['century test inverted', 'year % 100 != 0', 'year % 100 == 0'],
  ],
  'least-common-multiple': [
    ['the product', 'return a // x * b', 'return a * b'],
    ['the gcd', 'return a // x * b', 'return x'],
    ['the larger number', 'return a // x * b', 'return max(a, b)'],
    ['gcd squared', 'return a // x * b', 'return a // (x * x) * b'],
  ],
  'mod-string': [
    ['base 2', 'r = (r * 10 + int(ch)) % b', 'r = (r * 2 + int(ch)) % b'],
    ['digit codes', 'r = (r * 10 + int(ch)) % b', 'r = (r * 10 + ord(ch)) % b'],
    ['starts at 1', '    r = 0\n', '    r = 1\n'],
    ['digits added, not shifted', 'r = (r * 10 + int(ch)) % b', 'r = (r + int(ch)) % b'],
  ],
  'substring-remainder-queries': [
    ['no shift', 'P[l] * pw[r - l + 1]', 'P[l]'],
    ['shift one short', 'pw[r - l + 1]', 'pw[r - l]'],
    ['digit codes off by one', 'ord(s[i]) - 48', 'ord(s[i]) - 49'],
    ['powers all zero', 'pw = [1] * (n + 1)', 'pw = [0] * (n + 1)'],
    ['prefix one short', '(P[r + 1] - P[l]', '(P[r] - P[l]'],
  ],
};
