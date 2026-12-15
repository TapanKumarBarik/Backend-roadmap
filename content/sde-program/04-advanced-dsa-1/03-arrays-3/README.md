# Arrays 3

<!-- hero: matrices -->
**Track 04: Advanced DSA 1 · Lecture 33 of 182 · Day 34** · Prerequisites: [2D Matrices](../../02-problem-solving-foundations-1/10-2d-matrices/README.md) (lecture 13): rows, columns and shape; [Problems on Arrays](../../02-problem-solving-foundations-1/11-problems-on-arrays/README.md) (lecture 14): the staircase search and the spiral; [Arrays 2](../02-arrays-2/README.md) (lecture 32): prefix sums in disguise

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/04-advanced-dsa-1/03-arrays-3.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **A 2D prefix sum `S` makes the sum of any rectangle four lookups:** `S[r2+1][c2+1] - S[r1][c2+1] - S[r2+1][c1] + S[r1][c1]`. For rows 1 to 2 and columns 1 to 2 of the grid of 1 to 16 it is 54 - 6 - 15 + 1 = 34.
> 2. **The best B × B square is the same four lookups at every position.** On a 1,000 × 1,000 matrix with B = 500 the slow way looks at 62,750,250,000 cells and the prefix sums take 2,004,004 steps.
> 3. **The sum of all the submatrices is a sum over cells:** the cell (i, j) is in `(i + 1)(j + 1)(n - i)(m - j)` of them. For [[1, 2], [3, 4]] every cell is in 4 and the total is 40.
> 4. **Max Distance: only a prefix minimum can start the best pair and only a suffix maximum can end it,** so two pointers walk the two lists once. For [34, 8, 10, 3, 2, 80, 30, 33, 1] the answer is 6.
> 5. **Swaps: to bring the items that are at most B together, slide a window of that many places and count its bad items; to sort a permutation, swap n minus the number of cycles times; to search a matrix sorted both ways, start at a corner and throw away a row or a column at each step.**

## Roadmap

[Arrays 2](../02-arrays-2/README.md) found that the sum of any stretch is a difference of prefix sums. This lecture takes the idea into two dimensions (the sum of a rectangle, the best square, the sum of every submatrix), and then adds three problems of a different kind: the farthest pair with the first item not larger than the second, bringing items together with the fewest swaps, and sorting a permutation with the fewest swaps. It ends with the search of a matrix that is sorted along its rows and its columns.

Each problem is taught the same way as in the last two lectures, so that you can find the next one yourself: **by hand** on a tiny input, then **the slow way** with its cost counted, then **one change at a time**, each step checked against the one before, with the **finished version last**.

The day has eight problems in the problem map. Spiral Order Matrix II and the search in a matrix sorted by rows and columns are on the site already, from the lecture on problems on arrays. Six are new: Sub-matrix Sum Queries, Sum of all Submatrices, Maximum Sum Square SubMatrix, Max Distance, Minimum Swaps and Minimum Swaps 2. The map gives a one-line description of each problem and not its statement, so the statements on the site are our own.

After this lecture you will be able to:

- build the 2D prefix sums of a matrix, and read the sum of any rectangle from four of them
- find the largest sum of a B × B square, and say what the slow way costs
- add up all the submatrices by counting how many contain each cell
- find the largest `j - i` with `A[i] <= A[j]` with a prefix minimum and a suffix maximum
- find the fewest swaps to bring the small items together, with a sliding window
- find the fewest swaps to sort a permutation, by counting its cycles
- search a matrix sorted along its rows and its columns in at most n + m steps

> [!key] The sum of a rectangle is four lookups in the 2D prefix sums (add the big block, take away the strip above and the strip to the left, put back the corner that both took away), so the best square needs one lookup per position, and the sum of all the submatrices is a sum over the cells with each cell counted by the number of submatrices that hold it. The farthest pair uses only the prefix minima and the suffix maxima, with two pointers; the fewest swaps to gather the items that are at most B is the fewest bad items in a window of that many places; the fewest swaps to sort a permutation is its length minus its number of cycles; and a matrix sorted both ways is searched from a corner, throwing away a row or a column at each step.

## A story: the photo album

A photo album has a spreadsheet of brightness values, one for each pixel of a small picture. (The album is made up, to show an idea.) A friend asks for the total brightness of a rectangle of the picture, again and again, for different rectangles. Adding up the pixels of each rectangle takes as long as the rectangle is big. But if the spreadsheet has a second table, in which each cell holds the total of everything above and to the left of it, then any rectangle is four lookups, whatever its size, as an area on a map is the big area less the two strips that stick out and plus the corner that was taken off twice.

Everything in this lecture is some version of "do the work once, and make each question a few lookups", and of "ask what the slow way repeats".

## Rectangles from prefix sums

A matrix of numbers is given, and many queries, each a rectangle: rows `r1` to `r2` and columns `c1` to `c2`, counted from 0, both ends included. The task is the sum of each rectangle.

### By hand

In the grid of the numbers 1 to 16, written in four rows of four (the first row is 1, 2, 3, 4 and the last is 13, 14, 15, 16), what is the sum of the rectangle of rows 1 to 2 and columns 1 to 2?

<details>
<summary>Answer</summary>

The cells are 6, 7, 10 and 11, which add up to **34**.

</details>

### Step 1: add up the cells

````carousel

```python
# Step 1, the slow way: a query is a rectangle, rows r1..r2 and columns
# c1..c2 (counted from 0, both ends included). Add up its cells.
def rect_sum(m, r1, c1, r2, c2):
    total, looked = 0, 0
    for i in range(r1, r2 + 1):
        for j in range(c1, c2 + 1):
            total += m[i][j]
            looked += 1
    return total, looked


m = [[1, 2, 3, 4],
     [5, 6, 7, 8],
     [9, 10, 11, 12],
     [13, 14, 15, 16]]
for r1, c1, r2, c2 in ((1, 1, 2, 2), (2, 0, 3, 1), (0, 0, 3, 3)):
    total, looked = rect_sum(m, r1, c1, r2, c2)
    print(f"rows {r1}..{r2}, columns {c1}..{c2}: sum {total}, "
          f"{looked} cells looked at")
n = 1000
print("one query on a", n, "x", n, "matrix can look at", n * n, "cells")
```

```text
rows 1..2, columns 1..2: sum 34, 4 cells looked at
rows 2..3, columns 0..1: sum 46, 4 cells looked at
rows 0..3, columns 0..3: sum 136, 16 cells looked at
one query on a 1000 x 1000 matrix can look at 1000000 cells
```

<!-- slide -->

```javascript
// Step 1, the slow way: a query is a rectangle, rows r1..r2 and columns
// c1..c2 (counted from 0, both ends included). Add up its cells.
function rectSum(m, r1, c1, r2, c2) {
  let [total, looked] = [0, 0];
  for (let i = r1; i <= r2; i++) {
    for (let j = c1; j <= c2; j++) {
      total += m[i][j];
      looked++;
    }
  }
  return [total, looked];
}

const m = [[1, 2, 3, 4],
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16]];
for (const [r1, c1, r2, c2] of [[1, 1, 2, 2], [2, 0, 3, 1], [0, 0, 3, 3]]) {
  const [total, looked] = rectSum(m, r1, c1, r2, c2);
  console.log(`rows ${r1}..${r2}, columns ${c1}..${c2}: sum ${total}, ` +
    `${looked} cells looked at`);
}
const n = 1000;
console.log("one query on a", n, "x", n, "matrix can look at", n * n,
  "cells");
```

```text
rows 1..2, columns 1..2: sum 34, 4 cells looked at
rows 2..3, columns 0..1: sum 46, 4 cells looked at
rows 0..3, columns 0..3: sum 136, 16 cells looked at
one query on a 1000 x 1000 matrix can look at 1000000 cells
```

````

It is right, and a rectangle of 4 cells looks at 4, one of 8 cells at 8, and the whole grid at 16. The last line is the trouble: one query on a 1,000 × 1,000 matrix can look at **1,000,000** cells, and there are many queries.

### Step 2: a prefix sum for every row

We already know how to add up a stretch of one row: with the row's prefix sums it is one subtraction. So build the prefix sums of each row once. The part of row `i` from column `c1` to `c2` is `R[i][c2 + 1] - R[i][c1]`, and a query takes one subtraction for each **row** of the rectangle, not one addition for each cell.

````carousel

```python
# Step 2: a row's cells can be added up from the row's prefix sums: the
# part of row i from column c1 to c2 is R[i][c2 + 1] - R[i][c1]. A query
# is now one subtraction a ROW, not one addition a cell.
def row_prefixes(m):
    out = []
    for row in m:
        prefix = [0]
        for x in row:
            prefix.append(prefix[-1] + x)
        out.append(prefix)
    return out


def rect_sum(r, r1, c1, r2, c2):
    total = 0
    for i in range(r1, r2 + 1):
        total += r[i][c2 + 1] - r[i][c1]
    return total, r2 - r1 + 1


m = [[1, 2, 3, 4],
     [5, 6, 7, 8],
     [9, 10, 11, 12],
     [13, 14, 15, 16]]
r = row_prefixes(m)
print("row prefixes:")
for row in r:
    print("  ", row)
for r1, c1, r2, c2 in ((1, 1, 2, 2), (2, 0, 3, 1), (0, 0, 3, 3)):
    total, rows = rect_sum(r, r1, c1, r2, c2)
    print(f"rows {r1}..{r2}, columns {c1}..{c2}: sum {total}, "
          f"{rows} rows looked at")

seed = 5
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    h, w = 1 + seed % 6, 1 + (seed // 7) % 6
    grid = []
    for _ in range(h):
        row = []
        for _ in range(w):
            seed = (seed * 75 + 74) % 65537
            row.append(seed % 21 - 10)
        grid.append(row)
    pre = row_prefixes(grid)
    for r1 in range(h):
        for r2 in range(r1, h):
            for c1 in range(w):
                for c2 in range(c1, w):
                    slow = sum(grid[i][j] for i in range(r1, r2 + 1)
                               for j in range(c1, c2 + 1))
                    wrong += rect_sum(pre, r1, c1, r2, c2)[0] != slow
print("every rectangle of 300 random grids against step 1:", wrong, "wrong")
```

```text
row prefixes:
   [0, 1, 3, 6, 10]
   [0, 5, 11, 18, 26]
   [0, 9, 19, 30, 42]
   [0, 13, 27, 42, 58]
rows 1..2, columns 1..2: sum 34, 2 rows looked at
rows 2..3, columns 0..1: sum 46, 2 rows looked at
rows 0..3, columns 0..3: sum 136, 4 rows looked at
every rectangle of 300 random grids against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2: a row's cells can be added up from the row's prefix sums: the
// part of row i from column c1 to c2 is R[i][c2 + 1] - R[i][c1]. A query
// is now one subtraction a ROW, not one addition a cell.
function rowPrefixes(m) {
  return m.map((row) => {
    const prefix = [0];
    for (const x of row) prefix.push(prefix[prefix.length - 1] + x);
    return prefix;
  });
}

function rectSum(r, r1, c1, r2, c2) {
  let total = 0;
  for (let i = r1; i <= r2; i++) total += r[i][c2 + 1] - r[i][c1];
  return [total, r2 - r1 + 1];
}

const m = [[1, 2, 3, 4],
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16]];
const r = rowPrefixes(m);
console.log("row prefixes:");
for (const row of r) console.log("  ", "[" + row.join(", ") + "]");
for (const [r1, c1, r2, c2] of [[1, 1, 2, 2], [2, 0, 3, 1], [0, 0, 3, 3]]) {
  const [total, rows] = rectSum(r, r1, c1, r2, c2);
  console.log(`rows ${r1}..${r2}, columns ${c1}..${c2}: sum ${total}, ` +
    `${rows} rows looked at`);
}

let seed = 5;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const h = 1 + (seed % 6);
  const w = 1 + (Math.floor(seed / 7) % 6);
  const grid = [];
  for (let i = 0; i < h; i++) {
    const row = [];
    for (let j = 0; j < w; j++) {
      seed = (seed * 75 + 74) % 65537;
      row.push((seed % 21) - 10);
    }
    grid.push(row);
  }
  const pre = rowPrefixes(grid);
  for (let r1 = 0; r1 < h; r1++) {
    for (let r2 = r1; r2 < h; r2++) {
      for (let c1 = 0; c1 < w; c1++) {
        for (let c2 = c1; c2 < w; c2++) {
          let slow = 0;
          for (let i = r1; i <= r2; i++) {
            for (let j = c1; j <= c2; j++) slow += grid[i][j];
          }
          if (rectSum(pre, r1, c1, r2, c2)[0] !== slow) wrong++;
        }
      }
    }
  }
}
console.log("every rectangle of 300 random grids against step 1:", wrong,
  "wrong");
```

