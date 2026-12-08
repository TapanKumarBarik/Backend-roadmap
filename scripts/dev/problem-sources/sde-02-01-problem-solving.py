# SDE Program, track 02, lecture 01 (Introduction to Problem Solving): the problems its day sets, and two for its own maths.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-02-01-problem-solving.py
LECTURE = 'sde-program/02-problem-solving-foundations-1/01-introduction-to-problem-solving/README.md'

PROBLEMS = [
P(
    slug='smaller-and-greater', title='Smaller and Greater', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Count the values that have both a smaller and a greater value somewhere in the list, in one pass.',
    related=[
        {'slug': 'at-least-two-greater', 'why': 'The same move one step further: only the two largest values lack two greater ones.'},
        {'slug': 'minimum-picks', 'why': 'Another single pass that keeps a running minimum and maximum, this time of the odds and the evens.'},
    ],
    statement=r'''Write `smaller_and_greater(nums)`. Return how many items `x` of the list `nums` have **at least one item strictly smaller** than `x` and **at least one item strictly greater** than `x` somewhere in the list.

- Count every position: if a qualifying value appears three times, it counts three times.
- The values are integers; they may be negative and may repeat. An empty list gives `0`.

**Examples**

```python
smaller_and_greater([1, 2, 3])                  # 1
smaller_and_greater([3, 1, 4, 1, 5, 9, 2, 6])   # 5
smaller_and_greater([5, 5, 5])                  # 0
smaller_and_greater([])                         # 0
```

In the first, only 2 qualifies. In the second, the two 1s have nothing smaller and 9 has nothing greater; the other five qualify. In the third, nothing is strictly smaller or greater than 5.

`nums` can hold 200,000 items, so checking every item against every other one is too slow. Aim for O(n).''',
    starter=r'''def smaller_and_greater(nums):
    """Return how many items have a strictly smaller and a strictly greater item in nums."""
    ...''',
    tests=r'''assert smaller_and_greater([1, 2, 3]) == 1
assert smaller_and_greater([3, 1, 4, 1, 5, 9, 2, 6]) == 5
assert smaller_and_greater([5, 5, 5]) == 0
assert smaller_and_greater([]) == 0
assert smaller_and_greater([7]) == 0
assert smaller_and_greater([1, 2]) == 0
assert smaller_and_greater([2, 2, 3, 1, 1, 3]) == 2
assert smaller_and_greater([-5, -1, -3]) == 1
assert smaller_and_greater([0, -2, 0, 4, 0]) == 3
rising = list(range(200_000))
heavy_ends = [0] * 1000 + list(range(1, 100_000)) + [100_000] * 1000
assert smaller_and_greater(rising) == 199_998, "wrong or too slow for 200,000 items"
assert smaller_and_greater(heavy_ends) == 99_999, "every copy of the minimum and of the maximum is left out"''',
    hints=[
        r'''When does an item have something strictly smaller than it in the list? Think about the smallest value of all.''',
        r'''Only the minimum has nothing smaller, and only the maximum has nothing greater. Find the two once, before you count.''',
        r'''Count the items strictly between the minimum and the maximum. If all values are equal, nothing is between them. And `min([])` raises an error, so answer an empty list first.''',
    ],
    solution=r'''def smaller_and_greater(nums):
    if not nums:
        return 0
    low, high = min(nums), max(nums)          # found once, not once per item
    return sum(1 for x in nums if low < x < high)''',
    explanation=r'''**The idea.** The brute force asks, for every item, "is there anything smaller? anything greater?", and scans the list each time: O(n²). But the answers never change: an item has something smaller unless it *is* the minimum, and something greater unless it *is* the maximum. So find the minimum and the maximum once and count the items strictly between them.

**Complexity.** Two passes for `min` and `max` and one to count: O(n) time, O(1) extra space.

**Mistakes to avoid.** Using `<=` instead of `<` (an item equal to the minimum has nothing *strictly* smaller). Removing only one copy of the minimum and the maximum: every copy is excluded. Calling `min` on an empty list. Returning `len(nums) - 2`, which is wrong whenever the minimum or maximum repeats, or all values are equal.

**Check it.** A stress test against the brute force on short random lists of small numbers finds every one of those mistakes in seconds; the lecture shows how.'''
),
P(
    slug='at-least-two-greater', title='At Least Two Greater', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Return the values that have at least two greater values in the list, in their original order, in one pass.',
    related=[
        {'slug': 'smaller-and-greater', 'why': 'The warm-up: which values are neither the minimum nor the maximum.'},
        {'slug': 'kth-largest-element', 'why': 'The general question behind this one: the k-th largest value, for any k, with a heap.'},
    ],
    statement=r'''Write `at_least_two_greater(nums)`. The values in `nums` are **distinct** integers (no value appears twice). Return a list of the values that have **at least two values greater than them** in `nums`, in the **order they appear** in `nums`.

- A list with fewer than three values has no such value: return `[]`.
- Values may be negative.

**Examples**

```python
at_least_two_greater([1, 2, 3, 4, 5])   # [1, 2, 3]
at_least_two_greater([5, 1, 4, 2, 3])   # [1, 2, 3]
at_least_two_greater([7, 9, 8])         # [7]
at_least_two_greater([10, -3])          # []
```

`nums` can hold 200,000 values. Counting, for each value, how many are greater is O(n²) and too slow; aim for O(n).''',
    starter=r'''def at_least_two_greater(nums):
    """Return the values of nums (distinct integers) that have at least two greater values, in their original order."""
    ...''',
    tests=r'''assert at_least_two_greater([1, 2, 3, 4, 5]) == [1, 2, 3]
assert at_least_two_greater([5, 1, 4, 2, 3]) == [1, 2, 3]
assert at_least_two_greater([7, 9, 8]) == [7]
assert at_least_two_greater([10, -3]) == []
assert at_least_two_greater([]) == []
assert at_least_two_greater([4]) == []
assert at_least_two_greater([9, 8, 1]) == [1]
assert at_least_two_greater([2, 10, 3, 9]) == [2, 3]
assert at_least_two_greater([-1, -8, -3, -5]) == [-8, -5]
assert at_least_two_greater([3, 1, 2]) == [1]
falling = list(range(200_000, 0, -1))
assert at_least_two_greater(falling) == list(range(199_998, 0, -1)), "wrong or too slow for 200,000 values"''',
    hints=[
        r'''Which values do *not* have two greater values? There are only two of them, whatever the list.''',
        r'''The largest value has nothing above it and the second largest has one. Every other value has at least those two above it. Find the two largest in one pass.''',
        r'''Keep `first` and `second`. When a value beats `first`, the old `first` becomes `second` **before** you overwrite it; when it only beats `second`, replace `second`. Start both below every possible value, for example at `float("-inf")`.''',
    ],
    solution=r'''def at_least_two_greater(nums):
    first = second = float("-inf")             # the largest and second largest so far
    for x in nums:
        if x > first:
            first, second = x, first           # the old largest becomes the second largest
        elif x > second:
            second = x
    return [x for x in nums if x != first and x != second]''',
    explanation=r'''**The idea.** Flip the question. Instead of counting greater values for every item (O(n²)), ask which items fail: only the largest value (nothing above it) and the second largest (one above it). Everything else has those two above it. Find both in one pass and keep everything else, in order.

**Complexity.** Two passes: O(n) time. The answer list is the only extra space.

**Other ways.** `top = sorted(nums)[-2:]` then filter: O(n log n), simple and fine at this size. `heapq.nlargest(2, nums)` is O(n) too.

**Mistakes to avoid.** Updating `first` before saving it into `second` (the old largest is lost). Starting `first` and `second` at `0`, which breaks on a list of negative numbers. Returning the values sorted instead of in their original order.'''
),
P(
    slug='minimum-picks', title='Minimum Picks', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Subtract the smallest odd number from the largest even number of a list, in one pass, negatives included.',
    related=[
        {'slug': 'smaller-and-greater', 'why': 'The same running minimum and maximum, over the whole list.'},
    ],
    statement=r'''Write `minimum_picks(nums)`. Return the **largest even number** in `nums` minus the **smallest odd number** in `nums`.

- `nums` holds at least one even and at least one odd number.
- Values may be negative. Zero is even; `-7` is odd.

**Examples**

```python
minimum_picks([0, 2, 9, 3, 7, 4])    # 1    (4 - 3)
minimum_picks([-4, -7, 10, -1])      # 17   (10 - (-7))
minimum_picks([-2, 3])               # -5   (-2 - 3)
```

`nums` can hold 200,000 numbers: one pass is enough.''',
    starter=r'''def minimum_picks(nums):
    """Return the largest even number in nums minus the smallest odd number in nums."""
    ...''',
    tests=r'''assert minimum_picks([0, 2, 9, 3, 7, 4]) == 1
assert minimum_picks([-4, -7, 10, -1]) == 17
assert minimum_picks([-2, 3]) == -5
assert minimum_picks([5, 6]) == 1
assert minimum_picks([1, 1, 2]) == 1
assert minimum_picks([-10, 3, -8, 11]) == -11
assert minimum_picks([7, 5, 9, 0]) == -5
assert minimum_picks([-3, -9, -4, -6]) == 5
assert minimum_picks([10**9, -(10**9) + 1]) == 2 * 10**9 - 1
wide = list(range(-100_000, 100_000))
assert minimum_picks(wide) == 199_997, "wrong or too slow for 200,000 numbers"''',
    hints=[
        r'''Keep two running values as you walk the list: the largest even so far and the smallest odd so far.''',
        r'''Do not start them at `0`: if every even number is negative, a largest even of `0` is wrong. Start at `None` (nothing seen yet) or at minus and plus infinity.''',
        r'''Test evenness with `x % 2 == 0`. In Python `-7 % 2` is `1`, so `x % 2 == 1` happens to work for odds, but in JavaScript and Java it is `-1`: "not even" is the safe test everywhere.''',
    ],
    solution=r'''def minimum_picks(nums):
    largest_even = None
    smallest_odd = None
    for x in nums:
        if x % 2 == 0:
            if largest_even is None or x > largest_even:
                largest_even = x
        elif smallest_odd is None or x < smallest_odd:
            smallest_odd = x
    return largest_even - smallest_odd''',
    explanation=r'''**The idea.** One pass with two running values: the largest even number seen so far and the smallest odd one. Each item updates at most one of them.

**Complexity.** O(n) time, O(1) space.

**Other ways.** `max(x for x in nums if x % 2 == 0) - min(x for x in nums if x % 2)`: two passes, still O(n), and short.

**Mistakes to avoid.** Starting the running values at `0` (wrong when all evens are negative or all odds are positive). Testing oddness with `x % 2 == 1` in a language where the remainder of a negative number is negative. Mixing up which one is subtracted: it is largest even **minus** smallest odd, and the answer can be negative.'''
),
P(
    slug='number-triangle-pattern', title='Pattern Printing: Number Triangle', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Build a number triangle row by row with nested loops, and see why its work grows like n squared.',
    related=[
        {'slug': 'pascals-triangle', 'why': 'Another triangle built row by row, where each row is computed from the one above.'},
    ],
    statement=r'''Write `number_triangle(n)`. Return the rows of a number triangle as a **list of strings**: row `i` (for `i` from 1 to `n`) holds the numbers `1` to `i`, separated by **single spaces**, with no space at either end.

- `n` is between `0` and `300`. `number_triangle(0)` is `[]`.

**Example**

```python
number_triangle(4)     # ["1", "1 2", "1 2 3", "1 2 3 4"]

for row in number_triangle(4):
    print(row)
# 1
# 1 2
# 1 2 3
# 1 2 3 4
```''',
    starter=r'''def number_triangle(n):
    """Return the rows of a number triangle: row i holds 1 to i, separated by single spaces."""
    ...''',
    tests=r'''assert number_triangle(4) == ["1", "1 2", "1 2 3", "1 2 3 4"]
assert number_triangle(1) == ["1"]
assert number_triangle(0) == []
assert number_triangle(2) == ["1", "1 2"]
assert number_triangle(12)[9] == "1 2 3 4 5 6 7 8 9 10"
assert number_triangle(12)[-1] == "1 2 3 4 5 6 7 8 9 10 11 12"
assert all(row == row.strip() and "  " not in row for row in number_triangle(30)), "single spaces, none at either end"
big = number_triangle(300)
assert len(big) == 300
assert sum(len(row.split()) for row in big) == 300 * 301 // 2''',
    hints=[
        r'''One loop for the rows, from 1 to `n`, and inside it one for the numbers of that row, from 1 to the row's number.''',
        r'''Build each row as a list of strings and join it with `" ".join(...)`: that puts exactly one space between numbers and none at the ends.''',
        r'''Python's `range(1, i)` stops at `i - 1`: the row should end at `i`, so use `range(1, i + 1)`.''',
    ],
    solution=r'''def number_triangle(n):
    rows = []
    for i in range(1, n + 1):                                   # n rows
        rows.append(" ".join(str(j) for j in range(1, i + 1)))  # row i holds 1 to i
    return rows''',
    explanation=r'''**The idea.** Two nested loops: the outer one picks the row, the inner one writes the numbers of that row. Joining with a single space avoids trailing spaces.

**Complexity.** Row `i` has `i` numbers, so the whole triangle has 1 + 2 + ... + n = n(n + 1)/2 numbers: O(n²). Here that is also the size of the answer, so no solution can do better: you cannot write n²/2 numbers in fewer steps.

**Mistakes to avoid.** An inner range that stops one short (`range(1, i)`). Building rows with `+= str(j) + " "`, which leaves a trailing space. Printing inside the function instead of returning the rows.

**Follow-up.** Right-align it (pad each row on the left), or print a pyramid: same loops, different padding.'''
),
P(
    slug='count-factors', title='Count the Factors', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Count the divisors of a number up to 10^12 in about √n steps, using factor pairs.',
    related=[
        {'slug': 'is-prime', 'why': 'The same square-root loop, stopping at the first factor instead of counting them all.'},
        {'slug': 'count-primes', 'why': 'When you need every prime below n at once: the sieve of Eratosthenes.'},
    ],
    statement=r'''Write `count_factors(n)`. Return how many positive integers divide `n` exactly (its **factors**, or divisors).

- `1 ≤ n ≤ 10¹²`.

**Examples**

```python
count_factors(1)      # 1
count_factors(12)     # 6
count_factors(36)     # 9
count_factors(97)     # 2
```

The factors of 12 are 1, 2, 3, 4, 6 and 12; of 36, the nine numbers 1, 2, 3, 4, 6, 9, 12, 18 and 36; 97 is prime, so just 1 and 97.

Trying every number from 1 to `n` is up to 10¹² steps, far too slow. Aim for about √n steps: a million for the largest `n`.''',
    starter=r'''def count_factors(n):
    """Return how many positive integers divide n exactly (1 <= n <= 10**12)."""
    ...''',
    tests=r'''assert count_factors(1) == 1
assert count_factors(12) == 6
assert count_factors(36) == 9
assert count_factors(97) == 2
assert count_factors(2) == 2
assert count_factors(49) == 3
assert count_factors(100) == 9
assert count_factors(2**20) == 21
assert count_factors(720_720) == 240
assert count_factors(10**10) == 121
assert count_factors(999_999_999_989) == 2, "wrong or too slow for a prime near 10**12"
assert count_factors(963_761_198_400) == 6720, "wrong or too slow for a number with many factors"''',
    hints=[
        r'''If `i` divides `n`, what other number must also divide `n`?''',
        r'''Factors come in pairs `i` and `n // i`, and the smaller of each pair is at most √n. Loop `i` while `i * i <= n` and count two factors for every `i` that divides `n`.''',
        r'''When `n` is a perfect square, the middle pair is one number twice (6 × 6 = 36): count it once. Keep the loop test as `i * i <= n`, in whole numbers.''',
    ],
    solution=r'''def count_factors(n):
    count = 0
    i = 1
    while i * i <= n:                    # the smaller factor of every pair is at most sqrt(n)
        if n % i == 0:
            count += 1 if i * i == n else 2   # i and n // i, or one number when they are equal
        i += 1
    return count''',
    explanation=r'''**The idea.** If `i` divides `n`, so does `n // i`: factors come in pairs whose product is `n`. In each pair the smaller number is at most √n (if both were bigger, their product would be bigger than `n`). So trying `i` up to √n finds the smaller member of every pair, and the larger one comes free. Count 2 per pair, and 1 for the middle of a perfect square.

**Complexity.** About √n steps: 10⁶ for n = 10¹², against 10¹² for the loop over every number.

**Other ways.** Break `n` into primes, n = p₁^a₁ × p₂^a₂ × ..., and the number of factors is (a₁ + 1)(a₂ + 1)...; for 720,720 = 2⁴ × 3² × 5 × 7 × 11 × 13 that is 5 × 3 × 2 × 2 × 2 × 2 = 240. Finding the primes also takes about √n steps, but it is the method to know when you need the count for many numbers.

**Mistakes to avoid.** Counting the root of a perfect square twice. Stopping one short with `range(1, int(n ** 0.5))`. Looping to `n // 2` (still O(n)).'''
),
P(
    slug='is-prime', title='Is It Prime?', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Test whether a number up to 10^12 is prime by trial division up to its square root, stopping at the first factor.',
    related=[
        {'slug': 'count-factors', 'why': 'The same square-root loop, counting every factor pair instead of stopping at the first.'},
        {'slug': 'count-primes', 'why': 'Every prime below n at once: crossing out multiples beats testing numbers one by one.'},
        {'slug': 'integer-square-root', 'why': 'The square root this loop stops at, found exactly, then with binary search.'},
    ],
    statement=r'''Write `is_prime(n)`. Return `True` if `n` is a **prime**, a whole number greater than 1 whose only factors are 1 and itself, and `False` otherwise.

- `n` is an integer with `-1000 ≤ n ≤ 10¹²`. Zero, one and negative numbers are not prime.

**Examples**

```python
is_prime(2)      # True
is_prime(1)      # False
is_prime(91)     # False  (7 × 13)
is_prime(97)     # True
```

The largest `n` needs about √n = 10⁶ tries at most; trying every number up to `n` is far too slow.''',
    starter=r'''def is_prime(n):
    """Return True if n is prime (-1000 <= n <= 10**12)."""
    ...''',
    tests=r'''assert is_prime(2) is True
assert is_prime(1) is False
assert is_prime(91) is False
assert is_prime(97) is True
assert is_prime(0) is False
assert is_prime(-7) is False
assert is_prime(3) is True
assert is_prime(4) is False
assert is_prime(9) is False
assert is_prime(121) is False
assert is_prime(7919) is True
assert [n for n in range(100) if is_prime(n)] == [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97]
assert is_prime(2**31 - 1) is True
assert is_prime(999_999_999_989) is True, "wrong or too slow for the largest prime below 10**12"
assert is_prime(999_962_000_357) is False, "999,983 x 999,979: its smallest factor is near the square root"''',
    hints=[
        r'''Handle the small cases first: everything below 2 is not prime, and 2 is.''',
        r'''You do not need every factor, only one between 2 and √n. Try candidates while `i * i <= n` and return `False` at the first one that divides `n`.''',
        r'''After checking 2, try only odd candidates: half the work. Return a real `True` or `False`, not a number.''',
    ],
    solution=r'''def is_prime(n):
    if n < 2:
        return False          # 0, 1 and negative numbers
    if n < 4:
        return True           # 2 and 3
    if n % 2 == 0:
        return False          # even and not 2
    i = 3
    while i * i <= n:         # a composite n has a factor no bigger than sqrt(n)
        if n % i == 0:
            return False
        i += 2                # odd candidates only
    return True''',
    explanation=r'''**The idea.** Trial division: look for a factor between 2 and √n, and stop at the first one. It is enough to go up to √n because if n = a × b with both a and b bigger than √n, the product would be bigger than n; so a composite number always has a factor no bigger than its square root.

**Complexity.** About √n / 2 tries with odd candidates only: 5 × 10⁵ for the largest primes here. For numbers with hundreds of digits (as in cryptography), trial division is hopeless and probabilistic tests such as Miller-Rabin are used instead.

**A further trick.** Every prime above 3 is one more or one less than a multiple of 6 (the other four remainders are divisible by 2 or 3), so trying only `6k - 1` and `6k + 1` cuts the work to a third.

**Mistakes to avoid.** Calling 1 prime, or forgetting 2. Stopping at the first odd number that is *not* a factor. A float square root bound that misses the last candidate: keep `i * i <= n`. The last test, the product of two primes near a million, catches solutions that only try small primes.'''
),
]
