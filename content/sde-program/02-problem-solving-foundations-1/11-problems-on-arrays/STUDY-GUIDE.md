# Problems on Arrays
*read the promise before writing the loop: staircases, rings, spirals, runs and rain*

> [!oneline] Every input makes promises (sorted, square, only 0s and 1s, fixed, asked about many times), and each one is work you can skip. In a matrix sorted along its rows and columns, start at the top-right corner: bigger means step left, smaller means step down, so every comparison rules out a whole row or column and a search or a count takes O(n + m). A square matrix turns in place ring by ring, four cells per cycle with one saved value. A spiral fills by turning right whenever the way is blocked. Joining two runs of 1s with one swap gains a cell only if a spare 1 exists. Rain water at a bar is min(tallest on the left, tallest on the right) minus its height: a prefix maximum and a suffix maximum.

## Read the promise before the loop

This lecture is a problem-solving session: no new data structure, but the habit that decides most array problems. Before writing a loop, list what the input promises and what is asked, and pick the tool that uses the promise. Most tools on the list below were built in the four lectures before this one.

| The problem gives or asks | Tool | Cost | From |
|---|---|---|---|
| Sum of many ranges of a fixed array | Prefix sums, one subtraction per query | O(n) + O(1) per query | Lecture 11 |
| Many "add v from l to r", read at the end | Difference array, one prefix sum at the end | O(1) per update | Lecture 11 |
| Largest-sum subarray | Kadane: best sum ending at each index | O(n) | Lecture 10 |
| Both sides of every index | A prefix array and a suffix array | O(n) | Lecture 12 |
| Count subarrays with a sum property | Count matching earlier prefix values | O(n) | Lecture 12 |
| Turn, flip or walk a grid | Index maps, transpose, four walls | O(n × m) | Lecture 13 |
| Rows and columns both sorted | Staircase walk from a corner | O(n + m) | This lecture |
| Two sorted lists, pairs under a limit | Two pointers, each moving one way | O(n + m) | This lecture |

```mermaid
flowchart TB
  Q["read the problem|what is promised, what is asked"]:::dark --> S["sorted rows and columns|staircase walk"]:::blue
  Q --> B["both sides of each index|prefix + suffix arrays"]:::purple
  Q --> R["many range questions|prefix sums"]:::orange
  Q --> G["a square grid to turn|rings or transpose"]:::green
```
Figure: The first minute of a problem. Name the promise, and the tool usually follows from it.

## The staircase: one look, one line gone

Start with the simplest sorted matrix: every row is 0s followed by 1s. The number of 1s in a row depends only on where its first 1 is, and more 1s means a first 1 further to the left. Keep one column pointer `j` that starts at the right edge and only ever moves left. In each row, walk left while the cell is 1; every step means this row beats every row above.

The slow way counts the 1s of every row, reading all n × m cells:

```pseudo
function row_with_most_ones_slow(M)              // O(n × m): ignores the order
    best_row = 0, best_count = count of 1s in row 0
    for i from 1 to n - 1
        if count of 1s in row i > best_count
            best_row = i, best_count = that count
    return best_row
```

The pointer version uses the order, in at most n + m steps:

```pseudo
function row_with_most_ones(M)                   // rows sorted: 0s, then 1s
    n = number of rows, m = number of columns
    best = 0                                     // ties keep the first row
    j = m - 1                                    // the best row's first 1 is at j + 1
    for i from 0 to n - 1
        while j >= 0 and M[i][j] == 1
            j = j - 1                            // row i reaches further left
            best = i
    return best                                  // O(n + m): j only moves left
```

A row that only ties with the best cannot move `j`, so the first of the tied rows stays the answer. A row that is all 0s at column `j` costs one look.

