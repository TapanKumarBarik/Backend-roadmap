# SDE Program, track 05, lecture 55 (Linked List 3). The problem map sets eight coding problems for this lecture's day (Day 56): Copy List, Palindrome List, Add Two Numbers as Lists, Flatten a linked list,
# Swap List Nodes in pairs, LRU Cache, Clone a Linked List and Merge K Sorted Lists. Four are on the site already (palindrome-linked-list, add-two-numbers, lru-cache and merge-k-sorted-lists); Copy List and
# Clone a Linked List are one problem (a list whose nodes also have a random pointer), written here as copy-list-with-random-pointer; Flatten a linked list and Swap List Nodes in pairs are new. The map gives a
# one-line description and not a statement, so ours are our own: the copy has all new nodes and its random pointers point at the new nodes, the flattened list is linked by down (every next is None) and keeps the
# old nodes, and the pairs are swapped by relinking, never by giving nodes new values. Every answer is checked against a slow version on small lists.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-05-11-linked-list-3.py
LECTURE = 'sde-program/05-advanced-dsa-2/11-linked-list-3/README.md'

_NODE = r'''class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next


'''

_HELPERS = r'''def build(values):
    head = None
    for value in reversed(values):
        head = ListNode(value, head)
    return head


def to_list(node):
    out = []
    while node is not None and len(out) < 10_000:
        out.append(node.val)
        node = node.next
    return out


def nodes_of(head):
    out = []
    while head is not None and len(out) < 10_000:
        out.append(head)
        head = head.next
    return out


'''

_RNODE = r'''class Node:
    def __init__(self, val=0, next=None, random=None):
        self.val = val
        self.next = next
        self.random = random


'''

_RHELPERS = r'''def make(values, picks):
    """Nodes holding `values`, linked in order; node i's random is node picks[i], or None."""
    nodes = [Node(value) for value in values]
    for i, node in enumerate(nodes):
        if i + 1 < len(nodes):
            node.next = nodes[i + 1]
        node.random = None if picks[i] is None else nodes[picks[i]]
    return (nodes[0] if nodes else None), nodes


def chain(head):
    out = []
    while head is not None and len(out) < 10_000:
        out.append(head)
        head = head.next
    return out


def shape(head):
    nodes = chain(head)
    index = {id(node): i for i, node in enumerate(nodes)}
    return [(node.val, None if node.random is None else index.get(id(node.random), "outside")) for node in nodes]


'''

_DNODE = r'''class Node:
    def __init__(self, val=0, next=None, down=None):
        self.val = val
        self.next = next
        self.down = down


'''

_DHELPERS = r'''def build_columns(columns):
    """One column per list of values (each sorted); each column's top node is linked to the next one by next."""
    tops = []
    for values in columns:
        top = None
        for value in reversed(values):
            top = Node(value, None, top)
        tops.append(top)
    for i in range(len(tops) - 1):
        tops[i].next = tops[i + 1]
    return (tops[0] if tops else None), tops


def down_nodes(head):
    out = []
    while head is not None and len(out) < 10_000:
        out.append(head)
        head = head.down
    return out


def all_nodes(tops):
    out = []
    for top in tops:
        out.extend(down_nodes(top))
    return out


'''

