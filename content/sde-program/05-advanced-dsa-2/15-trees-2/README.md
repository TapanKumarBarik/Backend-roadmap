# Trees 2

<!-- hero: tree -->
**Track 05: Advanced DSA 2 · Lecture 59 of 182 · Day 60** · Prerequisites: [Trees 1](../14-trees-1/README.md) (lecture 58): the tree, the three depth-first orders and the stack that replaces recursion; [Stacks 1](../12-stacks-1/README.md) (lecture 56): the idea of an item that waits for its turn

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/05-advanced-dsa-2/15-trees-2.pdf) (7 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **A queue gives a tree level by level:** the nodes of a level are in the queue together, so take off exactly `len(queue)` nodes and you have one level, while their children line up behind. A walk of the whole tree once for every level makes 500,501 looks for a tree of 999 nodes and 500 levels; the queue takes 999 steps.
> 2. **Reverse order, zigzag, the left view and the right view are the same walk** with one small change at the end of each level: reverse the list of levels, flip a flag, keep the first node, keep the last node.
> 3. **A column number goes into the queue with each node:** the root is 0, a left child is one less and a right child one more. Grouping by column takes 599 steps for a tree with 301 columns, where one walk per column makes 180,299 looks.
> 4. **Some questions need the answers of both sides first:** balanced and sum tree return the height or the sum up the tree, with a marker for "wrong below". On a full tree of 12 levels that is 8,191 and 4,095 steps, against 90,114 and 86,018 looks for asking again at every node.
> 5. **Two walks at once, or a root and a split:** a symmetric tree is checked with a stack of pairs of mirror nodes, with no copy. A tree is built from two traversals by taking the root from one list and splitting the other: a table of positions turns 125,250 scans for a path of 500 nodes into none.

## Roadmap

The last lecture walked a tree **depth first**: down one side to the bottom, then back up. This one walks it **breadth first**, level by level, and then uses what those walks know (a level, a column, the answers of the two sides) to solve the questions of the day. Each problem is taught the same way as before: **by hand**, then **the slow way** with its cost counted, then **one change at a time**, each version checked against the one before on random trees.

The map lists twelve problems for this day. Two already exist on the site: Level Order is [Binary Tree Level Order Traversal](/practice/code/binary-tree-level-order-traversal/) and Invert the Binary Tree is [Invert Binary Tree](/practice/code/invert-binary-tree/). Ten are new: [Reverse Level Order](/practice/code/reverse-level-order/), [ZigZag Level Order](/practice/code/zigzag-level-order-traversal/), [Left View](/practice/code/left-view-of-binary-tree/), [Right View](/practice/code/right-view-of-binary-tree/), [Vertical Order](/practice/code/vertical-order-traversal/), [Sum Binary Tree or Not](/practice/code/sum-binary-tree-or-not/), [Symmetric Binary Tree](/practice/code/symmetric-binary-tree/), [Balanced Binary Tree](/practice/code/balanced-binary-tree/), and the two builds, [from Inorder and Preorder](/practice/code/binary-tree-from-inorder-and-preorder/) and [from Inorder and Postorder](/practice/code/binary-tree-from-inorder-and-postorder/). The map gives a one-line description of each and not its statement, so the statements on the site are our own: nodes in the same column and the same row are listed from left to right, a sum tree has every non-leaf value equal to the sum of **all** the values in its two subtrees, a balanced tree has every node's two heights within 1, and the builds take distinct values.

After this lecture you will be able to:

- walk a tree level by level with a queue, and say why `len(queue)` at the start of a level is that level
- get the reverse order, the zigzag, the left view and the right view from the same walk
- group the nodes of a tree by column
- check balanced and sum tree in one pass, by returning the height or the sum with a marker for failure
- check that a tree is symmetric without copying it
- build a tree from its inorder and preorder (or postorder) lists with a table of positions

> [!key] A **queue** gives out the nodes in the order they came in, so a tree comes out **level by level**, and the nodes in the queue at the start of a round are exactly one level. A depth-first walk gives out a node only after its whole side, so a question that needs **both sides before the node** (balanced, sum tree) is a postorder question that returns a value up. Each node is put in once and taken out once, so every walk is O(n). Check the empty tree, a path to each side, and a tree where the answer is on the other side.

## A puzzle: seen from the right

Here is a tree. You stand to the **right** of it and look at it from the side, and you can see a node if no other node is in front of it on the same level (nearer to you).

```text
      1
     / \
    2   3
   /
  4
 /
5
```

Which nodes do you see, from the top down?

<details>
<summary>Answer</summary>

**1, 3, 4, 5.** On each level you see the **rightmost** node: level one is 1, level two is 2 and 3, and you see the 3; level three has only the 4 and level four only the 5, so you see them, although they are on the **left** side of the tree. Following only the right children would give 1 and 3 and stop: the answer is the last node of each level, wherever it is.

</details>

## Level order and its family

[Level Order](/practice/code/binary-tree-level-order-traversal/) (on the site already) lists the values level by level, each level from left to right. The four problems of the day that come from it are [Reverse Level Order](/practice/code/reverse-level-order/) (the levels from the bottom up), [ZigZag Level Order](/practice/code/zigzag-level-order-traversal/) (every second level from right to left), [Left View](/practice/code/left-view-of-binary-tree/) (the first node of each level) and [Right View](/practice/code/right-view-of-binary-tree/) (the last).

### By hand

What are the levels of the tree `1`, with children `2` and `3`, where `2` has the children `4` and `5`, and `3` has only the right child `6`? And its reverse level order, zigzag, left view and right view?

<details>
<summary>Answer</summary>

Levels: **1 | 2 3 | 4 5 6**. Reverse level order: **4 5 6 | 2 3 | 1**. Zigzag: **1 | 3 2 | 4 5 6** (the second level is read from the right, and the third from the left again). Left view: **1 2 4**. Right view: **1 3 6**.

</details>

### Step 1: one walk for each level

Find the nodes at depth 0 by walking the tree, then at depth 1 by walking it again, and so on until a depth has no node. `looks` counts the calls of the walk.

````carousel

```python
from collections import deque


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


def caterpillar(k):
    root = node = Node(0)
    for v in range(1, k):
        node.right = Node(-v)
        node.left = Node(v)
        node = node.left
    return root


def show(levels):
    return " | ".join(" ".join(map(str, level)) for level in levels)


looks = 0


def at_depth(n, d, out):
    global looks
    looks += 1
    if n is None:
        return
    if d == 0:
        out.append(n.val)
        return
    at_depth(n.left, d - 1, out)
    at_depth(n.right, d - 1, out)


def levels_slow(root):
    out, d = [], 0
    while True:
        level = []
        at_depth(root, d, level)
        if not level:
            return out
        out.append(level)
        d += 1


print(show(levels_slow(build([1, 2, 3, 4, 5, None, 6]))))
print("looks:", looks)
looks = 0
print(len(levels_slow(caterpillar(500))), "levels, looks:", looks)
```

```text
1 | 2 3 | 4 5 6
looks: 24
500 levels, looks: 500501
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

function caterpillar(k) {
  const root = new Node(0);
  let node = root;
  for (let v = 1; v < k; v++) {
    node.right = new Node(-v);
    node.left = new Node(v);
    node = node.left;
  }
  return root;
}

const show = (levels) => levels.map((l) => l.join(" ")).join(" | ");

let looks = 0;

function atDepth(n, d, out) {
  looks++;
  if (n === null) return;
  if (d === 0) {
    out.push(n.val);
    return;
  }
  atDepth(n.left, d - 1, out);
  atDepth(n.right, d - 1, out);
}

function levelsSlow(root) {
  const out = [];
  for (let d = 0; ; d++) {
    const level = [];
    atDepth(root, d, level);
    if (!level.length) return out;
    out.push(level);
  }
}

console.log(show(levelsSlow(build([1, 2, 3, 4, 5, null, 6]))));
console.log("looks:", looks);
looks = 0;
console.log(levelsSlow(caterpillar(500)).length, "levels, looks:", looks);
```

```text
1 | 2 3 | 4 5 6
looks: 24
500 levels, looks: 500501
```

````

The levels are right, with 24 looks for the 6 nodes. But every level walks the tree again from the root: a tree of 999 nodes and 500 levels makes **500,501 looks**, and the work grows with the number of levels times the nodes.

### Step 2: a queue

The nodes of a level should be **together** and in order, and the nodes of the next level should line up behind them. That is a **queue**: start with the root. Each round, **take off exactly `len(queue)` nodes** (read it once, before the round: it is the size of this level), and put the children of each at the back. When the round is over, the queue holds exactly the next level.

<!-- play: level-queue -->
````carousel

```python
from collections import deque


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


def caterpillar(k):
    root = node = Node(0)
    for v in range(1, k):
        node.right = Node(-v)
        node.left = Node(v)
        node = node.left
    return root


def show(levels):
    return " | ".join(" ".join(map(str, level)) for level in levels)


looks = 0


def at_depth(n, d, out):
    global looks
    looks += 1
    if n is None:
        return
    if d == 0:
        out.append(n.val)
        return
    at_depth(n.left, d - 1, out)
    at_depth(n.right, d - 1, out)


def levels_slow(root):
    out, d = [], 0
    while True:
        level = []
        at_depth(root, d, level)
        if not level:
            return out
        out.append(level)
        d += 1


def levels(root):
    out, steps = [], 0
    queue = deque([root] if root else [])
    while queue:
        level = []
        for _ in range(len(queue)):
            node = queue.popleft()
            steps += 1
            level.append(node.val)
            if node.left:
                queue.append(node.left)
            if node.right:
                queue.append(node.right)
        out.append(level)
    return out, steps


out, steps = levels(build([1, 2, 3, 4, 5, None, 6]))
print(show(out))
print("steps:", steps)
wrong = 0
for _ in range(300):
    t = random_tree(1 + rnd(12))
    wrong += levels(t)[0] != levels_slow(t)
print(300, "trees,", wrong, "wrong")
out, steps = levels(caterpillar(500))
print(len(out), "levels,", steps, "steps")
```

```text
1 | 2 3 | 4 5 6
steps: 6
300 trees, 0 wrong
500 levels, 999 steps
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

function caterpillar(k) {
  const root = new Node(0);
  let node = root;
  for (let v = 1; v < k; v++) {
    node.right = new Node(-v);
    node.left = new Node(v);
    node = node.left;
  }
  return root;
}

const show = (levels) => levels.map((l) => l.join(" ")).join(" | ");

let looks = 0;

function atDepth(n, d, out) {
  looks++;
  if (n === null) return;
  if (d === 0) {
    out.push(n.val);
    return;
  }
  atDepth(n.left, d - 1, out);
  atDepth(n.right, d - 1, out);
}

function levelsSlow(root) {
  const out = [];
  for (let d = 0; ; d++) {
    const level = [];
    atDepth(root, d, level);
    if (!level.length) return out;
    out.push(level);
  }
}

function levels(root) {
  const out = [];
  let steps = 0;
  let queue = root ? [root] : [];
  let head = 0;
  while (head < queue.length) {
    const level = [];
    const size = queue.length - head;
    for (let k = 0; k < size; k++) {
      const node = queue[head++];
      steps++;
      level.push(node.val);
      if (node.left) queue.push(node.left);
      if (node.right) queue.push(node.right);
    }
    out.push(level);
  }
  return [out, steps];
}

let [out, steps] = levels(build([1, 2, 3, 4, 5, null, 6]));
console.log(show(out));
console.log("steps:", steps);
let wrong = 0;
for (let k = 0; k < 300; k++) {
  const t = randomTree(1 + rnd(12));
  wrong += show(levels(t)[0]) !== show(levelsSlow(t)) ? 1 : 0;
}
console.log(300, "trees,", wrong, "wrong");
[out, steps] = levels(caterpillar(500));
console.log(out.length, "levels,", steps, "steps");
```

```text
1 | 2 3 | 4 5 6
steps: 6
300 trees, 0 wrong
500 levels, 999 steps
```

````

The example gives the same 3 levels in **6 steps**. Checked against the walk for each level for 300 random trees: **0 wrong**. The tree of 999 nodes and 500 levels takes **999 steps**, one for each node, against 500,501 looks.

### Step 3: four small changes at the end of a level

Once a level is a list, each of the four problems is one line. **Reverse level order** is the list of levels turned round (not the values inside each level). **Zigzag** turns every second level round, with a flag that flips after each level. The **left view** is the first value of each level and the **right view** the last. Each is checked against a different way: the zigzag against a walk with two stacks, and the views against a depth-first walk that remembers the first node it meets at each depth.

````carousel

```python
from collections import deque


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


def caterpillar(k):
    root = node = Node(0)
    for v in range(1, k):
        node.right = Node(-v)
        node.left = Node(v)
        node = node.left
    return root


def show(levels):
    return " | ".join(" ".join(map(str, level)) for level in levels)


def levels(root):
    out = []
    queue = deque([root] if root else [])
    while queue:
        level = []
        for _ in range(len(queue)):
            node = queue.popleft()
            level.append(node.val)
            if node.left:
                queue.append(node.left)
            if node.right:
                queue.append(node.right)
        out.append(level)
    return out


def zigzag(root):
    return [lv[::-1] if d % 2 else lv for d, lv in enumerate(levels(root))]


def side_views(root):
    return [lv[0] for lv in levels(root)], [lv[-1] for lv in levels(root)]


def zigzag_two_stacks(root):
    out, cur, nxt, forward = [], [root] if root else [], [], True
    while cur:
        level = []
        while cur:
            node = cur.pop()
            level.append(node.val)
            for kid in ((node.left, node.right) if forward
                        else (node.right, node.left)):
                if kid:
                    nxt.append(kid)
        out.append(level)
        cur, nxt, forward = nxt, [], not forward
    return out


def first_seen(root, left_first):
    seen = {}
    stack = [(root, 0)] if root else []
    while stack:
        node, d = stack.pop()
        seen.setdefault(d, node.val)
        kids = ((node.right, node.left) if left_first
                else (node.left, node.right))
        for kid in kids:
            if kid:
                stack.append((kid, d + 1))
    return [seen[d] for d in range(len(seen))]


t = build([1, 2, 3, 4, 5, None, 6])
print(show(levels(t)[::-1]))
print(show(zigzag(t)))
left, right = side_views(t)
print(*left)
print(*right)
wrong = 0
for _ in range(300):
    t = random_tree(1 + rnd(12))
    left, right = side_views(t)
    wrong += zigzag(t) != zigzag_two_stacks(t)
    wrong += left != first_seen(t, True)
    wrong += right != first_seen(t, False)
print(300, "trees,", wrong, "wrong")
```

```text
4 5 6 | 2 3 | 1
1 | 3 2 | 4 5 6
1 2 4
1 3 6
300 trees, 0 wrong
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

function caterpillar(k) {
  const root = new Node(0);
  let node = root;
  for (let v = 1; v < k; v++) {
    node.right = new Node(-v);
    node.left = new Node(v);
    node = node.left;
  }
  return root;
}

const show = (levels) => levels.map((l) => l.join(" ")).join(" | ");

function levels(root) {
  const out = [];
  const queue = root ? [root] : [];
  let head = 0;
  while (head < queue.length) {
    const level = [];
    const size = queue.length - head;
    for (let k = 0; k < size; k++) {
      const node = queue[head++];
      level.push(node.val);
      if (node.left) queue.push(node.left);
      if (node.right) queue.push(node.right);
    }
    out.push(level);
  }
  return out;
}

function zigzag(root) {
  return levels(root).map((lv, d) => (d % 2 ? lv.slice().reverse() : lv));
}

function sideViews(root) {
  const all = levels(root);
  return [all.map((lv) => lv[0]), all.map((lv) => lv[lv.length - 1])];
}

function zigzagTwoStacks(root) {
  const out = [];
  let cur = root ? [root] : [];
  let nxt = [];
  let forward = true;
  while (cur.length) {
    const level = [];
    while (cur.length) {
      const node = cur.pop();
      level.push(node.val);
      const kids = forward ? [node.left, node.right]
                           : [node.right, node.left];
      for (const kid of kids) if (kid) nxt.push(kid);
    }
    out.push(level);
    [cur, nxt, forward] = [nxt, [], !forward];
  }
  return out;
}

function firstSeen(root, leftFirst) {
  const seen = [];
  const stack = root ? [[root, 0]] : [];
  while (stack.length) {
    const [node, d] = stack.pop();
    if (seen[d] === undefined) seen[d] = node.val;
    const kids = leftFirst ? [node.right, node.left]
                           : [node.left, node.right];
    for (const kid of kids) if (kid) stack.push([kid, d + 1]);
  }
  return seen;
}

let t = build([1, 2, 3, 4, 5, null, 6]);
console.log(show(levels(t).reverse()));
console.log(show(zigzag(t)));
let [left, right] = sideViews(t);
console.log(...left);
console.log(...right);
let wrong = 0;
for (let k = 0; k < 300; k++) {
  t = randomTree(1 + rnd(12));
  [left, right] = sideViews(t);
  wrong += show(zigzag(t)) !== show(zigzagTwoStacks(t)) ? 1 : 0;
  wrong += left.join() !== firstSeen(t, true).join() ? 1 : 0;
  wrong += right.join() !== firstSeen(t, false).join() ? 1 : 0;
}
console.log(300, "trees,", wrong, "wrong");
```

```text
4 5 6 | 2 3 | 1
1 | 3 2 | 4 5 6
1 2 4
1 3 6
300 trees, 0 wrong
```

````

The four answers are those of the hand example. Checked on 300 random trees: **0 wrong**. The views take the first and the last node **of the level**, wherever they are (that is why the puzzle gives 1, 3, 4, 5): following only `left` or only `right` pointers is the usual mistake.

## Vertical Order: a column number goes in with each node

[Vertical Order Traversal](/practice/code/vertical-order-traversal/): the values column by column, from the leftmost column to the rightmost. The root is in column 0, a left child is one column to the left, a right child one to the right. Inside a column the nodes are listed from top to bottom, and left to right when they are in the same row.

### By hand

What is the vertical order of the tree of the last section (`1` with `2` and `3`, `2` with `4` and `5`, `3` with the right child `6`)?

<details>
<summary>Answer</summary>

**4 | 2 | 1 5 | 3 | 6.** The columns are: 4 is in column -2, 2 in -1, 1 and 5 in 0 (the root, and below it the right child of the 2), 3 in 1 and 6 in 2. In column 0 the 1 comes before the 5, because it is higher.

</details>

### Step 1: one walk for each column

Find the leftmost and the rightmost column, and for each column walk the whole tree with a queue and keep the nodes that are in it. `looks` counts the nodes looked at.

````carousel

```python
from collections import deque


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


def caterpillar(k):
    root = node = Node(0)
    for v in range(1, k):
        node.right = Node(-v)
        node.left = Node(v)
        node = node.left
    return root


def show(levels):
    return " | ".join(" ".join(map(str, level)) for level in levels)


looks = 0


def column_of(root, target):
    global looks
    out = []
    queue = deque([(root, 0)])
    while queue:
        node, col = queue.popleft()
        looks += 1
        if col == target:
            out.append(node.val)
        if node.left:
            queue.append((node.left, col - 1))
        if node.right:
            queue.append((node.right, col + 1))
    return out


def spread(root):
    lo = hi = 0
    queue = deque([(root, 0)])
    while queue:
        node, col = queue.popleft()
        lo, hi = min(lo, col), max(hi, col)
        if node.left:
            queue.append((node.left, col - 1))
        if node.right:
            queue.append((node.right, col + 1))
    return lo, hi


def vertical_slow(root):
    lo, hi = spread(root)
    return [column_of(root, c) for c in range(lo, hi + 1)]


print(show(vertical_slow(build([1, 2, 3, 4, 5, None, 6]))))
print("looks:", looks)
looks = 0
print(len(vertical_slow(caterpillar(300))), "columns, looks:", looks)
```

```text
4 | 2 | 1 5 | 3 | 6
looks: 30
301 columns, looks: 180299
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

function caterpillar(k) {
  const root = new Node(0);
  let node = root;
  for (let v = 1; v < k; v++) {
    node.right = new Node(-v);
    node.left = new Node(v);
    node = node.left;
  }
  return root;
}

const show = (levels) => levels.map((l) => l.join(" ")).join(" | ");

let looks = 0;

function columnOf(root, target) {
  const out = [];
  const queue = [[root, 0]];
  let head = 0;
  while (head < queue.length) {
    const [node, col] = queue[head++];
    looks++;
    if (col === target) out.push(node.val);
    if (node.left) queue.push([node.left, col - 1]);
    if (node.right) queue.push([node.right, col + 1]);
  }
  return out;
}

function spread(root) {
  let lo = 0, hi = 0;
  const queue = [[root, 0]];
  let head = 0;
  while (head < queue.length) {
    const [node, col] = queue[head++];
    lo = Math.min(lo, col);
    hi = Math.max(hi, col);
    if (node.left) queue.push([node.left, col - 1]);
    if (node.right) queue.push([node.right, col + 1]);
  }
  return [lo, hi];
}

function verticalSlow(root) {
  const [lo, hi] = spread(root);
  const out = [];
  for (let c = lo; c <= hi; c++) out.push(columnOf(root, c));
  return out;
}

console.log(show(verticalSlow(build([1, 2, 3, 4, 5, null, 6]))));
console.log("looks:", looks);
looks = 0;
const wide = verticalSlow(caterpillar(300));
console.log(wide.length, "columns, looks:", looks);
```

```text
4 | 2 | 1 5 | 3 | 6
looks: 30
301 columns, looks: 180299
```

````

The example gives the vertical order of the hand example in 30 looks (5 columns times 6 nodes). A tree of 599 nodes with 301 columns makes **180,299 looks**: the work is the width times the nodes.

### Step 2: one walk, a dictionary of columns

Put the **column** in the queue beside each node: the root is 0, a left child is the column of its parent minus 1, a right child plus 1. When a node comes out, add it to the list of its column in a dictionary, and keep the smallest and the largest column so far. A queue gives the nodes level by level and left to right, so **inside a column they come out top to bottom, and left to right within a row**: the order the problem asks for, with no sorting. At the end, read the columns from the smallest to the largest.

````carousel

```python
from collections import deque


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


def caterpillar(k):
    root = node = Node(0)
    for v in range(1, k):
        node.right = Node(-v)
        node.left = Node(v)
        node = node.left
    return root


def show(levels):
    return " | ".join(" ".join(map(str, level)) for level in levels)


def column_of(root, target):
    out = []
    queue = deque([(root, 0)])
    while queue:
        node, col = queue.popleft()
        if col == target:
            out.append(node.val)
        if node.left:
            queue.append((node.left, col - 1))
        if node.right:
            queue.append((node.right, col + 1))
    return out


def vertical_slow(root):
    cols, queue = [], deque([(root, 0)])
    while queue:
        node, col = queue.popleft()
        cols.append(col)
        if node.left:
            queue.append((node.left, col - 1))
        if node.right:
            queue.append((node.right, col + 1))
    return [column_of(root, c) for c in range(min(cols), max(cols) + 1)]


def vertical(root):
    if root is None:
        return [], 0
    groups, steps = {}, 0
    lo = hi = 0
    queue = deque([(root, 0)])
    while queue:
        node, col = queue.popleft()
        steps += 1
        groups.setdefault(col, []).append(node.val)
        lo, hi = min(lo, col), max(hi, col)
        if node.left:
            queue.append((node.left, col - 1))
        if node.right:
            queue.append((node.right, col + 1))
    return [groups[c] for c in range(lo, hi + 1)], steps


out, steps = vertical(build([1, 2, 3, 4, 5, None, 6]))
print(show(out))
print("steps:", steps)
wrong = 0
for _ in range(300):
    t = random_tree(1 + rnd(12))
    wrong += vertical(t)[0] != vertical_slow(t)
print(300, "trees,", wrong, "wrong")
out, steps = vertical(caterpillar(300))
print(len(out), "columns,", steps, "steps")
```

```text
4 | 2 | 1 5 | 3 | 6
steps: 6
300 trees, 0 wrong
301 columns, 599 steps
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

function caterpillar(k) {
  const root = new Node(0);
  let node = root;
  for (let v = 1; v < k; v++) {
    node.right = new Node(-v);
    node.left = new Node(v);
    node = node.left;
  }
  return root;
}

const show = (levels) => levels.map((l) => l.join(" ")).join(" | ");

function columnOf(root, target) {
  const out = [];
  const queue = [[root, 0]];
  let head = 0;
  while (head < queue.length) {
    const [node, col] = queue[head++];
    if (col === target) out.push(node.val);
    if (node.left) queue.push([node.left, col - 1]);
    if (node.right) queue.push([node.right, col + 1]);
  }
  return out;
}

function verticalSlow(root) {
  const cols = [];
  const queue = [[root, 0]];
  let head = 0;
  while (head < queue.length) {
    const [node, col] = queue[head++];
    cols.push(col);
    if (node.left) queue.push([node.left, col - 1]);
    if (node.right) queue.push([node.right, col + 1]);
  }
  const out = [];
  for (let c = Math.min(...cols); c <= Math.max(...cols); c++) {
    out.push(columnOf(root, c));
  }
  return out;
}

function vertical(root) {
  if (root === null) return [[], 0];
  const groups = new Map();
  let steps = 0, lo = 0, hi = 0;
  const queue = [[root, 0]];
  let head = 0;
  while (head < queue.length) {
    const [node, col] = queue[head++];
    steps++;
    if (!groups.has(col)) groups.set(col, []);
    groups.get(col).push(node.val);
    lo = Math.min(lo, col);
    hi = Math.max(hi, col);
    if (node.left) queue.push([node.left, col - 1]);
    if (node.right) queue.push([node.right, col + 1]);
  }
  const out = [];
  for (let c = lo; c <= hi; c++) out.push(groups.get(c));
  return [out, steps];
}

let [out, steps] = vertical(build([1, 2, 3, 4, 5, null, 6]));
console.log(show(out));
console.log("steps:", steps);
let wrong = 0;
for (let k = 0; k < 300; k++) {
  const t = randomTree(1 + rnd(12));
  wrong += show(vertical(t)[0]) !== show(verticalSlow(t)) ? 1 : 0;
}
console.log(300, "trees,", wrong, "wrong");
[out, steps] = vertical(caterpillar(300));
console.log(out.length, "columns,", steps, "steps");
```

```text
4 | 2 | 1 5 | 3 | 6
steps: 6
300 trees, 0 wrong
301 columns, 599 steps
```

````

The example takes 6 steps. Checked against one walk for each column for 300 random trees: **0 wrong**. The tree with 301 columns takes **599 steps**, one for each node. A depth-first walk would put the nodes of a column in a different order, so the queue matters here.

## Balanced and Sum Tree: the answers of both sides come first

[Balanced Binary Tree](/practice/code/balanced-binary-tree/): at **every** node the heights of the two sides differ by at most 1. [Sum Binary Tree or Not](/practice/code/sum-binary-tree-or-not/): every non-leaf node has a value equal to the sum of **all the values** in its left subtree plus all those in its right subtree (a leaf is always fine).

### By hand

Is `[26, 10, 3, 4, 6, None, 3]` a sum tree, and is `[1, 2, None, 3]` balanced?

<details>
<summary>Answer</summary>

The first is a **sum tree**: 10 = 4 + 6, the 3 on the right equals its only child 3, and 26 = (10 + 4 + 6) + (3 + 3) = 20 + 6. The second is **not balanced**: the root has a left side of height 2 (the 2 and the 3 below it) and no right side, which has height 0, and the difference is 2.

</details>

### Step 1: ask again at every node

At each node, find the height of both sides (or the sum of both sides) with a walk, compare, and then do the same for the two children. `looks` counts the calls of those walks.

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


def caterpillar(k):
    root = node = Node(0)
    for v in range(1, k):
        node.right = Node(-v)
        node.left = Node(v)
        node = node.left
    return root


def show(levels):
    return " | ".join(" ".join(map(str, level)) for level in levels)


def perfect(levels):
    if levels == 1:
        return Node(1), 1
    left, a = perfect(levels - 1)
    right, b = perfect(levels - 1)
    return Node(a + b, left, right), 2 * (a + b)


looks = 0


def height(n):
    global looks
    looks += 1
    return 0 if n is None else 1 + max(height(n.left), height(n.right))


def total(n):
    global looks
    looks += 1
    return 0 if n is None else n.val + total(n.left) + total(n.right)


def balanced_slow(n):
    if n is None:
        return True
    return (abs(height(n.left) - height(n.right)) <= 1
            and balanced_slow(n.left) and balanced_slow(n.right))


def sum_tree_slow(n):
    if n is None or (n.left is None and n.right is None):
        return True
    return (n.val == total(n.left) + total(n.right)
            and sum_tree_slow(n.left) and sum_tree_slow(n.right))


print(balanced_slow(build([1, 2, 3, 4, 5, None, 6])),
      balanced_slow(build([1, 2, None, 3])))
print(sum_tree_slow(build([26, 10, 3, 4, 6, None, 3])),
      sum_tree_slow(build([26, 10, 3, 4, 6, None, 2])))
looks = 0
full = perfect(12)[0]
print(balanced_slow(full), "looks:", looks)
looks = 0
print(sum_tree_slow(full), "looks:", looks)
```

```text
True False
True False
True looks: 90114
True looks: 86018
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

function caterpillar(k) {
  const root = new Node(0);
  let node = root;
  for (let v = 1; v < k; v++) {
    node.right = new Node(-v);
    node.left = new Node(v);
    node = node.left;
  }
  return root;
}

const show = (levels) => levels.map((l) => l.join(" ")).join(" | ");

function perfect(levels) {
  if (levels === 1) return [new Node(1), 1];
  const [left, a] = perfect(levels - 1);
  const [right, b] = perfect(levels - 1);
  return [new Node(a + b, left, right), 2 * (a + b)];
}

let looks = 0;

function height(n) {
  looks++;
  return n === null ? 0 : 1 + Math.max(height(n.left), height(n.right));
}

function total(n) {
  looks++;
  return n === null ? 0 : n.val + total(n.left) + total(n.right);
}

function balancedSlow(n) {
  if (n === null) return true;
  return Math.abs(height(n.left) - height(n.right)) <= 1
    && balancedSlow(n.left) && balancedSlow(n.right);
}

function sumTreeSlow(n) {
  if (n === null || (n.left === null && n.right === null)) return true;
  return n.val === total(n.left) + total(n.right)
    && sumTreeSlow(n.left) && sumTreeSlow(n.right);
}

const py = (b) => (b ? "True" : "False");
console.log(py(balancedSlow(build([1, 2, 3, 4, 5, null, 6]))),
            py(balancedSlow(build([1, 2, null, 3]))));
console.log(py(sumTreeSlow(build([26, 10, 3, 4, 6, null, 3]))),
            py(sumTreeSlow(build([26, 10, 3, 4, 6, null, 2]))));
looks = 0;
const full = perfect(12)[0];
console.log(py(balancedSlow(full)), "looks:", looks);
looks = 0;
console.log(py(sumTreeSlow(full)), "looks:", looks);
```

```text
True False
True False
True looks: 90114
True looks: 86018
```

````

The examples are right: the sum tree is `True` and the changed one (a 2 in place of the 3) is `False`, and the unbalanced tree is `False`. On a full tree of 12 levels (4,095 nodes) the balance check makes **90,114 looks** and the sum check **86,018**: a subtree is walked again for every node above it, so the work is the nodes times the depth.

### Step 2: return the answer up

A node can be judged only **after both of its sides are**, which is the postorder order. Let the function return what the parent needs anyway: the **height** for the balance, the **sum of the whole subtree** for the sum tree. Use a marker for "something below is wrong": **-1** for a height (a real height is never negative), **`None`** for a sum (a real sum can be 0 or negative). The parent that gets the marker passes it up without checking.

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


def caterpillar(k):
    root = node = Node(0)
    for v in range(1, k):
        node.right = Node(-v)
        node.left = Node(v)
        node = node.left
    return root


def show(levels):
    return " | ".join(" ".join(map(str, level)) for level in levels)


def perfect(levels):
    if levels == 1:
        return Node(1), 1
    left, a = perfect(levels - 1)
    right, b = perfect(levels - 1)
    return Node(a + b, left, right), 2 * (a + b)


def balanced(root):
    steps = 0

    def go(n):
        nonlocal steps
        steps += 1
        if n is None:
            return 0
        a = go(n.left)
        b = go(n.right)
        if a < 0 or b < 0 or abs(a - b) > 1:
            return -1
        return 1 + max(a, b)

    return go(root) >= 0, steps


def sum_tree(root):
    steps = 0

    def go(n):
        nonlocal steps
        steps += 1
        if n is None:
            return 0
        if n.left is None and n.right is None:
            return n.val
        a = go(n.left)
        b = go(n.right)
        if a is None or b is None or n.val != a + b:
            return None
        return n.val + a + b

    return go(root) is not None, steps


def height(n):
    return 0 if n is None else 1 + max(height(n.left), height(n.right))


def total(n):
    return 0 if n is None else n.val + total(n.left) + total(n.right)


def balanced_slow(n):
    if n is None:
        return True
    return (abs(height(n.left) - height(n.right)) <= 1
            and balanced_slow(n.left) and balanced_slow(n.right))


def sum_tree_slow(n):
    if n is None or (n.left is None and n.right is None):
        return True
    return (n.val == total(n.left) + total(n.right)
            and sum_tree_slow(n.left) and sum_tree_slow(n.right))


print(balanced(build([1, 2, 3, 4, 5, None, 6]))[0],
      balanced(build([1, 2, None, 3]))[0])
print(sum_tree(build([26, 10, 3, 4, 6, None, 3]))[0],
      sum_tree(build([26, 10, 3, 4, 6, None, 2]))[0])
wrong = 0
for _ in range(300):
    t = random_tree(1 + rnd(12))
    wrong += balanced(t)[0] != balanced_slow(t)
    wrong += sum_tree(t)[0] != sum_tree_slow(t)
print(300, "trees,", wrong, "wrong")
full = perfect(12)[0]
print(balanced(full), sum_tree(full))
```

```text
True False
True False
300 trees, 0 wrong
(True, 8191) (True, 4095)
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

function caterpillar(k) {
  const root = new Node(0);
  let node = root;
  for (let v = 1; v < k; v++) {
    node.right = new Node(-v);
    node.left = new Node(v);
    node = node.left;
  }
  return root;
}

const show = (levels) => levels.map((l) => l.join(" ")).join(" | ");

function perfect(levels) {
  if (levels === 1) return [new Node(1), 1];
  const [left, a] = perfect(levels - 1);
  const [right, b] = perfect(levels - 1);
  return [new Node(a + b, left, right), 2 * (a + b)];
}

function balanced(root) {
  let steps = 0;
  function go(n) {
    steps++;
    if (n === null) return 0;
    const a = go(n.left);
    const b = go(n.right);
    if (a < 0 || b < 0 || Math.abs(a - b) > 1) return -1;
    return 1 + Math.max(a, b);
  }
  return [go(root) >= 0, steps];
}

function sumTree(root) {
  let steps = 0;
  function go(n) {
    steps++;
    if (n === null) return 0;
    if (n.left === null && n.right === null) return n.val;
    const a = go(n.left);
    const b = go(n.right);
    if (a === null || b === null || n.val !== a + b) return null;
    return n.val + a + b;
  }
  return [go(root) !== null, steps];
}

function height(n) {
  return n === null ? 0 : 1 + Math.max(height(n.left), height(n.right));
}

function total(n) {
  return n === null ? 0 : n.val + total(n.left) + total(n.right);
}

function balancedSlow(n) {
  if (n === null) return true;
  return Math.abs(height(n.left) - height(n.right)) <= 1
    && balancedSlow(n.left) && balancedSlow(n.right);
}

function sumTreeSlow(n) {
  if (n === null || (n.left === null && n.right === null)) return true;
  return n.val === total(n.left) + total(n.right)
    && sumTreeSlow(n.left) && sumTreeSlow(n.right);
}

const py = (b) => (b ? "True" : "False");
console.log(py(balanced(build([1, 2, 3, 4, 5, null, 6]))[0]),
            py(balanced(build([1, 2, null, 3]))[0]));
console.log(py(sumTree(build([26, 10, 3, 4, 6, null, 3]))[0]),
            py(sumTree(build([26, 10, 3, 4, 6, null, 2]))[0]));
let wrong = 0;
for (let k = 0; k < 300; k++) {
  const t = randomTree(1 + rnd(12));
  wrong += balanced(t)[0] !== balancedSlow(t) ? 1 : 0;
  wrong += sumTree(t)[0] !== sumTreeSlow(t) ? 1 : 0;
}
console.log(300, "trees,", wrong, "wrong");
const full = perfect(12)[0];
const b = balanced(full);
const s = sumTree(full);
console.log(`(${py(b[0])}, ${b[1]}) (${py(s[0])}, ${s[1]})`);
```

```text
True False
True False
300 trees, 0 wrong
(True, 8191) (True, 4095)
```

````

The examples are as by hand. Checked against the slow versions for 300 random trees: **0 wrong**. The full tree of 12 levels is checked in **8,191 steps** for the balance (4,095 nodes and 4,096 missing children) and **4,095** for the sum tree (a leaf does not call its children), against 90,114 and 86,018 looks.

## Symmetric Binary Tree: two walks at once

[Symmetric Binary Tree](/practice/code/symmetric-binary-tree/): the left subtree is the **mirror image** of the right subtree, with the same values and the same shape.

### By hand

Is `[1, 2, 2, 3, 4, 4, 3]` symmetric? And `[1, 2, 2, None, 3, None, 3]`?

<details>
<summary>Answer</summary>

The first is **symmetric**: the two 2s match, and below them the 3 and 4 on the left are the 4 and 3 on the right, read in the other direction. The second is **not**: both 2s have a right child 3, and a mirror image would have the 3 on the left of one of them.

</details>

### Step 1: build the mirror and compare

Make a mirror copy of the right subtree (swap the two children at every node, in a new tree) and compare it with the left subtree. `made` counts the nodes copied.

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


def caterpillar(k):
    root = node = Node(0)
    for v in range(1, k):
        node.right = Node(-v)
        node.left = Node(v)
        node = node.left
    return root


def show(levels):
    return " | ".join(" ".join(map(str, level)) for level in levels)


def same(a, b):
    if a is None or b is None:
        return a is b
    return (a.val == b.val and same(a.left, b.left)
            and same(a.right, b.right))


made = 0


def mirror_counted(n):
    global made
    if n is None:
        return None
    made += 1
    return Node(n.val, mirror_counted(n.right), mirror_counted(n.left))


def symmetric_slow(root):
    return root is None or same(root.left, mirror_counted(root.right))


print(symmetric_slow(build([1, 2, 2, 3, 4, 4, 3])),
      symmetric_slow(build([1, 2, 2, None, 3, None, 3])))
print("nodes copied:", made)
made = 0
big = Node(0, random_tree(1500), random_tree(1500))
print(symmetric_slow(big), "nodes copied:", made)
```

```text
True False
nodes copied: 5
False nodes copied: 637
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

function caterpillar(k) {
  const root = new Node(0);
  let node = root;
  for (let v = 1; v < k; v++) {
    node.right = new Node(-v);
    node.left = new Node(v);
    node = node.left;
  }
  return root;
}

const show = (levels) => levels.map((l) => l.join(" ")).join(" | ");

function same(a, b) {
  if (a === null || b === null) return a === b;
  return a.val === b.val && same(a.left, b.left)
    && same(a.right, b.right);
}

let made = 0;

function mirrorCounted(n) {
  if (n === null) return null;
  made++;
  return new Node(n.val, mirrorCounted(n.right), mirrorCounted(n.left));
}

function symmetricSlow(root) {
  return root === null || same(root.left, mirrorCounted(root.right));
}

const py = (b) => (b ? "True" : "False");
console.log(py(symmetricSlow(build([1, 2, 2, 3, 4, 4, 3]))),
            py(symmetricSlow(build([1, 2, 2, null, 3, null, 3]))));
console.log("nodes copied:", made);
made = 0;
const big = new Node(0, randomTree(1500), randomTree(1500));
console.log(py(symmetricSlow(big)), "nodes copied:", made);
```

```text
True False
nodes copied: 5
False nodes copied: 637
```

````

The first two answers are `True` and `False`, after copying 5 nodes. For a tree whose right side has 637 nodes, 637 nodes are copied before the first comparison, and the copy is made even when the roots differ.

### Step 2: walk both sides together

Two nodes are mirrors when they have the **same value**, and the **left child of one mirrors the right child of the other**, and the other way round. So keep a **stack of pairs**: start with the two children of the root. For a pair `(a, b)`: both missing is fine; **one** missing, or different values, means not symmetric; otherwise push `(a.left, b.right)` and `(a.right, b.left)`. No copy, and it stops at the first difference.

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


def caterpillar(k):
    root = node = Node(0)
    for v in range(1, k):
        node.right = Node(-v)
        node.left = Node(v)
        node = node.left
    return root


def show(levels):
    return " | ".join(" ".join(map(str, level)) for level in levels)


def same(a, b):
    if a is None or b is None:
        return a is b
    return (a.val == b.val and same(a.left, b.left)
            and same(a.right, b.right))


def mirror(n):
    if n is None:
        return None
    return Node(n.val, mirror(n.right), mirror(n.left))


def make_symmetric(size):
    left = random_tree(size)
    return Node(0, left, mirror(left))


def symmetric(root):
    stack = [(root.left, root.right)] if root else []
    pairs = 0
    while stack:
        a, b = stack.pop()
        pairs += 1
        if a is None and b is None:
            continue
        if a is None or b is None or a.val != b.val:
            return False, pairs
        stack.append((a.left, b.right))
        stack.append((a.right, b.left))
    return True, pairs


def symmetric_slow(root):
    return root is None or same(root.left, mirror(root.right))


print(symmetric(build([1, 2, 2, 3, 4, 4, 3])),
      symmetric(build([1, 2, 2, None, 3, None, 3])))
wrong = yes = 0
for _ in range(300):
    kind = rnd(1000) // 334
    size = 1 + rnd(8)
    t = random_tree(size) if kind == 0 else make_symmetric(size)
    if kind == 2:
        t.right.val += 1
    yes += symmetric(t)[0]
    wrong += symmetric(t)[0] != symmetric_slow(t)
print(300, "trees,", yes, "symmetric,", wrong, "wrong")
big = make_symmetric(1500)
print(symmetric(big))
```

```text
(True, 7) (False, 2)
300 trees, 120 symmetric, 0 wrong
(True, 1223)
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

function caterpillar(k) {
  const root = new Node(0);
  let node = root;
  for (let v = 1; v < k; v++) {
    node.right = new Node(-v);
    node.left = new Node(v);
    node = node.left;
  }
  return root;
}

const show = (levels) => levels.map((l) => l.join(" ")).join(" | ");

function same(a, b) {
  if (a === null || b === null) return a === b;
  return a.val === b.val && same(a.left, b.left)
    && same(a.right, b.right);
}

function mirror(n) {
  if (n === null) return null;
  return new Node(n.val, mirror(n.right), mirror(n.left));
}

function makeSymmetric(size) {
  const left = randomTree(size);
  return new Node(0, left, mirror(left));
}

function symmetric(root) {
  const stack = root ? [[root.left, root.right]] : [];
  let pairs = 0;
  while (stack.length) {
    const [a, b] = stack.pop();
    pairs++;
    if (a === null && b === null) continue;
    if (a === null || b === null || a.val !== b.val) return [false, pairs];
    stack.push([a.left, b.right]);
    stack.push([a.right, b.left]);
  }
  return [true, pairs];
}

function symmetricSlow(root) {
  return root === null || same(root.left, mirror(root.right));
}

const py = (b) => (b ? "True" : "False");
const show2 = ([ok, n]) => `(${py(ok)}, ${n})`;
console.log(show2(symmetric(build([1, 2, 2, 3, 4, 4, 3]))),
            show2(symmetric(build([1, 2, 2, null, 3, null, 3]))));
let wrong = 0, yes = 0;
for (let k = 0; k < 300; k++) {
  const kind = Math.floor(rnd(1000) / 334);
  const size = 1 + rnd(8);
  const t = kind === 0 ? randomTree(size) : makeSymmetric(size);
  if (kind === 2) t.right.val += 1;
  yes += symmetric(t)[0] ? 1 : 0;
  wrong += symmetric(t)[0] !== symmetricSlow(t) ? 1 : 0;
}
console.log(300, "trees,", yes, "symmetric,", wrong, "wrong");
const big = makeSymmetric(1500);
console.log(show2(symmetric(big)));
```

```text
(True, 7) (False, 2)
300 trees, 120 symmetric, 0 wrong
(True, 1223)
```

````

The first line gives `True` after 7 pairs and `False` after 2 (the first pair of the second tree already has a missing child on one side). Checked against the mirror copy for 300 random trees, 120 of them symmetric: **0 wrong**. A big symmetric tree is checked in 1,223 pairs, one for each node of one side and each missing child.

## Trees From Two Traversals: a root and a split

[From Inorder and Preorder](/practice/code/binary-tree-from-inorder-and-preorder/) and [From Inorder and Postorder](/practice/code/binary-tree-from-inorder-and-postorder/): build the tree from two of its traversals, with distinct values. One traversal alone is not enough (many trees have the same preorder), but with the inorder list it is.

### By hand

Build the tree with the preorder `1 2 4 5 3 6` and the inorder `4 2 5 1 3 6`.

<details>
<summary>Answer</summary>

The first value of the preorder, **1**, is the root. In the inorder list the 1 is at position 3, so `4 2 5` is the left side and `3 6` is the right side. The preorder of the left side is the next three values, `2 4 5`: its root is 2, and the inorder `4 2 5` puts 4 on the left and 5 on the right. The right side has the preorder `3 6` and the inorder `3 6`: the root is 3 and 6 is its right child. The tree is `1` with the children `2` (with `4` and `5`) and `3` (with the right child `6`).

</details>

### Step 1: look for the root every time

The preorder says which value is the root; the inorder says where to cut. Find the root in the inorder list, cut both lists in two, and build the left and the right side the same way. `scans` counts the positions looked at while searching. (The programs number the nodes 0 to 5 in level order, so the lecture tree appears with every value one less.)

````carousel

```python
from collections import deque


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


def caterpillar(k):
    root = node = Node(0)
    for v in range(1, k):
        node.right = Node(-v)
        node.left = Node(v)
        node = node.left
    return root


def show(levels):
    return " | ".join(" ".join(map(str, level)) for level in levels)


def same(a, b):
    if a is None or b is None:
        return a is b
    return (a.val == b.val and same(a.left, b.left)
            and same(a.right, b.right))


def relabel(root):
    queue, k = deque([root]), 0
    while queue:
        node = queue.popleft()
        node.val, k = k, k + 1
        for kid in (node.left, node.right):
            if kid:
                queue.append(kid)
    return root


def pre(n):
    return [] if n is None else [n.val] + pre(n.left) + pre(n.right)


def ino(n):
    return [] if n is None else ino(n.left) + [n.val] + ino(n.right)


def post(n):
    return [] if n is None else post(n.left) + post(n.right) + [n.val]


scans = 0


def build_slow(pre_list, ino_list):
    global scans
    if not pre_list:
        return None
    k = ino_list.index(pre_list[0])
    scans += k + 1
    return Node(pre_list[0],
                build_slow(pre_list[1:k + 1], ino_list[:k]),
                build_slow(pre_list[k + 1:], ino_list[k + 1:]))


t = relabel(build([1, 1, 1, 1, 1, None, 1]))
print(*pre(t))
print(*ino(t))
r = build_slow(pre(t), ino(t))
print(*post(r), same(r, t))
print("scans:", scans)
scans = 0
path = relabel(chain(500, "left"))
print(same(build_slow(pre(path), ino(path)), path), "scans:", scans)
```

```text
0 1 3 4 2 5
3 1 4 0 2 5
3 4 1 5 2 0 True
scans: 10
True scans: 125250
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

function caterpillar(k) {
  const root = new Node(0);
  let node = root;
  for (let v = 1; v < k; v++) {
    node.right = new Node(-v);
    node.left = new Node(v);
    node = node.left;
  }
  return root;
}

const show = (levels) => levels.map((l) => l.join(" ")).join(" | ");

function same(a, b) {
  if (a === null || b === null) return a === b;
  return a.val === b.val && same(a.left, b.left)
    && same(a.right, b.right);
}

function relabel(root) {
  const queue = [root];
  let head = 0, k = 0;
  while (head < queue.length) {
    const node = queue[head++];
    node.val = k++;
    for (const kid of [node.left, node.right]) if (kid) queue.push(kid);
  }
  return root;
}

function pre(n) {
  if (n === null) return [];
  return [n.val, ...pre(n.left), ...pre(n.right)];
}

function ino(n) {
  if (n === null) return [];
  return [...ino(n.left), n.val, ...ino(n.right)];
}

function post(n) {
  if (n === null) return [];
  return [...post(n.left), ...post(n.right), n.val];
}

let scans = 0;

function buildSlow(preList, inoList) {
  if (!preList.length) return null;
  const k = inoList.indexOf(preList[0]);
  scans += k + 1;
  return new Node(preList[0],
    buildSlow(preList.slice(1, k + 1), inoList.slice(0, k)),
    buildSlow(preList.slice(k + 1), inoList.slice(k + 1)));
}

const py = (b) => (b ? "True" : "False");
let t = relabel(build([1, 1, 1, 1, 1, null, 1]));
console.log(...pre(t));
console.log(...ino(t));
const r = buildSlow(pre(t), ino(t));
console.log(...post(r), py(same(r, t)));
console.log("scans:", scans);
scans = 0;
const path = relabel(chain(500, "left"));
const again = buildSlow(pre(path), ino(path));
console.log(py(same(again, path)), "scans:", scans);
```

```text
0 1 3 4 2 5
3 1 4 0 2 5
3 4 1 5 2 0 True
scans: 10
True scans: 125250
```

````

The preorder, the inorder and the postorder of the rebuilt tree are those of the original, and it is the same tree (`True`), after 10 positions scanned. For a path of 500 nodes the root is always at the end of the list, so the search goes through the whole list each time: **125,250 scans**, and the cutting copies the lists too.

### Step 2: a table of positions, and one counter

Make a **dictionary from value to position** in the inorder list, so that finding the root is O(1). Walk down the **preorder list with one counter**: the next value is always the root of the next subtree, because preorder is node, left side, right side. Each call builds the tree of the inorder range `lo..hi`: take the next preorder value as the root, find its position `k`, build the **left side first** from `lo..k-1`, then the right side from `k+1..hi`. No slices, no search.

````carousel

```python
from collections import deque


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


def caterpillar(k):
    root = node = Node(0)
    for v in range(1, k):
        node.right = Node(-v)
        node.left = Node(v)
        node = node.left
    return root


def show(levels):
    return " | ".join(" ".join(map(str, level)) for level in levels)


def same(a, b):
    if a is None or b is None:
        return a is b
    return (a.val == b.val and same(a.left, b.left)
            and same(a.right, b.right))


def relabel(root):
    queue, k = deque([root]), 0
    while queue:
        node = queue.popleft()
        node.val, k = k, k + 1
        for kid in (node.left, node.right):
            if kid:
                queue.append(kid)
    return root


def pre(n):
    return [] if n is None else [n.val] + pre(n.left) + pre(n.right)


def ino(n):
    return [] if n is None else ino(n.left) + [n.val] + ino(n.right)


def post(n):
    return [] if n is None else post(n.left) + post(n.right) + [n.val]


def build_fast(pre_list, ino_list):
    where = {v: i for i, v in enumerate(ino_list)}
    pos = 0

    def go(lo, hi):
        nonlocal pos
        if lo > hi:
            return None
        node = Node(pre_list[pos])
        pos += 1
        k = where[node.val]
        node.left = go(lo, k - 1)
        node.right = go(k + 1, hi)
        return node

    return go(0, len(ino_list) - 1)


t = relabel(build([1, 1, 1, 1, 1, None, 1]))
r = build_fast(pre(t), ino(t))
print(*post(r), same(r, t))
wrong = 0
for _ in range(300):
    t = relabel(random_tree(1 + rnd(12)))
    wrong += not same(build_fast(pre(t), ino(t)), t)
print(300, "trees,", wrong, "wrong")
path = relabel(chain(500, "left"))
print(same(build_fast(pre(path), ino(path)), path))
```

```text
3 4 1 5 2 0 True
300 trees, 0 wrong
True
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

function caterpillar(k) {
  const root = new Node(0);
  let node = root;
  for (let v = 1; v < k; v++) {
    node.right = new Node(-v);
    node.left = new Node(v);
    node = node.left;
  }
  return root;
}

const show = (levels) => levels.map((l) => l.join(" ")).join(" | ");

function same(a, b) {
  if (a === null || b === null) return a === b;
  return a.val === b.val && same(a.left, b.left)
    && same(a.right, b.right);
}

function relabel(root) {
  const queue = [root];
  let head = 0, k = 0;
  while (head < queue.length) {
    const node = queue[head++];
    node.val = k++;
    for (const kid of [node.left, node.right]) if (kid) queue.push(kid);
  }
  return root;
}

function pre(n) {
  if (n === null) return [];
  return [n.val, ...pre(n.left), ...pre(n.right)];
}

function ino(n) {
  if (n === null) return [];
  return [...ino(n.left), n.val, ...ino(n.right)];
}

function post(n) {
  if (n === null) return [];
  return [...post(n.left), ...post(n.right), n.val];
}

function buildFast(preList, inoList) {
  const where = new Map(inoList.map((v, i) => [v, i]));
  let pos = 0;
  function go(lo, hi) {
    if (lo > hi) return null;
    const node = new Node(preList[pos++]);
    const k = where.get(node.val);
    node.left = go(lo, k - 1);
    node.right = go(k + 1, hi);
    return node;
  }
  return go(0, inoList.length - 1);
}

const py = (b) => (b ? "True" : "False");
let t = relabel(build([1, 1, 1, 1, 1, null, 1]));
const r = buildFast(pre(t), ino(t));
console.log(...post(r), py(same(r, t)));
let wrong = 0;
for (let k = 0; k < 300; k++) {
  t = relabel(randomTree(1 + rnd(12)));
  wrong += same(buildFast(pre(t), ino(t)), t) ? 0 : 1;
}
console.log(300, "trees,", wrong, "wrong");
const path = relabel(chain(500, "left"));
console.log(py(same(buildFast(pre(path), ino(path)), path)));
```

```text
3 4 1 5 2 0 True
300 trees, 0 wrong
True
```

````

The rebuilt tree is the same as the original. Checked against the original for 300 random trees: **0 wrong**; a path of 500 nodes is rebuilt too. The order of the two recursive calls matters: the preorder counter moves on as each side is built, so the **left side must come first**.

### Step 3: from the postorder

With the postorder the root is the **last** value, and read from the end the list is node, **right side**, left side. So walk down it **from the end**, and build the **right side first**.

````carousel

```python
from collections import deque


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


def caterpillar(k):
    root = node = Node(0)
    for v in range(1, k):
        node.right = Node(-v)
        node.left = Node(v)
        node = node.left
    return root


def show(levels):
    return " | ".join(" ".join(map(str, level)) for level in levels)


def same(a, b):
    if a is None or b is None:
        return a is b
    return (a.val == b.val and same(a.left, b.left)
            and same(a.right, b.right))


def relabel(root):
    queue, k = deque([root]), 0
    while queue:
        node = queue.popleft()
        node.val, k = k, k + 1
        for kid in (node.left, node.right):
            if kid:
                queue.append(kid)
    return root


def pre(n):
    return [] if n is None else [n.val] + pre(n.left) + pre(n.right)


def ino(n):
    return [] if n is None else ino(n.left) + [n.val] + ino(n.right)


def post(n):
    return [] if n is None else post(n.left) + post(n.right) + [n.val]


def build_post(ino_list, post_list):
    where = {v: i for i, v in enumerate(ino_list)}
    pos = len(post_list) - 1

    def go(lo, hi):
        nonlocal pos
        if lo > hi:
            return None
        node = Node(post_list[pos])
        pos -= 1
        k = where[node.val]
        node.right = go(k + 1, hi)
        node.left = go(lo, k - 1)
        return node

    return go(0, len(ino_list) - 1)


t = relabel(build([1, 1, 1, 1, 1, None, 1]))
r = build_post(ino(t), post(t))
print(*pre(r), same(r, t))
wrong = 0
for _ in range(300):
    t = relabel(random_tree(1 + rnd(12)))
    wrong += not same(build_post(ino(t), post(t)), t)
print(300, "trees,", wrong, "wrong")
path = relabel(chain(500, "right"))
print(same(build_post(ino(path), post(path)), path))
```

```text
0 1 3 4 2 5 True
300 trees, 0 wrong
True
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

function caterpillar(k) {
  const root = new Node(0);
  let node = root;
  for (let v = 1; v < k; v++) {
    node.right = new Node(-v);
    node.left = new Node(v);
    node = node.left;
  }
  return root;
}

const show = (levels) => levels.map((l) => l.join(" ")).join(" | ");

function same(a, b) {
  if (a === null || b === null) return a === b;
  return a.val === b.val && same(a.left, b.left)
    && same(a.right, b.right);
}

function relabel(root) {
  const queue = [root];
  let head = 0, k = 0;
  while (head < queue.length) {
    const node = queue[head++];
    node.val = k++;
    for (const kid of [node.left, node.right]) if (kid) queue.push(kid);
  }
  return root;
}

function pre(n) {
  if (n === null) return [];
  return [n.val, ...pre(n.left), ...pre(n.right)];
}

function ino(n) {
  if (n === null) return [];
  return [...ino(n.left), n.val, ...ino(n.right)];
}

function post(n) {
  if (n === null) return [];
  return [...post(n.left), ...post(n.right), n.val];
}

function buildPost(inoList, postList) {
  const where = new Map(inoList.map((v, i) => [v, i]));
  let pos = postList.length - 1;
  function go(lo, hi) {
    if (lo > hi) return null;
    const node = new Node(postList[pos--]);
    const k = where.get(node.val);
    node.right = go(k + 1, hi);
    node.left = go(lo, k - 1);
    return node;
  }
  return go(0, inoList.length - 1);
}

const py = (b) => (b ? "True" : "False");
let t = relabel(build([1, 1, 1, 1, 1, null, 1]));
const r = buildPost(ino(t), post(t));
console.log(...pre(r), py(same(r, t)));
let wrong = 0;
for (let k = 0; k < 300; k++) {
  t = relabel(randomTree(1 + rnd(12)));
  wrong += same(buildPost(ino(t), post(t)), t) ? 0 : 1;
}
console.log(300, "trees,", wrong, "wrong");
const path = relabel(chain(500, "right"));
console.log(py(same(buildPost(ino(path), post(path)), path)));
```

```text
0 1 3 4 2 5 True
300 trees, 0 wrong
True
```

````

The preorder of the rebuilt tree is that of the original, and the tree is the same. Checked for 300 random trees: **0 wrong**. The two builds are one function with the end of the list, and the two calls, turned round.

## What you already know

- **Invert the Binary Tree:** swap the left and right child of every node, a mirror image. [Solve it](/practice/code/invert-binary-tree/).
- **Binary Tree Level Order Traversal:** the levels with a queue, taught above. [Solve it](/practice/code/binary-tree-level-order-traversal/).
- **The three depth-first orders:** the stack versions of Trees 1, which this lecture uses for the traversals that the builds take as input. [Trees 1](../14-trees-1/README.md).

## The day's problems

- **Level Order:** the queue, one level at a time; on the site already. [Solve it](/practice/code/binary-tree-level-order-traversal/).
- **Reverse Level Order:** the same levels, turned round; new today. [Solve it](/practice/code/reverse-level-order/).
- **ZigZag Level Order:** a flag per level; new today. [Solve it](/practice/code/zigzag-level-order-traversal/).
- **Left View** and **Right View:** the first and the last node of each level; new today. [Left](/practice/code/left-view-of-binary-tree/), [Right](/practice/code/right-view-of-binary-tree/).
- **Vertical Order:** a column number in the queue; new today. [Solve it](/practice/code/vertical-order-traversal/).
- **Sum Binary Tree or Not** and **Balanced Binary Tree:** return the sum or the height up; new today. [Sum tree](/practice/code/sum-binary-tree-or-not/), [Balanced](/practice/code/balanced-binary-tree/).
- **Symmetric Binary Tree:** a stack of pairs; new today. [Solve it](/practice/code/symmetric-binary-tree/).
- **The two builds:** a root, a split, and a table of positions; new today. [From preorder](/practice/code/binary-tree-from-inorder-and-preorder/), [from postorder](/practice/code/binary-tree-from-inorder-and-postorder/).
- **Invert the Binary Tree:** on the site already. [Solve it](/practice/code/invert-binary-tree/).

## Which tool?

| The problem says | Use | It costs |
|---|---|---|
| level by level, the nodes of one depth together | a queue; take `len(queue)` nodes per round | O(n) |
| the levels from the bottom, or zigzag | the same levels, turned round or flipped by a flag | O(n) |
| the nodes seen from a side | the first or the last node of each level | O(n) |
| the nodes by column | the column goes in the queue beside the node | O(n) |
| a check that needs both sides first | postorder: return the height or the sum up, with a marker for failure | O(n) |
| a mirror or two-tree comparison | a stack of pairs of nodes | O(n) |
| a tree from two traversals | the root from one list, the split from the inorder table | O(n) |
| the answer is a list of lists of unknown depth | a queue, not recursion | O(n) |

## A recipe

1. **Say what comes out together**: a level, a column, a pair of mirror nodes, a subtree.
2. **Pick the container**: a queue for levels and columns, a stack for pairs and for the depth-first orders.
3. **Read the size of a level once**, before the round, and take that many.
4. **Decide what a node hands up** to its parent, and what means "wrong below" (-1 for a height, `None` for a sum).
5. **Decide the order of two recursive calls** by the order of the list that is being consumed.
6. **Check the empty tree, a path to each side, and a tree whose answer is on the other side.**
7. **Check against the slow way** on many small random trees.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| The size of a level | `for _ in range(len(queue))`, read once | testing `len(queue)` while it is growing |
| Reverse level order | reverse the list of levels | reversing the values inside each level |
| Zigzag | flip a flag per level | flipping it per node |
| Left and right view | the first or last node of each level | following only `left` or `right` pointers |
| Vertical order | a queue (level order inside a column) | a depth-first walk, which mixes the rows |
| Balanced | check every node, return -1 for failure | comparing only the two heights at the root |
| A failure value | -1 for a height, `None` for a sum | 0, which is a real height and a real sum |
| Sum tree | the sum of the whole subtree of each side | the values of the two children |
| Symmetric | push `(a.left, b.right)` and `(a.right, b.left)` | `(a.left, b.left)`, which checks equality |
| A missing child | both missing is fine, one missing is not | skipping a pair with a `None` |
| The builds | the left side first from a preorder, the right side first from a postorder | building the sides in the wrong order |
| The builds | a dictionary of positions and index ranges | searching and slicing the lists each time |

## Cheat sheet

| When you see | Think |
|---|---|
| "level by level" | a queue; `len(queue)` is the level |
| "bottom up", "reverse" | reverse the list of levels |
| "zigzag", "spiral" | flip a flag per level |
| "left view", "right view" | first or last of each level |
| "vertical", "column" | a column number in the queue |
| "balanced", "sum tree", "for every node" | return a value up, with a marker for failure |
| "symmetric", "mirror" | a stack of pairs: outer with outer, inner with inner |
| "build a tree from traversals" | root from one list, split from the inorder table |

```mermaid
flowchart TD
  Q["A question about a tree"] --> W{"What is asked?"}
  W -->|"the nodes by level,<br>column or side"| QU["A queue, one level<br>per round"]
  W -->|"a property of every node"| PO["Postorder: return the height<br>or the sum up, -1 for wrong"]
  W -->|"mirror of itself"| PA["A stack of pairs:<br>outer with outer, inner with inner"]
  W -->|"build from two lists"| BU["Root from one list,<br>split from the inorder table"]
  QU --> C{"What changes at the end<br>of a level?"}
  C -->|"nothing"| L["Level order"]
  C -->|"list turned round"| R["Reverse or zigzag"]
  C -->|"first or last kept"| V["Left or right view"]
  C -->|"column number kept"| VE["Vertical order"]
  L --> D["Check the empty tree<br>and a path to each side"]
  R --> D
  V --> D
  VE --> D
  PO --> D
  PA --> D
  BU --> D
```

## Real-world examples

- **Reading a page, or a folder, layer by layer.** A crawler that visits all the pages one link away before the pages two links away is a queue walk. So is a file browser that shows a folder's children before its grandchildren.
- **Organisation charts and reporting lines.** "Everyone one level below the director, then two levels" is the level order; "the most senior person on each level of the right-hand side" is a view.
- **Maps and layouts.** Vertical order is how a layout engine groups boxes into columns, and a skyline seen from the side is a view.
- **Validating a structure.** A balance check is what a self-balancing search tree (an AVL tree, a red-black tree) must keep true after every insert, and a checksum tree, as in a file-sync tool, returns a value from the leaves up and compares it with the parent's.
- **Saving and loading a tree.** Two traversals are enough to rebuild a tree, which is how a tree is stored in a flat file and read back without extra marks for the missing children.

## Practice

### 1. Levels by hand

Take the tree `1`, with the children `2` and `3`, where `3` has the children `4` and `5`. What are its levels, zigzag, left view and right view?

<details>
<summary>Answer</summary>

Levels **1 | 2 3 | 4 5**. Zigzag **1 | 3 2 | 4 5**. Left view **1 2 4**. Right view **1 3 5**.

</details>

### 2. The queue

Run the queue walk on the tree of problem 1 and write the queue at the start of each level.

<details>
<summary>Answer</summary>

Level 1: the queue is `1` (size 1). Taking it off puts `2 3` behind. Level 2: the queue is `2 3` (size 2); taking them off puts `4 5` behind (the 2 has no children). Level 3: the queue is `4 5` (size 2); they have no children, so the queue is empty and the walk stops.

</details>

### 3. Columns

What are the columns of the nodes in problem 1, and what is its vertical order?

<details>
<summary>Answer</summary>

1 is in column 0, 2 in -1, 3 in 1, 4 in 0 (the left child of the 3, which is in column 1) and 5 in 2. The vertical order is **2 | 1 4 | 3 | 5**: the 1 is above the 4 in column 0.

</details>

### 4. Balanced?

Is the tree of problem 1 balanced? Give the heights of the two sides of each node.

<details>
<summary>Answer</summary>

Yes. At the 1 the left side (just the 2) has height 1 and the right side (the 3 with two children) has height 2: a difference of 1. At the 3 the two sides both have height 1. The leaves have two empty sides. Every difference is at most 1.

</details>

### 5. Symmetric?

Is `1` with the children `2` and `2`, where the left 2 has only a left child `3` and the right 2 has only a right child `3`, symmetric?

<details>
<summary>Answer</summary>

**Yes**: the left child of the left 2 (the 3) is the mirror of the right child of the right 2 (the other 3). The pair to compare is `(a.left, b.right)`, and the other pair `(a.right, b.left)` is a pair of missing nodes, which is fine. With `(a.left, b.left)` the answer would be wrong.

</details>

### 6. Build it

Build the tree with the inorder `2 1 3` and the postorder `2 3 1`. What is the root, and which side is built first?

<details>
<summary>Answer</summary>

The last value of the postorder, **1**, is the root. In the inorder list the 1 is in the middle, so `2` is on the left and `3` on the right. Reading the postorder from the end, the next value is **3**, which belongs to the **right** side: the right side is built first, then the left side gets the 2.

</details>

### 7. A marker

Why does the balance check return -1 for "not balanced" and not 0?

<details>
<summary>Answer</summary>

An empty subtree has height **0**, so 0 is a real answer and the parent could not tell a missing child from a failure. -1 is never a real height. For the sum tree, **0** is a real sum (an empty tree, or values that cancel) and a negative number is a real sum too, so the marker there is `None`.

</details>

### 8. Find the bug

A solution of Symmetric Binary Tree pushes `(a.left, b.left)` and `(a.right, b.right)`. On which tree does it say `True` and it should say `False`, and on which does it say `False` and it should say `True`?

<details>
<summary>Answer</summary>

It checks whether the two sides are **equal**, not mirrors. For `[1, 2, 2, 3, None, 3, None]` (both 2s have a left child 3) it says `True`, and the tree is not symmetric. For `[1, 2, 2, 3, None, None, 3]` it says `False` and the tree is symmetric.

</details>

## Project: a tree lab

1. Write level order with a queue, and write it again with **two lists** (the current level and the next) and no queue. Say which you prefer.
2. Write the **bottom-up level order** with a stack of levels, and **zigzag** with two stacks, as in the lecture.
3. Write the **largest value of each level** and the **number of nodes at each depth** with the same walk.
4. Write **Vertical Order** with a sort in place of the queue order (by column, then depth, then position) and say what it costs.
5. Write **Balanced** and **Sum Tree** with an explicit stack and no recursion, with a dictionary of results.
6. Write Symmetric with a **queue** of pairs instead of a stack, and say whether it changes the answer.
7. A challenge: write **Maximum Width of a Binary Tree** (the widest level, counting the missing nodes between the ends) by numbering the nodes as in a heap.
8. A challenge: build a tree from the **preorder and postorder** lists of a full binary tree (every node has 0 or 2 children), and say why it is not possible when a node can have one child.

## Interview questions

> [!interview] "Print a binary tree level by level."
> Put the root in a queue. While the queue is not empty, read its size, take off that many nodes (they are one level), and put their children at the back. O(n) time and O(width) memory. Read the size once, before the round.

> [!interview] "Give the right side view of a binary tree."
> The same walk: at the start of each level the last node of the queue is the one you see from the right. It can be a node of the left subtree, so do not follow only `right` pointers.

> [!interview] "Check that a binary tree is balanced."
> Return the height from each node, and -1 if the node or anything below it is not balanced. At a node with the answers `a` and `b` of its sides: if either is -1, or they differ by more than 1, return -1; otherwise return `1 + max(a, b)`. One visit to each node, not a new height walk at every node.

> [!interview] "Check that a binary tree is symmetric."
> Walk the left and the right side together with a stack of pairs: start with the two children of the root; both missing is fine, one missing or different values is not; push `(a.left, b.right)` and `(a.right, b.left)`. No copy of the tree is needed.

> [!interview] "Build a binary tree from its preorder and inorder traversals."
> The first preorder value is the root. Its position in the inorder list splits the left and the right side. Keep a dictionary from value to inorder position, walk down the preorder list with one counter, and build the left side before the right side. For the postorder the root is the last value, and the right side is built first. O(n).

## Quiz

1. In the queue walk, why do you read `len(queue)` once, at the start of a level, and take that many nodes?
   - A) The queue is a fixed size
   - B) At the start of a level the queue holds exactly that level; the children added meanwhile belong to the next
   - C) It makes the walk faster than O(n)
   - D) It sorts the level
