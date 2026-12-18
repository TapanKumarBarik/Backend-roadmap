# Linked List 1

<!-- hero: linkedlist -->
**Track 05: Advanced DSA 2 · Lecture 53 of 182 · Day 54** · Prerequisites: [Linked List Basics](../../03-problem-solving-foundations-2/14-linked-list-basics/README.md) (lecture 30): nodes, the dummy node and reversing with three pointers; [Two Pointers](../04-two-pointers/README.md) (lecture 48): two pointers that move at their own pace

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/05-advanced-dsa-2/09-linked-list-1.pdf) (6 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Slow and fast pointers find the middle in one pass:** the fast one moves two nodes for each node of the slow one, so when it runs off the end the slow one is at place `n // 2`. For 100,000 nodes that is 50,000 rounds, where counting first and then walking takes 150,000 steps.
> 2. **To delete a node you need the node before it:** keep a pointer `before` one step behind the slow one, and a list of one node is a special case that becomes `None`.
> 3. **Reversing a part of a list is three variables and two joins:** flip the `next` of `right - left + 1` nodes, then link the old first node of the range to the node after it, and the node before the range to the old last node. The order of the two joins matters. A dummy node in front removes the special case `left = 1`.
> 4. **Reversing in groups of k is the same flip repeated:** count the nodes, flip each whole group, and let the old first node of the group be the `before` of the next. A last group with fewer than k nodes is left alone.
> 5. **The cost is the cost of the walk:** reversing places 2 to 5 of a list of 100,000 nodes flips 4 nodes in place, where copying the values out and writing them back visits 200,000 nodes.

## Roadmap

Lecture 30 built a list and showed three tools: a dummy node, three variables that reverse a list, and two pointers at different speeds. Here they are used on problems that ask for more: **the middle** and the node before it, **a part** of the list reversed, and **groups** of k reversed. Each problem is taught the same way as before: **by hand**, then **the slow way** with its cost counted, then **one change at a time**, each version checked against the one before on random inputs.

The map lists eight problems for this day. Five are on the site already and were taught in lecture 30 or listed beside it: [Middle element of linked list](/practice/code/middle-of-linked-list/), [Reverse Linked List](/practice/code/reverse-linked-list/), [Remove Nth Node from List End](/practice/code/remove-nth-node-from-end/), [Remove Duplicates from Sorted List](/practice/code/delete-duplicates-sorted-list/) and [Linked-List](/practice/code/linked-list/). Three are new: [Delete middle node of a Linked List](/practice/code/delete-middle-node/), [Reverse Link List II](/practice/code/reverse-linked-list-between/) and [K reverse linked list](/practice/code/k-reverse-linked-list/). The map gives a one-line description of each and not its statement, so the statements on the site are our own: the middle is the node at place `n // 2` counting from 0 (the second of two), a last group of fewer than k nodes stays as it is, and the nodes are relinked and never given new values.

After this lecture you will be able to:

- find the middle node in one pass with a slow and a fast pointer, and say what the pointers are when the loop stops
- delete the middle node with a pointer one step behind, and handle the list of one node
- reverse the nodes from place `left` to place `right` with a dummy node, three variables and two joins, in the right order
- reverse a list in groups of k, and say why a short last group stays as it is
- say what each of these costs, and why copying the values out is a different (and weaker) solution

> [!key] Every list problem here is the same few moves: **walk** to the right node, **keep** the node before it (a dummy node makes the head an ordinary node), **flip** `next` pointers with three variables so that nothing is lost, and **join** the two ends in the right order. A slow and a fast pointer find the middle without counting. The work is in the pointers, so each problem is checked on the shortest lists (one node, two nodes, the range at the head, the range at the end), where the joins go wrong.

## A puzzle: the paper chain

Children hold hands in a line, and the teacher stands at one end. She wants the child in the middle, but she cannot count the line from where she stands (the chain is too long to see). She sends two children walking along the line: one takes one step at a time and the other takes two. When the quick one reaches the end of the line, the slow one is in the middle, and nobody has counted anyone. That is the first problem of the day. Now she wants the middle three children to turn round and face the other way: each one lets go of the hand in front and takes the hand of the one who stood behind. The three hands that were let go of must be taken up again at both ends. That is the second.

## Delete the middle: a slow pointer and a fast pointer

[Delete middle node of a Linked List](/practice/code/delete-middle-node/): remove the node at place `n // 2` (counting from 0); with two middles, the second one. Lecture 30 and the site's [Middle element of linked list](/practice/code/middle-of-linked-list/) return the middle; here it is removed.

### By hand

Which node is removed from `10 -> 20 -> 30 -> 40 -> 50`, and from `10 -> 20 -> 30 -> 40`?

<details>
<summary>Answer</summary>

The first list has 5 nodes and place `5 // 2 = 2` is `30`: **10 -> 20 -> 40 -> 50**. The second has 4 nodes and place `4 // 2 = 2` is `30` (the second of the two middles, `20` and `30`): **10 -> 20 -> 40**.

</details>

### Step 1: count, then walk

Count the nodes, then walk `n // 2` steps from the head.

````carousel

```python
# The middle node of a list (the second of the two middles when the
# length is even). Slow: count the nodes, then walk n // 2 steps.
# `steps` counts the nodes the pointer moves over.
class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next


def from_values(values):
    head = None
    for value in reversed(values):
        head = Node(value, head)
    return head


def middle_slow(head):
    steps = 0
    n = 0
    node = head
    while node is not None:
        n += 1
        steps += 1
        node = node.next
    node = head
    for _ in range(n // 2):
        node = node.next
        steps += 1
    return node, steps


for values in [[10, 20, 30, 40, 50], [10, 20, 30, 40], [7]]:
    node, steps = middle_slow(from_values(values))
    print(node.value, "after", steps, "steps")
node, steps = middle_slow(from_values(list(range(100000))))
print(node.value, "after", steps, "steps")
```

```text
30 after 7 steps
30 after 6 steps
7 after 1 steps
50000 after 150000 steps
```

<!-- slide -->

```javascript
// The middle node of a list (the second of the two middles when the
// length is even). Slow: count the nodes, then walk n // 2 steps.
// `steps` counts the nodes the pointer moves over.
class Node {
  constructor(value, next = null) {
    this.value = value;
    this.next = next;
  }
}

function fromValues(values) {
  let head = null;
  for (let i = values.length - 1; i >= 0; i--) {
    head = new Node(values[i], head);
  }
  return head;
}

function middleSlow(head) {
  let steps = 0;
  let n = 0;
  let node = head;
  while (node !== null) {
    n += 1;
    steps += 1;
    node = node.next;
  }
  node = head;
  for (let i = 0; i < Math.floor(n / 2); i++) {
    node = node.next;
    steps += 1;
  }
  return [node, steps];
}

for (const values of [[10, 20, 30, 40, 50], [10, 20, 30, 40], [7]]) {
  const [node, steps] = middleSlow(fromValues(values));
  console.log(node.value, "after", steps, "steps");
}
const big = Array.from({ length: 100000 }, (_, i) => i);
const [node, steps] = middleSlow(fromValues(big));
console.log(node.value, "after", steps, "steps");
```

```text
30 after 7 steps
30 after 6 steps
7 after 1 steps
50000 after 150000 steps
```

````

For 5 nodes it takes 7 steps (5 to count and 2 to walk), and for 100,000 nodes **150,000**: the list is walked one and a half times, and it needs a second pass.

### Step 2: a fast pointer and a slow pointer

Start both at the head. Move the slow one by one node and the fast one by two, while the fast one and the node after it exist. When the loop stops, the fast one has gone twice as far as the slow one, so the slow one is at place `n // 2`: for an odd `n` the fast one is on the last node (`fast.next` is `None`), and for an even `n` it is off the end (`fast` is `None`), and the slow one is on the second middle in both.

````carousel

```python
# Fast and slow pointers: the fast one moves two nodes for each node of
# the slow one. When the fast one runs off the end, the slow one is at
# the middle: one pass, and no count. `loops` counts the rounds.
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
    slow = head
    fast = head
    loops = 0
    while fast is not None and fast.next is not None:
        slow = slow.next
        fast = fast.next.next
        loops += 1
    return slow, loops


for values in [[10, 20, 30, 40, 50], [10, 20, 30, 40], [7]]:
    node, loops = middle(from_values(values))
    print(node.value, "after", loops, "rounds")
node, loops = middle(from_values(list(range(100000))))
print(node.value, "after", loops, "rounds")

wrong = 0
for n in range(1, 60):
    values = list(range(n))
    if middle(from_values(values))[0].value != values[n // 2]:
        wrong += 1
print("wrong:", wrong)
```

```text
30 after 2 rounds
30 after 2 rounds
7 after 0 rounds
50000 after 50000 rounds
wrong: 0
```

<!-- slide -->

```javascript
// Fast and slow pointers: the fast one moves two nodes for each node of
// the slow one. When the fast one runs off the end, the slow one is at
// the middle: one pass, and no count. `loops` counts the rounds.
class Node {
  constructor(value, next = null) {
    this.value = value;
    this.next = next;
  }
}

function fromValues(values) {
  let head = null;
  for (let i = values.length - 1; i >= 0; i--) {
    head = new Node(values[i], head);
  }
  return head;
}

function middle(head) {
  let slow = head;
  let fast = head;
  let loops = 0;
  while (fast !== null && fast.next !== null) {
    slow = slow.next;
    fast = fast.next.next;
    loops += 1;
  }
  return [slow, loops];
}

for (const values of [[10, 20, 30, 40, 50], [10, 20, 30, 40], [7]]) {
  const [node, loops] = middle(fromValues(values));
  console.log(node.value, "after", loops, "rounds");
}
const big = Array.from({ length: 100000 }, (_, i) => i);
const [node, loops] = middle(fromValues(big));
console.log(node.value, "after", loops, "rounds");

let wrong = 0;
for (let n = 1; n < 60; n++) {
  const values = Array.from({ length: n }, (_, i) => i);
  if (middle(fromValues(values))[0].value !== values[Math.floor(n / 2)]) {
    wrong++;
  }
}
console.log("wrong:", wrong);
```

```text
30 after 2 rounds
30 after 2 rounds
7 after 0 rounds
50000 after 50000 rounds
wrong: 0
```

````

For 5 nodes the loop runs 2 rounds and for 100,000 nodes **50,000**, in one pass. A list of one node stops at once (0 rounds) with the slow pointer on the head. Checked against `values[n // 2]` for every length from 1 to 59: **0 wrong**. The test of the loop has two parts, and the order matters: `fast is not None` first, because `fast.next` on `None` is an error.

### Step 3: the node before the middle

To remove a node you change the `next` of the node **before** it, so keep a pointer `before` one step behind the slow one: each round, `before` takes the old place of `slow`. A list of one node has no node before its middle, and the answer is the empty list.

````carousel

```python
# Delete the middle node. The slow pointer needs the node before it, so
# keep `before` one step behind. A one-node list becomes empty.
class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next


def from_values(values):
    head = None
    for value in reversed(values):
        head = Node(value, head)
    return head


def to_values(head):
    out = []
    while head is not None:
        out.append(head.value)
        head = head.next
    return out


def delete_middle(head):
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
    return head


for values in [[10, 20, 30, 40, 50], [10, 20, 30, 40], [10, 20], [7]]:
    result = delete_middle(from_values(values))
    print(*to_values(result) if result else ["empty"])

wrong = 0
for n in range(1, 60):
    values = list(range(n))
    want = values[:n // 2] + values[n // 2 + 1:]
    if to_values(delete_middle(from_values(values))) != want:
        wrong += 1
print("wrong:", wrong)
print(len(to_values(delete_middle(from_values(list(range(100000)))))))
```

```text
10 20 40 50
10 20 40
10
empty
wrong: 0
99999
```

<!-- slide -->

```javascript
// Delete the middle node. The slow pointer needs the node before it, so
// keep `before` one step behind. A one-node list becomes empty.
class Node {
  constructor(value, next = null) {
    this.value = value;
    this.next = next;
  }
}

function fromValues(values) {
  let head = null;
  for (let i = values.length - 1; i >= 0; i--) {
    head = new Node(values[i], head);
  }
  return head;
}

function toValues(head) {
  const out = [];
  while (head !== null) {
    out.push(head.value);
    head = head.next;
  }
  return out;
}

function deleteMiddle(head) {
  if (head.next === null) return null;
  let before = null;
  let slow = head;
  let fast = head;
  while (fast !== null && fast.next !== null) {
    before = slow;
    slow = slow.next;
    fast = fast.next.next;
  }
  before.next = slow.next;
  return head;
}

const lists = [[10, 20, 30, 40, 50], [10, 20, 30, 40], [10, 20], [7]];
for (const values of lists) {
  const result = deleteMiddle(fromValues(values));
  console.log(...(result ? toValues(result) : ["empty"]));
}

let wrong = 0;
for (let n = 1; n < 60; n++) {
  const values = Array.from({ length: n }, (_, i) => i);
  const want = [...values.slice(0, Math.floor(n / 2)),
    ...values.slice(Math.floor(n / 2) + 1)];
  if (toValues(deleteMiddle(fromValues(values))).join() !== want.join()) {
    wrong++;
  }
}
console.log("wrong:", wrong);
const big = Array.from({ length: 100000 }, (_, i) => i);
console.log(toValues(deleteMiddle(fromValues(big))).length);
```

```text
10 20 40 50
10 20 40
10
empty
wrong: 0
99999
```

````

The four lists give `10 20 40 50`, `10 20 40`, `10` and the empty list. Checked against removing place `n // 2` from a Python list for every length from 1 to 59: **0 wrong**; the list of 100,000 nodes has 99,999 after. For a list of two nodes the loop runs once, `before` is the head and the second node is removed.

## Reverse Link List II: a part of the list

[Reverse Link List II](/practice/code/reverse-linked-list-between/): reverse the nodes from place `left` to place `right` (counting from 1), by changing the `next` pointers.

### By hand

What does `1 -> 2 -> 3 -> 4 -> 5 -> 6 -> 7` become with `left = 2` and `right = 5`?

<details>
<summary>Answer</summary>

**1 -> 5 -> 4 -> 3 -> 2 -> 6 -> 7**. The nodes `2, 3, 4, 5` are written backwards, and `1` and `6, 7` stay where they are.

</details>

### Step 1: copy the values out

Read the values into a Python list, reverse that part, and write the values back into the nodes.

````carousel

```python
# Reverse the nodes from place m to place n (counting from 1). Slow: copy
# the values into a list, reverse that part, and write them back.
# `steps` counts the nodes visited in the two passes.
class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next


def from_values(values):
    head = None
    for value in reversed(values):
        head = Node(value, head)
    return head


def to_values(head):
    out = []
    while head is not None:
        out.append(head.value)
        head = head.next
    return out


def reverse_between_slow(head, m, n):
    values = []
    node = head
    steps = 0
    while node is not None:
        values.append(node.value)
        node = node.next
        steps += 1
    values[m - 1:n] = values[m - 1:n][::-1]
    node = head
    for value in values:
        node.value = value
        node = node.next
        steps += 1
    return head, steps


head, steps = reverse_between_slow(from_values([1, 2, 3, 4, 5, 6, 7]), 2, 5)
print(*to_values(head), "after", steps, "steps")
head, steps = reverse_between_slow(from_values(list(range(100000))), 2, 5)
print(*to_values(head)[:7], "after", steps, "steps")
```

```text
1 5 4 3 2 6 7 after 14 steps
0 4 3 2 1 5 6 after 200000 steps
```

<!-- slide -->

```javascript
// Reverse the nodes from place m to place n (counting from 1). Slow: copy
// the values into a list, reverse that part, and write them back.
// `steps` counts the nodes visited in the two passes.
class Node {
  constructor(value, next = null) {
    this.value = value;
    this.next = next;
  }
}

function fromValues(values) {
  let head = null;
  for (let i = values.length - 1; i >= 0; i--) {
    head = new Node(values[i], head);
  }
  return head;
}

function toValues(head) {
  const out = [];
  while (head !== null) {
    out.push(head.value);
    head = head.next;
  }
  return out;
}


function reverseBetweenSlow(head, m, n) {
  const values = [];
  let node = head;
  let steps = 0;
  while (node !== null) {
    values.push(node.value);
    node = node.next;
    steps += 1;
  }
  const part = values.slice(m - 1, n).reverse();
  values.splice(m - 1, n - m + 1, ...part);
  node = head;
  for (const value of values) {
    node.value = value;
    node = node.next;
    steps += 1;
  }
  return [head, steps];
}

const seven = fromValues([1, 2, 3, 4, 5, 6, 7]);
let [head, steps] = reverseBetweenSlow(seven, 2, 5);
console.log(...toValues(head), "after", steps, "steps");
const big = Array.from({ length: 100000 }, (_, i) => i);
[head, steps] = reverseBetweenSlow(fromValues(big), 2, 5);
console.log(...toValues(head).slice(0, 7), "after", steps, "steps");
```

```text
1 5 4 3 2 6 7 after 14 steps
0 4 3 2 1 5 6 after 200000 steps
```

````

It gives the right list, but it does two things we do not want: it visits **every node twice** (14 steps for 7 nodes, and **200,000** for 100,000 nodes, when the range is only 4 nodes), and it moves the **values** and not the nodes, so a node that someone else holds a reference to now has a different value. The problem asks for the nodes to be relinked.

### Step 2: flip the links

Walk to the node `before` the range (a dummy node in front of the head makes this work for `left = 1` too). Then flip the `next` of `right - left + 1` nodes, one at a time, with three variables: `prev` (the part already flipped, which starts as `None`), `cur` (the node being flipped) and `nxt` (the rest of the list, kept before the link is changed, or it is lost). After the loop `prev` is the old node at place `right`, which is now the first of the range, and `cur` is the node after the range. Two joins mend the list. The old first node of the range, which `before.next` still points at, is now the last of it: link it to `cur`. Then link `before` to `prev`. The order matters: the first join reads `before.next`, which the second one changes.

<!-- play: reverse-range -->
````carousel

```python
# In place, by changing the links. Walk to the node `before` place m (a
# dummy node in front makes m = 1 the same as any other). Then flip the
# next pointers of n - m + 1 nodes, one at a time: `prev` is the part
# already flipped, `cur` the node being flipped. At the end, `cur` is the
# node after the range. `flips` counts the nodes flipped.
class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next


def from_values(values):
    head = None
    for value in reversed(values):
        head = Node(value, head)
    return head


def to_values(head):
    out = []
    while head is not None:
        out.append(head.value)
        head = head.next
    return out

def reverse_between(head, m, n):
    dummy = Node(0, head)
    before = dummy
    for _ in range(m - 1):
        before = before.next
    prev = None
    cur = before.next
    flips = 0
    for _ in range(n - m + 1):
        nxt = cur.next
        cur.next = prev
        prev = cur
        cur = nxt
        flips += 1
    before.next.next = cur
    before.next = prev
    return dummy.next, flips


head, flips = reverse_between(from_values([1, 2, 3, 4, 5, 6, 7]), 2, 5)
print(*to_values(head), "after", flips, "flips")
head, flips = reverse_between(from_values([1, 2, 3]), 1, 3)
print(*to_values(head), "after", flips, "flips")
head, flips = reverse_between(from_values(list(range(100000))), 2, 5)
print(*to_values(head)[:7], "after", flips, "flips")


def slow(values, m, n):
    values = values[:]
    values[m - 1:n] = values[m - 1:n][::-1]
    return values


x = 17
wrong = 0
for t in range(300):
    x = (x * 7919 + 13) % 1000003
    size = 1 + x % 12
    x = (x * 7919 + 13) % 1000003
    m = 1 + x % size
    x = (x * 7919 + 13) % 1000003
    n = m + x % (size - m + 1)
    values = list(range(size))
    head, _ = reverse_between(from_values(values), m, n)
    if to_values(head) != slow(values, m, n):
        wrong += 1
print("wrong:", wrong)
```

```text
1 5 4 3 2 6 7 after 4 flips
3 2 1 after 3 flips
0 4 3 2 1 5 6 after 4 flips
wrong: 0
```

<!-- slide -->

```javascript
// In place, by changing the links. Walk to the node `before` place m (a
// dummy node in front makes m = 1 the same as any other). Then flip the
// next pointers of n - m + 1 nodes, one at a time: `prev` is the part
// already flipped, `cur` the node being flipped. At the end, `cur` is the
// node after the range. `flips` counts the nodes flipped.
class Node {
  constructor(value, next = null) {
    this.value = value;
    this.next = next;
  }
}

function fromValues(values) {
  let head = null;
  for (let i = values.length - 1; i >= 0; i--) {
    head = new Node(values[i], head);
  }
  return head;
}

function toValues(head) {
  const out = [];
  while (head !== null) {
    out.push(head.value);
    head = head.next;
  }
  return out;
}

function reverseBetween(head, m, n) {
  const dummy = new Node(0, head);
  let before = dummy;
  for (let i = 0; i < m - 1; i++) before = before.next;
  let prev = null;
  let cur = before.next;
  let flips = 0;
  for (let i = 0; i < n - m + 1; i++) {
    const nxt = cur.next;
    cur.next = prev;
    prev = cur;
    cur = nxt;
    flips += 1;
  }
  before.next.next = cur;
  before.next = prev;
  return [dummy.next, flips];
}

let [head, flips] = reverseBetween(fromValues([1, 2, 3, 4, 5, 6, 7]), 2, 5);
console.log(...toValues(head), "after", flips, "flips");
[head, flips] = reverseBetween(fromValues([1, 2, 3]), 1, 3);
console.log(...toValues(head), "after", flips, "flips");
const big = Array.from({ length: 100000 }, (_, i) => i);
[head, flips] = reverseBetween(fromValues(big), 2, 5);
console.log(...toValues(head).slice(0, 7), "after", flips, "flips");

function slow(values, m, n) {
  const out = values.slice();
  const part = out.slice(m - 1, n).reverse();
  out.splice(m - 1, n - m + 1, ...part);
  return out;
}

let x = 17;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  x = (x * 7919 + 13) % 1000003;
  const size = 1 + (x % 12);
  x = (x * 7919 + 13) % 1000003;
  const m = 1 + (x % size);
  x = (x * 7919 + 13) % 1000003;
  const n = m + (x % (size - m + 1));
  const values = Array.from({ length: size }, (_, i) => i);
  [head] = reverseBetween(fromValues(values), m, n);
  if (toValues(head).join() !== slow(values, m, n).join()) wrong++;
}
console.log("wrong:", wrong);
```

```text
1 5 4 3 2 6 7 after 4 flips
3 2 1 after 3 flips
0 4 3 2 1 5 6 after 4 flips
wrong: 0
```

````

The 7 nodes with places 2 to 5 flip **4 links** (the other three nodes are not touched), and a range of 4 nodes in 100,000 flips 4 links, where step 1 visited 200,000 nodes. The whole list with `left = 1` and `right = 3` gives `3 2 1`: the dummy node makes the head an ordinary node. Checked against reversing a slice of a list, for 300 random lists and ranges: **0 wrong**.

## K reverse: the same flip, for each group

[K reverse linked list](/practice/code/k-reverse-linked-list/): reverse the list in groups of `k` nodes. A last group of fewer than `k` nodes stays as it is.

### By hand

What does `1 -> 2 -> 3 -> 4 -> 5 -> 6 -> 7 -> 8` become with `k = 3`, and with `k = 4`?

<details>
<summary>Answer</summary>

`k = 3`: **3 -> 2 -> 1 -> 6 -> 5 -> 4 -> 7 -> 8** (the groups are `1 2 3` and `4 5 6`; `7 8` is a short group and stays). `k = 4`: **4 -> 3 -> 2 -> 1 -> 8 -> 7 -> 6 -> 5** (two whole groups).

</details>

### Step 1: one group at a time, with a count

Count the nodes: there are `n // k` whole groups, and the last `n % k` nodes stay. Counting first means a group is never reversed and then found to be too short. Each group is the reversal of a range, as in the last ladder: `before` is the last node of the part that is done (a dummy node at the start), and `first = before.next` is the first node of the group, which becomes its **last**. Flip `k` nodes. Then two joins: `first.next = cur`, to the first node of the next group, and `before.next = prev`, to the new first node of the group. And `first` is the new `before`.

````carousel

```python
# Reverse in groups of k; a last group with fewer than k nodes stays as
# it is. Count the nodes, then for each whole group flip its k nodes and
# join it to what comes before and after. `before` is the last node of
# the part that is done.
class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next


def from_values(values):
    head = None
    for value in reversed(values):
        head = Node(value, head)
    return head


def to_values(head):
    out = []
    while head is not None:
        out.append(head.value)
        head = head.next
    return out

def k_reverse(head, k):
    n = 0
    node = head
    while node is not None:
        n += 1
        node = node.next
    dummy = Node(0, head)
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
    return dummy.next


for size, k in [(8, 3), (8, 4), (8, 1), (5, 7)]:
    head = k_reverse(from_values(list(range(1, size + 1))), k)
    print(size, k, *to_values(head))


def slow(values, k):
    out = []
    for start in range(0, len(values) - len(values) % k, k):
        out += values[start:start + k][::-1]
    return out + values[len(values) - len(values) % k:]


x = 17
wrong = 0
for t in range(300):
    x = (x * 7919 + 13) % 1000003
    size = x % 14
    x = (x * 7919 + 13) % 1000003
    k = 1 + x % 5
    values = list(range(size))
    if to_values(k_reverse(from_values(values), k)) != slow(values, k):
        wrong += 1
print("wrong:", wrong)
print(*to_values(k_reverse(from_values(list(range(100000))), 3))[:8])
```

```text
8 3 3 2 1 6 5 4 7 8
8 4 4 3 2 1 8 7 6 5
8 1 1 2 3 4 5 6 7 8
5 7 1 2 3 4 5
wrong: 0
2 1 0 5 4 3 8 7
```

<!-- slide -->

```javascript
// Reverse in groups of k; a last group with fewer than k nodes stays as
// it is. Count the nodes, then for each whole group flip its k nodes and
// join it to what comes before and after. `before` is the last node of
// the part that is done.
class Node {
  constructor(value, next = null) {
    this.value = value;
    this.next = next;
  }
}

function fromValues(values) {
  let head = null;
  for (let i = values.length - 1; i >= 0; i--) {
    head = new Node(values[i], head);
  }
  return head;
}

function toValues(head) {
  const out = [];
  while (head !== null) {
    out.push(head.value);
    head = head.next;
  }
  return out;
}

function kReverse(head, k) {
  let n = 0;
  for (let node = head; node !== null; node = node.next) n += 1;
  const dummy = new Node(0, head);
  let before = dummy;
  for (let g = 0; g < Math.floor(n / k); g++) {
    const first = before.next;
    let prev = null;
    let cur = first;
    for (let i = 0; i < k; i++) {
      const nxt = cur.next;
      cur.next = prev;
      prev = cur;
      cur = nxt;
    }
    first.next = cur;
    before.next = prev;
    before = first;
  }
  return dummy.next;
}

for (const [size, k] of [[8, 3], [8, 4], [8, 1], [5, 7]]) {
  const values = Array.from({ length: size }, (_, i) => i + 1);
  console.log(size, k, ...toValues(kReverse(fromValues(values), k)));
}

function slow(values, k) {
  const whole = values.length - (values.length % k);
  let out = [];
  for (let start = 0; start < whole; start += k) {
    out = out.concat(values.slice(start, start + k).reverse());
  }
  return out.concat(values.slice(whole));
}

let x = 17;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  x = (x * 7919 + 13) % 1000003;
  const size = x % 14;
  x = (x * 7919 + 13) % 1000003;
  const k = 1 + (x % 5);
  const values = Array.from({ length: size }, (_, i) => i);
  const got = toValues(kReverse(fromValues(values), k));
  if (got.join() !== slow(values, k).join()) wrong++;
}
console.log("wrong:", wrong);
const big = Array.from({ length: 100000 }, (_, i) => i);
console.log(...toValues(kReverse(fromValues(big), 3)).slice(0, 8));
```

```text
8 3 3 2 1 6 5 4 7 8
8 4 4 3 2 1 8 7 6 5
8 1 1 2 3 4 5 6 7 8
5 7 1 2 3 4 5
wrong: 0
2 1 0 5 4 3 8 7
```

````

`k = 3` and `k = 4` give the lists of the hand examples, `k = 1` changes nothing, and `k = 7` on 5 nodes changes nothing, because there is no whole group. Checked against reversing slices of a Python list, for 300 random sizes and values of `k`: **0 wrong**; for 100,000 nodes with `k = 3` the list begins `2 1 0 5 4 3 8 7`. Each node is flipped once, and counting is the only extra pass.

## What you already know

Five of the day's problems are on the site already. Lecture 30 taught them or put them beside the basics:

- **Reverse Linked List**: three variables, the whole list: it is Reverse Link List II with `left = 1` and `right = n`. [Solve it](/practice/code/reverse-linked-list/).
- **Middle element of linked list**: the slow and the fast pointer of this lecture, returning the node. [Solve it](/practice/code/middle-of-linked-list/).
- **Remove Nth Node from List End**: two pointers `n` apart, and a dummy node. [Solve it](/practice/code/remove-nth-node-from-end/).
- **Remove Duplicates from Sorted List**: link past a node while the next one has the same value, in one pass. [Solve it](/practice/code/delete-duplicates-sorted-list/).
- **Linked-List**: a class with the operations of a list. [Solve it](/practice/code/linked-list/).

## The day's problems

- **Delete middle node of a Linked List**: the slow and the fast pointer, and `before`; new today. [Solve it](/practice/code/delete-middle-node/).
- **Reverse Link List II**: flip a range with a dummy node, and two joins; new today. [Solve it](/practice/code/reverse-linked-list-between/).
- **K reverse linked list**: the same flip, for every whole group; new today. [Solve it](/practice/code/k-reverse-linked-list/).
- The five on the site already, above.

## Which tool?

| The problem says | Use | It costs |
|---|---|---|
| the middle of a list, without counting | a slow and a fast pointer | one pass, O(1) memory |
| remove a node you reach by walking | a pointer one step behind | one pass |
| the head may change | a dummy node in front | none |
| reverse a part or a whole list | three variables, and two joins | O(length of the part) |
| reverse in groups | count first, then flip each whole group | two passes |
| a list that must keep its nodes | change `next`, never `val` | no copying |

## A recipe

1. **Draw the list** for the shortest cases: one node, two nodes, the range at the head, the range at the end.
2. **Say which node you need:** the middle, the node before it, the node before the range.
3. **Put a dummy node in front** so that the head is an ordinary node.
4. **Flip with three variables,** and save the rest of the list before you change a link.
5. **Join the ends in the right order:** the one that reads a link before the one that changes it.
6. **Check against the same operation on a Python list,** for every small size and every range.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| The loop of fast and slow | `while fast is not None and fast.next is not None` | `fast.next` first: an error on `None` |
| Deleting the middle of one node | return `None` before the loop | `before.next` on `None`: an error |
| Two middles | the second is at `n // 2` | stopping one round early |
| Flipping a link | save `nxt = cur.next` first | `cur.next = prev` first: the rest of the list is lost |
| The two joins | `before.next.next = cur`, then `before.next = prev` | the other order: `before.next` has already changed |
| A range that starts at the head | a dummy node in front | a special case for `left = 1` |
| A short last group | leave it as it is (count first) | reversing it and then finding it was short |
| The next group | `before = first` (the old first node is now the last) | `before = prev`: the new first node |
| Reversing by copying values | relink the nodes | writing values back: other references see new values |
| `return head` after a change | `return dummy.next` | `head`: it may no longer be first |

## Cheat sheet

| When you see | Think |
|---|---|
| "the middle" | slow and fast pointers |
| "remove the middle" | a pointer behind the slow one; a one-node list is empty |
| "reverse from m to n" | dummy node, flip n - m + 1 nodes, two joins |
| "reverse in groups of k" | count, then flip each whole group; `before = first` |
| "do not use extra memory" | pointers only, no copy of the values |
| "the head may change" | a dummy node |

```mermaid
flowchart TD
  Q["A list problem:<br>find, remove or reverse"] --> W{"What do you<br>need to reach?"}
  W -->|"the middle"| M["Slow and fast pointers<br>keep before for a removal"]
  W -->|"a range"| R["Dummy node, walk to before<br>flip with prev, cur, nxt"]
  W -->|"every group of k"| G["Count, then the range flip<br>before = first"]
  R --> J["Join the end first,<br>then the front"]
  G --> J
  M --> E["Check one node,<br>two nodes, head, end"]
  J --> E
```

## Real-world examples

- **Undo histories and playlists.** A list of items where the middle one, a range or a whole block is taken out or turned round without copying the rest is a linked list: the work is changing a few links.
- **Memory allocators.** A free list of memory blocks is a linked list, and removing or merging a block is changing the links of its neighbours, with the node before it kept.
- **Streaming data.** Finding the middle of a stream of unknown length without counting it first is the slow and fast pointer idea: two readers at different speeds.
- **Network packets.** Reordering a group of packets that arrived in the wrong order is reversing a range of a list, with the joins at both ends.
- **Editors.** A text buffer that keeps lines as a list can move a block of lines, which is reversing or relinking a range, without copying the text.

## Practice

### 1. The middle by hand

Where do the slow and the fast pointer stand after each round on `1 -> 2 -> 3 -> 4 -> 5 -> 6`?

<details>
<summary>Answer</summary>

Start: slow on 1, fast on 1. Round 1: slow on 2, fast on 3. Round 2: slow on 3, fast on 5. Round 3: slow on 4, fast off the end (`None`): `fast` is `None`, so the loop stops. The slow pointer is on **4**, the second of the middles (3 and 4), place `6 // 2 = 3`.

</details>

### 2. The node before

For `10 -> 20 -> 30 -> 40`, where is `before` when the loop stops, and what is linked?

<details>
<summary>Answer</summary>

Round 1: `before` is `10`, slow `20`, fast `30`. Round 2: `before` is `20`, slow `30`, fast off the end. `before.next = slow.next` links `20` to `40`: **10 -> 20 -> 40**.

</details>

### 3. Flip three nodes

Flip the links of `a -> b -> c -> d` for the nodes `a`, `b`, `c` only, with `prev` starting as `None`. What does each of the three steps do, and what is left to join?

<details>
<summary>Answer</summary>

`a.next = None` (and `nxt = b`); `b.next = a` (`nxt = c`); `c.next = b` (`nxt = d`). Now `prev` is `c` and `cur` is `d`. The old first node `a`, now the last of the range, still points at nothing: `a.next = d`. And whatever was before `a` must point at `c`.

</details>

### 4. The wrong order

In Reverse Link List II the two joins are written as `before.next = prev` and then `before.next.next = cur`. What goes wrong?

<details>
<summary>Answer</summary>

After `before.next = prev`, `before.next` is the old node at place `right`, not the old node at place `left`. The second line then changes the `next` of the wrong node: `prev.next = cur` links the old last node of the range straight to the node after the range, and the nodes between them are cut out of the list.

</details>

### 5. Groups

What does `1 -> 2 -> 3 -> 4 -> 5` become with `k = 2`, and with `k = 5`?

<details>
<summary>Answer</summary>

`k = 2`: **2 -> 1 -> 4 -> 3 -> 5** (two whole groups, and `5` is a short group). `k = 5`: **5 -> 4 -> 3 -> 2 -> 1** (one whole group).

</details>

### 6. Counting first

Why does K reverse count the nodes before it reverses anything?

<details>
<summary>Answer</summary>

To know how many whole groups there are. A group that is reversed and then found to be too short would have to be reversed back; knowing `n // k` in advance stops after the last whole group and leaves the rest alone.

</details>

### 7. The cost

For a list of 100,000 nodes and `k = 3`, how many nodes are flipped?

<details>
<summary>Answer</summary>

`100000 // 3 = 33,333` whole groups of 3 nodes: **99,999** nodes flipped; one node is in the short last group and stays. Plus one pass to count.

</details>

### 8. Find the bug

A solution of K reverse sets `before = prev` after each group. For which input does it give a wrong answer?

<details>
<summary>Answer</summary>

For `1 -> 2 -> 3 -> 4` with `k = 2`. After the first group `before` is the new first node (`2`) and not the last (`1`), so the second group starts at `2.next`, which is `1` again: it flips `1` and `3` and gives `2 -> 3 -> 1 -> 4`, not `2 -> 1 -> 4 -> 3`. The new `before` must be `first`, the old first node, which is now the last of its group.

</details>

## Project: a list lab

1. Write the middle three ways (count then walk, slow and fast pointers, a Python list of the nodes) and count the steps of each for 5, 6 and 100,000 nodes.
2. Write Delete middle and check it for every length from 1 to 60, and check that the other nodes are the same objects.
3. Write Reverse Link List II and test it on every range of every list of up to 8 nodes, with the head, the end and one node as ranges.
4. Write K reverse, and add the variant where a short last group is also reversed: what changes in the count?
5. Write K reverse with the flip of a range as a helper function, and check that it gives the same lists as the loop.
6. A challenge: reverse the nodes in **alternate** groups of k (reverse k, skip k, reverse k, ...).
7. A challenge: reverse a range that is given by **a node and a count** of nodes, with no positions, and say what you need to find the node before it.
8. A challenge: reverse the second half of a list in place with a slow and a fast pointer, and say how it helps decide whether a list is a palindrome (Palindrome List, lecture 55).

## Interview questions

> [!interview] "Find the middle of a linked list in one pass."
> Keep two pointers at the head. Move the slow one by one node and the fast one by two while the fast one and its next exist. When the loop stops, the slow one is at the middle (the second of two). O(n) time, O(1) memory, no count.

> [!interview] "Delete the middle node of a linked list."
> The same two pointers, with a third pointer one step behind the slow one. When the loop stops, link the node behind to the node after the slow one. A list of one node becomes empty. O(n) time, O(1) memory.

> [!interview] "Reverse a linked list from position m to n."
> Put a dummy node in front of the head and walk to the node before position m. Flip the next pointers of n − m + 1 nodes with prev, cur and next (keeping the rest of the list before changing a link). Then link the old first node of the range to the node after it, and the node before the range to the old last node, in that order. O(n) time, O(1) memory.

> [!interview] "Reverse a linked list in groups of k."
> Count the nodes, then for each whole group flip its k nodes and join it to the part before and the part after; the old first node of the group is the node before the next group. A last group with fewer than k nodes stays as it is. O(n) time, O(1) memory.

> [!interview] "Why is it better to change the links than to swap the values?"
> Nodes can be referred to from elsewhere (an iterator, a map, another list), and swapping values makes those references see different data; values can also be large objects that are expensive to copy. Relinking changes a constant number of pointers per node.

## Quiz

1. In the slow and fast pointer search for the middle, how far has the fast pointer gone when the slow one has gone d nodes?
   - A) d nodes
   - B) 2d nodes
   - C) d / 2 nodes
   - D) n nodes
