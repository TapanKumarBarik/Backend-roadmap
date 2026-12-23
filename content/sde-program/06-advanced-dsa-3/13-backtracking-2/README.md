# Backtracking 2

<!-- hero: recursion -->
**Track 06: Advanced DSA 3 · Lecture 72 of 182 · Day 75** · Prerequisites: [Backtracking 1](../12-backtracking-1/README.md) (lecture 71): choose, explore, undo, and copying a finished path; [Recursion 3](../../03-problem-solving-foundations-2/08-recursion-3/README.md) (lecture 24): the recursion tree

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/06-advanced-dsa-3/13-backtracking-2.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **One queen per row, and reserve what it attacks:** a column and two diagonal families (row minus column, row plus column). For 8 queens that is **92 boards** in **2,057 calls**, where choosing 8 of the 64 squares first means **4,426,165,368** placements.
> 2. **Release exactly what you reserved:** for 10 queens the search makes **35,539 calls** and finds **724 boards**, against **17,310,309,456,440** placements to test.
> 3. **Validate the givens before searching a Sudoku:** the classic puzzle has **51 blanks** and is solved in **4,209 calls**, where trying every digit in every blank means a number with **49 digits** of boards. A repeated given returns an empty answer at once.
> 4. **The first route depends on the order of directions:** in an open 4 by 4 maze there are **184 routes** and the first in the order D, L, R, U is DDDRRR. Without a memory of visited cells there are **4,096** strings to try for length 6, and 32 of them reach the goal.
> 5. **With repeated values, branch once per distinct value that is left:** eight 1s and eight 2s give **12,870 orders** in **48,619 calls**, where labelling every copy means **20,922,789,888,000** orders. Every search here was checked against the slow way: **0 wrong**.

## Roadmap

A technician places four transmitters on a square grid. Two units interfere in the same row, column or diagonal. The upper-left corner looks safe on an empty board. Two rows later, that first choice can leave no legal square. How do you back out of a decision without disturbing earlier work?

**Backtracking 2** keeps the template of Backtracking 1 (choose, explore, undo) and adds two things: **reserving** exactly what a new choice can conflict with, and deciding whether you want **one answer** or **every answer**. Each of the five problems is taught the way the last lectures were: **by hand**, then **the slow way** with its cost counted, then **one change at a time**, each version checked against the one before.

After this lecture you will be able to:

- place queens one per row by reserving a column and both diagonal families, and release them on the way back
- solve a Sudoku by keeping a set of used digits for each row, column and box, and reject a repeated given before searching
- find the first route through a maze, and say why the order of directions decides which route is first
- list the unique subsets of a list with repeated values by skipping an equal sibling but allowing an equal descendant
- list the unique orderings of repeated symbols with a frequency map, one branch per distinct value left
- say when to return at the first answer and when to store a copy and keep going

> [!key] Represent exactly what a new choice can conflict with. Reserve those resources before recursion and release them after a failed branch, so a failed call leaves the state exactly as it found it. Decide whether success means stopping at the first witness (return `true` up the call chain) or enumerating every answer (store a copy, undo, continue). Check an empty input, one cell, repeated values, and the search against a slow brute force on small inputs.

![A dead end after columns 0, 2 and a complete placement in columns 1, 3, 0, 2.](images/boards.svg)

*A dead end after columns 0, 2 and a complete placement in columns 1, 3, 0, 2.*

## One answer or every answer?

When looking for one witness, return as soon as a complete solution is found. When collecting all answers, save a copy, undo the choice and explore the next branch. The difference is visible in the return paths of the queen and Sudoku solvers below.

## Place one queen per row

### By hand

Place queens at (0,0) and (1,2) using zero-based coordinates. Can row 2 take any column on a four-column board?

<details><summary>Reveal the reasoning</summary>

No. Columns 0 and 2 are occupied. Columns 1 and 3 are diagonal neighbors of (1,2). Undo the second queen and try another column. Eventually the first queen must move too.

</details>

### Step 1: the slow way

Choose n of the n × n squares, and test every pair of queens for a shared row, column or diagonal. Choosing four squares from sixteen produces 1,820 placements before testing attacks. The first change would be one queen per row (n^n placements), and the next one a different column for every row (n! orders), both before any diagonal check.

````carousel

```python
from itertools import combinations
from math import comb


def queens_by_squares(n):
    # choose n of the n * n squares, then test every pair for an attack
    boards, tried = 0, 0
    for squares in combinations(range(n * n), n):
        tried += 1
        cells = [divmod(s, n) for s in squares]
        safe = all(a[0] != b[0] and a[1] != b[1]
                   and abs(a[0] - b[0]) != abs(a[1] - b[1])
                   for a, b in combinations(cells, 2))
        boards += safe
    return boards, tried


boards, tried = queens_by_squares(4)
print(boards, "boards after", tried, "placements tried")
for n in (6, 8, 10):
    print(n, "queens:", comb(n * n, n), "placements to try")
```

```text
2 boards after 1820 placements tried
6 queens: 1947792 placements to try
8 queens: 4426165368 placements to try
10 queens: 17310309456440 placements to try
```

<!-- slide -->

```javascript
function queensBySquares(n) {
  // choose n of the n * n squares, then test every pair for an attack
  let boards = 0, tried = 0;
  const cells = [];
  function choose(start) {
    if (cells.length === n) {
      tried++;
      let safe = true;
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) {
          const [r1, c1] = cells[i], [r2, c2] = cells[j];
          if (r1 === r2 || c1 === c2 ||
              Math.abs(r1 - r2) === Math.abs(c1 - c2)) safe = false;
        }
      if (safe) boards++;
      return;
    }
    for (let s = start; s < n * n; s++) {
      cells.push([Math.floor(s / n), s % n]);
      choose(s + 1);
      cells.pop();
    }
  }
  choose(0);
  return [boards, tried];
}

function comb(a, b) {
  // each step stays an exact whole number
  let result = 1;
  for (let i = 1; i <= b; i++) result = (result * (a - b + i)) / i;
  return result;
}

const [boards, tried] = queensBySquares(4);
console.log(boards, "boards after", tried, "placements tried");
for (const n of [6, 8, 10])
  console.log(n, "queens:", comb(n * n, n), "placements to try");
```

```text
2 boards after 1820 placements tried
6 queens: 1947792 placements to try
8 queens: 4426165368 placements to try
10 queens: 17310309456440 placements to try
```

````

For 8 queens that is 4,426,165,368 placements, and for 10 queens it is 17,310,309,456,440.

