# SDE Program, track 05, lecture 59 (Trees 2). The problem map sets twelve coding problems for this lecture's day (Day 60): Level Order, Vertical Order traversal, Left View, Right View, ZigZag Level Order, Reverse
# Level Order, Sum binary tree or not, Symmetric, Balanced, Binary Tree From Inorder And Preorder, From Inorder And Postorder and Invert the Binary Tree. Level Order is the site's binary-tree-level-order-traversal and
# Invert is the site's invert-binary-tree, so ten are new here. The map gives a one-line description and not a statement, so ours are our own: the vertical order lists the columns from left to right, each from top to
# bottom, with nodes in the same row and column left to right; a sum tree has every non-leaf value equal to the sum of ALL the values in its left subtree plus its right subtree; a tree is balanced when every node has
# two sides whose heights differ by at most 1; and the build problems take distinct values. The level problems are iterative by nature (the big tests are 3,000 levels deep); the others are at most 800 levels deep,
# so ordinary recursion is fine. Every answer is checked against a differently written reference on small random trees.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-05-15-trees-2.py
LECTURE = 'sde-program/05-advanced-dsa-2/15-trees-2/README.md'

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
def to_values(root):
    """The tree as the level-by-level list that tree() reads, with None for a missing child and no None at the end."""
    out, queue = [], deque([root])
    while queue:
        node = queue.popleft()
        out.append(None if node is None else node.val)
        if node is not None:
            queue.append(node.left)
            queue.append(node.right)
    while out and out[-1] is None:
        out.pop()
    return out
def chain(length, side):
    """A tree that is a single path of `length` nodes, values 0, 1, 2, ..., always going to `side`."""
    root = node = TreeNode(0)
    for value in range(1, length):
        child = TreeNode(value)
        setattr(node, side, child)
        node = child
    return root
def perfect(levels):
    """A full tree with that many levels (2**levels - 1 nodes): the values are 1, 2, 3, ... level by level."""
    root = TreeNode(1)
    level, count = [root], 1
    for _ in range(levels - 1):
        below = []
        for node in level:
            count += 2
            node.left, node.right = TreeNode(count - 1), TreeNode(count)
            below += [node.left, node.right]
        level = below
    return root
