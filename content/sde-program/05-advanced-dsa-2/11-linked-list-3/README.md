# Linked List 3

<!-- hero: linkedlist -->
**Track 05: Advanced DSA 2 · Lecture 55 of 182 · Day 56** · Prerequisites: [Linked List 2](../10-linked-list-2/README.md) (lecture 54): merging sorted lists, the dummy node and the tail, the middle and a reversed half; [Linked List 1](../09-linked-list-1/README.md) (lecture 53): the node before, flipping links

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/05-advanced-dsa-2/11-linked-list-3.pdf) (8 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Swapping pairs is three links and a pointer behind:** a dummy node, `before` the pair, then `first.next = second.next`, `second.next = first`, `before.next = second`, and `before = first`. For 100,000 nodes that writes no value at all, where swapping the values writes 100,000.
> 2. **A copy with a random pointer needs a way from an old node to its copy:** a dictionary does it with one entry per node (100,000), and **weaving** does it with none: put each copy right after its old node, so the copy of any node is its `next`.
> 3. **Flattening columns is merging k sorted lists:** merge them one after another and a growing list is walked again each time; merge them in pairs and each round touches every node once. For 64 columns of 100 nodes that is 205,480 comparisons against 38,266.
> 4. **An LRU cache is a dictionary and a doubly linked list:** the dictionary finds a key's link in O(1), and the link knows its `prev` and its `next`, so it can be unlinked and put at the newest end in O(1). A list of keys scans for the key every time: 725,474 keys looked at for 10,000 operations, against 16,216 link changes.
> 5. **The other problems of the day are old friends:** Palindrome List is the middle and a reversed half of the last lecture, Add Two Numbers is a dummy node, a tail and a carry, and Merge K Sorted Lists is the merging in pairs.

## Roadmap

Lecture 54 used two pointers on a list that loops, and a merge that puts two lists together. Here the nodes get **more pointers**: a `random` pointer to any node, a `down` pointer to a second list, and a `prev` pointer back. Each problem is taught the same way as before: **by hand**, then **the slow way** with its cost counted, then **one change at a time**, each version checked against the one before on random inputs.

The map lists eight problems for this day. Four are on the site already: [Palindrome List](/practice/code/palindrome-linked-list/), [Add Two Numbers as Lists](/practice/code/add-two-numbers/), [LRU Cache](/practice/code/lru-cache/) and [Merge K Sorted Lists](/practice/code/merge-k-sorted-lists/). Copy List and Clone a Linked List are the same problem on the map (a list whose nodes also have a random pointer) and are written once, as [Copy List](/practice/code/copy-list-with-random-pointer/); [Flatten a linked list](/practice/code/flatten-a-linked-list/) and [Swap List Nodes in pairs](/practice/code/swap-list-nodes-in-pairs/) are new. The map gives a one-line description of each and not its statement, so the statements on the site are our own: the pairs are swapped by relinking and never by giving nodes new values, the copy has all new nodes with its random pointers into the copy, and the flattened list is linked by `down` with every `next` set to `None`.

After this lecture you will be able to:

- swap every two adjacent nodes by relinking, with a dummy node and a pointer to the node before the pair
- copy a list with random pointers with a dictionary, and without one by weaving the copies into the list
- flatten a list of sorted columns by merging, and say why merging in pairs beats merging one after another
- build an LRU cache from a dictionary and a doubly linked list with sentinel links, with O(1) get and put
- say what each of these costs, and which earlier idea each of the day's other problems uses

> [!key] The pointers are the data structure. A **dummy node and a pointer behind** make every change of links the same; a **dictionary or a trick of position** finds the copy of a node; a **merge** (taken in pairs) joins many sorted lists; and a **doubly linked list with a dictionary** gives O(1) removal from the middle. Each problem is checked on the shortest lists (none, one node, two nodes, a pointer to itself, a pointer to nothing), where the links go wrong.

## A puzzle: the library desk

A small desk holds only the three books that were used last. Each time someone uses a book it goes on top of the pile, and when a fourth book comes the one at the bottom goes back to the shelf. To find a book in a pile you have to look through it, but if every book were tied to its neighbours by a string, and a card index told you where each book sits, you could pull any book out and put it on top without looking at the others. That is the last problem of the day. The first three do the same kind of thing with strings between nodes.

## Swap List Nodes in pairs: three links and a pointer behind

[Swap List Nodes in pairs](/practice/code/swap-list-nodes-in-pairs/): swap the first and second nodes, the third and fourth, and so on, by changing the links. An odd last node stays.

### By hand

What do `1 -> 2 -> 3 -> 4 -> 5` and `1 -> 2 -> 3 -> 4` become?

<details>
<summary>Answer</summary>

**2 -> 1 -> 4 -> 3 -> 5** and **2 -> 1 -> 4 -> 3**. The pairs are `(1, 2)` and `(3, 4)`; the 5 has no partner and stays last.

</details>

### Step 1: swap the values

Walk two nodes at a time and swap the two values of each pair.

````carousel

```python
# Swap List Nodes in pairs: 1 2 3 4 5 becomes 2 1 4 3 5. The slow way walks
# two nodes at a time and swaps the VALUES of each pair. It is short, but
# every node keeps its place and gets a new value, so anyone holding a
# reference to a node now sees a different value. `writes` counts them.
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



def lists(count, top):
    x = 7
    for _ in range(count):
        x = (x * 7919 + 13) % 1000003
        size = x % top
        values = []
        for _ in range(size):
            x = (x * 7919 + 13) % 1000003
            values.append(x % 50)
        yield values
def swap_values(head):
    node = head
    writes = 0
    while node is not None and node.next is not None:
        node.value, node.next.value = node.next.value, node.value
        writes += 2
        node = node.next.next
    return head, writes


for size in range(1, 7):
    head, writes = swap_values(from_values(list(range(1, size + 1))))
    print(*to_values(head), "|", writes, "values written")
head, writes = swap_values(from_values(list(range(100000))))
print(writes, "values written for 100000 nodes")
```

```text
1 | 0 values written
2 1 | 2 values written
2 1 3 | 2 values written
2 1 4 3 | 4 values written
2 1 4 3 5 | 4 values written
2 1 4 3 6 5 | 6 values written
100000 values written for 100000 nodes
```

<!-- slide -->

```javascript
// Swap List Nodes in pairs: 1 2 3 4 5 becomes 2 1 4 3 5. The slow way walks
// two nodes at a time and swaps the VALUES of each pair. It is short, but
// every node keeps its place and gets a new value, so anyone holding a
// reference to a node now sees a different value. `writes` counts them.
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


function* lists(count, top) {
  let x = 7;
  for (let t = 0; t < count; t++) {
    x = (x * 7919 + 13) % 1000003;
    const size = x % top;
    const values = [];
    for (let i = 0; i < size; i++) {
      x = (x * 7919 + 13) % 1000003;
      values.push(x % 50);
    }
    yield values;
  }
}
function swapValues(head) {
  let node = head;
  let writes = 0;
  while (node !== null && node.next !== null) {
    const keep = node.value;
    node.value = node.next.value;
    node.next.value = keep;
    writes += 2;
    node = node.next.next;
  }
  return [head, writes];
}

for (let size = 1; size < 7; size++) {
  const values = Array.from({ length: size }, (_, i) => i + 1);
  const [head, writes] = swapValues(fromValues(values));
  console.log(...toValues(head), "|", writes, "values written");
}
const big = Array.from({ length: 100000 }, (_, i) => i);
const [, writes] = swapValues(fromValues(big));
console.log(writes, "values written for 100000 nodes");
```

```text
1 | 0 values written
2 1 | 2 values written
2 1 3 | 2 values written
2 1 4 3 | 4 values written
2 1 4 3 5 | 4 values written
2 1 4 3 6 5 | 6 values written
100000 values written for 100000 nodes
```

````

It gives the right values, but every node keeps its place and takes a new value: **100,000 values are written** for 100,000 nodes, and a node that another part of the program holds a reference to now holds a different value. The problem asks for the nodes to change places.

### Step 2: relink

The head changes (the second node becomes the first), so put a **dummy node** in front and let `before` be the node before the pair. For a pair `first -> second` three links change: `first.next = second.next` (past the pair), `second.next = first`, and `before.next = second`. The order matters: the first line reads `second.next`, which the second line changes. Then `first` is the **last** node of the pair, so it is the node before the next pair: `before = first`. The loop stops when fewer than two nodes follow `before`.

````carousel

```python
# Swap by relinking. A dummy node starts the list, and `before` is the node
# before the pair. For a pair `first -> second`: first points past it,
# second points at first, and before points at second. Then `first` is
# the node before the next pair. Nothing is copied; nodes change places.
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



def lists(count, top):
    x = 7
    for _ in range(count):
        x = (x * 7919 + 13) % 1000003
        size = x % top
        values = []
        for _ in range(size):
            x = (x * 7919 + 13) % 1000003
            values.append(x % 50)
        yield values
def swap_pairs(head):
    dummy = Node(0, head)
    before = dummy
    while before.next is not None and before.next.next is not None:
        first = before.next
        second = first.next
        first.next = second.next
        second.next = first
        before.next = second
        before = first
    return dummy.next


def nodes_of(head):
    out = []
    while head is not None:
        out.append(head)
        head = head.next
    return out


def expected(nodes):
    out = nodes[:]
    for i in range(0, len(out) - 1, 2):
        out[i], out[i + 1] = out[i + 1], out[i]
    return out


for size in range(1, 7):
    print(*to_values(swap_pairs(from_values(list(range(1, size + 1))))))
wrong = 0
count = 0
for values in lists(300, 12):
    count += 1
    head = from_values(values)
    nodes = nodes_of(head)
    got = nodes_of(swap_pairs(head))
    if got != expected(nodes) or (got and got[-1].next is not None):
        wrong += 1
print("wrong:", wrong, "of", count, "(same nodes, new places)")
head = from_values(list(range(100000)))
print(len(nodes_of(swap_pairs(head))), "nodes, 0 values written")
```

```text
1
2 1
2 1 3
2 1 4 3
2 1 4 3 5
2 1 4 3 6 5
wrong: 0 of 300 (same nodes, new places)
100000 nodes, 0 values written
```

<!-- slide -->

```javascript
// Swap by relinking. A dummy node starts the list, and `before` is the node
// before the pair. For a pair `first -> second`: first points past it,
// second points at first, and before points at second. Then `first` is
// the node before the next pair. Nothing is copied; nodes change places.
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


function* lists(count, top) {
  let x = 7;
  for (let t = 0; t < count; t++) {
    x = (x * 7919 + 13) % 1000003;
    const size = x % top;
    const values = [];
    for (let i = 0; i < size; i++) {
      x = (x * 7919 + 13) % 1000003;
      values.push(x % 50);
    }
    yield values;
  }
}
function swapPairs(head) {
  const dummy = new Node(0, head);
  let before = dummy;
  while (before.next !== null && before.next.next !== null) {
    const first = before.next;
    const second = first.next;
    first.next = second.next;
    second.next = first;
    before.next = second;
    before = first;
  }
  return dummy.next;
}

function nodesOf(head) {
  const out = [];
  for (let node = head; node !== null; node = node.next) out.push(node);
  return out;
}

function expected(nodes) {
  const out = nodes.slice();
  for (let i = 0; i + 1 < out.length; i += 2) {
    [out[i], out[i + 1]] = [out[i + 1], out[i]];
  }
  return out;
}

for (let size = 1; size < 7; size++) {
  const values = Array.from({ length: size }, (_, i) => i + 1);
  console.log(...toValues(swapPairs(fromValues(values))));
}
let wrong = 0;
let count = 0;
for (const values of lists(300, 12)) {
  count += 1;
  const head = fromValues(values);
  const nodes = nodesOf(head);
  const got = nodesOf(swapPairs(head));
  const want = expected(nodes);
  const same = got.length === want.length;
  const alike = same && got.every((n, i) => n === want[i]);
  const tail = got.length ? got[got.length - 1].next : null;
  if (!alike || tail !== null) wrong++;
}
console.log("wrong:", wrong, "of", count, "(same nodes, new places)");
const big = Array.from({ length: 100000 }, (_, i) => i);
const swapped = nodesOf(swapPairs(fromValues(big)));
console.log(swapped.length, "nodes, 0 values written");
```

```text
1
2 1
2 1 3
2 1 4 3
2 1 4 3 5
2 1 4 3 6 5
wrong: 0 of 300 (same nodes, new places)
100000 nodes, 0 values written
```

````

Lists of 1 to 6 nodes give `1`, `2 1`, `2 1 3`, `2 1 4 3`, `2 1 4 3 5` and `2 1 4 3 6 5`. Checked against swapping the neighbours in a list of the nodes, for 300 random lists, with the same nodes in the new places and the last one ending in `None`: **0 wrong**. A list of 100,000 nodes is swapped with **no value written**.

## Copy List: a way from an old node to its copy

[Copy List](/practice/code/copy-list-with-random-pointer/) (Clone a Linked List is the same problem): copy a list whose nodes have a `random` pointer to any node, or to nothing. The copy has all new nodes, and its `random` pointers point at **the new nodes**.

### By hand

The list is `7 -> 13 -> 11`. The `random` of 7 is 11, the `random` of 13 is 7, and the `random` of 11 is nothing. What are the three nodes of the copy, and where do their `random` pointers point?

<details>
<summary>Answer</summary>

The copy is `7' -> 13' -> 11'`. The `random` of `7'` is **`11'`**, the `random` of `13'` is **`7'`**, and the `random` of `11'` is nothing. Each `random` points at the copy of the node that the old one pointed at, never at an old node.

</details>

### Step 1: a dictionary from old to new

The difficulty: when you make the copy of node 1 you may not have made the copy of the node its `random` points at. So make **all** the copies first, keeping a dictionary from each old node to its copy; then walk the list again and set `copy.next` and `copy.random` through the dictionary.

````carousel

```python
# Copy a list whose nodes also have a `random` pointer to any node (or to
# nothing). The new list must have new nodes, and its random pointers must
# point at the new nodes, not the old ones. A dictionary from each old node
# to its copy does it in two passes: make the copies, then wire them.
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



def lists(count, top):
    x = 7
    for _ in range(count):
        x = (x * 7919 + 13) % 1000003
        size = x % top
        values = []
        for _ in range(size):
            x = (x * 7919 + 13) % 1000003
            values.append(x % 50)
        yield values


class RNode:
    def __init__(self, value):
        self.value = value
        self.next = None
        self.random = None


def make(size, x):
    nodes = [RNode(i) for i in range(size)]
    for i in range(size):
        if i + 1 < size:
            nodes[i].next = nodes[i + 1]
        x = (x * 7919 + 13) % 1000003
        pick = x % (size + 1)
        nodes[i].random = None if pick == size else nodes[pick]
    return (nodes[0] if size else None)


def chain(head):
    out = []
    while head is not None:
        out.append(head)
        head = head.next
    return out


def shape(head):
    nodes = chain(head)
    index = {id(n): i for i, n in enumerate(nodes)}
    return [(n.value, None if n.random is None else index[id(n.random)])
            for n in nodes]


def show(head):
    return " ".join(str(v) + ":" + ("-" if r is None else str(r))
                    for v, r in shape(head))


def copy_map(head):
    made = {}
    node = head
    while node is not None:
        made[node] = RNode(node.value)
        node = node.next
    node = head
    while node is not None:
        copy = made[node]
        copy.next = made.get(node.next)
        copy.random = made.get(node.random)
        node = node.next
    return made.get(head), len(made)


head = make(5, 3)
print("old:", show(head))
copy, entries = copy_map(head)
print("new:", show(copy), "|", entries, "dictionary entries")


def check(copy_list, sizes):
    wrong = 0
    count = 0
    for size in sizes:
        for seed in range(1, 21):
            head = make(size, seed)
            before = shape(head)
            old = {id(n) for n in chain(head)}
            copy = copy_list(head)
            count += 1
            fresh = all(id(n) not in old for n in chain(copy))
            if shape(copy) != before or shape(head) != before or not fresh:
                wrong += 1
            for n in chain(copy):
                if n.random is not None and id(n.random) in old:
                    wrong += 1
    return wrong, count


wrong, count = check(lambda h: copy_map(h)[0], range(0, 9))
print("wrong:", wrong, "of", count)
copy, entries = copy_map(make(100000, 5))
print(entries, "dictionary entries for 100000 nodes")
```

```text
old: 0:4 1:1 2:1 3:0 4:0
new: 0:4 1:1 2:1 3:0 4:0 | 5 dictionary entries
wrong: 0 of 180
100000 dictionary entries for 100000 nodes
```

<!-- slide -->

```javascript
// Copy a list whose nodes also have a `random` pointer to any node (or to
// nothing). The new list must have new nodes, and its random pointers must
// point at the new nodes, not the old ones. A Map from each old node to
// its copy does it in two passes: make the copies, then wire them.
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


function* lists(count, top) {
  let x = 7;
  for (let t = 0; t < count; t++) {
    x = (x * 7919 + 13) % 1000003;
    const size = x % top;
    const values = [];
    for (let i = 0; i < size; i++) {
      x = (x * 7919 + 13) % 1000003;
      values.push(x % 50);
    }
    yield values;
  }
}

class RNode {
  constructor(value) {
    this.value = value;
    this.next = null;
    this.random = null;
  }
}

function make(size, x) {
  const nodes = Array.from({ length: size }, (_, i) => new RNode(i));
  for (let i = 0; i < size; i++) {
    if (i + 1 < size) nodes[i].next = nodes[i + 1];
    x = (x * 7919 + 13) % 1000003;
    const pick = x % (size + 1);
    nodes[i].random = pick === size ? null : nodes[pick];
  }
  return size ? nodes[0] : null;
}

function chain(head) {
  const out = [];
  for (let node = head; node !== null; node = node.next) out.push(node);
  return out;
}

function shape(head) {
  const nodes = chain(head);
  const index = new Map(nodes.map((n, i) => [n, i]));
  return nodes.map((n) => {
    return [n.value, n.random === null ? null : index.get(n.random)];
  });
}

function show(head) {
  const parts = shape(head).map(([v, r]) => v + ":" + (r ?? "-"));
  return parts.join(" ");
}

function copyMap(head) {
  const made = new Map();
  for (let node = head; node !== null; node = node.next) {
    made.set(node, new RNode(node.value));
  }
  for (let node = head; node !== null; node = node.next) {
    const copy = made.get(node);
    copy.next = made.get(node.next) ?? null;
    copy.random = made.get(node.random) ?? null;
  }
  return [made.get(head) ?? null, made.size];
}

const head = make(5, 3);
console.log("old:", show(head));
const [copy, entries] = copyMap(head);
console.log("new:", show(copy), "|", entries, "dictionary entries");

function check(copyList, sizes) {
  let wrong = 0;
  let count = 0;
  for (const size of sizes) {
    for (let seed = 1; seed <= 20; seed++) {
      const head = make(size, seed);
      const before = JSON.stringify(shape(head));
      const old = new Set(chain(head));
      const copy = copyList(head);
      count += 1;
      const fresh = chain(copy).every((n) => !old.has(n));
      const ok = JSON.stringify(shape(copy)) === before;
      if (!ok || JSON.stringify(shape(head)) !== before || !fresh) wrong++;
      for (const n of chain(copy)) {
        if (n.random !== null && old.has(n.random)) wrong++;
      }
    }
  }
  return [wrong, count];
}

const sizes = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const [wrong, count] = check((h) => copyMap(h)[0], sizes);
console.log("wrong:", wrong, "of", count);
const [, big] = copyMap(make(100000, 5));
console.log(big, "dictionary entries for 100000 nodes");
```

```text
old: 0:4 1:1 2:1 3:0 4:0
new: 0:4 1:1 2:1 3:0 4:0 | 5 dictionary entries
wrong: 0 of 180
100000 dictionary entries for 100000 nodes
```

````

The list of 5 nodes (printed as `value:index of the random`, with `-` for none) is copied with the same shape and 5 dictionary entries. Checked for 180 lists of 0 to 8 nodes, with the copy having all new nodes, no `random` into the old list, and the original unchanged: **0 wrong**. It is O(n) time, but a list of 100,000 nodes needs **100,000 dictionary entries**.

### Step 2: weave the copies in

Instead of a dictionary, use the list itself to remember where each copy is. (1) After every old node insert its copy: `a -> b -> c` becomes `a -> a' -> b -> b' -> c -> c'`, so the copy of any old node is its `next`. (2) For each old node, set its copy's `random` to **`old.random.next`**, the copy of the node it points at (or nothing). The old `random` pointers are not changed, so they still work. (3) Pull the lists apart: link each old node to the next old node and each copy to the next copy, which also **restores** the original list.

````carousel

```python
# Copy with no dictionary: weave the copies into the list. (1) After each
# old node insert its copy: a b c becomes a a' b b' c c'. (2) The copy's
# random is the node after the old node's random (that is its copy). (3)
# Pull the two lists apart again, which also restores the old one.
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



def lists(count, top):
    x = 7
    for _ in range(count):
        x = (x * 7919 + 13) % 1000003
        size = x % top
        values = []
        for _ in range(size):
            x = (x * 7919 + 13) % 1000003
            values.append(x % 50)
        yield values


class RNode:
    def __init__(self, value):
        self.value = value
        self.next = None
        self.random = None


def make(size, x):
    nodes = [RNode(i) for i in range(size)]
    for i in range(size):
        if i + 1 < size:
            nodes[i].next = nodes[i + 1]
        x = (x * 7919 + 13) % 1000003
        pick = x % (size + 1)
        nodes[i].random = None if pick == size else nodes[pick]
    return (nodes[0] if size else None)


def chain(head):
    out = []
    while head is not None:
        out.append(head)
        head = head.next
    return out


def shape(head):
    nodes = chain(head)
    index = {id(n): i for i, n in enumerate(nodes)}
    return [(n.value, None if n.random is None else index[id(n.random)])
            for n in nodes]


def show(head):
    return " ".join(str(v) + ":" + ("-" if r is None else str(r))
                    for v, r in shape(head))


def copy_weave(head):
    if head is None:
        return None
    node = head
    while node is not None:
        copy = RNode(node.value)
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
    return new_head


head = make(5, 3)
print("old:", show(head))
copy = copy_weave(head)
print("new:", show(copy))
print("old:", show(head), "(restored)")


def check(copy_list, sizes):
    wrong = 0
    count = 0
    for size in sizes:
        for seed in range(1, 21):
            head = make(size, seed)
            before = shape(head)
            old = {id(n) for n in chain(head)}
            copy = copy_list(head)
            count += 1
            fresh = all(id(n) not in old for n in chain(copy))
            if shape(copy) != before or shape(head) != before or not fresh:
                wrong += 1
            for n in chain(copy):
                if n.random is not None and id(n.random) in old:
                    wrong += 1
    return wrong, count


wrong, count = check(copy_weave, range(0, 9))
print("wrong:", wrong, "of", count)
head = make(100000, 5)
before = shape(head)
copy = copy_weave(head)
print(shape(copy) == before and shape(head) == before, "for 100000 nodes")
```

```text
old: 0:4 1:1 2:1 3:0 4:0
new: 0:4 1:1 2:1 3:0 4:0
old: 0:4 1:1 2:1 3:0 4:0 (restored)
wrong: 0 of 180
True for 100000 nodes
```

<!-- slide -->

```javascript
// Copy with no Map: weave the copies into the list. (1) After each old
// node insert its copy: a b c becomes a a' b b' c c'. (2) The copy's
// random is the node after the old node's random (that is its copy). (3)
// Pull the two lists apart again, which also restores the old one.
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


function* lists(count, top) {
  let x = 7;
  for (let t = 0; t < count; t++) {
    x = (x * 7919 + 13) % 1000003;
    const size = x % top;
    const values = [];
    for (let i = 0; i < size; i++) {
      x = (x * 7919 + 13) % 1000003;
      values.push(x % 50);
    }
    yield values;
  }
}

class RNode {
  constructor(value) {
    this.value = value;
    this.next = null;
    this.random = null;
  }
}

function make(size, x) {
  const nodes = Array.from({ length: size }, (_, i) => new RNode(i));
  for (let i = 0; i < size; i++) {
    if (i + 1 < size) nodes[i].next = nodes[i + 1];
    x = (x * 7919 + 13) % 1000003;
    const pick = x % (size + 1);
    nodes[i].random = pick === size ? null : nodes[pick];
  }
  return size ? nodes[0] : null;
}

function chain(head) {
  const out = [];
  for (let node = head; node !== null; node = node.next) out.push(node);
  return out;
}

function shape(head) {
  const nodes = chain(head);
  const index = new Map(nodes.map((n, i) => [n, i]));
  return nodes.map((n) => {
    return [n.value, n.random === null ? null : index.get(n.random)];
  });
}

function show(head) {
  const parts = shape(head).map(([v, r]) => v + ":" + (r ?? "-"));
  return parts.join(" ");
}

function copyWeave(head) {
  if (head === null) return null;
  for (let node = head; node !== null; node = node.next.next) {
    const copy = new RNode(node.value);
    copy.next = node.next;
    node.next = copy;
  }
  for (let node = head; node !== null; node = node.next.next) {
    if (node.random !== null) node.next.random = node.random.next;
  }
  const newHead = head.next;
  let node = head;
  while (node !== null) {
    const copy = node.next;
    const after = copy.next;
    node.next = after;
    copy.next = after !== null ? after.next : null;
    node = after;
  }
  return newHead;
}

const head = make(5, 3);
console.log("old:", show(head));
const copy = copyWeave(head);
console.log("new:", show(copy));
console.log("old:", show(head), "(restored)");

function check(copyList, sizes) {
  let wrong = 0;
  let count = 0;
  for (const size of sizes) {
    for (let seed = 1; seed <= 20; seed++) {
      const head = make(size, seed);
      const before = JSON.stringify(shape(head));
      const old = new Set(chain(head));
      const copy = copyList(head);
      count += 1;
      const fresh = chain(copy).every((n) => !old.has(n));
      const ok = JSON.stringify(shape(copy)) === before;
      if (!ok || JSON.stringify(shape(head)) !== before || !fresh) wrong++;
      for (const n of chain(copy)) {
        if (n.random !== null && old.has(n.random)) wrong++;
      }
    }
  }
  return [wrong, count];
}

const sizes = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const [wrong, count] = check(copyWeave, sizes);
console.log("wrong:", wrong, "of", count);
const bigHead = make(100000, 5);
const before = JSON.stringify(shape(bigHead));
const bigCopy = copyWeave(bigHead);
const same = JSON.stringify(shape(bigCopy)) === before;
const kept = JSON.stringify(shape(bigHead)) === before;
console.log(same && kept ? "True" : "False", "for 100000 nodes");
```

```text
old: 0:4 1:1 2:1 3:0 4:0
new: 0:4 1:1 2:1 3:0 4:0
old: 0:4 1:1 2:1 3:0 4:0 (restored)
wrong: 0 of 180
True for 100000 nodes
```

````

The first example is copied with the same shape, and the old list is printed again after the copy to show it is restored. The 180 lists give **0 wrong**, and a list of 100,000 nodes is copied correctly and left unchanged, with **no dictionary**, in three passes and O(1) extra memory beyond the copy.

## Flatten a linked list: merge many sorted lists

[Flatten a linked list](/practice/code/flatten-a-linked-list/): a top row of nodes is linked by `next`; each node is also the first node of a **column**, a sorted list linked by `down`. Flatten it into one sorted list linked by `down`, with every `next` set to `None`, reusing the nodes.

### By hand

The columns are `1 -> 4`, `2 -> 3 -> 9` and `5`. What is the flattened list, and how would you get it from the merge of the last lecture?

<details>
<summary>Answer</summary>

**1 -> 2 -> 3 -> 4 -> 5 -> 9**. Each column is a sorted list, so the job is to merge three sorted lists, using `down` where the last lecture's merge used `next`. Merge two of them, then merge the result with the third.

</details>

### Step 1: collect and sort the values

Read every value of every column, sort them, and build new nodes.

````carousel

```python
# Flatten a list of sorted columns: each node has a `next` to the next
# column and a `down` to the next node of its own column, and every column
# is sorted. The answer is one sorted list linked by `down`. The slow way
# collects every value, sorts them all, and builds new nodes.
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



def lists(count, top):
    x = 7
    for _ in range(count):
        x = (x * 7919 + 13) % 1000003
        size = x % top
        values = []
        for _ in range(size):
            x = (x * 7919 + 13) % 1000003
            values.append(x % 50)
        yield values


class Cell:
    def __init__(self, value, next=None, down=None):
        self.value = value
        self.next = next
        self.down = down


def from_columns(columns):
    heads = []
    for values in columns:
        top = None
        for value in reversed(values):
            top = Cell(value, None, top)
        heads.append(top)
    for i in range(len(heads) - 1):
        heads[i].next = heads[i + 1]
    return heads[0] if heads else None


def random_columns(k, m, x):
    columns = []
    for _ in range(k):
        values = []
        for _ in range(m):
            x = (x * 7919 + 13) % 1000003
            values.append(x % 1000)
        values.sort()
        columns.append(values)
    return columns


def down_values(head):
    out = []
    while head is not None:
        out.append(head.value)
        head = head.down
    return out


def column_heads(head):
    out = []
    while head is not None:
        out.append(head)
        head = head.next
    return out


def clear_next(head):
    node = head
    while node is not None:
        node.next = None
        node = node.down
    return head


def merge_down(a, b):
    dummy = Cell(0)
    tail = dummy
    looks = 0
    while a is not None and b is not None:
        looks += 1
        if b.value < a.value:
            tail.down = b
            b = b.down
        else:
            tail.down = a
            a = a.down
        tail = tail.down
    tail.down = a if a is not None else b
    return dummy.down, looks


def flatten_values(head):
    values = []
    top = head
    while top is not None:
        node = top
        while node is not None:
            values.append(node.value)
            node = node.down
        top = top.next
    values.sort()
    answer = None
    for value in reversed(values):
        answer = Cell(value, None, answer)
    return answer, len(values)


columns = [[5, 7, 8, 30], [10, 20], [19, 22, 50], [28, 35, 40, 45]]
answer, new = flatten_values(from_columns(columns))
print(*down_values(answer), "|", new, "new nodes")
```

```text
5 7 8 10 19 20 22 28 30 35 40 45 50 | 13 new nodes
```

<!-- slide -->

```javascript
// Flatten a list of sorted columns: each node has a `next` to the next
// column and a `down` to the next node of its own column, and every column
// is sorted. The answer is one sorted list linked by `down`. The slow way
// collects every value, sorts them all, and builds new nodes.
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


function* lists(count, top) {
  let x = 7;
  for (let t = 0; t < count; t++) {
    x = (x * 7919 + 13) % 1000003;
    const size = x % top;
    const values = [];
    for (let i = 0; i < size; i++) {
      x = (x * 7919 + 13) % 1000003;
      values.push(x % 50);
    }
    yield values;
  }
}

class Cell {
  constructor(value, next = null, down = null) {
    this.value = value;
    this.next = next;
    this.down = down;
  }
}

function fromColumns(columns) {
  const heads = columns.map((values) => {
    let top = null;
    for (let i = values.length - 1; i >= 0; i--) {
      top = new Cell(values[i], null, top);
    }
    return top;
  });
  for (let i = 0; i + 1 < heads.length; i++) heads[i].next = heads[i + 1];
  return heads.length ? heads[0] : null;
}

function randomColumns(k, m, x) {
  const columns = [];
  for (let c = 0; c < k; c++) {
    const values = [];
    for (let i = 0; i < m; i++) {
      x = (x * 7919 + 13) % 1000003;
      values.push(x % 1000);
    }
    columns.push(values.sort((a, b) => a - b));
  }
  return columns;
}

function downValues(head) {
  const out = [];
  for (let node = head; node !== null; node = node.down) {
    out.push(node.value);
  }
  return out;
}

function columnHeads(head) {
  const out = [];
  for (let node = head; node !== null; node = node.next) out.push(node);
  return out;
}

function clearNext(head) {
  for (let node = head; node !== null; node = node.down) node.next = null;
  return head;
}

function mergeDown(a, b) {
  const dummy = new Cell(0);
  let tail = dummy;
  let looks = 0;
  while (a !== null && b !== null) {
    looks += 1;
    if (b.value < a.value) {
      tail.down = b;
      b = b.down;
    } else {
      tail.down = a;
      a = a.down;
    }
    tail = tail.down;
  }
  tail.down = a !== null ? a : b;
  return [dummy.down, looks];
}

function flattenValues(head) {
  const values = [];
  for (let top = head; top !== null; top = top.next) {
    for (let node = top; node !== null; node = node.down) {
      values.push(node.value);
    }
  }
  values.sort((a, b) => a - b);
  let answer = null;
  for (let i = values.length - 1; i >= 0; i--) {
    answer = new Cell(values[i], null, answer);
  }
  return [answer, values.length];
}

const columns = [[5, 7, 8, 30], [10, 20], [19, 22, 50], [28, 35, 40, 45]];
const [answer, made] = flattenValues(fromColumns(columns));
console.log(...downValues(answer), "|", made, "new nodes");
```

```text
5 7 8 10 19 20 22 28 30 35 40 45 50 | 13 new nodes
```

````

The four columns of the example give the 13 values in order, with **13 new nodes**: the old nodes are thrown away, and the fact that every column was already sorted is not used.

### Step 2: merge the columns one after another

Use the merge of the last lecture, linked by `down`. Merge column 1 into column 0, then column 2 into the result, and so on. Collect the first node of every column **before** merging, because merging changes the `down` links. After the last merge, set every `next` to `None`: the top-row nodes still have theirs.

````carousel

```python
# Flatten by merging the columns, one after another, with the merge of
# the last lecture but linked by `down`. Merge column 1 into column 0, then
# column 2 into that, and so on. No new nodes. `looks` counts comparisons.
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



def lists(count, top):
    x = 7
    for _ in range(count):
        x = (x * 7919 + 13) % 1000003
        size = x % top
        values = []
        for _ in range(size):
            x = (x * 7919 + 13) % 1000003
            values.append(x % 50)
        yield values


class Cell:
    def __init__(self, value, next=None, down=None):
        self.value = value
        self.next = next
        self.down = down


def from_columns(columns):
    heads = []
    for values in columns:
        top = None
        for value in reversed(values):
            top = Cell(value, None, top)
        heads.append(top)
    for i in range(len(heads) - 1):
        heads[i].next = heads[i + 1]
    return heads[0] if heads else None


def random_columns(k, m, x):
    columns = []
    for _ in range(k):
        values = []
        for _ in range(m):
            x = (x * 7919 + 13) % 1000003
            values.append(x % 1000)
        values.sort()
        columns.append(values)
    return columns


def down_values(head):
    out = []
    while head is not None:
        out.append(head.value)
        head = head.down
    return out


def column_heads(head):
    out = []
    while head is not None:
        out.append(head)
        head = head.next
    return out


def clear_next(head):
    node = head
    while node is not None:
        node.next = None
        node = node.down
    return head


def merge_down(a, b):
    dummy = Cell(0)
    tail = dummy
    looks = 0
    while a is not None and b is not None:
        looks += 1
        if b.value < a.value:
            tail.down = b
            b = b.down
        else:
            tail.down = a
            a = a.down
        tail = tail.down
    tail.down = a if a is not None else b
    return dummy.down, looks


def flatten_in_turn(head):
    heads = column_heads(head)
    if not heads:
        return None, 0
    result = heads[0]
    looks = 0
    for column in heads[1:]:
        result, more = merge_down(result, column)
        looks += more
    return clear_next(result), looks


columns = [[5, 7, 8, 30], [10, 20], [19, 22, 50], [28, 35, 40, 45]]
answer, looks = flatten_in_turn(from_columns(columns))
print(*down_values(answer), "|", looks, "comparisons")
wrong = 0
for seed in range(1, 301):
    cols = random_columns(1 + seed % 9, 1 + seed % 5, seed)
    answer, _ = flatten_in_turn(from_columns(cols))
    want = sorted(v for column in cols for v in column)
    if down_values(answer) != want:
        wrong += 1
print("wrong:", wrong, "of 300")
cols = random_columns(64, 100, 5)
answer, looks = flatten_in_turn(from_columns(cols))
print(len(down_values(answer)), "nodes,", looks, "comparisons")
```

```text
5 7 8 10 19 20 22 28 30 35 40 45 50 | 25 comparisons
wrong: 0 of 300
6400 nodes, 205480 comparisons
```

<!-- slide -->

```javascript
// Flatten by merging the columns, one after another, with the merge of
// the last lecture but linked by `down`. Merge column 1 into column 0, then
// column 2 into that, and so on. No new nodes. `looks` counts comparisons.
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


function* lists(count, top) {
  let x = 7;
  for (let t = 0; t < count; t++) {
    x = (x * 7919 + 13) % 1000003;
    const size = x % top;
    const values = [];
    for (let i = 0; i < size; i++) {
      x = (x * 7919 + 13) % 1000003;
      values.push(x % 50);
    }
    yield values;
  }
}

class Cell {
  constructor(value, next = null, down = null) {
    this.value = value;
    this.next = next;
    this.down = down;
  }
}

function fromColumns(columns) {
  const heads = columns.map((values) => {
    let top = null;
    for (let i = values.length - 1; i >= 0; i--) {
      top = new Cell(values[i], null, top);
    }
    return top;
  });
  for (let i = 0; i + 1 < heads.length; i++) heads[i].next = heads[i + 1];
  return heads.length ? heads[0] : null;
}

function randomColumns(k, m, x) {
  const columns = [];
  for (let c = 0; c < k; c++) {
    const values = [];
    for (let i = 0; i < m; i++) {
      x = (x * 7919 + 13) % 1000003;
      values.push(x % 1000);
    }
    columns.push(values.sort((a, b) => a - b));
  }
  return columns;
}

function downValues(head) {
  const out = [];
  for (let node = head; node !== null; node = node.down) {
    out.push(node.value);
  }
  return out;
}

function columnHeads(head) {
  const out = [];
  for (let node = head; node !== null; node = node.next) out.push(node);
  return out;
}

function clearNext(head) {
  for (let node = head; node !== null; node = node.down) node.next = null;
  return head;
}

function mergeDown(a, b) {
  const dummy = new Cell(0);
  let tail = dummy;
  let looks = 0;
  while (a !== null && b !== null) {
    looks += 1;
    if (b.value < a.value) {
      tail.down = b;
      b = b.down;
    } else {
      tail.down = a;
      a = a.down;
    }
    tail = tail.down;
  }
  tail.down = a !== null ? a : b;
  return [dummy.down, looks];
}

function flattenInTurn(head) {
  const heads = columnHeads(head);
  if (!heads.length) return [null, 0];
  let result = heads[0];
  let looks = 0;
  for (const column of heads.slice(1)) {
    const [merged, more] = mergeDown(result, column);
    result = merged;
    looks += more;
  }
  return [clearNext(result), looks];
}

const columns = [[5, 7, 8, 30], [10, 20], [19, 22, 50], [28, 35, 40, 45]];
let [answer, looks] = flattenInTurn(fromColumns(columns));
console.log(...downValues(answer), "|", looks, "comparisons");
let wrong = 0;
for (let seed = 1; seed <= 300; seed++) {
  const cols = randomColumns(1 + (seed % 9), 1 + (seed % 5), seed);
  [answer] = flattenInTurn(fromColumns(cols));
  const want = cols.flat().sort((a, b) => a - b);
  if (downValues(answer).join() !== want.join()) wrong++;
}
console.log("wrong:", wrong, "of 300");
[answer, looks] = flattenInTurn(fromColumns(randomColumns(64, 100, 5)));
console.log(downValues(answer).length, "nodes,", looks, "comparisons");
```

```text
5 7 8 10 19 20 22 28 30 35 40 45 50 | 25 comparisons
wrong: 0 of 300
6400 nodes, 205480 comparisons
```

````

The example takes **25 comparisons**. Checked against sorting all the values, for 300 random sets of columns: **0 wrong**. But the growing list is walked again for every new column: 64 columns of 100 nodes (6,400 nodes) take **205,480 comparisons**, about `N · k / 2`.

### Step 3: merge in pairs

Merge column 0 with column 1, column 2 with column 3, and so on, and then merge those results in pairs, until one list is left. The number of lists halves each round, and each round touches every node once, so there are about `log2(k)` rounds: the same shape as merge sort.

````carousel

```python
# Flatten by merging the columns in PAIRS: columns 0 and 1, columns 2 and
# 3, and so on; then merge those results in pairs, until one list is
# left. Every round merges every node once, and the number of lists halves,
# so there are about log2(k) rounds. `looks` counts comparisons.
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



def lists(count, top):
    x = 7
    for _ in range(count):
        x = (x * 7919 + 13) % 1000003
        size = x % top
        values = []
        for _ in range(size):
            x = (x * 7919 + 13) % 1000003
            values.append(x % 50)
        yield values


class Cell:
    def __init__(self, value, next=None, down=None):
        self.value = value
        self.next = next
        self.down = down


def from_columns(columns):
    heads = []
    for values in columns:
        top = None
        for value in reversed(values):
            top = Cell(value, None, top)
        heads.append(top)
    for i in range(len(heads) - 1):
        heads[i].next = heads[i + 1]
    return heads[0] if heads else None


def random_columns(k, m, x):
    columns = []
    for _ in range(k):
        values = []
        for _ in range(m):
            x = (x * 7919 + 13) % 1000003
            values.append(x % 1000)
        values.sort()
        columns.append(values)
    return columns


def down_values(head):
    out = []
    while head is not None:
        out.append(head.value)
        head = head.down
    return out


def column_heads(head):
    out = []
    while head is not None:
        out.append(head)
        head = head.next
    return out


def clear_next(head):
    node = head
    while node is not None:
        node.next = None
        node = node.down
    return head


def merge_down(a, b):
    dummy = Cell(0)
    tail = dummy
    looks = 0
    while a is not None and b is not None:
        looks += 1
        if b.value < a.value:
            tail.down = b
            b = b.down
        else:
            tail.down = a
            a = a.down
        tail = tail.down
    tail.down = a if a is not None else b
    return dummy.down, looks


def flatten_pairs(head):
    lists = column_heads(head)
    if not lists:
        return None, 0, 0
    looks = 0
    rounds = 0
    while len(lists) > 1:
        merged = []
        for i in range(0, len(lists) - 1, 2):
            both, more = merge_down(lists[i], lists[i + 1])
            looks += more
            merged.append(both)
        if len(lists) % 2 == 1:
            merged.append(lists[-1])
        lists = merged
        rounds += 1
    return clear_next(lists[0]), looks, rounds


columns = [[5, 7, 8, 30], [10, 20], [19, 22, 50], [28, 35, 40, 45]]
answer, looks, rounds = flatten_pairs(from_columns(columns))
print(*down_values(answer), "|", looks, "comparisons,", rounds, "rounds")
wrong = 0
for seed in range(1, 301):
    cols = random_columns(1 + seed % 9, 1 + seed % 5, seed)
    answer, _, _ = flatten_pairs(from_columns(cols))
    want = sorted(v for column in cols for v in column)
    if down_values(answer) != want:
        wrong += 1
print("wrong:", wrong, "of 300")
cols = random_columns(64, 100, 5)
answer, looks, rounds = flatten_pairs(from_columns(cols))
print(len(down_values(answer)), "nodes,", looks, "comparisons,",
      rounds, "rounds")
```

```text
5 7 8 10 19 20 22 28 30 35 40 45 50 | 20 comparisons, 2 rounds
wrong: 0 of 300
6400 nodes, 38266 comparisons, 6 rounds
```

<!-- slide -->

```javascript
// Flatten by merging the columns in PAIRS: columns 0 and 1, columns 2 and
// 3, and so on; then merge those results in pairs, until one list is
// left. Every round merges every node once, and the number of lists halves,
// so there are about log2(k) rounds. `looks` counts comparisons.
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


function* lists(count, top) {
  let x = 7;
  for (let t = 0; t < count; t++) {
    x = (x * 7919 + 13) % 1000003;
    const size = x % top;
    const values = [];
    for (let i = 0; i < size; i++) {
      x = (x * 7919 + 13) % 1000003;
      values.push(x % 50);
    }
    yield values;
  }
}

class Cell {
  constructor(value, next = null, down = null) {
    this.value = value;
    this.next = next;
    this.down = down;
  }
}

function fromColumns(columns) {
  const heads = columns.map((values) => {
    let top = null;
    for (let i = values.length - 1; i >= 0; i--) {
      top = new Cell(values[i], null, top);
    }
    return top;
  });
  for (let i = 0; i + 1 < heads.length; i++) heads[i].next = heads[i + 1];
  return heads.length ? heads[0] : null;
}

function randomColumns(k, m, x) {
  const columns = [];
  for (let c = 0; c < k; c++) {
    const values = [];
    for (let i = 0; i < m; i++) {
      x = (x * 7919 + 13) % 1000003;
      values.push(x % 1000);
    }
    columns.push(values.sort((a, b) => a - b));
  }
  return columns;
}

function downValues(head) {
  const out = [];
  for (let node = head; node !== null; node = node.down) {
    out.push(node.value);
  }
  return out;
}

function columnHeads(head) {
  const out = [];
  for (let node = head; node !== null; node = node.next) out.push(node);
  return out;
}

function clearNext(head) {
  for (let node = head; node !== null; node = node.down) node.next = null;
  return head;
}

function mergeDown(a, b) {
  const dummy = new Cell(0);
  let tail = dummy;
  let looks = 0;
  while (a !== null && b !== null) {
    looks += 1;
    if (b.value < a.value) {
      tail.down = b;
      b = b.down;
    } else {
      tail.down = a;
      a = a.down;
    }
    tail = tail.down;
  }
  tail.down = a !== null ? a : b;
  return [dummy.down, looks];
}

function flattenPairs(head) {
  let lists = columnHeads(head);
  if (!lists.length) return [null, 0, 0];
  let looks = 0;
  let rounds = 0;
  while (lists.length > 1) {
    const merged = [];
    for (let i = 0; i + 1 < lists.length; i += 2) {
      const [both, more] = mergeDown(lists[i], lists[i + 1]);
      looks += more;
      merged.push(both);
    }
    if (lists.length % 2 === 1) merged.push(lists[lists.length - 1]);
    lists = merged;
    rounds += 1;
  }
  return [clearNext(lists[0]), looks, rounds];
}

const columns = [[5, 7, 8, 30], [10, 20], [19, 22, 50], [28, 35, 40, 45]];
let [answer, looks, rounds] = flattenPairs(fromColumns(columns));
console.log(...downValues(answer), "|", looks, "comparisons,",
  rounds, "rounds");
let wrong = 0;
for (let seed = 1; seed <= 300; seed++) {
  const cols = randomColumns(1 + (seed % 9), 1 + (seed % 5), seed);
  [answer] = flattenPairs(fromColumns(cols));
  const want = cols.flat().sort((a, b) => a - b);
  if (downValues(answer).join() !== want.join()) wrong++;
}
console.log("wrong:", wrong, "of 300");
const bigColumns = randomColumns(64, 100, 5);
[answer, looks, rounds] = flattenPairs(fromColumns(bigColumns));
console.log(downValues(answer).length, "nodes,", looks, "comparisons,",
  rounds, "rounds");
```

```text
5 7 8 10 19 20 22 28 30 35 40 45 50 | 20 comparisons, 2 rounds
wrong: 0 of 300
6400 nodes, 38266 comparisons, 6 rounds
```

````

The example takes **20 comparisons** in 2 rounds, and the 300 random sets give **0 wrong**. The 64 columns of 100 nodes take **38,266 comparisons in 6 rounds**, against 205,480 one after another. The same trick is Merge K Sorted Lists.

## LRU Cache: a dictionary and a doubly linked list

[LRU Cache](/practice/code/lru-cache/): a cache that holds at most `capacity` entries; when it is full and a new key arrives, it drops the entry used **least recently**. `get` and `put` both count as a use, and both must be O(1).

### By hand

A cache holds 2 entries. Do `put a = 1`, `put b = 2`, `get a`, `put c = 3`, `get b`, `get a`. What does each `get` give, and which keys are in the cache, oldest first, at the end?

<details>
<summary>Answer</summary>

`get a` gives **1** (and `a` is now the most recent, so the order is `b, a`). `put c = 3` finds the cache full and drops the oldest, **`b`** (order `a, c`). `get b` gives **none**. `get a` gives **1** (order `c, a`). At the end the keys are **`c, a`**, oldest first.

</details>

### Step 1: a list of keys

Keep a dictionary for the values and a list of the keys, oldest first. A use scans the list for the key and moves it to the end; a new key at capacity drops the first one of the list. `steps` counts the keys looked at.

<!-- play: lru-order -->
````carousel

```python
# LRU Cache: `get` and `put` on a cache of at most `capacity` entries;
# when it is full, the entry used LEAST recently is dropped. The slow way:
# a dictionary for the values and a list of the keys, oldest first. Every
# use scans the list for the key and moves it to the end: `steps` counts
# the keys looked at.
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



def lists(count, top):
    x = 7
    for _ in range(count):
        x = (x * 7919 + 13) % 1000003
        size = x % top
        values = []
        for _ in range(size):
            x = (x * 7919 + 13) % 1000003
            values.append(x % 50)
        yield values


def ops(count, keys, x):
    out = []
    for _ in range(count):
        x = (x * 7919 + 13) % 1000003
        out.append((x % 3, (x // 3) % keys, x % 100))
    return out


def text(value):
    return "None" if value is None else value


class SlowLRU:
    def __init__(self, capacity):
        self.capacity = capacity
        self.order = []
        self.data = {}
        self.steps = 0

    def touch(self, key):
        for i, other in enumerate(self.order):
            self.steps += 1
            if other == key:
                del self.order[i]
                break
        self.order.append(key)

    def get(self, key):
        if key not in self.data:
            return None
        self.touch(key)
        return self.data[key]

    def put(self, key, value):
        if key in self.data:
            self.touch(key)
        else:
            if len(self.data) == self.capacity:
                oldest = self.order.pop(0)
                del self.data[oldest]
            self.order.append(key)
        self.data[key] = value


cache = SlowLRU(2)
cache.put("a", 1)
cache.put("b", 2)
print(text(cache.get("a")))
cache.put("c", 3)
print(text(cache.get("b")))
print(text(cache.get("a")))
cache = SlowLRU(300)
for kind, key, value in ops(10000, 600, 5):
    if kind == 0:
        cache.get(key)
    else:
        cache.put(key, value)
print(cache.steps, "keys looked at for 10000 operations")
```

```text
1
None
1
725474 keys looked at for 10000 operations
```

<!-- slide -->

```javascript
// LRU Cache: `get` and `put` on a cache of at most `capacity` entries;
// when it is full, the entry used LEAST recently is dropped. The slow way:
// a Map for the values and an array of the keys, oldest first. Every
// use scans the array for the key and moves it to the end: `steps` counts
// the keys looked at.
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


function* lists(count, top) {
  let x = 7;
  for (let t = 0; t < count; t++) {
    x = (x * 7919 + 13) % 1000003;
    const size = x % top;
    const values = [];
    for (let i = 0; i < size; i++) {
      x = (x * 7919 + 13) % 1000003;
      values.push(x % 50);
    }
    yield values;
  }
}

function ops(count, keys, x) {
  const out = [];
  for (let t = 0; t < count; t++) {
    x = (x * 7919 + 13) % 1000003;
    out.push([x % 3, Math.floor(x / 3) % keys, x % 100]);
  }
  return out;
}

const text = (value) => (value === null ? "None" : value);

class SlowLRU {
  constructor(capacity) {
    this.capacity = capacity;
    this.order = [];
    this.data = new Map();
    this.steps = 0;
  }

  touch(key) {
    for (let i = 0; i < this.order.length; i++) {
      this.steps += 1;
      if (this.order[i] === key) {
        this.order.splice(i, 1);
        break;
      }
    }
    this.order.push(key);
  }

  get(key) {
    if (!this.data.has(key)) return null;
    this.touch(key);
    return this.data.get(key);
  }

  put(key, value) {
    if (this.data.has(key)) {
      this.touch(key);
    } else {
      if (this.data.size === this.capacity) {
        this.data.delete(this.order.shift());
      }
      this.order.push(key);
    }
    this.data.set(key, value);
  }
}

let cache = new SlowLRU(2);
cache.put("a", 1);
cache.put("b", 2);
console.log(text(cache.get("a")));
cache.put("c", 3);
console.log(text(cache.get("b")));
console.log(text(cache.get("a")));
cache = new SlowLRU(300);
for (const [kind, key, value] of ops(10000, 600, 5)) {
  if (kind === 0) cache.get(key);
  else cache.put(key, value);
}
console.log(cache.steps, "keys looked at for 10000 operations");
```

```text
1
None
1
725474 keys looked at for 10000 operations
```

````

The example gives `1`, `None` and `1`, as by hand. It is right, but a use has to **find the key** in the list: for a cache of 300 entries and 10,000 operations on 600 keys it looks at **725,474 keys**, and dropping the first key of the list moves all the others up. `get` and `put` are O(capacity), not O(1).

### Step 2: a dictionary to a link, and a doubly linked list

Keep the keys in a **doubly linked list**, oldest first: every link has a `prev` and a `next`. Between two **sentinel** links (an oldest one and a newest one that hold no key) the list is never empty and no link is ever the first or the last, so unlinking and appending need no special case. The dictionary maps each key to **its link**, so the link is found in O(1). To use a key: unlink its link (`link.prev.next = link.next`, `link.next.prev = link.prev`) and append it before the newest sentinel. To drop the oldest, unlink the link after the oldest sentinel and delete its key from the dictionary. Every step is a few pointer changes, whatever the capacity.

````carousel

```python
# LRU Cache in O(1): a dictionary from key to a LINK, and the links in a
# doubly linked list, oldest first, between two sentinel links. Any link
# can be unlinked in O(1) because it knows its `prev` and its `next`, and
# "most recently used" is putting it before the newest sentinel. `moves`
# counts the unlink and append steps. A simple list checks the answers.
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



def lists(count, top):
    x = 7
    for _ in range(count):
        x = (x * 7919 + 13) % 1000003
        size = x % top
        values = []
        for _ in range(size):
            x = (x * 7919 + 13) % 1000003
            values.append(x % 50)
        yield values


def ops(count, keys, x):
    out = []
    for _ in range(count):
        x = (x * 7919 + 13) % 1000003
        out.append((x % 3, (x // 3) % keys, x % 100))
    return out


def text(value):
    return "None" if value is None else value


class Link:
    def __init__(self, key, value):
        self.key = key
        self.value = value
        self.prev = None
        self.next = None


class LRU:
    def __init__(self, capacity):
        self.capacity = capacity
        self.links = {}
        self.oldest = Link(None, None)
        self.newest = Link(None, None)
        self.oldest.next = self.newest
        self.newest.prev = self.oldest
        self.moves = 0

    def unlink(self, link):
        link.prev.next = link.next
        link.next.prev = link.prev
        self.moves += 1

    def append(self, link):
        link.prev = self.newest.prev
        link.next = self.newest
        self.newest.prev.next = link
        self.newest.prev = link
        self.moves += 1

    def get(self, key):
        link = self.links.get(key)
        if link is None:
            return None
        self.unlink(link)
        self.append(link)
        return link.value

    def put(self, key, value):
        link = self.links.get(key)
        if link is not None:
            link.value = value
            self.unlink(link)
            self.append(link)
            return
        if len(self.links) == self.capacity:
            oldest = self.oldest.next
            self.unlink(oldest)
            del self.links[oldest.key]
        link = Link(key, value)
        self.links[key] = link
        self.append(link)


def reference(operations, capacity):
    order = []
    data = {}
    out = []
    for kind, key, value in operations:
        if kind == 0:
            if key in data:
                order.remove(key)
                order.append(key)
            out.append(data.get(key))
        else:
            if key in data:
                order.remove(key)
            elif len(order) == capacity:
                del data[order.pop(0)]
            order.append(key)
            data[key] = value
    return out


cache = LRU(2)
cache.put("a", 1)
cache.put("b", 2)
print(text(cache.get("a")))
cache.put("c", 3)
print(text(cache.get("b")))
print(text(cache.get("a")))
wrong = 0
for seed in range(1, 301):
    capacity = 1 + seed % 5
    operations = ops(60, 8, seed)
    cache = LRU(capacity)
    got = []
    for kind, key, value in operations:
        if kind == 0:
            got.append(cache.get(key))
        else:
            cache.put(key, value)
    if got != reference(operations, capacity):
        wrong += 1
print("wrong:", wrong, "of 300")
cache = LRU(300)
for kind, key, value in ops(10000, 600, 5):
    if kind == 0:
        cache.get(key)
    else:
        cache.put(key, value)
print(cache.moves, "link changes for 10000 operations")
```

```text
1
None
1
wrong: 0 of 300
16216 link changes for 10000 operations
```

<!-- slide -->

```javascript
// LRU Cache in O(1): a Map from key to a LINK, and the links in a
// doubly linked list, oldest first, between two sentinel links. Any link
// can be unlinked in O(1) because it knows its `prev` and its `next`, and
// "most recently used" is putting it before the newest sentinel. `moves`
// counts the unlink and append steps. A simple array checks the answers.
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


function* lists(count, top) {
  let x = 7;
  for (let t = 0; t < count; t++) {
    x = (x * 7919 + 13) % 1000003;
    const size = x % top;
    const values = [];
    for (let i = 0; i < size; i++) {
      x = (x * 7919 + 13) % 1000003;
      values.push(x % 50);
    }
    yield values;
  }
}

function ops(count, keys, x) {
  const out = [];
  for (let t = 0; t < count; t++) {
    x = (x * 7919 + 13) % 1000003;
    out.push([x % 3, Math.floor(x / 3) % keys, x % 100]);
  }
  return out;
}

const text = (value) => (value === null ? "None" : value);

class Link {
  constructor(key, value) {
    this.key = key;
    this.value = value;
    this.prev = null;
    this.next = null;
  }
}

class LRU {
  constructor(capacity) {
    this.capacity = capacity;
    this.links = new Map();
    this.oldest = new Link(null, null);
    this.newest = new Link(null, null);
    this.oldest.next = this.newest;
    this.newest.prev = this.oldest;
    this.moves = 0;
  }

  unlink(link) {
    link.prev.next = link.next;
    link.next.prev = link.prev;
    this.moves += 1;
  }

  append(link) {
    link.prev = this.newest.prev;
    link.next = this.newest;
    this.newest.prev.next = link;
    this.newest.prev = link;
    this.moves += 1;
  }

  get(key) {
    const link = this.links.get(key);
    if (link === undefined) return null;
    this.unlink(link);
    this.append(link);
    return link.value;
  }

  put(key, value) {
    let link = this.links.get(key);
    if (link !== undefined) {
      link.value = value;
      this.unlink(link);
      this.append(link);
      return;
    }
    if (this.links.size === this.capacity) {
      const oldest = this.oldest.next;
      this.unlink(oldest);
      this.links.delete(oldest.key);
    }
    link = new Link(key, value);
    this.links.set(key, link);
    this.append(link);
  }
}

function reference(operations, capacity) {
  const order = [];
  const data = new Map();
  const out = [];
  for (const [kind, key, value] of operations) {
    if (kind === 0) {
      if (data.has(key)) {
        order.splice(order.indexOf(key), 1);
        order.push(key);
      }
      out.push(data.has(key) ? data.get(key) : null);
    } else {
      if (data.has(key)) {
        order.splice(order.indexOf(key), 1);
      } else if (order.length === capacity) {
        data.delete(order.shift());
      }
      order.push(key);
      data.set(key, value);
    }
  }
  return out;
}

let cache = new LRU(2);
cache.put("a", 1);
cache.put("b", 2);
console.log(text(cache.get("a")));
cache.put("c", 3);
console.log(text(cache.get("b")));
console.log(text(cache.get("a")));
let wrong = 0;
for (let seed = 1; seed <= 300; seed++) {
  const capacity = 1 + (seed % 5);
  const operations = ops(60, 8, seed);
  cache = new LRU(capacity);
  const got = [];
  for (const [kind, key, value] of operations) {
    if (kind === 0) got.push(cache.get(key));
    else cache.put(key, value);
  }
  const want = reference(operations, capacity);
  if (JSON.stringify(got) !== JSON.stringify(want)) wrong++;
}
console.log("wrong:", wrong, "of 300");
cache = new LRU(300);
for (const [kind, key, value] of ops(10000, 600, 5)) {
  if (kind === 0) cache.get(key);
  else cache.put(key, value);
}
console.log(cache.moves, "link changes for 10000 operations");
```

```text
1
None
1
wrong: 0 of 300
16216 link changes for 10000 operations
```

````

The example gives `1`, `None` and `1` again. A simple list checks the answers on 300 random sequences of 60 operations with capacities from 1 to 5: **0 wrong**. The same 10,000 operations on a cache of 300 entries make **16,216 link changes**, against 725,474 keys looked at before, and none of it depends on the capacity.

## What you already know

Four of the day's problems are on the site already, and each uses an idea from this track:

- **Palindrome Linked List:** find the middle with a slow and a fast pointer, reverse the second half (both are the first two steps of Reorder List in the last lecture), and compare the two halves, then put the list back. [Solve it](/practice/code/palindrome-linked-list/).
- **Add Two Numbers:** the digits are stored least significant first, so walk both lists together with a **carry**, building a new list with a dummy node and a tail. [Solve it](/practice/code/add-two-numbers/).
- **Merge K Sorted Lists:** the merging in pairs of Flatten, or a heap of the front values. [Solve it](/practice/code/merge-k-sorted-lists/).
- **LRU Cache:** the dictionary and the doubly linked list of this lecture. [Solve it](/practice/code/lru-cache/).

## The day's problems

- **Swap List Nodes in pairs:** a dummy node, three links, `before = first`; new today. [Solve it](/practice/code/swap-list-nodes-in-pairs/).
- **Copy List** and **Clone a Linked List:** the weave of the copies, or a dictionary; one problem, new today. [Solve it](/practice/code/copy-list-with-random-pointer/).
- **Flatten a linked list:** merge the columns in pairs; new today. [Solve it](/practice/code/flatten-a-linked-list/).
- The four on the site already, above.

## Which tool?

| The problem says | Use | It costs |
|---|---|---|
| change the places of neighbouring nodes | a dummy node, a pointer behind, three links | one pass, O(1) memory |
| copy nodes that point at each other | a dictionary old to new, or weave the copies in | O(n), with O(n) or O(1) extra memory |
| merge many sorted lists | merge in pairs | O(N log k) |
| remove from the middle in O(1) | a doubly linked list | a few pointer changes |
| find a key and its place in O(1) | a dictionary from key to link | O(1) per operation |
| the least recently used | a list ordered by use, with the oldest at one end | O(1) per operation |
| a list that must keep its nodes | change links, never `val` | no copying |

## A recipe

1. **Draw the list** for the shortest cases: none, one node, two nodes, a pointer to itself, a pointer to nothing.
2. **Say which links change** and write them in the order that does not lose one.
3. **Keep a pointer behind** (or a dummy node in front) so that the change is the same for the first node.
4. **Find the copy of a node** with a dictionary or by its position in the woven list.
5. **Merge in pairs** when there are many sorted lists.
6. **Use sentinel links** in a doubly linked list so that no link is first or last.
7. **Check against a simple model,** a Python list or dictionary, on many small random inputs.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| Swapping a pair | `first.next = second.next`, `second.next = first`, `before.next = second` | the second link first: `second.next` is lost |
| The next pair | `before = first` (now the last of the pair) | `before = second` |
| Swapping pairs by values | relink the nodes | writing values: other references see new values |
| Copying a `random` pointer | point at the copy (`old.random.next` after weaving) | pointing at the old node |
| A weaved copy | pull the lists apart and restore the original | leaving the copies in the list |
| Flattening | collect the column heads first; clear `next` at the end | merging first: the columns are lost |
| Many sorted lists | merge in pairs | one after another: O(N · k) |
| Removing from the middle in O(1) | a doubly linked list | a singly linked list: the node before is not known |
| An LRU use | unlink and append at the newest end, on `get` too | moving only on `put` |
| A doubly linked list | two sentinel links | `if link is first` special cases |

## Cheat sheet

| When you see | Think |
|---|---|
| "swap every two nodes" | dummy node; three links; `before = first` |
| "copy with a random pointer" | dictionary, or weave `a a' b b'`; the copy's random is `old.random.next` |
| "flatten" or "merge k lists" | merge in pairs, `log2(k)` rounds |
| "least recently used" | dictionary to link, and a doubly linked list with sentinels |
| "O(1) removal" | a doubly linked list, with the link in hand |
| "do not use extra memory" | relink or weave; no dictionary |

```mermaid
flowchart TD
  Q["A list problem with<br>more than one pointer"] --> W{"What is it<br>about?"}
  W -->|"change neighbours"| S["Dummy node, before,<br>three links"]
  W -->|"copy with random"| C["Weave the copies in<br>or use a dictionary"]
  W -->|"many sorted lists"| F["Merge in pairs"]
  W -->|"least recently used"| L["Dictionary to link<br>and a doubly linked list"]
  S --> E["Check none, one, two nodes,<br>a pointer to itself"]
  C --> E
  F --> E
  L --> E
```

## Real-world examples

- **Caches everywhere.** Browsers, databases, operating systems and CDNs keep the things used most recently and drop the oldest. The dictionary and doubly linked list of this lecture is how the least recently used rule is built in O(1), and Python's `functools.lru_cache` and `OrderedDict` do the same thing.
- **Copying a document with references.** A drawing, a spreadsheet or a game level whose objects point at each other can only be copied by mapping each old object to its new one, the dictionary of the copy problem, so that the copy points at itself and not at the original.
- **Merging sorted files.** A database merges many sorted runs of a large table, in pairs or with a heap: the merging of Flatten and Merge K Sorted Lists.
- **Playlists and queues.** Swapping neighbours, moving an item to the top, and dropping the oldest are relinking operations that never copy the items.
- **Undo history.** The list of states with the current one moved to the end is the same list that an LRU cache keeps.

## Practice

### 1. The first pair by hand

On `1 -> 2 -> 3 -> 4`, what are the links after the first pair is swapped, and where is `before`?

<details>
<summary>Answer</summary>

`first = 1`, `second = 2`. `first.next = second.next` links 1 to 3; `second.next = first` links 2 to 1; `before.next = second` links the dummy node to 2. The list is **dummy -> 2 -> 1 -> 3 -> 4**, and `before` is now **1**, the node before the pair `(3, 4)`.

</details>

### 2. Why `before = first`

After a pair is swapped, why is the node before the next pair `first` and not `second`?

<details>
<summary>Answer</summary>

The swap puts `second` in front and `first` behind it: `first` is the **last** node of the swapped pair, so it is the node whose `next` must be linked to the next swapped pair. `second` is now before `first`, and `second.next` is `first`.

</details>

### 3. The weave by hand

The list is `a -> b -> c`, the `random` of `a` is `c`, the `random` of `b` is `a`, and the `random` of `c` is nothing. Write the woven list and the `random` of each copy.

<details>
<summary>Answer</summary>

Woven: **a -> a' -> b -> b' -> c -> c'**. The `random` of `a'` is `a.random.next`, which is **`c'`**; the `random` of `b'` is `b.random.next`, which is **`a'`**; the `random` of `c'` is nothing. Pulling the lists apart gives `a' -> b' -> c'` and the original `a -> b -> c`.

</details>

### 4. Restoring the original

Why must the weave pull the two lists apart and restore the original list?

<details>
<summary>Answer</summary>

The problem asks for a copy, and the caller still holds the original list; if the copies stay woven into it, the original has twice as many nodes and its `next` pointers lead into the copy. The pass that pulls them apart gives each list its own `next` pointers again.

</details>

### 5. One after another, or in pairs

For 1,000 columns of 3 nodes (3,000 nodes), about how many comparisons does merging one after another take in the worst case, and how many in pairs?

<details>
<summary>Answer</summary>

One after another, the growing list is walked again for every column: about `N · k / 2 = 3,000 · 1,000 / 2` = **1,500,000**. In pairs, there are `log2(1000)`, about 10 rounds that each touch every node: about `3,000 · 10 =` **30,000**.

</details>

### 6. An LRU by hand

A cache holds 3 entries. After `put a`, `put b`, `put c`, `get a`, `put d`, which keys are in it, oldest first, and which was dropped?

<details>
<summary>Answer</summary>

After the three puts the order is `a, b, c`. `get a` moves `a` to the newest end: `b, c, a`. `put d` finds the cache full and drops the oldest, **`b`**: the keys are **`c, a, d`**.

</details>

### 7. The cost

For 10,000 operations on a cache of 300 entries, what do the list of keys and the doubly linked list cost in this lecture's programs?

<details>
<summary>Answer</summary>

The list of keys looks at **725,474** keys (every use scans for the key). The doubly linked list makes **16,216** link changes, each a few pointer assignments, and the number does not depend on the capacity.

</details>

### 8. Find the bug

A solution of the LRU cache moves a key to the newest end on `put` but not on `get`. What input shows it?

<details>
<summary>Answer</summary>

A cache of 2 entries: `put a = 1`, `put b = 2`, `get a`, `put c = 3`, `get a`. A correct cache drops `b` (used least recently), so the last `get a` gives **1**. The buggy one still thinks `a` is the oldest, drops it, and gives **none**.

</details>

## Project: a pointer lab

1. Write Swap List Nodes in pairs both ways (values and links), and check that the links version leaves every node the same object.
2. Write Copy List with a dictionary and with the weave, and check that no `random` pointer of the copy points into the old list.
3. Copy a list with a **cycle** (a `next` that points back), and say what the weave and the dictionary do to it.
4. Write Flatten with the merge one after another, and with the merge in pairs, and count the comparisons for 1, 10, 100 and 1,000 columns.
5. Write the LRU cache with a list of keys and with a dictionary and a doubly linked list, and check them against each other on random operations.
6. A challenge: add a method that returns the keys from the newest to the oldest by walking the `prev` pointers, and a method `delete(key)` in O(1).
7. A challenge: change the LRU cache to drop the entry used **least often** (LFU), and say what else you need to keep.
8. A challenge: write Flatten for a list whose columns can themselves have columns (a `down` of a `down` that is a row), by merging recursively.

## Interview questions

> [!interview] "Swap every two adjacent nodes of a linked list."
> Put a dummy node in front and keep `before`, the node before the pair. For `first -> second` set `first.next = second.next`, `second.next = first`, `before.next = second`, then `before = first`. Return `dummy.next`. O(n) time, O(1) memory, no recursion and no values copied.

> [!interview] "Copy a linked list with a random pointer."
> Two passes with a dictionary from each old node to its copy, or three passes with O(1) memory: insert each copy after its old node, set each copy's random to `old.random.next`, and pull the two lists apart. Restore the original.

> [!interview] "Flatten a list of sorted columns."
> It is merging k sorted lists: collect the first node of each column, merge them in pairs until one list is left (O(N log k)), and set the `next` of every node to nothing. Merging one after another is O(N · k).

> [!interview] "Design an LRU cache with O(1) get and put."
> A dictionary from key to a link, and a doubly linked list of links ordered by use, between two sentinel links. On `get` or `put`, unlink the link and append it at the most recent end; when full, drop the link after the oldest sentinel and delete its key. Every operation is a dictionary lookup and a few pointer changes.

> [!interview] "Why does the LRU cache need a doubly linked list and not a singly linked one?"
> To remove a link from the middle you must change the `next` of the link before it. With a dictionary you reach the link in O(1), but only a `prev` pointer gives you the link before it in O(1); in a singly linked list you would have to walk from the start to find it.

## Quiz

1. In Swap List Nodes in pairs, which node is `before` for the next pair?
   - A) `second`, the new first node of the pair
   - B) `first`, which is now the last node of the swapped pair
   - C) The dummy node
   - D) The head of the list