### Step 2: reserve the column and both diagonals

At row r, try columns in increasing order. Reserve c, r−c and r+c together. A complete board is a list of row strings, so save a copy before undoing. Continue after a successful board because the question asks for every placement.

| Row | Column | Difference | Sum |
| --- | --- | --- | --- |
| 0 | 1 | −1 | 1 |
| 1 | 3 | −2 | 4 |
| 2 | 0 | 2 | 2 |
| 3 | 2 | 1 | 5 |

Ascending column order produces the requested order. Every legal board has one choice per row. The sets reject exactly the attacking positions. At most n! full column permutations and O(n) column checks per partial placement, plus O(n²) per emitted board.

Choose four columns and predict which row fails first. Step back to see exactly which queen moves next.

<!-- play: queens-search -->

A board is a list of strings. The letter Q marks a queen and a dot marks an empty cell. The check compares the boards with the slow way for sizes 1 to 5.

````carousel

```python
from itertools import combinations


def queens_by_squares(n):
    # the reference: every choice of n squares, tested pair by pair
    found = []
    for squares in combinations(range(n * n), n):
        cells = [divmod(s, n) for s in squares]
        if all(a[0] != b[0] and a[1] != b[1]
               and abs(a[0] - b[0]) != abs(a[1] - b[1])
               for a, b in combinations(cells, 2)):
            found.append(tuple("." * c + "Q" + "." * (n - c - 1)
                               for r, c in cells))
    return sorted(found)


calls = 0


def queens(n):
    cols, down, up = set(), set(), set()
    out, board = [], []

    def place(r):
        global calls
        calls += 1
        if r == n:
            out.append(board[:])        # a complete board: store a copy
            return
        for c in range(n):
            if c in cols or r - c in down or r + c in up:
                continue
            cols.add(c)                 # reserve the column, both diagonals
            down.add(r - c)
            up.add(r + c)
            board.append("." * c + "Q" + "." * (n - c - 1))
            place(r + 1)
            board.pop()                 # release them, in the same breath
            cols.remove(c)
            down.remove(r - c)
            up.remove(r + c)

    place(0)
    return out


for found in queens(4):
    print(" ".join(found))
wrong = 0
for n in range(1, 6):
    wrong += sorted(map(tuple, queens(n))) != queens_by_squares(n)
print("boards of size 1 to 5: wrong on", wrong)
for n in (6, 8, 10):
    calls = 0
    print(n, "queens:", len(queens(n)), "boards,", calls, "calls")
```

```text
.Q.. ...Q Q... ..Q.
..Q. Q... ...Q .Q..
boards of size 1 to 5: wrong on 0
6 queens: 4 boards, 153 calls
8 queens: 92 boards, 2057 calls
10 queens: 724 boards, 35539 calls
```

<!-- slide -->

```javascript
function queensBySquares(n) {
  // the reference: every choice of n squares, tested pair by pair
  const found = [], cells = [];
  function choose(start) {
    if (cells.length === n) {
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) {
          const [r1, c1] = cells[i], [r2, c2] = cells[j];
          if (r1 === r2 || c1 === c2 ||
              Math.abs(r1 - r2) === Math.abs(c1 - c2)) return;
        }
      found.push(cells.map(([r, c]) => c).join(","));
      return;
    }
    for (let s = start; s < n * n; s++) {
      cells.push([Math.floor(s / n), s % n]);
      choose(s + 1);
      cells.pop();
    }
  }
  choose(0);
  return found.sort();
}

let calls = 0;

function queens(n) {
  const cols = new Set(), down = new Set(), up = new Set();
  const out = [], board = [];
  function place(r) {
    calls++;
    if (r === n) {
      out.push([...board]);             // a complete board: store a copy
      return;
    }
    for (let c = 0; c < n; c++) {
      if (cols.has(c) || down.has(r - c) || up.has(r + c)) continue;
      cols.add(c);                      // reserve column and diagonals
      down.add(r - c);
      up.add(r + c);
      board.push(".".repeat(c) + "Q" + ".".repeat(n - c - 1));
      place(r + 1);
      board.pop();                      // release them, in the same breath
      cols.delete(c);
      down.delete(r - c);
      up.delete(r + c);
    }
  }
  place(0);
  return out;
}

for (const found of queens(4)) console.log(found.join(" "));
let wrong = 0;
for (let n = 1; n <= 5; n++) {
  const at = (b) => b.map((row) => row.indexOf("Q")).join(",");
  const fast = queens(n).map(at);
  if (fast.sort().join("|") !== queensBySquares(n).join("|")) wrong++;
}
console.log("boards of size 1 to 5: wrong on", wrong);
for (const n of [6, 8, 10]) {
  calls = 0;
  const count = queens(n).length;
  console.log(n, "queens:", count, "boards,", calls, "calls");
}
```

```text
.Q.. ...Q Q... ..Q.
..Q. Q... ...Q .Q..
boards of size 1 to 5: wrong on 0
6 queens: 4 boards, 153 calls
8 queens: 92 boards, 2057 calls
10 queens: 724 boards, 35539 calls
```

````

[Solve NQueens in the Practice Center](/practice/code/nqueens/)

## Reserve a digit in three places

### By hand

The row is 53..7.... and column 2 already contains 8. The top-left box contains 5, 3, 6, 9 and 8. Which digits remain at (0,2) if the column has no other givens?

<details><summary>Reveal the reasoning</summary>

Remove 3, 5 and 7 from the row. The box also removes 6, 9 and 8. The remaining digits are 1, 2 and 4. A remaining digit is a candidate, not a guarantee.

</details>

### Step 1: the slow way

Try nine digits for every empty cell and validate only full boards: 9^B assignments for B blanks. Even a single repeated given can make all of that work useless. To keep the slow way runnable, the example blanks four cells of a solved grid.

````carousel

