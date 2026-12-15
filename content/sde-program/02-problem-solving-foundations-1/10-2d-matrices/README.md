# 2D Matrices

<!-- hero: matrices -->
**Track 02: Problem Solving Foundations 1 · Lecture 13 of 182 · Day 14** · Prerequisites: [Arrays and Dynamic Arrays](../06-arrays-and-dynamic-arrays/README.md) (lecture 9): indexes and building lists; [Time Complexity 1](../04-time-complexity-1/README.md) (lecture 7): nested loops and O(n × m); [Prefix Sums and Carry Forward 2](../09-prefix-sums-and-carry-forward-2/README.md) (lecture 12), the lecture before this one

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/02-problem-solving-foundations-1/10-2d-matrices.pdf) (11 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **A cell is a pair (i, j): row first, then column.** A matrix is a list of rows, so build each row in a loop; one row written twice is the same row.
> 2. **Every line through a grid keeps one number fixed.** A row keeps *i*, a column keeps *j*, a diagonal keeps *i − j* and an anti-diagonal keeps *i + j*.
> 3. **Transposing swaps (i, j) with (j, i).** Transpose and then reverse each row, and the matrix has turned a quarter clockwise.
> 4. **Read a spiral with four walls.** Walk along the top, the right, the bottom and the left, then shrink every wall by one.
> 5. **Matrix multiplication is dot products.** An n × m matrix times an m × p one is n × p and costs O(n · m · p); skip the zeros when most of it is zeros.

## Roadmap

So far every structure has been a line of values. Many things are not lines but **grids**: the pixels of a photo, the cells of a spreadsheet, a chess board, the seats of a cinema, the distances between every pair of cities. A grid of numbers is a **matrix**, and in Python or JavaScript it is simply a list of rows. This lecture is about walking such grids in every useful order (by rows, by columns, along diagonals, in a spiral), reshaping them (transpose and rotation), and combining them (addition and multiplication), together with the traps that only appear in two dimensions.

Each idea is taught the same way, so that you can find the next one yourself: first **by hand** on a tiny input, with the answer folded away; then **the slow way** (or the tempting way), with its cost counted or its mistake shown; then **one change at a time**; and the **finished version last**.

After this lecture you will be able to:

- index a matrix, find its shape, and build one without the shared-row trap
- compute row totals and column totals in one pass, for matrices that are not square
- read the two long diagonals, and group every diagonal by i - j or every anti-diagonal by i + j
- transpose a matrix into a new one, and a square one in place
- rotate a square matrix by 90 degrees with a transpose and a reversal
- read a matrix in spiral order with four shrinking walls
- multiply matrices, say what it costs, and skip the work that zeros make pointless
- change a matrix based on what it holds, reading first and writing second

> [!key] A cell is a pair (i, j): row first, then column. Every line through a grid keeps one number fixed: a row keeps i, a column keeps j, a diagonal keeps i - j and an anti-diagonal keeps i + j. Most matrix problems become easy once you name the number that stays the same, and **check every answer on a matrix that is not square**, where n and m mixed up stop hiding.

## A puzzle: turning a photo

You take a photo with your phone held sideways and the gallery shows it upright. A 12-megapixel photo is a grid of about 4000 × 3000 pixels, each pixel a few numbers for its colour. Turning the photo a quarter turn means moving every one of those 12 million pixels to a new place. Where does the pixel at row i, column j go?

Try it on a tiny "photo" with the numbers 1 to 9 in three rows. After a clockwise turn, the left column (1, 4, 7) has become the top row, read from the bottom up: 7, 4, 1. In general the pixel at (i, j) lands at (j, n - 1 - i). That formula is correct but hard to get right under pressure. By the end of this lecture you will do it with two simple steps you can check by eye, and you will know why the same idea, in a hardware unit or a library call, runs every time a picture on your screen turns.

## Rows, columns and shape

A matrix with **n rows** and **m columns** is an **n × m** matrix (rows first, always). In Python and JavaScript it is a list of n rows, each a list of m values. `M[i][j]` is the value in row i, column j; `len(M)` is n and `len(M[0])` is m.

````carousel

```python
# A matrix is a list of rows: M[i][j] is row i, column j.
n, m = 3, 4                        # 3 rows, 4 columns
M = [[i * m + j for j in range(m)] for i in range(n)]
for row in M:
    print(row)
print("rows:", len(M), " columns:", len(M[0]), " M[1][2] =", M[1][2])

# Row by row (the order rows are stored in), then column by column
by_rows = [M[i][j] for i in range(n) for j in range(m)]
by_cols = [M[i][j] for j in range(m) for i in range(n)]
print("by rows:   ", by_rows)
print("by columns:", by_cols)

# The aliasing trap: [[0] * m] * n repeats ONE row object n times
bad = [[0] * m] * n
good = [[0] * m for _ in range(n)]
bad[0][0] = 7
good[0][0] = 7
print("bad: ", bad)
print("good:", good)
print("bad rows are one object:", bad[0] is bad[2])
```

```text
[0, 1, 2, 3]
[4, 5, 6, 7]
[8, 9, 10, 11]
rows: 3  columns: 4  M[1][2] = 6
by rows:    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
by columns: [0, 4, 8, 1, 5, 9, 2, 6, 10, 3, 7, 11]
bad:  [[7, 0, 0, 0], [7, 0, 0, 0], [7, 0, 0, 0]]
good: [[7, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]
bad rows are one object: True
```

<!-- slide -->

```javascript
// A matrix is an array of rows: M[i][j] is row i, column j.
const show = (r) => "[" + r.join(", ") + "]";
const showAll = (M) => "[" + M.map(show).join(", ") + "]";
const n = 3, m = 4;                // 3 rows, 4 columns
const M = Array.from({ length: n },
  (_, i) => Array.from({ length: m }, (_, j) => i * m + j));
M.forEach((row) => console.log(show(row)));
console.log("rows:", M.length, " columns:", M[0].length,
  " M[1][2] =", M[1][2]);

// Row by row (the order rows are stored in), then column by column
const byRows = [], byCols = [];
for (let i = 0; i < n; i++) {
  for (let j = 0; j < m; j++) byRows.push(M[i][j]);
}
for (let j = 0; j < m; j++) {
  for (let i = 0; i < n; i++) byCols.push(M[i][j]);
}
console.log("by rows:   ", show(byRows));
console.log("by columns:", show(byCols));

// The aliasing trap: fill() puts ONE row object in every slot
const bad = Array(n).fill(Array(m).fill(0));
const good = Array.from({ length: n }, () => Array(m).fill(0));
bad[0][0] = 7;
good[0][0] = 7;
console.log("bad: ", showAll(bad));
console.log("good:", showAll(good));
console.log("bad rows are one object:",
  bad[0] === bad[2] ? "True" : "False");
```

```text
[0, 1, 2, 3]
[4, 5, 6, 7]
[8, 9, 10, 11]
rows: 3  columns: 4  M[1][2] = 6
by rows:    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
by columns: [0, 4, 8, 1, 5, 9, 2, 6, 10, 3, 7, 11]
bad:  [[7, 0, 0, 0], [7, 0, 0, 0], [7, 0, 0, 0]]
good: [[7, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]
bad rows are one object: True
```

````

Two habits from the start:

- **Build each row separately.** `[[0] * m] * n` (and JavaScript's `Array(n).fill(Array(m).fill(0))`) puts the **same** row object in all n slots, so a write to one row appears in all of them. Use `[[0] * m for _ in range(n)]` or `Array.from({ length: n }, () => Array(m).fill(0))`.
- **Know the order the values are stored in.** C and NumPy lay the rows out one after another in a single block of memory (**row-major order**). Walking row by row then reads memory in order, which the CPU cache rewards; walking column by column jumps a whole row ahead at every step. Python lists of lists and Java arrays of arrays keep each row as a separate object, but a row's own values still sit together, so row by row is the natural order there too.

```mermaid
flowchart LR
  R0["row 0<br>M[0][0] ... M[0][m-1]"] --> R1["row 1<br>M[1][0] ... M[1][m-1]"]
  R1 --> R2["row 2<br>M[2][0] ... M[2][m-1]"]
  R2 --> RN["...<br>row n - 1"]
```

Walking a whole matrix is O(n × m): every cell once. That is the baseline for every problem in this lecture, and most of them cannot do better, because the answer depends on every cell.

## Totals along rows and columns

A table of sales (one row per store, one column per day) is the classic case: the total per store is a **row sum**, the total per day a **column sum**. ### By hand

In the table of units sold below (rows are stores, columns are days), what is the total for the second store, and for the third day?

```text
12   7   9  15
 5  11   8   6
 9   4  13  10
```

<details>
<summary>Answer</summary>

The second store sold 5 + 11 + 8 + 6 = **30**. The third day (the third column) sold 9 + 8 + 13 = **30**.

</details>

### Step 1: one pass for the rows, another for the columns

````carousel

```python
# Step 1: units sold, one row per store, one column per day. The total
# per store is a row sum and the total per day a column sum. The direct
# way takes one pass for the rows and a second pass for the columns.
sales = [[12, 7, 9, 15],
         [5, 11, 8, 6],
         [9, 4, 13, 10]]
n, m = len(sales), len(sales[0])
row_sum = [sum(sales[i][j] for j in range(m)) for i in range(n)]
col_sum = [sum(sales[i][j] for i in range(n)) for j in range(m)]
print("per store:", row_sum)
print("per day:  ", col_sum)
print("cells read:", 2 * n * m, "(two passes over the matrix)")
```

```text
per store: [43, 30, 36]
per day:   [26, 22, 30, 31]
cells read: 24 (two passes over the matrix)
```

<!-- slide -->

```javascript
// Step 1: units sold, one row per store, one column per day. The total
// per store is a row sum and the total per day a column sum. The direct
// way takes one pass for the rows and a second pass for the columns.
const show = (r) => "[" + r.join(", ") + "]";
const sales = [[12, 7, 9, 15],
               [5, 11, 8, 6],
               [9, 4, 13, 10]];
const n = sales.length, m = sales[0].length;
const total = (a) => a.reduce((s, x) => s + x, 0);
const rowSum = sales.map((row) => total(row));
const colSum = Array.from({ length: m },
  (_, j) => total(sales.map((row) => row[j])));
console.log("per store:", show(rowSum));
console.log("per day:  ", show(colSum));
console.log("cells read:", 2 * n * m, "(two passes over the matrix)");
```

```text
per store: [43, 30, 36]
per day:   [26, 22, 30, 31]
cells read: 24 (two passes over the matrix)
```

````

It is right, and it reads every cell twice: 24 reads for 12 cells.

### Step 2: both totals in one pass

Both come out of one pass, with one running total per row and one per column.

````carousel

```python
# Step 2, the finished version: one pass fills both, one running total
# per row and one per column, so each cell is read once. Units sold: one
# row per store, one column per day (Mon to Thu).
sales = [[12, 7, 9, 15],
         [5, 11, 8, 6],
         [9, 4, 13, 10]]
n, m = len(sales), len(sales[0])
row_sum = [0] * n                  # one total per store
col_sum = [0] * m                  # one total per day
for i in range(n):
    for j in range(m):
        row_sum[i] += sales[i][j]
        col_sum[j] += sales[i][j]  # the same pass fills both
print("per store:", row_sum)
print("per day:  ", col_sum)
print("total:", sum(row_sum), "=", sum(col_sum))
best_day = col_sum.index(max(col_sum))
print("busiest day: column", best_day, "with", col_sum[best_day], "units")
print("cells read:", n * m, "(one pass)")
```

```text
per store: [43, 30, 36]
per day:   [26, 22, 30, 31]
total: 109 = 109
busiest day: column 3 with 31 units
cells read: 12 (one pass)
```

<!-- slide -->

```javascript
// Step 2, the finished version: one pass fills both, one running total
// per row and one per column, so each cell is read once. Units sold: one
// row per store, one column per day (Mon to Thu).
const show = (r) => "[" + r.join(", ") + "]";
const sales = [[12, 7, 9, 15],
               [5, 11, 8, 6],
               [9, 4, 13, 10]];
const n = sales.length, m = sales[0].length;
const rowSum = Array(n).fill(0);   // one total per store
const colSum = Array(m).fill(0);   // one total per day
for (let i = 0; i < n; i++) {
  for (let j = 0; j < m; j++) {
    rowSum[i] += sales[i][j];
    colSum[j] += sales[i][j];      // the same pass fills both
  }
}
const total = (a) => a.reduce((s, x) => s + x, 0);
console.log("per store:", show(rowSum));
console.log("per day:  ", show(colSum));
console.log("total:", total(rowSum), "=", total(colSum));
const bestDay = colSum.indexOf(Math.max(...colSum));
console.log("busiest day: column", bestDay, "with", colSum[bestDay],
  "units");
console.log("cells read:", n * m, "(one pass)");
```

```text
per store: [43, 30, 36]
per day:   [26, 22, 30, 31]
total: 109 = 109
busiest day: column 3 with 31 units
cells read: 12 (one pass)
```

````

The answer for row sums has n values and the answer for column sums has m values. On a square matrix, mixing them up gives the right length by accident; on a 3 × 4 matrix it fails at once. The grand total checks the work: the row sums and the column sums must add up to the same number.

## The two long diagonals

A square n × n matrix has two long diagonals:

- the **main diagonal**, top-left to bottom-right: the cells with **i == j**;
- the **minor diagonal** (or anti-diagonal), top-right to bottom-left: the cells with **i + j == n - 1**, so the cell of row i is `M[i][n - 1 - i]`.

Each has n cells, so one loop over i reads it in O(n).

### By hand

In the 4 × 4 matrix of the numbers 1 to 16 (four rows of four, the first row 1, 2, 3, 4), what are the sums of the two long diagonals?

<details>
<summary>Answer</summary>

The main diagonal is 1, 6, 11, 16 and adds up to **34**. The minor diagonal is 4, 7, 10, 13 and also adds up to **34**.

</details>

### Step 1: look at every cell

Two nested loops, with an `if i == j` and an `if i + j == n - 1` inside, give the right answer after reading all n² cells.

````carousel

```python
# Step 1, the slow way: the two long diagonals of a square matrix.
# Main diagonal: i == j. Minor (anti) diagonal: i + j == n - 1. Look at
# every cell and test whether it is on a diagonal. We count the cells read.
def diagonal_sums_slow(M):
    n = len(M)
    main = minor = reads = 0
    for i in range(n):
        for j in range(n):
            reads += 1
            if i == j:
                main += M[i][j]
            if i + j == n - 1:
                minor += M[i][j]
    return main, minor, reads


A = [[1, 2, 3, 4],
     [5, 6, 7, 8],
     [9, 10, 11, 12],
     [13, 14, 15, 16]]
print("4 x 4: main, minor, cells read:", diagonal_sums_slow(A))
n = 1000
print("n = 1,000:", n * n, "cells read, for 2,000 cells that matter")
```

```text
4 x 4: main, minor, cells read: (34, 34, 16)
n = 1,000: 1000000 cells read, for 2,000 cells that matter
```

<!-- slide -->

```javascript
// Step 1, the slow way: the two long diagonals of a square matrix.
// Main diagonal: i === j. Minor (anti) diagonal: i + j === n - 1. Look at
// every cell and test whether it is on a diagonal. We count the cells read.
function diagonalSumsSlow(M) {
  const n = M.length;
  let main = 0, minor = 0, reads = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      reads += 1;
      if (i === j) main += M[i][j];
      if (i + j === n - 1) minor += M[i][j];
    }
  }
  return [main, minor, reads];
}

const A = [[1, 2, 3, 4],
           [5, 6, 7, 8],
           [9, 10, 11, 12],
           [13, 14, 15, 16]];
console.log("4 x 4: main, minor, cells read:",
  "(" + diagonalSumsSlow(A).join(", ") + ")");
const n = 1000;
console.log("n = 1,000:", n * n, "cells read, for 2,000 cells that matter");
```

```text
4 x 4: main, minor, cells read: (34, 34, 16)
n = 1,000: 1000000 cells read, for 2,000 cells that matter
```

````

For the 4 × 4 matrix it reads 16 cells to use 8 of them. For n = 1,000 it reads a million cells to use 2,000.

### Step 2: one loop over i

The cell of row i on the main diagonal is `M[i][i]`, and on the minor diagonal `M[i][n - 1 - i]`, so one loop reads exactly the 2n cells that matter.

````carousel

```python
# Step 2, the finished version: each diagonal has n cells and the cell
# of row i is M[i][i] or M[i][n - 1 - i], so one loop over i reads them,
# 2n cells and not n * n. The two long diagonals of a square matrix.
def diagonal_sums(M):
    n = len(M)
    main = sum(M[i][i] for i in range(n))          # one loop, not two
    minor = sum(M[i][n - 1 - i] for i in range(n))
    return main, minor

A = [[1, 2, 3, 4],
     [5, 6, 7, 8],
     [9, 10, 11, 12],
     [13, 14, 15, 16]]
main, minor = diagonal_sums(A)
print("4 x 4: main", main, " minor", minor, " cells read:", 2 * 4)
print("  main cells: ", [A[i][i] for i in range(4)])
print("  minor cells:", [A[i][3 - i] for i in range(4)])

B = [[2, 9, 4],                    # a magic square: every line adds to 15
     [7, 5, 3],
     [6, 1, 8]]
main, minor = diagonal_sums(B)
print("3 x 3: main", main, " minor", minor)
# Both diagonals together: with n odd they share the centre cell
n = len(B)
both = main + minor - (B[n // 2][n // 2] if n % 2 == 1 else 0)
print("  both diagonals, centre counted once:", both)
```

```text
4 x 4: main 34  minor 34  cells read: 8
  main cells:  [1, 6, 11, 16]
  minor cells: [4, 7, 10, 13]
3 x 3: main 15  minor 15
  both diagonals, centre counted once: 25
```

<!-- slide -->

```javascript
// Step 2, the finished version: each diagonal has n cells and the cell
// of row i is M[i][i] or M[i][n - 1 - i], so one loop over i reads them,
// 2n cells and not n * n. The two long diagonals of a square matrix.
const show = (r) => "[" + r.join(", ") + "]";
function diagonalSums(M) {
  const n = M.length;
  let main = 0, minor = 0;
  for (let i = 0; i < n; i++) {    // one loop, not two
    main += M[i][i];
    minor += M[i][n - 1 - i];
  }
  return [main, minor];
}

const A = [[1, 2, 3, 4],
           [5, 6, 7, 8],
           [9, 10, 11, 12],
           [13, 14, 15, 16]];
const [aMain, aMinor] = diagonalSums(A);
console.log("4 x 4: main", aMain, " minor", aMinor, " cells read:", 2 * 4);
console.log("  main cells: ", show([0, 1, 2, 3].map((i) => A[i][i])));
console.log("  minor cells:", show([0, 1, 2, 3].map((i) => A[i][3 - i])));

const B = [[2, 9, 4],               // a magic square: every line adds to 15
           [7, 5, 3],
           [6, 1, 8]];
const [main, minor] = diagonalSums(B);
console.log("3 x 3: main", main, " minor", minor);
// Both diagonals together: with n odd they share the centre cell
const h = Math.floor(B.length / 2);
const both = main + minor - (B.length % 2 === 1 ? B[h][h] : 0);
console.log("  both diagonals, centre counted once:", both);
```

```text
4 x 4: main 34  minor 34  cells read: 8
  main cells:  [1, 6, 11, 16]
  minor cells: [4, 7, 10, 13]
3 x 3: main 15  minor 15
  both diagonals, centre counted once: 25
```

````

When you need both diagonals together and n is odd, the centre cell `M[n // 2][n // 2]` is on both: count it once. The 3 × 3 square above is a **magic square** (every row, column and both diagonals add up to 15), which is a handy test case: any line you compute wrongly stands out.

## Every diagonal: group by i - j or i + j

Every straight line through a grid keeps one number the same:

| Direction | Cells on one line share | Number of lines in n × m |
|---|---|---|
| Row (→) | i | n |
| Column (↓) | j | m |
| Diagonal (↘) | i - j | n + m - 1 |
| Anti-diagonal (↙) | i + j | n + m - 1 |

So to collect every diagonal, do not trace each one with index arithmetic: walk the matrix once and drop each cell into the group for its i + j (or i - j, shifted to start at 0).

### By hand

In the 3 × 3 matrix of 1 to 9, which cells are on the line with i + j = 2, and which on the line with i - j = 1?

<details>
<summary>Answer</summary>

i + j = 2 gives (0, 2), (1, 1) and (2, 0): the cells **3, 5 and 7**. i - j = 1 gives (1, 0) and (2, 1): the cells **4 and 8**.

</details>

### Step 1: scan the matrix for each diagonal

The direct way takes each value of i + j in turn and scans the whole matrix for the cells that have it.

````carousel

```python
# Step 1, the slow way: collect every anti-diagonal. For each value of
# i + j from 0 to 2n - 2, scan the whole matrix for the cells that have
# it. We count the cells looked at.
M = [[1, 2, 3],
     [4, 5, 6],
     [7, 8, 9]]
n = len(M)
looked = 0
for d in range(2 * n - 1):
    cells = []
    for i in range(n):
        for j in range(n):
            looked += 1
            if i + j == d:
                cells.append(M[i][j])
    print(f"  i + j = {d}: {cells}")
print("cells looked at:", looked)
n = 1000
print("n = 1,000:", (2 * n - 1) * n * n, "cells looked at")
```

```text
  i + j = 0: [1]
  i + j = 1: [2, 4]
  i + j = 2: [3, 5, 7]
  i + j = 3: [6, 8]
  i + j = 4: [9]
cells looked at: 45
n = 1,000: 1999000000 cells looked at
```

<!-- slide -->

```javascript
// Step 1, the slow way: collect every anti-diagonal. For each value of
// i + j from 0 to 2n - 2, scan the whole matrix for the cells that have
// it. We count the cells looked at.
const show = (r) => "[" + r.join(", ") + "]";
const M = [[1, 2, 3],
           [4, 5, 6],
           [7, 8, 9]];
const n = M.length;
let looked = 0;
for (let d = 0; d < 2 * n - 1; d++) {
  const cells = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      looked += 1;
      if (i + j === d) cells.push(M[i][j]);
    }
  }
  console.log(`  i + j = ${d}: ${show(cells)}`);
}
console.log("cells looked at:", looked);
const big = 1000;
console.log("n = 1,000:", (2 * big - 1) * big * big, "cells looked at");
```

```text
  i + j = 0: [1]
  i + j = 1: [2, 4]
  i + j = 2: [3, 5, 7]
  i + j = 3: [6, 8]
  i + j = 4: [9]
cells looked at: 45
n = 1,000: 1999000000 cells looked at
```

````

It collects the five anti-diagonals of the 3 × 3 matrix after looking at 45 cells (5 scans of 9), and for n = 1,000 it would look at **1,999,000,000** cells: one scan of n² cells for each of the 2n - 1 lines.

### Step 2: group by the number that stays the same

Each cell can say which line it is on, so no scan is needed: walk the matrix once and drop each cell into its group.

<!-- play: line-through -->

````carousel

```python
# Step 2, the finished version: every cell on one anti-diagonal has the
# same i + j, and every cell on one diagonal the same i - j. Walk the
# matrix once and drop each cell into the group for that number: n * n
# reads, no search.
M = [[1, 2, 3],
     [4, 5, 6],
     [7, 8, 9]]
n = len(M)
anti = [[] for _ in range(2 * n - 1)]   # i + j runs from 0 to 2n - 2
diag = [[] for _ in range(2 * n - 1)]   # i - j runs from -(n-1) to n-1
for i in range(n):
    for j in range(n):
        anti[i + j].append(M[i][j])
        diag[i - j + n - 1].append(M[i][j])   # shift so it starts at 0
print("anti-diagonals (i + j = 0, 1, ...):")
for d, cells in enumerate(anti):
    print(f"  i + j = {d}: {cells}")
print("diagonals (i - j = -2, -1, ...):")
for d, cells in enumerate(diag):
    print(f"  i - j = {d - (n - 1):2}: {cells}")
```

```text
anti-diagonals (i + j = 0, 1, ...):
  i + j = 0: [1]
  i + j = 1: [2, 4]
  i + j = 2: [3, 5, 7]
  i + j = 3: [6, 8]
  i + j = 4: [9]
diagonals (i - j = -2, -1, ...):
  i - j = -2: [3]
  i - j = -1: [2, 6]
  i - j =  0: [1, 5, 9]
  i - j =  1: [4, 8]
  i - j =  2: [7]
```

<!-- slide -->

```javascript
// Step 2, the finished version: every cell on one anti-diagonal has the
// same i + j, and every cell on one diagonal the same i - j. Walk the
// matrix once and drop each cell into the group for that number: n * n
// reads, no search.
const show = (r) => "[" + r.join(", ") + "]";
const M = [[1, 2, 3],
           [4, 5, 6],
           [7, 8, 9]];
const n = M.length;
// i + j runs from 0 to 2n - 2; i - j from -(n - 1) to n - 1
const anti = Array.from({ length: 2 * n - 1 }, () => []);
const diag = Array.from({ length: 2 * n - 1 }, () => []);
for (let i = 0; i < n; i++) {
  for (let j = 0; j < n; j++) {
    anti[i + j].push(M[i][j]);
    diag[i - j + n - 1].push(M[i][j]);  // shift so it starts at 0
  }
}
console.log("anti-diagonals (i + j = 0, 1, ...):");
anti.forEach((cells, d) => console.log(`  i + j = ${d}: ${show(cells)}`));
console.log("diagonals (i - j = -2, -1, ...):");
diag.forEach((cells, d) => {
  const k = String(d - (n - 1)).padStart(2);
  console.log(`  i - j = ${k}: ${show(cells)}`);
});
```

```text
anti-diagonals (i + j = 0, 1, ...):
  i + j = 0: [1]
  i + j = 1: [2, 4]
  i + j = 2: [3, 5, 7]
  i + j = 3: [6, 8]
  i + j = 4: [9]
diagonals (i - j = -2, -1, ...):
  i - j = -2: [3]
  i - j = -1: [2, 6]
  i - j =  0: [1, 5, 9]
  i - j =  1: [4, 8]
  i - j =  2: [7]
```

````

Walking the rows from the top means every group fills from its top cell down, with no sorting. This is how a chess program checks whether two queens attack each other (same i, same j, same i - j or same i + j), and how a Connect Four or Gomoku program checks every diagonal line for a win.

## Transpose

The **transpose** of M mirrors it across the main diagonal: the value at (i, j) moves to (j, i). Rows become columns, so an n × m matrix becomes an m × n one.

### By hand

What is the transpose of the 2 × 3 matrix with rows 1, 2, 3 and 4, 5, 6?

<details>
<summary>Answer</summary>

A 3 × 2 matrix with the rows **1, 4** and **2, 5** and **3, 6**: the first row of the original became the first column.

</details>

### Step 1: build a new matrix

````carousel

```python
# Step 1: transpose with a new matrix. Row i becomes column i, so
# T[j][i] = M[i][j]. An n x m matrix becomes m x n, so a matrix that is
# not square needs a new one. It works for a square matrix too, at the
# price of a second matrix as big as the first.
M = [[1, 2, 3],
     [4, 5, 6]]                    # 2 x 3
n, m = len(M), len(M[0])
T = [[M[i][j] for i in range(n)] for j in range(m)]   # 3 x 2
print("M is", n, "x", m, "->", M)
print("T is", m, "x", n, "->", T)
S = [[1, 2, 3], [4, 5, 6], [7, 8, 9]]
print("a square one:", [[S[i][j] for i in range(3)] for j in range(3)],
      "(3 x 3 more cells)")
```

```text
M is 2 x 3 -> [[1, 2, 3], [4, 5, 6]]
T is 3 x 2 -> [[1, 4], [2, 5], [3, 6]]
a square one: [[1, 4, 7], [2, 5, 8], [3, 6, 9]] (3 x 3 more cells)
```

<!-- slide -->

```javascript
// Step 1: transpose with a new matrix. Row i becomes column i, so
// T[j][i] = M[i][j]. An n x m matrix becomes m x n, so a matrix that is
// not square needs a new one. It works for a square matrix too, at the
// price of a second matrix as big as the first.
const showAll = (M) => "[" + M.map((r) => "[" + r.join(", ") + "]")
  .join(", ") + "]";
const M = [[1, 2, 3],
           [4, 5, 6]];             // 2 x 3
const n = M.length, m = M[0].length;
const T = Array.from({ length: m },
  (_, j) => Array.from({ length: n }, (_, i) => M[i][j]));  // 3 x 2
console.log("M is", n, "x", m, "->", showAll(M));
console.log("T is", m, "x", n, "->", showAll(T));
const S = [[1, 2, 3], [4, 5, 6], [7, 8, 9]];
const R = [0, 1, 2].map((j) => [0, 1, 2].map((i) => S[i][j]));
console.log("a square one:", showAll(R), "(3 x 3 more cells)");
```

```text
M is 2 x 3 -> [[1, 2, 3], [4, 5, 6]]
T is 3 x 2 -> [[1, 4], [2, 5], [3, 6]]
a square one: [[1, 4, 7], [2, 5, 8], [3, 6, 9]] (3 x 3 more cells)
```

````

An n × m matrix that is not square changes shape, so its transpose needs a new matrix. It works for a square matrix too, but costs a second matrix as big as the first.

### Step 2: swap in place, the tempting way

A square matrix can be transposed **in place**, swapping `M[i][j]` with `M[j][i]`. The tempting way visits every cell.

````carousel

```python
# Step 2, the tempting in-place version: a square matrix can be
# transposed without a second matrix, by swapping M[i][j] with M[j][i].
# Visiting EVERY cell swaps each pair twice, and the second swap undoes
# the first.
def transpose_wrong(S):
    k = len(S)
    for i in range(k):
        for j in range(k):
            S[i][j], S[j][i] = S[j][i], S[i][j]
    return S


print("every cell:", transpose_wrong([[1, 2, 3], [4, 5, 6], [7, 8, 9]]),
      "<- every swap was undone")
```

```text
every cell: [[1, 2, 3], [4, 5, 6], [7, 8, 9]] <- every swap was undone
```

<!-- slide -->

```javascript
// Step 2, the tempting in-place version: a square matrix can be
// transposed without a second matrix, by swapping M[i][j] with M[j][i].
// Visiting EVERY cell swaps each pair twice, and the second swap undoes
// the first.
const showAll = (M) => "[" + M.map((r) => "[" + r.join(", ") + "]")
  .join(", ") + "]";
function transposeWrong(S) {
  const k = S.length;
  for (let i = 0; i < k; i++) {
    for (let j = 0; j < k; j++) {
      [S[i][j], S[j][i]] = [S[j][i], S[i][j]];
    }
  }
  return S;
}

console.log("every cell:",
  showAll(transposeWrong([[1, 2, 3], [4, 5, 6], [7, 8, 9]])),
  "<- every swap was undone");
```

```text
every cell: [[1, 2, 3], [4, 5, 6], [7, 8, 9]] <- every swap was undone
```

````

It leaves the matrix as it was. Visiting every cell swaps each pair twice, and the second swap undoes the first.

### Step 3: swap each pair once

Swap only the cells above the diagonal (j > i), so that each pair is visited once.

````carousel

```python
# Step 3, the finished version: visit each pair once, only the cells
# above the diagonal (j > i). The check is step 1, the new matrix.
def transpose_in_place(S):
    k = len(S)
    for i in range(k):
        for j in range(i + 1, k):  # above the diagonal only
            S[i][j], S[j][i] = S[j][i], S[i][j]
    return S


def transpose_new(S):
    return [[S[i][j] for i in range(len(S))] for j in range(len(S))]


print("in place:", transpose_in_place([[1, 2, 3], [4, 5, 6], [7, 8, 9]]))
same = True
for k in range(1, 8):
    grid = [[i * k + j for j in range(k)] for i in range(k)]
    same = same and transpose_in_place([r[:] for r in grid]) \
        == transpose_new(grid)
print("same as step 1 for every size from 1 to 7:", same)
```

```text
in place: [[1, 4, 7], [2, 5, 8], [3, 6, 9]]
same as step 1 for every size from 1 to 7: True
```

<!-- slide -->

```javascript
// Step 3, the finished version: visit each pair once, only the cells
// above the diagonal (j > i). The check is step 1, the new matrix.
const showAll = (M) => "[" + M.map((r) => "[" + r.join(", ") + "]")
  .join(", ") + "]";
function transposeInPlace(S) {
  const k = S.length;
  for (let i = 0; i < k; i++) {
    for (let j = i + 1; j < k; j++) {  // above the diagonal only
      [S[i][j], S[j][i]] = [S[j][i], S[i][j]];
    }
  }
  return S;
}

const transposeNew = (S) => S.map((_, j) => S.map((row) => row[j]));

console.log("in place:",
  showAll(transposeInPlace([[1, 2, 3], [4, 5, 6], [7, 8, 9]])));
let same = true;
for (let k = 1; k < 8; k++) {
  const grid = Array.from({ length: k },
    (_, i) => Array.from({ length: k }, (_, j) => i * k + j));
  const copy = grid.map((r) => [...r]);
  if (showAll(transposeInPlace(copy)) !== showAll(transposeNew(grid))) {
    same = false;
  }
}
console.log("same as step 1 for every size from 1 to 7:",
  same ? "True" : "False");
```

```text
in place: [[1, 4, 7], [2, 5, 8], [3, 6, 9]]
same as step 1 for every size from 1 to 7: True
```

````

## Rotation by 90 degrees

Back to the photo. A clockwise quarter turn sends (i, j) to (j, n - 1 - i).

### By hand

Turn the 3 × 3 matrix of 1 to 9 a quarter turn clockwise. What is its first row?

<details>
<summary>Answer</summary>

**7, 4, 1**: the left column (1, 4, 7) has become the top row, read from the bottom up. The whole result has the rows 7, 4, 1 and 8, 5, 2 and 9, 6, 3.

</details>

### Step 1: use the formula

Fill a new matrix cell by cell with (i, j) going to (j, n - 1 - i).

````carousel

```python
# Step 1: rotate a square matrix 90 degrees clockwise with the formula:
# cell (i, j) goes to (j, n - 1 - i). Fill a new matrix cell by cell.
def rotate_formula(M):
    n = len(M)
    R = [[0] * n for _ in range(n)]
    for i in range(n):
        for j in range(n):
            R[j][n - 1 - i] = M[i][j]
    return R


M = [[1, 2, 3],
     [4, 5, 6],
     [7, 8, 9]]
print("clockwise:")
for row in rotate_formula(M):
    print("  ", row)
```

```text
clockwise:
   [7, 4, 1]
   [8, 5, 2]
   [9, 6, 3]
```

<!-- slide -->

```javascript
// Step 1: rotate a square matrix 90 degrees clockwise with the formula:
// cell (i, j) goes to (j, n - 1 - i). Fill a new matrix cell by cell.
const show = (r) => "[" + r.join(", ") + "]";
function rotateFormula(M) {
  const n = M.length;
  const R = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) R[j][n - 1 - i] = M[i][j];
  }
  return R;
}

const M = [[1, 2, 3],
           [4, 5, 6],
           [7, 8, 9]];
console.log("clockwise:");
rotateFormula(M).forEach((row) => console.log("  ", show(row)));
```

```text
clockwise:
   [7, 4, 1]
   [8, 5, 2]
   [9, 6, 3]
```

````

It is right, but it needs a second matrix, and the formula is easy to get wrong under pressure: swapping j and n - 1 - i gives a turn the other way, and nothing says that it is wrong.

### Step 2: two moves you can check by eye

Split that into two moves that are easy to check:

1. **Transpose:** (i, j) goes to (j, i).
2. **Reverse each row:** column i becomes column n - 1 - i, so (j, i) goes to (j, n - 1 - i).

For an anticlockwise turn, transpose and then reverse the **order of the rows** instead.

```mermaid
flowchart LR
  M["M<br>1 2 3 / 4 5 6 / 7 8 9"] -->|"transpose"| T["T<br>1 4 7 / 2 5 8 / 3 6 9"]
  T -->|"reverse each row"| R["clockwise<br>7 4 1 / 8 5 2 / 9 6 3"]
  T -->|"reverse the row order"| L["anticlockwise<br>3 6 9 / 2 5 8 / 1 4 7"]
```

<!-- play: rotate-90 -->

````carousel

```python
# Step 2, the finished version: rotate by two moves that are easy to check
# by eye. Clockwise: transpose, then reverse every row. Anticlockwise:
# transpose, then reverse the order of the rows. The check is step 1's
# formula, cell by cell.
def transpose(M):
    return [list(col) for col in zip(*M)]

def rotate_clockwise(M):
    return [row[::-1] for row in transpose(M)]

def rotate_anticlockwise(M):
    return transpose(M)[::-1]

M = [[1, 2, 3],
     [4, 5, 6],
     [7, 8, 9]]
n = len(M)
for name, R in [("clockwise", rotate_clockwise(M)),
                ("anticlockwise", rotate_anticlockwise(M))]:
    print(name + ":")
    for row in R:
        print("  ", row)

# Check the clockwise result against the formula, cell by cell
R = rotate_clockwise(M)
ok = all(R[j][n - 1 - i] == M[i][j] for i in range(n) for j in range(n))
print("every cell (i, j) landed on (j, n - 1 - i):", ok)
print("four clockwise turns give M back:",
      rotate_clockwise(rotate_clockwise(rotate_clockwise(R))) == M)
```

```text
clockwise:
   [7, 4, 1]
   [8, 5, 2]
   [9, 6, 3]
anticlockwise:
   [3, 6, 9]
   [2, 5, 8]
   [1, 4, 7]
every cell (i, j) landed on (j, n - 1 - i): True
four clockwise turns give M back: True
```

<!-- slide -->

```javascript
// Step 2, the finished version: rotate by two moves that are easy to check
// by eye. Clockwise: transpose, then reverse every row. Anticlockwise:
// transpose, then reverse the order of the rows. The check is step 1's
// formula, cell by cell.
const show = (r) => "[" + r.join(", ") + "]";
const transpose = (M) => M[0].map((_, j) => M.map((row) => row[j]));
const rotateClockwise = (M) =>
  transpose(M).map((row) => [...row].reverse());
const rotateAnticlockwise = (M) => transpose(M).reverse();

const M = [[1, 2, 3],
           [4, 5, 6],
           [7, 8, 9]];
const n = M.length;
for (const [name, R] of [["clockwise", rotateClockwise(M)],
                         ["anticlockwise", rotateAnticlockwise(M)]]) {
  console.log(name + ":");
  R.forEach((row) => console.log("  ", show(row)));
}

// Check the clockwise result against the formula, cell by cell
const R = rotateClockwise(M);
let ok = true;
for (let i = 0; i < n; i++) {
  for (let j = 0; j < n; j++) if (R[j][n - 1 - i] !== M[i][j]) ok = false;
}
console.log("every cell (i, j) landed on (j, n - 1 - i):",
  ok ? "True" : "False");
const back = rotateClockwise(rotateClockwise(rotateClockwise(R)));
console.log("four clockwise turns give M back:",
  JSON.stringify(back) === JSON.stringify(M) ? "True" : "False");
```

```text
clockwise:
   [7, 4, 1]
   [8, 5, 2]
   [9, 6, 3]
anticlockwise:
   [3, 6, 9]
   [2, 5, 8]
   [1, 4, 7]
every cell (i, j) landed on (j, n - 1 - i): True
four clockwise turns give M back: True
```

````

Both steps work in place on a square matrix (transpose above the diagonal, then reverse each row with two pointers), so a square image can be turned with O(1) extra space. The check at the end is worth copying into your own tests: four quarter turns must give the original back. Rotating an n × m matrix that is not square gives an m × n one, so it needs a new matrix; the next lecture practises rotation as an interview problem.

## Spiral order

Spiral order reads the outer ring clockwise (along the top row, down the right column, back along the bottom row, up the left column), then the next ring in, until every cell has been read once. Keep four **walls**: `top`, `bottom`, `left` and `right`. After walking a side, move its wall inwards by one.

### By hand

Read the 3 × 4 matrix with rows 1, 2, 3, 4 and 5, 6, 7, 8 and 9, 10, 11, 12 in spiral order.

<details>
<summary>Answer</summary>

**1, 2, 3, 4, 8, 12, 11, 10, 9, 5, 6, 7**: along the top row, down the right column, back along the bottom row, up the left column (to the 5), then the inner ring, which is just 6 and 7.

</details>

### Step 1: walk, and turn at the edge

Start at the top-left corner heading right. Read a cell and mark it as seen; when the next cell is off the matrix or already seen, turn right.

````carousel

```python
# Step 1: spiral order with a "seen" grid. Start at the top-left corner
# heading right. Read a cell and mark it; if the next cell is off the
# matrix or already seen, turn right (clockwise). Read n * m cells.
def spiral_seen(M):
    n, m = len(M), len(M[0])
    seen = [[False] * m for _ in range(n)]
    out = []
    i = j = 0
    di, dj = 0, 1
    for _ in range(n * m):
        out.append(M[i][j])
        seen[i][j] = True
        ni, nj = i + di, j + dj
        if not (0 <= ni < n and 0 <= nj < m) or seen[ni][nj]:
            di, dj = dj, -di       # turn right
            ni, nj = i + di, j + dj
        i, j = ni, nj
    return out


print(spiral_seen([[1, 2, 3, 4],
                   [5, 6, 7, 8],
                   [9, 10, 11, 12]]))
print(spiral_seen([[1, 2], [3, 4], [5, 6]]))      # taller than wide
print(spiral_seen([[1, 2, 3]]))                   # a single row
print("extra memory: a seen grid with as many cells as the matrix")
```

```text
[1, 2, 3, 4, 8, 12, 11, 10, 9, 5, 6, 7]
[1, 2, 4, 6, 5, 3]
[1, 2, 3]
extra memory: a seen grid with as many cells as the matrix
```

<!-- slide -->

```javascript
// Step 1: spiral order with a "seen" grid. Start at the top-left corner
// heading right. Read a cell and mark it; if the next cell is off the
// matrix or already seen, turn right (clockwise). Read n * m cells.
const show = (r) => "[" + r.join(", ") + "]";
function spiralSeen(M) {
  const n = M.length, m = M[0].length;
  const seen = Array.from({ length: n }, () => new Array(m).fill(false));
  const out = [];
  let i = 0, j = 0, di = 0, dj = 1;
  for (let k = 0; k < n * m; k++) {
    out.push(M[i][j]);
    seen[i][j] = true;
    let ni = i + di, nj = j + dj;
    if (!(ni >= 0 && ni < n && nj >= 0 && nj < m) || seen[ni][nj]) {
      [di, dj] = [dj, -di];        // turn right
      ni = i + di;
      nj = j + dj;
    }
    [i, j] = [ni, nj];
  }
  return out;
}

console.log(show(spiralSeen([[1, 2, 3, 4],
                             [5, 6, 7, 8],
                             [9, 10, 11, 12]])));
console.log(show(spiralSeen([[1, 2], [3, 4], [5, 6]]))); // taller than wide
console.log(show(spiralSeen([[1, 2, 3]])));              // a single row
console.log("extra memory: a seen grid with as many cells as the matrix");
```

```text
[1, 2, 3, 4, 8, 12, 11, 10, 9, 5, 6, 7]
[1, 2, 4, 6, 5, 3]
[1, 2, 3]
extra memory: a seen grid with as many cells as the matrix
```

````

It reads the three shapes correctly, including a matrix taller than wide and a single row. The price is a second grid of as many cells as the matrix, to hold the marks.

### Step 2: four walls instead of marks

Keep four **walls**, `top`, `bottom`, `left` and `right`: the rows and columns not yet read. After walking a side, move its wall inwards by one. There is nothing to mark.

<!-- play: spiral-walk -->

````carousel

```python
# Step 2, the finished version: spiral order with four walls and no seen
# grid. Walk the outer ring clockwise, then the next ring in; after each
# side, move that wall inwards by one. The two guards stop a thin matrix
# from reading a row or column twice.
def spiral(M):
    out = []
    top, bottom = 0, len(M) - 1
    left, right = 0, len(M[0]) - 1
    while top <= bottom and left <= right:
        for j in range(left, right + 1):          # along the top row
            out.append(M[top][j])
        top += 1
        for i in range(top, bottom + 1):          # down the right column
            out.append(M[i][right])
        right -= 1
        if top <= bottom:                         # a bottom row is left
            for j in range(right, left - 1, -1):
                out.append(M[bottom][j])
            bottom -= 1
        if left <= right:                         # a left column is left
            for i in range(bottom, top - 1, -1):
                out.append(M[i][left])
            left += 1
    return out

print(spiral([[1, 2, 3, 4],
              [5, 6, 7, 8],
              [9, 10, 11, 12]]))
print(spiral([[1, 2], [3, 4], [5, 6]]))           # taller than wide
print(spiral([[1, 2, 3]]))                        # a single row
```

```text
[1, 2, 3, 4, 8, 12, 11, 10, 9, 5, 6, 7]
[1, 2, 4, 6, 5, 3]
[1, 2, 3]
```

<!-- slide -->

```javascript
// Step 2, the finished version: spiral order with four walls and no seen
// grid. Walk the outer ring clockwise, then the next ring in; after each
// side, move that wall inwards by one. The two guards stop a thin matrix
// from reading a row or column twice.
const show = (r) => "[" + r.join(", ") + "]";
function spiral(M) {
  const out = [];
  let top = 0, bottom = M.length - 1;
  let left = 0, right = M[0].length - 1;
  while (top <= bottom && left <= right) {
    for (let j = left; j <= right; j++) out.push(M[top][j]);  // top row
    top++;
    for (let i = top; i <= bottom; i++) out.push(M[i][right]); // right
    right--;
    if (top <= bottom) {                          // a bottom row is left
      for (let j = right; j >= left; j--) out.push(M[bottom][j]);
      bottom--;
    }
    if (left <= right) {                          // a left column is left
      for (let i = bottom; i >= top; i--) out.push(M[i][left]);
      left++;
    }
  }
  return out;
}

console.log(show(spiral([[1, 2, 3, 4],
                         [5, 6, 7, 8],
                         [9, 10, 11, 12]])));
console.log(show(spiral([[1, 2], [3, 4], [5, 6]])));  // taller than wide
console.log(show(spiral([[1, 2, 3]])));               // a single row
```

```text
[1, 2, 3, 4, 8, 12, 11, 10, 9, 5, 6, 7]
[1, 2, 4, 6, 5, 3]
[1, 2, 3]
```

````

The two `if` guards are the part people forget. In a matrix that is wider than tall (or a single row), the top and bottom walls meet before the left and right ones: without the guard, the bottom row is read again backwards. Test spiral code on a single row, a single column and a non-square matrix before trusting it. The problem [Spiral Matrix](/practice/code/spiral-matrix/) is exactly this.

## Matrix multiplication

Adding two matrices of the same shape is cell by cell. **Multiplying** them is not. If A is n × m and B is m × p, then C = A × B is n × p, and

**C[i][j] = A[i][0] × B[0][j] + A[i][1] × B[1][j] + ... + A[i][m - 1] × B[m - 1][j]**

that is, row i of A against column j of B, multiplied pair by pair and added up (a **dot product**). The inner sizes must match (A's columns = B's rows); the outer sizes give the shape of the answer.

### By hand

A is the 2 × 3 matrix with rows 1, 2, 0 and 0, 3, 1, and B is the 3 × 2 matrix with rows 4, 1 and 2, 0 and 5, 6. What is the first row of A × B?

<details>
<summary>Answer</summary>

**8, 1**. The first cell is 1 × 4 + 2 × 2 + 0 × 5 = 8, and the second is 1 × 1 + 2 × 0 + 0 × 6 = 1.

</details>

### Step 1: three loops, from the definition

````carousel

```python
# Step 1: C = A x B straight from the definition. C[i][j] is row i of A
# times column j of B, item by item, added up. A is n x m, B must be
# m x p, and C is n x p. Three nested loops.
def multiply_plain(A, B):
    n, m, p = len(A), len(B), len(B[0])
    assert len(A[0]) == m, "columns of A must equal rows of B"
    C = [[0] * p for _ in range(n)]
    steps = 0
    for i in range(n):
        for j in range(p):
            for k in range(m):
                C[i][j] += A[i][k] * B[k][j]
                steps += 1
    return C, steps


A = [[1, 2, 0],
     [0, 3, 1]]                    # 2 x 3
B = [[4, 1],
     [2, 0],
     [5, 6]]                       # 3 x 2
C, steps = multiply_plain(A, B)
print("A x B =", C, " multiplications:", steps)
print("row 0 of A times column 0 of B: 1*4 + 2*2 + 0*5 =", 1*4 + 2*2 + 0*5)
n = 1000
print("two", n, "x", n, "matrices:", n ** 3, "multiplications")
```

```text
A x B = [[8, 1], [11, 6]]  multiplications: 12
row 0 of A times column 0 of B: 1*4 + 2*2 + 0*5 = 8
two 1000 x 1000 matrices: 1000000000 multiplications
```

<!-- slide -->

```javascript
// Step 1: C = A x B straight from the definition. C[i][j] is row i of A
// times column j of B, item by item, added up. A is n x m, B must be
// m x p, and C is n x p. Three nested loops.
const show = (M) => "[" + M.map((r) => "[" + r.join(", ") + "]")
  .join(", ") + "]";
function multiplyPlain(A, B) {
  const n = A.length, m = B.length, p = B[0].length;
  if (A[0].length !== m) throw new Error("columns of A and rows of B");
  const C = Array.from({ length: n }, () => new Array(p).fill(0));
  let steps = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < p; j++) {
      for (let k = 0; k < m; k++) {
        C[i][j] += A[i][k] * B[k][j];
        steps += 1;
      }
    }
  }
  return [C, steps];
}

const A = [[1, 2, 0],
           [0, 3, 1]];             // 2 x 3
const B = [[4, 1],
           [2, 0],
           [5, 6]];                // 3 x 2
const [C, steps] = multiplyPlain(A, B);
console.log("A x B =", show(C), " multiplications:", steps);
console.log("row 0 of A times column 0 of B: 1*4 + 2*2 + 0*5 =",
  1 * 4 + 2 * 2 + 0 * 5);
const n = 1000;
console.log("two", n, "x", n, "matrices:", n ** 3, "multiplications");
```

```text
A x B = [[8, 1], [11, 6]]  multiplications: 12
row 0 of A times column 0 of B: 1*4 + 2*2 + 0*5 = 8
two 1000 x 1000 matrices: 1000000000 multiplications
```

````

The answer is [[8, 1], [11, 6]] after 12 multiplications, as by hand. For two 1,000 × 1,000 matrices it is **a billion**.

### Step 2: reorder the loops, and skip the zeros

The same product with the loops ordered i, k, j has two advantages.

````carousel

```python
# Step 2, the finished version: the same product with the loops ordered
# i, k, j. The inner loop then walks a row of B and a row of C, the order
# they are stored in, and a zero in A[i][k] lets a whole row of B be
# skipped. Step 1 is kept as the check.
def multiply(A, B):
    n, m, p = len(A), len(B), len(B[0])
    assert len(A[0]) == m, "columns of A must equal rows of B"
    C = [[0] * p for _ in range(n)]
    steps = 0
    for i in range(n):
        for k in range(m):
            if A[i][k] == 0:       # a zero adds nothing: skip its row of B
                continue
            for j in range(p):
                C[i][j] += A[i][k] * B[k][j]
                steps += 1
    return C, steps

A = [[1, 2, 0],
     [0, 3, 1]]                    # 2 x 3
B = [[4, 1],
     [2, 0],
     [5, 6]]                       # 3 x 2
C, steps = multiply(A, B)
print("A x B =", C, " multiplications:", steps, "of", 2 * 3 * 2)
print("row 0 of A times column 0 of B: 1*4 + 2*2 + 0*5 =", 1*4 + 2*2 + 0*5)
D, _ = multiply(B, A)
print("B x A is 3 x 3, a different shape:", D)
I = [[1, 0], [0, 1]]
print("C x I == C:", multiply(C, I)[0] == C)


def multiply_plain(A, B):
    n, m, p = len(A), len(B), len(B[0])
    return [[sum(A[i][k] * B[k][j] for k in range(m)) for j in range(p)]
            for i in range(n)]


print("same as step 1:", multiply(A, B)[0] == multiply_plain(A, B))
n = 100                            # a sparse A: one nonzero in each row
S = [[2 if i == j else 0 for j in range(n)] for i in range(n)]
D = [[(i + j) % 7 + 1 for j in range(n)] for i in range(n)]
print("sparse A, dense B, n = 100: step 1", n ** 3,
      "multiplications, skipping zeros", multiply(S, D)[1])
print("same product:", multiply(S, D)[0] == multiply_plain(S, D))
```

```text
A x B = [[8, 1], [11, 6]]  multiplications: 8 of 12
row 0 of A times column 0 of B: 1*4 + 2*2 + 0*5 = 8
B x A is 3 x 3, a different shape: [[4, 11, 1], [2, 4, 0], [5, 28, 6]]
C x I == C: True
same as step 1: True
sparse A, dense B, n = 100: step 1 1000000 multiplications, skipping zeros 10000
same product: True
```

<!-- slide -->

```javascript
// Step 2, the finished version: the same product with the loops ordered
// i, k, j. The inner loop then walks a row of B and a row of C, the order
// they are stored in, and a zero in A[i][k] lets a whole row of B be
// skipped. Step 1 is kept as the check.
const showAll = (M) => "[" + M.map((r) => "[" + r.join(", ") + "]")
  .join(", ") + "]";
function multiply(A, B) {
  const n = A.length, m = B.length, p = B[0].length;
  if (A[0].length !== m) {
    throw new Error("columns of A must equal rows of B");
  }
  const C = Array.from({ length: n }, () => Array(p).fill(0));
  let steps = 0;
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < m; k++) {
      if (A[i][k] === 0) continue; // a zero adds nothing: skip its row of B
      for (let j = 0; j < p; j++) {
        C[i][j] += A[i][k] * B[k][j];
        steps++;
      }
    }
  }
  return [C, steps];
}

const A = [[1, 2, 0],
           [0, 3, 1]];             // 2 x 3
const B = [[4, 1],
           [2, 0],
           [5, 6]];                // 3 x 2
const [C, steps] = multiply(A, B);
console.log("A x B =", showAll(C), " multiplications:", steps, "of",
  2 * 3 * 2);
console.log("row 0 of A times column 0 of B: 1*4 + 2*2 + 0*5 =",
  1 * 4 + 2 * 2 + 0 * 5);
const [D] = multiply(B, A);
console.log("B x A is 3 x 3, a different shape:", showAll(D));
const I = [[1, 0], [0, 1]];
const same = JSON.stringify(multiply(C, I)[0]) === JSON.stringify(C);
console.log("C x I == C:", same ? "True" : "False");

const multiplyPlain = (A, B) => A.map((row) => B[0].map(
  (_, j) => row.reduce((s, x, k) => s + x * B[k][j], 0)));

console.log("same as step 1:",
  JSON.stringify(multiply(A, B)[0]) === JSON.stringify(multiplyPlain(A, B))
    ? "True" : "False");
const size = 100;                  // a sparse A: one nonzero in each row
const sparse = Array.from({ length: size }, (_, i) =>
  Array.from({ length: size }, (_, j) => (i === j ? 2 : 0)));
const dense = Array.from({ length: size }, (_, i) =>
  Array.from({ length: size }, (_, j) => ((i + j) % 7) + 1));
console.log("sparse A, dense B, n = 100: step 1", size ** 3,
  "multiplications, skipping zeros", multiply(sparse, dense)[1]);
const fast = JSON.stringify(multiply(sparse, dense)[0]);
const plain = JSON.stringify(multiplyPlain(sparse, dense));
console.log("same product:", fast === plain ? "True" : "False");
```

```text
A x B = [[8, 1], [11, 6]]  multiplications: 8 of 12
row 0 of A times column 0 of B: 1*4 + 2*2 + 0*5 = 8
B x A is 3 x 3, a different shape: [[4, 11, 1], [2, 4, 0], [5, 28, 6]]
C x I == C: True
same as step 1: True
sparse A, dense B, n = 100: step 1 1000000 multiplications, skipping zeros 10000
same product: True
```

````

Three facts every interviewer expects:

- **Cost.** Three nested loops do n × m × p multiplications: n³ for two n × n matrices. That is 10⁶ for n = 100 and 10⁹ for n = 1000, so doubling n makes it eight times slower.
- **Order matters.** A × B and B × A are usually different, and need not even have the same shape (above: 2 × 2 against 3 × 3). The **identity matrix** I (ones on the main diagonal, zeros elsewhere, met in lecture 8) is the exception: A × I = I × A = A.
- **Loop order.** With the loops ordered i, k, j, the inner loop walks a row of B and a row of C, which is the order they are stored in. It also makes zeros cheap: if `A[i][k]` is 0, the whole inner loop adds nothing and can be skipped. For a **sparse** matrix, where almost every value is 0, that skip can cut the work a hundredfold or more: the online-assessment problem below goes from 125 million multiplications to about a million.

## Reading before writing: set zeroes

"Wherever a cell is 0, set its whole row and column to 0." The tempting version writes zeros as soon as it finds one, while it is still scanning, and then finds its own zeros and keeps going.

### By hand

In the 3 × 4 matrix with rows 1, 2, 3, 4 and 5, 0, 7, 8 and 9, 10, 11, 12, which cells should become 0?

<details>
<summary>Answer</summary>

There is one 0, in row 1 and column 1. So the whole of row 1 (5, 0, 7, 8) and the whole of column 1 (2, 0, 10) become 0, and nothing else: the result has the rows 1, 0, 3, 4 and 0, 0, 0, 0 and 9, 0, 11, 12.

</details>

### Step 1: write as soon as a zero is found

````carousel

```python
# Step 1, the tempting version: wherever a cell holds 0, set its whole
# row and column to 0. Scan the matrix, and the moment a 0 is found,
# write zeros along its row and column.
def set_zeroes_wrong(M):
    n, m = len(M), len(M[0])
    for i in range(n):
        for j in range(m):
            if M[i][j] == 0:       # may be a zero this loop just wrote
                for k in range(m):
                    M[i][k] = 0
                for k in range(n):
                    M[k][j] = 0
    return M


M = [[1, 2, 3, 4],
     [5, 0, 7, 8],
     [9, 10, 11, 12]]
print("one pass, writing while reading:")
for row in set_zeroes_wrong(M):
    print("  ", row)
```

```text
one pass, writing while reading:
   [1, 0, 0, 0]
   [0, 0, 0, 0]
   [0, 0, 0, 0]
```

<!-- slide -->

```javascript
// Step 1, the tempting version: wherever a cell holds 0, set its whole
// row and column to 0. Scan the matrix, and the moment a 0 is found,
// write zeros along its row and column.
const show = (r) => "[" + r.join(", ") + "]";
function setZeroesWrong(M) {
  const n = M.length, m = M[0].length;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      if (M[i][j] === 0) {         // may be a zero this loop just wrote
        for (let k = 0; k < m; k++) M[i][k] = 0;
        for (let k = 0; k < n; k++) M[k][j] = 0;
      }
    }
  }
  return M;
}

const M = [[1, 2, 3, 4],
           [5, 0, 7, 8],
           [9, 10, 11, 12]];
console.log("one pass, writing while reading:");
setZeroesWrong(M).forEach((row) => console.log("  ", show(row)));
```

```text
one pass, writing while reading:
   [1, 0, 0, 0]
   [0, 0, 0, 0]
   [0, 0, 0, 0]
```

````

The result is wrong: the zero written into row 1 at column 0 is found by the scan, and writes zeros along **its** column, and so on until most of the matrix is 0.

### Step 2: read first, then write

Here is the fix, as a program: pass 1 only reads and remembers, pass 2 only writes.

````carousel

```python
# Step 2, the finished version: read everything first, remember what you
# found, then write. Pass 1 only reads and records the zero rows and the
# zero columns; pass 2 only writes. The check says what the answer must be.
def set_zeroes(M):
    n, m = len(M), len(M[0])
    zero_rows, zero_cols = set(), set()
    for i in range(n):             # pass 1: only read, and remember
        for j in range(m):
            if M[i][j] == 0:
                zero_rows.add(i)
                zero_cols.add(j)
    for i in range(n):             # pass 2: only write
        for j in range(m):
            if i in zero_rows or j in zero_cols:
                M[i][j] = 0
    return M


def grid():
    return [[1, 2, 3, 4],
            [5, 0, 7, 8],
            [9, 10, 11, 12]]


print("two passes:")
for row in set_zeroes(grid()):
    print("  ", row)
orig = grid()
done = set_zeroes(grid())
ok = all(done[i][j] == (0 if 0 in orig[i] or 0 in [r[j] for r in orig]
                        else orig[i][j])
         for i in range(3) for j in range(4))
print("every cell is 0 or unchanged, as the statement says:", ok)
```

```text
two passes:
   [1, 0, 3, 4]
   [0, 0, 0, 0]
   [9, 0, 11, 12]
every cell is 0 or unchanged, as the statement says: True
```

<!-- slide -->

```javascript
// Step 2, the finished version: read everything first, remember what you
// found, then write. Pass 1 only reads and records the zero rows and the
// zero columns; pass 2 only writes. The check says what the answer must be.
const show = (r) => "[" + r.join(", ") + "]";
function setZeroes(M) {
  const n = M.length, m = M[0].length;
  const zeroRows = new Set(), zeroCols = new Set();
  for (let i = 0; i < n; i++) {    // pass 1: only read, and remember
    for (let j = 0; j < m; j++) {
      if (M[i][j] === 0) { zeroRows.add(i); zeroCols.add(j); }
    }
  }
  for (let i = 0; i < n; i++) {    // pass 2: only write
    for (let j = 0; j < m; j++) {
      if (zeroRows.has(i) || zeroCols.has(j)) M[i][j] = 0;
    }
  }
  return M;
}

const grid = () => [[1, 2, 3, 4],
                    [5, 0, 7, 8],
                    [9, 10, 11, 12]];

console.log("two passes:");
setZeroes(grid()).forEach((row) => console.log("  ", show(row)));
const orig = grid();
const done = setZeroes(grid());
let ok = true;
for (let i = 0; i < 3; i++) {
  for (let j = 0; j < 4; j++) {
    const hit = orig[i].includes(0) || orig.some((r) => r[j] === 0);
    if (done[i][j] !== (hit ? 0 : orig[i][j])) ok = false;
  }
}
console.log("every cell is 0 or unchanged, as the statement says:",
  ok ? "True" : "False");
```

```text
two passes:
   [1, 0, 3, 4]
   [0, 0, 0, 0]
   [9, 0, 11, 12]
every cell is 0 or unchanged, as the statement says: True
```

````

The fix is a general rule for changing a structure based on what it contains: **read everything first, remember what you found, then write**. Here that is a set of zero rows and a set of zero columns, O(n + m) extra space. A well-known refinement keeps those marks in the first row and the first column of the matrix itself, for O(1) extra space; it needs care with the first row and column, which hold marks and data at the same time. The problem [Set Matrix Zeroes](/practice/code/set-matrix-zeroes/) asks for this.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| Building an n × m matrix | `[[0] * m for _ in range(n)]` | `[[0] * m] * n`: one row, n times |
| Shape | n = `len(M)`, m = `len(M[0])`, rows first | Assume square |
| Testing matrix code | Include a 1 × m, an n × 1 and an n × m case | Only square examples |
| Column totals | m totals, `totals[j] += M[i][j]` | n totals, or `M[j][i]` |
| One long diagonal | One loop: `M[i][i]` or `M[i][n - 1 - i]` | Two loops with an `if` |
| Both diagonals, odd n | Subtract the centre once | Count it twice |
| All diagonals | Group cells by i - j or i + j | Trace each one by hand |
| Transpose in place | Square only, swap cells with j > i | Swap every pair: undoes itself |
| Rotate clockwise | Transpose, then reverse each row | Work out (j, n - 1 - i) under pressure |
| Spiral order | Four walls, guard the bottom row and left column | Walk the bottom row when top > bottom |
| Matrix product | Rows of A times columns of B; n × m times m × p | Multiply cell by cell |
| Sparse product | Loops i, k, j; skip when `A[i][k] == 0` | Skip inside the innermost loop |
| Changing cells based on cells | Read all, record, then write | Write during the scan |
| Comparing matrices | Shapes first, then cells | `zip`, which drops the extra rows |

## Cheat sheet

| When you see | Think |
|---|---|
| A grid, a table, a board, an image | A list of rows; M[i][j] is row i, column j |
| Total per row or per column | One pass, n or m running totals |
| Main diagonal | i == j, one loop |
| Minor diagonal | i + j == n - 1, cell `M[i][n - 1 - i]` |
| Every diagonal or anti-diagonal | Group by i - j or i + j; n + m - 1 groups |
| Rows become columns | Transpose: (i, j) to (j, i), shape m × n |
| Quarter turn clockwise | Transpose, then reverse each row |
| Quarter turn anticlockwise | Transpose, then reverse the row order |
| Ring by ring | Spiral with four walls and two guards |
| A × B | Dot products; n × m times m × p is n × p; O(n m p) |
| Mostly zeros | Sparse: skip zero A[i][k] with loops i, k, j |
| Set rows and columns from cells | Two passes: read and record, then write |

## Real-world examples

- **Images.** A photo is a matrix of pixels. Turning it is a transpose plus a reversal; flipping it is a reversal of rows or of columns. Many phones store the picture as the sensor captured it and write the turn into an Exif **Orientation** tag, so the viewer rotates it on display. NumPy's `rot90` does the same job on arrays.
- **Spreadsheets and reports.** The "Total" column at the right of a sales table is the row sums, and the "Total" row at the bottom is the column sums. The grand total in the corner must equal both.
- **Game boards.** A tic-tac-toe program checks 3 rows, 3 columns and the 2 long diagonals for a win; Connect Four checks every diagonal, grouped by i - j and i + j.
- **Neural networks.** Every fully connected layer multiplies a matrix of inputs by a matrix of weights. Training a model spends most of its time multiplying matrices, which is why AI accelerators are built around doing exactly that quickly.
- **Graphs.** A network of n nodes can be stored as an n × n **adjacency matrix**: row sums are the out-degrees, column sums the in-degrees. Most real networks are sparse, which is why graph libraries store only the edges.
- **Classifiers.** A confusion matrix counts predictions by true class (row) and predicted class (column). Its main diagonal holds the correct predictions, so the diagonal sum divided by the total is the accuracy.
- **JPEG compression** turns each 8 × 8 block of an image into 64 frequency values and reads them in a zigzag along the anti-diagonals, from the coarse ones to the fine ones, so the many zeros at the fine end form one long run that compresses well.

## Practice

### 1. Shape and totals by hand

For M = [[5, 1, 8, 2], [7, 3, 9, 4], [6, 0, 2, 1]], give the shape, M[2][1], the row sums and the column sums. Check them against each other.

<details>
<summary>Answer</summary>

3 rows of 4 values: **3 × 4**. `M[2][1]` is row 2, column 1: **0**. Row sums: 5 + 1 + 8 + 2 = **16**, 7 + 3 + 9 + 4 = **23**, 6 + 0 + 2 + 1 = **9**. Column sums: 5 + 7 + 6 = **18**, 1 + 3 + 0 = **4**, 8 + 9 + 2 = **19**, 2 + 4 + 1 = **7**. Both add up to 48. There are 3 row sums and 4 column sums.

</details>

### 2. Which line is it on?

In the 4 × 4 matrix with the numbers 1 to 16 in reading order, list the cells with i + j = 3 and the cells with i - j = 1. Which kinds of line are they?

<details>
<summary>Answer</summary>

i + j = 3 is an anti-diagonal: (0, 3), (1, 2), (2, 1), (3, 0), holding **4, 7, 10, 13**, which is the whole minor diagonal (3 = n - 1). i - j = 1 is a diagonal just below the main one: (1, 0), (2, 1), (3, 2), holding **5, 10, 15**. The cell (2, 1), holding 10, is on both.

</details>

### 3. Transpose and turn a non-square matrix

Transpose [[1, 2, 3], [4, 5, 6]], then turn the original a quarter turn clockwise. What shapes do you get, and why can neither be done in place?

<details>
<summary>Answer</summary>

Transpose: **[[1, 4], [2, 5], [3, 6]]**, 3 × 2. Clockwise turn: transpose, then reverse each row: **[[4, 1], [5, 2], [6, 3]]**, also 3 × 2. Check: the top-left 1 should end up at the top-right, and it does. Both change the shape from 2 × 3 to 3 × 2, so the original list of 2 rows of 3 cannot hold the answer: a new matrix is needed.

</details>

### 4. Spiral by hand

Write the spiral order of [[1, 2, 3], [4, 5, 6], [7, 8, 9]], and the values of the four walls after the first ring.

<details>
<summary>Answer</summary>

The top row 1, 2, 3; the right column 6, 9; the bottom row 8, 7; the left column 4. Then the walls are top = 1, bottom = 1, left = 1, right = 1, and the next ring is the single cell 5. The order is **1, 2, 3, 6, 9, 8, 7, 4, 5**.

</details>

### 5. Multiply both ways

Compute A × B and B × A for A = [[2, 0], [1, 3]] and B = [[1, 4], [2, 5]].

<details>
<summary>Answer</summary>

A × B: row 0 of A (2, 0) against the columns of B gives 2 × 1 + 0 × 2 = 2 and 2 × 4 + 0 × 5 = 8; row 1 (1, 3) gives 1 + 6 = 7 and 4 + 15 = 19. **A × B = [[2, 8], [7, 19]]**. B × A: (1, 4) gives 2 + 4 = 6 and 0 + 12 = 12; (2, 5) gives 4 + 5 = 9 and 0 + 15 = 15. **B × A = [[6, 12], [9, 15]]**. Same shapes, different values: the order matters.

</details>

### 6. Set zeroes by hand

Apply "set the row and column of every 0 to 0" to [[1, 2, 0], [4, 5, 6], [0, 8, 9]], using only the zeros that were there at the start.

<details>
<summary>Answer</summary>

Read first: zeros at (0, 2) and (2, 0), so rows {0, 2} and columns {2, 0}. Then write: every cell in row 0 or 2, or in column 0 or 2, becomes 0. Only (1, 1) survives: **[[0, 0, 0], [0, 5, 0], [0, 0, 0]]**.

</details>

> [!check]
> - I can say the shape of a matrix, index any cell, and build one with independent rows
> - I can compute row and column totals in one pass, and test them on a matrix that is not square
> - I can read either long diagonal with one loop, and count the centre once when adding both
> - I can group all diagonals by i - j and all anti-diagonals by i + j
> - I can transpose any matrix into a new one, and a square one in place
> - I can rotate a square matrix 90 degrees either way with a transpose and a reversal
> - I can read a matrix in spiral order, including single rows and columns
> - I can multiply two matrices, state the shapes and the O(n m p) cost, and skip the zeros of a sparse one
> - I can explain why set-zeroes must read everything before writing anything

## Project: a grid toolkit

1. Write `winner(board)` for tic-tac-toe on an n × n board: return the player who fills a whole row, column or long diagonal, or `None`. Then extend it to Connect Four (4 in a line on a 6 × 7 board) using the i - j and i + j groups.
2. Write image operations on a matrix of numbers: `rotate_clockwise`, `rotate_anticlockwise`, `flip_horizontal` and `flip_vertical`. Test that four clockwise turns, and two flips of the same kind, give the original back, on square and non-square inputs.
3. Write `report(table)` that prints a sales table with a total for every row, a total for every column, and the grand total in the corner.
4. Time your matrix multiplication for n = 50, 100 and 200. Does the time grow by about 8 each time n doubles? Then fill A with 99% zeros and time it again, with and without the skip.

## Interview questions

> [!interview] "Rotate an n × n image by 90 degrees clockwise, in place."
> Transpose in place by swapping `M[i][j]` and `M[j][i]` for j > i only, then reverse each row with two pointers. O(n²) time, O(1) extra space. Explain why j > i: swapping every pair undoes each swap. For anticlockwise, reverse the row order after the transpose (or reverse each row first, then transpose). An alternative rotates four cells at a time, ring by ring. Check with four turns giving the original back.

> [!interview] "Return the values of an m × n matrix in spiral order."
> Keep four walls (top, bottom, left, right). Walk the top row and move top down, walk the right column and move right in, then walk the bottom row only if top <= bottom and the left column only if left <= right, moving those walls in too. Stop when the walls cross. O(m n) time, O(1) extra space besides the output. Test a single row, a single column and a non-square matrix.

> [!interview] "If a cell is 0, set its entire row and column to 0, in place."
> Do not write zeros while scanning, or they spread. First pass: record the zero rows and columns (two sets, O(m + n) space). Second pass: zero every cell whose row or column was recorded. For O(1) extra space, store the marks in the first row and first column, plus two flags saying whether that row and column themselves had a zero, and fill them last.

> [!interview] "Multiply two matrices. What does it cost, and what if they are mostly zeros?"
> A (n × m) times B (m × p) gives n × p, each cell a dot product of row i of A with column j of B: three loops, O(n m p), n³ for squares. It is not commutative. With the loops ordered i, k, j, skip the inner loop when A[i][k] is 0; real sparse libraries store only the nonzero values (CSR format) and touch nothing else. For big dense matrices, use a tuned library (NumPy, BLAS) or a GPU.

## Quiz

1. For M = [[4, 7], [2, 9], [5, 1]], what is M[1][0], and what is its shape?
   - A) 2, and 3 × 2
   - B) 7, and 3 × 2
   - C) 2, and 2 × 3
   - D) 9, and 3 × 2
