# Sorting 3

<!-- hero: sorting -->
**Track 04: Advanced DSA 1 · Lecture 44 of 182 · Day 45** · Prerequisites: [Sorting 2](../13-sorting-2/README.md) (lecture 43): counting while merging, comparators and keys; [Sorting 1](../12-sorting-1/README.md) (lecture 42): merge sort and sorting as a tool; [Introduction to Sorting](../../03-problem-solving-foundations-2/01-introduction-to-sorting/README.md) (lecture 17): the sort of 0s, 1s and 2s with three pointers, which is the partition of this lecture

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/04-advanced-dsa-1/14-sorting-3.pdf) (9 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Quick sort:** partition the list around a pivot (smaller values before it, the rest after it, the pivot in its final place) and sort each side the same way. One partition is n − 1 comparisons, in place. A pivot that is always the last item costs 4,999,950,000 comparisons and 100,000 levels on a sorted list of 100,000; the middle item fixes sorted lists, three parts fix equal values, and a **random pivot** leaves no bad list: no more than about 2.2 million comparisons for any list of 100,000 tried here, and at most 12 levels deep when the smaller side is sorted first.
> 2. **Counting sort:** for whole numbers from 0 to k − 1, count each value and write them out: n + k steps and no comparisons, 201,000 steps for 100,000 values below 1,000, where a comparison sort needs about 1.66 million.
> 3. **Maximum Unsorted Subarray:** the shortest stretch whose sorting sorts the list begins where the list first differs from its sorted copy and ends where it last does; without a sort, a pass from the left (the last item smaller than the biggest so far) and a pass from the right (the last item bigger than the smallest so far) find it in 2n steps.
> 4. **Maximum & Minimum Magic:** pair up an even list. The biggest total of the differences is the top half of the sorted list minus the bottom half (the two ends paired), and the smallest pairs the neighbours (places 0 and 1, 2 and 3, ...). Trying every pairing is 654,729,075 ways for 20 items.
> 5. **Sum the Difference:** sort, and the item at place i is the biggest of 2^i choices and the smallest of 2^(n−1−i): it adds `a[i] × (2^i − 2^(n−1−i))`. Trying all 2^n − 1 choices is for n up to 20.

## Roadmap

Lecture 42 sorted with merges, which cost extra memory, and lecture 43 counted with them. This lecture builds the other fast sort, **quick sort**, which works **in place** by partitioning. It is the one sort here where the choices matter: which pivot, how many parts, which side to sort first. A fixed choice has a bad list, and the ladder goes through five versions of it, each fixing the list that broke the one before. Then a short step the other way, a sort that does **no comparing** at all (counting sort), and three problems that use a sort or the idea of one: the shortest stretch to sort, the pairs with the biggest and smallest total, and the sum of the biggest minus the smallest over all choices.

Each problem is taught the same way as in the last lectures, so that you can find the next one yourself: **by hand** on a tiny input, then **the slow way** with its cost counted, then **one change at a time**, each step checked against the one before, with the **finished version last**.

The four problems of the day: [Sum the Difference](/practice/code/sum-the-difference/) is on the site already (lecture 18 taught it with the contribution of each sorted item), and [QuickSort](/practice/code/quicksort/), [Maximum Unsorted Subarray](/practice/code/maximum-unsorted-subarray/) and [Maximum & Minimum Magic](/practice/code/maximum-minimum-magic/) are new. The map gives a one-line description of each and not its statement, so the statements on the site are our own. The kth smallest in O(n) on average, which Sorting 1 promised, is the same partition used on one side only: Project 7 below builds it.

After this lecture you will be able to:

- partition a list around a pivot in place, and write quick sort with a random pivot, three parts and the smaller side first
- say which list breaks which version of quick sort, and what the cost is
- sort whole numbers in a small range without comparing them
- find the shortest stretch to sort, and the biggest and smallest pairing totals, from the sorted order or without it

> [!key] Quick sort partitions a list around a pivot (smaller values before it, the rest after, the pivot in its final place) and sorts the two sides the same way: n − 1 comparisons for a partition, about n × log2(n) in all. A fixed pivot has a bad list, so pick it at random; split into smaller, equal and bigger so that equal values are never looked at again; and recurse on the smaller side first so that the stack stays log2(n) deep. Counting sort needs no comparisons for small whole numbers: n + k steps.

## A puzzle: a class by height

A teacher has a class of 8 children to put in a line by height, and no tape measure: she can only ask two children to stand back to back. She picks **one child**, the reference, and asks everyone else to stand back to back with that child: the shorter ones go to the left of the reference, the others to the right. Now the reference is **exactly where they belong** in the line. She does the same inside the left group, and inside the right group, and so on. When a group has one child or none, there is nothing left to do.

How many times does she ask two children to stand back to back for the first split? **7**: each of the other children once. What makes the whole sorting fast or slow is how **even** the two groups are: if the reference is the shortest child every time, the right group is always one child smaller than before. That is quick sort.

## QuickSort: partition, then the two sides

[QuickSort](/practice/code/quicksort/): sort a list of up to 100,000 values by partitioning around a pivot. The tests include the lists that break a careless quicksort: already sorted, in reverse order, all equal, and with only ten different values.

### By hand

Partition `[5, 2, 8, 1, 9, 3, 7, 4]` around the last item, 4: which values go before it, which after? Where is 4 at the end?

<details>
<summary>Answer</summary>

The values smaller than 4 are 2, 1 and 3, so they go before it, and 5, 8, 9 and 7 go after it. 4 ends at **place 3**, which is where it will be in the sorted list. For example `[2, 1, 3, 4, 9, 8, 7, 5]`: the order inside each side can differ, and that is fine.

</details>

### Step 1: one partition

Take the last item as the **pivot**. Walk along the other items. Keep every item smaller than the pivot at the front: `i` is where the next smaller item goes, and an item smaller than the pivot is swapped to place `i`. At the end swap the pivot into place `i`. Everything before it is smaller, everything after it is not, and the pivot is **in its final place**. One pass, n − 1 comparisons, no second list.

<!-- play: partition-pivot -->
````carousel

```python
# Step 1, one partition. Pick a pivot, the last item. Walk along the rest
# and keep every item smaller than the pivot at the front: i is where the
# next smaller item goes. At the end, swap the pivot into place i. Now
# everything before place i is smaller than the pivot, everything after
# it is not smaller, and the pivot is where it belongs in the sorted
# list. One pass: n - 1 comparisons.
def partition_last(a, lo, hi):
    pivot = a[hi]
    i = lo
    for j in range(lo, hi):
        if a[j] < pivot:
            a[i], a[j] = a[j], a[i]
            i += 1
    a[i], a[hi] = a[hi], a[i]
    return i


for a in ([5, 2, 8, 1, 9, 3, 7, 4], [1, 2, 3, 4, 5, 6, 7, 8],
          [4, 4, 4, 4, 4, 4, 4, 4]):
    pivot = a[-1]
    place = partition_last(a, 0, len(a) - 1)
    print(f"pivot {pivot}: {a}, place {place}: {place} left, "
          f"{len(a) - 1 - place} right")
```

```text
pivot 4: [2, 1, 3, 4, 9, 8, 7, 5], place 3: 3 left, 4 right
pivot 8: [1, 2, 3, 4, 5, 6, 7, 8], place 7: 7 left, 0 right
pivot 4: [4, 4, 4, 4, 4, 4, 4, 4], place 0: 0 left, 7 right
```

<!-- slide -->

```javascript
// Step 1, one partition. Pick a pivot, the last item. Walk along the rest
// and keep every item smaller than the pivot at the front: i is where the
// next smaller item goes. At the end, swap the pivot into place i. Now
// everything before place i is smaller than the pivot, everything after
// it is not smaller, and the pivot is where it belongs in the sorted
// list. One pass: n - 1 comparisons.
function partitionLast(a, lo, hi) {
  const pivot = a[hi];
  let i = lo;
  for (let j = lo; j < hi; j++) {
    if (a[j] < pivot) {
      [a[i], a[j]] = [a[j], a[i]];
      i += 1;
    }
  }
  [a[i], a[hi]] = [a[hi], a[i]];
  return i;
}

const show = (xs) => "[" + xs.join(", ") + "]";
const lists = [[5, 2, 8, 1, 9, 3, 7, 4], [1, 2, 3, 4, 5, 6, 7, 8],
  [4, 4, 4, 4, 4, 4, 4, 4]];
for (const a of lists) {
  const pivot = a[a.length - 1];
  const place = partitionLast(a, 0, a.length - 1);
  console.log(`pivot ${pivot}: ${show(a)}, place ${place}: ${place} left, `
    + `${a.length - 1 - place} right`);
}
```

```text
pivot 4: [2, 1, 3, 4, 9, 8, 7, 5], place 3: 3 left, 4 right
pivot 8: [1, 2, 3, 4, 5, 6, 7, 8], place 7: 7 left, 0 right
pivot 4: [4, 4, 4, 4, 4, 4, 4, 4], place 0: 0 left, 7 right
```

````

For the first list the pivot 4 ends at place 3 with 3 values on its left and 4 on its right. For the sorted list the pivot 8 ends at place 7: **7 values on the left and none on the right**. For the equal values the pivot ends at place 0: none on the left, and 7 on the right, since no value is smaller than an equal pivot. Those two lopsided splits are what the next steps are about.

### Step 2: quicksort with the last item as the pivot

Partition, and sort the two sides the same way, each on its own range of the list: a range of 0 or 1 items is sorted. Nothing to merge afterwards. We count the comparisons and how deep the recursion goes.

````carousel

```python
# Step 2, quicksort with the last item as the pivot. Partition, and sort
# the two sides the same way, each on its own range of the list: a range
# of 0 or 1 items is sorted. There is nothing to merge afterwards, and
# no second list: the partition did the work in place. We count the
# comparisons and how deep the recursion goes. The check is the built-in
# sort, on 300 random lists.
comparisons = 0
deepest = 0


def quicksort_last(a, lo, hi, depth=1):
    global comparisons, deepest
    deepest = max(deepest, depth)
    if lo >= hi:
        return
    pivot = a[hi]
    i = lo
    for j in range(lo, hi):
        comparisons += 1
        if a[j] < pivot:
            a[i], a[j] = a[j], a[i]
            i += 1
    a[i], a[hi] = a[hi], a[i]
    quicksort_last(a, lo, i - 1, depth + 1)
    quicksort_last(a, i + 1, hi, depth + 1)


def shuffled(n, seed):
    items = list(range(n))
    for i in range(n - 1, 0, -1):
        seed = (seed * 75 + 74) % 65537
        j = seed * 7919 % (i + 1)
        items[i], items[j] = items[j], items[i]
    return items


a = [5, 2, 8, 1, 9, 3, 7, 4]
quicksort_last(a, 0, len(a) - 1)
print(a, comparisons, "comparisons")
for name, items in (("shuffled", shuffled(1000, 1000)),
                    ("sorted", list(range(300)))):
    comparisons = deepest = 0
    quicksort_last(items, 0, len(items) - 1)
    print(f"n = {len(items)}, {name}: {comparisons} comparisons, "
          f"depth {deepest}")
print("n = 100000, sorted: 4999950000 comparisons, depth 100000")
seed = 4
wrong = 0
for _ in range(300):
    items = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(seed % 30):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 20)
    got = list(items)
    quicksort_last(got, 0, len(got) - 1)
    wrong += got != sorted(items)
print("300 random lists against sorted():", wrong, "wrong")
```

```text
[1, 2, 3, 4, 5, 7, 8, 9] 16 comparisons
n = 1000, shuffled: 9998 comparisons, depth 21
n = 300, sorted: 44850 comparisons, depth 300
n = 100000, sorted: 4999950000 comparisons, depth 100000
300 random lists against sorted(): 0 wrong
```

<!-- slide -->

```javascript
// Step 2, quicksort with the last item as the pivot. Partition, and sort
// the two sides the same way, each on its own range of the list: a range
// of 0 or 1 items is sorted. There is nothing to merge afterwards, and
// no second list: the partition did the work in place. We count the
// comparisons and how deep the recursion goes. The check is the built-in
// sort, on 300 random lists.
let comparisons = 0;
let deepest = 0;

function quicksortLast(a, lo, hi, depth = 1) {
  deepest = Math.max(deepest, depth);
  if (lo >= hi) return;
  const pivot = a[hi];
  let i = lo;
  for (let j = lo; j < hi; j++) {
    comparisons += 1;
    if (a[j] < pivot) {
      [a[i], a[j]] = [a[j], a[i]];
      i += 1;
    }
  }
  [a[i], a[hi]] = [a[hi], a[i]];
  quicksortLast(a, lo, i - 1, depth + 1);
  quicksortLast(a, i + 1, hi, depth + 1);
}

function shuffled(n, seed) {
  const items = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    seed = (seed * 75 + 74) % 65537;
    const j = (seed * 7919) % (i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

const byValue = (x, y) => x - y;
const show = (xs) => "[" + xs.join(", ") + "]";
const a = [5, 2, 8, 1, 9, 3, 7, 4];
quicksortLast(a, 0, a.length - 1);
console.log(show(a), comparisons, "comparisons");
const runs = [["shuffled", shuffled(1000, 1000)],
  ["sorted", Array.from({ length: 300 }, (_, i) => i)]];
for (const [name, items] of runs) {
  comparisons = deepest = 0;
  quicksortLast(items, 0, items.length - 1);
  console.log(`n = ${items.length}, ${name}: ${comparisons} comparisons, `
    + `depth ${deepest}`);
}
console.log("n = 100000, sorted: 4999950000 comparisons, depth 100000");
let seed = 4;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const items = [];
  seed = (seed * 75 + 74) % 65537;
  const size = seed % 30;
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push(seed % 20);
  }
  const got = [...items];
  quicksortLast(got, 0, got.length - 1);
  if (show(got) !== show([...items].sort(byValue))) wrong++;
}
console.log("300 random lists against sorted():", wrong, "wrong");
```

```text
[1, 2, 3, 4, 5, 7, 8, 9] 16 comparisons
n = 1000, shuffled: 9998 comparisons, depth 21
n = 300, sorted: 44850 comparisons, depth 300
n = 100000, sorted: 4999950000 comparisons, depth 100000
300 random lists against sorted(): 0 wrong
```

````

The list of eight takes 16 comparisons. A shuffled list of 1,000 takes **9,998** and goes 21 levels deep, about n × log2(n) = 9,966. But a list that is **already sorted** takes n × (n − 1) / 2 = 44,850 comparisons for 300 values and goes **300 levels deep**: every partition leaves one side empty and the other one smaller by one. For 100,000 values that is 4,999,950,000 comparisons and a recursion that is 100,000 deep, which is more than most languages allow. (Wikipedia says the same: taking the last item as the pivot gives O(n²) on already sorted arrays and on arrays of identical elements.)

### Step 3: a better pivot

Take the **middle** item as the pivot instead: swap it to the end and partition as before. A sorted list, or one in reverse order, now splits in half each time.

````carousel

```python
# Step 3, a better pivot. With the last item as pivot, a list that is
# already sorted (or in reverse order) leaves one side empty every time,
# so the sort costs n * (n - 1) / 2 comparisons and goes n levels deep.
# Take the item in the middle as the pivot instead: swap it to the end,
# and partition as before. A sorted list now splits in half each time.
# Step 2 is the check, and so is sorted().
comparisons = 0
deepest = 0


def quicksort_middle(a, lo, hi, depth=1):
    global comparisons, deepest
    deepest = max(deepest, depth)
    if lo >= hi:
        return
    middle = (lo + hi) // 2
    a[middle], a[hi] = a[hi], a[middle]
    pivot = a[hi]
    i = lo
    for j in range(lo, hi):
        comparisons += 1
        if a[j] < pivot:
            a[i], a[j] = a[j], a[i]
            i += 1
    a[i], a[hi] = a[hi], a[i]
    quicksort_middle(a, lo, i - 1, depth + 1)
    quicksort_middle(a, i + 1, hi, depth + 1)


def shuffled(n, seed):
    items = list(range(n))
    for i in range(n - 1, 0, -1):
        seed = (seed * 75 + 74) % 65537
        j = seed * 7919 % (i + 1)
        items[i], items[j] = items[j], items[i]
    return items


n = 100000
for name, items in (("shuffled", shuffled(n, n)),
                    ("sorted", list(range(n))),
                    ("reversed", list(range(n, 0, -1))),
                    ("all equal", [7] * 300)):
    comparisons = deepest = 0
    quicksort_middle(items, 0, len(items) - 1)
    print(f"n = {len(items)}, {name}: {comparisons} comparisons, "
          f"depth {deepest}")
seed = 4
wrong = 0
for _ in range(300):
    items = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(seed % 30):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 20)
    got = list(items)
    quicksort_middle(got, 0, len(got) - 1)
    wrong += got != sorted(items)
print("300 random lists against sorted():", wrong, "wrong")
```

```text
n = 100000, shuffled: 1979519 comparisons, depth 38
n = 100000, sorted: 1468946 comparisons, depth 17
n = 100000, reversed: 1513481 comparisons, depth 22
n = 300, all equal: 44850 comparisons, depth 300
300 random lists against sorted(): 0 wrong
```

<!-- slide -->

```javascript
// Step 3, a better pivot. With the last item as pivot, a list that is
// already sorted (or in reverse order) leaves one side empty every time,
// so the sort costs n * (n - 1) / 2 comparisons and goes n levels deep.
// Take the item in the middle as the pivot instead: swap it to the end,
// and partition as before. A sorted list now splits in half each time.
// Step 2 is the check, and so is sorted().
let comparisons = 0;
let deepest = 0;

function quicksortMiddle(a, lo, hi, depth = 1) {
  deepest = Math.max(deepest, depth);
  if (lo >= hi) return;
  const middle = Math.floor((lo + hi) / 2);
  [a[middle], a[hi]] = [a[hi], a[middle]];
  const pivot = a[hi];
  let i = lo;
  for (let j = lo; j < hi; j++) {
    comparisons += 1;
    if (a[j] < pivot) {
      [a[i], a[j]] = [a[j], a[i]];
      i += 1;
    }
  }
  [a[i], a[hi]] = [a[hi], a[i]];
  quicksortMiddle(a, lo, i - 1, depth + 1);
  quicksortMiddle(a, i + 1, hi, depth + 1);
}

function shuffled(n, seed) {
  const items = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    seed = (seed * 75 + 74) % 65537;
    const j = (seed * 7919) % (i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

const byValue = (x, y) => x - y;
const show = (xs) => "[" + xs.join(", ") + "]";
const n = 100000;
const runs = [["shuffled", shuffled(n, n)],
  ["sorted", Array.from({ length: n }, (_, i) => i)],
  ["reversed", Array.from({ length: n }, (_, i) => n - i)],
  ["all equal", Array(300).fill(7)]];
for (const [name, items] of runs) {
  comparisons = deepest = 0;
  quicksortMiddle(items, 0, items.length - 1);
  console.log(`n = ${items.length}, ${name}: ${comparisons} comparisons, `
    + `depth ${deepest}`);
}
let seed = 4;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const items = [];
  seed = (seed * 75 + 74) % 65537;
  const size = seed % 30;
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push(seed % 20);
  }
  const got = [...items];
  quicksortMiddle(got, 0, got.length - 1);
  if (show(got) !== show([...items].sort(byValue))) wrong++;
}
console.log("300 random lists against sorted():", wrong, "wrong");
```

```text
n = 100000, shuffled: 1979519 comparisons, depth 38
n = 100000, sorted: 1468946 comparisons, depth 17
n = 100000, reversed: 1513481 comparisons, depth 22
n = 300, all equal: 44850 comparisons, depth 300
300 random lists against sorted(): 0 wrong
```

````

For 100,000 values the sorted list takes 1,468,946 comparisons and goes 17 levels deep, the reversed list 1,513,481 and 22 levels, and the shuffled one 1,979,519 and 38. But the **equal** values are as bad as before: 300 equal values take 44,850 comparisons and 300 levels, because no value is smaller than an equal pivot, so one side is empty each time. The check is step 2, and sorted().

### Step 4: three ways

Split into **three** parts: smaller than the pivot, equal to it, bigger than it. The equal ones are in their final places and are never looked at again. This is the sort of 0s, 1s and 2s of lecture 17, the **Dutch national flag**, with the pivot in the place of 1: `lt` is where the next smaller item goes, `gt` where the next bigger one goes, and `i` is the item being looked at. (Wikipedia describes this as the way to handle repeated elements: a three-way partition groups the items less than the pivot, equal to it and greater than it.) One look at an item counts as one comparison here.

````carousel

```python
# Step 4, three ways. Equal items are the other bad case: with a list of
# equal items every item is "not smaller" than the pivot, so one side is
# empty each time, and the sort is quadratic again. Split into three
# parts instead: smaller than the pivot, equal to it, bigger than it. The
# equal ones are in their place and are never looked at again. This is
# the Dutch flag of lecture 17, with the pivot in place of 1: lt is
# where the next smaller item goes, gt where the next bigger one goes,
# and i is the item being looked at. One look at an item counts as one
# comparison. Step 3 is the check, and so is sorted().
comparisons = 0
deepest = 0


def quicksort_three(a, lo, hi, depth=1):
    global comparisons, deepest
    deepest = max(deepest, depth)
    if lo >= hi:
        return
    pivot = a[(lo + hi) // 2]
    lt, i, gt = lo, lo, hi
    while i <= gt:
        comparisons += 1
        if a[i] < pivot:
            a[lt], a[i] = a[i], a[lt]
            lt += 1
            i += 1
        elif a[i] > pivot:
            a[i], a[gt] = a[gt], a[i]
            gt -= 1
        else:
            i += 1
    quicksort_three(a, lo, lt - 1, depth + 1)
    quicksort_three(a, gt + 1, hi, depth + 1)


def shuffled(n, seed):
    items = list(range(n))
    for i in range(n - 1, 0, -1):
        seed = (seed * 75 + 74) % 65537
        j = seed * 7919 % (i + 1)
        items[i], items[j] = items[j], items[i]
    return items


n = 100000
for name, items in (("shuffled", shuffled(n, n)),
                    ("all equal", [7] * n),
                    ("10 values", [k % 10 for k in range(n)])):
    comparisons = deepest = 0
    quicksort_three(items, 0, len(items) - 1)
    print(f"n = {len(items)}, {name}: {comparisons} comparisons, "
          f"depth {deepest}")
seed = 4
wrong = 0
for _ in range(300):
    items = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(seed % 30):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 8)
    got = list(items)
    quicksort_three(got, 0, len(got) - 1)
    wrong += got != sorted(items)
print("300 random lists with repeats against sorted():", wrong, "wrong")
```

```text
n = 100000, shuffled: 2015087 comparisons, depth 37
n = 100000, all equal: 100000 comparisons, depth 2
n = 100000, 10 values: 550000 comparisons, depth 11
300 random lists with repeats against sorted(): 0 wrong
```

<!-- slide -->

```javascript
// Step 4, three ways. Equal items are the other bad case: with a list of
// equal items every item is "not smaller" than the pivot, so one side is
// empty each time, and the sort is quadratic again. Split into three
// parts instead: smaller than the pivot, equal to it, bigger than it. The
// equal ones are in their place and are never looked at again. This is
// the Dutch flag of lecture 17, with the pivot in place of 1: lt is
// where the next smaller item goes, gt where the next bigger one goes,
// and i is the item being looked at. One look at an item counts as one
// comparison. Step 3 is the check, and so is sorted().
let comparisons = 0;
let deepest = 0;

function quicksortThree(a, lo, hi, depth = 1) {
  deepest = Math.max(deepest, depth);
  if (lo >= hi) return;
  const pivot = a[Math.floor((lo + hi) / 2)];
  let lt = lo;
  let i = lo;
  let gt = hi;
  while (i <= gt) {
    comparisons += 1;
    if (a[i] < pivot) {
      [a[lt], a[i]] = [a[i], a[lt]];
      lt += 1;
      i += 1;
    } else if (a[i] > pivot) {
      [a[i], a[gt]] = [a[gt], a[i]];
      gt -= 1;
    } else {
      i += 1;
    }
  }
  quicksortThree(a, lo, lt - 1, depth + 1);
  quicksortThree(a, gt + 1, hi, depth + 1);
}

function shuffled(n, seed) {
  const items = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    seed = (seed * 75 + 74) % 65537;
    const j = (seed * 7919) % (i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

const byValue = (x, y) => x - y;
const show = (xs) => "[" + xs.join(", ") + "]";
const n = 100000;
const runs = [["shuffled", shuffled(n, n)], ["all equal", Array(n).fill(7)],
  ["10 values", Array.from({ length: n }, (_, k) => k % 10)]];
for (const [name, items] of runs) {
  comparisons = deepest = 0;
  quicksortThree(items, 0, items.length - 1);
  console.log(`n = ${items.length}, ${name}: ${comparisons} comparisons, `
    + `depth ${deepest}`);
}
let seed = 4;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const items = [];
  seed = (seed * 75 + 74) % 65537;
  const size = seed % 30;
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push(seed % 8);
  }
  const got = [...items];
  quicksortThree(got, 0, got.length - 1);
  if (show(got) !== show([...items].sort(byValue))) wrong++;
}
console.log("300 random lists with repeats against sorted():", wrong,
  "wrong");
```

```text
n = 100000, shuffled: 2015087 comparisons, depth 37
n = 100000, all equal: 100000 comparisons, depth 2
n = 100000, 10 values: 550000 comparisons, depth 11
300 random lists with repeats against sorted(): 0 wrong
```

````

100,000 equal values now take **100,000** comparisons and 2 levels: one partition puts them all in the middle part. Ten different values take 550,000. The check is step 3, and sorted().

### Step 5: a random pivot, and the smaller side first

Any **fixed** rule for the pivot (first, last, middle) has a list that makes it quadratic, and someone can send that list. A pivot chosen **at random** has no bad list: the expected number of comparisons is about 1.39 × n × log2(n) (Wikipedia gives C(n) = 2 n ln n ≈ 1.39 n log2 n for the average) for **every** list. And one more change keeps the stack small: sort the **smaller** side with a call and **loop** on the bigger one, so a call is never made on more than half of the range, and the recursion is at most log2(n) deep however the pivots fall. (Wikipedia: to make sure at most O(log n) space is used, recur first into the smaller side of the partition.)

````carousel

```python
# Step 5, the finished version: a random pivot, and the smaller side
# first. Any fixed rule for the pivot (first, last, middle) has a list
# that makes it quadratic, and someone can send that list. A pivot chosen
# at random has no bad list: the expected number of comparisons is about
# 1.39 * n * log2(n) for every list. And the sort calls itself only on
# the smaller side and loops on the bigger one, so the recursion is at
# most log2(n) deep however the pivots fall. Step 4 is the check.
seed = 12345
comparisons = 0
deepest = 0


def random_below(count):
    global seed
    seed = seed * 48271 % 2147483647
    return seed % count


def quicksort(a, lo, hi, depth=1):
    global comparisons, deepest
    deepest = max(deepest, depth)
    while lo < hi:
        pivot = a[lo + random_below(hi - lo + 1)]
        lt, i, gt = lo, lo, hi
        while i <= gt:
            comparisons += 1
            if a[i] < pivot:
                a[lt], a[i] = a[i], a[lt]
                lt += 1
                i += 1
            elif a[i] > pivot:
                a[i], a[gt] = a[gt], a[i]
                gt -= 1
            else:
                i += 1
        if lt - lo < hi - gt:
            quicksort(a, lo, lt - 1, depth + 1)
            lo = gt + 1
        else:
            quicksort(a, gt + 1, hi, depth + 1)
            hi = lt - 1


def shuffled(n, seed):
    items = list(range(n))
    for i in range(n - 1, 0, -1):
        seed = (seed * 75 + 74) % 65537
        j = seed * 7919 % (i + 1)
        items[i], items[j] = items[j], items[i]
    return items


n = 100000
for name, items in (("shuffled", shuffled(n, n)),
                    ("sorted", list(range(n))),
                    ("reversed", list(range(n, 0, -1))),
                    ("all equal", [7] * n),
                    ("10 values", [k % 10 for k in range(n)])):
    comparisons = deepest = 0
    quicksort(items, 0, len(items) - 1)
    ok = items == sorted(items)
    print(f"n = {len(items)}, {name}: {comparisons} comparisons, "
          f"depth {deepest}, sorted: {ok}")
wrong = 0
state = 4
for _ in range(300):
    items = []
    state = (state * 75 + 74) % 65537
    for _ in range(state % 30):
        state = (state * 75 + 74) % 65537
        items.append(state % 8)
    got = list(items)
    quicksort(got, 0, len(got) - 1)
    wrong += got != sorted(items)
print("300 random lists with repeats against sorted():", wrong, "wrong")
```

```text
n = 100000, shuffled: 2126553 comparisons, depth 11, sorted: True
n = 100000, sorted: 2197491 comparisons, depth 11, sorted: True
n = 100000, reversed: 2000051 comparisons, depth 12, sorted: True
n = 100000, all equal: 100000 comparisons, depth 2, sorted: True
n = 100000, 10 values: 390000 comparisons, depth 3, sorted: True
300 random lists with repeats against sorted(): 0 wrong
```

<!-- slide -->

```javascript
// Step 5, the finished version: a random pivot, and the smaller side
// first. Any fixed rule for the pivot (first, last, middle) has a list
// that makes it quadratic, and someone can send that list. A pivot chosen
// at random has no bad list: the expected number of comparisons is about
// 1.39 * n * log2(n) for every list. And the sort calls itself only on
// the smaller side and loops on the bigger one, so the recursion is at
// most log2(n) deep however the pivots fall. Step 4 is the check.
let seed = 12345;
let comparisons = 0;
let deepest = 0;

function randomBelow(count) {
  seed = (seed * 48271) % 2147483647;
  return seed % count;
}

function quicksort(a, lo, hi, depth = 1) {
  deepest = Math.max(deepest, depth);
  while (lo < hi) {
    const pivot = a[lo + randomBelow(hi - lo + 1)];
    let lt = lo;
    let i = lo;
    let gt = hi;
    while (i <= gt) {
      comparisons += 1;
      if (a[i] < pivot) {
        [a[lt], a[i]] = [a[i], a[lt]];
        lt += 1;
        i += 1;
      } else if (a[i] > pivot) {
        [a[i], a[gt]] = [a[gt], a[i]];
        gt -= 1;
      } else {
        i += 1;
      }
    }
    if (lt - lo < hi - gt) {
      quicksort(a, lo, lt - 1, depth + 1);
      lo = gt + 1;
    } else {
      quicksort(a, gt + 1, hi, depth + 1);
      hi = lt - 1;
    }
  }
}

function shuffled(n, start) {
  const items = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    start = (start * 75 + 74) % 65537;
    const j = (start * 7919) % (i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

const byValue = (x, y) => x - y;
const show = (xs) => "[" + xs.join(", ") + "]";
const py = (v) => (v ? "True" : "False");
const n = 100000;
const runs = [["shuffled", shuffled(n, n)],
  ["sorted", Array.from({ length: n }, (_, i) => i)],
  ["reversed", Array.from({ length: n }, (_, i) => n - i)],
  ["all equal", Array(n).fill(7)],
  ["10 values", Array.from({ length: n }, (_, k) => k % 10)]];
for (const [name, items] of runs) {
  comparisons = deepest = 0;
  quicksort(items, 0, items.length - 1);
  const ok = items.every((x, i) => i === 0 || items[i - 1] <= x);
  console.log(`n = ${items.length}, ${name}: ${comparisons} comparisons, `
    + `depth ${deepest}, sorted: ${py(ok)}`);
}
let wrong = 0;
let state = 4;
for (let t = 0; t < 300; t++) {
  const items = [];
  state = (state * 75 + 74) % 65537;
  const size = state % 30;
  for (let k = 0; k < size; k++) {
    state = (state * 75 + 74) % 65537;
    items.push(state % 8);
  }
  const got = [...items];
  quicksort(got, 0, got.length - 1);
  if (show(got) !== show([...items].sort(byValue))) wrong++;
}
console.log("300 random lists with repeats against sorted():", wrong,
  "wrong");
```

```text
n = 100000, shuffled: 2126553 comparisons, depth 11, sorted: True
n = 100000, sorted: 2197491 comparisons, depth 11, sorted: True
n = 100000, reversed: 2000051 comparisons, depth 12, sorted: True
n = 100000, all equal: 100000 comparisons, depth 2, sorted: True
n = 100000, 10 values: 390000 comparisons, depth 3, sorted: True
300 random lists with repeats against sorted(): 0 wrong
```

````

For 100,000 values, every list gets about 2 million comparisons (at most 2.2 million here) and **at most 12 levels**: shuffled 2,126,553, sorted 2,197,491, reversed 2,000,051, all equal 100,000 and ten values 390,000. Every list comes out sorted, and the 300 random lists agree with sorted(). The price against merge sort is that this sort is **not stable** (equal items can change places), and the gain is that it needs no second list.

## Counting sort: no comparisons at all

There is no problem of the day for it on the site: it is the other end of the story. A sort that **compares** two items at a time needs about n × log2(n) comparisons at the least. When the values are **whole numbers in a small range**, it can skip the comparing.

### By hand

Sort `[3, 0, 2, 3, 1, 0, 3]`, whose values are from 0 to 3, by counting how many times each value occurs.

<details>
<summary>Answer</summary>

The counts are 0 twice, 1 once, 2 once and 3 three times, so the sorted list is **[0, 0, 1, 2, 3, 3, 3]**: write each value out as many times as it was counted.

</details>

### Step 1: count, and write out

Make a list of k counters, one for each value from 0 to k − 1. Walk along the items and add 1 to the counter of each. Then walk along the counters and write each value out as many times as it was counted. It is n steps to count and k + n to write out.

````carousel

```python
# Sorting without comparing: counting sort. A sort that works by comparing
# two items needs about n * log2(n) comparisons at the least. But if the
# values are whole numbers from 0 to k - 1 with k small, we do not have to
# compare at all: count how many times each value occurs, then write each
# value out as many times as it was counted. n steps to count, and k + n
# to write out. The check is sorted().
def counting_sort(a, k):
    counts = [0] * k
    for x in a:
        counts[x] += 1
    out = []
    for value in range(k):
        out += [value] * counts[value]
    return out


def shuffled(n, seed):
    items = list(range(n))
    for i in range(n - 1, 0, -1):
        seed = (seed * 75 + 74) % 65537
        j = seed * 7919 % (i + 1)
        items[i], items[j] = items[j], items[i]
    return items


print(counting_sort([3, 0, 2, 3, 1, 0, 3], 4))
n = 100000
items = [x % 1000 for x in shuffled(n, n)]
print(f"n = {n}, values below 1000: {n + n + 1000} steps, against about "
      f"{round(n * 16.6)} comparisons")
print("sorted like sorted():", counting_sort(items, 1000) == sorted(items))
seed = 4
wrong = 0
for _ in range(300):
    items = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(seed % 40):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 12)
    wrong += counting_sort(items, 12) != sorted(items)
print("300 random lists against sorted():", wrong, "wrong")
```

```text
[0, 0, 1, 2, 3, 3, 3]
n = 100000, values below 1000: 201000 steps, against about 1660000 comparisons
sorted like sorted(): True
300 random lists against sorted(): 0 wrong
```

<!-- slide -->

```javascript
// Sorting without comparing: counting sort. A sort that works by comparing
// two items needs about n * log2(n) comparisons at the least. But if the
// values are whole numbers from 0 to k - 1 with k small, we do not have to
// compare at all: count how many times each value occurs, then write each
// value out as many times as it was counted. n steps to count, and k + n
// to write out. The check is sorted().
function countingSort(a, k) {
  const counts = Array(k).fill(0);
  for (const x of a) counts[x] += 1;
  const out = [];
  for (let value = 0; value < k; value++) {
    for (let c = 0; c < counts[value]; c++) out.push(value);
  }
  return out;
}

function shuffled(n, seed) {
  const items = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    seed = (seed * 75 + 74) % 65537;
    const j = (seed * 7919) % (i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

const byValue = (x, y) => x - y;
const same = (p, q) => p.length === q.length
  && p.every((x, i) => x === q[i]);
const py = (v) => (v ? "True" : "False");
console.log("[" + countingSort([3, 0, 2, 3, 1, 0, 3], 4).join(", ") + "]");
const n = 100000;
const items = shuffled(n, n).map((x) => x % 1000);
console.log(`n = ${n}, values below 1000: ${n + n + 1000} steps, `
  + `against about ${Math.round(n * 16.6)} comparisons`);
console.log("sorted like sorted():",
  py(same(countingSort(items, 1000), [...items].sort(byValue))));
let seed = 4;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const list = [];
  seed = (seed * 75 + 74) % 65537;
  const size = seed % 40;
  for (let c = 0; c < size; c++) {
    seed = (seed * 75 + 74) % 65537;
    list.push(seed % 12);
  }
  if (!same(countingSort(list, 12), [...list].sort(byValue))) wrong++;
}
console.log("300 random lists against sorted():", wrong, "wrong");
```

```text
[0, 0, 1, 2, 3, 3, 3]
n = 100000, values below 1000: 201000 steps, against about 1660000 comparisons
sorted like sorted(): True
300 random lists against sorted(): 0 wrong
```

````

For 100,000 values below 1,000 it takes about 201,000 steps, where a comparison sort needs about 1.66 million comparisons. It works only while k is small: a range of a billion values would need a billion counters. (Wikipedia: counting sort runs in O(n + k), is not a comparison sort, so the n × log2(n) bound does not apply to it, and it is efficient when the range of keys is not significantly bigger than the number of items; radix sort uses it for bigger numbers, one digit at a time.) The check is sorted(), for 300 random lists.

## Maximum Unsorted Subarray: what has to move

[Maximum Unsorted Subarray](/practice/code/maximum-unsorted-subarray/): find the **shortest** stretch `nums[start .. end]` such that sorting **only that stretch** sorts the whole list. Return `[start, end]`, or `[-1]` if the list is already in order. Equal values are in order.

### By hand

What is the stretch for `[1, 5, 3, 4, 2, 6]`? Which items are already in their final places?

<details>
<summary>Answer</summary>

**[1, 4]**: the items 5, 3, 4, 2. The 1 at the start and the 6 at the end are already where they belong in the sorted list `1, 2, 3, 4, 5, 6`, and sorting the stretch in the middle finishes the job.

</details>

### Step 1: try every stretch

Try every stretch, the shortest first: sort a copy of it into the list, and look at whether the whole list is in order. We count the stretches tried.

````carousel

```python
# Step 1, the slow way: Maximum Unsorted Subarray. Find the shortest
# stretch of the list that, once sorted, makes the whole list sorted.
# Try every stretch, shortest first: sort a copy of it into the list and
# look at whether the whole list is in order. We count the stretches
# tried. [-1] means the list is already sorted.
def shortest_by_trying(a):
    n = len(a)
    if a == sorted(a):
        return [-1], 0
    tried = 0
    for length in range(2, n + 1):
        for lo in range(n - length + 1):
            tried += 1
            hi = lo + length - 1
            b = a[:lo] + sorted(a[lo:hi + 1]) + a[hi + 1:]
            if all(b[i] <= b[i + 1] for i in range(n - 1)):
                return [lo, hi], tried
    return None


for a in [[1, 3, 2, 4, 5], [1, 2, 3], [2, 1], [1, 5, 3, 4, 2, 6],
          [1, 3, 3, 2, 2, 5], [4, 3, 2, 1]]:
    print(f"{str(a):22s} -> {shortest_by_trying(a)}")
n = 100000
print(f"n = {n}: up to {n * (n - 1) // 2} stretches, each sorted")
```

```text
[1, 3, 2, 4, 5]        -> ([1, 2], 2)
[1, 2, 3]              -> ([-1], 0)
[2, 1]                 -> ([0, 1], 1)
[1, 5, 3, 4, 2, 6]     -> ([1, 4], 11)
[1, 3, 3, 2, 2, 5]     -> ([1, 4], 11)
[4, 3, 2, 1]           -> ([0, 3], 6)
n = 100000: up to 4999950000 stretches, each sorted
```

<!-- slide -->

```javascript
// Step 1, the slow way: Maximum Unsorted Subarray. Find the shortest
// stretch of the list that, once sorted, makes the whole list sorted.
// Try every stretch, shortest first: sort a copy of it into the list and
// look at whether the whole list is in order. We count the stretches
// tried. [-1] means the list is already sorted.
const byValue = (x, y) => x - y;
const isSorted = (b) => b.every((x, i) => i === 0 || b[i - 1] <= x);

function shortestByTrying(a) {
  const n = a.length;
  if (isSorted(a)) return "([-1], 0)";
  let tried = 0;
  for (let length = 2; length <= n; length++) {
    for (let lo = 0; lo + length <= n; lo++) {
      tried += 1;
      const hi = lo + length - 1;
      const middle = a.slice(lo, hi + 1).sort(byValue);
      const b = [...a.slice(0, lo), ...middle, ...a.slice(hi + 1)];
      if (isSorted(b)) return `([${lo}, ${hi}], ${tried})`;
    }
  }
  return null;
}

const cases = [[1, 3, 2, 4, 5], [1, 2, 3], [2, 1], [1, 5, 3, 4, 2, 6],
  [1, 3, 3, 2, 2, 5], [4, 3, 2, 1]];
for (const a of cases) {
  const name = "[" + a.join(", ") + "]";
  console.log(`${name.padEnd(22)} -> ${shortestByTrying(a)}`);
}
const n = 100000;
console.log(`n = ${n}: up to ${(n * (n - 1)) / 2} stretches, each sorted`);
```

```text
[1, 3, 2, 4, 5]        -> ([1, 2], 2)
[1, 2, 3]              -> ([-1], 0)
[2, 1]                 -> ([0, 1], 1)
[1, 5, 3, 4, 2, 6]     -> ([1, 4], 11)
[1, 3, 3, 2, 2, 5]     -> ([1, 4], 11)
[4, 3, 2, 1]           -> ([0, 3], 6)
n = 100000: up to 4999950000 stretches, each sorted
```

````

It is right, but the list `[1, 5, 3, 4, 2, 6]` already needs 11 stretches tried, and a list of 100,000 values has up to 4,999,950,000 of them, each one sorted.

### Step 2: sort a copy, and compare

The items before the unsorted stretch are already where they belong in the sorted list, and so are the ones after it. So the stretch **begins** at the first place where the list and its sorted copy differ, and **ends** at the last. One sort and one pass. The check is step 1, for 400 random lists with repeated values.

````carousel

```python
# Step 2: sort a copy, and compare. The items before the unsorted stretch
# are already where they belong in the sorted list, and so are the ones
# after it. So the stretch begins at the first place where the list and
# its sorted copy differ, and ends at the last. One sort and one pass.
# Step 1 is the check.
def shortest_sorted_copy(a):
    ordered = sorted(a)
    differ = [i for i in range(len(a)) if a[i] != ordered[i]]
    if not differ:
        return [-1]
    return [differ[0], differ[-1]]


def shortest_by_trying(a):
    n = len(a)
    if a == sorted(a):
        return [-1]
    for length in range(2, n + 1):
        for lo in range(n - length + 1):
            hi = lo + length - 1
            b = a[:lo] + sorted(a[lo:hi + 1]) + a[hi + 1:]
            if b == sorted(a):
                return [lo, hi]


for a in [[1, 3, 2, 4, 5], [1, 2, 3], [2, 1], [1, 5, 3, 4, 2, 6],
          [1, 3, 3, 2, 2, 5], [4, 3, 2, 1]]:
    print(f"{str(a):22s} -> {shortest_sorted_copy(a)}")
seed = 5
wrong = 0
for _ in range(400):
    items = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(1 + seed % 9):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 7)
    wrong += shortest_sorted_copy(items) != shortest_by_trying(items)
print("400 random lists against step 1:", wrong, "wrong")
```

```text
[1, 3, 2, 4, 5]        -> [1, 2]
[1, 2, 3]              -> [-1]
[2, 1]                 -> [0, 1]
[1, 5, 3, 4, 2, 6]     -> [1, 4]
[1, 3, 3, 2, 2, 5]     -> [1, 4]
[4, 3, 2, 1]           -> [0, 3]
400 random lists against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2: sort a copy, and compare. The items before the unsorted stretch
// are already where they belong in the sorted list, and so are the ones
// after it. So the stretch begins at the first place where the list and
// its sorted copy differ, and ends at the last. One sort and one pass.
// Step 1 is the check.
const byValue = (x, y) => x - y;
const isSorted = (b) => b.every((x, i) => i === 0 || b[i - 1] <= x);

function shortestSortedCopy(a) {
  const ordered = [...a].sort(byValue);
  let first = -1;
  let last = -1;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== ordered[i]) {
      if (first < 0) first = i;
      last = i;
    }
  }
  return first < 0 ? [-1] : [first, last];
}

function shortestByTrying(a) {
  const n = a.length;
  if (isSorted(a)) return [-1];
  for (let length = 2; length <= n; length++) {
    for (let lo = 0; lo + length <= n; lo++) {
      const hi = lo + length - 1;
      const middle = a.slice(lo, hi + 1).sort(byValue);
      const b = [...a.slice(0, lo), ...middle, ...a.slice(hi + 1)];
      if (isSorted(b)) return [lo, hi];
    }
  }
  return null;
}

const show = (xs) => "[" + xs.join(", ") + "]";
const cases = [[1, 3, 2, 4, 5], [1, 2, 3], [2, 1], [1, 5, 3, 4, 2, 6],
  [1, 3, 3, 2, 2, 5], [4, 3, 2, 1]];
for (const a of cases) {
  console.log(`${show(a).padEnd(22)} -> ${show(shortestSortedCopy(a))}`);
}
let seed = 5;
let wrong = 0;
for (let t = 0; t < 400; t++) {
  const items = [];
  seed = (seed * 75 + 74) % 65537;
  const size = 1 + (seed % 9);
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push(seed % 7);
  }
  if (show(shortestSortedCopy(items)) !== show(shortestByTrying(items))) {
    wrong++;
  }
}
console.log("400 random lists against step 1:", wrong, "wrong");
```

```text
[1, 3, 2, 4, 5]        -> [1, 2]
[1, 2, 3]              -> [-1]
[2, 1]                 -> [0, 1]
[1, 5, 3, 4, 2, 6]     -> [1, 4]
[1, 3, 3, 2, 2, 5]     -> [1, 4]
[4, 3, 2, 1]           -> [0, 3]
400 random lists against step 1: 0 wrong
```

````

### Step 3: from each end, no sort

An item is out of place when a **bigger** item stands before it, or a **smaller** one after it. Walk from the **left** with the biggest value so far: the **last** item that is smaller than it is the end of the stretch. Walk from the **right** with the smallest value so far: the last item (counting from the right) that is bigger than it is the start. If the walk from the left finds no such item, the list is in order. Equal values are no reason to move, so the tests are strict. Two passes, 200,000 looks for 100,000 values, and no sort and no extra list. The check is step 2, for 600 random lists.

````carousel

```python
# Step 3, the finished version: no sort. An item is out of place when a
# bigger item stands before it, or a smaller one after it. Walk from the
# left with the biggest value so far: the last item that is smaller than
# it is the end of the stretch, since something bigger stands before it.
# Walk from the right with the smallest value so far: the last item
# (counting from the right) that is bigger than it is the start. One
# pass each way, no sort, no extra list. Step 2 is the check.
def shortest_two_passes(a):
    n = len(a)
    end = -1
    biggest = a[0]
    for i in range(1, n):
        if a[i] < biggest:
            end = i
        else:
            biggest = a[i]
    if end == -1:
        return [-1]
    start = 0
    smallest = a[n - 1]
    for i in range(n - 2, -1, -1):
        if a[i] > smallest:
            start = i
        else:
            smallest = a[i]
    return [start, end]


def shortest_sorted_copy(a):
    ordered = sorted(a)
    differ = [i for i in range(len(a)) if a[i] != ordered[i]]
    return [differ[0], differ[-1]] if differ else [-1]


for a in [[1, 3, 2, 4, 5], [1, 2, 3], [2, 1], [1, 5, 3, 4, 2, 6],
          [1, 3, 3, 2, 2, 5], [4, 3, 2, 1]]:
    print(f"{str(a):22s} -> {shortest_two_passes(a)}")
print("n = 100000: two passes, 200000 looks")
seed = 5
wrong = 0
for _ in range(600):
    items = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(1 + seed % 12):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 8)
    wrong += shortest_two_passes(items) != shortest_sorted_copy(items)
print("600 random lists against step 2:", wrong, "wrong")
```

```text
[1, 3, 2, 4, 5]        -> [1, 2]
[1, 2, 3]              -> [-1]
[2, 1]                 -> [0, 1]
[1, 5, 3, 4, 2, 6]     -> [1, 4]
[1, 3, 3, 2, 2, 5]     -> [1, 4]
[4, 3, 2, 1]           -> [0, 3]
n = 100000: two passes, 200000 looks
600 random lists against step 2: 0 wrong
```

<!-- slide -->

```javascript
// Step 3, the finished version: no sort. An item is out of place when a
// bigger item stands before it, or a smaller one after it. Walk from the
// left with the biggest value so far: the last item that is smaller than
// it is the end of the stretch, since something bigger stands before it.
// Walk from the right with the smallest value so far: the last item
// (counting from the right) that is bigger than it is the start. One
// pass each way, no sort, no extra list. Step 2 is the check.
const byValue = (x, y) => x - y;

function shortestTwoPasses(a) {
  const n = a.length;
  let end = -1;
  let biggest = a[0];
  for (let i = 1; i < n; i++) {
    if (a[i] < biggest) end = i;
    else biggest = a[i];
  }
  if (end === -1) return [-1];
  let start = 0;
  let smallest = a[n - 1];
  for (let i = n - 2; i >= 0; i--) {
    if (a[i] > smallest) start = i;
    else smallest = a[i];
  }
  return [start, end];
}

function shortestSortedCopy(a) {
  const ordered = [...a].sort(byValue);
  let first = -1;
  let last = -1;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== ordered[i]) {
      if (first < 0) first = i;
      last = i;
    }
  }
  return first < 0 ? [-1] : [first, last];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const cases = [[1, 3, 2, 4, 5], [1, 2, 3], [2, 1], [1, 5, 3, 4, 2, 6],
  [1, 3, 3, 2, 2, 5], [4, 3, 2, 1]];
for (const a of cases) {
  console.log(`${show(a).padEnd(22)} -> ${show(shortestTwoPasses(a))}`);
}
console.log("n = 100000: two passes, 200000 looks");
let seed = 5;
let wrong = 0;
for (let t = 0; t < 600; t++) {
  const items = [];
  seed = (seed * 75 + 74) % 65537;
  const size = 1 + (seed % 12);
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push(seed % 8);
  }
  if (show(shortestTwoPasses(items)) !== show(shortestSortedCopy(items))) {
    wrong++;
  }
}
console.log("600 random lists against step 2:", wrong, "wrong");
```

```text
[1, 3, 2, 4, 5]        -> [1, 2]
[1, 2, 3]              -> [-1]
[2, 1]                 -> [0, 1]
[1, 5, 3, 4, 2, 6]     -> [1, 4]
[1, 3, 3, 2, 2, 5]     -> [1, 4]
[4, 3, 2, 1]           -> [0, 3]
n = 100000: two passes, 200000 looks
600 random lists against step 2: 0 wrong
```

````

For `[1, 3, 3, 2, 2, 5]` both ways give `[1, 4]`: the 3s have to pass the 2s, and the 5 and the 1 stay.

## Maximum & Minimum Magic: pair the ends, or the neighbours

[Maximum & Minimum Magic](/practice/code/maximum-minimum-magic/): the list has an **even** number of items. Split it into pairs, every item in exactly one pair. The value of a pair is the difference of its two items, and the **magic** of a splitting is the total of the values. Return the biggest and the smallest magic over all the ways to split the list, each modulo 10⁹ + 7.

### By hand

For `[3, 5, 1, 4]`, write the three ways to split it into two pairs, their magic, and the biggest and smallest.

<details>
<summary>Answer</summary>

(3, 5) and (1, 4): 2 + 3 = **5**. (3, 1) and (5, 4): 2 + 1 = **3**. (3, 4) and (5, 1): 1 + 4 = **5**. The biggest is 5 and the smallest is 3.

</details>

### Step 1: try every splitting

Take the first item, pair it with each of the others in turn, and split what is left in the same way. We count the ways.

````carousel

```python
# Step 1, the slow way: Maximum & Minimum Magic. The list has an even
# number of items. Pair them up, every item in exactly one pair. A pair
# is worth the difference between its two items (the bigger minus the
# smaller). Give the biggest and the smallest total worth of all the
# ways to pair them. Try every way. We count the ways.
def best_pairings(a):
    ways = 0
    best = [None, None]

    def pair_up(left, total):
        nonlocal ways
        if not left:
            ways += 1
            for k, pick in ((0, max), (1, min)):
                best[k] = total if best[k] is None else pick(best[k], total)
            return
        first = left[0]
        for k in range(1, len(left)):
            rest = left[1:k] + left[k + 1:]
            pair_up(rest, total + abs(first - left[k]))

    pair_up(list(a), 0)
    return best[0], best[1], ways


for a in [[3, 5, 1, 4], [1, 2, 3, 4, 5, 6], [5, 5], [10, 1, 7, 3, 8, 2]]:
    print(f"{str(a):20s} -> {best_pairings(a)}")
print("n = 20: 654729075 ways; n = 100000: hopeless")
```

```text
[3, 5, 1, 4]         -> (5, 3, 3)
[1, 2, 3, 4, 5, 6]   -> (9, 3, 15)
[5, 5]               -> (0, 0, 1)
[10, 1, 7, 3, 8, 2]  -> (19, 7, 15)
n = 20: 654729075 ways; n = 100000: hopeless
```

<!-- slide -->

```javascript
// Step 1, the slow way: Maximum & Minimum Magic. The list has an even
// number of items. Pair them up, every item in exactly one pair. A pair
// is worth the difference between its two items (the bigger minus the
// smaller). Give the biggest and the smallest total worth of all the
// ways to pair them. Try every way. We count the ways.
function bestPairings(a) {
  let ways = 0;
  let biggest = null;
  let smallest = null;
  function pairUp(left, total) {
    if (left.length === 0) {
      ways += 1;
      if (biggest === null || total > biggest) biggest = total;
      if (smallest === null || total < smallest) smallest = total;
      return;
    }
    const first = left[0];
    for (let k = 1; k < left.length; k++) {
      const rest = [...left.slice(1, k), ...left.slice(k + 1)];
      pairUp(rest, total + Math.abs(first - left[k]));
    }
  }
  pairUp(a, 0);
  return `(${biggest}, ${smallest}, ${ways})`;
}

const cases = [[3, 5, 1, 4], [1, 2, 3, 4, 5, 6], [5, 5],
  [10, 1, 7, 3, 8, 2]];
for (const a of cases) {
  const name = "[" + a.join(", ") + "]";
  console.log(`${name.padEnd(20)} -> ${bestPairings(a)}`);
}
console.log("n = 20: 654729075 ways; n = 100000: hopeless");
```

```text
[3, 5, 1, 4]         -> (5, 3, 3)
[1, 2, 3, 4, 5, 6]   -> (9, 3, 15)
[5, 5]               -> (0, 0, 1)
[10, 1, 7, 3, 8, 2]  -> (19, 7, 15)
n = 20: 654729075 ways; n = 100000: hopeless
```

````

It is right, and the ways multiply: 3, 15, 105, ... For 20 items there are 654,729,075, and for 100,000 there is no hope.

### Step 2: sort, and look at who stands where

Write the total as the **sum of the bigger item of each pair minus the sum of the smaller item of each pair**. For the **biggest** total the bigger items should be as big as possible and the smaller ones as small as possible: no splitting can have a bigger "bigger" sum than the **top half** of the sorted list, or a smaller "smaller" sum than the **bottom half**. Pairing place i with place n − 1 − i (the two ends, then the next two in) achieves both. So the biggest total is the top half minus the bottom half. For the **smallest** total, pair **neighbours** of the sorted list: places 0 and 1, 2 and 3, and so on, since a pair with an item between its two can be regrouped to make the total smaller. The check is step 1, for 300 random lists of up to 8 values.

````carousel

```python
# Step 2, the finished version: sort, and look at who stands where. In
# the sorted list the smallest worth comes from pairing neighbours:
# places 0 and 1, 2 and 3, and so on. The biggest comes from pairing the
# two ends, and then the next two in: place i with place n - 1 - i.
# Why: the total is the sum of the bigger item of each pair minus the sum
# of the smaller one, and no pairing can do better than the top half as
# the bigger items and the bottom half as the smaller ones, which the
# ends do. For the smallest, a pair with an item between its two can be
# regrouped to make the total smaller. Step 1 is the check.
def magic(a):
    ordered = sorted(a)
    half = len(a) // 2
    biggest = sum(ordered[half:]) - sum(ordered[:half])
    smallest = sum(ordered[k + 1] - ordered[k] for k in range(0, len(a), 2))
    return biggest, smallest


def best_pairings(a):
    best = [None, None]

    def pair_up(left, total):
        if not left:
            for k, pick in ((0, max), (1, min)):
                best[k] = total if best[k] is None else pick(best[k], total)
            return
        for k in range(1, len(left)):
            rest = left[1:k] + left[k + 1:]
            pair_up(rest, total + abs(left[0] - left[k]))

    pair_up(list(a), 0)
    return best[0], best[1]


for a in [[3, 5, 1, 4], [1, 2, 3, 4, 5, 6], [5, 5], [10, 1, 7, 3, 8, 2]]:
    print(f"{str(a):20s} -> {magic(a)}")
print("n = 100000: one sort, one pass")
seed = 3
wrong = 0
for _ in range(300):
    items = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(2 * (1 + seed % 4)):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 20)
    wrong += magic(items) != best_pairings(items)
print("300 random lists against step 1:", wrong, "wrong")
```

```text
[3, 5, 1, 4]         -> (5, 3)
[1, 2, 3, 4, 5, 6]   -> (9, 3)
[5, 5]               -> (0, 0)
[10, 1, 7, 3, 8, 2]  -> (19, 7)
n = 100000: one sort, one pass
300 random lists against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: sort, and look at who stands where. In
// the sorted list the smallest worth comes from pairing neighbours:
// places 0 and 1, 2 and 3, and so on. The biggest comes from pairing the
// two ends, and then the next two in: place i with place n - 1 - i.
// Why: the total is the sum of the bigger item of each pair minus the sum
// of the smaller one, and no pairing can do better than the top half as
// the bigger items and the bottom half as the smaller ones, which the
// ends do. For the smallest, a pair with an item between its two can be
// regrouped to make the total smaller. Step 1 is the check.
const byValue = (x, y) => x - y;
const total = (xs) => xs.reduce((sum, x) => sum + x, 0);

function magic(a) {
  const ordered = [...a].sort(byValue);
  const half = a.length / 2;
  const top = total(ordered.slice(half));
  const biggest = top - total(ordered.slice(0, half));
  let smallest = 0;
  for (let k = 0; k < a.length; k += 2) {
    smallest += ordered[k + 1] - ordered[k];
  }
  return [biggest, smallest];
}

function bestPairings(a) {
  let biggest = null;
  let smallest = null;
  function pairUp(left, sum) {
    if (left.length === 0) {
      if (biggest === null || sum > biggest) biggest = sum;
      if (smallest === null || sum < smallest) smallest = sum;
      return;
    }
    for (let k = 1; k < left.length; k++) {
      const rest = [...left.slice(1, k), ...left.slice(k + 1)];
      pairUp(rest, sum + Math.abs(left[0] - left[k]));
    }
  }
  pairUp(a, 0);
  return [biggest, smallest];
}

const show = (r) => `(${r[0]}, ${r[1]})`;
const cases = [[3, 5, 1, 4], [1, 2, 3, 4, 5, 6], [5, 5],
  [10, 1, 7, 3, 8, 2]];
for (const a of cases) {
  const name = "[" + a.join(", ") + "]";
  console.log(`${name.padEnd(20)} -> ${show(magic(a))}`);
}
console.log("n = 100000: one sort, one pass");
let seed = 3;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const items = [];
  seed = (seed * 75 + 74) % 65537;
  const size = 2 * (1 + (seed % 4));
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push(seed % 20);
  }
  if (show(magic(items)) !== show(bestPairings(items))) wrong++;
}
console.log("300 random lists against step 1:", wrong, "wrong");
```

```text
[3, 5, 1, 4]         -> (5, 3)
[1, 2, 3, 4, 5, 6]   -> (9, 3)
[5, 5]               -> (0, 0)
[10, 1, 7, 3, 8, 2]  -> (19, 7)
n = 100000: one sort, one pass
300 random lists against step 1: 0 wrong
```

````

For `[3, 5, 1, 4]`, sorted 1, 3, 4, 5, the biggest is (4 + 5) − (1 + 3) = 5 and the smallest is (3 − 1) + (5 − 4) = 3. For 1 to 100,000 the biggest is 50,000² = 2,500,000,000 (which is above 10⁹ + 7, so the modulus matters) and the smallest is 50,000. The smallest total is a sum of gaps that do not overlap, so it never passes 10⁹.

## Sum the Difference: every sorted item has a count

[Sum the Difference](/practice/code/sum-the-difference/): for every non-empty choice of items of the list (a subsequence), take its biggest item minus its smallest, and return the sum over all the choices, modulo 10⁹ + 7. Lecture 18 built it with the contribution of each sorted item; here it is the ladder.

### By hand

For `[1, 2, 3]`, list the choices with at least two items, and add up the biggest minus the smallest of each.

<details>
<summary>Answer</summary>

{1, 2}: 1. {1, 3}: 2. {2, 3}: 1. {1, 2, 3}: 2. A choice of one item has biggest − smallest = 0. The sum is 1 + 2 + 1 + 2 = **6**.

</details>

### Step 1: try every choice

Go through all the non-empty choices with a bitmask: bit k of the mask says whether item k is in the choice. We count the choices.

````carousel

```python
# Step 1, the slow way: Sum the Difference. For every non-empty choice of
# items of the list (a subsequence), take its biggest item minus its
# smallest, and add them all up. Try every choice, with a bitmask: bit k
# of the mask says whether item k is in the choice. We count the choices.
def sum_by_masks(a):
    n = len(a)
    total = 0
    for mask in range(1, 1 << n):
        chosen = [a[k] for k in range(n) if mask >> k & 1]
        total += max(chosen) - min(chosen)
    return total, (1 << n) - 1


for a in [[1, 2], [1, 2, 3], [3, 1, 2], [5, 5, 5], [4, 1, 7, 2]]:
    print(f"{str(a):14s} -> {sum_by_masks(a)}")
print("n = 20: 1048575 choices; n = 100000: 2^100000 - 1 choices")
```

```text
[1, 2]         -> (1, 3)
[1, 2, 3]      -> (6, 7)
[3, 1, 2]      -> (6, 7)
[5, 5, 5]      -> (0, 7)
[4, 1, 7, 2]   -> (46, 15)
n = 20: 1048575 choices; n = 100000: 2^100000 - 1 choices
```

<!-- slide -->

```javascript
// Step 1, the slow way: Sum the Difference. For every non-empty choice of
// items of the list (a subsequence), take its biggest item minus its
// smallest, and add them all up. Try every choice, with a bitmask: bit k
// of the mask says whether item k is in the choice. We count the choices.
function sumByMasks(a) {
  const n = a.length;
  let total = 0;
  for (let mask = 1; mask < 2 ** n; mask++) {
    let biggest = -Infinity;
    let smallest = Infinity;
    for (let k = 0; k < n; k++) {
      if ((mask >> k) & 1) {
        biggest = Math.max(biggest, a[k]);
        smallest = Math.min(smallest, a[k]);
      }
    }
    total += biggest - smallest;
  }
  return `(${total}, ${2 ** n - 1})`;
}

const cases = [[1, 2], [1, 2, 3], [3, 1, 2], [5, 5, 5], [4, 1, 7, 2]];
for (const a of cases) {
  const name = "[" + a.join(", ") + "]";
  console.log(`${name.padEnd(14)} -> ${sumByMasks(a)}`);
}
console.log("n = 20: 1048575 choices; n = 100000: 2^100000 - 1 choices");
```

```text
[1, 2]         -> (1, 3)
[1, 2, 3]      -> (6, 7)
[3, 1, 2]      -> (6, 7)
[5, 5, 5]      -> (0, 7)
[4, 1, 7, 2]   -> (46, 15)
n = 20: 1048575 choices; n = 100000: 2^100000 - 1 choices
```

````

It is right, and there are 2ⁿ − 1 choices: 15 for four items, 1,048,575 for 20, and for 100,000 items there is no hope.

### Step 2: sort, and count who is the biggest and who is the smallest

Sort the list. In a choice of items, the biggest is the one at the **highest** sorted place, the smallest the one at the **lowest** (equal items are told apart by their place). The item at sorted place i is the biggest of the choices that take it and any of the i items below it: **2ⁱ** choices. It is the smallest of the choices that take it and any of the n − 1 − i items above it: **2ⁿ⁻¹⁻ⁱ** choices. So it adds `a[i] × 2^i` and takes away `a[i] × 2^(n−1−i)`. The answer is huge, so it is taken modulo 10⁹ + 7, with the powers of 2 built up one at a time (lecture 34). The check is step 1, for 300 random lists.

````carousel

```python
# Step 2, the finished version: sort, and count who is the biggest and who
# is the smallest. Sort the list. In a choice of items, the biggest is
# the one at the highest sorted place, the smallest the one at the lowest
# (equal items are told apart by their place). The item at sorted place i
# is the biggest of the choices that take it and any of the i items
# below: 2^i choices. It is the smallest of the choices that take it and
# any of the n - 1 - i items above: 2^(n - 1 - i) choices. So it adds
# a[i] * 2^i and takes away a[i] * 2^(n - 1 - i). The answer can be huge,
# so it is taken modulo 10^9 + 7, with the powers of 2 built up
# one at a time, as in lecture 34. Step 1 is the check.
MOD = 10**9 + 7


def sum_difference(a):
    ordered = sorted(a)
    n = len(a)
    powers = [1] * n
    for k in range(1, n):
        powers[k] = powers[k - 1] * 2 % MOD
    total = 0
    for i in range(n):
        total += ordered[i] * (powers[i] - powers[n - 1 - i])
    return total % MOD


def sum_by_masks(a):
    n = len(a)
    total = 0
    for mask in range(1, 1 << n):
        chosen = [a[k] for k in range(n) if mask >> k & 1]
        total += max(chosen) - min(chosen)
    return total % MOD


for a in [[1, 2], [1, 2, 3], [3, 1, 2], [5, 5, 5], [4, 1, 7, 2]]:
    print(f"{str(a):14s} -> {sum_difference(a)}")
n = 100000
values = list(range(1, n + 1))
print(f"n = {n}, the values 1 to n: {sum_difference(values)}")
seed = 6
wrong = 0
for _ in range(300):
    items = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(1 + seed % 10):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 30)
    wrong += sum_difference(items) != sum_by_masks(items)
print("300 random lists against step 1:", wrong, "wrong")
```

```text
[1, 2]         -> 1
[1, 2, 3]      -> 6
[3, 1, 2]      -> 6
[5, 5, 5]      -> 0
[4, 1, 7, 2]   -> 46
n = 100000, the values 1 to n: 528504053
300 random lists against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: sort, and count who is the biggest and who
// is the smallest. Sort the list. In a choice of items, the biggest is
// the one at the highest sorted place, the smallest the one at the lowest
// (equal items are told apart by their place). The item at sorted place i
// is the biggest of the choices that take it and any of the i items
// below: 2^i choices. It is the smallest of the choices that take it and
// any of the n - 1 - i items above: 2^(n - 1 - i) choices. So it adds
// a[i] * 2^i and takes away a[i] * 2^(n - 1 - i). The answer can be huge,
// so it is taken modulo 10^9 + 7, with the powers of 2 built up
// one at a time, as in lecture 34. Step 1 is the check.
const MOD = 1000000007n;
const byValue = (x, y) => x - y;

function sumDifference(a) {
  const ordered = [...a].sort(byValue);
  const n = a.length;
  const powers = Array(n).fill(1n);
  for (let k = 1; k < n; k++) powers[k] = (powers[k - 1] * 2n) % MOD;
  let total = 0n;
  for (let i = 0; i < n; i++) {
    total += BigInt(ordered[i]) * (powers[i] - powers[n - 1 - i]);
  }
  return ((total % MOD) + MOD) % MOD;
}

function sumByMasks(a) {
  const n = a.length;
  let total = 0;
  for (let mask = 1; mask < 2 ** n; mask++) {
    let biggest = -Infinity;
    let smallest = Infinity;
    for (let k = 0; k < n; k++) {
      if ((mask >> k) & 1) {
        biggest = Math.max(biggest, a[k]);
        smallest = Math.min(smallest, a[k]);
      }
    }
    total += biggest - smallest;
  }
  return BigInt(total) % MOD;
}

const cases = [[1, 2], [1, 2, 3], [3, 1, 2], [5, 5, 5], [4, 1, 7, 2]];
for (const a of cases) {
  const name = "[" + a.join(", ") + "]";
  console.log(`${name.padEnd(14)} -> ${sumDifference(a)}`);
}
const n = 100000;
const upTo = Array.from({ length: n }, (_, i) => i + 1);
console.log(`n = ${n}, the values 1 to n: ${sumDifference(upTo)}`);
let seed = 6;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const items = [];
  seed = (seed * 75 + 74) % 65537;
  const size = 1 + (seed % 10);
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push(seed % 30);
  }
  if (sumDifference(items) !== sumByMasks(items)) wrong++;
}
console.log("300 random lists against step 1:", wrong, "wrong");
```

```text
[1, 2]         -> 1
[1, 2, 3]      -> 6
[3, 1, 2]      -> 6
[5, 5, 5]      -> 0
[4, 1, 7, 2]   -> 46
n = 100000, the values 1 to n: 528504053
300 random lists against step 1: 0 wrong
```

````

For `[4, 1, 7, 2]`, sorted 1, 2, 4, 7: the sum is 1 × (1 − 8) + 2 × (2 − 4) + 4 × (4 − 2) + 7 × (8 − 1) = −7 − 4 + 8 + 49 = **46**. For the values 1 to 100,000 the answer is 528,504,053, from one sort and one pass.

## The day's problems

- **QuickSort**: sort by partitioning, with a random pivot and three parts; new on the site today. [Solve it](/practice/code/quicksort/).
- **Maximum Unsorted Subarray**: the shortest stretch whose sorting sorts the list, by a pass from each end; new today. [Solve it](/practice/code/maximum-unsorted-subarray/).
- **Maximum & Minimum Magic**: the biggest and smallest total of the pair differences, by sorting; new today. [Solve it](/practice/code/maximum-minimum-magic/).
- **Sum the Difference**: the sum of biggest minus smallest over all the choices, by the count of each sorted item; on the site already. [Solve it](/practice/code/sum-the-difference/).

## Which tool?

| The problem says | Use | Cost |
|---|---|---|
| sort in place, with no second list | quick sort: random pivot, three parts, smaller side first | about n × log2(n) expected, O(log n) stack |
| sort with equal items in order | merge sort (stable), or a stable library sort | n × log2(n) |
| sort whole numbers in a small range | counting sort | n + k |
| split a list into smaller, equal and bigger than a value | the three-pointer partition | n |
| the shortest stretch to sort | a pass from each end with the running biggest and smallest | n |
| pair up for the biggest or smallest total of differences | sort: the ends for the biggest, neighbours for the smallest | n × log2(n) |
| a total over all choices of items (max − min, and so on) | sort, then the count of choices for each place | n × log2(n) |

## A recipe

1. **Write the slow way and count what it looks at:** every stretch, every pairing, every choice, a sort that goes quadratic.
2. **For a sort: try your pivot rule on four lists:** sorted, reversed, all equal and shuffled. Each rule that has a bad list is a rule someone can break.
3. **Fix one bad list at a time:** the middle item for sorted lists, three parts for equal values, a random pivot for the rest, the smaller side first for the stack.
4. **Is the range small?** For whole numbers from 0 to k − 1 with k about n or less, count instead of comparing.
5. **What does a sorted list give?** The ends (for the biggest and the smallest), the neighbours (for the smallest gaps), and the count of choices by place (for totals over all choices).
6. **Check the fast version against the slow one** on many small random lists, with repeated values in them.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| The pivot | a random item | always the first or the last: a sorted list costs n² / 2 |
| Equal values | three parts: smaller, equal, bigger | two parts: all equal values cost n² / 2 |
| A partition with `<=` for the front | `<` with the equal part in the middle | `<=`: all equal values go to the front and the pivot ends last |
| Which side to call first | the smaller side by a call, loop on the bigger | the bigger side first: the stack can be n deep |
| Sorting the caller's list | `list(nums)` or a copy | `nums.sort()` or sorting `nums` in place |
| The pivot place | the pivot is in its final place: do not sort it again | including the pivot in a side: it may not make progress |
| Counting sort | only whole numbers in a small range, k about n or less | a range of a billion: a billion counters |
| Unsorted stretch, equal values | strict tests: an equal value is in order | `<=` or `>=`: [2, 2, 2] gets a stretch |
| Unsorted stretch, the start | walk from the right with the smallest so far | the first descent: [1, 3, 2, 2, 2] ends at the last place |
| The biggest pairing total | the top half minus the bottom half | pairing neighbours |
| The smallest pairing total | neighbours at places 0 and 1, 2 and 3 | places 1 and 2, 3 and 4 |
| Sum the Difference | `a[i] × (2^i − 2^(n−1−i))` on the **sorted** list, modulo | the unsorted places, or a negative result without the modulus |

## Cheat sheet

| When you see | Think |
|---|---|
| "sort in place" | quick sort: random pivot, three parts, smaller side first |
| "partition around a value" | three pointers: `lt`, `i`, `gt` |
| "sort numbers 0 .. k − 1" | counting sort: n + k |
| "shortest stretch to sort" | from the left the last item below the running max; from the right the last above the running min |
| "pair up, biggest or smallest total of differences" | sorted: ends for the biggest, neighbours for the smallest |
| "sum over all subsequences of max − min" | sorted: `a[i] × (2^i − 2^(n−1−i))` |

```mermaid
flowchart TD
  Q["A sorting problem"] --> R{"Small whole numbers,<br>range about n?"}
  R -->|"yes"| C["Counting sort: n + k"]
  R -->|"no"| S{"Stable, or no<br>extra memory?"}
  S -->|"stable"| M["Merge sort"]
  S -->|"in place"| P["Quick sort"]
  P --> P1["Random pivot"]
  P1 --> P2["Three parts for repeats"]
  P2 --> P3["Smaller side first"]
```

## Real-world examples

- **Library sorts.** Some standard libraries (the C++ `std::sort` is commonly built this way) sort with a variant of quick sort that switches to another method when the recursion gets too deep, so that no input can make it quadratic: the choices of this lecture are what that switch is guarding.
- **Selecting without sorting.** Finding the median, or the 95th percentile of a million response times, uses the partition on one side only (quickselect), in O(n) on average, instead of sorting all of them.
- **Counting sort in practice.** Sorting a million records by a small code, such as a grade from 0 to 100, an age or a rating, counts the records for each code; radix sort sorts bigger numbers by doing this once for each digit.
- **A repair stretch.** A tool that has to re-sort only the part of a table that changed finds the first and the last row that are out of place from each end, as in the unsorted stretch, and re-sorts that part.
- **Pairing workers.** Splitting an even number of people into pairs for the most mixed or the most similar teams, by skill level, is the pairing problem: the two ends for the most different pairs, neighbours for the most alike.

## Practice

### 1. Partition by hand

Partition `[6, 2, 9, 1, 8, 3]` around the last item. Where does the pivot end, and how many values are on each side?

<details>
<summary>Answer</summary>

The values smaller than 3 are 2 and 1: the list becomes `[2, 1, 3, 6, 8, 9]` (the order inside the sides can differ). The pivot 3 is at **place 2**, with **2** values on the left and **3** on the right. It took 5 comparisons, one for each item but the pivot.

</details>

### 2. Which pivot?

For the sorted list `[1, 2, 3, 4, 5, 6, 7, 8]`, how many values are on each side of the pivot when the pivot is the first item, the last item, and the middle item (place 3)?

<details>
<summary>Answer</summary>

First item (1): **0** on the left and 7 on the right. Last item (8): **7** on the left and 0 on the right. Middle item (4): **3** on the left and **4** on the right. A pivot that splits the list nearly in half each time is what makes quick sort take about n × log2(n) comparisons.

</details>

### 3. Three parts

Partition `[3, 1, 3, 2, 3]` into smaller than, equal to and bigger than the pivot 3. How many values are in each part?

<details>
<summary>Answer</summary>

Smaller: 1 and 2, so **2**. Equal: three 3s, so **3**. Bigger: **0**. The three 3s are in their final places, and only the two smaller values (1 and 2) have to be sorted further.

</details>

### 4. Counting sort

Sort `[4, 1, 1, 0, 4, 2]`, with values from 0 to 4, by counting. What are the counters?

<details>
<summary>Answer</summary>

The counters for 0, 1, 2, 3, 4 are **1, 2, 1, 0, 2**. Written out: **[0, 1, 1, 2, 4, 4]**.

</details>

### 5. The unsorted stretch

What is the shortest stretch to sort in `[2, 6, 4, 8, 10, 9, 15]`?

<details>
<summary>Answer</summary>

**[1, 5]**: the items 6, 4, 8, 10, 9. From the left, with the biggest so far, the last item below it is the 9 (below 10), at place 5, so that is the end. From the right, with the smallest so far, the last item above it is the 6 (above 4), at place 1, so that is the start. The 8 at place 3 is already where it belongs, but it is inside the stretch. The 2 and the 15 are where they belong.

</details>

### 6. The pairing totals

What are the biggest and smallest pairing totals of `[1, 3, 4, 9, 10, 15]`?

<details>
<summary>Answer</summary>

Biggest: (9 + 10 + 15) − (1 + 3 + 4) = 34 − 8 = **26**, from the pairs (1, 15), (3, 10) and (4, 9). Smallest: (3 − 1) + (9 − 4) + (15 − 10) = 2 + 5 + 5 = **12**, from the pairs (1, 3), (4, 9) and (10, 15).

</details>

### 7. Sum the Difference

What is Sum the Difference for `[1, 2, 3]`, by the counts of the sorted places?

<details>
<summary>Answer</summary>

Place 0 (value 1): 1 × (2⁰ − 2²) = −3. Place 1 (value 2): 2 × (2¹ − 2¹) = 0. Place 2 (value 3): 3 × (2² − 2⁰) = 9. The sum is −3 + 0 + 9 = **6**, as by hand.

</details>

### 8. Find the bug

A quick sort partitions with `if a[j] <= pivot:` for moving an item to the front (the rest is the same as step 1), with the last item as the pivot. What happens for a list of 8 equal values?

<details>
<summary>Answer</summary>

Every item is "smaller or equal", so each one is swapped to the front, `i` ends at 7, and the pivot is swapped into the **last** place: **7** values on the left and none on the right. The same lopsided split as before, mirrored: each level removes one item, so n² / 2 comparisons and n levels. Only a partition into **three** parts takes equal values out of the sort.

</details>

## Project: a quick sort lab

1. Write the quick sort of step 2 and count the comparisons for a sorted list of 200, 400 and 800 values: check that the count is n × (n − 1) / 2, and that the depth is n.
2. Write the **median of three** pivot (the middle of the first, middle and last items) and find a list of 20 values that makes it slow. Compare with the random pivot.
3. Count how many comparisons the random pivot makes for 1,000 different shuffles of 1,000 values, and plot how many are above 1.5 × n × log2(n).
4. Make quick sort **stable** by sorting `(value, original place)` pairs, and measure the cost against the plain version.
5. Switch to **insertion sort** for ranges shorter than 10, and measure how many comparisons it saves for 100,000 values.
6. Write **radix sort** with counting sort as its steps, for values up to 10⁹ by their digits, and check it against sorted().
7. A challenge: **quickselect**, the kth smallest in O(n) on average: partition, and then go to only the side that holds place k. Count how many items it looks at against the n × log2(n) of sorting.
8. A challenge: count how many of the 3 pairings of `[1, 2, 3, 4]` reach the biggest total, and say why more than one can.

## Interview questions

> [!interview] "Explain quick sort, and what its worst case is."
> Pick a pivot, partition the list into the values smaller than the pivot, equal to it and bigger, and sort the smaller and the bigger part the same way. A partition is n − 1 comparisons and in place. On average it is about 1.39 × n × log2(n) comparisons. The worst case is O(n²): the pivot is always the smallest or biggest value of its range, which happens for a sorted list with the first or last item as the pivot, and for equal values with a two-part partition.

> [!interview] "How do you avoid the worst case of quick sort?"
> Choose the pivot at random (or median of three, with a fallback), split into three parts so that equal values are never looked at again, and call on the smaller side first and loop on the bigger one, so the stack is at most log2(n) deep. A fixed pivot rule has a list that breaks it.

> [!interview] "Quick sort or merge sort?"
> Merge sort is stable, always n × log2(n), and good for linked lists and files, but it needs O(n) extra memory. Quick sort is in place and often faster in practice on arrays, but it is not stable and needs a good pivot. A stable sort is chosen when equal items must keep their order.

> [!interview] "Sort an array of numbers from 0 to k − 1 in O(n + k)."
> Counting sort: count the occurrences of each value in an array of k counters, then write each value out as many times as it was counted. It does not compare, so the n × log2(n) bound for comparison sorts does not apply; it is only good when k is not much bigger than n.

> [!interview] "Find the smallest subarray that, if sorted, sorts the whole array."
> Walk from the left with the running maximum: the last item below it is the end. Walk from the right with the running minimum: the last item above it, counting from the right, is the start. O(n) time and O(1) memory, with strict comparisons so that equal values are in order. Or compare with a sorted copy: the first and last places that differ, O(n log n).

> [!interview] "Pair up the numbers of an even list to make the total of the differences as big or as small as possible."
> Sort. The biggest total is the top half minus the bottom half (pair the two ends); the smallest is the sum of the gaps between neighbours at places 0 and 1, 2 and 3, and so on. O(n log n).

## Quiz

1. How many comparisons does one partition of a list of 8 items around a pivot make?
   - A) 8
   - B) 7
   - C) 3
   - D) 28
