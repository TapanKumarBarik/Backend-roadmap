# LCA and Problems on Trees

<!-- hero: tree -->
**Track 06: Advanced DSA 3 · Lecture 64 of 182 · Day 66** · Prerequisites: [Binary Search Trees 2](../04-binary-search-trees-2/README.md) and [Tree traversals](../../05-advanced-dsa-2/14-trees-1/README.md).

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/06-advanced-dsa-3/05-lca-and-problems-on-trees.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. Merge target sightings from both children.
> 2. Cross parent links and stop after exactly C waves.
> 3. Score both arms but return one height.
> 4. Keep the pivot even when both arms lose value.
> 5. Leave both corners to the leaf pass.

## Roadmap

A request fans out across services. Call 2 stalled, and call 9 timed out. Which call started both branches? Call IDs tell you nothing about execution order. Follow the links in this trace and find the deepest shared caller.

> [!key] Every simple path has a unique highest node. Two arms can meet there, but only one arm can continue to a parent. This distinction explains both diameter and maximum path sum.

![Two calls share a caller. 7 connects to 4. 7 connects to 1. 4 connects to 2. 4 connects to 9. 1 connects to 8. 1 connects to 3.](images/overview.svg)

*Calls 2 and 9 meet at 4. Call 7 is higher.*

## Find the lowest common ancestor

### By hand

Where do 2 and 9 meet? What if the targets are 4 and 9?

<details><summary>Reveal the reasoning</summary>

Both answers are 4. A node belongs to its own subtree. The root 7 is also a common ancestor, but a lower one exists.

</details>

### Step 1 · Start with a direct approach

Save the two paths [7,4,2] and [7,4,9]. The last position before they diverge is 4. Finding the paths can visit the entire tree, and copying a growing path on every call can be quadratic on a chain.

### Step 2 · Merge target sightings from both children

Return the current node if it is a target. Otherwise ask both children. Two nonempty replies mean the targets split here. With one reply, pass it up. Compare node identities. This short version assumes both nodes exist.

| Call | Left | Right | Return |
| --- | --- | --- | --- |
| 2 | target | — | 2 |
| 9 | target | — | 9 |
| 4 | 2 | 9 | 4 |
| 7 | 4 | empty | 4 |

A single traversal takes O(n) time and O(h) stack space for h occupied levels. The edge distance between two nodes is the sum of their depths minus twice the depth of their LCA. The shared part of the route was counted twice.

### Run the example

````carousel

```python
class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def lowest_common_ancestor(root, p, q):
    if root is None or root is p or root is q:
        return root
    left = lowest_common_ancestor(root.left, p, q)
    right = lowest_common_ancestor(root.right, p, q)
    if left is not None and right is not None:
        return root                       # p and q are on different sides: this is where their paths split
    return left if left is not None else right

N = TreeNode
t = N(7, N(4, N(2), N(9)), N(1, N(8), N(3)))
print(lowest_common_ancestor(t,t.left.left,t.left.right).val)
```

```text
4
```

<!-- slide -->

```javascript
function N(val, left = null, right = null) {
  return {val, left, right};
}

function lowest_common_ancestor(node, p, q) {
  if (!node || node === p || node === q) return node;
  const a = lowest_common_ancestor(node.left, p, q);
  const b = lowest_common_ancestor(node.right, p, q);
  return a && b ? node : a || b;
}

const t = N(7, N(4, N(2), N(9)), N(1, N(8), N(3)));
console.log(JSON.stringify(lowest_common_ancestor(t,t.left.left,t.left.right).val));
```

```text
4
```

````

[Solve Lowest Common Ancestor in the Practice Center](/practice/code/lowest-common-ancestor/)

### When a target might be missing

The short version trusts its input. If `q` is not in the tree, it returns `p` anyway, which looks like a valid answer. To be safe, let every call report **which targets its subtree contains** as a two-bit mask (`p` is bit 1, `q` is bit 2) and keep the first node whose mask becomes `11`. If no node ever reaches `11`, one target is missing and the answer is empty.

