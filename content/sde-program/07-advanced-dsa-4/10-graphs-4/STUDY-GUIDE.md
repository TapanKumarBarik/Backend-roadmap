# Graphs 4
*Two meanings of cheapest: the cheapest route and the cheapest network*

> [!oneline] A shortest-path search is chosen by what one step costs: a queue for 1, a double-ended queue for 0 or 1, a heap for anything not negative. A cheapest network is a different question: sort the edges and keep each one that joins two groups.

## 1 · Pick the container by the cost of a step

A search that serves vertices in order of distance is only as good as its container. Graphs 1 used a first-in, first-out queue because every step added exactly 1 to the distance, so the queue held at most two distances at once and its order was already the right one. This lecture asks what changes when steps cost something else, and then asks a different question: not "how far is it from here to there" but "which links do I keep so that everything is joined".

```mermaid
flowchart TD
  A["What does one step cost?"]:::blue --> B["Always 1|queue"]:::green
  A --> C["0 or 1|double-ended queue"]:::orange
  A --> D["Any amount, not negative|heap"]:::purple
  A --> E["Not a route at all|sort the edges, union-find"]:::pink
```
Figure: The container follows from the cost of one step. A cheapest network is answered by sorting, not by searching.

| Cost of one step | Container | Time | Where it appears here |
|---|---|---|---|
| Always 1 | Queue | O(V + E) | Knight On Chess Board |
| 0 or 1 | Double-ended queue | O(V + E) | Fewest Walls to Break |
| Any amount, not negative | Heap | O(E log V) | the middle step of Fewest Walls to Break; Graphs 3 |
| No route, a whole network | Sort and union-find | O(m log m) | Commutable Islands and the rest |

Graphs 3 builds union-find and Dijkstra in full and Graphs 5 adds Prim's algorithm. The problems of this day need the small versions first, so this guide builds them in the order the problems ask for them.

## 2 · Knight On Chess Board: count the jumps

The squares of the board are vertices and each legal jump is an edge of cost one. On a 3 by 3 board the knight in corner (1, 1) reaches the opposite corner in four jumps: (1,1), (2,3), (3,1), (1,2), (3,3). It never lands on the middle square. Every jump from the middle leaves the board, and a jump is the same in both directions, so nothing on the board can jump onto it.

### First attempt: every sequence of k jumps

Ask whether some sequence of exactly k jumps ends on the target, for k = 0, 1, 2 and so on, and stop at the first k that works. The program that tries sequences needs 34 calls for the 3 by 3 trip, 49 for a target three jumps away and 3,423 calls for the 8 by 8 corner-to-corner trip of six jumps. Each extra jump multiplies the work by about six: 79 sequences of 3 jumps from a corner, 2,835 of 5 and 102,839 of 7. On a 300 by 300 board the corner-to-corner answer is 200 jumps, which this method cannot reach.

```pseudo
function reachable(position, jumpsLeft)
    if jumpsLeft is 0
        return position equals target
    for each of the eight jumps
        next = position moved by the jump
        if next is on the board and reachable(next, jumpsLeft - 1)
            return true
    return false

for k = 0, 1, 2, ... up to a cap
    if reachable(start, k), return k
return -1
```

### The observation

The same square is reached again and again by different sequences: 3,423 calls for 64 squares. A square first reached with d jumps never needs a longer sequence later. So mark a square when it is first reached and put it in a queue. The queue serves distance 0, then distance 1, then distance 2.

```pseudo
function knightDistance(rows, cols, start)
    dist = table of size (rows + 1) by (cols + 1), every cell -1
    dist[start] = 0
    queue = [start]
    while queue is not empty
        square = remove the front of queue
        for each of the eight jumps
            next = square moved by the jump
            if next is on the board and dist[next] is -1
                dist[next] = dist[square] + 1
                add next to the back of queue
    return dist
```

Each square enters the queue once and tries eight jumps once: 64 × 8 = 512 looks on 8 by 8, and 90,000 × 8 = 720,000 on 300 by 300. A square with distance -1 at the end cannot be reached, so the answer for it is -1; the middle of the 3 by 3 board is the example. On 300 random small boards the table agrees with the slow program, with a cap of 7 jumps, which is enough because a 4 by 4 board needs at most 5.