```text
row prefixes:
   [0, 1, 3, 6, 10]
   [0, 5, 11, 18, 26]
   [0, 9, 19, 30, 42]
   [0, 13, 27, 42, 58]
rows 1..2, columns 1..2: sum 34, 2 rows looked at
rows 2..3, columns 0..1: sum 46, 2 rows looked at
rows 0..3, columns 0..3: sum 136, 4 rows looked at
every rectangle of 300 random grids against step 1: 0 wrong
```

````

The table shows the row prefix sums, and the three queries give the same sums as step 1: 34, 46 and 136, with 2, 2 and 4 rows looked at, instead of 4, 4 and 16 cells. The check is every rectangle of 300 random grids against step 1. Better, but a query still takes as many steps as the rectangle has rows. Can the rows be added up once as well?

### Step 3: prefix sums in both directions

Let `S[i][j]` be the sum of the whole block of rows 0 to i - 1 and columns 0 to j - 1 (the block that starts at the top-left corner). A block is made of three smaller ones and the cell: add the block above (`S[i][j + 1]`), add the block to the left (`S[i + 1][j]`), take away the corner they share, which was counted twice (`S[i][j]`), and add the cell. So `S` is built in one pass over the matrix.

A rectangle is a block with two strips cut off. Take the block that goes down to the rectangle's bottom-right corner, take away the strip above the rectangle, take away the strip to its left, and put back the corner that both strips contained, which was taken away twice. Four lookups.

<!-- play: rect-sums -->
````carousel

```python
# Step 3, the finished version: prefix sums in both directions. S[i][j] is
# the sum of the whole block of rows 0..i-1 and columns 0..j-1. A block
# is built from three smaller ones and the cell: add the block above,
# add the block to the left, take away the corner they share (it was
# counted twice), add the cell. A rectangle is the big block with the
# strip above it and the strip to its left cut away, and the corner
# those two cuts share put back: four lookups, however big it is.
def build(m):
    h, w = len(m), len(m[0])
    s = [[0] * (w + 1) for _ in range(h + 1)]
    for i in range(h):
        for j in range(w):
            s[i + 1][j + 1] = m[i][j] + s[i][j + 1] + s[i + 1][j] - s[i][j]
    return s


def rect_sum(s, r1, c1, r2, c2):
    return s[r2 + 1][c2 + 1] - s[r1][c2 + 1] - s[r2 + 1][c1] + s[r1][c1]


m = [[1, 2, 3, 4],
     [5, 6, 7, 8],
     [9, 10, 11, 12],
     [13, 14, 15, 16]]
s = build(m)
print("S:")
for row in s:
    print("  ", row)
for r1, c1, r2, c2 in ((1, 1, 2, 2), (2, 0, 3, 1), (0, 0, 3, 3)):
    print(f"rows {r1}..{r2}, columns {c1}..{c2}: sum",
          rect_sum(s, r1, c1, r2, c2))
print("(1, 1, 2, 2) = S[3][3] - S[1][3] - S[3][1] + S[1][1] =",
      s[3][3], "-", s[1][3], "-", s[3][1], "+", s[1][1])

seed = 5
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    h, w = 1 + seed % 6, 1 + (seed // 7) % 6
    grid = []
    for _ in range(h):
        row = []
        for _ in range(w):
            seed = (seed * 75 + 74) % 65537
            row.append(seed % 21 - 10)
        grid.append(row)
    s = build(grid)
    for r1 in range(h):
        for r2 in range(r1, h):
            for c1 in range(w):
                for c2 in range(c1, w):
                    slow = sum(grid[i][j] for i in range(r1, r2 + 1)
                               for j in range(c1, c2 + 1))
                    wrong += rect_sum(s, r1, c1, r2, c2) != slow
print("every rectangle of 300 random grids against step 1:", wrong, "wrong")
print("for 1000 x 1000: build", 1000 * 1000, "cells once, then 4 lookups")
```

```text
S:
   [0, 0, 0, 0, 0]
   [0, 1, 3, 6, 10]
   [0, 6, 14, 24, 36]
   [0, 15, 33, 54, 78]
   [0, 28, 60, 96, 136]
rows 1..2, columns 1..2: sum 34
rows 2..3, columns 0..1: sum 46
rows 0..3, columns 0..3: sum 136
(1, 1, 2, 2) = S[3][3] - S[1][3] - S[3][1] + S[1][1] = 54 - 6 - 15 + 1
every rectangle of 300 random grids against step 1: 0 wrong
for 1000 x 1000: build 1000000 cells once, then 4 lookups
```

<!-- slide -->

```javascript
// Step 3, the finished version: prefix sums in both directions. S[i][j] is
// the sum of the whole block of rows 0..i-1 and columns 0..j-1. A block
// is built from three smaller ones and the cell: add the block above,
// add the block to the left, take away the corner they share (it was
// counted twice), add the cell. A rectangle is the big block with the
// strip above it and the strip to its left cut away, and the corner
// those two cuts share put back: four lookups, however big it is.
function build(m) {
  const [h, w] = [m.length, m[0].length];
  const s = Array.from({ length: h + 1 }, () => new Array(w + 1).fill(0));
  for (let i = 0; i < h; i++) {
    for (let j = 0; j < w; j++) {
      s[i + 1][j + 1] = m[i][j] + s[i][j + 1] + s[i + 1][j] - s[i][j];
    }
  }
  return s;
}

const rectSum = (s, r1, c1, r2, c2) =>
  s[r2 + 1][c2 + 1] - s[r1][c2 + 1] - s[r2 + 1][c1] + s[r1][c1];

const m = [[1, 2, 3, 4],
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16]];
const s = build(m);
console.log("S:");
for (const row of s) console.log("  ", "[" + row.join(", ") + "]");
for (const [r1, c1, r2, c2] of [[1, 1, 2, 2], [2, 0, 3, 1], [0, 0, 3, 3]]) {
  console.log(`rows ${r1}..${r2}, columns ${c1}..${c2}: sum`,
    rectSum(s, r1, c1, r2, c2));
}
console.log("(1, 1, 2, 2) = S[3][3] - S[1][3] - S[3][1] + S[1][1] =",
  s[3][3], "-", s[1][3], "-", s[3][1], "+", s[1][1]);

let seed = 5;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const h = 1 + (seed % 6);
  const w = 1 + (Math.floor(seed / 7) % 6);
  const grid = [];
  for (let i = 0; i < h; i++) {
    const row = [];
    for (let j = 0; j < w; j++) {
      seed = (seed * 75 + 74) % 65537;
      row.push((seed % 21) - 10);
    }
    grid.push(row);
  }
  const sums = build(grid);
  for (let r1 = 0; r1 < h; r1++) {
    for (let r2 = r1; r2 < h; r2++) {
      for (let c1 = 0; c1 < w; c1++) {
        for (let c2 = c1; c2 < w; c2++) {
          let slow = 0;
          for (let i = r1; i <= r2; i++) {
            for (let j = c1; j <= c2; j++) slow += grid[i][j];
          }
          if (rectSum(sums, r1, c1, r2, c2) !== slow) wrong++;
        }
      }
    }
  }
}
console.log("every rectangle of 300 random grids against step 1:", wrong,
  "wrong");
console.log("for 1000 x 1000: build", 1000 * 1000,
  "cells once, then 4 lookups");
```

```text
S:
   [0, 0, 0, 0, 0]
   [0, 1, 3, 6, 10]
   [0, 6, 14, 24, 36]
   [0, 15, 33, 54, 78]
   [0, 28, 60, 96, 136]
rows 1..2, columns 1..2: sum 34
rows 2..3, columns 0..1: sum 46
rows 0..3, columns 0..3: sum 136
(1, 1, 2, 2) = S[3][3] - S[1][3] - S[3][1] + S[1][1] = 54 - 6 - 15 + 1
every rectangle of 300 random grids against step 1: 0 wrong
for 1000 x 1000: build 1000000 cells once, then 4 lookups
```

````

The first table is `S` for the grid of 1 to 16, with a row and a column of zeros in front (so that a rectangle at the edge has a block of nothing to take away). The query of rows 1 to 2 and columns 1 to 2 is `S[3][3] - S[1][3] - S[3][1] + S[1][1]` = 54 - 6 - 15 + 1 = **34**, the printed line. Each query is four lookups, and the check is every rectangle of 300 random grids against step 1. The build is one pass over the matrix: for 1,000 × 1,000 it is a million cells once, and after that each query is four lookups.

## The largest square

**Maximum Sum Square SubMatrix** asks for the largest sum of any `B × B` square of an `n × m` matrix.

### By hand

For the matrix [[1, -2, 3], [4, 5, -6], [-7, 8, 9]] and B = 2, which 2 × 2 square has the largest sum?

<details>
<summary>Answer</summary>

There are four squares. The one at the top-left corner adds up to 1 - 2 + 4 + 5 = 8, the one at the top-right to -2 + 3 + 5 - 6 = 0, the one at the bottom-left to 4 + 5 - 7 + 8 = 10, and the one at the bottom-right to 5 - 6 + 8 + 9 = **16**, the best.

</details>

### Step 1: add up every square

Try every position of the square and add its `B × B` cells up.

````carousel

```python
# Step 1, the slow way: the largest sum of any b x b square. Try every
# position of the square and add its b * b cells up.
def best_square(m, b):
    best, at, looked = None, (0, 0), 0
    for i in range(len(m) - b + 1):
        for j in range(len(m[0]) - b + 1):
            total = 0
            for x in range(i, i + b):
                for y in range(j, j + b):
                    total += m[x][y]
                    looked += 1
            if best is None or total > best:
                best, at = total, (i, j)
    return best, at, looked


m = [[1, 2, -3, 4],
     [5, -6, 7, 8],
     [-9, 10, 11, 12],
     [13, 14, -15, 16]]
for b in (1, 2, 3):
    best, at, looked = best_square(m, b)
    print(f"b = {b}: best {best} with its top-left corner at {at};",
          looked, "cells looked at")
n, b = 1000, 500
print("a", n, "x", n, "matrix, b =", b, ":", (n - b + 1) ** 2 * b * b,
      "cells looked at")
```

```text
b = 1: best 16 with its top-left corner at (3, 3); 16 cells looked at
b = 2: best 38 with its top-left corner at (1, 2); 36 cells looked at
b = 3: best 57 with its top-left corner at (1, 1); 36 cells looked at
a 1000 x 1000 matrix, b = 500 : 62750250000 cells looked at
```

<!-- slide -->

```javascript
// Step 1, the slow way: the largest sum of any b x b square. Try every
// position of the square and add its b * b cells up.
function bestSquare(m, b) {
  let [best, at, looked] = [null, [0, 0], 0];
  for (let i = 0; i + b <= m.length; i++) {
    for (let j = 0; j + b <= m[0].length; j++) {
      let total = 0;
      for (let x = i; x < i + b; x++) {
        for (let y = j; y < j + b; y++) {
          total += m[x][y];
          looked++;
        }
      }
      if (best === null || total > best) [best, at] = [total, [i, j]];
    }
  }
  return [best, at, looked];
}

const m = [[1, 2, -3, 4],
  [5, -6, 7, 8],
  [-9, 10, 11, 12],
  [13, 14, -15, 16]];
for (const b of [1, 2, 3]) {
  const [best, at, looked] = bestSquare(m, b);
  console.log(`b = ${b}: best ${best} with its top-left corner at ` +
    `(${at.join(", ")}); ${looked} cells looked at`);
}
const [n, b] = [1000, 500];
console.log("a", n, "x", n, "matrix, b =", b, ":", (n - b + 1) ** 2 * b * b,
  "cells looked at");
```

