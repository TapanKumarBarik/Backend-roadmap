# Binary Search 2

<!-- hero: search -->
**Track 05: Advanced DSA 2 · Lecture 46 of 182 · Day 47** · Prerequisites: [Binary Search 1](../01-binary-search-1/README.md) (lecture 45): halving, the first place not smaller than a target, and a peak; [Prefix Sums and Carry Forward 1](../../02-problem-solving-foundations-1/08-prefix-sums-and-carry-forward-1/README.md) (lecture 11): the sum of any window in one step

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/05-advanced-dsa-2/02-binary-search-2.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Binary search on the answer:** when the answer is a number and not a place, ask of each candidate a yes/no question that turns from no to yes only once as the candidate grows, and find the first yes by halving. The square root of a billion takes 30 looks, where counting up takes 31,622 steps.
> 2. **A count as the question:** the A-th number divisible by B or C is the first x for which `x // B + x // C - x // lcm` reaches A. For A = 10⁹ with B = 40,000 and C = 39,999 that is 45 looks, where counting up takes 20 trillion steps.
> 3. **Special Integer:** with positive numbers a longer window only adds up to more, so "does some window of K items add up to more than B?" turns once as K grows: 15 lengths tried for 20,000 numbers, 42,353 windows, against 170,706,661.
> 4. **Search the values:** the K-th smallest price, or the median of a matrix with sorted rows, is the first x with at least K numbers at most x. One pass counts them (30 passes, no copy), and in a matrix each sorted row counts them by halving: 15,520 looks for 20,301 numbers.
> 5. **Lists that are not sorted from end to end:** in a rotated list the question "is it at most the last item?" turns once, which finds the smallest item; a bitonic list is a peak search and two plain searches.

## Roadmap

[Binary Search 1](../01-binary-search-1/README.md) searched **places** of a list. This lecture searches **numbers that are not in a list at all**: the answer is a value, such as a square root or a window length, and the "list" is the line of all the values it could be. What makes that possible is the same shape as before: a yes/no question about each candidate whose answers run "no, no, ..., yes, yes". This is called binary search **on the answer**, and the next lecture ([Binary Search 3](../03-binary-search-3/README.md)) builds the harder problems on it.

Each problem is taught the same way as in the last lectures: **by hand** on a tiny input, then **the slow way** with its cost counted, then **one change at a time**, each step checked against the step before on random inputs.

The seven problems of the day: [Square Root of Integer](/practice/code/integer-square-root/) and [Rotated Sorted Array Search](/practice/code/search-in-rotated-sorted-array/) are on the site already (with [Find Minimum in Rotated Sorted Array](/practice/code/find-minimum-in-rotated-sorted-array/), the first step of the rotated search), and [Special Integer](/practice/code/special-integer/), [Ath Magical Number](/practice/code/ath-magical-number/), [KthPrice](/practice/code/kthprice/), [Matrix Median](/practice/code/matrix-median/) and [Search in Bitonic Array!](/practice/code/search-in-bitonic-array/) are new. The map gives a one-line description of each and not its statement, so the statements on the site are our own.

After this lecture you will be able to:

- turn a problem whose answer is a number into a yes/no question that turns once, and find the answer by halving
- count the numbers divisible by B or C, or at most x, as the question of a search
- search the values of a list or of a matrix with sorted rows, without sorting or copying it
- search a rotated list and a bitonic list in O(log n)

> [!key] Binary search on the answer: when the answer is a number, ask a yes/no question of each candidate that answers no, no, ..., yes, yes as the candidate grows, and find the first yes by halving, with `lo` and `hi` the candidates still possible. The square root of n, the A-th number divisible by B or C, the longest window under a limit, the K-th smallest value and the median of a matrix are all this one loop with a different question. A rotated list is searched by the question "is it at most the last item?", and a bitonic list by a peak search and two plain searches.

## A puzzle: how tall can the stack be

A warehouse stacks boxes of 40 cm, and the roof is 5 m high. How many boxes fit? Nobody tries 1 box, then 2, then 3. You ask: "does a stack of 13 boxes fit?" (13 × 40 cm = 5.2 m: no), "does 12?" (4.8 m: yes), and 12 is the answer. The question "does a stack of x boxes fit?" answers **yes, yes, ..., yes, no, no, ...** as x grows, and the answer to the problem is where it turns. Nothing about the problem is a sorted list, and the same halving works.

## Square Root of Integer: search the candidates

[Square Root of Integer](/practice/code/integer-square-root/) is on the site already: return the square root of n, rounded down, the biggest whole number r with r × r ≤ n, without a floating-point root.

### By hand

What is the square root of 50, rounded down? Of 8? Of 0?

<details>
<summary>Answer</summary>

**7**, because 7 × 7 = 49 ≤ 50 < 64 = 8 × 8. **2** for 8 (4 ≤ 8 < 9) and **0** for 0.

</details>

### Step 1: the slow way

Count up from 0 until the next number would be too big, counting the steps.

````carousel

```python
# Step 1, the slow way: Square Root of Integer. The answer is the biggest
# whole number r with r * r <= n. Count up from 0 until the next number
# would be too big, and count the steps.
def sqrt_count_up(n):
    r = 0
    steps = 0
    while (r + 1) * (r + 1) <= n:
        r += 1
        steps += 1
    return r, steps


for n in (50, 8, 0, 10**6, 10**9):
    root, steps = sqrt_count_up(n)
    print(f"n = {n:,}: {root:,}, {steps:,} steps")
```

```text
n = 50: 7, 7 steps
n = 8: 2, 2 steps
n = 0: 0, 0 steps
n = 1,000,000: 1,000, 1,000 steps
n = 1,000,000,000: 31,622, 31,622 steps
```

<!-- slide -->

```javascript
// Step 1, the slow way: Square Root of Integer. The answer is the biggest
// whole number r with r * r <= n. Count up from 0 until the next number
// would be too big, and count the steps.
function sqrtCountUp(n) {
  let r = 0;
  let steps = 0;
  while ((r + 1) * (r + 1) <= n) {
    r += 1;
    steps += 1;
  }
  return [r, steps];
}

const comma = (n) => n.toLocaleString("en-US");
for (const n of [50, 8, 0, 10 ** 6, 10 ** 9]) {
  const [root, steps] = sqrtCountUp(n);
  console.log(`n = ${comma(n)}: ${comma(root)}, ${comma(steps)} steps`);
}
```

```text
n = 50: 7, 7 steps
n = 8: 2, 2 steps
n = 0: 0, 0 steps
n = 1,000,000: 1,000, 1,000 steps
n = 1,000,000,000: 31,622, 31,622 steps
```

````

The number of steps is the answer: 1,000 for a million, and **31,622** for a billion. For the largest n of the problem, 10¹⁸, it would be a billion steps.

### Step 2: ask of each candidate

The answer is a number from 0 to n, so the candidates are 0, 1, 2, ..., n. Ask of each: "is x × x **bigger than n**?" As x grows, x × x only grows, so the answers run no, no, ..., no, yes, yes, ..., yes. The first yes is the first number whose square is too big, and the square root is the candidate **just before** it. That is the loop of the first place not smaller than a target, with the candidates in place of the places: `lo = 0`, `hi = n + 1` (the candidate n + 1 is always a yes), `while lo < hi`, and `hi = mid` on a yes.

<!-- play: answer-halving -->
````carousel

```python
# Step 2, the finished version: the answer is a number, not a place, but
# it can be searched the same way. Ask of each candidate x: "is x * x
# bigger than n?" The answers run no, no, ..., no, yes, yes, ..., yes for
# x = 0, 1, 2, ... (x * x only grows), so the first yes is the turning
# point, and the answer is the candidate just before it. The first
# search of the last lecture, with candidates for places. Checked
# against step 1.
def sqrt_halving(n):
    lo, hi = 0, n + 1
    looks = 0
    while lo < hi:
        mid = (lo + hi) // 2
        looks += 1
        if mid * mid > n:
            hi = mid
        else:
            lo = mid + 1
    return lo - 1, looks


def sqrt_count_up(n):
    r = 0
    while (r + 1) * (r + 1) <= n:
        r += 1
    return r


for n in (50, 8, 0, 10**6, 10**9):
    root, looks = sqrt_halving(n)
    print(f"n = {n:,}: {root:,}, {looks} looks")

wrong = 0
for n in range(0, 3000):
    if sqrt_halving(n)[0] != sqrt_count_up(n):
        wrong += 1
print(f"every n from 0 to 2,999 against step 1: {wrong} wrong")
```

```text
n = 50: 7, 6 looks
n = 8: 2, 3 looks
n = 0: 0, 1 looks
n = 1,000,000: 1,000, 20 looks
n = 1,000,000,000: 31,622, 30 looks
every n from 0 to 2,999 against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: the answer is a number, not a place, but
// it can be searched the same way. Ask of each candidate x: "is x * x
// bigger than n?" The answers run no, no, ..., no, yes, yes, ..., yes for
// x = 0, 1, 2, ... (x * x only grows), so the first yes is the turning
// point, and the answer is the candidate just before it. The first
// search of the last lecture, with candidates for places. Checked
// against step 1.
function sqrtHalving(n) {
  let lo = 0;
  let hi = n + 1;
  let looks = 0;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    looks += 1;
    if (mid * mid > n) hi = mid;
    else lo = mid + 1;
  }
  return [lo - 1, looks];
}

function sqrtCountUp(n) {
  let r = 0;
  while ((r + 1) * (r + 1) <= n) r += 1;
  return r;
}

const comma = (n) => n.toLocaleString("en-US");
for (const n of [50, 8, 0, 10 ** 6, 10 ** 9]) {
  const [root, looks] = sqrtHalving(n);
  console.log(`n = ${comma(n)}: ${comma(root)}, ${looks} looks`);
}

let wrong = 0;
for (let n = 0; n < 3000; n++) {
  if (sqrtHalving(n)[0] !== sqrtCountUp(n)) wrong += 1;
}
console.log(`every n from 0 to 2,999 against step 1: ${wrong} wrong`);
```

```text
n = 50: 7, 6 looks
n = 8: 2, 3 looks
n = 0: 0, 1 looks
n = 1,000,000: 1,000, 20 looks
n = 1,000,000,000: 31,622, 30 looks
every n from 0 to 2,999 against step 1: 0 wrong
```

````

For n = 50 the first yes is 8, so the answer is 7, after 6 looks. For a billion it takes **30 looks**, not 31,622; for 10¹⁸ it would be 60, not a billion. Checked against step 1 for every n from 0 to 2,999: **0 wrong**. The answer is the candidate **before** the first yes because the question is about the square being too big. If you ask the other way, "is x × x at most n?", the answers run yes, yes, ..., no, no and you want the **last** yes, a loop that is easy to get wrong by one. Ask so that the answers run no, then yes.

## Rotated Sorted Array Search: a hidden turning point

[Rotated Sorted Array Search](/practice/code/search-in-rotated-sorted-array/) is on the site already, and so is its first step, [Find Minimum in Rotated Sorted Array](/practice/code/find-minimum-in-rotated-sorted-array/). A sorted list of **different** numbers was cut at some place and its two parts swapped: `[0, 1, 2, 4, 5, 6, 7]` became `[4, 5, 6, 7, 0, 1, 2]`. Return the place of a target, or -1.

### By hand

In `[4, 5, 6, 7, 0, 1, 2]`, where is 0? Where does the list stop rising? What is true of every item before that place, compared with the **last** item, 2?

<details>
<summary>Answer</summary>

0 is at place **4**, and the list stops rising between 7 and 0: 0 is the smallest item, where the second run starts. Every item of the first run (4, 5, 6, 7) is **bigger** than the last item, 2, and every item of the second run (0, 1, 2) is at most 2.

</details>

### Step 1: the slow way

The list is not sorted from end to end, so read it from the left.

