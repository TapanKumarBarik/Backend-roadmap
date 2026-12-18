# Linked List 2

<!-- hero: linkedlist -->
**Track 05: Advanced DSA 2 · Lecture 54 of 182 · Day 55** · Prerequisites: [Linked List 1](../09-linked-list-1/README.md) (lecture 53): slow and fast pointers, the node before, reversing part of a list; [Two Pointers](../04-two-pointers/README.md) (lecture 48): two pointers that move at their own pace

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/05-advanced-dsa-2/10-linked-list-2.pdf) (8 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **A cycle is found by two pointers at different speeds:** the slow one moves one node and the fast one two, and inside a cycle the fast one comes up behind the slow one and they meet. A set of the nodes seen is also correct, but for 100,000 nodes it holds 100,000 of them; the two pointers hold two.
> 2. **The start of the cycle is a walk from the head:** when the pointers meet, one pointer goes back to the head and both move one node at a time. They are on the same node at the start of the cycle, because the nodes before the cycle plus the steps into it are a whole number of laps.
> 3. **Removing the loop is one link:** find the start, walk round the cycle to the node whose `next` is the start, and set that `next` to `None`. Every node stays.
> 4. **Two sorted lists merge by relinking:** a dummy node, a `tail`, and each round the smaller front node goes after the tail. Two lists of 100,000 nodes need 199,999 comparisons and no new node. On equal values the node from the first list goes first, so the merge is stable.
> 5. **Sorting a list is merge sort, and a list is the right shape for it:** cut at the middle (slow and fast pointers, with the node before), sort each half, merge. About 17 rounds of merging for 100,000 nodes, no array, no values moved.
> 6. **Reorder List is three steps you already have:** find the middle, reverse the second half, weave the halves one node at a time. Four pointers and no array.

## Roadmap

Lecture 53 used the slow and fast pointers to find the middle and flipped links to reverse a part of a list. Here they are used on a list that may **loop back on itself**, and on two problems that **put lists together**: merging two sorted lists, and sorting a whole list by merging. Each problem is taught the same way as before: **by hand**, then **the slow way** with its cost counted, then **one change at a time**, each version checked against the one before on random inputs.

The map lists five problems for this day. Two are on the site already: [List Cycle](/practice/code/linked-list-cycle-start/) and [Merge Two Sorted Lists](/practice/code/merge-two-sorted-lists/). Three are new: [Remove Loop from Linked List](/practice/code/remove-loop-from-linked-list/), [Reorder List](/practice/code/reorder-list/) and [Sort List](/practice/code/sort-list/). The map gives a one-line description of each and not its statement, so the statements on the site are our own: removing the loop cuts the link out of the last node of the cycle and keeps every node, Reorder List makes `L0 Ln L1 Ln-1 ...` by relinking, and Sort List is stable, relinked and never given new values.

After this lecture you will be able to:

- say how a slow and a fast pointer find out whether a list has a cycle, and what is true when they meet
- find the node where a cycle begins, and explain why walking from the head and from the meeting node gets there
- cut the loop with one link, and say which node holds it
- merge two sorted lists by relinking with a dummy node, and say why the first list goes first on equal values
- sort a list with merge sort: cut at the middle, sort the halves, merge
- reorder a list into front, back, front, back with three small steps
- say what each of these costs, and why copying the values out is a different (and weaker) solution

> [!key] Every list problem here is the same few moves: **two pointers at different speeds** (to meet in a cycle, or to find the middle), **a dummy node and a tail** (to build a list by linking nodes on), **cut** the list at a node you kept behind, and **join** the pieces. The work is in the pointers, so each problem is checked on the shortest lists (one node, two nodes, a node that points at itself, a cycle that starts at the head), where the links go wrong.

## A puzzle: the running track

Two runners start at the same place on a path that leads into a circular track, and the path is too foggy to see where the track begins. One runner runs at a steady pace and the other at twice that pace. If the path ends in a wall, the fast runner reaches it first and the race is over. If it leads into the track, the fast runner enters first and laps the slow one, and they meet somewhere on the track. Now one of them goes back to the start of the path, and both walk at the same pace. Where will they next stand on the same spot? That is the first problem of the day, and the answer is the place where the path joins the track.

## List Cycle and Remove Loop: two pointers that meet

[List Cycle](/practice/code/linked-list-cycle-start/) asks for the node where a cycle begins (or `None` if there is no cycle). [Remove Loop from Linked List](/practice/code/remove-loop-from-linked-list/) asks to cut the cycle so the list ends, keeping every node. A cycle means that the `next` of some node points back at a node that came earlier, possibly at itself.

### By hand

The list is `1 -> 2 -> 3 -> 4 -> 5 -> 6`, and the `next` of the 6 points back at the 3. Where does the cycle begin, and which link is cut to remove it?

<details>
<summary>Answer</summary>

The cycle is `3 -> 4 -> 5 -> 6 -> 3` and it begins at **3**: it is the first node you meet again if you keep following `next`. The link that is cut is the one from the last node of the cycle, **6**, to the 3: after `6.next = None` the list is `1 -> 2 -> 3 -> 4 -> 5 -> 6`, and all six nodes stay.

</details>

### Step 1: remember every node

Follow `next` from the head and keep every node met in a set. The first node that is already in the set is the start of the cycle (it is the first node of the cycle that you meet from the head). If the list ends, there is no cycle.

````carousel

```python
# Does the list have a cycle, and where does it begin? Slow: remember
# every node met in a set; the first node met twice is the start of the
# cycle. It needs memory for every node. `seen` counts the nodes met.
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


def make_cycle(values, pos):
    head = from_values(values)
    if pos is not None:
        nodes = []
        node = head
        while node is not None:
            nodes.append(node)
            node = node.next
        nodes[-1].next = nodes[pos]
    return head

def cycle_start_set(head):
    met = set()
    node = head
    while node is not None:
        if node in met:
            return node, len(met)
        met.add(node)
        node = node.next
    return None, len(met)


for values, pos in [([1, 2, 3, 4, 5, 6], 2), ([1, 2, 3, 4, 5, 6], None),
                    ([1, 2, 3], 0), ([1, 2, 3], 2)]:
    node, seen = cycle_start_set(make_cycle(values, pos))
    print(node.value if node else "no cycle", "after", seen, "nodes met")
```

```text
3 after 6 nodes met
no cycle after 6 nodes met
1 after 3 nodes met
3 after 3 nodes met
```

<!-- slide -->

```javascript
// Does the list have a cycle, and where does it begin? Slow: remember
// every node met in a set; the first node met twice is the start of the
// cycle. It needs memory for every node. `seen` counts the nodes met.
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

function makeCycle(values, pos) {
  const head = fromValues(values);
  if (pos !== null) {
    const nodes = [];
    for (let node = head; node !== null; node = node.next) nodes.push(node);
    nodes[nodes.length - 1].next = nodes[pos];
  }
  return head;
}

function cycleStartSet(head) {
  const met = new Set();
  let node = head;
  while (node !== null) {
    if (met.has(node)) return [node, met.size];
    met.add(node);
    node = node.next;
  }
  return [null, met.size];
}

const cases = [[[1, 2, 3, 4, 5, 6], 2], [[1, 2, 3, 4, 5, 6], null],
  [[1, 2, 3], 0], [[1, 2, 3], 2]];
for (const [values, pos] of cases) {
  const [node, seen] = cycleStartSet(makeCycle(values, pos));
  console.log(node ? node.value : "no cycle", "after", seen, "nodes met");
}
```

```text
3 after 6 nodes met
no cycle after 6 nodes met
1 after 3 nodes met
3 after 3 nodes met
```

````

It is correct, and it is O(n) time, but the set holds **every node** until the answer: for 100,000 nodes it holds 100,000 of them, and for the list that has no cycle the set grows to the whole list. We want the answer with the memory of a few pointers.

### Step 2: two pointers that meet

Start both pointers at the head. Move the slow one by one node and the fast one by two, while the fast one has somewhere to go (`fast` and `fast.next` are not `None`). If the list ends, there is no cycle. If there is a cycle, both pointers get into it, and once they are inside the fast one gains one node on the slow one each round, so it comes up behind it: they are on the same node after at most one lap.

````carousel

```python
# Floyd's two pointers, with no set: the slow pointer moves one node and
# the fast one two. If there is a cycle, the fast one comes up behind the
# slow one inside it and they meet; if not, the fast one reaches the end.
# `rounds` counts the moves of the loop.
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


def make_cycle(values, pos):
    head = from_values(values)
    if pos is not None:
        nodes = []
        node = head
        while node is not None:
            nodes.append(node)
            node = node.next
        nodes[-1].next = nodes[pos]
    return head

def meet(head):
    slow = head
    fast = head
    rounds = 0
    while fast is not None and fast.next is not None:
        slow = slow.next
        fast = fast.next.next
        rounds += 1
        if slow is fast:
            return slow, rounds
    return None, rounds


for values, pos in [([1, 2, 3, 4, 5, 6], 2), ([1, 2, 3, 4, 5, 6], None),
                    ([1, 2, 3], 0), ([1, 2, 3], 2)]:
    node, rounds = meet(make_cycle(values, pos))
    print(node.value if node else "no cycle", "after", rounds, "rounds")
node, rounds = meet(make_cycle(list(range(100000)), 70000))
print(node.value, "after", rounds, "rounds")
node, rounds = meet(make_cycle(list(range(100000)), None))
print("no cycle" if node is None else node.value, "after", rounds, "rounds")
```

```text
5 after 4 rounds
no cycle after 3 rounds
1 after 3 rounds
3 after 2 rounds
90000 after 90000 rounds
no cycle after 50000 rounds
```

<!-- slide -->

```javascript
// Floyd's two pointers, with no set: the slow pointer moves one node and
// the fast one two. If there is a cycle, the fast one comes up behind the
// slow one inside it and they meet; if not, the fast one reaches the end.
// `rounds` counts the moves of the loop.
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

function makeCycle(values, pos) {
  const head = fromValues(values);
  if (pos !== null) {
    const nodes = [];
    for (let node = head; node !== null; node = node.next) nodes.push(node);
    nodes[nodes.length - 1].next = nodes[pos];
  }
  return head;
}

function meet(head) {
  let slow = head;
  let fast = head;
  let rounds = 0;
  while (fast !== null && fast.next !== null) {
    slow = slow.next;
    fast = fast.next.next;
    rounds += 1;
    if (slow === fast) return [slow, rounds];
  }
  return [null, rounds];
}

const cases = [[[1, 2, 3, 4, 5, 6], 2], [[1, 2, 3, 4, 5, 6], null],
  [[1, 2, 3], 0], [[1, 2, 3], 2]];
for (const [values, pos] of cases) {
  const [node, rounds] = meet(makeCycle(values, pos));
  console.log(node ? node.value : "no cycle", "after", rounds, "rounds");
}
const big = Array.from({ length: 100000 }, (_, i) => i);
let [node, rounds] = meet(makeCycle(big, 70000));
console.log(node.value, "after", rounds, "rounds");
[node, rounds] = meet(makeCycle(big, null));
console.log(node === null ? "no cycle" : node.value, "after", rounds, "rounds");
```

```text
5 after 4 rounds
no cycle after 3 rounds
1 after 3 rounds
3 after 2 rounds
90000 after 90000 rounds
no cycle after 50000 rounds
```

````

On the list of the hand example they meet on the 5 after **4 rounds**, and a list that ends has no meeting (the fast pointer runs off the end after 3 rounds). For 100,000 nodes with the last one pointing back at node 70,000 they meet after 90,000 rounds, and the list with no cycle ends after 50,000. The meeting node is **not** the start of the cycle: here it is the 5, and the cycle begins at 3.

### Step 3: the start of the cycle

Let `a` be the number of nodes before the cycle (here 2: the nodes 1 and 2) and `c` the length of the cycle (here 4). When the pointers meet, the slow one has moved `a + b` nodes, where `b` is how far it is into the cycle, and the fast one has moved twice as many. The fast one is also on the same node, so it went a whole number of extra laps: `a + b` is a whole number of laps, a multiple of `c`. So `a = (a multiple of c) - b`: starting at the meeting node and moving `a` nodes goes round to the start of the cycle. Put a second pointer at the head, move both one node at a time, and they are on the same node after `a` moves: the start of the cycle. In the example `a = 2`, `c = 4` and the meeting node is 2 nodes into the cycle (`b = 2`), so `4 - 2 = 2`: the walk is two nodes.

<!-- play: floyd-meet -->
````carousel

```python
# Where does the cycle begin? Let a be the nodes before it and c its
# length. When the pointers meet, the slow one has moved a + b (b into
# the cycle) and the fast one twice that, so a + b is a whole number of
# laps, and a = (laps * c) - b: from the meeting node, a steps reach the
# start of the cycle. So walk one pointer from the head and one from the
# meeting node, one step each, until they are the same node.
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


def make_cycle(values, pos):
    head = from_values(values)
    if pos is not None:
        nodes = []
        node = head
        while node is not None:
            nodes.append(node)
            node = node.next
        nodes[-1].next = nodes[pos]
    return head

def cycle_start(head):
    slow = head
    fast = head
    while fast is not None and fast.next is not None:
        slow = slow.next
        fast = fast.next.next
        if slow is fast:
            walker = head
            while walker is not slow:
                walker = walker.next
                slow = slow.next
            return walker
    return None


for values, pos in [([1, 2, 3, 4, 5, 6], 2), ([1, 2, 3, 4, 5, 6], None),
                    ([1, 2, 3], 0), ([1, 2, 3], 2), ([7], 0)]:
    node = cycle_start(make_cycle(values, pos))
    print(node.value if node else "no cycle")
big = cycle_start(make_cycle(list(range(100000)), 70000))
print(big.value)

wrong = 0
for n in range(1, 25):
    for pos in [None] + list(range(n)):
        values = list(range(n))
        head = make_cycle(values, pos)
        want = None if pos is None else pos
        got = cycle_start(head)
        if (got.value if got else None) != want:
            wrong += 1
print("wrong:", wrong)
```

```text
3
no cycle
1
3
7
70000
wrong: 0
```

<!-- slide -->

```javascript
// Where does the cycle begin? Let a be the nodes before it and c its
// length. When the pointers meet, the slow one has moved a + b (b into
// the cycle) and the fast one twice that, so a + b is a whole number of
// laps, and a = (laps * c) - b: from the meeting node, a steps reach the
// start of the cycle. So walk one pointer from the head and one from the
// meeting node, one step each, until they are the same node.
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

function makeCycle(values, pos) {
  const head = fromValues(values);
  if (pos !== null) {
    const nodes = [];
    for (let node = head; node !== null; node = node.next) nodes.push(node);
    nodes[nodes.length - 1].next = nodes[pos];
  }
  return head;
}

function cycleStart(head) {
  let slow = head;
  let fast = head;
  while (fast !== null && fast.next !== null) {
    slow = slow.next;
    fast = fast.next.next;
    if (slow === fast) {
      let walker = head;
      while (walker !== slow) {
        walker = walker.next;
        slow = slow.next;
      }
      return walker;
    }
  }
  return null;
}

const cases = [[[1, 2, 3, 4, 5, 6], 2], [[1, 2, 3, 4, 5, 6], null],
  [[1, 2, 3], 0], [[1, 2, 3], 2], [[7], 0]];
for (const [values, pos] of cases) {
  const node = cycleStart(makeCycle(values, pos));
  console.log(node ? node.value : "no cycle");
}
const big = Array.from({ length: 100000 }, (_, i) => i);
console.log(cycleStart(makeCycle(big, 70000)).value);

let wrong = 0;
for (let n = 1; n < 25; n++) {
  const positions = [null];
  for (let p = 0; p < n; p++) positions.push(p);
  for (const pos of positions) {
    const values = Array.from({ length: n }, (_, i) => i);
    const got = cycleStart(makeCycle(values, pos));
    if ((got ? got.value : null) !== pos) wrong++;
  }
}
console.log("wrong:", wrong);
```

```text
3
no cycle
1
3
7
70000
wrong: 0
```

````

The list of the hand example gives 3, the list that ends gives no cycle, `1 -> 2 -> 3` with the last pointing at the head gives 1, a list of one node that points at itself gives 7, and the 100,000 nodes give 70,000. Checked against the place the last node points at, for every list of 1 to 24 nodes and every place it can point back at, and for the list that ends: **0 wrong**. The memory is two pointers, and the time is `a + b` rounds for the meeting and `a` steps for the walk: O(n).

### Step 4: remove the loop

Now that the start is known, cut the loop. The last node of the cycle is the node whose `next` is the start, and you reach it by walking once round the cycle from the start. Set its `next` to `None`.

````carousel

```python
# Remove the loop: find the start of the cycle, then walk round the
# cycle to the node whose next is the start, and cut that link. The list
# keeps all its nodes. A list with no cycle is left as it is.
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


def make_cycle(values, pos):
    head = from_values(values)
    if pos is not None:
        nodes = []
        node = head
        while node is not None:
            nodes.append(node)
            node = node.next
        nodes[-1].next = nodes[pos]
    return head

def remove_loop(head):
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
            return True
    return False


for values, pos in [([1, 2, 3, 4, 5, 6], 2), ([1, 2, 3, 4, 5, 6], None),
                    ([1, 2, 3], 0), ([7], 0)]:
    head = make_cycle(values, pos)
    found = remove_loop(head)
    print("loop" if found else "no loop", *to_values(head))

wrong = 0
for n in range(1, 25):
    for pos in [None] + list(range(n)):
        values = list(range(n))
        head = make_cycle(values, pos)
        remove_loop(head)
        if to_values(head) != values:
            wrong += 1
print("wrong:", wrong)
head = make_cycle(list(range(100000)), 70000)
remove_loop(head)
print(len(to_values(head)))
```

```text
loop 1 2 3 4 5 6
no loop 1 2 3 4 5 6
loop 1 2 3
loop 7
wrong: 0
100000
```

<!-- slide -->

```javascript
// Remove the loop: find the start of the cycle, then walk round the
// cycle to the node whose next is the start, and cut that link. The list
// keeps all its nodes. A list with no cycle is left as it is.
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

function makeCycle(values, pos) {
  const head = fromValues(values);
  if (pos !== null) {
    const nodes = [];
    for (let node = head; node !== null; node = node.next) nodes.push(node);
    nodes[nodes.length - 1].next = nodes[pos];
  }
  return head;
}

function removeLoop(head) {
  let slow = head;
  let fast = head;
  while (fast !== null && fast.next !== null) {
    slow = slow.next;
    fast = fast.next.next;
    if (slow === fast) {
      let start = head;
      while (start !== slow) {
        start = start.next;
        slow = slow.next;
      }
      let last = start;
      while (last.next !== start) last = last.next;
      last.next = null;
      return true;
    }
  }
  return false;
}

const cases = [[[1, 2, 3, 4, 5, 6], 2], [[1, 2, 3, 4, 5, 6], null],
  [[1, 2, 3], 0], [[7], 0]];
for (const [values, pos] of cases) {
  const head = makeCycle(values, pos);
  const found = removeLoop(head);
  console.log(found ? "loop" : "no loop", ...toValues(head));
}

let wrong = 0;
for (let n = 1; n < 25; n++) {
  const positions = [null];
  for (let p = 0; p < n; p++) positions.push(p);
  for (const pos of positions) {
    const values = Array.from({ length: n }, (_, i) => i);
    const head = makeCycle(values, pos);
    removeLoop(head);
    if (toValues(head).join() !== values.join()) wrong++;
  }
}
console.log("wrong:", wrong);
const big = Array.from({ length: 100000 }, (_, i) => i);
const head = makeCycle(big, 70000);
removeLoop(head);
console.log(toValues(head).length);
```

```text
loop 1 2 3 4 5 6
no loop 1 2 3 4 5 6
loop 1 2 3
loop 7
wrong: 0
100000
```

````

The list `1 .. 6` with the loop back to the 3 gives `1 2 3 4 5 6`, the list that ends is left as it is, a cycle that is the whole list (`1 2 3` back to 1) is cut after the 3, and a node that points at itself is cut off from itself (`7`). Checked on every list of 1 to 24 nodes and every place the loop can go back to: **0 wrong**, and the list of 100,000 nodes still has all **100,000** nodes after the cut.

## Merge Two Sorted Lists and Sort List: relink and halve

[Merge Two Sorted Lists](/practice/code/merge-two-sorted-lists/) joins two sorted lists into one sorted list by reusing their nodes. [Sort List](/practice/code/sort-list/) sorts a whole list in O(n log n) time. The second is the first, used again and again.

### By hand

Merge `1 -> 2 -> 4` and `1 -> 3 -> 4`. How many times do you compare two values, and in which order do the two 1s and the two 4s end up?

<details>
<summary>Answer</summary>

Compare the front values: 1 and 1 (take the first list's 1, because on equal values the first list goes first), then 2 and 1 (take the second 1), then 2 and 3 (take 2), then 4 and 3 (take 3), then 4 and 4 (take the first list's 4). The first list is now used up, and the rest of the second list (`4`) is linked on whole without a comparison. That is **5 comparisons** and the list **1 -> 1 -> 2 -> 3 -> 4 -> 4**, with each first-list node before the equal second-list node.

</details>

### Step 1: copy the values out

Read all the values into a Python list, sort it, and build a new list.

````carousel

```python
# Merge two sorted lists the slow way: copy every value out, sort them
# all, and build a new list. It works, but it makes `new` fresh nodes and
# throws away the fact that both lists are already in order.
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

def merge_by_values(first, second):
    values = to_values(first) + to_values(second)
    values.sort()
    return from_values(values), len(values)


a = from_values([1, 2, 4])
b = from_values([1, 3, 4])
merged, new = merge_by_values(a, b)
print(*to_values(merged), "| new nodes:", new)
merged, new = merge_by_values(None, from_values([1, 3, 4]))
print(*to_values(merged), "| new nodes:", new)
merged, new = merge_by_values(None, None)
print("[]", "| new nodes:", new)
```

```text
1 1 2 3 4 4 | new nodes: 6
1 3 4 | new nodes: 3
[] | new nodes: 0
```

<!-- slide -->

```javascript
// Merge two sorted lists the slow way: copy every value out, sort them
// all, and build a new list. It works, but it makes `new` fresh nodes and
// throws away the fact that both lists are already in order.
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

function mergeByValues(first, second) {
  const values = [...toValues(first), ...toValues(second)];
  values.sort((a, b) => a - b);
  return [fromValues(values), values.length];
}

const a = fromValues([1, 2, 4]);
const b = fromValues([1, 3, 4]);
let [merged, made] = mergeByValues(a, b);
console.log(...toValues(merged), "| new nodes:", made);
[merged, made] = mergeByValues(null, fromValues([1, 3, 4]));
console.log(...toValues(merged), "| new nodes:", made);
[merged, made] = mergeByValues(null, null);
console.log("[]", "| new nodes:", made);
```

```text
1 1 2 3 4 4 | new nodes: 6
1 3 4 | new nodes: 3
[] | new nodes: 0
```

````

It gives the right values, but it makes 6 new nodes for 6 values (two lists of 100,000 nodes would make 200,000 new nodes), it sorts again values that were already in order, and the nodes of the two lists are thrown away: someone who holds a reference to an old node no longer has a node in the answer.

### Step 2: relink with a dummy node and a tail

Start the answer with a **dummy node** and keep `tail`, its last node. Each round compare the two front nodes, link the smaller one after the tail, and move that list on. When one list is used up, link the other one on whole: it is already sorted. Write the test so that on **equal values the node from the first list goes first** (`second.value < first.value` takes the second only when it is strictly smaller): the merge is then **stable**, and this matters in the next problem.

````carousel

```python
# Merge by relinking. A dummy node starts the answer and `tail` is its
# last node. Each round, the smaller front node is linked after the tail
# and moves on; when one list runs out, the other is linked on whole.
# Equal values: the node from `first` goes first, so the merge is stable.
# No node is created and none is copied. `looks` counts the comparisons.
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
def merge(first, second):
    dummy = Node(0)
    tail = dummy
    looks = 0
    while first is not None and second is not None:
        looks += 1
        if second.value < first.value:
            tail.next = second
            second = second.next
        else:
            tail.next = first
            first = first.next
        tail = tail.next
    tail.next = first if first is not None else second
    return dummy.next, looks


merged, looks = merge(from_values([1, 2, 4]), from_values([1, 3, 4]))
print(*to_values(merged), "after", looks, "comparisons")
merged, looks = merge(None, from_values([1, 3, 4]))
print(*to_values(merged), "after", looks, "comparisons")
merged, looks = merge(None, None)
print(to_values(merged), "after", looks, "comparisons")

wrong = 0
count = 0
pool = list(lists(600, 12))
for a, b in zip(pool[::2], pool[1::2]):
    count += 1
    a.sort()
    b.sort()
    merged, _ = merge(from_values(a), from_values(b))
    if to_values(merged) != sorted(a + b):
        wrong += 1
print("wrong:", wrong, "of", count)
first = from_values(list(range(0, 200000, 2)))
second = from_values(list(range(1, 200000, 2)))
merged, looks = merge(first, second)
print(len(to_values(merged)), "nodes after", looks, "comparisons")
```

```text
1 1 2 3 4 4 after 5 comparisons
1 3 4 after 0 comparisons
[] after 0 comparisons
wrong: 0 of 300
200000 nodes after 199999 comparisons
```

<!-- slide -->

```javascript
// Merge by relinking. A dummy node starts the answer and `tail` is its
// last node. Each round, the smaller front node is linked after the tail
// and moves on; when one list runs out, the other is linked on whole.
// Equal values: the node from `first` goes first, so the merge is stable.
// No node is created and none is copied. `looks` counts the comparisons.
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
function merge(first, second) {
  const dummy = new Node(0);
  let tail = dummy;
  let looks = 0;
  while (first !== null && second !== null) {
    looks += 1;
    if (second.value < first.value) {
      tail.next = second;
      second = second.next;
    } else {
      tail.next = first;
      first = first.next;
    }
    tail = tail.next;
  }
  tail.next = first !== null ? first : second;
  return [dummy.next, looks];
}

let [merged, looks] = merge(fromValues([1, 2, 4]), fromValues([1, 3, 4]));
console.log(...toValues(merged), "after", looks, "comparisons");
[merged, looks] = merge(null, fromValues([1, 3, 4]));
console.log(...toValues(merged), "after", looks, "comparisons");
[merged, looks] = merge(null, null);
console.log("[]", "after", looks, "comparisons");

let wrong = 0;
let count = 0;
const asc = (a, b) => a - b;
const pool = [...lists(600, 12)];
for (let i = 0; i + 1 < pool.length; i += 2) {
  const a = pool[i].sort(asc);
  const b = pool[i + 1].sort(asc);
  count += 1;
  [merged] = merge(fromValues(a), fromValues(b));
  if (toValues(merged).join() !== [...a, ...b].sort(asc).join()) wrong++;
}
console.log("wrong:", wrong, "of", count);
const evens = Array.from({ length: 100000 }, (_, i) => 2 * i);
const odds = Array.from({ length: 100000 }, (_, i) => 2 * i + 1);
[merged, looks] = merge(fromValues(evens), fromValues(odds));
console.log(toValues(merged).length, "nodes after", looks, "comparisons");
```

```text
1 1 2 3 4 4 after 5 comparisons
1 3 4 after 0 comparisons
[] after 0 comparisons
wrong: 0 of 300
200000 nodes after 199999 comparisons
```

````

The example gives `1 1 2 3 4 4` after **5 comparisons**, as by hand; if one list is empty the other is returned with no comparison at all. Checked against sorting the two lists put together, for 300 pairs of random sorted lists: **0 wrong**. Two lists of 100,000 nodes each (the even and the odd numbers) merge into 200,000 nodes after **199,999 comparisons**, which is `n - 1` for `n = 200,000` nodes: each comparison puts one node in its place, and the last node is linked on for free. No node was created.

### By hand: sorting

Sort `4 -> 2 -> 1 -> 3` by halves: cut it in two, sort each half, merge. What are the halves, and what do the halves of the halves look like?

<details>
<summary>Answer</summary>

`4 -> 2` and `1 -> 3`. Each of those is cut into single nodes `4`, `2` and `1`, `3`, which are sorted by themselves. Merge `4` and `2`: `2 -> 4`. Merge `1` and `3`: `1 -> 3`. Merge those: **1 -> 2 -> 3 -> 4**. The splitting went three levels deep (4 nodes, 2 nodes, 1 node).

</details>

### Step 3: write the values back

The simplest sort: copy the values to a Python list, sort it, and write the values back into the same nodes in order.

````carousel

```python
# Sort a linked list the slow way: copy the values to an array, sort it,
# and write the values back into the same nodes. It is fast to write and
# O(n log n), but it needs a second array of n values and it moves values
# between nodes instead of moving nodes.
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
def sort_by_array(head):
    values = to_values(head)
    values.sort()
    node = head
    for value in values:
        node.value = value
        node = node.next
    return head


wrong = 0
count = 0
for values in lists(300, 12):
    count += 1
    if to_values(sort_by_array(from_values(values))) != sorted(values):
        wrong += 1
print("wrong:", wrong, "of", count)
print(*to_values(sort_by_array(from_values([4, 2, 1, 3]))))
```

```text
wrong: 0 of 300
1 2 3 4
```

<!-- slide -->

```javascript
// Sort a linked list the slow way: copy the values to an array, sort it,
// and write the values back into the same nodes. It is fast to write and
// O(n log n), but it needs a second array of n values and it moves values
// between nodes instead of moving nodes.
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
function sortByArray(head) {
  const values = toValues(head);
  values.sort((a, b) => a - b);
  let node = head;
  for (const value of values) {
    node.value = value;
    node = node.next;
  }
  return head;
}

let wrong = 0;
let count = 0;
for (const values of lists(300, 12)) {
  count += 1;
  const sorted = [...values].sort((a, b) => a - b);
  if (toValues(sortByArray(fromValues(values))).join() !== sorted.join()) {
    wrong++;
  }
}
console.log("wrong:", wrong, "of", count);
console.log(...toValues(sortByArray(fromValues([4, 2, 1, 3]))));
```

```text
wrong: 0 of 300
1 2 3 4
```

````

It is right (checked for 300 random lists: **0 wrong**) and O(n log n) in time. But it needs a second array of `n` values, and it moves the **values** between nodes and not the nodes: the same problem as copying values out in the merge. A merge sort does the work on the nodes themselves.

### Step 4: merge sort on the nodes

To sort a list: if it has no node or one node, it is sorted. Otherwise find the middle with a slow and a fast pointer, keeping `before`, the node one step behind the slow one, and cut the list there (`before.next = None`: without the cut the first half would still run into the second). Sort each half the same way, then merge the two sorted halves with the merge of the last step. Because the merge takes the first half's node first on equal values, and the first half holds the nodes that were earlier, the sort is **stable**.

````carousel

```python
# Merge sort on the nodes themselves. Split the list at its middle (slow
# and fast pointers, and cut the link before the slow one), sort each half
# the same way, then merge the two sorted halves by relinking. No values
# move and no array is needed. `depth` is how deep the splitting goes.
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
def merge(first, second):
    dummy = Node(0)
    tail = dummy
    while first is not None and second is not None:
        if second.value < first.value:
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
        return head, 1
    before = None
    slow = head
    fast = head
    while fast is not None and fast.next is not None:
        before = slow
        slow = slow.next
        fast = fast.next.next
    before.next = None
    left, d1 = sort_list(head)
    right, d2 = sort_list(slow)
    return merge(left, right), 1 + max(d1, d2)


head, depth = sort_list(from_values([4, 2, 1, 3]))
print(*to_values(head), "depth", depth)
head, depth = sort_list(from_values([5, 1, 4, 2, 3, 0, 9]))
print(*to_values(head), "depth", depth)

wrong = 0
count = 0
for values in lists(300, 12):
    count += 1
    head, _ = sort_list(from_values(values))
    if to_values(head) != sorted(values):
        wrong += 1
print("wrong:", wrong, "of", count)

x = 5
big = []
for _ in range(100000):
    x = (x * 7919 + 13) % 1000003
    big.append(x)
head, depth = sort_list(from_values(big))
print(to_values(head) == sorted(big), "depth", depth)
```

```text
1 2 3 4 depth 3
0 1 2 3 4 5 9 depth 4
wrong: 0 of 300
True depth 18
```

<!-- slide -->

```javascript
// Merge sort on the nodes themselves. Split the list at its middle (slow
// and fast pointers, and cut the link before the slow one), sort each half
// the same way, then merge the two sorted halves by relinking. No values
// move and no array is needed. `depth` is how deep the splitting goes.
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
function merge(first, second) {
  const dummy = new Node(0);
  let tail = dummy;
  while (first !== null && second !== null) {
    if (second.value < first.value) {
      tail.next = second;
      second = second.next;
    } else {
      tail.next = first;
      first = first.next;
    }
    tail = tail.next;
  }
  tail.next = first !== null ? first : second;
  return dummy.next;
}

function sortList(head) {
  if (head === null || head.next === null) return [head, 1];
  let before = null;
  let slow = head;
  let fast = head;
  while (fast !== null && fast.next !== null) {
    before = slow;
    slow = slow.next;
    fast = fast.next.next;
  }
  before.next = null;
  const [left, d1] = sortList(head);
  const [right, d2] = sortList(slow);
  return [merge(left, right), 1 + Math.max(d1, d2)];
}

let [head, depth] = sortList(fromValues([4, 2, 1, 3]));
console.log(...toValues(head), "depth", depth);
[head, depth] = sortList(fromValues([5, 1, 4, 2, 3, 0, 9]));
console.log(...toValues(head), "depth", depth);

let wrong = 0;
let count = 0;
for (const values of lists(300, 12)) {
  count += 1;
  [head] = sortList(fromValues(values));
  const sorted = [...values].sort((a, b) => a - b);
  if (toValues(head).join() !== sorted.join()) wrong++;
}
console.log("wrong:", wrong, "of", count);

let x = 5;
const big = [];
for (let i = 0; i < 100000; i++) {
  x = (x * 7919 + 13) % 1000003;
  big.push(x);
}
[head, depth] = sortList(fromValues(big));
const bigSorted = [...big].sort((a, b) => a - b);
const same = toValues(head).join() === bigSorted.join();
console.log(same ? "True" : "False", "depth", depth);
```

```text
1 2 3 4 depth 3
0 1 2 3 4 5 9 depth 4
wrong: 0 of 300
True depth 18
```

````

`4 2 1 3` gives `1 2 3 4` with the splitting 3 levels deep, as by hand, and the list of 7 values gives `0 1 2 3 4 5 9` with 4 levels. Checked against sorting a Python list, for 300 random lists: **0 wrong**. For 100,000 random numbers the list is sorted and the splitting goes **18 levels** deep (17 rounds of merging, since the sizes go 100,000, 50,000, ... down to 1), and each level merges all the 100,000 nodes once: about `n log n` steps, no array, no value copied, and recursion only 18 deep.

## Reorder List: three small steps

[Reorder List](/practice/code/reorder-list/): turn `L0 -> L1 -> ... -> Ln` into `L0 -> Ln -> L1 -> Ln-1 -> L2 -> ...` by relinking.

### By hand

What do `1 -> 2 -> 3 -> 4 -> 5 -> 6` and `1 -> 2 -> 3 -> 4 -> 5` become?

<details>
<summary>Answer</summary>

**1 -> 6 -> 2 -> 5 -> 3 -> 4** and **1 -> 5 -> 2 -> 4 -> 3**: take from the front, then from the back, then from the front, and so on. With an odd number of nodes the middle one comes last.

</details>

### Step 1: put the nodes in an array

Read the nodes (not the values) into an array. Then link them in the new order from both ends with two indexes: take `nodes[j]` from the back and `nodes[i]` from the front in turn. The last node must end in `None`.

````carousel

```python
# Reorder List: L0 L1 ... Ln becomes L0 Ln L1 Ln-1 L2 ... Put the nodes
# in an array, then link them in the new order from both ends with two
# indexes. It is easy to see, and it needs an array of n nodes.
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
def reorder_array(head):
    if head is None:
        return head
    nodes = []
    node = head
    while node is not None:
        nodes.append(node)
        node = node.next
    i = 0
    j = len(nodes) - 1
    tail = nodes[0]
    while i < j:
        i += 1
        tail.next = nodes[j]
        tail = tail.next
        if i < j:
            tail.next = nodes[i]
            tail = tail.next
        j -= 1
    tail.next = None
    return head


def expected(values):
    out = []
    i = 0
    j = len(values) - 1
    while i <= j:
        out.append(values[i])
        if i != j:
            out.append(values[j])
        i += 1
        j -= 1
    return out


for size in [1, 2, 3, 4, 5, 6]:
    values = list(range(1, size + 1))
    print(*to_values(reorder_array(from_values(values))))
wrong = 0
count = 0
for values in lists(300, 12):
    count += 1
    if to_values(reorder_array(from_values(values))) != expected(values):
        wrong += 1
print("wrong:", wrong, "of", count)
```

```text
1
1 2
1 3 2
1 4 2 3
1 5 2 4 3
1 6 2 5 3 4
wrong: 0 of 300
```

<!-- slide -->

```javascript
// Reorder List: L0 L1 ... Ln becomes L0 Ln L1 Ln-1 L2 ... Put the nodes
// in an array, then link them in the new order from both ends with two
// indexes. It is easy to see, and it needs an array of n nodes.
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
function reorderArray(head) {
  if (head === null) return head;
  const nodes = [];
  for (let node = head; node !== null; node = node.next) nodes.push(node);
  let i = 0;
  let j = nodes.length - 1;
  let tail = nodes[0];
  while (i < j) {
    i += 1;
    tail.next = nodes[j];
    tail = tail.next;
    if (i < j) {
      tail.next = nodes[i];
      tail = tail.next;
    }
    j -= 1;
  }
  tail.next = null;
  return head;
}

function expected(values) {
  const out = [];
  let i = 0;
  let j = values.length - 1;
  while (i <= j) {
    out.push(values[i]);
    if (i !== j) out.push(values[j]);
    i += 1;
    j -= 1;
  }
  return out;
}

for (const size of [1, 2, 3, 4, 5, 6]) {
  const values = Array.from({ length: size }, (_, k) => k + 1);
  console.log(...toValues(reorderArray(fromValues(values))));
}
let wrong = 0;
let count = 0;
for (const values of lists(300, 12)) {
  count += 1;
  const got = toValues(reorderArray(fromValues(values))).join();
  if (got !== expected(values).join()) wrong++;
}
console.log("wrong:", wrong, "of", count);
```

```text
1
1 2
1 3 2
1 4 2 3
1 5 2 4 3
1 6 2 5 3 4
wrong: 0 of 300
```

````

The lists of 1 to 6 nodes give `1`, `1 2`, `1 3 2`, `1 4 2 3`, `1 5 2 4 3` and `1 6 2 5 3 4`, and 300 random lists agree with the order built from the values: **0 wrong**. It is easy to follow and O(n) in time, but it holds an array of `n` nodes.

### Step 2: the halves, with no array

The back of the list is read backwards, and a singly linked list cannot be read backwards, but it can be **reversed**, which is a step you know from the last lecture. (1) Find the end of the first half with a slow and a fast pointer: the loop stops when `fast.next` or `fast.next.next` is `None`, so with an odd number of nodes the middle node is in the first half. Cut the list after it (`slow.next = None`). (2) Reverse the second half with three variables. (3) Weave: link a node of the front half to a node of the reversed back half, and that node to the next node of the front half, until the back half is used up. Save both next pointers before you change either link, or the rest of a half is lost.

````carousel

```python
# Reorder List with no array. (1) Find the middle with slow and fast
# pointers and cut the list there. (2) Reverse the second half. (3) Weave:
# take one node from the front half, one from the reversed back half,
# until the back half is used up. Only a few pointers are kept.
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
def reorder(head):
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
    return head


def expected(values):
    out = []
    i = 0
    j = len(values) - 1
    while i <= j:
        out.append(values[i])
        if i != j:
            out.append(values[j])
        i += 1
        j -= 1
    return out


for size in [1, 2, 3, 4, 5, 6]:
    values = list(range(1, size + 1))
    print(*to_values(reorder(from_values(values))))
wrong = 0
count = 0
for values in lists(300, 12):
    count += 1
    if to_values(reorder(from_values(values))) != expected(values):
        wrong += 1
print("wrong:", wrong, "of", count)
big = list(range(100000))
print(to_values(reorder(from_values(big))) == expected(big))
```

```text
1
1 2
1 3 2
1 4 2 3
1 5 2 4 3
1 6 2 5 3 4
wrong: 0 of 300
True
```

<!-- slide -->

```javascript
// Reorder List with no array. (1) Find the middle with slow and fast
// pointers and cut the list there. (2) Reverse the second half. (3) Weave:
// take one node from the front half, one from the reversed back half,
// until the back half is used up. Only a few pointers are kept.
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
function reorder(head) {
  if (head === null || head.next === null) return head;
  let slow = head;
  let fast = head;
  while (fast.next !== null && fast.next.next !== null) {
    slow = slow.next;
    fast = fast.next.next;
  }
  let back = slow.next;
  slow.next = null;
  let prev = null;
  while (back !== null) {
    const after = back.next;
    back.next = prev;
    prev = back;
    back = after;
  }
  let front = head;
  back = prev;
  while (back !== null) {
    const frontNext = front.next;
    const backNext = back.next;
    front.next = back;
    back.next = frontNext;
    front = frontNext;
    back = backNext;
  }
  return head;
}

function expected(values) {
  const out = [];
  let i = 0;
  let j = values.length - 1;
  while (i <= j) {
    out.push(values[i]);
    if (i !== j) out.push(values[j]);
    i += 1;
    j -= 1;
  }
  return out;
}

for (const size of [1, 2, 3, 4, 5, 6]) {
  const values = Array.from({ length: size }, (_, k) => k + 1);
  console.log(...toValues(reorder(fromValues(values))));
}
let wrong = 0;
let count = 0;
for (const values of lists(300, 12)) {
  count += 1;
  const got = toValues(reorder(fromValues(values))).join();
  if (got !== expected(values).join()) wrong++;
}
console.log("wrong:", wrong, "of", count);
const big = Array.from({ length: 100000 }, (_, k) => k);
const out = toValues(reorder(fromValues(big)));
const ok = out.join() === expected(big).join();
console.log(ok ? "True" : "False");
```

```text
1
1 2
1 3 2
1 4 2 3
1 5 2 4 3
1 6 2 5 3 4
wrong: 0 of 300
True
```

````

The same six lists give the same six results, the 300 random lists give **0 wrong**, and a list of 100,000 nodes is reordered correctly with **a few pointers and no array**. The same first two steps (the middle, and the reversed second half) are the start of Palindrome List in the next lecture: compare the front half with the reversed back half.

## What you already know

Two of the day's problems are on the site already:

- **List Cycle:** the two pointers of this lecture, returning the node where the cycle begins. [Solve it](/practice/code/linked-list-cycle-start/).
- **Merge Two Sorted Lists:** the dummy node and the tail of this lecture. [Solve it](/practice/code/merge-two-sorted-lists/).

## The day's problems

- **Remove Loop from Linked List:** find the start, walk round the cycle to the last node, cut one link; new today. [Solve it](/practice/code/remove-loop-from-linked-list/).
- **Reorder List:** the middle, a reversed half and a weave; new today. [Solve it](/practice/code/reorder-list/).
- **Sort List:** merge sort on the nodes, stable; new today. [Solve it](/practice/code/sort-list/).
- The two on the site already, above.

## Which tool?

| The problem says | Use | It costs |
|---|---|---|
| does a list loop back on itself | a slow and a fast pointer | O(n) time, O(1) memory |
| where does the loop begin | meet, then walk from the head and the meeting node | the same |
| remove the loop | the start, then the node before the start in the cycle | the same |
| join two sorted lists | a dummy node, a tail, take the smaller | one comparison per node |
| sort a list | cut at the middle, sort the halves, merge | O(n log n), O(log n) calls |
| front, back, front, back | the middle, reverse the second half, weave | O(n), O(1) memory |
| a list that must keep its nodes | change `next`, never `val` | no copying |

## A recipe

1. **Draw the list** for the shortest cases: no node, one node, two nodes, a node that points at itself, a cycle that starts at the head.
2. **Say which node you need:** the meeting node, the start of the cycle, the last node of the cycle, the node before the middle.
3. **Use a dummy node and a tail** to build a list by linking nodes on.
4. **Cut before you recurse:** keep the node before the middle and set its `next` to `None`.
5. **Save the next pointers before you change a link** when two lists are woven.
6. **Check against the same operation on a Python list,** for every small size, and add the lists that are one node long.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| The loop of the two pointers | `while fast is not None and fast.next is not None` | `fast.next.next` first: an error on `None` |
| The meeting node | walk from the head and from the meeting node, one node each | treating the meeting node as the start of the cycle |
| Cutting the loop | set `next` of the node whose `next` is the start | cutting at the meeting node: nodes are lost |
| A node that points at itself | it is its own start and its own last node | a special case that forgets it |
| Merging | `second.value < first.value` to take the second | `<=`: the merge is no longer stable |
| One list is used up | link the other on whole | copying its nodes one by one |
| Merge sort of a list | cut with `before.next = None` | no cut: the first half still reaches the second |
| Two halves woven | save both `next` pointers first | `front.next = back` first: the rest of the front half is lost |
| Sorting by writing values back | relink the nodes | moving values: other references see new values |
| Many nodes | loops, or recursion `log n` deep | a recursion of depth `n` |

## Cheat sheet

| When you see | Think |
|---|---|
| "is there a cycle" | slow and fast pointers meet |
| "where does the cycle begin" | meet, then head and meeting node, one step each |
| "remove the loop" | find the start, then the node before the start, `next = None` |
| "merge two sorted lists" | dummy node, tail, take the smaller, link the rest on |
| "sort a linked list" | merge sort: middle, cut, sort, merge |
| "front, back, front, back" | middle, reverse second half, weave |
| "stable" | take the first list's node on equal values |

```mermaid
flowchart TD
  Q["A list problem:<br>cycle, merge, sort<br>or reorder"] --> W{"What is it<br>about?"}
  W -->|"a loop"| C["Slow and fast pointers<br>meet, then walk from the head"]
  W -->|"two lists into one"| M["Dummy node and tail<br>take the smaller"]
  W -->|"a whole list in order"| S["Cut at the middle,<br>sort halves, merge"]
  W -->|"front and back"| R["Middle, reverse the half,<br>weave"]
  C --> X["Cut the link of the<br>last node of the cycle"]
  S --> M
  X --> E["Check one node, two nodes,<br>a node that points at itself"]
  M --> E
  R --> E
```

## Real-world examples

- **Finding a bug in a list or a graph of references.** A program that follows pointers can loop forever if the data has a cycle; two pointers at different speeds find it using almost no memory. Garbage collectors and linters meet this problem often.
- **Merging sorted logs.** Several servers write log files that are each sorted by time. Merging two at a time, taking the earlier line, is the merge of this lecture, and it never needs the whole file in memory.
- **External sorting.** A database sorts a table that does not fit in memory by sorting pieces and merging them, which is merge sort; for a linked structure the merge needs no extra space.
- **Stable sorts in software.** Sorting a list of people by city after sorting them by name keeps the names in order within a city only if the second sort is stable, and merge sort is.
- **Playlists and queues.** Interleaving the first and the last items of a list, a playlist that alternates the oldest and the newest, is Reorder List.

## Practice

### 1. The meeting by hand

Where do the slow and the fast pointer stand after each round on `1 -> 2 -> 3 -> 4 -> 5 -> 6`, where the 6 points back at the 3?

<details>
<summary>Answer</summary>

Start: both on 1. Round 1: slow 2, fast 3. Round 2: slow 3, fast 5. Round 3: slow 4, fast 3 (the fast pointer went 5, 6, then back to 3). Round 4: slow 5, fast 5 (it went 3, 4, 5). They meet on **5** after 4 rounds.

</details>

### 2. The walk to the start

From the meeting node 5, and from the head 1, both move one node at a time. How many moves until they are on the same node, and which node is it?

<details>
<summary>Answer</summary>

Move 1: one pointer is on 2, the other on 6 (the 5 goes to the 6). Move 2: one is on 3, the other on 3 (the 6 points back at the 3). **2 moves**, and the node is **3**, the start of the cycle. Here `a = 2` nodes come before the cycle.

</details>

### 3. Merge by hand

Merge `1 -> 3 -> 5` and `2 -> 3 -> 4`. Which of the two 3s comes first, and how many comparisons are made?

<details>
<summary>Answer</summary>

The 3 from the **first** list comes first (the merge is stable). Comparisons: 1 and 2 (take 1), 3 and 2 (take 2), 3 and 3 (take the first list's 3), 5 and 3 (take the second list's 3), 5 and 4 (take 4). The second list is used up, and the 5 is linked on without a comparison: **5 comparisons**, and the list is **1 -> 2 -> 3 -> 3 -> 4 -> 5**.

</details>

### 4. Why a dummy node

Why does the merge start the answer with a dummy node?

<details>
<summary>Answer</summary>

Without it the first node of the answer would need its own code: before the first node is chosen there is no `tail` to link it after. With the dummy node the first link is the same as every other one, and `dummy.next` is the answer.

</details>

### 5. The depth of the splitting

How many levels deep does merge sort split a list of 8 nodes, counting the level of single nodes?

<details>
<summary>Answer</summary>

8, then 4, then 2, then 1: **4 levels** (3 rounds of merging). For 100,000 nodes the sizes go 100,000, 50,000, 25,000, 12,500, 6,250, 3,125, 1,563, 782, 391, 196, 98, 49, 25, 13, 7, 4, 2, 1: 18 levels and 17 rounds of merging.

</details>

### 6. Reorder by hand

What does `1 -> 2 -> 3 -> 4 -> 5 -> 6` look like after the middle is found and cut, and after the second half is reversed?

<details>
<summary>Answer</summary>

The loop stops with the slow pointer on 3 (`fast.next` is the 6 and `fast.next.next` is `None`): the first half is **1 -> 2 -> 3**, and the second half **4 -> 5 -> 6** reversed is **6 -> 5 -> 4**. The weave takes 1, 6, 2, 5, 3, 4.

</details>

### 7. The cost

For a list of 100,000 nodes, how many nodes does the array version of Reorder List hold in its array, and how many pointers does the other version keep?

<details>
<summary>Answer</summary>

The array version holds **100,000** nodes in an array. The version with halves keeps about **a handful of pointers**: `slow`, `fast`, and `prev`, `back`, `front` and the two saved next pointers. Both take O(n) time.

</details>

### 8. Find the bug

A solution of Reorder List forgets `slow.next = None`. What does `1 -> 2 -> 3 -> 4` become?

<details>
<summary>Answer</summary>

The first half `1 -> 2` is still linked to the node 3, which is the end of the reversed second half. The weave gives `1 -> 4 -> 2 -> 3`, and the last node, 3, ends up pointing at **itself**: the list has a cycle, and a loop that reads it never ends. Cut the first half before you reverse the second.

</details>

## Project: a list lab

1. Write the cycle check three ways (a set of nodes, the two pointers, and marking visited nodes by adding an attribute) and say what each costs for 5 and for 100,000 nodes.
2. Write List Cycle and Remove Loop, and test them on every list of up to 30 nodes and every place the last node can point back at.
3. Count the rounds before the two pointers meet for cycles of different lengths, and check that it is never more than `a + c` rounds (the nodes before the cycle plus its length).
4. Write the merge of two sorted lists, and add the merge of three lists by merging the first two and then the result with the third. Compare with Merge K Sorted Lists (lecture 55).
5. Write Sort List, and check that it is stable: give nodes the same value and see that they stay in order.
6. A challenge: sort a list **bottom-up**, with no recursion: merge runs of 1, then runs of 2, then 4, and so on.
7. A challenge: write Reorder List with a stack of the second half instead of reversing it, and say what it costs.
8. A challenge: find the **length** of a cycle (not its start) with the two pointers, and then find the start with two pointers that start `c` nodes apart.

## Interview questions

> [!interview] "Does a linked list have a cycle?"
> Keep two pointers at the head. Move one by one node and the other by two while the fast one and its next exist. If they ever meet there is a cycle; if the fast one reaches the end there is none. O(n) time, O(1) memory. A set of the nodes seen also works, with O(n) memory.

> [!interview] "Where does the cycle begin?"
> Find the meeting node as above, then start a second pointer at the head and move both one node at a time; they meet at the start of the cycle. The nodes before the cycle plus the steps into it are a whole number of laps, so the meeting node is as far from the start (going round) as the head is.

> [!interview] "Remove the loop from a linked list."
> Find the start of the cycle, then walk round the cycle from the start until the node whose next is the start, and set its next to None. Every node stays. A node that points at itself is its own start and last node.

> [!interview] "Merge two sorted linked lists."
> Use a dummy node and a tail. Each round link the smaller of the two front nodes after the tail and move that list on; take the node from the first list on equal values for a stable merge. When one list is used up, link the other on whole. O(n + m) time, O(1) memory, no new node.

> [!interview] "Sort a linked list in O(n log n) time."
> Merge sort: if there are no nodes or one node it is sorted. Otherwise find the middle with a slow and a fast pointer, cut the list there, sort each half, and merge them. It needs only O(log n) memory for the recursion, no extra array, and it is stable.

> [!interview] "Reorder a list as first, last, second, second to last, and so on."
> Find the middle and cut the list there, reverse the second half, then weave the two halves one node at a time, saving the next pointers before the links change. O(n) time, O(1) memory.

## Quiz

1. When do the slow and the fast pointer meet?
   - A) Always, in any list
   - B) Only if the list has a cycle
   - C) Only if the list has an even number of nodes
   - D) Only at the head
