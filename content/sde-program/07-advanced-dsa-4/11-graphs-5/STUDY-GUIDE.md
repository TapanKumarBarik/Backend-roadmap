# Graphs 5
*Cheapest networks, every distance at once, and four questions that shrink to a few tools*

> [!oneline] Connect everything with the cheapest set of cables by always taking the cheapest cable that joins two groups. Get every distance by allowing one more stopover town per round. For a rolling ball, a tree or a pile of words, say what a node and an edge are, then pick the tool that fits what an edge costs.

## 1 · Spanning trees and the cheapest network

A telephone company has six towns and ten cables it could lay, each with a price. Laying all ten is wasteful. A cable between two towns that are already joined through other cables adds nothing except cost and a loop. The company wants a set of cables that joins every town and costs as little as possible.

A set of cables that joins all n towns without any loop has exactly n − 1 cables. It is a **spanning tree**. The cheapest spanning tree is a **minimum spanning tree**. Here are the ten cables of the running example, written as town, town, price.

| Cable | 1-2 | 1-3 | 1-4 | 2-3 | 2-5 | 3-4 | 3-5 | 3-6 | 4-6 | 5-6 |
|---|---|---|---|---|---|---|---|---|---|---|
| Price | 6 | 1 | 5 | 5 | 3 | 5 | 6 | 4 | 2 | 6 |

```mermaid
flowchart TD
  T1["1|town"]:::green --- T3["3|town"]:::green
  T3 --- T6["6|town"]:::green
  T6 --- T4["4|town"]:::green
  T3 --- T2["2|town"]:::green
  T2 --- T5["5|town"]:::green
```
Figure: One cheapest network for the six towns, five cables: 1-3 (1), 4-6 (2), 2-5 (3), 3-6 (4), 2-3 (5). Total 15.

### The slow way and why it is hopeless

Try every set of five cables out of ten. That is 252 sets. For each one, walk from town 1 over the chosen cables and see whether all six towns are reached. In the example 121 of the 252 sets join all six towns, and the cheapest of those costs 15. With 20 towns and 40 cables there are 131,282,408,400 sets of 19 cables. The slow way is a useful reference to test a faster program against, and nothing more.

```pseudo
best = none
for each set S of n - 1 cables
    if S joins all n towns
        if best is none or price(S) < best
            best = price(S)
return best
```

> [!worked] Why the cheapest cable leaving a group is safe
> Take any group of towns that are already joined, for example {1, 3}. Among the cables with one end in the group and one end outside, let e be a cheapest one (here 3-6, price 4).
> Suppose some cheapest network N does not use e. N has to join the group to the rest of the towns, so it contains some other cable f with one end in the group and one end outside. Add e to N. Now there is exactly one loop, and it contains both e and f (a path inside N already joins the two ends of e). Remove f. The result still joins every town, and its price is price(N) − price(f) + price(e), which is at most price(N) because f is at least as expensive as e. So there is a cheapest network that contains e.
> When several cables tie for cheapest, each one is in some cheapest network, though not necessarily the same one.

This one argument justifies both algorithms of the next two sections. The only difference between them is which group they apply it to.

> [!mistakes] The total is unique, the network is not
> Three towns with cables 1-2, 2-3 and 1-3, all priced 5, have three cheapest networks, each of two cables with total 10. Which one a program returns depends on its tie rule. A test that compares cable lists is testing the tie rule, not the algorithm. Compare totals.

## 2 · Kruskal: cheapest cable first

Sort all cables by price. Go through them once. Take a cable when its two towns are in different groups, since joining two groups can never close a loop. Skip it otherwise, since it would join two towns that are already joined. Stop when n − 1 cables are taken.

| Cable | Price | Groups before | Decision |
|---|---|---|---|
| 1-3 | 1 | {1} {3} | take |
| 4-6 | 2 | {4} {6} | take |
| 2-5 | 3 | {2} {5} | take |
| 3-6 | 4 | {1 3} {4 6} | take, now {1 3 4 6} |
| 1-4 | 5 | both inside {1 3 4 6} | skip: it would close a loop |
| 2-3 | 5 | {2 5} {1 3 4 6} | take: five cables, stop at total 15 |