````carousel

```python
# Step 1, the slow way: Rotated Sorted Array Search. A sorted list of
# different numbers was cut at some place and its two parts swapped:
# [0, 1, 2, 4, 5, 6, 7] became [4, 5, 6, 7, 0, 1, 2]. Where is the
# target? The list is not sorted any more, so read it from the left.
def find_scan(a, target):
    looks = 0
    for i in range(len(a)):
        looks += 1
        if a[i] == target:
            return i, looks
    return -1, looks


a = [4, 5, 6, 7, 0, 1, 2]
for target in (0, 5, 3):
    place, looks = find_scan(a, target)
    print(f"{a} target {target}: place {place}, {looks} looks")

big = list(range(70000, 100000)) + list(range(70000))
place, looks = find_scan(big, 69999)
print(f"100,000 items, target 69999: place {place:,}, {looks:,} looks")
```

```text
[4, 5, 6, 7, 0, 1, 2] target 0: place 4, 5 looks
[4, 5, 6, 7, 0, 1, 2] target 5: place 1, 2 looks
[4, 5, 6, 7, 0, 1, 2] target 3: place -1, 7 looks
100,000 items, target 69999: place 99,999, 100,000 looks
```

<!-- slide -->

```javascript
// Step 1, the slow way: Rotated Sorted Array Search. A sorted list of
// different numbers was cut at some place and its two parts swapped:
// [0, 1, 2, 4, 5, 6, 7] became [4, 5, 6, 7, 0, 1, 2]. Where is the
// target? The list is not sorted any more, so read it from the left.
function findScan(a, target) {
  let looks = 0;
  for (let i = 0; i < a.length; i++) {
    looks += 1;
    if (a[i] === target) return [i, looks];
  }
  return [-1, looks];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const a = [4, 5, 6, 7, 0, 1, 2];
for (const target of [0, 5, 3]) {
  const [place, looks] = findScan(a, target);
  console.log(`${show(a)} target ${target}: place ${place}, `
    + `${looks} looks`);
}

const big = [];
for (let v = 70000; v < 100000; v++) big.push(v);
for (let v = 0; v < 70000; v++) big.push(v);
const [place, looks] = findScan(big, 69999);
console.log(`100,000 items, target 69999: place ${comma(place)}, `
  + `${comma(looks)} looks`);
```

```text
[4, 5, 6, 7, 0, 1, 2] target 0: place 4, 5 looks
[4, 5, 6, 7, 0, 1, 2] target 5: place 1, 2 looks
[4, 5, 6, 7, 0, 1, 2] target 3: place -1, 7 looks
100,000 items, target 69999: place 99,999, 100,000 looks
```

````

For 100,000 items rotated at 70,000 the target 69,999, which is the last item, takes **100,000 looks**.

### Step 2: find the smallest item, then search

The last observation is a yes/no question: "is `a[i]` at most the last item?" answers **no** for the whole first run and **yes** from the smallest item on, so the first yes is where the smallest item stands, and halving finds it. Then the target can only be in one of the two sorted runs: if it is at most the last item, in the second run, else in the first. Search that run with the plain binary search.

<!-- play: rotated-halving -->
````carousel

```python
# Step 2: the list is two sorted runs. Everything in the first run is
# bigger than the last item; everything in the second run, which starts
# at the smallest item, is not. So "is a[i] <= the last item?" answers no,
# no, ..., yes, yes, ..., yes, and the first yes is where the smallest
# item stands (the rotation point). Find it by halving, then search the
# run that can hold the target with the plain binary search. Checked
# against step 1.
def smallest_place(a):
    lo, hi = 0, len(a) - 1
    looks = 0
    while lo < hi:
        mid = (lo + hi) // 2
        looks += 1
        if a[mid] <= a[-1]:
            hi = mid
        else:
            lo = mid + 1
    return lo, looks


def halve(a, lo, hi, target):
    looks = 0
    while lo <= hi:
        mid = (lo + hi) // 2
        looks += 1
        if a[mid] == target:
            return mid, looks
        if a[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1, looks


def find_two(a, target):
    start, looks = smallest_place(a)
    if target <= a[-1]:
        place, more = halve(a, start, len(a) - 1, target)
    else:
        place, more = halve(a, 0, start - 1, target)
    return place, looks + more, start


def find_scan(a, target):
    return a.index(target) if target in a else -1


a = [4, 5, 6, 7, 0, 1, 2]
for target in (0, 5, 3):
    place, looks, start = find_two(a, target)
    print(f"{a} target {target}: smallest at {start}, place {place}, "
          f"{looks} looks")

big = list(range(70000, 100000)) + list(range(70000))
place, looks, start = find_two(big, 69999)
print(f"100,000 items, target 69999: smallest at {start:,}, "
      f"place {place:,}, {looks} looks")

seed = 3
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    values = []
    while len(values) < 1 + seed % 9:
        seed = (seed * 75 + 74) % 65537
        if seed % 40 not in values:
            values.append(seed % 40)
    values.sort()
    seed = (seed * 75 + 74) % 65537
    cut = seed % len(values)
    rotated = values[cut:] + values[:cut]
    for target in range(-1, 41):
        if find_two(rotated, target)[0] != find_scan(rotated, target):
            wrong += 1
print(f"300 random rotations, every target from -1 to 40, against "
      f"step 1: {wrong} wrong")
```

```text
[4, 5, 6, 7, 0, 1, 2] target 0: smallest at 4, place 4, 5 looks
[4, 5, 6, 7, 0, 1, 2] target 5: smallest at 4, place 1, 4 looks
[4, 5, 6, 7, 0, 1, 2] target 3: smallest at 4, place -1, 5 looks
100,000 items, target 69999: smallest at 30,000, place 99,999, 33 looks
300 random rotations, every target from -1 to 40, against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2: the list is two sorted runs. Everything in the first run is
// bigger than the last item; everything in the second run, which starts
// at the smallest item, is not. So "is a[i] <= the last item?" answers no,
// no, ..., yes, yes, ..., yes, and the first yes is where the smallest
// item stands (the rotation point). Find it by halving, then search the
// run that can hold the target with the plain binary search. Checked
// against step 1.
function smallestPlace(a) {
  let lo = 0;
  let hi = a.length - 1;
  let looks = 0;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    looks += 1;
    if (a[mid] <= a[a.length - 1]) hi = mid;
    else lo = mid + 1;
  }
  return [lo, looks];
}

function halve(a, from, to, target) {
  let lo = from;
  let hi = to;
  let looks = 0;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    looks += 1;
    if (a[mid] === target) return [mid, looks];
    if (a[mid] < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return [-1, looks];
}

function findTwo(a, target) {
  const [start, looks] = smallestPlace(a);
  const [place, more] = target <= a[a.length - 1]
    ? halve(a, start, a.length - 1, target)
    : halve(a, 0, start - 1, target);
  return [place, looks + more, start];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const a = [4, 5, 6, 7, 0, 1, 2];
for (const target of [0, 5, 3]) {
  const [place, looks, start] = findTwo(a, target);
  console.log(`${show(a)} target ${target}: smallest at ${start}, `
    + `place ${place}, ${looks} looks`);
}

const big = [];
for (let v = 70000; v < 100000; v++) big.push(v);
for (let v = 0; v < 70000; v++) big.push(v);
const [place, looks, start] = findTwo(big, 69999);
console.log(`100,000 items, target 69999: smallest at ${comma(start)}, `
  + `place ${comma(place)}, ${looks} looks`);

let seed = 3;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const size = 1 + (seed % 9);
  const values = [];
  while (values.length < size) {
    seed = (seed * 75 + 74) % 65537;
    if (!values.includes(seed % 40)) values.push(seed % 40);
  }
  values.sort((x, y) => x - y);
  seed = (seed * 75 + 74) % 65537;
  const cut = seed % values.length;
  const rotated = values.slice(cut).concat(values.slice(0, cut));
  for (let target = -1; target <= 40; target++) {
    if (findTwo(rotated, target)[0] !== rotated.indexOf(target)) wrong += 1;
  }
}
console.log("300 random rotations, every target from -1 to 40, against "
  + `step 1: ${wrong} wrong`);
```

```text
[4, 5, 6, 7, 0, 1, 2] target 0: smallest at 4, place 4, 5 looks
[4, 5, 6, 7, 0, 1, 2] target 5: smallest at 4, place 1, 4 looks
[4, 5, 6, 7, 0, 1, 2] target 3: smallest at 4, place -1, 5 looks
100,000 items, target 69999: smallest at 30,000, place 99,999, 33 looks
300 random rotations, every target from -1 to 40, against step 1: 0 wrong
```

````

For 100,000 items the smallest item is at place 30,000 and it takes **16 looks to find it** and 17 more for the plain search: 33. On a list of 7, the scan can be faster (the target 5 takes 2 looks there): the halving wins by the worst case. Checked against step 1 on 300 random rotations and every target: **0 wrong**.

### Step 3: undo the rotation with arithmetic

With the smallest item's place `p` known, the sorted list is the rotated list read from `p`: place `k` of it is the item at `(p + k) % n`. So one plain binary search over `k = 0 .. n - 1`, reading the item through that formula, finds the target, and no run has to be chosen. It is the trick of the sorted matrix of the last lecture, where place `k` was read as a row and a column. This is the finished version.

````carousel

```python
# Step 3, the finished version: with the smallest item's place p known,
# the sorted list is the rotated list read from p: its place k is the
# item at (p + k) % n. So one plain binary search over k = 0 .. n - 1,
# reading the item through that formula, finds the target, and no run
# has to be chosen. This is the trick of the sorted matrix, where place k
# was read as a row and a column. Checked against step 1.
def search_rotated(a, target):
    n = len(a)
    lo, hi = 0, n - 1
    looks = 0
    while lo < hi:
        mid = (lo + hi) // 2
        looks += 1
        if a[mid] <= a[-1]:
            hi = mid
        else:
            lo = mid + 1
    start = lo
    lo, hi = 0, n - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        looks += 1
        x = a[(start + mid) % n]
        if x == target:
            return (start + mid) % n, looks
        if x < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1, looks


def find_scan(a, target):
    return a.index(target) if target in a else -1


a = [4, 5, 6, 7, 0, 1, 2]
for target in (0, 5, 3):
    place, looks = search_rotated(a, target)
    print(f"{a} target {target}: place {place}, {looks} looks")

big = list(range(70000, 100000)) + list(range(70000))
place, looks = search_rotated(big, 69999)
print(f"100,000 items, target 69999: place {place:,}, {looks} looks")
place, looks = search_rotated(list(range(100000)), 5)
print(f"100,000 items, not rotated, target 5: place {place}, {looks} looks")

seed = 5
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    values = []
    while len(values) < 1 + seed % 9:
        seed = (seed * 75 + 74) % 65537
        if seed % 40 not in values:
            values.append(seed % 40)
    values.sort()
    seed = (seed * 75 + 74) % 65537
    cut = seed % len(values)
    rotated = values[cut:] + values[:cut]
    for target in range(-1, 41):
        if search_rotated(rotated, target)[0] != find_scan(rotated, target):
            wrong += 1
print(f"300 random rotations, every target from -1 to 40, against "
      f"step 1: {wrong} wrong")
```