2. How do you turn the level order into the reverse level order?
   - A) Reverse the values inside each level
   - B) Reverse the list of levels, and keep each level left to right
   - C) Use a stack for the walk
   - D) Start from the leaves
3. For the right view of a tree, which node of each level do you keep?
   - A) The first
   - B) The one with the largest value
   - C) The last, wherever it is in the tree
   - D) The right child of the root only
4. In Vertical Order, what is the column of a left child?
   - A) The column of its parent
   - B) The column of its parent minus 1
   - C) The column of its parent plus 1
   - D) Its depth
5. Why does Vertical Order use a queue and not a depth-first walk?
   - A) A queue is shorter
   - B) A queue gives the nodes level by level, so each column comes out top to bottom
   - C) A depth-first walk does not know the column
   - D) It does not matter
6. What does the balance check return for an unbalanced subtree, and why not 0?
   - A) -1, because 0 is the real height of an empty subtree
   - B) 0, because it is the smallest height
   - C) `None`, because a height can be negative
   - D) The larger height, so that the parent can compare
7. In the symmetric check, which pairs are pushed for the pair `(a, b)`?
   - A) `(a.left, b.left)` and `(a.right, b.right)`
   - B) `(a.left, b.right)` and `(a.right, b.left)`
   - C) `(a, b.left)` and `(a, b.right)`
   - D) Only `(a.left, b.right)`