````carousel

```python
class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val, self.left, self.right = val, left, right


def quick(root, p, q):
    if root is None or root is p or root is q:
        return root
    a, b = quick(root.left, p, q), quick(root.right, p, q)
    return root if a and b else a or b


def checked(root, p, q):
    def walk(node):
        if node is None:
            return 0, None
        lm, la = walk(node.left)
        rm, ra = walk(node.right)
        mask = lm | rm | (1 if node is p else 0) | (2 if node is q else 0)
        if la or ra:
            return mask, la or ra
        return mask, node if mask == 3 else None
    return walk(root)[1]


N = TreeNode
t = N(7, N(4, N(2), N(9)), N(1, N(8), N(3)))
two, nine, four, ghost = t.left.left, t.left.right, t.left, N(5)
print(checked(t, two, nine).val, checked(t, four, nine).val)
print(checked(t, two, ghost), quick(t, two, ghost).val)
```

```text
4 4
None 2
```

<!-- slide -->

```javascript
function N(val, left = null, right = null) {
  return {val, left, right};
}
function quick(root, p, q) {
  if (!root || root === p || root === q) return root;
  const a = quick(root.left, p, q), b = quick(root.right, p, q);
  return a && b ? root : a || b;
}
function checked(root, p, q) {
  function walk(node) {
    if (!node) return [0, null];
    const [lm, la] = walk(node.left);
    const [rm, ra] = walk(node.right);
    const mask = lm | rm | (node === p ? 1 : 0) | (node === q ? 2 : 0);
    if (la || ra) return [mask, la || ra];
    return [mask, mask === 3 ? node : null];
  }
  return walk(root)[1];
}
const t = N(7, N(4, N(2), N(9)), N(1, N(8), N(3)));
const two = t.left.left, nine = t.left.right, four = t.left, ghost = N(5);
console.log(checked(t, two, nine).val, checked(t, four, nine).val);
console.log(checked(t, two, ghost), quick(t, two, ghost).val);
```

```text
4 4
null 2
```

````

The checked version costs the same O(n) time and O(h) stack. Pay for it when the targets come from user input; skip it when they are known to be nodes of this tree.

## Walk exactly C edges

### By hand

From 4, which calls are two edges away?

<details><summary>Reveal the reasoning</summary>

Call 1 alone. The first wave contains 2, 9 and 7. The only new neighbor in the second wave is 1.

</details>

### Step 1 · Start with a direct approach

Compute an LCA for every possible endpoint. Repeating an O(n) traversal n times costs O(n²).

### Step 2 · Cross parent links and stop after exactly C waves

Store each child's parent once. Start a breadth-first search at the target. Mark nodes when enqueued and expand one complete wave at a time. If the target is absent return an empty list. Sort just the final wave as requested.

![The second wave contains just call 1. Its children are one hop too far.](images/waves.svg)

*The second wave contains just call 1. Its children are one hop too far.*

| Distance | Wave | Already seen |
| --- | --- | --- |
| 0 | 4 | — |
| 1 | 2 9 7 | 4 |
| 2 | 1 | 7 |
| 3 | 8 3 | 1 |

For r results this costs O(n + r log r) time and O(n) space. With distinct integer keys you can use values for lookup. Repeated display labels require identities.

### Run the example

````carousel

```python
class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def at_distance(root, target, c):
    if not root:
        return []
    parent = {root: None}
    todo = [root]
    start = None
    while todo:
        p = todo.pop()
        if p.val == target:
            start = p
        for q in (p.left, p.right):
            if q:
                parent[q] = p
                todo.append(q)
    if start is None:
        return []
    seen = {start}
    layer = [start]
    for _ in range(c):
        if not layer:
            break
        following = []
        for p in layer:
            for q in (p.left, p.right, parent[p]):
                if q and q not in seen:
                    seen.add(q)
                    following.append(q)
        layer = following
    return sorted(p.val for p in layer)

N = TreeNode
t = N(7, N(4, N(2), N(9)), N(1, N(8), N(3)))
print(at_distance(t,4,2))
print(at_distance(t,4,0), at_distance(t,4,1), at_distance(t,4,3), at_distance(t,5,1))
```

