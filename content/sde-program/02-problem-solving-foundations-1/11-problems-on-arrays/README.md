# Problems on Arrays

<!-- hero: arrays -->
**Track 02: Problem Solving Foundations 1 · Lecture 14 of 182 · Day 15** · Prerequisites: [2D Matrices](../10-2d-matrices/README.md) (lecture 13), the lecture before this one: indexes, transpose and the four walls of a spiral; [Prefix Sums and Carry Forward 2](../09-prefix-sums-and-carry-forward-2/README.md) (lecture 12): a prefix array and a suffix array together; [Subarrays](../07-subarrays/README.md) (lecture 10) and [Prefix Sums and Carry Forward 1](../08-prefix-sums-and-carry-forward-1/README.md) (lecture 11) for the toolbox recap

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/02-problem-solving-foundations-1/11-problems-on-arrays.pdf) (12 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **List what the input promises before you write a loop.** Sorted, square, only 0s and 1s, asked about many times: each promise is work you do not have to do.
> 2. **In a sorted row or column, one comparison rules out a whole line.** Start in a corner of a matrix sorted both ways and every step discards a row or a column: O(n + m).
> 3. **The same staircase walk counts the cells at most x.** It also counts the pairs from two sorted lists that fit a budget, without ever building the table.
> 4. **Rotate a square in place ring by ring.** Each step swaps four cells in a cycle, so nothing needs a copy.
> 5. **Trapped water comes from a prefix maximum and a suffix maximum.** A bar holds up to the lower of the tallest bar on its left and the tallest on its right.

## Roadmap

This lecture is a problem-solving session. It brings no new data structure. Instead it practises one habit on the problems of the day: **read what the input promises, and use it**. A row that is sorted, a matrix sorted in both directions, a square that can be turned ring by ring, a question that needs both sides of every index: each promise removes most of the work. Along the way it gathers the tools of lectures 10 to 13 into one table, because choosing among them is half of solving a problem.

Each problem is taught the same way, so that you can find the next one yourself: first **by hand** on a tiny input, with the answer folded away; then **the slow way**, with its cost counted, so that the waste is a number; then **the finished version**, which uses the one thing the slow way ignored.

After this lecture you will be able to:

- pick a tool from the earlier lectures by looking at what a problem gives and what it asks
- find the row with the most 1s in a matrix of sorted rows in O(n + m)
- search a matrix sorted along its rows and its columns from a corner, in O(n + m)
- count the cells that are at most x with the same staircase walk, and use it on pairs from two sorted lists
- rotate a square matrix in place ring by ring, four cells at a time
- fill a matrix in spiral order by turning right whenever the way is blocked
- find the longest run of 1s that one swap can make, with runs carried from both ends
- compute the rain water held between bars from prefix and suffix maximums

> [!key] Before writing a loop, list what the input promises: sorted, square, only 0s and 1s, fixed, asked about many times. Each promise is work you do not have to do. **In a sorted row or column, one comparison rules out a whole line**, and a question about both sides of every index is answered by one array carried in from each end.

## A puzzle: the rate card

Imagine a courier's rate card: one row per weight band, one column per distance band. Heavier parcels cost more, and so do longer trips, so every row grows to the right and every column grows downward.

| | up to 50 km | up to 200 km | up to 500 km | any distance |
|---|---|---|---|---|
| up to 1 kg | 120 | 180 | 260 | 340 |
| up to 5 kg | 150 | 230 | 310 | 420 |
| up to 10 kg | 210 | 300 | 390 | 480 |
| up to 20 kg | 260 | 360 | 470 | 590 |

A customer asks two questions. "Is any option exactly 390?" and "How many options cost at most 300?" With 16 cells, you just read them all. Now picture a pricing service with a 1,000 × 1,000 table that answers thousands of these questions every second. Reading a million cells per question is out. The order of the table is a promise, and by the end of this lecture both questions take at most about 2,000 looks each, by walking the table like a staircase.

## The toolbox so far

Most array problems in this part of the program are solved with a tool you have already met. The skill is to recognise which one from the words of the problem.

| The problem gives or asks | Reach for | Cost | Taught in |
|---|---|---|---|
| The sum of many ranges of a fixed array | Prefix sums: one subtraction per question | O(n) once, O(1) per question | Lecture 11 |
| Many "add v to every value from l to r", read at the end | A difference array, then one prefix sum | O(1) per update, O(n) at the end | Lecture 11 |
| The subarray with the largest sum | Kadane's algorithm: the best sum ending at each index | O(n) | Lecture 10 |
| Something about the left side and the right side of every index | A prefix array and a suffix array | O(n) | Lecture 12 |
| How many subarrays have a sum property | Count matching earlier prefix values | O(n) | Lecture 12 |
| A grid to turn, flip or walk in a ring | Index maps, transpose, four walls | O(n × m) | Lecture 13 |
| Rows and columns both sorted | A staircase walk from a corner | O(n + m) | This lecture |
| Two sorted lists, pairs under a limit | Two pointers, each moving one way | O(n + m) | This lecture |

Two of the topics planned for this day, Kadane's algorithm and range updates, are rows of that table: they were taught in lectures 10 and 11, and come back with harder variants in [Arrays 1](../../04-advanced-dsa-1/01-arrays-1/README.md) (lecture 31). The third, rain water, is new, and it closes this lecture.

## The row with the most 1s

The simplest sorted matrix: every row is 0s followed by 1s. Which row has the most 1s? Counting every row reads every cell, O(n × m). The order says more: a row's number of 1s is fixed by where its first 1 is, and a row with more 1s has its first 1 further to the left.

So keep one column pointer `j`, start it at the right edge, and go down the rows. In each row, walk left while the cell is 1. Each step left means this row has more 1s than every row above it, so it becomes the best. A row that cannot get past `j` cannot win, and one look at `M[i][j]` (a 0) proves it.

### By hand

In the matrix with the rows 0 0 0 1 1 1 and 0 0 1 1 1 1 and 0 0 0 0 0 1 and 0 1 1 1 1 1 and 0 0 0 1 1 1, which row has the most 1s?

<details>
<summary>Answer</summary>

**Row 3**, with five 1s. The counts are 3, 4, 1, 5 and 3.

</details>

### Step 1: count every row

````carousel

```python
# Step 1, the slow way: each row is sorted, all its 0s before its 1s.
# Which row has the most 1s? Count the 1s of every row, reading every
# cell, and take the row with the largest count (the first on a tie).
M = [[0, 0, 0, 1, 1, 1],
     [0, 0, 1, 1, 1, 1],
     [0, 0, 0, 0, 0, 1],
     [0, 1, 1, 1, 1, 1],
     [0, 0, 0, 1, 1, 1]]
n, m = len(M), len(M[0])
counts = [sum(row) for row in M]
print("ones per row:", counts, "-> row", counts.index(max(counts)))
print("cells read:", n * m)
big = 1000
print("a", big, "x", big, "matrix:", big * big, "cells read")
```

```text
ones per row: [3, 4, 1, 5, 3] -> row 3
cells read: 30
a 1000 x 1000 matrix: 1000000 cells read
```

<!-- slide -->

```javascript
// Step 1, the slow way: each row is sorted, all its 0s before its 1s.
// Which row has the most 1s? Count the 1s of every row, reading every
// cell, and take the row with the largest count (the first on a tie).
const show = (r) => "[" + r.join(", ") + "]";
const M = [[0, 0, 0, 1, 1, 1],
           [0, 0, 1, 1, 1, 1],
           [0, 0, 0, 0, 0, 1],
           [0, 1, 1, 1, 1, 1],
           [0, 0, 0, 1, 1, 1]];
const n = M.length, m = M[0].length;
const counts = M.map((row) => row.reduce((s, x) => s + x, 0));
console.log("ones per row:", show(counts), "-> row",
  counts.indexOf(Math.max(...counts)));
console.log("cells read:", n * m);
const big = 1000;
console.log("a", big, "x", big, "matrix:", big * big, "cells read");
```

```text
ones per row: [3, 4, 1, 5, 3] -> row 3
cells read: 30
a 1000 x 1000 matrix: 1000000 cells read
```

````

It is right, and reads all 30 cells. For a 1,000 × 1,000 matrix it reads a million. It ignores what the order says.

### Step 2: use the order

````carousel

```python
# Step 2, the finished version: use the order. A row's number of 1s is
# fixed by where its first 1 is. Keep one column pointer j, start it at the
# right edge and go down the rows, walking left while the cell is 1. Step 1
# is kept as the check.
M = [[0, 0, 0, 1, 1, 1],
     [0, 0, 1, 1, 1, 1],
     [0, 0, 0, 0, 0, 1],
     [0, 1, 1, 1, 1, 1],
     [0, 0, 0, 1, 1, 1]]
n, m = len(M), len(M[0])

counts = [sum(row) for row in M]          # count every cell: O(n m)
print("ones per row:", counts, "-> row", counts.index(max(counts)))

# Staircase from the top-right corner: O(n + m) steps in total.
# Walk left while the cell is 1; a better row must reach further left.
best, j, steps = -1, m - 1, 0
for i in range(n):
    while j >= 0 and M[i][j] == 1:
        j -= 1                            # this row beats every row above
        best = i
        steps += 1
    if j >= 0:
        steps += 1                        # the look that found a 0
print("staircase: row", best, "with", m - 1 - j, "ones, in", steps,
      "steps; reading every cell takes", n * m)
```

```text
ones per row: [3, 4, 1, 5, 3] -> row 3
staircase: row 3 with 5 ones, in 10 steps; reading every cell takes 30
```

<!-- slide -->

```javascript
// Step 2, the finished version: use the order. A row's number of 1s is
// fixed by where its first 1 is. Keep one column pointer j, start it at the
// right edge and go down the rows, walking left while the cell is 1. Step 1
// is kept as the check.
const show = (r) => "[" + r.join(", ") + "]";
const M = [[0, 0, 0, 1, 1, 1],
           [0, 0, 1, 1, 1, 1],
           [0, 0, 0, 0, 0, 1],
           [0, 1, 1, 1, 1, 1],
           [0, 0, 0, 1, 1, 1]];
const n = M.length, m = M[0].length;

const counts = M.map((row) => row.reduce((s, x) => s + x, 0)); // O(n m)
console.log("ones per row:", show(counts), "-> row",
  counts.indexOf(Math.max(...counts)));

// 2. Staircase from the top-right corner: O(n + m) steps in total.
// Walk left while the cell is 1; a better row must reach further left.
let best = -1, j = m - 1, steps = 0;
for (let i = 0; i < n; i++) {
  while (j >= 0 && M[i][j] === 1) {
    j--;                                  // this row beats every row above
    best = i;
    steps++;
  }
  if (j >= 0) steps++;                    // the look that found a 0
}
console.log("staircase: row", best, "with", m - 1 - j, "ones, in", steps,
  "steps; reading every cell takes", n * m);
```

```text
ones per row: [3, 4, 1, 5, 3] -> row 3
staircase: row 3 with 5 ones, in 10 steps; reading every cell takes 30
```

````

`j` never moves right, so all the rows together cost at most n + m steps: 10 here instead of 30, and 2,000 instead of a million for a 1,000 × 1,000 matrix. A row that only ties with the best does not move `j`, so the first of the tied rows wins, which is what [Row with Maximum Number of Ones](/practice/code/row-with-maximum-number-of-ones/) asks for.

## Searching a matrix sorted both ways

Now the rate card: every row sorted left to right, every column top to bottom. Where should a search start? The top-left corner is the smallest value, and both of its neighbours are bigger, so comparing it with the target does not say which way to go. The bottom-right has the same problem the other way round. The **top-right corner** is different: it is the largest value of its row and the smallest of its column.

```mermaid
flowchart TD
  S["start at the top-right<br>i = 0, j = m - 1"] --> C{"compare M[i][j]<br>with the target"}
  C -->|"bigger"| L["the rest of column j is bigger too<br>step left: j - 1"]
  C -->|"smaller"| D["the rest of row i is smaller too<br>step down: i + 1"]
  C -->|"equal"| F["found at (i, j)"]
  L --> E{"still on the grid?"}
  D --> E
  E -->|"yes"| C
  E -->|"no"| N["not in the matrix"]
```

Every comparison throws away a whole row or a whole column, and the walk never goes back up or right, so it ends after at most n + m steps. The path looks like a staircase going down and to the left. (It is also called **saddleback search**.)

### By hand

In the rate card above, is there an option that costs exactly 390? Is there one that costs exactly 250?

<details>
<summary>Answer</summary>

**390 is there**: the row "up to 10 kg", column "up to 500 km". **250 is not**: no cell holds it.

</details>

### Step 1: read the cells in order

````carousel

```python
# Step 1, the slow way: rows sorted left to right, columns sorted top to
# bottom. Find the target by reading the cells in order, row by row.
# We count the looks.
def find_scan(M, target):
    looks = 0
    for i in range(len(M)):
        for j in range(len(M[0])):
            looks += 1
            if M[i][j] == target:
                return (i, j), looks
    return None, looks


price = [[120, 180, 260, 340],     # shipping price: rows = weight band,
         [150, 230, 310, 420],     # columns = distance band; both grow
         [210, 300, 390, 480],
         [260, 360, 470, 590]]
for t in (390, 360, 250):
    where, looks = find_scan(price, t)
    print(f"{t}: found at {where}" if where else f"{t}: not there",
          f"after {looks} looks (of {4 * 4} cells)")
print("a 1,000 x 1,000 table: up to 1,000,000 looks per question")
```

```text
390: found at (2, 2) after 11 looks (of 16 cells)
360: found at (3, 1) after 14 looks (of 16 cells)
250: not there after 16 looks (of 16 cells)
a 1,000 x 1,000 table: up to 1,000,000 looks per question
```

<!-- slide -->

```javascript
// Step 1, the slow way: rows sorted left to right, columns sorted top to
// bottom. Find the target by reading the cells in order, row by row.
// We count the looks.
function findScan(M, target) {
  let looks = 0;
  for (let i = 0; i < M.length; i++) {
    for (let j = 0; j < M[0].length; j++) {
      looks += 1;
      if (M[i][j] === target) return [[i, j], looks];
    }
  }
  return [null, looks];
}

const price = [[120, 180, 260, 340],  // shipping price: rows = weight band,
               [150, 230, 310, 420],  // columns = distance band; both grow
               [210, 300, 390, 480],
               [260, 360, 470, 590]];
for (const t of [390, 360, 250]) {
  const [where, looks] = findScan(price, t);
  const text = where ? `found at (${where.join(", ")})` : "not there";
  console.log(`${t}: ${text}`, `after ${looks} looks (of ${4 * 4} cells)`);
}
console.log("a 1,000 x 1,000 table: up to 1,000,000 looks per question");
```

```text
390: found at (2, 2) after 11 looks (of 16 cells)
360: found at (3, 1) after 14 looks (of 16 cells)
250: not there after 16 looks (of 16 cells)
a 1,000 x 1,000 table: up to 1,000,000 looks per question
```

````

It finds the 390 after 11 looks, and has to read all 16 cells to be sure that 250 is not there. For a 1,000 × 1,000 table it is up to a million looks for one question.

### Step 2: walk the staircase

<!-- play: staircase -->

````carousel

```python
# Step 2, the finished version: start at the top-right corner. Every
# comparison rules out a row or a column: a bigger value rules out its
# column below, a smaller one its row to the left. Step 1 is the check.
def find(M, target):
    i, j, looks = 0, len(M[0]) - 1, 0
    while i < len(M) and j >= 0:
        looks += 1
        if M[i][j] == target:
            return (i, j), looks
        if M[i][j] > target:
            j -= 1                 # everything below in column j is bigger
        else:
            i += 1                 # everything left in row i is smaller
    return None, looks

price = [[120, 180, 260, 340],     # shipping price: rows = weight band,
         [150, 230, 310, 420],     # columns = distance band; both grow
         [210, 300, 390, 480],
         [260, 360, 470, 590]]
for t in (390, 360, 250):
    where, looks = find(price, t)
    print(f"{t}: found at {where}" if where else f"{t}: not there",
          f"after {looks} looks (of {4 * 4} cells)")


def find_scan(M, target):
    for i in range(len(M)):
        for j in range(len(M[0])):
            if M[i][j] == target:
                return (i, j)
    return None


same = all(find(price, t)[0] == find_scan(price, t)
           for t in range(100, 600))
print("same cell as reading in order, for targets 100 to 599:", same)
```

```text
390: found at (2, 2) after 4 looks (of 16 cells)
360: found at (3, 1) after 6 looks (of 16 cells)
250: not there after 7 looks (of 16 cells)
same cell as reading in order, for targets 100 to 599: True
```

<!-- slide -->

```javascript
// Step 2, the finished version: start at the top-right corner. Every
// comparison rules out a row or a column: a bigger value rules out its
// column below, a smaller one its row to the left. Step 1 is the check.
function find(M, target) {
  let i = 0, j = M[0].length - 1, looks = 0;
  while (i < M.length && j >= 0) {
    looks++;
    if (M[i][j] === target) return [[i, j], looks];
    if (M[i][j] > target) j--;     // everything below in column j is bigger
    else i++;                      // everything left in row i is smaller
  }
  return [null, looks];
}

const price = [[120, 180, 260, 340],  // shipping price: rows = weight band,
               [150, 230, 310, 420],  // columns = distance band; both grow
               [210, 300, 390, 480],
               [260, 360, 470, 590]];
for (const t of [390, 360, 250]) {
  const [where, looks] = find(price, t);
  console.log(where ? `${t}: found at (${where[0]}, ${where[1]})`
                    : `${t}: not there`,
    `after ${looks} looks (of ${4 * 4} cells)`);
}

function findScan(M, target) {
  for (let i = 0; i < M.length; i++) {
    for (let j = 0; j < M[0].length; j++) {
      if (M[i][j] === target) return [i, j];
    }
  }
  return null;
}

let same = true;
for (let t = 100; t < 600; t++) {
  const a = find(price, t)[0], b = findScan(price, t);
  if (String(a) !== String(b)) same = false;
}
console.log("same cell as reading in order, for targets 100 to 599:",
  same ? "True" : "False");
```

```text
390: found at (2, 2) after 4 looks (of 16 cells)
360: found at (3, 1) after 6 looks (of 16 cells)
250: not there after 7 looks (of 16 cells)
same cell as reading in order, for targets 100 to 599: True
```

````

The same three answers, after 4, 6 and 7 looks, and the last line is the check: the staircase finds the same cell as reading in order for every target from 100 to 599.

Four facts to keep:

- **Either of the two "mixed" corners works.** From the bottom-left, which is the largest of its column and the smallest of its row: bigger means step up, smaller means step right.
- **Which copy it finds.** Values can repeat. Walking from the top-right, the first row where the walk meets the target is the smallest row that holds it, and in that row it meets the rightmost copy. To report the first copy, step left while the value stays equal. [Search in a Row-wise and Column-wise Sorted Matrix](/practice/code/search-row-and-column-sorted-matrix/) asks for exactly that.
- **Binary search in every row** also works, in O(n log m). For a square matrix the staircase is faster; for a very wide matrix with few rows, binary search per row can win.
- **This is not a fully sorted matrix.** If each row also starts above the end of the previous row, the matrix is one sorted list cut into rows, and a single binary search over all n × m cells takes O(log(n m)). The rate card does not promise that: 150 starts row 1, but row 0 ends at 340.

## Counting with the staircase

The second question, "how many options cost at most 300?", uses the same walk from the bottom-left corner. If the cell is at most x, so is everything above it in its column: add all of them at once (i + 1 cells) and step right. If it is bigger, step up.

### By hand

How many options on the rate card cost at most 300?

<details>
<summary>Answer</summary>

**8**: 120, 180, 260 in the first row; 150, 230 in the second; 210 and 300 in the third; 260 in the fourth.

</details>

### Step 1: count every cell

````carousel

```python
# Step 1, the slow way: how many cells are <= x? Look at every cell and
# count. One question reads all n * m cells.
price = [[120, 180, 260, 340],
         [150, 230, 310, 420],
         [210, 300, 390, 480],
         [260, 360, 470, 590]]
for x in (100, 250, 300, 400, 600):
    count = sum(v <= x for row in price for v in row)
    print(f"at most {x}: {count} options (16 cells read)")
print("a 1,000 x 1,000 table: 1,000,000 cells read per question")
```

```text
at most 100: 0 options (16 cells read)
at most 250: 5 options (16 cells read)
at most 300: 8 options (16 cells read)
at most 400: 12 options (16 cells read)
at most 600: 16 options (16 cells read)
a 1,000 x 1,000 table: 1,000,000 cells read per question
```

<!-- slide -->

```javascript
// Step 1, the slow way: how many cells are <= x? Look at every cell and
// count. One question reads all n * m cells.
const price = [[120, 180, 260, 340],
               [150, 230, 310, 420],
               [210, 300, 390, 480],
               [260, 360, 470, 590]];
for (const x of [100, 250, 300, 400, 600]) {
  const count = price.flat().filter((v) => v <= x).length;
  console.log(`at most ${x}: ${count} options (16 cells read)`);
}
console.log("a 1,000 x 1,000 table: 1,000,000 cells read per question");
```

```text
at most 100: 0 options (16 cells read)
at most 250: 5 options (16 cells read)
at most 300: 8 options (16 cells read)
at most 400: 12 options (16 cells read)
at most 600: 16 options (16 cells read)
a 1,000 x 1,000 table: 1,000,000 cells read per question
```

````

The counts are 0, 5, 8, 12 and 16, each after reading all 16 cells. For a 1,000 × 1,000 table, every question reads a million.

### Step 2: walk from the bottom-left corner

````carousel

```python
# Step 2, the finished version: start at the bottom-left corner. If the
# cell is <= x, so is everything above it: count the whole column part and
# step right. If it is bigger, step up. At most n + m steps per question.
# Step 1 is kept as the check.
def count_at_most(M, x):
    i, j, count = len(M) - 1, 0, 0
    while i >= 0 and j < len(M[0]):
        if M[i][j] <= x:
            count += i + 1         # rows 0..i of column j are all <= x
            j += 1
        else:
            i -= 1
    return count

price = [[120, 180, 260, 340],
         [150, 230, 310, 420],
         [210, 300, 390, 480],
         [260, 360, 470, 590]]
for x in (100, 250, 300, 400, 600):
    brute = sum(v <= x for row in price for v in row)
    print(f"at most {x}: {count_at_most(price, x)} options"
          f" (checking all 16: {brute})")
```

```text
at most 100: 0 options (checking all 16: 0)
at most 250: 5 options (checking all 16: 5)
at most 300: 8 options (checking all 16: 8)
at most 400: 12 options (checking all 16: 12)
at most 600: 16 options (checking all 16: 16)
```

<!-- slide -->

```javascript
// Step 2, the finished version: start at the bottom-left corner. If the
// cell is <= x, so is everything above it: count the whole column part and
// step right. If it is bigger, step up. At most n + m steps per question.
// Step 1 is kept as the check.
function countAtMost(M, x) {
  let i = M.length - 1, j = 0, count = 0;
  while (i >= 0 && j < M[0].length) {
    if (M[i][j] <= x) {
      count += i + 1;              // rows 0..i of column j are all <= x
      j++;
    } else {
      i--;
    }
  }
  return count;
}

const price = [[120, 180, 260, 340],
               [150, 230, 310, 420],
               [210, 300, 390, 480],
               [260, 360, 470, 590]];
for (const x of [100, 250, 300, 400, 600]) {
  const brute = price.flat().filter((v) => v <= x).length;
  console.log(`at most ${x}: ${countAtMost(price, x)} options` +
    ` (checking all 16: ${brute})`);
}
```

```text
at most 100: 0 options (checking all 16: 0)
at most 250: 5 options (checking all 16: 5)
at most 300: 8 options (checking all 16: 8)
at most 400: 12 options (checking all 16: 12)
at most 600: 16 options (checking all 16: 16)
```

````

Each answer took at most n + m steps, and the count by reading every cell, kept in the program, agrees every time. This counting step is the heart of harder problems later in the program, such as "the k-th smallest value in a sorted matrix", which guesses a value and counts how many cells are below it.

### A table you never build

Take two sorted lists, laptop prices `A` and bag prices `B`. Put `A[i] + B[j]` in row i, column j. Every row grows (B is sorted) and every column grows (A is sorted): it is a matrix sorted both ways. "How many (laptop, bag) pairs cost at most the budget?" is exactly the count above. With 200,000 prices in each list the table would have 4 × 10¹⁰ cells, far too many to build, but the walk never needs it: one pointer moves down `A`, the other only ever moves left across `B`. That is the online-assessment problem of this lecture, [Pairs Within Budget](/practice/code/pairs-within-budget/).

## Rotating in place, ring by ring

Lecture 13 turned a square matrix clockwise with two easy steps: transpose, then reverse every row. Each cell moves twice. The other classic method moves each cell once, directly to where it belongs, working one **ring** (layer) at a time from the outside in.

On a ring, four cells form a cycle: a cell on the top side goes to the right side, the right side's cell goes to the bottom, the bottom's goes to the left, and the left's comes back to the top. Save one value, and the other three can be copied round the cycle into the freed cells.

```mermaid
flowchart LR
  T["top<br>M[first][first + k]"] -->|"moves to"| R["right<br>M[first + k][last]"]
  R -->|"moves to"| B["bottom<br>M[last][last - k]"]
  B -->|"moves to"| L["left<br>M[last - k][first]"]
  L -->|"moves to"| T
```

### By hand

Turn the 4 × 4 matrix of 1 to 16 a quarter turn clockwise. What are its first row and its last row?

<details>
<summary>Answer</summary>

The first row is **13, 9, 5, 1** (the left column, read from the bottom up) and the last row is **16, 12, 8, 4**.

</details>

### Step 1: move every cell into a new matrix

````carousel

```python
# Step 1: rotate an n x n matrix clockwise into a NEW matrix, moving
# every cell once to its place: (i, j) goes to (j, n - 1 - i).
def rotate_new(M):
    n = len(M)
    R = [[0] * n for _ in range(n)]
    for i in range(n):
        for j in range(n):
            R[j][n - 1 - i] = M[i][j]
    return R


M = [[1, 2, 3, 4],
     [5, 6, 7, 8],
     [9, 10, 11, 12],
     [13, 14, 15, 16]]
for row in rotate_new(M):
    print(row)
print("extra memory:", len(M) * len(M), "cells (a new matrix)")
n = 1000
print("for 1,000 x 1,000:", n * n, "extra cells")
```

```text
[13, 9, 5, 1]
[14, 10, 6, 2]
[15, 11, 7, 3]
[16, 12, 8, 4]
extra memory: 16 cells (a new matrix)
for 1,000 x 1,000: 1000000 extra cells
```

<!-- slide -->

```javascript
// Step 1: rotate an n x n matrix clockwise into a NEW matrix, moving
// every cell once to its place: (i, j) goes to (j, n - 1 - i).
const show = (r) => "[" + r.join(", ") + "]";
function rotateNew(M) {
  const n = M.length;
  const R = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) R[j][n - 1 - i] = M[i][j];
  }
  return R;
}

const M = [[1, 2, 3, 4],
           [5, 6, 7, 8],
           [9, 10, 11, 12],
           [13, 14, 15, 16]];
rotateNew(M).forEach((row) => console.log(show(row)));
console.log("extra memory:", M.length * M.length, "cells (a new matrix)");
const n = 1000;
console.log("for 1,000 x 1,000:", n * n, "extra cells");
```

```text
[13, 9, 5, 1]
[14, 10, 6, 2]
[15, 11, 7, 3]
[16, 12, 8, 4]
extra memory: 16 cells (a new matrix)
for 1,000 x 1,000: 1000000 extra cells
```

````

It is right, and needs a second matrix as big as the first: a million extra cells for 1,000 × 1,000.

### Step 2: move four cells at a time, in place

The code saves the top value, then fills the four cells in the opposite order, so that every cell is read before it is overwritten:

<!-- play: ring-rotate -->

````carousel

```python
# Step 2, the finished version: rotate in place, one ring at a time. Four
# cells form a cycle (left -> top -> right -> bottom -> left), so save one
# value and copy the other three round. The check is step 1's new matrix.
def rotate(M):
    n = len(M)
    for layer in range(n // 2):
        first, last = layer, n - 1 - layer
        for k in range(last - first):          # every cell of one side
            top = M[first][first + k]          # save one, then shift
            M[first][first + k] = M[last - k][first]    # left -> top
            M[last - k][first] = M[last][last - k]      # bottom -> left
            M[last][last - k] = M[first + k][last]      # right -> bottom
            M[first + k][last] = top                    # top -> right

M = [[1, 2, 3, 4],
     [5, 6, 7, 8],
     [9, 10, 11, 12],
     [13, 14, 15, 16]]
rotate(M)
for row in M:
    print(row)

# The same turn as lecture 13's transpose + reverse each row
N = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16]]
two_step = [list(col)[::-1] for col in zip(*N)]
print("same as transpose + reverse:", M == two_step)
```

```text
[13, 9, 5, 1]
[14, 10, 6, 2]
[15, 11, 7, 3]
[16, 12, 8, 4]
same as transpose + reverse: True
```

<!-- slide -->

```javascript
// Step 2, the finished version: rotate in place, one ring at a time. Four
// cells form a cycle (left -> top -> right -> bottom -> left), so save one
// value and copy the other three round. The check is step 1's new matrix.
const show = (r) => "[" + r.join(", ") + "]";
function rotate(M) {
  const n = M.length;
  for (let layer = 0; layer < Math.floor(n / 2); layer++) {
    const first = layer, last = n - 1 - layer;
    for (let k = 0; k < last - first; k++) {  // every cell of one side
      const top = M[first][first + k];         // save one, then shift
      M[first][first + k] = M[last - k][first];       // left -> top
      M[last - k][first] = M[last][last - k];         // bottom -> left
      M[last][last - k] = M[first + k][last];         // right -> bottom
      M[first + k][last] = top;                       // top -> right
    }
  }
}

const M = [[1, 2, 3, 4],
           [5, 6, 7, 8],
           [9, 10, 11, 12],
           [13, 14, 15, 16]];
rotate(M);
M.forEach((row) => console.log(show(row)));

// The same turn as lecture 13's transpose + reverse each row
const N = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16]];
const twoStep = N[0].map((_, j) => N.map((row) => row[j]).reverse());
console.log("same as transpose + reverse:",
  JSON.stringify(M) === JSON.stringify(twoStep) ? "True" : "False");
```

```text
[13, 9, 5, 1]
[14, 10, 6, 2]
[15, 11, 7, 3]
[16, 12, 8, 4]
same as transpose + reverse: True
```

````

An n × n matrix has n // 2 rings (the centre cell of an odd n stays where it is), and the ring from `first` to `last` needs `last - first` steps of four moves. Both methods are O(n²) time and O(1) extra space. Transpose plus reverse is easier to get right and to check; the ring method is the one to explain when an interviewer asks you to "move each value once". [Rotate Matrix](/practice/code/rotate-matrix/) accepts either.

## Filling a spiral

Lecture 13 read a matrix in spiral order with four walls. Writing the numbers 1 to n² in spiral order can use the same walls, or a second idea that is often shorter to get right: keep a **direction**, and **turn right** whenever the next cell is off the grid or already filled.

### By hand

Fill a 3 × 3 grid with 1 to 9 in spiral order. What does the middle row look like?

<details>
<summary>Answer</summary>

The grid is 1, 2, 3 / 8, 9, 4 / 7, 6, 5, so the middle row is **8, 9, 4**.

</details>

### Step 1: four walls

The walls of the last lecture, used to write instead of to read.

````carousel

```python
# Step 1: fill an n x n grid with 1, 2, ..., n * n in spiral order with
# four walls. Fill the top row, then the right column, then the bottom
# row, then the left column, and move each wall in after its side.
def spiral_fill_walls(n):
    grid = [[0] * n for _ in range(n)]
    top, bottom, left, right = 0, n - 1, 0, n - 1
    v = 1
    while top <= bottom and left <= right:
        for j in range(left, right + 1):
            grid[top][j] = v
            v += 1
        top += 1
        for i in range(top, bottom + 1):
            grid[i][right] = v
            v += 1
        right -= 1
        if top <= bottom:
            for j in range(right, left - 1, -1):
                grid[bottom][j] = v
                v += 1
            bottom -= 1
        if left <= right:
            for i in range(bottom, top - 1, -1):
                grid[i][left] = v
                v += 1
            left += 1
    return grid


for n in (1, 3, 4):
    print(f"n = {n}:")
    for row in spiral_fill_walls(n):
        print("  " + " ".join(f"{v:2}" for v in row))
print("four walls, four loops, and two guards to get right")
```

```text
n = 1:
   1
n = 3:
   1  2  3
   8  9  4
   7  6  5
n = 4:
   1  2  3  4
  12 13 14  5
  11 16 15  6
  10  9  8  7
four walls, four loops, and two guards to get right
```

<!-- slide -->

```javascript
// Step 1: fill an n x n grid with 1, 2, ..., n * n in spiral order with
// four walls. Fill the top row, then the right column, then the bottom
// row, then the left column, and move each wall in after its side.
function spiralFillWalls(n) {
  const grid = Array.from({ length: n }, () => new Array(n).fill(0));
  let top = 0, bottom = n - 1, left = 0, right = n - 1, v = 1;
  while (top <= bottom && left <= right) {
    for (let j = left; j <= right; j++) grid[top][j] = v++;
    top += 1;
    for (let i = top; i <= bottom; i++) grid[i][right] = v++;
    right -= 1;
    if (top <= bottom) {
      for (let j = right; j >= left; j--) grid[bottom][j] = v++;
      bottom -= 1;
    }
    if (left <= right) {
      for (let i = bottom; i >= top; i--) grid[i][left] = v++;
      left += 1;
    }
  }
  return grid;
}

for (const n of [1, 3, 4]) {
  console.log(`n = ${n}:`);
  for (const row of spiralFillWalls(n)) {
    console.log("  " + row.map((v) => String(v).padStart(2)).join(" "));
  }
}
console.log("four walls, four loops, and two guards to get right");
```

```text
n = 1:
   1
n = 3:
   1  2  3
   8  9  4
   7  6  5
n = 4:
   1  2  3  4
  12 13 14  5
  11 16 15  6
  10  9  8  7
four walls, four loops, and two guards to get right
```

````

It gives the same grids as below. It is right, and has four loops and two guards, and every one of them is a place for an off-by-one.

### Step 2: a direction, and a turn

````carousel

```python
# Step 2, the finished version: keep a direction and turn right whenever
# the next cell is off the grid or already filled. The filled cells act as
# walls that the walk builds behind itself. The check is the corners the
# lecture names: the top-right holds n, the bottom-right 2n - 1, the
# bottom-left 3n - 2.
def spiral_fill(n):
    grid = [[0] * n for _ in range(n)]
    moves = [(0, 1), (1, 0), (0, -1), (-1, 0)]   # right, down, left, up
    i, j, d = 0, 0, 0
    for value in range(1, n * n + 1):
        grid[i][j] = value
        di, dj = moves[d]
        ni, nj = i + di, j + dj
        if not (0 <= ni < n and 0 <= nj < n) or grid[ni][nj] != 0:
            d = (d + 1) % 4                       # turn right
            di, dj = moves[d]
            ni, nj = i + di, j + dj
        i, j = ni, nj
    return grid

for n in (1, 3, 4):
    print(f"n = {n}:")
    for row in spiral_fill(n):
        print("  " + " ".join(f"{v:2}" for v in row))

ok = True
for n in range(2, 10):
    g = spiral_fill(n)
    ok = ok and g[0][n - 1] == n and g[n - 1][n - 1] == 2 * n - 1 \
        and g[n - 1][0] == 3 * n - 2
print("corners n, 2n - 1, 3n - 2 for n = 2..9:", ok)
```

```text
n = 1:
   1
n = 3:
   1  2  3
   8  9  4
   7  6  5
n = 4:
   1  2  3  4
  12 13 14  5
  11 16 15  6
  10  9  8  7
corners n, 2n - 1, 3n - 2 for n = 2..9: True
```

<!-- slide -->

```javascript
// Step 2, the finished version: keep a direction and turn right whenever
// the next cell is off the grid or already filled. The filled cells act as
// walls that the walk builds behind itself. The check is the corners the
// lecture names: the top-right holds n, the bottom-right 2n - 1, the
// bottom-left 3n - 2.
function spiralFill(n) {
  const grid = Array.from({ length: n }, () => Array(n).fill(0));
  // right, down, left, up
  const moves = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  let i = 0, j = 0, d = 0;
  for (let value = 1; value <= n * n; value++) {
    grid[i][j] = value;
    let [ni, nj] = [i + moves[d][0], j + moves[d][1]];
    if (ni < 0 || ni >= n || nj < 0 || nj >= n || grid[ni][nj] !== 0) {
      d = (d + 1) % 4;                               // turn right
      [ni, nj] = [i + moves[d][0], j + moves[d][1]];
    }
    [i, j] = [ni, nj];
  }
  return grid;
}

for (const n of [1, 3, 4]) {
  console.log(`n = ${n}:`);
  for (const row of spiralFill(n)) {
    console.log("  " + row.map((v) => String(v).padStart(2)).join(" "));
  }
}

let ok = true;
for (let n = 2; n < 10; n++) {
  const g = spiralFill(n);
  if (g[0][n - 1] !== n || g[n - 1][n - 1] !== 2 * n - 1 ||
      g[n - 1][0] !== 3 * n - 2) ok = false;
}
console.log("corners n, 2n - 1, 3n - 2 for n = 2..9:",
  ok ? "True" : "False");
```

```text
n = 1:
   1
n = 3:
   1  2  3
   8  9  4
   7  6  5
n = 4:
   1  2  3  4
  12 13 14  5
  11 16 15  6
  10  9  8  7
corners n, 2n - 1, 3n - 2 for n = 2..9: True
```

````

Keep the four directions in clockwise order (right, down, left, up); then `d = (d + 1) % 4` is a right turn. The filled cells act as walls that the walk builds behind itself. Check the corners of your answer: the top-right holds n, the bottom-right 2n - 1 and the bottom-left 3n - 2, and the last number, n², lands in the middle. [Spiral Order Matrix II](/practice/code/spiral-order-matrix-ii/) asks for this matrix.

## The longest run of 1s after one swap

A string of 0s and 1s, and one swap of any two characters. How long can the longest run of 1s get? A useful swap moves a 1 into a 0. For a 0 at index i, the new run is the 1s ending just before it, the moved 1, and the 1s starting just after it. Those two counts for every i come from two arrays, one carried in from each end, as in lecture 12.

### By hand

What is the longest run of 1s that one swap can make in "11011"? In "111011101"?

<details>
<summary>Answer</summary>

"11011" has four 1s, and joining the two runs would need a third 1 from elsewhere: there is none, so the best is **4**. "111011101" has seven 1s; swapping the 1 at the end into the 0 makes 1111111, a run of **7**.

</details>

### Step 1: try every swap

````carousel

```python
# Step 1, the slow way: the longest run of 1s after at most one swap of
# two characters. Try every swap of a 0 with a 1, and measure the longest
# run of 1s in each result. We count the swaps tried.
def longest_run(s):
    best = run = 0
    for ch in s:
        run = run + 1 if ch == "1" else 0
        best = max(best, run)
    return best


def swap_brute(s):
    best, tried = longest_run(s), 0
    for i in range(len(s)):
        for j in range(len(s)):
            if s[i] == "0" and s[j] == "1":
                tried += 1
                t = list(s)
                t[i], t[j] = "1", "0"
                best = max(best, longest_run(t))
    return best, tried


for s in ["111011101", "11011", "1110111", "000", "0101"]:
    print(f"{s:>10}: {swap_brute(s)}")
n = 1000
print("500 zeros and 500 ones:", 500 * 500, "swaps, each followed by a")
print("pass over", n, "characters:", 500 * 500 * n, "steps")
```

```text
 111011101: (7, 14)
     11011: (4, 4)
   1110111: (6, 6)
       000: (0, 0)
      0101: (2, 4)
500 zeros and 500 ones: 250000 swaps, each followed by a
pass over 1000 characters: 250000000 steps
```

<!-- slide -->

```javascript
// Step 1, the slow way: the longest run of 1s after at most one swap of
// two characters. Try every swap of a 0 with a 1, and measure the longest
// run of 1s in each result. We count the swaps tried.
function longestRun(s) {
  let best = 0, run = 0;
  for (const ch of s) {
    run = ch === "1" ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

function swapBrute(s) {
  let best = longestRun(s), tried = 0;
  for (let i = 0; i < s.length; i++) {
    for (let j = 0; j < s.length; j++) {
      if (s[i] === "0" && s[j] === "1") {
        tried += 1;
        const t = [...s];
        [t[i], t[j]] = ["1", "0"];
        best = Math.max(best, longestRun(t));
      }
    }
  }
  return [best, tried];
}

for (const s of ["111011101", "11011", "1110111", "000", "0101"]) {
  console.log(`${s.padStart(10)}: (${swapBrute(s).join(", ")})`);
}
const n = 1000;
console.log("500 zeros and 500 ones:", 500 * 500,
  "swaps, each followed by a");
console.log("pass over", n, "characters:", 500 * 500 * n, "steps");
```

```text
 111011101: (7, 14)
     11011: (4, 4)
   1110111: (6, 6)
       000: (0, 0)
      0101: (2, 4)
500 zeros and 500 ones: 250000 swaps, each followed by a
pass over 1000 characters: 250000000 steps
```

````

The answers are 7, 4, 6, 0 and 2, and the second number is how many swaps were tried. For a string of 500 zeros and 500 ones it is 250,000 swaps, each followed by a pass over 1,000 characters: **250 million** steps.

### Step 2: count the runs on both sides of each 0

````carousel

```python
# Step 2, the finished version: for each 0, the run of 1s just left of it
# plus the run just right of it, plus 1 for the 1 moved into the gap, but
# only if a spare 1 exists. Two arrays carried in from the two ends. Step 1
# is kept as the check.
def longest_after_swap(s):
    n, total = len(s), s.count("1")
    left = [0] * n                  # 1s ending just before i
    right = [0] * n                 # 1s starting just after i
    for i in range(1, n):
        left[i] = left[i - 1] + 1 if s[i - 1] == "1" else 0
    for i in range(n - 2, -1, -1):
        right[i] = right[i + 1] + 1 if s[i + 1] == "1" else 0
    best = total if "0" not in s else 0
    for i in range(n):
        if s[i] == "0":
            joined = left[i] + right[i]
            best = max(best, joined + 1 if joined < total else joined)
    return best

for s in ["111011101", "11011", "1110111", "000", "0101"]:
    print(f"{s:>10}: {longest_after_swap(s)}")


def longest_run(s):
    best = run = 0
    for ch in s:
        run = run + 1 if ch == "1" else 0
        best = max(best, run)
    return best


def swap_brute(s):
    best = longest_run(s)
    for i in range(len(s)):
        for j in range(len(s)):
            if s[i] == "0" and s[j] == "1":
                t = list(s)
                t[i], t[j] = "1", "0"
                best = max(best, longest_run(t))
    return best


every = [format(k, f"0{n}b") for n in range(1, 9) for k in range(2 ** n)]
print("same as step 1 on all", len(every), "strings of 1 to 8 characters:",
      all(longest_after_swap(s) == swap_brute(s) for s in every))
```

```text
 111011101: 7
     11011: 4
   1110111: 6
       000: 0
      0101: 2
same as step 1 on all 510 strings of 1 to 8 characters: True
```

<!-- slide -->

```javascript
// Step 2, the finished version: for each 0, the run of 1s just left of it
// plus the run just right of it, plus 1 for the 1 moved into the gap, but
// only if a spare 1 exists. Two arrays carried in from the two ends. Step 1
// is kept as the check.
function longestAfterSwap(s) {
  const n = s.length, total = [...s].filter((c) => c === "1").length;
  const left = Array(n).fill(0);    // 1s ending just before i
  const right = Array(n).fill(0);   // 1s starting just after i
  for (let i = 1; i < n; i++) {
    left[i] = s[i - 1] === "1" ? left[i - 1] + 1 : 0;
  }
  for (let i = n - 2; i >= 0; i--) {
    right[i] = s[i + 1] === "1" ? right[i + 1] + 1 : 0;
  }
  let best = s.includes("0") ? 0 : total;
  for (let i = 0; i < n; i++) {
    if (s[i] === "0") {
      const joined = left[i] + right[i];
      best = Math.max(best, joined < total ? joined + 1 : joined);
    }
  }
  return best;
}

for (const s of ["111011101", "11011", "1110111", "000", "0101"]) {
  console.log(`${s.padStart(10)}: ${longestAfterSwap(s)}`);
}

function longestRun(s) {
  let best = 0, run = 0;
  for (const ch of s) {
    run = ch === "1" ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

function swapBrute(s) {
  let best = longestRun(s);
  for (let i = 0; i < s.length; i++) {
    for (let j = 0; j < s.length; j++) {
      if (s[i] === "0" && s[j] === "1") {
        const t = [...s];
        [t[i], t[j]] = ["1", "0"];
        best = Math.max(best, longestRun(t));
      }
    }
  }
  return best;
}

const every = [];
for (let n = 1; n <= 8; n++) {
  for (let k = 0; k < 2 ** n; k++) {
    every.push(k.toString(2).padStart(n, "0"));
  }
}
const agree = every.every((s) => longestAfterSwap(s) === swapBrute(s));
console.log("same as step 1 on all", every.length,
  "strings of 1 to 8 characters:", agree ? "True" : "False");
```

```text
 111011101: 7
     11011: 4
   1110111: 6
       000: 0
      0101: 2
same as step 1 on all 510 strings of 1 to 8 characters: True
```

````

The one subtle rule: **the moved 1 has to come from somewhere**. In `"11011"`, joining the two runs needs a third 1 from elsewhere, and there is none: there are four 1s in total, so the best is 4, not 5. When the joined length is less than the number of 1s, a spare exists and the run gets the extra 1; otherwise it does not. A string with no 0 at all keeps its full length.

Two close cousins, so you can tell them apart in an interview:

- **Flip one 0** into a 1 (instead of swapping): no 1 has to be found elsewhere, so the cap disappears, and the answer is the longest window that holds at most one 0.
- **Flip up to k zeros**: the same window with at most k zeros, a sliding window that later lectures build in full.

[Length of Longest Consecutive Ones](/practice/code/length-of-longest-consecutive-ones/) is the swap version.

## Rain water: both sides of every bar

Bars of width 1 stand side by side. After rain, water sits between them. How much? Look at one bar. Water above it is held in by the tallest bar somewhere to its left and the tallest somewhere to its right, and it can rise only to the lower of those two. So the water above bar i is `min(tallest on the left, tallest on the right) - height[i]`, counting the bar itself in both, which makes it never negative.

"The tallest on the left" for every i is a **prefix maximum**, and "the tallest on the right" a **suffix maximum**: one pass each, the "prefix and suffix together" pattern from lecture 12.

### By hand

The bars have the heights [3, 0, 2, 0, 4]. How much water sits above each bar, and how much in all?

<details>
<summary>Answer</summary>

The first and last bar hold nothing. Bar 1 (height 0): min(3, 4) - 0 = **3**. Bar 2 (height 2): min(3, 4) - 2 = **1**. Bar 3 (height 0): min(3, 4) - 0 = **3**. In all **7**.

</details>

### Step 1: search both sides of every bar

````carousel

```python
# Step 1, the slow way: the water above bar i is min(tallest bar on its
# left, tallest bar on its right) - its own height. For every bar, search
# both sides for the tallest. We count the bars looked at.
h = [3, 0, 2, 0, 4, 1, 0, 2, 3, 1]
n = len(h)
water, looked = [], 0
for i in range(n):
    left = max(h[:i + 1])
    right = max(h[i:])
    looked += n + 1
    water.append(min(left, right) - h[i])
print("heights:", h)
print("water:  ", water, "total", sum(water))
print("bars looked at:", looked)
big = 100000
print("n = 100,000:", big * (big + 1), "bars looked at")
```

```text
heights: [3, 0, 2, 0, 4, 1, 0, 2, 3, 1]
water:   [0, 3, 1, 3, 0, 2, 3, 1, 0, 0] total 13
bars looked at: 110
n = 100,000: 10000100000 bars looked at
```

<!-- slide -->

```javascript
// Step 1, the slow way: the water above bar i is min(tallest bar on its
// left, tallest bar on its right) - its own height. For every bar, search
// both sides for the tallest. We count the bars looked at.
const show = (r) => "[" + r.join(", ") + "]";
const maxOf = (xs) => xs.reduce((x, y) => Math.max(x, y), 0);
const h = [3, 0, 2, 0, 4, 1, 0, 2, 3, 1];
const n = h.length;
const water = [];
let looked = 0;
for (let i = 0; i < n; i++) {
  const left = maxOf(h.slice(0, i + 1));
  const right = maxOf(h.slice(i));
  looked += n + 1;
  water.push(Math.min(left, right) - h[i]);
}
console.log("heights:", show(h));
const total = water.reduce((s, x) => s + x, 0);
console.log("water:  ", show(water), "total", total);
console.log("bars looked at:", looked);
const big = 100000;
console.log("n = 100,000:", big * (big + 1), "bars looked at");
```

```text
heights: [3, 0, 2, 0, 4, 1, 0, 2, 3, 1]
water:   [0, 3, 1, 3, 0, 2, 3, 1, 0, 0] total 13
bars looked at: 110
n = 100,000: 10000100000 bars looked at
```

````

The water is 13 for the lecture's bars, found by looking at 110 bars for ten of them. For n = 100,000 it is **10,000,100,000** looks.

### Step 2: carry the tallest from each end

```mermaid
flowchart LR
  H["heights<br>3 0 2 0 4 ..."] --> P["left max, from the left<br>3 3 3 3 4 ..."]
  H --> Q["right max, from the right<br>4 4 4 4 4 ..."]
  P --> W["water[i] = min(left, right) - height[i]"]
  Q --> W
  W --> T["add it all up"]
```

<!-- play: rain-water -->

````carousel

```python
# Step 2, the finished version: carry the tallest bar in one pass from each
# end: a prefix maximum from the left and a suffix maximum from the right.
# Then every bar is a lookup. The picture: # is a bar, ~ is water.
h = [3, 0, 2, 0, 4, 1, 0, 2, 3, 1]
n = len(h)
left = [0] * n
right = [0] * n
left[0] = h[0]
for i in range(1, n):
    left[i] = max(left[i - 1], h[i])      # tallest bar in h[0..i]
right[n - 1] = h[n - 1]
for i in range(n - 2, -1, -1):
    right[i] = max(right[i + 1], h[i])    # tallest bar in h[i..n-1]
water = [min(left[i], right[i]) - h[i] for i in range(n)]
print("heights:", h)
print("left:   ", left)
print("right:  ", right)
print("water:  ", water, "total", sum(water))

for level in range(max(h), 0, -1):        # a picture: # bar, ~ water
    print("  " + "".join("#" if h[i] >= level else
                         "~" if h[i] + water[i] >= level else " "
                         for i in range(n)))
```

```text
heights: [3, 0, 2, 0, 4, 1, 0, 2, 3, 1]
left:    [3, 3, 3, 3, 4, 4, 4, 4, 4, 4]
right:   [4, 4, 4, 4, 4, 3, 3, 3, 3, 1]
water:   [0, 3, 1, 3, 0, 2, 3, 1, 0, 0] total 13
      #     
  #~~~#~~~# 
  #~#~#~~## 
  #~#~##~###
```

<!-- slide -->

```javascript
// Step 2, the finished version: carry the tallest bar in one pass from each
// end: a prefix maximum from the left and a suffix maximum from the right.
// Then every bar is a lookup. The picture: # is a bar, ~ is water.
const show = (r) => "[" + r.join(", ") + "]";
const h = [3, 0, 2, 0, 4, 1, 0, 2, 3, 1];
const n = h.length;
const left = Array(n).fill(0), right = Array(n).fill(0);
left[0] = h[0];
for (let i = 1; i < n; i++) left[i] = Math.max(left[i - 1], h[i]);
right[n - 1] = h[n - 1];
for (let i = n - 2; i >= 0; i--) right[i] = Math.max(right[i + 1], h[i]);
const water = h.map((x, i) => Math.min(left[i], right[i]) - x);
console.log("heights:", show(h));
console.log("left:   ", show(left));
console.log("right:  ", show(right));
console.log("water:  ", show(water), "total",
  water.reduce((s, x) => s + x, 0));

for (let level = Math.max(...h); level > 0; level--) {  // # bar, ~ water
  console.log("  " + h.map((x, i) => x >= level ? "#"
    : x + water[i] >= level ? "~" : " ").join(""));
}
```

```text
heights: [3, 0, 2, 0, 4, 1, 0, 2, 3, 1]
left:    [3, 3, 3, 3, 4, 4, 4, 4, 4, 4]
right:   [4, 4, 4, 4, 4, 3, 3, 3, 3, 1]
water:   [0, 3, 1, 3, 0, 2, 3, 1, 0, 0] total 13
      #     
  #~~~#~~~# 
  #~#~#~~## 
  #~#~##~###
```

````

Recomputing the two maximums for every bar is O(n²); carrying them is O(n) time and O(n) space. A well-known refinement keeps two pointers, one at each end, and always moves the side whose running maximum is smaller: that side's water is already decided, because the other side has a bar at least as tall. It needs O(1) extra space. [Trapping Rain Water](/practice/code/trapping-rain-water/) asks for this; the arrays version above is the one to write first.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| A matrix sorted both ways | Start at the top-right or the bottom-left | Start at the top-left: both ways are bigger |
| Row with the most 1s | One column pointer that only moves left | Reset it to the right edge for every row |
| Ties for the most 1s | Move only on strictly more 1s, so the first row stays | Update the best on a tie |
| Search with repeated values | Step left over equal values for the first copy | Return the first copy the walk meets |
| "Fully sorted" or only "sorted both ways"? | Check whether each row starts above the previous row's end | Run one binary search over every cell |
| Counting cells at most x | From the bottom-left, add a whole column part at once | Count cell by cell |
| Pairs from two sorted lists | Walk one list forward, the other pointer backward | Check every pair, or restart the pointer |
| Rotating ring by ring | Save one value, copy the other three in reverse order | Overwrite a cell before reading it |
| Spiral fill | Turn right when the next cell is off the grid or filled | Forget that filled cells are walls too |
| Longest ones after a swap | Add 1 only if a spare 1 exists | Always add 1: "11011" gives 5 |
| No 0 in the string | Return its length | Loop over the zeros and return 0 |
| Rain water | min(left max, right max) - height, maxes including the bar | Recompute the maxes for every bar |

## Cheat sheet

| When you see | Think |
|---|---|
| Rows of 0s then 1s | Staircase from the top-right, O(n + m) |
| Rows and columns sorted, find x | Start at the top-right: bigger, go left; smaller, go down |
| Rows and columns sorted, count at most x | From the bottom-left: fits, add i + 1 and go right; else go up |
| Each row starts above the previous row's end | One binary search over n × m cells |
| Pairs A[i] + B[j] at most a budget | A sorted table never built: two pointers |
| Rotate in place | Transpose + reverse, or four-cell cycles per ring |
| Fill a spiral | Direction list, turn right when blocked |
| Join two runs with one swap | left run + right run, + 1 only if a spare exists |
| Water, light or view from both sides | Prefix maximum and suffix maximum |
| Many range sums | Prefix sums (lecture 11) |
| Many range additions | Difference array (lecture 11) |
| Best subarray sum | Kadane (lecture 10) |

## Real-world examples

- **Rate cards and price tables.** Shipping rates by weight and distance, life insurance premiums by age and amount of cover: tables that grow along both directions, where the staircase answers "is there a price of exactly x?" and "how many options fit my budget?".
- **Young tableaux.** In combinatorics, a standard Young tableau is a grid of numbers increasing along every row and every column, the same shape of order as the rate card.
- **Calendars.** In a row of time slots marked free (1) or busy (0), moving one meeting elsewhere is a swap; the longest free block after moving one meeting is the "longest run of 1s after one swap", cap included.
- **Merging sorted data.** The merge step of merge sort, and the sort-merge join that databases use to join two sorted tables, walk two sorted lists with one pointer each that never goes back: the same movement as counting pairs within a budget.
- **Images and games.** Turning a square image in place moves every pixel through the four-cell cycles of its ring. Falling-block games turn each piece on a small square grid.
- **Spirals.** Ulam's spiral writes the whole numbers on a square spiral and marks the primes, which then cluster along diagonal lines. Search-and-rescue teams use an "expanding square" pattern, a spiral flown outward from the last known position.
- **Terrain and floods.** The two-dimensional version of rain water, on a height map, is how terrain tools find where water pools on a digital elevation model ("depression filling"), with an algorithm called Priority-Flood.

## Practice

### 1. Staircase by hand

M = [[2, 5, 9, 14], [4, 8, 12, 18], [7, 11, 15, 20], [10, 13, 19, 25]] is sorted along its rows and its columns. Search for 13 and for 16 from the top-right corner. List the values you look at.

<details>
<summary>Answer</summary>

For 13: 14 (bigger, left), 9 (smaller, down), 12 (smaller, down), 15 (bigger, left), 11 (smaller, down), **13**: found at (3, 1) after 6 looks. For 16: 14 (smaller, down), 18 (bigger, left), 12 (smaller, down), 15 (smaller, down), 19 (bigger, left), 13 (smaller, down), and the walk leaves the grid: **not there**, after 6 looks out of 16 cells.

</details>

### 2. Count by hand

In the same M, count the cells that are at most 12 with the walk from the bottom-left. Write down each step.

<details>
<summary>Answer</summary>

10 fits: add 4 (column 0, rows 0 to 3), go right. 13 is too big: go up. 11 fits: add 3, go right. 15 is too big: go up. 12 fits: add 2, go right. 18 is too big: go up. 14 is too big: go up, and the walk leaves the grid. **4 + 3 + 2 = 9** cells, in 7 steps. Check: 2, 5, 9 / 4, 8, 12 / 7, 11 / 10.

</details>

### 3. One ring, step by step

Rotate [[1, 2, 3], [4, 5, 6], [7, 8, 9]] clockwise with the ring method. There is one ring (first = 0, last = 2) and two steps, k = 0 and k = 1. Write the matrix after each step.

<details>
<summary>Answer</summary>

k = 0 moves the four corners: save 1; 7 goes to the top-left, 9 to the bottom-left, 3 to the bottom-right, and the saved 1 to the top-right: **[[7, 2, 1], [4, 5, 6], [9, 8, 3]]**. k = 1 moves the four edge middles: save 2; 4 goes up, 8 goes left, 6 goes down, and 2 goes to the right: **[[7, 4, 1], [8, 5, 2], [9, 6, 3]]**. The centre 5 never moves.

</details>

### 4. Read a spiral

spiral_matrix(5) is [[1, 2, 3, 4, 5], [16, 17, 18, 19, 6], [15, 24, 25, 20, 7], [14, 23, 22, 21, 8], [13, 12, 11, 10, 9]]. Where are 25 and 20, and what is at row 3, column 1? Check the corner rule: n, 2n - 1, 3n - 2.

<details>
<summary>Answer</summary>

25 = n² is in the centre, **(2, 2)**. 20 is at **(2, 3)**: the second ring goes 17, 18, 19 along row 1, then down to 20 and 21. Row 3, column 1 holds **23**. The corners are 5 (= n), 9 (= 2n - 1) and 13 (= 3n - 2), as the rule says.

</details>

### 5. One swap

What is the longest run of 1s after one swap in "0111011011100"? And in "01110110"?

<details>
<summary>Answer</summary>

"0111011011100" has eight 1s. The 0 at index 4 joins runs of 3 and 2 (5), and a spare 1 exists, so **6**; the 0 at index 7 joins 2 and 3, also 6. In "01110110" there are five 1s, and the 0 at index 4 joins 3 and 2 = 5, which uses every 1: no spare, so the answer is **5**, not 6.

</details>

### 6. Rain water by hand

Heights [4, 1, 3, 1, 5, 2, 2, 6, 0, 2]. Write the left maximums, the right maximums and the water above each bar.

<details>
<summary>Answer</summary>

Left max: 4, 4, 4, 4, 5, 5, 5, 6, 6, 6. Right max: 6, 6, 6, 6, 6, 6, 6, 6, 2, 2. Water, min(left, right) - height: 0, 3, 1, 3, 0, 3, 3, 0, 2, 0. **Total 15.** The last bar holds nothing: its left max is 6, but its right max is its own height, 2.

</details>

> [!check]
> - I can name the tool for range sums, range updates, the best subarray and both-sides questions, and the lecture it came from
> - I can find the row with the most 1s with one pointer that only moves left, and keep the first row on a tie
> - I can explain why the staircase starts at the top-right or the bottom-left, and why it takes at most n + m steps
> - I can tell a matrix sorted both ways from a fully sorted one, and pick the staircase or one binary search
> - I can count the cells at most x, and count pairs from two sorted lists without building their table
> - I can rotate a square matrix in place ring by ring, saving one value per four-cell cycle
> - I can fill a spiral by turning right when blocked
> - I can find the longest run of 1s after one swap, with the spare-1 rule
> - I can compute rain water from prefix and suffix maximums, and describe the two-pointer version

## Project: a rate-card service

1. Build a rate card of n weight bands and m distance bands from two sorted lists, `base[i] + per_km[j]`, and write `exists(price)`, `count_at_most(budget)` and `cheapest_at_least(price)` using staircase walks. Test them against brute force on random cards up to 30 × 30.
2. Time `count_at_most` against a cell-by-cell count for n = m = 100, 1,000 and 3,000. How does each time grow when n doubles?
3. Write `rotate_rings(M)` and compare it with transpose plus reverse on every n from 1 to 30, and on four turns giving the original back.
4. Take a year of days as a string of 1s (worked) and 0s (off). Report the longest streak of worked days if one day off can be swapped with a worked day, and the longest if one day off can be turned into a worked day. Which one is never smaller, and why?

## Interview questions

> [!interview] "Search for a value in a matrix whose rows and columns are sorted."
> Start at the top-right corner. If the value there is bigger than the target, the rest of its column is too: step left. If it is smaller, the rest of its row is too: step down. Each step removes a row or a column, so it is O(n + m) time and O(1) space. The bottom-left works too; the top-left does not, because both neighbours are bigger. Compare with binary search per row, O(n log m), and with one binary search when the matrix is fully sorted row after row, O(log(n m)).

> [!interview] "How much rain water do these bars hold? Can you do it in O(1) extra space?"
> The water above bar i is min(max height to its left, max height to its right) minus its height, with both maximums counting the bar itself. Prefix and suffix maximum arrays give O(n) time and O(n) space. For O(1) space, keep two pointers at the ends and their running maximums, and move the side with the smaller maximum: its water is decided, because the other side has a bar at least as tall. Test flat bars, a single valley, and heights that only rise.

> [!interview] "Longest run of 1s if you may swap two characters once. And if you may flip one 0?"
> For each 0, add the run of 1s ending before it and the run starting after it, with both runs taken from arrays carried in from each end. With a swap, add 1 only if some 1 lies outside those two runs (the joined length is less than the total number of 1s); with no 0 at all, the answer is the length. With a flip, there is no cap: it is the longest window with at most one 0, a sliding window that generalises to k flips.

> [!interview] "Count the pairs, one from each of two sorted lists, whose sum is at most k."
> Think of the table of sums: sorted along rows and columns, n × m cells, never built. Walk the first list from the smallest value up, and keep a pointer into the second list that only moves left while the sum is too big; add pointer + 1 for each value. O(n + m) time, O(1) space; or binary search per value, O(n log m). Follow-up: the k-th smallest pair sum, by binary searching on the sum and using this count.

## Quiz

1. A matrix is sorted along its rows and its columns. Where does a staircase search start?
   - A) The top-left corner
   - B) The top-right corner
   - C) The centre
   - D) The bottom-right corner
