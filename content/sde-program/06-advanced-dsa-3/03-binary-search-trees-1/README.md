# Binary Search Trees 1

<!-- hero: tree -->
**Track 06: Advanced DSA 3 · Lecture 62 of 182 · Day 64** · Prerequisites: [Trees 1](../../05-advanced-dsa-2/14-trees-1/README.md) for inorder and preorder, [Trees 2](../../05-advanced-dsa-2/15-trees-2/README.md) for height, and [Binary Search 1](../../05-advanced-dsa-2/01-binary-search-1/README.md) for discarding a region.

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/06-advanced-dsa-3/03-binary-search-trees-1.pdf) (14 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Every descendant matters.** A left turn at 8 rules out 8 and every larger key for the rest of that path.
> 2. **Search and insertion share a walk.** An empty link proves absence and tells you where a new leaf belongs.
> 3. **Height sets the price.** The same seven keys can take three visits or seven to reach their maximum.
> 4. **Remember each turn.** Save a floor on a right turn and a ceil on a left turn. For validation keep both limits.
> 5. **Inorder gives sorted keys.** Two paused traversals can sum shared keys without copying both trees.

## Roadmap

A customer wants seat 5. You have seats 1, 3, 4, 6, 8, 10 and 14. “Unavailable” is correct but unhelpful. How would you offer the neighboring seats without looking at the whole seating plan?

After this lecture you will be able to:

- find or insert a key and justify each branch you skip
- build a balanced index and measure the cost of a chain
- find a hidden ordering violation and recognize a preorder with no forks
- answer neighbor and range queries, including equality and missing answers
- merge two trees in sorted order and solve all six problems for Day 64

> [!key] A binary search tree orders whole subtrees. Each comparison can eliminate one side, preserve a useful candidate or narrow the interval of legal keys. The longest search path determines the worst lookup cost.

## Why a tree and not a list or a hash set?

| Structure | Find | Insert | Floor, ceil, range | Keys in sorted order |
|---|---|---|---|---|
| Unsorted list | n visits | 1 step | Scan everything | Sort first |
| Sorted array | log n, by binary search | n, everything after it shifts | log n plus the answers | Already sorted |
| Hash set | 1 on average | 1 on average | Not supported | Sort first |
| Balanced BST | h, about log n | h, about log n | h plus the answers | Inorder walk |

A hash set cannot answer “which seats are next to 5?” and a sorted array pays n shifts for every cancellation. A BST is the structure that keeps lookup, change **and** order cheap, provided its height stays small. That proviso is the thread of this lecture.

## The seat that is missing

![Searching for seat 5 visits 8, 3, 6 and 4.](images/seat-search.svg)

*Four visits settle the request. The right link at 4 is empty.*

We use a **strict BST**. Each key appears once. Every key in the left subtree is smaller than its root, and every key in the right subtree is larger. This promise holds again at each child. So 4 must be below 8, above 3 and below 6.

### By hand

Starting at 8, which seats do you inspect for 5? Where would you add it if someone cancelled?

<details><summary>Trace the search</summary>

| Inspect | Comparison | What can be discarded? | Save |
|---|---|---|---|
| 8 | 5 < 8 | 10 and 14 are even larger | Upper candidate 8 |
| 3 | 5 > 3 | 1 is even smaller | Lower candidate 3 |
| 6 | 5 < 6 | Everything larger than 6 | Improve upper to 6 |
| 4 | 5 > 4 | Everything smaller than 4 | Improve lower to 4 |

The right link of 4 is empty. Offer **4 and 6**. Insert a newly available 5 at that exact link.

</details>

### Step 1 · Measure the scan

A list in opening order has no sorting promise. To prove that 5 is missing, a scan must inspect every entry. Count the visits to see how that cost grows.

````carousel

```python
def scan(keys, x):
    for visits, key in enumerate(keys, 1):
        if key == x:
            return visits
    return len(keys)


print(scan([8, 3, 10, 1, 6, 14, 4], 5))
print(scan(range(100000), -1))
```

```text
7
100000
```

<!-- slide -->

```javascript
function scan(keys, x) {
  for (let i = 0; i < keys.length; i++) {
    if (keys[i] === x) return i + 1;
  }
  return keys.length;
}
console.log(scan([8, 3, 10, 1, 6, 14, 4], 5));
console.log(scan(Array.from({ length: 100000 }, (_, i) => i), -1));
```

```text
7
100000
```

````

### Step 2 · Follow the only possible path

Before a comparison, the current subtree contains the target if it exists. At 8, a smaller target cannot be in the right subtree. After turning left, the same statement holds again. That is why reaching an empty link proves absence.

### Step 3 · Connect the new leaf

The parent has to remember its new child. Assign the return value of the recursive call back to the link you followed. The same rule handles an initially empty root. Equal keys leave this set unchanged. In the examples a node is a triple **[key, left, right]**. The Practice Center gives the same three fields names, `val`, `left` and `right`.

````carousel

```python
def put(p, x):
    if p is None:
        return [x, None, None]
    if x != p[0]:
        side = 1 if x < p[0] else 2
        p[side] = put(p[side], x)
    return p


def find(p, x):
    path = []
    while p:
        path.append(p[0])
        if x == p[0]:
            return True, path
        p = p[1] if x < p[0] else p[2]
    return False, path


root = None
keys = [8, 3, 10, 1, 6, 14, 4]
for key in keys:
    root = put(root, key)
print(find(root, 5))
root = put(root, 5)
print(find(root, 5))
print("mismatches:", sum(find(root, x)[0] != (x in keys + [5])
                         for x in range(16)))
```

```text
(False, [8, 3, 6, 4])
(True, [8, 3, 6, 4, 5])
mismatches: 0
```

<!-- slide -->

```javascript
function put(p, x) {
  if (!p) return [x, null, null];
  if (x !== p[0]) {
    const side = x < p[0] ? 1 : 2;
    p[side] = put(p[side], x);
  }
  return p;
}
function find(p, x) {
  const path = [];
  while (p) {
    path.push(p[0]);
    if (x === p[0]) return [true, path];
    p = x < p[0] ? p[1] : p[2];
  }
  return [false, path];
}
let root = null;
const keys = [8, 3, 10, 1, 6, 14, 4];
for (const key of keys) root = put(root, key);
console.log(JSON.stringify(find(root, 5)));
root = put(root, 5);
console.log(JSON.stringify(find(root, 5)));
let wrong = 0;
for (let x = 0; x < 16; x++) {
  if (find(root, x)[0] !== [...keys, 5].includes(x)) wrong++;
}
console.log("mismatches:", wrong);
```

```text
[false,[8,3,6,4]]
[true,[8,3,6,4,5]]
mismatches: 0
```

````

> [!pitfall] A request for 5 and a request to insert 5 end at the same link. Only the insertion changes it. A lookup that creates missing entries by accident can turn a stream of failed requests into a memory problem.

## Sorted Array To Balanced BST

### By hand

Insert the keys 1 through 7 into an empty tree in that order. Then build a second tree by inserting 4, 2, 6, 1, 3, 5, 7 in that order. How many nodes do you visit to find 7 in each?

<details><summary>Compare the shapes</summary>

The first root is 1 and every link points right. The other tree starts at 4 and reaches 7 through 6. The search takes seven visits in the chain and three in the second tree.

![A three-level tree rooted at 4 with search path 4, 6, 7.](images/balanced.svg)

*Choosing the middle key keeps the two sides close in height.*

</details>

A tree is **balanced** here when, at every node, the heights of its two child subtrees differ by at most one. Checking only the root is not enough, because a lopsided subtree can hide lower down.

### Step 1 · Count the repeated work

The kth sorted insert passes k − 1 earlier keys. Seven insertions need 21 visits. At 100,000 keys the sum is 4,999,950,000. Reversing the input creates a left chain with the same cost. We measure height in occupied levels, with zero for an empty tree.

### Step 2 · Give each subtree its own slice

For [1, 2, 3, 4, 5, 6, 7] choose 4. The three smaller keys belong on its left, the three larger keys on its right. Apply the idea again to each group. The recursive call already knows its destination, so it can return a new node directly. Use index limits to avoid copying arrays.

| Index interval | Chosen index | Key | Next intervals |
|---|---|---|---|
| [0, 7) | 3 | 4 | [0, 3) and [4, 7) |
| [0, 3) | 1 | 2 | [0, 1) and [2, 3) |
| [4, 7) | 5 | 6 | [4, 5) and [6, 7) |

````carousel

```python
def build(a, lo, hi):
    if lo >= hi:
        return None
    m = (lo + hi) // 2
    return [a[m], build(a, lo, m), build(a, m + 1, hi)]


def height(p):
    return 0 if not p else 1 + max(height(p[1]), height(p[2]))


for n in [7, 100000]:
    tree = build(range(1, n + 1), 0, n)
    print("sorted insert visits:", n * (n - 1) // 2)
    print("direct build nodes:", n, "levels:", height(tree))
```

```text
sorted insert visits: 21
direct build nodes: 7 levels: 3
sorted insert visits: 4999950000
direct build nodes: 100000 levels: 17
```

<!-- slide -->

```javascript
function build(a, lo, hi) {
  if (lo >= hi) return null;
  const m = Math.floor((lo + hi) / 2);
  return [a[m], build(a, lo, m), build(a, m + 1, hi)];
}
function height(p) {
  return p ? 1 + Math.max(height(p[1]), height(p[2])) : 0;
}
for (const n of [7, 100000]) {
  const a = Array.from({ length: n }, (_, i) => i + 1);
  const tree = build(a, 0, n);
  console.log("sorted insert visits:", n * (n - 1) / 2);
  console.log("direct build nodes:", n, "levels:", height(tree));
}
```

```text
sorted insert visits: 21
direct build nodes: 7 levels: 3
sorted insert visits: 4999950000
direct build nodes: 100000 levels: 17
```

````

Halving gives child groups that differ in size by at most one. Repeating that at each node keeps their heights within one level. Construction takes O(n) time and O(log n) call space, in addition to the output. With an even number of keys either middle is possible.

This builds a balanced tree **once**. If keys keep arriving and leaving, plain insertion can degrade it again. Real ordered collections (`TreeMap` in Java, `std::map` in C++) use a **self-balancing** tree such as an AVL or red-black tree, which repairs the shape with small rotations after each change. Those rotations are not on this lecture's path; what matters here is why they exist: the height is the price.

[Build a balanced BST in the editor](/practice/code/sorted-array-to-balanced-bst/)

## Valid Binary Search Tree

### By hand

A restore operation puts 9 to the right of 3. The parent comparison passes. Will a search for 9 find it?

![The right child of 3 is 9, which breaks the upper bound of 8.](images/bounds.svg)

*The left turn at 8 still matters two levels down.*

<details><summary>Follow the first decision</summary>

Search turns right at 8. The misplaced 9 is on the left. Checking the edge from 3 to 9 misses the restriction from 8.

</details>

### Step 1 · Check the complete order

Inorder gives 3, 9, 8, 10. The drop from 9 to 8 exposes the violation. A correct baseline collects the whole sequence and checks that each adjacent pair increases strictly. This needs O(n) storage for the list.

<!-- play: traversal-stack -->

### Step 2 · Take the limits along

A left child receives a new upper limit, while a right child receives a new lower one. Preserve the other limit. An explicit stack lets us inspect a long chain without relying on deep recursion.

````carousel

```python
def valid(root):
    stack = [(root, -float("inf"), float("inf"))]
    while stack:
        p, lo, hi = stack.pop()
        if p is None:
            continue
        key, left, right = p
        if not lo < key < hi:
            return False
        stack.extend([(right, key, hi), (left, lo, key)])
    return True


for x in [6, 9, 8]:
    tree = [8, [3, None, [x, None, None]], [10, None, None]]
    print(x, valid(tree))
```

```text
6 True
9 False
8 False
```

<!-- slide -->

```javascript
function valid(root) {
  const stack = [[root, -Infinity, Infinity]];
  while (stack.length) {
    const [p, lo, hi] = stack.pop();
    if (!p) continue;
    const [key, left, right] = p;
    if (!(lo < key && key < hi)) return false;
    stack.push([right, key, hi], [left, lo, key]);
  }
  return true;
}
for (const x of [6, 9, 8]) {
  const tree = [8, [3, null, [x, null, null]], [10, null, null]];
  console.log(x, valid(tree));
}
```

```text
6 true
9 false
8 false
```

````

The first failing frame identifies the broken promise. Each node is processed once at most, using O(n) time and O(h) stack space. The strict comparisons also catch equal keys. Zero is a legal key, so avoid using it to mean “no limit”.

[Validate a binary search tree](/practice/code/validate-binary-search-tree/)

## Floor and Ceil in BST

### By hand

What should you offer when a customer asks for 0, 5, 8 or 20 in the original seat index?

<details><summary>Reveal the four pairs</summary>

| Request | Floor | Ceil | Why |
|---|---|---|---|
| 0 | Missing | 1 | Below the minimum |
| 5 | 4 | 6 | Between stored keys |
| 8 | 8 | 8 | Both definitions include equality |
| 20 | 14 | Missing | Above the maximum |

</details>

### Step 1 · Collect all the candidates

A scan keeps the largest key ≤ x and the smallest key ≥ x. This is a useful reference answer. For q queries on n keys it looks at qn keys, even for a query equal to the root.

### Step 2 · Save the key before turning

Going right means the current key is a possible floor. Everything left of it is worse. Going left means the current key is a possible ceil. When the path ends, the candidates are final. For a second customer, clear both candidates before starting again.

<!-- play: bst-neighbors -->

````carousel

```python
def neighbors(p, x):
    low = high = None
    while p:
        k, left, right = p
        if k == x:
            return x, x
        if k < x:
            low, p = k, right
        else:
            high, p = k, left
    return low, high


def leaf(x):
    return [x, None, None]


root = [8, [3, leaf(1), [6, leaf(4), None]], [10, None, leaf(14)]]
keys = [1, 3, 4, 6, 8, 10, 14]
for x in range(21):
    low = max((k for k in keys if k <= x), default=None)
    high = min((k for k in keys if k >= x), default=None)
    assert neighbors(root, x) == (low, high)
for x in [0, 5, 8, 20]:
    print(x, neighbors(root, x))
```

```text
0 (None, 1)
5 (4, 6)
8 (8, 8)
20 (14, None)
```

<!-- slide -->

```javascript
function neighbors(p, x) {
  let low = null, high = null;
  while (p) {
    const [k, left, right] = p;
    if (k === x) return [x, x];
    if (k < x) { low = k; p = right; }
    else { high = k; p = left; }
  }
  return [low, high];
}
const leaf = x => [x, null, null];
const root = [8, [3, leaf(1), [6, leaf(4), null]], [10, null, leaf(14)]];
const keys = [1, 3, 4, 6, 8, 10, 14];
for (let x = 0; x <= 20; x++) {
  const [a, b] = neighbors(root, x);
  const low = keys.filter(k => k <= x).pop() ?? null;
  const high = keys.find(k => k >= x) ?? null;
  if (a !== low || b !== high) throw Error("Mismatch");
}
for (const x of [0, 5, 8, 20]) {
  console.log(x, JSON.stringify(neighbors(root, x)));
}
```

```text
0 [null,1]
5 [4,6]
8 [8,8]
20 [14,null]
```

````

> [!model] Picture a bookmark below the request and another above it. Each turn moves one bookmark closer. A match puts both bookmarks on the same key.

For h occupied levels one query takes O(h) time on a nonempty tree and O(1) extra space.

### Step 3 · Strictly before and strictly after

A customer who holds seat 8 and asks for the seat **before** it does not want 8 back. Equality must not stop the walk. For a strictly smaller key, a match means the answer lies further **left**, so treat `k >= x` as “go left”. For a strictly larger key, treat `k <= x` as “go right”. Each function keeps one candidate.

````carousel

```python
def below(p, x):
    best = None
    while p:
        k, left, right = p
        if k < x:
            best, p = k, right
        else:
            p = left
    return best


def above(p, x):
    best = None
    while p:
        k, left, right = p
        if k > x:
            best, p = k, left
        else:
            p = right
    return best


def leaf(x):
    return [x, None, None]


root = [8, [3, leaf(1), [6, leaf(4), None]], [10, None, leaf(14)]]
keys = [1, 3, 4, 6, 8, 10, 14]
for x in range(21):
    assert below(root, x) == max((k for k in keys if k < x), default=None)
    assert above(root, x) == min((k for k in keys if k > x), default=None)
for x in [0, 8, 14, 20]:
    print(x, below(root, x), above(root, x))
```

```text
0 None 1
8 6 10
14 10 None
20 14 None
```

<!-- slide -->

```javascript
function below(p, x) {
  let best = null;
  while (p) {
    const [k, left, right] = p;
    if (k < x) { best = k; p = right; }
    else p = left;
  }
  return best;
}
function above(p, x) {
  let best = null;
  while (p) {
    const [k, left, right] = p;
    if (k > x) { best = k; p = left; }
    else p = right;
  }
  return best;
}
const leaf = x => [x, null, null];
const root = [8, [3, leaf(1), [6, leaf(4), null]], [10, null, leaf(14)]];
const keys = [1, 3, 4, 6, 8, 10, 14];
for (let x = 0; x <= 20; x++) {
  const lo = keys.filter(k => k < x).pop() ?? null;
  const hi = keys.find(k => k > x) ?? null;
  if (below(root, x) !== lo || above(root, x) !== hi) throw Error("Mismatch");
}
for (const x of [0, 8, 14, 20]) {
  console.log(x, below(root, x), above(root, x));
}
```

```text
0 null 1
8 6 10
14 10 null
20 14 null
```

````

The seat strictly before 8 is 6, the largest key of 8's left subtree, and the seat after it is 10. That “largest on the left, smallest on the right” pair is exactly what deleting a node with two children needs, which is the first topic of the next lecture.

[Answer a batch of floor and ceil queries](/practice/code/floor-and-ceil-in-bst/)


## Check for BST with One Child

### By hand

Could 8, 3, 6, 4 be a preorder in which every internal node has exactly one child? What if 7 follows the 4?

<details><summary>Draw the chain</summary>

![The chain 8, 3, 6, 4 would need a second branch at 6 for key 7.](images/one-child.svg)

*The dashed link is the first fork. A chain cannot take it.*

The path goes left to 3, right to 6 and left to 4. Every later key now has to stay between 3 and 6. Adding 7 would require a second child at 6. A path can zigzag as often as it likes while staying inside the interval.

</details>

### Step 1 · Look at every suffix

Preorder writes a parent before its children. In a chain **all** later keys must lie on the same side of that parent. Checking each remaining suffix works, but costs n(n−1)/2 inspections for increasing input.

### Step 2 · Carry just two numbers

The next item must be the only child. Each turn tightens one bound on the rest of the sequence. The check below compares a suffix scan with the interval method on every permutation of four keys, including orders that cannot be BST preorders at all.

````carousel

```python
from itertools import permutations


def slow(a):
    for i, x in enumerate(a):
        tail = a[i + 1:]
        if not (all(y < x for y in tail) or all(y > x for y in tail)):
            return False
    return True


def chain(a):
    lo, hi = -float("inf"), float("inf")
    for i in range(1, len(a)):
        x, y = a[i - 1], a[i]
        if y < x:
            hi = x
        else:
            lo = x
        if not lo < y < hi:
            return False
    return True


cases = list(permutations(range(4)))
print("checked:", len(cases))
print("mismatches:", sum(slow(a) != chain(a) for a in cases))
print(chain([8, 3, 6, 4]), chain([8, 3, 6, 4, 7]))
```

```text
checked: 24
mismatches: 0
True False
```

<!-- slide -->

```javascript
function slow(a) {
  return a.every((x, i) => {
    const tail = a.slice(i + 1);
    return tail.every(y => y < x) || tail.every(y => y > x);
  });
}
function chain(a) {
  let lo = -Infinity, hi = Infinity;
  for (let i = 1; i < a.length; i++) {
    const x = a[i - 1], y = a[i];
    if (y < x) hi = x;
    else lo = x;
    if (!(lo < y && y < hi)) return false;
  }
  return true;
}
function orders(a) {
  if (!a.length) return [[]];
  return a.flatMap(x =>
    orders(a.filter(y => y !== x)).map(rest => [x, ...rest]));
}
const cases = orders([0, 1, 2, 3]);
console.log("checked:", cases.length);
console.log("mismatches:", cases.filter(a => slow(a) !== chain(a)).length);
console.log(chain([8, 3, 6, 4]), chain([8, 3, 6, 4, 7]));
```

```text
checked: 24
mismatches: 0
true false
```

````

An empty sequence and a singleton both pass. A repeated key fails a strict bound, even when the equal ancestor is far away. The second method takes O(n) time and O(1) working space.

[Check a one-child preorder](/practice/code/check-for-bst-with-one-child/)

## Common Nodes in Two BST

### By hand

One partner lists seats 1, 3, 4, 6, 8, 10 and 14. Another lists 2, 4, 8 and 11. Add the seat numbers both partners list.

<details><summary>Find the matches</summary>

The common keys are 4 and 8. The answer is **12**. The question asks for the sum. Counting matches would give 2.

</details>

### Step 1 · Look up each key

Search the second tree once for every key in the first. If both are long chains this can be quadratic. A set makes the lookups cheap at the cost of storing the first tree’s keys. Can we use the order we already have?

### Step 2 · Merge two sorted sequences

If A offers 1 while B offers 2, the 1 cannot match anything left in B. Advance A alone. On equality add once and advance both. Start with arrays, then pause each traversal at the next key to avoid materializing either array.

| Head of A | Head of B | Action | Total |
|---|---|---|---|
| 1 | 2 | Advance A | 0 |
| 3 | 2 | Advance B | 0 |
| 3 | 4 | Advance A | 0 |
| 4 | 4 | Add 4, advance both | 4 |
| 6 | 8 | Advance A | 4 |
| 8 | 8 | Add 8, advance both | 12 |
| 10, then 14 | 11 | Advance A, then B ends | 12 |

### Step 3 · Pause each inorder traversal

A generator remembers its stack between calls. The left descent schedules smaller nodes first. After yielding a node, its right subtree supplies the next possible key. The merge works even if the two roots differ.

````carousel

```python
def ordered(p):
    stack = []
    while p or stack:
        while p:
            stack.append(p)
            p = p[1]
        p = stack.pop()
        yield p[0]
        p = p[2]


def shared(a, b):
    first, second = ordered(a), ordered(b)
    x, y = next(first, None), next(second, None)
    total = 0
    while x is not None and y is not None:
        if x < y:
            x = next(first, None)
        elif x > y:
            y = next(second, None)
        else:
            total += x
            x, y = next(first, None), next(second, None)
    return total


def leaf(x):
    return [x, None, None]


root = [8, [3, leaf(1), [6, leaf(4), None]], [10, None, leaf(14)]]
other = [4, leaf(2), [8, None, leaf(11)]]
print("set:", sum(set(ordered(root)) & set(ordered(other))))
print("streams:", shared(root, other))
```

```text
set: 12
streams: 12
```

<!-- slide -->

```javascript
function* ordered(p) {
  const stack = [];
  while (p || stack.length) {
    while (p) { stack.push(p); p = p[1]; }
    p = stack.pop();
    yield p[0];
    p = p[2];
  }
}
function shared(a, b) {
  const first = ordered(a), second = ordered(b);
  let x = first.next(), y = second.next(), total = 0;
  while (!x.done && !y.done) {
    if (x.value < y.value) x = first.next();
    else if (x.value > y.value) y = second.next();
    else {
      total += x.value;
      x = first.next();
      y = second.next();
    }
  }
  return total;
}
const leaf = x => [x, null, null];
const root = [8, [3, leaf(1), [6, leaf(4), null]], [10, null, leaf(14)]];
const other = [4, leaf(2), [8, null, leaf(11)]];
const keys = new Set(ordered(root));
let sum = 0;
for (const x of ordered(other)) if (keys.has(x)) sum += x;
console.log("set:", sum);
console.log("streams:", shared(root, other));
```

```text
set: 12
streams: 12
```

````

The two walks push and pop each node at most once. For n and m keys, time is O(n + m) and the two stacks need O(h₁ + h₂) space. A balanced pair needs only logarithmic path storage. Two chains can still require linear storage.

[Sum the common keys](/practice/code/common-nodes-in-two-bst/)

## BST nodes in a range

### By hand

How many available seats lie from 4 through 10 inclusive? Which two keys can you skip entirely?

<details><summary>Check the endpoints</summary>

Count 4, 6, 8 and 10. At 3 the entire left side is too small, so skip 1. At 10 the entire right side is too large, so skip 14.

</details>

### Step 1 · Count with a complete traversal

Inorder gives a reference answer. Check each key against both endpoints. This touches all seven seats, even for a request that covers only one.

### Step 2 · Stop at the boundary

Count the current node with **inclusive** comparisons. Descend left only if a smaller key could still qualify. Descend right only if a larger key could qualify. This is why the branching comparisons are **strict**.

![Four matches in the inclusive range from 4 to 10. The branches to 1 and 14 are skipped.](images/range.svg)

*Count the filled nodes. The dashed branches are never visited.*

````carousel

```python
def count(root, lo, hi):
    todo = [root] if root else []
    hits = visits = 0
    while todo:
        x, left, right = todo.pop()
        visits += 1
        if lo <= x <= hi:
            hits += 1
        if left and lo < x:
            todo.append(left)
        if right and x < hi:
            todo.append(right)
    return hits, visits


def leaf(x):
    return [x, None, None]


root = [8, [3, leaf(1), [6, leaf(4), None]], [10, None, leaf(14)]]
keys = [1, 3, 4, 6, 8, 10, 14]
for lo in range(16):
    for hi in range(16):
        assert count(root, lo, hi)[0] == sum(lo <= x <= hi for x in keys)
print("matches, visits:", *count(root, 4, 10))
print("intervals checked:", 16 * 16)
```

```text
matches, visits: 4 5
intervals checked: 256
```

<!-- slide -->

```javascript
function count(root, lo, hi) {
  const todo = root ? [root] : [];
  let hits = 0, visits = 0;
  while (todo.length) {
    const [x, left, right] = todo.pop();
    visits++;
    if (lo <= x && x <= hi) hits++;
    if (left && lo < x) todo.push(left);
    if (right && x < hi) todo.push(right);
  }
  return [hits, visits];
}
const leaf = x => [x, null, null];
const root = [8, [3, leaf(1), [6, leaf(4), null]], [10, null, leaf(14)]];
const keys = [1, 3, 4, 6, 8, 10, 14];
for (let lo = 0; lo < 16; lo++) {
  for (let hi = 0; hi < 16; hi++) {
    const want = keys.filter(x => lo <= x && x <= hi).length;
    if (count(root, lo, hi)[0] !== want) throw Error("Mismatch");
  }
}
console.log("matches, visits:", ...count(root, 4, 10));
console.log("intervals checked:", 16 * 16);
```

```text
matches, visits: 4 5
intervals checked: 256
```

````

The only visited keys outside the answer lie along the two boundary paths. For k matches the work is O(h + k) and the stack uses O(h) space. When the interval includes everything, the traversal still needs to count every node.

[Count keys in a range](/practice/code/bst-nodes-in-a-range/)

## Which tool?

| You are given | Keep | Reason |
|---|---|---|
| An exact target | One link | Only one subtree can contain it |
| Sorted input | Two array indices | Direct construction skips repeated searches |
| A possibly corrupt tree | Two bounds per pending node | Both ancestors and parents constrain a key |
| A target in a gap | Two best keys | The best key on each side is one you have already walked past |
| A preorder with no forks | One pair of strict bounds | There is no sibling to return to |
| Two ordered trees | Two pending paths | Each yields the next smallest key |
| A closed range | Two endpoints and a count | Both subtrees may contain answers |

## Tricks and traps

- **Height and balance.** Seven nodes can occupy three to seven levels. A search promise alone says nothing about shape.
- **Equal keys.** A set can ignore a repeated insertion. Validation must still reject two stored copies under the strict rule.
- **Missing values.** A floor of zero is an answer. Use a separate missing marker.
- **Large inputs.** Prefer a loop or explicit stack when a chain could exceed the language call limit.
- **Shared keys.** Advancing both streams on unequal heads can skip a later match. Try [2, 5] and [5].

## Cheat sheet

| Operation | Time | Working space |
|---|---|---|
| Iterative find or neighbors | O(h) on a nonempty tree | O(1) |
| Recursive insert | O(h) on a nonempty tree | O(h) |
| Build from sorted input | O(n) | O(log n) |
| Validate | O(n) | O(h) |
| Test a chain preorder | O(n) | O(1) |
| Sum common keys | O(n + m) | O(h₁ + h₂) |
| Count in range | O(h + k) | O(h) |

## What this lecture leaves out

Deleting a key is not here. It has three cases (a leaf, one child, two children) and the two-child case uses the neighbor idea from Step 3. It opens [Binary Search Trees 2](../04-binary-search-trees-2/README.md), together with the kth smallest key.

## Real-world examples

A version registry uses the floor to find the latest version at or before a release. A timetable uses the ceil for departures at or after a requested time. A reporting system can merge two sorted exports to reconcile identifiers. If several records share a timestamp, store a bucket per time or compare pairs of time and ID.

## Practice

**1.** Insert 12, 5, 18, 9, 7. Where does 8 belong?

<details><summary>Answer</summary>

Follow 12 → 5 → 9 → 7. Attach 8 as the right child of 7. The tightest interval is (7, 9).

</details>

**2.** Give a tree whose root has children of equal height but which fails the balance condition lower down.

<details><summary>Answer</summary>

Use root 4 with a left chain 3 → 2 → 1 and a right chain 5 → 6 → 7. At node 3 the two child heights are 2 and 0. The root alone would pass.

</details>

**3.** Can [8, 3, 6, 4, 7] describe a valid BST even though the one-child test fails?

<details><summary>Answer</summary>

Yes. Give 8 a left child 3 and 3 a right child 6. Give 6 the two children 4 and 7. The tree is ordered and has a fork.

</details>

**4.** How would you choose the nearest available seat when both sides are equally far away?

<details><summary>Answer</summary>

Specify a tie rule first. If lower seats win, choose the floor when both distances are equal. Check missing sides before subtracting. With neither side present, report that the row is full.

</details>

## Project · Build a seat finder

1. Load the original seven available seats. Keep the set of keys distinct.
2. Accept a preferred seat. Return the exact seat when available, otherwise show both alternatives.
3. Process cancellations by inserting a seat. After adding 5 twice, a range query [4, 6] must count three distinct seats.
4. Compare each result against a sorted list. Log the search path for the first disagreement.
5. Import the same keys in increasing order and by midpoint construction. Report the largest number of nodes visited in any successful lookup.

An extension for frequent range counts is to store each subtree’s size. The study guide derives how two rank queries can replace a full count.

## Interview questions

> [!interview] How can lookup be slow even when every comparison is correct?
> Sorted insertion can create a chain. The last key requires n inspections. A balanced tree limits the height, which is the quantity the lookup actually depends on.

> [!interview] Is a sorted inorder sequence enough to validate this tree?
> Yes, if it increases strictly. Every left descendant appears before its root and every right descendant appears after it. A repeated key breaks the strict rule.

> [!interview] Which approach would you use for a million neighbor queries on a fixed chain?
> Flatten it once in inorder, then use binary search for each request. This spends O(n) space to avoid repeated linear walks. For frequent changes consider a balanced ordered collection.

> [!interview] How would you check a balanced construction if several shapes are valid?
> Compare inorder with the input and compute heights from the leaves upwards. Reject a height difference greater than one at any node.

## Quiz

1. A root of 12 has a left child 4. Can 13 be the right child of 4?
2. Which value is both the floor and ceil of a stored key x?
3. If a query is below every key, which neighbor is missing?
4. Can a chain change direction twice?
5. When merging heads 3 and 7, which stream advances?
6. With interval [6, 6] at key 6, which children should be visited?

<details><summary>Answers and reasoning</summary>

1. No. The path through 4 still imposes an upper limit of 12.
2. The exact key x satisfies both inclusive comparisons.
3. The floor is missing. The minimum is the ceil.
4. Yes. The sequence 8, 3, 6, 4 turns left, right and left.
5. Advance 3. Nothing remaining in the other stream can match it.
6. Neither. Count 6 once and stop at this node.

</details>

[Take the full 16-question quiz with explanations](/practice/quiz/binary-search-trees-1/)

## Glossary

- **Ancestor** — an earlier node on the path to a key.
- **Height** — occupied levels along the longest path here.
- **Inorder** — left subtree, node, right subtree.
- **Preorder** — node, left subtree, right subtree.
- **Floor and ceil** — greatest key at or below a target and least key at or above it.
- **Pruning** — skipping a branch once its entire key range is irrelevant.

## Practice problems for this lecture

| Problem | What to work out | Level | |
|---|---|---|---|
| Sorted Array To Balanced BST | Pick a midpoint and connect both halves | Easy | [Solve it now](/practice/code/sorted-array-to-balanced-bst/) |
| Valid Binary Search Tree | Preserve the older limit | Easy | [Solve it now](/practice/code/validate-binary-search-tree/) |
| Floor and Ceil in BST | Save the best candidate on each side | Medium | [Solve it now](/practice/code/floor-and-ceil-in-bst/) |
| Check for BST with One Child | Recognize one narrowing path | Easy | [Solve it now](/practice/code/check-for-bst-with-one-child/) |
| Common Nodes in Two BST | Merge two sorted streams | Medium | [Solve it now](/practice/code/common-nodes-in-two-bst/) |
| BST nodes in a range | Count matches and prune the search | Medium | [Solve it now](/practice/code/bst-nodes-in-a-range/) |

## Go deeper on the site

- [Tree traversals](../../05-advanced-dsa-2/14-trees-1/README.md) for the stack behind inorder
- [Binary search](../../05-advanced-dsa-2/01-binary-search-1/README.md) for finding boundaries in an array
- [Lecture 62 on the problem map](/practice/problem-map/#lecture-62)

## Further reading & sources

- [Princeton Algorithms · Binary Search Trees](https://algs4.cs.princeton.edu/32bst/) covers ordered queries, subtree sizes and range search.

## Next

Previous: [Queues and Deques](../02-queues-and-deques/README.md) · Next: [Binary Search Trees 2](../04-binary-search-trees-2/README.md) · Track overview: [Track: Advanced DSA 3](../README.md)