2. A list has 6 nodes. Which node is the middle that the loop finds?
   - A) The third
   - B) The fourth (place 3, counting from 0)
   - C) Both the third and the fourth
   - D) None
3. What does `before` do when the middle node is deleted?
   - A) It counts the nodes
   - B) It stays one step behind the slow pointer, so the link before the middle can be changed
   - C) It starts at the end
   - D) It moves twice as fast
4. Why does Reverse Link List II use a dummy node in front of the head?
   - A) To store the answer
   - B) So that the node before the range always exists, even when the range starts at the head
   - C) To count the nodes
   - D) It is not needed
5. During the flip, why is `nxt = cur.next` saved before `cur.next = prev`?
   - A) To make the code shorter
   - B) Otherwise the rest of the list is lost when the link is changed
   - C) To count the nodes
   - D) It is not saved
6. After the flip loop of Reverse Link List II, what are `prev` and `cur`?
   - A) `prev` is the old node at place `right` and `cur` is the node after the range
   - B) `prev` is the head and `cur` is the tail
   - C) Both are `None`
   - D) `prev` is the dummy node
7. In K reverse, what becomes the node before the next group?
   - A) The new first node of the group
   - B) The old first node of the group, which is now its last
   - C) The dummy node
   - D) The head
8. What happens to a last group with fewer than k nodes in K reverse?
   - A) It is reversed
   - B) It stays as it is
   - C) It is removed
   - D) It is moved to the front

