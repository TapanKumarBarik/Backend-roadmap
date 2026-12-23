# Heaps 2

<!-- hero: heap -->
**Track 06: Advanced DSA 3 · Lecture 69 of 182 · Day 72** · Prerequisites: [Heaps 1](../09-heaps-1/README.md) (lecture 68): a heap, a push, a pop, and the best `b` of a stream; [Sorting 2](../../04-advanced-dsa-1/13-sorting-2/README.md) (lecture 43): merging two sorted runs

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/06-advanced-dsa-3/10-heaps-2.pdf) (7 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **The median of a stream is the top of the lower half:** keep the smaller half of the numbers in a max-heap and the larger half in a min-heap, with the same count or one more in the lower half. For 100,000 numbers that is **400,000 heap operations**, against about 2,500,000,000 moves to keep a sorted list.
> 2. **A list that is at most `b` places from sorted needs a heap of `b + 1`:** the next number is always one of the next `b + 1`. For 20,000 numbers and `b = 100` that is **40,000 heap operations** on a heap that never holds more than 101 numbers, against 1,994,950 looks to scan the window each time.
> 3. **`k` sorted lists merge with a heap of their fronts:** take the top, and let its list put its next number in. For 1,000 lists of 100 numbers that is **200,000 heap operations**, against 100,000,000 looks to scan every front each time.
> 4. **The `n` largest sums of two lists need only a frontier:** sort both lists, start with the pair of the two largest, and each time a pair comes out put its two neighbours in. For 100,000 numbers in each list that is **200,649 heap operations**, not 10,000,000,000 sums.
> 5. **All four are one idea:** the heap holds only the candidates for the next answer, and each answer brings in its successors. Every loop here was checked against the slow way on **300 random inputs: 0 wrong**.

## Roadmap

[Heaps 1](../09-heaps-1/README.md) used a heap to take the smallest (or the largest) again and again. This lecture uses it in a second way: as the **set of candidates for the next answer**. A heap is never asked for a number it does not hold, and it holds only the few numbers that could be next: the top of each half, the next `b + 1` numbers, the front of each list, the edge of a table of sums. After every answer, the new candidates go in. Each problem is taught the way the last lectures were: **by hand**, then **the slow way** with its cost counted, then **one change at a time**, each version checked against the one before.

The map lists seven problems for this day. This lecture teaches four of them in full. Three are new on the site: [Running Median](/practice/code/running-median/), [K Places Apart](/practice/code/k-places-apart/) and [N max pair combinations](/practice/code/n-max-pair-combinations/). The fourth, [Merge K Sorted Lists](/practice/code/merge-k-sorted-lists/), is already on the site, and here it is solved with a heap of fronts. The map gives a one-line description of each problem and not its statement, so the statements on the site are our own. The other three problems are listed in the table at the end.

After this lecture you will be able to:

- keep the median of a growing stream with two heaps, and say why the lower half is a max-heap and the upper half a min-heap
- sort a list that is at most `b` places from sorted with a heap of `b + 1` numbers, and say what it costs
- merge `k` sorted lists with a heap of their fronts, in `O(n log k)`
- take the `n` largest sums of two lists with a heap of candidates, without writing the `n × n` table
- say, for a heap problem, **what the candidates are** and **what each answer brings in**

> [!key] The **running median** keeps the smaller half of the numbers in a **max-heap** and the larger half in a **min-heap**, the lower half having the same count or one more, so the median is the **top of the lower half**: push the new number into the lower half, move the lower half's largest to the upper half, and if the upper half is now bigger, move its smallest back (at most 5 heap operations, each `O(log n)`). A list at most `b` places from sorted is sorted with a **heap of the next `b + 1` numbers** (`O(n log b)`). `k` sorted lists are merged with a **heap of their fronts**: take the top, and push the next number of the same list (`O(n log k)`). The `n` largest pair sums of two lists, both sorted largest first, come from a **heap of candidate pairs** starting at `(0, 0)`: when `(i, j)` comes out, push `(i + 1, j)` and `(i, j + 1)`, each only once. Check an empty input, one number, equal numbers, and the loop against the slow way.

## A puzzle: the middle of a growing pile

Numbers arrive one at a time: **5, 15, 1, 3**. After each one, say the **median** of the numbers so far: the middle one when they are sorted. When the count is even there are two middle numbers, and we take the **smaller** one.

What are the four medians?

<details>
<summary>Answer</summary>

**5, 5, 5, 3.** After 5: the pile is `5`, and the median is 5. After 15: `5 15`, two middle numbers, the smaller is 5. After 1: `1 5 15`, the middle is 5. After 3: `1 3 5 15`, the two middle numbers are 3 and 5, and the smaller is 3. Each time the pile grew by **one** number and the middle had to be found again. A sorted pile gives the middle for free, and its price is **putting each new number in place**. This lecture keeps only as much order as the question needs: two halves, each a heap.

</details>

## Running Median: the middle of a stream

Numbers arrive one at a time. After each number, report the **median of all the numbers so far**. With an even count, the median is the **smaller** of the two middle numbers.

### By hand

The numbers are `2 7 4 1 8`. What are the five medians?

<details>
<summary>Answer</summary>

**2, 2, 4, 2, 4.** `2` gives 2. `2 7` gives the smaller middle, 2. `2 4 7` gives 4. `1 2 4 7` has the middle pair 2 and 4, so 2. `1 2 4 7 8` gives 4.

</details>

### Step 1: keep a sorted list

Keep every number so far in a sorted list. A new number goes in its place, and the numbers after it shift along. The median is the middle place. `moves` counts the shifts.

````carousel

```python
import bisect


def medians_slow(stream):
    # keep every number so far in a sorted list, and read the middle
    seen = []
    out = []
    moves = 0
    for v in stream:
        at = bisect.bisect_left(seen, v)
        moves += len(seen) - at  # the numbers after it shift along
        seen.insert(at, v)
        out.append(seen[(len(seen) - 1) // 2])
    return out, moves


out, moves = medians_slow([2, 7, 4, 1, 8])
print(" ".join(map(str, out)), "after", moves, "moves")

x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


for n in (2000, 20000):
    stream = [rnd(1000000) for _ in range(n)]
    print(n, "numbers:", medians_slow(stream)[1], "moves; a quarter of",
          n, "squared is", n * n // 4)
```

```text
2 2 4 2 4 after 4 moves
2000 numbers: 1024092 moves; a quarter of 2000 squared is 1000000
20000 numbers: 100432811 moves; a quarter of 20000 squared is 100000000
```

<!-- slide -->

```javascript
function mediansSlow(stream) {
  // keep every number so far in a sorted list, and read the middle
  const seen = [];
  const out = [];
  let moves = 0;
  for (const v of stream) {
    let lo = 0;
    let hi = seen.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (seen[mid] < v) lo = mid + 1;
      else hi = mid;
    }
    const at = lo;
    moves += seen.length - at; // the numbers after it shift along
    seen.splice(at, 0, v);
    out.push(seen[(seen.length - 1) >> 1]);
  }
  return [out, moves];
}

let [out, moves] = mediansSlow([2, 7, 4, 1, 8]);
console.log(out.join(" "), "after", moves, "moves");

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

for (const n of [2000, 20000]) {
  const stream = Array.from({ length: n }, () => rnd(1000000));
  console.log(n, "numbers:", mediansSlow(stream)[1],
    "moves; a quarter of", n, "squared is", Math.floor(n * n / 4));
}
```

```text
2 2 4 2 4 after 4 moves
2000 numbers: 1024092 moves; a quarter of 2000 squared is 1000000
20000 numbers: 100432811 moves; a quarter of 20000 squared is 100000000
```

````

The cost grows with the **square**: each number shifts about half of the numbers before it, so `n` numbers cost about a quarter of `n²` moves (1,024,092 for 2,000 numbers, and 100,432,811 for 20,000). For 100,000 numbers that is about **2,500,000,000**. The list keeps **everything** in order, and we only need the **middle**.

### Step 2: two halves

The median needs only **one number**: the largest of the smaller half. So keep two piles:

- the **lower half**, in a **max-heap**: the smaller numbers, with the largest on top;
- the **upper half**, in a **min-heap**: the larger numbers, with the smallest on top.

Two rules hold after every number:

1. **No number of the lower half is larger than a number of the upper half.**
2. The lower half has **the same count as the upper half, or one more.**

Then the median is the **top of the lower half**: one look. For a new number:

1. push it into the **lower half**;
2. move the **largest of the lower half** to the upper half. Rule 1 now holds whatever the number was: if it was large, it is the one that moves up; if it was small, the number that moves up was already no larger than the upper half;
3. if the upper half now has **more** numbers than the lower half, move its **smallest** back to the lower half. Rule 2 now holds.

That is 3 heap operations, and 2 more when a number moves back: at most 5, and each is at most `log2(n)` swaps.

<!-- play: two-heaps -->
````carousel

```python
import bisect
import heapq


def medians(stream):
    low = []   # the smaller half, as negatives: a max-heap
    high = []  # the larger half: a min-heap
    out = []
    ops = 0
    for v in stream:
        heapq.heappush(low, -v)
        # the largest of the smaller half moves up: now every number of
        # low is no larger than every number of high
        heapq.heappush(high, -heapq.heappop(low))
        ops += 3
        if len(high) > len(low):
            heapq.heappush(low, -heapq.heappop(high))
            ops += 2
        out.append(-low[0])  # low is never smaller than high
    return out, ops


def medians_slow(stream):
    seen = []
    out = []
    for v in stream:
        bisect.insort(seen, v)
        out.append(seen[(len(seen) - 1) // 2])
    return out


print(" ".join(map(str, medians([2, 7, 4, 1, 8])[0])))
print(" ".join(map(str, medians([5, 15, 1, 3])[0])))

x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


stream = [rnd(1000000) for _ in range(2000)]
print("2000 numbers, same as the slow way:",
      medians(stream)[0] == medians_slow(stream))

wrong = 0
for _ in range(300):
    stream = [rnd(30) for _ in range(rnd(12))]
    if medians(stream)[0] != medians_slow(stream):
        wrong += 1
print("300 random lists against the slow way:", wrong, "wrong")

n = 100000
stream = [rnd(1000000) for _ in range(n)]
out, ops = medians(stream)
print(n, "numbers:", ops, "heap operations,", ops // n, "for each number")
print("the last median is", out[-1])
```

```text
2 2 4 2 4
5 5 5 3
2000 numbers, same as the slow way: True
300 random lists against the slow way: 0 wrong
100000 numbers: 400000 heap operations, 4 for each number
the last median is 501577
```

<!-- slide -->

```javascript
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

function medians(stream) {
  const low = new Heap((p, q) => p > q); // the smaller half: a max-heap
  const high = new Heap(); // the larger half: a min-heap
  const out = [];
  let ops = 0;
  for (const v of stream) {
    low.push(v);
    // the largest of the smaller half moves up: now every number of
    // low is no larger than every number of high
    high.push(low.pop());
    ops += 3;
    if (high.size > low.size) {
      low.push(high.pop());
      ops += 2;
    }
    out.push(low.peek()); // low is never smaller than high
  }
  return [out, ops];
}

function mediansSlow(stream) {
  const seen = [];
  const out = [];
  for (const v of stream) {
    let at = 0;
    while (at < seen.length && seen[at] < v) at++;
    seen.splice(at, 0, v);
    out.push(seen[(seen.length - 1) >> 1]);
  }
  return out;
}

console.log(medians([2, 7, 4, 1, 8])[0].join(" "));
console.log(medians([5, 15, 1, 3])[0].join(" "));

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let stream = Array.from({ length: 2000 }, () => rnd(1000000));
const same = medians(stream)[0].join() === mediansSlow(stream).join();
console.log("2000 numbers, same as the slow way:", same ? "True" : "False");

let wrong = 0;
for (let t = 0; t < 300; t++) {
  const len = rnd(12);
  stream = Array.from({ length: len }, () => rnd(30));
  if (medians(stream)[0].join() !== mediansSlow(stream).join()) wrong++;
}
console.log("300 random lists against the slow way:", wrong, "wrong");

const n = 100000;
stream = Array.from({ length: n }, () => rnd(1000000));
const [out, ops] = medians(stream);
console.log(n, "numbers:", ops, "heap operations,", Math.floor(ops / n),
  "for each number");
console.log("the last median is", out[out.length - 1]);
```

```text
2 2 4 2 4
5 5 5 3
2000 numbers, same as the slow way: True
300 random lists against the slow way: 0 wrong
100000 numbers: 400000 heap operations, 4 for each number
the last median is 501577
```

````

For 100,000 numbers the two heaps do **400,000** operations (3 for each number, and 2 more for every second number) of at most 16 swaps each, against about 2,500,000,000 moves. The result was checked against the sorted list on 300 random lists: 0 wrong.

## K Places Apart: a list that is nearly sorted

A list has `n` numbers, and **every number is at most `b` places from the place it would have if the list were sorted**. Sort it.

### By hand

The list is `3 2 1 5 4` and `b` is 2. What is the sorted list, and which numbers can the first place of the answer come from?

<details>
<summary>Answer</summary>

**1 2 3 4 5.** The smallest number belongs at place 0, and it is at most 2 places away, so it is at place 0, 1 or 2: it is one of the **first 3 numbers**, `3 2 1`, and it is 1. Then the next smallest is one of the first 3 numbers that are left, `3 2` and the new `5`: it is 2. And so on: the next number of the answer is always one of the next **`b + 1`** numbers that have not been taken.

</details>

### Step 1: look at the next `b + 1` numbers every time

Keep a window of the next `b + 1` numbers. Take the smallest of the window by looking at every one, and let the next number of the list take its place. `looks` counts the looks.

````carousel

```python
def sort_scan(a, b):
    # the number that comes next is one of the next b + 1 numbers
    window = a[:b + 1]
    nxt = b + 1
    out = []
    looks = 0
    while window:
        best = 0
        for j in range(1, len(window)):  # look at every one of them
            looks += 1
            if window[j] < window[best]:
                best = j
        out.append(window[best])
        if nxt < len(a):
            window[best] = a[nxt]  # the next number takes its place
            nxt += 1
        else:
            window[best] = window[-1]
            window.pop()
    return out, looks


out, looks = sort_scan([3, 2, 1, 5, 4], 2)
print(" ".join(map(str, out)), "after", looks, "looks")

x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


def near_sorted(n, b):
    # sorted, then each block of b + 1 numbers shuffled inside itself
    a = sorted(rnd(1000000) for _ in range(n))
    for start in range(0, n, b + 1):
        block = a[start:start + b + 1]
        for i in range(len(block) - 1, 0, -1):
            j = rnd(i + 1)
            block[i], block[j] = block[j], block[i]
        a[start:start + b + 1] = block
    return a


a = near_sorted(20000, 100)
out, looks = sort_scan(a, 100)
print("20000 numbers, b = 100:", looks, "looks")
print("sorted:", out == sorted(a))
```

```text
1 2 3 4 5 after 7 looks
20000 numbers, b = 100: 1994950 looks
sorted: True
```

<!-- slide -->

```javascript
function sortScan(a, b) {
  // the number that comes next is one of the next b + 1 numbers
  const window = a.slice(0, b + 1);
  let nxt = b + 1;
  const out = [];
  let looks = 0;
  while (window.length) {
    let best = 0;
    for (let j = 1; j < window.length; j++) { // look at every one of them
      looks++;
      if (window[j] < window[best]) best = j;
    }
    out.push(window[best]);
    if (nxt < a.length) {
      window[best] = a[nxt]; // the next number takes its place
      nxt++;
    } else {
      window[best] = window[window.length - 1];
      window.pop();
    }
  }
  return [out, looks];
}

const [first, firstLooks] = sortScan([3, 2, 1, 5, 4], 2);
console.log(first.join(" "), "after", firstLooks, "looks");

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

function nearSorted(n, b) {
  // sorted, then each block of b + 1 numbers shuffled inside itself
  const a = Array.from({ length: n }, () => rnd(1000000))
    .sort((p, q) => p - q);
  for (let start = 0; start < n; start += b + 1) {
    const block = a.slice(start, start + b + 1);
    for (let i = block.length - 1; i > 0; i--) {
      const j = rnd(i + 1);
      [block[i], block[j]] = [block[j], block[i]];
    }
    a.splice(start, block.length, ...block);
  }
  return a;
}

const a = nearSorted(20000, 100);
const [out, looks] = sortScan(a, 100);
console.log("20000 numbers, b = 100:", looks, "looks");
const sorted = [...a].sort((p, q) => p - q);
console.log("sorted:", out.join() === sorted.join() ? "True" : "False");
```

```text
1 2 3 4 5 after 7 looks
20000 numbers, b = 100: 1994950 looks
sorted: True
```

````

Every number costs about `b` looks, so `n` numbers cost about `n × b`: 1,994,950 for 20,000 numbers and `b = 100`.

### Step 2: a heap of the window

The question each time is "which of the window is smallest?", and then **one** number leaves and **one** comes in. That is a min-heap of at most `b + 1` numbers: push each number, and when the heap has `b + 1` numbers, pop the smallest into the answer. At the end, pop what is left. The loop is the step before with the scan swapped for a heap, and it is checked against `sorted`.

````carousel

```python
import heapq


def sort_heap(a, b):
    # a heap of the next b + 1 numbers: its front is the one that comes next
    heap = []
    out = []
    ops = 0
    biggest = 0
    for v in a:
        heapq.heappush(heap, v)
        ops += 1
        biggest = max(biggest, len(heap))
        if len(heap) > b:  # b + 1 numbers are in: the front is final
            out.append(heapq.heappop(heap))
            ops += 1
    while heap:
        out.append(heapq.heappop(heap))
        ops += 1
    return out, ops, biggest


out, ops, _ = sort_heap([3, 2, 1, 5, 4], 2)
print(" ".join(map(str, out)), "after", ops, "heap operations")

x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


def near_sorted(n, b):
    # sorted, then each block of b + 1 numbers shuffled inside itself
    a = sorted(rnd(1000000) for _ in range(n))
    for start in range(0, n, b + 1):
        block = a[start:start + b + 1]
        for i in range(len(block) - 1, 0, -1):
            j = rnd(i + 1)
            block[i], block[j] = block[j], block[i]
        a[start:start + b + 1] = block
    return a


a = near_sorted(20000, 100)
out, ops, biggest = sort_heap(a, 100)
print("20000 numbers, b = 100:", ops, "heap operations;",
      "the heap never held more than", biggest)
print("sorted:", out == sorted(a))
print("at most", ops * ((100 + 1).bit_length() - 1), "swaps")

wrong = 0
for _ in range(300):
    b = rnd(5)
    a = near_sorted(rnd(30), b)
    if sort_heap(a, b)[0] != sorted(a):
        wrong += 1
print("300 random lists against sorted:", wrong, "wrong")
```

```text
1 2 3 4 5 after 10 heap operations
20000 numbers, b = 100: 40000 heap operations; the heap never held more than 101
sorted: True
at most 240000 swaps
300 random lists against sorted: 0 wrong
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

function sortHeap(a, b) {
  // a heap of the next b + 1 numbers: its front is the one that comes next
  const heap = new Heap();
  const out = [];
  let ops = 0;
  let biggest = 0;
  for (const v of a) {
    heap.push(v);
    ops++;
    biggest = Math.max(biggest, heap.size);
    if (heap.size > b) { // b + 1 numbers are in: the front is final
      out.push(heap.pop());
      ops++;
    }
  }
  while (heap.size) {
    out.push(heap.pop());
    ops++;
  }
  return [out, ops, biggest];
}

const [first, firstOps] = sortHeap([3, 2, 1, 5, 4], 2);
console.log(first.join(" "), "after", firstOps, "heap operations");

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

function nearSorted(n, b) {
  // sorted, then each block of b + 1 numbers shuffled inside itself
  const a = Array.from({ length: n }, () => rnd(1000000))
    .sort((p, q) => p - q);
  for (let start = 0; start < n; start += b + 1) {
    const block = a.slice(start, start + b + 1);
    for (let i = block.length - 1; i > 0; i--) {
      const j = rnd(i + 1);
      [block[i], block[j]] = [block[j], block[i]];
    }
    a.splice(start, block.length, ...block);
  }
  return a;
}

const sortedOf = (a) => [...a].sort((p, q) => p - q);

let a = nearSorted(20000, 100);
const [out, ops, biggest] = sortHeap(a, 100);
console.log("20000 numbers, b = 100:", ops, "heap operations;",
  "the heap never held more than", biggest);
const same = out.join() === sortedOf(a).join();
console.log("sorted:", same ? "True" : "False");
console.log("at most", ops * ((100 + 1).toString(2).length - 1), "swaps");

let wrong = 0;
for (let t = 0; t < 300; t++) {
  const b = rnd(5);
  a = nearSorted(rnd(30), b);
  if (sortHeap(a, b)[0].join() !== sortedOf(a).join()) wrong++;
}
console.log("300 random lists against sorted:", wrong, "wrong");
```

```text
1 2 3 4 5 after 10 heap operations
20000 numbers, b = 100: 40000 heap operations; the heap never held more than 101
sorted: True
at most 240000 swaps
300 random lists against sorted: 0 wrong
```

````

Every number is pushed once and popped once: `2n` heap operations, and each is at most `log2(b + 1)` swaps, which is 6 for `b = 100`. A sort of all 20,000 numbers needs about `n × log2(n)` = 285,754 comparisons, so for `b = 100` the two are about the same size, and the heap wins as `b` gets **smaller** (for `b = 10` it is at most 3 swaps for each of 40,000 operations). It also wins in **memory**: the heap holds 101 numbers, and a sort holds all 20,000, so a list that is too long to hold can be sorted as it is read. When `b` is `n - 1`, the loop is **heap sort**.

## Merge K Sorted Lists: the front of every list

There are `k` lists of numbers, each **already sorted**. Merge them into **one sorted list**.

### By hand

The lists are `[1, 4, 5]`, `[1, 3, 4]` and `[2, 6]`. What is the merged list?

<details>
<summary>Answer</summary>

**1 1 2 3 4 4 5 6.** The fronts are 1, 1 and 2. Take a 1 (the first list's, since the fronts tie). The fronts are now 4, 1 and 2: take the other 1. Then 2, then 3, then the two 4s, 5 and 6. Each time, the next number of the answer is the smallest of the **fronts**, because each list is sorted and nothing in a list is smaller than its front.

</details>

### Step 1: look at every front

Each time, look at the front of every list and take the smallest. `looks` counts the looks.

````carousel

```python
def merge_scan(lists):
    at = [0] * len(lists)
    total = sum(len(row) for row in lists)
    out = []
    looks = 0
    while len(out) < total:
        best = -1
        for i in range(len(lists)):  # look at the front of every list
            looks += 1
            if at[i] < len(lists[i]) and (
                    best == -1 or lists[i][at[i]] < lists[best][at[best]]):
                best = i
        out.append(lists[best][at[best]])
        at[best] += 1
    return out, looks


out, looks = merge_scan([[1, 4, 5], [1, 3, 4], [2, 6]])
print(" ".join(map(str, out)), "after", looks, "looks")

x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


def make_lists(k, size):
    return [sorted(rnd(1000000) for _ in range(size)) for _ in range(k)]


lists = make_lists(100, 200)
out, looks = merge_scan(lists)
print("100 lists of 200 numbers:", looks, "looks")
print("sorted:", out == sorted(v for row in lists for v in row))
print("1000 lists of 100 would take", 1000 * 100 * 1000, "looks")
```

```text
1 1 2 3 4 4 5 6 after 24 looks
100 lists of 200 numbers: 2000000 looks
sorted: True
1000 lists of 100 would take 100000000 looks
```

<!-- slide -->

```javascript
function mergeScan(lists) {
  const at = lists.map(() => 0);
  const total = lists.reduce((sum, row) => sum + row.length, 0);
  const out = [];
  let looks = 0;
  while (out.length < total) {
    let best = -1;
    for (let i = 0; i < lists.length; i++) { // the front of every list
      looks++;
      if (at[i] < lists[i].length && (
        best === -1 || lists[i][at[i]] < lists[best][at[best]])) best = i;
    }
    out.push(lists[best][at[best]]);
    at[best]++;
  }
  return [out, looks];
}

const [first, firstLooks] = mergeScan([[1, 4, 5], [1, 3, 4], [2, 6]]);
console.log(first.join(" "), "after", firstLooks, "looks");

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

function makeLists(k, size) {
  return Array.from({ length: k }, () =>
    Array.from({ length: size }, () => rnd(1000000))
      .sort((p, q) => p - q));
}

const lists = makeLists(100, 200);
const [out, looks] = mergeScan(lists);
console.log("100 lists of 200 numbers:", looks, "looks");
const all = lists.flat().sort((p, q) => p - q);
console.log("sorted:", out.join() === all.join() ? "True" : "False");
console.log("1000 lists of 100 would take", 1000 * 100 * 1000, "looks");
```

```text
1 1 2 3 4 4 5 6 after 24 looks
100 lists of 200 numbers: 2000000 looks
sorted: True
1000 lists of 100 would take 100000000 looks
```

````

Every number of the answer costs `k` looks, so `n` numbers cost **`n × k`**: 2,000,000 for 100 lists of 200 numbers, and 100,000,000 for 1,000 lists of 100.

### Step 2: a heap of the fronts

The question each time is "which front is smallest?", and then **one** front changes. Keep the fronts in a min-heap, each with the list it came from and its place in that list: `(number, list, place)`, so that a tie goes to the earlier list. Pop the smallest into the answer, and push the next number of **the same list**, if it has one. The heap never holds more than one number from each list, so it holds at most `k`.

<!-- play: k-way-merge -->
````carousel

```python
import heapq


def merge_heap(lists):
    # the heap holds the front of every list: (number, list, place in it)
    heap = []
    ops = 0
    for i, row in enumerate(lists):
        if row:
            heapq.heappush(heap, (row[0], i, 0))
            ops += 1
    out = []
    while heap:
        value, i, at = heapq.heappop(heap)
        out.append(value)
        ops += 1
        if at + 1 < len(lists[i]):  # its list shows its next number
            heapq.heappush(heap, (lists[i][at + 1], i, at + 1))
            ops += 1
    return out, ops


out, ops = merge_heap([[1, 4, 5], [1, 3, 4], [2, 6]])
print(" ".join(map(str, out)), "after", ops, "heap operations")

x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


def make_lists(k, size):
    return [sorted(rnd(1000000) for _ in range(size)) for _ in range(k)]


lists = make_lists(100, 200)
out, ops = merge_heap(lists)
print("100 lists of 200 numbers:", ops, "heap operations")
print("same as the slow way:", out == sorted(v for r in lists for v in r))

wrong = 0
for _ in range(300):
    lists = make_lists(rnd(6), rnd(5))
    if merge_heap(lists)[0] != sorted(v for r in lists for v in r):
        wrong += 1
print("300 random inputs against sorted:", wrong, "wrong")

lists = make_lists(1000, 100)
out, ops = merge_heap(lists)
print("1000 lists of 100 numbers:", ops, "heap operations, at most",
      ops * ((1000).bit_length() - 1), "swaps")
```

```text
1 1 2 3 4 4 5 6 after 16 heap operations
100 lists of 200 numbers: 40000 heap operations
same as the slow way: True
300 random inputs against sorted: 0 wrong
1000 lists of 100 numbers: 200000 heap operations, at most 1800000 swaps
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

function mergeHeap(lists) {
  // the heap holds the front of every list: [number, list, place in it]
  const heap = new Heap((p, q) =>
    p[0] < q[0] || (p[0] === q[0] && p[1] < q[1]));
  let ops = 0;
  lists.forEach((row, i) => {
    if (row.length) {
      heap.push([row[0], i, 0]);
      ops++;
    }
  });
  const out = [];
  while (heap.size) {
    const [value, i, at] = heap.pop();
    out.push(value);
    ops++;
    if (at + 1 < lists[i].length) { // its list shows its next number
      heap.push([lists[i][at + 1], i, at + 1]);
      ops++;
    }
  }
  return [out, ops];
}

const [first, firstOps] = mergeHeap([[1, 4, 5], [1, 3, 4], [2, 6]]);
console.log(first.join(" "), "after", firstOps, "heap operations");

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

function makeLists(k, size) {
  return Array.from({ length: k }, () =>
    Array.from({ length: size }, () => rnd(1000000))
      .sort((p, q) => p - q));
}

const sortedAll = (lists) => lists.flat().sort((p, q) => p - q);

let lists = makeLists(100, 200);
let [out, ops] = mergeHeap(lists);
console.log("100 lists of 200 numbers:", ops, "heap operations");
const same = out.join() === sortedAll(lists).join();
console.log("same as the slow way:", same ? "True" : "False");

let wrong = 0;
for (let t = 0; t < 300; t++) {
  const k = rnd(6);
  lists = makeLists(k, rnd(5));
  if (mergeHeap(lists)[0].join() !== sortedAll(lists).join()) wrong++;
}
console.log("300 random inputs against sorted:", wrong, "wrong");

lists = makeLists(1000, 100);
[out, ops] = mergeHeap(lists);
console.log("1000 lists of 100 numbers:", ops, "heap operations, at most",
  ops * ((1000).toString(2).length - 1), "swaps");
```

```text
1 1 2 3 4 4 5 6 after 16 heap operations
100 lists of 200 numbers: 40000 heap operations
same as the slow way: True
300 random inputs against sorted: 0 wrong
1000 lists of 100 numbers: 200000 heap operations, at most 1800000 swaps
```

````

Every number is pushed once and popped once, so `n` numbers cost **`2n`** heap operations of at most `log2(k)` swaps each: 200,000 operations for 1,000 lists of 100, and at most 1,800,000 swaps, against 100,000,000 looks. Python has this loop in its library as `heapq.merge`, and on the 100 lists above its answer is the same as the loop's. This is the merge step of an **external sort**: sort pieces that fit in memory, then merge the sorted pieces `k` at a time.

## N max pair combinations: the lists you never write down

Two lists `a` and `b` each have `n` numbers. Every pair, one number of each, has a **sum**. Return the `n` **largest sums**, largest first. A pair is chosen by its two places, so equal sums are kept.

### By hand

`a` is `1 4 2 3` and `b` is `2 5 1 6`. What are the 4 largest sums?

<details>
<summary>Answer</summary>

**10 9 9 8.** The largest number of each list is 4 and 6: 10. The next sums are `3 + 6 = 9` and `4 + 5 = 9`. Then `3 + 5 = 8` and `2 + 6 = 8`, and the answer takes one of them: **8**. There are 16 sums in all, and only the first 4 are wanted.

</details>

### Step 1: make every sum

Make all `n × n` sums, sort them, and take the first `n`.

````carousel

```python
def top_sums_slow(a, b):
    # every sum of one number of a and one number of b, sorted
    sums = [p + q for p in a for q in b]
    sums.sort(reverse=True)
    return sums[:len(a)], len(sums)


out, made = top_sums_slow([1, 4, 2, 3], [2, 5, 1, 6])
print(" ".join(map(str, out)), "from", made, "sums")

x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


for n in (100, 1000):
    a = [rnd(1000000) for _ in range(n)]
    b = [rnd(1000000) for _ in range(n)]
    out, made = top_sums_slow(a, b)
    print(n, "numbers in each:", made, "sums; the largest is", out[0],
          "and the last of the", n, "is", out[-1])
print("100000 numbers in each would make", 100000 * 100000, "sums")
```

```text
10 9 9 8 from 16 sums
100 numbers in each: 10000 sums; the largest is 1961512 and the last of the 100 is 1848147
1000 numbers in each: 1000000 sums; the largest is 1999586 and the last of the 1000 is 1960457
100000 numbers in each would make 10000000000 sums
```

<!-- slide -->

```javascript
function topSumsSlow(a, b) {
  // every sum of one number of a and one number of b, sorted
  const sums = [];
  for (const p of a) for (const q of b) sums.push(p + q);
  sums.sort((p, q) => q - p);
  return [sums.slice(0, a.length), sums.length];
}

let [out, made] = topSumsSlow([1, 4, 2, 3], [2, 5, 1, 6]);
console.log(out.join(" "), "from", made, "sums");

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

for (const n of [100, 1000]) {
  const a = Array.from({ length: n }, () => rnd(1000000));
  const b = Array.from({ length: n }, () => rnd(1000000));
  [out, made] = topSumsSlow(a, b);
  console.log(n, "numbers in each:", made, "sums; the largest is", out[0],
    "and the last of the", n, "is", out[n - 1]);
}
console.log("100000 numbers in each would make", 100000 * 100000, "sums");
```

```text
10 9 9 8 from 16 sums
100 numbers in each: 10000 sums; the largest is 1961512 and the last of the 100 is 1848147
1000 numbers in each: 1000000 sums; the largest is 1999586 and the last of the 1000 is 1960457
100000 numbers in each would make 10000000000 sums
```

````

It is right, and it makes `n²` sums to read `n` of them: 10,000,000,000 for 100,000 numbers each.

### Step 2: a heap of candidate pairs

Sort both lists **largest first**. Then the sum `a[i] + b[j]` is no larger than `a[i - 1] + b[j]` (the pair above it) and no larger than `a[i] + b[j - 1]` (the pair on its left). Each row `a[i] + b[0], a[i] + b[1], ...` is a **sorted list**, so the table of sums is `n` sorted lists, and the answer is the first `n` numbers of their merge: the same loop as the step before, with one difference. The lists are **never written down**: a pair `(i, j)` is only worked out when it goes into the heap.

The largest pair not yet taken always has the pair above it and the pair on its left already taken (they are no smaller), so it was put in when the later of those two came out: **it is already in the heap**. So:

1. start with the heap holding the pair `(0, 0)`;
2. pop the largest pair `(i, j)` into the answer;
3. push `(i + 1, j)` and `(i, j + 1)`, if they are inside the lists and **have not been pushed before**: the pair `(i + 1, j + 1)` has two parents, and the second one to come out would push it again. A set of the pairs pushed keeps each once. The key of a pair is `i * n + j`.

````carousel

```python
import heapq


def top_sums(a, b):
    n = len(a)
    a = sorted(a, reverse=True)
    b = sorted(b, reverse=True)
    # a max-heap of the sums that could be next: (-sum, i, j)
    heap = [(-(a[0] + b[0]), 0, 0)]
    seen = {0}  # the pair (i, j) is the key i * n + j
    out = []
    ops = 1
    while len(out) < n:
        total, i, j = heapq.heappop(heap)
        out.append(-total)
        ops += 1
        for ni, nj in ((i + 1, j), (i, j + 1)):
            if ni < n and nj < n and ni * n + nj not in seen:
                seen.add(ni * n + nj)
                heapq.heappush(heap, (-(a[ni] + b[nj]), ni, nj))
                ops += 1
    return out, ops


def top_sums_slow(a, b):
    sums = sorted((p + q for p in a for q in b), reverse=True)
    return sums[:len(a)]


out, ops = top_sums([1, 4, 2, 3], [2, 5, 1, 6])
print(" ".join(map(str, out)), "after", ops, "heap operations")

x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


a = [rnd(1000000) for _ in range(1000)]
b = [rnd(1000000) for _ in range(1000)]
out, ops = top_sums(a, b)
print("1000 numbers in each:", ops, "heap operations, not 1000000 sums")
print("same as the slow way:", out == top_sums_slow(a, b))

wrong = 0
for _ in range(300):
    n = 1 + rnd(7)
    a = [rnd(20) for _ in range(n)]
    b = [rnd(20) for _ in range(n)]
    if top_sums(a, b)[0] != top_sums_slow(a, b):
        wrong += 1
print("300 random inputs against the slow way:", wrong, "wrong")

n = 100000
a = [rnd(1000000) for _ in range(n)]
b = [rnd(1000000) for _ in range(n)]
out, ops = top_sums(a, b)
print(n, "numbers in each:", ops, "heap operations, not", n * n, "sums")
print("the largest sum is", out[0], "and the last of the", n, "is", out[-1])
```

```text
10 9 9 8 after 12 heap operations
1000 numbers in each: 2071 heap operations, not 1000000 sums
same as the slow way: True
300 random inputs against the slow way: 0 wrong
100000 numbers in each: 200649 heap operations, not 10000000000 sums
the largest sum is 1999990 and the last of the 100000 is 1995356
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

function topSums(a, b) {
  const n = a.length;
  a = [...a].sort((p, q) => q - p);
  b = [...b].sort((p, q) => q - p);
  // a max-heap of the sums that could be next: [sum, i, j]
  const heap = new Heap((p, q) => p[0] > q[0]);
  heap.push([a[0] + b[0], 0, 0]);
  const seen = new Set([0]); // the pair (i, j) is the key i * n + j
  const out = [];
  let ops = 1;
  while (out.length < n) {
    const [total, i, j] = heap.pop();
    out.push(total);
    ops++;
    for (const [ni, nj] of [[i + 1, j], [i, j + 1]]) {
      if (ni < n && nj < n && !seen.has(ni * n + nj)) {
        seen.add(ni * n + nj);
        heap.push([a[ni] + b[nj], ni, nj]);
        ops++;
      }
    }
  }
  return [out, ops];
}

function topSumsSlow(a, b) {
  const sums = [];
  for (const p of a) for (const q of b) sums.push(p + q);
  sums.sort((p, q) => q - p);
  return sums.slice(0, a.length);
}

let [out, ops] = topSums([1, 4, 2, 3], [2, 5, 1, 6]);
console.log(out.join(" "), "after", ops, "heap operations");

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let a = Array.from({ length: 1000 }, () => rnd(1000000));
let b = Array.from({ length: 1000 }, () => rnd(1000000));
[out, ops] = topSums(a, b);
console.log("1000 numbers in each:", ops,
  "heap operations, not 1000000 sums");
const same = out.join() === topSumsSlow(a, b).join();
console.log("same as the slow way:", same ? "True" : "False");

let wrong = 0;
for (let t = 0; t < 300; t++) {
  const len = 1 + rnd(7);
  a = Array.from({ length: len }, () => rnd(20));
  b = Array.from({ length: len }, () => rnd(20));
  if (topSums(a, b)[0].join() !== topSumsSlow(a, b).join()) wrong++;
}
console.log("300 random inputs against the slow way:", wrong, "wrong");

const n = 100000;
a = Array.from({ length: n }, () => rnd(1000000));
b = Array.from({ length: n }, () => rnd(1000000));
[out, ops] = topSums(a, b);
console.log(n, "numbers in each:", ops, "heap operations, not", n * n,
  "sums");
console.log("the largest sum is", out[0], "and the last of the", n, "is",
  out[n - 1]);
```

```text
10 9 9 8 after 12 heap operations
1000 numbers in each: 2071 heap operations, not 1000000 sums
same as the slow way: True
300 random inputs against the slow way: 0 wrong
100000 numbers in each: 200649 heap operations, not 10000000000 sums
the largest sum is 1999990 and the last of the 100000 is 1995356
```

````

For 100,000 numbers in each list, only **200,649** heap operations are needed. For 1,000 numbers in each list, the 1,000 largest of the 1,000,000 sums took 2,071.

## What you already know

- **The heap:** push, pop, and the best `b` of a stream. [Heaps 1](../09-heaps-1/README.md).
- **Merging two sorted runs:** the step of merge sort, which a heap of fronts generalises from 2 runs to `k`. [Sorting 2](../../04-advanced-dsa-1/13-sorting-2/README.md).
- **A window of the next few items:** the next `b + 1` numbers, as the window of the sliding-window lectures. [Queues and Deques](../02-queues-and-deques/README.md).
- **Counting the slow way:** write the cost of the scan before replacing it. [Time Complexity](../../02-problem-solving-foundations-1/04-time-complexity-1/README.md).

## The day's problems

- **Running Median:** the middle of a stream, with two heaps; new today. [Solve it](/practice/code/running-median/).
- **K Places Apart:** a nearly sorted list, with a heap of `b + 1`; new today. [Solve it](/practice/code/k-places-apart/).
- **N max pair combinations:** the `n` largest pair sums, with a heap of candidate pairs; new today. [Solve it](/practice/code/n-max-pair-combinations/).
- **Merge K Sorted Lists:** `k` lists with a heap of their fronts; already on the site. [Solve it](/practice/code/merge-k-sorted-lists/).

The map lists three more for this day, and they use the same tools: *Ath largest element* (after each number of a stream, the `a`-th largest so far: a min-heap of size `a`, whose top is the one to beat, as in [Heaps 1](../09-heaps-1/README.md)), *Minimum largest element* (a heap of what each element would become after one more addition) and *Special Median* (it asks about the median of the numbers before and after each place, which two heaps give). They are listed at the end of the page.

## Which tool?

| The problem says | Use | It costs |
|---|---|---|
| the middle of a stream, after every number | two heaps, a max-heap below and a min-heap above | `O(log n)` for each number |
| the middle of a list, once | `sorted` and the middle, or a partition | `O(n log n)` or `O(n)` on average |
| a list that is at most `b` places from sorted | a heap of `b + 1` numbers | `O(n log b)` |
| `k` sorted lists, merged | a heap of their fronts | `O(n log k)` |
| two sorted lists, merged | two pointers | `O(n)`: no heap needed |
| the `n` largest of a table whose rows and columns are sorted | a heap of candidates, with a set of what has been pushed | `O(n log n)` |
| the best `b` of a stream | a heap of size `b` of the opposite kind ([Heaps 1](../09-heaps-1/README.md)) | `O(n log b)` |

## A recipe

1. **Say what the candidates are:** the top of each half, the next `b + 1` numbers, the front of each list, the edge of a table.
2. **Say what an answer brings in:** the number that moves, the next number of the stream, the next number of the same list, the two neighbours of a pair.
3. **Pick the kind of heap** for the question: the smallest first is a min-heap, and the largest first is a max-heap (negatives in Python, a reversed test in JavaScript).
4. **Put what you need to find your way back in the entry:** `(number, list, place)` or `(sum, i, j)`, so that the next candidate can be worked out when an entry comes out.
5. **Stop a candidate from going in twice** when it has two ways in: a set of what has been pushed.
6. **Write the slow way first,** and check the heap against it on many small random inputs.
7. **Check an empty input, one number, equal numbers, and a list shorter than the window.**

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| The median of an even count | decide first which middle number is wanted (here the smaller), and read it from the lower half | averaging without saying how a half is rounded |
| A max-heap in Python | push `-value`, and negate what you read | assuming `heapq` has a max-heap |
| The two halves of a median | push into the lower half, lift its largest, and move back if the upper half is bigger | pushing into "the right half" by comparing with the median: it works, and it has more cases to get wrong |
| A heap of the next `b + 1` numbers | pop when the heap has **`b + 1`** numbers | `b` numbers: the smallest can be `b` places away, so it may not have arrived yet |
| The heap of fronts | `(number, list, place)`, so a tie goes to the earlier list | a bare number: you cannot tell which list to take the next number from |
| A pair that can be reached two ways | a set of the pairs pushed | pushing `(i + 1, j)` and `(i, j + 1)` every time: `(i + 1, j + 1)` is pushed twice and a sum is reported twice |
| A key for a pair `(i, j)` | `i * n + j` | an array `[i, j]` in a JavaScript `Set`: it is compared by identity, not by value, so the same pair is not found |
| A list that is only nearly sorted | a heap of `b + 1` | `sorted`, when the list does not fit in memory |
| Merging two lists | two pointers | a heap: it is right, and it costs a `log` for nothing |

## Cheat sheet

| When you see | Think |
|---|---|
| "the median after each number" | two heaps: a max-heap below, a min-heap above |
| "at most `b` places from its sorted place" | a heap of `b + 1` numbers |
| "`k` sorted lists" | a heap of their fronts |
| "the `n` largest sums of pairs of two lists" | sort both, then a heap of candidate pairs from `(0, 0)` |
| "the next one is among a few candidates" | a heap of the candidates |
| "an answer brings in its successors" | pop one, push its successors, once each |

```mermaid
flowchart TD
  Q["The next answer is among a few candidates"] --> A{"What are the candidates?"}
  A -->|"the middle of a stream"| M["Two heaps:<br>the top of the lower half"]
  A -->|"the next b + 1 numbers"| W["A heap of the window"]
  A -->|"the front of each list"| F["A heap of the fronts"]
  A -->|"the edge of a table"| T["A heap of pairs<br>and a set of those pushed"]
  M --> C["Push, move, balance"]
  W --> C2["Push, and pop when b + 1 are in"]
  F --> C3["Pop, and push the next of that list"]
  T --> C4["Pop (i, j), push its two neighbours once"]
  C --> D["Check an empty input, equal numbers,<br>and the slow way on small inputs"]
  C2 --> D
  C3 --> D
  C4 --> D
```

## Real-world examples

- **A live median.** A dashboard that shows the median response time of the requests so far can keep two heaps instead of sorting every request each time a new one arrives.
- **External sorting.** A file too big for memory is sorted in pieces that fit, and the sorted pieces are merged `k` at a time with a heap of fronts, which is the merge of this lecture.
- **Merging sorted files.** Many databases keep their data in sorted files and merge several of them into one, and the merge reads the front of each file and takes the smallest.
- **Events that arrive nearly in order.** Records whose timestamps are out of order by only a few places can be put in order as they stream in, with a heap of the next few: nothing has to be held but those few.
- **Best pairs.** "The cheapest ten combinations of a hotel and a flight" are the smallest sums of two sorted price lists, and the table of every combination never has to be made.

## Practice

### 1. By hand

The numbers `9 1 7` arrive. What are the three medians?

<details>
<summary>Answer</summary>

**9, 1, 7.** `9` gives 9. `1 9` has the two middle numbers 1 and 9, and the smaller is 1. `1 7 9` gives 7.

</details>

### 2. The halves

After the numbers `4 8 1 9 6` have arrived, which numbers are in the lower half and which in the upper half? What is the median?

<details>
<summary>Answer</summary>

Sorted, they are `1 4 6 8 9`. The lower half has the same count as the upper half or one more, so it has **3** numbers, the three smallest: **1, 4 and 6**. The upper half has **8 and 9**. The median is the top of the lower half, **6**.

</details>

### 3. Counting operations

How many heap operations does the running median take for 1,000 numbers?

<details>
<summary>Answer</summary>

Each number takes 3 operations, and every second number takes 2 more: `3 × 1000 + 2 × 500 =` **4,000**.

</details>

### 4. Nearly sorted

The list is `2 1 4 3` and `b` is 1. Which numbers does the heap hold at the start, and what is the answer?

<details>
<summary>Answer</summary>

The heap holds `b + 1 = 2` numbers: **2 and 1**. Pop 1. Push 4, and pop 2. Push 3, and pop 3. Pop 4. The answer is **1 2 3 4**.

</details>

### 5. Why `b + 1`

Why is the heap of `b + 1` numbers and not `b`?

<details>
<summary>Answer</summary>

The smallest number can be `b` places away from its sorted place, so for the first place of the answer it can be at place `b`, which is the `(b + 1)`-th number. With `b = 1` and the list `2 1`, a heap of 1 number would pop the 2 first, which is wrong.

</details>

### 6. Counting a merge

The lists are `[3, 9]`, `[1, 2]` and `[8]`. What is the merged list, and how many heap operations does the heap of fronts take?

<details>
<summary>Answer</summary>

**1 2 3 8 9**, in **10** heap operations: every one of the 5 numbers is pushed once and popped once.

</details>

### 7. The largest sums

`a` is `5 1` and `b` is `4 3`. What are the 2 largest sums?

<details>
<summary>Answer</summary>

**9 8.** The sums are `5 + 4 = 9`, `5 + 3 = 8`, `1 + 4 = 5` and `1 + 3 = 4`.

</details>

### 8. Find the bug

```text
pop (i, j) from the heap
push (i + 1, j)
push (i, j + 1)
```

The lists are `10 9 2 1 0` in both `a` and `b`, and the 5 largest sums are wanted. The loop gives `20 19 19 18 18`, but the answer is `20 19 19 18 12`. What is missing?

<details>
<summary>Answer</summary>

A **set of the pairs already pushed**. The pair `(1, 1)` is a neighbour of both `(0, 1)` and `(1, 0)`, so it is pushed twice, and its sum 18 comes out twice. With the set, each pair goes in once.

</details>

## Project: candidates and a heap

1. Write a `RunningMedian` class with `add(x)` and `median()`, and check it against a sorted list on 1,000 random streams.
2. Change the median so that an even count gives the **average** of the two middle numbers. Which of the two heaps decides, and what changes in the invariant?
3. Write the **median of a sliding window** of size `w`: a number must leave a heap when the window moves on. Think about how to remove a number from a heap without searching for it (a counter of what has left, and removal when it reaches the top).
4. Write an **external merge sort** that sorts a list of 1,000,000 numbers in pieces of 10,000, then merges the 100 sorted pieces with a heap of fronts.
5. Find the `k` **smallest sums of pairs** `a[i] + b[j]` for two sorted lists of different lengths, with a heap of candidates and a set.
6. Merge `k` lists in a **tournament**: merge the lists two at a time, then the results two at a time. Count the comparisons, and compare them with the heap of fronts.
7. A challenge: the `k`-th smallest number in a matrix whose rows and columns are sorted. Think of every row as a sorted list.

## Interview questions

> [!interview] "How do you find the median of a stream?"
> Two heaps. The lower half is a max-heap and the upper half a min-heap, the lower half having the same count or one more. A new number goes into the lower half, the largest of the lower half moves to the upper half, and if the upper half is now bigger its smallest moves back. The median is the top of the lower half (or the average of the two tops when the count is even and the average is wanted). `O(log n)` for each number, `O(1)` for the median.

> [!interview] "Sort an array in which every element is at most `k` places from its sorted place."
> A min-heap of the first `k + 1` elements. Pop the smallest into the answer, push the next element, and repeat; pop what is left at the end. `O(n log k)` time and `O(k)` memory. When `k` is 0 the list is sorted already, and when `k` is `n - 1` it is heap sort.

> [!interview] "Merge `k` sorted lists. What does it cost?"
> A min-heap of the front of each list, as `(number, list, place)`. Pop the smallest into the answer and push the next number of its list. Every number is pushed once and popped once, so `O(n log k)` for `n` numbers in all, and `O(k)` extra memory.

> [!interview] "Why not just merge the lists two at a time?"
> It is correct. Merging them one after the other, the first list is read again with every merge, which costs `O(n × k)`. Merging in pairs, like a tournament, costs `O(n log k)` too, and needs the intermediate lists in memory. The heap of fronts needs only `k` numbers.

> [!interview] "Find the `n` largest sums `a[i] + b[j]`."
> Sort both lists largest first. The largest sum is `a[0] + b[0]`. Put that pair in a max-heap. Pop `(i, j)`, and push `(i + 1, j)` and `(i, j + 1)` if they are in range and were not pushed before (a set). After `n` pops the heap has given the `n` largest sums: `O(n log n)` after the sort, never the `n²` sums.

## Quiz

1. In the two-heap running median, which heap holds the smaller half of the numbers?
   - A) A min-heap
   - B) A max-heap, so the largest of the smaller half is on top
   - C) A sorted list
   - D) A queue
