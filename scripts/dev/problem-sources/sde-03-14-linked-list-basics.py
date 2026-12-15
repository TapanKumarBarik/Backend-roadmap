# SDE Program, track 03, lecture 30 (Linked List Basics). The problem map sets three coding problems for this lecture's day (Day 31): Linked-List (implement a linked list with insert, delete and
# print), Design Linked list (an objective question about the cost of insert, delete and search: the lecture's quiz set takes its place) and Flatten Nested List Iterator (an iterator that flattens a
# nested list of integers). The statements are our own. Two more are our own additions, on the node class the older list problems of the site use (ListNode with val and next): removing every node
# with a value, and removing the duplicates of a sorted list. Every answer is checked against a slow version (a Python list) on small inputs.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-03-14-linked-list-basics.py
LECTURE = 'sde-program/03-problem-solving-foundations-2/14-linked-list-basics/README.md'

PROBLEMS = [
P(
    slug='linked-list', title='Linked-List', topic='linked-lists-and-trees', difficulty='beginner', module=LECTURE,
    description='Build a singly linked list class with insert, delete and print: nodes that point at the next node, a head, a tail so that adding at either end costs one step, and a size.',
    related=[
        {'slug': 'reverse-linked-list', 'why': 'Turning the links of a list round.'},
        {'slug': 'middle-of-linked-list', 'why': 'Two pointers that move at different speeds.'},
        {'slug': 'remove-linked-list-elements', 'why': 'Deleting nodes, with a dummy node in front.'},
    ],
    statement=r'''Write the class `LinkedList`, a **singly linked list**: each node holds a value and points at the next node. The class `Node` is given (`Node(value, next=None)` has the attributes `value` and `next`).

The list must have these, with `head` the first node (or `None` when the list is empty):

- `add_first(value)` puts a new node at the front.
- `add_last(value)` puts a new node at the end.
- `insert(index, value)` puts a new node so that it is at position `index` (`0` is the front, `len(list)` is the end). Any other index raises `IndexError`.
- `remove_first()` takes off the first node and returns its value. On an empty list it raises `IndexError`.
- `remove(value)` takes out the **first** node that holds `value` and returns `True`, or returns `False` if there is none.
- `to_list()` returns the values from the head to the end as a Python list (the "print").
- `len(the_list)` is the number of nodes.

The nodes must really be linked: the tests follow `head` and then `next` from node to node.

- Adding at the front or at the end, and `len`, must take **one step** each, however long the list is. So keep two more attributes up to date: `tail`, the last node (`None` when the list is empty), and `size`, the number of nodes. The tests check `head` and `tail` after every operation.

**Example**

```python
items = LinkedList()
items.add_last(10)
items.add_last(30)
items.insert(1, 20)
items.add_first(5)
items.to_list()  # [5, 10, 20, 30]
items.remove(20)  # True
items.to_list()  # [5, 10, 30]
```

**Observed (for the starting code):** every method does nothing, so every test fails. Start with the nodes: what does each call change, and which of `head`, `tail` and `size` does it have to update?''',
    starter=r'''class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next


class LinkedList:
    def __init__(self):
        self.head = None
        self.tail = None
        self.size = 0

    def __len__(self):
        ...

    def add_first(self, value):
        ...

    def add_last(self, value):
        ...

    def insert(self, index, value):
        ...

    def remove_first(self):
        ...

    def remove(self, value):
        ...

    def to_list(self):
        ...''',
    tests=r'''items = LinkedList()
assert items.head is None and len(items) == 0 and items.to_list() == []
items.add_last(10)
items.add_last(30)
items.insert(1, 20)
items.add_first(5)
assert items.to_list() == [5, 10, 20, 30] and len(items) == 4
assert items.head.value == 5 and items.head.next.value == 10
assert items.remove(20) is True
assert items.to_list() == [5, 10, 30] and len(items) == 3
assert items.remove(99) is False and items.to_list() == [5, 10, 30]
assert items.remove_first() == 5 and items.to_list() == [10, 30]
assert items.remove(30) is True
items.add_last(40)
assert items.to_list() == [10, 40], "after the last node is removed, adding at the end still works"
assert items.remove(10) is True and items.remove(40) is True
assert items.head is None and len(items) == 0
items.add_last(1)
items.add_first(0)
assert items.to_list() == [0, 1]
assert items.remove_first() == 0 and items.remove_first() == 1
items.add_last(7)
assert items.to_list() == [7] and items.head.value == 7 and items.head.next is None

empty = LinkedList()
try:
    empty.remove_first()
    raise AssertionError("an empty list has nothing to remove")
except IndexError:
    pass
for index in [-1, 1]:
    try:
        empty.insert(index, 1)
        raise AssertionError("index out of range")
    except IndexError:
        pass
empty.insert(0, 8)
assert empty.to_list() == [8]
three = LinkedList()
for value in [1, 2, 3]:
    three.add_last(value)
three.insert(3, 4)
three.insert(0, 0)
three.insert(2, 15)
assert three.to_list() == [0, 1, 15, 2, 3, 4]
for index in [-1, 7]:
    try:
        three.insert(index, 9)
        raise AssertionError("index out of range")
    except IndexError:
        pass
assert three.to_list() == [0, 1, 15, 2, 3, 4], "a failed insert changes nothing"
dup = LinkedList()
for value in [3, 1, 3, 3]:
    dup.add_last(value)
assert dup.remove(3) is True and dup.to_list() == [1, 3, 3], "only the first match goes"
fresh = LinkedList()
fresh.add_first(1)
fresh.add_last(2)
assert fresh.to_list() == [1, 2], "the first node added at the front is also the last"
other = LinkedList()
other.insert(0, 1)
other.add_last(2)
assert other.to_list() == [1, 2]


def last_node(items):
    node = items.head
    while node is not None and node.next is not None:
        node = node.next
    return node


def run(operations):
    mine = LinkedList()
    model = []
    seed = 5
    for _ in range(operations):
        seed = (seed * 75 + 74) % 65537
        choice = seed % 6
        seed = (seed * 75 + 74) % 65537
        value = seed % 7
        if choice == 0:
            mine.add_first(value)
            model.insert(0, value)
        elif choice == 1:
            mine.add_last(value)
            model.append(value)
        elif choice == 2:
            index = value % (len(model) + 1)
            mine.insert(index, value)
            model.insert(index, value)
        elif choice == 3 and model:
            assert mine.remove_first() == model.pop(0)
        elif choice == 4:
            found = value in model
            assert mine.remove(value) == found
            if found:
                model.remove(value)
        assert len(mine) == len(model)
        assert mine.to_list() == model, f"after {choice}, {value}"
        assert mine.tail is last_node(mine), f"the tail is wrong after {choice}, {value}"


run(600)

big = LinkedList()
for i in range(1500):
    big.add_last(i)
for i in range(1, 1501):
    big.add_first(-i)
assert len(big) == 3000 and big.head.value == -1500 and big.tail.value == 1499
values = big.to_list()
assert values[:2] == [-1500, -1499] and values[-2:] == [1498, 1499] and values[1500] == 0
for _ in range(1500):
    big.remove_first()
assert len(big) == 1500 and big.to_list()[0] == 0 and big.tail.value == 1499
node = big.head
count = 0
while node is not None:
    count += 1
    node = node.next
assert count == 1500, "the nodes are linked all the way"''',
    hints=[
        r'''Draw a list of two nodes and the three things the class keeps: `head`, `tail` and `size`. Now draw `add_last(7)`. Which of the three change, and which node's `next` changes?''',
        r'''Adding at the front needs only the old head: the new node points at it, and becomes the head. Adding at the end needs the last node (`tail`): its `next` points at the new node, which becomes the tail. In both, the first node ever added is both head and tail.''',
        r'''Removing needs the node **before** the one to remove, so that its `next` can skip it. The head has no node before it, so it is a case of its own. And when the node you remove is the **tail**, the tail must become the node before it, or the next `add_last` will attach to a node that is no longer in the list.''',
    ],
    solution=r'''class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next


class LinkedList:
    def __init__(self):
        self.head = None
        self.tail = None
        self.size = 0

    def __len__(self):
        return self.size

    def add_first(self, value):
        node = Node(value, self.head)
        self.head = node
        if self.tail is None:
            self.tail = node
        self.size += 1

    def add_last(self, value):
        node = Node(value)
        if self.tail is None:
            self.head = node
        else:
            self.tail.next = node
        self.tail = node
        self.size += 1

    def insert(self, index, value):
        if index < 0 or index > self.size:
            raise IndexError("index out of range")
        if index == 0:
            self.add_first(value)
        elif index == self.size:
            self.add_last(value)
        else:
            before = self.head
            for _ in range(index - 1):
                before = before.next
            before.next = Node(value, before.next)
            self.size += 1

    def remove_first(self):
        if self.head is None:
            raise IndexError("the list is empty")
        node = self.head
        self.head = node.next
        if self.head is None:
            self.tail = None
        self.size -= 1
        return node.value

    def remove(self, value):
        before = None
        node = self.head
        while node is not None:
            if node.value == value:
                if before is None:
                    self.head = node.next
                else:
                    before.next = node.next
                if node is self.tail:
                    self.tail = before
                self.size -= 1
                return True
            before, node = node, node.next
        return False

    def to_list(self):
        out = []
        node = self.head
        while node is not None:
            out.append(node.value)
            node = node.next
        return out''',
    explanation=r'''**The idea.** A node holds a value and a reference to the next node, and the list is the first node, `head`. Every operation is a few pointer changes. Two extra fields make the common ones cost one step: `tail`, the last node, so that `add_last` does not have to walk the whole list, and `size`, so that `len` does not either.

**Adding.** At the front: the new node points at the old head and becomes the head. At the end: the old tail points at the new node, which becomes the tail. In an empty list the first node is both head and tail. In the middle, walk to the node before the place (that is what costs time: `index - 1` steps) and insert after it, copying its `next` into the new node **before** linking: the other order loses the rest of the list.

**Removing.** To unlink a node you need the node before it, so that its `next` can skip over it, and the head is the case with no node before it. When the node removed is the **tail**, the tail has to move back to the node before it. Forgetting that is the classic bug here: the next `add_last` attaches to a node that is no longer in the list, and the new item disappears. The tests remove the last node and then add at the end.

**Checking it.** The tests compare every operation with a Python list used as a model for 600 operations chosen by a generator, check after each one that `tail` really is the last node (and `None` for an empty list), and build a list of 3,000 nodes.

**Complexity.** `add_first`, `add_last`, `remove_first`, `len`: O(1). `insert`, `remove`: O(n) to find the place. Mistakes to avoid: not updating `tail` when the last node goes, not updating `head` when the list becomes empty, forgetting `size` in one branch, and writing the two pointer changes of an insert in the wrong order.''',
),
P(
    slug='flatten-nested-list-iterator', title='Flatten Nested List Iterator', topic='linked-lists-and-trees', difficulty='intermediate', module=LECTURE,
    description='An iterator over a list that has lists inside lists, which gives the integers one at a time without building the flat list: a stack of iterators remembers where each level has got to.',
    related=[
        {'slug': 'python-generators-and-iterators', 'why': 'The iterator protocol this class follows, with `has_next` and `next`.'},
        {'slug': 'flatten-json', 'why': 'Flattening a nested structure, all at once.'},
        {'slug': 'lld-tree-iterator', 'why': 'Another iterator over a nested structure.'},
    ],
    statement=r'''You are given a **nested list**: a list whose items are integers or other nested lists, to any depth (such as `[[1, 1], 2, [1, 1]]`). Write the class `NestedIterator` that gives its integers **one at a time, in order**:

- `NestedIterator(nested)` is made from the nested list.
- `has_next()` returns `True` if there is another integer, and `False` if not. Calling it twice in a row must not lose an integer.
- `next()` returns the next integer, and raises `IndexError` if there is none.

Do **not** flatten the whole list in the constructor: an iterator does its work as it goes, and the tests check that a part of the list that has not been reached is not touched. The nesting can be thousands of levels deep, so do not use recursion either.

- The integers can be negative. The lists can be empty, and can contain only empty lists.

**Example**

```python
it = NestedIterator([[1, 1], 2, [1, 1]])
values = []
while it.has_next():
    values.append(it.next())
# values == [1, 1, 2, 1, 1]
```

**Observed (for the starting code):** every method does nothing, so every test fails. Think about what you need to remember between two calls of `next()`: where you are in each of the lists you are inside.''',
    starter=r'''class NestedIterator:
    def __init__(self, nested):
        ...

    def has_next(self):
        ...

    def next(self):
        ...''',
    tests=r'''def flatten(nested):
    it = NestedIterator(nested)
    out = []
    while it.has_next():
        out.append(it.next())
    return out


assert flatten([[1, 1], 2, [1, 1]]) == [1, 1, 2, 1, 1]
assert flatten([1, [4, [6]]]) == [1, 4, 6]
assert flatten([]) == []
assert flatten([[]]) == []
assert flatten([[], [[]], []]) == []
assert flatten([5]) == [5]
assert flatten([[[[7]]]]) == [7]
assert flatten([-1, [-2, [-3]], 0]) == [-1, -2, -3, 0]
assert flatten([[], 1, [], [2, []], 3, [[4]]]) == [1, 2, 3, 4]

it = NestedIterator([[], [7], 8])
assert it.has_next() is True and it.has_next() is True, "asking twice loses nothing"
assert it.next() == 7
assert it.has_next() is True
assert it.next() == 8
assert it.has_next() is False and it.has_next() is False
try:
    it.next()
    raise AssertionError("nothing is left")
except IndexError:
    pass
once = NestedIterator([1, 2])
assert once.next() == 1 and once.next() == 2 and once.has_next() is False, "next() without has_next()"
none = NestedIterator([[], []])
try:
    none.next()
    raise AssertionError("nothing is left")
except IndexError:
    pass


class Untouched(list):
    def __iter__(self):
        raise AssertionError("a part of the list that was not reached has been looked at")


lazy = NestedIterator([1, Untouched([2, 3])])
assert lazy.has_next() is True and lazy.next() == 1, "the second part has not been reached yet"

deep = [7]
for _ in range(5000):
    deep = [deep]
assert flatten(deep) == [7]
deep_late = [1, deep, 2]
assert flatten(deep_late) == [1, 7, 2]


def recursive(nested):
    out = []
    for x in nested:
        out.extend(recursive(x) if isinstance(x, list) else [x])
    return out


def make(state, depth):
    items = []
    for _ in range(state[0] % 5):
        state[0] = (state[0] * 75 + 74) % 65537
        if depth < 4 and state[0] % 3 == 0:
            items.append(make(state, depth + 1))
        else:
            items.append(state[0] % 20 - 10)
    return items


state = [3]
for _ in range(300):
    nested = make(state, 0)
    state[0] = (state[0] * 75 + 74) % 65537
    assert flatten(nested) == recursive(nested), f"{nested}"

flat = list(range(100000))
assert flatten(flat) == flat
wide = [[i, [i + 1]] for i in range(0, 60000, 2)]
assert flatten(wide) == list(range(60000))
original = [[1, [2]], 3]
flatten(original)
assert original == [[1, [2]], 3], "the nested list is left as it was"''',
    hints=[
        r'''Try `[[1, 1], 2, [1, 1]]` by hand. After you have given the first 1, where are you? You are in the second item of the outer list, inside the first item. What do you need to remember to carry on?''',
        r'''Remember where you are in **each** list you are inside: a stack of iterators (`iter(list)` for each level). The top one is the list you are working in. When it runs out, take it off the stack and carry on with the one below.''',
        r'''`has_next()` does the work: look at the next item of the top iterator. If it is a list, push an iterator for it and look again. If it is an integer, keep it, and stop looking. If the iterator is finished, pop it. `next()` hands over the kept integer. Keep it until `next()` is called, so that `has_next()` can be asked twice.''',
    ],
    solution=r'''class NestedIterator:
    def __init__(self, nested):
        self.stack = [iter(nested)]
        self.item = None
        self.found = False

    def has_next(self):
        while not self.found and self.stack:
            try:
                x = next(self.stack[-1])
            except StopIteration:
                self.stack.pop()
                continue
            if isinstance(x, list):
                self.stack.append(iter(x))
            else:
                self.item, self.found = x, True
        return self.found

    def next(self):
        if not self.has_next():
            raise IndexError("no more integers")
        self.found = False
        return self.item''',
    explanation=r'''**The idea.** Flattening the whole list at once is easy, and uses memory for every integer and, if it is done with recursion, a stack as deep as the nesting. An **iterator** does the work as it goes. All it needs to remember between two calls is where it is in each list it is inside, and that is a **stack of iterators**: one for each level, the top one for the list being read.

**`has_next` does the work.** It asks the top iterator for its next item. A list: push an iterator for it and look again, which goes one level down. An integer: keep it and stop. The iterator is finished: pop it, which goes one level up. It stops when an integer has been found or the stack is empty. `next` then hands over the kept integer, after calling `has_next` itself, so that it can be used without it.

**Why the kept item.** `has_next()` has to find the next integer to know there is one, so it must keep it until `next()` takes it. A version that returns it and forgets it loses an integer every time `has_next()` is asked twice.

**Why not recursion.** The nesting can be 5,000 levels deep, and a recursive flatten raises a `RecursionError` long before. The stack of iterators is on the heap, and its depth is limited only by memory.

**Laziness.** The tests give a list with a part that raises an error if it is looked at, and make sure the iterator gets to the first integer without touching it. The same trick, remembering a position per level, is how iterators over trees (in-order traversal) are written.

**Complexity.** Each integer costs O(1) amortised, and the memory is O(depth of the nesting), not O(number of integers). Mistakes to avoid: flattening in the constructor, a `has_next` that consumes the integer, and forgetting to pop a finished iterator.''',
),
P(
    slug='remove-linked-list-elements', title='Remove Linked List Elements', topic='linked-lists-and-trees', difficulty='beginner', module=LECTURE,
    description='Remove every node that holds a given value from a linked list, in place: put a dummy node in front, so that the head is no special case, and do not step on when a node has just been removed.',
    related=[
        {'slug': 'reverse-linked-list', 'why': 'Another change of the links of a list, in place.'},
        {'slug': 'remove-nth-node-from-end', 'why': 'Another deletion, with a dummy node.'},
        {'slug': 'linked-list', 'why': 'Removing the first node with a value, in a class.'},
    ],
    statement=r'''Write `remove_elements(head, val)`, which removes **every node whose `val` is `val`** from a singly linked list and returns the new head. `ListNode` is given: each node has a `val` and a `next` (`None` at the end).

- Do it in place, by changing the `next` pointers. The nodes that stay must be the **same node objects**, in the same order.
- The head may be removed, and so may several nodes in a row, or all of them. An empty list (`head` is `None`) gives `None`.
- The large tests have 2,000 nodes, more than Python's recursion limit, so do not use recursion.

**Example**

```
1 -> 2 -> 6 -> 3 -> 6      remove 6      1 -> 2 -> 3
6 -> 6 -> 6                remove 6      (an empty list)
```

**Observed (for the starting code):** `remove_elements` returns the head unchanged, so every test that has something to remove fails.''',
    starter=r'''class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next


def remove_elements(head, val):
    """Remove every node with this value; return the new head."""
    return head''',
    tests=r'''def build(values):
    head = None
    for value in reversed(values):
        head = ListNode(value, head)
    return head


def nodes_of(head):
    out = []
    while head is not None and len(out) < 200000:
        out.append(head)
        head = head.next
    return out


def values_of(head):
    return [n.val for n in nodes_of(head)]


assert values_of(remove_elements(build([1, 2, 6, 3, 6]), 6)) == [1, 2, 3]
assert remove_elements(build([6, 6, 6]), 6) is None
assert remove_elements(None, 6) is None
assert values_of(remove_elements(build([6, 1, 2]), 6)) == [1, 2], "the head goes"
assert values_of(remove_elements(build([1, 2, 6]), 6)) == [1, 2], "the last node goes"
assert values_of(remove_elements(build([1, 6, 6, 2]), 6)) == [1, 2], "two in a row"
assert values_of(remove_elements(build([6, 6, 1, 6, 6, 2, 6, 6]), 6)) == [1, 2]
assert values_of(remove_elements(build([1, 2, 3]), 9)) == [1, 2, 3], "nothing to remove"
assert values_of(remove_elements(build([7]), 7)) == []
assert values_of(remove_elements(build([7]), 8)) == [7]
assert values_of(remove_elements(build([0, 0, 1]), 0)) == [1]

original = build([1, 2, 6, 3, 6, 4])
before = nodes_of(original)
after = nodes_of(remove_elements(original, 6))
assert after == [n for n in before if n.val != 6], "the same nodes stay, in the same order"
assert after[-1].next is None

seed = 5
for _ in range(200):
    values = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(seed % 12):
        seed = (seed * 75 + 74) % 65537
        values.append(seed % 4)
    target = seed % 4
    assert values_of(remove_elements(build(values), target)) == [v for v in values if v != target], f"{values}, {target}"

big = build([i % 3 for i in range(2000)])
assert values_of(remove_elements(big, 1)) == [i % 3 for i in range(2000) if i % 3 != 1], "a list of 2,000 nodes"
all_same = build([4] * 2000)
assert remove_elements(all_same, 4) is None, "2,000 nodes, all of them removed"''',
    hints=[
        r'''Work out `6 -> 6 -> 1` removing 6 by hand. The head is removed, and so is the next node. Why is the head awkward for the code that removes a node in the middle?''',
        r'''To remove a node you set the `next` of the node before it. The head has no node before it. Put a **dummy node** in front of the head, so that every real node has one. At the end the answer is `dummy.next`.''',
        r'''Walk with `node`, the node before the one you look at. If `node.next` holds the value, set `node.next = node.next.next` and **do not move `node`**: the node that has slid into place has not been looked at yet. Otherwise move `node` on.''',
    ],
    solution=r'''class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next


def remove_elements(head, val):
    dummy = ListNode(0, head)
    node = dummy
    while node.next is not None:
        if node.next.val == val:
            node.next = node.next.next
        else:
            node = node.next
    return dummy.next''',
    explanation=r'''**The idea.** To take a node out of a singly linked list you change the `next` of the node **before** it, so that it skips the one being removed. Every node but the head has a node before it. A **dummy node** put in front of the head gives the head one too, and the code has no special case: the answer is `dummy.next`, which is the head whether or not the old head was removed.

**Do not step on after a removal.** `node` is the node before the one being looked at. After `node.next = node.next.next`, a new node is in the place that `node.next` had, and it has not been looked at. If you moved `node` on, you would skip it, and two removable nodes in a row would leave one behind. So move on only when nothing was removed.

**Checking it.** The tests compare the answer with a list comprehension for 200 random lists, check that the nodes that stay are the same objects in the same order, and run 2,000 nodes (more than a recursion can take in Python).

**Complexity.** O(n) time, O(1) memory. Mistakes to avoid: returning `head` and not `dummy.next` (wrong when the head is removed), moving `node` on after a removal, comparing `node.val` and not `node.next.val`, and forgetting that all the nodes can go.''',
),
P(
    slug='delete-duplicates-sorted-list', title='Delete Duplicates from a Sorted List', topic='linked-lists-and-trees', difficulty='beginner', module=LECTURE,
    description='Remove the repeats from a sorted linked list so that each value appears once, in place: equal values sit side by side, so one pass with the node and the one after it is enough.',
    related=[
        {'slug': 'remove-linked-list-elements', 'why': 'Removing nodes by value, with a dummy node.'},
        {'slug': 'merge-two-sorted-lists', 'why': 'Another list that is sorted, with a pass along it.'},
        {'slug': 'reverse-linked-list', 'why': 'Another change of the links of a list, in place.'},
    ],
    statement=r'''Write `delete_duplicates(head)`, which takes a singly linked list whose values are in **increasing order** (repeats allowed, so the values never go down) and removes the repeats so that each value appears **once**. It returns the head. `ListNode` is given: each node has a `val` and a `next` (`None` at the end).

- Do it in place, by changing the `next` pointers. Of each run of equal values, keep the **first** node: the nodes that stay must be the same node objects, in the same order.
- An empty list (`head` is `None`) gives `None`.
- The large tests have 1,200 nodes, more than Python's recursion limit, so do not use recursion. Do not copy the list into a Python list.

**Example**

```
1 -> 1 -> 2 -> 3 -> 3      becomes      1 -> 2 -> 3
5 -> 5 -> 5                becomes      5
```

**Observed (for the starting code):** `delete_duplicates` returns the head unchanged, so every list with a repeat fails.''',
    starter=r'''class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next


def delete_duplicates(head):
    """Keep one node of each value of a sorted list; return the head."""
    return head''',
    tests=r'''def build(values):
    head = None
    for value in reversed(values):
        head = ListNode(value, head)
    return head


def nodes_of(head):
    out = []
    while head is not None and len(out) < 200000:
        out.append(head)
        head = head.next
    return out


def values_of(head):
    return [n.val for n in nodes_of(head)]


assert values_of(delete_duplicates(build([1, 1, 2, 3, 3]))) == [1, 2, 3]
assert values_of(delete_duplicates(build([5, 5, 5]))) == [5]
assert delete_duplicates(None) is None
assert values_of(delete_duplicates(build([1, 2, 3]))) == [1, 2, 3], "no repeats"
assert values_of(delete_duplicates(build([7]))) == [7]
assert values_of(delete_duplicates(build([1, 1]))) == [1]
assert values_of(delete_duplicates(build([1, 1, 1, 1, 2, 2, 2, 3]))) == [1, 2, 3], "runs of more than two"
assert values_of(delete_duplicates(build([-3, -3, 0, 0, 4]))) == [-3, 0, 4]
assert values_of(delete_duplicates(build([1, 2, 2]))) == [1, 2], "a repeat at the end"

original = build([1, 1, 2, 2, 2, 3])
before = nodes_of(original)
after = nodes_of(delete_duplicates(original))
assert after == [before[0], before[2], before[5]], "the first node of each run stays"
assert after[-1].next is None

seed = 5
for _ in range(200):
    values = []
    seed = (seed * 75 + 74) % 65537
    total = seed % 14
    value = seed % 3
    for _ in range(total):
        seed = (seed * 75 + 74) % 65537
        value += seed % 3
        values.append(value)
    expected = sorted(set(values))
    assert values_of(delete_duplicates(build(values))) == expected, f"{values}"

big = build([i // 4 for i in range(1200)])
assert values_of(delete_duplicates(big)) == list(range(300)), "a list of 1,200 nodes"
assert values_of(delete_duplicates(build([9] * 1200))) == [9], "1,200 nodes, all equal"''',
    hints=[
        r'''Work out `1 -> 1 -> 2 -> 3 -> 3` by hand. Because the list is sorted, where are the equal values? What does that let you check with just a node and the one after it?''',
        r'''Walk with `node`. If `node.next` has the same value as `node`, it is a repeat: set `node.next = node.next.next` to skip it. Why must you **not** move `node` forward after a skip?''',
        r'''Only move `node` on when the next value is different. Stop when `node` or `node.next` is `None`. Return the original head: the first node can never be a repeat, so the head does not change.''',
    ],
    solution=r'''class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next


def delete_duplicates(head):
    node = head
    while node is not None and node.next is not None:
        if node.next.val == node.val:
            node.next = node.next.next
        else:
            node = node.next
    return head''',
    explanation=r'''**The idea.** The list is sorted, so equal values are **next to each other**: a value cannot come back after a different one. So a repeat can be found by comparing a node with the one after it. If they are equal, skip the second by changing `node.next` to `node.next.next`. The first node of every run is kept, and the head, being the first node of its run, never changes.

**Do not step on after a skip.** After `node.next = node.next.next`, the new next node may be equal to `node` too (a run of three or more), so look at it before moving on. Move on only when the next value is different. A version that moves on after every comparison leaves a repeat behind in every run of three.

**Why sorted matters.** For a list that is not sorted, equal values can be far apart and a set of the values seen would be needed. The sorted order is what makes one pass and O(1) memory enough.

**Checking it.** The tests compare the answer with `sorted(set(values))` for 200 random sorted lists, check that the first node of each run is the node that stays, and run 1,200 nodes.

**Complexity.** O(n) time, O(1) memory. Mistakes to avoid: moving `node` on after a skip, dereferencing `node.next.val` when `node.next` is `None`, and building a new list.''',
),
]
