# Sorting 1

<!-- hero: sorting -->
**Track 04: Advanced DSA 1 · Lecture 42 of 182 · Day 43** · Prerequisites: [Introduction to Sorting](../../03-problem-solving-foundations-2/01-introduction-to-sorting/README.md) (lecture 17): selection, bubble and insertion sort and what each costs; [Problem Solving Session](../../03-problem-solving-foundations-2/02-problem-solving-session/README.md) (lecture 18): choosing an approach from the limits; [Recursion 1](../10-recursion-1/README.md) (lecture 40): counting the calls, and halving

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/04-advanced-dsa-1/12-sorting-1.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Merging two sorted lists:** look only at the front of each, and take the smaller. It places one item per comparison, so it takes at most m + n − 1 comparisons. Sliding each item of b into a takes 10^10 slides for m = n = 100,000 when b goes before a, and a merge from the back of a, where the empty room is, does it in place with nothing overwritten early.
> 2. **Merge sort:** a list of one item is sorted; any other list is two sorted halves, merged. That is about n × log2(n) comparisons: 1,536,422 for a shuffled list of 100,000, where insertion sort needs 4,999,950,000 on a reversed one. A tie takes the left item, so equal items keep their order.
> 3. **Sort first, then the answer is at a place:** the kth smallest is at place k − 1; the packets with the smallest gap are m neighbours (a window of the sorted list); a list is a run of consecutive numbers when each sorted neighbour is 1 more than the one before.
> 4. **Sometimes only the ends matter:** the biggest `a[i] % a[j]` is the second biggest distinct value (one pass, no sort); a list is a run when `max − min + 1 = n` and nothing repeats. Ask what part of the sorted list the answer uses.
> 5. **One pattern:** write the slow way and count it, ask what a sorted list gives for free (the front, the back, the neighbours, a place), and then ask whether the whole sort is needed.

## Roadmap

Lecture 17 taught the three simple sorts and what a comparator is. This lecture is about **using** a sorted list, and about the one sort that is fast enough to use on a long list. Merge sort comes first, built from the merge of two sorted lists, because the merge is the part that does the work. Then five problems where the answer is easy once the list is sorted: the kth smallest value, the packets with the smallest gap, the biggest remainder, a wave, and a run of consecutive numbers. In two of them the sort turns out to be more than the problem needs, and one pass is enough.

Each problem is taught the same way as in the last lectures, so that you can find the next one yourself: **by hand** on a tiny input, then **the slow way** with its cost counted, then **one change at a time**, each step checked against the one before, with the **finished version last**.

The six problems of the day: [Merge Two Sorted Arrays](/practice/code/merge-sorted-array/), [Wave Array](/practice/code/wave-array/) and [Array with consecutive elements](/practice/code/array-with-consecutive-elements/) are on the site already, and [Kth Smallest Element](/practice/code/kth-smallest-element/), [Chocolate Distribution](/practice/code/chocolate-distribution/) and [MaxMod](/practice/code/maxmod/) are new. The map gives a one-line description of each and not its statement, so the statements on the site are our own. Counting **inversions** with the merge of this lecture comes in the next lecture.

After this lecture you will be able to:

- merge two sorted lists with one comparison per item placed, into a new list and in place from the back
- write merge sort, say why it takes about n × log2(n) comparisons, and say why it keeps equal items in order
- find the kth smallest value, the closest m values and a wave by sorting, and say what the sort costs
- see when the sort is not needed: the second biggest distinct value, and the ends of a list that is a run

> [!key] A merge of two sorted lists compares the two front items and places the smaller, so it takes at most m + n − 1 comparisons; done from the back, it can be done in place. Merge sort is two sorted halves, merged: about n × log2(n) comparisons, stable. A sorted list gives the kth smallest at place k − 1, the closest m values as a window of neighbours, and a wave by swapping neighbours; and when only the ends matter, as in MaxMod and the run of consecutive numbers, one pass is enough.

## A puzzle: two piles of cards

You have two piles of numbered cards. Each pile is already sorted, with the smallest card on top. You want one sorted pile, and you may only compare two cards and move a card. Which cards do you compare, and how few comparisons can it take?

Only the two **top** cards. The smallest card of all is the top of one pile, so compare the two tops, move the smaller to the new pile, and repeat. Every comparison puts a card in its final place, so with 6 cards in all you make at most **5** comparisons, because the last card needs no partner. When one pile is empty, the rest of the other goes across as it is. That is the whole of the merge, and it is the heart of this lecture.

## Merge Two Sorted Arrays: look at the front of each

[Merge Two Sorted Arrays](/practice/code/merge-sorted-array/): the list `a` has `m` real items in order, then room for `n` more. The list `b` has `n` items in order. Put all of them into `a`, in order, **in place**. Either of `m` and `n` can be 0.

### By hand

With `a = [1, 3, 5, _, _, _]` (m = 3) and `b = [2, 4, 6]`, write the merged list, and say which two numbers are compared first and how many comparisons it takes.

<details>
<summary>Answer</summary>

The merged list is **[1, 2, 3, 4, 5, 6]**. The first comparison is 1 with 2: 1 is smaller and goes first. Then 3 with 2, 3 with 4, 5 with 4 and 5 with 6, which puts 5 down, and 6 is all that is left. That is **5** comparisons.

</details>

### Step 1: slide each item into place

Take the items of `b` one at a time. Slide the bigger items of `a` one place to the right to make room, and drop the item in. This is insertion sort, from lecture 17, with the items of `b` as the new ones. We count the slides.

````carousel

```python
# Step 1, the slow way: Merge Two Sorted Arrays. The sorted list a has m
# real items and room for n more, and the sorted list b has n items.
# Put all the items of b into a, in order. Insert each item of b: slide the
# bigger items of a one place to the right to make room, and drop it in.
# We count the slides.
def merge_by_inserting(a, m, b, n):
    a = list(a)
    size = m
    slides = 0
    for x in b:
        i = size
        while i > 0 and a[i - 1] > x:
            a[i] = a[i - 1]
            i -= 1
            slides += 1
        a[i] = x
        size += 1
    return a, slides


print(merge_by_inserting([1, 3, 5, 0, 0, 0], 3, [2, 4, 6], 3))
print(merge_by_inserting([0, 0], 0, [8, 9], 2))
print(merge_by_inserting([4, 5, 6, 0, 0, 0], 3, [1, 2, 3], 3))
print("m = n = 100000, all of b below all of a: 10^10 slides")
```

```text
([1, 2, 3, 4, 5, 6], 3)
([8, 9], 0)
([1, 2, 3, 4, 5, 6], 9)
m = n = 100000, all of b below all of a: 10^10 slides
```

<!-- slide -->

```javascript
// Step 1, the slow way: Merge Two Sorted Arrays. The sorted list a has m
// real items and room for n more, and the sorted list b has n items.
// Put all the items of b into a, in order. Insert each item of b: slide the
// bigger items of a one place to the right to make room, and drop it in.
// We count the slides.
const show = (xs) => "[" + xs.join(", ") + "]";

function mergeByInserting(a, m, b) {
  a = [...a];
  let size = m;
  let slides = 0;
  for (const x of b) {
    let i = size;
    while (i > 0 && a[i - 1] > x) {
      a[i] = a[i - 1];
      i -= 1;
      slides += 1;
    }
    a[i] = x;
    size += 1;
  }
  return `(${show(a)}, ${slides})`;
}

console.log(mergeByInserting([1, 3, 5, 0, 0, 0], 3, [2, 4, 6]));
console.log(mergeByInserting([0, 0], 0, [8, 9]));
console.log(mergeByInserting([4, 5, 6, 0, 0, 0], 3, [1, 2, 3]));
console.log("m = n = 100000, all of b below all of a: 10^10 slides");
```

```text
([1, 2, 3, 4, 5, 6], 3)
([8, 9], 0)
([1, 2, 3, 4, 5, 6], 9)
m = n = 100000, all of b below all of a: 10^10 slides
```

````

It is right. The work is the slides: 3 for the first example, and **9** for the third, where every item of `b` goes before every item of `a` (3 × 3). For m = n = 100,000 with all of `b` below all of `a`, it is 10¹⁰ slides, which is far too many for a list of 200,000 items.

### Step 2: take the smaller front

Both lists are sorted, so the smallest item that is not placed yet is at the **front** of one of them. Keep a pointer in each list, compare the two items they point at, copy the smaller to a new list and move that pointer on. When one list is used up, copy the rest of the other. Each comparison places one item, so a merge makes at most m + n − 1 comparisons. A tie takes the item of `a` first.

<!-- play: merge-runs -->
````carousel

```python
# Step 2: merge. Both lists are sorted, so the smallest item still to
# place is at the front of one of them. Keep one pointer in each list,
# compare the two items they point at, copy the smaller to a new list and
# move that pointer on. When one list runs out, copy the rest of the
# other. Each comparison places one item: at most m + n - 1 comparisons.
# We count them. Step 1 is the check.
def merge_front(a, m, b, n):
    out = []
    i = j = 0
    comparisons = 0
    while i < m and j < n:
        comparisons += 1
        if a[i] <= b[j]:
            out.append(a[i])
            i += 1
        else:
            out.append(b[j])
            j += 1
    out.extend(a[i:m])
    out.extend(b[j:n])
    return out, comparisons


def merge_by_inserting(a, m, b, n):
    a = list(a)
    size = m
    for x in b:
        i = size
        while i > 0 and a[i - 1] > x:
            a[i] = a[i - 1]
            i -= 1
        a[i] = x
        size += 1
    return a


print(merge_front([1, 3, 5, 0, 0, 0], 3, [2, 4, 6], 3))
print(merge_front([0, 0], 0, [8, 9], 2))
print(merge_front([4, 5, 6, 0, 0, 0], 3, [1, 2, 3], 3))
seed = 3
wrong = 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    m = seed % 8
    seed = (seed * 75 + 74) % 65537
    n = seed % 8
    a, b = [], []
    for k in range(m):
        seed = (seed * 75 + 74) % 65537
        a.append(seed % 30)
    for k in range(n):
        seed = (seed * 75 + 74) % 65537
        b.append(seed % 30)
    a.sort()
    b.sort()
    room = a + [0] * n
    fast = merge_front(room, m, b, n)[0]
    wrong += fast != merge_by_inserting(room, m, b, n)
print("500 random pairs of lists against step 1:", wrong, "wrong")
```

```text
([1, 2, 3, 4, 5, 6], 5)
([8, 9], 0)
([1, 2, 3, 4, 5, 6], 3)
500 random pairs of lists against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2: merge. Both lists are sorted, so the smallest item still to
// place is at the front of one of them. Keep one pointer in each list,
// compare the two items they point at, copy the smaller to a new list and
// move that pointer on. When one list runs out, copy the rest of the
// other. Each comparison places one item: at most m + n - 1 comparisons.
// We count them. Step 1 is the check.
const show = (xs) => "[" + xs.join(", ") + "]";

function mergeFront(a, m, b, n) {
  const out = [];
  let i = 0;
  let j = 0;
  let comparisons = 0;
  while (i < m && j < n) {
    comparisons += 1;
    if (a[i] <= b[j]) out.push(a[i++]);
    else out.push(b[j++]);
  }
  while (i < m) out.push(a[i++]);
  while (j < n) out.push(b[j++]);
  return [out, comparisons];
}

function mergeByInserting(a, m, b) {
  a = [...a];
  let size = m;
  for (const x of b) {
    let i = size;
    while (i > 0 && a[i - 1] > x) {
      a[i] = a[i - 1];
      i -= 1;
    }
    a[i] = x;
    size += 1;
  }
  return a;
}

const text = ([out, comparisons]) => `(${show(out)}, ${comparisons})`;
console.log(text(mergeFront([1, 3, 5, 0, 0, 0], 3, [2, 4, 6], 3)));
console.log(text(mergeFront([0, 0], 0, [8, 9], 2)));
console.log(text(mergeFront([4, 5, 6, 0, 0, 0], 3, [1, 2, 3], 3)));
let seed = 3;
let wrong = 0;
const byValue = (x, y) => x - y;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const m = seed % 8;
  seed = (seed * 75 + 74) % 65537;
  const n = seed % 8;
  const a = [];
  const b = [];
  for (let k = 0; k < m; k++) {
    seed = (seed * 75 + 74) % 65537;
    a.push(seed % 30);
  }
  for (let k = 0; k < n; k++) {
    seed = (seed * 75 + 74) % 65537;
    b.push(seed % 30);
  }
  a.sort(byValue);
  b.sort(byValue);
  const room = [...a, ...new Array(n).fill(0)];
  const fast = show(mergeFront(room, m, b, n)[0]);
  if (fast !== show(mergeByInserting(room, m, b))) wrong++;
}
console.log("500 random pairs of lists against step 1:", wrong, "wrong");
```