```text
[1]
[4] [2, 7, 9] [3, 8] []
```

<!-- slide -->

```javascript
function N(val, left = null, right = null) {
  return {val, left, right};
}

function at_distance(root, target, c) {
  const parent = new Map();
  const stack = root ? [root] : [];
  let start;
  while (stack.length) {
    const p = stack.pop();
    if (p.val === target) start = p;
    for (const x of [p.left, p.right]) {
      if (!x) continue;
      parent.set(x, p);
      stack.push(x);
    }
  }
  if (!start || c < 0) return [];
  let wave = [start];
  const seen = new Set(wave);
  while (wave.length && c-- > 0) {
    const next = [];
    for (const p of wave) {
      for (const x of [p.left, p.right, parent.get(p)]) {
        if (!x || seen.has(x)) continue;
        seen.add(x);
        next.push(x);
      }
    }
    wave = next;
  }
  return wave.map(n => n.val).sort((a,b) => a-b);
}

const t = N(7, N(4, N(2), N(9)), N(1, N(8), N(3)));
console.log(JSON.stringify(at_distance(t,4,2)));
console.log(JSON.stringify([0,1,3].map(c => at_distance(t,4,c))), JSON.stringify(at_distance(t,5,1)));
```

```text
[1]
[[4],[2,7,9],[3,8]] []
```

````

[Solve Node distance C in binary tree in the Practice Center](/practice/code/node-distance-c-in-binary-tree/)

## Measure the diameter

### By hand

How long is the route from 2 through 7 to 8?

<details><summary>Reveal the reasoning</summary>

Four edges. Five calls appear along it. Every leaf is two edges below 7, so four is also the diameter.

</details>

### Step 1 · Start with a direct approach

At every node separately compute the height of each child. In a chain the suffix lengths add to a quadratic number of visits.

### Step 2 · Score both arms but return one height

Let a missing child report zero occupied levels. Each child height is exactly the number of edges you can take from the current node into that child. Save their sum as a candidate. Return one plus the larger height.

| Node | Left height | Right height | Candidate | Return |
| --- | --- | --- | --- | --- |
| 2 | 0 | 0 | 0 | 1 |
| 4 | 1 | 1 | 2 | 2 |
| 1 | 1 | 1 | 2 | 2 |
| 7 | 2 | 2 | 4 | 3 |

Each node merges two integers once. Time is O(n) and stack space O(h). The best candidate may belong to a node far below the root.

Choose postorder. Watch both children finish before their parent can combine the heights.

<!-- play: traversal-stack -->

### Run the example

````carousel

```python
class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def tree_diameter(root):
    longest = 0

    def depth(node):
        """Number of nodes on the longest path from `node` down to a leaf (0 for no node)."""
        nonlocal longest
        if node is None:
            return 0
        left = depth(node.left)
        right = depth(node.right)
        longest = max(longest, left + right)      # the longest path that bends at this node has left + right edges
        return 1 + max(left, right)

    depth(root)
    return longest

N = TreeNode
t = N(7, N(4, N(2), N(9)), N(1, N(8), N(3)))
print(tree_diameter(t))
```

```text
4
```

<!-- slide -->

```javascript
function N(val, left = null, right = null) {
  return {val, left, right};
}

function tree_diameter(root) {
  let best = 0;
  function levels(p) {
    if (!p) return 0;
    const a = levels(p.left), b = levels(p.right);
    best = Math.max(best, a + b);
    return 1 + Math.max(a, b);
  }
  levels(root);
  return best;
}

const t = N(7, N(4, N(2), N(9)), N(1, N(8), N(3)));
console.log(JSON.stringify(tree_diameter(t)));
```

