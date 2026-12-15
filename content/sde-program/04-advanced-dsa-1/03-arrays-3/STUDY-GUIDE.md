# Arrays 3
*rectangles from prefix sums, every submatrix at once, the farthest pair, swaps by windows and by cycles, and the staircase search*

> [!oneline] A 2D prefix sum S, where S[i][j] is the sum of the block of rows before i and columns before j, makes the sum of any rectangle four lookups: the block down to its bottom-right corner, less the strip above, less the strip to the left, plus the corner that both strips took away. The best B × B square needs one such lookup at every position, and the sum of all the submatrices is a sum over cells, each cell counted by the number of submatrices that hold it. The farthest pair with a condition uses only prefix minima and suffix maxima with two pointers. The fewest swaps to gather the small items is the fewest bad items in a sliding window; the fewest swaps to sort a permutation is n minus its number of cycles; and a matrix sorted along rows and columns is searched from a corner, throwing away a row or a column at each step. Every section below goes in the same order: the slow way and its cost, the one observation that removes the waste, and the finished program last.

## Rectangles from prefix sums

A matrix has n rows and m columns. A query is a rectangle, rows r1 to r2 and columns c1 to c2, counted from 0 with both ends included, and the task is its sum, for many queries.

The slow way adds up the cells of each rectangle:

```pseudo
function slow_rectangle(M, r1, c1, r2, c2)
    total = 0
    for i from r1 to r2
        for j from c1 to c2
            total = total + M[i][j]
    return total
```

A query costs as many steps as the rectangle has cells, up to a million on a 1,000 × 1,000 matrix. A first improvement uses what the last lecture knew: the part of row i from column c1 to c2 is one subtraction of two **row prefix sums**, so a query costs one step for each row of the rectangle. The waste that is left is that the rows are added up again for every query.

So go one step further and build a prefix sum in both directions. Let S[i][j] be the sum of the whole block of rows 0 to i − 1 and columns 0 to j − 1 (the block that starts at the top-left corner), for i from 0 to n and j from 0 to m, so S has a row and a column of zeros in front. A block is made of three smaller ones and one cell: the block above, the block to the left, less the corner that both of them contain (it was counted twice), plus the cell.

```pseudo
function build(M)
    S = (n + 1) by (m + 1) zeros
    for i from 0 to n - 1
        for j from 0 to m - 1
            S[i + 1][j + 1] = M[i][j] + S[i][j + 1] + S[i + 1][j] - S[i][j]
    return S

function rectangle(S, r1, c1, r2, c2)
    return S[r2 + 1][c2 + 1] - S[r1][c2 + 1] - S[r2 + 1][c1] + S[r1][c1]
```

A rectangle is the block down to its bottom-right corner with two strips cut off: the strip above it (rows before r1) and the strip to its left (columns before c1). Both strips contain the corner block above and to the left of the rectangle, so that corner was taken away twice, and is put back. Four lookups, however big the rectangle. The build is one pass over the matrix. Wikipedia describes this table, called a summed-area table or integral image, and notes that it takes exactly four array references regardless of the area of the rectangle.

> [!worked] The matrix 1, 2 / 3, 4
> S has three rows and three columns: row 0 is 0, 0, 0; row 1 is 0, 1, 3; row 2 is 0, 4, 10. The rectangle of row 1 (the second row) and columns 0 to 1 is S[2][2] − S[1][2] − S[2][0] + S[1][0] = 10 − 3 − 0 + 0 = **7**, which is 3 + 4.

> [!mistakes]
> - A prefix array of the same size as the matrix: a rectangle at the top or left edge then has nothing to take away.
> - Forgetting to put back the corner.
> - Mixing counting from 0 and from 1: with both ends included, the big block ends at r2 + 1 and c2 + 1.

## The largest square

The task: the largest sum of any B × B square of an n × m matrix.

The slow way adds up the B² cells of every position:

```pseudo
function slow_square(M, B)
    best = none
    for i from 0 to n - B
        for j from 0 to m - B
            total = sum of M[i .. i + B - 1][j .. j + B - 1]
            best = max(best, total)
    return best
```