```text
([1, 2, 3, 4, 5, 6], 5)
([8, 9], 0)
([1, 2, 3, 4, 5, 6], 3)
500 random pairs of lists against step 1: 0 wrong
```

````

The comparisons are 5, 0 and 3 for the three examples, where step 1 slid 3, 0 and 9 times. The check is step 1, for 500 random pairs of lists. (Wikipedia describes the same loop: compare the front items, append the smaller to the output, and when one list is empty append the rest of the other.) This version builds a new list, though, and the problem asks for the result **in `a`**.

### Step 3: merge in place, from the back

Look at what `a` is: the real items at the front and **empty room** at the back. The biggest items belong at the back, so fill `a` from its last place. Keep a pointer `i` on the last real item of `a`, a pointer `j` on the last item of `b`, and a place `k` that starts at the last place of `a`. Put the bigger of `a[i]` and `b[j]` in place `k`, and move that pointer and `k` one step to the left. The place `k` is always `i + j + 1`, so it stays ahead of `i` while any item of `b` is left, and no item of `a` is overwritten before it was read. When `b` is used up, the rest of `a` is already where it belongs.

````carousel

```python
# Step 3, the finished version: merge in place, from the back. Step 2
# needs a new list. But a has room at its end, and the biggest items go
# there: keep a pointer on the last real item of a, one on the last item
# of b and one on the last place of a, and put the bigger of the two items
# in that place, moving its pointer and the place one step to the left.
# The place is never ahead of the items still to be read, so nothing is
# overwritten early. When b is used up, the rest of a is already where it
# belongs. Step 2 is the check.
def merge_back(a, m, b, n):
    i, j, k = m - 1, n - 1, m + n - 1
    comparisons = 0
    while j >= 0:
        if i >= 0:
            comparisons += 1
        if i >= 0 and a[i] > b[j]:
            a[k] = a[i]
            i -= 1
        else:
            a[k] = b[j]
            j -= 1
        k -= 1
    return a, comparisons


def merge_front(a, m, b, n):
    out = []
    i = j = 0
    while i < m and j < n:
        if a[i] <= b[j]:
            out.append(a[i])
            i += 1
        else:
            out.append(b[j])
            j += 1
    return out + a[i:m] + b[j:n]


a = [1, 3, 5, 0, 0, 0]
print(merge_back(a, 3, [2, 4, 6], 3), "(the same list a, changed)")
print(merge_back([0, 0], 0, [8, 9], 2))
print(merge_back([4, 5, 6, 0, 0, 0], 3, [1, 2, 3], 3))
print(merge_back([7, 0, 0], 1, [1, 2], 2))
seed = 3
wrong = 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    m = seed % 8
    seed = (seed * 75 + 74) % 65537
    n = seed % 8
    a, b = [], []
    for k in range(m):
        seed = (seed * 75 + 74) % 65537
        a.append(seed % 30)
    for k in range(n):
        seed = (seed * 75 + 74) % 65537
        b.append(seed % 30)
    a.sort()
    b.sort()
    want = merge_front(a + [9] * n, m, b, n)
    wrong += merge_back(a + [9] * n, m, b, n)[0] != want
print("500 random pairs of lists against step 2:", wrong, "wrong")
```

```text
([1, 2, 3, 4, 5, 6], 5) (the same list a, changed)
([8, 9], 0)
([1, 2, 3, 4, 5, 6], 3)
([1, 2, 7], 1)
500 random pairs of lists against step 2: 0 wrong
```

<!-- slide -->

```javascript
// Step 3, the finished version: merge in place, from the back. Step 2
// needs a new list. But a has room at its end, and the biggest items go
// there: keep a pointer on the last real item of a, one on the last item
// of b and one on the last place of a, and put the bigger of the two items
// in that place, moving its pointer and the place one step to the left.
// The place is never ahead of the items still to be read, so nothing is
// overwritten early. When b is used up, the rest of a is already where it
// belongs. Step 2 is the check.
const show = (xs) => "[" + xs.join(", ") + "]";

function mergeBack(a, m, b, n) {
  let i = m - 1;
  let j = n - 1;
  let k = m + n - 1;
  let comparisons = 0;
  while (j >= 0) {
    if (i >= 0) comparisons += 1;
    if (i >= 0 && a[i] > b[j]) a[k] = a[i--];
    else a[k] = b[j--];
    k -= 1;
  }
  return [a, comparisons];
}

function mergeFront(a, m, b, n) {
  const out = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) out.push(a[i] <= b[j] ? a[i++] : b[j++]);
  while (i < m) out.push(a[i++]);
  while (j < n) out.push(b[j++]);
  return out;
}

const text = ([out, comparisons]) => `(${show(out)}, ${comparisons})`;
console.log(text(mergeBack([1, 3, 5, 0, 0, 0], 3, [2, 4, 6], 3)),
  "(the same list a, changed)");
console.log(text(mergeBack([0, 0], 0, [8, 9], 2)));
console.log(text(mergeBack([4, 5, 6, 0, 0, 0], 3, [1, 2, 3], 3)));
console.log(text(mergeBack([7, 0, 0], 1, [1, 2], 2)));
let seed = 3;
let wrong = 0;
const byValue = (x, y) => x - y;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const m = seed % 8;
  seed = (seed * 75 + 74) % 65537;
  const n = seed % 8;
  const a = [];
  const b = [];
  for (let k = 0; k < m; k++) {
    seed = (seed * 75 + 74) % 65537;
    a.push(seed % 30);
  }
  for (let k = 0; k < n; k++) {
    seed = (seed * 75 + 74) % 65537;
    b.push(seed % 30);
  }
  a.sort(byValue);
  b.sort(byValue);
  const room = () => [...a, ...new Array(n).fill(9)];
  const want = show(mergeFront(room(), m, b, n));
  if (show(mergeBack(room(), m, b, n)[0]) !== want) wrong++;
}
console.log("500 random pairs of lists against step 2:", wrong, "wrong");
```

```text
([1, 2, 3, 4, 5, 6], 5) (the same list a, changed)
([8, 9], 0)
([1, 2, 3, 4, 5, 6], 3)
([1, 2, 7], 1)
500 random pairs of lists against step 2: 0 wrong
```

````

The same list `a` is changed in place, with 5, 0, 3 and 1 comparisons for the four examples (the last, `[7, 0, 0]` with `[1, 2]`, compares 7 and 2 once, and then the two items of `b` go into the room without a comparison). The check is step 2, for 500 random pairs. Merging from the **front** in place would overwrite items of `a` that have not been read: for `a = [4, 5, 6, _, _, _]` and `b = [1, 2, 3]` the first write puts 1 in place 0, on top of the 4.

## Merge sort: halves, merged

Merge sort puts the merge to work on a list that is not sorted at all. There is no problem of the day for it on the site: it is the tool that the others use. The task: sort a list of n numbers with about n × log2(n) comparisons.

### By hand

Sort `[5, 2, 4, 6, 1, 3]` by cutting it into two halves, sorting each half the same way, and merging. How many comparisons does it take?

<details>
<summary>Answer</summary>

The halves are [5, 2, 4] and [6, 1, 3]. [5, 2, 4] is [5] and [2, 4]: sorting [2, 4] takes 1 comparison, and merging [5] with [2, 4] takes 2, giving [2, 4, 5]. [6, 1, 3] is 1 comparison for [1, 3] and 2 to merge [6] with it, giving [1, 3, 6]. The last merge, [2, 4, 5] with [1, 3, 6], takes 5. The total is 1 + 2 + 1 + 2 + 5 = **11** comparisons, and the list is [1, 2, 3, 4, 5, 6].

</details>

### Step 1: insertion sort

Take each item and slide it back past the bigger ones before it, as in lecture 17. The worst list is the one in reverse order, where every item slides to the front. We count the comparisons.

````carousel

```python
# Step 1, the slow way: sort a list. Insertion sort takes each item and
# slides it back past the bigger ones before it, as in lecture 17. We
# count the comparisons, for a list in reverse order, the worst case.
def insertion_sort(a):
    a = list(a)
    comparisons = 0
    for i in range(1, len(a)):
        x = a[i]
        j = i - 1
        while j >= 0:
            comparisons += 1
            if a[j] <= x:
                break
            a[j + 1] = a[j]
            j -= 1
        a[j + 1] = x
    return a, comparisons


print(insertion_sort([5, 2, 4, 6, 1, 3]))
for n in (10, 100, 1000):
    print(f"n = {n}: reversed list, {insertion_sort(range(n, 0, -1))[1]} "
          "comparisons")
print("n = 100000: 4999950000 comparisons")
```

```text
([1, 2, 3, 4, 5, 6], 12)
n = 10: reversed list, 45 comparisons
n = 100: reversed list, 4950 comparisons
n = 1000: reversed list, 499500 comparisons
n = 100000: 4999950000 comparisons
```

<!-- slide -->

```javascript
// Step 1, the slow way: sort a list. Insertion sort takes each item and
// slides it back past the bigger ones before it, as in lecture 17. We
// count the comparisons, for a list in reverse order, the worst case.
function insertionSort(a) {
  a = [...a];
  let comparisons = 0;
  for (let i = 1; i < a.length; i++) {
    const x = a[i];
    let j = i - 1;
    while (j >= 0) {
      comparisons += 1;
      if (a[j] <= x) break;
      a[j + 1] = a[j];
      j -= 1;
    }
    a[j + 1] = x;
  }
  return [a, comparisons];
}

const [sorted, count] = insertionSort([5, 2, 4, 6, 1, 3]);
console.log(`([${sorted.join(", ")}], ${count})`);
for (const n of [10, 100, 1000]) {
  const reversed = Array.from({ length: n }, (_, i) => n - i);
  console.log(`n = ${n}: reversed list, ${insertionSort(reversed)[1]} ` +
    "comparisons");
}
console.log("n = 100000: 4999950000 comparisons");
```

```text
([1, 2, 3, 4, 5, 6], 12)
n = 10: reversed list, 45 comparisons
n = 100: reversed list, 4950 comparisons
n = 1000: reversed list, 499500 comparisons
n = 100000: 4999950000 comparisons
```

````

The six-item list takes 12 comparisons. For a reversed list the count is 1 + 2 + ... + (n − 1) = n(n − 1) / 2: 45, 4,950 and 499,500 for 10, 100 and 1,000 items, and **4,999,950,000** for 100,000. (Wikipedia gives the same shape: the best case, an already sorted list, is linear, and the worst case, a reversed list, is quadratic, with O(n²) comparisons and swaps.)

### Step 2: sort the halves and merge

A list of one item is sorted: that is the **base case**. Any other list is cut into two halves, each half is sorted with the same method, and the two sorted halves are merged by step 2 of the last section. The merge of two halves takes at most one comparison for each item. The halving goes about log2(n) levels deep (lecture 40), and on every level the merges together cover all n items, so the whole sort takes about **n × log2(n)** comparisons. On a tie the left item goes first, so equal items keep their order.

````carousel