> [!worked] Which server turned the feature on first?
> Six servers log, hour by hour, whether a new feature is on (1) or still off (0); once on, it stays on, so each row is 0s then 1s. The rows have 3, 6, 4, 7, 5 and 7 ones over 8 hours. The walk starts at column 7: server 0 moves `j` past its three 1s, server 1 past three more, server 2 cannot move it, server 3 moves it one column further, so its first 1 is at hour 1, and servers 4 and 5 cannot move it further. Server 3 wins: on since hour 1. Server 5 also turned on at hour 1, but a tie does not move `j`, so the first one stays. The walk takes 13 looks instead of reading 48 cells.

## Searching a grid sorted both ways

In a matrix whose rows grow to the right and whose columns grow downward, the top-left corner is the smallest value and both of its neighbours are bigger: a comparison there does not say which way to go. The **top-right corner** is the largest of its row and the smallest of its column, so the two outcomes point in different directions.

```mermaid
flowchart TB
  S["start at the top-right|i = 0, j = m - 1"]:::dark --> C["compare M[i][j]|with the target"]:::grey
  C -- "bigger" --> L["step left|the rest of column j is bigger"]:::orange
  C -- "smaller" --> D["step down|the rest of row i is smaller"]:::blue
  C -- "equal" --> F["found|step left over equal values"]:::green
```
Figure: The staircase decision. Each comparison removes a column or a row, so the walk ends within n + m steps.

The slow way reads the cells in order, up to n × m looks for one question:

```pseudo
function search_slow(M, target)                  // O(n × m) per question
    for every cell (i, j), row by row
        if M[i][j] == target: return (i, j)
    return not found
```

The staircase throws away a row or a column at every look:

```pseudo
function search(M, target)                       // rows and columns sorted
    i = 0, j = m - 1                             // the top-right corner
    while i < n and j >= 0
        if M[i][j] > target
            j = j - 1                            // column j: too big from here down
        else if M[i][j] < target
            i = i + 1                            // row i: too small from here left
        else
            while j > 0 and M[i][j - 1] == target
                j = j - 1                        // the first copy in this row
            return (i, j)                        // the smallest row holding target
    return not found
```

The walk only leaves a row when nothing in it can be the target, so the first row where it meets the target is the smallest row that holds it. The bottom-left corner works too (bigger: step up; smaller: step right), but it reaches the largest row first.

> [!worked] A delivery-time table
> A shop estimates delivery minutes by order size (rows) and distance band (columns): [[15, 20, 30, 45], [20, 25, 35, 50], [25, 35, 45, 60], [40, 45, 55, 75]]. Searching for 35: 45 is bigger (left), 30 is smaller (down), 35: found at (1, 2), the smallest of the two rows holding 35. Searching for 40: 45, 30, 35, 45, 35, 45 and then 40 at (3, 0), 7 looks out of 16, and in the last row, because no earlier row holds 40. Searching for 45 stops at the first look: (0, 3), although 45 is also at (2, 2) and (3, 1).

**Counting** uses the same walk from the bottom-left corner. If the cell is at most x, the whole column part above it is too: add i + 1 and step right. Otherwise step up.

Counting by reading every cell is n × m per question again:

```pseudo
function count_at_most_slow(M, x)                // O(n × m) per question
    count = 0
    for every cell (i, j)
        if M[i][j] <= x: count = count + 1
    return count
```

The same staircase, from the bottom-left corner, counts a whole column part at a time:

```pseudo
function count_at_most(M, x)                     // also O(n + m)
    i = n - 1, j = 0, count = 0                  // the bottom-left corner
    while i >= 0 and j < m
        if M[i][j] <= x
            count = count + (i + 1)              // rows 0..i of column j all fit
            j = j + 1
        else
            i = i - 1
    return count
```

In the delivery table, "how many options take at most 40 minutes?" reads 40 (fits, add 4), 45 (up), 35 (fits, add 3), 45 (up), 35 (fits, add 2), 50 (up), 45 (up, off the grid): **9**, in 7 looks.

