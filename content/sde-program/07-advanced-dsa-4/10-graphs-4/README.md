# Graphs 4

<!-- hero: graphs -->
**Track 07: Advanced DSA 4 · Lecture 82 of 182 · Day 85** · Prerequisites: [Graphs 1](../07-graphs-1/README.md) (lecture 79): a queue-based search in layers and the groups of a graph; [Queues and Deques](../../06-advanced-dsa-3/02-queues-and-deques/README.md) (lecture 61): a double-ended queue; [Heaps 1](../../06-advanced-dsa-3/09-heaps-1/README.md) (lecture 68): a heap with push and pop

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/07-advanced-dsa-4/10-graphs-4.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Count in layers.** A knight finds the fewest jumps with a queue: **512 looks** on an 8 by 8 board, where trying every sequence of jumps takes 3,423 calls for one answer. On 300 by 300 the answer, 200 jumps, costs 720,000 looks.
> 2. **Pick the container by what a move costs.** Costs of 1: a queue. Costs of 0 or 1: a double-ended queue, **900 pops** and no heap moves on a 30 by 30 corridor, where a heap makes 8,601 moves and sweeping the grid makes 738,000 looks. Any cost: a heap.
> 3. **Give every group a leader.** For 1,000 students who are all friends of student 1, relabelling costs **999,000 looks**, following pointers 498,501 steps, and shortening the path while you search 998.
> 4. **Sort the bridges, skip the loops.** The cheapest network of five islands costs **11** after looking at 7 bridges, where trying every set of 4 takes 35 sets. At 10,000 islands and 100,000 bridges, scanning for the cheapest each round is 999,900,000 looks.
> 5. **Decide equal weights together.** An edge is in some cheapest tree when lighter edges do not already join its ends: 49 edge reads for 7 edges, and deciding edges one at a time is **wrong on 58 of 300** graphs. Every fast loop here was checked against the slow way: **0 wrong**.

## Roadmap

Two questions sound alike. A knight in the corner of a board asks for the fewest jumps to another square. A walker crossing a map of walls asks for the fewest walls to break. Both want the cheapest route, but a plain queue answers only the first. A third question is of another kind. Five islands, seven offered bridges: which bridges do you build so that every island is joined, at the least total cost? This lecture is about the two meanings of "cheapest": the cheapest route and the cheapest network.

After this lecture you will be able to

