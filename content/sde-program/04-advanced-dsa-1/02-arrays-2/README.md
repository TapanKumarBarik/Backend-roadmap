# Arrays 2

<!-- hero: prefix -->
**Track 04: Advanced DSA 1 · Lecture 32 of 182 · Day 33** · Prerequisites: [Prefix Sums and Carry Forward 1](../../02-problem-solving-foundations-1/08-prefix-sums-and-carry-forward-1/README.md) (lecture 11): the prefix sum and the difference array; [Subarrays](../../02-problem-solving-foundations-1/07-subarrays/README.md) (lecture 10): Kadane's algorithm; [Arrays 1](../01-arrays-1/README.md) (lecture 31): the best stretch with its range

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/04-advanced-dsa-1/02-arrays-2.pdf) (7 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **A prefix sum turns "the sum of a stretch" into one subtraction:** `P[j + 1] - P[i]`. Five problems of this lecture are that one fact in disguise.
> 2. **A range update is the prefix sum run backwards.** Mark `+coins` where a gift starts and `-coins` just after it stops, then one running total gives every stall its amount: 300,000 steps instead of 9,999,900,000.
> 3. **The equilibrium index needs no array:** carry the sum on the left, and the right is `total - left - item`.
> 4. **The best stretch ending at j is `P[j + 1]` minus the smallest earlier prefix sum**, which is Kadane's `here` again. Flip is the same problem after writing +1 for a 0 and -1 for a 1.
> 5. **Taking B items from the two ends: start with all B from the front and move one item at a time to the back.** Each move changes the total by two numbers. For [5, -2, 3, 1, 2] and B = 3 the best is 8.

## Roadmap

A prefix sum is a list of running totals: the first item, the first two, the first three. Its use is that the sum of **any stretch** is the difference of two of them. This lecture takes five problems that do not look alike (add gifts to ranges of stalls, find the index with equal sums on its sides, find the best stretch, flip a stretch of a binary string, take items from the two ends of a list) and shows that each is a prefix sum in disguise, or the same idea run backwards.

Each problem is taught the same way as in the last lecture, so that you can find the next one yourself: **by hand** on a tiny input, then **the slow way** with its cost counted, then **one change at a time**, each step checked against the one before, with the **finished version last**.

The day has five problems in the problem map. Equilibrium Index of an Array, Continuous Sum Query and Max Sum Contiguous Subarray are on the site already, from the lectures on prefix sums and subarrays, and this lecture goes over them again from the slow way up. Two are new: Flip and Pick from both sides! The map gives a one-line description of each problem and not its statement, so the statements on the site are our own.

After this lecture you will be able to:

- apply many range updates with a difference array, and read the result with one running total
- find an index whose two sides have equal sums, with a single carried number
- find the best stretch as a prefix sum minus the smallest earlier prefix sum
- turn a problem about flipping a stretch into a problem about a best-sum stretch
- take a fixed number of items from the two ends of a list, in one pass of two-number moves
- say, for each of these, what the slow way costs and what removes the waste

> [!key] A prefix sum `P` makes the sum of any stretch `a[i..j]` equal to `P[j + 1] - P[i]`. Run backwards it is the difference array, which applies many range updates with two marks each. Carrying the running sum instead of keeping the array gives the equilibrium index with O(1) memory; carrying the smallest earlier prefix gives the best stretch (Kadane in another form), and a binary string becomes that problem when 0 counts +1 and 1 counts -1 (Flip). Items taken from the two ends are a front stretch plus a back stretch, and moving the split one item at a time changes the total by two numbers.

## A story: the bank statement

A bank statement lists money in and out, day by day, and a column on the right shows the balance after each line. (The account is made up, to show an idea.) That balance column is a prefix sum, and it answers a surprising number of questions without going back to the lines. How much came in between the 3rd and the 9th? Take the balance after the 9th and subtract the balance before the 3rd. On which day was what came in before it equal to what comes in after it? That is the day when the balance before it is half of (the final balance less the day's own line). And the best week of the year is the largest difference between a later balance and an earlier one.

None of these needs a new pass over the lines. The work of the lecture is to see which question about an array is secretly one of those.

## Range updates

A market has `n` stalls in a row, numbered from 1, each starting with 0 coins. Each sponsor gives the same number of coins to every stall from `first` to `last`, and there are many sponsors. What does each stall hold at the end?

### By hand

There are 6 stalls and three gifts, written `[first, last, coins]`: [2, 4, 5], [1, 3, 10] and [4, 6, 1]. How many coins does each stall have?

<details>
<summary>Answer</summary>

Stall 1 gets 10. Stall 2 gets 5 + 10 = 15. Stall 3 gets 5 + 10 = 15. Stall 4 gets 5 + 1 = 6. Stalls 5 and 6 get 1 each. So **[10, 15, 15, 6, 1, 1]**.

</details>

### Step 1: give each gift to each stall

The direct way follows the story: for every gift, add the coins to every stall it reaches.

````carousel

```python
# Step 1, the slow way: give every gift to every stall it reaches. A gift
# is [first, last, coins]; the stalls are numbered from 1.
def slow(n, gifts):
    stalls = [0] * n
    additions = 0
    for first, last, coins in gifts:
        for k in range(first - 1, last):
            stalls[k] += coins
            additions += 1
    return stalls, additions


gifts = [[2, 4, 5], [1, 3, 10], [4, 6, 1]]
stalls, additions = slow(6, gifts)
print("stalls:", stalls)
print("additions:", additions)
n = 100000
print(n, "gifts that each reach", n - 1, "stalls:", n * (n - 1),
      "additions")
```

```text
stalls: [10, 15, 15, 6, 1, 1]
additions: 9
100000 gifts that each reach 99999 stalls: 9999900000 additions
```

<!-- slide -->

```javascript
// Step 1, the slow way: give every gift to every stall it reaches. A gift
// is [first, last, coins]; the stalls are numbered from 1.
function slow(n, gifts) {
  const stalls = new Array(n).fill(0);
  let additions = 0;
  for (const [first, last, coins] of gifts) {
    for (let k = first - 1; k < last; k++) {
      stalls[k] += coins;
      additions++;
    }
  }
  return [stalls, additions];
}

const gifts = [[2, 4, 5], [1, 3, 10], [4, 6, 1]];
const [stalls, additions] = slow(6, gifts);
console.log("stalls:", "[" + stalls.join(", ") + "]");
console.log("additions:", additions);
const n = 100000;
console.log(n, "gifts that each reach", n - 1, "stalls:", n * (n - 1),
  "additions");
```

```text
stalls: [10, 15, 15, 6, 1, 1]
additions: 9
100000 gifts that each reach 99999 stalls: 9999900000 additions
```

````

It is right, and it did 9 additions for 3 gifts. The cost is in the last line: 100,000 gifts that each reach almost every stall are **9,999,900,000** additions. The work is proportional to the length of the ranges, and that is the waste.

### Step 2: mark the two ends

A gift adds the same number to every stall in a row, so what changes at the **start** and at the **stop** is all that matters. Look at the running total of the amounts as you walk along the stalls: it goes up by `coins` at the stall where a gift starts, and comes down by `coins` just after the last stall of the gift. So keep an array of **marks**, add `+coins` at the start and `-coins` after the end, and let one running total along the marks give every stall its amount.

<!-- play: difference-array -->
````carousel

```python
# Step 2: do not give a gift to each stall, only mark its two ends: +coins
# where it starts, -coins just after where it stops. Then one running
# total along the marks gives every stall its amount, because a gift
# stays in the running total from its start until its stop mark.
def final_amounts(n, gifts):
    marks = [0] * (n + 1)
    for first, last, coins in gifts:
        marks[first - 1] += coins
        marks[last] -= coins
    stalls, running = [], 0
    for k in range(n):
        running += marks[k]
        stalls.append(running)
    return stalls, marks


def slow(n, gifts):
    stalls = [0] * n
    for first, last, coins in gifts:
        for k in range(first - 1, last):
            stalls[k] += coins
    return stalls


gifts = [[2, 4, 5], [1, 3, 10], [4, 6, 1]]
stalls, marks = final_amounts(6, gifts)
print("marks: ", marks)
print("stalls:", stalls)

seed = 21
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    n = 1 + seed % 12
    gifts = []
    for _ in range(seed % 8):
        seed = (seed * 75 + 74) % 65537
        first = 1 + seed % n
        seed = (seed * 75 + 74) % 65537
        last = first + seed % (n - first + 1)
        seed = (seed * 75 + 74) % 65537
        gifts.append([first, last, seed % 10])
    wrong += final_amounts(n, gifts)[0] != slow(n, gifts)
print("300 random markets against step 1:", wrong, "wrong")
n = 100000
print(n, "gifts and", n, "stalls:", 2 * n + n, "steps, not", n * (n - 1))
```

```text
marks:  [10, 5, 0, -9, -5, 0, -1]
stalls: [10, 15, 15, 6, 1, 1]
300 random markets against step 1: 0 wrong
100000 gifts and 100000 stalls: 300000 steps, not 9999900000
```

<!-- slide -->

```javascript
// Step 2: do not give a gift to each stall, only mark its two ends: +coins
// where it starts, -coins just after where it stops. Then one running
// total along the marks gives every stall its amount, because a gift
// stays in the running total from its start until its stop mark.
function finalAmounts(n, gifts) {
  const marks = new Array(n + 1).fill(0);
  for (const [first, last, coins] of gifts) {
    marks[first - 1] += coins;
    marks[last] -= coins;
  }
  const stalls = [];
  let running = 0;
  for (let k = 0; k < n; k++) {
    running += marks[k];
    stalls.push(running);
  }
  return [stalls, marks];
}

function slow(n, gifts) {
  const stalls = new Array(n).fill(0);
  for (const [first, last, coins] of gifts) {
    for (let k = first - 1; k < last; k++) stalls[k] += coins;
  }
  return stalls;
}

const show = (xs) => "[" + xs.join(", ") + "]";
const gifts = [[2, 4, 5], [1, 3, 10], [4, 6, 1]];
const [stalls, marks] = finalAmounts(6, gifts);
console.log("marks: ", show(marks));
console.log("stalls:", show(stalls));

let seed = 21;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const n = 1 + (seed % 12);
  const some = [];
  const count = seed % 8;
  for (let q = 0; q < count; q++) {
    seed = (seed * 75 + 74) % 65537;
    const first = 1 + (seed % n);
    seed = (seed * 75 + 74) % 65537;
    const last = first + (seed % (n - first + 1));
    seed = (seed * 75 + 74) % 65537;
    some.push([first, last, seed % 10]);
  }
  if (show(finalAmounts(n, some)[0]) !== show(slow(n, some))) wrong++;
}
console.log("300 random markets against step 1:", wrong, "wrong");
const n = 100000;
console.log(n, "gifts and", n, "stalls:", 2 * n + n, "steps, not",
  n * (n - 1));
```

```text
marks:  [10, 5, 0, -9, -5, 0, -1]
stalls: [10, 15, 15, 6, 1, 1]
300 random markets against step 1: 0 wrong
100000 gifts and 100000 stalls: 300000 steps, not 9999900000
```

````

The marks are [10, 5, 0, -9, -5, 0, -1]: the 10 of the second gift starts at stall 1 and is taken away after stall 3 (the -9 also holds the +1 of the third gift, which starts at stall 4), and so on. The running total of the marks is the answer, [10, 15, 15, 6, 1, 1], as in step 1, and the check is step 1 on 300 random markets. For 100,000 gifts and stalls the work is 2 marks a gift and one pass: **300,000** steps. The array of marks is called a **difference array**, because each mark is the difference between a stall's amount and the one before it. It is the prefix sum run backwards: Wikipedia notes that the inverses of prefix sums are the finite difference operators.

## The equilibrium index

An **equilibrium index** is an index whose left side and right side have the same sum (the item itself is on neither). Find the first one, or -1.

### By hand

In [3, 1, 5, 2, 2], which index has equal sums on its two sides?

<details>
<summary>Answer</summary>

**Index 2**, the 5: the left side is 3 + 1 = 4 and the right side is 2 + 2 = 4. Index 0 has 0 on the left and 10 on the right; index 1 has 3 and 9.

</details>

### Step 1: add up both sides of every index

````carousel

```python
# Step 1, the slow way: for every index add up everything to its left and
# everything to its right, and return the first index where they match.
def slow(a):
    looked = 0
    for i in range(len(a)):
        left = sum(a[:i])
        right = sum(a[i + 1:])
        looked += len(a) - 1
        if left == right:
            return i, looked
    return -1, looked


for a in ([3, 1, 5, 2, 2], [1, 2, 3], [7, 3, -3], [5], []):
    print(f"{str(a):16s} -> index, items added: {slow(a)}")
n = 200000
print("for", n, "items that is", n * (n - 1), "items added")
```

```text
[3, 1, 5, 2, 2]  -> index, items added: (2, 12)
[1, 2, 3]        -> index, items added: (-1, 6)
[7, 3, -3]       -> index, items added: (0, 2)
[5]              -> index, items added: (0, 0)
[]               -> index, items added: (-1, 0)
for 200000 items that is 39999800000 items added
```

<!-- slide -->

```javascript
// Step 1, the slow way: for every index add up everything to its left and
// everything to its right, and return the first index where they match.
const sum = (xs) => xs.reduce((x, y) => x + y, 0);

function slow(a) {
  let looked = 0;
  for (let i = 0; i < a.length; i++) {
    const left = sum(a.slice(0, i));
    const right = sum(a.slice(i + 1));
    looked += a.length - 1;
    if (left === right) return [i, looked];
  }
  return [-1, looked];
}

const lists = [[3, 1, 5, 2, 2], [1, 2, 3], [7, 3, -3], [5], []];
for (const a of lists) {
  console.log(`[${a.join(", ")}]`.padEnd(16),
    "-> index, items added:", "(" + slow(a).join(", ") + ")");
}
const n = 200000;
console.log("for", n, "items that is", n * (n - 1), "items added");
```

```text
[3, 1, 5, 2, 2]  -> index, items added: (2, 12)
[1, 2, 3]        -> index, items added: (-1, 6)
[7, 3, -3]       -> index, items added: (0, 2)
[5]              -> index, items added: (0, 0)
[]               -> index, items added: (-1, 0)
for 200000 items that is 39999800000 items added
```

````

The list that has the answer takes 12 additions to reach index 2. The last line is the cost: for 200,000 items the program adds up about **39,999,800,000** items. Each index sums the whole list again.

### Step 2: build the prefix sums once

`P[i]` is the sum of the first `i` items. The left side of index `i` is `P[i]`, and the right side is everything except `P[i + 1]`: `P[n] - P[i + 1]`. So the prefix array is built once, and each index is two lookups and a subtraction.

````carousel

```python
# Step 2: a prefix sum P[i] is the sum of the first i items, built once.
# The left of index i is P[i]; the right is everything but P[i + 1].
# Each index is now two lookups and a subtraction, not two sums.
def with_prefix(a):
    prefix = [0]
    for x in a:
        prefix.append(prefix[-1] + x)
    for i in range(len(a)):
        if prefix[i] == prefix[-1] - prefix[i + 1]:
            return i, prefix
    return -1, prefix


def slow(a):
    for i in range(len(a)):
        if sum(a[:i]) == sum(a[i + 1:]):
            return i
    return -1


a = [3, 1, 5, 2, 2]
index, prefix = with_prefix(a)
print("list:  ", a)
print("prefix:", prefix)
print("index", index, ": left", prefix[index], ", right",
      prefix[-1] - prefix[index + 1])

seed = 4
wrong = 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    items = []
    for _ in range(seed % 12):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 7 - 3)
    wrong += with_prefix(items)[0] != slow(items)
print("500 random lists against step 1:", wrong, "wrong")
print("for 200000 items: one array of 200001 prefix sums")
```

```text
list:   [3, 1, 5, 2, 2]
prefix: [0, 3, 4, 9, 11, 13]
index 2 : left 4 , right 4
500 random lists against step 1: 0 wrong
for 200000 items: one array of 200001 prefix sums
```

<!-- slide -->

```javascript
// Step 2: a prefix sum P[i] is the sum of the first i items, built once.
// The left of index i is P[i]; the right is everything but P[i + 1].
// Each index is now two lookups and a subtraction, not two sums.
const sum = (xs) => xs.reduce((x, y) => x + y, 0);

function withPrefix(a) {
  const prefix = [0];
  for (const x of a) prefix.push(prefix[prefix.length - 1] + x);
  const total = prefix[prefix.length - 1];
  for (let i = 0; i < a.length; i++) {
    if (prefix[i] === total - prefix[i + 1]) return [i, prefix];
  }
  return [-1, prefix];
}

function slow(a) {
  for (let i = 0; i < a.length; i++) {
    if (sum(a.slice(0, i)) === sum(a.slice(i + 1))) return i;
  }
  return -1;
}

const show = (xs) => "[" + xs.join(", ") + "]";
const a = [3, 1, 5, 2, 2];
const [index, prefix] = withPrefix(a);
const total = prefix[prefix.length - 1];
console.log("list:  ", show(a));
console.log("prefix:", show(prefix));
console.log("index", index, ": left", prefix[index], ", right",
  total - prefix[index + 1]);

let seed = 4;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const count = seed % 12;
  const items = [];
  for (let k = 0; k < count; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push((seed % 7) - 3);
  }
  if (withPrefix(items)[0] !== slow(items)) wrong++;
}
console.log("500 random lists against step 1:", wrong, "wrong");
console.log("for 200000 items: one array of 200001 prefix sums");
```

```text
list:   [3, 1, 5, 2, 2]
prefix: [0, 3, 4, 9, 11, 13]
index 2 : left 4 , right 4
500 random lists against step 1: 0 wrong
for 200000 items: one array of 200001 prefix sums
```

````

For [3, 1, 5, 2, 2] the prefix sums are [0, 3, 4, 9, 11, 13]. At index 2 the left is `P[2]` = 4 and the right is 13 - `P[3]` = 13 - 9 = 4. The answers are step 1's on 500 random lists. The time is O(n) now, and the memory is one array of n + 1 numbers.

### Step 3: carry the left sum

The loop only ever reads `P[i]` and `P[i + 1]`, which is the left sum before and after the item. So the array is not needed: carry `left`, and work the right out as `total - left - a[i]`.

````carousel

```python
# Step 3, the finished version: the prefix sum is only ever read at i and
# i + 1, so carry the running left sum instead of keeping the array.
# The right side is what is left of the total: total - left - a[i].
def equilibrium(a):
    total = sum(a)
    left = 0
    for i, x in enumerate(a):
        if left == total - left - x:
            return i
        left += x
    return -1


def slow(a):
    for i in range(len(a)):
        if sum(a[:i]) == sum(a[i + 1:]):
            return i
    return -1


for a in ([3, 1, 5, 2, 2], [1, 2, 3], [7, 3, -3], [5], []):
    print(f"{str(a):16s} -> {equilibrium(a)}")

seed = 4
wrong = 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    items = []
    for _ in range(seed % 12):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 7 - 3)
    wrong += equilibrium(items) != slow(items)
print("500 random lists against step 1:", wrong, "wrong")
print("200001 ones:", equilibrium([1] * 200001), "(the middle one)")
print("200000 ones:", equilibrium([1] * 200000), "(no middle: none)")
```

```text
[3, 1, 5, 2, 2]  -> 2
[1, 2, 3]        -> -1
[7, 3, -3]       -> 0
[5]              -> 0
[]               -> -1
500 random lists against step 1: 0 wrong
200001 ones: 100000 (the middle one)
200000 ones: -1 (no middle: none)
```

<!-- slide -->

```javascript
// Step 3, the finished version: the prefix sum is only ever read at i and
// i + 1, so carry the running left sum instead of keeping the array.
// The right side is what is left of the total: total - left - a[i].
const sum = (xs) => xs.reduce((x, y) => x + y, 0);

function equilibrium(a) {
  const total = sum(a);
  let left = 0;
  for (let i = 0; i < a.length; i++) {
    if (left === total - left - a[i]) return i;
    left += a[i];
  }
  return -1;
}

function slow(a) {
  for (let i = 0; i < a.length; i++) {
    if (sum(a.slice(0, i)) === sum(a.slice(i + 1))) return i;
  }
  return -1;
}

const lists = [[3, 1, 5, 2, 2], [1, 2, 3], [7, 3, -3], [5], []];
for (const a of lists) {
  console.log(`[${a.join(", ")}]`.padEnd(16), "->", equilibrium(a));
}

let seed = 4;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const count = seed % 12;
  const items = [];
  for (let k = 0; k < count; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push((seed % 7) - 3);
  }
  if (equilibrium(items) !== slow(items)) wrong++;
}
console.log("500 random lists against step 1:", wrong, "wrong");
console.log("200001 ones:", equilibrium(new Array(200001).fill(1)),
  "(the middle one)");
console.log("200000 ones:", equilibrium(new Array(200000).fill(1)),
  "(no middle: none)");
```

```text
[3, 1, 5, 2, 2]  -> 2
[1, 2, 3]        -> -1
[7, 3, -3]       -> 0
[5]              -> 0
[]               -> -1
500 random lists against step 1: 0 wrong
200001 ones: 100000 (the middle one)
200000 ones: -1 (no middle: none)
```

````

The empty list has no index (-1), and a list of one item has index 0, because both sides are empty and so equal. The check is step 1 on 500 random lists. In the last two lines 200,001 ones have the middle index 100,000 and 200,000 ones have none, in one pass and with no array. This is the finished version: step 2 with the array replaced by one number.

## The best stretch, a second way

Lecture 31 found the best stretch with `here`, the best sum ending at the index. The prefix sum shows the same thing from another side, and that view is what Flip needs.

### By hand

For [-2, 1, -3, 4, -1, 2, 1, -5, 4] write the prefix sums, and find the stretch with the largest sum as the difference of two of them. (The stretch from index i to j has the sum `P[j + 1] - P[i]`.)

<details>
<summary>Answer</summary>

The prefix sums are [0, -2, -1, -4, 0, -1, 1, 2, -3, 1]. The largest difference of a later one minus an earlier one is 2 - (-4) = **6**: `P[7]` and `P[3]`, so the stretch is index 3 to 6, [4, -1, 2, 1].

</details>

### Step 1: every pair of prefix sums

Any stretch is a pair `P[j + 1] - P[i]`, so try every pair.

````carousel

```python
# Step 1, the slow way, with prefix sums. P[i] is the sum of the first i
# items, so the stretch a[i..j] adds up to P[j + 1] - P[i]: one
# subtraction instead of a sum. Still every start i and every end j.
def best_stretch(a):
    prefix = [0]
    for x in a:
        prefix.append(prefix[-1] + x)
    best, lo, hi, looked = a[0], 0, 0, 0
    for i in range(len(a)):
        for j in range(i, len(a)):
            looked += 1
            if prefix[j + 1] - prefix[i] > best:
                best, lo, hi = prefix[j + 1] - prefix[i], i, j
    return best, lo, hi, looked, prefix


a = [-2, 1, -3, 4, -1, 2, 1, -5, 4]
best, lo, hi, looked, prefix = best_stretch(a)
print("list:  ", a)
print("prefix:", prefix)
print("best", best, "from index", lo, "to", hi, ":",
      prefix[hi + 1], "-", prefix[lo])
print("stretches looked at:", looked)
```

```text
list:   [-2, 1, -3, 4, -1, 2, 1, -5, 4]
prefix: [0, -2, -1, -4, 0, -1, 1, 2, -3, 1]
best 6 from index 3 to 6 : 2 - -4
stretches looked at: 45
```

<!-- slide -->

```javascript
// Step 1, the slow way, with prefix sums. P[i] is the sum of the first i
// items, so the stretch a[i..j] adds up to P[j + 1] - P[i]: one
// subtraction instead of a sum. Still every start i and every end j.
function bestStretch(a) {
  const prefix = [0];
  for (const x of a) prefix.push(prefix[prefix.length - 1] + x);
  let [best, lo, hi, looked] = [a[0], 0, 0, 0];
  for (let i = 0; i < a.length; i++) {
    for (let j = i; j < a.length; j++) {
      looked++;
      if (prefix[j + 1] - prefix[i] > best) {
        [best, lo, hi] = [prefix[j + 1] - prefix[i], i, j];
      }
    }
  }
  return [best, lo, hi, looked, prefix];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const a = [-2, 1, -3, 4, -1, 2, 1, -5, 4];
const [best, lo, hi, looked, prefix] = bestStretch(a);
console.log("list:  ", show(a));
console.log("prefix:", show(prefix));
console.log("best", best, "from index", lo, "to", hi, ":",
  prefix[hi + 1], "-", prefix[lo]);
console.log("stretches looked at:", looked);
```

```text
list:   [-2, 1, -3, 4, -1, 2, 1, -5, 4]
prefix: [0, -2, -1, -4, 0, -1, 1, 2, -3, 1]
best 6 from index 3 to 6 : 2 - -4
stretches looked at: 45
```

````

The table is the by-hand answer. Each stretch now costs one subtraction and not a sum, but there are still 45 of them for nine items, and n(n + 1)/2 for n.

### Step 2: the smallest earlier prefix sum

Fix the end `j`. The stretch is `P[j + 1] - P[i]`, and to make it as large as possible, `P[i]` must be as **small** as possible among the earlier prefix sums, `P[0]` to `P[j]`. So there is nothing to try: carry the smallest prefix sum seen so far, and at each index one subtraction gives the best stretch that ends there.

````carousel

```python
# Step 2, the finished version. For a fixed end j the best start is the
# one with the SMALLEST earlier prefix sum, because the stretch is
# P[j + 1] - P[i]. So carry the smallest prefix so far, and each index is
# one subtraction. (This is Kadane's `here` in another form.)
def best_stretch(a, trace=False):
    prefix, low, low_at = 0, 0, 0
    best, lo, hi = None, 0, 0
    for j, x in enumerate(a):
        prefix += x                       # P[j + 1]
        here = prefix - low
        if best is None or here > best:
            best, lo, hi = here, low_at, j
        if trace:
            print(f"{j:2d} {x:5d} {prefix:7d} {low:9d} {here:5d} {best:5d}")
        if prefix < low:
            low, low_at = prefix, j + 1   # the smallest P[i] so far
    return best, lo, hi


def kadane_here(a):
    here, out = 0, []
    for i, x in enumerate(a):
        here = x if i == 0 or here < 0 else here + x
        out.append(here)
    return out


a = [-2, 1, -3, 4, -1, 2, 1, -5, 4]
print(" j  item  prefix  smallest   here  best")
best, lo, hi = best_stretch(a, trace=True)
print("best", best, "from index", lo, "to", hi, "->", a[lo:hi + 1])

seed = 7
wrong = 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    items = []
    for _ in range(1 + seed % 12):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 21 - 10)
    best, lo, hi = best_stretch(items)
    here, prefix, low = [], 0, 0
    for x in items:
        prefix += x
        here.append(prefix - low)
        low = min(low, prefix)
    theirs = kadane_here(items)
    wrong += best != max(theirs) or sum(items[lo:hi + 1]) != best
    wrong += here != theirs
print("500 random lists against Kadane's `here`:", wrong, "wrong")
```

```text
 j  item  prefix  smallest   here  best
 0    -2      -2         0    -2    -2
 1     1      -1        -2     1     1
 2    -3      -4        -2    -2     1
 3     4       0        -4     4     4
 4    -1      -1        -4     3     4
 5     2       1        -4     5     5
 6     1       2        -4     6     6
 7    -5      -3        -4     1     6
 8     4       1        -4     5     6
best 6 from index 3 to 6 -> [4, -1, 2, 1]
500 random lists against Kadane's `here`: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version. For a fixed end j the best start is the
// one with the SMALLEST earlier prefix sum, because the stretch is
// P[j + 1] - P[i]. So carry the smallest prefix so far, and each index is
// one subtraction. (This is Kadane's `here` in another form.)
const pad = (x, w) => String(x).padStart(w);

function bestStretch(a, trace = false) {
  let [prefix, low, lowAt] = [0, 0, 0];
  let [best, lo, hi] = [null, 0, 0];
  a.forEach((x, j) => {
    prefix += x; // P[j + 1]
    const here = prefix - low;
    if (best === null || here > best) [best, lo, hi] = [here, lowAt, j];
    if (trace) {
      console.log(pad(j, 2), pad(x, 5), pad(prefix, 7), pad(low, 9),
        pad(here, 5), pad(best, 5));
    }
    if (prefix < low) [low, lowAt] = [prefix, j + 1]; // the new smallest
  });
  return [best, lo, hi];
}

function kadaneHere(a) {
  let here = 0;
  return a.map((x, i) => (here = i === 0 || here < 0 ? x : here + x));
}

const a = [-2, 1, -3, 4, -1, 2, 1, -5, 4];
console.log(" j  item  prefix  smallest   here  best");
const [best, lo, hi] = bestStretch(a, true);
console.log("best", best, "from index", lo, "to", hi, "->",
  "[" + a.slice(lo, hi + 1).join(", ") + "]");

let seed = 7;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const count = 1 + (seed % 12);
  const items = [];
  for (let k = 0; k < count; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push((seed % 21) - 10);
  }
  const [b, l, h] = bestStretch(items);
  const here = [];
  let [prefix, low] = [0, 0];
  for (const x of items) {
    prefix += x;
    here.push(prefix - low);
    low = Math.min(low, prefix);
  }
  const theirs = kadaneHere(items);
  const sum = items.slice(l, h + 1).reduce((x, y) => x + y, 0);
  if (b !== Math.max(...theirs) || sum !== b) wrong++;
  if (here.join() !== theirs.join()) wrong++;
}
console.log("500 random lists against Kadane's `here`:", wrong, "wrong");
```

```text
 j  item  prefix  smallest   here  best
 0    -2      -2         0    -2    -2
 1     1      -1        -2     1     1
 2    -3      -4        -2    -2     1
 3     4       0        -4     4     4
 4    -1      -1        -4     3     4
 5     2       1        -4     5     5
 6     1       2        -4     6     6
 7    -5      -3        -4     1     6
 8     4       1        -4     5     6
best 6 from index 3 to 6 -> [4, -1, 2, 1]
500 random lists against Kadane's `here`: 0 wrong
```

````

The table has the running prefix sum, the smallest earlier one, and `here`, their difference. At index 3 the smallest earlier prefix is -4 (after index 2), and 0 - (-4) = 4; at index 6 it is 2 - (-4) = 6, the best. The start of the stretch is where the smallest prefix was: index 3. The numbers in the `here` column are **the same as Kadane's `here`**, as the check shows for 500 random lists: "extend or start again" and "subtract the smallest earlier prefix" are the same rule seen from two sides. When the previous best is negative, the smallest earlier prefix is the latest one, which is a start again.

## Flip

You are given a string of 0s and 1s. You flip **one stretch** of it (every 0 in it becomes 1 and every 1 becomes 0) so that the string has as many 1s as possible. Say which stretch, numbered from 1, as `[L, R]`: the smallest L, and for equal L the smallest R. If nothing can be improved (there is no 0), say `[]`.

### By hand

For the string `1101001`, which stretch should be flipped, and how many 1s are there afterwards?

<details>
<summary>Answer</summary>

The string has 4 ones. Flipping the stretch from position 3 to 6, `0100`, gives `1011` there, so the string becomes `1110111`, with **6 ones**. Flipping positions 5 to 6, `00`, also gives 6 (`1101111`). Both are best, and the rule picks the smaller L: **[3, 6]**.

</details>

### Step 1: flip every stretch and count

````carousel

```python
# Step 1, the slow way. Flip one stretch of the string, so that as many
# ones as possible are left. Try every stretch [L, R] (numbered from 1),
# flip it, count the ones. Going in order of L, then R, and keeping a
# change only when it is strictly better gives the smallest L, then R.
def flipped(s):
    return "".join("1" if c == "0" else "0" for c in s)


def flip(bits):
    best, answer, tried = bits.count("1"), [], 0
    for lo in range(len(bits)):
        for hi in range(lo, len(bits)):
            tried += 1
            after = bits[:lo] + flipped(bits[lo:hi + 1]) + bits[hi + 1:]
            if after.count("1") > best:
                best, answer = after.count("1"), [lo + 1, hi + 1]
    return answer, best, tried


bits = "1101001"
answer, best, tried = flip(bits)
lo, hi = answer
print("string:", bits, " ones:", bits.count("1"))
print("flip", answer, "->",
      bits[:lo - 1] + flipped(bits[lo - 1:hi]) + bits[hi:],
      "with", best, "ones")
print("stretches tried:", tried)
print("1111 ->", flip("1111")[0], " 0 ->", flip("0")[0], " 10 ->",
      flip("10")[0])
```

```text
string: 1101001  ones: 4
flip [3, 6] -> 1110111 with 6 ones
stretches tried: 28
1111 -> []  0 -> [1, 1]  10 -> [2, 2]
```

<!-- slide -->

```javascript
// Step 1, the slow way. Flip one stretch of the string, so that as many
// ones as possible are left. Try every stretch [L, R] (numbered from 1),
// flip it, count the ones. Going in order of L, then R, and keeping a
// change only when it is strictly better gives the smallest L, then R.
const count = (s) => [...s].filter((c) => c === "1").length;
const flipped = (s) => [...s].map((c) => (c === "0" ? "1" : "0")).join("");

function flip(bits) {
  let best = count(bits);
  let answer = [];
  let tried = 0;
  for (let lo = 0; lo < bits.length; lo++) {
    for (let hi = lo; hi < bits.length; hi++) {
      tried++;
      const after = bits.slice(0, lo) + flipped(bits.slice(lo, hi + 1)) +
        bits.slice(hi + 1);
      if (count(after) > best) {
        [best, answer] = [count(after), [lo + 1, hi + 1]];
      }
    }
  }
  return [answer, best, tried];
}

const bits = "1101001";
const [answer, best, tried] = flip(bits);
const [lo, hi] = answer;
console.log("string:", bits, " ones:", count(bits));
console.log("flip", "[" + answer.join(", ") + "]", "->",
  bits.slice(0, lo - 1) + flipped(bits.slice(lo - 1, hi)) + bits.slice(hi),
  "with", best, "ones");
console.log("stretches tried:", tried);
const none = (s) => "[" + flip(s)[0].join(", ") + "]";
console.log("1111 ->", none("1111"), " 0 ->", none("0"), " 10 ->",
  none("10"));
```

```text
string: 1101001  ones: 4
flip [3, 6] -> 1110111 with 6 ones
stretches tried: 28
1111 -> []  0 -> [1, 1]  10 -> [2, 2]
```

````

The slow way tries all 28 stretches of the 7 characters, builds the flipped string and counts its ones. The answer is [3, 6], and the three small cases are the rest of the rules: "1111" has nothing to improve (`[]`), "0" is flipped whole, and "10" is flipped at its 0, [2, 2]. Counting by building strings is slow in two ways: n² stretches, and a pass over the string for each. But there is a simpler way to count what a flip does.

### Step 2: the gain of a flip is a sum

Flipping a stretch changes the number of ones by **(the zeros in it) minus (the ones in it)**: each 0 becomes a 1 (one more), each 1 becomes a 0 (one fewer). So write **+1 for each 0 and -1 for each 1**. The change from flipping a stretch is then the **sum of its numbers**, and the best stretch to flip is the stretch with the **largest sum**: the problem of the last section. The largest sum is the number of ones gained; if it is not above 0 there is nothing to improve.

````carousel

```python
# Step 2, the finished version. Flipping a stretch turns each 0 into a 1
# (one more) and each 1 into a 0 (one fewer), so the number of ones changes
# by (zeros - ones) of the stretch. Write +1 for a 0 and -1 for a 1: the
# best stretch to flip is the stretch with the LARGEST SUM. That is the
# problem of the last section, with the same strict ">" for the tie-break.
def flip(bits):
    gains = [1 if c == "0" else -1 for c in bits]
    best, lo, hi = gains[0], 0, 0
    here, start = gains[0], 0
    for i in range(1, len(gains)):
        if here < 0:
            here, start = gains[i], i
        else:
            here += gains[i]
        if here > best:
            best, lo, hi = here, start, i
    return ([lo + 1, hi + 1] if best > 0 else []), gains


def flipped(s):
    return "".join("1" if c == "0" else "0" for c in s)


def slow(bits):
    best, answer = bits.count("1"), []
    for lo in range(len(bits)):
        for hi in range(lo, len(bits)):
            after = bits[:lo] + flipped(bits[lo:hi + 1]) + bits[hi + 1:]
            if after.count("1") > best:
                best, answer = after.count("1"), [lo + 1, hi + 1]
    return answer


bits = "1101001"
answer, gains = flip(bits)
print("string:", bits)
print("gains: ", gains)
print("flip", answer)
print("1111 ->", flip("1111")[0], " 0 ->", flip("0")[0], " 10 ->",
      flip("10")[0])

seed = 6
wrong = 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    n = 1 + seed % 12
    word = ""
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        word += "1" if seed % 5 < 2 else "0"
    wrong += flip(word)[0] != slow(word)
print("500 random strings against step 1:", wrong, "wrong")
```

```text
string: 1101001
gains:  [-1, -1, 1, -1, 1, 1, -1]
flip [3, 6]
1111 -> []  0 -> [1, 1]  10 -> [2, 2]
500 random strings against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version. Flipping a stretch turns each 0 into a 1
// (one more) and each 1 into a 0 (one fewer), so the number of ones changes
// by (zeros - ones) of the stretch. Write +1 for a 0 and -1 for a 1: the
// best stretch to flip is the stretch with the LARGEST SUM. That is the
// problem of the last section, with the same strict ">" for the tie-break.
function flip(bits) {
  const gains = [...bits].map((c) => (c === "0" ? 1 : -1));
  let [best, lo, hi] = [gains[0], 0, 0];
  let [here, start] = [gains[0], 0];
  for (let i = 1; i < gains.length; i++) {
    if (here < 0) {
      [here, start] = [gains[i], i];
    } else {
      here += gains[i];
    }
    if (here > best) [best, lo, hi] = [here, start, i];
  }
  return [best > 0 ? [lo + 1, hi + 1] : [], gains];
}

const count = (s) => [...s].filter((c) => c === "1").length;
const flipped = (s) => [...s].map((c) => (c === "0" ? "1" : "0")).join("");

function slow(bits) {
  let best = count(bits);
  let answer = [];
  for (let lo = 0; lo < bits.length; lo++) {
    for (let hi = lo; hi < bits.length; hi++) {
      const after = bits.slice(0, lo) + flipped(bits.slice(lo, hi + 1)) +
        bits.slice(hi + 1);
      if (count(after) > best) {
        [best, answer] = [count(after), [lo + 1, hi + 1]];
      }
    }
  }
  return answer;
}

const show = (xs) => "[" + xs.join(", ") + "]";
const bits = "1101001";
const [answer, gains] = flip(bits);
console.log("string:", bits);
console.log("gains: ", show(gains));
console.log("flip", show(answer));
const none = (s) => show(flip(s)[0]);
console.log("1111 ->", none("1111"), " 0 ->", none("0"), " 10 ->",
  none("10"));

let seed = 6;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const n = 1 + (seed % 12);
  let word = "";
  for (let k = 0; k < n; k++) {
    seed = (seed * 75 + 74) % 65537;
    word += seed % 5 < 2 ? "1" : "0";
  }
  if (show(flip(word)[0]) !== show(slow(word))) wrong++;
}
console.log("500 random strings against step 1:", wrong, "wrong");
```

```text
string: 1101001
gains:  [-1, -1, 1, -1, 1, 1, -1]
flip [3, 6]
1111 -> []  0 -> [1, 1]  10 -> [2, 2]
500 random strings against step 1: 0 wrong
```

````

For `1101001` the numbers are [-1, -1, 1, -1, 1, 1, -1]. The best stretch has the sum 2, from position 3 to 6, the answer of step 1; the stretch 5 to 6 also has the sum 2, and the strict `>` of Kadane's algorithm keeps the first one found, which gives the smallest L with no extra work; the check against step 1 on 500 random strings finds no difference. So the finished version is a change of **what the numbers mean**, and then the algorithm you already have. It is O(n).

## Picking from both sides

A list has n items. Take **exactly B of them from the two ends**: some from the front, and the rest from the back (any number from either end). Which choice has the largest sum?

### By hand

From [5, -2, 3, 1, 2], take 3 items from the ends. What is the best total?

<details>
<summary>Answer</summary>

The choices are 3 from the front (5 - 2 + 3 = 6), 2 from the front and 1 from the back (5 - 2 + 2 = 5), 1 from the front and 2 from the back (5 + 1 + 2 = **8**), and 3 from the back (3 + 1 + 2 = 6). The best total is **8**.

</details>

### Step 1: add up every choice

Take `k` items from the front and `B - k` from the back, for every k from 0 to B, adding each choice up from scratch.

````carousel

```python
# Step 1, the slow way. Take exactly B items from the two ends: k from the
# front and B - k from the back, for every k from 0 to B. Add up each
# choice from scratch and keep the best.
def best_pick(a, b):
    best, best_k, adds = None, 0, 0
    rows = []
    for k in range(b + 1):
        front = sum(a[:k])
        back = sum(a[len(a) - (b - k):]) if b - k else 0
        adds += b
        rows.append((k, front, back, front + back))
        if best is None or front + back > best:
            best, best_k = front + back, k
    return best, best_k, adds, rows


a = [5, -2, 3, 1, 2]
best, best_k, adds, rows = best_pick(a, 3)
print("list:", a, " B = 3")
print(" k  front  back  total")
for k, front, back, total in rows:
    print(f"{k:2d} {front:6d} {back:5d} {total:6d}")
print("best", best, "with", best_k, "from the front; items added:", adds)
b = 50000
print("for B = 50000 that would be", b * (b + 1), "items added")
```

```text
list: [5, -2, 3, 1, 2]  B = 3
 k  front  back  total
 0      0     6      6
 1      5     3      8
 2      3     2      5
 3      6     0      6
best 8 with 1 from the front; items added: 12
for B = 50000 that would be 2500050000 items added
```

<!-- slide -->

```javascript
// Step 1, the slow way. Take exactly B items from the two ends: k from the
// front and B - k from the back, for every k from 0 to B. Add up each
// choice from scratch and keep the best.
const sum = (xs) => xs.reduce((x, y) => x + y, 0);
const pad = (x, w) => String(x).padStart(w);

function bestPick(a, b) {
  let [best, bestK, adds] = [null, 0, 0];
  const rows = [];
  for (let k = 0; k <= b; k++) {
    const front = sum(a.slice(0, k));
    const back = b - k ? sum(a.slice(a.length - (b - k))) : 0;
    adds += b;
    rows.push([k, front, back, front + back]);
    if (best === null || front + back > best) {
      [best, bestK] = [front + back, k];
    }
  }
  return [best, bestK, adds, rows];
}

const a = [5, -2, 3, 1, 2];
const [best, bestK, adds, rows] = bestPick(a, 3);
console.log("list:", "[" + a.join(", ") + "]", " B = 3");
console.log(" k  front  back  total");
for (const [k, front, back, total] of rows) {
  console.log(pad(k, 2), pad(front, 6), pad(back, 5), pad(total, 6));
}
console.log("best", best, "with", bestK, "from the front;",
  "items added:", adds);
const b = 50000;
console.log("for B = 50000 that would be", b * (b + 1), "items added");
```

```text
list: [5, -2, 3, 1, 2]  B = 3
 k  front  back  total
 0      0     6      6
 1      5     3      8
 2      3     2      5
 3      6     0      6
best 8 with 1 from the front; items added: 12
for B = 50000 that would be 2500050000 items added
```

````

The table is the by-hand answer, k = 0 to 3. Each row adds up B items, and there are B + 1 rows: 12 additions here, and for B = 50,000 it is **2,500,050,000**.

### Step 2: move one item at a time

Look at two neighbouring choices. Going from "k from the front" to "k - 1 from the front, one more from the back" lets go of one front item and takes one more back item: the total changes by `+(the new back item) - (the front item let go)`. Two numbers. So start with all B from the front, and make B moves.

<!-- play: pick-sides -->
````carousel

```python
# Step 2, the finished version. Start with all B items from the front.
# Moving to "one fewer from the front, one more from the back" changes
# the total by +(the new back item) -(the front item let go): two
# numbers, not B. After B such moves every split has been seen.
# (The items NOT taken are one block of n - B in the middle; the best
# choice leaves the block with the smallest sum, the same thing seen
# from the other side.)
def best_pick(a, b):
    n = len(a)
    total = sum(a[:b])
    best, best_k, rows = total, b, [(b, total)]
    for k in range(b - 1, -1, -1):
        total += a[n - (b - k)] - a[k]
        rows.append((k, total))
        if total > best:
            best, best_k = total, k
    return best, best_k, rows


def middle_window(a, b):
    n = len(a)
    prefix = [0]
    for x in a:
        prefix.append(prefix[-1] + x)
    smallest = min(prefix[i + n - b] - prefix[i] for i in range(b + 1))
    return prefix[n] - smallest


def slow(a, b):
    return max(sum(a[:k]) + (sum(a[len(a) - (b - k):]) if b - k else 0)
               for k in range(b + 1))


a = [5, -2, 3, 1, 2]
best, best_k, rows = best_pick(a, 3)
print("list:", a, " B = 3")
for k, total in rows:
    print(f"{k} from the front, {3 - k} from the back: {total}")
print("best", best, "with", best_k, "from the front")

seed = 8
wrong = 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    n = 1 + seed % 12
    items = []
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 21 - 10)
    seed = (seed * 75 + 74) % 65537
    b = 1 + seed % n
    got = best_pick(items, b)[0]
    wrong += got != slow(items, b) or got != middle_window(items, b)
print("500 random lists against step 1 and the middle block:", wrong,
      "wrong")
print("for B = 50000: 50000 moves of two numbers each")
```

```text
list: [5, -2, 3, 1, 2]  B = 3
3 from the front, 0 from the back: 6
2 from the front, 1 from the back: 5
1 from the front, 2 from the back: 8
0 from the front, 3 from the back: 6
best 8 with 1 from the front
500 random lists against step 1 and the middle block: 0 wrong
for B = 50000: 50000 moves of two numbers each
```

<!-- slide -->

```javascript
// Step 2, the finished version. Start with all B items from the front.
// Moving to "one fewer from the front, one more from the back" changes
// the total by +(the new back item) -(the front item let go): two
// numbers, not B. After B such moves every split has been seen.
// (The items NOT taken are one block of n - B in the middle; the best
// choice leaves the block with the smallest sum, the same thing seen
// from the other side.)
const sum = (xs) => xs.reduce((x, y) => x + y, 0);

function bestPick(a, b) {
  const n = a.length;
  let total = sum(a.slice(0, b));
  let [best, bestK] = [total, b];
  const rows = [[b, total]];
  for (let k = b - 1; k >= 0; k--) {
    total += a[n - (b - k)] - a[k];
    rows.push([k, total]);
    if (total > best) [best, bestK] = [total, k];
  }
  return [best, bestK, rows];
}

function middleWindow(a, b) {
  const n = a.length;
  const prefix = [0];
  for (const x of a) prefix.push(prefix[prefix.length - 1] + x);
  let smallest = Infinity;
  for (let i = 0; i <= b; i++) {
    smallest = Math.min(smallest, prefix[i + n - b] - prefix[i]);
  }
  return prefix[n] - smallest;
}

function slow(a, b) {
  let best = -Infinity;
  for (let k = 0; k <= b; k++) {
    const back = b - k ? sum(a.slice(a.length - (b - k))) : 0;
    best = Math.max(best, sum(a.slice(0, k)) + back);
  }
  return best;
}

const a = [5, -2, 3, 1, 2];
const [best, bestK, rows] = bestPick(a, 3);
console.log("list:", "[" + a.join(", ") + "]", " B = 3");
for (const [k, total] of rows) {
  console.log(`${k} from the front, ${3 - k} from the back: ${total}`);
}
console.log("best", best, "with", bestK, "from the front");

let seed = 8;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const n = 1 + (seed % 12);
  const items = [];
  for (let q = 0; q < n; q++) {
    seed = (seed * 75 + 74) % 65537;
    items.push((seed % 21) - 10);
  }
  seed = (seed * 75 + 74) % 65537;
  const b = 1 + (seed % n);
  const got = bestPick(items, b)[0];
  if (got !== slow(items, b) || got !== middleWindow(items, b)) wrong++;
}
console.log("500 random lists against step 1 and the middle block:", wrong,
  "wrong");
console.log("for B = 50000: 50000 moves of two numbers each");
```

```text
list: [5, -2, 3, 1, 2]  B = 3
3 from the front, 0 from the back: 6
2 from the front, 1 from the back: 5
1 from the front, 2 from the back: 8
0 from the front, 3 from the back: 6
best 8 with 1 from the front
500 random lists against step 1 and the middle block: 0 wrong
for B = 50000: 50000 moves of two numbers each
```

````

The first row is 3 from the front, 6. Each move after it lets go of the last front item taken and takes the next item from the back: 6 - (3) + (2) = 5, then 5 - (-2) + (1) = 8, then 8 - 5 + 3 = 6. The best is 8, with 1 from the front. The check is step 1 on 500 random lists, and **also a third way**: the items **not** taken are one block of n - B items in the middle, so the best choice is the total of the list minus the **smallest block of n - B consecutive items**, which prefix sums give for every block. The two views agree. For B = 50,000 it is 50,000 moves of two numbers, and not 2,500,050,000 additions.

## The day's problems

- **Continuous Sum Query**: range updates with a difference array, on the site already. [Solve it](/practice/code/continuous-sum-query/).
- **Equilibrium index of an array**: the first index with equal sums on its two sides, on the site already. [Solve it](/practice/code/equilibrium-index/).
- **Max Sum Contiguous Subarray**: Kadane, on the site already. [Solve it](/practice/code/max-sum-contiguous-subarray/).
- **Flip** (new): flip one stretch of a binary string to get the most 1s, with the tie-break of the lecture. [Solve it](/practice/code/flip/).
- **Pick from both sides!** (new): exactly B items from the two ends, with the largest sum. [Solve it](/practice/code/pick-from-both-sides/).

## Which tool?

| The problem says | It is | Carry |
|---|---|---|
| add a value to every item in a range, many times | a difference array | marks at the two ends, then a running total |
| "equal sums on the two sides" | a prefix sum | the left sum, and the total |
| the best stretch ending at each index | a prefix sum | the smallest earlier prefix sum (or Kadane's `here`) |
| flip, or change, a stretch and count the effect | a sum of gains | +1 or -1 for each item, then the best stretch |
| items from the two ends | a front stretch and a back stretch | the total, moved one item at a time |
| a sum over a range, asked many times | two prefix sums | the prefix array, built once |

## A recipe

1. **Write the slow way and count what it adds up.** If it adds up the same items again and again, a prefix sum is the cure.
2. **Say what a stretch sum is:** `P[j + 1] - P[i]`. Most "stretch" problems become a question about pairs of prefix sums.
3. **Run it backwards for updates:** many range updates and one reading is a difference array.
4. **Turn the effect into numbers.** If an operation changes a count by a fixed amount for each item (a flip: +1 or -1), the best operation is the best stretch of those numbers.
5. **Carry instead of storing** when the loop reads the prefix array only at i and i + 1.
6. **Check against the slow way** on many small random inputs.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| A prefix array for n items | n + 1 entries, `P[0] = 0` | n entries: the first stretch has nothing to subtract |
| A range update `[first, last]` | `+coins` at `first`, `-coins` at `last + 1` | `-coins` at `last`: the last stall loses its gift |
| A difference array | size n + 1, so that `last + 1` exists | size n, and an error for a gift that reaches the end |
| Equilibrium index | `left == total - left - a[i]` | forgetting to take the item itself out of the right side |
| Equilibrium of an empty list | -1 (no index at all) | 0 |
| Best stretch with prefix sums | the smallest prefix among the EARLIER ones, `P[0]` to `P[j]` | the smallest of all: the stretch would end before it starts |
| Flip a binary string | +1 for a 0 and -1 for a 1 | counting the ones in the whole string again for each stretch |
| Flip with no 0 in the string | `[]`: the best gain is -1, not above 0 | flipping a single 1 |
| Items from both ends | exactly B items: k from the front and B - k from the back | taking fewer, or the same item twice (when B = n the front and the back meet) |

## Cheat sheet

| When you see | Think |
|---|---|
| "sum of a range, many queries" | prefix sums: `P[j + 1] - P[i]` |
| "add to a range, many updates" | difference array: `+` at the start, `-` after the end |
| "equal on the left and on the right" | carry the left sum; right is total - left - item |
| "maximum sum subarray" | Kadane, or the prefix sum minus the smallest earlier prefix |
| "flip a stretch to maximise" | +1 and -1 for each item, then the best stretch |
| "pick from both ends" | all from the front, then move one item at a time to the back |
| "stretch sums are asked many times" | build the prefix array once |

```mermaid
flowchart TD
  Q["A question about<br>stretches of an array"] --> W{"What kind?"}
  W -->|"sum of a range"| P["Prefix sums:<br>P[j+1] - P[i]"]
  W -->|"add to a range"| D["Difference array:<br>two marks a gift"]
  W -->|"equal sides"| E["Carry the left sum"]
  W -->|"best stretch"| K["Smallest earlier prefix<br>(or Kadane)"]
  W -->|"change a stretch"| F["Gain +1 / -1 per item,<br>then the best stretch"]
  W -->|"the two ends"| B["All from the front,<br>move one at a time"]
```

## Real-world examples

- **Ledgers and statements.** The balance column of an account is a prefix sum; the amount between two dates is the difference of two balances. Reconciling two ledgers is often a search for the date where the running totals first differ.
- **Bulk updates.** Giving a discount to a range of products, or reserving a range of seats or addresses many times, is a difference array. The marks are applied cheaply and the real values are read once at the end, as a spreadsheet's fill-down does.
- **Balanced splits.** Splitting a load, a payment or a shift so that two sides are equal is the equilibrium index.
- **Best window of a metric.** The best stretch of days in a trading series, and the stretch of a signal with the largest total, are the best stretch.
- **Toggling a range.** Turning a range of lights on and off, or reversing a range of a bit mask, changes the count by a gain per item, as Flip does.
- **Taking from either end.** A queue or a deque from which items may be taken at either end, a card game that takes from the top or the bottom of a pile, and a game of picking coins from the two ends of a row, all choose a split between the ends.

## Practice

### 1. A difference array by hand

There are 5 stalls. The gifts are [1, 3, 2] and [2, 5, 1], written `[first, last, coins]`. Write the array of marks (size 6) and the amounts.

<details>
<summary>Answer</summary>

The first gift marks +2 at index 0 and -2 at index 3. The second marks +1 at index 1 and -1 at index 5. The marks are **[2, 1, 0, -2, 0, -1]**. The running total is **[2, 3, 3, 1, 1]**: stall 1 holds 2, stall 2 holds 2 + 1, stall 3 the same, stall 4 holds 1 after the first gift stops, and stall 5 holds 1.

</details>

### 2. Equilibrium

Find the first equilibrium index of [1, 7, 3, 6, 5, 6].

<details>
<summary>Answer</summary>

**Index 3**: the left side is 1 + 7 + 3 = 11 and the right side is 5 + 6 = 11. The total is 28, and at index 3 the left sum is 11, so the right is 28 - 11 - 6 = 11.

</details>

### 3. The prefix minimum

For [4, -1, 2, -5, 3], write the prefix sums and find the best stretch as a difference.

<details>
<summary>Answer</summary>

The prefix sums are [0, 4, 3, 5, 0, 3]. The smallest earlier prefix sum is 0 at every index (all the prefixes are 0 or more), so `here` is 4, 3, 5, 0, 3 and the best is **5**, from index 0 to 2: [4, -1, 2].

</details>

### 4. Flip

Which stretch of `0110` should be flipped?

<details>
<summary>Answer</summary>

The numbers are [+1, -1, -1, +1]. The stretches with the largest sum, 1, are positions 1 to 1 and 4 to 4 (and positions 1 to 4 sum to 0). The smallest L is 1: **[1, 1]**. Flipping the first character gives `1110`, with 3 ones.

</details>

### 5. Nothing to flip

What does Flip give for `111`, and why?

<details>
<summary>Answer</summary>

**[]**. The numbers are [-1, -1, -1], so the largest sum of a stretch is -1, which is not above 0: every flip loses a 1.

</details>

### 6. Both ends

Take 4 items from the ends of [2, 9, -4, 1, 7, 3]. Write the total for each split and the best.

<details>
<summary>Answer</summary>

4 from the front: 2 + 9 - 4 + 1 = 8. Then each move: 8 - 1 + 3 = **10** (3 from the front, 1 from the back); 10 - (-4) + 7 = **21** (2 from the front, 2 from the back); 21 - 9 + 1 = **13**; 13 - 2 + (-4) = **7**. The best is **21**, with 2 from the front and 2 from the back: 2 + 9 + 7 + 3.

</details>

### 7. The middle block

For the same list and B = 4, find the best total again by the middle block.

<details>
<summary>Answer</summary>

The total of the list is 18, and the middle block has n - B = 2 items. There are B + 1 = 5 places for a block of two consecutive items: [2, 9] = 11, [9, -4] = 5, [-4, 1] = -3, [1, 7] = 8 and [7, 3] = 10. The smallest is -3, so the best is 18 - (-3) = **21**, the same.

</details>

### 8. The empty and the single

What does the equilibrium function give for [] and for [5]?

<details>
<summary>Answer</summary>

**-1** for the empty list (there is no index), and **0** for [5]: both sides of the only item are empty, and 0 = 0.

</details>

## Project: a prefix-sum toolkit

1. Write `prefix(a)`, `range_sum(prefix, i, j)` and `apply_updates(n, updates)` (the difference array), and test them against the slow versions on 1,000 random inputs.
2. Make the difference array **two-dimensional**: add a value to a rectangle of a grid with four marks, and read the result with prefix sums along rows and then columns. (The next lecture does this for sums.)
3. Write `equilibrium_all(a)` that returns **every** equilibrium index. Is there ever more than one?
4. Write the best stretch with a **length limit** (at least L items): carry the smallest prefix sum among those at least L positions back.
5. Generalise Flip to a **count of flips**: at most two stretches. (Hint: carry the best total after 0, 1 and 2 stretches.)
6. A challenge: Pick from both sides with **three** places to take from: the front, the back and a fixed middle stretch.
7. A challenge: the **maximum sum of a circular subarray**, as the larger of the best stretch and the total minus the worst stretch.

## Interview questions

> [!interview] "Apply many range updates to an array, and print the array."
> A difference array. For each update `[first, last, value]` add `value` at `first` and subtract it at `last + 1` (size n + 1), then one running total gives every item. O(updates + n), against O(updates × range length).

> [!interview] "Find the index where the sum on the left equals the sum on the right."
> Carry `left`, and compute the right as `total - left - a[i]`. Return the first index where they match, or -1. O(n) time and O(1) memory. Say what an empty list and a list of one return.

> [!interview] "Maximum sum subarray, two ways."
> Kadane: carry the best sum ending here. Prefix sums: the best stretch ending at j is `P[j + 1]` minus the smallest earlier prefix sum, so carry that minimum. They are the same rule.

> [!interview] "Flip a substring of a binary string to maximise the ones."
> Give each 0 the value +1 and each 1 the value -1. Flipping a stretch changes the count of ones by the sum of its values, so the best stretch is the one with the largest sum: Kadane. If the largest sum is not above 0 there is nothing to improve.

> [!interview] "Pick exactly B items from the two ends of an array to maximise the sum."
> Start with the sum of the first B. Then move one item at a time from the front to the back: the total changes by the new back item minus the front item let go. Keep the best. O(B). Equivalently, the answer is the total minus the smallest block of n - B consecutive items.

## Quiz

1. A gift `[2, 4, 5]` is marked in a difference array with `marks[first - 1] += coins` and `marks[last] -= coins` (the stalls are numbered from 1, the array from 0). Where does its `-5` go?
   - A) index 3
   - B) index 4
   - C) index 5
   - D) index 1
