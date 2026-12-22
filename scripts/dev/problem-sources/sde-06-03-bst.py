"""Day 64. Build with scripts/dev/code-problem-builder.py."""
LECTURE = 'sde-program/06-advanced-dsa-3/03-binary-search-trees-1/README.md'
NODE = '''class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


'''
SETUP = '''def make(a):
    if not a:
        return None
    m = len(a) // 2
    return TreeNode(a[m], make(a[:m]), make(a[m+1:]))

t = TreeNode(8, TreeNode(3, None, TreeNode(6)), TreeNode(10))
'''
B, F, O, C, R = 'sorted-array-to-balanced-bst floor-and-ceil-in-bst check-for-bst-with-one-child common-nodes-in-two-bst bst-nodes-in-a-range'.split()
PROBLEMS = []


def problem(slug, title, level, desc, signature, statement, examples, tests, body, hints, explanation, related):
    node = '' if slug == O else NODE
    header = node + 'def ' + signature + ':\n'
    if slug in (C, F, R):
        statement += '\n\nEach tree is a strict BST of distinct integer keys with at most 50,000 nodes. A missing link is `None`. Each `TreeNode` has `val`, `left` and `right`.'
    PROBLEMS.append(P(slug=slug, title=title, topic='linked-lists-and-trees', difficulty=level,
        module=LECTURE, description=desc, statement=statement + '\n\n**Examples**\n\n```python\n' + examples + '\n```',
        starter=header + '    ...', solution=header + body, tests=tests, hints=hints,
        explanation=explanation, related=related))


problem(B, 'Sorted Array To Balanced BST', 'beginner',
    'Build a search tree whose two child heights differ by at most one at every node.',
    'build_bst(values)',
    '''Write `build_bst(values)`. Given a strictly increasing list of up to 50,000 integers, return a `TreeNode` root containing each key once. Return `None` for an empty list. Leave the list intact.

Every left descendant must be smaller and every right descendant larger. At **every node**, left and right subtree heights must differ by at most one. Any shape meeting both rules is accepted. Aim for linear time.''',
    '''build_bst([])        # None
build_bst([2, 5, 9]) # root 5, children 2 and 9
build_bst([1, 2])    # either key can be root''',
    '''def accepts(values):
    original = values[:]
    root = build_bst(values)
    order, seen = [], set()
    def height(node):
        if node is None:
            return 0
        if not isinstance(node, TreeNode) or id(node) in seen:
            raise AssertionError("Expected a fresh TreeNode at each position")
        seen.add(id(node))
        a = height(node.left)
        order.append(node.val)
        b = height(node.right)
        if abs(a-b) > 1:
            raise AssertionError("Unbalanced at " + str(node.val))
        return 1 + max(a, b)
    height(root)
    return order == original == values
assert build_bst([]) is None
assert accepts([2, 5, 9])
assert accepts([1, 2])
assert accepts([0])
assert accepts([-7, -2, 0, 11])
assert accepts(list(range(10)))
assert accepts(list(range(-30, 31)))
assert accepts(list(range(50000)))''',
    '''    def build(lo, hi):
        if lo >= hi:
            return None
        mid = (lo + hi) // 2
        return TreeNode(values[mid], build(lo, mid), build(mid + 1, hi))
    return build(0, len(values))''',
    ['Which key leaves roughly half the values on each side?', 'Use a half-open interval of indices.', 'Exclude the chosen midpoint from both child intervals.'],
    '''The middle key splits the remaining values into two groups whose sizes differ by at most one. Repeating the split gives subtrees of equal height or one level apart. The left indices hold smaller keys, the right indices larger ones. With indices each key costs one allocation and constant extra work, so time is O(n) and the call stack uses O(log n) space. Slicing would copy values at every level.''', ['validate-binary-search-tree', O])


