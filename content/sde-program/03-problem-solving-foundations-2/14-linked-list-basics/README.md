# Linked List Basics

<!-- hero: linkedlist -->
**Track 03: Problem Solving Foundations 2 · Lecture 30 of 182 · Day 31** · Prerequisites: [Arrays and Dynamic Arrays](../../02-problem-solving-foundations-1/06-arrays-and-dynamic-arrays/README.md) (lecture 9): indexes, slices and what copying costs; [Time Complexity 1](../../02-problem-solving-foundations-1/04-time-complexity-1/README.md) (lecture 7): counting the steps; [Problem Solving 3](../13-problem-solving-3/README.md) (lecture 29): two names for one object, and the sentinel

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/03-problem-solving-foundations-2/14-linked-list-basics.pdf) (11 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **A node holds a value and a reference to the next node, and the list is its first node, the head.** There is no address to compute: reaching index 500 of 1,000 means following 500 links and visiting 501 nodes, where an array takes one step.
> 2. **Insert after a node you hold with two pointer changes, in this order:** copy the old next into the new node, then link the new node. The other order loses the rest of the list: `1 -> 2 -> 99 -> 99 ...`.
> 3. **To remove a node, change the `next` of the node before it.** A dummy node in front gives the head a node before it, and with it the head stops being a special case.
> 4. **Reverse by turning each link round with three variables, and find the middle or a cycle with two pointers at different speeds.** Each takes one pass.
> 5. **Against an array, a list wins at the front and loses at the index.** Taking 5,000 items off the front of 5,000 moves 12,497,500 items in an array and changes 5,000 references in a list; but insert at index 500 of 1,000 still walks 499 nodes to get there.

## Roadmap

An array keeps its items side by side in memory, and an item's place is found by arithmetic. A **linked list** keeps them anywhere, and each item says where the next one is. That one change turns the costs round: inserting and removing become cheap, once you are at the place, and getting to a place becomes the expensive part. This lecture builds the list node by node, does every operation with the pointer changes written out, and then puts the list next to the array and asks when each one wins.

The day has three problems in the problem map: implement a linked list with insert, delete and print; an objective question on the cost of insert, delete and search (the lecture's quiz set takes its place); and an iterator that flattens a nested list. The map gives a one-line description of each problem and not its statement, so the statements on the site are our own. Two more problems are our own additions: removing every node with a value, and removing the repeats of a sorted list.

After this lecture you will be able to:

- draw a linked list, and write a node and the operations that walk it
- insert after a node, at the front and at an index, with the pointer changes in the right order
- remove a node by value, with and without a dummy node
- reverse a list in place, and find its middle and a cycle with two pointers
- say what each operation costs, and when an array is the better choice
- write an iterator over a nested list with a stack, without recursion

> [!key] A linked list is a head and a chain of nodes, each holding a value and a reference to the next. Inserting after a node you hold, and removing a node whose predecessor you hold, are a few pointer changes, constant time; reaching an index costs a walk of that many links; a dummy node removes the special case of the head; three variables reverse a list and two pointers at different speeds find its middle and any cycle. An array is the other way round: constant-time access, and the items after a place shift to make room.

## A story: the treasure hunt

A treasure hunt has no map. Each clue tells you only where the next clue is. (The hunt is made up, to show an idea.) You cannot jump to the fifth clue: you have to find the first, then the second, then the third and the fourth. But the organiser can add a clue anywhere in a moment, without moving any of the others: write the new clue, make it point at the clue that came next, and change the clue before it to point at the new one. And to take a clue out, change the clue before it to point at the clue after.

A linked list is that treasure hunt. The clue is a **node**, the place it names is a **reference**, and the first clue handed to you is the **head**. All the operations of this lecture are the treasure hunt's: follow the clues, add a clue, take a clue out, and turn the whole hunt round.

## What a node is

A node holds a **value** and a **reference** to the next node, which is `None` (or `null`) for the last one. A list is the head, the first node, and nothing else: every other node is reached by following `next` from it. Wikipedia's article defines it in the same words: a linear collection of data elements whose order is not given by their physical placement in memory, where each node contains data and a reference (a link) to the next node in the sequence.

````carousel

```python
# A node holds a value and a reference to the next node. The list is the
# first node, the head, and each node points at the one after it. The last
# node points at nothing (None).
class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next


def from_values(values):
    head = None
    for value in reversed(values):
        head = Node(value, head)          # each new node points at the rest
    return head


def show(head):
    parts = []
    node = head
    while node is not None:
        parts.append(str(node.value))
        node = node.next
    return " -> ".join(parts + ["None"])


def length(head):
    count = 0
    while head is not None:
        count += 1
        head = head.next
    return count


def contains(head, value):
    while head is not None:
        if head.value == value:
            return True
        head = head.next
    return False


def yes(flag):
    return "yes" if flag else "no"


head = from_values([10, 20, 30, 40])
print(show(head))
print("length:", length(head))
print("contains 30?", yes(contains(head, 30)), " contains 35?",
      yes(contains(head, 35)))
print("the second node is the head's next:", yes(head.next.value == 20))
print("the empty list:", show(None), "with length", length(None))

# Two names for one node are one node.
alias = head.next
alias.value = 99
print("changed through another name:", show(head))
```

```text
10 -> 20 -> 30 -> 40 -> None
length: 4
contains 30? yes  contains 35? no
the second node is the head's next: yes
the empty list: None with length 0
changed through another name: 10 -> 99 -> 30 -> 40 -> None
```

<!-- slide -->

```javascript
// A node holds a value and a reference to the next node. The list is the
// first node, the head, and each node points at the one after it. The last
// node points at nothing (null, written None below to match Python).
class Node {
  constructor(value, next = null) {
    this.value = value;
    this.next = next;
  }
}

function fromValues(values) {
  let head = null;
  for (const value of [...values].reverse()) {
    head = new Node(value, head); // each new node points at the rest
  }
  return head;
}

function show(head) {
  const parts = [];
  for (let node = head; node !== null; node = node.next) {
    parts.push(String(node.value));
  }
  return [...parts, "None"].join(" -> ");
}

function length(head) {
  let count = 0;
  for (let node = head; node !== null; node = node.next) count++;
  return count;
}

function contains(head, value) {
  for (let node = head; node !== null; node = node.next) {
    if (node.value === value) return true;
  }
  return false;
}

const yes = (flag) => (flag ? "yes" : "no");

const head = fromValues([10, 20, 30, 40]);
console.log(show(head));
console.log("length:", length(head));
console.log("contains 30?", yes(contains(head, 30)), " contains 35?",
  yes(contains(head, 35)));
const second = yes(head.next.value === 20);
console.log("the second node is the head's next:", second);
console.log("the empty list:", show(null), "with length", length(null));

// Two names for one node are one node.
const alias = head.next;
alias.value = 99;
console.log("changed through another name:", show(head));
```

```text
10 -> 20 -> 30 -> 40 -> None
length: 4
contains 30? yes  contains 35? no
the second node is the head's next: yes
the empty list: None with length 0
changed through another name: 10 -> 99 -> 30 -> 40 -> None
```

````

The first lines build the list 10, 20, 30, 40, from the back (each new node points at the rest), and walk it. Walking is the loop that all the others are variations of: start at the head, do something, move to `next`, stop at `None`. Its length is 4, and it contains 30 but not 35. The empty list is the head `None`, and its length is 0: the empty list is not a special object, it is no node at all.

The last two lines show what a reference is. `alias` is a second name for the second node, and changing its value changes the list that is printed through the head: there is one node and two names for it, as in the grid of the last lecture, where three rows were one list.

## Reaching an item

To reach the item at index i of an array there is one step: the address is the start plus i items. A node has no such address. To reach the node at index i, start at the head and follow i links.

````carousel

```python
# To reach the item at index i of an array, one step: the address is the
# start plus i items. To reach the node at index i of a linked list there
# is no address to compute: start at the head and follow i references.
class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next


def from_values(values):
    head = None
    for value in reversed(values):
        head = Node(value, head)
    return head


def get(head, index):
    steps = 0
    node = head
    while steps < index:
        node = node.next
        steps += 1
    return node.value, steps + 1          # the value, and the nodes visited


n = 1000
items = list(range(0, 10 * n, 10))
head = from_values(items)
print("n =", n, "(the item at index i is 10 * i)")
print("index  array steps  list nodes visited  value")
for index in [0, 1, 10, 500, 999]:
    value, visited = get(head, index)
    assert value == items[index]
    print(f"{index:5d}  {1:11d}  {visited:18d}  {value:5d}")

# Asking for every index one at a time repeats the walk from the head.
total = sum(get(head, i)[1] for i in range(n))
print("asking for every index one at a time:", f"{total:,}", "visits")
print("walking the list once:", n, "visits")
```

```text
n = 1000 (the item at index i is 10 * i)
index  array steps  list nodes visited  value
    0            1                   1      0
    1            1                   2     10
   10            1                  11    100
  500            1                 501   5000
  999            1                1000   9990
asking for every index one at a time: 500,500 visits
walking the list once: 1000 visits
```

<!-- slide -->

```javascript
// To reach the item at index i of an array, one step: the address is the
// start plus i items. To reach the node at index i of a linked list there
// is no address to compute: start at the head and follow i references.
class Node {
  constructor(value, next = null) {
    this.value = value;
    this.next = next;
  }
}

function fromValues(values) {
  let head = null;
  for (const value of [...values].reverse()) head = new Node(value, head);
  return head;
}

function get(head, index) {
  let steps = 0;
  let node = head;
  while (steps < index) {
    node = node.next;
    steps++;
  }
  return [node.value, steps + 1]; // the value, and the nodes visited
}

const n = 1000;
const items = Array.from({ length: n }, (_, i) => 10 * i);
const head = fromValues(items);
console.log("n =", n, "(the item at index i is 10 * i)");
console.log("index  array steps  list nodes visited  value");
for (const index of [0, 1, 10, 500, 999]) {
  const [value, visited] = get(head, index);
  const cells = [index, 1, visited, value];
  const wide = [5, 11, 18, 5];
  console.log(cells.map((c, i) => String(c).padStart(wide[i])).join("  "));
}

// Asking for every index one at a time repeats the walk from the head.
let total = 0;
for (let i = 0; i < n; i++) total += get(head, i)[1];
console.log("asking for every index one at a time:",
  total.toLocaleString("en-US"), "visits");
console.log("walking the list once:", n, "visits");
```

```text
n = 1000 (the item at index i is 10 * i)
index  array steps  list nodes visited  value
    0            1                   1      0
    1            1                   2     10
   10            1                  11    100
  500            1                 501   5000
  999            1                1000   9990
asking for every index one at a time: 500,500 visits
walking the list once: 1000 visits
```

````

For a list of 1,000 items the table shows the nodes visited: 1 for index 0, 11 for index 10, **501 for index 500**, and 1,000 for the last. An array takes one step each time. The last two lines are the sting: asking for every index one at a time, each time from the head, visits 500,500 nodes, where one walk along the list visits 1,000. So a linked list is never indexed in a loop: you walk it once and carry the node along.

Wikipedia's comparison table says the same: looking up an element by index is Θ(n) in a linked list and Θ(1) in an array. Linked lists allow only sequential access.

## Inserting

There are three places to insert, and they cost differently.

- **At the head.** The new node points at the old head and becomes the head. One step, however long the list.
- **After a node you already hold.** Two pointer changes: `new.next = node.next` and `node.next = new`. One step.
- **At index i.** First walk to the node before the place, which takes i − 1 steps, and then insert after it.

<!-- play: list-pointers -->
````carousel

```python
# Inserting a node. Three places, and what each one costs in nodes visited.
class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next


def show(head):
    parts = []
    while head is not None:
        parts.append(str(head.value))
        head = head.next
    return " -> ".join(parts + ["None"])


def from_values(values):
    head = None
    for value in reversed(values):
        head = Node(value, head)
    return head


# At the head: the new node points at the old head, and becomes the head.
def insert_first(head, value):
    return Node(value, head)


# After a node we already hold: two pointer changes, in THIS order.
def insert_after(node, value):
    node.next = Node(value, node.next)    # new.next = old next, then link


# At index i: walk to the node before it (i - 1 steps), then insert after.
def insert_at(head, index, value):
    if index == 0:
        return insert_first(head, value), 0
    node = head
    steps = 0
    for _ in range(index - 1):
        node = node.next
        steps += 1
    insert_after(node, value)
    return head, steps


head = from_values([10, 20, 30])
head = insert_first(head, 5)
print("at the head:    ", show(head))
insert_after(head.next, 15)
print("after the 10:   ", show(head))
head, steps = insert_at(head, 3, 25)
print("at index 3:     ", show(head), f"({steps} steps to get there)")

# The wrong order loses the rest of the list: the link to it is overwritten
# before it has been copied into the new node.
def insert_after_wrong(node, value):
    new = Node(value)
    node.next = new                       # the old next is gone from here
    new.next = node.next                  # so this points at the new node


broken = from_values([1, 2, 3, 4])
insert_after_wrong(broken.next, 99)
parts = []
node = broken
while node is not None and len(parts) < 6:
    parts.append(str(node.value))
    node = node.next
print("wrong order:    ", " -> ".join(parts), "... (it never ends)")
```

```text
at the head:     5 -> 10 -> 20 -> 30 -> None
after the 10:    5 -> 10 -> 15 -> 20 -> 30 -> None
at index 3:      5 -> 10 -> 15 -> 25 -> 20 -> 30 -> None (2 steps to get there)
wrong order:     1 -> 2 -> 99 -> 99 -> 99 -> 99 ... (it never ends)
```

<!-- slide -->

```javascript
// Inserting a node. Three places, and what each one costs in nodes visited.
class Node {
  constructor(value, next = null) {
    this.value = value;
    this.next = next;
  }
}

function show(head) {
  const parts = [];
  for (let node = head; node !== null; node = node.next) {
    parts.push(String(node.value));
  }
  return [...parts, "None"].join(" -> ");
}

function fromValues(values) {
  let head = null;
  for (const value of [...values].reverse()) head = new Node(value, head);
  return head;
}

// At the head: the new node points at the old head, and becomes the head.
const insertFirst = (head, value) => new Node(value, head);

// After a node we already hold: two pointer changes, in THIS order.
function insertAfter(node, value) {
  node.next = new Node(value, node.next); // new.next = old next, then link
}

// At index i: walk to the node before it (i - 1 steps), insert after it.
function insertAt(head, index, value) {
  if (index === 0) return [insertFirst(head, value), 0];
  let node = head;
  let steps = 0;
  for (let k = 0; k < index - 1; k++) {
    node = node.next;
    steps++;
  }
  insertAfter(node, value);
  return [head, steps];
}

let head = fromValues([10, 20, 30]);
head = insertFirst(head, 5);
console.log("at the head:    ", show(head));
insertAfter(head.next, 15);
console.log("after the 10:   ", show(head));
let steps;
[head, steps] = insertAt(head, 3, 25);
const note = `(${steps} steps to get there)`;
console.log("at index 3:     ", show(head), note);

// The wrong order loses the rest of the list: the link to it is
// overwritten before it has been copied into the new node.
function insertAfterWrong(node, value) {
  const added = new Node(value);
  node.next = added; // the old next is gone from here
  added.next = node.next; // so this points at the new node
}

const broken = fromValues([1, 2, 3, 4]);
insertAfterWrong(broken.next, 99);
const parts = [];
let at = broken;
while (at !== null && parts.length < 6) {
  parts.push(String(at.value));
  at = at.next;
}
console.log("wrong order:    ", parts.join(" -> "), "... (it never ends)");
```

```text
at the head:     5 -> 10 -> 20 -> 30 -> None
after the 10:    5 -> 10 -> 15 -> 20 -> 30 -> None
at index 3:      5 -> 10 -> 15 -> 25 -> 20 -> 30 -> None (2 steps to get there)
wrong order:     1 -> 2 -> 99 -> 99 -> 99 -> 99 ... (it never ends)
```

````

The first three lines insert 5 at the head, 15 after the 10, and 25 at index 3, which takes 2 steps to reach the node before it. The fourth line is the bug that every beginner writes once. **The order of the two pointer changes matters.** If `node.next = new` is done first, the only pointer to the rest of the list has just been overwritten, and the next line `new.next = node.next` copies the new node's own address into itself: the new node points at itself. The list is `1 -> 2 -> 99 -> 99 -> 99 ...`, and the 3 and the 4 are lost, with nothing left that points at them. The rule is: **copy first, then link**. Point the new node at what comes next while you still can find it, and only then change the node before.

## Removing

To unlink a node you need the node **before** it, so that its `next` can skip over the one being removed. For the nodes after the head that is easy: while looking at `node.next`, you are holding `node`. For the **head** there is no node before it, so the head is a case of its own: the head becomes `head.next`.

A **dummy node** put in front of the head gives the head a node before it, and with it the special case goes away. Wikipedia's article describes this as a sentinel node: an extra node added before the first data record, which simplifies and speeds up some list-handling algorithms, at the price of a little extra space. It is the same idea as the 0 put in front of the running totals of the last lecture.

````carousel

```python
# Removing the first node that holds a value. To unlink a node you need the
# node BEFORE it, so that its next can skip over the one being removed.
# The head has none: a dummy node placed in front gives it one.
class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next


def from_values(values):
    head = None
    for value in reversed(values):
        head = Node(value, head)
    return head


def show(head):
    parts = []
    while head is not None:
        parts.append(str(head.value))
        head = head.next
    return " -> ".join(parts + ["None"])


# With a special case for the head.
def remove_first_match(head, value):
    if head is None:
        return None, False
    if head.value == value:
        return head.next, True
    node = head
    while node.next is not None:
        if node.next.value == value:
            node.next = node.next.next    # skip over it
            return head, True
        node = node.next
    return head, False


# With a dummy node: the head is no longer special.
def remove_first_match_dummy(head, value):
    dummy = Node(None, head)
    node = dummy
    while node.next is not None:
        if node.next.value == value:
            node.next = node.next.next
            return dummy.next, True
        node = node.next
    return dummy.next, False


four = [10, 20, 30, 40]
cases = [(four, 10), (four, 30), (four, 40), (four, 99), ([7], 7), ([], 7),
         ([5, 5, 5], 5)]
same = True
for values, value in cases:
    first, found1 = remove_first_match(from_values(values), value)
    second, found2 = remove_first_match_dummy(from_values(values), value)
    same = same and show(first) == show(second) and found1 == found2
    print(f"remove {value} from {values}:", show(first), "found" if found1
          else "not found")
print("both versions agree on every case:", "yes" if same else "no")
```

```text
remove 10 from [10, 20, 30, 40]: 20 -> 30 -> 40 -> None found
remove 30 from [10, 20, 30, 40]: 10 -> 20 -> 40 -> None found
remove 40 from [10, 20, 30, 40]: 10 -> 20 -> 30 -> None found
remove 99 from [10, 20, 30, 40]: 10 -> 20 -> 30 -> 40 -> None not found
remove 7 from [7]: None found
remove 7 from []: None not found
remove 5 from [5, 5, 5]: 5 -> 5 -> None found
both versions agree on every case: yes
```

<!-- slide -->

```javascript
// Removing the first node that holds a value. To unlink a node you need
// the node BEFORE it, so that its next can skip over the one being removed.
// The head has none: a dummy node placed in front gives it one.
class Node {
  constructor(value, next = null) {
    this.value = value;
    this.next = next;
  }
}

function fromValues(values) {
  let head = null;
  for (const value of [...values].reverse()) head = new Node(value, head);
  return head;
}

function show(head) {
  const parts = [];
  for (let node = head; node !== null; node = node.next) {
    parts.push(String(node.value));
  }
  return [...parts, "None"].join(" -> ");
}

// With a special case for the head.
function removeFirstMatch(head, value) {
  if (head === null) return [null, false];
  if (head.value === value) return [head.next, true];
  let node = head;
  while (node.next !== null) {
    if (node.next.value === value) {
      node.next = node.next.next; // skip over it
      return [head, true];
    }
    node = node.next;
  }
  return [head, false];
}

// With a dummy node: the head is no longer special.
function removeFirstMatchDummy(head, value) {
  const dummy = new Node(null, head);
  let node = dummy;
  while (node.next !== null) {
    if (node.next.value === value) {
      node.next = node.next.next;
      return [dummy.next, true];
    }
    node = node.next;
  }
  return [dummy.next, false];
}

const four = [10, 20, 30, 40];
const cases = [[four, 10], [four, 30], [four, 40], [four, 99], [[7], 7],
  [[], 7], [[5, 5, 5], 5]];
let same = true;
for (const [values, value] of cases) {
  const [first, found1] = removeFirstMatch(fromValues(values), value);
  const [second, found2] = removeFirstMatchDummy(fromValues(values), value);
  same = same && show(first) === show(second) && found1 === found2;
  const list = "[" + values.join(", ") + "]";
  console.log(`remove ${value} from ${list}:`, show(first),
    found1 ? "found" : "not found");
}
console.log("both versions agree on every case:", same ? "yes" : "no");
```

```text
remove 10 from [10, 20, 30, 40]: 20 -> 30 -> 40 -> None found
remove 30 from [10, 20, 30, 40]: 10 -> 20 -> 40 -> None found
remove 40 from [10, 20, 30, 40]: 10 -> 20 -> 30 -> None found
remove 99 from [10, 20, 30, 40]: 10 -> 20 -> 30 -> 40 -> None not found
remove 7 from [7]: None found
remove 7 from []: None not found
remove 5 from [5, 5, 5]: 5 -> 5 -> None found
both versions agree on every case: yes
```

````

The two functions remove the first node that holds a value. One has an `if` for the head, and the other has a dummy node and no `if`. The table shows what happens when the value is at the head (10), in the middle (30), at the end (40), not there (99), in a list of one (7), in an empty list, and when there are several (5 in 5, 5, 5: only the first goes). The last line is the check: the two versions agree on every case.

**Taking out the last node is where the bookkeeping goes wrong.** If the list also keeps a pointer to its last node (a **tail**, so that adding at the end takes one step), removing the last node must move the tail back to the node before it. Forgetting that is the classic bug of the problem below: the next `add_last` attaches the new node to a node that is no longer in the list, and the new item vanishes.

## Reversing a list

To reverse a list in place, turn every link round. Three variables walk along: `previous` is the front of the part already reversed, `current` is the node being turned, and `following` remembers the rest of the list before the link is cut. Each node takes three steps, and **their order is the whole trick**: remember the rest, turn the link round, step forward. Turn the link first and the rest of the list is lost, as with the insert.

````carousel

```python
# Reversing a list by turning each link round. Three variables walk along:
# `previous` is the front of the part already reversed, `current` is the
# node being turned, and `following` remembers the rest before the link is
# cut. The order of the three lines inside the loop is the whole trick.
class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next


def from_values(values):
    head = None
    for value in reversed(values):
        head = Node(value, head)
    return head


def show(head):
    parts = []
    while head is not None:
        parts.append(str(head.value))
        head = head.next
    return " -> ".join(parts + ["None"])


def reverse(head, trace=None):
    previous = None
    current = head
    while current is not None:
        following = current.next          # 1. remember the rest
        current.next = previous           # 2. turn this link round
        previous = current                # 3. step forward
        current = following
        if trace is not None:
            done, todo = show(previous), show(current)
            trace.append(f"reversed: {done}   to do: {todo}")
    return previous


head = from_values([10, 20, 30, 40])
oldest = head
steps = []
new_head = reverse(head, steps)
print(*steps, sep="\n")
print("the old head is now the last node:", show(oldest))
print("the old last node is the new head:", show(new_head))

wrong = 0
x = 1
for size in range(0, 40):
    values = []
    for _ in range(size):
        x = (75 * x + 74) % 65537
        values.append(x % 100)
    after = reverse(from_values(values))
    again = []
    while after is not None:
        again.append(after.value)
        after = after.next
    wrong += again != values[::-1]
print("40 lists of 0 to 39 numbers against reversed():", wrong, "wrong")

long = from_values(list(range(100000)))
long = reverse(long)
print("100,000 nodes reversed: first", long.value)
```

```text
reversed: 10 -> None   to do: 20 -> 30 -> 40 -> None
reversed: 20 -> 10 -> None   to do: 30 -> 40 -> None
reversed: 30 -> 20 -> 10 -> None   to do: 40 -> None
reversed: 40 -> 30 -> 20 -> 10 -> None   to do: None
the old head is now the last node: 10 -> None
the old last node is the new head: 40 -> 30 -> 20 -> 10 -> None
40 lists of 0 to 39 numbers against reversed(): 0 wrong
100,000 nodes reversed: first 99999
```

<!-- slide -->

```javascript
// Reversing a list by turning each link round. Three variables walk along:
// `previous` is the front of the part already reversed, `current` is the
// node being turned, and `following` remembers the rest before the link is
// cut. The order of the three lines inside the loop is the whole trick.
class Node {
  constructor(value, next = null) {
    this.value = value;
    this.next = next;
  }
}

function fromValues(values) {
  let head = null;
  for (const value of [...values].reverse()) head = new Node(value, head);
  return head;
}

function show(head) {
  const parts = [];
  for (let node = head; node !== null; node = node.next) {
    parts.push(String(node.value));
  }
  return [...parts, "None"].join(" -> ");
}

function reverse(head, trace = null) {
  let previous = null;
  let current = head;
  while (current !== null) {
    const following = current.next; // 1. remember the rest
    current.next = previous; // 2. turn this link round
    previous = current; // 3. step forward
    current = following;
    if (trace !== null) {
      const [done, todo] = [show(previous), show(current)];
      trace.push(`reversed: ${done}   to do: ${todo}`);
    }
  }
  return previous;
}

const head = fromValues([10, 20, 30, 40]);
const oldest = head;
const steps = [];
const newHead = reverse(head, steps);
console.log(steps.join("\n"));
console.log("the old head is now the last node:", show(oldest));
console.log("the old last node is the new head:", show(newHead));

let wrong = 0;
let x = 1;
for (let size = 0; size < 40; size++) {
  const values = [];
  for (let i = 0; i < size; i++) {
    x = (75 * x + 74) % 65537;
    values.push(x % 100);
  }
  let after = reverse(fromValues(values));
  const again = [];
  while (after !== null) {
    again.push(after.value);
    after = after.next;
  }
  if (again.join() !== [...values].reverse().join()) wrong++;
}
const what = "40 lists of 0 to 39 numbers against reversed():";
console.log(what, wrong, "wrong");

let long = fromValues(Array.from({ length: 100000 }, (_, i) => i));
long = reverse(long);
console.log("100,000 nodes reversed: first", long.value);
```

```text
reversed: 10 -> None   to do: 20 -> 30 -> 40 -> None
reversed: 20 -> 10 -> None   to do: 30 -> 40 -> None
reversed: 30 -> 20 -> 10 -> None   to do: 40 -> None
reversed: 40 -> 30 -> 20 -> 10 -> None   to do: None
the old head is now the last node: 10 -> None
the old last node is the new head: 40 -> 30 -> 20 -> 10 -> None
40 lists of 0 to 39 numbers against reversed(): 0 wrong
100,000 nodes reversed: first 99999
```

````

The trace shows the list after each node: the reversed part grows at the front (`10`, then `20 -> 10`, then `30 -> 20 -> 10`) and what is still to do shrinks. At the end the old head is the last node, pointing at `None`, and the old last node is the head. The check is the 40 lists of up to 39 numbers against Python's `reversed`, and the last line is a list of 100,000 nodes reversed with a loop: there is no recursion, so no limit on the length.

## Two pointers at different speeds

Move `slow` one node at a time and `fast` two at a time. When `fast` reaches the end, `slow` is halfway: that is the **middle** of the list, found in one pass without knowing the length. And if the list loops back on itself, so that the last node points at an earlier one, `fast` laps `slow` inside the loop, and they meet: that is how a **cycle** is detected, in constant memory.

````carousel

```python
# Two pointers that move at different speeds. `slow` takes one step and
# `fast` takes two. When fast reaches the end, slow is halfway. And if the
# list loops back on itself, fast laps slow and they meet.
class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next


def from_values(values):
    head = None
    for value in reversed(values):
        head = Node(value, head)
    return head


def middle(head):
    slow = fast = head
    while fast is not None and fast.next is not None:
        slow = slow.next
        fast = fast.next.next
    return slow.value if slow is not None else None


def has_cycle(head):
    slow = fast = head
    while fast is not None and fast.next is not None:
        slow = slow.next
        fast = fast.next.next
        if slow is fast:
            return True
    return False


# The same answer the slow way: remember every node seen.
def has_cycle_slow(head):
    seen = set()
    while head is not None:
        if id(head) in seen:
            return True
        seen.add(id(head))
        head = head.next
    return False


def yes(flag):
    return "yes" if flag else "no"


print("length  middle (the second of two, when there are two)")
for n in range(1, 9):
    print(f"{n:6d}  {middle(from_values(list(range(1, n + 1))))}")
print("the empty list:", middle(None))

# A cycle: link the last node back to the node at position `start`.
def with_cycle(n, start):
    head = from_values(list(range(n)))
    if start >= 0:
        nodes = []
        node = head
        while node is not None:
            nodes.append(node)
            node = node.next
        nodes[-1].next = nodes[start]
    return head


wrong = 0
for n in range(1, 13):
    for start in range(-1, n):
        wrong += has_cycle(with_cycle(n, start)) != has_cycle_slow(
            with_cycle(n, start))
print("a list of 6 that loops back to its 3rd node:",
      yes(has_cycle(with_cycle(6, 2))))
print("a list of 6 that does not loop:", yes(has_cycle(with_cycle(6, -1))))
print("every list of 1 to 12 nodes, every loop, against the slow",
      "way:", wrong, "wrong")
```

```text
length  middle (the second of two, when there are two)
     1  1
     2  2
     3  2
     4  3
     5  3
     6  4
     7  4
     8  5
the empty list: None
a list of 6 that loops back to its 3rd node: yes
a list of 6 that does not loop: no
every list of 1 to 12 nodes, every loop, against the slow way: 0 wrong
```

<!-- slide -->

```javascript
// Two pointers that move at different speeds. `slow` takes one step and
// `fast` takes two. When fast reaches the end, slow is halfway. And if the
// list loops back on itself, fast laps slow and they meet.
class Node {
  constructor(value, next = null) {
    this.value = value;
    this.next = next;
  }
}

function fromValues(values) {
  let head = null;
  for (const value of [...values].reverse()) head = new Node(value, head);
  return head;
}

function middle(head) {
  let slow = head;
  let fast = head;
  while (fast !== null && fast.next !== null) {
    slow = slow.next;
    fast = fast.next.next;
  }
  return slow !== null ? slow.value : null;
}

function hasCycle(head) {
  let slow = head;
  let fast = head;
  while (fast !== null && fast.next !== null) {
    slow = slow.next;
    fast = fast.next.next;
    if (slow === fast) return true;
  }
  return false;
}

// The same answer the slow way: remember every node seen.
function hasCycleSlow(head) {
  const seen = new Set();
  for (let node = head; node !== null; node = node.next) {
    if (seen.has(node)) return true;
    seen.add(node);
  }
  return false;
}

const yes = (flag) => (flag ? "yes" : "no");

console.log("length  middle (the second of two, when there are two)");
for (let n = 1; n <= 8; n++) {
  const list = fromValues(Array.from({ length: n }, (_, i) => i + 1));
  console.log(String(n).padStart(6) + "  " + middle(list));
}
console.log("the empty list:", middle(null) === null ? "None" : "?");

// A cycle: link the last node back to the node at position `start`.
function withCycle(n, start) {
  const head = fromValues(Array.from({ length: n }, (_, i) => i));
  if (start >= 0) {
    const nodes = [];
    for (let node = head; node !== null; node = node.next) nodes.push(node);
    nodes[nodes.length - 1].next = nodes[start];
  }
  return head;
}

let wrong = 0;
for (let n = 1; n <= 12; n++) {
  for (let start = -1; start < n; start++) {
    const [one, two] = [withCycle(n, start), withCycle(n, start)];
    if (hasCycle(one) !== hasCycleSlow(two)) wrong++;
  }
}
console.log("a list of 6 that loops back to its 3rd node:",
  yes(hasCycle(withCycle(6, 2))));
const straight = yes(hasCycle(withCycle(6, -1)));
console.log("a list of 6 that does not loop:", straight);
console.log("every list of 1 to 12 nodes, every loop, against the slow",
  "way:", wrong, "wrong");
```

```text
length  middle (the second of two, when there are two)
     1  1
     2  2
     3  2
     4  3
     5  3
     6  4
     7  4
     8  5
the empty list: None
a list of 6 that loops back to its 3rd node: yes
a list of 6 that does not loop: no
every list of 1 to 12 nodes, every loop, against the slow way: 0 wrong
```

````

The table gives the middle of lists of 1 to 8 nodes: it is the second of the two middle nodes when the length is even (4 for 1 to 6). The last lines build a list of 6 nodes whose last node points back at the third (a cycle: yes) and a list of 6 with no loop (no), and check the two-pointer method against a slow one that remembers every node it has seen, for every list of 1 to 12 nodes and every place the loop could go: no difference. The slow one uses memory for each node; the two pointers use two variables.

## Linked list or array

| | Array (a dynamic array) | Singly linked list |
|---|---|---|
| Reach the item at index i | one step, Θ(1) | follow i links, Θ(n) |
| Insert at the front | shift every item, Θ(n) | one pointer change, Θ(1) |
| Insert at the end | Θ(1) when there is room | Θ(1) with a tail pointer, Θ(n) without |
| Insert at index i, from the head | shift the items after it | walk to it, then Θ(1) |
| Remove a node you already hold the predecessor of | shift the items after it | one pointer change |
| Memory per item | the item | the item and a reference |
| Neighbours in memory | side by side | wherever they were made |

The comparison table in Wikipedia's article gives the same: Θ(1) against Θ(n) for lookup by index in favour of the array, and Θ(1) against Θ(n) for inserting at the beginning in favour of the list. Its list of drawbacks of linked lists adds two that no operation count shows. Arrays have better **cache locality**: the items are next to each other in memory, so the processor's cache finds the next one already loaded. And the links take space: the storage for them can exceed the size of the data by a factor of two or more.

````carousel

```python
# Counting the work of inserting into the middle of n = 1,000 items. An
# array shifts every item after the place one step along. A linked list
# changes two references, but first has to walk to the place.
n = 1000
print("insert at   array: items moved   list: nodes walked   with a tail")
for index in [0, 1, 500, 999, 1000]:
    moved = n - index                      # the items after the place
    walked = max(index - 1, 0)             # to reach the node before it
    with_tail = 0 if index == n else walked
    print(f"{index:9d}  {moved:19d}  {walked:19d}  {with_tail:11d}")

# Taking items off the FRONT, as a queue does, 5,000 times from 5,000.
size = 5000
array_moves = sum(size - 1 - k for k in range(size))
print("array: items moved in all:", f"{array_moves:,}")
print("list: references changed in all:", f"{size:,}")


# The array's cost, counted by doing it: insert at the front the slow way.
def insert_front(items, value):
    items.append(None)
    for i in range(len(items) - 1, 0, -1):
        items[i] = items[i - 1]
    items[0] = value
    return len(items) - 1                  # items moved


items = list(range(100))
print("inserting at the front of 100 items moved", insert_front(items, -1))
print("and the array is", items[:4], "...")
```

```text
insert at   array: items moved   list: nodes walked   with a tail
        0                 1000                    0            0
        1                  999                    0            0
      500                  500                  499          499
      999                    1                  998          998
     1000                    0                  999            0
array: items moved in all: 12,497,500
list: references changed in all: 5,000
inserting at the front of 100 items moved 100
and the array is [-1, 0, 1, 2] ...
```

<!-- slide -->

```javascript
// Counting the work of inserting into the middle of n = 1,000 items. An
// array shifts every item after the place one step along. A linked list
// changes two references, but first has to walk to the place.
const n = 1000;
const head = "insert at   array: items moved   list: nodes walked";
console.log(head + "   with a tail");
for (const index of [0, 1, 500, 999, 1000]) {
  const moved = n - index; // the items after the place
  const walked = Math.max(index - 1, 0); // to reach the node before it
  const withTail = index === n ? 0 : walked;
  const cells = [index, moved, walked, withTail];
  const wide = [9, 19, 19, 11];
  console.log(cells.map((c, i) => String(c).padStart(wide[i])).join("  "));
}

// Taking items off the FRONT, as a queue does, 5,000 times from 5,000.
const size = 5000;
let arrayMoves = 0;
for (let k = 0; k < size; k++) arrayMoves += size - 1 - k;
const fmt = (v) => v.toLocaleString("en-US");
console.log("array: items moved in all:", fmt(arrayMoves));
console.log("list: references changed in all:", fmt(size));

// The array's cost, counted by doing it: insert at the front the slow way.
function insertFront(items, value) {
  items.push(null);
  for (let i = items.length - 1; i > 0; i--) items[i] = items[i - 1];
  items[0] = value;
  return items.length - 1; // items moved
}

const items = Array.from({ length: 100 }, (_, i) => i);
const moved = insertFront(items, -1);
console.log("inserting at the front of 100 items moved", moved);
console.log("and the array is [" + items.slice(0, 4).join(", ") + "] ...");
```

```text
insert at   array: items moved   list: nodes walked   with a tail
        0                 1000                    0            0
        1                  999                    0            0
      500                  500                  499          499
      999                    1                  998          998
     1000                    0                  999            0
array: items moved in all: 12,497,500
list: references changed in all: 5,000
inserting at the front of 100 items moved 100
and the array is [-1, 0, 1, 2] ...
```

````

The table is for a list of 1,000 items and the place where an item is inserted. At the front the array moves all 1,000 items and the list walks 0 nodes. At index 500 the array moves 500 items and the list walks 499 nodes: **the same order of work**, because getting to the place is the list's cost. Near the end the array moves 1 item and the list walks 998: the array wins. At the very end, a tail pointer makes the list free. So "insertion is O(1) in a linked list" is true only if you already hold the node: it is the *insertion* that is cheap, and not the finding.

The next lines are the case where the list wins by far: taking items off the **front**, as a queue does. From 5,000 items, the array moves 12,497,500 items in all and the list changes 5,000 references. Python's tutorial says the same of its own list: appends and pops from the end are fast, but inserts or pops from the beginning are slow, because all the other elements have to be shifted by one, and it advises `collections.deque` for a queue. The deque documentation adds that a list costs O(n) memory movement for `pop(0)` and `insert(0, v)`, and that a deque, which has fast appends and pops from both ends, has indexed access that is O(1) at both ends but slows to O(n) in the middle. The last lines count the array's cost by doing it: inserting at the front of 100 items moves 100.

In practice an array is the first choice, because the cheap operations of a list are not the ones programs do most. A linked list is the choice for a queue, for a structure whose nodes are already there and are being rewired (an LRU cache, a free list), and for code that holds on to the nodes.

## An iterator over a nested list

The map's last problem is not about links but uses the same idea: remembering where you are. A nested list such as `[[1, 1], 2, [1, 1]]` has lists inside lists, to any depth, and an **iterator** gives its integers one at a time, without building the flat list first. All the iterator needs to remember between two calls is where it is in **each** list it is inside, and that is a **stack of iterators**: one for each level, the top one for the list being read.

`has_next` does the work. It asks the top iterator for its next item. A list: push an iterator for it, and look again (one level down). An integer: keep it and stop. The iterator is finished: pop it (one level up). `next` hands over the kept integer. The integer has to be **kept** until `next` takes it, because `has_next` has to find it to know that it is there, and `has_next` may be asked twice.

````carousel

```python
# An iterator over a nested list of integers, such as [[1, 1], 2, [1, 1]],
# that gives the integers one at a time without building the flat list.
# A stack of iterators remembers where each level of the nesting has got to.
class NestedIterator:
    def __init__(self, nested):
        self.stack = [iter(nested)]
        self.item = None                   # the next integer, once found
        self.found = False

    def has_next(self):
        while not self.found and self.stack:
            try:
                x = next(self.stack[-1])
            except StopIteration:
                self.stack.pop()           # this level is finished
                continue
            if isinstance(x, list):
                self.stack.append(iter(x))  # go down a level
            else:
                self.item, self.found = x, True
        return self.found

    def next(self):
        if not self.has_next():
            raise IndexError("no more integers")
        self.found = False
        return self.item


def flatten(nested):
    it = NestedIterator(nested)
    out = []
    while it.has_next():
        out.append(it.next())
    return out


for nested in [[[1, 1], 2, [1, 1]], [1, [4, [6]]], [[], [[]], []], [], [5]]:
    print(nested, "->", flatten(nested))

# has_next() may be asked twice without losing an item.
def yes(flag):
    return "yes" if flag else "no"


it = NestedIterator([[], [7], 8])
asked = [yes(it.has_next()), yes(it.has_next())]
print("asked twice:", *asked, "then", it.next(), it.next())

# 5,000 levels deep: a recursion would run out of stack, this does not.
deep = [7]
for _ in range(5000):
    deep = [deep]
print("5,000 levels deep:", flatten(deep))


# The check: the same thing by recursion, on small random nesting.
def recursive(nested):
    out = []
    for x in nested:
        out.extend(recursive(x) if isinstance(x, list) else [x])
    return out


def make(x, depth):
    items = []
    for _ in range(x[0] % 4):
        x[0] = (75 * x[0] + 74) % 65537
        if depth < 3 and x[0] % 3 == 0:
            items.append(make(x, depth + 1))
        else:
            items.append(x[0] % 10)
    return items


seed = [1]
wrong = 0
for _ in range(300):
    nested = make(seed, 0)
    seed[0] = (75 * seed[0] + 74) % 65537
    wrong += flatten(nested) != recursive(nested)
print("300 random nestings against the recursion:", wrong, "wrong")
```

```text
[[1, 1], 2, [1, 1]] -> [1, 1, 2, 1, 1]
[1, [4, [6]]] -> [1, 4, 6]
[[], [[]], []] -> []
[] -> []
[5] -> [5]
asked twice: yes yes then 7 8
5,000 levels deep: [7]
300 random nestings against the recursion: 0 wrong
```

<!-- slide -->

```javascript
// An iterator over a nested list of integers, such as [[1, 1], 2, [1, 1]],
// that gives the integers one at a time without building the flat list. A
// stack of iterators remembers where each level of the nesting has got to.
class NestedIterator {
  constructor(nested) {
    this.stack = [nested[Symbol.iterator]()];
    this.item = null; // the next integer, once found
    this.found = false;
  }

  hasNext() {
    while (!this.found && this.stack.length > 0) {
      const step = this.stack[this.stack.length - 1].next();
      if (step.done) {
        this.stack.pop(); // this level is finished
      } else if (Array.isArray(step.value)) {
        this.stack.push(step.value[Symbol.iterator]()); // go down a level
      } else {
        this.item = step.value;
        this.found = true;
      }
    }
    return this.found;
  }

  next() {
    if (!this.hasNext()) throw new Error("no more integers");
    this.found = false;
    return this.item;
  }
}

function flatten(nested) {
  const it = new NestedIterator(nested);
  const out = [];
  while (it.hasNext()) out.push(it.next());
  return out;
}

const text = (x) => (Array.isArray(x) ? `[${x.map(text).join(", ")}]` : x);
const cases = [[[1, 1], 2, [1, 1]], [1, [4, [6]]], [[], [[]], []], [], [5]];
for (const nested of cases) {
  console.log(text(nested), "->", text(flatten(nested)));
}

// hasNext() may be asked twice without losing an item.
const yes = (flag) => (flag ? "yes" : "no");
const it = new NestedIterator([[], [7], 8]);
const asked = [yes(it.hasNext()), yes(it.hasNext())];
console.log("asked twice:", ...asked, "then", it.next(), it.next());

// 5,000 levels deep: a recursion would run out of stack, this does not.
let deep = [7];
for (let i = 0; i < 5000; i++) deep = [deep];
console.log("5,000 levels deep:", text(flatten(deep)));

// The check: the same thing by recursion, on small random nesting.
function recursive(nested) {
  return nested.flatMap((x) => (Array.isArray(x) ? recursive(x) : [x]));
}

function make(state, depth) {
  const items = [];
  const count = state.x % 4;
  for (let i = 0; i < count; i++) {
    state.x = (75 * state.x + 74) % 65537;
    if (depth < 3 && state.x % 3 === 0) items.push(make(state, depth + 1));
    else items.push(state.x % 10);
  }
  return items;
}

const state = { x: 1 };
let wrong = 0;
for (let i = 0; i < 300; i++) {
  const nested = make(state, 0);
  state.x = (75 * state.x + 74) % 65537;
  if (flatten(nested).join() !== recursive(nested).join()) wrong++;
}
console.log("300 random nestings against the recursion:", wrong, "wrong");
```

```text
[[1, 1], 2, [1, 1]] -> [1, 1, 2, 1, 1]
[1, [4, [6]]] -> [1, 4, 6]
[[], [[]], []] -> []
[] -> []
[5] -> [5]
asked twice: yes yes then 7 8
5,000 levels deep: [7]
300 random nestings against the recursion: 0 wrong
```

````

The first lines flatten five nested lists, including `[[], [[]], []]`, which has no integers at all. The next line asks `has_next` twice and loses nothing. The deep line is 5,000 levels of nesting, which a recursive flatten could not do (Python stops a recursion at a depth of about a thousand by default), and the stack of iterators does without trouble, because it is a list on the heap. The check is 300 random nested lists against a recursive flatten. This is also how a tree is walked in order without recursion: the stack remembers the path.

## The day's problems

- **Linked-List** (new): a class with `add_first`, `add_last`, `insert`, `remove_first`, `remove` and `to_list`, with nodes that really are linked, a `tail` so that adding at either end takes one step, and a `size`. The tests include removing the last node and then adding at the end. [Solve it](/practice/code/linked-list/).
- **Design Linked list**: the map describes an objective question on designing the operations and on the cost of insert, delete and search. It has no code to write, and the quiz set of this lecture covers the same ground.
- **Flatten Nested List Iterator** (new): the iterator of the last section, with a stack, `has_next` that can be asked twice, and 5,000 levels of nesting. [Solve it](/practice/code/flatten-nested-list-iterator/).
- **Remove Linked List Elements** (our own): remove every node with a given value, in place, with a dummy node. [Solve it](/practice/code/remove-linked-list-elements/).
- **Delete Duplicates from a Sorted List** (our own): keep the first node of each run of equal values, in one pass. [Solve it](/practice/code/delete-duplicates-sorted-list/).

The older list problems of the site, [Reverse a Linked List](/practice/code/reverse-linked-list/), [Middle of a Linked List](/practice/code/middle-of-linked-list/), [Merge Two Sorted Lists](/practice/code/merge-two-sorted-lists/), [Remove Nth Node From End](/practice/code/remove-nth-node-from-end/), [Palindrome Linked List](/practice/code/palindrome-linked-list/) and [the start of a cycle](/practice/code/linked-list-cycle-start/), call the node `ListNode` and its value `val`; this lecture says `Node` and `value`, and nothing else differs.

## Which operation?

| You want to | Do this | Cost |
|---|---|---|
| walk the list | `node = head; while node: ...; node = node.next` | O(n) |
| the item at index i | walk i links (and do not do it in a loop) | O(i) |
| add at the front | `Node(value, head)` becomes the head | O(1) |
| add at the end | `tail.next = new; tail = new` | O(1) with a tail |
| add after a node you hold | copy `node.next` into the new node, then link | O(1) |
| remove the node after one you hold | `node.next = node.next.next` | O(1) |
| remove a node by value | walk with the node before it, or a dummy in front | O(n) |
| reverse | previous, current, following | O(n), O(1) memory |
| the middle, a cycle | slow and fast pointers | O(n), O(1) memory |
| a queue | a list with a tail, or `collections.deque` | O(1) at each end |

## A recipe

1. **Draw the nodes and the arrows** for the smallest case that has all the cases: an empty list, one node, two nodes, a longer one.
2. **Name what each pointer change does,** and write them on the drawing in order. Before you overwrite a `next`, ask whether anything else still points at what it pointed at.
3. **Find the node before.** For anything that removes or inserts, you hold the predecessor: a dummy node makes the head one.
4. **Watch the extra fields.** If the list has a tail and a size, every operation must keep them true: the first node added, the last removed, and the case of the empty list.
5. **Walk once.** Carry the node along; do not ask for an index in a loop.
6. **Check against a Python list** on many small random operations, as in the last lectures: the slow version here is a list.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| Inserting after a node | `new.next = node.next`, then `node.next = new` | the two lines the other way round: the rest of the list is lost |
| Removing the head | a dummy node in front, or `head = head.next` | `node.next = node.next.next` with no node before the head |
| Removing the last node of a list with a tail | move the tail back to the node before | leaving the tail pointing at a node that is gone |
| The first node of an empty list | it is the head **and** the tail | setting only one of them |
| An empty list | the head is `None`: test for it first | reading `head.next` of `None` |
| Walking with `node.next.next` | check `node.next` is not `None` first | an `AttributeError` at the end |
| Reaching index i in a loop | walk once and carry the node | asking for every index: 500,500 visits for 1,000 nodes |
| Reversing | remember `following` before turning the link | turning the link first |
| A removal inside a loop | do not step on after removing: look at the new next | stepping on and skipping a node |
| A deep structure | a loop, or a stack you keep yourself | recursion on 5,000 levels |
| Two names for one node | know that a change through one shows in the other | copying the node and expecting a list |

## Cheat sheet

| When you see | Think |
|---|---|
| "Reverse a linked list" | previous, current, following; remember the rest first |
| "Middle of a linked list" | slow and fast pointers |
| "Cycle in a linked list" | slow and fast pointers: they meet if there is a loop |
| "Remove the node after X" | `X.next = X.next.next` |
| "Remove the head", "remove by value" | a dummy node in front |
| "Insert in a sorted list" | walk to the node before, copy first, then link |
| "Merge two sorted lists" | a dummy node and a pointer to its tail |
| "The nth node from the end" | two pointers n apart |
| "Constant memory" | pointers, not a Python list |
| "Iterate over a nested structure" | a stack of iterators |

```mermaid
flowchart TD
  Q["A task on a<br>linked list"] --> W{"What is it?"}
  W -->|"insert or remove"| H{"Do you hold the<br>node before?"}
  H -->|"yes"| P["Pointer changes:<br>copy first, then link"]
  H -->|"no"| F["Walk to it, or put a<br>dummy node in front"]
  W -->|"reverse"| R["previous, current,<br>following"]
  W -->|"middle or cycle"| S["Slow and fast<br>pointers"]
  W -->|"an item by index"| A["Walk once; if you need<br>many, an array"]
```

## Real-world examples

- **Queues.** A first-in, first-out queue takes items off the front and puts them on the back, which is a linked list with a head and a tail. Python's own advice is to use `collections.deque` for a queue and not a list, for the reason in the table above.
- **Undo and history.** A chain of states where each knows the one before it (a doubly linked list has a link in both directions, as Wikipedia describes) is how back and forward can be kept, adding at one end.
- **Caches.** An LRU cache keeps its items in a list ordered by when they were last used, so that moving an item to the front, and taking the last one out, are pointer changes: it needs the node in hand, which a lookup table gives it.
- **Memory.** Systems that hand out blocks of memory often keep the free blocks in a list, threaded through the blocks themselves, because taking one and giving one back are pointer changes.
- **Walking a nested structure.** The stack of iterators of the last section is how a program goes through a folder tree or a JSON document without recursion, and without building the list of everything in it.

## Practice

### 1. Insert

The list is 3 -> 5 -> 8 -> None. Put 6 after the 5. Which two pointer changes, and in which order? What does the list look like?

<details>
<summary>Answer</summary>

First `new.next = 5.next` (the new node 6 points at the 8), then `5.next = new` (the 5 points at the 6). The list is **3 -> 5 -> 6 -> 8 -> None**. In the other order the 5 would point at the 6 first, and the 6 would be set to point at what the 5 now points at: itself.

</details>

### 2. Walking

How many nodes are visited to reach the item at index 7 of a linked list?

<details>
<summary>Answer</summary>

**8**: the head is the one at index 0, and each link followed reaches the next, so index 7 is reached after 7 links, having visited 8 nodes. (The table showed 501 for index 500.)

</details>

### 3. Removing

Remove the first 7 from 4 -> 7 -> 7 -> 9. What is left?

<details>
<summary>Answer</summary>

**4 -> 7 -> 9**. Only the first node with the value goes: the 4's `next` skips the first 7 and points at the second one.

</details>

### 4. Reversing

Trace the reversal of 1 -> 2 -> 3: write the reversed part and the part still to do after each node.

<details>
<summary>Answer</summary>

After the first node: reversed **1 -> None**, to do **2 -> 3 -> None**. After the second: reversed **2 -> 1 -> None**, to do **3 -> None**. After the third: reversed **3 -> 2 -> 1 -> None**, to do **None**. The head is the old 3.

</details>

### 5. The middle

Which node is the middle of 1 -> 2 -> 3 -> 4 -> 5 -> 6 -> 7, and of 1 -> 2 -> 3 -> 4 -> 5 -> 6? How many steps does `slow` take?

<details>
<summary>Answer</summary>

For 7 nodes the middle is **4**, found after 3 steps of `slow` (`fast` has taken 3 steps of two and is at the last node). For 6 nodes it is **4**, the second of the two middle nodes, after 3 steps (`fast` falls off the end).

</details>

### 6. Insert at the front

How many items move when 0 is inserted at the front of an array of 1,000 items, and how many nodes does a linked list walk?

<details>
<summary>Answer</summary>

**1,000** items move in the array (all of them one place along), and the list walks **0** nodes: the new node points at the old head. It is the one operation where the list wins at any length.

</details>

### 7. The cost of a loop

A program asks for the item at every index of a linked list of 1,000 items, each time from the head. How many nodes are visited?

<details>
<summary>Answer</summary>

1 + 2 + … + 1,000 = **500,500**, as the program of the lecture printed. One walk along the list visits 1,000.

</details>

### 8. The wrong order

In the list 1 -> 2 -> 3, 9 is to be put after the 2, with the two changes in the wrong order (`node.next = new` first, then `new.next = node.next`). What is the list afterwards, and what happened to the 3?

<details>
<summary>Answer</summary>

The 2 points at the 9, and then the 9 is made to point at what the 2 now points at, the 9: so the list reads **1 -> 2 -> 9 -> 9 -> 9 ...**, a loop on the 9. The 3 is **lost**: nothing points at it any more.

</details>

## Project: a linked list lab

1. Write the class of the first problem, and a **stress test**: a Python list as the model, and 1,000 random operations on both, comparing `to_list()` after each. Check that removing the last node and then adding at the end works.
2. Make it a **doubly** linked list: each node also has `prev`. Which operations get cheaper, and which pointer changes are needed for an insert?
3. Write `remove_nth_from_end(head, n)` with two pointers n apart, in one pass, with a dummy node.
4. Write `merge_sorted(a, b)` of two sorted lists in place, with a dummy node and a pointer to the tail of the answer.
5. Count the node visits of building a list of 10,000 by `add_last` with and without a tail pointer.
6. A challenge: find **where** a cycle starts. After `slow` and `fast` meet, start one pointer at the head and move both one step at a time: they meet at the start of the cycle. Check it against a version with a set, then work out why it works.
7. A challenge: an LRU cache from a dictionary and a doubly linked list, with `get` and `put` in O(1).

## Interview questions

> [!interview] "Reverse a linked list."
> Walk with three variables: `previous` (None at first), `current` (the head), and `following`. In the loop remember `following = current.next`, turn the link with `current.next = previous`, then step: `previous = current`, `current = following`. Return `previous`. O(n) time, O(1) memory, and it works for 100,000 nodes because there is no recursion.

> [!interview] "Find the middle of a linked list in one pass."
> Move `slow` one node and `fast` two nodes at a time. When `fast` is at the end or past it, `slow` is the middle (the second of two, for an even length). Say what you return for an even length, and test an empty list and a list of one.

> [!interview] "Detect a cycle in a linked list."
> Two pointers, one at twice the speed: if there is a cycle they meet, and if `fast` reaches the end there is none. O(n) time and O(1) memory, against a set of the nodes seen, which is O(n) memory. To find where the cycle starts, put one pointer back at the head after they meet and move both one node at a time.

> [!interview] "Remove the nth node from the end."
> Two pointers n apart: move the first n nodes ahead, then move both until the first is at the end, and the second is the node before the one to remove. Use a dummy node so that removing the head is not a special case. One pass.

> [!interview] "When would you use a linked list and not an array?"
> When the operations are at the ends or at a node already held, and not by index: a queue, a free list, an LRU cache. Arrays win by index, by cache locality and by memory, and are the default; Python's own advice is `deque` for a queue and not a list.

> [!interview] "Why is inserting into a linked list O(1) but an insertion by index O(n)?"
> The insertion itself, after a node you hold, is two pointer changes. Getting to the node at index i takes i steps. So it is O(1) only when you already have the node, and O(n) when you have to find it.

## Quiz

1. How many nodes are visited to reach the node at index 4 of a singly linked list (counting the head as index 0)?
   - A) 4
   - B) 5
   - C) 1
   - D) 3
