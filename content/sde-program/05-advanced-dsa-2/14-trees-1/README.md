# Trees 1

<!-- hero: tree -->
**Track 05: Advanced DSA 2 · Lecture 58 of 182 · Day 59** · Prerequisites: [Stacks 2](../13-stacks-2/README.md) (lecture 57): the stack, and an item that waits until its turn; [Recursion 1](../../03-problem-solving-foundations-2/06-recursion-1/README.md) (lecture 22): a function that calls itself, and the call stack

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/05-advanced-dsa-2/14-trees-1.pdf) (6 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **A binary tree is a node with two children that are trees:** a left one and a right one, each possibly missing. Counting, summing, the largest value and the height all **visit every node once**, in any order. The tree of 6 nodes in this lecture is counted by a recursion in 13 calls: two for every node and one for the start.
> 2. **Recursion goes as deep as the tree is tall.** Python stops at about 1,000 nested calls, so a path of 3,000 nodes cannot be counted that way. A stack of your own does the same visit in 3,000 steps, in memory you control.
> 3. **The height is the largest depth:** put the depth beside each node on the stack, and a child has its parent's depth plus 1. Count edges or nodes, as the statement says: the tree of 6 nodes has height 2 in edges and 3 in nodes.
> 4. **Preorder, inorder and postorder differ only in when the node is written down:** before its two sides, between them, or after them. Preorder pushes the right child first, so the left child comes off first.
> 5. **Inorder waits on the way down; postorder is preorder backwards.** Inorder goes left pushing every node, then pops, writes and turns right: for a path to the left the stack holds all 3,000 nodes, and for a path to the right just 1. Postorder is node, right side, left side, reversed.

## Roadmap

A tree is a linked list where each node has **two** next pointers. Everything in this lecture is the same visit: **go to every node once**. What changes is what you do at a node, and in which order the nodes come. Each problem is taught the same way as before: **by hand**, then **the recursive way** with its cost counted, then **one change at a time**, each version checked against the one before on random trees.

The map lists seven problems for this day, and all are new: [Nodes Count](/practice/code/nodes-count/), [Nodes Sum](/practice/code/nodes-sum/), [Tree Height](/practice/code/tree-height/), [Nodes Max](/practice/code/nodes-max/), and the three traversals, [Preorder](/practice/code/preorder-traversal/), [Inorder](/practice/code/inorder-traversal/) and [Postorder](/practice/code/postorder-traversal/). The map gives a one-line description of each and not its statement, so the statements on the site are our own: each function takes the root of a binary tree, the height counts **edges** (one node has height 0 and the empty tree -1), and the large tests are paths of 3,000 nodes, which is deeper than Python's recursion allows, so every solution keeps its own stack. The site's [Maximum Depth of Binary Tree](/practice/code/maximum-depth-of-binary-tree/) is the same longest path counted in nodes.

After this lecture you will be able to:

- say what a binary tree, a root, a leaf, a subtree, a depth and a height are
- count, sum and find the largest value of a tree, with a recursion and with a stack of your own
- find the height of a tree with the depth kept beside each node
- write preorder, inorder and postorder without recursion, and say why each stack looks as it does
- say what a path of 3,000 nodes does to a recursion, and to each of the three stacks

> [!key] A tree is **a node and two smaller trees**, so a recursion fits it, and the call stack of the recursion is a stack of the nodes that are **not finished yet**. A stack of your own is the same thing in memory you control: it does not stop at 1,000 calls. Every walk in this lecture pushes each node once and pops it once, so it is O(n); the only thing that differs between the walks is **when the node is written down**.

## A puzzle: the tree of the family

Here is a tree of six people. The grandparent `1` has two children, `2` and `3`. The child `2` has two children, `4` and `5`. The child `3` has only a right child, `6`.

```text
      1
     / \
    2   3
   / \   \
  4   5   6
```

You walk round the tree: you start at `1`, go down to the left as far as you can, and every time you come back up to a person you write that person down **the last time you pass**, after both of their sides. What list do you write?

<details>
<summary>Answer</summary>

**4, 5, 2, 6, 3, 1.** You reach 4 (a leaf, nothing below), then 5, and then you come back up to 2 and write it, because both of its sides are done. Then the right side of 1: 6, then 3, and at the end 1. Writing a node after its two sides is **postorder**, the last of the three orders of today.

</details>

## Count, sum, largest and height: visit every node once

[Nodes Count](/practice/code/nodes-count/): the number of nodes. [Nodes Sum](/practice/code/nodes-sum/): the sum of the values. [Nodes Max](/practice/code/nodes-max/): the largest value. [Tree Height](/practice/code/tree-height/): the number of **edges** on the longest path from the root down to a leaf, with the empty tree at -1.

### By hand

What are the count, the sum, the largest value and the height of the tree of the puzzle?

<details>
<summary>Answer</summary>

**6 nodes, sum 21, largest 6, and height 2** in edges (the paths `1 → 2 → 4`, `1 → 2 → 5` and `1 → 3 → 6` all have 2 edges). Counted in nodes, the longest path has 3, so a statement that counts nodes says 3. That one word, edges or nodes, is the trap of the height.

</details>

### Step 1: the recursive way

A tree is a node and two smaller trees, and an empty tree is a tree too. So `count(node)` is 0 for an empty tree and `1 + count(left) + count(right)` otherwise. The sum, the largest value and the height are the same shape, with `node.val +`, `max(node.val, ...)` and `1 + max(...)` in place of the 1. `calls` counts the calls of `count`.

````carousel

```python
class Node:
    def __init__(self, val, left=None, right=None):
        self.val, self.left, self.right = val, left, right


def build(values):
    nodes = [None if v is None else Node(v) for v in values]
    kids = nodes[1:]
    for node in nodes:
        if node is not None:
            node.left = kids.pop(0) if kids else None
            node.right = kids.pop(0) if kids else None
    return nodes[0]


calls = 0


def count(n):
    global calls
    calls += 1
    return 0 if n is None else 1 + count(n.left) + count(n.right)


def total(n):
    return 0 if n is None else n.val + total(n.left) + total(n.right)


def biggest(n):
    if n is None:
        return float("-inf")
    return max(n.val, biggest(n.left), biggest(n.right))


def height(n):
    return 0 if n is None else 1 + max(height(n.left), height(n.right))


t = build([1, 2, 3, 4, 5, None, 6])
print(count(t), total(t), biggest(t), height(t))
print("calls to count:", calls)
```

```text
6 21 6 3
calls to count: 13
```

<!-- slide -->

```javascript
class Node {
  constructor(val, left = null, right = null) {
    this.val = val;
    this.left = left;
    this.right = right;
  }
}

function build(values) {
  const nodes = values.map((v) => (v === null ? null : new Node(v)));
  const kids = nodes.slice(1);
  for (const node of nodes) {
    if (node !== null) {
      node.left = kids.length ? kids.shift() : null;
      node.right = kids.length ? kids.shift() : null;
    }
  }
  return nodes[0];
}

let calls = 0;

function count(n) {
  calls++;
  return n === null ? 0 : 1 + count(n.left) + count(n.right);
}

function total(n) {
  return n === null ? 0 : n.val + total(n.left) + total(n.right);
}

function biggest(n) {
  if (n === null) return -Infinity;
  return Math.max(n.val, biggest(n.left), biggest(n.right));
}

function height(n) {
  return n === null ? 0 : 1 + Math.max(height(n.left), height(n.right));
}

const t = build([1, 2, 3, 4, 5, null, 6]);
console.log(count(t), total(t), biggest(t), height(t));
console.log("calls to count:", calls);
```

```text
6 21 6 3
calls to count: 13
```

````

The tree gives 6, 21, 6 and 3 (the height here is in nodes). The count took **13 calls**: one for each of the 6 nodes and one for each of the 7 missing children. The recursion is short and right, but every call that is open waits on the **call stack**, and for a path of 3,000 nodes there are 3,000 calls open at once. Python allows about 1,000 (`sys.getrecursionlimit()` is 1000), and then it raises a `RecursionError`.

### Step 2: a stack of your own

The recursion keeps the nodes that are not finished on the call stack. Keep them on a list instead. For count, sum and largest value the order does not matter, only that every node is visited once: **pop a node, use it, push its children that exist**. For the height, push each node **with its depth** (the root has depth 0, a child has its parent's depth plus 1), and the height is the largest depth seen. One loop gives all four answers:

````carousel

```python
class Node:
    def __init__(self, val, left=None, right=None):
        self.val, self.left, self.right = val, left, right


def summary(root):
    count = total = high = 0
    best = None
    stack = [(root, 1)] if root else []
    while stack:
        node, depth = stack.pop()
        count += 1
        total += node.val
        if best is None or node.val > best:
            best = node.val
        high = max(high, depth)
        if node.right:
            stack.append((node.right, depth + 1))
        if node.left:
            stack.append((node.left, depth + 1))
    return count, total, best, high


def summary_rec(n):
    if n is None:
        return 0, 0, float("-inf"), 0
    lc, lt, lb, lh = summary_rec(n.left)
    rc, rt, rb, rh = summary_rec(n.right)
    return (1 + lc + rc, n.val + lt + rt, max(n.val, lb, rb),
            1 + max(lh, rh))


x = 5


def rnd(n):
    global x
    x = (x * 7919 + 13) % 30003
    return x % n


def random_tree(size):
    root = Node(rnd(20) - 5)
    nodes = [root]
    for _ in range(size - 1):
        parent = nodes[rnd(len(nodes))]
        side = "left" if rnd(2) else "right"
        if getattr(parent, side) is None:
            setattr(parent, side, Node(rnd(20) - 5))
            nodes.append(getattr(parent, side))
    return root


def chain(n):
    root = node = Node(0)
    for v in range(1, n):
        node.left = Node(v)
        node = node.left
    return root


left = Node(2, Node(4), Node(5))
t = Node(1, left, Node(3, None, Node(6)))
print(*summary(t))
wrong = 0
for _ in range(300):
    tree = random_tree(1 + rnd(12))
    wrong += summary(tree) != summary_rec(tree)
print(300, "trees,", wrong, "wrong")
print(*summary(chain(3000)))
```

```text
6 21 6 3
300 trees, 0 wrong
3000 4498500 2999 3000
```

<!-- slide -->

```javascript
class Node {
  constructor(val, left = null, right = null) {
    this.val = val;
    this.left = left;
    this.right = right;
  }
}

function summary(root) {
  let count = 0, total = 0, high = 0, best = null;
  const stack = root ? [[root, 1]] : [];
  while (stack.length) {
    const [node, depth] = stack.pop();
    count++;
    total += node.val;
    if (best === null || node.val > best) best = node.val;
    high = Math.max(high, depth);
    if (node.right) stack.push([node.right, depth + 1]);
    if (node.left) stack.push([node.left, depth + 1]);
  }
  return [count, total, best, high];
}

function summaryRec(n) {
  if (n === null) return [0, 0, -Infinity, 0];
  const [lc, lt, lb, lh] = summaryRec(n.left);
  const [rc, rt, rb, rh] = summaryRec(n.right);
  return [1 + lc + rc, n.val + lt + rt, Math.max(n.val, lb, rb),
          1 + Math.max(lh, rh)];
}

let x = 5;
function rnd(n) {
  x = (x * 7919 + 13) % 30003;
  return x % n;
}

function randomTree(size) {
  const root = new Node(rnd(20) - 5);
  const nodes = [root];
  for (let k = 1; k < size; k++) {
    const parent = nodes[rnd(nodes.length)];
    const side = rnd(2) ? "left" : "right";
    if (parent[side] === null) {
      parent[side] = new Node(rnd(20) - 5);
      nodes.push(parent[side]);
    }
  }
  return root;
}

function chain(n) {
  const root = new Node(0);
  let node = root;
  for (let v = 1; v < n; v++) {
    node.left = new Node(v);
    node = node.left;
  }
  return root;
}

const left = new Node(2, new Node(4), new Node(5));
const t = new Node(1, left, new Node(3, null, new Node(6)));
console.log(...summary(t));
let wrong = 0;
for (let k = 0; k < 300; k++) {
  const tree = randomTree(1 + rnd(12));
  wrong += summary(tree).join() !== summaryRec(tree).join() ? 1 : 0;
}
console.log(300, "trees,", wrong, "wrong");
console.log(...summary(chain(3000)));
```

```text
6 21 6 3
300 trees, 0 wrong
3000 4498500 2999 3000
```

````

The first line is the same 6, 21, 6 and 3 (the height here is in nodes, from a depth that starts at 1). Checked against the recursive version for 300 random trees of up to 12 nodes with negative values: **0 wrong**. A path of 3,000 nodes gives 3,000, 4,498,500 (`0 + 1 + ... + 2,999`), 2,999 and 3,000 in **3,000 steps**, and the stack never holds more than 1 node there.

## Preorder: the node first

[Preorder Traversal](/practice/code/preorder-traversal/): the values in the order **node, left side, right side**.

### By hand

What is the preorder of the tree of the puzzle?

<details>
<summary>Answer</summary>

**1, 2, 4, 5, 3, 6.** Write 1 at once. Then everything of the left side (2, then its left side 4, then 5), then the right side (3, then 6). A node is always written before anything below it.

</details>

### Step 1: the recursive way

`visit(node)`: write the value, then `visit(left)`, then `visit(right)`. `deepest` counts how many calls are open at the deepest point.

````carousel

```python
class Node:
    def __init__(self, val, left=None, right=None):
        self.val, self.left, self.right = val, left, right


def build(values):
    nodes = [None if v is None else Node(v) for v in values]
    kids = nodes[1:]
    for node in nodes:
        if node is not None:
            node.left = kids.pop(0) if kids else None
            node.right = kids.pop(0) if kids else None
    return nodes[0]


x = 5


def rnd(n):
    global x
    x = (x * 7919 + 13) % 30003
    return x % n


def random_tree(size):
    root = Node(rnd(20) - 5)
    nodes = [root]
    for _ in range(size - 1):
        parent = nodes[rnd(len(nodes))]
        side = "left" if rnd(2) else "right"
        if getattr(parent, side) is None:
            setattr(parent, side, Node(rnd(20) - 5))
            nodes.append(getattr(parent, side))
    return root


def chain(n, side):
    root = node = Node(0)
    for v in range(1, n):
        setattr(node, side, Node(v))
        node = getattr(node, side)
    return root


calls = deepest = 0


def preorder_rec(n, out, depth=1):
    global calls, deepest
    calls += 1
    deepest = max(deepest, depth)
    if n is None:
        return
    out.append(n.val)
    preorder_rec(n.left, out, depth + 1)
    preorder_rec(n.right, out, depth + 1)


t = build([1, 2, 3, 4, 5, None, 6])
out = []
preorder_rec(t, out)
print(*out)
print("calls:", calls, "deepest:", deepest)
```

```text
1 2 4 5 3 6
calls: 13 deepest: 4
```

<!-- slide -->

```javascript
class Node {
  constructor(val, left = null, right = null) {
    this.val = val;
    this.left = left;
    this.right = right;
  }
}

function build(values) {
  const nodes = values.map((v) => (v === null ? null : new Node(v)));
  const kids = nodes.slice(1);
  for (const node of nodes) {
    if (node !== null) {
      node.left = kids.length ? kids.shift() : null;
      node.right = kids.length ? kids.shift() : null;
    }
  }
  return nodes[0];
}

let x = 5;
function rnd(n) {
  x = (x * 7919 + 13) % 30003;
  return x % n;
}

function randomTree(size) {
  const root = new Node(rnd(20) - 5);
  const nodes = [root];
  for (let k = 1; k < size; k++) {
    const parent = nodes[rnd(nodes.length)];
    const side = rnd(2) ? "left" : "right";
    if (parent[side] === null) {
      parent[side] = new Node(rnd(20) - 5);
      nodes.push(parent[side]);
    }
  }
  return root;
}

function chain(n, side) {
  const root = new Node(0);
  let node = root;
  for (let v = 1; v < n; v++) {
    node[side] = new Node(v);
    node = node[side];
  }
  return root;
}

let calls = 0;
let deepest = 0;

function preorderRec(n, out, depth = 1) {
  calls++;
  deepest = Math.max(deepest, depth);
  if (n === null) return;
  out.push(n.val);
  preorderRec(n.left, out, depth + 1);
  preorderRec(n.right, out, depth + 1);
}

const t = build([1, 2, 3, 4, 5, null, 6]);
const out = [];
preorderRec(t, out);
console.log(...out);
console.log("calls:", calls, "deepest:", deepest);
```

```text
1 2 4 5 3 6
calls: 13 deepest: 4
```

````

The order is 1 2 4 5 3 6, as by hand, in 13 calls, and at most 4 calls are open at once (the 3 levels of the tree and the empty child below the leaf). For a path of 3,000 nodes it would be 3,001.

### Step 2: a stack of the nodes that wait

After a node is written, its two children must wait, and **the left one must be taken first**. A stack gives out the **last** item pushed first, so push the **right** child first and the **left** child second. Pop, write, push the two children: that is the whole loop.

<!-- play: traversal-stack -->
````carousel

```python
class Node:
    def __init__(self, val, left=None, right=None):
        self.val, self.left, self.right = val, left, right


def build(values):
    nodes = [None if v is None else Node(v) for v in values]
    kids = nodes[1:]
    for node in nodes:
        if node is not None:
            node.left = kids.pop(0) if kids else None
            node.right = kids.pop(0) if kids else None
    return nodes[0]


x = 5


def rnd(n):
    global x
    x = (x * 7919 + 13) % 30003
    return x % n


def random_tree(size):
    root = Node(rnd(20) - 5)
    nodes = [root]
    for _ in range(size - 1):
        parent = nodes[rnd(len(nodes))]
        side = "left" if rnd(2) else "right"
        if getattr(parent, side) is None:
            setattr(parent, side, Node(rnd(20) - 5))
            nodes.append(getattr(parent, side))
    return root


def chain(n, side):
    root = node = Node(0)
    for v in range(1, n):
        setattr(node, side, Node(v))
        node = getattr(node, side)
    return root


def preorder_rec(n, out):
    if n is None:
        return
    out.append(n.val)
    preorder_rec(n.left, out)
    preorder_rec(n.right, out)


def preorder(root):
    out, stack, steps = [], [root] if root else [], 0
    while stack:
        node = stack.pop()
        steps += 1
        out.append(node.val)
        if node.right:
            stack.append(node.right)
        if node.left:
            stack.append(node.left)
    return out, steps


out, steps = preorder(build([1, 2, 3, 4, 5, None, 6]))
print(*out)
print("steps:", steps)
wrong = 0
for _ in range(300):
    t = random_tree(1 + rnd(12))
    slow = []
    preorder_rec(t, slow)
    wrong += preorder(t)[0] != slow
print(300, "trees,", wrong, "wrong")
out, steps = preorder(chain(3000, "left"))
print(len(out), "nodes,", steps, "steps, last value", out[-1])
```

```text
1 2 4 5 3 6
steps: 6
300 trees, 0 wrong
3000 nodes, 3000 steps, last value 2999
```

<!-- slide -->

```javascript
class Node {
  constructor(val, left = null, right = null) {
    this.val = val;
    this.left = left;
    this.right = right;
  }
}

function build(values) {
  const nodes = values.map((v) => (v === null ? null : new Node(v)));
  const kids = nodes.slice(1);
  for (const node of nodes) {
    if (node !== null) {
      node.left = kids.length ? kids.shift() : null;
      node.right = kids.length ? kids.shift() : null;
    }
  }
  return nodes[0];
}

let x = 5;
function rnd(n) {
  x = (x * 7919 + 13) % 30003;
  return x % n;
}

function randomTree(size) {
  const root = new Node(rnd(20) - 5);
  const nodes = [root];
  for (let k = 1; k < size; k++) {
    const parent = nodes[rnd(nodes.length)];
    const side = rnd(2) ? "left" : "right";
    if (parent[side] === null) {
      parent[side] = new Node(rnd(20) - 5);
      nodes.push(parent[side]);
    }
  }
  return root;
}

function chain(n, side) {
  const root = new Node(0);
  let node = root;
  for (let v = 1; v < n; v++) {
    node[side] = new Node(v);
    node = node[side];
  }
  return root;
}

function preorderRec(n, out) {
  if (n === null) return;
  out.push(n.val);
  preorderRec(n.left, out);
  preorderRec(n.right, out);
}

function preorder(root) {
  const out = [];
  const stack = root ? [root] : [];
  let steps = 0;
  while (stack.length) {
    const node = stack.pop();
    steps++;
    out.push(node.val);
    if (node.right) stack.push(node.right);
    if (node.left) stack.push(node.left);
  }
  return [out, steps];
}

let [out, steps] = preorder(build([1, 2, 3, 4, 5, null, 6]));
console.log(...out);
console.log("steps:", steps);
let wrong = 0;
for (let k = 0; k < 300; k++) {
  const t = randomTree(1 + rnd(12));
  const slow = [];
  preorderRec(t, slow);
  wrong += preorder(t)[0].join() !== slow.join() ? 1 : 0;
}
console.log(300, "trees,", wrong, "wrong");
[out, steps] = preorder(chain(3000, "left"));
console.log(out.length, "nodes,", steps, "steps, last value", out.at(-1));
```

```text
1 2 4 5 3 6
steps: 6
300 trees, 0 wrong
3000 nodes, 3000 steps, last value 2999
```

````

The example takes 6 steps, one for each node. Checked against the recursive version for 300 random trees: **0 wrong**. A path of 3,000 nodes takes **3,000 steps** and the stack never holds more than 1 node.

## Inorder: the node between its sides

[Inorder Traversal](/practice/code/inorder-traversal/): the values in the order **left side, node, right side**. In a search tree this is the sorted order.

### By hand

What is the inorder of the tree of the puzzle?

<details>
<summary>Answer</summary>

**4, 2, 5, 1, 3, 6.** The whole left side of 1 is `4 2 5`: the 2 is written after its left side 4 and before its right side 5. Then 1, and then the right side, `3 6` (3 has no left side, so it is written first).

</details>

### Step 1: the recursive way

`visit(node)`: `visit(left)`, write the value, `visit(right)`.

````carousel

```python
class Node:
    def __init__(self, val, left=None, right=None):
        self.val, self.left, self.right = val, left, right


def build(values):
    nodes = [None if v is None else Node(v) for v in values]
    kids = nodes[1:]
    for node in nodes:
        if node is not None:
            node.left = kids.pop(0) if kids else None
            node.right = kids.pop(0) if kids else None
    return nodes[0]


x = 5


def rnd(n):
    global x
    x = (x * 7919 + 13) % 30003
    return x % n


def random_tree(size):
    root = Node(rnd(20) - 5)
    nodes = [root]
    for _ in range(size - 1):
        parent = nodes[rnd(len(nodes))]
        side = "left" if rnd(2) else "right"
        if getattr(parent, side) is None:
            setattr(parent, side, Node(rnd(20) - 5))
            nodes.append(getattr(parent, side))
    return root


def chain(n, side):
    root = node = Node(0)
    for v in range(1, n):
        setattr(node, side, Node(v))
        node = getattr(node, side)
    return root


calls = deepest = 0


def inorder_rec(n, out, depth=1):
    global calls, deepest
    calls += 1
    deepest = max(deepest, depth)
    if n is None:
        return
    inorder_rec(n.left, out, depth + 1)
    out.append(n.val)
    inorder_rec(n.right, out, depth + 1)


t = build([1, 2, 3, 4, 5, None, 6])
out = []
inorder_rec(t, out)
print(*out)
print("calls:", calls, "deepest:", deepest)
```

```text
4 2 5 1 3 6
calls: 13 deepest: 4
```

<!-- slide -->

```javascript
class Node {
  constructor(val, left = null, right = null) {
    this.val = val;
    this.left = left;
    this.right = right;
  }
}

function build(values) {
  const nodes = values.map((v) => (v === null ? null : new Node(v)));
  const kids = nodes.slice(1);
  for (const node of nodes) {
    if (node !== null) {
      node.left = kids.length ? kids.shift() : null;
      node.right = kids.length ? kids.shift() : null;
    }
  }
  return nodes[0];
}

let x = 5;
function rnd(n) {
  x = (x * 7919 + 13) % 30003;
  return x % n;
}

function randomTree(size) {
  const root = new Node(rnd(20) - 5);
  const nodes = [root];
  for (let k = 1; k < size; k++) {
    const parent = nodes[rnd(nodes.length)];
    const side = rnd(2) ? "left" : "right";
    if (parent[side] === null) {
      parent[side] = new Node(rnd(20) - 5);
      nodes.push(parent[side]);
    }
  }
  return root;
}

function chain(n, side) {
  const root = new Node(0);
  let node = root;
  for (let v = 1; v < n; v++) {
    node[side] = new Node(v);
    node = node[side];
  }
  return root;
}

let calls = 0;
let deepest = 0;

function inorderRec(n, out, depth = 1) {
  calls++;
  deepest = Math.max(deepest, depth);
  if (n === null) return;
  inorderRec(n.left, out, depth + 1);
  out.push(n.val);
  inorderRec(n.right, out, depth + 1);
}

const t = build([1, 2, 3, 4, 5, null, 6]);
const out = [];
inorderRec(t, out);
console.log(...out);
console.log("calls:", calls, "deepest:", deepest);
```

```text
4 2 5 1 3 6
calls: 13 deepest: 4
```

````

The order is 4 2 5 1 3 6, in the same 13 calls and with the same 4 open at the deepest.

### Step 2: wait on the way down

The node is written **after its whole left side**, so on the way down you cannot write anything: every node you pass has to **wait**. So go down to the left as far as you can, **pushing each node**. When there is no more left, the node on top is the next one in the order: **pop it, write it, and turn to its right child**, where the same thing starts again (go left as far as you can). The loop runs while there is a node to go down from (`cur`) or a node waiting (the stack).

````carousel

```python
class Node:
    def __init__(self, val, left=None, right=None):
        self.val, self.left, self.right = val, left, right


def build(values):
    nodes = [None if v is None else Node(v) for v in values]
    kids = nodes[1:]
    for node in nodes:
        if node is not None:
            node.left = kids.pop(0) if kids else None
            node.right = kids.pop(0) if kids else None
    return nodes[0]


x = 5


def rnd(n):
    global x
    x = (x * 7919 + 13) % 30003
    return x % n


def random_tree(size):
    root = Node(rnd(20) - 5)
    nodes = [root]
    for _ in range(size - 1):
        parent = nodes[rnd(len(nodes))]
        side = "left" if rnd(2) else "right"
        if getattr(parent, side) is None:
            setattr(parent, side, Node(rnd(20) - 5))
            nodes.append(getattr(parent, side))
    return root


def chain(n, side):
    root = node = Node(0)
    for v in range(1, n):
        setattr(node, side, Node(v))
        node = getattr(node, side)
    return root


def inorder_rec(n, out):
    if n is None:
        return
    inorder_rec(n.left, out)
    out.append(n.val)
    inorder_rec(n.right, out)


def inorder(root):
    out, stack, cur, peak = [], [], root, 0
    while cur or stack:
        while cur:
            stack.append(cur)
            cur = cur.left
        peak = max(peak, len(stack))
        cur = stack.pop()
        out.append(cur.val)
        cur = cur.right
    return out, peak


out, peak = inorder(build([1, 2, 3, 4, 5, None, 6]))
print(*out)
print("tallest stack:", peak)
wrong = 0
for _ in range(300):
    t = random_tree(1 + rnd(12))
    slow = []
    inorder_rec(t, slow)
    wrong += inorder(t)[0] != slow
print(300, "trees,", wrong, "wrong")
for side in ("left", "right"):
    out, peak = inorder(chain(3000, side))
    print(side, "chain:", len(out), "nodes, tallest stack", peak)
```

```text
4 2 5 1 3 6
tallest stack: 3
300 trees, 0 wrong
left chain: 3000 nodes, tallest stack 3000
right chain: 3000 nodes, tallest stack 1
```

<!-- slide -->

```javascript
class Node {
  constructor(val, left = null, right = null) {
    this.val = val;
    this.left = left;
    this.right = right;
  }
}

function build(values) {
  const nodes = values.map((v) => (v === null ? null : new Node(v)));
  const kids = nodes.slice(1);
  for (const node of nodes) {
    if (node !== null) {
      node.left = kids.length ? kids.shift() : null;
      node.right = kids.length ? kids.shift() : null;
    }
  }
  return nodes[0];
}

let x = 5;
function rnd(n) {
  x = (x * 7919 + 13) % 30003;
  return x % n;
}

function randomTree(size) {
  const root = new Node(rnd(20) - 5);
  const nodes = [root];
  for (let k = 1; k < size; k++) {
    const parent = nodes[rnd(nodes.length)];
    const side = rnd(2) ? "left" : "right";
    if (parent[side] === null) {
      parent[side] = new Node(rnd(20) - 5);
      nodes.push(parent[side]);
    }
  }
  return root;
}

function chain(n, side) {
  const root = new Node(0);
  let node = root;
  for (let v = 1; v < n; v++) {
    node[side] = new Node(v);
    node = node[side];
  }
  return root;
}

function inorderRec(n, out) {
  if (n === null) return;
  inorderRec(n.left, out);
  out.push(n.val);
  inorderRec(n.right, out);
}

function inorder(root) {
  const out = [];
  const stack = [];
  let cur = root;
  let peak = 0;
  while (cur || stack.length) {
    while (cur) {
      stack.push(cur);
      cur = cur.left;
    }
    peak = Math.max(peak, stack.length);
    cur = stack.pop();
    out.push(cur.val);
    cur = cur.right;
  }
  return [out, peak];
}

let [out, peak] = inorder(build([1, 2, 3, 4, 5, null, 6]));
console.log(...out);
console.log("tallest stack:", peak);
let wrong = 0;
for (let k = 0; k < 300; k++) {
  const t = randomTree(1 + rnd(12));
  const slow = [];
  inorderRec(t, slow);
  wrong += inorder(t)[0].join() !== slow.join() ? 1 : 0;
}
console.log(300, "trees,", wrong, "wrong");
for (const side of ["left", "right"]) {
  [out, peak] = inorder(chain(3000, side));
  console.log(side, "chain:", out.length, "nodes, tallest stack", peak);
}
```

```text
4 2 5 1 3 6
tallest stack: 3
300 trees, 0 wrong
left chain: 3000 nodes, tallest stack 3000
right chain: 3000 nodes, tallest stack 1
```

````

The example gives 4 2 5 1 3 6, and the stack was at most 3 nodes tall (1, 2 and 4). Checked against the recursive version for 300 random trees: **0 wrong**. The size of the stack depends on the shape: for a path **to the left** of 3,000 nodes the stack holds all **3,000** at once (every node waits for its left side), and for a path **to the right** it holds **1** (each node is written at once, and then you turn right).

## Postorder: the node last

[Postorder Traversal](/practice/code/postorder-traversal/): the values in the order **left side, right side, node**. Children are answered before their parent, so this is the order for anything that **builds an answer from the answers of the two sides**: the height, the size, a deletion.

### By hand

What is the postorder of the tree of the puzzle? And what is it if you read it from the end?

<details>
<summary>Answer</summary>

**4, 5, 2, 6, 3, 1.** From the end it is **1, 3, 6, 2, 5, 4**: node, **right** side, left side. That is the preorder with the two children swapped, and it is the trick of the next step.

</details>

### Step 1: the recursive way

`visit(node)`: `visit(left)`, `visit(right)`, write the value.

````carousel

```python
class Node:
    def __init__(self, val, left=None, right=None):
        self.val, self.left, self.right = val, left, right


def build(values):
    nodes = [None if v is None else Node(v) for v in values]
    kids = nodes[1:]
    for node in nodes:
        if node is not None:
            node.left = kids.pop(0) if kids else None
            node.right = kids.pop(0) if kids else None
    return nodes[0]


x = 5


def rnd(n):
    global x
    x = (x * 7919 + 13) % 30003
    return x % n


def random_tree(size):
    root = Node(rnd(20) - 5)
    nodes = [root]
    for _ in range(size - 1):
        parent = nodes[rnd(len(nodes))]
        side = "left" if rnd(2) else "right"
        if getattr(parent, side) is None:
            setattr(parent, side, Node(rnd(20) - 5))
            nodes.append(getattr(parent, side))
    return root


def chain(n, side):
    root = node = Node(0)
    for v in range(1, n):
        setattr(node, side, Node(v))
        node = getattr(node, side)
    return root


calls = deepest = 0


def postorder_rec(n, out, depth=1):
    global calls, deepest
    calls += 1
    deepest = max(deepest, depth)
    if n is None:
        return
    postorder_rec(n.left, out, depth + 1)
    postorder_rec(n.right, out, depth + 1)
    out.append(n.val)


t = build([1, 2, 3, 4, 5, None, 6])
out = []
postorder_rec(t, out)
print(*out)
print("calls:", calls, "deepest:", deepest)
```

```text
4 5 2 6 3 1
calls: 13 deepest: 4
```

<!-- slide -->

```javascript
class Node {
  constructor(val, left = null, right = null) {
    this.val = val;
    this.left = left;
    this.right = right;
  }
}

function build(values) {
  const nodes = values.map((v) => (v === null ? null : new Node(v)));
  const kids = nodes.slice(1);
  for (const node of nodes) {
    if (node !== null) {
      node.left = kids.length ? kids.shift() : null;
      node.right = kids.length ? kids.shift() : null;
    }
  }
  return nodes[0];
}

let x = 5;
function rnd(n) {
  x = (x * 7919 + 13) % 30003;
  return x % n;
}

function randomTree(size) {
  const root = new Node(rnd(20) - 5);
  const nodes = [root];
  for (let k = 1; k < size; k++) {
    const parent = nodes[rnd(nodes.length)];
    const side = rnd(2) ? "left" : "right";
    if (parent[side] === null) {
      parent[side] = new Node(rnd(20) - 5);
      nodes.push(parent[side]);
    }
  }
  return root;
}

function chain(n, side) {
  const root = new Node(0);
  let node = root;
  for (let v = 1; v < n; v++) {
    node[side] = new Node(v);
    node = node[side];
  }
  return root;
}

let calls = 0;
let deepest = 0;

function postorderRec(n, out, depth = 1) {
  calls++;
  deepest = Math.max(deepest, depth);
  if (n === null) return;
  postorderRec(n.left, out, depth + 1);
  postorderRec(n.right, out, depth + 1);
  out.push(n.val);
}

const t = build([1, 2, 3, 4, 5, null, 6]);
const out = [];
postorderRec(t, out);
console.log(...out);
console.log("calls:", calls, "deepest:", deepest);
```

```text
4 5 2 6 3 1
calls: 13 deepest: 4
```

````

The order is 4 5 2 6 3 1, in 13 calls.

### Step 2: preorder with the children swapped, reversed

Run the **preorder loop with the children swapped** (push the left child first, so the right one comes off first): that writes node, right side, left side. **Reverse** the list at the end: left side, right side, node. It is the shortest way.

````carousel

```python
class Node:
    def __init__(self, val, left=None, right=None):
        self.val, self.left, self.right = val, left, right


def build(values):
    nodes = [None if v is None else Node(v) for v in values]
    kids = nodes[1:]
    for node in nodes:
        if node is not None:
            node.left = kids.pop(0) if kids else None
            node.right = kids.pop(0) if kids else None
    return nodes[0]


x = 5


def rnd(n):
    global x
    x = (x * 7919 + 13) % 30003
    return x % n


def random_tree(size):
    root = Node(rnd(20) - 5)
    nodes = [root]
    for _ in range(size - 1):
        parent = nodes[rnd(len(nodes))]
        side = "left" if rnd(2) else "right"
        if getattr(parent, side) is None:
            setattr(parent, side, Node(rnd(20) - 5))
            nodes.append(getattr(parent, side))
    return root


def chain(n, side):
    root = node = Node(0)
    for v in range(1, n):
        setattr(node, side, Node(v))
        node = getattr(node, side)
    return root


def postorder_rec(n, out):
    if n is None:
        return
    postorder_rec(n.left, out)
    postorder_rec(n.right, out)
    out.append(n.val)


def postorder(root):
    out, stack = [], [root] if root else []
    while stack:
        node = stack.pop()
        out.append(node.val)
        if node.left:
            stack.append(node.left)
        if node.right:
            stack.append(node.right)
    return out[::-1]


t = build([1, 2, 3, 4, 5, None, 6])
print(*postorder(t))
wrong = 0
for _ in range(300):
    t = random_tree(1 + rnd(12))
    slow = []
    postorder_rec(t, slow)
    wrong += postorder(t) != slow
print(300, "trees,", wrong, "wrong")
out = postorder(chain(3000, "left"))
print(len(out), "nodes, first", out[0], "last", out[-1])
```

```text
4 5 2 6 3 1
300 trees, 0 wrong
3000 nodes, first 2999 last 0
```

<!-- slide -->

```javascript
class Node {
  constructor(val, left = null, right = null) {
    this.val = val;
    this.left = left;
    this.right = right;
  }
}

function build(values) {
  const nodes = values.map((v) => (v === null ? null : new Node(v)));
  const kids = nodes.slice(1);
  for (const node of nodes) {
    if (node !== null) {
      node.left = kids.length ? kids.shift() : null;
      node.right = kids.length ? kids.shift() : null;
    }
  }
  return nodes[0];
}

let x = 5;
function rnd(n) {
  x = (x * 7919 + 13) % 30003;
  return x % n;
}

function randomTree(size) {
  const root = new Node(rnd(20) - 5);
  const nodes = [root];
  for (let k = 1; k < size; k++) {
    const parent = nodes[rnd(nodes.length)];
    const side = rnd(2) ? "left" : "right";
    if (parent[side] === null) {
      parent[side] = new Node(rnd(20) - 5);
      nodes.push(parent[side]);
    }
  }
  return root;
}

function chain(n, side) {
  const root = new Node(0);
  let node = root;
  for (let v = 1; v < n; v++) {
    node[side] = new Node(v);
    node = node[side];
  }
  return root;
}

function postorderRec(n, out) {
  if (n === null) return;
  postorderRec(n.left, out);
  postorderRec(n.right, out);
  out.push(n.val);
}

function postorder(root) {
  const out = [];
  const stack = root ? [root] : [];
  while (stack.length) {
    const node = stack.pop();
    out.push(node.val);
    if (node.left) stack.push(node.left);
    if (node.right) stack.push(node.right);
  }
  return out.reverse();
}

const t0 = build([1, 2, 3, 4, 5, null, 6]);
console.log(...postorder(t0));
let wrong = 0;
for (let k = 0; k < 300; k++) {
  const t = randomTree(1 + rnd(12));
  const slow = [];
  postorderRec(t, slow);
  wrong += postorder(t).join() !== slow.join() ? 1 : 0;
}
console.log(300, "trees,", wrong, "wrong");
const out = postorder(chain(3000, "left"));
console.log(out.length, "nodes, first", out[0], "last", out.at(-1));
```

```text
4 5 2 6 3 1
300 trees, 0 wrong
3000 nodes, first 2999 last 0
```

````

The example gives 4 5 2 6 3 1. Checked against the recursive version for 300 random trees: **0 wrong**. A path of 3,000 nodes to the left gives the values backwards: first 2,999, last 0.

### Step 3: one stack, and a marker for the node just finished

Without the reverse, keep the nodes that are **not finished** on the stack, and a marker `last` for the node that was finished just before. At the top of the stack: if the node has a right child that is **not `last`**, the right side is not done, so go there. Otherwise the node is finished: pop it, write it, and set `last` to it. The marker is what stops you from going down the same right child twice.

````carousel

```python
class Node:
    def __init__(self, val, left=None, right=None):
        self.val, self.left, self.right = val, left, right


def build(values):
    nodes = [None if v is None else Node(v) for v in values]
    kids = nodes[1:]
    for node in nodes:
        if node is not None:
            node.left = kids.pop(0) if kids else None
            node.right = kids.pop(0) if kids else None
    return nodes[0]


x = 5


def rnd(n):
    global x
    x = (x * 7919 + 13) % 30003
    return x % n


def random_tree(size):
    root = Node(rnd(20) - 5)
    nodes = [root]
    for _ in range(size - 1):
        parent = nodes[rnd(len(nodes))]
        side = "left" if rnd(2) else "right"
        if getattr(parent, side) is None:
            setattr(parent, side, Node(rnd(20) - 5))
            nodes.append(getattr(parent, side))
    return root


def chain(n, side):
    root = node = Node(0)
    for v in range(1, n):
        setattr(node, side, Node(v))
        node = getattr(node, side)
    return root


def postorder_rec(n, out):
    if n is None:
        return
    postorder_rec(n.left, out)
    postorder_rec(n.right, out)
    out.append(n.val)


def postorder(root):
    out, stack, cur, last, peak = [], [], root, None, 0
    while cur or stack:
        while cur:
            stack.append(cur)
            cur = cur.left
        peak = max(peak, len(stack))
        top = stack[-1]
        if top.right and top.right is not last:
            cur = top.right
        else:
            stack.pop()
            out.append(top.val)
            last = top
    return out, peak


out, peak = postorder(build([1, 2, 3, 4, 5, None, 6]))
print(*out)
print("tallest stack:", peak)
wrong = 0
for _ in range(300):
    t = random_tree(1 + rnd(12))
    slow = []
    postorder_rec(t, slow)
    wrong += postorder(t)[0] != slow
print(300, "trees,", wrong, "wrong")
for side in ("left", "right"):
    out, peak = postorder(chain(3000, side))
    print(side, "chain:", out[0], out[-1], "tallest stack", peak)
```

```text
4 5 2 6 3 1
tallest stack: 3
300 trees, 0 wrong
left chain: 2999 0 tallest stack 3000
right chain: 2999 0 tallest stack 3000
```

<!-- slide -->

```javascript
class Node {
  constructor(val, left = null, right = null) {
    this.val = val;
    this.left = left;
    this.right = right;
  }
}

function build(values) {
  const nodes = values.map((v) => (v === null ? null : new Node(v)));
  const kids = nodes.slice(1);
  for (const node of nodes) {
    if (node !== null) {
      node.left = kids.length ? kids.shift() : null;
      node.right = kids.length ? kids.shift() : null;
    }
  }
  return nodes[0];
}

let x = 5;
function rnd(n) {
  x = (x * 7919 + 13) % 30003;
  return x % n;
}

function randomTree(size) {
  const root = new Node(rnd(20) - 5);
  const nodes = [root];
  for (let k = 1; k < size; k++) {
    const parent = nodes[rnd(nodes.length)];
    const side = rnd(2) ? "left" : "right";
    if (parent[side] === null) {
      parent[side] = new Node(rnd(20) - 5);
      nodes.push(parent[side]);
    }
  }
  return root;
}

function chain(n, side) {
  const root = new Node(0);
  let node = root;
  for (let v = 1; v < n; v++) {
    node[side] = new Node(v);
    node = node[side];
  }
  return root;
}

function postorderRec(n, out) {
  if (n === null) return;
  postorderRec(n.left, out);
  postorderRec(n.right, out);
  out.push(n.val);
}

function postorder(root) {
  const out = [];
  const stack = [];
  let cur = root;
  let last = null;
  let peak = 0;
  while (cur || stack.length) {
    while (cur) {
      stack.push(cur);
      cur = cur.left;
    }
    peak = Math.max(peak, stack.length);
    const top = stack[stack.length - 1];
    if (top.right && top.right !== last) {
      cur = top.right;
    } else {
      stack.pop();
      out.push(top.val);
      last = top;
    }
  }
  return [out, peak];
}

let [out, peak] = postorder(build([1, 2, 3, 4, 5, null, 6]));
console.log(...out);
console.log("tallest stack:", peak);
let wrong = 0;
for (let k = 0; k < 300; k++) {
  const t = randomTree(1 + rnd(12));
  const slow = [];
  postorderRec(t, slow);
  wrong += postorder(t)[0].join() !== slow.join() ? 1 : 0;
}
console.log(300, "trees,", wrong, "wrong");
for (const side of ["left", "right"]) {
  [out, peak] = postorder(chain(3000, side));
  console.log(side, "chain:", out[0], out.at(-1), "tallest stack", peak);
}
```

```text
4 5 2 6 3 1
tallest stack: 3
300 trees, 0 wrong
left chain: 2999 0 tallest stack 3000
right chain: 2999 0 tallest stack 3000
```

````

The example gives the same 4 5 2 6 3 1 and the stack is at most 3 tall. Checked against the recursive version for 300 random trees: **0 wrong**. Here a path to the right also holds all **3,000** nodes at once, because a node stays on the stack until its right side is done. The reverse trick (step 2) needs the whole list before it can reverse it; this version writes each node as soon as it is finished.

## What you already know

- **Linked lists:** a node with a `next` pointer, and a walk that follows it. A tree is a node with two pointers, and the walk has to remember the one it did not take: that is what the stack is for. [Linked List Basics](../../03-problem-solving-foundations-2/14-linked-list-basics/README.md).
- **Recursion and the call stack:** each open call waits for the calls below it, and the stack of your own in this lecture is that same stack, written by hand. [Recursion 1](../../03-problem-solving-foundations-2/06-recursion-1/README.md).
- **The maximum depth of a binary tree:** the height of a tree counted in nodes. [Solve it](/practice/code/maximum-depth-of-binary-tree/).

## The day's problems

- **Nodes Count:** visit each node once; new today. [Solve it](/practice/code/nodes-count/).
- **Nodes Sum:** the same visit, adding the values; new today. [Solve it](/practice/code/nodes-sum/).
- **Tree Height:** the depth beside each node, in edges; new today. [Solve it](/practice/code/tree-height/).
- **Nodes Max:** the same visit, keeping the best value; new today. [Solve it](/practice/code/nodes-max/).
- **Preorder Traversal:** push the right child first; new today. [Solve it](/practice/code/preorder-traversal/).
- **Inorder Traversal:** go left pushing, then pop and turn right; new today. [Solve it](/practice/code/inorder-traversal/).
- **Postorder Traversal:** preorder backwards, or one stack and a marker; new today. [Solve it](/practice/code/postorder-traversal/).

## Which tool?

| The problem says | Use | It costs |
|---|---|---|
| count, sum or largest value of a tree | any walk that visits each node once: a stack of nodes | O(n) |
| the height or depth of a tree | a stack of (node, depth), keep the largest depth | O(n) |
| node, then its sides | preorder: pop, write, push right then left | O(n); the stack holds the nodes that wait |
| left side, node, right side | inorder: go left pushing, pop, write, turn right | O(n); the stack is as tall as the leftmost path |
| the sides before the node | postorder: preorder swapped and reversed, or one stack with `last` | O(n) |
| a tree that may be a path of 100,000 nodes | a stack of your own, not recursion | O(n) |
| the answer for a node depends on both of its sides | postorder (the sides are done first) | O(n) |

## A recipe

1. **Say what you do at a node** (count it, add it, compare it, write it) and **in which order the nodes have to come**, if the order matters.
2. **Empty tree first:** what is the answer for no tree at all (0, 0, -1 for a height in edges, or none)?
3. **Choose recursion or a stack of your own** by the depth the tests can have: a path of thousands of nodes needs the stack.
4. **Push only the children that exist.** A `None` has no `left`.
5. **Put what travels with the node on the stack beside it** (the depth), instead of looking it up.
6. **Start a maximum or a minimum from a real value** of the tree, not from 0.
7. **Check against the recursive version** on many small random trees, and on a path to the left and to the right.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| Height in edges | one node is 0, the empty tree is -1 | counting nodes when the statement counts edges |
| A child that is missing | push only if it exists | pushing `None` and reading its `left` |
| Checking a child | `if node.left:` (the node) | `if node.left.val:` (a value can be 0) |
| Preorder with a stack | push the **right** child first | pushing the left first (that gives node, right, left) |
| Inorder with a stack | write the node when it is **popped** | writing it when it is pushed (that is preorder) |
| The inorder loop | `while cur or stack` | `while cur` (it ends too soon) |
| Postorder by reversing | push the left child first, reverse at the end | forgetting the reverse |
| Postorder with one stack | go right only if the right child is not `last` | going to the same right child again and again |
| The largest value | start from the root's value | starting at 0 (all values can be negative) |
| A path of thousands of nodes | a stack of your own | recursion (Python stops near 1,000 calls) |

## Cheat sheet

| When you see | Think |
|---|---|
| "number of nodes", "sum", "largest" | visit every node once; any order |
| "height", "depth" | depth beside the node on the stack; edges or nodes? |
| "preorder" | pop, write, push right then left |
| "inorder" | go left pushing; pop, write, turn right |
| "postorder" | node-right-left reversed, or one stack and `last` |
| "iteratively" | a list used as a stack |
| "sorted order of a search tree" | inorder |

```mermaid
flowchart TD
  Q["A question about a tree"] --> W{"What is asked?"}
  W -->|"one number: count, sum,<br>largest"| A["Visit each node once<br>with a stack"]
  W -->|"the height or depth"| H["Stack of node and depth,<br>keep the largest"]
  W -->|"the nodes in an order"| O{"Which order?"}
  O -->|"node first"| P["Preorder:<br>push right, then left"]
  O -->|"node between its sides"| I["Inorder:<br>go left pushing, pop, turn right"]
  O -->|"node last"| S["Postorder:<br>swap, collect, reverse"]
  A --> D["Check the empty tree<br>and a path to each side"]
  H --> D
  P --> D
  I --> D
  S --> D
```

## Real-world examples

- **File systems.** A folder holds files and folders, which is a tree. The size of a folder is the postorder walk: the size of its children first, then the folder. Listing a folder's contents with the subfolders under their parents is preorder.
- **Documents and web pages.** The HTML of a page is a tree, and a browser walks it in preorder to draw it. The depth of the tree is the nesting of the tags.
- **Expressions.** A compiler turns `(a + b) * c` into a tree. Postorder of that tree is the postfix form of the last lecture, and it is evaluated with the stack of numbers.
- **Databases and search.** An index is a search tree. The inorder walk reads the keys in sorted order, which is how a range query reads them.
- **Organisation charts and comments.** A reply thread, with replies under replies, is a tree of unknown depth. A thread of 3,000 replies in a row is the path that breaks a recursive reader.

## Practice

### 1. Walk a tree by hand

For the tree `1` with left child `2` and right child `3`, where `2` has a left child `4`, what are the three orders?

<details>
<summary>Answer</summary>

Preorder **1, 2, 4, 3**. Inorder **4, 2, 1, 3**. Postorder **4, 2, 3, 1**.

</details>

### 2. The size of the stack

For preorder on a perfect tree of 3 levels (the nodes are `1`, then `2 3`, then `4 5 6 7`), how tall does the stack get, and what is on it at that moment?

<details>
<summary>Answer</summary>

At most **3**. The root is popped and its children go on: `3, 2` (the 2 on top). Popping 2 puts its children on: `3, 5, 4`. That is the tallest moment: the root's right child and the two children of the left child. Popping 4 and 5 shrinks the stack to `3`, and the right side starts again with the same shape. The stack holds one waiting right side for each level that is above you, plus the two children just pushed.

</details>

### 3. Height by hand

What is the height, in edges and in nodes, of a path of 5 nodes, of one node, and of no tree at all?

<details>
<summary>Answer</summary>

Edges: **4, 0 and -1**. Nodes: **5, 1 and 0**. This is the difference between Tree Height and the site's Maximum Depth.

</details>

### 4. Which order?

You want to delete a tree from the bottom, so that a node is deleted only after both of its children. Which order do you use?

<details>
<summary>Answer</summary>

**Postorder**: the two sides first, and the node last. Preorder would delete a parent before its children and lose the way down to them.

</details>

### 5. Trace the inorder stack

Run the inorder loop on the tree `2` with children `1` (left) and `3` (right). What is on the stack after each pop?

<details>
<summary>Answer</summary>

Go left from 2: push 2, push 1. Pop **1** and write it (stack: 2); its right child is none. Pop **2** and write it (stack empty); turn to its right child 3: push 3. Pop **3** and write it. The answer is **1, 2, 3**, and the stack held at most 2 nodes.

</details>

### 6. Why `while cur or stack`

What goes wrong with `while cur:` as the condition of the inorder loop?

<details>
<summary>Answer</summary>

The loop ends as soon as `cur` is `None`, which happens right after the first pop of a leaf or when the right child is missing, while nodes are still waiting on the stack. On the tree `2, 1, 3` it writes only `1`. The loop must go on while there is a node to go down from **or** a node waiting.

</details>

### 7. A path to the right

How many nodes does the stack hold at most when you run preorder, inorder and postorder (with `last`) on a path of 3,000 nodes that always goes to the right?

<details>
<summary>Answer</summary>

Preorder **1**, inorder **1** (each node is written at once and then you turn right), and postorder with `last` **3,000** (a node stays on the stack until its right side is done, and its right side is the rest of the path).

</details>

### 8. Find the bug

A solution of Nodes Max starts with `best = 0`. On which input is it wrong?

<details>
<summary>Answer</summary>

On a tree whose values are **all negative**, such as a single node with value -7: the answer should be -7, and the solution returns 0, a value that is not in the tree. Start from `root.val`.

</details>

## Project: a tree lab

1. Write the recursive and the stack versions of count, sum, largest and height, and **time** both on a balanced tree of 100,000 nodes (the recursion needs `sys.setrecursionlimit`) and on a path of 100,000 nodes.
2. Write a function that builds a tree from the level-by-level list with `None` for a missing child, and a function that goes the other way.
3. Write the three traversals with the stack, and print the stack at every step for a small tree, as the piece of this lecture does.
4. Write preorder in **one more way**, as a recursion that passes a list down, and say which one you prefer for a path of 3,000 nodes.
5. Write the **number of leaves** and the **sum of the leaves only** with the same stack.
6. Write the **width** of each depth (how many nodes are at each depth), with the depth beside each node.
7. A challenge: write inorder with **no stack at all** by temporarily pointing the rightmost node of the left side back to the node (Morris traversal), and say what it costs.
8. A challenge: write a function that decides whether two trees are the **same** (same shape and values) with a stack of pairs of nodes.

## Interview questions

> [!interview] "Do a preorder traversal without recursion."
> Push the root. While the stack is not empty: pop a node, write its value, push its right child and then its left child (only if they exist). The left child is on top, so it is taken first. O(n) time, and the stack holds the nodes that wait.

> [!interview] "Do an inorder traversal without recursion."
> Keep a current node and a stack. While there is a current node or the stack is not empty: go left from the current node, pushing each node; then pop one, write its value, and make its right child the current node. O(n) time, O(height) memory.

> [!interview] "Do a postorder traversal without recursion."
> The easy way: run preorder with the children swapped (node, right side, left side) and reverse the result. The other way: one stack and a `last` marker. If the node on top has a right child that is not `last`, go to it; otherwise pop the node, write it, and set `last`.

> [!interview] "What is the height of a binary tree? Do it without recursion."
> Push each node with its depth (the root has depth 0, a child has its parent's depth plus 1) and keep the largest depth. Say first whether the height counts edges or nodes, and what the empty tree gives.

> [!interview] "Why would you avoid recursion on a tree?"
> A recursion goes as deep as the tree is tall, and a tree can be a path of any length. Python allows about 1,000 nested calls, and every language has a limit for its call stack. A stack of your own is on the heap, and its size is limited only by memory.

## Quiz

1. How many nodes does the tree of the lecture have, and what is its height in edges?
   - A) 6 nodes, height 3
   - B) 6 nodes, height 2
   - C) 5 nodes, height 2
   - D) 7 nodes, height 3
