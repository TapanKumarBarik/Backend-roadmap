# SDE Program, track 04, lecture 34 (Maths: Modular Arithmetic). The problem map sets seven coding problems for this lecture's day (Day 35): A, B and Modulo and Implement Power Function are on the site
# already (lectures 15 and 23), and Count of divisors needs the sieve of lecture 36, where it is built. Four are built here from the map's one-line descriptions: the inverse of A modulo a prime
# (Fermat), A^(B!) modulo 10^9 + 7 (the exponent reduced modulo p - 1), the pairs whose sum is divisible by M (remainder counts, the answer modulo 10^9 + 7) and a[i] = a[a[i]] in place.
# Every answer is checked against a slow version that tries everything on small inputs; the big inputs have answers that are worked out another way.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-04-04-maths-modular-arithmetic.py
LECTURE = 'sde-program/04-advanced-dsa-1/04-maths-modular-arithmetic/README.md'

PROBLEMS = [
P(
    slug='prime-modulo-inverse', title='Prime Modulo Inverse', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Find the inverse of A modulo a prime B: the X with A * X leaving the remainder 1. Fermat\'s little theorem gives it as A to the power B - 2, by fast power.',
    related=[
        {'slug': 'implement-power-function', 'why': 'The fast power that computes the inverse.'},
        {'slug': 'a-b-and-modulo', 'why': 'Another problem about what remainders say.'},
        {'slug': 'fast-power', 'why': 'Fast power on ordinary numbers, with no modulus.'},
    ],
    statement=r'''Write `modular_inverse(a, p)`. `p` is a **prime** and `a` is a positive whole number that `p` does not divide. Return the **inverse of `a` modulo `p`**: the number `x` with `1 <= x <= p - 1` for which `a * x % p == 1`.

- `2 <= p <= 10**9 + 7` (always a prime), and `1 <= a <= 10**18`, with `a % p != 0`. So `a` may be larger than `p`.
- Trying `x = 1, 2, 3, ...` can take a billion steps for `p = 10**9 + 7`. Use Fermat's little theorem: `a ** (p - 1) % p == 1`.
- The tests ask for many inverses at the largest prime.

**Examples**

```python
modular_inverse(3, 13)       # 9    (3 * 9 = 27 = 1 + 2 * 13)
modular_inverse(2, 10**9 + 7)    # 500000004
modular_inverse(16, 13)      # 9    (16 % 13 is 3)
modular_inverse(1, 2)        # 1
```''',
    starter=r'''def modular_inverse(a, p):
    """The x in 1..p-1 with a * x % p == 1, for a prime p that does not divide a."""
    ...''',
    tests=r'''P = 10**9 + 7
assert modular_inverse(3, 13) == 9
assert modular_inverse(2, P) == 500000004
assert modular_inverse(16, 13) == 9, "a may be larger than p"
assert modular_inverse(1, 2) == 1, "the smallest prime"
assert modular_inverse(1, 13) == 1
assert modular_inverse(12, 13) == 12, "p - 1 is its own inverse"
assert modular_inverse(P - 1, P) == P - 1
assert modular_inverse(10**9, P) == 857142863
assert modular_inverse(4, 11) == 3
assert modular_inverse(5, 13) == 8
assert modular_inverse(10**18, 998244353) * (10**18 % 998244353) % 998244353 == 1, "a is huge, p is another prime"

def slow(a, p):
    for x in range(1, p):
        if a * x % p == 1:
            return x

for p in (2, 3, 5, 7, 11, 13, 101, 1009):
    for a in range(1, 3 * p):
        if a % p:
            assert modular_inverse(a, p) == slow(a, p), f"{a}, {p}"

seed = 4
for _ in range(2000):
    seed = (seed * 75 + 74) % 65537
    a = seed * 15213 + seed % 7 + 1
    if a % P == 0:
        continue
    x = modular_inverse(a, P)
    assert 1 <= x <= P - 1 and a * x % P == 1, f"{a}"
assert modular_inverse(2, 998244353) == 499122177
assert modular_inverse(3, 1000003) * 3 % 1000003 == 1''',
    solution=r'''def modular_inverse(a, p):
    result, base, e = 1, a % p, p - 2
    while e > 0:
        if e & 1:
            result = result * base % p
        base = base * base % p
        e >>= 1
    return result''',
    explanation=r'''**The idea.** On the clock of `p` hours, dividing by `a` means multiplying by its **inverse**: the `x` with `a * x == 1`. **Fermat's little theorem** says that for a prime `p` and an `a` that `p` does not divide, `a ** (p - 1) % p == 1`. So `a * a ** (p - 2) == a ** (p - 1) == 1`: the inverse of `a` is `a ** (p - 2) % p`, found by fast power in about `log2(p)` steps (30 squarings for `10**9 + 7`).

**Reduce `a` first.** `a` may be larger than `p` (up to `10**18` here); its remainder is what matters, and it keeps every product below `p * p`.

**The limits.** The method needs a **prime** modulus (for the modulus 9 it gives 2⁷ % 9 = 2, not the inverse of 2, which is 5), and `a` must not be a multiple of `p`: 0 has no inverse.

**Checking it.** The tests compare with the slow search for every `a` below `3p` for the primes 2, 3, 5, 7, 11, 13, 101 and 1009, check `a * x % p == 1` for 2,000 values at the largest prime, and use known inverses (2 is 500,000,004).

**Complexity.** O(log p) time, O(1) memory. Mistakes to avoid: the exponent `p - 1` (that gives 1), forgetting `a % p`, and a modulus that is not prime.''',
    hints=[
        r'''Work out the inverse of 3 modulo 13 by hand: try 3 × 1, 3 × 2, ... until the product leaves the remainder 1. Then think about 10⁹ + 7: how many tries could that take?''',
        r'''Fermat's little theorem: for a prime p and a not divisible by p, a to the power p - 1 leaves the remainder 1. What do you get if you multiply a by a to the power p - 2?''',
        r'''So the inverse is `a ** (p - 2) % p`. Compute it by fast power (square the base, multiply the result in for each 1 bit of the exponent, take the remainder every time), and reduce `a % p` first.''',
    ],
),
P(
    slug='very-large-power', title='Very Large Power', topic='math-and-bits', difficulty='intermediate', module=LECTURE,
    description='Compute A to the power of B factorial, modulo 10^9 + 7: Fermat lets the exponent be reduced modulo p - 1, so only the remainder of B! is needed.',
    related=[
        {'slug': 'implement-power-function', 'why': 'Fast power, which the last step uses.'},
        {'slug': 'primal-power', 'why': 'Another huge power modulo a prime.'},
        {'slug': 'last-digit-of-a-power', 'why': 'Another power that is reduced before it is computed.'},
    ],
    statement=r'''Write `very_large_power(a, b)`. Return `a` raised to the power of `b!` (the factorial of `b`), **modulo `10**9 + 7`**.

- `1 <= a, b <= 10**5`.
- `10**9 + 7` is a prime. `b!` has up to about 456,000 digits, so do not compute it exactly.
- The tests call it many times, some with `b = 100000`.

**Examples**

```python
very_large_power(2, 3)      # 64            (2 ** 6)
very_large_power(3, 5)      # 924095353     (3 ** 120 % (10**9 + 7))
very_large_power(5, 1)      # 5             (1! is 1)
very_large_power(7, 1000)   # 854913233
```''',
    starter=r'''def very_large_power(a, b):
    """a ** (b!) modulo 10**9 + 7."""
    ...''',
    tests=r'''import math
P = 10**9 + 7
assert very_large_power(2, 3) == 64
assert very_large_power(3, 5) == 924095353
assert very_large_power(5, 1) == 5, "1! is 1"
assert very_large_power(7, 1000) == 854913233
assert very_large_power(2, 100000) == 827025189
assert very_large_power(100000, 100000) == 568003958
assert very_large_power(1, 100000) == 1, "one to any power"
assert very_large_power(99999, 77777) == 801320095
assert very_large_power(2, 2) == 4, "2! is 2"
assert very_large_power(10, 4) == pow(10, 24, P)

for a in range(1, 13):
    for b in range(1, 130):
        assert very_large_power(a, b) == pow(a, math.factorial(b), P), f"{a}, {b}"

seed = 2
for _ in range(60):
    seed = (seed * 75 + 74) % 65537
    a = 1 + seed % 100000
    seed = (seed * 75 + 74) % 65537
    b = 1 + seed % 400
    assert very_large_power(a, b) == pow(a, math.factorial(b), P), f"{a}, {b}"

assert very_large_power(3, 100000) == pow(3, math.factorial(100000) % (P - 1), P), "the exponent reduced another way"''',
    solution=r'''def very_large_power(a, b):
    p = 10**9 + 7
    e = 1
    for k in range(2, b + 1):
        e = e * k % (p - 1)
    result, base = 1, a % p
    while e > 0:
        if e & 1:
            result = result * base % p
        base = base * base % p
        e >>= 1
    return result''',
    explanation=r'''**The idea.** `b!` is far too large to write down, and fast power on it would work on hundreds of thousands of digits at every step. But **Fermat's little theorem** says that `a ** (p - 1) % p == 1` for a prime `p` that does not divide `a`. So every block of `p - 1` factors of `a` can be dropped: `a ** e % p == a ** (e % (p - 1)) % p`. Only `b! % (p - 1)` is needed, and a remainder taken after every multiplication keeps it below `p - 1`, however large `b` is. Then fast power on that small exponent finishes.

**Why the reduction is allowed here.** It needs `a` not to be a multiple of `p`. With `a <= 10**5 < p` that always holds. (If `a` could be a multiple of `p`, the answer would be 0 for any positive exponent.)

**Why `p - 1`, not `p`.** The powers of `a` repeat with a cycle that divides `p - 1`, so the exponent is reduced modulo `p - 1`.

**Checking it.** The tests compare with the exact exponent `math.factorial(b)` for every `a` up to 12 and `b` up to 129, and for 60 random pairs with `b` up to 400, and use `b = 100000`, which they reduce another way.

**Complexity.** O(b + log p). Mistakes to avoid: reducing the exponent modulo `p` instead of `p - 1`, and computing `b!` exactly.''',
    hints=[
        r'''Work out `2 ** (3!)` by hand, then `3 ** (5!)` modulo 7. What is special about the exponent 120 when the modulus is 7? How many digits does `100000!` have?''',
        r'''For a prime p that does not divide a, `a ** (p - 1) % p == 1`. What does that say about two exponents that differ by a multiple of p - 1?''',
        r'''Reduce the exponent modulo `p - 1`: multiply `1 * 2 * ... * b` taking the remainder modulo `p - 1` after every step, then use fast power with that small exponent.''',
    ],
),
P(
    slug='pair-sum-divisible-by-m', title='Pair Sum divisible by M', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Count the pairs of positions whose sum is divisible by M: a remainder r pairs with M - r, so one pass with a count of each remainder finds them all. The answer is modulo 10^9 + 7.',
    related=[
        {'slug': 'divisible-subarray-sums', 'why': 'Counting subarrays by pairing prefix remainders.'},
        {'slug': 'two-sum', 'why': 'Looking for the partner of each item among the earlier ones.'},
        {'slug': 'subarray-sum-equals-k', 'why': 'Counting by what was seen before, with a map.'},
    ],
    statement=r'''Write `count_pairs(a, m)`. Return the number of pairs of positions `i < j` with `(a[i] + a[j]) % m == 0`, **modulo `10**9 + 7`**.

- `1 <= len(a) <= 10**5`, `0 <= a[i] <= 10**9`, and `1 <= m <= 10**6`.
- There can be almost 5 × 10⁹ pairs, which is why the answer is taken modulo `10**9 + 7`.
- Do not change `a`.
- The large tests have 100,000 items: trying every pair is 5 × 10⁹ pairs, far too slow.

**Examples**

```python
count_pairs([1, 2, 3, 4, 5, 6], 3)    # 5   (1+2, 1+5, 2+4, 3+6, 4+5)
count_pairs([5, 10, 15, 20], 5)       # 6   (every pair: all are multiples of 5)
count_pairs([2, 4, 6, 8], 5)          # 2
count_pairs([7], 7)                   # 0
```''',
    starter=r'''def count_pairs(a, m):
    """Pairs i < j with a[i] + a[j] divisible by m, modulo 10**9 + 7."""
    ...''',
    tests=r'''P = 10**9 + 7
assert count_pairs([1, 2, 3, 4, 5, 6], 3) == 5
assert count_pairs([5, 10, 15, 20], 5) == 6, "remainder 0 pairs with itself"
assert count_pairs([2, 4, 6, 8], 5) == 2
assert count_pairs([7], 7) == 0, "one item has no pair"
assert count_pairs([2, 6, 10, 14], 4) == 6, "half of m pairs with itself"
assert count_pairs([1, 1, 1, 1], 2) == 6
assert count_pairs([1, 2, 3], 1) == 3, "m = 1: every sum is divisible"
assert count_pairs([3, 9, 15], 6) == 3
assert count_pairs([1, 5], 6) == 1
assert count_pairs([1, 4], 6) == 0
assert count_pairs([0, 0], 3) == 1
assert count_pairs([10**9, 10**9], 10**6) == 1, "large values"
nums = [1, 2, 3, 4, 5, 6]
copy = list(nums)
count_pairs(nums, 3)
assert nums == copy, "the input must not change"

def slow(a, m):
    return sum(1 for i in range(len(a)) for j in range(i + 1, len(a)) if (a[i] + a[j]) % m == 0) % P

seed = 8
for _ in range(300):
    items = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(1 + seed % 14):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 50)
    seed = (seed * 75 + 74) % 65537
    m = 1 + seed % 9
    assert count_pairs(items, m) == slow(items, m), f"{items}, {m}"

assert count_pairs([i * 7 % 1000 for i in range(100000)], 1000) == 4999900, "100,000 items"
assert count_pairs([0] * 100000, 10**6) == 999949972, "4,999,950,000 pairs, modulo 10**9 + 7"
assert count_pairs([5] * 100000, 10) == 4999950000 % P
assert count_pairs(list(range(100000)), 2) == 499949986, "equal parities"
assert count_pairs(list(range(100000)), 100000) == 49999, "r pairs with m - r; the middle one has no partner"
assert count_pairs([1] * 100000, 10**6) == 0''',
    solution=r'''def count_pairs(a, m):
    seen = [0] * m
    count = 0
    for x in a:
        r = x % m
        count += seen[(m - r) % m]
        seen[r] += 1
    return count % (10**9 + 7)''',
    explanation=r'''**The idea.** A sum is divisible by `m` exactly when the two remainders add up to 0 or to `m`. So an item with remainder `r` needs a partner with remainder `(m - r) % m`. Carry `seen[r]`, how many items so far had each remainder, and let each new item add the number of earlier items that complete it. This is the carry-forward idea of the prefix-sum lectures: nothing is looked up that was not already counted.

**The remainders that pair with themselves.** Remainder 0 needs another 0, and `m / 2` (for an even `m`) needs another `m / 2`. No special case is needed: the item looks for partners **before** it is counted, so it never pairs with itself, and the pairs add up as 0 + 1 + 2 + ...

**`(m - r) % m`, not `m - r`.** For `r == 0` the partner's remainder is 0, but `m - r` is `m`, which is not a remainder (and not an index of `seen`).

**The answer is modulo `10**9 + 7`.** 100,000 equal items have 4,999,950,000 pairs, more than the modulus, so the count is reduced at the end.

**Checking it.** The tests compare with trying every pair for 300 random lists and run 100,000 items in five shapes: remainders spread out, all multiples of the modulus, all one remainder, equal parities, and a modulus as large as the list.

**Complexity.** O(n + m) time and O(m) memory. Mistakes to avoid: `m - r` for the partner, counting an item before it looks, and forgetting the final reduction.''',
    hints=[
        r'''Work out `[1, 2, 3, 4, 5, 6]` with `m = 3` by hand. Write the remainder of each item. Which remainders can pair with each other?''',
        r'''A sum is divisible by `m` when the two remainders add up to 0 or to `m`. So an item with remainder r needs an earlier item with which remainder? What if r is 0?''',
        r'''Keep `seen`, a list of `m` counters. For each item: add `seen[(m - r) % m]` to the answer, and only then add 1 to `seen[r]`. Take the answer modulo `10**9 + 7` at the end.''',
    ],
),
P(
    slug='rearrange-array', title='Rearrange Array', topic='math-and-bits', difficulty='intermediate', module=LECTURE,
    description='Make a[i] become a[a[i]] for a permutation of 0 to n - 1, in place: every value is below n, so a cell can hold old + n * new and give both back with % n and // n.',
    related=[
        {'slug': 'minimum-swaps-2', 'why': 'Another permutation of 0 to n - 1, followed along its cycles.'},
        {'slug': 'first-missing-positive', 'why': 'Another problem that uses the list itself as its table.'},
        {'slug': 'repeat-and-missing-number-array', 'why': 'Another list that should hold each number once.'},
    ],
    statement=r'''Write `rearrange(a)`. `a` is a **permutation** of the numbers `0, 1, ..., n - 1` (each appears once). Change `a` **in place** so that every `a[i]` becomes the **old** `a[a[i]]`. The tests look at `a` afterwards.

- `1 <= len(a) <= 10**5`.
- The new values are read from the **old** list: `a[0]` becomes the old `a[a[0]]` even though `a[a[0]]` may be changed later.
- Do it without a second list of the same length: every value is below `n`, so a cell has room for two.

**Examples**

```python
a = [3, 2, 0, 1]
rearrange(a)
# a is now [1, 0, 3, 2]
a = [0, 1, 2]
rearrange(a)
# a is still [0, 1, 2]
```''',
    starter=r'''def rearrange(a):
    """Change a in place so that each a[i] becomes the old a[a[i]]."""
    ...''',
    tests=r'''def run(values):
    a = list(values)
    rearrange(a)
    return a

assert run([3, 2, 0, 1]) == [1, 0, 3, 2]
assert run([0, 1, 2]) == [0, 1, 2], "the identity stays"
assert run([0]) == [0]
assert run([1, 0]) == [0, 1], "a swap squared is the identity"
assert run([2, 0, 1]) == [1, 2, 0]
assert run([1, 2, 0]) == [2, 0, 1]
assert run([4, 3, 2, 1, 0]) == [0, 1, 2, 3, 4], "a reversal squared"
assert run([1, 2, 3, 4, 0]) == [2, 3, 4, 0, 1], "a rotation, twice"
assert run([2, 3, 0, 1]) == [0, 1, 2, 3]
b = [3, 2, 0, 1]
same_object = b
rearrange(b)
assert b is same_object and b == [1, 0, 3, 2], "the list itself must change"

def expected(a):
    return [a[a[i]] for i in range(len(a))]

def shuffled(n, seed):
    perm = list(range(n))
    for i in range(n - 1, 0, -1):
        seed = (seed * 75 + 74) % 65537
        j = seed % (i + 1)
        perm[i], perm[j] = perm[j], perm[i]
    return perm

for seed in range(1, 301):
    perm = shuffled(1 + seed % 12, seed)
    assert run(perm) == expected(perm), f"{perm}"

big = shuffled(100000, 7)
assert run(big) == expected(big), "100,000 shuffled values"
assert run(list(range(1, 100000)) + [0]) == list(range(2, 100000)) + [0, 1], "a rotation of 100,000"
assert run(list(range(99999, -1, -1))) == list(range(100000)), "a reversal of 100,000"''',
    solution=r'''def rearrange(a):
    n = len(a)
    for i in range(n):
        a[i] += (a[a[i]] % n) * n
    for i in range(n):
        a[i] //= n''',
    explanation=r'''**The idea.** Writing `a[0] = a[a[0]]` destroys the old `a[0]`, which a later index may still need. The way out is that every value is **below `n`**, so a cell can hold **two** values at once: store `old + n * new`. The old value is the remainder when the cell is divided by `n`, and the new one is the quotient.

**Two passes.** The first pass adds the new value on top of the old one: `a[i] += (a[a[i]] % n) * n`. The `% n` is essential: the cell `a[a[i]]` may already have been changed, and then it holds `old + n * new`; its remainder modulo `n` is its **old** value, which is what the new `a[i]` must be. The second pass divides every cell by `n`, keeping only the new value.

**Checking it.** The tests compare with building a second list (`a[a[i]]` for every `i`) for 300 random permutations and the extremes (the identity, a swap, a reversal, a rotation) at small sizes and at 100,000, and check that the same list object was changed.

**Complexity.** O(n) time, O(1) extra space. Mistakes to avoid: reading `a[a[i]]` without `% n` (it may hold two values), dividing by a base smaller than the values, and reading the new values from a list that has already been changed.''',
    hints=[
        r'''Rearrange `[3, 2, 0, 1]` by hand into a new list: where does each value come from? Why is it hard to do the same in the list itself?''',
        r'''Every value is below n. So a cell could hold two values at once, as `old + n * new`. How would you read the old value back? And the new one?''',
        r'''First pass: `a[i] += (a[a[i]] % n) * n` (the `% n` gives the old value of that cell even if it has been changed). Second pass: `a[i] //= n`.''',
    ],
),
]