2. To insert a new node after a node `p`, which order of the two changes is right?
   - A) `p.next = new`, then `new.next = p.next`
   - B) `new.next = p.next`, then `p.next = new`
   - C) either order gives the same list
   - D) `new.next = None`, then `p.next = new`
3. What is the cost of taking one node off the front of a singly linked list?
   - A) O(n)
   - B) O(log n)
   - C) O(1)
   - D) O(n²)
4. Why does a dummy node in front of the head help when removing nodes?
   - A) it makes the list shorter
   - B) it gives the head a node before it, so the head is no special case
   - C) it makes the list sorted
   - D) it removes the need for `None`
5. `slow` takes one step and `fast` takes two. `fast` reaches the end of a list of 9 nodes. Which node is `slow` on?
   - A) the 4th
   - B) the 5th
   - C) the 6th
   - D) the 9th
6. A linked list keeps a `tail`. A node is removed and it was the last one. What must be done?
   - A) nothing: the tail is found when needed
   - B) the tail must be moved back to the node before it
   - C) the head must be set to `None`
   - D) the size must be doubled

<details>
<summary>Show Answer Key</summary>

1. **B**: the head is visited, then 4 links are followed: 5 nodes in all.
2. **B**: copy first, then link. The other order overwrites the only pointer to the rest of the list.
3. **C**: the head becomes `head.next`.
4. **B**: every real node, the head too, has a node before it, so one piece of code removes any of them.
5. **B**: `fast` goes from the 1st node to the 3rd, 5th, 7th and 9th: 4 steps, in which `slow` goes from the 1st to the 5th node, the middle.
6. **B**: otherwise the next add at the end attaches to a node that is no longer in the list.

