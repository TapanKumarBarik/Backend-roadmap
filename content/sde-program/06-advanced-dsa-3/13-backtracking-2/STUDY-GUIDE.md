# Backtracking 2
*A legal move can still lead nowhere*

> [!oneline] Represent exactly what a new choice can conflict with. Reserve those resources before recursion and release them after a failed branch. Decide whether success means stopping at the first witness or enumerating every answer.

## A failed start on a small board

A technician places four transmitters on a square grid. Two units interfere in the same row, column or diagonal. The upper-left corner looks safe on an empty board. Two rows later, that first choice can leave no legal square. How do you back out of a decision without disturbing earlier work?

```mermaid
flowchart TD
  A["Empty board"]:::blue --> B["Try column 0"]:::grey
  A --> C["Try column 1"]:::green
  B --> D["Then 2|row 2 blocked"]:::grey
  B --> E["Then 3|later blocked"]:::grey
  C --> F["Then 3, 0, 2|solution"]:::green
```
Figure: First two starting columns on a four-queen board. An early legal move may have no full continuation.

## 1 · Place one queen per row

Place queens at (0,0) and (1,2) using zero-based coordinates. Can row 2 take any column on a four-column board?

No. Columns 0 and 2 are occupied. Columns 1 and 3 are diagonal neighbors of (1,2). Undo the second queen and try another column. Eventually the first queen must move too.

| Row | Column | Difference | Sum |
| --- | --- | --- | --- |
| 0 | 1 | −1 | 1 |
| 1 | 3 | −2 | 4 |
| 2 | 0 | 2 | 2 |
| 3 | 2 | 1 | 5 |

Choosing four squares from sixteen produces 1,820 placements before testing attacks. Choosing one column per row leaves 4^4 possibilities. Forbidding reused columns leaves only 4! orders before diagonal checks.

At row r, try columns in increasing order. Reserve c, r−c and r+c together. A complete board is a list of row strings, so save a copy before undoing. Continue after a successful board because the question asks for every placement.

```pseudo
place(row)
    if row equals n then save board and return
    for col from 0 through n - 1
        skip occupied column or either diagonal
        reserve all three and append row
        place(row + 1)
        pop row and release all three
```

Ascending column order produces the requested order. Every legal board has one choice per row. The sets reject exactly the attacking positions. At most n! full column permutations and O(n) column checks per partial placement, plus O(n²) per emitted board.

> [!worked] Attack sets in detail
> The valid placement [1,3,0,2] reflects across the vertical axis to [2,0,3,1]. Those are the two solutions on a 4 by 4 board. For counting on an even board, search first-row columns in the left half and double the count. On an odd board the middle column maps to itself. Search that case fully and add it only once. Listing actual boards still requires producing both reflections.

## 2 · Reserve a digit in three places

The row is 53..7.... and column 2 already contains 8. The top-left box contains 5, 3, 6, 9 and 8. Which digits remain at (0,2) if the column has no other givens?

Remove 3, 5 and 7 from the row. The box also removes 6, 9 and 8. The remaining digits are 1, 2 and 4. A remaining digit is a candidate, not a guarantee.

| Cell | Row group | Column group | Box index |
| --- | --- | --- | --- |
| (0,2) | 0 | 0 | 0 |
| (2,3) | 0 | 1 | 1 |
| (4,7) | 1 | 2 | 5 |
| (8,8) | 2 | 2 | 8 |

Trying nine digits for every empty cell and validating only full boards gives 9^B assignments for B blanks. Even a single repeated given can make all of that work useless.

Read the givens into nine row sets, nine column sets and nine box sets. Reject a repeated given immediately. Cell (r,c) belongs to box 3 times floor(r/3) plus floor(c/3). Fill the first blank in row order with the smallest available digit, undoing all three memberships on failure.

```pseudo
validate and register every given
solve(i)
    if i equals blank count return true
    for allowed digits in increasing order
        write digit and reserve row, column and box
        if solve(i + 1) return true
        erase digit and release all reservations
    return false
```

Row-major order and ascending digits make the first successful completion lexicographically smallest. Candidate sets encode the exact constraints. For B blanks an upper bound is O(9^B) search nodes and O(B) call depth beyond the fixed board.

