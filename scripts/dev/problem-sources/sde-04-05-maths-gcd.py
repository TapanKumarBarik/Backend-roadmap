# SDE Program, track 04, lecture 35 (Maths: GCD). The problem map sets eight problems for this lecture's day (Day 36): seven coding problems, all built here from the map's one-line descriptions,
# and GCD_CMPL, a question about the cost of Euclid's algorithm that the lecture's quiz set asks. The problems: Euclid's algorithm, the gcd left after deleting one item (prefix and suffix gcd), the last
# player's health in Pubg (the gcd of all, checked by trying every attack order on small lists), the gcd of a range of numbers (1 unless it is one number), the largest divisor of A that is coprime
# to B, the numbers up to A divisible by both B and C (the lcm), and restoring the hidden numbers from the table of all their pairwise gcds.
# Every answer is checked against a slow version that tries everything on small inputs; the big inputs have answers that are worked out another way.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-04-05-maths-gcd.py
LECTURE = 'sde-program/04-advanced-dsa-1/05-maths-gcd/README.md'

PROBLEMS = [
P(
    slug='greatest-common-divisor', title='Greatest Common Divisor', topic='math-and-bits', difficulty='intermediate', module=LECTURE,
    description='Find the greatest common divisor of two numbers with Euclid\'s algorithm: replace (a, b) by (b, a % b) until the second number is 0.',
    related=[
        {'slug': 'least-common-multiple', 'why': 'The lcm is the product divided by this gcd.'},
        {'slug': 'a-b-and-modulo', 'why': 'Another problem that asks what the remainders of two numbers say.'},
        {'slug': 'prime-modulo-inverse', 'why': 'A division that needs a gcd of 1 with the modulus.'},
    ],
    statement=r'''Write `greatest_common_divisor(a, b)`. Return the **greatest common divisor** of `a` and `b`: the largest whole number that divides both.

- `0 <= a, b <= 10**18`, and `a` and `b` are not both 0.
- `gcd(a, 0)` is `a`, because every number divides 0.
- Trying every number from `min(a, b)` down to 1 can take 10¹⁸ steps. Use Euclid's algorithm: the pair `(a, b)` has the same common divisors as `(b, a % b)`.
- The tests include the slowest case for Euclid's algorithm (neighbours in the Fibonacci numbers) and thousands of large pairs.

**Examples**

```python
greatest_common_divisor(12, 18)     # 6
greatest_common_divisor(1071, 462)  # 21
greatest_common_divisor(35, 64)     # 1
greatest_common_divisor(0, 7)       # 7
```''',
    starter=r'''def greatest_common_divisor(a, b):
    """The largest whole number that divides both a and b."""
    ...''',
    tests=r'''import math
assert greatest_common_divisor(12, 18) == 6
assert greatest_common_divisor(1071, 462) == 21
assert greatest_common_divisor(35, 64) == 1
assert greatest_common_divisor(0, 7) == 7, "gcd(0, x) is x"
assert greatest_common_divisor(7, 0) == 7, "gcd(x, 0) is x"
assert greatest_common_divisor(5, 5) == 5
assert greatest_common_divisor(1, 10**18) == 1
assert greatest_common_divisor(10**18, 10**18 - 1) == 1, "neighbours share nothing"
assert greatest_common_divisor(10**18, 10**9) == 10**9, "one divides the other"
assert greatest_common_divisor(2**59, 2**40) == 2**40
assert greatest_common_divisor(100, 75) == 25
assert greatest_common_divisor(21, 6) == 3
assert greatest_common_divisor(6, 21) == 3, "the order does not matter"
assert greatest_common_divisor(1134903170, 701408733) == 1, "neighbours in the Fibonacci numbers: 43 divisions"
assert greatest_common_divisor(10**18, 0) == 10**18
assert greatest_common_divisor(2 * 3 * 5 * 7 * 11 * 13, 2 * 3 * 17 * 19) == 6

for a in range(0, 61):
    for b in range(0, 61):
        if a or b:
            assert greatest_common_divisor(a, b) == math.gcd(a, b), f"{a}, {b}"

# a pair of consecutive Fibonacci numbers is the worst case: gcd 1, the most divisions
fa, fb = 1, 2
for _ in range(80):
    assert greatest_common_divisor(fb, fa) == 1, f"{fb}, {fa}"
    assert greatest_common_divisor(fa, fb) == 1, f"{fa}, {fb}"
    fa, fb = fb, fa + fb

seed = 6
for _ in range(3000):
    seed = (seed * 75 + 74) % 65537
    g = 1 + seed % 1000
    seed = (seed * 75 + 74) % 65537
    x = 1 + seed * 15213 % 10**9
    seed = (seed * 75 + 74) % 65537
    y = 1 + seed * 15217 % 10**9
    assert greatest_common_divisor(g * x, g * y) == g * math.gcd(x, y), f"{g * x}, {g * y}"''',
    solution=r'''def greatest_common_divisor(a, b):
    while b:
        a, b = b, a % b
    return a''',
    explanation=r'''**The idea.** A number that divides `a` and `b` also divides `a - b`, and a number that divides `b` and `a - b` also divides `a`. So the pairs `(a, b)` and `(a - b, b)` have **exactly the same common divisors**, and the same gcd. Taking `b` away again and again is one division: it leaves `a % b`. So replace `(a, b)` by `(b, a % b)`, and stop when the second number is 0, because `gcd(a, 0) = a`.

**Why it is fast.** The remainder `a % b` is always less than `a / 2`, so after two divisions both numbers have at least halved: at most about `2 * log2(min(a, b))` divisions, about 120 for numbers near `10**18`. The slowest inputs are neighbours in the Fibonacci numbers, which the tests include; by Lamé's theorem the number of divisions never exceeds five times the number of decimal digits of the smaller number.

**Zero is safe.** `gcd(0, 7)`: the first division swaps the pair into `(7, 0)`, and the loop stops. `gcd(7, 0)` stops at once.

**Checking it.** The tests compare with `math.gcd` for every pair from 0 to 60, check the Fibonacci pairs, and for 3,000 random pairs check `gcd(g*x, g*y) = g * gcd(x, y)`.

**Complexity.** O(log min(a, b)) time, O(1) memory. Mistakes to avoid: returning `b` (it is 0 at the end), stopping when the remainder is 1, and subtracting one step at a time.''',
    hints=[
        r'''Find `gcd(12, 18)` by hand. Which numbers divide both? Now think about `gcd(10**18, 10**18 - 1)`: how many numbers would the search try?''',
        r'''A number that divides `a` and `b` also divides `a - b`. So the pair `(a, b)` and the pair `(a - b, b)` have the same common divisors. How many subtractions of `b` can you do in a row, and what does that leave?''',
        r'''Many subtractions of `b` are one division: they leave `a % b`. Replace `(a, b)` by `(b, a % b)` until `b` is 0, and return `a`.''',
    ],
),
P(
    slug='delete-one', title='Delete one', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Delete exactly one item so that the gcd of the items left is as large as possible, with the gcd of every prefix and every suffix.',
    related=[
        {'slug': 'equilibrium-index', 'why': 'Another answer built from what is before and what is after an item.'},
        {'slug': 'greatest-common-divisor', 'why': 'The gcd that the two arrays carry.'},
        {'slug': 'range-sum-queries', 'why': 'Another use of a prefix array.'},
    ],
    statement=r'''Write `best_gcd_after_delete(a)`. `a` is a list of positive whole numbers with **at least two** items. Delete **exactly one** item. Return the largest possible gcd of the items that are left.

- `2 <= len(a) <= 10**5` and `1 <= a[i] <= 10**9`.
- Trying every deletion and taking the gcd of all the others is about `len(a) ** 2` gcds, 10¹⁰ for the largest input. The gcd of everything except `a[i]` is the gcd of the part **before** `i` and the part **after** `i`.
- An empty part has the gcd 0, and `gcd(0, x)` is `x`.

**Examples**

```python
best_gcd_after_delete([24, 36, 12, 18])   # 12   (delete 18)
best_gcd_after_delete([12, 18])           # 18   (delete 12)
best_gcd_after_delete([7, 7, 7])          # 7
best_gcd_after_delete([6, 10, 15])        # 5    (delete 6)
```''',
    starter=r'''def best_gcd_after_delete(a):
    """The largest gcd of the items left after deleting exactly one item."""
    ...''',
    tests=r'''from math import gcd
from functools import reduce
assert best_gcd_after_delete([24, 36, 12, 18]) == 12
assert best_gcd_after_delete([12, 18]) == 18, "one item is left"
assert best_gcd_after_delete([7, 7, 7]) == 7
assert best_gcd_after_delete([6, 10, 15]) == 5
assert best_gcd_after_delete([100, 3, 200, 300]) == 100, "the odd one out is the second item"
assert best_gcd_after_delete([5, 10]) == 10
assert best_gcd_after_delete([1, 1]) == 1
assert best_gcd_after_delete([10, 20, 35, 40]) == 10, "the odd one out is inside"
assert best_gcd_after_delete([35, 10, 20, 40]) == 10, "the odd one out is first"
assert best_gcd_after_delete([10, 20, 40, 35]) == 10, "the odd one out is last"
assert best_gcd_after_delete([2, 3]) == 3
assert best_gcd_after_delete([18, 30, 45]) == 15

def slow(a):
    best = 0
    for i in range(len(a)):
        best = max(best, reduce(gcd, a[:i] + a[i + 1:], 0))
    return best

seed = 3
for _ in range(600):
    seed = (seed * 75 + 74) % 65537
    n = 2 + seed % 7
    items = []
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        items.append(1 + seed % 60)
    assert best_gcd_after_delete(items) == slow(items), f"{items}"

n = 100000
rest = [60 * k for k in range(1, n)]
for at in (0, 1, n // 2, n - 2, n - 1):
    items = rest[:at] + [7] + rest[at:]
    assert len(items) == n
    assert best_gcd_after_delete(items) == 60, f"the odd one out is at {at}"
assert best_gcd_after_delete([10**9] * n) == 10**9, "all equal, large"
assert best_gcd_after_delete([6 * k for k in range(1, n + 1)]) == 6, "no odd one out: every deletion leaves a gcd of 6"''',
    solution=r'''from math import gcd

def best_gcd_after_delete(a):
    n = len(a)
    prefix = [0] * (n + 1)
    suffix = [0] * (n + 1)
    for i in range(n):
        prefix[i + 1] = gcd(prefix[i], a[i])
    for i in range(n - 1, -1, -1):
        suffix[i] = gcd(suffix[i + 1], a[i])
    return max(gcd(prefix[i], suffix[i + 1]) for i in range(n))''',
    explanation=r'''**The idea.** Deleting `a[i]` leaves the part before it and the part after it, and the gcd of the two parts together is `gcd(gcd of the part before, gcd of the part after)`. Trying every deletion and folding the gcd over all the others costs `n - 1` gcds per deletion, `n * (n - 1)` in all: 10¹⁰ for `n = 100,000`.

**Two arrays.** `prefix[i]` is the gcd of `a[0 .. i - 1]` and `suffix[i]` is the gcd of `a[i .. n - 1]`, each built in one pass with `gcd(0, x) = x`, so an empty part is just 0 and the first and last item need no special case. Deleting `a[i]` leaves `gcd(prefix[i], suffix[i + 1])`: the `+ 1` leaves `a[i]` out. The answer is the largest of these.

**Checking it.** The tests compare with trying every deletion for 600 random lists, check the odd one out at the start, inside and at the end, and use lists of 100,000 items where the best deletion is known: a list of multiples of 60 with one 7 gives 60, and `6, 12, 18, ...` gives 6 (every deletion leaves the 12 and the 18, or the 6).

**Complexity.** O(n log max(a)) time, O(n) memory. Mistakes to avoid: `suffix[i]` instead of `suffix[i + 1]` (that keeps `a[i]` in), starting a gcd from 1, and rebuilding the gcd of the others for every deletion.''',
    hints=[
        r'''Take `[24, 36, 12, 18]` and delete each item in turn: what is the gcd of the others? Which deletion is best? How many gcds does that cost for 100,000 items?''',
        r'''The gcd of everything except `a[i]` is the gcd of the items before `i` and the items after `i`. Could you know those two numbers for every `i` after one pass from each end?''',
        r'''`prefix[i + 1] = gcd(prefix[i], a[i])` from the left, `suffix[i] = gcd(suffix[i + 1], a[i])` from the right, both starting from 0. Deleting `a[i]` leaves `gcd(prefix[i], suffix[i + 1])`. Take the largest.''',
    ],
),
P(
    slug='pubg', title='Pubg', topic='math-and-bits', difficulty='intermediate', module=LECTURE,
    description='Players attack each other and reduce the health of the one hit by the attacker\'s health; the smallest health the last player can have is the gcd of all the healths.',
    related=[
        {'slug': 'greatest-common-divisor', 'why': 'The gcd that the attacks reach.'},
        {'slug': 'delete-one', 'why': 'Another problem about the gcd of a list.'},
        {'slug': 'a-b-and-modulo', 'why': 'Another problem that comes down to a difference.'},
    ],
    statement=r'''Write `last_health(health)`. `health` is a list of the healths of `n` players, each a whole number above 0.

In one attack, a player of health `x` attacks another player of health `y`: the health of the attacked player becomes `y - x`, and a player whose health is **0 or below** is out. The attacks come in any order that the players choose, until **one player is left**. Return the **smallest** health that the last player can have.

- `1 <= len(health) <= 10**5` and `1 <= health[i] <= 10**9`.
- A game with one player has no attacks: the answer is that player's health.
- Trying every order of attacks is out of the question. Every health is a multiple of the gcd of all of them, and stays one.

**Examples**

```python
last_health([6, 10, 15])   # 1
last_health([12, 18])      # 6
last_health([7])           # 7
last_health([5, 5, 5])     # 5
```''',
    starter=r'''def last_health(health):
    """The smallest health the last player can have."""
    ...''',
    tests=r'''from math import gcd
from functools import reduce, lru_cache
from itertools import product
assert last_health([6, 10, 15]) == 1
assert last_health([12, 18]) == 6
assert last_health([7]) == 7, "one player, no attack"
assert last_health([5, 5, 5]) == 5
assert last_health([9, 6, 12]) == 3
assert last_health([12, 20, 28]) == 4
assert last_health([10**9, 1, 1]) == 1
assert last_health([10**9, 10**9]) == 10**9
assert last_health([2, 3]) == 1
assert last_health([4, 6]) == 2
assert last_health([30, 42, 70, 105]) == 1, "pairs share a factor, all four share none"

@lru_cache(None)
def play(state):
    # the least health that the last player can end with, trying every attack
    if len(state) == 1:
        return state[0]
    best = None
    for i in range(len(state)):
        for j in range(len(state)):
            if i != j:
                left = list(state)
                hurt = left[j] - left[i]
                if hurt > 0:
                    left[j] = hurt
                else:
                    del left[j]
                result = play(tuple(sorted(left)))
                best = result if best is None else min(best, result)
    return best

for n in (1, 2, 3):
    for items in product(range(1, 9), repeat=n):
        assert last_health(list(items)) == play(tuple(sorted(items))), f"{items}"

seed = 3
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    items = []
    for _ in range(1 + seed % 7):
        seed = (seed * 75 + 74) % 65537
        items.append(1 + seed % 90)
    assert last_health(items) == reduce(gcd, items), f"{items}"

n = 100000
assert last_health([17 * k for k in range(1, n + 1)]) == 17, "100,000 multiples of 17"
assert last_health([10**9 - k for k in range(n)]) == 1, "neighbours in the list"
assert last_health([10**9] * n) == 10**9''',
    solution=r'''from math import gcd

def last_health(health):
    g = 0
    for h in health:
        g = gcd(g, h)
    return g''',
    explanation=r'''**The idea.** Let `g` be the gcd of all the healths. Every health starts as a multiple of `g`, and taking a multiple of `g` away from a multiple of `g` leaves a multiple of `g`. So no living player can ever have less than `g`: the last player has at least `g`. And `g` can be reached: let the weakest player hit the strongest again and again, which is **Euclid's subtraction** on the whole list, and the healths end equal to `g`.

**The answer is a fold.** The gcd of a list is `gcd(gcd(a, b), c)` and so on, in any order, starting from 0 because `gcd(0, x) = x`. One pass of `n - 1` gcds, each O(log).

**Checking it.** The tests try **every order of attacks** for every list of up to three players with healths from 1 to 8 (a search over the whole game), and compare it with the gcd; they also compare with `functools.reduce(gcd, ...)` for 500 random lists, and use lists of 100,000 players with known answers.

**Complexity.** O(n log max(health)) time, O(1) memory. Mistakes to avoid: starting the fold from 1 (every gcd is then 1), skipping the first item, and simulating the attacks one subtraction at a time: `[10**9, 1, 1]` would take a billion.''',
    hints=[
        r'''Try `[6, 10, 15]`: let the weakest player hit the strongest again and again. What do the healths become? Could the last player ever end with a number that is not a multiple of the gcd of the starting healths?''',
        r'''Taking a multiple of `g` away from a multiple of `g` leaves a multiple of `g`. So the last player can never go below the gcd of all the healths, and Euclid's subtractions reach it.''',
        r'''Fold the gcd over the list, starting from 0: `g = gcd(g, h)` for every `h`. Return `g`.''',
    ],
),
P(
    slug='enumerating-gcd', title='Enumerating GCD', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Find the largest number that divides every number of the range from A to B: 1 when the range has two or more numbers, since neighbours share nothing.',
    related=[
        {'slug': 'greatest-common-divisor', 'why': 'The gcd of one pair, which a range builds on.'},
        {'slug': 'pubg', 'why': 'The gcd of a whole list.'},
        {'slug': 'a-b-and-modulo', 'why': 'Another answer that comes from a difference.'},
    ],
    statement=r'''Write `range_gcd(a, b)`. Return the **largest whole number that divides every number** from `a` to `b`, both included.

- `1 <= a <= b <= 10**18`.
- The range can hold 10¹⁸ numbers, so do not visit them.
- Two neighbours `n` and `n + 1` have no common divisor but 1, because a number that divides both divides their difference.

**Examples**

```python
range_gcd(6, 9)      # 1     (6, 7, 8 and 9 have nothing in common)
range_gcd(5, 5)      # 5     (one number)
range_gcd(100, 101)  # 1
range_gcd(12, 18)    # 1
```''',
    starter=r'''def range_gcd(a, b):
    """The largest whole number that divides every number from a to b."""
    ...''',
    tests=r'''from math import gcd
assert range_gcd(6, 9) == 1
assert range_gcd(5, 5) == 5
assert range_gcd(100, 101) == 1
assert range_gcd(12, 18) == 1
assert range_gcd(1, 1) == 1
assert range_gcd(1, 10**18) == 1
assert range_gcd(10**18, 10**18) == 10**18, "one number: itself"
assert range_gcd(10**18 - 1, 10**18) == 1
assert range_gcd(7, 7) == 7
assert range_gcd(8, 16) == 1, "8 divides 16, but not 9 to 15"
assert range_gcd(2, 3) == 1
assert range_gcd(1000000007, 1000000007) == 1000000007

def slow(a, b):
    g = 0
    for x in range(a, b + 1):
        g = gcd(g, x)
    return g

for a in range(1, 81):
    for b in range(a, 81):
        assert range_gcd(a, b) == slow(a, b), f"{a}, {b}"

seed = 5
for _ in range(2000):
    seed = (seed * 75 + 74) % 65537
    a = 1 + (seed * 15213 * 10**9 + seed * 7) % 10**18
    seed = (seed * 75 + 74) % 65537
    b = a + seed % 3
    assert range_gcd(a, b) == (a if a == b else 1), f"{a}, {b}"''',
    solution=r'''def range_gcd(a, b):
    if a == b:
        return a
    return 1''',
    explanation=r'''**The idea.** Folding the gcd over the whole range would visit up to 10¹⁸ numbers. But two neighbours `n` and `n + 1` have no common divisor but 1: a number that divides both divides their difference, which is 1. A range of two or more numbers contains two neighbours, so a number that divides the whole range divides 1, and the answer is **1**. A range of one number is that number.

**No loop.** The whole program is one comparison: `a == b` returns `a`, everything else returns 1.

**Checking it.** The tests compare with folding the gcd over the range for every range inside 1 to 80, and use huge ranges, the single numbers `1`, `7`, `10**9 + 7` and `10**18`, and 2,000 random neighbours and near-neighbours near `10**18`.

**Complexity.** O(1). Mistakes to avoid: looping over the range, answering 1 for a range of one number, and taking `gcd(a, b)` of the two ends (for 6 and 9 that is 3, but 7 is in the range).''',
    hints=[
        r'''Find the answer for the range 6 to 9 by hand. A number that divides all four numbers must divide 6 and 7. What can it be?''',
        r'''Two neighbours `n` and `n + 1` share nothing but 1: a common divisor divides their difference, 1. What does that say about any range with two or more numbers?''',
        r'''If `a == b` the answer is `a`. Otherwise it is 1. No loop is needed.''',
    ],
),
P(
    slug='largest-coprime-divisor', title='Largest Coprime Divisor', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Find the largest divisor X of A that is coprime to B, by dividing A by gcd(A, B) until the gcd is 1.',
    related=[
        {'slug': 'greatest-common-divisor', 'why': 'The gcd that each round divides out.'},
        {'slug': 'least-common-multiple', 'why': 'Another problem built on the gcd.'},
        {'slug': 'a-b-and-modulo', 'why': 'Another problem about two numbers and what they share.'},
    ],
    statement=r'''Write `largest_coprime_divisor(a, b)`. Return the **largest divisor `x` of `a`** such that `gcd(x, b) == 1`, that is, such that `x` and `b` share no common divisor but 1.

- `1 <= a, b <= 10**18`.
- 1 always qualifies, because 1 divides `a` and `gcd(1, b) = 1`.
- Trying the numbers from `a` down to 1 can take 10¹⁸ steps. A prime that `a` and `b` share must be taken out of `a` completely, and `gcd(a, b)` holds some of it.

**Examples**

```python
largest_coprime_divisor(20, 6)      # 5    (20 = 4 * 5, and 6 shares the 2)
largest_coprime_divisor(12, 18)     # 1
largest_coprime_divisor(30, 7)      # 30
largest_coprime_divisor(96, 2)      # 3
```''',
    starter=r'''def largest_coprime_divisor(a, b):
    """The largest divisor of a that shares no common divisor but 1 with b."""
    ...''',
    tests=r'''from math import gcd
assert largest_coprime_divisor(20, 6) == 5
assert largest_coprime_divisor(12, 18) == 1
assert largest_coprime_divisor(30, 7) == 30
assert largest_coprime_divisor(96, 2) == 3, "five rounds: the 2 comes out one at a time"
assert largest_coprime_divisor(100, 10) == 1
assert largest_coprime_divisor(49, 7) == 1
assert largest_coprime_divisor(36, 5) == 36
assert largest_coprime_divisor(360, 14) == 45
assert largest_coprime_divisor(1, 1) == 1
assert largest_coprime_divisor(1, 10**18) == 1
assert largest_coprime_divisor(10**18, 1) == 10**18, "nothing is shared with 1"
assert largest_coprime_divisor(10**18, 10**9 + 7) == 10**18, "a prime that does not divide a"
assert largest_coprime_divisor(10**18, 10) == 1
assert largest_coprime_divisor(2**59, 2) == 1, "fifty-nine rounds"
assert largest_coprime_divisor(2**59, 3) == 2**59
assert largest_coprime_divisor(2**30 * 3**10, 6) == 1
assert largest_coprime_divisor(2**30 * 7**5, 2) == 7**5
assert largest_coprime_divisor(7 * 11 * 13 * 2**4, 7 * 11) == 13 * 2**4

def slow(a, b):
    for x in range(a, 0, -1):
        if a % x == 0 and gcd(x, b) == 1:
            return x

for a in range(1, 151):
    for b in range(1, 151):
        assert largest_coprime_divisor(a, b) == slow(a, b), f"{a}, {b}"

seed = 7
for _ in range(2000):
    seed = (seed * 75 + 74) % 65537
    c = 1 + seed % 1000
    seed = (seed * 75 + 74) % 65537
    a = c * c * (1 + seed * 15213 * 10**7 % 10**12)
    seed = (seed * 75 + 74) % 65537
    b = c * (1 + seed * 15217 * 10**7 % 10**12)
    x = largest_coprime_divisor(a, b)
    assert a % x == 0 and gcd(x, b) == 1, f"{a}, {b}: x must divide a and share nothing with b"
    assert pow(b, 64, a // x) == 0, f"{a}, {b}: what is left of a must only have primes that b has"''',
    solution=r'''from math import gcd

def largest_coprime_divisor(a, b):
    g = gcd(a, b)
    while g != 1:
        a //= g
        g = gcd(a, b)
    return a''',
    explanation=r'''**The idea.** `x` is a divisor of `a` with **no prime in common with `b`**, and the largest one keeps every prime of `a` that `b` does not have, with its full power, and drops every prime that `b` has. So take out of `a` every prime that `b` has.

**Divide until the gcd is 1.** `g = gcd(a, b)` holds some of the shared primes, so divide `a` by `g`. But a prime that is in `a` more times than in `b` is not gone yet, so take the gcd again, and repeat until `gcd(a, b) = 1`: what is left of `a` is the answer. Each round divides `a` by at least 2, so there are at most about 60 rounds for `a` up to `10**18`, each costing one gcd.

**Checking it.** The tests compare with trying every `x` from `a` down to 1 for every `a` and `b` from 1 to 150, check `a % x == 0` and `gcd(x, b) == 1` for 2,000 random pairs near `10**18`, and use `2**59` with 2 (59 rounds), a prime that does not divide `a`, and numbers with known prime factors.

**Complexity.** O(log² a) time, O(1) memory. Mistakes to avoid: dividing by the gcd once, dividing `b` instead of `a`, and searching from `a` down.''',
    hints=[
        r'''Find the answer for `a = 20` and `b = 6` by hand: write the divisors of 20, and keep the ones that share nothing with 6.''',
        r'''The answer keeps the primes of `a` that `b` does not have, and loses the primes that `b` has. How does `gcd(a, b)` show the shared primes?''',
        r'''Divide `a` by `g = gcd(a, b)`, then take the gcd again, and repeat until it is 1 (a prime may need several rounds: `a = 96`, `b = 2`). Return `a`.''',
    ],
),
P(
    slug='divisor-game', title='Divisor game', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Count the numbers from 1 to A that are divisible by both B and C: they are the multiples of the lcm, A // lcm(B, C) of them.',
    related=[
        {'slug': 'least-common-multiple', 'why': 'The lcm that the count is divided by.'},
        {'slug': 'greatest-common-divisor', 'why': 'The gcd that the lcm comes from.'},
        {'slug': 'a-b-and-modulo', 'why': 'Another problem about divisibility of large numbers.'},
    ],
    statement=r'''Write `divisor_game(a, b, c)`. Return how many whole numbers from 1 to `a` (both included) are divisible by **both** `b` and `c`.

- `1 <= a <= 10**18` and `1 <= b, c <= 10**9`.
- Testing every number takes `a` steps, 10¹⁸ for the largest input. A number is divisible by both `b` and `c` exactly when it is divisible by their **least common multiple**, which is `b // gcd(b, c) * c`.

**Examples**

```python
divisor_game(20, 2, 3)      # 3    (6, 12 and 18)
divisor_game(100, 4, 6)     # 8    (12, 24, ..., 96)
divisor_game(10, 7, 7)      # 1    (just 7)
divisor_game(30, 4, 5)      # 1    (just 20)
```''',
    starter=r'''def divisor_game(a, b, c):
    """How many numbers from 1 to a are divisible by both b and c."""
    ...''',
    tests=r'''from math import gcd
assert divisor_game(20, 2, 3) == 3
assert divisor_game(100, 4, 6) == 8
assert divisor_game(10, 7, 7) == 1
assert divisor_game(30, 4, 5) == 1
assert divisor_game(5, 6, 1) == 0, "the lcm is 6, which is more than 5"
assert divisor_game(1, 1, 1) == 1
assert divisor_game(10**18, 1, 1) == 10**18
assert divisor_game(10**18, 10**6 + 3, 10**6) == 999997
assert divisor_game(10**18, 10**9, 10**9 - 1) == 10**18 // (10**9 * (10**9 - 1)), "the lcm is the product here"
assert divisor_game(10**18, 10**9, 10**9) == 10**9
assert divisor_game(1000, 6, 10) == 33
assert divisor_game(100, 4, 100) == 1
assert divisor_game(10**9, 2**20, 2**10) == 10**9 // 2**20

def slow(a, b, c):
    return sum(1 for x in range(1, a + 1) if x % b == 0 and x % c == 0)

for a in (1, 2, 12, 60, 97, 360):
    for b in range(1, 25):
        for c in range(1, 25):
            assert divisor_game(a, b, c) == slow(a, b, c), f"{a}, {b}, {c}"

seed = 9
for _ in range(2000):
    seed = (seed * 75 + 74) % 65537
    b = 1 + seed * 15213 % 10**9
    seed = (seed * 75 + 74) % 65537
    c = 1 + seed * 15217 % 10**9
    seed = (seed * 75 + 74) % 65537
    a = seed * 14983 * 10**9 + seed
    lcm = b * c // gcd(b, c)
    assert divisor_game(a, b, c) == a // lcm, f"{a}, {b}, {c}"''',
    solution=r'''from math import gcd

def divisor_game(a, b, c):
    lcm = b // gcd(b, c) * c
    return a // lcm''',
    explanation=r'''**The idea.** A number is divisible by both `b` and `c` exactly when it is divisible by their **least common multiple**, the smallest positive number that both divide. Write `b = g * p` and `c = g * q`, where `g` is their gcd, so that `p` and `q` are coprime: the lcm is `g * p * q`, which is `b // g * c`, and `gcd * lcm = b * c`. The multiples of the lcm up to `a` are `a // lcm` in count.

**Divide first.** `b * c` for numbers near `10**9` is near `10**18`; in a language with 64-bit integers it fits, and with larger inputs it overflows before the division. `b // gcd(b, c) * c` never makes a number larger than the lcm itself.

**Checking it.** The tests compare with testing every number for `a` in 1, 2, 12, 60, 97 and 360 and every `b` and `c` below 25, use the lcm that is the product (`10**9` and `10**9 - 1`) and the one that is smaller (the same number twice, or a number and its multiple), and check 2,000 random cases at `10**18` against the product divided by the gcd.

**Complexity.** O(log min(b, c)) time. Mistakes to avoid: using `b * c` instead of the lcm (4 and 6 count only 4 numbers up to 100, and miss 12, 36, 60 and 84), multiplying before dividing, and using the count of `a // b + a // c` (that counts numbers divisible by **either**).''',
    hints=[
        r'''Count the numbers from 1 to 20 that are divisible by both 2 and 3 by hand. What do they have in common?''',
        r'''A number divisible by both `b` and `c` is a multiple of their least common multiple. How many multiples of `m` are there from 1 to `a`?''',
        r'''`lcm = b // gcd(b, c) * c` (divide first), and the answer is `a // lcm`.''',
    ],
),
P(
    slug='all-gcd-pair', title='All GCD Pair', topic='math-and-bits', difficulty='intermediate', module=LECTURE,
    description='Given the table of the gcd of every pair of an unknown list of numbers, in any order, find the numbers: the biggest value is one of them, and the gcds it explains are crossed out.',
    related=[
        {'slug': 'greatest-common-divisor', 'why': 'The gcd that fills the table.'},
        {'slug': 'pubg', 'why': 'Another problem about the gcd of a list.'},
        {'slug': 'delete-one', 'why': 'Another problem where gcds of the other items are carried.'},
    ],
    statement=r'''Write `restore_numbers(table)`. `n` positive whole numbers are hidden. `table` is a list of `n * n` values: the gcd of **every** pair `(i, j)` of the hidden numbers, for all `n * n` pairs, **each number with itself included**, in **any order**. The table always comes from some list of numbers.

Return the hidden numbers as a list, **from smallest to largest** (the same number can be hidden twice).

- `1 <= n <= 400`, so the table has up to 160,000 values, and every hidden number is at most `10**9`.
- Trying every choice of `n` numbers is out of the question for `n` of 20 or more.
- `gcd(x, x) = x`, so every hidden number is in the table, and a gcd is never bigger than the numbers it comes from.

**Examples**

```python
restore_numbers([3, 3, 1, 3, 6, 2, 1, 2, 4])   # [3, 4, 6]
restore_numbers([4, 2, 2, 6])                  # [4, 6]
restore_numbers([5])                           # [5]
restore_numbers([6, 6, 6, 6, 6, 6, 6, 6, 6])   # [6, 6, 6]
```''',
    starter=r'''def restore_numbers(table):
    """The hidden numbers, smallest first, from the table of all their pairwise gcds."""
    ...''',
    tests=r'''from math import gcd
assert restore_numbers([3, 3, 1, 3, 6, 2, 1, 2, 4]) == [3, 4, 6]
assert restore_numbers([4, 2, 2, 6]) == [4, 6]
assert restore_numbers([5]) == [5]
assert restore_numbers([6] * 9) == [6, 6, 6], "the same number three times"
assert restore_numbers([2, 2, 2, 2, 2, 2, 2, 4, 6]) == [2, 4, 6]
assert restore_numbers([1, 1, 1, 1]) == [1, 1]
assert restore_numbers([2, 1, 1, 3]) == [2, 3]

def table_of(numbers):
    return [gcd(x, y) for x in numbers for y in numbers]

def mix(values, seed):
    values = list(values)
    for i in range(len(values) - 1, 0, -1):
        seed = (seed * 75 + 74) % 65537
        j = seed % (i + 1)
        values[i], values[j] = values[j], values[i]
    return values

for numbers in ([2, 12, 18], [12, 18, 2], [6, 10, 3], [1, 1, 8], [8, 8, 4, 2], [30, 42, 70, 105], [9, 6, 4]):
    assert restore_numbers(mix(table_of(numbers), 3)) == sorted(numbers), f"{numbers}"

seed = 3
for t in range(400):
    seed = (seed * 75 + 74) % 65537
    n = 1 + seed % 7
    numbers = []
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        numbers.append(1 + seed % 40)
    assert restore_numbers(mix(table_of(numbers), t + 1)) == sorted(numbers), f"{numbers}"

seed = 11
for n in (50, 120, 400):
    numbers = []
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        numbers.append(1 + (seed * 15213 * (1 + seed % 29)) % 10**9)
    assert restore_numbers(mix(table_of(numbers), n)) == sorted(numbers), f"n = {n}"
numbers = [2**k for k in range(1, 30)] + [3**k for k in range(1, 18)]
assert restore_numbers(mix(table_of(numbers), 5)) == sorted(numbers), "powers of 2 and 3"
assert restore_numbers([7] * 160000) == [7] * 400, "400 equal numbers"''',
    solution=r'''from collections import Counter
from math import gcd, isqrt

def restore_numbers(table):
    n = isqrt(len(table))
    left = Counter(table)
    order = sorted(left, reverse=True)
    found = []
    at = 0
    for _ in range(n):
        while left[order[at]] == 0:
            at += 1
        v = order[at]
        left[v] -= 1
        for y in found:
            left[gcd(v, y)] -= 2
        found.append(v)
    return sorted(found)''',
    explanation=r'''**The idea.** The biggest value in the table is one of the hidden numbers: `gcd(x, x) = x` puts every hidden number in the table, and a gcd is never bigger than the numbers it comes from. Take it. Then **cross out what it explains**: its own entry once, and `gcd(new, earlier)` **twice** for each number taken before, because the table holds both `(i, j)` and `(j, i)`.

**Why the next biggest is next.** What is left is the table of the numbers not taken yet, plus the gcds that involve at least one of them. Every value left is a gcd that involves a number not taken, so it is not bigger than that number; and the biggest number not taken is itself in the table. So the biggest value left is the biggest number not taken.

**Fast enough.** The counts of the table are kept in a `Counter`, and the biggest value left only moves down, so one pointer over the sorted different values is enough. The work is `n * (n - 1) / 2` gcds in all, plus sorting the table.

**Checking it.** The tests restore 400 random lists of up to 7 numbers from a shuffled table, the cases where a crossed-out gcd is bigger than the next number (`[2, 12, 18]`), lists with repeats and with one number dividing another, and lists of 50, 120 and 400 numbers near `10**9`, comparing with the numbers we hid.

**Complexity.** O(n² log) time, O(n²) memory for the counts. Mistakes to avoid: crossing out `gcd(new, earlier)` once, forgetting the number's own entry, and taking the biggest value of the whole table every time.''',
    hints=[
        r'''Take the table `[3, 3, 1, 3, 6, 2, 1, 2, 4]` by hand. Which value must be one of the hidden numbers, and why? (Think about `gcd(x, x)`.)''',
        r'''After you take the biggest value, which entries of the table does it explain? Its own entry, and its gcd with each number taken before: how many times does each appear?''',
        r'''Keep a `Counter` of the table. Repeat `n` times: take the biggest value with a count above 0, subtract 1 from its count, and for each number taken before subtract 2 from the count of `gcd(new, earlier)`. Return the numbers sorted.''',
    ],
),
]