```python
from itertools import product

SOLVED = ["534678912", "672195348", "198342567", "859761423", "426853791",
          "713924856", "961537284", "287419635", "345286179"]
PUZZLE = ["53..7....", "6..195...", ".98....6.", "8...6...3", "4..8.3..1",
          "7...2...6", ".6....28.", "...419..5", "....8..79"]


def valid(board):
    # every row, column and box holds the nine digits once
    groups = [board[r] for r in range(9)]
    groups += ["".join(board[r][c] for r in range(9)) for c in range(9)]
    for br in range(0, 9, 3):
        for bc in range(0, 9, 3):
            groups.append("".join(board[r][bc:bc + 3]
                                  for r in range(br, br + 3)))
    return all(len(set(g)) == 9 for g in groups)


def sudoku_by_filling(rows):
    # fill every blank with every digit, and validate only full boards
    blanks = [(r, c) for r in range(9) for c in range(9)
              if rows[r][c] == "."]
    tried = 0
    for digits in product("123456789", repeat=len(blanks)):
        tried += 1
        grid = [list(row) for row in rows]
        for (r, c), d in zip(blanks, digits):
            grid[r][c] = d
        board = ["".join(row) for row in grid]
        if valid(board):
            return board, tried
    return [], tried


# blank four cells of a solved grid
puzzle = [list(row) for row in SOLVED]
for r, c in ((0, 2), (0, 3), (4, 4), (8, 8)):
    puzzle[r][c] = "."
board, tried = sudoku_by_filling(["".join(row) for row in puzzle])
print(board[0], "after", tried, "of", 9 ** 4, "boards")
blanks = sum(row.count(".") for row in PUZZLE)
print("the puzzle in step 2 has", blanks, "blanks:",
      len(str(9 ** blanks)), "digits of boards to try")
```

```text
534678912 after 2637 of 6561 boards
the puzzle in step 2 has 51 blanks: 49 digits of boards to try
```

<!-- slide -->

```javascript
const SOLVED = ["534678912", "672195348", "198342567", "859761423",
  "426853791", "713924856", "961537284", "287419635", "345286179"];
const PUZZLE = ["53..7....", "6..195...", ".98....6.", "8...6...3",
  "4..8.3..1", "7...2...6", ".6....28.", "...419..5", "....8..79"];

function valid(board) {
  // every row, column and box holds the nine digits once
  const groups = [...board];
  for (let c = 0; c < 9; c++)
    groups.push(board.map((row) => row[c]).join(""));
  for (let br = 0; br < 9; br += 3)
    for (let bc = 0; bc < 9; bc += 3) {
      let box = "";
      for (let r = br; r < br + 3; r++) box += board[r].slice(bc, bc + 3);
      groups.push(box);
    }
  return groups.every((g) => new Set(g).size === 9);
}

function sudokuByFilling(rows) {
  // fill every blank with every digit, and validate only full boards
  const blanks = [];
  for (let r = 0; r < 9; r++)
    for (let c = 0; c < 9; c++) if (rows[r][c] === ".") blanks.push([r, c]);
  let tried = 0;
  const digits = [];
  function fill(i) {
    if (i === blanks.length) {
      tried++;
      const grid = rows.map((row) => [...row]);
      blanks.forEach(([r, c], k) => { grid[r][c] = digits[k]; });
      const board = grid.map((row) => row.join(""));
      return valid(board) ? board : null;
    }
    for (const d of "123456789") {
      digits[i] = d;
      const found = fill(i + 1);
      if (found) return found;
    }
    return null;
  }
  return [fill(0) || [], tried];
}

// blank four cells of a solved grid
const puzzle = SOLVED.map((row) => [...row]);
for (const [r, c] of [[0, 2], [0, 3], [4, 4], [8, 8]]) puzzle[r][c] = ".";
const [board, tried] = sudokuByFilling(puzzle.map((row) => row.join("")));
console.log(board[0], "after", tried, "of", 9 ** 4, "boards");
const blanks = PUZZLE.join("").split(".").length - 1;
console.log("the puzzle in step 2 has", blanks, "blanks:",
  String(9n ** BigInt(blanks)).length, "digits of boards to try");
```

```text
534678912 after 2637 of 6561 boards
the puzzle in step 2 has 51 blanks: 49 digits of boards to try
```

````

### Step 2: validate the givens and restore all three sets

Read the givens into nine row sets, nine column sets and nine box sets. Reject a repeated given immediately. Cell (r,c) belongs to box 3 times floor(r/3) plus floor(c/3). Fill the first blank in row order with the smallest available digit, undoing all three memberships on failure.

![Combine the highlighted row, column and box before trying a digit.](images/sudoku.svg)

*Combine the highlighted row, column and box before trying a digit.*

| Cell | Row group | Column group | Box index |
| --- | --- | --- | --- |
| (0,2) | 0 | 0 | 0 |
| (2,3) | 0 | 1 | 1 |
| (4,7) | 1 | 2 | 5 |
| (8,8) | 2 | 2 | 8 |

Row-major order and ascending digits make the first successful completion lexicographically smallest, which is also the first board the slow way meets. Candidate sets encode the exact constraints. For B blanks an upper bound is O(9^B) search nodes and O(B) call depth beyond the fixed board.

The example prints the first solved row. The function returns all nine rows, or an empty list if no completion exists.

````carousel

```python
from itertools import product

SOLVED = ["534678912", "672195348", "198342567", "859761423", "426853791",
          "713924856", "961537284", "287419635", "345286179"]
PUZZLE = ["53..7....", "6..195...", ".98....6.", "8...6...3", "4..8.3..1",
          "7...2...6", ".6....28.", "...419..5", "....8..79"]


def valid(board):
    groups = [board[r] for r in range(9)]
    groups += ["".join(board[r][c] for r in range(9)) for c in range(9)]
    for br in range(0, 9, 3):
        for bc in range(0, 9, 3):
            groups.append("".join(board[r][bc:bc + 3]
                                  for r in range(br, br + 3)))
    return all(len(set(g)) == 9 for g in groups)


def sudoku_by_filling(rows):
    # the reference: every digit in every blank, validate full boards
    blanks = [(r, c) for r in range(9) for c in range(9)
              if rows[r][c] == "."]
    for digits in product("123456789", repeat=len(blanks)):
        grid = [list(row) for row in rows]
        for (r, c), d in zip(blanks, digits):
            grid[r][c] = d
        board = ["".join(row) for row in grid]
        if valid(board):
            return board
    return []


calls = 0


def solve_sudoku(rows):
    board = [list(row) for row in rows]
    line, col, box = [[set() for _ in range(9)] for _ in range(3)]
    empty = []
    for r in range(9):
        for c in range(9):
            d = board[r][c]
            b = r // 3 * 3 + c // 3
            if d == ".":
                empty.append((r, c, b))
                continue
            # a repeated given can never be completed
            if d in line[r] or d in col[c] or d in box[b]:
                return []
            for group in (line[r], col[c], box[b]):
                group.add(d)

    def fill(i):
        global calls
        calls += 1
        if i == len(empty):
            return True
        r, c, b = empty[i]
        groups = (line[r], col[c], box[b])
        for d in "123456789":
            if any(d in group for group in groups):
                continue
            for group in groups:        # reserve the digit in all three
                group.add(d)
            board[r][c] = d
            if fill(i + 1):
                return True
            board[r][c] = "."           # release it from all three
            for group in groups:
                group.remove(d)
        return False

    return ["".join(row) for row in board] if fill(0) else []


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(solve_sudoku(PUZZLE)[0])
wrong = 0
for _ in range(100):
    grid = [list(row) for row in SOLVED]
    for _ in range(3):
        grid[rnd(9)][rnd(9)] = "."
    rows = ["".join(row) for row in grid]
    wrong += solve_sudoku(rows) != sudoku_by_filling(rows)
print("100 puzzles with up to 3 blanks: wrong on", wrong)
bad = list(PUZZLE)
bad[0] = "55..7...."
print("a repeated given:", solve_sudoku(bad))
calls = 0
solve_sudoku(PUZZLE)
print("the 51-blank puzzle:", calls, "calls")
```

