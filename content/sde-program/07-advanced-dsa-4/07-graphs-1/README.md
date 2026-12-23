# Graphs 1

<!-- hero: graphs -->
**Track 07: Advanced DSA 4 · Lecture 79 of 182 · Day 82** · Prerequisites: [Queues](../../06-advanced-dsa-3/01-queues/README.md) (lecture 60): a first-in, first-out queue; [Stacks 1](../../05-advanced-dsa-2/12-stacks-1/README.md) (lecture 56): a last-in, first-out stack; [Backtracking 1](../../06-advanced-dsa-3/12-backtracking-1/README.md) (lecture 71): choose, explore, undo

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/07-advanced-dsa-4/07-graphs-1.pdf) (12 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Define the edge.** One-way roads give one entry each, two-way roads give two. The seven roads fill the adjacency lists in **7 insertions**, where reading the road sheet for every stop takes 49 checks.
> 2. **Use a queue for BFS.** It finds the fewest hops when each move costs one: distances `0 1 1 2 3 2 -1` after **7 checks**. Scanning every road for each layer takes 14 checks here and **3,998,000** on a chain of 2,000 stops, where the queue takes 1,999.
> 3. **Use a stack for DFS.** Follow a branch, then resume the most recent unfinished one: the visit order is `1 2 4 5 6 3`, and a chain of **100,000** stops is visited with no recursion.
> 4. **Mark on discovery.** Two roads may lead to the same place. Schedule it once. Restarting a search from every stop costs **19** visits on the seven-stop network, and 2,560,000 for one group of 1,600.
> 5. **Count new starts.** In an undirected graph each fresh traversal finds one component (`3 3 1`). The grid has **5** islands by sides and 2 with corners, found with 4 neighbour checks per cell instead of **49,995,000** pairs on 100 by 100. Every loop here was checked against the slow way: **0 wrong**.

## Roadmap

Imagine a dispatcher sending a package from stop 1 to stop 6. One driver finds a route with four roads. Another says two will do. Both have the same map. What did the second driver do differently?

After this lecture you will be able to

- Turn one-way and two-way links into adjacency lists.
- Find a shortest route by hop count and reconstruct the stops.
- Trace depth-first search even when a road leads back to an earlier stop.
- Count connected groups in a network or on a grid.
- Say, for each problem, what the slow way costs and what one observation removes the cost.

> [!key] Breadth-first search explores a graph in distance layers. Depth-first search follows one branch at a time. Both can visit every reachable vertex in O(V + E) time with adjacency lists.

## Turn a map into data

A **vertex** represents one stop. An **edge** records one allowed move. A **path** follows edges from one vertex to another. Its length in hops equals the number of edges traversed. A **cycle** returns to its starting vertex, as in 2 → 4 → 5 → 2. We have seven stops and seven one-way roads.

![Directed map. Stop 1 leads to 2 and 3. Stop 2 leads to 4, 4 to 5, 5 to 2 and 6, and 3 to 6. Stop 7 is isolated.](images/routes.svg)

*The highlighted path reaches 6 in two roads. Stop 7 has no roads in either direction.*

### By hand

Which stops can you reach from 5 in exactly one move? Can you travel straight from 6 to 3?

<details><summary>Read the arrowheads</summary>

Stop 5 has exits to 2 and 6. The line between 3 and 6 points toward 6. There is no return road. Stop 6 has arriving traffic but no departures. Stop 7 is isolated.

</details>

### Step 1 · Read the route sheet for every stop

The dispatcher receives pairs of departure and arrival labels. For each of seven departures, read all seven pairs. That takes 49 checks. At 100,000 vertices and 100,000 edges it would take ten billion. Each printed line starts with the departure label.

````carousel

```python
edges = [(1,2),(1,3),(2,4),(3,6),(4,5),(5,2),(5,6)]
looks = 0
for u in range(1, 8):
    row = []
    for a, b in edges:
        looks += 1
        if a == u:
            row.append(b)
    print(u, *row)
print("checks", looks)
```

```text
1 2 3
2 4
3 6
4 5
5 2 6
6
7
checks 49
```

<!-- slide -->

```javascript
const edges = [[1,2],[1,3],[2,4],[3,6],[4,5],[5,2],[5,6]];
let looks = 0;
for (let u = 1; u <= 7; u++) {
  const row = [];
  for (const [a,b] of edges) {
    looks++;
    if (a === u) row.push(b);
  }
  console.log(u, ...row);
}
console.log("checks", looks);
```

```text
1 2 3
2 4
3 6
4 5
5 2 6
6
7
checks 49
```

````

### Step 2 · Give each departure its own list

Create a separate list for each stop, even stops with no roads. Append each destination to the list for its departure. Keep the input order. The labels start at 1, so slot zero is spare. Seven insertions replace 49 checks. Initializing V rows and reading E edges costs O(V + E).

````carousel

```python
# The finished version
edges = [(1,2),(1,3),(2,4),(3,6),(4,5),(5,2),(5,6)]
out = [[] for _ in range(8)]
for u, v in edges:
    out[u].append(v)
for u in range(1, 8):
    print(u, *out[u])
print("insertions", len(edges))
```

```text
1 2 3
2 4
3 6
4 5
5 2 6
6
7
insertions 7
```

<!-- slide -->

```javascript
// The finished version
const edges = [[1,2],[1,3],[2,4],[3,6],[4,5],[5,2],[5,6]];
const out = Array.from({length: 8}, () => []);
for (const [u,v] of edges) out[u].push(v);
for (let u = 1; u <= 7; u++) console.log(u, ...out[u]);
console.log("insertions", edges.length);
```

```text
1 2 3
2 4
3 6
4 5
5 2 6
6
7
insertions 7
```

````

| Storage | Space | Find all exits from u | Best fit |
|---|---|---|---|
| Edge list | O(E) plus vertex information | Scan E pairs | Stream through every road |
| Adjacency lists | O(V + E) | Read outdegree(u) entries | Explore a sparse network |
| Adjacency matrix | O(V²) | Read V cells | Check a particular pair in O(1) |

The **outdegree** counts exits. The **indegree** counts incoming roads. In a matrix, row 3 column 6 contains 1 and row 6 column 3 contains 0. At 100,000 vertices, a matrix needs ten billion cells even if most are empty.

> [!pitfall] In Python, `[[]] * 8` shares one inner list. In JavaScript, `Array(8).fill([])` does the same. Inserting one edge can create an exit at every stop.

## BFS · Find the fewest roads

### By hand

Starting from stop 1, list the stops one hop away, then two. Is the road 5 → 6 needed to reach 6 as soon as possible?

<details><summary>Reveal the distance layers</summary>

Distance zero contains 1. Distance one contains 2 and 3. Distance two contains 4 and 6. Only 5 needs three moves. The route 1 → 3 → 6 already reaches the destination before 5 gets a turn.

</details>

### Step 1 · Scan every road for each distance

Keep one set for the current layer and another for the next. Mixing them would let a freshly reached stop travel twice in one round. Two scans of seven edges find stop 6. A long chain can require nearly V scans, costing O(VE) edge checks.

````carousel

```python
edges = [(1,2),(1,3),(2,4),(3,6),(4,5),(5,2),(5,6)]
layer, seen = {1}, {1}
checks = hops = 0
while layer and 6 not in seen:
    following = set()
    for u, v in edges:
        checks += 1
        if u in layer and v not in seen:
            following.add(v)
    seen.update(following)
    layer = following
    hops += 1
print(hops if 6 in seen else -1, checks)
```

```text
2 14
```

<!-- slide -->

```javascript
const edges = [[1,2],[1,3],[2,4],[3,6],[4,5],[5,2],[5,6]];
const seen = new Set([1]);
let layer = new Set([1]), checks = 0, hops = 0;
while (layer.size && !seen.has(6)) {
  const next = new Set();
  for (const [u,v] of edges) {
    checks++;
    if (layer.has(u) && !seen.has(v)) next.add(v);
  }
  for (const v of next) seen.add(v);
  layer = next;
  hops++;
}
console.log(seen.has(6) ? hops : -1, checks);
```

```text
2 14
```

````

### Step 2 · Process only the outgoing roads

A first-in, first-out queue holds discovered stops waiting to be served. Mark the start at distance zero. When serving u, assign each unseen neighbor v a distance of `dist[u] + 1` and remember u as its parent. Enqueue v immediately after marking it.

| Serve | New stops | Queue after serving | Why |
|---|---|---|---|
| 1 | 2, 3 | 2, 3 | Both are one road away |
| 2 | 4 | 3, 4 | Finish distance one first |
| 3 | 6 | 4, 6 | The first route to 6 costs two |
| 4 | 5 | 6, 5 | Distance three begins |
| 6 | None | 5 | No exits |
| 5 | None | Empty | Both 2 and 6 are marked |

> [!model] Imagine a queue at a ticket counter. Everyone already waiting goes before the people they invite. This keeps every distance layer ahead of the next one.

**Why the first distance is final.** If a shorter route to v existed, its penultimate stop would belong to an earlier layer. That stop would already have discovered v. Equal-length routes can give different parents, but they agree on the distance.

### Step 3 · Print an actual route

Read parents backward, starting at 6. The chain 6, 3, 1 reverses to 1, 3, 6. A distance of −1 means unreachable. Check it before reconstructing, or an isolated destination can look like a valid one-stop trip.

<!-- play: graph-walk -->

````carousel

```python
from collections import deque

# The finished version
def bfs(out, start):
    dist = [-1] * len(out)
    parent = [-1] * len(out)
    dist[start] = 0
    q = deque([start])
    checks = 0
    while q:
        u = q.popleft()
        for v in out[u]:
            checks += 1
            if dist[v] == -1:
                dist[v] = dist[u] + 1
                parent[v] = u
                q.append(v)
    return dist, parent, checks

out = [[], [2,3], [4], [6], [5], [2,6], [], []]
dist, parent, checks = bfs(out, 1)
print(*dist[1:])
print("checks", checks)
path = []
u = 6
if dist[u] != -1:
    while u != -1:
        path.append(u)
        u = parent[u]
print(*reversed(path))
```

```text
0 1 1 2 3 2 -1
checks 7
1 3 6
```

<!-- slide -->

```javascript
// The finished version
function bfs(out, start) {
  const dist = Array(out.length).fill(-1);
  const parent = Array(out.length).fill(-1);
  dist[start] = 0;
  const q = [start];
  let checks = 0;
  for (let head = 0; head < q.length; head++) {
    const u = q[head];
    for (const v of out[u]) {
      checks++;
      if (dist[v] !== -1) continue;
      dist[v] = dist[u] + 1;
      parent[v] = u;
      q.push(v);
    }
  }
  return {dist, parent, checks};
}

const out = [[], [2,3], [4], [6], [5], [2,6], [], []];
const {dist,parent,checks} = bfs(out, 1);
console.log(...dist.slice(1));
console.log("checks", checks);
const path = [];
if (dist[6] !== -1) {
  for (let u = 6; u !== -1; u = parent[u]) path.push(u);
}
console.log(...path.reverse());
```

```text
0 1 1 2 3 2 -1
checks 7
1 3 6
```

````

The first line lists distances for labels 1 through 7. Even the full search reads just seven outgoing entries. Python’s deque removes the front efficiently. JavaScript advances an index to avoid repeatedly shifting the array. With one insertion per vertex, time is O(V + E) and extra working space is O(V).

The check compares the distances with the layer scan on 300 random maps, and counts the work on a long chain.

````carousel

```python
from collections import deque


def layers_slow(n, edges, start):
    # one layer at a time, scanning every road for each layer
    dist = [-1] * (n + 1)
    dist[start] = 0
    layer, hops, checks = {start}, 0, 0
    while layer:
        following = set()
        for u, v in edges:
            checks += 1
            if u in layer and dist[v] == -1:
                following.add(v)
        hops += 1
        for v in following:
            dist[v] = hops
        layer = following
    return dist[1:], checks


def bfs(out, start):
    dist = [-1] * len(out)
    dist[start] = 0
    q = deque([start])
    checks = 0
    while q:
        u = q.popleft()
        for v in out[u]:
            checks += 1
            if dist[v] == -1:        # mark when adding
                dist[v] = dist[u] + 1
                q.append(v)
    return dist, checks


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = 0
for _ in range(300):
    n = 1 + rnd(8)
    edges = [(1 + rnd(n), 1 + rnd(n)) for _ in range(rnd(14))]
    out = [[] for _ in range(n + 1)]
    for u, v in edges:
        out[u].append(v)
    wrong += bfs(out, 1)[0][1:] != layers_slow(n, edges, 1)[0]
print("300 random maps: wrong on", wrong)
n = 2000
chain = [(i, i + 1) for i in range(1, n)]
out = [[] for _ in range(n + 1)]
for u, v in chain:
    out[u].append(v)
print("a chain of", n, "stops: layer scan", layers_slow(n, chain, 1)[1],
      "checks, queue", bfs(out, 1)[1])
```

```text
300 random maps: wrong on 0
a chain of 2000 stops: layer scan 3998000 checks, queue 1999
```

<!-- slide -->

```javascript
function layersSlow(n, edges, start) {
  // one layer at a time, scanning every road for each layer
  const dist = Array(n + 1).fill(-1);
  dist[start] = 0;
  let layer = new Set([start]), hops = 0, checks = 0;
  while (layer.size) {
    const following = new Set();
    for (const [u, v] of edges) {
      checks++;
      if (layer.has(u) && dist[v] === -1) following.add(v);
    }
    hops++;
    for (const v of following) dist[v] = hops;
    layer = following;
  }
  return [dist.slice(1), checks];
}

function bfs(out, start) {
  const dist = Array(out.length).fill(-1);
  dist[start] = 0;
  const q = [start];
  let checks = 0;
  for (let head = 0; head < q.length; head++) {
    const u = q[head];
    for (const v of out[u]) {
      checks++;
      if (dist[v] === -1) {          // mark when adding
        dist[v] = dist[u] + 1;
        q.push(v);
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
  const n = 1 + rnd(8);
  const edges = [];
  const count = rnd(14);
  for (let k = 0; k < count; k++) edges.push([1 + rnd(n), 1 + rnd(n)]);
  const out = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of edges) out[u].push(v);
  if (bfs(out, 1)[0].slice(1).join() !== layersSlow(n, edges, 1)[0].join())
    wrong++;
}
console.log("300 random maps: wrong on", wrong);
const n = 2000;
const chain = [];
for (let i = 1; i < n; i++) chain.push([i, i + 1]);
const out = Array.from({ length: n + 1 }, () => []);
for (const [u, v] of chain) out[u].push(v);
console.log("a chain of", n, "stops: layer scan",
  layersSlow(n, chain, 1)[1], "checks, queue", bfs(out, 1)[1]);
```

```text
300 random maps: wrong on 0
a chain of 2000 stops: layer scan 3998000 checks, queue 1999
```

````

> [!pitfall] One direct express ride might take 40 minutes while two local rides take 10 each. BFS minimizes roads. For nonnegative travel times that differ, use a weighted shortest-path algorithm such as Dijkstra’s.

## DFS · Follow a branch to its end

### By hand

Take the first unused exit at every stop. At 5 the exits are 2 and 6. What happens if you follow 2 again without remembering previous stops?

<details><summary>Trace the detour</summary>

The search repeats 2 → 4 → 5 forever. Marking on entry makes it skip 2 and visit 6. After 6 it returns through 5, 4 and 2 to the unfinished exit at 1. The last new stop is 3.

</details>

### Step 1 · Use the visit order as a record

Recursion naturally remembers where the previous branch paused. A list of visited labels prevents cycles. Membership checks can scan the entire list for every edge, costing O(VE) in the worst case. A 100,000-stop chain also asks for 100,000 nested calls.

````carousel

```python
out = [[], [2,3], [4], [6], [5], [2,6], [], []]
order = []

def visit(u):
    order.append(u)
    for v in out[u]:
        if v not in order:
            visit(v)

visit(1)
print(*order)
```

```text
1 2 4 5 6 3
```

<!-- slide -->

```javascript
const out = [[], [2,3], [4], [6], [5], [2,6], [], []];
const order = [];
function visit(u) {
  order.push(u);
  for (const v of out[u]) {
    if (!order.includes(v)) visit(v);
  }
}
visit(1);
console.log(...order);
```

```text
1 2 4 5 6 3
```

````

### Step 2 · Save a cursor for each unfinished call

Use a boolean table for direct membership checks. Replace the call stack with pairs of a stop and its next outgoing index. Advance the index **before** descending so the returning search can resume at the next exit.

![Call stack starts at 1, descends through 2, 4 and 5 to 6, then returns to 1 before entering 3.](images/stack.svg)

*The rightmost frame is active. Returning to stop 1 resumes at its second exit.*

````carousel

```python
# The finished version
def dfs(out, start):
    seen = [False] * len(out)
    seen[start] = True
    frames = [(start, 0)]
    order = [start]
    while frames:
        u, j = frames[-1]
        if j == len(out[u]):
            frames.pop()
            continue
        v = out[u][j]
        frames[-1] = (u, j+1)
        if not seen[v]:
            seen[v] = True
            order.append(v)
            frames.append((v, 0))
    return order

out = [[], [2,3], [4], [6], [5], [2,6], [], []]
print(*dfs(out, 1))
```

```text
1 2 4 5 6 3
```

<!-- slide -->

```javascript
// The finished version
function dfs(out, start) {
  const seen = Array(out.length).fill(false);
  seen[start] = true;
  const frames = [[start,0]], order = [start];
  while (frames.length) {
    const top = frames.at(-1);
    const [u,j] = top;
    if (j === out[u].length) {
      frames.pop();
      continue;
    }
    const v = out[u][j];
    top[1]++;
    if (!seen[v]) {
      seen[v] = true;
      order.push(v);
      frames.push([v,0]);
    }
  }
  return order;
}
const out = [[], [2,3], [4], [6], [5], [2,6], [], []];
console.log(...dfs(out, 1));
```

```text
1 2 4 5 6 3
```

````

Each frame enters and leaves once. Every index advances once per outgoing entry. This costs O(V + E) time and O(V) extra space. For a yes-or-no reachability question you can just push unseen neighbors onto a stack. Use frames when the recursive order or exact return time matters.

The check compares the visit order with the recursive version on 300 random maps.

````carousel

```python
def visit_order_slow(out, start):
    # the recursive version, with a list of visited stops
    order = []

    def visit(u):
        order.append(u)
        for v in out[u]:
            if v not in order:
                visit(v)

    visit(start)
    return order


def dfs(out, start):
    seen = [False] * len(out)
    seen[start] = True
    frames = [(start, 0)]
    order = [start]
    while frames:
        u, j = frames[-1]
        if j == len(out[u]):
            frames.pop()
            continue
        v = out[u][j]
        frames[-1] = (u, j + 1)         # advance before descending
        if not seen[v]:
            seen[v] = True
            order.append(v)
            frames.append((v, 0))
    return order


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = 0
for _ in range(300):
    n = 1 + rnd(8)
    out = [[] for _ in range(n + 1)]
    for _ in range(rnd(14)):
        out[1 + rnd(n)].append(1 + rnd(n))
    wrong += dfs(out, 1) != visit_order_slow(out, 1)
print("300 random maps, same visit order: wrong on", wrong)
n = 100000
chain = [[] for _ in range(n + 1)]
for i in range(1, n):
    chain[i].append(i + 1)
print("a chain of", n, "stops:", len(dfs(chain, 1)),
      "visited, no recursion")
```

```text
300 random maps, same visit order: wrong on 0
a chain of 100000 stops: 100000 visited, no recursion
```

<!-- slide -->

```javascript
function visitOrderSlow(out, start) {
  // the recursive version, with a list of visited stops
  const order = [];
  function visit(u) {
    order.push(u);
    for (const v of out[u]) if (!order.includes(v)) visit(v);
  }
  visit(start);
  return order;
}

function dfs(out, start) {
  const seen = Array(out.length).fill(false);
  seen[start] = true;
  const frames = [[start, 0]], order = [start];
  while (frames.length) {
    const top = frames[frames.length - 1];
    const [u, j] = top;
    if (j === out[u].length) {
      frames.pop();
      continue;
    }
    const v = out[u][j];
    top[1]++;                         // advance before descending
    if (!seen[v]) {
      seen[v] = true;
      order.push(v);
      frames.push([v, 0]);
    }
  }
  return order;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrong = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(8);
  const out = Array.from({ length: n + 1 }, () => []);
  const count = rnd(14);
  for (let k = 0; k < count; k++) {
    const u = 1 + rnd(n);
    out[u].push(1 + rnd(n));
  }
  if (dfs(out, 1).join() !== visitOrderSlow(out, 1).join()) wrong++;
}
console.log("300 random maps, same visit order: wrong on", wrong);
const n = 100000;
const chain = Array.from({ length: n + 1 }, () => []);
for (let i = 1; i < n; i++) chain[i].push(i + 1);
console.log("a chain of", n, "stops:", dfs(chain, 1).length,
  "visited, no recursion");
```

```text
300 random maps, same visit order: wrong on 0
a chain of 100000 stops: 100000 visited, no recursion
```

````

| From stop 1 | BFS | DFS with the listed exits |
|---|---|---|
| Processing order | 1, 2, 3, 4, 6, 5 | 1, 2, 4, 5, 6, 3 |
| First route to 6 | 1 → 3 → 6 | 1 → 2 → 4 → 5 → 6 |
| Stop 7 | Unreachable | Unreachable |

[Solve Path in Directed Graph](/practice/code/path-in-directed-graph/). The destination there is the highest label. On the seven-stop map this means stop 7, so the answer is false.

## First Depth First Search · Use the parent links

### By hand

In a new tree, `parent = [1,1,1,2,3,4]`. Each entry gives the parent of the node at that one-based position. The root’s first entry is a sentinel. Can you travel down from 2 to 6? How about from 3?

<details><summary>Follow the unique route</summary>

The path from the root is 1 → 2 → 4 → 6. Stop 2 lies on it, while 3 belongs to a different branch. A smaller label alone cannot establish ancestry.

</details>

### Step 1 · Build children and search downward

For every node from 2 through n, append it to its parent’s child list. Start DFS at c and test whether you reach b. Constructing the lists costs O(n) even when c and b are the same node.

````carousel

```python
def reachable_slow(parent, b, c):
    # build every child list, then search downward from c
    n = len(parent)
    children = [[] for _ in range(n + 1)]
    appends = 0
    for node in range(2, n + 1):
        children[parent[node - 1]].append(node)
        appends += 1
    stack, seen = [c], {c}
    while stack:
        u = stack.pop()
        if u == b:
            return True, appends
        for v in children[u]:
            if v not in seen:
                seen.add(v)
                stack.append(v)
    return False, appends


parent = [1, 1, 1, 2, 3, 4]
print(reachable_slow(parent, 6, 2), reachable_slow(parent, 6, 3))
n, queries = 2000, 200
chain = [1] + list(range(1, n))
total = sum(reachable_slow(chain, n, 2 + i)[1] for i in range(queries))
print(queries, "questions on a chain of", n, ":", total, "list appends")
```

```text
(True, 5) (False, 5)
200 questions on a chain of 2000 : 399800 list appends
```

<!-- slide -->

```javascript
function reachableSlow(parent, b, c) {
  // build every child list, then search downward from c
  const n = parent.length;
  const children = Array.from({ length: n + 1 }, () => []);
  let appends = 0;
  for (let node = 2; node <= n; node++) {
    children[parent[node - 1]].push(node);
    appends++;
  }
  const stack = [c], seen = new Set([c]);
  while (stack.length) {
    const u = stack.pop();
    if (u === b) return [true, appends];
    for (const v of children[u])
      if (!seen.has(v)) {
        seen.add(v);
        stack.push(v);
      }
  }
  return [false, appends];
}

const show = (r) => "(" + (r[0] ? "True" : "False") + ", " + r[1] + ")";
const parent = [1, 1, 1, 2, 3, 4];
console.log(show(reachableSlow(parent, 6, 2)),
  show(reachableSlow(parent, 6, 3)));
const n = 2000, queries = 200;
const chain = [1];
for (let i = 1; i < n; i++) chain.push(i);
let total = 0;
for (let i = 0; i < queries; i++)
  total += reachableSlow(chain, n, 2 + i)[1];
console.log(queries, "questions on a chain of", n, ":", total,
  "list appends");
```

```text
(True, 5) (False, 5)
200 questions on a chain of 2000 : 399800 list appends
```

````

Two hundred questions on a chain of 2,000 nodes rebuild the lists every time: 399,800 appends.

### Step 2 · Reverse the question

Each non-root node has exactly one parent. Start at the destination b and repeatedly move up. Finding c proves there is a downward path from c to b. Reaching 1 without finding c rules it out. The two calls print 1 for true and 0 for false.

````carousel

```python
# The finished version
def reachable(parent, b, c):
    while b != c and b != 1:
        b = parent[b-1]
    return b == c

parent = [1,1,1,2,3,4]
print(int(reachable(parent, 6, 2)))
print(int(reachable(parent, 6, 3)))
```

```text
1
0
```

<!-- slide -->

```javascript
// The finished version
function reachable(parent, b, c) {
  while (b !== c && b !== 1) b = parent[b-1];
  return b === c;
}
const parent = [1,1,1,2,3,4];
console.log(Number(reachable(parent, 6, 2)));
console.log(Number(reachable(parent, 6, 3)));
```

```text
1
0
```

````

This uses O(1) extra space and at most h upward moves for height h. For an arbitrary directed graph, a destination can have several incoming roads and following only one can miss a valid route.

````carousel

```python
def reachable_slow(parent, b, c):
    # the reference: child lists, then a search downward from c
    n = len(parent)
    children = [[] for _ in range(n + 1)]
    for node in range(2, n + 1):
        children[parent[node - 1]].append(node)
    stack, seen = [c], {c}
    while stack:
        u = stack.pop()
        if u == b:
            return True
        for v in children[u]:
            if v not in seen:
                seen.add(v)
                stack.append(v)
    return False


def reachable(parent, b, c):
    # walk up from b: each node has exactly one parent
    while b != c and b != 1:
        b = parent[b - 1]
    return b == c


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(int(reachable([1, 1, 1, 2, 3, 4], 6, 2)),
      int(reachable([1, 1, 1, 2, 3, 4], 6, 3)))
wrong = 0
for _ in range(300):
    n = 1 + rnd(9)
    parent = [1] + [1 + rnd(i) for i in range(1, n)]
    b, c = 1 + rnd(n), 1 + rnd(n)
    wrong += reachable(parent, b, c) != reachable_slow(parent, b, c)
print("300 random trees: wrong on", wrong)
n = 100000
chain = [1] + list(range(1, n))
print("a chain of", n, ": one question, at most", n - 1, "upward moves")
print(int(reachable(chain, n, 2)))
```

```text
1 0
300 random trees: wrong on 0
a chain of 100000 : one question, at most 99999 upward moves
1
```

<!-- slide -->

```javascript
function reachableSlow(parent, b, c) {
  // the reference: child lists, then a search downward from c
  const n = parent.length;
  const children = Array.from({ length: n + 1 }, () => []);
  for (let node = 2; node <= n; node++)
    children[parent[node - 1]].push(node);
  const stack = [c], seen = new Set([c]);
  while (stack.length) {
    const u = stack.pop();
    if (u === b) return true;
    for (const v of children[u])
      if (!seen.has(v)) {
        seen.add(v);
        stack.push(v);
      }
  }
  return false;
}

function reachable(parent, b, c) {
  // walk up from b: each node has exactly one parent
  while (b !== c && b !== 1) b = parent[b - 1];
  return b === c;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(Number(reachable([1, 1, 1, 2, 3, 4], 6, 2)),
  Number(reachable([1, 1, 1, 2, 3, 4], 6, 3)));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(9);
  const parent = [1];
  for (let i = 1; i < n; i++) parent.push(1 + rnd(i));
  const b = 1 + rnd(n), c = 1 + rnd(n);
  if (reachable(parent, b, c) !== reachableSlow(parent, b, c)) wrong++;
}
console.log("300 random trees: wrong on", wrong);
const n = 100000;
const chain = [1];
for (let i = 1; i < n; i++) chain.push(i);
console.log("a chain of", n, ": one question, at most", n - 1,
  "upward moves");
console.log(Number(reachable(chain, n, 2)));
```

```text
1 0
300 random trees: wrong on 0
a chain of 100000 : one question, at most 99999 upward moves
1
```

````

[Solve First Depth First Search](/practice/code/first-depth-first-search/).

## Connected components · Count separate networks

### By hand

Now all roads are two-way. Stops 1, 2 and 3 form a triangle. Stops 4, 5 and 6 form a chain. Stop 7 stands alone. How many dispatchers would you need to place one in every connected group?

<details><summary>Count the starting points</summary>

Three. One dispatcher reaches all three members of the triangle, one covers the chain and one must start at 7. An isolated vertex is a component of size one.

</details>

![Three connected components. A triangle on 1, 2, 3. A chain on 4, 5, 6. Isolated vertex 7.](images/groups.svg)

### Step 1 · Try a fresh search from every vertex

The triangle gets explored three times and so does the chain. Counting vertex visits gives 3² + 3² + 1² = 19. If all 100,000 vertices belonged to one group, restarting would visit ten billion vertices.

````carousel

```python
def groups_slow(n, links):
    # a fresh search from every vertex, with its own visited set
    adj = [[] for _ in range(n + 1)]
    for u, v in links:
        adj[u].append(v)
        adj[v].append(u)
    visits = 0
    for start in range(1, n + 1):
        seen, stack = {start}, [start]
        while stack:
            u = stack.pop()
            visits += 1
            for v in adj[u]:
                if v not in seen:
                    seen.add(v)
                    stack.append(v)
    return visits


links = [(1, 2), (2, 3), (1, 3), (4, 5), (5, 6)]
print("vertex visits:", groups_slow(7, links))
for n in (100, 400, 1600):
    chain = [(i, i + 1) for i in range(1, n)]
    print("one group of", n, ":", groups_slow(n, chain), "visits")
```

```text
vertex visits: 19
one group of 100 : 10000 visits
one group of 400 : 160000 visits
one group of 1600 : 2560000 visits
```

<!-- slide -->

```javascript
function groupsSlow(n, links) {
  // a fresh search from every vertex, with its own visited set
  const adj = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of links) {
    adj[u].push(v);
    adj[v].push(u);
  }
  let visits = 0;
  for (let start = 1; start <= n; start++) {
    const seen = new Set([start]), stack = [start];
    while (stack.length) {
      const u = stack.pop();
      visits++;
      for (const v of adj[u])
        if (!seen.has(v)) {
          seen.add(v);
          stack.push(v);
        }
    }
  }
  return visits;
}

const links = [[1, 2], [2, 3], [1, 3], [4, 5], [5, 6]];
console.log("vertex visits:", groupsSlow(7, links));
for (const n of [100, 400, 1600]) {
  const chain = [];
  for (let i = 1; i < n; i++) chain.push([i, i + 1]);
  console.log("one group of", n, ":", groupsSlow(n, chain), "visits");
}
```

```text
vertex visits: 19
one group of 100 : 10000 visits
one group of 400 : 160000 visits
one group of 1600 : 2560000 visits
```

````

One group of 1,600 stops already means 2,560,000 visits.

### Step 2 · Share one visited set

A connected component is a maximal group of mutually reachable vertices in an undirected graph. A traversal from any member reaches all of them. Scan every label once, launching a traversal only when the label is still unseen. The component sizes below sum to seven.

````carousel

```python
# The finished version
def groups(n, links):
    adj = [[] for _ in range(n+1)]
    for u, v in links:
        adj[u].append(v)
        adj[v].append(u)
    seen = set()
    sizes = []
    for start in range(1, n+1):
        if start in seen:
            continue
        seen.add(start)
        stack = [start]
        size = 0
        while stack:
            u = stack.pop()
            size += 1
            for v in adj[u]:
                if v not in seen:
                    seen.add(v)
                    stack.append(v)
        sizes.append(size)
    return sizes

print(*groups(7, [(1,2),(2,3),(1,3),(4,5),(5,6)]))
```

```text
3 3 1
```

<!-- slide -->

```javascript
// The finished version
function groups(n, links) {
  const adj = Array.from({length: n+1}, () => []);
  for (const [u,v] of links) {
    adj[u].push(v);
    adj[v].push(u);
  }
  const seen = new Set(), sizes = [];
  for (let start = 1; start <= n; start++) {
    if (seen.has(start)) continue;
    seen.add(start);
    const stack = [start];
    let size = 0;
    while (stack.length) {
      const u = stack.pop();
      size++;
      for (const v of adj[u]) {
        if (seen.has(v)) continue;
        seen.add(v);
        stack.push(v);
      }
    }
    sizes.push(size);
  }
  return sizes;
}
console.log(...groups(7, [[1,2],[2,3],[1,3],[4,5],[5,6]]));
```

```text
3 3 1
```

````

Every undirected edge contributes two adjacency entries. Across all starts the total work is O(V + E). The adjacency lists take O(V + E) space and traversal needs O(V) more.

````carousel

```python
def sizes_slow(n, links):
    # the reference: a search from every vertex, each group kept once
    adj = [[] for _ in range(n + 1)]
    for u, v in links:
        adj[u].append(v)
        adj[v].append(u)
    found = []
    for start in range(1, n + 1):
        seen, stack = {start}, [start]
        while stack:
            u = stack.pop()
            for v in adj[u]:
                if v not in seen:
                    seen.add(v)
                    stack.append(v)
        group = sorted(seen)
        if group[0] == start:   # count a group at its smallest label
            found.append(len(group))
    return found


def groups(n, links):
    adj = [[] for _ in range(n + 1)]
    for u, v in links:
        adj[u].append(v)
        adj[v].append(u)
    seen = set()
    sizes = []
    for start in range(1, n + 1):
        if start in seen:
            continue                    # already inside a counted group
        seen.add(start)
        stack = [start]
        size = 0
        while stack:
            u = stack.pop()
            size += 1
            for v in adj[u]:
                if v not in seen:
                    seen.add(v)
                    stack.append(v)
        sizes.append(size)
    return sizes


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(*groups(7, [(1, 2), (2, 3), (1, 3), (4, 5), (5, 6)]))
wrong = 0
for _ in range(300):
    n = 1 + rnd(9)
    links = [(1 + rnd(n), 1 + rnd(n)) for _ in range(rnd(10))]
    wrong += groups(n, links) != sizes_slow(n, links)
print("300 random networks: wrong on", wrong)
n = 100000
chain = [(i, i + 1) for i in range(1, n)]
print("one group of", n, ":", groups(n, chain)[0], "stops after", n,
      "visits")
```

```text
3 3 1
300 random networks: wrong on 0
one group of 100000 : 100000 stops after 100000 visits
```

<!-- slide -->

```javascript
function sizesSlow(n, links) {
  // the reference: a search from every vertex, each group kept once
  const adj = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of links) {
    adj[u].push(v);
    adj[v].push(u);
  }
  const found = [];
  for (let start = 1; start <= n; start++) {
    const seen = new Set([start]), stack = [start];
    while (stack.length) {
      const u = stack.pop();
      for (const v of adj[u])
        if (!seen.has(v)) {
          seen.add(v);
          stack.push(v);
        }
    }
    // count a group at its smallest label
    if (Math.min(...seen) === start) found.push(seen.size);
  }
  return found;
}

function groups(n, links) {
  const adj = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of links) {
    adj[u].push(v);
    adj[v].push(u);
  }
  const seen = new Set(), sizes = [];
  for (let start = 1; start <= n; start++) {
    if (seen.has(start)) continue;    // already inside a counted group
    seen.add(start);
    const stack = [start];
    let size = 0;
    while (stack.length) {
      const u = stack.pop();
      size++;
      for (const v of adj[u]) {
        if (seen.has(v)) continue;
        seen.add(v);
        stack.push(v);
      }
    }
    sizes.push(size);
  }
  return sizes;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(...groups(7, [[1, 2], [2, 3], [1, 3], [4, 5], [5, 6]]));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(9);
  const links = [];
  const count = rnd(10);
  for (let k = 0; k < count; k++) links.push([1 + rnd(n), 1 + rnd(n)]);
  if (groups(n, links).join() !== sizesSlow(n, links).join()) wrong++;
}
console.log("300 random networks: wrong on", wrong);
const n = 100000;
const chain = [];
for (let i = 1; i < n; i++) chain.push([i, i + 1]);
console.log("one group of", n, ":", groups(n, chain)[0], "stops after", n,
  "visits");
```

```text
3 3 1
300 random networks: wrong on 0
one group of 100000 : 100000 stops after 100000 visits
```

````

> [!pitfall] The same counting loop on one-way roads can depend on the starting order. With only 1 → 2, starting at 1 reaches both, while starting at 2 requires a second launch. Decide whether to ignore directions for weak connectivity or require travel both ways for strong connectivity.

## Number of Islands · Discover neighbors as you go

### By hand

Read 1 as land and 0 as water. Count the groups if only shared sides connect. Then allow shared corners.

| Row | Column 0 | 1 | 2 | 3 | 4 |
|---|---|---|---|---|---|
| 0 | 1 | 1 | 0 | 0 | 1 |
| 1 | 1 | 0 | 1 | 1 | 0 |
| 2 | 0 | 1 | 0 | 0 | 0 |
| 3 | 0 | 0 | 0 | 0 | 1 |

<details><summary>Reveal both counts</summary>

Side-only groups have sizes 3, 1, 2, 1 and 1 in row order. Diagonals link the first four groups into one. The lower-right cell remains alone, so the count drops from five to two.

</details>

### Step 1 · Compare every pair of land cells

Two land cells share a side if their absolute row and column differences add to one. Eight land cells give 28 unordered pairs to check. For L land cells this costs O(L²) before traversal even begins.

````carousel

```python
def islands_slow(grid, diagonal=False):
    # compare every pair of land cells, then merge cells that touch
    land = [(r, c) for r, row in enumerate(grid)
            for c, v in enumerate(row) if v]
    pairs = 0
    near = {cell: [] for cell in land}
    for i in range(len(land)):
        for j in range(i + 1, len(land)):
            pairs += 1
            dr = abs(land[i][0] - land[j][0])
            dc = abs(land[i][1] - land[j][1])
            touching = (dr + dc == 1) or (diagonal and dr == 1 and dc == 1)
            if touching:
                near[land[i]].append(land[j])
                near[land[j]].append(land[i])
    seen, count = set(), 0
    for cell in land:
        if cell in seen:
            continue
        count += 1
        stack = [cell]
        seen.add(cell)
        while stack:
            for other in near[stack.pop()]:
                if other not in seen:
                    seen.add(other)
                    stack.append(other)
    return count, pairs


tiles = [[1, 1, 0, 0, 1], [1, 0, 1, 1, 0], [0, 1, 0, 0, 0], [0, 0, 0, 0, 1]]
print("sides only:", islands_slow(tiles), "; with corners:",
      islands_slow(tiles, diagonal=True))
for side in (10, 30, 100):
    land = side * side
    print(side, "by", side, "all land:", land * (land - 1) // 2, "pairs")
```

```text
sides only: (5, 28) ; with corners: (2, 28)
10 by 10 all land: 4950 pairs
30 by 30 all land: 404550 pairs
100 by 100 all land: 49995000 pairs
```

<!-- slide -->

```javascript
function islandsSlow(grid, diagonal = false) {
  // compare every pair of land cells, then merge cells that touch
  const land = [];
  grid.forEach((row, r) =>
    row.forEach((v, c) => { if (v) land.push([r, c]); }));
  let pairs = 0;
  const near = land.map(() => []);
  for (let i = 0; i < land.length; i++)
    for (let j = i + 1; j < land.length; j++) {
      pairs++;
      const dr = Math.abs(land[i][0] - land[j][0]);
      const dc = Math.abs(land[i][1] - land[j][1]);
      const touching = dr + dc === 1 || (diagonal && dr === 1 && dc === 1);
      if (touching) {
        near[i].push(j);
        near[j].push(i);
      }
    }
  const seen = new Set();
  let count = 0;
  for (let i = 0; i < land.length; i++) {
    if (seen.has(i)) continue;
    count++;
    const stack = [i];
    seen.add(i);
    while (stack.length)
      for (const o of near[stack.pop()])
        if (!seen.has(o)) {
          seen.add(o);
          stack.push(o);
        }
  }
  return [count, pairs];
}

const tiles = [[1, 1, 0, 0, 1], [1, 0, 1, 1, 0], [0, 1, 0, 0, 0],
  [0, 0, 0, 0, 1]];
console.log("sides only: (" + islandsSlow(tiles).join(", ") +
  ") ; with corners: (" + islandsSlow(tiles, true).join(", ") + ")");
for (const side of [10, 30, 100]) {
  const land = side * side;
  console.log(side, "by", side, "all land:", (land * (land - 1)) / 2,
    "pairs");
}
```

```text
sides only: (5, 28) ; with corners: (2, 28)
10 by 10 all land: 4950 pairs
30 by 30 all land: 404550 pairs
100 by 100 all land: 49995000 pairs
```

````

The pairs are the same 28 whether corners count or not. Only the rule for touching changes the answer: 5 islands by sides, 2 with corners.

### Step 2 · Generate four neighbors per cell

The coordinates already describe every possible edge. When a scan finds unseen land, count a new island and flood it with a stack. Mark before pushing. Every land cell gets at most four neighbor checks. On a full 100 × 100 grid that means 40,000 candidates instead of 49,995,000 pairs.

<!-- play: island-scan -->

````carousel

```python
# The finished version
def num_islands(grid):
    rows = len(grid)
    cols = len(grid[0]) if rows else 0
    seen = set()
    total = 0
    for r in range(rows):
        for c in range(cols):
            if not grid[r][c] or (r,c) in seen:
                continue
            total += 1
            stack = [(r,c)]
            seen.add((r,c))
            while stack:
                i, j = stack.pop()
                for x,y in ((i-1,j),(i+1,j),(i,j-1),(i,j+1)):
                    if 0 <= x < rows and 0 <= y < cols:
                        if grid[x][y] and (x,y) not in seen:
                            seen.add((x,y))
                            stack.append((x,y))
    return total

tiles = [[1,1,0,0,1],[1,0,1,1,0],[0,1,0,0,0],[0,0,0,0,1]]
print(num_islands(tiles))
```

```text
5
```

<!-- slide -->

```javascript
// The finished version
function numIslands(grid) {
  const rows = grid.length, cols = grid[0]?.length ?? 0;
  const seen = Array.from({length: rows}, () => Array(cols).fill(false));
  let total = 0;
  for (let r=0; r<rows; r++) {
    for (let c=0; c<cols; c++) {
      if (!grid[r][c] || seen[r][c]) continue;
      total++;
      const stack = [[r,c]];
      seen[r][c] = true;
      while (stack.length) {
        const [i,j] = stack.pop();
        for (const [x,y] of [[i-1,j],[i+1,j],[i,j-1],[i,j+1]]) {
          if (grid[x]?.[y] && !seen[x][y]) {
            seen[x][y] = true;
            stack.push([x,y]);
          }
        }
      }
    }
  }
  return total;
}
const tiles = [[1,1,0,0,1],[1,0,1,1,0],[0,1,0,0,0],[0,0,0,0,1]];
console.log(numIslands(tiles));
```

```text
5
```

````

The scan takes O(rows × columns) time and at most that much extra space. Python checks bounds before indexing because a negative index can wrap to the opposite edge. Both versions take integer cells and leave the input intact.

````carousel

```python
def islands_slow(grid, diagonal=False):
    # the reference: every pair of land cells, then merge cells that touch
    land = [(r, c) for r, row in enumerate(grid)
            for c, v in enumerate(row) if v]
    near = {cell: [] for cell in land}
    for i in range(len(land)):
        for j in range(i + 1, len(land)):
            dr = abs(land[i][0] - land[j][0])
            dc = abs(land[i][1] - land[j][1])
            if dr + dc == 1 or (diagonal and dr == 1 and dc == 1):
                near[land[i]].append(land[j])
                near[land[j]].append(land[i])
    seen, count = set(), 0
    for cell in land:
        if cell in seen:
            continue
        count += 1
        stack = [cell]
        seen.add(cell)
        while stack:
            for other in near[stack.pop()]:
                if other not in seen:
                    seen.add(other)
                    stack.append(other)
    return count


def num_islands(grid):
    rows = len(grid)
    cols = len(grid[0]) if rows else 0
    seen = set()
    total = 0
    for r in range(rows):
        for c in range(cols):
            if not grid[r][c] or (r, c) in seen:
                continue
            total += 1
            stack = [(r, c)]
            seen.add((r, c))                # mark before pushing
            while stack:
                i, j = stack.pop()
                moves = ((i - 1, j), (i + 1, j), (i, j - 1), (i, j + 1))
                for x, y in moves:
                    if 0 <= x < rows and 0 <= y < cols:
                        if grid[x][y] and (x, y) not in seen:
                            seen.add((x, y))
                            stack.append((x, y))
    return total


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


tiles = [[1, 1, 0, 0, 1], [1, 0, 1, 1, 0], [0, 1, 0, 0, 0], [0, 0, 0, 0, 1]]
print(num_islands(tiles))
wrong = corners = 0
for _ in range(300):
    rows, cols = 1 + rnd(5), 1 + rnd(6)
    grid = [[1 if rnd(2) else 0 for _ in range(cols)] for _ in range(rows)]
    wrong += num_islands(grid) != islands_slow(grid)
    corners += num_islands(grid) != islands_slow(grid, diagonal=True)
print("300 random grids: wrong on", wrong)
print("counting corners as touching would change the answer on", corners)
n = 100
print(n, "by", n, "all land:", 4 * n * n, "neighbour checks at most")
```

```text
5
300 random grids: wrong on 0
counting corners as touching would change the answer on 94
100 by 100 all land: 40000 neighbour checks at most
```

<!-- slide -->

```javascript
function islandsSlow(grid, diagonal = false) {
  // the reference: every pair of land cells, then merge cells that touch
  const land = [];
  grid.forEach((row, r) =>
    row.forEach((v, c) => { if (v) land.push([r, c]); }));
  const near = land.map(() => []);
  for (let i = 0; i < land.length; i++)
    for (let j = i + 1; j < land.length; j++) {
      const dr = Math.abs(land[i][0] - land[j][0]);
      const dc = Math.abs(land[i][1] - land[j][1]);
      if (dr + dc === 1 || (diagonal && dr === 1 && dc === 1)) {
        near[i].push(j);
        near[j].push(i);
      }
    }
  const seen = new Set();
  let count = 0;
  for (let i = 0; i < land.length; i++) {
    if (seen.has(i)) continue;
    count++;
    const stack = [i];
    seen.add(i);
    while (stack.length)
      for (const o of near[stack.pop()])
        if (!seen.has(o)) {
          seen.add(o);
          stack.push(o);
        }
  }
  return count;
}

function numIslands(grid) {
  const rows = grid.length, cols = grid[0]?.length ?? 0;
  const seen = Array.from({ length: rows }, () => Array(cols).fill(false));
  let total = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!grid[r][c] || seen[r][c]) continue;
      total++;
      const stack = [[r, c]];
      seen[r][c] = true;                  // mark before pushing
      while (stack.length) {
        const [i, j] = stack.pop();
        const moves = [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]];
        for (const [x, y] of moves) {
          if (grid[x]?.[y] && !seen[x][y]) {
            seen[x][y] = true;
            stack.push([x, y]);
          }
        }
      }
    }
  }
  return total;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

const tiles = [[1, 1, 0, 0, 1], [1, 0, 1, 1, 0], [0, 1, 0, 0, 0],
  [0, 0, 0, 0, 1]];
console.log(numIslands(tiles));
let wrong = 0, corners = 0;
for (let t = 0; t < 300; t++) {
  const rows = 1 + rnd(5), cols = 1 + rnd(6);
  const grid = [];
  for (let r = 0; r < rows; r++) {
    const row = [];
    for (let c = 0; c < cols; c++) row.push(rnd(2) ? 1 : 0);
    grid.push(row);
  }
  if (numIslands(grid) !== islandsSlow(grid)) wrong++;
  if (numIslands(grid) !== islandsSlow(grid, true)) corners++;
}
console.log("300 random grids: wrong on", wrong);
console.log("counting corners as touching would change the answer on",
  corners);
const n = 100;
console.log(n, "by", n, "all land:", 4 * n * n,
  "neighbour checks at most");
```

```text
5
300 random grids: wrong on 0
counting corners as touching would change the answer on 94
100 by 100 all land: 40000 neighbour checks at most
```

````

[Solve Number of Islands](/practice/code/number-of-islands/). Use side-only movement in the judge.

## Cheat sheet

| If the question asks for | Keep | Watch for |
|---|---|---|
| Any route | Stack or queue and visited marks | Follow the arrow direction |
| Fewest hops | FIFO queue, distances, parents | Mark when adding |
| Recursive visit order | Stack of vertex and cursor pairs | Advance before descent |
| Number of groups | One shared visited set | Include isolated vertices |
| Islands | Grid positions and legal offsets | Exclude diagonal and wraparound moves |

## Practice

**1.** Remove the road 3 → 6 from the first map. What is the new shortest route?

<details><summary>Check the route</summary>

1 → 2 → 4 → 5 → 6 costs four. Stop 3 now has no exits.

</details>

**2.** Two roads enter 4 from 2 and 3. Both predecessors are one hop from the source. Which should be the parent of 4?

<details><summary>Check the tie</summary>

Either gives a valid shortest route. A deterministic neighbor order makes the result reproducible. Keep the first parent if you need only one path.

</details>

**3.** Add the undirected edge 3–4 to the component example. How do the sizes change?

<details><summary>Check the groups</summary>

The triangle and chain merge into a six-stop group. The isolated vertex remains, so the sizes are 6 and 1.

</details>

**4.** How many side-connected islands does the single row 1, 0, 1 contain?

<details><summary>Check the boundary</summary>

Two. A result of one suggests the left edge wrapped to the right or the algorithm crossed water.

</details>

## Project · A dispatch desk

Accept a list of one-way roads, a source and a destination. Return a shortest route and every unreachable stop. For a second report, treat each road as two-way and return the sorted group sizes. Keep the original graph intact.

Test the seven-stop map. Expect the route 1 → 3 → 6, unreachable stop 7 and group sizes 1 and 6. Reverse every road and verify that 6 can now reach 1 in two hops. Finally shuffle the input and check that the distances stay fixed even if a tied route changes.

## Interview questions

> [!interview] Why is BFS linear if there is a loop inside another loop?
> The inner loop pays for the outgoing entries of one vertex. Summing those lengths counts E entries for directed roads and twice E for undirected roads.

> [!interview] Can DFS be used to find a path?
> Yes. Save the first parent and walk back from the destination. Its length depends on the order of exploration.

> [!interview] What if the graph is a chain of a million vertices?
> A recursive traversal may exhaust the call stack. Use an explicit stack or queue and account separately for the visited table.

> [!interview] Can a BFS stop at first discovery of the target?
> Yes for one minimum hop count or one shortest route. Continue if another part of the request needs all reachable vertices.

## Quiz

1. What is the source distance?
2. Which data structure processes BFS layers in order?
3. When do we mark a queued vertex?
4. What does a DFS cursor store?
5. How many components does a graph with five vertices and no edges have?
6. How many neighbors can a corner have under side-only movement in a 3 × 3 grid?

<details><summary>Check all six answers</summary>

1. Zero. Staying put costs no moves.
2. A FIFO queue. Older discoveries leave first.
3. On insertion, before another predecessor can enqueue it.
4. The position of the next outgoing edge to try.
5. Five. Every isolated vertex is its own group.
6. Two. The other two directions go outside the board.

</details>

[Take the full 16-question quiz with explanations](/practice/quiz/graphs-1/)

## Glossary

- **Adjacency list** — the immediate neighbors stored for a vertex.
- **Frontier** — discovered work still waiting to be processed.
- **Parent** — the vertex that first discovered another vertex.
- **Reachability** — existence of a permitted path, including zero moves to the same vertex.
- **Flood fill** — visiting a connected region from one of its cells.

## Practice problems for this lecture

| Problem | What to work out | Level | |
|---|---|---|---|
| Path in Directed Graph | Reach the last label using outgoing edges | Easy | [Solve it now](/practice/code/path-in-directed-graph/) |
| First Depth First Search | Check ancestry from parent links | Medium | [Solve it now](/practice/code/first-depth-first-search/) |
| Number of Islands | Count side-connected regions | Medium | [Solve it now](/practice/code/number-of-islands/) |

## Go deeper on the site

- [Lecture 79 on the problem map](/practice/problem-map/#lecture-79)
- [Queues](../../06-advanced-dsa-3/01-queues/README.md)
- [Stacks 1](../../05-advanced-dsa-2/12-stacks-1/README.md)
- [Backtracking 1](../../06-advanced-dsa-3/12-backtracking-1/README.md)

## Further reading & sources

- [CP-Algorithms · Breadth-first search and path reconstruction](https://cp-algorithms.com/graph/breadth-first-search.html)
- [CP-Algorithms · Depth-first search and traversal order](https://cp-algorithms.com/graph/depth-first-search.html)
- [CP-Algorithms · Finding connected components](https://cp-algorithms.com/graph/search-for-connected-components.html)

## Next

Previous: [Dynamic Programming 6](../06-dynamic-programming-6/README.md) · Next: [Graphs 2](../08-graphs-2/README.md) · Track overview: [Track: Advanced DSA 4](../README.md)