> [!mistakes]
> - Making the table rows by columns the wrong way round: a square board hides it and a 2 by 3 board does not.
> - Marking a square when it is taken from the queue instead of when it is added, which queues it more than once.
> - Forgetting that squares count from 1, so a table needs one spare row and column.
> - Answering 0 instead of -1 for a square the knight cannot reach.

## 3 · Fewest Walls to Break: 0-1 BFS

A walker crosses a grid from top left to bottom right. Entering an open cell costs 0 and entering a wall costs 1. On the lecture's 4 by 5 grid the shortest route takes 7 steps and breaks 2 walls, while a route of 9 steps breaks only 1. A search that counts steps answers a different question.

### First attempt: sweep until nothing improves

Start every distance high, set the start to its own cost, and sweep over all cells, lowering a neighbour whenever a cell's distance plus the neighbour's cost is smaller. Stop after a sweep that changed nothing.

```pseudo
dist = every cell a large number; dist[start] = cost of start
repeat
    changed = false
    for each cell c, for each neighbour n of c
        if dist[c] + cost[n] < dist[n]
            dist[n] = dist[c] + cost[n]
            changed = true
until changed is false
```

The 4 by 5 grid needs 3 sweeps and 240 looks. A winding corridor needs a sweep for each bend: 20 sweeps and 8,000 looks at 10 by 10, 97 sweeps and 155,200 looks at 20 by 20, and 205 sweeps and 738,000 looks at 30 by 30.

### First observation: continue from the cheapest cell

A cell whose distance cannot be beaten is final. So always continue from the unfinished cell with the fewest walls so far. A heap gives it. Each cell is taken once; an entry that was beaten after it was pushed is skipped when it comes out. This is Dijkstra's algorithm.

```pseudo
dist = every cell large; dist[start] = cost of start
heap = [(dist[start], start)]
while heap is not empty
    (d, c) = remove the smallest entry of heap
    if d is more than dist[c], continue
    for each neighbour n of c
        if d + cost[n] < dist[n]
            dist[n] = d + cost[n]
            add (dist[n], n) to heap
```

The corridors take 100, 400 and 900 pops, but the heap makes 508, 3,134 and 8,601 moves, swaps inside the heap that each push and pop pay for. On the small grid it makes 20 pops and 39 moves.

### Second observation: only two distances are ever waiting

Every step costs 0 or 1, so the heap holds at most two different distances, d and d + 1. It has nothing to sort. A cell reached for free has the same distance as the cell it came from, so it goes to the front of a double-ended queue; a cell reached through a wall has one more, so it goes to the back. The front always holds the smallest distance.

```pseudo
dist = every cell large; dist[start] = cost of start
deque = [start]
while deque is not empty
    c = remove the front of deque
    for each neighbour n of c
        if dist[c] + cost[n] < dist[n]
            dist[n] = dist[c] + cost[n]
            if cost[n] is 1, add n to the back of deque
            otherwise add n to the front of deque
```

On the 4 by 5 grid there are 20 pops, 11 pushes to the front and 8 to the back, and no heap moves at all. The corridors take 100, 400 and 900 pops. A push at either end is one step.

> [!worked] What goes wrong if free cells go to the back
> The distances stay correct, because a smaller distance is accepted whenever it appears. The cells are no longer taken in order, so some are taken more than once: 29 pops instead of 20 on the small grid, and 4,681 instead of 900 on the 30 by 30 corridor.

On 300 random grids the heap version and the deque version agree with the sweeps. A deque is right only when every cost is 0 or 1. With costs such as 0, 2 and 5 the heap is needed, and with a negative cost neither works.

## 4 · Batches: a leader for each group

Students become friends in pairs. A batch is a group joined by chains of friendships and the question is how many batches have a total strength of at least `need`. Take eight students with strengths 5, 3, 8, 2, 6, 4, 7, 1 and friendships 1-2, 2-3, 4-5, 6-7, 3-1, 7-6. The batches are {1, 2, 3} with 16, {4, 5} with 8, {6, 7} with 11 and {8} with 1, so two batches have at least 10.