```text
b = 1: best 16 with its top-left corner at (3, 3); 16 cells looked at
b = 2: best 38 with its top-left corner at (1, 2); 36 cells looked at
b = 3: best 57 with its top-left corner at (1, 1); 36 cells looked at
a 1000 x 1000 matrix, b = 500 : 62750250000 cells looked at
```

````

The table shows the best square for B = 1, 2 and 3 of a 4 × 4 matrix, with its top-left corner, and the number of cells looked at: 36 for B = 2 (nine squares of 4 cells). The last line is the cost for 1,000 × 1,000 and B = 500: **62,750,250,000** cells, because there are 501² positions and each adds up 500² cells.

### Step 2: a square is a rectangle

The sum of a square is the sum of a rectangle, and with the 2D prefix sums that is four lookups, whatever B is. So the cost of a position no longer depends on the size of the square.

````carousel

```python
# Step 2, the finished version: the sum of a square is a rectangle sum,
# and with the 2D prefix sums of the last section that is four lookups.
# So every position costs the same, however big b is.
def build(m):
    h, w = len(m), len(m[0])
    s = [[0] * (w + 1) for _ in range(h + 1)]
    for i in range(h):
        for j in range(w):
            s[i + 1][j + 1] = m[i][j] + s[i][j + 1] + s[i + 1][j] - s[i][j]
    return s


def best_square(m, b):
    s = build(m)
    best, at = None, (0, 0)
    for i in range(len(m) - b + 1):
        for j in range(len(m[0]) - b + 1):
            total = (s[i + b][j + b] - s[i][j + b]
                     - s[i + b][j] + s[i][j])
            if best is None or total > best:
                best, at = total, (i, j)
    return best, at


def slow(m, b):
    return max(sum(m[x][y] for x in range(i, i + b)
                   for y in range(j, j + b))
               for i in range(len(m) - b + 1)
               for j in range(len(m[0]) - b + 1))


m = [[1, 2, -3, 4],
     [5, -6, 7, 8],
     [-9, 10, 11, 12],
     [13, 14, -15, 16]]
for b in (1, 2, 3):
    print(f"b = {b}: best, top-left corner:", best_square(m, b))

seed = 12
wrong = 0
for _ in range(300):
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
    b = 1 + seed % min(h, w)
    wrong += best_square(grid, b)[0] != slow(grid, b)
print("300 random grids against step 1:", wrong, "wrong")
n, b = 1000, 500
print("a", n, "x", n, "matrix, b =", b, ":", n * n + (n - b + 1) ** 2 * 4,
      "steps")
```

```text
b = 1: best, top-left corner: (16, (3, 3))
b = 2: best, top-left corner: (38, (1, 2))
b = 3: best, top-left corner: (57, (1, 1))
300 random grids against step 1: 0 wrong
a 1000 x 1000 matrix, b = 500 : 2004004 steps
```

<!-- slide -->

```javascript
// Step 2, the finished version: the sum of a square is a rectangle sum,
// and with the 2D prefix sums of the last section that is four lookups.
// So every position costs the same, however big b is.
function build(m) {
  const [h, w] = [m.length, m[0].length];
  const s = Array.from({ length: h + 1 }, () => new Array(w + 1).fill(0));
  for (let i = 0; i < h; i++) {
    for (let j = 0; j < w; j++) {
      s[i + 1][j + 1] = m[i][j] + s[i][j + 1] + s[i + 1][j] - s[i][j];
    }
  }
  return s;
}

function bestSquare(m, b) {
  const s = build(m);
  let [best, at] = [null, [0, 0]];
  for (let i = 0; i + b <= m.length; i++) {
    for (let j = 0; j + b <= m[0].length; j++) {
      const total = s[i + b][j + b] - s[i][j + b] - s[i + b][j] +
        s[i][j];
      if (best === null || total > best) [best, at] = [total, [i, j]];
    }
  }
  return [best, at];
}

function slow(m, b) {
  let best = -Infinity;
  for (let i = 0; i + b <= m.length; i++) {
    for (let j = 0; j + b <= m[0].length; j++) {
      let total = 0;
      for (let x = i; x < i + b; x++) {
        for (let y = j; y < j + b; y++) total += m[x][y];
      }
      best = Math.max(best, total);
    }
  }
  return best;
}

const m = [[1, 2, -3, 4],
  [5, -6, 7, 8],
  [-9, 10, 11, 12],
  [13, 14, -15, 16]];
for (const b of [1, 2, 3]) {
  const [best, at] = bestSquare(m, b);
  const corner = "(" + at.join(", ") + ")";
  console.log(`b = ${b}: best, top-left corner: (${best}, ${corner})`);
}

let seed = 12;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const h = 1 + (seed % 7);
  const w = 1 + (Math.floor(seed / 7) % 7);
  const grid = [];
  for (let i = 0; i < h; i++) {
    const row = [];
    for (let j = 0; j < w; j++) {
      seed = (seed * 75 + 74) % 65537;
      row.push((seed % 21) - 10);
    }
    grid.push(row);
  }
  seed = (seed * 75 + 74) % 65537;
  const b = 1 + (seed % Math.min(h, w));
  if (bestSquare(grid, b)[0] !== slow(grid, b)) wrong++;
}
console.log("300 random grids against step 1:", wrong, "wrong");
const [n, b] = [1000, 500];
console.log("a", n, "x", n, "matrix, b =", b, ":",
  n * n + (n - b + 1) ** 2 * 4, "steps");
```

```text
b = 1: best, top-left corner: (16, (3, 3))
b = 2: best, top-left corner: (38, (1, 2))
b = 3: best, top-left corner: (57, (1, 1))
300 random grids against step 1: 0 wrong
a 1000 x 1000 matrix, b = 500 : 2004004 steps
```

````

The answers are the same as step 1 for B = 1, 2 and 3 (16, 38 and 57), and the check is 300 random grids. The program builds `S` once and does four lookups for each position: for 1,000 × 1,000 and B = 500 that is **2,004,004** steps (a million to build and four for each of the 251,001 positions), against 62 billion.

## Every submatrix at once

**Sum of all Submatrices** asks for the sum, over every submatrix of an `n × m` matrix, of the sum of that submatrix.

### By hand

For [[1, 2], [3, 4]], list all the submatrices and add up their sums.

<details>
<summary>Answer</summary>

There are 9: four single cells (sums 1, 2, 3, 4: total 10), two rows ([1, 2] = 3 and [3, 4] = 7: total 10), two columns ([1, 3] = 4 and [2, 4] = 6: total 10), and the whole matrix (10). The total is 10 + 10 + 10 + 10 = **40**.

</details>

### Step 1: try every pair of corners

A submatrix is a top-left corner `(r1, c1)` and a bottom-right corner `(r2, c2)` at or below it and to the right. Add each one up, with the 2D prefix sums of the first section so that each costs four lookups, and add them all.

````carousel

```python
# Step 1, the slow way: every submatrix is a pair of corners, a top-left
# (r1, c1) and a bottom-right (r2, c2) at or below and to the right of
# it. Add each one up (with the 2D prefix sums of the first section, so
# that each costs four lookups) and add them all.
def build(m):
    h, w = len(m), len(m[0])
    s = [[0] * (w + 1) for _ in range(h + 1)]
    for i in range(h):
        for j in range(w):
            s[i + 1][j + 1] = m[i][j] + s[i][j + 1] + s[i + 1][j] - s[i][j]
    return s


def all_submatrices(m):
    s = build(m)
    h, w = len(m), len(m[0])
    total, count = 0, 0
    for r1 in range(h):
        for r2 in range(r1, h):
            for c1 in range(w):
                for c2 in range(c1, w):
                    total += s[r2 + 1][c2 + 1] - s[r1][c2 + 1]
                    total += s[r1][c1] - s[r2 + 1][c1]
                    count += 1
    return total, count


m = [[1, 2],
     [3, 4]]
total, count = all_submatrices(m)
print("matrix:", m)
print("submatrices:", count, " sum of all their sums:", total)
n = 1000
print("for a", n, "x", n, "matrix:", (n * (n + 1) // 2) ** 2,
      "submatrices")
```

```text
matrix: [[1, 2], [3, 4]]
submatrices: 9  sum of all their sums: 40
for a 1000 x 1000 matrix: 250500250000 submatrices
```

<!-- slide -->

```javascript
// Step 1, the slow way: every submatrix is a pair of corners, a top-left
// (r1, c1) and a bottom-right (r2, c2) at or below and to the right of
// it. Add each one up (with the 2D prefix sums of the first section, so
// that each costs four lookups) and add them all.
function build(m) {
  const [h, w] = [m.length, m[0].length];
  const s = Array.from({ length: h + 1 }, () => new Array(w + 1).fill(0));
  for (let i = 0; i < h; i++) {
    for (let j = 0; j < w; j++) {
      s[i + 1][j + 1] = m[i][j] + s[i][j + 1] + s[i + 1][j] - s[i][j];
    }
  }
  return s;
}

function allSubmatrices(m) {
  const s = build(m);
  const [h, w] = [m.length, m[0].length];
  let [total, count] = [0, 0];
  for (let r1 = 0; r1 < h; r1++) {
    for (let r2 = r1; r2 < h; r2++) {
      for (let c1 = 0; c1 < w; c1++) {
        for (let c2 = c1; c2 < w; c2++) {
          total += s[r2 + 1][c2 + 1] - s[r1][c2 + 1];
          total += s[r1][c1] - s[r2 + 1][c1];
          count++;
        }
      }
    }
  }
  return [total, count];
}

const m = [[1, 2],
  [3, 4]];
const [total, count] = allSubmatrices(m);
const rows = m.map((r) => "[" + r.join(", ") + "]");
console.log("matrix:", "[" + rows.join(", ") + "]");
console.log("submatrices:", count, " sum of all their sums:", total);
const n = 1000;
console.log("for a", n, "x", n, "matrix:", ((n * (n + 1)) / 2) ** 2,
  "submatrices");
```

```text
matrix: [[1, 2], [3, 4]]
submatrices: 9  sum of all their sums: 40
for a 1000 x 1000 matrix: 250500250000 submatrices
```

````

For the 2 × 2 matrix it finds the 9 submatrices and the total 40. There are n(n + 1)/2 × m(m + 1)/2 submatrices, which is **250,500,250,000** for 1,000 × 1,000, far too many even at four lookups each.

### Step 2: count the submatrices for each cell

Turn it round: instead of adding each submatrix, ask how many submatrices contain each cell. This is the contribution technique of [Subarrays](../../02-problem-solving-foundations-1/07-subarrays/README.md) in two dimensions. A submatrix holds the cell `(i, j)` when its top-left corner is at or above and to the left of it, which is `(i + 1) × (j + 1)` choices, and its bottom-right corner is at or below and to the right, which is `(n - i) × (m - j)` choices. So the cell's value is added `(i + 1)(j + 1)(n - i)(m - j)` times.

````carousel

