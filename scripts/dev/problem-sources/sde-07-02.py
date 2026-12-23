# Day 77. Build with scripts/dev/code-problem-builder.py.
PROBLEMS = [
    P(
        slug='unique-paths-in-a-grid',
        title='Unique Paths in a Grid',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/02-dynamic-programming-2/README.md',
        difficulty='intermediate',
        description='Count the paths from top-left to bottom-right of a grid with obstacles, moving right or down.',
        statement=r'''Write `grid_paths(grid)`. Count paths from top left to bottom right using only right and down moves. A 1 is blocked and a 0 is open. Include both endpoints. Return the exact count. Rectangular grid with 1 to 100 rows and columns.

**Examples**

```python
grid_paths([[0,0],[0,0]])  # 2
grid_paths([[0,1],[1,0]])  # 0
```''',
        starter=r'''def grid_paths(grid):
    ...''',
        tests=r'''assert grid_paths([[0,0],[0,0]]) == 2
assert grid_paths([[0,1],[1,0]]) == 0
assert grid_paths([[0]]) == 1
assert grid_paths([[1]]) == 0
assert grid_paths([[1,0],[0,0]]) == 0
assert grid_paths([[0,0],[0,1]]) == 0
assert grid_paths([[0,1,0]]) == 0
assert grid_paths([[0,0,0],[0,1,0],[0,0,0]]) == 2''',
        solution=r'''def grid_paths(grid):
    dp = [0]*len(grid[0])
    dp[0] = 1
    for row in grid:
        for j, wall in enumerate(row):
            if wall:
                dp[j] = 0
            elif j:
                dp[j] += dp[j-1]
    return dp[-1]''',
        hints=['Every arrival comes from above or left.', 'The old column value is the contribution from above.', 'Overwrite blocked cells with zero.'],
        explanation='Seed the start with one incoming route. In a left-to-right sweep dp[j] is still the count above and dp[j−1] already belongs to this row. A wall erases the incoming count. O(rc) additions and O(c) storage.',
    ),
    P(
        slug='min-sum-path-in-matrix',
        title='Min Sum Path in Matrix',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/02-dynamic-programming-2/README.md',
        difficulty='beginner',
        description='Find the minimum-sum path from top-left to bottom-right moving only right or down.',
        statement=r'''Write `route_cost(grid)`. Minimize the sum on a top-left to bottom-right route using right and down moves. Include both endpoints. Rectangular grid with 1 to 300 rows and columns and signed integer entries of magnitude at most 1000000.

**Examples**

```python
route_cost([[1,3],[1,1]])  # 3
route_cost([[5,-2,1]])  # 4
```''',
        starter=r'''def route_cost(grid):
    ...''',
        tests=r'''assert route_cost([[1,3],[1,1]]) == 3
assert route_cost([[5,-2,1]]) == 4
assert route_cost([[-7]]) == -7
assert route_cost([[4],[5],[1]]) == 10
assert route_cost([[1,2,3],[4,-5,2]]) == 0
assert route_cost([[1,2,100],[4,100,1],[1,1,1]]) == 8
assert route_cost([[0,0],[0,0]]) == 0''',
        solution=r'''def route_cost(grid):
    from math import inf
    dp = [inf]*len(grid[0])
    dp[0] = 0
    for row in grid:
        left = inf
        for j, cost in enumerate(row):
            left = dp[j] = cost + min(dp[j], left)
    return dp[-1]''',
        hints=['Use the cheapest cost ending at each cell.', 'Missing neighbors are unreachable.', 'Seed only one incoming edge with zero.'],
        explanation='Any optimal route enters from a cheaper reachable predecessor, since a more expensive prefix can be exchanged without changing the suffix. Signed costs are safe because every move advances. O(rc) time and O(c) memory.',
    ),
    P(
        slug='dungeon-princess',
        title='Dungeon Princess',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/02-dynamic-programming-2/README.md',
        difficulty='intermediate',
        description='Find the minimum initial health for a knight to reach the princess through a grid of positive and negative cells.',
        statement=r'''Write `initial_health(grid)`. Enter the top-left room with a positive integer health. Add each room’s signed value upon entry, including start and goal. Health must always remain at least 1. Move right or down. Return the minimum initial health. Rectangular grid, 1 to 300 rows and columns. Values are integers in [-10000,10000].

**Examples**

```python
initial_health([[-2,3],[-5,-1]])  # 3
initial_health([[-5]])  # 6
```''',
        starter=r'''def initial_health(grid):
    ...''',
        tests=r'''assert initial_health([[-2,3],[-5,-1]]) == 3
assert initial_health([[-5]]) == 6
assert initial_health([[0]]) == 1
assert initial_health([[6]]) == 1
assert initial_health([[4,-9]]) == 6
assert initial_health([[-2,-3,3],[-5,-10,1],[10,30,-5]]) == 7
assert initial_health([[-8],[10],[-8]]) == 9''',
        solution=r'''def initial_health(grid):
    from math import inf
    n = len(grid[0])
    need = [inf]*(n+1)
    need[n-1] = 1
    for row in reversed(grid):
        for j in range(n-1, -1, -1):
            need[j] = max(1, min(need[j], need[j+1]) - row[j])
    return need[0]''',
        hints=['Ask what health is required before entering a cell.', 'Solve from the exit backwards.', 'Even a healing room requires a living visitor.'],
        explanation='Choose the cheaper exit requirement, subtract this room’s effect and clamp to one. An imaginary exit beyond the last cell needs one health. Sweep bottom-up and right-to-left. O(rc) time and O(c) storage.',
    ),
    P(
        slug='min-sum-path-in-triangle',
        title='Min Sum Path in Triangle',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/02-dynamic-programming-2/README.md',
        difficulty='intermediate',
        description='Find the minimum path sum from the top to the bottom of a triangle.',
        statement=r'''Write `triangle_cost(rows)`. Start at the top of a triangle. From column j move to j or j+1 in the next row. Return the minimum sum through the last row. Row i has i+1 signed integers with magnitude at most 100000. There are 1 to 500 rows.

**Examples**

```python
triangle_cost([[2],[3,4],[6,5,7]])  # 10
triangle_cost([[4]])  # 4
```''',
        starter=r'''def triangle_cost(rows):
    ...''',
        tests=r'''assert triangle_cost([[2],[3,4],[6,5,7]]) == 10
assert triangle_cost([[4]]) == 4
assert triangle_cost([[-2],[1,-3]]) == -5
assert triangle_cost([[1],[2,3],[9,9,-8]]) == -4
assert triangle_cost([[0],[0,0]]) == 0
assert triangle_cost([[2],[3,4],[6,5,7],[4,1,8,3]]) == 11
assert triangle_cost([[1],[9,1],[1,8,7]]) == 9''',
        solution=r'''def triangle_cost(rows):
    best = rows[-1][:]
    for i in range(len(rows)-2, -1, -1):
        for j, x in enumerate(rows[i]):
            best[j] = x + min(best[j], best[j+1])
    return best[0]''',
        hints=['The last row needs no decision.', 'Use the cheaper of the two children.', 'Update from left to right to preserve the next child.'],
        explanation='A value in the working row is a minimum suffix cost. Before column j is overwritten, both child entries still belong to the row below. O(r²) time and O(r) auxiliary space.',
    ),
    P(
        slug='max-rectangle-in-binary-matrix',
        title='Max Rectangle in Binary Matrix',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/02-dynamic-programming-2/README.md',
        difficulty='intermediate',
        description='Find the area of the largest rectangle of 1s in a binary matrix.',
        statement=r'''Write `ones_area(grid)`. Return the largest area of a rectangle filled entirely with 1s. Sides follow rows and columns. Return 0 if there are no ones. Rectangular binary matrix, 1 to 300 rows and columns.

**Examples**

```python
ones_area([[1,1,0],[1,1,1]])  # 4
ones_area([[0]])  # 0
```''',
        starter=r'''def ones_area(grid):
    ...''',
        tests=r'''assert ones_area([[1,1,0],[1,1,1]]) == 4
assert ones_area([[0]]) == 0
assert ones_area([[1]]) == 1
assert ones_area([[1,1,1,1]]) == 4
assert ones_area([[1],[0],[1]]) == 1
assert ones_area([[1,0,1],[1,1,1],[1,1,1]]) == 6
assert ones_area([[1,0,0],[0,1,0],[0,0,1]]) == 1''',
        solution=r'''def ones_area(grid):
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
    return best''',
        hints=['Fix the bottom row of the rectangle.', 'Maintain consecutive heights per column.', 'Pop taller bars when a shorter right boundary appears.'],
        explanation='Every rectangle ends at some row. Heights count runs of ones ending there. A stack of increasing heights records the earliest valid left edge. A zero sentinel closes unfinished bars. Each bar enters and leaves at most once per row. O(rc) time and O(c) space.',
    ),
    P(
        slug='minimum-falling-path-sum-ii',
        title='Minimum Falling Path Sum II',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/02-dynamic-programming-2/README.md',
        difficulty='intermediate',
        description='Find the minimum falling path sum where consecutive rows cannot use the same column.',
        statement=r'''Write `falling_cost(grid)`. Pick one entry per row, with different column indices in consecutive rows. Return the smallest possible sum. A single row can have one column. Otherwise the rectangular grid has 2 to 300 columns and up to 300 rows. Entries are integers in [-10000,10000].

**Examples**

```python
falling_cost([[1,2],[1,8]])  # 3
falling_cost([[7]])  # 7
```''',
        starter=r'''def falling_cost(grid):
    ...''',
        tests=r'''assert falling_cost([[1,2],[1,8]]) == 3
assert falling_cost([[7]]) == 7
assert falling_cost([[1,1,4],[0,5,9]]) == 1
assert falling_cost([[1,2,3],[4,5,6],[7,8,9]]) == 13
assert falling_cost([[-1,-9],[0,-4]]) == -9
assert falling_cost([[2,1,0]]) == 0
assert falling_cost([[8,1],[3,9],[0,-1]]) == 3''',
        solution=r'''def falling_cost(grid):
    from heapq import nsmallest
    prev = grid[0]
    for i in range(1, len(grid)):
        (first, idx), (second, _) = nsmallest(2, ((v,j) for j,v in enumerate(prev)))
        prev = [x + (second if j == idx else first) for j,x in enumerate(grid[i])]
    return min(prev)''',
        hints=['Track costs by last column.', 'Only the cheapest column is forbidden to itself.', 'The second minimum may tie the first at another index.'],
        explanation='For each column choose the previous minimum unless its index matches. The two smallest entries by position suffice even when their values coincide. Keeping two via nsmallest is linear per row. O(rc) time and O(c) space.',
    ),
]