| Matrix | Promise | Search | Cost |
|---|---|---|---|
| Sorted both ways | rows grow, columns grow | Staircase from the top-right or bottom-left | O(n + m) |
| Fully sorted | also, each row starts above the end of the previous one | One binary search over all cells | O(log(n m)) |
| Rows sorted only | nothing about columns | Binary search in each row | O(n log m) |

### A table you never build

Two sorted lists A and B give a table of sums `A[i] + B[j]` that is sorted both ways. Counting the pairs with a sum of at most a budget is `count_at_most` on that table, but the table has n × m cells. The walk never needs it: one pointer moves down A, the other only moves left across B.

```pseudo
function count_pairs(A, B, budget)               // A, B sorted ascending
    count = 0, j = length of B - 1
    for each a in A                              // a only grows
        while j >= 0 and a + B[j] > budget
            j = j - 1                            // too dear now and for every later a
        count = count + (j + 1)                  // B[0..j] all fit with a
    return count                                 // O(n + m), the table never built
```

> [!worked] A flight and a hotel
> Flights cost [80, 120, 150, 210] and hotel nights [60, 90, 140]; the budget is 250. The 80 flight fits with all three hotels (j stays at 2: add 3). The 120 flight makes 120 + 140 too dear, so j moves to 1: add 2. The 150 flight still fits with 60 and 90: add 2. The 210 flight moves j past 90 and 60, off the left edge: add 0. **7 pairs**, with j moving left 3 times in total. With 200,000 prices on each side the table would have 4 × 10¹⁰ cells; the walk takes about 400,000 steps.

## Rotating in place, ring by ring

A clockwise quarter turn sends (i, j) to (j, n - 1 - i). Transpose-then-reverse (lecture 13) does it in two easy passes. The ring method moves every cell once, straight to its place: on each ring (layer), four cells form a cycle, so save one value and copy the other three around.

```mermaid
flowchart LR
  T["top|M[first][first + k]"]:::blue --> R["right|M[first + k][last]"]:::orange
  R --> B["bottom|M[last][last - k]"]:::purple
  B --> L["left|M[last - k][first]"]:::green
  L --> T
```
Figure: One four-cell cycle of a ring. Each value moves one place clockwise; only the top value needs saving.

The direct way fills a new matrix, which costs a second matrix as big as the first:

```pseudo
function rotate_new(M)                           // O(n^2) time, O(n^2) extra space
    R = new n × n matrix
    for every cell (i, j)
        R[j][n - 1 - i] = M[i][j]
    return R
```

Moving four cells at a time needs only one saved value:

```pseudo
function rotate_rings(M)                         // n × n, clockwise, in place
    for layer from 0 to floor(n / 2) - 1
        first = layer, last = n - 1 - layer
        for k from 0 to last - first - 1
            saved = M[first][first + k]                  // top
            M[first][first + k] = M[last - k][first]     // left   -> top
            M[last - k][first] = M[last][last - k]       // bottom -> left
            M[last][last - k] = M[first + k][last]       // right  -> bottom
            M[first + k][last] = saved                   // top    -> right
```

The writes go round the cycle against the direction the values move, so each cell is read before it is overwritten. An n × n matrix has n // 2 rings; with an odd n the centre cell stays.

> [!worked] One cycle in a 4 × 4 matrix
> On the outer ring of a 4 × 4 matrix, first = 0 and last = 3, and k runs over 0, 1 and 2. At k = 1 the four cells are (0, 1) on the top, (1, 3) on the right, (3, 2) on the bottom and (2, 0) on the left. Check with the formula (i, j) → (j, n - 1 - i): (0, 1) goes to (1, 3), (1, 3) to (3, 2), (3, 2) to (2, 0) and (2, 0) back to (0, 1). The outer ring has 3 cycles of 4 = 12 cells, the inner ring 1 cycle of 4: all 16 cells, each moved once.

## Spirals: four walls, or turn right when blocked

