# SDE Program, track 03, lecture 18 (Problem Solving Session). The problem map sets no problem for this lecture's day (Day 19), so these are five online-assessment style
# problems, one for each move the lecture practises: the largest product of three (both ends of a sorted list), a wave array (sort, then swap pairs), equal heights
# (the median), pairs under a limit (two pointers on a sorted list) and the sum of (largest - smallest) over every subset (count each value's roles).
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-03-02-problem-solving-session.py
LECTURE = 'sde-program/03-problem-solving-foundations-2/02-problem-solving-session/README.md'

PROBLEMS = [
P(
    slug='maximum-product-of-three', title='Maximum Product of Three', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Find the largest product of any three values, with negatives and zeros: after a sort the answer is one of two candidates, the three largest, or the two smallest and the largest.',
    related=[
        {'slug': 'product-of-array-except-self', 'why': 'Another product question over a list, solved without dividing.'},
        {'slug': 'noble-integer', 'why': 'Another answer you read off the ends and the middle of a sorted list.'},
        {'slug': 'closest-minmax', 'why': 'Another question about the extremes of a list.'},
        {'slug': 'kth-largest-element', 'why': 'Sorting is one way to find the largest values; there are faster ones.'},
    ],
    statement=r'''Write `max_product_of_three(nums)`. Return the largest product of any three values of `nums`, taken at three **different positions**.

- `3 <= len(nums) <= 2 * 10**5` and `-10**9 <= nums[i] <= 10**9`.
- The numbers can be negative or zero. The product can reach 10²⁷, which Python holds exactly.
- Do not change `nums`.
- The large tests have 200,000 values: trying every triple is about 1.3 × 10¹⁶ steps.

**Examples**

```python
max_product_of_three([1, 2, 3, 4])        # 24
max_product_of_three([-10, -10, 1, 3, 2]) # 300
max_product_of_three([-5, -4, -3, -2])    # -24
```

In the second example the three largest values give only 6, but the two −10s multiply to 100 and the 3 makes 300.''',
    starter=r'''def max_product_of_three(nums):
    """The largest product of three values at different positions."""
    ...''',
    tests=r'''import random
from heapq import nlargest, nsmallest
from itertools import combinations
from math import prod
def by_trying_every_triple(values):
    return max(prod(t) for t in combinations(values, 3))
def by_five_values(values):
    """The same answer another way: only the three largest and the two smallest values can matter."""
    big, small = nlargest(3, values), nsmallest(2, values)
    return max(prod(big), small[0] * small[1] * big[0])
rng = random.Random(21)
small = [[rng.randint(-6, 6) for _ in range(rng.randint(3, 8))] for _ in range(500)]
many = [rng.randint(-10**9, 10**9) for _ in range(200_000)]
negative = [-rng.randint(1, 10**9) for _ in range(200_000)]
assert max_product_of_three([1, 2, 3, 4]) == 24
assert max_product_of_three([-10, -10, 1, 3, 2]) == 300, "two negatives and the largest"
assert max_product_of_three([-5, -4, -3, -2]) == -24, "all negative: the three closest to zero"
assert max_product_of_three([0, -1, -2, 5]) == 10, "a zero in the list"
assert max_product_of_three([1, 2, 3]) == 6, "exactly three values"
assert max_product_of_three([-1, -2, -3]) == -6
assert max_product_of_three([-3, 1, 2]) == -6, "three values: no choice"
assert max_product_of_three([0, 0, 0]) == 0
assert max_product_of_three([5, 5, 5, 5]) == 125, "equal values at different positions"
assert max_product_of_three([4, 3, 2, 1, -5, -6]) == 120, "unsorted: -6 * -5 * 4"
assert max_product_of_three([1, 2, 3, -4, -5]) == 60, "the two smallest and the largest"
assert max_product_of_three([10**9, 10**9, 10**9]) == 10**27, "a product that overflows 64 bits"
assert max_product_of_three([-10**9, -10**9, 10**9, 0]) == 10**27
kept = [3, -1, 2, -4]
max_product_of_three(kept)
assert kept == [3, -1, 2, -4], "the list you were given is left alone"
wrong = [v for v in small if max_product_of_three(v) != by_trying_every_triple(v)]
assert not wrong, f"{len(wrong)} small lists went wrong, for example {wrong[0]}"
assert max_product_of_three(many) == by_five_values(many), "200,000 values"
assert max_product_of_three(negative) == by_five_values(negative), "200,000 negative values"''',
    hints=[
        r'''Which three values would you pick if every number were positive? Now what changes when two of the numbers are very negative?''',
        r'''Two negative numbers multiply to a positive one. So the best triple is either the **three largest** values, or the **two smallest** values (the most negative) together with the **largest**. No other shape of triple can win.''',
        r'''Sort a copy of the list and compute both candidates from the ends: `b[-1] * b[-2] * b[-3]` and `b[0] * b[1] * b[-1]`. Return the larger. Check a list that is all negative: the three largest (closest to zero) are the best there.''',
    ],
    solution=r'''def max_product_of_three(nums):
    b = sorted(nums)
    # the three largest, or two big negatives and the largest
    return max(b[-1] * b[-2] * b[-3], b[0] * b[1] * b[-1])''',
    explanation=r'''**The idea.** The slow way tries every triple, n³ of them. Most cannot win: a large product uses values of large size, with an even number of negatives. That leaves two shapes. Either the three largest values (all positive, or all negative and closest to zero), or two negatives of the largest size, which multiply to a large positive, times the largest value. Sorting puts all four of those values at the two ends of the list.

**Why only two candidates.** Suppose the best triple has two negatives. Swapping them for the two smallest values (the most negative) cannot lower the product, and its third member should be the largest value. Suppose it has no negatives, or the product is negative anyway: then the three largest give the best result. One negative or three negatives gives a negative product, which can only be best when every triple is negative, which happens when every value is negative (or the list has exactly three values), and then the three largest, closest to zero, are the best.

**Complexity.** O(n log n) for the sort. One pass that keeps the three largest and the two smallest values is O(n) with no sort; the sorted version is shorter and easier to get right, and for a limit of 2 × 10⁵ it is fast.

**Overflow.** Three values of 10⁹ multiply to 10²⁷, far beyond a 64-bit integer. Python's integers are exact; in Java or C++ the statement would ask for the result modulo something, or limit the values to about 2 × 10⁶.

**Where it is used.** Choosing the extremes of a list is the basis of many "best of a few" questions, and the idea that negatives flip the order of size appears whenever products of signed numbers are maximised.

**Mistakes to avoid.** Taking only the three largest. Taking only the two smallest and the largest (wrong for `[1, 2, 3, 4]`). Forgetting that all-negative lists want the three largest. Sorting the list the caller gave you in place.'''
),
P(
    slug='wave-array', title='Wave Array', topic='binary-search-and-sorting', difficulty='beginner', module=LECTURE,
    description='Rearrange a list into a wave, a0 >= a1 <= a2 >= a3 <= ..., and return the smallest wave in dictionary order: sort, then swap each pair of neighbours.',
    related=[
        {'slug': 'sort-colors', 'why': 'Another rearrangement you get from sorted order, here with only three values.'},
        {'slug': 'largest-number', 'why': 'Also asks for the best arrangement, found by sorting with the right rule.'},
        {'slug': 'minimum-absolute-difference', 'why': 'Another answer read off a sorted list.'},
        {'slug': 'merge-sorted-array', 'why': 'Another problem about the order of values in a list.'},
    ],
    statement=r'''Write `wave_array(nums)`. Rearrange the values of `nums` into a **wave**: `a0 >= a1 <= a2 >= a3 <= a4 ...`, each value at a lower index being at least (even index) or at most (odd index) the one after it. Return the **smallest** such list in dictionary order (compare two lists at the first place they differ).

- `1 <= len(nums) <= 10**5` and `-10**9 <= nums[i] <= 10**9`. Values can repeat.
- A wave always exists. Do not change `nums`.
- The large test has 100,000 values: trying every order is hopeless (n! of them).

**Examples**

```python
wave_array([1, 2, 3, 4])     # [2, 1, 4, 3]
wave_array([5, 1, 3, 2, 2])  # [2, 1, 3, 2, 5]
wave_array([7])              # [7]
```

In the first example `[1, 2, 3, 4]` is not a wave (1 >= 2 is false). `[3, 1, 4, 2]` is one, but `[2, 1, 4, 3]` is smaller.''',
    starter=r'''def wave_array(nums):
    """The smallest list, in dictionary order, with a0 >= a1 <= a2 >= ..."""
    ...''',
    tests=r'''import random
from itertools import permutations
def is_wave(b):
    return all((b[i] >= b[i + 1]) if i % 2 == 0 else (b[i] <= b[i + 1]) for i in range(len(b) - 1))
def by_trying_every_order(values):
    return list(min(p for p in permutations(values) if is_wave(p)))
def by_interleaving(values):
    """The same answer another way: the larger of each sorted pair goes to the even places, the smaller to the odd ones."""
    b = sorted(values)
    out = [None] * len(b)
    out[0::2] = b[1::2] + ([b[-1]] if len(b) % 2 else [])
    out[1::2] = b[0:len(b) - len(b) % 2:2]
    return out
rng = random.Random(33)
small = [[rng.randint(0, 6) for _ in range(rng.randint(1, 7))] for _ in range(200)]
many = [rng.randint(-10**9, 10**9) for _ in range(100_000)]
dupes = [rng.randint(0, 3) for _ in range(100_001)]
assert wave_array([1, 2, 3, 4]) == [2, 1, 4, 3]
assert wave_array([5, 1, 3, 2, 2]) == [2, 1, 3, 2, 5]
assert wave_array([7]) == [7], "one value"
assert wave_array([2, 1]) == [2, 1], "two values: the larger first"
assert wave_array([1, 2]) == [2, 1], "two values, in the other order"
assert wave_array([4, 3, 2, 1]) == [2, 1, 4, 3], "the input is not sorted"
assert wave_array([3, 1, 4, 1, 5, 9]) == [1, 1, 4, 3, 9, 5]
assert wave_array([4, 4, 4]) == [4, 4, 4], "equal values"
assert wave_array([9, 8, 7, 1, 2, 3]) == [2, 1, 7, 3, 9, 8]
assert wave_array([-1, -5, 0]) == [-1, -5, 0], "negative values"
assert wave_array([0, 0, 1]) == [0, 0, 1], "a wave that is already sorted"
kept = [4, 3, 2, 1]
wave_array(kept)
assert kept == [4, 3, 2, 1], "the list you were given is left alone"
wrong = [v for v in small if wave_array(v) != by_trying_every_order(v)]
assert not wrong, f"{len(wrong)} small lists went wrong, for example {wrong[0]}"
for big in (many, dupes):
    result = wave_array(big)
    assert is_wave(result) and sorted(result) == sorted(big), "a wave made of the same values"
    assert result == by_interleaving(big), f"{len(big):,} values"''',
    hints=[
        r'''Which arrangement of all the values is the smallest in dictionary order, wave or not? Now ask what the wave rule forces you to change about it.''',
        r'''The sorted list is the smallest arrangement. The wave rule wants a larger value first in every pair of places (0, 1), (2, 3), (4, 5) and so on, so the smallest change is to swap the two values of each pair.''',
        r'''Sort a copy, then swap `b[0]` with `b[1]`, `b[2]` with `b[3]`, and so on. If the length is odd the last value has no partner and stays. Do not change the list you were given.''',
    ],
    solution=r'''def wave_array(nums):
    b = sorted(nums)
    for i in range(0, len(b) - 1, 2):
        b[i], b[i + 1] = b[i + 1], b[i]
    return b''',
    explanation=r'''**The idea.** A single pass that swaps any two neighbours that are in the wrong order makes *a* wave in O(n), but the statement asks for the smallest one in dictionary order, and that phrase is the signal to sort. Sorted, the list is the smallest arrangement there is. The wave rule requires the first value to be at least the second, so the first two places cannot stay in sorted order unless the values are equal; the least you can change is to swap them. The same holds for each next pair of places.

**Why the smallest.** With different values, the first place cannot hold the smallest value: the second place would have to be even smaller. So the smallest it can hold is the second smallest, and then the smallest goes second. The same argument applies to places 2 and 3 with the next two values, and so on. When values are equal a swap changes nothing, and the same rule gives the right list. If the length is odd the last value stays: it only has to be at least as large as the value before it, which holds because it is the largest.

**Complexity.** O(n log n) for the sort, then one pass of swaps: O(n log n) time and O(n) extra memory for the sorted copy.

**Where it is used.** Rearranging data to alternate high and low values appears in test data for sorting-sensitive code, in alternating layouts, and as the standard small example of how the words "smallest in dictionary order" point at sorting.

**Mistakes to avoid.** Returning the sorted list (it is not a wave). Swapping starting at place 1 instead of 0, or swapping overlapping pairs so that values rotate. Making the largest wave by sorting in descending order. Missing the last value when the length is odd. Sorting `nums` in place when the statement says not to.'''
),
P(
    slug='equal-heights', title='Equal Heights', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Make every height equal with the fewest +1 or -1 moves: the best target is the median, which pairing the smallest with the largest proves; the average is the wrong target.',
    related=[
        {'slug': 'time-to-equality', 'why': 'The easier version of making values equal, with one kind of move.'},
        {'slug': 'minimum-absolute-difference', 'why': 'Another answer you read off a sorted list.'},
        {'slug': 'kth-largest-element', 'why': 'The median is a k-th value; sorting is one way to find it.'},
        {'slug': 'elements-removal', 'why': 'Another cost minimised by sorting and an exchange argument.'},
    ],
    statement=r'''Write `fewest_moves(heights)`. One move changes the height of one item by exactly 1, up or down. Return the fewest moves that make all the heights equal, to any height you like.

- `1 <= len(heights) <= 10**5` and `0 <= heights[i] <= 10**9`.
- The answer can reach about 5 × 10¹³. Do not change `heights`.
- The large tests have 100,000 heights: trying every target height up to 10⁹ is hopeless.

**Examples**

```python
fewest_moves([7, 1, 9, 4, 4])   # 11
fewest_moves([2, 10, 4, 8])     # 12
fewest_moves([1, 1, 1, 1000])   # 999
```

In the first example the target 4 costs 3 + 3 + 5 + 0 + 0 = 11. In the third, the average, 251, costs 1,499, much more than the target 1.''',
    starter=r'''def fewest_moves(heights):
    """The fewest +1/-1 moves that make every height equal."""
    ...''',
    tests=r'''import random
def by_trying_every_target(values):
    return min(sum(abs(v - t) for v in values) for t in range(min(values), max(values) + 1))
def by_pair_gaps(values):
    """The same answer another way: pair the smallest with the largest, and so on; each pair needs its gap."""
    b = sorted(values)
    return sum(b[len(b) - 1 - i] - b[i] for i in range(len(b) // 2))
rng = random.Random(44)
small = [[rng.randint(0, 25) for _ in range(rng.randint(1, 9))] for _ in range(400)]
many = [rng.randint(0, 10**9) for _ in range(100_000)]
outlier = [1] * 99_999 + [10**9]
assert fewest_moves([7, 1, 9, 4, 4]) == 11
assert fewest_moves([2, 10, 4, 8]) == 12, "an even count: any target between the middle two"
assert fewest_moves([1, 1, 1, 1000]) == 999, "the average would be far worse"
assert fewest_moves([5]) == 0, "one height"
assert fewest_moves([1, 2]) == 1
assert fewest_moves([3, 3, 3]) == 0, "already equal"
assert fewest_moves([4, 12, 7, 5, 9]) == 12
assert fewest_moves([6, 2, 9, 4, 14, 3]) == 20
assert fewest_moves([1, 1, 1, 9]) == 8
assert fewest_moves([0, 10**9]) == 10**9, "the largest values"
assert fewest_moves([9, 7, 5, 3, 1]) == 12, "unsorted, descending"
assert fewest_moves([100, 1, 1, 1, 1]) == 99
kept = [7, 1, 9, 4, 4]
fewest_moves(kept)
assert kept == [7, 1, 9, 4, 4], "the list you were given is left alone"
wrong = [v for v in small if fewest_moves(v) != by_trying_every_target(v)]
assert not wrong, f"{len(wrong)} small lists went wrong, for example {wrong[0]}"
assert fewest_moves(many) == by_pair_gaps(many), "100,000 random heights"
assert fewest_moves(outlier) == 10**9 - 1, "100,000 heights, one of them huge"''',
    hints=[
        r'''Try the target heights on a small list by hand and look at how the total moves as the target moves. Where is it lowest? What happens to the total when you move the target one step toward the middle of the list?''',
        r'''Pair the smallest height with the largest, the second smallest with the second largest, and so on. For any target, each pair costs at least the gap between its two heights, and exactly that when the target lies between them. A target in the middle lies between every pair.''',
        r'''So the best target is the **median**: sort a copy and take the value at index `len // 2`. The answer is the sum of the distances from every height to it. (The average is not the right target: a very large height drags it.)''',
    ],
    solution=r'''def fewest_moves(heights):
    b = sorted(heights)
    target = b[len(b) // 2]          # the median
    return sum(abs(x - target) for x in b)''',
    explanation=r'''**The idea.** The slow way tries every target from the smallest height to the largest and adds up the distances: O(n × range), hopeless for heights up to 10⁹. But the total has a simple shape, and its lowest point is the **median**.

**Why the median.** Sort the heights and pair the smallest with the largest, the second smallest with the second largest, and so on (with an odd count the middle one is left alone). For any target `t` and any pair `a <= b`, the two heights together cost `|a - t| + |b - t|`, which is at least `b - a`, with equality exactly when `t` is between `a` and `b`. So every target costs at least the sum of the pair gaps. The median lies between the heights of every pair, so it costs exactly that sum. That is the minimum. With an even count, every target from the lower middle value to the upper one costs the same, so either middle value is fine.

**Why not the average.** The average minimises the sum of the *squares* of the distances, not the sum of the distances, and one very large height drags it away from the rest. For `[1, 1, 1, 1000]` the average, rounded, is 251 and costs 1,499 moves; the median, 1, costs 999.

**Complexity.** O(n log n) for the sort, then one pass: O(n log n) time and O(n) extra memory for the sorted copy. (The middle value can also be found without a full sort, as you will see with quick select.) The answer can reach about 5 × 10¹³, which needs more than 32 bits.

**Where it is used.** The median is the best single value to represent a set when the cost is the distance: the best place for one warehouse on a straight road is the median of the customers. Reporting the median instead of the average for response times is the same idea.

**Mistakes to avoid.** Aiming at the average. Taking the middle of the unsorted list. Forgetting the absolute value. Sorting `heights` in place when the statement says not to. Using a 32-bit integer for the total.'''
),
P(
    slug='pairs-under-a-limit', title='Pairs Under a Limit', topic='two-pointers-and-sliding-window', difficulty='intermediate', module=LECTURE,
    description='An online-assessment problem: count the pairs of up to 100,000 values whose sum is at most a limit. Every pair is 5 billion steps; sort and scan from both ends.',
    related=[
        {'slug': 'count-close-pairs', 'why': 'Another pair-counting question on a sorted list, with two pointers.'},
        {'slug': 'pairs-within-budget', 'why': 'The same idea with two sorted lists and a table of 4 x 10^10 sums.'},
        {'slug': 'good-pair', 'why': 'Whether any pair has a given sum, answered in one pass with a set.'},
        {'slug': 'smallest-gap-pairs', 'why': 'Another pair question that gets easy after a sort.'},
    ],
    statement=r'''Write `count_pairs_under(nums, limit)`. Count the pairs of positions `i < j` with `nums[i] + nums[j] <= limit`.

- `1 <= len(nums) <= 10**5`, `-10**9 <= nums[i] <= 10**9` and `-2 * 10**9 <= limit <= 2 * 10**9`. Values can repeat.
- The answer can reach 4,999,950,000, more than a 32-bit integer holds.
- Do not change `nums`.
- The large tests have 100,000 values: comparing every pair is about 5 × 10⁹ steps.

**Examples**

```python
count_pairs_under([4, 9, 1, 7, 3, 6], 10)   # 9
count_pairs_under([5, 5, 5, 5], 10)         # 6
count_pairs_under([8, 9, 7, 6, 9], 10)      # 0
```

In the first example the nine pairs are 1+3, 1+4, 1+6, 1+7, 1+9, 3+4, 3+6, 3+7 and 4+6, all with a sum of at most 10. A pair is two **positions**, so equal values count: four 5s make 6 pairs.''',
    starter=r'''def count_pairs_under(nums, limit):
    """The number of pairs i < j with nums[i] + nums[j] <= limit."""
    ...''',
    tests=r'''import random
from bisect import bisect_right
def by_trying_every_pair(values, limit):
    return sum(1 for i in range(len(values)) for j in range(i + 1, len(values)) if values[i] + values[j] <= limit)
def by_binary_search(values, limit):
    """The same answer another way: for each value, binary-search how many later sorted values still fit."""
    b = sorted(values)
    return sum(max(0, bisect_right(b, limit - b[i], i + 1) - (i + 1)) for i in range(len(b)))
rng = random.Random(55)
small = [([rng.randint(0, 9) for _ in range(rng.randint(1, 8))], rng.randint(0, 18)) for _ in range(500)]
signed = [([rng.randint(-10, 10) for _ in range(rng.randint(1, 8))], rng.randint(-20, 20)) for _ in range(300)]
many = [rng.randint(-10**9, 10**9) for _ in range(100_000)]
assert count_pairs_under([4, 9, 1, 7, 3, 6], 10) == 9
assert count_pairs_under([5, 5, 5, 5], 10) == 6, "equal values: pairs of positions"
assert count_pairs_under([8, 9, 7, 6, 9], 10) == 0, "nothing fits"
assert count_pairs_under([3, 1, 2, 2, 1], 10) == 10, "everything fits: 5 * 4 / 2"
assert count_pairs_under([2, 8, 5, 3, 7], 9) == 4
assert count_pairs_under([1], 5) == 0, "one value: no pair"
assert count_pairs_under([2, 7], 9) == 1, "a sum equal to the limit counts"
assert count_pairs_under([2, 7], 8) == 0, "one more than the limit does not"
assert count_pairs_under([-5, -3, 0, 4, 7], 2) == 6, "negative values"
assert count_pairs_under([9, 1, 6, 4, 8, 3, 5], 11) == 13, "unsorted input"
assert count_pairs_under([10**9] * 4, 2 * 10**9) == 6, "the largest values"
assert count_pairs_under([10**9] * 4, 2 * 10**9 - 1) == 0
kept = [4, 9, 1, 7, 3, 6]
count_pairs_under(kept, 10)
assert kept == [4, 9, 1, 7, 3, 6], "the list you were given is left alone"
wrong = [(v, t) for v, t in small + signed if count_pairs_under(v, t) != by_trying_every_pair(v, t)]
assert not wrong, f"{len(wrong)} small cases went wrong, for example {wrong[0]}"
assert count_pairs_under(many, 0) == by_binary_search(many, 0), "100,000 values, about half the pairs fit"
assert count_pairs_under(many, 2 * 10**9) == 4_999_950_000, "100,000 values, every pair fits"
assert count_pairs_under(many, -2 * 10**9) == by_binary_search(many, -2 * 10**9), "100,000 values, almost no pair fits"
assert count_pairs_under(many, 10**8) == by_binary_search(many, 10**8)''',
    hints=[
        r'''Trying every pair is n(n - 1) / 2 sums. What does it repeat? If a[i] plus some value is already within the limit, what do you know about a[i] plus every smaller value?''',
        r'''Sort a copy and put one pointer at each end, `lo` and `hi`. If `b[lo] + b[hi]` is within the limit, then `b[lo]` fits with every value from `lo + 1` to `hi`: add `hi - lo` pairs at once and move `lo` right. Otherwise `b[hi]` is too big for the smallest value in play: move `hi` left.''',
        r'''Every step moves a pointer, so the scan makes at most `n - 1` steps. Count the answer in a 64-bit-safe way (Python needs nothing special) and do not change the list you were given.''',
    ],
    solution=r'''def count_pairs_under(nums, limit):
    b = sorted(nums)
    lo, hi, count = 0, len(b) - 1, 0
    while lo < hi:
        if b[lo] + b[hi] <= limit:
            count += hi - lo        # b[lo] fits with b[lo + 1 .. hi]
            lo += 1
        else:
            hi -= 1                 # b[hi] is too big for everyone left
    return count''',
    explanation=r'''**The idea.** Comparing every pair is about n² / 2 sums, 5 × 10⁹ for 100,000 values. The repeated work is that for each value it adds the same value again and again, when in sorted order the partners that fit are a block. Sort a copy and put a pointer at each end.

**The scan.** Look at `b[lo] + b[hi]`. If it is within the limit, every value from `lo + 1` up to `hi` is at most `b[hi]`, so each of them also fits with `b[lo]`: that is `hi - lo` pairs, counted at once. `b[lo]` is finished (values to the right of `hi` were thrown out earlier, and were too big for a value no larger than `b[lo]`), so `lo` moves right. If the sum is over the limit, `b[hi]` is too big even for the smallest value in play, so it fits with nobody left, and `hi` moves left. Each step finishes one value, so the scan makes at most `n - 1` steps.

**Positions, not values.** The answer counts pairs of positions, so equal values are fine: four 5s with limit 10 make 3 + 2 + 1 = 6 pairs. And the count itself can reach n(n - 1) / 2, about 5 × 10⁹, which is more than 32 bits.

**Complexity.** O(n log n) for the sort, then an O(n) scan: O(n log n) time, O(n) extra memory for the sorted copy. If the values were small (say at most 100) a counting array with running totals would do it in O(n + V).

**Where it is used.** Counting the pairs within a budget, a time window or a tolerance is the standard use of two pointers on a sorted list: the pairs of prices under a budget, the pairs of readings close enough to merge.

**Mistakes to avoid.** Comparing every pair. Using `<` where `<=` belongs, which loses every pair whose sum equals the limit. Adding 1 for each fitting pair instead of `hi - lo`. Moving the wrong pointer. A 32-bit counter. Sorting `nums` in place when the statement says not to.'''
),
P(
    slug='sum-the-difference', title='Sum the Difference', topic='arrays-and-hashing', difficulty='advanced', module=LECTURE,
    description='Sum (largest - smallest) over every non-empty subset of up to 100,000 values, modulo 10^9 + 7: sort, then count the subsets where each value is the largest (2^i) and the smallest (2^(n-1-i)).',
    related=[
        {'slug': 'maximum-product-of-three', 'why': 'Another answer built from the ends of a sorted list.'},
        {'slug': 'equal-heights', 'why': 'Another cost computed from the sorted values, without trying every choice.'},
        {'slug': 'elements-removal', 'why': 'Another total in which each sorted value is counted a number of times.'},
        {'slug': 'subarray-sum-equals-k', 'why': 'Another counting problem that does not list every subarray.'},
    ],
    statement=r'''Write `sum_of_differences(nums)`. For every **non-empty subset** of the values of `nums` (chosen by position, so equal values at different positions are different choices), take `largest - smallest` of that subset, and add up all those numbers. Return the sum modulo `10**9 + 7`.

- `1 <= len(nums) <= 10**5` and `0 <= nums[i] <= 10**9`.
- A subset of one value has a difference of 0.
- Do not change `nums`.
- The large tests have 100,000 values: there are 2¹⁰⁰⁰⁰⁰ subsets, so none can be listed.

**Examples**

```python
sum_of_differences([1, 2, 3])        # 6
sum_of_differences([4, 4, 4])        # 0
sum_of_differences([5, 1, 9, 2, 2, 7])  # 330
```

In the first example the subsets {1, 2}, {1, 3}, {2, 3} and {1, 2, 3} give 1, 2, 1 and 2, and the three single values give 0: in all 6.''',
    starter=r'''def sum_of_differences(nums):
    """The sum of (largest - smallest) over all non-empty subsets, mod 10**9 + 7."""
    ...''',
    tests=r'''import random
MOD = 10**9 + 7
def by_listing_every_subset(values):
    n, total = len(values), 0
    for mask in range(1, 1 << n):
        chosen = [values[i] for i in range(n) if mask >> i & 1]
        total += max(chosen) - min(chosen)
    return total % MOD
def by_separate_sums(values):
    """The same answer another way: the sum of the largest values minus the sum of the smallest, with a power of two for each."""
    b = sorted(values)
    n = len(b)
    largest = sum(v * pow(2, i, MOD) for i, v in enumerate(b))
    smallest = sum(v * pow(2, n - 1 - i, MOD) for i, v in enumerate(b))
    return (largest - smallest) % MOD
rng = random.Random(66)
small = [[rng.randint(0, 20) for _ in range(rng.randint(1, 10))] for _ in range(150)]
many = [rng.randint(0, 10**9) for _ in range(100_000)]
assert sum_of_differences([1, 2, 3]) == 6
assert sum_of_differences([4, 4, 4]) == 0, "equal values"
assert sum_of_differences([5, 1, 9, 2, 2, 7]) == 330
assert sum_of_differences([7]) == 0, "one value"
assert sum_of_differences([1, 10**9]) == 10**9 - 1, "two values: one pair"
assert sum_of_differences([2, 3, 5, 8]) == 46
assert sum_of_differences([8, 5, 3, 2]) == 46, "unsorted input"
assert sum_of_differences([1, 3, 4]) == 9
assert sum_of_differences([0, 0]) == 0
assert sum_of_differences([10**9] * 30) == 0, "equal large values"
kept = [5, 1, 9, 2, 2, 7]
sum_of_differences(kept)
assert kept == [5, 1, 9, 2, 2, 7], "the list you were given is left alone"
wrong = [v for v in small if sum_of_differences(v) != by_listing_every_subset(v)]
assert not wrong, f"{len(wrong)} small lists went wrong, for example {wrong[0]}"
assert sum_of_differences(many) == by_separate_sums(many), "100,000 values"
assert sum_of_differences([0, 10**9] * 50_000) == by_separate_sums([0, 10**9] * 50_000), "100,000 values, two different"
assert sum_of_differences([10**9] * 100_000) == 0, "100,000 equal values"''',
    hints=[
        r'''Listing the subsets only to keep the largest and the smallest of each is wasteful. Turn the question round: for one value, in how many subsets is it the largest, and in how many the smallest?''',
        r'''Sort the list and treat equal values as different by position. The value at position `i` is the largest of a subset when `i` is its highest position, and the rest is any choice from the `i` positions before it: `2^i` subsets. It is the smallest when `i` is its lowest position, and the rest is any choice from the `n - 1 - i` positions after it: `2^(n-1-i)` subsets.''',
        r'''So the answer is the sum of `b[i] * (2^i - 2^(n-1-i))` over the sorted list. Build the powers of two in one loop, modulo 10⁹ + 7, and take the final remainder so that the result is not negative.''',
    ],
    solution=r'''MOD = 10**9 + 7


def sum_of_differences(nums):
    b = sorted(nums)
    n = len(b)
    power = [1] * n                     # power[i] = 2**i mod MOD
    for i in range(1, n):
        power[i] = power[i - 1] * 2 % MOD
    total = 0
    for i, v in enumerate(b):
        # largest in 2**i subsets, smallest in 2**(n - 1 - i) subsets
        total += v * (power[i] - power[n - 1 - i])
    return total % MOD''',
    explanation=r'''**The idea.** The slow way lists the 2ⁿ - 1 subsets and, for each, takes the largest minus the smallest: fine for 12 values (4,095 subsets), impossible for 100,000. But it builds each subset only to keep two of its values. So ask directly how many subsets each value is the largest of, and how many it is the smallest of.

**The count.** Sort the list, and tell equal values apart by position. The value at position `i` is the largest of a subset exactly when `i` is the highest position in it, and the other members are any choice from the `i` positions before it: **2ⁱ** subsets (including the subset of that value alone). It is the smallest exactly when `i` is the lowest position, and the rest is any choice from the `n - 1 - i` positions after it: **2ⁿ⁻¹⁻ⁱ** subsets. Every subset has exactly one highest and one lowest position, so each is counted once on each side, and the total is the sum of `b[i] * (2^i - 2^(n-1-i))`.

**Check on [1, 2, 3].** The terms are `1 * (1 - 4) = -3`, `2 * (2 - 2) = 0` and `3 * (4 - 1) = 9`: 6, the same as listing the seven subsets.

**The modulus.** The powers of two are built in a loop, `power[i] = power[i - 1] * 2 % MOD`, so each is below 10⁹ + 7. A term is a value up to 10⁹ times a number below 10⁹ + 7, about 10¹⁸: that fits a signed 64-bit integer. The terms for small `i` are negative, so take the remainder at the end in a way that is never negative (Python's `%` already is; in C++, Java or JavaScript add the modulus back).

**Complexity.** O(n log n) for the sort, O(n) for the powers and the sum: O(n log n) time, O(n) extra memory.

**Where it is used.** Counting each element's contribution to a total over all subsets, instead of listing the subsets, is the standard way to handle "sum over all subsets or subarrays" questions: the same idea gives the sum of the minimums of all subarrays and the total number of times each item is used.

**Mistakes to avoid.** Listing the subsets. Forgetting to sort. Using `2^i` for both sides. Printing a negative remainder. A running power without a modulus, which grows to about 30,000 digits.'''
),
]