```text
[4, 5, 6, 7, 0, 1, 2] target 0: place 4, 6 looks
[4, 5, 6, 7, 0, 1, 2] target 5: place 1, 6 looks
[4, 5, 6, 7, 0, 1, 2] target 3: place -1, 6 looks
100,000 items, target 69999: place 99,999, 32 looks
100,000 items, not rotated, target 5: place 5, 31 looks
300 random rotations, every target from -1 to 40, against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 3, the finished version: with the smallest item's place p known,
// the sorted list is the rotated list read from p: its place k is the
// item at (p + k) % n. So one plain binary search over k = 0 .. n - 1,
// reading the item through that formula, finds the target, and no run
// has to be chosen. This is the trick of the sorted matrix, where place k
// was read as a row and a column. Checked against step 1.
function searchRotated(a, target) {
  const n = a.length;
  let lo = 0;
  let hi = n - 1;
  let looks = 0;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    looks += 1;
    if (a[mid] <= a[n - 1]) hi = mid;
    else lo = mid + 1;
  }
  const start = lo;
  lo = 0;
  hi = n - 1;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    looks += 1;
    const x = a[(start + mid) % n];
    if (x === target) return [(start + mid) % n, looks];
    if (x < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return [-1, looks];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const a = [4, 5, 6, 7, 0, 1, 2];
for (const target of [0, 5, 3]) {
  const [place, looks] = searchRotated(a, target);
  console.log(`${show(a)} target ${target}: place ${place}, `
    + `${looks} looks`);
}

const big = [];
for (let v = 70000; v < 100000; v++) big.push(v);
for (let v = 0; v < 70000; v++) big.push(v);
let [place, looks] = searchRotated(big, 69999);
console.log(`100,000 items, target 69999: place ${comma(place)}, `
  + `${looks} looks`);
const plain = Array.from({ length: 100000 }, (_, i) => i);
[place, looks] = searchRotated(plain, 5);
console.log(`100,000 items, not rotated, target 5: place ${place}, `
  + `${looks} looks`);

let seed = 5;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const size = 1 + (seed % 9);
  const values = [];
  while (values.length < size) {
    seed = (seed * 75 + 74) % 65537;
    if (!values.includes(seed % 40)) values.push(seed % 40);
  }
  values.sort((x, y) => x - y);
  seed = (seed * 75 + 74) % 65537;
  const cut = seed % values.length;
  const rotated = values.slice(cut).concat(values.slice(0, cut));
  for (let target = -1; target <= 40; target++) {
    if (searchRotated(rotated, target)[0] !== rotated.indexOf(target)) {
      wrong += 1;
    }
  }
}
console.log("300 random rotations, every target from -1 to 40, against "
  + `step 1: ${wrong} wrong`);
```

```text
[4, 5, 6, 7, 0, 1, 2] target 0: place 4, 6 looks
[4, 5, 6, 7, 0, 1, 2] target 5: place 1, 6 looks
[4, 5, 6, 7, 0, 1, 2] target 3: place -1, 6 looks
100,000 items, target 69999: place 99,999, 32 looks
100,000 items, not rotated, target 5: place 5, 31 looks
300 random rotations, every target from -1 to 40, against step 1: 0 wrong
```

````

It takes the same looks as step 2 (32 for the 100,000 items), but with one search to get right, not two with their ends. The test of a list that is **not rotated**: the smallest item is at place 0 and the formula is the identity (5 is found at place 5 after 31 looks). With repeated values this fails: `[2, 2, 2, 0, 2]` cannot tell by the last item which side the cut is on, which is why the problem says the numbers are different.

## Search in Bitonic Array!: a peak and two searches

[Search in Bitonic Array!](/practice/code/search-in-bitonic-array/): a **bitonic** list of different numbers rises to one top and then falls, like `[1, 3, 8, 12, 4, 2]`. Return the place of a target, or -1. A list that only rises, or only falls, is bitonic too.

### By hand

Where is 4 in `[1, 3, 8, 12, 4, 2]`? What is sorted, and where?

<details>
<summary>Answer</summary>

4 is at place **4**. The places 0 to 3 (1, 3, 8, 12) are sorted rising and the places 3 to 5 (12, 4, 2) are sorted falling; the top, 12, is the meeting place.

</details>

### Step 1: the slow way

Read from the left.

````carousel

```python
# Step 1, the slow way: Search in a Bitonic Array. A bitonic list of
# different numbers rises to one top and then falls: [1, 3, 8, 12, 4, 2].
# Where is the target (or -1)? It is not sorted from end to end, so read
# it from the left.
def find_scan(a, target):
    looks = 0
    for i in range(len(a)):
        looks += 1
        if a[i] == target:
            return i, looks
    return -1, looks


a = [1, 3, 8, 12, 4, 2]
for target in (4, 8, 5):
    place, looks = find_scan(a, target)
    print(f"{a} target {target}: place {place}, {looks} looks")

big = list(range(0, 100000, 2)) + list(range(99999, 0, -2))
place, looks = find_scan(big, 1)
print(f"100,000 items, target 1: place {place:,}, {looks:,} looks")
```

```text
[1, 3, 8, 12, 4, 2] target 4: place 4, 5 looks
[1, 3, 8, 12, 4, 2] target 8: place 2, 3 looks
[1, 3, 8, 12, 4, 2] target 5: place -1, 6 looks
100,000 items, target 1: place 99,999, 100,000 looks
```

<!-- slide -->

```javascript
// Step 1, the slow way: Search in a Bitonic Array. A bitonic list of
// different numbers rises to one top and then falls: [1, 3, 8, 12, 4, 2].
// Where is the target (or -1)? It is not sorted from end to end, so read
// it from the left.
function findScan(a, target) {
  let looks = 0;
  for (let i = 0; i < a.length; i++) {
    looks += 1;
    if (a[i] === target) return [i, looks];
  }
  return [-1, looks];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const a = [1, 3, 8, 12, 4, 2];
for (const target of [4, 8, 5]) {
  const [place, looks] = findScan(a, target);
  console.log(`${show(a)} target ${target}: place ${place}, `
    + `${looks} looks`);
}

const big = [];
for (let v = 0; v < 100000; v += 2) big.push(v);
for (let v = 99999; v > 0; v -= 2) big.push(v);
const [place, looks] = findScan(big, 1);
console.log(`100,000 items, target 1: place ${comma(place)}, `
  + `${comma(looks)} looks`);
```

```text
[1, 3, 8, 12, 4, 2] target 4: place 4, 5 looks
[1, 3, 8, 12, 4, 2] target 8: place 2, 3 looks
[1, 3, 8, 12, 4, 2] target 5: place -1, 6 looks
100,000 items, target 1: place 99,999, 100,000 looks
```

````

For 100,000 items with the target 1, which is in the falling half, it takes **100,000 looks**.

### Step 2: the top, then two searches

Find the top by the peak search of the last lecture: compare `a[mid]` with `a[mid + 1]`. Left of the top the list is sorted rising and right of it sorted falling, so search the rising part with the plain binary search and, if the target is not there, the falling part with the same search **turned round**: a middle item bigger than the target now means go **right**. One small program does both with a flag for the direction.

````carousel

```python
# Step 2, the finished version: three searches, each already known. First
# find the top by the peak search of the last lecture (compare a[mid] with
# a[mid + 1]). Left of the top the list is sorted rising, right of it
# sorted falling, so search the rising part with the plain binary search
# and, if it is not there, the falling part with the same search turned
# round (a bigger middle item now means go right). Checked against step 1.
def top_place(a):
    lo, hi = 0, len(a) - 1
    looks = 0
    while lo < hi:
        mid = (lo + hi) // 2
        looks += 1
        if a[mid] < a[mid + 1]:
            lo = mid + 1
        else:
            hi = mid
    return lo, looks


def halve(a, lo, hi, target, rising):
    looks = 0
    while lo <= hi:
        mid = (lo + hi) // 2
        looks += 1
        if a[mid] == target:
            return mid, looks
        if (a[mid] < target) == rising:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1, looks


def find_bitonic(a, target):
    top, looks = top_place(a)
    place, more = halve(a, 0, top, target, True)
    looks += more
    if place == -1:
        place, more = halve(a, top + 1, len(a) - 1, target, False)
        looks += more
    return place, looks


def find_scan(a, target):
    return a.index(target) if target in a else -1


a = [1, 3, 8, 12, 4, 2]
for target in (4, 8, 5):
    place, looks = find_bitonic(a, target)
    print(f"{a} target {target}: place {place}, {looks} looks")

big = list(range(0, 100000, 2)) + list(range(99999, 0, -2))
place, looks = find_bitonic(big, 1)
print(f"100,000 items, target 1: place {place:,}, {looks} looks")
place, looks = find_bitonic(big, 100)
print(f"100,000 items, target 100: place {place}, {looks} looks")

seed = 7
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    values = []
    while len(values) < 1 + seed % 9:
        seed = (seed * 75 + 74) % 65537
        if seed % 40 not in values:
            values.append(seed % 40)
    values.sort()
    top = values.pop()
    left, right = [], []
    for v in values:
        seed = (seed * 75 + 74) % 65537
        (left if seed % 2 else right).append(v)
    bitonic = left + [top] + right[::-1]
    for target in range(-1, 41):
        if find_bitonic(bitonic, target)[0] != find_scan(bitonic, target):
            wrong += 1
print(f"300 random bitonic lists, every target from -1 to 40, against "
      f"step 1: {wrong} wrong")
```

```text
[1, 3, 8, 12, 4, 2] target 4: place 4, 6 looks
[1, 3, 8, 12, 4, 2] target 8: place 2, 5 looks
[1, 3, 8, 12, 4, 2] target 5: place -1, 6 looks
100,000 items, target 1: place 99,999, 49 looks
100,000 items, target 100: place 50, 31 looks
300 random bitonic lists, every target from -1 to 40, against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: three searches, each already known. First
// find the top by the peak search of the last lecture (compare a[mid] with
// a[mid + 1]). Left of the top the list is sorted rising, right of it
// sorted falling, so search the rising part with the plain binary search
// and, if it is not there, the falling part with the same search turned
// round (a bigger middle item now means go right). Checked against step 1.
function topPlace(a) {
  let lo = 0;
  let hi = a.length - 1;
  let looks = 0;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    looks += 1;
    if (a[mid] < a[mid + 1]) lo = mid + 1;
    else hi = mid;
  }
  return [lo, looks];
}

function halve(a, from, to, target, rising) {
  let lo = from;
  let hi = to;
  let looks = 0;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    looks += 1;
    if (a[mid] === target) return [mid, looks];
    if ((a[mid] < target) === rising) lo = mid + 1;
    else hi = mid - 1;
  }
  return [-1, looks];
}

function findBitonic(a, target) {
  const [top, first] = topPlace(a);
  let [place, more] = halve(a, 0, top, target, true);
  let looks = first + more;
  if (place === -1) {
    [place, more] = halve(a, top + 1, a.length - 1, target, false);
    looks += more;
  }
  return [place, looks];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const a = [1, 3, 8, 12, 4, 2];
for (const target of [4, 8, 5]) {
  const [place, looks] = findBitonic(a, target);
  console.log(`${show(a)} target ${target}: place ${place}, `
    + `${looks} looks`);
}

const big = [];
for (let v = 0; v < 100000; v += 2) big.push(v);
for (let v = 99999; v > 0; v -= 2) big.push(v);
let [place, looks] = findBitonic(big, 1);
console.log(`100,000 items, target 1: place ${comma(place)}, `
  + `${looks} looks`);
[place, looks] = findBitonic(big, 100);
console.log(`100,000 items, target 100: place ${place}, ${looks} looks`);

let seed = 7;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const size = 1 + (seed % 9);
  const values = [];
  while (values.length < size) {
    seed = (seed * 75 + 74) % 65537;
    if (!values.includes(seed % 40)) values.push(seed % 40);
  }
  values.sort((x, y) => x - y);
  const top = values.pop();
  const left = [];
  const right = [];
  for (const v of values) {
    seed = (seed * 75 + 74) % 65537;
    if (seed % 2) left.push(v);
    else right.push(v);
  }
  const bitonic = left.concat([top], right.reverse());
  for (let target = -1; target <= 40; target++) {
    const got = findBitonic(bitonic, target)[0];
    if (got !== bitonic.indexOf(target)) wrong += 1;
  }
}
console.log("300 random bitonic lists, every target from -1 to 40, against "
  + `step 1: ${wrong} wrong`);
```

