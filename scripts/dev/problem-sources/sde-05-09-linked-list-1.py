# SDE Program, track 05, lecture 53 (Linked List 1). The problem map sets eight coding problems for this lecture's day (Day 54): Delete middle node of a Linked List, K reverse linked list, Middle element
# of linked list, Reverse Link List II, Reverse Linked List, Remove Nth Node from List End, Remove Duplicates from Sorted List and Linked-List. Five are on the site already (middle-of-linked-list,
# reverse-linked-list, remove-nth-node-from-end, delete-duplicates-sorted-list and linked-list); three are new here: Delete middle node, K reverse and Reverse Link List II. The map gives a one-line
# description and not a statement, so ours are our own: the middle is the node at place n // 2 counting from 0 (the second of two), a last group of fewer than k nodes stays as it is, and the nodes
# must be relinked, not given new values (the tests check that the nodes that stay are the same objects). Every answer is checked against a slow version on small lists.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-05-09-linked-list-1.py
LECTURE = 'sde-program/05-advanced-dsa-2/09-linked-list-1/README.md'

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
    slug='delete-middle-node', title='Delete middle node of a Linked List', topic='linked-lists-and-trees', difficulty='beginner', module=LECTURE,
    description='Delete the middle node of a singly linked list (the node at place n // 2 counting from 0) in one pass, with a slow pointer and a fast pointer that moves two nodes for each of its.',
    related=[
        {'slug': 'middle-of-linked-list', 'why': 'The same slow and fast pointers, returning the middle node instead of removing it.'},
        {'slug': 'remove-nth-node-from-end', 'why': 'Another removal where you need the node before the one to remove.'},
        {'slug': 'delete-duplicates-sorted-list', 'why': 'Another removal done by linking past a node.'},
    ],
    statement=r'''Write `delete_middle(head)`, which removes the **middle node** of a singly linked list and returns the head. `ListNode` is given: each node has a `val` and a `next` (`None` at the end).

- The middle node is the one at place `n // 2`, counting from `0`, where `n` is the number of nodes. With an even number of nodes there are two middles, and the **second** one is removed.
- A list of one node becomes empty: return `None`. The list has at least one node.
- Relink the nodes that remain; do not rebuild the list. The tests check that the other nodes are the same objects.
- Try to do it in a single pass, without counting the nodes first. The tests only check the result.

**Examples**

```
10 -> 20 -> 30 -> 40 -> 50    becomes    10 -> 20 -> 40 -> 50
10 -> 20 -> 30 -> 40          becomes    10 -> 20 -> 40
10                            becomes    None
```''',
    starter=_NODE + r'''def delete_middle(head):
    """Remove the node at place n // 2 and return the head (None if the list becomes empty)."""
    ...''',
    tests=_HELPERS + r'''assert to_list(delete_middle(build([10, 20, 30, 40, 50]))) == [10, 20, 40, 50]
assert to_list(delete_middle(build([10, 20, 30, 40]))) == [10, 20, 40]
assert delete_middle(build([7])) is None
assert to_list(delete_middle(build([1, 2]))) == [1]
assert to_list(delete_middle(build([1, 2, 3]))) == [1, 3]
for size in range(1, 40):
    values = list(range(size))
    want = values[:size // 2] + values[size // 2 + 1:]
    assert to_list(delete_middle(build(values))) == want, size

head = build([1, 2, 3, 4, 5])
before = nodes_of(head)
after = nodes_of(delete_middle(head))
assert after == [before[0], before[1], before[3], before[4]], "the other nodes must be the same objects"
head = build([1, 2, 3, 4])
before = nodes_of(head)
after = nodes_of(delete_middle(head))
assert after == [before[0], before[1], before[3]]
assert to_list(delete_middle(build(list(range(1500))))) == list(range(750)) + list(range(751, 1500))
assert to_list(delete_middle(build(list(range(1501))))) == list(range(750)) + list(range(751, 1501))''',
    solution=_NODE + r'''def delete_middle(head):
    if head.next is None:
        return None
    before = None
    slow = head
    fast = head
    while fast is not None and fast.next is not None:
        before = slow
        slow = slow.next
        fast = fast.next.next
    before.next = slow.next
    return head''',
    explanation=r'''**The idea.** The fast pointer moves two nodes for each node of the slow one, so when the fast one has run off the end the slow one is at the middle: place `n // 2`. To remove a node you need the node **before** it, so a third pointer, `before`, stays one step behind the slow one.

**The cases.** A list of one node has no node before the middle: the answer is `None`. For two nodes the middle (the second one) is removed and the head stays. For every other length `before` is set at least once, because the loop runs at least once.

**Checking it.** The tests compare with removing place `n // 2` from a Python list for every length from 1 to 39, check that the other nodes are the same objects, and use lists of 1,500 and 1,501 nodes.

**Complexity.** O(n) time, one pass, O(1) memory. Mistakes to avoid: forgetting the one-node list, removing the first middle of two, and stopping the loop when `fast.next` is `None` without testing `fast` itself first.''',
    hints=[
        r'''Where is a pointer that moves one node at a time when another pointer that moves two nodes at a time reaches the end?''',
        r'''To remove a node you must change the `next` of the node before it. Keep a pointer `before` one step behind the slow one.''',
        r'''A list of one node has no node before its middle. Handle it first and return `None`.''',
    ],
),
P(
    slug='reverse-linked-list-between', title='Reverse Link List II', topic='linked-lists-and-trees', difficulty='intermediate', module=LECTURE,
    description='Reverse the nodes of a singly linked list from place left to place right (counting from 1) by changing the next pointers, with a dummy node in front so that left = 1 needs no special case.',
    related=[
        {'slug': 'reverse-linked-list', 'why': 'The same flipping of the next pointers, for the whole list.'},
        {'slug': 'k-reverse-linked-list', 'why': 'The same reversal of a part, repeated for each group of k nodes.'},
        {'slug': 'palindrome-linked-list', 'why': 'Another problem that reverses part of a list in place.'},
    ],
    statement=r'''Write `reverse_between(head, left, right)`, which reverses the nodes from place `left` to place `right` of a singly linked list (counting from `1`) and returns the head. `ListNode` is given: each node has a `val` and a `next` (`None` at the end).

- `1 <= left <= right <= n`, where `n` is the number of nodes. When `left == right` nothing changes.
- Change the `next` pointers: the tests check that the nodes are the same objects, in the new order, and that no node was given a new `val`.
- The large tests have 1,200 nodes, more than Python's recursion limit, so do not use recursion.
- Try to do it in one pass and O(1) extra memory.

**Examples**

```
1 -> 2 -> 3 -> 4 -> 5 -> 6 -> 7    left = 2, right = 5    becomes    1 -> 5 -> 4 -> 3 -> 2 -> 6 -> 7
1 -> 2 -> 3                        left = 1, right = 3    becomes    3 -> 2 -> 1
```''',
    starter=_NODE + r'''def reverse_between(head, left, right):
    """Reverse the nodes from place left to place right (counting from 1); return the head."""
    ...''',
    tests=_HELPERS + r'''assert to_list(reverse_between(build([1, 2, 3, 4, 5, 6, 7]), 2, 5)) == [1, 5, 4, 3, 2, 6, 7]
assert to_list(reverse_between(build([1, 2, 3]), 1, 3)) == [3, 2, 1]
assert to_list(reverse_between(build([1, 2, 3]), 2, 2)) == [1, 2, 3]
assert to_list(reverse_between(build([1]), 1, 1)) == [1]
assert to_list(reverse_between(build([1, 2]), 1, 2)) == [2, 1]
assert to_list(reverse_between(build([1, 2, 3, 4]), 3, 4)) == [1, 2, 4, 3], "the range reaches the end"
assert to_list(reverse_between(build([1, 2, 3, 4]), 1, 2)) == [2, 1, 3, 4], "the range starts at the head"
for size in range(1, 9):
    for left in range(1, size + 1):
        for right in range(left, size + 1):
            values = list(range(size))
            want = values[:left - 1] + values[left - 1:right][::-1] + values[right:]
            assert to_list(reverse_between(build(values), left, right)) == want, (size, left, right)

head = build([1, 2, 3, 4, 5])
before = nodes_of(head)
after = nodes_of(reverse_between(head, 2, 4))
assert after == [before[0], before[3], before[2], before[1], before[4]], "the nodes must be the same objects, relinked"
assert [node.val for node in before] == [1, 2, 3, 4, 5], "no node may get a new value"
assert to_list(reverse_between(build(list(range(1200))), 2, 1199)) == [0] + list(range(1198, 0, -1)) + [1199]
assert to_list(reverse_between(build(list(range(1200))), 1, 1200)) == list(range(1199, -1, -1))''',
    solution=_NODE + r'''def reverse_between(head, left, right):
    dummy = ListNode(0, head)
    before = dummy
    for _ in range(left - 1):
        before = before.next
    prev = None
    cur = before.next
    for _ in range(right - left + 1):
        nxt = cur.next
        cur.next = prev
        prev = cur
        cur = nxt
    before.next.next = cur
    before.next = prev
    return dummy.next''',
    explanation=r'''**The dummy node.** A node placed in front of the head means that the node before place `left` always exists, even when `left` is 1. Walk `left - 1` steps from it to reach that node, `before`.

**The flipping.** Flip the `next` of `right - left + 1` nodes, one at a time: `prev` is the part already flipped (it starts as `None`), `cur` is the node being flipped, and `nxt` keeps the rest of the list, because `cur.next = prev` would lose it. After the loop, `prev` is the old node at place `right`, which is the first node of the reversed range, and `cur` is the node after the range.

**The two joins.** `before.next` still points at the old node at place `left`, which is now the **last** node of the reversed range: it must point at `cur`. Then `before.next = prev` puts the reversed range after `before`. Do them in this order: the first one uses `before.next`, which the second one changes.

**Checking it.** The tests compare with reversing a slice of a Python list for every list of up to 8 nodes and every range, check that the nodes are the same objects, and use lists of 1,200 nodes.

**Complexity.** O(n) time, one pass, O(1) memory. Mistakes to avoid: no dummy node, losing the rest of the list in the flip, and joining in the wrong order.''',
    hints=[
        r'''Put a dummy node in front of the head, so that the node before place `left` always exists. Walk to it.''',
        r'''Flip the `next` of the nodes in the range one at a time with three pointers: the part already flipped, the node being flipped, and the rest.''',
        r'''After the loop, the old node at place `left` is the last of the range and must point at the node after the range; then the node before the range points at the old node at place `right`.''',
    ],
),
P(
    slug='k-reverse-linked-list', title='K reverse linked list', topic='linked-lists-and-trees', difficulty='intermediate', module=LECTURE,
    description='Reverse a singly linked list in groups of k nodes, leaving a last group of fewer than k nodes as it is: count the nodes, then flip each whole group and join it to the part before it.',
    related=[
        {'slug': 'reverse-linked-list-between', 'why': 'The same reversal of a part of the list, done once.'},
        {'slug': 'reverse-linked-list', 'why': 'The same flipping of the next pointers, for the whole list.'},
        {'slug': 'remove-linked-list-elements', 'why': 'Another problem that relinks nodes in one pass with a node before the change.'},
    ],
    statement=r'''Write `k_reverse(head, k)`, which reverses a singly linked list **in groups of `k` nodes** and returns the head. `ListNode` is given: each node has a `val` and a `next` (`None` at the end).

- The first `k` nodes are reversed, then the next `k`, and so on. A last group that has **fewer than `k`** nodes stays as it is.
- `k >= 1`. With `k = 1`, or a `k` bigger than the list, nothing changes. The list may be empty (`head` is `None`).
- Change the `next` pointers: the tests check that the nodes are the same objects, and no node gets a new `val`.
- The large tests have 1,200 nodes, more than Python's recursion limit, so do not use recursion.

**Examples**

```
1 -> 2 -> 3 -> 4 -> 5 -> 6 -> 7 -> 8    k = 3    becomes    3 -> 2 -> 1 -> 6 -> 5 -> 4 -> 7 -> 8
1 -> 2 -> 3 -> 4 -> 5 -> 6 -> 7 -> 8    k = 4    becomes    4 -> 3 -> 2 -> 1 -> 8 -> 7 -> 6 -> 5
1 -> 2 -> 3                             k = 5    becomes    1 -> 2 -> 3
```''',
    starter=_NODE + r'''def k_reverse(head, k):
    """Reverse the list in groups of k nodes; a last group of fewer than k stays as it is."""
    ...''',
    tests=_HELPERS + r'''assert to_list(k_reverse(build([1, 2, 3, 4, 5, 6, 7, 8]), 3)) == [3, 2, 1, 6, 5, 4, 7, 8]
assert to_list(k_reverse(build([1, 2, 3, 4, 5, 6, 7, 8]), 4)) == [4, 3, 2, 1, 8, 7, 6, 5]
assert to_list(k_reverse(build([1, 2, 3]), 5)) == [1, 2, 3], "k bigger than the list"
assert to_list(k_reverse(build([1, 2, 3]), 1)) == [1, 2, 3]
assert k_reverse(None, 3) is None
assert to_list(k_reverse(build([1, 2]), 2)) == [2, 1]
assert to_list(k_reverse(build([1, 2, 3, 4, 5]), 2)) == [2, 1, 4, 3, 5]


def slow(values, k):
    whole = len(values) - len(values) % k
    out = []
    for start in range(0, whole, k):
        out += values[start:start + k][::-1]
    return out + values[whole:]


for size in range(0, 14):
    for k in range(1, 8):
        values = list(range(size))
        assert to_list(k_reverse(build(values), k)) == slow(values, k), (size, k)

head = build([1, 2, 3, 4, 5, 6, 7])
before = nodes_of(head)
after = nodes_of(k_reverse(head, 3))
want = [before[2], before[1], before[0], before[5], before[4], before[3], before[6]]
assert after == want, "the nodes must be the same objects, relinked"
assert [node.val for node in before] == [1, 2, 3, 4, 5, 6, 7], "no node may get a new value"
assert to_list(k_reverse(build(list(range(1200))), 7)) == slow(list(range(1200)), 7)
assert to_list(k_reverse(build(list(range(1200))), 1200)) == list(range(1199, -1, -1))''',
    solution=_NODE + r'''def k_reverse(head, k):
    n = 0
    node = head
    while node is not None:
        n += 1
        node = node.next
    dummy = ListNode(0, head)
    before = dummy
    for _ in range(n // k):
        first = before.next
        prev = None
        cur = first
        for _ in range(k):
            nxt = cur.next
            cur.next = prev
            prev = cur
            cur = nxt
        first.next = cur
        before.next = prev
        before = first
    return dummy.next''',
    explanation=r'''**Whole groups only.** Count the nodes: there are `n // k` whole groups, and the last `n % k` nodes stay as they are. Counting first means that a group is never reversed and then found to be too short.

**One group.** It is the reversal of a range, as in Reverse Link List II. `before` is the last node of the part that is done (a dummy node at the start). `first = before.next` is the first node of the group, which will be its **last** node. Flip the `next` of `k` nodes with `prev`, `cur` and `nxt`. After the loop, `prev` is the old last node of the group, which is now first, and `cur` is the first node of the next group.

**The joins.** `first.next = cur` joins the end of the reversed group to the rest. `before.next = prev` joins the part that is done to the reversed group. Then `first`, the last node of the group, becomes the new `before` for the next group.

**Checking it.** The tests compare with reversing slices of a Python list for every size up to 13 and every `k` up to 7, check that the nodes are the same objects, and use lists of 1,200 nodes.

**Complexity.** O(n) time, two passes, O(1) memory. Mistakes to avoid: reversing a short last group, losing `before` for the next group, and forgetting `first.next = cur`, which cuts the list.''',
    hints=[
        r'''How many whole groups of k nodes are there in a list of n nodes? Count the nodes first.''',
        r'''Reversing one group is the reversal of a range: flip the `next` of k nodes, then join the group to what is before and after it.''',
        r'''After a group is reversed, its old first node is now its last, and it is the node before the next group.''',
    ],
),
]