Filling 1 to n² in clockwise spiral order can reuse the four walls of lecture 13, or keep a direction and turn right whenever the next cell is off the grid or already filled. Filled cells are walls that the walk builds behind itself.

With four walls, as in lecture 13 but writing instead of reading:

```pseudo
function spiral_fill_walls(n)                    // four loops, two guards
    top = 0, bottom = n - 1, left = 0, right = n - 1, v = 1
    while top <= bottom and left <= right
        fill the top row from left to right, v increasing;   top = top + 1
        fill the right column downwards;                     right = right - 1
        if top <= bottom: fill the bottom row leftwards;     bottom = bottom - 1
        if left <= right: fill the left column upwards;      left = left + 1
```

A direction and a turn is shorter and has fewer places for an off-by-one:

```pseudo
function spiral_fill(n)
    grid = n × n of zeros                        // one new list per row
    moves = [(0, 1), (1, 0), (0, -1), (-1, 0)]   // right, down, left, up
    i = 0, j = 0, d = 0
    for value from 1 to n * n
        grid[i][j] = value
        (ni, nj) = (i, j) + moves[d]
        if (ni, nj) is off the grid or grid[ni][nj] != 0
            d = (d + 1) mod 4                    // turn right
            (ni, nj) = (i, j) + moves[d]
        (i, j) = (ni, nj)
    return grid
```

| Method | State | Where it shines |
|---|---|---|
| Four walls | top, bottom, left, right | Reading or writing any rectangle, ring by ring |
| Turn right when blocked | position, direction | Short code; works for any "walk until blocked" path |

> [!worked] Where do the numbers land for n = 6?
> The corners of the outer ring hold 6 (top-right, n), 11 (bottom-right, 2n - 1) and 16 (bottom-left, 3n - 2), and the outer ring ends with 20 just below the start. The second ring starts at 21 on row 1, column 1. The last number, 36, lands at (3, 2): for an even n it is at (n / 2, n / 2 - 1), and for an odd n in the exact centre. Checking those four cells is a fast test for any spiral code.

## Runs of 1s and the spare 1

With one swap of any two characters, the useful move puts a 1 into a 0. For a 0 at index i the new run is the 1s ending just before it, plus the moved 1, plus the 1s starting just after it. Both counts, for every i, come from two arrays carried in from each end.

The slow way tries every swap of a 0 with a 1 and measures the longest run of 1s in each result: for 500 zeros and 500 ones that is 250,000 swaps of 1,000 characters each.

```pseudo
function longest_after_swap_slow(s)              // O(n^3) for a balanced string
    best = longest run of 1s in s
    for every 0 at i and every 1 at j
        t = s with the characters at i and j swapped
        best = max(best, longest run of 1s in t)
    return best
```

Counting the runs on both sides of each 0 replaces the swaps:

```pseudo
function longest_after_swap(s)                   // s holds '0' and '1'
    total = number of '1' in s
    if total == length of s
        return total                             // no 0 to fill
    left[i] = number of 1s ending just before i  // carried from the left
    right[i] = number of 1s starting just after i    // carried from the right
    best = 0
    for each i with s[i] == '0'
        joined = left[i] + right[i]
        if joined < total                        // a spare 1 exists elsewhere
            best = max(best, joined + 1)
        else
            best = max(best, joined)             // the moved 1 comes from a run
    return best                                  // O(n)
```

| Allowed change | Rule | Answer |
|---|---|---|
| Swap one pair | join two runs; + 1 only if a spare 1 exists | max over the 0s, capped by the number of 1s |
| Flip one 0 | join two runs; + 1 always | longest window with at most one 0 |
| Flip up to k zeros | many runs | longest window with at most k zeros (sliding window) |

