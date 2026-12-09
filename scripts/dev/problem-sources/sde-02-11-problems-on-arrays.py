# SDE Program, track 02, lecture 11 (Problems on Arrays). The problem map's problems for this lecture's day (Pattern Printing 1 and 2
# are already on the site), plus one online-assessment style problem: counting pairs from two sorted lists, a sorted table never built.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-02-11-problems-on-arrays.py
LECTURE = 'sde-program/02-problem-solving-foundations-1/11-problems-on-arrays/README.md'

PROBLEMS = [
P(
    slug='search-row-and-column-sorted-matrix', title='Search in a Row-wise and Column-wise Sorted Matrix', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Find a value in a matrix sorted along its rows and its columns in O(n + m), by starting from the top-right corner.',
    related=[
        {'slug': 'row-with-maximum-number-of-ones', 'why': 'The same staircase walk, from the same corner.'},
        {'slug': 'pairs-within-budget', 'why': 'A sorted table so big it is never built, walked the same way.'},
        {'slug': 'binary-search', 'why': 'Searching one sorted list; one binary search per row also works here.'},
        {'slug': 'matrix-transpose', 'why': 'Rows and columns, and which one a step moves along.'},
    ],
    statement=r'''Write `search_matrix(M, target)`. Every row of `M` is sorted from left to right and every column from top to bottom (both from small to large; values can repeat). Return `[i, j]`, the row and column of a cell that holds `target`. If several cells hold it, return the one in the **smallest row**, and within that row the **smallest column**. If `target` is not in `M`, return `[-1, -1]`.

- `M` has `n` rows of `m` whole numbers, with `1 <= n, m <= 500`, values between `-10**9` and `10**9`.
- Do not change `M`.
- The tests search a 500 x 500 matrix hundreds of times. Reading every cell on every search (250,000 cells each time) with Python loops runs out of time; aim for O(n + m) per search.

**Examples**

```python
M = [[1, 4, 7, 11],
     [2, 5, 8, 12],
     [3, 6, 9, 16],
     [10, 13, 14, 17]]
search_matrix(M, 9)     # [2, 2]
search_matrix(M, 15)    # [-1, -1]
search_matrix([[1, 2, 2],
               [2, 2, 3]], 2)
# [0, 1]: both rows hold 2; row 0 first,
# and its first 2
```''',
    starter=r'''def search_matrix(M, target):
    """[row, col] of target (smallest row, then smallest column)."""
    ...''',
    tests=r'''M = [[1, 4, 7, 11], [2, 5, 8, 12], [3, 6, 9, 16], [10, 13, 14, 17]]
assert search_matrix(M, 9) == [2, 2]
assert search_matrix(M, 15) == [-1, -1], "15 is not there"
assert search_matrix(M, 1) == [0, 0], "the top-left corner"
assert search_matrix(M, 17) == [3, 3], "the bottom-right corner"
assert search_matrix(M, 10) == [3, 0], "the bottom-left corner"
assert search_matrix(M, 11) == [0, 3], "the top-right corner"
assert search_matrix(M, 0) == [-1, -1], "smaller than every value"
assert search_matrix(M, 99) == [-1, -1], "bigger than every value"
assert M == [[1, 4, 7, 11], [2, 5, 8, 12], [3, 6, 9, 16], [10, 13, 14, 17]], "M is not changed"
assert search_matrix([[1, 2, 2], [2, 2, 3]], 2) == [0, 1], "the smallest row, then the smallest column"
assert search_matrix([[1, 2, 3], [4, 4, 5], [4, 4, 6]], 4) == [1, 0], "4 is on two rows, twice on each"
assert search_matrix([[5]], 5) == [0, 0]
assert search_matrix([[5]], 4) == [-1, -1]
assert search_matrix([[1, 3, 5, 7, 9]], 7) == [0, 3], "one row"
assert search_matrix([[2], [4], [6], [8]], 6) == [2, 0], "one column"
assert search_matrix([[1, 5], [2, 6]], 2) == [1, 0], "found in column 0 after stepping left and down"
assert search_matrix([[1, 1, 1], [1, 1, 1]], 1) == [0, 0], "every cell is the target"
assert search_matrix([[-5, -3], [-4, 0]], -4) == [1, 0], "negative values"
n = m = 500
grid = [[i + j for j in range(m)] for i in range(n)]
got = [search_matrix(grid, t) for t in range(-1, 1000, 3)]
want = [[max(0, t - 499), t - max(0, t - 499)] if 0 <= t <= 998 else [-1, -1] for t in range(-1, 1000, 3)]
assert got == want, "500 x 500 with M[i][j] = i + j, 334 searches: the first row holding t is max(0, t - 499)"
half = [[i + j // 2 for j in range(m)] for i in range(n)]
got = [search_matrix(half, t) for t in range(-2, 752, 3)]
want = [[max(0, t - 249), 2 * (t - max(0, t - 249))] if 0 <= t <= 748 else [-1, -1] for t in range(-2, 752, 3)]
assert got == want, "500 x 500 with M[i][j] = i + j // 2, 252 searches: every value is twice in a row"
even = [[2 * (i * m + j) for j in range(m)] for i in range(n)]
targets = [(7919 * k) % 500000 for k in range(400)]
got = [search_matrix(even, t) for t in targets]
want = [[t // 2 // m, t // 2 % m] if t % 2 == 0 else [-1, -1] for t in targets]
assert got == want, "500 x 500 of even numbers, 400 searches: about half are odd and not there"''',
    hints=[
        r'''Look at the top-right corner. It is the largest value in its row and the smallest in its column. Compare it with `target`: what can you rule out in each of the two cases where it is not equal?''',
        r'''If the corner is bigger than `target`, so is everything below it in that column: step left. If it is smaller, so is everything to its left in that row: step down. Each step rules out a whole column or a whole row, so there are at most n + m steps.''',
        r'''The walk moves down only past rows that cannot hold `target`, so the first row where it meets `target` is the smallest such row. It meets the rightmost copy in that row (everything to the right is bigger); step left while the cell to the left is still `target`.''',
    ],
    solution=r'''def search_matrix(M, target):
    n, m = len(M), len(M[0])
    i, j = 0, m - 1                  # the top-right corner
    while i < n and j >= 0:
        if M[i][j] > target:
            j -= 1                   # column j is too big from here down
        elif M[i][j] < target:
            i += 1                   # row i is too small from here left
        else:
            while j > 0 and M[i][j - 1] == target:
                j -= 1               # the first copy in this row
            return [i, j]
    return [-1, -1]''',
    explanation=r'''**The idea.** Start at the top-right corner, which is the largest value of its row and the smallest of its column. If it is bigger than the target, the whole rest of its column (below it) is bigger too, so step left. If it is smaller, the whole rest of its row (to its left) is smaller too, so step down. Every step throws away a row or a column, and the walk ends after at most n + m steps, either on the target or off the grid. The path looks like a staircase going down and to the left.

**Why it finds the smallest row.** The walk only leaves a row when that row cannot hold the target: the cells to the left of the corner are too small, and the columns to the right were already thrown away because a cell above was too big. So the first row where it meets the target is the smallest one. In that row it meets the rightmost copy, so it steps left over the equal values to reach the first.

**Complexity.** O(n + m) per search and O(1) extra space; a 500 x 500 matrix needs at most 1,000 steps instead of 250,000. Binary search in each row is O(n log m) and also fast enough here. The bottom-left corner works just as well for finding *a* copy (bigger: step up; smaller: step right), but it would meet the largest row first.

**Where it is used.** Any table sorted two ways: shipping prices by weight band and distance band, life insurance premiums by age and amount of cover, Young tableaux in combinatorics. The same walk counts how many cells are at most x, which is the step inside "k-th smallest value in a sorted matrix" and in counting pairs from two sorted lists.

**Mistakes to avoid.** Starting at the top-left or bottom-right corner, where both neighbours are bigger (or both smaller), so a comparison does not say which way to go. Returning the first cell the walk meets without stepping left over equal values. Starting at the bottom-left and returning the largest row instead of the smallest. Checking `j > 0` in the main loop instead of `j >= 0`, which never looks at column 0.'''
),
P(
    slug='length-of-longest-consecutive-ones', title='Length of Longest Consecutive Ones', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Swap at most one pair of characters in a binary string to make the longest possible run of 1s, using runs counted from both sides.',
    related=[
        {'slug': 'trapping-rain-water', 'why': 'The same pair of arrays: what is to the left of i and what is to the right.'},
        {'slug': 'product-of-array-except-self', 'why': 'Combining a value from the left with a value from the right at every index.'},
        {'slug': 'longest-increasing-subarray', 'why': 'Another longest run, carried forward one index at a time.'},
        {'slug': 'longest-consecutive-sequence', 'why': 'A different "consecutive": values that follow each other, in any order.'},
    ],
    statement=r'''Write `longest_ones(s)`. `s` is a string of `'0'` and `'1'` characters. You may swap **at most one** pair of characters (any two positions, not only neighbours). Return the length of the longest run of consecutive `'1'`s you can make.

- `1 <= len(s) <= 10**5`.
- Swapping two equal characters changes nothing, so the only useful swap moves one `'1'` into the place of one `'0'`. That `'1'` has to come from somewhere: it may leave a gap elsewhere.

**Examples**

```python
longest_ones("111011101")   # 7
longest_ones("11011")       # 4
longest_ones("000")         # 0
```

In `"111011101"`, move the last `'1'` into the `'0'` at index 3: `"111111100"`. In `"11011"` there are only four `'1'`s, so joining the two runs gives 4, not 5.''',
    starter=r'''def longest_ones(s):
    """Longest run of '1's after at most one swap."""
    ...''',
    tests=r'''assert longest_ones("111011101") == 7
assert longest_ones("11011") == 4, "no spare 1: the moved 1 comes out of one of the two runs"
assert longest_ones("000") == 0, "no 1s at all"
assert longest_ones("111") == 3, "no 0 to fill"
assert longest_ones("1") == 1
assert longest_ones("0") == 0
assert longest_ones("0101") == 2
assert longest_ones("1110111") == 6, "joining both runs uses every 1"
assert longest_ones("0110110") == 4, "joining both runs uses every 1, so there is no spare"
assert longest_ones("110111001") == 6, "join 2 and 3, plus the spare 1 at the end"
assert longest_ones("10001111") == 5, "the gap next to the longest run"
assert longest_ones("0111") == 3, "the 0 is at the start"
assert longest_ones("1001") == 2
assert longest_ones("1" * 99999 + "0") == 99999, "100,000 characters, one 0 at the end"
assert longest_ones("10" * 50000) == 3, "50,000 runs of one 1"
assert longest_ones("1" * 40000 + "0" + "1" * 40000 + "0" * 19998 + "1") == 80001, "two long runs and a spare 1 at the far end"
assert longest_ones("0" * 50000 + "1" * 50000) == 50000
s = "".join("1" if pow(3, i, 1000003) % 7 else "0" for i in range(100000))
assert longest_ones(s) == 112, "100,000 characters with about 14,000 zeros spread unevenly"''',
    hints=[
        r'''Look at one `'0'` at a time. If you put a `'1'` there, the new run is the run of 1s that ends just before it, plus that `'1'`, plus the run of 1s that starts just after it.''',
        r'''Carry two arrays: `left[i]` is the number of 1s ending just before i, filled from the left, and `right[i]` the number of 1s starting just after i, filled from the right. Both take one pass.''',
        r'''The moved `'1'` must come from outside the joined runs. If `left[i] + right[i]` already uses every `'1'` in the string, the answer for that gap is `left[i] + right[i]`, not one more. And if the string has no `'0'` at all, the answer is its length.''',
    ],
    solution=r'''def longest_ones(s):
    n, total = len(s), s.count("1")
    if total == n:
        return n                    # all 1s: nothing to fill
    left = [0] * n                  # 1s ending just before i
    right = [0] * n                 # 1s starting just after i
    for i in range(1, n):
        if s[i - 1] == "1":
            left[i] = left[i - 1] + 1
    for i in range(n - 2, -1, -1):
        if s[i + 1] == "1":
            right[i] = right[i + 1] + 1
    best = 0
    for i in range(n):
        if s[i] == "0":
            joined = left[i] + right[i]
            # one more for the 1 moved in, if a spare 1 is left over
            best = max(best, joined + 1 if joined < total else joined)
    return best''',
    explanation=r'''**The idea.** The swap that helps puts a `'1'` into a `'0'`. For each `'0'` at index i, the run it creates is the 1s just to its left, the moved `'1'`, and the 1s just to its right. Two arrays carried in one pass each give those counts for every i: `left[i]` from the left end and `right[i]` from the right end, the same "carry forward from both sides" as prefix and suffix maximums in rain water. The only catch is where the moved `'1'` comes from: if the two runs already hold every `'1'` in the string, the `'1'` has to be taken out of one of them, and the run stays `left[i] + right[i]` long.

**Complexity.** O(n) time and O(n) space for the two arrays. It can be done in O(1) extra space by keeping just the length of the previous run and the current run while scanning, or with a sliding window that holds at most one `'0'` (the answer is then the longest window, capped at the number of 1s). Trying every swap is O(n²) swaps, each checked in O(n): hopeless for 100,000 characters.

**Where it is used.** Any "fix one thing to make the longest streak" question: the longest run of working days if one day off is moved, the longest stretch of free seats if one booking is moved, the longest uptime if one outage is fixed. The cap (the spare must exist) is the part interviewers watch for.

**Mistakes to avoid.** Always adding 1, which gives 5 for `"11011"`. Forgetting the string with no `'0'`, where the loop over zeros finds nothing and returns 0. Counting `total` inside the loop, which is O(n) per zero. Joining only neighbours, as if the swap had to be with an adjacent character.'''
),
P(
    slug='spiral-order-matrix-ii', title='Spiral Order Matrix II', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Fill an n x n matrix with 1 to n² in clockwise spiral order, with four walls that move in after each side.',
    related=[
        {'slug': 'spiral-matrix', 'why': 'The reverse task: read the values of a matrix in spiral order.'},
        {'slug': 'rotate-matrix', 'why': 'Another job done ring by ring, from the outside in.'},
        {'slug': 'anti-diagonals', 'why': 'Another order to walk a matrix in.'},
        {'slug': 'number-triangle-pattern', 'why': 'Filling a grid with numbers in a pattern, one row at a time.'},
    ],
    statement=r'''Write `spiral_matrix(n)`. Return an `n x n` matrix (a list of `n` rows) holding the numbers `1, 2, ..., n * n` in **clockwise spiral order**: start at the top-left cell, go right along the top row, down the right column, left along the bottom row and up the left column, then go round the next ring inside in the same way.

- `1 <= n <= 300`.
- Every row must be its own list.

**Examples**

```python
spiral_matrix(3)
# [[1, 2, 3],
#  [8, 9, 4],
#  [7, 6, 5]]
spiral_matrix(1)    # [[1]]
```''',
    starter=r'''def spiral_matrix(n):
    """An n x n matrix with 1..n*n in clockwise spiral order."""
    ...''',
    tests=r'''assert spiral_matrix(3) == [[1, 2, 3], [8, 9, 4], [7, 6, 5]]
assert spiral_matrix(1) == [[1]]
assert spiral_matrix(2) == [[1, 2], [4, 3]]
assert spiral_matrix(4) == [[1, 2, 3, 4], [12, 13, 14, 5], [11, 16, 15, 6], [10, 9, 8, 7]], "two rings"
assert spiral_matrix(5) == [[1, 2, 3, 4, 5], [16, 17, 18, 19, 6], [15, 24, 25, 20, 7], [14, 23, 22, 21, 8], [13, 12, 11, 10, 9]], "a single cell in the middle"
M = spiral_matrix(3)
M[0][0] = 99
assert M[1][0] == 8 and M[2][0] == 7, "each row is its own list"
def read_spiral(M):
    out, top, bottom, left, right = [], 0, len(M) - 1, 0, len(M[0]) - 1
    while top <= bottom and left <= right:
        out += M[top][left:right + 1]
        out += [M[r][right] for r in range(top + 1, bottom + 1)]
        if top < bottom:
            out += M[bottom][left:right][::-1]
        if left < right:
            out += [M[r][left] for r in range(bottom - 1, top, -1)]
        top, bottom, left, right = top + 1, bottom - 1, left + 1, right - 1
    return out
assert all(read_spiral(spiral_matrix(k)) == list(range(1, k * k + 1)) for k in range(1, 31)), "n = 1 to 30, read back in spiral order"
big = spiral_matrix(300)
assert len(big) == 300 and all(len(row) == 300 for row in big), "300 x 300"
assert read_spiral(big) == list(range(1, 90001)), "n = 300, read back in spiral order"
assert big[150][149] == 90000 and big[0][299] == 300 and big[299][0] == 898, "n = 300: the last number, and two corners"''',
    hints=[
        r'''Keep four walls: `top`, `bottom`, `left`, `right`, the first and last row and column not yet filled. Fill the top row from `left` to `right`, then move `top` down by one.''',
        r'''Then the right column from `top` to `bottom` (move `right` in), the bottom row from `right` back to `left` (move `bottom` up), and the left column from `bottom` back up to `top` (move `left` in). Repeat while `top <= bottom` and `left <= right`.''',
        r'''A counter `value` starts at 1 and goes up by one after every cell. Build the matrix with `[[0] * n for _ in range(n)]`, never `[[0] * n] * n`. Another way: keep a direction and turn right whenever the next cell is off the grid or already filled.''',
    ],
    solution=r'''def spiral_matrix(n):
    M = [[0] * n for _ in range(n)]
    top, bottom, left, right = 0, n - 1, 0, n - 1
    value = 1
    while top <= bottom and left <= right:
        for j in range(left, right + 1):        # top row, to the right
            M[top][j] = value
            value += 1
        top += 1
        for i in range(top, bottom + 1):        # right column, down
            M[i][right] = value
            value += 1
        right -= 1
        for j in range(right, left - 1, -1):    # bottom row, to the left
            M[bottom][j] = value
            value += 1
        bottom -= 1
        for i in range(bottom, top - 1, -1):    # left column, up
            M[i][left] = value
            value += 1
        left += 1
    return M''',
    explanation=r'''**The idea.** The spiral is the outer ring, then the ring inside it, and so on. Four walls mark the part not yet filled. Each side of a ring is one loop: fill it, then move that wall one step in. The loop ends when the walls cross. This is the same walk as reading a matrix in spiral order (lecture 13), with "write the next number" instead of "read the next value".

**Why there are no extra checks.** When reading a spiral from a rectangle, the bottom row and the left column need guards, because a ring can be a single row or column. In a square, every ring is a square too, and the innermost one is either a single cell (odd n) or a 2 x 2 block (even n). For the single cell, the top row fills it and the other three loops have empty ranges.

**Complexity.** O(n²) time: each of the n² cells is written once. O(1) extra space besides the answer.

**Where it is used.** Spiral layouts appear in data-centre and warehouse picking routes that start outside and work inward, in some image and texture scans, in Ulam's spiral (the prime numbers drawn on a spiral of integers), and as a standard warm-up for index bookkeeping in interviews.

**Mistakes to avoid.** Building the matrix with `[[0] * n] * n`, so every row is the same list. Forgetting to move a wall, so a corner is written twice and the numbers run out of step. Mixing up `range(right, left - 1, -1)`: leaving out the `- 1` skips the last cell of the bottom row.'''
),
P(
    slug='row-with-maximum-number-of-ones', title='Row with Maximum Number of Ones', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='In a 0/1 matrix whose rows are sorted, find the row with the most 1s in O(n + m) with a staircase walk.',
    related=[
        {'slug': 'search-row-and-column-sorted-matrix', 'why': 'The same staircase walk from the top-right corner.'},
        {'slug': 'row-sum', 'why': 'Counting the 1s in a row is its row sum.'},
        {'slug': 'binary-search', 'why': 'Each row is sorted, so its first 1 can be found by binary search.'},
        {'slug': 'spiral-order-matrix-ii', 'why': 'Another problem from the same day of the program.'},
    ],
    statement=r'''Write `row_with_most_ones(M)`. `M` is a matrix of `0`s and `1`s in which every row is sorted: its 0s come first, then its 1s. Return the index of the row with the most 1s. If several rows tie (also when no row has any 1), return the **smallest** index.

- `M` has `n` rows of `m` values, with `1 <= n, m <= 1000`.
- Do not change `M`.
- Counting every cell works. The rows are sorted, so can you do it in O(n + m)?

**Examples**

```python
row_with_most_ones([[0, 0, 1, 1],
                    [0, 1, 1, 1],
                    [0, 0, 0, 1]])
# 1: row 1 has three 1s
row_with_most_ones([[0, 1],
                    [0, 1]])
# 0: a tie goes to the smaller index
```''',
    starter=r'''def row_with_most_ones(M):
    """Index of the row with the most 1s (smallest index on a tie)."""
    ...''',
    tests=r'''assert row_with_most_ones([[0, 0, 1, 1], [0, 1, 1, 1], [0, 0, 0, 1]]) == 1
assert row_with_most_ones([[0, 1], [0, 1]]) == 0, "a tie goes to the smaller index"
assert row_with_most_ones([[0, 0], [0, 0]]) == 0, "no 1s anywhere"
assert row_with_most_ones([[0, 0, 0], [0, 0, 1], [1, 1, 1]]) == 2, "the last row"
assert row_with_most_ones([[1, 1, 1], [1, 1, 1]]) == 0, "all 1s: a tie"
assert row_with_most_ones([[0, 1, 1], [1, 1, 1]]) == 1, "a row of only 1s"
assert row_with_most_ones([[0], [1], [1]]) == 1, "one column"
assert row_with_most_ones([[0, 1, 1, 1, 1]]) == 0, "one row"
assert row_with_most_ones([[0, 0, 1], [0, 1, 1], [0, 0, 1], [0, 1, 1]]) == 1, "the later tie does not win"
M = [[0, 1], [1, 1]]
row_with_most_ones(M)
assert M == [[0, 1], [1, 1]], "M is not changed"
n, m = 600, 500
ones = [(19 * i) % 450 for i in range(n)]
big = [[0] * (m - k) + [1] * k for k in ones]
assert row_with_most_ones(big) == ones.index(max(ones)), "600 x 500: the most 1s is on two rows; the first one wins"
ones = [min(i, m) for i in range(n)]
big = [[0] * (m - k) + [1] * k for k in ones]
assert row_with_most_ones(big) == ones.index(max(ones)), "600 x 500: the rows from 500 on are all 1s"''',
    hints=[
        r'''The number of 1s in a row is `m` minus the index of its first 1. A row with more 1s has its first 1 further to the left.''',
        r'''Start at the top-right corner with `j = m - 1`. In each row, walk left while the cell is 1. Each step left means this row has more 1s than every row above: remember it.''',
        r'''`j` never moves right again, so all the rows together take at most n + m steps. A row with the same number of 1s as the best so far does not move `j`, so the smaller index stays.''',
    ],
    solution=r'''def row_with_most_ones(M):
    n, m = len(M), len(M[0])
    best, j = 0, m - 1            # the best row's first 1 is at j + 1
    for i in range(n):
        while j >= 0 and M[i][j] == 1:
            j -= 1                # row i reaches further left
            best = i
    return best''',
    explanation=r'''**The idea.** Because each row is sorted, the number of 1s in a row is fixed by where its first 1 is: further left means more 1s. Keep a column `j` that only moves left. In each row, walk left while the cell is 1; every step means the current row beats every row above it, so it becomes the best. A row that does not reach past `j` cannot beat the best, and a single look at `M[i][j]` (a 0) shows it.

**Complexity.** O(n + m): `j` moves left at most m times in total, and every row costs one extra look. Counting every row (`sum(row)`) is O(n × m), and a binary search for the first 1 in each row is O(n log m); both are fine for one call, but the staircase is the answer interviewers want.

**Where it is used.** Sorted rows appear whenever each row is a timeline that switches on once and stays on: the day each user turned on a feature, the first failing build in each branch, the minute each server went over a threshold. "Which row switched on first" is this problem.

**Mistakes to avoid.** Comparing with `>=` instead of `>` when counting, which hands a tie to the larger index. Resetting `j` to `m - 1` for every row, which makes it O(n × m) again. Returning `-1` when there are no 1s: the statement asks for the smallest index, 0.'''
),
P(
    slug='rotate-matrix', title='Rotate Matrix', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Turn a square matrix 90 degrees clockwise in place: a transpose, then a reversal of every row.',
    related=[
        {'slug': 'matrix-transpose', 'why': 'The first of the two steps, into a new matrix.'},
        {'slug': 'spiral-order-matrix-ii', 'why': 'Another job done ring by ring.'},
        {'slug': 'rotate-array', 'why': 'Rotating a list in place, with reversals.'},
        {'slug': 'anti-diagonals', 'why': 'The minor diagonal, which a rotation maps onto the main one.'},
    ],
    statement=r'''Write `rotate_matrix(M)`. `M` is an `n x n` matrix. Turn it **90 degrees clockwise, in place**: change `M` itself, so that the caller sees the turned matrix. The return value is ignored.

- `1 <= n <= 500`, and the values are whole numbers.
- After the turn, the old left column, read from the bottom up, is the new top row.
- Try to use only O(1) extra memory: no second matrix.

**Examples**

```python
M = [[1, 2, 3],
     [4, 5, 6],
     [7, 8, 9]]
rotate_matrix(M)
# M is now [[7, 4, 1],
#           [8, 5, 2],
#           [9, 6, 3]]
```''',
    starter=r'''def rotate_matrix(M):
    """Turn the square matrix M 90 degrees clockwise, in place."""
    ...''',
    tests=r'''M = [[1, 2, 3], [4, 5, 6], [7, 8, 9]]
rotate_matrix(M)
assert M == [[7, 4, 1], [8, 5, 2], [9, 6, 3]]
M = [[1]]
rotate_matrix(M)
assert M == [[1]], "1 x 1"
M = [[1, 2], [3, 4]]
rotate_matrix(M)
assert M == [[3, 1], [4, 2]], "2 x 2"
M = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16]]
rotate_matrix(M)
assert M == [[13, 9, 5, 1], [14, 10, 6, 2], [15, 11, 7, 3], [16, 12, 8, 4]], "4 x 4: two rings"
M = [[1, 2, 3], [4, 5, 6], [7, 8, 9]]
rotate_matrix(M)
rotate_matrix(M)
assert M == [[9, 8, 7], [6, 5, 4], [3, 2, 1]], "two turns: upside down"
rotate_matrix(M)
assert M == [[3, 6, 9], [2, 5, 8], [1, 4, 7]], "three clockwise turns are one anticlockwise turn"
M = [[(5 * i + j) % 7 - 3 for j in range(5)] for i in range(5)]
start = [row[:] for row in M]
for _ in range(4):
    rotate_matrix(M)
assert M == start, "four turns give the original back"
n = 500
big = [[i * n + j for j in range(n)] for i in range(n)]
rotate_matrix(big)
assert big == [[(n - 1 - j) * n + i for j in range(n)] for i in range(n)], "500 x 500: cell (i, j) now holds the old (n - 1 - j, i)"''',
    hints=[
        r'''Where does the top row go? It becomes the right column. Where does the left column go? It becomes the top row, read from the bottom up. Work out where the value at (i, j) lands.''',
        r'''(i, j) lands at (j, n - 1 - i). Two simple moves do this: a transpose, (i, j) to (j, i), then reversing every row, (j, i) to (j, n - 1 - i).''',
        r'''Transpose in place by swapping `M[i][j]` and `M[j][i]` only for `j > i`: swapping every pair undoes each swap. Then `row.reverse()` for every row.''',
    ],
    solution=r'''def rotate_matrix(M):
    n = len(M)
    for i in range(n):                  # 1. transpose: swap across the
        for j in range(i + 1, n):       #    main diagonal, j > i only
            M[i][j], M[j][i] = M[j][i], M[i][j]
    for row in M:                       # 2. reverse every row
        row.reverse()''',
    explanation=r'''**The idea.** A clockwise quarter turn sends the cell (i, j) to (j, n - 1 - i). Doing that directly means saving values before they are overwritten. Two simpler moves give the same result: a **transpose** (swap across the main diagonal, so (i, j) goes to (j, i)), then **reverse every row** (so (j, i) goes to (j, n - 1 - i)). Both work in place on a square matrix. For an anticlockwise turn, reverse the order of the rows after the transpose instead.

**The other way.** Turn the matrix ring by ring: for each cell on the top side of a ring, four cells swap places in a cycle (left to top, bottom to left, right to bottom, top to right), with one saved value. It does each move once instead of twice, but the indexes are easy to get wrong; transpose plus reverse is easier to get right and to check.

**Complexity.** O(n²) time, every cell moved a constant number of times, and O(1) extra memory.

**Where it is used.** Turning images (a photo is a matrix of pixels), rotating a game piece in a falling-block game, turning a board to compare positions that are the same up to a rotation, and in libraries such as NumPy's `rot90`.

**Mistakes to avoid.** Transposing with `j` from 0 instead of `i + 1`, which swaps every pair twice and leaves the matrix as it was. Reversing the order of the rows instead of each row, which turns it the other way. Building a new matrix and assigning it to the parameter name `M = ...`: the caller's matrix does not change.'''
),
P(
    slug='pairs-within-budget', title='Pairs Within Budget', topic='two-pointers-and-sliding-window', difficulty='intermediate', module=LECTURE,
    description='Count the pairs from two sorted price lists that fit a budget, a sorted table of 4 × 10¹⁰ sums walked without building it (online assessment).',
    related=[
        {'slug': 'search-row-and-column-sorted-matrix', 'why': 'The same staircase, on a table that is stored.'},
        {'slug': 'row-with-maximum-number-of-ones', 'why': 'A pointer that only moves one way across all the rows.'},
        {'slug': 'count-close-pairs', 'why': 'Counting pairs in one sorted list with two pointers.'},
        {'slug': 'two-sum', 'why': 'Pairs that hit a sum exactly, with a hash map.'},
        {'slug': 'binary-search', 'why': 'One binary search per price in A also counts the pairs, in O(n log m).'},
    ],
    statement=r'''A shop sells laptops and bags. `A` holds the laptop prices and `B` the bag prices, each sorted from low to high. Write `count_pairs(A, B, budget)`, which returns how many (laptop, bag) pairs cost at most `budget` together: the number of index pairs `(i, j)` with `A[i] + B[j] <= budget`.

- `1 <= len(A), len(B) <= 2 * 10**5`, prices between `1` and `10**9`, and `budget` between `0` and `3 * 10**9`.
- Equal prices at different indexes are different items, and every pair `(i, j)` counts once.
- Do not change `A` or `B`.
- An online-assessment problem: with 200,000 prices in each list there are 4 × 10¹⁰ pairs, far too many to check one by one. The large tests need about O(n + m), or O(n log m).

**Examples**

```python
count_pairs([300, 500, 900],
            [100, 200, 600], 900)
# 5: 300 with 100, 200 or 600,
#    and 500 with 100 or 200
count_pairs([5, 5], [5], 10)    # 2
```''',
    starter=r'''def count_pairs(A, B, budget):
    """How many (i, j) have A[i] + B[j] <= budget."""
    ...''',
    tests=r'''assert count_pairs([300, 500, 900], [100, 200, 600], 900) == 5
assert count_pairs([5, 5], [5], 10) == 2, "equal prices are still different items"
assert count_pairs([1, 2, 3], [1, 2, 3], 1) == 0, "nothing fits"
assert count_pairs([1, 2, 3], [1, 2, 3], 6) == 9, "everything fits"
assert count_pairs([1, 2, 3], [1, 2, 3], 4) == 6
assert count_pairs([10], [1, 2, 3, 4], 12) == 2, "one laptop"
assert count_pairs([1, 2, 3, 4], [10], 12) == 2, "one bag"
assert count_pairs([1, 1, 1], [1, 1], 2) == 6, "every price the same"
assert count_pairs([4, 7, 7, 10], [2, 3, 3, 9], 10) == 9, "sums equal to the budget count"
assert count_pairs([1], [1], 0) == 0, "a budget of 0"
A = [1, 5, 9]
B = [2, 6]
count_pairs(A, B, 10)
assert A == [1, 5, 9] and B == [2, 6], "A and B are not changed"
n = m = 200000
A = list(range(1, n + 1))
B = list(range(1, m + 1))
assert count_pairs(A, B, n + 1) == n * (n + 1) // 2, "200,000 prices each, 1 to 200,000: i + j <= 200,001"
assert count_pairs(A[:50000], B[:50000], 10**5) == 50000 * 50000, "50,000 prices each: every pair fits"
assert count_pairs([10**9] * 50000, [10**9] * 50000, 2 * 10**9 - 1) == 0, "50,000 prices each: no pair fits"
A = sorted((i * 7919) % 1000003 + 1 for i in range(n))
B = sorted((j * 104729) % 999983 + 1 for j in range(m))
assert count_pairs(A, B, 10**6) == 20002349790, "200,000 mixed prices each, a budget of 1,000,000"''',
    hints=[
        r'''Picture a table with row i, column j holding `A[i] + B[j]`. Both the rows and the columns are sorted, just like the matrices in this lecture, but the table has n × m cells, so you can only walk it, never build it.''',
        r'''Go through the laptops from cheapest to dearest, and keep a pointer `j` at the dearest bag that still fits. When the laptop gets dearer, `j` can only move left, never right, so all the moves of `j` together are at most m.''',
        r'''For each `A[i]`: move `j` left while `A[i] + B[j] > budget`, then add `j + 1` (the bags `B[0..j]` all fit). O(n + m) in total. Another way is `bisect_right(B, budget - A[i])` for each `i`, which is O(n log m).''',
    ],
    solution=r'''def count_pairs(A, B, budget):
    count, j = 0, len(B) - 1
    for a in A:                     # cheapest laptop first: a only grows
        while j >= 0 and a + B[j] > budget:
            j -= 1                  # too dear now, and for every later a
        count += j + 1              # B[0..j] all fit with this a
    return count''',
    explanation=r'''**The idea.** Put the sums in a table: row i, column j holds `A[i] + B[j]`. Every row is sorted (B is sorted) and every column is sorted (A is sorted), so this is a matrix sorted both ways, and the question is "how many cells are at most `budget`". That is the staircase count from this lecture: for each row, the cells that fit are a block at the left, and the block can only get shorter as the rows go down, because each laptop costs at least as much as the one before. So one pointer `j` walks left across B while a single pass walks down A. The table, 4 × 10¹⁰ cells, is never built.

**Complexity.** O(n + m) time: `j` moves left at most m times, and each laptop adds one more look. O(1) extra space. One binary search per laptop (`bisect_right(B, budget - a)`) is O(n log m), also fast enough here. Checking every pair is O(n × m), 4 × 10¹⁰ checks.

**Where it is used.** "Two items within a budget" is a classic shopping and travel question (a flight plus a hotel, a laptop plus a bag). The same two-pointer count appears in counting pairs whose sum or difference is at most a limit, in the merge step of merge sort, and in "k-th smallest pair sum" problems, where it is the counting step inside a binary search on the answer.

**Mistakes to avoid.** Restarting `j` at the end of B for every laptop, which is O(n × m) in the worst case. Moving `j` right as well as left: it never needs to. Counting `j` instead of `j + 1` (the bags 0 to j are j + 1 bags). Forgetting that the counts can reach 4 × 10¹⁰, which would overflow a 32-bit integer in C++ or Java (Python's integers do not overflow).'''
),
]