```python
# Step 2, the finished version: merge sort. A list of one item is sorted.
# Any other list: sort its two halves with the same method, and merge them
# (step 2 of the last section, with the pointers). The merge takes at most
# one comparison for each item, there are about log2(n) levels of halving,
# and every level merges n items in all: about n * log2(n) comparisons.
# On a tie the left item goes first, so equal items keep their order. We
# count the comparisons. Step 1 is the check.
from math import log2

comparisons = 0


def merge_sort(a):
    global comparisons
    if len(a) <= 1:
        return a
    middle = len(a) // 2
    left = merge_sort(a[:middle])
    right = merge_sort(a[middle:])
    out = []
    i = j = 0
    while i < len(left) and j < len(right):
        comparisons += 1
        if left[i] <= right[j]:
            out.append(left[i])
            i += 1
        else:
            out.append(right[j])
            j += 1
    return out + left[i:] + right[j:]


def insertion_sort(a):
    a = list(a)
    for i in range(1, len(a)):
        x = a[i]
        j = i - 1
        while j >= 0 and a[j] > x:
            a[j + 1] = a[j]
            j -= 1
        a[j + 1] = x
    return a


print(merge_sort([5, 2, 4, 6, 1, 3]), comparisons, "comparisons")
def shuffled(n, seed):
    items = list(range(n))
    for i in range(n - 1, 0, -1):
        seed = (seed * 75 + 74) % 65537
        j = seed * 7919 % (i + 1)
        items[i], items[j] = items[j], items[i]
    return items


for n in (10, 100, 1000, 100000):
    comparisons = 0
    merge_sort(shuffled(n, n))
    print(f"n = {n}: {comparisons} comparisons, n * log2(n) = "
          f"{round(n * log2(n))}")
seed = 5
wrong = 0
for _ in range(300):
    items = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(seed % 40):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 20)
    wrong += merge_sort(items) != insertion_sort(items)
print("300 random lists against step 1:", wrong, "wrong")
```

```text
[1, 2, 3, 4, 5, 6] 11 comparisons
n = 10: 24 comparisons, n * log2(n) = 33
n = 100: 536 comparisons, n * log2(n) = 664
n = 1000: 8736 comparisons, n * log2(n) = 9966
n = 100000: 1536422 comparisons, n * log2(n) = 1660964
300 random lists against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: merge sort. A list of one item is sorted.
// Any other list: sort its two halves with the same method, and merge them
// (step 2 of the last section, with the pointers). The merge takes at most
// one comparison for each item, there are about log2(n) levels of halving,
// and every level merges n items in all: about n * log2(n) comparisons.
// On a tie the left item goes first, so equal items keep their order. We
// count the comparisons. Step 1 is the check.
let comparisons = 0;

function mergeSort(a) {
  if (a.length <= 1) return a;
  const middle = Math.floor(a.length / 2);
  const left = mergeSort(a.slice(0, middle));
  const right = mergeSort(a.slice(middle));
  const out = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    comparisons += 1;
    if (left[i] <= right[j]) out.push(left[i++]);
    else out.push(right[j++]);
  }
  return out.concat(left.slice(i), right.slice(j));
}

function insertionSort(a) {
  a = [...a];
  for (let i = 1; i < a.length; i++) {
    const x = a[i];
    let j = i - 1;
    while (j >= 0 && a[j] > x) {
      a[j + 1] = a[j];
      j -= 1;
    }
    a[j + 1] = x;
  }
  return a;
}

const show = (xs) => "[" + xs.join(", ") + "]";
console.log(show(mergeSort([5, 2, 4, 6, 1, 3])), comparisons,
  "comparisons");
function shuffled(n, seed) {
  const items = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    seed = (seed * 75 + 74) % 65537;
    const j = (seed * 7919) % (i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

for (const n of [10, 100, 1000, 100000]) {
  comparisons = 0;
  mergeSort(shuffled(n, n));
  console.log(`n = ${n}: ${comparisons} comparisons, n * log2(n) = ` +
    `${Math.round(n * Math.log2(n))}`);
}
let seed = 5;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const items = [];
  seed = (seed * 75 + 74) % 65537;
  const count = seed % 40;
  for (let k = 0; k < count; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push(seed % 20);
  }
  if (show(mergeSort(items)) !== show(insertionSort(items))) wrong++;
}
console.log("300 random lists against step 1:", wrong, "wrong");
```

```text
[1, 2, 3, 4, 5, 6] 11 comparisons
n = 10: 24 comparisons, n * log2(n) = 33
n = 100: 536 comparisons, n * log2(n) = 664
n = 1000: 8736 comparisons, n * log2(n) = 9966
n = 100000: 1536422 comparisons, n * log2(n) = 1660964
300 random lists against step 1: 0 wrong
```

````

The six-item list takes 11 comparisons, as by hand. For a shuffled list of 100,000 items the count is **1,536,422**, a little under n × log2(n) = 1,660,964, so it is about 3,250 times fewer than insertion sort needs for a reversed list of the same length. The check is step 1, for 300 random lists. (Wikipedia gives O(n log n) comparisons for merge sort in the average and worst case, and says that most implementations are stable, that is, equal items stay in the order they had.) The price is memory: the lists that the merges build, about n items extra. Everything below uses `sorted(...)` in Python and `.sort(byValue)` in JavaScript, which cost about the same as this.

## Kth Smallest Element: sort, then read the place

[Kth Smallest Element](/practice/code/kth-smallest-element/): return the kth smallest value of a list, counting k from 1, with every copy of a repeated value counting on its own.

### By hand

What is the 3rd smallest value of `[7, 10, 4, 3, 20, 15]`? And of `[2, 2, 1, 3]`?

<details>
<summary>Answer</summary>

Sorted, the first list is 3, 4, 7, 10, 15, 20, and the third is **7**. The second sorted is 1, 2, 2, 3, and the third is **2**: the two 2s are the 2nd and the 3rd.

</details>

### Step 1: take the smallest away k times

Find the smallest value and remove it, k times. The last one removed is the kth smallest. Every search looks at everything that is left. We count the looks.

````carousel

```python
# Step 1, the slow way: Kth Smallest Element. Find the kth smallest value
# of a list (the first is the smallest). Take the smallest away k - 1
# times; the smallest that is left is the answer. Each search for the
# smallest looks at every item that is left. We count the looks.
def kth_smallest_removing(a, k):
    a = list(a)
    looks = 0
    for _ in range(k):
        best = 0
        for i in range(1, len(a)):
            looks += 1
            if a[i] < a[best]:
                best = i
        value = a.pop(best)
    return value, looks


for a, k in [([7, 10, 4, 3, 20, 15], 3), ([5], 1), ([2, 2, 1, 3], 3),
             ([9, 8, 7, 6, 5], 5)]:
    print(f"{str(a):22s} k = {k} -> {kth_smallest_removing(a, k)}")
n = 100000
half = n // 2
print(f"n = {n}, k = n / 2: about {n * half - half * half // 2} looks")
```

```text
[7, 10, 4, 3, 20, 15]  k = 3 -> (7, 12)
[5]                    k = 1 -> (5, 0)
[2, 2, 1, 3]           k = 3 -> (2, 6)
[9, 8, 7, 6, 5]        k = 5 -> (9, 10)
n = 100000, k = n / 2: about 3750000000 looks
```

<!-- slide -->

```javascript
// Step 1, the slow way: Kth Smallest Element. Find the kth smallest value
// of a list (the first is the smallest). Take the smallest away k - 1
// times; the smallest that is left is the answer. Each search for the
// smallest looks at every item that is left. We count the looks.
function kthSmallestRemoving(a, k) {
  a = [...a];
  let looks = 0;
  let value = 0;
  for (let round = 0; round < k; round++) {
    let best = 0;
    for (let i = 1; i < a.length; i++) {
      looks += 1;
      if (a[i] < a[best]) best = i;
    }
    value = a.splice(best, 1)[0];
  }
  return `(${value}, ${looks})`;
}

const cases = [[[7, 10, 4, 3, 20, 15], 3], [[5], 1], [[2, 2, 1, 3], 3],
  [[9, 8, 7, 6, 5], 5]];
for (const [a, k] of cases) {
  const name = "[" + a.join(", ") + "]";
  const result = kthSmallestRemoving(a, k);
  console.log(`${name.padEnd(22)} k = ${k} -> ${result}`);
}
const n = 100000;
const half = n / 2;
const looks = n * half - Math.floor(half * half / 2);
console.log(`n = ${n}, k = n / 2: about ${looks} looks`);
```

```text
[7, 10, 4, 3, 20, 15]  k = 3 -> (7, 12)
[5]                    k = 1 -> (5, 0)
[2, 2, 1, 3]           k = 3 -> (2, 6)
[9, 8, 7, 6, 5]        k = 5 -> (9, 10)
n = 100000, k = n / 2: about 3750000000 looks
```

````

The first example takes 5 + 4 + 3 = 12 looks. For n = 100,000 and k = n / 2 it is about **3,750,000,000** looks, and it only gets worse as k grows toward n.

### Step 2: sort, and read the place

Sort the list. The kth smallest value is at place **k − 1** (places count from 0), whatever k is. Sorting costs about n × log2(n) comparisons: about 1,660,964 for n = 100,000. Removing costs about k × n, so it only wins when k is below log2(n), which is 17 here. The check is step 1, for 400 random lists.

````carousel

```python
# Step 2, the finished version: sort, and read the place. The kth smallest
# value of a list is the one at place k - 1 of the sorted list, and
# sorting costs about n * log2(n) comparisons (the merge sort of this
# lecture), however big k is. Step 1 is the check.
from math import log2


def kth_smallest(a, k):
    return sorted(a)[k - 1]


def kth_smallest_removing(a, k):
    a = list(a)
    for _ in range(k):
        value = a.pop(a.index(min(a)))
    return value


for a, k in [([7, 10, 4, 3, 20, 15], 3), ([5], 1), ([2, 2, 1, 3], 3),
             ([9, 8, 7, 6, 5], 5)]:
    print(f"{str(a):22s} k = {k} -> {kth_smallest(a, k)}")
n = 100000
print(f"n = {n}: about {round(n * log2(n))} comparisons, for every k")
print(f"removing: k * n looks, so it wins only when k < log2(n) = "
      f"{round(log2(n))}")
seed = 4
wrong = 0
for _ in range(400):
    items = []
    seed = (seed * 75 + 74) % 65537
    size = 1 + seed % 30
    for _ in range(size):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 25)
    seed = (seed * 75 + 74) % 65537
    k = 1 + seed % size
    wrong += kth_smallest(items, k) != kth_smallest_removing(items, k)
print("400 random lists against step 1:", wrong, "wrong")
```

```text
[7, 10, 4, 3, 20, 15]  k = 3 -> 7
[5]                    k = 1 -> 5
[2, 2, 1, 3]           k = 3 -> 2
[9, 8, 7, 6, 5]        k = 5 -> 9
n = 100000: about 1660964 comparisons, for every k
removing: k * n looks, so it wins only when k < log2(n) = 17
400 random lists against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: sort, and read the place. The kth smallest
// value of a list is the one at place k - 1 of the sorted list, and
// sorting costs about n * log2(n) comparisons (the merge sort of this
// lecture), however big k is. Step 1 is the check.
const byValue = (x, y) => x - y;
const kthSmallest = (a, k) => [...a].sort(byValue)[k - 1];

function kthSmallestRemoving(a, k) {
  a = [...a];
  let value = 0;
  for (let round = 0; round < k; round++) {
    value = a.splice(a.indexOf(Math.min(...a)), 1)[0];
  }
  return value;
}

const cases = [[[7, 10, 4, 3, 20, 15], 3], [[5], 1], [[2, 2, 1, 3], 3],
  [[9, 8, 7, 6, 5], 5]];
for (const [a, k] of cases) {
  const name = "[" + a.join(", ") + "]";
  console.log(`${name.padEnd(22)} k = ${k} -> ${kthSmallest(a, k)}`);
}
const n = 100000;
console.log(`n = ${n}: about ${Math.round(n * Math.log2(n))} comparisons,`,
  "for every k");
console.log("removing: k * n looks, so it wins only when k < log2(n) =",
  `${Math.round(Math.log2(n))}`);
let seed = 4;
let wrong = 0;
for (let t = 0; t < 400; t++) {
  const items = [];
  seed = (seed * 75 + 74) % 65537;
  const size = 1 + (seed % 30);
  for (let i = 0; i < size; i++) {
    seed = (seed * 75 + 74) % 65537;
    items.push(seed % 25);
  }
  seed = (seed * 75 + 74) % 65537;
  const k = 1 + (seed % size);
  if (kthSmallest(items, k) !== kthSmallestRemoving(items, k)) wrong++;
}
console.log("400 random lists against step 1:", wrong, "wrong");
```

