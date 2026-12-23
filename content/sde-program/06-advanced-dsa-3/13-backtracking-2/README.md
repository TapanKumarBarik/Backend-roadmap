# Backtracking 2

<!-- hero: recursion -->
**Track 06: Advanced DSA 3 · Lecture 72 of 182 · Day 75** · Prerequisites: [Backtracking 1](../12-backtracking-1/README.md).

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/06-advanced-dsa-3/13-backtracking-2.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. One queen per row makes row conflicts impossible.
> 2. Track both diagonal families separately.
> 3. Validate the givens before searching a Sudoku.
> 4. A first route depends on the order of directions.
> 5. Duplicates require one branch per distinct next value.

## Roadmap

A technician places four transmitters on a square grid. Two units interfere in the same row, column or diagonal. The upper-left corner looks safe on an empty board. Two rows later, that first choice can leave no legal square. How do you back out of a decision without disturbing earlier work?

> [!key] Represent exactly what a new choice can conflict with. Reserve those resources before recursion and release them after a failed branch. Decide whether success means stopping at the first witness or enumerating every answer.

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

### Step 1 · Enumerate occupied squares

Choosing four squares from sixteen produces 1,820 placements before testing attacks. Choosing one column per row leaves 4^4 possibilities. Forbidding reused columns leaves only 4! orders before diagonal checks.

### Step 2 · Reserve the column and both diagonals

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

A board is a list of strings. The letter Q marks a queen and a dot marks an empty cell.

### Run the example

````carousel

```python
def queens(n):
    cols, down, up = set(), set(), set()
    out, board = [], []
    def place(r):
        if r == n:
            out.append(board[:])
            return
        for c in range(n):
            if c in cols or r-c in down or r+c in up:
                continue
            cols.add(c)
            down.add(r-c)
            up.add(r+c)
            board.append('.'*c + 'Q' + '.'*(n-c-1))
            place(r+1)
            board.pop()
            cols.remove(c)
            down.remove(r-c)
            up.remove(r+c)
    place(0)
    return out

print(queens(4))
```

```text
[['.Q..', '...Q', 'Q...', '..Q.'], ['..Q.', 'Q...', '...Q', '.Q..']]
```

<!-- slide -->

```javascript
function queens(n) {
  const cols = new Set(), down = new Set(), up = new Set();
  const out = [], board = [];
  function place(r) {
    if (r === n) {
      out.push([...board]);
      return;
    }
    for (let c = 0; c < n; c++) {
      if (cols.has(c) || down.has(r-c) || up.has(r+c)) continue;
      cols.add(c);
      down.add(r-c);
      up.add(r+c);
      board.push(".".repeat(c)+"Q"+".".repeat(n-c-1));
      place(r+1);
      board.pop();
      cols.delete(c);
      down.delete(r-c);
      up.delete(r+c);
    }
  }
  place(0);
  return out;
}
console.log(JSON.stringify(queens(4)));
```

```text
[[".Q..","...Q","Q...","..Q."],["..Q.","Q...","...Q",".Q.."]]
```

````

[Solve NQueens in the Practice Center](/practice/code/nqueens/)

## Reserve a digit in three places

### By hand

The row is 53..7.... and column 2 already contains 8. The top-left box contains 5, 3, 6, 9 and 8. Which digits remain at (0,2) if the column has no other givens?

<details><summary>Reveal the reasoning</summary>

Remove 3, 5 and 7 from the row. The box also removes 6, 9 and 8. The remaining digits are 1, 2 and 4. A remaining digit is a candidate, not a guarantee.

</details>

### Step 1 · Fill all blanks before checking

Trying nine digits for every empty cell and validating only full boards gives 9^B assignments for B blanks. Even a single repeated given can make all of that work useless.

### Step 2 · Validate the givens and restore all three sets

Read the givens into nine row sets, nine column sets and nine box sets. Reject a repeated given immediately. Cell (r,c) belongs to box 3 times floor(r/3) plus floor(c/3). Fill the first blank in row order with the smallest available digit, undoing all three memberships on failure.

![Combine the highlighted row, column and box before trying a digit.](images/sudoku.svg)

*Combine the highlighted row, column and box before trying a digit.*

| Cell | Row group | Column group | Box index |
| --- | --- | --- | --- |
| (0,2) | 0 | 0 | 0 |
| (2,3) | 0 | 1 | 1 |
| (4,7) | 1 | 2 | 5 |
| (8,8) | 2 | 2 | 8 |

Row-major order and ascending digits make the first successful completion lexicographically smallest. Candidate sets encode the exact constraints. For B blanks an upper bound is O(9^B) search nodes and O(B) call depth beyond the fixed board.

The example prints the first solved row. The function returns all nine rows, or an empty list if no completion exists.

### Run the example

````carousel

