# SDE Program, track 04, lecture 33 (Arrays 3). The problem map sets eight coding problems for this lecture's day (Day 34): Spiral Order Matrix II and the search in a matrix sorted by
# rows and columns are on the site already (from the lecture on problems on arrays). Six are built here from the map's one-line descriptions: the sum of a rectangle from 2D prefix sums,
# the best B x B square, the sum of all submatrices (each cell counted by the submatrices that hold it), the farthest pair with A[i] <= A[j], the fewest swaps of any two items that
# bring the items that are at most B together (the fewest bad items in a window), and the fewest swaps that sort a permutation (n minus the cycles).
# Every answer is checked against a slow version that tries everything on small inputs; the big inputs have answers that can be worked out by hand.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-04-03-arrays-3.py
LECTURE = 'sde-program/04-advanced-dsa-1/03-arrays-3/README.md'

PROBLEMS = [
P(
    slug='sub-matrix-sum-queries', title='Sub-matrix Sum Queries', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Answer many rectangle-sum queries on a matrix with 2D prefix sums: the big block, less the strip above, less the strip to the left, plus the corner taken away twice.',
    related=[
        {'slug': 'range-sum-queries', 'why': 'The same idea on a list: a sum is a difference of two prefix sums.'},
        {'slug': 'maximum-sum-square-submatrix', 'why': 'The best square, with the same four lookups at every position.'},
        {'slug': 'sum-of-all-submatrices', 'why': 'The total over every submatrix, counted per cell.'},
        {'slug': 'column-sum', 'why': 'Sums along one direction of a matrix, the simpler case.'},
    ],
    statement=r'''You are given a matrix `matrix` of whole numbers (`n` rows of `m` numbers) and a list of `queries`. Each query is `[r1, c1, r2, c2]`: the rectangle of rows `r1` to `r2` and columns `c1` to `c2`, **counted from 0, both ends included** (`r1 <= r2`, `c1 <= c2`). Write `submatrix_sums(matrix, queries)`, which returns the list of the sum of each rectangle, in order.

- `1 <= n, m <= 400`, values between `-10**9` and `10**9`, and up to `20000` queries.
- Do not change `matrix`.
- The large tests have 20,000 queries on a 400 × 400 matrix: adding up the cells of each rectangle is too slow.

**Example**

```python
matrix = [[1, 2, 3, 4],
          [5, 6, 7, 8],
          [9, 10, 11, 12],
          [13, 14, 15, 16]]
submatrix_sums(matrix, [[1, 1, 2, 2], [2, 0, 3, 1], [0, 0, 3, 3]])   # [34, 46, 136]
```

The first rectangle is the cells 6, 7, 10 and 11.''',
    starter=r'''def submatrix_sums(matrix, queries):
    """The sum of each rectangle [r1, c1, r2, c2] (from 0, both ends included)."""
    ...''',
    tests=r'''grid = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16]]
assert submatrix_sums(grid, [[1, 1, 2, 2], [2, 0, 3, 1], [0, 0, 3, 3]]) == [34, 46, 136]
assert submatrix_sums([[7]], [[0, 0, 0, 0]]) == [7], "one cell"
assert submatrix_sums(grid, [[0, 0, 0, 0], [3, 3, 3, 3]]) == [1, 16], "single cells at the corners"
assert submatrix_sums(grid, [[0, 0, 0, 3], [3, 0, 3, 3]]) == [10, 58], "a whole top row and a whole bottom row"
assert submatrix_sums(grid, [[0, 0, 3, 0], [0, 3, 3, 3]]) == [28, 40], "a whole left column and a whole right column"
assert submatrix_sums(grid, []) == []
assert submatrix_sums([[-1, 2], [3, -4]], [[0, 0, 1, 1], [0, 0, 0, 1], [1, 0, 1, 0]]) == [0, 1, 3], "negative numbers"
assert submatrix_sums([[10**9, -10**9], [-10**9, 10**9]], [[0, 0, 1, 1], [0, 1, 1, 1]]) == [0, 0]
original = [row[:] for row in grid]
submatrix_sums(grid, [[1, 1, 2, 2]])
assert grid == original, "the matrix must not change"

def slow(m, queries):
    return [sum(m[i][j] for i in range(r1, r2 + 1) for j in range(c1, c2 + 1)) for r1, c1, r2, c2 in queries]

seed = 5
for _ in range(200):
    seed = (seed * 75 + 74) % 65537
    h, w = 1 + seed % 6, 1 + (seed // 7) % 6
    m = []
    for _ in range(h):
        row = []
        for _ in range(w):
            seed = (seed * 75 + 74) % 65537
            row.append(seed % 21 - 10)
        m.append(row)
    queries = []
    for _ in range(8):
        seed = (seed * 75 + 74) % 65537
        r1 = seed % h
        seed = (seed * 75 + 74) % 65537
        r2 = r1 + seed % (h - r1)
        seed = (seed * 75 + 74) % 65537
        c1 = seed % w
        seed = (seed * 75 + 74) % 65537
        c2 = c1 + seed % (w - c1)
        queries.append([r1, c1, r2, c2])
    assert submatrix_sums(m, queries) == slow(m, queries), f"{m} {queries}"

n = 400
ones = [[1] * n for _ in range(n)]
queries = []
for _ in range(20000):
    seed = (seed * 75 + 74) % 65537
    r1 = seed % n
    seed = (seed * 75 + 74) % 65537
    r2 = r1 + seed % (n - r1)
    seed = (seed * 75 + 74) % 65537
    c1 = seed % n
    seed = (seed * 75 + 74) % 65537
    c2 = c1 + seed % (n - c1)
    queries.append([r1, c1, r2, c2])
assert submatrix_sums(ones, queries) == [(r2 - r1 + 1) * (c2 - c1 + 1) for r1, c1, r2, c2 in queries], "400 x 400 of ones: the sum is the area"
ramp = [[i + j for j in range(n)] for i in range(n)]
def formula(r1, c1, r2, c2):
    rows, cols = r2 - r1 + 1, c2 - c1 + 1
    return cols * (r1 + r2) * rows // 2 + rows * (c1 + c2) * cols // 2
assert submatrix_sums(ramp, queries) == [formula(*q) for q in queries], "the cell (i, j) holds i + j: the sum has a closed form"''',
    solution=r'''def submatrix_sums(matrix, queries):
    n, m = len(matrix), len(matrix[0])
    s = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n):
        for j in range(m):
            s[i + 1][j + 1] = matrix[i][j] + s[i][j + 1] + s[i + 1][j] - s[i][j]
    return [s[r2 + 1][c2 + 1] - s[r1][c2 + 1] - s[r2 + 1][c1] + s[r1][c1]
            for r1, c1, r2, c2 in queries]''',
    explanation=r'''**The idea.** Let `S[i][j]` be the sum of the block of rows `0 .. i - 1` and columns `0 .. j - 1`, the block that starts at the top-left corner. A block is made of three smaller blocks and a cell: the block above, the block to the left, less the corner both of them contain (it was counted twice), plus the cell. So `S` is built in one pass, and it has a row and a column of zeros in front.

A rectangle is the block down to its bottom-right corner, with two strips cut off: the strip above it and the strip to its left. Both strips contain the corner above and to the left of the rectangle, which was therefore taken away twice, so it is put back: `S[r2 + 1][c2 + 1] - S[r1][c2 + 1] - S[r2 + 1][c1] + S[r1][c1]`. Four lookups, however big the rectangle is.

**Checking it.** The tests compare with adding up the cells for 200 random matrices, and run 20,000 queries on a 400 × 400 matrix, whose answers are the area (all ones) or a closed form (the cell `(i, j)` holds `i + j`).

**Complexity.** O(nm) to build, O(1) a query. Mistakes to avoid: a prefix array the size of the matrix (the rectangles at the top and left edges then have nothing to take away), forgetting the corner, and mixing counting from 0 and from 1.''',
    hints=[
        r'''Work out the rectangle of rows 1 to 2 and columns 1 to 2 of the grid of 1 to 16 by hand. How many cells does a query of the whole grid look at, and how many queries are there?''',
        r'''For one row, the sum of columns c1 to c2 is a difference of two prefix sums. Can you build a table that does the same for a whole block that starts at the top-left corner?''',
        r'''Let S[i][j] be the sum of rows before i and columns before j (with a row and a column of zeros). A rectangle is the big block, less the strip above, less the strip to the left, plus the corner that both strips contain.''',
    ],
),
P(
    slug='maximum-sum-square-submatrix', title='Maximum Sum Square SubMatrix', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Find the largest sum of any B x B square of a matrix: the sum of a square is a rectangle sum, four lookups in the 2D prefix sums at every position.',
    related=[
        {'slug': 'sub-matrix-sum-queries', 'why': 'The rectangle sum that this problem uses at every position.'},
        {'slug': 'subarray-with-least-average', 'why': 'The same fixed-size window, in one dimension.'},
        {'slug': 'max-sum-contiguous-subarray', 'why': 'The best stretch of any length, in one dimension.'},
    ],
    statement=r'''Write `max_square_sum(matrix, b)`. `matrix` has `n` rows of `m` whole numbers, and `b` is a size with `1 <= b <= min(n, m)`. Return the **largest sum** of any `b × b` square of `matrix` (a block of `b` consecutive rows and `b` consecutive columns).

- `1 <= n, m <= 400`, and values between `-10**9` and `10**9`.
- Do not change `matrix`.
- The large tests have 400 × 400 matrices and `b` up to 200: adding up the `b × b` cells of every position is too slow.

**Example**

```python
matrix = [[1, -2, 3],
          [4, 5, -6],
          [-7, 8, 9]]
max_square_sum(matrix, 2)    # 16   (the square at the bottom-right: 5 - 6 + 8 + 9)
max_square_sum(matrix, 1)    # 9
max_square_sum(matrix, 3)    # 15   (the whole matrix)
```''',
    starter=r'''def max_square_sum(matrix, b):
    """The largest sum of any b x b square of the matrix."""
    ...''',
    tests=r'''m3 = [[1, -2, 3], [4, 5, -6], [-7, 8, 9]]
assert max_square_sum(m3, 2) == 16
assert max_square_sum(m3, 1) == 9, "the largest cell"
assert max_square_sum(m3, 3) == 15, "the whole matrix"
m4 = [[1, 2, -3, 4], [5, -6, 7, 8], [-9, 10, 11, 12], [13, 14, -15, 16]]
assert max_square_sum(m4, 2) == 38
assert max_square_sum(m4, 3) == 57
assert max_square_sum(m4, 4) == 70, "the whole 4 x 4"
assert max_square_sum([[5]], 1) == 5
assert max_square_sum([[-3, -1], [-2, -4]], 1) == -1, "all negative: the answer is negative"
assert max_square_sum([[-3, -1], [-2, -4]], 2) == -10
assert max_square_sum([[1, 2, 3, 4, 5]], 1) == 5, "one row"
assert max_square_sum([[1], [2], [9], [3]], 1) == 9, "one column"
assert max_square_sum([[0, 0, 0], [0, 7, 7], [0, 7, 7]], 2) == 28, "the best square is at the bottom-right"
original = [row[:] for row in m4]
max_square_sum(m4, 2)
assert m4 == original, "the matrix must not change"

def slow(m, b):
    return max(sum(m[x][y] for x in range(i, i + b) for y in range(j, j + b))
               for i in range(len(m) - b + 1) for j in range(len(m[0]) - b + 1))

seed = 12
for _ in range(200):
    seed = (seed * 75 + 74) % 65537
    h, w = 1 + seed % 7, 1 + (seed // 7) % 7
    grid = []
    for _ in range(h):
        row = []
        for _ in range(w):
            seed = (seed * 75 + 74) % 65537
            row.append(seed % 21 - 10)
        grid.append(row)
    seed = (seed * 75 + 74) % 65537
    size = 1 + seed % min(h, w)
    assert max_square_sum(grid, size) == slow(grid, size), f"{grid}, {size}"

n = 400
base = [[1] * n for _ in range(n)]
for i in range(150, 350):
    for j in range(30, 230):
        base[i][j] = 2
assert max_square_sum(base, 200) == 2 * 200 * 200, "a block of 2s of the same size: 400 x 400, b = 200"
assert max_square_sum(base, 1) == 2
assert max_square_sum(base, 400) == 160000 + 200 * 200, "the whole matrix"
neg = [[-1] * n for _ in range(n)]
assert max_square_sum(neg, 150) == -150 * 150, "all negative, big square"''',
    solution=r'''def max_square_sum(matrix, b):
    n, m = len(matrix), len(matrix[0])
    s = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n):
        for j in range(m):
            s[i + 1][j + 1] = matrix[i][j] + s[i][j + 1] + s[i + 1][j] - s[i][j]
    best = None
    for i in range(n - b + 1):
        for j in range(m - b + 1):
            total = s[i + b][j + b] - s[i][j + b] - s[i + b][j] + s[i][j]
            if best is None or total > best:
                best = total
    return best''',
    explanation=r'''**The idea.** There are `(n - b + 1)(m - b + 1)` squares, and adding up each one's `b²` cells costs about `n m b²` in all: 62 billion cells for 1,000 × 1,000 and b = 500. But the sum of a square is the sum of a **rectangle**, and with the 2D prefix sums `S` that is four lookups, whatever `b` is: `S[i + b][j + b] - S[i][j + b] - S[i + b][j] + S[i][j]` for the square whose top-left corner is `(i, j)`.

**Positions.** The top-left corner runs over rows `0 .. n - b` and columns `0 .. m - b`; one more would run off the matrix.

**The best.** Start `best` at `None` and not at 0, so that a matrix of negative numbers gives a negative answer.

**Checking it.** The tests compare with adding up each square for 200 random matrices, and run 400 × 400 matrices whose answers are worked out by hand: a block of 2s among 1s, the whole matrix, and all negative.

**Complexity.** O(nm) to build `S` and O(1) a position. Mistakes to avoid: positions that run off the matrix, a best that starts at 0, and building `S` again for each position.''',
    hints=[
        r'''Work out the four 2 × 2 squares of `[[1, -2, 3], [4, 5, -6], [-7, 8, 9]]` by hand. How many cells does the slow way add up for every position?''',
        r'''The sum of a b × b square is the sum of a rectangle. What table makes the sum of any rectangle four lookups?''',
        r'''Build S once (a row and a column of zeros in front), then for the square with top-left corner (i, j) use `S[i + b][j + b] - S[i][j + b] - S[i + b][j] + S[i][j]`. Try the corners from 0 to n - b and 0 to m - b.''',
    ],
),
P(
    slug='sum-of-all-submatrices', title='Sum of all Submatrices', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Add up the sum of every submatrix of a matrix, by counting for each cell how many submatrices contain it: (i + 1)(j + 1)(n - i)(m - j) of them.',
    related=[
        {'slug': 'sum-of-all-subarrays', 'why': 'The same counting for the subarrays of a list: (i + 1)(n - i) for each item.'},
        {'slug': 'sub-matrix-sum-queries', 'why': 'The sum of one submatrix, from 2D prefix sums.'},
        {'slug': 'all-subarrays', 'why': 'Listing the subarrays that this problem does not list.'},
    ],
    statement=r'''Write `sum_of_submatrices(matrix)`. A **submatrix** is a block of consecutive rows and consecutive columns (a single cell and the whole matrix both count). Return the sum, over **all** the submatrices of `matrix`, of the sum of that submatrix.

- `1 <= n, m <= 600` (`n` rows of `m` whole numbers), and values between `-10**9` and `10**9`.
- Python integers do not overflow; if your language's do, use a wide type.
- The large tests have 600 × 600 matrices, with about 3 × 10¹⁰ submatrices: listing them is impossible.

**Examples**

```python
sum_of_submatrices([[1, 2], [3, 4]])    # 40
sum_of_submatrices([[5]])               # 5
sum_of_submatrices([[1, 1, 1]])         # 10
```

The first example has 9 submatrices: the four cells add up to 10, the two rows to 10, the two columns to 10 and the whole matrix is 10.''',
    starter=r'''def sum_of_submatrices(matrix):
    """The sum, over every submatrix, of its sum."""
    ...''',
    tests=r'''assert sum_of_submatrices([[1, 2], [3, 4]]) == 40
assert sum_of_submatrices([[5]]) == 5
assert sum_of_submatrices([[1, 1, 1]]) == 10, "a row of three: the sums 1, 1, 1, 2, 2 and 3"
assert sum_of_submatrices([[1], [1], [1]]) == 10, "a column of three"
assert sum_of_submatrices([[0, 0], [0, 0]]) == 0
assert sum_of_submatrices([[-1, 2], [3, -4]]) == 0, "every cell of a 2 x 2 is in 4 submatrices, and the cells add up to 0"
assert sum_of_submatrices([[1, 0, 0], [0, 0, 0], [0, 0, 0]]) == 9, "the corner cell of a 3 x 3 is in 9"
assert sum_of_submatrices([[0, 0, 0], [0, 1, 0], [0, 0, 0]]) == 16, "the middle cell of a 3 x 3 is in 16"
assert sum_of_submatrices([[1] * 100 for _ in range(100)]) == (100 * 101 * 102 // 6) ** 2, "100 x 100 of ones"
original = [[1, 2], [3, 4]]
copy = [row[:] for row in original]
sum_of_submatrices(original)
assert original == copy, "the matrix must not change"

def slow(m):
    h, w = len(m), len(m[0])
    total = 0
    for r1 in range(h):
        for r2 in range(r1, h):
            for c1 in range(w):
                for c2 in range(c1, w):
                    total += sum(m[i][j] for i in range(r1, r2 + 1) for j in range(c1, c2 + 1))
    return total

seed = 14
for _ in range(200):
    seed = (seed * 75 + 74) % 65537
    h, w = 1 + seed % 5, 1 + (seed // 7) % 5
    grid = []
    for _ in range(h):
        row = []
        for _ in range(w):
            seed = (seed * 75 + 74) % 65537
            row.append(seed % 21 - 10)
        grid.append(row)
    assert sum_of_submatrices(grid) == slow(grid), f"{grid}"

n = 600
assert sum_of_submatrices([[1] * n for _ in range(n)]) == (n * (n + 1) * (n + 2) // 6) ** 2, "600 x 600 of ones"
assert sum_of_submatrices([[10**9] * 300 for _ in range(300)]) == 10**9 * (300 * 301 * 302 // 6) ** 2, "300 x 300 of 10**9"
assert sum_of_submatrices([[-1] * n for _ in range(n)]) == -((n * (n + 1) * (n + 2) // 6) ** 2)''',
    solution=r'''def sum_of_submatrices(matrix):
    n, m = len(matrix), len(matrix[0])
    total = 0
    for i in range(n):
        for j in range(m):
            total += matrix[i][j] * (i + 1) * (j + 1) * (n - i) * (m - j)
    return total''',
    explanation=r'''**The idea.** Do not add the submatrices: count, for each cell, **how many submatrices contain it**. A submatrix holds the cell `(i, j)` when its top-left corner is at or above and to the left of it, which is `(i + 1) × (j + 1)` choices, and its bottom-right corner is at or below and to the right of it, which is `(n - i) × (m - j)` choices. So the cell's value is added `(i + 1)(j + 1)(n - i)(m - j)` times, and the answer is the sum over the cells of `value × count`. This is the contribution technique of the subarray lectures, in two dimensions.

**Checking it.** The tests compare with listing every submatrix for 200 random matrices, use the counts that the lecture prints (4 for every cell of a 2 × 2, 9 for the corner and 16 for the middle of a 3 × 3), and run matrices of ones, of `10**9` and of `-1` up to 600 × 600 against the closed form `(n(n + 1)(n + 2) / 6)²` of an `n × n` matrix of ones.

**Complexity.** O(nm) time, O(1) memory, against `n²m²` submatrices. Mistakes to avoid: `i × j` instead of `(i + 1)(j + 1)` (a cell at the edge would count 0), and a fixed-size integer type.''',
    hints=[
        r'''For `[[1, 2], [3, 4]]` list the 9 submatrices and add up their sums. Then count in how many of them the cell `1` is, and the cell `4`.''',
        r'''Turn it round: instead of adding the submatrices, ask how many submatrices contain each cell. A submatrix is a top-left corner and a bottom-right corner.''',
        r'''For the cell `(i, j)` the top-left corner can be any cell at or above and to the left, `(i + 1)(j + 1)` choices, and the bottom-right corner any cell at or below and to the right, `(n - i)(m - j)` choices. Multiply, then multiply by the cell's value.''',
    ],
),
P(
    slug='max-distance', title='Max Distance', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Find the largest j - i over pairs with i <= j and A[i] <= A[j]: only prefix minima can start the best pair and only suffix maxima can end it, so two pointers walk them once.',
    related=[
        {'slug': 'best-time-to-buy-and-sell-stock', 'why': 'The best later value minus an earlier one, with a running minimum.'},
        {'slug': 'maximum-absolute-difference', 'why': 'Another best over all pairs of indexes, found in one pass.'},
        {'slug': 'trapping-rain-water', 'why': 'Another problem that uses the largest to the left and to the right of each index.'},
    ],
    statement=r'''Write `max_distance(a)`. Return the largest value of `j - i` over all pairs of indexes with `i <= j` and `a[i] <= a[j]`. A pair of the same index counts (its distance is 0), so the answer is never negative.

- `1 <= len(a) <= 10**5`, and values between `-10**9` and `10**9`.
- Equal items are allowed to be a pair: `a[i] <= a[j]`, not `<`.
- Do not change `a`.
- The large tests have 100,000 items: trying every pair is 5 × 10⁹ pairs, far too slow.

**Examples**

```python
max_distance([3, 5, 4, 2])                        # 2   (3 at index 0 and 4 at index 2)
max_distance([34, 8, 10, 3, 2, 80, 30, 33, 1])    # 6   (8 at index 1 and 33 at index 7)
max_distance([9, 7, 5, 3])                        # 0
max_distance([5, 5, 5])                           # 2
```''',
    starter=r'''def max_distance(a):
    """The largest j - i with i <= j and a[i] <= a[j]."""
    ...''',
    tests=r'''assert max_distance([3, 5, 4, 2]) == 2
assert max_distance([34, 8, 10, 3, 2, 80, 30, 33, 1]) == 6
assert max_distance([9, 7, 5, 3]) == 0, "falling: only a pair of one index"
assert max_distance([5, 5, 5]) == 2, "equal items form a pair"
assert max_distance([1]) == 0
assert max_distance([1, 2]) == 1
assert max_distance([2, 1]) == 0
assert max_distance([5, 3, 4, 2, 6, 1]) == 4, "the 5 at index 0 and the 6 at index 4"
assert max_distance([1, 9, 9, 9, 1]) == 4, "1 <= 1: the two ends"
assert max_distance([4, 3, 2, 1, 5]) == 4, "the last item is the largest"
assert max_distance([5, 1, 2, 3, 4]) == 3, "the 1 at index 1 and the 4 at index 4"
assert max_distance([-3, -5, -4]) == 1, "negative numbers: only the pair -5, -4 works (-3 <= -4 is false)"
assert max_distance([10**9, -10**9, 10**9]) == 2
nums = [3, 5, 4, 2]
copy = list(nums)
max_distance(nums)
assert nums == copy, "the input must not change"

def slow(a):
    return max(j - i for i in range(len(a)) for j in range(i, len(a)) if a[i] <= a[j])

seed = 2
for _ in range(300):
    items = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(1 + seed % 12):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 15 - 5)
    assert max_distance(items) == slow(items), f"{items}"

assert max_distance(list(range(100000, 50000, -1)) + list(range(50000))) == 49999, "100,000 items: a fall and then a rise"
assert max_distance(list(range(100000))) == 99999, "rising: the two ends"
assert max_distance(list(range(100000, 0, -1))) == 0, "falling"
assert max_distance([7] * 100000) == 99999, "all equal"
assert max_distance([5] + [1] * 99998 + [5]) == 99999, "the two ends are equal, and the middle is small"
assert max_distance([100] + list(range(1, 100000))) == 99999, "a start of 100 reaches the far end, 99999"''',
    solution=r'''def max_distance(a):
    n = len(a)
    lo = [0] * n
    hi = [0] * n
    lo[0] = a[0]
    for i in range(1, n):
        lo[i] = min(lo[i - 1], a[i])
    hi[n - 1] = a[n - 1]
    for j in range(n - 2, -1, -1):
        hi[j] = max(hi[j + 1], a[j])
    i = j = best = 0
    while i < n and j < n:
        if lo[i] <= hi[j]:
            best = max(best, j - i)
            j += 1
        else:
            i += 1
    return best''',
    explanation=r'''**The idea.** Two observations remove most pairs. For the **left** end: if an earlier item is not larger than `a[i]`, that earlier index starts every pair that `i` can and is further to the left, so `i` is never the best start. Only the running minimum of the prefix matters: `lo[i]` is the smallest of `a[0 .. i]`. For the **right** end: if a later item is not smaller than `a[j]`, it is a better end, so only the running maximum from the right matters: `hi[j]` is the largest of `a[j .. n - 1]`.

`lo` never rises as `i` grows, and `hi` never rises as `j` grows, so two pointers can walk them once. If `lo[i] <= hi[j]` the pair is possible: record `j - i` and move `j` right, to look for a farther one. If not, move `i` right, to a smaller start.

**Equal items.** The condition is `<=`, and a pair of one index counts, so the answer is at least 0, and `[5, 5, 5]` gives 2.

**Checking it.** The tests compare with trying every pair for 300 random lists, and run 100,000 items in five shapes whose answers are worked out by hand: a fall followed by a rise, a rise, a fall, all equal, and two equal ends.

**Complexity.** O(n) time (three passes), O(n) memory. Mistakes to avoid: requiring `<` or `i < j`, moving both pointers, and using only one of the two lists.''',
    hints=[
        r'''Work out `[3, 5, 4, 2]` by hand: which pairs `i <= j` have `a[i] <= a[j]`, and which is the farthest? Then try `[34, 8, 10, 3, 2, 80, 30, 33, 1]`.''',
        r'''If an earlier item is not larger than `a[i]`, why is `i` never the best start? Which starts are left, and what do they look like as a list (the running minimum)? Do the same for the end.''',
        r'''Build `lo` (the smallest so far) and `hi` (the largest from here on). Walk two pointers: if `lo[i] <= hi[j]` record `j - i` and move `j`, otherwise move `i`.''',
    ],
),
P(
    slug='minimum-swaps', title='Minimum Swaps', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Find the fewest swaps of any two items that bring all the items that are at most B together: the fewest bad items in a window of that many places, slid along the list.',
    related=[
        {'slug': 'subarray-with-least-average', 'why': 'Another fixed-size window slid along the list.'},
        {'slug': 'minimum-swaps-2', 'why': 'The fewest swaps to sort a permutation, by counting cycles.'},
        {'slug': 'pick-from-both-sides', 'why': 'A fixed number of items, with one item let go and one taken at each move.'},
    ],
    statement=r'''Write `min_swaps_to_gather(a, b)`. You may swap **any two items** of `a` (not only neighbours), as many times as you like. Return the **fewest swaps** that make all the items that are **at most `b`** sit side by side in one block.

- `1 <= len(a) <= 10**5`, and values and `b` between `-10**9` and `10**9`.
- If no item is at most `b`, or all are, the answer is `0`.
- Do not change `a`.
- The large tests have 100,000 items: counting the bad items of every window from scratch is too slow.

**Examples**

```python
min_swaps_to_gather([2, 1, 5, 6, 3], 3)                  # 1
min_swaps_to_gather([1, 12, 10, 3, 14, 10, 5], 8)        # 2
min_swaps_to_gather([5, 6, 7], 3)                        # 0   (none is at most 3)
min_swaps_to_gather([1, 2, 3], 5)                        # 0   (all are)
```

In the first example the items 2, 1 and 3 are at most 3, and one swap (the 5 with the 3) puts them together.''',
    starter=r'''def min_swaps_to_gather(a, b):
    """The fewest swaps of any two items that bring all items <= b together."""
    ...''',
    tests=r'''assert min_swaps_to_gather([2, 1, 5, 6, 3], 3) == 1
assert min_swaps_to_gather([1, 12, 10, 3, 14, 10, 5], 8) == 2
assert min_swaps_to_gather([5, 6, 7], 3) == 0, "no item is at most b"
assert min_swaps_to_gather([1, 2, 3], 5) == 0, "all are"
assert min_swaps_to_gather([1, 2, 3], 3) == 0, "at most: equal counts"
assert min_swaps_to_gather([4], 4) == 0
assert min_swaps_to_gather([1, 9, 1], 1) == 1, "two good items with a bad one between"
assert min_swaps_to_gather([1, 9, 9, 1], 1) == 1, "the last 1 swaps with the first 9"
assert min_swaps_to_gather([9, 1, 9, 1, 9], 1) == 1
assert min_swaps_to_gather([1, 1, 9, 9, 1, 1], 1) == 2, "four good items, the best window holds two of them"
assert min_swaps_to_gather([1, 9, 2, 8, 3, 7], 5) == 1
assert min_swaps_to_gather([-5, 10, -3, 10, -1], 0) == 1, "negative numbers: the three items below 0"
nums = [2, 1, 5, 6, 3]
copy = list(nums)
min_swaps_to_gather(nums, 3)
assert nums == copy, "the input must not change"

def slow(a, b):
    k = sum(1 for x in a if x <= b)
    if k == 0:
        return 0
    return min(sum(1 for x in a[i:i + k] if x > b) for i in range(len(a) - k + 1))

seed = 15
for _ in range(300):
    items = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(1 + seed % 12):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 10)
    seed = (seed * 75 + 74) % 65537
    limit = seed % 10
    assert min_swaps_to_gather(items, limit) == slow(items, limit), f"{items}, {limit}"

assert min_swaps_to_gather([1] * 25000 + [9] * 50000 + [1] * 25000, 5) == 25000, "100,000 items, 50,000 good"
assert min_swaps_to_gather([1] * 100000, 5) == 0
assert min_swaps_to_gather([9] * 100000, 5) == 0
assert min_swaps_to_gather([1, 9] * 50000, 5) == 25000, "alternating: half of the 50,000 good items are in the way"
assert min_swaps_to_gather([9] * 40000 + [1] * 20000 + [9] * 40000, 5) == 0, "already together"''',
    solution=r'''def min_swaps_to_gather(a, b):
    k = sum(1 for x in a if x <= b)
    if k == 0:
        return 0
    bad = sum(1 for x in a[:k] if x > b)
    best = bad
    for i in range(k, len(a)):
        bad += (a[i] > b) - (a[i - k] > b)
        if bad < best:
            best = bad
    return best''',
    explanation=r'''**The idea.** Call the items at most `b` **good** and let there be `k` of them. They must end up in some block of `k` places. In a window of `k` places, each **bad** item (greater than `b`) has to be swapped with a good item from outside the window, and one swap can fix only one bad item: so the answer is the **fewest bad items in any window of `k` places**. The swap of any two items is what makes this exact; with only neighbours it is a different, harder problem.

**Sliding the window.** Counting each window's bad items from scratch costs `k` a window. Moving the window one place to the right drops one item and takes one, so the count changes by at most one: add 1 if the new item is bad, take 1 if the item that left was. That is two checks a move and one pass.

**Edge cases.** No good item (`k = 0`) or all good (`k = n`): the answer is 0. The window count starts with the first `k` items.

**Checking it.** The tests compare with counting each window for 300 random lists, and run 100,000 items in five shapes: half good in the middle of bad items, all good, all bad, alternating, and already together.

**Complexity.** O(n) time, O(1) memory. Mistakes to avoid: a window of the wrong size (it is `k`, not `b`), forgetting the case of no good items, and recounting each window.''',
    hints=[
        r'''Work out `[2, 1, 5, 6, 3]` with `b = 3` by hand. Which items are at most 3, and how many places must they fill? Try each block of that many places: how many items in it are too big?''',
        r'''Each swap can bring one good item into the block and send one bad item out. So what is the answer in terms of the windows of `k` places?''',
        r'''Count the bad items of the first window, then slide it: add one if the item that arrives is bad, take one if the item that leaves was bad. Keep the smallest count. Return 0 when `k` is 0.''',
    ],
),
P(
    slug='minimum-swaps-2', title='Minimum Swaps 2', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Find the fewest swaps of any two items that sort a permutation of 0 to n - 1: follow the arrows i to a[i], count the cycles, and the answer is n minus the number of cycles.',
    related=[
        {'slug': 'minimum-swaps', 'why': 'The fewest swaps to gather items, by a window instead of cycles.'},
        {'slug': 'first-missing-positive', 'why': 'Another problem that puts each value at its own index by swaps.'},
        {'slug': 'repeat-and-missing-number-array', 'why': 'Another problem about a list that should hold each number once.'},
    ],
    statement=r'''Write `min_swaps_to_sort(a)`. `a` is a **permutation** of the numbers `0, 1, ..., n - 1` (each appears exactly once). You may swap **any two items** as many times as you like. Return the **fewest swaps** that make `a[i] == i` for every `i`.

- `1 <= len(a) <= 10**5`.
- Do not change `a`.
- The large tests have 100,000 items: finding each value with a search along the list is too slow.

**Examples**

```python
min_swaps_to_sort([1, 0, 3, 2])        # 2
min_swaps_to_sort([4, 3, 2, 1, 0])     # 2
min_swaps_to_sort([2, 0, 1, 4, 3])     # 3
min_swaps_to_sort([0, 1, 2])           # 0
```

In the last but one, one swap of the 2 and the 1, one of the 1 and the 0 put the first three right, and one more the other two.''',
    starter=r'''def min_swaps_to_sort(a):
    """The fewest swaps of any two items that sort the permutation a of 0..n-1."""
    ...''',
    tests=r'''assert min_swaps_to_sort([1, 0, 3, 2]) == 2
assert min_swaps_to_sort([4, 3, 2, 1, 0]) == 2
assert min_swaps_to_sort([2, 0, 1, 4, 3]) == 3
assert min_swaps_to_sort([0, 1, 2]) == 0, "already sorted"
assert min_swaps_to_sort([0]) == 0
assert min_swaps_to_sort([1, 0]) == 1
assert min_swaps_to_sort([1, 2, 3, 4, 0]) == 4, "one cycle of 5: 4 swaps"
assert min_swaps_to_sort([0, 2, 1, 3]) == 1, "fixed points do not count"
assert min_swaps_to_sort([3, 2, 1, 0]) == 2
assert min_swaps_to_sort([1, 2, 0, 4, 5, 3]) == 4, "two cycles of 3"
nums = [2, 0, 1, 4, 3]
copy = list(nums)
min_swaps_to_sort(nums)
assert nums == copy, "the input must not change"

def slow(a):
    a = list(a)
    swaps = 0
    for i in range(len(a)):
        if a[i] != i:
            j = a.index(i)
            a[i], a[j] = a[j], a[i]
            swaps += 1
    return swaps

def shuffled(n, seed):
    perm = list(range(n))
    for i in range(n - 1, 0, -1):
        seed = (seed * 75 + 74) % 65537
        j = seed % (i + 1)
        perm[i], perm[j] = perm[j], perm[i]
    return perm

for seed in range(1, 401):
    perm = shuffled(1 + seed % 9, seed)
    assert min_swaps_to_sort(perm) == slow(perm), f"{perm}"

def by_simulation(a):
    a = list(a)
    swaps = 0
    for i in range(len(a)):
        while a[i] != i:
            j = a[i]
            a[i], a[j] = a[j], a[i]
            swaps += 1
    return swaps

big = shuffled(100000, 7)
assert min_swaps_to_sort(big) == by_simulation(big), "100,000 shuffled items, against a second way"
assert min_swaps_to_sort(list(range(1, 100000)) + [0]) == 99999, "a rotation: one cycle of 100,000"
assert min_swaps_to_sort(list(range(99999, -1, -1))) == 50000, "a reversal: 50,000 cycles of two"
assert min_swaps_to_sort(list(range(100000))) == 0''',
    solution=r'''def min_swaps_to_sort(a):
    seen = [False] * len(a)
    cycles = 0
    for i in range(len(a)):
        if not seen[i]:
            cycles += 1
            j = i
            while not seen[j]:
                seen[j] = True
                j = a[j]
    return len(a) - cycles''',
    explanation=r'''**The idea.** Follow the arrows `i → a[i]`. Because `a` is a permutation, every index is on exactly one **cycle**: from `i` go to `a[i]`, then to `a[a[i]]`, and so on until you are back at `i`. A cycle of length 1 is an item that is already in place.

**A cycle of length L needs L - 1 swaps.** Each swap can put one item in its place, and the last swap of a cycle puts two in place together, so `L - 1` swaps are enough. No fewer will do: a swap can only **split one cycle into two** or **join two cycles into one**, and the sorted list is `n` cycles of length 1, so every swap can raise the number of cycles by at most one. Starting from `c` cycles it takes at least `n - c` swaps. So the answer is **`n` minus the number of cycles**.

**Counting the cycles.** Walk each cycle once with a visited list: for every index not yet seen, count a cycle and follow it round, marking each index.

**Checking it.** The tests compare with swapping each value into its place (with a search for it) for 400 shuffled permutations, with a second linear way (the same swaps, without the search) for 100,000 shuffled items, and use the extremes: a rotation by one place is one cycle (99,999 swaps) and a reversal is 50,000 cycles of two (50,000 swaps).

**Complexity.** O(n) time, O(n) memory. Mistakes to avoid: counting the items that are out of place (a cycle of three has three and needs two swaps), walking a cycle twice, and using it on a list that is not a permutation of 0 to n - 1.''',
    hints=[
        r'''Sort `[2, 0, 1, 4, 3]` with swaps by hand and count them. Then follow the arrows `i → a[i]` from 0: where do you end up, and what do the items 3 and 4 do?''',
        r'''Follow the arrows from every index: each index is on one cycle. How many swaps does a cycle of length 1 need, of length 2, of length 3? What can one swap do to the number of cycles?''',
        r'''The fewest swaps is `n` minus the number of cycles. Count the cycles with a visited list: for each unseen index, count one and follow the arrows until you return, marking as you go.''',
    ],
),
]