There are (n − B + 1)(m − B + 1) positions, each adding B² cells: 62,750,250,000 cells for 1,000 × 1,000 and B = 500. But the sum of a square is the sum of a rectangle, which is four lookups in S whatever B is.

```pseudo
function best_square(M, B)
    S = build(M)
    best = none
    for i from 0 to n - B
        for j from 0 to m - B
            total = S[i + B][j + B] - S[i][j + B] - S[i + B][j] + S[i][j]
            best = max(best, total)
    return best
```

The cost is the build (one pass) plus four lookups for each position: 2,004,004 steps for the same matrix.

> [!worked] The matrix 1, −2, 3 / 4, 5, −6 / −7, 8, 9 with B = 2
> The prefix sums are row 1: 0, 1, −1, 2; row 2: 0, 5, 8, 5; row 3: 0, −2, 9, 15. The square at the bottom-right, with its corner at (1, 1), has the sum S[3][3] − S[1][3] − S[3][1] + S[1][1] = 15 − 2 + 2 + 1 = **16**. The other three squares sum to 8, 0 and 10.

> [!mistakes]
> - Positions that run off the matrix: the top-left corner ranges over 0 to n − B and 0 to m − B.
> - Starting the best at 0 when every square can be negative.
> - Rebuilding S for each position.

## Every submatrix at once

The task: the sum, over every submatrix of an n × m matrix, of that submatrix's sum.

A submatrix is a top-left corner and a bottom-right corner at or below and to the right of it. The slow way adds each one up, with S so that each costs four lookups:

```pseudo
function slow_all(M)
    S = build(M); total = 0
    for r1 from 0 to n - 1, for r2 from r1 to n - 1
        for c1 from 0 to m - 1, for c2 from c1 to m - 1
            total = total + rectangle(S, r1, c1, r2, c2)
    return total
```

There are n(n + 1)/2 × m(m + 1)/2 submatrices, 250,500,250,000 for 1,000 × 1,000. Turn the question round and ask how many submatrices contain each **cell**. A submatrix holds the cell (i, j) when its top-left corner is at or above and to the left of it, which is (i + 1)(j + 1) choices, and its bottom-right corner is at or below and to the right of it, which is (n − i)(m − j) choices. So the value of the cell is added that many times: the **contribution** technique, in two dimensions.

```pseudo
function all_submatrices(M)
    total = 0
    for i from 0 to n - 1
        for j from 0 to m - 1
            total = total + M[i][j] * (i + 1) * (j + 1) * (n - i) * (m - j)
    return total
```

> [!worked] The matrix 1, 2 / 3, 4
> Each of the four cells is in (i + 1)(j + 1)(2 − i)(2 − j) submatrices: (0,0) is 1 × 1 × 2 × 2 = 4, (0,1) is 1 × 2 × 2 × 1 = 4, (1,0) is 2 × 1 × 1 × 2 = 4 and (1,1) is 2 × 2 × 1 × 1 = 4. The total is 4 × (1 + 2 + 3 + 4) = **40**, the same as listing the nine submatrices (10 for the cells, 10 for the rows, 10 for the columns and 10 for the whole). In a 3 × 3 matrix the centre is in 16 submatrices and a corner in 9.

> [!mistakes]
> - Using i × j for the corner choices, so that a cell at the edge counts 0.
> - Adding the submatrices in two or three nested loops with sums inside.
> - Overflow: the totals are large; use the language's wide integers.

## The farthest pair

The task: the largest j − i over all pairs of indexes with i <= j and A[i] <= A[j], or 0 if there is none.

```pseudo
function slow_distance(A)
    best = 0
    for i from 0 to n - 1
        for j from i to n - 1
            if A[i] <= A[j]
                best = max(best, j - i)
    return best
```

That is n(n + 1)/2 pairs, 5,000,050,000 for n = 100,000. Two observations cut it down. For the **left** end: if an earlier item is not larger than A[i], that earlier index is a start that is at least as good (it can pair with everything A[i] can) and is further left. So only the running minimum matters: lo[i] is the smallest of A[0 .. i]. For the **right** end: if a later item is not smaller than A[j], it is a better end, so only the running maximum from the right matters: hi[j] is the largest of A[j .. n − 1].

