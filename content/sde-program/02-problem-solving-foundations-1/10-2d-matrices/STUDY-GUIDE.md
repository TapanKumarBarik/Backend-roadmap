# 2D Matrices
*rows, columns, diagonals, turns and products: walking a grid in every useful order*

> [!oneline] A matrix is a list of rows: M[i][j] is row i, column j, and an n × m matrix has n rows of m values. Every straight line through it keeps one number fixed (i for a row, j for a column, i - j for a diagonal, i + j for an anti-diagonal), so group cells by that number instead of tracing lines by hand. A transpose swaps (i, j) to (j, i); a clockwise quarter turn is a transpose followed by reversing each row. Multiplying an n × m by an m × p matrix costs n × m × p steps. Read everything before writing anything, and test every answer on a matrix that is not square.

## A grid is a list of rows

Most data so far has been a line of values. A grid adds a second direction: the seats of a cinema, the pixels of a photo, the cells of a spreadsheet, a board game. In Python and JavaScript a grid is a **list of rows**, each row a list of values.

| Term | Meaning | In code |
|---|---|---|
| n × m | n rows, m columns (rows first, always) | n = len(M), m = len(M[0]) |
| M[i][j] | the value in row i, column j | first index picks the row |
| Square | n == m | only then do diagonals and in-place turns make sense |
| Walking every cell | n × m steps | two nested loops |

The first trap is in building one. `[[0] * m] * n` creates **one** row and puts it in all n slots, so writing to any row writes to all of them. Each row must be its own list:

```pseudo
function make_matrix(n, m, value)               // n independent rows
    M = empty list
    for i from 0 to n - 1
        append a NEW list of m copies of value to M
    return M
```

> [!worked] Booked seats in a small cinema
> A cinema has 5 rows (A to E) of 8 seats. The booking map is a 5 × 8 matrix of 0s and 1s: row A is 1 1 0 1 1 1 0 0, row B 1 1 1 1 1 1 1 0, row C 0 1 1 1 1 1 1 1, row D 0 0 1 1 1 1 0 0 and row E 0 0 0 1 1 0 0 0. Seat C5 is row 2, column 4 (both counted from 0): M[2][4] = 1, booked. The bookings per row are 5, 7, 7, 4 and 2; per seat number they are 2, 3, 3, 5, 5, 4, 2, 1. Both add up to 25 seats. The middle seats (4 and 5) sell best and the back row worst, which a manager reads straight off the two lists of totals.

Languages that store a matrix in one block of memory (C, Fortran, NumPy) must choose an order. C and NumPy store row after row (**row-major**); Fortran, MATLAB and R store column after column. Walking in the storage order reads memory sequentially and makes full use of each cache line, so in C or NumPy a row-by-row loop over a large matrix can be several times faster than a column-by-column one doing the same work.

```mermaid
flowchart LR
  R0["row 0|M[0][0] to M[0][m-1]"]:::blue --> R1["row 1|M[1][0] to M[1][m-1]"]:::blue
  R1 --> R2["row 2|M[2][0] to M[2][m-1]"]:::blue
  R2 --> RN["row n - 1|the last row"]:::grey
```
Figure: Row-major order. One row follows another in memory, so walking along a row reads neighbouring addresses.

## Totals along rows and columns

The row total needs only that row; the column total needs one value from every row. Walking row by row with one running total per row and one per column fills both in a single pass.

The direct way takes one pass for the rows and a second pass for the columns, reading every cell twice:

```pseudo
function totals_two_passes(M)                   // O(n × m), but 2 n m reads
    for i from 0 to n - 1
        row_total[i] = sum of row i
    for j from 0 to m - 1
        col_total[j] = sum of column j
```

One pass can fill both:

```pseudo
function row_and_column_totals(M)               // O(n × m) time
    n = number of rows, m = number of columns
    row_total = array of n zeros
    col_total = array of m zeros                // m, not n
    for i from 0 to n - 1
        for j from 0 to m - 1
            row_total[i] = row_total[i] + M[i][j]
            col_total[j] = col_total[j] + M[i][j]
    return row_total, col_total
```

The sum of the row totals and the sum of the column totals are both the grand total, which makes a free check. The usual bug is mixing up n and m: on a square matrix the lengths still agree, so the bug hides until the first 3 × 4 input.

## Lines through a grid, and the number each one keeps