### Keeping the groups

The first idea is a label per town. A join relabels every town of one group. It is simple, and a chain of cables 1-2, 2-3, 3-4 and so on with equal prices relabels the whole first group at every join: 1,999,000 label changes for 2,000 towns and 4,999,950,000 for 100,000.

```pseudo
label[t] = t for every town t
for each cable (a, b, price) in order of price
    if label[a] equals label[b], skip
    old = label[a]
    for each town t
        if label[t] equals old, label[t] = label[b]
    take the cable
```

### Union-find: groups as trees of pointers

Give every town a pointer to a parent town. A group is a tree of pointers, and its **root** points to itself. `find(x)` follows pointers up to the root. Two towns are in the same group when their roots are equal. To join two groups, point one root at the other, and let the smaller group go under the bigger one so that the trees stay shallow. While `find` walks up, make each town it passes skip to its grandparent. This is **path halving**, and it makes later walks shorter. Together they make the cost per operation almost constant, and the chain of 100,000 towns needs 99,998 pointer steps in all, about one per cable.

```pseudo
function find(x)
    while parent[x] differs from x
        parent[x] = parent[parent[x]]
        x = parent[x]
    return x

function join(a, b)
    ra = find(a)
    rb = find(b)
    if ra equals rb, return false
    if size[ra] < size[rb], swap ra and rb
    parent[rb] = ra
    size[ra] = size[ra] + size[rb]
    return true
```

```pseudo
sort cables by price
total = 0
taken = 0
for each cable (a, b, price)
    if join(a, b)
        total = total + price
        taken = taken + 1
return total if taken equals n - 1, otherwise "not connected"
```

The cost is the sort, O(E log E) for E cables, plus an almost constant amount per cable for the groups. If fewer than n − 1 cables are taken, some towns can never be reached and there is no spanning tree. Three towns with the single cable 1-2 take one cable, not two, so the answer is "not connected", not a total.

> [!worked] Checking against the slow way
> The lecture compares Kruskal with the "every set of n − 1 cables" search on 300 random plans of up to six towns. In 147 of the plans some town cannot be reached, so the slow search finds nothing. Kruskal agrees on all 300, including those 147, because it returns "not connected" when it takes too few cables.

> [!mistakes] Treating a cable between a town and itself as useful
> A cable from a town to itself has both ends in one group, so Kruskal skips it. A program that compares labels is right. A program that just counts cables is not.

## 3 · Prim: grow one tree

Kruskal builds many small groups and merges them. Prim keeps one tree, which starts as a single town, and adds the cheapest cable that leaves the tree. It applies the argument of section 1 to the group that contains the start town, each time.

Start at town 1. The cables that leave {1} are 1-2 (6), 1-3 (1) and 1-4 (5): take 1-3. Now the tree is {1, 3}, and the cables that leave it are 1-2 (6), 1-4 (5), 2-3 (5), 3-4 (5), 3-5 (6) and 3-6 (4): take 3-6. Then 4-6 (2), then 2-3 (5), then 2-5 (3). Total 15 again.

| Round | Tree after | Cheapest leaving cable | Total |
|---|---|---|---|
| 1 | {1, 3} | 1-3 (1) | 1 |
| 2 | {1, 3, 6} | 3-6 (4) | 5 |
| 3 | {1, 3, 4, 6} | 4-6 (2) | 7 |
| 4 | {1, 2, 3, 4, 6} | 2-3 (5) | 12 |
| 5 | all six | 2-5 (3) | 15 |

### Three ways to find the cheapest leaving cable

**Look at every cable.** Each round, read all cables, keep those with exactly one end in the tree, take the cheapest. Ten cables, five rounds, 50 looks. For a map that has a cable between every pair of 2,000 towns the count is 1,999 rounds of 1,999,000 cables, 3,996,001,000 looks.