2. Which cells are on the main diagonal of a square matrix?
   - A) i + j == n - 1
   - B) i == j
   - C) i == 0
   - D) j == n - 1
3. How many anti-diagonals (cells with equal i + j) does a 3 × 5 matrix have?
   - A) 5
   - B) 7
   - C) 8
   - D) 15
4. What is the shape of the transpose of a 2 × 4 matrix?
   - A) 2 × 4
   - B) 4 × 4
   - C) 4 × 2
   - D) 8 × 1
5. Which two steps rotate a square matrix 90 degrees clockwise?
   - A) Transpose, then reverse each row
   - B) Reverse each row, then reverse each column
   - C) Transpose, then transpose again
   - D) Reverse the order of the rows only
6. How many multiplications do three plain nested loops do to multiply two n × n matrices?
   - A) n
   - B) n²
   - C) n³
   - D) 2n

<details>
<summary>Show Answer Key</summary>

1. **A**: row 1 is [2, 9], and its first value is 2; there are 3 rows of 2 values.
2. **B**: the row equals the column; A) is the minor diagonal.
3. **B**: i + j runs from 0 to 2 + 4 = 6, which is n + m - 1 = 7 values.
4. **C**: rows and columns swap.
5. **A**: (i, j) goes to (j, i), then to (j, n - 1 - i).
6. **C**: n × n cells, each a dot product of n pairs.