```text
[1, 3, 8, 12, 4, 2] target 4: place 4, 6 looks
[1, 3, 8, 12, 4, 2] target 8: place 2, 5 looks
[1, 3, 8, 12, 4, 2] target 5: place -1, 6 looks
100,000 items, target 1: place 99,999, 49 looks
100,000 items, target 100: place 50, 31 looks
300 random bitonic lists, every target from -1 to 40, against step 1: 0 wrong
```

````

For `[1, 3, 8, 12, 4, 2]` the target 4 is found in 6 looks and 5 is not found in 6 (the scan found 4 in 5, and 5 in 6: on a list of 6 there is nothing to win). For 100,000 items the target 1 takes 49 looks (16 for the top, 16 in the rising half, 17 in the falling half) and the target 100 takes 31. Checked against step 1 on 300 random bitonic lists and every target: **0 wrong**.

## Special Integer: the longest window under a limit

[Special Integer](/practice/code/special-integer/): a list of **positive** numbers and a limit B. Return the biggest K such that **no** window of K neighbours adds up to more than B, or 0 if even a single number is too big.

### By hand

For `[1, 2, 3, 4, 5]` and B = 10, which windows are too big for K = 3? What is K?

<details>
<summary>Answer</summary>

The windows of 3 add up to 6, 9 and **12**, and 12 is over 10, so K = 3 does not work. For K = 2 the windows add up to 3, 5, 7 and 9: none is over 10. For K = 1 the biggest is 5. So **K = 2**.

</details>

### Step 1: the slow way

Try K = 1, 2, 3, ... and stop at the first K that has a window over the limit. With prefix sums (lecture 11) the sum of any window is one subtraction, and the count of windows looked at is the cost.

````carousel

```python
# Step 1, the slow way: Special Integer. A list of positive numbers and a
# limit B. Find the biggest K such that NO window of K neighbours adds up
# to more than B (0 if even one item is too big). Try K = 1, 2, 3, ...
# with prefix sums (any window's sum in one step), and stop at the first
# K that has a window over the limit. Count the windows looked at.
def special_slow(nums, b):
    n = len(nums)
    prefix = [0]
    for x in nums:
        prefix.append(prefix[-1] + x)
    windows = 0
    best = 0
    for k in range(1, n + 1):
        too_big = False
        for start in range(n - k + 1):
            windows += 1
            if prefix[start + k] - prefix[start] > b:
                too_big = True
                break
        if too_big:
            break
        best = k
    return best, windows


for nums, b in (([1, 2, 3, 4, 5], 10), ([5, 6, 7], 4), ([1, 1, 1], 100)):
    best, windows = special_slow(nums, b)
    print(f"{nums}, B = {b}: K = {best}, {windows} windows")

# 20,000 ones and B = 12,345: K = 12,345. Counted, not run: every K up to
# 12,345 looks at all of its windows, and K = 12,346 stops at the first.
n, k = 20000, 12345
windows = sum(n - length + 1 for length in range(1, k + 1)) + 1
print(f"{n:,} ones, B = {k:,}: K = {k:,}, {windows:,} windows")
```

```text
[1, 2, 3, 4, 5], B = 10: K = 2, 12 windows
[5, 6, 7], B = 4: K = 0, 1 windows
[1, 1, 1], B = 100: K = 3, 6 windows
20,000 ones, B = 12,345: K = 12,345, 170,706,661 windows
```

<!-- slide -->

```javascript
// Step 1, the slow way: Special Integer. A list of positive numbers and a
// limit B. Find the biggest K such that NO window of K neighbours adds up
// to more than B (0 if even one item is too big). Try K = 1, 2, 3, ...
// with prefix sums (any window's sum in one step), and stop at the first
// K that has a window over the limit. Count the windows looked at.
function specialSlow(nums, b) {
  const n = nums.length;
  const prefix = [0];
  for (const x of nums) prefix.push(prefix[prefix.length - 1] + x);
  let windows = 0;
  let best = 0;
  for (let k = 1; k <= n; k++) {
    let tooBig = false;
    for (let start = 0; start <= n - k; start++) {
      windows += 1;
      if (prefix[start + k] - prefix[start] > b) {
        tooBig = true;
        break;
      }
    }
    if (tooBig) break;
    best = k;
  }
  return [best, windows];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const cases = [[[1, 2, 3, 4, 5], 10], [[5, 6, 7], 4], [[1, 1, 1], 100]];
for (const [nums, b] of cases) {
  const [best, windows] = specialSlow(nums, b);
  console.log(`${show(nums)}, B = ${b}: K = ${best}, ${windows} windows`);
}

// 20,000 ones and B = 12,345: K = 12,345. Counted, not run: every K up to
// 12,345 looks at all of its windows, and K = 12,346 stops at the first.
const n = 20000;
const k = 12345;
let windows = 1;
for (let length = 1; length <= k; length++) windows += n - length + 1;
console.log(`${comma(n)} ones, B = ${comma(k)}: K = ${comma(k)}, `
  + `${comma(windows)} windows`);
```

```text
[1, 2, 3, 4, 5], B = 10: K = 2, 12 windows
[5, 6, 7], B = 4: K = 0, 1 windows
[1, 1, 1], B = 100: K = 3, 6 windows
20,000 ones, B = 12,345: K = 12,345, 170,706,661 windows
```

````

For 20,000 ones and B = 12,345 the answer is 12,345, and every K up to it looks at all its windows: **170,706,661** windows, counted, not run.

### Step 2: does some window of K items go over?

All the numbers are **positive**, so a window of K + 1 numbers always adds up to more than the window of K numbers inside it: if some window of K is over the limit, so is a window of every longer length. So the question "does some window of K items add up to more than B?" answers **no, no, ..., no, yes, yes, ..., yes** as K grows from 1, and the answer to the problem is the length **just before the first yes**. The candidates are 1 to n, with n + 1 standing for "no length is too long", so that the answer is n then. Each question is one pass over the windows.

````carousel

```python
# Step 2, the finished version: all items are positive, so a longer
# window always adds up to more than a shorter one inside it. Ask of each
# length K: "does some window of K items add up to more than B?" The
# answers run no, no, ..., no, yes, yes, ..., yes for K = 1, 2, 3, ...
# and the answer to the problem is the length just before the first yes
# (K = n + 1 stands for "no length is too long", so the answer is n).
# Each question is one pass over the windows. Checked against step 1.
def too_big_window(prefix, n, k, b):
    looks = 0
    for start in range(n - k + 1):
        looks += 1
        if prefix[start + k] - prefix[start] > b:
            return True, looks
    return False, looks


def special_halving(nums, b):
    n = len(nums)
    prefix = [0]
    for x in nums:
        prefix.append(prefix[-1] + x)
    lo, hi = 1, n + 1
    tried = 0
    windows = 0
    while lo < hi:
        mid = (lo + hi) // 2
        yes, looks = too_big_window(prefix, n, mid, b)
        tried += 1
        windows += looks
        if yes:
            hi = mid
        else:
            lo = mid + 1
    return lo - 1, tried, windows


def special_slow(nums, b):
    best = 0
    for k in range(1, len(nums) + 1):
        if any(sum(nums[i:i + k]) > b for i in range(len(nums) - k + 1)):
            break
        best = k
    return best


for nums, b in (([1, 2, 3, 4, 5], 10), ([5, 6, 7], 4), ([1, 1, 1], 100)):
    best, tried, windows = special_halving(nums, b)
    print(f"{nums}, B = {b}: K = {best}, {tried} lengths tried, "
          f"{windows} windows")

big = [1] * 20000
best, tried, windows = special_halving(big, 12345)
print(f"20,000 ones, B = 12,345: K = {best:,}, {tried} lengths tried, "
      f"{windows:,} windows")

seed = 9
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    nums = []
    for _ in range(1 + seed % 10):
        seed = (seed * 75 + 74) % 65537
        nums.append(1 + seed % 9)
    for b in range(0, 41):
        if special_halving(nums, b)[0] != special_slow(nums, b):
            wrong += 1
print(f"300 random lists, every B from 0 to 40, against step 1: "
      f"{wrong} wrong")
```

```text
[1, 2, 3, 4, 5], B = 10: K = 2, 2 lengths tried, 7 windows
[5, 6, 7], B = 4: K = 0, 2 lengths tried, 2 windows
[1, 1, 1], B = 100: K = 3, 2 lengths tried, 3 windows
20,000 ones, B = 12,345: K = 12,345, 15 lengths tried, 42,353 windows
300 random lists, every B from 0 to 40, against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: all items are positive, so a longer
// window always adds up to more than a shorter one inside it. Ask of each
// length K: "does some window of K items add up to more than B?" The
// answers run no, no, ..., no, yes, yes, ..., yes for K = 1, 2, 3, ...
// and the answer to the problem is the length just before the first yes
// (K = n + 1 stands for "no length is too long", so the answer is n).
// Each question is one pass over the windows. Checked against step 1.
function tooBigWindow(prefix, n, k, b) {
  let looks = 0;
  for (let start = 0; start <= n - k; start++) {
    looks += 1;
    if (prefix[start + k] - prefix[start] > b) return [true, looks];
  }
  return [false, looks];
}

function specialHalving(nums, b) {
  const n = nums.length;
  const prefix = [0];
  for (const x of nums) prefix.push(prefix[prefix.length - 1] + x);
  let lo = 1;
  let hi = n + 1;
  let tried = 0;
  let windows = 0;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    const [yes, looks] = tooBigWindow(prefix, n, mid, b);
    tried += 1;
    windows += looks;
    if (yes) hi = mid;
    else lo = mid + 1;
  }
  return [lo - 1, tried, windows];
}

function specialSlow(nums, b) {
  let best = 0;
  for (let k = 1; k <= nums.length; k++) {
    let any = false;
    for (let i = 0; i + k <= nums.length; i++) {
      let sum = 0;
      for (let j = i; j < i + k; j++) sum += nums[j];
      if (sum > b) any = true;
    }
    if (any) break;
    best = k;
  }
  return best;
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const cases = [[[1, 2, 3, 4, 5], 10], [[5, 6, 7], 4], [[1, 1, 1], 100]];
for (const [nums, b] of cases) {
  const [best, tried, windows] = specialHalving(nums, b);
  console.log(`${show(nums)}, B = ${b}: K = ${best}, ${tried} lengths `
    + `tried, ${windows} windows`);
}

const big = new Array(20000).fill(1);
const [best, tried, windows] = specialHalving(big, 12345);
console.log(`20,000 ones, B = 12,345: K = ${comma(best)}, ${tried} lengths `
  + `tried, ${comma(windows)} windows`);

let seed = 9;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const nums = [];
  const size = 1 + (seed % 10);
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    nums.push(1 + (seed % 9));
  }
  for (let b = 0; b <= 40; b++) {
    if (specialHalving(nums, b)[0] !== specialSlow(nums, b)) wrong += 1;
  }
}
console.log("300 random lists, every B from 0 to 40, against step 1: "
  + `${wrong} wrong`);
```

```text
[1, 2, 3, 4, 5], B = 10: K = 2, 2 lengths tried, 7 windows
[5, 6, 7], B = 4: K = 0, 2 lengths tried, 2 windows
[1, 1, 1], B = 100: K = 3, 2 lengths tried, 3 windows
20,000 ones, B = 12,345: K = 12,345, 15 lengths tried, 42,353 windows
300 random lists, every B from 0 to 40, against step 1: 0 wrong
```

````

For the 20,000 ones it tries **15 lengths** and looks at 42,353 windows, where step 1 looked at 170,706,661. For `[5, 6, 7]` with B = 4 even K = 1 is too big, so the answer is 0 (after 2 lengths tried). Checked against step 1 on 300 random lists and every B from 0 to 40: **0 wrong**. The question has this shape **only because the numbers are positive**: with a negative number a longer window can add up to less, and the answers no longer turn once.