```text
534678912
100 puzzles with up to 3 blanks: wrong on 0
a repeated given: []
the 51-blank puzzle: 4209 calls
```

<!-- slide -->

```javascript
const SOLVED = ["534678912", "672195348", "198342567", "859761423",
  "426853791", "713924856", "961537284", "287419635", "345286179"];
const PUZZLE = ["53..7....", "6..195...", ".98....6.", "8...6...3",
  "4..8.3..1", "7...2...6", ".6....28.", "...419..5", "....8..79"];

function valid(board) {
  const groups = [...board];
  for (let c = 0; c < 9; c++)
    groups.push(board.map((row) => row[c]).join(""));
  for (let br = 0; br < 9; br += 3)
    for (let bc = 0; bc < 9; bc += 3) {
      let box = "";
      for (let r = br; r < br + 3; r++) box += board[r].slice(bc, bc + 3);
      groups.push(box);
    }
  return groups.every((g) => new Set(g).size === 9);
}

function sudokuByFilling(rows) {
  // the reference: every digit in every blank, validate full boards
  const blanks = [];
  for (let r = 0; r < 9; r++)
    for (let c = 0; c < 9; c++) if (rows[r][c] === ".") blanks.push([r, c]);
  const digits = [];
  function fill(i) {
    if (i === blanks.length) {
      const grid = rows.map((row) => [...row]);
      blanks.forEach(([r, c], k) => { grid[r][c] = digits[k]; });
      const board = grid.map((row) => row.join(""));
      return valid(board) ? board : null;
    }
    for (const d of "123456789") {
      digits[i] = d;
      const found = fill(i + 1);
      if (found) return found;
    }
    return null;
  }
  return fill(0) || [];
}

let calls = 0;

function solveSudoku(rows) {
  const board = rows.map((s) => [...s]), blanks = [];
  const sets = Array.from({ length: 27 }, () => new Set());
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const box = 3 * Math.floor(r / 3) + Math.floor(c / 3);
      const groups = [sets[r], sets[9 + c], sets[18 + box]];
      const d = board[r][c];
      if (d === ".") blanks.push([r, c, groups]);
      else {
        // a repeated given can never be completed
        if (groups.some((s) => s.has(d))) return [];
        groups.forEach((s) => s.add(d));
      }
    }
  }
  function solve(i) {
    calls++;
    if (i === blanks.length) return true;
    const [r, c, groups] = blanks[i];
    for (const d of "123456789") {
      if (groups.some((s) => s.has(d))) continue;
      groups.forEach((s) => s.add(d));  // reserve the digit in all three
      board[r][c] = d;
      if (solve(i + 1)) return true;
      board[r][c] = ".";                // release it from all three
      groups.forEach((s) => s.delete(d));
    }
    return false;
  }
  return solve(0) ? board.map((row) => row.join("")) : [];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(solveSudoku(PUZZLE)[0]);
let wrong = 0;
for (let t = 0; t < 100; t++) {
  const grid = SOLVED.map((row) => [...row]);
  for (let k = 0; k < 3; k++) {
    const r = rnd(9);
    grid[r][rnd(9)] = ".";
  }
  const rows = grid.map((row) => row.join(""));
  if (JSON.stringify(solveSudoku(rows)) !==
      JSON.stringify(sudokuByFilling(rows))) wrong++;
}
console.log("100 puzzles with up to 3 blanks: wrong on", wrong);
const bad = [...PUZZLE];
bad[0] = "55..7....";
console.log("a repeated given:", JSON.stringify(solveSudoku(bad)));
calls = 0;
solveSudoku(PUZZLE);
console.log("the 51-blank puzzle:", calls, "calls");
```

```text
534678912
100 puzzles with up to 3 blanks: wrong on 0
a repeated given: []
the 51-blank puzzle: 4209 calls
```

````

[Solve Sudoku in the Practice Center](/practice/code/sudoku/)

## Find a route through a maze

### By hand

Every cell of a 2 by 2 maze is open. In direction order down, left, right, up, which route do you find first?

<details><summary>Reveal the reasoning</summary>

DR. From the lower-left cell, down and left cross the edge. Right reaches the goal. RD also works but comes later.

</details>

### Step 1: the slow way

Generate strings of moves and walk each one from the top-left cell, with no memory of the cells already visited. Such a walk can go in circles indefinitely. Even a grid with just two neighboring open cells permits endless reversals.

````carousel

```python
from itertools import product

MOVES = {"D": (1, 0), "L": (0, -1), "R": (0, 1), "U": (-1, 0)}


def walks_to_goal(grid, length):
    # every string of D, L, R, U of this length, with no memory of cells
    m, n = len(grid), len(grid[0])
    found = []
    for steps in product("DLRU", repeat=length):
        r = c = 0
        ok = True
        for ch in steps:
            r, c = r + MOVES[ch][0], c + MOVES[ch][1]
            if not (0 <= r < m and 0 <= c < n) or not grid[r][c]:
                ok = False
                break
        if ok and (r, c) == (m - 1, n - 1):
            found.append("".join(steps))
    return found


open_2x2 = [[1, 1], [1, 1]]
for length in (2, 4, 6):
    found = walks_to_goal(open_2x2, length)
    print("length", length, ":", len(found), "walks reach the goal;",
          4 ** length, "strings tried")
print("the walks of length 4:", " ".join(walks_to_goal(open_2x2, 4)))
print("length 20 would try", 4 ** 20, "strings")
```

