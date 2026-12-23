# Dynamic Programming 2
*What must be true when you reach this cell?*

> [!oneline] A grid tells you which moves are legal. The question tells you whether to add counts, minimize costs or work backward from a required reserve.

## One tile changes the answer

A warehouse robot starts in the northwest corner and moves east or south. Dispatch asks how many routes avoid a broken tile. Finance asks for the cheapest route. A battery engineer asks how much charge is needed before departure. The map is the same. The meaning of a cell changes three times.

```mermaid
flowchart TD
  A["Goal"]:::blue --> B["From above"]:::blue
  A --> C["From left"]:::blue
  B --> D["Via center"]:::grey
  C --> D
  B --> E["Via edge"]:::green
  C --> E
```
Figure: With the center closed, both approaches to the goal lose their central routes.

## 1 · Route around a wall

A three-by-three floor has a wall in the middle. How many routes reach the opposite corner?

Two. Follow the top and right edges, or the left and bottom edges. Every other route passes through the wall.

| Row | Column 0 | Column 1 | Column 2 |
| --- | --- | --- | --- |
| 0 | 1 | 1 | 1 |
| 1 | 1 | wall → 0 | 1 |
| 2 | 1 | 1 | 2 |

A recursive walker branches right and down until it reaches the exit. Different routes reach the same junction and then repeat the same work.

Let P(r,c) count routes ending at this tile. An open tile receives counts from above and left. A wall has zero arrivals. Seed one route before the start, then process the first tile normally so a blocked start also becomes zero.

```pseudo
seed a row with one arrival at column zero
for each row from top to bottom
    for each column from left to right
        if blocked reset this column to zero
        otherwise add the updated left count if present
```

Seed the start with one incoming route. In a left-to-right sweep dp[j] is still the count above and dp[j−1] already belongs to this row. A wall erases the incoming count. O(rc) additions and O(c) storage.

> [!worked] Add legal arrivals in detail
> In a rolling row the array after the top row is [1,1,1]. At the middle tile clear the old 1 or the route from above will pass through the wall. After the middle row it must be [1,0,1]. Leaving the old value untouched yields phantom routes below it.

## 2 · Pay for a whole route

In rows [1,2,100], [4,100,1], [1,1,1], does taking the cheaper first move lead to the cheapest route?

No. Turning right to 2 forces a later 100. Moving down to 4 allows the path 1,4,1,1,1 for a cost of eight.

| Row | Column 0 | Column 1 | Column 2 |
| --- | --- | --- | --- |
| 0 | 1 | 3 | 103 |
| 1 | 5 | 103 | 104 |
| 2 | 6 | 7 | 8 |

Walking toward the cheaper neighbor ignores the suffix. Trying every complete route avoids that mistake but repeats common prefixes.

Let C(r,c) be the cheapest sum including this cell. Take the smaller reachable predecessor and add the cell cost. A missing predecessor costs infinity. Use a single zero just before the start. Negative costs are safe because each move increases row plus column.

```pseudo
set every cost to infinity except one zero before the start
for each cell in reading order
    cost = cell value + min(above, left)
return last cost
```

Any optimal route enters from a cheaper reachable predecessor, since a more expensive prefix can be exchanged without changing the suffix. Signed costs are safe because every move advances. O(rc) time and O(c) memory.

> [!worked] Minimize arrival cost in detail
> In a one-row grid [5,−2,1], the running costs are 5,3,4. Initializing the entire imaginary row to zero would allow a fake entry above −2. When reconstructing a path, walk backward from the final cell to a predecessor whose total plus the current cell equals the stored minimum.

## 3 · Work backward from survival

A route changes health by −8, +10, −8. Is seven starting health enough because the net loss is only six?

No. The first room kills you. Starting at nine produces 1,11,3 and keeps health positive throughout.

| Room | Need after | Effect | Need before |
| --- | --- | --- | --- |
| Last | 1 | −8 | 9 |
| Middle | 9 | +10 | 1 |
| First | 1 | −8 | 9 |

Keeping only the largest total gain to a cell forgets how low health fell earlier. Checking just the final balance misses a fatal prefix.

The needed reserve depends on the future. Start just beyond the goal with a requirement of one. Pick the less demanding of right and down, subtract this room’s signed effect, and clamp the result to at least one. Visit the bottom-right room first.

```pseudo
need beyond goal = 1
for cells from bottom right toward top left
    future = min(need below, need to right)
    need here = max(1, future - room effect)
```