x = 11
def rnd(n):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % n
def random_tree(size, spread=41):
    root = TreeNode(rnd(spread) - spread // 2)
    nodes = [root]
    for _ in range(size - 1):
        parent = nodes[rnd(len(nodes))]
        side = "left" if rnd(2) else "right"
        if getattr(parent, side) is None:
            setattr(parent, side, TreeNode(rnd(spread) - spread // 2))
            nodes.append(getattr(parent, side))
    return root
def relabel(root):
    """Give every node its own value 0, 1, 2, ... in level order."""
    queue, k = deque([root]), 0
    while queue:
        node = queue.popleft()
        node.val, k = k, k + 1
        for kid in (node.left, node.right):
            if kid:
                queue.append(kid)
    return root
def mirror(n):
    return None if n is None else TreeNode(n.val, mirror(n.right), mirror(n.left))
def ref_levels(n, d=0, out=None):
    out = [] if out is None else out
    if n is None:
        return out
    if d == len(out):
        out.append([])
    out[d].append(n.val)
    ref_levels(n.left, d + 1, out)
    ref_levels(n.right, d + 1, out)
    return out
def ref_pre(n):
    return [] if n is None else [n.val] + ref_pre(n.left) + ref_pre(n.right)
def ref_in(n):
    return [] if n is None else ref_in(n.left) + [n.val] + ref_in(n.right)
def ref_post(n):
    return [] if n is None else ref_post(n.left) + ref_post(n.right) + [n.val]
def ref_height(n):
    return 0 if n is None else 1 + max(ref_height(n.left), ref_height(n.right))
def ref_total(n):
    return 0 if n is None else n.val + ref_total(n.left) + ref_total(n.right)
def ref_vertical(root):
    found = []
    def go(n, col, depth):
        if n is None:
            return
        found.append((col, depth, len(found), n.val))
        go(n.left, col - 1, depth + 1)
        go(n.right, col + 1, depth + 1)
    go(root, 0, 0)
    found.sort()
    out = []
    for col in sorted({f[0] for f in found}):
        out.append([f[3] for f in found if f[0] == col])
    return out
'''

PROBLEMS = [
P(
    slug='reverse-level-order', title='Reverse Level Order', topic='linked-lists-and-trees', difficulty='beginner', module=LECTURE,
    description='List the values of a binary tree level by level from the bottom level up, each level from left to right, with a queue and one pass.',
    related=[
        {'slug': 'binary-tree-level-order-traversal', 'why': 'The same levels from the top down: this problem is that answer in the other order.'},
        {'slug': 'zigzag-level-order-traversal', 'why': 'The same levels with every second one turned round.'},
        {'slug': 'right-view-of-binary-tree', 'why': 'The last value of each of the same levels.'},
    ],
    statement=r'''Write `reverse_level_order(root)`, which returns the values of a binary tree **level by level, from the bottom level up**: a list with one list per level, the **deepest level first** and the root's level last, and each level still from left to right. `TreeNode` is given: each node has a `val`, a `left` and a `right` (`None` when there is no child).

- An empty tree (`root` is `None`) gives `[]`.
- The result holds the node **values**, in lists.
- The large tests are paths of 3,000 nodes, so do not use recursion.

**Examples**

```python
#     3
#    / \
#   9   20
#      /  \
#     15   7
root = TreeNode(3, TreeNode(9), TreeNode(20, TreeNode(15), TreeNode(7)))
reverse_level_order(root)   # [[15, 7], [9, 20], [3]]
reverse_level_order(None)   # []
```

In the tests a tree is written level by level, with `None` for a missing child.''',
    starter=NODE + r'''def reverse_level_order(root):
    """Return the levels of the tree from the bottom up, each from left to right ([] for an empty tree)."""
    ...''',
    tests=HELPERS + r'''assert reverse_level_order(tree([3, 9, 20, None, None, 15, 7])) == [[15, 7], [9, 20], [3]]
assert reverse_level_order(None) == []
assert reverse_level_order(TreeNode(1)) == [[1]]
assert reverse_level_order(tree([1, 2, None, 3])) == [[3], [2], [1]]
assert reverse_level_order(tree([1, None, 2, None, 3])) == [[3], [2], [1]]
assert reverse_level_order(tree([1, 2, 3, None, 4, 5])) == [[4, 5], [2, 3], [1]]
for _ in range(300):
    t = random_tree(1 + rnd(14))
    assert reverse_level_order(t) == ref_levels(t)[::-1]
out = reverse_level_order(chain(3000, "left"))
assert len(out) == 3000 and out[0] == [2999] and out[-1] == [0], "a path to the left of 3,000 nodes"
out = reverse_level_order(chain(3000, "right"))
assert len(out) == 3000 and out[0] == [2999] and out[-1] == [0], "a path to the right of 3,000 nodes"
out = reverse_level_order(perfect(13))
assert len(out) == 13 and len(out[0]) == 4096 and out[-1] == [1]''',
    solution=NODE + r'''from collections import deque
def reverse_level_order(root):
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
    return out[::-1]''',
    explanation=r'''**The slow way.** For every depth, walk the whole tree again and collect the nodes at that depth. It is right, but for a tree with `d` levels it makes `d` walks: 500,501 looks for a tree of 999 nodes and 500 levels in the lecture.

**The observation.** A **queue** keeps the nodes of one level in order, and the children of that level go in behind it. Take `len(queue)` nodes off the front: that is exactly one level, from left to right, and the nodes added meanwhile are the next level. One pass, each node pushed once and popped once. Reverse Level Order is the same list of levels, with the **last level first**: reverse the list of levels at the end (not the values inside each level).

**Checking it.** The tests compare with the levels found by a depth-first walk on 300 small random trees, and use paths of 3,000 nodes, where every level has one node.

**Complexity.** O(n) time and O(width) memory for the queue (plus the answer). Mistakes to avoid: reversing the values inside the levels, and taking `len(queue)` while the queue is still changing (read it once, before the loop).''',
    hints=[
        r'''Which structure gives out the nodes in the order they were added, so that a level comes out before the next one?''',
        r'''Take `len(queue)` nodes off the front: they are one level. The children you add belong to the next level.''',
        r'''The answer is the list of levels of the ordinary level order, with the list turned round.''',
    ],
),
P(
    slug='zigzag-level-order-traversal', title='ZigZag Level Order Traversal', topic='linked-lists-and-trees', difficulty='intermediate', module=LECTURE,
    description='List the values of a binary tree level by level, the first level from left to right, the second from right to left, and so on, by turning every second level of a queue walk round.',
    related=[
        {'slug': 'binary-tree-level-order-traversal', 'why': 'The same levels, all from left to right.'},
        {'slug': 'reverse-level-order', 'why': 'The same levels with the order of the levels turned round, not their values.'},
        {'slug': 'inorder-traversal', 'why': 'Another walk that uses a stack instead of a queue.'},
    ],
    statement=r'''Write `zigzag_level_order(root)`, which returns the values of a binary tree level by level in a **zigzag**: the first level (the root) from left to right, the second level from **right to left**, the third from left to right again, and so on. `TreeNode` is given: each node has a `val`, a `left` and a `right` (`None` when there is no child).

- An empty tree (`root` is `None`) gives `[]`.
- The result is a list with one list of values per level, from the root downwards.
- The large tests are paths of 3,000 nodes, so do not use recursion.

**Examples**

```python
#     3
#    / \
#   9   20
#      /  \
#     15   7
root = TreeNode(3, TreeNode(9), TreeNode(20, TreeNode(15), TreeNode(7)))
zigzag_level_order(root)   # [[3], [20, 9], [15, 7]]
zigzag_level_order(None)   # []
```

In the tests a tree is written level by level, with `None` for a missing child.''',
    starter=NODE + r'''def zigzag_level_order(root):
    """Return the levels, the first from left to right, the second from right to left, and so on ([] for an empty tree)."""
    ...''',
    tests=HELPERS + r'''assert zigzag_level_order(tree([3, 9, 20, None, None, 15, 7])) == [[3], [20, 9], [15, 7]]
assert zigzag_level_order(None) == []
assert zigzag_level_order(TreeNode(1)) == [[1]]
assert zigzag_level_order(tree([1, 2, 3, 4, 5, 6, 7])) == [[1], [3, 2], [4, 5, 6, 7]]
assert zigzag_level_order(tree([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15])) == [[1], [3, 2], [4, 5, 6, 7], [15, 14, 13, 12, 11, 10, 9, 8]]
assert zigzag_level_order(tree([1, 2, None, 3])) == [[1], [2], [3]]
for _ in range(300):
    t = random_tree(1 + rnd(14))
    want = [lv[::-1] if d % 2 else lv for d, lv in enumerate(ref_levels(t))]
    assert zigzag_level_order(t) == want
out = zigzag_level_order(chain(3000, "left"))
assert len(out) == 3000 and out[2999] == [2999], "a path to the left of 3,000 nodes"
out = zigzag_level_order(perfect(13))
assert len(out) == 13 and out[11][0] == 4095 and out[11][-1] == 2048 and out[12][0] == 4096''',
    solution=NODE + r'''from collections import deque
def zigzag_level_order(root):
    out = []
    queue = deque([root] if root else [])
    forward = True
    while queue:
        level = []
        for _ in range(len(queue)):
            node = queue.popleft()
            level.append(node.val)
            if node.left:
                queue.append(node.left)
            if node.right:
                queue.append(node.right)
        out.append(level if forward else level[::-1])
        forward = not forward
    return out''',
    explanation=r'''**The observation.** Do the ordinary level order with a queue, so that every level comes out from left to right, and **turn every second level round** after it is collected. A flag that flips at the end of each level says which ones. It is the simplest correct way and costs one extra pass over each reversed level.

**The other way.** Two stacks give the order without reversing: the stack for the current level is emptied while the children are pushed on the other stack, and the children are pushed left first on a level that is read left to right (so that the right child comes off first on the next), and right first otherwise. The lecture checks this against the flag version on 300 random trees.

**Checking it.** The tests compare with the levels of a depth-first walk, turned round on the odd depths, on 300 small random trees, and use a path of 3,000 nodes and a full tree of 13 levels (the level of 2,048 nodes is read from the right).

**Complexity.** O(n). Mistakes to avoid: flipping the flag per node instead of per level, and reversing the queue in place while it is being used.''',
    hints=[
        r'''Do the ordinary level order first. What do you have to change about a level after you have collected it?''',
        r'''Keep a flag that flips after every level, and reverse the level when the flag says right to left.''',
        r'''Flip the flag once per level, not once per node.''',
    ],
),
P(
    slug='left-view-of-binary-tree', title='Left View of Binary Tree', topic='linked-lists-and-trees', difficulty='beginner', module=LECTURE,
    description='List the nodes you see when you look at a binary tree from the left: the first node of every level, found with a queue walk.',
    related=[
        {'slug': 'right-view-of-binary-tree', 'why': 'The same walk, keeping the last node of each level instead of the first.'},
        {'slug': 'binary-tree-level-order-traversal', 'why': 'The full levels, of which this problem keeps the first value.'},
        {'slug': 'vertical-order-traversal', 'why': 'Another way of looking at a tree from the side, by columns.'},
    ],
    statement=r'''Write `left_view(root)`, which returns the values you see when you look at a binary tree **from the left**: for each level, from the root downwards, the **leftmost node** of that level. `TreeNode` is given: each node has a `val`, a `left` and a `right` (`None` when there is no child).

- An empty tree (`root` is `None`) gives `[]`.
- A node of the **right** subtree is seen from the left when the left side is not as deep: the view takes the first node **of each level**, wherever it is.
- The large tests are paths of 3,000 nodes, so do not use recursion.

**Examples**

```python
#     1
#    / \
#   2   3
#    \   \
#     5   4
root = TreeNode(1, TreeNode(2, None, TreeNode(5)), TreeNode(3, None, TreeNode(4)))
left_view(root)   # [1, 2, 5]
left_view(None)   # []
```

In the tests a tree is written level by level, with `None` for a missing child.''',
    starter=NODE + r'''def left_view(root):
    """Return the leftmost value of every level, from the root downwards ([] for an empty tree)."""
    ...''',
    tests=HELPERS + r'''assert left_view(tree([1, 2, 3, None, 5, None, 4])) == [1, 2, 5]
assert left_view(None) == []
assert left_view(TreeNode(7)) == [7]
assert left_view(tree([1, None, 2, None, 3])) == [1, 2, 3]
assert left_view(tree([1, 2, 3, 4, 5, 6, 7])) == [1, 2, 4]
assert left_view(tree([1, 2, 3, None, None, 4, 5])) == [1, 2, 4]
assert left_view(tree([1, 2, 3, 4, None, None, None, 5])) == [1, 2, 4, 5]
for _ in range(300):
    t = random_tree(1 + rnd(14))
    assert left_view(t) == [lv[0] for lv in ref_levels(t)]
assert left_view(chain(3000, "left")) == list(range(3000)), "a path to the left of 3,000 nodes"
assert left_view(chain(3000, "right")) == list(range(3000)), "a path to the right of 3,000 nodes"
out = left_view(perfect(13))
assert len(out) == 13 and out[-1] == 4096''',
    solution=NODE + r'''from collections import deque
def left_view(root):
    out = []
    queue = deque([root] if root else [])
    while queue:
        out.append(queue[0].val)
        for _ in range(len(queue)):
            node = queue.popleft()
            if node.left:
                queue.append(node.left)
            if node.right:
                queue.append(node.right)
    return out''',
    explanation=r'''**The slow way.** Find the levels first (a queue, or a walk for each depth) and keep the first value of each. That is right, and the lecture's check does it by a depth-first walk that keeps the first node it meets at each depth.

**The observation.** In a queue walk, **the node at the front of the queue when a level starts is the leftmost node of that level**. Write it down before taking the level off the queue, and the view is done in the same pass as the level order, with no lists of levels.

**Checking it.** The tests compare with the first value of each level of a depth-first walk on 300 small random trees (including trees where the view must go into the right subtree), and use paths of 3,000 nodes to each side.

**Complexity.** O(n) time, O(width) memory. Mistakes to avoid: following only the `left` children (a level can have its leftmost node in the right subtree), and recording the node after the level has been taken off the queue.''',
    hints=[
        r'''Which node of a level do you see from the left, and where is it in a queue that holds exactly that level?''',
        r'''At the start of each level, the front of the queue is the node you want. Record it, then take the level off.''',
        r'''Do not just follow `left` pointers: a level can have its leftmost node under a right child.''',
    ],
),
P(
    slug='right-view-of-binary-tree', title='Right View of Binary Tree', topic='linked-lists-and-trees', difficulty='beginner', module=LECTURE,
    description='List the nodes you see when you look at a binary tree from the right: the last node of every level, found with a queue walk.',
    related=[
        {'slug': 'left-view-of-binary-tree', 'why': 'The same walk, keeping the first node of each level instead of the last.'},
        {'slug': 'binary-tree-level-order-traversal', 'why': 'The full levels, of which this problem keeps the last value.'},
        {'slug': 'zigzag-level-order-traversal', 'why': 'Another small change to the same queue walk.'},
    ],
    statement=r'''Write `right_view(root)`, which returns the values you see when you look at a binary tree **from the right**: for each level, from the root downwards, the **rightmost node** of that level. `TreeNode` is given: each node has a `val`, a `left` and a `right` (`None` when there is no child).

- An empty tree (`root` is `None`) gives `[]`.
- A node of the **left** subtree is seen from the right when the right side is not as deep: the view takes the last node **of each level**, wherever it is.
- The large tests are paths of 3,000 nodes, so do not use recursion.

**Examples**

```python
#     1
#    / \
#   2   3
#  /     \
# 5       4
root = TreeNode(1, TreeNode(2, TreeNode(5)), TreeNode(3, None, TreeNode(4)))
right_view(root)   # [1, 3, 4]
right_view(TreeNode(1, TreeNode(2, TreeNode(3))))   # [1, 2, 3]
```

In the tests a tree is written level by level, with `None` for a missing child.''',
    starter=NODE + r'''def right_view(root):
    """Return the rightmost value of every level, from the root downwards ([] for an empty tree)."""
    ...''',
    tests=HELPERS + r'''assert right_view(tree([1, 2, 3, 5, None, None, 4])) == [1, 3, 4]
assert right_view(None) == []
assert right_view(TreeNode(7)) == [7]
assert right_view(tree([1, 2, None, 3])) == [1, 2, 3]
assert right_view(tree([1, 2, 3, 4, 5, 6, 7])) == [1, 3, 7]
assert right_view(tree([1, 2, 3, 4, 5, None, None])) == [1, 3, 5]
assert right_view(tree([1, 2, 3, None, None, 4, None, None, 5])) == [1, 3, 4, 5]
for _ in range(300):
    t = random_tree(1 + rnd(14))
    assert right_view(t) == [lv[-1] for lv in ref_levels(t)]
assert right_view(chain(3000, "left")) == list(range(3000)), "a path to the left of 3,000 nodes"
assert right_view(chain(3000, "right")) == list(range(3000)), "a path to the right of 3,000 nodes"
out = right_view(perfect(13))
assert len(out) == 13 and out[-1] == 8191''',
    solution=NODE + r'''from collections import deque
def right_view(root):
    out = []
    queue = deque([root] if root else [])
    while queue:
        out.append(queue[-1].val)
        for _ in range(len(queue)):
            node = queue.popleft()
            if node.left:
                queue.append(node.left)
            if node.right:
                queue.append(node.right)
    return out''',
    explanation=r'''**The observation.** It is the left view with one change. In a queue walk the **last** node of the queue when a level starts is the rightmost node of that level, so write `queue[-1]` down before taking the level off the queue.

**Checking it.** The tests compare with the last value of each level of a depth-first walk on 300 small random trees (including trees where the view goes into the left subtree), and use paths of 3,000 nodes to each side.

**Complexity.** O(n) time, O(width) memory. Mistakes to avoid: following only the `right` children, and recording the last node taken off the queue only when the level is finished, which is the same node but needs an extra variable.''',
    hints=[
        r'''It is the left view turned round. Which end of the queue holds the rightmost node of the level?''',
        r'''At the start of each level, `queue[-1]` is the node you want.''',
        r'''Do not just follow `right` pointers: a level can have its rightmost node under a left child.''',
    ],
),
P(
    slug='vertical-order-traversal', title='Vertical Order Traversal', topic='linked-lists-and-trees', difficulty='intermediate', module=LECTURE,
    description='List the values of a binary tree column by column, from the leftmost column to the rightmost, each column from top to bottom, by giving every node a column number in a queue walk.',
    related=[
        {'slug': 'binary-tree-level-order-traversal', 'why': 'The same queue walk, with the nodes grouped by column instead of by level.'},
        {'slug': 'left-view-of-binary-tree', 'why': 'Another way of looking at a tree from the side.'},
        {'slug': 'right-view-of-binary-tree', 'why': 'The same, from the other side.'},
    ],
    statement=r'''Write `vertical_order(root)`, which returns the values of a binary tree **column by column**. `TreeNode` is given: each node has a `val`, a `left` and a `right` (`None` when there is no child).

- The root is in column `0`. A left child is one column to the **left** (column minus 1), and a right child one column to the **right** (column plus 1).
- Return one list per column, from the **leftmost** column to the rightmost. Inside a column, list the nodes **from top to bottom**; two nodes in the same column and the same row are listed **from left to right**.
- An empty tree (`root` is `None`) gives `[]`.
- The large tests have paths of 3,000 nodes, so do not use recursion.

**Examples**

```python
#     1
#    / \
#   2   3
#  / \   \
# 4   5   6
root = TreeNode(1, TreeNode(2, TreeNode(4), TreeNode(5)), TreeNode(3, None, TreeNode(6)))
vertical_order(root)   # [[4], [2], [1, 5], [3], [6]]
vertical_order(None)   # []
```

The `5` is in column 0 with the root, and below it.

In the tests a tree is written level by level, with `None` for a missing child.''',
    starter=NODE + r'''def vertical_order(root):
    """Return the values column by column, left to right; each column top to bottom ([] for an empty tree)."""
    ...''',
    tests=HELPERS + r'''assert vertical_order(tree([1, 2, 3, 4, 5, None, 6])) == [[4], [2], [1, 5], [3], [6]]
assert vertical_order(None) == []
assert vertical_order(TreeNode(7)) == [[7]]
assert vertical_order(tree([1, 2, None, 3])) == [[3], [2], [1]]
assert vertical_order(tree([1, None, 2, None, 3])) == [[1], [2], [3]]
assert vertical_order(tree([3, 9, 20, None, None, 15, 7])) == [[9], [3, 15], [20], [7]]
assert vertical_order(tree([1, 2, 3, 4, 5, 6, 7])) == [[4], [2], [1, 5, 6], [3], [7]]
for _ in range(300):
    t = random_tree(1 + rnd(14))
    assert vertical_order(t) == ref_vertical(t)
out = vertical_order(chain(3000, "left"))
assert len(out) == 3000 and out[0] == [2999] and out[-1] == [0], "a path to the left of 3,000 nodes"
out = vertical_order(chain(3000, "right"))
assert len(out) == 3000 and out[0] == [0] and out[-1] == [2999], "a path to the right of 3,000 nodes"
full = perfect(10)
assert vertical_order(full) == ref_vertical(full), "a full tree of 10 levels"''',
    solution=NODE + r'''from collections import deque
def vertical_order(root):
    if root is None:
        return []
    groups = {}
    lo = hi = 0
    queue = deque([(root, 0)])
    while queue:
        node, col = queue.popleft()
        groups.setdefault(col, []).append(node.val)
        lo, hi = min(lo, col), max(hi, col)
        if node.left:
            queue.append((node.left, col - 1))
        if node.right:
            queue.append((node.right, col + 1))
    return [groups[c] for c in range(lo, hi + 1)]''',
    explanation=r'''**The slow way.** Find the leftmost and rightmost columns, and for every column walk the whole tree and keep the nodes that are in it. It is right, but it is `width * n`: 180,299 looks for the tree of 599 nodes and 301 columns in the lecture.

**The observation.** Give every node its column as it goes into a **queue**: the root is 0, a left child is the column of its parent minus 1, a right child the column plus 1. Put each node in a dictionary of lists, **by column**, as it comes out. A queue gives the nodes level by level, left to right, so **inside a column the nodes come out top to bottom, and left to right within a row**: exactly the order asked. Keep the smallest and the largest column, and read the columns from the smallest to the largest (no sorting needed).

**Checking it.** The tests compare with a depth-first walk that records (column, depth, order of arrival) and sorts, on 300 small random trees, and use paths of 3,000 nodes where every node has its own column.

**Complexity.** O(n) time and O(n) memory. Mistakes to avoid: using a depth-first walk (the nodes of a column then come out in the wrong order inside it), and sorting the nodes by value.''',
    hints=[
        r'''If you know the column of a node, you know the column of each child. What do you add or subtract?''',
        r'''A queue walk visits the nodes level by level, left to right. Put each node in a list for its column as it comes out.''',
        r'''Remember the smallest and the largest column, and read the lists from one to the other.''',
    ],
),
P(
    slug='sum-binary-tree-or-not', title='Sum Binary Tree or Not', topic='linked-lists-and-trees', difficulty='intermediate', module=LECTURE,
    description='Check whether every non-leaf node of a binary tree has a value equal to the sum of all the values in its left subtree plus all the values in its right subtree, with one bottom-up pass.',
    related=[
        {'slug': 'nodes-sum', 'why': 'The sum of a whole tree, which this problem needs for every subtree.'},
        {'slug': 'balanced-binary-tree', 'why': 'Another check that needs the answer of both sides before the node: heights instead of sums.'},
        {'slug': 'postorder-traversal', 'why': 'The order in which both sides are finished before the node.'},
    ],
    statement=r'''Write `is_sum_tree(root)`, which returns `True` if the binary tree is a **sum tree**, and `False` otherwise. `TreeNode` is given: each node has a `val`, a `left` and a `right` (`None` when there is no child).

- A **leaf** (a node with no child) is always fine, whatever its value.
- Every **other** node must have a value **equal to the sum of all the values in its left subtree plus all the values in its right subtree**. A missing subtree has sum 0.
- An empty tree is a sum tree. Values can be negative or zero.
- The tests are at most 800 levels deep, so ordinary recursion is fine.

**Examples**

```python
#       26
#      /  \
#    10    3
#   /  \    \
#  4    6    3
is_sum_tree(TreeNode(26, TreeNode(10, TreeNode(4), TreeNode(6)), TreeNode(3, None, TreeNode(3))))   # True: 10 = 4 + 6, 3 = 3, 26 = 20 + 6
is_sum_tree(TreeNode(26, TreeNode(10, TreeNode(4), TreeNode(6)), TreeNode(3, None, TreeNode(2))))   # False: 3 is not 2
is_sum_tree(None)   # True
```

In the tests a tree is written level by level, with `None` for a missing child.''',
    starter=NODE + r'''def is_sum_tree(root):
    """Return True if every non-leaf node equals the sum of its left subtree plus the sum of its right subtree."""
    ...''',
    tests=HELPERS + r'''def ref_sum_tree(n):
    if n is None or (n.left is None and n.right is None):
        return True
    return n.val == ref_total(n.left) + ref_total(n.right) and ref_sum_tree(n.left) and ref_sum_tree(n.right)
def make_sum_tree(depth):
    """A random sum tree: the value of a node is the sum of the two subtrees under it."""
    if depth == 0 or rnd(5) == 0:
        return TreeNode(rnd(9) - 4)
    left = make_sum_tree(depth - 1) if rnd(4) else None
    right = make_sum_tree(depth - 1) if rnd(4) or left is None else None
    return TreeNode(ref_total(left) + ref_total(right), left, right)
def bump(n, k):
    """Add 1 to the value of the k-th node, in preorder."""
    stack = [n]
    while stack:
        node = stack.pop()
        if k == 0:
            node.val += 1
            return
        k -= 1
        for kid in (node.right, node.left):
            if kid:
                stack.append(kid)
assert is_sum_tree(tree([26, 10, 3, 4, 6, None, 3])) is True
assert is_sum_tree(tree([26, 10, 3, 4, 6, None, 2])) is False
assert is_sum_tree(None) is True
assert is_sum_tree(TreeNode(5)) is True
assert is_sum_tree(tree([5, 5])) is True
assert is_sum_tree(tree([5, 4])) is False
assert is_sum_tree(tree([0, -3, 3])) is True
assert is_sum_tree(tree([2, 1, 0])) is False
assert is_sum_tree(tree([1, 0, 1, None, None, None, 0])) is False
for _ in range(300):
    t = make_sum_tree(1 + rnd(5))
    assert is_sum_tree(t) is True, to_values(t)
    size = len(ref_pre(t))
    if size > 1:
        bump(t, rnd(size))
        assert is_sum_tree(t) is ref_sum_tree(t), to_values(t)
for _ in range(300):
    t = random_tree(1 + rnd(12), 7)
    assert is_sum_tree(t) is ref_sum_tree(t), to_values(t)
chain_sum, below = TreeNode(1), 1
for _ in range(799):
    chain_sum, below = TreeNode(below, chain_sum, None), 2 * below
assert is_sum_tree(chain_sum) is True, "a path of 800 nodes whose values double"
chain_sum.val += 1
assert is_sum_tree(chain_sum) is False''',
    solution=NODE + r'''def is_sum_tree(root):
    def go(n):
        # the sum of the subtree, or None when something below is wrong
        if n is None:
            return 0
        if n.left is None and n.right is None:
            return n.val
        a = go(n.left)
        b = go(n.right)
        if a is None or b is None or n.val != a + b:
            return None
        return n.val + a + b
    return go(root) is not None''',
    explanation=r'''**The slow way.** At every node, add up its two subtrees again and compare with the value, then check the two children. It is right, but a subtree is added once for every node above it: 86,018 looks on a full tree of 12 levels (4,095 nodes) in the lecture, and the work is `n * depth` in general.

**The observation.** A node can be checked only **after both of its sides are known**: that is the postorder order. Let the check return the **sum of its whole subtree**, which the parent needs anyway. For a leaf that is its value. For another node, with the sums `a` and `b` of its two sides, its value must be `a + b`, and the sum of its subtree is `value + a + b`. If anything below was wrong, pass `None` up, so that the parents do not need to check again. One visit to each node.

**The trap.** The sum of a **missing** child is 0, and the sum of a **subtree** includes every node in it, not just its root: `[26, 10, 3, 4, 6, None, 3]` is a sum tree because 26 = (10 + 4 + 6) + (3 + 3).

**Checking it.** The tests build random sum trees (each node is the sum of what is below it) and check them as sum trees, change one value and compare with the slow answer, check 300 random trees with small values, and use a path of 800 nodes whose values double on the way up (a valid sum tree with a missing right child at every level).

**Complexity.** O(n) time, O(depth) memory. Mistakes to avoid: comparing with the sums of the two **children's values** and not of the subtrees, and letting a wrong subtree return a number that looks like a sum.''',
    hints=[
        r'''A node can only be checked after its two sides. Which walk order finishes both sides before the node?''',
        r'''Let the function return the sum of the whole subtree. For a node, it is the value plus the two sums that came back.''',
        r'''If something below is wrong, return a marker such as `None`, and pass it up instead of a sum.''',
    ],
),
P(
    slug='symmetric-binary-tree', title='Symmetric Binary Tree', topic='linked-lists-and-trees', difficulty='intermediate', module=LECTURE,
    description='Check whether a binary tree is a mirror image of itself, by walking its left and right sides at the same time with a stack of pairs of nodes.',
    related=[
        {'slug': 'invert-binary-tree', 'why': 'Mirroring a tree: a tree is symmetric when its left side equals the mirror of its right side.'},
        {'slug': 'balanced-binary-tree', 'why': 'Another yes-or-no question about the shape of a tree.'},
        {'slug': 'binary-tree-level-order-traversal', 'why': 'Another way to check it: each level reads the same from both ends.'},
    ],
    statement=r'''Write `is_symmetric(root)`, which returns `True` if a binary tree is **symmetric**: its left subtree is the **mirror image** of its right subtree, with the same values. `TreeNode` is given: each node has a `val`, a `left` and a `right` (`None` when there is no child).

- An empty tree is symmetric, and so is a tree with only a root.
- The shape must match as well as the values: a missing child on one side needs a missing child on the mirror position.
- The large tests are paths of 3,000 nodes, so keep your own stack instead of recursion.

**Examples**

```python
#      1
#    /   \
#   2     2
#  / \   / \
# 3   4 4   3
is_symmetric(TreeNode(1, TreeNode(2, TreeNode(3), TreeNode(4)), TreeNode(2, TreeNode(4), TreeNode(3))))   # True
#    1
#   / \
#  2   2
#   \   \
#    3   3
is_symmetric(TreeNode(1, TreeNode(2, None, TreeNode(3)), TreeNode(2, None, TreeNode(3))))   # False
```

In the tests a tree is written level by level, with `None` for a missing child.''',
    starter=NODE + r'''def is_symmetric(root):
    """Return True if the left subtree is the mirror image of the right subtree."""
    ...''',
    tests=HELPERS + r'''def make_symmetric(size):
    left = random_tree(size, 5)
    return TreeNode(0, left, mirror(left))
assert is_symmetric(tree([1, 2, 2, 3, 4, 4, 3])) is True
assert is_symmetric(tree([1, 2, 2, None, 3, None, 3])) is False
assert is_symmetric(None) is True
assert is_symmetric(TreeNode(1)) is True
assert is_symmetric(tree([1, 2, 2])) is True
assert is_symmetric(tree([1, 2, 3])) is False
assert is_symmetric(tree([1, 2])) is False
assert is_symmetric(tree([1, None, 2])) is False
assert is_symmetric(tree([1, 2, 2, 2, None, 2])) is False
assert is_symmetric(tree([5, 4, 1, None, 1, None, 4, 2, None, 2, None])) is False
for _ in range(300):
    kind = rnd(1000) // 334
    size = 1 + rnd(10)
    t = random_tree(size, 5) if kind == 0 else make_symmetric(size)
    if kind == 2:
        t.right.val += 1
    want = t is None or ref_pre(t.left) == ref_pre(mirror(t.right)) and to_values(t.left) == to_values(mirror(t.right))
    assert is_symmetric(t) is want, to_values(t)
big = make_symmetric(1500)
assert is_symmetric(big) is True
assert is_symmetric(TreeNode(0, chain(3000, "left"), chain(3000, "left"))) is False, "two paths to the left are not mirrors"
assert is_symmetric(TreeNode(0, chain(3000, "left"), chain(3000, "right"))) is True, "a path to the left and a path to the right are mirrors"
assert is_symmetric(perfect(13)) is False''',
    solution=NODE + r'''def is_symmetric(root):
    stack = [(root.left, root.right)] if root else []
    while stack:
        a, b = stack.pop()
        if a is None and b is None:
            continue
        if a is None or b is None or a.val != b.val:
            return False
        stack.append((a.left, b.right))
        stack.append((a.right, b.left))
    return True''',
    explanation=r'''**The slow way.** Build the **mirror** of the right subtree and compare it with the left subtree. It is right, but it copies half of the tree: 637 nodes copied in the lecture's test.

**The observation.** Two nodes are mirror images when they have the **same value** and the **left child of one mirrors the right child of the other**, and the other way round. So walk the left side and the right side **at the same time**, with a stack of **pairs**: start with the two children of the root; for a pair `(a, b)`, if both are missing it is fine, if only one is missing or the values differ it is not symmetric, and otherwise push `(a.left, b.right)` and `(a.right, b.left)`. No copy, and it stops at the first difference.

**Checking it.** The tests build symmetric trees by mirroring a random tree, break some of them by changing one value, compare with the mirror copy on 300 of them, and use two paths of 3,000 nodes (to the left and to the left: not mirrors; to the left and to the right: mirrors).

**Complexity.** O(n) time, O(depth or width) memory. Mistakes to avoid: pushing `(a.left, b.left)` (that checks that the two sides are **equal**, not mirrors), comparing only the values level by level (a missing child must match a missing child), and recursing on a path of thousands of nodes.''',
    hints=[
        r'''Two nodes mirror each other when they have the same value and the left child of one mirrors the right child of the other. Which pairs do you have to compare next?''',
        r'''Keep a stack of pairs of nodes. Start with the two children of the root.''',
        r'''For a pair `(a, b)`, push `(a.left, b.right)` and `(a.right, b.left)`. Both missing is fine; one missing is not.''',
    ],
),
P(
    slug='balanced-binary-tree', title='Balanced Binary Tree', topic='linked-lists-and-trees', difficulty='intermediate', module=LECTURE,
    description='Check whether a binary tree is height-balanced, meaning that at every node the heights of the two sides differ by at most 1, with one bottom-up pass that returns the height or -1.',
    related=[
        {'slug': 'tree-height', 'why': 'The height of a tree, which this problem needs for the two sides of every node.'},
        {'slug': 'sum-binary-tree-or-not', 'why': 'Another check that needs the answer of both sides before the node.'},
        {'slug': 'binary-tree-diameter', 'why': 'Another problem that returns a height and checks something at each node on the way up.'},
    ],
    statement=r'''Write `is_balanced(root)`, which returns `True` if a binary tree is **height-balanced**, and `False` otherwise. `TreeNode` is given: each node has a `val`, a `left` and a `right` (`None` when there is no child).

- A tree is height-balanced when **at every node** the heights of its left and right subtrees differ by **at most 1**. It is not enough to check the root.
- The height of an empty subtree is 0, and the height of a tree is the number of nodes on its longest path from the root down.
- An empty tree is balanced.
- The tests are at most 800 levels deep, so ordinary recursion is fine.

**Examples**

```python
#     3
#    / \
#   9   20
#      /  \
#     15   7
is_balanced(TreeNode(3, TreeNode(9), TreeNode(20, TreeNode(15), TreeNode(7))))   # True
#       1
#      / \
#     2   2
#    / \
#   3   3
#  / \
# 4   4
is_balanced(TreeNode(1, TreeNode(2, TreeNode(3, TreeNode(4), TreeNode(4)), TreeNode(3)), TreeNode(2)))   # False
```

In the tests a tree is written level by level, with `None` for a missing child.''',
    starter=NODE + r'''def is_balanced(root):
    """Return True if at every node the heights of the two sides differ by at most 1."""
    ...''',
    tests=HELPERS + r'''def ref_balanced(n):
    if n is None:
        return True
    return abs(ref_height(n.left) - ref_height(n.right)) <= 1 and ref_balanced(n.left) and ref_balanced(n.right)
assert is_balanced(tree([3, 9, 20, None, None, 15, 7])) is True
assert is_balanced(tree([1, 2, 2, 3, 3, None, None, 4, 4])) is False
assert is_balanced(None) is True
assert is_balanced(TreeNode(1)) is True
assert is_balanced(tree([1, 2])) is True
assert is_balanced(tree([1, 2, None, 3])) is False
assert is_balanced(tree([1, 2, 2, 3, None, None, 3, 4, None, None, 4])) is False
assert is_balanced(tree([1, 2, 3, 4, 5, 6, 7])) is True
assert is_balanced(tree([1, 2, 3, 4, None, None, 5])) is True
assert is_balanced(tree([1, 2, 3, 4, None, None, None, 5])) is False
for _ in range(300):
    t = random_tree(1 + rnd(14), 5)
    assert is_balanced(t) is ref_balanced(t), to_values(t)
assert is_balanced(perfect(13)) is True
deep = perfect(12)
node = deep
while node.right:
    node = node.right
node.right = TreeNode(0)
node.left = TreeNode(0, TreeNode(0))
assert is_balanced(deep) is ref_balanced(deep)
assert is_balanced(chain(800, "left")) is False, "a path of 800 nodes"
assert is_balanced(chain(2, "left")) is True''',
    solution=NODE + r'''def is_balanced(root):
    def go(n):
        # the height of the subtree, or -1 when something below is not balanced
        if n is None:
            return 0
        a = go(n.left)
        b = go(n.right)
        if a < 0 or b < 0 or abs(a - b) > 1:
            return -1
        return 1 + max(a, b)
    return go(root) >= 0''',
    explanation=r'''**The slow way.** At every node, find the height of both sides (a walk each), compare, and then check the two children the same way. It is right, but a node is walked again for every node above it: 90,114 looks on a full tree of 12 levels (4,095 nodes) in the lecture, and the work grows like `n * depth`.

**The observation.** A node can be judged only after both of its sides are, which is the postorder order. Let the check return the **height** of the subtree, and a special value, **-1**, for "something below is not balanced". At a node, with the answers `a` and `b` of its two sides: if either is -1, or they differ by more than 1, return -1; otherwise return `1 + max(a, b)`. One visit to each node.

**The trap.** It is not enough to compare the two heights at the root: a tree can be balanced at the root and unbalanced further down (`[1, 2, 2, 3, 3, None, None, 4, 4]` is not balanced at the node 2 on the left). Passing -1 up also stops the parents from taking a "failure" for a height.

**Checking it.** The tests compare with the slow version on 300 random trees with few nodes, check a full tree of 13 levels, a full tree with a small unbalanced spot at the bottom, and a path of 800 nodes.

**Complexity.** O(n) time, O(depth) memory. Mistakes to avoid: checking only the root, using the number of nodes in place of the height, and returning 0 for failure (0 is the height of an empty subtree).''',
    hints=[
        r'''To judge a node you need the heights of its two sides. Which walk finishes both sides first?''',
        r'''Let the function return the height of the subtree, and -1 when it is not balanced.''',
        r'''If either side returned -1, or the two heights differ by more than 1, return -1 up. Otherwise return `1 + max`.''',
    ],
),
P(
    slug='binary-tree-from-inorder-and-preorder', title='Binary Tree From Inorder And Preorder', topic='linked-lists-and-trees', difficulty='advanced', module=LECTURE,
    description='Build a binary tree from its preorder and inorder lists: the next preorder value is the root, and its position in the inorder list splits the left and right sides, found with a table of positions.',
    related=[
        {'slug': 'binary-tree-from-inorder-and-postorder', 'why': 'The same idea with the root taken from the end of the postorder list.'},
        {'slug': 'preorder-traversal', 'why': 'The list whose first value is the root of every subtree.'},
        {'slug': 'inorder-traversal', 'why': 'The list that splits a tree into its left side, the root and its right side.'},
    ],
    statement=r'''Write `build_from_pre_in(preorder, inorder)`, which builds the binary tree that has these two traversals and returns its root. `TreeNode` is given: each node has a `val`, a `left` and a `right` (`None` when there is no child).

- `preorder` and `inorder` are lists of the **same distinct values**: the preorder (node, left side, right side) and the inorder (left side, node, right side) of the same tree.
- Empty lists give `None`.
- The tests are at most 800 levels deep and have at most 17,000 nodes, so ordinary recursion is fine, but a solution that searches the inorder list again and again is slow.

**Examples**

```python
#     3
#    / \
#   9   20
#      /  \
#     15   7
root = build_from_pre_in([3, 9, 20, 15, 7], [9, 3, 15, 20, 7])
# root.val == 3, root.left.val == 9, root.right.val == 20, root.right.left.val == 15
build_from_pre_in([], [])   # None
```

In the tests the result is compared with the tree written level by level, with `None` for a missing child.''',
    starter=NODE + r'''def build_from_pre_in(preorder, inorder):
    """Return the root of the tree with this preorder and this inorder (None for empty lists)."""
    ...''',
    tests=HELPERS + r'''assert to_values(build_from_pre_in([3, 9, 20, 15, 7], [9, 3, 15, 20, 7])) == [3, 9, 20, None, None, 15, 7]
assert build_from_pre_in([], []) is None
assert to_values(build_from_pre_in([1], [1])) == [1]
assert to_values(build_from_pre_in([1, 2, 3], [3, 2, 1])) == [1, 2, None, 3]
assert to_values(build_from_pre_in([1, 2, 3], [1, 2, 3])) == [1, None, 2, None, 3]
assert to_values(build_from_pre_in([1, 2, 4, 5, 3, 6], [4, 2, 5, 1, 3, 6])) == [1, 2, 3, 4, 5, None, 6]
assert to_values(build_from_pre_in([-1, -2, -3], [-2, -1, -3])) == [-1, -2, -3]
for _ in range(300):
    t = relabel(random_tree(1 + rnd(14)))
    r = build_from_pre_in(ref_pre(t), ref_in(t))
    assert to_values(r) == to_values(t), to_values(t)
for side in ("left", "right"):
    path = relabel(chain(800, side))
    assert to_values(build_from_pre_in(ref_pre(path), ref_in(path))) == to_values(path), "a path of 800 nodes"
big = relabel(perfect(14))
r = build_from_pre_in(ref_pre(big), ref_in(big))
assert to_values(r) == to_values(big), "a full tree of 14 levels"
shuffled = relabel(random_tree(2000))
assert to_values(build_from_pre_in(ref_pre(shuffled), ref_in(shuffled))) == to_values(shuffled)''',
    solution=NODE + r'''def build_from_pre_in(preorder, inorder):
    where = {v: i for i, v in enumerate(inorder)}
    pos = 0
    def go(lo, hi):
        nonlocal pos
        if lo > hi:
            return None
        node = TreeNode(preorder[pos])
        pos += 1
        k = where[node.val]
        node.left = go(lo, k - 1)
        node.right = go(k + 1, hi)
        return node
    return go(0, len(inorder) - 1)''',
    explanation=r'''**The slow way.** The first value of the preorder is the root. Find it in the inorder list: everything before it is the left side and everything after it is the right side. Cut both lists and build each side the same way. It is right, but finding the root with a search costs the length of the list each time, and cutting copies the lists: 125,250 positions scanned for a path of 500 nodes in the lecture.

**The observation.** A table of **positions in the inorder list** (value to position) makes finding the root O(1). Walk down the **preorder list with one counter**: the next value is always the root of the next subtree, because preorder is node, left side, right side. Each call builds the tree of the inorder range `lo..hi`: take the next preorder value as the root, find its position `k`, build the **left side first** from `lo..k-1` (the next preorder values belong to it), and then the right side from `k+1..hi`. No slices, no search.

**Why the order of the two calls matters.** The preorder counter moves on as each side is built. The left side must be built before the right side, because in a preorder list the left side comes first.

**Checking it.** The tests compare the level-by-level list of the result with the original tree for 300 small random trees, paths of 800 nodes to each side, a full tree of 14 levels and a random tree of about 2,000 nodes.

**Complexity.** O(n) time and O(n) memory. Mistakes to avoid: building the right side first, searching the inorder list for every root, and mixing up the two lists.''',
    hints=[
        r'''Which value of the preorder list is the root of the whole tree? And where does that value sit in the inorder list?''',
        r'''Everything to the left of the root in the inorder list is the left side. Build it first, taking roots from the preorder list in order.''',
        r'''Make a dictionary from value to position in the inorder list, and walk down the preorder list with one counter.''',
    ],
),
P(
    slug='binary-tree-from-inorder-and-postorder', title='Binary Tree From Inorder And Postorder', topic='linked-lists-and-trees', difficulty='advanced', module=LECTURE,
    description='Build a binary tree from its inorder and postorder lists: the last unused postorder value is the root, and its position in the inorder list splits the sides, so the right side is built first.',
    related=[
        {'slug': 'binary-tree-from-inorder-and-preorder', 'why': 'The same idea with the root taken from the front of the preorder list.'},
        {'slug': 'postorder-traversal', 'why': 'The list whose last value is the root of every subtree.'},
        {'slug': 'inorder-traversal', 'why': 'The list that splits a tree into its left side, the root and its right side.'},
    ],
    statement=r'''Write `build_from_in_post(inorder, postorder)`, which builds the binary tree that has these two traversals and returns its root. `TreeNode` is given: each node has a `val`, a `left` and a `right` (`None` when there is no child).

- `inorder` and `postorder` are lists of the **same distinct values**: the inorder (left side, node, right side) and the postorder (left side, right side, node) of the same tree. Note the order of the arguments: **inorder first**.
- Empty lists give `None`.
- The tests are at most 800 levels deep and have at most 17,000 nodes, so ordinary recursion is fine, but a solution that searches the inorder list again and again is slow.

**Examples**

```python
#     3
#    / \
#   9   20
#      /  \
#     15   7
root = build_from_in_post([9, 3, 15, 20, 7], [9, 15, 7, 20, 3])
# root.val == 3, root.left.val == 9, root.right.val == 20, root.right.right.val == 7
build_from_in_post([], [])   # None
```

In the tests the result is compared with the tree written level by level, with `None` for a missing child.''',
    starter=NODE + r'''def build_from_in_post(inorder, postorder):
    """Return the root of the tree with this inorder and this postorder (None for empty lists)."""
    ...''',
    tests=HELPERS + r'''assert to_values(build_from_in_post([9, 3, 15, 20, 7], [9, 15, 7, 20, 3])) == [3, 9, 20, None, None, 15, 7]
assert build_from_in_post([], []) is None
assert to_values(build_from_in_post([1], [1])) == [1]
assert to_values(build_from_in_post([3, 2, 1], [3, 2, 1])) == [1, 2, None, 3]
assert to_values(build_from_in_post([1, 2, 3], [3, 2, 1])) == [1, None, 2, None, 3]
assert to_values(build_from_in_post([4, 2, 5, 1, 3, 6], [4, 5, 2, 6, 3, 1])) == [1, 2, 3, 4, 5, None, 6]
assert to_values(build_from_in_post([-2, -1, -3], [-2, -3, -1])) == [-1, -2, -3]
for _ in range(300):
    t = relabel(random_tree(1 + rnd(14)))
    r = build_from_in_post(ref_in(t), ref_post(t))
    assert to_values(r) == to_values(t), to_values(t)
for side in ("left", "right"):
    path = relabel(chain(800, side))
    assert to_values(build_from_in_post(ref_in(path), ref_post(path))) == to_values(path), "a path of 800 nodes"
big = relabel(perfect(14))
r = build_from_in_post(ref_in(big), ref_post(big))
assert to_values(r) == to_values(big), "a full tree of 14 levels"
shuffled = relabel(random_tree(2000))
assert to_values(build_from_in_post(ref_in(shuffled), ref_post(shuffled))) == to_values(shuffled)''',
    solution=NODE + r'''def build_from_in_post(inorder, postorder):
    where = {v: i for i, v in enumerate(inorder)}
    pos = len(postorder) - 1
    def go(lo, hi):
        nonlocal pos
        if lo > hi:
            return None
        node = TreeNode(postorder[pos])
        pos -= 1
        k = where[node.val]
        node.right = go(k + 1, hi)
        node.left = go(lo, k - 1)
        return node
    return go(0, len(inorder) - 1)''',
    explanation=r'''**The observation.** Postorder is left side, right side, node, so the **last** value of the list is the root. Find it in the inorder list, as in the preorder problem: before it is the left side, after it is the right side.

**Why the right side comes first.** Walk down the postorder list **from the end** with one counter. After the root, the values just before it belong to the **right side** (postorder is left, right, node, so read from the end it is node, right, left). So build the **right side first** from the inorder range `k+1..hi`, and then the left side from `lo..k-1`. Swapping the two calls builds a wrong tree.

**The same tools.** A table of positions in the inorder list for O(1) lookup, and index ranges instead of slices of the lists.

**Checking it.** The tests compare the level-by-level list of the result with the original tree for 300 small random trees, paths of 800 nodes to each side, a full tree of 14 levels and a random tree of about 2,000 nodes.

**Complexity.** O(n) time and O(n) memory. Mistakes to avoid: building the left side first, taking the root from the front of the postorder list, and the order of the arguments (the inorder comes first here).''',
    hints=[
        r'''Which value of the postorder list is the root? And where is it in the inorder list?''',
        r'''Walk down the postorder list from the end. The values just before the root belong to the right side, so build the right side first.''',
        r'''Use a dictionary from value to position in the inorder list, and index ranges instead of slices.''',
    ],
),
]