> [!worked] Swap or flip?
> In "1101101111011" there are ten 1s. The 0 at index 5 joins runs of 2 and 4, and spare 1s exist, so a swap gives 7; the 0 at index 10 joins 4 and 2, also 7. In "0011101111000" there are seven 1s. The 0 at index 5 joins runs of 3 and 4 = 7, which uses every 1: a swap gives only 7, because the 1 moved into the gap has to leave one of the runs. Flipping that 0 instead needs no 1 from elsewhere and gives 8. The cap is the only difference, and it is the bug interviewers look for.

## Rain water from both sides

Bars of width 1 stand in a row. The water above a bar is held by the tallest bar on its left and the tallest on its right, and rises only to the lower of the two. Counting the bar itself in both maximums keeps the result from going negative.

```mermaid
flowchart LR
  H["heights|one bar per index"]:::dark --> P["left max|prefix maximum"]:::blue
  H --> S["right max|suffix maximum"]:::orange
  P --> W["water at i|min(left, right) - height"]:::green
  S --> W
```
Figure: Rain water is a both-sides question: one maximum carried from each end, combined at every index.

The slow way searches both sides of every bar for the tallest:

```pseudo
function trapped_water_slow(h)                   // O(n^2): two searches per bar
    total = 0
    for i from 0 to length(h) - 1
        left = largest of h[0 .. i], right = largest of h[i .. end]
        total = total + min(left, right) - h[i]
    return total
```

Carrying the two maximums in one pass each makes every bar a lookup:

```pseudo
function trapped_water(h)                        // O(n) time, O(n) space
    left[0] = h[0]
    for i from 1 to n - 1
        left[i] = max(left[i - 1], h[i])         // tallest in h[0..i]
    right[n - 1] = h[n - 1]
    for i from n - 2 down to 0
        right[i] = max(right[i + 1], h[i])       // tallest in h[i..n-1]
    return sum over i of (min(left[i], right[i]) - h[i])

function trapped_water_two_pointers(h)           // O(n) time, O(1) space
    l = 0, r = n - 1, left_max = 0, right_max = 0, water = 0
    while l < r
        if h[l] < h[r]                           // the left side is the lower wall
            left_max = max(left_max, h[l])
            water = water + (left_max - h[l]), l = l + 1
        else
            right_max = max(right_max, h[r])
            water = water + (right_max - h[r]), r = r - 1
    return water
```

The two-pointer version works because the side with the lower bar is the one whose water is already decided: the other side has a bar at least as tall, so the lower running maximum is the binding wall.

> [!worked] A skyline after rain
> Heights [5, 2, 1, 4, 0, 3, 6, 1, 2]. Left maximums: 5, 5, 5, 5, 5, 5, 6, 6, 6. Right maximums: 6, 6, 6, 6, 6, 6, 6, 2, 2. Water, min minus height: 0, 3, 4, 1, 5, 2, 0, 1, 0, which is **16**. The two-pointer version gets 16 too: it moves the right end twice (the 2 holds nothing, the 1 holds 1, against a right maximum of 2) and then, with the 6 on the right, walks the left end from the 5, collecting 3, 4, 1, 5 and 2.

> [!mistakes]
> - **Starting the staircase at the top-left or bottom-right:** both neighbours point the same way, so a comparison says nothing.
> - **Resetting the column pointer for every row:** O(n × m) again.
> - **Updating the best row on a tie:** the later row wins instead of the first.
> - **Returning the first copy the walk meets** when the smallest column is asked for.
> - **One binary search over every cell** of a matrix that is only sorted both ways, not fully sorted.
> - **Restarting the second pointer** for every value when counting pairs.
> - **Overwriting a ring cell before reading it:** save one, then copy in reverse order of the movement.
> - **`[[0] * n] * n`** for a spiral grid: one row shared n times.
> - **Always adding 1** when joining two runs with a swap.
> - **Forgetting the string with no 0:** the answer is its length, not 0.
> - **Recomputing both maximums for every bar** in rain water: O(n²).

