# Heaps 1

<!-- hero: heap -->
**Track 06: Advanced DSA 3 · Lecture 68 of 182 · Day 71** · Prerequisites: [Queues](../01-queues/README.md) (lecture 60): items that wait for their turn; [Trees 1](../../05-advanced-dsa-2/14-trees-1/README.md) (lecture 58): a node, its parent and its two children

> [!sixty]
> 1. **A heap is a tree kept in a list, with the smallest value on top:** every value is no larger than its two children, and the children of place `i` are places `2i + 1` and `2i + 2`. Taking 2,000 numbers out in order costs 2,001,000 looks with an unsorted list, 3,023,092 moves with a sorted list and **19,090 swaps** with a heap.
> 2. **A push swaps up and a pop swaps down:** a new value goes at the end and is swapped with its parent while it is smaller; to pop, take the front, put the last value there and swap it with its smaller child while it is larger. A swap path is never longer than the height of the tree: at most **16 swaps** for 100,000 values.
> 3. **A whole list becomes a heap in one pass:** swap down the parents, last first. For 100,000 numbers in the worst order this takes **99,990 swaps**, and pushing them one by one takes 1,468,946.
> 4. **"Take the smallest (or the largest) again and again" means a heap:** 50,000 bags of chocolates eaten for 50,000 minutes take 2,500,000,000 looks the slow way, and **at most 800,000 swaps** with a heap. Python's `heapq` is a min-heap, so a max-heap holds the negatives.
> 5. **The best `b` of a stream is a heap of `b`:** the 10 closest of 100,000 points need only **95 points** to ever enter the heap, and the other 99,905 are passed over with one comparison each.

## Roadmap

The last lectures kept things in the order they arrived: a stack, a queue, a deque. A **heap** keeps them in the order of their **priority** instead, and only as far as one question needs: **what is the smallest (or the largest) right now?** It answers that in one look, and it takes a value in or out in about `log n` swaps. This is the tool behind "take the next most important", from the smallest ropes to the closest points. Each problem is taught the way the last lectures were: **by hand**, then **the slow way** with its cost counted, then **one change at a time**, each version checked against the one before.

The map lists eight problems for this day. This lecture teaches three of them in full. Two are new on the site: [Magician and Chocolates](/practice/code/magician-and-chocolates/) and [Connect ropes](/practice/code/connect-ropes/). The third, [B Closest Points to Origin](/practice/code/b-closest-points-to-origin/), has been on the site since [Sorting 2](../../04-advanced-dsa-1/13-sorting-2/README.md), where it was answered by sorting everything: here it is answered with a heap, and the same tests accept both. The map gives a one-line description of each and not its statement, so the statements on the site are our own. The other five problems are listed in the table at the end, and *merging K sorted lists* is the first problem of [Heaps 2](../10-heaps-2/README.md).

After this lecture you will be able to:

- say what a heap is, find the parent and the children of a place by arithmetic, and say why the smallest value is always at the front
- push to and pop from a heap by hand, with every swap, and say why neither takes more than `log n` swaps
- build a heap from a whole list in one pass, and say why that is cheaper than pushing one by one
- use `heapq` in Python for a min-heap and a max-heap (with negatives), and write a small heap class in JavaScript
- recognise the three jobs of a heap: the largest again and again, the smallest again and again, and the best `b` of a stream

> [!key] A **heap** is a binary tree stored in a list in which every value is **no larger than its children** (a min-heap), so the **smallest value is at the front**. A **push** puts the value at the end and **swaps it up** past every larger parent; a **pop** takes the front, moves the last value to the front and **swaps it down** past every smaller child. Both take at most the height of the tree, about `log2(n)`, swaps. Build a heap from a whole list by swapping down the parents from the last to the first (`O(n)`). To get the **largest** first, store the negatives (Python) or reverse the comparison (JavaScript). The **best `b` of a stream** is a heap of size `b` whose top is the worst of the best: a new value either beats the top and takes its place or is passed over. Check an empty heap, one value, equal values, and a heap run against `sorted`.

## A puzzle: the smallest, again and again

You have the pile `5 3 8 1 2`. You take the **smallest** value out. Then a new value **0** joins the pile, and you take the smallest out again. Then you take the smallest two more times.

Which four values do you take?

<details>
<summary>Answer</summary>

**1, 0, 2, 3.** The first smallest is 1. After 0 joins, the pile is `5 3 8 2 0`, and the smallest is 0. Then 2, then 3. Each time, the smallest had to be found again after the pile **changed**. Looking at every value of the pile each time costs one look per value. This lecture keeps the pile in a shape where the smallest is **always in the same place**, and where adding a value or taking the smallest out costs only **a few swaps**.

</details>

## The heap

A pile where you often **add a value** and **take the smallest out** is called a **priority queue**. The queue of the last lecture serves the one that has waited longest; a priority queue serves the one that matters most. A **heap** is the usual way to make one.

### By hand

A heap in a list is `1 2 8 5 3`. Draw it as a tree: place 0 is the top, and the children of place `i` are places `2i + 1` and `2i + 2`. Then **push 0**: put it at the end, and swap it with its parent for as long as it is smaller. What is the list afterwards?

<details>
<summary>Answer</summary>

The tree has 1 on top, children 2 and 8, and 2 has the children 5 and 3. The 0 goes at place 5, and its parent is place `(5 - 1) // 2 = 2`, which holds 8. Since 0 < 8, swap: the list is `1 2 0 5 3 8`. The parent of place 2 is place 0, which holds 1. Since 0 < 1, swap again: **`0 2 1 5 3 8`**. The 0 is on top, and it took two swaps.

</details>

### Step 1: a list, and look at everything

The simplest pile is a list. Taking the smallest means looking at **every** value to find it. `looks` counts them.

````carousel

```python
def take_smallest(items):
    # look at every item to find the smallest, then take it out
    best = 0
    for i in range(len(items)):
        if items[i] < items[best]:
            best = i
    return items.pop(best), len(items) + 1


pile = [5, 3, 8, 1, 2]
order, looks = [], 0
while pile:
    value, seen = take_smallest(pile)
    order.append(value)
    looks += seen
print(*order)
print("looks:", looks)

x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


pile = [rnd(1000000) for _ in range(2000)]
looks = 0
while pile:
    looks += take_smallest(pile)[1]
print("2000 numbers, all taken out:", looks, "looks")
print("100000 numbers would need:", 100000 * 100001 // 2, "looks")
```

```text
1 2 3 5 8
looks: 15
2000 numbers, all taken out: 2001000 looks
100000 numbers would need: 5000050000 looks
```

<!-- slide -->

```javascript
function takeSmallest(items) {
  // look at every item to find the smallest, then take it out
  let best = 0;
  for (let i = 0; i < items.length; i++) {
    if (items[i] < items[best]) best = i;
  }
  const seen = items.length;
  return [items.splice(best, 1)[0], seen];
}

let pile = [5, 3, 8, 1, 2];
const order = [];
let looks = 0;
while (pile.length) {
  const [value, seen] = takeSmallest(pile);
  order.push(value);
  looks += seen;
}
console.log(order.join(" "));
console.log("looks:", looks);

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

pile = Array.from({ length: 2000 }, () => rnd(1000000));
looks = 0;
while (pile.length) looks += takeSmallest(pile)[1];
console.log("2000 numbers, all taken out:", looks, "looks");
console.log("100000 numbers would need:", (100000 * 100001) / 2, "looks");
```

```text
1 2 3 5 8
looks: 15
2000 numbers, all taken out: 2001000 looks
100000 numbers would need: 5000050000 looks
```

````

The cost grows with the **square**: taking out `n` values costs `n + (n - 1) + ... + 1` looks. For 100,000 numbers that is more than five billion.

### Step 2: keep the list sorted

Look at the cost the other way round. If the list is **sorted**, the smallest is the first value, and finding it costs nothing. The price moves to **adding**: a new value must be put in its place, and every value after it **shifts**. `moves` counts the shifts, for adding and for taking the first value out.

````carousel