Every straight line of cells keeps one number the same. Naming that number turns "trace the diagonal" into "group the cells".

| Line | Direction | Fixed number | Lines in an n × m grid |
|---|---|---|---|
| Row | left to right | i | n |
| Column | top to bottom | j | m |
| Diagonal | down and to the right | i - j | n + m - 1 |
| Anti-diagonal | down and to the left | i + j | n + m - 1 |

```mermaid
flowchart TB
  C["cell (i, j)"]:::dark --> R["same row|i fixed"]:::blue
  C --> K["same column|j fixed"]:::orange
  C --> D["same diagonal|i - j fixed"]:::purple
  C --> A["same anti-diagonal|i + j fixed"]:::green
```
Figure: The four lines through a cell, each defined by one number that does not change along it.

The two long diagonals of a square matrix are special cases: the **main diagonal** is i - j = 0 (cells M[i][i]) and the **minor diagonal** is i + j = n - 1 (cells M[i][n - 1 - i]). Each has n cells, so one loop reads it in O(n); two loops with an `if i == j` read all n² cells to use n of them. When both diagonals are added and n is odd, the centre cell is on both and must be counted once.

The slow way takes each value of i + j in turn and scans the whole matrix for the cells that have it: n × m reads for each of the n + m - 1 lines, about 2 × 10⁹ reads for a 1,000 × 1,000 matrix.

```pseudo
function anti_diagonals_slow(M)                 // O(n × m × (n + m)): a scan per line
    for d from 0 to n + m - 2
        line = empty list
        for every cell (i, j)
            if i + j == d
                append M[i][j] to line
        record line
```

Each cell can say which line it is on, so one pass is enough:

```pseudo
function anti_diagonals(M)                      // O(n × m), one pass
    n = number of rows, m = number of columns
    groups = n + m - 1 empty lists              // i + j runs 0 .. n + m - 2
    for i from 0 to n - 1                       // top to bottom
        for j from 0 to m - 1
            append M[i][j] to groups[i + j]
    return groups                               // each read top to bottom
```

For the ordinary diagonals use `groups[i - j + m - 1]`: i - j runs from -(m - 1) to n - 1, and adding m - 1 shifts it to start at 0.

> [!worked] Accuracy from a confusion matrix
> A classifier sorts support emails into billing, technical and other. On 150 test emails, the confusion matrix (row = the true class, column = the predicted class) is [[50, 3, 2], [4, 40, 6], [1, 5, 39]]. The main diagonal holds the correct answers: 50 + 40 + 39 = 129, so the accuracy is 129 / 150 = 86%. The row totals (55, 50, 45) are how many emails of each class there really were; the column totals (55, 48, 47) are how often each class was predicted. Everything off the diagonal is a mistake, and its position says which classes get confused: 6 technical emails were filed as other.

> [!worked] Tic-tac-toe on the anti-diagonal
> X holds the cells (0, 2), (1, 1) and (2, 0) of a 3 × 3 board. Rows and columns show no winner: every row and every column has one X. But all three cells have i + j = 2 = n - 1, so they fill the minor diagonal, and X has won. A win checker for any n × n board tests n rows, n columns and the two groups i - j = 0 and i + j = n - 1; a Connect Four checker tests every group of i - j and i + j for four in a row.

## Transpose

The **transpose** swaps rows and columns: the value at (i, j) moves to (j, i), and an n × m matrix becomes m × n. Row j of the answer is column j of the input.

```pseudo
function transpose(M)                           // new m × n matrix
    n = number of rows, m = number of columns
    T = make_matrix(m, n, 0)
    for i from 0 to n - 1
        for j from 0 to m - 1
            T[j][i] = M[i][j]
    return T

function transpose_in_place(S)                  // square only, O(1) space
    for i from 0 to n - 1
        for j from i + 1 to n - 1               // above the diagonal only
            swap S[i][j] and S[j][i]
```

A non-square matrix changes shape, so it needs a new matrix. A square one can be transposed in place, but only by swapping the cells above the main diagonal (j > i). A loop over every (i, j) swaps each pair twice, and the second swap undoes the first.

> [!worked] A timetable turned sideways
> A school stores a timetable as 3 classes × 5 days: row "Class 7" lists its five subjects for Monday to Friday. A teacher wants it by day: 5 rows (Monday to Friday) of 3 classes. That is the transpose, a 5 × 3 matrix in which row "Wednesday" is the old column "Wednesday". Nothing is computed; the 15 values only change places. Because the shape changes, the result needs its own 5 × 3 matrix.

