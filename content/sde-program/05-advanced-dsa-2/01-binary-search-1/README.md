# Binary Search 1

<!-- hero: search -->
**Track 05: Advanced DSA 2 · Lecture 45 of 182 · Day 46** · Prerequisites: [Problem Solving 3](../../03-problem-solving-foundations-2/13-problem-solving-3/README.md) (lecture 29): the off-by-one slips of a binary search for an insert position; [Time Complexity 1](../../02-problem-solving-foundations-1/04-time-complexity-1/README.md) (lecture 7): halving and the logarithm; [Sorting 3](../../04-advanced-dsa-1/14-sorting-3/README.md) (lecture 44): what a sorted list gives you

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/05-advanced-dsa-2/01-binary-search-1.pdf) (9 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Binary search:** in a sorted list, look at the middle item and throw away the half that cannot hold the target. A list of 100,000 takes at most 17 looks, where reading from the left takes up to 100,000. Each look halves what is left, so a billion items need 30.
> 2. **The first place not smaller than x:** the answers to "is `a[i] >= x`?" run no, no, ..., no, yes, yes, ..., yes down a sorted list, and halving finds where they turn. That one loop is Sorted Insert Position, and with `>` instead of `>=` it ends a run of repeated values: Search for a Range is two of them, 34 looks for 100,000 items.
> 3. **Single element:** in a sorted list with every value twice but one, the pairs `(0, 1), (2, 3), ...` match before the single item and are shifted by one after it. Halve over the pair numbers, asking "does pair `mid` match?": 16 looks for 99,999 items.
> 4. **A peak:** look at `a[mid]` and `a[mid + 1]`. If the list climbs there, a peak is to the right; if not, at `mid` or to its left. The list does not have to be sorted: the comparison tells which half must hold a peak. 16 looks for 100,000 items.
> 5. **A matrix as one list:** when each row starts after the last number of the row before, reading it row by row gives one sorted list. Place `k` is row `k // m`, column `k % m`: 20 looks for a million cells, with no copy.

## Roadmap

Every algorithm of the last two tracks looked at the whole input. This one does not: it throws half of the input away with every look. That is possible when the list is **sorted** (lecture 44 gave you the way to get one), and the price is that the loop is easy to get wrong by one place. The track so far showed you the slip, in [Problem Solving 3](../../03-problem-solving-foundations-2/13-problem-solving-3/README.md), and this lecture builds the loops so that the slips do not happen: one rule for what `lo` and `hi` mean, and the same loop for every problem.

Each problem is taught the same way as in the last lectures, so that you can find the next one yourself: **by hand** on a tiny input, then **the slow way** with its cost counted, then **one change at a time**, each step checked against the step before on random inputs.

The five problems of the day are all new on the site: [Sorted Insert Position](/practice/code/sorted-insert-position/), [Search for a Range](/practice/code/search-for-a-range/), [Single Element in Sorted Array](/practice/code/single-element-in-sorted-array/), [Find a peak element](/practice/code/find-a-peak-element/) and [Matrix Search](/practice/code/matrix-search/). The plain search for a value, [Binary Search](/practice/code/binary-search/), is on the site already. The problem map gives a one-line description of each and not its statement, so the statements on the site are our own. The rotated list, the square root and the other searches of the next two lectures follow in [Binary Search 2](../02-binary-search-2/README.md).

After this lecture you will be able to:

- search a sorted list by halving, and say how many looks it takes
- find the first place that is not smaller than a value, and use it for insert positions and for the first and last place of a value
- see when a list has a "no, no, yes, yes" shape that halving can search, even though it is not a list of numbers in order
- find a peak, the single item and a number in a sorted matrix, each in O(log n)

> [!key] A binary search throws half of a sorted list away with every look, so n items take at most about log2(n) + 1 looks: 17 for 100,000 and 30 for a billion. Its most useful form finds the first place where a yes/no question turns from no to yes (the first item not smaller than x), with `lo = 0` and `hi = n` and the loop `while lo < hi`. Insert position, the first and last place of a value, the single item of pairs, a peak and a sorted matrix all use it.

## A puzzle: guess the number

A friend thinks of a whole number from 1 to 100 and answers each guess with "higher", "lower" or "yes". How many guesses do you need to be sure? Guess 50: either 50 numbers are left or you are done. Guess the middle of what is left, again and again, and the numbers left after each guess are at most **50, 25, 12, 6, 3, 1, 0**: **7 guesses** in the worst case, because 2⁷ = 128 is more than 100 and 2⁶ = 64 is not. Guessing 1, 2, 3, ... would take 100. A binary search is this game played on a sorted list: every look at an item answers "is the target higher, lower or here?".

## Binary Search: find a value in a sorted list

[Binary Search](/practice/code/binary-search/): given a sorted list and a target, return the place of the target, or -1. It is on the site already, and it is the loop that the rest of the lecture bends.

### By hand

The list is `[2, 5, 8, 12, 16, 23, 38, 56, 72, 91]` and the target is 23. Which items would you look at, in which order, to find it with the fewest looks?

<details>
<summary>Answer</summary>

Look at the **middle**, 16 (place 4): it is smaller than 23, so 23 is to its right, if it is there at all, and places 0 to 4 are out. Of places 5 to 9, look at the middle, 56 (place 7): bigger, so places 7 to 9 are out. Of places 5 to 6, look at 23 (place 5): found. **3 looks**, where reading from the left takes 6.

</details>

### Step 1: the slow way

Read from the left. The list is sorted, so the search can stop as soon as it meets an item bigger than the target. Count the items looked at.

````carousel

```python
# Step 1, the slow way: look at the items from the left, one by one.
# The list is sorted, so the search can stop as soon as an item is
# bigger than the target. It returns the place (or -1) and the number
# of items it looked at.
def find_scan(a, target):
    looks = 0
    for i in range(len(a)):
        looks += 1
        if a[i] == target:
            return i, looks
        if a[i] > target:
            return -1, looks
    return -1, looks


a = [2, 5, 8, 12, 16, 23, 38, 56, 72, 91]
for target in (23, 24, 2, 91):
    place, looks = find_scan(a, target)
    print(f"target {target}: place {place}, {looks} looks")

big = list(range(0, 200000, 2))
for target in (0, 99998, 199998, 7):
    place, looks = find_scan(big, target)
    print(f"100,000 items, target {target}: place {place}, {looks} looks")
```

```text
target 23: place 5, 6 looks
target 24: place -1, 7 looks
target 2: place 0, 1 looks
target 91: place 9, 10 looks
100,000 items, target 0: place 0, 1 looks
100,000 items, target 99998: place 49999, 50000 looks
100,000 items, target 199998: place 99999, 100000 looks
100,000 items, target 7: place -1, 5 looks
```

<!-- slide -->

```javascript
// Step 1, the slow way: look at the items from the left, one by one.
// The list is sorted, so the search can stop as soon as an item is
// bigger than the target. It returns the place (or -1) and the number
// of items it looked at.
function findScan(a, target) {
  let looks = 0;
  for (let i = 0; i < a.length; i++) {
    looks += 1;
    if (a[i] === target) return [i, looks];
    if (a[i] > target) return [-1, looks];
  }
  return [-1, looks];
}

const a = [2, 5, 8, 12, 16, 23, 38, 56, 72, 91];
for (const target of [23, 24, 2, 91]) {
  const [place, looks] = findScan(a, target);
  console.log(`target ${target}: place ${place}, ${looks} looks`);
}

const big = Array.from({ length: 100000 }, (_, i) => 2 * i);
for (const target of [0, 99998, 199998, 7]) {
  const [place, looks] = findScan(big, target);
  console.log(`100,000 items, target ${target}: place ${place}, `
    + `${looks} looks`);
}
```

```text
target 23: place 5, 6 looks
target 24: place -1, 7 looks
target 2: place 0, 1 looks
target 91: place 9, 10 looks
100,000 items, target 0: place 0, 1 looks
100,000 items, target 99998: place 49999, 50000 looks
100,000 items, target 199998: place 99999, 100000 looks
100,000 items, target 7: place -1, 5 looks
```

````

For `[2, 5, 8, 12, 16, 23, 38, 56, 72, 91]` the target 23 takes 6 looks and the absent 24 takes 7. For 100,000 items the worst target, the last one, takes **100,000 looks**; a target that is not there can stop early (7 is below 8, so it takes 5). The cost is O(n), and it does not use the one thing we know about the list.

### Step 2: look at the middle

The list is sorted, so one look at the middle item answers three questions at once. If it is the target, stop. If it is **smaller**, every item to its left is smaller too, so the target is not there: throw away the middle and everything before it. If it is **bigger**, throw away the middle and everything after it. `lo` and `hi` are the places still possible, both included, and the loop runs while there is something left (`lo <= hi`).

<!-- play: binary-halving -->
````carousel

```python
# Step 2, the finished version: look at the middle item. If it is the
# target, done. If it is smaller, the target (if it is there at all) is
# to its right, so lo moves past it. If it is bigger, hi moves before it.
# Each look throws away half of what is left. Checked against step 1.
def find_halving(a, target, trace=False):
    lo, hi = 0, len(a) - 1
    looks = 0
    while lo <= hi:
        mid = (lo + hi) // 2
        looks += 1
        if trace:
            print(f"  lo {lo}, hi {hi}, mid {mid}: a[{mid}] = {a[mid]}")
        if a[mid] == target:
            return mid, looks
        if a[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1, looks


def find_scan(a, target):
    for i in range(len(a)):
        if a[i] == target:
            return i
        if a[i] > target:
            return -1
    return -1


a = [2, 5, 8, 12, 16, 23, 38, 56, 72, 91]
print("target 23 in", a)
place, looks = find_halving(a, 23, trace=True)
print(f"place {place} after {looks} looks")
print("target 24:")
place, looks = find_halving(a, 24, trace=True)
print(f"place {place} after {looks} looks")

big = list(range(0, 200000, 2))
for target in (0, 99998, 199998, 7):
    place, looks = find_halving(big, target)
    print(f"100,000 items, target {target}: place {place}, {looks} looks")

seed = 3
wrong = 0
for _ in range(300):
    size = 0
    values = []
    seed = (seed * 75 + 74) % 65537
    size = seed % 14
    for _ in range(size):
        seed = (seed * 75 + 74) % 65537
        values.append(seed % 30)
    values = sorted(set(values))
    for target in range(-1, 31):
        if find_halving(values, target)[0] != find_scan(values, target):
            wrong += 1
print(f"300 random lists, every target from -1 to 30, against "
      f"step 1: {wrong} wrong")
```

```text
target 23 in [2, 5, 8, 12, 16, 23, 38, 56, 72, 91]
  lo 0, hi 9, mid 4: a[4] = 16
  lo 5, hi 9, mid 7: a[7] = 56
  lo 5, hi 6, mid 5: a[5] = 23
place 5 after 3 looks
target 24:
  lo 0, hi 9, mid 4: a[4] = 16
  lo 5, hi 9, mid 7: a[7] = 56
  lo 5, hi 6, mid 5: a[5] = 23
  lo 6, hi 6, mid 6: a[6] = 38
place -1 after 4 looks
100,000 items, target 0: place 0, 16 looks
100,000 items, target 99998: place 49999, 1 looks
100,000 items, target 199998: place 99999, 17 looks
100,000 items, target 7: place -1, 17 looks
300 random lists, every target from -1 to 30, against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: look at the middle item. If it is the
// target, done. If it is smaller, the target (if it is there at all) is
// to its right, so lo moves past it. If it is bigger, hi moves before it.
// Each look throws away half of what is left. Checked against step 1.
function findHalving(a, target, trace = false) {
  let lo = 0;
  let hi = a.length - 1;
  let looks = 0;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    looks += 1;
    if (trace) {
      console.log(`  lo ${lo}, hi ${hi}, mid ${mid}: `
        + `a[${mid}] = ${a[mid]}`);
    }
    if (a[mid] === target) return [mid, looks];
    if (a[mid] < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return [-1, looks];
}

function findScan(a, target) {
  for (let i = 0; i < a.length; i++) {
    if (a[i] === target) return i;
    if (a[i] > target) return -1;
  }
  return -1;
}

const a = [2, 5, 8, 12, 16, 23, 38, 56, 72, 91];
console.log("target 23 in [" + a.join(", ") + "]");
let [place, looks] = findHalving(a, 23, true);
console.log(`place ${place} after ${looks} looks`);
console.log("target 24:");
[place, looks] = findHalving(a, 24, true);
console.log(`place ${place} after ${looks} looks`);

const big = Array.from({ length: 100000 }, (_, i) => 2 * i);
for (const target of [0, 99998, 199998, 7]) {
  [place, looks] = findHalving(big, target);
  console.log(`100,000 items, target ${target}: place ${place}, `
    + `${looks} looks`);
}

let seed = 3;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  let values = [];
  seed = (seed * 75 + 74) % 65537;
  const size = seed % 14;
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    values.push(seed % 30);
  }
  values = [...new Set(values)].sort((x, y) => x - y);
  for (let target = -1; target <= 30; target++) {
    const got = findHalving(values, target)[0];
    if (got !== findScan(values, target)) wrong += 1;
  }
}
console.log("300 random lists, every target from -1 to 30, against "
  + `step 1: ${wrong} wrong`);
```

```text
target 23 in [2, 5, 8, 12, 16, 23, 38, 56, 72, 91]
  lo 0, hi 9, mid 4: a[4] = 16
  lo 5, hi 9, mid 7: a[7] = 56
  lo 5, hi 6, mid 5: a[5] = 23
place 5 after 3 looks
target 24:
  lo 0, hi 9, mid 4: a[4] = 16
  lo 5, hi 9, mid 7: a[7] = 56
  lo 5, hi 6, mid 5: a[5] = 23
  lo 6, hi 6, mid 6: a[6] = 38
place -1 after 4 looks
100,000 items, target 0: place 0, 16 looks
100,000 items, target 99998: place 49999, 1 looks
100,000 items, target 199998: place 99999, 17 looks
100,000 items, target 7: place -1, 17 looks
300 random lists, every target from -1 to 30, against step 1: 0 wrong
```

````

For the target 23 the three looks are the places 4, 7 and 5, as you found by hand. For 24 (not there) a fourth look at place 6 leaves `lo` past `hi`, so the answer is -1. For 100,000 items the last target takes **17 looks** (the first takes 16, the middle one 1 and an absent target 17). The number of looks is the number of times the list can be halved before nothing is left, ⌊log2(n)⌋ + 1 at most:

| Items | Looks at most |
|---|---|
| 10 | 4 |
| 1,000 | 10 |
| 100,000 | 17 |
| 1,000,000 | 20 |
| 1,000,000,000 | 30 |
| 10¹⁸ | 60 |

The first target of the 100,000 items shows the honest side: reading from the left finds it in 1 look, and the binary search needs 16. The binary search wins on the worst case, and it wins by a larger factor as the list grows.

## Sorted Insert Position: the first place not smaller

[Sorted Insert Position](/practice/code/sorted-insert-position/): in a sorted list, return the place where the target is, or the place where it would be inserted to keep the list sorted. This is a different question from the last one: it always has an answer, and it is the form of binary search that the rest of the lecture uses.

### By hand

For `[1, 3, 5, 6]` give the answer for the targets 5, 2, 7 and 0.

<details>
<summary>Answer</summary>

**2** for 5 (it is at place 2), **1** for 2 (between 1 and 3, so it goes at place 1), **4** for 7 (after every item, one past the end) and **0** for 0 (before every item). In each case the answer is the place of the **first item that is not smaller than the target**, or the end of the list if there is none.

</details>

### Step 1: the slow way

Walk from the left to the first item that is not smaller than the target. The list is sorted, so every item before it is smaller and every item after it is not smaller.

````carousel

```python
# Step 1, the slow way: Sorted Insert Position. Walk from the left to the
# first item that is not smaller than the target: that is the place where
# the target is, or where it would be put to keep the list sorted. If
# every item is smaller, the place is the end of the list.
def insert_scan(a, target):
    looks = 0
    for i in range(len(a)):
        looks += 1
        if a[i] >= target:
            return i, looks
    return len(a), looks


a = [1, 3, 5, 6]
for target in (5, 2, 7, 0):
    place, looks = insert_scan(a, target)
    print(f"{a} target {target}: place {place}, {looks} looks")

big = list(range(0, 200000, 2))
for target in (0, 99999, 199999):
    place, looks = insert_scan(big, target)
    print(f"100,000 items, target {target}: place {place}, {looks} looks")
```

```text
[1, 3, 5, 6] target 5: place 2, 3 looks
[1, 3, 5, 6] target 2: place 1, 2 looks
[1, 3, 5, 6] target 7: place 4, 4 looks
[1, 3, 5, 6] target 0: place 0, 1 looks
100,000 items, target 0: place 0, 1 looks
100,000 items, target 99999: place 50000, 50001 looks
100,000 items, target 199999: place 100000, 100000 looks
```

<!-- slide -->

```javascript
// Step 1, the slow way: Sorted Insert Position. Walk from the left to the
// first item that is not smaller than the target: that is the place where
// the target is, or where it would be put to keep the list sorted. If
// every item is smaller, the place is the end of the list.
function insertScan(a, target) {
  let looks = 0;
  for (let i = 0; i < a.length; i++) {
    looks += 1;
    if (a[i] >= target) return [i, looks];
  }
  return [a.length, looks];
}

const a = [1, 3, 5, 6];
for (const target of [5, 2, 7, 0]) {
  const [place, looks] = insertScan(a, target);
  console.log(`[${a.join(", ")}] target ${target}: place ${place}, `
    + `${looks} looks`);
}

const big = Array.from({ length: 100000 }, (_, i) => 2 * i);
for (const target of [0, 99999, 199999]) {
  const [place, looks] = insertScan(big, target);
  console.log(`100,000 items, target ${target}: place ${place}, `
    + `${looks} looks`);
}
```

```text
[1, 3, 5, 6] target 5: place 2, 3 looks
[1, 3, 5, 6] target 2: place 1, 2 looks
[1, 3, 5, 6] target 7: place 4, 4 looks
[1, 3, 5, 6] target 0: place 0, 1 looks
100,000 items, target 0: place 0, 1 looks
100,000 items, target 99999: place 50000, 50001 looks
100,000 items, target 199999: place 100000, 100000 looks
```

````

For 100,000 items an insert position at the end takes **100,000 looks**; 99,999 sits in the middle and takes 50,001.

### Step 2: where the answers turn

Write next to each item the answer to "is it **not smaller** than the target?". For the target 5 in `[1, 3, 5, 6]`: no, no, yes, yes. In a sorted list the answers are always some "no" items followed by some "yes" items, so what we are looking for is the **turning point**, and halving can find it: look at the middle item. If the answer is **yes**, the turning point is at the middle or before it (`hi = mid`). If **no**, it is after the middle (`lo = mid + 1`). `[lo, hi]` always holds the turning point, and now `hi` starts at `len(a)`, one past the last place, because "every item is smaller" puts the turn at the end. The loop is `while lo < hi`, and it ends with `lo == hi`, which is the answer.

````carousel

```python
# Step 2, the finished version: the question "is a[i] >= target?" has the
# answer no, no, ..., no, yes, yes, ..., yes down the list, so the place
# we want is where the answers turn from no to yes, and halving finds a
# turning point. [lo, hi] holds it: hi starts at len(a), because "every
# item is smaller" puts the turning point at the end. If a[mid] is not
# smaller than the target, the turn is at mid or before (hi = mid);
# otherwise it is after mid (lo = mid + 1). Checked against step 1.
def insert_position(a, target, trace=False):
    lo, hi = 0, len(a)
    looks = 0
    while lo < hi:
        mid = (lo + hi) // 2
        looks += 1
        yes = a[mid] >= target
        if trace:
            print(f"  lo {lo}, hi {hi}, mid {mid}: a[{mid}] = {a[mid]}, "
                  f"{'yes' if yes else 'no'}")
        if yes:
            hi = mid
        else:
            lo = mid + 1
    return lo, looks


def insert_scan(a, target):
    for i in range(len(a)):
        if a[i] >= target:
            return i
    return len(a)


a = [1, 3, 5, 6]
for target in (5, 2, 7, 0):
    print(f"target {target}:")
    place, looks = insert_position(a, target, trace=True)
    print(f"place {place} after {looks} looks")

big = list(range(0, 200000, 2))
for target in (0, 99999, 199999):
    place, looks = insert_position(big, target)
    print(f"100,000 items, target {target}: place {place}, {looks} looks")

seed = 5
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    values = []
    for _ in range(seed % 14):
        seed = (seed * 75 + 74) % 65537
        values.append(seed % 12)
    values.sort()
    for target in range(-1, 13):
        got = insert_position(values, target)[0]
        if got != insert_scan(values, target):
            wrong += 1
print(f"300 random lists with repeats, every target from -1 to 12, "
      f"against step 1: {wrong} wrong")
```

```text
target 5:
  lo 0, hi 4, mid 2: a[2] = 5, yes
  lo 0, hi 2, mid 1: a[1] = 3, no
place 2 after 2 looks
target 2:
  lo 0, hi 4, mid 2: a[2] = 5, yes
  lo 0, hi 2, mid 1: a[1] = 3, yes
  lo 0, hi 1, mid 0: a[0] = 1, no
place 1 after 3 looks
target 7:
  lo 0, hi 4, mid 2: a[2] = 5, no
  lo 3, hi 4, mid 3: a[3] = 6, no
place 4 after 2 looks
target 0:
  lo 0, hi 4, mid 2: a[2] = 5, yes
  lo 0, hi 2, mid 1: a[1] = 3, yes
  lo 0, hi 1, mid 0: a[0] = 1, yes
place 0 after 3 looks
100,000 items, target 0: place 0, 17 looks
100,000 items, target 99999: place 50000, 16 looks
100,000 items, target 199999: place 100000, 16 looks
300 random lists with repeats, every target from -1 to 12, against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: the question "is a[i] >= target?" has the
// answer no, no, ..., no, yes, yes, ..., yes down the list, so the place
// we want is where the answers turn from no to yes, and halving finds a
// turning point. [lo, hi] holds it: hi starts at len(a), because "every
// item is smaller" puts the turning point at the end. If a[mid] is not
// smaller than the target, the turn is at mid or before (hi = mid);
// otherwise it is after mid (lo = mid + 1). Checked against step 1.
function insertPosition(a, target, trace = false) {
  let lo = 0;
  let hi = a.length;
  let looks = 0;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    looks += 1;
    const yes = a[mid] >= target;
    if (trace) {
      console.log(`  lo ${lo}, hi ${hi}, mid ${mid}: a[${mid}] = `
        + `${a[mid]}, ${yes ? "yes" : "no"}`);
    }
    if (yes) hi = mid;
    else lo = mid + 1;
  }
  return [lo, looks];
}

function insertScan(a, target) {
  for (let i = 0; i < a.length; i++) {
    if (a[i] >= target) return i;
  }
  return a.length;
}

const a = [1, 3, 5, 6];
for (const target of [5, 2, 7, 0]) {
  console.log(`target ${target}:`);
  const [place, looks] = insertPosition(a, target, true);
  console.log(`place ${place} after ${looks} looks`);
}

const big = Array.from({ length: 100000 }, (_, i) => 2 * i);
for (const target of [0, 99999, 199999]) {
  const [place, looks] = insertPosition(big, target);
  console.log(`100,000 items, target ${target}: place ${place}, `
    + `${looks} looks`);
}

let seed = 5;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const values = [];
  const size = seed % 14;
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    values.push(seed % 12);
  }
  values.sort((x, y) => x - y);
  for (let target = -1; target <= 12; target++) {
    const got = insertPosition(values, target)[0];
    if (got !== insertScan(values, target)) wrong += 1;
  }
}
console.log("300 random lists with repeats, every target from -1 to 12, "
  + `against step 1: ${wrong} wrong`);
```

```text
target 5:
  lo 0, hi 4, mid 2: a[2] = 5, yes
  lo 0, hi 2, mid 1: a[1] = 3, no
place 2 after 2 looks
target 2:
  lo 0, hi 4, mid 2: a[2] = 5, yes
  lo 0, hi 2, mid 1: a[1] = 3, yes
  lo 0, hi 1, mid 0: a[0] = 1, no
place 1 after 3 looks
target 7:
  lo 0, hi 4, mid 2: a[2] = 5, no
  lo 3, hi 4, mid 3: a[3] = 6, no
place 4 after 2 looks
target 0:
  lo 0, hi 4, mid 2: a[2] = 5, yes
  lo 0, hi 2, mid 1: a[1] = 3, yes
  lo 0, hi 1, mid 0: a[0] = 1, yes
place 0 after 3 looks
100,000 items, target 0: place 0, 17 looks
100,000 items, target 99999: place 50000, 16 looks
100,000 items, target 199999: place 100000, 16 looks
300 random lists with repeats, every target from -1 to 12, against step 1: 0 wrong
```

````

The traces show every case of the by-hand step: the target 7 ends at place 4 after "no, no", and the target 0 ends at place 0 after "yes, yes, yes". Compared with step 1 on 300 random lists with repeated values and every target, **0 are wrong**. For 100,000 items the worst case takes **17 looks**, not 100,000. This loop (`lo = 0`, `hi = n`, `while lo < hi`, `hi = mid` when the answer is yes) is the one to learn; Python's `bisect_left` is exactly this question, and the ladders below use it again.

## Search for a Range: the first and the last place

[Search for a Range](/practice/code/search-for-a-range/): a sorted list may repeat a value. Return the first and the last place of the target, or `[-1, -1]` if it is not there.

### By hand

For `[5, 7, 7, 8, 8, 10]` give the range of 8 and the range of 6.

<details>
<summary>Answer</summary>

8 stands at places 3 and 4, so **[3, 4]**. 6 is not in the list, so **[-1, -1]**.

</details>

### Step 1: the slow way

Walk the whole list and note the first and the last place the target is seen.

````carousel

```python
# Step 1, the slow way: Search for a Range. A sorted list can repeat a
# value. Find the first and the last place of the target, or [-1, -1].
# Walk the whole list and note the first and the last place it is seen:
# n looks, even though the list is sorted.
def range_scan(a, target):
    first, last = -1, -1
    for i in range(len(a)):
        if a[i] == target:
            if first == -1:
                first = i
            last = i
    return [first, last], len(a)


a = [5, 7, 7, 8, 8, 10]
for target in (8, 6, 5, 10):
    answer, looks = range_scan(a, target)
    print(f"{a} target {target}: {answer}, {looks} looks")

big = [k // 3 for k in range(100000)]
answer, looks = range_scan(big, 500)
print(f"100,000 items, target 500: {answer}, {looks} looks")
```

```text
[5, 7, 7, 8, 8, 10] target 8: [3, 4], 6 looks
[5, 7, 7, 8, 8, 10] target 6: [-1, -1], 6 looks
[5, 7, 7, 8, 8, 10] target 5: [0, 0], 6 looks
[5, 7, 7, 8, 8, 10] target 10: [5, 5], 6 looks
100,000 items, target 500: [1500, 1502], 100000 looks
```

<!-- slide -->

```javascript
// Step 1, the slow way: Search for a Range. A sorted list can repeat a
// value. Find the first and the last place of the target, or [-1, -1].
// Walk the whole list and note the first and the last place it is seen:
// n looks, even though the list is sorted.
function rangeScan(a, target) {
  let first = -1;
  let last = -1;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === target) {
      if (first === -1) first = i;
      last = i;
    }
  }
  return [[first, last], a.length];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const a = [5, 7, 7, 8, 8, 10];
for (const target of [8, 6, 5, 10]) {
  const [answer, looks] = rangeScan(a, target);
  console.log(`${show(a)} target ${target}: ${show(answer)}, `
    + `${looks} looks`);
}

const big = Array.from({ length: 100000 }, (_, k) => Math.floor(k / 3));
const [answer, looks] = rangeScan(big, 500);
console.log(`100,000 items, target 500: ${show(answer)}, ${looks} looks`);
```

```text
[5, 7, 7, 8, 8, 10] target 8: [3, 4], 6 looks
[5, 7, 7, 8, 8, 10] target 6: [-1, -1], 6 looks
[5, 7, 7, 8, 8, 10] target 5: [0, 0], 6 looks
[5, 7, 7, 8, 8, 10] target 10: [5, 5], 6 looks
100,000 items, target 500: [1500, 1502], 100000 looks
```

````

It takes **n looks**, always: it does not stop early, because the last place can be anywhere. For 100,000 items where the value 500 stands three times, it takes 100,000.

### Step 2: two halvings

The first place of the target is the first place that is **not smaller than it**, which step 2 of Sorted Insert Position found. The last place is the place **just before the first place that is not smaller than target + 1**: for whole numbers, everything up to the last 8 is smaller than 9. So two halvings give the range, and one check that the target is there at all: the first place can be at the end of the list, or hold something bigger.

````carousel

```python
# Step 2: the first place of the target is the first place that is not
# smaller than it, which step 2 of Sorted Insert Position found by
# halving. The last place is just before the first place that is not
# smaller than target + 1 (for whole numbers). Two halvings, plus one
# check that the target is there at all. Checked against step 1.
def first_at_least(a, x):
    lo, hi = 0, len(a)
    looks = 0
    while lo < hi:
        mid = (lo + hi) // 2
        looks += 1
        if a[mid] >= x:
            hi = mid
        else:
            lo = mid + 1
    return lo, looks


def range_two(a, target):
    first, looks1 = first_at_least(a, target)
    after, looks2 = first_at_least(a, target + 1)
    if first == len(a) or a[first] != target:
        return [-1, -1], looks1 + looks2
    return [first, after - 1], looks1 + looks2


def range_scan(a, target):
    places = [i for i in range(len(a)) if a[i] == target]
    return [places[0], places[-1]] if places else [-1, -1]


a = [5, 7, 7, 8, 8, 10]
for target in (8, 6, 5, 10):
    answer, looks = range_two(a, target)
    print(f"{a} target {target}: {answer}, {looks} looks")

big = [k // 3 for k in range(100000)]
answer, looks = range_two(big, 500)
print(f"100,000 items, target 500: {answer}, {looks} looks")

seed = 7
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    values = []
    for _ in range(seed % 14):
        seed = (seed * 75 + 74) % 65537
        values.append(seed % 8)
    values.sort()
    for target in range(-1, 9):
        if range_two(values, target)[0] != range_scan(values, target):
            wrong += 1
print(f"300 random lists with repeats, every target from -1 to 8, "
      f"against step 1: {wrong} wrong")
```

```text
[5, 7, 7, 8, 8, 10] target 8: [3, 4], 6 looks
[5, 7, 7, 8, 8, 10] target 6: [-1, -1], 6 looks
[5, 7, 7, 8, 8, 10] target 5: [0, 0], 6 looks
[5, 7, 7, 8, 8, 10] target 10: [5, 5], 5 looks
100,000 items, target 500: [1500, 1502], 34 looks
300 random lists with repeats, every target from -1 to 8, against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2: the first place of the target is the first place that is not
// smaller than it, which step 2 of Sorted Insert Position found by
// halving. The last place is just before the first place that is not
// smaller than target + 1 (for whole numbers). Two halvings, plus one
// check that the target is there at all. Checked against step 1.
function firstAtLeast(a, x) {
  let lo = 0;
  let hi = a.length;
  let looks = 0;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    looks += 1;
    if (a[mid] >= x) hi = mid;
    else lo = mid + 1;
  }
  return [lo, looks];
}

function rangeTwo(a, target) {
  const [first, looks1] = firstAtLeast(a, target);
  const [after, looks2] = firstAtLeast(a, target + 1);
  if (first === a.length || a[first] !== target) {
    return [[-1, -1], looks1 + looks2];
  }
  return [[first, after - 1], looks1 + looks2];
}

function rangeScan(a, target) {
  const places = [];
  for (let i = 0; i < a.length; i++) if (a[i] === target) places.push(i);
  return places.length ? [places[0], places[places.length - 1]] : [-1, -1];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const a = [5, 7, 7, 8, 8, 10];
for (const target of [8, 6, 5, 10]) {
  const [answer, looks] = rangeTwo(a, target);
  console.log(`${show(a)} target ${target}: ${show(answer)}, `
    + `${looks} looks`);
}

const big = Array.from({ length: 100000 }, (_, k) => Math.floor(k / 3));
const [answer, looks] = rangeTwo(big, 500);
console.log(`100,000 items, target 500: ${show(answer)}, ${looks} looks`);

let seed = 7;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const values = [];
  const size = seed % 14;
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    values.push(seed % 8);
  }
  values.sort((x, y) => x - y);
  for (let target = -1; target <= 8; target++) {
    const got = show(rangeTwo(values, target)[0]);
    if (got !== show(rangeScan(values, target))) wrong += 1;
  }
}
console.log("300 random lists with repeats, every target from -1 to 8, "
  + `against step 1: ${wrong} wrong`);
```

```text
[5, 7, 7, 8, 8, 10] target 8: [3, 4], 6 looks
[5, 7, 7, 8, 8, 10] target 6: [-1, -1], 6 looks
[5, 7, 7, 8, 8, 10] target 5: [0, 0], 6 looks
[5, 7, 7, 8, 8, 10] target 10: [5, 5], 5 looks
100,000 items, target 500: [1500, 1502], 34 looks
300 random lists with repeats, every target from -1 to 8, against step 1: 0 wrong
```

````

For the 100,000 items the range of 500 is places 1,500 to 1,502 and it takes **34 looks**, two halvings of 17, instead of 100,000. Checked against step 1: **0 wrong**. On the six items of the by-hand list the two halvings take 5 or 6 looks, as many as the scan's 6, so the saving is a matter of size.

### Step 3: the same loop with `>`

The `+ 1` only works for whole numbers: the next value after 1.5 or after `"bee"` is not `x + 1`. Ask the second question directly instead: "is `a[i] > x`?" is again no, no, ..., yes, yes, so the **first place bigger than x** is found by the same loop with `>` in place of `>=`, and the range ends just before it. This is the finished version, and it works for any values that can be compared.

````carousel

```python
# Step 3, the finished version: the "+ 1" only works for whole numbers.
# The same turning point can be asked two ways. "First place not smaller
# than x" is the first halving; "first place bigger than x" is the same
# loop with > in place of >=. The target runs from the first to just
# before the second. Strings, decimals and whole numbers all work.
# Checked against step 1.
def first_not_smaller(a, x):
    lo, hi = 0, len(a)
    while lo < hi:
        mid = (lo + hi) // 2
        if a[mid] >= x:
            hi = mid
        else:
            lo = mid + 1
    return lo


def first_bigger(a, x):
    lo, hi = 0, len(a)
    while lo < hi:
        mid = (lo + hi) // 2
        if a[mid] > x:
            hi = mid
        else:
            lo = mid + 1
    return lo


def search_range(a, target):
    first = first_not_smaller(a, target)
    if first == len(a) or a[first] != target:
        return [-1, -1]
    return [first, first_bigger(a, target) - 1]


def range_scan(a, target):
    places = [i for i in range(len(a)) if a[i] == target]
    return [places[0], places[-1]] if places else [-1, -1]


print(search_range([5, 7, 7, 8, 8, 10], 8))
print(search_range([5, 7, 7, 8, 8, 10], 6))
print(search_range([0.5, 1.5, 1.5, 2.5], 1.5))
print(search_range(["ant", "bee", "bee", "cat"], "bee"))

seed = 9
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    values = []
    for _ in range(seed % 14):
        seed = (seed * 75 + 74) % 65537
        values.append(seed % 8)
    values.sort()
    for target in range(-1, 9):
        if search_range(values, target) != range_scan(values, target):
            wrong += 1
print(f"300 random lists with repeats, every target from -1 to 8, "
      f"against step 1: {wrong} wrong")
```

```text
[3, 4]
[-1, -1]
[1, 2]
[1, 2]
300 random lists with repeats, every target from -1 to 8, against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 3, the finished version: the "+ 1" only works for whole numbers.
// The same turning point can be asked two ways. "First place not smaller
// than x" is the first halving; "first place bigger than x" is the same
// loop with > in place of >=. The target runs from the first to just
// before the second. Strings, decimals and whole numbers all work.
// Checked against step 1.
function firstNotSmaller(a, x) {
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (a[mid] >= x) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

function firstBigger(a, x) {
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (a[mid] > x) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

function searchRange(a, target) {
  const first = firstNotSmaller(a, target);
  if (first === a.length || a[first] !== target) return [-1, -1];
  return [first, firstBigger(a, target) - 1];
}

function rangeScan(a, target) {
  const places = [];
  for (let i = 0; i < a.length; i++) if (a[i] === target) places.push(i);
  return places.length ? [places[0], places[places.length - 1]] : [-1, -1];
}

const show = (xs) => "[" + xs.join(", ") + "]";
console.log(show(searchRange([5, 7, 7, 8, 8, 10], 8)));
console.log(show(searchRange([5, 7, 7, 8, 8, 10], 6)));
console.log(show(searchRange([0.5, 1.5, 1.5, 2.5], 1.5)));
console.log(show(searchRange(["ant", "bee", "bee", "cat"], "bee")));

let seed = 9;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const values = [];
  const size = seed % 14;
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    values.push(seed % 8);
  }
  values.sort((x, y) => x - y);
  for (let target = -1; target <= 8; target++) {
    const got = show(searchRange(values, target));
    if (got !== show(rangeScan(values, target))) wrong += 1;
  }
}
console.log("300 random lists with repeats, every target from -1 to 8, "
  + `against step 1: ${wrong} wrong`);
```

```text
[3, 4]
[-1, -1]
[1, 2]
[1, 2]
300 random lists with repeats, every target from -1 to 8, against step 1: 0 wrong
```

````

Decimals and strings work. The two helpers differ in one character, and Python's `bisect_left` and `bisect_right` are these two loops.

## Single Element in Sorted Array: halving on a pattern

[Single Element in Sorted Array](/practice/code/single-element-in-sorted-array/): a sorted list holds every value twice, except one value that appears once. Return that value. The list has an odd number of items.

### By hand

In `[1, 1, 2, 3, 3, 4, 4, 8, 8]` which value is single? Look at the places of the pairs: which pair starts on an even place, and which on an odd place?

<details>
<summary>Answer</summary>

**2**. The pairs 1, 1 at places 0 and 1 start on an even place. After the single 2, the pairs are 3, 3 at places 3 and 4, 4, 4 at places 5 and 6, and 8, 8 at places 7 and 8: they start on **odd** places. Before the single item the pairs start on even places and after it on odd places.

</details>

### Step 1: the slow way

Walk the places in pairs, `(0, 1)`, `(2, 3)`, and so on, and stop at the first pair that does not match: its first item is the single one. If every pair matches, the single item is the last one.

````carousel

```python
# Step 1, the slow way: Single Element in a Sorted Array. A sorted list
# holds every value twice except one. Walk the pairs of places (0, 1),
# (2, 3), ... and stop at the first pair that does not match: its first
# item is the single one. If every pair matches, it is the last item.
def single_scan(a):
    looks = 0
    for i in range(0, len(a) - 1, 2):
        looks += 1
        if a[i] != a[i + 1]:
            return a[i], looks
    return a[-1], looks


for a in ([1, 1, 2, 3, 3, 4, 4, 8, 8], [3, 3, 7, 7, 10, 11, 11], [5]):
    single, looks = single_scan(a)
    print(f"{a}: {single}, {looks} looks")

big = []
for v in range(50000):
    big += [v] if v == 35000 else [v, v]
single, looks = single_scan(big)
print(f"{len(big):,} items: {single}, {looks:,} looks")
```

```text
[1, 1, 2, 3, 3, 4, 4, 8, 8]: 2, 2 looks
[3, 3, 7, 7, 10, 11, 11]: 10, 3 looks
[5]: 5, 0 looks
99,999 items: 35000, 35,001 looks
```

<!-- slide -->

```javascript
// Step 1, the slow way: Single Element in a Sorted Array. A sorted list
// holds every value twice except one. Walk the pairs of places (0, 1),
// (2, 3), ... and stop at the first pair that does not match: its first
// item is the single one. If every pair matches, it is the last item.
function singleScan(a) {
  let looks = 0;
  for (let i = 0; i < a.length - 1; i += 2) {
    looks += 1;
    if (a[i] !== a[i + 1]) return [a[i], looks];
  }
  return [a[a.length - 1], looks];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const lists = [[1, 1, 2, 3, 3, 4, 4, 8, 8], [3, 3, 7, 7, 10, 11, 11], [5]];
for (const a of lists) {
  const [single, looks] = singleScan(a);
  console.log(`${show(a)}: ${single}, ${looks} looks`);
}

const big = [];
for (let v = 0; v < 50000; v++) {
  if (v === 35000) big.push(v);
  else big.push(v, v);
}
const [single, looks] = singleScan(big);
console.log(`${big.length.toLocaleString("en-US")} items: ${single}, `
  + `${looks.toLocaleString("en-US")} looks`);
```

```text
[1, 1, 2, 3, 3, 4, 4, 8, 8]: 2, 2 looks
[3, 3, 7, 7, 10, 11, 11]: 10, 3 looks
[5]: 5, 0 looks
99,999 items: 35000, 35,001 looks
```

````

For 99,999 items with the single item at place 70,000 it takes **35,001 looks**, one per pair. It never uses that the list is sorted.

### Step 2: does the pair match?

Take the pair that starts at an even place `2k`, the places `2k` and `2k + 1`, and ask whether the two items are equal. **Before** the single item the answer is yes for every pair; **at or after** it the pairs are shifted by one place, so the answer is no (the single item is compared with the next value, and the rest are shifted too). So the answers are "yes, yes, ..., yes, no, no, ..., no", and the single item is where they turn. Number the pairs 0, 1, 2, ...: pair `k` is the places `2k` and `2k + 1`; the last "pair", at the last place, has no second place and always counts as "no". If pair `mid` matches, the single item is **after** it (`lo = mid + 1`); if it does not, it is in pair `mid` or before (`hi = mid`). The answer is `a[2 * lo]`.

<!-- play: single-pairs -->
````carousel

```python
# Step 2, the finished version: before the single item every pair
# starts on an even place and matches: (0, 1), (2, 3), ... After it,
# everything is shifted by one, so the pairs that start on an even place
# no longer match. Number the pairs 0, 1, 2, ...: pair k is the places
# 2k and 2k + 1. If pair mid matches, the single item is after it, else
# it is in pair mid or before. The last "pair" is the last place alone.
# Checked against step 1.
def single_halving(a, trace=False):
    lo, hi = 0, (len(a) - 1) // 2
    looks = 0
    while lo < hi:
        mid = (lo + hi) // 2
        looks += 1
        same = a[2 * mid] == a[2 * mid + 1]
        if trace:
            print(f"  pairs {lo} to {hi}, pair {mid}: a[{2 * mid}] = "
                  f"{a[2 * mid]}, a[{2 * mid + 1}] = {a[2 * mid + 1]}, "
                  f"{'match' if same else 'differ'}")
        if same:
            lo = mid + 1
        else:
            hi = mid
    return a[2 * lo], looks


def single_scan(a):
    for i in range(0, len(a) - 1, 2):
        if a[i] != a[i + 1]:
            return a[i]
    return a[-1]


a = [1, 1, 2, 3, 3, 4, 4, 8, 8]
single, looks = single_halving(a, trace=True)
print(f"{a}: {single} after {looks} looks")

big = []
for v in range(50000):
    big += [v] if v == 35000 else [v, v]
single, looks = single_halving(big)
print(f"{len(big):,} items: {single}, {looks} looks")

seed = 11
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    count = 1 + seed % 8
    values = []
    while len(values) < count:
        seed = (seed * 75 + 74) % 65537
        if seed % 40 not in values:
            values.append(seed % 40)
    values.sort()
    seed = (seed * 75 + 74) % 65537
    at = seed % count
    a = []
    for k, v in enumerate(values):
        a += [v] if k == at else [v, v]
    if single_halving(a)[0] != single_scan(a):
        wrong += 1
print(f"300 random lists against step 1: {wrong} wrong")
```

```text
  pairs 0 to 4, pair 2: a[4] = 3, a[5] = 4, differ
  pairs 0 to 2, pair 1: a[2] = 2, a[3] = 3, differ
  pairs 0 to 1, pair 0: a[0] = 1, a[1] = 1, match
[1, 1, 2, 3, 3, 4, 4, 8, 8]: 2 after 3 looks
99,999 items: 35000, 16 looks
300 random lists against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: before the single item every pair
// starts on an even place and matches: (0, 1), (2, 3), ... After it,
// everything is shifted by one, so the pairs that start on an even place
// no longer match. Number the pairs 0, 1, 2, ...: pair k is the places
// 2k and 2k + 1. If pair mid matches, the single item is after it, else
// it is in pair mid or before. The last "pair" is the last place alone.
// Checked against step 1.
function singleHalving(a, trace = false) {
  let lo = 0;
  let hi = Math.floor((a.length - 1) / 2);
  let looks = 0;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    looks += 1;
    const same = a[2 * mid] === a[2 * mid + 1];
    if (trace) {
      console.log(`  pairs ${lo} to ${hi}, pair ${mid}: a[${2 * mid}] = `
        + `${a[2 * mid]}, a[${2 * mid + 1}] = ${a[2 * mid + 1]}, `
        + `${same ? "match" : "differ"}`);
    }
    if (same) lo = mid + 1;
    else hi = mid;
  }
  return [a[2 * lo], looks];
}

function singleScan(a) {
  for (let i = 0; i < a.length - 1; i += 2) {
    if (a[i] !== a[i + 1]) return a[i];
  }
  return a[a.length - 1];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
let a = [1, 1, 2, 3, 3, 4, 4, 8, 8];
let [single, looks] = singleHalving(a, true);
console.log(`${show(a)}: ${single} after ${looks} looks`);

const big = [];
for (let v = 0; v < 50000; v++) {
  if (v === 35000) big.push(v);
  else big.push(v, v);
}
[single, looks] = singleHalving(big);
console.log(`${comma(big.length)} items: ${single}, ${looks} looks`);

let seed = 11;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const count = 1 + (seed % 8);
  const values = [];
  while (values.length < count) {
    seed = (seed * 75 + 74) % 65537;
    if (!values.includes(seed % 40)) values.push(seed % 40);
  }
  values.sort((x, y) => x - y);
  seed = (seed * 75 + 74) % 65537;
  const at = seed % count;
  a = [];
  values.forEach((v, k) => {
    if (k === at) a.push(v);
    else a.push(v, v);
  });
  if (singleHalving(a)[0] !== singleScan(a)) wrong += 1;
}
console.log(`300 random lists against step 1: ${wrong} wrong`);
```

```text
  pairs 0 to 4, pair 2: a[4] = 3, a[5] = 4, differ
  pairs 0 to 2, pair 1: a[2] = 2, a[3] = 3, differ
  pairs 0 to 1, pair 0: a[0] = 1, a[1] = 1, match
[1, 1, 2, 3, 3, 4, 4, 8, 8]: 2 after 3 looks
99,999 items: 35000, 16 looks
300 random lists against step 1: 0 wrong
```

````

For the by-hand list the three looks are at the pairs 2, 1 and 0. Pair 2 (places 4 and 5) holds 3 and 4, which differ, so the single item is at pair 2 or before. Pair 1 (places 2 and 3) holds 2 and 3, which differ: pair 1 or before. Pair 0 (places 0 and 1) holds 1 and 1, which match: after pair 0. So `lo` ends at pair 1, and `a[2]` is the **2**. For 99,999 items it takes **16 looks**, not 35,001. **0 wrong** against step 1 on 300 random lists. Halving on the pair number, and not on the place, is what keeps the checked places aligned with the pairs; a search on places needs to move `mid` to an even place first.

## Find a Peak Element: halving without a sorted list

[Find a peak element](/practice/code/find-a-peak-element/): a **peak** is an item that is not smaller than the item on each side (an end has only one side). Return the place of any peak in O(log n). Every non-empty list has one: its biggest item.

### By hand

Which items are peaks in `[1, 3, 20, 4, 1, 0]`, and which in `[2, 6, 3, 8, 1]`?

<details>
<summary>Answer</summary>

In the first list only the 20, at place 2: 3 is smaller than 20, and 4, 1 and 0 each are smaller than the item before. In the second list **two**: the 6 at place 1 and the 8 at place 3. Any of them is a right answer, so the list is **not** sorted and there can be more than one.

</details>

### Step 1: the slow way

Walk from the left and return the first place that is a peak.

````carousel

```python
# Step 1, the slow way: Find a Peak Element. A peak is an item that is
# not smaller than the item on each side (an end has only one side).
# Every list has one: the biggest item is a peak. Walk the list and
# return the first place that is a peak, counting the places looked at.
def is_peak(a, i):
    left_ok = i == 0 or a[i - 1] <= a[i]
    right_ok = i == len(a) - 1 or a[i + 1] <= a[i]
    return left_ok and right_ok


def peak_scan(a):
    looks = 0
    for i in range(len(a)):
        looks += 1
        if is_peak(a, i):
            return i, looks
    return -1, looks


for a in ([1, 3, 20, 4, 1, 0], [1, 2, 3, 4, 5], [5, 4, 3], [2, 2, 2]):
    place, looks = peak_scan(a)
    print(f"{a}: place {place}, {looks} looks")

big = list(range(100000))
place, looks = peak_scan(big)
print(f"0, 1, 2, ... 99,999: place {place:,}, {looks:,} looks")
```

```text
[1, 3, 20, 4, 1, 0]: place 2, 3 looks
[1, 2, 3, 4, 5]: place 4, 5 looks
[5, 4, 3]: place 0, 1 looks
[2, 2, 2]: place 0, 1 looks
0, 1, 2, ... 99,999: place 99,999, 100,000 looks
```

<!-- slide -->

```javascript
// Step 1, the slow way: Find a Peak Element. A peak is an item that is
// not smaller than the item on each side (an end has only one side).
// Every list has one: the biggest item is a peak. Walk the list and
// return the first place that is a peak, counting the places looked at.
function isPeak(a, i) {
  const leftOk = i === 0 || a[i - 1] <= a[i];
  const rightOk = i === a.length - 1 || a[i + 1] <= a[i];
  return leftOk && rightOk;
}

function peakScan(a) {
  let looks = 0;
  for (let i = 0; i < a.length; i++) {
    looks += 1;
    if (isPeak(a, i)) return [i, looks];
  }
  return [-1, looks];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const lists = [[1, 3, 20, 4, 1, 0], [1, 2, 3, 4, 5], [5, 4, 3], [2, 2, 2]];
for (const a of lists) {
  const [place, looks] = peakScan(a);
  console.log(`${show(a)}: place ${place}, ${looks} looks`);
}

const big = Array.from({ length: 100000 }, (_, i) => i);
const [place, looks] = peakScan(big);
console.log(`0, 1, 2, ... 99,999: place ${comma(place)}, `
  + `${comma(looks)} looks`);
```

```text
[1, 3, 20, 4, 1, 0]: place 2, 3 looks
[1, 2, 3, 4, 5]: place 4, 5 looks
[5, 4, 3]: place 0, 1 looks
[2, 2, 2]: place 0, 1 looks
0, 1, 2, ... 99,999: place 99,999, 100,000 looks
```

````

The list `0, 1, 2, ..., 99,999` has its only peak at the very end, so the walk takes **100,000 looks**.

### Step 2: which way does it climb?

Look at the middle item and the one **after** it. If the middle is **smaller**, the list is climbing there. Walk to the right: it either keeps climbing to the end of the list (the end is a peak) or stops climbing somewhere (that place is a peak). So a peak is somewhere to the right, and `lo` moves past `mid`. If the middle is **not smaller** than the next, then the middle is not below its right side. A peak is at `mid` or somewhere to its left, so `hi = mid`. Keep the range so that this is always true: the item just before `lo` is smaller than `a[lo]`, and the item just after `hi` is not bigger than `a[hi]` (or there is no such item). Then the biggest item in `[lo, hi]` is a peak of the whole list, so the loop ends on a peak with `lo == hi`.

````carousel

```python
# Step 2, the finished version: look at the middle item and the one after
# it. If the middle is smaller, the list climbs there, so there is a
# peak to the right: either it keeps climbing to the end, or it stops
# climbing at a peak. Move lo past mid. If the middle is not smaller
# than the next, the middle is not below its right side, so a peak
# exists at mid or to its left: move hi to mid. When lo meets hi, that
# place is a peak. Any peak is allowed, so it is checked with is_peak,
# not against step 1's first peak.
def peak_halving(a, trace=False):
    lo, hi = 0, len(a) - 1
    looks = 0
    while lo < hi:
        mid = (lo + hi) // 2
        looks += 1
        climbs = a[mid] < a[mid + 1]
        if trace:
            print(f"  lo {lo}, hi {hi}, mid {mid}: a[{mid}] = {a[mid]}, "
                  f"a[{mid + 1}] = {a[mid + 1]}, "
                  f"{'climbing' if climbs else 'not climbing'}")
        if climbs:
            lo = mid + 1
        else:
            hi = mid
    return lo, looks


def is_peak(a, i):
    left_ok = i == 0 or a[i - 1] <= a[i]
    right_ok = i == len(a) - 1 or a[i + 1] <= a[i]
    return left_ok and right_ok


a = [1, 3, 20, 4, 1, 0]
place, looks = peak_halving(a, trace=True)
print(f"{a}: place {place} after {looks} looks")
for a in ([1, 2, 3, 4, 5], [5, 4, 3], [2, 2, 2], [7]):
    place, looks = peak_halving(a)
    print(f"{a}: place {place}, {looks} looks")

big = list(range(100000))
place, looks = peak_halving(big)
print(f"0, 1, 2, ... 99,999: place {place:,}, {looks} looks")

seed = 13
wrong = 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    values = []
    for _ in range(1 + seed % 14):
        seed = (seed * 75 + 74) % 65537
        values.append(seed % 6)
    if not is_peak(values, peak_halving(values)[0]):
        wrong += 1
print(f"500 random lists with repeats: {wrong} places that are not peaks")
```

```text
  lo 0, hi 5, mid 2: a[2] = 20, a[3] = 4, not climbing
  lo 0, hi 2, mid 1: a[1] = 3, a[2] = 20, climbing
[1, 3, 20, 4, 1, 0]: place 2 after 2 looks
[1, 2, 3, 4, 5]: place 4, 2 looks
[5, 4, 3]: place 0, 2 looks
[2, 2, 2]: place 0, 2 looks
[7]: place 0, 0 looks
0, 1, 2, ... 99,999: place 99,999, 16 looks
500 random lists with repeats: 0 places that are not peaks
```

<!-- slide -->

```javascript
// Step 2, the finished version: look at the middle item and the one after
// it. If the middle is smaller, the list climbs there, so there is a
// peak to the right: either it keeps climbing to the end, or it stops
// climbing at a peak. Move lo past mid. If the middle is not smaller
// than the next, the middle is not below its right side, so a peak
// exists at mid or to its left: move hi to mid. When lo meets hi, that
// place is a peak. Any peak is allowed, so it is checked with is_peak,
// not against step 1's first peak.
function peakHalving(a, trace = false) {
  let lo = 0;
  let hi = a.length - 1;
  let looks = 0;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    looks += 1;
    const climbs = a[mid] < a[mid + 1];
    if (trace) {
      console.log(`  lo ${lo}, hi ${hi}, mid ${mid}: `
        + `a[${mid}] = ${a[mid]}, `
        + `a[${mid + 1}] = ${a[mid + 1]}, `
        + `${climbs ? "climbing" : "not climbing"}`);
    }
    if (climbs) lo = mid + 1;
    else hi = mid;
  }
  return [lo, looks];
}

function isPeak(a, i) {
  const leftOk = i === 0 || a[i - 1] <= a[i];
  const rightOk = i === a.length - 1 || a[i + 1] <= a[i];
  return leftOk && rightOk;
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
let a = [1, 3, 20, 4, 1, 0];
let [place, looks] = peakHalving(a, true);
console.log(`${show(a)}: place ${place} after ${looks} looks`);
for (a of [[1, 2, 3, 4, 5], [5, 4, 3], [2, 2, 2], [7]]) {
  [place, looks] = peakHalving(a);
  console.log(`${show(a)}: place ${place}, ${looks} looks`);
}

const big = Array.from({ length: 100000 }, (_, i) => i);
[place, looks] = peakHalving(big);
console.log(`0, 1, 2, ... 99,999: place ${comma(place)}, ${looks} looks`);

let seed = 13;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const values = [];
  const size = 1 + (seed % 14);
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    values.push(seed % 6);
  }
  if (!isPeak(values, peakHalving(values)[0])) wrong += 1;
}
console.log("500 random lists with repeats: "
  + `${wrong} places that are not peaks`);
```

```text
  lo 0, hi 5, mid 2: a[2] = 20, a[3] = 4, not climbing
  lo 0, hi 2, mid 1: a[1] = 3, a[2] = 20, climbing
[1, 3, 20, 4, 1, 0]: place 2 after 2 looks
[1, 2, 3, 4, 5]: place 4, 2 looks
[5, 4, 3]: place 0, 2 looks
[2, 2, 2]: place 0, 2 looks
[7]: place 0, 0 looks
0, 1, 2, ... 99,999: place 99,999, 16 looks
500 random lists with repeats: 0 places that are not peaks
```

````

For `[1, 3, 20, 4, 1, 0]` the two looks are the places 2 (20 is not smaller than 4: not climbing, `hi = 2`) and 1 (3 is smaller than 20: climbing, `lo = 2`), and the peak is at place 2. For the 100,000 items it takes **16 looks**, not 100,000. It is not compared with step 1's answer: the list can have several peaks, and the first peak is not the one the halving finds. It is checked with `is_peak` on 500 random lists with repeated values: **0 places that are not peaks**. The list does not have to be sorted; halving needs a question whose answer tells which half **must** hold an answer.

## Matrix Search: a matrix is one sorted list

[Matrix Search](/practice/code/matrix-search/): the rows of an n by m matrix are sorted, and each row starts with a number bigger than the last number of the row before. Is the target in the matrix?

### By hand

Is 3 in this matrix? Is 13? Write its 12 numbers on one line, row after row: what do you see?

```text
 1   3   5   7
10  11  16  20
23  30  34  60
```

<details>
<summary>Answer</summary>

3 is there (row 0, column 1) and 13 is not. Row after row the numbers read **1, 3, 5, 7, 10, 11, 16, 20, 23, 30, 34, 60**: one sorted list of 12 numbers. "Each row starts after the row before ends" is exactly the condition for that.

</details>

### Step 1: the slow way

Look at every cell.

````carousel

```python
# Step 1, the slow way: Matrix Search. The rows of the matrix are sorted,
# and each row starts with a number bigger than the last number of the
# row before it. Is the target in it? Look at every cell: n * m looks.
def matrix_scan(rows, target):
    looks = 0
    for row in rows:
        for x in row:
            looks += 1
            if x == target:
                return True, looks
    return False, looks


grid = [[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]]
for target in (3, 13, 60, 0):
    found, looks = matrix_scan(grid, target)
    print(f"target {target}: {found}, {looks} looks")

big = [[3 * (r * 1000 + c) for c in range(1000)] for r in range(1000)]
found, looks = matrix_scan(big, 1)
print(f"1,000 by 1,000, target 1: {found}, {looks:,} looks")
```

```text
target 3: True, 2 looks
target 13: False, 12 looks
target 60: True, 12 looks
target 0: False, 12 looks
1,000 by 1,000, target 1: False, 1,000,000 looks
```

<!-- slide -->

```javascript
// Step 1, the slow way: Matrix Search. The rows of the matrix are sorted,
// and each row starts with a number bigger than the last number of the
// row before it. Is the target in it? Look at every cell: n * m looks.
function matrixScan(rows, target) {
  let looks = 0;
  for (const row of rows) {
    for (const x of row) {
      looks += 1;
      if (x === target) return [true, looks];
    }
  }
  return [false, looks];
}

const word = (b) => (b ? "True" : "False");
const comma = (n) => n.toLocaleString("en-US");
const grid = [[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]];
for (const target of [3, 13, 60, 0]) {
  const [found, looks] = matrixScan(grid, target);
  console.log(`target ${target}: ${word(found)}, ${looks} looks`);
}

const big = Array.from({ length: 1000 }, (_, r) =>
  Array.from({ length: 1000 }, (_, c) => 3 * (r * 1000 + c)));
const [found, looks] = matrixScan(big, 1);
console.log(`1,000 by 1,000, target 1: ${word(found)}, `
  + `${comma(looks)} looks`);
```

```text
target 3: True, 2 looks
target 13: False, 12 looks
target 60: True, 12 looks
target 0: False, 12 looks
1,000 by 1,000, target 1: False, 1,000,000 looks
```

````

A matrix of 1,000 by 1,000 takes **1,000,000 looks**.

### Step 2: two searches

The first numbers of the rows are sorted too. Halve over the rows to find the **last row whose first number is not bigger than the target** (the only row that can hold it), then halve inside that row. That is log2(n) + log2(m) looks.

````carousel

```python
# Step 2: the first numbers of the rows are sorted too. Halve over the
# rows to find the last row whose first number is not bigger than the
# target (the only row that can hold it), then halve inside that row.
# log2(n) + log2(m) looks. Checked against step 1.
def matrix_two(rows, target):
    looks = 0
    lo, hi = 0, len(rows)
    while lo < hi:
        mid = (lo + hi) // 2
        looks += 1
        if rows[mid][0] <= target:
            lo = mid + 1
        else:
            hi = mid
    row = lo - 1
    if row < 0:
        return False, looks
    lo, hi = 0, len(rows[row]) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        looks += 1
        if rows[row][mid] == target:
            return True, looks
        if rows[row][mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return False, looks


def matrix_scan(rows, target):
    return any(x == target for row in rows for x in row)


grid = [[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]]
for target in (3, 13, 60, 0):
    found, looks = matrix_two(grid, target)
    print(f"target {target}: {found}, {looks} looks")

big = [[3 * (r * 1000 + c) for c in range(1000)] for r in range(1000)]
found, looks = matrix_two(big, 1)
print(f"1,000 by 1,000, target 1: {found}, {looks} looks")
found, looks = matrix_two(big, 2994)
print(f"1,000 by 1,000, target 2994: {found}, {looks} looks")

seed = 15
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    n, m = 1 + seed % 4, 1 + seed // 7 % 4
    flat = []
    while len(flat) < n * m:
        seed = (seed * 75 + 74) % 65537
        if seed % 60 not in flat:
            flat.append(seed % 60)
    flat.sort()
    rows = [flat[r * m:(r + 1) * m] for r in range(n)]
    for target in range(-1, 61):
        if matrix_two(rows, target)[0] != matrix_scan(rows, target):
            wrong += 1
print(f"300 random matrices, every target from -1 to 60, "
      f"against step 1: {wrong} wrong")
```

```text
target 3: True, 3 looks
target 13: False, 4 looks
target 60: True, 5 looks
target 0: False, 2 looks
1,000 by 1,000, target 1: False, 20 looks
1,000 by 1,000, target 2994: True, 19 looks
300 random matrices, every target from -1 to 60, against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2: the first numbers of the rows are sorted too. Halve over the
// rows to find the last row whose first number is not bigger than the
// target (the only row that can hold it), then halve inside that row.
// log2(n) + log2(m) looks. Checked against step 1.
function matrixTwo(rows, target) {
  let looks = 0;
  let lo = 0;
  let hi = rows.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    looks += 1;
    if (rows[mid][0] <= target) lo = mid + 1;
    else hi = mid;
  }
  const row = lo - 1;
  if (row < 0) return [false, looks];
  lo = 0;
  hi = rows[row].length - 1;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    looks += 1;
    if (rows[row][mid] === target) return [true, looks];
    if (rows[row][mid] < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return [false, looks];
}

function matrixScan(rows, target) {
  return rows.some((row) => row.some((x) => x === target));
}

const word = (b) => (b ? "True" : "False");
const grid = [[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]];
for (const target of [3, 13, 60, 0]) {
  const [found, looks] = matrixTwo(grid, target);
  console.log(`target ${target}: ${word(found)}, ${looks} looks`);
}

const big = Array.from({ length: 1000 }, (_, r) =>
  Array.from({ length: 1000 }, (_, c) => 3 * (r * 1000 + c)));
let [found, looks] = matrixTwo(big, 1);
console.log(`1,000 by 1,000, target 1: ${word(found)}, ${looks} looks`);
[found, looks] = matrixTwo(big, 2994);
console.log(`1,000 by 1,000, target 2994: ${word(found)}, ${looks} looks`);

let seed = 15;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const n = 1 + (seed % 4);
  const m = 1 + (Math.floor(seed / 7) % 4);
  const flat = [];
  while (flat.length < n * m) {
    seed = (seed * 75 + 74) % 65537;
    if (!flat.includes(seed % 60)) flat.push(seed % 60);
  }
  flat.sort((x, y) => x - y);
  const rows = [];
  for (let r = 0; r < n; r++) rows.push(flat.slice(r * m, (r + 1) * m));
  for (let target = -1; target <= 60; target++) {
    const got = matrixTwo(rows, target)[0];
    if (got !== matrixScan(rows, target)) wrong += 1;
  }
}
console.log("300 random matrices, every target from -1 to 60, "
  + `against step 1: ${wrong} wrong`);
```

```text
target 3: True, 3 looks
target 13: False, 4 looks
target 60: True, 5 looks
target 0: False, 2 looks
1,000 by 1,000, target 1: False, 20 looks
1,000 by 1,000, target 2994: True, 19 looks
300 random matrices, every target from -1 to 60, against step 1: 0 wrong
```

````

For the 1,000 by 1,000 matrix it takes **20 looks** for an absent target and 19 for one that is there. Checked against step 1 on 300 random matrices and every target: **0 wrong**.

### Step 3: one search over n × m places

The two searches are really one. The condition of the problem says that the rows, read one after the other, are a single sorted list of n × m numbers, so search that list: the place `k` is in row `k // m` and column `k % m`, and nothing is copied. This is the finished version.

````carousel

```python
# Step 3, the finished version: read the matrix row by row and it IS one
# sorted list of n * m numbers (that is what "each row starts after the
# last number of the row before" means). One halving over the places
# 0 .. n * m - 1, where place k is row k // m and column k % m, and the
# matrix is never copied. Checked against step 1.
def matrix_search(rows, target):
    n, m = len(rows), len(rows[0])
    lo, hi = 0, n * m - 1
    looks = 0
    while lo <= hi:
        mid = (lo + hi) // 2
        looks += 1
        x = rows[mid // m][mid % m]
        if x == target:
            return True, looks
        if x < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return False, looks


def matrix_scan(rows, target):
    return any(x == target for row in rows for x in row)


grid = [[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]]
for target in (3, 13, 60, 0):
    found, looks = matrix_search(grid, target)
    print(f"target {target}: {found}, {looks} looks")

big = [[3 * (r * 1000 + c) for c in range(1000)] for r in range(1000)]
found, looks = matrix_search(big, 1)
print(f"1,000 by 1,000, target 1: {found}, {looks} looks")
found, looks = matrix_search(big, 2994)
print(f"1,000 by 1,000, target 2994: {found}, {looks} looks")

seed = 17
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    n, m = 1 + seed % 4, 1 + seed // 7 % 4
    flat = []
    while len(flat) < n * m:
        seed = (seed * 75 + 74) % 65537
        if seed % 60 not in flat:
            flat.append(seed % 60)
    flat.sort()
    rows = [flat[r * m:(r + 1) * m] for r in range(n)]
    for target in range(-1, 61):
        if matrix_search(rows, target)[0] != matrix_scan(rows, target):
            wrong += 1
print(f"300 random matrices, every target from -1 to 60, "
      f"against step 1: {wrong} wrong")
```

```text
target 3: True, 4 looks
target 13: False, 3 looks
target 60: True, 4 looks
target 0: False, 3 looks
1,000 by 1,000, target 1: False, 20 looks
1,000 by 1,000, target 2994: True, 20 looks
300 random matrices, every target from -1 to 60, against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 3, the finished version: read the matrix row by row and it IS one
// sorted list of n * m numbers (that is what "each row starts after the
// last number of the row before" means). One halving over the places
// 0 .. n * m - 1, where place k is row k // m and column k % m, and the
// matrix is never copied. Checked against step 1.
function matrixSearch(rows, target) {
  const n = rows.length;
  const m = rows[0].length;
  let lo = 0;
  let hi = n * m - 1;
  let looks = 0;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    looks += 1;
    const x = rows[Math.floor(mid / m)][mid % m];
    if (x === target) return [true, looks];
    if (x < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return [false, looks];
}

function matrixScan(rows, target) {
  return rows.some((row) => row.some((x) => x === target));
}

const word = (b) => (b ? "True" : "False");
const grid = [[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]];
for (const target of [3, 13, 60, 0]) {
  const [found, looks] = matrixSearch(grid, target);
  console.log(`target ${target}: ${word(found)}, ${looks} looks`);
}

const big = Array.from({ length: 1000 }, (_, r) =>
  Array.from({ length: 1000 }, (_, c) => 3 * (r * 1000 + c)));
let [found, looks] = matrixSearch(big, 1);
console.log(`1,000 by 1,000, target 1: ${word(found)}, ${looks} looks`);
[found, looks] = matrixSearch(big, 2994);
console.log(`1,000 by 1,000, target 2994: ${word(found)}, ${looks} looks`);

let seed = 17;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const n = 1 + (seed % 4);
  const m = 1 + (Math.floor(seed / 7) % 4);
  const flat = [];
  while (flat.length < n * m) {
    seed = (seed * 75 + 74) % 65537;
    if (!flat.includes(seed % 60)) flat.push(seed % 60);
  }
  flat.sort((x, y) => x - y);
  const rows = [];
  for (let r = 0; r < n; r++) rows.push(flat.slice(r * m, (r + 1) * m));
  for (let target = -1; target <= 60; target++) {
    const got = matrixSearch(rows, target)[0];
    if (got !== matrixScan(rows, target)) wrong += 1;
  }
}
console.log("300 random matrices, every target from -1 to 60, "
  + `against step 1: ${wrong} wrong`);
```

```text
target 3: True, 4 looks
target 13: False, 3 looks
target 60: True, 4 looks
target 0: False, 3 looks
1,000 by 1,000, target 1: False, 20 looks
1,000 by 1,000, target 2994: True, 20 looks
300 random matrices, every target from -1 to 60, against step 1: 0 wrong
```

````

The same 20 looks as step 2 (log2(n × m) is log2(n) + log2(m); step 2 took 19 for a target that is there), but with **one loop**, the one of step 2 of the first section, and no row to choose. It is checked against step 1 on random matrices as well: **0 wrong**. If only the rows and the columns are sorted (each row starts at its own value, not after the row before), the matrix is *not* one sorted list, and this search is wrong: that is the matrix of [Search in a Row-wise and Column-wise Sorted Matrix](/practice/code/search-row-and-column-sorted-matrix/), which lecture 14 searched from a corner in O(n + m).

## The day's problems

- **Sorted Insert Position**: the first place that is not smaller than the target; new on the site today. [Solve it](/practice/code/sorted-insert-position/).
- **Search for a Range**: the first place not smaller and the first place bigger, two halvings; new today. [Solve it](/practice/code/search-for-a-range/).
- **Single Element in Sorted Array**: halving on the pair numbers; new today. [Solve it](/practice/code/single-element-in-sorted-array/).
- **Find a peak element**: halving on which way the list climbs; new today. [Solve it](/practice/code/find-a-peak-element/).
- **Matrix Search**: a sorted matrix as one list of n × m places; new today. [Solve it](/practice/code/matrix-search/).

## Which tool?

| The problem says | Use | Cost |
|---|---|---|
| a value in a sorted list | halving: `lo`, `hi` included, `while lo <= hi` | log2(n) + 1 |
| the place where a value goes | the first place not smaller: `hi = n`, `while lo < hi` | log2(n) + 1 |
| the first and last place of a value | two halvings: not smaller than x, and bigger than x | 2 × (log2(n) + 1) |
| how many times a value occurs | the same two halvings: the second place minus the first | 2 × (log2(n) + 1) |
| a pattern that is "yes, yes, no, no" in the places | halve on the question: the first "no" | log2(n) + 1 |
| a place that must exist in one half (a peak) | compare `mid` with its neighbour: keep the half that holds one | log2(n) |
| a sorted matrix with each row after the last | one halving over n × m places: row `k // m`, column `k % m` | log2(n × m) + 1 |
| an unsorted list | not this: sort first, or a scan | n |

## A recipe

1. **Write the slow way and count its looks:** a scan, every cell, every pair.
2. **Find the yes/no question** whose answers run "no, no, ..., yes, yes" down the list. If there is one, the answer is its turning point.
3. **Choose the range with its meaning:** `[lo, hi]` holds the answer, and say whether `hi` can be one past the end (insert position: yes).
4. **Pick the loop to match:** `while lo < hi` with `hi = mid` for "the first yes"; `while lo <= hi` with `hi = mid - 1` for "is it here?".
5. **Check the ends:** an empty list, one item, a target below everything, above everything, and equal to the first and the last.
6. **Check the fast version against the slow one** on many small random lists with repeated values.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| The middle | `mid = lo + (hi - lo) // 2` (or `(lo + hi) // 2` in Python and JavaScript) | `(lo + hi) / 2` in JavaScript: a fraction; and in a language with 32-bit numbers `lo + hi` can overflow |
| Moving `lo` | `lo = mid + 1` after the middle is ruled out | `lo = mid`: the range may not shrink, and the loop never ends |
| The first yes | `hi = mid` when `a[mid]` is a yes, with `while lo < hi` | `hi = mid - 1`: it throws away a place that may be the answer |
| An insert position | `hi = len(a)`: the answer can be one past the end | `hi = len(a) - 1`: it can never say "at the end" |
| Equal values | the first place not smaller (`>=`), the first place bigger (`>`) | one loop that stops at any place equal to the target |
| The range of a value | check `a[first] == target` and `first < len(a)` | returning `first` when the target is not there |
| Single element | halve on pair numbers, `2 * mid` and `2 * mid + 1` | halving on places and reading `mid + 1` for the pair: the parity of `mid` decides everything |
| A peak, the comparison | `a[mid] < a[mid + 1]`, `hi = mid` otherwise | comparing with `a[mid - 1]` and `a[mid + 1]` in one `if`: `mid + 1` can be past the end |
| A matrix | `rows[k // m][k % m]` | copying the matrix into one list: it costs n × m |
| A matrix with sorted rows and columns only | the corner walk of lecture 14 | the flattened search: the matrix is not one sorted list |

## Cheat sheet

| When you see | Think |
|---|---|
| "sorted", "find", "O(log n)" | halve |
| "where would it be inserted" | the first place not smaller: `hi = n`, `while lo < hi` |
| "first and last occurrence", "how many times" | first not smaller than x and first bigger than x |
| "every value twice except one", sorted | halve on the pair numbers |
| "a peak", "local maximum", not sorted | compare `a[mid]` with `a[mid + 1]` |
| "rows sorted, each row after the last" | one search over n × m places |

```mermaid
flowchart TD
  Q["A search problem"] --> S{"Sorted, or a<br>yes/no turning point?"}
  S -->|"no"| N["Scan, or sort first"]
  S -->|"yes"| W{"What is wanted?"}
  W -->|"is it here?"| A["lo, hi included<br>while lo <= hi"]
  W -->|"the first yes"| B["hi = n<br>while lo < hi<br>hi = mid on yes"]
  B --> C["The last: first bigger, minus one"]
```

## Real-world examples

- **Version history.** To find the first version of a program that has a bug, test the version in the middle of the range: if it is bad the first bad version is at or before it, if it is good it is after. That is the loop of Sorted Insert Position on the question "is this version bad?", and `git bisect` does it on a commit history.
- **Libraries.** Python's `bisect_left` and `bisect_right` are the first place not smaller and the first place bigger of this lecture: `bisect_left` returns an insertion point before any existing entries equal to the value, and `bisect_right` one after them.
- **Logs sorted by time.** Finding the first line at or after a given time in a large log file that is sorted by time is the first place not smaller than the time, and the lines of a given minute are a range. Searching the file by halving never reads most of it.
- **Databases.** An index keeps keys in sorted order, and finding a key, or the first key of a range, is a halving over the sorted entries of a page and of the pages below it.
- **Dictionaries and autocomplete.** The words that start with a prefix are a range of a sorted word list: the first word not smaller than the prefix, to the first word bigger than every word that starts with it.

## Practice

### 1. By hand

Run the halving search (step 2 of the first section) for the target 56 in `[2, 5, 8, 12, 16, 23, 38, 56, 72, 91]`. Which places does it look at?

<details>
<summary>Answer</summary>

The places **4, 7**. `lo = 0`, `hi = 9`: `mid = 4`, 16 is smaller, `lo = 5`. `mid = 7`: 56, found. Two looks.

</details>

### 2. Insert position

Where would 4 go in `[1, 3, 5, 6]`, and where would 6? Say which is the first place not smaller than the target.

<details>
<summary>Answer</summary>

4 goes at place **2**, before 5 (the first item not smaller than 4). 6 is in the list at place **3**: it is the first item not smaller than 6, so the insert position of a value that is there is its own place, and with repeats the **first** of its places.

</details>

### 3. The range

How many times does 8 occur in `[5, 7, 7, 8, 8, 8, 8, 10]`, from the first and the last place?

<details>
<summary>Answer</summary>

The first place not smaller than 8 is 3 and the first place bigger than 8 is 7, so the range is places 3 to 6 and the count is 7 − 3 = **4**.

</details>

### 4. Which way?

In the single element search of `[1, 1, 2, 3, 3, 4, 4, 8, 8]`, suppose the pair number 3 (places 6 and 7) is looked at. What does it tell you, and which pairs are left?

<details>
<summary>Answer</summary>

The items at places 6 and 7 are 4 and 8: they **differ**, so the single item is at pair 3 or before: `hi = 3`. The pairs 0 to 3 are left.

</details>

### 5. A peak

For `[3, 4, 3, 2, 1, 7, 8]` the middle is place 3. What does the peak search do, and where does it end?

<details>
<summary>Answer</summary>

`lo = 0`, `hi = 6`, `mid = 3`: 2 is not smaller than the next item, 1, so `hi = 3`. `mid = 1`: 4 is not smaller than 3, so `hi = 1`. `mid = 0`: 3 is smaller than 4, so `lo = 1`. The search ends at place **1**, the 4. (The 8 at place 6 is a peak too; this search finds one of them.)

</details>

### 6. A matrix

In the matrix of the section above, which cell does place 7 of the one-line list stand for?

<details>
<summary>Answer</summary>

The matrix has m = 4 columns, so place 7 is row 7 // 4 = **1**, column 7 % 4 = **3**: the 20, the eighth number of the list.

</details>

### 7. Not sorted

Why does the plain halving search fail on `[5, 1, 4, 2, 3]`, looking for 3?

<details>
<summary>Answer</summary>

The middle item is 4, which is bigger than 3, so the search throws away everything to its right, including the 3. The throw-away is only right when every item to the right of the middle is **at least as big** as the middle, which is what "sorted" promises. Sort first, or scan.

</details>

### 8. Find the bug

An insert position search starts with `hi = len(a) - 1` and ends with `while lo < hi`. What does it return for the target 7 in `[1, 3, 5, 6]`?

<details>
<summary>Answer</summary>

`lo = 0`, `hi = 3`. `mid = 1`: 3 is smaller, `lo = 2`. `mid = 2`: 5 is smaller, `lo = 3`. Now `lo == hi == 3` and the loop ends: it returns **3**, but the right answer is **4**. With `hi = len(a) - 1` the search cannot say "after every item". The start `hi = len(a)` fixes it.

</details>

## Project: a binary search lab

1. Write the halving search and the scan, and print the looks of both for lists of 10, 100, 1,000, 10,000 and 100,000 and every target of the list: check that the worst case is ⌊log2(n)⌋ + 1, and find the average.
2. Count the looks of the range search (two halvings) for a list of 100,000 where one value repeats 1, 100 and 100,000 times.
3. Write the first place bigger than x as the first place not smaller than the **next** value for lists of whole numbers, and check it against the `>` loop on 1,000 random lists.
4. Build lists of 101 items with every value twice but one, with the single value at each of the 51 places it can take, and check that the pair search finds it every time.
5. Check that the peak search finds a peak for every list of 8 values from 0 to 2 (3⁸ = 6,561 lists).
6. Write the matrix search with a 2D matrix of 5 by 7 and check every number from -1 to 40, with the matrix built from a random increasing list.
7. A challenge: every value occurs **three** times, except one that occurs once. How does the pair trick change, and what is the yes/no question now?
8. A challenge: a peak must now be **bigger** than both neighbours, and neighbours can be equal. Find a list where the halving of step 2 goes wrong, and say why.

## Interview questions

> [!interview] "Explain binary search and its cost."
> In a sorted list, look at the middle item. If it is the target, done. If it is smaller than the target, the target is in the right half; if bigger, in the left half. Each look halves the range, so n items take at most ⌊log2(n)⌋ + 1 looks: O(log n) time and O(1) memory, against O(n) for a scan. It needs the list sorted and random access to the middle.

> [!interview] "How do you find the first and the last position of a value in a sorted list?"
> Two binary searches: the first place not smaller than the value, and the first place bigger than the value; the range is from the first to just before the second, and the value is not in the list when the first place holds something else or is the end. O(log n). The loop is the same with `>=` and `>`.

> [!interview] "Where would you insert a value into a sorted list?"
> At the first place whose item is not smaller than the value (the end if there is none). Binary search with `lo = 0`, `hi = n`, `while lo < hi`, `hi = mid` when `a[mid] >= value`, `lo = mid + 1` otherwise; the answer is `lo`. O(log n).

> [!interview] "A sorted array has every number twice except one. Find it in O(log n)."
> Halve on the pair numbers: pair `k` is the places `2k` and `2k + 1`. Before the single item the pair matches, after it it does not (the pairs are shifted by one). If pair `mid` matches go right, else left; the answer is `a[2 * lo]`. This is O(log n) and O(1), against O(n) for the XOR of all the items.

> [!interview] "Find a peak element in O(log n)."
> Compare `a[mid]` with `a[mid + 1]`. If `a[mid]` is smaller, a peak is to the right (the list climbs, and ends in a peak at the latest at the last place); otherwise one is at `mid` or to its left. The list need not be sorted. It returns some peak, not a particular one.

> [!interview] "Search a matrix whose rows are sorted and where each row starts after the last number of the row before."
> Treat it as one sorted list of n × m numbers: binary search over the places `0 .. n × m - 1` and read place `k` as row `k // m`, column `k % m`. O(log(n × m)) = O(log n + log m), with no extra memory. If only the rows and the columns are sorted, it is not one sorted list: start at a corner and walk, O(n + m).

## Quiz

1. How many looks can a binary search of 1,000 items take at most?
   - A) 10
   - B) 100
   - C) 500
   - D) 1,000