8. When a tree is built from the preorder and the inorder lists, which side is built first, and why?
   - A) The right side, because the inorder list is read from the end
   - B) Either side, they are independent
   - C) The left side, because the preorder list is node, left side, right side and the counter moves on as each side is built
   - D) The side with fewer nodes

<details>
<summary>Show Answer Key</summary>

1. **B**: the queue then holds exactly one level.
2. **B**: reverse the list of levels, not the values inside them.
3. **C**: the last node of the level, which can be in the left subtree.
4. **B**: one column to the left.
5. **B**: the queue order is top to bottom inside a column.
6. **A**: 0 is a real height; -1 never is.
7. **B**: outer with outer, inner with inner.
8. **C**: the preorder consumes the left side first.

</details>

For more practice, take the full quiz set [Trees 2: levels, views, columns, balance, symmetry and building a tree](/practice/quiz/trees-2-levels-views-columns-balance-symmetry-and-building-a-tree/) (16 questions).

## Glossary

- **Level:** all the nodes at the same depth.
- **Queue:** items taken out in the order they were put in (first in, first out).
- **Breadth-first:** visiting a tree level by level, nearest nodes first.
- **View (left or right):** the first or the last node of each level.
- **Column:** the horizontal position of a node: the root is 0, a left child is one less, a right child one more.
- **Height-balanced:** at every node the heights of the two sides differ by at most 1.
- **Sum tree:** a tree where every non-leaf value is the sum of all the values in its two subtrees.
- **Mirror image:** the tree with the left and the right child swapped at every node.
- **Symmetric:** equal to its own mirror image.
- **Marker value:** a value that cannot be a real answer (-1 for a height, `None` for a sum), used to pass "wrong below" up.