> [!worked] Three groups in detail
> Suppose an early blank allows 1 or 2 and a later blank allows only 1. Trying the constrained blank first can reduce branching. This is the minimum remaining values heuristic. It is useful for any valid solution. For the lexicographically first completed grid, keep row-major branching and ascending digits, or prove a different search order preserves that priority. A zero-candidate blank always signals failure.

## 3 · Find a route through a maze

Every cell of a 2 by 2 maze is open. In direction order down, left, right, up, which route do you find first?

DR. From the lower-left cell, down and left cross the edge. Right reaches the goal. RD also works but comes later.

| At | Try | Reason |
| --- | --- | --- |
| 0,0 | D | open |
| 1,0 | D | outside |
| 1,0 | L | outside |
| 1,0 | R | goal |

Generating arbitrary strings of moves can walk in circles indefinitely. Even a grid with just two neighboring open cells permits endless reversals.

Reject out-of-bounds, blocked and already visited cells. Mark the current cell on the route. Try D, L, R and U in that order. Keep the path if the recursive call succeeds. Otherwise remove the attempted move and release the cell when all four directions fail.

```pseudo
search(cell)
    reject outside, blocked or already on path
    if at destination return true
    mark cell
    for each allowed direction in order
        append move and search its neighbor
        on success return true, otherwise pop move
    unmark cell and return false
```

The first difference between two paths fixes their order, so a depth-first traversal in D,L,R,U order finds the first valid route. A branch cannot exceed the number of cells. Exponential worst-case search with O(rows·columns) working space.

> [!worked] Active route in detail
> On a fully open 3 by 3 board this order returns DDRR. Now block the bottom middle cell. The first downward branch fails and the search must undo a move before crossing the middle row. The first route is defined by the direction order. Breadth-first search is preferable when the objective is fewest steps. A global visited set also suffices for plain reachability.

## 4 · List unique subsets with repeated values

For [1,2,2], should the second 2 disappear entirely?

No. The answers include [2,2] and [1,2,2]. Only equivalent choices at the same decision point disappear. There are six distinct subsets.

| Copies of 1 | Copies of 2 | Result |
| --- | --- | --- |
| 0 | 0 | [] |
| 0 | 1 | [2] |
| 0 | 2 | [2,2] |
| 1 | 0 | [1] |
| 1 | 1 | [1,2] |
| 1 | 2 | [1,2,2] |

Enumerating all eight positional subsets and hashing sorted tuples works on three items. With fourteen equal entries it builds 16,384 paths for only fifteen value subsets.

Sort the input. Emit the current path at every depth. Iterate from start and skip an equal value only if its predecessor was available in the same call. Moving to i+1 makes the next physical copy available at the new depth.

```pseudo
sort values
visit(start)
    emit a copy
    for each index i at or beyond start
        skip equal siblings after the first
        append value and visit(i + 1)
        pop last value
```

Each multiset has one canonical route using the first available copies. Skipping sibling duplicates removes all redundant paths. O(n·2^n) time including output and O(n) auxiliary storage.

> [!worked] Skip siblings in detail
> For multiplicities two, three and one, a subset independently chooses 0 to 2 copies of the first value, 0 to 3 of the second and 0 to 1 of the third. The number of answers is 3 × 4 × 2 = 24. This gives an independent way to test the result count without generating an expected list by the same recursion.

## 5 · Arrange repeated symbols

How many distinct ways can you print the letters in AAB?

Three. They are AAB, ABA and BAA. Exchanging the two copies of A changes no printed letter.

| Prefix | A left | B left | Possible next |
| --- | --- | --- | --- |
| empty | 2 | 1 | A B |
| A | 1 | 1 | A B |
| AA | 0 | 1 | B |
| AB | 1 | 0 | A |
| B | 2 | 0 | A |

Permuting all labeled positions yields six leaves. Removing duplicates after generation still pays for every interchange of equal labels.

Store two As and one B. At each depth loop over sorted distinct keys with a positive count. Decrement the chosen count, append the value and recurse. Pop and restore on return. A full-length path has used exactly the original multiplicities.

```pseudo
arrange()
    if all copies used emit a copy and return
    for each distinct value in order
        if none remain continue
        use one copy and append the value
        arrange()
        remove value and restore its count
```

A frequency represents interchangeable copies. A complete permutation consumes the entire multiset. Each distinct next value leads to a disjoint family. Worst-case O(n·n!) time with O(n) additional storage beyond results.