**Keep the border in a heap.** When a town joins the tree, push its cables to towns outside the tree. Take the cheapest out each round. A cable can go stale: its far town may have joined through another cable while it waited. When the cable that comes out has its far end already inside, throw it away. On the example this is ten pushes and six pops. Each cable is pushed at most twice, so the cost is O(E log E).

```pseudo
inside = all false
heap = [ (0, start) ]
total = 0
count = 0
while heap is not empty
    (price, v) = remove the smallest from heap
    if inside[v], continue
    inside[v] = true
    count = count + 1
    total = total + price
    for each (t, c) in the cables at v
        if not inside[t], push (c, t) onto heap
return total if count equals n, otherwise "not connected"
```

**Keep a table.** When the input is a table of prices between every pair, a heap would hold millions of entries to answer a question that scanning n values answers. Keep `best[t]`, the price of the cheapest cable from town t to the tree, starting at infinity (and 0 for the start). Each round pick the smallest `best[t]` among the towns outside, add it, then offer the new town's cables to the rest.

```pseudo
best[t] = infinity for every town t, best[start] = 0
inside = all false
total = 0
repeat n times
    v = the town outside the tree with the smallest best
    if best[v] is infinity, return "not connected"
    inside[v] = true
    total = total + best[v]
    for each town t outside the tree
        if a cable v-t exists and its price < best[t], best[t] = its price
return total
```

Two loops of n inside n rounds is O(n²), with no heap and only O(n) extra memory. Table cells that hold 0 for "no cable" must not be read as a free cable.

| Choose | When | Cost |
|---|---|---|
| Kruskal | the cables come as a list | O(E log E) |
| Prim with a heap | towns have lists of cables, the graph is sparse | O(E log E) |
| Prim with a table | a price for every pair, a dense graph | O(n²) |

> [!worked] The cheapest network is not the cheapest routes
> In the example network, the route from town 4 to town 5 is 4-6, 6-3, 3-2, 2-5: 2 + 4 + 5 + 3 = 14. On the full map the cable 5-6 gives 4-6-5 at 2 + 6 = 8. A minimum spanning tree minimizes the total of all the cables. It does not preserve distances. If the question is "cheapest routes from one start", it is a shortest-path question.

> [!mistakes] Treating zero as free
> In a table of prices, 0 on the diagonal is right. 0 off the diagonal means no cable can be laid. A program that takes `min` over the row without skipping zeros builds a network of free cables.

## 4 · Floyd-Warshall: every pair at once

Now the company wants the cheapest route between every pair of towns, and many questions of the form "from a to b". Five towns, five two-way roads: 1-2 (4), 2-3 (3), 1-3 (9), 3-4 (2), 2-4 (8). Town 5 has no road. The cheapest route from 1 to 4 is 1-2-3-4 for 9.

```mermaid
flowchart LR
  A["1|town"]:::green ---|4| B["2|town"]:::green
  B ---|3| C["3|town"]:::green
  C ---|2| D["4|town"]:::green
  A ---|9| C
  B ---|8| D
  E["5|no road"]:::orange
```
Figure: Five towns. The route 1, 2, 3, 4 costs 9. Town 5 has no road.

### The slow way: a search from every town

From one town, keep a distance for every town and sweep over all the roads in both directions, lowering a distance whenever a road allows it. Repeat sweeps until a whole sweep changes nothing. Do this once for each town. On this tiny map the searches make 120 road checks. On a map with a road between every pair of 40 towns they make 195,000 checks, three times the 64,000 steps of the table below. On a large sparse map one heap-based search per town beats the table; on a small or dense one the table wins.

```pseudo
for each start town s
    distance[s][s] = 0, everything else infinity
    repeat
        changed = false
        for each road (a, b, price)
            if distance[s][a] + price < distance[s][b]
                distance[s][b] = distance[s][a] + price
                changed = true
            if distance[s][b] + price < distance[s][a]
                distance[s][a] = distance[s][b] + price
                changed = true
    until changed is false
```