2. What is the worst-case cost of one staircase search in an n × m matrix?
   - A) O(n × m)
   - B) O(log n + log m)
   - C) O(n + m)
   - D) O(n log m)
3. How many rings does the ring-by-ring rotation process in a 6 × 6 matrix?
   - A) 2
   - B) 3
   - C) 4
   - D) 6
4. What is the longest run of 1s after one swap in "11011"?
   - A) 2
   - B) 3
   - C) 4
   - D) 5
5. How much water do bars of heights [2, 0, 2] hold?
   - A) 0
   - B) 1
   - C) 2
   - D) 4
6. An array is fixed, and 10⁵ questions each ask for the sum of a range. Which tool fits?
   - A) Kadane's algorithm
   - B) Prefix sums
   - C) A staircase walk
   - D) A difference array

<details>
<summary>Show Answer Key</summary>

1. **B**: the top-right is the largest of its row and the smallest of its column, so each comparison points one way (the bottom-left works too).
2. **C**: every step removes a row or a column, and the walk never goes back.
3. **B**: n // 2 = 3 rings; with an odd n, the centre cell stays put.
4. **C**: there are only four 1s, so the moved 1 comes out of one of the runs.
5. **C**: the middle bar sits between two bars of height 2, so it holds min(2, 2) - 0 = 2.
6. **B**: one prefix array, then each question is one subtraction. A difference array is for range updates.