```text
[7, 10, 4, 3, 20, 15]  k = 3 -> 7
[5]                    k = 1 -> 5
[2, 2, 1, 3]           k = 3 -> 2
[9, 8, 7, 6, 5]        k = 5 -> 9
n = 100000: about 1660964 comparisons, for every k
removing: k * n looks, so it wins only when k < log2(n) = 17
400 random lists against step 1: 0 wrong
```

````

Sorting does more than the problem needs, since only one place of the sorted list is read. (Wikipedia says the same: sorting and then reading is the baseline, its cost is dominated by the sort, and **quickselect**, which works on only one side of a partition, takes O(n) expected time but O(n²) in the worst case with bad pivots. A later lecture of this track builds the partition that it uses.)

## Chocolate Distribution: sort, then slide a window

[Chocolate Distribution](/practice/code/chocolate-distribution/): packets hold different numbers of chocolates, and `m` students get one packet each. Return the smallest possible **difference** between the biggest and the smallest packet that is given out, or -1 when there are fewer packets than students.

### By hand

The packets are `[7, 3, 2, 4, 9, 12, 56]` and there are 3 students. What is the smallest difference?

<details>
<summary>Answer</summary>

Sort the packets: 2, 3, 4, 7, 9, 12, 56. Three packets next to each other have the differences 2 (2, 3, 4), 4, 5, 5 and 47. The smallest is **2**, for the packets 2, 3 and 4.

</details>

### Step 1: try every choice of m packets

For each choice of m packets, take the biggest minus the smallest, and keep the smallest of those. We count the choices.

````carousel

```python
# Step 1, the slow way: Chocolate Distribution. Packets hold different
# numbers of chocolates, and m students get one packet each. Minimise the
# difference between the biggest and the smallest packet given out. Try
# every choice of m packets. We count the choices.
from itertools import combinations


def chocolate_all(packets, m):
    best = None
    tried = 0
    for chosen in combinations(packets, m):
        tried += 1
        gap = max(chosen) - min(chosen)
        if best is None or gap < best:
            best = gap
    return best, tried


for packets, m in [([7, 3, 2, 4, 9, 12, 56], 3), ([3, 4, 1, 9, 56, 7, 9,
                    12], 5), ([5, 5, 5], 2), ([10, 20], 2)]:
    print(f"{str(packets):30s} m = {m} -> {chocolate_all(packets, m)}")
print("n = 100000, m = 50000: more choices than atoms in the universe")
```

```text
[7, 3, 2, 4, 9, 12, 56]        m = 3 -> (2, 35)
[3, 4, 1, 9, 56, 7, 9, 12]     m = 5 -> (6, 56)
[5, 5, 5]                      m = 2 -> (0, 3)
[10, 20]                       m = 2 -> (10, 1)
n = 100000, m = 50000: more choices than atoms in the universe
```

<!-- slide -->

```javascript
// Step 1, the slow way: Chocolate Distribution. Packets hold different
// numbers of chocolates, and m students get one packet each. Minimise the
// difference between the biggest and the smallest packet given out. Try
// every choice of m packets. We count the choices.
function chocolateAll(packets, m) {
  let best = null;
  let tried = 0;
  const chosen = [];
  function choose(from) {
    if (chosen.length === m) {
      tried += 1;
      const gap = Math.max(...chosen) - Math.min(...chosen);
      if (best === null || gap < best) best = gap;
      return;
    }
    for (let i = from; i < packets.length; i++) {
      chosen.push(packets[i]);
      choose(i + 1);
      chosen.pop();
    }
  }
  choose(0);
  return `(${best}, ${tried})`;
}

const cases = [[[7, 3, 2, 4, 9, 12, 56], 3],
  [[3, 4, 1, 9, 56, 7, 9, 12], 5], [[5, 5, 5], 2], [[10, 20], 2]];
for (const [packets, m] of cases) {
  const name = "[" + packets.join(", ") + "]";
  console.log(`${name.padEnd(30)} m = ${m} -> ${chocolateAll(packets, m)}`);
}
console.log("n = 100000, m = 50000: more choices than atoms in the",
  "universe");
```

```text
[7, 3, 2, 4, 9, 12, 56]        m = 3 -> (2, 35)
[3, 4, 1, 9, 56, 7, 9, 12]     m = 5 -> (6, 56)
[5, 5, 5]                      m = 2 -> (0, 3)
[10, 20]                       m = 2 -> (10, 1)
n = 100000, m = 50000: more choices than atoms in the universe
```

````

The seven packets with three students make 35 choices, and eight packets with five students make 56: the count is C(n, m) (lecture 39). For n = 100,000 and m = 50,000 there are more choices than atoms in the universe.

### Step 2: sort, and slide a window of m

Take any choice of m packets, with the smallest `s` and the biggest `t`. Every packet of the list between `s` and `t` could be given out without making the gap wider, and there are at least m of them. So m **neighbours** in the sorted list do at least as well, and the best choice can be one **window** of m neighbours. The gap of the window that starts at place i is `sorted[i + m − 1] − sorted[i]`, and there are n − m + 1 windows. The check is step 1, for 300 random lists.

````carousel

```python
# Step 2, the finished version: sort, and slide a window. Take any choice
# of m packets, with the smallest s and the biggest t. Every packet of the
# list between s and t could be given out without making the gap wider,
# and there are at least m of them, so m neighbours in the sorted list do
# at least as well. So look at every window of m neighbours: the gap is
# its last item minus its first. Step 1 is the check, for 300 random
# lists.
from itertools import combinations


def chocolate(packets, m):
    ordered = sorted(packets)
    return min(ordered[i + m - 1] - ordered[i]
               for i in range(len(ordered) - m + 1))


def chocolate_all(packets, m):
    return min(max(c) - min(c) for c in combinations(packets, m))


for packets, m in [([7, 3, 2, 4, 9, 12, 56], 3), ([3, 4, 1, 9, 56, 7, 9,
                    12], 5), ([5, 5, 5], 2), ([10, 20], 2)]:
    print(f"{str(packets):30s} m = {m} -> {chocolate(packets, m)}")
print("sorted [7, 3, 2, 4, 9, 12, 56]:", sorted([7, 3, 2, 4, 9, 12, 56]),
      "the window 2, 3, 4 has the gap 2")
print("n = 100000: one sort, then 100000 windows")
seed = 8
wrong = 0
for _ in range(300):
    items = []
    seed = (seed * 75 + 74) % 65537
    size = 1 + seed % 9
    for _ in range(size):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 50)
    seed = (seed * 75 + 74) % 65537
    m = 1 + seed % size
    wrong += chocolate(items, m) != chocolate_all(items, m)
print("300 random lists against step 1:", wrong, "wrong")
```

```text
[7, 3, 2, 4, 9, 12, 56]        m = 3 -> 2
[3, 4, 1, 9, 56, 7, 9, 12]     m = 5 -> 6
[5, 5, 5]                      m = 2 -> 0
[10, 20]                       m = 2 -> 10
sorted [7, 3, 2, 4, 9, 12, 56]: [2, 3, 4, 7, 9, 12, 56] the window 2, 3, 4 has the gap 2
n = 100000: one sort, then 100000 windows
300 random lists against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: sort, and slide a window. Take any choice
// of m packets, with the smallest s and the biggest t. Every packet of the
// list between s and t could be given out without making the gap wider,
// and there are at least m of them, so m neighbours in the sorted list do
// at least as well. So look at every window of m neighbours: the gap is
// its last item minus its first. Step 1 is the check, for 300 random
// lists.
const byValue = (x, y) => x - y;

function chocolate(packets, m) {
  const ordered = [...packets].sort(byValue);
  let best = Infinity;
  for (let i = 0; i + m <= ordered.length; i++) {
    best = Math.min(best, ordered[i + m - 1] - ordered[i]);
  }
  return best;
}

function chocolateAll(packets, m) {
  let best = Infinity;
  const chosen = [];
  function choose(from) {
    if (chosen.length === m) {
      best = Math.min(best, Math.max(...chosen) - Math.min(...chosen));
      return;
    }
    for (let i = from; i < packets.length; i++) {
      chosen.push(packets[i]);
      choose(i + 1);
      chosen.pop();
    }
  }
  choose(0);
  return best;
}

const show = (xs) => "[" + xs.join(", ") + "]";
const cases = [[[7, 3, 2, 4, 9, 12, 56], 3],
  [[3, 4, 1, 9, 56, 7, 9, 12], 5], [[5, 5, 5], 2], [[10, 20], 2]];
for (const [packets, m] of cases) {
  console.log(`${show(packets).padEnd(30)} m = ${m} -> ` +
    `${chocolate(packets, m)}`);
}
console.log("sorted [7, 3, 2, 4, 9, 12, 56]:",
  show([7, 3, 2, 4, 9, 12, 56].sort(byValue)),
  "the window 2, 3, 4 has the gap 2");
console.log("n = 100000: one sort, then 100000 windows");
let seed = 8;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const items = [];
  seed = (seed * 75 + 74) % 65537;
  const size = 1 + (seed % 9);
  for (let i = 0; i < size; i++) {
    seed = (seed * 75 + 74) % 65537;
    items.push(seed % 50);
  }
  seed = (seed * 75 + 74) % 65537;
  const m = 1 + (seed % size);
  if (chocolate(items, m) !== chocolateAll(items, m)) wrong++;
}
console.log("300 random lists against step 1:", wrong, "wrong");
```

```text
[7, 3, 2, 4, 9, 12, 56]        m = 3 -> 2
[3, 4, 1, 9, 56, 7, 9, 12]     m = 5 -> 6
[5, 5, 5]                      m = 2 -> 0
[10, 20]                       m = 2 -> 10
sorted [7, 3, 2, 4, 9, 12, 56]: [2, 3, 4, 7, 9, 12, 56] the window 2, 3, 4 has the gap 2
n = 100000: one sort, then 100000 windows
300 random lists against step 1: 0 wrong
```

````

The window 2, 3, 4 gives 2, as by hand. For n = 100,000 the cost is one sort and 100,000 windows: about 1,760,000 steps. The case m > n has no window at all, and the answer is -1.

## MaxMod: you only need the two biggest

[MaxMod](/practice/code/maxmod/): for a list of whole numbers, each at least 1, return the biggest value of `a[i] % a[j]` over all pairs of different places i and j. A list of one value gives 0.

### By hand

What is the biggest remainder for `[3, 5, 9]`?

<details>
<summary>Answer</summary>

3 % 5 = 3 and 3 % 9 = 3. 5 % 3 = 2 and 5 % 9 = 5. 9 % 3 = 0 and 9 % 5 = 4. The biggest is **5**, which is 5 % 9, the second biggest value on the biggest.

</details>

### Step 1: try every pair

Compute `a[i] % a[j]` for every pair of different places and keep the biggest. We count the pairs.

````carousel

```python
# Step 1, the slow way: MaxMod. Find the biggest value of a[i] % a[j] over
# all pairs of different places i and j (every value is at least 1). Try
# every pair. We count the pairs.
def max_mod_pairs(a):
    best = 0
    pairs = 0
    for i in range(len(a)):
        for j in range(len(a)):
            if i != j:
                pairs += 1
                best = max(best, a[i] % a[j])
    return best, pairs


for a in [[3, 5, 9], [4, 4, 4], [7], [10, 3, 10, 6], [1, 2], [2, 7, 7, 3]]:
    print(f"{str(a):16s} -> {max_mod_pairs(a)}")
n = 100000
print(f"n = {n}: {n * (n - 1)} pairs")
```

```text
[3, 5, 9]        -> (5, 6)
[4, 4, 4]        -> (0, 6)
[7]              -> (0, 0)
[10, 3, 10, 6]   -> (6, 12)
[1, 2]           -> (1, 2)
[2, 7, 7, 3]     -> (3, 12)
n = 100000: 9999900000 pairs
```

<!-- slide -->