2. Which list makes quick sort with the last item as the pivot take n × (n − 1) / 2 comparisons?
   - A) A list in random order
   - B) A list of two values
   - C) A list that is already sorted
   - D) A list with one item
3. Why does a partition into smaller and not smaller fail on a list of equal values?
   - A) The pivot cannot be chosen
   - B) The list is already sorted
   - C) It needs more memory
   - D) No value is smaller than an equal pivot, so one side is empty each time
4. How many steps does counting sort take for n values from 0 to k − 1?
   - A) n log2(n)
   - B) k²
   - C) n × k
   - D) n + k
5. What is the shortest stretch to sort in `[1, 3, 5, 4, 2, 6]`?
   - A) [2, 4]
   - B) [3, 5]
   - C) [1, 4]
   - D) [1, 3]
6. What is the biggest total of the pair differences for `[3, 5, 1, 4]`?
   - A) 3
   - B) 5
   - C) 8
   - D) 4

<details>
<summary>Show Answer Key</summary>

1. **B**: every item but the pivot is compared once: 7.
2. **C**: the pivot is the biggest, so every partition leaves one side empty and removes one item.
3. **D**: with `<`, nothing goes to the front, so the pivot stays at the start of the range and the other side holds everything else.
4. **D**: n to count and k + n to write out, with no comparisons.
5. **C**: sorted, the list is 1, 2, 3, 4, 5, 6; it differs from the original at places 1, 2 and 4, so the stretch is places 1 to 4 (the 4 at place 3 is in its place, but inside the stretch). The 1 and the 6 are in place.
6. **B**: sorted 1, 3, 4, 5: (4 + 5) − (1 + 3) = 5.

