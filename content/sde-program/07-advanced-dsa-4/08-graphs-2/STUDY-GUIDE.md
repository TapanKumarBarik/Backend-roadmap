# Graphs 2
*Starting from many places, finding loops, and splitting a network in two*

> [!oneline] Seed a breadth-first search with every source and it measures the distance to the nearest one. In an undirected search a marked neighbour that is not your parent closes a cycle. A graph splits into two teams exactly when it has no odd cycle, and a search that alternates teams finds the split or the road that breaks it.

## 1 · A crate with two rotten oranges

A grocer keeps oranges in a crate of 3 rows and 4 columns. Each cell holds a rotten orange (2), a fresh one (1) or nothing (0). Each minute, every fresh orange that shares a side with a rotten one rots. The grocer wants the number of minutes until nothing fresh is left, or a report that some orange is safe for ever.

```mermaid
flowchart TD
  A["A|2 at top left"]:::blue --> B["B|(0,1) at minute 1"]:::green
  A --> C["C|(1,0) at minute 1"]:::green
  D["D|2 at bottom right"]:::blue --> E["E|(1,3) at minute 1"]:::green
  D --> F["F|(2,2) at minute 1"]:::green
  B --> G["G|(0,2) at minute 2"]:::grey
  C --> H["H|(1,1) at minute 2"]:::grey
  F --> I["I|(2,1) at minute 2"]:::grey
```
Figure: The crate as a graph of who rots whom. Two sources, seven fresh oranges, and every fresh orange within two steps of one of them.

A cell is a vertex. Two cells that share a side are joined by an edge. The orange at a cell rots at a minute equal to its shortest distance from any rotten cell. That is the key sentence of the section. The distance is to the *nearest* source, not to a chosen one.

### First attempt · Rescan the crate every minute

The obvious program loops: scan all cells, find the fresh ones that touch a rotten one, rot them all together after the scan, count a minute, stop when a scan changes nothing. On the 12-cell crate this takes two minutes of rot and a third scan that finds nothing, 36 looks in all. The cost is cells times scans. The rot advances one cell per minute at worst, and every minute costs a full scan. A 200 by 200 crate with one rotten corner needs 398 minutes, 399 scans and 15,960,000 looks, nearly all of them at cells that cannot change.

```pseudo
minutes = 0
repeat
    spread = list of fresh cells with a rotten side neighbour
    if spread is empty, stop
    make every cell in spread rotten
    minutes = minutes + 1
if any fresh cell remains, answer is -1 otherwise minutes
```

### Second attempt · One search per rotten orange

Only a cell next to a fresh one can spread rot. So give each rotten orange its own breadth-first search over the fresh cells. It yields the minute at which each fresh orange would rot if that orange were the only rotten one. Keep, for every orange, the smallest time it was ever offered, and answer with the largest of those smallest times.

| Source | Reaches | Slowest orange it reaches |
|---|---|---|
| Top left (0,0) | 6 of the 7 fresh | 4 minutes |
| Bottom right (2,3) | all 7 | 5 minutes |
| Both, smallest time per orange | all 7 | 2 minutes |

The last row is the answer, and it is neither 4 nor 5. A reader who runs two searches and reports the larger of the two numbers gets 5, wrong by 3. This failed on 69 of 300 random crates in the lecture. The method works but costs one search per source: 15 cell visits here, 8,028 visits for nine sources on a 30 by 30 crate that has only 900 cells.

### The observation · The sources are one layer

Add an imaginary stop that touches every rotten orange. A breadth-first search from that stop reaches every rotten orange in its first layer, then everything they touch in the second, and so on. Skip the imaginary stop: put every rotten orange in the queue with time 0 and run the ordinary loop of Graphs 1.

```pseudo
count fresh cells
for every cell
    when[cell] = unknown
    if cell is rotten
        when[cell] = 0
        enqueue cell
minutes = 0
while queue is not empty
    cell = remove front
    for each of the four side neighbours n inside the crate
        if n is fresh and when[n] is unknown
            when[n] = when[cell] + 1
            minutes = when[n]
            fresh = fresh - 1
            enqueue n
if fresh > 0 return -1
return minutes
```