### First attempt: relabel the whole class

Every student has a label. To join two students with different labels, change every student of the second label to the first, which means scanning all n students.

```pseudo
label[s] = s for every student s
for each friendship (u, v)
    if label[u] differs from label[v]
        old = label[v]
        for each student s
            if label[s] equals old, set label[s] = label[u]
total[g] = sum of strength[s] over students with label g
answer = number of labels g with total[g] at least need
```

The example costs 32 looks. If student 1 is a friend of each of 999 others, every join scans all 1,000 students: 999,000 looks. For 100,000 students it is 9,999,900,000.

### Observation: a join should change one thing

Let each student keep a pointer to a leader, and let a leader point at itself. To find a group, follow the pointers up. To join two groups, make one leader point at the other and add the totals there. Only one pointer changes. The price is that a long chain of pointers makes a search long: in the star of 1,000 friends the searches cost 498,501 steps in all.

```pseudo
find(x)
    while parent[x] is not x
        x = parent[x]
    return x

join(u, v)
    a = find(u); b = find(v)
    if a is not b
        parent[a] = b
        total[b] = total[b] + total[a]
```

### Second observation: shorten the path you walk

While walking up, make each student you stand on point at their grandparent. That is path halving: each search cuts the chain it walked by about half. The star of 1,000 friends then costs 998 steps in all, and 100,000 friends cost 99,998. The reading list gives the exact bounds for shortening paths: alone it gives logarithmic time on average, and joining the smaller group under the larger one as well makes it almost constant.

```pseudo
find(x)
    while parent[x] is not x
        parent[x] = parent[parent[x]]
        x = parent[x]
    return x
```

The answer counts the leaders, the students who point at themselves, whose total is at least `need`. On 300 random classes union-find agrees with a search from each student.

> [!mistakes]
> - Joining without comparing the two leaders. A repeated pair, or a pair naming one student twice, adds a group's total to itself: wrong on 57 of 300 random classes.
> - Counting students instead of leaders.
> - Reading `parent[x]` of a student who is not a leader as if it were their leader.
> - Using "more than" for a need that says "at least".

## 5 · Commutable Islands and Construction Cost: the cheapest network

Five islands and seven offered bridges: 1-2 costs 4, 1-3 costs 1, 2-3 costs 2, 2-4 costs 7, 3-4 costs 3, 3-5 costs 8 and 4-5 costs 5. Build bridges so every island is reachable at the least total. A set of bridges that joins n islands without a loop has n - 1 bridges, a spanning tree, and the cheapest is a minimum spanning tree. Here it is 1-3, 2-3, 3-4 and 4-5 for 11.

### First attempt: every set of n - 1 bridges

```pseudo
best = none
for each set S of n - 1 bridges
    if S joins all the islands
        if best is none or cost(S) is below best, best = cost(S)
return best
```

For the example that is 35 sets, 4 of the 7 bridges. For 20 islands and 40 bridges it is 131,282,408,400 sets.

### Observation: the cheapest bridge that leaves a group is safe

Suppose a cheapest network did not contain the cheapest bridge that leaves some group. That network crosses the same gap with another bridge that costs at least as much. Swapping the other bridge for the cheaper one gives a network no worse. So repeat n - 1 times: scan all bridges and take the cheapest whose ends are in different groups.

```pseudo
repeat n - 1 times
    pick the cheapest bridge whose two ends are in different groups
    build it and merge the two groups
```

That is 4 rounds of 7 looks, 28 looks for the example, with the same cost 11. At 10,000 islands and 100,000 bridges it is 999,900,000 looks.

### Second observation: the scan only finds the next bridge in cost order

Sort the bridges once and walk them from the cheapest. Ask the union-find whether the two ends have the same leader. If they do, the bridge closes a loop: skip it. Otherwise build it and join the groups. This is Kruskal's algorithm.

```pseudo
sort bridges by cost, cheapest first
leader of each island is itself
total = 0
for each bridge (a, b, cost) in that order
    if find(a) is not find(b)
        join(a, b)
        total = total + cost
return total
```