```python
from bisect import bisect_right


def drain_sorted(numbers):
    pile, order, moves = [], [], 0
    for v in numbers:
        i = bisect_right(pile, v)
        # every item after the new one's place shifts one place along
        moves += len(pile) - i
        pile.insert(i, v)
    while pile:
        # taking the first item shifts every other item one place back
        moves += len(pile) - 1
        order.append(pile.pop(0))
    return order, moves


order, moves = drain_sorted([5, 3, 8, 1, 2])
print(*order)
print("moves:", moves)

x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


numbers = [rnd(1000000) for _ in range(2000)]
order, moves = drain_sorted(numbers)
print("2000 numbers, all taken out:", moves, "moves")
print("in order:", order == sorted(numbers))
```

```text
1 2 3 5 8
moves: 17
2000 numbers, all taken out: 3023092 moves
in order: True
```

<!-- slide -->

```javascript
function bisectRight(a, v) {
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (v < a[mid]) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

function drainSorted(numbers) {
  const pile = [];
  const order = [];
  let moves = 0;
  for (const v of numbers) {
    const i = bisectRight(pile, v);
    // every item after the new one's place shifts one place along
    moves += pile.length - i;
    pile.splice(i, 0, v);
  }
  while (pile.length) {
    // taking the first item shifts every other item one place back
    moves += pile.length - 1;
    order.push(pile.shift());
  }
  return [order, moves];
}

let [order, moves] = drainSorted([5, 3, 8, 1, 2]);
console.log(order.join(" "));
console.log("moves:", moves);

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

const numbers = Array.from({ length: 2000 }, () => rnd(1000000));
[order, moves] = drainSorted(numbers);
console.log("2000 numbers, all taken out:", moves, "moves");
const want = [...numbers].sort((p, q) => p - q);
console.log("in order:", order.join() === want.join() ? "True" : "False");
```

```text
1 2 3 5 8
moves: 17
2000 numbers, all taken out: 3023092 moves
in order: True
```

````

The sorted list is no better: its 3,023,092 moves are about as many as the 2,001,000 looks. It keeps **everything** in order, and we only need the **smallest**. That is more than the question needs, and it is what costs.

### Step 3: a tree in a list

Keep only as much order as the question needs. A **min-heap** is a binary tree with **one rule**: every value is **no larger than its two children**. Then the smallest value is the one on top, because any value you start from, going up through its parents, only gets smaller. Nothing is said about the order of the two children of a value: they can be either way round.

The tree is **complete**: every level is full, except perhaps the last, which is filled from the left. That means it fits in a list with no gaps, level by level, and the tree's shape is just arithmetic on the place `i`:

- the **parent** of place `i` is place `(i - 1) // 2`
- the **children** of place `i` are places `2i + 1` and `2i + 2`

To **push** a value: put it at the **end** of the list (the first free place of the bottom level), then, while it is smaller than its parent, **swap** it with its parent. Only the values on the path from the new place to the top can be out of order, so the swaps are at most the **height** of the tree.

To **pop** the smallest: it is the front. Take it out, move the **last** value of the list to the front (the tree stays complete), and while that value is larger than one of its children, **swap** it with the **smaller** child. Again only one path is touched.

A complete tree of `n` values has about `log2(n)` levels (17 levels for 100,000 values), so a swap path has at most 16 swaps.

<!-- play: heap-sift -->
````carousel

```python
class MinHeap:
    def __init__(self):
        self.a = []  # the tree, level by level: the children of i are
        self.swaps = 0  # 2*i + 1 and 2*i + 2, and its parent is (i-1)//2

    def push(self, v):
        a = self.a
        a.append(v)
        i = len(a) - 1
        while i > 0:
            p = (i - 1) // 2
            if a[p] <= a[i]:
                break
            a[p], a[i] = a[i], a[p]
            self.swaps += 1
            i = p

    def pop(self):
        a = self.a
        top = a[0]
        last = a.pop()
        if a:
            a[0] = last
            i = 0
            while True:
                m, l = i, 2 * i + 1
                if l < len(a) and a[l] < a[m]:
                    m = l
                if l + 1 < len(a) and a[l + 1] < a[m]:
                    m = l + 1
                if m == i:
                    break
                a[i], a[m] = a[m], a[i]
                self.swaps += 1
                i = m
        return top


h = MinHeap()
for v in [5, 3, 8, 1, 2]:
    h.push(v)
    print("push", v, "->", *h.a)
order = []
while h.a:
    order.append(h.pop())
print("popped:", *order, "after", h.swaps, "swaps")

x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = 0
for _ in range(300):
    numbers = [rnd(20) for _ in range(rnd(15))]
    h = MinHeap()
    for v in numbers:
        h.push(v)
    if [h.pop() for _ in numbers] != sorted(numbers):
        wrong += 1
print("300 random lists against sorted:", wrong, "wrong")

numbers = [rnd(1000000) for _ in range(2000)]
h = MinHeap()
for v in numbers:
    h.push(v)
order = [h.pop() for _ in numbers]
print("2000 numbers, all taken out:", h.swaps, "swaps")
print("in order:", order == sorted(numbers))
```

```text
push 5 -> 5
push 3 -> 3 5
push 8 -> 3 5 8
push 1 -> 1 3 8 5
push 2 -> 1 2 8 5 3
popped: 1 2 3 5 8 after 7 swaps
300 random lists against sorted: 0 wrong
2000 numbers, all taken out: 19090 swaps
in order: True
```

<!-- slide -->

```javascript
class MinHeap {
  constructor() {
    // the tree, level by level: the children of i are 2i+1 and 2i+2,
    // and its parent is (i-1) >> 1
    this.a = [];
    this.swaps = 0;
  }

  push(v) {
    const a = this.a;
    a.push(v);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p] <= a[i]) break;
      [a[p], a[i]] = [a[i], a[p]];
      this.swaps++;
      i = p;
    }
  }

  pop() {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        let m = i;
        const l = 2 * i + 1;
        if (l < a.length && a[l] < a[m]) m = l;
        if (l + 1 < a.length && a[l + 1] < a[m]) m = l + 1;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        this.swaps++;
        i = m;
      }
    }
    return top;
  }
}

let h = new MinHeap();
for (const v of [5, 3, 8, 1, 2]) {
  h.push(v);
  console.log("push", v, "->", h.a.join(" "));
}
let order = [];
while (h.a.length) order.push(h.pop());
console.log("popped:", order.join(" "), "after", h.swaps, "swaps");

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

const sortedCopy = (a) => [...a].sort((p, q) => p - q);
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const numbers = Array.from({ length: rnd(15) }, () => rnd(20));
  h = new MinHeap();
  for (const v of numbers) h.push(v);
  const got = numbers.map(() => h.pop());
  if (got.join() !== sortedCopy(numbers).join()) wrong++;
}
console.log("300 random lists against sorted:", wrong, "wrong");

const numbers = Array.from({ length: 2000 }, () => rnd(1000000));
h = new MinHeap();
for (const v of numbers) h.push(v);
order = numbers.map(() => h.pop());
console.log("2000 numbers, all taken out:", h.swaps, "swaps");
console.log("in order:",
  order.join() === sortedCopy(numbers).join() ? "True" : "False");
```

```text
push 5 -> 5
push 3 -> 3 5
push 8 -> 3 5 8
push 1 -> 1 3 8 5
push 2 -> 1 2 8 5 3
popped: 1 2 3 5 8 after 7 swaps
300 random lists against sorted: 0 wrong
2000 numbers, all taken out: 19090 swaps
in order: True
```

````

2,000 numbers all taken out cost **19,090 swaps**, against 2,001,000 looks and 3,023,092 moves. The result was checked against `sorted` on 300 random lists: 0 wrong.

### Step 4: build a heap from a whole list

If the numbers are all there at the start, pushing them one by one is not the cheapest way. Look at a list as a tree: the values in its **second half are leaves**, and a leaf is already a heap. Walk the **parents from the last to the first**, and **swap each one down** until it is no larger than its children. Each parent is swapped down into two subtrees that are already heaps, so when the walk has reached the top, the whole list is a heap. This is **heapify**, and it takes `O(n)` swaps: most values are near the bottom, where a swap down is short.

````carousel