## Ath Magical Number: a count as the question

[Ath Magical Number](/practice/code/ath-magical-number/): a number is magical if B or C divides it. Return the A-th magical number (counting from 1), modulo 10⁹ + 7. A can be 10⁹.

### By hand

The magical numbers for B = 2 and C = 3 start 2, 3, 4, 6, 8, 9, 10, 12. What is the 5th?

<details>
<summary>Answer</summary>

**8**: the first five are 2, 3, 4, 6 and 8.

</details>

### Step 1: the slow way

Count up 1, 2, 3, ... and keep a tally of the magical numbers. The number of steps is the answer.

````carousel

```python
# Step 1, the slow way: Ath Magical Number. A number is magical if B or C
# divides it. Which is the A-th magical number (counting from 1)? Count
# up 1, 2, 3, ... and keep a tally. The number of steps is the answer.
def magical_slow(a, b, c):
    x = 0
    tally = 0
    while tally < a:
        x += 1
        if x % b == 0 or x % c == 0:
            tally += 1
    return x


# the magical numbers for B = 2, C = 3: 2, 3, 4, 6, 8, 9, 10, 12, ...
for a, b, c in ((5, 2, 3), (1, 2, 3), (4, 2, 2), (100000, 4, 6)):
    x = magical_slow(a, b, c)
    print(f"A = {a:,}, B = {b}, C = {c}: {x:,}, {x:,} steps")
```

```text
A = 5, B = 2, C = 3: 8, 8 steps
A = 1, B = 2, C = 3: 2, 2 steps
A = 4, B = 2, C = 2: 8, 8 steps
A = 100,000, B = 4, C = 6: 300,000, 300,000 steps
```

<!-- slide -->

```javascript
// Step 1, the slow way: Ath Magical Number. A number is magical if B or C
// divides it. Which is the A-th magical number (counting from 1)? Count
// up 1, 2, 3, ... and keep a tally. The number of steps is the answer.
function magicalSlow(a, b, c) {
  let x = 0;
  let tally = 0;
  while (tally < a) {
    x += 1;
    if (x % b === 0 || x % c === 0) tally += 1;
  }
  return x;
}

const comma = (n) => n.toLocaleString("en-US");
// the magical numbers for B = 2, C = 3: 2, 3, 4, 6, 8, 9, 10, 12, ...
for (const [a, b, c] of [[5, 2, 3], [1, 2, 3], [4, 2, 2], [100000, 4, 6]]) {
  const x = magicalSlow(a, b, c);
  console.log(`A = ${comma(a)}, B = ${b}, C = ${c}: ${comma(x)}, `
    + `${comma(x)} steps`);
}
```

```text
A = 5, B = 2, C = 3: 8, 8 steps
A = 1, B = 2, C = 3: 2, 2 steps
A = 4, B = 2, C = 2: 8, 8 steps
A = 100,000, B = 4, C = 6: 300,000, 300,000 steps
```

````

For A = 100,000 with B = 4 and C = 6 the answer is 300,000, so it takes **300,000** steps. For A = 10⁹ the answer can be 4 × 10¹³.

### Step 2: how many up to x?

How many magical numbers are there up to x? The multiples of B, plus the multiples of C, minus the numbers counted twice, which are the multiples of both, the multiples of `lcm(B, C)`: `x // B + x // C - x // lcm`. That count only grows with x, so "are there **at least A** magical numbers up to x?" answers no, ..., no, yes, ..., yes, and the first yes **is** the A-th magical number (the count reaches A exactly at a magical number). The candidates run from 1 to `A * min(B, C)`, the A-th multiple of the smaller number, which is always enough. The problem asks for the answer modulo 10⁹ + 7, taken after the search (the search itself needs the true value).

````carousel

```python
# Step 2, the finished version: how many magical numbers are there up to
# x? The multiples of B, plus the multiples of C, minus the numbers
# counted twice, the multiples of both (the multiples of lcm(B, C)):
# x // B + x // C - x // lcm. That count only grows with x, so "are there
# at least A magical numbers up to x?" answers no, ..., no, yes, ..., yes
# for x = 1, 2, 3, ..., and the first yes is the A-th magical number
# itself. The answer is at most A * min(B, C), the A-th multiple of the
# smaller one. The answer is asked modulo 10^9 + 7. Checked against step 1.
from math import gcd

MOD = 10**9 + 7


def magical_halving(a, b, c):
    lcm = b * c // gcd(b, c)
    lo, hi = 1, a * min(b, c)
    looks = 0
    while lo < hi:
        mid = (lo + hi) // 2
        looks += 1
        if mid // b + mid // c - mid // lcm >= a:
            hi = mid
        else:
            lo = mid + 1
    return lo, looks


def magical_slow(a, b, c):
    x = 0
    tally = 0
    while tally < a:
        x += 1
        if x % b == 0 or x % c == 0:
            tally += 1
    return x


for a, b, c in ((5, 2, 3), (1, 2, 3), (4, 2, 2), (100000, 4, 6)):
    x, looks = magical_halving(a, b, c)
    print(f"A = {a:,}, B = {b}, C = {c}: {x:,}, {looks} looks")

x, looks = magical_halving(10**9, 40000, 39999)
print(f"A = 1,000,000,000, B = 40,000, C = 39,999: {x:,}, {looks} looks")
print(f"  modulo 10^9 + 7: {x % MOD:,}; counting up would take {x:,} steps")

seed = 11
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    a = 1 + seed % 60
    seed = (seed * 75 + 74) % 65537
    b = 1 + seed % 12
    seed = (seed * 75 + 74) % 65537
    c = 1 + seed % 12
    if magical_halving(a, b, c)[0] != magical_slow(a, b, c):
        wrong += 1
print(f"300 random (A, B, C) against step 1: {wrong} wrong")
```

```text
A = 5, B = 2, C = 3: 8, 3 looks
A = 1, B = 2, C = 3: 2, 1 looks
A = 4, B = 2, C = 2: 8, 3 looks
A = 100,000, B = 4, C = 6: 300,000, 18 looks
A = 1,000,000,000, B = 40,000, C = 39,999: 20,000,000,000,000, 45 looks
  modulo 10^9 + 7: 999,860,007; counting up would take 20,000,000,000,000 steps
300 random (A, B, C) against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: how many magical numbers are there up to
// x? The multiples of B, plus the multiples of C, minus the numbers
// counted twice, the multiples of both (the multiples of lcm(B, C)):
// x // B + x // C - x // lcm. That count only grows with x, so "are there
// at least A magical numbers up to x?" answers no, ..., no, yes, ..., yes
// for x = 1, 2, 3, ..., and the first yes is the A-th magical number
// itself. The answer is at most A * min(B, C), the A-th multiple of the
// smaller one. The answer is asked modulo 10^9 + 7. Checked against step 1.
const MOD = 1000000007;

function gcd(p, q) {
  return q === 0 ? p : gcd(q, p % q);
}

function magicalHalving(a, b, c) {
  const lcm = (b * c) / gcd(b, c);
  let lo = 1;
  let hi = a * Math.min(b, c);
  let looks = 0;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    looks += 1;
    const count = Math.floor(mid / b) + Math.floor(mid / c)
      - Math.floor(mid / lcm);
    if (count >= a) hi = mid;
    else lo = mid + 1;
  }
  return [lo, looks];
}

function magicalSlow(a, b, c) {
  let x = 0;
  let tally = 0;
  while (tally < a) {
    x += 1;
    if (x % b === 0 || x % c === 0) tally += 1;
  }
  return x;
}

const comma = (n) => n.toLocaleString("en-US");
for (const [a, b, c] of [[5, 2, 3], [1, 2, 3], [4, 2, 2], [100000, 4, 6]]) {
  const [x, looks] = magicalHalving(a, b, c);
  console.log(`A = ${comma(a)}, B = ${b}, C = ${c}: ${comma(x)}, `
    + `${looks} looks`);
}

const [x, looks] = magicalHalving(10 ** 9, 40000, 39999);
console.log(`A = 1,000,000,000, B = 40,000, C = 39,999: ${comma(x)}, `
  + `${looks} looks`);
console.log(`  modulo 10^9 + 7: ${comma(x % MOD)}; counting up would take `
  + `${comma(x)} steps`);

let seed = 11;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const a = 1 + (seed % 60);
  seed = (seed * 75 + 74) % 65537;
  const b = 1 + (seed % 12);
  seed = (seed * 75 + 74) % 65537;
  const c = 1 + (seed % 12);
  if (magicalHalving(a, b, c)[0] !== magicalSlow(a, b, c)) wrong += 1;
}
console.log(`300 random (A, B, C) against step 1: ${wrong} wrong`);
```

```text
A = 5, B = 2, C = 3: 8, 3 looks
A = 1, B = 2, C = 3: 2, 1 looks
A = 4, B = 2, C = 2: 8, 3 looks
A = 100,000, B = 4, C = 6: 300,000, 18 looks
A = 1,000,000,000, B = 40,000, C = 39,999: 20,000,000,000,000, 45 looks
  modulo 10^9 + 7: 999,860,007; counting up would take 20,000,000,000,000 steps
300 random (A, B, C) against step 1: 0 wrong
```

````

For A = 5, B = 2, C = 3 the answer 8 takes 3 looks. For A = 10⁹, B = 40,000 and C = 39,999 the answer is **20,000,000,000,000**, found in **45 looks**, and it is 999,860,007 modulo 10⁹ + 7; counting up would take 20 trillion steps. Checked against step 1 on 300 random (A, B, C), with B = C and B = 1 among them: **0 wrong**. When B = C the `lcm` is B and the count is `x // B`, which the formula handles without a special case.

## KthPrice: search the values, not the places

[KthPrice](/practice/code/kthprice/): find the K-th smallest price of a list **without changing it**. The prices are whole numbers up to 10⁹, and can repeat.

### By hand

What is the 3rd smallest price in `[7, 10, 4, 3, 20, 15]`?

<details>
<summary>Answer</summary>

Sorted it is 3, 4, 7, 10, 15, 20, so the 3rd smallest is **7**.

</details>

### Step 1: the obvious way

Sort a **copy** and read place K − 1. It is about n × log2(n) comparisons and a second list of n items.

````carousel

```python
# Step 1, the obvious way: KthPrice. Find the K-th smallest price in a
# list that must not be changed. Sort a copy and read place K - 1. That
# is about n * log2(n) comparisons and a second list of n items.
from math import log2


def kth_sorted(prices, k):
    return sorted(prices)[k - 1]


print(kth_sorted([7, 10, 4, 3, 20, 15], 3))

seed = 12345
prices = []
for _ in range(50000):
    seed = seed * 48271 % 2147483647
    prices.append(seed % 10**9)
n = len(prices)
print(f"{n:,} prices below 10^9, K = 25,000: {kth_sorted(prices, 25000):,}")
print(f"about {round(n * log2(n)):,} comparisons and {n:,} extra places")
```

```text
7
50,000 prices below 10^9, K = 25,000: 464,159,962
about 780,482 comparisons and 50,000 extra places
```

<!-- slide -->

```javascript
// Step 1, the obvious way: KthPrice. Find the K-th smallest price in a
// list that must not be changed. Sort a copy and read place K - 1. That
// is about n * log2(n) comparisons and a second list of n items.
function kthSorted(prices, k) {
  return [...prices].sort((x, y) => x - y)[k - 1];
}

const comma = (n) => n.toLocaleString("en-US");
console.log(kthSorted([7, 10, 4, 3, 20, 15], 3));

let seed = 12345;
const prices = [];
for (let i = 0; i < 50000; i++) {
  seed = (seed * 48271) % 2147483647;
  prices.push(seed % 10 ** 9);
}
const n = prices.length;
console.log(`${comma(n)} prices below 10^9, K = 25,000: `
  + `${comma(kthSorted(prices, 25000))}`);
console.log(`about ${comma(Math.round(n * Math.log2(n)))} comparisons and `
  + `${comma(n)} extra places`);
```