2. What is the meeting node of the two pointers?
   - A) Always the start of the cycle
   - B) Some node inside the cycle, not always its start
   - C) The head
   - D) The last node of the list
3. After the pointers meet, how is the start of the cycle found?
   - A) One pointer goes back to the head, and both move one node at a time until they meet
   - B) The fast pointer moves three nodes at a time
   - C) The list is reversed
   - D) The nodes are counted
4. To remove the loop, which link is changed?
   - A) The `next` of the head
   - B) The `next` of the last node of the cycle, which points at the start
   - C) The `next` of the meeting node
   - D) The `next` of the start of the cycle
5. Why does the merge start with a dummy node?
   - A) To store the answer's length
   - B) So that the first node of the answer is linked like every other one
   - C) To count the comparisons
   - D) It is not needed
6. In the merge, which node goes first when the two front values are equal?
   - A) The one from the second list, for a stable merge
   - B) The one from the first list, for a stable merge
   - C) Either, it makes no difference
   - D) Neither: equal values are removed
7. In merge sort of a list, why is `before.next = None` needed?
   - A) To find the middle
   - B) To cut the list, or the first half still reaches the second one and the recursion never ends
   - C) To count the nodes
   - D) It is not needed
8. In Reorder List, which of these is done in the right order?
   - A) Weave, reverse the second half, find the middle
   - B) Find the middle and cut, reverse the second half, weave
   - C) Reverse the whole list, then weave
   - D) Sort the list, then weave