```python
def sift_down(a, i):
    swaps = 0
    while True:
        m, l = i, 2 * i + 1
        if l < len(a) and a[l] < a[m]:
            m = l
        if l + 1 < len(a) and a[l + 1] < a[m]:
            m = l + 1
        if m == i:
            return swaps
        a[i], a[m] = a[m], a[i]
        swaps += 1
        i = m


def heapify(a):
    swaps = 0
    # the second half of the list are leaves: start at the last parent
    for i in range(len(a) // 2 - 1, -1, -1):
        swaps += sift_down(a, i)
    return swaps


def by_pushes(numbers):
    a, swaps = [], 0
    for v in numbers:
        a.append(v)
        i = len(a) - 1
        while i > 0 and a[(i - 1) // 2] > a[i]:
            p = (i - 1) // 2
            a[p], a[i] = a[i], a[p]
            swaps += 1
            i = p
    return swaps


def is_heap(a):
    return all(a[(i - 1) // 2] <= a[i] for i in range(1, len(a)))


a = [5, 3, 8, 1, 2, 9, 4]
swaps = heapify(a)
print("heapify:", *a, "after", swaps, "swaps")

x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


n = 100000
shuffled = [rnd(1000000) for _ in range(n)]
downhill = list(range(n, 0, -1))
for name, numbers in [("shuffled", shuffled), ("going down", downhill)]:
    pushes = by_pushes(numbers)
    a = list(numbers)
    swaps = heapify(a)
    print(name, "- pushes:", pushes, "swaps, heapify:", swaps, "swaps,",
          "valid:", is_heap(a))
```

```text
heapify: 1 2 4 3 5 9 8 after 4 swaps
shuffled - pushes: 128439 swaps, heapify: 74510 swaps, valid: True
going down - pushes: 1468946 swaps, heapify: 99990 swaps, valid: True
```

<!-- slide -->

```javascript
function siftDown(a, i) {
  let swaps = 0;
  for (;;) {
    let m = i;
    const l = 2 * i + 1;
    if (l < a.length && a[l] < a[m]) m = l;
    if (l + 1 < a.length && a[l + 1] < a[m]) m = l + 1;
    if (m === i) return swaps;
    [a[i], a[m]] = [a[m], a[i]];
    swaps++;
    i = m;
  }
}

function heapify(a) {
  let swaps = 0;
  // the second half of the list are leaves: start at the last parent
  for (let i = Math.floor(a.length / 2) - 1; i >= 0; i--) {
    swaps += siftDown(a, i);
  }
  return swaps;
}

function byPushes(numbers) {
  const a = [];
  let swaps = 0;
  for (const v of numbers) {
    a.push(v);
    let i = a.length - 1;
    while (i > 0 && a[(i - 1) >> 1] > a[i]) {
      const p = (i - 1) >> 1;
      [a[p], a[i]] = [a[i], a[p]];
      swaps++;
      i = p;
    }
  }
  return swaps;
}

function isHeap(a) {
  for (let i = 1; i < a.length; i++) {
    if (a[(i - 1) >> 1] > a[i]) return false;
  }
  return true;
}

let a = [5, 3, 8, 1, 2, 9, 4];
let swaps = heapify(a);
console.log("heapify:", a.join(" "), "after", swaps, "swaps");

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

const n = 100000;
const shuffled = Array.from({ length: n }, () => rnd(1000000));
const downhill = Array.from({ length: n }, (_, i) => n - i);
for (const [name, numbers] of [["shuffled", shuffled],
  ["going down", downhill]]) {
  const pushes = byPushes(numbers);
  a = [...numbers];
  swaps = heapify(a);
  console.log(name, "- pushes:", pushes, "swaps, heapify:", swaps,
    "swaps,", "valid:", isHeap(a) ? "True" : "False");
}
```

```text
heapify: 1 2 4 3 5 9 8 after 4 swaps
shuffled - pushes: 128439 swaps, heapify: 74510 swaps, valid: True
going down - pushes: 1468946 swaps, heapify: 99990 swaps, valid: True
```

````

For numbers in a random order, heapify takes about **58%** of the swaps of the pushes (74,510 against 128,439). For numbers that go **down** (the worst order for pushes, because every new value is the smallest so far and swaps all the way up) the pushes cost 1,468,946 swaps, and heapify costs **99,990**: less than one swap for each number.

### The heaps you have in a language

Python has the heap in its library, as a **min-heap** on a list: `heapq.heappush`, `heapq.heappop`, `heapq.heapify`, and `heapq.heapreplace` (pop and push in one sift). It has no max-heap: store the **negatives**, and negate on the way out. A heap of pairs compares the first item and then the second.

JavaScript has **no heap** in the language. The program below uses a small class that takes the test "does `p` go before `q`?", so one class is a min-heap or a max-heap. It is the class of step 3, with that one change.

````carousel

```python
import heapq

pile = [5, 3, 8, 1, 2]
heapq.heapify(pile)
heapq.heappush(pile, 0)
print("smallest:", pile[0], "of", len(pile))
print("popped:", heapq.heappop(pile), heapq.heappop(pile))

# a max-heap: store the negatives, and negate on the way out
top = []
for v in [5, 3, 8, 1, 2]:
    heapq.heappush(top, -v)
print("largest:", -top[0])
print("popped:", -heapq.heappop(top), -heapq.heappop(top))

# pairs are compared by the first item, then by the second
jobs = []
heapq.heappush(jobs, (2, "write"))
heapq.heappush(jobs, (1, "read"))
heapq.heappush(jobs, (2, "email"))
order = [heapq.heappop(jobs) for _ in range(3)]
print("jobs:", ", ".join(f"{p} {name}" for p, name in order))

# take the smallest out and put a new value in, with one sift
w = [4, 7, 5, 9]
heapq.heapify(w)
print("replaced:", heapq.heapreplace(w, 6), "now smallest:", w[0])
print("3 largest:", *heapq.nlargest(3, [5, 3, 8, 1, 2, 9]))
```

```text
smallest: 0 of 6
popped: 0 1
largest: 8
popped: 8 5
jobs: 1 read, 2 email, 2 write
replaced: 4 now smallest: 5
3 largest: 9 8 5
```

<!-- slide -->

```javascript
// JavaScript has no heap in the language: this one takes a "goes first"
// test, so the same class is a min-heap or a max-heap.
class Heap {
  constructor(first = (p, q) => p < q) {
    this.a = [];
    this.first = first;
  }

  get size() { return this.a.length; }

  peek() { return this.a[0]; }

  push(v) {
    const a = this.a;
    a.push(v);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.first(a[i], a[p])) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }

  pop() {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        let m = i;
        const l = 2 * i + 1;
        if (l < a.length && this.first(a[l], a[m])) m = l;
        if (l + 1 < a.length && this.first(a[l + 1], a[m])) m = l + 1;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
}

const pile = new Heap();
for (const v of [5, 3, 8, 1, 2, 0]) pile.push(v);
console.log("smallest:", pile.peek(), "of", pile.size);
console.log("popped:", pile.pop(), pile.pop());

// a max-heap: the larger one goes first
const top = new Heap((p, q) => p > q);
for (const v of [5, 3, 8, 1, 2]) top.push(v);
console.log("largest:", top.peek());
console.log("popped:", top.pop(), top.pop());

// pairs go by the first item, then by the second
const jobs = new Heap((p, q) =>
  p[0] < q[0] || (p[0] === q[0] && p[1] < q[1]));
jobs.push([2, "write"]);
jobs.push([1, "read"]);
jobs.push([2, "email"]);
const order = [jobs.pop(), jobs.pop(), jobs.pop()];
console.log("jobs:", order.map(([p, name]) => `${p} ${name}`).join(", "));

// take the smallest out and put a new value in
const w = new Heap();
for (const v of [4, 7, 5, 9]) w.push(v);
const gone = w.pop();
w.push(6);
console.log("replaced:", gone, "now smallest:", w.peek());
const all = [5, 3, 8, 1, 2, 9].sort((p, q) => q - p);
console.log("3 largest:", all.slice(0, 3).join(" "));
```

```text
smallest: 0 of 6
popped: 0 1
largest: 8
popped: 8 5
jobs: 1 read, 2 email, 2 write
replaced: 4 now smallest: 5
3 largest: 9 8 5
```

````

## Magician and Chocolates: the largest, again and again

There are bags of chocolates. In each minute the magician picks the bag with the **most** chocolates, eats **all** of them, and the bag then refills with **half** of what it had (rounded down). What is the **most** the magician can eat in `a` minutes, modulo 1,000,000,007?

### By hand

The bags hold `6 5` and there are 3 minutes. How much is eaten?

<details>
<summary>Answer</summary>