```python
# Step 2, the finished version: do not add the submatrices, count them
# per cell. A submatrix holds the cell (i, j) when its top-left corner is
# at or above and to the left of it, and its bottom-right corner is at or
# below and to the right: (i + 1) * (j + 1) choices for the first corner
# and (n - i) * (m - j) for the second. So each cell is added that many
# times, and the total is a sum over cells.
def all_submatrices(m):
    h, w = len(m), len(m[0])
    total = 0
    for i in range(h):
        for j in range(w):
            total += m[i][j] * (i + 1) * (j + 1) * (h - i) * (w - j)
    return total


def slow(m):
    h, w = len(m), len(m[0])
    total = 0
    for r1 in range(h):
        for r2 in range(r1, h):
            for c1 in range(w):
                for c2 in range(c1, w):
                    total += sum(m[i][j] for i in range(r1, r2 + 1)
                                 for j in range(c1, c2 + 1))
    return total


h = w = 3
print("times each cell of a 3 x 3 matrix is counted:")
for i in range(h):
    print("  ", [(i + 1) * (j + 1) * (h - i) * (w - j) for j in range(w)])
m = [[1, 2],
     [3, 4]]
print("[[1, 2], [3, 4]]: each cell 4 times:", all_submatrices(m))

seed = 14
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    h, w = 1 + seed % 6, 1 + (seed // 7) % 6
    grid = []
    for _ in range(h):
        row = []
        for _ in range(w):
            seed = (seed * 75 + 74) % 65537
            row.append(seed % 21 - 10)
        grid.append(row)
    wrong += all_submatrices(grid) != slow(grid)
print("300 random grids against step 1:", wrong, "wrong")
n = 100
print("100 x 100 of ones:", all_submatrices([[1] * n for _ in range(n)]),
      "=", (n * (n + 1) * (n + 2) // 6) ** 2)
```

```text
times each cell of a 3 x 3 matrix is counted:
   [9, 12, 9]
   [12, 16, 12]
   [9, 12, 9]
[[1, 2], [3, 4]]: each cell 4 times: 40
300 random grids against step 1: 0 wrong
100 x 100 of ones: 29480890000 = 29480890000
```

<!-- slide -->

```javascript
// Step 2, the finished version: do not add the submatrices, count them
// per cell. A submatrix holds the cell (i, j) when its top-left corner is
// at or above and to the left of it, and its bottom-right corner is at or
// below and to the right: (i + 1) * (j + 1) choices for the first corner
// and (n - i) * (m - j) for the second. So each cell is added that many
// times, and the total is a sum over cells.
function allSubmatrices(m) {
  const [h, w] = [m.length, m[0].length];
  let total = 0;
  for (let i = 0; i < h; i++) {
    for (let j = 0; j < w; j++) {
      total += m[i][j] * (i + 1) * (j + 1) * (h - i) * (w - j);
    }
  }
  return total;
}

function slow(m) {
  const [h, w] = [m.length, m[0].length];
  let total = 0;
  for (let r1 = 0; r1 < h; r1++) {
    for (let r2 = r1; r2 < h; r2++) {
      for (let c1 = 0; c1 < w; c1++) {
        for (let c2 = c1; c2 < w; c2++) {
          for (let i = r1; i <= r2; i++) {
            for (let j = c1; j <= c2; j++) total += m[i][j];
          }
        }
      }
    }
  }
  return total;
}

console.log("times each cell of a 3 x 3 matrix is counted:");
for (let i = 0; i < 3; i++) {
  const row = [0, 1, 2].map((j) => (i + 1) * (j + 1) * (3 - i) * (3 - j));
  console.log("  ", "[" + row.join(", ") + "]");
}
console.log("[[1, 2], [3, 4]]: each cell 4 times:",
  allSubmatrices([[1, 2], [3, 4]]));

let seed = 14;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const h = 1 + (seed % 6);
  const w = 1 + (Math.floor(seed / 7) % 6);
  const grid = [];
  for (let i = 0; i < h; i++) {
    const row = [];
    for (let j = 0; j < w; j++) {
      seed = (seed * 75 + 74) % 65537;
      row.push((seed % 21) - 10);
    }
    grid.push(row);
  }
  if (allSubmatrices(grid) !== slow(grid)) wrong++;
}
console.log("300 random grids against step 1:", wrong, "wrong");
const n = 100;
const ones = Array.from({ length: n }, () => new Array(n).fill(1));
console.log("100 x 100 of ones:", allSubmatrices(ones), "=",
  ((n * (n + 1) * (n + 2)) / 6) ** 2);
```

```text
times each cell of a 3 x 3 matrix is counted:
   [9, 12, 9]
   [12, 16, 12]
   [9, 12, 9]
[[1, 2], [3, 4]]: each cell 4 times: 40
300 random grids against step 1: 0 wrong
100 x 100 of ones: 29480890000 = 29480890000
```

````

The first table is the count for each cell of a 3 × 3 matrix: the centre is in 16 submatrices and the corners in 9. For [[1, 2], [3, 4]] every cell is in 4, and the total is 4 × (1 + 2 + 3 + 4) = **40**, as step 1 found. The check is step 1 on 300 random grids, and the last line is a 100 × 100 matrix of ones: the total is `(n(n + 1)(n + 2)/6)²` = 171,700² = 29,480,890,000, the same from the loops and from the formula. This is one pass over the cells, O(nm).

## The farthest pair

**Max Distance** gives a list `A` and asks for the largest `j - i` over all pairs of indexes with `i <= j` and `A[i] <= A[j]`.

### By hand

For [3, 5, 4, 2], which pair of indexes gives the largest `j - i` with `A[i] <= A[j]`?

<details>
<summary>Answer</summary>

The pair (0, 2): 3 <= 4, and the distance is 2. The pair (0, 1) has 3 <= 5 and the distance 1; the other pairs with `i < j` have a larger first item (5 > 4, 5 > 2, 4 > 2, and 3 > 2). The answer is **2**.

</details>

### Step 1: try every pair

````carousel

```python
# Step 1, the slow way. Largest j - i over all pairs i <= j with
# A[i] <= A[j]: try every pair.
def slow(a):
    best, looked = 0, 0
    for i in range(len(a)):
        for j in range(i, len(a)):
            looked += 1
            if a[i] <= a[j]:
                best = max(best, j - i)
    return best, looked


a = [34, 8, 10, 3, 2, 80, 30, 33, 1]
best, looked = slow(a)
print("list:", a)
print("largest j - i:", best, " pairs looked at:", looked)
print("for n = 100000 that would be", 100000 * 100001 // 2, "pairs")
```

```text
list: [34, 8, 10, 3, 2, 80, 30, 33, 1]
largest j - i: 6  pairs looked at: 45
for n = 100000 that would be 5000050000 pairs
```

<!-- slide -->

```javascript
// Step 1, the slow way. Largest j - i over all pairs i <= j with
// A[i] <= A[j]: try every pair.
function slow(a) {
  let [best, looked] = [0, 0];
  for (let i = 0; i < a.length; i++) {
    for (let j = i; j < a.length; j++) {
      looked++;
      if (a[i] <= a[j]) best = Math.max(best, j - i);
    }
  }
  return [best, looked];
}

const a = [34, 8, 10, 3, 2, 80, 30, 33, 1];
const [best, looked] = slow(a);
console.log("list:", "[" + a.join(", ") + "]");
console.log("largest j - i:", best, " pairs looked at:", looked);
console.log("for n = 100000 that would be", (100000 * 100001) / 2, "pairs");
```

```text
list: [34, 8, 10, 3, 2, 80, 30, 33, 1]
largest j - i: 6  pairs looked at: 45
for n = 100000 that would be 5000050000 pairs
```

````

For the list [34, 8, 10, 3, 2, 80, 30, 33, 1] the answer is 6, after looking at 45 pairs. The cost for n = 100,000 is **5,000,050,000** pairs.

### Step 2: only some indexes can be the best

Two observations make most pairs useless. For the left end `i`: if an **earlier** item is not larger than `A[i]`, then that earlier index is a start that is at least as good, and further to the left. So a good `i` has nothing smaller or equal before it, and only the running minimum of the prefix matters: `lo[i]` = the smallest of `A[0..i]`. In the same way a good right end `j` has nothing larger or equal after it, and only the running maximum of the suffix matters: `hi[j]` = the largest of `A[j..n-1]`.

Now `lo` never rises as `i` grows, and `hi` never rises as `j` grows, so two pointers can walk them once. If `lo[i] <= hi[j]`, the pair is possible and `j` moves right to look for a farther one; if not, `i` moves right to find a smaller start.

````carousel

```python
# Step 2, the finished version. Two observations. A good left end i has
# nothing smaller before it: if an earlier item is smaller or equal, it is
# at least as good a start, and further left. So only the running minimum
# of the prefix matters: lo[i] = min(a[0..i]). In the same way a good
# right end j has nothing larger after it: hi[j] = max(a[j..n-1]).
# Both lists fall (lo) or rise (hi) as we move, so two pointers walk
# them once: if lo[i] <= hi[j], i can reach j and j moves out; if not,
# i moves on.
def max_distance(a):
    n = len(a)
    lo, hi = [0] * n, [0] * n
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
    return best, lo, hi


def slow(a):
    return max(j - i for i in range(len(a)) for j in range(i, len(a))
               if a[i] <= a[j])


a = [34, 8, 10, 3, 2, 80, 30, 33, 1]
best, lo, hi = max_distance(a)
print("list:", a)
print("lo:  ", lo, " (smallest so far)")
print("hi:  ", hi, " (largest from here on)")
print("largest j - i:", best)

seed = 2
wrong = 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    items = []
    for _ in range(1 + seed % 12):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 15)
    wrong += max_distance(items)[0] != slow(items)
print("500 random lists against step 1:", wrong, "wrong")
big = list(range(100000, 50000, -1)) + list(range(50000))
print("n = 100000, a fall and then a rise:", max_distance(big)[0],
      "(about 3 * n steps)")
```

```text
list: [34, 8, 10, 3, 2, 80, 30, 33, 1]
lo:   [34, 8, 8, 3, 2, 2, 2, 2, 1]  (smallest so far)
hi:   [80, 80, 80, 80, 80, 80, 33, 33, 1]  (largest from here on)
largest j - i: 6
500 random lists against step 1: 0 wrong
n = 100000, a fall and then a rise: 49999 (about 3 * n steps)
```

<!-- slide -->

```javascript
// Step 2, the finished version. Two observations. A good left end i has
// nothing smaller before it: if an earlier item is smaller or equal, it is
// at least as good a start, and further left. So only the running minimum
// of the prefix matters: lo[i] = min(a[0..i]). In the same way a good
// right end j has nothing larger after it: hi[j] = max(a[j..n-1]).
// Both lists fall (lo) or rise (hi) as we move, so two pointers walk
// them once: if lo[i] <= hi[j], i can reach j and j moves out; if not,
// i moves on.
function maxDistance(a) {
  const n = a.length;
  const lo = new Array(n);
  const hi = new Array(n);
  lo[0] = a[0];
  for (let i = 1; i < n; i++) lo[i] = Math.min(lo[i - 1], a[i]);
  hi[n - 1] = a[n - 1];
  for (let j = n - 2; j >= 0; j--) hi[j] = Math.max(hi[j + 1], a[j]);
  let [i, j, best] = [0, 0, 0];
  while (i < n && j < n) {
    if (lo[i] <= hi[j]) {
      best = Math.max(best, j - i);
      j++;
    } else {
      i++;
    }
  }
  return [best, lo, hi];
}

function slow(a) {
  let best = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = i; j < a.length; j++) {
      if (a[i] <= a[j]) best = Math.max(best, j - i);
    }
  }
  return best;
}

const show = (xs) => "[" + xs.join(", ") + "]";
const a = [34, 8, 10, 3, 2, 80, 30, 33, 1];
const [best, lo, hi] = maxDistance(a);
console.log("list:", show(a));
console.log("lo:  ", show(lo), " (smallest so far)");
console.log("hi:  ", show(hi), " (largest from here on)");
console.log("largest j - i:", best);

let seed = 2;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const count = 1 + (seed % 12);
  const items = [];
  for (let k = 0; k < count; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push(seed % 15);
  }
  if (maxDistance(items)[0] !== slow(items)) wrong++;
}
console.log("500 random lists against step 1:", wrong, "wrong");
const fall = Array.from({ length: 50000 }, (_, i) => 100000 - i);
const big = fall.concat(Array.from({ length: 50000 }, (_, i) => i));
console.log("n = 100000, a fall and then a rise:", maxDistance(big)[0],
  "(about 3 * n steps)");
```

```text
list: [34, 8, 10, 3, 2, 80, 30, 33, 1]
lo:   [34, 8, 8, 3, 2, 2, 2, 2, 1]  (smallest so far)
hi:   [80, 80, 80, 80, 80, 80, 33, 33, 1]  (largest from here on)
largest j - i: 6
500 random lists against step 1: 0 wrong
n = 100000, a fall and then a rise: 49999 (about 3 * n steps)
```

