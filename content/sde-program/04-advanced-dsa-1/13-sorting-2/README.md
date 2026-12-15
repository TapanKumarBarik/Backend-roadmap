# Sorting 2

<!-- hero: sorting -->
**Track 04: Advanced DSA 1 · Lecture 43 of 182 · Day 44** · Prerequisites: [Sorting 1](../12-sorting-1/README.md) (lecture 42): merging two sorted lists, merge sort, and sorting as a tool; [Introduction to Sorting](../../03-problem-solving-foundations-2/01-introduction-to-sorting/README.md) (lecture 17): a comparator is a rule about two items, and the first look at the largest number; [Recursion 1](../10-recursion-1/README.md) (lecture 40): counting the levels of a halving recursion

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/04-advanced-dsa-1/13-sorting-2.pdf) (9 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Inversions:** a pair of places `i < j` with `a[i] > a[j]` is two values in the wrong order. Looking at every pair takes 4,999,950,000 looks for 100,000 values. A merge sort that **counts** does it in about n × log2(n): when the front of the right half goes first, it is smaller than the front of the left half and than **every item after it**, so `len(left) − i` pairs are counted at once. A shuffled list of 100,000 has 2,502,234,114, about half of all the pairs.
> 2. **Largest number:** sort by a rule about two items, `x` before `y` when the text `x + y` is larger than `y + x`. By value the five numbers 3, 30, 34, 5, 9 give 3430953 and by text 9534303; the rule gives 9534330. The rule is consistent because it orders the numbers by `x / (10^len(x) − 1)`.
> 3. **Unique Elements:** sort, and keep `last`, the value the previous item ended up with. An item that is not above `last` is raised to `last + 1`, and the raise is its moves. Raising 100,000 equal values one move at a time takes 4,999,950,000 steps; the sort takes one pass.
> 4. **Reverse pairs:** the same counting merge sort, but the pair is `a[i] > 2 × a[j]`, which the merge's own comparison cannot count. A second pointer over the two sorted halves counts it in one pass before the merge: a shuffled list of 100,000 has 1,250,553,275.
> 5. **B closest points:** sort on the key `(x² + y², x, y)`, a tuple, and cut. The squared distance is a whole number, so there is no square root and no rounding, and the tuple settles ties by `x` and then `y`.

## Roadmap

Lecture 42 sorted lists and used the sorted order to answer questions. This lecture does two more things with a sort. First, it **counts while it merges**: the pairs that are out of order are exactly what a merge steps over, so merge sort counts them for free, and two problems (the inversion count and the reverse pairs) are the same program with a different test on the pair. Second, it **chooses the order itself**: the largest number sorts by a rule about two items, and the closest points sort on a key made of several numbers. Unique Elements is the plainest use of a sort here, and it goes between them.

Each problem is taught the same way as in the last lectures, so that you can find the next one yourself: **by hand** on a tiny input, then **the slow way** with its cost counted, then **one change at a time**, each step checked against the one before, with the **finished version last**.

The five problems of the day: [Largest Number](/practice/code/largest-number/) is on the site already (lecture 17 met it first), and [Inversion count in an array](/practice/code/inversion-count-in-an-array/), [Unique Elements](/practice/code/unique-elements/), [Reverse pairs](/practice/code/reverse-pairs/) and [B Closest Points to Origin](/practice/code/b-closest-points-to-origin/) are new. The map gives a one-line description of each and not its statement, so the statements on the site are our own. The partition that quick sort uses, and the O(n) kth smallest it gives, come in the next lecture.

After this lecture you will be able to:

- count the inversions of a list in about n × log2(n) steps, by counting during the merge of merge sort
- change the test on the pair (`a[i] > a[j]` to `a[i] > 2 × a[j]`) and keep the merge sort, with a second pointer for the counting
- sort by a comparator that is a rule about two items (the largest number), and by a key that is a tuple (the closest points), and say when each is the right tool
- make values different with the fewest +1 moves by sorting and pushing each item above the one before it

> [!key] An inversion is a pair `i < j` with `a[i] > a[j]`, and a merge sort counts them: when the right half's item goes first it makes a pair with every item still to come in the left half, `len(left) − i` at once. For another test on the pair, count the pairs between the two sorted halves with a pointer before the merge. The largest number sorts by `x + y` against `y + x`, the closest points by the tuple `(x² + y², x, y)`, and Unique Elements pushes each sorted item above the one before it.

## A puzzle: swapping neighbours

A row of books is numbered `3, 1, 2` and you want `1, 2, 3`. You may only swap **two books that stand next to each other**. What is the fewest swaps?

Two: swap 3 and 1 to get `1, 3, 2`, then swap 3 and 2 to get `1, 2, 3`. Each swap of two neighbours puts **one** pair in the right order and no other pair changes, so the fewest swaps equals the number of pairs that start out in the wrong order: the pairs (3, 1) and (3, 2). Lecture 17 saw the same thing: bubble sort and insertion sort make as many moves as there are pairs out of order (13 for its shuffled list of eight). That count, the number of **inversions**, is how far a list is from sorted, and counting it without looking at every pair is the first problem.

## Inversion count in an array: count while merging

[Inversion count in an array](/practice/code/inversion-count-in-an-array/): an **inversion** is a pair of places `i < j` with `a[i] > a[j]`. Return the number of inversions of a list of up to 100,000 values. Equal values are not an inversion.

### By hand

How many inversions does `[2, 4, 1, 3, 5]` have? Write the pairs.

<details>
<summary>Answer</summary>

**3**: (2, 1), (4, 1) and (4, 3). The pairs (2, 4), (2, 3), (2, 5), (4, 5), (1, 3), (1, 5) and (3, 5) are in order. Out of 10 pairs, 3 are inverted.

</details>

### Step 1: look at every pair

Look at every pair of places `i < j` and count those with `a[i] > a[j]`. We count the pairs looked at.

````carousel

```python
# Step 1, the slow way: Inversion count. An inversion is a pair of places
# i < j with a[i] > a[j]: two values in the wrong order. Count them by
# looking at every pair. We count the pairs looked at.
def inversions_pairs(a):
    count = 0
    looked = 0
    for i in range(len(a)):
        for j in range(i + 1, len(a)):
            looked += 1
            if a[i] > a[j]:
                count += 1
    return count, looked


for a in [[3, 1, 2], [1, 2, 3, 4], [4, 3, 2, 1], [2, 4, 1, 3, 5],
          [2, 2, 1]]:
    print(f"{str(a):16s} -> {inversions_pairs(a)}")
n = 100000
print(f"n = {n}: {n * (n - 1) // 2} pairs to look at")
```

```text
[3, 1, 2]        -> (2, 3)
[1, 2, 3, 4]     -> (0, 6)
[4, 3, 2, 1]     -> (6, 6)
[2, 4, 1, 3, 5]  -> (3, 10)
[2, 2, 1]        -> (2, 3)
n = 100000: 4999950000 pairs to look at
```

<!-- slide -->

```javascript
// Step 1, the slow way: Inversion count. An inversion is a pair of places
// i < j with a[i] > a[j]: two values in the wrong order. Count them by
// looking at every pair. We count the pairs looked at.
function inversionsPairs(a) {
  let count = 0;
  let looked = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = i + 1; j < a.length; j++) {
      looked += 1;
      if (a[i] > a[j]) count += 1;
    }
  }
  return `(${count}, ${looked})`;
}

const cases = [[3, 1, 2], [1, 2, 3, 4], [4, 3, 2, 1], [2, 4, 1, 3, 5],
  [2, 2, 1]];
for (const a of cases) {
  const name = "[" + a.join(", ") + "]";
  console.log(`${name.padEnd(16)} -> ${inversionsPairs(a)}`);
}
const n = 100000;
console.log(`n = ${n}: ${(n * (n - 1)) / 2} pairs to look at`);
```

```text
[3, 1, 2]        -> (2, 3)
[1, 2, 3, 4]     -> (0, 6)
[4, 3, 2, 1]     -> (6, 6)
[2, 4, 1, 3, 5]  -> (3, 10)
[2, 2, 1]        -> (2, 3)
n = 100000: 4999950000 pairs to look at
```

````

It is right. A list of n values has n × (n − 1) / 2 pairs: 6 for four values, and **4,999,950,000** for 100,000. (Wikipedia gives the bound: the number of inversions of a sequence is between 0 and n(n − 1) / 2. A list in reverse order reaches it.)

### Step 2: count the pairs between two sorted halves

Cut the list in two. The inversions are inside the left half, inside the right half, or **between** the halves. The first two are the same question on a shorter list. For the third, **sort** both halves and merge them as in lecture 42. Whenever the front of the **right** half goes first, it is smaller than the front of the left half, and the left half is sorted, so it is smaller than **every item after that** in the left half too: that is `len(left) − i` pairs, counted in one step. When the left front goes first there is nothing to count. A tie goes to the left front, because equal values are no inversion.

<!-- play: merge-count -->
````carousel

```python
# Step 2: count the pairs between two sorted halves with a merge. Let left
# and right be sorted. Merge them as before. When the item of right goes
# first, it is smaller than the item of left in front of it and than
# every item after that in left, because left is sorted: one pair for
# each item of left still to come. When the item of left goes first,
# there is no pair. So the pairs (l, r) with l > r are counted as the
# merge runs. A tie goes to left, because equal values are no pair.
def cross_inversions(left, right):
    i = j = 0
    count = 0
    while i < len(left) and j < len(right):
        if left[i] <= right[j]:
            i += 1
        else:
            count += len(left) - i
            j += 1
    return count


def cross_by_pairs(left, right):
    return sum(1 for x in left for y in right if x > y)


print(cross_inversions([2, 5, 8, 11], [1, 4, 6, 12]))
print(cross_inversions([5, 6, 7, 8], [1, 2, 3, 4]))
print(cross_inversions([1, 2, 3, 4], [5, 6, 7, 8]))
print(cross_inversions([2, 4, 4, 7], [4, 4, 5, 9]))
seed = 2
wrong = 0
for _ in range(500):
    halves = []
    for _ in range(2):
        items = []
        seed = (seed * 75 + 74) % 65537
        for _ in range(seed % 8):
            seed = (seed * 75 + 74) % 65537
            items.append(seed % 12)
        halves.append(sorted(items))
    wrong += cross_inversions(*halves) != cross_by_pairs(*halves)
print("500 random pairs of sorted lists against all pairs:", wrong, "wrong")
```

```text
9
16
0
3
500 random pairs of sorted lists against all pairs: 0 wrong
```

<!-- slide -->

```javascript
// Step 2: count the pairs between two sorted halves with a merge. Let left
// and right be sorted. Merge them as before. When the item of right goes
// first, it is smaller than the item of left in front of it and than
// every item after that in left, because left is sorted: one pair for
// each item of left still to come. When the item of left goes first,
// there is no pair. So the pairs (l, r) with l > r are counted as the
// merge runs. A tie goes to left, because equal values are no pair.
function crossInversions(left, right) {
  let i = 0;
  let j = 0;
  let count = 0;
  while (i < left.length && j < right.length) {
    if (left[i] <= right[j]) {
      i += 1;
    } else {
      count += left.length - i;
      j += 1;
    }
  }
  return count;
}

function crossByPairs(left, right) {
  let count = 0;
  for (const x of left) for (const y of right) if (x > y) count++;
  return count;
}

const byValue = (x, y) => x - y;
console.log(crossInversions([2, 5, 8, 11], [1, 4, 6, 12]));
console.log(crossInversions([5, 6, 7, 8], [1, 2, 3, 4]));
console.log(crossInversions([1, 2, 3, 4], [5, 6, 7, 8]));
console.log(crossInversions([2, 4, 4, 7], [4, 4, 5, 9]));
let seed = 2;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  const halves = [];
  for (let h = 0; h < 2; h++) {
    const items = [];
    seed = (seed * 75 + 74) % 65537;
    const size = seed % 8;
    for (let k = 0; k < size; k++) {
      seed = (seed * 75 + 74) % 65537;
      items.push(seed % 12);
    }
    halves.push(items.sort(byValue));
  }
  if (crossInversions(...halves) !== crossByPairs(...halves)) wrong++;
}
console.log("500 random pairs of sorted lists against all pairs:", wrong,
  "wrong");
```

```text
9
16
0
3
500 random pairs of sorted lists against all pairs: 0 wrong
```

````

For `[2, 5, 8, 11]` and `[1, 4, 6, 12]` the merge counts 4 + 3 + 2 = **9** pairs: the 1 is smaller than all 4 items of the left half, the 4 than 5, 8 and 11, and the 6 than 8 and 11. The check is step 1: 500 random pairs of sorted lists, counted by looking at every pair.

### Step 3: merge sort that counts

Put the counting into the merge sort of lecture 42. The inversions of a list are those inside the left half plus those inside the right half plus those between, and the sort returns the **sorted** halves so that the merge can count and the next level up gets sorted halves too. One run gives the sorted list and the count.

````carousel

```python
# Step 3, the finished version: merge sort that counts. The inversions of
# a list are the inversions inside its left half, the inversions inside
# its right half, and the pairs between the halves, which the merge
# counts. The sort itself is the merge sort of lecture 42, so one run
# gives the sorted list and the count: about n * log2(n) steps. Step 1
# is the check.
def sort_count(a):
    if len(a) <= 1:
        return a, 0
    middle = len(a) // 2
    left, inside_left = sort_count(a[:middle])
    right, inside_right = sort_count(a[middle:])
    out = []
    i = j = 0
    between = 0
    while i < len(left) and j < len(right):
        if left[i] <= right[j]:
            out.append(left[i])
            i += 1
        else:
            out.append(right[j])
            between += len(left) - i
            j += 1
    out += left[i:] + right[j:]
    return out, inside_left + inside_right + between


def inversions_pairs(a):
    return sum(1 for i in range(len(a)) for j in range(i + 1, len(a))
               if a[i] > a[j])


def shuffled(n, seed):
    items = list(range(n))
    for i in range(n - 1, 0, -1):
        seed = (seed * 75 + 74) % 65537
        j = seed * 7919 % (i + 1)
        items[i], items[j] = items[j], items[i]
    return items


for a in [[3, 1, 2], [1, 2, 3, 4], [4, 3, 2, 1], [2, 4, 1, 3, 5],
          [2, 2, 1]]:
    print(f"{str(a):16s} -> {sort_count(a)[1]}")
n = 100000
print(f"n = {n}, shuffled: {sort_count(shuffled(n, n))[1]} inversions;",
      f"a half of all {n * (n - 1) // 2} pairs is {n * (n - 1) // 4}")
seed = 4
wrong = 0
for _ in range(400):
    items = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(seed % 30):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 15)
    wrong += sort_count(items)[1] != inversions_pairs(items)
print("400 random lists against step 1:", wrong, "wrong")
```

```text
[3, 1, 2]        -> 2
[1, 2, 3, 4]     -> 0
[4, 3, 2, 1]     -> 6
[2, 4, 1, 3, 5]  -> 3
[2, 2, 1]        -> 2
n = 100000, shuffled: 2502234114 inversions; a half of all 4999950000 pairs is 2499975000
400 random lists against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 3, the finished version: merge sort that counts. The inversions of
// a list are the inversions inside its left half, the inversions inside
// its right half, and the pairs between the halves, which the merge
// counts. The sort itself is the merge sort of lecture 42, so one run
// gives the sorted list and the count: about n * log2(n) steps. Step 1
// is the check.
function sortCount(a) {
  if (a.length <= 1) return [a, 0];
  const middle = Math.floor(a.length / 2);
  const [left, insideLeft] = sortCount(a.slice(0, middle));
  const [right, insideRight] = sortCount(a.slice(middle));
  const out = [];
  let i = 0;
  let j = 0;
  let between = 0;
  while (i < left.length && j < right.length) {
    if (left[i] <= right[j]) {
      out.push(left[i++]);
    } else {
      out.push(right[j++]);
      between += left.length - i;
    }
  }
  return [out.concat(left.slice(i), right.slice(j)),
    insideLeft + insideRight + between];
}

function inversionsPairs(a) {
  let count = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = i + 1; j < a.length; j++) if (a[i] > a[j]) count++;
  }
  return count;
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

const cases = [[3, 1, 2], [1, 2, 3, 4], [4, 3, 2, 1], [2, 4, 1, 3, 5],
  [2, 2, 1]];
for (const a of cases) {
  const name = "[" + a.join(", ") + "]";
  console.log(`${name.padEnd(16)} -> ${sortCount(a)[1]}`);
}
const n = 100000;
console.log(`n = ${n}, shuffled: ${sortCount(shuffled(n, n))[1]}`
  + ` inversions; a half of all ${(n * (n - 1)) / 2} pairs is`,
  `${(n * (n - 1)) / 4}`);
let seed = 4;
let wrong = 0;
for (let t = 0; t < 400; t++) {
  const items = [];
  seed = (seed * 75 + 74) % 65537;
  const size = seed % 30;
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push(seed % 15);
  }
  if (sortCount(items)[1] !== inversionsPairs(items)) wrong++;
}
console.log("400 random lists against step 1:", wrong, "wrong");
```

```text
[3, 1, 2]        -> 2
[1, 2, 3, 4]     -> 0
[4, 3, 2, 1]     -> 6
[2, 4, 1, 3, 5]  -> 3
[2, 2, 1]        -> 2
n = 100000, shuffled: 2502234114 inversions; a half of all 4999950000 pairs is 2499975000
400 random lists against step 1: 0 wrong
```

````

The five small lists give 2, 0, 6, 3 and 2, as step 1 does, and a shuffled list of 100,000 has **2,502,234,114** inversions in about 1.7 million steps, where step 1 would look at 4,999,950,000 pairs. (A random list has about half of all the pairs inverted: 2,499,975,000.) The check is step 1, for 400 random lists. Wikipedia says the same: standard comparison sorts can be adapted to compute the inversion number in O(n log n).

## Largest Number: a rule about two items

[Largest Number](/practice/code/largest-number/): write all the numbers one after another, in any order, to make the largest number, and return it as text. Lecture 17 met it first; here it is built step by step as a sort by a rule about **two** items.

### By hand

What is the largest number you can write from `[3, 30, 34, 5, 9]`? Try putting 3 before 30 and after it.

<details>
<summary>Answer</summary>

**9534330**. With `3` before `30` the text is `…330…`, and with `30` before `3` it is `…303…`, and 330 is larger than 303, so 3 goes first. The order is 9, 5, 34, 3, 30.

</details>

### Step 1: try every order

Write every order of the numbers, and keep the largest. We count the orders.

````carousel

```python
# Step 1, the slow way: Largest Number. Write the numbers one after
# another in some order so that the result is as big as possible. Try
# every order. We count the orders.
from itertools import permutations


def largest_every_order(nums):
    best = None
    orders = 0
    for order in permutations(nums):
        orders += 1
        text = "".join(str(x) for x in order)
        value = int(text)
        if best is None or value > best[0]:
            best = (value, text)
    return str(best[0]), orders


for a in [[3, 30, 34, 5, 9], [10, 2], [0, 0], [824, 8247], [1]]:
    print(f"{str(a):20s} -> {largest_every_order(a)}")
print("n = 12: 479001600 orders; n = 100000: hopeless")
```

```text
[3, 30, 34, 5, 9]    -> ('9534330', 120)
[10, 2]              -> ('210', 2)
[0, 0]               -> ('0', 2)
[824, 8247]          -> ('8248247', 2)
[1]                  -> ('1', 1)
n = 12: 479001600 orders; n = 100000: hopeless
```

<!-- slide -->

```javascript
// Step 1, the slow way: Largest Number. Write the numbers one after
// another in some order so that the result is as big as possible. Try
// every order. We count the orders.
function largestEveryOrder(nums) {
  let best = null;
  let orders = 0;
  const order = [];
  const used = nums.map(() => false);
  function place() {
    if (order.length === nums.length) {
      orders += 1;
      const text = order.join("");
      const value = BigInt(text);
      if (best === null || value > best[0]) best = [value, text];
      return;
    }
    for (let i = 0; i < nums.length; i++) {
      if (!used[i]) {
        used[i] = true;
        order.push(nums[i]);
        place();
        order.pop();
        used[i] = false;
      }
    }
  }
  place();
  return `('${best[0]}', ${orders})`;
}

const cases = [[3, 30, 34, 5, 9], [10, 2], [0, 0], [824, 8247], [1]];
for (const a of cases) {
  const name = "[" + a.join(", ") + "]";
  console.log(`${name.padEnd(20)} -> ${largestEveryOrder(a)}`);
}
console.log("n = 12: 479001600 orders; n = 100000: hopeless");
```

```text
[3, 30, 34, 5, 9]    -> ('9534330', 120)
[10, 2]              -> ('210', 2)
[0, 0]               -> ('0', 2)
[824, 8247]          -> ('8248247', 2)
[1]                  -> ('1', 1)
n = 12: 479001600 orders; n = 100000: hopeless
```

````

It is right, and for five numbers it tries 120 orders. For 12 numbers it is 479,001,600, and for 100,000 there is no hope.

### Step 2: two rules that sound right

Two sorts come to mind. **Biggest number first** puts 10 before 2, which gives 102, but 210 is bigger. **Biggest text first**, comparing letter by letter, fixes that, but puts `30` before `3`, since `"30"` is bigger than `"3"` as text, and gives 9534303 for our list, not 9534330. Each rule fails on an example the other one handles.

````carousel

```python
# Step 2, two rules that sound right and are not. Biggest number first:
# [3, 30] gives 303, but 330 is bigger. Biggest text first, so that
# "9" comes before "34" and "5" before "30": [3, 30, 34, 5, 9] gives
# 9534303, but 9534330 is bigger. The text rule puts "30" before "3",
# since "30" is bigger than "3" when compared letter by letter, and
# that is the wrong way round. Step 1 is the check.
def by_value(nums):
    return "".join(str(x) for x in sorted(nums, reverse=True))


def by_text(nums):
    return "".join(sorted((str(x) for x in nums), reverse=True))


for a in [[3, 30, 34, 5, 9], [3, 30], [10, 2], [824, 8247]]:
    print(f"{str(a):20s} value: {by_value(a):10s} text: {by_text(a)}")
```

```text
[3, 30, 34, 5, 9]    value: 3430953    text: 9534303
[3, 30]              value: 303        text: 303
[10, 2]              value: 102        text: 210
[824, 8247]          value: 8247824    text: 8247824
```

<!-- slide -->

```javascript
// Step 2, two rules that sound right and are not. Biggest number first:
// [3, 30] gives 303, but 330 is bigger. Biggest text first, so that
// "9" comes before "34" and "5" before "30": [3, 30, 34, 5, 9] gives
// 9534303, but 9534330 is bigger. The text rule puts "30" before "3",
// since "30" is bigger than "3" when compared letter by letter, and
// that is the wrong way round. Step 1 is the check.
const byValueDown = (x, y) => y - x;
const byTextDown = (x, y) => (x < y ? 1 : x > y ? -1 : 0);

const byValue = (nums) => [...nums].sort(byValueDown).join("");
const byText = (nums) => nums.map(String).sort(byTextDown).join("");

const cases = [[3, 30, 34, 5, 9], [3, 30], [10, 2], [824, 8247]];
for (const a of cases) {
  const name = "[" + a.join(", ") + "]";
  console.log(`${name.padEnd(20)} value: ${byValue(a).padEnd(10)} `
    + `text: ${byText(a)}`);
}
```

```text
[3, 30, 34, 5, 9]    value: 3430953    text: 9534303
[3, 30]              value: 303        text: 303
[10, 2]              value: 102        text: 210
[824, 8247]          value: 8247824    text: 8247824
```

````

### Step 3: x before y when x + y beats y + x

Decide each pair directly: put `x` before `y` when the **text** `x + y` is larger than the text `y + x`. For 3 and 30 that is `"330"` against `"303"`: 3 first. A rule about a pair is a **comparator**: it returns a negative number when `x` goes first, a positive one when `y` does and 0 for a tie, and Python's `cmp_to_key` turns it into the key that `sorted` uses. (The Python documentation describes exactly this: a comparison function returns a negative value for less-than, zero for equal and a positive value for greater-than, and `cmp_to_key` wraps it into a key function.)

It is also **consistent**, which a sort needs: `x + y ≥ y + x` is the same as `x × (10^len(y) − 1) ≥ y × (10^len(x) − 1)`, that is `x / (10^len(x) − 1) ≥ y / (10^len(y) − 1)`. So the rule just orders the numbers by one number each (the repeating decimal 0.xxxx…), and an order by numbers never loops. If the biggest result begins with 0, every number was 0 and the answer is `"0"`.

````carousel

```python
# Step 3, the finished version: sort by a rule about two numbers. Put x
# before y when the text x + y is bigger than the text y + x: 3 before 30
# because "330" beats "303". That rule is a comparator, a question about a
# pair, and it is consistent: if a goes before b and b before c, then a
# goes before c, so the sort has one right answer. Step 1 is the check.
# If the biggest number is 0, the answer is "0", not "000".
from functools import cmp_to_key
from itertools import permutations


def x_before_y(x, y):
    if x + y > y + x:
        return -1
    if x + y < y + x:
        return 1
    return 0


def largest_number(nums):
    texts = sorted((str(x) for x in nums), key=cmp_to_key(x_before_y))
    joined = "".join(texts)
    return "0" if joined[0] == "0" else joined


def largest_every_order(nums):
    return max(("".join(str(x) for x in p) for p in permutations(nums)),
               key=int)


for a in [[3, 30, 34, 5, 9], [10, 2], [0, 0], [824, 8247], [1]]:
    print(f"{str(a):20s} -> {largest_number(a)}")
seed = 9
wrong = 0
for _ in range(300):
    items = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(1 + seed % 6):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 120 if seed % 3 else seed % 4)
    wrong += largest_number(items) != str(int(largest_every_order(items)))
print("300 random lists against step 1:", wrong, "wrong")
```

```text
[3, 30, 34, 5, 9]    -> 9534330
[10, 2]              -> 210
[0, 0]               -> 0
[824, 8247]          -> 8248247
[1]                  -> 1
300 random lists against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 3, the finished version: sort by a rule about two numbers. Put x
// before y when the text x + y is bigger than the text y + x: 3 before 30
// because "330" beats "303". That rule is a comparator, a question about a
// pair, and it is consistent: if a goes before b and b before c, then a
// goes before c, so the sort has one right answer. Step 1 is the check.
// If the biggest number is 0, the answer is "0", not "000".
function xBeforeY(x, y) {
  if (x + y > y + x) return -1;
  if (x + y < y + x) return 1;
  return 0;
}

function largestNumber(nums) {
  const joined = nums.map(String).sort(xBeforeY).join("");
  return joined[0] === "0" ? "0" : joined;
}

function permutations(items) {
  if (items.length <= 1) return [items];
  const out = [];
  items.forEach((x, i) => {
    const rest = items.filter((_, k) => k !== i);
    for (const p of permutations(rest)) out.push([x, ...p]);
  });
  return out;
}

function largestEveryOrder(nums) {
  let best = null;
  for (const p of permutations(nums)) {
    const value = BigInt(p.join(""));
    if (best === null || value > best) best = value;
  }
  return best.toString();
}

const cases = [[3, 30, 34, 5, 9], [10, 2], [0, 0], [824, 8247], [1]];
for (const a of cases) {
  const name = "[" + a.join(", ") + "]";
  console.log(`${name.padEnd(20)} -> ${largestNumber(a)}`);
}
let seed = 9;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const items = [];
  seed = (seed * 75 + 74) % 65537;
  const size = 1 + (seed % 6);
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push(seed % 3 ? seed % 120 : seed % 4);
  }
  if (largestNumber(items) !== largestEveryOrder(items)) wrong++;
}
console.log("300 random lists against step 1:", wrong, "wrong");
```

```text
[3, 30, 34, 5, 9]    -> 9534330
[10, 2]              -> 210
[0, 0]               -> 0
[824, 8247]          -> 8248247
[1]                  -> 1
300 random lists against step 1: 0 wrong
```

````

The list gives 9534330, as step 1 does; `[0, 0]` gives `0` and not `00`. The check is step 1, for 300 random lists with zeros and numbers that start with each other. In JavaScript the same comparator is a function of two items that returns −1, 1 or 0 (the default `sort()` there compares numbers as text, so 10 comes before 9).

## Unique Elements: push each item above the one before

[Unique Elements](/practice/code/unique-elements/): one **move** adds 1 to one item. Return the fewest moves after which all the items are different.

### By hand

How many moves do `[1, 1, 1]` and `[2, 2, 2, 2]` need? What do the lists look like at the end?

<details>
<summary>Answer</summary>

`[1, 1, 1]` becomes 1, 2, 3: **3** moves (0 + 1 + 2). `[2, 2, 2, 2]` becomes 2, 3, 4, 5: **6** moves (0 + 1 + 2 + 3).

</details>

### Step 1: add 1 until it is free

Take the items one at a time. While the item's value is already taken, add 1 to it and count a move. We count the moves.

````carousel

```python
# Step 1, the slow way: Unique Elements. One move adds 1 to one item.
# Make all the items different with as few moves as possible. Take the
# items one at a time, and while the value is already taken, add 1. We
# count the moves.
def unique_by_moving(a):
    taken = set()
    moves = 0
    for x in a:
        while x in taken:
            x += 1
            moves += 1
        taken.add(x)
    return moves, sorted(taken)


for a in [[1, 1, 3], [1, 1, 1], [2, 2, 2, 2], [5, 3, 1], [3, 3, 2], [7]]:
    print(f"{str(a):14s} -> {unique_by_moving(a)}")
n = 100000
print(f"n = {n}, all equal: {n * (n - 1) // 2} moves, one at a time")
```

```text
[1, 1, 3]      -> (1, [1, 2, 3])
[1, 1, 1]      -> (3, [1, 2, 3])
[2, 2, 2, 2]   -> (6, [2, 3, 4, 5])
[5, 3, 1]      -> (0, [1, 3, 5])
[3, 3, 2]      -> (1, [2, 3, 4])
[7]            -> (0, [7])
n = 100000, all equal: 4999950000 moves, one at a time
```

<!-- slide -->

```javascript
// Step 1, the slow way: Unique Elements. One move adds 1 to one item.
// Make all the items different with as few moves as possible. Take the
// items one at a time, and while the value is already taken, add 1. We
// count the moves.
function uniqueByMoving(a) {
  const taken = new Set();
  let moves = 0;
  for (let x of a) {
    while (taken.has(x)) {
      x += 1;
      moves += 1;
    }
    taken.add(x);
  }
  const values = [...taken].sort((p, q) => p - q);
  return `(${moves}, [${values.join(", ")}])`;
}

const cases = [[1, 1, 3], [1, 1, 1], [2, 2, 2, 2], [5, 3, 1], [3, 3, 2],
  [7]];
for (const a of cases) {
  const name = "[" + a.join(", ") + "]";
  console.log(`${name.padEnd(14)} -> ${uniqueByMoving(a)}`);
}
const n = 100000;
console.log(`n = ${n}, all equal: ${(n * (n - 1)) / 2} moves,`,
  "one at a time");
```

```text
[1, 1, 3]      -> (1, [1, 2, 3])
[1, 1, 1]      -> (3, [1, 2, 3])
[2, 2, 2, 2]   -> (6, [2, 3, 4, 5])
[5, 3, 1]      -> (0, [1, 3, 5])
[3, 3, 2]      -> (1, [2, 3, 4])
[7]            -> (0, [7])
n = 100000, all equal: 4999950000 moves, one at a time
```

````

It is right (the exhaustive check below shows it), and each move is a step: the cost is the **answer**. For 100,000 equal values the answer, and the number of steps, is **4,999,950,000**.

### Step 2: sort, and push up

After the moves the values are all different, so in sorted order each one is **above** the one before it. Sort the list, and walk along it with `last`, the value the previous item ended up with. An item already above `last` stays. An item that is not is raised to `last + 1`, and the raise, `last + 1 − x`, is its moves. Raising it as little as possible leaves the most room for the items after it, so the total is the fewest. No more one-by-one steps: a sort and one pass.

````carousel

```python
# Step 2, the finished version: sort, and push up. In the sorted list
# each item must end up above the one before it. Walk along it: an item
# that is not above the item before it (the value as it ended up) is
# raised to one more than that value, and the raise is the number of
# moves. One sort and one pass, not a move at a time. Step 1 is the
# check, and an exhaustive search over the final values for tiny lists.
from itertools import product


def unique_sorted(a):
    moves = 0
    last = None
    for x in sorted(a):
        if last is not None and x <= last:
            moves += last + 1 - x
            last += 1
        else:
            last = x
    return moves


def unique_by_moving(a):
    taken = set()
    moves = 0
    for x in a:
        while x in taken:
            x += 1
            moves += 1
        taken.add(x)
    return moves


def unique_exhaustive(a):
    top = max(a) + len(a)
    best = None
    for final in product(*[range(x, top + 1) for x in a]):
        if len(set(final)) == len(a):
            moves = sum(f - x for f, x in zip(final, a))
            if best is None or moves < best:
                best = moves
    return best


for a in [[1, 1, 3], [1, 1, 1], [2, 2, 2, 2], [5, 3, 1], [3, 3, 2], [7]]:
    print(f"{str(a):14s} -> {unique_sorted(a)}")
print("n = 100000, all equal:", unique_sorted([4] * 100000), "moves")
seed = 6
wrong = 0
for _ in range(400):
    items = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(1 + seed % 12):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 10)
    wrong += unique_sorted(items) != unique_by_moving(items)
print("400 random lists against step 1:", wrong, "wrong")
wrong = 0
for _ in range(100):
    items = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(1 + seed % 5):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 5)
    wrong += unique_sorted(items) != unique_exhaustive(items)
print("100 tiny lists against every set of final values:", wrong, "wrong")
```

```text
[1, 1, 3]      -> 1
[1, 1, 1]      -> 3
[2, 2, 2, 2]   -> 6
[5, 3, 1]      -> 0
[3, 3, 2]      -> 1
[7]            -> 0
n = 100000, all equal: 4999950000 moves
400 random lists against step 1: 0 wrong
100 tiny lists against every set of final values: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: sort, and push up. In the sorted list
// each item must end up above the one before it. Walk along it: an item
// that is not above the item before it (the value as it ended up) is
// raised to one more than that value, and the raise is the number of
// moves. One sort and one pass, not a move at a time. Step 1 is the
// check, and an exhaustive search over the final values for tiny lists.
const byValue = (x, y) => x - y;

function uniqueSorted(a) {
  let moves = 0;
  let last = null;
  for (const x of [...a].sort(byValue)) {
    if (last !== null && x <= last) {
      moves += last + 1 - x;
      last += 1;
    } else {
      last = x;
    }
  }
  return moves;
}

function uniqueByMoving(a) {
  const taken = new Set();
  let moves = 0;
  for (let x of a) {
    while (taken.has(x)) {
      x += 1;
      moves += 1;
    }
    taken.add(x);
  }
  return moves;
}

function uniqueExhaustive(a) {
  const top = Math.max(...a) + a.length;
  let best = null;
  const final = [];
  function choose(i) {
    if (i === a.length) {
      if (new Set(final).size === a.length) {
        let moves = 0;
        for (let k = 0; k < a.length; k++) moves += final[k] - a[k];
        if (best === null || moves < best) best = moves;
      }
      return;
    }
    for (let v = a[i]; v <= top; v++) {
      final.push(v);
      choose(i + 1);
      final.pop();
    }
  }
  choose(0);
  return best;
}

const cases = [[1, 1, 3], [1, 1, 1], [2, 2, 2, 2], [5, 3, 1], [3, 3, 2],
  [7]];
for (const a of cases) {
  const name = "[" + a.join(", ") + "]";
  console.log(`${name.padEnd(14)} -> ${uniqueSorted(a)}`);
}
console.log("n = 100000, all equal:", uniqueSorted(Array(100000).fill(4)),
  "moves");
let seed = 6;
let wrong = 0;
for (let t = 0; t < 400; t++) {
  const items = [];
  seed = (seed * 75 + 74) % 65537;
  const size = 1 + (seed % 12);
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push(seed % 10);
  }
  if (uniqueSorted(items) !== uniqueByMoving(items)) wrong++;
}
console.log("400 random lists against step 1:", wrong, "wrong");
wrong = 0;
for (let t = 0; t < 100; t++) {
  const items = [];
  seed = (seed * 75 + 74) % 65537;
  const size = 1 + (seed % 5);
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push(seed % 5);
  }
  if (uniqueSorted(items) !== uniqueExhaustive(items)) wrong++;
}
console.log("100 tiny lists against every set of final values:", wrong,
  "wrong");
```

```text
[1, 1, 3]      -> 1
[1, 1, 1]      -> 3
[2, 2, 2, 2]   -> 6
[5, 3, 1]      -> 0
[3, 3, 2]      -> 1
[7]            -> 0
n = 100000, all equal: 4999950000 moves
400 random lists against step 1: 0 wrong
100 tiny lists against every set of final values: 0 wrong
```

````

The six small lists give 1, 3, 6, 0, 1 and 0, as by hand. The checks: step 1 for 400 random lists, and **every possible set of final values** for 100 tiny lists, which is the definition of the problem with nothing assumed. For 100,000 equal values the pass gives 4,999,950,000 without making that many steps.

## Reverse pairs: a different test, the same merge sort

[Reverse pairs](/practice/code/reverse-pairs/): count the pairs of places `i < j` with `a[i] > 2 × a[j]`. The values can be negative, and a doubled negative value is **smaller**.

### By hand

How many reverse pairs does `[2, 4, 3, 5, 1]` have? Which pairs are inversions but not reverse pairs?

<details>
<summary>Answer</summary>

**3**: (4, 1), (3, 1) and (5, 1): each is more than twice the 1. The list has 5 inversions, and two of them are not reverse pairs: (2, 1), since 2 is not more than 2 × 1, and (4, 3), since 4 is not more than 6.

</details>

### Step 1: look at every pair

Look at every pair of places `i < j` and test `a[i] > 2 × a[j]`. We count the pairs looked at.

````carousel

```python
# Step 1, the slow way: Reverse pairs. Count the pairs of places i < j
# with a[i] > 2 * a[j]. Look at every pair. We count the pairs looked at.
def reverse_pairs_all(a):
    count = 0
    looked = 0
    for i in range(len(a)):
        for j in range(i + 1, len(a)):
            looked += 1
            if a[i] > 2 * a[j]:
                count += 1
    return count, looked


for a in [[1, 3, 2, 3, 1], [2, 4, 3, 5, 1], [5], [9, 9, 9], [-5, -2, -3]]:
    print(f"{str(a):18s} -> {reverse_pairs_all(a)}")
n = 100000
print(f"n = {n}: {n * (n - 1) // 2} pairs to look at")
```

```text
[1, 3, 2, 3, 1]    -> (2, 10)
[2, 4, 3, 5, 1]    -> (3, 10)
[5]                -> (0, 0)
[9, 9, 9]          -> (0, 3)
[-5, -2, -3]       -> (2, 3)
n = 100000: 4999950000 pairs to look at
```

<!-- slide -->

```javascript
// Step 1, the slow way: Reverse pairs. Count the pairs of places i < j
// with a[i] > 2 * a[j]. Look at every pair. We count the pairs looked at.
function reversePairsAll(a) {
  let count = 0;
  let looked = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = i + 1; j < a.length; j++) {
      looked += 1;
      if (a[i] > 2 * a[j]) count += 1;
    }
  }
  return `(${count}, ${looked})`;
}

const cases = [[1, 3, 2, 3, 1], [2, 4, 3, 5, 1], [5], [9, 9, 9],
  [-5, -2, -3]];
for (const a of cases) {
  const name = "[" + a.join(", ") + "]";
  console.log(`${name.padEnd(18)} -> ${reversePairsAll(a)}`);
}
const n = 100000;
console.log(`n = ${n}: ${(n * (n - 1)) / 2} pairs to look at`);
```

```text
[1, 3, 2, 3, 1]    -> (2, 10)
[2, 4, 3, 5, 1]    -> (3, 10)
[5]                -> (0, 0)
[9, 9, 9]          -> (0, 3)
[-5, -2, -3]       -> (2, 3)
n = 100000: 4999950000 pairs to look at
```

````

The negative example, `[-5, -2, -3]`, has 2 reverse pairs: −5 is not more than −4, but it is more than −6, and −2 is more than −6. For 100,000 values it is 4,999,950,000 looks again. (In a language with 32-bit integers, `2 × a[j]` can overflow, which is why the problem's values go up to 2³¹ − 1 and the tests include the extremes.)

### Step 2: count the pairs between two sorted halves

The merge of the last problem counted when the **right** item went first. The test here is `left > 2 × right`, which is not the merge's comparison, so the merge cannot count it. But both halves are **sorted**, so a pointer can: take the items `y` of the right half in increasing order. The items of the left half that are more than `2y` are all the items **from the first such item to the end** of the left half, and as `y` grows, that first item can only move to the **right**. So one pointer `i` walks along the left half once, and `len(left) − i` is added for each `y`.

````carousel

```python
# Step 2: count the pairs between two sorted halves. The test is not
# "left is bigger than right" any more, but "left is more than twice
# right", so the merge itself cannot count it. But the halves are
# sorted, so a second pointer does: for each item of right, in order, the
# items of left that are more than twice as big are the ones from the
# first such item to the end, and the first such item only moves to the
# right as right grows. Step 1 is the check.
def cross_reverse(left, right):
    i = 0
    count = 0
    for y in right:
        while i < len(left) and left[i] <= 2 * y:
            i += 1
        count += len(left) - i
    return count


def cross_by_pairs(left, right):
    return sum(1 for x in left for y in right if x > 2 * y)


print(cross_reverse([1, 3], [1, 2, 3]))
print(cross_reverse([4, 5, 9], [1, 4]))
print(cross_reverse([-5, -2], [-3, 1]))
seed = 2
wrong = 0
for _ in range(500):
    halves = []
    for _ in range(2):
        items = []
        seed = (seed * 75 + 74) % 65537
        for _ in range(seed % 8):
            seed = (seed * 75 + 74) % 65537
            items.append(seed % 24 - 8)
        halves.append(sorted(items))
    wrong += cross_reverse(*halves) != cross_by_pairs(*halves)
print("500 random pairs of sorted lists against all pairs:", wrong, "wrong")
```

```text
1
4
2
500 random pairs of sorted lists against all pairs: 0 wrong
```

<!-- slide -->

```javascript
// Step 2: count the pairs between two sorted halves. The test is not
// "left is bigger than right" any more, but "left is more than twice
// right", so the merge itself cannot count it. But the halves are
// sorted, so a second pointer does: for each item of right, in order, the
// items of left that are more than twice as big are the ones from the
// first such item to the end, and the first such item only moves to the
// right as right grows. Step 1 is the check.
function crossReverse(left, right) {
  let i = 0;
  let count = 0;
  for (const y of right) {
    while (i < left.length && left[i] <= 2 * y) i += 1;
    count += left.length - i;
  }
  return count;
}

function crossByPairs(left, right) {
  let count = 0;
  for (const x of left) for (const y of right) if (x > 2 * y) count++;
  return count;
}

const byValue = (x, y) => x - y;
console.log(crossReverse([1, 3], [1, 2, 3]));
console.log(crossReverse([4, 5, 9], [1, 4]));
console.log(crossReverse([-5, -2], [-3, 1]));
let seed = 2;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  const halves = [];
  for (let h = 0; h < 2; h++) {
    const items = [];
    seed = (seed * 75 + 74) % 65537;
    const size = seed % 8;
    for (let k = 0; k < size; k++) {
      seed = (seed * 75 + 74) % 65537;
      items.push((seed % 24) - 8);
    }
    halves.push(items.sort(byValue));
  }
  if (crossReverse(...halves) !== crossByPairs(...halves)) wrong++;
}
console.log("500 random pairs of sorted lists against all pairs:", wrong,
  "wrong");
```

```text
1
4
2
500 random pairs of sorted lists against all pairs: 0 wrong
```

````

The three examples count 1, 4 and 2: in the first, only the 3 of the left half is more than 2 × 1. The check is step 1: 500 random pairs of sorted lists with negative values.

### Step 3: the counting pass, then the merge

Put it in the merge sort. At each level, first **count** the pairs between the sorted halves with the pointer, then **merge** the halves in the usual way, so that the next level up gets sorted halves. Counting first and merging second are two passes over the same halves, and both are O(n) per level.

````carousel

```python
# Step 3, the finished version: merge sort with the counting pass before
# the merge. The pairs of a list are the pairs inside the left half,
# inside the right half, and between the halves. Count the pairs between
# them with the two pointers of step 2, then merge the halves as always,
# so that the next level up gets sorted halves. About n * log2(n) steps.
# Step 1 is the check.
def sort_count(a):
    if len(a) <= 1:
        return a, 0
    middle = len(a) // 2
    left, inside_left = sort_count(a[:middle])
    right, inside_right = sort_count(a[middle:])
    between = 0
    i = 0
    for y in right:
        while i < len(left) and left[i] <= 2 * y:
            i += 1
        between += len(left) - i
    out = []
    i = j = 0
    while i < len(left) and j < len(right):
        if left[i] <= right[j]:
            out.append(left[i])
            i += 1
        else:
            out.append(right[j])
            j += 1
    out += left[i:] + right[j:]
    return out, inside_left + inside_right + between


def reverse_pairs_all(a):
    return sum(1 for i in range(len(a)) for j in range(i + 1, len(a))
               if a[i] > 2 * a[j])


def shuffled(n, seed):
    items = list(range(n))
    for i in range(n - 1, 0, -1):
        seed = (seed * 75 + 74) % 65537
        j = seed * 7919 % (i + 1)
        items[i], items[j] = items[j], items[i]
    return items


for a in [[1, 3, 2, 3, 1], [2, 4, 3, 5, 1], [5], [9, 9, 9], [-5, -2, -3]]:
    print(f"{str(a):18s} -> {sort_count(a)[1]}")
n = 100000
print(f"n = {n}, shuffled: {sort_count(shuffled(n, n))[1]} pairs")
seed = 4
wrong = 0
for _ in range(400):
    items = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(seed % 30):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 30 - 10)
    wrong += sort_count(items)[1] != reverse_pairs_all(items)
print("400 random lists against step 1:", wrong, "wrong")
```

```text
[1, 3, 2, 3, 1]    -> 2
[2, 4, 3, 5, 1]    -> 3
[5]                -> 0
[9, 9, 9]          -> 0
[-5, -2, -3]       -> 2
n = 100000, shuffled: 1250553275 pairs
400 random lists against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 3, the finished version: merge sort with the counting pass before
// the merge. The pairs of a list are the pairs inside the left half,
// inside the right half, and between the halves. Count the pairs between
// them with the two pointers of step 2, then merge the halves as always,
// so that the next level up gets sorted halves. About n * log2(n) steps.
// Step 1 is the check.
function sortCount(a) {
  if (a.length <= 1) return [a, 0];
  const middle = Math.floor(a.length / 2);
  const [left, insideLeft] = sortCount(a.slice(0, middle));
  const [right, insideRight] = sortCount(a.slice(middle));
  let between = 0;
  let i = 0;
  for (const y of right) {
    while (i < left.length && left[i] <= 2 * y) i += 1;
    between += left.length - i;
  }
  const out = [];
  i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    if (left[i] <= right[j]) out.push(left[i++]);
    else out.push(right[j++]);
  }
  return [out.concat(left.slice(i), right.slice(j)),
    insideLeft + insideRight + between];
}

function reversePairsAll(a) {
  let count = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = i + 1; j < a.length; j++) if (a[i] > 2 * a[j]) count++;
  }
  return count;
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

const cases = [[1, 3, 2, 3, 1], [2, 4, 3, 5, 1], [5], [9, 9, 9],
  [-5, -2, -3]];
for (const a of cases) {
  const name = "[" + a.join(", ") + "]";
  console.log(`${name.padEnd(18)} -> ${sortCount(a)[1]}`);
}
const n = 100000;
console.log(`n = ${n}, shuffled: ${sortCount(shuffled(n, n))[1]} pairs`);
let seed = 4;
let wrong = 0;
for (let t = 0; t < 400; t++) {
  const items = [];
  seed = (seed * 75 + 74) % 65537;
  const size = seed % 30;
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push((seed % 30) - 10);
  }
  if (sortCount(items)[1] !== reversePairsAll(items)) wrong++;
}
console.log("400 random lists against step 1:", wrong, "wrong");
```

```text
[1, 3, 2, 3, 1]    -> 2
[2, 4, 3, 5, 1]    -> 3
[5]                -> 0
[9, 9, 9]          -> 0
[-5, -2, -3]       -> 2
n = 100000, shuffled: 1250553275 pairs
400 random lists against step 1: 0 wrong
```

````

The five small lists give 2, 3, 0, 0 and 2, as step 1 does, and a shuffled list of 100,000 has **1,250,553,275** pairs, about a quarter of all the pairs (against half for the inversions: the test is stricter). The check is step 1, for 400 random lists with negative values.

## B Closest Points to Origin: a key made of several numbers

[B Closest Points to Origin](/practice/code/b-closest-points-to-origin/): return the `B` points nearest to the origin as a list of `[x, y]`, nearest first, with ties broken by `x` and then by `y`.

### By hand

Of `[[1, 3], [-2, 2], [3, 3], [5, -1], [-2, 4]]`, which are the 3 nearest, and in what order? What is the order of `[2, 0], [0, 2], [-2, 0], [0, -2]`?

<details>
<summary>Answer</summary>

The squared distances are 10, 8, 18, 26 and 20, so the nearest three are **[-2, 2], [1, 3], [3, 3]**. The four points of the second list are all at distance 2, so the tie-break decides: by `x` first, **[-2, 0], [0, -2], [0, 2], [2, 0]**.

</details>

### Step 1: take the nearest away B times

Compare points by **squared** distance `x × x + y × y`: it is a whole number, and a number is bigger exactly when its square root is, so no square root is needed. Take the nearest remaining point away, B times, breaking a tie by `x` and then `y`. We count the points looked at.

````carousel

```python
# Step 1, the slow way: B Closest Points to Origin. Give the B points
# nearest to (0, 0), nearest first. Compare squared distances: x * x +
# y * y is a whole number, and it orders the points like the distance
# does. Two points at the same distance go in the order of (x, y). Take
# the nearest point away B times. We count the points looked at.
def closest_by_taking(points, b):
    left = list(points)
    chosen = []
    looked = 0
    for _ in range(b):
        best = 0
        for k in range(1, len(left)):
            looked += 1
            p, q = left[k], left[best]
            if (p[0]**2 + p[1]**2, p[0], p[1]) < \
                    (q[0]**2 + q[1]**2, q[0], q[1]):
                best = k
        chosen.append(left.pop(best))
    return chosen, looked


points = [[1, 3], [-2, 2], [3, 3], [5, -1], [-2, 4]]
print(closest_by_taking(points, 1))
print(closest_by_taking(points, 3))
print(closest_by_taking([[2, 0], [0, 2], [-2, 0], [0, -2]], 3))
n = 100000
print(f"n = {n}, B = n / 2: about {n * (n // 2) - (n // 2) ** 2 // 2}"
      " looks")
```

```text
([[-2, 2]], 4)
([[-2, 2], [1, 3], [3, 3]], 9)
([[-2, 0], [0, -2], [0, 2]], 6)
n = 100000, B = n / 2: about 3750000000 looks
```

<!-- slide -->

```javascript
// Step 1, the slow way: B Closest Points to Origin. Give the B points
// nearest to (0, 0), nearest first. Compare squared distances: x * x +
// y * y is a whole number, and it orders the points like the distance
// does. Two points at the same distance go in the order of (x, y). Take
// the nearest point away B times. We count the points looked at.
const rank = (p) => [p[0] ** 2 + p[1] ** 2, p[0], p[1]];

function before(p, q) {
  const [a, b] = [rank(p), rank(q)];
  for (let k = 0; k < 3; k++) if (a[k] !== b[k]) return a[k] < b[k];
  return false;
}

function closestByTaking(points, b) {
  const left = points.map((p) => [...p]);
  const chosen = [];
  let looked = 0;
  for (let round = 0; round < b; round++) {
    let best = 0;
    for (let k = 1; k < left.length; k++) {
      looked += 1;
      if (before(left[k], left[best])) best = k;
    }
    chosen.push(left.splice(best, 1)[0]);
  }
  return [chosen, looked];
}

const show = (r) => "([" + r[0].map((p) => "[" + p.join(", ") + "]")
  .join(", ") + "], " + r[1] + ")";
const points = [[1, 3], [-2, 2], [3, 3], [5, -1], [-2, 4]];
console.log(show(closestByTaking(points, 1)));
console.log(show(closestByTaking(points, 3)));
console.log(show(closestByTaking([[2, 0], [0, 2], [-2, 0], [0, -2]], 3)));
const n = 100000;
const half = n / 2;
console.log(`n = ${n}, B = n / 2: about ${n * half - half * half / 2}`
  + " looks");
```

```text
([[-2, 2]], 4)
([[-2, 2], [1, 3], [3, 3]], 9)
([[-2, 0], [0, -2], [0, 2]], 6)
n = 100000, B = n / 2: about 3750000000 looks
```

````

It is right, and it looks at about B × n points: for 100,000 points and B = n / 2 that is **3,750,000,000** looks. The square root would also cost: two points at the same distance can come out of `sqrt` a little apart, and a tie-break is then silently skipped.

### Step 2: sort on a key, and cut

Sort all the points on the key `(x² + y², x, y)` and take the first B. Python compares tuples item by item from the first, and looks at the next item only when the earlier ones are equal, so a tie in the distance is settled by `x`, then by `y`: exactly the order the problem asks for. (The Python documentation says the same: tuples are compared lexicographically, the first items first, and then the second items if the first ones are the same.) In JavaScript the same key is a comparator that chains the three differences with `||`.

````carousel

```python
# Step 2, the finished version: sort by a key and cut. The key of a point
# is the tuple (squared distance, x, y): tuples are compared first item
# first, and the next item only when the first ones are equal, so a tie in
# the distance is settled by x, then y. Sort all the points, and take the
# first B. Step 1 is the check.
def closest(points, b):
    ordered = sorted(points, key=lambda p: (p[0]**2 + p[1]**2, p[0], p[1]))
    return ordered[:b]


def closest_by_taking(points, b):
    left = list(points)
    chosen = []
    for _ in range(b):
        best = min(left, key=lambda p: (p[0]**2 + p[1]**2, p[0], p[1]))
        left.remove(best)
        chosen.append(best)
    return chosen


points = [[1, 3], [-2, 2], [3, 3], [5, -1], [-2, 4]]
print(closest(points, 1))
print(closest(points, 3))
print(closest([[2, 0], [0, 2], [-2, 0], [0, -2]], 3))
print("n = 100000: one sort of 100000 keys, then a cut")
seed = 7
wrong = 0
for _ in range(400):
    items = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(1 + seed % 9):
        seed = (seed * 75 + 74) % 65537
        x = seed % 7 - 3
        seed = (seed * 75 + 74) % 65537
        items.append([x, seed % 7 - 3])
    seed = (seed * 75 + 74) % 65537
    b = 1 + seed % len(items)
    wrong += closest(items, b) != closest_by_taking(items, b)
print("400 random sets of points against step 1:", wrong, "wrong")
```

```text
[[-2, 2]]
[[-2, 2], [1, 3], [3, 3]]
[[-2, 0], [0, -2], [0, 2]]
n = 100000: one sort of 100000 keys, then a cut
400 random sets of points against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: sort by a key and cut. The key of a point
// is the tuple (squared distance, x, y): tuples are compared first item
// first, and the next item only when the first ones are equal, so a tie in
// the distance is settled by x, then y. Sort all the points, and take the
// first B. Step 1 is the check.
const rank = (p) => [p[0] ** 2 + p[1] ** 2, p[0], p[1]];

function byKey(p, q) {
  const [a, b] = [rank(p), rank(q)];
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

const closest = (points, b) => [...points].sort(byKey).slice(0, b);

function closestByTaking(points, b) {
  const left = [...points];
  const chosen = [];
  for (let round = 0; round < b; round++) {
    let best = 0;
    for (let k = 1; k < left.length; k++) {
      if (byKey(left[k], left[best]) < 0) best = k;
    }
    chosen.push(left.splice(best, 1)[0]);
  }
  return chosen;
}

const show = (ps) => "[" + ps.map((p) => "[" + p.join(", ") + "]")
  .join(", ") + "]";
const points = [[1, 3], [-2, 2], [3, 3], [5, -1], [-2, 4]];
console.log(show(closest(points, 1)));
console.log(show(closest(points, 3)));
console.log(show(closest([[2, 0], [0, 2], [-2, 0], [0, -2]], 3)));
console.log("n = 100000: one sort of 100000 keys, then a cut");
let seed = 7;
let wrong = 0;
for (let t = 0; t < 400; t++) {
  const items = [];
  seed = (seed * 75 + 74) % 65537;
  const size = 1 + (seed % 9);
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    const x = (seed % 7) - 3;
    seed = (seed * 75 + 74) % 65537;
    items.push([x, (seed % 7) - 3]);
  }
  seed = (seed * 75 + 74) % 65537;
  const b = 1 + (seed % items.length);
  if (show(closest(items, b)) !== show(closestByTaking(items, b))) wrong++;
}
console.log("400 random sets of points against step 1:", wrong, "wrong");
```

```text
[[-2, 2]]
[[-2, 2], [1, 3], [3, 3]]
[[-2, 0], [0, -2], [0, 2]]
n = 100000: one sort of 100000 keys, then a cut
400 random sets of points against step 1: 0 wrong
```

````

The three small cases give the lists above. The cost is one sort, about n × log2(n), whatever B is. The check is step 1, for 400 random sets of points on a small grid with many ties. A heap of the best B points does it in n × log2(B), and a later lecture builds heaps.

## The day's problems

- **Inversion count in an array**: the pairs `i < j` with `a[i] > a[j]`, by a merge sort that counts; new on the site today. [Solve it](/practice/code/inversion-count-in-an-array/).
- **Largest Number**: the largest number from writing the numbers one after another, by a comparator; on the site already. [Solve it](/practice/code/largest-number/).
- **Unique Elements**: the fewest +1 moves that make the values different, by sorting and pushing up; new today. [Solve it](/practice/code/unique-elements/).
- **Reverse pairs**: the pairs with `a[i] > 2 × a[j]`, by a counting pass before each merge; new today. [Solve it](/practice/code/reverse-pairs/).
- **B Closest Points to Origin**: the B nearest points, by a tuple key; new today. [Solve it](/practice/code/b-closest-points-to-origin/).

## Which tool?

| The problem says | Use | Cost |
|---|---|---|
| count the pairs out of order | merge sort that counts `len(left) − i` when the right item goes first | O(n log n) |
| count the pairs with another test (`a[i] > 2 × a[j]`) | a pointer over the two sorted halves before each merge | O(n log n) |
| order items by a rule about two of them | a comparator, as `cmp_to_key` or a function of two items | O(n log n) |
| order items by several numbers, first one first | a tuple key (or a chain of differences) | O(n log n) |
| make values different with +1 moves | sort, then raise each item above the one before | O(n log n) |
| the B nearest points | sort on `(x² + y², x, y)` and cut | O(n log n) |
| the nearest B when B is small | a heap of B points | O(n log B) |

## A recipe

1. **Write the slow way and count what it looks at:** every pair, every order, every one-at-a-time move.
2. **Is it about pairs out of order?** Count them while merging: what is stepped over in a merge is what is counted.
3. **Is the test on the pair not `a[i] > a[j]`?** Keep the merge sort and count the pairs between the sorted halves with a pointer, **before** the merge.
4. **Is the order itself the problem?** Write it as a key if each item has a value (a tuple for ties), or as a comparator if it is a rule about two items, and check that the rule is consistent.
5. **Check the fast version against the slow one** on many small random lists, with repeated values, zeros and negative numbers in them.
6. **Say what the count can be:** up to n × (n − 1) / 2, which does not fit in 32 bits for 100,000 values.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| A tie in the counting merge | the left item goes first (`<=`): equal values are no inversion | `<`: a tie then counts as an inversion |
| Counting when the right item goes first | `len(left) − i`: every item still to come in the left half | 1: only the front item |
| Reverse pairs, the test | `left[i] <= 2 * y` moves the pointer on | `<`: it counts `x == 2y` |
| The pointer in the counting pass | one pointer for the whole right half, never reset | a restart for each `y`: quadratic |
| Counting and merging | count on the sorted halves, then merge | counting on the unsorted halves |
| A big count | a whole number that holds 5 × 10⁹ (a 64-bit integer) | a 32-bit integer: it overflows at about 2 × 10⁹ |
| Doubling in other languages | `2 * x` can overflow a 32-bit integer: use a wider type | the same 32-bit type |
| The largest number, the order | compare the texts `x + y` and `y + x` | by value or by text alone |
| The largest number, all zeros | `"0"` | `"000"` |
| `sort()` in JavaScript | `sort((x, y) => x - y)` for numbers | `sort()` alone: it compares numbers as text |
| Unique Elements, the first item | no `last` yet: leave it alone | `last = 0`: it raises zeros and negative values |
| Unique Elements, the raise | `last + 1 − x`, then `last += 1` | 1 move for each raise, or `last = x` |
| The closest points, the distance | squared: `x * x + y * y` | `sqrt`: rounding can reverse a tie; or `abs(x) + abs(y)`, which is the taxicab distance |
| The closest points, ties | the key `(distance, x, y)` | the distance alone: ties keep the input order |

## Cheat sheet

| When you see | Think |
|---|---|
| "pairs `i < j` with `a[i] > a[j]`" | merge sort, add `len(left) − i` when the right goes first |
| "pairs with `a[i] > 2 × a[j]`" (or another test) | a pointer over the sorted halves before the merge |
| "arrange the numbers to make the largest" | the comparator `x + y` against `y + x` |
| "the fewest +1 moves to make them different" | sort, raise each item to `last + 1` |
| "the B nearest to a point" | sort on `(x² + y², x, y)`, cut at B |
| "break ties by this, then that" | a tuple key |

```mermaid
flowchart TD
  Q["Pairs, or an order<br>of items?"] --> P{"Count pairs?"}
  P -->|"yes"| M["Merge sort that counts"]
  M --> T{"Test is a[i] > a[j]?"}
  T -->|"yes"| C1["Add len(left) - i<br>in the merge"]
  T -->|"no"| C2["Pointer over the sorted<br>halves, before the merge"]
  P -->|"no, an order"| O{"One value per item?"}
  O -->|"yes"| K["A key: a number<br>or a tuple"]
  O -->|"no, a rule on two"| X["A comparator"]
```

## Real-world examples

- **Comparing rankings.** How different are two people's rankings of the same films? Number the films in the first ranking, write them in the order of the second, and count the inversions: the number of pairs the two people disagree on. This is the Kendall tau distance, also called the bubble-sort distance, because it is the number of swaps that bubble sort would need to turn one ranking into the other; it is counted with exactly this merge sort, in O(n log n).
- **Sorting by several things.** A leaderboard that sorts by score, then by time, then by name, uses a tuple key: first the main key, then the keys that settle a tie.
- **Nearest first.** A map app that lists the places nearest to you, a game that picks the nearest enemies, or a shop that shows the nearest stores compares squared distances, because the square root never changes the order.
- **Counting out-of-order events.** A log that should be in time order, and is not, has as many inversions as its events are out of order; the count says how disordered a stream was before it was sorted.

## Practice

### 1. Inversions by hand

How many inversions does `[5, 2, 4, 6, 1, 3]` have? Write the pairs.

<details>
<summary>Answer</summary>

**9**: (5, 2), (5, 4), (5, 1), (5, 3), (2, 1), (4, 1), (4, 3), (6, 1) and (6, 3).

</details>

### 2. The most inversions

What is the largest number of inversions a list of 6 values can have, and which lists reach it? What is the smallest?

<details>
<summary>Answer</summary>

6 × 5 / 2 = **15**, for a list in strictly decreasing order such as 6, 5, 4, 3, 2, 1. The smallest is **0**, for a sorted list. A list of equal values has 0 too: equal values are not an inversion.

</details>

### 3. Counting in a merge

The sorted halves are `[2, 5, 8, 11]` and `[1, 4, 6, 12]`. How many pairs (x in the left half, y in the right half) have x > y, and how many comparisons does the merge make?

<details>
<summary>Answer</summary>

**9** pairs: 4 for the 1, 3 for the 4 (5, 8, 11), and 2 for the 6 (8, 11). The merge makes **7** comparisons, one fewer than the 8 values.

</details>

### 4. The largest number

What is the largest number from `[10, 2, 9, 39, 17]`?

<details>
<summary>Answer</summary>

**93921710**. The order is 9, 39, 2, 17, 10: 9 before 39 (`939` beats `399`), 39 before 2 (`392` beats `239`), 2 before 17, and 17 before 10 (`1710` beats `1017`).

</details>

### 5. Unique Elements

How many moves does `[3, 2, 1, 2, 1, 7]` need?

<details>
<summary>Answer</summary>

Sorted: 1, 1, 2, 2, 3, 7. The first 1 stays; the second 1 becomes 2 (1 move); the 2 becomes 3 (1 move); the next 2 becomes 4 (2 moves); the 3 becomes 5 (2 moves); the 7 stays: 1 + 1 + 2 + 2 = **6** moves, for 1, 2, 3, 4, 5, 7.

</details>

### 6. Reverse pairs

How many reverse pairs does `[6, 3, 1, 2]` have, and how many inversions?

<details>
<summary>Answer</summary>

Reverse pairs: (6, 1), (6, 2) and (3, 1), so **3**. (3, 2) is not one: 3 is not more than 4. The inversions are (6, 3), (6, 1), (6, 2), (3, 1) and (3, 2): **5**. Every reverse pair here is an inversion, and (6, 3) and (3, 2) are inversions that are not reverse pairs.

</details>

### 7. The nearest points

What are the three nearest points of `[[3, 3], [1, 1], [-1, 1], [2, 0], [0, -2]]`, in order?

<details>
<summary>Answer</summary>

The squared distances are 18, 2, 2, 4 and 4. The two at distance 2 go first, by `x`: **[-1, 1], [1, 1]**. Then the two at distance 4, by `x` again: **[0, -2]** comes before [2, 0]. The three nearest are [-1, 1], [1, 1], [0, -2].

</details>

### 8. Find the bug

A program that counts inversions with a merge sort writes `if left[i] < right[j]:` for the test that sends the left item first. What does it return for `[2, 2, 1]`? And what is the right answer?

<details>
<summary>Answer</summary>

With `<`, a tie sends the **right** item first, and the merge counts the tie as an inversion. The halves are [2] and [2, 1]; the inside of [2, 1] is 1 inversion, and merging [2] with the sorted [1, 2]: 2 against 1, the 1 goes first and counts 1; then 2 against 2, a tie, which `<` sends to the right and counts 1 more. The program returns **3**. The right answer is **2**: equal values are not an inversion.

</details>

## Project: a counting lab

1. Write the inversion count with **bubble sort** (count the swaps) and with the merge sort, and check that they agree for lists up to 12 items. How long does each take for 20,000 values?
2. Write `kendall_distance(ranking_a, ranking_b)`: relabel the first ranking as 0, 1, 2, ... and count the inversions of the second. Check it against counting the pairs the two rankings order differently.
3. Count the pairs with `a[i] > 3 × a[j]` and the pairs with `a[i] ≥ 2 × a[j]` by changing only the counting pass, and check both against all pairs.
4. Show that the comparator `x + y` against `y + x` is consistent for numbers of different lengths, and find the key it sorts by (hint: the repeating decimal).
5. Solve Unique Elements with a **set** and a loop that raises each value until it is free, and compare the number of steps with the sort version for 20,000 values that are almost all equal.
6. A challenge: count the pairs with `a[i] > a[j]` using a **Fenwick tree** (it is built later in the program) and compare it with the merge sort.
7. A challenge: the B closest points with a heap of size B, and a count of how many points are ever pushed.

## Interview questions

> [!interview] "Count the inversions in an array."
> An inversion is a pair `i < j` with `a[i] > a[j]`. Use merge sort: the inversions are inside the left half, inside the right half, and between them. In the merge, when the right item goes first it makes a pair with every item still to come in the left half, `len(left) − i` of them, since the left half is sorted. A tie goes to the left. O(n log n) time and O(n) memory, against O(n²) for every pair.

> [!interview] "Why does the merge count the pairs between the halves correctly?"
> The pairs between the halves are the pairs (x in the left half, y in the right half) with x > y. When y goes into the output, the items of the left half that are still there are exactly the ones bigger than y (the smaller ones went out before it), and the left half is sorted, so they are all the items from the front to the end: `len(left) − i`. Each pair is counted once, when its right item leaves.

> [!interview] "Count the pairs with `a[i] > 2 × a[j]`."
> The same merge sort, but the test is not the merge's own comparison, so count it with a pointer before the merge: for each `y` in the sorted right half, in increasing order, the first item of the sorted left half that is more than `2y` only moves right, so one pointer does the pass, and `len(left) − i` is added for each `y`. Then merge normally. O(n log n).

> [!interview] "Given a list of numbers, arrange them to form the largest number."
> Sort by the comparator: `x` before `y` when `x + y` as text is larger than `y + x`. Sorting by value or by text alone fails (3 and 30). The comparator is consistent because it orders the numbers by `x / (10^len(x) − 1)`. Join the result, and return `"0"` if it starts with 0.

> [!interview] "Make all the elements of an array unique with the fewest +1 operations."
> Sort, and keep `last`, the value the previous item ended up with. An item not above `last` is raised to `last + 1`, which costs `last + 1 − x`, and `last` goes up by 1. O(n log n), and the answer can reach about n² / 2, so use a wide integer.

> [!interview] "Return the B points closest to the origin."
> Sort on the key `(x² + y², x, y)` and take the first B: squared distances are whole numbers and give the same order as distances, and the tuple settles ties. O(n log n). For small B a max-heap of size B is O(n log B), and quickselect on the squared distance is O(n) on average.

## Quiz

1. How many inversions does `[2, 4, 1, 3, 5]` have?
   - A) 4
   - B) 2
   - C) 3
   - D) 10