**14.** Minute 1: the largest bag has 6, eat 6, and it refills with 3. Minute 2: the bags are `3 5`, eat 5, and it refills with 2. Minute 3: the bags are `3 2`, eat 3. In all `6 + 5 + 3 = 14`. Taking the largest bag every time is best: any other choice eats less now and does not leave more later.

</details>

### Step 1: find the largest bag every minute

Each minute, look at every bag to find the largest. `looks` counts them.

````carousel

```python
MOD = 10**9 + 7


def eaten_slow(bags, minutes):
    bags = list(bags)
    total, looks = 0, 0
    for _ in range(minutes):
        # look at every bag to find the one with the most
        best = 0
        for i in range(len(bags)):
            looks += 1
            if bags[i] > bags[best]:
                best = i
        total += bags[best]
        bags[best] //= 2
    return total % MOD, looks


print(*eaten_slow([6, 5], 3))
print(*eaten_slow([2, 4, 6, 8, 10], 5))

x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


bags = [rnd(1000000) * 1000 for _ in range(1000)]
total, looks = eaten_slow(bags, 1000)
print("1000 bags, 1000 minutes:", total, "after", looks, "looks")
print("50000 bags, 50000 minutes would need:", 50000 * 50000, "looks")
```

```text
14 6
33 25
1000 bags, 1000 minutes: 637130870 after 1000000 looks
50000 bags, 50000 minutes would need: 2500000000 looks
```

<!-- slide -->

```javascript
const MOD = 1000000007;

function eatenSlow(bags, minutes) {
  bags = [...bags];
  let total = 0;
  let looks = 0;
  for (let t = 0; t < minutes; t++) {
    // look at every bag to find the one with the most
    let best = 0;
    for (let i = 0; i < bags.length; i++) {
      looks++;
      if (bags[i] > bags[best]) best = i;
    }
    total += bags[best];
    bags[best] = Math.floor(bags[best] / 2);
  }
  return [total % MOD, looks];
}

console.log(eatenSlow([6, 5], 3).join(" "));
console.log(eatenSlow([2, 4, 6, 8, 10], 5).join(" "));

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

const bags = Array.from({ length: 1000 }, () => rnd(1000000) * 1000);
const [total, looks] = eatenSlow(bags, 1000);
console.log("1000 bags, 1000 minutes:", total, "after", looks, "looks");
console.log("50000 bags, 50000 minutes would need:", 50000 * 50000,
  "looks");
```

```text
14 6
33 25
1000 bags, 1000 minutes: 637130870 after 1000000 looks
50000 bags, 50000 minutes would need: 2500000000 looks
```

````

That is `a × n` looks: for 50,000 bags and 50,000 minutes, 2,500,000,000.

### Step 2: a max-heap of the bags

The question each minute is "which bag is largest *now*?", and then **one** bag changes. A max-heap answers it in one look and takes the change in one sift. The refilled bag goes back in **in the place of** the one that was eaten, so `heapreplace` (or a replace of the top, in JavaScript) does a pop and a push with **one** sift. The program is the step before with the scan swapped for the heap, and is checked against it.

````carousel

```python
import heapq

MOD = 10**9 + 7


def eaten(bags, minutes):
    # a max-heap: the negatives, so the most chocolates is at the front
    heap = [-b for b in bags]
    heapq.heapify(heap)
    total = 0
    for _ in range(minutes):
        best = -heap[0]
        total += best
        # the bag refills to half: one sift instead of a pop and a push
        heapq.heapreplace(heap, -(best // 2))
    return total % MOD


def eaten_slow(bags, minutes):
    bags = list(bags)
    total = 0
    for _ in range(minutes):
        best = bags.index(max(bags))
        total += bags[best]
        bags[best] //= 2
    return total % MOD


print(eaten([6, 5], 3), eaten([2, 4, 6, 8, 10], 5))

x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


# the same 1000 bags as in the slow way
bags = [rnd(1000000) * 1000 for _ in range(1000)]
print("1000 bags, 1000 minutes:", eaten(bags, 1000))
print("same as the slow way:", eaten(bags, 1000) == eaten_slow(bags, 1000))

wrong = 0
for _ in range(300):
    n = 1 + rnd(8)
    bags = [rnd(40) for _ in range(n)]
    minutes = rnd(15)
    if eaten(bags, minutes) != eaten_slow(bags, minutes):
        wrong += 1
print("300 random lists against the slow way:", wrong, "wrong")

n = 50000
bags = [rnd(1000000) * 1000 for _ in range(n)]
print("50000 bags, 50000 minutes:", eaten(bags, n))
print("at most", n * n.bit_length(), "swaps, not", n * n, "looks")
```

```text
14 33
1000 bags, 1000 minutes: 637130870
same as the slow way: True
300 random lists against the slow way: 0 wrong
50000 bags, 50000 minutes: 820226142
at most 800000 swaps, not 2500000000 looks
```

<!-- slide -->

```javascript
const MOD = 1000000007;

class Heap {
  constructor(first) {
    this.a = [];
    this.first = first;
  }

  top() { return this.a[0]; }

  push(v) {
    const a = this.a;
    a.push(v);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.first(a[i], a[p])) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }

  // take the first item out and put v in: one sift down
  replaceTop(v) {
    const a = this.a;
    const old = a[0];
    a[0] = v;
    let i = 0;
    for (;;) {
      let m = i;
      const l = 2 * i + 1;
      if (l < a.length && this.first(a[l], a[m])) m = l;
      if (l + 1 < a.length && this.first(a[l + 1], a[m])) m = l + 1;
      if (m === i) return old;
      [a[i], a[m]] = [a[m], a[i]];
      i = m;
    }
  }
}

function eaten(bags, minutes) {
  // a max-heap: the bag with the most goes first
  const heap = new Heap((p, q) => p > q);
  for (const b of bags) heap.push(b);
  let total = 0;
  for (let t = 0; t < minutes; t++) {
    const best = heap.top();
    total += best;
    // the bag refills to half: one sift instead of a pop and a push
    heap.replaceTop(Math.floor(best / 2));
  }
  return total % MOD;
}

function eatenSlow(bags, minutes) {
  bags = [...bags];
  let total = 0;
  for (let t = 0; t < minutes; t++) {
    const best = bags.indexOf(Math.max(...bags));
    total += bags[best];
    bags[best] = Math.floor(bags[best] / 2);
  }
  return total % MOD;
}

console.log(eaten([6, 5], 3), eaten([2, 4, 6, 8, 10], 5));

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

// the same 1000 bags as in the slow way
let bags = Array.from({ length: 1000 }, () => rnd(1000000) * 1000);
console.log("1000 bags, 1000 minutes:", eaten(bags, 1000));
const same = eaten(bags, 1000) === eatenSlow(bags, 1000);
console.log("same as the slow way:", same ? "True" : "False");

let wrong = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(8);
  const bags = Array.from({ length: n }, () => rnd(40));
  const minutes = rnd(15);
  if (eaten(bags, minutes) !== eatenSlow(bags, minutes)) wrong++;
}
console.log("300 random lists against the slow way:", wrong, "wrong");

const n = 50000;
bags = Array.from({ length: n }, () => rnd(1000000) * 1000);
console.log("50000 bags, 50000 minutes:", eaten(bags, n));
console.log("at most", n * (n).toString(2).length, "swaps, not", n * n,
  "looks");
```

```text
14 33
1000 bags, 1000 minutes: 637130870
same as the slow way: True
300 random lists against the slow way: 0 wrong
50000 bags, 50000 minutes: 820226142
at most 800000 swaps, not 2500000000 looks
```

````

## Connect ropes: the smallest two, again and again

You have ropes of different lengths. Joining two ropes costs the **sum** of their lengths, and gives one rope. Join them all into one rope for the **smallest total cost**.

### By hand

The ropes are `4 3 2 6`. What is the smallest total cost?

<details>
<summary>Answer</summary>

**29.** Join the two shortest, 2 and 3, for 5. The ropes are `4 6 5`. Join the two shortest, 4 and 5, for 9. The ropes are `6 9`. Join them for 15. In all `5 + 9 + 15 = 29`. Joining in the order given, 4 and 3 for 7, then 7 and 2 for 9, then 9 and 6 for 15, costs `7 + 9 + 15 = 31`. A rope's length is paid again for **every join it is part of**, so the long ropes should be joined **last**, and the short ones first.