## Rotation by a quarter turn

A clockwise quarter turn sends (i, j) to (j, n - 1 - i). Two easy steps do the same:

1. **transpose:** (i, j) to (j, i);
2. **reverse each row:** column i becomes column n - 1 - i.

For an anticlockwise turn, transpose and then reverse the **order of the rows**. A half turn is two quarter turns, or reverse the row order and then each row.

```mermaid
flowchart LR
  M["original|(i, j)"]:::blue -->|"transpose"| T["transposed|(j, i)"]:::purple
  T -->|"reverse each row"| CW["clockwise|(j, n - 1 - i)"]:::green
  T -->|"reverse the row order"| ACW["anticlockwise|(n - 1 - j, i)"]:::orange
```
Figure: Both quarter turns start with a transpose; the second step decides the direction.

```pseudo
function rotate_clockwise_in_place(S)           // n × n, O(n²) time, O(1) space
    transpose_in_place(S)
    for each row of S
        left = 0, right = n - 1
        while left < right
            swap row[left] and row[right]
            left = left + 1, right = right - 1
```

> [!worked] Turning an L shape
> Draw an L in a 3 × 3 grid of pixels: [[1, 0, 0], [1, 0, 0], [1, 1, 1]]. Transposed, it is [[1, 1, 1], [0, 0, 1], [0, 0, 1]]. Reversing each row gives [[1, 1, 1], [1, 0, 0], [1, 0, 0]]: the vertical bar now runs along the top and the foot hangs down on the left, which is the L turned a quarter turn clockwise. Check with a corner: the bottom-left pixel (2, 0) should move to the top-left, (0, 2 - 2) = (0, 0), and it does. Reversing the row order of the transpose instead gives [[0, 0, 1], [0, 0, 1], [1, 1, 1]], the L turned anticlockwise.

Four quarter turns give the original back, and two flips of the same kind do too. Both make good test assertions: they need no hand-computed answer.

## Spiral order

Spiral order reads the outer ring clockwise and then each ring inside it. Four **walls** describe the part not read yet: `top`, `bottom`, `left` and `right`. Each side walked moves its wall one step inwards.

```pseudo
function spiral(M)                              // every cell once, O(n × m)
    top = 0, bottom = n - 1, left = 0, right = m - 1
    while top <= bottom and left <= right
        read row top from left to right;            top = top + 1
        read column right from top to bottom;       right = right - 1
        if top <= bottom                        // a bottom row is still unread
            read row bottom from right to left;     bottom = bottom - 1
        if left <= right                        // a left column is still unread
            read column left from bottom to top;    left = left + 1
```

> [!worked] Walls on a 4 × 4 grid
> Number the cells 1 to 16 in reading order. Ring one reads the top row 1, 2, 3, 4, the right column 8, 12, 16, the bottom row 15, 14, 13 and the left column 9, 5. The walls are now top = 1, bottom = 2, left = 1, right = 2: a 2 × 2 block remains. Ring two reads 6, 7, then 11, then 10, and the walls cross (top = 2 > bottom = 1). The order is 1 2 3 4 8 12 16 15 14 13 9 5 6 7 11 10, all 16 cells once. On a single row the guards matter: after the top row is read, top > bottom, so the "bottom row" is skipped instead of being read a second time backwards.

## Matrix multiplication

Adding matrices is cell by cell. Multiplying them combines **rows of the first with columns of the second**. For A (n × m) and B (m × p), the product C = A × B is n × p, and each cell is a **dot product**:

**C[i][j] = A[i][0] × B[0][j] + A[i][1] × B[1][j] + ... + A[i][m - 1] × B[m - 1][j]**

```mermaid
flowchart LR
  A["A|n rows × m columns"]:::blue --> X["the inner sizes match|m = m"]:::grey
  B["B|m rows × p columns"]:::orange --> X
  X --> C["C = A × B|n rows × p columns"]:::green
```
Figure: The inner sizes must agree and disappear; the outer sizes give the shape of the product.

The definition gives three loops, one multiplication per step:

```pseudo
function multiply_plain(A, B)                   // O(n × m × p): 10^9 at n = 1000
    C = make_matrix(n, p, 0)
    for i from 0 to n - 1
        for j from 0 to p - 1
            for k from 0 to m - 1
                C[i][j] = C[i][j] + A[i][k] × B[k][j]
    return C
```