2. When the item of the right half goes first in the counting merge, how many inversions are added?
   - A) 1
   - B) The number of items of the left half still to come
   - C) The length of the right half
   - D) 0
3. Why does a tie in the counting merge go to the left item?
   - A) The left half is always smaller
   - B) It makes the sort faster
   - C) It keeps the sort from stopping
   - D) Equal values are not an inversion
4. What is the largest number that `[3, 30]` can make?
   - A) 303
   - B) 330
   - C) 33
   - D) 3030
5. What is the fewest number of moves that makes `[2, 2, 2, 2]` all different?
   - A) 4
   - B) 3
   - C) 6
   - D) 10
6. Which key sorts the points by distance to the origin, with ties by x and then y?
   - A) (x + y, x, y)
   - B) (x, y)
   - C) (sqrt(x² + y²),)
   - D) (x² + y², x, y)

<details>
<summary>Show Answer Key</summary>

1. **C**: the pairs (2, 1), (4, 1) and (4, 3).
2. **B**: it is smaller than the front of the left half and than every item after it, because the left half is sorted: `len(left) − i`.
3. **D**: a tie sent to the right item would be counted as an inversion, and equal values are in order.
4. **B**: `330` beats `303`.
5. **C**: 2, 3, 4, 5 means 0 + 1 + 2 + 3 = 6 moves.
6. **D**: the squared distance is a whole number with the same order as the distance, and the tuple settles ties by x and then y. The square root alone has no tie-break, and may round.