2. A search for the first place not smaller than the target uses `hi = n` so that
   - A) the loop is faster
   - B) the answer can be the end of the list
   - C) `mid` is never zero
   - D) equal values are skipped
3. In `[5, 7, 7, 8, 8, 10]` what is the range of 8?
   - A) [2, 3]
   - B) [3, 5]
   - C) [3, 4]
   - D) [4, 4]
4. Why does the single element search halve on pairs and not on places?
   - A) The list has pairs, and the match of a pair tells which side holds the single item
   - B) It is faster
   - C) The list is not sorted
   - D) A place has no neighbours
5. If `a[mid] < a[mid + 1]` in the peak search, where is a peak?
   - A) At `mid`
   - B) To the left of `mid`
   - C) To the right of `mid`
   - D) There may be none
6. In a 4 by 5 sorted matrix (each row after the last), where is the place 13 of the one-line list?
   - A) Row 2, column 3
   - B) Row 3, column 2
   - C) Row 2, column 2
   - D) Row 13, column 0

<details>
<summary>Show Answer Key</summary>

1. **A**: ⌊log2(1,000)⌋ + 1 = 10.
2. **B**: if every item is smaller than the target, the place is `n`; with `hi = n - 1` the search could not say it.
3. **C**: 8 stands at places 3 and 4.
4. **A**: before the single item the pairs match, after it they do not: a yes/no question that turns once.
5. **C**: the list climbs at `mid`, so it keeps climbing to a peak on the right, or reaches the end, which is a peak.
6. **A**: m = 5, so place 13 is row 13 // 5 = 2, column 13 % 5 = 3.