Marking at the moment of queueing prevents two rotten neighbours from both enqueueing the same orange. Because a queue serves cells in order of non-decreasing time, the last cell queued has the largest time, and `minutes` ends as the answer. Each cell is queued once and reads four neighbours: O(rows × columns).

> [!worked] The crate, step by step
> Queue at the start: (0,0) and (2,3), both at time 0. Serving (0,0) rots (0,1) and (1,0). Serving (2,3) rots (1,3) and (2,2), all at time 1. Serving them rots (0,2) from (0,1), (1,1) from (1,0) and (2,1) from (2,2), all at time 2. Nothing is fresh, so the answer is 2 after 9 cell visits: 2 sources and 7 oranges.

> [!mistakes] The usual ways to get Rotten Oranges wrong
> Taking the largest of the per-source answers. Counting a final minute in which nothing rots, which reports one too many. Forgetting to count fresh oranges, so that an orange behind an empty cell is silently ignored instead of producing -1. Reading a neighbour before checking the bounds, which wraps a negative index in Python. Rotting oranges in place during the scan, so that a freshly rotten one spreads in the same minute.

### Distance of nearest cell

The same search answers a neighbouring question. For a grid of 0s and 1s, give every cell its distance to the nearest 1, moving up, down, left or right through any cell. Here every cell is passable and every 1 is a source. The slow way measures each cell against each 1, cells times ones: 24 looks for 12 cells and two 1s, 10,000,000 for a 100 by 100 grid with 1,000 ones. The search puts all 1s in the queue at distance 0 and reads 4 neighbours per cell, 40,000 checks on that grid.

```pseudo
for every cell
    dist[cell] = unknown
    if cell holds 1
        dist[cell] = 0
        enqueue cell
while queue is not empty
    cell = remove front
    for each of the four side neighbours n inside the grid
        if dist[n] is unknown
            dist[n] = dist[cell] + 1
            enqueue n
```

Be honest about size. On the 12-cell grid the slow way reads 24 entries and the search makes 48 neighbour checks. The advantage appears as the grid and the number of ones grow, because the slow way is a product and the search is a sum.

| Row | Col 0 | 1 | 2 | 3 |
|---|---|---|---|---|
| 0 | 2 | 2 | 1 | 0 |
| 1 | 1 | 2 | 2 | 1 |
| 2 | 0 | 1 | 2 | 2 |

The distances for the grid with 1s at (0,3) and (2,0).

> [!say] An interview answer
> Every cell wants its distance to the nearest 1. One breadth-first search from all the 1s at once does it in a single pass, because a cell is first reached from its nearest source and the first arrival is the shortest.

## 2 · Searching a graph you never draw

A rectangle has corners (0,0) and (x,y). You may stand on whole-number points. Circles of one radius r are placed in it. A point is blocked if it is inside a circle or on its edge. Each move goes to one of the eight neighbours. Can you get from the bottom left to the top right?

The vertices are the free points and the edges are the eight moves from a point. You never store them. The neighbours of (p,q) follow from adding −1, 0 or 1 to each coordinate and keeping the points inside the rectangle that are free. A graph that is described by a rule is an **implicit graph**.

### First attempt · Ask every circle each time

A breadth-first search from (0,0) asks, at every neighbour, whether any circle blocks it. A blocked point is never marked as seen, so each of its eight neighbours asks about it again. On the 6 by 4 rectangle with circles at (3,0) and (3,4) the search makes 95 circle tests. With a third circle at (3,2) it makes 75, then reports that no way exists.

### Second attempt · A table of blocked points

Decide once which points are blocked: for each of the (x+1)(y+1) points, test each circle. Then the search reads one table cell per neighbour. This is 70 tests on the small rectangle and 10,201,000 for the largest, with 1,000 circles on a 101 by 101 grid.