2. Which of the three orders writes a node before anything below it?
   - A) Inorder
   - B) Postorder
   - C) Preorder
   - D) All of them
3. In the preorder loop with a stack, which child is pushed first?
   - A) The left child
   - B) The right child
   - C) The parent
   - D) Both at once
4. In the inorder loop, when is a node written?
   - A) When it is pushed
   - B) When it is popped
   - C) When its parent is popped
   - D) At the end
5. A postorder is node-right-left reversed. Which order is node-right-left?
   - A) Preorder with the two children swapped
   - B) Inorder
   - C) Preorder
   - D) Level order
6. For a path of 3,000 nodes to the left, how tall does the inorder stack get?
   - A) 1
   - B) 2
   - C) 3,000
   - D) 4,498,500
7. What does a recursive count do on a path of 3,000 nodes in Python?
   - A) Counts them normally
   - B) Raises a `RecursionError`, because it needs 3,000 open calls and the limit is about 1,000
   - C) Returns 0
   - D) Counts only the left side
8. Why does Nodes Max start from the root's value and not from 0?
   - A) 0 is slower
   - B) All the values can be negative, and 0 may not be in the tree
   - C) The root is always the largest
   - D) It does not matter

<details>
<summary>Show Answer Key</summary>

1. **B**: 6 nodes, and the longest path has 2 edges (3 nodes).
2. **C**: preorder writes the node first.
3. **B**: the right child goes in first, so the left child is on top.
4. **B**: it waits on the way down and is written at the pop.
5. **A**: preorder with the two children swapped.
6. **C**: every node waits for its left side.
7. **B**: about 1,000 nested calls is the default limit.
8. **B**: the largest value of a tree of negative numbers is negative.