````

The tables show the two lists for the example: `lo` falls from 34 to 1, and `hi` is 80 until the 80 is passed and then falls. The pointers find the answer 6, which is index 1 (the 8) and index 7 (the 33): 8 <= 33. The check is step 1 on 500 random lists. The second-last line is a list that falls for 50,000 items and then rises: the answer is 49,999, from the rising half. The work is three passes of n steps, for any n.

## Swaps and a window

**Minimum Swaps** gives a list `A` and a number `B`, and asks for the fewest swaps (of **any** two items, not only neighbours) that bring all the items that are at most `B` together, side by side.

### By hand

For [2, 1, 5, 6, 3] and B = 3, how many swaps?

<details>
<summary>Answer</summary>

Three items are at most 3 (the 2, the 1 and the 3), so they must end up in a block of 3 places. The block can be the first three places, [2, 1, 5], which holds 2 good items and 1 bad one (the 5): **one swap**, the 5 with the 3, brings them together. The other windows hold 2 bad items.

</details>

### Step 1: count the bad items of every window

The items at most `B` are the **good** ones, and there are `k` of them. They must fill some block of `k` places. In a window of `k` places, each bad item (greater than B) needs one swap, with a good item that is outside the window. So the answer is the **fewest bad items in any window of k places**. Count each window's bad items from scratch.

````carousel

```python
# Step 1, the slow way. Bring all the items that are <= B together, by
# swapping ANY two items. If k items are <= B ("good"), they must end up
# in one block of k places. A window of k places already holds some good
# items and some bad ones (> B); each swap can bring one good item in and
# send one bad item out. So the answer is the FEWEST bad items in any
# window of k places. Count the bad items of every window from scratch.
def min_swaps(a, b):
    k = sum(1 for x in a if x <= b)
    if k == 0:
        return 0, 0, []
    counts, looked = [], 0
    for i in range(len(a) - k + 1):
        bad = 0
        for x in a[i:i + k]:
            looked += 1
            bad += x > b
        counts.append(bad)
    return min(counts), looked, counts


for a, b in (([2, 1, 5, 6, 3], 3), ([1, 12, 10, 3, 14, 10, 5], 8),
             ([5, 6, 7], 3), ([1, 2, 3], 5)):
    swaps, looked, counts = min_swaps(a, b)
    print(f"{str(a):26s} B = {b}: bad per window {counts}, swaps {swaps}")
n, k = 100000, 50000
print("for n = 100000 and k = 50000:", (n - k + 1) * k, "items looked at")
```

```text
[2, 1, 5, 6, 3]            B = 3: bad per window [1, 2, 2], swaps 1
[1, 12, 10, 3, 14, 10, 5]  B = 8: bad per window [2, 2, 2, 2, 2], swaps 2
[5, 6, 7]                  B = 3: bad per window [], swaps 0
[1, 2, 3]                  B = 5: bad per window [0], swaps 0
for n = 100000 and k = 50000: 2500050000 items looked at
```

<!-- slide -->

```javascript
// Step 1, the slow way. Bring all the items that are <= B together, by
// swapping ANY two items. If k items are <= B ("good"), they must end up
// in one block of k places. A window of k places already holds some good
// items and some bad ones (> B); each swap can bring one good item in and
// send one bad item out. So the answer is the FEWEST bad items in any
// window of k places. Count the bad items of every window from scratch.
function minSwaps(a, b) {
  const k = a.filter((x) => x <= b).length;
  if (k === 0) return [0, 0, []];
  const counts = [];
  let looked = 0;
  for (let i = 0; i + k <= a.length; i++) {
    let bad = 0;
    for (const x of a.slice(i, i + k)) {
      looked++;
      bad += x > b ? 1 : 0;
    }
    counts.push(bad);
  }
  return [Math.min(...counts), looked, counts];
}

const cases = [[[2, 1, 5, 6, 3], 3], [[1, 12, 10, 3, 14, 10, 5], 8],
  [[5, 6, 7], 3], [[1, 2, 3], 5]];
for (const [a, b] of cases) {
  const [swaps, , counts] = minSwaps(a, b);
  console.log(`[${a.join(", ")}]`.padEnd(26), `B = ${b}: bad per window ` +
    `[${counts.join(", ")}], swaps ${swaps}`);
}
const [n, k] = [100000, 50000];
console.log("for n = 100000 and k = 50000:", (n - k + 1) * k,
  "items looked at");
```

```text
[2, 1, 5, 6, 3]            B = 3: bad per window [1, 2, 2], swaps 1
[1, 12, 10, 3, 14, 10, 5]  B = 8: bad per window [2, 2, 2, 2, 2], swaps 2
[5, 6, 7]                  B = 3: bad per window [], swaps 0
[1, 2, 3]                  B = 5: bad per window [0], swaps 0
for n = 100000 and k = 50000: 2500050000 items looked at
```

````

The table gives the bad items per window and the answer: [2, 1, 5, 6, 3] has the windows 1, 2, 2 and the answer 1; [1, 12, 10, 3, 14, 10, 5] with B = 8 has five windows of 2 and the answer 2; with no good item, or all good, the answer is 0. Each window is counted again: for n = 100,000 and k = 50,000 it is **2,500,050,000** looks.

### Step 2: slide the window

Moving the window one place to the right drops the item that leaves and takes the item that arrives, so the number of bad items changes by at most one: add 1 if the new item is bad, take 1 if the old one was. Two checks per move, and one pass.

````carousel

```python
# Step 2, the finished version: slide the window. Moving it one place to
# the right drops the item that leaves and takes the item that arrives,
# so the number of bad items changes by at most one and is updated with
# two checks, not recounted. One pass.
def min_swaps(a, b):
    k = sum(1 for x in a if x <= b)
    if k == 0:
        return 0, []
    bad = sum(1 for x in a[:k] if x > b)
    counts = [bad]
    for i in range(k, len(a)):
        bad += (a[i] > b) - (a[i - k] > b)
        counts.append(bad)
    return min(counts), counts


def slow(a, b):
    k = sum(1 for x in a if x <= b)
    if k == 0:
        return 0
    return min(sum(1 for x in a[i:i + k] if x > b)
               for i in range(len(a) - k + 1))


for a, b in (([2, 1, 5, 6, 3], 3), ([1, 12, 10, 3, 14, 10, 5], 8),
             ([5, 6, 7], 3), ([1, 2, 3], 5)):
    swaps, counts = min_swaps(a, b)
    print(f"{str(a):26s} B = {b}: bad per window {counts}, swaps {swaps}")

seed = 15
wrong = 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    items = []
    for _ in range(1 + seed % 12):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 10)
    seed = (seed * 75 + 74) % 65537
    limit = seed % 10
    wrong += min_swaps(items, limit)[0] != slow(items, limit)
print("500 random lists against step 1:", wrong, "wrong")
big = [1] * 25000 + [9] * 50000 + [1] * 25000
print("100000 items, 50000 good:", min_swaps(big, 5)[0], "swaps")
```

```text
[2, 1, 5, 6, 3]            B = 3: bad per window [1, 2, 2], swaps 1
[1, 12, 10, 3, 14, 10, 5]  B = 8: bad per window [2, 2, 2, 2, 2], swaps 2
[5, 6, 7]                  B = 3: bad per window [], swaps 0
[1, 2, 3]                  B = 5: bad per window [0], swaps 0
500 random lists against step 1: 0 wrong
100000 items, 50000 good: 25000 swaps
```

<!-- slide -->

```javascript
// Step 2, the finished version: slide the window. Moving it one place to
// the right drops the item that leaves and takes the item that arrives,
// so the number of bad items changes by at most one and is updated with
// two checks, not recounted. One pass.
function minSwaps(a, b) {
  const k = a.filter((x) => x <= b).length;
  if (k === 0) return [0, []];
  let bad = a.slice(0, k).filter((x) => x > b).length;
  const counts = [bad];
  for (let i = k; i < a.length; i++) {
    bad += (a[i] > b ? 1 : 0) - (a[i - k] > b ? 1 : 0);
    counts.push(bad);
  }
  return [Math.min(...counts), counts];
}

function slow(a, b) {
  const k = a.filter((x) => x <= b).length;
  if (k === 0) return 0;
  let best = Infinity;
  for (let i = 0; i + k <= a.length; i++) {
    best = Math.min(best, a.slice(i, i + k).filter((x) => x > b).length);
  }
  return best;
}

const cases = [[[2, 1, 5, 6, 3], 3], [[1, 12, 10, 3, 14, 10, 5], 8],
  [[5, 6, 7], 3], [[1, 2, 3], 5]];
for (const [a, b] of cases) {
  const [swaps, counts] = minSwaps(a, b);
  console.log(`[${a.join(", ")}]`.padEnd(26), `B = ${b}: bad per window ` +
    `[${counts.join(", ")}], swaps ${swaps}`);
}

let seed = 15;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const count = 1 + (seed % 12);
  const items = [];
  for (let q = 0; q < count; q++) {
    seed = (seed * 75 + 74) % 65537;
    items.push(seed % 10);
  }
  seed = (seed * 75 + 74) % 65537;
  const limit = seed % 10;
  if (minSwaps(items, limit)[0] !== slow(items, limit)) wrong++;
}
console.log("500 random lists against step 1:", wrong, "wrong");
const big = [...new Array(25000).fill(1), ...new Array(50000).fill(9),
  ...new Array(25000).fill(1)];
console.log("100000 items, 50000 good:", minSwaps(big, 5)[0], "swaps");
```

```text
[2, 1, 5, 6, 3]            B = 3: bad per window [1, 2, 2], swaps 1
[1, 12, 10, 3, 14, 10, 5]  B = 8: bad per window [2, 2, 2, 2, 2], swaps 2
[5, 6, 7]                  B = 3: bad per window [], swaps 0
[1, 2, 3]                  B = 5: bad per window [0], swaps 0
500 random lists against step 1: 0 wrong
100000 items, 50000 good: 25000 swaps
```

````

The counts are the same as step 1, and the check is 500 random lists and limits. The last line is 100,000 items, of which 50,000 are good (a block of bad items in the middle): the answer is 25,000, since a window holds at best 25,000 good items and 25,000 bad. One pass, O(n).

## Swaps and cycles

**Minimum Swaps 2** gives a permutation of the numbers 0 to n - 1 and asks for the fewest swaps of any two items that sort it, that is, that make `A[i] = i` for every i.

### By hand

How many swaps sort [2, 0, 1, 4, 3]?

<details>
<summary>Answer</summary>

**3**. For example: swap the 2 with the 1 (giving [1, 0, 2, 4, 3]), the 1 with the 0 (giving [0, 1, 2, 4, 3]) and the 4 with the 3 (giving [0, 1, 2, 3, 4]). The first two swaps fix the three items 0, 1 and 2, and the third fixes the other two.

</details>

### Step 1: swap each value into its place

Go along the list. If `A[i]` is not `i`, find where the value `i` is (a search along the list) and swap it into place. Each swap puts one value where it belongs for good.

````carousel

```python
# Step 1, the slow way. A is a permutation of 0..n-1; swap ANY two items,
# as few times as possible, until A[i] == i for every i. Go along the
# list: if A[i] is not i, find where the value i is (a search along the
# list) and swap it into place. Count the items looked at in the searches.
def min_swaps(a):
    a = list(a)
    swaps, looked = 0, 0
    for i in range(len(a)):
        if a[i] != i:
            j = i + 1
            while a[j] != i:
                j += 1
                looked += 1
            looked += 1
            a[i], a[j] = a[j], a[i]
            swaps += 1
    return swaps, looked


for a in ([1, 0, 3, 2], [4, 3, 2, 1, 0], [2, 0, 1, 4, 3], [0, 1, 2],
          [1, 2, 3, 4, 0]):
    print(f"{str(a):16s} -> swaps, items looked at: {min_swaps(a)}")
n = 100000
print("a reversed list of", n, "items:", n * n // 4, "items looked at")
```