### The observation · A circle only reaches its own square

A circle of radius r cannot block a point that is more than r away from its centre along either axis. Visit only the (2r+1)² points in the square around the centre, clip the square to the rectangle, and test each. That is 12 tests on the small rectangle, and at most 1,000 × (2r+1)² on the largest. The lecture counts 7,350 tests for 150 circles of radius 3 against 1,530,150 for the table.

```pseudo
blocked = table of false, (x+1) rows and (y+1) columns
for each circle (cx, cy)
    for px from max(0, cx - r) to min(x, cx + r)
        for py from max(0, cy - r) to min(y, cy + r)
            if (px - cx)^2 + (py - cy)^2 <= r^2
                blocked[px][py] = true
if blocked[0][0] or blocked[x][y], return false
search from (0,0) over the eight moves, skipping blocked and seen points
return whether (x,y) was reached
```

> [!worked] The small rectangle
> x = 6, y = 4, r = 1. Circles at (3,0) and (3,4) block (2,0), (3,0), (4,0), (3,1), (2,4), (3,4), (4,4), (3,3). The point (3,2) is free, so a route exists: (0,0), (1,1), (2,2), (3,2), (4,2), (5,3), (6,4). A circle at (3,2) blocks (3,1), (3,2), (3,3), (2,2) and (4,2). Column 3 is then blocked from top to bottom and no route exists.

> [!mistakes] Valid Path pitfalls
> Writing < where ≤ is needed, so that a point on the edge of a circle is not blocked. Allowing only four moves, which disagrees with the statement when two circles touch only at a corner. Not clipping the circle's square, so negative indexes wrap round. Forgetting that the start or the end may itself be blocked. Swapping x and y when the rectangle is not square.

## 3 · Cycles in an undirected graph

A graph with two-way roads has a cycle if you can leave a stop, use distinct roads and return. Take six stops with roads 1–2, 2–3, 3–4, 4–5 and 2–4, and stop 6 alone. Stops 2, 3, 4 form a triangle.

```mermaid
flowchart TD
  S1["1"]:::grey --- S2["2"]:::blue
  S2 --- S3["3"]:::blue
  S3 --- S4["4"]:::blue
  S2 --- S4
  S4 --- S5["5"]:::grey
  S6["6"]:::grey
```
Figure: The triangle 2, 3, 4 is the only cycle. Stops 1 and 5 hang off it. Stop 6 is a group of its own.

### First attempt · Remove each road in turn

A road is on a cycle exactly when its two ends are still connected without it. So for every road, search from one end without that road and see whether the other end is found. The lecture counts the adjacency entries read: 40 on the five-road map above. On a path of 400 stops, which has no cycle at all, it still reads 159,201 entries, because every road is tested and each test may walk the whole path. The cost is roads times (stops + roads).

### The observation · Remember who found each stop

Run one traversal and remember the parent of each stop, the stop that first reached it. Roads that find a new stop form a forest, and a forest has no cycle. A road that leads to a stop already met is the only kind that can close one. But every stop reads the road it was found along, and that neighbour is marked because it is the parent. Two rules:

1. a neighbour that is the parent is the road you came along: skip it;
2. any other marked neighbour was reached by a different route, and that route together with this road closes a cycle.

```pseudo
mark = all false, parent = all none
for each stop s
    if mark[s], continue
    mark[s] = true
    push s
    while stack not empty
        u = pop
        for each neighbour v of u
            if v equals parent[u], continue
            if mark[v], return true
            mark[v] = true
            parent[v] = u
            push v
return false
```

| Entry read | Marked | Parent | Decision |
|---|---|---|---|
| 1 reads 2 | no | no | mark 2 |
| 2 reads 1 | yes | yes | skip |
| 2 reads 3 | no | no | mark 3 |
| 2 reads 4 | no | no | mark 4 |
| 4 reads 3 | yes | no | cycle |