</details>

For more practice, take the full quiz set [Trees 1: counting, height and the three traversals](/practice/quiz/trees-1-counting-height-and-the-three-traversals/) (16 questions).

## Glossary

- **Binary tree:** a node with a value and at most two children, a left and a right, each of them a tree.
- **Root:** the node at the top, with no parent.
- **Leaf:** a node with no children.
- **Subtree:** a node and everything below it.
- **Depth of a node:** the number of edges from the root to it (the root has depth 0).
- **Height of a tree:** the number of edges on the longest path from the root down to a leaf (or the number of nodes, if the statement says so).
- **Traversal:** a walk that visits every node once, in an order.
- **Preorder, inorder, postorder:** the node before, between or after its left and right sides.
- **Call stack:** the stack of open calls that a recursion keeps for you.

## Practice problems for this lecture

The problem map sets 7 coding problems for this lecture's day, and all are new:

| Problem | Level | |
|---|---|---|
| Nodes Count: visit each node once | Beginner | [Solve it now](/practice/code/nodes-count/) |
| Nodes Sum: the same visit, adding | Beginner | [Solve it now](/practice/code/nodes-sum/) |
| Tree Height: the depth beside each node | Intermediate | [Solve it now](/practice/code/tree-height/) |
| Nodes Max: keep the best value | Beginner | [Solve it now](/practice/code/nodes-max/) |
| Preorder Traversal: push the right child first | Intermediate | [Solve it now](/practice/code/preorder-traversal/) |
| Inorder Traversal: go left pushing, then pop | Intermediate | [Solve it now](/practice/code/inorder-traversal/) |
| Postorder Traversal: preorder swapped and reversed | Advanced | [Solve it now](/practice/code/postorder-traversal/) |