</details>

For more practice, take the full quiz set [Binary Search 1: halving, the first place not smaller, pairs, peaks and sorted matrices](/practice/quiz/binary-search-1-halving-the-first-place-not-smaller-pairs-peaks-and-matrices/) (16 questions).

## Glossary

- **Binary search:** finding a value in a sorted list by looking at the middle item and throwing away the half that cannot hold it.
- **Search range (`lo`, `hi`):** the places that can still hold the answer; the meaning of `hi` (included or one past the end) decides the loop.
- **First place not smaller (lower bound):** the first place whose item is at least the target, or the end of the list.
- **First place bigger (upper bound):** the first place whose item is bigger than the target, or the end of the list.
- **Turning point:** the place where the answers to a yes/no question change from no to yes down a list.
- **Peak:** an item that is not smaller than its neighbours (an end has one neighbour).
- **Off by one:** a slip of one place at an end of a range: `lo = mid` for `lo = mid + 1`, or `hi = n - 1` for `hi = n`.
- **Row-major order:** reading a matrix row after row; the place `k` of a matrix with m columns is row `k // m` and column `k % m`.

## Practice problems for this lecture

The problem map sets 5 coding problems for this lecture's day, and all five are new on the site:

| Problem | Level | |
|---|---|---|
| Sorted Insert Position: the first place not smaller | Beginner | [Solve it now](/practice/code/sorted-insert-position/) |
| Search for a Range: the first and the last place | Intermediate | [Solve it now](/practice/code/search-for-a-range/) |
| Single Element in Sorted Array: halving on pairs | Intermediate | [Solve it now](/practice/code/single-element-in-sorted-array/) |
| Find a peak element: which way does it climb | Intermediate | [Solve it now](/practice/code/find-a-peak-element/) |
| Matrix Search: a sorted matrix as one list | Intermediate | [Solve it now](/practice/code/matrix-search/) |