## Practice problems for this lecture

The problem map sets 12 coding problems for this lecture's day. Ten are new and two are on the site already:

| Problem | Level | |
|---|---|---|
| Level Order (on the site already): the queue, one level at a time | Beginner | [Solve it now](/practice/code/binary-tree-level-order-traversal/) |
| Reverse Level Order: the levels turned round | Beginner | [Solve it now](/practice/code/reverse-level-order/) |
| ZigZag Level Order: a flag per level | Intermediate | [Solve it now](/practice/code/zigzag-level-order-traversal/) |
| Left View of Binary Tree: the first node of each level | Beginner | [Solve it now](/practice/code/left-view-of-binary-tree/) |
| Right View of Binary Tree: the last node of each level | Beginner | [Solve it now](/practice/code/right-view-of-binary-tree/) |
| Vertical Order Traversal: a column in the queue | Intermediate | [Solve it now](/practice/code/vertical-order-traversal/) |
| Sum Binary Tree or Not: return the sum up | Intermediate | [Solve it now](/practice/code/sum-binary-tree-or-not/) |
| Symmetric Binary Tree: a stack of pairs | Intermediate | [Solve it now](/practice/code/symmetric-binary-tree/) |
| Balanced Binary Tree: return the height up | Intermediate | [Solve it now](/practice/code/balanced-binary-tree/) |
| Binary Tree From Inorder And Preorder: a root and a split | Advanced | [Solve it now](/practice/code/binary-tree-from-inorder-and-preorder/) |
| Binary Tree From Inorder And Postorder: the right side first | Advanced | [Solve it now](/practice/code/binary-tree-from-inorder-and-postorder/) |
| Invert the Binary Tree (on the site already) | Beginner | [Solve it now](/practice/code/invert-binary-tree/) |