</details>

For more practice, take the full quiz set [Linked lists: nodes, pointers and costs](/practice/quiz/linked-lists-nodes-pointers-and-costs/) (16 questions).

## Glossary

- **Node:** a value and a reference to the next node.
- **Head:** the first node; the list is the head.
- **Tail:** the last node, when the list keeps a reference to it.
- **Pointer, reference:** the link from one node to another, `None` or `null` when it leads nowhere.
- **Singly linked list:** each node points at the next only; **doubly linked:** at the next and at the previous.
- **Dummy (sentinel) node:** an extra node in front of the head, so the head is not a special case.
- **Traversal:** walking the list from the head, following `next`.
- **In place:** changing the links of the list itself, with a constant amount of extra memory.
- **Slow and fast pointers:** two references moving at one and two nodes a step; they find the middle, or meet inside a cycle.
- **Cycle:** a list whose last node points back at an earlier node.
- **Iterator:** an object that gives the items of a collection one at a time, remembering its place.

## Practice problems for this lecture

The problem map sets 3 coding problems for this lecture's day. Two are new here and the third is an objective question that the quiz set covers. Two more problems of our own are added:

| Problem | Level | |
|---|---|---|
| Linked-List: a list class with insert, delete and print, a tail and a size | Beginner | [Solve it now](/practice/code/linked-list/) |
| Flatten Nested List Iterator: an iterator over a list with lists inside lists | Intermediate | [Solve it now](/practice/code/flatten-nested-list-iterator/) |
| Remove Linked List Elements (our own): every node with a value, in place | Beginner | [Solve it now](/practice/code/remove-linked-list-elements/) |
| Delete Duplicates from a Sorted List (our own): one node of each value | Beginner | [Solve it now](/practice/code/delete-duplicates-sorted-list/) |
| Design Linked list: an objective question on the operations and their costs | Intermediate | [Take the quiz](/practice/quiz/linked-lists-nodes-pointers-and-costs/) |

