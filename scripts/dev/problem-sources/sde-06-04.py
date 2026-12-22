# Day 65. Build with scripts/dev/code-problem-builder.py.
PROBLEMS = [
    P(
        slug='recover-binary-search-tree',
        title='Recover Binary Search Tree',
        topic='linked-lists-and-trees',
        module='sde-program/06-advanced-dsa-3/04-binary-search-trees-2/README.md',
        difficulty='advanced',
        description='Identify the two keys exchanged in an otherwise ordered tree.',
        statement=r'''Write `swapped(root)`. Exactly two different nodes of a strict BST exchanged values. Return the two misplaced values in ascending order as a list. Leave the tree unchanged. The input always has at least two keys.

A `TreeNode` holds an integer `val` and links `left` and `right`. Missing links are `None`. Trees have at most 10,000 nodes and depth at most 250.

**Examples**

```python
a = TreeNode(2, TreeNode(3), TreeNode(1))
swapped(a)  # [1, 3]
swapped(TreeNode(3, None, TreeNode(1))) # [1, 3]
```''',
        starter=r'''class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def swapped(root):
    ...''',
        tests=r'''N = TreeNode
t = N(8, N(3, N(1), N(6)), N(10, None, N(14)))
a = N(2,N(3),N(1))
assert swapped(a) == [1,3]
assert (a.left.val,a.right.val) == (3,1)
assert swapped(N(3,None,N(1))) == [1,3]
assert swapped(N(0,N(1))) == [0,1]
assert swapped(N(6,N(3,N(1),N(8)),N(10))) == [6,8]
assert swapped(N(8,N(3,N(14),N(6)),N(10,None,N(1)))) == [1,14]
assert swapped(N(-4,N(-1),N(-9))) == [-9,-1]
assert swapped(N(4,N(6,N(1),N(3)),N(2,N(5),N(7)))) == [2,6]
def all_pairs():
    for i in range(10):
        for j in range(i+1,10):
            keys=list(range(10))
            keys[i],keys[j]=keys[j],keys[i]
            p=None
            for v in reversed(keys):
                p=N(v,None,p)
            if swapped(p)!=[i,j]: return False
    return True
assert all_pairs()''',
        solution=r'''class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def swapped(root):
    stack = []
    prev = first = last = None
    while root or stack:
        while root:
            stack.append(root)
            root = root.left
        root = stack.pop()
        if prev is not None and prev > root.val:
            if first is None:
                first = prev
            last = root.val
        prev = root.val
        root = root.right
    return [last, first]''',
        hints=['Read the tree in sorted order using inorder.', 'Mark every adjacent descent.', 'Keep the left value of the first descent and the right value of the last.'],
        explanation='Swapping adjacent ranks creates one drop. Separated ranks create two drops. The first large and last small endpoints give the original pair, even with a zero key. A stack streams the sequence in O(n) time and O(h) space.',
    ),
    P(
        slug='distance-between-nodes-of-bst',
        title='Distance between Nodes of BST',
        topic='linked-lists-and-trees',
        module='sde-program/06-advanced-dsa-3/04-binary-search-trees-2/README.md',
        difficulty='intermediate',
        description='Count edges between keys in a strict binary search tree.',
        statement=r'''Write `distance(root, a, b)`. Return the edge distance between integer keys a and b in a strict BST. Return -1 if either is absent. Equal keys have distance zero only if present. The root may be empty.

A `TreeNode` holds an integer `val` and links `left` and `right`. Missing links are `None`. Trees have at most 10,000 nodes and depth at most 250.

**Examples**

```python
t = TreeNode(5, TreeNode(1), TreeNode(9))
distance(t, 9, 1)  # 2
distance(t, 5, 7)  # -1
```''',
        starter=r'''class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def distance(root, a, b):
    ...''',
        tests=r'''N = TreeNode
t = N(8, N(3, N(1), N(6)), N(10, None, N(14)))
a=N(5,N(1),N(9))
assert distance(a,9,1)==2
assert distance(a,5,7)==-1
assert distance(t,1,6)==2
assert distance(t,6,14)==4
assert distance(t,3,6)==1
assert distance(t,14,14)==0
assert distance(t,7,7)==-1
assert distance(None,1,2)==-1
assert distance(t,2,14)==-1
assert distance(N(-1,N(-3),N(0)),0,-3)==2''',
        solution=r'''class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def distance(root, a, b):
    lo, hi = sorted((a, b))
    p = root
    while p and not lo <= p.val <= hi:
        p = p.left if p.val > hi else p.right
    steps = 0
    for x in (lo, hi):
        q = p
        while q and q.val != x:
            q = q.left if x < q.val else q.right
            steps += 1
        if q is None:
            return -1
    return steps''',
        hints=['Common edges above the fork do not count.', 'Stop at the first key between the two targets, inclusive.', 'Search for both keys starting there and detect missing links.'],
        explanation='The first split is the lowest common ancestor when both keys exist. Each edge below it belongs to exactly one of the two walks. Confirm both endpoints. Three bounded walks take O(h) time and O(1) extra space.',
    ),
]