```javascript
// Step 1, the slow way: MaxMod. Find the biggest value of a[i] % a[j] over
// all pairs of different places i and j (every value is at least 1). Try
// every pair. We count the pairs.
function maxModPairs(a) {
  let best = 0;
  let pairs = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < a.length; j++) {
      if (i !== j) {
        pairs += 1;
        best = Math.max(best, a[i] % a[j]);
      }
    }
  }
  return `(${best}, ${pairs})`;
}

const cases = [[3, 5, 9], [4, 4, 4], [7], [10, 3, 10, 6], [1, 2],
  [2, 7, 7, 3]];
for (const a of cases) {
  const name = "[" + a.join(", ") + "]";
  console.log(`${name.padEnd(16)} -> ${maxModPairs(a)}`);
}
const n = 100000;
console.log(`n = ${n}: ${n * (n - 1)} pairs`);
```

```text
[3, 5, 9]        -> (5, 6)
[4, 4, 4]        -> (0, 6)
[7]              -> (0, 0)
[10, 3, 10, 6]   -> (6, 12)
[1, 2]           -> (1, 2)
[2, 7, 7, 3]     -> (3, 12)
n = 100000: 9999900000 pairs
```

````

It is right, and it looks at n × (n − 1) pairs: 6 for three values, and **9,999,900,000** for 100,000.

### Step 2: the second biggest value

Let M be the biggest value and s the biggest value below M. The pair (s, M) gives s % M = s. No pair beats it: x % M is x, which is at most s, or 0 when x is M itself; and x % y for a y below M is **below y**, and y is at most s. If every value is the same the answer is 0, since there is no value below M. So the answer is the second biggest **distinct** value: sort the distinct values and read the one before the last. The check is step 1, for 500 random lists.

````carousel

```python
# Step 2: the answer is the second biggest value. Let M be the biggest
# value and s the biggest value below M. The pair (s, M) gives s % M = s.
# No pair beats it: x % M is x (at most s) or 0, and x % y with y < M is
# below y, and y is at most s. If every value is the same, the answer is
# 0. Sort the distinct values and read the second from the end. Step 1
# is the check.
def max_mod_pairs(a):
    best = 0
    for i in range(len(a)):
        for j in range(len(a)):
            if i != j:
                best = max(best, a[i] % a[j])
    return best


def max_mod_sorted(a):
    distinct = sorted(set(a))
    return distinct[-2] if len(distinct) > 1 else 0


for a in [[3, 5, 9], [4, 4, 4], [7], [10, 3, 10, 6], [1, 2], [2, 7, 7, 3]]:
    print(f"{str(sorted(set(a))):12s} -> {max_mod_sorted(a)}")
seed = 5
wrong = 0
for _ in range(500):
    items = []
    seed = (seed * 75 + 74) % 65537
    size = 1 + seed % 8
    for _ in range(size):
        seed = (seed * 75 + 74) % 65537
        items.append(1 + seed % 30)
    wrong += max_mod_sorted(items) != max_mod_pairs(items)
print("500 random lists against step 1:", wrong, "wrong")
```

```text
[3, 5, 9]    -> 5
[4]          -> 0
[7]          -> 0
[3, 6, 10]   -> 6
[1, 2]       -> 1
[2, 3, 7]    -> 3
500 random lists against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2: the answer is the second biggest value. Let M be the biggest
// value and s the biggest value below M. The pair (s, M) gives s % M = s.
// No pair beats it: x % M is x (at most s) or 0, and x % y with y < M is
// below y, and y is at most s. If every value is the same, the answer is
// 0. Sort the distinct values and read the second from the end. Step 1
// is the check.
const byValue = (x, y) => x - y;

function maxModPairs(a) {
  let best = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < a.length; j++) {
      if (i !== j) best = Math.max(best, a[i] % a[j]);
    }
  }
  return best;
}

function maxModSorted(a) {
  const distinct = [...new Set(a)].sort(byValue);
  return distinct.length > 1 ? distinct[distinct.length - 2] : 0;
}

const cases = [[3, 5, 9], [4, 4, 4], [7], [10, 3, 10, 6], [1, 2],
  [2, 7, 7, 3]];
for (const a of cases) {
  const name = "[" + [...new Set(a)].sort(byValue).join(", ") + "]";
  console.log(`${name.padEnd(12)} -> ${maxModSorted(a)}`);
}
let seed = 5;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  const items = [];
  seed = (seed * 75 + 74) % 65537;
  const size = 1 + (seed % 8);
  for (let i = 0; i < size; i++) {
    seed = (seed * 75 + 74) % 65537;
    items.push(1 + (seed % 30));
  }
  if (maxModSorted(items) !== maxModPairs(items)) wrong++;
}
console.log("500 random lists against step 1:", wrong, "wrong");
```

```text
[3, 5, 9]    -> 5
[4]          -> 0
[7]          -> 0
[3, 6, 10]   -> 6
[1, 2]       -> 1
[2, 3, 7]    -> 3
500 random lists against step 1: 0 wrong
```

````

The values 10, 3, 10, 6 have the distinct values 3, 6, 10, and the answer is 6. A second biggest **place** would be wrong here: after sorting, the second from the end is 10 again.

### Step 3: keep two values, no sort

Only the biggest value and the biggest value below it matter, so keep those two while looking at each item once: a value above `top` pushes `top` down to `second`, and a value between `second` and `top` replaces `second`. This is one pass, n steps, with no sort and no extra list. The check is step 2, and so is step 1, for 500 random lists.

````carousel

```python
# Step 3: no sort. Only the biggest value and the biggest value below it
# matter, so keep those two while looking at each item once. Step 2 is
# the check, and so is step 1.
def max_mod_sorted(a):
    distinct = sorted(set(a))
    return distinct[-2] if len(distinct) > 1 else 0


def max_mod(a):
    top = 0          # the biggest value so far (every value is >= 1)
    second = 0       # the biggest value below top; 0 means none yet
    for x in a:
        if x > top:
            second = top
            top = x
        elif second < x < top:
            second = x
    return second


for a in [[3, 5, 9], [4, 4, 4], [7], [10, 3, 10, 6], [1, 2], [2, 7, 7, 3]]:
    print(f"{str(a):16s} -> {max_mod(a)}")
n = 100000
print(f"n = {n}: {n} looks, one pass, no sort")
seed = 6
wrong = 0
for _ in range(500):
    items = []
    seed = (seed * 75 + 74) % 65537
    size = 1 + seed % 10
    for _ in range(size):
        seed = (seed * 75 + 74) % 65537
        items.append(1 + seed % 12)
    wrong += max_mod(items) != max_mod_sorted(items)
print("500 random lists against step 2:", wrong, "wrong")
```

```text
[3, 5, 9]        -> 5
[4, 4, 4]        -> 0
[7]              -> 0
[10, 3, 10, 6]   -> 6
[1, 2]           -> 1
[2, 7, 7, 3]     -> 3
n = 100000: 100000 looks, one pass, no sort
500 random lists against step 2: 0 wrong
```

<!-- slide -->

```javascript
// Step 3: no sort. Only the biggest value and the biggest value below it
// matter, so keep those two while looking at each item once. Step 2 is
// the check, and so is step 1.
const byValue = (x, y) => x - y;

function maxModSorted(a) {
  const distinct = [...new Set(a)].sort(byValue);
  return distinct.length > 1 ? distinct[distinct.length - 2] : 0;
}

function maxMod(a) {
  let top = 0;       // the biggest value so far (every value is >= 1)
  let second = 0;    // the biggest value below top; 0 means none yet
  for (const x of a) {
    if (x > top) {
      second = top;
      top = x;
    } else if (second < x && x < top) {
      second = x;
    }
  }
  return second;
}

const cases = [[3, 5, 9], [4, 4, 4], [7], [10, 3, 10, 6], [1, 2],
  [2, 7, 7, 3]];
for (const a of cases) {
  const name = "[" + a.join(", ") + "]";
  console.log(`${name.padEnd(16)} -> ${maxMod(a)}`);
}
const n = 100000;
console.log(`n = ${n}: ${n} looks, one pass, no sort`);
let seed = 6;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  const items = [];
  seed = (seed * 75 + 74) % 65537;
  const size = 1 + (seed % 10);
  for (let i = 0; i < size; i++) {
    seed = (seed * 75 + 74) % 65537;
    items.push(1 + (seed % 12));
  }
  if (maxMod(items) !== maxModSorted(items)) wrong++;
}
console.log("500 random lists against step 2:", wrong, "wrong");
```

```text
[3, 5, 9]        -> 5
[4, 4, 4]        -> 0
[7]              -> 0
[10, 3, 10, 6]   -> 6
[1, 2]           -> 1
[2, 7, 7, 3]     -> 3
n = 100000: 100000 looks, one pass, no sort
500 random lists against step 2: 0 wrong
```

````

## Wave Array: sort, then swap neighbours

[Wave Array](/practice/code/wave-array/): rearrange a list so that `a0 >= a1 <= a2 >= a3 <= a4 ...`, and return the smallest such list in dictionary order (compare two lists at the first place where they differ).

### By hand

Write one wave for `[1, 2, 3, 4]`, and then the smallest one.

<details>
<summary>Answer</summary>

One wave is **[3, 1, 4, 2]**: 3 ≥ 1 ≤ 4 ≥ 2. There are five waves of these four numbers: [2, 1, 4, 3], [3, 1, 4, 2], [3, 2, 4, 1], [4, 1, 3, 2] and [4, 2, 3, 1]. The smallest in dictionary order is **[2, 1, 4, 3]**.

</details>

### Step 1: try every order

Go through every order of the values, keep the waves, and take the first in dictionary order. We count the orders and the waves.

````carousel

```python
# Step 1, the slow way: Wave Array. Put the values in an order with
# a0 >= a1 <= a2 >= a3 <= a4 ... and give the smallest such order (the
# first in dictionary order). Try every order of the values. We count the
# orders and how many of them are waves.
from itertools import permutations


def is_wave(b):
    for i in range(len(b) - 1):
        if i % 2 == 0 and b[i] < b[i + 1]:
            return False
        if i % 2 == 1 and b[i] > b[i + 1]:
            return False
    return True


def wave_by_trying_every_order(values):
    best = None
    orders = 0
    waves = 0
    for order in permutations(values):
        orders += 1
        if is_wave(order):
            waves += 1
            if best is None or list(order) < best:
                best = list(order)
    return best, orders, waves


for a in [[1, 2, 3, 4], [5, 1, 3, 2, 2], [7], [3, 3, 3], [1, 2, 3]]:
    print(f"{str(a):16s} -> {wave_by_trying_every_order(a)}")
print("n = 20: 2432902008176640000 orders; n = 100000: hopeless")
```

```text
[1, 2, 3, 4]     -> ([2, 1, 4, 3], 24, 5)
[5, 1, 3, 2, 2]  -> ([2, 1, 3, 2, 5], 120, 24)
[7]              -> ([7], 1, 1)
[3, 3, 3]        -> ([3, 3, 3], 6, 6)
[1, 2, 3]        -> ([2, 1, 3], 6, 2)
n = 20: 2432902008176640000 orders; n = 100000: hopeless
```

<!-- slide -->

```javascript
// Step 1, the slow way: Wave Array. Put the values in an order with
// a0 >= a1 <= a2 >= a3 <= a4 ... and give the smallest such order (the
// first in dictionary order). Try every order of the values. We count the
// orders and how many of them are waves.
function isWave(b) {
  for (let i = 0; i < b.length - 1; i++) {
    if (i % 2 === 0 && b[i] < b[i + 1]) return false;
    if (i % 2 === 1 && b[i] > b[i + 1]) return false;
  }
  return true;
}

function comesBefore(p, q) {
  for (let i = 0; i < p.length; i++) {
    if (p[i] !== q[i]) return p[i] < q[i];
  }
  return false;
}

function waveByTryingEveryOrder(values) {
  let best = null;
  let orders = 0;
  let waves = 0;
  const order = [];
  const used = values.map(() => false);
  function place() {
    if (order.length === values.length) {
      orders += 1;
      if (isWave(order)) {
        waves += 1;
        if (best === null || comesBefore(order, best)) best = [...order];
      }
      return;
    }
    for (let i = 0; i < values.length; i++) {
      if (!used[i]) {
        used[i] = true;
        order.push(values[i]);
        place();
        order.pop();
        used[i] = false;
      }
    }
  }
  place();
  return `([${best.join(", ")}], ${orders}, ${waves})`;
}

const cases = [[1, 2, 3, 4], [5, 1, 3, 2, 2], [7], [3, 3, 3], [1, 2, 3]];
for (const a of cases) {
  const name = "[" + a.join(", ") + "]";
  console.log(`${name.padEnd(16)} -> ${waveByTryingEveryOrder(a)}`);
}
console.log("n = 20: 2432902008176640000 orders; n = 100000: hopeless");
```