</details>

For more practice, take the full quiz set [Sorting 2: counting while merging, comparators and keys](/practice/quiz/sorting-2-counting-while-merging-comparators-and-keys/) (16 questions).

## Glossary

- **Inversion:** a pair of places `i < j` with `a[i] > a[j]`; the number of them says how far a list is from sorted.
- **Cross pairs:** the pairs with one item in the left half and one in the right half of a list that merge sort has cut in two.
- **Comparator:** a rule about two items that says which goes first, returning a negative number, 0 or a positive number.
- **Key function:** a function that gives each item one value (or a tuple) to sort by.
- **Tuple key:** a key of several values, compared first value first, and the next only on a tie.
- **Squared distance:** `x² + y²`, a whole number that orders points like the distance does.
- **Consistent order:** a rule where a before b and b before c always means a before c, which a sort needs.
- **Move:** here, adding 1 to one item.

## Practice problems for this lecture

The problem map sets 5 coding problems for this lecture's day. One is on the site already and four are new:

| Problem | Level | |
|---|---|---|
| Inversion count in an array: a merge sort that counts | Intermediate | [Solve it now](/practice/code/inversion-count-in-an-array/) |
| Largest Number: a comparator on two items | Intermediate | [Solve it now](/practice/code/largest-number/) |
| Unique Elements: sort, and push each item above the one before | Beginner | [Solve it now](/practice/code/unique-elements/) |
| Reverse pairs: a counting pass before each merge | Intermediate | [Solve it now](/practice/code/reverse-pairs/) |
| B Closest Points to Origin: a tuple key | Intermediate | [Solve it now](/practice/code/b-closest-points-to-origin/) |