</details>

### Step 1: find the two shortest every time

Take the shortest rope out, then the shortest of the rest, join them and put the new rope back. Each find looks at every rope.

````carousel

```python
def take_smallest(ropes):
    # look at every rope to find the shortest, then take it out
    best = 0
    for i in range(len(ropes)):
        if ropes[i] < ropes[best]:
            best = i
    return ropes.pop(best), len(ropes) + 1


def cost_slow(ropes):
    ropes = list(ropes)
    total, looks = 0, 0
    while len(ropes) > 1:
        a, seen_a = take_smallest(ropes)
        b, seen_b = take_smallest(ropes)
        looks += seen_a + seen_b
        total += a + b
        ropes.append(a + b)
    return total, looks


print(*cost_slow([4, 3, 2, 6]))
print(*cost_slow([1, 1, 1, 1, 1, 1, 1, 1]))

x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


ropes = [1 + rnd(1000) for _ in range(1500)]
total, looks = cost_slow(ropes)
print("1500 ropes:", total, "after", looks, "looks")
n = 100000
print("100000 ropes would need:", n * n - 1, "looks")
```

```text
29 15
24 63
1500 ropes: 7548586 after 2249999 looks
100000 ropes would need: 9999999999 looks
```

<!-- slide -->

```javascript
function takeSmallest(ropes) {
  // look at every rope to find the shortest, then take it out
  let best = 0;
  for (let i = 0; i < ropes.length; i++) {
    if (ropes[i] < ropes[best]) best = i;
  }
  const seen = ropes.length;
  return [ropes.splice(best, 1)[0], seen];
}

function costSlow(ropes) {
  ropes = [...ropes];
  let total = 0;
  let looks = 0;
  while (ropes.length > 1) {
    const [a, seenA] = takeSmallest(ropes);
    const [b, seenB] = takeSmallest(ropes);
    looks += seenA + seenB;
    total += a + b;
    ropes.push(a + b);
  }
  return [total, looks];
}

console.log(costSlow([4, 3, 2, 6]).join(" "));
console.log(costSlow([1, 1, 1, 1, 1, 1, 1, 1]).join(" "));

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

const ropes = Array.from({ length: 1500 }, () => 1 + rnd(1000));
const [total, looks] = costSlow(ropes);
console.log("1500 ropes:", total, "after", looks, "looks");
const n = 100000;
console.log("100000 ropes would need:", n * n - 1, "looks");
```

```text
29 15
24 63
1500 ropes: 7548586 after 2249999 looks
100000 ropes would need: 9999999999 looks
```

````

Every join costs about `2 × (the number of ropes)` looks, and there are `n - 1` joins: **`n² - 1`** looks in all, almost ten billion for 100,000 ropes.

### Step 2: a min-heap of the ropes

Two pops, one push, and the heap has the shortest ropes at the front. The program checks itself against a different slow way: sort the ropes after every join.

````carousel

```python
import heapq


def cost(ropes):
    heap = list(ropes)
    heapq.heapify(heap)
    total, joins = 0, 0
    while len(heap) > 1:
        # the two shortest ropes: pop them, push the joined rope
        a = heapq.heappop(heap)
        b = heapq.heappop(heap)
        total += a + b
        heapq.heappush(heap, a + b)
        joins += 1
    return total, joins


def cost_slow(ropes):
    ropes = sorted(ropes)
    total = 0
    while len(ropes) > 1:
        joined = ropes[0] + ropes[1]
        total += joined
        ropes = sorted(ropes[2:] + [joined])
    return total


print(*cost([4, 3, 2, 6]))

x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


# the same 1500 ropes as in the slow way
ropes = [1 + rnd(1000) for _ in range(1500)]
print("1500 ropes:", cost(ropes)[0])
print("same as the slow way:", cost(ropes)[0] == cost_slow(ropes))

wrong = 0
for _ in range(300):
    ropes = [1 + rnd(30) for _ in range(1 + rnd(12))]
    if cost(ropes)[0] != cost_slow(ropes):
        wrong += 1
print("300 random lists against the slow way:", wrong, "wrong")

ropes = [1 + rnd(1000) for _ in range(100000)]
total, joins = cost(ropes)
print("100000 ropes:", total, "after", joins, "joins")
print("at most", 3 * joins, "heap operations of at most 16 swaps each")
```

```text
29 3
1500 ropes: 7548586
same as the slow way: True
300 random lists against the slow way: 0 wrong
100000 ropes: 818816709 after 99999 joins
at most 299997 heap operations of at most 16 swaps each
```

<!-- slide -->

```javascript
class Heap {
  constructor(first = (p, q) => p < q) {
    this.a = [];
    this.first = first;
  }

  get size() { return this.a.length; }

  push(v) {
    const a = this.a;
    a.push(v);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.first(a[i], a[p])) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }

  pop() {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        let m = i;
        const l = 2 * i + 1;
        if (l < a.length && this.first(a[l], a[m])) m = l;
        if (l + 1 < a.length && this.first(a[l + 1], a[m])) m = l + 1;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
}

function cost(ropes) {
  const heap = new Heap();
  for (const r of ropes) heap.push(r);
  let total = 0;
  let joins = 0;
  while (heap.size > 1) {
    // the two shortest ropes: pop them, push the joined rope
    const a = heap.pop();
    const b = heap.pop();
    total += a + b;
    heap.push(a + b);
    joins++;
  }
  return [total, joins];
}

function costSlow(ropes) {
  ropes = [...ropes].sort((p, q) => p - q);
  let total = 0;
  while (ropes.length > 1) {
    const joined = ropes[0] + ropes[1];
    total += joined;
    ropes = [...ropes.slice(2), joined].sort((p, q) => p - q);
  }
  return total;
}

console.log(cost([4, 3, 2, 6]).join(" "));

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

// the same 1500 ropes as in the slow way
let ropes = Array.from({ length: 1500 }, () => 1 + rnd(1000));
console.log("1500 ropes:", cost(ropes)[0]);
const same = cost(ropes)[0] === costSlow(ropes);
console.log("same as the slow way:", same ? "True" : "False");

let wrong = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(12);
  ropes = Array.from({ length: n }, () => 1 + rnd(30));
  if (cost(ropes)[0] !== costSlow(ropes)) wrong++;
}
console.log("300 random lists against the slow way:", wrong, "wrong");

ropes = Array.from({ length: 100000 }, () => 1 + rnd(1000));
const [total, joins] = cost(ropes);
console.log("100000 ropes:", total, "after", joins, "joins");
console.log("at most", 3 * joins,
  "heap operations of at most 16 swaps each");
```

```text
29 3
1500 ropes: 7548586
same as the slow way: True
300 random lists against the slow way: 0 wrong
100000 ropes: 818816709 after 99999 joins
at most 299997 heap operations of at most 16 swaps each
```

````

This is the idea of **Huffman coding**: the two rarest symbols are merged first, again and again. The loop above is its heart.

## B Closest Points to Origin: the best `b` of many

A list has `n` points `[x, y]`. Return the `b` points **closest to the origin**, nearest first. The distance of a point is `x² + y²` (the square root does not change the order, and a square stays a whole number); ties go to the smaller `x`, then the smaller `y`. This is the problem of Sorting 2, whose answer was to sort and cut.

### By hand

The points are `(1, 3)`, `(-2, 2)`, `(5, 8)` and `(0, 1)`, and `b` is 2. Which two?

<details>
<summary>Answer</summary>

**(0, 1) and (-2, 2).** The squared distances are 10, 8, 89 and 1. The two smallest are 1 and 8: the points `(0, 1)` and `(-2, 2)`.

</details>

### Step 1: sort everything

Order all the points by distance, and take the first `b`. It is right, and it does more than the question needs: it puts **every** point in order, and we want ten of 100,000.

````carousel

```python
from math import log2


def closest_sorted(points, b):
    # order every point by its squared distance (ties: x, then y)
    def key(p):
        return (p[0] ** 2 + p[1] ** 2, p[0], p[1])

    ordered = sorted(points, key=key)
    return ordered[:b]


def show(points):
    return " ".join(f"{x},{y}" for x, y in points)


print(show(closest_sorted([[1, 3], [-2, 2], [5, 8], [0, 1]], 2)))

x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


n = 100000
points = [[rnd(2001) - 1000, rnd(2001) - 1000] for _ in range(n)]
print("10 closest of 100000:", show(closest_sorted(points, 10)))
print("a sort of", n, "points needs about", round(n * log2(n)),
      "comparisons")
```