```text
[1, 2, 3, 4]     -> ([2, 1, 4, 3], 24, 5)
[5, 1, 3, 2, 2]  -> ([2, 1, 3, 2, 5], 120, 24)
[7]              -> ([7], 1, 1)
[3, 3, 3]        -> ([3, 3, 3], 6, 6)
[1, 2, 3]        -> ([2, 1, 3], 6, 2)
n = 20: 2432902008176640000 orders; n = 100000: hopeless
```

````

For [1, 2, 3, 4] there are 24 orders and 5 of them are waves. For 20 values there are 2,432,902,008,176,640,000 orders, and for 100,000 there is no hope.

### Step 2: sort, then swap each pair

The smallest value cannot go first: `a0 >= a1` means the value at place 1 is no bigger, so the smallest value goes at place 1, and the smallest value that is left, the second smallest, goes at place 0. The same argument holds for the next pair, places 2 and 3, and so on. So sort the list, and swap places 0 and 1, then 2 and 3, and so on. If there is an odd one out, it stays last. The check is step 1, for 300 random lists.

````carousel

```python
# Step 2, the finished version: sort, then swap each pair of neighbours.
# The smallest value cannot go first: a0 >= a1 means a1 is no bigger, so
# the smallest value goes at place 1, and the second smallest, the
# smallest left, goes at place 0. The same holds for the next pair, and
# so on. So sort, and swap places 0 and 1, then 2 and 3, and so on. If
# there is an odd one out, it stays last. Step 1 is the check.
from itertools import permutations


def wave_array(nums):
    b = sorted(nums)
    for i in range(0, len(b) - 1, 2):
        b[i], b[i + 1] = b[i + 1], b[i]
    return b


def wave_by_trying_every_order(values):
    def is_wave(b):
        return all((b[i] >= b[i + 1]) if i % 2 == 0 else (b[i] <= b[i + 1])
                   for i in range(len(b) - 1))
    return list(min(p for p in permutations(values) if is_wave(p)))


for a in [[1, 2, 3, 4], [5, 1, 3, 2, 2], [7], [3, 3, 3], [1, 2, 3]]:
    print(f"{str(a):16s} -> {wave_array(a)}")
print("n = 100000: one sort, then 50000 swaps")
seed = 9
wrong = 0
for _ in range(300):
    items = []
    seed = (seed * 75 + 74) % 65537
    size = 1 + seed % 6
    for _ in range(size):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 6)
    wrong += wave_array(items) != wave_by_trying_every_order(items)
print("300 random lists against step 1:", wrong, "wrong")
```

```text
[1, 2, 3, 4]     -> [2, 1, 4, 3]
[5, 1, 3, 2, 2]  -> [2, 1, 3, 2, 5]
[7]              -> [7]
[3, 3, 3]        -> [3, 3, 3]
[1, 2, 3]        -> [2, 1, 3]
n = 100000: one sort, then 50000 swaps
300 random lists against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: sort, then swap each pair of neighbours.
// The smallest value cannot go first: a0 >= a1 means a1 is no bigger, so
// the smallest value goes at place 1, and the second smallest, the
// smallest left, goes at place 0. The same holds for the next pair, and
// so on. So sort, and swap places 0 and 1, then 2 and 3, and so on. If
// there is an odd one out, it stays last. Step 1 is the check.
const byValue = (x, y) => x - y;

function waveArray(nums) {
  const b = [...nums].sort(byValue);
  for (let i = 0; i + 1 < b.length; i += 2) {
    [b[i], b[i + 1]] = [b[i + 1], b[i]];
  }
  return b;
}

function isWave(b) {
  for (let i = 0; i < b.length - 1; i++) {
    if (i % 2 === 0 && b[i] < b[i + 1]) return false;
    if (i % 2 === 1 && b[i] > b[i + 1]) return false;
  }
  return true;
}

function comesBefore(p, q) {
  for (let i = 0; i < p.length; i++) {
    if (p[i] !== q[i]) return p[i] < q[i];
  }
  return false;
}

function waveByTryingEveryOrder(values) {
  let best = null;
  const order = [];
  const used = values.map(() => false);
  function place() {
    if (order.length === values.length) {
      if (isWave(order) && (best === null || comesBefore(order, best))) {
        best = [...order];
      }
      return;
    }
    for (let i = 0; i < values.length; i++) {
      if (!used[i]) {
        used[i] = true;
        order.push(values[i]);
        place();
        order.pop();
        used[i] = false;
      }
    }
  }
  place();
  return best;
}

const show = (xs) => "[" + xs.join(", ") + "]";
const cases = [[1, 2, 3, 4], [5, 1, 3, 2, 2], [7], [3, 3, 3], [1, 2, 3]];
for (const a of cases) {
  console.log(`${show(a).padEnd(16)} -> ${show(waveArray(a))}`);
}
console.log("n = 100000: one sort, then 50000 swaps");
let seed = 9;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const items = [];
  seed = (seed * 75 + 74) % 65537;
  const size = 1 + (seed % 6);
  for (let i = 0; i < size; i++) {
    seed = (seed * 75 + 74) % 65537;
    items.push(seed % 6);
  }
  const fast = show(waveArray(items));
  if (fast !== show(waveByTryingEveryOrder(items))) wrong++;
}
console.log("300 random lists against step 1:", wrong, "wrong");
```

```text
[1, 2, 3, 4]     -> [2, 1, 4, 3]
[5, 1, 3, 2, 2]  -> [2, 1, 3, 2, 5]
[7]              -> [7]
[3, 3, 3]        -> [3, 3, 3]
[1, 2, 3]        -> [2, 1, 3]
n = 100000: one sort, then 50000 swaps
300 random lists against step 1: 0 wrong
```

````

The list [5, 1, 3, 2, 2] gives [2, 1, 3, 2, 5], which is the same as step 1 found among 24 waves. For 100,000 values it is one sort and 50,000 swaps.

## Array with consecutive elements: look at the neighbours, or at the ends

[Array with consecutive elements](/practice/code/array-with-consecutive-elements/): return true if the values are all different and, in some order, form a run of consecutive whole numbers like 4, 5, 6, 7.

### By hand

Are `[5, 2, 3, 4]`, `[1, 2, 4]` and `[1, 3, 3, 4]` runs?

<details>
<summary>Answer</summary>

**Yes** for the first: sorted it is 2, 3, 4, 5. **No** for the second: 3 is missing. **No** for the third: 3 is there twice, and 2 is missing, even though the list has four values that start at 1 and stop at 4.

</details>

### Step 1: look for every value

A run of n values starts at its smallest value m and holds m, m + 1, ..., m + n − 1. So look in the list for each of those n values, and say no at the first one that is missing. We count the looks.

````carousel

```python
# Step 1, the slow way: Array with consecutive elements. Is the list a run
# like 4, 5, 6, 7 in some order, with no value twice? If it is, it starts
# at its smallest value m and holds m, m + 1, ..., m + n - 1. So look for
# each of those n values in the list. We count the looks.
def is_run_searching(a):
    m = min(a)
    looks = 0
    for k in range(len(a)):
        found = False
        for x in a:
            looks += 1
            if x == m + k:
                found = True
                break
        if not found:
            return False, looks
    return True, looks


for a in [[5, 2, 3, 4], [1, 2, 4], [1, 2, 2, 3], [1, 3, 3, 4], [7]]:
    print(f"{str(a):14s} -> {is_run_searching(a)}")
n = 100000
print(f"n = {n}: up to {n * n} looks")
```

```text
[5, 2, 3, 4]   -> (True, 10)
[1, 2, 4]      -> (False, 6)
[1, 2, 2, 3]   -> (False, 11)
[1, 3, 3, 4]   -> (False, 5)
[7]            -> (True, 1)
n = 100000: up to 10000000000 looks
```

<!-- slide -->

```javascript
// Step 1, the slow way: Array with consecutive elements. Is the list a run
// like 4, 5, 6, 7 in some order, with no value twice? If it is, it starts
// at its smallest value m and holds m, m + 1, ..., m + n - 1. So look for
// each of those n values in the list. We count the looks.
function isRunSearching(a) {
  const m = Math.min(...a);
  let looks = 0;
  for (let k = 0; k < a.length; k++) {
    let found = false;
    for (const x of a) {
      looks += 1;
      if (x === m + k) {
        found = true;
        break;
      }
    }
    if (!found) return `(False, ${looks})`;
  }
  return `(True, ${looks})`;
}

const cases = [[5, 2, 3, 4], [1, 2, 4], [1, 2, 2, 3], [1, 3, 3, 4], [7]];
for (const a of cases) {
  const name = "[" + a.join(", ") + "]";
  console.log(`${name.padEnd(14)} -> ${isRunSearching(a)}`);
}
const n = 100000;
console.log(`n = ${n}: up to ${n * n} looks`);
```

```text
[5, 2, 3, 4]   -> (True, 10)
[1, 2, 4]      -> (False, 6)
[1, 2, 2, 3]   -> (False, 11)
[1, 3, 3, 4]   -> (False, 5)
[7]            -> (True, 1)
n = 100000: up to 10000000000 looks
```

````

The first example takes 10 looks. In the worst case each of the n searches goes through the whole list: n² looks, **10,000,000,000** for 100,000 values. If the n values of the run are all there among n items, none of them can repeat.

### Step 2: sort, and look at the neighbours

Once the values are in order, a run is a list where each value is exactly **1** more than the one before it. A gap shows as a difference above 1, and a repeated value as a difference of 0. The cost is the sort. The check is step 1, for 300 random lists (203 of them were runs and 97 were not).

````carousel

```python
# Step 2: sort, and look at the neighbours. In a run, once the values are
# in order, each one is exactly 1 more than the one before it. A gap
# shows as a difference above 1, and a repeated value as a difference of
# 0. The cost is the sort, about n * log2(n) comparisons. Step 1 is the
# check.
def is_run_searching(a):
    m = min(a)
    return all(m + k in a for k in range(len(a)))


def is_run_sorted(a):
    b = sorted(a)
    return all(b[i + 1] - b[i] == 1 for i in range(len(b) - 1))


for a in [[5, 2, 3, 4], [1, 2, 4], [1, 2, 2, 3], [1, 3, 3, 4], [7]]:
    print(f"{str(sorted(a)):14s} -> {is_run_sorted(a)}")
seed = 3
wrong = 0
runs = 0
for t in range(300):
    seed = (seed * 75 + 74) % 65537
    size = 1 + seed % 7
    seed = (seed * 75 + 74) % 65537
    start = seed % 20
    shift = seed % size
    items = [start + (i + shift) % size for i in range(size)]
    if t % 2 == 1:
        seed = (seed * 75 + 74) % 65537
        items[seed % size] = start + seed % (size + 2) - 1
    runs += is_run_searching(items)
    wrong += is_run_sorted(items) != is_run_searching(items)
print("300 random lists against step 1:", wrong, "wrong")
print("how many of them were runs:", runs)
```

```text
[2, 3, 4, 5]   -> True
[1, 2, 4]      -> False
[1, 2, 2, 3]   -> False
[1, 3, 3, 4]   -> False
[7]            -> True
300 random lists against step 1: 0 wrong
how many of them were runs: 203
```

<!-- slide -->

