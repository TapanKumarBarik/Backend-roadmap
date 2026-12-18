# Hashing 2
*keys that are a row and a column, a pair of heights, a direction in lowest terms, and a random fingerprint of a run*

> [!oneline] A key can be the row or column of a point, a pair of heights, a direction in lowest terms or a random fingerprint of a run. A point is the corner of (points in its row - 1) x (points in its column - 1) right triangles; k columns that share a pair of heights make k x (k - 1) / 2 rectangles; the points of one line share a direction from any point on it, written with the gcd and one sign so that it needs no decimals; and two runs have the same numbers when their random weights add up to the same total, which a plain sum of the values cannot tell. A key made of floating-point numbers can merge different things.

## Count Right Triangles: the row and the column of a corner

The task: a list of different points (x, y). Count the right triangles that three points make with two sides parallel to the axes: one point is the corner, one of the other two is in its row (same y) and the other in its column (same x).

The slow way looks at every three points: n (n - 1) (n - 2) / 6 triples, 166,661,666,700,000 for 100,000 points.

```pseudo
function triangles_slow(points)                 // n * (n - 1) * (n - 2) / 6 looks
    count = 0
    for each set of three points a, b, c
        if one of them is a corner of the other two
            count = count + 1
    return count
```

A triangle has exactly one corner, and the corner decides everything: the other two points are any point in its row and any point in its column. Count the points of every row (keyed by y) and every column (keyed by x). A point is the corner of (row count - 1) x (column count - 1) triangles, because the corner itself is in its row and column. Nothing is counted twice: it is a product, since the two neighbours are chosen independently.

```pseudo
function triangles(points)                      // two passes
    in_row = empty table
    in_col = empty table
    for each (x, y) in points
        in_row[y] = in_row[y] + 1
        in_col[x] = in_col[x] + 1
    total = 0
    for each (x, y) in points
        total = total + (in_row[y] - 1) * (in_col[x] - 1)
    return total
```

> [!worked] (1, 1), (1, 4), (5, 1), (5, 4), (3, 3)
> Rows: y = 1 has two points, y = 4 has two, y = 3 has one. Columns: x = 1 has two, x = 5 has two, x = 3 has one. Each of the four rectangle corners adds 1 x 1 = 1; the point (3, 3) adds 0 x 0 = 0. Total 4.

> [!mistakes]
> - Forgetting to take the corner out of its own row and column.
> - Adding the two counts instead of multiplying.
> - Keying the rows by x.

## Count Rectangles: a pair of heights as the key

The task: the same points; count the rectangles with sides parallel to the axes that four of the points make.

The slow way looks at every four points: 41,417,124,750 sets for 1,000 points. Taking every pair of points as a diagonal and looking for the other two corners in a set costs every pair (499,500 for 1,000 points), and each rectangle is found twice.

```pseudo
function rectangles_diagonals(points)           // n * (n - 1) / 2 pairs
    have = set of points
    found = 0
    for each pair of points (x1, y1), (x2, y2) with x1 != x2 and y1 != y2
        if (x1, y2) is in have and (x2, y1) is in have
            found = found + 1
    return found / 2
```

By column instead: two corners in one column are a pair of heights (y1, y2). A rectangle is two different columns that both have the same pair. For every pair of heights in a column, sorted so that it is written one way, count how many columns have it. When a pair has been seen in k columns it makes k x (k - 1) / 2 rectangles; adding the number of columns that had it before the new one counts that as you go.

```pseudo
function rectangles(points)                     // sum of c * c over the columns
    column = table from x to the list of its y values
    seen = empty table
    total = 0
    for each list ys in column
        sort ys
        for each pair a < b of places in ys
            key = (ys[a], ys[b])
            total = total + seen[key]            // columns that had the pair before
            seen[key] = seen[key] + 1
    return total
```

> [!worked] 1,000 points in 5 columns of the same 200 heights
> Every column has C(200, 2) = 19,900 pairs, all the same keys, so the table has 19,900 keys, each seen in 5 columns: 10 rectangles per key, 199,000 in all, with 99,500 pairs looked at. For 500 columns of two points, the table has one key seen 500 times: 124,750 rectangles, 500 pairs looked at.

> [!mistakes]
> - Not sorting the heights of a column: (3, 1) and (1, 3) would be two keys.
> - Adding after the increase: one too many for each pair.
> - Forgetting to divide by 2 in the diagonal version.

## Points on same line: a direction in lowest terms

The task: a list of different points; return the most points that lie on one straight line.