The tests check the answers, not the method. Write the slow way first and check the fast one against it on small inputs. The plain [Binary Search](/practice/code/binary-search/) is on the site already. For a practice quiz, take [Binary Search 1: halving, the first place not smaller, pairs, peaks and sorted matrices](/practice/quiz/binary-search-1-halving-the-first-place-not-smaller-pairs-peaks-and-matrices/) (16 questions).

## Go deeper on the site

- [Problem Solving 3](../../03-problem-solving-foundations-2/13-problem-solving-3/README.md): the two off-by-one slips of a binary search for an insert position
- [Time Complexity 1](../../02-problem-solving-foundations-1/04-time-complexity-1/README.md): halving n and the logarithm
- [Problems on Arrays](../../02-problem-solving-foundations-1/11-problems-on-arrays/README.md): the corner walk of a matrix with sorted rows and columns
- [Sorting 3](../../04-advanced-dsa-1/14-sorting-3/README.md): sorting, which gives a binary search its sorted list
- The [problem map](/practice/problem-map/#lecture-45): this lecture's place in the program

## Further reading & sources

- [bisect: Array bisection algorithm](https://docs.python.org/3/library/bisect.html) (Python documentation) - `bisect_left` locates the insertion point for x to keep a list sorted, before any existing entries equal to x (every item before it is smaller than x, every item from it on is at least x); `bisect_right` returns a point after them; the functions only compare with `<`.
- [Binary search](https://en.wikipedia.org/wiki/Binary_search) (Wikipedia) - the worst case is ⌊log2(n)⌋ + 1 iterations; the leftmost-element procedure with L = 0, R = n and `while L < R` is the first place not smaller of this lecture; (L + R) / 2 can overflow a fixed-size integer, so L + (R − L) / 2 is used; Jon Bentley found that about ninety percent of the professional programmers he asked to write a binary search did not produce a correct one.
- [git bisect](https://git-scm.com/docs/git-bisect) (Git documentation) - uses a binary search to find which commit in a project's history introduced a bug (or changed any property), by picking a commit between a known good and a known bad one and asking whether it is good or bad; Git reports how many revisions are left and roughly how many steps.

## Next