<details>
<summary>Show Answer Key</summary>

1. **B**: the fast pointer moves two nodes for each one of the slow pointer.
2. **B**: with two middles the loop stops on the second, which is at place `6 // 2 = 3`.
3. **B**: to remove a node you change the link of the node before it.
4. **B**: the dummy node makes the head an ordinary node.
5. **B**: the link to the rest is the only copy of where the rest is.
6. **A**: the old last node of the range is now first, and the loop is at the node after.
7. **B**: it is the last node of the reversed group, so the next group is joined after it.
8. **B**: it is not a whole group, and counting first tells that.

</details>

For more practice, take the full quiz set [Linked List 1: the middle, a reversed range and groups of k](/practice/quiz/linked-list-1-the-middle-a-reversed-range-and-groups-of-k/) (16 questions).

## Glossary

- **Slow and fast pointers:** two pointers that move along the list at different speeds, one node and two nodes per round.
- **Before pointer:** a pointer one step behind another, kept so that the link before a node can be changed.
- **Dummy node:** a node placed in front of the head so that the head has a node before it.
- **Flip:** turning the `next` of a node round to point at the node that came before it.
- **Range:** the nodes from place `left` to place `right`, counting from 1.
- **Join:** the link that connects the reversed range to the part of the list before or after it.
- **Group:** `k` neighbouring nodes that are reversed together.
- **Relink:** to change `next` pointers and never `val`, so that the nodes stay the same objects.

