# Day 67. Build with scripts/dev/code-problem-builder.py.
PROBLEMS = [
    P(
        slug='deserialize-binary-tree',
        title='Deserialize Binary Tree',
        topic='linked-lists-and-trees',
        module='sde-program/06-advanced-dsa-3/06-problems-on-trees-2/README.md',
        difficulty='intermediate',
        description='Rebuild every left and right link from a complete level-order record.',
        statement=r'''Write `decode(values)`. Return the root of the reconstructed tree. Input is always well formed. Use a level-order list with -1 for a missing link. Real keys are nonnegative. An empty tree is []. Write the root, then exactly two child slots, left before right, for each real node in queue order. Keep all trailing -1 slots. Missing links never receive children.

A `TreeNode` holds an integer `val` and links `left` and `right`. Missing links are `None`. Trees have at most 10,000 nodes and depth at most 250.

**Examples**

```python
decode([])  # None
decode([5,-1,2,-1,-1]).right.val  # 2
```''',
        starter=r'''class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def decode(values):
    ...''',
        tests=r'''N = TreeNode
t = N(8, N(3, N(1), N(6)), N(10, None, N(14)))
def shape(p):
    return (p.val,shape(p.left),shape(p.right)) if p else None
assert decode([]) is None
assert shape(decode([5,-1,2,-1,-1]))==shape(N(5,None,N(2)))
assert shape(decode([0,-1,-1]))==shape(N(0))
assert shape(decode([1,2,-1,-1,-1]))==shape(N(1,N(2)))
assert shape(decode([1,2,3,-1,4,5,-1,-1,-1,-1,-1]))==shape(N(1,N(2,None,N(4)),N(3,N(5))))
assert shape(decode([3,3,3,-1,-1,-1,-1]))==shape(N(3,N(3),N(3)))
assert shape(decode([8,3,10,1,6,-1,14,-1,-1,-1,-1,-1,-1]))==shape(t)''',
        solution=r'''class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def decode(values):
    from collections import deque
    if not values:
        return None
    root = TreeNode(values[0])
    q = deque([root])
    it = iter(values[1:])
    while q:
        p = q.popleft()
        for side in ('left', 'right'):
            x = next(it)
            if x != -1:
                child = TreeNode(x)
                setattr(p, side, child)
                q.append(child)
    return root''',
        hints=['Each real parent consumes two slots.', 'Queue only the children you create.', 'A zero is a real value.'],
        explanation='The queue and input cursor stay synchronized because only real nodes supply pairs. Read the next two tokens in order and attach children before enqueuing them. O(n) time and O(n) auxiliary space including the list slice.',
    ),
    P(
        slug='serialize-level-order-tree',
        title='Serialize Binary Tree',
        topic='linked-lists-and-trees',
        module='sde-program/06-advanced-dsa-3/06-problems-on-trees-2/README.md',
        difficulty='intermediate',
        description='Save the shape of a sparse tree as well as its values.',
        statement=r'''Write `encode(root)`. Return a new list without modifying the input. Use a level-order list with -1 for a missing link. Real keys are nonnegative. An empty tree is []. Write the root, then exactly two child slots, left before right, for each real node in queue order. Keep all trailing -1 slots. Missing links never receive children.

A `TreeNode` holds an integer `val` and links `left` and `right`. Missing links are `None`. Trees have at most 10,000 nodes and depth at most 250.

**Examples**

```python
encode(None)  # []
encode(TreeNode(0))  # [0, -1, -1]
```''',
        starter=r'''class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def encode(root):
    ...''',
        tests=r'''N = TreeNode
t = N(8, N(3, N(1), N(6)), N(10, None, N(14)))
assert encode(None)==[]
assert encode(N(0))==[0,-1,-1]
assert encode(N(5,None,N(2)))==[5,-1,2,-1,-1]
assert encode(N(5,N(2)))==[5,2,-1,-1,-1]
assert encode(N(7,N(7),N(7)))==[7,7,7,-1,-1,-1,-1]
assert encode(t)==[8,3,10,1,6,-1,14,-1,-1,-1,-1,-1,-1]
assert encode(N(1,N(2,None,N(4)),N(3,N(5))))==[1,2,3,-1,4,5,-1,-1,-1,-1,-1]
assert t.right.right.val==14''',
        solution=r'''class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def encode(root):
    from collections import deque
    if root is None:
        return []
    q = deque([root])
    out = [root.val]
    while q:
        p = q.popleft()
        for child in (p.left, p.right):
            out.append(child.val if child else -1)
            if child:
                q.append(child)
    return out''',
        hints=['Two trees can share the same real values in BFS order.', 'Emit both child slots even for a leaf.', 'Enqueue only real children.'],
        explanation='Each real node emits two slots. Together with the root that is 2n + 1 integers for a nonempty tree. Preserving holes keeps right children on the right. O(n) time and O(width) queue space beyond the output.',
    ),
    P(
        slug='odd-and-even-levels',
        title='Odd and Even Levels',
        topic='linked-lists-and-trees',
        module='sde-program/06-advanced-dsa-3/06-problems-on-trees-2/README.md',
        difficulty='beginner',
        description='Subtract even-level values from odd-level values with the root on level one.',
        statement=r'''Write `level_difference(root)`. Return the signed sum of odd levels minus the sum of even levels. Number the root 1. Include negative values and return 0 for an empty tree.

A `TreeNode` holds an integer `val` and links `left` and `right`. Missing links are `None`. Trees have at most 10,000 nodes and depth at most 250.

**Examples**

```python
level_difference(TreeNode(7)) # 7
level_difference(None)        # 0
```''',
        starter=r'''class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def level_difference(root):
    ...''',
        tests=r'''N = TreeNode
t = N(8, N(3, N(1), N(6)), N(10, None, N(14)))
assert level_difference(N(7))==7
assert level_difference(None)==0
assert level_difference(t)==16
assert level_difference(N(0,N(-4),N(1)))==3
assert level_difference(N(1,N(9)))==-8
assert level_difference(N(3,N(4,None,N(5,N(6)))))==-2
assert level_difference(N(-1,N(-1),N(-1)))==1''',
        solution=r'''class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def level_difference(root):
    from collections import deque
    q = deque([root] if root else [])
    total, sign = 0, 1
    while q:
        for _ in range(len(q)):
            p = q.popleft()
            total += sign * p.val
            if p.left:
                q.append(p.left)
            if p.right:
                q.append(p.right)
        sign = -sign
    return total''',
        hints=['What sign should the root receive?', 'Freeze the queue length before starting a level.', 'Flip the sign only after the entire level.'],
        explanation='The queue begins each round with exactly one depth. Its original length prevents children from joining the same round. Each node is processed once, taking O(n) time and O(width) storage.',
    ),
    P(
        slug='equal-tree-partition',
        title='Equal Tree Partition',
        topic='linked-lists-and-trees',
        module='sde-program/06-advanced-dsa-3/06-problems-on-trees-2/README.md',
        difficulty='intermediate',
        description='Find whether one edge can separate two equal sums.',
        statement=r'''Write `can_split(root)`. Return a boolean. Remove exactly one existing edge. Both resulting components must be nonempty and have the same sum of integer keys. Negative values are allowed. Empty trees and singletons return False.

A `TreeNode` holds an integer `val` and links `left` and `right`. Missing links are `None`. Trees have at most 10,000 nodes and depth at most 250.

**Examples**

```python
can_split(TreeNode(0))              # False
can_split(TreeNode(3, TreeNode(3))) # True
```''',
        starter=r'''class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def can_split(root):
    ...''',
        tests=r'''N = TreeNode
t = N(8, N(3, N(1), N(6)), N(10, None, N(14)))
assert can_split(N(0)) is False
assert can_split(N(3,N(3))) is True
assert can_split(None) is False
assert can_split(N(0,N(0))) is True
assert can_split(N(0,N(1),N(-1))) is False
assert can_split(N(-2,None,N(-2))) is True
assert can_split(N(1,N(2))) is False
assert can_split(N(2,N(1))) is False
assert can_split(N(5,N(10),N(10,N(2),N(3)))) is True
assert can_split(N(1,N(-1,N(3)),N(1))) is True''',
        solution=r'''class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def can_split(root):
    parts = []
    def total(p):
        if not p:
            return 0
        value = p.val + total(p.left) + total(p.right)
        if p is not root:
            parts.append(value)
        return value
    whole = total(root)
    return any(2 * value == whole for value in parts)''',
        hints=['Every edge has one child endpoint.', 'The child subtree becomes one complete component.', 'Exclude the root and missing children even when the total is zero.'],
        explanation='Cutting above a child with sum s leaves total − s on the other side. Compare 2s with the total using integers. Each proper subtree gives one legal cut. Time and storage are O(n).',
    ),
    P(
        slug='next-pointer-binary-tree',
        title='Next Pointer Binary Tree',
        topic='linked-lists-and-trees',
        module='sde-program/06-advanced-dsa-3/06-problems-on-trees-2/README.md',
        difficulty='beginner',
        description='Link each node to the next real node on the same level.',
        statement=r'''Write `connect(root)`. Set each node’s `next` field to the next node on its level in left-to-right order or None at the end. Overwrite stale links. Keep the original nodes and child links. Return the original root or None.

A `TreeNode` holds an integer `val` and links `left` and `right`. Missing links are `None`. Trees have at most 10,000 nodes and depth at most 250.

**Examples**

```python
t = TreeNode(1, TreeNode(2), TreeNode(3))
connect(t).left.next.val  # 3
connect(None)             # None
```''',
        starter=r'''class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right
        self.next = None


def connect(root):
    ...''',
        tests=r'''N = TreeNode
t = N(8, N(3, N(1), N(6)), N(10, None, N(14)))
a=N(1,N(2),N(3))
assert connect(a).left.next is a.right
assert connect(None) is None
t.next=t.left
t.right.next=t
assert connect(t) is t
assert t.next is None and t.right.next is None
assert t.left.left.next is t.left.right
assert t.left.right.next is t.right.right
assert t.right.right.next is None
b=N(1,N(2,None,N(4)),N(2,N(4)))
assert connect(b).left.right.next is b.right.left''',
        solution=r'''class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right
        self.next = None


def connect(root):
    from collections import deque
    q = deque([root] if root else [])
    while q:
        prev = None
        for _ in range(len(q)):
            p = q.popleft()
            if prev:
                prev.next = p
            prev = p
            if p.left:
                q.append(p.left)
            if p.right:
                q.append(p.right)
        prev.next = None
    return root''',
        hints=['Adjacent nodes may have different parents.', 'Keep the last visited node of the current level.', 'Clear the tail on every level.'],
        explanation='BFS visits a level in horizontal order, even across gaps. Set the previous neighbor when the next node arrives and terminate the last link explicitly. O(n) time and O(width) queue space.',
    ),
]