```python
def solve_sudoku(rows):
    board = [list(row) for row in rows]
    line, col, box = [[set() for _ in range(9)] for _ in range(3)]
    empty = []
    for r in range(9):
        for c in range(9):
            d = board[r][c]
            b = r//3*3 + c//3
            if d == '.':
                empty.append((r,c,b))
                continue
            if d in line[r] or d in col[c] or d in box[b]:
                return []
            for group in (line[r], col[c], box[b]):
                group.add(d)
    def fill(i):
        if i == len(empty):
            return True
        r,c,b = empty[i]
        groups = (line[r], col[c], box[b])
        for d in '123456789':
            if any(d in group for group in groups):
                continue
            for group in groups:
                group.add(d)
            board[r][c] = d
            if fill(i+1):
                return True
            board[r][c] = '.'
            for group in groups:
                group.remove(d)
        return False
    return [''.join(row) for row in board] if fill(0) else []

puzzle = ["53..7....",
    "6..195...",
    ".98....6.",
    "8...6...3",
    "4..8.3..1",
    "7...2...6",
    ".6....28.",
    "...419..5",
    "....8..79"]

print(solve_sudoku(puzzle)[0])
```

```text
534678912
```

<!-- slide -->

```javascript
function solve_sudoku(rows) {
  const board = rows.map(s => [...s]), blanks = [];
  const sets = Array.from({length: 27}, () => new Set());
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const box = 3*Math.floor(r/3)+Math.floor(c/3);
      const groups = [sets[r], sets[9+c], sets[18+box]];
      const d = board[r][c];
      if (d === ".") blanks.push([r,c,groups]);
      else {
        if (groups.some(s => s.has(d))) return [];
        groups.forEach(s => s.add(d));
      }
    }
  }
  function solve(i) {
    if (i === blanks.length) return true;
    const [r,c,groups] = blanks[i];
    for (const d of "123456789") {
      if (groups.some(s => s.has(d))) continue;
      groups.forEach(s => s.add(d));
      board[r][c] = d;
      if (solve(i+1)) return true;
      board[r][c] = ".";
      groups.forEach(s => s.delete(d));
    }
    return false;
  }
  return solve(0) ? board.map(row => row.join("")) : [];
}

const puzzle = ["53..7....",
    "6..195...",
    ".98....6.",
    "8...6...3",
    "4..8.3..1",
    "7...2...6",
    ".6....28.",
    "...419..5",
    "....8..79"];
console.log(JSON.stringify(solve_sudoku(puzzle)[0]));
```

```text
"534678912"
```

````

[Solve Sudoku in the Practice Center](/practice/code/sudoku/)

## Find a route through a maze

### By hand

Every cell of a 2 by 2 maze is open. In direction order down, left, right, up, which route do you find first?

<details><summary>Reveal the reasoning</summary>

DR. From the lower-left cell, down and left cross the edge. Right reaches the goal. RD also works but comes later.

</details>

### Step 1 · Try direction strings

Generating arbitrary strings of moves can walk in circles indefinitely. Even a grid with just two neighboring open cells permits endless reversals.

### Step 2 · Keep just the cells on this route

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

### Run the example

````carousel

```python
def maze_path(grid):
    m, n = len(grid), len(grid[0])
    seen, path = set(), []
    def search(r,c):
        if not (0 <= r < m and 0 <= c < n) or not grid[r][c] or (r,c) in seen:
            return False
        if (r,c) == (m-1,n-1):
            return True
        seen.add((r,c))
        for ch, dr, dc in [('D',1,0),('L',0,-1),('R',0,1),('U',-1,0)]:
            path.append(ch)
            if search(r+dr,c+dc):
                return True
            path.pop()
        seen.remove((r,c))
        return False
    return ''.join(path) if search(0,0) else None

print(maze_path([[1,1],[1,1]]))
```

```text
DR
```

<!-- slide -->

```javascript
function maze_path(grid) {
  const m = grid.length, n = grid[0].length;
  const path = [], seen = new Set();
  function visit(r,c) {
    const id = r*n+c;
    if (r<0 || r>=m || c<0 || c>=n || !grid[r][c] || seen.has(id))
      return false;
    if (r === m-1 && c === n-1) return true;
    seen.add(id);
    for (const [ch,dr,dc] of [["D",1,0],["L",0,-1],["R",0,1],["U",-1,0]]) {
      path.push(ch);
      if (visit(r+dr,c+dc)) return true;
      path.pop();
    }
    seen.delete(id);
    return false;
  }
  return visit(0,0) ? path.join("") : null;
}
console.log(JSON.stringify(maze_path([[1,1],[1,1]])));
```

```text
"DR"
```

````

[Solve Rat In a Maze in the Practice Center](/practice/code/rat-in-a-maze/)

## List unique subsets with repeated values

### By hand

For [1,2,2], should the second 2 disappear entirely?

<details><summary>Reveal the reasoning</summary>

No. The answers include [2,2] and [1,2,2]. Only equivalent choices at the same decision point disappear. There are six distinct subsets.