</details>

For more practice, take the full quiz set [2D matrices: traversal, diagonals and transforms](/practice/quiz/matrices-traversal-and-transforms/) (16 questions, each with an explanation).

## Glossary

- **Matrix:** a grid of values in n rows and m columns; in code, a list of rows.
- **Shape:** the pair n × m, rows first.
- **Row-major order:** storing a matrix row after row in memory, as C and NumPy do.
- **Main diagonal:** the cells with i == j, top-left to bottom-right.
- **Minor diagonal (anti-diagonal):** the cells with i + j == n - 1, top-right to bottom-left; more generally, any set of cells with equal i + j.
- **Transpose:** the matrix with rows and columns swapped; (i, j) moves to (j, i).
- **Rotation by 90 degrees:** (i, j) moves to (j, n - 1 - i) clockwise; a transpose followed by reversing each row.
- **Spiral order:** reading the outer ring clockwise, then the next ring in.
- **Dot product:** the sum of the products of two equal-length lists, pair by pair.
- **Matrix multiplication:** C = A × B with C[i][j] the dot product of row i of A and column j of B.
- **Identity matrix:** ones on the main diagonal, zeros elsewhere; A × I = A.
- **Sparse matrix:** a matrix in which almost every value is zero, often stored as the nonzero values and their positions.