```text
length 2 : 2 walks reach the goal; 16 strings tried
length 4 : 8 walks reach the goal; 256 strings tried
length 6 : 32 walks reach the goal; 4096 strings tried
the walks of length 4: DRLR DRUD DUDR DURD RDLR RDUD RLDR RLRD
length 20 would try 1099511627776 strings
```

<!-- slide -->

```javascript
const MOVES = { D: [1, 0], L: [0, -1], R: [0, 1], U: [-1, 0] };

function walksToGoal(grid, length) {
  // every string of D, L, R, U of this length, with no memory of cells
  const m = grid.length, n = grid[0].length, found = [];
  const steps = [];
  function walk() {
    if (steps.length === length) {
      let r = 0, c = 0, ok = true;
      for (const ch of steps) {
        r += MOVES[ch][0];
        c += MOVES[ch][1];
        if (r < 0 || r >= m || c < 0 || c >= n || !grid[r][c]) {
          ok = false;
          break;
        }
      }
      if (ok && r === m - 1 && c === n - 1) found.push(steps.join(""));
      return;
    }
    for (const ch of "DLRU") {
      steps.push(ch);
      walk();
      steps.pop();
    }
  }
  walk();
  return found;
}

const open2x2 = [[1, 1], [1, 1]];
for (const length of [2, 4, 6]) {
  const found = walksToGoal(open2x2, length);
  console.log("length", length, ":", found.length,
    "walks reach the goal;", 4 ** length, "strings tried");
}
console.log("the walks of length 4:", walksToGoal(open2x2, 4).join(" "));
console.log("length 20 would try", 4 ** 20, "strings");
```

```text
length 2 : 2 walks reach the goal; 16 strings tried
length 4 : 8 walks reach the goal; 256 strings tried
length 6 : 32 walks reach the goal; 4096 strings tried
the walks of length 4: DRLR DRUD DUDR DURD RDLR RDUD RLDR RLRD
length 20 would try 1099511627776 strings
```

````

### Step 2: keep just the cells on this route

Reject out-of-bounds, blocked and already visited cells. Mark the current cell on the route. Try D, L, R and U in that order. Keep the path if the recursive call succeeds. Otherwise remove the attempted move and release the cell when all four directions fail.

![From S, try down first. Right then reaches G without revisiting the start.](images/maze.svg)

*Both routes reach the goal. Trying down first returns DR before RD.*

| At | Try | Reason |
| --- | --- | --- |
| 0,0 | D | open |
| 1,0 | D | outside |
| 1,0 | L | outside |
| 1,0 | R | goal |

The first difference between two paths fixes their order, so a depth-first traversal in D,L,R,U order finds the first valid route. A branch cannot exceed the number of cells. Exponential worst-case search with O(rows·columns) working space.

The check collects every simple route on 300 random mazes and takes the first one in direction order.

````carousel

```python
DIRS = [("D", 1, 0), ("L", 0, -1), ("R", 0, 1), ("U", -1, 0)]


def all_routes(grid):
    # the reference: collect every simple route, then take the first
    m, n = len(grid), len(grid[0])
    routes = []

    def walk(r, c, seen, path):
        if not (0 <= r < m and 0 <= c < n) or not grid[r][c]:
            return
        if (r, c) in seen:
            return
        if (r, c) == (m - 1, n - 1):
            routes.append(path)
            return
        for ch, dr, dc in DIRS:
            walk(r + dr, c + dc, seen | {(r, c)}, path + ch)

    walk(0, 0, frozenset(), "")
    return routes


def maze_path(grid):
    m, n = len(grid), len(grid[0])
    seen, path = set(), []

    def search(r, c):
        if not (0 <= r < m and 0 <= c < n) or not grid[r][c]:
            return False
        if (r, c) in seen:
            return False
        if (r, c) == (m - 1, n - 1):
            return True
        seen.add((r, c))                # this cell is on the route
        for ch, dr, dc in DIRS:
            path.append(ch)
            if search(r + dr, c + dc):
                return True
            path.pop()
        seen.remove((r, c))             # every direction failed: release it
        return False

    return "".join(path) if search(0, 0) else None


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(maze_path([[1, 1], [1, 1]]))
order = "DLRU"
wrong = 0
for _ in range(300):
    m, n = 1 + rnd(4), 1 + rnd(4)
    grid = [[1 if rnd(3) else 0 for _ in range(n)] for _ in range(m)]
    routes = all_routes(grid)
    first = min(routes, key=lambda s: [order.index(ch) for ch in s],
                default=None)
    wrong += maze_path(grid) != first
print("300 random mazes: wrong on", wrong)
four = [[1] * 4 for _ in range(4)]
print("4 by 4, all open:", len(all_routes(four)), "routes, the first is",
      maze_path(four))
print("one open cell:", repr(maze_path([[1]])), "; one blocked cell:",
      maze_path([[0]]))
```

```text
DR
300 random mazes: wrong on 0
4 by 4, all open: 184 routes, the first is DDDRRR
one open cell: '' ; one blocked cell: None
```

<!-- slide -->

```javascript
const DIRS = [["D", 1, 0], ["L", 0, -1], ["R", 0, 1], ["U", -1, 0]];

function allRoutes(grid) {
  // the reference: collect every simple route, then take the first
  const m = grid.length, n = grid[0].length, routes = [];
  function walk(r, c, seen, path) {
    if (r < 0 || r >= m || c < 0 || c >= n || !grid[r][c]) return;
    if (seen.has(r * n + c)) return;
    if (r === m - 1 && c === n - 1) {
      routes.push(path);
      return;
    }
    for (const [ch, dr, dc] of DIRS)
      walk(r + dr, c + dc, new Set(seen).add(r * n + c), path + ch);
  }
  walk(0, 0, new Set(), "");
  return routes;
}

function mazePath(grid) {
  const m = grid.length, n = grid[0].length;
  const path = [], seen = new Set();
  function visit(r, c) {
    const id = r * n + c;
    if (r < 0 || r >= m || c < 0 || c >= n || !grid[r][c]) return false;
    if (seen.has(id)) return false;
    if (r === m - 1 && c === n - 1) return true;
    seen.add(id);                       // this cell is on the route
    for (const [ch, dr, dc] of DIRS) {
      path.push(ch);
      if (visit(r + dr, c + dc)) return true;
      path.pop();
    }
    seen.delete(id);                    // all four failed: release it
    return false;
  }
  return visit(0, 0) ? path.join("") : null;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(mazePath([[1, 1], [1, 1]]));
const order = "DLRU";
const rank = (s) => [...s].map((ch) => order.indexOf(ch)).join("");
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const m = 1 + rnd(4), n = 1 + rnd(4);
  const grid = [];
  for (let r = 0; r < m; r++) {
    const row = [];
    for (let c = 0; c < n; c++) row.push(rnd(3) ? 1 : 0);
    grid.push(row);
  }
  let first = null;
  for (const route of allRoutes(grid))
    if (first === null || rank(route) < rank(first)) first = route;
  if (mazePath(grid) !== first) wrong++;
}
console.log("300 random mazes: wrong on", wrong);
const four = Array.from({ length: 4 }, () => [1, 1, 1, 1]);
console.log("4 by 4, all open:", allRoutes(four).length,
  "routes, the first is", mazePath(four));
const blocked = mazePath([[0]]) === null ? "None" : "?";
console.log("one open cell: '" + mazePath([[1]]) + "' ; one blocked cell:",
  blocked);
```