> [!model] A matrix sorted both ways is a hillside seen from above: it climbs to the right and climbs going down. Standing at the top-right corner, you can always tell whether to go down the slope or across it, and you never have to climb back. A ring rotation is musical chairs for four players: one stands up, the other three each move one seat clockwise, and the one standing sits in the free seat. Rain water is a bucket: it holds water only up to its lower side, and each bar's sides are the tallest bars to its left and right.

> [!say] "The rows and columns are both sorted, so I'll start at the top-right corner: if the value is bigger I drop that column, if it is smaller I drop that row. That is at most n + m steps and O(1) space. To get the smallest row I stop at the first match, and to get the smallest column I step left over equal values. If it were sorted row after row I would do one binary search instead. For counting I'd walk from the bottom-left and add a whole column part at a time."

## Key terms

- **Sorted both ways:** rows sorted left to right and columns sorted top to bottom.
- **Fully sorted matrix:** sorted both ways, and each row starts above the previous row's end; one sorted list in reading order.
- **Staircase walk (saddleback search):** a walk from the top-right or bottom-left corner that removes a row or a column with each comparison.
- **Ring (layer):** the cells at one distance from the edge of a square; n // 2 rings, plus a centre cell for odd n.
- **Four-cell cycle:** four cells of a ring that a quarter turn moves into one another's places.
- **Run:** consecutive equal values, such as a run of 1s.
- **Spare 1:** a 1 outside the two runs being joined, which a swap can move into the gap.
- **Prefix maximum / suffix maximum:** the largest value up to index i, and from index i to the end.
- **Two pointers:** two indexes that each move one way, for O(n + m) passes over sorted data.

## Interview questions

### What does "sorted both ways" promise, and what does it not promise? {basic}

Every row grows from left to right and every column grows from top to bottom. It does not promise that a row starts above the previous row's last value, so the cells in reading order need not be one sorted list: [[1, 4], [2, 5]] reads 1, 4, 2, 5. A single binary search over all cells needs that extra promise.

### Why does a staircase search start at the top-right corner, and what does it cost? {basic}

That cell is the largest in its row and the smallest in its column. If it is bigger than the target, its whole column below is bigger too: step left. If it is smaller, its whole row to the left is smaller too: step down. Each step drops a row or a column, so it costs at most n + m steps and O(1) space. The bottom-left corner works the same way, mirrored.

### How do you find the row with the most 1s when each row is 0s then 1s? {basic}

Keep one column pointer starting at the right edge. Go down the rows; in each, move the pointer left while the cell is 1 and record that row as the best. The pointer never moves right, so the whole walk is O(n + m). Because only strictly more 1s moves the pointer, ties keep the first row.

### How much rain water do bars hold, and in what time? {basic}

For each bar, the water is min(tallest bar to its left, tallest bar to its right) minus its own height, counting the bar itself in both. Carry a prefix maximum from the left and a suffix maximum from the right, one pass each, and add up: O(n) time and O(n) space. Two pointers bring the space down to O(1).

### Why can the staircase report the smallest row that holds the target? {tricky}

The walk leaves a row only when no cell of it can be the target: the cells to the left of the corner are too small, and the columns to its right were dropped earlier because a cell above them, and so every cell below it, was too big. So the first row where it meets the target is the smallest one. In that row it meets the rightmost copy, so it steps left over equal values for the smallest column.

### Why is "11011" worth 4 after a swap, and how does flipping one 0 change it? {tricky}

Joining the runs of 2 and 2 needs a 1 from somewhere else, but all four 1s are in those runs, so the moved 1 leaves a gap in one of them: the best is 4. The rule is "add 1 only if the joined length is less than the total number of 1s". Flipping a 0 creates a new 1, so there is no cap: "11011" becomes 5.

### Why does the two-pointer rain water method know a bar's water before seeing the whole array? {tricky}

