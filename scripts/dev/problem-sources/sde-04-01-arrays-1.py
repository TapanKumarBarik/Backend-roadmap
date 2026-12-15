# SDE Program, track 04, lecture 31 (Arrays 1). The problem map sets seven coding problems for this lecture's day (Day 32): Max Sum Contiguous Subarray, Merge Intervals, Rain Water Trapped
# (the site's Trapping Rain Water) and First Missing Integer (the site's First Missing Positive) are on the site already. Three are built here from the map's one-line descriptions: the best run of
# non-negative numbers (ties by length, then by start), the largest |A[i] - A[j]| + |i - j| (two spreads, one pass), and adding one to a number given as digits (a carry, 100,000 digits).
# One more is our own: the map describes Merge Intervals as inserting one interval into a sorted list, and the site's older problem of that name merges an unsorted list.
# Every answer is checked against a slow version that tries everything on small inputs; the big inputs have answers that can be worked out by hand.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-04-01-arrays-1.py
LECTURE = 'sde-program/04-advanced-dsa-1/01-arrays-1/README.md'

PROBLEMS = [
P(
    slug='max-non-negative-subarray', title='Max Non Negative SubArray', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Find the best run of non-negative numbers: a negative number is a wall that no run crosses, the biggest sum wins, then the longer run, then the one that starts first.',
    related=[
        {'slug': 'max-sum-contiguous-subarray', 'why': 'The best subarray when negative numbers are allowed: Kadane, not a wall.'},
        {'slug': 'longest-increasing-subarray', 'why': 'Another best run, found by carrying one value along the list.'},
        {'slug': 'amazing-subarrays', 'why': 'Another count over stretches of a list, by where they end.'},
    ],
    statement=r'''Write `best_run(nums)`. Among all the subarrays (contiguous pieces) of `nums` whose items are **all non-negative** (zero counts as non-negative), return the best one, as a list.

- The best is the one with the **largest sum**. If sums are equal, the **longer** one. If the lengths are equal too, the one that **starts first**.
- If there is no such subarray (every item is negative, or `nums` is empty), return `[]`.
- Do not change `nums`. `0 <= len(nums) <= 10**5`, and each value is between `-10**9` and `10**9`.
- The large tests have 100,000 values: trying every subarray is too slow.

**Examples**

```python
best_run([1, 2, 5, -7, 2, 3])                 # [1, 2, 5]
best_run([10, -1, 11])                        # [11]
best_run([4, 1, -2, 5, 0, -3, 1, 4, 0, 0, -1, 5])   # [1, 4, 0, 0]
best_run([-1, -2])                            # []
```

In the third example four runs all have the sum 5, and the longest one wins.''',
    starter=r'''def best_run(nums):
    """The non-negative subarray with the largest sum (ties: longer, then earlier)."""
    ...''',
    tests=r'''assert best_run([1, 2, 5, -7, 2, 3]) == [1, 2, 5]
assert best_run([10, -1, 11]) == [11], "a negative number cannot be crossed, whatever follows it"
assert best_run([4, 1, -2, 5, 0, -3, 1, 4, 0, 0, -1, 5]) == [1, 4, 0, 0], "equal sums: the longest run"
assert best_run([-1, -2]) == []
assert best_run([]) == []
assert best_run([-5]) == []
assert best_run([5]) == [5]
assert best_run([0]) == [0], "a run of one zero is a run"
assert best_run([0, -1, 0]) == [0], "equal in everything: the first"
assert best_run([0, 0, 0]) == [0, 0, 0], "zeros make the run longer"
assert best_run([3, 0, -1, 2, 1, -5, 3]) == [3, 0], "sums 3, 3, 3 and lengths 2, 2, 1: the first of the two longest"
assert best_run([1, 1, -1, 3]) == [3], "a bigger sum beats a longer run"
assert best_run([2, 2, -1, 4]) == [2, 2], "equal sums, so the longer run beats the single 4"
assert best_run([1, 2, -1, 2, 1]) == [1, 2], "a tie in everything: the earlier start"
nums = [4, 1, -2, 5]
copy = list(nums)
best_run(nums)
assert nums == copy, "the input must not change"

def slow(nums):
    best, key = [], None
    for i in range(len(nums)):
        for j in range(i + 1, len(nums) + 1):
            part = nums[i:j]
            if min(part) < 0:
                break
            k = (sum(part), j - i, -i)
            if key is None or k > key:
                best, key = part, k
    return best

seed = 11
for _ in range(300):
    items = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(seed % 14):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 9 - 3)
    assert best_run(items) == slow(items), f"{items}"

big = [1] * 50000 + [-1] + [1] * 49999 + [-1]
assert best_run(big) == [1] * 50000, "100,002 values: two runs, the longer first"
assert best_run([1] * 30000 + [-1] + [2] * 25000 + [-1] + [1] * 30000) == [2] * 25000
assert best_run([7] * 100000) == [7] * 100000, "no wall at all"
assert best_run([-3] * 100000) == []
assert best_run([3] + [-1] * 99998 + [4]) == [4], "two runs of one value, far apart"''',
    solution=r'''def best_run(nums):
    best, best_key = [], None
    i, n = 0, len(nums)
    while i < n:
        if nums[i] < 0:
            i += 1
            continue
        j, total = i, 0
        while j < n and nums[j] >= 0:
            total += nums[j]
            j += 1
        key = (total, j - i, -i)
        if best_key is None or key > best_key:
            best, best_key = nums[i:j], key
        i = j
    return best''',
    explanation=r'''**The idea.** A negative number is not a cost to be paid for something good beyond it, as it is in the best-sum problem: it is a **wall**, and no subarray may cross it. So the list falls into **runs** of non-negative numbers between the walls, and the answer is the best of the runs. Each run is a maximal one, because inside a run a longer subarray never has a smaller sum, and with zeros it is at least as long.

**The tie-break is a tuple.** Compare `(sum, length, -start)`: Python compares tuples one item at a time, so the second item matters only when the sums are equal, and the third only when the lengths are too. The minus sign turns "starts first" into "larger".

**Zeros.** A zero is non-negative, so it belongs to a run, never lowers a sum and makes the run longer: `[0, 0, 0]` is the answer for three zeros. A run of one zero is a run, so `[0, -1, 0]` gives `[0]` and not `[]`.

**Checking it.** The tests compare the answer with a slow version that tries every subarray, for 300 random lists, and use lists of 100,000 values whose answers can be worked out by hand.

**Complexity.** O(n) time: each item is visited once, by the inner loop or the outer one. Mistakes to avoid: treating it as Kadane, choosing between equal runs by accident (the last, for `>=`), cutting at zeros, and forgetting `[]`.''',
    hints=[
        r'''Take `[4, 1, -2, 5, 0, -3, 1, 4, 0, 0, -1, 5]` and cut it at the negative numbers by hand. What are the runs, and what are their sums and lengths?''',
        r'''A negative number is a wall. Walk along the list; at a negative number move on; at a non-negative one, walk to the end of the run, adding as you go. Each item is visited once.''',
        r'''Keep the best run so far with its key `(sum, length, -start)`, and replace it when a run's key is larger. A tuple is compared one item at a time, so one comparison does all three tie-breaks.''',
    ],
),
P(
    slug='maximum-absolute-difference', title='Maximum Absolute Difference', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Find the largest value of |A[i] - A[j]| + |i - j| over all pairs: an absolute value is the larger of two signs, so the answer is the larger of two spreads, found in one pass.',
    related=[
        {'slug': 'max-sum-contiguous-subarray', 'why': 'Another best over all pairs of positions, found by carrying one value.'},
        {'slug': 'minimum-absolute-difference', 'why': 'The smallest difference between two values, where this asks for the largest.'},
        {'slug': 'best-time-to-buy-and-sell-stock', 'why': 'The largest later value minus an earlier one, with a running minimum.'},
    ],
    statement=r'''Write `max_abs_difference(a)`. Return the largest value of `abs(a[i] - a[j]) + abs(i - j)` over all pairs of indexes `i` and `j` of the list `a` (the two indexes may be the same).

- `1 <= len(a) <= 10**5`, and each value is between `-10**9` and `10**9`.
- A list of one value gives `0`.
- The large tests have 100,000 values: trying every pair is 5 × 10⁹ pairs, far too slow.

**Examples**

```python
max_abs_difference([1, 3, -1])    # 5
max_abs_difference([2])           # 0
max_abs_difference([1, 1, 1])     # 2
max_abs_difference([-10, 10])     # 21
```

In the first example the pair of indexes 1 and 2 gives `abs(3 - (-1)) + abs(1 - 2) = 4 + 1 = 5`; the pair 0 and 2 gives `2 + 2 = 4`.''',
    starter=r'''def max_abs_difference(a):
    """Largest abs(a[i] - a[j]) + abs(i - j) over all pairs of indexes."""
    ...''',
    tests=r'''assert max_abs_difference([1, 3, -1]) == 5
assert max_abs_difference([2]) == 0
assert max_abs_difference([1, 1, 1]) == 2, "equal values: only the distance of the indexes"
assert max_abs_difference([-10, 10]) == 21
assert max_abs_difference([5, 5]) == 1
assert max_abs_difference([3, 2, 1, 0]) == 6, "the ends: a difference of 3 and a distance of 3"
assert max_abs_difference([0, 1, 2, 3]) == 6
assert max_abs_difference([4, 1, 7]) == 7
assert max_abs_difference([5, 2, 9, 4]) == 8
assert max_abs_difference([0, 0, 0, 0, 9]) == 13
assert max_abs_difference([-5, -5, -5]) == 2
assert max_abs_difference([10**9, -10**9]) == 2 * 10**9 + 1
nums = [4, 1, 7]
copy = list(nums)
max_abs_difference(nums)
assert nums == copy, "the input must not change"

def slow(a):
    return max(abs(a[i] - a[j]) + abs(i - j) for i in range(len(a)) for j in range(len(a)))

seed = 3
for _ in range(150):
    items = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(1 + seed % 30):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 101 - 50)
    assert max_abs_difference(items) == slow(items), f"{items}"

wide = []
for _ in range(400):
    seed = (seed * 75 + 74) % 65537
    wide.append((seed % 2001 - 1000) * 1000003)
assert max_abs_difference(wide) == slow(wide), "400 values, against every pair"

assert max_abs_difference([10**9] + [0] * 99998 + [-10**9]) == 2 * 10**9 + 99999, "100,000 values: the two ends"
assert max_abs_difference([i * 7 for i in range(100000)]) == 8 * 99999, "rising: the two ends again"
assert max_abs_difference([5] * 100000) == 99999, "all equal: the distance alone"
assert max_abs_difference([0] * 50000 + [10**9] + [0] * 49999) == 10**9 + 50000, "one tall value in the middle: the far end"''',
    solution=r'''def max_abs_difference(a):
    high_plus = low_plus = a[0]       # the largest and smallest of a[i] + i
    high_minus = low_minus = a[0]     # the largest and smallest of a[i] - i
    for i in range(1, len(a)):
        plus = a[i] + i
        minus = a[i] - i
        high_plus = max(high_plus, plus)
        low_plus = min(low_plus, plus)
        high_minus = max(high_minus, minus)
        low_minus = min(low_minus, minus)
    return max(high_plus - low_plus, high_minus - low_minus)''',
    explanation=r'''**The idea.** `abs(x)` is the larger of `x` and `-x`, so each of the two absolute values is a choice of sign, and the whole sum is the largest of four signed sums. Two of them pair up with the other two by swapping `i` and `j`, which leaves two:

- `(a[i] + i) - (a[j] + j)`
- `(a[i] - i) - (a[j] - j)`

Each is "something at `i`, minus the same thing at `j`", and the largest value of that over all pairs is the **largest value of the something minus its smallest**. So the answer is the larger of the two spreads: the spread of `a[i] + i` and the spread of `a[i] - i`. One pass keeps four numbers.

**The same index.** `i` and `j` may be equal, so a spread is never negative and a list of one value gives 0.

**Checking it.** The tests compare with the slow version for 150 random lists and for 400 wide values, and give lists of 100,000 values whose answers can be worked out by hand: the two ends, a rising list, all values equal, and one tall value in the middle.

**Complexity.** O(n) time, O(1) memory, against n² pairs. Mistakes to avoid: using only one of the two spreads, building the four cases and comparing them pair by pair (the n² loop again), and starting the maximum at 0 when the list is negative (use the first item).''',
    hints=[
        r'''Work out `[1, 3, -1]` by hand: the three pairs of indexes and their `abs(a[i] - a[j]) + abs(i - j)`. Which pair is best, and what is special about the numbers `a[i] + i` and `a[i] - i` there?''',
        r'''`abs(x)` is the larger of `x` and `-x`. Write each absolute value as a choice of sign: four signed sums. Each one is "a thing at i minus the same thing at j".''',
        r'''For "a thing at i minus the same thing at j", the best pair is the largest value of the thing minus its smallest. The things are `a[i] + i` and `a[i] - i`; the answer is the larger of the two spreads.''',
    ],
),
P(
    slug='insert-interval', title='Insert Interval', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Insert one interval into a sorted list of intervals that do not overlap, merging every interval it overlaps, in one pass: copy those before, widen over those that overlap, copy those after.',
    related=[
        {'slug': 'merge-intervals', 'why': 'The sorted-then-merged version, for a list that is not sorted.'},
        {'slug': 'lld-time-interval', 'why': 'Intervals of time as objects, with overlap and merging.'},
        {'slug': 'sliding-window-rate-limiter', 'why': 'Another list of times kept in order, with a pass over it.'},
    ],
    statement=r'''Write `insert_interval(intervals, new)`. `intervals` is a list of `[start, end]` pairs (`start <= end`) **sorted by start**, in which **no two overlap**. `new` is one more `[start, end]`. Return the list that results from adding `new`, still sorted, with every interval that `new` overlaps **merged** into it.

- Two intervals overlap when they share a point, so **touching counts**: `[1, 2]` and `[2, 3]` merge into `[1, 3]`. But `[2, 2]` and `[3, 3]` share no point and stay apart.
- `intervals` may be empty. `new` may be before everything, after everything, inside one interval, or cover many.
- Do not change `intervals` or the pairs in it; return a new list.
- The large tests have 30,000 intervals: do it in one pass, without sorting again.

**Examples**

```python
insert_interval([[1, 3], [6, 9]], [2, 5])     # [[1, 5], [6, 9]]
insert_interval([[1, 2], [3, 5], [6, 7], [8, 10], [12, 16]], [4, 8])
# [[1, 2], [3, 10], [12, 16]]
insert_interval([], [5, 7])                   # [[5, 7]]
insert_interval([[1, 2], [3, 4]], [2, 3])     # [[1, 4]]
```''',
    starter=r'''def insert_interval(intervals, new):
    """Add `new` to a sorted list of non-overlapping intervals, merging overlaps."""
    ...''',
    tests=r'''assert insert_interval([[1, 3], [6, 9]], [2, 5]) == [[1, 5], [6, 9]]
assert insert_interval([[1, 2], [3, 5], [6, 7], [8, 10], [12, 16]], [4, 8]) == [[1, 2], [3, 10], [12, 16]]
assert insert_interval([], [5, 7]) == [[5, 7]]
assert insert_interval([[1, 2], [5, 6]], [3, 4]) == [[1, 2], [3, 4], [5, 6]], "it fits in the gap"
assert insert_interval([[1, 2], [3, 4]], [2, 3]) == [[1, 4]], "touching both neighbours"
assert insert_interval([[2, 3]], [0, 1]) == [[0, 1], [2, 3]], "before everything"
assert insert_interval([[0, 1]], [2, 3]) == [[0, 1], [2, 3]], "after everything"
assert insert_interval([[1, 5]], [2, 3]) == [[1, 5]], "inside one interval"
assert insert_interval([[2, 3], [5, 6]], [0, 10]) == [[0, 10]], "it covers everything"
assert insert_interval([[1, 2], [4, 5]], [2, 4]) == [[1, 5]], "touching each at one point"
assert insert_interval([[1, 2]], [2, 2]) == [[1, 2]], "a point on the end"
assert insert_interval([[2, 2]], [3, 3]) == [[2, 2], [3, 3]], "single points that do not share a point"
assert insert_interval([[1, 1], [3, 3]], [2, 2]) == [[1, 1], [2, 2], [3, 3]], "no integer is shared"
assert insert_interval([[1, 4], [5, 6]], [4, 5]) == [[1, 6]], "it joins two"
data = [[1, 3], [6, 9]]
copy = [list(p) for p in data]
insert_interval(data, [2, 5])
assert data == copy, "the input must not change"

def slow(intervals, new):
    merged = []
    for lo, hi in sorted(intervals + [new]):
        if merged and lo <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], hi)
        else:
            merged.append([lo, hi])
    return merged

seed = 9
for _ in range(300):
    intervals, at = [], 0
    seed = (seed * 75 + 74) % 65537
    for _ in range(seed % 9):
        seed = (seed * 75 + 74) % 65537
        lo = at + 1 + seed % 3
        seed = (seed * 75 + 74) % 65537
        hi = lo + seed % 4
        intervals.append([lo, hi])
        at = hi
    seed = (seed * 75 + 74) % 65537
    lo = seed % 30
    seed = (seed * 75 + 74) % 65537
    new = [lo, lo + seed % 8]
    assert insert_interval(intervals, new) == slow(intervals, new), f"{intervals} + {new}"

many = [[3 * k, 3 * k + 1] for k in range(30000)]
assert insert_interval(many, [10, 60000]) == slow(many, [10, 60000]), "30,000 intervals, one insert that swallows 20,000"
assert insert_interval(many, [-5, -4]) == [[-5, -4]] + many, "30,000 intervals, added at the front"
assert insert_interval(many, [100000, 100001]) == many + [[100000, 100001]], "30,000 intervals, added at the end"
assert insert_interval(many, [4, 5]) == slow(many, [4, 5]), "30,000 intervals, one that fits in a gap"''',
    solution=r'''def insert_interval(intervals, new):
    start, end = new
    out = []
    i, n = 0, len(intervals)
    while i < n and intervals[i][1] < start:
        out.append(list(intervals[i]))
        i += 1
    while i < n and intervals[i][0] <= end:
        start = min(start, intervals[i][0])
        end = max(end, intervals[i][1])
        i += 1
    out.append([start, end])
    while i < n:
        out.append(list(intervals[i]))
        i += 1
    return out''',
    explanation=r'''**The idea.** The list is sorted and has no overlaps, so the intervals fall into three groups in this order, and one index walks through all of them:

1. those that **end before** the new one starts (`end < start`): copy them;
2. those that **overlap** it (their start is not after the new end): swallow them, taking the smaller start and the larger end, so that the new interval grows as it goes;
3. the rest, which start after it: copy them.

The widened interval is written between the first and the third group.

**Touching.** `intervals[i][1] < start` and `intervals[i][0] <= end` are the two conditions, and they say that touching intervals merge, as in the site's Merge Intervals. With `<` in the second they would not.

**No sorting.** Sorting everything again and merging works, and costs O(n log n). The list is already sorted, so one pass is enough, O(n). The longer way is still the one for a list that is not sorted.

**Checking it.** The tests compare with sort-and-merge for 300 random lists, cover the cases of the lecture (the gap, both ends, inside one, covering all, single points) and run 30,000 intervals.

**Complexity.** O(n) time and O(n) for the answer. Mistakes to avoid: `<` for touching intervals, forgetting that the new interval may come first or last, and changing the input's pairs.''',
    hints=[
        r'''Work out `[[1, 3], [6, 9]]` with `[2, 5]` by hand. Which interval is left alone, and which is changed? What are the three kinds of interval compared with the new one?''',
        r'''Because the list is sorted, the intervals that end before the new one starts come first, then those that overlap it, then those that start after it. One index can pass through the three groups.''',
        r'''For each interval that overlaps, make the new interval `[min(starts), max(ends)]` and carry on; when none does, write the new interval and copy the rest. An interval overlaps when its start is no later than the new end (touching counts).''',
    ],
),
P(
    slug='add-one-to-number', title='Add One To Number', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Add one to a number held as a list of digits, as in school: from the right every 9 becomes 0 and the carry goes on; if all digits are 9 a new leading 1 appears; leading zeros of the input are dropped.',
    related=[
        {'slug': 'add-two-numbers', 'why': 'Adding two numbers digit by digit, with the same carry.'},
        {'slug': 'add-binary-strings', 'why': 'The same carry in base 2.'},
        {'slug': 'sum-of-digits', 'why': 'Another task done one digit at a time.'},
    ],
    statement=r'''A non-negative whole number is given as a list of its digits, **most significant first**, each a number from 0 to 9. Write `add_one(digits)`, which returns the digits of **the number plus one**, in the same form.

- The input has at least one digit and **may start with zeros**: `[0, 0, 3]` is the number 3. The answer must **not** start with a zero.
- Do not turn the digits into an integer: the large tests have 100,000 digits, and Python will not convert a string of more than 4,300 digits to an integer by default.
- You may change the list or build a new one; the tests do not look at the input afterwards.

**Examples**

```python
add_one([1, 2, 3])    # [1, 2, 4]
add_one([1, 2, 9])    # [1, 3, 0]
add_one([9, 9, 9])    # [1, 0, 0, 0]
add_one([0, 0, 3])    # [4]
add_one([0])          # [1]
```''',
    starter=r'''def add_one(digits):
    """The digits of the number plus one, most significant first, with no leading zero."""
    ...''',
    tests=r'''assert add_one([1, 2, 3]) == [1, 2, 4]
assert add_one([1, 2, 9]) == [1, 3, 0]
assert add_one([1, 9, 9, 9]) == [2, 0, 0, 0], "the carry goes as far as the 1"
assert add_one([9, 9, 9]) == [1, 0, 0, 0], "all nines: a new digit"
assert add_one([9]) == [1, 0]
assert add_one([0]) == [1]
assert add_one([0, 0, 3]) == [4], "leading zeros are dropped"
assert add_one([0, 0, 0]) == [1]
assert add_one([0, 9, 9]) == [1, 0, 0], "a leading zero takes the carry"
assert add_one([0, 0, 9]) == [1, 0]
assert add_one([4, 9, 9]) == [5, 0, 0]
assert add_one([8]) == [9]
assert add_one([1, 0, 9, 0, 9]) == [1, 0, 9, 1, 0], "a carry that stops in the middle"

def slow(digits):
    return [int(c) for c in str(int("".join(map(str, digits))) + 1)]

seed = 17
for _ in range(300):
    digits = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(1 + seed % 25):
        seed = (seed * 75 + 74) % 65537
        digits.append(9 if seed % 3 == 0 else seed % 10)
    assert add_one(list(digits)) == slow(digits), f"{digits}"

assert add_one([9] * 100000) == [1] + [0] * 100000, "100,000 nines"
assert add_one([4] * 99999 + [9]) == [4] * 99998 + [5, 0], "100,000 digits, the carry goes one place"
assert add_one([0] + [9] * 99999) == [1] + [0] * 99999, "a leading zero and 99,999 nines"
assert add_one([0] * 50000 + [7]) == [8], "50,000 leading zeros"
assert add_one([3] * 100000) == [3] * 99999 + [4], "no carry at all"''',
    solution=r'''def add_one(digits):
    d = list(digits)
    i = len(d) - 1
    while i >= 0 and d[i] == 9:
        d[i] = 0
        i -= 1
    if i >= 0:
        d[i] += 1
    else:
        d.insert(0, 1)
    k = 0
    while k < len(d) - 1 and d[k] == 0:
        k += 1
    return d[k:]''',
    explanation=r'''**The idea.** It is the carry of school addition, from the right. Every 9 plus the carry is 10: the digit becomes 0 and the carry goes on. The first digit that is not 9 takes the one, and the carrying **stops**: nothing to the left of it changes. If every digit was 9, the carry falls off the left end and the answer has a new leading 1.

**Leading zeros.** The input may start with zeros, and the number is the same without them, so the answer must have none. After adding, skip the zeros at the front, but keep at least one digit.

**Why not an integer.** Converting the digits to an integer, adding one and converting back is the shortest program, and fails on long inputs: Python refuses by default to convert a string of more than 4,300 digits (a `ValueError`), and in many languages an integer has a fixed size. The digit loop does 100,000 digits in one pass.

**Checking it.** The tests compare with the integer way for 300 random numbers of up to 25 digits (many of them rich in nines), and give 100,000 digits in five shapes: all nines, a carry of one place, a leading zero with 99,999 nines, 50,000 leading zeros, and no carry.

**Complexity.** O(n) time, and O(n) for the answer. Mistakes to avoid: carrying on after the first digit that is not 9, forgetting the all-nines case, and leaving the leading zeros in.''',
    hints=[
        r'''Add one to `1, 2, 9` and to `9, 9, 9` by hand, the way you would on paper, from the right. Where does the carry stop in each?''',
        r'''From the right: while the digit is 9, make it 0 and move left. The first digit that is not 9 gets one added, and you are done. If you run off the left end, put a 1 in front.''',
        r'''Do not convert to an integer. And check the input for leading zeros: after the addition, drop the zeros at the front, but keep at least one digit.''',
    ],
),
]
