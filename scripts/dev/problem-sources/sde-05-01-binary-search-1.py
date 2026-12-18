# SDE Program, track 05, lecture 45 (Binary Search 1). The problem map sets five coding problems for this lecture's day (Day 46), none on the site yet. They are built here from the map's one-line
# descriptions: Sorted Insert Position (the first place not smaller than the target), Search for a Range (the first and the last place of a value), Single Element in Sorted Array (every value twice
# except one: halving on the pairs), Find a peak element (any place not smaller than its neighbours, in O(log n)) and Matrix Search (rows sorted, each row after the last number of the row before:
# one sorted list of n * m numbers). Every answer is checked against a slow version that scans on small inputs; the big inputs have answers that are worked out another way.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-05-01-binary-search-1.py
LECTURE = 'sde-program/05-advanced-dsa-2/01-binary-search-1/README.md'

PROBLEMS = [
P(
    slug='sorted-insert-position', title='Sorted Insert Position', topic='binary-search-and-sorting', difficulty='beginner', module=LECTURE,
    description='Find the place where a target is, or where it would be inserted to keep a sorted list sorted: the first place whose item is not smaller than the target, by binary search.',
    related=[
        {'slug': 'binary-search', 'why': 'The same halving, asking "is it here?" instead of "where does it go?".'},
        {'slug': 'fix-insert-position', 'why': 'A binary search for an insert position with two off-by-one slips: the same loop, broken.'},
        {'slug': 'kth-smallest-element', 'why': 'Another question about the place of a value in the sorted order.'},
    ],
    statement=r'''Write `sorted_insert_position(nums, target)`. `nums` is sorted in **increasing** order. Return the place where `target` is, or the place where it would be inserted to keep the list sorted. If `target` occurs more than once, return the **first** of its places. If every value is smaller than `target`, the place is `len(nums)`.

- `1 <= len(nums) <= 10**5` and each value, and `target`, is between `-10**9` and `10**9`. Values can repeat.
- Do not change `nums`.
- Reading from the left to the first item that is not smaller takes up to 100,000 looks. Aim for O(log n).

**Examples**

```python
sorted_insert_position([1, 3, 5, 6], 5)   # 2
sorted_insert_position([1, 3, 5, 6], 2)   # 1
sorted_insert_position([1, 3, 5, 6], 7)   # 4
sorted_insert_position([1, 3, 5, 6], 0)   # 0
```''',
    starter=r'''def sorted_insert_position(nums, target):
    """The place of target, or where it would be inserted."""
    ...''',
    tests=r'''assert sorted_insert_position([1, 3, 5, 6], 5) == 2
assert sorted_insert_position([1, 3, 5, 6], 2) == 1
assert sorted_insert_position([1, 3, 5, 6], 7) == 4
assert sorted_insert_position([1, 3, 5, 6], 0) == 0
assert sorted_insert_position([4], 4) == 0
assert sorted_insert_position([4], 3) == 0
assert sorted_insert_position([4], 5) == 1, "after the only item"
assert sorted_insert_position([2, 2, 2, 2], 2) == 0, "the first of equal values"
assert sorted_insert_position([1, 2, 2, 2, 3], 2) == 1
assert sorted_insert_position([1, 2, 2, 2, 3], 3) == 4
assert sorted_insert_position([-10**9, 0, 10**9], 10**9) == 2
assert sorted_insert_position([-10**9, 0, 10**9], -10**9) == 0


def slow(nums, target):
    for i in range(len(nums)):
        if nums[i] >= target:
            return i
    return len(nums)


seed = 5
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    values = []
    for _ in range(1 + seed % 14):
        seed = (seed * 75 + 74) % 65537
        values.append(seed % 12)
    values.sort()
    for target in range(-1, 13):
        assert sorted_insert_position(values, target) == slow(values, target), f"{values}, {target}"

big = list(range(0, 200000, 2))
assert sorted_insert_position(big, 0) == 0
assert sorted_insert_position(big, 99999) == 50000, "between two items"
assert sorted_insert_position(big, 100000) == 50000
assert sorted_insert_position(big, 199998) == 99999
assert sorted_insert_position(big, 199999) == 100000, "after every item"''',
    solution=r'''def sorted_insert_position(nums, target):
    lo, hi = 0, len(nums)
    while lo < hi:
        mid = (lo + hi) // 2
        if nums[mid] >= target:
            hi = mid
        else:
            lo = mid + 1
    return lo''',
    explanation=r'''**The idea.** Write next to each item the answer to "is it **not smaller** than the target?". In a sorted list the answers are some "no" items followed by some "yes" items, so the place asked for is where the answers **turn** from no to yes, and halving finds a turning point. The place is also the place of the first item that is not smaller than the target, or `len(nums)` if there is none.

**The loop.** `lo` and `hi` are the first and the last place the answer can be, and `hi` starts at `len(nums)`, one past the last item, because "every item is smaller" puts the turn at the end. Look at the middle item. If it is not smaller than the target the answer is at the middle or before it, so `hi = mid`; if it is smaller the answer is after it, so `lo = mid + 1`. The loop is `while lo < hi`, and it ends with `lo == hi`, the answer. Every look halves the range: at most 17 looks for 100,000 items.

**Repeated values.** An item equal to the target counts as "not smaller", so the answer is the **first** of the equal items. A test with `[2, 2, 2, 2]` and `[1, 2, 2, 2, 3]` checks it.

**Checking it.** The tests compare with a scan for 300 random lists with repeated values and every target from -1 to 12, and use lists of 100,000 items with targets below everything, between two items and above everything.

**Complexity.** O(log n) time and O(1) memory. Mistakes to avoid: `hi = len(nums) - 1` (the answer can never be the end), `hi = mid - 1` after a "yes" (it throws away a place that may be the answer), and `>` in place of `>=` (a target that is there is passed).''',
    hints=[
        r'''For `[1, 3, 5, 6]` and the target 5, write "no" or "yes" under each item for "is it not smaller than 5?". What do the answers look like, and where is the place you want?''',
        r'''The answers are some "no" and then some "yes". Look at the middle item: if its answer is "yes", where can the first "yes" be, and if "no"?''',
        r'''Start with `lo = 0` and `hi = len(nums)`, and loop `while lo < hi`. When the middle item is not smaller than the target set `hi = mid`, otherwise `lo = mid + 1`. Return `lo`.''',
    ],
),
P(
    slug='search-for-a-range', title='Search for a Range', topic='binary-search-and-sorting', difficulty='intermediate', module=LECTURE,
    description='Find the first and the last place of a target in a sorted list that may repeat it, in O(log n): the first place not smaller than the target, and the first place bigger.',
    related=[
        {'slug': 'sorted-insert-position', 'why': 'The first place not smaller than the target: the first half of this problem.'},
        {'slug': 'binary-search', 'why': 'Finds some place of the target; here you need its first and its last.'},
        {'slug': 'count-multiples-in-range', 'why': 'Another count that is the difference of two boundaries.'},
    ],
    statement=r'''Write `search_for_a_range(nums, target)`. `nums` is sorted in **increasing** order and can repeat a value. Return `[first, last]`, the first and the last place where `target` stands (places counted from 0). If `target` is not in the list, return `[-1, -1]`.

- `1 <= len(nums) <= 10**5` and each value, and `target`, is between `-10**9` and `10**9`.
- Do not change `nums`.
- Walking the whole list takes 100,000 looks. Aim for O(log n): two binary searches.

**Examples**

```python
search_for_a_range([5, 7, 7, 8, 8, 10], 8)
# [3, 4]
search_for_a_range([5, 7, 7, 8, 8, 10], 6)
# [-1, -1]
search_for_a_range([5, 7, 7, 8, 8, 10], 5)
# [0, 0]
```''',
    starter=r'''def search_for_a_range(nums, target):
    """[first, last] place of target, or [-1, -1]."""
    ...''',
    tests=r'''assert search_for_a_range([5, 7, 7, 8, 8, 10], 8) == [3, 4]
assert search_for_a_range([5, 7, 7, 8, 8, 10], 6) == [-1, -1]
assert search_for_a_range([5, 7, 7, 8, 8, 10], 5) == [0, 0]
assert search_for_a_range([5, 7, 7, 8, 8, 10], 10) == [5, 5]
assert search_for_a_range([5, 7, 7, 8, 8, 10], 4) == [-1, -1], "below every item"
assert search_for_a_range([5, 7, 7, 8, 8, 10], 11) == [-1, -1], "above every item"
assert search_for_a_range([3], 3) == [0, 0]
assert search_for_a_range([3], 4) == [-1, -1]
assert search_for_a_range([2, 2, 2, 2, 2], 2) == [0, 4], "all equal"
assert search_for_a_range([1, 1, 2, 3, 3, 3], 3) == [3, 5], "a run at the end"
assert search_for_a_range([1, 1, 2, 3, 3, 3], 1) == [0, 1], "a run at the start"
assert search_for_a_range([-10**9, 0, 10**9], 0) == [1, 1]


def slow(nums, target):
    places = [i for i in range(len(nums)) if nums[i] == target]
    return [places[0], places[-1]] if places else [-1, -1]


seed = 7
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    values = []
    for _ in range(1 + seed % 14):
        seed = (seed * 75 + 74) % 65537
        values.append(seed % 8)
    values.sort()
    for target in range(-1, 9):
        assert search_for_a_range(values, target) == slow(values, target), f"{values}, {target}"

big = [k // 3 for k in range(100000)]
assert search_for_a_range(big, 500) == [1500, 1502]
assert search_for_a_range(big, 0) == [0, 2]
assert search_for_a_range(big, 33333) == [99999, 99999], "the last value stands once"
assert search_for_a_range(big, 33334) == [-1, -1]
assert search_for_a_range([7] * 100000, 7) == [0, 99999]
assert search_for_a_range([7] * 100000, 8) == [-1, -1]''',
    solution=r'''def search_for_a_range(nums, target):
    def first_not_smaller(x):
        lo, hi = 0, len(nums)
        while lo < hi:
            mid = (lo + hi) // 2
            if nums[mid] >= x:
                hi = mid
            else:
                lo = mid + 1
        return lo

    def first_bigger(x):
        lo, hi = 0, len(nums)
        while lo < hi:
            mid = (lo + hi) // 2
            if nums[mid] > x:
                hi = mid
            else:
                lo = mid + 1
        return lo

    first = first_not_smaller(target)
    if first == len(nums) or nums[first] != target:
        return [-1, -1]
    return [first, first_bigger(target) - 1]''',
    explanation=r'''**The idea.** The first place of the target is the first place whose item is **not smaller** than it (the insert position). The last place is just **before** the first place whose item is **bigger** than it. Both are the same binary search, asking a different yes/no question: "is `nums[mid] >= x`?" for the first and "is `nums[mid] > x`?" for the second. In each the answers run "no, no, ..., yes, yes" down the sorted list, and the search finds where they turn.

**The two loops.** `lo = 0`, `hi = len(nums)` and `while lo < hi`: on a "yes" set `hi = mid`, on a "no" set `lo = mid + 1`, and the answer is `lo`. They differ in one character, `>=` against `>`. The second one does not use `target + 1`, which only works for whole numbers.

**Is it there?** The first place not smaller can be the end of the list, or hold a bigger item, when the target is not in the list. So the answer is `[-1, -1]` when `first == len(nums)` or `nums[first] != target`.

**Checking it.** The tests compare with a scan that collects every place, for 300 random lists with repeated values and every target from -1 to 8, and use a list of 100,000 items where each value repeats three times, and a list of 100,000 equal values.

**Complexity.** Two searches, O(log n) time and O(1) memory: 34 looks for 100,000 items against 100,000 for a walk. Mistakes to avoid: returning `first` without checking `nums[first] == target`, a loop that stops at any place equal to the target (it finds some place of the range, not its ends), and `target + 1` for values that are not whole numbers.''',
    hints=[
        r'''For `[5, 7, 7, 8, 8, 10]` and the target 8, which item is the first one that is not smaller than 8? Which is the first one that is bigger than 8? What is the answer from those two places?''',
        r'''Both questions have answers that run "no, no, ..., yes, yes" down the list, so each is a binary search for a turning point, like an insert position. How do the two loops differ?''',
        r'''Write a helper with `lo = 0`, `hi = len(nums)`, `while lo < hi`, and `hi = mid` when the middle answers yes. Use `>=` for the first place and `>` for the second. Return `[-1, -1]` if the first place is the end or does not hold the target.''',
    ],
),
P(
    slug='single-element-in-sorted-array', title='Single Element in Sorted Array', topic='binary-search-and-sorting', difficulty='intermediate', module=LECTURE,
    description='Find the one value that stands once in a sorted list where every other value stands twice, in O(log n), by halving on the pairs: they match before the single item and are shifted by one after it.',
    related=[
        {'slug': 'single-number', 'why': 'The same task for a list that is not sorted, solved with XOR in O(n).'},
        {'slug': 'binary-search', 'why': 'The same halving, on a yes/no question about a pair instead of a comparison with a target.'},
        {'slug': 'find-minimum-in-rotated-sorted-array', 'why': 'Another sorted list with a hidden turning point that halving finds.'},
    ],
    statement=r'''Write `single_element(nums)`. `nums` is sorted in **increasing** order and every value occurs **twice**, except one value that occurs **once**. Return that value.

- `1 <= len(nums) <= 10**5`, and `len(nums)` is odd. Each value is between `-10**9` and `10**9`.
- Do not change `nums`.
- XOR-ing every item or walking the pairs takes up to 50,000 steps. Aim for O(log n), using that the list is sorted.

**Examples**

```python
single_element([1, 1, 2, 3, 3, 4, 4, 8, 8])
# 2
single_element([3, 3, 7, 7, 10, 11, 11])
# 10
single_element([5])
# 5
```''',
    starter=r'''def single_element(nums):
    """The value that occurs once."""
    ...''',
    tests=r'''assert single_element([1, 1, 2, 3, 3, 4, 4, 8, 8]) == 2
assert single_element([3, 3, 7, 7, 10, 11, 11]) == 10
assert single_element([5]) == 5
assert single_element([1, 2, 2]) == 1, "the single item first"
assert single_element([1, 1, 2]) == 2, "the single item last"
assert single_element([1, 1, 2, 2, 3]) == 3
assert single_element([4, 5, 5, 6, 6]) == 4
assert single_element([-9, -9, -3, 0, 0]) == -3, "negative values"
assert single_element([-10**9, 10**9, 10**9]) == -10**9


def slow(nums):
    for v in set(nums):
        if nums.count(v) == 1:
            return v


for count in range(1, 9):
    for at in range(count):
        values = []
        for k in range(count):
            values += [10 * k - 25] if k == at else [10 * k - 25, 10 * k - 25]
        assert single_element(values) == 10 * at - 25, f"{values}"

seed = 11
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    count = 1 + seed % 8
    distinct = []
    while len(distinct) < count:
        seed = (seed * 75 + 74) % 65537
        if seed % 40 not in distinct:
            distinct.append(seed % 40)
    distinct.sort()
    seed = (seed * 75 + 74) % 65537
    at = seed % count
    values = []
    for k, v in enumerate(distinct):
        values += [v] if k == at else [v, v]
    assert single_element(values) == slow(values), f"{values}"

big = []
for v in range(50000):
    big += [v] if v == 35000 else [v, v]
assert len(big) == 99999
assert single_element(big) == 35000
assert single_element([v for v in range(1, 50000) for _ in (0, 1)] + [50000]) == 50000, "last of 99,999"
assert single_element([0] + [v for v in range(1, 50000) for _ in (0, 1)]) == 0, "first of 99,999"''',
    solution=r'''def single_element(nums):
    lo, hi = 0, (len(nums) - 1) // 2
    while lo < hi:
        mid = (lo + hi) // 2
        if nums[2 * mid] == nums[2 * mid + 1]:
            lo = mid + 1
        else:
            hi = mid
    return nums[2 * lo]''',
    explanation=r'''**The idea.** Look at the **pairs** of places: pair `k` is the places `2k` and `2k + 1`. **Before** the single item every pair starts on an even place and holds two equal values. **At or after** the single item everything is shifted by one place, so the pair at `2k, 2k + 1` holds the second item of one value and the first item of the next, which differ (the list is sorted and the values are different). So "does pair `k` match?" answers yes, yes, ..., no, no, ..., and the single item is where the answers turn. The last pair is the last place on its own, and it counts as "no".

**The loop.** `lo = 0` and `hi = (len(nums) - 1) // 2`, the number of the last pair, and `while lo < hi`. Look at pair `mid`: if it matches the single item is **after** it, so `lo = mid + 1`; if it does not, the single item is in this pair or before it, so `hi = mid`. The answer is `nums[2 * lo]`. Since `mid < hi`, the place `2 * mid + 1` is always a real place.

**Why not halve on places?** A search on the place `mid` has to look at its partner, which is `mid + 1` or `mid - 1` depending on the parity of `mid`: that is where the mistakes are. Halving on the pair number removes the parity.

**Checking it.** The tests try every position of the single item in lists of 1 to 8 values, compare with a count for 300 random lists, and use lists of 99,999 items with the single item in the middle, at the start and at the end.

**Complexity.** O(log n) time and O(1) memory: 16 looks for 99,999 items, against 35,001 for walking the pairs to the single item at place 70,000. Mistakes to avoid: comparing with the wrong partner, returning the second item of the pair, and a `hi` that cannot reach the last pair (then a single item at the end is never found).''',
    hints=[
        r'''In `[1, 1, 2, 3, 3, 4, 4, 8, 8]` look at the pairs of places (0, 1), (2, 3), (4, 5), ... Which pairs hold two equal values? What changes after the 2?''',
        r'''Before the single item, the pair that starts at an even place matches. After it, the pairs that start at an even place do not. So "does the pair match?" is a yes/no question that turns once. Which half do you keep after a match?''',
        r'''Halve on the pair numbers `lo = 0` to `hi = (len(nums) - 1) // 2`. If `nums[2 * mid] == nums[2 * mid + 1]` set `lo = mid + 1`, otherwise `hi = mid`. Return `nums[2 * lo]`.''',
    ],
),
P(
    slug='find-a-peak-element', title='Find a peak element', topic='binary-search-and-sorting', difficulty='intermediate', module=LECTURE,
    description='Find any place of a list whose item is not smaller than its neighbours, in O(log n): compare the middle item with the next one and keep the half that must hold a peak.',
    related=[
        {'slug': 'binary-search', 'why': 'Another halving, here without a sorted list: the comparison decides which half holds the answer.'},
        {'slug': 'find-minimum-in-rotated-sorted-array', 'why': 'Another search for a turning point in a list that is not sorted from end to end.'},
        {'slug': 'trapping-rain-water', 'why': 'Another problem about the peaks and valleys of a list.'},
    ],
    statement=r'''Write `find_a_peak(nums)`. A **peak** is an item that is **not smaller** than the item on each side of it (the first item has only a right neighbour and the last only a left one). Return the place of **any** peak, counted from 0. `nums` is not sorted. Every list has a peak, for example its biggest item.

- `1 <= len(nums) <= 10**5` and each value is between `-10**9` and `10**9`. Neighbours can be equal.
- Do not change `nums`.
- Checking every place takes up to 100,000 looks. Aim for O(log n).
- The tests accept **any** peak: a list can have several.

**Examples**

```python
find_a_peak([1, 3, 20, 4, 1, 0])
# 2
find_a_peak([1, 2, 3, 4, 5])
# 4
find_a_peak([5, 4, 3])
# 0
```''',
    starter=r'''def find_a_peak(nums):
    """The place of any item not smaller than its neighbours."""
    ...''',
    tests=r'''def is_peak(nums, i):
    left = i == 0 or nums[i - 1] <= nums[i]
    right = i == len(nums) - 1 or nums[i + 1] <= nums[i]
    return left and right


def ok(nums):
    i = find_a_peak(nums)
    assert isinstance(i, int) and 0 <= i < len(nums), f"{nums}: place {i} is not in the list"
    assert is_peak(nums, i), f"{nums}: place {i} is not a peak"


assert find_a_peak([1, 3, 20, 4, 1, 0]) == 2, "the only peak"
assert find_a_peak([1, 2, 3, 4, 5]) == 4, "the only peak is the last place"
assert find_a_peak([5, 4, 3]) == 0, "the only peak is the first place"
assert find_a_peak([7]) == 0
ok([2, 6, 3, 8, 1])
ok([2, 2, 2])
ok([1, 1, 2, 2, 1, 1])
ok([3, 1])
ok([1, 3])
ok([1, 2, 1, 2, 1, 2, 1])
ok([5, 5, 5, 5, 5, 5, 6])
ok([-10**9, 10**9, -10**9])

for length in range(1, 9):
    for code in range(3**length):
        values = []
        for _ in range(length):
            values.append(code % 3)
            code //= 3
        ok(values)

seed = 13
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    values = []
    for _ in range(1 + seed % 30):
        seed = (seed * 75 + 74) % 65537
        values.append(seed % 6)
    ok(values)

n = 100000
ok(list(range(n)))
ok(list(range(n, 0, -1)))
ok([min(k, n - k) for k in range(n)])
ok([abs(k - 70000) for k in range(n)])
ok([7] * n)
ok([(k * 7919) % 10007 for k in range(n)])''',
    solution=r'''def find_a_peak(nums):
    lo, hi = 0, len(nums) - 1
    while lo < hi:
        mid = (lo + hi) // 2
        if nums[mid] < nums[mid + 1]:
            lo = mid + 1
        else:
            hi = mid
    return lo''',
    explanation=r'''**The idea.** Look at the middle item and the one **after** it. If the middle is **smaller**, the list is climbing there. Walk to the right: it either keeps climbing to the end of the list (the last item is a peak) or stops climbing somewhere (that place is a peak). So a peak is to the right, and `lo = mid + 1`. If the middle is **not smaller** than the next, the middle is not below its right side, so a peak is at the middle or to its left, and `hi = mid`.

**Why it is right.** Keep the range so that the item just before `lo` is smaller than `nums[lo]` (or `lo` is 0) and the item just after `hi` is not bigger than `nums[hi]` (or `hi` is the last place). Then the biggest item of `[lo, hi]` is a peak of the whole list, so the range always holds one. Both updates keep this true. The loop ends with `lo == hi`, one place, which therefore is a peak. The list does not have to be sorted: halving needs a comparison that tells which half **must** hold an answer.

**Checking it.** The tests check that the returned place is a peak, not that it is a particular one: they try every list of up to 8 values from 0 to 2 (9,840 lists in all), 300 random lists with repeated values, and lists of 100,000 values that climb, fall, rise and fall, form a valley or a plateau.

**Complexity.** O(log n) time and O(1) memory: 16 looks for 100,000 items, against 100,000 for a walk that ends at the last place. Mistakes to avoid: comparing with `nums[mid - 1]` and `nums[mid + 1]` in one test (`mid + 1` can be past the end), `hi = mid - 1` (the middle can be the peak), and expecting the same peak as a scan.''',
    hints=[
        r'''Which items of `[2, 6, 3, 8, 1]` are peaks? If the list is not sorted, what does a comparison between two neighbours tell you about where a peak must be?''',
        r'''If `nums[mid] < nums[mid + 1]`, the list climbs there. Follow it to the right: where can it end? What if `nums[mid] >= nums[mid + 1]`?''',
        r'''Use `lo = 0`, `hi = len(nums) - 1` and `while lo < hi`. When `nums[mid] < nums[mid + 1]` set `lo = mid + 1`, otherwise `hi = mid`. Return `lo`.''',
    ],
),
P(
    slug='matrix-search', title='Matrix Search', topic='binary-search-and-sorting', difficulty='intermediate', module=LECTURE,
    description='Say whether a target is in a matrix whose rows are sorted and each row starts after the last number of the row before: read row by row it is one sorted list, so one binary search over n * m places does it.',
    related=[
        {'slug': 'search-row-and-column-sorted-matrix', 'why': 'The matrix whose rows and columns are sorted but which is not one sorted list: a different search.'},
        {'slug': 'binary-search', 'why': 'The same halving, with the place k read as a row and a column.'},
        {'slug': 'matrix-transpose', 'why': 'Another problem about turning places of a matrix into rows and columns.'},
    ],
    statement=r'''Write `matrix_search(matrix, target)`. `matrix` has `n` rows of `m` numbers each. Every row is sorted in **increasing** order, and the first number of each row is **bigger** than the last number of the row before it. Return `True` if `target` is in the matrix and `False` if not.

- `1 <= n, m` and `n * m <= 10**6`. Each number, and `target`, is between `-10**9` and `10**9`.
- Do not change `matrix`.
- Looking at every cell takes up to 1,000,000 looks. Aim for O(log(n * m)).

**Examples**

```python
grid = [[1, 3, 5, 7],
        [10, 11, 16, 20],
        [23, 30, 34, 60]]
matrix_search(grid, 3)    # True
matrix_search(grid, 13)   # False
```''',
    starter=r'''def matrix_search(matrix, target):
    """True if target is in the matrix."""
    ...''',
    tests=r'''grid = [[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]]
assert matrix_search(grid, 3)
assert not matrix_search(grid, 13)
assert matrix_search(grid, 60), "the last cell"
assert matrix_search(grid, 1), "the first cell"
assert not matrix_search(grid, 0), "below everything"
assert not matrix_search(grid, 61), "above everything"
assert matrix_search(grid, 10), "the first cell of a row"
assert matrix_search(grid, 20), "the last cell of a row"
assert not matrix_search(grid, 8), "between two rows"
assert matrix_search([[5]], 5)
assert not matrix_search([[5]], 4)
assert matrix_search([[1, 2, 3, 4, 5]], 4), "a single row"
assert not matrix_search([[1, 2, 3, 4, 5]], 6)
assert matrix_search([[1], [3], [5], [7]], 5), "a single column"
assert not matrix_search([[1], [3], [5], [7]], 4)
assert matrix_search([[-10**9, 0], [1, 10**9]], 10**9)


def slow(matrix, target):
    return any(x == target for row in matrix for x in row)


seed = 15
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    n, m = 1 + seed % 4, 1 + seed // 7 % 5
    flat = []
    while len(flat) < n * m:
        seed = (seed * 75 + 74) % 65537
        if seed % 60 not in flat:
            flat.append(seed % 60)
    flat.sort()
    rows = [flat[r * m:(r + 1) * m] for r in range(n)]
    for target in range(-1, 61):
        assert bool(matrix_search(rows, target)) == slow(rows, target), f"{rows}, {target}"

wide = [[3 * (r * 400 + c) for c in range(400)] for r in range(300)]
assert matrix_search(wide, 0)
assert matrix_search(wide, 3 * 299 * 400 + 3 * 399), "the last cell of 120,000"
assert matrix_search(wide, 3 * (150 * 400 + 200))
assert not matrix_search(wide, 1)
assert not matrix_search(wide, 3 * (150 * 400 + 200) + 1)
tall = [[2 * (r * 3 + c) for c in range(3)] for r in range(40000)]
assert matrix_search(tall, 2 * (39999 * 3 + 2))
assert not matrix_search(tall, 2 * (20000 * 3 + 1) + 1)''',
    solution=r'''def matrix_search(matrix, target):
    n, m = len(matrix), len(matrix[0])
    lo, hi = 0, n * m - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        x = matrix[mid // m][mid % m]
        if x == target:
            return True
        if x < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return False''',
    explanation=r'''**The idea.** The condition of the problem says that each row starts after the last number of the row before. So read row after row, the `n * m` numbers form **one sorted list**. Search that list by halving, without building it: the place `k` of the list is row `k // m` and column `k % m`, where `m` is the number of columns.

**The loop.** `lo = 0`, `hi = n * m - 1` and `while lo <= hi`, the plain binary search of the lecture. Look at the cell of place `mid`: equal to the target means found, smaller means the target is after it (`lo = mid + 1`), bigger means before it (`hi = mid - 1`).

**Another way.** Halve over the rows by their first number to find the only row that can hold the target, then halve inside it: log2(n) + log2(m) looks, the same as log2(n * m). The single search is shorter to write and has one loop to get right.

**When it does not apply.** If only the rows and the columns are sorted (a row does not have to start after the row before), the matrix is **not** one sorted list, and this search is wrong. That matrix is the one of "Search in a Row-wise and Column-wise Sorted Matrix", searched from a corner in O(n + m).

**Checking it.** The tests compare with a scan of every cell for 300 random matrices of up to 4 by 5 and every number from -1 to 60, and use a matrix of 300 rows by 400 columns and one of 40,000 rows by 3 columns.

**Complexity.** O(log(n * m)) time and O(1) memory: 20 looks for a matrix of a million cells. Mistakes to avoid: using the number of rows for `m`, swapping the row and the column, stopping at `lo < hi` (a matrix of one cell is never looked at), and copying the matrix into one list (that costs `n * m`).''',
    hints=[
        r'''Write the numbers of `[[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]]` on one line, row after row. What do you see?''',
        r'''It is one sorted list of `n * m` numbers. If you number its places 0, 1, 2, ..., which row and which column is the place `k`? (Use `m`, the number of columns.)''',
        r'''Do the plain binary search with `lo = 0`, `hi = n * m - 1`, and read `matrix[mid // m][mid % m]` for the middle place.''',
    ],
),
]