> [!worked] Frequency map in detail
> For AABBC, there are 5! label orders. Interchanging the two As and the two Bs leaves each printed sequence unchanged, so the answer is 120 divided by 2! and again by 2!, or 30. Prefix A leaves ABBC with 12 completions. Prefix B leaves AABC with 12. Prefix C leaves AABB with six. These disjoint counts also let you skip entire branches when selecting a rank.

## Design lab · Prove a Sudoku is unique

Finding a completion tells a puzzle author that a board can be solved. It says nothing about whether a reader could find a different valid answer. A publishing tool needs three outcomes. Zero means the puzzle is impossible, one means unique, and two means at least two. Stop after the second solution.

```mermaid
flowchart TD
  A["Validate givens"]:::blue --> B["Choose a blank"]:::blue
  B --> C["No candidate|return zero"]:::grey
  B --> D["Complete grid|return one"]:::green
  B --> E["Try legal digits"]:::blue
  E --> F["Two completions|stop"]:::green
```
Figure: An empty candidate set is failure. An empty list of blanks is success.

### A controlled ambiguity test

Start with a solved board. Erase every 1 and every 2 while retaining the other digits. The original board remains valid. Exchanging every 1 and 2 gives another valid board because each row, column and box originally held each once. Both boards satisfy the unchanged clues. This is a constructive proof of ambiguity even if additional solutions exist.

| Test board | Expected count capped at two | Reason |
|---|---|---|
| Valid solved grid | 1 | No blanks |
| One missing digit | 1 | Its row forces it |
| Two equal givens in a box | 0 | Immediate contradiction |
| All ones and twos erased | 2 | Global exchange gives another |

### Make the counting call reversible

A witness search can return immediately with a successful board still in memory. Counting must undo even a successful placement so a sibling is tested against the original parent state. Store the first completed grid as a deep copy if the interface needs it.

```pseudo
count(limit)
    if board complete return 1
    cell = blank with fewest candidates
    total = 0
    for d in candidates(cell)
        reserve cell and digit
        total += count(limit - total)
        release cell and digit
        if total >= limit return limit
    return total
```

Empty candidate sets naturally return zero. Count with limit two at the root. The counter can stop early on ambiguous instances but proving uniqueness can require exhausting all other branches. A heuristic changes the order of exploration and cannot replace this proof.

> [!mistakes] A candidate set is a snapshot
> If a loop iterates a collection that a recursive call edits, the caller can miss candidates or attempt a digit twice. Iterate an immutable mask or copy the short candidate list before descending.

## Design lab · First route versus shortest route

An open 3 by 3 maze has a blocked square at the bottom middle. Start at (0,0) and finish at (2,2). Try down, left, right, up. The first two moves point down. At the lower-left corner the only open neighbor is already on the path. Undo the second down move and look to the right.

```mermaid
flowchart TD
  A["Start 0,0"]:::blue --> B["Down 1,0"]:::blue
  B --> C["Down 2,0|dead end"]:::grey
  B --> D["Right 1,1"]:::green
  D --> E["Right 1,2"]:::green
  E --> F["Down 2,2|goal"]:::green
```
Figure: Only the failed suffix disappears. The first down move remains in the successful route DRRD.

A different board can return a valid route longer than a shortest one. On a fully open 2 by 3 board try right, down, left, up with the target at the lower left. The first route is RRDLL, five steps. A single down step is optimal. This variant deliberately moves the target so the difference is easy to see.

| Requirement | Method | Visited lifetime |
|---|---|---|
| Any route | Depth-first traversal | Global is sufficient |
| All simple routes | Enumerate paths | Current path only |
| Fewest moves | Breadth-first traversal | Global at enqueue |
| Cheapest positive cost | Minimum-distance queue | Finalize at minimum |

### Budget the search

With V open cells a simple path has at most V−1 moves. The first move has at most four directions and a later move cannot immediately reverse onto its predecessor. A loose upper bound grows like four times a power of three. A global traversal visits at most V cells and checks at most four neighbors per cell. This difference matters before increasing a maze's size limit.

## Design lab · Verify a generator without copying its algorithm

A generated queen board needs several independent checks. Each row must have length n, contain exactly one queen and otherwise contain dots. Read the queen column from each row. The sets of columns, sums and differences must each have n entries. Finally verify that no board appears twice.