</details>

For more practice, take the full quiz set [Sorting 3: quick sort, counting sort and pairing totals](/practice/quiz/sorting-3-quick-sort-counting-sort-and-pairing-totals/) (16 questions).

## Glossary

- **Pivot:** the value a partition is made around: smaller values go before it, the rest after it.
- **Partition:** rearranging a range of a list around a pivot, in one pass and in place.
- **Quick sort:** sorting by partitioning around a pivot and sorting the two sides the same way.
- **Three-way partition:** a partition into smaller than, equal to and bigger than the pivot, also called the Dutch national flag.
- **Quickselect:** finding the kth smallest value by partitioning and following only the side that holds place k.
- **Counting sort:** sorting whole numbers in a small range by counting how many times each occurs; no comparisons.
- **Stable sort:** a sort that keeps equal items in the order they had; quick sort is usually not stable.
- **Running maximum:** the biggest value seen so far while walking along a list.

## Practice problems for this lecture

The problem map sets 4 coding problems for this lecture's day. One is on the site already and three are new:

| Problem | Level | |
|---|---|---|
| Sum the Difference: the count of choices for each sorted item | Intermediate | [Solve it now](/practice/code/sum-the-difference/) |
| QuickSort: a random pivot and three parts | Intermediate | [Solve it now](/practice/code/quicksort/) |
| Maximum Unsorted Subarray: a pass from each end | Intermediate | [Solve it now](/practice/code/maximum-unsorted-subarray/) |
| Maximum & Minimum Magic: the ends and the neighbours of the sorted list | Beginner | [Solve it now](/practice/code/maximum-minimum-magic/) |