## Practice problems for this lecture

The problem map sets these for this lecture's day:

| Problem | Kind | Level | |
|---|---|---|---|
| Add the matrices | Code | Beginner | [Solve it now](/practice/code/add-the-matrices/) |
| Anti Diagonals | Code | Beginner | [Solve it now](/practice/code/anti-diagonals/) |
| Column Sum | Code | Beginner | [Solve it now](/practice/code/column-sum/) |
| Matrix Multiplication | Code | Intermediate | [Solve it now](/practice/code/matrix-multiplication/) |
| Matrix Subtraction | Code | Beginner | [Solve it now](/practice/code/matrix-subtraction/) |
| Matrix Transpose | Code | Beginner | [Solve it now](/practice/code/matrix-transpose/) |
| Are Matrices Same ? | Code | Beginner | [Solve it now](/practice/code/are-matrices-same/) |
| Matrix Scalar Product | Code | Beginner | [Solve it now](/practice/code/matrix-scalar-product/) |
| Minor Diagonal Sum | Code | Beginner | [Solve it now](/practice/code/minor-diagonal-sum/) |
| Row Sum | Code | Beginner | [Solve it now](/practice/code/row-sum/) |
| Row to Column Zero | Code | Intermediate | [Solve it now](/practice/code/set-matrix-zeroes/) (as Set Matrix Zeroes) |
| Main Diagonal Sum | Code | Beginner | [Solve it now](/practice/code/main-diagonal-sum/) |