<details>
<summary>Show Answer Key</summary>

1. **B**: if there is no cycle the fast pointer reaches the end instead.
2. **B**: they meet somewhere inside the cycle, and the start is found by the walk from the head.
3. **A**: the nodes before the cycle plus the steps into it are a whole number of laps.
4. **B**: the last node of the cycle is the one whose `next` is the start.
5. **B**: with the dummy node the first link is the same as every other one.
6. **B**: the first list's node was earlier, so taking it first keeps the equal values in their order.
7. **B**: without the cut the two halves are still one list.
8. **B**: the halves must be cut before the second is reversed, and woven last.

</details>

For more practice, take the full quiz set [Linked List 2: cycles, merging, sorting and reordering](/practice/quiz/linked-list-2-cycles-merging-sorting-and-reordering/) (16 questions).

## Glossary

- **Cycle:** a list in which some node's `next` points at an earlier node (or itself), so that following `next` never ends.
- **Tortoise and hare:** another name for the slow and the fast pointer that meet inside a cycle (Floyd's algorithm).
- **Meeting node:** the node where the two pointers are on the same node; it is inside the cycle, not always at its start.
- **Start of the cycle:** the first node of the cycle that you meet when you walk from the head.
- **Dummy node:** a node placed in front of an answer or the head so that the first node is linked like every other one.
- **Tail:** the last node of the list that is being built, to which the next node is linked.
- **Stable:** a sort or a merge that keeps equal values in the order they had.
- **Merge sort:** sorting by cutting a list in two, sorting each half and merging.
- **Weave:** to link the nodes of two lists in turn, one from each.

## Practice problems for this lecture

The problem map sets 5 coding problems for this lecture's day. Three are new, and two are on the site already:

| Problem | Level | |
|---|---|---|
| Remove Loop from Linked List: find the start, cut one link | Intermediate | [Solve it now](/practice/code/remove-loop-from-linked-list/) |
| Reorder List: the middle, a reversed half, a weave | Intermediate | [Solve it now](/practice/code/reorder-list/) |
| Sort List: merge sort on the nodes, stable | Intermediate | [Solve it now](/practice/code/sort-list/) |
| List Cycle | Intermediate | [Solve it now](/practice/code/linked-list-cycle-start/) |
| Merge Two Sorted Lists | Beginner | [Solve it now](/practice/code/merge-two-sorted-lists/) |

The tests check the answers and that the nodes are the same objects, not the method. Write the slow way first and check the fast one against it on small lists. For a practice quiz, take [Linked List 2: cycles, merging, sorting and reordering](/practice/quiz/linked-list-2-cycles-merging-sorting-and-reordering/) (16 questions).

## Go deeper on the site

- [Linked List 1](../09-linked-list-1/README.md): the slow and fast pointers, the node before, flipping links
- [Linked List Basics](../../03-problem-solving-foundations-2/14-linked-list-basics/README.md): nodes, the dummy node and the three variables
- [Two Pointers](../04-two-pointers/README.md): two pointers that move at their own pace
- The [problem map](/practice/problem-map/#lecture-54): this lecture's place in the program

## Further reading & sources

- [Cycle detection](https://en.wikipedia.org/wiki/Cycle_detection) (Wikipedia) - Floyd's tortoise and hare: two pointers at different speeds, and the walk that finds where the cycle begins.
- [Merge sort](https://en.wikipedia.org/wiki/Merge_sort) (Wikipedia) - the divide and conquer sort, why it is stable, and why it needs only O(1) auxiliary space on linked lists.
- [Linked list](https://en.wikipedia.org/wiki/Linked_list) (Wikipedia) - the definition of a list of nodes with data and a link to the next node.

## Next
