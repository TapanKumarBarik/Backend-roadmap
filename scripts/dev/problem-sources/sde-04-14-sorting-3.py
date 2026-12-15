# SDE Program, track 04, lecture 44 (Sorting 3). The problem map sets four coding problems for this lecture's day (Day 45): Sum the Difference is on the site already (lecture 18 taught it with the
# contribution of each sorted item). Three are built here from the map's one-line descriptions: QuickSort (sort by partitioning around a pivot; the tests include the lists that break a careless
# quicksort, sorted, reversed and all equal at 100,000 values), Maximum Unsorted Subarray (the shortest stretch that, once sorted, sorts the whole list, by a pass from each end) and Maximum &
# Minimum Magic (pair up an even list: the biggest and the smallest total of the differences, by sorting). Every answer is checked against a slow version that tries everything on small inputs;
# the big inputs have answers that are worked out another way.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-04-14-sorting-3.py
LECTURE = 'sde-program/04-advanced-dsa-1/14-sorting-3/README.md'

PROBLEMS = [
P(
    slug='quicksort', title='QuickSort', topic='binary-search-and-sorting', difficulty='intermediate', module=LECTURE,
    description='Sort a list with quicksort, partitioning around a pivot: a random pivot and three parts (smaller, equal, bigger) keep it fast on sorted, reversed and all-equal lists of 100,000 values.',
    related=[
        {'slug': 'sort-colors', 'why': 'The three-part partition (smaller, equal, bigger) that a quicksort with repeats needs, with the pivot 1.'},
        {'slug': 'kth-smallest-element', 'why': 'The same partition, used to find one place of the sorted list without sorting all of it.'},
        {'slug': 'merge-sorted-array', 'why': 'The other fast sort: merge sort, which works by merging instead of partitioning.'},
    ],
    statement=r'''Write `quicksort(nums)`. Return the values of `nums` in **increasing** order, sorted by **quicksort**: pick a pivot, partition the list into the values smaller than the pivot, equal to it and bigger than it, and sort the smaller and the bigger part the same way.

- `1 <= len(nums) <= 10**5` and each value is between `-10**9` and `10**9`. Values can repeat.
- Do not change `nums`: return a new list.
- The tests include the lists that break a careless quicksort: 100,000 values **already sorted**, in **reverse** order, **all equal**, and with only **ten different values**. A quicksort that always takes the first (or the last) item as the pivot does about 5 billion comparisons on the sorted ones, and one that splits into two parts only does the same on the equal ones.
- Python's `sorted` would pass the tests, but this problem is about the partition.

**Examples**

```python
quicksort([5, 2, 8, 1, 9, 3, 7, 4])    # [1, 2, 3, 4, 5, 7, 8, 9]
quicksort([3, 3, 3])                   # [3, 3, 3]
quicksort([2, 1])                      # [1, 2]
quicksort([7])                         # [7]
```''',
    starter=r'''def quicksort(nums):
    """nums in increasing order, as a new list, sorted by quicksort."""
    ...''',
    tests=r'''assert quicksort([5, 2, 8, 1, 9, 3, 7, 4]) == [1, 2, 3, 4, 5, 7, 8, 9]
assert quicksort([3, 3, 3]) == [3, 3, 3]
assert quicksort([2, 1]) == [1, 2]
assert quicksort([7]) == [7]
assert quicksort([1, 2, 3, 4]) == [1, 2, 3, 4]
assert quicksort([4, 3, 2, 1]) == [1, 2, 3, 4]
assert quicksort([2, 3, 1, 3, 2, 1]) == [1, 1, 2, 2, 3, 3], "repeated values"
assert quicksort([-5, 0, 5, -10, 10**9, -10**9]) == [-10**9, -10, -5, 0, 5, 10**9]
assert quicksort([0, 0, 1, 0, 1, 1, 0]) == [0, 0, 0, 0, 1, 1, 1]

original = [5, 2, 8, 1, 9, 3, 7, 4]
before = list(original)
result = quicksort(original)
assert original == before, "nums must not be changed: sort a copy"
assert result is not original, "return a new list"

seed = 4
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    size = 1 + seed % 40
    values = []
    for _ in range(size):
        seed = (seed * 75 + 74) % 65537
        values.append(seed % 21 - 8)
    assert quicksort(values) == sorted(values), f"{values}"

n = 100000
assert quicksort(list(range(n))) == list(range(n)), "100,000 values already sorted: a first or last pivot does 5 billion comparisons"
assert quicksort(list(range(n, 0, -1))) == list(range(1, n + 1)), "reversed"
assert quicksort([7] * n) == [7] * n, "all equal: two parts only do 5 billion comparisons"
assert quicksort([k % 10 for k in range(n)]) == [v for v in range(10) for _ in range(n // 10)], "ten different values"
assert quicksort([(k * 31) % n for k in range(n)]) == list(range(n)), "a shuffle of 0 .. n - 1"''',
    solution=r'''def quicksort(nums):
    a = list(nums)
    seed = 12345
    ranges = [(0, len(a) - 1)]
    while ranges:
        lo, hi = ranges.pop()
        while lo < hi:
            seed = seed * 48271 % 2147483647
            pivot = a[lo + seed % (hi - lo + 1)]
            lt, i, gt = lo, lo, hi
            while i <= gt:
                if a[i] < pivot:
                    a[lt], a[i] = a[i], a[lt]
                    lt += 1
                    i += 1
                elif a[i] > pivot:
                    a[i], a[gt] = a[gt], a[i]
                    gt -= 1
                else:
                    i += 1
            if lt - lo < hi - gt:
                ranges.append((gt + 1, hi))
                hi = lt - 1
            else:
                ranges.append((lo, lt - 1))
                lo = gt + 1
    return a''',
    explanation=r'''**The idea.** **Partition** the list around a pivot: put every value smaller than the pivot before it, every value bigger after it, and the values equal to it in the middle, where they are already in their final places. Then sort the smaller part and the bigger part the same way. There is nothing to merge afterwards and no second list: the partition did the work in place.

**The partition.** Three pointers walk the range (the Dutch national flag of lecture 17, with the pivot in the place of 1): everything before `lt` is smaller than the pivot, from `lt` to `i - 1` is equal to it, from `gt + 1` on is bigger, and `i` is the value being looked at. A smaller value is swapped to `lt`, a bigger one to `gt`, and an equal one stays.

**What can go wrong.** A pivot that is always the first or the last value splits a **sorted** list into nothing and everything else, so the sort does `n * (n - 1) / 2` comparisons, 4,999,950,000 for 100,000 values, and goes `n` levels deep. A partition into only two parts does the same on a list of **equal** values. This solution picks the pivot **at random**, so no list is bad on purpose (about `1.39 * n * log2(n)` comparisons are expected for every list), and uses three parts, so equal values are never looked at again. It also keeps the larger side on a stack of ranges and loops on the smaller one, so the stack never holds more than about `log2(n)` ranges, and there is no recursion to overflow.

**Checking it.** The tests compare with `sorted` for 300 random lists with many repeated values and negative numbers, check that `nums` is unchanged and that a new list is returned, and use the five lists that break a careless quicksort at 100,000 values: sorted, reversed, all equal, ten different values, and a shuffle.

**Complexity.** About `n * log2(n)` comparisons expected, O(n) extra memory for the copy and O(log n) for the stack of ranges. Mistakes to avoid: a fixed first or last pivot, two parts when there are repeated values, recursing on the larger side first (a deep stack), and sorting `nums` in place when a new list is wanted.''',
    hints=[
        r'''Partition `[5, 2, 8, 1, 9, 3, 7, 4]` by hand around the pivot 4: which values go before it, and which after? What do you do next with each side?''',
        r'''Try your idea on a list that is already sorted, and on a list of equal values. How many values are on each side of the pivot, and how many comparisons would 100,000 values take?''',
        r'''Take the pivot at random, and split into three parts with the pointers `lt`, `i` and `gt`: smaller values go to `lt`, bigger ones to `gt`, equal ones stay. Then sort the smaller part and the bigger part the same way, the smaller one first.''',
    ],
),
P(
    slug='maximum-unsorted-subarray', title='Maximum Unsorted Subarray', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Find the shortest stretch of a list that, once sorted, makes the whole list sorted: one pass from the left finds its end, one pass from the right finds its start, without a sort.',
    related=[
        {'slug': 'array-with-consecutive-elements', 'why': 'Another question answered from running values along the list, with no sort.'},
        {'slug': 'wave-array', 'why': 'Another problem about how a list differs from its sorted order.'},
        {'slug': 'kth-smallest-element', 'why': 'Another problem that compares a list with its sorted copy.'},
    ],
    statement=r'''Write `maximum_unsorted_subarray(nums)`. Find the **shortest** stretch `nums[start .. end]` (both ends included, places counted from 0) such that sorting **only that stretch** puts the whole list in increasing order. Return `[start, end]`. If the list is already in order (each value at most the next), return `[-1]`.

- `1 <= len(nums) <= 10**5` and each value is between `-10**9` and `10**9`. Values can repeat, and **equal values are in order**.
- Do not change `nums`.
- Trying every stretch, shortest first, looks at up to 5 billion stretches and sorts each.

**Examples**

```python
maximum_unsorted_subarray([1, 3, 2, 4, 5])          # [1, 2]
maximum_unsorted_subarray([1, 2, 3])                # [-1]
maximum_unsorted_subarray([1, 5, 3, 4, 2, 6])       # [1, 4]
maximum_unsorted_subarray([1, 3, 3, 2, 2, 5])       # [1, 4]
```''',
    starter=r'''def maximum_unsorted_subarray(nums):
    """[start, end] of the shortest stretch whose sorting sorts the list, or [-1]."""
    ...''',
    tests=r'''assert maximum_unsorted_subarray([1, 3, 2, 4, 5]) == [1, 2]
assert maximum_unsorted_subarray([1, 2, 3]) == [-1]
assert maximum_unsorted_subarray([1, 5, 3, 4, 2, 6]) == [1, 4]
assert maximum_unsorted_subarray([1, 3, 3, 2, 2, 5]) == [1, 4]
assert maximum_unsorted_subarray([2, 1]) == [0, 1]
assert maximum_unsorted_subarray([4, 3, 2, 1]) == [0, 3]
assert maximum_unsorted_subarray([7]) == [-1]
assert maximum_unsorted_subarray([2, 2, 2]) == [-1], "equal values are in order"
assert maximum_unsorted_subarray([1, 2, 2, 3]) == [-1]
assert maximum_unsorted_subarray([3, 1, 2, 4]) == [0, 2]
assert maximum_unsorted_subarray([1, 2, 4, 3]) == [2, 3], "the stretch can end at the last place"
assert maximum_unsorted_subarray([2, 1, 3, 4]) == [0, 1], "and begin at the first"
assert maximum_unsorted_subarray([1, 4, 2, 3, 5]) == [1, 3]
assert maximum_unsorted_subarray([1, 2, 5, 3, 4, 6, 7]) == [2, 4]
assert maximum_unsorted_subarray([1, 3, 2, 2, 2]) == [1, 4], "the 3 has to pass every 2"
assert maximum_unsorted_subarray([5, 5, 1, 5, 5]) == [0, 2], "the 5s at the end are in place"
assert maximum_unsorted_subarray([-3, -1, -2, 0]) == [1, 2]

original = [1, 3, 2, 4, 5]
before = list(original)
maximum_unsorted_subarray(original)
assert original == before, "nums must not be changed"

def by_trying_every_stretch(values):
    n = len(values)
    if values == sorted(values):
        return [-1]
    for length in range(2, n + 1):
        for lo in range(n - length + 1):
            hi = lo + length - 1
            candidate = values[:lo] + sorted(values[lo:hi + 1]) + values[hi + 1:]
            if candidate == sorted(values):
                return [lo, hi]

seed = 5
for _ in range(400):
    seed = (seed * 75 + 74) % 65537
    size = 1 + seed % 10
    values = []
    for _ in range(size):
        seed = (seed * 75 + 74) % 65537
        values.append(seed % 8 - 3)
    assert maximum_unsorted_subarray(values) == by_trying_every_stretch(values), f"{values}"

n = 100000
assert maximum_unsorted_subarray(list(range(n))) == [-1]
assert maximum_unsorted_subarray([4] * n) == [-1]
assert maximum_unsorted_subarray(list(range(n, 0, -1))) == [0, n - 1]
swapped = list(range(n))
swapped[100], swapped[99900] = swapped[99900], swapped[100]
assert maximum_unsorted_subarray(swapped) == [100, 99900], "two values far apart swapped"
assert maximum_unsorted_subarray(list(range(1, n)) + [0]) == [0, n - 1], "the smallest value at the end"
huge = list(range(n))
huge[50000] = 10**9
assert maximum_unsorted_subarray(huge) == [50000, n - 1], "one huge value in the middle has to pass everything after it"
assert maximum_unsorted_subarray([1] * (n - 1) + [0]) == [0, n - 1]''',
    solution=r'''def maximum_unsorted_subarray(nums):
    n = len(nums)
    end = -1
    biggest = nums[0]
    for i in range(1, n):
        if nums[i] < biggest:
            end = i
        else:
            biggest = nums[i]
    if end == -1:
        return [-1]
    start = 0
    smallest = nums[n - 1]
    for i in range(n - 2, -1, -1):
        if nums[i] > smallest:
            start = i
        else:
            smallest = nums[i]
    return [start, end]''',
    explanation=r'''**The idea.** An item is out of place when a **bigger** item stands before it, or a **smaller** one after it. Walk from the left, keeping the **biggest value so far**: an item smaller than that has something bigger before it, so it must be inside the stretch, and the **last** such item is the end of the stretch. Walk from the right, keeping the **smallest value so far**: an item bigger than that has something smaller after it, and the last such item, counting from the right (the one with the smallest place), is the start. The items before the start and after the end are already where they belong in the sorted list. If the walk from the left finds no item smaller than the biggest so far, the list is in order and the answer is `[-1]`.

**The slow way.** Try every stretch, shortest first: sort a copy of it into the list and look at whether the whole list is in order. That is up to `n * (n - 1) / 2` stretches, each sorted, hopeless for 100,000 values. A cheaper way sorts a copy of the whole list and takes the first and the last place where the two differ, in `n * log2(n)`; the two passes do it in `2n`, with no sort.

**Checking it.** The tests compare with trying every stretch for 400 random lists with many repeated values (equal values are in order, so the comparisons are strict), and use big lists whose stretch is known without running anything: sorted and all equal (`[-1]`), reversed (the whole list), two far-apart values swapped (`[100, 99900]`), the smallest value at the end, and one huge value in the middle that has to pass everything after it.

**Complexity.** O(n) time and O(1) extra memory. Mistakes to avoid: `<=` instead of `<` (an equal value is not out of place), looking only at neighbours (`[1, 3, 2, 2, 2]` has only one descent, but the stretch ends at the last place), and returning the stretch between the first and last descent, which can be too short.''',
    hints=[
        r'''Find the stretch by hand for `[1, 5, 3, 4, 2, 6]`. Which items are in their final places already? What do the items just outside the stretch have in common with it?''',
        r'''An item is out of place when something bigger stands before it or something smaller after it. Walking from the left with the biggest value so far, which item is the end of the stretch?''',
        r'''Walk from the left with `biggest`: every `nums[i] < biggest` sets `end = i`, otherwise update `biggest`. No `end` means `[-1]`. Walk from the right with `smallest`: every `nums[i] > smallest` sets `start = i`, otherwise update `smallest`.''',
    ],
),
P(
    slug='maximum-minimum-magic', title='Maximum & Minimum Magic', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Pair up the items of an even list so that the total of the differences inside the pairs is as big, or as small, as possible: sort, pair the two ends for the biggest, and the neighbours for the smallest.',
    related=[
        {'slug': 'chocolate-distribution', 'why': 'Another answer that looks at neighbours of the sorted list.'},
        {'slug': 'minimum-absolute-difference', 'why': 'Another minimum that sits between neighbours of the sorted list.'},
        {'slug': 'sum-the-difference', 'why': 'Another total where each sorted item contributes by its place.'},
    ],
    statement=r'''Write `maximum_minimum_magic(nums)`. The list has an **even** number of items. Split it into pairs, every item in exactly one pair, and give each pair the value `|a - b|`, the difference between its two items. The **magic** of a splitting is the total of the values of its pairs. Return `[biggest, smallest]`: the biggest and the smallest magic over all the ways to split the list, **each modulo `10**9 + 7`**.

- `2 <= len(nums) <= 10**5`, the length is even, and each value is between `1` and `10**9`. Values can repeat.
- Do not change `nums`.
- The number of ways to split a list of `n` items into pairs is `1 * 3 * 5 * ... * (n - 1)`: 654,729,075 for 20 items.

**Examples**

```python
maximum_minimum_magic([3, 5, 1, 4])               # [5, 3]
maximum_minimum_magic([1, 2, 3, 4, 5, 6])         # [9, 3]
maximum_minimum_magic([5, 5])                     # [0, 0]
maximum_minimum_magic([10, 1, 7, 3, 8, 2])        # [19, 7]
```''',
    starter=r'''def maximum_minimum_magic(nums):
    """[biggest, smallest] total of |a - b| over the pairs, each modulo 10**9 + 7."""
    ...''',
    tests=r'''assert maximum_minimum_magic([3, 5, 1, 4]) == [5, 3]
assert maximum_minimum_magic([1, 2, 3, 4, 5, 6]) == [9, 3]
assert maximum_minimum_magic([5, 5]) == [0, 0]
assert maximum_minimum_magic([10, 1, 7, 3, 8, 2]) == [19, 7]
assert maximum_minimum_magic([1, 10]) == [9, 9], "one pair: the only splitting"
assert maximum_minimum_magic([4, 4, 4, 4]) == [0, 0]
assert maximum_minimum_magic([1, 1, 9, 9]) == [16, 0], "the biggest pairs a 1 with a 9, the smallest pairs equal values"
assert maximum_minimum_magic([9, 1, 9, 1]) == [16, 0], "the order does not matter"
assert maximum_minimum_magic([1, 2, 3, 100]) == [100, 98], "(1, 100) and (2, 3), or (1, 3) and (2, 100), for the biggest; (1, 2) and (3, 100) for the smallest"
assert maximum_minimum_magic([2, 3, 100, 1]) == [100, 98]

original = [3, 5, 1, 4]
before = list(original)
maximum_minimum_magic(original)
assert original == before, "nums must not be changed"

def by_trying_every_splitting(values):
    best = []
    def pair_up(left, total):
        if not left:
            best.append(total)
            return
        for k in range(1, len(left)):
            pair_up(left[1:k] + left[k + 1:], total + abs(left[0] - left[k]))
    pair_up(list(values), 0)
    return [max(best), min(best)]

seed = 3
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    values = []
    for _ in range(2 * (1 + seed % 4)):
        seed = (seed * 75 + 74) % 65537
        values.append(1 + seed % 20)
    assert maximum_minimum_magic(values) == by_trying_every_splitting(values), f"{values}"

n = 100000
M = 10**9 + 7
assert maximum_minimum_magic(list(range(1, n + 1))) == [(n // 2) ** 2 % M, n // 2], "1 .. n: the biggest is (n / 2) squared, the smallest is n / 2 pairs of neighbours"
assert maximum_minimum_magic([10**9] * (n // 2) + [1] * (n // 2)) == [(n // 2) * (10**9 - 1) % M, 0], "the biggest total is above the modulus"
assert maximum_minimum_magic([(k * 31) % n + 1 for k in range(n)]) == [(n // 2) ** 2 % M, n // 2], "a shuffle of 1 .. n"''',
    solution=r'''def maximum_minimum_magic(nums):
    ordered = sorted(nums)
    half = len(ordered) // 2
    biggest = sum(ordered[half:]) - sum(ordered[:half])
    smallest = sum(ordered[k + 1] - ordered[k] for k in range(0, len(ordered), 2))
    return [biggest % (10**9 + 7), smallest % (10**9 + 7)]''',
    explanation=r'''**The idea.** Write the total as the **sum of the bigger item of each pair minus the sum of the smaller item of each pair**. For the **biggest** total, the bigger items should be as big as possible and the smaller ones as small as possible: no splitting can have a bigger "bigger" sum than the top half of the sorted list, or a smaller "smaller" sum than the bottom half. Pairing the sorted list's place `i` with place `n - 1 - i` achieves both, so the biggest total is **the sum of the top half minus the sum of the bottom half**. For the **smallest** total, pair **neighbours** of the sorted list: places 0 and 1, 2 and 3, and so on. A pair with an item between its two can be regrouped to make the total smaller, so the best pairs have nothing between them.

**The slow way.** Try every splitting into pairs: `1 * 3 * 5 * ... * (n - 1)` of them, 105 for 8 items, 654,729,075 for 20, and hopeless for 100,000. One sort and one pass cost about `n * log2(n)`.

**Checking it.** The tests compare with trying every splitting for 300 random lists of up to 8 values, use lists with the answers known without running anything (`1 .. n` gives `(n / 2) ** 2` and `n / 2`; half `10**9` and half `1` gives a biggest total above the modulus and a smallest of 0), and check that `nums` is unchanged. The smallest total is a sum of gaps that do not overlap, so it never passes `10**9`; only the biggest one is reduced by the modulus in practice.

**Complexity.** O(n log n) time and O(n) memory. Mistakes to avoid: pairing neighbours for the biggest or the two ends for the smallest, pairing places `1 & 2, 3 & 4` instead of `0 & 1, 2 & 3`, a negative total when the halves are the wrong way round, and forgetting the modulus on a total of 5 × 10¹³.''',
    hints=[
        r'''Try all three ways to split `[3, 5, 1, 4]` into two pairs and write the total of each. Which pairs gave the biggest, and which the smallest?''',
        r'''Sort the list. The total is the sum of the bigger item of every pair minus the sum of the smaller one. Which items should be the "bigger" ones to make it as big as possible?''',
        r'''Biggest: the sum of the top half of the sorted list minus the sum of the bottom half. Smallest: the sum of `ordered[k + 1] - ordered[k]` for `k = 0, 2, 4, ...`. Take both modulo `10**9 + 7`.''',
    ],
),
]