```text
7
50,000 prices below 10^9, K = 25,000: 464,159,962
about 780,482 comparisons and 50,000 extra places
```

````

For 50,000 prices that is about 780,482 comparisons and 50,000 extra places.

### Step 2: search the values

Ask of each candidate value x: "are there **at least K** prices that are at most x?" As x grows the count only grows, so the answers run no, ..., no, yes, ..., yes, and the first yes is the K-th smallest price. (The smallest x with K prices at most x **is** a price, or the count could not have just reached K, and with repeated prices it is the right one too.) The candidates run from the smallest price to the biggest, and each question is one pass over the prices, never changing or copying them.

````carousel

```python
# Step 2, the finished version: search the VALUES, not the places. How
# many prices are at most x? That count only grows with x, so "are at
# least K prices at most x?" answers no, ..., no, yes, ..., yes, and the
# first yes is the K-th smallest price (the smallest x with K prices at
# most x is itself a price, or the count could not have just reached K).
# Candidates run from the smallest price to the biggest. Each question is
# one pass over the list, which is never changed or copied: n * log2(range)
# looks and no extra memory. Checked against step 1.
def kth_price(prices, k):
    lo, hi = min(prices), max(prices)
    passes = 0
    while lo < hi:
        mid = (lo + hi) // 2
        passes += 1
        count = 0
        for p in prices:
            if p <= mid:
                count += 1
        if count >= k:
            hi = mid
        else:
            lo = mid + 1
    return lo, passes


prices = [7, 10, 4, 3, 20, 15]
for k in (1, 3, 6):
    price, passes = kth_price(prices, k)
    print(f"{prices}, K = {k}: {price}, {passes} passes")

seed = 12345
big = []
for _ in range(50000):
    seed = seed * 48271 % 2147483647
    big.append(seed % 10**9)
price, passes = kth_price(big, 25000)
print(f"{len(big):,} prices below 10^9, K = 25,000: {price:,}, "
      f"{passes} passes")
print(f"{passes} passes of {len(big):,} = {passes * len(big):,} looks "
      f"and no extra memory")

seed = 3
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    values = []
    for _ in range(1 + seed % 10):
        seed = (seed * 75 + 74) % 65537
        values.append(seed % 12 - 3)
    for k in range(1, len(values) + 1):
        if kth_price(values, k)[0] != sorted(values)[k - 1]:
            wrong += 1
print(f"300 random lists with repeats and negatives, every K, against "
      f"step 1: {wrong} wrong")
```

```text
[7, 10, 4, 3, 20, 15], K = 1: 3, 5 passes
[7, 10, 4, 3, 20, 15], K = 3: 7, 4 passes
[7, 10, 4, 3, 20, 15], K = 6: 20, 4 passes
50,000 prices below 10^9, K = 25,000: 464,159,962, 30 passes
30 passes of 50,000 = 1,500,000 looks and no extra memory
300 random lists with repeats and negatives, every K, against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: search the VALUES, not the places. How
// many prices are at most x? That count only grows with x, so "are at
// least K prices at most x?" answers no, ..., no, yes, ..., yes, and the
// first yes is the K-th smallest price (the smallest x with K prices at
// most x is itself a price, or the count could not have just reached K).
// Candidates run from the smallest price to the biggest. Each question is
// one pass over the list, which is never changed or copied: n * log2(range)
// looks and no extra memory. Checked against step 1.
function kthPrice(prices, k) {
  let lo = Infinity;
  let hi = -Infinity;
  for (const p of prices) {
    if (p < lo) lo = p;
    if (p > hi) hi = p;
  }
  let passes = 0;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    passes += 1;
    let count = 0;
    for (const p of prices) {
      if (p <= mid) count += 1;
    }
    if (count >= k) hi = mid;
    else lo = mid + 1;
  }
  return [lo, passes];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const small = [7, 10, 4, 3, 20, 15];
for (const k of [1, 3, 6]) {
  const [price, passes] = kthPrice(small, k);
  console.log(`${show(small)}, K = ${k}: ${price}, ${passes} passes`);
}

let seed = 12345;
const big = [];
for (let i = 0; i < 50000; i++) {
  seed = (seed * 48271) % 2147483647;
  big.push(seed % 10 ** 9);
}
const [price, passes] = kthPrice(big, 25000);
console.log(`${comma(big.length)} prices below 10^9, K = 25,000: `
  + `${comma(price)}, ${passes} passes`);
console.log(`${passes} passes of ${comma(big.length)} = `
  + `${comma(passes * big.length)} looks and no extra memory`);

seed = 3;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const values = [];
  const size = 1 + (seed % 10);
  for (let i = 0; i < size; i++) {
    seed = (seed * 75 + 74) % 65537;
    values.push((seed % 12) - 3);
  }
  const ordered = [...values].sort((x, y) => x - y);
  for (let k = 1; k <= values.length; k++) {
    if (kthPrice(values, k)[0] !== ordered[k - 1]) wrong += 1;
  }
}
console.log("300 random lists with repeats and negatives, every K, against "
  + `step 1: ${wrong} wrong`);
```

```text
[7, 10, 4, 3, 20, 15], K = 1: 3, 5 passes
[7, 10, 4, 3, 20, 15], K = 3: 7, 4 passes
[7, 10, 4, 3, 20, 15], K = 6: 20, 4 passes
50,000 prices below 10^9, K = 25,000: 464,159,962, 30 passes
30 passes of 50,000 = 1,500,000 looks and no extra memory
300 random lists with repeats and negatives, every K, against step 1: 0 wrong
```

````

For `[7, 10, 4, 3, 20, 15]` the 3rd smallest is 7, found in 4 passes. For the 50,000 prices below 10⁹ it takes **30 passes** (log2 of the range) of 50,000 looks: **1,500,000 looks**, **more** than the sort's 780,482 comparisons, with **no extra memory**. The point is not the speed here: it is that the list is never copied or changed, and that the same search, with a faster way to count, is the next problem. Checked against step 1 on 300 random lists with repeats and negative values, and every K: **0 wrong**.

## Matrix Median: the same search, a faster count

[Matrix Median](/practice/code/matrix-median/): every row of an n by m matrix is sorted in increasing order (the columns are **not**), and n × m is odd. Return the median, the middle number of all of them sorted: the ((n × m + 1) / 2)-th smallest.

### By hand

What is the median of `[[1, 3, 5], [2, 6, 9], [3, 6, 9]]`?

<details>
<summary>Answer</summary>

The 9 numbers sorted are 1, 2, 3, 3, 5, 6, 6, 9, 9, and the 5th is **5**.

</details>

### Step 1: the obvious way

Copy every number into one list and sort it.

````carousel

```python
# Step 1, the obvious way: Matrix Median. Every row of an n by m matrix is
# sorted (the columns are not), and n * m is odd. The median is the middle
# of all the numbers sorted: the ((n * m + 1) / 2)-th smallest. Copy every
# number into one list and sort it: n * m * log2(n * m) comparisons and
# n * m extra places.
from math import log2


def median_sort(rows):
    flat = sorted(x for row in rows for x in row)
    return flat[len(flat) // 2]


grid = [[1, 3, 5], [2, 6, 9], [3, 6, 9]]
print(f"{grid}: {median_sort(grid)}")


def make_matrix(n, m, seed):
    rows = []
    for _ in range(n):
        row = []
        for _ in range(m):
            seed = seed * 48271 % 2147483647
            row.append(seed % 10**6)
        rows.append(sorted(row))
    return rows


big = make_matrix(101, 201, 12345)
cells = 101 * 201
print(f"101 by 201 ({cells:,} numbers): median {median_sort(big):,}")
print(f"about {round(cells * log2(cells)):,} comparisons and "
      f"{cells:,} extra places")
```

```text
[[1, 3, 5], [2, 6, 9], [3, 6, 9]]: 5
101 by 201 (20,301 numbers): median 496,152
about 290,492 comparisons and 20,301 extra places
```

<!-- slide -->

```javascript
// Step 1, the obvious way: Matrix Median. Every row of an n by m matrix is
// sorted (the columns are not), and n * m is odd. The median is the middle
// of all the numbers sorted: the ((n * m + 1) / 2)-th smallest. Copy every
// number into one list and sort it: n * m * log2(n * m) comparisons and
// n * m extra places.
function medianSort(rows) {
  const flat = rows.flat().sort((x, y) => x - y);
  return flat[Math.floor(flat.length / 2)];
}

function makeMatrix(n, m, start) {
  let seed = start;
  const rows = [];
  for (let r = 0; r < n; r++) {
    const row = [];
    for (let c = 0; c < m; c++) {
      seed = (seed * 48271) % 2147483647;
      row.push(seed % 10 ** 6);
    }
    rows.push(row.sort((x, y) => x - y));
  }
  return rows;
}

const comma = (n) => n.toLocaleString("en-US");
const grid = [[1, 3, 5], [2, 6, 9], [3, 6, 9]];
console.log(`[${grid.map((r) => "[" + r.join(", ") + "]").join(", ")}]: `
  + `${medianSort(grid)}`);

const big = makeMatrix(101, 201, 12345);
const cells = 101 * 201;
console.log(`101 by 201 (${comma(cells)} numbers): median `
  + `${comma(medianSort(big))}`);
console.log(`about ${comma(Math.round(cells * Math.log2(cells)))} `
  + `comparisons and ${comma(cells)} extra places`);
```

```text
[[1, 3, 5], [2, 6, 9], [3, 6, 9]]: 5
101 by 201 (20,301 numbers): median 496,152
about 290,492 comparisons and 20,301 extra places
```

````

For a matrix of 101 rows by 201 columns (20,301 numbers) that is about **290,492 comparisons** and 20,301 extra places.

### Step 2: search the values, and count with the rows

The median is the K-th smallest number with K = (n × m + 1) / 2, so search the **values** as KthPrice did. What changes is the question "how many numbers are at most x?". Every row is sorted, so in each row the count is **the first place bigger than x**, a halving of the last lecture, and the row is never read in full: n × log2(m) looks instead of n × m. The candidates run from the smallest first number of a row to the biggest last number.

````carousel

```python
# Step 2, the finished version: the median is the K-th smallest number,
# K = (n * m + 1) / 2, so search the VALUES as KthPrice did. What changes
# is the question "how many numbers are at most x?": every row is sorted,
# so in each row it is the first place bigger than x (a halving of the
# last lecture), and the row is never read in full: n * log2(m) looks
# instead of n * m. Candidates run from the smallest first number of a row
# to the biggest last number. Checked against step 1.
def count_at_most(rows, x):
    total = 0
    looks = 0
    for row in rows:
        lo, hi = 0, len(row)
        while lo < hi:
            mid = (lo + hi) // 2
            looks += 1
            if row[mid] > x:
                hi = mid
            else:
                lo = mid + 1
        total += lo
    return total, looks


def matrix_median(rows):
    want = (len(rows) * len(rows[0]) + 1) // 2
    lo = min(row[0] for row in rows)
    hi = max(row[-1] for row in rows)
    passes = 0
    looks = 0
    while lo < hi:
        mid = (lo + hi) // 2
        passes += 1
        count, more = count_at_most(rows, mid)
        looks += more
        if count >= want:
            hi = mid
        else:
            lo = mid + 1
    return lo, passes, looks


def median_sort(rows):
    flat = sorted(x for row in rows for x in row)
    return flat[len(flat) // 2]


def make_matrix(n, m, seed):
    rows = []
    for _ in range(n):
        row = []
        for _ in range(m):
            seed = seed * 48271 % 2147483647
            row.append(seed % 10**6)
        rows.append(sorted(row))
    return rows


grid = [[1, 3, 5], [2, 6, 9], [3, 6, 9]]
median, passes, looks = matrix_median(grid)
print(f"{grid}: {median}, {passes} passes, {looks} looks")

big = make_matrix(101, 201, 12345)
median, passes, looks = matrix_median(big)
print(f"101 by 201 (20,301 numbers): median {median:,}, {passes} passes, "
      f"{looks:,} looks, no extra memory")

seed = 5
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    n, m = 1 + 2 * (seed % 3), 1 + 2 * (seed // 3 % 3)
    rows = []
    for _ in range(n):
        row = []
        for _ in range(m):
            seed = (seed * 75 + 74) % 65537
            row.append(seed % 21)
        rows.append(sorted(row))
    if matrix_median(rows)[0] != median_sort(rows):
        wrong += 1
print(f"300 random matrices with repeats against step 1: {wrong} wrong")
```