```text
0,1 -2,2
10 closest of 100000: -2,4 -1,5 3,5 6,-1 6,1 -6,-2 5,-5 -5,-7 -7,-6 6,-7
a sort of 100000 points needs about 1660964 comparisons
```

<!-- slide -->

```javascript
function closestSorted(points, b) {
  // order every point by its squared distance (ties: x, then y)
  const d = (p) => p[0] * p[0] + p[1] * p[1];
  const ordered = [...points].sort(
    (p, q) => d(p) - d(q) || p[0] - q[0] || p[1] - q[1]);
  return ordered.slice(0, b);
}

const show = (points) => points.map(([px, py]) => `${px},${py}`).join(" ");

console.log(show(closestSorted([[1, 3], [-2, 2], [5, 8], [0, 1]], 2)));

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

const n = 100000;
const points = Array.from({ length: n },
  () => [rnd(2001) - 1000, rnd(2001) - 1000]);
console.log("10 closest of 100000:", show(closestSorted(points, 10)));
console.log("a sort of", n, "points needs about",
  Math.round(n * Math.log2(n)), "comparisons");
```

```text
0,1 -2,2
10 closest of 100000: -2,4 -1,5 3,5 6,-1 6,1 -6,-2 5,-5 -5,-7 -7,-6 6,-7
a sort of 100000 points needs about 1660964 comparisons
```

````

A sort of 100,000 points needs about 1,660,964 comparisons, to order a list of which we read ten values.

### Step 2: a heap of the best `b` so far

Keep a **max-heap of at most `b` points**, with the **farthest** of them on top: the one a new point has to beat. For each point:

1. if the heap has fewer than `b` points, **push** it;
2. otherwise, if it is **closer than the top**, the top is not one of the `b` best any more: **replace** the top with the new point;
3. otherwise it is **passed over**: one comparison, and the heap does not change.

At the end the heap holds the `b` closest points, and sorting those `b` gives the answer. The heap is of size `b`, so each swap path is at most `log2(b)` long, and a point that is passed over costs **nothing but one look**. For 10 closest points out of 100,000, only **95** points ever enter the heap.

<!-- play: top-b-heap -->
````carousel

```python
import heapq


def closest(points, b):
    # a max-heap of the b best so far: negated keys, the worst at the front
    heap = []
    entered = 0
    for x, y in points:
        key = (-(x * x + y * y), -x, -y)
        if len(heap) < b:
            heapq.heappush(heap, key)
            entered += 1
        elif key > heap[0]:
            # better than the worst of the b: it takes the worst's place
            heapq.heapreplace(heap, key)
            entered += 1
    best = sorted((-d, -px, -py) for d, px, py in heap)
    return [[px, py] for _, px, py in best], entered


def closest_sorted(points, b):
    def key(p):
        return (p[0] ** 2 + p[1] ** 2, p[0], p[1])

    return sorted(points, key=key)[:b]


def show(points):
    return " ".join(f"{x},{y}" for x, y in points)


print(show(closest([[1, 3], [-2, 2], [5, 8], [0, 1]], 2)[0]))

x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


n = 100000
points = [[rnd(2001) - 1000, rnd(2001) - 1000] for _ in range(n)]
best, entered = closest(points, 10)
print("10 closest of 100000:", show(best))
print("points that entered the heap:", entered, "of", n)
print("same as sorting everything:", best == closest_sorted(points, 10))

wrong = 0
for _ in range(300):
    pts = [[rnd(9) - 4, rnd(9) - 4] for _ in range(rnd(20))]
    b = 1 + rnd(8)
    if closest(pts, b)[0] != closest_sorted(pts, b):
        wrong += 1
print("300 random lists against sorting:", wrong, "wrong")
print("a heap of 10 is 4 levels deep: at most", entered * 3, "swaps")
```

```text
0,1 -2,2
10 closest of 100000: -2,4 -1,5 3,5 6,-1 6,1 -6,-2 5,-5 -5,-7 -7,-6 6,-7
points that entered the heap: 95 of 100000
same as sorting everything: True
300 random lists against sorting: 0 wrong
a heap of 10 is 4 levels deep: at most 285 swaps
```

<!-- slide -->

```javascript
class Heap {
  constructor(first) {
    this.a = [];
    this.first = first;
  }

  get size() { return this.a.length; }

  top() { return this.a[0]; }

  push(v) {
    const a = this.a;
    a.push(v);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.first(a[i], a[p])) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }

  pop() {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        let m = i;
        const l = 2 * i + 1;
        if (l < a.length && this.first(a[l], a[m])) m = l;
        if (l + 1 < a.length && this.first(a[l + 1], a[m])) m = l + 1;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
}

// the order of the points: squared distance, then x, then y
const d = (p) => p[0] * p[0] + p[1] * p[1];
const order = (p, q) => d(p) - d(q) || p[0] - q[0] || p[1] - q[1];

function closest(points, b) {
  // a max-heap of the b best so far: the worst is at the front
  const heap = new Heap((p, q) => order(p, q) > 0);
  let entered = 0;
  for (const p of points) {
    if (heap.size < b) {
      heap.push(p);
      entered++;
    } else if (order(p, heap.top()) < 0) {
      // better than the worst of the b: it takes the worst's place
      heap.pop();
      heap.push(p);
      entered++;
    }
  }
  return [[...heap.a].sort(order), entered];
}

function closestSorted(points, b) {
  return [...points].sort(order).slice(0, b);
}

const show = (points) => points.map(([px, py]) => `${px},${py}`).join(" ");
const sameList = (p, q) => show(p) === show(q);

console.log(show(closest([[1, 3], [-2, 2], [5, 8], [0, 1]], 2)[0]));

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

const n = 100000;
const points = Array.from({ length: n },
  () => [rnd(2001) - 1000, rnd(2001) - 1000]);
const [best, entered] = closest(points, 10);
console.log("10 closest of 100000:", show(best));
console.log("points that entered the heap:", entered, "of", n);
const same = sameList(best, closestSorted(points, 10));
console.log("same as sorting everything:", same ? "True" : "False");

let wrong = 0;
for (let t = 0; t < 300; t++) {
  const pts = Array.from({ length: rnd(20) },
    () => [rnd(9) - 4, rnd(9) - 4]);
  const b = 1 + rnd(8);
  if (!sameList(closest(pts, b)[0], closestSorted(pts, b))) wrong++;
}
console.log("300 random lists against sorting:", wrong, "wrong");
console.log("a heap of 10 is 4 levels deep: at most", entered * 3,
  "swaps");
```

```text
0,1 -2,2
10 closest of 100000: -2,4 -1,5 3,5 6,-1 6,1 -6,-2 5,-5 -5,-7 -7,-6 6,-7
points that entered the heap: 95 of 100000
same as sorting everything: True
300 random lists against sorting: 0 wrong
a heap of 10 is 4 levels deep: at most 285 swaps
```

````

The same idea answers **"the `b` largest"** with a **min**-heap of size `b`: the top is the smallest of the best, the one to beat. It is the *opposite* kind of heap to the kind of value that you want.

## What you already know

- **The queue:** items wait for their turn. A heap is a queue that serves the most important first. [Queues](../01-queues/README.md).
- **Binary trees:** a node, its parent and its two children. The heap is one that is full and stored in a list. [Trees 1](../../05-advanced-dsa-2/14-trees-1/README.md).
- **Sorting:** putting everything in order, which a heap can do too: push everything and pop everything. [Sorting 1](../../04-advanced-dsa-1/12-sorting-1/README.md).
- **Logarithms:** a complete tree of `n` values has about `log2(n)` levels. [Binary Search 1](../../05-advanced-dsa-2/01-binary-search-1/README.md).

## The day's problems

- **Magician and Chocolates:** the largest bag again and again, with a max-heap; new today. [Solve it](/practice/code/magician-and-chocolates/).
- **Connect ropes:** the two shortest ropes again and again, with a min-heap; new today. [Solve it](/practice/code/connect-ropes/).
- **B Closest Points to Origin:** the best `b` of many, with a heap of size `b`; on the site since Sorting 2, where it was answered by sorting. [Solve it](/practice/code/b-closest-points-to-origin/).