```text
4
```

````

[Solve Diameter of a Binary Tree in the Practice Center](/practice/code/binary-tree-diameter/)

## Maximize a nonempty path sum

### By hand

Replace the root value by −20. Is joining the best left and right arms still a good idea?

<details><summary>Reveal the reasoning</summary>

The best arms give 4 + 9 = 13 and 1 + 8 = 9. Crossing costs 20, leaving 2. Staying inside the left subtree gives 2 + 4 + 9 = 15.

</details>

### Step 1 · Start with a direct approach

Start a walk at every node and try every endpoint. Even reusing running sums gives O(n²) work.

### Step 2 · Keep the pivot even when both arms lose value

Use postorder again. A negative child gain can be dropped. Score the pivot with both useful arms, then return its value plus the better arm. Initialize the best score from a real node so a negative tree cannot choose an empty path.

![Gains 13 and 9 reach the root. The score of 15 through node 4 stays local.](images/gain.svg)

*Gains 13 and 9 reach the root. The score of 15 through node 4 stays local.*

| Pivot | Left gain | Right gain | Score | Return |
| --- | --- | --- | --- | --- |
| 4 | 2 | 9 | 15 | 13 |
| 1 | 8 | 3 | 12 | 9 |
| −20 | 13 | 9 | 2 | −7 |

The running best and the returned value serve different callers. The whole traversal costs O(n) time and O(h) stack space. A third arm would create a fork.

### Run the example

````carousel

```python
class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def max_path(root):
    best = root.val
    def gain(p):
        nonlocal best
        if not p:
            return 0
        left = max(0, gain(p.left))
        right = max(0, gain(p.right))
        best = max(best, p.val + left + right)
        return p.val + max(left, right)
    gain(root)
    return best

N = TreeNode
t = N(7, N(4, N(2), N(9)), N(1, N(8), N(3)))
print(max_path(N(-20,t.left,t.right)))
print(max_path(N(-6, N(-3), N(-9))), max_path(N(5)))
```

```text
15
-3 5
```

<!-- slide -->

```javascript
function N(val, left = null, right = null) {
  return {val, left, right};
}

function max_path(root) {
  let best = root.val;
  function gain(p) {
    if (!p) return 0;
    const a = Math.max(0, gain(p.left));
    const b = Math.max(0, gain(p.right));
    best = Math.max(best, p.val + a + b);
    return p.val + Math.max(a, b);
  }
  gain(root);
  return best;
}

const t = N(7, N(4, N(2), N(9)), N(1, N(8), N(3)));
console.log(JSON.stringify(max_path(N(-20,t.left,t.right))));
console.log(max_path(N(-6, N(-3), N(-9))), max_path(N(5)));
```

```text
15
-3 5
```

````

[Solve Max Sum Path in Binary Tree in the Practice Center](/practice/code/max-sum-path-in-binary-tree/)

## Trace the outside edge

### By hand

Which IDs do you see walking anticlockwise around the original trace?

<details><summary>Reveal the reasoning</summary>

7, 4, 2, 9, 8, 3, 1. The two bottom corners appear only once.

</details>

### Step 1 · Start with a direct approach

Recording each level's endpoints misses leaves inside a wide level. A full drawing with coordinates adds unnecessary sorting and storage.

### Step 2 · Leave both corners to the leaf pass

Emit the root once. Follow the left rim preferring left and falling back to right. Skip leaves on both rims. Collect leaves left to right from the two subtrees, then append the right rim in reverse with the opposite preference.

| Part | Emit | Avoid |
| --- | --- | --- |
| Root | 7 | repeating it |
| Left | 4 | leaf 2 |
| Leaves | 2 9 8 3 | internal calls |
| Right | 1 | leaf 3 |

Leaf collection dominates at O(n) time. The recursion and buffered right rim cost O(h) beyond the answer. A lone root is already complete.

### Run the example

````carousel