```text
DR
300 random mazes: wrong on 0
4 by 4, all open: 184 routes, the first is DDDRRR
one open cell: '' ; one blocked cell: None
```

````

[Solve Rat In a Maze in the Practice Center](/practice/code/rat-in-a-maze/)

## List unique subsets with repeated values

### By hand

For [1,2,2], should the second 2 disappear entirely?

<details><summary>Reveal the reasoning</summary>

No. The answers include [2,2] and [1,2,2]. Only equivalent choices at the same decision point disappear. There are six distinct subsets.

</details>

### Step 1: the slow way

Enumerate every positional subset and hash its sorted values. It works on three items.

````carousel

```python
def subsets_by_dedupe(nums):
    # every subset of positions, then drop the repeated value lists
    seen, paths = set(), 0
    for mask in range(1 << len(nums)):
        paths += 1
        picked = [nums[i] for i in range(len(nums)) if mask >> i & 1]
        seen.add(",".join(map(str, sorted(picked))))
    return seen, paths


seen, paths = subsets_by_dedupe([2, 1, 2])
print(len(seen), "subsets from", paths, "paths")
seen, paths = subsets_by_dedupe([1] * 14)
print("14 equal entries:", len(seen), "subsets from", paths, "paths")
print("30 equal entries would build", 2 ** 30, "paths")
```

```text
6 subsets from 8 paths
14 equal entries: 15 subsets from 16384 paths
30 equal entries would build 1073741824 paths
```

<!-- slide -->

```javascript
function subsetsByDedupe(nums) {
  // every subset of positions, then drop the repeated value lists
  const seen = new Set();
  let paths = 0;
  for (let mask = 0; mask < (1 << nums.length); mask++) {
    paths++;
    const picked = nums.filter((_, i) => (mask >> i) & 1);
    seen.add(picked.sort((a, b) => a - b).join(","));
  }
  return [seen, paths];
}

let [seen, paths] = subsetsByDedupe([2, 1, 2]);
console.log(seen.size, "subsets from", paths, "paths");
[seen, paths] = subsetsByDedupe(Array(14).fill(1));
console.log("14 equal entries:", seen.size, "subsets from", paths, "paths");
console.log("30 equal entries would build", 2 ** 30, "paths");
```

```text
6 subsets from 8 paths
14 equal entries: 15 subsets from 16384 paths
30 equal entries would build 1073741824 paths
```

````

With fourteen equal entries it builds 16,384 paths for only fifteen value subsets.

### Step 2: skip equal siblings and permit equal descendants

Sort the input. Emit the current path at every depth. Iterate from start and skip an equal value only if its predecessor was available in the same call. Moving to i+1 makes the next physical copy available at the new depth.

| Copies of 1 | Copies of 2 | Result |
| --- | --- | --- |
| 0 | 0 | [] |
| 0 | 1 | [2] |
| 0 | 2 | [2,2] |
| 1 | 0 | [1] |
| 1 | 1 | [1,2] |
| 1 | 2 | [1,2,2] |

Each multiset has one canonical route using the first available copies. Skipping sibling duplicates removes all redundant paths. O(n·2^n) time including output and O(n) auxiliary storage.

````carousel

```python
def subsets_by_dedupe(nums):
    # the reference: every subset of positions, repeats dropped
    seen = set()
    for mask in range(1 << len(nums)):
        picked = [nums[i] for i in range(len(nums)) if mask >> i & 1]
        seen.add(",".join(map(str, sorted(picked))))
    return seen


def unique_subsets(nums):
    a = sorted(nums)
    out, path = [], []

    def visit(start):
        out.append(path[:])
        for i in range(start, len(a)):
            # an equal sibling already explored this: skip it
            if i > start and a[i] == a[i - 1]:
                continue
            path.append(a[i])
            visit(i + 1)                # an equal descendant is fine
            path.pop()

    visit(0)
    return out


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(" ".join("[" + ",".join(map(str, s)) + "]"
               for s in unique_subsets([2, 1, 2])))
wrong = 0
for _ in range(300):
    nums = [1 + rnd(3) for _ in range(rnd(9))]
    found = unique_subsets(nums)
    keys = {",".join(map(str, s)) for s in found}
    wrong += keys != subsets_by_dedupe(nums) or len(keys) != len(found)
print("300 random lists: wrong on", wrong)
print("14 equal entries:", len(unique_subsets([1] * 14)), "subsets written")
```

```text
[] [1] [1,2] [1,2,2] [2] [2,2]
300 random lists: wrong on 0
14 equal entries: 15 subsets written
```

<!-- slide -->

```javascript
function subsetsByDedupe(nums) {
  // the reference: every subset of positions, repeats dropped
  const seen = new Set();
  for (let mask = 0; mask < (1 << nums.length); mask++) {
    const picked = nums.filter((_, i) => (mask >> i) & 1);
    seen.add(picked.sort((a, b) => a - b).join(","));
  }
  return seen;
}

function uniqueSubsets(nums) {
  const a = [...nums].sort((x, y) => x - y);
  const out = [], path = [];
  function visit(start) {
    out.push([...path]);
    for (let i = start; i < a.length; i++) {
      // an equal sibling already explored this: skip it
      if (i > start && a[i] === a[i - 1]) continue;
      path.push(a[i]);
      visit(i + 1);                     // an equal descendant is fine
      path.pop();
    }
  }
  visit(0);
  return out;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(uniqueSubsets([2, 1, 2]).map((s) => "[" + s.join(",") + "]")
  .join(" "));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const nums = [];
  const size = rnd(9);
  for (let k = 0; k < size; k++) nums.push(1 + rnd(3));
  const found = uniqueSubsets(nums);
  const keys = new Set(found.map((s) => s.join(",")));
  const slow = subsetsByDedupe(nums);
  let same = keys.size === slow.size && keys.size === found.length;
  for (const k of keys) if (!slow.has(k)) same = false;
  if (!same) wrong++;
}
console.log("300 random lists: wrong on", wrong);
const fourteen = uniqueSubsets(Array(14).fill(1)).length;
console.log("14 equal entries:", fourteen, "subsets written");
```