problem(F, 'Floor and Ceil in BST', 'intermediate',
    'Find the available keys immediately below and above each request, including exact matches.',
    'bounds(root, queries)',
    '''Write `bounds(root, queries)`. Return a list of **tuples** in query order, preserving repeats. For each integer x, return the greatest key ≤ x and the smallest key ≥ x. Use `None` independently for each missing side. There are at most 10,000 queries. Try one root-to-leaf walk per query.''',
    '''t = TreeNode(5, TreeNode(2), TreeNode(9))
bounds(t, [4, 5])  # [(2, 5), (5, 5)]
bounds(t, [11])    # [(9, None)]
bounds(None, [2])  # [(None, None)]''',
    SETUP + '''a = make([2,5,9])
assert bounds(a,[4,5]) == [(2,5),(5,5)]
assert bounds(a,[11]) == [(9,None)]
assert bounds(None,[2]) == [(None,None)]
assert bounds(t,[]) == []
assert bounds(t,[7,2,7,8,12]) == [(6,8),(None,3),(6,8),(8,8),(10,None)]
assert bounds(make([-9,-1,0]),[-1,-10,-5,1]) == [(-1,-1),(None,-9),(-9,-1),(0,None)]
assert bounds(TreeNode(0),[-1,0,1]) == [(None,0),(0,0),(0,None)]
assert bounds(make(list(range(0,40000,2))),list(range(1,20000,2))) == [(x-1,x+1) for x in range(1,20000,2)]''',
    '''    result = []
    for x in queries:
        node = root
        lo = hi = None
        while node:
            if node.val == x:
                lo = hi = x
                break
            if node.val < x:
                lo = node.val
                node = node.right
            else:
                hi = node.val
                node = node.left
        result.append((lo, hi))
    return result''',
    ['What if the requested key already exists?', 'A right turn gives a lower candidate. A left turn gives an upper one.', 'Reset both candidates at the start of every query.'],
    '''At a key below x, its left subtree cannot improve that key as a floor. Save the key and turn right. The symmetric rule tightens the ceil. Equality settles both. With q queries and h levels this takes O(q(h+1)) time and O(1) working space beyond the output. On a long chain with many queries, consider an inorder array and binary search.''', [R, B])


problem(O, 'Check for BST with One Child', 'beginner',
    'Decide whether a preorder can come from a strict search tree with no branching.',
    'one_child(pre)',
    '''Write `one_child(pre)`. Given up to 100,000 integers, return a boolean. Could this be the preorder (root, left, right) of a strict BST where every non-leaf has exactly one child? Empty and single-node trees qualify. Duplicates and impossible preorders must return `False`. Aim for a single pass with constant extra space.''',
    '''one_child([8, 3, 6, 4]) # True
one_child([8, 3, 10])   # False
one_child([2, 2])       # False''',
    '''assert one_child([8,3,6,4]) is True
assert one_child([8,3,10]) is False
assert one_child([2,2]) is False
assert one_child([]) is True
assert one_child([7]) is True
assert one_child([8,3,9,4]) is False
assert one_child([8,3,6,3]) is False
assert one_child([-2,3,0,1]) is True
assert one_child([10,5,7,6,8]) is False
assert one_child(list(range(100000))) is True
assert one_child(list(range(100000,0,-1))) is True''',
    '''    low, high = float("-inf"), float("inf")
    for i in range(1, len(pre)):
        parent, child = pre[i-1], pre[i]
        if child < parent:
            high = parent
        else:
            low = parent
        if not low < child < high:
            return False
    return True''',
    ['Draw a tree with no fork. What comes immediately after a parent?', 'Keep the allowed interval for the rest of the chain.', 'Each move tightens one end of the interval. Test both strict bounds.'],
    '''In a chain, every next key must be the current node’s only child. Going left puts every subsequent key below the parent. Going right puts every subsequent key above it. A failed bound makes that chain impossible. If all checks pass, connecting consecutive keys constructs a witness. O(n) time and O(1) extra space.''', [B, 'validate-binary-search-tree'])