## Practice problems for this lecture

The problem map sets 8 coding problems for this lecture's day. Three are new, and five are on the site already:

| Problem | Level | |
|---|---|---|
| Delete middle node of a Linked List: a pointer behind | Beginner | [Solve it now](/practice/code/delete-middle-node/) |
| Reverse Link List II: flip a range, two joins | Intermediate | [Solve it now](/practice/code/reverse-linked-list-between/) |
| K reverse linked list: the flip for each group | Intermediate | [Solve it now](/practice/code/k-reverse-linked-list/) |
| Middle element of linked list | Beginner | [Solve it now](/practice/code/middle-of-linked-list/) |
| Reverse Linked List | Beginner | [Solve it now](/practice/code/reverse-linked-list/) |
| Remove Nth Node from List End | Beginner | [Solve it now](/practice/code/remove-nth-node-from-end/) |
| Remove Duplicates from Sorted List | Beginner | [Solve it now](/practice/code/delete-duplicates-sorted-list/) |
| Linked-List | Beginner | [Solve it now](/practice/code/linked-list/) |

The tests check the answers and that the nodes are the same objects, not the method. Write the slow way first and check the fast one against it on small lists. For a practice quiz, take [Linked List 1: the middle, a reversed range and groups of k](/practice/quiz/linked-list-1-the-middle-a-reversed-range-and-groups-of-k/) (16 questions).

## Go deeper on the site

- [Linked List Basics](../../03-problem-solving-foundations-2/14-linked-list-basics/README.md): nodes, the dummy node and the three variables
- [Two Pointers](../04-two-pointers/README.md): two pointers that move at their own pace
- [Problem Solving 3](../../03-problem-solving-foundations-2/13-problem-solving-3/README.md): two names for one object
- The [problem map](/practice/problem-map/#lecture-53): this lecture's place in the program

## Further reading & sources

- [Linked list](https://en.wikipedia.org/wiki/Linked_list) (Wikipedia) - the definition of a list of nodes with data and a link to the next node, and what insertion and removal change.

## Next