2. What is the equilibrium index of [2, 3, 1, 4, 5, 1]?
   - A) 2
   - B) 3
   - C) 4
   - D) there is none
3. The prefix sums of a list are [0, 2, -1, 3, 1]. What is the sum of the items a[1], a[2] and a[3]?
   - A) -1
   - B) 1
   - C) 3
   - D) -3
4. In Flip, what number does a 1 get, when the best stretch to flip is the stretch with the largest sum?
   - A) +1
   - B) 0
   - C) -1
   - D) -2
5. From [4, 1, 2, 9], taking 2 items from the two ends, which total is best?
   - A) 13
   - B) 5
   - C) 10
   - D) 6
6. Taking B = 3 items from a list of 10, how many different splits (k from the front, B - k from the back) are there?
   - A) 3
   - B) 4
   - C) 10
   - D) 7

<details>
<summary>Show Answer Key</summary>

1. **B**: the gift stops after stall 4, and `marks[last]` is `marks[4]`. (Index 1 holds the `+5`, at `first - 1`.)
2. **B**: the total is 16. At index 3 the left side is 2 + 3 + 1 = 6 and the right side is 5 + 1 = 6.
3. **A**: `P[4] - P[1]` = 1 - 2 = -1. (`P[3] - P[1]` = 1 would leave out the last item.)
4. **C**: a 1 becomes a 0, one fewer.
5. **A**: the choices are 4 + 1 = 5 (both from the front), 4 + 9 = 13 (one from each end) and 2 + 9 = 11 (both from the back); the best is 13.
6. **B**: k = 0, 1, 2, 3: four splits.