- Find the fewest jumps on a board with a search by layers, and explain when the answer is -1.
- Choose a queue, a double-ended queue or a heap by what one move costs.
- Keep merging groups with union-find: a leader for each group, with the path shortened as you look it up.
- Build the cheapest network that joins everything (Kruskal's algorithm) and tell when it cannot be done.
- Decide which edges can be in a minimum spanning tree, even when weights tie.
- Say, for each problem, what the slow way costs and what one observation removes the cost.

Graphs 3 teaches union-find and Dijkstra's algorithm in full, and Graphs 5 teaches minimum spanning trees with Prim's algorithm as well. Several problems of this day need the small versions of those tools first, so each is built here in a few lines, in the order the problems need it.

> [!key] Shortest-path searches differ in what one step costs: a queue serves steps that cost 1, a double-ended queue serves steps that cost 0 or 1, and a heap serves any non-negative cost. The cheapest network is another question: sort the edges and keep each one that joins two groups of a union-find.

## Knight On Chess Board · Count the jumps

A board is a graph. Each square is a vertex and each legal knight jump is an edge, so every edge costs one jump. That is the case Graphs 1 solved with a queue, and here the vertices are made of a row and a column.

### By hand

A knight stands in the corner (1, 1) of a 3 by 3 board. How many jumps take it to the opposite corner (3, 3)? Can it ever land on the middle square (2, 2)?

<details><summary>Answer</summary>

Four jumps: (1, 1), (2, 3), (3, 1), (1, 2), (3, 3). The middle square cannot be reached. Every jump from it leaves the board, and a jump is the same in both directions, so no square on the board can jump onto it. The knight just walks round the outer ring.

</details>

### Step 1 · Try every sequence of jumps

Ask "can the knight arrive in exactly k jumps?" for k = 0, 1, 2 and so on, and answer it by trying every sequence of k jumps. The first k that works is the answer. Each program prints its **calls**. The corner-to-corner trip on 8 by 8 needs 6 jumps and 3,423 calls. Each extra jump multiplies the work by about six, as the last three lines show, and on a 300 by 300 board the corner-to-corner answer is 200 jumps.

````carousel

```python
JUMPS = [(1, 2), (2, 1), (-1, 2), (-2, 1),
         (1, -2), (2, -1), (-1, -2), (-2, -1)]
calls = 0


def reach(rows, cols, r, c, target, left):
    # does some sequence of exactly `left` jumps end on the target?
    global calls
    calls += 1
    if left == 0:
        return (r, c) == target
    for dr, dc in JUMPS:
        nr, nc = r + dr, c + dc
        if 1 <= nr <= rows and 1 <= nc <= cols:
            if reach(rows, cols, nr, nc, target, left - 1):
                return True
    return False


def moves_slow(rows, cols, start, target, cap):
    # try 0 jumps, then 1 jump, then 2 jumps, ... until one works
    for k in range(cap + 1):
        if reach(rows, cols, start[0], start[1], target, k):
            return k
    return -1


for rows, cols, target in ((3, 3, (3, 3)), (8, 8, (1, 2)), (8, 8, (8, 8))):
    calls = 0
    k = moves_slow(rows, cols, (1, 1), target, 12)
    print(rows, "by", cols, "to", target, ":", k, "moves,", calls, "calls")
for k in (3, 5, 7):
    calls = 0
    reach(8, 8, 1, 1, (0, 0), k)
    print("every sequence of", k, "jumps from a corner:", calls, "calls")
```

```text
3 by 3 to (3, 3) : 4 moves, 34 calls
8 by 8 to (1, 2) : 3 moves, 49 calls
8 by 8 to (8, 8) : 6 moves, 3423 calls
every sequence of 3 jumps from a corner: 79 calls
every sequence of 5 jumps from a corner: 2835 calls
every sequence of 7 jumps from a corner: 102839 calls
```

<!-- slide -->

```javascript
const JUMPS = [[1, 2], [2, 1], [-1, 2], [-2, 1],
  [1, -2], [2, -1], [-1, -2], [-2, -1]];
let calls = 0;

function reach(rows, cols, r, c, target, left) {
  // does some sequence of exactly `left` jumps end on the target?
  calls++;
  if (left === 0) return r === target[0] && c === target[1];
  for (const [dr, dc] of JUMPS) {
    const nr = r + dr, nc = c + dc;
    if (nr >= 1 && nr <= rows && nc >= 1 && nc <= cols) {
      if (reach(rows, cols, nr, nc, target, left - 1)) return true;
    }
  }
  return false;
}

function movesSlow(rows, cols, start, target, cap) {
  // try 0 jumps, then 1 jump, then 2 jumps, ... until one works
  for (let k = 0; k <= cap; k++) {
    if (reach(rows, cols, start[0], start[1], target, k)) return k;
  }
  return -1;
}

for (const [rows, cols, target] of [[3, 3, [3, 3]], [8, 8, [1, 2]],
  [8, 8, [8, 8]]]) {
  calls = 0;
  const k = movesSlow(rows, cols, [1, 1], target, 12);
  console.log(rows, "by", cols, "to", "(" + target.join(", ") + ")", ":",
    k, "moves,", calls, "calls");
}
for (const k of [3, 5, 7]) {
  calls = 0;
  reach(8, 8, 1, 1, [0, 0], k);
  console.log("every sequence of", k, "jumps from a corner:", calls,
    "calls");
}
```

```text
3 by 3 to (3, 3) : 4 moves, 34 calls
8 by 8 to (1, 2) : 3 moves, 49 calls
8 by 8 to (8, 8) : 6 moves, 3423 calls
every sequence of 3 jumps from a corner: 79 calls
every sequence of 5 jumps from a corner: 2835 calls
every sequence of 7 jumps from a corner: 102839 calls
```

````

### Step 2 · Remember the squares already reached

The program above arrives at the same square again and again by different sequences: 3,423 calls for a board of 64 squares. A square first reached with d jumps never needs a longer sequence later, so mark each square when it is first reached and put it in a queue. The queue serves the squares in layers, first all the squares at distance 0, then 1, then 2. This is the search by layers of Graphs 1. Each square enters the queue once and tries its eight jumps once, which is 64 × 8 = 512 looks on the board, and 90,000 × 8 = 720,000 looks on 300 by 300.

The table is the distance of every square from the corner. The 3 by 3 board shows the middle square as -1: never reached.

<!-- play: knight-waves -->

````carousel

```python
from collections import deque

JUMPS = [(1, 2), (2, 1), (-1, 2), (-2, 1),
         (1, -2), (2, -1), (-1, -2), (-2, -1)]


def distances(rows, cols, start):
    # Step 2, the finished version: each square is queued once
    dist = [[-1] * (cols + 1) for _ in range(rows + 1)]
    dist[start[0]][start[1]] = 0
    queue = deque([start])
    looks = 0
    while queue:
        r, c = queue.popleft()
        for dr, dc in JUMPS:
            nr, nc = r + dr, c + dc
            looks += 1
            if 1 <= nr <= rows and 1 <= nc <= cols and dist[nr][nc] == -1:
                dist[nr][nc] = dist[r][c] + 1
                queue.append((nr, nc))
    return dist, looks


dist, looks = distances(8, 8, (1, 1))
for r in range(1, 9):
    print(*(str(d).rjust(2) for d in dist[r][1:]))
print("corner to corner:", dist[8][8], "moves,", looks, "looks")
dist, looks = distances(3, 3, (1, 1))
print("3 by 3, the middle square:", dist[2][2])
dist, looks = distances(300, 300, (1, 1))
print("300 by 300:", dist[300][300], "moves,", looks, "looks")
```

```text
 0  3  2  3  2  3  4  5
 3  4  1  2  3  4  3  4
 2  1  4  3  2  3  4  5
 3  2  3  2  3  4  3  4
 2  3  2  3  4  3  4  5
 3  4  3  4  3  4  5  4
 4  3  4  3  4  5  4  5
 5  4  5  4  5  4  5  6
corner to corner: 6 moves, 512 looks
3 by 3, the middle square: -1
300 by 300: 200 moves, 720000 looks
```

<!-- slide -->

```javascript
const JUMPS = [[1, 2], [2, 1], [-1, 2], [-2, 1],
  [1, -2], [2, -1], [-1, -2], [-2, -1]];

function distances(rows, cols, start) {
  // Step 2, the finished version: each square is queued once
  const dist = Array.from({ length: rows + 1 },
    () => Array(cols + 1).fill(-1));
  dist[start[0]][start[1]] = 0;
  const queue = [start];
  let looks = 0;
  for (let head = 0; head < queue.length; head++) {
    const [r, c] = queue[head];
    for (const [dr, dc] of JUMPS) {
      const nr = r + dr, nc = c + dc;
      looks++;
      if (nr >= 1 && nr <= rows && nc >= 1 && nc <= cols
          && dist[nr][nc] === -1) {
        dist[nr][nc] = dist[r][c] + 1;
        queue.push([nr, nc]);
      }
    }
  }
  return [dist, looks];
}

let [dist, looks] = distances(8, 8, [1, 1]);
for (let r = 1; r <= 8; r++) {
  console.log(...dist[r].slice(1).map((d) => String(d).padStart(2)));
}
console.log("corner to corner:", dist[8][8], "moves,", looks, "looks");
[dist, looks] = distances(3, 3, [1, 1]);
console.log("3 by 3, the middle square:", dist[2][2]);
[dist, looks] = distances(300, 300, [1, 1]);
console.log("300 by 300:", dist[300][300], "moves,", looks, "looks");
```

```text
 0  3  2  3  2  3  4  5
 3  4  1  2  3  4  3  4
 2  1  4  3  2  3  4  5
 3  2  3  2  3  4  3  4
 2  3  2  3  4  3  4  5
 3  4  3  4  3  4  5  4
 4  3  4  3  4  5  4  5
 5  4  5  4  5  4  5  6
corner to corner: 6 moves, 512 looks
3 by 3, the middle square: -1
300 by 300: 200 moves, 720000 looks
```

````

A distance of -1 stays on the squares no sequence of jumps reaches, so the answer for such a target is -1. Squares count from 1 here, which is why the table has one spare row and column. The check compares the queue with the slow program on 300 random small boards. A 4 by 4 board needs at most 5 jumps, so a cap of 7 is safe.

````carousel

```python
from collections import deque

JUMPS = [(1, 2), (2, 1), (-1, 2), (-2, 1),
         (1, -2), (2, -1), (-1, -2), (-2, -1)]


def reach(rows, cols, r, c, target, left):
    # the slow way: every sequence of exactly `left` jumps
    if left == 0:
        return (r, c) == target
    for dr, dc in JUMPS:
        nr, nc = r + dr, c + dc
        if 1 <= nr <= rows and 1 <= nc <= cols:
            if reach(rows, cols, nr, nc, target, left - 1):
                return True
    return False


def moves_slow(rows, cols, start, target, cap):
    for k in range(cap + 1):
        if reach(rows, cols, start[0], start[1], target, k):
            return k
    return -1


def moves(rows, cols, start, target):
    dist = [[-1] * (cols + 1) for _ in range(rows + 1)]
    dist[start[0]][start[1]] = 0
    queue = deque([start])
    while queue:
        r, c = queue.popleft()
        for dr, dc in JUMPS:
            nr, nc = r + dr, c + dc
            if 1 <= nr <= rows and 1 <= nc <= cols and dist[nr][nc] == -1:
                dist[nr][nc] = dist[r][c] + 1
                queue.append((nr, nc))
    return dist[target[0]][target[1]]


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = 0
for _ in range(300):
    rows, cols = 1 + rnd(4), 1 + rnd(4)
    start = (1 + rnd(rows), 1 + rnd(cols))
    target = (1 + rnd(rows), 1 + rnd(cols))
    fast = moves(rows, cols, start, target)
    # a 4 by 4 board needs at most 5 moves, so 7 is a safe cap
    wrong += fast != moves_slow(rows, cols, start, target, 7)
print("300 random boards: wrong on", wrong)
print("8 by 8, (1, 1) to (8, 8):", moves(8, 8, (1, 1), (8, 8)))
```

```text
300 random boards: wrong on 0
8 by 8, (1, 1) to (8, 8): 6
```

<!-- slide -->

```javascript
const JUMPS = [[1, 2], [2, 1], [-1, 2], [-2, 1],
  [1, -2], [2, -1], [-1, -2], [-2, -1]];

function reach(rows, cols, r, c, target, left) {
  // the slow way: every sequence of exactly `left` jumps
  if (left === 0) return r === target[0] && c === target[1];
  for (const [dr, dc] of JUMPS) {
    const nr = r + dr, nc = c + dc;
    if (nr >= 1 && nr <= rows && nc >= 1 && nc <= cols) {
      if (reach(rows, cols, nr, nc, target, left - 1)) return true;
    }
  }
  return false;
}

function movesSlow(rows, cols, start, target, cap) {
  for (let k = 0; k <= cap; k++) {
    if (reach(rows, cols, start[0], start[1], target, k)) return k;
  }
  return -1;
}

function moves(rows, cols, start, target) {
  const dist = Array.from({ length: rows + 1 },
    () => Array(cols + 1).fill(-1));
  dist[start[0]][start[1]] = 0;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const [r, c] = queue[head];
    for (const [dr, dc] of JUMPS) {
      const nr = r + dr, nc = c + dc;
      if (nr >= 1 && nr <= rows && nc >= 1 && nc <= cols
          && dist[nr][nc] === -1) {
        dist[nr][nc] = dist[r][c] + 1;
        queue.push([nr, nc]);
      }
    }
  }
  return dist[target[0]][target[1]];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrong = 0;
for (let t = 0; t < 300; t++) {
  const rows = 1 + rnd(4), cols = 1 + rnd(4);
  const start = [1 + rnd(rows), 1 + rnd(cols)];
  const target = [1 + rnd(rows), 1 + rnd(cols)];
  const fast = moves(rows, cols, start, target);
  // a 4 by 4 board needs at most 5 moves, so 7 is a safe cap
  if (fast !== movesSlow(rows, cols, start, target, 7)) wrong++;
}
console.log("300 random boards: wrong on", wrong);
console.log("8 by 8, (1, 1) to (8, 8):", moves(8, 8, [1, 1], [8, 8]));
```

```text
300 random boards: wrong on 0
8 by 8, (1, 1) to (8, 8): 6
```

````

[Solve Knight On Chess Board](/practice/code/knight-on-chess-board/). The same search on a maze of open cells and walls is [Shortest Path in a Grid](/practice/code/shortest-path-in-a-grid/).

> [!pitfall] Keep the table as rows by columns, not columns by rows: a square board hides the mistake, and a 2 by 3 board turns it into an index error. Stay on the board with both bounds, and tell the reader of your code which of the two numbers is the row.

## 0-1 BFS · Fewest walls to break

Now a step may cost 0 or 1. A walker crosses a grid from the top left to the bottom right. An open cell costs 0 to enter and a wall cell costs 1, because the walker breaks it. The question is the cheapest route. This problem is new in this lecture: it teaches 0-1 BFS, a case that needs less than Dijkstra's algorithm.

![A grid of five columns and four rows with walls. A dotted route of 7 steps breaks 2 walls. A solid route of 9 steps breaks 1 wall.](images/walls.svg)

*The shortest route in steps is not the cheapest in walls.*

### By hand

Here is the grid, with 1 for a wall.

| Row | Column 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| 1 | 0 | 1 | 0 | 1 | 1 |
| 2 | 0 | 1 | 0 | 0 | 0 |
| 3 | 0 | 0 | 0 | 1 | 1 |
| 4 | 0 | 0 | 1 | 1 | 0 |

Which route breaks the fewest walls? Is it also the route with the fewest steps?

<details><summary>Answer</summary>

The fewest walls is 1. Go down column 1 to row 3, along row 3 to column 3, up to row 2, along row 2 to column 5, then down through the wall at (3, 5) to the end: 9 steps. The shortest route has 7 steps, for example (1, 1), (2, 1), (3, 1), (3, 2), (3, 3), (3, 4), (3, 5), (4, 5), and it breaks 2 walls. A search that counts steps answers a different question.

</details>

### Step 1 · Sweep the grid until nothing improves

Give every cell a distance, the walls broken so far, and start it high. Sweep over all cells and try to improve each neighbour: if a cell's distance plus the neighbour's cost is smaller than the neighbour's distance, lower it. Stop when a whole sweep changes nothing. The first grid needs 3 sweeps and 240 looks. A winding corridor is worse: each bend needs another sweep.

````carousel

```python
STEPS = ((1, 0), (-1, 0), (0, 1), (0, -1))


def sweeps(grid):
    # Step 1, the slow way: sweep the whole grid until nothing improves
    rows, cols = len(grid), len(grid[0])
    dist = [[rows * cols + 1] * cols for _ in range(rows)]
    dist[0][0] = grid[0][0]
    passes = looks = 0
    changed = True
    while changed:
        changed = False
        passes += 1
        for r in range(rows):
            for c in range(cols):
                for dr, dc in STEPS:
                    nr, nc = r + dr, c + dc
                    looks += 1
                    if 0 <= nr < rows and 0 <= nc < cols:
                        if dist[r][c] + grid[nr][nc] < dist[nr][nc]:
                            dist[nr][nc] = dist[r][c] + grid[nr][nc]
                            changed = True
    return dist[rows - 1][cols - 1], passes, looks


grid = [[0, 1, 0, 1, 1],
        [0, 1, 0, 0, 0],
        [0, 0, 0, 1, 1],
        [0, 0, 1, 1, 0]]
walls, passes, looks = sweeps(grid)
print("walls", walls, "passes", passes, "looks", looks)
for n in (10, 20, 30):
    # a winding corridor: wall rows with one gap, the gap alternating
    snake = [[0] * n for _ in range(n)]
    for i in range(1, n, 2):
        for j in range(n):
            snake[i][j] = 1
        snake[i][n - 1 if (i // 2) % 2 == 0 else 0] = 0
    walls, passes, looks = sweeps(snake)
    print(n, "by", n, "corridor:", passes, "passes,", looks, "looks")
```

```text
walls 1 passes 3 looks 240
10 by 10 corridor: 20 passes, 8000 looks
20 by 20 corridor: 97 passes, 155200 looks
30 by 30 corridor: 205 passes, 738000 looks
```

<!-- slide -->

```javascript
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function sweeps(grid) {
  // Step 1, the slow way: sweep the whole grid until nothing improves
  const rows = grid.length, cols = grid[0].length;
  const dist = Array.from({ length: rows },
    () => Array(cols).fill(rows * cols + 1));
  dist[0][0] = grid[0][0];
  let passes = 0, looks = 0, changed = true;
  while (changed) {
    changed = false;
    passes++;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        for (const [dr, dc] of STEPS) {
          const nr = r + dr, nc = c + dc;
          looks++;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
            if (dist[r][c] + grid[nr][nc] < dist[nr][nc]) {
              dist[nr][nc] = dist[r][c] + grid[nr][nc];
              changed = true;
            }
          }
        }
      }
    }
  }
  return [dist[rows - 1][cols - 1], passes, looks];
}

const grid = [[0, 1, 0, 1, 1],
  [0, 1, 0, 0, 0],
  [0, 0, 0, 1, 1],
  [0, 0, 1, 1, 0]];
let [walls, passes, looks] = sweeps(grid);
console.log("walls", walls, "passes", passes, "looks", looks);
for (const n of [10, 20, 30]) {
  // a winding corridor: wall rows with one gap, the gap alternating
  const snake = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 1; i < n; i += 2) {
    for (let j = 0; j < n; j++) snake[i][j] = 1;
    snake[i][Math.floor(i / 2) % 2 === 0 ? n - 1 : 0] = 0;
  }
  [walls, passes, looks] = sweeps(snake);
  console.log(n, "by", n, "corridor:", passes, "passes,", looks, "looks");
}
```

```text
walls 1 passes 3 looks 240
10 by 10 corridor: 20 passes, 8000 looks
20 by 20 corridor: 97 passes, 155200 looks
30 by 30 corridor: 205 passes, 738000 looks
```

````

### Step 2 · Take the cheapest cell first

A cell whose distance cannot be beaten is final, so always continue from the unfinished cell with the fewest walls so far. A **heap** (Heaps 1) hands that cell over. Each cell is taken once, and an entry that has been beaten since it was pushed is skipped when it comes out. The corridors take 100, 400 and 900 pops, against 8,000, 155,200 and 738,000 looks for the sweeps. This is Dijkstra's algorithm; [Graphs 3](../09-graphs-3/README.md) builds it for roads of any cost. The program counts **heap moves**, the swaps a push or a pop makes inside the heap: 39 on the small grid and 8,601 on the 30 by 30 corridor.

````carousel

```python
STEPS = ((1, 0), (-1, 0), (0, 1), (0, -1))


class Heap:
    def __init__(self):
        self.a = []
        self.moves = 0

    def push(self, item):
        a = self.a
        a.append(item)
        i = len(a) - 1
        while i > 0 and a[(i - 1) // 2] > a[i]:
            p = (i - 1) // 2
            a[p], a[i] = a[i], a[p]
            self.moves += 1
            i = p

    def pop(self):
        a = self.a
        top, last = a[0], a.pop()
        if a:
            a[0] = last
            i = 0
            while True:
                kid = 2 * i + 1
                if kid + 1 < len(a) and a[kid + 1] < a[kid]:
                    kid += 1
                if kid >= len(a) or a[i] <= a[kid]:
                    break
                a[i], a[kid] = a[kid], a[i]
                self.moves += 1
                i = kid
        return top


def cheapest_first(grid):
    # Step 2: always continue from the cell with the fewest walls so far
    rows, cols = len(grid), len(grid[0])
    dist = [[rows * cols + 1] * cols for _ in range(rows)]
    dist[0][0] = grid[0][0]
    heap = Heap()
    heap.push((dist[0][0], 0, 0))
    pops = 0
    while heap.a:
        d, r, c = heap.pop()
        pops += 1
        if d > dist[r][c]:
            continue
        for dr, dc in STEPS:
            nr, nc = r + dr, c + dc
            if 0 <= nr < rows and 0 <= nc < cols:
                if d + grid[nr][nc] < dist[nr][nc]:
                    dist[nr][nc] = d + grid[nr][nc]
                    heap.push((dist[nr][nc], nr, nc))
    return dist[rows - 1][cols - 1], pops, heap.moves


grid = [[0, 1, 0, 1, 1],
        [0, 1, 0, 0, 0],
        [0, 0, 0, 1, 1],
        [0, 0, 1, 1, 0]]
walls, pops, moves = cheapest_first(grid)
print("walls", walls, "pops", pops, "heap moves", moves)
for n in (10, 20, 30):
    snake = [[0] * n for _ in range(n)]
    for i in range(1, n, 2):
        for j in range(n):
            snake[i][j] = 1
        snake[i][n - 1 if (i // 2) % 2 == 0 else 0] = 0
    walls, pops, moves = cheapest_first(snake)
    print(n, "by", n, "corridor:", pops, "pops,", moves, "heap moves")
```

```text
walls 1 pops 20 heap moves 39
10 by 10 corridor: 100 pops, 508 heap moves
20 by 20 corridor: 400 pops, 3134 heap moves
30 by 30 corridor: 900 pops, 8601 heap moves
```

<!-- slide -->

```javascript
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function less(p, q) {
  for (let k = 0; k < p.length; k++) {
    if (p[k] !== q[k]) return p[k] < q[k];
  }
  return false;
}

class Heap {
  constructor() {
    this.a = [];
    this.moves = 0;
  }

  push(item) {
    const a = this.a;
    a.push(item);
    let i = a.length - 1;
    while (i > 0 && less(a[i], a[(i - 1) >> 1])) {
      const p = (i - 1) >> 1;
      [a[p], a[i]] = [a[i], a[p]];
      this.moves++;
      i = p;
    }
  }

  pop() {
    const a = this.a;
    const top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        let kid = 2 * i + 1;
        if (kid + 1 < a.length && less(a[kid + 1], a[kid])) kid++;
        if (kid >= a.length || !less(a[kid], a[i])) break;
        [a[i], a[kid]] = [a[kid], a[i]];
        this.moves++;
        i = kid;
      }
    }
    return top;
  }
}

function cheapestFirst(grid) {
  // Step 2: always continue from the cell with the fewest walls so far
  const rows = grid.length, cols = grid[0].length;
  const dist = Array.from({ length: rows },
    () => Array(cols).fill(rows * cols + 1));
  dist[0][0] = grid[0][0];
  const heap = new Heap();
  heap.push([dist[0][0], 0, 0]);
  let pops = 0;
  while (heap.a.length) {
    const [d, r, c] = heap.pop();
    pops++;
    if (d > dist[r][c]) continue;
    for (const [dr, dc] of STEPS) {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        if (d + grid[nr][nc] < dist[nr][nc]) {
          dist[nr][nc] = d + grid[nr][nc];
          heap.push([dist[nr][nc], nr, nc]);
        }
      }
    }
  }
  return [dist[rows - 1][cols - 1], pops, heap.moves];
}

const grid = [[0, 1, 0, 1, 1],
  [0, 1, 0, 0, 0],
  [0, 0, 0, 1, 1],
  [0, 0, 1, 1, 0]];
let [walls, pops, moves] = cheapestFirst(grid);
console.log("walls", walls, "pops", pops, "heap moves", moves);
for (const n of [10, 20, 30]) {
  const snake = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 1; i < n; i += 2) {
    for (let j = 0; j < n; j++) snake[i][j] = 1;
    snake[i][Math.floor(i / 2) % 2 === 0 ? n - 1 : 0] = 0;
  }
  [walls, pops, moves] = cheapestFirst(snake);
  console.log(n, "by", n, "corridor:", pops, "pops,", moves, "heap moves");
}
```

```text
walls 1 pops 20 heap moves 39
10 by 10 corridor: 100 pops, 508 heap moves
20 by 20 corridor: 400 pops, 3134 heap moves
30 by 30 corridor: 900 pops, 8601 heap moves
```

````

### Step 3 · Two distances only, so two ends

Every step costs 0 or 1, so the heap never holds more than two distances at once: d, and d + 1. It does not need to sort anything. A cell reached for free joins the others at the same distance, at the **front** of a double-ended queue, and a cell reached through a wall goes to the **back**. The front always holds the smallest distance, as the heap's top did, and a push at either end is a single step. The pops stay the same (20, then 100, 400 and 900) and the heap moves disappear.

<!-- play: zero-one-deque -->

````carousel

```python
from collections import deque

STEPS = ((1, 0), (-1, 0), (0, 1), (0, -1))


def zero_one(grid):
    # Step 3, the finished version: a double-ended queue instead of a heap
    rows, cols = len(grid), len(grid[0])
    dist = [[rows * cols + 1] * cols for _ in range(rows)]
    dist[0][0] = grid[0][0]
    todo = deque([(0, 0)])
    pops = front = back = 0
    while todo:
        r, c = todo.popleft()
        pops += 1
        for dr, dc in STEPS:
            nr, nc = r + dr, c + dc
            if 0 <= nr < rows and 0 <= nc < cols:
                w = grid[nr][nc]
                if dist[r][c] + w < dist[nr][nc]:
                    dist[nr][nc] = dist[r][c] + w
                    if w:
                        todo.append((nr, nc))
                        back += 1
                    else:
                        todo.appendleft((nr, nc))
                        front += 1
    return dist[rows - 1][cols - 1], pops, front, back


grid = [[0, 1, 0, 1, 1],
        [0, 1, 0, 0, 0],
        [0, 0, 0, 1, 1],
        [0, 0, 1, 1, 0]]
walls, pops, front, back = zero_one(grid)
print("walls", walls, "pops", pops, "front", front, "back", back)
for n in (10, 20, 30):
    snake = [[0] * n for _ in range(n)]
    for i in range(1, n, 2):
        for j in range(n):
            snake[i][j] = 1
        snake[i][n - 1 if (i // 2) % 2 == 0 else 0] = 0
    walls, pops, front, back = zero_one(snake)
    print(n, "by", n, "corridor:", pops, "pops, no heap moves")
```

```text
walls 1 pops 20 front 11 back 8
10 by 10 corridor: 100 pops, no heap moves
20 by 20 corridor: 400 pops, no heap moves
30 by 30 corridor: 900 pops, no heap moves
```

<!-- slide -->

```javascript
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function zeroOne(grid) {
  // Step 3, the finished version: a double-ended queue instead of a heap
  const rows = grid.length, cols = grid[0].length;
  const dist = Array.from({ length: rows },
    () => Array(cols).fill(rows * cols + 1));
  dist[0][0] = grid[0][0];
  // room for pushes at both ends: at most 4 per cell
  const room = 8 * rows * cols + 2;
  const buf = new Array(room);
  let head = room >> 1, tail = head;
  buf[tail++] = [0, 0];
  let pops = 0, front = 0, back = 0;
  while (head < tail) {
    const [r, c] = buf[head++];
    pops++;
    for (const [dr, dc] of STEPS) {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        const w = grid[nr][nc];
        if (dist[r][c] + w < dist[nr][nc]) {
          dist[nr][nc] = dist[r][c] + w;
          if (w) {
            buf[tail++] = [nr, nc];
            back++;
          } else {
            buf[--head] = [nr, nc];
            front++;
          }
        }
      }
    }
  }
  return [dist[rows - 1][cols - 1], pops, front, back];
}

const grid = [[0, 1, 0, 1, 1],
  [0, 1, 0, 0, 0],
  [0, 0, 0, 1, 1],
  [0, 0, 1, 1, 0]];
let [walls, pops, front, back] = zeroOne(grid);
console.log("walls", walls, "pops", pops, "front", front, "back", back);
for (const n of [10, 20, 30]) {
  const snake = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 1; i < n; i += 2) {
    for (let j = 0; j < n; j++) snake[i][j] = 1;
    snake[i][Math.floor(i / 2) % 2 === 0 ? n - 1 : 0] = 0;
  }
  [walls, pops, front, back] = zeroOne(snake);
  console.log(n, "by", n, "corridor:", pops, "pops, no heap moves");
}
```

```text
walls 1 pops 20 front 11 back 8
10 by 10 corridor: 100 pops, no heap moves
20 by 20 corridor: 400 pops, no heap moves
30 by 30 corridor: 900 pops, no heap moves
```

````

The check compares the heap version and the deque version with the sweeps on 300 random grids.

````carousel

```python
import heapq
from collections import deque

STEPS = ((1, 0), (-1, 0), (0, 1), (0, -1))


def sweeps(grid):
    # the slow way: sweep until nothing improves
    rows, cols = len(grid), len(grid[0])
    dist = [[rows * cols + 1] * cols for _ in range(rows)]
    dist[0][0] = grid[0][0]
    changed = True
    while changed:
        changed = False
        for r in range(rows):
            for c in range(cols):
                for dr, dc in STEPS:
                    nr, nc = r + dr, c + dc
                    if 0 <= nr < rows and 0 <= nc < cols:
                        if dist[r][c] + grid[nr][nc] < dist[nr][nc]:
                            dist[nr][nc] = dist[r][c] + grid[nr][nc]
                            changed = True
    return dist[rows - 1][cols - 1]


def cheapest_first(grid):
    rows, cols = len(grid), len(grid[0])
    dist = [[rows * cols + 1] * cols for _ in range(rows)]
    dist[0][0] = grid[0][0]
    heap = [(dist[0][0], 0, 0)]
    while heap:
        d, r, c = heapq.heappop(heap)
        if d > dist[r][c]:
            continue
        for dr, dc in STEPS:
            nr, nc = r + dr, c + dc
            if 0 <= nr < rows and 0 <= nc < cols:
                if d + grid[nr][nc] < dist[nr][nc]:
                    dist[nr][nc] = d + grid[nr][nc]
                    heapq.heappush(heap, (dist[nr][nc], nr, nc))
    return dist[rows - 1][cols - 1]


def zero_one(grid):
    rows, cols = len(grid), len(grid[0])
    dist = [[rows * cols + 1] * cols for _ in range(rows)]
    dist[0][0] = grid[0][0]
    todo = deque([(0, 0)])
    while todo:
        r, c = todo.popleft()
        for dr, dc in STEPS:
            nr, nc = r + dr, c + dc
            if 0 <= nr < rows and 0 <= nc < cols:
                w = grid[nr][nc]
                if dist[r][c] + w < dist[nr][nc]:
                    dist[nr][nc] = dist[r][c] + w
                    if w:
                        todo.append((nr, nc))
                    else:
                        todo.appendleft((nr, nc))
    return dist[rows - 1][cols - 1]


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = [0, 0]
total = 0
for _ in range(300):
    rows, cols = 1 + rnd(6), 1 + rnd(6)
    grid = [[1 if rnd(10) < 4 else 0 for _ in range(cols)]
            for _ in range(rows)]
    slow = sweeps(grid)
    wrong[0] += cheapest_first(grid) != slow
    wrong[1] += zero_one(grid) != slow
    total += slow
print("300 random grids, heap and deque against the sweeps: wrong on",
      wrong[0], "and", wrong[1])
print("walls broken, summed over the 300 grids:", total)
```

```text
300 random grids, heap and deque against the sweeps: wrong on 0 and 0
walls broken, summed over the 300 grids: 485
```

<!-- slide -->

```javascript
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function blank(grid) {
  const rows = grid.length, cols = grid[0].length;
  const dist = Array.from({ length: rows },
    () => Array(cols).fill(rows * cols + 1));
  dist[0][0] = grid[0][0];
  return [rows, cols, dist];
}

function sweeps(grid) {
  // the slow way: sweep until nothing improves
  const [rows, cols, dist] = blank(grid);
  let changed = true;
  while (changed) {
    changed = false;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        for (const [dr, dc] of STEPS) {
          const nr = r + dr, nc = c + dc;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
            if (dist[r][c] + grid[nr][nc] < dist[nr][nc]) {
              dist[nr][nc] = dist[r][c] + grid[nr][nc];
              changed = true;
            }
          }
        }
      }
    }
  }
  return dist[rows - 1][cols - 1];
}

function cheapestFirst(grid) {
  const [rows, cols, dist] = blank(grid);
  // a list sorted again after every push stands in for the heap
  const heap = [[dist[0][0], 0, 0]];
  while (heap.length) {
    const [d, r, c] = heap.shift();
    if (d > dist[r][c]) continue;
    for (const [dr, dc] of STEPS) {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        if (d + grid[nr][nc] < dist[nr][nc]) {
          dist[nr][nc] = d + grid[nr][nc];
          heap.push([dist[nr][nc], nr, nc]);
          heap.sort((p, q) => p[0] - q[0]);
        }
      }
    }
  }
  return dist[rows - 1][cols - 1];
}

function zeroOne(grid) {
  const [rows, cols, dist] = blank(grid);
  const room = 8 * rows * cols + 2;
  const buf = new Array(room);
  let head = room >> 1, tail = head;
  buf[tail++] = [0, 0];
  while (head < tail) {
    const [r, c] = buf[head++];
    for (const [dr, dc] of STEPS) {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        const w = grid[nr][nc];
        if (dist[r][c] + w < dist[nr][nc]) {
          dist[nr][nc] = dist[r][c] + w;
          if (w) buf[tail++] = [nr, nc];
          else buf[--head] = [nr, nc];
        }
      }
    }
  }
  return dist[rows - 1][cols - 1];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

const wrong = [0, 0];
let total = 0;
for (let t = 0; t < 300; t++) {
  const rows = 1 + rnd(6), cols = 1 + rnd(6);
  const grid = [];
  for (let r = 0; r < rows; r++) {
    const row = [];
    for (let c = 0; c < cols; c++) row.push(rnd(10) < 4 ? 1 : 0);
    grid.push(row);
  }
  const slow = sweeps(grid);
  if (cheapestFirst(grid) !== slow) wrong[0]++;
  if (zeroOne(grid) !== slow) wrong[1]++;
  total += slow;
}
console.log("300 random grids, heap and deque against the sweeps: wrong on",
  wrong[0], "and", wrong[1]);
console.log("walls broken, summed over the 300 grids:", total);
```

```text
300 random grids, heap and deque against the sweeps: wrong on 0 and 0
walls broken, summed over the 300 grids: 485
```

````

[Solve Fewest Walls to Break](/practice/code/fewest-walls-to-break/).

> [!pitfall] A deque is right only when every move costs 0 or 1. With costs such as 0, 2 and 5 use a heap. Put the free cells at the front: sending them to the back still gives the right distances, because a smaller distance is accepted whenever it appears, but cells are then taken more than once (29 pops instead of 20 on the small grid, 4,681 instead of 900 on the 30 by 30 corridor).

| Cost of one step | Container | Time |
|---|---|---|
| Always 1 | Queue (Graphs 1) | O(V + E) |
| 0 or 1 | Double-ended queue | O(V + E) |
| Any amount, not negative | Heap (Dijkstra, Graphs 3) | O(E log V) |

## Batches · Merge groups with a leader

Students become friends one pair at a time, and a batch is a group of students linked by chains of friendships. Graphs 1 counted groups with a search. Here the pairs arrive one at a time and each group keeps a total. The tool is **union-find**: every group has a leader, and two groups are joined by making one leader follow the other.

### By hand

Eight students have strengths 5, 3, 8, 2, 6, 4, 7 and 1. The friendships are 1-2, 2-3, 4-5, 6-7, 3-1 and 7-6. How many batches have a total of at least 10?

<details><summary>Answer</summary>

Two. The batches are {1, 2, 3} with 16, {4, 5} with 8, {6, 7} with 11 and {8} with 1. The last two friendships repeat what was already known.

</details>

### Step 1 · Relabel the whole class

Give every student a label, their own number. To join two students with different labels, change every student of the second label to the first, which means scanning all n students. The example needs 32 looks (4 joins of 8). When student 1 is a friend of everyone else, each of the 999 joins scans all 1,000 students: 999,000 looks. For 100,000 students that is 9,999,900,000.

````carousel

```python
def batches_relabel(strength, friends, need):
    # Step 1, the slow way: joining two batches relabels every student
    n = len(strength)
    label = list(range(n + 1))
    looks = 0
    for u, v in friends:
        a, b = label[u], label[v]
        if a != b:
            for s in range(1, n + 1):
                looks += 1
                if label[s] == b:
                    label[s] = a
    total = {}
    for s in range(1, n + 1):
        total[label[s]] = total.get(label[s], 0) + strength[s - 1]
    return sum(1 for t in total.values() if t >= need), looks


strength = [5, 3, 8, 2, 6, 4, 7, 1]
friends = [[1, 2], [2, 3], [4, 5], [6, 7], [3, 1], [7, 6]]
count, looks = batches_relabel(strength, friends, 10)
print("batches", count, "looks", looks)
n = 1000
star = [[1, k] for k in range(2, n + 1)]
print(n, "students, friends of student 1:",
      batches_relabel([1] * n, star, n)[1], "looks")
n = 100000
print(n, "students would need", (n - 1) * n, "looks")
```

```text
batches 2 looks 32
1000 students, friends of student 1: 999000 looks
100000 students would need 9999900000 looks
```

<!-- slide -->

```javascript
function batchesRelabel(strength, friends, need) {
  // Step 1, the slow way: joining two batches relabels every student
  const n = strength.length;
  const label = Array.from({ length: n + 1 }, (_, i) => i);
  let looks = 0;
  for (const [u, v] of friends) {
    const a = label[u], b = label[v];
    if (a !== b) {
      for (let s = 1; s <= n; s++) {
        looks++;
        if (label[s] === b) label[s] = a;
      }
    }
  }
  const total = new Map();
  for (let s = 1; s <= n; s++) {
    total.set(label[s], (total.get(label[s]) || 0) + strength[s - 1]);
  }
  let count = 0;
  for (const t of total.values()) if (t >= need) count++;
  return [count, looks];
}

const strength = [5, 3, 8, 2, 6, 4, 7, 1];
const friends = [[1, 2], [2, 3], [4, 5], [6, 7], [3, 1], [7, 6]];
const [count, looks] = batchesRelabel(strength, friends, 10);
console.log("batches", count, "looks", looks);
let n = 1000;
const star = [];
for (let k = 2; k <= n; k++) star.push([1, k]);
console.log(n, "students, friends of student 1:",
  batchesRelabel(Array(n).fill(1), star, n)[1], "looks");
n = 100000;
console.log(n, "students would need", (n - 1) * n, "looks");
```

```text
batches 2 looks 32
1000 students, friends of student 1: 999000 looks
100000 students would need 9999900000 looks
```

````

### Step 2 · Point at a leader

Joining should change one thing, not n. Let each student hold a pointer to a leader, and let a leader point at itself. To find a student's group, follow the pointers up to the leader. To join two groups, make one leader point at the other and add the totals there. Nothing else moves, but a long chain of pointers makes every search long. With student 1 befriending everyone in turn, the chain grows and the searches cost 498,501 steps in all.

![A chain of five students each pointing at the next, and the same group after a search from student 1 has shortened the path.](images/leaders.svg)

*Left: a chain. Right: one search from 1 made 1 and 2 point at 3, and 3 and 4 point at 5.*

````carousel

```python
steps = 0


def batches_leaders(strength, friends, need):
    # Step 2: each student points at a leader; joining moves one pointer
    n = len(strength)
    parent = list(range(n + 1))
    total = [0] + list(strength)

    def find(x):
        global steps
        while parent[x] != x:
            steps += 1
            x = parent[x]
        return x

    for u, v in friends:
        a, b = find(u), find(v)
        if a != b:
            parent[a] = b
            total[b] += total[a]
    return sum(1 for x in range(1, n + 1)
               if parent[x] == x and total[x] >= need)


strength = [5, 3, 8, 2, 6, 4, 7, 1]
friends = [[1, 2], [2, 3], [4, 5], [6, 7], [3, 1], [7, 6]]
steps = 0
count = batches_leaders(strength, friends, 10)
print("batches", count, "pointer steps", steps)
n = 1000
star = [[1, k] for k in range(2, n + 1)]
steps = 0
batches_leaders([1] * n, star, n)
print(n, "students, friends of student 1:", steps, "pointer steps")
```

```text
batches 2 pointer steps 3
1000 students, friends of student 1: 498501 pointer steps
```

<!-- slide -->

```javascript
let steps = 0;

function batchesLeaders(strength, friends, need) {
  // Step 2: each student points at a leader; joining moves one pointer
  const n = strength.length;
  const parent = Array.from({ length: n + 1 }, (_, i) => i);
  const total = [0, ...strength];

  function find(x) {
    while (parent[x] !== x) {
      steps++;
      x = parent[x];
    }
    return x;
  }

  for (const [u, v] of friends) {
    const a = find(u), b = find(v);
    if (a !== b) {
      parent[a] = b;
      total[b] += total[a];
    }
  }
  let count = 0;
  for (let x = 1; x <= n; x++) {
    if (parent[x] === x && total[x] >= need) count++;
  }
  return count;
}

const strength = [5, 3, 8, 2, 6, 4, 7, 1];
const friends = [[1, 2], [2, 3], [4, 5], [6, 7], [3, 1], [7, 6]];
steps = 0;
const count = batchesLeaders(strength, friends, 10);
console.log("batches", count, "pointer steps", steps);
const n = 1000;
const star = [];
for (let k = 2; k <= n; k++) star.push([1, k]);
steps = 0;
batchesLeaders(Array(n).fill(1), star, n);
console.log(n, "students, friends of student 1:", steps,
  "pointer steps");
```

```text
batches 2 pointer steps 3
1000 students, friends of student 1: 498501 pointer steps
```

````

### Step 3 · Shorten the path as you walk it

While following the pointers, make each student you stand on point at their grandparent. That is **path halving**: every search cuts the chain it walked to about half. The next search is shorter, and the chain never gets a chance to grow. The star of 1,000 friends now costs 998 steps in all, and 100,000 friends cost 99,998. Shortening paths is what keeps every search short. The page on disjoint set union in the reading list gives the exact bounds: shortening alone gives logarithmic time on average, and joining the smaller group under the larger one as well makes it almost constant.

````carousel

```python
steps = 0


def batches(strength, friends, need):
    # Step 3, the finished version: find shortens the path it walks
    n = len(strength)
    parent = list(range(n + 1))
    total = [0] + list(strength)

    def find(x):
        global steps
        while parent[x] != x:
            steps += 1
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for u, v in friends:
        a, b = find(u), find(v)
        if a != b:
            parent[a] = b
            total[b] += total[a]
    return sum(1 for x in range(1, n + 1)
               if parent[x] == x and total[x] >= need)


strength = [5, 3, 8, 2, 6, 4, 7, 1]
friends = [[1, 2], [2, 3], [4, 5], [6, 7], [3, 1], [7, 6]]
count = batches(strength, friends, 10)
print("batches", count, "pointer steps", steps)
for n in (1000, 100000):
    star = [[1, k] for k in range(2, n + 1)]
    steps = 0
    batches([1] * n, star, n)
    print(n, "students, friends of student 1:", steps, "pointer steps")
```

```text
batches 2 pointer steps 2
1000 students, friends of student 1: 998 pointer steps
100000 students, friends of student 1: 99998 pointer steps
```

<!-- slide -->

```javascript
let steps = 0;

function batches(strength, friends, need) {
  // Step 3, the finished version: find shortens the path it walks
  const n = strength.length;
  const parent = Array.from({ length: n + 1 }, (_, i) => i);
  const total = [0, ...strength];

  function find(x) {
    while (parent[x] !== x) {
      steps++;
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  }

  for (const [u, v] of friends) {
    const a = find(u), b = find(v);
    if (a !== b) {
      parent[a] = b;
      total[b] += total[a];
    }
  }
  let count = 0;
  for (let x = 1; x <= n; x++) {
    if (parent[x] === x && total[x] >= need) count++;
  }
  return count;
}

const strength = [5, 3, 8, 2, 6, 4, 7, 1];
const friends = [[1, 2], [2, 3], [4, 5], [6, 7], [3, 1], [7, 6]];
const count = batches(strength, friends, 10);
console.log("batches", count, "pointer steps", steps);
for (const n of [1000, 100000]) {
  const star = [];
  for (let k = 2; k <= n; k++) star.push([1, k]);
  steps = 0;
  batches(Array(n).fill(1), star, n);
  console.log(n, "students, friends of student 1:", steps,
    "pointer steps");
}
```

```text
batches 2 pointer steps 2
1000 students, friends of student 1: 998 pointer steps
100000 students, friends of student 1: 99998 pointer steps
```

````

Reading off the batches is one pass over the students: a leader is a student who points at themself, and the answer counts the leaders whose total is at least `need`. The check compares union-find with a search from each student on 300 random classes.

````carousel

```python
def batches_flood(strength, friends, need):
    # the reference: lists of friends and a search from each student
    n = len(strength)
    adj = [[] for _ in range(n + 1)]
    for u, v in friends:
        adj[u].append(v)
        adj[v].append(u)
    seen, count = set(), 0
    for start in range(1, n + 1):
        if start in seen:
            continue
        seen.add(start)
        stack, total = [start], 0
        while stack:
            u = stack.pop()
            total += strength[u - 1]
            for v in adj[u]:
                if v not in seen:
                    seen.add(v)
                    stack.append(v)
        count += total >= need
    return count


def batches(strength, friends, need, check=True):
    n = len(strength)
    parent = list(range(n + 1))
    total = [0] + list(strength)

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for u, v in friends:
        a, b = find(u), find(v)
        if a != b or not check:
            parent[a] = b
            total[b] += total[a]
    return sum(1 for x in range(1, n + 1)
               if parent[x] == x and total[x] >= need)


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = unchecked = 0
for _ in range(300):
    n = 1 + rnd(9)
    strength = [rnd(10) for _ in range(n)]
    friends = [[1 + rnd(n), 1 + rnd(n)] for _ in range(rnd(10))]
    need = rnd(20)
    slow = batches_flood(strength, friends, need)
    wrong += batches(strength, friends, need) != slow
    unchecked += batches(strength, friends, need, False) != slow
print("300 random classes: wrong on", wrong)
print("joining without comparing leaders is wrong on", unchecked)
```

```text
300 random classes: wrong on 0
joining without comparing leaders is wrong on 57
```

<!-- slide -->

```javascript
function batchesFlood(strength, friends, need) {
  // the reference: lists of friends and a search from each student
  const n = strength.length;
  const adj = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of friends) {
    adj[u].push(v);
    adj[v].push(u);
  }
  const seen = new Set();
  let count = 0;
  for (let start = 1; start <= n; start++) {
    if (seen.has(start)) continue;
    seen.add(start);
    const stack = [start];
    let total = 0;
    while (stack.length) {
      const u = stack.pop();
      total += strength[u - 1];
      for (const v of adj[u]) {
        if (!seen.has(v)) {
          seen.add(v);
          stack.push(v);
        }
      }
    }
    if (total >= need) count++;
  }
  return count;
}

function batches(strength, friends, need, check = true) {
  const n = strength.length;
  const parent = Array.from({ length: n + 1 }, (_, i) => i);
  const total = [0, ...strength];
  function find(x) {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  }
  for (const [u, v] of friends) {
    const a = find(u), b = find(v);
    if (a !== b || !check) {
      parent[a] = b;
      total[b] += total[a];
    }
  }
  let count = 0;
  for (let x = 1; x <= n; x++) {
    if (parent[x] === x && total[x] >= need) count++;
  }
  return count;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrong = 0, unchecked = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(9);
  const strength = [];
  for (let i = 0; i < n; i++) strength.push(rnd(10));
  const friends = [];
  const pairs = rnd(10);
  for (let k = 0; k < pairs; k++) friends.push([1 + rnd(n), 1 + rnd(n)]);
  const need = rnd(20);
  const slow = batchesFlood(strength, friends, need);
  if (batches(strength, friends, need) !== slow) wrong++;
  if (batches(strength, friends, need, false) !== slow) unchecked++;
}
console.log("300 random classes: wrong on", wrong);
console.log("joining without comparing leaders is wrong on", unchecked);
```

```text
300 random classes: wrong on 0
joining without comparing leaders is wrong on 57
```

````

[Solve Batches](/practice/code/batches/).

> [!pitfall] Compare the two leaders before you join. A repeated pair, or a pair that names one student twice, has equal leaders: joining them anyway adds a group's total to itself. Without the comparison the answer is wrong on 57 of 300 random classes.

## Commutable Islands and Construction Cost · Build the cheapest network

Five islands, seven offered bridges, each with a cost. Build bridges so that every island can be reached from every other, as cheaply as possible. A set of bridges that joins n islands and contains no loop has exactly n - 1 bridges, and is called a **spanning tree**; the cheapest one is a **minimum spanning tree**.

![Five islands and seven offered bridges with their costs. Four bridges of costs 1, 2, 3 and 5 are drawn thick.](images/islands.svg)

*The thick bridges join all five islands for 11.*

### By hand

The bridges are 1-2 for 4, 1-3 for 1, 2-3 for 2, 2-4 for 7, 3-4 for 3, 3-5 for 8 and 4-5 for 5. Which four do you build? Why not 1-2?

<details><summary>Answer</summary>

1-3, 2-3, 3-4 and 4-5, for 1 + 2 + 3 + 5 = 11. After 1-3 and 2-3, islands 1 and 2 are already joined through 3, so 1-2 would only close a loop.

</details>

### Step 1 · Try every set of bridges

A network needs n - 1 = 4 bridges. Try every set of 4 of the 7 bridges, keep the sets that join all islands, and take the cheapest. The count is 35 sets. With 20 islands and 40 bridges it is 131,282,408,400.

````carousel

```python
from itertools import combinations
from math import comb


def joins_all(n, chosen):
    # label every island, then give two islands of a bridge one label
    label = list(range(n + 1))
    for a, b, w in chosen:
        old = label[b]
        for i in range(1, n + 1):
            if label[i] == old:
                label[i] = label[a]
    return len(set(label[1:])) == 1


def cheapest_subset(n, bridges):
    # Step 1, the slow way: try every set of n - 1 bridges
    best, tried = None, 0
    for pick in combinations(bridges, n - 1):
        tried += 1
        if joins_all(n, pick):
            cost = sum(w for a, b, w in pick)
            if best is None or cost < best:
                best = cost
    return best, tried


bridges = [(1, 2, 4), (1, 3, 1), (2, 3, 2), (2, 4, 7),
           (3, 4, 3), (3, 5, 8), (4, 5, 5)]
cost, tried = cheapest_subset(5, bridges)
print("cost", cost, "sets tried", tried)
print("20 islands, 40 bridges:", comb(40, 19), "sets")
```

```text
cost 11 sets tried 35
20 islands, 40 bridges: 131282408400 sets
```

<!-- slide -->

```javascript
function joinsAll(n, chosen) {
  // label every island, then give two islands of a bridge one label
  const label = Array.from({ length: n + 1 }, (_, i) => i);
  for (const [a, b] of chosen) {
    const old = label[b];
    for (let i = 1; i <= n; i++) if (label[i] === old) label[i] = label[a];
  }
  return new Set(label.slice(1)).size === 1;
}

function cheapestSubset(n, bridges) {
  // Step 1, the slow way: try every set of n - 1 bridges
  let best = null, tried = 0;
  const pick = [];
  function go(from) {
    if (pick.length === n - 1) {
      tried++;
      if (joinsAll(n, pick)) {
        const cost = pick.reduce((sum, e) => sum + e[2], 0);
        if (best === null || cost < best) best = cost;
      }
      return;
    }
    for (let i = from; i < bridges.length; i++) {
      pick.push(bridges[i]);
      go(i + 1);
      pick.pop();
    }
  }
  go(0);
  return [best, tried];
}

function comb(n, k) {
  let c = 1;
  for (let i = 0; i < k; i++) c = (c * (n - i)) / (i + 1);
  return c;
}

const bridges = [[1, 2, 4], [1, 3, 1], [2, 3, 2], [2, 4, 7],
  [3, 4, 3], [3, 5, 8], [4, 5, 5]];
const [cost, tried] = cheapestSubset(5, bridges);
console.log("cost", cost, "sets tried", tried);
console.log("20 islands, 40 bridges:", comb(40, 19), "sets");
```

```text
cost 11 sets tried 35
20 islands, 40 bridges: 131282408400 sets
```

````

### Step 2 · Take the cheapest useful bridge in each round

The cheapest bridge that leaves a group is always safe to build. Suppose a cheapest network did not use it. That network has to cross the same gap with some other bridge, which costs at least as much, so swapping that one for the cheaper one gives a network no worse. So build n - 1 times: scan all bridges, and take the cheapest whose two ends are in different groups. That is 4 rounds of 7 looks, 28 looks, and the same cost 11. At 10,000 islands and 100,000 bridges it is 999,900,000 looks, so the scan has to go.

````carousel

```python
def cheapest_each_round(n, bridges):
    # Step 2: n - 1 rounds, each takes the cheapest bridge that joins groups
    label = list(range(n + 1))
    cost = looks = 0
    for _ in range(n - 1):
        best = None
        for a, b, w in bridges:
            looks += 1
            if label[a] != label[b] and (best is None or w < best[2]):
                best = (a, b, w)
        a, b, w = best
        cost += w
        old = label[b]
        for i in range(1, n + 1):
            if label[i] == old:
                label[i] = label[a]
    return cost, looks


bridges = [(1, 2, 4), (1, 3, 1), (2, 3, 2), (2, 4, 7),
           (3, 4, 3), (3, 5, 8), (4, 5, 5)]
cost, looks = cheapest_each_round(5, bridges)
print("cost", cost, "bridge looks", looks)
n, m = 10000, 100000
print(n, "islands,", m, "bridges:", (n - 1) * m, "looks")
```

```text
cost 11 bridge looks 28
10000 islands, 100000 bridges: 999900000 looks
```

<!-- slide -->

```javascript
function cheapestEachRound(n, bridges) {
  // Step 2: n - 1 rounds, each takes the cheapest bridge that joins groups
  const label = Array.from({ length: n + 1 }, (_, i) => i);
  let cost = 0, looks = 0;
  for (let round = 1; round < n; round++) {
    let best = null;
    for (const [a, b, w] of bridges) {
      looks++;
      if (label[a] !== label[b] && (best === null || w < best[2])) {
        best = [a, b, w];
      }
    }
    const [a, b, w] = best;
    cost += w;
    const old = label[b];
    for (let i = 1; i <= n; i++) if (label[i] === old) label[i] = label[a];
  }
  return [cost, looks];
}

const bridges = [[1, 2, 4], [1, 3, 1], [2, 3, 2], [2, 4, 7],
  [3, 4, 3], [3, 5, 8], [4, 5, 5]];
const [cost, looks] = cheapestEachRound(5, bridges);
console.log("cost", cost, "bridge looks", looks);
const n = 10000, m = 100000;
console.log(n, "islands,", m, "bridges:", (n - 1) * m, "looks");
```

```text
cost 11 bridge looks 28
10000 islands, 100000 bridges: 999900000 looks
```

````

### Step 3 · Sort once, walk the bridges

The scan in each round only finds the next bridge in cost order. Sort the bridges once and walk them from the cheapest. For each bridge ask union-find whether its ends already have the same leader. If they do the bridge closes a loop, so skip it. If not, build it and join the groups. Each bridge is looked at once: 7 looks for the example, and the sort is O(m log m), which dominates.

<!-- play: kruskal-forest -->

````carousel

```python
def kruskal(n, bridges):
    # Step 3, the finished version: sort once, then walk the bridges
    parent = list(range(n + 1))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    cost = 0
    for a, b, w in sorted(bridges, key=lambda e: e[2]):
        ra, rb = find(a), find(b)
        if ra == rb:
            print(a, b, w, "skip")
        else:
            parent[ra] = rb
            cost += w
            print(a, b, w, "build")
    return cost


bridges = [(1, 2, 4), (1, 3, 1), (2, 3, 2), (2, 4, 7),
           (3, 4, 3), (3, 5, 8), (4, 5, 5)]
print("cost", kruskal(5, bridges), "after looking at", len(bridges),
      "bridges")
```

```text
1 3 1 build
2 3 2 build
3 4 3 build
1 2 4 skip
4 5 5 build
2 4 7 skip
3 5 8 skip
cost 11 after looking at 7 bridges
```

<!-- slide -->

```javascript
function kruskal(n, bridges) {
  // Step 3, the finished version: sort once, then walk the bridges
  const parent = Array.from({ length: n + 1 }, (_, i) => i);

  function find(x) {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  }

  let cost = 0;
  for (const [a, b, w] of [...bridges].sort((p, q) => p[2] - q[2])) {
    const ra = find(a), rb = find(b);
    if (ra === rb) {
      console.log(a, b, w, "skip");
    } else {
      parent[ra] = rb;
      cost += w;
      console.log(a, b, w, "build");
    }
  }
  return cost;
}

const bridges = [[1, 2, 4], [1, 3, 1], [2, 3, 2], [2, 4, 7],
  [3, 4, 3], [3, 5, 8], [4, 5, 5]];
console.log("cost", kruskal(5, bridges), "after looking at",
  bridges.length, "bridges");
```

```text
1 3 1 build
2 3 2 build
3 4 3 build
1 2 4 skip
4 5 5 build
2 4 7 skip
3 5 8 skip
cost 11 after looking at 7 bridges
```

````

This is **Kruskal's algorithm**. The check compares the scan with the sets, and the sorted walk with the scan, on 300 random islands, and counts looks on a larger case.

````carousel

```python
from itertools import combinations


def joins_all(n, chosen):
    label = list(range(n + 1))
    for a, b, w in chosen:
        old = label[b]
        for i in range(1, n + 1):
            if label[i] == old:
                label[i] = label[a]
    return len(set(label[1:])) == 1


def by_subsets(n, bridges):
    # the slowest way: every set of n - 1 bridges
    costs = [sum(w for a, b, w in pick)
             for pick in combinations(bridges, n - 1)
             if joins_all(n, pick)]
    return min(costs)


def by_rounds(n, bridges):
    # a scan of all bridges in each of n - 1 rounds
    label = list(range(n + 1))
    cost = looks = 0
    for _ in range(n - 1):
        best = None
        for a, b, w in bridges:
            looks += 1
            if label[a] != label[b] and (best is None or w < best[2]):
                best = (a, b, w)
        a, b, w = best
        cost += w
        old = label[b]
        for i in range(1, n + 1):
            if label[i] == old:
                label[i] = label[a]
    return cost, looks


def kruskal(n, bridges):
    parent = list(range(n + 1))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    cost = 0
    for a, b, w in sorted(bridges, key=lambda e: e[2]):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[ra] = rb
            cost += w
    return cost


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


def random_islands(n, extra):
    # a chain keeps every island reachable; extra bridges may repeat a pair
    bridges = [(i, i + 1, 1 + rnd(9)) for i in range(1, n)]
    for _ in range(extra):
        a, b = 1 + rnd(n), 1 + rnd(n)
        if a != b:
            bridges.append((a, b, 1 + rnd(9)))
    return bridges


wrong = [0, 0]
for _ in range(300):
    n = 2 + rnd(4)
    bridges = random_islands(n, rnd(5))
    slow = by_subsets(n, bridges)
    wrong[0] += by_rounds(n, bridges)[0] != slow
    wrong[1] += kruskal(n, bridges) != slow
print("300 random islands, rounds and sorted walk against the sets:",
      "wrong on", wrong[0], "and", wrong[1])
n = 200
bridges = random_islands(n, 1800)
cost, looks = by_rounds(n, bridges)
print(n, "islands,", len(bridges), "bridges: the rounds look", looks,
      "times, the sorted walk", len(bridges))
print("same cost:", "yes" if cost == kruskal(n, bridges) else "no")
```

```text
300 random islands, rounds and sorted walk against the sets: wrong on 0 and 0
200 islands, 1991 bridges: the rounds look 396209 times, the sorted walk 1991
same cost: yes
```

<!-- slide -->

```javascript
function joinsAll(n, chosen) {
  const label = Array.from({ length: n + 1 }, (_, i) => i);
  for (const [a, b] of chosen) {
    const old = label[b];
    for (let i = 1; i <= n; i++) if (label[i] === old) label[i] = label[a];
  }
  return new Set(label.slice(1)).size === 1;
}

function bySubsets(n, bridges) {
  // the slowest way: every set of n - 1 bridges
  let best = Infinity;
  const pick = [];
  function go(from) {
    if (pick.length === n - 1) {
      if (joinsAll(n, pick)) {
        best = Math.min(best, pick.reduce((sum, e) => sum + e[2], 0));
      }
      return;
    }
    for (let i = from; i < bridges.length; i++) {
      pick.push(bridges[i]);
      go(i + 1);
      pick.pop();
    }
  }
  go(0);
  return best;
}

function byRounds(n, bridges) {
  // a scan of all bridges in each of n - 1 rounds
  const label = Array.from({ length: n + 1 }, (_, i) => i);
  let cost = 0, looks = 0;
  for (let round = 1; round < n; round++) {
    let best = null;
    for (const [a, b, w] of bridges) {
      looks++;
      if (label[a] !== label[b] && (best === null || w < best[2])) {
        best = [a, b, w];
      }
    }
    const [a, b, w] = best;
    cost += w;
    const old = label[b];
    for (let i = 1; i <= n; i++) if (label[i] === old) label[i] = label[a];
  }
  return [cost, looks];
}

function kruskal(n, bridges) {
  const parent = Array.from({ length: n + 1 }, (_, i) => i);
  function find(x) {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  }
  let cost = 0;
  for (const [a, b, w] of [...bridges].sort((p, q) => p[2] - q[2])) {
    const ra = find(a), rb = find(b);
    if (ra !== rb) {
      parent[ra] = rb;
      cost += w;
    }
  }
  return cost;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

function randomIslands(n, extra) {
  // a chain keeps every island reachable; extra bridges may repeat a pair
  const bridges = [];
  for (let i = 1; i < n; i++) bridges.push([i, i + 1, 1 + rnd(9)]);
  for (let k = 0; k < extra; k++) {
    const a = 1 + rnd(n), b = 1 + rnd(n);
    if (a !== b) bridges.push([a, b, 1 + rnd(9)]);
  }
  return bridges;
}

const wrong = [0, 0];
for (let t = 0; t < 300; t++) {
  const n = 2 + rnd(4);
  const bridges = randomIslands(n, rnd(5));
  const slow = bySubsets(n, bridges);
  if (byRounds(n, bridges)[0] !== slow) wrong[0]++;
  if (kruskal(n, bridges) !== slow) wrong[1]++;
}
console.log("300 random islands, rounds and sorted walk against the sets:",
  "wrong on", wrong[0], "and", wrong[1]);
const n = 200;
const bridges = randomIslands(n, 1800);
const [cost, looks] = byRounds(n, bridges);
console.log(n, "islands,", bridges.length, "bridges: the rounds look",
  looks, "times, the sorted walk", bridges.length);
console.log("same cost:", cost === kruskal(n, bridges) ? "yes" : "no");
```

```text
300 random islands, rounds and sorted walk against the sets: wrong on 0 and 0
200 islands, 1991 bridges: the rounds look 396209 times, the sorted walk 1991
same cost: yes
```

````

[Solve Commutable Islands](/practice/code/commutable-islands/).

**Construction Cost** is the same walk with two more rules. The costs are large and the answer is asked modulo 1,000,000,007, and towns may be impossible to join. Accept the roads by their real costs and reduce only the running total. Count the roads built: a network over n towns has n - 1 of them, and fewer means some town was never joined, so the answer is -1. Pairs of towns may repeat and a road may join a town to itself: both have equal leaders and are skipped.

````carousel

```python
MOD = 1000000007


def build_cost(n, roads, reduce_first=False):
    parent = list(range(n + 1))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    # compare the real costs; reduce_first shows the mistake
    key = (lambda r: r[2] % MOD) if reduce_first else (lambda r: r[2])
    cost = joined = 0
    for u, v, w in sorted(roads, key=key):
        ru, rv = find(u), find(v)
        if ru != rv:
            parent[ru] = rv
            cost = (cost + w) % MOD
            joined += 1
    return cost if joined == n - 1 else -1


print(build_cost(3, [[1, 2, 5], [2, 3, 7], [1, 3, 9]]))
print(build_cost(3, [[1, 2, 5]]))
print(build_cost(3, [[1, 2, 500000003], [2, 3, 500000004]]))
dear = [[1, 2, 1000000008], [1, 2, 5]]
print(build_cost(2, dear), build_cost(2, dear, reduce_first=True))
```

```text
12
-1
0
5 1
```

<!-- slide -->

```javascript
const MOD = 1000000007;

function buildCost(n, roads, reduceFirst = false) {
  const parent = Array.from({ length: n + 1 }, (_, i) => i);
  function find(x) {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  }

  // compare the real costs; reduceFirst shows the mistake
  const key = reduceFirst ? (r) => r[2] % MOD : (r) => r[2];
  let cost = 0, joined = 0;
  for (const [u, v, w] of [...roads].sort((p, q) => key(p) - key(q))) {
    const ru = find(u), rv = find(v);
    if (ru !== rv) {
      parent[ru] = rv;
      cost = (cost + w) % MOD;
      joined++;
    }
  }
  return joined === n - 1 ? cost : -1;
}

console.log(buildCost(3, [[1, 2, 5], [2, 3, 7], [1, 3, 9]]));
console.log(buildCost(3, [[1, 2, 5]]));
console.log(buildCost(3, [[1, 2, 500000003], [2, 3, 500000004]]));
const dear = [[1, 2, 1000000008], [1, 2, 5]];
console.log(buildCost(2, dear), buildCost(2, dear, true));
```

```text
12
-1
0
5 1
```

````

[Solve Construction Cost](/practice/code/construction-cost/).

> [!pitfall] Reducing the costs before comparing them turns a cost of 1,000,000,008 into 1, so a dear road sorts first and the sum is wrong (1 instead of 5 in the last line). The remainder belongs to the final answer only. In a language with 64-bit integers, reduce the total after each addition.

## Damaged Roads · The same walk on a grid

Cities stand in rows and columns. The roads between neighbours need repairs of given costs: 0 means the road is fine, and -1 means none can be built. Repair roads so that every city can reach every other, as cheaply as possible, or report -1. The cities are the vertices, the roads that can be built are the edges, and the answer is again the minimum spanning tree. The new work is turning the grid into edges.

![Nine cities in three rows with the repair cost of each road. Eight roads are thick, two river roads are marked with a cross.](images/cities.svg)

*City (r, c) gets the number 3r + c. Eight roads are repaired, for 16.*

### By hand

The costs are drawn above. Which roads are free? Which road must be repaired, whatever else you choose, to reach city 8?

<details><summary>Answer</summary>

The roads 1-2 and 2-5 cost 0 and are already fine. City 8 has one road that can be built, 5-8 for 6, so it is in every answer. The total is 0 + 0 + 1 + 1 + 2 + 2 + 4 + 6 = 16.

</details>

### Step 1 · Scan for the cheapest road in every round

Number the cities r × columns + c and list each road once, the one to the right and the one below. Skip the roads marked -1. Then use the scan of the islands: 8 rounds, each looking at all 10 roads that can be built, 80 looks. On a 200 by 200 grid there are 79,600 roads and 39,999 rounds: 3,183,920,400 looks.

````carousel

```python
def roads_of(across, down):
    # city (r, c) is number r * cols + c; each road is listed once
    rows, cols = len(across), len(across[0]) + 1
    roads = []
    for r in range(rows):
        for c in range(cols - 1):
            if across[r][c] >= 0:
                roads.append((across[r][c], r * cols + c, r * cols + c + 1))
    for r in range(rows - 1):
        for c in range(cols):
            if down[r][c] >= 0:
                roads.append((down[r][c], r * cols + c, (r + 1) * cols + c))
    return rows * cols, roads


def repair_slow(across, down):
    # Step 1, the slow way: each round scans every road for the cheapest
    # one that still joins two groups
    cities, roads = roads_of(across, down)
    label = list(range(cities))
    cost = looks = 0
    for _ in range(cities - 1):
        best = None
        for w, a, b in roads:
            looks += 1
            if label[a] != label[b] and (best is None or w < best[0]):
                best = (w, a, b)
        if best is None:
            return -1, looks
        w, a, b = best
        cost += w
        old = label[b]
        for i in range(cities):
            if label[i] == old:
                label[i] = label[a]
    return cost, looks


across = [[2, 0], [5, 3], [1, -1]]
down = [[4, 1, 0], [2, -1, 6]]
cost, looks = repair_slow(across, down)
print("cost", cost, "road looks", looks)
rows = cols = 200
roads = rows * (cols - 1) + (rows - 1) * cols
print(rows, "by", cols, "cities,", roads, "roads:",
      (rows * cols - 1) * roads, "looks")
```

```text
cost 16 road looks 80
200 by 200 cities, 79600 roads: 3183920400 looks
```

<!-- slide -->

```javascript
function roadsOf(across, down) {
  // city (r, c) is number r * cols + c; each road is listed once
  const rows = across.length, cols = across[0].length + 1;
  const roads = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols - 1; c++) {
      if (across[r][c] >= 0) {
        roads.push([across[r][c], r * cols + c, r * cols + c + 1]);
      }
    }
  }
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols; c++) {
      if (down[r][c] >= 0) {
        roads.push([down[r][c], r * cols + c, (r + 1) * cols + c]);
      }
    }
  }
  return [rows * cols, roads];
}

function repairSlow(across, down) {
  // Step 1, the slow way: each round scans every road for the cheapest
  // one that still joins two groups
  const [cities, roads] = roadsOf(across, down);
  const label = Array.from({ length: cities }, (_, i) => i);
  let cost = 0, looks = 0;
  for (let round = 1; round < cities; round++) {
    let best = null;
    for (const [w, a, b] of roads) {
      looks++;
      if (label[a] !== label[b] && (best === null || w < best[0])) {
        best = [w, a, b];
      }
    }
    if (best === null) return [-1, looks];
    const [w, a, b] = best;
    cost += w;
    const old = label[b];
    for (let i = 0; i < cities; i++) {
      if (label[i] === old) label[i] = label[a];
    }
  }
  return [cost, looks];
}

const across = [[2, 0], [5, 3], [1, -1]];
const down = [[4, 1, 0], [2, -1, 6]];
const [cost, looks] = repairSlow(across, down);
console.log("cost", cost, "road looks", looks);
const rows = 200, cols = 200;
const roads = rows * (cols - 1) + (rows - 1) * cols;
console.log(rows, "by", cols, "cities,", roads, "roads:",
  (rows * cols - 1) * roads, "looks");
```

```text
cost 16 road looks 80
200 by 200 cities, 79600 roads: 3183920400 looks
```

````

### Step 2 · Sort the roads and walk them

Sort the roads and walk them with union-find, as for the bridges. Roads that cost 0 come first, so those cities are joined before anything is paid for. Count the roads built. A grid of R × C cities needs R × C - 1, and fewer means a river cut the region in two, which is -1. The lines of the output are the roads built, cheapest first.

````carousel

```python
def repair(across, down):
    # Step 2, the finished version: sort the roads, join with union-find
    rows, cols = len(across), len(across[0]) + 1
    roads = []
    for r in range(rows):
        for c in range(cols - 1):
            if across[r][c] >= 0:
                roads.append((across[r][c], r * cols + c, r * cols + c + 1))
    for r in range(rows - 1):
        for c in range(cols):
            if down[r][c] >= 0:
                roads.append((down[r][c], r * cols + c, (r + 1) * cols + c))
    roads.sort()
    parent = list(range(rows * cols))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    cost = joined = 0
    for w, a, b in roads:
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[ra] = rb
            cost += w
            joined += 1
            print("repair", a, "-", b, "cost", w)
    return cost if joined == rows * cols - 1 else -1


across = [[2, 0], [5, 3], [1, -1]]
down = [[4, 1, 0], [2, -1, 6]]
print("total", repair(across, down))
print("a river between the columns:", repair([[-1], [-1]], [[1, 1]]))
```

```text
repair 1 - 2 cost 0
repair 2 - 5 cost 0
repair 1 - 4 cost 1
repair 6 - 7 cost 1
repair 0 - 1 cost 2
repair 3 - 6 cost 2
repair 0 - 3 cost 4
repair 5 - 8 cost 6
total 16
repair 0 - 2 cost 1
repair 1 - 3 cost 1
a river between the columns: -1
```

<!-- slide -->

```javascript
function repair(across, down) {
  // Step 2, the finished version: sort the roads, join with union-find
  const rows = across.length, cols = across[0].length + 1;
  const roads = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols - 1; c++) {
      if (across[r][c] >= 0) {
        roads.push([across[r][c], r * cols + c, r * cols + c + 1]);
      }
    }
  }
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols; c++) {
      if (down[r][c] >= 0) {
        roads.push([down[r][c], r * cols + c, (r + 1) * cols + c]);
      }
    }
  }
  roads.sort((p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2]);
  const parent = Array.from({ length: rows * cols }, (_, i) => i);
  function find(x) {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  }

  let cost = 0, joined = 0;
  for (const [w, a, b] of roads) {
    const ra = find(a), rb = find(b);
    if (ra !== rb) {
      parent[ra] = rb;
      cost += w;
      joined++;
      console.log("repair", a, "-", b, "cost", w);
    }
  }
  return joined === rows * cols - 1 ? cost : -1;
}

const across = [[2, 0], [5, 3], [1, -1]];
const down = [[4, 1, 0], [2, -1, 6]];
console.log("total", repair(across, down));
console.log("a river between the columns:", repair([[-1], [-1]], [[1, 1]]));
```

```text
repair 1 - 2 cost 0
repair 2 - 5 cost 0
repair 1 - 4 cost 1
repair 6 - 7 cost 1
repair 0 - 1 cost 2
repair 3 - 6 cost 2
repair 0 - 3 cost 4
repair 5 - 8 cost 6
total 16
repair 0 - 2 cost 1
repair 1 - 3 cost 1
a river between the columns: -1
```

````

The check compares the sorted walk with the scan on 300 random regions, where a cost of -1 is as likely as a cost of 0.

````carousel

```python
def roads_of(across, down):
    rows, cols = len(across), len(across[0]) + 1
    roads = []
    for r in range(rows):
        for c in range(cols - 1):
            if across[r][c] >= 0:
                roads.append((across[r][c], r * cols + c, r * cols + c + 1))
    for r in range(rows - 1):
        for c in range(cols):
            if down[r][c] >= 0:
                roads.append((down[r][c], r * cols + c, (r + 1) * cols + c))
    return rows * cols, roads


def repair_slow(across, down):
    # the reference: scan every road in each round
    cities, roads = roads_of(across, down)
    label = list(range(cities))
    cost = 0
    for _ in range(cities - 1):
        best = None
        for w, a, b in roads:
            if label[a] != label[b] and (best is None or w < best[0]):
                best = (w, a, b)
        if best is None:
            return -1
        w, a, b = best
        cost += w
        old = label[b]
        for i in range(cities):
            if label[i] == old:
                label[i] = label[a]
    return cost


def repair(across, down):
    cities, roads = roads_of(across, down)
    roads.sort()
    parent = list(range(cities))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    cost = joined = 0
    for w, a, b in roads:
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[ra] = rb
            cost += w
            joined += 1
    return cost if joined == cities - 1 else -1


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = cut = 0
for _ in range(300):
    rows, cols = 1 + rnd(4), 1 + rnd(4)
    # a cost of -1 (no road) is as likely as 0 (already fine)
    across = [[rnd(6) - 1 for _ in range(cols - 1)] for _ in range(rows)]
    down = [[rnd(6) - 1 for _ in range(cols)] for _ in range(rows - 1)]
    slow = repair_slow(across, down)
    wrong += repair(across, down) != slow
    cut += slow == -1
print("300 random regions: wrong on", wrong)
print("regions that could not be joined:", cut)
```

```text
300 random regions: wrong on 0
regions that could not be joined: 73
```

<!-- slide -->

```javascript
function roadsOf(across, down) {
  const rows = across.length, cols = across[0].length + 1;
  const roads = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols - 1; c++) {
      if (across[r][c] >= 0) {
        roads.push([across[r][c], r * cols + c, r * cols + c + 1]);
      }
    }
  }
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols; c++) {
      if (down[r][c] >= 0) {
        roads.push([down[r][c], r * cols + c, (r + 1) * cols + c]);
      }
    }
  }
  return [rows * cols, roads];
}

function repairSlow(across, down) {
  // the reference: scan every road in each round
  const [cities, roads] = roadsOf(across, down);
  const label = Array.from({ length: cities }, (_, i) => i);
  let cost = 0;
  for (let round = 1; round < cities; round++) {
    let best = null;
    for (const [w, a, b] of roads) {
      if (label[a] !== label[b] && (best === null || w < best[0])) {
        best = [w, a, b];
      }
    }
    if (best === null) return -1;
    const [w, a, b] = best;
    cost += w;
    const old = label[b];
    for (let i = 0; i < cities; i++) {
      if (label[i] === old) label[i] = label[a];
    }
  }
  return cost;
}

function repair(across, down) {
  const [cities, roads] = roadsOf(across, down);
  roads.sort((p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2]);
  const parent = Array.from({ length: cities }, (_, i) => i);
  function find(x) {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  }
  let cost = 0, joined = 0;
  for (const [w, a, b] of roads) {
    const ra = find(a), rb = find(b);
    if (ra !== rb) {
      parent[ra] = rb;
      cost += w;
      joined++;
    }
  }
  return joined === cities - 1 ? cost : -1;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrong = 0, cut = 0;
for (let t = 0; t < 300; t++) {
  const rows = 1 + rnd(4), cols = 1 + rnd(4);
  // a cost of -1 (no road) is as likely as 0 (already fine)
  const across = [], down = [];
  for (let r = 0; r < rows; r++) {
    const line = [];
    for (let c = 0; c < cols - 1; c++) line.push(rnd(6) - 1);
    across.push(line);
  }
  for (let r = 0; r < rows - 1; r++) {
    const line = [];
    for (let c = 0; c < cols; c++) line.push(rnd(6) - 1);
    down.push(line);
  }
  const slow = repairSlow(across, down);
  if (repair(across, down) !== slow) wrong++;
  if (slow === -1) cut++;
}
console.log("300 random regions: wrong on", wrong);
console.log("regions that could not be joined:", cut);
```

```text
300 random regions: wrong on 0
regions that could not be joined: 73
```

````

[Solve Damaged Roads](/practice/code/damaged-roads/).

> [!pitfall] A road listed from both of its cities appears twice. Union-find skips the second copy, so the answer is right, but the sort has twice the work. A road marked 0 is a road: test for `>= 0`, not `> 0`, or the free roads disappear.

## Edge in MST · Which edges can be in a cheapest network?

A minimum spanning tree is not always unique: when weights tie there can be several. For each edge, decide whether **some** minimum spanning tree contains it.

### By hand

The edges are 1-2, 2-3 and 1-3 of weight 1, then 3-4 and 4-5 of weight 2, 3-5 of weight 3, and 1-5 of weight 9, in that order. Which are in some cheapest tree?

<details><summary>Answer</summary>

1 1 1 1 1 0 0. Any two of the three weight-1 edges join 1, 2 and 3, so each of the three can be chosen. 3-4 and 4-5 are needed to reach 4 and 5. Edge 3-5 (weight 3) is not needed, because 3-4 and 4-5 already join 3 and 5 using lighter edges. Edge 1-5 is also beaten by lighter edges.

</details>

### Step 1 · Ask each edge on its own

An edge of weight w is in some minimum spanning tree exactly when the edges lighter than w do not already join its two ends. If they do, a cheaper network exists without it. If they do not, the edge is the cheapest way across, so some tree can use it. So for every edge, gather all lighter edges and search from one end. That reads all m edges for each of the m edges: 49 reads for the example, and 40,000,000,000 for 200,000 edges.

````carousel

```python
def in_some_mst_slow(n, edges):
    # Step 1, the slow way: can lighter edges already join its ends?
    answer, reads = [], 0
    for u, v, w in edges:
        near = [[] for _ in range(n + 1)]
        for a, b, z in edges:
            reads += 1
            if z < w:
                near[a].append(b)
                near[b].append(a)
        seen, stack = {u}, [u]
        while stack:
            a = stack.pop()
            for b in near[a]:
                if b not in seen:
                    seen.add(b)
                    stack.append(b)
        answer.append(0 if v in seen else 1)
    return answer, reads


edges = [(1, 2, 1), (2, 3, 1), (1, 3, 1), (3, 4, 2),
         (4, 5, 2), (3, 5, 3), (1, 5, 9)]
answer, reads = in_some_mst_slow(5, edges)
print(*answer)
print("edge reads", reads)
m = 200000
print(m, "edges:", m * m, "edge reads")
```

```text
1 1 1 1 1 0 0
edge reads 49
200000 edges: 40000000000 edge reads
```

<!-- slide -->

```javascript
function inSomeMstSlow(n, edges) {
  // Step 1, the slow way: can lighter edges already join its ends?
  const answer = [];
  let reads = 0;
  for (const [u, v, w] of edges) {
    const near = Array.from({ length: n + 1 }, () => []);
    for (const [a, b, z] of edges) {
      reads++;
      if (z < w) {
        near[a].push(b);
        near[b].push(a);
      }
    }
    const seen = new Set([u]), stack = [u];
    while (stack.length) {
      const a = stack.pop();
      for (const b of near[a]) {
        if (!seen.has(b)) {
          seen.add(b);
          stack.push(b);
        }
      }
    }
    answer.push(seen.has(v) ? 0 : 1);
  }
  return [answer, reads];
}

const edges = [[1, 2, 1], [2, 3, 1], [1, 3, 1], [3, 4, 2],
  [4, 5, 2], [3, 5, 3], [1, 5, 9]];
const [answer, reads] = inSomeMstSlow(5, edges);
console.log(...answer);
console.log("edge reads", reads);
const m = 200000;
console.log(m, "edges:", m * m, "edge reads");
```

```text
1 1 1 1 1 0 0
edge reads 49
200000 edges: 40000000000 edge reads
```

````

### Step 2 · Decide a whole weight, then merge it

Sort the edges and handle them in groups of equal weight. When a group starts, the union-find holds exactly the groups that lighter edges make. An edge of the group whose ends have different leaders is in some tree. Decide **every** edge of the group first, and merge only afterwards. Edges of one group are alternatives of each other: if you merge as you go, the second edge of a triangle of three equal edges looks like a loop and is wrongly rejected. The cost is the sort plus near-constant work per edge.

````carousel

```python
def in_some_mst(n, edges):
    # Step 2, the finished version: decide a whole weight, then merge it
    order = sorted(range(len(edges)), key=lambda i: edges[i][2])
    parent = list(range(n + 1))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    answer = [0] * len(edges)
    i = 0
    while i < len(order):
        j = i
        while j < len(order) and edges[order[j]][2] == edges[order[i]][2]:
            j += 1
        group = order[i:j]
        for k in group:
            u, v, w = edges[k]
            answer[k] = 1 if find(u) != find(v) else 0
        for k in group:
            u, v, w = edges[k]
            ra, rb = find(u), find(v)
            if ra != rb:
                parent[ra] = rb
        print("weight", edges[order[i]][2], "edges", group)
        i = j
    return answer


edges = [(1, 2, 1), (2, 3, 1), (1, 3, 1), (3, 4, 2),
         (4, 5, 2), (3, 5, 3), (1, 5, 9)]
print(*in_some_mst(5, edges))
```

```text
weight 1 edges [0, 1, 2]
weight 2 edges [3, 4]
weight 3 edges [5]
weight 9 edges [6]
1 1 1 1 1 0 0
```

<!-- slide -->

```javascript
function inSomeMst(n, edges) {
  // Step 2, the finished version: decide a whole weight, then merge it
  const order = edges.map((_, i) => i);
  order.sort((p, q) => edges[p][2] - edges[q][2]);
  const parent = Array.from({ length: n + 1 }, (_, i) => i);
  function find(x) {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  }

  const answer = Array(edges.length).fill(0);
  let i = 0;
  while (i < order.length) {
    let j = i;
    while (j < order.length && edges[order[j]][2] === edges[order[i]][2]) {
      j++;
    }
    const group = order.slice(i, j);
    for (const k of group) {
      const [u, v] = edges[k];
      answer[k] = find(u) !== find(v) ? 1 : 0;
    }
    for (const k of group) {
      const [u, v] = edges[k];
      const ra = find(u), rb = find(v);
      if (ra !== rb) parent[ra] = rb;
    }
    console.log("weight", edges[order[i]][2],
      "edges [" + group.join(", ") + "]");
    i = j;
  }
  return answer;
}

const edges = [[1, 2, 1], [2, 3, 1], [1, 3, 1], [3, 4, 2],
  [4, 5, 2], [3, 5, 3], [1, 5, 9]];
console.log(...inSomeMst(5, edges));
```

```text
weight 1 edges [0, 1, 2]
weight 2 edges [3, 4]
weight 3 edges [5]
weight 9 edges [6]
1 1 1 1 1 0 0
```

````

The check compares the grouped walk with the slow way on 300 random graphs with loops and repeated pairs. Deciding one edge at a time is the plain Kruskal walk of the last section, and it fails here.

````carousel

```python
def in_some_mst_slow(n, edges):
    # the reference: can lighter edges already join the ends?
    answer = []
    for u, v, w in edges:
        near = [[] for _ in range(n + 1)]
        for a, b, z in edges:
            if z < w:
                near[a].append(b)
                near[b].append(a)
        seen, stack = {u}, [u]
        while stack:
            a = stack.pop()
            for b in near[a]:
                if b not in seen:
                    seen.add(b)
                    stack.append(b)
        answer.append(0 if v in seen else 1)
    return answer


def in_some_mst(n, edges, whole_weight=True):
    order = sorted(range(len(edges)), key=lambda i: edges[i][2])
    parent = list(range(n + 1))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    answer = [0] * len(edges)
    i = 0
    while i < len(order):
        j = i + 1
        while (whole_weight and j < len(order)
               and edges[order[j]][2] == edges[order[i]][2]):
            j += 1
        group = order[i:j]
        for k in group:
            answer[k] = 1 if find(edges[k][0]) != find(edges[k][1]) else 0
        for k in group:
            ra, rb = find(edges[k][0]), find(edges[k][1])
            if ra != rb:
                parent[ra] = rb
        i = j
    return answer


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = one_at_a_time = 0
for _ in range(300):
    n = 1 + rnd(6)
    edges = [(1 + rnd(n), 1 + rnd(n), 1 + rnd(4)) for _ in range(rnd(10))]
    slow = in_some_mst_slow(n, edges)
    wrong += in_some_mst(n, edges) != slow
    one_at_a_time += in_some_mst(n, edges, False) != slow
print("300 random graphs: wrong on", wrong)
print("deciding one edge at a time is wrong on", one_at_a_time)
```

```text
300 random graphs: wrong on 0
deciding one edge at a time is wrong on 58
```

<!-- slide -->

```javascript
function inSomeMstSlow(n, edges) {
  // the reference: can lighter edges already join the ends?
  const answer = [];
  for (const [u, v, w] of edges) {
    const near = Array.from({ length: n + 1 }, () => []);
    for (const [a, b, z] of edges) {
      if (z < w) {
        near[a].push(b);
        near[b].push(a);
      }
    }
    const seen = new Set([u]), stack = [u];
    while (stack.length) {
      const a = stack.pop();
      for (const b of near[a]) {
        if (!seen.has(b)) {
          seen.add(b);
          stack.push(b);
        }
      }
    }
    answer.push(seen.has(v) ? 0 : 1);
  }
  return answer;
}

function inSomeMst(n, edges, wholeWeight = true) {
  const order = edges.map((_, i) => i);
  order.sort((p, q) => edges[p][2] - edges[q][2]);
  const parent = Array.from({ length: n + 1 }, (_, i) => i);
  function find(x) {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  }

  const answer = Array(edges.length).fill(0);
  let i = 0;
  while (i < order.length) {
    let j = i + 1;
    while (wholeWeight && j < order.length
           && edges[order[j]][2] === edges[order[i]][2]) {
      j++;
    }
    const group = order.slice(i, j);
    for (const k of group) {
      answer[k] = find(edges[k][0]) !== find(edges[k][1]) ? 1 : 0;
    }
    for (const k of group) {
      const ra = find(edges[k][0]), rb = find(edges[k][1]);
      if (ra !== rb) parent[ra] = rb;
    }
    i = j;
  }
  return answer;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrong = 0, oneAtATime = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(6);
  const edges = [];
  const count = rnd(10);
  for (let k = 0; k < count; k++) {
    edges.push([1 + rnd(n), 1 + rnd(n), 1 + rnd(4)]);
  }
  const slow = inSomeMstSlow(n, edges).join();
  if (inSomeMst(n, edges).join() !== slow) wrong++;
  if (inSomeMst(n, edges, false).join() !== slow) oneAtATime++;
}
console.log("300 random graphs: wrong on", wrong);
console.log("deciding one edge at a time is wrong on", oneAtATime);
```

```text
300 random graphs: wrong on 0
deciding one edge at a time is wrong on 58
```

````

[Solve Edge in MST](/practice/code/edge-in-mst/).

> [!pitfall] "In some minimum spanning tree" and "in every minimum spanning tree" are different questions. In the triangle of three equal edges each edge is in some tree and none is in all of them. When every weight is different the tree is unique, and the two questions have the same answer.

## Cheat sheet

| If the question asks for | Use | Watch for |
|---|---|---|
| Fewest moves, every move costs 1 | A queue and a distance table | Mark when you add; -1 if unreachable |
| Cheapest route, moves cost 0 or 1 | A double-ended queue | Free moves to the front, costly moves to the back |
| Cheapest route, any cost not below 0 | A heap (Dijkstra, Graphs 3) | Skip an entry that was beaten |
| Which items are in one group | Union-find with a leader and a shortened path | Compare the leaders before joining |
| Cheapest network over everything | Sort the edges, keep each that joins two groups | Count n - 1 edges, else -1; reduce a remainder last |
| An edge in some cheapest network | Groups of equal weight, decide then merge | Do not merge while deciding |

## Practice

**1.** Can a knight go from (1, 1) to (2, 2) on a 2 by 2 board?

<details><summary>Check the board</summary>

No. The answer is -1: a 2 by 2 board has no legal jump at all.

</details>

**2.** In the grid with walls, the bottom-right cell also becomes a wall. What is the fewest walls now?

<details><summary>Check the end</summary>

2. The end cell counts, so the best route's one wall plus the end wall make two.

</details>

**3.** Two bridges are offered between the same two islands, for 9 and for 5. Which is built, and what happens to the other?

<details><summary>Check the loop</summary>

The bridge for 5 is built first. By the time the one for 9 comes up, both islands have the same leader, so it is skipped as a loop.

</details>

**4.** In Batches, the need is 18. Before and after the friendship 4-6 is added, how many batches qualify?

<details><summary>Check the merge</summary>

None before: the totals are 16, 8, 11 and 1. One after: the friendship joins {4, 5} and {6, 7} into a batch of 19.

</details>

**5.** Three parallel edges of weight 4 join the same two vertices. What does Edge in MST answer for them?

<details><summary>Check the tie</summary>

1 1 1. The tree needs one of them and they are equally good, so each is in some minimum spanning tree.

</details>

## Project · A cable plan

Accept offered cables as triples (from, to, price). Report the cheapest total, the cables to buy, and for every offered cable whether some cheapest plan contains it. Run it on the five islands and seven bridges: expect 11, the cables 1-3, 2-3, 3-4 and 4-5, and the list 0 1 1 0 1 0 1 (all prices differ, so the plan is unique and the two answers agree). Then change the price of 1-2 from 4 to 2 and check that both 1-2 and 2-3 are now in some cheapest plan. Finally make one island unreachable and check that your program says so instead of printing a total.

## Interview questions

> [!interview] Why can a plain queue not find the cheapest route when steps cost 0 or 1?
> It orders cells by the number of steps, not by the total cost. A cell reached for free after one step can be cheaper than a cell reached through a wall after one step. A deque puts free cells in front of costly ones, which restores the order.

> [!interview] When do you use 0-1 BFS and when Dijkstra?
> Use 0-1 BFS when every edge costs 0 or 1: it is linear, with no heap. Use Dijkstra when costs can be any non-negative number, at O(E log V). Neither works when a cost is negative.

> [!interview] What does union-find do inside Kruskal's algorithm?
> It answers "are these two ends already joined?" for each edge in near-constant time. Without it each answer would need a search, and the walk would cost far more than the sort.

> [!interview] Is the minimum spanning tree unique?
> Not when weights tie. If all weights are different, it is unique. With ties there can be several, and the total cost is the same for all of them.

## Quiz

1. How many jumps does a knight need from (1, 1) to (3, 3) on a 3 by 3 board?
2. What does a distance of -1 mean in the knight's table?
3. Which cells go to the front of the deque in 0-1 BFS?
4. In union-find, what must you check before joining two groups?
5. How many bridges does a network over 6 islands have, with no loop?
6. Three edges of equal weight form a triangle. Is each of them in some minimum spanning tree?

<details><summary>Check all six answers</summary>

1. Four.
2. No sequence of jumps reaches the square.
3. The cells reached with no wall to break: they cost nothing extra.
4. That the two leaders are different. Equal leaders mean the groups are already one.
5. Five: n - 1.
6. Yes. Any two of the three make a tree of the same weight, so each edge is in some tree, though none is in all of them.

</details>

[Take the full 16-question quiz with explanations](/practice/quiz/graphs-4/)

## Glossary

- **Layer** — all the squares with the same distance from the start.
- **Double-ended queue (deque)** — a queue you can push to and pop from at both ends.
- **Leader** — the member of a group that every member's pointers lead to.
- **Path halving** — making each visited member point at its grandparent while walking up to the leader.
- **Spanning tree** — edges that join all vertices without a loop.
- **Minimum spanning tree** — a spanning tree of the least total weight.

## Practice problems for this lecture

| Problem | What to work out | Level | |
|---|---|---|---|
| Knight On Chess Board | Fewest jumps on a board, or -1 | Medium | [Solve it now](/practice/code/knight-on-chess-board/) |
| Fewest Walls to Break | Cheapest route when walls cost 1 | Medium | [Solve it now](/practice/code/fewest-walls-to-break/) |
| Batches | Count groups whose total is large enough | Medium | [Solve it now](/practice/code/batches/) |
| Commutable Islands | Cheapest bridges that join everything | Medium | [Solve it now](/practice/code/commutable-islands/) |
| Construction Cost | The same, modulo a prime, or -1 | Medium | [Solve it now](/practice/code/construction-cost/) |
| Damaged Roads | The cheapest repairs on a grid | Hard | [Solve it now](/practice/code/damaged-roads/) |
| Edge in MST | Which edges some cheapest tree contains | Medium | [Solve it now](/practice/code/edge-in-mst/) |

## Go deeper on the site

- [Lecture 82 on the problem map](/practice/problem-map/#lecture-82)
- [Graphs 1](../07-graphs-1/README.md)
- [Graphs 3](../09-graphs-3/README.md)
- [Graphs 5](../11-graphs-5/README.md)
- [Queues and Deques](../../06-advanced-dsa-3/02-queues-and-deques/README.md)
- [Heaps 1](../../06-advanced-dsa-3/09-heaps-1/README.md)
- [Dijkstra's Shortest Paths](/practice/code/dijkstra-shortest-paths/)

## Further reading & sources

- [CP-Algorithms · 0-1 BFS](https://cp-algorithms.com/graph/01_bfs.html)
- [CP-Algorithms · Minimum spanning tree: Kruskal with a disjoint set union](https://cp-algorithms.com/graph/mst_kruskal_with_dsu.html)
- [CP-Algorithms · Disjoint set union](https://cp-algorithms.com/data_structures/disjoint_set_union.html)

## Next

Previous: [Graphs 3](../09-graphs-3/README.md) · Next: [Graphs 5](../11-graphs-5/README.md) · Track overview: [Track: Advanced DSA 4](../README.md)
