# SDE Program, track 02, lecture 10 (2D Matrices). The problem map's problems for this lecture's day (Row to Column Zero is already on
# the site as Set Matrix Zeroes), plus one online-assessment style problem on multiplying sparse matrices.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-02-10-matrices.py
LECTURE = 'sde-program/02-problem-solving-foundations-1/10-2d-matrices/README.md'

PROBLEMS = [
P(
    slug='add-the-matrices', title='Add the Matrices', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Add two matrices of the same shape cell by cell into a new matrix, without the shared-row trap.',
    related=[
        {'slug': 'matrix-subtraction', 'why': 'The same walk with a minus sign, where the order matters.'},
        {'slug': 'matrix-scalar-product', 'why': 'One matrix and one number, cell by cell.'},
        {'slug': 'are-matrices-same', 'why': 'Comparing two matrices cell by cell, shapes first.'},
        {'slug': 'matrix-multiplication', 'why': 'The other way to combine two matrices, and not cell by cell.'},
    ],
    statement=r'''Write `add_matrices(A, B)`. `A` and `B` have the same shape: `n` rows of `m` numbers each. Return a **new** matrix `C` of the same shape with `C[i][j] = A[i][j] + B[i][j]`.

- `1 <= n, m <= 500`, and each value is between `-10**9` and `10**9`.
- Do not change `A` or `B`.
- Every row of the result must be its own list: changing one row must not change another.

**Examples**

```python
add_matrices([[1, 2], [3, 4]],
             [[5, 6], [7, 8]])
# [[6, 8], [10, 12]]
add_matrices([[1, -2, 3]],
             [[4, 5, -6]])
# [[5, 3, -3]]
```''',
    starter=r'''def add_matrices(A, B):
    """A new matrix: A[i][j] + B[i][j] in every cell."""
    ...''',
    tests=r'''assert add_matrices([[1, 2], [3, 4]], [[5, 6], [7, 8]]) == [[6, 8], [10, 12]]
assert add_matrices([[1, -2, 3]], [[4, 5, -6]]) == [[5, 3, -3]], "one row"
assert add_matrices([[1], [2], [3]], [[10], [20], [30]]) == [[11], [22], [33]], "one column"
assert add_matrices([[7]], [[-7]]) == [[0]]
assert add_matrices([[1, 2, 3], [4, 5, 6]], [[6, 5, 4], [3, 2, 1]]) == [[7, 7, 7], [7, 7, 7]], "2 x 3, not square"
assert add_matrices([[10**9, -10**9]], [[10**9, -10**9]]) == [[2 * 10**9, -2 * 10**9]]
A = [[1, 2], [3, 4]]
B = [[5, 6], [7, 8]]
C = add_matrices(A, B)
assert A == [[1, 2], [3, 4]] and B == [[5, 6], [7, 8]], "A and B are not changed"
assert C is not A and C is not B, "a new matrix"
C[0][0] = 99
assert C[1][0] == 10 and A[0][0] == 1, "each row of the result is its own list"
n, m = 500, 400
big_a = [[i + j for j in range(m)] for i in range(n)]
big_b = [[i - j for j in range(m)] for i in range(n)]
assert add_matrices(big_a, big_b) == [[2 * i] * m for i in range(n)], "500 x 400: (i + j) + (i - j) = 2i"''',
    hints=[
        r'''Walk every cell with two loops: `i` over the rows, `j` over the columns of row `i`.''',
        r'''Build each row of the answer as a new list, for example with a list comprehension. `[[0] * m] * n` makes `n` references to **one** row, so writing to one row writes to all of them.''',
        r'''`[[A[i][j] + B[i][j] for j in range(m)] for i in range(n)]` builds a fresh row for every `i`. O(n × m) time.''',
    ],
    solution=r'''def add_matrices(A, B):
    n, m = len(A), len(A[0])
    # a fresh list for every row: never [[0] * m] * n
    return [[A[i][j] + B[i][j] for j in range(m)] for i in range(n)]''',
    explanation=r'''**The idea.** Matrix addition is cell by cell: the answer at row i, column j uses only the two cells at row i, column j. Two nested loops (or a nested list comprehension) visit every cell once and build a new matrix of the same shape.

**Complexity.** O(n × m) time, one step per cell, and O(n × m) space for the answer. No method can be faster: every cell of the answer has to be written.

**Where it is used.** Combining two grids of the same shape: adding two images (blending), summing two months of a sales table (store × day), adding a change matrix to a game board, and the bias step of every neural network layer.

**Mistakes to avoid.** Making the answer with `[[0] * m] * n` and then filling it: every row is the same list, so the last row written shows up in all of them. Writing the sums into `A` (or `B`), which changes the caller's data. Swapping the loop bounds (`range(n)` for columns), which fails as soon as the matrix is not square.'''
),
P(
    slug='matrix-subtraction', title='Matrix Subtraction', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Subtract one matrix from another cell by cell, in the right order, into a new matrix.',
    related=[
        {'slug': 'add-the-matrices', 'why': 'The same cell-by-cell walk, with a plus sign.'},
        {'slug': 'matrix-scalar-product', 'why': 'A - B is also A + (-1) x B.'},
        {'slug': 'are-matrices-same', 'why': 'A equals B exactly when A - B is all zeros (and the shapes match).'},
    ],
    statement=r'''Write `subtract_matrices(A, B)`. `A` and `B` have the same shape: `n` rows of `m` numbers each. Return a **new** matrix `C` with `C[i][j] = A[i][j] - B[i][j]`.

- `1 <= n, m <= 500`, and each value is between `-10**9` and `10**9`.
- Do not change `A` or `B`.

**Examples**

```python
subtract_matrices([[5, 6], [7, 8]],
                  [[1, 2], [3, 4]])
# [[4, 4], [4, 4]]
subtract_matrices([[1, 2, 3]],
                  [[3, 2, 1]])
# [[-2, 0, 2]]
```''',
    starter=r'''def subtract_matrices(A, B):
    """A new matrix: A[i][j] - B[i][j] in every cell."""
    ...''',
    tests=r'''assert subtract_matrices([[5, 6], [7, 8]], [[1, 2], [3, 4]]) == [[4, 4], [4, 4]]
assert subtract_matrices([[1, 2, 3]], [[3, 2, 1]]) == [[-2, 0, 2]], "A - B, not B - A"
assert subtract_matrices([[1, 2], [3, 4]], [[1, 2], [3, 4]]) == [[0, 0], [0, 0]], "a matrix minus itself"
assert subtract_matrices([[4], [9]], [[-1], [10]]) == [[5], [-1]], "one column, negative values"
assert subtract_matrices([[1, 2, 3], [4, 5, 6]], [[1, 1, 1], [2, 2, 2]]) == [[0, 1, 2], [2, 3, 4]], "2 x 3, not square"
assert subtract_matrices([[-10**9]], [[10**9]]) == [[-2 * 10**9]]
A = [[5, 6], [7, 8]]
B = [[1, 2], [3, 4]]
C = subtract_matrices(A, B)
assert A == [[5, 6], [7, 8]] and B == [[1, 2], [3, 4]], "A and B are not changed"
C[0][0] = 99
assert C[1][0] == 4, "each row of the result is its own list"
n, m = 400, 500
big_a = [[3 * i + j for j in range(m)] for i in range(n)]
big_b = [[i + j for j in range(m)] for i in range(n)]
assert subtract_matrices(big_a, big_b) == [[2 * i] * m for i in range(n)], "400 x 500: (3i + j) - (i + j) = 2i"''',
    hints=[
        r'''As with addition, the answer at row i, column j uses only the two cells at row i, column j.''',
        r'''Subtraction is not symmetric: `A[i][j] - B[i][j]` and `B[i][j] - A[i][j]` differ in sign. Read the statement for the order.''',
        r'''`[[A[i][j] - B[i][j] for j in range(m)] for i in range(n)]`: one fresh row per `i`, O(n × m).''',
    ],
    solution=r'''def subtract_matrices(A, B):
    n, m = len(A), len(A[0])
    return [[A[i][j] - B[i][j] for j in range(m)] for i in range(n)]''',
    explanation=r'''**The idea.** Like addition, subtraction works cell by cell, so a nested loop over rows and columns builds the answer. Unlike addition, the order matters: A - B is the negative of B - A.

**Complexity.** O(n × m) time and O(n × m) space for the new matrix.

**Where it is used.** Finding what changed between two snapshots of a grid: two frames of a video (motion detection subtracts one frame from the next), two versions of a spreadsheet, this week's stock levels minus last week's.

**Mistakes to avoid.** Computing B - A. Writing into `A`, which changes the caller's data. Building rows that share one list. Swapping n and m in the loops, which only shows on matrices that are not square.'''
),
P(
    slug='matrix-scalar-product', title='Matrix Scalar Product', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Multiply every cell of a matrix by one number, returning a new matrix and leaving the input alone.',
    related=[
        {'slug': 'add-the-matrices', 'why': 'Another cell-by-cell operation.'},
        {'slug': 'matrix-multiplication', 'why': 'Multiplying by a whole matrix: rows times columns, not cell by cell.'},
        {'slug': 'matrix-transpose', 'why': 'A new matrix built from an old one, with a different shape.'},
    ],
    statement=r'''Write `scale_matrix(M, k)`. Return a **new** matrix of the same shape as `M` in which every value is multiplied by the number `k`.

- `M` has `n` rows of `m` whole numbers, with `1 <= n, m <= 500`.
- Values and `k` are between `-10**5` and `10**5`.
- Do not change `M`.

**Examples**

```python
scale_matrix([[1, 2], [3, 4]], 3)
# [[3, 6], [9, 12]]
scale_matrix([[5, -1, 0]], -2)
# [[-10, 2, 0]]
```''',
    starter=r'''def scale_matrix(M, k):
    """A new matrix with every value of M multiplied by k."""
    ...''',
    tests=r'''assert scale_matrix([[1, 2], [3, 4]], 3) == [[3, 6], [9, 12]]
assert scale_matrix([[5, -1, 0]], -2) == [[-10, 2, 0]], "a negative k"
assert scale_matrix([[1, 2], [3, 4]], 1) == [[1, 2], [3, 4]], "k = 1 gives the same values"
assert scale_matrix([[1, 2], [3, 4], [5, 6]], 0) == [[0, 0], [0, 0], [0, 0]], "k = 0: 3 x 2 of zeros"
assert scale_matrix([[7]], 10**5) == [[7 * 10**5]]
assert scale_matrix([[10**5, -10**5]], 10**5) == [[10**10, -10**10]]
M = [[1, 2], [3, 4]]
R = scale_matrix(M, 3)
assert M == [[1, 2], [3, 4]], "M is not changed"
assert R is not M and R[0] is not M[0], "a new matrix with new rows"
Z = scale_matrix([[1, 2], [3, 4]], 0)
Z[0][0] = 5
assert Z[1][0] == 0, "each row of the result is its own list"
n, m = 500, 500
big = [[i * m + j for j in range(m)] for i in range(n)]
assert scale_matrix(big, -3) == [[-3 * (i * m + j) for j in range(m)] for i in range(n)], "250,000 cells"''',
    hints=[
        r'''Every cell of the answer depends on one cell of `M` and on `k`.''',
        r'''Changing `M[i][j] *= k` in place would change the caller's matrix. Build new rows instead.''',
        r'''`[[k * x for x in row] for row in M]`: a new list for every row. O(n × m).''',
    ],
    solution=r'''def scale_matrix(M, k):
    return [[k * x for x in row] for row in M]   # new rows, M untouched''',
    explanation=r'''**The idea.** Multiplying a matrix by a number (a **scalar**) multiplies every cell by it. Walk the rows and, for each, build a new row of scaled values; the shape stays the same.

**Complexity.** O(n × m) time and space.

**Where it is used.** Changing units (prices in cents to prices in rupees, metres to centimetres), adjusting the brightness of an image, and the learning-rate step of training a model, which scales a whole matrix of gradients by one small number.

**Mistakes to avoid.** Scaling `M` in place, which changes data the caller may still need. Returning `M` itself, or rows of `M`, instead of new lists. Building the answer with `[[0] * m] * n`.'''
),
P(
    slug='are-matrices-same', title='Are Matrices Same?', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Decide whether two matrices are identical, checking the shapes before comparing cells.',
    related=[
        {'slug': 'add-the-matrices', 'why': 'Another cell-by-cell walk over two matrices.'},
        {'slug': 'is-it-identity-matrix', 'why': 'Comparing a matrix with one known pattern.'},
        {'slug': 'matrix-subtraction', 'why': 'Two matrices are the same when their difference is all zeros.'},
    ],
    statement=r'''Write `same_matrix(A, B)`. Return `True` if `A` and `B` have the same shape and the same value in every cell, and `False` otherwise.

- `A` and `B` each have between 1 and 500 rows; all the rows of one matrix have the same length, between 1 and 500.
- The two matrices can have **different** shapes.
- Values are whole numbers between `-10**9` and `10**9`.

**Examples**

```python
same_matrix([[1, 2], [3, 4]],
            [[1, 2], [3, 4]])    # True
same_matrix([[1, 2], [3, 4]],
            [[1, 2], [3, 5]])    # False
same_matrix([[1, 2], [3, 4]],
            [[1, 2]])            # False
```''',
    starter=r'''def same_matrix(A, B):
    """True if A and B have the same shape and the same values."""
    ...''',
    tests=r'''assert same_matrix([[1, 2], [3, 4]], [[1, 2], [3, 4]]) is True
assert same_matrix([[1, 2], [3, 4]], [[1, 2], [3, 5]]) is False, "the last cell differs"
assert same_matrix([[1, 2], [3, 4]], [[1, 2]]) is False, "fewer rows"
assert same_matrix([[1, 2]], [[1, 2], [3, 4]]) is False, "more rows"
assert same_matrix([[1, 2, 3]], [[1, 2]]) is False, "shorter rows"
assert same_matrix([[1, 2]], [[1, 2, 3]]) is False, "longer rows"
assert same_matrix([[9, 2], [3, 4]], [[1, 2], [3, 4]]) is False, "the first cell differs"
assert same_matrix([[1, 2], [3, 4]], [[1, 3], [2, 4]]) is False, "the transpose is not the same"
assert same_matrix([[1, 2, 3, 4]], [[1, 2], [3, 4]]) is False, "same values, different shape"
assert same_matrix([[0]], [[0]]) is True
assert same_matrix([[-5, 10**9]], [[-5, 10**9]]) is True
A = [[1, 2], [3, 4]]
same_matrix(A, [[1, 2], [3, 4]])
assert A == [[1, 2], [3, 4]]
n = 500
big = [[i * n + j for j in range(n)] for i in range(n)]
copy = [row[:] for row in big]
assert same_matrix(big, copy) is True, "250,000 equal cells"
copy[n - 1][n - 1] += 1
assert same_matrix(big, copy) is False, "only the very last cell differs"''',
    hints=[
        r'''Two matrices can only be the same if they have the same number of rows and every row has the same length.''',
        r'''`zip` stops at the shorter of its inputs, so comparing pairs from `zip(A, B)` alone says nothing about rows or cells that one matrix has and the other does not.''',
        r'''Check the row counts, then for each pair of rows check the lengths and every cell. Return `False` at the first difference. O(n × m).''',
    ],
    solution=r'''def same_matrix(A, B):
    if len(A) != len(B):              # different number of rows
        return False
    for row_a, row_b in zip(A, B):
        if len(row_a) != len(row_b):  # different row length
            return False
        for x, y in zip(row_a, row_b):
            if x != y:
                return False
    return True''',
    explanation=r'''**The idea.** Equal matrices have the same shape and the same value in every cell. Check the shape first, then walk the cells and stop at the first difference. In Python, `A == B` on lists of lists does exactly this; in most other languages (and with NumPy arrays) you compare shapes and cells yourself, so it is worth knowing what the comparison has to do.

**Complexity.** O(n × m) time in the worst case (equal matrices, or a difference in the last cell), O(1) extra space. A difference found early stops the walk early.

**Where it is used.** Tests that compare an expected grid with an actual one, detecting whether a game board or a spreadsheet changed, and checking that a transformation (such as four quarter-turn rotations) gives the original back.

**Mistakes to avoid.** Comparing only the pairs that `zip` produces: `zip` silently drops the extra rows or cells of the larger matrix, so `[[1, 2]]` would look equal to `[[1, 2], [3, 4]]`. Comparing only the total of all the values, or the values in reading order, which ignores the shape.'''
),
P(
    slug='row-sum', title='Row Sum', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Return the sum of every row of a matrix, as a list with one total per row.',
    related=[
        {'slug': 'column-sum', 'why': 'The same totals, down the columns instead.'},
        {'slug': 'main-diagonal-sum', 'why': 'A total along a diagonal.'},
        {'slug': 'add-the-matrices', 'why': 'Walking every cell of a matrix.'},
    ],
    statement=r'''Write `row_sums(M)`. `M` has `n` rows of `m` numbers each. Return a list of `n` numbers: the sum of row 0, the sum of row 1, and so on.

- `1 <= n, m <= 1000`, and each value is between `-10**9` and `10**9`.

**Examples**

```python
row_sums([[1, 2, 3, 4],
          [5, 6, 7, 8],
          [9, 2, 3, 4]])
# [10, 26, 18]
row_sums([[5], [-3]])    # [5, -3]
```''',
    starter=r'''def row_sums(M):
    """The sum of each row of M, in row order."""
    ...''',
    tests=r'''assert row_sums([[1, 2, 3, 4], [5, 6, 7, 8], [9, 2, 3, 4]]) == [10, 26, 18]
assert row_sums([[5], [-3]]) == [5, -3], "one column"
assert row_sums([[1, 2, 3]]) == [6], "one row"
assert row_sums([[7]]) == [7]
assert row_sums([[1, -1], [-2, 2], [3, 3]]) == [0, 0, 6], "3 x 2, not square"
assert row_sums([[10**9] * 4]) == [4 * 10**9]
M = [[1, 2], [3, 4]]
row_sums(M)
assert M == [[1, 2], [3, 4]]
n, m = 1000, 800
big = [[i] * m for i in range(n)]
assert row_sums(big) == [800 * i for i in range(n)], "1000 x 800: row i holds 800 copies of i"''',
    hints=[
        r'''Each row is a list, and the answer for a row only needs that row.''',
        r'''Walk the rows in order and add up each one.''',
        r'''`[sum(row) for row in M]`, or two loops with a running total per row. O(n × m).''',
    ],
    solution=r'''def row_sums(M):
    out = []
    for row in M:
        total = 0
        for x in row:
            total += x
        out.append(total)
    return out''',
    explanation=r'''**The idea.** A row is stored as one list, so its total is a walk along that list. Do it for every row, in order. Python's `[sum(row) for row in M]` is the same walk written in one line.

**Complexity.** O(n × m) time, every cell read once, and O(n) space for the answer.

**Where it is used.** The "Total" column at the right of a spreadsheet, the marks of each student across subjects, the units each store sold over a week, the out-degree of each node in an adjacency matrix.

**Mistakes to avoid.** Starting each row's total from the previous row's total (forgetting to reset it), which gives running totals instead. Returning one grand total instead of a list. Assuming the matrix is square.'''
),
P(
    slug='column-sum', title='Column Sum', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Return the sum of every column of a matrix that need not be square, in one pass over its rows.',
    related=[
        {'slug': 'row-sum', 'why': 'The same totals along the rows.'},
        {'slug': 'matrix-transpose', 'why': 'The columns of M are the rows of its transpose.'},
        {'slug': 'minor-diagonal-sum', 'why': 'A total along the other diagonal.'},
    ],
    statement=r'''Write `column_sums(M)`. `M` has `n` rows of `m` numbers each. Return a list of `m` numbers: the sum of column 0, the sum of column 1, and so on.

- `1 <= n, m <= 1000`, and each value is between `-10**9` and `10**9`.
- `M` does not have to be square: the answer has one value per **column**.

**Examples**

```python
column_sums([[1, 2, 3, 4],
             [5, 6, 7, 8],
             [9, 2, 3, 4]])
# [15, 10, 13, 16]
column_sums([[5], [-3]])    # [2]
```''',
    starter=r'''def column_sums(M):
    """The sum of each column of M, in column order."""
    ...''',
    tests=r'''assert column_sums([[1, 2, 3, 4], [5, 6, 7, 8], [9, 2, 3, 4]]) == [15, 10, 13, 16]
assert column_sums([[5], [-3]]) == [2], "one column"
assert column_sums([[1, 2, 3]]) == [1, 2, 3], "one row: each column holds one value"
assert column_sums([[7]]) == [7]
assert column_sums([[1, 2], [3, 4], [5, 6]]) == [9, 12], "3 x 2: two columns, three rows"
assert column_sums([[1, 2, 3], [4, 5, 6]]) == [5, 7, 9], "2 x 3: three columns"
assert column_sums([[10**9, -1]] * 3) == [3 * 10**9, -3]
M = [[1, 2], [3, 4]]
column_sums(M)
assert M == [[1, 2], [3, 4]]
n, m = 800, 1000
big = [list(range(m)) for _ in range(n)]
assert column_sums(big) == [800 * j for j in range(m)], "800 x 1000: column j holds 800 copies of j"''',
    hints=[
        r'''The answer has `m` values (one per column), and column `j` is `M[0][j], M[1][j], ..., M[n - 1][j]`.''',
        r'''Start with a list of `m` zeros and walk the rows in order; each cell `M[i][j]` adds to total number `j`.''',
        r'''Walking row by row reads the cells in the order they are stored, and needs one pass. O(n × m).''',
    ],
    solution=r'''def column_sums(M):
    n, m = len(M), len(M[0])
    totals = [0] * m                  # one total per column
    for i in range(n):
        for j in range(m):
            totals[j] += M[i][j]
    return totals''',
    explanation=r'''**The idea.** Keep one running total per column, then walk the matrix row by row: every cell `M[i][j]` adds to total `j`. This reads the cells in the order the rows are stored and finishes all the columns in one pass. Python's `[sum(col) for col in zip(*M)]` does the same by turning the columns into tuples first.

**Complexity.** O(n × m) time and O(m) space for the totals.

**Where it is used.** The "Total" row at the bottom of a spreadsheet, the units sold on each day across all stores, the in-degree of each node in an adjacency matrix, the per-feature sums when normalising a data table.

**Mistakes to avoid.** Making the answer `n` long instead of `m` long, or looping `j` over `range(n)`: both pass on square matrices and fail on the others. Reading `M[j][i]` instead of `M[i][j]`. Adding up the rows instead.'''
),
P(
    slug='main-diagonal-sum', title='Main Diagonal Sum', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Add up the main diagonal of a square matrix, the cells where the row equals the column, with one loop.',
    related=[
        {'slug': 'minor-diagonal-sum', 'why': 'The other long diagonal: i + j = n - 1.'},
        {'slug': 'is-it-identity-matrix', 'why': 'A matrix defined by its main diagonal.'},
        {'slug': 'lower-triangular-matrix', 'why': 'Everything above the main diagonal is zero.'},
    ],
    statement=r'''Write `main_diagonal_sum(M)`. `M` is a square matrix with `n` rows of `n` numbers. Return the sum of its **main diagonal**: the cells `M[i][i]`, from the top-left corner to the bottom-right corner.

- `1 <= n <= 1000`, and each value is between `-10**9` and `10**9`.

**Examples**

```python
main_diagonal_sum([[1, 2, 3],
                   [4, 5, 6],
                   [7, 8, 9]])    # 15
main_diagonal_sum([[2, 7],
                   [-3, 4]])      # 6
```

In the first example the diagonal is 1, 5 and 9.''',
    starter=r'''def main_diagonal_sum(M):
    """The sum of M[i][i], top-left to bottom-right."""
    ...''',
    tests=r'''assert main_diagonal_sum([[1, 2, 3], [4, 5, 6], [7, 8, 9]]) == 15
assert main_diagonal_sum([[2, 7], [-3, 4]]) == 6
assert main_diagonal_sum([[5]]) == 5, "a 1 x 1 matrix"
assert main_diagonal_sum([[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16]]) == 34, "1 + 6 + 11 + 16"
assert main_diagonal_sum([[0, 9, 9], [9, 0, 9], [9, 9, 0]]) == 0, "everything off the diagonal is ignored"
assert main_diagonal_sum([[-1, 0], [0, -1]]) == -2
assert main_diagonal_sum([[10**9, 1], [1, 10**9]]) == 2 * 10**9
M = [[1, 2], [3, 4]]
main_diagonal_sum(M)
assert M == [[1, 2], [3, 4]]
n = 1000
big = [[i if i == j else -7 for j in range(n)] for i in range(n)]
assert main_diagonal_sum(big) == n * (n - 1) // 2, "1000 x 1000: 0 + 1 + ... + 999"''',
    hints=[
        r'''On the main diagonal the row number equals the column number: the cells are `M[0][0], M[1][1], ..., M[n - 1][n - 1]`.''',
        r'''You do not need two loops and an `if i == j`: one loop over `i` reads `M[i][i]` directly.''',
        r'''`sum(M[i][i] for i in range(n))`: O(n) time, instead of O(n²) for checking every cell.''',
    ],
    solution=r'''def main_diagonal_sum(M):
    total = 0
    for i in range(len(M)):           # one loop: the cell is M[i][i]
        total += M[i][i]
    return total''',
    explanation=r'''**The idea.** The main diagonal is the set of cells whose row and column numbers are equal. Instead of visiting all n² cells and testing `i == j`, loop once over i and read `M[i][i]` directly.

**Complexity.** O(n) time and O(1) space. The two-loop version with an `if` is O(n²): correct, but it reads a million cells to use a thousand.

**Where it is used.** The **trace** of a matrix (the sum of its main diagonal) appears in linear algebra and statistics; in a confusion matrix of a classifier, the diagonal holds the correct predictions, so the diagonal sum divided by the total is the accuracy; in a tournament table, the diagonal is each team against itself.

**Mistakes to avoid.** Reading `M[i][n - 1 - i]`, which is the other diagonal. Summing a row or a column instead. Using two nested loops and adding every cell.'''
),
P(
    slug='minor-diagonal-sum', title='Minor Diagonal Sum', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Add up the minor (anti) diagonal of a square matrix, from the top-right corner to the bottom-left one.',
    related=[
        {'slug': 'main-diagonal-sum', 'why': 'The other long diagonal: i = j.'},
        {'slug': 'anti-diagonals', 'why': 'Every anti-diagonal of a matrix, grouped by i + j.'},
        {'slug': 'row-sum', 'why': 'Another total over one line of a matrix.'},
    ],
    statement=r'''Write `minor_diagonal_sum(M)`. `M` is a square matrix with `n` rows of `n` numbers. Return the sum of its **minor diagonal** (also called the anti-diagonal): the cells from the top-right corner to the bottom-left corner, `M[0][n - 1], M[1][n - 2], ..., M[n - 1][0]`.

- `1 <= n <= 1000`, and each value is between `-10**9` and `10**9`.

**Examples**

```python
minor_diagonal_sum([[1, 2, 3],
                    [4, 5, 6],
                    [7, 8, 9]])    # 15
minor_diagonal_sum([[2, 7],
                    [-3, 4]])      # 4
```

In the first example the minor diagonal is 3, 5 and 7. In the second it is 7 and -3.''',
    starter=r'''def minor_diagonal_sum(M):
    """The sum of the diagonal from top-right to bottom-left."""
    ...''',
    tests=r'''assert minor_diagonal_sum([[1, 2, 3], [4, 5, 6], [7, 8, 9]]) == 15
assert minor_diagonal_sum([[2, 7], [-3, 4]]) == 4, "7 + -3"
assert minor_diagonal_sum([[5]]) == 5, "a 1 x 1 matrix"
assert minor_diagonal_sum([[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16]]) == 34, "4 + 7 + 10 + 13"
assert minor_diagonal_sum([[9, 0, 1], [0, 2, 0], [3, 0, 9]]) == 6, "1 + 2 + 3; the main diagonal is ignored"
assert minor_diagonal_sum([[1, 2], [3, 4]]) == 5
assert minor_diagonal_sum([[0, 10**9], [10**9, 0]]) == 2 * 10**9
M = [[1, 2], [3, 4]]
minor_diagonal_sum(M)
assert M == [[1, 2], [3, 4]]
n = 1000
big = [[j if i + j == n - 1 else -7 for j in range(n)] for i in range(n)]
assert minor_diagonal_sum(big) == n * (n - 1) // 2, "1000 x 1000: 999 + 998 + ... + 0"''',
    hints=[
        r'''On the minor diagonal, the row and the column always add up to the same number. Which one? Look at the top-right corner, row 0 and column n - 1.''',
        r'''Every cell has `i + j = n - 1`, so in row `i` the cell is in column `n - 1 - i`.''',
        r'''`sum(M[i][n - 1 - i] for i in range(n))`: one loop, O(n).''',
    ],
    solution=r'''def minor_diagonal_sum(M):
    n = len(M)
    total = 0
    for i in range(n):
        total += M[i][n - 1 - i]      # i + j == n - 1 on this diagonal
    return total''',
    explanation=r'''**The idea.** On the minor diagonal the row and the column always add up to n - 1: row 0 meets column n - 1, row 1 meets column n - 2, and so on. So in row i the cell is `M[i][n - 1 - i]`, and one loop over the rows visits the whole diagonal.

**Complexity.** O(n) time and O(1) space.

**Where it is used.** Checking a win on the second diagonal of a tic-tac-toe or a Connect Four board, magic squares (both diagonals must add up to the same number as every row), and any grid walk from top-right to bottom-left.

**Mistakes to avoid.** `M[i][n - i]`, off by one: it reads past the end of row 0. `M[i][i]`, the main diagonal. When adding **both** diagonals of a matrix with an odd n, the centre cell belongs to both and must be counted once; this problem asks for one diagonal only.'''
),
P(
    slug='matrix-transpose', title='Matrix Transpose', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Turn the rows of a matrix into columns: an n x m matrix becomes an m x n one.',
    related=[
        {'slug': 'column-sum', 'why': 'The columns of M are the rows of its transpose.'},
        {'slug': 'anti-diagonals', 'why': 'Another way to read a matrix in a new order.'},
        {'slug': 'matrix-multiplication', 'why': 'Multiplying uses rows of one matrix and columns of the other.'},
        {'slug': 'spiral-matrix', 'why': 'Reading a matrix ring by ring.'},
    ],
    statement=r'''Write `transpose(M)`. `M` has `n` rows of `m` values. Return its **transpose**: a new matrix with `m` rows of `n` values, where the value at row `j`, column `i` is `M[i][j]`. Row 0 of `M` becomes column 0 of the answer, and so on.

- `1 <= n, m <= 500`, and each value is between `-10**9` and `10**9`.
- Do not change `M`.

**Examples**

```python
transpose([[1, 2, 3],
           [4, 5, 6]])
# [[1, 4], [2, 5], [3, 6]]
transpose([[1, 2], [3, 4]])
# [[1, 3], [2, 4]]
```''',
    starter=r'''def transpose(M):
    """A new matrix whose rows are the columns of M."""
    ...''',
    tests=r'''assert transpose([[1, 2, 3], [4, 5, 6]]) == [[1, 4], [2, 5], [3, 6]], "2 x 3 becomes 3 x 2"
assert transpose([[1, 2], [3, 4]]) == [[1, 3], [2, 4]]
assert transpose([[1, 2, 3]]) == [[1], [2], [3]], "a row becomes a column"
assert transpose([[1], [2], [3]]) == [[1, 2, 3]], "a column becomes a row"
assert transpose([[7]]) == [[7]]
assert transpose([[1, 2], [3, 4], [5, 6]]) == [[1, 3, 5], [2, 4, 6]], "3 x 2 becomes 2 x 3"
assert transpose([[1, 2, 3], [4, 5, 6], [7, 8, 9]]) == [[1, 4, 7], [2, 5, 8], [3, 6, 9]]
M = [[1, 2, 3], [4, 5, 6]]
T = transpose(M)
assert M == [[1, 2, 3], [4, 5, 6]], "M is not changed"
assert transpose(T) == M, "transposing twice gives M back"
n, m = 300, 500
big = [[i * m + j for j in range(m)] for i in range(n)]
want = [[i * m + j for i in range(n)] for j in range(m)]
assert transpose(big) == want, "300 x 500 becomes 500 x 300"''',
    hints=[
        r'''The answer has `m` rows (one per column of `M`), each with `n` values (one per row of `M`).''',
        r'''Row `j` of the answer is column `j` of `M`: `M[0][j], M[1][j], ..., M[n - 1][j]`.''',
        r'''`[[M[i][j] for i in range(n)] for j in range(m)]` builds it in O(n × m). Swapping in place only works for square matrices.''',
    ],
    solution=r'''def transpose(M):
    n, m = len(M), len(M[0])
    # row j of the answer is column j of M
    return [[M[i][j] for i in range(n)] for j in range(m)]''',
    explanation=r'''**The idea.** The transpose mirrors the matrix across its main diagonal: the cell at (i, j) moves to (j, i). Row j of the answer is therefore column j of M, so build `m` new rows, each reading down one column. Python can also write it as `[list(col) for col in zip(*M)]`.

**Complexity.** O(n × m) time and space. A square matrix can be transposed in place by swapping `M[i][j]` with `M[j][i]` for the cells above the diagonal only (j > i); swapping every pair swaps each one twice and changes nothing.

**Where it is used.** Turning a table's rows into columns (pivoting a spreadsheet, "rows are students" into "rows are subjects"), as the first step of rotating an image by 90 degrees, and constantly in linear algebra and machine learning, where the transpose of a matrix of weights or data appears in almost every formula.

**Mistakes to avoid.** Building an n x m answer instead of m x n. Looping with the wrong bounds, which only fails on matrices that are not square. Transposing in place by swapping every pair, which undoes itself. Changing M.'''
),
P(
    slug='anti-diagonals', title='Anti Diagonals', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Group every cell of an n x m matrix by i + j to list its anti-diagonals, each read from top-right to bottom-left.',
    related=[
        {'slug': 'minor-diagonal-sum', 'why': 'The longest anti-diagonal of a square matrix.'},
        {'slug': 'matrix-transpose', 'why': 'Another way to read a matrix in a new order.'},
        {'slug': 'spiral-matrix', 'why': 'Reading a matrix ring by ring.'},
    ],
    statement=r'''Write `anti_diagonals(M)`. `M` has `n` rows of `m` values. An **anti-diagonal** is a set of cells with the same `i + j`: it runs from up and to the right, down and to the left. Return a list of all the anti-diagonals, in order of `i + j` (0, 1, 2, ...). List each one from its top cell to its bottom cell (smallest `i` first).

- `1 <= n, m <= 300`.
- An `n x m` matrix has `n + m - 1` anti-diagonals.

**Examples**

```python
anti_diagonals([[1, 2, 3],
                [4, 5, 6],
                [7, 8, 9]])
# [[1], [2, 4], [3, 5, 7], [6, 8], [9]]
anti_diagonals([[1, 2, 3],
                [4, 5, 6]])
# [[1], [2, 4], [3, 5], [6]]
```''',
    starter=r'''def anti_diagonals(M):
    """Cells grouped by i + j, each group read top to bottom."""
    ...''',
    tests=r'''assert anti_diagonals([[1, 2, 3], [4, 5, 6], [7, 8, 9]]) == [[1], [2, 4], [3, 5, 7], [6, 8], [9]]
assert anti_diagonals([[1, 2, 3], [4, 5, 6]]) == [[1], [2, 4], [3, 5], [6]], "2 x 3: wider than tall"
assert anti_diagonals([[1, 2], [3, 4], [5, 6]]) == [[1], [2, 3], [4, 5], [6]], "3 x 2: taller than wide"
assert anti_diagonals([[1, 2, 3, 4]]) == [[1], [2], [3], [4]], "one row"
assert anti_diagonals([[1], [2], [3]]) == [[1], [2], [3]], "one column"
assert anti_diagonals([[5]]) == [[5]]
assert anti_diagonals([[1, 2], [3, 4]]) == [[1], [2, 3], [4]]
assert anti_diagonals([[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16]]) == [[1], [2, 5], [3, 6, 9], [4, 7, 10, 13], [8, 11, 14], [12, 15], [16]]
M = [[1, 2], [3, 4]]
anti_diagonals(M)
assert M == [[1, 2], [3, 4]]
n, m = 300, 200
big = [[(i, j) for j in range(m)] for i in range(n)]
got = anti_diagonals(big)
assert len(got) == n + m - 1, "n + m - 1 anti-diagonals"
assert all(len(d) == min(s + 1, n, m, n + m - 1 - s) for s, d in enumerate(got)), "the right length for each"
assert all(i + j == s for s, d in enumerate(got) for i, j in d), "every cell on its own i + j"
assert all(d == sorted(d) for d in got), "each read top to bottom"''',
    hints=[
        r'''Every cell of one anti-diagonal has the same value of `i + j`, from 0 at the top-left corner to `n + m - 2` at the bottom-right.''',
        r'''Make `n + m - 1` empty lists and walk the matrix row by row: cell `(i, j)` goes into list `i + j`. Rows are visited top to bottom, so each list fills from its top cell down.''',
        r'''That is one pass, O(n × m). Scanning the whole matrix once per anti-diagonal also works but costs O((n + m) × n × m).''',
    ],
    solution=r'''def anti_diagonals(M):
    n, m = len(M), len(M[0])
    out = [[] for _ in range(n + m - 1)]  # one list per value of i + j
    for i in range(n):                   # top to bottom
        for j in range(m):
            out[i + j].append(M[i][j])
    return out''',
    explanation=r'''**The idea.** Moving one step up and to the right (or down and to the left) keeps `i + j` the same, so each anti-diagonal is exactly the set of cells with one value of `i + j`, from 0 to n + m - 2. Make one empty list per value, walk the matrix row by row, and drop each cell into list `i + j`. Rows are walked from the top, so every list comes out from its top cell to its bottom cell without any sorting. The same trick with `i - j` (shifted by m - 1 so it starts at 0) groups the ordinary diagonals.

**Complexity.** O(n × m) time and space: one pass, one append per cell.

**Where it is used.** Checking every diagonal line on a game board (Connect Four, Gomoku, the n-queens puzzle, where two queens attack each other when they share an `i + j` or an `i - j`), dynamic programming tables that are filled diagonal by diagonal, and the zigzag order in which JPEG reads the 8 x 8 blocks of an image.

**Mistakes to avoid.** Assuming a square matrix: an n x m matrix has n + m - 1 anti-diagonals, not 2n - 1. Reading a diagonal from the bottom up. Walking only along the top row and the right column with index arithmetic and getting the edges wrong; grouping by `i + j` has no edges to get wrong.'''
),
P(
    slug='matrix-multiplication', title='Matrix Multiplication', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Multiply an n x m matrix by an m x p one: every cell of the answer is a row of A times a column of B.',
    related=[
        {'slug': 'sparse-matrix-product', 'why': 'The same product when most values are zero, fast enough for an online assessment.'},
        {'slug': 'is-it-identity-matrix', 'why': 'The matrix that changes nothing when you multiply by it.'},
        {'slug': 'matrix-transpose', 'why': 'Columns of B are rows of its transpose.'},
        {'slug': 'matrix-scalar-product', 'why': 'Multiplying by one number instead of a matrix.'},
    ],
    statement=r'''Write `multiply(A, B)`. `A` has `n` rows of `m` numbers and `B` has `m` rows of `p` numbers. Return their product `C = A x B`, with `n` rows of `p` numbers, where

`C[i][j] = A[i][0] * B[0][j] + A[i][1] * B[1][j] + ... + A[i][m - 1] * B[m - 1][j]`

that is, row `i` of `A` times column `j` of `B`, value by value, added up.

- `1 <= n, m, p <= 80`, and each value is between `-1000` and `1000`.
- The number of columns of `A` always equals the number of rows of `B`.
- Do not change `A` or `B`.

**Examples**

```python
multiply([[1, 2, 0],
          [0, 3, 1]],
         [[4, 1],
          [2, 0],
          [5, 6]])
# [[8, 1], [11, 6]]
```

`C[0][0]` is 1 x 4 + 2 x 2 + 0 x 5 = 8.''',
    starter=r'''def multiply(A, B):
    """The matrix product A x B (n x m times m x p gives n x p)."""
    ...''',
    tests=r'''assert multiply([[1, 2, 0], [0, 3, 1]], [[4, 1], [2, 0], [5, 6]]) == [[8, 1], [11, 6]]
assert multiply([[4, 1], [2, 0], [5, 6]], [[1, 2, 0], [0, 3, 1]]) == [[4, 11, 1], [2, 4, 0], [5, 28, 6]], "B x A is 3 x 3"
assert multiply([[1, 2], [3, 4]], [[5, 6], [7, 8]]) == [[19, 22], [43, 50]]
assert multiply([[5, 6], [7, 8]], [[1, 2], [3, 4]]) == [[23, 34], [31, 46]], "A x B and B x A differ"
assert multiply([[1, 2, 3]], [[4], [5], [6]]) == [[32]], "a row times a column: one number"
assert multiply([[4], [5], [6]], [[1, 2, 3]]) == [[4, 8, 12], [5, 10, 15], [6, 12, 18]], "a column times a row: 3 x 3"
assert multiply([[2, -1], [0, 3]], [[1, 0], [0, 1]]) == [[2, -1], [0, 3]], "times the identity"
assert multiply([[7]], [[-6]]) == [[-42]]
assert multiply([[1, 1]], [[1, 2, 3], [4, 5, 6]]) == [[5, 7, 9]], "1 x 2 times 2 x 3"
A = [[1, 2], [3, 4]]
B = [[5, 6], [7, 8]]
C = multiply(A, B)
assert A == [[1, 2], [3, 4]] and B == [[5, 6], [7, 8]], "A and B are not changed"
C[0][0] = 0
assert C[1][0] == 43, "each row of the result is its own list"
n, m, p = 80, 70, 60
big_a = [[i] * m for i in range(n)]
big_b = [list(range(p)) for _ in range(m)]
assert multiply(big_a, big_b) == [[m * i * j for j in range(p)] for i in range(n)], "80 x 70 times 70 x 60: C[i][j] = 70ij"''',
    hints=[
        r'''The answer has `n` rows (like `A`) and `p` columns (like `B`). Start from an `n x p` matrix of zeros, with a new list for every row.''',
        r'''`C[i][j]` needs row `i` of `A` and column `j` of `B`: a third loop over `k` from 0 to `m - 1` adds `A[i][k] * B[k][j]`.''',
        r'''Three nested loops, O(n × m × p). Ordering them `i`, `k`, `j` reads both `A` and `B` along their rows, which is the order they are stored in.''',
    ],
    solution=r'''def multiply(A, B):
    n, m, p = len(A), len(B), len(B[0])
    C = [[0] * p for _ in range(n)]  # n x p, a new list per row
    for i in range(n):
        for k in range(m):
            a = A[i][k]
            for j in range(p):
                C[i][j] += a * B[k][j]   # row i of A times column j of B
    return C''',
    explanation=r'''**The idea.** Each cell of the product is a **dot product**: walk along row i of A and down column j of B at the same pace, multiply the pairs and add them up. The shapes must fit (A's columns = B's rows = m), and the answer takes A's rows and B's columns: n x m times m x p gives n x p. Three nested loops do it. In the order i, k, j, the innermost loop reads `B[k][...]` and writes `C[i][...]` along their rows, which is the order rows are stored in and the friendliest order for the cache.

**Complexity.** O(n × m × p) time: for two n x n matrices, n³ multiplications (512,000 for n = 80, a billion for n = 1000). O(n × p) space for the answer. Faster algorithms exist (Strassen's is about O(n^2.81)), and real libraries use blocked, vectorised code on CPUs and GPUs.

**Where it is used.** Every layer of a neural network multiplies a matrix of inputs by a matrix of weights; 3D graphics rotate, scale and move every vertex with a 4 x 4 matrix; paths of length k in a graph come from the k-th power of its adjacency matrix; Markov chains and page-rank multiply by a transition matrix.

**Mistakes to avoid.** Multiplying cell by cell (`A[i][j] * B[i][j]`), which is a different operation. Building C as n x m or m x p. Using `[[0] * p] * n`, which shares one row. Assuming A x B equals B x A: matrix multiplication is not commutative, and the two products need not even have the same shape.'''
),
P(
    slug='sparse-matrix-product', title='Sparse Matrix Product', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Multiply two 500 x 500 matrices whose rows are almost all zeros, by skipping the zeros instead of doing 125 million multiplications (online assessment).',
    related=[
        {'slug': 'matrix-multiplication', 'why': 'The same product, with three plain loops.'},
        {'slug': 'matrix-transpose', 'why': 'Another rearrangement of the same cells.'},
        {'slug': 'is-it-identity-matrix', 'why': 'The sparsest useful matrix: ones on the diagonal.'},
    ],
    statement=r'''Write `sparse_product(A, B)`. `A` has `n` rows of `m` whole numbers and `B` has `m` rows of `p` whole numbers. Return the product `C = A x B` (`n` rows of `p` numbers), where `C[i][j]` is the sum of `A[i][k] * B[k][j]` over all `k`.

- `1 <= n, m, p <= 500`, and each value is between `-1000` and `1000`.
- `A` is **sparse**: each row of `A` has at most 5 values that are not 0. `B` can be dense.
- Do not change `A` or `B`.
- An online-assessment problem: the large tests multiply 500 x 500 matrices. Three plain loops do 125 million multiplications, almost all by zero, and run out of time.

**Examples**

```python
sparse_product([[1, 0, 0],
                [0, 0, 2]],
               [[1, 2],
                [3, 4],
                [5, 6]])
# [[1, 2], [10, 12]]
```

Row 0 of `A` only picks up row 0 of `B`; row 1 picks up 2 times row 2 of `B`.''',
    starter=r'''def sparse_product(A, B):
    """A x B, where every row of A is almost all zeros."""
    ...''',
    tests=r'''assert sparse_product([[1, 0, 0], [0, 0, 2]], [[1, 2], [3, 4], [5, 6]]) == [[1, 2], [10, 12]]
assert sparse_product([[0, 0], [0, 0]], [[1, 2], [3, 4]]) == [[0, 0], [0, 0]], "A is all zeros"
assert sparse_product([[1, 2], [3, 4]], [[5, 6], [7, 8]]) == [[19, 22], [43, 50]], "a dense A still works"
assert sparse_product([[0, -3, 0]], [[9, 9], [1, -2], [9, 9]]) == [[-3, 6]], "a negative value"
assert sparse_product([[2]], [[0]]) == [[0]]
assert sparse_product([[0, 1], [1, 0]], [[1, 2, 3], [4, 5, 6]]) == [[4, 5, 6], [1, 2, 3]], "a permutation swaps the rows of B"
assert sparse_product([[1, 0, 0, 1]], [[1], [0], [0], [1]]) == [[2]]
A = [[1, 0], [0, 2]]
B = [[5, 6], [7, 8]]
C = sparse_product(A, B)
assert A == [[1, 0], [0, 2]] and B == [[5, 6], [7, 8]], "A and B are not changed"
C[0][0] = 0
assert C[1][0] == 14, "each row of the result is its own list"
n = m = p = 500
eye = [[1 if i == k else 0 for k in range(m)] for i in range(n)]
dense = [[(k * j) % 7 - 3 for j in range(p)] for k in range(m)]
assert sparse_product(eye, dense) == dense, "500 x 500: the identity times a dense matrix gives it back"
A = [[0] * m for _ in range(n)]
for i in range(n):
    A[i][(7 * i) % m] = 2
    A[i][(7 * i + 1) % m] = -1
B = [[0] * p for _ in range(m)]
for k in range(m):
    B[k][(3 * k) % p] = 5
want = [[0] * p for _ in range(n)]
for i in range(n):
    want[i][(3 * ((7 * i) % m)) % p] += 2 * 5
    want[i][(3 * ((7 * i + 1) % m)) % p] += -1 * 5
assert sparse_product(A, B) == want, "500 x 500: two values per row of A, one per row of B"''',
    hints=[
        r'''In the plain product, every `A[i][k]` is multiplied by every value in row `k` of `B`. When `A[i][k]` is 0, that whole row of work adds nothing.''',
        r'''Order the loops `i`, `k`, `j`. For each `(i, k)`, look at `A[i][k]` first, and skip the loop over `j` when it is 0.''',
        r'''Then the cost is about `n × m` for the checks plus `(number of nonzero values in A) × p` for the real work: about 250,000 + 1,250,000 steps here, instead of 125 million.''',
    ],
    solution=r'''def sparse_product(A, B):
    n, m, p = len(A), len(B), len(B[0])
    C = [[0] * p for _ in range(n)]
    for i in range(n):
        row_a, row_c = A[i], C[i]
        for k in range(m):
            a = row_a[k]
            if a == 0:                # adds nothing: skip row k of B
                continue
            row_b = B[k]
            for j in range(p):
                row_c[j] += a * row_b[j]
    return C''',
    explanation=r'''**The idea.** Write the product with the loops in the order i, k, j. Then the work for one pair (i, k) is "add `A[i][k]` times row k of B to row i of C". If `A[i][k]` is 0, that whole row of additions changes nothing, so check it first and skip it. With at most 5 nonzero values per row of A, each row of C needs at most 5 rows of B. Skipping zeros of B inside the innermost loop does not help: the loop still runs n × m × p times.

**Complexity.** O(n × m) to look at every value of A, plus O(z × p) for the real work, where z is the number of nonzero values in A (at most 5n). For 500 x 500 matrices: about 2.5 × 10⁵ + 1.25 × 10⁶ steps, against 1.25 × 10⁸ for the plain triple loop. Real sparse libraries go further and store only the nonzero values with their positions (formats such as CSR, compressed sparse row), so they never even look at the zeros.

**Where it is used.** Most large matrices in practice are sparse: the links between web pages, who-follows-whom in a social network, user-item ratings in a recommender (each user rates a handful of millions of items), word counts per document in search engines, and the equations of physics simulations. SciPy's `scipy.sparse` and the sparse kernels of machine learning libraries exist for exactly this.

**Mistakes to avoid.** Keeping the loop order i, j, k: then `A[i][k]` changes in the innermost loop and there is no whole row of work to skip. Testing `B[k][j] == 0` instead, which still runs the full n × m × p loop. Building C with shared rows. Changing A or B.'''
),
]