The tests check the answers, not the method. Draw the nodes before you write the code, and check against a Python list on small inputs. The earlier problems [Reverse a Linked List](/practice/code/reverse-linked-list/), [Middle of a Linked List](/practice/code/middle-of-linked-list/) and [Merge Two Sorted Lists](/practice/code/merge-two-sorted-lists/) use the same pointer changes. For a practice quiz, take [Linked lists: nodes, pointers and costs](/practice/quiz/linked-lists-nodes-pointers-and-costs/) (16 questions).

## Go deeper on the site

- [Arrays and Dynamic Arrays](../../02-problem-solving-foundations-1/06-arrays-and-dynamic-arrays/README.md): indexes, slices and what copying costs
- [Time Complexity 1](../../02-problem-solving-foundations-1/04-time-complexity-1/README.md): counting the steps of a loop
- [Problem Solving 3](../13-problem-solving-3/README.md): two names for one object, and the sentinel
- [Problem Solving 2](../12-problem-solving-2/README.md): the stack of choices that an iterator remembers
- [Recursion 1](../06-recursion-1/README.md): the call stack that the stack of iterators replaces
- The [problem map](/practice/problem-map/#lecture-30): this lecture's place in the program

## Further reading & sources

- [Linked list](https://en.wikipedia.org/wiki/Linked_list) (Wikipedia) - the definition (nodes with data and a link to the next), insertion and removal without reorganizing, linear access time, poor cache locality and the storage overhead of links, the comparison with arrays and dynamic arrays, singly and doubly linked lists, and sentinel nodes.
- [Using lists as queues](https://docs.python.org/3/tutorial/datastructures.html#using-lists-as-queues) (Python tutorial) - appends and pops from the end of a list are fast, inserts or pops from the beginning are slow because every other element is shifted, and `collections.deque` is the tool for a queue.
- [collections.deque](https://docs.python.org/3/library/collections.html#collections.deque) (Python documentation) - appends and pops from either end in O(1), the O(n) cost of `pop(0)` and `insert(0, v)` on a list, and indexed access that is O(1) at both ends and slows to O(n) in the middle.

## Next