```text
[[1, 3, 5], [2, 6, 9], [3, 6, 9]]: 5, 3 passes, 18 looks
101 by 201 (20,301 numbers): median 496,152, 20 passes, 15,520 looks, no extra memory
300 random matrices with repeats against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: the median is the K-th smallest number,
// K = (n * m + 1) / 2, so search the VALUES as KthPrice did. What changes
// is the question "how many numbers are at most x?": every row is sorted,
// so in each row it is the first place bigger than x (a halving of the
// last lecture), and the row is never read in full: n * log2(m) looks
// instead of n * m. Candidates run from the smallest first number of a row
// to the biggest last number. Checked against step 1.
function countAtMost(rows, x) {
  let total = 0;
  let looks = 0;
  for (const row of rows) {
    let lo = 0;
    let hi = row.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      looks += 1;
      if (row[mid] > x) hi = mid;
      else lo = mid + 1;
    }
    total += lo;
  }
  return [total, looks];
}

function matrixMedian(rows) {
  const want = Math.floor((rows.length * rows[0].length + 1) / 2);
  let lo = Math.min(...rows.map((row) => row[0]));
  let hi = Math.max(...rows.map((row) => row[row.length - 1]));
  let passes = 0;
  let looks = 0;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    passes += 1;
    const [count, more] = countAtMost(rows, mid);
    looks += more;
    if (count >= want) hi = mid;
    else lo = mid + 1;
  }
  return [lo, passes, looks];
}

function medianSort(rows) {
  const flat = rows.flat().sort((x, y) => x - y);
  return flat[Math.floor(flat.length / 2)];
}

function makeMatrix(n, m, start) {
  let seed = start;
  const rows = [];
  for (let r = 0; r < n; r++) {
    const row = [];
    for (let c = 0; c < m; c++) {
      seed = (seed * 48271) % 2147483647;
      row.push(seed % 10 ** 6);
    }
    rows.push(row.sort((x, y) => x - y));
  }
  return rows;
}

const comma = (n) => n.toLocaleString("en-US");
const grid = [[1, 3, 5], [2, 6, 9], [3, 6, 9]];
let [median, passes, looks] = matrixMedian(grid);
console.log(`[${grid.map((r) => "[" + r.join(", ") + "]").join(", ")}]: `
  + `${median}, ${passes} passes, ${looks} looks`);

const big = makeMatrix(101, 201, 12345);
[median, passes, looks] = matrixMedian(big);
console.log(`101 by 201 (20,301 numbers): median ${comma(median)}, `
  + `${passes} passes, ${comma(looks)} looks, no extra memory`);

let seed = 5;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const n = 1 + 2 * (seed % 3);
  const m = 1 + 2 * (Math.floor(seed / 3) % 3);
  const rows = [];
  for (let r = 0; r < n; r++) {
    const row = [];
    for (let c = 0; c < m; c++) {
      seed = (seed * 75 + 74) % 65537;
      row.push(seed % 21);
    }
    rows.push(row.sort((x, y) => x - y));
  }
  if (matrixMedian(rows)[0] !== medianSort(rows)) wrong += 1;
}
console.log("300 random matrices with repeats against step 1: "
  + `${wrong} wrong`);
```

```text
[[1, 3, 5], [2, 6, 9], [3, 6, 9]]: 5, 3 passes, 18 looks
101 by 201 (20,301 numbers): median 496,152, 20 passes, 15,520 looks, no extra memory
300 random matrices with repeats against step 1: 0 wrong
```

````

For the 101 by 201 matrix it takes 20 passes and **15,520 looks**, against 290,492 comparisons for the sort, with no extra memory; the median is 496,152 in both. For the 3 by 3 matrix of the by-hand step it takes 3 passes and 18 looks. Checked against step 1 on 300 random matrices with repeated values: **0 wrong**. The columns are not sorted and the search does not use them: only that each row is.

## The day's problems

- **Square Root of Integer**: the candidates 0 to n and the question "is x × x bigger than n?"; on the site already. [Solve it](/practice/code/integer-square-root/).
- **Rotated Sorted Array Search**: the smallest item by "is it at most the last item?", then the sorted list read from there; on the site already, with [Find Minimum in Rotated Sorted Array](/practice/code/find-minimum-in-rotated-sorted-array/) as its first step. [Solve it](/practice/code/search-in-rotated-sorted-array/).
- **Special Integer**: the longest window under a limit, a question about each length; new today. [Solve it](/practice/code/special-integer/).
- **Ath Magical Number**: a count by inclusion and exclusion as the question; new today. [Solve it](/practice/code/ath-magical-number/).
- **KthPrice**: the values searched, with a pass over the list as the count; new today. [Solve it](/practice/code/kthprice/).
- **Matrix Median**: the same search with a halving in each row as the count; new today. [Solve it](/practice/code/matrix-median/).
- **Search in Bitonic Array!**: a peak, then two searches; new today. [Solve it](/practice/code/search-in-bitonic-array/).

## Which tool?

| The problem says | Use | Cost |
|---|---|---|
| the answer is a number, and "is x big enough?" turns once | halve over the candidates: first yes | log2(range) questions |
| a square root, a cube root, "the biggest x with f(x) ≤ n" | the first x with f(x) > n, minus one | log2(n) |
| the A-th number with a divisibility property | the count `x // B + x // C - x // lcm` as the question | log2(answer) |
| the longest or shortest stretch under a limit, positive numbers | the question "does some stretch of K break the limit?" | n × log2(n) |
| the K-th smallest of an unsorted list that must not change | search the values, count with a pass | n × log2(range) |
| the median or K-th smallest of a matrix with sorted rows | search the values, count with a halving per row | n × log2(m) × log2(range) |
| a rotated sorted list of different numbers | "is it at most the last item?" for the rotation point | log2(n) |
| a list that rises and then falls | the peak, then a plain search of each side | 3 × log2(n) |

## A recipe

1. **Write the slow way and count its steps:** counting up, every length, every number.
2. **Say what the answer is:** a place (halve over places) or a number (halve over candidates).
3. **Find the yes/no question** whose answers run no, ..., no, yes, ..., yes as the candidate grows. Ask it so that the answer you want is **the first yes** (or the one just before it), not the last.
4. **Write the count or the test** for one candidate, and check that it only moves one way (the numbers positive, a count that never falls).
5. **Choose the ends:** the smallest and the biggest candidate, with the biggest known to be a yes.
6. **Check the fast version against the slow one** on many small random inputs.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| Which end of the turn | ask so that the answers run no, then yes, and take the first yes | asking "is it small enough?" and looping for the last yes: it is the usual off-by-one |
| The upper end of the candidates | a candidate that is surely a yes (n + 1 for a root, `A * min(B, C)` for the magical number) | an upper end that may be a no: the loop can end on it and return a wrong answer |
| Square root in a language with fixed-size integers | `mid * mid` can overflow: compare `mid` with `n // mid`, or use a bigger type | `mid * mid > n` with a 32-bit `mid` |
| Counting the multiples of B or C | `x // B + x // C - x // lcm` | adding the two counts without subtracting the numbers counted twice |
| The modulus | the true A-th number is searched, and only the answer is taken modulo 10⁹ + 7 | a modulus inside the search: the question stops turning once |
| Special Integer | positive numbers, the question per length | the same question with negative numbers: a longer window can be smaller |
| KthPrice and the median | the first x with count ≥ K, which is a value of the list | the first x with count > K, which is one value too late |
| A rotated list | compare with the **last** item | comparing with `a[0]`: it fails on a list that is not rotated |
| A rotated list with repeats | not this search: `[2, 2, 2, 0, 2]` hides the cut | repeated values in a rotated list read by the last item |
| A bitonic list, the falling side | the same search with the comparison turned round | the rising search on the falling side |

## Cheat sheet

| When you see | Think |
|---|---|
| "the biggest x such that ..." or "the smallest x such that ...", with a test that gets harder as x grows | binary search on the answer |
| "square root, rounded down" | first x with x × x > n, minus one |
| "the A-th number divisible by B or C" | the count `x // B + x // C - x // lcm` ≥ A |
| "the longest window under a limit", positive numbers | the question per length: does some window break the limit? |
| "the K-th smallest, do not change the list" | search the values, count with a pass |
| "the median of a matrix with sorted rows" | search the values, count with a halving per row |
| "a sorted list, rotated" | "is it at most the last item?" |
| "rises and then falls" | the peak, then two searches |

```mermaid
flowchart TD
  Q["A search problem"] --> A{"Is the answer a<br>place or a number?"}
  A -->|"a place"| P["Halve over the places<br>(lecture 45)"]
  A -->|"a number"| N["Halve over the candidates"]
  N --> T{"Does 'is x big enough?'<br>turn once?"}
  T -->|"yes"| F["The first yes<br>(or the one before it)"]
  T -->|"no"| X["Another method"]
  F --> C["A test or a count for one candidate"]
```

## Real-world examples

- **Capacity and limits.** "What is the biggest load, or the smallest number of servers, that keeps the response time under a limit?" is a search on the answer when more load never makes the system faster: try a load, measure or simulate, and halve. A load test that doubles the load until it fails, then halves between the last two, is this search.
- **Finding a threshold.** The smallest setting at which a test starts to pass, or a program starts to run out of memory, is the first yes of "does it fail at x?", and each question is an experiment. Searching a range of 1,000 settings takes at most 10 experiments.
- **Rotated and shifted data.** A log that is kept in a ring buffer, or a sorted file that was written starting in the middle, is a rotated sorted list: find where it starts, then search it.
- **Percentiles.** The median or a percentile of data too big to sort in memory is found by counting how many values are at most x in a pass over the data, which is KthPrice, and searching the value.
- **Rounding down a root.** Integer square roots are used where floating-point numbers are not exact: sizes of hash tables, the number of checks in a prime test, and the bounds of a block in a grid.

## Practice

### 1. By hand

Run the search on the answer for the square root of 30, with the candidates 0 to 31. Which candidates does it try, and what is the answer?

<details>
<summary>Answer</summary>

`lo = 0`, `hi = 31`: try 15 (225 > 30: yes, `hi = 15`), then 7 (49 > 30: yes, `hi = 7`), then 3 (9 ≤ 30: no, `lo = 4`), then 5 (25 ≤ 30: no, `lo = 6`), then 6 (36 > 30: yes, `hi = 6`). `lo = hi = 6` is the first yes, so the square root is **5**, after 5 looks.

</details>

### 2. The count

How many numbers up to 30 are divisible by 4 or 6? Use the formula.

<details>
<summary>Answer</summary>

The `lcm` of 4 and 6 is 12. `30 // 4 + 30 // 6 - 30 // 12 = 7 + 5 - 2 = ` **10**: the multiples of 4 are 4, 8, ..., 28 (7), of 6 are 6, 12, ..., 30 (5), and 12 and 24 are in both.

</details>

### 3. Which question?

Special Integer asks for the biggest K with no window over B. Why is "is every window of K items at most B?" a worse question for the loop than "does some window of K items go over B?"