problem(C, 'Common Nodes in Two BST', 'intermediate',
    'Sum shared keys even when two trees have different shapes.',
    'common_sum(first, second)',
    '''Write `common_sum(first, second)`. Return the exact integer sum of keys present in both trees. Count each shared key once, including negative keys. Return zero for no matches. Try to avoid storing all keys.''',
    '''a = TreeNode(5, TreeNode(2), TreeNode(9))
b = TreeNode(2, None, TreeNode(9))
common_sum(a, b)     # 11
common_sum(a, None)  # 0''',
    SETUP + '''assert common_sum(make([2,5,9]),TreeNode(2,None,TreeNode(9))) == 11
assert common_sum(t,None) == 0
assert common_sum(None,t) == 0
assert common_sum(t,t) == 27
assert common_sum(t,make([1,4,7,9])) == 0
assert common_sum(make([-8,-2,0,10]),make([-8,0,5])) == -8
assert common_sum(TreeNode(10**14),TreeNode(10**14)) == 10**14
assert common_sum(make([1,5,10,15]),make([-4,5,6,12,15,21])) == 20
assert common_sum(make(list(range(20000))),make(list(range(0,30000,3)))) == sum(range(0,20000,3))''',
    '''    def keys(node):
        stack = []
        while stack or node:
            while node:
                stack.append(node)
                node = node.left
            node = stack.pop()
            yield node.val
            node = node.right

    a, b = keys(first), keys(second)
    x, y = next(a, None), next(b, None)
    total = 0
    while x is not None and y is not None:
        if x < y:
            x = next(a, None)
        elif y < x:
            y = next(b, None)
        else:
            total += x
            x, y = next(a, None), next(b, None)
    return total''',
    ['Which traversal gives a sorted stream?', 'When one key is smaller, can it ever match a later key in the other stream?', 'Advance both streams on equality and stop when either runs out.'],
    '''Inorder yields increasing keys. If x < y, every remaining key on the second side is at least y, so x can be discarded. On equality add once and consume both. Each node enters and leaves a stack once. Time is O(n + m), with O(h₁ + h₂) stack space. A zero key is a real value, so check explicitly for exhaustion.''', [R,F])


problem(R, 'BST nodes in a range', 'intermediate',
    'Count inclusive matches while skipping subtrees that cannot contain an answer.',
    'count_range(root, low, high)',
    '''Write `count_range(root, low, high)`. Return the number of keys in the closed interval [low, high]. Both endpoints are integers and both count. Return zero for an empty tree or a reversed interval. Use the ordering to skip irrelevant subtrees.''',
    '''t = TreeNode(5, TreeNode(2), TreeNode(9))
count_range(t, 2, 5)  # 2
count_range(t, 5, 5)  # 1
count_range(t, 6, 8)  # 0''',
    SETUP + '''a = make([2,5,9])
assert count_range(a,2,5) == 2
assert count_range(a,5,5) == 1
assert count_range(a,6,8) == 0
assert count_range(None,-2,5) == 0
assert count_range(t,10,3) == 0
assert count_range(t,4,10) == 3
assert count_range(t,3,7) == 2
assert count_range(make([-7,-2,0,12]),-8,0) == 3
assert count_range(make(list(range(50000))),0,49999) == 50000
assert count_range(make(list(range(50000))),34000,34002) == 3''',
    '''    if low > high:
        return 0
    todo = [root] if root else []
    count = 0
    while todo:
        node = todo.pop()
        if low <= node.val <= high:
            count += 1
        if node.val > low and node.left:
            todo.append(node.left)
        if node.val < high and node.right:
            todo.append(node.right)
    return count''',
    ['Start with a traversal that counts matching keys.', 'If the node equals the lower bound, can any smaller key qualify?', 'Count with inclusive comparisons and explore children with strict comparisons.'],
    '''At or below low the entire left subtree is too small. At or above high the entire right subtree is too large. Every match and at most two boundary paths are visited, so the cost is O(h + k) for k matches, O(n) in the worst case. Depth-first search keeps O(h) pending nodes. Add one per match even when its key is negative.''', [F,C])