2. Why does the swap start with a dummy node?
   - A) To count the pairs
   - B) The head changes, and the dummy node gives the first pair a node before it
   - C) To store values
   - D) It is not needed
3. In Copy List with a random pointer, what is the problem with copying node by node?
   - A) It is too slow
   - B) The node a `random` points at may not have been copied yet
   - C) The values cannot be copied
   - D) `next` cannot be copied
4. In the weave, where is the copy of an old node `x`?
   - A) At `x.random`
   - B) At `x.next`, just after the old node
   - C) At the end of the list
   - D) In a dictionary
5. In the weave, what is the `random` of the copy of `x`?
   - A) `x.random`
   - B) `x.random.next` (or nothing if `x.random` is nothing)
   - C) `x.next`
   - D) `x`
6. Why does flattening merge the columns in pairs?
   - A) Because there are always two columns
   - B) Each round touches every node once and the lists halve, giving O(N log k), where one after another is O(N · k)
   - C) It needs no merge
   - D) It sorts the values
7. In an LRU cache, what does the dictionary hold?
   - A) The keys in order of use
   - B) The key and its link in the doubly linked list, so the link is found in O(1)
   - C) The capacity
   - D) The oldest key
8. Why must `get` move the key to the most recent end?
   - A) It does not
   - B) A hit counts as a use, so the key must not be the next one dropped
   - C) To save memory
   - D) To count the hits

