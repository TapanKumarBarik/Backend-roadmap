# Dynamic Programming 2

<!-- hero: matrices -->
**Track 07: Advanced DSA 4 · Lecture 74 of 182 · Day 77** · Prerequisites: [Dynamic Programming 1](../01-dynamic-programming-1/README.md).

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/07-advanced-dsa-4/02-dynamic-programming-2.pdf) (9 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. Draw the incoming moves before writing a formula.
> 2. Count paths by addition and minimize costs over reachable neighbors.
> 3. A wall overwrites an old route count with zero.
> 4. Solve minimum entry health in reverse.
> 5. A histogram turns rectangles into a row scan.

## Roadmap

A warehouse robot starts in the northwest corner and moves east or south. Dispatch asks how many routes avoid a broken tile. Finance asks for the cheapest route. A battery engineer asks how much charge is needed before departure. The map is the same. The meaning of a cell changes three times.

> [!key] A grid tells you which moves are legal. The question tells you whether to add counts, minimize costs or work backward from a required reserve.

## Route around a wall

### By hand

A three-by-three floor has a wall in the middle. How many routes reach the opposite corner?

<details><summary>Reveal the reasoning</summary>

Two. Follow the top and right edges, or the left and bottom edges. Every other route passes through the wall.

</details>

### Step 1 · Trace the direct approach

A recursive walker branches right and down until it reaches the exit. Different routes reach the same junction and then repeat the same work.

### Step 2 · Add legal arrivals

Let P(r,c) count routes ending at this tile. An open tile receives counts from above and left. A wall has zero arrivals. Seed one route before the start, then process the first tile normally so a blocked start also becomes zero.

![Open floor 1,1,1 1,2,3 1,3,6. Center closed 1,1,1 1,×,1 1,1,2.](images/unique-paths-in-a-grid.svg)

*The center wall removes four of the six routes.*

| Row | Column 0 | Column 1 | Column 2 |
| --- | --- | --- | --- |
| 0 | 1 | 1 | 1 |
| 1 | 1 | wall → 0 | 1 |
| 2 | 1 | 1 | 2 |

Seed the start with one incoming route. In a left-to-right sweep dp[j] is still the count above and dp[j−1] already belongs to this row. A wall erases the incoming count. O(rc) additions and O(c) storage.

Open the center tile. Watch the change spread to the right and down. Which cells stay the same?

<!-- play: dp-grid -->

### Run the example

````carousel

```python
def grid_paths(grid):
    dp = [0]*len(grid[0])
    dp[0] = 1
    for row in grid:
        for j, wall in enumerate(row):
            if wall:
                dp[j] = 0
            elif j:
                dp[j] += dp[j-1]
    return dp[-1]

print(grid_paths([[0,0,0],[0,1,0],[0,0,0]]))
```

```text
2
```

<!-- slide -->

```javascript
function grid_paths(grid) {
  const dp = Array(grid[0].length).fill(0n);
  dp[0] = 1n;
  for (const row of grid) {
    for (let j=0; j<row.length; j++) {
      if (row[j]) dp[j] = 0n;
      else if (j) dp[j] += dp[j-1];
    }
  }
  return dp[dp.length-1];
}

console.log(String(grid_paths([[0,0,0],[0,1,0],[0,0,0]])));
```

```text
2
```

````

[Solve Unique Paths in a Grid in the Practice Center](/practice/code/unique-paths-in-a-grid/)

## Pay for a whole route

### By hand

In rows [1,2,100], [4,100,1], [1,1,1], does taking the cheaper first move lead to the cheapest route?

<details><summary>Reveal the reasoning</summary>

No. Turning right to 2 forces a later 100. Moving down to 4 allows the path 1,4,1,1,1 for a cost of eight.

</details>

### Step 1 · Test the first idea

Walking toward the cheaper neighbor ignores the suffix. Trying every complete route avoids that mistake but repeats common prefixes.

### Step 2 · Minimize arrival cost

Let C(r,c) be the cheapest sum including this cell. Take the smaller reachable predecessor and add the cell cost. A missing predecessor costs infinity. Use a single zero just before the start. Negative costs are safe because each move increases row plus column.

![Tile cost 1,2,100 4,100,1 1,1,1. Cheapest total 1,3,103 5,103,104 6,7,8.](images/min-sum-path-in-matrix.svg)

*The winning path travels down the left edge and across the bottom.*

| Row | Column 0 | Column 1 | Column 2 |
| --- | --- | --- | --- |
| 0 | 1 | 3 | 103 |
| 1 | 5 | 103 | 104 |
| 2 | 6 | 7 | 8 |

Any optimal route enters from a cheaper reachable predecessor, since a more expensive prefix can be exchanged without changing the suffix. Signed costs are safe because every move advances. O(rc) time and O(c) memory.

### Run the example

````carousel

```python
def route_cost(grid):
    from math import inf
    dp = [inf]*len(grid[0])
    dp[0] = 0
    for row in grid:
        left = inf
        for j, cost in enumerate(row):
            left = dp[j] = cost + min(dp[j], left)
    return dp[-1]

print(route_cost([[1,2,100],[4,100,1],[1,1,1]]))
```

```text
8
```

<!-- slide -->

```javascript
function route_cost(grid) {
  const dp = Array(grid[0].length).fill(Infinity);
  dp[0] = 0;
  for (const row of grid) {
    let left = Infinity;
    for (let j=0; j<row.length; j++) {
      left = row[j] + Math.min(dp[j], left);
      dp[j] = left;
    }
  }
  return dp[dp.length-1];
}

console.log(String(route_cost([[1,2,100],[4,100,1],[1,1,1]])));
```

```text
8
```

````

[Solve Min Sum Path in Matrix in the Practice Center](/practice/code/min-sum-path-in-matrix/)

## Work backward from survival

### By hand

A route changes health by −8, +10, −8. Is seven starting health enough because the net loss is only six?

<details><summary>Reveal the reasoning</summary>

No. The first room kills you. Starting at nine produces 1,11,3 and keeps health positive throughout.

</details>

### Step 1 · Check the simple approach

Keeping only the largest total gain to a cell forgets how low health fell earlier. Checking just the final balance misses a fatal prefix.

### Step 2 · Work from the exit

The needed reserve depends on the future. Start just beyond the goal with a requirement of one. Pick the less demanding of right and down, subtract this room’s signed effect, and clamp the result to at least one. Visit the bottom-right room first.

![Room effect −2,−3,3 −5,−10,1 10,30,−5. Required entry 7,5,2 6,11,5 1,1,6.](images/dungeon-princess.svg)

*Read the requirements backward. Start with seven health.*

| Room | Need after | Effect | Need before |
| --- | --- | --- | --- |
| Last | 1 | −8 | 9 |
| Middle | 9 | +10 | 1 |
| First | 1 | −8 | 9 |

Choose the cheaper exit requirement, subtract this room’s effect and clamp to one. An imaginary exit beyond the last cell needs one health. Sweep bottom-up and right-to-left. O(rc) time and O(c) storage.

### Run the example

````carousel

```python
def initial_health(grid):
    from math import inf
    n = len(grid[0])
    need = [inf]*(n+1)
    need[n-1] = 1
    for row in reversed(grid):
        for j in range(n-1, -1, -1):
            need[j] = max(1, min(need[j], need[j+1]) - row[j])
    return need[0]

print(initial_health([[-2,-3,3],[-5,-10,1],[10,30,-5]]))
```

```text
7
```

<!-- slide -->

```javascript
function initial_health(grid) {
  const n = grid[0].length;
  const need = Array(n+1).fill(Infinity);
  need[n-1] = 1;
  for (let i=grid.length-1; i>=0; i--)
    for (let j=n-1; j>=0; j--)
      need[j] = Math.max(1, Math.min(need[j],need[j+1])-grid[i][j]);
  return need[0];
}

console.log(String(initial_health([[-2,-3,3],[-5,-10,1],[10,30,-5]])));
```

```text
7
```

````

[Solve Dungeon Princess in the Practice Center](/practice/code/dungeon-princess/)

## Exclude the previous column

### By hand

Previous costs are [1,1,4]. The next row is [0,5,9]. What cost can end in column zero?

<details><summary>Reveal the reasoning</summary>

One. The other minimum at column one is allowed. Searching for a strictly larger value would incorrectly choose four.

</details>

### Step 1 · Find the repeated work

For every destination scan all other columns. With c columns, a single row takes c times c−1 comparisons.

### Step 2 · Keep two indexed minima

Remember the lowest and second-lowest entries including their indices. Use the winner everywhere except its own column. At that column use the runner-up, even if it has the same value.

| Destination | Local cost | Best allowed prior | Total |
| --- | --- | --- | --- |
| 0 | 0 | 1 at column 1 | 1 |
| 1 | 5 | 1 at column 0 | 6 |
| 2 | 9 | 1 at column 0 | 10 |

For each column choose the previous minimum unless its index matches. The two smallest entries by position suffice even when their values coincide. Keeping two via nsmallest is linear per row. O(rc) time and O(c) space.

### Run the example

````carousel

```python
def falling_cost(grid):
    from heapq import nsmallest
    prev = grid[0]
    for i in range(1, len(grid)):
        (first, idx), (second, _) = nsmallest(2, ((v,j) for j,v in enumerate(prev)))
        prev = [x + (second if j == idx else first) for j,x in enumerate(grid[i])]
    return min(prev)

print(falling_cost([[1,1,4],[0,5,9]]))
```

```text
1
```

<!-- slide -->

```javascript
function falling_cost(grid) {
  let prev = grid[0];
  for (let i=1; i<grid.length; i++) {
    let first = Infinity, second = Infinity, idx = -1;
    prev.forEach((x,j) => {
      if (x < first) {
        second = first;
        first = x;
        idx = j;
      } else second = Math.min(second,x);
    });
    prev = grid[i].map((x,j) => x + (j === idx ? second : first));
  }
  return Math.min(...prev);
}

console.log(String(falling_cost([[1,1,4],[0,5,9]])));
```

```text
1
```

````

[Solve Minimum Falling Path Sum II in the Practice Center](/practice/code/minimum-falling-path-sum-ii/)

## Turn each row into a skyline

### By hand

Rows 110 and 111 form a binary image. Does the last row alone give the largest area?

<details><summary>Reveal the reasoning</summary>

No. The first two columns form a two-by-two rectangle of area four. The bottom row by itself offers only three.

</details>

### Step 1 · Try the direct solution

A rectangle has four boundaries. Trying every pair of rows and columns gives quadratically many choices in each dimension before even checking the contents.

### Step 2 · Reduce to histograms

Fix the bottom row and accumulate heights. A zero erases the height. In each histogram store increasing heights with their earliest valid starts. A shorter bar closes taller candidates. Pop each one, score its width and carry its earliest start into the new bar.

| Event | Heights or stack | Area candidate |
| --- | --- | --- |
| First row | 1 1 0 | 2 |
| Next row | 2 2 1 | pending |
| Read height 1 | pop 2 from index 0 | 2 × 2 = 4 |
| Final sentinel | pop 1 from index 0 | 1 × 3 = 3 |

Every rectangle ends at some row. Heights count runs of ones ending there. A stack of increasing heights records the earliest valid left edge. A zero sentinel closes unfinished bars. Each bar enters and leaves at most once per row. O(rc) time and O(c) space.

### Run the example

````carousel

```python
def ones_area(grid):
    heights = [0]*len(grid[0])
    best = 0
    for row in grid:
        for j, bit in enumerate(row):
            heights[j] = heights[j]+1 if bit else 0
        stack = []
        for j, h in enumerate(heights + [0]):
            left = j
            while stack and stack[-1][1] > h:
                left, old = stack.pop()
                best = max(best, old*(j-left))
            if not stack or stack[-1][1] < h:
                stack.append((left,h))
    return best

print(ones_area([[1,1,0],[1,1,1]]))
```

```text
4
```

<!-- slide -->

```javascript
function ones_area(grid) {
  const heights = Array(grid[0].length).fill(0);
  let best = 0;
  for (const row of grid) {
    row.forEach((bit,j) => { heights[j] = bit ? heights[j]+1 : 0; });
    const stack = [];
    [...heights,0].forEach((h,j) => {
      let start = j;
      while (stack.length && stack[stack.length-1][1] > h) {
        const [left,old] = stack.pop();
        best = Math.max(best, old*(j-left));
        start = left;
      }
      if (!stack.length || stack[stack.length-1][1] < h)
        stack.push([start,h]);
    });
  }
  return best;
}

console.log(String(ones_area([[1,1,0],[1,1,1]])));
```

```text
4
```

````

[Solve Max Rectangle in Binary Matrix in the Practice Center](/practice/code/max-rectangle-in-binary-matrix/)

## Tricks and traps

| Task | Technique | Watch for |
|---|---|---|
| Route around a wall | Add legal arrivals | Keeping a stale count at a wall |
| Pay for a whole route | Minimize arrival cost | Granting free entry along an edge |
| Work backward from survival | Work from the exit | Optimizing only the net gain |
| Exclude the previous column | Keep two indexed minima | Discarding tied costs |
| Turn each row into a skyline | Reduce to histograms | Failing to flush an increasing stack |

## Cheat sheet

- **Add legal arrivals** — Clear blocked cells before adding routes.
- **Minimize arrival cost** — Only one imaginary predecessor is free.
- **Work from the exit** — Subtract room effects and clamp to one.
- **Keep two indexed minima** — Exclude only the forbidden column.
- **Reduce to histograms** — Score each closed height once.

## Practice

**1.** How many routes enter a blocked start?

<details><summary>Check your answer</summary>

0. No path can occupy the first tile.

</details>

**2.** Which sentinel represents an unavailable minimum-cost move?

<details><summary>Check your answer</summary>

Positive infinity. An impossible predecessor must never beat a real cost.

</details>

**3.** Which way is a survival table normally filled?

<details><summary>Check your answer</summary>

From goal to start. A room needs the requirement of its successors.

</details>

**4.** Which histogram input closes all unfinished positive bars?

<details><summary>Check your answer</summary>

A trailing zero. The sentinel forces all taller bars off the stack.

</details>

## Project · Inspect a route

Write a route inspector for a three-by-three floor. Toggle one wall, then compare the number of routes with an exhaustive walk. Replace walls with costs, print a cheapest route and independently add the visited costs. Finally allow charging tiles and simulate the battery after every move.

## Interview questions

> [!interview] Can you change the sweep direction with the same formula?
> Only if the dependencies change too. Right-to-left would read the old left neighbor from the previous row. That represents a diagonal move, which this robot cannot make.

> [!interview] Can you recover a route from one rolling row alone?
> The last row usually lacks earlier decisions. Store one direction per cell, retain the complete table or recompute parts of it. Pick a consistent predecessor on ties.

> [!interview] Why clamp even at a healing room?
> Entry health must already be positive. A room granting 30 does not authorize entering with zero. A single room containing a gain therefore still needs one starting unit.

> [!interview] Why would a set of costs fail?
> A set merges equal values from distinct columns. The rule excludes a column by identity, so equal minima at different indices must survive.

> [!interview] Why does a stack loop inside a scan stay linear?
> Every bar is pushed at most once and removed at most once within a row. Charge a pop to its original push. The total number of stack operations is proportional to the row width.

## Quiz

1. Which predecessors enter a cell on a right-and-down grid?
2. Close the center of that 3 by 3 grid. How many remain?
3. What is the cost of a one-cell route containing −4?
4. A +20 room leads to a requirement of 8. What is needed before entry?
5. Previous costs are 4,4,9. What can follow into column zero before adding local cost?
6. How many working counts are needed to scan r rows and c columns in row order?

<details><summary>Check your answers</summary>

1. Above and left. Reverse the legal incoming moves.
2. 2. Only the two border routes survive.
3. −4. The start and goal coincide and the tile is charged once.
4. 1. Health must already be positive on entry.
5. 4. The other four lives at a different index.
6. O(c). An overwritten column and its left neighbor carry the two dependencies.

</details>

[Take the full 16-question quiz with explanations](/practice/quiz/dynamic-programming-2/)

## Glossary

- **Predecessor** — A cell from which the current cell can be reached in one move.
- **Boundary condition** — The meaning of a move that leaves the valid table.
- **Entry requirement** — Minimum health immediately before applying a room’s effect.
- **Second minimum** — The cheapest alternative at a different index.
- **Height** — The consecutive run of ones ending at the current row.

## Practice problems for this lecture

The last-jump idea also works on strings. Revisit [decoding](../01-dynamic-programming-1/README.md) and preview [increasing subsequences](../05-dynamic-programming-5/README.md) for the two sequence exercises.

| Problem | What to work out | Level | |
|---|---|---|---|
| Dungeon Princess | Work from the exit | Medium | [Solve it now](/practice/code/dungeon-princess/) |
| Unique Paths in a Grid | Add legal arrivals | Medium | [Solve it now](/practice/code/unique-paths-in-a-grid/) |
| Longest Increasing Subsequence | Search minimum tails | Medium | [Solve it now](/practice/code/longest-increasing-subsequence/) |
| Min Sum Path in Matrix | Minimize arrival cost | Easy | [Solve it now](/practice/code/min-sum-path-in-matrix/) |
| Min Sum Path in Triangle | Choose either child | Medium | [Solve it now](/practice/code/min-sum-path-in-triangle/) |
| Max Rectangle in Binary Matrix | Reduce to histograms | Medium | [Solve it now](/practice/code/max-rectangle-in-binary-matrix/) |
| Minimum Falling Path Sum II | Keep two indexed minima | Medium | [Solve it now](/practice/code/minimum-falling-path-sum-ii/) |
| Ways to Decode | Validate a suffix | Medium | [Solve it now](/practice/code/ways-to-decode/) |

## Go deeper on the site

- [Lecture 74 on the problem map](/practice/problem-map/#lecture-74)
- [Advanced DSA 4](../README.md)
- [Backtracking 1](../../06-advanced-dsa-3/12-backtracking-1/README.md)

## Further reading & sources

- [CP-Algorithms · Intro to DP](https://cp-algorithms.com/dynamic_programming/intro-to-dp.html)

## Next

Previous: [Dynamic Programming 1](../01-dynamic-programming-1/README.md) · Next: [Dynamic Programming 3](../03-dynamic-programming-3/README.md) · Track overview: [Track: Advanced DSA 4](../README.md)
