# SDE Program, track 05, lecture 58 (Trees 1). The problem map sets seven coding problems for this lecture's day (Day 59): Nodes Count, Nodes Sum, Tree Height, Nodes Max and the Postorder, Inorder and Preorder
# traversals (the map says "iteratively" for the three traversals). All seven are new. The map gives a one-line description and not a statement, so ours are our own: each function takes the root of a binary tree
# (TreeNode is given), the height counts EDGES (a single node has height 0 and the empty tree -1), and the large tests are chains of 3,000 nodes, which is deeper than a recursive solution can go in Python,
# so every solution here is iterative, with its own stack. Every answer is checked against a recursive reference on small random trees.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-05-14-trees-1.py
LECTURE = 'sde-program/05-advanced-dsa-2/14-trees-1/README.md'

NODE = r'''class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


'''

HELPERS = r'''from collections import deque
def tree(values):
    """Build a tree from values listed level by level, None for a missing child: [3, 9, 20, None, None, 15, 7]."""
    if not values or values[0] is None:
        return None
    root = TreeNode(values[0])
    queue = deque([root])
    position = 1
    while queue and position < len(values):
        node = queue.popleft()
        for side in ("left", "right"):
            if position < len(values) and values[position] is not None:
                child = TreeNode(values[position])
                setattr(node, side, child)
                queue.append(child)
            position += 1
    return root
def chain(length, side):
    """A tree that is a single path of `length` nodes, values 0, 1, 2, ..., always going to `side`."""
    root = node = TreeNode(0)
    for value in range(1, length):
        child = TreeNode(value)
        setattr(node, side, child)
        node = child
    return root
def perfect(levels):
    """A full tree with that many levels (2**levels - 1 nodes): the root is 1, every other value 0."""
    root = TreeNode(1)
    level = [root]
    for _ in range(levels - 1):
        below = []
        for node in level:
            node.left, node.right = TreeNode(0), TreeNode(0)
            below += [node.left, node.right]
        level = below
    return root
x = 11
def rnd(n):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % n
def random_tree(size):
    root = TreeNode(rnd(41) - 20)
    nodes = [root]
    for _ in range(size - 1):
        parent = nodes[rnd(len(nodes))]
        side = "left" if rnd(2) else "right"
        if getattr(parent, side) is None:
            setattr(parent, side, TreeNode(rnd(41) - 20))
            nodes.append(getattr(parent, side))
    return root
def ref_pre(n):
    return [] if n is None else [n.val] + ref_pre(n.left) + ref_pre(n.right)
def ref_in(n):
    return [] if n is None else ref_in(n.left) + [n.val] + ref_in(n.right)
def ref_post(n):
    return [] if n is None else ref_post(n.left) + ref_post(n.right) + [n.val]
def ref_height(n):
    return -1 if n is None else 1 + max(ref_height(n.left), ref_height(n.right))
'''