Ordering the loops i, k, j lets the inner loop walk rows of B and C, and lets a zero skip a whole row of B:

```pseudo
function multiply(A, B)                         // O(n × m × p)
    C = make_matrix(n, p, 0)
    for i from 0 to n - 1
        for k from 0 to m - 1
            if A[i][k] == 0                     // adds nothing: skip it
                continue
            for j from 0 to p - 1
                C[i][j] = C[i][j] + A[i][k] × B[k][j]
    return C
```

> [!worked] Bills and parcel weights in one product
> Two customers order three items. The order matrix Q is [[2, 1, 0], [1, 3, 2]] (customer × item). The item matrix P is [[40, 3], [25, 2], [10, 1]]: each item's price and weight. Q × P is 2 × 2: customer 0 pays 2 × 40 + 1 × 25 + 0 × 10 = 105 and ships 2 × 3 + 1 × 2 + 0 = 8 kg; customer 1 pays 40 + 75 + 20 = 135 and ships 3 + 6 + 2 = 11 kg. So Q × P = [[105, 8], [135, 11]]. P × Q is a 3 × 3 matrix that means nothing here: the order of a product matters.

Three nested loops do n × m × p multiplications. For two n × n matrices that is n³, so the cost grows fast:

| n | Multiplications | At about 10⁸ simple steps a second |
|---|---|---|
| 100 | 10⁶ | instant |
| 1,000 | 10⁹ | about 10 seconds |
| 10,000 | 10¹² | hours; this is where libraries and GPUs take over |

Two properties to state in interviews: matrix multiplication is **not commutative** (A × B and B × A differ, or one may not exist), and the **identity** I, with ones on its main diagonal, changes nothing: A × I = A.

A **sparse** matrix is one that is almost all zeros. With the loops in the order i, k, j, a zero A[i][k] means the whole inner loop adds nothing, so skipping it leaves only (nonzero values of A) × p real steps. Libraries go further and store only the nonzero values with their positions (the CSR format stores, row by row, each value and its column).

> [!worked] A recommender's ratings matrix
> A shop has 1,000 customers and 10,000 products, and each customer has rated about 20 products. As a full matrix that is 10⁷ cells, of which 2 × 10⁴ (0.2%) are not zero. Multiplying it by a 10,000 × 50 matrix of product features with three plain loops costs 1,000 × 10,000 × 50 = 5 × 10⁸ multiplications. Skipping the zeros leaves 2 × 10⁴ × 50 = 10⁶, five hundred times fewer, and storing only the nonzero ratings saves 99.8% of the memory.

## Read first, then write

"Where a cell is 0, set its whole row and column to 0." Writing zeros during the scan creates new zeros, which the same scan then finds, and the zeros spread far beyond the ones that were there. The fix is a rule worth keeping for every in-place change: **read and record everything first, then write**.

The tempting version writes zeros as soon as it finds one, so the scan finds the zeros it has just written:

```pseudo
function set_zeroes_wrong(M)                    // wrong: new zeros spread
    for every cell (i, j)
        if M[i][j] == 0
            set row i and column j to 0
```

On the 3 × 4 matrix with a single 0 in the middle it turns almost the whole matrix to 0. The fix is to read first and write after:

```pseudo
function set_zeroes(M)                          // O(n × m) time, O(n + m) space
    zero_rows = empty set, zero_cols = empty set
    for every cell (i, j)                       // pass 1: read only
        if M[i][j] == 0
            add i to zero_rows, add j to zero_cols
    for every cell (i, j)                       // pass 2: write only
        if i in zero_rows or j in zero_cols
            M[i][j] = 0
```

> [!worked] Failed sensors on a grid
> A 3 × 4 grid of temperature sensors reads [[7, 3, 9, 4], [2, 0, 5, 8], [6, 1, 3, 0]], where 0 marks a failed sensor whose whole row and column of readings must be discarded. Pass 1 finds zeros at (1, 1) and (2, 3): rows {1, 2}, columns {1, 3}. Pass 2 clears them, leaving [[7, 0, 9, 0], [0, 0, 0, 0], [0, 0, 0, 0]]: the readings 7 and 9 survive. A one-pass version that clears as it goes would find its own new zeros in row 0 and clear far more.