```text
[1, 0, 3, 2]     -> swaps, items looked at: (2, 2)
[4, 3, 2, 1, 0]  -> swaps, items looked at: (2, 6)
[2, 0, 1, 4, 3]  -> swaps, items looked at: (3, 3)
[0, 1, 2]        -> swaps, items looked at: (0, 0)
[1, 2, 3, 4, 0]  -> swaps, items looked at: (4, 10)
a reversed list of 100000 items: 2500000000 items looked at
```

<!-- slide -->

```javascript
// Step 1, the slow way. A is a permutation of 0..n-1; swap ANY two items,
// as few times as possible, until A[i] == i for every i. Go along the
// list: if A[i] is not i, find where the value i is (a search along the
// list) and swap it into place. Count the items looked at in the searches.
function minSwaps(list) {
  const a = [...list];
  let [swaps, looked] = [0, 0];
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== i) {
      let j = i + 1;
      while (a[j] !== i) {
        j++;
        looked++;
      }
      looked++;
      [a[i], a[j]] = [a[j], a[i]];
      swaps++;
    }
  }
  return [swaps, looked];
}

const lists = [[1, 0, 3, 2], [4, 3, 2, 1, 0], [2, 0, 1, 4, 3], [0, 1, 2],
  [1, 2, 3, 4, 0]];
for (const a of lists) {
  console.log(`[${a.join(", ")}]`.padEnd(16),
    "-> swaps, items looked at:", "(" + minSwaps(a).join(", ") + ")");
}
const n = 100000;
console.log("a reversed list of", n, "items:", Math.floor((n * n) / 4),
  "items looked at");
```

```text
[1, 0, 3, 2]     -> swaps, items looked at: (2, 2)
[4, 3, 2, 1, 0]  -> swaps, items looked at: (2, 6)
[2, 0, 1, 4, 3]  -> swaps, items looked at: (3, 3)
[0, 1, 2]        -> swaps, items looked at: (0, 0)
[1, 2, 3, 4, 0]  -> swaps, items looked at: (4, 10)
a reversed list of 100000 items: 2500000000 items looked at
```

````

The answers are 2, 2, 3, 0 and 4 swaps, and the second number is the cost of the searches: 6 items looked at for [4, 3, 2, 1, 0]. For a reversed list of 100,000 items it is **2,500,000,000**. The searches are the waste, but there is also a question: is this the fewest swaps?

### Step 2: count the cycles

Follow the arrows `i → A[i]`. Because `A` is a permutation, every index is on exactly one **cycle**: from 0 go to `A[0]`, from there to its value, and so on until you are back at 0. A cycle of length 1 is an item already in place. A cycle of length L needs **L - 1 swaps**: each swap fixes one item, and the last swap fixes two. And no fewer can do it, because a swap can only split one cycle into two or join two into one, and the sorted list is n cycles of length 1. So the fewest swaps is **n - (the number of cycles)**.

````carousel

```python
# Step 2, the finished version. Follow the arrows i -> A[i]: because A is
# a permutation, every index is on exactly one CYCLE of arrows. A cycle
# of length L is put right by L - 1 swaps (each swap fixes one item, and
# the last two fix together), and no fewer. So the answer is
# n - (the number of cycles), found by walking each cycle once.
def min_swaps(a):
    seen = [False] * len(a)
    cycles = []
    for i in range(len(a)):
        if not seen[i]:
            cycle, j = [], i
            while not seen[j]:
                seen[j] = True
                cycle.append(j)
                j = a[j]
            cycles.append(cycle)
    return len(a) - len(cycles), cycles


def slow(a):
    a = list(a)
    swaps = 0
    for i in range(len(a)):
        if a[i] != i:
            j = a.index(i)
            a[i], a[j] = a[j], a[i]
            swaps += 1
    return swaps


for a in ([1, 0, 3, 2], [4, 3, 2, 1, 0], [2, 0, 1, 4, 3], [0, 1, 2]):
    swaps, cycles = min_swaps(a)
    print(f"{str(a):14s} cycles {cycles} -> {len(a)} - {len(cycles)} =",
          swaps)

seed = 16
wrong = 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    n = 1 + seed % 9
    perm = list(range(n))
    for i in range(n - 1, 0, -1):
        seed = (seed * 75 + 74) % 65537
        j = seed % (i + 1)
        perm[i], perm[j] = perm[j], perm[i]
    wrong += min_swaps(perm)[0] != slow(perm)
print("500 random permutations against step 1:", wrong, "wrong")
n = 100000
print("a rotation of", n, "items (one cycle):",
      min_swaps(list(range(1, n)) + [0])[0], "swaps")
reverse = list(range(n - 1, -1, -1))
print("a reversal of", n, "items:", min_swaps(reverse)[0], "swaps")
```

```text
[1, 0, 3, 2]   cycles [[0, 1], [2, 3]] -> 4 - 2 = 2
[4, 3, 2, 1, 0] cycles [[0, 4], [1, 3], [2]] -> 5 - 3 = 2
[2, 0, 1, 4, 3] cycles [[0, 2, 1], [3, 4]] -> 5 - 2 = 3
[0, 1, 2]      cycles [[0], [1], [2]] -> 3 - 3 = 0
500 random permutations against step 1: 0 wrong
a rotation of 100000 items (one cycle): 99999 swaps
a reversal of 100000 items: 50000 swaps
```

<!-- slide -->

```javascript
// Step 2, the finished version. Follow the arrows i -> A[i]: because A is
// a permutation, every index is on exactly one CYCLE of arrows. A cycle
// of length L is put right by L - 1 swaps (each swap fixes one item, and
// the last two fix together), and no fewer. So the answer is
// n - (the number of cycles), found by walking each cycle once.
function minSwaps(a) {
  const seen = new Array(a.length).fill(false);
  const cycles = [];
  for (let i = 0; i < a.length; i++) {
    if (!seen[i]) {
      const cycle = [];
      for (let j = i; !seen[j]; j = a[j]) {
        seen[j] = true;
        cycle.push(j);
      }
      cycles.push(cycle);
    }
  }
  return [a.length - cycles.length, cycles];
}

function slow(list) {
  const a = [...list];
  let swaps = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== i) {
      const j = a.indexOf(i);
      [a[i], a[j]] = [a[j], a[i]];
      swaps++;
    }
  }
  return swaps;
}

const show = (xs) => "[" + xs.join(", ") + "]";
const lists = [[1, 0, 3, 2], [4, 3, 2, 1, 0], [2, 0, 1, 4, 3], [0, 1, 2]];
for (const a of lists) {
  const [swaps, cycles] = minSwaps(a);
  console.log(show(a).padEnd(14),
    `cycles ${show(cycles.map(show))} -> ${a.length} - ${cycles.length} =`,
    swaps);
}

let seed = 16;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const n = 1 + (seed % 9);
  const perm = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    seed = (seed * 75 + 74) % 65537;
    const j = seed % (i + 1);
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  if (minSwaps(perm)[0] !== slow(perm)) wrong++;
}
console.log("500 random permutations against step 1:", wrong, "wrong");
const n = 100000;
const rotation = Array.from({ length: n }, (_, i) => (i + 1) % n);
console.log("a rotation of", n, "items (one cycle):", minSwaps(rotation)[0],
  "swaps");
const reversal = Array.from({ length: n }, (_, i) => n - 1 - i);
console.log("a reversal of", n, "items:", minSwaps(reversal)[0], "swaps");
```

```text
[1, 0, 3, 2]   cycles [[0, 1], [2, 3]] -> 4 - 2 = 2
[4, 3, 2, 1, 0] cycles [[0, 4], [1, 3], [2]] -> 5 - 3 = 2
[2, 0, 1, 4, 3] cycles [[0, 2, 1], [3, 4]] -> 5 - 2 = 3
[0, 1, 2]      cycles [[0], [1], [2]] -> 3 - 3 = 0
500 random permutations against step 1: 0 wrong
a rotation of 100000 items (one cycle): 99999 swaps
a reversal of 100000 items: 50000 swaps
```

````

The list [4, 3, 2, 1, 0] has the cycles [0, 4], [1, 3] and [2], so 5 - 3 = 2 swaps. [2, 0, 1, 4, 3] has [0, 2, 1] and [3, 4]: 5 - 2 = 3, as in the by-hand question. The check is 500 random permutations against step 1. The last lines show the extremes for 100,000 items: a rotation by one place is a single cycle, and takes 99,999 swaps; a reversal is 50,000 cycles of two items, and takes 50,000. Walking the cycles visits each index once: O(n) time.

## The staircase

[Problems on Arrays](../../02-problem-solving-foundations-1/11-problems-on-arrays/README.md) searched a matrix whose rows and columns are both sorted from small to large. Here it is again, as a ladder. The task is to find the target with the smallest row, and in that row the smallest column, or `[-1, -1]`.

### By hand

In the matrix [[1, 4, 7, 11], [2, 5, 8, 12], [3, 6, 9, 16], [10, 13, 14, 17]] where is the 9?

<details>
<summary>Answer</summary>

Row 2, column 2: **[2, 2]**.

</details>

### Step 1: look at the cells in order

````carousel

```python
# Step 1, the slow way: rows and columns are sorted from small to large.
# Find the target with the smallest row, and in that row the smallest
# column, or [-1, -1]. Look at the cells in order, row by row.
def search(m, target):
    looked = 0
    for i in range(len(m)):
        for j in range(len(m[0])):
            looked += 1
            if m[i][j] == target:
                return [i, j], looked
    return [-1, -1], looked


m = [[1, 4, 7, 11],
     [2, 5, 8, 12],
     [3, 6, 9, 16],
     [10, 13, 14, 17]]
for target in (9, 15, 1, 17):
    print(f"target {target:2d}: cell, cells looked at: {search(m, target)}")
n = 500
print("a", n, "x", n, "matrix: up to", n * n, "cells looked at")
```

```text
target  9: cell, cells looked at: ([2, 2], 11)
target 15: cell, cells looked at: ([-1, -1], 16)
target  1: cell, cells looked at: ([0, 0], 1)
target 17: cell, cells looked at: ([3, 3], 16)
a 500 x 500 matrix: up to 250000 cells looked at
```

<!-- slide -->

```javascript
// Step 1, the slow way: rows and columns are sorted from small to large.
// Find the target with the smallest row, and in that row the smallest
// column, or [-1, -1]. Look at the cells in order, row by row.
function search(m, target) {
  let looked = 0;
  for (let i = 0; i < m.length; i++) {
    for (let j = 0; j < m[0].length; j++) {
      looked++;
      if (m[i][j] === target) return [[i, j], looked];
    }
  }
  return [[-1, -1], looked];
}

const show = ([cell, looked]) => `([${cell.join(", ")}], ${looked})`;
const m = [[1, 4, 7, 11],
  [2, 5, 8, 12],
  [3, 6, 9, 16],
  [10, 13, 14, 17]];
for (const target of [9, 15, 1, 17]) {
  console.log(`target ${String(target).padStart(2)}: cell, cells looked ` +
    `at: ${show(search(m, target))}`);
}
const n = 500;
console.log("a", n, "x", n, "matrix: up to", n * n, "cells looked at");
```

```text
target  9: cell, cells looked at: ([2, 2], 11)
target 15: cell, cells looked at: ([-1, -1], 16)
target  1: cell, cells looked at: ([0, 0], 1)
target 17: cell, cells looked at: ([3, 3], 16)
a 500 x 500 matrix: up to 250000 cells looked at
```

````

Looking at the cells row by row finds the 9 after 11 cells, and proves the absence of the 15 after all 16. For a 500 × 500 matrix it can be 250,000.

### Step 2: start at a corner and throw away a row or a column

Start at the **top-right** corner. If the cell is bigger than the target, everything below it in its column is bigger too, so the whole column can go: move left. If it is smaller, everything to its left in its row is smaller too, so the whole row can go: move down. Each step throws away a row or a column, so there are at most n + m steps. On a match, slide left over equal cells to reach the smallest column; no earlier row holds the target, or the walk would have stopped in it.

<!-- play: staircase -->
````carousel