```python
class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def boundary(root):
    def leaf(p):
        return not p.left and not p.right
    if not root:
        return []
    out = [root.val]
    p = root.left
    while p and not leaf(p):
        out.append(p.val)
        p = p.left or p.right
    def leaves(p):
        if not p:
            return
        if leaf(p):
            out.append(p.val)
        else:
            leaves(p.left)
            leaves(p.right)
    leaves(root.left)
    leaves(root.right)
    p, right = root.right, []
    while p and not leaf(p):
        right.append(p.val)
        p = p.right or p.left
    return out + right[::-1]

N = TreeNode
t = N(7, N(4, N(2), N(9)), N(1, N(8), N(3)))
print(boundary(t))
print(boundary(N(1)), boundary(N(1, None, N(2, None, N(3)))), boundary(N(1, N(2, N(3)))))
```

```text
[7, 4, 2, 9, 8, 3, 1]
[1] [1, 3, 2] [1, 2, 3]
```

<!-- slide -->

```javascript
function N(val, left = null, right = null) {
  return {val, left, right};
}

function boundary(root) {
  if (!root) return [];
  const leaf = p => !p.left && !p.right;
  const out = [root.val], right = [];
  function leaves(p) {
    if (!p) return;
    if (leaf(p)) out.push(p.val);
    leaves(p.left);
    leaves(p.right);
  }
  for (let p = root.left; p && !leaf(p); p = p.left || p.right)
    out.push(p.val);
  leaves(root.left);
  leaves(root.right);
  for (let p = root.right; p && !leaf(p); p = p.right || p.left)
    right.push(p.val);
  return out.concat(right.reverse());
}

const t = N(7, N(4, N(2), N(9)), N(1, N(8), N(3)));
console.log(JSON.stringify(boundary(t)));
console.log(JSON.stringify([boundary(N(1)), boundary(N(1, null, N(2, null, N(3)))), boundary(N(1, N(2, N(3))))]));
```

```text
[7,4,2,9,8,3,1]
[[1],[1,3,2],[1,2,3]]
```

````

[Solve Boundary Traversal Of Binary Tree in the Practice Center](/practice/code/boundary-traversal-of-binary-tree/)

## Tricks and traps

| Task | Watch for | Rule |
|---|---|---|
| Find the deepest shared caller | Comparing labels instead of references | Merge target sightings from both children. |
| List nodes C edges away | Following a parent straight back | Cross parent links and stop after exactly C waves. |
| Find the longest route | Checking only the root | Score both arms but return one height. |
| Find the best signed path | Allowing an empty path | Keep the pivot even when both arms lose value. |
| Trace the outline | Collecting a leaf twice | Leave both corners to the leaf pass. |

## Cheat sheet

- **LCA.** A single traversal takes O(n) time and O(h) stack space for h occupied levels. The edge distance between two nodes is the sum of their depths minus twice the depth of their LCA. The shared part of the route was counted twice.
- **Frontier.** For r results this costs O(n + r log r) time and O(n) space. With distinct integer keys you can use values for lookup. Repeated display labels require identities.
- **Diameter.** Each node merges two integers once. Time is O(n) and stack space O(h). The best candidate may belong to a node far below the root.
- **Gain.** The running best and the returned value serve different callers. The whole traversal costs O(n) time and O(h) stack space. A third arm would create a fork.
- **Boundary.** Leaf collection dominates at O(n) time. The recursion and buffered right rim cost O(h) beyond the answer. A lone root is already complete.

## Practice

**1.** A is an ancestor of B. What is their LCA?

<details><summary>Answer</summary>

A. A is in its own subtree and contains B.

</details>

**2.** Why record parent links?

<details><summary>Answer</summary>

To reach nodes outside the target subtree. The first edge toward a sibling leads upward.

</details>

**3.** Child heights in occupied levels are 4 and 2. What diameter candidate crosses the node?

<details><summary>Answer</summary>

6. Each child height counts the reach from the current pivot in edges.

</details>