The O(1)-space refinement keeps the marks in the first row and first column of the matrix itself, with two extra flags for whether that row and column had zeros of their own; those two are cleared last, after everything that reads the marks.

> [!mistakes]
> - **`[[0] * m] * n`:** one row shared n times; every write lands in every row.
> - **Assuming a square matrix:** n and m swapped in loop bounds or result sizes passes every square test.
> - **Two loops for one diagonal:** O(n²) for an O(n) job.
> - **Counting the centre twice** when adding both diagonals of an odd-sized matrix.
> - **`M[i][n - i]`** for the minor diagonal: off by one, past the end of row 0.
> - **Swapping every pair in an in-place transpose:** each swap is undone.
> - **No guards in spiral order:** single rows and columns are read twice.
> - **Multiplying cell by cell,** or giving the product the wrong shape.
> - **Assuming A × B = B × A.**
> - **Writing while scanning** in set-zeroes and similar in-place updates.
> - **Comparing matrices with `zip` only:** it silently drops the extra rows of the bigger one.

> [!model] A matrix is a car park seen from above: the level is the row, the bay is the column, and every car has an address (i, j). Rows, columns and diagonals are the straight aisles, and each aisle is named by the one number that never changes as you drive along it. A transpose is reading a train timetable down the columns instead of across the rows. A quarter turn is a photo on a turntable: mirror it on the diagonal, then flip each line, and it has turned. A matrix product is a shopping bill: each customer's order (a row) meets each property of the items (a column), and the bill is the sum of quantity times price.

> [!say] "I'll treat the grid as n rows of m values and test on a non-square case. For the rotation I'll transpose in place, swapping only cells above the diagonal, then reverse each row: O(n²) time, O(1) space. For all the diagonals I'll group cells by i + j, which gives n + m - 1 groups in one pass. For the product, A is n × m and B is m × p, so C is n × p and it costs n m p multiplications; with loops i, k, j I can skip zero values of A when the matrix is sparse."

## Key terms

- **Matrix:** a grid of values in n rows and m columns; in code, a list of rows.
- **Shape:** n × m, rows first.
- **Row-major order:** storing rows one after another in memory; column-major stores columns.
- **Main diagonal:** cells with i == j.
- **Minor diagonal (anti-diagonal):** cells with i + j == n - 1; any set with equal i + j is an anti-diagonal.
- **Transpose:** (i, j) moves to (j, i); n × m becomes m × n.
- **Quarter turn:** clockwise, (i, j) moves to (j, n - 1 - i); a transpose plus reversing each row.
- **Spiral order:** reading ring by ring, clockwise from the top-left cell.
- **Dot product:** the sum of pairwise products of two equal-length lists.
- **Matrix product:** C[i][j] = row i of A dot column j of B.
- **Identity matrix:** ones on the main diagonal, zeros elsewhere.
- **Sparse matrix:** almost all zeros; stored as values with their positions (for example CSR).
- **Confusion matrix:** counts of (true class, predicted class); its diagonal holds the correct predictions.

## Interview questions

### What is the shape of a matrix, and how do you index it? {basic}

An n × m matrix has n rows and m columns, rows always first. In Python or JavaScript it is a list of n rows; M[i][j] is row i, column j, n = len(M) and m = len(M[0]). Build it with a fresh list per row, never `[[0] * m] * n`, which shares one row.

### How do you sum the main and the minor diagonal of an n × n matrix? {basic}