```python
# Step 2, the finished version: start at the top-right corner. If the cell
# is bigger than the target, everything below it in its column is bigger
# too: drop the column (move left). If it is smaller, everything to its
# left in its row is smaller too: drop the row (move down). Each step
# throws away a whole row or column, so there are at most n + m steps.
# On a match, slide left over equal cells to reach the smallest column;
# no earlier row can hold the target, or the walk would have stopped there.
def search(m, target, trace=False):
    i, j, steps = 0, len(m[0]) - 1, 0
    while i < len(m) and j >= 0:
        steps += 1
        if trace:
            print(f"  at ({i}, {j}): {m[i][j]}")
        if m[i][j] == target:
            while j > 0 and m[i][j - 1] == target:
                j -= 1
            return [i, j], steps
        if m[i][j] > target:
            j -= 1
        else:
            i += 1
    return [-1, -1], steps


def slow(m, target):
    for i in range(len(m)):
        for j in range(len(m[0])):
            if m[i][j] == target:
                return [i, j]
    return [-1, -1]


m = [[1, 4, 7, 11],
     [2, 5, 8, 12],
     [3, 6, 9, 16],
     [10, 13, 14, 17]]
print("looking for 9:")
print("found", search(m, 9, trace=True))
for target in (15, 1, 17):
    print(f"target {target:2d}: cell, steps: {search(m, target)}")

seed = 3
wrong = 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    h, w = 1 + seed % 6, 1 + (seed // 7) % 6
    grid = []
    for i in range(h):
        row = []
        for j in range(w):
            seed = (seed * 75 + 74) % 65537
            up = grid[i - 1][j] if i else 0
            left = row[j - 1] if j else 0
            row.append(max(up, left) + seed % 3)
        grid.append(row)
    for target in range(-1, grid[-1][-1] + 2):
        wrong += search(grid, target)[0] != slow(grid, target)
print("every target of 500 random matrices against step 1:", wrong, "wrong")
n = 500
big = [[i + j for j in range(n)] for i in range(n)]
print("500 x 500, target 500:", search(big, 500))
print("500 x 500, target -1:", search(big, -1))
```

```text
looking for 9:
  at (0, 3): 11
  at (0, 2): 7
  at (1, 2): 8
  at (2, 2): 9
found ([2, 2], 4)
target 15: cell, steps: ([-1, -1], 5)
target  1: cell, steps: ([0, 0], 4)
target 17: cell, steps: ([3, 3], 4)
every target of 500 random matrices against step 1: 0 wrong
500 x 500, target 500: ([1, 499], 2)
500 x 500, target -1: ([-1, -1], 500)
```

<!-- slide -->

```javascript
// Step 2, the finished version: start at the top-right corner. If the cell
// is bigger than the target, everything below it in its column is bigger
// too: drop the column (move left). If it is smaller, everything to its
// left in its row is smaller too: drop the row (move down). Each step
// throws away a whole row or column, so there are at most n + m steps.
// On a match, slide left over equal cells to reach the smallest column;
// no earlier row can hold the target, or the walk would have stopped there.
function search(m, target, trace = false) {
  let [i, j, steps] = [0, m[0].length - 1, 0];
  while (i < m.length && j >= 0) {
    steps++;
    if (trace) console.log(`  at (${i}, ${j}): ${m[i][j]}`);
    if (m[i][j] === target) {
      while (j > 0 && m[i][j - 1] === target) j--;
      return [[i, j], steps];
    }
    if (m[i][j] > target) j--;
    else i++;
  }
  return [[-1, -1], steps];
}

function slow(m, target) {
  for (let i = 0; i < m.length; i++) {
    for (let j = 0; j < m[0].length; j++) {
      if (m[i][j] === target) return [i, j];
    }
  }
  return [-1, -1];
}

const show = ([cell, steps]) => `([${cell.join(", ")}], ${steps})`;
const m = [[1, 4, 7, 11],
  [2, 5, 8, 12],
  [3, 6, 9, 16],
  [10, 13, 14, 17]];
console.log("looking for 9:");
console.log("found", show(search(m, 9, true)));
for (const target of [15, 1, 17]) {
  console.log(`target ${String(target).padStart(2)}: cell, steps: ` +
    show(search(m, target)));
}

let seed = 3;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const h = 1 + (seed % 6);
  const w = 1 + (Math.floor(seed / 7) % 6);
  const grid = [];
  for (let i = 0; i < h; i++) {
    const row = [];
    for (let j = 0; j < w; j++) {
      seed = (seed * 75 + 74) % 65537;
      const up = i ? grid[i - 1][j] : 0;
      const left = j ? row[j - 1] : 0;
      row.push(Math.max(up, left) + (seed % 3));
    }
    grid.push(row);
  }
  const top = grid[h - 1][w - 1];
  for (let target = -1; target <= top + 1; target++) {
    const got = search(grid, target)[0].join();
    if (got !== slow(grid, target).join()) wrong++;
  }
}
console.log("every target of 500 random matrices against step 1:", wrong,
  "wrong");
const n = 500;
const big = Array.from({ length: n }, (_, i) =>
  Array.from({ length: n }, (_, j) => i + j));
console.log("500 x 500, target 500:", show(search(big, 500)));
console.log("500 x 500, target -1:", show(search(big, -1)));
```

```text
looking for 9:
  at (0, 3): 11
  at (0, 2): 7
  at (1, 2): 8
  at (2, 2): 9
found ([2, 2], 4)
target 15: cell, steps: ([-1, -1], 5)
target  1: cell, steps: ([0, 0], 4)
target 17: cell, steps: ([3, 3], 4)
every target of 500 random matrices against step 1: 0 wrong
500 x 500, target 500: ([1, 499], 2)
500 x 500, target -1: ([-1, -1], 500)
```

````

The walk for 9 is 11, 7, 8, 9: four steps (11 is too big, 7 is too small, 8 is too small, 9 is found). The absent 15 takes 5 steps, and the 1 and the 17 take 4. The check is every target of 500 random matrices against step 1. For 500 × 500 the target 500 is found in 2 steps and the absent -1 needs 500; the slow way would need up to 250,000.

The second matrix problem of the day, **Spiral Order Matrix II**, fills an n × n matrix with 1 to n² in a spiral. It is the spiral walk of [Problems on Arrays](../../02-problem-solving-foundations-1/11-problems-on-arrays/README.md) run the other way round: instead of reading the cells in spiral order, you write the numbers in that order, turning right at the edge or at a cell already filled. It is on the site as [Spiral Order Matrix II](/practice/code/spiral-order-matrix-ii/).

## The day's problems

- **Sub-matrix Sum Queries** (new): many rectangle sums with the 2D prefix sums. [Solve it](/practice/code/sub-matrix-sum-queries/).
- **Maximum Sum Square SubMatrix** (new): the best B × B square. [Solve it](/practice/code/maximum-sum-square-submatrix/).
- **Sum of all Submatrices** (new): the contribution of each cell. [Solve it](/practice/code/sum-of-all-submatrices/).
- **Max Distance** (new): the largest j - i with A[i] <= A[j]. [Solve it](/practice/code/max-distance/).
- **Minimum Swaps** (new): bring the small items together. [Solve it](/practice/code/minimum-swaps/).
- **Minimum Swaps 2** (new): sort a permutation with the fewest swaps. [Solve it](/practice/code/minimum-swaps-2/).
- **Spiral Order Matrix II**: on the site already. [Solve it](/practice/code/spiral-order-matrix-ii/).
- **Search in a row wise and column wise sorted matrix**: on the site already. [Solve it](/practice/code/search-row-and-column-sorted-matrix/).

## Which tool?

| The problem says | It is | Remember |
|---|---|---|
| the sum of a rectangle, many times | 2D prefix sums | `S`, built once; four lookups |
| the best square or rectangle of a fixed size | 2D prefix sums | the same four lookups at every position |
| the total over all submatrices (or subarrays) | the contribution of each cell | how many choices of corners hold the cell |
| the largest `j - i` with a condition on the two items | prefix minima and suffix maxima | two lists, two pointers |
| bring items together with swaps of any two | a window | the number of bad items, updated as it slides |
| sort a permutation with swaps | cycles | n - the number of cycles |
| a matrix sorted along rows and columns | the staircase | a corner, and a row or a column thrown away at each step |

## A recipe

1. **Write the slow way and count what it repeats.** In a matrix, the same cells are added again and again.
2. **Say what a block is.** The prefix sum `S[i][j]` is the block from the top-left corner; every rectangle is four blocks.
3. **Count by contribution** when the total over all choices is asked for: how many choices hold this cell?
4. **Ask which indexes can be the best.** If an earlier or later item is at least as good in every way, the others can be left out.
5. **For swaps, find what one swap can do.** A swap fixes one bad item in a window; a swap can only split or join cycles.
6. **Check against the slow way** on many small random inputs.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| A 2D prefix array | `(n + 1) × (m + 1)` with a row and a column of zeros | `n × m`: the rectangles at the top and left edge have nothing to take away |
| The rectangle formula | add the big block, take away above and left, put back the corner | forgetting the corner: the overlap is taken away twice |
| Rectangle corners | rows `r1..r2`, columns `c1..c2`, both included, so the block ends at `r2 + 1` | mixing counting from 0 and from 1 |
| The best B × B square | positions `0 .. n - B` and `0 .. m - B` | one position too many: the square runs off the matrix |
| Sum of all submatrices | `(i + 1)(j + 1)(n - i)(m - j)` for the cell `(i, j)` | `i * j * (n - i) * (m - j)`: the cell at the edge would count 0 |
| Max Distance | `i <= j`, and `A[i] <= A[j]` allows equal items | requiring `<`, or `i < j` |
| Max Distance, two pointers | move `j` while the pair works, move `i` when it does not | moving both |
| Minimum swaps to gather | the window has `k` places, `k` = the number of good items | any other size |
| Swaps of any two items | the fewest bad items in a window | counting the swaps of neighbours (a different problem) |
| Sorting a permutation | n - cycles | counting the items out of place |
| The staircase | start at a corner where one direction is smaller and the other larger | starting at the top-left, where both directions are larger |

## Cheat sheet

| When you see | Think |
|---|---|
| "sum of a sub-matrix", "many queries" | 2D prefix sums, four lookups |
| "maximum sum B × B" | 2D prefix sums at every position |
| "sum of all submatrices" | contribution: `(i + 1)(j + 1)(n - i)(m - j)` |
| "max `j - i` such that `A[i] <= A[j]`" | prefix minimum, suffix maximum, two pointers |
| "minimum swaps to bring together" | a window of k places with the fewest bad items |
| "minimum swaps to sort a permutation" | n - the number of cycles |
| "search a matrix sorted by rows and columns" | the staircase from a corner |

```mermaid
flowchart TD
  Q["A matrix or a list,<br>and many choices"] --> W{"What is asked?"}
  W -->|"a rectangle sum"| S["2D prefix sums:<br>four lookups"]
  W -->|"the total of all choices"| C["Contribution:<br>count the choices per cell"]
  W -->|"farthest pair"| D["Prefix minimum,<br>suffix maximum"]
  W -->|"swaps to gather"| P["A window of k places:<br>the fewest bad items"]
  W -->|"swaps to sort"| Y["n minus the<br>number of cycles"]
  W -->|"a sorted matrix"| T["The staircase from<br>a corner"]
```

## Real-world examples

- **Images.** The sum of the pixels in a rectangle is needed again and again in image processing, where the 2D prefix sum is called an integral image or summed-area table. Every rectangle costs the same, four lookups, and Wikipedia notes that it was used within the Viola–Jones object detection framework.
- **Maps and grids.** Totals over a region of a map (population in a rectangle, the number of points in a box) are answered with a table of block totals from the corner.
- **Spreadsheets.** A sum over a range of cells, asked again and again as a table is edited, is the 2D prefix sum maintained by the program.
- **Reordering data.** The fewest swaps to sort records that are numbered 0 to n - 1 is the cycle count, and it is how the work of an in-place permutation is planned.
- **Gathering.** The fewest moves to bring items together on a shelf, or the cells of a disk that are in use, is the window with the fewest items that do not belong.
- **Searching a table.** A table sorted by its rows and its columns (a price list by size and by quality, say) is searched from a corner in the number of rows plus the number of columns.