The slow way takes every pair of points and counts the points on the line through them with the cross product (dx * ey = dy * ex, whole numbers): n (n - 1) / 2 pairs against n points, about 62 million looks for 500 points.

```pseudo
function line_slow(points)                      // n * (n - 1) / 2 * n looks
    best = 2
    for each pair of points a, b
        on = number of points q with (b - a) x (q - a) = 0
        best = max(best, on)
    return best
```

Fix a point. Every other point on a line through it lies in the same direction from it, so the direction is the key and a table counts the points: the best line through the fixed point has one more point than the biggest count. A decimal slope dy / dx is not safe: two different slopes can round to one decimal (94911150 / 94911151 and 94911151 / 94911152 do), and a vertical line has no slope. Write the direction as whole numbers: divide dx and dy by their gcd, and turn the direction round when dx < 0 or when dx = 0 and dy < 0, so that the two sides of the fixed point give one key.

```pseudo
function max_on_line(points)                    // n * (n - 1) / 2 look-ups
    if n < 3: return n
    best = 2
    for i = 0 to n - 1
        count = empty table
        for j = i + 1 to n - 1
            dx = x[j] - x[i]
            dy = y[j] - y[i]
            g = gcd(abs(dx), abs(dy))
            dx = dx / g
            dy = dy / g
            if dx < 0 or (dx = 0 and dy < 0): dx = -dx, dy = -dy
            count[(dx, dy)] = count[(dx, dy)] + 1
            best = max(best, count[(dx, dy)] + 1)
    return best
```

> [!worked] (1, 1), (2, 2), (3, 3), (4, 1), (2, 3), (5, 5)
> From (1, 1): the steps to the others are (1, 1), (2, 2), (3, 0), (1, 2), (4, 4), which in lowest terms are (1, 1), (1, 1), (1, 0), (1, 2), (1, 1): the direction (1, 1) is seen 3 times, so 4 points are on that line. The best overall is 4.

> [!mistakes]
> - A decimal slope as the key.
> - Not turning the direction round: one line becomes two keys.
> - Dividing by dx = 0 for a vertical line.
> - A cross product past 2^53 in a language with floating-point integers: use big integers.

## Compare Sorted Subarrays: a fingerprint of a run

The task: a list and queries (l1, r1, l2, r2). Are the two runs equal when sorted: do they have the same numbers, as often each?

The slow way sorts both runs for every query: up to 20,000,000,000 steps for 100,000 queries about runs of 100,000 numbers. The sum of the values is not enough: [1, 4] and [2, 3] have the same length and the same sum. Give every value its own random weight, the same weight every time that value appears, and add the weights of a run with prefix sums. Equal runs add the same weights. Different runs have different totals unless the random weights agree by chance, which with big weights is very unlikely; two tables of weights make it smaller still.

```pseudo
function compare_sorted(nums, queries)          // n + q
    weight = empty table from a value to a random big number
    prefix = [0]
    for each v in nums
        if v is not in weight: weight[v] = a random big number
        append prefix.last + weight[v] to prefix
    for each query (l1, r1, l2, r2)
        if the lengths differ: answer 0
        else if prefix[r1 + 1] - prefix[l1] = prefix[r2 + 1] - prefix[l2]: answer 1
        else answer 0
```

> [!worked] [3, 1, 2, 2, 1, 3, 4, 4], runs 0..2 and 3..5
> Both runs contain one 1, one 2 and one 3, so both add w1 + w2 + w3 and the answer is 1. Runs 0..1 and 2..3 add w3 + w1 and w2 + w2, which are different unless the weights agree by chance: answer 0.

> [!mistakes]
> - The values as the weights, or the plain sum.
> - A new random weight every time a value appears.
> - Believing a hash can never be wrong: for an exact answer keep prefix counts per value.

## Which tool?

| The problem says | The key | The table stores |
|---|---|---|
| count shapes with a corner on a grid | the row and the column of a point | how many points are in each |
| count rectangles with sides on the axes | the pair of heights in a column | how many columns have the pair |
| the most points on one line | the direction from a fixed point, in lowest terms | how many points have it |
| are two runs the same when sorted | a random weight for every value | the weights; prefix sums |
| a line, a slope or a ratio | a fraction in lowest terms, not a decimal | a count |
| the answer must always be right | exact counts, not a hash of them | a count per value |

## A recipe

1. **Write the slow way and count its looks.**
2. **Say what part decides the answer:** the corner, the pair of heights, the direction, the contents of a run.
3. **Make that part the key,** and make sure equal things get equal keys.
4. **Make sure different things get different keys:** whole numbers, not decimals.
5. **For a hash that can be wrong,** say how likely a clash is.
6. **Check against the slow way** on many small random inputs, and on one input with big numbers.

