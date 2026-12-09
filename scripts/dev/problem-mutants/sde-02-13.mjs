// Mutants for the SDE Program's track 02, lecture 13 problems (scripts/dev/problem-sources/sde-02-13-basics-of-maths-2.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test. None of them is a slow but
// correct version: those fail only by running out of time, which says nothing about the tests.
export default {
  'n-3-repeat-number': [
    ['no second pass', 'if c is not None and 3 * A.count(c) > len(A)]', 'if c is not None]'],
    ['at least n/3', '3 * A.count(c) > len(A)', '3 * A.count(c) >= len(A)'],
    ['more than half', '3 * A.count(c) > len(A)', '2 * A.count(c) > len(A)'],
    ['the larger of two', 'return min(found) if found else -1', 'return max(found) if found else -1'],
    ['returns 0 for none', 'return min(found) if found else -1', 'return min(found) if found else 0'],
    ['only one candidate', '        elif n2 == 0:\n            c2, n2 = v, 1\n', ''],
    ['cancels only the first', 'n1, n2 = n1 - 1, n2 - 1', 'n1 = n1 - 1'],
    ['empty slot checked first', '        if v == c1:\n            n1 += 1\n        elif v == c2:\n            n2 += 1\n        elif n1 == 0:\n            c1, n1 = v, 1\n        elif n2 == 0:\n            c2, n2 = v, 1\n', '        if n1 == 0:\n            c1, n1 = v, 1\n        elif n2 == 0:\n            c2, n2 = v, 1\n        elif v == c1:\n            n1 += 1\n        elif v == c2:\n            n2 += 1\n'],
  ],
  'find-nth-magic-number': [
    ['starts at 5^0', 'total, weight = 0, 5', 'total, weight = 0, 1'],
    ['powers of 4', 'weight *= 5', 'weight *= 4'],
    ['powers of 2 times 5', 'weight *= 5', 'weight *= 2'],
    ['adds on a 0 bit', 'if n & 1:', 'if not n & 1:'],
    ['one bit too few', 'while n > 0:', 'while n > 1:'],
  ],
  'count-the-open-doors': [
    ['float square root', 'return math.isqrt(n)', 'return int(n ** 0.5)'],
    ['half the doors', 'return math.isqrt(n)', 'return n // 2'],
    ['one too many', 'return math.isqrt(n)', 'return math.isqrt(n) + 1'],
    ['squares below n only', 'return math.isqrt(n)', 'return math.isqrt(n - 1)'],
  ],
  'last-digit-of-a-power': [
    ['no + 4', 'pow(d, k + 4, 10)', 'pow(d, k, 10)'],
    ['mod 2 instead of 4', 'int(b[-2:]) % 4', 'int(b[-2:]) % 2'],
    ['last digit of b only', 'int(b[-2:]) % 4', 'int(b[-1:]) % 4'],
    ['first digit of a', 'd = int(a[-1])', 'd = int(a[0])'],
    ['last digit of b as the exponent', 'pow(d, k + 4, 10)', 'pow(d, int(b[-1]), 10)'],
  ],
  'last-one-standing': [
    ['1-based answer missing', 'return pos + 1', 'return pos'],
    ['shift by k - 1', 'pos = (pos + k) % size', 'pos = (pos + k - 1) % size'],
    ['mod n every step', 'pos = (pos + k) % size', 'pos = (pos + k) % n'],
    ['starts from seat 1', 'pos = 0 ', 'pos = 1 '],
    ['loop one short', 'for size in range(2, n + 1):', 'for size in range(2, n):'],
    ['k = 2 formula for every k', '    pos = 0', '    return 2 * (n - (1 << (n.bit_length() - 1))) + 1\n    pos = 0'],
  ],
};
