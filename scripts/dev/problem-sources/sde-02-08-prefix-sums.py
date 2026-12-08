# SDE Program, track 02, lecture 08 (Prefix Sums and Carry Forward 1). The problem map's problems for this lecture's day (Sum of All
# Subarrays and Pattern Printing -1 are already on the site), plus one online-assessment style problem on range-sum queries.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-02-08-prefix-sums.py
LECTURE = 'sde-program/02-problem-solving-foundations-1/08-prefix-sums-and-carry-forward-1/README.md'

PROBLEMS = [
P(
    slug='equilibrium-index', title='Equilibrium Index of an Array', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Find the first index whose left side and right side have equal sums, in one pass with a running left sum.',
    related=[
        {'slug': 'range-sum-queries', 'why': 'The prefix sums behind "sum of the left side" and "sum of the right side".'},
        {'slug': 'product-of-array-except-self', 'why': 'Everything left of i and everything right of i, with products.'},
        {'slug': 'continuous-sum-query', 'why': 'Another one-pass trick with running sums.'},
    ],
    statement=r'''Write `equilibrium_index(nums)`. Return the **first** index `i` where the sum of the values to the left of `i` equals the sum of the values to the right of `i`. `nums[i]` itself is on neither side. If there is no such index, return `-1`.

- `0 <= len(nums) <= 2 * 10**5`, and each value is between `-10**9` and `10**9`.
- The left side of index 0 is empty (its sum is 0), and so is the right side of the last index.
- The large tests have 200,000 values: adding up both sides again for every index is too slow.

**Examples**

```python
equilibrium_index([3, 1, 5, 2, 2])    # 2
equilibrium_index([1, 2, 3])          # -1
equilibrium_index([7, 3, -3])         # 0
equilibrium_index([5])                # 0
```

In the first example, 3 + 1 = 4 on the left of index 2 and 2 + 2 = 4 on its right.''',
    starter=r'''def equilibrium_index(nums):
    """First index with equal left and right sums, or -1."""
    ...''',
    tests=r'''assert equilibrium_index([3, 1, 5, 2, 2]) == 2, "3 + 1 = 2 + 2"
assert equilibrium_index([1, 2, 3]) == -1, "no index balances"
assert equilibrium_index([7, 3, -3]) == 0, "index 0: the left side is empty, the right side 3 + -3 = 0"
assert equilibrium_index([5]) == 0, "both sides empty"
assert equilibrium_index([]) == -1, "no indexes at all"
assert equilibrium_index([2, -2, 7]) == 2, "the last index: the right side is empty"
assert equilibrium_index([1, -1, 1, -1, 1]) == 0, "several answers: the first one"
assert equilibrium_index([2, 3, -1, 8, 4]) == 3
assert equilibrium_index([0, 0, 0]) == 0
assert equilibrium_index([1, 7, 3, 6, 5, 6]) == 3
assert equilibrium_index([4, 1]) == -1
assert equilibrium_index([10**9, 5, 10**9]) == 1, "10**9 on each side of index 1"
assert equilibrium_index([10**9, -(10**9), 10**9]) == 0, "index 0: the right side adds up to 0"
nums = [3, 1, 5, 2, 2]
equilibrium_index(nums)
assert nums == [3, 1, 5, 2, 2]
n = 2 * 10**5
assert equilibrium_index([1] * (n - 1)) == (n - 2) // 2, "199,999 ones: the middle index"
late = [1, -1] * ((n - 2) // 2) + [5, 0]
assert equilibrium_index(late) == n - 2, "the only answer is near the end: one pass, not a pass per index"
assert equilibrium_index(list(range(1, n + 1))) == -1, "200,000 values with no answer"''',
    hints=[
        r'''The right side of `i` is everything except the left side and `nums[i]`: right = total - left - nums[i].''',
        r'''Compute the total once. Then walk the list carrying `left`, the sum of the values before `i`; add `nums[i]` to it only after checking index `i`.''',
        r'''Return the first `i` where `left == total - left - nums[i]`, and -1 after the loop. O(n) time, O(1) extra space.''',
    ],
    solution=r'''def equilibrium_index(nums):
    total = sum(nums)
    left = 0                         # sum of the values before index i
    for i, x in enumerate(nums):
        if left == total - left - x: # the right side is what is left over
            return i
        left += x
    return -1''',
    explanation=r'''**The idea.** The two sides of index i add up to everything except `nums[i]`, so the right side is `total - left - nums[i]`. Compute the total once, then walk the list carrying the left sum: the first index where the two sides match is the answer. Add `nums[i]` to the left sum only after checking i, since `nums[i]` belongs to neither side.

**Complexity.** Two passes (one for the total, one for the walk): O(n) time and O(1) extra space. A prefix array would also work (left = P[i], right = P[n] - P[i + 1]) but uses O(n) space. Adding up both sides again for each index is O(n²): about 4 × 10¹⁰ steps for the large tests.

**Where it is used.** Finding a balance point: splitting work, weight or traffic into two equal halves around one item, or the "pivot index" question in interviews.

**Mistakes to avoid.** Adding `nums[i]` to `left` before the check, which puts it on the left side. Forgetting to subtract `nums[i]` from the right side. Returning the last answer instead of the first. Returning 0 instead of -1 when no index balances, which is also a valid index.'''
),
P(
    slug='continuous-sum-query', title='Continuous Sum Query', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Apply up to 100,000 "add coins to every stall from first to last" gifts with a difference array, then return the final amounts.',
    related=[
        {'slug': 'adjacent-differences-array', 'why': 'The difference array itself: differences between neighbours.'},
        {'slug': 'range-sum-queries', 'why': 'The other direction: many questions about a fixed array.'},
        {'slug': 'equilibrium-index', 'why': 'Another problem solved by one pass with a running sum.'},
    ],
    statement=r'''A market has `n` stalls in a row, numbered **1** to `n`, each starting with 0 coins. Each sponsor gives the same number of coins to every stall from `first` to `last`, both included.

Write `final_amounts(n, gifts)`. Each gift is a list `[first, last, coins]`. Return a list of `n` numbers: the coins of stall 1, stall 2, ..., stall `n` after all the gifts.

- `1 <= n <= 10**5` and `0 <= len(gifts) <= 10**5`.
- `1 <= first <= last <= n` (stall numbers start at **1**), and `0 <= coins <= 10**9`.
- The large tests have 100,000 gifts that each reach almost every stall: adding coins stall by stall is about 10¹⁰ steps.

**Examples**

```python
final_amounts(6, [[2, 4, 5], [1, 3, 10],
                  [4, 6, 1]])
# [10, 15, 15, 6, 1, 1]
final_amounts(3, [])    # [0, 0, 0]
```

In the first example, stall 2 gets 5 from the first gift and 10 from the second.''',
    starter=r'''def final_amounts(n, gifts):
    """Coins of stalls 1..n after every [first, last, coins] gift."""
    ...''',
    tests=r'''assert final_amounts(6, [[2, 4, 5], [1, 3, 10], [4, 6, 1]]) == [10, 15, 15, 6, 1, 1]
assert final_amounts(3, []) == [0, 0, 0], "no gifts"
assert final_amounts(1, [[1, 1, 7]]) == [7]
assert final_amounts(4, [[1, 4, 2]]) == [2, 2, 2, 2], "a gift to every stall"
assert final_amounts(4, [[4, 4, 9]]) == [0, 0, 0, 9], "the last stall alone: stall numbers start at 1"
assert final_amounts(4, [[1, 1, 9]]) == [9, 0, 0, 0], "the first stall alone"
assert final_amounts(5, [[2, 3, 1], [2, 3, 1], [3, 5, 4]]) == [0, 2, 6, 4, 4], "gifts add up"
assert final_amounts(3, [[1, 3, 0]]) == [0, 0, 0]
assert final_amounts(2, [[1, 2, 10**9], [1, 2, 10**9]]) == [2 * 10**9, 2 * 10**9]
gifts = [[2, 4, 5], [1, 3, 10]]
final_amounts(6, gifts)
assert gifts == [[2, 4, 5], [1, 3, 10]]
n = 10**5
big = [[1 + k % 10, n - k % 10, 1] for k in range(n)]
want = [10**4 * (min(i - 1, n - i, 9) + 1) for i in range(1, n + 1)]
assert final_amounts(n, big) == want, "100,000 wide gifts: O(1) per gift, then one pass"
assert final_amounts(n, [[1, n, 10**9]] * n) == [10**14] * n''',
    hints=[
        r'''Adding the coins stall by stall costs up to n steps per gift. Record each gift in O(1) instead, and build the amounts once at the end.''',
        r'''Use a difference array `diff` of n + 1 zeros. A gift adds `coins` at the position where it starts and subtracts it just after the position where it ends. Watch the 1-based stall numbers: stall `first` is index `first - 1`.''',
        r'''After all gifts, walk `diff` once with a running sum: the running sum at index i is the amount of stall i + 1. O(n + number of gifts) time.''',
    ],
    solution=r'''def final_amounts(n, gifts):
    diff = [0] * (n + 1)             # one extra slot for last == n
    for first, last, coins in gifts:
        diff[first - 1] += coins     # stall `first` is index first - 1
        diff[last] -= coins          # stops after stall `last`
    out, running = [], 0
    for i in range(n):
        running += diff[i]           # prefix sum of diff = amount
        out.append(running)
    return out''',
    explanation=r'''**The idea.** A **difference array** turns each range update into two point updates. Add `coins` where the range starts and subtract it just after it ends. The prefix sums of the difference array then carry each `+coins` forward from the first stall of its range, and the matching `-coins` cancels it after the last stall. Stall numbers start at 1, so stall `first` is index `first - 1`, and "just after stall `last`" is index `last`; the extra slot at index n absorbs gifts that reach the last stall.

**Complexity.** O(1) per gift plus one O(n) pass: O(n + g) time and O(n) space. Adding each gift stall by stall is O(n × g), about 10¹⁰ steps for the large tests.

**Where it is used.** Booking and capacity counts (+1 when something starts, -1 when it ends), applying many discounts or adjustments to ranges of items, and the "range update, read once" step of many larger algorithms.

**Mistakes to avoid.** Using the 1-based stall numbers as 0-based indexes, which shifts every gift one stall to the right. Subtracting at `last - 1` instead of `last`, which ends each gift one stall early. A difference array of only n slots, which fails when `last == n`.'''
),
P(
    slug='closest-minmax', title='Closest MinMax', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Find the shortest subarray that contains both the minimum and the maximum value, by carrying the last place each was seen.',
    related=[
        {'slug': 'max-and-min', 'why': 'Finding the minimum and the maximum in the first place.'},
        {'slug': 'special-subsequences-ag', 'why': 'Another carry-forward problem: carry what you have seen so far.'},
        {'slug': 'minimum-size-subarray-sum', 'why': 'Another shortest subarray, with a sum condition.'},
    ],
    statement=r'''Write `closest_min_max(nums)`. Return the length of the **shortest subarray** (contiguous piece) of `nums` that contains at least one copy of the **smallest** value of `nums` and at least one copy of the **largest** value.

- `1 <= len(nums) <= 2 * 10**5`, and each value is between `-10**9` and `10**9`.
- If every value is the same, the smallest and the largest are equal and one value is enough: the answer is 1.
- The large tests have 200,000 values with many copies of both: pairing every minimum with every maximum is too slow.

**Examples**

```python
closest_min_max([6, 1, 4, 7, 5])     # 3
closest_min_max([5, 1, 4, 5, 9, 1])  # 2
closest_min_max([3, 3, 3])           # 1
```

In the first example the shortest piece is `[1, 4, 7]`. In the second, `[9, 1]` beats `[1, 4, 5, 9]`.''',
    starter=r'''def closest_min_max(nums):
    """Length of the shortest subarray holding the min and the max."""
    ...''',
    tests=r'''assert closest_min_max([6, 1, 4, 7, 5]) == 3, "[1, 4, 7]"
assert closest_min_max([5, 1, 4, 5, 9, 1]) == 2, "[9, 1]: the maximum can come before the minimum"
assert closest_min_max([3, 3, 3]) == 1, "minimum and maximum are the same value"
assert closest_min_max([8]) == 1
assert closest_min_max([2, 8]) == 2
assert closest_min_max([8, 2]) == 2
assert closest_min_max([1, 5, 5, 5, 9]) == 5, "the whole list"
assert closest_min_max([9, 0, 0, 0, 0, 9]) == 2
assert closest_min_max([1, 9, 1, 3, 3, 3, 3, 9]) == 2
assert closest_min_max([4, 1, 2, 3, 4, 2, 1]) == 2, "[4, 1] at the start"
assert closest_min_max([-5, 0, -5, 10**9]) == 2
nums = [6, 1, 4, 7, 5]
closest_min_max(nums)
assert nums == [6, 1, 4, 7, 5]
n = 2 * 10**5
assert closest_min_max([1] * (n // 2) + [9] * (n // 2)) == 2, "100,000 minimums then 100,000 maximums"
assert closest_min_max([1] + [5] * (n - 2) + [9]) == n
wave = [(i * 7919) % 1000 for i in range(n)]
assert closest_min_max(wave) == 322, "200,000 values, 200 copies of each extreme"''',
    hints=[
        r'''Find the smallest and the largest value first. Then the answer is the shortest distance between a position holding the minimum and a position holding the maximum, plus 1.''',
        r'''Walk the list once and **carry** the index where you last saw the minimum and the index where you last saw the maximum.''',
        r'''Whenever both have been seen, `abs(last_min - last_max) + 1` is a candidate; keep the smallest. Use two separate `if`s, not `if`/`elif`, so that a value that is both the minimum and the maximum updates both. O(n) time, O(1) extra space.''',
    ],
    solution=r'''def closest_min_max(nums):
    lo, hi = min(nums), max(nums)
    last_lo = last_hi = -1           # where each was seen most recently
    best = len(nums)
    for i, x in enumerate(nums):
        if x == lo:
            last_lo = i
        if x == hi:                  # not elif: lo == hi is possible
            last_hi = i
        if last_lo != -1 and last_hi != -1:
            best = min(best, abs(last_lo - last_hi) + 1)
    return best''',
    explanation=r'''**The idea.** The best subarray starts at one extreme and ends at the other, so the answer is the smallest distance between a minimum and a maximum, plus 1. Walking from the left, the best partner for the current position is the **most recent** copy of the other extreme: an older copy is further away. So carry the last index of each and check a candidate at every step. That is the carry-forward technique: what you need to know about the past fits in two numbers.

**Complexity.** One pass for the minimum and maximum, one for the walk: O(n) time, O(1) extra space. Pairing every minimum with every maximum is O(n²) when both appear many times: 10¹⁰ pairs for the large tests.

**Where it is used.** "Shortest window containing both" questions: the closest pair of two event types in a log, the shortest stretch of a route that passes both the lowest and the highest point, the nearest pair of two words in a document.

**Mistakes to avoid.** `elif` for the maximum check, which never records the maximum when every value is equal. Forgetting the `+ 1` (a length, not a distance). Checking a candidate only when the minimum is found, which misses a maximum that comes after the last minimum. Dropping `abs`, so a maximum seen before the minimum gives a negative length.'''
),
P(
    slug='special-subsequences-ag', title='Special Subsequences "AG"', topic='strings-and-parsing', difficulty='beginner', module=LECTURE,
    description='Count the pairs of an "A" followed later by a "G" in a string of 100,000 letters, by carrying the number of A\'s seen so far.',
    related=[
        {'slug': 'is-subsequence', 'why': 'Subsequences keep order but allow gaps, like "A ... G" here.'},
        {'slug': 'closest-minmax', 'why': 'Another carry-forward problem: carry the last place each value was seen.'},
        {'slug': 'good-pair', 'why': 'Counting pairs without trying all of them.'},
    ],
    statement=r'''Write `count_ag(s)`. Return how many pairs of positions `i < j` have `s[i] == "A"` and `s[j] == "G"`: the number of times "AG" appears as a **subsequence** (letters in order, gaps allowed).

- `1 <= len(s) <= 10**5`, and `s` holds uppercase letters only.
- Return the exact count. It can reach 2.5 × 10⁹, more than a 32-bit integer holds.
- The large tests have 100,000 letters: trying every pair is about 5 × 10⁹ steps.

**Examples**

```python
count_ag("AGXGA")    # 2
count_ag("AAGG")     # 4
count_ag("GGAA")     # 0
```

In `"AGXGA"`, the first A pairs with both G's; the last A has no G after it.''',
    starter=r'''def count_ag(s):
    """Number of pairs i < j with s[i] == "A" and s[j] == "G"."""
    ...''',
    tests=r'''assert count_ag("AGXGA") == 2, "the last A has no G after it"
assert count_ag("AAGG") == 4, "each A with each G"
assert count_ag("GGAA") == 0, "a G must come after the A"
assert count_ag("AG") == 1
assert count_ag("GA") == 0
assert count_ag("A") == 0
assert count_ag("XYZ") == 0
assert count_ag("AAGGAG") == 7, "3 + 3 + 1"
assert count_ag("XAGBAGG") == 5, "3 + 2"
assert count_ag("GAXAGAG") == 5
n = 10**5
assert count_ag("A" * (n // 2) + "G" * (n // 2)) == 2_500_000_000, "the largest count: more than 2**31"
assert count_ag("G" * (n // 2) + "A" * (n // 2)) == 0
assert count_ag("AG" * (n // 2)) == (n // 2) * (n // 2 + 1) // 2, "50,000 A's, each followed by fewer G's"
assert count_ag("AXG" * 33333 + "A") == 33333 * 33334 // 2''',
    hints=[
        r'''Look at it from each G: how many pairs end at this G? Exactly as many as there are A's before it.''',
        r'''Walk the string once and **carry** the number of A's seen so far.''',
        r'''At an A, add 1 to the count of A's. At a G, add the count of A's to the answer. Other letters change nothing. O(n) time, O(1) extra space.''',
    ],
    solution=r'''def count_ag(s):
    a_seen = 0                       # A's before the current position
    pairs = 0
    for ch in s:
        if ch == "A":
            a_seen += 1
        elif ch == "G":
            pairs += a_seen          # this G pairs with every earlier A
    return pairs''',
    explanation=r'''**The idea.** Count the pairs by their second letter. A G at position j ends one pair for every A before it, so the answer is the sum, over all G's, of the number of A's to their left. Carrying that number forward as you walk makes each step O(1). (Equivalently, walk from the right carrying the number of G's still to come, and add it at every A.)

**Complexity.** One pass: O(n) time, O(1) extra space. Two loops over all pairs are O(n²), about 5 × 10⁹ steps for 100,000 letters.

**Where it is used.** Counting ordered pairs: how many times a "view" event comes before a "buy" event, how many inversions of one kind a sequence has, how many (earlier, later) pairs satisfy a condition. With more letters ("ABC" as a subsequence) you carry one count per prefix of the pattern.

**Mistakes to avoid.** Counting the G's before each A instead (the wrong order). Adding 1 at each G instead of the number of A's. In Java or C++, an `int` counter overflows for the largest input, and many versions of this problem ask for the count modulo 10⁹ + 7 for that reason.'''
),
P(
    slug='right-aligned-triangle-pattern', title='Pattern Printing: Right-Aligned Triangle', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Build the rows of a star triangle that leans on the right edge, with nested counts of spaces and stars.',
    related=[
        {'slug': 'number-triangle-pattern', 'why': 'The first pattern of the series: a left-aligned triangle of numbers.'},
        {'slug': 'pascals-triangle', 'why': 'Another triangle built row by row.'},
    ],
    statement=r'''Write `right_triangle(n)`. Return the rows of a triangle of stars that leans on the **right** edge, as a list of strings: row `i` (for `i` from 1 to `n`) is `n - i` spaces followed by `i` stars.

- `0 <= n <= 300`. `right_triangle(0)` is `[]`.
- Every row has exactly `n` characters: spaces on the left, no spaces on the right.

**Example**

```python
right_triangle(4)
# ["   *", "  **", " ***", "****"]

for row in right_triangle(4):
    print(row)
#    *
#   **
#  ***
# ****
```''',
    starter=r'''def right_triangle(n):
    """Rows of a right-aligned star triangle, as strings."""
    ...''',
    tests=r'''assert right_triangle(4) == ["   *", "  **", " ***", "****"]
assert right_triangle(1) == ["*"]
assert right_triangle(0) == [], "no rows"
assert right_triangle(2) == [" *", "**"]
rows = right_triangle(5)
assert len(rows) == 5, "one string per row"
assert all(len(r) == 5 for r in rows), "every row is n characters wide"
assert [r.count("*") for r in rows] == [1, 2, 3, 4, 5], "row i has i stars"
assert all(r == r.rstrip() for r in rows), "no spaces on the right"
assert rows[0] == "    *" and rows[-1] == "*****"
big = right_triangle(300)
assert len(big) == 300 and big[0] == " " * 299 + "*" and big[-1] == "*" * 300
assert big[149] == " " * 150 + "*" * 150''',
    hints=[
        r'''Each row is built from two counts: how many spaces, then how many stars. Write them down for n = 4 and look at the pattern.''',
        r'''Row i (counting from 1) has `n - i` spaces and `i` stars, so every row is n characters long.''',
        r'''`" " * (n - i) + "*" * i` builds row i in Python. Loop i from 1 to n and append each row.''',
    ],
    solution=r'''def right_triangle(n):
    rows = []
    for i in range(1, n + 1):        # row i has i stars
        rows.append(" " * (n - i) + "*" * i)
    return rows''',
    explanation=r'''**The idea.** Pattern problems are about finding the formula for each row. Here row i has i stars and is padded on the left to the full width n, so it holds `n - i` spaces and then `i` stars. One loop over the rows, with string repetition for each part, builds the triangle; nested loops that add one character at a time do the same thing more slowly.

**Complexity.** The output has n² characters in total, so building it is O(n²) time and space: the size of the answer.

**Where it is used.** Right-aligning text is what every table, invoice and terminal report does with numbers: pad on the left to a fixed width. Python's `str.rjust` and JavaScript's `padStart` do exactly this.

**Mistakes to avoid.** Leaving out the spaces (a left-aligned triangle). Off-by-one counts, such as `n - i + 1` spaces, which make every row one character too wide. Building the rows upside down, from n stars to 1.'''
),
P(
    slug='arithmetic-progression', title='Arithmetic Progression?', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Decide whether a list of numbers can be reordered so that neighbours always differ by the same step.',
    related=[
        {'slug': 'adjacent-differences-array', 'why': 'The differences between neighbours, which must all be equal here.'},
        {'slug': 'contains-duplicate', 'why': 'Another question answered after sorting, or with a set.'},
        {'slug': 'longest-consecutive-sequence', 'why': 'Runs of step 1, found without sorting.'},
    ],
    statement=r'''Write `can_make_progression(nums)`. Return `True` if the values of `nums` can be **reordered** into an arithmetic progression, where every value differs from the one before it by the same step; otherwise return `False`.

- `1 <= len(nums) <= 10**5`, and each value is between `-10**9` and `10**9`.
- One or two values always form a progression. The step may be 0 or negative.
- Do not change `nums`.

**Examples**

```python
can_make_progression([3, 5, 1])    # True
can_make_progression([1, 2, 4])    # False
can_make_progression([7, 7, 7])    # True
```

`[3, 5, 1]` can be reordered as 1, 3, 5, with step 2.''',
    starter=r'''def can_make_progression(nums):
    """Can the values be reordered with a constant step?"""
    ...''',
    tests=r'''assert can_make_progression([3, 5, 1]) is True, "1, 3, 5"
assert can_make_progression([1, 2, 4]) is False
assert can_make_progression([7, 7, 7]) is True, "step 0"
assert can_make_progression([4]) is True, "one value"
assert can_make_progression([9, -3]) is True, "two values always work"
assert can_make_progression([5, 3, 1]) is True, "a decreasing order works too"
assert can_make_progression([1, 3, 4]) is False, "steps 2 and 1"
assert can_make_progression([1, 3, 3, 5]) is False, "steps 2, 0, 2"
assert can_make_progression([0, 0, 1]) is False
assert can_make_progression([10**9, -(10**9), 0]) is True
assert can_make_progression([2, 4, 6, 8, 11]) is False, "the last step differs"
nums = [3, 5, 1]
can_make_progression(nums)
assert nums == [3, 5, 1], "do not sort nums in place"
n = 10**5
shuffled = [((i * 7919) % n) * 3 - 10**8 for i in range(n)]
assert can_make_progression(shuffled) is True, "100,000 values, step 3, in a shuffled order"
broken = shuffled[:]
broken[n // 2] += 1
assert can_make_progression(broken) is False''',
    hints=[
        r'''If the values form a progression at all, they do so in **sorted** order (or its reverse).''',
        r'''Sort a copy of the list (`sorted(nums)` makes a new one), then the step must be `s[1] - s[0]`.''',
        r'''Check that every neighbouring pair of the sorted copy differs by that step. O(n log n) time for the sort.''',
    ],
    solution=r'''def can_make_progression(nums):
    s = sorted(nums)                 # a new list: nums stays as it is
    if len(s) < 3:
        return True
    step = s[1] - s[0]
    for i in range(2, len(s)):
        if s[i] - s[i - 1] != step:
            return False
    return True''',
    explanation=r'''**The idea.** An arithmetic progression is always sorted (increasing for a positive step, decreasing for a negative one, constant for 0). So if any order works, the sorted order works, and then the step is fixed by the first two values. Sort a copy and check that every neighbouring difference equals that step: these are the adjacent differences of the sorted list, which must all be equal.

**Complexity.** O(n log n) for the sort and O(n) for the check, with O(n) extra space for the sorted copy. An O(n) method also exists: the step must be (max - min) / (n - 1), and then every value min + k × step must appear exactly once, which a set can check.

**Where it is used.** Checking that timestamps, IDs or sample points are evenly spaced, for example before treating a series of measurements as regular.

**Mistakes to avoid.** Checking the differences without sorting first. Sorting `nums` in place, which changes the caller's list. Stopping the check one pair early.'''
),
P(
    slug='range-sum-queries', title='Range Sum Queries', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Answer 200,000 range-sum queries over 200,000 values, each in O(1) after one pass that builds a prefix sum array (online assessment).',
    related=[
        {'slug': 'range-sum', 'why': 'A range of consecutive whole numbers, summed with a formula.'},
        {'slug': 'equilibrium-index', 'why': 'Left and right sums of every index, from one running total.'},
        {'slug': 'continuous-sum-query', 'why': 'The reverse problem: many range updates, read once.'},
        {'slug': 'subarray-sum-equals-k', 'why': 'Prefix sums with a hash map, to count ranges with a given sum.'},
        {'slug': 'even-sum-subarrays', 'why': 'The previous lecture\'s online-assessment problem.'},
    ],
    statement=r'''Write `range_sums(nums, queries)`. Each query is a pair `[l, r]`; its answer is `nums[l] + nums[l + 1] + ... + nums[r]` (both ends included, indexes from 0). Return the answers as a list, in the order of the queries.

- `1 <= len(nums) <= 2 * 10**5`, and each value is between `-10**9` and `10**9`.
- `1 <= len(queries) <= 2 * 10**5`, and `0 <= l <= r < len(nums)` for every query.
- An online-assessment problem: the large tests have 200,000 values and 200,000 queries that cover almost the whole list. Adding up each range is about 4 × 10¹⁰ steps.

**Examples**

```python
range_sums([3, -1, 4, 1, 5],
           [[0, 4], [1, 3], [2, 2]])
# [12, 4, 4]
range_sums([7], [[0, 0]])    # [7]
```''',
    starter=r'''def range_sums(nums, queries):
    """Sum of nums[l..r] for each [l, r] in queries."""
    ...''',
    tests=r'''assert range_sums([3, -1, 4, 1, 5], [[0, 4], [1, 3], [2, 2]]) == [12, 4, 4]
assert range_sums([7], [[0, 0]]) == [7]
assert range_sums([1, 2, 3, 4], [[0, 0], [3, 3], [0, 3]]) == [1, 4, 10], "first item, last item, everything"
assert range_sums([1, 2, 3, 4], [[2, 3], [0, 1], [1, 2]]) == [7, 3, 5], "answers in the order of the queries"
assert range_sums([5, -5, 5, -5], [[0, 1], [1, 3], [0, 2]]) == [0, -5, 5]
assert range_sums([6, -2, 3, 0, 5], [[2, 4], [1, 3]]) == [8, 1], "a range ending at a 0, and one that does not"
assert range_sums([10**9] * 3, [[0, 2]]) == [3 * 10**9]
assert range_sums([4, 4], [[0, 1], [0, 1]]) == [8, 8], "the same query twice"
nums = [3, -1, 4]
qs = [[0, 2]]
range_sums(nums, qs)
assert nums == [3, -1, 4] and qs == [[0, 2]]
n = 2 * 10**5
ones = [1] * n
wide = [[k % 100, n - 1 - (k * 7) % 100] for k in range(n)]
assert range_sums(ones, wide) == [r - l + 1 for l, r in wide], "200,000 wide queries: O(1) each"
vals = [(i * 7919) % 2001 - 1000 for i in range(n)]
pp = [0]
for x in vals:
    pp.append(pp[-1] + x)
qs2 = [[(k * 31) % 1000, n - 1 - (k * 17) % 1000] for k in range(n)]
assert range_sums(vals, qs2) == [pp[r + 1] - pp[l] for l, r in qs2], "negative and positive values"''',
    hints=[
        r'''Adding up each range is O(n) per query. Do one pass of work **before** the queries instead.''',
        r'''Build a prefix array `P` with `P[0] = 0` and `P[k + 1] = P[k] + nums[k]`: `P[k]` is the sum of the first k values.''',
        r'''The sum of `nums[l..r]` is the first r + 1 values minus the first l values: `P[r + 1] - P[l]`. O(n + q) time in total.''',
    ],
    solution=r'''def range_sums(nums, queries):
    P = [0]                          # P[k] = sum of the first k values
    for x in nums:
        P.append(P[-1] + x)
    return [P[r + 1] - P[l] for l, r in queries]''',
    explanation=r'''**The idea.** Build a **prefix sum array** once: `P[0] = 0` and `P[k + 1] = P[k] + nums[k]`, so `P[k]` is the sum of the first k values. The range `nums[l..r]` is the first r + 1 values with the first l values taken away, so its sum is `P[r + 1] - P[l]`: one subtraction, whatever the length of the range. The leading 0 is what makes a range starting at index 0 need no special case.

**Complexity.** O(n) to build and O(1) per query: O(n + q) time and O(n) extra space. Adding up each range is O(n × q), about 4 × 10¹⁰ steps for the large tests.

**Where it is used.** Any repeated "total between two points" question on data that does not change: sales between two dates, errors between two timestamps, distance between two points of a route. Monitoring counters and SQL running totals (`SUM() OVER`) are prefix sums. If the data changes between queries, a Fenwick tree or a segment tree is needed instead.

**Mistakes to avoid.** `P[r] - P[l]`, which misses `nums[r]` (it passes any test whose range ends at a 0). `P[r + 1] - P[l + 1]`, which misses `nums[l]`. A prefix array without the leading 0, used with the formula meant for one with it. Recomputing the sum with `sum(nums[l:r + 1])`, which is the slow method in disguise.'''
),
]
