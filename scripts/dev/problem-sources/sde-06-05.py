# Day 66. Build with scripts/dev/code-problem-builder.py.
PROBLEMS = [
    P(
        slug='node-distance-c-in-binary-tree',
        title='Node distance C in binary tree',
        topic='linked-lists-and-trees',
        module='sde-program/06-advanced-dsa-3/05-lca-and-problems-on-trees/README.md',
        difficulty='advanced',
        description='Find every key exactly c edges from a target in an unordered binary tree.',
        statement=r'''Write `at_distance(root, target, c)`. Values are distinct integers. Return a sorted list of all keys exactly c edges from the target value. You may walk up or down. Return [] for a missing target or an empty result. The integer c is nonnegative.

A `TreeNode` holds an integer `val` and links `left` and `right`. Missing links are `None`. Trees have at most 10,000 nodes and depth at most 250.

**Examples**

```python
t = TreeNode(5, TreeNode(1), TreeNode(9))
at_distance(t, 1, 2)  # [9]
at_distance(t, 5, 0)  # [5]
```''',
        starter=r'''class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def at_distance(root, target, c):
    ...''',
        tests=r'''N = TreeNode
t = N(8, N(3, N(1), N(6)), N(10, None, N(14)))
a=N(5,N(1),N(9))
assert at_distance(a,1,2)==[9]
assert at_distance(a,5,0)==[5]
assert at_distance(t,3,1)==[1,6,8]
assert at_distance(t,6,2)==[1,8]
assert at_distance(t,1,4)==[14]
assert at_distance(t,4,0)==[]
assert at_distance(None,2,1)==[]
assert at_distance(t,8,5)==[]
assert at_distance(N(1,N(8),N(-4)),1,1)==[-4,8]''',
        solution=r'''class TreeNode:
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
    return sorted(p.val for p in layer)''',
        hints=['A downward traversal misses cousins.', 'Record each parent before starting at the target.', 'Expand one whole layer at a time and mark nodes when adding them.'],
        explanation='Parent links turn the tree into an undirected graph. A breadth-first layer represents one exact distance. Marking on discovery prevents backtracking. For k returned keys the cost is O(n + k log k) time and O(n) space including the parent map.',
    ),
    P(
        slug='max-sum-path-in-binary-tree',
        title='Max Sum Path in Binary Tree',
        topic='dynamic-programming',
        module='sde-program/06-advanced-dsa-3/05-lca-and-problems-on-trees/README.md',
        difficulty='intermediate',
        description='Find the largest sum on a nonempty simple path with arbitrary endpoints.',
        statement=r'''Write `max_path(root)`. The tree is nonempty. Return the largest sum of node values along a path that never revisits a node. Both endpoints may be anywhere. A single node is legal. Values may be negative.

A `TreeNode` holds an integer `val` and links `left` and `right`. Missing links are `None`. Trees have at most 10,000 nodes and depth at most 250.

**Examples**

```python
t = TreeNode(-4, TreeNode(2), TreeNode(6))
max_path(t)           # 6
max_path(TreeNode(-9)) # -9
```''',
        starter=r'''class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def max_path(root):
    ...''',
        tests=r'''N = TreeNode
t = N(8, N(3, N(1), N(6)), N(10, None, N(14)))
assert max_path(N(-4,N(2),N(6)))==6
assert max_path(N(-9))==-9
assert max_path(N(-9,N(-2),N(-6)))==-2
assert max_path(N(-10,N(9),N(20,N(15),N(7))))==42
assert max_path(t)==41
assert max_path(N(0,N(-2)))==0
assert max_path(N(9,N(4,N(8),N(7)),N(1)))==22
assert max_path(N(-5,N(10),N(10)))==15''',
        solution=r'''class TreeNode:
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
    return best''',
        hints=['Every path has a highest node.', 'Two arms may meet there, but only one arm can extend upward.', 'Initialize the best with a real key for all-negative trees.'],
        explanation='At each highest node combine both positive gains to score a complete path. Return only the stronger arm, since a parent would otherwise create a fork. Postorder takes O(n) time and O(h) stack space.',
    ),
    P(
        slug='boundary-traversal-of-binary-tree',
        title='Boundary Traversal Of Binary Tree',
        topic='linked-lists-and-trees',
        module='sde-program/06-advanced-dsa-3/05-lca-and-problems-on-trees/README.md',
        difficulty='intermediate',
        description='Walk the outer boundary anticlockwise without repeating corner nodes.',
        statement=r'''Write `boundary(root)`. Return a list starting with the root, then non-leaves on the left boundary starting at root.left (prefer left, otherwise right), all leaves from left to right, then non-leaves on the right boundary starting at root.right in reverse (prefer right, otherwise left). Include each node once even if values repeat. An empty tree gives [].

A `TreeNode` holds an integer `val` and links `left` and `right`. Missing links are `None`. Trees have at most 10,000 nodes and depth at most 250.

**Examples**

```python
t = TreeNode(2, TreeNode(5), TreeNode(7))
boundary(t)  # [2, 5, 7]
boundary(TreeNode(2))  # [2]
```''',
        starter=r'''class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def boundary(root):
    ...''',
        tests=r'''N = TreeNode
t = N(8, N(3, N(1), N(6)), N(10, None, N(14)))
assert boundary(N(2,N(5),N(7)))==[2,5,7]
assert boundary(N(2))==[2]
assert boundary(None)==[]
assert boundary(t)==[8,3,1,6,14,10]
assert boundary(N(1,None,N(2,None,N(3))))==[1,3,2]
assert boundary(N(1,N(2,None,N(3))))==[1,2,3]
assert boundary(N(1,N(1),N(1)))==[1,1,1]
assert boundary(N(1,N(2,None,N(3,N(4))),N(5,N(6,None,N(7)))))==[1,2,3,4,7,6,5]''',
        solution=r'''class TreeNode:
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
    return out + right[::-1]''',
        hints=['Give each corner one owner.', 'Exclude leaves from both side walks.', 'Reverse only the right boundary and take the root once.'],
        explanation='The root, the two non-leaf sides and the leaves are disjoint by construction. A left-first walk orders leaves correctly. Time O(n), extra space O(h) beyond the result. A set of values would incorrectly merge distinct nodes.',
    ),
]