Choose the cheaper exit requirement, subtract this room’s effect and clamp to one. An imaginary exit beyond the last cell needs one health. Sweep bottom-up and right-to-left. O(rc) time and O(c) storage.

> [!worked] Work from the exit in detail
> For the classic room rows [−2,−3,3], [−5,−10,1], [10,30,−5], the backward rows are [7,5,2], [6,11,5], [1,1,6]. Seven starting units suffice via right, right, down, down. Six fails on that route. The table proves no other route rescues six.

## 4 · Exclude the previous column

Previous costs are [1,1,4]. The next row is [0,5,9]. What cost can end in column zero?

One. The other minimum at column one is allowed. Searching for a strictly larger value would incorrectly choose four.

| Destination | Local cost | Best allowed prior | Total |
| --- | --- | --- | --- |
| 0 | 0 | 1 at column 1 | 1 |
| 1 | 5 | 1 at column 0 | 6 |
| 2 | 9 | 1 at column 0 | 10 |

For every destination scan all other columns. With c columns, a single row takes c times c−1 comparisons.

Remember the lowest and second-lowest entries including their indices. Use the winner everywhere except its own column. At that column use the runner-up, even if it has the same value.

```pseudo
for each new row
    find two cheapest prior entries at distinct indices
    for each column j
        choose second if j owns first, otherwise first
        add current value and write a fresh row
```

For each column choose the previous minimum unless its index matches. The two smallest entries by position suffice even when their values coincide. Keeping two via nsmallest is linear per row. O(rc) time and O(c) space.

> [!worked] Keep two indexed minima in detail
> If each destination forbids two arbitrary columns, retaining the three cheapest entries suffices. At most two of those three indices can be excluded. This argument relies on every allowed source contributing its old cost without a source-specific transition penalty.

## 5 · Turn each row into a skyline

Rows 110 and 111 form a binary image. Does the last row alone give the largest area?

No. The first two columns form a two-by-two rectangle of area four. The bottom row by itself offers only three.

| Event | Heights or stack | Area candidate |
| --- | --- | --- |
| First row | 1 1 0 | 2 |
| Next row | 2 2 1 | pending |
| Read height 1 | pop 2 from index 0 | 2 × 2 = 4 |
| Final sentinel | pop 1 from index 0 | 1 × 3 = 3 |

A rectangle has four boundaries. Trying every pair of rows and columns gives quadratically many choices in each dimension before even checking the contents.

Fix the bottom row and accumulate heights. A zero erases the height. In each histogram store increasing heights with their earliest valid starts. A shorter bar closes taller candidates. Pop each one, score its width and carry its earliest start into the new bar.

```pseudo
update each vertical height
append a temporary zero height
for index j and height h
    left = j
    while top is taller than h
        pop start and old height
        score old height times (j - start)
        left = start
    push left and h unless that height already exists
```

Every rectangle ends at some row. Heights count runs of ones ending there. A stack of increasing heights records the earliest valid left edge. A zero sentinel closes unfinished bars. Each bar enters and leaves at most once per row. O(rc) time and O(c) space.

> [!worked] Reduce to histograms in detail
> For heights [2,1,2] a naive stack that forgets the start of the popped 2 stores height 1 at index one. It would score only two for that bar. Inherit index zero and the final sentinel discovers the full area of three.

## Design lab · A robot with one wall pass

The robot may now cross exactly one blocked tile for free, or leave its pass unused. Keep two counts at each tile. The first counts arrivals with a fresh pass. The second counts arrivals after spending it. An open tile preserves the pass state. A wall transfers fresh arrivals into the spent state and drops already-spent arrivals.

```mermaid
flowchart LR
  A["Fresh above"]:::blue --> C["Blocked tile"]:::grey
  B["Fresh left"]:::blue --> C
  C --> D["Spent here|sum of fresh inputs"]:::green
```
Figure: A blocked tile is a transition between layers. No arrival can leave it with a fresh pass.

### Trace one obstacle without code

Use a three-by-three board with only the middle square blocked. Each cell below shows fresh and spent counts separated by a slash. Both layers must be computed from old neighbors before replacing a rolling column.

| Row | Column 0 | Column 1 | Column 2 |
|---|---|---|---|
| 0 | 1 / 0 | 1 / 0 | 1 / 0 |
| 1 | 1 / 0 | 0 / 2 | 1 / 2 |
| 2 | 1 / 0 | 1 / 2 | 2 / 4 |