</details>

For more practice, take the full quiz set [Problems on arrays: staircase walks, rotation, spirals and runs](/practice/quiz/staircase-rotation-and-runs/) (16 questions, each with an explanation).

## Glossary

- **Sorted both ways:** a matrix whose rows are sorted left to right and whose columns are sorted top to bottom.
- **Fully sorted matrix:** sorted both ways and each row starting above the end of the previous one, so that the cells in reading order form one sorted list.
- **Staircase walk (saddleback search):** a walk from the top-right (or bottom-left) corner of a matrix sorted both ways, ruling out a row or a column at every step.
- **Ring (layer):** the cells at the same distance from the edge of a square matrix; an n × n matrix has n // 2 rings and, for odd n, a centre cell.
- **Four-cell cycle:** the four cells of a ring that a quarter turn moves into each other's places.
- **Run:** a stretch of equal consecutive values, such as a run of 1s.
- **Prefix maximum:** the largest value from the start up to index i.
- **Suffix maximum:** the largest value from index i to the end.
- **Two pointers:** two indexes into one or two lists, each moving in one direction, so that a pass costs O(n + m) in total.

## Practice problems for this lecture

The problem map sets these for this lecture's day:

| Problem | Kind | Level | |
|---|---|---|---|
| Search in a row wise and column wise sorted matrix | Code | Intermediate | [Solve it now](/practice/code/search-row-and-column-sorted-matrix/) |
| Length of longest consecutive ones | Code | Intermediate | [Solve it now](/practice/code/length-of-longest-consecutive-ones/) |
| Pattern Printing -1 | Code | Beginner | [Solve it now](/practice/code/number-triangle-pattern/) |
| Pattern Printing -2 | Code | Beginner | [Solve it now](/practice/code/right-aligned-triangle-pattern/) |
| Spiral Order Matrix II | Code | Beginner | [Solve it now](/practice/code/spiral-order-matrix-ii/) |
| Row with maximum number of ones | Code | Beginner | [Solve it now](/practice/code/row-with-maximum-number-of-ones/) |
| Rotate Matrix | Code | Beginner | [Solve it now](/practice/code/rotate-matrix/) |