2. Where is the median read from?
   - A) The top of the upper half
   - B) The average of the two tops, always
   - C) The top of the lower half (with an even count, the smaller of the two middle numbers)
   - D) The last number to arrive
3. What is done first with a new number?
   - A) It is pushed into the upper half
   - B) Both heaps are sorted
   - C) It is compared with the median and discarded if it is far away
   - D) It is pushed into the lower half, and then the largest of the lower half moves to the upper half
4. A list is at most `b` places from sorted. How many numbers does the heap hold?
   - A) `b`
   - B) `b + 1`
   - C) `n`
   - D) `2b`
5. What does sorting the list with that heap cost?
   - A) `O(n²)`
   - B) `O(n)` always
   - C) `O(n log b)`
   - D) `O(n × b)`
6. In a `k`-way merge, what does the heap hold?
   - A) The front number of each list that still has numbers
   - B) Every number of every list
   - C) The largest number of each list
   - D) The answer so far
7. How many heap operations does a `k`-way merge of `n` numbers take?
   - A) `n²`
   - B) `2n`: every number is pushed once and popped once
   - C) `n × k`
   - D) `k`
8. Why are both lists sorted largest first before the `n` largest pair sums are taken?
   - A) To save memory
   - B) So that the heap is a min-heap
   - C) So that the largest sum is `a[0] + b[0]`, and no pair is larger than the pair above it or the pair on its left
   - D) So that equal sums disappear