The list lo never rises as i grows, and hi never rises as j grows. So two pointers walk them once: if lo[i] <= hi[j], the pair is possible, record j − i, and move j to look for a farther one; if not, move i on to a smaller start.

```pseudo
function max_distance(A)
    lo[0] = A[0]; for i from 1 to n - 1: lo[i] = min(lo[i - 1], A[i])
    hi[n - 1] = A[n - 1]; for j from n - 2 down to 0: hi[j] = max(hi[j + 1], A[j])
    i = 0; j = 0; best = 0
    while i < n and j < n
        if lo[i] <= hi[j]
            best = max(best, j - i); j = j + 1
        else
            i = i + 1
    return best
```

> [!worked] The list 5, 3, 4, 2, 6, 1
> lo is 5, 3, 3, 2, 2, 1 and hi is 6, 6, 6, 6, 6, 1. With i = 0 the pointer j goes from 0 to 4 (5 <= 6 each time), so the best is 4. At j = 5 the value hi is 1, and 5 > 1, so i moves on; no lo[i] below index 5 is at most 1, so i reaches 5, where the distance is 0. The answer is **4**: the 5 at index 0 and the 6 at index 4.

> [!mistakes]
> - Using only one of the two lists.
> - Moving both pointers at once, which skips pairs.
> - Requiring a strict inequality, or i < j, when the problem allows equal items and the same index.

## Swaps and a window

The task: given a list A and a number B, the fewest swaps of **any** two items that bring all the items at most B together, side by side.

Call the items at most B **good**, and let there be k of them. They must end up in some block of k places. A window of k places holds some good items and some **bad** ones (greater than B); each swap can bring one good item in from outside and send one bad item out, and no swap does more. So the answer is the **fewest bad items in any window of k places**. The slow way counts each window's bad items from scratch:

```pseudo
function slow_gather(A, B)
    k = number of items at most B
    if k is 0, return 0
    best = none
    for i from 0 to n - k
        bad = number of items greater than B in A[i .. i + k - 1]
        best = min(best, bad)
    return best
```

That is (n − k + 1) windows of k items each: 2,500,050,000 looks for n = 100,000 and k = 50,000. Moving the window one place to the right drops one item and takes one, so the count of bad items changes by at most one:

```pseudo
function gather(A, B)
    k = number of items at most B
    if k is 0, return 0
    bad = number of items greater than B in A[0 .. k - 1]
    best = bad
    for i from k to n - 1
        bad = bad + (A[i] > B) - (A[i - k] > B)       // each test is 1 or 0
        best = min(best, bad)
    return best
```

> [!worked] The list 1, 9, 2, 8, 3, 7 with B = 5
> The good items are 1, 2 and 3, so k = 3. The windows of three places have 1, 2, 1 and 2 bad items ([1, 9, 2], [9, 2, 8], [2, 8, 3], [8, 3, 7]). The fewest is 1: **1 swap**, for example the 9 with the 3, which gives 1, 3, 2, 8, 9, 7.

> [!mistakes]
> - A window of the wrong size: it is the number of good items, not B.
> - Counting the swaps of neighbours: this problem swaps any two items.
> - Forgetting that no good items, or all good, needs 0 swaps.

## Swaps and cycles

The task: a permutation of the numbers 0 to n − 1, and the fewest swaps of any two items that make A[i] = i for every i.

The slow way goes along the list: if A[i] is not i, **search** for where the value i is and swap it into place.

```pseudo
function slow_sort_swaps(A)
    swaps = 0
    for i from 0 to n - 1
        if A[i] is not i
            j = the index of the value i, searching from i + 1
            swap A[i] and A[j]
            swaps = swaps + 1
    return swaps
```

