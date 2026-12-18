# SDE Program, track 05, lecture 54 (Linked List 2). The problem map sets five coding problems for this lecture's day (Day 55): List Cycle, Remove Loop from Linked List, Reorder List, Sort List and Merge Two
# Sorted Lists. Two are on the site already (linked-list-cycle-start for List Cycle, and merge-two-sorted-lists); three are new here: Remove Loop, Reorder List and Sort List. The map gives a one-line
# description and not a statement, so ours are our own: Remove Loop cuts the link from the last node of the cycle to the start of it and keeps every node, Reorder List makes L0 Ln L1 Ln-1 ... by relinking,
# and Sort List is a stable merge sort of the nodes (equal values keep their order), relinked and never given new values. Every answer is checked against a slow version on small lists.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-05-10-linked-list-2.py
LECTURE = 'sde-program/05-advanced-dsa-2/10-linked-list-2/README.md'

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

PROBLEMS = [
P(
    slug='remove-loop-from-linked-list', title='Remove Loop from Linked List', topic='linked-lists-and-trees', difficulty='intermediate', module=LECTURE,
    description='Break the cycle of a singly linked list, if it has one, by setting to None the next of the last node of the cycle: find the meeting node with a slow and a fast pointer, walk to the start of the cycle, then round it.',
    related=[
        {'slug': 'linked-list-cycle-start', 'why': 'The same two pointers: this problem finds the start of the cycle and then cuts it.'},
        {'slug': 'middle-of-linked-list', 'why': 'The same slow and fast pointers, used to find a place in the list.'},
        {'slug': 'delete-middle-node', 'why': 'Another change of one link, with a pointer that must stay behind another.'},
    ],
    statement=r'''Write `remove_loop(head)`, which removes the **cycle** of a singly linked list, if there is one, and returns the head. `ListNode` is given: each node has a `val` and a `next`.

- A cycle means that some node's `next` points back at a node that came earlier in the list (possibly at itself), so following `next` never reaches `None`.
- To remove it, set the `next` of the **last node of the cycle** to `None`. The list then keeps **all its nodes, in the same order**, and ends at that node.
- If the list has no cycle, leave it as it is. An empty list (`head` is `None`) returns `None`.
- Change no `val`, and create no node. The tests check that the nodes are the same objects in the same order.
- Try O(n) time and O(1) memory (a set of the nodes seen is a correct answer, but the tests also count how often nodes are compared with `==`, which an O(n²) solution does far too often).

**Examples**

```python
# 1 -> 2 -> 3 -> 4 -> 5, and the 5 points back at the 3
remove_loop(head)    # the list is now 1 -> 2 -> 3 -> 4 -> 5 -> None
# 1 -> 2 -> 3, which ends in None
remove_loop(head)    # unchanged
# a single node that points at itself
remove_loop(head)    # the node now points at None
```''',
    starter=_NODE + r'''def remove_loop(head):
    """Cut the cycle, if there is one, and return the head. Keep every node."""
    ...''',
    tests=_HELPERS + r'''def make_cycle(values, pos):
    head = build(values)
    nodes = nodes_of(head)
    if pos is not None:
        nodes[-1].next = nodes[pos]
    return head, nodes


def check(values, pos):
    head, nodes = make_cycle(values, pos)
    got = remove_loop(head)
    assert got is head or not values, (values, pos)
    after = nodes_of(got)
    assert after == nodes, (values, pos, "every node must stay, in the same order")
    assert nodes[-1].next is None, (values, pos, "the list must end")


assert remove_loop(None) is None
check([1, 2, 3, 4, 5], 2)
check([1, 2, 3], None)
check([7], 0)
check([7], None)
check([1, 2], 0)
check([1, 2], 1)
check([1, 2, 3, 4], 3)
check([1, 2, 3, 4], 0)
for size in range(1, 31):
    values = list(range(size))
    check(values, None)
    for pos in range(size):
        check(values, pos)

check(list(range(3000)), 1500)
check(list(range(3000)), 0)
check(list(range(3000)), None)
check(list(range(3000)), 2999)


class Counted(ListNode):
    looks = 0

    def __eq__(self, other):
        Counted.looks += 1
        return self is other

    __hash__ = object.__hash__


head = None
for value in reversed(range(1500)):
    head = Counted(value, head)
nodes = nodes_of(head)
nodes[-1].next = nodes[700]
Counted.looks = 0
remove_loop(head)
assert nodes_of(head) == nodes and nodes[-1].next is None
assert Counted.looks < 20_000, Counted.looks''',
    solution=_NODE + r'''def remove_loop(head):
    slow = head
    fast = head
    while fast is not None and fast.next is not None:
        slow = slow.next
        fast = fast.next.next
        if slow is fast:
            start = head
            while start is not slow:
                start = start.next
                slow = slow.next
            last = start
            while last.next is not start:
                last = last.next
            last.next = None
            break
    return head''',
    explanation=r'''**Two pointers meet.** The slow pointer moves one node and the fast one two. If there is a cycle, the fast pointer comes up behind the slow one inside it and they meet; if there is none, the fast one reaches the end and the list is returned as it is.

**The start of the cycle.** Let `a` be the number of nodes before the cycle. When they meet, the slow pointer has moved `a + b` nodes (`b` is how far into the cycle it is) and the fast one twice as many, so `a + b` is a whole number of laps of the cycle, and walking `a` more nodes from the meeting node reaches the start. So one pointer walks from the head and the other from the meeting node, one node each, and they are on the same node at the start of the cycle.

**The last node of the cycle.** Walk once round the cycle from its start until the node whose `next` is the start; that is the last node of the cycle. Setting its `next` to `None` cuts the list there, and every node is still in it.

**The cases.** A node that points at itself is its own start and its own last node. A cycle that starts at the head has `a = 0`. A cycle that is the whole list is cut after the last node.

**Checking it.** The tests try every list of up to 30 nodes with every place the last node can point back at, and one with none, check that all nodes stay in order, and count comparisons on a list of 1,500 nodes.

**Complexity.** O(n) time and O(1) memory. Mistakes to avoid: cutting at the meeting node, and not testing `fast.next` before `fast.next.next`.''',
    hints=[
        r'''Move one pointer by one node and another by two nodes. What happens to them if the list has a cycle, and if it has none?''',
        r'''After they meet, start a second pointer at the head and move both by one node. Where do they meet?''',
        r'''Once you have the start of the cycle, walk round it until the node whose `next` is the start. That `next` is the link to cut.''',
    ],
),
P(
    slug='reorder-list', title='Reorder List', topic='linked-lists-and-trees', difficulty='intermediate', module=LECTURE,
    description='Reorder a singly linked list L0 L1 ... Ln into L0 Ln L1 Ln-1 L2 ... by relinking: find the middle, reverse the second half, then weave the two halves one node at a time.',
    related=[
        {'slug': 'palindrome-linked-list', 'why': 'The same first two steps: find the middle and reverse the second half.'},
        {'slug': 'reverse-linked-list-between', 'why': 'The reversal of a part of the list that the second half needs.'},
        {'slug': 'middle-of-linked-list', 'why': 'The slow and fast pointers that find the place to cut.'},
    ],
    statement=r'''Write `reorder_list(head)`, which reorders a singly linked list `L0 -> L1 -> ... -> Ln` into `L0 -> Ln -> L1 -> Ln-1 -> L2 -> Ln-2 -> ...` and returns the head. `ListNode` is given: each node has a `val` and a `next`.

- Take one node from the front, then one from the back, then the next from the front, and so on, until every node is used. With an odd number of nodes the middle node is last.
- **Relink the nodes**: do not change any `val`. The tests check that the nodes are the same objects, in the new order, and that the list ends in `None`.
- An empty list returns `None`, and a list of one or two nodes does not change.
- The large tests have 3,000 nodes, more than Python's recursion limit allows, so do not use recursion. Try O(n) time and O(1) extra memory (an array of the nodes is a correct answer).

**Examples**

```
1 -> 2 -> 3 -> 4            becomes    1 -> 4 -> 2 -> 3
1 -> 2 -> 3 -> 4 -> 5       becomes    1 -> 5 -> 2 -> 4 -> 3
```''',
    starter=_NODE + r'''def reorder_list(head):
    """Reorder to L0 Ln L1 Ln-1 ... by relinking the nodes, and return the head."""
    ...''',
    tests=_HELPERS + r'''def expected(nodes):
    out = []
    i = 0
    j = len(nodes) - 1
    while i <= j:
        out.append(nodes[i])
        if i != j:
            out.append(nodes[j])
        i += 1
        j -= 1
    return out


assert reorder_list(None) is None
assert to_list(reorder_list(build([1, 2, 3, 4]))) == [1, 4, 2, 3]
assert to_list(reorder_list(build([1, 2, 3, 4, 5]))) == [1, 5, 2, 4, 3]
assert to_list(reorder_list(build([1]))) == [1]
assert to_list(reorder_list(build([1, 2]))) == [1, 2]
assert to_list(reorder_list(build([1, 2, 3]))) == [1, 3, 2]
for size in range(1, 40):
    head = build(list(range(size)))
    nodes = nodes_of(head)
    got = reorder_list(head)
    after = nodes_of(got)
    assert after == expected(nodes), size
    assert after[-1].next is None, size

for size in (2999, 3000):
    head = build(list(range(size)))
    nodes = nodes_of(head)
    after = nodes_of(reorder_list(head))
    assert after == expected(nodes), size
    assert after[-1].next is None, size''',
    solution=_NODE + r'''def reorder_list(head):
    if head is None or head.next is None:
        return head
    slow = head
    fast = head
    while fast.next is not None and fast.next.next is not None:
        slow = slow.next
        fast = fast.next.next
    back = slow.next
    slow.next = None
    prev = None
    while back is not None:
        after = back.next
        back.next = prev
        prev = back
        back = after
    front = head
    back = prev
    while back is not None:
        front_next = front.next
        back_next = back.next
        front.next = back
        back.next = front_next
        front = front_next
        back = back_next
    return head''',
    explanation=r'''**Three small steps.** (1) Find the end of the first half with a slow and a fast pointer, and cut the list after it. The loop stops when `fast.next` or `fast.next.next` is `None`, so for an odd number of nodes the first half has the extra node (the middle one), and for an even number both halves are the same size. (2) Reverse the second half with three variables, so that its last node comes first. (3) Weave: link a node of the front half to a node of the reversed back half, and that node to the next node of the front half, and so on until the back half is used up.

**Why the weave is safe.** Both next pointers are saved (`front_next`, `back_next`) before any link is changed, because `front.next = back` loses the rest of the front half and `back.next = front_next` loses the rest of the back half. The front half is never shorter than the back half, so `front` is not `None` while `back` is not.

**The cases.** A list of one or two nodes is already in the right order, and returns at once. For three nodes the halves are `1 2` and `3`, and the weave gives `1 3 2`.

**Checking it.** The tests compare with the order `L0 Ln L1 Ln-1 ...` built from a list of the nodes for every length from 1 to 39, check that the nodes are the same objects and the list ends in `None`, and use lists of 2,999 and 3,000 nodes (no recursion).

**Complexity.** O(n) time and O(1) memory: each node is visited a constant number of times. Mistakes to avoid: not cutting the first half (the list then loops), losing the rest of a half in the weave, and stopping the middle search one node too early or late.''',
    hints=[
        r'''Look at the order you want: front, back, front, back. The back half is read from its end. How can you read a singly linked list backwards?''',
        r'''Cut the list after its first half (the first half may be the longer one), reverse the second half, then take one node from each half in turn.''',
        r'''Save the next of both nodes before you change either link, or the rest of that half is lost.''',
    ],
),
P(
    slug='sort-list', title='Sort List', topic='linked-lists-and-trees', difficulty='intermediate', module=LECTURE,
    description='Sort a singly linked list in O(n log n) time by merge sort on the nodes: cut the list at its middle with a slow and a fast pointer, sort each half, and merge them by relinking. Equal values keep their order.',
    related=[
        {'slug': 'merge-two-sorted-lists', 'why': 'The merge step of the merge sort: two sorted lists into one, by relinking.'},
        {'slug': 'merge-k-sorted-lists', 'why': 'Merging more than two sorted lists, which is what a merge sort does on every level.'},
        {'slug': 'delete-middle-node', 'why': 'The slow and fast pointers that find the middle, with a node kept behind the slow one.'},
    ],
    statement=r'''Write `sort_list(head)`, which sorts a singly linked list in **ascending** order and returns the head of the sorted list. `ListNode` is given: each node has a `val` and a `next`.

- **Relink the nodes**: do not create nodes and do not change any `val`. The tests check that the nodes are the same objects in the new order.
- The sort must be **stable**: nodes with equal values stay in the order they had in the original list. The tests check this with equal values.
- An empty list returns `None`, and a list of one node is returned as it is. The values are integers and may repeat.
- Aim for O(n log n) time. The tests include lists of 3,000 nodes that are sorted, reversed, all equal and random.

**Examples**

```
4 -> 2 -> 1 -> 3                  becomes    1 -> 2 -> 3 -> 4
5 -> 1 -> 4 -> 2 -> 3 -> 0 -> 9   becomes    0 -> 1 -> 2 -> 3 -> 4 -> 5 -> 9
```''',
    starter=_NODE + r'''def sort_list(head):
    """Sort the list in ascending order by relinking its nodes (stable); return the head."""
    ...''',
    tests=_HELPERS + r'''import itertools

assert sort_list(None) is None
assert to_list(sort_list(build([4, 2, 1, 3]))) == [1, 2, 3, 4]
assert to_list(sort_list(build([5, 1, 4, 2, 3, 0, 9]))) == [0, 1, 2, 3, 4, 5, 9]
assert to_list(sort_list(build([1]))) == [1]
assert to_list(sort_list(build([2, 1]))) == [1, 2]
assert to_list(sort_list(build([3, 3, 3]))) == [3, 3, 3]
assert to_list(sort_list(build([-1, 5, -3, 0]))) == [-3, -1, 0, 5]


def check(values):
    head = build(values)
    nodes = nodes_of(head)
    got = sort_list(head)
    after = nodes_of(got)
    want = sorted(nodes, key=lambda node: node.val)
    assert after == want, (values, "the nodes must be the same objects, in a stable order")
    assert not after or after[-1].next is None, values


for size in range(0, 8):
    for values in itertools.product(range(3), repeat=size):
        check(list(values))
for values in itertools.permutations(range(6)):
    check(list(values))

x = 11
for size in (1000, 3000):
    values = []
    for _ in range(size):
        x = (x * 7919 + 13) % 1000003
        values.append(x % 50)
    check(values)
check(list(range(3000)))
check(list(range(3000, 0, -1)))
check([5] * 3000)''',
    solution=_NODE + r'''def merge_sorted(first, second):
    dummy = ListNode(0)
    tail = dummy
    while first is not None and second is not None:
        if second.val < first.val:
            tail.next = second
            second = second.next
        else:
            tail.next = first
            first = first.next
        tail = tail.next
    tail.next = first if first is not None else second
    return dummy.next


def sort_list(head):
    if head is None or head.next is None:
        return head
    before = None
    slow = head
    fast = head
    while fast is not None and fast.next is not None:
        before = slow
        slow = slow.next
        fast = fast.next.next
    before.next = None
    return merge_sorted(sort_list(head), sort_list(slow))''',
    explanation=r'''**Merge sort fits a linked list.** A list cannot be indexed, so quicksort and heap sort are awkward, but merge sort needs only two things a list does well: cutting it in two, and merging two sorted lists by relinking.

**The split.** A slow and a fast pointer find the middle, and `before`, one step behind the slow one, is the node where the list is cut: `before.next = None` ends the first half, and `slow` is the head of the second. For two nodes the halves are one node each; a list of one node (or none) is already sorted and is the base case. Without the cut the first half would still be linked to the second, and the recursion would never end.

**The merge.** A dummy node starts the answer, and `tail` is its last node. Each round the smaller front node is linked after the tail. When the two values are equal the node from the **first** half goes first, which makes the sort stable: the first half holds the nodes that were earlier in the list. Writing `<=` on the other side would put the later node first. When one half is used up, the other is linked on whole.

**The depth.** Each level halves the lists, so the recursion is about `log2(n)` deep (18 for 100,000 nodes), far under Python's limit, and each level merges `n` nodes in total: O(n log n) time. The extra memory is only the recursion, O(log n), and no value is copied.

**Checking it.** The tests compare with a stable sort of the list of the nodes, for every list of up to 7 nodes with three possible values, every permutation of six values, random lists of 1,000 and 3,000 nodes, and a sorted, a reversed and an all-equal list.

**Complexity.** O(n log n) time. Mistakes to avoid: not cutting the first half, an unstable merge, and copying the values into an array and back (it is correct, but it moves the values and not the nodes, and it takes O(n) memory).''',
    hints=[
        r'''Merge sort needs two things: split a list into two halves, and merge two sorted lists. Which tools from earlier problems give you those?''',
        r'''Find the middle with a slow and a fast pointer, and keep a pointer behind the slow one so that you can cut the list there.''',
        r'''When the front values are equal, take the node from the first half first. That keeps the sort stable.''',
    ],
),
]
