# Dynamic Programming 2

<!-- hero: matrices -->
**Track 07: Advanced DSA 4 · Lecture 74 of 182 · Day 77** · Prerequisites: [Dynamic Programming 1](../01-dynamic-programming-1/README.md) (lecture 73): a state, a table, and the slow recursion it replaces; [Stacks 2](../../05-advanced-dsa-2/13-stacks-2/README.md): the increasing stack used in the last problem

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/07-advanced-dsa-4/02-dynamic-programming-2.pdf) (9 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Draw the incoming moves before writing a formula:** a tile is reached from above or from the left. The direct walker makes **272,271 calls** on a 10 by 10 floor that has 100 tiles, and a 100 by 100 floor takes **10,000 additions**.
> 2. **Count paths by addition and minimize costs over reachable neighbours:** always stepping to the cheaper neighbour costs **105** where the best route costs **8**. Trying every route is right but makes 184,755 calls for 10 by 10.
> 3. **A wall overwrites an old route count with zero:** the 3 by 3 floor with a wall in the middle has **2** routes instead of 6, and a blocked start has 0.
> 4. **Solve minimum entry health in reverse, and keep two minima:** the dungeon needs **7** although its best route nets +28. Excluding the previous column by scanning takes **26,910,000** looks on 300 by 300, and two kept minima take **180,000**.
> 5. **A histogram turns rectangles into a row scan:** a 1000 by 1000 image has **250,500,250,000** rectangles, and the scan touches **1,000,000** cells. Every table here was checked against the slow way: **0 wrong**.

## Roadmap

A warehouse robot starts in the northwest corner and moves east or south. Dispatch asks how many routes avoid a broken tile. Finance asks for the cheapest route. A battery engineer asks how much charge is needed before departure. The map is the same. The meaning of a cell changes three times.

After this lecture you will be able to:

- read a grid problem as "which moves can arrive here", and fill the table in an order that respects them
- count routes with a wall, and keep one row of the table instead of the whole grid
- minimize a route cost, and say why a cheaper-neighbour rule fails
- work backward from the exit when the need depends on the future (the dungeon)
- keep the lowest two values with their columns to exclude one column, and turn rows of ones into histograms

> [!key] A grid tells you which moves are legal. The question tells you whether to add counts, minimize costs or work backward from a required reserve.

## Route around a wall

### By hand

A three-by-three floor has a wall in the middle. How many routes reach the opposite corner?

<details><summary>Reveal the reasoning</summary>

Two. Follow the top and right edges, or the left and bottom edges. Every other route passes through the wall.

</details>

### Step 1: the slow way

A recursive walker branches right and down until it reaches the exit. Different routes reach the same junction and then repeat the same work.

````carousel

```python
calls = 0


def routes_slow(grid, r=0, c=0):
    # a walker that branches right and down until it reaches the exit
    global calls
    calls += 1
    if r == len(grid) or c == len(grid[0]) or grid[r][c]:
        return 0
    if (r, c) == (len(grid) - 1, len(grid[0]) - 1):
        return 1
    return routes_slow(grid, r + 1, c) + routes_slow(grid, r, c + 1)


walled = [[0, 0, 0], [0, 1, 0], [0, 0, 0]]
print(routes_slow(walled), "routes around the wall,", calls, "calls")
for n in (3, 6, 10):
    calls = 0
    ways = routes_slow([[0] * n for _ in range(n)])
    print(n, "by", n, "open:", ways, "routes,", calls, "calls")
```

```text
2 routes around the wall, 15 calls
3 by 3 open: 6 routes, 27 calls
6 by 6 open: 252 routes, 1343 calls
10 by 10 open: 48620 routes, 272271 calls
```

<!-- slide -->

```javascript
let calls = 0;

function routesSlow(grid, r = 0, c = 0) {
  // a walker that branches right and down until it reaches the exit
  calls++;
  if (r === grid.length || c === grid[0].length || grid[r][c]) return 0;
  if (r === grid.length - 1 && c === grid[0].length - 1) return 1;
  return routesSlow(grid, r + 1, c) + routesSlow(grid, r, c + 1);
}

const walled = [[0, 0, 0], [0, 1, 0], [0, 0, 0]];
console.log(routesSlow(walled), "routes around the wall,", calls, "calls");
for (const n of [3, 6, 10]) {
  calls = 0;
  const open = Array.from({ length: n }, () => Array(n).fill(0));
  const ways = routesSlow(open);
  console.log(n, "by", n, "open:", ways, "routes,", calls, "calls");
}
```

```text
2 routes around the wall, 15 calls
3 by 3 open: 6 routes, 27 calls
6 by 6 open: 252 routes, 1343 calls
10 by 10 open: 48620 routes, 272271 calls
```

````

The calls multiply with the size of the floor: 272,271 calls for a 10 by 10 floor, which has only 100 tiles.

### Step 2: add legal arrivals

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
def routes_slow(grid, r=0, c=0):
    # the reference: a walker that branches right and down
    if r == len(grid) or c == len(grid[0]) or grid[r][c]:
        return 0
    if (r, c) == (len(grid) - 1, len(grid[0]) - 1):
        return 1
    return routes_slow(grid, r + 1, c) + routes_slow(grid, r, c + 1)


def grid_paths(grid):
    dp = [0] * len(grid[0])
    dp[0] = 1                       # one route arrives before the start
    for row in grid:
        for j, wall in enumerate(row):
            if wall:
                dp[j] = 0           # a wall erases the old count
            elif j:
                dp[j] += dp[j - 1]  # above (kept in dp[j]) plus left
    return dp[-1]


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(grid_paths([[0, 0, 0], [0, 1, 0], [0, 0, 0]]))
wrong = 0
for _ in range(300):
    m, n = 1 + rnd(5), 1 + rnd(5)
    grid = [[1 if rnd(4) == 0 else 0 for _ in range(n)] for _ in range(m)]
    wrong += grid_paths(grid) != routes_slow(grid)
print("300 random floors: wrong on", wrong)
n = 100
big = grid_paths([[0] * n for _ in range(n)])
print(n, "by", n, ":", big.bit_length(), "bits after", n * n, "additions")
```

```text
2
300 random floors: wrong on 0
100 by 100 : 194 bits after 10000 additions
```

<!-- slide -->

```javascript
function routesSlow(grid, r = 0, c = 0) {
  // the reference: a walker that branches right and down
  if (r === grid.length || c === grid[0].length || grid[r][c]) return 0;
  if (r === grid.length - 1 && c === grid[0].length - 1) return 1;
  return routesSlow(grid, r + 1, c) + routesSlow(grid, r, c + 1);
}

function gridPaths(grid) {
  const dp = Array(grid[0].length).fill(0n);
  dp[0] = 1n;                       // one route arrives before the start
  for (const row of grid) {
    for (let j = 0; j < row.length; j++) {
      if (row[j]) dp[j] = 0n;       // a wall erases the old count
      else if (j) dp[j] += dp[j - 1];   // above (kept in dp[j]) plus left
    }
  }
  return dp[dp.length - 1];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(String(gridPaths([[0, 0, 0], [0, 1, 0], [0, 0, 0]])));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const m = 1 + rnd(5), n = 1 + rnd(5);
  const grid = [];
  for (let r = 0; r < m; r++) {
    const row = [];
    for (let c = 0; c < n; c++) row.push(rnd(4) === 0 ? 1 : 0);
    grid.push(row);
  }
  if (gridPaths(grid) !== BigInt(routesSlow(grid))) wrong++;
}
console.log("300 random floors: wrong on", wrong);
const n = 100;
const open = Array.from({ length: n }, () => Array(n).fill(0));
const big = gridPaths(open);
console.log(n, "by", n, ":", big.toString(2).length, "bits after", n * n,
  "additions");
```

```text
2
300 random floors: wrong on 0
100 by 100 : 194 bits after 10000 additions
```

````

[Solve Unique Paths in a Grid in the Practice Center](/practice/code/unique-paths-in-a-grid/)

## Pay for a whole route

### By hand

In rows [1,2,100], [4,100,1], [1,1,1], does taking the cheaper first move lead to the cheapest route?

<details><summary>Reveal the reasoning</summary>

No. Turning right to 2 forces a later 100. Moving down to 4 allows the path 1,4,1,1,1 for a cost of eight.

</details>

### Step 1: the slow way

Walking toward the cheaper neighbor ignores the suffix. Trying every complete route avoids that mistake but repeats common prefixes.

````carousel

```python
calls = 0


def cheapest_slow(grid, r=0, c=0):
    # try every complete route and keep the cheapest
    global calls
    calls += 1
    m, n = len(grid), len(grid[0])
    if r == m - 1 and c == n - 1:
        return grid[r][c]
    options = []
    if r + 1 < m:
        options.append(cheapest_slow(grid, r + 1, c))
    if c + 1 < n:
        options.append(cheapest_slow(grid, r, c + 1))
    return grid[r][c] + min(options)


def cheaper_neighbour(grid):
    # the tempting rule: always step to the cheaper neighbour
    r = c = 0
    total = grid[0][0]
    while (r, c) != (len(grid) - 1, len(grid[0]) - 1):
        down = grid[r + 1][c] if r + 1 < len(grid) else None
        right = grid[r][c + 1] if c + 1 < len(grid[0]) else None
        if right is None or (down is not None and down <= right):
            r += 1
        else:
            c += 1
        total += grid[r][c]
    return total


rows = [[1, 2, 100], [4, 100, 1], [1, 1, 1]]
print("cheapest", cheapest_slow(rows), "after", calls, "calls; cheaper",
      "neighbour gives", cheaper_neighbour(rows))
for n in (6, 10):
    calls = 0
    cheapest_slow([[1] * n for _ in range(n)])
    print(n, "by", n, ":", calls, "calls")
```

```text
cheapest 8 after 19 calls; cheaper neighbour gives 105
6 by 6 : 923 calls
10 by 10 : 184755 calls
```

<!-- slide -->

```javascript
let calls = 0;

function cheapestSlow(grid, r = 0, c = 0) {
  // try every complete route and keep the cheapest
  calls++;
  const m = grid.length, n = grid[0].length;
  if (r === m - 1 && c === n - 1) return grid[r][c];
  const options = [];
  if (r + 1 < m) options.push(cheapestSlow(grid, r + 1, c));
  if (c + 1 < n) options.push(cheapestSlow(grid, r, c + 1));
  return grid[r][c] + Math.min(...options);
}

function cheaperNeighbour(grid) {
  // the tempting rule: always step to the cheaper neighbour
  let r = 0, c = 0, total = grid[0][0];
  while (r !== grid.length - 1 || c !== grid[0].length - 1) {
    const down = r + 1 < grid.length ? grid[r + 1][c] : null;
    const right = c + 1 < grid[0].length ? grid[r][c + 1] : null;
    if (right === null || (down !== null && down <= right)) r++;
    else c++;
    total += grid[r][c];
  }
  return total;
}

const rows = [[1, 2, 100], [4, 100, 1], [1, 1, 1]];
const best = cheapestSlow(rows);
console.log("cheapest", best, "after", calls, "calls; cheaper",
  "neighbour gives", cheaperNeighbour(rows));
for (const n of [6, 10]) {
  calls = 0;
  cheapestSlow(Array.from({ length: n }, () => Array(n).fill(1)));
  console.log(n, "by", n, ":", calls, "calls");
}
```

```text
cheapest 8 after 19 calls; cheaper neighbour gives 105
6 by 6 : 923 calls
10 by 10 : 184755 calls
```

````

The cheaper-neighbour rule gives 105 where the best route costs 8. Trying every route is right but repeats work: 184,755 calls for a 10 by 10 grid.

### Step 2: minimize the arrival cost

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
from math import inf


def cheapest_slow(grid, r=0, c=0):
    # the reference: every complete route
    m, n = len(grid), len(grid[0])
    if r == m - 1 and c == n - 1:
        return grid[r][c]
    options = []
    if r + 1 < m:
        options.append(cheapest_slow(grid, r + 1, c))
    if c + 1 < n:
        options.append(cheapest_slow(grid, r, c + 1))
    return grid[r][c] + min(options)


def route_cost(grid):
    dp = [inf] * len(grid[0])
    dp[0] = 0                       # one free imaginary start
    for row in grid:
        left = inf
        for j, cost in enumerate(row):
            # the cheaper of above (dp[j]) and left, plus this cell
            left = dp[j] = cost + min(dp[j], left)
    return dp[-1]


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(route_cost([[1, 2, 100], [4, 100, 1], [1, 1, 1]]))
wrong = 0
for _ in range(300):
    m, n = 1 + rnd(5), 1 + rnd(5)
    grid = [[rnd(20) - 5 for _ in range(n)] for _ in range(m)]
    wrong += route_cost(grid) != cheapest_slow(grid)
print("300 random cost grids with negatives: wrong on", wrong)
n = 1000
print(n, "by", n, ":", n * n, "cells, one row of", n, "saved")
```

```text
8
300 random cost grids with negatives: wrong on 0
1000 by 1000 : 1000000 cells, one row of 1000 saved
```

<!-- slide -->

```javascript
function cheapestSlow(grid, r = 0, c = 0) {
  // the reference: every complete route
  const m = grid.length, n = grid[0].length;
  if (r === m - 1 && c === n - 1) return grid[r][c];
  const options = [];
  if (r + 1 < m) options.push(cheapestSlow(grid, r + 1, c));
  if (c + 1 < n) options.push(cheapestSlow(grid, r, c + 1));
  return grid[r][c] + Math.min(...options);
}

function routeCost(grid) {
  const dp = Array(grid[0].length).fill(Infinity);
  dp[0] = 0;                        // one free imaginary start
  for (const row of grid) {
    let left = Infinity;
    for (let j = 0; j < row.length; j++) {
      // the cheaper of above (dp[j]) and left, plus this cell
      left = row[j] + Math.min(dp[j], left);
      dp[j] = left;
    }
  }
  return dp[dp.length - 1];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(routeCost([[1, 2, 100], [4, 100, 1], [1, 1, 1]]));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const m = 1 + rnd(5), n = 1 + rnd(5);
  const grid = [];
  for (let r = 0; r < m; r++) {
    const row = [];
    for (let c = 0; c < n; c++) row.push(rnd(20) - 5);
    grid.push(row);
  }
  if (routeCost(grid) !== cheapestSlow(grid)) wrong++;
}
console.log("300 random cost grids with negatives: wrong on", wrong);
const n = 1000;
console.log(n, "by", n, ":", n * n, "cells, one row of", n, "saved");
```

```text
8
300 random cost grids with negatives: wrong on 0
1000 by 1000 : 1000000 cells, one row of 1000 saved
```

````

[Solve Min Sum Path in Matrix in the Practice Center](/practice/code/min-sum-path-in-matrix/)

## Work backward from survival

### By hand

A route changes health by −8, +10, −8. Is seven starting health enough because the net loss is only six?

<details><summary>Reveal the reasoning</summary>

No. The first room kills you. Starting at nine produces 1,11,3 and keeps health positive throughout.

</details>

### Step 1: the slow way

Keeping only the largest total gain to a cell forgets how low health fell earlier. Checking just the final balance misses a fatal prefix.

````carousel

```python
def routes(grid):
    # every right-and-down route, as the list of room effects on it
    m, n = len(grid), len(grid[0])
    out = []

    def walk(r, c, path):
        path = path + [grid[r][c]]
        if (r, c) == (m - 1, n - 1):
            out.append(path)
            return
        if r + 1 < m:
            walk(r + 1, c, path)
        if c + 1 < n:
            walk(r, c + 1, path)

    walk(0, 0, [])
    return out


def survives(path, health):
    # health must stay positive after every room
    for effect in path:
        health += effect
        if health <= 0:
            return False
    return True


def health_slow(grid):
    # try each start health 1, 2, 3 ... on every route
    all_routes = routes(grid)
    health = 1
    while not any(survives(p, health) for p in all_routes):
        health += 1
    return health, len(all_routes)


grid = [[-2, -3, 3], [-5, -10, 1], [10, 30, -5]]
print(health_slow(grid))
print("net gain of the best route is not the answer:",
      max(sum(p) for p in routes(grid)))
for n in (4, 7, 10):
    flat = [[1] * n for _ in range(n)]
    print(n, "by", n, ":", len(routes(flat)), "routes")
```

```text
(7, 6)
net gain of the best route is not the answer: 28
4 by 4 : 20 routes
7 by 7 : 924 routes
10 by 10 : 48620 routes
```

<!-- slide -->

```javascript
function routes(grid) {
  // every right-and-down route, as the list of room effects on it
  const m = grid.length, n = grid[0].length, out = [];
  function walk(r, c, path) {
    path = [...path, grid[r][c]];
    if (r === m - 1 && c === n - 1) {
      out.push(path);
      return;
    }
    if (r + 1 < m) walk(r + 1, c, path);
    if (c + 1 < n) walk(r, c + 1, path);
  }
  walk(0, 0, []);
  return out;
}

function survives(path, health) {
  // health must stay positive after every room
  for (const effect of path) {
    health += effect;
    if (health <= 0) return false;
  }
  return true;
}

function healthSlow(grid) {
  // try each start health 1, 2, 3 ... on every route
  const all = routes(grid);
  let health = 1;
  while (!all.some((p) => survives(p, health))) health++;
  return [health, all.length];
}

const grid = [[-2, -3, 3], [-5, -10, 1], [10, 30, -5]];
console.log("(" + healthSlow(grid).join(", ") + ")");
const total = (p) => p.reduce((a, b) => a + b, 0);
console.log("net gain of the best route is not the answer:",
  Math.max(...routes(grid).map(total)));
for (const n of [4, 7, 10]) {
  const flat = Array.from({ length: n }, () => Array(n).fill(1));
  console.log(n, "by", n, ":", routes(flat).length, "routes");
}
```

```text
(7, 6)
net gain of the best route is not the answer: 28
4 by 4 : 20 routes
7 by 7 : 924 routes
10 by 10 : 48620 routes
```

````

The slow way is correct but it enumerates every route for every start health. The best route nets +28, and the answer is still 7.

### Step 2: work from the exit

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
from math import inf


def health_slow(grid):
    # the reference: try each start health on every route
    m, n = len(grid), len(grid[0])

    def alive(r, c, health):
        health += grid[r][c]
        if health <= 0:
            return False
        if (r, c) == (m - 1, n - 1):
            return True
        return ((r + 1 < m and alive(r + 1, c, health)) or
                (c + 1 < n and alive(r, c + 1, health)))

    health = 1
    while not alive(0, 0, health):
        health += 1
    return health


def initial_health(grid):
    n = len(grid[0])
    need = [inf] * (n + 1)
    need[n - 1] = 1                 # beyond the exit one health is needed
    for row in reversed(grid):
        for j in range(n - 1, -1, -1):
            # the easier exit, minus this room's effect, at least one
            need[j] = max(1, min(need[j], need[j + 1]) - row[j])
    return need[0]


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(initial_health([[-2, -3, 3], [-5, -10, 1], [10, 30, -5]]))
wrong = 0
for _ in range(300):
    m, n = 1 + rnd(4), 1 + rnd(4)
    grid = [[rnd(31) - 15 for _ in range(n)] for _ in range(m)]
    wrong += initial_health(grid) != health_slow(grid)
print("300 random dungeons: wrong on", wrong)
n = 300
print(n, "by", n, ":", n * n, "rooms, one row of", n + 1, "saved")
```

```text
7
300 random dungeons: wrong on 0
300 by 300 : 90000 rooms, one row of 301 saved
```

<!-- slide -->

```javascript
function healthSlow(grid) {
  // the reference: try each start health on every route
  const m = grid.length, n = grid[0].length;
  function alive(r, c, health) {
    health += grid[r][c];
    if (health <= 0) return false;
    if (r === m - 1 && c === n - 1) return true;
    return (r + 1 < m && alive(r + 1, c, health)) ||
           (c + 1 < n && alive(r, c + 1, health));
  }
  let health = 1;
  while (!alive(0, 0, health)) health++;
  return health;
}

function initialHealth(grid) {
  const n = grid[0].length;
  const need = Array(n + 1).fill(Infinity);
  need[n - 1] = 1;                  // beyond the exit one health is needed
  for (let i = grid.length - 1; i >= 0; i--)
    for (let j = n - 1; j >= 0; j--)
      // the easier exit, minus this room's effect, at least one
      need[j] = Math.max(1, Math.min(need[j], need[j + 1]) - grid[i][j]);
  return need[0];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(initialHealth([[-2, -3, 3], [-5, -10, 1], [10, 30, -5]]));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const m = 1 + rnd(4), n = 1 + rnd(4);
  const grid = [];
  for (let r = 0; r < m; r++) {
    const row = [];
    for (let c = 0; c < n; c++) row.push(rnd(31) - 15);
    grid.push(row);
  }
  if (initialHealth(grid) !== healthSlow(grid)) wrong++;
}
console.log("300 random dungeons: wrong on", wrong);
const n = 300;
console.log(n, "by", n, ":", n * n, "rooms, one row of", n + 1, "saved");
```

```text
7
300 random dungeons: wrong on 0
300 by 300 : 90000 rooms, one row of 301 saved
```

````

[Solve Dungeon Princess in the Practice Center](/practice/code/dungeon-princess/)

## Exclude the previous column

### By hand

Previous costs are [1,1,4]. The next row is [0,5,9]. What cost can end in column zero?

<details><summary>Reveal the reasoning</summary>

One. The other minimum at column one is allowed. Searching for a strictly larger value would incorrectly choose four.

</details>

### Step 1: the slow way

For every destination scan all other columns. With c columns, a single row takes c times c−1 comparisons.

````carousel

```python
def falling_slow(grid):
    # for every cell, scan every other column of the row above
    prev = grid[0]
    looks = 0
    for i in range(1, len(grid)):
        row = []
        for j, x in enumerate(grid[i]):
            best = None
            for k, v in enumerate(prev):
                looks += 1
                if k != j and (best is None or v < best):
                    best = v
            row.append(x + best)
        prev = row
    return min(prev), looks


print(falling_slow([[1, 1, 4], [0, 5, 9]]))
for c in (10, 100, 300):
    grid = [[(i * 7 + j * 3) % 10 for j in range(c)] for i in range(c)]
    print(c, "by", c, ":", falling_slow(grid)[1], "looks")
```

```text
(1, 9)
10 by 10 : 900 looks
100 by 100 : 990000 looks
300 by 300 : 26910000 looks
```

<!-- slide -->

```javascript
function fallingSlow(grid) {
  // for every cell, scan every other column of the row above
  let prev = grid[0], looks = 0;
  for (let i = 1; i < grid.length; i++) {
    const row = [];
    for (let j = 0; j < grid[i].length; j++) {
      let best = null;
      for (let k = 0; k < prev.length; k++) {
        looks++;
        if (k !== j && (best === null || prev[k] < best)) best = prev[k];
      }
      row.push(grid[i][j] + best);
    }
    prev = row;
  }
  return [Math.min(...prev), looks];
}

console.log("(" + fallingSlow([[1, 1, 4], [0, 5, 9]]).join(", ") + ")");
for (const c of [10, 100, 300]) {
  const grid = [];
  for (let i = 0; i < c; i++) {
    const row = [];
    for (let j = 0; j < c; j++) row.push((i * 7 + j * 3) % 10);
    grid.push(row);
  }
  console.log(c, "by", c, ":", fallingSlow(grid)[1], "looks");
}
```

```text
(1, 9)
10 by 10 : 900 looks
100 by 100 : 990000 looks
300 by 300 : 26910000 looks
```

````

The looks grow with the square of the width: 26,910,000 for a 300 by 300 grid.

### Step 2: keep two indexed minima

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
def falling_slow(grid):
    # the reference: scan every other column of the row above
    prev = grid[0]
    for i in range(1, len(grid)):
        prev = [x + min(v for k, v in enumerate(prev) if k != j)
                for j, x in enumerate(grid[i])]
    return min(prev)


def falling_cost(grid):
    prev = grid[0]
    for i in range(1, len(grid)):
        # the lowest value and its column, and the lowest of the rest
        first = second = float("inf")
        idx = -1
        for j, v in enumerate(prev):
            if v < first:
                first, second, idx = v, first, j
            elif v < second:
                second = v
        # the winner everywhere, except in its own column
        prev = [x + (second if j == idx else first)
                for j, x in enumerate(grid[i])]
    return min(prev)


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(falling_cost([[1, 1, 4], [0, 5, 9]]))
wrong = 0
for _ in range(300):
    m, n = 1 + rnd(5), 2 + rnd(4)
    grid = [[rnd(6) - 2 for _ in range(n)] for _ in range(m)]
    wrong += falling_cost(grid) != falling_slow(grid)
print("300 random grids with many ties: wrong on", wrong)
c = 300
print(c, "by", c, ":", c * 2 * c, "steps, two minima kept per row")
```

```text
1
300 random grids with many ties: wrong on 0
300 by 300 : 180000 steps, two minima kept per row
```

<!-- slide -->

```javascript
function fallingSlow(grid) {
  // the reference: scan every other column of the row above
  let prev = grid[0];
  for (let i = 1; i < grid.length; i++) {
    const old = prev;
    prev = grid[i].map((x, j) => {
      let best = Infinity;
      old.forEach((v, k) => { if (k !== j && v < best) best = v; });
      return x + best;
    });
  }
  return Math.min(...prev);
}

function fallingCost(grid) {
  let prev = grid[0];
  for (let i = 1; i < grid.length; i++) {
    // the lowest value and its column, and the lowest of the rest
    let first = Infinity, second = Infinity, idx = -1;
    prev.forEach((v, j) => {
      if (v < first) {
        second = first;
        first = v;
        idx = j;
      } else if (v < second) second = v;
    });
    // the winner everywhere, except in its own column
    prev = grid[i].map((x, j) => x + (j === idx ? second : first));
  }
  return Math.min(...prev);
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(fallingCost([[1, 1, 4], [0, 5, 9]]));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const m = 1 + rnd(5), n = 2 + rnd(4);
  const grid = [];
  for (let r = 0; r < m; r++) {
    const row = [];
    for (let c = 0; c < n; c++) row.push(rnd(6) - 2);
    grid.push(row);
  }
  if (fallingCost(grid) !== fallingSlow(grid)) wrong++;
}
console.log("300 random grids with many ties: wrong on", wrong);
const c = 300;
console.log(c, "by", c, ":", c * 2 * c, "steps, two minima kept per row");
```

```text
1
300 random grids with many ties: wrong on 0
300 by 300 : 180000 steps, two minima kept per row
```

````

[Solve Minimum Falling Path Sum II in the Practice Center](/practice/code/minimum-falling-path-sum-ii/)

## Turn each row into a skyline

### By hand

Rows 110 and 111 form a binary image. Does the last row alone give the largest area?

<details><summary>Reveal the reasoning</summary>

No. The first two columns form a two-by-two rectangle of area four. The bottom row by itself offers only three.

</details>

### Step 1: the slow way

A rectangle has four boundaries. Trying every pair of rows and columns gives quadratically many choices in each dimension before even checking the contents.

````carousel

```python
def ones_area_slow(grid):
    # try every pair of rows and every pair of columns, check the contents
    m, n = len(grid), len(grid[0])
    best = tried = 0
    for r1 in range(m):
        for r2 in range(r1, m):
            for c1 in range(n):
                for c2 in range(c1, n):
                    tried += 1
                    if all(grid[r][c] for r in range(r1, r2 + 1)
                           for c in range(c1, c2 + 1)):
                        best = max(best, (r2 - r1 + 1) * (c2 - c1 + 1))
    return best, tried


print(ones_area_slow([[1, 1, 0], [1, 1, 1]]))
for n in (10, 100, 1000):
    rectangles = (n * (n + 1) // 2) ** 2
    print(n, "by", n, ":", rectangles, "rectangles to check")
```

```text
(4, 18)
10 by 10 : 3025 rectangles to check
100 by 100 : 25502500 rectangles to check
1000 by 1000 : 250500250000 rectangles to check
```

<!-- slide -->

```javascript
function onesAreaSlow(grid) {
  // try every pair of rows and every pair of columns, check the contents
  const m = grid.length, n = grid[0].length;
  let best = 0, tried = 0;
  for (let r1 = 0; r1 < m; r1++)
    for (let r2 = r1; r2 < m; r2++)
      for (let c1 = 0; c1 < n; c1++)
        for (let c2 = c1; c2 < n; c2++) {
          tried++;
          let ok = true;
          for (let r = r1; r <= r2 && ok; r++)
            for (let c = c1; c <= c2; c++) if (!grid[r][c]) ok = false;
          if (ok) best = Math.max(best, (r2 - r1 + 1) * (c2 - c1 + 1));
        }
  return [best, tried];
}

console.log("(" + onesAreaSlow([[1, 1, 0], [1, 1, 1]]).join(", ") + ")");
for (const n of [10, 100, 1000]) {
  const rectangles = ((n * (n + 1)) / 2) ** 2;
  console.log(n, "by", n, ":", rectangles, "rectangles to check");
}
```

```text
(4, 18)
10 by 10 : 3025 rectangles to check
100 by 100 : 25502500 rectangles to check
1000 by 1000 : 250500250000 rectangles to check
```

````

For a 1000 by 1000 image that is 250,500,250,000 rectangles.

### Step 2: reduce to histograms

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
def ones_area_slow(grid):
    # the reference: every rectangle, checked cell by cell
    m, n = len(grid), len(grid[0])
    best = 0
    for r1 in range(m):
        for r2 in range(r1, m):
            for c1 in range(n):
                for c2 in range(c1, n):
                    if all(grid[r][c] for r in range(r1, r2 + 1)
                           for c in range(c1, c2 + 1)):
                        best = max(best, (r2 - r1 + 1) * (c2 - c1 + 1))
    return best


def ones_area(grid):
    heights = [0] * len(grid[0])
    best = 0
    for row in grid:
        for j, bit in enumerate(row):
            # a zero erases the height, a one extends it
            heights[j] = heights[j] + 1 if bit else 0
        stack = []              # (earliest start, height), heights rising
        for j, h in enumerate(heights + [0]):
            left = j
            while stack and stack[-1][1] > h:
                left, old = stack.pop()
                best = max(best, old * (j - left))
            if not stack or stack[-1][1] < h:
                stack.append((left, h))
    return best


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(ones_area([[1, 1, 0], [1, 1, 1]]))
wrong = 0
for _ in range(300):
    m, n = 1 + rnd(5), 1 + rnd(5)
    grid = [[1 if rnd(3) else 0 for _ in range(n)] for _ in range(m)]
    wrong += ones_area(grid) != ones_area_slow(grid)
print("300 random images: wrong on", wrong)
n = 1000
print(n, "by", n, ":", n * n, "cells, each bar pushed once")
```

```text
4
300 random images: wrong on 0
1000 by 1000 : 1000000 cells, each bar pushed once
```

<!-- slide -->

```javascript
function onesAreaSlow(grid) {
  // the reference: every rectangle, checked cell by cell
  const m = grid.length, n = grid[0].length;
  let best = 0;
  for (let r1 = 0; r1 < m; r1++)
    for (let r2 = r1; r2 < m; r2++)
      for (let c1 = 0; c1 < n; c1++)
        for (let c2 = c1; c2 < n; c2++) {
          let ok = true;
          for (let r = r1; r <= r2 && ok; r++)
            for (let c = c1; c <= c2; c++) if (!grid[r][c]) ok = false;
          if (ok) best = Math.max(best, (r2 - r1 + 1) * (c2 - c1 + 1));
        }
  return best;
}

function onesArea(grid) {
  const heights = Array(grid[0].length).fill(0);
  let best = 0;
  for (const row of grid) {
    // a zero erases the height, a one extends it
    row.forEach((bit, j) => { heights[j] = bit ? heights[j] + 1 : 0; });
    const stack = [];           // [earliest start, height], heights rising
    [...heights, 0].forEach((h, j) => {
      let start = j;
      while (stack.length && stack[stack.length - 1][1] > h) {
        const [left, old] = stack.pop();
        best = Math.max(best, old * (j - left));
        start = left;
      }
      if (!stack.length || stack[stack.length - 1][1] < h)
        stack.push([start, h]);
    });
  }
  return best;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(onesArea([[1, 1, 0], [1, 1, 1]]));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const m = 1 + rnd(5), n = 1 + rnd(5);
  const grid = [];
  for (let r = 0; r < m; r++) {
    const row = [];
    for (let c = 0; c < n; c++) row.push(rnd(3) ? 1 : 0);
    grid.push(row);
  }
  if (onesArea(grid) !== onesAreaSlow(grid)) wrong++;
}
console.log("300 random images: wrong on", wrong);
const n = 1000;
console.log(n, "by", n, ":", n * n, "cells, each bar pushed once");
```

```text
4
300 random images: wrong on 0
1000 by 1000 : 1000000 cells, each bar pushed once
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

| Task | Question one cell answers | Move | Cost |
|---|---|---|---|
| Route around a wall | routes ending here | add above and left, zero at a wall | O(rc) |
| Pay for a whole route | cheapest sum ending here | the cheaper of above and left, plus the cost | O(rc) |
| Work backward from survival | health needed on entry | the easier exit, minus the effect, at least one | O(rc) |
| Exclude the previous column | cheapest path ending in this column | lowest value, or runner-up in its own column | O(rc) |
| Turn each row into a skyline | tallest bar ending here | an increasing stack, score each closed bar | O(rc) |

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

- **Dynamic programming over a grid** — One table cell answers one question about the tiles that can reach it.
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
- [Dynamic Programming 1](../01-dynamic-programming-1/README.md)

## Further reading & sources

- [CP-Algorithms · Introduction to Dynamic Programming](https://cp-algorithms.com/dynamic_programming/intro-to-dp.html): the grid-path style of state and transition
- [Wikipedia · Dynamic programming](https://en.wikipedia.org/wiki/Dynamic_programming): optimal substructure and overlapping subproblems, with the checkerboard example

## Next

Previous: [Dynamic Programming 1](../01-dynamic-programming-1/README.md) · Next: [Dynamic Programming 3](../03-dynamic-programming-3/README.md) · Track overview: [Track: Advanced DSA 4](../README.md)