</details>

For more practice, take the full quiz set [Arrays: prefix sums in disguise](/practice/quiz/arrays-prefix-sums-in-disguise/) (16 questions).

## Glossary

- **Prefix sum:** the sum of the first i items; a list of them is the list of running totals.
- **Difference array:** an array of marks (`+` at the start of a range, `-` after its end) whose running total gives the final values; the prefix sum run backwards.
- **Running total:** the sum so far, carried along a loop.
- **Equilibrium index:** an index whose left side and right side have equal sums.
- **Stretch:** consecutive items of a list.
- **Gain:** the change that one item makes to a count when an operation is done on it, such as +1 for a 0 that is flipped.
- **Split:** the choice of how many items come from the front, the rest coming from the back.
- **Middle block:** the consecutive items that are not taken when items are taken from the two ends.

## Practice problems for this lecture

The problem map sets 5 coding problems for this lecture's day. Three are on the site already, from the lectures on prefix sums and subarrays, and two are new:

| Problem | Level | |
|---|---|---|
| Continuous Sum Query: many range updates, one reading | Intermediate | [Solve it now](/practice/code/continuous-sum-query/) |
| Equilibrium index of an array: equal sums on the two sides | Intermediate | [Solve it now](/practice/code/equilibrium-index/) |
| Max Sum Contiguous Subarray: Kadane's algorithm | Intermediate | [Solve it now](/practice/code/max-sum-contiguous-subarray/) |
| Flip: flip one stretch of a binary string for the most ones | Beginner | [Solve it now](/practice/code/flip/) |
| Pick from both sides!: B items from the two ends | Beginner | [Solve it now](/practice/code/pick-from-both-sides/) |

