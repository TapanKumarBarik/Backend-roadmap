// Mutants for the SDE Program's track 04, lecture 36 problems (scripts/dev/problem-sources/sde-04-06-maths-prime-numbers.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly: a mutant that only a timeout would catch is not listed.
// Left out on purpose (equivalent, because the answer does not change): the primes written into the smallest-prime-factor table in the other order (any prime factor of a number gives the same factorization),
// the sieve starting its crossing at 2p, a prime's own counter not being counted in Lucky Numbers (it is only read before it is changed), 1 marked as a prime in Prime Sum (p = a - 1 is never reached) or in
// Prime Addition (a = 3 is a prime first), and dividing a prime out only once in Distinct Primes (a set counts it once anyway).
export default {
  'count-of-divisors': [
    ['the exponent is not increased', 'count *= e + 1', 'count *= e'],
    ['a sum instead of a product', 'count *= e + 1', 'count += e + 1'],
    ['the count starts at 0', 'count = 1', 'count = 0'],
    ['a prime is divided out only once', 'while x % p == 0:', 'if x % p == 0:'],
    ['the prime 2 is not in the table', 'for p in range(2, root + 1):', 'for p in range(3, root + 1):'],
    ['the biggest prime is left out of the table', 'for p in reversed(primes):', 'for p in reversed(primes[:-1]):'],
    ['the table is one cell short', 'spf = list(range(top + 1))', 'spf = list(range(top))'],
  ],
  'distinct-primes': [
    ['no prime is added', 'seen.add(p)', 'pass'],
    ['the items, not the primes', 'return len(seen)', 'return sum(1 for x in numbers if x > 1)'],
    ['1 counts as a prime', 'return len(seen)', 'return len(seen) + (1 in numbers)'],
    ['only the first item', 'for x in numbers:', 'for x in numbers[:1]:'],
    ['the table is one cell short', 'spf = list(range(top + 1))', 'spf = list(range(top))'],
    ['the prime 2 is not in the table', 'for p in range(2, root + 1):', 'for p in range(3, root + 1):'],
    ['the biggest prime is left out of the table', 'for p in reversed(primes):', 'for p in reversed(primes[:-1]):'],
  ],
  'lucky-numbers': [
    ['three primes instead of two', 'count[x] == 2', 'count[x] == 3'],
    ['two or more primes', 'count[x] == 2', 'count[x] >= 2'],
    ['every number adds, not only the primes', 'if count[p] == 0:', 'if True:'],
    ['the last multiple is missed', 'for m in range(p, a + 1, p):', 'for m in range(p, a, p):'],
    ['the last number is not counted', 'for x in range(1, a + 1) if count[x] == 2', 'for x in range(1, a) if count[x] == 2'],
    ['the counters start at 1', 'count = [0] * (a + 1)', 'count = [1] * (a + 1)'],
    ['primes above the square root do not add', 'for p in range(2, a + 1):', 'for p in range(2, int(a ** 0.5) + 1):'],
  ],
  'prime-sum': [
    ['only p is tested', 'is_prime[p] and is_prime[a - p]', 'is_prime[p] and a - p > 1'],
    ['the search starts at 3', 'answers = []\n    for a in questions:\n        p = 2', 'answers = []\n    for a in questions:\n        p = 3'],
    ['the pair is reversed', 'answers.append([p, a - p])', 'answers.append([a - p, p])'],
    ['nothing is crossed out', 'is_prime[p * p::p] = bytes(len(range(p * p, n + 1, p)))', 'is_prime[p * p::p] = bytes([1]) * len(range(p * p, n + 1, p))'],
    ['either number may be prime', 'is_prime[p] and is_prime[a - p]', 'is_prime[p] or is_prime[a - p]'],
  ],
  'prime-addition': [
    ['an odd number needs three', 'if a % 2 == 0 or is_prime(a - 2):', 'if a % 2 == 0:'],
    ['every composite number needs two', 'return 3', 'return 2'],
    ['a prime needs two', 'return 1', 'return 2'],
    ['the test stops before the square root', 'while d * d <= n:', 'while d * d < n:'],
    ['a + 2 instead of a - 2', 'is_prime(a - 2)', 'is_prime(a + 2)'],
  ],
  'prime-subsequences': [
    ['the empty subsequence counts', 'pow(2, k, 10**9 + 7) - 1', 'pow(2, k, 10**9 + 7)'],
    ['one choice too many', 'pow(2, k, 10**9 + 7) - 1', 'pow(2, k + 1, 10**9 + 7) - 1'],
    ['1 counts as a prime', 'is_prime[0] = is_prime[1] = 0', 'is_prime[0] = 0'],
    ['no modulus', 'return (pow(2, k, 10**9 + 7) - 1) % (10**9 + 7)', 'return 2 ** k - 1'],
    ['equal primes count once', 'k = sum(1 for x in numbers if is_prime[x])', 'k = len({x for x in numbers if is_prime[x]})'],
    ['nothing is crossed out', 'is_prime[p * p::p] = bytes(len(range(p * p, top + 1, p)))', 'is_prime[p * p::p] = bytes([1]) * len(range(p * p, top + 1, p))'],
    ['the wrong modulus', 'return (pow(2, k, 10**9 + 7) - 1) % (10**9 + 7)', 'return (pow(2, k, 10**9 + 9) - 1) % (10**9 + 9)'],
  ],
};