The map lists five more for this day, and they use the same tools: *Product of 3* (the three largest values so far), *Maximum array sum after B negations* (flip the smallest value, again and again), *Misha and Candies*, *B-th Smallest Prime Fraction* and *Kth Smallest Element in a Sorted Matrix* (each a heap of candidates, taking the smallest and adding its neighbours). They are listed at the end of the page.

## Which tool?

| The problem says | Use | It costs |
|---|---|---|
| the smallest (or the largest) again and again, with values joining | a heap | `O(log n)` for each |
| the smallest or the largest of a list, once | `min` or `max` | `O(n)` |
| the `b` smallest or the `b` largest of `n` values | a heap of size `b` | `O(n log b)` |
| the whole list in order | `sort` | `O(n log n)` |
| a heap from a whole list | heapify | `O(n)` |
| a value by name, or every value in a range | a hash map, or a sorted list or a balanced tree | not a heap: a heap only knows its top |
| the `k`-th smallest, once | a heap of size `k`, or a partition | `O(n log k)` or `O(n)` on average |

## A recipe

1. **Say what the question is about the pile:** the smallest, the largest, or the best `b`.
2. **Pick the kind of heap:** the smallest first is a min-heap. For the largest first, store the negatives in Python or reverse the test in JavaScript.
3. **For the best `b`, use the opposite kind:** the `b` smallest need a max-heap of size `b`, so the top is the one to beat.
4. **Put a pair in the heap when two things matter:** `(priority, tag)` in Python, so that the first item decides and the second breaks ties.
5. **Write the slow way first,** and check the heap against it on many small random inputs.
6. **Check an empty heap, one value, equal values, and `b` larger than the list.**
7. **Count the cost:** `n` operations of `log n` swaps each.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| A max-heap in Python | push `-value`, and negate what you read | assuming `heapq` has a max-heap |
| A heap in JavaScript | a small class with a "goes first" test | `array.sort()` after every push: it is `O(n log n)` for each |
| A heap of pairs | `(priority, tag)`: the first item decides, and the second breaks a tie | a tag that cannot be compared (two objects of the same priority raise an error in Python) |
| Taking the front when there is one value | `last = a.pop()`, then put it in front only if the list is not empty | `a[0] = a.pop()`: for one value this is an `IndexError` |
| The children of a place | `2i + 1` and `2i + 2`, and the parent is `(i - 1) // 2` | the rules of a list that starts at 1 (`2i` and `2i + 1`) |
| Which child to swap with | the **smaller** child of a min-heap | the left child: it can be the larger one |
| Reading a heap as a sorted list | pop everything | printing the list: the list of a heap is not in order, only the front is the smallest |
| The best `b` of a stream | a heap of size `b` of the **opposite** kind | a heap of size `n`, or a sort |
| Building a heap | heapify once | `n` pushes when you have the whole list: it is correct, and it costs more |
| A value that is already in the heap changes | push a new entry, and skip the old one when it comes out | searching the heap for the old one: a heap cannot find a value quickly |

## Cheat sheet

| When you see | Think |
|---|---|
| "the next smallest (largest), many times, while values change" | a heap |
| "the `b` largest" | a **min**-heap of size `b` |
| "the `b` smallest" | a **max**-heap of size `b` |
| "join the two smallest, again and again" | a min-heap, two pops and a push |
| "take the best, change it, put it back" | `heapreplace`, or replace the top |
| "ties go to..." | a tuple `(priority, tie-break)` in the heap |
| "sort a list that is almost sorted" | a heap of the next few values (see Heaps 2) |

```mermaid
flowchart TD
  Q["The next smallest or largest, many times"] --> A{"What is wanted?"}
  A -->|"all of them, in order"| S["Push all, pop all<br>(or sort)"]
  A -->|"the best b"| B["A heap of size b,<br>the opposite kind"]
  A -->|"the smallest or largest, as values change"| H["A heap, and replace the top"]
  B --> R["A new value beats the top<br>or is passed over"]
  H --> R2["Pop, change, push<br>or heapreplace"]
  R --> C["Check an empty heap, equal values,<br>and the slow way on small inputs"]
  R2 --> C
  S --> C
```

## Real-world examples

- **Scheduling the most important job.** A job scheduler that always runs the ready task with the highest priority keeps its ready tasks in a priority queue, and a heap is often how it is made.
- **The next event in a simulation.** A simulator of a network, a game or a bank keeps its future events by the time they happen, and always takes the earliest: a min-heap.
- **Shortest paths.** Dijkstra's algorithm takes the nearest place it has not finished with, again and again, from a priority queue, and a heap is the usual one.
- **Huffman coding.** A compressor that gives short codes to common symbols merges the two rarest symbols again and again, which is the Connect ropes loop.
- **Top-k reports.** "The ten slowest requests of the day" or "the five most active users" is the best `b` of a stream, with a heap of size `b`, so that a day of data never has to be sorted.

## Practice

### 1. By hand

Push 4, 9, 2 and 7, in that order, into an empty min-heap. What is the list? Then pop once. What is the list now?

<details>
<summary>Answer</summary>

After the pushes the list is **`2 7 4 9`**: the 2 swaps up over the 4, and the 7 swaps up over the 9. The pop takes out the 2 and puts the last value, 9, at the front: `9 7 4`. The smaller child is 4, so the 9 swaps down: **`4 7 9`**.

</details>

### 2. The arithmetic

A heap has 12 values in places 0 to 11. What is the parent of place 9? Which places are the children of place 4? What is the last place that has a child?

<details>
<summary>Answer</summary>

The parent of place 9 is `(9 - 1) // 2 =` **4**. The children of place 4 are `2 × 4 + 1 =` **9** and **10**. The last place with a child is place **5**: its first child is place 11, the last place of the list, while place 6 would have a first child at place 13, which is past the end.

</details>

### 3. The height

How many levels does a heap of 100,000 values have, and how many swaps can one push or one pop need at most?

<details>
<summary>Answer</summary>

Levels hold 1, 2, 4, 8, ... values, so 16 full levels hold 65,535 values, and the 17th level holds the rest: **17 levels**. A swap path goes from the bottom to the top, which is **16 swaps** at most.

</details>

### 4. The largest first

Python pushes 5, 3 and 8 into `heapq` as `-5`, `-3` and `-8`. What is `heap[0]`, and which value is the largest?

<details>
<summary>Answer</summary>

`heap[0]` is **-8**, the smallest of the negatives, and the largest value is **8**: negate it again.

</details>

### 5. Magician

The bags hold `10 7 4` and there are 4 minutes. How much is eaten?

<details>
<summary>Answer</summary>

**26.** Eat 10 (the bag refills with 5), eat 7 (refills with 3), eat 5 (refills with 2), eat 4 (refills with 2): `10 + 7 + 5 + 4 = 26`.

</details>

### 6. Ropes

The ropes are `5 2 4 1`. What is the smallest total cost?

<details>
<summary>Answer</summary>

**22.** Join 1 and 2 for 3. The ropes are `5 4 3`. Join 3 and 4 for 7. The ropes are `5 7`. Join them for 12: `3 + 7 + 12 = 22`.

</details>

### 7. The cost

For 10 closest points out of 100,000, only 95 points entered the heap. Why is that so few?

<details>
<summary>Answer</summary>

The heap holds the 10 best **so far**, and a new point enters only if it beats the worst of them. As more points are seen, the 10 best get better, and a new point beats them less and less often. For a random list, the expected number that enter is about `b × (1 + ln(n / b))`, which for `b = 10` and `n = 100,000` is about 102: close to the 95 of this run.

</details>

### 8. Find the bug

```text
def pop(a):
    top = a[0]
    a[0] = a.pop()
    ...
```

Which input makes it fail, and why?

<details>
<summary>Answer</summary>

A heap with **one** value. `a.pop()` runs first and empties the list, and then `a[0] = ...` has no place 0: an `IndexError`. The fix: `last = a.pop()`, and put it in front **only if the list is not empty**.

</details>

## Project: a priority queue