<details>
<summary>Show Answer Key</summary>

1. **B**: the swap puts `first` last in the pair, so the next pair follows it.
2. **B**: the head changes, so the first pair needs a node before it too.
3. **B**: the `random` of the copy must point at a copy that may not exist yet.
4. **B**: weaving puts each copy right after its old node.
5. **B**: the `random` of the old node, and then one step on to its copy.
6. **B**: the number of lists halves each round, and each round merges every node once.
7. **B**: the key maps to its link, which can be unlinked in O(1).
8. **B**: otherwise a key that was just used could be dropped first.

</details>

For more practice, take the full quiz set [Linked List 3: swapping pairs, copying with random pointers, flattening and the LRU cache](/practice/quiz/linked-list-3-swapping-pairs-random-pointers-flattening-and-the-lru-cache/) (16 questions).

## Glossary

- **Pair swap:** exchanging the places of two neighbouring nodes by changing links.
- **Random pointer:** an extra pointer of a node that can point at any node of the list, or at nothing.
- **Deep copy:** a copy in which every node is new and every pointer points inside the copy.
- **Weave:** putting each copy right after its old node, so that a copy is found by the `next` of the old node.
- **Column:** a sorted list linked by `down`, starting at a node of the top row.
- **Doubly linked list:** a list in which every link has a `prev` as well as a `next`.
- **Sentinel:** a link that holds no key and marks an end of a list, so that no real link is first or last.
- **LRU:** least recently used; the entry that was used longest ago, which is dropped first.
- **Eviction:** dropping an entry from a cache to make room.

