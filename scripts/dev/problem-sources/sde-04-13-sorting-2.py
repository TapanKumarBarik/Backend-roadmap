# SDE Program, track 04, lecture 43 (Sorting 2). The problem map sets five coding problems for this lecture's day (Day 44): Largest Number is on the site already (it was taught in lecture 17).
# Four are built here from the map's one-line descriptions: Inversion count in an array (the pairs i < j with a[i] > a[j], by a merge sort that counts), Unique Elements (the fewest +1 moves
# that make the values all different, by sorting and pushing each value above the one before it), Reverse pairs (the pairs with a[i] > 2 * a[j], by a counting pass before each merge) and
# B Closest Points to Origin (the B nearest points, by sorting on the key (squared distance, x, y)). Every answer is checked against a slow version that tries everything on small inputs;
# the big inputs have answers that are worked out another way.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-04-13-sorting-2.py
LECTURE = 'sde-program/04-advanced-dsa-1/13-sorting-2/README.md'

PROBLEMS = [
P(
    slug='inversion-count-in-an-array', title='Inversion count in an array', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Count the pairs of places i < j with a[i] > a[j]: a merge sort that counts, when the item of the right half goes first, how many items of the left half are still to come.',
    related=[
        {'slug': 'merge-sorted-array', 'why': 'The merge of two sorted lists, which the count is built into.'},
        {'slug': 'reverse-pairs', 'why': 'The same counting merge sort with a different test on the pair.'},
        {'slug': 'sorted-permutation-rank', 'why': 'Another answer that counts the smaller items to one side of each item.'},
    ],
    statement=r'''Write `inversion_count(nums)`. An **inversion** is a pair of places `i < j` with `nums[i] > nums[j]`: two values that are in the wrong order. Return the number of inversions of `nums`.

- `1 <= len(nums) <= 10**5` and each value is between `-10**9` and `10**9`. Values can repeat, and **equal values are not an inversion**.
- Do not change `nums`.
- Looking at every pair takes `n * (n - 1) / 2` steps, about 5 billion for 100,000 values, and the count itself can be that big: use a whole number that does not overflow.

**Examples**

```python
inversion_count([3, 1, 2])         # 2    (3 before 1, and 3 before 2)
inversion_count([1, 2, 3, 4])      # 0
inversion_count([4, 3, 2, 1])      # 6
inversion_count([2, 2, 1])         # 2    (the 2s are equal: no inversion between them)
```''',
    starter=r'''def inversion_count(nums):
    """The number of pairs i < j with nums[i] > nums[j]."""
    ...''',
    tests=r'''assert inversion_count([3, 1, 2]) == 2
assert inversion_count([1, 2, 3, 4]) == 0
assert inversion_count([4, 3, 2, 1]) == 6
assert inversion_count([2, 2, 1]) == 2, "the equal 2s are no inversion"
assert inversion_count([2, 4, 1, 3, 5]) == 3
assert inversion_count([7]) == 0
assert inversion_count([5, 5, 5, 5]) == 0, "equal values are not in the wrong order"
assert inversion_count([-1, -2]) == 1
assert inversion_count([10**9, -10**9]) == 1
assert inversion_count([1, 3, 2, 3, 1]) == 4

original = [4, 3, 2, 1]
before = list(original)
inversion_count(original)
assert original == before, "nums must not be changed"

def by_looking_at_every_pair(values):
    return sum(1 for i in range(len(values)) for j in range(i + 1, len(values)) if values[i] > values[j])

seed = 4
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    size = seed % 25
    values = []
    for _ in range(size):
        seed = (seed * 75 + 74) % 65537
        values.append(seed % 16 - 5)
    assert inversion_count(values) == by_looking_at_every_pair(values), f"{values}"

n = 100000
assert inversion_count(list(range(n, 0, -1))) == n * (n - 1) // 2, "a reversed list: every pair is an inversion"
assert inversion_count(list(range(n // 2, n)) + list(range(n // 2))) == (n // 2) ** 2, "two sorted blocks, the big one first"
assert inversion_count([x for k in range(n // 2) for x in (2 * k + 1, 2 * k)]) == n // 2, "each neighbouring pair swapped"''',
    solution=r'''def inversion_count(nums):
    return sort_and_count(list(nums))[1]


def sort_and_count(a):
    if len(a) <= 1:
        return a, 0
    middle = len(a) // 2
    left, inside_left = sort_and_count(a[:middle])
    right, inside_right = sort_and_count(a[middle:])
    out = []
    i = j = 0
    between = 0
    while i < len(left) and j < len(right):
        if left[i] <= right[j]:
            out.append(left[i])
            i += 1
        else:
            out.append(right[j])
            between += len(left) - i
            j += 1
    out += left[i:] + right[j:]
    return out, inside_left + inside_right + between''',
    explanation=r'''**The idea.** The inversions of a list are of three kinds: both items in the left half, both in the right half, and one in each. The first two are the same question on a shorter list, so a recursion can count them. For the third, **sort** each half and merge them, as in merge sort. When the item of the right half goes first, it is **smaller than the item of the left half in front of it, and than every item after that in the left half** (the left half is sorted), so it makes one inversion with each of them: `len(left) - i` inversions, counted in one step. When the left item goes first, nothing is counted. A tie goes to the left item, because equal values are not an inversion. The sorting is needed anyway, so the next level up gets sorted halves.

**The slow way.** Look at every pair `i < j` and count those with `nums[i] > nums[j]`: `n * (n - 1) / 2` looks, 4,999,950,000 for 100,000 values. The merge sort takes about `n * log2(n)` steps.

**Checking it.** The tests compare with looking at every pair for 300 random lists (with repeats and negative values), and use three big lists whose count is known without running anything: a reversed list of 100,000 (every pair, `n * (n - 1) / 2`), a list of two sorted blocks with the bigger block first (`(n / 2) ** 2`), and a list with each neighbouring pair swapped (`n / 2`).

**Complexity.** O(n log n) time and O(n) memory. Mistakes to avoid: `<` instead of `<=` in the merge (a tie then counts as an inversion), counting `1` instead of `len(left) - i` when the right item goes first, and counting before the halves are sorted.''',
    hints=[
        r'''Count the inversions of `[3, 1, 2]` by hand: which pairs are in the wrong order? How many pairs are there for a list of 100,000?''',
        r'''Split the list in two. The inversions are inside the left half, inside the right half, or between the halves. Count the first two with the same method, and think about how to count the third when both halves are sorted.''',
        r'''Merge the two sorted halves. When the front of the right half goes first, it is smaller than the front of the left half and everything after it: add `len(left) - i`. When the left goes first, or on a tie, add nothing. Add the count of the two halves and return the sorted list with it.''',
    ],
),
P(
    slug='unique-elements', title='Unique Elements', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Find the fewest moves of +1 on single items that make every value different: sort, and raise each item to one more than the one before it when it is not above it.',
    related=[
        {'slug': 'kth-smallest-element', 'why': 'Another problem that sorts first and then reads the sorted list.'},
        {'slug': 'chocolate-distribution', 'why': 'Another answer found by looking at neighbours of the sorted list.'},
        {'slug': 'array-with-consecutive-elements', 'why': 'Another question about whether values fill a run of whole numbers.'},
    ],
    statement=r'''Write `unique_elements(nums)`. One **move** adds `1` to one item of the list. Return the **smallest number of moves** after which all the items are **different**.

- `1 <= len(nums) <= 10**5` and each value is between `-10**9` and `10**9`. Values can repeat.
- Do not change `nums`.
- Raising a repeated value one move at a time takes as many steps as the answer: for 100,000 equal values that is about 5 billion.

**Examples**

```python
unique_elements([1, 1, 3])       # 1   (1, 2, 3)
unique_elements([1, 1, 1])       # 3   (1, 2, 3: 0 + 1 + 2)
unique_elements([2, 2, 2, 2])    # 6   (2, 3, 4, 5)
unique_elements([5, 3, 1])       # 0   (already different)
```''',
    starter=r'''def unique_elements(nums):
    """The fewest +1 moves that make all the items different."""
    ...''',
    tests=r'''assert unique_elements([1, 1, 3]) == 1
assert unique_elements([1, 1, 1]) == 3
assert unique_elements([2, 2, 2, 2]) == 6
assert unique_elements([5, 3, 1]) == 0
assert unique_elements([3, 3, 2]) == 1, "the 3 goes to 4: the order of the list does not matter"
assert unique_elements([7]) == 0
assert unique_elements([0, 0, 5]) == 1, "zero is a value like any other"
assert unique_elements([-3, -3]) == 1
assert unique_elements([-3, -3, -3, 0]) == 3, "the -3s become -3, -2, -1: 0 + 1 + 2 moves, and 0 stays"
assert unique_elements([10**9, 10**9, 10**9]) == 3
assert unique_elements([1, 2, 2, 3, 3, 3]) == 7, "they become 1, 2, 3, 4, 5, 6: 21 - 14 moves"

original = [3, 3, 2]
before = list(original)
unique_elements(original)
assert original == before, "nums must not be changed"

def by_moving_one_at_a_time(values):
    taken = set()
    moves = 0
    for x in values:
        while x in taken:
            x += 1
            moves += 1
        taken.add(x)
    return moves

from itertools import product

def by_trying_every_set_of_final_values(values):
    top = max(values) + len(values)
    best = None
    for final in product(*[range(x, top + 1) for x in values]):
        if len(set(final)) == len(values):
            moves = sum(f - x for f, x in zip(final, values))
            if best is None or moves < best:
                best = moves
    return best

seed = 6
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    values = []
    for _ in range(1 + seed % 12):
        seed = (seed * 75 + 74) % 65537
        values.append(seed % 14 - 4)
    assert unique_elements(values) == by_moving_one_at_a_time(values), f"{values}"

for _ in range(80):
    seed = (seed * 75 + 74) % 65537
    values = []
    for _ in range(1 + seed % 5):
        seed = (seed * 75 + 74) % 65537
        values.append(seed % 5 - 2)
    assert unique_elements(values) == by_trying_every_set_of_final_values(values), f"{values}"

n = 100000
assert unique_elements([4] * n) == n * (n - 1) // 2, "n equal values become 4, 5, ..., n + 3"
assert unique_elements([k // 2 for k in range(n)]) == 2500000000, "0, 0, 1, 1, 2, 2, ... must become 0, 1, 2, ..., n - 1: n(n - 1)/2 minus their sum"
assert unique_elements([(k * 31) % n for k in range(n)]) == 0, "a shuffle of 0 .. n - 1 is already different"''',
    solution=r'''def unique_elements(nums):
    moves = 0
    last = None
    for x in sorted(nums):
        if last is not None and x <= last:
            moves += last + 1 - x
            last += 1
        else:
            last = x
    return moves''',
    explanation=r'''**The idea.** After the moves the values are all different, so, written in order, each is **above** the one before it. In the sorted list, walk along and keep `last`, the value the previous item ended up with. An item that is already above `last` stays as it is. An item that is not (it is equal to or below `last`) has to be raised to `last + 1`, and the raise, `last + 1 - x`, is the number of moves it costs. Raising it as little as possible leaves the most room for the items after it, so this takes the fewest moves in all.

**The slow way.** Take the items one at a time and, while the value is already taken, add 1 and count a move. It is right (the tests use it to check), but it costs as many steps as the answer: for 100,000 equal values, 4,999,950,000. The sort and one pass cost about `n * log2(n)`.

**Checking it.** The tests compare with the move-at-a-time way for 300 random lists, with trying **every** set of final values for 80 tiny lists, and use three big lists whose answers are known without running anything: 100,000 equal values (they become `4, 5, ..., n + 3`, so `n * (n - 1) / 2`), the values `0, 0, 1, 1, 2, 2, ...` (they must become `0, 1, ..., n - 1`, and the answer is the sum of those minus the sum of the values: 2,500,000,000), and a shuffle of `0 .. n - 1` (already different, so 0).

**Complexity.** O(n log n) time and O(n) memory for the sorted copy. Mistakes to avoid: `<` instead of `<=` (an equal value is not raised), counting `1` for each raise instead of `last + 1 - x`, forgetting to move `last` up by one after a raise, and starting `last` at 0, which raises zeros and negative values.''',
    hints=[
        r'''Make `[1, 1, 1]` different by hand with as few moves as you can. What do the final values look like? How many moves does `[2, 2, 2, 2]` need?''',
        r'''Sort the list. In sorted order each item has to end up above the one before it. What should an item that is not above the one before it be raised to?''',
        r'''Keep `last`, the value the previous item ended up with. For each sorted `x`: if `x <= last`, add `last + 1 - x` to the moves and add 1 to `last`; otherwise set `last = x`. Start with no `last` at all, so that zeros and negatives are left alone.''',
    ],
),
P(
    slug='reverse-pairs', title='Reverse pairs', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Count the pairs of places i < j with a[i] > 2 * a[j]: a merge sort with a second counting pass over the two sorted halves before each merge.',
    related=[
        {'slug': 'inversion-count-in-an-array', 'why': 'The same counting merge sort, where the pair is a[i] > a[j].'},
        {'slug': 'merge-sorted-array', 'why': 'The merge of two sorted lists, which the counting is built around.'},
        {'slug': 'count-close-pairs', 'why': 'Another count of pairs by a condition on the two values.'},
    ],
    statement=r'''Write `reverse_pairs(nums)`. Count the pairs of places `i < j` with `nums[i] > 2 * nums[j]`.

- `1 <= len(nums) <= 10**5` and each value is between `-2**31` and `2**31 - 1`. Values can repeat, and negative values and zeros are allowed. (In a language with 32-bit integers, `2 * nums[j]` can overflow; in Python it cannot.)
- Do not change `nums`.
- Looking at every pair takes about 5 billion steps for 100,000 values.

**Examples**

```python
reverse_pairs([1, 3, 2, 3, 1])     # 2    (3 > 2 * 1 twice)
reverse_pairs([2, 4, 3, 5, 1])     # 3    (4 > 2 * 1, 3 > 2 * 1, 5 > 2 * 1)
reverse_pairs([5])                 # 0
reverse_pairs([-5, -2, -3])        # 2    (-5 > -4 is false, but -5 > -6 and -2 > -6)
```''',
    starter=r'''def reverse_pairs(nums):
    """The number of pairs i < j with nums[i] > 2 * nums[j]."""
    ...''',
    tests=r'''assert reverse_pairs([1, 3, 2, 3, 1]) == 2
assert reverse_pairs([2, 4, 3, 5, 1]) == 3
assert reverse_pairs([5]) == 0
assert reverse_pairs([9, 9, 9]) == 0
assert reverse_pairs([-5, -2, -3]) == 2, "doubling a negative value makes it smaller"
assert reverse_pairs([2, 1]) == 0, "2 is not more than 2 * 1"
assert reverse_pairs([3, 1]) == 1
assert reverse_pairs([0, 0, 0]) == 0
assert reverse_pairs([1, 1, 0]) == 2
assert reverse_pairs([2**31 - 1, -2**31]) == 1, "2 * -2**31 would not fit in 32 bits"
assert reverse_pairs([-2**31, 2**31 - 1]) == 0
assert reverse_pairs([4, 3, 2, 1]) == 2, "4 > 2 * 1 and 3 > 2 * 1; 4 > 2 * 2 is false"

original = [2, 4, 3, 5, 1]
before = list(original)
reverse_pairs(original)
assert original == before, "nums must not be changed"

def by_looking_at_every_pair(values):
    return sum(1 for i in range(len(values)) for j in range(i + 1, len(values)) if values[i] > 2 * values[j])

seed = 4
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    size = seed % 25
    values = []
    for _ in range(size):
        seed = (seed * 75 + 74) % 65537
        values.append(seed % 30 - 10)
    assert reverse_pairs(values) == by_looking_at_every_pair(values), f"{values}"

n = 100000
assert reverse_pairs(list(range(n))) == 0, "an ascending list of non-negative values has none"
expected = sum(max(0, n - 1 - 2 * b) for b in range(n))
assert reverse_pairs(list(range(n - 1, -1, -1))) == expected == 2500000000, "descending: the values above 2b all come before b"''',
    solution=r'''def reverse_pairs(nums):
    return sort_and_count(list(nums))[1]


def sort_and_count(a):
    if len(a) <= 1:
        return a, 0
    middle = len(a) // 2
    left, inside_left = sort_and_count(a[:middle])
    right, inside_right = sort_and_count(a[middle:])
    between = 0
    k = 0
    for y in right:
        while k < len(left) and left[k] <= 2 * y:
            k += 1
        between += len(left) - k
    out = []
    i = j = 0
    while i < len(left) and j < len(right):
        if left[i] <= right[j]:
            out.append(left[i])
            i += 1
        else:
            out.append(right[j])
            j += 1
    out += left[i:] + right[j:]
    return out, inside_left + inside_right + between''',
    explanation=r'''**The idea.** The pairs are inside the left half, inside the right half, or one in each, as for the inversions of a list. For the pairs between the halves, **sort** each half. The test is now `left > 2 * right`, so the merge's own comparison cannot count it, but a second **pointer** can: take the items of the right half in increasing order; for each `y`, the items of the left half that are more than `2 * y` are all the items **from the first such item to the end** of the sorted left half, and that first item only moves to the right as `y` grows. So `k` walks along the left half once, and `len(left) - k` is added for each `y`. Then the halves are merged in the usual way, so that the next level up gets sorted halves.

**The slow way.** Look at every pair `i < j` and test `nums[i] > 2 * nums[j]`: `n * (n - 1) / 2` looks, 4,999,950,000 for 100,000 values. The counting merge sort takes about `n * log2(n)` steps.

**Checking it.** The tests compare with looking at every pair for 300 random lists (with negative values, which behave differently: doubling a negative value makes it smaller), try the edges (`2 > 2 * 1` is false, values at `-2**31` and `2**31 - 1`), and use two big lists whose count is known without running anything: an ascending list of non-negative values has none, and a descending list of `n - 1, ..., 0` has, for each value `b`, all the values above `2b` before it: `sum(max(0, n - 1 - 2b))`, which is 2,500,000,000.

**Complexity.** O(n log n) time and O(n) memory. Mistakes to avoid: `<` instead of `<=` in the pointer's test (it counts `x == 2 * y`), counting before the halves are sorted (the pointer needs them in order), and restarting the pointer for each `y`, which makes the pass quadratic.''',
    hints=[
        r'''Count the pairs of `[2, 4, 3, 5, 1]` by hand. How is this different from counting the inversions of a list? Which of the pairs would an inversion count also count?''',
        r'''Split the list in two and sort each half. For the pairs between the halves, take each `y` of the right half in increasing order. Which items of the sorted left half are more than `2 * y`?''',
        r'''For increasing `y` the first item of the left half that is more than `2 * y` only moves right, so one pointer `k` does the whole count in one pass: `while left[k] <= 2 * y: k += 1`, then add `len(left) - k`. Then merge the halves and return them with the total count.''',
    ],
),
P(
    slug='b-closest-points-to-origin', title='B Closest Points to Origin', topic='binary-search-and-sorting', difficulty='intermediate', module=LECTURE,
    description='Return the B points nearest to the origin, nearest first: sort on the key (squared distance, x, y) and cut. The squared distance is a whole number, so there is no square root and no rounding.',
    related=[
        {'slug': 'kth-smallest-element', 'why': 'Another problem that sorts first and then reads the front of the sorted list.'},
        {'slug': 'largest-number', 'why': 'Another sort whose whole difficulty is the rule that orders two items.'},
        {'slug': 'top-k-frequent-elements', 'why': 'Another problem that keeps the best k items under an ordering.'},
    ],
    statement=r'''Write `closest_points(points, b)`. Each point is a list `[x, y]`. Return the `b` points **nearest to the origin** `(0, 0)` as a list of points, **nearest first**. Two points at the **same distance** go in the order of `x`, then `y`, smaller first. A point that appears twice in `points` can be returned twice.

- `1 <= b <= len(points) <= 10**5`, and `-10**4 <= x, y <= 10**4`.
- Compare **squared** distances, `x * x + y * y`: they are whole numbers, they order the points like the distances do, and there is no square root to round.
- Do not change `points`.
- Taking the nearest point away `b` times looks at about `b * n` points.

**Examples**

```python
closest_points([[1, 3], [-2, 2]], 1)                        # [[-2, 2]]
closest_points([[1, 3], [-2, 2], [3, 3], [5, -1], [-2, 4]], 3)
                                                            # [[-2, 2], [1, 3], [3, 3]]
closest_points([[2, 0], [0, 2], [-2, 0], [0, -2]], 3)       # [[-2, 0], [0, -2], [0, 2]]  (all at distance 2)
```''',
    starter=r'''def closest_points(points, b):
    """The b points nearest to (0, 0), nearest first, ties by x then y."""
    ...''',
    tests=r'''assert closest_points([[1, 3], [-2, 2]], 1) == [[-2, 2]]
assert closest_points([[1, 3], [-2, 2], [3, 3], [5, -1], [-2, 4]], 3) == [[-2, 2], [1, 3], [3, 3]]
assert closest_points([[2, 0], [0, 2], [-2, 0], [0, -2]], 3) == [[-2, 0], [0, -2], [0, 2]], "the same distance: by x, then y"
assert closest_points([[2, 0], [0, 2], [-2, 0], [0, -2]], 4) == [[-2, 0], [0, -2], [0, 2], [2, 0]]
assert closest_points([[5, 5]], 1) == [[5, 5]]
assert closest_points([[1, 1], [1, 1], [0, 3]], 2) == [[1, 1], [1, 1]], "a point twice can be returned twice"
assert closest_points([[3, 4], [0, 5], [5, 0], [4, 3]], 4) == [[0, 5], [3, 4], [4, 3], [5, 0]], "all at distance 5"
assert closest_points([[10, 10], [-1, -1], [0, 0]], 3) == [[0, 0], [-1, -1], [10, 10]], "b = n returns every point"
assert closest_points([[-3, 0], [0, 2], [1, 1], [-1, -1]], 2) == [[-1, -1], [1, 1]], "equal distances: -1 comes before 1"
assert closest_points([[0, 3], [3, 0], [-3, 0], [0, -3]], 1) == [[-3, 0]]
assert closest_points([[10**4, 10**4], [-10**4, -10**4]], 1) == [[-10**4, -10**4]], "the same distance: x -10**4 comes first"

original = [[1, 3], [-2, 2], [3, 3]]
before = [list(p) for p in original]
closest_points(original, 2)
assert original == before, "points must not be changed: sort a copy"

def by_taking_the_nearest(points, b):
    left = list(points)
    chosen = []
    for _ in range(b):
        best = min(left, key=lambda p: (p[0] ** 2 + p[1] ** 2, p[0], p[1]))
        left.remove(best)
        chosen.append(best)
    return chosen

seed = 7
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    items = []
    for _ in range(1 + seed % 9):
        seed = (seed * 75 + 74) % 65537
        x = seed % 7 - 3
        seed = (seed * 75 + 74) % 65537
        items.append([x, seed % 7 - 3])
    seed = (seed * 75 + 74) % 65537
    b = 1 + seed % len(items)
    assert closest_points(items, b) == by_taking_the_nearest(items, b), f"{items}, b = {b}"

side = 316
grid = [[(k * 31 % (side * side)) // side - 158, (k * 31 % (side * side)) % side - 158] for k in range(side * side)]   # every point of -158 .. 157 squared, shuffled
assert len(grid) == 99856
assert closest_points(grid, 5) == [[0, 0], [-1, 0], [0, -1], [0, 1], [1, 0]], "the origin, then the four at distance 1 by x then y"
assert closest_points(grid, 1) == [[0, 0]]''',
    solution=r'''def closest_points(points, b):
    ordered = sorted(points, key=lambda p: (p[0] * p[0] + p[1] * p[1], p[0], p[1]))
    return ordered[:b]''',
    explanation=r'''**The idea.** The order of the points is a **key**: a tuple `(squared distance, x, y)`. Python compares tuples one item at a time, from the first, and looks at the next item only when the items before it are equal, so a tie in the distance is settled by `x`, then by `y`, which is the order the problem asks for. Sort all the points on that key and take the first `b`. The squared distance `x * x + y * y` is a whole number, and a number is bigger exactly when its square root is, so there is no need for the square root, and no rounding to go wrong when two points are at the same distance.

**The slow way.** Take the nearest point away `b` times: each search looks at everything that is left, so it costs about `b * n` looks, about 3.75 billion for 100,000 points and `b = n / 2`. The sort costs about `n * log2(n)`, whatever `b` is.

**Checking it.** The tests compare with the take-the-nearest way for 300 random sets of points on a small grid (with many ties and repeated points), try the ties at one distance (`(-2, 0), (0, -2), (0, 2), (2, 0)` and the four points at distance 5), check that `points` is unchanged, and use all 99,856 points of a 316 by 316 grid in a shuffled order, where the nearest five are the origin and the four points at distance 1, in the order of `x`, then `y`.

**Complexity.** O(n log n) time and O(n) memory. A heap of `b` points would take O(n log b), and a later lecture of this program builds heaps. Mistakes to avoid: `sqrt` (floating-point rounding can reverse two points at the same distance), sorting by `x + y` or by `abs(x) + abs(y)` (that is the taxicab distance, not the straight one), leaving out the tie-break (equal distances then keep the input order, which is not what the problem asks), and `points.sort()`, which changes the caller's list.''',
    hints=[
        r'''Which of `[1, 3]`, `[-2, 2]` and `[3, 3]` is nearest to the origin? What do you compare, and do you need a square root?''',
        r'''The key of a point is `x * x + y * y`. What goes wrong when two points have the same key, and how does the problem say they should be ordered? A tuple key can hold more than one number.''',
        r'''Sort a copy of `points` with `key=lambda p: (p[0] * p[0] + p[1] * p[1], p[0], p[1])` and return the first `b`. Compare lists with lists: `sorted` keeps the point lists as they are.''',
    ],
),
]
