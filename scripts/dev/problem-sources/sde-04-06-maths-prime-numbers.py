# SDE Program, track 04, lecture 36 (Maths: Prime Numbers). The problem map sets eight problems for this lecture's day (Day 37): Number Of Open Doors is on the site already (Count the Open Doors, lecture 16)
# and Aptitude 47 is a quiz whose text the map does not give (the lecture's quiz set stands in for it). Six are built here from the map's one-line descriptions: the number of divisors of every item of a
# list (smallest prime factor table), the different primes of a list, the numbers up to A with exactly two different primes (a counter sieve), two primes with an even sum for many questions (one sieve table),
# the fewest primes that add up to A (1, 2 or 3 by a rule) and the subsequences of only primes (2^k - 1).
# Every answer is checked against a slow version that tries everything on small inputs; the big inputs have answers that are worked out another way.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-04-06-maths-prime-numbers.py
LECTURE = 'sde-program/04-advanced-dsa-1/06-maths-prime-numbers/README.md'

PROBLEMS = [
P(
    slug='count-of-divisors', title='Count of divisors', topic='math-and-bits', difficulty='intermediate', module=LECTURE,
    description='For each element of a list, count its divisors efficiently with a smallest-prime-factor table: the product of (exponent + 1) over its primes.',
    related=[
        {'slug': 'count-factors', 'why': 'The divisors of one number, counted in pairs up to the square root.'},
        {'slug': 'count-the-open-doors', 'why': 'The doors are changed once for each divisor of the door.'},
        {'slug': 'count-primes', 'why': 'The sieve that this problem extends.'},
    ],
    statement=r'''Write `count_divisors(numbers)`. For each whole number in the list, count its **divisors** (1 and the number itself included), and return the counts as a list in the same order.

- `1 <= len(numbers) <= 10**5` and `1 <= numbers[i] <= 10**6`.
- Counting the divisors of each number in pairs up to its square root costs about 1,000 steps for each of 100,000 numbers. Build a table of the smallest prime factors once, and factorize each number by reading it: the number of divisors is the product of `(exponent + 1)` over its primes.

**Examples**

```python
count_divisors([12, 18, 7, 100])   # [6, 6, 2, 9]
count_divisors([1])                # [1]
count_divisors([360])              # [24]    (2**3 * 3**2 * 5: 4 * 3 * 2)
count_divisors([999983])           # [2]     (a prime)
```''',
    starter=r'''def count_divisors(numbers):
    """The number of divisors of each number in the list."""
    ...''',
    tests=r'''assert count_divisors([12, 18, 7, 100]) == [6, 6, 2, 9]
assert count_divisors([1]) == [1], "1 has one divisor: itself"
assert count_divisors([360]) == [24]
assert count_divisors([999983]) == [2], "a prime"
assert count_divisors([720720]) == [240]
assert count_divisors([10**6]) == [49], "2**6 * 5**6"
assert count_divisors([2]) == [2]
assert count_divisors([4, 9, 25, 49, 121]) == [3, 3, 3, 3, 3], "the squares of primes"
assert count_divisors([64, 729, 1024]) == [7, 7, 11], "a prime to a power: exponent + 1"
assert count_divisors([6, 6, 6]) == [4, 4, 4], "repeated numbers"
assert count_divisors([999999]) == [64], "3**3 * 7 * 11 * 13 * 37"

def slow(x):
    count = 0
    d = 1
    while d * d <= x:
        if x % d == 0:
            count += 1 if d * d == x else 2
        d += 1
    return count

assert count_divisors(list(range(1, 2001))) == [slow(x) for x in range(1, 2001)], "every number up to 2000"

seed = 5
big = []
for _ in range(1500):
    seed = (seed * 75 + 74) % 65537
    big.append(1 + seed * 15213 % 10**6)
assert count_divisors(big) == [slow(x) for x in big], "1,500 numbers up to 10**6"

# the same counts by a different method: every d adds 1 to its multiples
n = 100000
table = [0] * (n + 1)
for d in range(1, n + 1):
    for m in range(d, n + 1, d):
        table[m] += 1
assert count_divisors(list(range(1, n + 1))) == table[1:], "all of 1 to 100,000"
assert count_divisors([10**6] * n) == [49] * n, "100,000 equal numbers"''',
    solution=r'''from math import isqrt

def count_divisors(numbers):
    top = max(numbers)
    spf = list(range(top + 1))
    root = isqrt(top)
    small = [True] * (root + 1)
    primes = []
    for p in range(2, root + 1):
        if small[p]:
            primes.append(p)
            for m in range(p * p, root + 1, p):
                small[m] = False
    for p in reversed(primes):
        spf[p * p::p] = [p] * len(range(p * p, top + 1, p))
    answers = []
    for x in numbers:
        count = 1
        while x > 1:
            p = spf[x]
            e = 0
            while x % p == 0:
                x //= p
                e += 1
            count *= e + 1
        answers.append(count)
    return answers''',
    explanation=r'''**The idea.** Write a number as a product of primes, `n = p1**a1 * p2**a2 * ...`. A divisor takes between 0 and `a` copies of each prime, so the number of divisors is the product of `(a + 1)`: for 360 = 2³ × 3² × 5 it is 4 × 3 × 2 = 24.

**Many numbers: a table.** Dividing each number by 2, 3, 4, ... up to its square root costs about 1,000 steps for a number near 10⁶, so 10⁸ for a list of 100,000 numbers. Instead, build once the table `spf[x]` of the **smallest prime factor** of every number up to the biggest one: the sieve of Eratosthenes writes into `spf[m]` the first prime that reaches m. Here it is done by assigning a slice for each prime up to the square root, **from the biggest prime to the smallest**, so that the smallest prime writes last and wins. A prime is never written, and keeps `spf[p] = p`.

**Factorize by reading.** Read `spf[x]`, divide that prime out as many times as it divides, multiply the count by `(exponent + 1)`, and continue with what is left, until 1. There is one step for each prime factor, at most about 20.

**Checking it.** The tests compare with counting divisors in pairs up to the square root for every number up to 2,000 and for 1,500 random numbers up to 10⁶, with a table built another way (every `d` adds 1 to its multiples) for all of 1 to 100,000, and with the numbers with known counts: primes, squares of primes, 720,720 and 10⁶.

**Complexity.** O(M log log M) for the table and O(log x) for each number. Mistakes to avoid: counting 1 as having no divisors, an `spf` of 0 or 1 for a prime, and building the table for every number.''',
    hints=[
        r'''Count the divisors of 12 by hand, and then of 360 = 2 × 2 × 2 × 3 × 3 × 5. What does a divisor look like in terms of the primes?''',
        r'''A divisor takes 0 up to `a` copies of each prime with exponent `a`, so there are `a + 1` choices for that prime, and the choices multiply. Now: how do you get the primes of 100,000 numbers quickly?''',
        r'''Build `spf[x]` (the smallest prime factor) with a sieve once, up to the biggest number. Then for each number read `spf[x]`, divide it out and count its exponent, multiply the answer by `exponent + 1`, and continue until 1.''',
    ],
),
P(
    slug='distinct-primes', title='Distinct Primes', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Count the number of different primes that divide at least one number of a list, from the smallest prime factor table.',
    related=[
        {'slug': 'count-of-divisors', 'why': 'The same factorizations, counted in another way.'},
        {'slug': 'count-primes', 'why': 'The sieve that finds the primes.'},
        {'slug': 'is-prime', 'why': 'The test for one number.'},
    ],
    statement=r'''Write `distinct_primes(numbers)`. Return how many **different primes** divide at least one number of the list.

- `1 <= len(numbers) <= 10**5` and `1 <= numbers[i] <= 10**6`.
- 1 has no prime divisor. A prime that divides several numbers is counted once.
- Factorizing each number by trial division costs up to about 1,000 steps for each of 100,000 numbers. A table of the smallest prime factors gives each factorization in a few steps.

**Examples**

```python
distinct_primes([12, 18, 7, 100])    # 4     (2, 3, 7 and 5)
distinct_primes([30, 49, 8, 77])     # 5     (2, 3, 5, 7 and 11)
distinct_primes([1, 1, 1])           # 0
distinct_primes([999983])            # 1
```''',
    starter=r'''def distinct_primes(numbers):
    """How many different primes divide at least one of the numbers."""
    ...''',
    tests=r'''assert distinct_primes([12, 18, 7, 100]) == 4
assert distinct_primes([30, 49, 8, 77]) == 5
assert distinct_primes([1, 1, 1]) == 0, "1 has no prime divisor"
assert distinct_primes([1]) == 0
assert distinct_primes([999983]) == 1
assert distinct_primes([2, 2, 2, 2]) == 1, "counted once"
assert distinct_primes([2 * 3 * 5 * 7 * 11 * 13]) == 6
assert distinct_primes([64, 729, 15625]) == 3, "2**6, 3**6 and 5**6"
assert distinct_primes([6, 10, 15]) == 3, "each prime divides two of them"
assert distinct_primes([10**6]) == 2

def slow(numbers):
    seen = set()
    for x in numbers:
        d = 2
        while d * d <= x:
            while x % d == 0:
                seen.add(d)
                x //= d
            d += 1
        if x > 1:
            seen.add(x)
    return len(seen)

seed = 7
for _ in range(400):
    seed = (seed * 75 + 74) % 65537
    items = []
    for _ in range(1 + seed % 8):
        seed = (seed * 75 + 74) % 65537
        items.append(1 + seed % 500)
    assert distinct_primes(items) == slow(items), f"{items}"

seed = 11
big = []
for _ in range(1500):
    seed = (seed * 75 + 74) % 65537
    big.append(1 + seed * 15213 % 10**6)
assert distinct_primes(big) == slow(big), "1,500 numbers up to 10**6"

n = 10**6
is_prime = bytearray([1]) * (n + 1)
is_prime[0] = is_prime[1] = 0
p = 2
while p * p <= n:
    if is_prime[p]:
        is_prime[p * p::p] = bytes(len(range(p * p, n + 1, p)))
    p += 1
primes = [x for x in range(n + 1) if is_prime[x]]
assert len(primes) == 78498
assert distinct_primes(primes) == 78498, "the list is all the primes below 10**6"
assert distinct_primes(list(range(1, 100001))) == 9592, "the primes up to 100,000"
assert distinct_primes([2 * q for q in primes[:40000]]) == 40000, "twice each of 40,000 primes: the 2 is among them"
assert distinct_primes([10**6] * 100000) == 2''',
    solution=r'''from math import isqrt

def distinct_primes(numbers):
    top = max(numbers)
    spf = list(range(top + 1))
    root = isqrt(top)
    small = [True] * (root + 1)
    primes = []
    for p in range(2, root + 1):
        if small[p]:
            primes.append(p)
            for m in range(p * p, root + 1, p):
                small[m] = False
    for p in reversed(primes):
        spf[p * p::p] = [p] * len(range(p * p, top + 1, p))
    seen = set()
    for x in numbers:
        while x > 1:
            p = spf[x]
            seen.add(p)
            while x % p == 0:
                x //= p
    return len(seen)''',
    explanation=r'''**The idea.** Every number above 1 is a product of primes in only one way. The different primes of a list are the primes that appear in the factorizations of its items, with each prime counted once however many items it divides.

**A table of the smallest prime factors.** Dividing every item by 2, 3, 4, ... up to its square root costs about 1,000 steps for a number near 10⁶, so 10⁸ for 100,000 items. Instead, build `spf[x]` once, up to the biggest item: the sieve of Eratosthenes writes into `spf[m]` the first prime that reaches m. The program assigns one slice for each prime up to the square root, from the biggest prime to the smallest, so that the smallest writes last and wins; a prime keeps `spf[p] = p`.

**Read it.** For each item, read `spf[x]`, add that prime to a set, divide it out completely, and continue with what is left until 1. The size of the set is the answer. The number 1 never enters the loop, so it adds no prime.

**Checking it.** The tests compare with trial division for 400 random small lists and for 1,500 random numbers up to 10⁶, and use lists with known answers: all the 78,498 primes below 10⁶, the numbers 1 to 100,000 (9,592 primes) and 100,000 equal numbers.

**Complexity.** O(M log log M) for the table and O(log x) for each item. Mistakes to avoid: counting a prime once for each item, counting 1 as a prime, and dividing only once by a prime that divides an item more than once.''',
    hints=[
        r'''Find the answer for [12, 18, 7, 100] by hand: write each as a product of primes and collect the different ones.''',
        r'''Factorizing 100,000 numbers by trial division is about 10⁸ steps. If you could look up the smallest prime factor of a number, how would you factorize it?''',
        r'''Build the table of smallest prime factors with a sieve, once, up to the biggest item. For each item read `spf[x]`, add it to a set, divide it out fully, and repeat. Return the size of the set.''',
    ],
),
P(
    slug='lucky-numbers', title='Lucky Numbers', topic='math-and-bits', difficulty='intermediate', module=LECTURE,
    description='Count the numbers from 1 to A that have exactly two different prime divisors, with a counter that each prime adds 1 to at its multiples.',
    related=[
        {'slug': 'count-primes', 'why': 'The sieve that the counter extends.'},
        {'slug': 'distinct-primes', 'why': 'The different primes of a list, instead of every number up to A.'},
        {'slug': 'count-of-divisors', 'why': 'Another question asked of every number from its primes.'},
    ],
    statement=r'''Write `lucky_numbers(a)`. A number is **lucky** if it has **exactly two different prime divisors**: 6 = 2 × 3, 10 = 2 × 5 and 12 = 2² × 3 are lucky; 4 = 2², 7 and 30 = 2 × 3 × 5 are not. Return how many numbers from 1 to `a` are lucky.

- `1 <= a <= 10**6`.
- Factorizing each of the `a` numbers by trial division costs far too much. Let each prime add 1 to a counter at all of its multiples.

**Examples**

```python
lucky_numbers(20)       # 7     (6, 10, 12, 14, 15, 18, 20)
lucky_numbers(30)       # 12
lucky_numbers(100)      # 56
lucky_numbers(5)        # 0
```''',
    starter=r'''def lucky_numbers(a):
    """How many numbers from 1 to a have exactly two different prime divisors."""
    ...''',
    tests=r'''assert lucky_numbers(20) == 7
assert lucky_numbers(30) == 12
assert lucky_numbers(100) == 56
assert lucky_numbers(5) == 0
assert lucky_numbers(1) == 0
assert lucky_numbers(6) == 1, "6 is the first"
assert lucky_numbers(1000) == 508
assert lucky_numbers(10000) == 4097
assert lucky_numbers(10**6) == 288726

def slow(a):
    found = 0
    for x in range(1, a + 1):
        primes, y, d = 0, x, 2
        while d * d <= y:
            if y % d == 0:
                primes += 1
                while y % d == 0:
                    y //= d
            d += 1
        primes += y > 1
        found += primes == 2
    return found

for a in range(1, 801):
    assert lucky_numbers(a) == slow(a), f"{a}"
assert lucky_numbers(5000) == slow(5000)
assert lucky_numbers(12345) == slow(12345)
assert lucky_numbers(30030) == slow(30030), "30030 = 2 * 3 * 5 * 7 * 11 * 13"''',
    solution=r'''def lucky_numbers(a):
    count = [0] * (a + 1)
    for p in range(2, a + 1):
        if count[p] == 0:
            for m in range(p, a + 1, p):
                count[m] += 1
    return sum(1 for x in range(1, a + 1) if count[x] == 2)''',
    explanation=r'''**The idea.** Count the different primes of **every** number up to `a` at once, the way the sieve of Eratosthenes crosses numbers out. Keep a counter for each number. When the loop reaches a number whose counter is still 0, nothing smaller divides it, so it is a **prime**: add 1 to the counter of every multiple of it, itself included. At the end `count[x]` is the number of different primes of `x`, for all `x`.

**Why 0 means prime.** A composite number is reached after its smallest prime factor has already added 1 to it, so its counter is above 0. A prime has no smaller divisor, so its counter is 0 when it is reached. The counter of 1 stays 0.

**Count the lucky ones.** The answer is the number of `x` whose counter is exactly 2.

**Checking it.** The tests compare with counting the primes of each number by trial division for every `a` up to 800 and for four bigger values, and use known counts (7 up to 20, 56 up to 100, 288,726 up to 10⁶).

**Complexity.** O(a log log a) time, O(a) memory. Mistakes to avoid: adding 1 from every number's multiples (a composite would add its primes again), counting 1, and counting a number with exactly two prime factors with repeats (such as 4 = 2 × 2) as lucky: it has one different prime.''',
    hints=[
        r'''Find the lucky numbers up to 20 by hand. How many different primes does 12 have? And 4?''',
        r'''Counting the primes of each number by trial division costs about a thousand steps for numbers near 10⁶. Can the primes tell the numbers they divide, the way the sieve crosses out multiples?''',
        r'''Keep `count[x]`. For `p` from 2 up: if `count[p] == 0` it is a prime, so add 1 to `count[m]` for every multiple `m` of `p`. Finally count the `x` with `count[x] == 2`.''',
    ],
),
P(
    slug='prime-sum', title='Prime Sum', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='For each even number A above 2, return two primes that add up to A with the smaller as small as possible, reading one sieve table.',
    related=[
        {'slug': 'count-primes', 'why': 'The sieve that gives the table.'},
        {'slug': 'is-prime', 'why': 'The test for one number, which is enough for a single question.'},
        {'slug': 'prime-addition', 'why': 'The fewest primes with a given sum.'},
    ],
    statement=r'''Write `prime_sums(questions)`. `questions` is a list of **even** numbers `A`, each above 2. For each, return the pair `[p, A - p]` where `p` and `A - p` are both primes, `p <= A - p`, and **`p` is as small as possible**. Return the pairs in a list, in the order of the questions.

- `1 <= len(questions) <= 10**5` and `4 <= A <= 2 * 10**6`.
- Goldbach's conjecture says that such a pair exists for every even `A` above 2 (checked by computer far beyond these limits).
- Testing p and A - p with the square-root test for every question is slow for 100,000 questions. Build a table of the primes once.

**Examples**

```python
prime_sums([4, 10, 28])          # [[2, 2], [3, 7], [5, 23]]
prime_sums([100])                # [[3, 97]]
prime_sums([1000000])            # [[17, 999983]]
```''',
    starter=r'''def prime_sums(questions):
    """For each even A: the two primes [p, A - p] with p as small as possible."""
    ...''',
    tests=r'''def pairs(result):
    return [tuple(pair) for pair in result]

assert pairs(prime_sums([4, 10, 28])) == [(2, 2), (3, 7), (5, 23)]
assert pairs(prime_sums([100])) == [(3, 97)]
assert pairs(prime_sums([10**6])) == [(17, 999983)]
assert pairs(prime_sums([4])) == [(2, 2)], "the smallest question"
assert pairs(prime_sums([6])) == [(3, 3)]
assert pairs(prime_sums([1000])) == [(3, 997)]
assert pairs(prime_sums([10, 4, 10])) == [(3, 7), (2, 2), (3, 7)], "in the order of the questions, repeats allowed"
assert pairs(prime_sums([2 * 10**6])) == [(7, 1999993)]

def is_prime(n):
    return n > 1 and all(n % d for d in range(2, int(n ** 0.5) + 1))

def slow(a):
    for p in range(2, a // 2 + 1):
        if is_prime(p) and is_prime(a - p):
            return (p, a - p)

evens = list(range(4, 2001, 2))
assert pairs(prime_sums(evens)) == [slow(a) for a in evens], "every even A up to 2000"

n = 2 * 10**6
table = bytearray([1]) * (n + 1)
table[0] = table[1] = 0
p = 2
while p * p <= n:
    if table[p]:
        table[p * p::p] = bytes(len(range(p * p, n + 1, p)))
    p += 1
questions = list(range(4, 200003, 2))
result = pairs(prime_sums(questions))
assert len(result) == 100000
for a, (p, q) in zip(questions, result):
    assert p + q == a and p <= q and table[p] and table[q], f"{a}: {p}, {q}"
    assert not any(table[r] and table[a - r] for r in range(2, p)), f"{a}: {p} is not the smallest"
seed = 3
big = []
for _ in range(5000):
    seed = (seed * 75 + 74) % 65537
    big.append(2 * (2 + seed * 15213 % 999999))
for a, (p, q) in zip(big, pairs(prime_sums(big))):
    assert p + q == a and p <= q and table[p] and table[q], f"{a}: {p}, {q}"
    assert not any(table[r] and table[a - r] for r in range(2, p)), f"{a}: {p} is not the smallest"''',
    solution=r'''def prime_sums(questions):
    n = max(questions)
    is_prime = bytearray([1]) * (n + 1)
    is_prime[0] = is_prime[1] = 0
    p = 2
    while p * p <= n:
        if is_prime[p]:
            is_prime[p * p::p] = bytes(len(range(p * p, n + 1, p)))
        p += 1
    answers = []
    for a in questions:
        p = 2
        while not (is_prime[p] and is_prime[a - p]):
            p += 1
        answers.append([p, a - p])
    return answers''',
    explanation=r'''**The idea.** Try `p = 2, 3, 4, ...` and stop at the first `p` where both `p` and `A - p` are primes: that `p` is the smallest, and `p <= A - p` holds because the search stops long before `A / 2` (Goldbach's conjecture, checked by computer up to 4 × 10¹⁸, says a pair exists; in practice the first `p` is tiny, 173 at most for every `A` up to 20,000).

**One question, or many.** For **one** `A`, testing `p` and `A - p` with the square-root test is cheap. The cost is the number of questions: 9,999 questions up to 20,000 cost about 1.5 million divisions that way. So build a table of the primes **once**, with the sieve of Eratosthenes up to the biggest `A`, and answer each question with a few looks: `is_prime[p] and is_prime[A - p]`.

**The sieve.** A table of `n + 1` flags, 0 and 1 cleared, and for each prime `p` with `p * p <= n` the multiples from `p * p` cleared (here by assigning a slice of zeros).

**Checking it.** The tests compare with trial division for every even `A` up to 2,000, and for 100,000 questions (every even number from 4 to 200,002) and 5,000 random questions up to 2 × 10⁶ they check that both numbers are primes in an independent table, that they add up to `A`, and that no smaller `p` works.

**Complexity.** O(M log log M) for the table, then a few looks for each question. Mistakes to avoid: building the table for every question, scanning `p` up to `A`, and forgetting that 2 + 2 = 4.''',
    hints=[
        r'''Find the answer for A = 28 by hand: try p = 2, 3, 5, ... and test both p and 28 - p.''',
        r'''For one question, testing both numbers by trial division is fine. For 100,000 questions it is not. What could you build once so that "is this a prime?" is a single look?''',
        r'''Build `is_prime` with a sieve up to the biggest question. For each A, start at p = 2 and add 1 until `is_prime[p] and is_prime[A - p]`; return `[p, A - p]`.''',
    ],
),
P(
    slug='prime-addition', title='Prime Addition', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Find the fewest primes that add up to A (a prime may be used again): 1 for a prime, 2 for an even number or when A - 2 is a prime, otherwise 3.',
    related=[
        {'slug': 'prime-sum', 'why': 'Two primes with a given even sum.'},
        {'slug': 'is-prime', 'why': 'The test that the rule needs.'},
        {'slug': 'count-primes', 'why': 'The sieve behind the primes.'},
    ],
    statement=r'''Write `fewest_primes(a)`. Return the **smallest number of primes** whose sum is `a`. A prime may be used more than once (4 = 2 + 2 uses two primes).

- `2 <= a <= 2 * 10**9`.
- A table of the fewest for every number up to `a` is out of reach. Look at the pattern for small `a`: the answer is always 1, 2 or 3. It is Goldbach's conjecture (checked by computer far beyond the limits) for even numbers, and the proven three-primes theorem for odd numbers above 7.

**Examples**

```python
fewest_primes(11)       # 1     (a prime)
fewest_primes(12)       # 2     (5 + 7)
fewest_primes(27)       # 3     (3 + 5 + 19)
fewest_primes(9)        # 2     (2 + 7)
```''',
    starter=r'''def fewest_primes(a):
    """The fewest primes (repeats allowed) that add up to a."""
    ...''',
    tests=r'''assert fewest_primes(11) == 1
assert fewest_primes(12) == 2
assert fewest_primes(27) == 3
assert fewest_primes(9) == 2, "9 = 2 + 7"
assert fewest_primes(2) == 1
assert fewest_primes(3) == 1
assert fewest_primes(4) == 2, "2 + 2"
assert fewest_primes(15) == 2, "15 = 2 + 13"
assert fewest_primes(29) == 1
assert fewest_primes(10**9) == 2
assert fewest_primes(999999937) == 1, "a prime near 10**9"
assert fewest_primes(999999999) == 3, "odd, not a prime, and 999999997 is not a prime"
assert fewest_primes(1000000011) == 2, "1000000009 is a prime"
assert fewest_primes(1999999973) == 1
assert fewest_primes(1999999999) == 3
assert fewest_primes(2 * 10**9) == 2

def prime(n):
    return n > 1 and all(n % d for d in range(2, int(n ** 0.5) + 1))

limit = 2000
primes = [p for p in range(2, limit + 1) if prime(p)]
best = [0] + [None] * limit
for x in range(1, limit + 1):
    for p in primes:
        if p <= x and best[x - p] is not None and (best[x] is None or best[x - p] + 1 < best[x]):
            best[x] = best[x - p] + 1
for a in range(2, limit + 1):
    assert fewest_primes(a) == best[a], f"{a}"''',
    solution=r'''def is_prime(n):
    if n < 2:
        return False
    d = 2
    while d * d <= n:
        if n % d == 0:
            return False
        d += 1
    return True

def fewest_primes(a):
    if is_prime(a):
        return 1
    if a % 2 == 0 or is_prime(a - 2):
        return 2
    return 3''',
    explanation=r'''**The idea.** The slow way is the coin problem with the primes as coins: `best[x] = 1 + the smallest best[x - p]`. It works for `a` up to a few thousand and no further. Its table shows a pattern, and the pattern is the answer.

**The pattern.** A **prime** needs 1. An **even** number above 2 needs 2: that is **Goldbach's conjecture**, which has been checked by computer for every even number up to 4 × 10¹⁸, far beyond the limit here. An **odd** number that is not a prime is the sum of two primes only if one of them is the only even prime, 2, because two odd primes add up to an even number: so exactly when **`a - 2` is a prime**. Otherwise it needs 3: every odd number above 7 is a sum of three odd primes (the weak Goldbach conjecture, a proven theorem).

**One test.** So the whole program is a primality test by trial division up to the square root, at most about 45,000 divisions, run once or twice.

**Checking it.** The tests compare with the coin-problem table for every `a` from 2 to 2,000, and use big values with known answers: 10⁹ (2), the prime 999,999,937 (1), 999,999,999 (3: 999,999,997 is not a prime), 1,000,000,011 (2: 1,000,000,009 is a prime) and 1,999,999,973 (1).

**Complexity.** O(√a) time, O(1) memory. Mistakes to avoid: testing pairs of odd primes for an odd `a`, answering 2 for every composite number, and forgetting that a prime needs 1.''',
    hints=[
        r'''Work out by hand the fewest primes for 1 to 30 (a table or a list). Which values do you see? Which numbers need 3?''',
        r'''Even numbers above 2 are sums of two primes (Goldbach). An odd sum of two primes must use the prime 2. What does that say about odd numbers?''',
        r'''Return 1 if `a` is a prime. Return 2 if `a` is even or `a - 2` is a prime. Otherwise return 3. Test primality by trial division up to the square root.''',
    ],
),
P(
    slug='prime-subsequences', title='Prime Subsequences', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Count the non-empty subsequences of a list that hold only primes: with k prime items there are 2^k - 1, modulo 10^9 + 7.',
    related=[
        {'slug': 'count-primes', 'why': 'The sieve that finds the primes.'},
        {'slug': 'fast-power', 'why': 'The fast power that gives 2 to the k.'},
        {'slug': 'distinct-primes', 'why': 'Another question about the primes of a list.'},
    ],
    statement=r'''Write `prime_subsequences(numbers)`. A **subsequence** keeps some of the items of the list in their places (two equal values in different places are different choices). Return how many **non-empty** subsequences contain **only prime numbers**, **modulo `10**9 + 7`**.

- `1 <= len(numbers) <= 10**5` and `1 <= numbers[i] <= 10**6`.
- Trying every choice of items costs `2 ** len(numbers)`. Only the prime items can be chosen, and each is in or out.

**Examples**

```python
prime_subsequences([2, 3, 4])             # 3     ({2}, {3}, {2, 3})
prime_subsequences([1, 4, 6])             # 0
prime_subsequences([7, 7])                # 3     (two choices of one 7, and both)
prime_subsequences([5, 9, 4, 13, 8, 2])   # 7
```''',
    starter=r'''def prime_subsequences(numbers):
    """The non-empty subsequences of only primes, modulo 10**9 + 7."""
    ...''',
    tests=r'''MOD = 10**9 + 7
assert prime_subsequences([2, 3, 4]) == 3
assert prime_subsequences([1, 4, 6]) == 0, "no prime"
assert prime_subsequences([7, 7]) == 3, "two places"
assert prime_subsequences([5, 9, 4, 13, 8, 2]) == 7
assert prime_subsequences([2, 3, 5, 7, 11]) == 31
assert prime_subsequences([2, 2, 4, 3, 1]) == 7
assert prime_subsequences([1]) == 0
assert prime_subsequences([2]) == 1
assert prime_subsequences([4, 4, 4]) == 0

def prime(n):
    return n > 1 and all(n % d for d in range(2, int(n ** 0.5) + 1))

def slow(a):
    count = 0
    for mask in range(1, 1 << len(a)):
        if all(prime(a[i]) for i in range(len(a)) if mask >> i & 1):
            count += 1
    return count

seed = 4
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    items = []
    for _ in range(1 + seed % 12):
        seed = (seed * 75 + 74) % 65537
        items.append(1 + seed % 50)
    assert prime_subsequences(items) == slow(items) % MOD, f"{items}"

n = 10**6
table = bytearray([1]) * (n + 1)
table[0] = table[1] = 0
p = 2
while p * p <= n:
    if table[p]:
        table[p * p::p] = bytes(len(range(p * p, n + 1, p)))
    p += 1
primes = [x for x in range(n + 1) if table[x]]
assert len(primes) == 78498
assert prime_subsequences(primes) == 812839219, "all the 78,498 primes below 10**6"
assert prime_subsequences(list(range(1, 100001))) == 272561650, "9,592 primes"
assert prime_subsequences([2] * 100000) == (pow(2, 100000, MOD) - 1) % MOD
assert prime_subsequences([10**6] * 100000) == 0
assert prime_subsequences([999983] + [10**6] * 99999) == 1''',
    solution=r'''def prime_subsequences(numbers):
    top = max(numbers)
    is_prime = bytearray([1]) * (top + 1)
    is_prime[0] = is_prime[1] = 0
    p = 2
    while p * p <= top:
        if is_prime[p]:
            is_prime[p * p::p] = bytes(len(range(p * p, top + 1, p)))
        p += 1
    k = sum(1 for x in numbers if is_prime[x])
    return (pow(2, k, 10**9 + 7) - 1) % (10**9 + 7)''',
    explanation=r'''**The idea.** A subsequence of only primes can only use the items that are primes, and the others are never chosen. With `k` prime items each is in or out, and the choice "all out" (the empty subsequence) is not allowed: **`2^k - 1`**. Two equal primes in different places are different items, so they count twice in `k`.

**Count the primes.** Trying every choice would cost `2 ** n`. Instead count `k` with a table of the primes from the sieve of Eratosthenes up to the biggest item (up to 10⁶): one flag for each number, 0 and 1 cleared, and the multiples of each prime from `p * p` cleared.

**The power.** `k` can be 78,498, and `2 ** k` has about 24,000 digits. Fast power with the modulus `10**9 + 7` (Python's `pow(2, k, mod)`) keeps every number small; then subtract 1 for the empty choice.

**Checking it.** The tests compare with trying every choice for 300 random lists of up to 12 items, and use the list of all 78,498 primes below 10⁶ (812,839,219), the numbers 1 to 100,000 (9,592 primes, 272,561,650), 100,000 copies of 2 and 100,000 copies of 10⁶ (none are prime).

**Complexity.** O(M log log M + n + log k). Mistakes to avoid: computing `2 ** k` exactly, forgetting to take away the empty choice, and counting equal values in different places as one.''',
    hints=[
        r'''Find the answer for [5, 9, 4, 13, 8, 2] by hand: which items are primes, and which choices among them are allowed?''',
        r'''Only the prime items can be chosen, and each one is either in or out, except that all out is not allowed. If there are k prime items, how many choices are there?''',
        r'''Count `k` with a sieve table up to the biggest item, then return `(pow(2, k, 10**9 + 7) - 1) % (10**9 + 7)`.''',
    ],
),
]