## Practice problems for this lecture

The problem map sets 8 coding problems for this lecture's day. Three are new (Copy List and Clone a Linked List are one problem), and four are on the site already:

| Problem | Level | |
|---|---|---|
| Swap List Nodes in pairs: three links and a pointer behind | Beginner | [Solve it now](/practice/code/swap-list-nodes-in-pairs/) |
| Copy List and Clone a Linked List: weave the copies in | Intermediate | [Solve it now](/practice/code/copy-list-with-random-pointer/) |
| Flatten a linked list: merge the columns in pairs | Intermediate | [Solve it now](/practice/code/flatten-a-linked-list/) |
| Palindrome List | Intermediate | [Solve it now](/practice/code/palindrome-linked-list/) |
| Add Two Numbers as Lists | Intermediate | [Solve it now](/practice/code/add-two-numbers/) |
| LRU Cache | Intermediate | [Solve it now](/practice/code/lru-cache/) |
| Merge K Sorted Lists | Advanced | [Solve it now](/practice/code/merge-k-sorted-lists/) |

The tests check the answers and that the nodes are the right objects, not the method. Write the slow way first and check the fast one against it on small lists. For a practice quiz, take [Linked List 3: swapping pairs, copying with random pointers, flattening and the LRU cache](/practice/quiz/linked-list-3-swapping-pairs-random-pointers-flattening-and-the-lru-cache/) (16 questions).

## Go deeper on the site

- [Linked List 2](../10-linked-list-2/README.md): the merge of two sorted lists, the middle and a reversed half
- [Linked List 1](../09-linked-list-1/README.md): the node before, and flipping links
- [Hashing 1](../05-hashing-1/README.md): the dictionary that finds a copy or a link in O(1)
- The [problem map](/practice/problem-map/#lecture-55): this lecture's place in the program

## Further reading & sources

- [Doubly linked list](https://en.wikipedia.org/wiki/Doubly_linked_list) (Wikipedia) - links with a previous and a next pointer, and why removal from the middle is O(1) when you hold the node.
- [Cache replacement policies](https://en.wikipedia.org/wiki/Cache_replacement_policies) (Wikipedia) - least recently used and the other rules for choosing what to drop.
- [Linked list](https://en.wikipedia.org/wiki/Linked_list) (Wikipedia) - the definition of a list of nodes with data and a link to the next node.

## Next