And one more in the style of an online assessment:

| Problem | Level | |
|---|---|---|
| Sparse Matrix Product: multiply 500 × 500 matrices whose rows are almost all zeros, where three plain loops do 125 million multiplications (online assessment) | Intermediate | [Solve it now](/practice/code/sparse-matrix-product/) |

[Spiral Matrix](/practice/code/spiral-matrix/) practises the spiral walk from this lecture. Take the quiz set as well: [2D matrices: traversal, diagonals and transforms](/practice/quiz/matrices-traversal-and-transforms/) (16 questions).

## Go deeper on the site

- [Time Complexity 2](../05-time-complexity-2/README.md): lecture 8, where the identity and lower triangular matrices first appeared, with the problems [Is It Identity Matrix?](/practice/code/is-it-identity-matrix/) and [Lower Triangular Matrix](/practice/code/lower-triangular-matrix/)
- [Prefix Sums and Carry Forward 2](../09-prefix-sums-and-carry-forward-2/README.md): the previous lecture; prefix sums return in two dimensions in Arrays 2 (lecture 32)
- [Problems on Arrays](../11-problems-on-arrays/README.md): the next lecture, with Rotate Matrix, Spiral Order Matrix II and a search in a sorted matrix
- Related problems: [Spiral Matrix](/practice/code/spiral-matrix/), [Set Matrix Zeroes](/practice/code/set-matrix-zeroes/) and [Number of Islands](/practice/code/number-of-islands/) (a grid walked as a graph)
- The [problem map](/practice/problem-map/#lecture-13): this lecture's place in the program

## Further reading & sources

- [Matrix multiplication](https://en.wikipedia.org/wiki/Matrix_multiplication) (Wikipedia) - the definition, why it is not commutative, and the faster algorithms such as Strassen's.
- [Matrix multiplication as composition](https://www.3blue1brown.com/lessons/matrix-multiplication) (3Blue1Brown) - a visual explanation of what multiplying two matrices means.
- [Row- and column-major order](https://en.wikipedia.org/wiki/Row-_and_column-major_order) (Wikipedia) - how languages lay matrices out in memory, and why loop order matters.
- [Transpose](https://en.wikipedia.org/wiki/Transpose) (Wikipedia) - the transpose and its properties.
- [numpy.rot90](https://numpy.org/doc/stable/reference/generated/numpy.rot90.html) (NumPy documentation) - rotating arrays by quarter turns in a library.
- [Sparse matrix](https://en.wikipedia.org/wiki/Sparse_matrix) (Wikipedia) and [scipy.sparse](https://docs.scipy.org/doc/scipy/reference/sparse.html) (SciPy documentation) - storage formats such as CSR, and sparse matrices in Python.
- [Exif](https://en.wikipedia.org/wiki/Exif) (Wikipedia) - the photo metadata standard, including the Orientation tag.
- [Eight queens puzzle](https://en.wikipedia.org/wiki/Eight_queens_puzzle) (Wikipedia) - where rows, columns and both kinds of diagonal must all be checked.

## Next

Previous: [Prefix Sums and Carry Forward 2](../09-prefix-sums-and-carry-forward-2/README.md) · Next: [Problems on Arrays](../11-problems-on-arrays/README.md) · Track overview: [Track: Problem Solving Foundations 1](../README.md)
