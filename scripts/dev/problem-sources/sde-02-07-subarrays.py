# SDE Program, track 02, lecture 07 (Subarrays). The problem map sets nothing for this lecture's day, so these cover it: two map
# problems from the neighbouring days that this lecture teaches (Max Sum Contiguous Subarray, Sum of All Subarrays), four more on
# enumerating, the contribution technique and grouping by the end index, and one online-assessment style problem.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-02-07-subarrays.py
LECTURE = 'sde-program/02-problem-solving-foundations-1/07-subarrays/README.md'

PROBLEMS = [
P(
    slug='all-subarrays', title='All Subarrays', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='List every non-empty subarray of a list, ordered by start and then by end, each as a new list.',
    related=[
        {'slug': 'subsets', 'why': 'The same kind of listing for subsets: 2^n of them instead of n(n + 1)/2.'},
        {'slug': 'sum-of-all-subarrays', 'why': 'A total over all these subarrays, without listing any of them.'},
        {'slug': 'is-subsequence', 'why': 'Subarrays are contiguous; subsequences allow gaps.'},
    ],
    statement=r'''Write `all_subarrays(nums)`. Return every **non-empty subarray** (contiguous piece) of `nums`, as a list of lists, in this order: by start index, and for the same start, by end index.

- `0 <= len(nums) <= 100`.
- Each subarray must be a new list: changing one must not change `nums`.

**Examples**

```python
all_subarrays([1, 2, 3])
# [[1], [1, 2], [1, 2, 3],
#  [2], [2, 3], [3]]
all_subarrays([7])    # [[7]]
all_subarrays([])     # []
```

A list of n items has n(n + 1) / 2 non-empty subarrays: 6 for n = 3.''',
    starter=r'''def all_subarrays(nums):
    """Every non-empty subarray, by start then by end."""
    ...''',
    tests=r'''assert all_subarrays([1, 2, 3]) == [[1], [1, 2], [1, 2, 3], [2], [2, 3], [3]], "by start, then by end"
assert all_subarrays([7]) == [[7]]
assert all_subarrays([]) == [], "an empty list has no non-empty subarrays"
assert all_subarrays([5, 5]) == [[5], [5, 5], [5]], "equal values at different positions are different subarrays"
assert all_subarrays([1, 2, 3, 4])[3] == [1, 2, 3, 4] and all_subarrays([1, 2, 3, 4])[4] == [2]
assert [] not in all_subarrays([1, 2]), "no empty subarray"
nums = [4, 8, 1]
out = all_subarrays(nums)
assert len(out) == 6
out[2].append(99)
assert nums == [4, 8, 1], "the whole-list subarray must be a copy, not nums itself"
out2 = all_subarrays(list(range(100)))
assert len(out2) == 100 * 101 // 2, "n(n + 1) / 2 subarrays"
assert out2[0] == [0] and out2[99] == list(range(100)) and out2[100] == [1] and out2[-1] == [99]
assert all(s == list(range(s[0], s[0] + len(s))) for s in out2), "every subarray is contiguous"''',
    hints=[
        r'''A subarray is fixed by a start index `i` and an end index `j` with `i <= j`.''',
        r'''Use two loops: `i` from 0 to n - 1, and inside it `j` from `i` to n - 1. That visits the pairs in exactly the required order.''',
        r'''For each pair, append `nums[i:j + 1]`. A slice is a new list, so changing it never changes `nums`. The answer holds about n³ / 6 items in total, the size of the output itself.''',
    ],
    solution=r'''def all_subarrays(nums):
    n = len(nums)
    out = []
    for i in range(n):               # start
        for j in range(i, n):        # end, from the start onwards
            out.append(nums[i:j + 1])
    return out''',
    explanation=r'''**The idea.** Every non-empty subarray is a pair (start i, end j) with i ≤ j. Two loops, the outer one over i and the inner one over j starting at i, produce the pairs in the required order, and a slice turns each pair into a new list.

**Complexity.** There are n(n + 1) / 2 pairs, and copying the subarray for a pair costs its length, so building the whole answer is O(n³) time and O(n³) space: about n³ / 6 items. That is the size of the output, so no method can do better while returning every subarray. It is also why real problems never ask you to list them for large n: they ask for a total, a best or a count, which the contribution technique or Kadane's algorithm reaches without the list.

**Where it is used.** Listing is the brute force you write first, to check a clever solution on small inputs: the slow, obviously correct version that a fast solution must agree with.

**Mistakes to avoid.** Starting `j` at 0, which produces empty slices and repeats. Stopping `j` at n - 2, which misses every subarray that ends at the last item. Appending `nums` itself for the whole-list subarray, so that changing it changes the input.'''
),
P(
    slug='longest-increasing-subarray', title='Longest Increasing Subarray', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Find the length of the longest strictly increasing run, carrying the run length from one index to the next.',
    related=[
        {'slug': 'longest-increasing-subsequence', 'why': 'The subsequence version: gaps allowed, and much harder.'},
        {'slug': 'max-sum-contiguous-subarray', 'why': 'Another best subarray found by carrying one value per index.'},
        {'slug': 'even-sum-subarrays', 'why': 'Counting subarrays grouped by where they end.'},
    ],
    statement=r'''Write `longest_increasing_run(nums)`. Return the length of the longest **subarray** (contiguous) in which every value is **strictly greater** than the one before it.

- `0 <= len(nums) <= 10**5`. An empty list has no run: return 0.
- A single value is an increasing run of length 1.
- The large tests have 100,000 values: extending a run from every start is too slow.

**Examples**

```python
longest_increasing_run([1, 3, 5, 4, 7])   # 3
longest_increasing_run([2, 2, 2])         # 1
longest_increasing_run([5, 4, 3])         # 1
longest_increasing_run([])                # 0
```

In the first example, the run is [1, 3, 5]. A **subsequence** such as [1, 3, 4, 7] does not count: it skips the 5.''',
    starter=r'''def longest_increasing_run(nums):
    """Length of the longest strictly increasing subarray."""
    ...''',
    tests=r'''assert longest_increasing_run([1, 3, 5, 4, 7]) == 3
assert longest_increasing_run([2, 2, 2]) == 1, "equal values do not increase"
assert longest_increasing_run([5, 4, 3]) == 1, "each value alone is a run of 1"
assert longest_increasing_run([]) == 0, "no values, no run"
assert longest_increasing_run([7]) == 1
assert longest_increasing_run([1, 2, 3, 4]) == 4, "the run can end at the last value"
assert longest_increasing_run([3, 1, 2, 3, 0, 1]) == 3
assert longest_increasing_run([1, 3, 2, 4, 3, 5]) == 2, "a subsequence of length 4 exists, but runs are contiguous"
assert longest_increasing_run([-5, -3, -1, -2]) == 3
assert longest_increasing_run([1, 2, 2, 3, 4]) == 3, "the 2, 2 breaks the run"
nums = [2, 1, 3]
assert longest_increasing_run(nums) == 2 and nums == [2, 1, 3]
assert longest_increasing_run(list(range(10**5))) == 10**5, "100,000 values in one run: one pass"
assert longest_increasing_run(list(range(10**5, 0, -1))) == 1
saw = [i % 1000 for i in range(10**5)]
assert longest_increasing_run(saw) == 1000''',
    hints=[
        r'''Group the runs by where they **end**. The longest increasing run ending at index i is easy to get from the one ending at i - 1.''',
        r'''If `nums[i] > nums[i - 1]`, the run ending at i is one longer than the run ending at i - 1; otherwise a new run of length 1 starts at i.''',
        r'''Carry the current run length in one variable and keep the best seen. Update the best at every index, so a run that reaches the end of the list is counted. One pass: O(n) time, O(1) extra space.''',
    ],
    solution=r'''def longest_increasing_run(nums):
    if not nums:
        return 0
    best = run = 1                   # run = length ending at index i
    for i in range(1, len(nums)):
        run = run + 1 if nums[i] > nums[i - 1] else 1
        best = max(best, run)
    return best''',
    explanation=r'''**The idea.** Group the runs by their last index. The longest increasing run ending at i either extends the one ending at i - 1 (when `nums[i] > nums[i - 1]`) or is just `nums[i]` on its own. So one number, the current run length, carries everything you need from one index to the next, and the answer is the largest value it reaches.

**Complexity.** One pass, O(n) time, O(1) extra space. Extending a run from every start is O(n²) on an increasing list: 5 × 10⁹ steps for the large test.

**Where it is used.** "Longest streak" questions: the longest stretch of days with rising sales, consecutive successful deploys, an unbroken chain of increasing version numbers. Contrast it with the longest increasing **subsequence**, where gaps are allowed and the best answer needs dynamic programming or binary search: the same words, a very different problem.

**Mistakes to avoid.** Using `>=`, which lets equal values continue a run. Resetting the run to 0 instead of 1. Updating `best` only when a run breaks, which misses a run that lasts to the end of the list. Comparing with the first value of the run instead of the one just before.'''
),
P(
    slug='sum-of-all-subarrays', title='Sum of All Subarrays', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Add up the sums of every subarray in one pass, by counting how many subarrays contain each value.',
    related=[
        {'slug': 'xor-of-all-subarrays', 'why': 'The same counting, with XOR instead of addition: only the parity of the count matters.'},
        {'slug': 'all-subarrays', 'why': 'The subarrays this total is over, listed one by one.'},
        {'slug': 'range-sum', 'why': 'Another sum over many terms turned into one formula.'},
        {'slug': 'subarray-sum-equals-k', 'why': 'Counting the subarrays with one particular sum, using prefix sums.'},
    ],
    statement=r'''Write `sum_of_all_subarrays(nums)`. For every non-empty subarray (contiguous piece) of `nums`, take its sum; return the total of all those sums.

- `1 <= len(nums) <= 10**5`, and each value is between `-10**9` and `10**9`.
- There are about 5 × 10⁹ subarrays for the largest input: you cannot visit them one by one.
- Return the exact total (Python integers do not overflow).

**Examples**

```python
sum_of_all_subarrays([1, 2, 3])   # 20
sum_of_all_subarrays([2, 5, 1])   # 29
sum_of_all_subarrays([-1, -2])    # -6
```

For `[1, 2, 3]`: 1 + 3 + 6 + 2 + 5 + 3 = 20.''',
    starter=r'''def sum_of_all_subarrays(nums):
    """Total of the sums of every non-empty subarray."""
    ...''',
    tests=r'''assert sum_of_all_subarrays([1, 2, 3]) == 20, "1 + 3 + 6 + 2 + 5 + 3"
assert sum_of_all_subarrays([2, 5, 1]) == 29
assert sum_of_all_subarrays([-1, -2]) == -6, "-1 + -3 + -2"
assert sum_of_all_subarrays([7]) == 7
assert sum_of_all_subarrays([5, -5]) == 0, "5 + 0 + -5"
assert sum_of_all_subarrays([3, 1, 4, 1, 5]) == 92
assert sum_of_all_subarrays([10**9] * 3) == 10 * 10**9, "counts 3, 4, 3"
nums = [1, 2, 3]
sum_of_all_subarrays(nums)
assert nums == [1, 2, 3]
n = 10**5
assert sum_of_all_subarrays([1] * n) == n * (n + 1) * (n + 2) // 6, "100,000 values: count contributions, do not list subarrays"
wave = [(i * 7919) % 2001 - 1000 for i in range(n)]
pp = [0]
for x in wave:
    pp.append(pp[-1] + x)
want = sum((2 * j - n) * pp[j] for j in range(n + 1))
assert sum_of_all_subarrays(wave) == want, "negative and positive values, n = 100,000"''',
    hints=[
        r'''Do not visit the subarrays. Ask instead: how many subarrays contain `nums[i]`? Each of them adds `nums[i]` once to the total.''',
        r'''A subarray contains index i when it starts at one of 0, 1, ..., i (that is i + 1 choices) and ends at one of i, i + 1, ..., n - 1 (n - i choices).''',
        r'''So the total is the sum over i of `nums[i] * (i + 1) * (n - i)`. One pass: O(n) time, O(1) extra space.''',
    ],
    solution=r'''def sum_of_all_subarrays(nums):
    n = len(nums)
    total = 0
    for i, x in enumerate(nums):
        total += x * (i + 1) * (n - i)   # x is in (i + 1)(n - i) of them
    return total''',
    explanation=r'''**The idea.** This is the **contribution technique**. Instead of adding up each subarray, count how many subarrays each value appears in. Value `nums[i]` is in every subarray that starts at or before i and ends at or after i: (i + 1) starts times (n - i) ends. Each of those subarrays adds `nums[i]` once, so it contributes `nums[i] × (i + 1) × (n - i)` to the total.

**Complexity.** One pass: O(n) time, O(1) extra space. Visiting the subarrays with a running sum is O(n²), about 5 × 10⁹ additions for n = 10⁵, far too slow. The total can reach about 1.7 × 10²³: fine for Python's integers, but in Java or C++ it overflows 64 bits, so such problems usually ask for the answer modulo 10⁹ + 7.

**Where it is used.** Any "total over all ranges" question: how often each day appears across all date-range reports, the expected sum of a random range, the average over all windows. The same counting with a parity check answers the XOR version.

**Mistakes to avoid.** Off-by-one counts: `i * (n - i)` or `(i + 1) * (n - i - 1)` each miss a start or an end. Listing the subarrays with slices (O(n³)). Forgetting that negative values contribute negatively, by filtering them out.'''
),
P(
    slug='xor-of-all-subarrays', title='XOR of All Subarray XORs', topic='math-and-bits', difficulty='intermediate', module=LECTURE,
    description='Combine the XORs of every subarray by asking whether each value appears an odd or an even number of times.',
    related=[
        {'slug': 'sum-of-all-subarrays', 'why': 'The same contribution count, with addition instead of XOR.'},
        {'slug': 'single-number', 'why': 'x ^ x = 0: values that appear an even number of times cancel out.'},
        {'slug': 'all-subarrays', 'why': 'The subarrays themselves, listed one by one.'},
    ],
    statement=r'''For every non-empty subarray of `nums`, compute the XOR of its values. Write `xor_of_subarray_xors(nums)`: return the XOR of all those results.

- `1 <= len(nums) <= 10**5`, and each value is between `0` and `10**9`.
- The large tests have 100,000 values: there are about 5 × 10⁹ subarrays.

**Examples**

```python
xor_of_subarray_xors([1, 2, 3])      # 2
xor_of_subarray_xors([4, 5, 7, 5])   # 0
xor_of_subarray_xors([9])            # 9
```

For `[1, 2, 3]` the subarray XORs are 1, 3, 0, 2, 1 and 3, and 1 ^ 3 ^ 0 ^ 2 ^ 1 ^ 3 = 2.''',
    starter=r'''def xor_of_subarray_xors(nums):
    """XOR of the XOR of every non-empty subarray."""
    ...''',
    tests=r'''assert xor_of_subarray_xors([1, 2, 3]) == 2
assert xor_of_subarray_xors([4, 5, 7, 5]) == 0, "an even length: every value appears an even number of times"
assert xor_of_subarray_xors([9]) == 9
assert xor_of_subarray_xors([8, 8]) == 0
assert xor_of_subarray_xors([1, 2, 3, 4, 5]) == 7, "odd length: the values at even positions, 1 ^ 3 ^ 5"
assert xor_of_subarray_xors([6, 0, 6]) == 0, "6 ^ 6 cancels"
assert xor_of_subarray_xors([5, 9, 12]) == 5 ^ 12
assert xor_of_subarray_xors([2, 2, 2, 2, 2, 2]) == 0
nums = [1, 2, 3]
xor_of_subarray_xors(nums)
assert nums == [1, 2, 3]
odd = [(i * 7919 + 13) % (10**9 + 1) for i in range(10**5 - 1)]
want = 0
for i in range(0, len(odd), 2):
    want ^= odd[i]
assert xor_of_subarray_xors(odd) == want, "99,999 values: decide each value by the parity of its count"
even = [(i * 104729) % 10**9 for i in range(10**5)]
assert xor_of_subarray_xors(even) == 0''',
    hints=[
        r'''XOR is like addition where pairs cancel: x ^ x = 0. So in the final answer, a value appearing an even number of times disappears, and one appearing an odd number of times survives once.''',
        r'''Value `nums[i]` appears in (i + 1) × (n - i) subarrays, as in the sum version. Only its parity matters.''',
        r'''XOR together the values whose count (i + 1) × (n - i) is odd. (Looking closer: (i + 1) + (n - i) = n + 1, so when n is even one factor is always even and the answer is 0; when n is odd the count is odd exactly at the even indexes.)''',
    ],
    solution=r'''def xor_of_subarray_xors(nums):
    n = len(nums)
    result = 0
    for i, x in enumerate(nums):
        if (i + 1) * (n - i) % 2 == 1:   # in an odd number of subarrays
            result ^= x
    return result''',
    explanation=r'''**The idea.** The contribution technique again, with XOR. Value `nums[i]` is in (i + 1)(n - i) subarrays, so it is XORed into the answer that many times. Because x ^ x = 0, an even count cancels completely and an odd count leaves x once. So the answer is the XOR of the values whose count is odd.

**A shortcut.** The two factors add up to n + 1. If n is even, n + 1 is odd, so one factor is even and every count is even: the answer is always 0. If n is odd, both factors are odd exactly when i is even: the answer is the XOR of the values at even indexes.

**Complexity.** One pass, O(n) time, O(1) extra space; the brute force over all subarrays is O(n²) with a running XOR, too slow for 10⁵ values.

**Where it is used.** Parity arguments like this one appear in checksums (a single parity bit detects any odd number of flipped bits), in RAID parity across disks, and in many interview puzzles where XOR cancels pairs.

**Mistakes to avoid.** XORing the values at even indexes even when n is even: then the answer must be 0. Using the count `i * (n - i)`, which is off by one. Adding the values instead of XORing them.'''
),
P(
    slug='max-sum-contiguous-subarray', title='Max Sum Contiguous Subarray', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description="Find the largest sum of any non-empty contiguous subarray in one pass with Kadane's algorithm, including when every value is negative.",
    related=[
        {'slug': 'best-time-to-buy-and-sell-stock', 'why': 'Kadane on the daily price changes, in disguise.'},
        {'slug': 'longest-increasing-subarray', 'why': 'Another best subarray found by carrying one value per index.'},
        {'slug': 'sum-of-all-subarrays', 'why': 'A total over all subarrays instead of the best one.'},
        {'slug': 'minimum-size-subarray-sum', 'why': 'A best subarray under a sum condition, with two pointers.'},
    ],
    statement=r'''Write `max_subarray_sum(nums)`. Return the largest sum of any **non-empty** subarray (contiguous piece) of `nums`.

- `1 <= len(nums) <= 10**5`, and each value is between `-10**9` and `10**9`.
- The subarray must contain at least one value, so if every value is negative the answer is negative.
- The large tests have 100,000 values: trying every subarray is too slow.

**Examples**

```python
max_subarray_sum([-2, 1, -3, 4, -1, 2, 1, -5, 4])
# 6, from [4, -1, 2, 1]
max_subarray_sum([-3, -1, -2])    # -1
max_subarray_sum([5, -1, 5])      # 9
```''',
    starter=r'''def max_subarray_sum(nums):
    """Largest sum of a non-empty contiguous subarray."""
    ...''',
    tests=r'''assert max_subarray_sum([-2, 1, -3, 4, -1, 2, 1, -5, 4]) == 6, "[4, -1, 2, 1]"
assert max_subarray_sum([-3, -1, -2]) == -1, "all negative: the best is one value, not the empty subarray"
assert max_subarray_sum([5, -1, 5]) == 9, "a small dip is worth crossing"
assert max_subarray_sum([5, -6, 5]) == 5, "a big dip is not"
assert max_subarray_sum([7]) == 7
assert max_subarray_sum([-7]) == -7
assert max_subarray_sum([1, 2, 3]) == 6, "all positive: the whole list"
assert max_subarray_sum([0, 0, 0]) == 0
assert max_subarray_sum([-1, 0, -2]) == 0
assert max_subarray_sum([2, -3, 4, -1, 2, -6, 3]) == 5, "[4, -1, 2]"
assert max_subarray_sum([-5, 10**9, -1, 10**9]) == 2 * 10**9 - 1
nums = [3, -2, 3]
assert max_subarray_sum(nums) == 4 and nums == [3, -2, 3]
n = 10**5
assert max_subarray_sum([-(10**9)] * n) == -(10**9)
assert max_subarray_sum([1] * n) == n
wave = [(i * 7919) % 2001 - 1000 for i in range(n)]
best = here = wave[0]
for x in wave[1:]:
    here = max(x, here + x)
    best = max(best, here)
assert max_subarray_sum(wave) == best, "100,000 mixed values in one pass"
dip = [10**9] * 1000 + [-1] * 98000 + [10**9] * 1000
assert max_subarray_sum(dip) == 2 * 10**12 - 98000, "worth crossing a long shallow dip"''',
    hints=[
        r'''Group the subarrays by where they end. What is the best sum of a subarray that ends exactly at index i?''',
        r'''It is either `nums[i]` alone, or `nums[i]` added to the best sum ending at i - 1. The second is better exactly when that previous best is positive.''',
        r'''Keep `here` (best sum ending here) and `best` (best anywhere), both starting at `nums[0]`, not 0, because the subarray must be non-empty. One pass: O(n) time, O(1) extra space.''',
    ],
    solution=r'''def max_subarray_sum(nums):
    here = best = nums[0]            # non-empty: start from a real value
    for x in nums[1:]:
        here = x if here < 0 else here + x
        best = max(best, here)
    return best''',
    explanation=r'''**The idea.** This is **Kadane's algorithm**. Let `here` be the best sum of a subarray ending exactly at the current index. A subarray ending at i is either `nums[i]` alone or extends a subarray ending at i - 1, and the best way to extend is from the best one ending at i - 1. So `here` becomes `nums[i]` if the previous `here` is negative (a negative past only lowers the sum), and `here + nums[i]` otherwise. Every subarray ends somewhere, so the best of all `here` values is the answer.

**Complexity.** One pass: O(n) time, O(1) extra space. Trying every subarray with a running sum is O(n²), 5 × 10⁹ steps for the large tests; adding each one up from scratch is O(n³).

**Where it is used.** The best (or, with the comparisons flipped, the worst) stretch of a time series: price changes, profit and loss, scores along a DNA sequence. Run on the column sums of every pair of rows, it finds the best rectangle in a grid in O(n³).

**Mistakes to avoid.** Starting `here` or `best` at 0: for an all-negative list that returns 0, the sum of the empty subarray, which is not allowed here. Writing `here = max(0, here + x)`: the same mistake in another form. Updating `best` before `here`, which is always one step behind.'''
),
P(
    slug='even-sum-subarrays', title='Even Sum Subarrays', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Count the subarrays with an even sum among 2 × 10^10 candidates, by carrying even and odd counts from each index to the next (online assessment).',
    related=[
        {'slug': 'longest-increasing-subarray', 'why': 'The same "group by where it ends" idea, carrying one length.'},
        {'slug': 'subarray-sum-equals-k', 'why': 'Counting subarrays with a given sum, with prefix sums and a hash map.'},
        {'slug': 'sum-of-all-subarrays', 'why': 'Another question about all subarrays answered without listing them.'},
        {'slug': 'rotate-and-query', 'why': 'The previous lecture\'s online-assessment problem: big input, one pass.'},
    ],
    statement=r'''Write `count_even_sum_subarrays(nums)`. Return how many non-empty subarrays (contiguous pieces) of `nums` have an **even** sum.

- `1 <= len(nums) <= 2 * 10**5`, and each value is between `-10**9` and `10**9`.
- An online-assessment problem: the large tests have 200,000 values, about 2 × 10¹⁰ subarrays. Checking them one by one runs out of time.

**Examples**

```python
count_even_sum_subarrays([1, 2, 3])    # 2
count_even_sum_subarrays([2, 4])       # 3
count_even_sum_subarrays([1, 1])       # 1
count_even_sum_subarrays([-3, 5, 2])   # 3
```

For `[1, 2, 3]` the sums are 1, 3, 6, 2, 5 and 3: two of them, 6 and 2, are even.''',
    starter=r'''def count_even_sum_subarrays(nums):
    """How many non-empty subarrays have an even sum."""
    ...''',
    tests=r'''assert count_even_sum_subarrays([1, 2, 3]) == 2, "[1, 2, 3] and [2]"
assert count_even_sum_subarrays([2, 4]) == 3, "all even: every subarray"
assert count_even_sum_subarrays([1, 1]) == 1, "only [1, 1]"
assert count_even_sum_subarrays([-3, 5, 2]) == 3, "negative odd values are odd too"
assert count_even_sum_subarrays([7]) == 0
assert count_even_sum_subarrays([0]) == 1, "0 is even"
assert count_even_sum_subarrays([1, 2, 1, 2]) == 4
assert count_even_sum_subarrays([-2, -4, -6]) == 6
nums = [1, 2, 3]
count_even_sum_subarrays(nums)
assert nums == [1, 2, 3]
n = 2 * 10**5
assert count_even_sum_subarrays([2] * n) == n * (n + 1) // 2, "200,000 even values: 20,000,100,000 subarrays"
assert count_even_sum_subarrays([-(10**9) + 1] * n) == 10**10, "all odd: the even-length subarrays"
mixed = [(i * 7919) % 1001 - 500 for i in range(n)]
even_prefixes, odd_prefixes, s = 1, 0, 0
for x in mixed:
    s += x
    if s % 2 == 0:
        even_prefixes += 1
    else:
        odd_prefixes += 1
want = even_prefixes * (even_prefixes - 1) // 2 + odd_prefixes * (odd_prefixes - 1) // 2
assert count_even_sum_subarrays(mixed) == want, "200,000 mixed values in one pass"''',
    hints=[
        r'''Group the subarrays by where they **end**. For index i, keep two numbers: how many subarrays ending at i have an even sum, and how many an odd sum.''',
        r'''Moving from i - 1 to i, every subarray ending at i - 1 is extended by `nums[i]`, and there is one new subarray, `[nums[i]]` alone. An even `nums[i]` keeps each sum's parity; an odd one flips it.''',
        r'''If `nums[i]` is even: `even, odd = even + 1, odd`. If it is odd: `even, odd = odd, even + 1`. Add `even` to the answer at every index. One pass: O(n) time, O(1) extra space.''',
    ],
    solution=r'''def count_even_sum_subarrays(nums):
    even = odd = 0                   # subarrays ending here, by parity
    total = 0
    for x in nums:
        if x % 2 == 0:               # parity unchanged, plus [x] (even)
            even, odd = even + 1, odd
        else:                        # parity flips, plus [x] (odd)
            even, odd = odd, even + 1
        total += even
    return total''',
    explanation=r'''**The idea.** Group the subarrays by their last index and carry two counts: how many of the subarrays ending at the previous index have an even sum and how many have an odd sum. The subarrays ending at i are those, each extended by `nums[i]`, plus `[nums[i]]` alone. Adding an even value keeps every parity; adding an odd value flips every parity. So the two counts update in O(1), and the answer is the sum of the even counts over all indexes.

**Complexity.** One pass: O(n) time, O(1) extra space. Checking every subarray, even with a running sum, is O(n²): about 2 × 10¹⁰ steps for the large tests. Another O(n) route counts **prefix sums** by parity: a subarray's sum is even exactly when the prefix sums at its two ends have the same parity, so the answer is C(e, 2) + C(o, 2) for e even and o odd prefixes, including the empty prefix. That is the next lecture's tool.

**Where it is used.** Counting ranges with a property that composes simply (parity, sign, a remainder) is common in analytics and in competitive programming; the "carry counts by end index" pattern also counts subarrays with a sum divisible by k, using k counts instead of two.

**Mistakes to avoid.** Forgetting the new one-item subarray at each step (the + 1). Swapping the counts when `nums[i]` is even. In JavaScript, Java or C++, testing oddness with `x % 2 == 1`: for negative odd numbers the remainder is -1 there, so -3 would count as even; test `x % 2 != 0` instead (Python's `%` already gives 1).'''
),
]