The two pattern-printing problems are warm-ups with nested loops. And one more in the style of an online assessment:

| Problem | Level | |
|---|---|---|
| Pairs Within Budget: count the pairs from two sorted lists of 200,000 prices that fit a budget, a sorted table of 4 × 10¹⁰ sums that is never built (online assessment) | Intermediate | [Solve it now](/practice/code/pairs-within-budget/) |

[Trapping Rain Water](/practice/code/trapping-rain-water/) practises the last section of this lecture. Take the quiz set as well: [Problems on arrays: staircase walks, rotation, spirals and runs](/practice/quiz/staircase-rotation-and-runs/) (16 questions).

## Go deeper on the site

- [2D Matrices](../10-2d-matrices/README.md): the previous lecture, with rotation by transpose and reverse, and the four walls of a spiral
- [Prefix Sums and Carry Forward 2](../09-prefix-sums-and-carry-forward-2/README.md): a prefix array and a suffix array together, which rain water uses
- [Subarrays](../07-subarrays/README.md) for Kadane's algorithm, and [Prefix Sums and Carry Forward 1](../08-prefix-sums-and-carry-forward-1/README.md) for prefix sums and difference arrays
- [Arrays and Maths](../12-arrays-and-maths/README.md): the next lecture
- [Arrays 1](../../04-advanced-dsa-1/01-arrays-1/README.md) (lecture 31): Kadane's variants, range updates and rain water, in more depth
- Related problems: [Spiral Matrix](/practice/code/spiral-matrix/), [Count Close Pairs](/practice/code/count-close-pairs/) and [Binary Search](/practice/code/binary-search/)
- The [problem map](/practice/problem-map/#lecture-14): this lecture's place in the program

## Further reading & sources

- [Young tableau](https://en.wikipedia.org/wiki/Young_tableau) (Wikipedia) - grids that increase along every row and every column.
- [bisect](https://docs.python.org/3/library/bisect.html) (Python documentation) - binary search on a sorted list, for the O(n log m) versions of the searches and counts.
- [In-place matrix transposition](https://en.wikipedia.org/wiki/In-place_matrix_transposition) (Wikipedia) - transposing without a second matrix, and why non-square matrices are much harder.
- [numpy.rot90](https://numpy.org/doc/stable/reference/generated/numpy.rot90.html) (NumPy documentation) - quarter turns of arrays in a library.
- [Ulam spiral](https://en.wikipedia.org/wiki/Ulam_spiral) (Wikipedia) - the whole numbers written on a square spiral, with the primes marked.
- [Sort-merge join](https://en.wikipedia.org/wiki/Sort-merge_join) (Wikipedia) - two sorted inputs walked with one pointer each, inside a database.
- [Maximum subarray problem](https://en.wikipedia.org/wiki/Maximum_subarray_problem) (Wikipedia) - Kadane's algorithm and its history, for the toolbox recap.
- [Priority-Flood: an optimal depression-filling and watershed-labeling algorithm for digital elevation models](https://arxiv.org/abs/1511.04463) (Barnes, Lehman and Mulla, arXiv) - rain water on a real terrain.

## Next

Previous: [2D Matrices](../10-2d-matrices/README.md) · Next: [Arrays and Maths](../12-arrays-and-maths/README.md) · Track overview: [Track: Problem Solving Foundations 1](../README.md)