Two paths go around the wall. Four visit it. Independently, two routes reach the middle and two leave it. Pair any incoming route with any outgoing route for 2 × 2 = 4. The total six agrees with the unobstructed board.

```pseudo
seed one fresh route before the entrance
for each tile in reading order
    a = fresh from above + fresh from left
    b = spent from above + spent from left
    if wall then store fresh 0 and spent a
    otherwise store fresh a and spent b
return the sum at the goal
```

### Stress the interpretation

A one-cell open board has one fresh route. A one-cell wall has one spent route if the pass may be used at entry. A single row with two walls has no route. These three tests expose whether the initialization accidentally grants a pass twice or forgets the entrance.

> [!mistakes] A pass is a choice with a history
> Computing a single route count and then multiplying by the number of walls overcounts paths that never touch a wall. Transfer a route only at the blocked tile it actually crosses.

### Extend the budget

With k passes, use layers zero through k indexed by passes spent. An open cell reads its own layer. A wall reads the preceding layer. A row sweep uses O(columns × (k+1)) space. Each cell has at most two incoming edges per layer.

## Practice workbook

For each problem, predict the result on paper. Change one constraint and check whether the same state still works.

### Dungeon Princess

Enter the top-left room with a positive integer health. Add each room’s signed value upon entry, including start and goal. Health must always remain at least 1. Move right or down. Return the minimum initial health. Rectangular grid, 1 to 300 rows and columns. Values are integers in [-10000,10000].

A room worth −5 requires six health. For a row [4,−9] the second room requires ten. Entering the first room with six suffices because it grants four.

**Watch for** — Optimizing only the net gain. Subtract room effects and clamp to one.

### Unique Paths in a Grid

Count paths from top left to bottom right using only right and down moves. A 1 is blocked and a 0 is open. Include both endpoints. Return the exact count. Rectangular grid with 1 to 100 rows and columns.

One central wall leaves two paths. A one-row floor with a wall has no route past that tile. Entry and exit walls are worth testing independently.

**Watch for** — Keeping a stale count at a wall. Clear blocked cells before adding routes.

### Longest Increasing Subsequence

A subsequence keeps the original order but may skip elements; it does not have to be contiguous.

Three equal readings give length one. For [5,1,4,2,3] the ending lengths are 1,1,2,2,3. A quadratic solver can check these against the slot found by binary search.

**Watch for** — Extending through equality. Replace the first tail at least x.

### Min Sum Path in Matrix

Minimize the sum on a top-left to bottom-right route using right and down moves. Include both endpoints. Rectangular grid with 1 to 300 rows and columns and signed integer entries of magnitude at most 1000000.

The cheaper first tile can lead to a larger bill. The best route through [1,3] above [1,1] costs three. A single negative cell contributes its own signed value once.

**Watch for** — Granting free entry along an edge. Only one imaginary predecessor is free.

### Min Sum Path in Triangle

Start at the top of a triangle. From column j move to j or j+1 in the next row. Return the minimum sum through the last row. Row i has i+1 signed integers with magnitude at most 100000. There are 1 to 500 rows.

The triangle 2 then 3,4 then 6,5,7 costs ten. Start the buffer at [6,5,7]. It becomes [8,9] after the middle row and [10] at the apex. A right-to-left overwrite could read the new nine as a child.

**Watch for** — Overwriting a child too early. Read two adjacent entries from the row below.

### Max Rectangle in Binary Matrix

Return the largest area of a rectangle filled entirely with 1s. Sides follow rows and columns. Return 0 if there are no ones. Rectangular binary matrix, 1 to 300 rows and columns.

The two-by-two block scores four. A final all-ones row with four entries needs a trailing zero to close its plateau. No actual shorter column appears in the row.

**Watch for** — Failing to flush an increasing stack. Score each closed height once.

### Minimum Falling Path Sum II

Pick one entry per row, with different column indices in consecutive rows. Return the smallest possible sum. A single row can have one column. Otherwise the rectangular grid has 2 to 300 columns and up to 300 rows. Entries are integers in [-10000,10000].

Two equal minima can both matter. For rows [1,2] then [1,8], paying two on the first row opens the one below the cheaper first choice. The answer is three.

**Watch for** — Discarding tied costs. Exclude only the forbidden column.

### Ways to Decode

Count ways to split a digit string into codes 1 through 26, with no leading zero in any code. Return the count modulo 1,000,000,007. Length 1 to 100000.

110 has one valid reading. Compare 101, 100 and 06. The counts are one, zero and zero. Keeping the input as a string is essential for the last case.