The tests check the answers, not the method. Write the slow way first and check the fast one against it on small inputs. For a practice quiz, take [Arrays: prefix sums in disguise](/practice/quiz/arrays-prefix-sums-in-disguise/) (16 questions).

## Go deeper on the site

- [Prefix Sums and Carry Forward 1](../../02-problem-solving-foundations-1/08-prefix-sums-and-carry-forward-1/README.md): the prefix sum, the difference array and carry forward
- [Prefix Sums and Carry Forward 2](../../02-problem-solving-foundations-1/09-prefix-sums-and-carry-forward-2/README.md): windows and counting by pairing prefixes
- [Subarrays](../../02-problem-solving-foundations-1/07-subarrays/README.md): Kadane's algorithm and the contribution technique
- [Arrays 1](../01-arrays-1/README.md): the best stretch with its range, and the other one-pass ideas
- The [problem map](/practice/problem-map/#lecture-32): this lecture's place in the program

## Further reading & sources

- [Prefix sum](https://en.wikipedia.org/wiki/Prefix_sum) (Wikipedia) - the definition as a second sequence of running totals, and the note that the inverses of prefix sums are finite difference operators, which is what the difference array is.
- [itertools.accumulate](https://docs.python.org/3/library/itertools.html#itertools.accumulate) (Python documentation) - an iterator of accumulated sums: `accumulate([1, 2, 3, 4, 5])` gives 1, 3, 6, 10, 15, which is a prefix sum; a different function, such as `max`, gives other running results.
- [Maximum subarray problem](https://en.wikipedia.org/wiki/Maximum_subarray_problem) (Wikipedia) - Kadane's algorithm in O(n) time and O(1) space, the best subarray ending at each position, and the versions with and without an empty subarray.

## Next
