# SDE Program, track 02, lecture 05 (Time Complexity 2): the six coding problems its day sets, each asking for the time AND the extra space
# of the answer, and one online-assessment style problem for amortised analysis. The day's quiz items are covered by
# content/practice/quizzes/space-complexity-and-amortised-analysis.json.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-02-05-time-complexity-2.py
LECTURE = 'sde-program/02-problem-solving-foundations-1/05-time-complexity-2/README.md'

PROBLEMS = [
P(
    slug='adjacent-differences-array', title='Adjacent Differences Array', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Build the list of differences between neighbouring values, and say which memory is output and which is extra.',
    related=[
        {'slug': 'best-time-to-buy-and-sell-stock', 'why': 'Daily price changes are adjacent differences; the best trade is the best run of them.'},
        {'slug': 'running-revenue', 'why': 'The opposite operation: running totals turn differences back into values.'},
        {'slug': 'pascals-triangle', 'why': 'Another list built from neighbouring pairs of the one before it.'},
    ],
    statement=r'''Write `adjacent_differences(nums)`. Return a new list `d` where `d[i] = nums[i + 1] - nums[i]`: how much each value changed from the one before it.

- `0 <= len(nums) <= 10**5`, and each value is between `-10**9` and `10**9`.
- A list with fewer than two values has no neighbours: return `[]`.
- Do not change `nums`.

**Examples**

```python
adjacent_differences([3, 8, 6, 6, 10])
# [5, -2, 0, 4]
adjacent_differences([7])         # []
adjacent_differences([])          # []
```

Then say its time complexity and its **extra** space. The list you return has n - 1 items: is that extra space or output?''',
    starter=r'''def adjacent_differences(nums):
    """[nums[1] - nums[0], nums[2] - nums[1], ...]"""
    ...''',
    tests=r'''assert adjacent_differences([3, 8, 6, 6, 10]) == [5, -2, 0, 4]
assert adjacent_differences([7]) == [], "one value has no neighbour"
assert adjacent_differences([]) == []
assert adjacent_differences([1, 2]) == [1]
assert adjacent_differences([10, 4]) == [-6], "a drop is a negative difference: later minus earlier"
assert adjacent_differences([5, 5, 5, 5]) == [0, 0, 0]
assert adjacent_differences([-3, 0, -7]) == [3, -7]
assert adjacent_differences([-10**9, 10**9]) == [2 * 10**9]
nums = [1, 4, 9, 16]
out = adjacent_differences(nums)
assert nums == [1, 4, 9, 16], "do not change the input list"
assert out == [3, 5, 7] and out is not nums, "return a new list"
big = [i * i for i in range(10**5)]
d = adjacent_differences(big)
assert len(d) == 10**5 - 1 and d[0] == 1 and d[-1] == 2 * 10**5 - 3
assert all(big[0] + sum(d[:i]) == big[i] for i in range(0, 50)), "adding the differences up gives the values back"''',
    hints=[
        r'''A list of n values has n - 1 neighbouring pairs: positions (0, 1), (1, 2), ..., (n - 2, n - 1).''',
        r'''Loop `i` from 0 to `len(nums) - 2` and append `nums[i + 1] - nums[i]`. When `len(nums)` is 0 or 1 the loop runs zero times, which gives `[]` for free.''',
        r'''Time O(n): one subtraction per pair. Extra space O(1): the n - 1 differences are the answer (output space); besides them you only keep the index.''',
    ],
    solution=r'''def adjacent_differences(nums):
    # one subtraction per neighbouring pair: (0, 1), (1, 2), ...
    return [nums[i + 1] - nums[i] for i in range(len(nums) - 1)]''',
    explanation=r'''**The idea.** A list of n values has n - 1 neighbouring pairs. For each pair, subtract the earlier value from the later one. `range(len(nums) - 1)` is empty when the list has 0 or 1 values, so those cases need no special code.

**Complexity.** O(n) time. The returned list holds n - 1 values: that is **output** space, which every correct answer needs, so it is usually stated separately. The **extra** space is O(1): one index. Saying this distinction out loud is exactly what this lecture is about.

**Where it is used.** Differences turn values into changes: price moves from daily prices, speeds from positions, and gaps between timestamps. Adding the differences back up (a running total, or prefix sum) rebuilds the original list, a pair of operations you will use again in lectures 11 and 12.

**Mistakes to avoid.** Subtracting the wrong way round (`nums[i] - nums[i + 1]`), which flips every sign. Looping to `len(nums)`, which reads past the end. Changing `nums` in place when the caller still needs it.'''
),
P(
    slug='array-with-consecutive-elements', title='Array with Consecutive Elements', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Tell whether a list holds a run of consecutive whole numbers in any order, with no repeats, in one pass.',
    related=[
        {'slug': 'longest-consecutive-sequence', 'why': 'The harder version: the longest run of consecutive values hidden in any list.'},
        {'slug': 'missing-number', 'why': 'A run of 0 to n with one value missing: find it in O(1) extra space.'},
        {'slug': 'count-duplicates', 'why': 'Repeats are what break a run here; counting them is the next problem.'},
        {'slug': 'contains-duplicate', 'why': 'The repeat check on its own, with a set.'},
    ],
    statement=r'''Write `is_consecutive(nums)`. Return `True` if the values of `nums` are distinct and, in some order, form a run of consecutive whole numbers (like 4, 5, 6, 7). Otherwise return `False`.

- `1 <= len(nums) <= 10**5`, and each value is between `-10**9` and `10**9`.
- The list is in no particular order.

**Examples**

```python
is_consecutive([5, 2, 3, 4])     # True
is_consecutive([1, 2, 4])        # False (no 3)
is_consecutive([1, 2, 2, 3])     # False (2 twice)
is_consecutive([1, 3, 3, 4])     # False
is_consecutive([7])              # True
```

Aim for O(n) time. What extra space does your answer use, and could you use O(1) extra space if you were allowed to reorder the list?''',
    starter=r'''def is_consecutive(nums):
    """True if nums is a run like 4, 5, 6, 7 in any order."""
    ...''',
    tests=r'''assert is_consecutive([5, 2, 3, 4]) is True
assert is_consecutive([1, 2, 4]) is False, "3 is missing"
assert is_consecutive([1, 2, 2, 3]) is False, "a repeated value is not allowed"
assert is_consecutive([1, 3, 3, 4]) is False, "max - min + 1 equals the length, but 3 repeats and 2 is missing"
assert is_consecutive([7]) is True, "one value is a run of length 1"
assert is_consecutive([-2, 0, -1]) is True, "negative numbers"
assert is_consecutive([10, 11]) is True
assert is_consecutive([11, 10, 13]) is False
assert is_consecutive([4, 4]) is False
assert is_consecutive([3, 1, 2, 5, 4, 4]) is False
assert is_consecutive([-10**9, -10**9 + 1]) is True
import random
rng = random.Random(3)
run = list(range(-50_000, 50_000))
rng.shuffle(run)
assert is_consecutive(run) is True, "a shuffled run of 100,000 values"
run[123] = run[456]
assert is_consecutive(run) is False, "one value repeated in a list of 100,000"''',
    hints=[
        r'''If the values are a run with no repeats, the largest minus the smallest is exactly `len(nums) - 1`.''',
        r'''That test alone is not enough: [1, 3, 3, 4] passes it. You also need "no value repeats".''',
        r'''`max(nums) - min(nums) + 1 == len(nums)` and `len(set(nums)) == len(nums)`: O(n) time, O(n) extra space for the set. Sorting a copy and checking each step is +1 is O(n log n) time instead.''',
    ],
    solution=r'''def is_consecutive(nums):
    n = len(nums)
    spans_n = max(nums) - min(nums) + 1 == n    # the right width
    distinct = len(set(nums)) == n              # and no repeats
    return spans_n and distinct''',
    explanation=r'''**The idea.** n distinct whole numbers form a run exactly when the largest minus the smallest is n - 1: n distinct values cannot fit in a narrower range, and if the range is exactly n wide, every slot in it must be filled. So check two things: the width, from the minimum and the maximum, and that there are no repeats, with a set.

**Complexity.** O(n) time: `max`, `min` and building the set are one pass each. O(n) extra space for the set.

**With O(1) extra space.** If you may reorder the list, sort it in place and check that each value is the one before it plus 1: O(n log n) time, and the sort's own extra space (Python's sort can use up to n/2 extra slots while it merges). That is the time-for-memory trade from the lecture.

**Mistakes to avoid.** Checking only the width: [1, 3, 3, 4] has width 4 and 4 values, but it repeats 3 and misses 2. Checking only for repeats: [1, 2, 4] has none. Off by one in the width: a run from 4 to 7 has 7 - 4 + 1 = 4 values, not 3.'''
),
P(
    slug='count-duplicates', title='Count Duplicates', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Count how many different values appear more than once in a list of up to 100,000 numbers, in one pass with a dict.',
    related=[
        {'slug': 'contains-duplicate', 'why': 'The yes/no version: is there any repeated value at all?'},
        {'slug': 'two-sum', 'why': 'Another single pass that trades a dict of what you have seen for time.'},
        {'slug': 'single-number', 'why': 'Every value appears twice but one: found with XOR in O(1) extra space.'},
        {'slug': 'array-with-consecutive-elements', 'why': 'Repeats are what break a run of consecutive values.'},
    ],
    statement=r'''Write `count_duplicates(nums)`. Return how many **different values** appear more than once in `nums`.

- `0 <= len(nums) <= 10**5`, and each value is between `-10**9` and `10**9`.
- A value that appears 2, 3 or 50 times counts once.

**Examples**

```python
count_duplicates([4, 1, 4, 2, 1, 4])  # 2 (4, 1)
count_duplicates([1, 2, 3])           # 0
count_duplicates([5, 5, 5, 5])        # 1
count_duplicates([])                  # 0
```

For every value, counting its copies with `nums.count(x)` is O(n) per value, O(n²) in all: the tests include 100,000 values, and a run that takes too long is stopped. What does a faster answer cost in memory?''',
    starter=r'''def count_duplicates(nums):
    """How many different values appear more than once."""
    ...''',
    tests=r'''assert count_duplicates([4, 1, 4, 2, 1, 4]) == 2
assert count_duplicates([1, 2, 3]) == 0
assert count_duplicates([5, 5, 5, 5]) == 1, "four copies of one value: one duplicated value"
assert count_duplicates([]) == 0
assert count_duplicates([7]) == 0
assert count_duplicates([-1, -1, 0, 0, 1]) == 2
assert count_duplicates([3, 3, 2, 2, 1, 1]) == 3
import random
rng = random.Random(11)
for _ in range(300):
    nums = [rng.randint(-5, 5) for _ in range(rng.randint(0, 15))]
    want = len({x for x in nums if nums.count(x) > 1})
    assert count_duplicates(nums) == want, f"nums = {nums}: expected {want}"
assert count_duplicates(list(range(50_000)) * 2) == 50_000, "100,000 values, each of 50,000 twice"
assert count_duplicates(list(range(10**5))) == 0, "100,000 different values"
assert count_duplicates([42] * 10**5) == 1''',
    hints=[
        r'''Count how many times each value appears, in one pass, with a dict (`collections.Counter` does it for you).''',
        r'''Then count the values whose count is at least 2.''',
        r'''Time O(n), extra space O(d), where d is the number of different values (up to n). Sorting first and counting runs of equal neighbours uses O(n log n) time instead.''',
    ],
    solution=r'''from collections import Counter


def count_duplicates(nums):
    counts = Counter(nums)          # value -> how many times it appears
    return sum(1 for c in counts.values() if c > 1)''',
    explanation=r'''**The idea.** One pass builds a count for every value. Then count the values whose count is above 1. A value that appears many times is still one duplicated value.

**Complexity.** O(n) time on average (each dict update is O(1) on average). Extra space O(d) for the counts, where d is the number of different values: up to n.

**Other ways.** Sort a copy and walk it, counting each run of equal neighbours longer than 1: O(n log n) time; O(1) extra if you may sort the input in place. `nums.count(x)` for each value is O(n²) and too slow for 10⁵ values: that is the trap the large tests are there for.

**Mistakes to avoid.** Counting every extra **copy** (`[5, 5, 5, 5]` would give 3) or every element that has a twin (4) instead of every duplicated value (1). Counting values with `c >= 1`, which is every value.'''
),
P(
    slug='even-odd-elements', title='Even Odd Elements', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Find the fewest values to remove so that the rest are all even or all odd, in one pass and O(1) extra space.',
    related=[
        {'slug': 'sort-colors', 'why': 'Splitting a list by kind, this time rearranging it in place.'},
        {'slug': 'number-of-1-bits', 'why': 'Even or odd is bit 0: n & 1 answers it in any language.'},
        {'slug': 'count-duplicates', 'why': 'Another counting pass; this one needs two counters instead of a dict.'},
    ],
    statement=r'''Write `min_removals(nums)`. Return the smallest number of values you must remove from `nums` so that the values left are **all even** or **all odd**.

- `0 <= len(nums) <= 10**5`, and each value is between `-10**9` and `10**9`.
- 0 is even, and so are negative even numbers such as -4.
- Removing nothing is allowed when the list is already all even or all odd (an empty list counts as both).

**Examples**

```python
min_removals([1, 2, 3, 5, 8])    # 2
min_removals([2, 4, 6])          # 0
min_removals([-3, -5, 4])        # 1
min_removals([])                 # 0
```

In the first example, removing 2 and 8 leaves 1, 3, 5. Use O(1) extra space.''',
    starter=r'''def min_removals(nums):
    """Fewest removals to leave only evens or only odds."""
    ...''',
    tests=r'''assert min_removals([1, 2, 3, 5, 8]) == 2
assert min_removals([2, 4, 6]) == 0
assert min_removals([-3, -5, 4]) == 1, "-3 and -5 are odd"
assert min_removals([]) == 0
assert min_removals([0, 0, 1]) == 1, "0 is even"
assert min_removals([1, 2]) == 1
assert min_removals([7]) == 0
assert min_removals([-4, -2, -1]) == 1, "-4 and -2 are even"
assert min_removals([0, 1, 2, 3, 4, 5, 6]) == 3
assert min_removals(list(range(10**5))) == 50_000
assert min_removals([2] * 10**5 + [1]) == 1
assert min_removals([-(10**9), 10**9 - 1]) == 1''',
    hints=[
        r'''Whatever you keep, it is either all the even values or all the odd values. Keeping the larger group removes the fewest.''',
        r'''Count the evens and the odds in one pass. The answer is the smaller count.''',
        r'''Test evenness with `x % 2 == 0`. In Python that also works for negative numbers; in JavaScript `-3 % 2` is `-1`, so write `x % 2 !== 0` for odd, or use `x & 1`.''',
    ],
    solution=r'''def min_removals(nums):
    evens = sum(1 for x in nums if x % 2 == 0)
    odds = len(nums) - evens
    return min(evens, odds)         # remove the smaller group''',
    explanation=r'''**The idea.** After the removals, either every even value is gone or every odd value is gone. Removing the smaller group is fewer removals, so the answer is `min(evens, odds)`.

**Complexity.** O(n) time, one pass. O(1) extra space: two counters. Nothing needs to be built: you never have to produce the list that is left.

**The negative-number trap.** Python's `%` follows the sign of the divisor, so `-3 % 2` is 1 and `x % 2 == 1` finds odd negatives. In JavaScript, Java and C, `%` follows the sign of the dividend: `-3 % 2` is -1, and `x % 2 === 1` quietly counts -3 as even. Test for even with `x % 2 === 0`, or for odd with `(x & 1) === 1`, which works for negatives in every language with two's complement.

**Mistakes to avoid.** Returning the larger count (that is how many you keep). Treating 0 as neither even nor odd.'''
),
P(
    slug='lower-triangular-matrix', title='Lower Triangular Matrix', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Check that every entry above the main diagonal of a square matrix is zero, visiting only the cells that matter.',
    related=[
        {'slug': 'is-it-identity-matrix', 'why': 'The same walk over a square matrix, checking every cell this time.'},
        {'slug': 'number-triangle-pattern', 'why': 'The same triangle shape: row i has i cells, n(n + 1) / 2 in all.'},
        {'slug': 'pascals-triangle', 'why': 'A lower triangle of numbers, built row by row.'},
        {'slug': 'set-matrix-zeroes', 'why': 'Another matrix walk, where the extra space is the interesting part.'},
    ],
    statement=r'''A square matrix is **lower triangular** when every entry **above** its main diagonal is 0. Row `i`, column `j` is above the diagonal when `j > i`. The entries on and below the diagonal can be anything, zeros included.

Write `is_lower_triangular(matrix)`. `matrix` is a list of `n` rows, each a list of `n` numbers.

- `1 <= n <= 500`

**Examples**

```python
is_lower_triangular([[1, 0, 0],
                     [4, 5, 0],
                     [7, 8, 9]])    # True
is_lower_triangular([[1, 2],
                     [0, 3]])       # False
is_lower_triangular([[5]])          # True
```

How many cells must you look at, and is O(n²) slow for an n × n matrix?''',
    starter=r'''def is_lower_triangular(matrix):
    """True if every entry above the main diagonal is 0."""
    ...''',
    tests=r'''assert is_lower_triangular([[1, 0, 0], [4, 5, 0], [7, 8, 9]]) is True
assert is_lower_triangular([[1, 2], [0, 3]]) is False, "matrix[0][1] is above the diagonal and is not 0"
assert is_lower_triangular([[5]]) is True
assert is_lower_triangular([[0, 0], [0, 0]]) is True, "all zeros is lower triangular"
assert is_lower_triangular([[0, 0], [3, 0]]) is True, "the diagonal may be 0"
assert is_lower_triangular([[1, 0, 0], [0, 1, 0], [0, 0, 1]]) is True
assert is_lower_triangular([[1, 0, 7], [0, 1, 0], [0, 0, 1]]) is False, "the top-right corner is above the diagonal"
assert is_lower_triangular([[1, 0, 0], [2, 3, 4], [5, 6, 7]]) is False, "matrix[1][2] is just above the diagonal"
assert is_lower_triangular([[-1, 0], [-2, -3]]) is True
n = 500
big = [[(i + j + 1) if j <= i else 0 for j in range(n)] for i in range(n)]
assert is_lower_triangular(big) is True, "a 500 x 500 lower triangular matrix"
big[0][n - 1] = 1
assert is_lower_triangular(big) is False
big[0][n - 1] = 0
big[n - 2][n - 1] = -5
assert is_lower_triangular(big) is False''',
    hints=[
        r'''The cells above the diagonal of row `i` are columns `i + 1` to `n - 1`.''',
        r'''Two loops: `i` over the rows, `j` from `i + 1` to `n - 1`. Return `False` at the first non-zero.''',
        r'''That visits n(n - 1) / 2 cells: O(n²) time, O(1) extra space. The matrix itself has n² numbers, so this is linear in the size of the input.''',
    ],
    solution=r'''def is_lower_triangular(matrix):
    n = len(matrix)
    for i in range(n):
        for j in range(i + 1, n):     # the cells right of the diagonal
            if matrix[i][j] != 0:
                return False
    return True''',
    explanation=r'''**The idea.** Only the cells above the diagonal matter: in row `i`, the columns from `i + 1` to the end. Walk them and stop at the first non-zero.

**Complexity.** The loop visits n(n - 1) / 2 cells, O(n²), and stops early when it finds a non-zero. O(1) extra space. O(n²) sounds slow, but the input itself is n² numbers: reading it once is O(n²), so this is **linear in the size of the input**. When you judge a complexity, ask what n measures. For n = 500 that is about 125,000 checks.

**Mistakes to avoid.** Starting `j` at `i`, which also checks the diagonal and rejects any matrix with a non-zero on it (including the identity). Checking below the diagonal (`j < i`) instead of above. Starting `j` at `i + 2`, which skips the cells right next to the diagonal.'''
),
P(
    slug='is-it-identity-matrix', title='Is It Identity Matrix?', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Check that a square matrix has 1 on its main diagonal and 0 everywhere else, in one walk with O(1) extra space.',
    related=[
        {'slug': 'lower-triangular-matrix', 'why': 'The same kind of walk, over only the cells above the diagonal.'},
        {'slug': 'set-matrix-zeroes', 'why': 'A matrix walk where getting the extra space down to O(1) is the challenge.'},
        {'slug': 'spiral-matrix', 'why': 'Walking a matrix in a different order, layer by layer.'},
    ],
    statement=r'''The **identity matrix** has 1 at every position on its main diagonal (row `i`, column `i`) and 0 everywhere else. Multiplying by it changes nothing, like multiplying a number by 1.

Write `is_identity(matrix)`. `matrix` is a list of `n` rows, each a list of `n` whole numbers.

- `1 <= n <= 500`

**Examples**

```python
is_identity([[1, 0],
             [0, 1]])          # True
is_identity([[1, 0],
             [0, 2]])          # False
is_identity([[1, 1],
             [0, 1]])          # False
is_identity([[1]])             # True
```

Use O(1) extra space.''',
    starter=r'''def is_identity(matrix):
    """True if 1 on the main diagonal and 0 everywhere else."""
    ...''',
    tests=r'''assert is_identity([[1, 0], [0, 1]]) is True
assert is_identity([[1, 0], [0, 2]]) is False, "the diagonal must be all 1s"
assert is_identity([[1, 1], [0, 1]]) is False, "an entry above the diagonal is not 0"
assert is_identity([[1, 0], [1, 1]]) is False, "an entry below the diagonal is not 0"
assert is_identity([[1]]) is True
assert is_identity([[0]]) is False
assert is_identity([[0, 0], [0, 0]]) is False, "all zeros is not the identity"
assert is_identity([[1, 1], [1, 1]]) is False, "all ones is not the identity"
assert is_identity([[1, 0, 0], [0, 1, 0], [0, 0, -1]]) is False
for n in range(1, 8):
    eye = [[1 if i == j else 0 for j in range(n)] for i in range(n)]
    assert is_identity(eye) is True, f"the {n} x {n} identity"
n = 500
big = [[1 if i == j else 0 for j in range(n)] for i in range(n)]
assert is_identity(big) is True, "the 500 x 500 identity"
big[n - 1][0] = 1
assert is_identity(big) is False, "one 1 in the bottom-left corner"
big[n - 1][0] = 0
big[250][250] = 0
assert is_identity(big) is False, "one 0 on the diagonal"''',
    hints=[
        r'''Every cell has one right value: 1 when its row and column are equal, 0 when they are not.''',
        r'''Compare each cell `matrix[i][j]` with `1 if i == j else 0` and stop at the first one that differs.''',
        r'''Two loops over n rows and n columns: O(n²) time, which is linear in the n² numbers of the input. O(1) extra space.''',
    ],
    solution=r'''def is_identity(matrix):
    n = len(matrix)
    for i in range(n):
        for j in range(n):
            expected = 1 if i == j else 0
            if matrix[i][j] != expected:
                return False          # stop at the first wrong cell
    return True''',
    explanation=r'''**The idea.** Each cell has exactly one correct value: 1 on the diagonal (`i == j`), 0 off it. Walk every cell and stop at the first one that is wrong.

**Complexity.** O(n²) time in the worst case (a real identity must be checked completely), and often far less, because a wrong cell stops the walk. O(1) extra space. As with the lower triangular check, n² is the size of the input, so this is linear in what you were given.

**A shortcut that wastes memory.** Building `[[1 if i == j else 0 ...]]` and comparing with `==` is correct, but it creates a second n × n matrix: O(n²) extra space for nothing. Comparing cell by cell keeps it O(1).

**Mistakes to avoid.** Checking only the diagonal (all ones is not the identity) or only the off-diagonal cells (all zeros is not either). Checking only above the diagonal and forgetting the cells below it.'''
),
P(
    slug='remove-adjacent-pairs', title='Remove Adjacent Pairs', topic='stacks-heaps-and-intervals', difficulty='intermediate', module=LECTURE,
    description='An online-assessment problem: cancel equal neighbouring letters until none are left, in amortised O(n) with a list used as a stack.',
    related=[
        {'slug': 'valid-parentheses', 'why': 'The same stack: each closing bracket cancels the opening one on top.'},
        {'slug': 'min-stack', 'why': 'A stack that answers one more question in O(1).'},
        {'slug': 'queue-using-two-stacks', 'why': 'Another structure that is O(1) amortised, though one call can move everything.'},
        {'slug': 'count-close-pairs', 'why': 'The same accounting: each element is touched a constant number of times in total.'},
    ],
    statement=r'''A string of lowercase letters is cleaned by repeatedly removing **two equal letters that stand next to each other**. Removing a pair can bring two new letters together, which may then cancel too. Keep going until no two neighbouring letters are equal.

Write `remove_adjacent_pairs(s)` that returns the cleaned string. The result is the same whatever order you remove the pairs in.

- `1 <= len(s) <= 2 * 10**5`, lowercase letters only.

**Examples**

```python
remove_adjacent_pairs("abbaca")    # "ca"
remove_adjacent_pairs("aabbcc")    # ""
remove_adjacent_pairs("abc")       # "abc"
remove_adjacent_pairs("abba")      # ""
```

In "abbaca", removing "bb" gives "aaca"; removing "aa" gives "ca".

Searching the string for a pair, removing it and starting again is correct, but each round is O(n) and there can be n / 2 rounds: O(n²). The tests include strings of 200,000 letters, and a run that takes too long is stopped. Make it O(n).''',
    starter=r'''def remove_adjacent_pairs(s):
    """Cancel equal neighbouring letters until none are left."""
    ...''',
    tests=r'''assert remove_adjacent_pairs("abbaca") == "ca"
assert remove_adjacent_pairs("aabbcc") == ""
assert remove_adjacent_pairs("abc") == "abc", "nothing to remove"
assert remove_adjacent_pairs("abba") == "", "removing bb brings the two a's together"
assert remove_adjacent_pairs("a") == "a"
assert remove_adjacent_pairs("aa") == ""
assert remove_adjacent_pairs("aaa") == "a", "three equal letters leave one"
assert remove_adjacent_pairs("azxxzy") == "ay"
def slow(s):
    changed = True
    while changed:
        changed = False
        for i in range(len(s) - 1):
            if s[i] == s[i + 1]:
                s = s[:i] + s[i + 2:]
                changed = True
                break
    return s
import random
rng = random.Random(5)
for _ in range(400):
    s = "".join(rng.choice("ab") for _ in range(rng.randint(1, 16)))
    assert remove_adjacent_pairs(s) == slow(s), f"s = {s!r}: expected {slow(s)!r}"
assert remove_adjacent_pairs("ab" * 50_000 + "ba" * 50_000) == "", "200,000 letters that cancel from the middle outwards, one pair at a time"
assert remove_adjacent_pairs("abc" * 60_000) == "abc" * 60_000, "180,000 letters with nothing to remove"
assert remove_adjacent_pairs("a" * 200_000) == ""
assert remove_adjacent_pairs("a" * 199_999) == "a"''',
    hints=[
        r'''Read the letters from left to right and keep the cleaned result so far. A new letter can only cancel with the **last** letter of that result.''',
        r'''Keep the result in a list used as a stack. If the new letter equals the top, pop the top (the pair cancels); otherwise push the new letter.''',
        r'''Each letter is pushed once and popped at most once, so the total work is at most 2n operations: O(n), even though one letter can trigger a long chain of cancellations. Join the stack into a string at the end.''',
    ],
    solution=r'''def remove_adjacent_pairs(s):
    stack = []                        # the cleaned letters so far
    for ch in s:
        if stack and stack[-1] == ch:
            stack.pop()               # ch cancels the letter before it
        else:
            stack.append(ch)
    return "".join(stack)''',
    explanation=r'''**The idea.** Read the string from left to right, keeping the cleaned result of everything read so far. That result has no equal neighbours, so a new letter can only cancel with its **last** letter. If it matches, both disappear (pop); otherwise the new letter joins the end (push). A Python list (or JavaScript array) is a natural stack: `append` and `pop` work at the end in O(1) amortised.

**Why it is O(n): an amortised argument.** One letter can set off a long chain: in "abccba", the second "c" cancels the first, and then "b" and "a" do too as they arrive. But count the work in total, not per letter: every letter is pushed exactly once and popped at most once. So the whole run does at most 2n stack operations: O(n) time. This is the aggregate method from the lecture, the same reasoning as the two pointers and the doubling list.

**Complexity.** O(n) time, O(n) extra space for the stack (which also becomes the answer).

**Why the slow way is O(n²).** Removing one pair means building a new string, O(n), and "ab" × 50,000 + "ba" × 50,000 has only one pair at a time, in the middle: 100,000 rounds of O(n) work. That is the input the large test uses, as an online assessment would.

**Mistakes to avoid.** Comparing with the previous letter of the **input** instead of the top of the stack, which misses cancellations that a removal creates ("abba"). Building the result with `result = result[:-1]` or `result + ch` on a string, which copies it every time. Returning the stack reversed.'''
),
]