### One idea: allow one more stopover town each round

Let d_k[i][j] be the cheapest route from i to j that may use only the towns 1 to k as **stopovers** (towns in the middle). With k = 0 it is the direct road, or infinity. Now look at d_k. The cheapest route from i to j with stopovers up to k either does not use town k, which is d_{k-1}[i][j], or uses it once, which is a route from i to k followed by a route from k to j, each using only stopovers below k. So

d_k[i][j] = the smaller of d_{k-1}[i][j] and d_{k-1}[i][k] + d_{k-1}[k][j].

Start from the direct roads, go through k = 1, 2, ..., n, and after the last round every town is allowed as a stopover, so the table holds the true distances.

| Round | Stopovers allowed | Cost from 1 to 4 | What changed |
|---|---|---|---|
| 0 | none | no route | |
| 1 | town 1 | no route | nothing |
| 2 | towns 1, 2 | 12 | 1-3 from 9 to 7, 1-4 from no route to 12 |
| 3 | towns 1 to 3 | 9 | 1-4 from 12 to 9, 2-4 from 8 to 5 |
| 4 | towns 1 to 4 | 9 | nothing |
| 5 | towns 1 to 5 | 9 | nothing |

```pseudo
d[i][i] = 0, d[i][j] = cheapest road from i to j, or infinity
for k from 1 to n
    for i from 1 to n
        for j from 1 to n
            if d[i][k] + d[k][j] < d[i][j]
                d[i][j] = d[i][k] + d[k][j]
```

The table can be improved in place. In round k, row k and column k do not change (a route to k through k gains nothing, since d[k][k] is 0), so the values that the round reads are the values of the previous round.

Five towns take 5 × 5 × 5 = 125 steps; 100 towns take 1,000,000 and 400 towns 64,000,000. A question afterwards is one look: `d[a][b]`. If it is still infinity, print −1.

> [!worked] Many questions on one map
> A problem gives a map of at most 100 cities and up to 100,000 questions. One search per question costs a search 100,000 times. Floyd-Warshall costs 1,000,000 steps once and then 100,000 table lookups. Write each two-way road into both cells (`d[u][v]` and `d[v][u]`), keep the cheaper of two roads that join the same pair, and leave the diagonal 0.

> [!mistakes] The stopover loop must be the outermost
> With the loops written i, j, k (the stopover innermost) the program looks like the same three loops, and it is a different algorithm: each pair is finished from the table as it stands at that moment, so a route that needs two stopovers in a row can be missed. Of 300 random small maps, 11 come out wrong. Say "stopover outermost" out loud when you write it.

Floyd-Warshall also handles negative road costs, provided no cycle of roads sums to less than zero. A negative cycle makes every distance through it as small as you like, and a negative entry on the diagonal at the end reveals one. The problems in this lecture have positive costs only.

## 5 · A ball that rolls

A ball in a maze cannot stop where it likes. Pushed up, down, left or right, it rolls until the next cell is a wall or the edge of the maze, and only then rests. The cost of a route is the number of cells the ball enters. The ball must come to rest on the goal G.

```mermaid
flowchart LR
  S["S|row 0, col 5"]:::green -->|1 cell| A["row 0, col 4"]:::blue
  A -->|3 cells| B["row 3, col 4"]:::blue
  B -->|1 cell| C["row 3, col 3"]:::blue
  C -->|1 cell| G["G|row 4, col 3"]:::green
```
Figure: The shortest route in the five-by-six maze of the lecture covers 1 + 3 + 1 + 1 = 6 cells.

### Nodes are resting places, edges are whole rolls

The ball can only rest in a few places: in front of a wall or at an edge. Those are the nodes. One roll in one direction is one edge, and its cost is the number of cells it covers. Two consequences follow. The edge costs differ, so a breadth-first search is the wrong tool. And the goal counts only if the ball rests on it: a ball that rolls through G on the way to a wall has not arrived.

### The slow way and the fix