<details>
<summary>Show Answer Key</summary>

1. **B**: a max-heap, so its top is the largest number of the lower half, which is the median.
2. **C**: the top of the lower half.
3. **D**: into the lower half, then its largest moves up, so no number of the lower half is larger than one of the upper half.
4. **B**: `b + 1`, because the next number can be `b` places ahead.
5. **C**: `n` pushes and `n` pops on a heap of `b + 1` numbers.
6. **A**: the fronts, one for each list that is not finished.
7. **B**: `2n`, one push and one pop for every number.
8. **C**: the sums only get smaller going down and to the right, so the next largest is always a neighbour of one already taken.

</details>

For more practice, take the full quiz set [Heaps 2: the running median, a nearly sorted list, K-way merge, and the largest pair sums](/practice/quiz/heaps-2-the-running-median-a-nearly-sorted-list-k-way-merge-and-the-largest-pair-sums/) (16 questions).

## Glossary

- **Running median:** the median of the numbers so far, after each new number.
- **Lower half and upper half:** the smaller and the larger half of the numbers so far, in a max-heap and a min-heap.
- **Candidates:** the few numbers that could be the next answer, which a heap holds.
- **K-sorted list:** a list in which every number is at most `k` places from its place in the sorted list.
- **K-way merge:** merging `k` sorted lists into one, with a heap of their fronts.
- **Front:** the first number of a list that has not been taken.
- **External sort:** sorting data that does not fit in memory, by sorting pieces and merging them.
- **Frontier:** the pairs next to the ones already taken, which are the candidates for the next largest sum.