The searches are the waste: 2,500,000,000 looks for a reversed list of 100,000 items. And is it the fewest swaps? Follow the arrows i → A[i]. Because A is a permutation, every index is on exactly one **cycle**: from i go to A[i], then to A[A[i]], and so on until you are back at i. A cycle of length 1 is an item already in place. A swap can only **split one cycle into two** or **join two into one**, and the sorted list is n cycles of length 1, so a cycle of length L needs at least L − 1 swaps, and L − 1 swaps are enough (each puts one item in place, and the last two fall into place together). Wikipedia describes the same thing: a cycle (a b c … z) is the swap (a b) times a cycle one shorter. So the answer is n minus the number of cycles.

```pseudo
function sort_swaps(A)
    seen = n false values; cycles = 0
    for i from 0 to n - 1
        if not seen[i]
            cycles = cycles + 1
            j = i
            while not seen[j]
                seen[j] = true; j = A[j]
    return n - cycles
```

> [!worked] The list 2, 0, 1, 4, 3
> From 0 the arrows go 0 → 2 → 1 → 0: one cycle of three. From 3 they go 3 → 4 → 3: a cycle of two. There are 2 cycles, so the answer is 5 − 2 = **3** swaps: two for the cycle of three and one for the cycle of two. A reversal of an even number of items is n/2 cycles of two, and needs n/2 swaps; a rotation by one place is one cycle of length n, and needs n − 1.

> [!mistakes]
> - Counting the items that are out of place: a cycle of three has three, and needs two swaps.
> - Walking a cycle twice, with no visited array.
> - Applying it to a list that is not a permutation of 0 to n − 1.

## The staircase

The task: a matrix whose rows and columns are both sorted from small to large; find the target with the smallest row, and in that row the smallest column, or report that it is absent.

```pseudo
function slow_search(M, target)
    for i from 0 to n - 1
        for j from 0 to m - 1
            if M[i][j] is target
                return [i, j]
    return [-1, -1]
```

It can look at all n × m cells. Instead, start at the **top-right** corner. If the cell is bigger than the target, everything below it in its column is bigger too, so the whole column can be thrown away: move left. If it is smaller, everything to its left in its row is smaller too, so the whole row can go: move down. Each step throws away a row or a column, so there are at most n + m steps.

```pseudo
function staircase(M, target)
    i = 0; j = m - 1
    while i < n and j >= 0
        if M[i][j] is target
            while j > 0 and M[i][j - 1] is target: j = j - 1    // the smallest column
            return [i, j]
        if M[i][j] > target: j = j - 1
        else: i = i + 1
    return [-1, -1]
```

The first row in which the walk meets the target is the smallest row that holds it: the rows above were thrown away because their rightmost remaining cell was smaller than the target, and the columns thrown away earlier were bigger than the target from the row where they went.

> [!worked] Looking for 9 in 1, 4, 7, 11 / 2, 5, 8, 12 / 3, 6, 9, 16 / 10, 13, 14, 17
> The walk starts at the corner 11: bigger, so move left. Then 7: smaller, move down. Then 8: smaller, move down. Then 9: found, at row 2 and column 2, after four looks, where a scan in order takes 11.

> [!mistakes]
> - Starting at the top-left or the bottom-right corner, where both directions are larger (or smaller), so no row or column can be thrown away.
> - Stopping at the first match in the row without sliding left over equal cells, when the smallest column is wanted.
> - Forgetting the empty answer.

## A recipe

1. **Write the slow way and count what it repeats.** In a matrix, the same cells are added again and again.
2. **Say what a block is.** The prefix sum S[i][j] is the block from the top-left corner, and every rectangle is four blocks.
3. **Count by contribution** when the total over all choices is asked for: how many choices hold this cell?
4. **Ask which indexes can be the best.** If an earlier or later item is at least as good in every way, the others can be left out.
5. **For swaps, find what one swap can do.** A swap fixes one bad item in a window; a swap can only split or join cycles.
6. **Check against the slow way** on many small random inputs.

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
Figure: Which idea answers which kind of question about a matrix or a list in this lecture.

> [!model] A map with a table of "everything above and to the left of this point". The area of any rectangle on the map is the table value at its bottom-right corner, less the two strips that stick out above and to the left, plus the corner that was taken off twice. For swaps, picture a row of shelves with the good items spread along it: gathering them is choosing the stretch of shelf that already holds most of them, and each swap moves one stray item in.