```mermaid
flowchart TD
  Q["Many triples, fours or<br>runs to compare"] --> W{"What decides<br>the answer?"}
  W -->|"a corner of a shape"| C["Counts of the row<br>and the column"]
  W -->|"a pair shared by groups"| P["Key: the pair, sorted<br>Stores: a count"]
  W -->|"points on a line"| D["Key: the direction in<br>lowest terms, one sign"]
  W -->|"the contents of a run"| F["Random weights,<br>prefix sums"]
  C --> K["Do equal things get one key,<br>and different things two?"]
  P --> K
  D --> K
  F --> K
```
Figure: Choosing the key for a geometry or run problem.

> [!model] Twelve chess pieces stand on a board, and a triangle is three pieces where one has a friend in its row and another in its column. Looking at every three pieces is 220 triples. Counting the pieces in each row and column is one pass: a piece with three others in its row and two in its column is the corner of 6 triangles, and no triangle has two corners, so adding over all pieces counts each triangle once.

> [!say] "I ask what part of the input decides the answer and make it the key. For a right triangle with legs on the axes that is the corner, so I count the points of every row and column and multiply at each point. For rectangles it is a pair of heights shared by two columns. For a line it is the direction from a fixed point, written as whole numbers in lowest terms with one sign, never a decimal. For runs that are equal when sorted I give every value a random weight and use prefix sums, and I say that this can be wrong with a tiny probability and what an exact version would cost. I check against the slow version on small inputs and on one input with big numbers."

## Key terms

- **Corner (of a right triangle):** the point where the two perpendicular sides meet.
- **Pair of heights:** the two y values of two points in one column, written in sorted order as a key.
- **Direction:** the step from one point to another, (dx, dy), which for a line through a fixed point is the same for every point on it once it is in lowest terms and one sign.
- **Lowest terms:** a fraction or a direction divided by the gcd of its parts.
- **Cross product (of two steps):** dx * ey - dy * ex, which is 0 when the two steps are on one line.
- **Fingerprint:** a number that is the same for equal contents and, with a very high probability, different for different contents.
- **Random weight:** a big random number given to each value, so that sums of weights tell runs apart.
- **Collision:** two different things that get the same key or the same fingerprint.

## Interview questions

### Count the right triangles in a set of points on a grid. {basic}

The corner has one other point in its row and one in its column. Count the points in every row and every column in two hash maps, and for each point add (row count - 1) x (column count - 1). O(n), where trying every three points is O(n^3).

### Count the rectangles with sides parallel to the axes. {tricky}

Group the points by x. For every pair of y values in a column (sorted) count in a hash map how many columns have the pair; k columns with a pair make k x (k - 1) / 2 rectangles. O(sum of c^2 over the columns), at most O(n^2). The other way takes every pair as a diagonal and looks for the other two corners in a set.

### Find the maximum number of points on one line. {tricky}

Fix a point and put the direction to each later point in a hash map. Write the direction as (dx, dy) divided by the gcd with a fixed sign, so that equal lines give equal keys and nothing is a decimal. The best through the point is the biggest count plus one. O(n^2) time with the gcd, O(n) memory.

### Why not use dy / dx as the key? {tricky}

A floating-point division rounds, and two different slopes close to each other can give the same number, so points that are not on a line are put together. A pair of whole numbers in lowest terms is exact. It also avoids dividing by zero for a vertical line.

### Check whether two subarrays are equal after sorting, for many queries. {scenario}

Give each distinct value a random 64-bit weight and take prefix sums of the weights. Two subarrays with the same elements have the same total, and different ones differ with a very high probability. Each query is O(1) after an O(n) setup. A plain sum is not enough (1 + 4 = 2 + 3). The answer can be wrong with a tiny probability; for an exact answer keep prefix counts per value, at a cost in memory.

> [!cheat]
> - Right triangles on a grid: (row count - 1) x (column count - 1) at every point.
> - Rectangles: a pair of heights shared by k columns makes k x (k - 1) / 2; or the diagonals, divided by 2.
> - Points on a line: fix a point; the direction in lowest terms with one sign is the key; best = biggest count + 1.
> - Never a decimal slope; a vertical line is (0, 1).
> - Same when sorted: random weights per value, prefix sums, O(1) per query.
> - A hash can be wrong: say how likely, and what the exact version costs.

**Further reading:** Wikipedia, "Cross product" · Wikipedia, "Floating-point arithmetic"