The search stops after 5 reads on this map. Without the road 2–4 the map has no cycle and all 8 entries are read. On a path of 400 stops the same work is 798 entries.

> [!mistakes] Cycle detection pitfalls
> Forgetting the parent: every map with a road is reported as cyclic, which the lecture found wrong on 179 of 300 random maps. Starting only at stop 1, so a cycle in another group is missed. Marking a stop when it is taken off the stack instead of when it is pushed. If the same road can appear twice, two roads between one pair of stops are a cycle of length two. Skipping the parent by stop number then misses it. Skip the road's own number instead.

### A counting shortcut

A forest on n stops with g groups has exactly n − g roads, because a tree on k stops has k − 1. One more road than that must join two stops of one group and closes a cycle. So count groups with any traversal and compare the number of roads with n − g. Here 6 stops in 2 groups allow 4 roads and the map has 5, so there is a cycle. This answers yes or no but does not find the cycle.

## 4 · Colouring a ring

A ring of n stops joins stop i to stop i + 1 and stop n to stop 1. Paint stops so joined stops differ. What is the smallest number of colours?

### First attempt · Try every painting

Try every painting with one colour, then two, then three, until one works. The count tried grows quickly: 15 paintings to find that 3 stops need 3 colours, 87 to find that 8 stops need 2, and for 31 stops the third colour alone has 617,673,396,283,947 candidates. The answers follow a pattern: 3, 2, 3, 2, 3, 2 for 3 to 8 stops.

### The observation · The colours have no choice

With two colours, stop 1 is A, so stop 2 must be B, stop 3 A, and so on. The colour of stop i is A when i is odd and B when i is even. The walk comes back to stop 1 after n stops. If n is even, stop n is B and the closing road joins B to A. If n is odd, stop n is A, the same as stop 1, and two colours fail. Three colours always work for an odd ring: paint stops 1 to n − 1 alternately and stop n with a third colour, which differs from its two neighbours.

```pseudo
if n is even, return 2
return 3
```

> [!worked] Rings of 5 and 6
> Five stops painted 1, 2, 1, 2, 3: every joined pair differs. Six stops painted 1, 2, 1, 2, 1, 2: stop 6 is 2 and stop 1 is 1. One million stops need 2 colours, 999,999 stops need 3.

> [!mistakes] Ring pitfalls
> Answering 2 for every ring, or looking at n modulo 3. The parity of n is the only thing that matters. For n = 1 or 2 the ring is not a simple cycle and the problem does not allow it.

## 5 · Two teams

A graph is **bipartite** when its stops can be split into two teams so that every road joins different teams. The ring above shows the whole story for one cycle: an even ring splits and an odd one does not. For any graph the statement is: bipartite if and only if there is no cycle of odd length.

```mermaid
flowchart TD
  T1["1|A"]:::blue --- T2["2|B"]:::green
  T2 --- T3["3|A"]:::blue
  T3 --- T4["4|B"]:::green
  T4 --- T1
  T4 --- T5["5|A"]:::blue
```
Figure: A square 1, 2, 3, 4 with a tail to 5, split into teams A and B. Adding the road 2–4 would join two stops of team B.

### First attempt · Try every split

Each of n stops is on team A or B, so there are 2^n splits. Try them all, stopping at the first split in which every road joins different teams. The square with a tail splits after 11 tries. The same map plus the road 2–4 has no split and tries all 32. For 40 stops with no split the count is 1,099,511,627,776.

### The observation · One stop decides the rest

Put one stop on team A. Its neighbours must be team B. Their neighbours must be team A. Nothing is guessed. So run a breadth-first search, give each newly met stop the team opposite to the stop that met it, and watch for a road that joins two stops of the same team. That road, together with the two search routes that end at its ends, is an odd cycle, so no split can exist.

```pseudo
team = all unknown
for each stop s
    if team[s] is known, continue
    team[s] = A
    enqueue s
    while queue is not empty
        u = remove front
        for each neighbour v of u
            if team[v] is unknown
                team[v] = opposite of team[u]
                enqueue v
            otherwise if team[v] equals team[u]
                return no split
return split exists
```