```javascript
// Step 2: sort, and look at the neighbours. In a run, once the values are
// in order, each one is exactly 1 more than the one before it. A gap
// shows as a difference above 1, and a repeated value as a difference of
// 0. The cost is the sort, about n * log2(n) comparisons. Step 1 is the
// check.
const byValue = (x, y) => x - y;

function isRunSearching(a) {
  const m = Math.min(...a);
  for (let k = 0; k < a.length; k++) {
    if (!a.includes(m + k)) return false;
  }
  return true;
}

function isRunSorted(a) {
  const b = [...a].sort(byValue);
  for (let i = 0; i + 1 < b.length; i++) {
    if (b[i + 1] - b[i] !== 1) return false;
  }
  return true;
}

const py = (v) => (v ? "True" : "False");
const cases = [[5, 2, 3, 4], [1, 2, 4], [1, 2, 2, 3], [1, 3, 3, 4], [7]];
for (const a of cases) {
  const name = "[" + [...a].sort(byValue).join(", ") + "]";
  console.log(`${name.padEnd(14)} -> ${py(isRunSorted(a))}`);
}
let seed = 3;
let wrong = 0;
let runs = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const size = 1 + (seed % 7);
  seed = (seed * 75 + 74) % 65537;
  const start = seed % 20;
  const shift = seed % size;
  const items = [];
  for (let i = 0; i < size; i++) items.push(start + ((i + shift) % size));
  if (t % 2 === 1) {
    seed = (seed * 75 + 74) % 65537;
    items[seed % size] = start + (seed % (size + 2)) - 1;
  }
  if (isRunSearching(items)) runs += 1;
  if (isRunSorted(items) !== isRunSearching(items)) wrong++;
}
console.log("300 random lists against step 1:", wrong, "wrong");
console.log("how many of them were runs:", runs);
```

```text
[2, 3, 4, 5]   -> True
[1, 2, 4]      -> False
[1, 2, 2, 3]   -> False
[1, 3, 3, 4]   -> False
[7]            -> True
300 random lists against step 1: 0 wrong
how many of them were runs: 203
```

````

### Step 3: the ends and a set, no sort

A run of n different whole numbers spans exactly n values, so its biggest minus its smallest is n − 1. A list that **spans n values** and has **no repeat** has to fill every value in between, so those two checks are enough: `max − min + 1 == n` and `the number of different values == n`. A set tells how many different values there are. The check is step 2, for 400 random lists.

````carousel

```python
# Step 3: no sort. A run of n distinct whole numbers spans exactly n
# values: its biggest minus its smallest is n - 1. A list that spans n
# values and has no repeat has to fill every value in between, so those
# two checks are enough. A set tells us whether there is a repeat. Step 2
# is the check.
def is_run_sorted(a):
    b = sorted(a)
    return all(b[i + 1] - b[i] == 1 for i in range(len(b) - 1))


def is_run(a):
    spans_n = max(a) - min(a) + 1 == len(a)
    no_repeat = len(set(a)) == len(a)
    return spans_n and no_repeat


for a in [[5, 2, 3, 4], [1, 2, 4], [1, 2, 2, 3], [1, 3, 3, 4], [7]]:
    print(f"{str(a):14s} -> {is_run(a)}")
print("[1, 3, 3, 4]: spans 4 values for 4 items, but 3 repeats")
n = 100000
print(f"n = {n}: three passes (biggest, smallest, set), {3 * n} steps")
seed = 3
wrong = 0
for t in range(400):
    seed = (seed * 75 + 74) % 65537
    size = 1 + seed % 7
    seed = (seed * 75 + 74) % 65537
    start = seed % 20
    shift = seed % size
    items = [start + (i + shift) % size for i in range(size)]
    if t % 2 == 1:
        seed = (seed * 75 + 74) % 65537
        items[seed % size] = start + seed % (size + 2) - 1
    wrong += is_run(items) != is_run_sorted(items)
print("400 random lists against step 2:", wrong, "wrong")
```

```text
[5, 2, 3, 4]   -> True
[1, 2, 4]      -> False
[1, 2, 2, 3]   -> False
[1, 3, 3, 4]   -> False
[7]            -> True
[1, 3, 3, 4]: spans 4 values for 4 items, but 3 repeats
n = 100000: three passes (biggest, smallest, set), 300000 steps
400 random lists against step 2: 0 wrong
```

<!-- slide -->

```javascript
// Step 3: no sort. A run of n distinct whole numbers spans exactly n
// values: its biggest minus its smallest is n - 1. A list that spans n
// values and has no repeat has to fill every value in between, so those
// two checks are enough. A set tells us whether there is a repeat. Step 2
// is the check.
const byValue = (x, y) => x - y;

function isRunSorted(a) {
  const b = [...a].sort(byValue);
  for (let i = 0; i + 1 < b.length; i++) {
    if (b[i + 1] - b[i] !== 1) return false;
  }
  return true;
}

function isRun(a) {
  const spansN = Math.max(...a) - Math.min(...a) + 1 === a.length;
  const noRepeat = new Set(a).size === a.length;
  return spansN && noRepeat;
}

const py = (v) => (v ? "True" : "False");
const cases = [[5, 2, 3, 4], [1, 2, 4], [1, 2, 2, 3], [1, 3, 3, 4], [7]];
for (const a of cases) {
  const name = "[" + a.join(", ") + "]";
  console.log(`${name.padEnd(14)} -> ${py(isRun(a))}`);
}
console.log("[1, 3, 3, 4]: spans 4 values for 4 items, but 3 repeats");
const n = 100000;
console.log(`n = ${n}: three passes (biggest, smallest, set),`,
  `${3 * n} steps`);
let seed = 3;
let wrong = 0;
for (let t = 0; t < 400; t++) {
  seed = (seed * 75 + 74) % 65537;
  const size = 1 + (seed % 7);
  seed = (seed * 75 + 74) % 65537;
  const start = seed % 20;
  const shift = seed % size;
  const items = [];
  for (let i = 0; i < size; i++) items.push(start + ((i + shift) % size));
  if (t % 2 === 1) {
    seed = (seed * 75 + 74) % 65537;
    items[seed % size] = start + (seed % (size + 2)) - 1;
  }
  if (isRun(items) !== isRunSorted(items)) wrong++;
}
console.log("400 random lists against step 2:", wrong, "wrong");
```

```text
[5, 2, 3, 4]   -> True
[1, 2, 4]      -> False
[1, 2, 2, 3]   -> False
[1, 3, 3, 4]   -> False
[7]            -> True
[1, 3, 3, 4]: spans 4 values for 4 items, but 3 repeats
n = 100000: three passes (biggest, smallest, set), 300000 steps
400 random lists against step 2: 0 wrong
```

````

The list [1, 3, 3, 4] spans 4 values for 4 items, so the first check alone says yes, and the repeated 3 is what makes the answer no. For 100,000 values it is three passes (the biggest, the smallest, the set), 300,000 steps, with no sort. The set takes n extra places of memory, and the problem statement asks what would be needed to avoid it.

## The day's problems

- **Merge Two Sorted Arrays**: merge `b` into the room at the end of `a`, in place; on the site already. [Solve it](/practice/code/merge-sorted-array/).
- **Kth Smallest Element**: the kth smallest value of a list, by sorting; new on the site today. [Solve it](/practice/code/kth-smallest-element/).
- **Chocolate Distribution**: the smallest gap between the biggest and the smallest packet given out, by a window of the sorted list; new today. [Solve it](/practice/code/chocolate-distribution/).
- **MaxMod**: the biggest `a[i] % a[j]`, which is the second biggest distinct value; new today. [Solve it](/practice/code/maxmod/).
- **Wave Array**: the smallest wave, by sorting and swapping neighbours; on the site already. [Solve it](/practice/code/wave-array/).
- **Array with consecutive elements**: a run of consecutive whole numbers, by the ends and a set; on the site already. [Solve it](/practice/code/array-with-consecutive-elements/).

## Which tool?

| The problem says | Use | Cost |
|---|---|---|
| merge two sorted lists into a new list | compare the two fronts, take the smaller | at most m + n − 1 comparisons |
| merge into the room at the end of `a` | fill from the back: the bigger of `a[i]` and `b[j]` goes in place `k` | O(m + n), no extra list |
| sort a long list | merge sort: sort the halves, merge | about n × log2(n) comparisons |
| the kth smallest value | sort, read place k − 1 | O(n log n) |
| the smallest gap among m values | sort, slide a window of m | O(n log n) |
| the biggest remainder `a[i] % a[j]` | the second biggest distinct value, in one pass | O(n) |
| a wave, smallest first | sort, swap places 0 and 1, 2 and 3, ... | O(n log n) |
| are the values a run of consecutive numbers | `max − min + 1 == n` and no repeat | O(n) |

## A recipe

1. **Write the slow way and count what it looks at:** every pair, every choice, every order, every slide.
2. **Ask what a sorted list gives for free:** the smallest at the front, the biggest at the back, the neighbours next to each other, a value at a known place.
3. **Sort, and read it off:** a place, a window, a swap of neighbours, a neighbour test.
4. **Ask whether the whole sort is needed:** if only the ends or the two biggest matter, one pass does it in O(n).
5. **Check the fast version against the slow one** on many small random lists, with repeated values in them.
6. **When two sorted lists are given, merge them:** do not sort their join again.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| Merging in place | from the back, where the room is | from the front: it overwrites items of `a` not yet read |
| The loop of the merge from the back | `while j >= 0`: once `b` is used up, the rest of `a` is in place | `while i >= 0`: it leaves the rest of `b` unplaced |
| A tie in a merge | take the left item (`a[i] <= b[j]`) | `<`: equal items swap their order, and the sort is no longer stable |
| The base case of merge sort | a list of 0 or 1 items is sorted (`len(a) <= 1`) | only 1 item: an empty list recurses forever |
| The kth smallest | place `k − 1` of the sorted list | place `k`: that is the (k + 1)th, or off the end |
| Sorting the caller's list | `sorted(nums)` or `[...nums].sort(byValue)`: a copy | `nums.sort()`: it changes the caller's list, and returns `None` in Python |
| `sort()` in JavaScript | `sort((x, y) => x - y)` | `sort()` alone: it compares numbers as text, so 10 comes before 9 |
| Windows of m | `n − m + 1` windows, and -1 when `m > n` | n windows: the last ones run off the end |
| MaxMod with repeats | the second biggest **distinct** value | the second from the end of the sorted list: [9, 9, 5] would give 9 |
| A wave with an odd length | the last value stays where it is | swapping the last value with a place that is not there |
| A run of consecutive numbers | `max − min + 1 == n` **and** no repeat | the first test alone: [1, 3, 3, 4] passes it |

## Cheat sheet

| When you see | Think |
|---|---|
| "two sorted lists" | merge: compare the fronts, take the smaller |
| "merge into `a`, which has room at the end" | fill from the back |
| "sort a long list" | merge sort, or the built-in sort: n × log2(n) |
| "kth smallest" | sort and read place k − 1 |
| "closest m values", "smallest spread of m" | sort, slide a window of m |
| "biggest `a[i] % a[j]`" | the second biggest distinct value |
| "a ≥ b ≤ c ≥ d ..." | sort and swap neighbours in pairs |
| "are the values consecutive" | `max − min + 1 == n` and no repeat |

```mermaid
flowchart TD
  Q["A question about<br>a list of numbers"] --> S{"Is the list<br>already sorted?"}
  S -->|"two sorted lists"| M["Merge them:<br>compare the fronts"]
  S -->|"no"| E{"Do only the ends or<br>the two biggest matter?"}
  E -->|"yes"| P["One pass: keep the<br>few values that matter"]
  E -->|"no"| T["Sort, then read a place,<br>a window or the neighbours"]
```

## Real-world examples

- **Merging sorted files.** A database compacts a log-structured store by merging sorted files into one bigger sorted file: the same compare-the-fronts loop, with files in place of piles of cards. The practice problem [Merge sorted log streams](/practice/code/merge-sorted-log-streams/) is the same idea for logs ordered by time.
- **Sorting inside a language.** The sort of Python is Timsort, a merge-based sort that takes advantage of any order already present in the data, and the sort of JavaScript has been required to be stable since ECMAScript 2019, which is what makes sorting a list by two keys, one after the other, work.
- **Percentiles.** The 95th percentile of a list of response times is the value at a place of the sorted list: the kth smallest of this lecture, with k about 95% of n.
- **Choosing a tight group.** Picking the m servers or prices whose sizes are the most alike is the chocolate problem: sort, then look at windows of m neighbours.
- **Checking a range.** Whether every ticket or invoice number from the first to the last is present, once each, is the run of consecutive numbers: the biggest minus the smallest, and a set.