</details>

### Step 1 · Deduplicate finished results

Enumerating all eight positional subsets and hashing sorted tuples works on three items. With fourteen equal entries it builds 16,384 paths for only fifteen value subsets.

### Step 2 · Skip equal siblings and permit equal descendants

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

### Run the example

````carousel

```python
def unique_subsets(nums):
    a = sorted(nums)
    out, path = [], []
    def visit(start):
        out.append(path[:])
        for i in range(start, len(a)):
            if i > start and a[i] == a[i-1]:
                continue
            path.append(a[i])
            visit(i+1)
            path.pop()
    visit(0)
    return out

print(unique_subsets([2,1,2]))
```

```text
[[], [1], [1, 2], [1, 2, 2], [2], [2, 2]]
```

<!-- slide -->

```javascript
function unique_subsets(nums) {
  const a = [...nums].sort((x,y) => x-y);
  const out = [], path = [];
  function visit(start) {
    out.push([...path]);
    for (let i = start; i < a.length; i++) {
      if (i > start && a[i] === a[i-1]) continue;
      path.push(a[i]);
      visit(i+1);
      path.pop();
    }
  }
  visit(0);
  return out;
}
console.log(JSON.stringify(unique_subsets([2,1,2])));
```

```text
[[],[1],[1,2],[1,2,2],[2],[2,2]]
```

````

[Solve Subsets II in the Practice Center](/practice/code/subsets-ii/)

## Arrange repeated symbols

### By hand

How many distinct ways can you print the letters in AAB?

<details><summary>Reveal the reasoning</summary>

Three. They are AAB, ABA and BAA. Exchanging the two copies of A changes no printed letter.

</details>

### Step 1 · Label every copy

Permuting all labeled positions yields six leaves. Removing duplicates after generation still pays for every interchange of equal labels.

### Step 2 · Branch once per available value

Store two As and one B. At each depth loop over sorted distinct keys with a positive count. Decrement the chosen count, append the value and recurse. Pop and restore on return. A full-length path has used exactly the original multiplicities.

| Prefix | A left | B left | Possible next |
| --- | --- | --- | --- |
| empty | 2 | 1 | A B |
| A | 1 | 1 | A B |
| AA | 0 | 1 | B |
| AB | 1 | 0 | A |
| B | 2 | 0 | A |

A frequency represents interchangeable copies. A complete permutation consumes the entire multiset. Each distinct next value leads to a disjoint family. Worst-case O(n·n!) time with O(n) additional storage beyond results.

### Run the example

````carousel

```python
def unique_orders(nums):
    from collections import Counter
    freq = Counter(nums)
    keys = sorted(freq)
    out, path = [], []
    def visit():
        if len(path) == len(nums):
            out.append(path[:])
            return
        for x in keys:
            if freq[x]:
                freq[x] -= 1
                path.append(x)
                visit()
                path.pop()
                freq[x] += 1
    visit()
    return out

print(unique_orders([1,1,2]))
```

```text
[[1, 1, 2], [1, 2, 1], [2, 1, 1]]
```

<!-- slide -->

```javascript
function unique_orders(nums) {
  const a = [...new Set(nums)].sort((x,y) => x-y);
  const freq = new Map(a.map(x => [x,0]));
  for (const x of nums) freq.set(x, freq.get(x)+1);
  const path = [], out = [];
  function visit() {
    if (path.length === nums.length) {
      out.push([...path]);
      return;
    }
    for (const x of a) {
      if (!freq.get(x)) continue;
      freq.set(x, freq.get(x)-1);
      path.push(x);
      visit();
      path.pop();
      freq.set(x, freq.get(x)+1);
    }
  }
  visit();
  return out;
}
console.log(JSON.stringify(unique_orders([1,1,2])));
```

```text
[[1,1,2],[1,2,1],[2,1,1]]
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

- **Attack sets** — Reserve the column and both diagonals.
- **Three groups** — Validate the givens and restore all three sets.
- **Active route** — Keep just the cells on this route.
- **Skip siblings** — Skip equal siblings and permit equal descendants.
- **Frequency map** — Branch once per available value.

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
2. Which n has no queen placement?
3. What must happen before accepting a puzzle with no blanks?
4. What route solves a one-cell open maze?
5. How many unique subsets exist for [4,4,4]?
6. Which representation removes duplicate permutation branches naturally?

<details><summary>Check your answers</summary>

1. Exactly one. There are n queens and n rows, and no two can share a row.
2. 3. Every attempted first column on a three-row board blocks completion.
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
- [Tree traversals](../../05-advanced-dsa-2/14-trees-1/README.md)

## Further reading & sources

- [Peter Norvig · Solving Every Sudoku Puzzle](https://www.norvig.com/sudoku.html)

## Next

Previous: [Backtracking 1](../12-backtracking-1/README.md) · Track overview: [Track: Advanced DSA 3](../README.md)