PROBLEMS = [
P(
    slug='nodes-count', title='Nodes Count', topic='linked-lists-and-trees', difficulty='beginner', module=LECTURE,
    description='Count the nodes of a binary tree without recursion: a stack of the nodes that are not counted yet, so a path of 3,000 nodes is no problem.',
    related=[
        {'slug': 'maximum-depth-of-binary-tree', 'why': 'The same walk over every node, asking for the longest path instead of the number of nodes.'},
        {'slug': 'nodes-sum', 'why': 'The same visit, adding the values instead of counting.'},
        {'slug': 'tree-height', 'why': 'The same visit with a depth that goes with each node.'},
    ],
    statement=r'''Write `count_nodes(root)`, which returns the number of nodes of a binary tree. `TreeNode` is given: each node has a `val`, a `left` and a `right` (`None` when there is no child).

- An empty tree (`root` is `None`) has `0` nodes.
- The large tests are **paths of 3,000 nodes**, going all to the left or all to the right. Python's recursion stops long before that, so keep your **own stack** of the nodes that are still to be visited.

**Examples**

```python
#     1
#    / \
#   2   3
#  / \   \
# 4   5   6
root = TreeNode(1, TreeNode(2, TreeNode(4), TreeNode(5)), TreeNode(3, None, TreeNode(6)))
count_nodes(root)         # 6
count_nodes(TreeNode(7))  # 1
count_nodes(None)         # 0
```

In the tests a tree is written level by level, with `None` for a missing child: `[1, 2, 3, 4, 5, None, 6]` is the tree above.''',
    starter=NODE + r'''def count_nodes(root):
    """Return the number of nodes of the tree."""
    ...''',
    tests=HELPERS + r'''assert count_nodes(tree([1, 2, 3, 4, 5, None, 6])) == 6
assert count_nodes(None) == 0
assert count_nodes(TreeNode(7)) == 1
assert count_nodes(tree([1, None, 2])) == 2
assert count_nodes(tree([1, 2, None, 3])) == 3
assert count_nodes(perfect(5)) == 31
for _ in range(300):
    t = random_tree(1 + rnd(12))
    assert count_nodes(t) == len(ref_pre(t))
assert count_nodes(chain(3000, "left")) == 3000, "a path to the left of 3,000 nodes"
assert count_nodes(chain(3000, "right")) == 3000, "a path to the right of 3,000 nodes"
assert count_nodes(perfect(16)) == 65535''',
    solution=NODE + r'''def count_nodes(root):
    count = 0
    stack = [root] if root else []
    while stack:
        node = stack.pop()
        count += 1
        if node.left:
            stack.append(node.left)
        if node.right:
            stack.append(node.right)
    return count''',
    explanation=r'''**The recursive way.** `count(node) = 0` for an empty tree and `1 + count(left) + count(right)` otherwise. It is right, and for a tree of 6 nodes it makes 13 calls (two for every node and one at the start). But it goes as deep as the tree is tall, and a path of 3,000 nodes is deeper than Python allows.

**The observation.** Counting does not need the **order** of the nodes, only that every node is **visited once**. Keep a stack of the nodes that have not been visited: take one off, count it, and put its children on. The stack is the call stack of the recursion, written by hand, and it lives in memory that you control.

**Complexity.** O(n) time. The stack holds at most the nodes that are waiting: for a path it never holds more than 1, and for a full tree about half of the nodes. Mistakes to avoid: pushing a `None` child (and then reading its `left`), and forgetting that the tree can be empty.''',
    hints=[
        r'''Every node has to be visited once. What do you need to remember while you go down one side?''',
        r'''Use a list as a stack: pop a node, count it, push its children that are not `None`.''',
        r'''Start with the root only if it is not `None`.''',
    ],
),
P(
    slug='nodes-sum', title='Nodes Sum', topic='linked-lists-and-trees', difficulty='beginner', module=LECTURE,
    description='Add up the values of a binary tree without recursion: a stack of the nodes that are not added yet, with negative values and paths of 3,000 nodes.',
    related=[
        {'slug': 'nodes-count', 'why': 'The same visit, counting instead of adding.'},
        {'slug': 'nodes-max', 'why': 'The same visit, keeping the largest value instead of the sum.'},
        {'slug': 'path-sum', 'why': 'Sums along a path from the root, found with the same walk.'},
    ],
    statement=r'''Write `sum_nodes(root)`, which returns the **sum of the values** of all the nodes of a binary tree. `TreeNode` is given: each node has a `val`, a `left` and a `right` (`None` when there is no child).

- An empty tree (`root` is `None`) has sum `0`.
- Values can be **negative** or zero.
- The large tests are **paths of 3,000 nodes**, so keep your **own stack** instead of recursion.

**Examples**

```python
#     1
#    / \
#   2   3
#  / \   \
# 4   5   6
sum_nodes(TreeNode(1, TreeNode(2, TreeNode(4), TreeNode(5)), TreeNode(3, None, TreeNode(6))))   # 21
sum_nodes(TreeNode(-4))   # -4
sum_nodes(None)           # 0
```

In the tests a tree is written level by level, with `None` for a missing child.''',
    starter=NODE + r'''def sum_nodes(root):
    """Return the sum of all the values of the tree."""
    ...''',
    tests=HELPERS + r'''assert sum_nodes(tree([1, 2, 3, 4, 5, None, 6])) == 21
assert sum_nodes(None) == 0
assert sum_nodes(TreeNode(-4)) == -4
assert sum_nodes(tree([-5, -2, -9])) == -16
assert sum_nodes(tree([5, -5, 3, None, 4, -3])) == 4
assert sum_nodes(perfect(5)) == 1
for _ in range(300):
    t = random_tree(1 + rnd(12))
    assert sum_nodes(t) == sum(ref_pre(t))
assert sum_nodes(chain(3000, "left")) == 4498500, "a path to the left of 3,000 nodes"
assert sum_nodes(chain(3000, "right")) == 4498500, "a path to the right of 3,000 nodes"
assert sum_nodes(perfect(16)) == 1''',
    solution=NODE + r'''def sum_nodes(root):
    total = 0
    stack = [root] if root else []
    while stack:
        node = stack.pop()
        total += node.val
        if node.left:
            stack.append(node.left)
        if node.right:
            stack.append(node.right)
    return total''',
    explanation=r'''**The recursive way.** `total(node) = 0` for an empty tree and `node.val + total(left) + total(right)` otherwise. It is the same shape as counting, with the value in place of the 1, and it has the same limit: it goes as deep as the tree is tall.

**The observation.** The sum does not depend on the order, so any walk that visits each node once will do. Keep a stack of the nodes still to visit, add the value of each node you take off, and push its children.

**Checking it.** The tests compare with the sum of a recursive walk on 300 small random trees with negative values, and use paths of 3,000 nodes, where the sum is `0 + 1 + ... + 2,999 = 4,498,500`.

**Complexity.** O(n) time. Mistakes to avoid: starting the total at the root's value and then adding it again, and skipping the empty tree. Check `if node.left:` (the node), never the value of the node: a value can be 0.''',
    hints=[
        r'''It is the same walk as counting the nodes. What do you add for each node?''',
        r'''Pop a node, add `node.val`, push its children that are not `None`.''',
        r'''Check `if node.left:` (the node), not the value of the node: a value can be 0.''',
    ],
),
P(
    slug='tree-height', title='Tree Height', topic='linked-lists-and-trees', difficulty='intermediate', module=LECTURE,
    description='Find the height of a binary tree, counted in edges (a single node is 0, the empty tree is -1), by keeping the depth of each node on the stack, for paths of 3,000 nodes.',
    related=[
        {'slug': 'maximum-depth-of-binary-tree', 'why': 'The same longest path, counted in nodes (one more) and with recursion allowed.'},
        {'slug': 'binary-tree-diameter', 'why': 'The longest path anywhere in the tree, built on the heights of the two sides.'},
        {'slug': 'nodes-count', 'why': 'The simplest walk over all the nodes, without a depth.'},
    ],
    statement=r'''Write `tree_height(root)`, which returns the **height** of a binary tree: the number of **edges** on the longest path from the root down to a leaf. `TreeNode` is given: each node has a `val`, a `left` and a `right` (`None` when there is no child).

- A tree with only a root has height `0`, and an **empty tree has height `-1`**. (This counts edges. [Maximum Depth of Binary Tree](/practice/code/maximum-depth-of-binary-tree/) counts nodes, so its answer is one more.)
- The longest path can be on either side, and it can bend left and right as it goes down.
- The large tests are **paths of 3,000 nodes**, so keep your **own stack**, with the depth of each node beside it.

**Examples**

```python
#     3
#    / \
#   9   20
#      /  \
#     15   7
tree_height(TreeNode(3, TreeNode(9), TreeNode(20, TreeNode(15), TreeNode(7))))   # 2
tree_height(TreeNode(1))   # 0
tree_height(None)          # -1
```

In the tests a tree is written level by level, with `None` for a missing child.''',
    starter=NODE + r'''def tree_height(root):
    """Return the number of edges on the longest path from the root down to a leaf (-1 for an empty tree)."""
    ...''',
    tests=HELPERS + r'''assert tree_height(tree([3, 9, 20, None, None, 15, 7])) == 2
assert tree_height(None) == -1
assert tree_height(TreeNode(1)) == 0
assert tree_height(tree([1, 2])) == 1
assert tree_height(tree([1, None, 2, None, 3])) == 2
assert tree_height(tree([1, 2, 3, 4, 5, None, 6, None, None, None, None, None, 7])) == 3
assert tree_height(perfect(6)) == 5
for _ in range(300):
    t = random_tree(1 + rnd(14))
    assert tree_height(t) == ref_height(t)
assert tree_height(chain(3000, "left")) == 2999, "a path to the left of 3,000 nodes"
assert tree_height(chain(3000, "right")) == 2999, "a path to the right of 3,000 nodes"
assert tree_height(perfect(16)) == 15''',
    solution=NODE + r'''def tree_height(root):
    if root is None:
        return -1
    best = 0
    stack = [(root, 0)]
    while stack:
        node, depth = stack.pop()
        best = max(best, depth)
        if node.left:
            stack.append((node.left, depth + 1))
        if node.right:
            stack.append((node.right, depth + 1))
    return best''',
    explanation=r'''**The recursive way.** `height(node) = -1` for an empty tree and `1 + max(height(left), height(right))` otherwise. It needs a call for each level, so a path of 3,000 nodes is too deep.

**The observation.** Instead of passing the height **up** from the children, pass the **depth down** to them. Keep on the stack each node **with its depth**: the root has depth 0, and a child has the depth of its parent plus 1. The height is the largest depth that any node has. The walk is the same as for counting the nodes, with one number more beside each node.

**Edges or nodes?** This problem counts edges, so one node has height 0 and the empty tree has -1. If the statement counts nodes, as in Maximum Depth of Binary Tree, start `best` at 1 for a root and return 0 for the empty tree. Read the statement first: this is the most common wrong answer.

**Complexity.** O(n) time, O(n) memory in the worst case (a full tree keeps about half of its nodes on the stack). Mistakes to avoid: returning 0 for the empty tree when the statement says -1, and starting the depth of the root at 1.''',
    hints=[
        r'''What is the height of a tree with only a root, and what is it for no tree at all?''',
        r'''Keep a pair on the stack: the node and its depth. A child's depth is its parent's plus 1.''',
        r'''The height is the largest depth you ever see.''',
    ],
),
P(
    slug='nodes-max', title='Nodes Max', topic='linked-lists-and-trees', difficulty='beginner', module=LECTURE,
    description='Find the largest value in a binary tree (at least one node, values may all be negative) with a stack of the nodes that are not looked at yet.',
    related=[
        {'slug': 'nodes-sum', 'why': 'The same walk over every node, adding instead of comparing.'},
        {'slug': 'nodes-count', 'why': 'The same walk, counting instead of comparing.'},
        {'slug': 'validate-binary-search-tree', 'why': 'In a search tree the largest value is at the end of the right path; here the tree has no order.'},
    ],
    statement=r'''Write `max_node(root)`, which returns the **largest value** of a binary tree. `TreeNode` is given: each node has a `val`, a `left` and a `right` (`None` when there is no child).

- The tree has **at least one node**.
- The tree is **not** a search tree: the values are in no order. They can be negative, and they can **all** be negative.
- The large tests are **paths of 3,000 nodes**, so keep your **own stack** instead of recursion.

**Examples**

```python
#     1
#    / \
#   2   3
#  / \   \
# 4   5   6
max_node(TreeNode(1, TreeNode(2, TreeNode(4), TreeNode(5)), TreeNode(3, None, TreeNode(6))))   # 6
max_node(TreeNode(-7))                                  # -7
max_node(TreeNode(-5, TreeNode(-2), TreeNode(-9)))      # -2
```

In the tests a tree is written level by level, with `None` for a missing child.''',
    starter=NODE + r'''def max_node(root):
    """Return the largest value of the tree (the tree has at least one node)."""
    ...''',
    tests=HELPERS + r'''assert max_node(tree([1, 2, 3, 4, 5, None, 6])) == 6
assert max_node(TreeNode(-7)) == -7
assert max_node(tree([-5, -2, -9])) == -2
assert max_node(tree([-5, -9, -8, None, -2])) == -2
assert max_node(tree([2, 9, 2, None, 3, 2])) == 9
assert max_node(tree([0, -1, -2])) == 0
for _ in range(300):
    t = random_tree(1 + rnd(12))
    assert max_node(t) == max(ref_pre(t))
assert max_node(chain(3000, "left")) == 2999, "a path to the left of 3,000 nodes"
assert max_node(chain(3000, "right")) == 2999, "a path to the right of 3,000 nodes"
assert max_node(perfect(16)) == 1''',
    solution=NODE + r'''def max_node(root):
    best = root.val
    stack = [root]
    while stack:
        node = stack.pop()
        if node.val > best:
            best = node.val
        if node.left:
            stack.append(node.left)
        if node.right:
            stack.append(node.right)
    return best''',
    explanation=r'''**The recursive way.** `biggest(node) = max(node.val, biggest(left), biggest(right))`, with minus infinity for an empty subtree. It has the same depth problem as the others.

**The observation.** The largest value does not depend on the order either: visit every node once with a stack and keep the best value seen. The starting value is the trap: **start from the root's value**, not from 0, because all the values can be negative (and not from a made-up very small number, which a bigger test can pass).

**Complexity.** O(n) time. Mistakes to avoid: starting `best` at 0, and reading a child's value when the child is `None`.''',
    hints=[
        r'''It is the same walk as for the sum. What do you keep instead of a total?''',
        r'''Keep the best value so far, and start it from a value that is really in the tree.''',
        r'''All the values can be negative, so 0 is not a safe start.''',
    ],
),
P(
    slug='preorder-traversal', title='Preorder Traversal', topic='linked-lists-and-trees', difficulty='intermediate', module=LECTURE,
    description='List the values of a binary tree in preorder (node, left side, right side) iteratively: push the right child first so that the left one comes off the stack first.',
    related=[
        {'slug': 'inorder-traversal', 'why': 'The same stack with the node in the middle: left side, node, right side.'},
        {'slug': 'postorder-traversal', 'why': 'The node comes last: left side, right side, node.'},
        {'slug': 'binary-tree-level-order-traversal', 'why': 'A queue in place of the stack gives the nodes level by level.'},
    ],
    statement=r'''Write `preorder(root)`, which returns the values of a binary tree in **preorder**: first the node, then everything in its left subtree, then everything in its right subtree. `TreeNode` is given.

- An empty tree gives `[]`.
- The large tests are **paths of 3,000 nodes**, so do it **iteratively**, with your own stack.

**Examples**

```python
#     1
#    / \
#   2   3
#  / \   \
# 4   5   6
root = TreeNode(1, TreeNode(2, TreeNode(4), TreeNode(5)), TreeNode(3, None, TreeNode(6)))
preorder(root)   # [1, 2, 4, 5, 3, 6]
preorder(None)   # []
```

In the tests a tree is written level by level, with `None` for a missing child.''',
    starter=NODE + r'''def preorder(root):
    """Return the values of the tree in preorder: node, left side, right side."""
    ...''',
    tests=HELPERS + r'''assert preorder(tree([1, 2, 3, 4, 5, None, 6])) == [1, 2, 4, 5, 3, 6]
assert preorder(None) == []
assert preorder(TreeNode(9)) == [9]
assert preorder(tree([1, None, 2, None, 3])) == [1, 2, 3]
assert preorder(tree([1, 2, None, 3])) == [1, 2, 3]
assert preorder(tree([5, 3, 8, 1, 4, 7, 9])) == [5, 3, 1, 4, 8, 7, 9]
for _ in range(300):
    t = random_tree(1 + rnd(12))
    assert preorder(t) == ref_pre(t)
assert preorder(chain(3000, "left")) == list(range(3000)), "a path to the left of 3,000 nodes"
assert preorder(chain(3000, "right")) == list(range(3000)), "a path to the right of 3,000 nodes"
assert len(preorder(perfect(16))) == 65535''',
    solution=NODE + r'''def preorder(root):
    out = []
    stack = [root] if root else []
    while stack:
        node = stack.pop()
        out.append(node.val)
        if node.right:
            stack.append(node.right)
        if node.left:
            stack.append(node.left)
    return out''',
    explanation=r'''**The recursive way.** `visit(node)`: add the value, then `visit(left)`, then `visit(right)`. A path of 3,000 nodes is too deep for it.

**The observation.** The stack holds the nodes that have **not been visited yet**, and what is on top is visited next. After a node is taken off, its two children have to wait, and the **left one must come off first**: so push the **right child first** and the left child second. The node is added to the answer the moment it is taken off, which is what "preorder" means. Each node is pushed once and popped once: O(n).

**Checking it.** The tests compare with the recursive version on 300 small random trees, and use paths of 3,000 nodes to the left and to the right.

**Mistakes to avoid:** pushing the left child first (that gives node, right side, left side), pushing `None`, and forgetting the empty tree.''',
    hints=[
        r'''Preorder visits the node first. What is the next node to visit after it?''',
        r'''Use a stack: pop a node, add its value, and push its children.''',
        r'''The left child must be on top of the stack, so push the right child first.''',
    ],
),
P(
    slug='inorder-traversal', title='Inorder Traversal', topic='linked-lists-and-trees', difficulty='intermediate', module=LECTURE,
    description='List the values of a binary tree in inorder (left side, node, right side) iteratively: go down to the left pushing each node, then pop, visit and turn to the right.',
    related=[
        {'slug': 'preorder-traversal', 'why': 'The same stack, with the node visited when it is first met.'},
        {'slug': 'postorder-traversal', 'why': 'The node waits until both sides are done.'},
        {'slug': 'kth-smallest-in-bst', 'why': 'In a search tree the inorder order is sorted, so the kth smallest is the kth node out.'},
    ],
    statement=r'''Write `inorder(root)`, which returns the values of a binary tree in **inorder**: everything in the left subtree, then the node, then everything in the right subtree. `TreeNode` is given.

- An empty tree gives `[]`.
- The large tests are **paths of 3,000 nodes**, so do it **iteratively**, with your own stack.

**Examples**

```python
#     1
#    / \
#   2   3
#  / \   \
# 4   5   6
root = TreeNode(1, TreeNode(2, TreeNode(4), TreeNode(5)), TreeNode(3, None, TreeNode(6)))
inorder(root)   # [4, 2, 5, 1, 3, 6]
inorder(None)   # []
```

In the tests a tree is written level by level, with `None` for a missing child.''',
    starter=NODE + r'''def inorder(root):
    """Return the values of the tree in inorder: left side, node, right side."""
    ...''',
    tests=HELPERS + r'''assert inorder(tree([1, 2, 3, 4, 5, None, 6])) == [4, 2, 5, 1, 3, 6]
assert inorder(None) == []
assert inorder(TreeNode(9)) == [9]
assert inorder(tree([1, None, 2, None, 3])) == [1, 2, 3]
assert inorder(tree([1, 2, None, 3])) == [3, 2, 1]
assert inorder(tree([5, 3, 8, 1, 4, 7, 9])) == [1, 3, 4, 5, 7, 8, 9]
for _ in range(300):
    t = random_tree(1 + rnd(12))
    assert inorder(t) == ref_in(t)
assert inorder(chain(3000, "left")) == list(range(2999, -1, -1)), "a path to the left of 3,000 nodes"
assert inorder(chain(3000, "right")) == list(range(3000)), "a path to the right of 3,000 nodes"
assert len(inorder(perfect(16))) == 65535''',
    solution=NODE + r'''def inorder(root):
    out = []
    stack = []
    cur = root
    while cur or stack:
        while cur:
            stack.append(cur)
            cur = cur.left
        cur = stack.pop()
        out.append(cur.val)
        cur = cur.right
    return out''',
    explanation=r'''**The recursive way.** `visit(node)`: `visit(left)`, add the value, `visit(right)`.

**The observation.** A node is added **after its left side**, so on the way down you cannot add anything: every node you pass has to **wait** on the stack. Go down to the left as far as you can, pushing each node. When there is no more left, the node on top is the next one in the order: pop it, add it, and turn to **its right child**, where the same thing starts again (go left as far as you can). The loop runs while there is a node to go down from (`cur`) or a node waiting (`stack`).

**Checking it.** The tests compare with the recursive version on 300 small random trees. For a path to the left of 3,000 nodes the answer is the values backwards, and the stack holds all 3,000 nodes at once; for a path to the right, the stack never holds more than one.

**Mistakes to avoid:** adding the node when it is pushed (that is preorder), ending the loop when `cur` is `None` while the stack is not empty, and forgetting to go to the right child after the pop.''',
    hints=[
        r'''A node comes out after its whole left side. So what do you do with a node while you go down to the left?''',
        r'''Go left as far as you can and push every node you pass. Then pop one, add it, and move to its right child.''',
        r'''Keep going while the current node exists or the stack is not empty.''',
    ],
),
P(
    slug='postorder-traversal', title='Postorder Traversal', topic='linked-lists-and-trees', difficulty='advanced', module=LECTURE,
    description='List the values of a binary tree in postorder (left side, right side, node) iteratively: collect node, right side, left side with a stack, then reverse the result.',
    related=[
        {'slug': 'inorder-traversal', 'why': 'The node goes out between its two sides instead of after them.'},
        {'slug': 'preorder-traversal', 'why': 'The first half of the trick here: the same walk with the two children swapped.'},
        {'slug': 'binary-tree-diameter', 'why': 'A problem that needs the children answered before the node, which is the postorder order.'},
    ],
    statement=r'''Write `postorder(root)`, which returns the values of a binary tree in **postorder**: everything in the left subtree, then everything in the right subtree, then the node. `TreeNode` is given.

- An empty tree gives `[]`.
- The large tests are **paths of 3,000 nodes**, so do it **iteratively**, with your own stack.

**Examples**

```python
#     1
#    / \
#   2   3
#  / \   \
# 4   5   6
root = TreeNode(1, TreeNode(2, TreeNode(4), TreeNode(5)), TreeNode(3, None, TreeNode(6)))
postorder(root)   # [4, 5, 2, 6, 3, 1]
postorder(None)   # []
```

In the tests a tree is written level by level, with `None` for a missing child.''',
    starter=NODE + r'''def postorder(root):
    """Return the values of the tree in postorder: left side, right side, node."""
    ...''',
    tests=HELPERS + r'''assert postorder(tree([1, 2, 3, 4, 5, None, 6])) == [4, 5, 2, 6, 3, 1]
assert postorder(None) == []
assert postorder(TreeNode(9)) == [9]
assert postorder(tree([1, None, 2, None, 3])) == [3, 2, 1]
assert postorder(tree([1, 2, None, 3])) == [3, 2, 1]
assert postorder(tree([5, 3, 8, 1, 4, 7, 9])) == [1, 4, 3, 7, 9, 8, 5]
for _ in range(300):
    t = random_tree(1 + rnd(12))
    assert postorder(t) == ref_post(t)
assert postorder(chain(3000, "left")) == list(range(2999, -1, -1)), "a path to the left of 3,000 nodes"
assert postorder(chain(3000, "right")) == list(range(2999, -1, -1)), "a path to the right of 3,000 nodes"
out = postorder(perfect(16))
assert len(out) == 65535 and out[-1] == 1''',
    solution=NODE + r'''def postorder(root):
    out = []
    stack = [root] if root else []
    while stack:
        node = stack.pop()
        out.append(node.val)
        if node.left:
            stack.append(node.left)
        if node.right:
            stack.append(node.right)
    return out[::-1]''',
    explanation=r'''**The recursive way.** `visit(node)`: `visit(left)`, `visit(right)`, add the value. The node is the **last** thing added.

**The observation (a trick).** Postorder is left side, right side, node. Read **backwards** that is **node, right side, left side**, which is preorder with the two children swapped. So run the preorder loop, but push the **left** child first (so the right one comes off first), collect the values, and **reverse** the list at the end. It is the shortest way, and it needs only one more pass.

**The other way.** To get the order without reversing, keep a stack of the nodes that are not finished, and a marker `last` for the node just finished. At the top of the stack, if the node has a right child that is not `last`, go to it (the right side is not done); otherwise the node is finished: pop it, add it, and set `last` to it. The lecture shows both.

**Checking it.** The tests compare with the recursive version on 300 small random trees, and use paths of 3,000 nodes in both directions, where the answer is the values backwards.

**Mistakes to avoid:** pushing the children in the preorder way (that gives the reverse of node, left side, right side), forgetting the final reverse, and in the one-stack version going to the right child again and again.''',
    hints=[
        r'''Read postorder (left, right, node) backwards. Which order of the three is that?''',
        r'''It is preorder with the two children swapped: push the left child first. Then reverse the answer.''',
        r'''Check it on a path to the left and on a path to the right: both answers are the values backwards.''',
    ],
),
]