The main diagonal is M[i][i] and the minor diagonal is M[i][n - 1 - i], so one loop over i reads both in O(n). If you add the two and n is odd, subtract the centre M[n // 2][n // 2] once, since it is on both.

### What is the transpose of an n × m matrix, and when can you do it in place? {basic}

It is the m × n matrix with T[j][i] = M[i][j]: rows become columns. A non-square matrix changes shape, so it needs a new matrix. A square one can be transposed in place by swapping M[i][j] and M[j][i] for j > i only.

### What shape is the product of an n × m and an m × p matrix, and what does it cost? {basic}

n × p. Each of its n × p cells is a dot product of m pairs, so three loops do n × m × p multiplications: n³ for two n × n matrices. The inner sizes must be equal, or the product does not exist.

### Why does an in-place transpose that swaps every pair leave the matrix unchanged? {tricky}

The loop reaches (i, j) and swaps it with (j, i), then later reaches (j, i) and swaps them back. Every off-diagonal pair is swapped twice. Restricting the loop to j > i visits each pair once.

### How do you rotate a square matrix 90 degrees clockwise in place, and why does it work? {tricky}

Transpose in place, then reverse each row. The transpose moves (i, j) to (j, i) and reversing row j moves column i to column n - 1 - i, so (i, j) ends at (j, n - 1 - i), which is the clockwise turn. Anticlockwise: transpose, then reverse the row order. O(n²) time, O(1) extra space.

### Your spiral-order code works on square matrices but repeats values on a single row. Why? {tricky}

After the top row is read, the top wall moves below the bottom wall, but the code still reads "the bottom row" backwards, which is the same row again. The bottom-row step needs `if top <= bottom` and the left-column step needs `if left <= right`. Always test a 1 × m, an n × 1 and a non-square matrix.

### How would you set the rows and columns of all zeros to zero with O(1) extra space? {tricky}

Use the first row and first column as the marker arrays: for each zero at (i, j), set M[i][0] and M[0][j] to 0. Keep two flags for whether row 0 and column 0 themselves had a zero. Clear cells from (1, 1) onwards using the markers, then clear row 0 and column 0 last according to the flags, so the markers are not destroyed while still needed.

### A gallery app must show a 4000 × 3000 photo turned a quarter turn. What do you do? {scenario}

The result is 3000 × 4000, a different shape, so it is a new buffer: pixel (i, j) goes to (j, n - 1 - i), one pass over 12 million pixels, O(n × m). Usually it is cheaper not to move the pixels at all: write the turn into the Exif Orientation tag, or have the GPU apply it while drawing. Libraries (NumPy's rot90, image codecs) do the copy in tuned code.

### A sales report needs a total per store, a total per day and a grand total, from a store × day table. How? {scenario}

One pass over the table with n row totals and m column totals, then the grand total as the sum of either list, which also checks the arithmetic. If the table is updated during the day, keep the totals and add each new sale to its row total, its column total and the grand total in O(1), instead of recomputing.

### How does a Connect Four program check a board for a winner after each move? {scenario}

Only lines through the last disc can have changed, so check four directions from it: its row (i fixed), its column (j fixed), its diagonal (i - j fixed) and its anti-diagonal (i + j fixed), counting equal discs both ways along each, and look for four in a row. That is a constant amount of work per move instead of rescanning the whole 6 × 7 board.

### A recommender multiplies a 10⁵ × 10⁶ user-item matrix, 99.99% zeros, by an item-feature matrix. How do you make it feasible? {scenario}

Never store or loop over the zeros. Keep the ratings in a sparse format such as CSR (each user's nonzero items and values) and, for each user, add each rated item's feature row times the rating: the cost is (number of ratings) × (number of features). Use a library (SciPy's sparse matrices, or the sparse kernels of an ML framework) rather than three plain loops, which would take about 10¹¹ × features steps.

> [!cheat]
> - n × m: n rows, m columns; M[i][j]; n = len(M), m = len(M[0]).
> - One new list per row; never `[[0] * m] * n`.
> - Test on 1 × m, n × 1 and n × m, not just squares.
> - Row totals: n values. Column totals: m values. One pass for both.
> - Main diagonal i == j; minor diagonal i + j == n - 1; centre once if n is odd.
> - All diagonals: group by i - j (shift by m - 1) or i + j; n + m - 1 groups.
> - Transpose: (i, j) to (j, i); in place only for squares, swapping j > i.
> - Clockwise: transpose, reverse each row. Anticlockwise: transpose, reverse row order.
> - Spiral: four walls, guard the bottom row and the left column.
> - (n × m) × (m × p) = n × p, O(n m p); not commutative; A × I = A.
> - Sparse: loops i, k, j and skip zero A[i][k]; store only nonzeros.
> - In-place updates: read and record first, then write.

**Further reading:** Wikipedia, "Matrix multiplication", "Transpose", "Row- and column-major order" and "Sparse matrix" · 3Blue1Brown, "Matrix multiplication as composition" (Essence of Linear Algebra) · NumPy documentation, "numpy.rot90" · SciPy documentation, "Sparse arrays (scipy.sparse)" · Gilbert Strang, "Introduction to Linear Algebra" (Wellesley-Cambridge Press) · Volker Strassen, "Gaussian elimination is not optimal" (Numerische Mathematik, 1969).