1. Write a `MaxHeap` class with `push`, `pop`, `peek` and `__len__`, using one comparison function, and check it against `sorted` on 1,000 random lists.
2. Write **heap sort**: heapify a list, then pop everything. Count its swaps for 100,000 numbers, and compare them with the sorts of Sorting 1, 2 and 3.
3. Find the **`k`-th largest** of a stream of 1,000,000 random numbers with a min-heap of size `k`, for `k` of 1, 10 and 1,000, and print how many values entered the heap.
4. Write a **task scheduler**: tasks have a priority and an arrival time. At each time, run the arrived task with the highest priority. Use a heap for the tasks that have arrived.
5. Write the **Product of 3** problem: for each prefix of a list, the largest product of three numbers (or -1). Keep the heap of the three largest, and think about negatives.
6. A challenge: add a `remove(value)` to the heap, with a dictionary from a value to its place, so that a removal takes `O(log n)`.
7. A challenge: a heap with **three** children for each node. Change the arithmetic, and measure how the swaps of a push and of a pop change.

## Interview questions

> [!interview] "What is a heap, and what does it cost?"
> A complete binary tree stored in a list in which every value is no larger than its children (a min-heap). The smallest is at the front in `O(1)`. A push or a pop swaps along one path of the tree, so `O(log n)`. Building a heap from `n` values takes `O(n)`.

> [!interview] "Why a heap and not a sorted list?"
> A sorted list gives the smallest for free, and every insert shifts values: `O(n)`. A heap keeps only as much order as the smallest-first question needs, and both operations are `O(log n)`.

> [!interview] "Find the `k` largest numbers of a stream."
> A min-heap of size `k`. For each number: if the heap has fewer than `k` numbers, push; otherwise, if the number is larger than the top, replace the top. At the end the heap has the `k` largest. `O(n log k)` time and `O(k)` memory, and the stream never has to be stored.

> [!interview] "Connect ropes: why join the two smallest?"
> A rope's length is paid once for every join it takes part in. The longest ropes should be in the fewest joins, so they are joined last. A min-heap gives the two smallest in `O(log n)` each: `O(n log n)` in all. It is the same idea as Huffman coding.

> [!interview] "Why is building a heap `O(n)` and not `O(n log n)`?"
> Half of the values are leaves and cost nothing; a quarter are one level above, and swap down at most once; an eighth swap down at most twice; and so on. The total is `n/4 + 2 × n/8 + 3 × n/16 + ...`, which adds up to at most `n`.

## Quiz

1. What is true of every value in a min-heap?
   - A) It is no larger than its two children
   - B) It is larger than its left child and smaller than its right
   - C) The list is sorted
   - D) It is a leaf
2. In a heap stored in a list, where are the children of place `i`?
   - A) Places `2i + 1` and `2i + 2`
   - B) Places `i + 1` and `i + 2`
   - C) Places `2i` and `2i + 1`
   - D) Places `i / 2` and `i / 2 + 1`
3. When a value is pushed, where does it go first?
   - A) At the end of the list, and then it is swapped up
   - B) At the front, and then it is swapped down
   - C) At its place in sorted order
   - D) At a random leaf
4. When the front is popped, what moves to the front?
   - A) The last value, which is then swapped down
   - B) The smaller child, which is then swapped up
   - C) The largest value
   - D) Nothing: the front stays empty
5. At most how many swaps does one push or one pop need for 100,000 values?
   - A) 16
   - B) 100,000
   - C) 17 × 100,000
   - D) 1
6. How does Python get a max-heap from `heapq`?
   - A) It stores the negatives
   - B) It calls `heapq.maxheap`
   - C) It sorts the list after every push
   - D) It cannot
7. To get the 10 **largest** values of a stream, which heap do you keep?
   - A) A min-heap of size 10
   - B) A max-heap of size 10
   - C) A min-heap of size `n`
   - D) A max-heap of size `n`
8. What does Connect ropes do on every step?
   - A) Pops the two shortest ropes, and pushes their joined rope
   - B) Pops the two longest ropes
   - C) Joins the first two ropes of the list
   - D) Sorts the ropes after every join

<details>
<summary>Show Answer Key</summary>

1. **A**: no larger than its two children, so the front is the smallest.
2. **A**: places `2i + 1` and `2i + 2`.
3. **A**: at the end, then swapped up past every larger parent.
4. **A**: the last value goes to the front, and is swapped down past every smaller child.
5. **A**: 16, the height of a heap of 100,000 values.
6. **A**: store the negatives, and negate what comes out.
7. **A**: a min-heap, whose front is the smallest of the best 10: the one to beat.
8. **A**: two pops, one push.

</details>

For more practice, take the full quiz set [Heaps 1: a heap in a list, the smallest again and again, and the best b of a stream](/practice/quiz/heaps-1-a-heap-in-a-list-the-smallest-again-and-again-and-the-best-b-of-a-stream/) (16 questions).

## Glossary

- **Heap:** a complete binary tree stored in a list in which every value is no larger than its children (min-heap) or no smaller (max-heap).
- **Priority queue:** a pile from which the value with the highest priority (the smallest, or the largest) is taken first; a heap is the usual way to make one.
- **Sift up (swap up):** after a push, swap the new value with its parent while it is smaller.
- **Sift down (swap down):** after a pop, swap the moved value with its smaller child while it is larger.
- **Heapify:** make a heap out of a whole list in `O(n)`, by swapping down the parents from the last to the first.
- **Complete tree:** a tree with every level full, except perhaps the last, which is filled from the left.
- **Min-heap and max-heap:** a heap with the smallest, or the largest, value at the front.
- **Top-k:** the `k` best values of many.

## Practice problems for this lecture

The problem map sets 8 coding problems for this lecture's day. Three are taught above (two are new, and the third is on the site from Sorting 2), and five are still to come:

| Problem | Level | |
|---|---|---|
| Magician and Chocolates: the largest bag, again and again | Intermediate | [Solve it now](/practice/code/magician-and-chocolates/) |
| Connect ropes: the two shortest, again and again | Intermediate | [Solve it now](/practice/code/connect-ropes/) |
| B Closest Points to Origin: the best `b` of many | Intermediate | [Solve it now](/practice/code/b-closest-points-to-origin/) |
| Product of 3 | Beginner | *Soon* |
| Maximum array sum after B negations | Beginner | *Soon* |
| Misha and Candies | Beginner | *Soon* |
| B-th Smallest Prime Fraction | Intermediate | *Soon* |
| Kth Smallest Element in a Sorted Matrix | Intermediate | *Soon* |

The tests check the answers, not the method, and the big ones (100,000 values) are too big for the slow way. Write the slow way first and check the fast one against it on small inputs. For a practice quiz, take [Heaps 1: a heap in a list, the smallest again and again, and the best b of a stream](/practice/quiz/heaps-1-a-heap-in-a-list-the-smallest-again-and-again-and-the-best-b-of-a-stream/).

## Go deeper on the site

- [Queues](../01-queues/README.md): the queue, which serves the one that has waited longest
- [Trees 1](../../05-advanced-dsa-2/14-trees-1/README.md): the binary tree that the heap is stored as
- [Sorting 3](../../04-advanced-dsa-1/14-sorting-3/README.md): other sorts, to set beside heap sort
- [Heaps 2](../10-heaps-2/README.md): two heaps for a running median, and K-way merging
- The [problem map](/practice/problem-map/#lecture-68): this lecture's place in the program

## Further reading & sources

- [`heapq`: heap queue algorithm](https://docs.python.org/3/library/heapq.html) (Python documentation) - the heap to use in Python: `heappush`, `heappop`, `heapify`, `heapreplace`, and `nlargest` and `nsmallest`.
- [Heap (data structure)](https://en.wikipedia.org/wiki/Heap_(data_structure)) (Wikipedia) - heaps of every kind, and the running times of their operations.
- [Binary heap](https://en.wikipedia.org/wiki/Binary_heap) (Wikipedia) - the heap of this lecture, stored in a list, with how to build one (heapify) and the equations for the places of parents and children.
- [Priority queue](https://en.wikipedia.org/wiki/Priority_queue) (Wikipedia) - the idea a heap implements, and the other ways to make one.
- [Huffman coding](https://en.wikipedia.org/wiki/Huffman_coding) (Wikipedia) - the use of a heap that is the Connect ropes loop.

## Next

Previous: [Tries 2](../08-tries-2/README.md) · Next: [Heaps 2](../10-heaps-2/README.md) · Track overview: [Track: Advanced DSA 3](../README.md)