The walk of the example builds 1-3, 2-3 and 3-4, skips 1-2 (islands 1 and 2 are already joined through 3), builds 4-5 and skips 2-4 and 3-5: 11 after 7 looks. The sort costs O(m log m) and the rest is close to linear. On 300 random small islands, the scan agrees with the sets and the sorted walk agrees with the scan. On 200 islands with 1,991 bridges the rounds look 396,209 times and the sorted walk 1,991.

### Construction Cost

The same walk with two more rules. Towns may be impossible to join, and the costs are large with the answer asked modulo 1,000,000,007.

```pseudo
sort roads by their real cost
total = 0; built = 0
for each road (u, v, cost) in that order
    if find(u) is not find(v)
        join(u, v)
        total = (total + cost) modulo 1,000,000,007
        built = built + 1
if built is n - 1, return total, otherwise return -1
```

A road that joins a town to itself, or repeats a pair, has equal leaders and is skipped. Reducing the costs before sorting is the classic mistake: a cost of 1,000,000,008 becomes 1, sorts first, and the answer for two roads of 1,000,000,008 and 5 between the same towns is 1 instead of 5.

> [!mistakes]
> - Reducing costs before comparing them; the remainder belongs to the final total.
> - Returning the total of a graph that was not joined: count the roads built.
> - Sorting by the wrong field of the triple.
> - Assuming the total fits an integer: in a language with 64-bit integers reduce after each addition.

## 6 · Damaged Roads: the same walk on a grid

Cities stand in R rows and C columns. A road between two neighbours has a repair cost: 0 means it is fine and -1 means none can be built. Repair roads so every city can reach every other as cheaply as possible, or report -1. In the example of nine cities the free roads are 1-2 and 2-5, city 8 has a single road that can be built, 5-8 for 6, and the cheapest repairs total 16.

### First attempt: scan for the cheapest road each round

Number the cities r × C + c and list each road once, the one to the right and the one below, leaving out -1. Then scan for the cheapest road that joins two groups, as for the bridges.

```pseudo
roads = for every city, its right road and its down road, if the cost is 0 or more
repeat cities - 1 times
    pick the cheapest road whose ends are in different groups
    if there is none, return -1
    repair it and merge the groups
```

The example takes 80 looks. A 200 by 200 grid has 79,600 roads and 39,999 rounds: 3,183,920,400 looks.

### Observation: sort and walk, free roads first

```pseudo
sort roads by cost
built = 0; total = 0
for each road (cost, a, b) in that order
    if find(a) is not find(b)
        join(a, b); total = total + cost; built = built + 1
if built is R * C - 1, return total, otherwise return -1
```

Roads that cost 0 sort first, so those cities are merged before anything is paid. Fewer than R × C - 1 roads built means a river cut the region. On 300 random regions, where -1 is as likely as 0, the walk agrees with the scan, and 73 of them could not be joined.

> [!mistakes]
> - Treating a cost of 0 as "no road": test for 0 or more, not more than 0.
> - Listing a road from both cities. Union-find skips the copy, but the sort has twice the work.
> - Confusing the row length: `across` rows have one fewer number than the number of columns.

## 7 · Edge in MST: ties and the order of decisions

A minimum spanning tree is not always unique. For each edge decide whether some minimum spanning tree contains it. With edges 1-2, 2-3 and 1-3 of weight 1, 3-4 and 4-5 of weight 2, 3-5 of weight 3 and 1-5 of weight 9, the answer is 1 1 1 1 1 0 0.

### First attempt: ask each edge on its own

An edge of weight w is in some minimum spanning tree exactly when the edges lighter than w do not already join its two ends. If they do, a cheaper tree exists without it. If not, the edge is the cheapest way across, so some tree can use it.

```pseudo
for each edge (u, v, w)
    gather all edges lighter than w
    search from u using only those edges
    answer for the edge = 0 if v was reached, otherwise 1
```

This reads all m edges for each of the m edges: 49 reads for the example and 40,000,000,000 for 200,000 edges.

### Observation: handle one weight at a time