## Practice problems for this lecture

The problem map sets 7 coding problems for this lecture's day. Four are taught above (three are new, and Merge K Sorted Lists is on the site already), and three are still to come:

| Problem | Level | |
|---|---|---|
| Running Median: the middle of a stream | Intermediate | [Solve it now](/practice/code/running-median/) |
| K Places Apart: a nearly sorted list | Beginner | [Solve it now](/practice/code/k-places-apart/) |
| N max pair combinations: the largest sums of pairs | Intermediate | [Solve it now](/practice/code/n-max-pair-combinations/) |
| Merge K Sorted Lists: the front of every list | Advanced | [Solve it now](/practice/code/merge-k-sorted-lists/) |
| Ath largest element | Intermediate | *Soon* |
| Minimum largest element | Intermediate | *Soon* |
| Special Median | Intermediate | *Soon* |

The tests check the answers, not the method, and the big ones (100,000 numbers) are too big for the slow way. Write the slow way first and check the fast one against it on small inputs. For a practice quiz, take [Heaps 2: the running median, a nearly sorted list, K-way merge, and the largest pair sums](/practice/quiz/heaps-2-the-running-median-a-nearly-sorted-list-k-way-merge-and-the-largest-pair-sums/).

## Go deeper on the site

- [Heaps 1](../09-heaps-1/README.md): the heap, its swaps, and the best `b` of a stream
- [Sorting 2](../../04-advanced-dsa-1/13-sorting-2/README.md): merge sort, which merges two runs, as this lecture merges `k`
- [Queues and Deques](../02-queues-and-deques/README.md): the sliding window that the heap of `b + 1` stands in for
- [Greedy Algorithms](../11-greedy-algorithms/README.md): the next lecture, where a heap often makes the best choice
- The [problem map](/practice/problem-map/#lecture-69): this lecture's place in the program

## Further reading & sources

- [`heapq`: heap queue algorithm](https://docs.python.org/3/library/heapq.html) (Python documentation) - the heap to use in Python, and `heapq.merge`, which merges sorted inputs with a heap of their fronts.
- [K-way merge algorithm](https://en.wikipedia.org/wiki/K-way_merge_algorithm) (Wikipedia) - merging `k` sorted lists with a heap, and with a tournament, and what each costs.
- [External sorting](https://en.wikipedia.org/wiki/External_sorting) (Wikipedia) - sorting data that does not fit in memory, where the `k`-way merge is the second pass.
- [Binary heap](https://en.wikipedia.org/wiki/Binary_heap) (Wikipedia) - the heap of both lectures, stored in a list.

## Next

Previous: [Heaps 1](../09-heaps-1/README.md) · Next: [Greedy Algorithms](../11-greedy-algorithms/README.md) · Track overview: [Track: Advanced DSA 3](../README.md)