```text
[] [1] [1,2] [1,2,2] [2] [2,2]
300 random lists: wrong on 0
14 equal entries: 15 subsets written
```

````

[Solve Subsets II in the Practice Center](/practice/code/subsets-ii/)

## Arrange repeated symbols

### By hand

How many distinct ways can you print the letters in AAB?

<details><summary>Reveal the reasoning</summary>

Three. They are AAB, ABA and BAA. Exchanging the two copies of A changes no printed letter.

</details>

### Step 1: the slow way

Label every copy and permute all labelled positions: six leaves for AAB. Removing duplicates after generation still pays for every interchange of equal labels.

````carousel

```python
from itertools import permutations
from math import factorial


def orders_by_labels(nums):
    # label every copy, write every order, then drop the repeats
    seen, leaves = set(), 0
    for order in permutations(nums):
        leaves += 1
        seen.add(order)
    return seen, leaves


seen, leaves = orders_by_labels([1, 1, 2])
print(len(seen), "orders from", leaves, "labelled orders")
seen, leaves = orders_by_labels([1, 1, 1, 1, 2, 2, 2, 2])
print("1111 2222:", len(seen), "orders from", leaves, "labelled orders")
for n in (12, 16):
    print(n, "entries:", factorial(n), "labelled orders")
```

```text
3 orders from 6 labelled orders
1111 2222: 70 orders from 40320 labelled orders
12 entries: 479001600 labelled orders
16 entries: 20922789888000 labelled orders
```

<!-- slide -->

```javascript
function ordersByLabels(nums) {
  // label every copy, write every order, then drop the repeats
  const seen = new Set();
  const used = Array(nums.length).fill(false);
  const order = [];
  let leaves = 0;
  function build() {
    if (order.length === nums.length) {
      leaves++;
      seen.add(order.join(","));
      return;
    }
    for (let i = 0; i < nums.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      order.push(nums[i]);
      build();
      order.pop();
      used[i] = false;
    }
  }
  build();
  return [seen, leaves];
}

let [seen, leaves] = ordersByLabels([1, 1, 2]);
console.log(seen.size, "orders from", leaves, "labelled orders");
[seen, leaves] = ordersByLabels([1, 1, 1, 1, 2, 2, 2, 2]);
console.log("1111 2222:", seen.size, "orders from", leaves,
  "labelled orders");
for (const n of [12, 16]) {
  let f = 1;
  for (let k = 2; k <= n; k++) f *= k;
  console.log(n, "entries:", f, "labelled orders");
}
```

```text
3 orders from 6 labelled orders
1111 2222: 70 orders from 40320 labelled orders
12 entries: 479001600 labelled orders
16 entries: 20922789888000 labelled orders
```

````

### Step 2: branch once per available value

Store two As and one B. At each depth loop over sorted distinct keys with a positive count. Decrement the chosen count, append the value and recurse. Pop and restore on return. A full-length path has used exactly the original multiplicities.

| Prefix | A left | B left | Possible next |
| --- | --- | --- | --- |
| empty | 2 | 1 | A B |
| A | 1 | 1 | A B |
| AA | 0 | 1 | B |
| AB | 1 | 0 | A |
| B | 2 | 0 | A |

A frequency represents interchangeable copies. A complete permutation consumes the entire multiset. Each distinct next value leads to a disjoint family. Worst-case O(n·n!) time with O(n) additional storage beyond results.

````carousel

```python
from collections import Counter
from itertools import permutations


def orders_by_labels(nums):
    # the reference: label every copy, write every order, drop repeats
    return sorted(set(permutations(nums)))


calls = 0


def unique_orders(nums):
    freq = Counter(nums)
    keys = sorted(freq)
    out, path = [], []

    def visit():
        global calls
        calls += 1
        if len(path) == len(nums):
            out.append(path[:])         # every copy is used: store a copy
            return
        # one branch per distinct value that still has a copy left
        for x in keys:
            if freq[x]:
                freq[x] -= 1
                path.append(x)
                visit()
                path.pop()
                freq[x] += 1

    visit()
    return out


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(" ".join("".join(map(str, o)) for o in unique_orders([1, 1, 2])))
wrong = 0
for _ in range(300):
    nums = [1 + rnd(3) for _ in range(rnd(7))]
    found = [tuple(o) for o in unique_orders(nums)]
    wrong += found != orders_by_labels(nums)
print("300 random lists: wrong on", wrong)
calls = 0
count = len(unique_orders([1] * 8 + [2] * 8))
print("eight 1s and eight 2s:", count, "orders,", calls, "calls")
```

```text
112 121 211
300 random lists: wrong on 0
eight 1s and eight 2s: 12870 orders, 48619 calls
```

<!-- slide -->

```javascript
function ordersByLabels(nums) {
  // the reference: label every copy, write every order, drop repeats
  const seen = new Set(), used = Array(nums.length).fill(false);
  const order = [];
  function build() {
    if (order.length === nums.length) {
      seen.add(order.join(","));
      return;
    }
    for (let i = 0; i < nums.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      order.push(nums[i]);
      build();
      order.pop();
      used[i] = false;
    }
  }
  build();
  return [...seen].sort();
}

let calls = 0;

function uniqueOrders(nums) {
  const a = [...new Set(nums)].sort((x, y) => x - y);
  const freq = new Map(a.map((x) => [x, 0]));
  for (const x of nums) freq.set(x, freq.get(x) + 1);
  const path = [], out = [];
  function visit() {
    calls++;
    if (path.length === nums.length) {
      out.push([...path]);              // every copy is used: store a copy
      return;
    }
    // one branch per distinct value that still has a copy left
    for (const x of a) {
      if (!freq.get(x)) continue;
      freq.set(x, freq.get(x) - 1);
      path.push(x);
      visit();
      path.pop();
      freq.set(x, freq.get(x) + 1);
    }
  }
  visit();
  return out;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(uniqueOrders([1, 1, 2]).map((o) => o.join("")).join(" "));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const nums = [];
  const size = rnd(7);
  for (let k = 0; k < size; k++) nums.push(1 + rnd(3));
  const found = uniqueOrders(nums).map((o) => o.join(",")).sort();
  const slow = ordersByLabels(nums);
  if (found.join("|") !== slow.join("|")) wrong++;
}
console.log("300 random lists: wrong on", wrong);
calls = 0;
const sixteen = Array(8).fill(1).concat(Array(8).fill(2));
const count = uniqueOrders(sixteen).length;
console.log("eight 1s and eight 2s:", count, "orders,", calls, "calls");
```