The tests check the answers, not the method; the big tests are paths of 3,000 nodes, too deep for a recursion in Python. Write the recursive way first and check the stack version against it on small trees. For a practice quiz, take [Trees 1: counting, height and the three traversals](/practice/quiz/trees-1-counting-height-and-the-three-traversals/) (16 questions).

## Go deeper on the site

- [Stacks 2](../13-stacks-2/README.md): the stack, and what waits on it
- [Recursion 1](../../03-problem-solving-foundations-2/06-recursion-1/README.md): the call stack that the stack of this lecture replaces
- [Linked List Basics](../../03-problem-solving-foundations-2/14-linked-list-basics/README.md): one `next` pointer where a tree has two
- The [problem map](/practice/problem-map/#lecture-58): this lecture's place in the program

## Further reading & sources

- [Binary tree](https://en.wikipedia.org/wiki/Binary_tree) (Wikipedia) - the definition, and the words root, leaf, depth and height.
- [Tree traversal](https://en.wikipedia.org/wiki/Tree_traversal) (Wikipedia) - preorder, inorder and postorder, recursive and with a stack.
- [Tree (abstract data type)](https://en.wikipedia.org/wiki/Tree_(abstract_data_type)) (Wikipedia) - trees in general, and the height of a tree counted in edges.
- [Call stack](https://en.wikipedia.org/wiki/Call_stack) (Wikipedia) - the stack of open calls that a recursion uses.