## Practice

### 1. A rectangle from S

For the grid of 1 to 16 (four rows of four), use `S` to find the sum of rows 1 to 3 and columns 1 to 3.

<details>
<summary>Answer</summary>

`S[4][4]` = 136, `S[1][4]` = 1 + 2 + 3 + 4 = 10, `S[4][1]` = 1 + 5 + 9 + 13 = 28 and `S[1][1]` = 1. The sum is 136 - 10 - 28 + 1 = **99**. By hand: 6 + 7 + 8 + 10 + 11 + 12 + 14 + 15 + 16 = 99.

</details>

### 2. The best square

For [[1, -2, 3], [4, 5, -6], [-7, 8, 9]] and B = 2, which square is best, and what is its sum?

<details>
<summary>Answer</summary>

The squares have the sums 8 (top-left), 0 (top-right), 10 (bottom-left) and 16 (bottom-right). The best is the bottom-right one, with top-left corner (1, 1): **16** = 5 - 6 + 8 + 9.

</details>

### 3. Counting submatrices

In a 3 × 3 matrix, how many submatrices contain the cell in the middle, and how many contain the cell in a corner?

<details>
<summary>Answer</summary>

The middle cell, `(i, j)` = (1, 1): (1 + 1)(1 + 1)(3 - 1)(3 - 1) = **16**. The corner (0, 0): 1 × 1 × 3 × 3 = **9**. The table of the lecture had 16 in the centre and 9 in the corners.

</details>

### 4. The farthest pair

For [5, 3, 4, 2, 6, 1] find the largest `j - i` with `A[i] <= A[j]`, with `lo` and `hi`.

<details>
<summary>Answer</summary>

`lo` (the smallest so far) is [5, 3, 3, 2, 2, 1] and `hi` (the largest from here on) is [6, 6, 6, 6, 6, 1]. The pointers: `lo[0] = 5 <= hi[j]` for j up to 4 (the 6), distance 4; at j = 5, `hi[5] = 1`, and no `lo[i]` below index 5 is at most 1, so `i` moves to 5, distance 0. The answer is **4**: the pair of the 5 at index 0 and the 6 at index 4.

</details>

### 5. A window

For [1, 9, 2, 8, 3, 7] and B = 5, find the fewest swaps to bring the items that are at most 5 together.

<details>
<summary>Answer</summary>

The good items are 1, 2 and 3, so k = 3. The windows of 3 places have these numbers of bad items: [1, 9, 2] 1, [9, 2, 8] 2, [2, 8, 3] 1, [8, 3, 7] 2. The fewest is 1: **1 swap**.

</details>

### 6. Cycles

How many swaps sort [3, 2, 1, 0] and how many sort [1, 2, 3, 0]?

<details>
<summary>Answer</summary>

[3, 2, 1, 0] has the cycles [0, 3] and [1, 2]: 4 - 2 = **2** swaps. [1, 2, 3, 0] is one cycle, 0 → 1 → 2 → 3 → 0: 4 - 1 = **3** swaps.

</details>

### 7. The staircase

Find 7 in [[1, 4, 7, 11], [2, 5, 8, 12], [3, 6, 9, 16], [10, 13, 14, 17]] from the top-right corner. How many steps?

<details>
<summary>Answer</summary>

The corner is 11, bigger than 7: move left. The next cell is 7: found, at row 0 and column 2. That is **2 steps**, and the answer is [0, 2]. (The cell to its left is 4, so the slide stops.)

</details>

### 8. Nothing to find

What does Max Distance give for [9, 7, 5, 3]?

<details>
<summary>Answer</summary>

**0**. The list only falls, so the only pairs with `A[i] <= A[j]` are the pairs with `i = j`, whose distance is 0.

</details>

## Project: a matrix toolkit

1. Write `build_prefix(matrix)` and `rectangle_sum(S, r1, c1, r2, c2)`, and test them against the slow versions on 1,000 random matrices and every rectangle.
2. Write `best_rectangle_sum(matrix)`, the best sum over **all** rectangles, using the best-stretch idea of the last lecture for each pair of rows. What does it cost?
3. Write the **difference array in 2D**: add a value to a rectangle with four marks, and recover the matrix with prefix sums along the rows and then along the columns.
4. Write `max_distance` for the condition `A[i] < A[j]` (strict), and for `A[i] >= A[j]`. What changes in `lo` and `hi`?
5. Write `min_swaps_adjacent(a, b)`, the version where only **neighbours** may be swapped, and compare its answers with the any-two version.
6. Write the sorting of a permutation by cycles, and print the swaps it makes, not only their number.
7. A challenge: the fewest swaps to sort a list that is **not** a permutation of 0 to n - 1 (it has repeats): what changes?

## Interview questions

> [!interview] "Answer many sub-matrix sum queries."
> Build `S` of size (n + 1) × (m + 1), with `S[i + 1][j + 1] = a[i][j] + S[i][j + 1] + S[i + 1][j] - S[i][j]`. A query for rows r1 to r2 and columns c1 to c2 is `S[r2 + 1][c2 + 1] - S[r1][c2 + 1] - S[r2 + 1][c1] + S[r1][c1]`. O(nm) to build, O(1) a query.

> [!interview] "The sum of all submatrices of a matrix."
> Count, for each cell, the submatrices that contain it: `(i + 1)(j + 1)(n - i)(m - j)`. Multiply by the value and add. O(nm), against n²m² submatrices.

> [!interview] "Largest j - i such that A[i] <= A[j]."
> Prefix minima `lo` and suffix maxima `hi`. Two pointers: if `lo[i] <= hi[j]`, record `j - i` and move `j`; otherwise move `i`. O(n) time, O(n) memory.

> [!interview] "Minimum swaps to bring all elements <= B together."
> Let k be the number of such elements. The answer is the fewest elements greater than B in any window of k places, found by sliding the window. O(n). Say that you may swap any two elements.

> [!interview] "Minimum swaps to sort a permutation of 0 to n - 1."
> n minus the number of cycles of the permutation. Walk each cycle once with a visited array. O(n). A cycle of length L needs L - 1 swaps.

> [!interview] "Search a matrix whose rows and columns are sorted."
> Start at the top-right corner: if the cell is bigger than the target, move left; if smaller, move down. At most n + m steps. For the smallest row and column of a repeated target, slide left on a match.

## Quiz

1. In `S[r2 + 1][c2 + 1] - S[r1][c2 + 1] - S[r2 + 1][c1] + S[r1][c1]`, why is the last term added?
   - A) to make the answer positive
   - B) the corner was taken away twice, by the two strips
   - C) it is the cell at the top-left of the rectangle
   - D) to include the first row
2. How many B × B squares does an n × m matrix have, when B <= n and B <= m?
   - A) n × m
   - B) (n - B) × (m - B)
   - C) (n - B + 1) × (m - B + 1)
   - D) n × m × B
3. In a 4 × 4 matrix, in how many submatrices is the cell (1, 2)? (Rows and columns from 0.)
   - A) 12
   - B) 18
   - C) 24
   - D) 36
4. In Max Distance, why is only the prefix minimum needed for the left end?
   - A) an earlier item that is not larger is an equal or better start, further left
   - B) the minimum is always at index 0
   - C) the later items are never smaller
   - D) it is not needed: both ends are tried
5. [3, 1, 4, 2] and B = 2: the items at most 2 are 1 and 2. How many swaps bring them together?
   - A) 0
   - B) 1
   - C) 2
   - D) 3
6. How many swaps sort [1, 0, 3, 2, 4]?
   - A) 1
   - B) 2
   - C) 3
   - D) 4

<details>
<summary>Show Answer Key</summary>

1. **B**: the strip above and the strip to the left both contain the corner above and to the left of the rectangle, so it was taken away twice.
2. **C**: the top-left corner of a square can be in rows 0 to n - B and columns 0 to m - B.
3. **D**: (i + 1)(j + 1)(n - i)(m - j) = 2 × 3 × 3 × 2 = 36.
4. **A**: if an earlier item is smaller or equal, it can start any pair that the later one can, and the distance is larger.
5. **B**: k = 2; the windows [3, 1], [1, 4] and [4, 2] hold 1, 1 and 1 bad items: one swap.
6. **B**: the cycles are [0, 1], [2, 3] and [4]: 5 - 3 = 2.

</details>

For more practice, take the full quiz set [Arrays: rectangles, windows and swaps](/practice/quiz/arrays-rectangles-windows-and-swaps/) (16 questions).

## Glossary

- **2D prefix sum:** `S[i][j]`, the sum of the block of rows before `i` and columns before `j`.
- **Block:** a rectangle that starts at the top-left corner of the matrix.
- **Submatrix:** a rectangle of consecutive rows and consecutive columns.
- **Contribution:** the number of times a cell is counted in a total over many choices.
- **Prefix minimum, suffix maximum:** the smallest of the items up to an index, and the largest from an index on.
- **Window:** a block of consecutive places of a fixed length.
- **Permutation:** a list of the numbers 0 to n - 1, each once.
- **Cycle:** a set of indexes `i, A[i], A[A[i]], ...` that leads back to `i`.
- **Staircase search:** the search from a corner of a matrix that is sorted along its rows and columns.

## Practice problems for this lecture

The problem map sets 8 coding problems for this lecture's day. Two are on the site already, from the lecture on problems on arrays, and six are new:

| Problem | Level | |
|---|---|---|
| Sub-matrix Sum Queries: many rectangle sums | Intermediate | [Solve it now](/practice/code/sub-matrix-sum-queries/) |
| Sum of all Submatrices: the contribution of each cell | Beginner | [Solve it now](/practice/code/sum-of-all-submatrices/) |
| Maximum Sum Square SubMatrix: the best B × B square | Intermediate | [Solve it now](/practice/code/maximum-sum-square-submatrix/) |
| Max Distance: the largest j - i with A[i] <= A[j] | Intermediate | [Solve it now](/practice/code/max-distance/) |
| Minimum Swaps: bring the small items together | Beginner | [Solve it now](/practice/code/minimum-swaps/) |
| Minimum Swaps 2: sort a permutation | Beginner | [Solve it now](/practice/code/minimum-swaps-2/) |
| Spiral Order Matrix II: fill a matrix in a spiral | Beginner | [Solve it now](/practice/code/spiral-order-matrix-ii/) |
| Search in a row wise and column wise sorted matrix | Intermediate | [Solve it now](/practice/code/search-row-and-column-sorted-matrix/) |

The tests check the answers, not the method. Write the slow way first and check the fast one against it on small inputs. For a practice quiz, take [Arrays: rectangles, windows and swaps](/practice/quiz/arrays-rectangles-windows-and-swaps/) (16 questions).

## Go deeper on the site

- [2D Matrices](../../02-problem-solving-foundations-1/10-2d-matrices/README.md): rows, columns, diagonals and the shape of a matrix
- [Problems on Arrays](../../02-problem-solving-foundations-1/11-problems-on-arrays/README.md): the staircase search, the spiral and rain water
- [Arrays 2](../02-arrays-2/README.md): prefix sums in disguise
- [Subarrays](../../02-problem-solving-foundations-1/07-subarrays/README.md): the contribution technique in one dimension
- The [problem map](/practice/problem-map/#lecture-33): this lecture's place in the program

## Further reading & sources

- [Summed-area table](https://en.wikipedia.org/wiki/Summed-area_table) (Wikipedia) - the 2D prefix sum (called an integral image in image processing): the sum of the values in a rectangle from four entries of the table, `I(D) + I(A) - I(B) - I(C)`, in exactly four array references however large the rectangle is.
- [Cyclic permutation](https://en.wikipedia.org/wiki/Cyclic_permutation) (Wikipedia) - any permutation is a product of disjoint cycles, and a cycle `(a b c ... z)` equals the swap `(a b)` times a cycle one shorter, so a cycle of length k is made of k - 1 swaps.

## Next
