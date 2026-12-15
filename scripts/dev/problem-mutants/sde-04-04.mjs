// Mutants for the SDE Program's track 04, lecture 34 problems (scripts/dev/problem-sources/sde-04-04-maths-modular-arithmetic.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly: a mutant that only a timeout would catch is not listed.
// Left out on purpose (equivalent, because Python integers do not overflow and the products are reduced anyway): `a` or the base not reduced before the loop.
export default {
  'prime-modulo-inverse': [
    ['the exponent is p - 1', 'result, base, e = 1, a % p, p - 2', 'result, base, e = 1, a % p, p - 1'],
    ['the exponent is p', 'result, base, e = 1, a % p, p - 2', 'result, base, e = 1, a % p, p'],
    ['the base is not squared', 'base = base * base % p', 'pass'],
    ['the result is never multiplied', 'result = result * base % p', 'pass'],
    ['the result is not reduced', 'result = result * base % p', 'result = result * base'],
    ['the exponent never halves', 'e >>= 1', 'e -= 1'],
    ['the inverse of p - 1 is wrong', 'result, base, e = 1, a % p, p - 2', 'result, base, e = 1, (a % p) % (p - 1), p - 2'],
  ],
  'very-large-power': [
    ['the exponent is reduced modulo p', 'e = e * k % (p - 1)', 'e = e * k % p'],
    ['the exponent is not reduced', 'e = e * k % (p - 1)', 'e = e * k'],
    ['the loop starts at 3', 'for k in range(2, b + 1):', 'for k in range(3, b + 1):'],
    ['the loop stops one early', 'for k in range(2, b + 1):', 'for k in range(2, b):'],
    ['the base is not squared', 'base = base * base % p', 'pass'],
    ['the result is not reduced', 'result = result * base % p', 'result = result * base'],
    ['a power of a instead of a factorial exponent', 'e = e * k % (p - 1)', 'e = (e + k) % (p - 1)'],
  ],
  'pair-sum-divisible-by-m': [
    ['the partner is m - r', 'seen[(m - r) % m]', 'seen[m - r]'],
    ['the item is counted before it looks', 'count += seen[(m - r) % m]\n        seen[r] += 1', 'seen[r] += 1\n        count += seen[(m - r) % m]'],
    ['the item is never counted', 'seen[r] += 1', 'pass'],
    ['no final reduction', 'return count % (10**9 + 7)', 'return count'],
    ['the wrong modulus', 'return count % (10**9 + 7)', 'return count % (10**9 + 9)'],
    ['the partner has the same remainder', 'seen[(m - r) % m]', 'seen[r]'],
    ['the remainder is not taken', 'r = x % m', 'r = x % (m + 1)'],
    ['the count is a set of items, not of remainders', 'seen[r] += 1', 'seen[r] = 1'],
  ],
  'rearrange-array': [
    ['the old value is not read back', 'a[i] += (a[a[i]] % n) * n', 'a[i] += a[a[i]] * n'],
    ['the new value is not multiplied', 'a[i] += (a[a[i]] % n) * n', 'a[i] += a[a[i]] % n'],
    ['the second pass is missing', 'for i in range(n):\n        a[i] //= n', 'pass'],
    ['the wrong base', 'a[i] //= n', 'a[i] //= (n - 1) or 1'],
    ['the new value is read from the cell itself', 'a[i] += (a[a[i]] % n) * n', 'a[i] += (a[i] % n) * n'],
    ['one cell is left out', 'for i in range(n):\n        a[i] += (a[a[i]] % n) * n', 'for i in range(n - 1):\n        a[i] += (a[a[i]] % n) * n'],
    ['a[a[i]] is replaced by a[i]', 'a[i] += (a[a[i]] % n) * n', 'a[i] += (a[n - 1 - i] % n) * n'],
  ],
};