Say h[l] < h[r], so the left pointer moves. Every bar the left pointer passed earlier was lower than the bar the right pointer stood on at that time, which is still to the right of l, and h[l] itself is lower than h[r]. So the tallest bar to the right of l is at least the left maximum, and the water at l is the left maximum minus h[l]: decided, whatever lies between the pointers. The right side is the mirror image.

### How do you rotate a square matrix in place so that each value moves only once? {tricky}

Ring by ring from the outside: for each k along the top side of a ring, the four cells top (first, first + k), right (first + k, last), bottom (last, last - k) and left (last - k, first) form a cycle. Save the top value, copy left into top, bottom into left, right into bottom, and the saved value into right. n // 2 rings, O(n²) time, O(1) space; check with four turns giving the original.

### A pricing service has a 2,000 × 2,000 rate card sorted by weight and distance, and gets 10,000 "how many options fit this budget?" questions a second. How? {scenario}

Each question is a staircase count from the bottom-left corner: at most 4,000 steps instead of 4 million cells, about 4 × 10⁷ steps a second in all, comfortably fast in a compiled language. If the card changes rarely and the budgets repeat, sort the 4 million prices once and answer each question with one binary search, O(log) per query; which is better depends on how often the card changes.

### A travel site must count the flight and hotel pairs within a traveller's budget, from 200,000 sorted flight prices and 200,000 sorted hotel prices. How? {scenario}

Never form the 4 × 10¹⁰ pairs. Walk the flights from cheapest up with a pointer into the hotels that only moves left while the pair is too dear, and add pointer + 1 for each flight: O(n + m). One binary search per flight is O(n log m) and also fine. Use 64-bit counts: the answer can reach 4 × 10¹⁰.

### A habit tracker wants the longest streak a user could have had by moving one rest day. How? {scenario}

Days are 1 (active) and 0 (rest). Moving a rest day to an active day is a swap, so for each 0 join the active run before it and the one after it, and add 1 only if another active day exists outside those runs. Two arrays carried from both ends give O(n). If the product instead lets the user "repair" one rest day, it is a flip: no cap, the longest window with at most one 0.

### A game board must turn a falling piece in a 4 × 4 box, a million times in a simulation. Which rotation do you use? {scenario}

Either in-place method is a few dozen moves; at this size the cheapest is often a lookup: precompute the four orientations of each piece once and switch between them by index. If the box must be turned, the ring method moves each cell once (12 + 4 cells in two rings), and transpose-plus-reverse is the easier one to get right; test that four turns return the original.

> [!cheat]
> - List the promises first: sorted, square, 0/1, fixed, many queries.
> - Range sums: prefix sums. Range updates: difference array. Best subarray: Kadane.
> - Both sides of each index: a prefix array and a suffix array.
> - Sorted both ways: start top-right (bigger: left, smaller: down); O(n + m).
> - Count at most x: from bottom-left, fits: add i + 1 and go right; else go up.
> - Fully sorted row after row: one binary search, O(log(n m)).
> - Row with most 1s: one pointer moving left only; ties keep the first row.
> - Pairs from two sorted lists: pointer on B only moves left; add j + 1.
> - Rotate in place: transpose + reverse rows, or four-cell ring cycles.
> - Spiral fill: turn right when off the grid or filled; n² ends near the centre.
> - Swap to join runs: + 1 only if a spare 1 exists; no 0 means the length.
> - Rain water: min(prefix max, suffix max) - height; two pointers for O(1) space.

**Further reading:** Wikipedia, "Young tableau", "Ulam spiral", "In-place matrix transposition", "Sort-merge join" and "Maximum subarray problem" · Python documentation, "bisect: array bisection algorithm" · NumPy documentation, "numpy.rot90" · Richard Barnes, Clarence Lehman and David Mulla, "Priority-Flood: an optimal depression-filling and watershed-labeling algorithm for digital elevation models" (Computers & Geosciences, 2014; arXiv 1511.04463) · Richard Bird, "Improving saddleback search: a lesson in algorithm design" (Mathematics of Program Construction, 2006).
