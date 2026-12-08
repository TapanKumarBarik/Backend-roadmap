# SDE Program, track 02, lecture 04 (Time Complexity 1): problems where the complexity is the whole point. The day's own items are quizzes
# (see content/practice/quizzes/big-o-and-counting-loops.json); these four are for the rest of the lecture, two of them online-assessment style.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-02-04-time-complexity-1.py
LECTURE = 'sde-program/02-problem-solving-foundations-1/04-time-complexity-1/README.md'

PROBLEMS = [
P(
    slug='range-sum', title='Sum of a Range', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Add up every whole number from a to b with one formula, because b can be 10^18 and a loop would never finish.',
    related=[
        {'slug': 'count-multiples-in-range', 'why': 'Another question about a huge range, answered in O(1) with a formula instead of a loop.'},
        {'slug': 'number-triangle-pattern', 'why': 'The triangle whose size is 1 + 2 + ... + n, the sum this formula gives at once.'},
        {'slug': 'count-factors', 'why': 'Another loop you can shrink by thinking first: up to the square root instead of up to n.'},
    ],
    statement=r'''Write `range_sum(a, b)`. Return `a + (a + 1) + ... + b`: the sum of every whole number from `a` to `b`, both included.

- `-10**18 <= a <= b <= 10**18`
- Return an exact integer, not a float.

**Examples**

```python
range_sum(1, 100)     # 5050
range_sum(3, 7)       # 25    (3+4+5+6+7)
range_sum(5, 5)       # 5
range_sum(-3, 3)      # 0
range_sum(-10, -1)    # -55
```

A loop gives the right answer for small ranges. But `b - a` can be 2 × 10¹⁸, and a loop that long would run for years: the tests include such ranges, and a run that takes too long is stopped. Find an O(1) formula.''',
    starter=r'''def range_sum(a, b):
    """The sum a + (a + 1) + ... + b, both ends included."""
    ...''',
    tests=r'''assert range_sum(1, 100) == 5050
assert range_sum(3, 7) == 25
assert range_sum(5, 5) == 5, "a range of one number"
assert range_sum(-3, 3) == 0, "the negatives cancel the positives"
assert range_sum(-10, -1) == -55
assert range_sum(0, 0) == 0
assert range_sum(-5, 10) == 40
assert all(range_sum(a, b) == sum(range(a, b + 1)) for a in range(-20, 21) for b in range(a, 21)), "every small range from -20 to 20"
assert type(range_sum(2, 9)) is int, "return an exact int: divide with //, not /"
assert range_sum(1, 10**18) == 500000000000000000500000000000000000, "b = 10**18 needs a formula; a float loses the last digits"
assert range_sum(-10**18, 10**18) == 0
assert range_sum(10**18 - 1, 10**18) == 1999999999999999999
assert range_sum(123456789, 987654321123) == 487730521396171515784260''',
    hints=[
        r'''Write the numbers forwards and backwards and add them in pairs: `a + b`, `(a + 1) + (b - 1)`, ... Every pair has the same sum.''',
        r'''There are `b - a + 1` numbers, so there are `(b - a + 1) / 2` pairs, each worth `a + b`.''',
        r'''The sum is `(a + b) * (b - a + 1) // 2`. The product is always even, so `//` is exact. Do not use `/`: a float keeps only about 16 digits.''',
    ],
    solution=r'''def range_sum(a, b):
    count = b - a + 1                 # how many numbers are added
    return (a + b) * count // 2       # the product is always even''',
    explanation=r'''**The idea.** Pair the numbers from the two ends: `a + b`, `(a + 1) + (b - 1)`, `(a + 2) + (b - 2)`, ... Every pair adds up to `a + b`, and with `count = b - a + 1` numbers there are `count / 2` pairs. So the sum is `(a + b) * count / 2`. (This is Gauss's trick from lecture 4, starting at `a` instead of 1.)

**Why `//` is exact.** `a + b` and `b - a` are both even or both odd, so `a + b` and `b - a + 1` are never both odd: their product is always even. Integer division by 2 loses nothing, also for negative numbers.

**Complexity.** O(1): three arithmetic operations, whatever the range. A loop is O(b - a), which for a range of 10¹⁸ numbers is far beyond any time limit. (Python's integers can be any size, so strictly the cost grows with the number of digits, but that is a few dozen digits here.)

**Mistakes to avoid.** Dividing with `/`: the answer for `range_sum(1, 10**18)` has 36 digits, and a float keeps about 16, so the last digits come out wrong. Dividing before multiplying (`(a + b) // 2 * count`) loses half a pair when `a + b` is odd. Counting `b - a` numbers instead of `b - a + 1`.'''
),
P(
    slug='count-multiples-in-range', title='Count Multiples in a Range', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Count the multiples of k between a and b with two divisions, no loop, for ranges up to 10^18.',
    related=[
        {'slug': 'range-sum', 'why': 'Another O(1) formula for a range far too big to walk through.'},
        {'slug': 'count-factors', 'why': 'Counting divisors instead of multiples, in O(√n) instead of O(n).'},
        {'slug': 'count-primes', 'why': 'Crossing out multiples, many at a time: the sieve of Eratosthenes.'},
    ],
    statement=r'''Write `count_multiples(a, b, k)`. Return how many whole numbers `x` with `a <= x <= b` are divisible by `k`.

- `0 <= a <= b <= 10**18`
- `1 <= k <= 10**18`
- 0 is divisible by every `k`.

**Examples**

```python
count_multiples(1, 10, 3)    # 3   (3, 6, 9)
count_multiples(6, 12, 3)    # 3   (6, 9, 12)
count_multiples(0, 10, 5)    # 3   (0, 5, 10)
count_multiples(7, 8, 10)    # 0
```

A loop over the range is O(b - a), up to 10¹⁸ steps: the tests include such ranges, and a run that takes too long is stopped. Answer in O(1).''',
    starter=r'''def count_multiples(a, b, k):
    """How many x with a <= x <= b are divisible by k."""
    ...''',
    tests=r'''assert count_multiples(1, 10, 3) == 3
assert count_multiples(6, 12, 3) == 3, "both ends are multiples: count them both"
assert count_multiples(0, 10, 5) == 3, "0 is a multiple of every k"
assert count_multiples(7, 8, 10) == 0
assert count_multiples(5, 5, 5) == 1
assert count_multiples(0, 0, 1) == 1
assert count_multiples(1, 1, 2) == 0
assert all(count_multiples(a, b, k) == sum(1 for x in range(a, b + 1) if x % k == 0) for a in range(25) for b in range(a, 25) for k in range(1, 8)), "every small range from 0 to 24, k from 1 to 7"
assert count_multiples(1, 10**18, 7) == 142857142857142857, "a range of 10**18 numbers needs a formula"
assert count_multiples(0, 10**18, 10**18) == 2, "0 and 10**18 itself"
assert count_multiples(10**18 - 5, 10**18, 3) == 2
assert count_multiples(123456789, 10**18, 97) == 10309278349242713
assert count_multiples(10**17, 10**18, 10**9 + 7) == 899999994''',
    hints=[
        r'''Start simpler: how many multiples of `k` are there from 1 to `b`? Every `k`-th number is one, so `b // k`.''',
        r'''Multiples in `a..b` = multiples in `1..b` minus multiples in `1..a-1`.''',
        r'''That is `b // k - (a - 1) // k`. When `a` is 0, `(a - 1) // k` is `-1 // k`, which Python rounds down to -1, so 0 is counted. Check that case.''',
    ],
    solution=r'''def count_multiples(a, b, k):
    # multiples up to b, minus the multiples below a
    return b // k - (a - 1) // k''',
    explanation=r'''**The idea.** From 1 to `b` there are `b // k` multiples of `k`: every `k`-th number. To count only those from `a` on, subtract the ones before `a`, which is the same count up to `a - 1`: `b // k - (a - 1) // k`.

**The case a = 0.** 0 is a multiple of everything and must be counted. `(0 - 1) // k` is `-1 // k`, and Python's `//` rounds **down**, so it is -1, and the formula gives `b // k + 1`: right. In JavaScript, Java or C, integer division rounds towards zero, so `-1 / k` is 0 and the same formula misses the 0: handle `a == 0` on its own there, or use `b / k - (a + k - 1) / k + 1`.

**Complexity.** O(1): two divisions, however big the range. A loop is O(b - a).

**Mistakes to avoid.** Subtracting `a // k` instead of `(a - 1) // k`, which forgets `a` itself when it is a multiple. Using `/` and `int()`: floats lose the last digits of numbers near 10¹⁸. Checking every number in the range: correct, and far too slow.'''
),
P(
    slug='first-bad-build', title='Find the First Bad Build', topic='binary-search-and-sorting', difficulty='intermediate', module=LECTURE,
    description='An online-assessment problem: builds 1 to n, every build after the first bad one is bad too. Find it with at most 64 checks, even for 10^18 builds.',
    related=[
        {'slug': 'binary-search', 'why': 'The same halving, looking for a value in a sorted list.'},
        {'slug': 'integer-square-root', 'why': 'Another search for the first number where a yes/no question turns to yes.'},
        {'slug': 'find-first-and-last-position', 'why': 'Two halving searches: the first and the last position of a value.'},
        {'slug': 'fix-infinite-binary-search', 'why': 'What goes wrong when lo and hi are updated the wrong way.'},
    ],
    statement=r'''Your team's builds are numbered 1 to `n`. At some build a bug slipped in, and every build from that one on is bad. You are given `is_bad(k)`, which runs the test suite on build `k` and returns `True` if the build is bad.

Write `first_bad_build(n, is_bad)` that returns the number of the first bad build.

- `1 <= n <= 10**18`
- Build `n` is always bad, so there is an answer.
- The test suite is slow: you may call `is_bad` **at most 64 times** per search, and only with `1 <= k <= n`. The tests count your calls and stop your code on call 65.

**Examples**

```python
first_bad_build(5, lambda k: k >= 4)    # 4
first_bad_build(1, lambda k: True)      # 1
first_bad_build(10**18, lambda k: k >= 3)
# 3
```

Checking the builds one by one needs up to 10¹⁸ calls. This is how online assessments test complexity: the limit is part of the problem. How many times can you halve 10¹⁸?''',
    starter=r'''def first_bad_build(n, is_bad):
    """The smallest k in 1..n with is_bad(k) True."""
    ...''',
    tests=[
        {'name': 'set-up: a checker that counts calls', 'code': r'''def make_checker(n, first):
    calls = []
    def is_bad(k):
        if not 1 <= k <= n:
            raise ValueError(f"is_bad({k}) was called, but the builds are 1 to {n}")
        calls.append(k)
        if len(calls) > 64:
            raise RuntimeError(f"is_bad was called more than 64 times (n = {n})")
        return k >= first
    return is_bad, calls'''},
        r'''is_bad, calls = make_checker(5, 4)
assert first_bad_build(5, is_bad) == 4''',
        r'''is_bad, calls = make_checker(1, 1)
assert first_bad_build(1, is_bad) == 1, "one build, and it is bad"''',
        r'''is_bad, calls = make_checker(2, 1)
assert first_bad_build(2, is_bad) == 1, "every build is bad"''',
        r'''is_bad, calls = make_checker(2, 2)
assert first_bad_build(2, is_bad) == 2, "only the last build is bad"''',
        r'''for n in range(1, 41):
    for first in range(1, n + 1):
        is_bad, calls = make_checker(n, first)
        got = first_bad_build(n, is_bad)
        assert got == first, f"n = {n}, first bad = {first}: got {got}"''',
        r'''is_bad, calls = make_checker(10**18, 3)
assert first_bad_build(10**18, is_bad) == 3, "10**18 builds, the third is the first bad one"''',
        r'''is_bad, calls = make_checker(10**18, 10**18)
assert first_bad_build(10**18, is_bad) == 10**18, "only the very last build is bad"''',
        r'''is_bad, calls = make_checker(10**18, 1)
assert first_bad_build(10**18, is_bad) == 1''',
        r'''is_bad, calls = make_checker(10**18, 123456789012345678)
assert first_bad_build(10**18, is_bad) == 123456789012345678''',
        r'''is_bad, calls = make_checker(10**18, 2**59 + 1)
assert first_bad_build(10**18, is_bad) == 2**59 + 1
assert len(calls) <= 64''',
        r'''is_bad, calls = make_checker(999_999_999_999_999_999, 500_000_000_000_000_000)
assert first_bad_build(999_999_999_999_999_999, is_bad) == 500_000_000_000_000_000''',
    ],
    hints=[
        r'''Check build `n // 2`. If it is bad, the first bad build is at or before it. If it is good, the first bad build is after it. Either way, half the builds are ruled out with one call.''',
        r'''Keep a range `lo..hi` that always contains the answer: start with `1..n`. Look at `mid = (lo + hi) // 2`. Bad: `hi = mid` (mid may be the answer). Good: `lo = mid + 1`.''',
        r'''Stop when `lo == hi`: that build is the answer. Each round halves the range, so 10¹⁸ builds take about log₂ 10¹⁸ ≈ 60 rounds, under the limit of 64.''',
    ],
    solution=r'''def first_bad_build(n, is_bad):
    lo, hi = 1, n                   # the answer is always in lo..hi
    while lo < hi:
        mid = (lo + hi) // 2
        if is_bad(mid):
            hi = mid                # mid may be the first bad build
        else:
            lo = mid + 1            # the first bad build is after mid
    return lo''',
    explanation=r'''**The idea.** The builds look like good, good, ..., good, bad, bad, ..., bad: once a build is bad, every later one is. So one check in the middle rules out half of them: if build `mid` is bad, the first bad build is at `mid` or before it; if it is good, the first bad build is after it. Keep a range `lo..hi` that always contains the answer and halve it until one build is left. This is **binary search**, on the answers instead of on a list.

**Why 64 is enough.** Each call halves the range. Starting from 10¹⁸ builds, the range is down to one after ⌈log₂ 10¹⁸⌉ = 60 calls. Checking build by build would need up to 10¹⁸ calls: this is the difference between O(log n) and O(n) that the lecture is about.

**Complexity.** O(log n) calls to `is_bad` and O(1) extra space.

**Mistakes to avoid.** `hi = mid - 1` when `mid` is bad: that can skip the answer, because `mid` itself may be the first bad build. `lo = mid` when `mid` is good: when `lo` and `hi` are next to each other, `mid` is `lo` again and the loop never ends. `while lo <= hi` with `hi = mid`: the same endless loop once `lo == hi`. Starting at `lo = 0`, which calls `is_bad(0)`, a build that does not exist. (`git bisect` does this same search over commits, which is why it finds a bad commit among 1,000 in about 10 tests.)'''
),
P(
    slug='count-close-pairs', title='Count Close Pairs', topic='two-pointers-and-sliding-window', difficulty='intermediate', module=LECTURE,
    description='An online-assessment problem: in a sorted list of up to 100,000 numbers, count the pairs at most k apart. Every pair is too slow; two pointers make it O(n).',
    related=[
        {'slug': 'minimum-size-subarray-sum', 'why': 'A sliding window: two pointers that only move forward, O(n) in total.'},
        {'slug': 'three-sum', 'why': 'Two pointers on a sorted list, inside one more loop.'},
        {'slug': 'container-with-most-water', 'why': 'Two pointers moving towards each other, each step ruling a whole set of pairs out.'},
        {'slug': 'contains-duplicate', 'why': 'Another check that is O(n²) done pair by pair and O(n) done right.'},
    ],
    statement=r'''Write `count_close_pairs(nums, k)`. `nums` is sorted from smallest to largest. Return how many pairs of positions `i < j` have `nums[j] - nums[i] <= k`.

- `1 <= len(nums) <= 10**5`
- `-10**9 <= nums[i] <= 10**9`, sorted, and values can repeat
- `0 <= k <= 2 * 10**9`

**Examples**

```python
count_close_pairs([1, 3, 5], 2)         # 2
count_close_pairs([1, 1, 2, 4, 7], 3)   # 7
count_close_pairs([5, 5, 5], 0)         # 3
count_close_pairs([10], 4)              # 0
```

In the second example the pairs are (1, 1), (1, 2) twice, (1, 4) twice, (2, 4) and (4, 7).

Checking every pair is right, and it is how you should start. But with 10⁵ numbers that is about 5 × 10⁹ pairs, and the tests include lists that long: a run that takes too long is stopped, as an online assessment would. Make it O(n) (or O(n log n)).''',
    starter=r'''def count_close_pairs(nums, k):
    """Pairs i < j of a sorted list with nums[j] - nums[i] <= k."""
    ...''',
    tests=r'''assert count_close_pairs([1, 3, 5], 2) == 2, "a difference of exactly k counts"
assert count_close_pairs([1, 1, 2, 4, 7], 3) == 7
assert count_close_pairs([5, 5, 5], 0) == 3, "equal values are 0 apart"
assert count_close_pairs([10], 4) == 0, "one number makes no pairs"
assert count_close_pairs([-5, -2, 0, 0, 3, 9], 3) == 6, "negative numbers"
assert count_close_pairs([1, 100], 98) == 0
assert count_close_pairs([1, 100], 99) == 1
import random
rng = random.Random(7)
for _ in range(300):
    nums = sorted(rng.randint(-30, 30) for _ in range(rng.randint(1, 25)))
    k = rng.randint(0, 20)
    want = sum(1 for i in range(len(nums)) for j in range(i + 1, len(nums)) if nums[j] - nums[i] <= k)
    assert count_close_pairs(nums, k) == want, f"nums = {nums}, k = {k}: expected {want}"
assert count_close_pairs(list(range(0, 3 * 10**5, 3)), 10) == 299994, "10**5 numbers: checking every pair is too slow"
assert count_close_pairs([5] * 10**5, 0) == 4999950000, "10**5 equal numbers: every pair counts"
assert count_close_pairs(list(range(10**5)), 10**5) == 4999950000
assert count_close_pairs([x * x for x in range(10**5)], 1000) == 1781''',
    hints=[
        r'''Start with the brute force: two loops over `i < j`. It is correct; now count its steps for 10⁵ numbers.''',
        r'''Fix the right end `j`. Because the list is sorted, the positions `i` that are close enough to `j` form one block that ends at `j - 1`. If you know where that block starts, `j` adds `j - start` pairs.''',
        r'''When `j` moves right, `nums[j]` only grows, so the start of its block can only move right too. Keep it in a variable `i` and move it forward while `nums[j] - nums[i] > k`. It is never reset, so it moves at most n times in total: O(n).''',
    ],
    solution=r'''def count_close_pairs(nums, k):
    count = 0
    i = 0                                # the first position close to j
    for j in range(len(nums)):
        while nums[j] - nums[i] > k:     # too far apart: move i on
            i += 1
        count += j - i                   # nums[i..j-1] are all close
    return count''',
    explanation=r'''**The idea.** For each right end `j`, the left ends `i` that work are the positions whose value is at least `nums[j] - k`. The list is sorted, so they form one block, from some position up to `j - 1`, and `j` adds the size of that block. As `j` moves right, `nums[j]` grows, so the block's start can only move right too. Keep it in `i`, and move `i` forward while `nums[j] - nums[i] > k`.

**Why it is O(n), with a loop inside a loop.** `i` is never reset, and it never passes `j`. So across the whole run it moves at most n times: the inner `while` does at most n rounds **in total**, not n rounds per `j`. Add the n rounds of the outer loop: O(n). Counting the inner work over the whole run instead of per round is the lecture's main warning about nested loops.

**Complexity.** O(n) time, O(1) extra space. Checking every pair is O(n²): about 5 × 10⁹ steps for 10⁵ numbers.

**Other ways.** For each `j`, find the block's start with a binary search (`bisect.bisect_left(nums, nums[j] - k)`): O(n log n), also fast enough.

**Mistakes to avoid.** Moving `i` while the difference is `>= k`, which drops the pairs exactly `k` apart. Adding `j - i + 1`, which counts `j` paired with itself. Resetting `i` to 0 for every `j`: still correct, and O(n²) again.'''
),
]