Keep a distance for every resting place found so far. Sweep over all of them, roll each in four directions, and lower distances. Repeat until a sweep changes nothing. On the five-by-six maze there are 14 resting places, 6 sweeps and 180 rolls. A 30 by 30 maze of the lecture has 343 resting places and takes 20,776 rolls.

The fix is Dijkstra's idea: always settle the closest resting place next. Keep the places that are known but not settled in a heap ordered by distance. Take out the closest. Its distance is final, since everything left in the heap is at least as far and no cost is negative. Roll it in four directions, and offer each place it reaches distance (its own distance) + (cells rolled). When G comes out, that is the answer; if the heap empties first, the answer is −1.

```pseudo
best[start] = 0
heap = [ (0, start) ]
while heap is not empty
    (d, place) = remove the smallest from heap
    if d > best[place], continue
    if place equals goal, return d
    for each direction
        roll from place until the next cell is a wall or the edge
        if the ball moved at all
            land = the place where it stopped, n = cells covered
            if d + n < best[land]
                best[land] = d + n
                push (d + n, land) onto heap
return -1
```

On the lecture's maze the heap settles 8 places including G and finds 6. On the 30 by 30 maze it settles 189 and tries 752 rolls to reach the far corner at distance 59.

> [!worked] The tempting wrong rule
> "Rolls are moves, so use a queue." A queue serves the place with the fewest rolls first and finds the route with the fewest rolls. On the lecture's maze that route has 4 rolls and covers 12 cells. The shortest route also has 4 rolls but covers only 6 cells; the two tie on rolls, so a queue does not tell them apart. The program in the lecture compares both rules with the sweeps on 300 random mazes: the heap is right on all 300 and the queue is wrong on 3.

> [!mistakes] Forgetting the stale entries
> A place can be pushed twice, with a long distance first and a shorter one later. The longer entry stays in the heap. When it comes out, its distance is larger than the best known. Skip it, otherwise its four rolls are tried again with a worse distance.

## 6 · A tree's longest path

A tree is given by parent links: `parent[i]` is the parent of node i, and the root has −1. The distance between two nodes is the number of edges on the path between them. The **diameter** of the tree is the largest distance. The parent of a node may have a larger label than the node.

```mermaid
flowchart TD
  N0["0|root"]:::grey --> N1["1"]:::green
  N1 --> N2["2"]:::green
  N1 --> N3["3"]:::green
  N2 --> N4["4"]:::green
  N3 --> N5["5"]:::green
  N4 --> N6["6"]:::green
  N5 --> N7["7"]:::green
```
Figure: The longest path, 6, 4, 2, 1, 3, 5, 7, has 6 edges and does not pass through the root.

### Three methods

**A search from every node.** Build the neighbours (a parent and a child are neighbours), run a breadth-first search from each node, and keep the largest distance. Eight nodes cost 64 visits, a line of 300 nodes 90,000, and a line of 100,000 nodes would cost 10,000,000,000.

**Two searches.** The node farthest from any starting node is an end of some longest path. So search once from any node, take the farthest node a, search again from a, and the largest distance of the second search is the diameter. The claim needs a proof, which this guide does not give; the lecture's check tests it on 300 random trees. The two searches visit 16 nodes for the tree of eight.

**One pass from the leaves up.** Every path in a tree has a highest node, where it turns from going up to going down. At that node it uses two branches that go down, and the best choice is the two deepest branches. So for every node find its two longest downward branches, `top1` and `top2`, where a branch through child v has length height(v) + 1. The longest path that bends at the node has `top1 + top2` edges; the answer is the largest of them over all nodes. The height of the node, for its parent to use, is `top1`.

To handle a million nodes without recursion, list the nodes from the root down with a queue, and walk that list backwards. A node then comes after all its children.

```pseudo
build the child list of every node from parent[]
order = [root]
for each node u in order (while the list grows)
    append the children of u to order
height[u] = 0 for every node
best = 0
for each node u in order, from the last to the first
    top1 = 0, top2 = 0
    for each child v of u
        h = height[v] + 1
        if h > top1
            top2 = top1
            top1 = h
        otherwise if h > top2
            top2 = h
    height[u] = top1
    best = the larger of best and top1 + top2
return best
```