```pseudo
for each returned board
    check dimensions and symbols
    read exactly one column for each row
    require n different columns
    require n different row plus column values
    require n different row minus column values
    require this column sequence has not appeared before
```

| Size | Boards | Check |
|---|---|---|
| 1 | 1 | The starting cell is safe |
| 2 | 0 | Every second row is blocked |
| 3 | 0 | No full placement survives |
| 4 | 2 | Mirror pair |
| 5 | 10 | Includes middle-column starts |
| 8 | 92 | Useful larger regression |

Correctness of each board does not show that every board was found. For small sizes compare with an independent baseline that enumerates the permutations of all columns and tests diagonal pairs afterwards. Agreement on the set of column tuples checks both omissions and extra answers.

> [!worked] Diagnose a stale reservation
> If a four-queen solver returns only one board, rerun it in reverse column order. Record the sets at entry and exit for each failed branch. A missing release makes the next sibling inherit a diagonal that belongs to a discarded board. A result list shared with the mutable path produces a different symptom, usually blank final boards.

## Implementation challenge

Build a grid puzzle debugger. Print the chosen cell, the resources it reserves and why each rejected move fails. Run it on a four-queen board and a maze with a dead end. Count attempted choices and complete answers separately. Check that a failed call leaves the state exactly as it found it.

### Review checklist

| Task | Technique | Watch for |
|---|---|---|
| Place one queen per row | Attack sets | Leaving an old diagonal occupied |
| Reserve a digit in three places | Three groups | Trusting invalid givens |
| Find a route through a maze | Active route | Confusing first with shortest |
| List unique subsets with repeated values | Skip siblings | Erasing multiplicities |
| Arrange repeated symbols | Frequency map | Forgetting to restore a count |

## Practice with explanations

**1. How many queens can a valid row contain in a full n-queen placement?**

Exactly one. There are n queens and n rows, and no two can share a row.

**2. How many solutions does the four-queens board have?**

2. The two mirrored column sequences are 1,3,0,2 and 2,0,3,1.

**3. After trying a queen, what must be restored for the next branch?**

Board row and all three occupied sets. A stale diagonal can falsely reject a later placement.

**4. What must happen before accepting a puzzle with no blanks?**

Check all givens. A full grid can still have repeated digits.

**5. Which blank does the minimum remaining values heuristic prefer?**

Fewest candidate digits. Tight constraints expose contradictions earlier.

**6. Which method guarantees a shortest route on an unweighted grid?**

Breadth-first search. Breadth-first waves reach cells in increasing distance.

**7. How many unique subsets exist for [4,4,4]?**

4. Take zero through three copies.

**8. How many distinct permutations exist for AABB?**

6. Divide four factorial by two factorial twice.

## Key terms

- **Diagonal signature** — The shared row minus column or row plus column of a diagonal.
- **Candidate** — A digit missing from the row, column and box of a blank.
- **Simple path** — A route that never visits a cell twice.
- **Canonical choice** — A single representative for equivalent branches.
- **Frequency map** — The number of copies still available for each value.

## Interview questions

### Why track both sum and difference? {basic}

Moving down-right adds one to both coordinates and preserves the difference. Moving down-left preserves the sum. A single family misses attacks in the other direction. In arrays shift negative differences by n−1.

### Why is a full board insufficient evidence of success? {tricky}

If the givens were never validated, a filled board containing duplicate digits would reach the success case immediately. Validate all initial reservations first, even when there are no blanks.

### What should an open one-cell maze return? {scenario}

The empty string. You are already at the goal. A blocked one-cell maze has no route and returns None. Testing the returned string as a boolean would confuse these cases.

### Why is turning the input into a set incorrect? {scenario}

It destroys multiplicity before the search. The subset [2,2] requires two available copies even though there is only one distinct value.

### What state is needed to count continuations? {scenario}

For unrestricted permutations the frequency tuple is enough. If adjacent letters must satisfy a constraint, include the last letter. The future then depends on both the remaining supply and the boundary character.

> [!cheat]
> - **Attack sets** — Reserve the column and both diagonals.
> - **Three groups** — Validate the givens and restore all three sets.
> - **Active route** — Keep just the cells on this route.
> - **Skip siblings** — Skip equal siblings and permit equal descendants.
> - **Frequency map** — Branch once per available value.
