# SDE Program, track 02, lecture 09 (Prefix Sums and Carry Forward 2). The problem map's four problems for this lecture's day (Leaders in
# an Array and Best Time to Buy and Sell Stock are already on the site), plus one online-assessment style problem on counting subarrays.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-02-09-prefix-sums-2.py
LECTURE = 'sde-program/02-problem-solving-foundations-1/09-prefix-sums-and-carry-forward-2/README.md'

PROBLEMS = [
P(
    slug='special-index', title='Special Index', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Count the indexes whose removal makes the even-position sum equal the odd-position sum, with prefix sums per parity.',
    related=[
        {'slug': 'equilibrium-index', 'why': 'Left and right sums of every index, from running totals.'},
        {'slug': 'range-sum-queries', 'why': 'The prefix sums behind "the sum after index i".'},
        {'slug': 'product-of-array-except-self', 'why': 'Another question about both sides of every index.'},
        {'slug': 'divisible-subarray-sums', 'why': 'Prefix sums again, used to count instead of to add.'},
    ],
    statement=r'''Write `count_special(nums)`. An index `i` is **special** if, after removing `nums[i]`, the values at even positions of the shorter list add up to the same as the values at odd positions. Return how many indexes are special.

- `1 <= len(nums) <= 10**5`, and each value is between `-10**9` and `10**9`.
- Positions start at 0, and they are counted in the list **after** the removal.
- An empty list has an even sum and an odd sum of 0, so the only index of a one-item list is special.
- The large tests have 100,000 values: removing each one and adding up the rest again is about 10¹⁰ steps.

**Examples**

```python
count_special([6, 2, 1, 3, 8])    # 1
count_special([1, 1, 1])          # 3
count_special([1, 2, 3])          # 0
```

In the first example, removing the 2 at index 1 leaves `[6, 1, 3, 8]`: the even positions hold 6 + 3 = 9 and the odd positions 1 + 8 = 9.''',
    starter=r'''def count_special(nums):
    """How many indexes, once removed, balance the even and odd sums."""
    ...''',
    tests=r'''assert count_special([6, 2, 1, 3, 8]) == 1, "remove index 1: 6 + 3 == 1 + 8"
assert count_special([1, 1, 1]) == 3
assert count_special([1, 2, 3]) == 0
assert count_special([5]) == 1, "an empty list: both sums are 0"
assert count_special([4, 4]) == 0, "one 4 is left, at position 0"
assert count_special([0, 0]) == 2
assert count_special([2, 4, 1, 3, 5, 2, 1]) == 2, "indexes 1 and 5"
assert count_special([4, 4, 8, 9, 9]) == 1, "index 2, an even index"
assert count_special([2, 1, 8, 5, 9]) == 1, "index 3: the items after it swap positions"
assert count_special([6, 3, 1, 1, 5, 9, 8]) == 3, "indexes 2, 3 and 5"
assert count_special([5, 5, 8, 8, 9, 2, 1, 3]) == 2, "indexes 0 and 1"
assert count_special([1, 2, 1, 2, 1]) == 1
assert count_special([-3, 3, -3, 3]) == 0
assert count_special([10**9, 10**9, 10**9]) == 3
nums = [6, 2, 1, 3, 8]
count_special(nums)
assert nums == [6, 2, 1, 3, 8]
assert count_special([1] * 99_999) == 99_999, "an odd count of ones: every removal leaves an even count"
assert count_special([1] * 10**5) == 0, "an even count of ones: every removal leaves one extra 1 at an even position"
assert count_special([i % 5 + 1 for i in range(99_999)]) == 29_999, "99,999 values: O(1) per index"
assert count_special([(i * 3) % 10 for i in range(10**5)]) == 5, "100,000 values with only 5 special indexes"''',
    hints=[
        r'''Removing `nums[i]` changes nothing before i. Every value **after** i moves one position to the left, so a value at an even position moves to an odd one and the other way round.''',
        r'''Build two prefix arrays in one pass: `even[i]`, the sum of the values before i at even positions, and `odd[i]`, the same for odd positions. "Values after i at odd positions" is `odd[n] - odd[i + 1]`.''',
        r'''After removing i, the even sum is `even[i] + (odd[n] - odd[i + 1])` and the odd sum is `odd[i] + (even[n] - even[i + 1])`. Count the indexes where they are equal. O(n) time and space.''',
    ],
    solution=r'''def count_special(nums):
    n = len(nums)
    even = [0] * (n + 1)          # even[i]: sum of nums[j], j < i, j even
    odd = [0] * (n + 1)           # odd[i]: sum of nums[j], j < i, j odd
    for i, x in enumerate(nums):
        even[i + 1] = even[i] + (x if i % 2 == 0 else 0)
        odd[i + 1] = odd[i] + (x if i % 2 == 1 else 0)
    count = 0
    for i in range(n):
        # the values after i move left by one, so even and odd swap
        new_even = even[i] + (odd[n] - odd[i + 1])
        new_odd = odd[i] + (even[n] - even[i + 1])
        if new_even == new_odd:
            count += 1
    return count''',
    explanation=r'''**The idea.** Removing `nums[i]` leaves the values before i where they were, and moves every value after i one position to the left, which swaps even and odd. So the new even sum is the even values before i plus the **odd** values after i, and the new odd sum is the odd values before i plus the **even** values after i. Two prefix arrays, one per parity, give each of those four parts in O(1): "before i" is `even[i]` or `odd[i]`, and "after i" is the total minus everything up to and including i, `odd[n] - odd[i + 1]` or `even[n] - even[i + 1]`.

**Complexity.** One pass to build both arrays and one to test every index: O(n) time and O(n) space. Removing each value and adding up the rest is O(n²), about 10¹⁰ steps for the large tests. The space can be O(1) too: carry the four running sums instead of the arrays.

**Where it is used.** Check digits (ISBN-13 and EAN-13 barcodes weight alternate positions by 1 and 3), alternating sums such as the divisibility test for 11, and any "what if this item were missing" question answered for every item at once.

**Mistakes to avoid.** Forgetting that the values after i swap parity, which gives `even[i] + (even[n] - even[i + 1])`. Using `odd[n] - odd[i]` for "after i", which counts `nums[i]` itself when i is odd. Building one prefix array with a sign per position is fine too, but then the condition must still compare the shifted halves correctly.'''
),
P(
    slug='xor-queries', title='Xor Queries', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='For each range of a 0/1 array, return its XOR and its count of zeros, from two prefix arrays built in one pass.',
    related=[
        {'slug': 'range-sum-queries', 'why': 'The same recipe with sums: one prefix array, two lookups per range.'},
        {'slug': 'xor-of-all-subarrays', 'why': 'XOR over every subarray, by counting how often each value appears.'},
        {'slug': 'single-number', 'why': 'x ^ x = 0, the property that makes prefix XOR work.'},
        {'slug': 'special-index', 'why': 'Two prefix arrays built in the same pass.'},
    ],
    statement=r'''`bits` is a list of 0s and 1s. Write `xor_queries(bits, queries)`. Each query is a pair `[l, r]` (indexes from 0, both ends included). Its answer is a pair `[x, z]`: `x` is the XOR of `bits[l..r]` and `z` is how many of them are 0. Return the answers as a list, in the order of the queries.

- `1 <= len(bits) <= 10**5`, and every value is 0 or 1.
- `1 <= len(queries) <= 10**5`, and `0 <= l <= r < len(bits)` for every query.
- The XOR of 0s and 1s is 1 when the number of 1s is odd, and 0 when it is even.
- The large tests have 100,000 bits and 100,000 queries that cover almost all of them: going through each range is about 10¹⁰ steps.

**Examples**

```python
xor_queries([1, 0, 0, 1, 1, 0, 1],
            [[0, 6], [0, 4], [1, 2], [3, 6]])
# [[0, 3], [1, 2], [0, 2], [1, 1]]
xor_queries([1], [[0, 0]])    # [[1, 0]]
```

In the first example, `bits[0..4]` is `[1, 0, 0, 1, 1]`: three 1s, so the XOR is 1, and two 0s.''',
    starter=r'''def xor_queries(bits, queries):
    """[XOR of bits[l..r], number of 0s in it] for each [l, r]."""
    ...''',
    tests=r'''assert xor_queries([1, 0, 0, 1, 1, 0, 1], [[0, 6], [0, 4], [1, 2], [3, 6]]) == [[0, 3], [1, 2], [0, 2], [1, 1]]
assert xor_queries([1], [[0, 0]]) == [[1, 0]]
assert xor_queries([0], [[0, 0]]) == [[0, 1]], "a single 0"
assert xor_queries([1, 1, 1, 1], [[0, 3], [1, 3], [2, 2]]) == [[0, 0], [1, 0], [1, 0]], "no zeros at all"
assert xor_queries([0, 1, 1, 0, 1], [[1, 4], [0, 0], [4, 4], [2, 3]]) == [[1, 1], [0, 1], [1, 0], [1, 1]], "first and last bit alone"
assert xor_queries([0, 0, 0], [[0, 2], [1, 1]]) == [[0, 3], [0, 1]]
assert xor_queries([1, 0, 1], [[0, 2], [0, 2]]) == [[0, 1], [0, 1]], "the same query twice"
bits = [1, 0, 1]
qs = [[0, 2]]
xor_queries(bits, qs)
assert bits == [1, 0, 1] and qs == [[0, 2]]
n = 10**5
alt = [i % 2 for i in range(n)]
wide = [[k % 100, n - 1 - (k * 7) % 100] for k in range(n)]
ones = [(r + 1) // 2 - l // 2 for l, r in wide]
want = [[c % 2, (r - l + 1) - c] for c, (l, r) in zip(ones, wide)]
assert xor_queries(alt, wide) == want, "100,000 wide queries: O(1) each"
assert xor_queries([0] * n, [[0, n - 1]] * n) == [[0, n]] * n''',
    hints=[
        r'''Build a prefix XOR array `px` with `px[0] = 0` and `px[i + 1] = px[i] ^ bits[i]`. Because x ^ x = 0, the XOR of `bits[l..r]` is `px[r + 1] ^ px[l]`: the first l bits cancel out.''',
        r'''Counting zeros is a prefix sum: `zeros[i + 1] = zeros[i] + (1 - bits[i])`, and the zeros in `bits[l..r]` are `zeros[r + 1] - zeros[l]`.''',
        r'''Build both arrays in the same pass, then answer each query with two lookups per array. O(n + q) time.''',
    ],
    solution=r'''def xor_queries(bits, queries):
    n = len(bits)
    px = [0] * (n + 1)            # px[i]: XOR of bits[0..i-1]
    zeros = [0] * (n + 1)         # zeros[i]: count of 0s in bits[0..i-1]
    for i, b in enumerate(bits):
        px[i + 1] = px[i] ^ b
        zeros[i + 1] = zeros[i] + (1 - b)
    return [[px[r + 1] ^ px[l], zeros[r + 1] - zeros[l]]
            for l, r in queries]''',
    explanation=r'''**The idea.** One pass builds two prefix arrays: `px[i]`, the XOR of the first i bits, and `zeros[i]`, how many of them are 0. A sum is removed by subtraction; a XOR is removed by XOR, because x ^ x = 0. So the XOR of `bits[l..r]` is `px[r + 1] ^ px[l]`, and the zeros in it are `zeros[r + 1] - zeros[l]`. (For 0s and 1s, the XOR is also just "is the count of 1s odd?", and the count of 1s is the length minus the zeros.)

**Complexity.** O(n) to build the arrays and O(1) per query: O(n + q) time and O(n) space. Going through each range is O(n × q), about 10¹⁰ steps for the large tests.

**Where it is used.** Parity checks over a stretch of data (a parity bit is the XOR of the bits it protects), RAID parity across disks, and any repeated "how many of a kind between two points" question: errors between two timestamps, holidays between two dates.

**Mistakes to avoid.** `px[r] ^ px[l]`, which drops `bits[r]`. Subtracting XOR prefixes (`px[r + 1] - px[l]`), which can even give -1. Counting the 1s instead of the 0s. Building one pass per question, or recomputing each range from scratch.'''
),
P(
    slug='subarray-with-least-average', title='Subarray with Least Average', topic='two-pointers-and-sliding-window', difficulty='intermediate', module=LECTURE,
    description='Find where the window of k consecutive values with the least average starts, by sliding one sum along the list.',
    related=[
        {'slug': 'range-sum-queries', 'why': 'Window sums from prefix sums: P[i + k] - P[i].'},
        {'slug': 'minimum-size-subarray-sum', 'why': 'A sliding window whose length changes.'},
        {'slug': 'max-sum-contiguous-subarray', 'why': 'The best subarray of any length, with Kadane\'s algorithm.'},
        {'slug': 'sum-of-all-subarrays', 'why': 'Sums of every subarray, by contribution.'},
    ],
    statement=r'''Write `least_average_start(nums, k)`. Look at every window of `k` consecutive values, `nums[i..i + k - 1]`. Return the start index `i` of the window with the **least average**. If several windows have the least average, return the smallest start index.

- `1 <= k <= len(nums) <= 10**5`, and each value is between `-10**9` and `10**9`.
- The large tests have 100,000 values and windows of 50,000: adding up each window again is about 2.5 × 10⁹ steps.

**Examples**

```python
least_average_start([5, 2, 8, 1, 1, 9, 3, 4], 3)
# 2
least_average_start([1, 2, 1, 2, 1], 2)    # 0
```

In the first example the window sums are 15, 11, 10, 11, 13 and 16, so the window `[8, 1, 1]` at index 2 has the least average, 10 / 3. In the second every window has the same sum, 3, so the first one wins.''',
    starter=r'''def least_average_start(nums, k):
    """Start of the first window of k values with the least average."""
    ...''',
    tests=r'''assert least_average_start([5, 2, 8, 1, 1, 9, 3, 4], 3) == 2
assert least_average_start([1, 2, 1, 2, 1], 2) == 0, "every window ties: the first one"
assert least_average_start([4, 1, 7, 2, 6, 3], 3) == 1
assert least_average_start([4, 2, 7, 2], 1) == 1, "k = 1: the first smallest value"
assert least_average_start([6, 3, 9], 3) == 0, "k = n: one window"
assert least_average_start([8], 1) == 0
assert least_average_start([9, 8, 7, 1, 1], 2) == 3, "the last window"
assert least_average_start([5, 1, 1, 5, 1, 1], 2) == 1, "windows 1 and 4 tie: the first one"
assert least_average_start([3, -4, 2, -4, 5], 2) == 1, "negative values"
assert least_average_start([2, 9, 1, 1, 1, 9, 2], 3) == 2
assert least_average_start([10, 0, 0, 10], 2) == 1
nums = [5, 2, 8, 1]
least_average_start(nums, 2)
assert nums == [5, 2, 8, 1]
n = 10**5
assert least_average_start(list(range(n, 0, -1)), n // 2) == n // 2, "falling values: the last window"
assert least_average_start([3] * n, n // 2) == 0, "50,001 equal windows"
dip = [7] * n
dip[61_234] = 0
assert least_average_start(dip, 1000) == 60_235, "1,000 windows hold the 0: the first of them"''',
    hints=[
        r'''Every window has the same length k, so the least average is the least **sum**: you never need to divide.''',
        r'''Moving the window one step to the right adds the value that comes in and removes the one that leaves: `window += nums[i] - nums[i - k]`.''',
        r'''Start with the sum of the first k values at index 0. Slide to the end, and update the best only when a window is strictly smaller, so ties keep the first one. O(n) time, O(1) extra space.''',
    ],
    solution=r'''def least_average_start(nums, k):
    window = sum(nums[:k])        # the first window
    best, best_start = window, 0
    for i in range(k, len(nums)):
        window += nums[i] - nums[i - k]   # nums[i] in, nums[i - k] out
        if window < best:         # strictly less: ties keep the first
            best, best_start = window, i - k + 1
    return best_start''',
    explanation=r'''**The idea.** All windows have k values, so comparing averages is the same as comparing sums: skip the division and its rounding. Compute the first window's sum, then slide: each step right adds the value that enters (`nums[i]`) and subtracts the one that leaves (`nums[i - k]`). The window ending at i starts at `i - k + 1`. Update the best only on a strictly smaller sum, so a tie keeps the earlier window.

**Complexity.** O(n) time and O(1) extra space. A prefix array works too (the window at i has sum `P[i + k] - P[i]`) with O(n) space. Adding up every window again is O(n × k), about 2.5 × 10⁹ steps for the large tests.

**Where it is used.** Moving averages on dashboards (a 7-day average of sales, a 5-minute average of CPU load), finding the quietest hour to run maintenance, or the cheapest run of k consecutive days to book.

**Mistakes to avoid.** `<=` instead of `<`, which keeps the last of several equal windows. Removing `nums[i - k + 1]` instead of `nums[i - k]`. Returning `i - k` or `i` instead of the window's start. A loop that stops one window early. Dividing by k and comparing floats: it works for these values but adds rounding for nothing.'''
),
P(
    slug='minimum-absolute-difference', title='Minimum Absolute Difference', topic='binary-search-and-sorting', difficulty='beginner', module=LECTURE,
    description='Find the smallest gap between any two values of a list by sorting first and comparing only neighbours.',
    related=[
        {'slug': 'count-close-pairs', 'why': 'Pairs at most k apart in a sorted list, with two pointers.'},
        {'slug': 'three-sum', 'why': 'Another problem that becomes easy once the list is sorted.'},
        {'slug': 'merge-sorted-array', 'why': 'Working with sorted order.'},
        {'slug': 'subarray-with-least-average', 'why': 'Carrying one best value along a single pass.'},
    ],
    statement=r'''Write `min_abs_difference(nums)`. Return the smallest value of `abs(nums[i] - nums[j])` over all pairs of different indexes `i` and `j`.

- `2 <= len(nums) <= 10**5`, and each value is between `-10**9` and `10**9`.
- Values can repeat; two equal values are 0 apart.
- Do not change the list you are given.
- The large tests have 100,000 values: comparing every pair is about 5 × 10⁹ steps.

**Examples**

```python
min_abs_difference([14, 3, 9, 22, 7, 11])    # 2
min_abs_difference([-4, 8, 3])               # 5
min_abs_difference([6, 2, 9, 2])            # 0
```

In the first example the sorted order is 3, 7, 9, 11, 14, 22, and the closest neighbours are 7 and 9 (or 9 and 11).''',
    starter=r'''def min_abs_difference(nums):
    """Smallest absolute difference between two values of nums."""
    ...''',
    tests=r'''assert min_abs_difference([14, 3, 9, 22, 7, 11]) == 2
assert min_abs_difference([-4, 8, 3]) == 5
assert min_abs_difference([6, 2, 9, 2]) == 0, "a repeated value"
assert min_abs_difference([1, 10]) == 9, "two values"
assert min_abs_difference([1, 10, 2]) == 1, "the closest pair is not next to each other"
assert min_abs_difference([-10, -3, 4]) == 7
assert min_abs_difference([-1, 1]) == 2, "across zero"
assert min_abs_difference([100, 1, 2, 50]) == 1, "the first two in sorted order"
assert min_abs_difference([1, 60, 100, 99]) == 1, "the last two in sorted order"
assert min_abs_difference([5, 30, 18, 6]) == 1
assert min_abs_difference([-10**9, 10**9]) == 2 * 10**9
nums = [14, 3, 9, 22, 7, 11]
min_abs_difference(nums)
assert nums == [14, 3, 9, 22, 7, 11], "the given list is not changed"
n = 10**5
spread = [((i * 7919) % n) * 1000 for i in range(n)]
assert min_abs_difference(spread) == 1000, "100,000 multiples of 1,000 in mixed order"
assert min_abs_difference(spread + [37_000_003]) == 3, "one value 3 above a multiple of 1,000"''',
    hints=[
        r'''In sorted order, if x <= y <= z then z - x >= y - x: a value's closest partner is always one of its neighbours.''',
        r'''Sort a **copy** with `sorted(nums)`; `nums.sort()` would change the caller's list.''',
        r'''Walk the sorted copy once, carrying the smallest gap between neighbours. O(n log n) for the sort, O(n) for the walk.''',
    ],
    solution=r'''def min_abs_difference(nums):
    s = sorted(nums)              # a copy: the given list is not changed
    best = s[1] - s[0]
    for i in range(2, len(s)):
        best = min(best, s[i] - s[i - 1])   # only neighbours matter
    return best''',
    explanation=r'''**The idea.** Comparing all pairs is O(n²). After sorting, only neighbours can be closest: for x ≤ y ≤ z, z - x = (z - y) + (y - x) ≥ y - x, so any pair that is not adjacent has an adjacent pair inside it that is at least as close. Sort a copy, then carry the smallest gap between neighbours along one walk. Sorted gaps are never negative, so no `abs` is needed.

**Complexity.** O(n log n) time for the sort and O(n) for the walk; O(n) extra space for the sorted copy. Comparing every pair is about 5 × 10⁹ steps for the large tests.

**Where it is used.** Finding two events closer than a threshold (log lines, transactions, sensor readings), spotting near-duplicate prices or timestamps, and the first step of merging intervals: sort, then look at neighbours.

**Mistakes to avoid.** Comparing neighbours without sorting first. Sorting the caller's list in place with `nums.sort()`. Starting `best` at 0, which no gap can beat. A loop that misses the first or the last pair.'''
),
P(
    slug='divisible-subarray-sums', title='Divisible Subarray Sums', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Count the subarrays whose sum is divisible by k, among up to 2 × 10¹⁰ of them, by pairing prefix sums with the same remainder (online assessment).',
    related=[
        {'slug': 'even-sum-subarrays', 'why': 'The case k = 2, counted by grouping subarrays by their end.'},
        {'slug': 'subarray-sum-equals-k', 'why': 'Pairing prefix sums with a hash map, for an exact sum.'},
        {'slug': 'range-sum-queries', 'why': 'A subarray sum as the difference of two prefix sums.'},
        {'slug': 'special-subsequences-ag', 'why': 'Counting pairs by carrying a count forward.'},
    ],
    statement=r'''Write `count_divisible(nums, k)`. Return how many subarrays (runs of one or more consecutive values) have a sum that is divisible by `k`. A sum of 0 is divisible by every `k`.

- `1 <= len(nums) <= 2 * 10**5`, and each value is between `-10**9` and `10**9`.
- `1 <= k <= 2 * 10**5`.
- An online-assessment problem: the large tests have 200,000 values, so there are about 2 × 10¹⁰ subarrays. Visiting them is far too slow, even with a running sum.

**Examples**

```python
count_divisible([3, 1, 2, 5, 1], 3)    # 6
count_divisible([-1, 5], 5)            # 1
```

In the first example the six subarrays are `[3]`, `[1, 2]`, `[5, 1]`, `[3, 1, 2]`, `[1, 2, 5, 1]` and the whole list, with sums 3, 3, 6, 6, 9 and 12. Only `[5]` counts in the second: the other sums, -1 and 4, are not multiples of 5.''',
    starter=r'''def count_divisible(nums, k):
    """Number of subarrays whose sum is divisible by k."""
    ...''',
    tests=r'''assert count_divisible([3, 1, 2, 5, 1], 3) == 6
assert count_divisible([-1, 5], 5) == 1, "-1 and 4 leave the same remainder mod 5"
assert count_divisible([-1, -4], 5) == 1, "the whole list: -5"
assert count_divisible([4, 2, 6], 1) == 6, "k = 1: every subarray"
assert count_divisible([0, 0, 0], 7) == 6, "sums of 0"
assert count_divisible([7], 7) == 1
assert count_divisible([7], 2) == 0
assert count_divisible([1, 2, 3, 4, 5], 5) == 4
assert count_divisible([2, -2, 2], 2) == 6
assert count_divisible([-3, 6, -9, 4], 3) == 6, "negative prefix sums"
assert count_divisible([5, -10, 3, 7, -2, 8], 4) == 4
assert count_divisible([10**9, 10**9], 2 * 10**5) == 3
nums = [3, 1, 2]
count_divisible(nums, 3)
assert nums == [3, 1, 2]
n = 2 * 10**5
assert count_divisible([1] * n, 7) == sum(n - L + 1 for L in range(7, n + 1, 7)), "a run of ones: lengths divisible by 7"
assert count_divisible([-3] * n, 6) == sum(n - L + 1 for L in range(2, n + 1, 2)), "a sum of -3L is divisible by 6 when L is even"
assert count_divisible([0] * n, 2 * 10**5) == n * (n + 1) // 2, "every one of 20,000,100,000 subarrays"''',
    hints=[
        r'''The subarray `nums[l..r]` has sum `P[r + 1] - P[l]`, where P is the prefix sum array with `P[0] = 0`. It is divisible by k exactly when `P[r + 1]` and `P[l]` leave the **same remainder** when divided by k.''',
        r'''So count, for each remainder, how many prefix sums have it. Walking the list, each new prefix pairs with every earlier prefix that has the same remainder. Remember the empty prefix `P[0] = 0`, remainder 0.''',
        r'''Keep `seen = [0] * k` with `seen[0] = 1`. For each value: update the running sum, take `r = prefix % k`, add `seen[r]` to the answer, then add 1 to `seen[r]`. In Python `%` never gives a negative remainder; in JavaScript, Java and C++ use `((p % k) + k) % k`.''',
    ],
    solution=r'''def count_divisible(nums, k):
    seen = [0] * k                # seen[r]: prefixes with remainder r
    seen[0] = 1                   # the empty prefix P[0] = 0
    prefix = count = 0
    for x in nums:
        prefix += x
        r = prefix % k            # in Python, never negative
        count += seen[r]          # pair with each earlier prefix like it
        seen[r] += 1
    return count''',
    explanation=r'''**The idea.** Every subarray `nums[l..r]` is the difference of two prefix sums, `P[r + 1] - P[l]`, and a difference is divisible by k exactly when both prefixes leave the same remainder. So the subarrays are the pairs of prefixes with equal remainders. Walk the list carrying the prefix sum and a count of the remainders seen so far, starting with one prefix of remainder 0 (the empty prefix). Each new prefix pairs with every earlier one that has its remainder.

**Complexity.** O(n) time and O(k) space. There are n(n + 1)/2 subarrays, about 2 × 10¹⁰ here, so even an O(n²) loop with a running sum is far too slow.

**Where it is used.** Splitting a stream into pieces whose totals fit a fixed unit (crates of k bottles, batches of k bytes), cyclic schedules (a run of days whose total shift is a whole number of weeks), and the same pairing idea with a hash map for an exact target sum, which is the next step.

**Mistakes to avoid.** Forgetting the empty prefix (`seen[0] = 1`), which misses every subarray that starts at index 0. Adding to `seen[r]` before counting, which pairs a prefix with itself. Using `abs(prefix) % k`, which gives -1 and 4 different remainders mod 5. In JavaScript, Java and C++, using `p % k` as an index when it can be negative.'''
),
]
