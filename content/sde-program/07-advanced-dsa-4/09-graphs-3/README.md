# Graphs 3

<!-- hero: graphs -->
**Track 07: Advanced DSA 4 · Lecture 81 of 182 · Day 84** · Prerequisites: [Graphs 1](../07-graphs-1/README.md) (lecture 79): adjacency lists, BFS and DFS; [Heaps 1](../../06-advanced-dsa-3/09-heaps-1/README.md) (lecture 68): a heap hands back the smallest item first

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/07-advanced-dsa-4/09-graphs-3.pdf) (14 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Colour the path, not the visit.** A loop in a directed graph is a road into a stop that is still on the path being walked. "Seen before" is wrong on **31** of 300 random maps. Searching from every job costs **320,400** visits on a chain of 800; one colouring pass reads **799** roads.
> 2. **Place the jobs that wait for nothing.** Count what each job waits for and place a job when its count reaches zero: **5** road reads where rescanning takes **30**. A heap of free jobs gives the smallest order `2 3 5 1 6 4`; a plain queue is not the smallest on **88** of 300 maps. Fewer jobs placed than jobs means a loop: **2** of 6.
> 3. **One map does two jobs.** Cloning keeps a map from each original to its copy, which says "met before" and "where is the copy" in one step: **1,600** lookups on a ring of 800 stops, against **960,401** looks through a list of pairs.
> 4. **Finish the closest stop first.** With minutes on the roads, BFS says `0 4 1 5 8 -1` and the true times are `0 3 1 4 7 -1`. A heap hands back the closest stop: **798** pops on a ladder of 400 stops where scanning takes **160,000** looks. Price a flip at 1 and a free road at 0 and the same heap finds the fewest flips: **2** on the example.
> 5. **Join roots, not members.** Union-find names each group by a root. Hang the smaller group under the larger and shorten the path as you walk: **798** steps for 799 roads where plain parents take **318,801**, and **2,022** steps for 1,000 look-ups of one stop where size alone takes **12,026**. Every loop here was checked against the slow way: **0 wrong**.

## Roadmap

A build has six jobs, and some jobs cannot start until others have finished. Which job do you run first? Can the build be run at all? [Graphs 1](../07-graphs-1/README.md) explored maps in layers and along branches. This lecture adds the two things that make a map a real problem: **arrows that mean "before"**, and **roads that cost different amounts**. Each section starts with the slow way, prints what it costs, and changes one thing at a time.

After this lecture you will be able to:

- say why meeting a stop twice is not a loop in a directed graph, and find a loop with three colours
- put jobs in an order that respects every "before" arrow with a count of what each job waits for (Kahn's algorithm), take the smallest such order with a heap, and use a failure to place everything as the loop detector
- answer "can all the courses be finished" as one counter
- copy a graph with a map from each original node to its copy
- find the fastest times from one stop with Dijkstra's algorithm, and say why BFS is wrong as soon as roads cost different amounts
- turn "flip the fewest roads" into a shortest-path problem with costs 0 and 1
- keep track of groups that grow one road at a time with union-find
- say, for each problem, what the slow way costs and what one observation removes the cost

> [!key] A directed graph can be put in an order that respects every arrow exactly when it has no loop, and Kahn's algorithm finds such an order, or shows there is none, in O(V + E). When roads cost different amounts, Dijkstra's algorithm replaces BFS: a heap hands back the closest unfinished stop, and with non-negative costs that stop's distance is final.

The map lists six problems for this day. Five are new on the site and taught in full here: [Cycle in Directed Graph](/practice/code/cycle-in-directed-graph/), [Topological Sort](/practice/code/topological-sort/), [Possibility of Finishing](/practice/code/possibility-of-finishing/), [Dijkstra](/practice/code/dijkstra/) and [Reversing Edges](/practice/code/reversing-edges/). The sixth, [Clone Graph](/practice/code/clone-graph/), has been on the site for a long time and gets a short section here. The map gives a one-line description of each problem and not its statement, so the statements on the site are our own. Union-find is not needed by these six; it is taught here because [Graphs 4](../10-graphs-4/README.md) and [Graphs 5](../11-graphs-5/README.md) build spanning trees with it. [Graphs 2](../08-graphs-2/README.md) covers loops in *undirected* graphs, which need a different rule.

## Directed cycles · A repeat visit is not a loop

Six jobs, and an arrow from *u* to *v* means *u must finish before v starts*. The five roads are 2 → 1, 3 → 5, 5 → 1, 3 → 4 and 6 → 4. Now suppose someone adds a sixth road, 1 → 3. Job 3 has to finish before 5, 5 before 1, and 1 before 3: none of the three can ever start. A **cycle** (or loop) is a path that returns to where it began, and in a graph of "before" arrows it means the work cannot be done.

![Six jobs. Roads 2 to 1, 3 to 5, 5 to 1, 3 to 4 and 6 to 4, plus a dashed road 1 to 3 that closes a loop through 5 and 1.](images/jobs.svg)

*The dashed road closes the loop 3 → 5 → 1 → 3.*

### By hand

Without the dashed road, can the six jobs be run in some order? With it, does anything change?

<details><summary>Answer</summary>

Without it, yes. One order is `6 3 2 5 1 4`: every road points forward in it. With 1 → 3, the jobs 1, 3 and 5 wait for each other, and job 4 waits for 3, so none of 1, 3, 4 and 5 can ever start.

</details>

### Step 1 · From every job, look for the way back

The obvious test: for each job, search along the roads and see whether the search reaches that same job again. The first cycle found stops it. On an acyclic map every search runs to the end: from job *s* of a chain of *n* it visits *n − s + 1* jobs, so the total is *n(n + 1) / 2*.

````carousel

```python
def cycle_slow(n, edges):
    # from every job, search for a way back to that same job
    out = [[] for _ in range(n + 1)]
    for u, v in edges:
        out[u].append(v)
    visits = 0
    for s in range(1, n + 1):
        seen, stack = set(), [s]
        while stack:
            u = stack.pop()
            visits += 1
            for v in out[u]:
                if v == s:
                    return True, visits
                if v not in seen:
                    seen.add(v)
                    stack.append(v)
    return False, visits


jobs = [(2, 1), (3, 5), (5, 1), (3, 4), (6, 4)]
print("six jobs:", cycle_slow(6, jobs))
print("with 1 -> 3:", cycle_slow(6, jobs + [(1, 3)]))
for n in (100, 400, 800):
    chain = [(i, i + 1) for i in range(1, n)]
    print("a chain of", n, "jobs:", cycle_slow(n, chain)[1], "visits")
n = 100000
print(n, "jobs in a chain would need", n * (n + 1) // 2, "visits")
```

```text
six jobs: (False, 12)
with 1 -> 3: (True, 4)
a chain of 100 jobs: 5050 visits
a chain of 400 jobs: 80200 visits
a chain of 800 jobs: 320400 visits
100000 jobs in a chain would need 5000050000 visits
```

<!-- slide -->

```javascript
function cycleSlow(n, edges) {
  // from every job, search for a way back to that same job
  const out = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of edges) out[u].push(v);
  let visits = 0;
  for (let s = 1; s <= n; s++) {
    const seen = new Set(), stack = [s];
    while (stack.length) {
      const u = stack.pop();
      visits++;
      for (const v of out[u]) {
        if (v === s) return [true, visits];
        if (!seen.has(v)) {
          seen.add(v);
          stack.push(v);
        }
      }
    }
  }
  return [false, visits];
}

const show = (r) => "(" + (r[0] ? "True" : "False") + ", " + r[1] + ")";
const jobs = [[2, 1], [3, 5], [5, 1], [3, 4], [6, 4]];
console.log("six jobs:", show(cycleSlow(6, jobs)));
console.log("with 1 -> 3:", show(cycleSlow(6, jobs.concat([[1, 3]]))));
for (const n of [100, 400, 800]) {
  const chain = [];
  for (let i = 1; i < n; i++) chain.push([i, i + 1]);
  console.log("a chain of", n, "jobs:", cycleSlow(n, chain)[1], "visits");
}
const n = 100000;
console.log(n, "jobs in a chain would need", (n * (n + 1)) / 2, "visits");
```

```text
six jobs: (False, 12)
with 1 -> 3: (True, 4)
a chain of 100 jobs: 5050 visits
a chain of 400 jobs: 80200 visits
a chain of 800 jobs: 320400 visits
100000 jobs in a chain would need 5000050000 visits
```

````

Six jobs cost 12 visits when there is no loop and 4 when the loop is found early. A chain of 800 jobs costs 320,400 visits, and a chain of 100,000 would cost 5,000,050,000.

### Step 2 · Remember the path, not the visit

The component search of [Graphs 1](../07-graphs-1/README.md) shared one visited set across all starts, which is what made it fast. The tempting fix is the same here: share one set, and call "I met a job I had already met" a cycle. It is wrong, because two different roads can lead to the same job without any road leading back.

````carousel

```python
def seen_means_cycle(n, edges):
    # the tempting rule: meeting a job we have seen before is a cycle
    out = [[] for _ in range(n + 1)]
    for u, v in edges:
        out[u].append(v)
    seen = set()
    for s in range(1, n + 1):
        if s in seen:
            continue
        seen.add(s)
        stack = [s]
        while stack:
            u = stack.pop()
            for v in out[u]:
                if v in seen:
                    return True
                seen.add(v)
                stack.append(v)
    return False


# two routes from 1 to 4, and no road back to 1
diamond = [(1, 2), (1, 3), (2, 4), (3, 4)]
print("diamond, tempting rule says:", seen_means_cycle(4, diamond))
```

```text
diamond, tempting rule says: True
```

<!-- slide -->

```javascript
function seenMeansCycle(n, edges) {
  // the tempting rule: meeting a job we have seen before is a cycle
  const out = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of edges) out[u].push(v);
  const seen = new Set();
  for (let s = 1; s <= n; s++) {
    if (seen.has(s)) continue;
    seen.add(s);
    const stack = [s];
    while (stack.length) {
      const u = stack.pop();
      for (const v of out[u]) {
        if (seen.has(v)) return true;
        seen.add(v);
        stack.push(v);
      }
    }
  }
  return false;
}

// two routes from 1 to 4, and no road back to 1
const diamond = [[1, 2], [1, 3], [2, 4], [3, 4]];
console.log("diamond, tempting rule says:",
  seenMeansCycle(4, diamond) ? "True" : "False");
```

```text
diamond, tempting rule says: True
```

````

In that map, 1 → 2 → 4 and 1 → 3 → 4 reach job 4 twice, and nothing leads back to 1. A loop needs the road to arrive at a job that is **still waiting for us**: one on the path we are walking now. So give each job one of three states.

| State | Meaning |
|---|---|
| 0 · not met | We have never reached it. |
| 1 · on the path | We entered it and have not finished with it: it is waiting for the jobs we are exploring now. |
| 2 · finished | Everything it can reach was explored, and none of it led back to a job on the path. |

When a road leads to a job in state 1, the path has returned to itself: that is a loop. A road to a job in state 2 is harmless, because that job was fully explored and found no way back. The frames list is the same pair of *(job, next road to try)* that [Graphs 1](../07-graphs-1/README.md) used to avoid recursion.

````carousel

```python
# Step 2, the finished version
def has_cycle(n, edges):
    out = [[] for _ in range(n + 1)]
    for u, v in edges:
        out[u].append(v)
    # 0 = not met, 1 = on the path being walked, 2 = finished
    state = [0] * (n + 1)
    for s in range(1, n + 1):
        if state[s]:
            continue
        state[s] = 1
        frames = [(s, 0)]
        while frames:
            u, j = frames[-1]
            if j == len(out[u]):
                state[u] = 2
                frames.pop()
                continue
            frames[-1] = (u, j + 1)
            v = out[u][j]
            if state[v] == 1:
                return True
            if state[v] == 0:
                state[v] = 1
                frames.append((v, 0))
    return False


jobs = [(2, 1), (3, 5), (5, 1), (3, 4), (6, 4)]
print("six jobs:", has_cycle(6, jobs))
print("with 1 -> 3:", has_cycle(6, jobs + [(1, 3)]))
print("self-loop 2 -> 2:", has_cycle(2, [(1, 2), (2, 2)]))
print("diamond:", has_cycle(4, [(1, 2), (1, 3), (2, 4), (3, 4)]))
```

```text
six jobs: False
with 1 -> 3: True
self-loop 2 -> 2: True
diamond: False
```

<!-- slide -->

```javascript
// Step 2, the finished version
function hasCycle(n, edges) {
  const out = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of edges) out[u].push(v);
  // 0 = not met, 1 = on the path being walked, 2 = finished
  const state = Array(n + 1).fill(0);
  for (let s = 1; s <= n; s++) {
    if (state[s]) continue;
    state[s] = 1;
    const frames = [[s, 0]];
    while (frames.length) {
      const top = frames[frames.length - 1];
      const [u, j] = top;
      if (j === out[u].length) {
        state[u] = 2;
        frames.pop();
        continue;
      }
      top[1]++;
      const v = out[u][j];
      if (state[v] === 1) return true;
      if (state[v] === 0) {
        state[v] = 1;
        frames.push([v, 0]);
      }
    }
  }
  return false;
}

const py = (b) => (b ? "True" : "False");
const jobs = [[2, 1], [3, 5], [5, 1], [3, 4], [6, 4]];
console.log("six jobs:", py(hasCycle(6, jobs)));
console.log("with 1 -> 3:", py(hasCycle(6, jobs.concat([[1, 3]]))));
console.log("self-loop 2 -> 2:", py(hasCycle(2, [[1, 2], [2, 2]])));
console.log("diamond:",
  py(hasCycle(4, [[1, 2], [1, 3], [2, 4], [3, 4]])));
```

```text
six jobs: False
with 1 -> 3: True
self-loop 2 -> 2: True
diamond: False
```

````

A road from a job to itself arrives at a job in state 1, so it needs no special case. Every road is read once, so the time is O(V + E), and the extra space is O(V).

The check compares the colour search with the slow search on 300 random maps, counts how often the tempting rule is wrong, and runs a chain of 100,000 jobs.

````carousel

```python
def cycle_slow(n, edges):
    # the reference: from every job, search for a way back to it
    out = [[] for _ in range(n + 1)]
    for u, v in edges:
        out[u].append(v)
    visits = 0
    for s in range(1, n + 1):
        seen, stack = set(), [s]
        while stack:
            u = stack.pop()
            visits += 1
            for v in out[u]:
                if v == s:
                    return True, visits
                if v not in seen:
                    seen.add(v)
                    stack.append(v)
    return False, visits


def seen_means_cycle(n, edges):
    # the tempting rule
    out = [[] for _ in range(n + 1)]
    for u, v in edges:
        out[u].append(v)
    seen = set()
    for s in range(1, n + 1):
        if s in seen:
            continue
        seen.add(s)
        stack = [s]
        while stack:
            u = stack.pop()
            for v in out[u]:
                if v in seen:
                    return True
                seen.add(v)
                stack.append(v)
    return False


def has_cycle(n, edges):
    out = [[] for _ in range(n + 1)]
    for u, v in edges:
        out[u].append(v)
    state = [0] * (n + 1)
    looks = 0
    for s in range(1, n + 1):
        if state[s]:
            continue
        state[s] = 1
        frames = [(s, 0)]
        while frames:
            u, j = frames[-1]
            if j == len(out[u]):
                state[u] = 2
                frames.pop()
                continue
            frames[-1] = (u, j + 1)
            looks += 1
            v = out[u][j]
            if state[v] == 1:
                return True, looks
            if state[v] == 0:
                state[v] = 1
                frames.append((v, 0))
    return False, looks


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = tempting = cyclic = 0
for _ in range(300):
    n = 1 + rnd(7)
    edges = [(1 + rnd(n), 1 + rnd(n)) for _ in range(rnd(10))]
    truth = cycle_slow(n, edges)[0]
    cyclic += truth
    wrong += has_cycle(n, edges)[0] != truth
    tempting += seen_means_cycle(n, edges) != truth
print("300 random maps,", cyclic, "with a cycle: wrong on", wrong)
print("the tempting rule is wrong on", tempting)
n = 800
chain = [(i, i + 1) for i in range(1, n)]
print("a chain of", n, "jobs: search from each", cycle_slow(n, chain)[1],
      "visits, colours", has_cycle(n, chain)[1], "edge looks")
n = 100000
chain = [(i, i + 1) for i in range(1, n)]
found, looks = has_cycle(n, chain)
print("a chain of", n, "jobs: cycle", found, "after", looks,
      "edge looks, no recursion")
```

```text
300 random maps, 224 with a cycle: wrong on 0
the tempting rule is wrong on 31
a chain of 800 jobs: search from each 320400 visits, colours 799 edge looks
a chain of 100000 jobs: cycle False after 99999 edge looks, no recursion
```

<!-- slide -->

```javascript
function cycleSlow(n, edges) {
  // the reference: from every job, search for a way back to it
  const out = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of edges) out[u].push(v);
  let visits = 0;
  for (let s = 1; s <= n; s++) {
    const seen = new Set(), stack = [s];
    while (stack.length) {
      const u = stack.pop();
      visits++;
      for (const v of out[u]) {
        if (v === s) return [true, visits];
        if (!seen.has(v)) {
          seen.add(v);
          stack.push(v);
        }
      }
    }
  }
  return [false, visits];
}

function seenMeansCycle(n, edges) {
  // the tempting rule
  const out = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of edges) out[u].push(v);
  const seen = new Set();
  for (let s = 1; s <= n; s++) {
    if (seen.has(s)) continue;
    seen.add(s);
    const stack = [s];
    while (stack.length) {
      const u = stack.pop();
      for (const v of out[u]) {
        if (seen.has(v)) return true;
        seen.add(v);
        stack.push(v);
      }
    }
  }
  return false;
}

function hasCycle(n, edges) {
  const out = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of edges) out[u].push(v);
  const state = Array(n + 1).fill(0);
  let looks = 0;
  for (let s = 1; s <= n; s++) {
    if (state[s]) continue;
    state[s] = 1;
    const frames = [[s, 0]];
    while (frames.length) {
      const top = frames[frames.length - 1];
      const [u, j] = top;
      if (j === out[u].length) {
        state[u] = 2;
        frames.pop();
        continue;
      }
      top[1]++;
      looks++;
      const v = out[u][j];
      if (state[v] === 1) return [true, looks];
      if (state[v] === 0) {
        state[v] = 1;
        frames.push([v, 0]);
      }
    }
  }
  return [false, looks];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrong = 0, tempting = 0, cyclic = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(7);
  const edges = [];
  const count = rnd(10);
  for (let k = 0; k < count; k++) edges.push([1 + rnd(n), 1 + rnd(n)]);
  const truth = cycleSlow(n, edges)[0];
  if (truth) cyclic++;
  if (hasCycle(n, edges)[0] !== truth) wrong++;
  if (seenMeansCycle(n, edges) !== truth) tempting++;
}
console.log("300 random maps,", cyclic, "with a cycle: wrong on", wrong);
console.log("the tempting rule is wrong on", tempting);
let n = 800;
let chain = [];
for (let i = 1; i < n; i++) chain.push([i, i + 1]);
console.log("a chain of", n, "jobs: search from each",
  cycleSlow(n, chain)[1], "visits, colours", hasCycle(n, chain)[1],
  "edge looks");
n = 100000;
chain = [];
for (let i = 1; i < n; i++) chain.push([i, i + 1]);
const [found, looks] = hasCycle(n, chain);
console.log("a chain of", n, "jobs: cycle", found ? "True" : "False",
  "after", looks, "edge looks, no recursion");
```

```text
300 random maps, 224 with a cycle: wrong on 0
the tempting rule is wrong on 31
a chain of 800 jobs: search from each 320400 visits, colours 799 edge looks
a chain of 100000 jobs: cycle False after 99999 edge looks, no recursion
```

````

> [!pitfall] A directed graph and an undirected one need different rules. In an undirected graph every road can be walked back, so the road you arrived by must be ignored, and a repeat visit then does mean a loop. [Graphs 2](../08-graphs-2/README.md) teaches that case.

[Solve Cycle in Directed Graph](/practice/code/cycle-in-directed-graph/). The pairs are `[u, v]`, meaning u before v, and a pair `[u, u]` is a loop.

## Topological order · Put every job after the jobs it waits for

A **topological order** lists every vertex so that each arrow points forward: for every road *u → v*, *u* comes before *v*. It exists exactly when there is no loop. The question here is the one a build tool answers: in what order do I run the jobs?

### By hand

On the six jobs (2 → 1, 3 → 5, 5 → 1, 3 → 4, 6 → 4) write an order that respects every road. If you may choose between several jobs, always take the one with the smallest label.

<details><summary>Answer</summary>

`2 3 5 1 6 4`. The jobs that wait for nothing are 2, 3 and 6; take 2. Job 1 still waits for 5. The free jobs are now 3 and 6; take 3, which frees 5. The free jobs are 5 and 6; take 5, which frees 1. The free jobs are 1 and 6; take 1, then 6, which frees 4, then 4.

</details>

### Step 1 · Scan every road to find the jobs that are blocked

Each round, read all the roads to find the jobs that still have an unplaced job in front of them, and place the smallest job that is not blocked. If no job is free, the rest are stuck in a loop.

````carousel

```python
def order_slow(n, edges):
    # every round, scan all roads to find the jobs that are still blocked
    placed, order, reads = set(), [], 0
    for _ in range(n):
        blocked = set()
        for u, v in edges:
            reads += 1
            if u not in placed:
                blocked.add(v)
        free = [v for v in range(1, n + 1)
                if v not in placed and v not in blocked]
        if not free:
            return None, reads
        placed.add(free[0])
        order.append(free[0])
    return order, reads


jobs = [(2, 1), (3, 5), (5, 1), (3, 4), (6, 4)]
order, reads = order_slow(6, jobs)
print(*order)
print("road reads", reads)
print("with 1 -> 3:", order_slow(6, jobs + [(1, 3)])[0])
for n in (100, 400, 800):
    chain = [(i, i + 1) for i in range(1, n)]
    print("a chain of", n, "jobs:", order_slow(n, chain)[1], "road reads")
n = 100000
print(n, "jobs in a chain would need", n * (n - 1), "road reads")
```

```text
2 3 5 1 6 4
road reads 30
with 1 -> 3: None
a chain of 100 jobs: 9900 road reads
a chain of 400 jobs: 159600 road reads
a chain of 800 jobs: 639200 road reads
100000 jobs in a chain would need 9999900000 road reads
```

<!-- slide -->

```javascript
function orderSlow(n, edges) {
  // every round, scan all roads to find the jobs that are still blocked
  const placed = new Set(), order = [];
  let reads = 0;
  for (let round = 0; round < n; round++) {
    const blocked = new Set();
    for (const [u, v] of edges) {
      reads++;
      if (!placed.has(u)) blocked.add(v);
    }
    let pick = -1;
    for (let v = 1; v <= n; v++) {
      if (!placed.has(v) && !blocked.has(v)) {
        pick = v;
        break;
      }
    }
    if (pick < 0) return [null, reads];
    placed.add(pick);
    order.push(pick);
  }
  return [order, reads];
}

const jobs = [[2, 1], [3, 5], [5, 1], [3, 4], [6, 4]];
const [order, reads] = orderSlow(6, jobs);
console.log(...order);
console.log("road reads", reads);
const stuck = orderSlow(6, jobs.concat([[1, 3]]))[0];
console.log("with 1 -> 3:", stuck === null ? "None" : stuck);
for (const n of [100, 400, 800]) {
  const chain = [];
  for (let i = 1; i < n; i++) chain.push([i, i + 1]);
  console.log("a chain of", n, "jobs:", orderSlow(n, chain)[1],
    "road reads");
}
const n = 100000;
console.log(n, "jobs in a chain would need", n * (n - 1), "road reads");
```

```text
2 3 5 1 6 4
road reads 30
with 1 -> 3: None
a chain of 100 jobs: 9900 road reads
a chain of 400 jobs: 159600 road reads
a chain of 800 jobs: 639200 road reads
100000 jobs in a chain would need 9999900000 road reads
```

````

Six jobs cost 30 road reads, which is 6 rounds of 5 roads. A chain of 800 jobs costs 639,200, and a chain of 100,000 would cost 9,999,900,000. With the extra road 1 → 3 the function reports `None`: after placing 2 and 6, every job left has a job in front of it.

### Step 2 · Count what each job waits for (Kahn's algorithm)

Rescanning every road every round is wasted: placing a job changes the situation only for the jobs *it* points to. So keep, for every job, **the number of unplaced jobs in front of it**. A job whose count is zero is free. Placing a job subtracts one from the count of each job it points to, and a count that reaches zero puts that job among the free ones. Every road is read exactly once, when its first job is placed: 5 reads instead of 30.

A first-in, first-out queue of free jobs is the simplest place to keep them.

<!-- play: topo-ready -->

````carousel

```python
from collections import deque


def kahn_queue(n, edges):
    out = [[] for _ in range(n + 1)]
    indeg = [0] * (n + 1)
    for u, v in edges:
        out[u].append(v)
        indeg[v] += 1
    # jobs with nothing in front of them are ready now
    ready = deque(v for v in range(1, n + 1) if indeg[v] == 0)
    order, reads = [], 0
    while ready:
        u = ready.popleft()
        order.append(u)
        for v in out[u]:
            reads += 1
            indeg[v] -= 1
            if indeg[v] == 0:
                ready.append(v)
    return order, reads


jobs = [(2, 1), (3, 5), (5, 1), (3, 4), (6, 4)]
order, reads = kahn_queue(6, jobs)
print(*order)
print("road reads", reads)
```

```text
2 3 6 5 4 1
road reads 5
```

<!-- slide -->

```javascript
function kahnQueue(n, edges) {
  const out = Array.from({ length: n + 1 }, () => []);
  const indeg = Array(n + 1).fill(0);
  for (const [u, v] of edges) {
    out[u].push(v);
    indeg[v]++;
  }
  // jobs with nothing in front of them are ready now
  const ready = [];
  for (let v = 1; v <= n; v++) if (indeg[v] === 0) ready.push(v);
  const order = [];
  let reads = 0;
  for (let head = 0; head < ready.length; head++) {
    const u = ready[head];
    order.push(u);
    for (const v of out[u]) {
      reads++;
      indeg[v]--;
      if (indeg[v] === 0) ready.push(v);
    }
  }
  return [order, reads];
}

const jobs = [[2, 1], [3, 5], [5, 1], [3, 4], [6, 4]];
const [order, reads] = kahnQueue(6, jobs);
console.log(...order);
console.log("road reads", reads);
```

```text
2 3 6 5 4 1
road reads 5
```

````

The order is valid, but it is not the smallest: job 6 was free from the start, so the queue serves it before 5, which only became free later. The queue serves the oldest free job, not the smallest.

### Step 3 · Hand out the smallest free job

The smallest free job is the question a heap answers: a min-heap of free jobs returns the smallest one each time. Everything else is as before. Each job is pushed once and popped once, and each road is read once, so the time is O(E + V log V).

````carousel

```python
import heapq


# Step 3, the finished version
def smallest_order(n, edges):
    out = [[] for _ in range(n + 1)]
    indeg = [0] * (n + 1)
    for u, v in edges:
        out[u].append(v)
        indeg[v] += 1
    # a min-heap hands back the smallest ready job each time
    ready = [v for v in range(1, n + 1) if indeg[v] == 0]
    heapq.heapify(ready)
    order = []
    while ready:
        u = heapq.heappop(ready)
        order.append(u)
        for v in out[u]:
            indeg[v] -= 1
            if indeg[v] == 0:
                heapq.heappush(ready, v)
    return order


jobs = [(2, 1), (3, 5), (5, 1), (3, 4), (6, 4)]
print(*smallest_order(6, jobs))
```

```text
2 3 5 1 6 4
```

<!-- slide -->

```javascript
// Step 3, the finished version
class Heap {
  constructor(first = (p, q) => p < q) {
    this.a = [];
    this.first = first;
  }

  get size() { return this.a.length; }

  push(v) {
    const a = this.a;
    a.push(v);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.first(a[i], a[p])) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }

  pop() {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        let m = i;
        const l = 2 * i + 1;
        if (l < a.length && this.first(a[l], a[m])) m = l;
        if (l + 1 < a.length && this.first(a[l + 1], a[m])) m = l + 1;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
}

function smallestOrder(n, edges) {
  const out = Array.from({ length: n + 1 }, () => []);
  const indeg = Array(n + 1).fill(0);
  for (const [u, v] of edges) {
    out[u].push(v);
    indeg[v]++;
  }
  // a min-heap hands back the smallest ready job each time
  const ready = new Heap();
  for (let v = 1; v <= n; v++) if (indeg[v] === 0) ready.push(v);
  const order = [];
  while (ready.size) {
    const u = ready.pop();
    order.push(u);
    for (const v of out[u]) {
      indeg[v]--;
      if (indeg[v] === 0) ready.push(v);
    }
  }
  return order;
}

const jobs = [[2, 1], [3, 5], [5, 1], [3, 4], [6, 4]];
console.log(...smallestOrder(6, jobs));
```

```text
2 3 5 1 6 4
```

````

The result is exactly the order worked out by hand and by the slow way: `2 3 5 1 6 4`. The JavaScript `Heap` class is the one from [Heaps 1](../../06-advanced-dsa-3/09-heaps-1/README.md): a function says which of two items comes first.

### Another way · Reverse the finishing order of a DFS

A job *finishes* in a depth-first search only after every job that comes after it has finished. So the jobs listed by finishing time, last finished first, put every job before the jobs that depend on it. This needs the DFS from [Graphs 1](../07-graphs-1/README.md) and one `reverse`, and it gives a valid order, not the smallest.

````carousel

```python
def dfs_order(n, edges):
    out = [[] for _ in range(n + 1)]
    for u, v in edges:
        out[u].append(v)
    seen = [False] * (n + 1)
    finished = []
    for s in range(1, n + 1):
        if seen[s]:
            continue
        seen[s] = True
        frames = [(s, 0)]
        while frames:
            u, j = frames[-1]
            if j == len(out[u]):
                # every job that must come after u is already finished
                finished.append(u)
                frames.pop()
                continue
            frames[-1] = (u, j + 1)
            v = out[u][j]
            if not seen[v]:
                seen[v] = True
                frames.append((v, 0))
    return finished[::-1]


jobs = [(2, 1), (3, 5), (5, 1), (3, 4), (6, 4)]
print(*dfs_order(6, jobs))
```

```text
6 3 4 5 2 1
```

<!-- slide -->

```javascript
function dfsOrder(n, edges) {
  const out = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of edges) out[u].push(v);
  const seen = Array(n + 1).fill(false);
  const finished = [];
  for (let s = 1; s <= n; s++) {
    if (seen[s]) continue;
    seen[s] = true;
    const frames = [[s, 0]];
    while (frames.length) {
      const top = frames[frames.length - 1];
      const [u, j] = top;
      if (j === out[u].length) {
        // every job that must come after u is already finished
        finished.push(u);
        frames.pop();
        continue;
      }
      top[1]++;
      const v = out[u][j];
      if (!seen[v]) {
        seen[v] = true;
        frames.push([v, 0]);
      }
    }
  }
  return finished.reverse();
}

const jobs = [[2, 1], [3, 5], [5, 1], [3, 4], [6, 4]];
console.log(...dfsOrder(6, jobs));
```

```text
6 3 4 5 2 1
```

````

`6 3 4 5 2 1` respects every road, as the check below confirms, and it is quite different from `2 3 5 1 6 4`. Run on a map with a loop, this method still returns a list, and the list is not a valid order, so it must be paired with the colours of the previous section when the map may have loops.

The check compares the heap with the slow way on 300 random acyclic maps, checks that the queue order and the DFS order never break a road, and counts how often the queue order is not the smallest.

````carousel

```python
import heapq
from collections import deque


def order_slow(n, edges):
    # the reference: every round, scan all roads for blocked jobs
    placed, order = set(), []
    for _ in range(n):
        blocked = {v for u, v in edges if u not in placed}
        free = [v for v in range(1, n + 1)
                if v not in placed and v not in blocked]
        placed.add(free[0])
        order.append(free[0])
    return order


def graph(n, edges):
    out = [[] for _ in range(n + 1)]
    indeg = [0] * (n + 1)
    for u, v in edges:
        out[u].append(v)
        indeg[v] += 1
    return out, indeg


def kahn_queue(n, edges):
    out, indeg = graph(n, edges)
    ready = deque(v for v in range(1, n + 1) if indeg[v] == 0)
    order = []
    while ready:
        u = ready.popleft()
        order.append(u)
        for v in out[u]:
            indeg[v] -= 1
            if indeg[v] == 0:
                ready.append(v)
    return order


def smallest_order(n, edges):
    out, indeg = graph(n, edges)
    ready = [v for v in range(1, n + 1) if indeg[v] == 0]
    heapq.heapify(ready)
    order, reads = [], 0
    while ready:
        u = heapq.heappop(ready)
        order.append(u)
        for v in out[u]:
            reads += 1
            indeg[v] -= 1
            if indeg[v] == 0:
                heapq.heappush(ready, v)
    return order, reads


def dfs_order(n, edges):
    out, _ = graph(n, edges)
    seen = [False] * (n + 1)
    finished = []
    for s in range(1, n + 1):
        if seen[s]:
            continue
        seen[s] = True
        frames = [(s, 0)]
        while frames:
            u, j = frames[-1]
            if j == len(out[u]):
                finished.append(u)
                frames.pop()
                continue
            frames[-1] = (u, j + 1)
            if not seen[out[u][j]]:
                seen[out[u][j]] = True
                frames.append((out[u][j], 0))
    return finished[::-1]


def valid(n, edges, order):
    where = {v: i for i, v in enumerate(order)}
    return len(order) == n and all(where[u] < where[v] for u, v in edges)


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = bad_queue = bad_dfs = queue_differs = 0
for _ in range(300):
    n = 1 + rnd(7)
    labels = list(range(1, n + 1))
    for i in range(n - 1, 0, -1):
        j = rnd(i + 1)
        labels[i], labels[j] = labels[j], labels[i]
    edges = []
    for _ in range(rnd(10) if n > 1 else 0):
        a = rnd(n - 1)
        b = a + 1 + rnd(n - 1 - a)
        edges.append((labels[a], labels[b]))
    best = order_slow(n, edges)
    wrong += smallest_order(n, edges)[0] != best
    queue = kahn_queue(n, edges)
    bad_queue += not valid(n, edges, queue)
    bad_dfs += not valid(n, edges, dfs_order(n, edges))
    queue_differs += queue != best
print("300 random DAGs: smallest order wrong on", wrong)
print("queue order breaks a road on", bad_queue, "; DFS order on", bad_dfs)
print("queue order is not the smallest on", queue_differs)
n = 100000
chain = [(i, i + 1) for i in range(1, n)]
order, reads = smallest_order(n, chain)
print("a chain of", n, "jobs:", len(order), "placed after", reads,
      "road reads")
```

```text
300 random DAGs: smallest order wrong on 0
queue order breaks a road on 0 ; DFS order on 0
queue order is not the smallest on 88
a chain of 100000 jobs: 100000 placed after 99999 road reads
```

<!-- slide -->

```javascript
function orderSlow(n, edges) {
  // the reference: every round, scan all roads for blocked jobs
  const placed = new Set(), order = [];
  for (let round = 0; round < n; round++) {
    const blocked = new Set();
    for (const [u, v] of edges) if (!placed.has(u)) blocked.add(v);
    let pick = -1;
    for (let v = 1; v <= n; v++) {
      if (!placed.has(v) && !blocked.has(v)) {
        pick = v;
        break;
      }
    }
    placed.add(pick);
    order.push(pick);
  }
  return order;
}

class Heap {
  constructor(first = (p, q) => p < q) {
    this.a = [];
    this.first = first;
  }

  get size() { return this.a.length; }

  push(v) {
    const a = this.a;
    a.push(v);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.first(a[i], a[p])) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }

  pop() {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        let m = i;
        const l = 2 * i + 1;
        if (l < a.length && this.first(a[l], a[m])) m = l;
        if (l + 1 < a.length && this.first(a[l + 1], a[m])) m = l + 1;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
}

function graph(n, edges) {
  const out = Array.from({ length: n + 1 }, () => []);
  const indeg = Array(n + 1).fill(0);
  for (const [u, v] of edges) {
    out[u].push(v);
    indeg[v]++;
  }
  return [out, indeg];
}

function kahnQueue(n, edges) {
  const [out, indeg] = graph(n, edges);
  const ready = [];
  for (let v = 1; v <= n; v++) if (indeg[v] === 0) ready.push(v);
  const order = [];
  for (let head = 0; head < ready.length; head++) {
    const u = ready[head];
    order.push(u);
    for (const v of out[u]) {
      indeg[v]--;
      if (indeg[v] === 0) ready.push(v);
    }
  }
  return order;
}

function smallestOrder(n, edges) {
  const [out, indeg] = graph(n, edges);
  const ready = new Heap();
  for (let v = 1; v <= n; v++) if (indeg[v] === 0) ready.push(v);
  const order = [];
  let reads = 0;
  while (ready.size) {
    const u = ready.pop();
    order.push(u);
    for (const v of out[u]) {
      reads++;
      indeg[v]--;
      if (indeg[v] === 0) ready.push(v);
    }
  }
  return [order, reads];
}

function dfsOrder(n, edges) {
  const [out] = graph(n, edges);
  const seen = Array(n + 1).fill(false);
  const finished = [];
  for (let s = 1; s <= n; s++) {
    if (seen[s]) continue;
    seen[s] = true;
    const frames = [[s, 0]];
    while (frames.length) {
      const top = frames[frames.length - 1];
      const [u, j] = top;
      if (j === out[u].length) {
        finished.push(u);
        frames.pop();
        continue;
      }
      top[1]++;
      const v = out[u][j];
      if (!seen[v]) {
        seen[v] = true;
        frames.push([v, 0]);
      }
    }
  }
  return finished.reverse();
}

function valid(n, edges, order) {
  const where = new Map(order.map((v, i) => [v, i]));
  return order.length === n &&
    edges.every(([u, v]) => where.get(u) < where.get(v));
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrong = 0, badQueue = 0, badDfs = 0, queueDiffers = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(7);
  const labels = [];
  for (let v = 1; v <= n; v++) labels.push(v);
  for (let i = n - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [labels[i], labels[j]] = [labels[j], labels[i]];
  }
  const edges = [];
  const count = n > 1 ? rnd(10) : 0;
  for (let k = 0; k < count; k++) {
    const a = rnd(n - 1);
    const b = a + 1 + rnd(n - 1 - a);
    edges.push([labels[a], labels[b]]);
  }
  const best = orderSlow(n, edges);
  if (smallestOrder(n, edges)[0].join() !== best.join()) wrong++;
  const queue = kahnQueue(n, edges);
  if (!valid(n, edges, queue)) badQueue++;
  if (!valid(n, edges, dfsOrder(n, edges))) badDfs++;
  if (queue.join() !== best.join()) queueDiffers++;
}
console.log("300 random DAGs: smallest order wrong on", wrong);
console.log("queue order breaks a road on", badQueue, "; DFS order on",
  badDfs);
console.log("queue order is not the smallest on", queueDiffers);
const n = 100000;
const chain = [];
for (let i = 1; i < n; i++) chain.push([i, i + 1]);
const [order, reads] = smallestOrder(n, chain);
console.log("a chain of", n, "jobs:", order.length, "placed after", reads,
  "road reads");
```

```text
300 random DAGs: smallest order wrong on 0
queue order breaks a road on 0 ; DFS order on 0
queue order is not the smallest on 88
a chain of 100000 jobs: 100000 placed after 99999 road reads
```

````

| Method | Free jobs kept in | Order it gives | Time |
|---|---|---|---|
| Rescan the roads | none | smallest (it is the slow way's rule) | O(V · E) |
| Kahn with a queue | first in, first out | a valid order | O(V + E) |
| Kahn with a heap | smallest first | the smallest order | O(E + V log V) |
| DFS finishing, reversed | the call stack | a valid order | O(V + E) |

[Solve Topological Sort](/practice/code/topological-sort/). The statement promises the map has no loop and asks for the smallest order.

## Course schedule · Can everything be finished?

A list of pairs `[course, first]` says that `first` must be taken before `course`. Can a student take all the courses?

### By hand

Courses 1 to 6, with the pairs `[1, 2]`, `[5, 3]`, `[1, 5]`, `[4, 3]` and `[4, 6]`. Can all six be taken? Now add the pair `[3, 1]`.

<details><summary>Answer</summary>

Yes: it is the six jobs from before, read the other way round (the pair `[1, 2]` is the road 2 → 1). With `[3, 1]`, course 3 needs 1, 1 needs 5, and 5 needs 3: a loop, so no.

</details>

### Step 1 · Try every order

There are 720 orders of six courses. Try them all and ask whether any respects every pair.

````carousel

```python
from itertools import permutations


def finish_slow(n, prerequisites):
    # try every order of the courses until one respects every pair
    tried = valid = 0
    for order in permutations(range(1, n + 1)):
        tried += 1
        where = {c: i for i, c in enumerate(order)}
        if all(where[first] < where[course]
               for course, first in prerequisites):
            valid += 1
    return valid, tried


# [course, first]: take `first` before `course`
pairs = [[1, 2], [5, 3], [1, 5], [4, 3], [4, 6]]
print("six courses: valid orders, orders tried", finish_slow(6, pairs))
print("plus [3, 1]:", finish_slow(6, pairs + [[3, 1]]))
f = 1
for n in range(1, 16):
    f *= n
print("15 courses would need", f, "orders")
```

```text
six courses: valid orders, orders tried (40, 720)
plus [3, 1]: (0, 720)
15 courses would need 1307674368000 orders
```

<!-- slide -->

```javascript
function finishSlow(n, prerequisites) {
  // try every order of the courses until one respects every pair
  let tried = 0, valid = 0;
  const order = [], used = Array(n + 1).fill(false);
  function place() {
    if (order.length === n) {
      tried++;
      const where = [];
      order.forEach((c, i) => { where[c] = i; });
      if (prerequisites.every(([course, first]) =>
        where[first] < where[course])) valid++;
      return;
    }
    for (let c = 1; c <= n; c++) {
      if (used[c]) continue;
      used[c] = true;
      order.push(c);
      place();
      order.pop();
      used[c] = false;
    }
  }
  place();
  return [valid, tried];
}

// [course, first]: take `first` before `course`
const pairs = [[1, 2], [5, 3], [1, 5], [4, 3], [4, 6]];
const fmt = (r) => "(" + r[0] + ", " + r[1] + ")";
console.log("six courses: valid orders, orders tried",
  fmt(finishSlow(6, pairs)));
console.log("plus [3, 1]:", fmt(finishSlow(6, pairs.concat([[3, 1]]))));
let f = 1;
for (let n = 1; n <= 15; n++) f *= n;
console.log("15 courses would need", f, "orders");
```

```text
six courses: valid orders, orders tried (40, 720)
plus [3, 1]: (0, 720)
15 courses would need 1307674368000 orders
```

````

Of the 720 orders, 40 are valid, and after adding `[3, 1]` none of the 720 is. Fifteen courses would already need 1,307,674,368,000 orders.

### Step 2 · Count the courses that can be taken

The question is not asking for the order, only for whether one exists, and an order exists exactly when there is no loop. Kahn's algorithm from the previous section already finds out: place the courses that wait for nothing, and count how many were placed. If all *n* were placed, an order exists. If fewer were, the courses never placed are the loop and everything that waits for it. The one trap is the direction: the pair is `[course, first]`, so the road runs from `first` to `course`.

````carousel

```python
from collections import deque


# Step 2, the finished version
def courses_taken(n, prerequisites):
    out = [[] for _ in range(n + 1)]
    waiting = [0] * (n + 1)
    for course, first in prerequisites:
        out[first].append(course)
        waiting[course] += 1
    ready = deque(c for c in range(1, n + 1) if waiting[c] == 0)
    taken = 0
    while ready:
        c = ready.popleft()
        taken += 1
        for d in out[c]:
            waiting[d] -= 1
            if waiting[d] == 0:
                ready.append(d)
    return taken


def can_finish(n, prerequisites):
    return courses_taken(n, prerequisites) == n


pairs = [[1, 2], [5, 3], [1, 5], [4, 3], [4, 6]]
print("six courses:", courses_taken(6, pairs), "taken,",
      can_finish(6, pairs))
more = pairs + [[3, 1]]
print("plus [3, 1]:", courses_taken(6, more), "taken,",
      can_finish(6, more))
```

```text
six courses: 6 taken, True
plus [3, 1]: 2 taken, False
```

<!-- slide -->

```javascript
// Step 2, the finished version
function coursesTaken(n, prerequisites) {
  const out = Array.from({ length: n + 1 }, () => []);
  const waiting = Array(n + 1).fill(0);
  for (const [course, first] of prerequisites) {
    out[first].push(course);
    waiting[course]++;
  }
  const ready = [];
  for (let c = 1; c <= n; c++) if (waiting[c] === 0) ready.push(c);
  let taken = 0;
  for (let head = 0; head < ready.length; head++) {
    const c = ready[head];
    taken++;
    for (const d of out[c]) {
      waiting[d]--;
      if (waiting[d] === 0) ready.push(d);
    }
  }
  return taken;
}

function canFinish(n, prerequisites) {
  return coursesTaken(n, prerequisites) === n;
}

const py = (b) => (b ? "True" : "False");
const pairs = [[1, 2], [5, 3], [1, 5], [4, 3], [4, 6]];
console.log("six courses:", coursesTaken(6, pairs), "taken,",
  py(canFinish(6, pairs)));
const more = pairs.concat([[3, 1]]);
console.log("plus [3, 1]:", coursesTaken(6, more), "taken,",
  py(canFinish(6, more)));
```

```text
six courses: 6 taken, True
plus [3, 1]: 2 taken, False
```

````

With `[3, 1]`, only 2 of the 6 are taken: courses 2 and 6 wait for nothing, and the other four are on the loop or behind it.

The check compares the counter with the slow way on 300 random lists, compares it with the colour search of the first section, and runs a chain of 100,000 courses.

````carousel

```python
from collections import deque
from itertools import permutations


def finish_slow(n, prerequisites):
    # the reference: is there any order that respects every pair?
    for order in permutations(range(1, n + 1)):
        where = {c: i for i, c in enumerate(order)}
        if all(where[first] < where[course]
               for course, first in prerequisites):
            return True
    return False


def can_finish(n, prerequisites):
    out = [[] for _ in range(n + 1)]
    waiting = [0] * (n + 1)
    for course, first in prerequisites:
        out[first].append(course)
        waiting[course] += 1
    ready = deque(c for c in range(1, n + 1) if waiting[c] == 0)
    taken = looks = 0
    while ready:
        c = ready.popleft()
        taken += 1
        for d in out[c]:
            looks += 1
            waiting[d] -= 1
            if waiting[d] == 0:
                ready.append(d)
    return taken == n, looks


def has_cycle(n, edges):
    # the colours of the cycle section, on the roads first -> course
    out = [[] for _ in range(n + 1)]
    for u, v in edges:
        out[u].append(v)
    state = [0] * (n + 1)
    for s in range(1, n + 1):
        if state[s]:
            continue
        state[s] = 1
        frames = [(s, 0)]
        while frames:
            u, j = frames[-1]
            if j == len(out[u]):
                state[u] = 2
                frames.pop()
                continue
            frames[-1] = (u, j + 1)
            v = out[u][j]
            if state[v] == 1:
                return True
            if state[v] == 0:
                state[v] = 1
                frames.append((v, 0))
    return False


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = disagree = possible = 0
for _ in range(300):
    n = 1 + rnd(5)
    pairs = [[1 + rnd(n), 1 + rnd(n)] for _ in range(rnd(8))]
    truth = finish_slow(n, pairs)
    possible += truth
    wrong += can_finish(n, pairs)[0] != truth
    roads = [(first, course) for course, first in pairs]
    disagree += has_cycle(n, roads) == can_finish(n, pairs)[0]
print("300 random lists,", possible, "possible: wrong on", wrong)
print("colours and counting disagree on", disagree)
n = 100000
chain = [[i + 1, i] for i in range(1, n)]
ok, looks = can_finish(n, chain)
print("a chain of", n, "courses:", ok, "after", looks, "looks")
```

```text
300 random lists, 86 possible: wrong on 0
colours and counting disagree on 0
a chain of 100000 courses: True after 99999 looks
```

<!-- slide -->

```javascript
function finishSlow(n, prerequisites) {
  // the reference: is there any order that respects every pair?
  const order = [], used = Array(n + 1).fill(false);
  function place() {
    if (order.length === n) {
      const where = [];
      order.forEach((c, i) => { where[c] = i; });
      return prerequisites.every(([course, first]) =>
        where[first] < where[course]);
    }
    for (let c = 1; c <= n; c++) {
      if (used[c]) continue;
      used[c] = true;
      order.push(c);
      const ok = place();
      order.pop();
      used[c] = false;
      if (ok) return true;
    }
    return false;
  }
  return place();
}

function canFinish(n, prerequisites) {
  const out = Array.from({ length: n + 1 }, () => []);
  const waiting = Array(n + 1).fill(0);
  for (const [course, first] of prerequisites) {
    out[first].push(course);
    waiting[course]++;
  }
  const ready = [];
  for (let c = 1; c <= n; c++) if (waiting[c] === 0) ready.push(c);
  let taken = 0, looks = 0;
  for (let head = 0; head < ready.length; head++) {
    const c = ready[head];
    taken++;
    for (const d of out[c]) {
      looks++;
      waiting[d]--;
      if (waiting[d] === 0) ready.push(d);
    }
  }
  return [taken === n, looks];
}

function hasCycle(n, edges) {
  // the colours of the cycle section, on the roads first -> course
  const out = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of edges) out[u].push(v);
  const state = Array(n + 1).fill(0);
  for (let s = 1; s <= n; s++) {
    if (state[s]) continue;
    state[s] = 1;
    const frames = [[s, 0]];
    while (frames.length) {
      const top = frames[frames.length - 1];
      const [u, j] = top;
      if (j === out[u].length) {
        state[u] = 2;
        frames.pop();
        continue;
      }
      top[1]++;
      const v = out[u][j];
      if (state[v] === 1) return true;
      if (state[v] === 0) {
        state[v] = 1;
        frames.push([v, 0]);
      }
    }
  }
  return false;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrong = 0, disagree = 0, possible = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(5);
  const pairs = [];
  const count = rnd(8);
  for (let k = 0; k < count; k++) pairs.push([1 + rnd(n), 1 + rnd(n)]);
  const truth = finishSlow(n, pairs);
  if (truth) possible++;
  if (canFinish(n, pairs)[0] !== truth) wrong++;
  const roads = pairs.map(([course, first]) => [first, course]);
  if (hasCycle(n, roads) === canFinish(n, pairs)[0]) disagree++;
}
console.log("300 random lists,", possible, "possible: wrong on", wrong);
console.log("colours and counting disagree on", disagree);
const n = 100000;
const chain = [];
for (let i = 1; i < n; i++) chain.push([i + 1, i]);
const [ok, looks] = canFinish(n, chain);
console.log("a chain of", n, "courses:", ok ? "True" : "False", "after",
  looks, "looks");
```

```text
300 random lists, 86 possible: wrong on 0
colours and counting disagree on 0
a chain of 100000 courses: True after 99999 looks
```

````

[Solve Possibility of Finishing](/practice/code/possibility-of-finishing/). Courses are numbered from 1, and each pair is `[course, first]`. The site also has [Course Schedule](/practice/code/course-schedule/), where the courses start at 0 and you return an order.

## Clone Graph · One map does two jobs

[Clone Graph](/practice/code/clone-graph/) has been on the site for a long time. Here is why it belongs with this lecture: copying a graph is a traversal that has to remember two things at once, and a single map does both.

### By hand

A square: 1 is joined to 2 and 4, 2 to 1 and 3, 3 to 2 and 4, and 4 to 3 and 1. You copy node 1, then its neighbour 2, then 3, then 4. The neighbours of 4 are 3 and 1. Do you make a new copy of 1?

<details><summary>Answer</summary>

No. Node 1 already has a copy. If you made another one, the copy would have two nodes called 1, and a graph with a cycle would be copied for ever. You need to know that 1 has been copied, and *which* node its copy is, so 4's copy can point at it.

</details>

### Step 1 · A list of pairs

Keep a list of *(original, copy)* pairs and search it from the front each time you meet a node.

````carousel

```python
class Node:
    def __init__(self, val):
        self.val = val
        self.neighbors = []


def build(adjacency):
    # adjacency[i] lists the values next to the node whose value is i + 1
    nodes = [Node(i + 1) for i in range(len(adjacency))]
    for node, values in zip(nodes, adjacency):
        node.neighbors = [nodes[v - 1] for v in values]
    return nodes


def clone_slow(start):
    pairs = []          # (original, copy), searched from the front
    looks = 0

    def find(node):
        nonlocal looks
        for original, copy in pairs:
            looks += 1
            if original is node:
                return copy
        return None

    first = Node(start.val)
    pairs.append((start, first))
    queue = [start]
    for node in queue:
        mine = find(node)
        for other in node.neighbors:
            twin = find(other)
            if twin is None:
                twin = Node(other.val)
                pairs.append((other, twin))
                queue.append(other)
            mine.neighbors.append(twin)
    return first, looks


def lists(start):
    seen, queue = {id(start)}, [start]
    for node in queue:
        for other in node.neighbors:
            if id(other) not in seen:
                seen.add(id(other))
                queue.append(other)
    return queue


square = build([[2, 4], [1, 3], [2, 4], [1, 3]])
copy, looks = clone_slow(square[0])
for node in sorted(lists(copy), key=lambda p: p.val):
    print(node.val, "->", *sorted(p.val for p in node.neighbors))
originals = {id(p) for p in square}
print("shares a node with the original:",
      any(id(p) in originals for p in lists(copy)))
print("looks", looks)
for n in (200, 400, 800):
    ring = build([[(i - 2) % n + 1, i % n + 1] for i in range(1, n + 1)])
    print("a ring of", n, "nodes:", clone_slow(ring[0])[1], "looks")
```

```text
1 -> 2 4
2 -> 1 3
3 -> 2 4
4 -> 1 3
shares a node with the original: False
looks 27
a ring of 200 nodes: 60101 looks
a ring of 400 nodes: 240201 looks
a ring of 800 nodes: 960401 looks
```

<!-- slide -->

```javascript
class Node {
  constructor(val) {
    this.val = val;
    this.neighbors = [];
  }
}

function build(adjacency) {
  // adjacency[i] lists the values next to the node whose value is i + 1
  const nodes = adjacency.map((_, i) => new Node(i + 1));
  adjacency.forEach((values, i) => {
    nodes[i].neighbors = values.map((v) => nodes[v - 1]);
  });
  return nodes;
}

function cloneSlow(start) {
  const pairs = [];          // [original, copy], searched from the front
  let looks = 0;
  function find(node) {
    for (const [original, copy] of pairs) {
      looks++;
      if (original === node) return copy;
    }
    return null;
  }
  const first = new Node(start.val);
  pairs.push([start, first]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const mine = find(queue[head]);
    for (const other of queue[head].neighbors) {
      let twin = find(other);
      if (twin === null) {
        twin = new Node(other.val);
        pairs.push([other, twin]);
        queue.push(other);
      }
      mine.neighbors.push(twin);
    }
  }
  return [first, looks];
}

function lists(start) {
  const seen = new Set([start]), queue = [start];
  for (const node of queue) {
    for (const other of node.neighbors) {
      if (!seen.has(other)) {
        seen.add(other);
        queue.push(other);
      }
    }
  }
  return queue;
}

const square = build([[2, 4], [1, 3], [2, 4], [1, 3]]);
const [copy, looks] = cloneSlow(square[0]);
for (const node of lists(copy).sort((p, q) => p.val - q.val)) {
  const next = node.neighbors.map((p) => p.val).sort((p, q) => p - q);
  console.log(node.val, "->", ...next);
}
const originals = new Set(square);
console.log("shares a node with the original:",
  lists(copy).some((p) => originals.has(p)) ? "True" : "False");
console.log("looks", looks);
for (const n of [200, 400, 800]) {
  const adjacency = [];
  for (let i = 1; i <= n; i++)
    adjacency.push([((i - 2 + n) % n) + 1, (i % n) + 1]);
  const ring = build(adjacency);
  console.log("a ring of", n, "nodes:", cloneSlow(ring[0])[1], "looks");
}
```

```text
1 -> 2 4
2 -> 1 3
3 -> 2 4
4 -> 1 3
shares a node with the original: False
looks 27
a ring of 200 nodes: 60101 looks
a ring of 400 nodes: 240201 looks
a ring of 800 nodes: 960401 looks
```

````

Four nodes cost 27 looks, and a ring of 800 nodes costs 960,401.

### Step 2 · A map from original to copy

Replace the list by a dictionary (a `Map` in JavaScript) keyed by the original node. It answers "have I copied this?" and "where is its copy?" in one lookup, so a node costs a lookup per road instead of a scan of the list. Put the copy into the map *before* looking at its neighbours, or a cycle brings you back to a node that has no copy yet.

````carousel

```python
from collections import deque


class Node:
    def __init__(self, val):
        self.val = val
        self.neighbors = []


def build(adjacency):
    nodes = [Node(i + 1) for i in range(len(adjacency))]
    for node, values in zip(nodes, adjacency):
        node.neighbors = [nodes[v - 1] for v in values]
    return nodes


# Step 2, the finished version
def clone_graph(node):
    if node is None:
        return None
    # original node -> its copy; it also tells us what we have met
    copies = {node: Node(node.val)}
    queue = deque([node])
    while queue:
        current = queue.popleft()
        for neighbor in current.neighbors:
            if neighbor not in copies:
                copies[neighbor] = Node(neighbor.val)
                queue.append(neighbor)
            copies[current].neighbors.append(copies[neighbor])
    return copies[node]


square = build([[2, 4], [1, 3], [2, 4], [1, 3]])
copy = clone_graph(square[0])
print(copy.val, "->", *sorted(p.val for p in copy.neighbors))
print("a new node:", copy is not square[0])
print("its neighbors are copies too:",
      all(p not in square for p in copy.neighbors))
print("none:", clone_graph(None))
```

```text
1 -> 2 4
a new node: True
its neighbors are copies too: True
none: None
```

<!-- slide -->

```javascript
class Node {
  constructor(val) {
    this.val = val;
    this.neighbors = [];
  }
}

function build(adjacency) {
  const nodes = adjacency.map((_, i) => new Node(i + 1));
  adjacency.forEach((values, i) => {
    nodes[i].neighbors = values.map((v) => nodes[v - 1]);
  });
  return nodes;
}

// Step 2, the finished version
function cloneGraph(node) {
  if (node === null) return null;
  // original node -> its copy; it also tells us what we have met
  const copies = new Map([[node, new Node(node.val)]]);
  const queue = [node];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    for (const neighbor of current.neighbors) {
      if (!copies.has(neighbor)) {
        copies.set(neighbor, new Node(neighbor.val));
        queue.push(neighbor);
      }
      copies.get(current).neighbors.push(copies.get(neighbor));
    }
  }
  return copies.get(node);
}

const square = build([[2, 4], [1, 3], [2, 4], [1, 3]]);
const copy = cloneGraph(square[0]);
console.log(copy.val, "->",
  ...copy.neighbors.map((p) => p.val).sort((p, q) => p - q));
console.log("a new node:", copy !== square[0] ? "True" : "False");
console.log("its neighbors are copies too:",
  copy.neighbors.every((p) => !square.includes(p)) ? "True" : "False");
console.log("none:", cloneGraph(null) === null ? "None" : "?");
```

```text
1 -> 2 4
a new node: True
its neighbors are copies too: True
none: None
```

````

The check clones 300 random graphs with both versions, confirms that the copy has the same shape, shares no node with the original and leaves the original unchanged, and shows the trap of a shallow copy.

````carousel

```python
from collections import deque


class Node:
    def __init__(self, val, neighbors=None):
        self.val = val
        self.neighbors = neighbors if neighbors is not None else []


def build(adjacency):
    nodes = [Node(i + 1) for i in range(len(adjacency))]
    for node, values in zip(nodes, adjacency):
        node.neighbors = [nodes[v - 1] for v in values]
    return nodes


def clone_slow(start):
    # the reference: a list of (original, copy) pairs, searched one by one
    pairs = []
    looks = 0

    def find(node):
        nonlocal looks
        for original, copy in pairs:
            looks += 1
            if original is node:
                return copy
        return None

    first = Node(start.val)
    pairs.append((start, first))
    queue = [start]
    for node in queue:
        mine = find(node)
        for other in node.neighbors:
            twin = find(other)
            if twin is None:
                twin = Node(other.val)
                pairs.append((other, twin))
                queue.append(other)
            mine.neighbors.append(twin)
    return first, looks


def clone_graph(node):
    copies = {node: Node(node.val)}
    queue = deque([node])
    looks = 0
    while queue:
        current = queue.popleft()
        for neighbor in current.neighbors:
            looks += 1
            if neighbor not in copies:
                copies[neighbor] = Node(neighbor.val)
                queue.append(neighbor)
            copies[current].neighbors.append(copies[neighbor])
    return copies[node], looks


def reach(start):
    seen, queue = {id(start)}, [start]
    for node in queue:
        for other in node.neighbors:
            if id(other) not in seen:
                seen.add(id(other))
                queue.append(other)
    return queue


def shape(start):
    return {p.val: sorted(q.val for q in p.neighbors) for p in reach(start)}


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = shared = 0
for _ in range(300):
    n = 1 + rnd(8)
    links = set()
    for _ in range(rnd(12)):
        a, b = 1 + rnd(n), 1 + rnd(n)
        links.add((min(a, b), max(a, b)))
    adjacency = [[] for _ in range(n)]
    for a, b in links:
        if a != b:
            adjacency[a - 1].append(b)
            adjacency[b - 1].append(a)
    nodes = build(adjacency)
    before = shape(nodes[0])
    ids = {id(p) for p in nodes}
    for copy in (clone_slow(nodes[0])[0], clone_graph(nodes[0])[0]):
        wrong += shape(copy) != before
        shared += any(id(p) in ids for p in reach(copy))
    wrong += shape(nodes[0]) != before
print("300 random graphs: wrong on", wrong, "; copies sharing a node",
      "with the original:", shared)
node = build([[2], [1]])[0]
shallow = Node(node.val, node.neighbors)
print("a shallow copy points at the original:",
      shallow.neighbors[0] is node.neighbors[0])
n = 800
ring = build([[(i - 2) % n + 1, i % n + 1] for i in range(1, n + 1)])
print("a ring of", n, "nodes: list of pairs", clone_slow(ring[0])[1],
      "looks, dictionary", clone_graph(ring[0])[1], "lookups")
```

```text
300 random graphs: wrong on 0 ; copies sharing a node with the original: 0
a shallow copy points at the original: True
a ring of 800 nodes: list of pairs 960401 looks, dictionary 1600 lookups
```

<!-- slide -->

```javascript
class Node {
  constructor(val, neighbors) {
    this.val = val;
    this.neighbors = neighbors === undefined ? [] : neighbors;
  }
}

function build(adjacency) {
  const nodes = adjacency.map((_, i) => new Node(i + 1));
  adjacency.forEach((values, i) => {
    nodes[i].neighbors = values.map((v) => nodes[v - 1]);
  });
  return nodes;
}

function cloneSlow(start) {
  // the reference: a list of [original, copy] pairs, searched one by one
  const pairs = [];
  let looks = 0;
  function find(node) {
    for (const [original, copy] of pairs) {
      looks++;
      if (original === node) return copy;
    }
    return null;
  }
  const first = new Node(start.val);
  pairs.push([start, first]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const mine = find(queue[head]);
    for (const other of queue[head].neighbors) {
      let twin = find(other);
      if (twin === null) {
        twin = new Node(other.val);
        pairs.push([other, twin]);
        queue.push(other);
      }
      mine.neighbors.push(twin);
    }
  }
  return [first, looks];
}

function cloneGraph(node) {
  const copies = new Map([[node, new Node(node.val)]]);
  const queue = [node];
  let looks = 0;
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    for (const neighbor of current.neighbors) {
      looks++;
      if (!copies.has(neighbor)) {
        copies.set(neighbor, new Node(neighbor.val));
        queue.push(neighbor);
      }
      copies.get(current).neighbors.push(copies.get(neighbor));
    }
  }
  return [copies.get(node), looks];
}

function reach(start) {
  const seen = new Set([start]), queue = [start];
  for (const node of queue) {
    for (const other of node.neighbors) {
      if (!seen.has(other)) {
        seen.add(other);
        queue.push(other);
      }
    }
  }
  return queue;
}

function shape(start) {
  return reach(start)
    .map((p) => p.val + ":" + p.neighbors.map((q) => q.val)
      .sort((a, b) => a - b).join("+"))
    .sort().join(" ");
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrong = 0, shared = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(8);
  const links = new Set();
  const count = rnd(12);
  for (let k = 0; k < count; k++) {
    const a = 1 + rnd(n), b = 1 + rnd(n);
    links.add(Math.min(a, b) + "," + Math.max(a, b));
  }
  const adjacency = Array.from({ length: n }, () => []);
  for (const link of links) {
    const [a, b] = link.split(",").map(Number);
    if (a !== b) {
      adjacency[a - 1].push(b);
      adjacency[b - 1].push(a);
    }
  }
  const nodes = build(adjacency);
  const before = shape(nodes[0]);
  const originals = new Set(nodes);
  for (const copy of [cloneSlow(nodes[0])[0], cloneGraph(nodes[0])[0]]) {
    if (shape(copy) !== before) wrong++;
    if (reach(copy).some((p) => originals.has(p))) shared++;
  }
  if (shape(nodes[0]) !== before) wrong++;
}
console.log("300 random graphs: wrong on", wrong, "; copies sharing a node",
  "with the original:", shared);
const node = build([[2], [1]])[0];
const shallow = new Node(node.val, node.neighbors);
console.log("a shallow copy points at the original:",
  shallow.neighbors[0] === node.neighbors[0] ? "True" : "False");
const n = 800;
const adjacency = [];
for (let i = 1; i <= n; i++)
  adjacency.push([((i - 2 + n) % n) + 1, (i % n) + 1]);
const ring = build(adjacency);
console.log("a ring of", n, "nodes: list of pairs", cloneSlow(ring[0])[1],
  "looks, dictionary", cloneGraph(ring[0])[1], "lookups");
```

```text
300 random graphs: wrong on 0 ; copies sharing a node with the original: 0
a shallow copy points at the original: True
a ring of 800 nodes: list of pairs 960401 looks, dictionary 1600 lookups
```

````

A ring of 800 nodes takes 1,600 lookups instead of 960,401. The total is O(V + E) time and O(V) space for the map.

[Solve Clone Graph](/practice/code/clone-graph/).

## Dijkstra · When roads cost different amounts

[Graphs 1](../07-graphs-1/README.md) ended on a warning: BFS minimises the *number* of roads, and a single road of 40 minutes can be worse than two of 10. Here every road has a travel time in minutes, and the question is the fastest time from one stop to every other.

![Seven roads with minutes: 1 to 2 takes 4, 1 to 3 takes 1, 3 to 2 takes 2, 2 to 4 takes 1, 3 to 4 takes 5, 4 to 5 takes 3 and 6 to 5 takes 1. The cheapest route to stop 2 goes through stop 3.](images/weights.svg)

*The teal roads are the fastest routes from stop 1. Stop 6 cannot be reached.*

### By hand

From stop 1, what is the fastest time to each of the stops 2, 3, 4 and 5? Is stop 6 reachable?

<details><summary>Answer</summary>

Stop 3 takes 1 minute. Stop 2 takes 3 (1 → 3 → 2), not 4 by the direct road. Stop 4 takes 4 (through 2). Stop 5 takes 7 (through 4). Stop 6 has a road leaving it, to 5, but no road arrives, so it cannot be reached: the distances for stops 1 to 6 are `0 3 1 4 7 -1`.

</details>

### Step 1 · Ask BFS

Take the search from [Graphs 1](../07-graphs-1/README.md) and add up minutes instead of counting hops: when a stop is first found, its distance is the distance of the stop that found it plus the road's minutes.

````carousel

```python
from collections import deque


def bfs_minutes(n, roads, source):
    # the Graphs 1 search, adding up minutes instead of counting hops
    out = [[] for _ in range(n + 1)]
    for u, v, w in roads:
        out[u].append((v, w))
    dist = [-1] * (n + 1)
    dist[source] = 0
    queue = deque([source])
    while queue:
        u = queue.popleft()
        for v, w in out[u]:
            if dist[v] == -1:
                dist[v] = dist[u] + w
                queue.append(v)
    return dist[1:]


# (from, to, minutes)
roads = [(1, 2, 4), (1, 3, 1), (3, 2, 2), (2, 4, 1), (3, 4, 5),
         (4, 5, 3), (6, 5, 1)]
print(*bfs_minutes(6, roads, 1))
cost = {(u, v): w for u, v, w in roads}
print("1 -> 2 costs", cost[1, 2])
print("1 -> 3 -> 2 costs", cost[1, 3] + cost[3, 2])
```

```text
0 4 1 5 8 -1
1 -> 2 costs 4
1 -> 3 -> 2 costs 3
```

<!-- slide -->

```javascript
function bfsMinutes(n, roads, source) {
  // the Graphs 1 search, adding up minutes instead of counting hops
  const out = Array.from({ length: n + 1 }, () => []);
  for (const [u, v, w] of roads) out[u].push([v, w]);
  const dist = Array(n + 1).fill(-1);
  dist[source] = 0;
  const queue = [source];
  for (let head = 0; head < queue.length; head++) {
    const u = queue[head];
    for (const [v, w] of out[u]) {
      if (dist[v] === -1) {
        dist[v] = dist[u] + w;
        queue.push(v);
      }
    }
  }
  return dist.slice(1);
}

// [from, to, minutes]
const roads = [[1, 2, 4], [1, 3, 1], [3, 2, 2], [2, 4, 1], [3, 4, 5],
  [4, 5, 3], [6, 5, 1]];
console.log(...bfsMinutes(6, roads, 1));
const cost = new Map(roads.map(([u, v, w]) => [u + "," + v, w]));
console.log("1 -> 2 costs", cost.get("1,2"));
console.log("1 -> 3 -> 2 costs", cost.get("1,3") + cost.get("3,2"));
```

```text
0 4 1 5 8 -1
1 -> 2 costs 4
1 -> 3 -> 2 costs 3
```

````

BFS gives `0 4 1 5 8 -1`: three of the six answers are wrong. BFS marks a stop the first time it is found and never looks at it again, which is right when each road costs one, because the first road found is also the cheapest. Here the road 1 → 2 reaches stop 2 first, at cost 4, and the cheaper route 1 → 3 → 2 (cost 3) finds a stop that is already marked.

### Step 2 · Try every road again and again

A slow way that is right: start with distance 0 at the source and "unknown" everywhere else, and try every road *u → v* with the rule "if the distance to *u* plus the road is less than the current distance to *v*, update it". Repeat the pass over all roads until no distance changes.

````carousel

```python
INF = float("inf")


def relax_all(n, roads, source):
    # try every road again and again until no stop gets any closer
    dist = [INF] * (n + 1)
    dist[source] = 0
    passes = tries = 0
    changed = True
    while changed:
        changed = False
        passes += 1
        for u, v, w in roads:
            tries += 1
            if dist[u] + w < dist[v]:
                dist[v] = dist[u] + w
                changed = True
    return [-1 if d == INF else d for d in dist[1:]], passes, tries


roads = [(1, 2, 4), (1, 3, 1), (3, 2, 2), (2, 4, 1), (3, 4, 5),
         (4, 5, 3), (6, 5, 1)]
dist, passes, tries = relax_all(6, roads, 1)
print(*dist)
print("passes", passes, "road tries", tries)
for n in (100, 200, 400):
    # a ladder of stops, with the roads listed from the far end
    ladder = [(i, i + 1, 1) for i in range(1, n)]
    ladder += [(i, i + 2, 3) for i in range(1, n - 1)]
    ladder.reverse()
    print("a ladder of", n, "stops:", relax_all(n, ladder, 1)[2],
          "road tries")
```

```text
0 3 1 4 7 -1
passes 2 road tries 14
a ladder of 100 stops: 19700 road tries
a ladder of 200 stops: 79400 road tries
a ladder of 400 stops: 318800 road tries
```

<!-- slide -->

```javascript
function relaxAll(n, roads, source) {
  // try every road again and again until no stop gets any closer
  const dist = Array(n + 1).fill(Infinity);
  dist[source] = 0;
  let passes = 0, tries = 0, changed = true;
  while (changed) {
    changed = false;
    passes++;
    for (const [u, v, w] of roads) {
      tries++;
      if (dist[u] + w < dist[v]) {
        dist[v] = dist[u] + w;
        changed = true;
      }
    }
  }
  const shown = dist.slice(1).map((d) => (d === Infinity ? -1 : d));
  return [shown, passes, tries];
}

const roads = [[1, 2, 4], [1, 3, 1], [3, 2, 2], [2, 4, 1], [3, 4, 5],
  [4, 5, 3], [6, 5, 1]];
const [dist, passes, tries] = relaxAll(6, roads, 1);
console.log(...dist);
console.log("passes", passes, "road tries", tries);
for (const n of [100, 200, 400]) {
  // a ladder of stops, with the roads listed from the far end
  const ladder = [];
  for (let i = 1; i < n; i++) ladder.push([i, i + 1, 1]);
  for (let i = 1; i < n - 1; i++) ladder.push([i, i + 2, 3]);
  ladder.reverse();
  console.log("a ladder of", n, "stops:", relaxAll(n, ladder, 1)[2],
    "road tries");
}
```

```text
0 3 1 4 7 -1
passes 2 road tries 14
a ladder of 100 stops: 19700 road tries
a ladder of 200 stops: 79400 road tries
a ladder of 400 stops: 318800 road tries
```

````

This needs only 2 passes on the example, which are 14 road tries. But it can need as many passes as there are stops: on a ladder of stops whose roads are listed from the far end, each pass moves the news one stop, and 400 stops cost 318,800 tries.

### Step 3 · Finish the closest stop first

Here is the observation that removes the repeated passes. Among the stops that are not final, take the one with the smallest current distance. **Nothing can make it smaller.** Any other route to it would have to pass through some other unfinished stop, which is already at least as far away, and then add minutes that are not negative. So this stop's distance is final, and we only need to relax *its* roads, once. [CP-Algorithms](https://cp-algorithms.com/graph/dijkstra.html) gives this argument as a short induction.

To find the closest unfinished stop, scan all the stops.

````carousel

```python
INF = float("inf")


def dijkstra_scan(n, roads, source):
    out = [[] for _ in range(n + 1)]
    for u, v, w in roads:
        out[u].append((v, w))
    dist = [INF] * (n + 1)
    dist[source] = 0
    done = [False] * (n + 1)
    scans = tries = 0
    for _ in range(n):
        # the closest stop that is not final yet
        u = -1
        for v in range(1, n + 1):
            scans += 1
            if not done[v] and dist[v] < INF:
                if u == -1 or dist[v] < dist[u]:
                    u = v
        if u == -1:
            break
        done[u] = True
        for v, w in out[u]:
            tries += 1
            if dist[u] + w < dist[v]:
                dist[v] = dist[u] + w
    return [-1 if d == INF else d for d in dist[1:]], scans, tries


roads = [(1, 2, 4), (1, 3, 1), (3, 2, 2), (2, 4, 1), (3, 4, 5),
         (4, 5, 3), (6, 5, 1)]
dist, scans, tries = dijkstra_scan(6, roads, 1)
print(*dist)
print("scan looks", scans, "road tries", tries)
for n in (100, 200, 400):
    ladder = [(i, i + 1, 1) for i in range(1, n)]
    ladder += [(i, i + 2, 3) for i in range(1, n - 1)]
    ladder.reverse()
    _, scans, tries = dijkstra_scan(n, ladder, 1)
    print("a ladder of", n, "stops:", scans, "scan looks,", tries,
          "road tries")
```

```text
0 3 1 4 7 -1
scan looks 36 road tries 6
a ladder of 100 stops: 10000 scan looks, 197 road tries
a ladder of 200 stops: 40000 scan looks, 397 road tries
a ladder of 400 stops: 160000 scan looks, 797 road tries
```

<!-- slide -->

```javascript
function dijkstraScan(n, roads, source) {
  const out = Array.from({ length: n + 1 }, () => []);
  for (const [u, v, w] of roads) out[u].push([v, w]);
  const dist = Array(n + 1).fill(Infinity);
  dist[source] = 0;
  const done = Array(n + 1).fill(false);
  let scans = 0, tries = 0;
  for (let round = 0; round < n; round++) {
    // the closest stop that is not final yet
    let u = -1;
    for (let v = 1; v <= n; v++) {
      scans++;
      if (!done[v] && dist[v] < Infinity) {
        if (u === -1 || dist[v] < dist[u]) u = v;
      }
    }
    if (u === -1) break;
    done[u] = true;
    for (const [v, w] of out[u]) {
      tries++;
      if (dist[u] + w < dist[v]) dist[v] = dist[u] + w;
    }
  }
  const shown = dist.slice(1).map((d) => (d === Infinity ? -1 : d));
  return [shown, scans, tries];
}

const roads = [[1, 2, 4], [1, 3, 1], [3, 2, 2], [2, 4, 1], [3, 4, 5],
  [4, 5, 3], [6, 5, 1]];
const [dist, scans, tries] = dijkstraScan(6, roads, 1);
console.log(...dist);
console.log("scan looks", scans, "road tries", tries);
for (const n of [100, 200, 400]) {
  const ladder = [];
  for (let i = 1; i < n; i++) ladder.push([i, i + 1, 1]);
  for (let i = 1; i < n - 1; i++) ladder.push([i, i + 2, 3]);
  ladder.reverse();
  const r = dijkstraScan(n, ladder, 1);
  console.log("a ladder of", n, "stops:", r[1], "scan looks,", r[2],
    "road tries");
}
```

```text
0 3 1 4 7 -1
scan looks 36 road tries 6
a ladder of 100 stops: 10000 scan looks, 197 road tries
a ladder of 200 stops: 40000 scan looks, 397 road tries
a ladder of 400 stops: 160000 scan looks, 797 road tries
```

````

Each road is tried once: 797 road tries on the ladder of 400, against 318,800. But the scan costs *n* looks for each of *n* rounds, 160,000 looks here, and 10,000,000,000 for 100,000 stops.

### Step 4 · Let a heap find the closest stop

Finding the smallest of a changing set is the job of a heap. Keep a heap of pairs *(distance, stop)*. When a road improves a stop's distance, push a new pair. The older pair for that stop is still in the heap with a larger distance; when it comes out, its distance is bigger than the stop's current distance, and it is skipped. A pair is pushed only when a road improves a stop, so there are at most E pushes besides the first, and the time is O((V + E) log V).

<!-- play: dijkstra-heap -->

````carousel

```python
import heapq

INF = float("inf")


# Step 4, the finished version
def dijkstra(n, roads, source):
    out = [[] for _ in range(n + 1)]
    for u, v, w in roads:
        out[u].append((v, w))
    dist = [INF] * (n + 1)
    dist[source] = 0
    # the heap holds (distance, stop) pairs; the smallest comes out first
    heap = [(0, source)]
    while heap:
        d, u = heapq.heappop(heap)
        if d > dist[u]:
            continue        # an older, longer entry for u: skip it
        for v, w in out[u]:
            if d + w < dist[v]:
                dist[v] = d + w
                heapq.heappush(heap, (dist[v], v))
    return [-1 if d == INF else d for d in dist[1:]]


roads = [(1, 2, 4), (1, 3, 1), (3, 2, 2), (2, 4, 1), (3, 4, 5),
         (4, 5, 3), (6, 5, 1)]
print(*dijkstra(6, roads, 1))
```

```text
0 3 1 4 7 -1
```

<!-- slide -->

```javascript
// Step 4, the finished version
class Heap {
  constructor(first = (p, q) => p < q) {
    this.a = [];
    this.first = first;
  }

  get size() { return this.a.length; }

  push(v) {
    const a = this.a;
    a.push(v);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.first(a[i], a[p])) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }

  pop() {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        let m = i;
        const l = 2 * i + 1;
        if (l < a.length && this.first(a[l], a[m])) m = l;
        if (l + 1 < a.length && this.first(a[l + 1], a[m])) m = l + 1;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
}

function dijkstra(n, roads, source) {
  const out = Array.from({ length: n + 1 }, () => []);
  for (const [u, v, w] of roads) out[u].push([v, w]);
  const dist = Array(n + 1).fill(Infinity);
  dist[source] = 0;
  // the heap holds [distance, stop] pairs; the smallest comes out first
  const heap = new Heap((p, q) => p[0] < q[0]);
  heap.push([0, source]);
  while (heap.size) {
    const [d, u] = heap.pop();
    if (d > dist[u]) continue;     // an older, longer entry for u: skip it
    for (const [v, w] of out[u]) {
      if (d + w < dist[v]) {
        dist[v] = d + w;
        heap.push([dist[v], v]);
      }
    }
  }
  return dist.slice(1).map((d) => (d === Infinity ? -1 : d));
}

const roads = [[1, 2, 4], [1, 3, 1], [3, 2, 2], [2, 4, 1], [3, 4, 5],
  [4, 5, 3], [6, 5, 1]];
console.log(...dijkstra(6, roads, 1));
```

```text
0 3 1 4 7 -1
```

````

The JavaScript `Heap` is the one from [Heaps 1](../../06-advanced-dsa-3/09-heaps-1/README.md), asked to compare the first item of each pair. The test is `d > dist[u]`, not `>=`: the pair that *set* the distance has `d == dist[u]` and must be used.

The check compares the scan, the heap and the repeated passes on 300 random maps with minutes from 0 to 9, shows what a negative road does, and counts the pops.

````carousel

```python
import heapq

INF = float("inf")


def relax_all(n, roads, source):
    # the reference: try every road again and again
    dist = [INF] * (n + 1)
    dist[source] = 0
    changed = True
    while changed:
        changed = False
        for u, v, w in roads:
            if dist[u] + w < dist[v]:
                dist[v] = dist[u] + w
                changed = True
    return [-1 if d == INF else d for d in dist[1:]]


def dijkstra_scan(n, roads, source):
    out = [[] for _ in range(n + 1)]
    for u, v, w in roads:
        out[u].append((v, w))
    dist = [INF] * (n + 1)
    dist[source] = 0
    done = [False] * (n + 1)
    for _ in range(n):
        u = -1
        for v in range(1, n + 1):
            if not done[v] and dist[v] < INF:
                if u == -1 or dist[v] < dist[u]:
                    u = v
        if u == -1:
            break
        done[u] = True
        for v, w in out[u]:
            if dist[u] + w < dist[v]:
                dist[v] = dist[u] + w
    return [-1 if d == INF else d for d in dist[1:]]


def dijkstra(n, roads, source):
    out = [[] for _ in range(n + 1)]
    for u, v, w in roads:
        out[u].append((v, w))
    dist = [INF] * (n + 1)
    dist[source] = 0
    heap = [(0, source)]
    pops = stale = 0
    while heap:
        d, u = heapq.heappop(heap)
        pops += 1
        if d > dist[u]:
            stale += 1
            continue
        for v, w in out[u]:
            if d + w < dist[v]:
                dist[v] = d + w
                heapq.heappush(heap, (dist[v], v))
    return [-1 if d == INF else d for d in dist[1:]], pops, stale


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong_scan = wrong_heap = 0
for _ in range(300):
    n = 1 + rnd(7)
    roads = [(1 + rnd(n), 1 + rnd(n), rnd(10)) for _ in range(rnd(15))]
    source = 1 + rnd(n)
    truth = relax_all(n, roads, source)
    wrong_scan += dijkstra_scan(n, roads, source) != truth
    wrong_heap += dijkstra(n, roads, source)[0] != truth
print("300 random maps, minutes 0 to 9")
print("scan wrong on", wrong_scan, "and heap wrong on", wrong_heap)
# a road of minus ten breaks the scan version
negative = [(1, 2, 4), (1, 3, 5), (3, 2, -10), (2, 4, 1)]
print("a road of minus ten from 3 to 2:")
print("scan says", *dijkstra_scan(4, negative, 1))
print("trying every road says", *relax_all(4, negative, 1))
n = 400
ladder = [(i, i + 1, 1) for i in range(1, n)]
ladder += [(i, i + 2, 3) for i in range(1, n - 1)]
ladder.reverse()
dist, pops, stale = dijkstra(n, ladder, 1)
print("a ladder of", n, "stops:", pops, "heap pops,", stale, "of them old")
n = 20000
ladder = [(i, i + 1, 1) for i in range(1, n)]
ladder += [(i, i + 2, 3) for i in range(1, n - 1)]
dist, pops, stale = dijkstra(n, ladder, 1)
print("a ladder of", n, "stops: last stop", dist[-1], "minutes after",
      pops, "pops")
```

```text
300 random maps, minutes 0 to 9
scan wrong on 0 and heap wrong on 0
a road of minus ten from 3 to 2:
scan says 0 -5 5 5
trying every road says 0 -5 5 -4
a ladder of 400 stops: 798 heap pops, 398 of them old
a ladder of 20000 stops: last stop 19999 minutes after 39998 pops
```

<!-- slide -->

```javascript
class Heap {
  constructor(first = (p, q) => p < q) {
    this.a = [];
    this.first = first;
  }

  get size() { return this.a.length; }

  push(v) {
    const a = this.a;
    a.push(v);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.first(a[i], a[p])) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }

  pop() {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        let m = i;
        const l = 2 * i + 1;
        if (l < a.length && this.first(a[l], a[m])) m = l;
        if (l + 1 < a.length && this.first(a[l + 1], a[m])) m = l + 1;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
}

const INF = Infinity;
const shown = (dist) => dist.slice(1).map((d) => (d === INF ? -1 : d));

function relaxAll(n, roads, source) {
  // the reference: try every road again and again
  const dist = Array(n + 1).fill(INF);
  dist[source] = 0;
  let changed = true;
  while (changed) {
    changed = false;
    for (const [u, v, w] of roads) {
      if (dist[u] + w < dist[v]) {
        dist[v] = dist[u] + w;
        changed = true;
      }
    }
  }
  return shown(dist);
}

function dijkstraScan(n, roads, source) {
  const out = Array.from({ length: n + 1 }, () => []);
  for (const [u, v, w] of roads) out[u].push([v, w]);
  const dist = Array(n + 1).fill(INF);
  dist[source] = 0;
  const done = Array(n + 1).fill(false);
  for (let round = 0; round < n; round++) {
    let u = -1;
    for (let v = 1; v <= n; v++) {
      if (!done[v] && dist[v] < INF) {
        if (u === -1 || dist[v] < dist[u]) u = v;
      }
    }
    if (u === -1) break;
    done[u] = true;
    for (const [v, w] of out[u]) {
      if (dist[u] + w < dist[v]) dist[v] = dist[u] + w;
    }
  }
  return shown(dist);
}

function dijkstra(n, roads, source) {
  const out = Array.from({ length: n + 1 }, () => []);
  for (const [u, v, w] of roads) out[u].push([v, w]);
  const dist = Array(n + 1).fill(INF);
  dist[source] = 0;
  const heap = new Heap((p, q) => p[0] < q[0]);
  heap.push([0, source]);
  let pops = 0, stale = 0;
  while (heap.size) {
    const [d, u] = heap.pop();
    pops++;
    if (d > dist[u]) {
      stale++;
      continue;
    }
    for (const [v, w] of out[u]) {
      if (d + w < dist[v]) {
        dist[v] = d + w;
        heap.push([dist[v], v]);
      }
    }
  }
  return [shown(dist), pops, stale, dist];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrongScan = 0, wrongHeap = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(7);
  const roads = [];
  const count = rnd(15);
  for (let k = 0; k < count; k++)
    roads.push([1 + rnd(n), 1 + rnd(n), rnd(10)]);
  const source = 1 + rnd(n);
  const truth = relaxAll(n, roads, source).join();
  if (dijkstraScan(n, roads, source).join() !== truth) wrongScan++;
  if (dijkstra(n, roads, source)[0].join() !== truth) wrongHeap++;
}
console.log("300 random maps, minutes 0 to 9");
console.log("scan wrong on", wrongScan, "and heap wrong on", wrongHeap);
// a road of minus ten breaks the scan version
const negative = [[1, 2, 4], [1, 3, 5], [3, 2, -10], [2, 4, 1]];
console.log("a road of minus ten from 3 to 2:");
console.log("scan says", ...dijkstraScan(4, negative, 1));
console.log("trying every road says", ...relaxAll(4, negative, 1));
let n = 400;
let ladder = [];
for (let i = 1; i < n; i++) ladder.push([i, i + 1, 1]);
for (let i = 1; i < n - 1; i++) ladder.push([i, i + 2, 3]);
ladder.reverse();
let r = dijkstra(n, ladder, 1);
console.log("a ladder of", n, "stops:", r[1], "heap pops,", r[2],
  "of them old");
n = 20000;
ladder = [];
for (let i = 1; i < n; i++) ladder.push([i, i + 1, 1]);
for (let i = 1; i < n - 1; i++) ladder.push([i, i + 2, 3]);
r = dijkstra(n, ladder, 1);
console.log("a ladder of", n, "stops: last stop", r[3][n], "minutes after",
  r[1], "pops");
```

```text
300 random maps, minutes 0 to 9
scan wrong on 0 and heap wrong on 0
a road of minus ten from 3 to 2:
scan says 0 -5 5 5
trying every road says 0 -5 5 -4
a ladder of 400 stops: 798 heap pops, 398 of them old
a ladder of 20000 stops: last stop 19999 minutes after 39998 pops
```

````

On the ladder of 400, the heap pops 798 pairs, 398 of them old, instead of 160,000 scan looks. A ladder of 20,000 stops is done in 39,998 pops.

> [!pitfall] Dijkstra needs **non-negative** minutes: the argument above uses "then add minutes that are not negative". A road of −10 breaks it, as the check shows: with the roads 1 → 2 (4), 1 → 3 (5), 3 → 2 (−10) and 2 → 4 (1), the scan version ends with stop 4 at 5 and stop 2 at −5, while the true time to stop 4 is −4. A zero-minute road is fine. To stop early when only one target matters, return when the target's pair comes out of the heap.

[Solve Dijkstra](/practice/code/dijkstra/). The roads are directed, `[u, v, minutes]`; for a two-way road add the pair both ways. The answer is a list of `n` numbers, with `-1` for a stop that cannot be reached. The site also has [Dijkstra Shortest Paths](/practice/code/dijkstra-shortest-paths/), which is the same algorithm on a dictionary of labelled nodes.

## Reversing Edges · Turn flips into costs

The roads are one-way, and flipping a road costs one. What is the fewest flips that make a route from stop 1 to stop *n*?

### By hand

Five stops and four roads: 1 → 2, 3 → 2, 3 → 4 and 5 → 4. What is the fewest roads to flip so that you can drive from 1 to 5?

<details><summary>Answer</summary>

Two. The road 1 → 2 goes the right way. The road 3 → 2 points back at 2, so flip it to reach 3 (2 → 3). The road 3 → 4 goes the right way. The road 5 → 4 points at 4, so flip it to reach 5. No single flip is enough.

</details>

### Step 1 · Try every set of flips

For each set of roads to flip, smallest sets first, flip them and ask whether stop *n* can be reached from 1 (the search from [Graphs 1](../07-graphs-1/README.md)). The first set that works is the answer.

````carousel

```python
from itertools import combinations


def reaches(n, edges):
    out = [[] for _ in range(n + 1)]
    for u, v in edges:
        out[u].append(v)
    seen, stack = {1}, [1]
    while stack:
        u = stack.pop()
        for v in out[u]:
            if v not in seen:
                seen.add(v)
                stack.append(v)
    return n in seen


def reversals_slow(n, edges):
    # try every set of roads to flip, the smallest sets first
    tried = 0
    for k in range(len(edges) + 1):
        for flip in combinations(range(len(edges)), k):
            tried += 1
            roads = [(v, u) if i in flip else (u, v)
                     for i, (u, v) in enumerate(edges)]
            if reaches(n, roads):
                return k, tried
    return -1, tried


roads = [(1, 2), (3, 2), (3, 4), (5, 4)]
print("answer, sets tried:", reversals_slow(5, roads))
print("no way at all:", reversals_slow(4, [(1, 2), (3, 2)]))
for m in (8, 10, 12):
    # every road points toward stop 1, so all of them must flip
    back = [(i + 1, i) for i in range(1, m + 1)]
    print(m, "roads:", reversals_slow(m + 1, back)[1], "sets tried")
print("30 roads would need", 2 ** 30, "sets")
```

```text
answer, sets tried: (2, 10)
no way at all: (-1, 4)
8 roads: 256 sets tried
10 roads: 1024 sets tried
12 roads: 4096 sets tried
30 roads would need 1073741824 sets
```

<!-- slide -->

```javascript
function reaches(n, edges) {
  const out = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of edges) out[u].push(v);
  const seen = new Set([1]), stack = [1];
  while (stack.length) {
    const u = stack.pop();
    for (const v of out[u]) {
      if (!seen.has(v)) {
        seen.add(v);
        stack.push(v);
      }
    }
  }
  return seen.has(n);
}

function reversalsSlow(n, edges) {
  // try every set of roads to flip, the smallest sets first
  let tried = 0;
  const m = edges.length;
  for (let k = 0; k <= m; k++) {
    const flip = [];
    // walk through the k-element sets of 0..m-1 in order
    function pick(from) {
      if (flip.length === k) {
        tried++;
        const roads = edges.map(([u, v], i) =>
          (flip.includes(i) ? [v, u] : [u, v]));
        return reaches(n, roads);
      }
      for (let i = from; i < m; i++) {
        flip.push(i);
        const ok = pick(i + 1);
        flip.pop();
        if (ok) return true;
      }
      return false;
    }
    if (pick(0)) return [k, tried];
  }
  return [-1, tried];
}

const fmt = (r) => "(" + r[0] + ", " + r[1] + ")";
const roads = [[1, 2], [3, 2], [3, 4], [5, 4]];
console.log("answer, sets tried:", fmt(reversalsSlow(5, roads)));
console.log("no way at all:", fmt(reversalsSlow(4, [[1, 2], [3, 2]])));
for (const m of [8, 10, 12]) {
  // every road points toward stop 1, so all of them must flip
  const back = [];
  for (let i = 1; i <= m; i++) back.push([i + 1, i]);
  console.log(m, "roads:", reversalsSlow(m + 1, back)[1], "sets tried");
}
console.log("30 roads would need", 2 ** 30, "sets");
```

```text
answer, sets tried: (2, 10)
no way at all: (-1, 4)
8 roads: 256 sets tried
10 roads: 1024 sets tried
12 roads: 4096 sets tried
30 roads would need 1073741824 sets
```

````

The example needs 10 sets tried before the answer 2 is found, and a map with no way at all tries all 4 sets of its two roads and returns `-1`. When every road points the wrong way, all flips are needed, so 8 roads cost 256 sets, 10 cost 1,024 and 12 cost 4,096: the count doubles with every road, and 30 roads would need 1,073,741,824 sets.

### Step 2 · Driving against a road costs one

Look at the question as a journey. Driving **along** a road costs nothing. Driving **against** a road is allowed if you flip it, and costs one. A journey from 1 to *n* that drives against *k* roads needs exactly those *k* flips, and a route never needs to use a road twice. So the fewest flips is the cheapest journey, which is a shortest-path problem with costs 0 and 1. Give every road two edges: *u → v* of cost 0 and *v → u* of cost 1, and run the heap version of Dijkstra's algorithm from stop 1. The answer is the distance to *n*, or −1 if it stays unreachable.

````carousel

```python
import heapq


# Step 2, the finished version
def min_reversals(n, edges):
    out = [[] for _ in range(n + 1)]
    for u, v in edges:
        out[u].append((v, 0))     # along the road: free
        out[v].append((u, 1))     # against the road: flip it, cost 1
    INF = float("inf")
    dist = [INF] * (n + 1)
    dist[1] = 0
    heap = [(0, 1)]
    while heap:
        d, u = heapq.heappop(heap)
        if d > dist[u]:
            continue
        for v, w in out[u]:
            if d + w < dist[v]:
                dist[v] = d + w
                heapq.heappush(heap, (dist[v], v))
    return -1 if dist[n] == INF else dist[n]


print(min_reversals(5, [(1, 2), (3, 2), (3, 4), (5, 4)]))
print(min_reversals(4, [(1, 2), (3, 2)]))
print(min_reversals(1, []))
print(min_reversals(6, [(i + 1, i) for i in range(1, 6)]))
```

```text
2
-1
0
5
```

<!-- slide -->

```javascript
// Step 2, the finished version
class Heap {
  constructor(first = (p, q) => p < q) {
    this.a = [];
    this.first = first;
  }

  get size() { return this.a.length; }

  push(v) {
    const a = this.a;
    a.push(v);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.first(a[i], a[p])) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }

  pop() {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        let m = i;
        const l = 2 * i + 1;
        if (l < a.length && this.first(a[l], a[m])) m = l;
        if (l + 1 < a.length && this.first(a[l + 1], a[m])) m = l + 1;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
}

function minReversals(n, edges) {
  const out = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of edges) {
    out[u].push([v, 0]);     // along the road: free
    out[v].push([u, 1]);     // against the road: flip it, cost 1
  }
  const dist = Array(n + 1).fill(Infinity);
  dist[1] = 0;
  const heap = new Heap((p, q) => p[0] < q[0]);
  heap.push([0, 1]);
  while (heap.size) {
    const [d, u] = heap.pop();
    if (d > dist[u]) continue;
    for (const [v, w] of out[u]) {
      if (d + w < dist[v]) {
        dist[v] = d + w;
        heap.push([dist[v], v]);
      }
    }
  }
  return dist[n] === Infinity ? -1 : dist[n];
}

console.log(minReversals(5, [[1, 2], [3, 2], [3, 4], [5, 4]]));
console.log(minReversals(4, [[1, 2], [3, 2]]));
console.log(minReversals(1, []));
console.log(minReversals(6, [[2, 1], [3, 2], [4, 3], [5, 4], [6, 5]]));
```

```text
2
-1
0
5
```

````

The example answers 2, the map with no way at all answers `-1`, one stop needs 0 flips, and a chain of 6 stops with every road pointing back needs 5. The check compares this with the slow way on 300 random maps and runs a chain of 20,000 stops with every road backwards.

````carousel

```python
import heapq


def reversals_slow(n, edges):
    # the reference: every set of roads to flip, keep the smallest
    best = -1
    for mask in range(1 << len(edges)):
        out = [[] for _ in range(n + 1)]
        for i, (u, v) in enumerate(edges):
            if mask >> i & 1:
                u, v = v, u
            out[u].append(v)
        seen, stack = {1}, [1]
        while stack:
            for v in out[stack.pop()]:
                if v not in seen:
                    seen.add(v)
                    stack.append(v)
        size = bin(mask).count("1")
        if n in seen and (best == -1 or size < best):
            best = size
    return best


def min_reversals(n, edges):
    out = [[] for _ in range(n + 1)]
    for u, v in edges:
        out[u].append((v, 0))
        out[v].append((u, 1))
    INF = float("inf")
    dist = [INF] * (n + 1)
    dist[1] = 0
    heap = [(0, 1)]
    pops = 0
    while heap:
        d, u = heapq.heappop(heap)
        pops += 1
        if d > dist[u]:
            continue
        for v, w in out[u]:
            if d + w < dist[v]:
                dist[v] = d + w
                heapq.heappush(heap, (dist[v], v))
    return (-1 if dist[n] == INF else dist[n]), pops


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = need = 0
for _ in range(300):
    n = 1 + rnd(6)
    edges = [(1 + rnd(n), 1 + rnd(n)) for _ in range(rnd(8))]
    truth = reversals_slow(n, edges)
    need += truth > 0
    wrong += min_reversals(n, edges)[0] != truth
print("300 random maps,", need, "that need a flip: wrong on", wrong)
n = 20000
back = [(i + 1, i) for i in range(1, n)]
answer, pops = min_reversals(n, back)
print("a chain of", n, "stops, every road backwards:", answer, "flips,",
      pops, "heap pops")
```

```text
300 random maps, 49 that need a flip: wrong on 0
a chain of 20000 stops, every road backwards: 19999 flips, 20000 heap pops
```

<!-- slide -->

```javascript
class Heap {
  constructor(first = (p, q) => p < q) {
    this.a = [];
    this.first = first;
  }

  get size() { return this.a.length; }

  push(v) {
    const a = this.a;
    a.push(v);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.first(a[i], a[p])) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }

  pop() {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        let m = i;
        const l = 2 * i + 1;
        if (l < a.length && this.first(a[l], a[m])) m = l;
        if (l + 1 < a.length && this.first(a[l + 1], a[m])) m = l + 1;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
}

function reversalsSlow(n, edges) {
  // the reference: every set of roads to flip, keep the smallest
  let best = -1;
  for (let mask = 0; mask < 1 << edges.length; mask++) {
    const out = Array.from({ length: n + 1 }, () => []);
    let size = 0;
    edges.forEach(([u, v], i) => {
      if ((mask >> i) & 1) {
        out[v].push(u);
        size++;
      } else out[u].push(v);
    });
    const seen = new Set([1]), stack = [1];
    while (stack.length) {
      for (const v of out[stack.pop()]) {
        if (!seen.has(v)) {
          seen.add(v);
          stack.push(v);
        }
      }
    }
    if (seen.has(n) && (best === -1 || size < best)) best = size;
  }
  return best;
}

function minReversals(n, edges) {
  const out = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of edges) {
    out[u].push([v, 0]);
    out[v].push([u, 1]);
  }
  const dist = Array(n + 1).fill(Infinity);
  dist[1] = 0;
  const heap = new Heap((p, q) => p[0] < q[0]);
  heap.push([0, 1]);
  let pops = 0;
  while (heap.size) {
    const [d, u] = heap.pop();
    pops++;
    if (d > dist[u]) continue;
    for (const [v, w] of out[u]) {
      if (d + w < dist[v]) {
        dist[v] = d + w;
        heap.push([dist[v], v]);
      }
    }
  }
  return [dist[n] === Infinity ? -1 : dist[n], pops];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrong = 0, need = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(6);
  const edges = [];
  const count = rnd(8);
  for (let k = 0; k < count; k++) edges.push([1 + rnd(n), 1 + rnd(n)]);
  const truth = reversalsSlow(n, edges);
  if (truth > 0) need++;
  if (minReversals(n, edges)[0] !== truth) wrong++;
}
console.log("300 random maps,", need, "that need a flip: wrong on", wrong);
const n = 20000;
const back = [];
for (let i = 1; i < n; i++) back.push([i + 1, i]);
const [answer, pops] = minReversals(n, back);
console.log("a chain of", n, "stops, every road backwards:", answer,
  "flips,", pops, "heap pops");
```

```text
300 random maps, 49 that need a flip: wrong on 0
a chain of 20000 stops, every road backwards: 19999 flips, 20000 heap pops
```

````

Of the 300 maps, 49 needed at least one flip, and the answers agreed on all of them. [Graphs 4](../10-graphs-4/README.md) teaches 0-1 BFS, which does the same job with a double-ended queue instead of a heap, because the only costs are 0 and 1.

[Solve Reversing Edges](/practice/code/reversing-edges/). The roads are `[u, v]`, the stops are numbered from 1, and the answer is the fewest flips for a route from stop 1 to stop *n*, or `-1`.

## Union-find · Groups that grow one road at a time

Groups in [Graphs 1](../07-graphs-1/README.md) were counted once, with a search. Suppose instead the roads arrive one at a time and after each one you must say how many groups there are, or whether two stops are in the same group. This is what a spanning-tree algorithm does when it asks "would this road join two groups, or close a loop?", and [Graphs 4](../10-graphs-4/README.md) and [Graphs 5](../11-graphs-5/README.md) use the structure below for that. None of the six problems of today needs it.

### By hand

Seven stops, and these roads arrive in this order: 1-2, 3-4, 5-6, 2-3, 1-4, 6-7, 4-5. How many groups are there after each road? Which road is useless?

<details><summary>Answer</summary>

`6 5 4 3 3 2 1`. The road 1-4 is useless: stops 1 and 4 were already in the same group, through 2 and 3, so the count stays at 3. Such a road would close a loop.

</details>

### Step 1 · Count all the groups again after every road

After each new road, run the search from [Graphs 1](../07-graphs-1/README.md) over every stop and count the groups.

````carousel

```python
def groups_slow(n, roads):
    # after every new road, count all the groups again from scratch
    adj = [[] for _ in range(n + 1)]
    counts, visits = [], 0
    for u, v in roads:
        adj[u].append(v)
        adj[v].append(u)
        seen = [False] * (n + 1)
        groups = 0
        for s in range(1, n + 1):
            if seen[s]:
                continue
            groups += 1
            seen[s] = True
            stack = [s]
            while stack:
                a = stack.pop()
                visits += 1
                for b in adj[a]:
                    if not seen[b]:
                        seen[b] = True
                        stack.append(b)
        counts.append(groups)
    return counts, visits


roads = [(1, 2), (3, 4), (5, 6), (2, 3), (1, 4), (6, 7), (4, 5)]
counts, visits = groups_slow(7, roads)
print(*counts)
print("visits", visits)
for n in (100, 400, 800):
    chain = [(i, i + 1) for i in range(1, n)]
    print("a chain of", n, "stops:", groups_slow(n, chain)[1], "visits")
n = 100000
print(n, "stops would need", n * (n - 1), "visits")
```

```text
6 5 4 3 3 2 1
visits 49
a chain of 100 stops: 9900 visits
a chain of 400 stops: 159600 visits
a chain of 800 stops: 639200 visits
100000 stops would need 9999900000 visits
```

<!-- slide -->

```javascript
function groupsSlow(n, roads) {
  // after every new road, count all the groups again from scratch
  const adj = Array.from({ length: n + 1 }, () => []);
  const counts = [];
  let visits = 0;
  for (const [u, v] of roads) {
    adj[u].push(v);
    adj[v].push(u);
    const seen = Array(n + 1).fill(false);
    let groups = 0;
    for (let s = 1; s <= n; s++) {
      if (seen[s]) continue;
      groups++;
      seen[s] = true;
      const stack = [s];
      while (stack.length) {
        const a = stack.pop();
        visits++;
        for (const b of adj[a]) {
          if (!seen[b]) {
            seen[b] = true;
            stack.push(b);
          }
        }
      }
    }
    counts.push(groups);
  }
  return [counts, visits];
}

const roads = [[1, 2], [3, 4], [5, 6], [2, 3], [1, 4], [6, 7], [4, 5]];
const [counts, visits] = groupsSlow(7, roads);
console.log(...counts);
console.log("visits", visits);
for (const n of [100, 400, 800]) {
  const chain = [];
  for (let i = 1; i < n; i++) chain.push([i, i + 1]);
  console.log("a chain of", n, "stops:", groupsSlow(n, chain)[1], "visits");
}
const n = 100000;
console.log(n, "stops would need", n * (n - 1), "visits");
```

```text
6 5 4 3 3 2 1
visits 49
a chain of 100 stops: 9900 visits
a chain of 400 stops: 159600 visits
a chain of 800 stops: 639200 visits
100000 stops would need 9999900000 visits
```

````

Seven stops and seven roads cost 49 visits, since every recount visits every stop. A chain of 800 stops costs 639,200, and 100,000 stops would cost 9,999,900,000.

### Step 2 · Name each group by one stop and point at it

A road changes things only for two groups, so do not look at the others. Give each group a **root**, one of its stops. Every other stop has a **parent**, a stop that is closer to the root; a root is its own parent. Two stops are in the same group when walking up from each reaches the same root. A new road joins two groups: find the two roots and, if they differ, hang one root under the other.

![Stops 3, 2 and 4 hang under root 4, and stop 1 hangs under 2. Stop 5 hangs under root 6. Stop 7 is alone.](images/forest.svg)

*After the first four roads of the example. The parents of stops 1 to 7 are `2 4 4 4 6 6 7`.*

````carousel

```python
def groups_by_parents(n, roads):
    parent = list(range(n + 1))
    steps = 0

    def find(x):
        nonlocal steps
        while parent[x] != x:
            x = parent[x]
            steps += 1
        return x

    groups, counts = n, []
    for u, v in roads:
        a, b = find(u), find(v)
        if a != b:
            parent[a] = b          # hang one group's root under the other
            groups -= 1
        counts.append(groups)
    return counts, steps


roads = [(1, 2), (3, 4), (5, 6), (2, 3), (1, 4), (6, 7), (4, 5)]
counts, steps = groups_by_parents(7, roads)
print(*counts)
print("steps", steps)
for n in (100, 400, 800):
    # every road starts at stop 1
    star = [(1, k) for k in range(2, n + 1)]
    print("roads 1-k for k up to", n, ":", groups_by_parents(n, star)[1],
          "steps")
```

```text
6 5 4 3 3 2 1
steps 5
roads 1-k for k up to 100 : 4851 steps
roads 1-k for k up to 400 : 79401 steps
roads 1-k for k up to 800 : 318801 steps
```

<!-- slide -->

```javascript
function groupsByParents(n, roads) {
  const parent = Array.from({ length: n + 1 }, (_, i) => i);
  let steps = 0;
  function find(x) {
    while (parent[x] !== x) {
      x = parent[x];
      steps++;
    }
    return x;
  }
  let groups = n;
  const counts = [];
  for (const [u, v] of roads) {
    const a = find(u), b = find(v);
    if (a !== b) {
      parent[a] = b;          // hang one group's root under the other
      groups--;
    }
    counts.push(groups);
  }
  return [counts, steps];
}

const roads = [[1, 2], [3, 4], [5, 6], [2, 3], [1, 4], [6, 7], [4, 5]];
const [counts, steps] = groupsByParents(7, roads);
console.log(...counts);
console.log("steps", steps);
for (const n of [100, 400, 800]) {
  // every road starts at stop 1
  const star = [];
  for (let k = 2; k <= n; k++) star.push([1, k]);
  console.log("roads 1-k for k up to", n, ":",
    groupsByParents(n, star)[1], "steps");
}
```

```text
6 5 4 3 3 2 1
steps 5
roads 1-k for k up to 100 : 4851 steps
roads 1-k for k up to 400 : 79401 steps
roads 1-k for k up to 800 : 318801 steps
```

````

On the example it takes 5 steps up in total. But the trees can become long: when every road is *1-k* and the first root always goes under the second, stop 1 gets deeper with every road. The cost grows as the square: 4,851 steps for 100 stops, 79,401 for 400 and 318,801 for 800.

### Step 3 · Hang the smaller group under the larger

The long chain appeared because the big group was hung under a single new stop. Do it the other way round: store the size of each group, and hang the **smaller** group under the larger one. A stop's depth grows by one only when its group is the smaller of the two, which at least doubles its group's size, so no stop can be deeper than log₂ *n*.

````carousel

```python
def groups_by_size(n, roads):
    parent = list(range(n + 1))
    size = [1] * (n + 1)
    steps = 0

    def find(x):
        nonlocal steps
        while parent[x] != x:
            x = parent[x]
            steps += 1
        return x

    groups, counts = n, []
    for u, v in roads:
        a, b = find(u), find(v)
        if a != b:
            # the smaller group goes under the larger one
            if size[a] > size[b]:
                a, b = b, a
            parent[a] = b
            size[b] += size[a]
            groups -= 1
        counts.append(groups)
    return counts, steps


roads = [(1, 2), (3, 4), (5, 6), (2, 3), (1, 4), (6, 7), (4, 5)]
counts, steps = groups_by_size(7, roads)
print(*counts)
print("steps", steps)
for n in (100, 400, 800):
    star = [(1, k) for k in range(2, n + 1)]
    print("roads 1-k for k up to", n, ":", groups_by_size(n, star)[1],
          "steps")
```

```text
6 5 4 3 3 2 1
steps 4
roads 1-k for k up to 100 : 98 steps
roads 1-k for k up to 400 : 398 steps
roads 1-k for k up to 800 : 798 steps
```

<!-- slide -->

```javascript
function groupsBySize(n, roads) {
  const parent = Array.from({ length: n + 1 }, (_, i) => i);
  const size = Array(n + 1).fill(1);
  let steps = 0;
  function find(x) {
    while (parent[x] !== x) {
      x = parent[x];
      steps++;
    }
    return x;
  }
  let groups = n;
  const counts = [];
  for (const [u, v] of roads) {
    let a = find(u), b = find(v);
    if (a !== b) {
      // the smaller group goes under the larger one
      if (size[a] > size[b]) [a, b] = [b, a];
      parent[a] = b;
      size[b] += size[a];
      groups--;
    }
    counts.push(groups);
  }
  return [counts, steps];
}

const roads = [[1, 2], [3, 4], [5, 6], [2, 3], [1, 4], [6, 7], [4, 5]];
const [counts, steps] = groupsBySize(7, roads);
console.log(...counts);
console.log("steps", steps);
for (const n of [100, 400, 800]) {
  const star = [];
  for (let k = 2; k <= n; k++) star.push([1, k]);
  console.log("roads 1-k for k up to", n, ":",
    groupsBySize(n, star)[1], "steps");
}
```

```text
6 5 4 3 3 2 1
steps 4
roads 1-k for k up to 100 : 98 steps
roads 1-k for k up to 400 : 398 steps
roads 1-k for k up to 800 : 798 steps
```

````

The same roads now cost 98, 398 and 798 steps: about one step per road.

### Step 4 · Shorten the path while you walk it

A stop that is deep gets walked every time it is asked about. While walking up, point each stop at its grandparent, so the path halves, and later questions about the same stops are shorter. [CP-Algorithms](https://cp-algorithms.com/data_structures/disjoint_set_union.html) proves the bound for the full form of this idea (pointing every stop on the path at the root) when it is combined with the size rule: the average cost of an operation is the inverse Ackermann function, which "doesn't exceed 4 for all reasonable n". The halving used here is a one-pass variant of it, and its cost is measured below rather than quoted.

<!-- play: union-find -->

````carousel

```python
# Step 4, the finished version
class Groups:
    def __init__(self, n):
        self.parent = list(range(n + 1))
        self.size = [1] * (n + 1)
        self.count = n

    def find(self, x):
        parent = self.parent
        while parent[x] != x:
            # point x at its grandparent: every later walk is shorter
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(self, u, v):
        a, b = self.find(u), self.find(v)
        if a == b:
            return False
        if self.size[a] > self.size[b]:
            a, b = b, a
        self.parent[a] = b
        self.size[b] += self.size[a]
        self.count -= 1
        return True


roads = [(1, 2), (3, 4), (5, 6), (2, 3), (1, 4), (6, 7), (4, 5)]
g = Groups(7)
counts, merged = [], []
for u, v in roads:
    merged.append(int(g.union(u, v)))
    counts.append(g.count)
print(*counts)
print(*merged)
print("same group:", g.find(1) == g.find(7), g.find(3) == g.find(5))
```

```text
6 5 4 3 3 2 1
1 1 1 1 0 1 1
same group: True True
```

<!-- slide -->

```javascript
// Step 4, the finished version
class Groups {
  constructor(n) {
    this.parent = Array.from({ length: n + 1 }, (_, i) => i);
    this.size = Array(n + 1).fill(1);
    this.count = n;
  }

  find(x) {
    const parent = this.parent;
    while (parent[x] !== x) {
      // point x at its grandparent: every later walk is shorter
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  }

  union(u, v) {
    let a = this.find(u), b = this.find(v);
    if (a === b) return false;
    if (this.size[a] > this.size[b]) [a, b] = [b, a];
    this.parent[a] = b;
    this.size[b] += this.size[a];
    this.count--;
    return true;
  }
}

const roads = [[1, 2], [3, 4], [5, 6], [2, 3], [1, 4], [6, 7], [4, 5]];
const g = new Groups(7);
const counts = [], merged = [];
for (const [u, v] of roads) {
  merged.push(Number(g.union(u, v)));
  counts.push(g.count);
}
console.log(...counts);
console.log(...merged);
const py = (b) => (b ? "True" : "False");
console.log("same group:", py(g.find(1) === g.find(7)),
  py(g.find(3) === g.find(5)));
```

```text
6 5 4 3 3 2 1
1 1 1 1 0 1 1
same group: True True
```

````

`union` returns whether the two stops were in different groups. The sequence `1 1 1 1 0 1 1` marks the useless road, the one that would close a loop, and that return value is what the spanning-tree algorithms use.

The check compares the three versions with the slow count on 300 random lists. It then asks the same questions in a worst case for each change: roads `1-k`, and a balanced build where pairs are joined, then pairs of pairs, followed by 1,000 look-ups of the deepest stop.

````carousel

```python
def groups_slow(n, roads):
    # the reference: count all the groups again after every road
    adj = [[] for _ in range(n + 1)]
    counts = []
    for u, v in roads:
        adj[u].append(v)
        adj[v].append(u)
        seen = [False] * (n + 1)
        groups = 0
        for s in range(1, n + 1):
            if seen[s]:
                continue
            groups += 1
            seen[s] = True
            stack = [s]
            while stack:
                a = stack.pop()
                for b in adj[a]:
                    if not seen[b]:
                        seen[b] = True
                        stack.append(b)
        counts.append(groups)
    return counts


def groups(n, roads, by_size, halve):
    # the same program with the two changes as switches
    parent = list(range(n + 1))
    size = [1] * (n + 1)
    steps = 0

    def find(x):
        nonlocal steps
        while parent[x] != x:
            if halve:
                parent[x] = parent[parent[x]]
            x = parent[x]
            steps += 1
        return x

    count, counts = n, []
    for u, v in roads:
        a, b = find(u), find(v)
        if a != b:
            if by_size and size[a] > size[b]:
                a, b = b, a
            parent[a] = b
            size[b] += size[a]
            count -= 1
        counts.append(count)
    return counts, steps


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = [0, 0, 0]
for _ in range(300):
    n = 1 + rnd(8)
    roads = [(1 + rnd(n), 1 + rnd(n)) for _ in range(rnd(12))]
    truth = groups_slow(n, roads)
    for i, switches in enumerate([(0, 0), (1, 0), (1, 1)]):
        wrong[i] += groups(n, roads, *switches)[0] != truth
print("300 random lists, wrong answers:")
print("  parents", wrong[0], "; size", wrong[1], "; size and halving",
      wrong[2])
n = 800
star = [(1, k) for k in range(2, n + 1)]
print("roads 1-k, n =", n)
print(" ", "parents", groups(n, star, 0, 0)[1], "steps")
print(" ", "size", groups(n, star, 1, 0)[1], "steps")
# join pairs, then pairs of pairs, ...; then look up stop 1 1000 times
n = 1024
roads, gap = [], 1
while gap < n:
    roads += [(i, i + gap) for i in range(1, n + 1, 2 * gap)]
    gap *= 2
roads += [(1, 1)] * 500
print("1023 doubling roads, then 1000 look-ups of stop 1")
print(" ", "size", groups(n, roads, 1, 0)[1], "steps")
print(" ", "size and halving", groups(n, roads, 1, 1)[1], "steps")
n = 100000
star = [(1, k) for k in range(2, n + 1)]
print("n =", n, ":", groups(n, star, 1, 1)[1], "steps for", len(star),
      "roads")
```

```text
300 random lists, wrong answers:
  parents 0 ; size 0 ; size and halving 0
roads 1-k, n = 800
  parents 318801 steps
  size 798 steps
1023 doubling roads, then 1000 look-ups of stop 1
  size 12026 steps
  size and halving 2022 steps
n = 100000 : 99998 steps for 99999 roads
```

<!-- slide -->

```javascript
function groupsSlow(n, roads) {
  // the reference: count all the groups again after every road
  const adj = Array.from({ length: n + 1 }, () => []);
  const counts = [];
  for (const [u, v] of roads) {
    adj[u].push(v);
    adj[v].push(u);
    const seen = Array(n + 1).fill(false);
    let groups = 0;
    for (let s = 1; s <= n; s++) {
      if (seen[s]) continue;
      groups++;
      seen[s] = true;
      const stack = [s];
      while (stack.length) {
        const a = stack.pop();
        for (const b of adj[a]) {
          if (!seen[b]) {
            seen[b] = true;
            stack.push(b);
          }
        }
      }
    }
    counts.push(groups);
  }
  return counts;
}

function groups(n, roads, bySize, halve) {
  // the same program with the two changes as switches
  const parent = Array.from({ length: n + 1 }, (_, i) => i);
  const size = Array(n + 1).fill(1);
  let steps = 0;
  function find(x) {
    while (parent[x] !== x) {
      if (halve) parent[x] = parent[parent[x]];
      x = parent[x];
      steps++;
    }
    return x;
  }
  let count = n;
  const counts = [];
  for (const [u, v] of roads) {
    let a = find(u), b = find(v);
    if (a !== b) {
      if (bySize && size[a] > size[b]) [a, b] = [b, a];
      parent[a] = b;
      size[b] += size[a];
      count--;
    }
    counts.push(count);
  }
  return [counts, steps];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

const wrong = [0, 0, 0];
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(8);
  const roads = [];
  const count = rnd(12);
  for (let k = 0; k < count; k++) roads.push([1 + rnd(n), 1 + rnd(n)]);
  const truth = groupsSlow(n, roads).join();
  [[0, 0], [1, 0], [1, 1]].forEach((switches, i) => {
    if (groups(n, roads, ...switches)[0].join() !== truth) wrong[i]++;
  });
}
console.log("300 random lists, wrong answers:");
console.log("  parents", wrong[0], "; size", wrong[1],
  "; size and halving", wrong[2]);
let n = 800;
let star = [];
for (let k = 2; k <= n; k++) star.push([1, k]);
console.log("roads 1-k, n =", n);
console.log(" ", "parents", groups(n, star, 0, 0)[1], "steps");
console.log(" ", "size", groups(n, star, 1, 0)[1], "steps");
// join pairs, then pairs of pairs, ...; then look up stop 1 1000 times
n = 1024;
let roads = [];
for (let gap = 1; gap < n; gap *= 2)
  for (let i = 1; i <= n; i += 2 * gap) roads.push([i, i + gap]);
for (let k = 0; k < 500; k++) roads.push([1, 1]);
console.log("1023 doubling roads, then 1000 look-ups of stop 1");
console.log(" ", "size", groups(n, roads, 1, 0)[1], "steps");
console.log(" ", "size and halving", groups(n, roads, 1, 1)[1], "steps");
n = 100000;
star = [];
for (let k = 2; k <= n; k++) star.push([1, k]);
console.log("n =", n, ":", groups(n, star, 1, 1)[1], "steps for",
  star.length, "roads");
```

```text
300 random lists, wrong answers:
  parents 0 ; size 0 ; size and halving 0
roads 1-k, n = 800
  parents 318801 steps
  size 798 steps
1023 doubling roads, then 1000 look-ups of stop 1
  size 12026 steps
  size and halving 2022 steps
n = 100000 : 99998 steps for 99999 roads
```

````

Size alone takes 12,026 steps there, and halving takes 2,022. For 100,000 stops joined to stop 1, the finished version takes 99,998 steps.

## Cheat sheet

| If the question asks | Keep | Watch for |
|---|---|---|
| Is there a loop in a directed graph | Three states: not met, on the path, finished | A road to a finished stop is not a loop |
| An order that respects every arrow | Count of unplaced jobs in front of each job, a queue of free jobs | The count is per road, so duplicate roads count twice |
| The smallest such order | The same, with a min-heap of free jobs | A queue is not the smallest |
| Can all the courses be taken | Placed count equals the number of courses | The pair is `[course, first]`: the road runs from `first` |
| Copy a graph | A map from original to copy | Put the copy in the map before visiting neighbours |
| Fastest times, costs not all equal | A min-heap of (distance, stop); skip old pairs | Never negative costs; the test is `d > dist[u]` |
| Fewest flips of one-way roads | Cost 0 along a road, 1 against it | Both directions of every road |
| Groups that grow, or "same group?" | A parent for each stop, size, halving | Compare roots, never the stops themselves |

## Practice

**1.** In the six jobs, replace the road 1 → 3 by 4 → 2. Is there a loop, and what is the smallest order?

<details><summary>Check the order</summary>

There is no loop: following the roads from any job always ends at job 1, which has no road leaving it. The smallest order is `3 5 6 4 2 1`: only 3 and 6 are free at the start, taking 3 frees 5, 5 → 1 still waits for 2, and 2 waits for 4, which waits for 6.

</details>

**2.** In the Dijkstra example, change the road 1 → 3 from 1 minute to 5. What are the new times?

<details><summary>Check the times</summary>

`0 4 5 5 8 -1`. The direct road to stop 2 (4 minutes) now beats 1 → 3 → 2 (7), and stop 4 is best reached through 2 for 5 minutes.

</details>

**3.** Four stops with the roads 2 → 1, 2 → 3 and 4 → 3. What is the fewest flips for a route from 1 to 4?

<details><summary>Check the flips</summary>

Two. Driving 1 → 2 goes against the road 2 → 1 (flip it), 2 → 3 goes along its road, and 3 → 4 goes against 4 → 3 (flip it).

</details>

**4.** Why must the heap test in Dijkstra's algorithm be `d > dist[u]` and not `d >= dist[u]`?

<details><summary>Check the test</summary>

The pair that set a stop's distance has `d == dist[u]`. With `>=` it would be skipped as old, and its roads would never be tried: even the first pair, `(0, source)`, would be thrown away and every stop would stay at −1.

</details>

**5.** Why does a copy go into the map before its neighbours are visited in Clone Graph?

<details><summary>Check the order</summary>

A neighbour of this node can have this node as a neighbour, and its visit looks this node up. If the copy is not in the map yet, that visit makes a second copy, and on a graph with a cycle the copying never ends.

</details>

## Project · A build planner

Read a list of jobs and "before" roads. Print the smallest valid order, or, if the roads have a loop, the jobs that could not be placed. Then add a question: for a chosen job, how many jobs must run before it? (Search backwards along the roads.)

Test the six jobs. Expect the order `2 3 5 1 6 4`. Add the road 1 → 3 and expect the placed jobs `2 6` and the stuck jobs `1 3 4 5`. Reverse every road of the original six and expect the order `1 2 4 5 3 6`. Finally shuffle the order of the roads and check that the answer stays the same.

## Interview questions

> [!interview] Why is "I have seen this node" not enough to detect a cycle in a directed graph?
> Two different paths can reach the same node, and that is not a loop. A loop needs a road back to a node that is still on the current path, so the search keeps a third state for "on the path", and a road to a finished node is ignored.

> [!interview] How do you tell from Kahn's algorithm that a graph has a cycle?
> It places fewer nodes than the graph has. The nodes never placed are on a loop or wait for one, because every node outside such a set eventually has its count reach zero.

> [!interview] How do you get the lexicographically smallest topological order?
> Keep the free nodes in a min-heap instead of a queue. The cost is O(E + V log V).

> [!interview] Why does Dijkstra's algorithm fail with negative edges?
> It declares the closest unfinished node final because any other route would add non-negative minutes to something already at least as far. A negative road breaks that sentence: a longer route can end up shorter.

> [!interview] How do you compute the fewest edge reversals for a path?
> Give each edge cost 0 in its own direction and an extra reverse edge of cost 1. The shortest path from the source to the target counts the edges it drives against, which are exactly the edges to reverse.

> [!interview] What do union by size and path compression buy?
> Union by size keeps every tree at most log₂ n deep. Compression shortens paths that are walked often. Together an operation costs the inverse Ackermann function on average, which is at most 4 for any size you can store.

## Quiz

1. A road 4 → 4 from a job to itself: is it a loop?
2. In Kahn's algorithm, what happens to a job's count when a job in front of it is placed?
3. A map of 6 jobs has 4 placed when Kahn's algorithm stops. What does that tell you?
4. In the heap version of Dijkstra's algorithm, a pair `(9, 2)` comes out while `dist[2]` is 7. What do you do?
5. Why is a zero-minute road allowed in Dijkstra's algorithm but a negative one is not?
6. Two stops have the same root in union-find. What does that mean?

<details><summary>Check all six answers</summary>

1. Yes. The road arrives at a job that is on the path, the job itself, so it is a loop of length one.
2. It goes down by one. At zero the job is free.
3. There is a loop: the 2 jobs never placed are on a loop or wait for one.
4. Skip it. It is an older, longer way to stop 2, and the stop was already given 7.
5. A zero road adds nothing, so the closest unfinished stop still cannot be improved. A negative road can make a farther stop closer.
6. They are in the same group.

</details>

[Take the full 16-question quiz with explanations](/practice/quiz/graphs-3/)

## Glossary

- **Cycle** — a path that returns to its starting vertex.
- **DAG** — a directed graph with no cycle.
- **Topological order** — a list of the vertices in which every arrow points forward.
- **In-degree** — the number of arrows arriving at a vertex.
- **Relax** — improve a distance because a road gives a shorter way.
- **Root** — the stop that names a group in union-find.

## Practice problems for this lecture

| Problem | What to work out | Level | |
|---|---|---|---|
| Topological Sort | The smallest order that respects every arrow | Medium | [Solve it now](/practice/code/topological-sort/) |
| Possibility of Finishing | Whether every course can be taken | Medium | [Solve it now](/practice/code/possibility-of-finishing/) |
| Dijkstra | Fastest times from one stop | Medium | [Solve it now](/practice/code/dijkstra/) |
| Reversing Edges | The fewest roads to flip | Medium | [Solve it now](/practice/code/reversing-edges/) |
| Clone Graph | Copy a graph node by node | Medium | [Solve it now](/practice/code/clone-graph/) |
| Cycle in Directed Graph | Whether a loop exists | Easy | [Solve it now](/practice/code/cycle-in-directed-graph/) |

## Go deeper on the site

- [Lecture 81 on the problem map](/practice/problem-map/#lecture-81)
- [Graphs 1](../07-graphs-1/README.md)
- [Heaps 1](../../06-advanced-dsa-3/09-heaps-1/README.md)
- [Heaps 2](../../06-advanced-dsa-3/10-heaps-2/README.md)
- [Graphs 2](../08-graphs-2/README.md)
- [Graphs 4](../10-graphs-4/README.md)

## Further reading & sources

- [CP-Algorithms · Topological sorting](https://cp-algorithms.com/graph/topological-sort.html)
- [CP-Algorithms · Dijkstra's algorithm](https://cp-algorithms.com/graph/dijkstra.html)
- [CP-Algorithms · Disjoint set union](https://cp-algorithms.com/data_structures/disjoint_set_union.html)

## Next

Previous: [Graphs 2](../08-graphs-2/README.md) · Next: [Graphs 4](../10-graphs-4/README.md) · Track overview: [Track: Advanced DSA 4](../README.md)
