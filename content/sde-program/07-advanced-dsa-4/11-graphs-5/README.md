# Graphs 5

<!-- hero: graphs -->
**Track 07: Advanced DSA 4 · Lecture 83 of 182 · Day 86** · Prerequisites: [Graphs 1](../07-graphs-1/README.md) (lecture 79): BFS, DFS and connected groups; [Graphs 3](../09-graphs-3/README.md) (lecture 81): Dijkstra with a heap and union-find; [Heaps 1](../../06-advanced-dsa-3/09-heaps-1/README.md) (lecture 68): a heap of pairs; [Binary Search 1](../../05-advanced-dsa-2/01-binary-search-1/README.md) (lecture 45): halving a sorted list

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/07-advanced-dsa-4/11-graphs-5.pdf) (15 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Cheapest cable first.** Sort the ten cables and take each one that joins two different groups: five cables, total **15**. Trying every set of five cables means **252** sets.
> 2. **Or grow one tree.** Prim takes the cheapest cable that leaves the tree and reaches the same **15**. On 2,000 towns with a cable for every pair, rescanning all cables each round costs **3,996,001,000** looks.
> 3. **Allow one more stopover.** Floyd-Warshall fills the table of all distances in **125** steps for five towns: 1 to 4 goes from no route to 12 to 9. The stopover town must be the outer loop, or **11** of 300 random maps come out wrong.
> 4. **Settle by cells, not rolls.** In the rolling maze a heap settles **8** stops and finds distance **6**. Counting rolls finds a route of **12** cells.
> 5. **Shrink the question.** A tree's longest path bends at one node (6 for eight nodes, in one pass instead of **64** visits). A depth query is a halving in a sorted level (**8** probes instead of 40 looks). Words form a circle when every letter is balanced and in one group (**720** orders become 26 letters). Every loop here was checked against the slow way: **0 wrong**.

## Roadmap

A phone company has six towns and ten cables it could lay. Buying all ten is wasteful: five are enough to join the towns, so which five are the cheapest? Once the network exists the questions keep coming. How far is every town from every other? Where does a rolling ball stop, how long is a tree's longest path, and can a pile of words be chained into a circle? They look different, and they share a few tools.

After this lecture you will be able to

- Build a cheapest connecting network with Kruskal and with Prim, and say why the cheapest cable leaving a group is safe to take.
- Fill the table of all shortest distances with Floyd-Warshall, in the right loop order, and say when n cubed steps is acceptable.
- Find the shortest distance of a ball that rolls until it hits a wall.
- Find a tree's longest path, answer depth queries on a tree, and decide whether words can form a circle.
- Say, for each problem, what the slow way costs and what one observation removes the cost.

> [!key] Kruskal and Prim build a cheapest connecting network by always taking the cheapest cable that joins two groups, and Floyd-Warshall fills the table of every shortest distance in n cubed steps by allowing one more stopover town per round. Four more graph questions (a rolling maze, a tree's longest path, depth queries and a circle of words) shrink to the same few tools.

## Minimum spanning tree · The cheapest way to connect everything

A **spanning tree** keeps every town and just enough cables to join them: for n towns it has n − 1 cables, and no loop. A **minimum spanning tree** is a spanning tree of the lowest total price. Six towns, ten possible cables, each with a price.

![Six towns numbered 1 to 6 with ten cables and their prices. The cables 1-3 (1), 4-6 (2), 2-5 (3), 3-6 (4) and 2-3 (5) are drawn thick.](images/cables.svg)

*The thick cables are one cheapest network. The numbers are prices.*

### By hand

Pick five cables that join all six towns with the lowest total you can find. Write down the total.

<details><summary>Answer</summary>

15 is the lowest total: 1-3 (1), 4-6 (2), 2-5 (3), 3-6 (4) and 2-3 (5). Cable 1-4 costs 5 as well, but 1 and 4 are already joined through 3 and 6, so it would only close a loop.

</details>

### Step 1 · Try every set of five cables

The slow way tries each set of n − 1 = 5 cables out of ten, keeps the sets that join all six towns, and remembers the cheapest total.

````carousel

```python
# Step 1, the slow way: try every set of five cables
from math import comb

# each cable is (town, town, price)
cables = [(1, 2, 6), (1, 3, 1), (1, 4, 5), (2, 3, 5), (2, 5, 3),
          (3, 4, 5), (3, 5, 6), (3, 6, 4), (4, 6, 2), (5, 6, 6)]


def joins_all(chosen, n):
    # walk from town 1 over the chosen cables only
    seen, todo = {1}, [1]
    while todo:
        u = todo.pop()
        for a, b, w in chosen:
            for x, y in ((a, b), (b, a)):
                if x == u and y not in seen:
                    seen.add(y)
                    todo.append(y)
    return len(seen) == n


tried = trees = 0
best = None
for mask in range(1 << len(cables)):
    chosen = [c for i, c in enumerate(cables) if mask >> i & 1]
    if len(chosen) != 5:
        continue
    tried += 1
    if joins_all(chosen, 6):
        trees += 1
        cost = sum(w for a, b, w in chosen)
        if best is None or cost < best:
            best = cost
print("sets of 5 cables tried:", tried)
print("sets that connect all six towns:", trees)
print("cheapest total:", best)
print("20 towns, 40 cables:", comb(40, 19), "sets")
```

```text
sets of 5 cables tried: 252
sets that connect all six towns: 121
cheapest total: 15
20 towns, 40 cables: 131282408400 sets
```

<!-- slide -->

```javascript
// Step 1, the slow way: try every set of five cables
function comb(n, k) {
  let r = 1;
  for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
  return r;
}

// each cable is [town, town, price]
const cables = [[1, 2, 6], [1, 3, 1], [1, 4, 5], [2, 3, 5], [2, 5, 3],
  [3, 4, 5], [3, 5, 6], [3, 6, 4], [4, 6, 2], [5, 6, 6]];

function joinsAll(chosen, n) {
  // walk from town 1 over the chosen cables only
  const seen = new Set([1]), todo = [1];
  while (todo.length) {
    const u = todo.pop();
    for (const [a, b] of chosen) {
      for (const [x, y] of [[a, b], [b, a]]) {
        if (x === u && !seen.has(y)) {
          seen.add(y);
          todo.push(y);
        }
      }
    }
  }
  return seen.size === n;
}

let tried = 0, trees = 0, best = null;
for (let mask = 0; mask < 1 << cables.length; mask++) {
  const chosen = cables.filter((c, i) => (mask >> i) & 1);
  if (chosen.length !== 5) continue;
  tried++;
  if (joinsAll(chosen, 6)) {
    trees++;
    const cost = chosen.reduce((s, c) => s + c[2], 0);
    if (best === null || cost < best) best = cost;
  }
}
console.log("sets of 5 cables tried:", tried);
console.log("sets that connect all six towns:", trees);
console.log("cheapest total:", best);
console.log("20 towns, 40 cables:", comb(40, 19), "sets");
```

```text
sets of 5 cables tried: 252
sets that connect all six towns: 121
cheapest total: 15
20 towns, 40 cables: 131282408400 sets
```

````

Of 252 sets, 121 join all six towns, and the cheapest costs 15. The count of sets is "10 choose 5". At 20 towns and 40 cables it is 131,282,408,400.

### Step 2 · Cheapest first, a group label for every town

Look at one group of towns that are already joined. The cheapest cable leaving that group is part of some cheapest network. Here is why. Suppose a cheapest network N does not use that cable e. N must still join the group to the rest, so it has some other cable f that leaves the group. Adding e to N closes a loop that passes through both e and f, and removing f breaks the loop again. The result still joins every town, costs no more than N (f cost at least as much as e), and contains e. (If several cables tie for cheapest, each of them belongs to some cheapest network.)

So the greedy rule is safe at every moment: sort the cables by price, go through them once, and take a cable when its two ends are in different groups. A cable inside one group would close a loop, so skip it. Keep a label for every town, and relabel a whole group when two groups join.

| Cable | Price | Groups before | Decision |
|---|---|---|---|
| 1-3 | 1 | {1} {3} | take |
| 4-6 | 2 | {4} {6} | take |
| 2-5 | 3 | {2} {5} | take |
| 3-6 | 4 | {1 3} {4 6} | take, one group of four |
| 1-4 | 5 | both in {1 3 4 6} | skip: a loop |
| 2-3 | 5 | {2 5} {1 3 4 6} | take: five cables, stop |

````carousel

```python
# Step 2: cheapest first, a group label for every town
def kruskal_labels(n, cables):
    label = list(range(n + 1))
    total = changes = 0
    taken = []
    for a, b, w in sorted(cables, key=lambda c: c[2]):
        if label[a] == label[b]:
            continue
        old = label[a]
        for t in range(1, n + 1):
            if label[t] == old:
                label[t] = label[b]
                changes += 1
        total += w
        taken.append((a, b, w))
    return total, taken, changes


cables = [(1, 2, 6), (1, 3, 1), (1, 4, 5), (2, 3, 5), (2, 5, 3),
          (3, 4, 5), (3, 5, 6), (3, 6, 4), (4, 6, 2), (5, 6, 6)]
total, taken, changes = kruskal_labels(6, cables)
print("total", total, "label changes", changes)
for a, b, w in taken:
    print("take", a, b, w)
# a chain of cables 1-2, 2-3, ...: the first group keeps growing
n = 2000
chain = [(i, i + 1, 1) for i in range(1, n)]
print("chain of", n, "towns: label changes",
      kruskal_labels(n, chain)[2])
```

```text
total 15 label changes 7
take 1 3 1
take 4 6 2
take 2 5 3
take 3 6 4
take 2 3 5
chain of 2000 towns: label changes 1999000
```

<!-- slide -->

```javascript
// Step 2: cheapest first, a group label for every town
function kruskalLabels(n, cables) {
  const label = Array.from({ length: n + 1 }, (_, i) => i);
  let total = 0, changes = 0;
  const taken = [];
  const sorted = [...cables].sort((x, y) => x[2] - y[2]);
  for (const [a, b, w] of sorted) {
    if (label[a] === label[b]) continue;
    const old = label[a];
    for (let t = 1; t <= n; t++) {
      if (label[t] === old) {
        label[t] = label[b];
        changes++;
      }
    }
    total += w;
    taken.push([a, b, w]);
  }
  return [total, taken, changes];
}

const cables = [[1, 2, 6], [1, 3, 1], [1, 4, 5], [2, 3, 5], [2, 5, 3],
  [3, 4, 5], [3, 5, 6], [3, 6, 4], [4, 6, 2], [5, 6, 6]];
const [total, taken, changes] = kruskalLabels(6, cables);
console.log("total", total, "label changes", changes);
for (const [a, b, w] of taken) console.log("take", a, b, w);
// a chain of cables 1-2, 2-3, ...: the first group keeps growing
const n = 2000;
const chain = [];
for (let i = 1; i < n; i++) chain.push([i, i + 1, 1]);
console.log("chain of", n, "towns: label changes",
  kruskalLabels(n, chain)[2]);
```

```text
total 15 label changes 7
take 1 3 1
take 4 6 2
take 2 5 3
take 3 6 4
take 2 3 5
chain of 2000 towns: label changes 1999000
```

````

The labels work, but every join may relabel a whole group. On a chain of cables 1-2, 2-3, ... with the first group always the big one, 2,000 towns cost 1,999,000 label changes, and 100,000 towns would cost 4,999,950,000.

### Step 3 · Union-find: join two groups in a few hops

Give each town a pointer to a "parent" town. A group is a tree of pointers, and its **root** points to itself. `find` follows the pointers up to the root; two towns are in the same group when their roots match. Joining two groups points one root at the other, the smaller group under the bigger one. While `find` walks up it also makes each visited town skip to its grandparent ("path halving"), so later walks are shorter. This is the small union-find that [Graphs 3](../09-graphs-3/README.md) teaches in full.

````carousel

```python
# Step 3, the finished version: union-find instead of labels
def find(parent, x, steps):
    # path halving: hop to the grandparent while walking up
    while parent[x] != x:
        parent[x] = parent[parent[x]]
        x = parent[x]
        steps[0] += 1
    return x


def kruskal(n, cables):
    parent = list(range(n + 1))
    size = [1] * (n + 1)
    steps = [0]
    total = 0
    taken = []
    for a, b, w in sorted(cables, key=lambda c: c[2]):
        ra, rb = find(parent, a, steps), find(parent, b, steps)
        if ra == rb:
            continue
        # hang the smaller group under the bigger one
        if size[ra] < size[rb]:
            ra, rb = rb, ra
        parent[rb] = ra
        size[ra] += size[rb]
        total += w
        taken.append((a, b, w))
    return total, taken, steps[0]


cables = [(1, 2, 6), (1, 3, 1), (1, 4, 5), (2, 3, 5), (2, 5, 3),
          (3, 4, 5), (3, 5, 6), (3, 6, 4), (4, 6, 2), (5, 6, 6)]
total, taken, steps = kruskal(6, cables)
print("total", total, "parent steps", steps)
for a, b, w in taken:
    print("take", a, b, w)
n = 100000
chain = [(i, i + 1, 1) for i in range(1, n)]
print("chain of", n, "towns: parent steps", kruskal(n, chain)[2])
```

```text
total 15 parent steps 11
take 1 3 1
take 4 6 2
take 2 5 3
take 3 6 4
take 2 3 5
chain of 100000 towns: parent steps 99998
```

<!-- slide -->

```javascript
// Step 3, the finished version: union-find instead of labels
function find(parent, x, steps) {
  // path halving: hop to the grandparent while walking up
  while (parent[x] !== x) {
    parent[x] = parent[parent[x]];
    x = parent[x];
    steps[0]++;
  }
  return x;
}

function kruskal(n, cables) {
  const parent = Array.from({ length: n + 1 }, (_, i) => i);
  const size = Array(n + 1).fill(1);
  const steps = [0];
  let total = 0;
  const taken = [];
  const sorted = [...cables].sort((x, y) => x[2] - y[2]);
  for (const [a, b, w] of sorted) {
    let ra = find(parent, a, steps), rb = find(parent, b, steps);
    if (ra === rb) continue;
    // hang the smaller group under the bigger one
    if (size[ra] < size[rb]) [ra, rb] = [rb, ra];
    parent[rb] = ra;
    size[ra] += size[rb];
    total += w;
    taken.push([a, b, w]);
  }
  return [total, taken, steps[0]];
}

const cables = [[1, 2, 6], [1, 3, 1], [1, 4, 5], [2, 3, 5], [2, 5, 3],
  [3, 4, 5], [3, 5, 6], [3, 6, 4], [4, 6, 2], [5, 6, 6]];
const [total, taken, steps] = kruskal(6, cables);
console.log("total", total, "parent steps", steps);
for (const [a, b, w] of taken) console.log("take", a, b, w);
const n = 100000;
const chain = [];
for (let i = 1; i < n; i++) chain.push([i, i + 1, 1]);
console.log("chain of", n, "towns: parent steps", kruskal(n, chain)[2]);
```

```text
total 15 parent steps 11
take 1 3 1
take 4 6 2
take 2 5 3
take 3 6 4
take 2 3 5
chain of 100000 towns: parent steps 99998
```

````

On the chain of 100,000 towns the labels would cost almost five billion changes. The pointers took 99,998 steps, about one per cable. Sorting the cables is what remains: O(E log E) for E cables.

The check compares the cheapest total with the sets of Step 1 on 300 random plans, including plans where some town can never be reached (Kruskal takes fewer than n − 1 cables then).

````carousel

```python
def cheapest_by_sets(n, cables):
    # the reference: every set of n - 1 cables, kept if it joins all towns
    best = None
    for mask in range(1 << len(cables)):
        chosen = [c for i, c in enumerate(cables) if mask >> i & 1]
        if len(chosen) != n - 1:
            continue
        seen, todo = {1}, [1]
        while todo:
            u = todo.pop()
            for a, b, w in chosen:
                for x, y in ((a, b), (b, a)):
                    if x == u and y not in seen:
                        seen.add(y)
                        todo.append(y)
        if len(seen) == n:
            cost = sum(w for a, b, w in chosen)
            if best is None or cost < best:
                best = cost
    return best


def find(parent, x):
    while parent[x] != x:
        parent[x] = parent[parent[x]]
        x = parent[x]
    return x


def kruskal(n, cables):
    parent = list(range(n + 1))
    size = [1] * (n + 1)
    total = count = 0
    for a, b, w in sorted(cables, key=lambda c: c[2]):
        ra, rb = find(parent, a), find(parent, b)
        if ra == rb:
            continue
        if size[ra] < size[rb]:
            ra, rb = rb, ra
        parent[rb] = ra
        size[ra] += size[rb]
        total += w
        count += 1
    # fewer than n - 1 cables taken: some towns stay apart
    return total if count == n - 1 else None


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = apart = 0
for _ in range(300):
    n = 1 + rnd(6)
    cables = [(1 + rnd(n), 1 + rnd(n), 1 + rnd(9))
              for _ in range(rnd(10))]
    expect = cheapest_by_sets(n, cables)
    apart += expect is None
    wrong += kruskal(n, cables) != expect
print("300 random cable plans: wrong on", wrong)
print("plans where some town cannot be reached:", apart)
```

```text
300 random cable plans: wrong on 0
plans where some town cannot be reached: 147
```

<!-- slide -->

```javascript
function cheapestBySets(n, cables) {
  // the reference: every set of n - 1 cables, kept if it joins all towns
  let best = null;
  for (let mask = 0; mask < 1 << cables.length; mask++) {
    const chosen = cables.filter((c, i) => (mask >> i) & 1);
    if (chosen.length !== n - 1) continue;
    const seen = new Set([1]), todo = [1];
    while (todo.length) {
      const u = todo.pop();
      for (const [a, b] of chosen) {
        for (const [p, q] of [[a, b], [b, a]]) {
          if (p === u && !seen.has(q)) {
            seen.add(q);
            todo.push(q);
          }
        }
      }
    }
    if (seen.size === n) {
      const cost = chosen.reduce((s, c) => s + c[2], 0);
      if (best === null || cost < best) best = cost;
    }
  }
  return best;
}

function find(parent, x) {
  while (parent[x] !== x) {
    parent[x] = parent[parent[x]];
    x = parent[x];
  }
  return x;
}

function kruskal(n, cables) {
  const parent = Array.from({ length: n + 1 }, (_, i) => i);
  const size = Array(n + 1).fill(1);
  let total = 0, count = 0;
  const sorted = [...cables].sort((p, q) => p[2] - q[2]);
  for (const [a, b, w] of sorted) {
    let ra = find(parent, a), rb = find(parent, b);
    if (ra === rb) continue;
    if (size[ra] < size[rb]) [ra, rb] = [rb, ra];
    parent[rb] = ra;
    size[ra] += size[rb];
    total += w;
    count++;
  }
  // fewer than n - 1 cables taken: some towns stay apart
  return count === n - 1 ? total : null;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrong = 0, apart = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(6);
  const cables = [];
  const count = rnd(10);
  for (let k = 0; k < count; k++)
    cables.push([1 + rnd(n), 1 + rnd(n), 1 + rnd(9)]);
  const expect = cheapestBySets(n, cables);
  if (expect === null) apart++;
  if (kruskal(n, cables) !== expect) wrong++;
}
console.log("300 random cable plans: wrong on", wrong);
console.log("plans where some town cannot be reached:", apart);
```

```text
300 random cable plans: wrong on 0
plans where some town cannot be reached: 147
```

````

> [!pitfall] Equal prices can give different networks with the same total. A test that insists on one particular list of cables is checking the tie rule, not the algorithm. Compare totals.

## Prim · Grow one tree

Kruskal grows many small groups and merges them. Prim grows one tree from a start town: at every step, take the cheapest cable that leaves the tree. It is the same safe rule, applied to the group that holds the start town.

### By hand

Start at town 1. Which cable do you take first, and which town do you add third?

<details><summary>Answer</summary>

The cheapest cable at town 1 is 1-3 (1), so town 3 joins first. The tree {1, 3} now has cables 1-2 (6), 1-4 (5), 2-3 (5), 3-4 (5), 3-5 (6) and 3-6 (4). The cheapest is 3-6, so town 6 joins second and town 4 third (cable 4-6, price 2).

</details>

### Step 1 · Look at every cable in every round

Each round, read all cables, keep those with exactly one end in the tree, and take the cheapest.

````carousel

```python
# Step 1, the slow way: look at every cable in every round
def prim_scan(n, cables, start):
    inside = {start}
    total = looks = 0
    while len(inside) < n:
        best = None
        for a, b, w in cables:
            looks += 1
            # a cable can grow the tree if exactly one end is inside
            if (a in inside) != (b in inside):
                if best is None or w < best[2]:
                    best = (a, b, w)
        if best is None:
            break
        a, b, w = best
        inside.add(a)
        inside.add(b)
        total += w
        print("take", a, b, w)
    return total, looks


cables = [(1, 2, 6), (1, 3, 1), (1, 4, 5), (2, 3, 5), (2, 5, 3),
          (3, 4, 5), (3, 5, 6), (3, 6, 4), (4, 6, 2), (5, 6, 6)]
total, looks = prim_scan(6, cables, 1)
print("total", total, "looks", looks)
# every pair of 2000 towns has a cable
n = 2000
every = n * (n - 1) // 2
print(n, "towns:", (n - 1) * every, "looks")
```

```text
take 1 3 1
take 3 6 4
take 4 6 2
take 2 3 5
take 2 5 3
total 15 looks 50
2000 towns: 3996001000 looks
```

<!-- slide -->

```javascript
// Step 1, the slow way: look at every cable in every round
function primScan(n, cables, start) {
  const inside = new Set([start]);
  let total = 0, looks = 0;
  while (inside.size < n) {
    let best = null;
    for (const [a, b, w] of cables) {
      looks++;
      // a cable can grow the tree if exactly one end is inside
      if (inside.has(a) !== inside.has(b)) {
        if (best === null || w < best[2]) best = [a, b, w];
      }
    }
    if (best === null) break;
    const [a, b, w] = best;
    inside.add(a);
    inside.add(b);
    total += w;
    console.log("take", a, b, w);
  }
  return [total, looks];
}

const cables = [[1, 2, 6], [1, 3, 1], [1, 4, 5], [2, 3, 5], [2, 5, 3],
  [3, 4, 5], [3, 5, 6], [3, 6, 4], [4, 6, 2], [5, 6, 6]];
const [total, looks] = primScan(6, cables, 1);
console.log("total", total, "looks", looks);
// every pair of 2000 towns has a cable
const n = 2000;
const every = (n * (n - 1)) / 2;
console.log(n, "towns:", (n - 1) * every, "looks");
```

```text
take 1 3 1
take 3 6 4
take 4 6 2
take 2 3 5
take 2 5 3
total 15 looks 50
2000 towns: 3996001000 looks
```

````

Ten cables over five rounds is 50 looks. For a full set of cables between 2,000 towns it is 3,996,001,000.

### Step 2 · Keep the border cables in a heap

Only the cables at the town you just added are new. Put them in a heap ordered by price, and take the cheapest one out each round. A cable can go stale: its far end may have joined the tree through another cable while it waited. When a cable comes out and its far end is already inside, skip it.

<!-- play: mst-compare -->

````carousel

```python
import heapq


# Step 2, the finished version: a heap of the cables on the border
def prim(n, cables, start):
    near = [[] for _ in range(n + 1)]
    for a, b, w in cables:
        near[a].append((b, w))
        near[b].append((a, w))
    inside = [False] * (n + 1)
    heap = [(0, start, 0)]
    total = pops = pushes = count = 0
    while heap and count < n:
        w, v, u = heapq.heappop(heap)
        pops += 1
        # the other end may have joined while this cable waited
        if inside[v]:
            continue
        inside[v] = True
        count += 1
        total += w
        if u:
            print("take", u, v, w)
        for t, c in near[v]:
            if not inside[t]:
                heapq.heappush(heap, (c, t, v))
                pushes += 1
    return (total if count == n else None), pushes, pops


cables = [(1, 2, 6), (1, 3, 1), (1, 4, 5), (2, 3, 5), (2, 5, 3),
          (3, 4, 5), (3, 5, 6), (3, 6, 4), (4, 6, 2), (5, 6, 6)]
total, pushes, pops = prim(6, cables, 1)
print("total", total, "pushes", pushes, "pops", pops)
```

```text
take 1 3 1
take 3 6 4
take 6 4 2
take 3 2 5
take 2 5 3
total 15 pushes 10 pops 6
```

<!-- slide -->

```javascript
// A small min-heap of [price, town, from] triples
function less(p, q) {
  return p[0] - q[0] || p[1] - q[1] || p[2] - q[2];
}

function push(h, item) {
  h.push(item);
  let i = h.length - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (less(h[i], h[p]) >= 0) break;
    [h[i], h[p]] = [h[p], h[i]];
    i = p;
  }
}

function pop(h) {
  const top = h[0], last = h.pop();
  if (h.length) {
    h[0] = last;
    let i = 0;
    for (;;) {
      let s = i;
      for (const c of [2 * i + 1, 2 * i + 2])
        if (c < h.length && less(h[c], h[s]) < 0) s = c;
      if (s === i) break;
      [h[i], h[s]] = [h[s], h[i]];
      i = s;
    }
  }
  return top;
}

// Step 2, the finished version: a heap of the cables on the border
function prim(n, cables, start) {
  const near = Array.from({ length: n + 1 }, () => []);
  for (const [a, b, w] of cables) {
    near[a].push([b, w]);
    near[b].push([a, w]);
  }
  const inside = Array(n + 1).fill(false);
  const heap = [[0, start, 0]];
  let total = 0, pops = 0, pushes = 0, count = 0;
  while (heap.length && count < n) {
    const [w, v, u] = pop(heap);
    pops++;
    // the other end may have joined while this cable waited
    if (inside[v]) continue;
    inside[v] = true;
    count++;
    total += w;
    if (u) console.log("take", u, v, w);
    for (const [t, c] of near[v]) {
      if (!inside[t]) {
        push(heap, [c, t, v]);
        pushes++;
      }
    }
  }
  return [count === n ? total : null, pushes, pops];
}

const cables = [[1, 2, 6], [1, 3, 1], [1, 4, 5], [2, 3, 5], [2, 5, 3],
  [3, 4, 5], [3, 5, 6], [3, 6, 4], [4, 6, 2], [5, 6, 6]];
const [total, pushes, pops] = prim(6, cables, 1);
console.log("total", total, "pushes", pushes, "pops", pops);
```

```text
take 1 3 1
take 3 6 4
take 6 4 2
take 3 2 5
take 2 5 3
total 15 pushes 10 pops 6
```

````

Ten pushes and six pops for six towns. In general, each cable is pushed at most twice and the heap costs a log factor: O(E log E) in all.

### Step 3 · When almost every pair has a cable, a table instead of a heap

If the input is a table of prices between every pair, the heap holds millions of entries to answer a question that a scan of n values answers. Keep `best[t]`, the cheapest cable from town t to the tree, pick the smallest `best` among the towns outside, then update `best` from the new town. Two loops of n per round, n rounds: O(n²), with no heap.

````carousel

```python
INF = 10**9


# Step 3: when most pairs have a cable, a table instead of a heap
def prim_table(price):
    n = len(price)
    best = [INF] * n
    inside = [False] * n
    best[0] = 0
    total = looks = 0
    for _ in range(n):
        v = -1
        for t in range(n):
            looks += 1
            if not inside[t] and (v == -1 or best[t] < best[v]):
                v = t
        if best[v] == INF:
            return None, looks
        inside[v] = True
        total += best[v]
        for t in range(n):
            looks += 1
            if not inside[t] and price[v][t] < best[t]:
                best[t] = price[v][t]
    return total, looks


cables = [(1, 2, 6), (1, 3, 1), (1, 4, 5), (2, 3, 5), (2, 5, 3),
          (3, 4, 5), (3, 5, 6), (3, 6, 4), (4, 6, 2), (5, 6, 6)]
price = [[INF] * 6 for _ in range(6)]
for a, b, w in cables:
    price[a - 1][b - 1] = price[b - 1][a - 1] = w
print("total", prim_table(price)[0], "looks", prim_table(price)[1])
n = 2000
print(n, "towns:", 2 * n * n, "looks, no heap")
```

```text
total 15 looks 72
2000 towns: 8000000 looks, no heap
```

<!-- slide -->

```javascript
const INF = 1e9;

// Step 3: when most pairs have a cable, a table instead of a heap
function primTable(price) {
  const n = price.length;
  const best = Array(n).fill(INF);
  const inside = Array(n).fill(false);
  best[0] = 0;
  let total = 0, looks = 0;
  for (let round = 0; round < n; round++) {
    let v = -1;
    for (let t = 0; t < n; t++) {
      looks++;
      if (!inside[t] && (v === -1 || best[t] < best[v])) v = t;
    }
    if (best[v] === INF) return [null, looks];
    inside[v] = true;
    total += best[v];
    for (let t = 0; t < n; t++) {
      looks++;
      if (!inside[t] && price[v][t] < best[t]) best[t] = price[v][t];
    }
  }
  return [total, looks];
}

const cables = [[1, 2, 6], [1, 3, 1], [1, 4, 5], [2, 3, 5], [2, 5, 3],
  [3, 4, 5], [3, 5, 6], [3, 6, 4], [4, 6, 2], [5, 6, 6]];
const price = Array.from({ length: 6 }, () => Array(6).fill(INF));
for (const [a, b, w] of cables) {
  price[a - 1][b - 1] = price[b - 1][a - 1] = w;
}
console.log("total", primTable(price)[0], "looks", primTable(price)[1]);
const n = 2000;
console.log(n, "towns:", 2 * n * n, "looks, no heap");
```

```text
total 15 looks 72
2000 towns: 8000000 looks, no heap
```

````

Both Prim versions and Kruskal must agree on the total. The check compares them on 300 random plans, with duplicate cables, self-loops and unreachable towns.

````carousel

```python
import heapq

INF = 10**9


def find(parent, x):
    while parent[x] != x:
        parent[x] = parent[parent[x]]
        x = parent[x]
    return x


def kruskal(n, cables):
    parent = list(range(n + 1))
    total = count = 0
    for a, b, w in sorted(cables, key=lambda c: c[2]):
        ra, rb = find(parent, a), find(parent, b)
        if ra != rb:
            parent[ra] = rb
            total += w
            count += 1
    return total if count == n - 1 else None


def prim_heap(n, cables):
    near = [[] for _ in range(n + 1)]
    for a, b, w in cables:
        near[a].append((b, w))
        near[b].append((a, w))
    inside = [False] * (n + 1)
    heap = [(0, 1)]
    total = count = 0
    while heap:
        w, v = heapq.heappop(heap)
        if inside[v]:
            continue
        inside[v] = True
        count += 1
        total += w
        for t, c in near[v]:
            if not inside[t]:
                heapq.heappush(heap, (c, t))
    return total if count == n else None


def prim_table(n, cables):
    price = [[INF] * n for _ in range(n)]
    for a, b, w in cables:
        price[a - 1][b - 1] = min(price[a - 1][b - 1], w)
        price[b - 1][a - 1] = min(price[b - 1][a - 1], w)
    best = [INF] * n
    inside = [False] * n
    best[0] = 0
    total = 0
    for _ in range(n):
        v = -1
        for t in range(n):
            if not inside[t] and (v == -1 or best[t] < best[v]):
                v = t
        if best[v] == INF:
            return None
        inside[v] = True
        total += best[v]
        for t in range(n):
            if not inside[t] and price[v][t] < best[t]:
                best[t] = price[v][t]
    return total


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = joined = 0
for _ in range(300):
    n = 1 + rnd(8)
    cables = [(1 + rnd(n), 1 + rnd(n), 1 + rnd(9))
              for _ in range(rnd(16))]
    expect = kruskal(n, cables)
    joined += expect is not None
    wrong += prim_heap(n, cables) != expect
    wrong += prim_table(n, cables) != expect
print("300 random plans, two Prim versions vs Kruskal: wrong on", wrong)
print("plans that connect every town:", joined)
```

```text
300 random plans, two Prim versions vs Kruskal: wrong on 0
plans that connect every town: 163
```

<!-- slide -->

```javascript
const INF = 1e9;

function find(parent, x) {
  while (parent[x] !== x) {
    parent[x] = parent[parent[x]];
    x = parent[x];
  }
  return x;
}

function kruskal(n, cables) {
  const parent = Array.from({ length: n + 1 }, (_, i) => i);
  let total = 0, count = 0;
  const sorted = [...cables].sort((p, q) => p[2] - q[2]);
  for (const [a, b, w] of sorted) {
    const ra = find(parent, a), rb = find(parent, b);
    if (ra !== rb) {
      parent[ra] = rb;
      total += w;
      count++;
    }
  }
  return count === n - 1 ? total : null;
}

function less(p, q) {
  return p[0] - q[0] || p[1] - q[1];
}

function push(h, item) {
  h.push(item);
  let i = h.length - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (less(h[i], h[p]) >= 0) break;
    [h[i], h[p]] = [h[p], h[i]];
    i = p;
  }
}

function pop(h) {
  const top = h[0], last = h.pop();
  if (h.length) {
    h[0] = last;
    let i = 0;
    for (;;) {
      let s = i;
      for (const c of [2 * i + 1, 2 * i + 2])
        if (c < h.length && less(h[c], h[s]) < 0) s = c;
      if (s === i) break;
      [h[i], h[s]] = [h[s], h[i]];
      i = s;
    }
  }
  return top;
}

function primHeap(n, cables) {
  const near = Array.from({ length: n + 1 }, () => []);
  for (const [a, b, w] of cables) {
    near[a].push([b, w]);
    near[b].push([a, w]);
  }
  const inside = Array(n + 1).fill(false);
  const heap = [[0, 1]];
  let total = 0, count = 0;
  while (heap.length) {
    const [w, v] = pop(heap);
    if (inside[v]) continue;
    inside[v] = true;
    count++;
    total += w;
    for (const [t, c] of near[v]) if (!inside[t]) push(heap, [c, t]);
  }
  return count === n ? total : null;
}

function primTable(n, cables) {
  const price = Array.from({ length: n }, () => Array(n).fill(INF));
  for (const [a, b, w] of cables) {
    price[a - 1][b - 1] = Math.min(price[a - 1][b - 1], w);
    price[b - 1][a - 1] = Math.min(price[b - 1][a - 1], w);
  }
  const best = Array(n).fill(INF);
  const inside = Array(n).fill(false);
  best[0] = 0;
  let total = 0;
  for (let round = 0; round < n; round++) {
    let v = -1;
    for (let t = 0; t < n; t++)
      if (!inside[t] && (v === -1 || best[t] < best[v])) v = t;
    if (best[v] === INF) return null;
    inside[v] = true;
    total += best[v];
    for (let t = 0; t < n; t++)
      if (!inside[t] && price[v][t] < best[t]) best[t] = price[v][t];
  }
  return total;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrong = 0, joined = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(8);
  const cables = [];
  const count = rnd(16);
  for (let k = 0; k < count; k++)
    cables.push([1 + rnd(n), 1 + rnd(n), 1 + rnd(9)]);
  const expect = kruskal(n, cables);
  if (expect !== null) joined++;
  if (primHeap(n, cables) !== expect) wrong++;
  if (primTable(n, cables) !== expect) wrong++;
}
console.log("300 random plans, two Prim versions vs Kruskal: wrong on",
  wrong);
console.log("plans that connect every town:", joined);
```

```text
300 random plans, two Prim versions vs Kruskal: wrong on 0
plans that connect every town: 163
```

````

| Choose | When | Cost |
|---|---|---|
| Kruskal | The cables arrive as a list, and sorting them is fine | O(E log E) |
| Prim with a heap | The towns have lists of cables, and the graph is sparse | O(E log E) |
| Prim with a table | A table of prices for every pair (a dense graph) | O(n²) |

[Solve Wire the Campus](/practice/code/wire-the-campus/): a table of cable prices, where 0 means no cable can be laid.

## Floyd-Warshall · Every pair at once

The company now wants the cost of the cheapest route between every pair of towns, and answers to many questions of the form "from town a to town b". Five towns and five two-way roads. Town 5 has no road at all.

![Five towns. Roads 1-2 (4), 2-3 (3), 1-3 (9), 3-4 (2) and 2-4 (8). Town 5 is alone.](images/roads.svg)

*The thick route 1, 2, 3, 4 is the cheapest from 1 to 4.*

### By hand

What is the cheapest route from town 1 to town 4?

<details><summary>Answer</summary>

9, along 1-2-3-4: 4 + 3 + 2. The direct road 1-3 costs 9 alone, and going on to 4 makes 11. The road 2-4 costs 8, so 1-2-4 costs 12.

</details>

### Step 1 · A fresh search from every town

Start at one town. Go over every road in both directions, lower any distance that gets lower, and repeat the sweep until nothing changes. Do this from each town in turn, and count how many roads were looked at.

````carousel

```python
# Step 1, the slow way: a fresh search from every town
INF = 10**9


def from_one_town(n, roads, s):
    d = [INF] * (n + 1)
    d[s] = 0
    checks = 0
    changed = True
    while changed:
        changed = False
        for a, b, w in roads:
            for x, y in ((a, b), (b, a)):
                checks += 1
                if d[x] + w < d[y]:
                    d[y] = d[x] + w
                    changed = True
    return d, checks


roads = [(1, 2, 4), (2, 3, 3), (1, 3, 9), (3, 4, 2), (2, 4, 8)]
n = 5
total = 0
for s in range(1, n + 1):
    d, checks = from_one_town(n, roads, s)
    total += checks
    print(*[v if v < INF else -1 for v in d[1:]])
print("checks", total)
# 40 towns, a road between every pair
m = 40
every = [(a, b, 1 + (a * 7 + b * 3) % 10)
         for a in range(1, m + 1) for b in range(a + 1, m + 1)]
big = sum(from_one_town(m, every, s)[1] for s in range(1, m + 1))
print(m, "towns, every pair:", big, "checks; n cubed is", m ** 3)
```

```text
0 4 7 9 -1
4 0 3 5 -1
7 3 0 2 -1
9 5 2 0 -1
-1 -1 -1 -1 0
checks 120
40 towns, every pair: 195000 checks; n cubed is 64000
```

<!-- slide -->

```javascript
// Step 1, the slow way: a fresh search from every town
const INF = 1e9;

function fromOneTown(n, roads, s) {
  const d = Array(n + 1).fill(INF);
  d[s] = 0;
  let checks = 0, changed = true;
  while (changed) {
    changed = false;
    for (const [a, b, w] of roads) {
      for (const [x, y] of [[a, b], [b, a]]) {
        checks++;
        if (d[x] + w < d[y]) {
          d[y] = d[x] + w;
          changed = true;
        }
      }
    }
  }
  return [d, checks];
}

const roads = [[1, 2, 4], [2, 3, 3], [1, 3, 9], [3, 4, 2], [2, 4, 8]];
const n = 5;
let total = 0;
for (let s = 1; s <= n; s++) {
  const [d, checks] = fromOneTown(n, roads, s);
  total += checks;
  console.log(...d.slice(1).map((v) => (v < INF ? v : -1)));
}
console.log("checks", total);
// 40 towns, a road between every pair
const m = 40;
const every = [];
for (let a = 1; a <= m; a++)
  for (let b = a + 1; b <= m; b++)
    every.push([a, b, 1 + ((a * 7 + b * 3) % 10)]);
let big = 0;
for (let s = 1; s <= m; s++) big += fromOneTown(m, every, s)[1];
console.log(m, "towns, every pair:", big, "checks; n cubed is", m ** 3);
```

```text
0 4 7 9 -1
4 0 3 5 -1
7 3 0 2 -1
9 5 2 0 -1
-1 -1 -1 -1 0
checks 120
40 towns, every pair: 195000 checks; n cubed is 64000
```

````

On this tiny sparse map the searches make 120 road checks, close to the 125 steps of the finished table. On a map where every pair of 40 towns has a road, they make 195,000 checks, three times the 64,000 of the table. If a map is large and sparse, one Dijkstra search per town is cheaper than the table; the table wins on code size and on dense maps.

### Step 2 · Allow one more stopover town each round

Look at the cheapest route from i to j that may only use the towns 1 to k as stopovers (the towns in the middle). Either it does not use town k, or it uses k exactly once. If it uses k, it is a route from i to k followed by a route from k to j, and both of those use only the towns 1 to k − 1. So the new table is the old one, improved by `d[i][k] + d[k][j]` wherever that is smaller. Start with only the direct roads (no stopovers allowed), and go through k = 1, 2, 3, ... n. After the last round every town may be a stopover, so the table holds the true distances.

| Round k | Stopovers allowed | Cost from 1 to 4 |
|---|---|---|
| 0 | none | no route |
| 1 | town 1 | no route |
| 2 | towns 1, 2 | 12 (1-2, then 2-4) |
| 3 | towns 1 to 3 | 9 (1-2, 2-3, 3-4) |
| 4, 5 | towns 1 to 4, 1 to 5 | 9 |

The table can be improved in place, because round k never changes row k or column k (a route through k to k gains nothing). The program prints the cost of 1 to 4 after each round, the final table and a few queries.

<!-- play: floyd-rounds -->

````carousel

```python
INF = 10**9


# Step 2, the finished version: allow one more middle town each round
def floyd(n, roads, watch):
    d = [[INF] * (n + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        d[i][i] = 0
    for a, b, w in roads:
        d[a][b] = min(d[a][b], w)
        d[b][a] = min(d[b][a], w)
    start, goal = watch
    seen = [d[start][goal]]
    steps = 0
    for k in range(1, n + 1):
        for i in range(1, n + 1):
            for j in range(1, n + 1):
                steps += 1
                if d[i][k] + d[k][j] < d[i][j]:
                    d[i][j] = d[i][k] + d[k][j]
        seen.append(d[start][goal])
    return d, steps, seen


roads = [(1, 2, 4), (2, 3, 3), (1, 3, 9), (3, 4, 2), (2, 4, 8)]
d, steps, seen = floyd(5, roads, (1, 4))
# distance 1 to 4 with 0, 1, 2, ... middle towns allowed
print(*[v if v < INF else -1 for v in seen])
for i in range(1, 6):
    print(*[v if v < INF else -1 for v in d[i][1:]])
print("steps", steps)
for a, b in [(1, 4), (5, 1), (3, 3), (2, 4)]:
    print("from", a, "to", b, ":", d[a][b] if d[a][b] < INF else -1)
```

```text
-1 -1 12 9 9 9
0 4 7 9 -1
4 0 3 5 -1
7 3 0 2 -1
9 5 2 0 -1
-1 -1 -1 -1 0
steps 125
from 1 to 4 : 9
from 5 to 1 : -1
from 3 to 3 : 0
from 2 to 4 : 5
```

<!-- slide -->

```javascript
const INF = 1e9;

// Step 2, the finished version: allow one more middle town each round
function floyd(n, roads, watch) {
  const d = Array.from({ length: n + 1 }, () => Array(n + 1).fill(INF));
  for (let i = 1; i <= n; i++) d[i][i] = 0;
  for (const [a, b, w] of roads) {
    d[a][b] = Math.min(d[a][b], w);
    d[b][a] = Math.min(d[b][a], w);
  }
  const [start, goal] = watch;
  const seen = [d[start][goal]];
  let steps = 0;
  for (let k = 1; k <= n; k++) {
    for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= n; j++) {
        steps++;
        if (d[i][k] + d[k][j] < d[i][j]) d[i][j] = d[i][k] + d[k][j];
      }
    }
    seen.push(d[start][goal]);
  }
  return [d, steps, seen];
}

const roads = [[1, 2, 4], [2, 3, 3], [1, 3, 9], [3, 4, 2], [2, 4, 8]];
const [d, steps, seen] = floyd(5, roads, [1, 4]);
const show = (v) => (v < INF ? v : -1);
// distance 1 to 4 with 0, 1, 2, ... middle towns allowed
console.log(...seen.map(show));
for (let i = 1; i <= 5; i++) console.log(...d[i].slice(1).map(show));
console.log("steps", steps);
for (const [a, b] of [[1, 4], [5, 1], [3, 3], [2, 4]])
  console.log("from", a, "to", b, ":", show(d[a][b]));
```

```text
-1 -1 12 9 9 9
0 4 7 9 -1
4 0 3 5 -1
7 3 0 2 -1
9 5 2 0 -1
-1 -1 -1 -1 0
steps 125
from 1 to 4 : 9
from 5 to 1 : -1
from 3 to 3 : 0
from 2 to 4 : 5
```

````

Five towns means 5 × 5 × 5 = 125 steps. A **query** now costs one look at the table: `d[a][b]`, with −1 shown for a pair that no road joins.

The check compares the table with the searches of Step 1 on 300 random road maps. It also moves the middle town to the innermost loop, which looks like the same three loops and is not the same algorithm.

````carousel

```python
INF = 10**9


def table(n, roads):
    d = [[INF] * (n + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        d[i][i] = 0
    for a, b, w in roads:
        d[a][b] = min(d[a][b], w)
        d[b][a] = min(d[b][a], w)
    return d


def from_every_town(n, roads):
    # the reference: relax every road until nothing improves
    d = table(n, [])
    for s in range(1, n + 1):
        changed = True
        while changed:
            changed = False
            for a, b, w in roads:
                for x, y in ((a, b), (b, a)):
                    if d[s][x] + w < d[s][y]:
                        d[s][y] = d[s][x] + w
                        changed = True
    return d


def floyd(n, roads):
    d = table(n, roads)
    for k in range(1, n + 1):
        for i in range(1, n + 1):
            for j in range(1, n + 1):
                d[i][j] = min(d[i][j], d[i][k] + d[k][j])
    return d


def floyd_k_inside(n, roads):
    # the same three loops with the middle town innermost: wrong
    d = table(n, roads)
    for i in range(1, n + 1):
        for j in range(1, n + 1):
            for k in range(1, n + 1):
                d[i][j] = min(d[i][j], d[i][k] + d[k][j])
    return d


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = misordered = 0
for _ in range(300):
    n = 1 + rnd(6)
    roads = [(1 + rnd(n), 1 + rnd(n), 1 + rnd(9))
             for _ in range(rnd(10))]
    expect = from_every_town(n, roads)
    wrong += floyd(n, roads) != expect
    misordered += floyd_k_inside(n, roads) != expect
print("300 random road maps: wrong on", wrong)
print("with the middle town in the innermost loop: wrong on", misordered)
for n in (100, 400):
    print(n, "towns:", n ** 3, "steps")
```

```text
300 random road maps: wrong on 0
with the middle town in the innermost loop: wrong on 11
100 towns: 1000000 steps
400 towns: 64000000 steps
```

<!-- slide -->

```javascript
const INF = 1e9;

function table(n, roads) {
  const d = Array.from({ length: n + 1 }, () => Array(n + 1).fill(INF));
  for (let i = 1; i <= n; i++) d[i][i] = 0;
  for (const [a, b, w] of roads) {
    d[a][b] = Math.min(d[a][b], w);
    d[b][a] = Math.min(d[b][a], w);
  }
  return d;
}

function fromEveryTown(n, roads) {
  // the reference: relax every road until nothing improves
  const d = table(n, []);
  for (let s = 1; s <= n; s++) {
    let changed = true;
    while (changed) {
      changed = false;
      for (const [a, b, w] of roads) {
        for (const [p, q] of [[a, b], [b, a]]) {
          if (d[s][p] + w < d[s][q]) {
            d[s][q] = d[s][p] + w;
            changed = true;
          }
        }
      }
    }
  }
  return d;
}

function floyd(n, roads) {
  const d = table(n, roads);
  for (let k = 1; k <= n; k++)
    for (let i = 1; i <= n; i++)
      for (let j = 1; j <= n; j++)
        d[i][j] = Math.min(d[i][j], d[i][k] + d[k][j]);
  return d;
}

function floydKInside(n, roads) {
  // the same three loops with the middle town innermost: wrong
  const d = table(n, roads);
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= n; j++)
      for (let k = 1; k <= n; k++)
        d[i][j] = Math.min(d[i][j], d[i][k] + d[k][j]);
  return d;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrong = 0, misordered = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(6);
  const roads = [];
  const count = rnd(10);
  for (let k = 0; k < count; k++)
    roads.push([1 + rnd(n), 1 + rnd(n), 1 + rnd(9)]);
  const expect = JSON.stringify(fromEveryTown(n, roads));
  if (JSON.stringify(floyd(n, roads)) !== expect) wrong++;
  if (JSON.stringify(floydKInside(n, roads)) !== expect) misordered++;
}
console.log("300 random road maps: wrong on", wrong);
console.log("with the middle town in the innermost loop: wrong on",
  misordered);
for (const n of [100, 400]) console.log(n, "towns:", n ** 3, "steps");
```

```text
300 random road maps: wrong on 0
with the middle town in the innermost loop: wrong on 11
100 towns: 1000000 steps
400 towns: 64000000 steps
```

````

The cost of the finished table is n cubed: 1,000,000 steps at 100 towns and 64,000,000 at 400.

> [!pitfall] The stopover loop must be the outer loop. With the middle town innermost, each pair is finished from the table as it stands at that moment, before the other pairs have used the same stopover, so a route that needs two stopovers in a row can be missed. 11 of the 300 maps come out wrong.

Floyd-Warshall also works with negative road costs, as long as no loop of roads adds up to less than zero (a negative loop can be cut as often as you like). The problems here have positive costs only.

[Solve Floyd Warshall Algorithm](/practice/code/floyd-warshall-algorithm/): the table for one-way roads. [Solve Sheldon and Pair of Cities](/practice/code/sheldon-and-pair-of-cities/): many distance questions on one two-way map.

## Shortest Distance in a Maze · A ball that rolls

A ball in a maze cannot stop where it likes: once it is pushed up, down, left or right, it rolls until the next cell is a wall or the edge, and only then rests. The distance of a route is the number of cells the ball enters. The ball must come to rest on G.

![A maze of five rows and six columns. S is at the top right and G is in the bottom row. The route left, down, left, down is drawn.](images/maze.svg)

*Dark squares are walls. The drawn route covers 1 + 3 + 1 + 1 = 6 cells.*

### By hand

From S roll the ball left, then down. Where does it rest after each roll, and how many cells has it covered in total?

<details><summary>Answer</summary>

Left from the top-right corner it enters one cell and rests in row 0, column 4, because column 3 of row 0 is a wall. Down from there it enters rows 1, 2 and 3 and rests in row 3, column 4, because row 4 column 4 is a wall. That is 1 + 3 = 4 cells.

</details>

### Step 1 · Sweep over every known stop until nothing improves

The places where the ball can rest are the nodes, and one roll from a stop is an edge whose cost is the cells it covers. Keep a distance for every stop found so far. Sweep over all of them, roll each in four directions, and lower distances, until a whole sweep changes nothing.

````carousel

```python
# Step 1, the slow way: sweep over every known stop until none improves
DIRS = ((-1, 0), (1, 0), (0, -1), (0, 1))


def roll(maze, r, c, dr, dc):
    # slide until the next cell is a wall or the edge
    rows, cols = len(maze), len(maze[0])
    n = 0
    while True:
        nr, nc = r + dr, c + dc
        if not (0 <= nr < rows and 0 <= nc < cols):
            break
        if maze[nr][nc] == "1":
            break
        r, c, n = nr, nc, n + 1
    return r, c, n


def sweep_all(maze, start):
    dist = {start: 0}
    sweeps = rolls = 0
    changed = True
    while changed:
        changed = False
        sweeps += 1
        for (r, c), d in list(dist.items()):
            for dr, dc in DIRS:
                rolls += 1
                nr, nc, n = roll(maze, r, c, dr, dc)
                if n and d + n < dist.get((nr, nc), 10**9):
                    dist[(nr, nc)] = d + n
                    changed = True
    return dist, sweeps, rolls


maze = ["001100", "000000", "000001", "001000", "000010"]
dist, sweeps, rolls = sweep_all(maze, (0, 5))
print("distance to (4, 3):", dist.get((4, 3), -1))
print("stops", len(dist), "sweeps", sweeps, "rolls", rolls)
# 30 by 30, a wall wherever (7r + 13c) is a multiple of 11
big = ["".join("1" if (7 * r + 13 * c) % 11 == 0 else "0"
               for c in range(30)) for r in range(30)]
dist, sweeps, rolls = sweep_all(big, (0, 1))
print("30 by 30: stops", len(dist), "sweeps", sweeps, "rolls", rolls)
```

```text
distance to (4, 3): 6
stops 14 sweeps 6 rolls 180
30 by 30: stops 343 sweeps 28 rolls 20776
```

<!-- slide -->

```javascript
// Step 1, the slow way: sweep over every known stop until none improves
const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

function roll(maze, r, c, dr, dc) {
  // slide until the next cell is a wall or the edge
  const rows = maze.length, cols = maze[0].length;
  let n = 0;
  for (;;) {
    const nr = r + dr, nc = c + dc;
    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) break;
    if (maze[nr][nc] === "1") break;
    r = nr;
    c = nc;
    n++;
  }
  return [r, c, n];
}

function sweepAll(maze, start) {
  const dist = new Map([[start.join(), 0]]);
  let sweeps = 0, rolls = 0, changed = true;
  while (changed) {
    changed = false;
    sweeps++;
    for (const [key, d] of [...dist]) {
      const [r, c] = key.split(",").map(Number);
      for (const [dr, dc] of DIRS) {
        rolls++;
        const [nr, nc, n] = roll(maze, r, c, dr, dc);
        const old = dist.has([nr, nc].join()) ? dist.get([nr, nc].join())
          : 1e9;
        if (n && d + n < old) {
          dist.set([nr, nc].join(), d + n);
          changed = true;
        }
      }
    }
  }
  return [dist, sweeps, rolls];
}

const maze = ["001100", "000000", "000001", "001000", "000010"];
let [dist, sweeps, rolls] = sweepAll(maze, [0, 5]);
console.log("distance to (4, 3):", dist.get("4,3") ?? -1);
console.log("stops", dist.size, "sweeps", sweeps, "rolls", rolls);
// 30 by 30, a wall wherever (7r + 13c) is a multiple of 11
const big = [];
for (let r = 0; r < 30; r++) {
  let row = "";
  for (let c = 0; c < 30; c++)
    row += (7 * r + 13 * c) % 11 === 0 ? "1" : "0";
  big.push(row);
}
[dist, sweeps, rolls] = sweepAll(big, [0, 1]);
console.log("30 by 30: stops", dist.size, "sweeps", sweeps, "rolls", rolls);
```

```text
distance to (4, 3): 6
stops 14 sweeps 6 rolls 180
30 by 30: stops 343 sweeps 28 rolls 20776
```

````

The five-by-six maze has 14 stops, needs 6 sweeps and tries 180 rolls. A 30 by 30 maze with a pattern of walls has 343 stops and needs 20,776 rolls.

### Step 2 · Settle the closest stop first

The edge costs differ, so a queue is not enough: the first time a stop is reached is not always the cheapest. This is the shape [Dijkstra's algorithm](../09-graphs-3/README.md) was made for. Keep the stops that are known but not settled in a heap ordered by distance. Take out the closest. Its distance is final, because every other stop in the heap is at least as far, and costs are never negative. Roll it in four directions and offer each stop it reaches. When the goal comes out of the heap as a stop, its distance is the answer. A ball that rolls past G does not count: G has to come out of the heap.

<!-- play: maze-roll -->

````carousel

```python
import heapq

DIRS = ((-1, 0), (1, 0), (0, -1), (0, 1))


def roll(maze, r, c, dr, dc):
    # slide until the next cell is a wall or the edge
    rows, cols = len(maze), len(maze[0])
    n = 0
    while True:
        nr, nc = r + dr, c + dc
        if not (0 <= nr < rows and 0 <= nc < cols):
            break
        if maze[nr][nc] == "1":
            break
        r, c, n = nr, nc, n + 1
    return r, c, n


# Step 2, the finished version: always settle the closest stop next
def shortest_roll(maze, start, goal):
    best = {start: 0}
    heap = [(0, start[0], start[1])]
    settled = rolls = 0
    while heap:
        d, r, c = heapq.heappop(heap)
        # an older, longer entry for a stop that is already settled
        if d > best[(r, c)]:
            continue
        settled += 1
        if (r, c) == goal:
            return d, settled, rolls
        for dr, dc in DIRS:
            rolls += 1
            nr, nc, n = roll(maze, r, c, dr, dc)
            if n and d + n < best.get((nr, nc), 10**9):
                best[(nr, nc)] = d + n
                heapq.heappush(heap, (d + n, nr, nc))
    return -1, settled, rolls


maze = ["001100", "000000", "000001", "001000", "000010"]
print(shortest_roll(maze, (0, 5), (4, 3)))
# the same 30 by 30 maze as before, to the far corner
big = ["".join("1" if (7 * r + 13 * c) % 11 == 0 else "0"
               for c in range(30)) for r in range(30)]
print(shortest_roll(big, (0, 1), (29, 29)))
```

```text
(6, 8, 28)
(59, 189, 752)
```

<!-- slide -->

```javascript
const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

function roll(maze, r, c, dr, dc) {
  // slide until the next cell is a wall or the edge
  const rows = maze.length, cols = maze[0].length;
  let n = 0;
  for (;;) {
    const nr = r + dr, nc = c + dc;
    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) break;
    if (maze[nr][nc] === "1") break;
    r = nr;
    c = nc;
    n++;
  }
  return [r, c, n];
}

function less(p, q) {
  return p[0] - q[0] || p[1] - q[1] || p[2] - q[2];
}

function push(h, item) {
  h.push(item);
  let i = h.length - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (less(h[i], h[p]) >= 0) break;
    [h[i], h[p]] = [h[p], h[i]];
    i = p;
  }
}

function pop(h) {
  const top = h[0], last = h.pop();
  if (h.length) {
    h[0] = last;
    let i = 0;
    for (;;) {
      let s = i;
      for (const c of [2 * i + 1, 2 * i + 2])
        if (c < h.length && less(h[c], h[s]) < 0) s = c;
      if (s === i) break;
      [h[i], h[s]] = [h[s], h[i]];
      i = s;
    }
  }
  return top;
}

// Step 2, the finished version: always settle the closest stop next
function shortestRoll(maze, start, goal) {
  const best = new Map([[start.join(), 0]]);
  const heap = [[0, start[0], start[1]]];
  let settled = 0, rolls = 0;
  while (heap.length) {
    const [d, r, c] = pop(heap);
    // an older, longer entry for a stop that is already settled
    if (d > best.get([r, c].join())) continue;
    settled++;
    if (r === goal[0] && c === goal[1]) return [d, settled, rolls];
    for (const [dr, dc] of DIRS) {
      rolls++;
      const [nr, nc, n] = roll(maze, r, c, dr, dc);
      const key = [nr, nc].join();
      if (n && d + n < (best.has(key) ? best.get(key) : 1e9)) {
        best.set(key, d + n);
        push(heap, [d + n, nr, nc]);
      }
    }
  }
  return [-1, settled, rolls];
}

const show = (t) => "(" + t.join(", ") + ")";
const maze = ["001100", "000000", "000001", "001000", "000010"];
console.log(show(shortestRoll(maze, [0, 5], [4, 3])));
// the same 30 by 30 maze as before, to the far corner
const big = [];
for (let r = 0; r < 30; r++) {
  let row = "";
  for (let c = 0; c < 30; c++)
    row += (7 * r + 13 * c) % 11 === 0 ? "1" : "0";
  big.push(row);
}
console.log(show(shortestRoll(big, [0, 1], [29, 29])));
```

```text
(6, 8, 28)
(59, 189, 752)
```

````

The first number is the distance, the second the number of settled stops, the third the rolls tried: the ball tries four directions at each of the 7 stops it settles before the goal. On the 30 by 30 maze the heap settles 189 stops and tries 752 rolls to reach the far corner at distance 59, where the sweeps needed 20,776 to settle every stop.

The check compares the heap with the sweeps on 300 random mazes. It also tries the tempting wrong rule: a queue that counts rolls, because it is the right tool when each move costs one.

````carousel

```python
import heapq
from collections import deque

DIRS = ((-1, 0), (1, 0), (0, -1), (0, 1))


def roll(maze, r, c, dr, dc):
    rows, cols = len(maze), len(maze[0])
    n = 0
    while True:
        nr, nc = r + dr, c + dc
        if not (0 <= nr < rows and 0 <= nc < cols):
            break
        if maze[nr][nc] == "1":
            break
        r, c, n = nr, nc, n + 1
    return r, c, n


def sweep_all(maze, start, goal):
    # the reference: sweep over every known stop until none improves
    dist = {start: 0}
    changed = True
    while changed:
        changed = False
        for (r, c), d in list(dist.items()):
            for dr, dc in DIRS:
                nr, nc, n = roll(maze, r, c, dr, dc)
                if n and d + n < dist.get((nr, nc), 10**9):
                    dist[(nr, nc)] = d + n
                    changed = True
    return dist.get(goal, -1)


def shortest_roll(maze, start, goal):
    best = {start: 0}
    heap = [(0, start[0], start[1])]
    while heap:
        d, r, c = heapq.heappop(heap)
        if d > best[(r, c)]:
            continue
        if (r, c) == goal:
            return d
        for dr, dc in DIRS:
            nr, nc, n = roll(maze, r, c, dr, dc)
            if n and d + n < best.get((nr, nc), 10**9):
                best[(nr, nc)] = d + n
                heapq.heappush(heap, (d + n, nr, nc))
    return -1


def fewest_rolls(maze, start, goal):
    # the tempting rule: a queue that counts rolls, then adds the cells
    parent = {start: None}
    queue = deque([start])
    while queue:
        r, c = queue.popleft()
        for dr, dc in DIRS:
            nr, nc, n = roll(maze, r, c, dr, dc)
            if n and (nr, nc) not in parent:
                parent[(nr, nc)] = ((r, c), n)
                queue.append((nr, nc))
    if goal not in parent:
        return -1
    total, at = 0, goal
    while parent[at]:
        at, n = parent[at]
        total += n
    return total


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = tempting = reached = 0
for _ in range(300):
    rows, cols = 4 + rnd(4), 5 + rnd(4)
    maze = [["1" if rnd(10) < 3 else "0" for _ in range(cols)]
            for _ in range(rows)]
    start = (rnd(rows), rnd(cols))
    goal = (rnd(rows), rnd(cols))
    maze[start[0]][start[1]] = maze[goal[0]][goal[1]] = "0"
    expect = sweep_all(maze, start, goal)
    reached += expect > 0
    wrong += shortest_roll(maze, start, goal) != expect
    tempting += fewest_rolls(maze, start, goal) != expect
print("300 random mazes: wrong on", wrong, "; routes found:", reached)
print("counting rolls first and cells after: wrong on", tempting)
lecture = ["001100", "000000", "000001", "001000", "000010"]
print("the lecture's maze: fewest rolls first covers",
      fewest_rolls(lecture, (0, 5), (4, 3)), "cells; the shortest is",
      shortest_roll(lecture, (0, 5), (4, 3)))
```

```text
300 random mazes: wrong on 0 ; routes found: 109
counting rolls first and cells after: wrong on 3
the lecture's maze: fewest rolls first covers 12 cells; the shortest is 6
```

<!-- slide -->

```javascript
const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

function roll(maze, r, c, dr, dc) {
  const rows = maze.length, cols = maze[0].length;
  let n = 0;
  for (;;) {
    const nr = r + dr, nc = c + dc;
    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) break;
    if (maze[nr][nc] === "1") break;
    r = nr;
    c = nc;
    n++;
  }
  return [r, c, n];
}

function sweepAll(maze, start, goal) {
  // the reference: sweep over every known stop until none improves
  const dist = new Map([[start.join(), 0]]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const [key, d] of [...dist]) {
      const [r, c] = key.split(",").map(Number);
      for (const [dr, dc] of DIRS) {
        const [nr, nc, n] = roll(maze, r, c, dr, dc);
        const k = [nr, nc].join();
        if (n && d + n < (dist.has(k) ? dist.get(k) : 1e9)) {
          dist.set(k, d + n);
          changed = true;
        }
      }
    }
  }
  return dist.has(goal.join()) ? dist.get(goal.join()) : -1;
}

function less(p, q) {
  return p[0] - q[0] || p[1] - q[1] || p[2] - q[2];
}

function push(h, item) {
  h.push(item);
  let i = h.length - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (less(h[i], h[p]) >= 0) break;
    [h[i], h[p]] = [h[p], h[i]];
    i = p;
  }
}

function pop(h) {
  const top = h[0], last = h.pop();
  if (h.length) {
    h[0] = last;
    let i = 0;
    for (;;) {
      let s = i;
      for (const c of [2 * i + 1, 2 * i + 2])
        if (c < h.length && less(h[c], h[s]) < 0) s = c;
      if (s === i) break;
      [h[i], h[s]] = [h[s], h[i]];
      i = s;
    }
  }
  return top;
}

function shortestRoll(maze, start, goal) {
  const best = new Map([[start.join(), 0]]);
  const heap = [[0, start[0], start[1]]];
  while (heap.length) {
    const [d, r, c] = pop(heap);
    if (d > best.get([r, c].join())) continue;
    if (r === goal[0] && c === goal[1]) return d;
    for (const [dr, dc] of DIRS) {
      const [nr, nc, n] = roll(maze, r, c, dr, dc);
      const k = [nr, nc].join();
      if (n && d + n < (best.has(k) ? best.get(k) : 1e9)) {
        best.set(k, d + n);
        push(heap, [d + n, nr, nc]);
      }
    }
  }
  return -1;
}

function fewestRolls(maze, start, goal) {
  // the tempting rule: a queue that counts rolls, then adds the cells
  const parent = new Map([[start.join(), null]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const [r, c] = queue[head];
    for (const [dr, dc] of DIRS) {
      const [nr, nc, n] = roll(maze, r, c, dr, dc);
      const k = [nr, nc].join();
      if (n && !parent.has(k)) {
        parent.set(k, [[r, c], n]);
        queue.push([nr, nc]);
      }
    }
  }
  if (!parent.has(goal.join())) return -1;
  let total = 0, at = goal.join();
  while (parent.get(at)) {
    const [from, n] = parent.get(at);
    at = from.join();
    total += n;
  }
  return total;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrong = 0, tempting = 0, reached = 0;
for (let t = 0; t < 300; t++) {
  const rows = 4 + rnd(4), cols = 5 + rnd(4);
  const maze = [];
  for (let r = 0; r < rows; r++) {
    const row = [];
    for (let c = 0; c < cols; c++) row.push(rnd(10) < 3 ? "1" : "0");
    maze.push(row);
  }
  const start = [rnd(rows), rnd(cols)];
  const goal = [rnd(rows), rnd(cols)];
  maze[start[0]][start[1]] = maze[goal[0]][goal[1]] = "0";
  const expect = sweepAll(maze, start, goal);
  if (expect > 0) reached++;
  if (shortestRoll(maze, start, goal) !== expect) wrong++;
  if (fewestRolls(maze, start, goal) !== expect) tempting++;
}
console.log("300 random mazes: wrong on", wrong, "; routes found:",
  reached);
console.log("counting rolls first and cells after: wrong on", tempting);
const lecture = ["001100", "000000", "000001", "001000", "000010"];
console.log("the lecture's maze: fewest rolls first covers",
  fewestRolls(lecture, [0, 5], [4, 3]), "cells; the shortest is",
  shortestRoll(lecture, [0, 5], [4, 3]));
```

```text
300 random mazes: wrong on 0 ; routes found: 109
counting rolls first and cells after: wrong on 3
the lecture's maze: fewest rolls first covers 12 cells; the shortest is 6
```

````

> [!pitfall] A breadth-first search finds the route with the fewest rolls, and the fewest rolls is not the fewest cells. On the lecture's maze the fewest-rolls route has 4 rolls and covers 12 cells; the shortest has 6 cells. The queue is right only when every edge costs the same.

[Solve Shortest Distance in a Maze](/practice/code/shortest-distance-in-a-maze/).

## Largest Distance between nodes of a Tree · Where the path bends

A tree is given by parent links: `parent[i]` is the parent of node i, and the root has −1. The distance between two nodes is the number of edges on the path between them. Which two nodes are the farthest apart?

![A tree of eight nodes. Node 0 has one child, 1. Node 1 has children 2 and 3. Chains 2, 4, 6 and 3, 5, 7 hang below. The path from 6 to 7 is thick.](images/tree.svg)

*The longest path runs from 6 up to node 1 and down to 7. It does not touch the root.*

### By hand

Find the longest path in the tree of the picture, given by `parent = [-1, 0, 1, 1, 2, 3, 4, 5]`. How many edges does it have? Does it pass through the root?

<details><summary>Answer</summary>

6 edges: 6, 4, 2, 1, 3, 5, 7. It does not pass through the root, 0. A path that went through the root would have at most 4 edges here (0, 1, 3, 5, 7).

</details>

### Step 1 · A search from every node

Build the neighbours of each node (a parent and its children are neighbours), run a breadth-first search from every node, and keep the largest distance seen.

````carousel

```python
# Step 1, the slow way: a search from every node
from collections import deque


def distances_from(near, s):
    dist = {s: 0}
    queue = deque([s])
    while queue:
        u = queue.popleft()
        for v in near[u]:
            if v not in dist:
                dist[v] = dist[u] + 1
                queue.append(v)
    return dist


def diameter_slow(parent):
    n = len(parent)
    near = [[] for _ in range(n)]
    for v, p in enumerate(parent):
        if p >= 0:
            near[v].append(p)
            near[p].append(v)
    best = visits = 0
    for s in range(n):
        dist = distances_from(near, s)
        visits += len(dist)
        best = max(best, max(dist.values()))
    return best, visits


# node 0 is the root; parent[i] is -1 for the root
parent = [-1, 0, 1, 1, 2, 3, 4, 5]
print(diameter_slow(parent))
n = 300
line = [-1] + list(range(n - 1))
print("a line of", n, "nodes:", diameter_slow(line))
print("a line of 100000 nodes:", 100000 * 100000, "visits")
```

```text
(6, 64)
a line of 300 nodes: (299, 90000)
a line of 100000 nodes: 10000000000 visits
```

<!-- slide -->

```javascript
// Step 1, the slow way: a search from every node
function distancesFrom(near, s) {
  const dist = new Map([[s, 0]]);
  const queue = [s];
  for (let head = 0; head < queue.length; head++) {
    const u = queue[head];
    for (const v of near[u]) {
      if (!dist.has(v)) {
        dist.set(v, dist.get(u) + 1);
        queue.push(v);
      }
    }
  }
  return dist;
}

function diameterSlow(parent) {
  const n = parent.length;
  const near = Array.from({ length: n }, () => []);
  parent.forEach((p, v) => {
    if (p >= 0) {
      near[v].push(p);
      near[p].push(v);
    }
  });
  let best = 0, visits = 0;
  for (let s = 0; s < n; s++) {
    const dist = distancesFrom(near, s);
    visits += dist.size;
    best = Math.max(best, ...dist.values());
  }
  return [best, visits];
}

const show = (t) => "(" + t.join(", ") + ")";
// node 0 is the root; parent[i] is -1 for the root
const parent = [-1, 0, 1, 1, 2, 3, 4, 5];
console.log(show(diameterSlow(parent)));
const n = 300;
const line = [-1];
for (let i = 0; i < n - 1; i++) line.push(i);
console.log("a line of", n, "nodes:", show(diameterSlow(line)));
console.log("a line of 100000 nodes:", 100000 * 100000, "visits");
```

```text
(6, 64)
a line of 300 nodes: (299, 90000)
a line of 100000 nodes: 10000000000 visits
```

````

Eight nodes cost 64 visits, a line of 300 nodes costs 90,000, and a line of 100,000 nodes would cost 10,000,000,000.

### Step 2 · Two searches

The farthest node from any starting node is an end of some longest path. (This takes a proof that the lecture does not give; the check below tests it on 300 random trees.) So search once from any node, take the farthest node a, and search again from a. The farthest node from a is the other end.

````carousel

```python
# Step 2: two searches instead of n
from collections import deque


def farthest(near, s):
    dist = {s: 0}
    queue = deque([s])
    last = s
    while queue:
        u = queue.popleft()
        for v in near[u]:
            if v not in dist:
                dist[v] = dist[u] + 1
                queue.append(v)
                # the queue hands out nodes by distance, so the last wins
                last = v
    return last, dist[last], len(dist)


def diameter_two(parent):
    n = len(parent)
    near = [[] for _ in range(n)]
    for v, p in enumerate(parent):
        if p >= 0:
            near[v].append(p)
            near[p].append(v)
    a, _, seen1 = farthest(near, 0)
    b, length, seen2 = farthest(near, a)
    return a, b, length, seen1 + seen2


parent = [-1, 0, 1, 1, 2, 3, 4, 5]
a, b, length, visits = diameter_two(parent)
print("ends", a, b, "length", length, "visits", visits)
```

```text
ends 7 6 length 6 visits 16
```

<!-- slide -->

```javascript
// Step 2: two searches instead of n
function farthest(near, s) {
  const dist = new Map([[s, 0]]);
  const queue = [s];
  let last = s;
  for (let head = 0; head < queue.length; head++) {
    const u = queue[head];
    for (const v of near[u]) {
      if (!dist.has(v)) {
        dist.set(v, dist.get(u) + 1);
        queue.push(v);
        // the queue hands out nodes by distance, so the last wins
        last = v;
      }
    }
  }
  return [last, dist.get(last), dist.size];
}

function diameterTwo(parent) {
  const n = parent.length;
  const near = Array.from({ length: n }, () => []);
  parent.forEach((p, v) => {
    if (p >= 0) {
      near[v].push(p);
      near[p].push(v);
    }
  });
  const [a, , seen1] = farthest(near, 0);
  const [b, length, seen2] = farthest(near, a);
  return [a, b, length, seen1 + seen2];
}

const parent = [-1, 0, 1, 1, 2, 3, 4, 5];
const [a, b, length, visits] = diameterTwo(parent);
console.log("ends", a, b, "length", length, "visits", visits);
```

```text
ends 7 6 length 6 visits 16
```

````

Two searches visit 16 nodes for a tree of eight.

### Step 3 · One pass from the leaves up

Every path has a highest node, where it turns from going up to going down. At that node the path uses two branches that go down, and the best choice is the two deepest ones. So for every node, find its two longest downward branches `top1` and `top2`; the longest path that bends there has `top1 + top2` edges, and the answer is the largest of these. The height below a node is `top1`. List the nodes from the root down with a queue, then walk the list backwards so that a node is finished after all its children. This needs no recursion and does not need a parent to have a smaller label than its child.

````carousel

```python
# Step 3, the finished version: one pass from the leaves up
def diameter(parent):
    n = len(parent)
    kids = [[] for _ in range(n)]
    root = 0
    for v, p in enumerate(parent):
        if p < 0:
            root = v
        else:
            kids[p].append(v)
    # top-down order: a parent always comes before its children
    order = [root]
    i = 0
    while i < len(order):
        order.extend(kids[order[i]])
        i += 1
    down = [0] * n
    best = 0
    for u in reversed(order):
        top1 = top2 = 0
        for v in kids[u]:
            h = down[v] + 1
            if h > top1:
                top1, top2 = h, top1
            elif h > top2:
                top2 = h
        down[u] = top1
        # the longest path that bends at u uses its two deepest branches
        best = max(best, top1 + top2)
    return best, down


parent = [-1, 0, 1, 1, 2, 3, 4, 5]
best, down = diameter(parent)
print("diameter", best)
print("longest way down from each node:", *down)
n = 100000
line = [-1] + list(range(n - 1))
print("a line of", n, "nodes:", diameter(line)[0])
```

```text
diameter 6
longest way down from each node: 4 3 2 2 1 1 0 0
a line of 100000 nodes: 99999
```

<!-- slide -->

```javascript
// Step 3, the finished version: one pass from the leaves up
function diameter(parent) {
  const n = parent.length;
  const kids = Array.from({ length: n }, () => []);
  let root = 0;
  parent.forEach((p, v) => {
    if (p < 0) root = v;
    else kids[p].push(v);
  });
  // top-down order: a parent always comes before its children
  const order = [root];
  for (let i = 0; i < order.length; i++)
    for (const v of kids[order[i]]) order.push(v);
  const down = Array(n).fill(0);
  let best = 0;
  for (let i = n - 1; i >= 0; i--) {
    const u = order[i];
    let top1 = 0, top2 = 0;
    for (const v of kids[u]) {
      const h = down[v] + 1;
      if (h > top1) [top1, top2] = [h, top1];
      else if (h > top2) top2 = h;
    }
    down[u] = top1;
    // the longest path that bends at u uses its two deepest branches
    best = Math.max(best, top1 + top2);
  }
  return [best, down];
}

const parent = [-1, 0, 1, 1, 2, 3, 4, 5];
const [best, down] = diameter(parent);
console.log("diameter", best);
console.log("longest way down from each node:", ...down);
const n = 100000;
const line = [-1];
for (let i = 0; i < n - 1; i++) line.push(i);
console.log("a line of", n, "nodes:", diameter(line)[0]);
```

```text
diameter 6
longest way down from each node: 4 3 2 2 1 1 0 0
a line of 100000 nodes: 99999
```

````

The check compares both faster versions with the search from every node on 300 random trees, with labels shuffled. It also tries the idea that the path must pass through the root.

````carousel

```python
from collections import deque


def neighbours(parent):
    near = [[] for _ in range(len(parent))]
    for v, p in enumerate(parent):
        if p >= 0:
            near[v].append(p)
            near[p].append(v)
    return near


def reach(near, s):
    dist = {s: 0}
    queue = deque([s])
    while queue:
        u = queue.popleft()
        for v in near[u]:
            if v not in dist:
                dist[v] = dist[u] + 1
                queue.append(v)
    return dist


def diameter_slow(parent):
    # the reference: a search from every node
    near = neighbours(parent)
    return max(max(reach(near, s).values()) for s in range(len(parent)))


def diameter_two(parent):
    near = neighbours(parent)
    first = reach(near, 0)
    a = max(first, key=first.get)
    return max(reach(near, a).values())


def diameter(parent):
    n = len(parent)
    kids = [[] for _ in range(n)]
    root = 0
    for v, p in enumerate(parent):
        if p < 0:
            root = v
        else:
            kids[p].append(v)
    order = [root]
    i = 0
    while i < len(order):
        order.extend(kids[order[i]])
        i += 1
    down = [0] * n
    best = through_root = 0
    for u in reversed(order):
        top1 = top2 = 0
        for v in kids[u]:
            h = down[v] + 1
            if h > top1:
                top1, top2 = h, top1
            elif h > top2:
                top2 = h
        down[u] = top1
        best = max(best, top1 + top2)
        if u == root:
            through_root = top1 + top2
    return best, through_root


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = rootonly = 0
for _ in range(300):
    n = 1 + rnd(12)
    # shuffle the labels so a parent need not be smaller than its child
    label = list(range(n))
    for i in range(n - 1, 0, -1):
        j = rnd(i + 1)
        label[i], label[j] = label[j], label[i]
    parent = [-1] * n
    for k in range(1, n):
        parent[label[k]] = label[rnd(k)]
    expect = diameter_slow(parent)
    best, through_root = diameter(parent)
    wrong += (best != expect) + (diameter_two(parent) != expect)
    rootonly += through_root != expect
print("300 random trees, two faster versions: wrong on", wrong)
print("assuming the path passes through the root: wrong on", rootonly)
```

```text
300 random trees, two faster versions: wrong on 0
assuming the path passes through the root: wrong on 10
```

<!-- slide -->

```javascript
function neighbours(parent) {
  const near = Array.from({ length: parent.length }, () => []);
  parent.forEach((p, v) => {
    if (p >= 0) {
      near[v].push(p);
      near[p].push(v);
    }
  });
  return near;
}

function reach(near, s) {
  const dist = new Map([[s, 0]]);
  const queue = [s];
  for (let head = 0; head < queue.length; head++) {
    const u = queue[head];
    for (const v of near[u]) {
      if (!dist.has(v)) {
        dist.set(v, dist.get(u) + 1);
        queue.push(v);
      }
    }
  }
  return dist;
}

function diameterSlow(parent) {
  // the reference: a search from every node
  const near = neighbours(parent);
  let best = 0;
  for (let s = 0; s < parent.length; s++)
    best = Math.max(best, ...reach(near, s).values());
  return best;
}

function diameterTwo(parent) {
  const near = neighbours(parent);
  const first = reach(near, 0);
  let a = 0;
  for (const [v, d] of first) if (d > first.get(a)) a = v;
  return Math.max(...reach(near, a).values());
}

function diameter(parent) {
  const n = parent.length;
  const kids = Array.from({ length: n }, () => []);
  let root = 0;
  parent.forEach((p, v) => {
    if (p < 0) root = v;
    else kids[p].push(v);
  });
  const order = [root];
  for (let i = 0; i < order.length; i++)
    for (const v of kids[order[i]]) order.push(v);
  const down = Array(n).fill(0);
  let best = 0, throughRoot = 0;
  for (let i = n - 1; i >= 0; i--) {
    const u = order[i];
    let top1 = 0, top2 = 0;
    for (const v of kids[u]) {
      const h = down[v] + 1;
      if (h > top1) [top1, top2] = [h, top1];
      else if (h > top2) top2 = h;
    }
    down[u] = top1;
    best = Math.max(best, top1 + top2);
    if (u === root) throughRoot = top1 + top2;
  }
  return [best, throughRoot];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrong = 0, rootOnly = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(12);
  // shuffle the labels so a parent need not be smaller than its child
  const label = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [label[i], label[j]] = [label[j], label[i]];
  }
  const parent = Array(n).fill(-1);
  for (let k = 1; k < n; k++) parent[label[k]] = label[rnd(k)];
  const expect = diameterSlow(parent);
  const [best, throughRoot] = diameter(parent);
  if (best !== expect) wrong++;
  if (diameterTwo(parent) !== expect) wrong++;
  if (throughRoot !== expect) rootOnly++;
}
console.log("300 random trees, two faster versions: wrong on", wrong);
console.log("assuming the path passes through the root: wrong on",
  rootOnly);
```

```text
300 random trees, two faster versions: wrong on 0
assuming the path passes through the root: wrong on 10
```

````

[Solve Largest Distance between nodes of a Tree](/practice/code/largest-distance-between-nodes-of-a-tree/).

## Maximum Depth · Questions about one level

The tree now has a value in each node. A question names a depth d and a limit x: among the nodes at depth d (the root is depth 0), what is the largest value that is at most x? The answer is −1 when there is none.

![A tree of eight nodes with values: 5 at the root, 9 and 4 below it, then 7, 2, 8, 6, and 3 at the bottom. The four nodes at depth 2 are tinted.](images/levels.svg)

*Depth 2 holds 7, 2, 8 and 6.*

### By hand

For the tree of the picture, what are the answers to (2, 7), (2, 5), (1, 3), (3, 3) and (5, 100)?

<details><summary>Answer</summary>

7 (7 itself is at depth 2 and is at most 7), 2 (of 7, 2, 8, 6 only 2 is at most 5), −1 (depth 1 has 9 and 4, both above 3), 3 (the only node at depth 3), and −1 (the tree has no depth 5).

</details>

### Step 1 · Look at every node for every question

Find the depth of every node once, then for each question scan all nodes.

````carousel

```python
# Step 1, the slow way: look at every node for every question
def levels(parent):
    n = len(parent)
    kids = [[] for _ in range(n)]
    root = 0
    for v, p in enumerate(parent):
        if p < 0:
            root = v
        else:
            kids[p].append(v)
    depth = [0] * n
    order = [root]
    i = 0
    while i < len(order):
        u = order[i]
        i += 1
        for v in kids[u]:
            depth[v] = depth[u] + 1
            order.append(v)
    return depth


def answers_slow(parent, values, queries):
    depth = levels(parent)
    answers, looks = [], 0
    for d, limit in queries:
        best = -1
        for v in range(len(parent)):
            looks += 1
            if depth[v] == d and best < values[v] <= limit:
                best = values[v]
        answers.append(best)
    return answers, looks


parent = [-1, 0, 0, 1, 1, 2, 2, 3]
values = [5, 9, 4, 7, 2, 8, 6, 3]
queries = [(2, 7), (2, 5), (1, 3), (3, 3), (5, 100)]
answers, looks = answers_slow(parent, values, queries)
print("answers", *answers, "looks", looks)
n = q = 100000
print(n, "nodes,", q, "questions:", n * q, "looks")
```

```text
answers 7 2 -1 3 -1 looks 40
100000 nodes, 100000 questions: 10000000000 looks
```

<!-- slide -->

```javascript
// Step 1, the slow way: look at every node for every question
function levels(parent) {
  const n = parent.length;
  const kids = Array.from({ length: n }, () => []);
  let root = 0;
  parent.forEach((p, v) => {
    if (p < 0) root = v;
    else kids[p].push(v);
  });
  const depth = Array(n).fill(0);
  const order = [root];
  for (let i = 0; i < order.length; i++) {
    const u = order[i];
    for (const v of kids[u]) {
      depth[v] = depth[u] + 1;
      order.push(v);
    }
  }
  return depth;
}

function answersSlow(parent, values, queries) {
  const depth = levels(parent);
  const answers = [];
  let looks = 0;
  for (const [d, limit] of queries) {
    let best = -1;
    for (let v = 0; v < parent.length; v++) {
      looks++;
      if (depth[v] === d && best < values[v] && values[v] <= limit)
        best = values[v];
    }
    answers.push(best);
  }
  return [answers, looks];
}

const parent = [-1, 0, 0, 1, 1, 2, 2, 3];
const values = [5, 9, 4, 7, 2, 8, 6, 3];
const queries = [[2, 7], [2, 5], [1, 3], [3, 3], [5, 100]];
const [answers, looks] = answersSlow(parent, values, queries);
console.log("answers", ...answers, "looks", looks);
const n = 100000, q = 100000;
console.log(n, "nodes,", q, "questions:", n * q, "looks");
```

```text
answers 7 2 -1 3 -1 looks 40
100000 nodes, 100000 questions: 10000000000 looks
```

````

Five questions on eight nodes cost 40 looks. With 100,000 nodes and 100,000 questions it would be 10,000,000,000.

### Step 2 · Group the values by depth

A question only needs the nodes of one depth. Collect the values of each depth in their own list, once.

````carousel

```python
# Step 2: group the values by depth once, then look at one level only
def levels(parent):
    n = len(parent)
    kids = [[] for _ in range(n)]
    root = 0
    for v, p in enumerate(parent):
        if p < 0:
            root = v
        else:
            kids[p].append(v)
    depth = [0] * n
    order = [root]
    i = 0
    while i < len(order):
        u = order[i]
        i += 1
        for v in kids[u]:
            depth[v] = depth[u] + 1
            order.append(v)
    return depth


def answers_grouped(parent, values, queries):
    depth = levels(parent)
    rows = [[] for _ in range(max(depth) + 1)]
    for v, d in enumerate(depth):
        rows[d].append(values[v])
    answers, looks = [], 0
    for d, limit in queries:
        best = -1
        for value in rows[d] if d < len(rows) else []:
            looks += 1
            if best < value <= limit:
                best = value
        answers.append(best)
    return answers, looks


parent = [-1, 0, 0, 1, 1, 2, 2, 3]
values = [5, 9, 4, 7, 2, 8, 6, 3]
queries = [(2, 7), (2, 5), (1, 3), (3, 3), (5, 100)]
answers, looks = answers_grouped(parent, values, queries)
print("answers", *answers, "looks", looks)
# one root with 999 children: every node is on level 1 or 0
star = [-1] + [0] * 999
vals = list(range(1000))
asks = [(1, 500 + i) for i in range(1000)]
print("a star of 1000 nodes, 1000 questions:",
      answers_grouped(star, vals, asks)[1], "looks")
```

```text
answers 7 2 -1 3 -1 looks 11
a star of 1000 nodes, 1000 questions: 999000 looks
```

<!-- slide -->

```javascript
// Step 2: group the values by depth once, then look at one level only
function levels(parent) {
  const n = parent.length;
  const kids = Array.from({ length: n }, () => []);
  let root = 0;
  parent.forEach((p, v) => {
    if (p < 0) root = v;
    else kids[p].push(v);
  });
  const depth = Array(n).fill(0);
  const order = [root];
  for (let i = 0; i < order.length; i++) {
    const u = order[i];
    for (const v of kids[u]) {
      depth[v] = depth[u] + 1;
      order.push(v);
    }
  }
  return depth;
}

function answersGrouped(parent, values, queries) {
  const depth = levels(parent);
  const top = depth.reduce((a, b) => Math.max(a, b), 0);
  const rows = Array.from({ length: top + 1 }, () => []);
  depth.forEach((d, v) => rows[d].push(values[v]));
  const answers = [];
  let looks = 0;
  for (const [d, limit] of queries) {
    let best = -1;
    for (const value of d < rows.length ? rows[d] : []) {
      looks++;
      if (best < value && value <= limit) best = value;
    }
    answers.push(best);
  }
  return [answers, looks];
}

const parent = [-1, 0, 0, 1, 1, 2, 2, 3];
const values = [5, 9, 4, 7, 2, 8, 6, 3];
const queries = [[2, 7], [2, 5], [1, 3], [3, 3], [5, 100]];
const [answers, looks] = answersGrouped(parent, values, queries);
console.log("answers", ...answers, "looks", looks);
// one root with 999 children: every node is on level 1 or 0
const star = [-1, ...Array(999).fill(0)];
const vals = Array.from({ length: 1000 }, (_, i) => i);
const asks = Array.from({ length: 1000 }, (_, i) => [1, 500 + i]);
console.log("a star of 1000 nodes, 1000 questions:",
  answersGrouped(star, vals, asks)[1], "looks");
```

```text
answers 7 2 -1 3 -1 looks 11
a star of 1000 nodes, 1000 questions: 999000 looks
```

````

Eleven looks instead of 40. But a tree that is one root with 999 children has all its nodes at depth 1, and 1,000 questions at depth 1 still cost 999,000 looks.

### Step 3 · Sort each level, then halve

Inside one level the question is "the largest value that is at most x". If the level is sorted, those are the values before the first one above x, and the answer is the last of them. Find that place by halving the list, as in [Binary Search 1](../../05-advanced-dsa-2/01-binary-search-1/README.md). Keep `lo` and `hi` so that everything before `lo` is at most the limit and everything from `hi` on is above it.

````carousel

```python
# Step 3, the finished version: sort each level, then halve
def levels(parent):
    n = len(parent)
    kids = [[] for _ in range(n)]
    root = 0
    for v, p in enumerate(parent):
        if p < 0:
            root = v
        else:
            kids[p].append(v)
    depth = [0] * n
    order = [root]
    i = 0
    while i < len(order):
        u = order[i]
        i += 1
        for v in kids[u]:
            depth[v] = depth[u] + 1
            order.append(v)
    return depth


def answers_halving(parent, values, queries):
    depth = levels(parent)
    rows = [[] for _ in range(max(depth) + 1)]
    for v, d in enumerate(depth):
        rows[d].append(values[v])
    for row in rows:
        row.sort()
    answers, probes = [], 0
    for d, limit in queries:
        row = rows[d] if d < len(rows) else []
        # row[:lo] is at most limit; row[hi:] is above it
        lo, hi = 0, len(row)
        while lo < hi:
            mid = (lo + hi) // 2
            probes += 1
            if row[mid] <= limit:
                lo = mid + 1
            else:
                hi = mid
        answers.append(row[lo - 1] if lo else -1)
    return answers, probes


parent = [-1, 0, 0, 1, 1, 2, 2, 3]
values = [5, 9, 4, 7, 2, 8, 6, 3]
queries = [(2, 7), (2, 5), (1, 3), (3, 3), (5, 100)]
answers, probes = answers_halving(parent, values, queries)
print("answers", *answers, "probes", probes)
star = [-1] + [0] * 999
vals = list(range(1000))
asks = [(1, 500 + i) for i in range(1000)]
print("a star of 1000 nodes, 1000 questions:",
      answers_halving(star, vals, asks)[1], "probes")
```

```text
answers 7 2 -1 3 -1 probes 8
a star of 1000 nodes, 1000 questions: 9488 probes
```

<!-- slide -->

```javascript
// Step 3, the finished version: sort each level, then halve
function levels(parent) {
  const n = parent.length;
  const kids = Array.from({ length: n }, () => []);
  let root = 0;
  parent.forEach((p, v) => {
    if (p < 0) root = v;
    else kids[p].push(v);
  });
  const depth = Array(n).fill(0);
  const order = [root];
  for (let i = 0; i < order.length; i++) {
    const u = order[i];
    for (const v of kids[u]) {
      depth[v] = depth[u] + 1;
      order.push(v);
    }
  }
  return depth;
}

function answersHalving(parent, values, queries) {
  const depth = levels(parent);
  const top = depth.reduce((a, b) => Math.max(a, b), 0);
  const rows = Array.from({ length: top + 1 }, () => []);
  depth.forEach((d, v) => rows[d].push(values[v]));
  for (const row of rows) row.sort((a, b) => a - b);
  const answers = [];
  let probes = 0;
  for (const [d, limit] of queries) {
    const row = d < rows.length ? rows[d] : [];
    // row[:lo] is at most limit; row[hi:] is above it
    let lo = 0, hi = row.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      probes++;
      if (row[mid] <= limit) lo = mid + 1;
      else hi = mid;
    }
    answers.push(lo ? row[lo - 1] : -1);
  }
  return [answers, probes];
}

const parent = [-1, 0, 0, 1, 1, 2, 2, 3];
const values = [5, 9, 4, 7, 2, 8, 6, 3];
const queries = [[2, 7], [2, 5], [1, 3], [3, 3], [5, 100]];
const [answers, probes] = answersHalving(parent, values, queries);
console.log("answers", ...answers, "probes", probes);
const star = [-1, ...Array(999).fill(0)];
const vals = Array.from({ length: 1000 }, (_, i) => i);
const asks = Array.from({ length: 1000 }, (_, i) => [1, 500 + i]);
console.log("a star of 1000 nodes, 1000 questions:",
  answersHalving(star, vals, asks)[1], "probes");
```

```text
answers 7 2 -1 3 -1 probes 8
a star of 1000 nodes, 1000 questions: 9488 probes
```

````

Eight probes for the five questions, and 9,488 for the 1,000 questions on the star of 1,000 nodes, against 999,000 looks. The check compares the halving version with the slow scan on 300 random trees, 2,400 questions in all.

````carousel

```python
def levels(parent):
    n = len(parent)
    kids = [[] for _ in range(n)]
    root = 0
    for v, p in enumerate(parent):
        if p < 0:
            root = v
        else:
            kids[p].append(v)
    depth = [0] * n
    order = [root]
    i = 0
    while i < len(order):
        u = order[i]
        i += 1
        for v in kids[u]:
            depth[v] = depth[u] + 1
            order.append(v)
    return depth


def answers_slow(parent, values, queries):
    # the reference: every node for every question
    depth = levels(parent)
    out = []
    for d, limit in queries:
        fits = [values[v] for v in range(len(parent))
                if depth[v] == d and values[v] <= limit]
        out.append(max(fits) if fits else -1)
    return out


def answers_halving(parent, values, queries):
    depth = levels(parent)
    rows = [[] for _ in range(max(depth) + 1)]
    for v, d in enumerate(depth):
        rows[d].append(values[v])
    for row in rows:
        row.sort()
    out = []
    for d, limit in queries:
        row = rows[d] if d < len(rows) else []
        lo, hi = 0, len(row)
        while lo < hi:
            mid = (lo + hi) // 2
            if row[mid] <= limit:
                lo = mid + 1
            else:
                hi = mid
        out.append(row[lo - 1] if lo else -1)
    return out


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = unseen = 0
for _ in range(300):
    n = 1 + rnd(12)
    label = list(range(n))
    for i in range(n - 1, 0, -1):
        j = rnd(i + 1)
        label[i], label[j] = label[j], label[i]
    parent = [-1] * n
    for k in range(1, n):
        parent[label[k]] = label[rnd(k)]
    values = [1 + rnd(9) for _ in range(n)]
    queries = [(rnd(4), 1 + rnd(10)) for _ in range(8)]
    expect = answers_slow(parent, values, queries)
    unseen += expect.count(-1)
    wrong += answers_halving(parent, values, queries) != expect
print("300 random trees, 2400 questions: wrong on", wrong)
print("questions with no answer (-1):", unseen)
```

```text
300 random trees, 2400 questions: wrong on 0
questions with no answer (-1): 1031
```

<!-- slide -->

```javascript
function levels(parent) {
  const n = parent.length;
  const kids = Array.from({ length: n }, () => []);
  let root = 0;
  parent.forEach((p, v) => {
    if (p < 0) root = v;
    else kids[p].push(v);
  });
  const depth = Array(n).fill(0);
  const order = [root];
  for (let i = 0; i < order.length; i++) {
    const u = order[i];
    for (const v of kids[u]) {
      depth[v] = depth[u] + 1;
      order.push(v);
    }
  }
  return depth;
}

function answersSlow(parent, values, queries) {
  // the reference: every node for every question
  const depth = levels(parent);
  return queries.map(([d, limit]) => {
    let best = -1;
    for (let v = 0; v < parent.length; v++)
      if (depth[v] === d && values[v] <= limit)
        best = Math.max(best, values[v]);
    return best;
  });
}

function answersHalving(parent, values, queries) {
  const depth = levels(parent);
  const top = depth.reduce((a, b) => Math.max(a, b), 0);
  const rows = Array.from({ length: top + 1 }, () => []);
  depth.forEach((d, v) => rows[d].push(values[v]));
  for (const row of rows) row.sort((a, b) => a - b);
  return queries.map(([d, limit]) => {
    const row = d < rows.length ? rows[d] : [];
    let lo = 0, hi = row.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (row[mid] <= limit) lo = mid + 1;
      else hi = mid;
    }
    return lo ? row[lo - 1] : -1;
  });
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrong = 0, unseen = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(12);
  const label = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [label[i], label[j]] = [label[j], label[i]];
  }
  const parent = Array(n).fill(-1);
  for (let k = 1; k < n; k++) parent[label[k]] = label[rnd(k)];
  const values = [];
  for (let i = 0; i < n; i++) values.push(1 + rnd(9));
  const queries = [];
  for (let i = 0; i < 8; i++) {
    const d = rnd(4);
    queries.push([d, 1 + rnd(10)]);
  }
  const expect = answersSlow(parent, values, queries);
  unseen += expect.filter((a) => a === -1).length;
  if (answersHalving(parent, values, queries).join() !== expect.join())
    wrong++;
}
console.log("300 random trees, 2400 questions: wrong on", wrong);
console.log("questions with no answer (-1):", unseen);
```

```text
300 random trees, 2400 questions: wrong on 0
questions with no answer (-1): 1031
```

````

> [!pitfall] A value equal to the limit counts. Moving `hi` down when `row[mid] >= limit` throws it away. Test a question whose limit is exactly a value in the level.

[Solve Maximum Depth](/practice/code/maximum-depth/).

## Make Circle · Words as roads between letters

Words are to be chained in a circle: every word's last letter must be the next word's first letter, the last word's last letter must be the first word's first letter, and every word is used exactly once. Only the first and the last letter of a word matter.

![Two separate loops. Letters a and b with arrows both ways labelled ab, ba. Letters c and d with arrows both ways labelled cd, dc.](images/letters.svg)

*Each word is an arrow from its first letter to its last.*

### By hand

Can the words `ab`, `bc`, `ca` be placed in a circle? And `ab`, `ba`, `cd`, `dc`?

<details><summary>Answer</summary>

The first set can: ab, bc, ca, and ca ends in a, where ab starts. The second set cannot. ab, ba make a circle, and so do cd, dc, but nothing joins the two, so one circle through all four does not exist.

</details>

### Step 1 · Try every order

Try every order of the words and check each one. The first set of six words in the program has a circle that the search finds after 86 orders; the second does not, and costs all 720.

````carousel

```python
# Step 1, the slow way: try every order of the words
from itertools import permutations
from math import factorial


def circle_slow(words):
    n = len(words)
    tried = 0
    for order in permutations(range(n)):
        tried += 1
        # each word must end with the letter the next one starts with
        if all(words[order[i]][-1] == words[order[(i + 1) % n]][0]
               for i in range(n)):
            return True, tried
    return False, tried


print(circle_slow(["ae", "bc", "da", "ab", "ea", "cd"]))
print(circle_slow(["ae", "bc", "da", "ab", "eb", "cd"]))
print("12 words:", factorial(12), "orders")
print("20 words:", factorial(20), "orders")
```

```text
(True, 86)
(False, 720)
12 words: 479001600 orders
20 words: 2432902008176640000 orders
```

<!-- slide -->

```javascript
// Step 1, the slow way: try every order of the words
function* orders(n, used = [], seq = []) {
  if (seq.length === n) {
    yield seq.slice();
    return;
  }
  for (let i = 0; i < n; i++) {
    if (used[i]) continue;
    used[i] = true;
    seq.push(i);
    yield* orders(n, used, seq);
    seq.pop();
    used[i] = false;
  }
}

function factorial(n) {
  let f = 1;
  for (let i = 2; i <= n; i++) f *= i;
  return f;
}

function circleSlow(words) {
  const n = words.length;
  let tried = 0;
  for (const order of orders(n)) {
    tried++;
    // each word must end with the letter the next one starts with
    let ok = true;
    for (let i = 0; i < n; i++) {
      const a = words[order[i]], b = words[order[(i + 1) % n]];
      if (a[a.length - 1] !== b[0]) ok = false;
    }
    if (ok) return [true, tried];
  }
  return [false, tried];
}

const show = (t) => "(" + (t[0] ? "True" : "False") + ", " + t[1] + ")";
console.log(show(circleSlow(["ae", "bc", "da", "ab", "ea", "cd"])));
console.log(show(circleSlow(["ae", "bc", "da", "ab", "eb", "cd"])));
console.log("12 words:", factorial(12), "orders");
console.log("20 words:", factorial(20), "orders");
```

```text
(True, 86)
(False, 720)
12 words: 479001600 orders
20 words: 2432902008176640000 orders
```

````

At 12 words there are 479,001,600 orders, and at 20 words 2,432,902,008,176,640,000.

### Step 2 · Count arrivals and departures

Draw each word as an arrow from its first letter to its last. A circle through all the words is a walk that uses every arrow once and ends where it started. Each time the walk arrives at a letter it leaves again, so for every letter, the number of words that start with it must equal the number of words that end with it.

````carousel

```python
# Step 2: every word is an arrow from its first letter to its last
def balanced(words):
    balance = {}
    for w in words:
        # leaving the first letter, arriving at the last
        balance[w[0]] = balance.get(w[0], 0) + 1
        balance[w[-1]] = balance.get(w[-1], 0) - 1
    return all(v == 0 for v in balance.values())


print(balanced(["ae", "bc", "da", "ab", "ea", "cd"]))
print(balanced(["ae", "bc", "da", "ab", "eb", "cd"]))
# two separate loops: a-b-a and c-d-c
print(balanced(["ab", "ba", "cd", "dc"]))
```

```text
True
False
True
```

<!-- slide -->

```javascript
// Step 2: every word is an arrow from its first letter to its last
function balanced(words) {
  const balance = new Map();
  for (const w of words) {
    const a = w[0], b = w[w.length - 1];
    // leaving the first letter, arriving at the last
    balance.set(a, (balance.get(a) ?? 0) + 1);
    balance.set(b, (balance.get(b) ?? 0) - 1);
  }
  return [...balance.values()].every((v) => v === 0);
}

const show = (b) => (b ? "True" : "False");
console.log(show(balanced(["ae", "bc", "da", "ab", "ea", "cd"])));
console.log(show(balanced(["ae", "bc", "da", "ab", "eb", "cd"])));
// two separate loops: a-b-a and c-d-c
console.log(show(balanced(["ab", "ba", "cd", "dc"])));
```

```text
True
False
True
```

````

The first set is balanced, the second is not (a starts two words and ends one). But the third answer is True and there is no circle: `ab, ba` and `cd, dc` are balanced and separate.

### Step 3 · Balanced, and all in one group

Balance is not enough. All the letters that appear must belong to one connected group. Union the first and last letter of every word with a small union-find over the 26 letters, then check that the used letters have a single root.

````carousel

```python
# Step 3, the finished version: balanced letters in one group
def can_circle(words):
    parent = list(range(26))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    balance = [0] * 26
    used = set()
    for w in words:
        a, b = ord(w[0]) - 97, ord(w[-1]) - 97
        balance[a] += 1
        balance[b] -= 1
        used.update((a, b))
        parent[find(a)] = find(b)
    if any(balance):
        return False
    # every letter that appears must sit in the same group
    return len({find(c) for c in used}) == 1


print(can_circle(["ae", "bc", "da", "ab", "ea", "cd"]))
print(can_circle(["ae", "bc", "da", "ab", "eb", "cd"]))
print(can_circle(["ab", "ba", "cd", "dc"]))
print(can_circle(["aba"]), can_circle(["ab"]))
around = [chr(97 + i % 26) + chr(97 + (i + 1) % 26) for i in range(99996)]
print("99996 words once around the alphabet:", can_circle(around))
```

```text
True
False
False
True False
99996 words once around the alphabet: True
```

<!-- slide -->

```javascript
// Step 3, the finished version: balanced letters in one group
function canCircle(words) {
  const parent = Array.from({ length: 26 }, (_, i) => i);
  function find(x) {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  }
  const balance = Array(26).fill(0);
  const used = new Set();
  for (const w of words) {
    const a = w.charCodeAt(0) - 97;
    const b = w.charCodeAt(w.length - 1) - 97;
    balance[a]++;
    balance[b]--;
    used.add(a);
    used.add(b);
    parent[find(a)] = find(b);
  }
  if (balance.some((v) => v !== 0)) return false;
  // every letter that appears must sit in the same group
  return new Set([...used].map(find)).size === 1;
}

const show = (b) => (b ? "True" : "False");
console.log(show(canCircle(["ae", "bc", "da", "ab", "ea", "cd"])));
console.log(show(canCircle(["ae", "bc", "da", "ab", "eb", "cd"])));
console.log(show(canCircle(["ab", "ba", "cd", "dc"])));
console.log(show(canCircle(["aba"])), show(canCircle(["ab"])));
const around = [];
for (let i = 0; i < 99996; i++)
  around.push(String.fromCharCode(97 + (i % 26), 97 + ((i + 1) % 26)));
console.log("99996 words once around the alphabet:",
  show(canCircle(around)));
```

```text
True
False
False
True False
99996 words once around the alphabet: True
```

````

Only 26 letters are ever involved, so the work is O(n) for n words and the memory is constant. The check compares the answers with the search over all orders on 300 random sets of up to six words.

````carousel

```python
from itertools import permutations


def circle_slow(words):
    # the reference: every order of the words
    n = len(words)
    for order in permutations(range(n)):
        if all(words[order[i]][-1] == words[order[(i + 1) % n]][0]
               for i in range(n)):
            return True
    return False


def balanced(words):
    balance = {}
    for w in words:
        balance[w[0]] = balance.get(w[0], 0) + 1
        balance[w[-1]] = balance.get(w[-1], 0) - 1
    return all(v == 0 for v in balance.values())


def can_circle(words):
    parent = list(range(26))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    balance = [0] * 26
    used = set()
    for w in words:
        a, b = ord(w[0]) - 97, ord(w[-1]) - 97
        balance[a] += 1
        balance[b] -= 1
        used.update((a, b))
        parent[find(a)] = find(b)
    if any(balance):
        return False
    return len({find(c) for c in used}) == 1


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = circles = degrees_only = 0
for _ in range(300):
    n = 1 + rnd(6)
    words = [chr(97 + rnd(3)) + chr(97 + rnd(3)) for _ in range(n)]
    expect = circle_slow(words)
    circles += expect
    wrong += can_circle(words) != expect
    degrees_only += balanced(words) != expect
print("300 random word sets: wrong on", wrong, "; circles found:", circles)
print("degrees alone, without the group test: wrong on", degrees_only)
```

```text
300 random word sets: wrong on 0 ; circles found: 33
degrees alone, without the group test: wrong on 9
```

<!-- slide -->

```javascript
function* orders(n, used = [], seq = []) {
  if (seq.length === n) {
    yield seq.slice();
    return;
  }
  for (let i = 0; i < n; i++) {
    if (used[i]) continue;
    used[i] = true;
    seq.push(i);
    yield* orders(n, used, seq);
    seq.pop();
    used[i] = false;
  }
}

function circleSlow(words) {
  // the reference: every order of the words
  const n = words.length;
  for (const order of orders(n)) {
    let ok = true;
    for (let i = 0; i < n; i++) {
      const a = words[order[i]], b = words[order[(i + 1) % n]];
      if (a[a.length - 1] !== b[0]) ok = false;
    }
    if (ok) return true;
  }
  return false;
}

function balanced(words) {
  const balance = new Map();
  for (const w of words) {
    const a = w[0], b = w[w.length - 1];
    balance.set(a, (balance.get(a) ?? 0) + 1);
    balance.set(b, (balance.get(b) ?? 0) - 1);
  }
  return [...balance.values()].every((v) => v === 0);
}

function canCircle(words) {
  const parent = Array.from({ length: 26 }, (_, i) => i);
  function find(x) {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  }
  const balance = Array(26).fill(0);
  const used = new Set();
  for (const w of words) {
    const a = w.charCodeAt(0) - 97;
    const b = w.charCodeAt(w.length - 1) - 97;
    balance[a]++;
    balance[b]--;
    used.add(a);
    used.add(b);
    parent[find(a)] = find(b);
  }
  if (balance.some((v) => v !== 0)) return false;
  return new Set([...used].map(find)).size === 1;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrong = 0, circles = 0, degreesOnly = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(6);
  const words = [];
  for (let i = 0; i < n; i++) {
    const a = rnd(3);
    words.push(String.fromCharCode(97 + a, 97 + rnd(3)));
  }
  const expect = circleSlow(words);
  if (expect) circles++;
  if (canCircle(words) !== expect) wrong++;
  if (balanced(words) !== expect) degreesOnly++;
}
console.log("300 random word sets: wrong on", wrong, "; circles found:",
  circles);
console.log("degrees alone, without the group test: wrong on", degreesOnly);
```

```text
300 random word sets: wrong on 0 ; circles found: 33
degrees alone, without the group test: wrong on 9
```

````

Counting alone is wrong on 9 of the 300 sets; the extra group test fixes them.

[Solve Make Circle](/practice/code/make-circle/).

## Cheat sheet

| If the question asks for | Reach for | Cost | Watch for |
|---|---|---|---|
| Connect every point as cheaply as possible | Kruskal (list of cables) or Prim (lists or a table) | E log E, or n² with a table | Equal prices: compare totals, not cable lists. Fewer than n − 1 cables taken means some town is cut off |
| Fewest hops | BFS ([Graphs 1](../07-graphs-1/README.md)) | V + E | Only when every move costs the same |
| Cheapest route from one start, costs differ | Dijkstra with a heap ([Graphs 3](../09-graphs-3/README.md)) | E log V | Costs must not be negative. The edge can be a whole roll or slide |
| Every pair, small n or dense | Floyd-Warshall | n³ | The stopover loop outside. Print −1 for a pair with no route |
| Groups that merge | Union-find | almost constant per step | Compare roots, not the towns themselves |
| A tree's longest path | Two deepest branches at every node | n | The path need not touch the root |
| Questions about one level or one group | Group once, sort, halve | n log n, then log n each | A value equal to the limit counts |
| Use every road once, in a circle | Balanced degrees and one group | n | Balance alone misses two separate loops |

When a graph question appears in an interview, say out loud three things before any code: what a node is, what an edge is and what an edge costs. The tool follows from the answers: equal costs call for a queue, different non-negative costs for a heap, every pair for a table, "connect everything" for a spanning tree.

## Practice

**1.** Remove cable 1-3 (price 1) from the six-town map. What is the cheapest total now?

<details><summary>Check the total</summary>

19. Kruskal takes 4-6 (2), 2-5 (3), 3-6 (4), 1-4 (5) and 2-3 (5). Losing the cheapest cable costs 4 more.

</details>

**2.** Add a road 4-5 with cost 1 to the five-town map. What is the cheapest route from 1 to 5?

<details><summary>Check the route</summary>

10: 1-2-3-4 costs 9 and the new road adds 1. Town 5 is no longer isolated, so round 5 of Floyd-Warshall can use it too.

</details>

**3.** In the one-row maze `00000`, a ball starts at the left end. Where can it rest, and can it rest on the middle cell?

<details><summary>Check the stops</summary>

It can rest only at the right end, after 4 cells (and come back to the left end). The middle cell is never a stop, so a goal there gives −1.

</details>

**4.** What is the longest path of a tree that is one root with five children, and of a line of four nodes?

<details><summary>Check the distances</summary>

2 for the star (leaf, root, leaf), 3 for the line of four nodes.

</details>

**5.** Words `ab`, `bc`, `cd`, `da` form a circle. What happens if you add the word `ac`?

<details><summary>Check the circle</summary>

No circle: a now starts two words and ends only one, so the letters are no longer balanced.

</details>

## Project · A network planner

Take towns, two-way cables with prices, and a list of questions. Report the cheapest network (the cables and the total), and for the whole map the table of cheapest routes. Then compare the two: for each pair of towns, the cost of the route inside the cheapest network against the cost on the full map.

Test with the six-town map of this lecture. Expect a total of 15 and, for towns 4 and 5, a route of 8 on the full map and 14 inside the network. A cheapest network does not give the cheapest routes between towns. Finally, remove cable 1-3 and check that the total becomes 19, then remove enough cables to cut a town off and check that your planner says so instead of printing a total.

## Interview questions

> [!interview] When would you pick Kruskal and when Prim?
> Kruskal when the cables are a list that you can sort. Prim when each town has a list of cables, or when there is a table of prices between every pair, where the table version needs no heap. Both give the same total.

> [!interview] Is the minimum spanning tree unique?
> Its total is, but the cables are not when two cables have the same price. Different tie rules can pick different cables with the same total.

> [!interview] How is a minimum spanning tree different from a shortest path tree?
> The spanning tree minimizes the total price of all cables. A shortest path tree minimizes the cost from one start to every town. On the six-town map the spanning tree costs 15 but the route from 4 to 5 inside it costs 14, and 8 on the full map.

> [!interview] Why must the stopover be the outer loop in Floyd-Warshall?
> Round k assumes the table already holds the best routes that use only the towns before k. That is only true if every pair has been finished for k − 1 before any pair is touched for k.

> [!interview] A tree has a million nodes. How do you find its longest path without recursion?
> List the nodes from the root down with a queue, walk the list backwards, keep for each node the two deepest branches below it, and take the largest sum. Linear time and no call stack.

## Quiz

1. How many cables does a spanning tree of 20 towns have?
2. A cable joins two towns that are already in one group. What does Kruskal do?
3. What does `find` return in union-find?
4. In Floyd-Warshall, what does the value after round k mean?
5. Which tool is right when every move costs one, and which when costs differ?
6. A ball rolls through the goal cell without stopping. Is that a route?

<details><summary>Check all six answers</summary>

1. 19: one fewer than the towns.
2. Skips it, because it would close a loop.
3. The root of the town's group; two towns are joined when their roots are equal.
4. The cheapest cost between two towns using only towns 1 to k as stopovers.
5. A queue (BFS) for equal costs, a heap (Dijkstra) for different non-negative costs.
6. No. The ball has to rest on the goal.

</details>

[Take the full 16-question quiz with explanations](/practice/quiz/graphs-5/)

## Glossary

- **Spanning tree** — a set of n − 1 cables that joins all n towns with no loop.
- **Minimum spanning tree** — a spanning tree of the lowest total price.
- **Union-find** — groups kept as trees of parent pointers; `find` returns a group's root.
- **Stopover** — a town in the middle of a route.
- **Diameter** — the largest distance between two nodes of a tree.
- **Eulerian circuit** — a closed walk that uses every edge exactly once.

## Practice problems for this lecture

| Problem | What to work out | Level | |
|---|---|---|---|
| Floyd Warshall Algorithm | The table of cheapest costs for one-way roads | Medium | [Solve it now](/practice/code/floyd-warshall-algorithm/) |
| Shortest Distance in a Maze | A rolling ball and a heap | Medium | [Solve it now](/practice/code/shortest-distance-in-a-maze/) |
| Sheldon and Pair of Cities | Many distance questions on one map | Medium | [Solve it now](/practice/code/sheldon-and-pair-of-cities/) |
| Largest Distance between nodes of a Tree | Two deepest branches at each node | Medium | [Solve it now](/practice/code/largest-distance-between-nodes-of-a-tree/) |
| Maximum Depth | Sorted levels and halving | Medium | [Solve it now](/practice/code/maximum-depth/) |
| Make Circle | Balanced letters in one group | Medium | [Solve it now](/practice/code/make-circle/) |
| Wire the Campus | Prim on a table of prices | Medium | [Solve it now](/practice/code/wire-the-campus/) |

## Go deeper on the site

- [Lecture 83 on the problem map](/practice/problem-map/#lecture-83)
- [Graphs 1](../07-graphs-1/README.md)
- [Graphs 3](../09-graphs-3/README.md)
- [Graphs 4](../10-graphs-4/README.md)
- [Heaps 1](../../06-advanced-dsa-3/09-heaps-1/README.md)
- [Binary Search 1](../../05-advanced-dsa-2/01-binary-search-1/README.md)

## Further reading & sources

- [CP-Algorithms · Minimum spanning tree: Kruskal's algorithm](https://cp-algorithms.com/graph/mst_kruskal.html)
- [CP-Algorithms · Minimum spanning tree: Prim's algorithm](https://cp-algorithms.com/graph/mst_prim.html)
- [CP-Algorithms · Floyd-Warshall algorithm](https://cp-algorithms.com/graph/all-pair-shortest-path-floyd-warshall.html)
- [Wikipedia · Minimum spanning tree](https://en.wikipedia.org/wiki/Minimum_spanning_tree) (the cut property, and equal prices giving several trees)
- [Wikipedia · Eulerian path](https://en.wikipedia.org/wiki/Eulerian_path) (a directed graph has an Eulerian cycle when in-degree equals out-degree at every vertex and it is connected)
- [Wikipedia · Longest path problem](https://en.wikipedia.org/wiki/Longest_path_problem) (a linear-time algorithm for the longest path of a tree, and its proof)

## Next

Previous: [Graphs 4](../10-graphs-4/README.md) · Track overview: [Track: Advanced DSA 4](../README.md)