> [!worked] A path that avoids the root
> In the tree of the figure the root 0 has one child. Through the root the longest path is 0, 1, 3, 5, 7 with 4 edges. The best path bends at node 1, whose two deepest branches have lengths 3 (down through 2) and 3 (down through 3): 3 + 3 = 6. A program that only considers paths through the root answers 4.

> [!mistakes] Assuming a parent has the smaller label
> Some inputs list `parent = [2, 2, -1, 2, 3]`: node 2 is the root and a parent can have a larger label than its child. Looping over nodes in label order and reading a node's height before its children are finished gives wrong answers. The top-down list works for any labelling. Find the root as the entry that is −1; do not assume it is node 0.

## 7 · Questions about one level of a tree

Each node of a tree holds a value. A question gives a depth d (the root is at depth 0) and a limit x: of the values at depth d, what is the largest that is at most x? The answer is −1 when no value qualifies, including when the tree has no depth d.

Take the tree with `parent = [-1, 0, 0, 1, 1, 2, 2, 3]` and `values = [5, 9, 4, 7, 2, 8, 6, 3]`. Depth 0 holds 5. Depth 1 holds 9 and 4. Depth 2 holds 7, 2, 8 and 6. Depth 3 holds 3. The questions (2, 7), (2, 5), (1, 3), (3, 3) and (5, 100) have the answers 7, 2, −1, 3 and −1.

| Question | Values at that depth | Qualifying | Answer |
|---|---|---|---|
| (2, 7) | 7, 2, 8, 6 | 7, 2, 6 | 7 |
| (2, 5) | 7, 2, 8, 6 | 2 | 2 |
| (1, 3) | 9, 4 | none | −1 |
| (3, 3) | 3 | 3 | 3 |
| (5, 100) | no depth 5 | none | −1 |

### Three versions

**Look at every node for every question.** Compute each node's depth once, then for a question scan all nodes. Five questions on eight nodes cost 40 looks. With 100,000 nodes and 100,000 questions it would be 10,000,000,000.

**Group the values by depth.** Collect the values of each depth in a list, once, and let a question scan only its own list. The same five questions cost 11 looks. But a root with 999 children has every node at depth 1, and 1,000 questions at depth 1 still cost 999,000 looks.

**Sort each level, then halve.** Inside a sorted list the values at most x come first, and the answer is the last of them. Find the place by halving. Keep `lo` and `hi` so that everything before `lo` is at most x and everything from `hi` onward is greater than x. Start with `lo = 0` and `hi` the length. While `lo < hi`, look at the middle value; if it is at most x, move `lo` just past it, otherwise move `hi` to it. At the end `lo` is the number of values at most x. The answer is the value just before position `lo`, or −1 if `lo` is zero. Eight probes answer the five questions, and 9,488 probes answer the 1,000 questions on the star of 1,000 nodes, against 999,000 looks.

```pseudo
depth[root] = 0, and depth[child] = depth[parent] + 1 (list nodes top-down)
rows[d] = the values of the nodes at depth d
sort each row
for each question (d, limit)
    if d is beyond the last depth, answer -1
    lo = 0, hi = length of rows[d]
    while lo < hi
        mid = (lo + hi) divided by 2
        if rows[d][mid] <= limit, lo = mid + 1
        otherwise hi = mid
    answer = rows[d][lo - 1] if lo > 0, otherwise -1
```

> [!worked] A value equal to the limit
> The question (2, 7) must answer 7, because 7 is at most 7. If the halving moves `hi` down when `rows[d][mid] >= limit`, the 7 is thrown away and the answer becomes 6. Always include a question whose limit is exactly a value of the level.

> [!mistakes] Treating an out-of-range depth as an error
> The question (5, 100) asks about a depth the tree does not have. The statement says the answer is −1. A program that indexes `rows[5]` crashes instead.