```text
112 121 211
300 random lists: wrong on 0
eight 1s and eight 2s: 12870 orders, 48619 calls
```

````

[Solve All Unique Permutations in the Practice Center](/practice/code/all-unique-permutations/)

## Tricks and traps

| Task | Technique | Watch for |
|---|---|---|
| Place one queen per row | Attack sets | Leaving an old diagonal occupied |
| Reserve a digit in three places | Three groups | Trusting invalid givens |
| Find a route through a maze | Active route | Confusing first with shortest |
| List unique subsets with repeated values | Skip siblings | Erasing multiplicities |
| Arrange repeated symbols | Frequency map | Forgetting to restore a count |

## Cheat sheet

| Task | Technique | What is reserved or counted | Cost |
|---|---|---|---|
| Place one queen per row | Attack sets | Column, row − column, row + column | at most n! |
| Reserve a digit in three places | Three groups | The digit, in a row, a column and a box | O(9^B) |
| Find a route through a maze | Active route | The cells on the current route | exponential |
| List unique subsets with repeated values | Skip siblings | The start index of this call | O(n·2^n) |
| Arrange repeated symbols | Frequency map | The copies left of each value | O(n·n!) |

## Practice

**1.** Which diagonal value is shared by (1,3) and (2,4)?

<details><summary>Check your answer</summary>

Row minus column. Both differences equal negative two.

</details>

**2.** Which Sudoku box contains (5,7) with zero-based indexing?

<details><summary>Check your answer</summary>

5. The second row band and third column band give 3 times 1 plus 2.

</details>

**3.** What route solves a one-cell open maze?

<details><summary>Check your answer</summary>

Empty string. The starting cell is already the destination.

</details>

**4.** How many unique subsets exist for [1,1,2,2,2]?

<details><summary>Check your answer</summary>

12. Three choices for the number of ones combine with four choices for twos.

</details>

## Project · Trace a puzzle solver

Build a grid puzzle debugger. Print the chosen cell, the resources it reserves and why each rejected move fails. Run it on a four-queen board and a maze with a dead end. Count attempted choices and complete answers separately. Check that a failed call leaves the state exactly as it found it.

## Interview questions

> [!interview] Why track both sum and difference?
> Moving down-right adds one to both coordinates and preserves the difference. Moving down-left preserves the sum. A single family misses attacks in the other direction. In arrays shift negative differences by n−1.

> [!interview] Why is a full board insufficient evidence of success?
> If the givens were never validated, a filled board containing duplicate digits would reach the success case immediately. Validate all initial reservations first, even when there are no blanks.

> [!interview] What should an open one-cell maze return?
> The empty string. You are already at the goal. A blocked one-cell maze has no route and returns None. Testing the returned string as a boolean would confuse these cases.

> [!interview] Why is turning the input into a set incorrect?
> It destroys multiplicity before the search. The subset [2,2] requires two available copies even though there is only one distinct value.

> [!interview] What state is needed to count continuations?
> For unrestricted permutations the frequency tuple is enough. If adjacent letters must satisfy a constraint, include the last letter. The future then depends on both the remaining supply and the boundary character.

## Quiz

1. How many queens can a valid row contain in a full n-queen placement?
2. Which of n = 1, 3 and 4 has no queen placement?
3. What must happen before accepting a puzzle with no blanks?
4. What route solves a one-cell open maze?
5. How many unique subsets exist for [4,4,4]?
6. Which representation removes duplicate permutation branches naturally?

<details><summary>Check your answers</summary>

1. Exactly one. There are n queens and n rows, and no two can share a row.
2. 3. Every attempted first column on a three-row board blocks completion. (n = 2 has none either.)
3. Check all givens. A full grid can still have repeated digits.
4. Empty string. The starting cell is already the destination.
5. 4. Take zero through three copies.
6. Remaining count by value. A value offers one branch while its count records how many copies are still legal.

</details>

[Take the full 16-question quiz with explanations](/practice/quiz/backtracking-2/)

## Glossary

- **Diagonal signature** — The shared row minus column or row plus column of a diagonal.
- **Candidate** — A digit missing from the row, column and box of a blank.
- **Simple path** — A route that never visits a cell twice.
- **Canonical choice** — A single representative for equivalent branches.
- **Frequency map** — The number of copies still available for each value.
- **Witness** — One complete answer, enough when the question is whether an answer exists.

## Practice problems for this lecture

| Problem | What to work out | Level | |
|---|---|---|---|
| NQueens | Place one queen per row | Hard | [Solve it now](/practice/code/nqueens/) |
| Sudoku | Reserve a digit in three places | Medium | [Solve it now](/practice/code/sudoku/) |
| Rat In a Maze | Find a route through a maze | Easy | [Solve it now](/practice/code/rat-in-a-maze/) |
| Subsets II | List unique subsets with repeated values | Medium | [Solve it now](/practice/code/subsets-ii/) |
| All Unique Permutations | Arrange repeated symbols | Medium | [Solve it now](/practice/code/all-unique-permutations/) |

## Go deeper on the site

- [Lecture 72 on the problem map](/practice/problem-map/#lecture-72)
- [Advanced DSA 3](../README.md)
- [Backtracking 1](../12-backtracking-1/README.md)
- [Recursion 3](../../03-problem-solving-foundations-2/08-recursion-3/README.md)

## Further reading & sources

- [Peter Norvig · Solving Every Sudoku Puzzle](https://www.norvig.com/sudoku.html): solves every puzzle with constraint propagation and search over the rows, columns and boxes (units) of the grid
- [Wikipedia · Eight queens puzzle](https://en.wikipedia.org/wiki/Eight_queens_puzzle): solutions exist for every n except 2 and 3, and the 8 by 8 board has 92 distinct solutions

## Next

Previous: [Backtracking 1](../12-backtracking-1/README.md) · Track overview: [Track: Advanced DSA 3](../README.md)