The outer loop is Graphs 1's component loop: each group is independent, so each unmet stop starts a new search. A road from a stop to itself puts the stop on the same team as itself, so it is always a clash. A repeated road is harmless: it joins the same two teams again.

> [!worked] Why the clash is an odd cycle
> In the square with road 2–4, stop 1 is A, stops 2 and 4 are B, and stop 3, a neighbour of both, is A. The road 2–4 joins two B stops. Roads 2–3, 3–4 and 4–2 form a triangle, a cycle of 3 roads, which is odd. No split of a triangle exists: two of its three stops always share a team.

> [!mistakes] Bipartite check pitfalls
> Searching only from stop 1, so that an odd cycle in another group is missed. Marking a stop when it leaves the queue and not when it enters, which lets two stops queue it. Forgetting the self-road. Treating a directed edge list as two-way. The search must add each road to both stops' lists, or it can miss a clash that is only visible from the other end.

### Counting roads in a tree

A kingdom has n cities and n − 1 two-way roads forming a tree. How many new roads can be built so that it can still be split into two teams? A tree has no cycle, so it splits in exactly one way, by colouring alternately out from one city. Let a cities be on one team and b on the other, a + b = n. A new road between two cities of the same team closes a cycle with the tree path between them, and that path has an even number of roads, so the cycle has an odd number. Every pair on opposite teams can take a road, and all of them together keep the split valid. The pairs on opposite teams are a × b, and the n − 1 tree roads are among them.

```pseudo
colour the tree with two teams from city 1
a = cities on team A, b = cities on team B
return a * b - (n - 1)
```

> [!worked] Seven cities
> Roads 1–2, 1–3, 1–4, 4–5, 4–6, 6–7. Team A has 1, 5, 6 and team B has 2, 3, 4, 7, so a = 3 and b = 4. The answer is 12 − 6 = 6. Testing each of the 15 missing roads with the bipartite check also finds 6 that keep the split. A path of 100,000 cities has 50,000 on each team: 50,000 × 50,000 − 99,999 = 2,499,900,001, more than fits in 32 bits.

## 6 · Practice workbook

### Rotten Oranges

Predict the answer before coding, then check each of these: a crate with no rotten orange and one fresh orange (−1), a crate of one empty cell (0), a crate with only rotten oranges (0), a crate with a fresh orange behind a wall of empty cells (−1), a single long row with rotten oranges at both ends (about half the length).

| Crate | Answer | What it tests |
|---|---|---|
| 2 1 1 1 2 | 2 | Two sources meet in the middle |
| 2 1 0 1 | −1 | A fresh orange behind an empty cell |
| 0 | 0 | Nothing to rot |
| 1 | −1 | Fresh and no source |

### Distance of nearest cell

A grid with a 1 in one corner of a 200 by 200 grid has distance 398 in the opposite corner. Test a single row, a single column, a grid full of 1s (all zeros) and a grid with one 1 in the middle.

### Valid Path

Try a rectangle of size 0 by 0, a start that is blocked, an end that is blocked, a circle larger than the rectangle and a row of circles that touch at a corner.

### Cycle in Undirected Graph

Test a single stop, two stops with one road, a triangle, a tree, a forest in which only the last group has a cycle, and a long path of 100,000 stops, which a recursive search could not survive.

### Coloring a Cycle Graph and Check Bipartite Graph

Run rings of 3, 4, 5 and 6 stops. Add a chord to a ring of 4 stops between opposite stops: the graph stays bipartite. Add a chord between neighbours of a stop: it does not.

### Construct Roads

A star gives 0. A path of 4 cities gives 1. Two trees with the same number of cities can give different answers because the team sizes differ.

## 7 · Design lab · Which graph is hiding in this task?

A warehouse robot moves on a grid of shelves. Some shelf cells are blocked. Tasks: how soon can any of three charging stations be reached from each cell; is there a route from the door to the loading dock; is the layout two-colourable so that robots can alternate lanes.

