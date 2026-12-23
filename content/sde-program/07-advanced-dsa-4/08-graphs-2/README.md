# Graphs 2

<!-- hero: graphs -->
**Track 07: Advanced DSA 4 · Lecture 80 of 182 · Day 83** · Prerequisites: [Graphs 1](../07-graphs-1/README.md) (lecture 79): adjacency lists, BFS with a queue, DFS with a stack, connected groups; [Queues](../../06-advanced-dsa-3/01-queues/README.md) (lecture 60): a first-in, first-out queue

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/07-advanced-dsa-4/08-graphs-2.pdf) (12 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Seed the queue with every source.** One search that starts from all rotten oranges at once rots the 12-cell crate in **2 minutes** after 9 cell visits. Rescanning the crate every minute costs 36 looks here and **15,960,000** on a 200 by 200 crate, where the queue visits 40,000 cells.
> 2. **Build the blocked table first.** Valid Path never writes its graph down: each circle marks only its own square, at most **7,350** tests for 150 circles on a 100 by 100 rectangle, where asking every circle about every point takes **1,530,150**.
> 3. **Skip the parent, fear any other marked stop.** In an undirected search the road you came along always leads to a marked stop. Any other marked stop closes a cycle: the five-road map stops after **5** reads, the four-road map needs all **8**.
> 4. **Alternate the teams.** One stop fixes the team of everything it reaches, so a split is found in one pass (200,000 reads on a ring of 100,000) and not among **1,099,511,627,776** splits of 40 stops. A ring is two-colourable exactly when its length is even.
> 5. **Count with the two teams.** A tree of 7 cities splits 3 and 4, so it can take 3 × 4 − 6 = **6** more roads. Every fast loop here was checked against the slow way: **0 wrong**.

## Roadmap

Imagine a crate of fruit with two rotten oranges, one in each corner. A helper who treats each rotten orange as a separate problem and takes the slower of the two answers reports five minutes for a crate that is spoiled in two. What did the helper forget?

After this lecture you will be able to

- Start one breadth-first search from many sources and read minutes or distances off its layers.
- Treat a rule, such as "every point within r of a circle is blocked", as a graph you never write down.
- Detect a cycle in an undirected graph with a parent mark, and explain why the road you came along does not count.
- Two-colour a graph, and say which odd cycle stops it.
- Say, for each problem, what the slow way costs and what one observation removes the cost.

> [!key] A breadth-first search can start from many sources at once and then reads the minimum distance to the nearest source from its layers. In an undirected graph a marked neighbour that is not your parent means a cycle, and a graph splits into two teams exactly when it has no odd cycle.

## Rotten Oranges · Start the search from every source

A crate is a grid. `2` is a rotten orange, `1` a fresh one and `0` an empty cell. Each minute every fresh orange that shares a side with a rotten one rots. The question is how many minutes pass until nothing fresh is left, or whether some orange can never rot.

| Row | Column 0 | 1 | 2 | 3 |
|---|---|---|---|---|
| 0 | 2 | 1 | 1 | 0 |
| 1 | 1 | 1 | 0 | 1 |
| 2 | 0 | 1 | 1 | 2 |

### By hand

How many minutes does this crate take? Does the orange at row 1, column 3 need the rotten orange in the top left corner?

<details><summary>Spread it minute by minute</summary>

Minute 1 rots four oranges: (0, 1), (1, 0) and (2, 2) beside the two rotten ones, and (1, 3) beside the bottom right one. Minute 2 rots the last three: (0, 2), (1, 1) and (2, 1). The answer is 2. The orange at (1, 3) is cut off from the left corner by the empty cells at (0, 3) and (1, 2), so only the right orange can reach it.

</details>

![The minute each orange rots: the two rotten oranges are at 0, four oranges at 1 and three at 2. Two cells are empty.](images/crate.svg)

*The numbers are what the search computes below.*

### Step 1 · Rescan the whole crate every minute

Each minute, look at every cell. A fresh orange beside a rotten one is marked to rot; apply the marks after the scan, so that a freshly rotten orange does not spread in the same minute. Stop when a whole scan changes nothing. Here that is two minutes of rot and one empty scan, 3 scans of 12 cells. A long thin crate is the bad case: the rot moves one cell a minute and every minute costs a full scan.

````carousel

```python
STEPS = ((1, 0), (-1, 0), (0, 1), (0, -1))


def rot_slow(grid):
    # every minute, look at every cell of the whole grid again
    g = [row[:] for row in grid]
    rows, cols = len(g), len(g[0])
    minutes = looks = 0
    while True:
        spread = []
        for r in range(rows):
            for c in range(cols):
                looks += 1
                if g[r][c] != 1:
                    continue
                for dr, dc in STEPS:
                    a, b = r + dr, c + dc
                    if 0 <= a < rows and 0 <= b < cols and g[a][b] == 2:
                        spread.append((r, c))
                        break
        if not spread:
            break
        for r, c in spread:
            g[r][c] = 2
        minutes += 1
    fresh = sum(row.count(1) for row in g)
    return (-1 if fresh else minutes), looks


crate = [[2, 1, 1, 0], [1, 1, 0, 1], [0, 1, 1, 2]]
print("answer, looks:", rot_slow(crate))
big = [[1] * 30 for _ in range(30)]
big[0][0] = 2
minutes, looks = rot_slow(big)
print("30 by 30, one rotten corner:", minutes, "minutes,", looks, "looks")
cells, minutes = 200 * 200, 2 * 199
print("200 by 200 would need", cells * (minutes + 1), "looks")
```

```text
answer, looks: (2, 36)
30 by 30, one rotten corner: 58 minutes, 53100 looks
200 by 200 would need 15960000 looks
```

<!-- slide -->

```javascript
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function rotSlow(grid) {
  // every minute, look at every cell of the whole grid again
  const g = grid.map((row) => row.slice());
  const rows = g.length, cols = g[0].length;
  let minutes = 0, looks = 0;
  while (true) {
    const spread = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        looks++;
        if (g[r][c] !== 1) continue;
        for (const [dr, dc] of STEPS) {
          const a = r + dr, b = c + dc;
          if (a >= 0 && a < rows && b >= 0 && b < cols && g[a][b] === 2) {
            spread.push([r, c]);
            break;
          }
        }
      }
    }
    if (!spread.length) break;
    for (const [r, c] of spread) g[r][c] = 2;
    minutes++;
  }
  const fresh = g.flat().filter((v) => v === 1).length;
  return [fresh ? -1 : minutes, looks];
}

const crate = [[2, 1, 1, 0], [1, 1, 0, 1], [0, 1, 1, 2]];
console.log("answer, looks: (" + rotSlow(crate).join(", ") + ")");
const big = Array.from({ length: 30 }, () => Array(30).fill(1));
big[0][0] = 2;
const [minutes, looks] = rotSlow(big);
console.log("30 by 30, one rotten corner:", minutes, "minutes,", looks,
  "looks");
const cells = 200 * 200, mins = 2 * 199;
console.log("200 by 200 would need", cells * (mins + 1), "looks");
```

```text
answer, looks: (2, 36)
30 by 30, one rotten corner: 58 minutes, 53100 looks
200 by 200 would need 15960000 looks
```

````

Cost: cells times scans. A 200 by 200 crate with one rotten corner takes 398 minutes, so 399 scans of 40,000 cells, which is 15,960,000 looks, most of them at cells that cannot change.

### Step 2 · Run one search per rotten orange

Only the oranges next to fresh ones can spread rot. A search from one rotten orange gives the minute each fresh orange would rot if that were the only rotten one: its distance. Run one search per rotten orange and let every orange keep the smallest time it was offered. The answer is the largest of those smallest times.

````carousel

```python
from collections import deque

STEPS = ((1, 0), (-1, 0), (0, 1), (0, -1))


def spread_from(grid, sr, sc):
    # minutes until each orange rots if only this one were rotten
    rows, cols = len(grid), len(grid[0])
    when = {(sr, sc): 0}
    q = deque([(sr, sc)])
    while q:
        r, c = q.popleft()
        for dr, dc in STEPS:
            a, b = r + dr, c + dc
            if 0 <= a < rows and 0 <= b < cols and grid[a][b] == 1:
                if (a, b) not in when:
                    when[(a, b)] = when[(r, c)] + 1
                    q.append((a, b))
    return when


def rot_each(grid):
    # one search per rotten orange; each orange keeps its smallest time
    best, alone, visits = {}, [], 0
    for r, row in enumerate(grid):
        for c, v in enumerate(row):
            if v != 2:
                continue
            when = spread_from(grid, r, c)
            visits += len(when)
            alone.append(max(when.values()))
            for cell, t in when.items():
                best[cell] = min(t, best.get(cell, t))
    fresh = [(r, c) for r, row in enumerate(grid)
             for c, v in enumerate(row) if v == 1]
    if any(cell not in best for cell in fresh):
        return -1, alone, visits
    return max(best[cell] for cell in fresh) if fresh else 0, alone, visits


crate = [[2, 1, 1, 0], [1, 1, 0, 1], [0, 1, 1, 2]]
answer, alone, visits = rot_each(crate)
print("each rotten orange alone takes", alone)
print("all together:", answer, "minutes after", visits, "cell visits")
big = [[1] * 30 for _ in range(30)]
for r in range(0, 30, 10):
    for c in range(0, 30, 10):
        big[r][c] = 2
answer, alone, visits = rot_each(big)
print("30 by 30, nine sources:", answer, "minutes,", visits, "visits")
```

```text
each rotten orange alone takes [4, 5]
all together: 2 minutes after 15 cell visits
30 by 30, nine sources: 18 minutes, 8028 visits
```

<!-- slide -->

```javascript
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function spreadFrom(grid, sr, sc) {
  // minutes until each orange rots if only this one were rotten
  const rows = grid.length, cols = grid[0].length;
  const when = new Map([[sr * cols + sc, 0]]);
  const q = [[sr, sc]];
  for (let head = 0; head < q.length; head++) {
    const [r, c] = q[head];
    for (const [dr, dc] of STEPS) {
      const a = r + dr, b = c + dc;
      if (a >= 0 && a < rows && b >= 0 && b < cols && grid[a][b] === 1) {
        if (!when.has(a * cols + b)) {
          when.set(a * cols + b, when.get(r * cols + c) + 1);
          q.push([a, b]);
        }
      }
    }
  }
  return when;
}

function rotEach(grid) {
  // one search per rotten orange; each orange keeps its smallest time
  const cols = grid[0].length;
  const best = new Map(), alone = [];
  let visits = 0;
  grid.forEach((row, r) => row.forEach((v, c) => {
    if (v !== 2) return;
    const when = spreadFrom(grid, r, c);
    visits += when.size;
    alone.push(Math.max(...when.values()));
    for (const [cell, t] of when)
      best.set(cell, Math.min(t, best.has(cell) ? best.get(cell) : t));
  }));
  const fresh = [];
  grid.forEach((row, r) => row.forEach((v, c) => {
    if (v === 1) fresh.push(r * cols + c);
  }));
  if (fresh.some((cell) => !best.has(cell))) return [-1, alone, visits];
  const times = fresh.map((cell) => best.get(cell));
  return [fresh.length ? Math.max(...times) : 0, alone, visits];
}

const crate = [[2, 1, 1, 0], [1, 1, 0, 1], [0, 1, 1, 2]];
let [answer, alone, visits] = rotEach(crate);
console.log("each rotten orange alone takes [" + alone.join(", ") + "]");
console.log("all together:", answer, "minutes after", visits,
  "cell visits");
const big = Array.from({ length: 30 }, () => Array(30).fill(1));
for (let r = 0; r < 30; r += 10)
  for (let c = 0; c < 30; c += 10) big[r][c] = 2;
[answer, alone, visits] = rotEach(big);
console.log("30 by 30, nine sources:", answer, "minutes,", visits,
  "visits");
```

```text
each rotten orange alone takes [4, 5]
all together: 2 minutes after 15 cell visits
30 by 30, nine sources: 18 minutes, 8028 visits
```

````

Alone, the left orange needs 4 minutes and never reaches (1, 3), and the right one needs 5. Together the crate needs 2. The answer is **not** the larger of the two numbers: an orange rots at the first moment *any* rotten orange reaches it. The cost is one search per source, 15 cell visits here and 8,028 visits on a 30 by 30 crate with nine rotten oranges, where 900 cells exist.

### Step 3 · Put every rotten orange in the queue first

An orange rots at the minute equal to its distance from the nearest rotten orange. Imagine one extra stop that touches every rotten orange. A search from that stop reaches all of them at distance one, so its layers are exactly "all rotten oranges, then everything they touch, then everything those touch". Skip the imaginary stop and put all the rotten oranges in the queue with time 0. The loop is Graphs 1's breadth-first search, unchanged. Marking a cell when it is queued stops two oranges from rotting the same neighbour twice. Counting the fresh oranges that remain tells the answer apart from "never": if any are left, return −1.

<!-- play: rot-spread -->

````carousel

```python
from collections import deque

STEPS = ((1, 0), (-1, 0), (0, 1), (0, -1))


# Step 3, the finished version
def rotting(grid):
    rows, cols = len(grid), len(grid[0])
    when = [[-1] * cols for _ in range(rows)]
    q = deque()
    fresh = 0
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] == 2:
                when[r][c] = 0
                q.append((r, c))
            elif grid[r][c] == 1:
                fresh += 1
    minutes = visits = 0
    while q:
        r, c = q.popleft()
        visits += 1
        for dr, dc in STEPS:
            a, b = r + dr, c + dc
            if 0 <= a < rows and 0 <= b < cols:
                if grid[a][b] == 1 and when[a][b] == -1:
                    when[a][b] = when[r][c] + 1
                    minutes = when[a][b]
                    fresh -= 1
                    q.append((a, b))
    return (-1 if fresh else minutes), when, visits


crate = [[2, 1, 1, 0], [1, 1, 0, 1], [0, 1, 1, 2]]
answer, when, visits = rotting(crate)
for row in when:
    print(*row)
print("answer", answer, "after", visits, "cell visits")
cut_off = [[2, 1, 0, 1]]
print("a fresh orange behind an empty cell:", rotting(cut_off)[0])
```

```text
0 1 2 -1
1 2 -1 1
-1 2 1 0
answer 2 after 9 cell visits
a fresh orange behind an empty cell: -1
```

<!-- slide -->

```javascript
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Step 3, the finished version
function rotting(grid) {
  const rows = grid.length, cols = grid[0].length;
  const when = Array.from({ length: rows }, () => Array(cols).fill(-1));
  const q = [];
  let fresh = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] === 2) {
        when[r][c] = 0;
        q.push([r, c]);
      } else if (grid[r][c] === 1) fresh++;
    }
  }
  let minutes = 0;
  for (let head = 0; head < q.length; head++) {
    const [r, c] = q[head];
    for (const [dr, dc] of STEPS) {
      const a = r + dr, b = c + dc;
      if (a < 0 || a >= rows || b < 0 || b >= cols) continue;
      if (grid[a][b] === 1 && when[a][b] === -1) {
        when[a][b] = when[r][c] + 1;
        minutes = when[a][b];
        fresh--;
        q.push([a, b]);
      }
    }
  }
  return [fresh ? -1 : minutes, when, q.length];
}

const crate = [[2, 1, 1, 0], [1, 1, 0, 1], [0, 1, 1, 2]];
const [answer, when, visits] = rotting(crate);
for (const row of when) console.log(...row);
console.log("answer", answer, "after", visits, "cell visits");
const cutOff = [[2, 1, 0, 1]];
console.log("a fresh orange behind an empty cell:", rotting(cutOff)[0]);
```

```text
0 1 2 -1
1 2 -1 1
-1 2 1 0
answer 2 after 9 cell visits
a fresh orange behind an empty cell: -1
```

````

The queue holds every cell once, so the loop reads each cell and its four neighbours once: O(rows × columns). The last orange to rot sets the answer, because the queue hands out times in nondecreasing order. The second run shows a fresh orange behind an empty cell: nothing can reach it, so the answer is −1 and not the largest number in the table.

The check below compares the three versions on 300 random crates, counts how often the tempting "slowest of the separate searches" rule would be wrong, and counts the work on a long crate.

````carousel

```python
from collections import deque

STEPS = ((1, 0), (-1, 0), (0, 1), (0, -1))


def rot_slow(grid):
    # step 1: every minute, look at every cell of the whole grid again
    g = [row[:] for row in grid]
    rows, cols = len(g), len(g[0])
    minutes = 0
    while True:
        spread = []
        for r in range(rows):
            for c in range(cols):
                if g[r][c] != 1:
                    continue
                for dr, dc in STEPS:
                    a, b = r + dr, c + dc
                    if 0 <= a < rows and 0 <= b < cols and g[a][b] == 2:
                        spread.append((r, c))
                        break
        if not spread:
            break
        for r, c in spread:
            g[r][c] = 2
        minutes += 1
    return -1 if any(1 in row for row in g) else minutes


def rot_each(grid):
    # step 2: one search per rotten orange, keep the smallest time
    rows, cols = len(grid), len(grid[0])
    best, alone = {}, []
    for sr in range(rows):
        for sc in range(cols):
            if grid[sr][sc] != 2:
                continue
            when = {(sr, sc): 0}
            q = deque([(sr, sc)])
            while q:
                r, c = q.popleft()
                for dr, dc in STEPS:
                    a, b = r + dr, c + dc
                    if 0 <= a < rows and 0 <= b < cols:
                        if grid[a][b] == 1 and (a, b) not in when:
                            when[(a, b)] = when[(r, c)] + 1
                            q.append((a, b))
            alone.append(max(when.values()))
            for cell, t in when.items():
                best[cell] = min(t, best.get(cell, t))
    fresh = [(r, c) for r in range(rows) for c in range(cols)
             if grid[r][c] == 1]
    if any(cell not in best for cell in fresh):
        return -1, alone
    return (max(best[cell] for cell in fresh) if fresh else 0), alone


def rotting(grid):
    # step 3: every rotten orange waits in one queue
    rows, cols = len(grid), len(grid[0])
    when = [[-1] * cols for _ in range(rows)]
    q = deque()
    fresh = 0
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] == 2:
                when[r][c] = 0
                q.append((r, c))
            elif grid[r][c] == 1:
                fresh += 1
    minutes = visits = 0
    while q:
        r, c = q.popleft()
        visits += 1
        for dr, dc in STEPS:
            a, b = r + dr, c + dc
            if 0 <= a < rows and 0 <= b < cols:
                if grid[a][b] == 1 and when[a][b] == -1:
                    when[a][b] = when[r][c] + 1
                    minutes = when[a][b]
                    fresh -= 1
                    q.append((a, b))
    return (-1 if fresh else minutes), visits


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong_each = wrong_queue = wrong_alone = 0
for _ in range(300):
    rows, cols = 1 + rnd(5), 1 + rnd(6)
    grid = [[rnd(3) for _ in range(cols)] for _ in range(rows)]
    want = rot_slow(grid)
    answer, alone = rot_each(grid)
    wrong_each += answer != want
    wrong_queue += rotting(grid)[0] != want
    # the tempting rule: the slowest of the separate searches
    if want != -1 and alone:
        wrong_alone += max(alone) != want
print("300 random grids: separate searches wrong on", wrong_each)
print("300 random grids: one queue wrong on", wrong_queue)
print("the slowest of the separate searches would be wrong on", wrong_alone)
n = 200
grid = [[1] * n for _ in range(n)]
grid[0][0] = 2
answer, visits = rotting(grid)
print(n, "by", n, "one corner:", answer, "minutes,", visits, "visits")
```

```text
300 random grids: separate searches wrong on 0
300 random grids: one queue wrong on 0
the slowest of the separate searches would be wrong on 69
200 by 200 one corner: 398 minutes, 40000 visits
```

<!-- slide -->

```javascript
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function rotSlow(grid) {
  // step 1: every minute, look at every cell of the whole grid again
  const g = grid.map((row) => row.slice());
  const rows = g.length, cols = g[0].length;
  let minutes = 0;
  while (true) {
    const spread = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (g[r][c] !== 1) continue;
        for (const [dr, dc] of STEPS) {
          const a = r + dr, b = c + dc;
          if (a >= 0 && a < rows && b >= 0 && b < cols && g[a][b] === 2) {
            spread.push([r, c]);
            break;
          }
        }
      }
    }
    if (!spread.length) break;
    for (const [r, c] of spread) g[r][c] = 2;
    minutes++;
  }
  return g.some((row) => row.includes(1)) ? -1 : minutes;
}

function rotEach(grid) {
  // step 2: one search per rotten orange, keep the smallest time
  const rows = grid.length, cols = grid[0].length;
  const best = new Map(), alone = [];
  for (let sr = 0; sr < rows; sr++) {
    for (let sc = 0; sc < cols; sc++) {
      if (grid[sr][sc] !== 2) continue;
      const when = new Map([[sr * cols + sc, 0]]);
      const q = [[sr, sc]];
      for (let head = 0; head < q.length; head++) {
        const [r, c] = q[head];
        for (const [dr, dc] of STEPS) {
          const a = r + dr, b = c + dc;
          if (a < 0 || a >= rows || b < 0 || b >= cols) continue;
          if (grid[a][b] === 1 && !when.has(a * cols + b)) {
            when.set(a * cols + b, when.get(r * cols + c) + 1);
            q.push([a, b]);
          }
        }
      }
      alone.push(Math.max(...when.values()));
      for (const [cell, t] of when)
        best.set(cell, Math.min(t, best.has(cell) ? best.get(cell) : t));
    }
  }
  const fresh = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      if (grid[r][c] === 1) fresh.push(r * cols + c);
  if (fresh.some((cell) => !best.has(cell))) return [-1, alone];
  const times = fresh.map((cell) => best.get(cell));
  return [fresh.length ? Math.max(...times) : 0, alone];
}

function rotting(grid) {
  // step 3: every rotten orange waits in one queue
  const rows = grid.length, cols = grid[0].length;
  const when = Array.from({ length: rows }, () => Array(cols).fill(-1));
  const q = [];
  let fresh = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] === 2) {
        when[r][c] = 0;
        q.push([r, c]);
      } else if (grid[r][c] === 1) fresh++;
    }
  }
  let minutes = 0;
  for (let head = 0; head < q.length; head++) {
    const [r, c] = q[head];
    for (const [dr, dc] of STEPS) {
      const a = r + dr, b = c + dc;
      if (a < 0 || a >= rows || b < 0 || b >= cols) continue;
      if (grid[a][b] === 1 && when[a][b] === -1) {
        when[a][b] = when[r][c] + 1;
        minutes = when[a][b];
        fresh--;
        q.push([a, b]);
      }
    }
  }
  return [fresh ? -1 : minutes, q.length];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrongEach = 0, wrongQueue = 0, wrongAlone = 0;
for (let t = 0; t < 300; t++) {
  const rows = 1 + rnd(5), cols = 1 + rnd(6);
  const grid = [];
  for (let r = 0; r < rows; r++) {
    const row = [];
    for (let c = 0; c < cols; c++) row.push(rnd(3));
    grid.push(row);
  }
  const want = rotSlow(grid);
  const [answer, alone] = rotEach(grid);
  if (answer !== want) wrongEach++;
  if (rotting(grid)[0] !== want) wrongQueue++;
  // the tempting rule: the slowest of the separate searches
  if (want !== -1 && alone.length && Math.max(...alone) !== want)
    wrongAlone++;
}
console.log("300 random grids: separate searches wrong on", wrongEach);
console.log("300 random grids: one queue wrong on", wrongQueue);
console.log("the slowest of the separate searches would be wrong on",
  wrongAlone);
const n = 200;
const grid = Array.from({ length: n }, () => Array(n).fill(1));
grid[0][0] = 2;
const [answer, visits] = rotting(grid);
console.log(n, "by", n, "one corner:", answer, "minutes,", visits,
  "visits");
```

```text
300 random grids: separate searches wrong on 0
300 random grids: one queue wrong on 0
the slowest of the separate searches would be wrong on 69
200 by 200 one corner: 398 minutes, 40000 visits
```

````

> [!pitfall] Starting one search per rotten orange and taking the slowest is wrong whenever two oranges share the work. Above it fails on 69 of 300 crates. Also stop counting when the last fresh orange rots: a loop that counts a minute for the round in which nothing rots reports one minute too many.

[Solve Rotting Oranges](/practice/code/rotting-oranges/). Its statement wants only the final minute, so the program above can drop the table of times.

## Distance of nearest cell · The same search for every cell

Take a grid of 0s and 1s. For every cell, how many steps up, down, left or right lead to the nearest 1? Nothing blocks the way. This is rotting oranges with every cell passable and the full table of times as the answer.

### By hand

Fill in the distances for this grid.

| Row | Column 0 | 1 | 2 | 3 |
|---|---|---|---|---|
| 0 | 0 | 0 | 0 | 1 |
| 1 | 0 | 0 | 0 | 0 |
| 2 | 1 | 0 | 0 | 0 |

<details><summary>Check the table</summary>

Row 0 reads 2, 2, 1, 0: the cell at (0, 1) is two steps from the 1 in the top right and three from the one at the bottom left. Row 1 reads 1, 2, 2, 1. Row 2 reads 0, 1, 2, 2.

</details>

### Step 1 · Measure every cell against every 1

For each cell, compute the distance to every 1 and keep the smallest. With no walls the distance between (r, c) and (a, b) is |r − a| + |c − b|. The cost is cells times ones. The two 1s and 12 cells here need 24 looks. A 100 by 100 grid with 1,000 ones needs 10,000,000.

````carousel

```python
def nearest_slow(grid):
    # every cell measures its distance to every 1
    ones = [(r, c) for r, row in enumerate(grid)
            for c, v in enumerate(row) if v]
    looks = 0
    out = []
    for r, row in enumerate(grid):
        line = []
        for c in range(len(row)):
            best = None
            for a, b in ones:
                looks += 1
                d = abs(r - a) + abs(c - b)
                if best is None or d < best:
                    best = d
            line.append(best)
        out.append(line)
    return out, looks


tiles = [[0, 0, 0, 1], [0, 0, 0, 0], [1, 0, 0, 0]]
dist, looks = nearest_slow(tiles)
for row in dist:
    print(*row)
print("looks", looks)
cells, ones = 100 * 100, 1000
print("100 by 100 with", ones, "ones would need", cells * ones, "looks")
```

```text
2 2 1 0
1 2 2 1
0 1 2 2
looks 24
100 by 100 with 1000 ones would need 10000000 looks
```

<!-- slide -->

```javascript
function nearestSlow(grid) {
  // every cell measures its distance to every 1
  const ones = [];
  grid.forEach((row, r) => row.forEach((v, c) => {
    if (v) ones.push([r, c]);
  }));
  let looks = 0;
  const out = grid.map((row, r) => row.map((_, c) => {
    let best = null;
    for (const [a, b] of ones) {
      looks++;
      const d = Math.abs(r - a) + Math.abs(c - b);
      if (best === null || d < best) best = d;
    }
    return best;
  }));
  return [out, looks];
}

const tiles = [[0, 0, 0, 1], [0, 0, 0, 0], [1, 0, 0, 0]];
const [dist, looks] = nearestSlow(tiles);
for (const row of dist) console.log(...row);
console.log("looks", looks);
const cells = 100 * 100, ones = 1000;
console.log("100 by 100 with", ones, "ones would need", cells * ones,
  "looks");
```

```text
2 2 1 0
1 2 2 1
0 1 2 2
looks 24
100 by 100 with 1000 ones would need 10000000 looks
```

````

### Step 2 · Let every 1 start the search

The observation is the one from the crate: put all the 1s in the queue at distance 0 and run the ordinary loop. A cell's distance is set the first time any 1 reaches it, and that is the shortest one. Each cell enters the queue once and looks at four neighbours.

````carousel

```python
from collections import deque

STEPS = ((1, 0), (-1, 0), (0, 1), (0, -1))


# Step 2, the finished version
def nearest(grid):
    rows, cols = len(grid), len(grid[0])
    dist = [[-1] * cols for _ in range(rows)]
    q = deque()
    for r in range(rows):
        for c in range(cols):
            if grid[r][c]:
                dist[r][c] = 0
                q.append((r, c))
    checks = 0
    while q:
        r, c = q.popleft()
        for dr, dc in STEPS:
            checks += 1
            a, b = r + dr, c + dc
            if 0 <= a < rows and 0 <= b < cols and dist[a][b] == -1:
                dist[a][b] = dist[r][c] + 1
                q.append((a, b))
    return dist, checks


tiles = [[0, 0, 0, 1], [0, 0, 0, 0], [1, 0, 0, 0]]
dist, checks = nearest(tiles)
for row in dist:
    print(*row)
print("neighbour checks", checks)
```

```text
2 2 1 0
1 2 2 1
0 1 2 2
neighbour checks 48
```

<!-- slide -->

```javascript
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Step 2, the finished version
function nearest(grid) {
  const rows = grid.length, cols = grid[0].length;
  const dist = Array.from({ length: rows }, () => Array(cols).fill(-1));
  const q = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c]) {
        dist[r][c] = 0;
        q.push([r, c]);
      }
    }
  }
  let checks = 0;
  for (let head = 0; head < q.length; head++) {
    const [r, c] = q[head];
    for (const [dr, dc] of STEPS) {
      checks++;
      const a = r + dr, b = c + dc;
      if (a >= 0 && a < rows && b >= 0 && b < cols && dist[a][b] === -1) {
        dist[a][b] = dist[r][c] + 1;
        q.push([a, b]);
      }
    }
  }
  return [dist, checks];
}

const tiles = [[0, 0, 0, 1], [0, 0, 0, 0], [1, 0, 0, 0]];
const [dist, checks] = nearest(tiles);
for (const row of dist) console.log(...row);
console.log("neighbour checks", checks);
```

```text
2 2 1 0
1 2 2 1
0 1 2 2
neighbour checks 48
```

````

Be honest about the cost on a grid this small: the slow way reads 24 entries and the search makes 48 neighbour checks. The comparison turns on the size. The check below runs both on 300 random grids and on a 100 by 100 grid with 1,000 ones.

````carousel

```python
from collections import deque

STEPS = ((1, 0), (-1, 0), (0, 1), (0, -1))


def nearest_slow(grid):
    # the reference: every cell measures its distance to every 1
    ones = [(r, c) for r, row in enumerate(grid)
            for c, v in enumerate(row) if v]
    return [[min(abs(r - a) + abs(c - b) for a, b in ones)
             for c in range(len(row))] for r, row in enumerate(grid)]


def nearest(grid):
    rows, cols = len(grid), len(grid[0])
    dist = [[-1] * cols for _ in range(rows)]
    q = deque()
    for r in range(rows):
        for c in range(cols):
            if grid[r][c]:
                dist[r][c] = 0
                q.append((r, c))
    checks = 0
    while q:
        r, c = q.popleft()
        for dr, dc in STEPS:
            checks += 1
            a, b = r + dr, c + dc
            if 0 <= a < rows and 0 <= b < cols and dist[a][b] == -1:
                dist[a][b] = dist[r][c] + 1
                q.append((a, b))
    return dist, checks


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = 0
for _ in range(300):
    rows, cols = 1 + rnd(5), 1 + rnd(6)
    grid = [[1 if rnd(5) == 0 else 0 for _ in range(cols)]
            for _ in range(rows)]
    grid[rnd(rows)][rnd(cols)] = 1      # at least one 1
    wrong += nearest(grid)[0] != nearest_slow(grid)
print("300 random matrices: wrong on", wrong)
n = 100
grid = [[1 if (r * n + c) % 10 == 3 else 0 for c in range(n)]
        for r in range(n)]
ones = sum(map(sum, grid))
dist, checks = nearest(grid)
print(n, "by", n, "with", ones, "ones: queue", checks, "checks, slow way",
      n * n * ones, "looks")
```

```text
300 random matrices: wrong on 0
100 by 100 with 1000 ones: queue 40000 checks, slow way 10000000 looks
```

<!-- slide -->

```javascript
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function nearestSlow(grid) {
  // the reference: every cell measures its distance to every 1
  const ones = [];
  grid.forEach((row, r) => row.forEach((v, c) => {
    if (v) ones.push([r, c]);
  }));
  return grid.map((row, r) => row.map((_, c) =>
    Math.min(...ones.map(([a, b]) => Math.abs(r - a) + Math.abs(c - b)))));
}

function nearest(grid) {
  const rows = grid.length, cols = grid[0].length;
  const dist = Array.from({ length: rows }, () => Array(cols).fill(-1));
  const q = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c]) {
        dist[r][c] = 0;
        q.push([r, c]);
      }
    }
  }
  let checks = 0;
  for (let head = 0; head < q.length; head++) {
    const [r, c] = q[head];
    for (const [dr, dc] of STEPS) {
      checks++;
      const a = r + dr, b = c + dc;
      if (a >= 0 && a < rows && b >= 0 && b < cols && dist[a][b] === -1) {
        dist[a][b] = dist[r][c] + 1;
        q.push([a, b]);
      }
    }
  }
  return [dist, checks];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrong = 0;
for (let t = 0; t < 300; t++) {
  const rows = 1 + rnd(5), cols = 1 + rnd(6);
  const grid = [];
  for (let r = 0; r < rows; r++) {
    const row = [];
    for (let c = 0; c < cols; c++) row.push(rnd(5) === 0 ? 1 : 0);
    grid.push(row);
  }
  grid[rnd(rows)][rnd(cols)] = 1;      // at least one 1
  const got = JSON.stringify(nearest(grid)[0]);
  if (got !== JSON.stringify(nearestSlow(grid))) wrong++;
}
console.log("300 random matrices: wrong on", wrong);
const n = 100;
const grid = [];
for (let r = 0; r < n; r++) {
  const row = [];
  for (let c = 0; c < n; c++) row.push((r * n + c) % 10 === 3 ? 1 : 0);
  grid.push(row);
}
const ones = grid.flat().reduce((a, b) => a + b, 0);
const checks = nearest(grid)[1];
console.log(n, "by", n, "with", ones, "ones: queue", checks,
  "checks, slow way", n * n * ones, "looks");
```

```text
300 random matrices: wrong on 0
100 by 100 with 1000 ones: queue 40000 checks, slow way 10000000 looks
```

````

[Solve Distance of nearest cell](/practice/code/distance-of-nearest-cell/). Check each neighbour's bounds before indexing: Python lets a negative index wrap round to the other side.

## Valid Path · A graph you never write down

A rectangle has its corners at (0, 0) and (x, y). You may stand only on points with whole-number coordinates. Some circles of one radius r sit in the rectangle. A point is blocked if it lies inside a circle or on its edge. In a move you go to any of the 8 neighbouring points. Can you get from (0, 0) to (x, y)?

The vertices are the free points, and the edges are the eight moves from a point. You never store the edges: adding −1, 0 or 1 to each coordinate lists a point's neighbours. The only data to prepare is which points are blocked.

### By hand

In a 6 by 4 rectangle, two circles of radius 1 are centred at (3, 0) and (3, 4). Is there a way across? What happens if a third circle of radius 1 is centred at (3, 2)?

![The 7 by 5 points of the rectangle. Eight points near the two circles are blocked. A route runs from the bottom left corner through (3, 2) to the top right corner.](images/circles.svg)

<details><summary>Find the gap</summary>

The circles block (2, 0), (3, 0), (4, 0), (3, 1) at the bottom and (3, 3), (2, 4), (3, 4), (4, 4) at the top. The point (3, 2) is free, so a route goes through it. A third circle centred at (3, 2) blocks (3, 1), (3, 2) and (3, 3) as well. Every point of column 3 is then blocked and no route exists.

</details>

### Step 1 · Ask every circle each time a point is looked at

A breadth-first search from (0, 0). Each time it looks at a neighbour it asks every circle whether that point is blocked. A blocked point is never marked as seen, so each of its neighbours asks about it again, up to 8 times.

````carousel

```python
from collections import deque


def valid_slow(x, y, r, circles):
    # a point asks every circle each time a search looks at it
    tests = 0

    def blocked(px, py):
        nonlocal tests
        for cx, cy in circles:
            tests += 1
            if (px - cx) ** 2 + (py - cy) ** 2 <= r * r:
                return True
        return False

    if blocked(0, 0) or blocked(x, y):
        return False, tests
    seen = {(0, 0)}
    q = deque([(0, 0)])
    while q:
        px, py = q.popleft()
        if (px, py) == (x, y):
            return True, tests
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                nx, ny = px + dx, py + dy
                if 0 <= nx <= x and 0 <= ny <= y and (nx, ny) not in seen:
                    if not blocked(nx, ny):
                        seen.add((nx, ny))
                        q.append((nx, ny))
    return False, tests


two = [(3, 0), (3, 4)]
print("two circles:", valid_slow(6, 4, 1, two))
print("and one in the gap:", valid_slow(6, 4, 1, two + [(3, 2)]))
```

```text
two circles: (True, 95)
and one in the gap: (False, 75)
```

<!-- slide -->

```javascript
function validSlow(x, y, r, circles) {
  // a point asks every circle each time a search looks at it
  let tests = 0;
  function blocked(px, py) {
    for (const [cx, cy] of circles) {
      tests++;
      if ((px - cx) ** 2 + (py - cy) ** 2 <= r * r) return true;
    }
    return false;
  }

  if (blocked(0, 0) || blocked(x, y)) return [false, tests];
  const seen = new Set(["0,0"]);
  const q = [[0, 0]];
  for (let head = 0; head < q.length; head++) {
    const [px, py] = q[head];
    if (px === x && py === y) return [true, tests];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const nx = px + dx, ny = py + dy;
        if (nx < 0 || nx > x || ny < 0 || ny > y) continue;
        if (seen.has(nx + "," + ny) || blocked(nx, ny)) continue;
        seen.add(nx + "," + ny);
        q.push([nx, ny]);
      }
    }
  }
  return [false, tests];
}

function show([ok, tests]) {
  return "(" + (ok ? "True" : "False") + ", " + tests + ")";
}
const two = [[3, 0], [3, 4]];
console.log("two circles:", show(validSlow(6, 4, 1, two)));
console.log("and one in the gap:",
  show(validSlow(6, 4, 1, two.concat([[3, 2]]))));
```

```text
two circles: (True, 95)
and one in the gap: (False, 75)
```

````

### Step 2 · Fill a table of blocked points once

Ask each point about each circle exactly once and keep the answers in a table. The search then reads one table cell per neighbour. The test count is (x + 1)(y + 1) times the number of circles: 10,201,000 for the largest rectangle with 1,000 circles.

````carousel

```python
from collections import deque


def search(x, y, blocked):
    if blocked[0][0] or blocked[x][y]:
        return False
    seen = [[False] * (y + 1) for _ in range(x + 1)]
    seen[0][0] = True
    q = deque([(0, 0)])
    while q:
        px, py = q.popleft()
        if (px, py) == (x, y):
            return True
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                nx, ny = px + dx, py + dy
                if 0 <= nx <= x and 0 <= ny <= y:
                    if not seen[nx][ny] and not blocked[nx][ny]:
                        seen[nx][ny] = True
                        q.append((nx, ny))
    return False


def valid_table(x, y, r, circles):
    # step 2: ask each point about each circle once, keep the answers
    tests = 0
    blocked = [[False] * (y + 1) for _ in range(x + 1)]
    for px in range(x + 1):
        for py in range(y + 1):
            for cx, cy in circles:
                tests += 1
                if (px - cx) ** 2 + (py - cy) ** 2 <= r * r:
                    blocked[px][py] = True
    return search(x, y, blocked), tests


two = [(3, 0), (3, 4)]
print("two circles:", valid_table(6, 4, 1, two))
print("and one in the gap:", valid_table(6, 4, 1, two + [(3, 2)]))
points, circles = 101 * 101, 1000
print("100 by 100 with", circles, "circles:", points * circles, "tests")
```

```text
two circles: (True, 70)
and one in the gap: (False, 105)
100 by 100 with 1000 circles: 10201000 tests
```

<!-- slide -->

```javascript
function blank(x, y) {
  return Array.from({ length: x + 1 }, () => Array(y + 1).fill(false));
}

function search(x, y, blocked) {
  if (blocked[0][0] || blocked[x][y]) return false;
  const seen = blank(x, y);
  seen[0][0] = true;
  const q = [[0, 0]];
  for (let head = 0; head < q.length; head++) {
    const [px, py] = q[head];
    if (px === x && py === y) return true;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const nx = px + dx, ny = py + dy;
        if (nx < 0 || nx > x || ny < 0 || ny > y) continue;
        if (!seen[nx][ny] && !blocked[nx][ny]) {
          seen[nx][ny] = true;
          q.push([nx, ny]);
        }
      }
    }
  }
  return false;
}

function validTable(x, y, r, circles) {
  // step 2: ask each point about each circle once, keep the answers
  let tests = 0;
  const blocked = blank(x, y);
  for (let px = 0; px <= x; px++) {
    for (let py = 0; py <= y; py++) {
      for (const [cx, cy] of circles) {
        tests++;
        const close = (px - cx) ** 2 + (py - cy) ** 2 <= r * r;
        if (close) blocked[px][py] = true;
      }
    }
  }
  return [search(x, y, blocked), tests];
}

function show([ok, tests]) {
  return "(" + (ok ? "True" : "False") + ", " + tests + ")";
}
const two = [[3, 0], [3, 4]];
console.log("two circles:", show(validTable(6, 4, 1, two)));
console.log("and one in the gap:",
  show(validTable(6, 4, 1, two.concat([[3, 2]]))));
const points = 101 * 101, circles = 1000;
console.log("100 by 100 with", circles, "circles:", points * circles,
  "tests");
```

```text
two circles: (True, 70)
and one in the gap: (False, 105)
100 by 100 with 1000 circles: 10201000 tests
```

````

### Step 3 · Let each circle mark only its own square

A circle of radius r can only block points within r of its centre in each direction. Visit just those (2r + 1)² points, clipped to the rectangle, and test them. Everything outside the square is untouched. This is the finished version of the table. The search itself is unchanged.

````carousel

```python
from collections import deque


def search(x, y, blocked):
    if blocked[0][0] or blocked[x][y]:
        return False
    seen = [[False] * (y + 1) for _ in range(x + 1)]
    seen[0][0] = True
    q = deque([(0, 0)])
    while q:
        px, py = q.popleft()
        if (px, py) == (x, y):
            return True
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                nx, ny = px + dx, py + dy
                if 0 <= nx <= x and 0 <= ny <= y:
                    if not seen[nx][ny] and not blocked[nx][ny]:
                        seen[nx][ny] = True
                        q.append((nx, ny))
    return False


# Step 3, the finished version
def valid_path(x, y, r, circles):
    # each circle marks only the points inside its own square
    tests = 0
    blocked = [[False] * (y + 1) for _ in range(x + 1)]
    for cx, cy in circles:
        for px in range(max(0, cx - r), min(x, cx + r) + 1):
            for py in range(max(0, cy - r), min(y, cy + r) + 1):
                tests += 1
                if (px - cx) ** 2 + (py - cy) ** 2 <= r * r:
                    blocked[px][py] = True
    return search(x, y, blocked), tests


two = [(3, 0), (3, 4)]
print("two circles:", valid_path(6, 4, 1, two))
print("and one in the gap:", valid_path(6, 4, 1, two + [(3, 2)]))
```

```text
two circles: (True, 12)
and one in the gap: (False, 21)
```

<!-- slide -->

```javascript
function blank(x, y) {
  return Array.from({ length: x + 1 }, () => Array(y + 1).fill(false));
}

function search(x, y, blocked) {
  if (blocked[0][0] || blocked[x][y]) return false;
  const seen = blank(x, y);
  seen[0][0] = true;
  const q = [[0, 0]];
  for (let head = 0; head < q.length; head++) {
    const [px, py] = q[head];
    if (px === x && py === y) return true;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const nx = px + dx, ny = py + dy;
        if (nx < 0 || nx > x || ny < 0 || ny > y) continue;
        if (!seen[nx][ny] && !blocked[nx][ny]) {
          seen[nx][ny] = true;
          q.push([nx, ny]);
        }
      }
    }
  }
  return false;
}

// Step 3, the finished version
function validPath(x, y, r, circles) {
  // each circle marks only the points inside its own square
  let tests = 0;
  const blocked = blank(x, y);
  for (const [cx, cy] of circles) {
    for (let px = Math.max(0, cx - r); px <= Math.min(x, cx + r); px++) {
      for (let py = Math.max(0, cy - r); py <= Math.min(y, cy + r); py++) {
        tests++;
        const close = (px - cx) ** 2 + (py - cy) ** 2 <= r * r;
        if (close) blocked[px][py] = true;
      }
    }
  }
  return [search(x, y, blocked), tests];
}

function show([ok, tests]) {
  return "(" + (ok ? "True" : "False") + ", " + tests + ")";
}
const two = [[3, 0], [3, 4]];
console.log("two circles:", show(validPath(6, 4, 1, two)));
console.log("and one in the gap:",
  show(validPath(6, 4, 1, two.concat([[3, 2]]))));
```

```text
two circles: (True, 12)
and one in the gap: (False, 21)
```

````

The check runs the three versions on 300 random rectangles and counts the tests on a 100 by 100 rectangle with 150 circles.

````carousel

```python
from collections import deque


def search(x, y, blocked):
    # blocked(px, py) says whether a point touches a circle
    if blocked(0, 0) or blocked(x, y):
        return False
    seen = {(0, 0)}
    q = deque([(0, 0)])
    while q:
        px, py = q.popleft()
        if (px, py) == (x, y):
            return True
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                nx, ny = px + dx, py + dy
                if 0 <= nx <= x and 0 <= ny <= y and (nx, ny) not in seen:
                    if not blocked(nx, ny):
                        seen.add((nx, ny))
                        q.append((nx, ny))
    return False


def slow(x, y, r, circles):
    # step 1: ask every circle each time
    return search(x, y, lambda px, py: any(
        (px - cx) ** 2 + (py - cy) ** 2 <= r * r for cx, cy in circles))


def table(x, y, r, circles):
    # step 2: one table, every point against every circle
    hit = {(px, py) for px in range(x + 1) for py in range(y + 1)
           for cx, cy in circles
           if (px - cx) ** 2 + (py - cy) ** 2 <= r * r}
    return search(x, y, lambda px, py: (px, py) in hit)


def paint(x, y, r, circles):
    # step 3: each circle marks only the points of its own square
    hit = set()
    for cx, cy in circles:
        for px in range(max(0, cx - r), min(x, cx + r) + 1):
            for py in range(max(0, cy - r), min(y, cy + r) + 1):
                if (px - cx) ** 2 + (py - cy) ** 2 <= r * r:
                    hit.add((px, py))
    return search(x, y, lambda px, py: (px, py) in hit)


seed = 7


def rnd(m):
    global seed
    seed = (seed * 7919 + 13) % 1000003
    return seed % m


wrong_table = wrong_paint = yes = 0
for _ in range(300):
    w, h, r = 2 + rnd(7), 2 + rnd(7), 1 + rnd(2)
    circles = [(rnd(w + 1), rnd(h + 1)) for _ in range(rnd(5))]
    want = slow(w, h, r, circles)
    yes += want
    wrong_table += table(w, h, r, circles) != want
    wrong_paint += paint(w, h, r, circles) != want
print("300 random rectangles,", yes, "with a path")
print("table wrong on", wrong_table, "; painting wrong on", wrong_paint)

side, count, r = 100, 150, 3
circles = [(rnd(side + 1), rnd(side + 1)) for _ in range(count)]
print("100 by 100,", count, "circles of radius", r, "-> path",
      paint(side, side, r, circles))
print("tests: table", (side + 1) ** 2 * count, "; painting at most",
      count * (2 * r + 1) ** 2)
```

```text
300 random rectangles, 127 with a path
table wrong on 0 ; painting wrong on 0
100 by 100, 150 circles of radius 3 -> path True
tests: table 1530150 ; painting at most 7350
```

<!-- slide -->

```javascript
function search(x, y, blocked) {
  // blocked(px, py) says whether a point touches a circle
  if (blocked(0, 0) || blocked(x, y)) return false;
  const seen = new Set(["0,0"]);
  const q = [[0, 0]];
  for (let head = 0; head < q.length; head++) {
    const [px, py] = q[head];
    if (px === x && py === y) return true;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const nx = px + dx, ny = py + dy;
        if (nx < 0 || nx > x || ny < 0 || ny > y) continue;
        if (seen.has(nx + "," + ny) || blocked(nx, ny)) continue;
        seen.add(nx + "," + ny);
        q.push([nx, ny]);
      }
    }
  }
  return false;
}

function touches(px, py, cx, cy, r) {
  return (px - cx) ** 2 + (py - cy) ** 2 <= r * r;
}

function slow(x, y, r, circles) {
  // step 1: ask every circle each time
  return search(x, y, (px, py) =>
    circles.some(([cx, cy]) => touches(px, py, cx, cy, r)));
}

function table(x, y, r, circles) {
  // step 2: one table, every point against every circle
  const hit = new Set();
  for (let px = 0; px <= x; px++)
    for (let py = 0; py <= y; py++)
      for (const [cx, cy] of circles)
        if (touches(px, py, cx, cy, r)) hit.add(px + "," + py);
  return search(x, y, (px, py) => hit.has(px + "," + py));
}

function paint(x, y, r, circles) {
  // step 3: each circle marks only the points of its own square
  const hit = new Set();
  for (const [cx, cy] of circles)
    for (let px = Math.max(0, cx - r); px <= Math.min(x, cx + r); px++)
      for (let py = Math.max(0, cy - r); py <= Math.min(y, cy + r); py++)
        if (touches(px, py, cx, cy, r)) hit.add(px + "," + py);
  return search(x, y, (px, py) => hit.has(px + "," + py));
}

let seed = 7;
function rnd(m) {
  seed = (seed * 7919 + 13) % 1000003;
  return seed % m;
}

let wrongTable = 0, wrongPaint = 0, yes = 0;
for (let t = 0; t < 300; t++) {
  const w = 2 + rnd(7), h = 2 + rnd(7), r = 1 + rnd(2);
  const circles = [];
  const count = rnd(5);
  for (let k = 0; k < count; k++) circles.push([rnd(w + 1), rnd(h + 1)]);
  const want = slow(w, h, r, circles);
  if (want) yes++;
  if (table(w, h, r, circles) !== want) wrongTable++;
  if (paint(w, h, r, circles) !== want) wrongPaint++;
}
console.log("300 random rectangles,", yes, "with a path");
console.log("table wrong on", wrongTable, "; painting wrong on",
  wrongPaint);

const side = 100, count = 150, r = 3;
const circles = [];
for (let k = 0; k < count; k++) {
  circles.push([rnd(side + 1), rnd(side + 1)]);
}
console.log("100 by 100,", count, "circles of radius", r, "-> path",
  paint(side, side, r, circles) ? "True" : "False");
console.log("tests: table", (side + 1) ** 2 * count, "; painting at most",
  count * (2 * r + 1) ** 2);
```

```text
300 random rectangles, 127 with a path
table wrong on 0 ; painting wrong on 0
100 by 100, 150 circles of radius 3 -> path True
tests: table 1530150 ; painting at most 7350
```

````

> [!pitfall] Three details are tested. A point exactly r from a centre is blocked, so use ≤ and not <. The eight moves include the diagonals: two blocked points that touch only at a corner do not seal a gap. The circle can poke outside the rectangle: clip its square to 0 … x and 0 … y, or a negative index wraps round in Python and blocks the wrong points.

[Solve Valid Path](/practice/code/valid-path/).

## Cycle in Undirected Graph · A marked stop that is not your parent

Now the roads are two-way. A cycle leaves a stop, follows distinct roads and comes back. Take six stops with roads 1–2, 2–3, 3–4, 4–5 and 2–4. Stop 6 has no road.

![Six stops. The roads 2-3, 3-4 and 2-4 form a triangle, and stop 6 is alone.](images/cycle.svg)

### By hand

Take away one road at a time. For which roads can its two ends still reach each other without it?

<details><summary>Find the roads on a cycle</summary>

Only the three roads of the triangle 2–3–4. Without 2–3 you still go 2 → 4 → 3, and the same for the other two. Without 1–2 stop 1 is cut off, and without 4–5 stop 5 is. A road whose ends stay connected without it lies on a cycle, so the map has one.

</details>

### Step 1 · Remove every road and look for another way

This is the by-hand test as a program: for each road, search from one end without it and see whether the other end is reached. The search reads the road's entry in the adjacency lists, so it reads entries, including those of the removed road.

````carousel

```python
def cycle_slow(n, edges):
    # drop each road in turn: are its two ends still connected?
    adj = [[] for _ in range(n + 1)]
    for k, (u, v) in enumerate(edges):
        adj[u].append((v, k))
        adj[v].append((u, k))
    reads = 0
    on_cycle = []
    for skip, (a, b) in enumerate(edges):
        seen, stack = {a}, [a]
        while stack:
            u = stack.pop()
            for v, k in adj[u]:
                reads += 1
                if k != skip and v not in seen:
                    seen.add(v)
                    stack.append(v)
        on_cycle.append(b in seen)
    return on_cycle, reads


roads = [(1, 2), (2, 3), (3, 4), (4, 5), (2, 4)]
flags, reads = cycle_slow(6, roads)
for (u, v), flag in zip(roads, flags):
    print(u, v, "still connected without it:", flag)
print("cycle:", any(flags), "after", reads, "entries read")
path = [(i, i + 1) for i in range(1, 400)]
print("a path of 400 stops:", cycle_slow(400, path)[1], "entries read")
```

```text
1 2 still connected without it: False
2 3 still connected without it: True
3 4 still connected without it: True
4 5 still connected without it: False
2 4 still connected without it: True
cycle: True after 40 entries read
a path of 400 stops: 159201 entries read
```

<!-- slide -->

```javascript
function cycleSlow(n, edges) {
  // drop each road in turn: are its two ends still connected?
  const adj = Array.from({ length: n + 1 }, () => []);
  edges.forEach(([u, v], k) => {
    adj[u].push([v, k]);
    adj[v].push([u, k]);
  });
  let reads = 0;
  const onCycle = [];
  edges.forEach(([a, b], skip) => {
    const seen = new Set([a]), stack = [a];
    while (stack.length) {
      const u = stack.pop();
      for (const [v, k] of adj[u]) {
        reads++;
        if (k !== skip && !seen.has(v)) {
          seen.add(v);
          stack.push(v);
        }
      }
    }
    onCycle.push(seen.has(b));
  });
  return [onCycle, reads];
}

const roads = [[1, 2], [2, 3], [3, 4], [4, 5], [2, 4]];
const [flags, reads] = cycleSlow(6, roads);
roads.forEach(([u, v], i) => {
  console.log(u, v, "still connected without it:",
    flags[i] ? "True" : "False");
});
console.log("cycle:", flags.some(Boolean) ? "True" : "False", "after",
  reads, "entries read");
const path = [];
for (let i = 1; i < 400; i++) path.push([i, i + 1]);
console.log("a path of 400 stops:", cycleSlow(400, path)[1],
  "entries read");
```

```text
1 2 still connected without it: False
2 3 still connected without it: True
3 4 still connected without it: True
4 5 still connected without it: False
2 4 still connected without it: True
cycle: True after 40 entries read
a path of 400 stops: 159201 entries read
```

````

The cost is roads times (stops + roads). Five roads and 40 entries here. A path of 400 stops has no cycle at all and still needs 159,201 entries, because every road is tested.

### Step 2 · Mark stops and remember who found them

One traversal finds a cycle if it keeps the parent of each stop. Mark a stop when it is first met and remember which stop found it. Every road that finds a new stop is a tree road, so the tree roads alone never form a cycle. Every other road leads to a stop that has been met before by another way. That road, with the tree routes behind its two ends, closes a cycle.

Reading a stop's own entry list always reaches the road it was found along: that neighbour is marked, because it is the parent. So the rule has two parts: ignore the parent, and treat any other marked neighbour as a cycle.

| Entry read | Marked? | Parent? | Decision |
|---|---|---|---|
| 1 reads 2 | no | no | mark 2, parent 1 |
| 2 reads 1 | yes | yes | skip |
| 2 reads 3 | no | no | mark 3, parent 2 |
| 2 reads 4 | no | no | mark 4, parent 2 |
| 4 reads 3 | yes | no | cycle |

<!-- play: cycle-parent -->

````carousel

```python
# Step 2, the finished version
def has_cycle(n, edges):
    adj = [[] for _ in range(n + 1)]
    for u, v in edges:
        adj[u].append(v)
        adj[v].append(u)
    seen = [False] * (n + 1)
    parent = [0] * (n + 1)
    reads = 0
    for start in range(1, n + 1):
        if seen[start]:
            continue
        seen[start] = True
        stack = [start]
        while stack:
            u = stack.pop()
            for v in adj[u]:
                reads += 1
                if v == parent[u]:
                    continue
                if seen[v]:
                    return True, (u, v), reads
                seen[v] = True
                parent[v] = u
                stack.append(v)
    return False, None, reads


roads = [(1, 2), (2, 3), (3, 4), (4, 5), (2, 4)]
print(has_cycle(6, roads))
print(has_cycle(6, roads[:4]))
path = [(i, i + 1) for i in range(1, 400)]
print("a path of 400 stops:", has_cycle(400, path)[2], "entries read")
```

```text
(True, (4, 3), 5)
(False, None, 8)
a path of 400 stops: 798 entries read
```

<!-- slide -->

```javascript
// Step 2, the finished version
function hasCycle(n, edges) {
  const adj = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of edges) {
    adj[u].push(v);
    adj[v].push(u);
  }
  const seen = Array(n + 1).fill(false);
  const parent = Array(n + 1).fill(0);
  let reads = 0;
  for (let start = 1; start <= n; start++) {
    if (seen[start]) continue;
    seen[start] = true;
    const stack = [start];
    while (stack.length) {
      const u = stack.pop();
      for (const v of adj[u]) {
        reads++;
        if (v === parent[u]) continue;
        if (seen[v]) return [true, [u, v], reads];
        seen[v] = true;
        parent[v] = u;
        stack.push(v);
      }
    }
  }
  return [false, null, reads];
}

function show([found, clash, reads]) {
  const pair = clash ? "(" + clash.join(", ") + ")" : "None";
  const word = found ? "True" : "False";
  return "(" + word + ", " + pair + ", " + reads + ")";
}
const roads = [[1, 2], [2, 3], [3, 4], [4, 5], [2, 4]];
console.log(show(hasCycle(6, roads)));
console.log(show(hasCycle(6, roads.slice(0, 4))));
const path = [];
for (let i = 1; i < 400; i++) path.push([i, i + 1]);
console.log("a path of 400 stops:", hasCycle(400, path)[2],
  "entries read");
```

```text
(True, (4, 3), 5)
(False, None, 8)
a path of 400 stops: 798 entries read
```

````

Every stop is marked once and every road is read twice: O(stops + roads) time, with a stack and not recursion so that a path of 100,000 stops cannot overflow. The first run stops after 5 reads at the clash (4, 3). The second map has 4 roads, which are 8 entries, and all 8 are read before the search ends with no cycle. On a path of 400 stops the same work is 798 entries, against 159,201.

### Step 3 · Count the roads

A forest of n stops in g groups has exactly n − g roads: every tree on k stops has k − 1. Any road beyond that joins two stops that are already in one group, and so closes a cycle. The program counts groups and compares.

````carousel

```python
def count_groups(n, edges):
    adj = [[] for _ in range(n + 1)]
    for u, v in edges:
        adj[u].append(v)
        adj[v].append(u)
    seen = [False] * (n + 1)
    groups = 0
    for start in range(1, n + 1):
        if seen[start]:
            continue
        groups += 1
        seen[start] = True
        stack = [start]
        while stack:
            u = stack.pop()
            for v in adj[u]:
                if not seen[v]:
                    seen[v] = True
                    stack.append(v)
    return groups


# Step 3: a forest has exactly n - groups roads
def has_cycle_count(n, edges):
    return len(edges) > n - count_groups(n, edges)


roads = [(1, 2), (2, 3), (3, 4), (4, 5), (2, 4)]
for rows in (roads, roads[:4]):
    groups = count_groups(6, rows)
    print(len(rows), "roads, 6 stops,", groups, "groups: a forest has",
          6 - groups, "roads ->", has_cycle_count(6, rows))
```

```text
5 roads, 6 stops, 2 groups: a forest has 4 roads -> True
4 roads, 6 stops, 2 groups: a forest has 4 roads -> False
```

<!-- slide -->

```javascript
function countGroups(n, edges) {
  const adj = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of edges) {
    adj[u].push(v);
    adj[v].push(u);
  }
  const seen = Array(n + 1).fill(false);
  let groups = 0;
  for (let start = 1; start <= n; start++) {
    if (seen[start]) continue;
    groups++;
    seen[start] = true;
    const stack = [start];
    while (stack.length) {
      const u = stack.pop();
      for (const v of adj[u]) {
        if (!seen[v]) {
          seen[v] = true;
          stack.push(v);
        }
      }
    }
  }
  return groups;
}

// Step 3: a forest has exactly n - groups roads
function hasCycleCount(n, edges) {
  return edges.length > n - countGroups(n, edges);
}

const roads = [[1, 2], [2, 3], [3, 4], [4, 5], [2, 4]];
for (const rows of [roads, roads.slice(0, 4)]) {
  const groups = countGroups(6, rows);
  console.log(rows.length, "roads, 6 stops,", groups,
    "groups: a forest has", 6 - groups, "roads ->",
    hasCycleCount(6, rows) ? "True" : "False");
}
```

```text
5 roads, 6 stops, 2 groups: a forest has 4 roads -> True
4 roads, 6 stops, 2 groups: a forest has 4 roads -> False
```

````

Here 6 stops in 2 groups allow 4 roads and the map has 5, so there is a cycle. The four-road map also has 2 groups and exactly 4 roads, so it is a forest.

The check runs all three versions on 300 random maps and counts how often forgetting the parent would be wrong.

````carousel

```python
def cycle_slow(n, edges):
    # step 1: drop each road in turn, are its ends still connected?
    adj = [[] for _ in range(n + 1)]
    for k, (u, v) in enumerate(edges):
        adj[u].append((v, k))
        adj[v].append((u, k))
    for skip, (a, b) in enumerate(edges):
        seen, stack = {a}, [a]
        while stack:
            u = stack.pop()
            for v, k in adj[u]:
                if k != skip and v not in seen:
                    seen.add(v)
                    stack.append(v)
        if b in seen:
            return True
    return False


def has_cycle(n, edges, check_parent=True):
    # step 2: a marked neighbour that is not the stop we came from
    adj = [[] for _ in range(n + 1)]
    for u, v in edges:
        adj[u].append(v)
        adj[v].append(u)
    seen = [False] * (n + 1)
    parent = [0] * (n + 1)
    for start in range(1, n + 1):
        if seen[start]:
            continue
        seen[start] = True
        stack = [start]
        while stack:
            u = stack.pop()
            for v in adj[u]:
                if check_parent and v == parent[u]:
                    continue
                if seen[v]:
                    return True
                seen[v] = True
                parent[v] = u
                stack.append(v)
    return False


def has_cycle_count(n, edges):
    # step 3: more roads than a forest on n stops can have
    adj = [[] for _ in range(n + 1)]
    for u, v in edges:
        adj[u].append(v)
        adj[v].append(u)
    seen = [False] * (n + 1)
    groups = 0
    for start in range(1, n + 1):
        if seen[start]:
            continue
        groups += 1
        seen[start] = True
        stack = [start]
        while stack:
            for v in adj[stack.pop()]:
                if not seen[v]:
                    seen[v] = True
                    stack.append(v)
    return len(edges) > n - groups


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong_parent = wrong_count = no_parent = cycles = 0
for _ in range(300):
    n = 2 + rnd(7)
    edges, used = [], set()
    for _ in range(rnd(12)):
        u, v = 1 + rnd(n), 1 + rnd(n)
        if u != v and (min(u, v), max(u, v)) not in used:
            used.add((min(u, v), max(u, v)))
            edges.append((u, v))
    want = cycle_slow(n, edges)
    cycles += want
    wrong_parent += has_cycle(n, edges) != want
    wrong_count += has_cycle_count(n, edges) != want
    no_parent += has_cycle(n, edges, False) != want
print("300 random graphs,", cycles, "with a cycle")
print("parent check wrong on", wrong_parent, "; counting rule wrong on",
      wrong_count)
print("forgetting the parent would be wrong on", no_parent)
```

```text
300 random graphs, 95 with a cycle
parent check wrong on 0 ; counting rule wrong on 0
forgetting the parent would be wrong on 179
```

<!-- slide -->

```javascript
function cycleSlow(n, edges) {
  // step 1: drop each road in turn, are its ends still connected?
  const adj = Array.from({ length: n + 1 }, () => []);
  edges.forEach(([u, v], k) => {
    adj[u].push([v, k]);
    adj[v].push([u, k]);
  });
  for (let skip = 0; skip < edges.length; skip++) {
    const [a, b] = edges[skip];
    const seen = new Set([a]), stack = [a];
    while (stack.length) {
      const u = stack.pop();
      for (const [v, k] of adj[u]) {
        if (k !== skip && !seen.has(v)) {
          seen.add(v);
          stack.push(v);
        }
      }
    }
    if (seen.has(b)) return true;
  }
  return false;
}

function hasCycle(n, edges, checkParent = true) {
  // step 2: a marked neighbour that is not the stop we came from
  const adj = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of edges) {
    adj[u].push(v);
    adj[v].push(u);
  }
  const seen = Array(n + 1).fill(false);
  const parent = Array(n + 1).fill(0);
  for (let start = 1; start <= n; start++) {
    if (seen[start]) continue;
    seen[start] = true;
    const stack = [start];
    while (stack.length) {
      const u = stack.pop();
      for (const v of adj[u]) {
        if (checkParent && v === parent[u]) continue;
        if (seen[v]) return true;
        seen[v] = true;
        parent[v] = u;
        stack.push(v);
      }
    }
  }
  return false;
}

function hasCycleCount(n, edges) {
  // step 3: more roads than a forest on n stops can have
  const adj = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of edges) {
    adj[u].push(v);
    adj[v].push(u);
  }
  const seen = Array(n + 1).fill(false);
  let groups = 0;
  for (let start = 1; start <= n; start++) {
    if (seen[start]) continue;
    groups++;
    seen[start] = true;
    const stack = [start];
    while (stack.length) {
      for (const v of adj[stack.pop()]) {
        if (!seen[v]) {
          seen[v] = true;
          stack.push(v);
        }
      }
    }
  }
  return edges.length > n - groups;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrongParent = 0, wrongCount = 0, noParent = 0, cycles = 0;
for (let t = 0; t < 300; t++) {
  const n = 2 + rnd(7);
  const edges = [], used = new Set();
  const tries = rnd(12);
  for (let k = 0; k < tries; k++) {
    const u = 1 + rnd(n), v = 1 + rnd(n);
    const key = Math.min(u, v) + "," + Math.max(u, v);
    if (u !== v && !used.has(key)) {
      used.add(key);
      edges.push([u, v]);
    }
  }
  const want = cycleSlow(n, edges);
  if (want) cycles++;
  if (hasCycle(n, edges) !== want) wrongParent++;
  if (hasCycleCount(n, edges) !== want) wrongCount++;
  if (hasCycle(n, edges, false) !== want) noParent++;
}
console.log("300 random graphs,", cycles, "with a cycle");
console.log("parent check wrong on", wrongParent,
  "; counting rule wrong on", wrongCount);
console.log("forgetting the parent would be wrong on", noParent);
```

```text
300 random graphs, 95 with a cycle
parent check wrong on 0 ; counting rule wrong on 0
forgetting the parent would be wrong on 179
```

````

> [!pitfall] Forgetting the parent says "cycle" for every map that has a road: above it is wrong on 179 of 300. Skipping the parent *stop* is also not enough when the same road may be listed twice: two roads between the same pair are a cycle of length two, and both entries lead to the parent. The problem promises no repeated roads. Skip the road's own number, as Step 1 does, if yours can repeat.

[Solve Cycle in Undirected Graph](/practice/code/cycle-in-undirected-graph/).

## Coloring a Cycle Graph · Parity decides

A cycle graph is a ring: stop i is joined to stop i + 1 and stop n to stop 1. Paint the stops so that joined stops differ. What is the fewest colours?

![A ring of five stops painted 1, 2, 1, 2 and then a third colour, and a ring of six painted 1, 2, 1, 2, 1, 2.](images/cycle-colours.svg)

### By hand

Paint a ring of 5 stops with two colours. Where does it fail? What about 6?

<details><summary>Walk round the ring</summary>

Give stop 1 colour A. Stop 2 must be B, stop 3 A, stop 4 B. Stop 5 touches stop 4 (B) and stop 1 (A), so it needs a third colour. With 6 stops, stop 6 is B and stop 1 is A, so the ring closes and two colours are enough.

</details>

### Step 1 · Try every painting

Try every way to paint the stops with one colour, then two, then three. The first colour count with a valid painting is the answer. Counting the paintings tried shows what this costs.

````carousel

```python
def colours_slow(n):
    # try every way to paint the n stops with 1 colour, then 2, then 3...
    tried = 0
    for k in range(1, n + 1):
        for code in range(k ** n):
            paint = [(code // k ** i) % k for i in range(n)]
            tried += 1
            if all(paint[i] != paint[(i + 1) % n] for i in range(n)):
                return k, tried


for n in range(3, 9):
    k, tried = colours_slow(n)
    print(n, "stops:", k, "colours, after", tried, "paintings")
print("31 stops with 3 colours:", 3 ** 31, "paintings to try")
```

```text
3 stops: 3 colours, after 15 paintings
4 stops: 2 colours, after 7 paintings
5 stops: 3 colours, after 66 paintings
6 stops: 2 colours, after 23 paintings
7 stops: 3 colours, after 405 paintings
8 stops: 2 colours, after 87 paintings
31 stops with 3 colours: 617673396283947 paintings to try
```

<!-- slide -->

```javascript
function coloursSlow(n) {
  // try every way to paint the n stops with 1 colour, then 2, then 3...
  let tried = 0;
  for (let k = 1; k <= n; k++) {
    for (let code = 0; code < k ** n; code++) {
      const paint = [];
      for (let i = 0; i < n; i++) paint.push(Math.floor(code / k ** i) % k);
      tried++;
      const ok = paint.every((p, i) => p !== paint[(i + 1) % n]);
      if (ok) return [k, tried];
    }
  }
}

for (let n = 3; n < 9; n++) {
  const [k, tried] = coloursSlow(n);
  console.log(n, "stops:", k, "colours, after", tried, "paintings");
}
console.log("31 stops with 3 colours:", 3 ** 31, "paintings to try");
```

```text
3 stops: 3 colours, after 15 paintings
4 stops: 2 colours, after 7 paintings
5 stops: 3 colours, after 66 paintings
6 stops: 2 colours, after 23 paintings
7 stops: 3 colours, after 405 paintings
8 stops: 2 colours, after 87 paintings
31 stops with 3 colours: 617673396283947 paintings to try
```

````

For 31 stops the third colour alone allows 617,673,396,283,947 paintings. The pattern in the answers is the point: 3, 2, 3, 2, 3, 2.

### Step 2 · Walk round the ring

With two colours there is no choice. Stop 1 is A, so stop 2 must be B, and so on: odd stops are A and even stops are B. The walk meets stop 1 again after n steps. If n is even the last stop is B and the ring closes. If n is odd the last stop is A, the same as stop 1, so two colours fail on every odd ring. Three always work: paint the last stop with a third colour, which differs from its two neighbours. The answer depends only on whether n is even.

````carousel

```python
# Step 2, the finished version
def cycle_colours(n):
    return 2 if n % 2 == 0 else 3


def paint_round(n):
    # walk round the cycle, alternating 1 and 2; an odd cycle ends in a 3
    paint = [1 + i % 2 for i in range(n)]
    if n % 2 == 1:
        paint[-1] = 3
    return paint


for n in (5, 6):
    paint = paint_round(n)
    ok = all(paint[i] != paint[(i + 1) % n] for i in range(n))
    print(n, "stops:", *paint, "| neighbours differ:", ok,
          "| colours:", cycle_colours(n))
print("one million stops:", cycle_colours(1000000),
      "; 999999 stops:", cycle_colours(999999))
```

```text
5 stops: 1 2 1 2 3 | neighbours differ: True | colours: 3
6 stops: 1 2 1 2 1 2 | neighbours differ: True | colours: 2
one million stops: 2 ; 999999 stops: 3
```

<!-- slide -->

```javascript
// Step 2, the finished version
function cycleColours(n) {
  return n % 2 === 0 ? 2 : 3;
}

function paintRound(n) {
  // walk round the cycle, alternating 1 and 2; an odd cycle ends in a 3
  const paint = Array.from({ length: n }, (_, i) => 1 + (i % 2));
  if (n % 2 === 1) paint[n - 1] = 3;
  return paint;
}

for (const n of [5, 6]) {
  const paint = paintRound(n);
  const ok = paint.every((p, i) => p !== paint[(i + 1) % n]);
  console.log(n, "stops:", ...paint, "| neighbours differ:",
    ok ? "True" : "False", "| colours:", cycleColours(n));
}
console.log("one million stops:", cycleColours(1000000),
  "; 999999 stops:", cycleColours(999999));
```

```text
5 stops: 1 2 1 2 3 | neighbours differ: True | colours: 3
6 stops: 1 2 1 2 1 2 | neighbours differ: True | colours: 2
one million stops: 2 ; 999999 stops: 3
```

````

The check compares the parity rule with the paintings for rings of 3 to 9 stops.

````carousel

```python
def colours_slow(n):
    # the reference: try every painting with 1 colour, then 2, then 3...
    for k in range(1, n + 1):
        for code in range(k ** n):
            paint = [(code // k ** i) % k for i in range(n)]
            if all(paint[i] != paint[(i + 1) % n] for i in range(n)):
                return k


def cycle_colours(n):
    return 2 if n % 2 == 0 else 3


wrong = 0
for n in range(3, 10):
    wrong += cycle_colours(n) != colours_slow(n)
print("cycles of 3 to 9 stops: wrong on", wrong)
```

```text
cycles of 3 to 9 stops: wrong on 0
```

<!-- slide -->

```javascript
function coloursSlow(n) {
  // the reference: try every painting with 1 colour, then 2, then 3...
  for (let k = 1; k <= n; k++) {
    for (let code = 0; code < k ** n; code++) {
      const paint = [];
      for (let i = 0; i < n; i++) paint.push(Math.floor(code / k ** i) % k);
      if (paint.every((p, i) => p !== paint[(i + 1) % n])) return k;
    }
  }
}

function cycleColours(n) {
  return n % 2 === 0 ? 2 : 3;
}

let wrong = 0;
for (let n = 3; n < 10; n++) {
  if (cycleColours(n) !== coloursSlow(n)) wrong++;
}
console.log("cycles of 3 to 9 stops: wrong on", wrong);
```

```text
cycles of 3 to 9 stops: wrong on 0
```

````

[Solve Coloring a Cycle Graph](/practice/code/coloring-a-cycle-graph/).

## Check Bipartite Graph · Two teams, or an odd cycle

A graph is **bipartite** if the stops can be split into two teams so that every road joins different teams. The ring above says when that is possible for one cycle: when its length is even. For any graph the answer is the same: it is bipartite exactly when it has no odd cycle.

### By hand

Roads: 1–2, 2–3, 3–4, 4–1 and 4–5. Split the five stops into teams A and B. Then add the road 2–4 and try again.

![A square 1, 2, 3, 4 with a tail to stop 5, split into two teams. With the road 2-4 added, stops 2 and 4 are on the same team.](images/teams.svg)

<details><summary>Check the split</summary>

Put 1 and 3 and 5 on team A and 2 and 4 on team B: every road joins an A and a B. With 2–4 added, stops 2 and 4 are both forced onto team B: stop 2 is a neighbour of 1, which is on team A, and so is stop 4. The triangle 2–3–4 is an odd cycle, so no split exists.

</details>

### Step 1 · Try every split

Each stop is on team A or B, so there are 2^n splits. Try them all and ask whether every road joins different teams. The loop stops at the first split that works. A graph with no split must try all of them.

````carousel

```python
def bipartite_slow(n, edges):
    # try every way to split the stops into two teams
    tried = 0
    for mask in range(2 ** n):
        tried += 1
        if all((mask >> (u - 1)) % 2 != (mask >> (v - 1)) % 2
               for u, v in edges):
            return True, tried
    return False, tried


square = [(1, 2), (2, 3), (3, 4), (4, 1), (4, 5)]
print(bipartite_slow(5, square))
print(bipartite_slow(5, square + [(2, 4)]))
print("40 stops with no split:", 2 ** 40, "splits to try")
```

```text
(True, 11)
(False, 32)
40 stops with no split: 1099511627776 splits to try
```

<!-- slide -->

```javascript
function bipartiteSlow(n, edges) {
  // try every way to split the stops into two teams
  let tried = 0;
  for (let mask = 0; mask < 2 ** n; mask++) {
    tried++;
    const team = (stop) => (mask >> (stop - 1)) & 1;
    if (edges.every(([u, v]) => team(u) !== team(v))) return [true, tried];
  }
  return [false, tried];
}

function show([ok, tried]) {
  return "(" + (ok ? "True" : "False") + ", " + tried + ")";
}
const square = [[1, 2], [2, 3], [3, 4], [4, 1], [4, 5]];
console.log(show(bipartiteSlow(5, square)));
console.log(show(bipartiteSlow(5, square.concat([[2, 4]]))));
console.log("40 stops with no split:", 2 ** 40, "splits to try");
```

```text
(True, 11)
(False, 32)
40 stops with no split: 1099511627776 splits to try
```

````

The first graph is split after 11 tries and the second needs all 32. For 40 stops the count is 1,099,511,627,776.

### Step 2 · One stop decides the rest

Put one stop on team A. Its neighbours must be on team B. Their neighbours must be on team A. Nothing is a guess: each stop's team is forced by the stop that reached it. So run a breadth-first search, give every new stop the team opposite to the one it came from, and look for a road that joins two stops of the same team. That road with the two search routes behind its ends is an odd cycle.

A graph with several groups needs one search per group: start again from every stop that has no team. A road from a stop to itself joins a stop to its own team and is always a clash.

<!-- play: two-teams -->

````carousel

```python
from collections import deque


# Step 2, the finished version
def two_teams(n, edges):
    adj = [[] for _ in range(n + 1)]
    for u, v in edges:
        adj[u].append(v)
        adj[v].append(u)
    team = [0] * (n + 1)
    reads = 0
    for start in range(1, n + 1):
        if team[start]:
            continue
        team[start] = 1
        q = deque([start])
        while q:
            u = q.popleft()
            for v in adj[u]:
                reads += 1
                if team[v] == 0:
                    team[v] = 3 - team[u]
                    q.append(v)
                elif team[v] == team[u]:
                    return None, (u, v), reads
    return team[1:], None, reads


square = [(1, 2), (2, 3), (3, 4), (4, 1), (4, 5)]
print(two_teams(5, square))
print(two_teams(5, square + [(2, 4)]))
print(two_teams(4, [(1, 2), (3, 3)]))
```

```text
([1, 2, 1, 2, 1], None, 10)
(None, (2, 4), 5)
(None, (3, 3), 3)
```

<!-- slide -->

```javascript
// Step 2, the finished version
function twoTeams(n, edges) {
  const adj = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of edges) {
    adj[u].push(v);
    adj[v].push(u);
  }
  const team = Array(n + 1).fill(0);
  let reads = 0;
  for (let start = 1; start <= n; start++) {
    if (team[start]) continue;
    team[start] = 1;
    const q = [start];
    for (let head = 0; head < q.length; head++) {
      const u = q[head];
      for (const v of adj[u]) {
        reads++;
        if (team[v] === 0) {
          team[v] = 3 - team[u];
          q.push(v);
        } else if (team[v] === team[u]) {
          return [null, [u, v], reads];
        }
      }
    }
  }
  return [team.slice(1), null, reads];
}

function show([teams, clash, reads]) {
  const t = teams ? "[" + teams.join(", ") + "]" : "None";
  const c = clash ? "(" + clash.join(", ") + ")" : "None";
  return "(" + t + ", " + c + ", " + reads + ")";
}
const square = [[1, 2], [2, 3], [3, 4], [4, 1], [4, 5]];
console.log(show(twoTeams(5, square)));
console.log(show(twoTeams(5, square.concat([[2, 4]]))));
console.log(show(twoTeams(4, [[1, 2], [3, 3]])));
```

```text
([1, 2, 1, 2, 1], None, 10)
(None, (2, 4), 5)
(None, (3, 3), 3)
```

````

Each stop is queued once and each road read twice: O(stops + roads). In the output the first graph gets the teams 1, 2, 1, 2, 1 after 10 reads. The second stops at the clash between stops 2 and 4 after 5 reads. The last line is a map with a road from stop 3 to itself: the search reads stop 1, then stop 3 finds its own team on the other end, after 3 reads.

````carousel

```python
from collections import deque


def bipartite_slow(n, edges):
    # the reference: try every way to split the stops into two teams
    for mask in range(2 ** n):
        if all((mask >> (u - 1)) % 2 != (mask >> (v - 1)) % 2
               for u, v in edges):
            return True
    return False


def two_teams(n, edges):
    adj = [[] for _ in range(n + 1)]
    for u, v in edges:
        adj[u].append(v)
        adj[v].append(u)
    team = [0] * (n + 1)
    reads = 0
    for start in range(1, n + 1):
        if team[start]:
            continue
        team[start] = 1
        q = deque([start])
        while q:
            u = q.popleft()
            for v in adj[u]:
                reads += 1
                if team[v] == 0:
                    team[v] = 3 - team[u]
                    q.append(v)
                elif team[v] == team[u]:
                    return False, reads
    return True, reads


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = splits = 0
for _ in range(300):
    n = 1 + rnd(8)
    edges = [(1 + rnd(n), 1 + rnd(n)) for _ in range(rnd(10))]
    want = bipartite_slow(n, edges)
    splits += want
    wrong += two_teams(n, edges)[0] != want
print("300 random graphs,", splits, "can be split: wrong on", wrong)
for n in (100000, 99999):
    ring = [(i, i % n + 1) for i in range(1, n + 1)]
    ok, reads = two_teams(n, ring)
    print("a ring of", n, "stops:", ok, "after", reads, "entries read")
```

```text
300 random graphs, 95 can be split: wrong on 0
a ring of 100000 stops: True after 200000 entries read
a ring of 99999 stops: False after 199996 entries read
```

<!-- slide -->

```javascript
function bipartiteSlow(n, edges) {
  // the reference: try every way to split the stops into two teams
  for (let mask = 0; mask < 2 ** n; mask++) {
    const team = (stop) => (mask >> (stop - 1)) & 1;
    if (edges.every(([u, v]) => team(u) !== team(v))) return true;
  }
  return false;
}

function twoTeams(n, edges) {
  const adj = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of edges) {
    adj[u].push(v);
    adj[v].push(u);
  }
  const team = Array(n + 1).fill(0);
  let reads = 0;
  for (let start = 1; start <= n; start++) {
    if (team[start]) continue;
    team[start] = 1;
    const q = [start];
    for (let head = 0; head < q.length; head++) {
      const u = q[head];
      for (const v of adj[u]) {
        reads++;
        if (team[v] === 0) {
          team[v] = 3 - team[u];
          q.push(v);
        } else if (team[v] === team[u]) {
          return [false, reads];
        }
      }
    }
  }
  return [true, reads];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrong = 0, splits = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(8);
  const edges = [];
  const count = rnd(10);
  for (let k = 0; k < count; k++) edges.push([1 + rnd(n), 1 + rnd(n)]);
  const want = bipartiteSlow(n, edges);
  if (want) splits++;
  if (twoTeams(n, edges)[0] !== want) wrong++;
}
console.log("300 random graphs,", splits, "can be split: wrong on", wrong);
for (const n of [100000, 99999]) {
  const ring = [];
  for (let i = 1; i <= n; i++) ring.push([i, (i % n) + 1]);
  const [ok, reads] = twoTeams(n, ring);
  console.log("a ring of", n, "stops:", ok ? "True" : "False", "after",
    reads, "entries read");
}
```

```text
300 random graphs, 95 can be split: wrong on 0
a ring of 100000 stops: True after 200000 entries read
a ring of 99999 stops: False after 199996 entries read
```

````

The check compares the search with the 2^n splits on 300 random maps with repeated roads and self-roads, then runs two rings of about 100,000 stops: the even one splits, the odd one finds its clash after 199,996 reads.

> [!pitfall] Starting only at stop 1 misses an odd cycle in another group. Marking a stop when it leaves the queue and not when it enters lets two stops queue it, which wastes time and, on a long ring, memory.

[Solve Check Bipartite Graph](/practice/code/check-bipartite-graph/). The site also has the same question on an adjacency list: [Is Graph Bipartite?](/practice/code/is-bipartite-graph/).

## Construct Roads · Count with the two teams

A kingdom has n cities and n − 1 two-way roads forming a tree: one route between any two cities. How many new roads can be built so that the kingdom can still be split into two teams? Each new road joins two cities that have no road yet.

### By hand

Roads: 1–2, 1–3, 1–4, 4–5, 4–6, 6–7. Split the cities into teams. Can you add 2–3? Can you add 2–5? How many roads can be added in all?

<details><summary>Count the pairs</summary>

Put 1 on team A. Then 2, 3 and 4 are on B, 5 and 6 are on A, and 7 is on B. Team A has 1, 5 and 6, team B has 2, 3, 4 and 7. A road 2–3 joins two cities of team B and closes the odd cycle 1–2–3. A road 2–5 joins B and A: the split stays valid. Pairs on opposite teams are 3 × 4 = 12. Six of them are the existing roads, so 6 new roads can be built.

</details>

### Step 1 · Add each missing road and test the whole map

For every pair of cities with no road, add the road, run the bipartite test from the previous section and count the pairs that pass. A pair passes on its own exactly when its ends are on opposite teams, and all such pairs can be built together, so the count is the answer.

````carousel

```python
from collections import deque


def is_bipartite(n, edges):
    adj = [[] for _ in range(n + 1)]
    for u, v in edges:
        adj[u].append(v)
        adj[v].append(u)
    team = [0] * (n + 1)
    for start in range(1, n + 1):
        if team[start]:
            continue
        team[start] = 1
        q = deque([start])
        while q:
            u = q.popleft()
            for v in adj[u]:
                if team[v] == 0:
                    team[v] = 3 - team[u]
                    q.append(v)
                elif team[v] == team[u]:
                    return False
    return True


def extra_roads_slow(n, edges):
    # for every pair with no road, add it and ask: still two teams?
    have = {(min(u, v), max(u, v)) for u, v in edges}
    tests = good = 0
    for u in range(1, n + 1):
        for v in range(u + 1, n + 1):
            if (u, v) in have:
                continue
            tests += 1
            good += is_bipartite(n, edges + [(u, v)])
    return good, tests


tree = [(1, 2), (1, 3), (1, 4), (4, 5), (4, 6), (6, 7)]
print("extra roads, bipartite tests:", extra_roads_slow(7, tree))
n = 100000
pairs = n * (n - 1) // 2 - (n - 1)
print("a path of", n, "stops:", pairs, "tests, each reading",
      2 * n, "entries")
```

```text
extra roads, bipartite tests: (6, 15)
a path of 100000 stops: 4999850001 tests, each reading 200000 entries
```

<!-- slide -->

```javascript
function isBipartite(n, edges) {
  const adj = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of edges) {
    adj[u].push(v);
    adj[v].push(u);
  }
  const team = Array(n + 1).fill(0);
  for (let start = 1; start <= n; start++) {
    if (team[start]) continue;
    team[start] = 1;
    const q = [start];
    for (let head = 0; head < q.length; head++) {
      const u = q[head];
      for (const v of adj[u]) {
        if (team[v] === 0) {
          team[v] = 3 - team[u];
          q.push(v);
        } else if (team[v] === team[u]) return false;
      }
    }
  }
  return true;
}

function extraRoadsSlow(n, edges) {
  // for every pair with no road, add it and ask: still two teams?
  const have = new Set(edges.map(([u, v]) => Math.min(u, v) + "," +
    Math.max(u, v)));
  let tests = 0, good = 0;
  for (let u = 1; u <= n; u++) {
    for (let v = u + 1; v <= n; v++) {
      if (have.has(u + "," + v)) continue;
      tests++;
      if (isBipartite(n, edges.concat([[u, v]]))) good++;
    }
  }
  return [good, tests];
}

const tree = [[1, 2], [1, 3], [1, 4], [4, 5], [4, 6], [6, 7]];
console.log("extra roads, bipartite tests: (" +
  extraRoadsSlow(7, tree).join(", ") + ")");
const n = 100000;
const pairs = (n * (n - 1)) / 2 - (n - 1);
console.log("a path of", n, "stops:", pairs, "tests, each reading",
  2 * n, "entries");
```

```text
extra roads, bipartite tests: (6, 15)
a path of 100000 stops: 4999850001 tests, each reading 200000 entries
```

````

Fifteen pairs have no road and 6 of them pass. The cost is one test per pair: for a path of 100,000 cities, 4,999,850,001 tests, each reading 200,000 entries.

### Step 2 · Colour once, then count

A tree has one split. Colour it with one search and count the cities on each team: a and b. Every pair on opposite teams could hold a road, which is a × b pairs, and the n − 1 roads that exist are among them.

````carousel

```python
from collections import deque


# Step 2, the finished version
def extra_roads(n, edges):
    adj = [[] for _ in range(n + 1)]
    for u, v in edges:
        adj[u].append(v)
        adj[v].append(u)
    team = [0] * (n + 1)
    team[1] = 1
    q = deque([1])
    while q:
        u = q.popleft()
        for v in adj[u]:
            if team[v] == 0:
                team[v] = 3 - team[u]
                q.append(v)
    a = team.count(1)
    b = team.count(2)
    return a * b - len(edges), a, b


tree = [(1, 2), (1, 3), (1, 4), (4, 5), (4, 6), (6, 7)]
print("extra roads, team sizes:", extra_roads(7, tree))
n = 100000
path = [(i, i + 1) for i in range(1, n)]
print("a path of", n, "stops:", extra_roads(n, path))
```

```text
extra roads, team sizes: (6, 3, 4)
a path of 100000 stops: (2499900001, 50000, 50000)
```

<!-- slide -->

```javascript
// Step 2, the finished version
function extraRoads(n, edges) {
  const adj = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of edges) {
    adj[u].push(v);
    adj[v].push(u);
  }
  const team = Array(n + 1).fill(0);
  team[1] = 1;
  const q = [1];
  for (let head = 0; head < q.length; head++) {
    const u = q[head];
    for (const v of adj[u]) {
      if (team[v] === 0) {
        team[v] = 3 - team[u];
        q.push(v);
      }
    }
  }
  const a = team.filter((t) => t === 1).length;
  const b = team.filter((t) => t === 2).length;
  return [a * b - edges.length, a, b];
}

const tree = [[1, 2], [1, 3], [1, 4], [4, 5], [4, 6], [6, 7]];
const [roads, a, b] = extraRoads(7, tree);
console.log("extra roads, team sizes: (" + [roads, a, b].join(", ") + ")");
const n = 100000;
const path = [];
for (let i = 1; i < n; i++) path.push([i, i + 1]);
const found = extraRoads(n, path).join(", ");
console.log("a path of", n, "stops: (" + found + ")");
```

```text
extra roads, team sizes: (6, 3, 4)
a path of 100000 stops: (2499900001, 50000, 50000)
```

````

The answer is a × b − (n − 1). The path of 100,000 cities has 50,000 on each team: 2,499,900,001 new roads, a number that needs more than 32 bits.

The check compares the formula with the slow way on 300 random trees, and runs a star.

````carousel

```python
from collections import deque


def is_bipartite(n, edges):
    adj = [[] for _ in range(n + 1)]
    for u, v in edges:
        adj[u].append(v)
        adj[v].append(u)
    team = [0] * (n + 1)
    for start in range(1, n + 1):
        if team[start]:
            continue
        team[start] = 1
        q = deque([start])
        while q:
            u = q.popleft()
            for v in adj[u]:
                if team[v] == 0:
                    team[v] = 3 - team[u]
                    q.append(v)
                elif team[v] == team[u]:
                    return False
    return True


def extra_roads_slow(n, edges):
    # the reference: add each missing road alone and test the whole map
    have = {(min(u, v), max(u, v)) for u, v in edges}
    good = 0
    for u in range(1, n + 1):
        for v in range(u + 1, n + 1):
            if (u, v) not in have:
                good += is_bipartite(n, edges + [(u, v)])
    return good


def extra_roads(n, edges):
    adj = [[] for _ in range(n + 1)]
    for u, v in edges:
        adj[u].append(v)
        adj[v].append(u)
    team = [0] * (n + 1)
    team[1] = 1
    q = deque([1])
    while q:
        u = q.popleft()
        for v in adj[u]:
            if team[v] == 0:
                team[v] = 3 - team[u]
                q.append(v)
    return team.count(1) * team.count(2) - len(edges)


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = 0
for _ in range(300):
    n = 1 + rnd(9)
    edges = [(1 + rnd(i), i + 1) for i in range(1, n)]
    wrong += extra_roads(n, edges) != extra_roads_slow(n, edges)
print("300 random trees: wrong on", wrong)
n = 100000
star = [(1, i) for i in range(2, n + 1)]
print("a star of", n, "stops:", extra_roads(n, star), "extra roads")
```

```text
300 random trees: wrong on 0
a star of 100000 stops: 0 extra roads
```

<!-- slide -->

```javascript
function isBipartite(n, edges) {
  const adj = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of edges) {
    adj[u].push(v);
    adj[v].push(u);
  }
  const team = Array(n + 1).fill(0);
  for (let start = 1; start <= n; start++) {
    if (team[start]) continue;
    team[start] = 1;
    const q = [start];
    for (let head = 0; head < q.length; head++) {
      const u = q[head];
      for (const v of adj[u]) {
        if (team[v] === 0) {
          team[v] = 3 - team[u];
          q.push(v);
        } else if (team[v] === team[u]) return false;
      }
    }
  }
  return true;
}

function extraRoadsSlow(n, edges) {
  // the reference: add each missing road alone and test the whole map
  const have = new Set(edges.map(([u, v]) => Math.min(u, v) + "," +
    Math.max(u, v)));
  let good = 0;
  for (let u = 1; u <= n; u++) {
    for (let v = u + 1; v <= n; v++) {
      if (!have.has(u + "," + v) && isBipartite(n, edges.concat([[u, v]])))
        good++;
    }
  }
  return good;
}

function extraRoads(n, edges) {
  const adj = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of edges) {
    adj[u].push(v);
    adj[v].push(u);
  }
  const team = Array(n + 1).fill(0);
  team[1] = 1;
  const q = [1];
  for (let head = 0; head < q.length; head++) {
    const u = q[head];
    for (const v of adj[u]) {
      if (team[v] === 0) {
        team[v] = 3 - team[u];
        q.push(v);
      }
    }
  }
  const a = team.filter((t) => t === 1).length;
  return a * team.filter((t) => t === 2).length - edges.length;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrong = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(9);
  const edges = [];
  for (let i = 1; i < n; i++) edges.push([1 + rnd(i), i + 1]);
  if (extraRoads(n, edges) !== extraRoadsSlow(n, edges)) wrong++;
}
console.log("300 random trees: wrong on", wrong);
const n = 100000;
const star = [];
for (let i = 2; i <= n; i++) star.push([1, i]);
console.log("a star of", n, "stops:", extraRoads(n, star), "extra roads");
```

```text
300 random trees: wrong on 0
a star of 100000 stops: 0 extra roads
```

````

A star has one centre on one team and everything else on the other, so no pair of cities is left to join: 0 extra roads for 100,000 stops.

[Solve Construct Roads](/practice/code/construct-roads/).

## Cheat sheet

| If the question asks for | Keep | Watch for |
|---|---|---|
| Time until everything is reached from several starts | One queue with every source at distance 0 | Count minutes by layers; a cut-off cell is −1 |
| Distance to the nearest of many targets | The same queue seeded with all targets | Bounds before indexing; no diagonals |
| Search a space defined by a rule | The rule as a function and a table of blocked points | ≤ for touching; clip the squares |
| A cycle in an undirected graph | Parent of each stop | Several groups; repeated roads |
| Two teams | Team of each stop, opposite to the stop it came from | A new search per group; self-roads |
| Colour a ring | Parity of its length | 3 colours for an odd ring |

## Practice

**1.** Add the road 5–6 to the six-stop cycle example. Is there still a cycle? Does the counting rule agree?

<details><summary>Check the roads</summary>

Yes, the triangle 2–3–4 is still there. Six roads on 6 stops with 1 group gives 6 > 6 − 1 = 5, so the rule says cycle too.

</details>

**2.** A grid has a single 1 in the middle of a 5 by 5 grid. Which cells have distance 4?

<details><summary>Check the corners</summary>

The four corners: each is two rows and two columns from the centre.

</details>

**3.** A tree has 10 cities and its teams hold 4 and 6 cities. How many roads can be added?

<details><summary>Check the count</summary>

4 × 6 − 9 = 15.

</details>

**4.** Ring road with 1,000,001 stops. How many colours?

<details><summary>Check the parity</summary>

Three. The number of stops is odd.

</details>

## Project · A map checker

Read a list of two-way roads. Report the number of groups, whether any group has a cycle, and whether the whole map splits into two teams. If it does not, print the three stops of one odd cycle, or the stops from the clash to the start. Test a ring of 5, a ring of 6, a tree, a forest of three trees and a map with one self-road. Shuffle the roads and check the three answers do not change.

## Interview questions

> [!interview] Why does Rotten Oranges start every rotten orange in the queue?
> The minute an orange rots is its distance from the nearest rotten one. A queue seeded with all of them at time 0 gives every cell the distance to its nearest source the first time it is reached, in one pass of O(rows × columns).

> [!interview] How do you find a cycle in an undirected graph?
> Search and remember each stop's parent. A neighbour that is marked and is not the parent was reached by another route, so a cycle exists. Start a new search in every group.

> [!interview] When is a graph bipartite?
> Exactly when it has no cycle of odd length. A breadth-first search with alternating teams finds the split or the road that breaks it.

> [!interview] What does the counting rule for cycles need?
> The number of groups. A forest on n stops with g groups has n − g roads, and every extra road closes a cycle.

## Quiz

1. What time does a rotten orange in the starting queue have?
2. In a multi-source search, what does the first time a cell is reached tell you?
3. In an undirected search, which marked neighbour is not a cycle?
4. How many colours does a ring of 8 stops need? A ring of 9?
5. A tree has teams of 2 and 5 cities. How many roads can be added?
6. Which test says that a point is blocked by a circle?

<details><summary>Check all six answers</summary>

1. Zero. The oranges that are rotten at the start are the layer at distance 0.
2. The distance to the nearest source. Later arrivals are never shorter.
3. The parent: the road you came along.
4. Two for 8 stops. Three for 9.
5. 2 × 5 − 6 = 4.
6. (px − cx)² + (py − cy)² ≤ r². The edge counts as blocked.

</details>

[Take the full 16-question quiz with explanations](/practice/quiz/graphs-2/)

## Glossary

- **Multi-source search** — a breadth-first search whose queue starts with several vertices, all at distance 0.
- **Parent** — the stop that first reached another stop in a search.
- **Cycle** — a route that returns to its starting stop without using a road twice.
- **Bipartite graph** — a graph whose stops can be split into two teams so that every road joins the two teams.
- **Odd cycle** — a cycle with an odd number of roads; it is the only thing that prevents a split.
- **Implicit graph** — a graph whose neighbours come from a rule, not from stored lists.

## Practice problems for this lecture

| Problem | What to work out | Level | |
|---|---|---|---|
| Rotten Oranges | Minutes until no fresh orange is left | Medium | [Solve it now](/practice/code/rotting-oranges/) |
| Coloring a Cycle Graph | Colours for a ring | Very Easy | [Solve it now](/practice/code/coloring-a-cycle-graph/) |
| Check Bipartite Graph | Two teams or an odd cycle | Medium | [Solve it now](/practice/code/check-bipartite-graph/) |
| Construct Roads | Roads a tree can still take | Easy | [Solve it now](/practice/code/construct-roads/) |
| Cycle in Undirected Graph | A marked stop that is not the parent | Easy | [Solve it now](/practice/code/cycle-in-undirected-graph/) |
| Valid Path | Search points outside the circles | Medium | [Solve it now](/practice/code/valid-path/) |
| Distance of nearest cell | Distance to the nearest 1 for every cell | Medium | [Solve it now](/practice/code/distance-of-nearest-cell/) |

## Go deeper on the site

- [Lecture 80 on the problem map](/practice/problem-map/#lecture-80)
- [Graphs 1](../07-graphs-1/README.md)
- [Queues](../../06-advanced-dsa-3/01-queues/README.md)

## Further reading & sources

- [CP-Algorithms · Check whether a graph is bipartite](https://cp-algorithms.com/graph/bipartite-check.html)
- [Wikipedia · Bipartite graph](https://en.wikipedia.org/wiki/Bipartite_graph)
- [Wikipedia · Forest (graph theory)](https://en.wikipedia.org/wiki/Forest_(graph_theory))
- [Wikipedia · Breadth-first search](https://en.wikipedia.org/wiki/Breadth-first_search)

## Next

Previous: [Graphs 1](../07-graphs-1/README.md) · Next: [Graphs 3](../09-graphs-3/README.md) · Track overview: [Track: Advanced DSA 4](../README.md)