> [!say] "For rectangle sums I build the 2D prefix sums once, so each rectangle is four lookups: the big block, less the strip above, less the strip to the left, plus the corner that was taken twice. The best square is the same four lookups at every position. For the sum of all submatrices I count how many contain each cell, which is i plus one times j plus one times n minus i times m minus j. For the farthest pair I use a prefix minimum and a suffix maximum and two pointers. To gather items with swaps I slide a window of the number of good items and count its bad ones. To sort a permutation I count cycles and answer n minus that. And a matrix sorted both ways I search from the top-right corner, dropping a row or a column each step."

## Key terms

- **2D prefix sum:** S[i][j], the sum of the block of rows before i and columns before j.
- **Block:** a rectangle that starts at the top-left corner of the matrix.
- **Submatrix:** a rectangle of consecutive rows and consecutive columns.
- **Contribution:** the number of times a cell is counted in a total over many choices.
- **Prefix minimum, suffix maximum:** the smallest of the items up to an index, and the largest from an index on.
- **Window:** a block of consecutive places of a fixed length.
- **Permutation:** a list of the numbers 0 to n − 1, each once.
- **Cycle:** a set of indexes i, A[i], A[A[i]], … that leads back to i.
- **Staircase search:** the search from a corner of a matrix that is sorted along its rows and columns.

## Interview questions

### Answer many sub-matrix sum queries. {basic}

Build S of size (n + 1) × (m + 1) with S[i + 1][j + 1] = a[i][j] + S[i][j + 1] + S[i + 1][j] − S[i][j]. A query for rows r1 to r2 and columns c1 to c2 is S[r2 + 1][c2 + 1] − S[r1][c2 + 1] − S[r2 + 1][c1] + S[r1][c1]. O(nm) to build, O(1) a query.

### Search a matrix whose rows and columns are sorted. {basic}

Start at the top-right corner: if the cell is bigger than the target, move left; if smaller, move down. At most n + m steps, because each step discards a row or a column. For the smallest row and column of a repeated target, slide left on a match.

### The sum of all submatrices of a matrix. {tricky}

Count, for each cell, the submatrices that contain it: (i + 1)(j + 1)(n − i)(m − j). Multiply by the value and add. O(nm), against n²m² submatrices. The same idea in one dimension counts the subarrays that contain an item.

### Largest j − i such that A[i] <= A[j]. {tricky}

Prefix minima lo and suffix maxima hi. Two pointers: if lo[i] <= hi[j], record j − i and move j; otherwise move i. O(n) time, O(n) memory. Explain why only the prefix minima can start the best pair.

### Minimum swaps to bring all elements <= B together. {scenario}

Let k be the number of such elements. The answer is the fewest elements greater than B in any window of k places, found by sliding the window. O(n). Say that you may swap any two elements, and what changes if only neighbours may be swapped.

### Minimum swaps to sort a permutation of 0 to n − 1. {scenario}

n minus the number of cycles of the permutation. Walk each cycle once with a visited array. O(n). A cycle of length L needs L − 1 swaps; a swap can only split a cycle or join two, so no fewer will do.

> [!cheat]
> - Rectangle: S[r2+1][c2+1] − S[r1][c2+1] − S[r2+1][c1] + S[r1][c1]; S has a row and a column of zeros; build in one pass.
> - Best B × B square: the same four lookups at positions 0 to n − B and 0 to m − B.
> - All submatrices: each cell is in (i + 1)(j + 1)(n − i)(m − j) of them.
> - Max distance: lo (prefix minimum), hi (suffix maximum), two pointers; equal items and i = j are allowed.
> - Gather with swaps: k = the number of good items; the fewest bad items in a window of k places, slid along.
> - Sort a permutation: n − cycles.
> - Staircase: start at the top-right; bigger, move left; smaller, move down; slide left on a match.

**Further reading:** Wikipedia, "Summed-area table" · Wikipedia, "Cyclic permutation"
