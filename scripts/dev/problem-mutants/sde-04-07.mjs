// Mutants for the SDE Program's track 04, lecture 37 problems (scripts/dev/problem-sources/sde-04-07-maths-combinatorics.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly: a mutant that only a timeout would catch is not listed.
// Left out on purpose (equivalent, because the answer does not change): `r = min(r, n - r)` removed (only slower), `min(i, r)` replaced by `r` (the extra cells add zeros), `row[r]` read as `row[-1]`,
// `later < word[i]` as `<=` (the letters are different), the last position skipped in Sorted Permutation Rank (it has no letter after it), and the factorial table not reduced in Sorted Permutation Rank (the rank is reduced anyway).
// The module-level `MOD = 1000003` cannot be mutated: the tests define it too, in the same namespace, and it overrides the solution's.
export default {
  'compute-ncr-m': [
    ['the row is updated from the left', 'for j in range(min(i, r), 0, -1):', 'for j in range(1, min(i, r) + 1):'],
    ['no remainder is taken', 'row[j] = (row[j] + row[j - 1]) % m', 'row[j] = row[j] + row[j - 1]'],
    ['the row starts with 1, not 1 % m', 'row = [1 % m] + [0] * r', 'row = [1] + [0] * r'],
    ['r above n is not handled', 'if r < 0 or r > n:', 'if r < 0:'],
    ['one item too few', 'for i in range(1, n + 1):', 'for i in range(1, n):'],
    ['the last cell is not the answer', 'return row[r]', 'return row[r - 1]'],
    ['an addition becomes a copy', 'row[j] = (row[j] + row[j - 1]) % m', 'row[j] = row[j - 1] % m'],
  ],
  'compute-ncr-p': [
    ['the exponent is p - 1', 'inv_r = pow(fact[r], p - 2, p)', 'inv_r = pow(fact[r], p - 1, p)'],
    ['the second inverse is missing', 'inv_nr = pow(fact[n - r], p - 2, p)', 'inv_nr = 1'],
    ['the first inverse is missing', 'inv_r = pow(fact[r], p - 2, p)', 'inv_r = 1'],
    ['the product is not reduced at the end', 'return fact[n] * inv_r % p * inv_nr % p', 'return fact[n] * inv_r % p * inv_nr'],
    ['the factorials stop one early', 'for k in range(1, n + 1):', 'for k in range(1, n):'],
    ['r above n is not handled', 'if r < 0 or r > n:', 'if r < 0:'],
    ['the wrong factorial is inverted', 'inv_nr = pow(fact[n - r], p - 2, p)', 'inv_nr = pow(fact[n - r + 1], p - 2, p)'],
  ],
  'sorted-permutation-rank': [
    ['the letters before the position are counted', 'for later in word[i + 1:] if later < word[i])', 'for later in word[:i] if later < word[i])'],
    ['the larger letters are counted', 'for later in word[i + 1:] if later < word[i])', 'for later in word[i + 1:] if later > word[i])'],
    ['the rank starts at 0', 'rank = 1\n', 'rank = 0\n'],
    ['one factorial too many', 'smaller * fact[n - 1 - i]', 'smaller * fact[n - i]'],
    ['no remainder is taken', 'rank = (rank + smaller * fact[n - 1 - i]) % MOD', 'rank = rank + smaller * fact[n - 1 - i]'],
    ['the factorials are reduced with another modulus', 'fact[k] = fact[k - 1] * k % MOD', 'fact[k] = fact[k - 1] * k % 1000033'],
  ],
  'sorted-permutation-rank-with-repeats': [
    ['T is not updated', 'total = total * counts[code] % MOD * inverse % MOD', 'pass'],
    ['the used letter stays in the counts', 'counts[code] -= 1', 'pass'],
    ['the letter itself is counted as smaller', 'sum(counts[:code])', 'sum(counts[:code + 1])'],
    ['the rank starts at 0', 'rank = 1\n', 'rank = 0\n'],
    ['the division by left is missing', 'rank = (rank + total * sum(counts[:code]) % MOD * inverse) % MOD', 'rank = (rank + total * sum(counts[:code]) % MOD) % MOD'],
    ['the counts are not divided out at the start', 'total = total * pow(fact[c], MOD - 2, MOD) % MOD', 'total = total'],
    ['T starts as 1', 'total = fact[n]\n', 'total = 1\n'],
    ['the wrong exponent for the inverse', 'inverse = pow(left, MOD - 2, MOD)', 'inverse = pow(left, MOD - 1, MOD)'],
    ['left is one too many', 'left = n - i\n', 'left = n - i + 1\n'],
  ],
};