The first question is a multi-source search from the three stations: the layout is the graph and the stations are the sources. The second is a plain search from one source. The third is a bipartite check of the grid graph, which is always bipartite (colour a cell by the parity of its row plus column). Each of these is one of the loops of this lecture with a different seed or a different question asked of the result. Naming the graph, the sources and what the layers mean is most of the work.

### Test without trusting the implementation

For every program of this lecture there is a slow reference: scan the crate each minute, measure each cell against each 1, test each split, remove each road. On small random inputs the fast version must agree with the reference. Shuffle the order of the roads: distances and yes-or-no answers must not change. Add a duplicate road: reachability and bipartiteness must not change. Add an isolated stop: the answers about the other stops must not change.

## Key terms

- **Multi-source search** — a breadth-first search whose queue starts with several vertices, all at distance 0.
- **Layer** — all vertices at one distance from the nearest source.
- **Implicit graph** — a graph whose neighbours come from a rule instead of stored lists.
- **Parent** — the vertex that first reached another vertex in a search.
- **Cycle** — a route that returns to its start without using a road twice.
- **Forest** — a graph with no cycle. With n vertices and g groups it has n − g edges.
- **Bipartite** — splittable into two teams so that every edge joins different teams.
- **Odd cycle** — a cycle with an odd number of edges, the only obstruction to a split.
- **Group** — a connected component of an undirected graph.

## Interview questions

### Why start every rotten orange in the queue together instead of searching from each? {basic}

An orange rots at the first minute any rotten orange reaches it, which is its distance to the nearest source. A queue seeded with all sources at time 0 gives every cell that distance the first time the cell is reached. One search per source and a maximum would be wrong whenever sources share the work, and costs one search per source.

### What changes in Rotten Oranges if the answer must also say which orange rotted last? {tricky}

Nothing in the loop. Remember the last cell enqueued: it has the largest time. Several cells can tie, and the first one is only one of them.

### Why is the parent skipped in cycle detection, and what breaks if roads can repeat? {tricky}

Every road is stored at both ends, so reading a stop's list always reaches the stop it came from, which is marked. Skipping it by stop number is right when no two roads join the same pair. When roads can repeat, two roads between one pair are a cycle of length two and skipping by stop number misses it. Skip by road number instead.

### How can you tell a graph has a cycle without searching for it? {tricky}

Count the groups g. A forest on n stops has n − g edges, so more edges than that means a cycle. It says there is one but not where.

### How would you find a cycle you can print and not only detect one? {scenario}

Keep parents. At the clash between u and v, walk up the parent chain from u and from v until the chains meet. The two chains and the clash road are the cycle. The same walk gives the odd cycle when a bipartite check fails.

### Is a grid graph bipartite? {basic}

Yes. Colour a cell by whether row plus column is even or odd. Every move changes that sum by one, so every edge joins different colours.

### A map has a million stops in one long ring. How do you avoid a stack overflow? {scenario}

Use an explicit queue or stack in place of recursion. In JavaScript or Python, a recursion a million deep exhausts the call stack long before the loop finishes.

### Two circles touch at one point. Can a path go through the point? {tricky}

Only if the touching point is a free point of the grid. With whole-number points and eight moves, a path may go diagonally between two blocked points that only touch at a corner. Using four moves would disagree with the statement.

> [!cheat]
> - Many sources, one question: put all sources in the queue at distance 0.
> - Count fresh cells so that "never" is −1, not a large number.
> - Check bounds before reading a neighbour.
> - Mark when queueing, not when serving.
> - Undirected cycle: skip the parent, fear any other marked neighbour; start a search in every group.
> - Forest check: roads equal stops minus groups.
> - Ring colours: 2 if the length is even, otherwise 3.
> - Two teams: alternate along the search, new search per group, a road inside one team is an odd cycle.
> - Tree plus roads that keep two teams: a × b − (n − 1).