The tests check the answers, not the method; the level problems have paths of 3,000 nodes, too deep for a recursion in Python. Write the slow way first and check the fast one against it on small trees. For a practice quiz, take [Trees 2: levels, views, columns, balance, symmetry and building a tree](/practice/quiz/trees-2-levels-views-columns-balance-symmetry-and-building-a-tree/) (16 questions).

## Go deeper on the site

- [Trees 1](../14-trees-1/README.md): the tree, and the three depth-first orders with a stack
- [Stacks 2](../13-stacks-2/README.md): the monotonic stack, the other place where an answer is read at the moment of a pop
- [Hashing 1](../05-hashing-1/README.md): the dictionary used here for columns and for positions
- The [problem map](/practice/problem-map/#lecture-59): this lecture's place in the program

## Further reading & sources

- [Breadth-first search](https://en.wikipedia.org/wiki/Breadth-first_search) (Wikipedia) - visiting a graph or a tree level by level with a queue.
- [Tree traversal](https://en.wikipedia.org/wiki/Tree_traversal) (Wikipedia) - level order beside the depth-first orders, and rebuilding a tree from two of them.
- [Queue (abstract data type)](https://en.wikipedia.org/wiki/Queue_(abstract_data_type)) (Wikipedia) - first in, first out.
- [Self-balancing binary search tree](https://en.wikipedia.org/wiki/Self-balancing_binary_search_tree) (Wikipedia) - trees that keep themselves height-balanced.
