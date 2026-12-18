# SDE Program, track 05, lecture 46 (Binary Search 2). The problem map sets seven coding problems for this lecture's day (Day 47). Two are on the site already: Square Root of Integer
# (integer-square-root) and Rotated Sorted Array Search (search-in-rotated-sorted-array). Five are built here from the map's one-line descriptions: Special Integer (the longest window length
# under a limit), Ath Magical Number (the A-th number divisible by B or C, with an LCM), KthPrice (the K-th smallest value of a list that must not change), Matrix Median (the median of a matrix
# with sorted rows) and Search in Bitonic Array! (a target in a list that rises and then falls). Every answer is checked against a slow version that tries everything on small inputs; the big
# inputs have answers that are worked out another way.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-05-02-binary-search-2.py
LECTURE = 'sde-program/05-advanced-dsa-2/02-binary-search-2/README.md'

PROBLEMS = [
P(
    slug='special-integer', title='Special Integer', topic='binary-search-and-sorting', difficulty='intermediate', module=LECTURE,
    description='Find the longest window length K such that no K neighbours of a list of positive numbers add up to more than a limit B: a longer window always adds up to more, so binary search the length.',
    related=[
        {'slug': 'binary-search', 'why': 'The same halving, over the candidate lengths instead of the places of a list.'},
        {'slug': 'minimum-size-subarray-sum', 'why': 'The shortest window with a sum at least a target, also solved with the positive numbers.'},
        {'slug': 'sorted-insert-position', 'why': 'The loop that finds the first yes of a question that turns from no to yes.'},
    ],
    statement=r'''Write `special_integer(nums, b)`. `nums` is a list of **positive** whole numbers. Return the biggest `K` such that **no** window of `K` neighbouring numbers adds up to **more than** `b`. If even a single number is more than `b`, return `0`.

- `1 <= len(nums) <= 10**5`, each number is between `1` and `10**9`, and `b` is between `0` and `10**14`.
- Do not change `nums`.
- Trying every length takes up to `n * n / 2` windows. Aim for O(n log n).

**Examples**

```python
special_integer([1, 2, 3, 4, 5], 10)   # 2
special_integer([5, 6, 7], 4)          # 0
special_integer([1, 1, 1], 100)        # 3
```''',
    starter=r'''def special_integer(nums, b):
    """The longest K with no window of K items over b."""
    ...''',
    tests=r'''assert special_integer([1, 2, 3, 4, 5], 10) == 2
assert special_integer([5, 6, 7], 4) == 0, "even one number is over the limit"
assert special_integer([1, 1, 1], 100) == 3, "every window is allowed"
assert special_integer([7], 7) == 1
assert special_integer([7], 6) == 0
assert special_integer([1, 2, 3, 4, 5], 15) == 5, "the whole list adds up to exactly 15"
assert special_integer([1, 2, 3, 4, 5], 14) == 4
assert special_integer([4, 1, 1, 1, 4], 6) == 3, "4 + 1 + 1 is 6, 1 + 1 + 4 is 6"
assert special_integer([10**9] * 3, 3 * 10**9 - 1) == 2
assert special_integer([10**9] * 3, 3 * 10**9) == 3


def slow(nums, b):
    best = 0
    for k in range(1, len(nums) + 1):
        if any(sum(nums[i:i + k]) > b for i in range(len(nums) - k + 1)):
            break
        best = k
    return best


seed = 9
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    values = []
    for _ in range(1 + seed % 10):
        seed = (seed * 75 + 74) % 65537
        values.append(1 + seed % 9)
    for b in range(0, 41):
        assert special_integer(values, b) == slow(values, b), f"{values}, {b}"

assert special_integer([1] * 10000, 4321) == 4321, "ones: K is the limit"
assert special_integer([1] * 10000, 10000) == 10000
assert special_integer([1] * 10000, 9999) == 9999
n = 10000
count_up = list(range(1, n + 1))
for b in (5, 10**5, 10**6, 10**7, 6 * 10**7):
    expected = 0
    for k in range(1, n + 1):
        if k * (2 * n - k + 1) // 2 > b:
            break
        expected = k
    assert special_integer(count_up, b) == expected, f"1 .. {n}, B = {b}"''',
    solution=r'''def special_integer(nums, b):
    n = len(nums)
    prefix = [0]
    for x in nums:
        prefix.append(prefix[-1] + x)

    def too_big(k):
        return max(end - start for end, start in zip(prefix[k:], prefix)) > b

    lo, hi = 1, n + 1
    while lo < hi:
        mid = (lo + hi) // 2
        if too_big(mid):
            hi = mid
        else:
            lo = mid + 1
    return lo - 1''',
    explanation=r'''**The idea.** All the numbers are **positive**, so a window of `K + 1` numbers always adds up to more than the window of `K` numbers inside it. If some window of length `K` is over the limit, so is a window of every longer length. So the question "does some window of `K` numbers add up to more than `b`?" answers **no, no, ..., no, yes, yes, ..., yes** as `K` grows from 1, and the answer to the problem is the length **just before the first yes**.

**The loop.** The candidates are the lengths `1 .. n + 1`, where `n + 1` stands for "no length is too long", a yes by definition, so that the answer is `n` in that case. `lo = 1`, `hi = n + 1`, `while lo < hi`: on a yes `hi = mid`, on a no `lo = mid + 1`. The answer is `lo - 1`, which is 0 when even a window of 1 is too big.

**One question.** With prefix sums, `prefix[i]` is the sum of the first `i` numbers, so the window of `k` numbers that ends at place `end` adds up to `prefix[end] - prefix[end - k]`. One pass over the windows gives the biggest, and the question is whether it is over `b`.

**Why positive?** With a negative number a longer window can add up to less, and the answers no longer turn once: the binary search would be wrong. The tests use positive numbers only.

**Checking it.** The tests compare with a slow version that tries every length, for 300 random lists and every limit from 0 to 40, and use lists of 10,000 ones (the answer is the limit) and of the numbers 1 to 10,000, where the biggest window of `K` is the sum of the top `K` numbers.

**Complexity.** About `log2(n)` passes of `n` windows: O(n log n) time and O(n) memory for the prefix sums. Mistakes to avoid: returning `lo` and not `lo - 1`, a `hi` of `n` (a list whose every window is allowed returns `n - 1`), `>=` in place of `>` for the limit, and negative numbers.''',
    hints=[
        r'''For `[1, 2, 3, 4, 5]` and the limit 10, try K = 1, 2, 3 by hand. What happens to the biggest window sum as K grows?''',
        r'''Positive numbers: if a window of K is over the limit, what do you know about a window of K + 1 that contains it? So what shape do the answers to "is some window of K too big?" have?''',
        r'''Binary search the length: `lo = 1`, `hi = n + 1`, `while lo < hi`, `hi = mid` when some window of `mid` numbers is over the limit (use prefix sums), otherwise `lo = mid + 1`. Return `lo - 1`.''',
    ],
),
P(
    slug='ath-magical-number', title='Ath Magical Number', topic='binary-search-and-sorting', difficulty='intermediate', module=LECTURE,
    description='Find the A-th positive number that B or C divides, modulo 10^9 + 7, by binary search on the answer: the count of such numbers up to x is x // B + x // C - x // lcm.',
    related=[
        {'slug': 'integer-square-root', 'why': 'Another binary search on the answer: candidates 0 to n and the question "is x * x bigger than n?".'},
        {'slug': 'count-multiples-in-range', 'why': 'The count of multiples of a number up to a limit, the building block of the question here.'},
        {'slug': 'enumerating-gcd', 'why': 'Another problem that needs the gcd, which gives the least common multiple.'},
    ],
    statement=r'''A number is **magical** if it is divisible by `b` or by `c`. Write `ath_magical_number(a, b, c)`, which returns the `a`-th magical number (counting from 1), **modulo `10**9 + 7`**.

- `1 <= a <= 10**9` and `1 <= b, c <= 40000`. `b` and `c` can be equal.
- Counting up one number at a time takes as many steps as the answer, which can be about `4 * 10**13`. Aim for O(log(a * min(b, c))).

**Examples**

```python
ath_magical_number(5, 2, 3)   # 8
ath_magical_number(1, 2, 3)   # 2
ath_magical_number(4, 2, 2)   # 8
```

The magical numbers for `b = 2` and `c = 3` are 2, 3, 4, 6, 8, 9, 10, 12, ...''',
    starter=r'''def ath_magical_number(a, b, c):
    """The a-th number divisible by b or c, modulo 10**9 + 7."""
    ...''',
    tests=r'''MOD = 10**9 + 7
assert ath_magical_number(5, 2, 3) == 8
assert ath_magical_number(1, 2, 3) == 2
assert ath_magical_number(4, 2, 2) == 8, "b equal to c"
assert ath_magical_number(1, 1, 5) == 1, "every number is divisible by 1"
assert ath_magical_number(3, 1, 1) == 3
assert ath_magical_number(7, 1, 40000) == 7
assert ath_magical_number(6, 2, 3) == 9
assert ath_magical_number(8, 2, 3) == 12


def slow(a, b, c):
    x = 0
    tally = 0
    while tally < a:
        x += 1
        if x % b == 0 or x % c == 0:
            tally += 1
    return x % MOD


seed = 11
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    a = 1 + seed % 60
    seed = (seed * 75 + 74) % 65537
    b = 1 + seed % 12
    seed = (seed * 75 + 74) % 65537
    c = 1 + seed % 12
    assert ath_magical_number(a, b, c) == slow(a, b, c), f"{a}, {b}, {c}"

assert ath_magical_number(100000, 4, 6) == 300000, "one number in three is magical"
assert ath_magical_number(10**9, 40000, 39999) == 20000000000000 % MOD, "the answer is 2 * 10**13, before the modulus"
assert ath_magical_number(10**9, 40000, 40000) == 40000 * 10**9 % MOD
assert ath_magical_number(10**9, 1, 1) == 10**9
assert ath_magical_number(10**9, 2, 3) == 1500000000 % MOD, "four numbers in every six are magical, so 1.5 * 10**9"


def count(x, b, c):
    from math import gcd
    return x // b + x // c - x // (b * c // gcd(b, c))


for a, b, c in ((10**9, 39999, 40000), (999999999, 40000, 39997), (123456789, 31337, 40000)):
    answer = ath_magical_number(a, b, c)
    assert 0 <= answer < MOD
    low, high = 1, a * min(b, c)
    while low < high:
        mid = (low + high) // 2
        if count(mid, b, c) >= a:
            high = mid
        else:
            low = mid + 1
    assert answer == low % MOD, f"{a}, {b}, {c}"
    assert count(low, b, c) >= a and count(low - 1, b, c) < a''',
    solution=r'''from math import gcd


def ath_magical_number(a, b, c):
    lcm = b * c // gcd(b, c)
    lo, hi = 1, a * min(b, c)
    while lo < hi:
        mid = (lo + hi) // 2
        if mid // b + mid // c - mid // lcm >= a:
            hi = mid
        else:
            lo = mid + 1
    return lo % (10**9 + 7)''',
    explanation=r'''**The idea.** The answer is a number, so search the candidates. How many magical numbers are there up to `x`? The multiples of `b`, plus the multiples of `c`, minus the numbers counted twice, the multiples of **both**, which are the multiples of `lcm(b, c)`: `x // b + x // c - x // lcm`. That count never falls as `x` grows, so "are there **at least `a`** magical numbers up to `x`?" answers no, ..., no, yes, ..., yes, and the first yes **is** the `a`-th magical number: the count reaches `a` exactly at a magical number.

**The loop.** The candidates run from 1 to `a * min(b, c)`: the `a`-th multiple of the smaller number is always magical and has at least `a` magical numbers up to it, so it is a yes. `lo = 1`, `hi = a * min(b, c)`, `while lo < hi`, `hi = mid` on a yes and `lo = mid + 1` on a no.

**The modulus.** The search needs the true value, up to about `4 * 10**13`; only the answer is taken modulo `10**9 + 7`. A modulus inside the search would break the order of the candidates.

**Equal numbers.** When `b == c` the `lcm` is `b` and the count is `x // b + x // b - x // b = x // b`: no special case.

**Checking it.** The tests compare with counting up for 300 random `(a, b, c)` with `b` and `c` up to 12, and use big cases whose answers are worked out another way: `a = 10**9` with `b = 40000` and `c = 39999` gives `2 * 10**13`, with `b = c` gives `a * b`, and with 2 and 3 gives `1.5 * 10**9`. Three more big cases are checked against their own count at the answer and one place before it.

**Complexity.** O(log(a * min(b, c))): 45 looks for the biggest case, where counting up takes 20 trillion steps. Mistakes to avoid: forgetting the `- x // lcm` (the multiples of both are counted twice), `lcm = b * c` for numbers that share a factor, a modulus inside the search, and a `hi` smaller than the answer.''',
    hints=[
        r'''For `b = 2` and `c = 3` how many magical numbers are there up to 12? Count the multiples of 2, then of 3, and think about the ones you counted twice.''',
        r'''`x // b + x // c - x // lcm` never falls as `x` grows. So "are there at least `a` magical numbers up to `x`?" answers no, ..., yes. Where is the answer in that sequence?''',
        r'''Binary search `x` from 1 to `a * min(b, c)`: `hi = mid` when the count up to `mid` is at least `a`, otherwise `lo = mid + 1`. Take the modulus only on the result. Use `math.gcd` for the `lcm`.''',
    ],
),
P(
    slug='kthprice', title='KthPrice', topic='binary-search-and-sorting', difficulty='intermediate', module=LECTURE,
    description='Find the K-th smallest price of a list that must not be changed, by binary search on the value: the first x such that at least K prices are at most x.',
    related=[
        {'slug': 'kth-smallest-element', 'why': 'The same K-th smallest, without the binary search on the value.'},
        {'slug': 'matrix-median', 'why': 'The same search over the values, with a faster count for a matrix whose rows are sorted.'},
        {'slug': 'integer-square-root', 'why': 'Another binary search on the answer: the candidates are values, not places.'},
    ],
    statement=r'''Write `kth_price(prices, k)`. `prices` is a list of whole numbers, not sorted, that can repeat. Return the **K-th smallest** price (counting from 1, so `k = 1` is the smallest).

- `1 <= k <= len(prices) <= 10**5`, and each price is between `0` and `10**9`.
- **Do not change** `prices`, and do not copy it.
- Sorting a copy takes about `n * log2(n)` comparisons and a second list. Aim for O(n log(range)) time with no extra list: search the **values**.

**Examples**

```python
kth_price([7, 10, 4, 3, 20, 15], 3)   # 7
kth_price([7, 10, 4, 3, 20, 15], 1)   # 3
kth_price([7, 10, 4, 3, 20, 15], 6)   # 20
kth_price([5, 5, 5], 2)               # 5
```''',
    starter=r'''def kth_price(prices, k):
    """The k-th smallest price, with prices unchanged."""
    ...''',
    tests=r'''assert kth_price([7, 10, 4, 3, 20, 15], 3) == 7
assert kth_price([7, 10, 4, 3, 20, 15], 1) == 3
assert kth_price([7, 10, 4, 3, 20, 15], 6) == 20
assert kth_price([7, 10, 4, 3, 20, 15], 5) == 15
assert kth_price([5, 5, 5], 2) == 5
assert kth_price([9], 1) == 9
assert kth_price([2, 2, 1, 1, 3], 3) == 2, "repeated values count each time"
assert kth_price([2, 2, 1, 1, 3], 2) == 1
assert kth_price([0, 10**9, 0, 10**9], 3) == 10**9
assert kth_price([10**9, 0], 1) == 0

original = [7, 10, 4, 3, 20, 15, 4, 11]
before = list(original)
for k in range(1, len(original) + 1):
    assert kth_price(original, k) == sorted(before)[k - 1]
assert original == before, "prices must not be changed (not sorted in place)"

seed = 3
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    values = []
    for _ in range(1 + seed % 10):
        seed = (seed * 75 + 74) % 65537
        values.append(seed % 12)
    ordered = sorted(values)
    for k in range(1, len(values) + 1):
        assert kth_price(values, k) == ordered[k - 1], f"{values}, {k}"

seed = 12345
big = []
for _ in range(5000):
    seed = seed * 48271 % 2147483647
    big.append(seed % 10**9)
ordered = sorted(big)
for k in (1, 2, 2500, 4999, 5000):
    assert kth_price(big, k) == ordered[k - 1], f"5,000 prices, k = {k}"
assert kth_price([7] * 5000, 2345) == 7, "all equal"
assert kth_price(list(range(5000, 0, -1)), 777) == 777, "a reversed list"''',
    solution=r'''def kth_price(prices, k):
    lo, hi = min(prices), max(prices)
    while lo < hi:
        mid = (lo + hi) // 2
        count = 0
        for p in prices:
            if p <= mid:
                count += 1
        if count >= k:
            hi = mid
        else:
            lo = mid + 1
    return lo''',
    explanation=r'''**The idea.** Search the **values**, not the places. How many prices are at most `x`? That count never falls as `x` grows, so "are there **at least `k`** prices that are at most `x`?" answers no, ..., no, yes, ..., yes, and the first yes is the K-th smallest price. (The smallest `x` with `k` prices at most `x` is itself a price, or the count could not have just reached `k`; with repeated prices it is still the right one, because the count rises by all the copies at once.)

**The loop.** The candidates run from the smallest price to the biggest, and the biggest is always a yes (all `n >= k` prices are at most it). `lo = min(prices)`, `hi = max(prices)`, `while lo < hi`: count the prices at most `mid` in one pass; `hi = mid` when the count is at least `k`, otherwise `lo = mid + 1`.

**Why not sort?** Sorting a copy is about `n * log2(n)` comparisons and a second list. The value search is about 30 passes over a list of prices up to `10**9`, which is **more** looks than sorting, but it needs no copy and never changes the list. It is the same search as the median of a matrix, where a faster count makes it win.

**Checking it.** The tests compare with the sorted list for every `k`, check that the list is unchanged, try 300 random lists with repeats, and use lists of 5,000 prices (random, all equal, reversed).

**Complexity.** O(n log(range)) time and O(1) extra memory. Mistakes to avoid: `count > k` (the answer is one value too late), a `hi` of `max(prices) - 1` (the biggest price as the answer is never reached), `p < mid` in the count, and sorting `prices` in place.''',
    hints=[
        r'''For `[7, 10, 4, 3, 20, 15]` and `k = 3`, how many prices are at most 5? At most 7? At most 10? What is the smallest `x` with at least 3 prices at most `x`?''',
        r'''The count of prices at most `x` never falls as `x` grows. So the answers to "are there at least `k` of them?" run no, ..., yes. Where is the K-th smallest price in that run?''',
        r'''Binary search `x` from `min(prices)` to `max(prices)`: count the prices at most `mid` in one pass; `hi = mid` when the count is at least `k`, otherwise `lo = mid + 1`. Return `lo`.''',
    ],
),
P(
    slug='matrix-median', title='Matrix Median', topic='binary-search-and-sorting', difficulty='intermediate', module=LECTURE,
    description='Find the median of a matrix whose rows are sorted and which has an odd number of cells, by binary search on the value, counting in each row with a halving.',
    related=[
        {'slug': 'kthprice', 'why': 'The same search over the values, with a pass over the list as the count.'},
        {'slug': 'matrix-search', 'why': 'Another matrix with sorted rows, searched for a target.'},
        {'slug': 'kth-smallest-element', 'why': 'The K-th smallest of a list: the median is the middle one.'},
    ],
    statement=r'''Write `matrix_median(matrix)`. `matrix` has `n` rows of `m` whole numbers, and every row is sorted in **increasing** order. The columns are **not** sorted. `n * m` is **odd**. Return the **median**: the middle number of all the numbers sorted, the `(n * m + 1) // 2`-th smallest.

- `1 <= n, m`, `n * m <= 10**6` and each number is between `1` and `10**9`. Numbers can repeat.
- Do not change `matrix`.
- Copying every number into one list and sorting it takes `n * m * log2(n * m)` comparisons and `n * m` extra places. Aim for O(n log(m) log(range)) with no extra list.

**Examples**

```python
grid = [[1, 3, 5],
        [2, 6, 9],
        [3, 6, 9]]
matrix_median(grid)   # 5
matrix_median([[1, 1, 3, 3, 3]])   # 3
```''',
    starter=r'''def matrix_median(matrix):
    """The median of a matrix with sorted rows."""
    ...''',
    tests=r'''grid = [[1, 3, 5], [2, 6, 9], [3, 6, 9]]
assert matrix_median(grid) == 5
assert matrix_median([[1, 1, 3, 3, 3]]) == 3, "a single row"
assert matrix_median([[4]]) == 4, "a single number"
assert matrix_median([[1], [2], [3]]) == 2, "a single column"
assert matrix_median([[7, 7, 7], [7, 7, 7], [7, 7, 7]]) == 7, "all equal"
assert matrix_median([[1, 2, 3], [4, 5, 6], [7, 8, 9]]) == 5
assert matrix_median([[1, 100, 200], [2, 3, 4], [5, 6, 7]]) == 5
assert matrix_median([[10**9, 10**9, 10**9], [1, 1, 1], [1, 1, 10**9]]) == 1
before = [list(row) for row in grid]
matrix_median(grid)
assert grid == before, "matrix must not be changed"


def slow(matrix):
    flat = sorted(x for row in matrix for x in row)
    return flat[len(flat) // 2]


seed = 5
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    n, m = 1 + 2 * (seed % 3), 1 + 2 * (seed // 3 % 3)
    rows = []
    for _ in range(n):
        row = []
        for _ in range(m):
            seed = (seed * 75 + 74) % 65537
            row.append(1 + seed % 21)
        rows.append(sorted(row))
    assert matrix_median(rows) == slow(rows), f"{rows}"

seed = 12345
big = []
for _ in range(301):
    row = []
    for _ in range(501):
        seed = seed * 48271 % 2147483647
        row.append(1 + seed % 10**9)
    big.append(sorted(row))
assert matrix_median(big) == slow(big), "301 rows of 501"
tall = [[k] for k in range(1, 20002)]
assert matrix_median(tall) == 10001, "20,001 rows of one number"
wide = [list(range(1, 20002))]
assert matrix_median(wide) == 10001, "one row of 20,001 numbers"''',
    solution=r'''def matrix_median(matrix):
    def at_most(x):
        total = 0
        for row in matrix:
            lo, hi = 0, len(row)
            while lo < hi:
                mid = (lo + hi) // 2
                if row[mid] > x:
                    hi = mid
                else:
                    lo = mid + 1
            total += lo
        return total

    want = (len(matrix) * len(matrix[0]) + 1) // 2
    lo = min(row[0] for row in matrix)
    hi = max(row[-1] for row in matrix)
    while lo < hi:
        mid = (lo + hi) // 2
        if at_most(mid) >= want:
            hi = mid
        else:
            lo = mid + 1
    return lo''',
    explanation=r'''**The idea.** The median is the `k`-th smallest number with `k = (n * m + 1) // 2`, so search the **values**, as KthPrice does: "are there at least `k` numbers that are at most `x`?" answers no, ..., no, yes, ..., yes as `x` grows, and the first yes is the median. What changes is the count.

**The faster count.** Every row is sorted, so in each row the numbers at most `x` are the places **before the first place bigger than `x`**, found by a halving, and the row is never read in full: about `log2(m)` looks per row instead of `m`. The columns are not sorted and are not used.

**The loop.** The candidates run from the smallest first number of a row to the biggest last number of a row; the biggest is a yes, since all the numbers are at most it. `hi = mid` when the count is at least `k`, otherwise `lo = mid + 1`.

**Checking it.** The tests compare with the flattened, sorted matrix for 300 random matrices with repeated values (with an odd number of rows and of columns), for a matrix of 301 rows of 501 numbers, and for a single column and a single row of 20,001 numbers, where the median is known.

**Complexity.** O(n log(m) log(range)) time and O(1) extra memory: for 101 rows of 201 numbers below `10**6` it takes 20 passes and 15,520 looks, against about 290,000 comparisons for the sort. Mistakes to avoid: a `k` of `n * m // 2` (one too small), counting the numbers **below** `x` (`>=` in place of `>`), taking the smallest and biggest from the first row only, and using the columns.''',
    hints=[
        r'''Write the 9 numbers of `[[1, 3, 5], [2, 6, 9], [3, 6, 9]]` in order. Which place is the median? How many numbers are at most 4, and how many at most 5?''',
        r'''It is the K-th smallest with `k = (n * m + 1) // 2`. Search the value: "are there at least `k` numbers at most `x`?" turns from no to yes. How can you count the numbers at most `x` in a sorted row without reading it?''',
        r'''Binary search `x` from the smallest first number to the biggest last number. In each row, a halving finds the first place bigger than `x`: that place is the count for the row. Add them, and keep `hi = mid` when the total is at least `k`.''',
    ],
),
P(
    slug='search-in-bitonic-array', title='Search in Bitonic Array!', topic='binary-search-and-sorting', difficulty='beginner', module=LECTURE,
    description='Find a target in a list of different numbers that rises to one top and then falls, in O(log n): find the top, then binary search each side.',
    related=[
        {'slug': 'find-a-peak-element', 'why': 'The first step: the top of a bitonic list is its peak.'},
        {'slug': 'search-in-rotated-sorted-array', 'why': 'Another list that is sorted in two pieces, searched in O(log n).'},
        {'slug': 'binary-search', 'why': 'The search used on each side.'},
    ],
    statement=r'''A list of **different** numbers is **bitonic** if it rises to a top and then falls: there is a place `p` with `nums[0] < nums[1] < ... < nums[p] > nums[p + 1] > ... > nums[-1]`. A list that only rises, or only falls, is bitonic too. Write `search_in_bitonic(nums, target)`, which returns the place of `target`, or `-1` if it is not in the list.

- `1 <= len(nums) <= 10**5` and each number is between `-10**9` and `10**9`. All the numbers are different.
- Do not change `nums`.
- Reading from the left takes up to 100,000 looks. Aim for O(log n).

**Examples**

```python
search_in_bitonic([1, 3, 8, 12, 4, 2], 4)   # 4
search_in_bitonic([1, 3, 8, 12, 4, 2], 8)   # 2
search_in_bitonic([1, 3, 8, 12, 4, 2], 5)   # -1
```''',
    starter=r'''def search_in_bitonic(nums, target):
    """The place of target in the bitonic list, or -1."""
    ...''',
    tests=r'''assert search_in_bitonic([1, 3, 8, 12, 4, 2], 4) == 4
assert search_in_bitonic([1, 3, 8, 12, 4, 2], 8) == 2
assert search_in_bitonic([1, 3, 8, 12, 4, 2], 5) == -1
assert search_in_bitonic([1, 3, 8, 12, 4, 2], 12) == 3, "the top"
assert search_in_bitonic([1, 3, 8, 12, 4, 2], 1) == 0, "the first item"
assert search_in_bitonic([1, 3, 8, 12, 4, 2], 2) == 5, "the last item"
assert search_in_bitonic([1, 2, 3, 4, 5], 4) == 3, "only rising"
assert search_in_bitonic([1, 2, 3, 4, 5], 9) == -1
assert search_in_bitonic([5, 4, 3, 2, 1], 2) == 3, "only falling"
assert search_in_bitonic([5, 4, 3, 2, 1], 0) == -1
assert search_in_bitonic([7], 7) == 0
assert search_in_bitonic([7], 8) == -1
assert search_in_bitonic([3, 9], 9) == 1
assert search_in_bitonic([9, 3], 3) == 1
assert search_in_bitonic([-10**9, 10**9, -5], -5) == 2
assert search_in_bitonic([-10**9, 10**9, -5], 10**9) == 1

seed = 7
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    values = []
    while len(values) < 1 + seed % 9:
        seed = (seed * 75 + 74) % 65537
        if seed % 40 not in values:
            values.append(seed % 40)
    values.sort()
    top = values.pop()
    left, right = [], []
    for v in values:
        seed = (seed * 75 + 74) % 65537
        (left if seed % 2 else right).append(v)
    bitonic = left + [top] + right[::-1]
    for target in range(-1, 41):
        expected = bitonic.index(target) if target in bitonic else -1
        assert search_in_bitonic(bitonic, target) == expected, f"{bitonic}, {target}"

big = list(range(0, 100000, 2)) + list(range(99999, 0, -2))
assert len(big) == 100000
for target in (0, 100, 99998, 99999, 99997, 1, 3, 50001, 100000, -1):
    expected = big.index(target) if target in big else -1
    assert search_in_bitonic(big, target) == expected, f"target {target}"
rising = list(range(100000))
assert search_in_bitonic(rising, 77777) == 77777
assert search_in_bitonic(rising, 100000) == -1
falling = list(range(100000, 0, -1))
assert search_in_bitonic(falling, 3) == 99997
assert search_in_bitonic(falling, 0) == -1''',
    solution=r'''def search_in_bitonic(nums, target):
    n = len(nums)
    lo, hi = 0, n - 1
    while lo < hi:
        mid = (lo + hi) // 2
        if nums[mid] < nums[mid + 1]:
            lo = mid + 1
        else:
            hi = mid
    top = lo
    for start, end, rising in ((0, top, True), (top + 1, n - 1, False)):
        lo, hi = start, end
        while lo <= hi:
            mid = (lo + hi) // 2
            if nums[mid] == target:
                return mid
            if (nums[mid] < target) == rising:
                lo = mid + 1
            else:
                hi = mid - 1
    return -1''',
    explanation=r'''**The idea.** The list is two sorted pieces: the places up to the top rise, and the places after it fall. So find the top, then binary search each piece.

**The top.** It is the peak search: compare `nums[mid]` with `nums[mid + 1]`. If the middle is smaller, the list is still rising there, so the top is to the right (`lo = mid + 1`); otherwise the top is at the middle or to its left (`hi = mid`). The numbers are different, so there is only one top, and the loop ends on it.

**The two searches.** The rising piece is `0 .. top` and the falling piece is `top + 1 .. n - 1`. Both use the plain binary search; on the falling piece the comparison is **turned round**, because a middle item smaller than the target now means the target is to the **left**. The flag `rising` does it: `(nums[mid] < target) == rising` means go right. The falling search only runs if the target was not in the rising piece, and it is empty when the top is the last place.

**Checking it.** The tests compare with `index` for 300 random bitonic lists (the top at the start, in the middle and at the end) and every target from -1 to 40, and use a list of 100,000 numbers (the even numbers up, then the odd numbers down), a list that only rises and one that only falls.

**Complexity.** Three searches of O(log n): O(log n) time and O(1) memory, about 49 looks for 100,000 numbers against 100,000 for a scan. Mistakes to avoid: searching the falling piece as if it rose, leaving the top out of the rising piece (the target may be the top), and using `<=` where the numbers are different.''',
    hints=[
        r'''In `[1, 3, 8, 12, 4, 2]` which places are sorted rising, and which falling? Where is the top?''',
        r'''Find the top with the peak search: compare `nums[mid]` with `nums[mid + 1]`. Then each side is a sorted list. What changes in the binary search of the falling side?''',
        r'''Search `0 .. top` as a rising list and, if the target is not there, `top + 1 .. n - 1` with the comparison turned round (a middle item smaller than the target means go left). Return `-1` if neither finds it.''',
    ],
),
]