## 8 · A circle of words

Place words in a circle so that every word's last letter is the next word's first letter, with the last word's last letter equal to the first word's first letter, and each word used once. Only the first and the last letter of a word matter.

```mermaid
flowchart LR
  P["a"]:::green -- ab --> Q["b"]:::green
  Q -- ba --> P
  R["c"]:::grey -- cd --> T["d"]:::grey
  T -- dc --> R
```
Figure: Two separate loops. Every letter is balanced, and there is still no circle through all four words.

### The slow way

Try every order of the words and check each. For `ae, bc, da, ab, ea, cd` the search finds a circle after 86 orders; for `ae, bc, da, ab, eb, cd`, which has none, it tries all 720. With 12 words there are 479,001,600 orders and with 20 words 2,432,902,008,176,640,000.

### Letters are nodes, words are arrows

Draw each word as an arrow from its first letter to its last. A circle through all the words is a closed walk that uses every arrow once, an **Eulerian circuit**. Each time the walk arrives at a letter it leaves again. So every letter must start as many words as end at it. This counts departures and arrivals per letter. In the second example a starts two words and ends one, and b ends two words and starts one.

Balance is necessary and not sufficient. The words `ab, ba, cd, dc` are balanced and cannot form a circle, because the arrows form two separate loops. All the letters that appear must lie in one connected group when direction is ignored. Together, the two conditions are exactly the conditions for an Eulerian circuit in a directed graph: in-degree equals out-degree at every vertex, and the vertices that have edges are connected.

```pseudo
balance[letter] = 0 for the 26 letters, groups = union-find over the 26 letters
used = empty set
for each word w
    a = first letter of w, b = last letter of w
    balance[a] = balance[a] + 1
    balance[b] = balance[b] - 1
    add a and b to used
    join(a, b)
if any balance is not 0, return false
return true if all letters in used have the same root, otherwise false
```

Only 26 letters are ever involved, so the memory is constant and the time is O(n) for n words. Against the all-orders search, on 300 random sets of up to six words, this gives the same answer every time. The balance test alone is wrong on 9 of the 300.

> [!mistakes] A one-word circle
> A word that begins and ends with the same letter, such as `aba`, is a circle by itself. `ab` is not. The balance and group tests handle both without a special case: for `aba` the balance is 0 and one letter is used; for `ab` a is +1 and b is −1.

## 9 · Choosing the tool

Before any code, say what a node is, what an edge is and what an edge costs.

| If the question asks for | Reach for | Cost | Watch for |
|---|---|---|---|
| Connect everything as cheaply as possible | Kruskal or Prim | E log E, or n² with a table | fewer than n − 1 cables taken means not connected |
| Fewest hops | BFS | V + E | only when every move costs the same |
| Cheapest route from one start, costs differ | Dijkstra with a heap | E log V | costs must not be negative; an edge can be a whole roll |
| Every pair, small n or dense | Floyd-Warshall | n³ | stopover loop outermost; −1 for no route |
| Groups that merge | union-find | almost constant per step | compare roots, not towns |
| A tree's longest path | two deepest branches per node | n | the path need not touch the root |
| Questions about one level | group, sort, halve | n log n, then log n each | a value equal to the limit counts |
| Use every road once, in a circle | balanced degrees, one group | n | balance alone misses two loops |

> [!model] Cut the problem down to a graph question you already know
> A rolling ball is a shortest-path question on a graph whose nodes are resting places. A circle of words is an Eulerian circuit question on a graph of 26 letters. A cheapest network is a spanning tree. The slow way in each is a search over everything, and the observation that removes the cost is a fact about the graph.

> [!say] An interview answer
> I will say what the nodes are, what the edges are and what an edge costs. With equal costs I use a queue. With different non-negative costs I use a heap. If the question wants every pair on a small map I fill a table with the stopover loop outside. If it wants everything connected at the lowest total, I sort the cables and join groups with union-find. I will compare my program with a brute-force version on small random inputs before I trust it.

## Key terms