The tests check the answers, not the method. Write the slow way first and check the fast one against it on small inputs. For a practice quiz, take [Sorting 2: counting while merging, comparators and keys](/practice/quiz/sorting-2-counting-while-merging-comparators-and-keys/) (16 questions).

## Go deeper on the site

- [Sorting 1](../12-sorting-1/README.md): merging two sorted lists, merge sort and sorting as a tool
- [Introduction to Sorting](../../03-problem-solving-foundations-2/01-introduction-to-sorting/README.md): the three simple sorts, comparators and the largest number
- [Recursion 1](../10-recursion-1/README.md): counting the calls and the levels of a halving recursion
- [Combinatorics](../07-maths-combinatorics/README.md): the count n × (n − 1) / 2 of the pairs of a list
- The [problem map](/practice/problem-map/#lecture-43): this lecture's place in the program

## Further reading & sources

- [Inversion (discrete mathematics)](https://en.wikipedia.org/wiki/Inversion_(discrete_mathematics)) (Wikipedia) - an inversion is a pair of elements that are out of their natural order; the inversion number measures how far a sequence is from sorted and lies between 0 and n(n − 1) / 2; standard comparison sorting algorithms can be adapted to compute it in O(n log n).
- [Merge sort](https://en.wikipedia.org/wiki/Merge_sort) (Wikipedia) - divide the list into halves, sort each, and merge by comparing the heads of the two sorted lists; O(n log n) comparisons in the average and worst case.
- [Sorting Techniques](https://docs.python.org/3/howto/sorting.html) (Python documentation) - a key function is called once for each item; tuples are compared lexicographically, the first items first and the next only if they are equal; a comparison function returns a negative value, zero or a positive value, and `functools.cmp_to_key` wraps it into a key function.
- [Kendall tau distance](https://en.wikipedia.org/wiki/Kendall_tau_distance) (Wikipedia) - counts the pairwise disagreements between two rankings, and equals the number of swaps bubble sort would need to turn one into the other; after relabelling one ranking as 1, 2, 3, ... it is the inversion count of the other, computed in O(n log n) by a merge-sort-based algorithm.
- [Array.prototype.sort()](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/sort) (MDN) - without a compare function the elements are sorted as strings, so `"80"` comes before `"9"`; `(a, b) => a - b` sorts numbers in ascending order.

## Next