The tests check the answers, not the method. Write the slow way first and check the fast one against it on small inputs. For a practice quiz, take [Sorting 3: quick sort, counting sort and pairing totals](/practice/quiz/sorting-3-quick-sort-counting-sort-and-pairing-totals/) (16 questions).

## Go deeper on the site

- [Sorting 2](../13-sorting-2/README.md): counting while merging, comparators and keys
- [Sorting 1](../12-sorting-1/README.md): merging two sorted lists, merge sort and sorting as a tool
- [Introduction to Sorting](../../03-problem-solving-foundations-2/01-introduction-to-sorting/README.md): the three simple sorts and the sort of 0s, 1s and 2s
- [Problem Solving Session](../../03-problem-solving-foundations-2/02-problem-solving-session/README.md): the contribution of each sorted item, and Sum the Difference
- The [problem map](/practice/problem-map/#lecture-44): this lecture's place in the program

## Further reading & sources

- [Quicksort](https://en.wikipedia.org/wiki/Quicksort) (Wikipedia) - partition around a pivot (the Lomuto scheme takes the last element); O(n²) in the worst case, which a sorted array or identical elements cause when the last element is the pivot; about 1.39 n log2 n comparisons on average; a three-way partition handles repeated elements; recur first into the smaller side to use at most O(log n) space; in place, and most implementations are not stable.
- [Dutch national flag problem](https://en.wikipedia.org/wiki/Dutch_national_flag_problem) (Wikipedia) - arranging items of three kinds so that the same kinds are together, with three indices and a single sweep; a three-way partition that groups the items less than a key, equal to it and greater than it is used in quicksort to handle many equal keys.
- [Counting sort](https://en.wikipedia.org/wiki/Counting_sort) (Wikipedia) - an integer sorting algorithm that is not a comparison sort: it uses the key values as indexes into an array, runs in O(n + k) for keys in a range of size k, is efficient when k is not significantly greater than the number of items, and is often used as a subroutine in radix sort.
- [Merge sort](https://en.wikipedia.org/wiki/Merge_sort) (Wikipedia) - O(n log n) comparisons in the average and worst case, and most implementations are stable.

## Next