When a group of equal weights starts, the union-find holds exactly the groups that lighter edges make, which is what the question needs. Decide every edge of the group first, and only then merge the group. Edges of one weight are alternatives: merging as you go makes the second edge of an equal triangle look like a loop.

```pseudo
sort edges by weight
leader of each vertex is itself
for each group of edges with the same weight
    for each edge (u, v) of the group
        answer = 1 if find(u) is not find(v), otherwise 0
    for each edge (u, v) of the group
        join(u, v)
```

The sort dominates and the rest is close to linear. Deciding one edge at a time is the plain Kruskal walk, and it is wrong on 58 of 300 random graphs, while the grouped walk agrees with the slow way on all of them. A loop edge always gets 0, because its ends have the same leader.

> [!mistakes]
> - Merging while deciding, so a triangle of equal edges loses its third edge.
> - Mixing up "in some minimum spanning tree" with "in every one". In a triangle of three equal edges each is in some tree and none is in all.
> - Forgetting parallel edges: three equal parallel edges all answer 1.

## 8 · Design lab · Test a network tool against a slow reference

Each fast loop of this lecture was checked on 300 random inputs against a slower way that is easy to trust: every sequence of jumps for the knight, sweeps for the walls, a search from each student for the batches, every set of bridges for the cheapest network, a scan of all roads for the grid, and a search over lighter edges for the edge question. The habit is the same each time: write the slow program so that it is obviously right, keep the inputs small enough that it finishes, and compare answers, not code.

```pseudo
repeat 300 times
    make a random small input, including awkward ones: loops, repeated pairs, no road
    if fast(input) differs from slow(input), report the input
```

Keep a count of how often the plausible wrong version differs: 57 of 300 for joining without comparing leaders, 58 of 300 for deciding edges one at a time. A wrong version that the random inputs never catch means the inputs are too tame.

## Key terms

- **Layer** — all the squares at the same distance from the start.
- **Double-ended queue** — a queue with pushes and pops at both ends.
- **Heap move** — one swap inside a heap during a push or a pop.
- **Leader** — the group member that every pointer in the group leads to.
- **Path halving** — pointing each visited member at its grandparent while walking up.
- **Spanning tree** — edges that join every vertex without a loop.
- **Minimum spanning tree** — a spanning tree of the least total weight.
- **Loop** — an edge whose two ends are already joined.
- **Tie** — two edges of equal weight, which can make several minimum spanning trees.

## Interview questions

### Why can a plain queue not find the cheapest route when steps cost 0 or 1? {basic}

It orders cells by the number of steps, not by the total cost. A cell reached for free after one step can be cheaper than a cell reached through a wall after one step. A double-ended queue puts free cells in front, which restores the order.

### When do you choose 0-1 BFS over Dijkstra? {basic}

When every edge costs 0 or 1: it is linear and needs no heap. Dijkstra handles any cost that is not negative, at O(E log V). Neither works with a negative cost.

### What does union-find do inside Kruskal's algorithm? {tricky}

It answers "are these two ends already joined?" in near-constant time for each edge. Without it each answer needs a search and the walk costs far more than the sort.

### Why is the cheapest bridge that leaves a group always safe? {tricky}

Any network that avoids it must cross the same gap with a bridge that costs at least as much, and swapping the two gives a network that is no worse.

### Is the minimum spanning tree unique? {tricky}

Not when weights tie: several trees can share the least total. With all weights different it is unique.

### An answer must be reported modulo a prime. Where do you reduce? {scenario}

Compare real costs to choose edges and reduce the running total only, so the order of the edges never changes. In a language with fixed-width integers reduce after each addition.

> [!cheat]
> - Queue for cost 1, double-ended queue for 0 or 1, heap for any cost not below 0.
> - A distance of -1 at the end means unreachable.
> - Give each group a leader, shorten paths as you walk, compare leaders before joining.
> - Cheapest network: sort the edges, skip the ones that close a loop, count n - 1 built.
> - Reduce a remainder last, never before comparing costs.
> - Edge in some tree: decide a whole weight, then merge it.
> - Check every fast loop against a slow one on random small inputs.