PROBLEMS = [
P(
    slug='swap-list-nodes-in-pairs', title='Swap List Nodes in pairs', topic='linked-lists-and-trees', difficulty='beginner', module=LECTURE,
    description='Swap every two adjacent nodes of a singly linked list by relinking them, with a dummy node in front and a pointer to the node before each pair; the nodes change places and no value is copied.',
    related=[
        {'slug': 'k-reverse-linked-list', 'why': 'The same relinking of a group with a node before it, for groups of k nodes instead of 2.'},
        {'slug': 'reverse-linked-list', 'why': 'The same turning round of next pointers, for the whole list.'},
        {'slug': 'delete-middle-node', 'why': 'Another change of a few links, with a pointer kept behind the node to change.'},
    ],
    statement=r'''Write `swap_pairs(head)`, which swaps every two **adjacent** nodes of a singly linked list and returns the new head. `ListNode` is given: each node has a `val` and a `next` (`None` at the end).

- The first and second nodes swap, then the third and fourth, and so on. If the number of nodes is odd, the last node stays where it is.
- **Change the links, not the values.** The tests check that the nodes are the same objects, in the new order, and that no node was given a new `val`.
- An empty list returns `None`, and a list of one node is returned as it is.
- The large tests have 3,000 nodes, more than Python's recursion limit allows, so do not use recursion.

**Examples**

```
1 -> 2 -> 3 -> 4         becomes    2 -> 1 -> 4 -> 3
1 -> 2 -> 3 -> 4 -> 5    becomes    2 -> 1 -> 4 -> 3 -> 5
```''',
    starter=_NODE + r'''def swap_pairs(head):
    """Swap every two adjacent nodes by relinking them; return the new head."""
    ...''',
    tests=_HELPERS + r'''def expected(nodes):
    out = nodes[:]
    for i in range(0, len(out) - 1, 2):
        out[i], out[i + 1] = out[i + 1], out[i]
    return out


assert swap_pairs(None) is None
assert to_list(swap_pairs(build([1, 2, 3, 4]))) == [2, 1, 4, 3]
assert to_list(swap_pairs(build([1, 2, 3, 4, 5]))) == [2, 1, 4, 3, 5]
assert to_list(swap_pairs(build([7]))) == [7]
assert to_list(swap_pairs(build([1, 2]))) == [2, 1]
assert to_list(swap_pairs(build([1, 2, 3]))) == [2, 1, 3]
for size in range(1, 40):
    head = build(list(range(size)))
    nodes = nodes_of(head)
    after = nodes_of(swap_pairs(head))
    assert after == expected(nodes), size
    assert after[-1].next is None, size
    assert [node.val for node in nodes] == list(range(size)), "no node may get a new value"

for size in (2999, 3000):
    head = build(list(range(size)))
    nodes = nodes_of(head)
    after = nodes_of(swap_pairs(head))
    assert after == expected(nodes), size
    assert after[-1].next is None, size''',
    solution=_NODE + r'''def swap_pairs(head):
    dummy = ListNode(0, head)
    before = dummy
    while before.next is not None and before.next.next is not None:
        first = before.next
        second = first.next
        first.next = second.next
        second.next = first
        before.next = second
        before = first
    return dummy.next''',
    explanation=r'''**The dummy node.** The head changes (the second node becomes the first), so a dummy node in front gives the first pair a node before it, like every other pair. `before` is the node before the pair that is being swapped.

**The three links.** For a pair `first -> second`: `first.next = second.next` links `first` to whatever comes after the pair, `second.next = first` puts `second` in front, and `before.next = second` links the node before the pair to the new first node. The order matters: the first line reads `second.next`, which the second line changes, and `before.next` is read first to get `first`.

**The next pair.** After the swap `first` is the **last** node of the pair, so it is the node before the next pair: `before = first`. The loop stops when there are fewer than two nodes after `before`, which leaves an odd node last where it is.

**Checking it.** The tests compare with swapping the neighbours in a list of the nodes for every length from 1 to 39, check that the nodes are the same objects and the list ends in `None`, and use lists of 2,999 and 3,000 nodes.

**Complexity.** O(n) time, one pass, O(1) memory. Mistakes to avoid: no dummy node, `before = second` (it is the first of the pair), and swapping the values instead of the links.''',
    hints=[
        r'''The head changes when the first pair is swapped. What can you put in front of the head so that every pair has a node before it?''',
        r'''For a pair `first -> second`, three links change: the node before the pair, `second`, and `first`. Write them on paper and see which one reads a link that another changes.''',
        r'''After the swap, which node of the pair is the node before the next pair?''',
    ],
),
P(
    slug='copy-list-with-random-pointer', title='Copy List (with a random pointer)', topic='linked-lists-and-trees', difficulty='intermediate', module=LECTURE,
    description='Deep-copy a singly linked list whose nodes also have a random pointer to any node (or None): the copy has all new nodes and its random pointers point at the new nodes. Weave the copies into the list to need no dictionary.',
    related=[
        {'slug': 'clone-graph', 'why': 'The same problem for a graph: a copy of every node, found again through a dictionary from old to new.'},
        {'slug': 'reverse-linked-list', 'why': 'Another change of every next pointer of a list, one node at a time.'},
        {'slug': 'delete-duplicates-sorted-list', 'why': 'Another list problem done in one pass with a pointer to the node before.'},
    ],
    statement=r'''Write `copy_random_list(head)`, which returns a **deep copy** of a singly linked list whose nodes have a `random` pointer as well as a `next`. `Node` is given: each node has a `val`, a `next` and a `random`; `random` points at any node of the same list (possibly itself) or is `None`.

- The copy has **all new nodes**, with the same `val`. Its `next` pointers form a list of the same length, and each `random` points at the **copy** of the node that the old one pointed at, never at an old node.
- The original list must look the same after your function returns: no `next` or `random` of an old node may change. The tests check this.
- An empty list (`head` is `None`) returns `None`.
- Try O(n) time and O(1) extra memory beyond the copy. A dictionary from each old node to its new node is a correct answer, but needs O(n) extra memory.

**Examples**

```python
# 3 nodes with values 7, 13, 11. Node 0's random is node 2, node 1's random is node 0, node 2's random is None.
copy = copy_random_list(head)
# copy has 3 new nodes with values 7, 13, 11. Its node 0's random is its node 2,
# its node 1's random is its node 0, its node 2's random is None.
copy_random_list(None)    # None
```''',
    starter=_RNODE + r'''def copy_random_list(head):
    """Return a deep copy of the list: new nodes, with random pointers to the new nodes."""
    ...''',
    tests=_RHELPERS + r'''def check(values, picks):
    head, nodes = make(values, picks)
    before = shape(head)
    old = {id(node) for node in nodes}
    copy = copy_random_list(head)
    assert shape(copy) == before, (values, picks, "the copy must have the same shape")
    assert shape(head) == before, (values, picks, "the original must not change")
    assert [node.val for node in chain(head)] == values
    new = chain(copy)
    assert all(id(node) not in old for node in new), (values, picks, "the copy must have new nodes")
    for node in new:
        assert node.random is None or id(node.random) not in old, "a random pointer points at an old node"
    assert chain(head) == nodes, "the original must be the same nodes in the same order"


assert copy_random_list(None) is None
head, nodes = make([7, 13, 11], [2, 0, None])
copy = copy_random_list(head)
assert copy is not head and shape(copy) == [(7, 2), (13, 0), (11, None)]
assert shape(head) == [(7, 2), (13, 0), (11, None)], "the original must not change"
check([7, 13, 11], [2, 0, None])
check([1], [None])
check([1], [0])
check([1, 2], [1, 1])
check([1, 2], [None, None])
check([5, 5, 5], [2, 2, 2])
x = 3
for size in range(0, 14):
    for _ in range(30):
        picks = []
        for _ in range(size):
            x = (x * 7919 + 13) % 1000003
            pick = x % (size + 1)
            picks.append(None if pick == size else pick)
        check(list(range(size)), picks)

big = 3000
picks = []
for _ in range(big):
    x = (x * 7919 + 13) % 1000003
    pick = x % (big + 1)
    picks.append(None if pick == big else pick)
check(list(range(big)), picks)''',
    solution=_RNODE + r'''def copy_random_list(head):
    if head is None:
        return None
    node = head
    while node is not None:
        copy = Node(node.val)
        copy.next = node.next
        node.next = copy
        node = copy.next
    node = head
    while node is not None:
        if node.random is not None:
            node.next.random = node.random.next
        node = node.next.next
    new_head = head.next
    node = head
    while node is not None:
        copy = node.next
        after = copy.next
        node.next = after
        copy.next = after.next if after is not None else None
        node = after
    return new_head''',
    explanation=r'''**The problem.** A copy of the `next` pointers is easy, but a `random` pointer of the copy must point at the **copy** of a node, and when you copy node 3 you may not have copied the node its `random` points at yet. You need a way to get from an old node to its copy.

**A dictionary** from each old node to its copy does it in two passes (make all the copies, then wire `next` and `random` through the dictionary), with O(n) extra memory.

**Weaving needs no dictionary.** (1) After every old node insert its copy: `a -> b -> c` becomes `a -> a' -> b -> b' -> c -> c'`. Now the copy of any old node is its `next`. (2) For each old node, its copy's `random` is `old.random.next`, the copy of the node that the old one points at (or `None`). (3) Pull the two lists apart: link each old node to the next old node and each copy to the next copy, which also **restores** the original list.

**Order matters.** Step 2 must come before step 3 (the copies are found through the woven list), and the original's `random` pointers are never changed, so they still work while the list is woven.

**Checking it.** The tests build lists of up to 13 nodes with random pointers (including `None`, itself and the head), and one of 3,000, and check that the copy has the same shape, all nodes new, no `random` into the old list, and the original unchanged.

**Complexity.** O(n) time, three passes, O(1) extra memory beyond the copy. Mistakes to avoid: setting the copy's `random` to the old node's, and forgetting to restore the original.''',
    hints=[
        r'''How can you get from an old node to its copy? A dictionary works; can you find a place for the copy that makes the old node's `next` lead to it?''',
        r'''Put each copy right after its old node. Then the copy of `old.random` is `old.random.next`.''',
        r'''Pull the two lists apart at the end, and make sure the original list is the same as before.''',
    ],
),
P(
    slug='flatten-a-linked-list', title='Flatten a linked list', topic='linked-lists-and-trees', difficulty='intermediate', module=LECTURE,
    description='Flatten a list of sorted columns (each node has a next to the next column and a down to the next node of its own column) into one sorted list linked by down, by merging the columns in pairs.',
    related=[
        {'slug': 'merge-two-sorted-lists', 'why': 'The merge of two sorted lists that this problem repeats, linked by down instead of next.'},
        {'slug': 'merge-k-sorted-lists', 'why': 'Merging k sorted lists: the same job, with the lists in an array instead of a row of nodes.'},
        {'slug': 'sort-list', 'why': 'Merge sort of a list, which merges in pairs the same way.'},
    ],
    statement=r'''Write `flatten(head)`, which flattens a list of sorted columns into **one sorted list linked by `down`**, and returns its head. `Node` is given: each node has a `val`, a `next` and a `down`.

- The top row is a list linked by `next`; each of its nodes is also the **first node of a column**, a list linked by `down` whose values are sorted in ascending order. Only the top row uses `next`.
- The answer is one list in ascending order linked by `down`, with the `next` of **every node set to `None`**.
- **Reuse the nodes**: do not create nodes and do not change any `val`. The tests check that the answer holds exactly the same node objects.
- An empty list (`head` is `None`) returns `None`. Columns may hold equal values, and a column may have a single node.
- Aim for fewer than O(N · k) steps for N nodes in k columns: the last test has 1,000 columns, and merging them one after another is too slow.

**Examples**

```
5 -> 10 -> 19 -> 28      (the top row, linked by next)
|    |     |     |
7    20    22    35      (each column linked by down)
|          |     |
8          50    40
|                |
30               45

flatten(head)    # 5 -> 7 -> 8 -> 10 -> 19 -> 20 -> 22 -> 28 -> 30 -> 35 -> 40 -> 45 -> 50, linked by down
```''',
    starter=_DNODE + r'''def flatten(head):
    """Merge the sorted columns into one sorted list linked by down; every next becomes None."""
    ...''',
    tests=_DHELPERS + r'''def check(columns):
    head, tops = build_columns(columns)
    nodes = all_nodes(tops)
    got = flatten(head)
    after = down_nodes(got)
    assert [node.val for node in after] == sorted(v for column in columns for v in column), columns
    assert sorted(map(id, after)) == sorted(map(id, nodes)), (columns, "the answer must hold the same nodes")
    assert all(node.next is None for node in after), (columns, "every next must be None")


assert flatten(None) is None
check([[5, 7, 8, 30], [10, 20], [19, 22, 50], [28, 35, 40, 45]])
check([[1]])
check([[1, 2, 3]])
check([[1], [1], [1]])
check([[3], [1], [2]])
check([[1, 1, 2], [1, 2, 2], [2]])
x = 9
for k in range(1, 12):
    for m in range(1, 6):
        columns = []
        for _ in range(k):
            values = []
            for _ in range(m):
                x = (x * 7919 + 13) % 1000003
                values.append(x % 30)
            columns.append(sorted(values))
        check(columns)

columns = []
for _ in range(1000):
    values = []
    for _ in range(4):
        x = (x * 7919 + 13) % 1000003
        values.append(x % 100000)
    columns.append(sorted(values))
check(columns)


class Counted(Node):
    looks = 0

    @property
    def val(self):
        Counted.looks += 1
        return self._val

    @val.setter
    def val(self, value):
        self._val = value


tops = []
for c in range(1000):
    top = None
    for value in (c * 10 + 3, c * 10 + 2, c * 10 + 1):
        top = Counted(value, None, top)
    tops.append(top)
for i in range(999):
    tops[i].next = tops[i + 1]
want = sorted(node.val for top in tops for node in down_nodes(top))
Counted.looks = 0
got = flatten(tops[0])
assert Counted.looks < 150_000, Counted.looks
assert [node.val for node in down_nodes(got)] == want''',
    solution=_DNODE + r'''def merge_down(a, b):
    dummy = Node(0)
    tail = dummy
    while a is not None and b is not None:
        if b.val < a.val:
            tail.down = b
            b = b.down
        else:
            tail.down = a
            a = a.down
        tail = tail.down
    tail.down = a if a is not None else b
    return dummy.down


def flatten(head):
    lists = []
    top = head
    while top is not None:
        lists.append(top)
        top = top.next
    if not lists:
        return None
    while len(lists) > 1:
        merged = []
        for i in range(0, len(lists) - 1, 2):
            merged.append(merge_down(lists[i], lists[i + 1]))
        if len(lists) % 2 == 1:
            merged.append(lists[-1])
        lists = merged
    node = lists[0]
    while node is not None:
        node.next = None
        node = node.down
    return lists[0]''',
    explanation=r'''**The picture.** Each column is a sorted list, so the problem is to merge `k` sorted lists, with the `down` pointers playing the part of `next`. The top row only tells you where the columns start.

**Collect the columns first.** Walk the top row and keep every column's first node in a list, **before** any link is changed: merging changes `down` pointers, and the `next` of the top nodes is still needed to find the columns.

**Merge in pairs.** The merge of two sorted lists is the one of the last lecture (a dummy node and a tail, linked by `down`). Merging the columns **one after another** gives a growing list that is walked again for every new column: O(N · k) steps. Merging them **in pairs**, then the results in pairs, makes about `log2(k)` rounds and each round touches every node once: O(N log k). The test of 1,000 columns counts the values read and fails the slow way.

**Clear `next`.** After the merge the top-row nodes still have `next` pointers from the start, so walk the answer and set every `next` to `None`.

**Checking it.** The tests compare the values with a sorted list of all the values, check that the answer holds exactly the same node objects and every `next` is `None`, use random columns with many equal values, and one with 1,000 columns.

**Complexity.** O(N log k) time for N nodes in k columns, and O(k) memory for the list of lists. Mistakes to avoid: merging the columns one at a time, forgetting to clear `next`, and losing the columns by merging before collecting them.''',
    hints=[
        r'''Each column is a sorted list. Which earlier problem merges two sorted lists? What changes if the nodes are linked by `down`?''',
        r'''Collect the first node of every column before you merge anything, because merging changes the `down` links.''',
        r'''Merging the columns one after another walks the growing list again each time. What if you merge them in pairs?''',
    ],
),
]