- **Spanning tree** — a set of n − 1 cables that joins all n towns with no loop.
- **Minimum spanning tree** — a spanning tree whose total price is the lowest.
- **Union-find** — groups kept as trees of parent pointers; `find` returns a group's root.
- **Path halving** — making each town on a `find` walk skip to its grandparent.
- **Stopover** — a town in the middle of a route.
- **Diameter** — the largest distance between two nodes of a tree.
- **Resting place** — a cell where a rolling ball can stop.
- **Eulerian circuit** — a closed walk that uses every edge exactly once.
- **Stale entry** — a heap entry whose town has already been reached by a better one.
- **Negative cycle** — a loop of roads whose costs add to less than zero.

## Interview questions

### Why does the cheapest cable leaving a group always belong to some cheapest network? {tricky}

Take a cheapest network that lacks it. That network has another cable leaving the group. Add the cheapest cable and a single loop appears, and it contains the other cable. Remove the other cable. The network still joins every town and costs no more, since the removed cable cost at least as much as the one added. So some cheapest network contains it.

### How do Kruskal and Prim differ in what they keep? {basic}

Kruskal keeps many groups, merging two whenever the next cheapest cable joins them, and needs a way to ask whether two towns share a group. Prim keeps one tree and needs the cheapest cable that leaves it. Both rest on the same argument and both give the same total.

### The graph has 5,000 towns and nearly every pair has a cable. Which version do you write? {scenario}

Prim with a table of prices. The table is already in memory, the work is n² = 25,000,000 steps, and no heap or sort of about 12,500,000 cables is needed.

### What does a minimum spanning tree not tell you? {tricky}

Distances. It minimizes the total price of the cables. The route between two towns inside the tree can be much longer than the best route on the full map: in the example 8 on the map and 14 inside the network between towns 4 and 5.

### Why must the stopover be the outer loop in Floyd-Warshall? {tricky}

After round k the table must hold the best routes using only stopovers 1 to k. Round k reads entries of the previous round. With the stopover innermost every pair uses whatever the other pairs currently hold, and a route that needs two stopovers in a row can be missed.

### When would you not use Floyd-Warshall for distances between all pairs? {scenario}

When there are many towns and few roads: one Dijkstra with a heap per town costs about n times E log V and beats n cubed. Also when only a few starts are asked about.

### A ball rolls in a maze and every roll is one move. Is BFS right? {tricky}

No. A roll can cover one cell or twenty, and the answer counts cells. The edges have different costs, so use Dijkstra with a heap. BFS finds the fewest rolls, which is a different question.

### How do you find a tree's longest path without recursion? {basic}

List the nodes from the root down with a queue and walk the list backwards. For each node keep the two deepest branches below it. The longest path bending at that node has their sum as its length. Take the largest sum. It runs in linear time.

### Is the longest path of a tree always through the root? {basic}

No. It bends at its highest node, which can be anywhere. In the lecture's tree it avoids the root, with 6 edges against 4 through the root.

### Words must be chained in a circle. What two facts decide it? {scenario}

Treat each word as an arrow from its first letter to its last. Every letter must start as many words as end at it, and all letters that appear must belong to one connected group. The first alone accepts two separate loops.

> [!cheat]
> - Say what a node is, what an edge is and what an edge costs, before anything else.
> - Spanning tree: n − 1 cables; take the cheapest cable that joins two groups, skip one that closes a loop.
> - Kruskal: sort, then union-find. Prim: a heap for lists, a table for a full price table.
> - Fewer than n − 1 cables taken: not connected, not a total.
> - Floyd-Warshall: stopover k outermost, n³ steps, −1 for no route, diagonal 0.
> - A roll is an edge worth the cells it covers: heap, and the goal counts only when the ball rests on it.
> - A tree's longest path bends at one node: top two branches, bottom-up, no recursion.
> - Questions on one level: group by depth, sort, halve; a value equal to the limit counts.
> - Circle of words: balanced letters and one connected group.
> - Check each program against the slow way on small random inputs.