## Practice

### 1. Merge by hand

Merge `[2, 6, 9]` with `[1, 3, 4, 10]`. What is the result, how many comparisons does it take, and how many slides would step 1 make?

<details>
<summary>Answer</summary>

The result is **[1, 2, 3, 4, 6, 9, 10]**. The comparisons are 2 with 1, 2 with 3, 6 with 3, 6 with 4, 6 with 10 (6 goes) and 9 with 10 (9 goes), so **6**, and 10 is copied. Step 1 slides the 1 past three items, the 3 past two, the 4 past two and the 10 past none: **7** slides.

</details>

### 2. The worst case of a merge

What is the largest number of comparisons for lists of 4 and 4 items, and which two lists of 4 take that many? What is the smallest?

<details>
<summary>Answer</summary>

At most 4 + 4 − 1 = **7**, for lists whose values take turns, like [1, 3, 5, 7] and [2, 4, 6, 8]. At least **4**, when one list goes entirely before the other, like [1, 2, 3, 4] and [5, 6, 7, 8]: the first list is used up after 4 comparisons and the other is copied.

</details>

### 3. Count a merge sort

How many comparisons does merge sort make on `[3, 1, 2]`?

<details>
<summary>Answer</summary>

The halves are [3] and [1, 2]. Sorting [1, 2] takes 1 comparison, and merging [3] with [1, 2] takes 2 (3 with 1, and 3 with 2). The total is **3**, and the list is [1, 2, 3].

</details>

### 4. The kth smallest with repeats

What is the 3rd smallest value of `[9, 4, 7, 4, 1]`?

<details>
<summary>Answer</summary>

Sorted: 1, 4, 4, 7, 9. Place 2 holds **4**: the two 4s are the 2nd and the 3rd smallest.

</details>

### 5. A bigger chocolate case

The packets are `[12, 4, 7, 9, 2, 23, 25, 41, 30, 40, 28, 42, 30, 44, 48, 43, 50]` and there are 7 students. What is the smallest difference?

<details>
<summary>Answer</summary>

Sorted: 2, 4, 7, 9, 12, 23, 25, 28, 30, 30, 40, 41, 42, 43, 44, 48, 50. There are 17 − 7 + 1 = 11 windows of 7 neighbours. Their gaps, from the first window to the last, are 23, 24, 23, 21, 28, 18, 17, 15, 14, 18 and 10. The smallest is the last, **10**, for the packets 40, 41, 42, 43, 44, 48 and 50.

</details>

### 6. MaxMod with repeats

What is MaxMod of `[8, 8, 3, 5]`, and of `[9, 9, 5]`?

<details>
<summary>Answer</summary>

The distinct values of the first are 3, 5, 8, so the answer is **5** (5 % 8 = 5). The distinct values of the second are 5 and 9, so the answer is **5** (5 % 9), and not 9.

</details>

### 7. A wave

Write the smallest wave of `[4, 1, 3, 2]` and of `[3, 1, 2]`.

<details>
<summary>Answer</summary>

Sorted, the first is 1, 2, 3, 4, and swapping the pairs gives **[2, 1, 4, 3]**. The second sorted is 1, 2, 3, swapping places 0 and 1 gives **[2, 1, 3]**, and the 3 stays last.

</details>

### 8. Find the bug

A program merges `b` into `a` in place from the **front**: it puts the smaller of `a[i]` and `b[j]` in place `k`, starting at `k = 0`. What goes wrong for `a = [4, 5, 6, 0, 0, 0]` and `b = [1, 2, 3]`?

<details>
<summary>Answer</summary>

The first write puts 1 in place 0, but place 0 holds the 4, which has not been moved yet: the 4 is **lost**. The front of `a` is full of items that still have to be read, and only the back is empty. From the back, the place `k` is always `i + j + 1`, so it is ahead of the item being read and nothing is overwritten.

</details>

## Project: a sorting lab

1. Write merge sort **bottom-up**: runs of 1, then merge pairs into runs of 2, then 4, and so on, with no recursion. Check it against the recursive one and count the comparisons of both for n up to 1,000.
2. Count the comparisons of merge sort on a sorted list, a reversed list and a shuffled list of 1,000 items, and compare each with n × log2(n).
3. Sort a list of records by a key with your merge sort, and check that records with equal keys keep their order. Then change `<=` to `<` in the merge and show an example where the order changes.
4. Write `kth_smallest` by sorting and by removing the smallest k times, and find, for n = 1,000, the k where the two cost the same.
5. Merge **three** sorted lists by merging two and then merging the result with the third, and count the comparisons. Is it the same for every order of the three?
6. A challenge: the median of two sorted lists of the same length without merging all of the items.
7. A challenge: the kth smallest in O(n) on average, without sorting (quickselect), using the partition that a later lecture builds.

## Interview questions

> [!interview] "Merge two sorted arrays, where the first has room for the second at its end."
> Fill from the back: pointers on the last real item of `a`, on the last item of `b`, and on the last place of `a`; put the bigger one in that place and move on. The place stays ahead of the item being read, so nothing is overwritten, and once `b` is used up the rest of `a` is already in place. O(m + n) time and O(1) extra space.

> [!interview] "How does merge sort work, what does it cost, and is it stable?"
> A list of one item is sorted; otherwise sort the two halves and merge them. The merge takes at most one comparison per item and the halving is log2(n) levels deep with n items on every level, so about n × log2(n) comparisons and O(n) extra memory. It is stable if a tie takes the left item.

> [!interview] "Find the kth smallest element of an array."
> Sort and read place k − 1: O(n log n). If k is tiny, taking the minimum k times is O(k × n). A partition-based quickselect is O(n) on average and O(n²) in the worst case.

> [!interview] "Given the sizes of n packets, give m students one each so that the biggest minus the smallest packet is as small as possible."
> Sort the sizes. The best choice is m neighbours, so slide a window of m over the sorted list and take the smallest `sorted[i + m − 1] − sorted[i]`. O(n log n), and -1 if m is larger than n.

> [!interview] "Do you always have to sort to answer a question about order?"
> No. Ask what part of the sorted list the answer uses. If it is the two biggest values (MaxMod) or the smallest and the biggest (a run of consecutive numbers), one pass that keeps those values gives O(n), against O(n log n) for the sort.

## Quiz

1. How many comparisons can merging two sorted lists of 5 and 3 items need at most?
   - A) 8
   - B) 7
   - C) 15
   - D) 5
2. Which end of `a` does the in-place merge start from?
   - A) The back, where the empty room is
   - B) The front
   - C) The middle
   - D) Either: it makes no difference
3. What does merge sort do with a list of one item?
   - A) Returns it: it is sorted
   - B) Splits it into two empty lists
   - C) Compares it with itself
   - D) Raises an error
4. What is the 3rd smallest value of `[9, 4, 7, 4, 1]`?
   - A) 4
   - B) 7
   - C) 1
   - D) 9
5. What is the biggest `a[i] % a[j]` for the values `[9, 9, 5]`?
   - A) 5
   - B) 9
   - C) 4
   - D) 0
6. Why is `max − min + 1 == n` not enough for a run of consecutive numbers?
   - A) A repeated value can still make the span n, as in [1, 3, 3, 4]
   - B) It is only right for sorted lists
   - C) Negative numbers break it
   - D) It is enough: there is nothing to add

<details>
<summary>Show Answer Key</summary>

1. **B**: each comparison places one item, and the last item needs none: 5 + 3 − 1 = 7.
2. **A**: the back has the room, and the place being written is always ahead of the item being read.
3. **A**: it is sorted already; this is the base case.
4. **A**: sorted, the list is 1, 4, 4, 7, 9, and place 2 holds 4.
5. **A**: the distinct values are 5 and 9, and 5 % 9 = 5; the second from the end of the sorted list would be 9, which is wrong.
6. **A**: [1, 3, 3, 4] spans 4 values for 4 items, but it repeats 3 and lacks 2, so the repeat test is needed too.

</details>

For more practice, take the full quiz set [Sorting 1: merging, merge sort and sorting as a tool](/practice/quiz/sorting-1-merging-merge-sort-and-sorting-as-a-tool/) (16 questions).

## Glossary

- **Merge:** combining two sorted lists into one sorted list by comparing their front items and taking the smaller.
- **Run:** a stretch of a list that is already in order; a list of one item is a run, and a merge joins two runs into a longer one.
- **Merge sort:** sorting by cutting a list into halves, sorting each half the same way, and merging.
- **Stable sort:** a sort that keeps equal items in the order they had.
- **In place:** using no extra list of the size of the input, only a few variables.
- **Window:** m items next to each other in a list, which slides along it one place at a time.
- **Distinct values:** the values with repeats counted once.
- **Quickselect:** finding the kth smallest value by partitioning around a pivot and working on one side only.

## Practice problems for this lecture

The problem map sets 6 coding problems for this lecture's day. Three are on the site already and three are new:

| Problem | Level | |
|---|---|---|
| Merge Two Sorted Arrays: merge in place from the back | Beginner | [Solve it now](/practice/code/merge-sorted-array/) |
| Kth Smallest Element: sort, and read place k − 1 | Beginner | [Solve it now](/practice/code/kth-smallest-element/) |
| Chocolate Distribution: the best window of m neighbours | Intermediate | [Solve it now](/practice/code/chocolate-distribution/) |
| MaxMod: the second biggest distinct value | Beginner | [Solve it now](/practice/code/maxmod/) |
| Wave Array: sort and swap neighbours | Beginner | [Solve it now](/practice/code/wave-array/) |
| Array with consecutive elements: the ends and a set | Beginner | [Solve it now](/practice/code/array-with-consecutive-elements/) |

The tests check the answers, not the method. Write the slow way first and check the fast one against it on small inputs. For a practice quiz, take [Sorting 1: merging, merge sort and sorting as a tool](/practice/quiz/sorting-1-merging-merge-sort-and-sorting-as-a-tool/) (16 questions).

## Go deeper on the site

- [Introduction to Sorting](../../03-problem-solving-foundations-2/01-introduction-to-sorting/README.md): selection, bubble and insertion sort, comparators and the 0-1-2 sort
- [Problem Solving Session](../../03-problem-solving-foundations-2/02-problem-solving-session/README.md): choosing an approach from the limits
- [Recursion 1](../10-recursion-1/README.md): the cost of a recursion, and halving
- [Combinatorics](../07-maths-combinatorics/README.md): the count of choices, C(n, m)
- The [problem map](/practice/problem-map/#lecture-42): this lecture's place in the program

## Further reading & sources

- [Merge algorithm](https://en.wikipedia.org/wiki/Merge_algorithm) (Wikipedia) - merging sorted lists can be done in linear time: compare the front items of the two lists, append the smaller to the output, and when one list is empty append the rest of the other; in-place merging exists, at the expense of speed and ease of programming.
- [Merge sort](https://en.wikipedia.org/wiki/Merge_sort) (Wikipedia) - divide the list into halves, sort each, and merge; O(n log n) comparisons in the average and worst case, and most implementations are stable.
- [Insertion sort](https://en.wikipedia.org/wiki/Insertion_sort) (Wikipedia) - linear time on an already sorted list and quadratic in the worst case, with a reversed list the worst; stable and in place; efficient for small or nearly sorted lists.
- [Selection algorithm](https://en.wikipedia.org/wiki/Selection_algorithm) (Wikipedia) - sorting and then reading the kth item is the baseline, dominated by the sort; quickselect takes expected O(n) time and O(n²) in the worst case.
- [Sorting Techniques](https://docs.python.org/3/howto/sorting.html) (Python documentation) - sorts are guaranteed to be stable, so equal items keep their order; the Timsort algorithm used in Python takes advantage of any ordering already present in a dataset.
- [Array.prototype.sort()](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/sort) (MDN) - without a compare function the elements are sorted as strings, so `"80"` comes before `"9"`; `(a, b) => a - b` sorts numbers in ascending order; the sort has been required to be stable since ECMAScript 2019.

## Next
