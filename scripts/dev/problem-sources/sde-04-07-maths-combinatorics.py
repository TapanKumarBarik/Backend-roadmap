# SDE Program, track 04, lecture 37 (Maths: Combinatorics). The problem map sets four coding problems for this lecture's day (Day 38), none on the site yet, all built here from the map's one-line
# descriptions: C(n, r) modulo any m (Pascal's rule, one row in place), C(n, r) modulo a prime above n (factorials and inverses), the rank of a word with different letters among its permutations
# (modulo 1000003), and the same with repeated letters (the arrangements of a multiset, kept as one number and updated with a modular division).
# Every answer is checked against an exact version (math.comb, listing the permutations, or exact big integers) on small inputs; the big inputs have answers that are worked out another way.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-04-07-maths-combinatorics.py
LECTURE = 'sde-program/04-advanced-dsa-1/07-maths-combinatorics/README.md'

PROBLEMS = [
P(
    slug='compute-ncr-m', title='Compute nCr % m', topic='math-and-bits', difficulty='intermediate', module=LECTURE,
    description='Compute C(n, r) modulo m, where m need not be prime, with Pascal\'s rule: C(n, r) = C(n - 1, r) + C(n - 1, r - 1) uses only additions, so the remainder is taken at every step.',
    related=[
        {'slug': 'pascals-triangle', 'why': 'The same triangle, written out in full.'},
        {'slug': 'unique-paths', 'why': 'The routes across a grid are a binomial coefficient.'},
        {'slug': 'subsets', 'why': 'C(n, r) counts the subsets of size r.'},
    ],
    statement=r'''Write `ncr_mod_m(n, r, m)`. Return `C(n, r)` modulo `m`: the number of ways to choose `r` items out of `n`, where the order does not matter, divided by `m` with the remainder kept.

- `0 <= n <= 1000`, `0 <= r`, and `1 <= m <= 10**9 + 7`. **`m` is not necessarily prime.** If `r > n`, the answer is `0`.
- `n! // (r! * (n - r)!)` is exact in Python but has up to 2,568 digits, and in most languages it cannot be computed at all. The remainders cannot be divided: `m` need not have inverses.
- Use Pascal's rule: choosing `r` of `n` items either leaves the last item out (`C(n - 1, r)`) or takes it (`C(n - 1, r - 1)`). It only adds.

**Examples**

```python
ncr_mod_m(5, 2, 7)           # 3      (C(5, 2) = 10)
ncr_mod_m(10, 3, 1000)       # 120
ncr_mod_m(52, 5, 10**9 + 7)  # 2598960
ncr_mod_m(6, 3, 1)           # 0      (everything is 0 mod 1)
```''',
    starter=r'''def ncr_mod_m(n, r, m):
    """C(n, r) modulo m, for any m from 1 up."""
    ...''',
    tests=r'''from math import comb
assert ncr_mod_m(5, 2, 7) == 3
assert ncr_mod_m(10, 3, 1000) == 120
assert ncr_mod_m(52, 5, 10**9 + 7) == 2598960
assert ncr_mod_m(6, 3, 1) == 0, "everything is 0 mod 1"
assert ncr_mod_m(0, 0, 5) == 1, "one way to choose nothing from nothing"
assert ncr_mod_m(7, 0, 5) == 1
assert ncr_mod_m(7, 7, 5) == 1
assert ncr_mod_m(7, 8, 5) == 0, "r above n"
assert ncr_mod_m(1000, 500, 10**9 + 7) == 159835829
assert ncr_mod_m(6, 3, 10**9) == 20
assert ncr_mod_m(5, 2, 4) == 2, "10 mod 4: a modulus that is not prime"
assert ncr_mod_m(10, 3, 6) == 0, "120 mod 6"
assert ncr_mod_m(1000, 1, 999) == 1, "1000 mod 999"
assert ncr_mod_m(1000, 999, 10**9) == 1000

for m in (1, 2, 3, 4, 6, 10, 12, 1000, 10**9 + 7):
    for n in range(0, 40):
        for r in range(n + 2):
            assert ncr_mod_m(n, r, m) == comb(n, r) % m, f"C({n}, {r}) mod {m}"

for n, r, m in [(1000, 500, 10**9), (1000, 250, 6), (999, 333, 360), (1000, 10, 10**9 + 7), (777, 700, 1024), (1000, 990, 97)]:
    assert ncr_mod_m(n, r, m) == comb(n, r) % m, f"C({n}, {r}) mod {m}"''',
    solution=r'''def ncr_mod_m(n, r, m):
    if r < 0 or r > n:
        return 0
    r = min(r, n - r)
    row = [1 % m] + [0] * r
    for i in range(1, n + 1):
        for j in range(min(i, r), 0, -1):
            row[j] = (row[j] + row[j - 1]) % m
    return row[r]''',
    explanation=r'''**The idea.** `C(n, r)` is the number of ways to choose `r` of `n` items. Look at the last item: a choice either **leaves it out** (the `r` items come from the other `n - 1`: `C(n - 1, r)` ways) or **takes it** (the other `r - 1` come from the `n - 1`: `C(n - 1, r - 1)` ways). So `C(n, r) = C(n - 1, r) + C(n - 1, r - 1)`, with `C(n, 0) = 1`: **Pascal's rule**, each number of Pascal's triangle being the sum of the two above it.

**Why not the factorial formula.** `n! / (r! (n - r)!)` needs division, and a **remainder cannot be divided**: `10! % 1000` divided by `(3! % 1000) * (7! % 1000) % 1000` is 3, while `C(10, 3) % 1000` is 120. For a modulus that is not prime there is no inverse to multiply by. Pascal's rule only adds, so the remainder can be taken at every step.

**One row.** Row `i` only needs row `i - 1`, so keep a single row of `r + 1` cells and add item `i` by `row[j] += row[j - 1]` **from the right to the left**: the cell on the left has not been changed yet when it is read. Going left to right would read a cell that is already new.

**A saving.** `C(n, r) = C(n, n - r)`, so use the smaller of `r` and `n - r`. For `r > n` the answer is 0, and `1 % m` makes the start right for `m = 1`.

**Checking it.** The tests compare with `math.comb(n, r) % m` for every `n` below 40 and every `r` up to `n + 1`, for nine moduli (prime and not), and for six large cases with `n` near 1,000.

**Complexity.** O(n * min(r, n - r)) time, O(r) memory. Mistakes to avoid: updating the row from the left, dividing remainders, and starting the row with 1 instead of `1 % m`.''',
    hints=[
        r'''Find `C(5, 2)` by hand: list the choices of 2 out of 5 items, or write rows 0 to 5 of Pascal's triangle. Why can you not compute `n!` and divide when `n` is 1,000?''',
        r'''Look at the last item: a choice either leaves it out or takes it. How many choices are there of each kind? That gives `C(n, r)` as a sum of two smaller values, which needs no division.''',
        r'''`C(n, r) = C(n - 1, r) + C(n - 1, r - 1)`. Keep one row `row[0..r]` with `row[0] = 1`, and for each item `i` from 1 to `n` update `row[j] += row[j - 1]` for `j` from `min(i, r)` down to 1, with `% m` each time. Update from the right.''',
    ],
),
P(
    slug='compute-ncr-p', title='Compute nCr % p', topic='math-and-bits', difficulty='intermediate', module=LECTURE,
    description='Compute C(n, r) modulo a prime p above n with factorials and modular inverses: n! * inv(r!) * inv((n - r)!), where the inverse of x is x^(p - 2).',
    related=[
        {'slug': 'prime-modulo-inverse', 'why': 'The inverse that the formula multiplies by.'},
        {'slug': 'compute-ncr-m', 'why': 'The same number for any modulus, with additions only.'},
        {'slug': 'implement-power-function', 'why': 'The fast power that computes the inverse.'},
    ],
    statement=r'''Write `ncr_mod_prime(n, r, p)`. Return `C(n, r)` modulo `p`, where `p` is a **prime larger than `n`**.

- `0 <= n <= 10**6`, `0 <= r`, and `p` is a prime with `n < p <= 2 * 10**9`. If `r > n`, the answer is `0`.
- Pascal's rule would cost `n * r`, up to 2.5 × 10¹¹ additions. Because `p` is a prime, division is possible: the inverse of `x` modulo `p` is `x ** (p - 2) % p` (Fermat's little theorem).
- The formula is `n! * inverse(r!) * inverse((n - r)!)`, every factor taken modulo `p`. It needs `n < p`: otherwise `n!` is a multiple of `p`.

**Examples**

```python
ncr_mod_prime(10, 3, 101)             # 19    (120 mod 101)
ncr_mod_prime(52, 5, 10**9 + 7)       # 2598960
ncr_mod_prime(1000, 500, 10**9 + 7)   # 159835829
ncr_mod_prime(6, 7, 11)               # 0
```''',
    starter=r'''def ncr_mod_prime(n, r, p):
    """C(n, r) modulo a prime p that is larger than n."""
    ...''',
    tests=r'''from math import comb
P = 10**9 + 7
assert ncr_mod_prime(10, 3, 101) == 19
assert ncr_mod_prime(52, 5, P) == 2598960
assert ncr_mod_prime(1000, 500, P) == 159835829
assert ncr_mod_prime(6, 7, 11) == 0, "r above n"
assert ncr_mod_prime(0, 0, 2) == 1
assert ncr_mod_prime(8, 3, 11) == 1, "56 = 55 + 1"
assert ncr_mod_prime(10, 0, 11) == 1
assert ncr_mod_prime(10, 10, 11) == 1
assert ncr_mod_prime(10**6, 1, P) == 10**6
assert ncr_mod_prime(10**6, 10**6 - 1, P) == 10**6
assert ncr_mod_prime(10**6, 500000, P) == 996692777

for p in (101, 1009, P):
    for n in range(0, 100, 3):
        if n < p:
            for r in range(n + 2):
                assert ncr_mod_prime(n, r, p) == comb(n, r) % p, f"C({n}, {r}) mod {p}"
assert ncr_mod_prime(2000, 777, 2003) == comb(2000, 777) % 2003
assert ncr_mod_prime(5000, 2500, 998244353) == comb(5000, 2500) % 998244353
assert ncr_mod_prime(100, 50, 1999999973) == comb(100, 50) % 1999999973, "a prime near 2 * 10**9"

# Pascal's rule at the largest size: C(n, r) = C(n - 1, r) + C(n - 1, r - 1)
n = 10**6
for r in (3, 250000, 777777):
    assert ncr_mod_prime(n, r, P) == (ncr_mod_prime(n - 1, r, P) + ncr_mod_prime(n - 1, r - 1, P)) % P, f"r = {r}"
assert ncr_mod_prime(n, r, 1000003) == (ncr_mod_prime(n - 1, r, 1000003) + ncr_mod_prime(n - 1, r - 1, 1000003)) % 1000003, "n is just below the prime 1000003"''',
    solution=r'''def ncr_mod_prime(n, r, p):
    if r < 0 or r > n:
        return 0
    fact = [1] * (n + 1)
    for k in range(1, n + 1):
        fact[k] = fact[k - 1] * k % p
    inv_r = pow(fact[r], p - 2, p)
    inv_nr = pow(fact[n - r], p - 2, p)
    return fact[n] * inv_r % p * inv_nr % p''',
    explanation=r'''**The idea.** `C(n, r) = n! / (r! (n - r)!)`. The row method of the last problem costs `n * r` additions, which is 2.5 × 10¹¹ for `n = 10**6`. But the modulus here is a **prime** larger than `n`, so division is possible: the inverse of `x` is `x ** (p - 2) % p`, because Fermat's little theorem says `x ** (p - 1) % p == 1` for `x` not divisible by `p`. So `C(n, r) = n! * inv(r!) * inv((n - r)!)` with every factor taken modulo `p`.

**The program.** Build `fact[k] = k! % p` in `n` multiplications, taking the remainder at each. Each inverse is one fast power (Python's three-argument `pow`), about 30 squarings for `p` near 10⁹.

**The limit.** The factorials `r!` and `(n - r)!` must not be multiples of `p`, which holds when `n < p`. For `n >= p`, `n!` is a multiple of `p`, and the formula gives 0 where the true remainder can be anything (Lucas's theorem handles that case).

**Many questions.** For a single question this is the program to write. When there are many questions, build `fact` and the table `inv_fact` once, with one fast power and `inv_fact[k - 1] = inv_fact[k] * k`, and each question takes two multiplications.

**Checking it.** The tests compare with `math.comb(n, r) % p` for three primes and every `r` for many `n` below 100, for four larger cases, and at the largest size they check Pascal's rule, `C(n, r) = C(n - 1, r) + C(n - 1, r - 1)`, which does not use the formula under test, for three values of `r`, and for the prime 1000003 with `n = 10**6` (just below it).

**Complexity.** O(n + log p) time, O(n) memory. Mistakes to avoid: the exponent `p - 1` (it gives 1), forgetting one of the two inverses, using the formula when `n >= p`, and not reducing the product at each step.''',
    hints=[
        r'''Compute `C(8, 3)` by hand, and then modulo 11. What would the row method of Pascal's triangle cost for `n = 10**6` and `r = 500000`?''',
        r'''`C(n, r) = n! / (r! * (n - r)!)`. The modulus is a prime, so you can divide by multiplying by an inverse. What is the inverse of `x` modulo a prime `p`? (Lecture 34: Fermat's little theorem.)''',
        r'''Build `fact[k] = k! % p` up to `n`. The answer is `fact[n] * pow(fact[r], p - 2, p) * pow(fact[n - r], p - 2, p) % p`, taking the remainder after each multiplication.''',
    ],
),
P(
    slug='sorted-permutation-rank', title='Sorted Permutation Rank', topic='math-and-bits', difficulty='intermediate', module=LECTURE,
    description='Find the rank of a word whose letters are all different among its permutations in dictionary order: the sum over positions of the smaller letters after it times the factorial of the letters left, plus 1.',
    related=[
        {'slug': 'permutations', 'why': 'Listing the permutations, which this problem counts instead.'},
        {'slug': 'unique-permutations', 'why': 'The permutations of a word with repeated letters.'},
        {'slug': 'compute-ncr-p', 'why': 'Another count that uses factorials modulo a prime.'},
    ],
    statement=r'''Write `permutation_rank(word)`. The letters of `word` are all **different**. List all the permutations of its letters in **dictionary order** (the order of a dictionary, comparing letter codes), and return the place of `word` in that list, counting from **1**, **modulo 1000003** (a prime).

- `1 <= len(word) <= 95`, and the letters are printable ASCII characters, all different.
- 95 letters have 95! permutations, so they cannot be listed. A permutation comes before `word` if it agrees with `word` up to some position and then has a smaller letter there.

**Examples**

```python
permutation_rank("acb")        # 2     (abc, acb, ...)
permutation_rank("view")       # 15
permutation_rank("a")          # 1
permutation_rank("dcba")       # 24
```''',
    starter=r'''def permutation_rank(word):
    """The place of word among its permutations in dictionary order, from 1, modulo 1000003."""
    ...''',
    tests=r'''from itertools import permutations
from math import factorial
MOD = 1000003
assert permutation_rank("acb") == 2
assert permutation_rank("view") == 15
assert permutation_rank("a") == 1
assert permutation_rank("dcba") == 24
assert permutation_rank("abc") == 1, "the first"
assert permutation_rank("cab") == 5
assert permutation_rank("bca") == 4
assert permutation_rank("dcab") == 23
assert permutation_rank("jihgfedcba") == 3628800 % MOD
assert permutation_rank("ba") == 2

listed = ["".join(p) for p in permutations("abcdef")]
for place, word in enumerate(listed, 1):
    assert permutation_rank(word) == place, f"{word}"

def rank_exact(word):
    left = sorted(word)
    rank = 1
    for i, ch in enumerate(word):
        rank += left.index(ch) * factorial(len(word) - 1 - i)
        left.remove(ch)
    return rank

every = "".join(chr(c) for c in range(126, 31, -1))
assert permutation_rank(every) == factorial(95) % MOD, "the last permutation of 95 letters is number 95!"
assert permutation_rank(every[::-1]) == 1, "the first"
seed = 5
for _ in range(300):
    chars = [chr(c) for c in range(32, 127)]
    size = 1 + seed % 95
    word = []
    for _ in range(size):
        seed = (seed * 75 + 74) % 65537
        word.append(chars.pop(seed % len(chars)))
    assert permutation_rank("".join(word)) == rank_exact("".join(word)) % MOD, f"{''.join(word)}"''',
    solution=r'''MOD = 1000003

def permutation_rank(word):
    n = len(word)
    fact = [1] * (n + 1)
    for k in range(1, n + 1):
        fact[k] = fact[k - 1] * k % MOD
    rank = 1
    for i in range(n):
        smaller = sum(1 for later in word[i + 1:] if later < word[i])
        rank = (rank + smaller * fact[n - 1 - i]) % MOD
    return rank''',
    explanation=r'''**The idea.** A permutation comes before `word` if it agrees with `word` up to some position `i` and then has a **smaller letter** there. Count those by the position `i` where it first differs. Each letter **after** `i` that is smaller than `word[i]` could stand at `i` instead, and then the other `n - 1 - i` letters can follow in **any** order: `(n - 1 - i)!` permutations for each such letter. So

`rank = 1 + sum over i of (the letters after i that are smaller than word[i]) * (n - 1 - i)!`.

**Example.** For `view`: `v` has 2 smaller letters after it (`e`, `i`), `2 * 3! = 12`; `i` has 1 (`e`), `1 * 2! = 2`; `e` and `w` have none. The rank is `1 + 12 + 2 = 15`. (Wikipedia describes the factorial number system, whose digits are exactly these counts, as numbering the permutations in dictionary order.)

**The numbers.** 95! has 149 digits, so everything is kept modulo 1000003, a prime. Counting the smaller letters by scanning costs `n * n`, nothing for `n <= 95`.

**Checking it.** The tests compare with the true place for all 720 permutations of `abcdef` (listed in dictionary order), with a different exact method (`left.index(ch)` in the list of unused letters, with exact integers) for 300 random words of up to 95 different characters, and with the known last permutation (rank 95!) and first (rank 1) of all 95 printable characters.

**Complexity.** O(n²) time, O(n) memory. Mistakes to avoid: counting the smaller letters **before** the position (they are already used), starting at 0 (the first permutation has rank 1), and using `(n - i)!`.''',
    hints=[
        r'''List the 6 permutations of "abc" in order and find the place of "cab". How many of them start with a smaller letter than c?''',
        r'''A permutation comes before the word if it agrees up to some position and then has a smaller letter. For one position, how many smaller letters can stand there, and how many ways can the rest be arranged?''',
        r'''At position `i` add `(number of letters after i that are smaller than word[i]) * (n - 1 - i)!`. Start the rank at 1 and take everything modulo 1000003.''',
    ],
),
P(
    slug='sorted-permutation-rank-with-repeats', title='Sorted Permutation Rank with Repeats', topic='math-and-bits', difficulty='advanced', module=LECTURE,
    description='Find the rank of a word among its different permutations in dictionary order when letters can repeat: the arrangements of the letters left are left! over the product of the count factorials, kept as one number and updated with a modular division.',
    related=[
        {'slug': 'sorted-permutation-rank', 'why': 'The same question when all the letters are different.'},
        {'slug': 'unique-permutations', 'why': 'Listing the different permutations of a word with repeats.'},
        {'slug': 'prime-modulo-inverse', 'why': 'The inverse that the division by the letters left uses.'},
    ],
    statement=r'''Write `permutation_rank_repeats(word)`. The letters of `word` **may repeat**, and equal permutations count **once**: `aab` has 3 different permutations (`aab`, `aba`, `baa`). List the different permutations in dictionary order and return the place of `word`, counting from **1**, **modulo 1000003** (a prime).

- `1 <= len(word) <= 1000`, and every letter is an ASCII character (code below 128).
- A word of 1,000 letters has far more permutations than anything can list, and their count `n! / (count1! * count2! * ...)` is huge, so the answer is taken modulo 1000003.
- A permutation comes before `word` if it agrees up to some position and then has a smaller letter. The permutations that start with a given letter `c` are the arrangements of the rest, `left! / (the product of the factorials of the counts)`.

**Examples**

```python
permutation_rank_repeats("aab")        # 1
permutation_rank_repeats("baab")       # 4     (aabb, abab, abba, baab, ...)
permutation_rank_repeats("abab")       # 2
permutation_rank_repeats("bbaa")       # 6
```''',
    starter=r'''def permutation_rank_repeats(word):
    """The place of word among its different permutations in dictionary order, from 1, modulo 1000003."""
    ...''',
    tests=r'''from collections import Counter
from math import factorial
MOD = 1000003
assert permutation_rank_repeats("aab") == 1
assert permutation_rank_repeats("baab") == 4
assert permutation_rank_repeats("abab") == 2
assert permutation_rank_repeats("bbaa") == 6
assert permutation_rank_repeats("a") == 1
assert permutation_rank_repeats("aaaa") == 1, "one permutation"
assert permutation_rank_repeats("ba") == 2
assert permutation_rank_repeats("ddccbbaa") == 2520
assert permutation_rank_repeats("view") == 15, "all different: the same as the problem without repeats"
assert permutation_rank_repeats("aba") == 2
assert permutation_rank_repeats("baa") == 3

def arrangements(counts):
    total = factorial(sum(counts.values()))
    for c in counts.values():
        total //= factorial(c)
    return total

def rank_exact(word):
    counts = Counter(word)
    rank = 1
    for ch in word:
        for c in sorted(counts):
            if c >= ch:
                break
            if counts[c]:
                counts[c] -= 1
                rank += arrangements(counts)
                counts[c] += 1
        counts[ch] -= 1
    return rank

def listing(word):
    counts = Counter(word)
    letters = sorted(counts)
    seen = []
    def visit(prefix):
        if len(prefix) == len(word):
            seen.append(prefix)
            return
        for ch in letters:
            if counts[ch]:
                counts[ch] -= 1
                visit(prefix + ch)
                counts[ch] += 1
    visit("")
    return seen

for word in ("aabbc", "mississippi"[:8], "abcabc", "zzyyxx", "aabbccd"):
    for place, perm in enumerate(listing(word), 1):
        assert permutation_rank_repeats(perm) == place % MOD, f"{perm}"

seed = 4
for _ in range(400):
    seed = (seed * 75 + 74) % 65537
    size = 1 + seed % 12
    letters = []
    for _ in range(size):
        seed = (seed * 75 + 74) % 65537
        letters.append("abcd"[seed % 4])
    word = "".join(letters)
    assert permutation_rank_repeats(word) == rank_exact(word) % MOD, f"{word}"

seed = 9
big = "".join(chr(97 + seed * (i + 1) * 31 % 26) for i in range(200))
assert permutation_rank_repeats(big) == rank_exact(big) % MOD, "200 letters"
for text in ("a" * 1000, "ab" * 500, "abcdefghij" * 100, "".join(chr(97 + i * 7 % 26) for i in range(1000))):
    counts = Counter(text)
    total = factorial(1000)
    for c in counts.values():
        total //= factorial(c)
    assert permutation_rank_repeats("".join(sorted(text))) == 1, "sorted: the first"
    assert permutation_rank_repeats("".join(sorted(text, reverse=True))) == total % MOD, "reversed: the last, the number of permutations"''',
    solution=r'''MOD = 1000003

def permutation_rank_repeats(word):
    n = len(word)
    fact = [1] * (n + 1)
    for k in range(1, n + 1):
        fact[k] = fact[k - 1] * k % MOD
    counts = [0] * 128
    for ch in word:
        counts[ord(ch)] += 1
    total = fact[n]
    for c in counts:
        total = total * pow(fact[c], MOD - 2, MOD) % MOD
    rank = 1
    for i, ch in enumerate(word):
        left = n - i
        code = ord(ch)
        inverse = pow(left, MOD - 2, MOD)
        rank = (rank + total * sum(counts[:code]) % MOD * inverse) % MOD
        total = total * counts[code] % MOD * inverse % MOD
        counts[code] -= 1
    return rank''',
    explanation=r'''**The idea.** As for different letters, a permutation comes before `word` if it agrees up to position `i` and then has a **smaller letter** `c` there. But now the number of those is the number of **different arrangements of the letters left**, once `c` is used. For `left` letters with counts `k1, k2, ...` that is `left! / (k1! * k2! * ...)`: all `left!` orders, with the orders of equal letters forgotten.

**Exact is too slow.** Doing that for every smaller letter at every position means big-integer factorials, and for `n = 1000` it is hundreds of thousands of divisions of numbers with thousands of digits.

**One number, T.** Keep `T` = the arrangements of the letters still unused, `left! / product(count!)`. The ones that start with the letter `c` are `T * count[c] / left` (the share of `c` among the letters). So those that start with a **smaller** letter are `T * (the number of smaller letters) / left`. Then `T` becomes the arrangements of what is left after `word[i]`: `T * count[word[i]] / left`.

**Modulo a prime.** All of it is done modulo 1000003, a prime, and the division by `left` is multiplication by its **inverse** `pow(left, MOD - 2, MOD)`, which exists because `left <= 1000 < MOD`. The start value is `n! * inv(count!)` for every letter. The scan over the smaller counts is at most 128 steps per position.

**Checking it.** The tests list every different permutation of five words with repeated letters and check the rank of each one, compare with exact big integers for 400 random words over `abcd` and for a word of 200 letters, and for four words of 1,000 letters check that the sorted word has rank 1 and the reversed word has the last rank, the number of different permutations.

**Complexity.** O(n * alphabet) time. Mistakes to avoid: counting `n!` permutations (equal ones are counted more than once), forgetting to take the used letter out of `counts`, and dividing by `left` with a modulus that is not a prime.''',
    hints=[
        r'''List the different permutations of a, a, b, b in order and find "baab". How many of them start with a smaller letter than the first letter b?''',
        r'''The permutations that start with a smaller letter c are the different arrangements of the letters that are left. For counts `k1, k2, ...` and `left` letters in all, how many are there? Why is the exact value too big to compute for 1,000 letters?''',
        r'''Keep `T = left! / product(count!)` modulo 1000003. The ones starting with a smaller letter are `T * (number of smaller letters) / left`; then `T` becomes `T * count[word[i]] / left`. Divide with the inverse `pow(left, 1000001, 1000003)`.''',
    ],
),
]