**Watch for** — Decoding a leading zero. Accept only singles 1–9 or pairs 10–26.

## Implementation challenge

Write a route inspector for a three-by-three floor. Toggle one wall, then compare the number of routes with an exhaustive walk. Replace walls with costs, print a cheapest route and independently add the visited costs. Finally allow charging tiles and simulate the battery after every move.

### Review checklist

| Task | Technique | Watch for |
|---|---|---|
| Route around a wall | Add legal arrivals | Keeping a stale count at a wall |
| Pay for a whole route | Minimize arrival cost | Granting free entry along an edge |
| Work backward from survival | Work from the exit | Optimizing only the net gain |
| Exclude the previous column | Keep two indexed minima | Discarding tied costs |
| Turn each row into a skyline | Reduce to histograms | Failing to flush an increasing stack |

## Practice with explanations

**1. Which predecessors enter a cell on a right-and-down grid?**

Above and left. Reverse the legal incoming moves.

**2. What is the route count on an open 3 by 3 grid?**

6. Choose two of the four moves to be right.

**3. What should a wall do to a rolling count?**

Reset it to zero. The old value belongs to the tile above and cannot pass through.

**4. What is the cost of a one-cell route containing −4?**

−4. The start and goal coincide and the tile is charged once.

**5. What is the minimum entry health for a single room of −6?**

7. One health must remain after losing six.

**6. Which way is a survival table normally filled?**

From goal to start. A room needs the requirement of its successors.

**7. Previous costs are 4,4,9. What can follow into column zero before adding local cost?**

4. The other four lives at a different index.

**8. Which histogram input closes all unfinished positive bars?**

A trailing zero. The sentinel forces all taller bars off the stack.

## Key terms

- **Predecessor** — A cell from which the current cell can be reached in one move.
- **Boundary condition** — The meaning of a move that leaves the valid table.
- **Entry requirement** — Minimum health immediately before applying a room’s effect.
- **Second minimum** — The cheapest alternative at a different index.
- **Height** — The consecutive run of ones ending at the current row.

## Interview questions

### Can you change the sweep direction with the same formula? {basic}

Only if the dependencies change too. Right-to-left would read the old left neighbor from the previous row. That represents a diagonal move, which this robot cannot make.

### Can you recover a route from one rolling row alone? {tricky}

The last row usually lacks earlier decisions. Store one direction per cell, retain the complete table or recompute parts of it. Pick a consistent predecessor on ties.

### Why clamp even at a healing room? {scenario}

Entry health must already be positive. A room granting 30 does not authorize entering with zero. A single room containing a gain therefore still needs one starting unit.

### Why would a set of costs fail? {scenario}

A set merges equal values from distinct columns. The rule excludes a column by identity, so equal minima at different indices must survive.

### Why does a stack loop inside a scan stay linear? {scenario}

Every bar is pushed at most once and removed at most once within a row. Charge a pop to its original push. The total number of stack operations is proportional to the row width.

## Debugging clinic · The wall that leaked a route

A robot reports four routes through a three-by-three floor with a wall in the center. You expect two. It uses one row of memory. At the wall it skips the update and keeps moving right. Find the first wrong value.

| After processing | Copied by mistake | Correct row |
|---|---|---|
| North edge | 1, 1, 1 | 1, 1, 1 |
| Middle row | 1, 1, 2 | 1, 0, 1 |
| South edge | 1, 2, 4 | 1, 1, 2 |

At the middle tile the old one still represents a path to the tile above. Leaving it in place lets that path travel both right and down through the wall. Clear the slot before advancing. A fresh two-dimensional table initialized to zero can hide this mistake until the first attempt to save space.

### Reproduce with a smaller floor

Try a single column of three tiles with the middle tile closed. The expected counts are 1, 0, 0. There is no alternate route to complicate the diagnosis. A stale one reaches the exit if the wall branch just continues.

**Regression test.** Block the starting tile on a two-by-two floor. Overwriting the starting count after reading the obstacle would create two impossible routes. Check the obstacle first. A single open tile still has one empty walk.

> [!cheat]
> - **Add legal arrivals** — Clear blocked cells before adding routes.
> - **Minimize arrival cost** — Only one imaginary predecessor is free.
> - **Work from the exit** — Subtract room effects and clamp to one.
> - **Keep two indexed minima** — Exclude only the forbidden column.
> - **Reduce to histograms** — Score each closed height once.