<details>
<summary>Answer</summary>

Both turn once, but the first answers yes, yes, ..., no, no, and the answer is the **last** yes: the loop has to be written the other way round (`lo = mid` and a rounded-up middle), which is where the off-by-one slips are. The second answers no, no, ..., yes, yes, and the answer is the length before the first yes, with the loop you already know.

</details>

### 4. A rotated list

For `[3, 4, 5, 6, 7, 8, 1, 2]` which items answer yes to "is it at most the last item?", and where is the first yes?

<details>
<summary>Answer</summary>

The last item is 2, so only 1 and 2 answer yes: the answers are no (six times), then yes, yes. The first yes is place **6**, the smallest item, 1.

</details>

### 5. KthPrice by hand

For `[7, 10, 4, 3, 20, 15]` and K = 5, which candidates does the search try, from 3 to 20?

<details>
<summary>Answer</summary>

`lo = 3`, `hi = 20`: try 11 (4 prices are at most 11, fewer than 5: no, `lo = 12`), then 16 (5 prices are at most 16: yes, `hi = 16`), then 14 (4: no, `lo = 15`), then 15 (5: yes, `hi = 15`). The 5th smallest is **15**, after 4 passes.

</details>

### 6. The matrix median

For the median of `[[1, 3, 5], [2, 6, 9], [3, 6, 9]]` the search asks how many numbers are at most 4. What does it count in each row, and what does it do next?

<details>
<summary>Answer</summary>

In each row the count is the first place bigger than 4: row 0 (1, 3, 5): 2; row 1 (2, 6, 9): 1; row 2 (3, 6, 9): 1. Total **4**, fewer than the 5 wanted (the median is the 5th smallest), so the answer is bigger than 4: `lo = 5`.

</details>

### 7. A bitonic list

In `[1, 3, 8, 12, 4, 2]` the target 2 is not in the rising part. What does the search do, and why does the comparison change?

<details>
<summary>Answer</summary>

After the rising part `[1, 3, 8, 12]` fails, it searches `[4, 2]` as a **falling** list: a middle item bigger than the target means the target is to the **right**, because the items get smaller to the right. It finds 2 at place 5.

</details>

### 8. Find the bug

A square root searches the candidates 0 to n with `lo = 0`, `hi = n`, `while lo < hi`, `hi = mid` when `mid * mid > n`, and returns `lo - 1`. What does it return for n = 1?

<details>
<summary>Answer</summary>

`lo = 0`, `hi = 1`: `mid = 0`, `0 > 1` is false, so `lo = 1`; the loop ends with `lo = hi = 1`, and it returns **0**. The right answer is 1. With `hi = n` the last candidate, n, may be a **no** (1 × 1 is not bigger than 1), and the search cannot return it. The start `hi = n + 1` is always a yes.

</details>

## Project: a binary search lab

1. Write the integer square root and check it for every n up to 100,000 against `isqrt` of the standard library; count the largest number of looks.
2. Write the cube root rounded down, and the integer n-th root for any n, with the same loop.
3. Write Ath Magical Number for three numbers B, C and D (the count has seven terms by inclusion and exclusion) and check it against counting up for small inputs.
4. Write Special Integer for a list that can contain **zero** (the windows of a longer length are never smaller) and say what breaks if a number is negative.
5. Write KthPrice without any copy and count the passes for lists of 10, 1,000 and 100,000 values up to 10⁹: check that it is about 30 for each.
6. Write the median of a matrix whose rows are sorted and whose **columns** are sorted too, and compare the looks with the search of the lecture.
7. A challenge: the rotated search for a list with repeated values (say `[2, 5, 6, 0, 0, 1, 2]`): where does the question "is it at most the last item?" fail, and what is the worst case?
8. A challenge: a bitonic list that can contain repeated values at the top, such as `[1, 3, 5, 5, 4, 2]`: does the peak search still find the top?

## Interview questions

> [!interview] "What is binary search on the answer?"
> When the answer is a number and not a place, ask a yes/no question of each candidate that turns from no to yes only once as the candidate grows, then find the first yes by halving over the candidates. It needs the question to be monotone (once yes, always yes for bigger candidates), the candidates to be bounded, and a test for one candidate that is cheaper than finding the answer directly. The cost is log2(range) tests.

> [!interview] "Compute the integer square root of n without floating-point numbers."
> Binary search the candidates 0 to n + 1 for the first x with x × x greater than n; the answer is that x minus one. O(log n) steps. Watch for overflow of `mid * mid` in a fixed-width language, and use n + 1 so that the last candidate is a yes.

> [!interview] "Find the K-th number divisible by A or B."
> Binary search the value x: the count up to x is `x // A + x // B - x // lcm(A, B)`, which does not fall as x grows, so the answer is the first x with a count of at least K. The upper end is `K * min(A, B)`. O(log(K × min(A, B))), and it takes the modulus only on the answer.

> [!interview] "Find the median of a matrix with sorted rows without sorting it."
> Search the values: the median is the first x such that at least (n × m + 1) / 2 numbers are at most x. In each sorted row the count is a binary search for the first place bigger than x. O(n × log(m) × log(range)) time and O(1) memory, against O(n × m × log(n × m)) and O(n × m) for sorting a copy.

> [!interview] "Search a rotated sorted array in O(log n)."
> Find the smallest item by halving on the question "is this item at most the last one?", then do a binary search on the run that can hold the target, or on the whole list with the place read as `(smallest + k) % n`. It needs different numbers: with repeats the last item no longer tells which run an item belongs to, and the worst case is O(n).

> [!interview] "How do you search a bitonic array?"
> Find the top with the peak search (compare the middle with the next item), then binary search the rising part, and if the target is not there, the falling part with the comparison turned round. Three O(log n) searches.

## Quiz

1. For which problem is "binary search on the answer" the right tool?
   - A) Find a value in a sorted list
   - B) The biggest K such that a test that gets harder as K grows still passes
   - C) Sort a list
   - D) Reverse a list
2. How many looks does the search of the square root of 10⁹ take?
   - A) 30
   - B) 31,622
   - C) 1,000,000
   - D) 500
3. The A-th number divisible by B or C: why is `x // lcm` subtracted?
   - A) The multiples of both are counted in both counts
   - B) The lcm is always 1
   - C) To make the count smaller
   - D) It is the modulus
4. Why does Special Integer need the numbers to be positive?
   - A) To make the prefix sums fit
   - B) So that a longer window never adds up to less, and the question turns once
   - C) To avoid zero
   - D) It does not
5. KthPrice by searching the values takes 30 passes for 50,000 prices below 10⁹. What is the gain over sorting a copy?
   - A) It is faster in time
   - B) It needs no copy and never changes the list
   - C) It finds more than one price
   - D) It is stable
6. In a rotated list the answers to "is it at most the last item?" are
   - A) yes for every item
   - B) no for the first run, yes from the smallest item on
   - C) yes for the first run, no after
   - D) alternating

<details>
<summary>Show Answer Key</summary>

1. **B**: the answer is a number, and a yes/no question about it turns once.
2. **A**: log2(10⁹) is about 30, against 31,622 for counting up.
3. **A**: a number divisible by both is a multiple of the lcm, and it was counted once for B and once for C.
4. **B**: with positive numbers a window of K + 1 adds up to more than the K inside it, so "does some window of K break the limit?" answers no, ..., no, yes, ..., yes.
5. **B**: it is more looks than sorting (1,500,000 against 780,482 comparisons), but with no copy and no change to the list.
6. **B**: the first run is bigger than the last item, and the second run, from the smallest item, is not.

</details>

For more practice, take the full quiz set [Binary Search 2: searching the answer, sorted values, rotated and bitonic lists](/practice/quiz/binary-search-2-searching-the-answer-sorted-values-rotated-and-bitonic-lists/) (16 questions).

## Glossary

- **Binary search on the answer:** halving over the candidate values of an answer that is a number, using a yes/no question that turns once as the candidate grows.
- **Monotone question:** a yes/no question about a candidate whose answers, as the candidate grows, are all no and then all yes (or the reverse), never alternating.
- **Candidates:** the numbers the answer can be: the line the search halves over, such as 0 to n for a square root.
- **Inclusion and exclusion:** counting the multiples of B or C as the multiples of B plus those of C minus those of both.
- **Least common multiple (lcm):** the smallest positive number that both B and C divide: `B * C // gcd(B, C)`.
- **Rotated sorted list:** a sorted list cut at some place with its two parts swapped.
- **Bitonic list:** a list that rises to one top and then falls.
- **Median:** the middle number of an odd count of numbers when sorted.

## Practice problems for this lecture

The problem map sets 7 coding problems for this lecture's day. Two are on the site already and five are new:

| Problem | Level | |
|---|---|---|
| Square Root of Integer: halving over the candidates | Beginner | [Solve it now](/practice/code/integer-square-root/) |
| Rotated Sorted Array Search: the smallest item, then a search | Intermediate | [Solve it now](/practice/code/search-in-rotated-sorted-array/) |
| Special Integer: the longest window under a limit | Intermediate | [Solve it now](/practice/code/special-integer/) |
| Ath Magical Number: a count as the question | Intermediate | [Solve it now](/practice/code/ath-magical-number/) |
| KthPrice: search the values | Intermediate | [Solve it now](/practice/code/kthprice/) |
| Matrix Median: the values, counted by the rows | Intermediate | [Solve it now](/practice/code/matrix-median/) |
| Search in Bitonic Array!: a peak and two searches | Intermediate | [Solve it now](/practice/code/search-in-bitonic-array/) |

The tests check the answers, not the method. Write the slow way first and check the fast one against it on small inputs. For a practice quiz, take [Binary Search 2: searching the answer, sorted values, rotated and bitonic lists](/practice/quiz/binary-search-2-searching-the-answer-sorted-values-rotated-and-bitonic-lists/) (16 questions).

## Go deeper on the site

- [Binary Search 1](../01-binary-search-1/README.md): halving a sorted list, the first place not smaller, a peak and a sorted matrix
- [Prefix Sums and Carry Forward 1](../../02-problem-solving-foundations-1/08-prefix-sums-and-carry-forward-1/README.md): the sum of any window in one step
- [Maths: GCD](../../04-advanced-dsa-1/05-maths-gcd/README.md): the gcd and the lcm of the magical number
- The [problem map](/practice/problem-map/#lecture-46): this lecture's place in the program

## Further reading & sources

- [Integer square root](https://en.wikipedia.org/wiki/Integer_square_root) (Wikipedia) - the integer square root of a non-negative integer n is the greatest integer less than or equal to its square root; the binary search method keeps a lower bound L = 0 and an upper bound R = n + 1, tests the midpoint and keeps the half that still holds the answer (isqrt(2,000,000) = 1,414 in 21 steps, where a linear search takes 1,414); Newton's method needs fewer iterations.
- [math: Mathematical functions](https://docs.python.org/3/library/math.html) (Python documentation) - `isqrt(n)` is the integer square root of a non-negative integer n (added in Python 3.8) and `lcm(*integers)` the least common multiple of its arguments (added in 3.9).
- [Inclusion-exclusion principle](https://en.wikipedia.org/wiki/Inclusion%E2%80%93exclusion_principle) (Wikipedia) - |A ∪ B| = |A| + |B| − |A ∩ B|: the elements of the intersection are counted twice and are subtracted once; the count of the numbers up to x divisible by B or by C is this formula with the multiples of B, of C and of both.
- [Selection algorithm](https://en.wikipedia.org/wiki/Selection_algorithm) (Wikipedia) - the k-th smallest element can be found by sorting in Θ(n log n); quickselect takes O(n) expected time by partitioning and following one side, and median of medians gives a worst case of O(n); the median is a selection with k at the middle rank. The value search of KthPrice is another way to select, with no copy of the list.

## Next