**4.** A pivot 4 has child gains −8 and 3. What is the best score through it?

<details><summary>Answer</summary>

7. Drop the negative arm and include the pivot.

</details>

## Project · Inspect a call trace

Build a trace inspector. Give each call an ID separate from its latency. Look up the shared caller of two IDs and list the IDs two hops from it. Then label each node with a signed performance gain. Show a trace where the longest route and the largest gain use different endpoints.

## Interview questions

> [!interview] Why can the quick version stop at a target?
> With both references guaranteed, its partner is below it or outside its subtree. In the first case the target is the answer. In the second its identity is enough evidence for a higher split. The presence-checking version must keep looking.

> [!interview] How could you answer one distance query without a parent map?
> Save the root-to-target path. Collect descendants C levels below the target. For each ancestor d edges up, include it when d equals C or explore its opposite child to depth C minus d minus one. These regions are disjoint.

> [!interview] How would you print the endpoints?
> Return the deepest descendant together with its height. Whenever the sum improves, save the two descendants, substituting the pivot on an empty side. Reconstruct the route once at the end to avoid copying every partial route.

> [!interview] What if all values are negative?
> Every extra node decreases the sum. A single largest node wins. Clipping child contributions is safe because the pivot remains compulsory in each candidate.

> [!interview] Why use a separate leaf pass?
> Leaves can sit between the rims at different depths. A left-first depth-first traversal preserves their horizontal order even when a shallow leaf appears after a much deeper one.

## Quiz

1. Two nodes have the same label. How do you test whether one is the target?
2. What does a two-target presence mask of binary 11 mean?
3. When should BFS mark a new node seen?
4. Child heights in occupied levels are 4 and 2. What diameter candidate crosses the node?
5. A root −6 has leaves −3 and −9. What is the best nonempty sum?
6. What is the boundary on a right-only chain A to B to C?

<details><summary>Check your answers</summary>

1. Compare references. Labels and depths need not identify nodes.
2. Both found. Each target owns a different bit.
3. At enqueue time. An enqueued node already has its shortest distance.
4. 6. Each child height counts the reach from the current pivot in edges.
5. −3. The least negative singleton wins.
6. A C B. Emit the root, the leaf, then the right rim upwards.

</details>

[Take the full 16-question quiz with explanations](/practice/quiz/lca-and-problems-on-trees/)

## Glossary

- **LCA** — The deepest node whose subtree contains both targets.
- **Frontier** — All nodes reached at the same distance for the first time.
- **Diameter** — The largest edge count on any simple path.
- **Gain** — The best sum starting at a node and following one downward arm.
- **Boundary** — Root, left rim, leaves and reversed right rim in that order.

## Practice problems for this lecture

| Problem | What to work out | Level | |
|---|---|---|---|
| Node distance C in binary tree | List nodes C edges away | Hard | [Solve it now](/practice/code/node-distance-c-in-binary-tree/) |
| Diameter of a Binary Tree | Find the longest route | Medium | [Solve it now](/practice/code/binary-tree-diameter/) |
| Max Sum Path in Binary Tree | Find the best signed path | Medium | [Solve it now](/practice/code/max-sum-path-in-binary-tree/) |
| Boundary Traversal Of Binary Tree | Trace the outline | Medium | [Solve it now](/practice/code/boundary-traversal-of-binary-tree/) |

## Go deeper on the site

- [Lecture 64 on the problem map](/practice/problem-map/#lecture-64)
- [Queues and deques](../02-queues-and-deques/README.md)
- [Advanced DSA 3](../README.md)

## Further reading & sources

- [OpenDSA · Binary Tree Traversals](https://opendsa-server.cs.vt.edu/ODSA/Books/Everything/html/BinaryTreeTraversal.html)

## Next

Previous: [Binary Search Trees 2](../04-binary-search-trees-2/README.md) · Next: [Problems on Trees 2](../06-problems-on-trees-2/README.md) · Track overview: [Track: Advanced DSA 3](../README.md)
