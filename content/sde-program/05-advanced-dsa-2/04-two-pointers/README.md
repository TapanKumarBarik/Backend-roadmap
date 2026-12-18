# Two Pointers

<!-- hero: search -->
**Track 05: Advanced DSA 2 · Lecture 48 of 182 · Day 49** · Prerequisites: [Binary Search 1](../01-binary-search-1/README.md) (lecture 45): throwing away part of the input with every look; [Introduction to Sorting](../../03-problem-solving-foundations-2/01-introduction-to-sorting/README.md) (lecture 17): a sorted list and the three pointers of the sort of 0s, 1s and 2s; [Sorting 3](../../04-advanced-dsa-1/14-sorting-3/README.md) (lecture 44): what a sorted list gives you

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/05-advanced-dsa-2/04-two-pointers.pdf) (11 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Two pointers:** replace a loop over all pairs with two places that each only move one way, so that every look gives up something that can never be part of an answer. For 100,000 numbers that is about 100,000 looks, where all the pairs are 4,999,950,000.
> 2. **From the two ends of a sorted list:** if the two numbers add up to too little, the left one cannot pair with anything left (the right one is the biggest of them): move it on; too much, and the right one is too big for everything left: move it in. A hit counts the pair. 74,999 looks for 100,000 numbers. With repeated values, count whole runs: the product of the two run lengths, or `m * (m - 1) / 2` inside one run.
> 3. **In the same direction:** a window `[left, right)` over positive numbers grows to the right and shrinks from the left (Subarray with given sum: 1,500 steps, where trying every start takes 1,125,750 adds); two pointers on the sorted different values find the pairs with a given difference.
> 4. **Fix one, move two:** 3 Sum Zero sorts, fixes the smallest item and runs the pair search on the rest: 247,024 looks for 1,000 numbers, where trying every triple takes 166,167,000. 3Sum Closest keeps the loop and changes what is kept.
> 5. **The rule:** a pointer may move only if the item it leaves cannot be in any better answer with what remains: the shorter wall of a container, the smallest of three lists, the width of a rectangle that no longer fits.

## Roadmap

Binary search threw away **half** of a sorted list with every look. Two pointers throws away **one item** with every look, but it does it from two places at once, so a problem over pairs that looks like n² turns into n. The first step is always the same: write the slow way (every pair, every triple) and say, for one look, **which item can be given up for good**. If you can, the pointer moves; if you cannot, the idea does not apply.

Each problem is taught the same way as in the last lectures: **by hand** on a tiny input, then **the slow way** with its cost counted, then **one change at a time**, each step checked against the step before on random inputs.

The problems of the day (the map lists twelve, one of them in two forms): [Subarray with given sum](/practice/code/subarray-with-given-sum/), [Container With Most Water](/practice/code/container-with-most-water/), [3 Sum Zero](/practice/code/three-sum/) and [Sort by Color](/practice/code/sort-colors/) are on the site already; [Count of pairs with the given sum](/practice/code/count-of-pairs-with-the-given-sum/), [Pairs with given sum II](/practice/code/pairs-with-given-sum-ii/), [Pairs with Given Difference](/practice/code/pairs-with-given-difference/), [3Sum](/practice/code/three-sum-closest/), [Closest pair from sorted arrays](/practice/code/closest-pair-from-sorted-arrays/), [Array 3 Pointers](/practice/code/array-3-pointers/) and [Another Count Rectangles](/practice/code/another-count-rectangles/) are new. The map's "Minimize the absolute difference" asks for the same number as Array 3 Pointers (the biggest of the three differences between three values is the biggest value minus the smallest), so one problem serves both. The map gives a one-line description of each and not its statement, so the statements on the site are our own. The site's [Three Sum](/practice/code/three-sum/) is the zero-sum problem (the map's "3 Sum Zero"), and the map's "3Sum", the sum closest to a target, is the new [3Sum](/practice/code/three-sum-closest/).

After this lecture you will be able to:

- turn a search over pairs or triples into pointers, and say for each move what is given up
- count pairs in a sorted list, with different values and with repeated ones
- use a window that grows and shrinks, and pointers that both move forward
- fix one item and move two pointers on the rest, for a sum of zero or the sum closest to a target
- walk pointers over two or three sorted lists

> [!key] Two pointers replaces a search over all pairs with two places that each move one way. At every look, the pointer that moves leaves an item that can be in no better answer with what is left: from the two ends of a sorted list a sum that is too small gives up the left item and one that is too big gives up the right item; a window over positive numbers grows on the right and shrinks on the left; for a container the shorter wall is given up. Fixing one item and running two pointers on the rest turns three nested loops into two: O(n²) for 3 Sum. The cost is n looks after the sort, and sorting is n log n.

## A puzzle: two readers of a menu

A menu lists the dishes by price, from the cheapest to the dearest: 3, 5, 8, 12, 14, 18. Two friends want two dishes that cost exactly 20 together. One reads from the cheap end and one from the dear end. They add what they point at: 3 + 18 = 21, too much; the 18 is too dear for **every** other dish (even the cheapest, 3, is already too much), so the second friend moves down to 14. 3 + 14 = 17, too little; the 3 is too cheap even with the dearest dish that is left (14), so the first friend moves up to 5. 5 + 14 = 19, too little again: up to 8. 8 + 14 = 22, too much: down to 12. 8 + 12 = 20. Five looks, and they never looked at a pair twice or at the pairs they gave up with a move: that is the whole idea.

## Count of pairs with the given sum: from the two ends

[Count of pairs with the given sum](/practice/code/count-of-pairs-with-the-given-sum/): a **sorted** list of **different** numbers and a target. Count the pairs of items, at two different places, that add up to the target.

### By hand

How many pairs of `[1, 2, 3, 4, 5, 6, 7]` add up to 8?

<details>
<summary>Answer</summary>

**3**: 1 + 7, 2 + 6 and 3 + 5. (4 + 4 is not a pair: it would need two places with the 4.)

</details>

### Step 1: the slow way

Look at every pair of places.

````carousel

```python
# Step 1, the slow way: Count of pairs with the given sum. A sorted list
# of different numbers and a target. How many pairs of items (two
# different places) add up to the target? Look at every pair.
def pairs_slow(nums, target):
    count = 0
    looks = 0
    for i in range(len(nums)):
        for j in range(i + 1, len(nums)):
            looks += 1
            if nums[i] + nums[j] == target:
                count += 1
    return count, looks


for nums, target in (([1, 2, 3, 4, 5, 6, 7], 8), ([2, 4, 6, 8], 7),
                     ([1, 3, 5, 7, 9], 12)):
    count, looks = pairs_slow(nums, target)
    print(f"{nums}, target {target}: {count} pairs, {looks} looks")

# 100,000 even numbers 0, 2, 4, ... and target 100,000. Counted, not run.
n = 100000
print(f"{n:,} items: {n * (n - 1) // 2:,} looks")
```

```text
[1, 2, 3, 4, 5, 6, 7], target 8: 3 pairs, 21 looks
[2, 4, 6, 8], target 7: 0 pairs, 6 looks
[1, 3, 5, 7, 9], target 12: 2 pairs, 10 looks
100,000 items: 4,999,950,000 looks
```

<!-- slide -->

```javascript
// Step 1, the slow way: Count of pairs with the given sum. A sorted list
// of different numbers and a target. How many pairs of items (two
// different places) add up to the target? Look at every pair.
function pairsSlow(nums, target) {
  let count = 0;
  let looks = 0;
  for (let i = 0; i < nums.length; i++) {
    for (let j = i + 1; j < nums.length; j++) {
      looks += 1;
      if (nums[i] + nums[j] === target) count += 1;
    }
  }
  return [count, looks];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const cases = [[[1, 2, 3, 4, 5, 6, 7], 8], [[2, 4, 6, 8], 7],
  [[1, 3, 5, 7, 9], 12]];
for (const [nums, target] of cases) {
  const [count, looks] = pairsSlow(nums, target);
  console.log(`${show(nums)}, target ${target}: ${count} pairs, `
    + `${looks} looks`);
}

// 100,000 even numbers 0, 2, 4, ... and target 100,000. Counted, not run.
const n = 100000;
console.log(`${comma(n)} items: ${comma((n * (n - 1)) / 2)} looks`);
```

```text
[1, 2, 3, 4, 5, 6, 7], target 8: 3 pairs, 21 looks
[2, 4, 6, 8], target 7: 0 pairs, 6 looks
[1, 3, 5, 7, 9], target 12: 2 pairs, 10 looks
100,000 items: 4,999,950,000 looks
```

````

The seven numbers have 21 pairs, and 100,000 numbers have **4,999,950,000** (n × (n − 1) / 2).

### Step 2: a pointer at each end

The list is sorted, so the two ends tell a lot. Put `left` at the smallest and `right` at the biggest. If the two add up to **too little**, the left item cannot make the target with **any** item that is left: the right one is the biggest of them and is still too small. So the left item is given up: `left` moves on. If they add up to **too much**, the right item is too big for every item that is left (the left one is the smallest of them): `right` moves in. If they match, count the pair; the numbers are different, so neither can pair again, and both move. Every look moves a pointer, so there are at most n − 1 looks.

<!-- play: pair-target -->
````carousel

```python
# Step 2, the finished version: the list is sorted, so put one pointer at
# each end. If the two items add up to too little, the left item cannot
# make the target with ANY item that is left (the right one is the biggest
# of them), so the left pointer moves on. If they add up to too much, the
# right item is too big for every item that is left, so the right
# pointer moves in. If they match, count the pair and move both (the
# numbers are different, so neither can pair again). Each look moves a
# pointer: at most n - 1 looks. Checked against step 1.
def pairs_pointers(nums, target):
    left, right = 0, len(nums) - 1
    count = 0
    looks = 0
    while left < right:
        looks += 1
        total = nums[left] + nums[right]
        if total < target:
            left += 1
        elif total > target:
            right -= 1
        else:
            count += 1
            left += 1
            right -= 1
    return count, looks


def pairs_slow(nums, target):
    return sum(1 for i in range(len(nums)) for j in range(i + 1, len(nums))
               if nums[i] + nums[j] == target)


for nums, target in (([1, 2, 3, 4, 5, 6, 7], 8), ([2, 4, 6, 8], 7),
                     ([1, 3, 5, 7, 9], 12)):
    count, looks = pairs_pointers(nums, target)
    print(f"{nums}, target {target}: {count} pairs, {looks} looks")

big = list(range(0, 200000, 2))
count, looks = pairs_pointers(big, 100000)
print(f"{len(big):,} items, target 100,000: {count:,} pairs, "
      f"{looks:,} looks")

seed = 5
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    values = set()
    while len(values) < seed % 12:
        seed = (seed * 75 + 74) % 65537
        values.add(seed % 40)
    nums = sorted(values)
    for target in range(0, 80, 3):
        if pairs_pointers(nums, target)[0] != pairs_slow(nums, target):
            wrong += 1
print(f"300 random lists, many targets, against step 1: {wrong} wrong")
```

```text
[1, 2, 3, 4, 5, 6, 7], target 8: 3 pairs, 3 looks
[2, 4, 6, 8], target 7: 0 pairs, 3 looks
[1, 3, 5, 7, 9], target 12: 2 pairs, 3 looks
100,000 items, target 100,000: 25,000 pairs, 74,999 looks
300 random lists, many targets, against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: the list is sorted, so put one pointer at
// each end. If the two items add up to too little, the left item cannot
// make the target with ANY item that is left (the right one is the biggest
// of them), so the left pointer moves on. If they add up to too much, the
// right item is too big for every item that is left, so the right
// pointer moves in. If they match, count the pair and move both (the
// numbers are different, so neither can pair again). Each look moves a
// pointer: at most n - 1 looks. Checked against step 1.
function pairsPointers(nums, target) {
  let left = 0;
  let right = nums.length - 1;
  let count = 0;
  let looks = 0;
  while (left < right) {
    looks += 1;
    const total = nums[left] + nums[right];
    if (total < target) {
      left += 1;
    } else if (total > target) {
      right -= 1;
    } else {
      count += 1;
      left += 1;
      right -= 1;
    }
  }
  return [count, looks];
}

function pairsSlow(nums, target) {
  let count = 0;
  for (let i = 0; i < nums.length; i++) {
    for (let j = i + 1; j < nums.length; j++) {
      if (nums[i] + nums[j] === target) count += 1;
    }
  }
  return count;
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const cases = [[[1, 2, 3, 4, 5, 6, 7], 8], [[2, 4, 6, 8], 7],
  [[1, 3, 5, 7, 9], 12]];
for (const [nums, target] of cases) {
  const [count, looks] = pairsPointers(nums, target);
  console.log(`${show(nums)}, target ${target}: ${count} pairs, `
    + `${looks} looks`);
}

const big = [];
for (let v = 0; v < 200000; v += 2) big.push(v);
const [count, looks] = pairsPointers(big, 100000);
console.log(`${comma(big.length)} items, target 100,000: ${comma(count)} `
  + `pairs, ${comma(looks)} looks`);

let seed = 5;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const values = new Set();
  const size = seed % 12;
  while (values.size < size) {
    seed = (seed * 75 + 74) % 65537;
    values.add(seed % 40);
  }
  const nums = [...values].sort((x, y) => x - y);
  for (let target = 0; target < 80; target += 3) {
    const got = pairsPointers(nums, target)[0];
    if (got !== pairsSlow(nums, target)) wrong += 1;
  }
}
console.log("300 random lists, many targets, against step 1: "
  + `${wrong} wrong`);
```

```text
[1, 2, 3, 4, 5, 6, 7], target 8: 3 pairs, 3 looks
[2, 4, 6, 8], target 7: 0 pairs, 3 looks
[1, 3, 5, 7, 9], target 12: 2 pairs, 3 looks
100,000 items, target 100,000: 25,000 pairs, 74,999 looks
300 random lists, many targets, against step 1: 0 wrong
```

````

For the 100,000 even numbers and the target 100,000 there are 25,000 pairs, found in **74,999 looks**, not 4.9 billion. Checked against step 1 on 300 random sorted lists and many targets: **0 wrong**. The two ends is the first form of the idea: **opposite directions**, each pointer moving towards the other.

## Pairs with given sum II: runs of equal values

[Pairs with given sum II](/practice/code/pairs-with-given-sum-ii/): the same, but the list is sorted with **repeated values**. Count the pairs of places `i < j` whose items add up to the target, **modulo 10⁹ + 7** (the count can be about 5 × 10⁹).

### By hand

How many pairs of `[1, 1, 2, 2, 3, 3, 4, 4]` add up to 5? And of `[2, 2, 2, 2]` for 4?

<details>
<summary>Answer</summary>

For 5: every 1 pairs with every 4 (2 × 2 = 4 pairs) and every 2 with every 3 (2 × 2 = 4 pairs): **8**. For `[2, 2, 2, 2]` and 4: every two of the four 2s are a pair: 4 × 3 / 2 = **6**.

</details>

### Step 1: the slow way

Look at every pair of places and count, modulo 10⁹ + 7.

````carousel

```python
# Step 1, the slow way: Pairs with given sum II. The list is sorted but
# VALUES REPEAT. Count the pairs of places i < j whose items add up to
# the target, modulo 10^9 + 7. Look at every pair.
MOD = 10**9 + 7


def pairs_slow(nums, target):
    count = 0
    looks = 0
    for i in range(len(nums)):
        for j in range(i + 1, len(nums)):
            looks += 1
            if nums[i] + nums[j] == target:
                count += 1
    return count % MOD, looks


for nums, target in (([1, 1, 2, 2, 3, 3, 4, 4], 5), ([2, 2, 2, 2], 4),
                     ([1, 5, 5, 5, 9], 10)):
    count, looks = pairs_slow(nums, target)
    print(f"{nums}, target {target}: {count} pairs, {looks} looks")

# 50,000 ones then 50,000 twos, target 3: every one pairs with every two.
# Counted, not run: 50,000 * 50,000 pairs, modulo 10^9 + 7.
n = 100000
print(f"{n:,} items: {n * (n - 1) // 2:,} looks, "
      f"{50000 * 50000 % MOD:,} pairs")
```

```text
[1, 1, 2, 2, 3, 3, 4, 4], target 5: 8 pairs, 28 looks
[2, 2, 2, 2], target 4: 6 pairs, 6 looks
[1, 5, 5, 5, 9], target 10: 4 pairs, 10 looks
100,000 items: 4,999,950,000 looks, 499,999,986 pairs
```

<!-- slide -->

```javascript
// Step 1, the slow way: Pairs with given sum II. The list is sorted but
// VALUES REPEAT. Count the pairs of places i < j whose items add up to
// the target, modulo 10^9 + 7. Look at every pair.
const MOD = 1000000007;

function pairsSlow(nums, target) {
  let count = 0;
  let looks = 0;
  for (let i = 0; i < nums.length; i++) {
    for (let j = i + 1; j < nums.length; j++) {
      looks += 1;
      if (nums[i] + nums[j] === target) count += 1;
    }
  }
  return [count % MOD, looks];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const cases = [[[1, 1, 2, 2, 3, 3, 4, 4], 5], [[2, 2, 2, 2], 4],
  [[1, 5, 5, 5, 9], 10]];
for (const [nums, target] of cases) {
  const [count, looks] = pairsSlow(nums, target);
  console.log(`${show(nums)}, target ${target}: ${count} pairs, `
    + `${looks} looks`);
}

// 50,000 ones then 50,000 twos, target 3: every one pairs with every two.
// Counted, not run: 50,000 * 50,000 pairs, modulo 10^9 + 7.
const n = 100000;
console.log(`${comma(n)} items: ${comma((n * (n - 1)) / 2)} looks, `
  + `${comma((50000 * 50000) % MOD)} pairs`);
```

```text
[1, 1, 2, 2, 3, 3, 4, 4], target 5: 8 pairs, 28 looks
[2, 2, 2, 2], target 4: 6 pairs, 6 looks
[1, 5, 5, 5, 9], target 10: 4 pairs, 10 looks
100,000 items: 4,999,950,000 looks, 499,999,986 pairs
```

````

For 50,000 ones and 50,000 twos with the target 3, every one pairs with every two: 50,000 × 50,000 = 2,500,000,000 pairs, which is **499,999,986** modulo 10⁹ + 7, and the slow way looks at 4,999,950,000 pairs.

### Step 2: count the runs

The same two pointers, but when the sum is right there may be a **run** of equal items at each pointer. If `left` and `right` stand on **different** values, every item of the left run pairs with every item of the right run: (length of the left run) × (length of the right run) pairs, and both pointers jump past their runs. If they stand on the **same** value, every two items of the run between them pair: m × (m − 1) / 2 for m items, and the search is over (everything between the pointers is that value).

````carousel

```python
# Step 2, the finished version: the same two pointers as step 2 of the
# last problem, but when the sum is right there may be a RUN of equal
# items at each pointer. If left and right stand on different values,
# every item of the left run pairs with every item of the right run:
# (length of left run) * (length of right run) pairs; then both pointers
# jump past their runs. If they stand on the SAME value, every two items
# of the run between them pair: m * (m - 1) / 2 for m items, and the
# search is over. Checked against step 1.
MOD = 10**9 + 7


def pairs_runs(nums, target):
    left, right = 0, len(nums) - 1
    count = 0
    looks = 0
    while left < right:
        looks += 1
        total = nums[left] + nums[right]
        if total < target:
            left += 1
        elif total > target:
            right -= 1
        elif nums[left] == nums[right]:
            m = right - left + 1
            count += m * (m - 1) // 2
            break
        else:
            a = nums[left]
            b = nums[right]
            run_a = 0
            while nums[left] == a:
                left += 1
                run_a += 1
            run_b = 0
            while nums[right] == b:
                right -= 1
                run_b += 1
            count += run_a * run_b
    return count % MOD, looks


def pairs_slow(nums, target):
    return sum(1 for i in range(len(nums)) for j in range(i + 1, len(nums))
               if nums[i] + nums[j] == target) % MOD


for nums, target in (([1, 1, 2, 2, 3, 3, 4, 4], 5), ([2, 2, 2, 2], 4),
                     ([1, 5, 5, 5, 9], 10)):
    count, looks = pairs_runs(nums, target)
    print(f"{nums}, target {target}: {count} pairs, looks: {looks}")

big = [1] * 50000 + [2] * 50000
count, looks = pairs_runs(big, 3)
print(f"50,000 ones and 50,000 twos, target 3: {count:,} pairs, "
      f"looks: {looks}")
count, looks = pairs_runs([7] * 100000, 14)
print(f"100,000 sevens, target 14: {count:,} pairs, looks: {looks}")

seed = 7
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    nums = []
    for _ in range(seed % 14):
        seed = (seed * 75 + 74) % 65537
        nums.append(seed % 8)
    nums.sort()
    for target in range(0, 16):
        if pairs_runs(nums, target)[0] != pairs_slow(nums, target):
            wrong += 1
print(f"300 random lists with repeats, every target, against step 1: "
      f"{wrong} wrong")
```

```text
[1, 1, 2, 2, 3, 3, 4, 4], target 5: 8 pairs, looks: 2
[2, 2, 2, 2], target 4: 6 pairs, looks: 1
[1, 5, 5, 5, 9], target 10: 4 pairs, looks: 2
50,000 ones and 50,000 twos, target 3: 499,999,986 pairs, looks: 1
100,000 sevens, target 14: 999,949,972 pairs, looks: 1
300 random lists with repeats, every target, against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: the same two pointers as step 2 of the
// last problem, but when the sum is right there may be a RUN of equal
// items at each pointer. If left and right stand on different values,
// every item of the left run pairs with every item of the right run:
// (length of left run) * (length of right run) pairs; then both pointers
// jump past their runs. If they stand on the SAME value, every two items
// of the run between them pair: m * (m - 1) / 2 for m items, and the
// search is over. Checked against step 1.
const MOD = 1000000007;

function pairsRuns(nums, target) {
  let left = 0;
  let right = nums.length - 1;
  let count = 0;
  let looks = 0;
  while (left < right) {
    looks += 1;
    const total = nums[left] + nums[right];
    if (total < target) {
      left += 1;
    } else if (total > target) {
      right -= 1;
    } else if (nums[left] === nums[right]) {
      const m = right - left + 1;
      count += (m * (m - 1)) / 2;
      break;
    } else {
      const a = nums[left];
      const b = nums[right];
      let runA = 0;
      while (nums[left] === a) {
        left += 1;
        runA += 1;
      }
      let runB = 0;
      while (nums[right] === b) {
        right -= 1;
        runB += 1;
      }
      count += runA * runB;
    }
  }
  return [count % MOD, looks];
}

function pairsSlow(nums, target) {
  let count = 0;
  for (let i = 0; i < nums.length; i++) {
    for (let j = i + 1; j < nums.length; j++) {
      if (nums[i] + nums[j] === target) count += 1;
    }
  }
  return count % MOD;
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const cases = [[[1, 1, 2, 2, 3, 3, 4, 4], 5], [[2, 2, 2, 2], 4],
  [[1, 5, 5, 5, 9], 10]];
for (const [nums, target] of cases) {
  const [count, looks] = pairsRuns(nums, target);
  console.log(`${show(nums)}, target ${target}: ${count} pairs, `
    + `looks: ${looks}`);
}

const big = new Array(50000).fill(1).concat(new Array(50000).fill(2));
let [count, looks] = pairsRuns(big, 3);
console.log(`50,000 ones and 50,000 twos, target 3: ${comma(count)} pairs, `
  + `looks: ${looks}`);
[count, looks] = pairsRuns(new Array(100000).fill(7), 14);
console.log(`100,000 sevens, target 14: ${comma(count)} pairs, `
  + `looks: ${looks}`);

let seed = 7;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const nums = [];
  const size = seed % 14;
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    nums.push(seed % 8);
  }
  nums.sort((x, y) => x - y);
  for (let target = 0; target < 16; target++) {
    const got = pairsRuns(nums, target)[0];
    if (got !== pairsSlow(nums, target)) wrong += 1;
  }
}
console.log("300 random lists with repeats, every target, against step 1: "
  + `${wrong} wrong`);
```

```text
[1, 1, 2, 2, 3, 3, 4, 4], target 5: 8 pairs, looks: 2
[2, 2, 2, 2], target 4: 6 pairs, looks: 1
[1, 5, 5, 5, 9], target 10: 4 pairs, looks: 2
50,000 ones and 50,000 twos, target 3: 499,999,986 pairs, looks: 1
100,000 sevens, target 14: 999,949,972 pairs, looks: 1
300 random lists with repeats, every target, against step 1: 0 wrong
```

````

The 50,000 ones and 50,000 twos take **1 look**, and 100,000 sevens with the target 14 take 1 look and give 4,999,950,000 pairs, which is 999,949,972 modulo 10⁹ + 7. Checked against step 1 on 300 random lists with repeats and every target: **0 wrong**.

## Pairs with Given Difference: both pointers move forward

[Pairs with Given Difference](/practice/code/pairs-with-given-difference/): a list that is **not sorted** and can repeat values, and a number k. Count the **different** pairs of values (a, b) whose difference is k: `|a - b| = k`. A pair is the same pair whichever places its values come from.

### By hand

How many different pairs of `[1, 5, 3, 4, 2]` have the difference 3? And of `[1, 1, 1, 1]` for the difference 0?

<details>
<summary>Answer</summary>

For 3: 1 and 4, and 2 and 5: **2** pairs. For `[1, 1, 1, 1]` and 0: the pair (1, 1) is one pair, however many 1s there are: **1**.

</details>

### Step 1: the slow way

Look at every pair of places, and keep the value pairs in a set.

````carousel

```python
# Step 1, the slow way: Pairs with Given Difference. The list is NOT sorted
# and can repeat values. Count the DIFFERENT pairs of values (a, b) in it
# whose difference is k: |a - b| = k. A pair is the same pair whichever
# places its values come from. Look at every pair of places and keep the
# value pairs in a set.
def diff_slow(nums, k):
    found = set()
    looks = 0
    for i in range(len(nums)):
        for j in range(i + 1, len(nums)):
            looks += 1
            if abs(nums[i] - nums[j]) == k:
                found.add((min(nums[i], nums[j]), max(nums[i], nums[j])))
    return len(found), looks


for nums, k in (([1, 5, 3, 4, 2], 3), ([1, 1, 1, 1], 0),
                ([3, 1, 4, 1, 5, 9, 2, 6], 2), ([1, 2], 5)):
    count, looks = diff_slow(nums, k)
    print(f"{nums}, k = {k}: pairs: {count}, looks: {looks}")

n = 100000
print(f"{n:,} items: {n * (n - 1) // 2:,} looks")
```

```text
[1, 5, 3, 4, 2], k = 3: pairs: 2, looks: 10
[1, 1, 1, 1], k = 0: pairs: 1, looks: 6
[3, 1, 4, 1, 5, 9, 2, 6], k = 2: pairs: 4, looks: 28
[1, 2], k = 5: pairs: 0, looks: 1
100,000 items: 4,999,950,000 looks
```

<!-- slide -->

```javascript
// Step 1, the slow way: Pairs with Given Difference. The list is NOT sorted
// and can repeat values. Count the DIFFERENT pairs of values (a, b) in it
// whose difference is k: |a - b| = k. A pair is the same pair whichever
// places its values come from. Look at every pair of places and keep the
// value pairs in a set.
function diffSlow(nums, k) {
  const found = new Set();
  let looks = 0;
  for (let i = 0; i < nums.length; i++) {
    for (let j = i + 1; j < nums.length; j++) {
      looks += 1;
      if (Math.abs(nums[i] - nums[j]) === k) {
        const lo = Math.min(nums[i], nums[j]);
        found.add(lo + "," + Math.max(nums[i], nums[j]));
      }
    }
  }
  return [found.size, looks];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const cases = [[[1, 5, 3, 4, 2], 3], [[1, 1, 1, 1], 0],
  [[3, 1, 4, 1, 5, 9, 2, 6], 2], [[1, 2], 5]];
for (const [nums, k] of cases) {
  const [count, looks] = diffSlow(nums, k);
  console.log(`${show(nums)}, k = ${k}: pairs: ${count}, looks: ${looks}`);
}

const n = 100000;
console.log(`${comma(n)} items: ${comma((n * (n - 1)) / 2)} looks`);
```

```text
[1, 5, 3, 4, 2], k = 3: pairs: 2, looks: 10
[1, 1, 1, 1], k = 0: pairs: 1, looks: 6
[3, 1, 4, 1, 5, 9, 2, 6], k = 2: pairs: 4, looks: 28
[1, 2], k = 5: pairs: 0, looks: 1
100,000 items: 4,999,950,000 looks
```

````

For 100,000 numbers that is again 4,999,950,000 looks.

### Step 2: sort, and let both pointers walk forward

Sort and keep only the **different** values, so that a different pair is simply a pair of places. Now both pointers walk **in the same direction**: `i` is the smaller value and `j` the bigger one. If `u[j] - u[i]` is too small, a bigger partner is needed: `j` moves on. If it is too big, this smaller value has no partner among the rest (every later one is even bigger): `i` moves on. If it is exact, count the pair and move both. Neither pointer ever goes back, so there are at most 2 × (the number of different values) looks. For k = 0 the pairs are the values that occur at least twice, which a count of each value gives.

````carousel

```python
# Step 2, the finished version: sort, and keep only the DIFFERENT values
# in order, so that "a different pair" is simply a pair of places. Now
# both pointers walk forward: i is the smaller value, j the bigger. If
# u[j] - u[i] is too small, a bigger partner is needed: j moves on. If
# it is too big, this smaller value has no partner among the rest (every
# later one is even bigger): i moves on. If it is exact, count it and
# move both. i and j never go back: at most 2 * m looks. For k = 0 the
# pairs are the values that occur at least twice. Checked against step 1.
def diff_pointers(nums, k):
    if k == 0:
        seen = {}
        for x in nums:
            seen[x] = seen.get(x, 0) + 1
        return sum(1 for c in seen.values() if c >= 2), len(nums)
    u = sorted(set(nums))
    i, j = 0, 1
    count = 0
    looks = 0
    while j < len(u):
        looks += 1
        gap = u[j] - u[i]
        if gap < k:
            j += 1
        elif gap > k:
            i += 1
            if i == j:
                j += 1
        else:
            count += 1
            i += 1
            j += 1
    return count, looks


def diff_slow(nums, k):
    return len({(min(a, b), max(a, b)) for i, a in enumerate(nums)
                for b in nums[i + 1:] if abs(a - b) == k})


for nums, k in (([1, 5, 3, 4, 2], 3), ([1, 1, 1, 1], 0),
                ([3, 1, 4, 1, 5, 9, 2, 6], 2), ([1, 2], 5)):
    count, looks = diff_pointers(nums, k)
    print(f"{nums}, k = {k}: pairs: {count}, looks: {looks}")

seed = 12345
big = []
for _ in range(100000):
    seed = seed * 48271 % 2147483647
    big.append(seed % 1000000)
count, looks = diff_pointers(big, 17)
print(f"100,000 values below 1,000,000, k = 17: pairs: {count:,}, "
      f"looks: {looks:,}")

seed = 9
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    nums = []
    for _ in range(seed % 14):
        seed = (seed * 75 + 74) % 65537
        nums.append(seed % 12)
    for k in range(0, 14):
        if diff_pointers(nums, k)[0] != diff_slow(nums, k):
            wrong += 1
print(f"300 random lists with repeats, k from 0 to 13, against step 1: "
      f"{wrong} wrong")
```

```text
[1, 5, 3, 4, 2], k = 3: pairs: 2, looks: 4
[1, 1, 1, 1], k = 0: pairs: 1, looks: 4
[3, 1, 4, 1, 5, 9, 2, 6], k = 2: pairs: 4, looks: 7
[1, 2], k = 5: pairs: 0, looks: 1
100,000 values below 1,000,000, k = 17: pairs: 9,068, looks: 163,769
300 random lists with repeats, k from 0 to 13, against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: sort, and keep only the DIFFERENT values
// in order, so that "a different pair" is simply a pair of places. Now
// both pointers walk forward: i is the smaller value, j the bigger. If
// u[j] - u[i] is too small, a bigger partner is needed: j moves on. If
// it is too big, this smaller value has no partner among the rest (every
// later one is even bigger): i moves on. If it is exact, count it and
// move both. i and j never go back: at most 2 * m looks. For k = 0 the
// pairs are the values that occur at least twice. Checked against step 1.
function diffPointers(nums, k) {
  if (k === 0) {
    const seen = new Map();
    for (const x of nums) seen.set(x, (seen.get(x) || 0) + 1);
    let twice = 0;
    for (const c of seen.values()) if (c >= 2) twice += 1;
    return [twice, nums.length];
  }
  const u = [...new Set(nums)].sort((x, y) => x - y);
  let i = 0;
  let j = 1;
  let count = 0;
  let looks = 0;
  while (j < u.length) {
    looks += 1;
    const gap = u[j] - u[i];
    if (gap < k) {
      j += 1;
    } else if (gap > k) {
      i += 1;
      if (i === j) j += 1;
    } else {
      count += 1;
      i += 1;
      j += 1;
    }
  }
  return [count, looks];
}

function diffSlow(nums, k) {
  const found = new Set();
  for (let i = 0; i < nums.length; i++) {
    for (let j = i + 1; j < nums.length; j++) {
      if (Math.abs(nums[i] - nums[j]) === k) {
        const lo = Math.min(nums[i], nums[j]);
        found.add(lo + "," + Math.max(nums[i], nums[j]));
      }
    }
  }
  return found.size;
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const cases = [[[1, 5, 3, 4, 2], 3], [[1, 1, 1, 1], 0],
  [[3, 1, 4, 1, 5, 9, 2, 6], 2], [[1, 2], 5]];
for (const [nums, k] of cases) {
  const [count, looks] = diffPointers(nums, k);
  console.log(`${show(nums)}, k = ${k}: pairs: ${count}, looks: ${looks}`);
}

let seed = 12345;
const big = [];
for (let t = 0; t < 100000; t++) {
  seed = (seed * 48271) % 2147483647;
  big.push(seed % 1000000);
}
const [count, looks] = diffPointers(big, 17);
console.log("100,000 values below 1,000,000, k = 17: "
  + `pairs: ${comma(count)}, looks: ${comma(looks)}`);

seed = 9;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const nums = [];
  const size = seed % 14;
  for (let m = 0; m < size; m++) {
    seed = (seed * 75 + 74) % 65537;
    nums.push(seed % 12);
  }
  for (let k = 0; k < 14; k++) {
    if (diffPointers(nums, k)[0] !== diffSlow(nums, k)) wrong += 1;
  }
}
console.log("300 random lists with repeats, k from 0 to 13, against "
  + `step 1: ${wrong} wrong`);
```

```text
[1, 5, 3, 4, 2], k = 3: pairs: 2, looks: 4
[1, 1, 1, 1], k = 0: pairs: 1, looks: 4
[3, 1, 4, 1, 5, 9, 2, 6], k = 2: pairs: 4, looks: 7
[1, 2], k = 5: pairs: 0, looks: 1
100,000 values below 1,000,000, k = 17: pairs: 9,068, looks: 163,769
300 random lists with repeats, k from 0 to 13, against step 1: 0 wrong
```

````

For 100,000 values below 1,000,000 and k = 17 there are 9,068 pairs, found in **163,769 looks** after the sort. Checked against step 1 on 300 random lists with repeats and every k from 0 to 13: **0 wrong**. This is the second form of the idea: **the same direction**, a gap that grows when the far pointer moves and shrinks when the near one does.

## Subarray with given sum: a window

[Subarray with given sum](/practice/code/subarray-with-given-sum/) is on the site already: every number is **positive**; find the run of numbers next to each other that adds up to the target, the one that starts earliest, or `[-1]`.

### By hand

Which run of `[1, 2, 3, 7, 5]` adds up to 12? And of `[2, 4, 6]` for 5?

<details>
<summary>Answer</summary>

**[2, 3, 7]**: 2 + 3 + 7 = 12 (1 + 2 + 3 + 7 = 13 is too much, 3 + 7 + 5 = 15 too). For `[2, 4, 6]` and 5 there is none: **[-1]**.

</details>

### Step 1: the slow way

From each start, add numbers until the sum reaches the target or passes it.

````carousel

```python
# Step 1, the slow way: Subarray with given sum. Every number is
# POSITIVE. Find the run of numbers next to each other that adds up to the
# target (the one that starts earliest), or [-1]. From each start, add
# numbers until the sum reaches the target or passes it. Count the
# numbers added.
def run_slow(nums, target):
    adds = 0
    for start in range(len(nums)):
        total = 0
        for end in range(start, len(nums)):
            total += nums[end]
            adds += 1
            if total == target:
                return nums[start:end + 1], adds
            if total > target:
                break
    return [-1], adds


for nums, target in (([1, 2, 3, 7, 5], 12), ([3, 1, 4, 1, 5], 14),
                     ([2, 4, 6], 5)):
    found, adds = run_slow(nums, target)
    print(f"{nums}, target {target}: {found}, {adds} adds")

ones = [1] * 1500
found, adds = run_slow(ones, 1501)
print(f"1,500 ones, target 1,501: {found}, {adds:,} adds")
```

```text
[1, 2, 3, 7, 5], target 12: [2, 3, 7], 7 adds
[3, 1, 4, 1, 5], target 14: [3, 1, 4, 1, 5], 5 adds
[2, 4, 6], target 5: [-1], 5 adds
1,500 ones, target 1,501: [-1], 1,125,750 adds
```

<!-- slide -->

```javascript
// Step 1, the slow way: Subarray with given sum. Every number is
// POSITIVE. Find the run of numbers next to each other that adds up to the
// target (the one that starts earliest), or [-1]. From each start, add
// numbers until the sum reaches the target or passes it. Count the
// numbers added.
function runSlow(nums, target) {
  let adds = 0;
  for (let start = 0; start < nums.length; start++) {
    let total = 0;
    for (let end = start; end < nums.length; end++) {
      total += nums[end];
      adds += 1;
      if (total === target) return [nums.slice(start, end + 1), adds];
      if (total > target) break;
    }
  }
  return [[-1], adds];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const cases = [[[1, 2, 3, 7, 5], 12], [[3, 1, 4, 1, 5], 14],
  [[2, 4, 6], 5]];
for (const [nums, target] of cases) {
  const [found, adds] = runSlow(nums, target);
  console.log(`${show(nums)}, target ${target}: ${show(found)}, `
    + `${adds} adds`);
}

const ones = new Array(1500).fill(1);
const [found, adds] = runSlow(ones, 1501);
console.log(`1,500 ones, target 1,501: ${show(found)}, `
  + `${comma(adds)} adds`);
```

```text
[1, 2, 3, 7, 5], target 12: [2, 3, 7], 7 adds
[3, 1, 4, 1, 5], target 14: [3, 1, 4, 1, 5], 5 adds
[2, 4, 6], target 5: [-1], 5 adds
1,500 ones, target 1,501: [-1], 1,125,750 adds
```

````

For 1,500 ones and the target 1,501 (no run works) every start adds up to the end of the list: **1,125,750 adds**.

### Step 2: a window that grows and shrinks

Keep a window `[left, right)` and its sum. All the numbers are positive, so taking in the next number only makes the sum bigger, and dropping the first only smaller. If the sum is too small, take in the next number (`right` moves on). If it is too big, drop the first number (`left` moves on): no window that starts at `left` and is at least this long can work, because it is even bigger, so `left` is given up. Both pointers only move forward, so there are at most 2 × n steps.

````carousel

```python
# Step 2, the finished version: a window [left, right) that grows and
# shrinks. All numbers are positive, so adding a number only makes the
# window's sum bigger, and removing the first number only smaller. If
# the sum is too small, take in the next number (right moves on). If it
# is too big, drop the first number (left moves on): no window that
# starts at left and is at least this long can work, because it is even
# bigger. Both pointers only move forward, so there are at most 2 * n
# steps. Checked against step 1.
def run_window(nums, target):
    left = 0
    total = 0
    steps = 0
    for right in range(len(nums)):
        total += nums[right]
        steps += 1
        while total > target:
            total -= nums[left]
            left += 1
            steps += 1
        if total == target:
            return nums[left:right + 1], steps
    return [-1], steps


def run_slow(nums, target):
    for start in range(len(nums)):
        total = 0
        for end in range(start, len(nums)):
            total += nums[end]
            if total == target:
                return nums[start:end + 1]
            if total > target:
                break
    return [-1]


for nums, target in (([1, 2, 3, 7, 5], 12), ([3, 1, 4, 1, 5], 14),
                     ([2, 4, 6], 5)):
    found, steps = run_window(nums, target)
    print(f"{nums}, target {target}: {found}, {steps} steps")

ones = [1] * 1500
found, steps = run_window(ones, 1501)
print(f"1,500 ones, target 1,501: {found}, {steps:,} steps")
seed = 12345
big = []
for _ in range(100000):
    seed = seed * 48271 % 2147483647
    big.append(1 + seed % 1000)
found, steps = run_window(big, 10**12)
print(f"100,000 numbers, target 10^12: {found}, {steps:,} steps")

seed = 3
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    nums = []
    for _ in range(1 + seed % 10):
        seed = (seed * 75 + 74) % 65537
        nums.append(1 + seed % 9)
    for target in range(1, 40):
        if run_window(nums, target)[0] != run_slow(nums, target):
            wrong += 1
print(f"300 random lists, every target from 1 to 39, against step 1: "
      f"{wrong} wrong")
```

```text
[1, 2, 3, 7, 5], target 12: [2, 3, 7], 5 steps
[3, 1, 4, 1, 5], target 14: [3, 1, 4, 1, 5], 5 steps
[2, 4, 6], target 5: [-1], 6 steps
1,500 ones, target 1,501: [-1], 1,500 steps
100,000 numbers, target 10^12: [-1], 100,000 steps
300 random lists, every target from 1 to 39, against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: a window [left, right) that grows and
// shrinks. All numbers are positive, so adding a number only makes the
// window's sum bigger, and removing the first number only smaller. If
// the sum is too small, take in the next number (right moves on). If it
// is too big, drop the first number (left moves on): no window that
// starts at left and is at least this long can work, because it is even
// bigger. Both pointers only move forward, so there are at most 2 * n
// steps. Checked against step 1.
function runWindow(nums, target) {
  let left = 0;
  let total = 0;
  let steps = 0;
  for (let right = 0; right < nums.length; right++) {
    total += nums[right];
    steps += 1;
    while (total > target) {
      total -= nums[left];
      left += 1;
      steps += 1;
    }
    if (total === target) return [nums.slice(left, right + 1), steps];
  }
  return [[-1], steps];
}

function runSlow(nums, target) {
  for (let start = 0; start < nums.length; start++) {
    let total = 0;
    for (let end = start; end < nums.length; end++) {
      total += nums[end];
      if (total === target) return nums.slice(start, end + 1);
      if (total > target) break;
    }
  }
  return [-1];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const cases = [[[1, 2, 3, 7, 5], 12], [[3, 1, 4, 1, 5], 14],
  [[2, 4, 6], 5]];
for (const [nums, target] of cases) {
  const [found, steps] = runWindow(nums, target);
  console.log(`${show(nums)}, target ${target}: ${show(found)}, `
    + `${steps} steps`);
}

const ones = new Array(1500).fill(1);
let [found, steps] = runWindow(ones, 1501);
console.log(`1,500 ones, target 1,501: ${show(found)}, `
  + `${comma(steps)} steps`);
let seed = 12345;
const big = [];
for (let i = 0; i < 100000; i++) {
  seed = (seed * 48271) % 2147483647;
  big.push(1 + (seed % 1000));
}
[found, steps] = runWindow(big, 10 ** 12);
console.log(`100,000 numbers, target 10^12: ${show(found)}, `
  + `${comma(steps)} steps`);

seed = 3;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const nums = [];
  const size = 1 + (seed % 10);
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    nums.push(1 + (seed % 9));
  }
  for (let target = 1; target < 40; target++) {
    if (show(runWindow(nums, target)[0]) !== show(runSlow(nums, target))) {
      wrong += 1;
    }
  }
}
console.log("300 random lists, every target from 1 to 39, against step 1: "
  + `${wrong} wrong`);
```

```text
[1, 2, 3, 7, 5], target 12: [2, 3, 7], 5 steps
[3, 1, 4, 1, 5], target 14: [3, 1, 4, 1, 5], 5 steps
[2, 4, 6], target 5: [-1], 6 steps
1,500 ones, target 1,501: [-1], 1,500 steps
100,000 numbers, target 10^12: [-1], 100,000 steps
300 random lists, every target from 1 to 39, against step 1: 0 wrong
```

````

The 1,500 ones take **1,500 steps**, and 100,000 numbers with a target nobody reaches take 100,000. Checked against step 1 on 300 random lists and every target from 1 to 39: **0 wrong**. The positive numbers are what make "too big" final: with a negative number dropping the first number could make the sum bigger, and the window would be wrong; that case is solved with prefix sums and a map (lecture 11 and Hashing 1).

## Container With Most Water: give up the shorter wall

[Container With Most Water](/practice/code/container-with-most-water/) is on the site already: `height[i]` is the height of a wall at place `i`. Two walls and the ground hold `min(height of the two) × (the distance between them)` of water. Return the most any pair can hold.

### By hand

For `[1, 8, 6, 2, 5, 4, 8, 3, 7]` which pair do you expect to hold the most?

<details>
<summary>Answer</summary>

The walls of height 8 (place 1) and 7 (place 8): `min(8, 7) × 7 = 49`. A pair that is closer is narrower, and a wall that is shorter holds less.

</details>

### Step 1: the slow way

Try every pair.

````carousel

```python
# Step 1, the slow way: Container With Most Water. Walls stand at places
# 0, 1, 2, ... with the given heights. Two walls, i < j, hold
# min(height[i], height[j]) * (j - i) of water. Which pair holds the
# most? Try every pair.
def water_slow(height):
    best = 0
    looks = 0
    for i in range(len(height)):
        for j in range(i + 1, len(height)):
            looks += 1
            best = max(best, min(height[i], height[j]) * (j - i))
    return best, looks


for height in ([1, 8, 6, 2, 5, 4, 8, 3, 7], [1, 1], [4, 3, 2, 1, 4]):
    best, looks = water_slow(height)
    print(f"{height}: {best}, {looks} looks")

seed = 12345
big = []
for _ in range(2000):
    seed = seed * 48271 % 2147483647
    big.append(seed % 10000)
best, looks = water_slow(big)
print(f"2,000 walls: {best:,}, {looks:,} looks")
n = 100000
print(f"100,000 walls: {n * (n - 1) // 2:,} looks")
```

```text
[1, 8, 6, 2, 5, 4, 8, 3, 7]: 49, 36 looks
[1, 1]: 1, 1 looks
[4, 3, 2, 1, 4]: 16, 10 looks
2,000 walls: 19,393,083, 1,999,000 looks
100,000 walls: 4,999,950,000 looks
```

<!-- slide -->

```javascript
// Step 1, the slow way: Container With Most Water. Walls stand at places
// 0, 1, 2, ... with the given heights. Two walls, i < j, hold
// min(height[i], height[j]) * (j - i) of water. Which pair holds the
// most? Try every pair.
function waterSlow(height) {
  let best = 0;
  let looks = 0;
  for (let i = 0; i < height.length; i++) {
    for (let j = i + 1; j < height.length; j++) {
      looks += 1;
      best = Math.max(best, Math.min(height[i], height[j]) * (j - i));
    }
  }
  return [best, looks];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const cases = [[1, 8, 6, 2, 5, 4, 8, 3, 7], [1, 1], [4, 3, 2, 1, 4]];
for (const height of cases) {
  const [best, looks] = waterSlow(height);
  console.log(`${show(height)}: ${best}, ${looks} looks`);
}

let seed = 12345;
const big = [];
for (let t = 0; t < 2000; t++) {
  seed = (seed * 48271) % 2147483647;
  big.push(seed % 10000);
}
const [best, looks] = waterSlow(big);
console.log(`2,000 walls: ${comma(best)}, ${comma(looks)} looks`);
const n = 100000;
console.log(`100,000 walls: ${comma((n * (n - 1)) / 2)} looks`);
```

```text
[1, 8, 6, 2, 5, 4, 8, 3, 7]: 49, 36 looks
[1, 1]: 1, 1 looks
[4, 3, 2, 1, 4]: 16, 10 looks
2,000 walls: 19,393,083, 1,999,000 looks
100,000 walls: 4,999,950,000 looks
```

````

For the nine walls it is 36 pairs; for 2,000 walls **1,999,000** pairs; for 100,000 walls **4,999,950,000**.

### Step 2: give up the shorter wall

Start with the two **outer** walls, the widest container. Now move one pointer in. The container is limited by the **shorter** wall. If you move the taller wall in, the width shrinks by one and the height is still at most the shorter wall, which has not changed: the result can only get worse. So the shorter wall can never do better with **any** wall that is left (they are all closer), and it is the one to give up: move **its** pointer in. Every look gives up one wall, so there are n − 1 looks.

<!-- play: water-walls -->
````carousel

```python
# Step 2, the finished version: start with the two OUTER walls, the widest
# container. Then move one pointer in. Moving the TALLER wall in cannot
# help: the width shrinks by one, and the height is still at most the
# shorter wall, which has not changed (it can only get worse). So the
# shorter wall can never do better with any wall that is left, and it is
# the one to give up: move its pointer in. Each look drops one wall: n - 1
# looks. Checked against step 1.
def water_pointers(height):
    left, right = 0, len(height) - 1
    best = 0
    looks = 0
    while left < right:
        looks += 1
        best = max(best, min(height[left], height[right]) * (right - left))
        if height[left] < height[right]:
            left += 1
        else:
            right -= 1
    return best, looks


def water_slow(height):
    return max([min(height[i], height[j]) * (j - i)
                for i in range(len(height))
                for j in range(i + 1, len(height))] or [0])


for height in ([1, 8, 6, 2, 5, 4, 8, 3, 7], [1, 1], [4, 3, 2, 1, 4]):
    best, looks = water_pointers(height)
    print(f"{height}: {best}, {looks} looks")

seed = 12345
big = []
for _ in range(100000):
    seed = seed * 48271 % 2147483647
    big.append(seed % 10000)
best, looks = water_pointers(big)
print(f"100,000 walls: {best:,}, {looks:,} looks")

seed = 7
wrong = 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    height = []
    for _ in range(seed % 12):
        seed = (seed * 75 + 74) % 65537
        height.append(seed % 15)
    if water_pointers(height)[0] != water_slow(height):
        wrong += 1
print(f"500 random lists against step 1: {wrong} wrong")
```

```text
[1, 8, 6, 2, 5, 4, 8, 3, 7]: 49, 8 looks
[1, 1]: 1, 1 looks
[4, 3, 2, 1, 4]: 16, 4 looks
100,000 walls: 993,799,275, 99,999 looks
500 random lists against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: start with the two OUTER walls, the widest
// container. Then move one pointer in. Moving the TALLER wall in cannot
// help: the width shrinks by one, and the height is still at most the
// shorter wall, which has not changed (it can only get worse). So the
// shorter wall can never do better with any wall that is left, and it is
// the one to give up: move its pointer in. Each look drops one wall: n - 1
// looks. Checked against step 1.
function waterPointers(height) {
  let left = 0;
  let right = height.length - 1;
  let best = 0;
  let looks = 0;
  while (left < right) {
    looks += 1;
    const area = Math.min(height[left], height[right]) * (right - left);
    best = Math.max(best, area);
    if (height[left] < height[right]) left += 1;
    else right -= 1;
  }
  return [best, looks];
}

function waterSlow(height) {
  let best = 0;
  for (let i = 0; i < height.length; i++) {
    for (let j = i + 1; j < height.length; j++) {
      best = Math.max(best, Math.min(height[i], height[j]) * (j - i));
    }
  }
  return best;
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const cases = [[1, 8, 6, 2, 5, 4, 8, 3, 7], [1, 1], [4, 3, 2, 1, 4]];
for (const height of cases) {
  const [best, looks] = waterPointers(height);
  console.log(`${show(height)}: ${best}, ${looks} looks`);
}

let seed = 12345;
const big = [];
for (let t = 0; t < 100000; t++) {
  seed = (seed * 48271) % 2147483647;
  big.push(seed % 10000);
}
const [best, looks] = waterPointers(big);
console.log(`100,000 walls: ${comma(best)}, ${comma(looks)} looks`);

seed = 7;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const height = [];
  const size = seed % 12;
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    height.push(seed % 15);
  }
  if (waterPointers(height)[0] !== waterSlow(height)) wrong += 1;
}
console.log(`500 random lists against step 1: ${wrong} wrong`);
```

```text
[1, 8, 6, 2, 5, 4, 8, 3, 7]: 49, 8 looks
[1, 1]: 1, 1 looks
[4, 3, 2, 1, 4]: 16, 4 looks
100,000 walls: 993,799,275, 99,999 looks
500 random lists against step 1: 0 wrong
```

````

For the nine walls it takes **8 looks** and finds 49, and for 100,000 walls **99,999 looks**, where step 1 needs 4,999,950,000. Checked against step 1 on 500 random lists: **0 wrong**. This is the same justification as in the sum: the pointer moves only because the item it leaves is dominated.

## 3 Sum Zero and 3Sum Closest: fix one, move two

[3 Sum Zero](/practice/code/three-sum/) is on the site already (it is the site's Three Sum): return every **different** triple of values, from three different places, that adds up to 0. [3Sum](/practice/code/three-sum-closest/) is new: return the sum of three items that is closest to a target; if two sums are equally close, the smaller one.

### By hand

Which triples of `[-1, 0, 1, 2, -1, -4]` add up to 0? And which sum of three items of `[-1, 2, 1, -4]` is closest to 1?

<details>
<summary>Answer</summary>

**[-1, -1, 2]** and **[-1, 0, 1]**. For the closest sum to 1: the four sums are 2 (−1, 2, 1), −3 (−1, 2, −4), −4 (−1, 1, −4) and −1 (2, 1, −4); the closest to 1 is **2**.

</details>

### Step 1: the slow way

For 3 Sum Zero, try every three places and keep the sorted triples in a set.

````carousel

```python
# Step 1, the slow way: 3 Sum Zero. Find every DIFFERENT triple of values
# in the list (three different places) that adds up to 0. A triple is
# the same whichever order and whichever places. Try every three places
# and keep the sorted triples in a set.
def triples_slow(nums):
    found = set()
    looks = 0
    n = len(nums)
    for i in range(n):
        for j in range(i + 1, n):
            for k in range(j + 1, n):
                looks += 1
                if nums[i] + nums[j] + nums[k] == 0:
                    found.add(tuple(sorted((nums[i], nums[j], nums[k]))))
    return sorted(found), looks


for nums in ([-1, 0, 1, 2, -1, -4], [0, 0, 0, 0], [1, 2, 3]):
    found, looks = triples_slow(nums)
    print(f"{nums}: {[list(t) for t in found]}, {looks} looks")

n = 150
print(f"{n} items: {n * (n - 1) * (n - 2) // 6:,} looks")
n = 100000
print(f"{n:,} items: {n * (n - 1) * (n - 2) // 6:,} looks")
```

```text
[-1, 0, 1, 2, -1, -4]: [[-1, -1, 2], [-1, 0, 1]], 20 looks
[0, 0, 0, 0]: [[0, 0, 0]], 4 looks
[1, 2, 3]: [], 1 looks
150 items: 551,300 looks
100,000 items: 166,661,666,700,000 looks
```

<!-- slide -->

```javascript
// Step 1, the slow way: 3 Sum Zero. Find every DIFFERENT triple of values
// in the list (three different places) that adds up to 0. A triple is
// the same whichever order and whichever places. Try every three places
// and keep the sorted triples in a set.
function triplesSlow(nums) {
  const found = new Map();
  let looks = 0;
  const n = nums.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      for (let k = j + 1; k < n; k++) {
        looks += 1;
        if (nums[i] + nums[j] + nums[k] === 0) {
          const triple = [nums[i], nums[j], nums[k]].sort((x, y) => x - y);
          found.set(triple.join(","), triple);
        }
      }
    }
  }
  const sorted = [...found.values()].sort((p, q) =>
    p[0] - q[0] || p[1] - q[1] || p[2] - q[2]);
  return [sorted, looks];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
for (const nums of [[-1, 0, 1, 2, -1, -4], [0, 0, 0, 0], [1, 2, 3]]) {
  const [found, looks] = triplesSlow(nums);
  console.log(`${show(nums)}: [${found.map(show).join(", ")}], `
    + `${looks} looks`);
}

let n = 150;
console.log(`${n} items: ${comma((n * (n - 1) * (n - 2)) / 6)} looks`);
n = 100000;
console.log(`${comma(n)} items: `
  + `${comma((n * (n - 1) * (n - 2)) / 6)} looks`);
```

```text
[-1, 0, 1, 2, -1, -4]: [[-1, -1, 2], [-1, 0, 1]], 20 looks
[0, 0, 0, 0]: [[0, 0, 0]], 4 looks
[1, 2, 3]: [], 1 looks
150 items: 551,300 looks
100,000 items: 166,661,666,700,000 looks
```

````

For 150 numbers that is 551,300 triples, and for 100,000 numbers **166,661,666,700,000**.

### Step 2: sort, fix the smallest, and run the pair search

Sort. Fix the smallest item of the triple, `nums[i]`. The other two must add up to `-nums[i]`, which is the pair search of the first problem on the items after `i`. That is n pair searches of at most n looks: about n² / 2 looks, not n³ / 6. To report each triple once, **skip** an item equal to the one before it, for `i` and for the two pointers after a hit.

````carousel

```python
# Step 2, the finished version: sort the list. Fix the smallest item of
# the triple, nums[i]; the other two must add up to -nums[i], which is
# the two-pointer pair search of the first problem on the items after i.
# That is n pair searches of at most n looks: about n * n / 2 looks, not
# n^3 / 6. To report each triple once, skip an item equal to the one
# before it, for i and for the pointers. Checked against step 1.
def triples_pointers(nums):
    nums = sorted(nums)
    n = len(nums)
    found = []
    looks = 0
    for i in range(n - 2):
        if i > 0 and nums[i] == nums[i - 1]:
            continue
        left, right = i + 1, n - 1
        while left < right:
            looks += 1
            total = nums[i] + nums[left] + nums[right]
            if total < 0:
                left += 1
            elif total > 0:
                right -= 1
            else:
                found.append([nums[i], nums[left], nums[right]])
                left += 1
                right -= 1
                while left < right and nums[left] == nums[left - 1]:
                    left += 1
                while left < right and nums[right] == nums[right + 1]:
                    right -= 1
    return found, looks


def triples_slow(nums):
    found = set()
    n = len(nums)
    for i in range(n):
        for j in range(i + 1, n):
            for k in range(j + 1, n):
                if nums[i] + nums[j] + nums[k] == 0:
                    found.add(tuple(sorted((nums[i], nums[j], nums[k]))))
    return sorted(found)


for nums in ([-1, 0, 1, 2, -1, -4], [0, 0, 0, 0], [1, 2, 3]):
    found, looks = triples_pointers(nums)
    print(f"{nums}: {found}, {looks} looks")

seed = 12345
big = []
for _ in range(1000):
    seed = seed * 48271 % 2147483647
    big.append(seed % 1001 - 500)
found, looks = triples_pointers(big)
print(f"1,000 numbers from -500 to 500: {len(found):,} triples, "
      f"{looks:,} looks")

seed = 5
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    nums = []
    for _ in range(seed % 12):
        seed = (seed * 75 + 74) % 65537
        nums.append(seed % 11 - 5)
    if [tuple(t) for t in triples_pointers(nums)[0]] != triples_slow(nums):
        wrong += 1
print(f"300 random lists with repeats against step 1: {wrong} wrong")
```

```text
[-1, 0, 1, 2, -1, -4]: [[-1, -1, 2], [-1, 0, 1]], 7 looks
[0, 0, 0, 0]: [[0, 0, 0]], 1 looks
[1, 2, 3]: [], 1 looks
1,000 numbers from -500 to 500: 29,829 triples, 247,024 looks
300 random lists with repeats against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: sort the list. Fix the smallest item of
// the triple, nums[i]; the other two must add up to -nums[i], which is
// the two-pointer pair search of the first problem on the items after i.
// That is n pair searches of at most n looks: about n * n / 2 looks, not
// n^3 / 6. To report each triple once, skip an item equal to the one
// before it, for i and for the pointers. Checked against step 1.
function triplesPointers(list) {
  const nums = [...list].sort((x, y) => x - y);
  const n = nums.length;
  const found = [];
  let looks = 0;
  for (let i = 0; i < n - 2; i++) {
    if (i > 0 && nums[i] === nums[i - 1]) continue;
    let left = i + 1;
    let right = n - 1;
    while (left < right) {
      looks += 1;
      const total = nums[i] + nums[left] + nums[right];
      if (total < 0) {
        left += 1;
      } else if (total > 0) {
        right -= 1;
      } else {
        found.push([nums[i], nums[left], nums[right]]);
        left += 1;
        right -= 1;
        while (left < right && nums[left] === nums[left - 1]) left += 1;
        while (left < right && nums[right] === nums[right + 1]) right -= 1;
      }
    }
  }
  return [found, looks];
}

function triplesSlow(nums) {
  const found = new Set();
  const n = nums.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      for (let k = j + 1; k < n; k++) {
        if (nums[i] + nums[j] + nums[k] === 0) {
          const triple = [nums[i], nums[j], nums[k]].sort((x, y) => x - y);
          found.add(triple.join(","));
        }
      }
    }
  }
  return [...found].sort();
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
for (const nums of [[-1, 0, 1, 2, -1, -4], [0, 0, 0, 0], [1, 2, 3]]) {
  const [found, looks] = triplesPointers(nums);
  console.log(`${show(nums)}: [${found.map(show).join(", ")}], `
    + `${looks} looks`);
}

let seed = 12345;
const big = [];
for (let t = 0; t < 1000; t++) {
  seed = (seed * 48271) % 2147483647;
  big.push((seed % 1001) - 500);
}
const [found, looks] = triplesPointers(big);
console.log("1,000 numbers from -500 to 500: "
  + `${comma(found.length)} triples, ${comma(looks)} looks`);

seed = 5;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const nums = [];
  const size = seed % 12;
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    nums.push((seed % 11) - 5);
  }
  const got = triplesPointers(nums)[0].map((triple) => triple.join(","));
  if (got.sort().join("|") !== triplesSlow(nums).join("|")) wrong += 1;
}
console.log(`300 random lists with repeats against step 1: ${wrong} wrong`);
```

```text
[-1, 0, 1, 2, -1, -4]: [[-1, -1, 2], [-1, 0, 1]], 7 looks
[0, 0, 0, 0]: [[0, 0, 0]], 1 looks
[1, 2, 3]: [], 1 looks
1,000 numbers from -500 to 500: 29,829 triples, 247,024 looks
300 random lists with repeats against step 1: 0 wrong
```

````

For 1,000 numbers from −500 to 500 it finds 29,829 triples in **247,024 looks**, where trying every triple takes 166,167,000. Checked against step 1 on 300 random lists with repeats: **0 wrong**.

### Step 3: the same loop, a different question

3Sum Closest keeps the loop and changes what is done at each look. The sum of the three at a look is compared with the best so far, by the distance to the target (ties go to the smaller sum), and the pointer moves the way that brings the sum nearer: a sum below the target needs a bigger item, so `left` moves on; above, `right` moves in. An exact hit cannot be beaten, so the search stops.

````carousel

```python
# Step 3, the same loop for a different question: 3Sum Closest. Find the
# sum of three items (three different places) that is closest to a
# target. If two sums are equally close, return the smaller one. The
# loop of step 2 is kept: sort, fix nums[i], move two pointers on the
# rest. What changes is what is done at each look: keep the sum that
# is closest so far, and move the pointer that brings the sum nearer the
# target (a sum below the target needs a bigger item: left moves on). An
# exact hit cannot be beaten, so the search stops. Checked against
# a try-everything version.
def three_closest(nums, target):
    nums = sorted(nums)
    n = len(nums)
    best = nums[0] + nums[1] + nums[2]
    looks = 0
    for i in range(n - 2):
        left, right = i + 1, n - 1
        while left < right:
            looks += 1
            total = nums[i] + nums[left] + nums[right]
            gap, best_gap = abs(total - target), abs(best - target)
            if gap < best_gap or (gap == best_gap and total < best):
                best = total
            if total < target:
                left += 1
            elif total > target:
                right -= 1
            else:
                return best, looks
    return best, looks


def closest_slow(nums, target):
    n = len(nums)
    sums = [nums[i] + nums[j] + nums[k] for i in range(n)
            for j in range(i + 1, n) for k in range(j + 1, n)]
    return min(sums, key=lambda s: (abs(s - target), s))


for nums, target in (([-1, 2, 1, -4], 1), ([0, 0, 0], 1),
                     ([1, 1, 1, 0], -100), ([1, 2, 4, 8, 16, 32], 82)):
    best, looks = three_closest(nums, target)
    print(f"{nums}, target {target}: {best}, {looks} looks")

seed = 12345
big = []
for _ in range(1000):
    seed = seed * 48271 % 2147483647
    big.append(seed % 2001 - 1000)
best, looks = three_closest(big, 100001)
print(f"1,000 numbers, target 100,001: {best:,}, {looks:,} looks")

seed = 7
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    nums = []
    for _ in range(3 + seed % 8):
        seed = (seed * 75 + 74) % 65537
        nums.append(seed % 21 - 10)
    for target in range(-30, 31, 5):
        if three_closest(nums, target)[0] != closest_slow(nums, target):
            wrong += 1
print(f"300 random lists, many targets, against a full search: "
      f"{wrong} wrong")
```

```text
[-1, 2, 1, -4], target 1: 2, 3 looks
[0, 0, 0], target 1: 0, 1 looks
[1, 1, 1, 0], target -100: 2, 3 looks
[1, 2, 4, 8, 16, 32], target 82: 56, 10 looks
1,000 numbers, target 100,001: 2,992, 498,501 looks
300 random lists, many targets, against a full search: 0 wrong
```

<!-- slide -->

```javascript
// Step 3, the same loop for a different question: 3Sum Closest. Find the
// sum of three items (three different places) that is closest to a
// target. If two sums are equally close, return the smaller one. The
// loop of step 2 is kept: sort, fix nums[i], move two pointers on the
// rest. What changes is what is done at each look: keep the sum that
// is closest so far, and move the pointer that brings the sum nearer the
// target (a sum below the target needs a bigger item: left moves on). An
// exact hit cannot be beaten, so the search stops. Checked against
// a try-everything version.
function threeClosest(list, target) {
  const nums = [...list].sort((x, y) => x - y);
  const n = nums.length;
  let best = nums[0] + nums[1] + nums[2];
  let looks = 0;
  for (let i = 0; i < n - 2; i++) {
    let left = i + 1;
    let right = n - 1;
    while (left < right) {
      looks += 1;
      const total = nums[i] + nums[left] + nums[right];
      const gap = Math.abs(total - target);
      const bestGap = Math.abs(best - target);
      if (gap < bestGap || (gap === bestGap && total < best)) best = total;
      if (total < target) left += 1;
      else if (total > target) right -= 1;
      else return [best, looks];
    }
  }
  return [best, looks];
}

function closestSlow(nums, target) {
  const n = nums.length;
  let best = null;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      for (let k = j + 1; k < n; k++) {
        const total = nums[i] + nums[j] + nums[k];
        const gap = Math.abs(total - target);
        if (best === null || gap < best.gap
          || (gap === best.gap && total < best.total)) {
          best = { gap, total };
        }
      }
    }
  }
  return best.total;
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const cases = [[[-1, 2, 1, -4], 1], [[0, 0, 0], 1], [[1, 1, 1, 0], -100],
  [[1, 2, 4, 8, 16, 32], 82]];
for (const [nums, target] of cases) {
  const [best, looks] = threeClosest(nums, target);
  console.log(`${show(nums)}, target ${target}: ${best}, ${looks} looks`);
}

let seed = 12345;
const big = [];
for (let t = 0; t < 1000; t++) {
  seed = (seed * 48271) % 2147483647;
  big.push((seed % 2001) - 1000);
}
const [best, looks] = threeClosest(big, 100001);
console.log(`1,000 numbers, target 100,001: ${comma(best)}, `
  + `${comma(looks)} looks`);

seed = 7;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const nums = [];
  const size = 3 + (seed % 8);
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    nums.push((seed % 21) - 10);
  }
  for (let target = -30; target <= 30; target += 5) {
    const got = threeClosest(nums, target)[0];
    if (got !== closestSlow(nums, target)) wrong += 1;
  }
}
console.log("300 random lists, many targets, against a full search: "
  + `${wrong} wrong`);
```

```text
[-1, 2, 1, -4], target 1: 2, 3 looks
[0, 0, 0], target 1: 0, 1 looks
[1, 1, 1, 0], target -100: 2, 3 looks
[1, 2, 4, 8, 16, 32], target 82: 56, 10 looks
1,000 numbers, target 100,001: 2,992, 498,501 looks
300 random lists, many targets, against a full search: 0 wrong
```

````

For `[-1, 2, 1, -4]` and the target 1 the answer 2 takes 3 looks; for `[1, 2, 4, 8, 16, 32]` and the target 82 the answer is 56 (16 + 8 + 32). For 1,000 numbers it takes 498,501 looks. Checked against a full search on 300 random lists and many targets: **0 wrong**.

## Closest pair from sorted arrays: two lists

[Closest pair from sorted arrays](/practice/code/closest-pair-from-sorted-arrays/): two sorted lists, A and B, and a target C. Choose one item a from A and one item b from B so that `a + b` is as close to C as possible. If two choices are equally close, take the smaller `a`, and then the smaller `b`. Return `[a, b]`.

### By hand

For `A = [1, 4, 5, 8, 10]`, `B = [2, 3, 6, 9, 12]` and the target 15, which pair do you choose?

<details>
<summary>Answer</summary>

Several pairs are 1 away from 15: 4 + 12 = 16, 5 + 9 = 14, 8 + 6 = 14 and 10 + 6 = 16. The smallest `a` among them is 4, so the answer is **[4, 12]**.

</details>

### Step 1: the slow way

Try every pair, keeping the best by (distance, a, b).

````carousel

```python
# Step 1, the slow way: Closest pair from sorted arrays. Two sorted lists,
# A and B, and a target C. Choose one item a from A and one item b from B
# so that a + b is as close to C as possible. If two choices are
# equally close, take the smaller a, and then the smaller b. Try every
# pair.
def closest_slow(a_list, b_list, target):
    best = None
    looks = 0
    for a in a_list:
        for b in b_list:
            looks += 1
            key = (abs(a + b - target), a, b)
            if best is None or key < best:
                best = key
    return [best[1], best[2]], looks


for a_list, b_list, target in (([1, 4, 5, 8, 10], [2, 3, 6, 9, 12], 15),
                               ([1, 2, 3], [4, 5, 6], 7),
                               ([1, 3, 5], [2, 4, 6], 100)):
    pair, looks = closest_slow(a_list, b_list, target)
    print(f"{a_list}, {b_list}, target {target}: {pair}, {looks} looks")

n = 100000
print(f"two lists of {n:,}: {n * n:,} looks")
```

```text
[1, 4, 5, 8, 10], [2, 3, 6, 9, 12], target 15: [4, 12], 25 looks
[1, 2, 3], [4, 5, 6], target 7: [1, 6], 9 looks
[1, 3, 5], [2, 4, 6], target 100: [5, 6], 9 looks
two lists of 100,000: 10,000,000,000 looks
```

<!-- slide -->

```javascript
// Step 1, the slow way: Closest pair from sorted arrays. Two sorted lists,
// A and B, and a target C. Choose one item a from A and one item b from B
// so that a + b is as close to C as possible. If two choices are
// equally close, take the smaller a, and then the smaller b. Try every
// pair.
function closestSlow(aList, bList, target) {
  let best = null;
  let looks = 0;
  for (const a of aList) {
    for (const b of bList) {
      looks += 1;
      const key = [Math.abs(a + b - target), a, b];
      if (best === null || key[0] < best[0]
        || (key[0] === best[0] && (a < best[1]
          || (a === best[1] && b < best[2])))) {
        best = key;
      }
    }
  }
  return [[best[1], best[2]], looks];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const cases = [[[1, 4, 5, 8, 10], [2, 3, 6, 9, 12], 15],
  [[1, 2, 3], [4, 5, 6], 7], [[1, 3, 5], [2, 4, 6], 100]];
for (const [aList, bList, target] of cases) {
  const [pair, looks] = closestSlow(aList, bList, target);
  console.log(`${show(aList)}, ${show(bList)}, target ${target}: `
    + `${show(pair)}, ${looks} looks`);
}

const n = 100000;
console.log(`two lists of ${comma(n)}: ${comma(n * n)} looks`);
```

```text
[1, 4, 5, 8, 10], [2, 3, 6, 9, 12], target 15: [4, 12], 25 looks
[1, 2, 3], [4, 5, 6], target 7: [1, 6], 9 looks
[1, 3, 5], [2, 4, 6], target 100: [5, 6], 9 looks
two lists of 100,000: 10,000,000,000 looks
```

````

For two lists of 100,000 that is **10,000,000,000** pairs.

### Step 2: the pair search on two lists

The pair search of the first problem, with its pointers on two **different** lists: `i` at the smallest item of A and `j` at the biggest of B. If `a + b` is below the target, no item of B that is left can bring this `a` closer (this `b` is the biggest of them), so this `a` is done: `i` moves on. If it is above the target, this `b` is too big for every `a` that is left: `j` moves in. Look at the sum at every look and keep the best by (distance, a, b). The two walks meet at the target from both sides, so both neighbours of an exact sum are looked at, and ties are not missed.

````carousel

```python
# Step 2, the finished version: the pair search of the first problem, with
# its two pointers on two DIFFERENT lists. Start at the smallest item of
# A and the biggest of B. If a + b is below the target, no item of B
# that is left can bring this a closer (b is the biggest of them), so
# this a is done: move on in A. If it is above the target, this b is too
# big for every a that is left: move in B. Look at the sum at every
# look and keep the best by (distance, a, b). n + m looks.
# Checked against step 1.
def closest_pointers(a_list, b_list, target):
    i, j = 0, len(b_list) - 1
    best = None
    looks = 0
    while i < len(a_list) and j >= 0:
        looks += 1
        a, b = a_list[i], b_list[j]
        key = (abs(a + b - target), a, b)
        if best is None or key < best:
            best = key
        if a + b < target:
            i += 1
        elif a + b > target:
            j -= 1
        else:
            break
    return [best[1], best[2]], looks


def closest_slow(a_list, b_list, target):
    best = min((abs(a + b - target), a, b) for a in a_list for b in b_list)
    return [best[1], best[2]]


for a_list, b_list, target in (([1, 4, 5, 8, 10], [2, 3, 6, 9, 12], 15),
                               ([1, 2, 3], [4, 5, 6], 7),
                               ([1, 3, 5], [2, 4, 6], 100)):
    pair, looks = closest_pointers(a_list, b_list, target)
    print(f"{a_list}, {b_list}, target {target}: {pair}, {looks} looks")

big_a = list(range(0, 300000, 3))
big_b = list(range(1, 300000, 3))
pair, looks = closest_pointers(big_a, big_b, 400001)
print(f"two lists of 100,000, target 400,001: {pair}, {looks:,} looks")

seed = 3
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    lists = []
    for _ in range(2):
        values = []
        for _ in range(1 + seed % 8):
            seed = (seed * 75 + 74) % 65537
            values.append(seed % 30)
        lists.append(sorted(values))
    for target in range(0, 64, 3):
        if closest_pointers(lists[0], lists[1], target)[0] != \
                closest_slow(lists[0], lists[1], target):
            wrong += 1
print(f"300 random pairs of lists with repeats, many targets, against "
      f"step 1: {wrong} wrong")
```

```text
[1, 4, 5, 8, 10], [2, 3, 6, 9, 12], target 15: [4, 12], 8 looks
[1, 2, 3], [4, 5, 6], target 7: [1, 6], 1 looks
[1, 3, 5], [2, 4, 6], target 100: [5, 6], 3 looks
two lists of 100,000, target 400,001: [100002, 299998], 166,665 looks
300 random pairs of lists with repeats, many targets, against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: the pair search of the first problem, with
// its two pointers on two DIFFERENT lists. Start at the smallest item of
// A and the biggest of B. If a + b is below the target, no item of B
// that is left can bring this a closer (b is the biggest of them), so
// this a is done: move on in A. If it is above the target, this b is too
// big for every a that is left: move in B. Look at the sum at every
// look and keep the best by (distance, a, b). n + m looks.
// Checked against step 1.
const better = (key, best) => best === null || key[0] < best[0]
  || (key[0] === best[0] && (key[1] < best[1]
    || (key[1] === best[1] && key[2] < best[2])));

function closestPointers(aList, bList, target) {
  let i = 0;
  let j = bList.length - 1;
  let best = null;
  let looks = 0;
  while (i < aList.length && j >= 0) {
    looks += 1;
    const a = aList[i];
    const b = bList[j];
    const key = [Math.abs(a + b - target), a, b];
    if (better(key, best)) best = key;
    if (a + b < target) i += 1;
    else if (a + b > target) j -= 1;
    else break;
  }
  return [[best[1], best[2]], looks];
}

function closestSlow(aList, bList, target) {
  let best = null;
  for (const a of aList) {
    for (const b of bList) {
      const key = [Math.abs(a + b - target), a, b];
      if (better(key, best)) best = key;
    }
  }
  return [best[1], best[2]];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const cases = [[[1, 4, 5, 8, 10], [2, 3, 6, 9, 12], 15],
  [[1, 2, 3], [4, 5, 6], 7], [[1, 3, 5], [2, 4, 6], 100]];
for (const [aList, bList, target] of cases) {
  const [pair, looks] = closestPointers(aList, bList, target);
  console.log(`${show(aList)}, ${show(bList)}, target ${target}: `
    + `${show(pair)}, ${looks} looks`);
}

const bigA = [];
const bigB = [];
for (let v = 0; v < 300000; v += 3) {
  bigA.push(v);
  bigB.push(v + 1);
}
const [pair, looks] = closestPointers(bigA, bigB, 400001);
console.log(`two lists of 100,000, target 400,001: ${show(pair)}, `
  + `${comma(looks)} looks`);

let seed = 3;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const lists = [];
  for (let side = 0; side < 2; side++) {
    const values = [];
    const size = 1 + (seed % 8);
    for (let k = 0; k < size; k++) {
      seed = (seed * 75 + 74) % 65537;
      values.push(seed % 30);
    }
    lists.push(values.sort((x, y) => x - y));
  }
  for (let target = 0; target < 64; target += 3) {
    const got = closestPointers(lists[0], lists[1], target)[0];
    if (show(got) !== show(closestSlow(lists[0], lists[1], target))) {
      wrong += 1;
    }
  }
}
console.log("300 random pairs of lists with repeats, many targets, against "
  + `step 1: ${wrong} wrong`);
```

```text
[1, 4, 5, 8, 10], [2, 3, 6, 9, 12], target 15: [4, 12], 8 looks
[1, 2, 3], [4, 5, 6], target 7: [1, 6], 1 looks
[1, 3, 5], [2, 4, 6], target 100: [5, 6], 3 looks
two lists of 100,000, target 400,001: [100002, 299998], 166,665 looks
300 random pairs of lists with repeats, many targets, against step 1: 0 wrong
```

````

For the example the pair is found in 8 looks, not 25. For two lists of 100,000 it takes **166,665 looks**, not 10,000,000,000. Checked against step 1 on 300 random pairs of lists with repeats and many targets: **0 wrong**.

## Array 3 Pointers: advance the smallest

[Array 3 Pointers](/practice/code/array-3-pointers/): three sorted lists A, B and C. Choose one item from each, x, y and z, so that the biggest of the three differences `|x - y|`, `|y - z|`, `|z - x|` is as small as possible; return that number. (The map's "Minimize the absolute difference", choose one item from each of three sorted arrays to minimise `|max - min|`, is the same number: the biggest of the three differences is `max - min`, the **spread**, so one problem serves both.)

### By hand

For `[1, 4, 10]`, `[2, 15, 20]` and `[10, 12]` what is the smallest spread?

<details>
<summary>Answer</summary>

**5**: take 10 from the first list, 15 from the second and 10 from the third: the spread is 15 − 10 = 5. A smaller one is not possible: the second list has nothing between 2 and 15, and 2 is far from every item of the other two.

</details>

### Step 1: the slow way

Try every triple.

````carousel

```python
# Step 1, the slow way: Array 3 Pointers (and Minimize the absolute
# difference, which asks for the same number). Three sorted lists A, B, C.
# Choose one item from each, x, y, z, so that the biggest of the three
# differences |x - y|, |y - z|, |z - x| is as small as possible. That
# biggest difference is max(x, y, z) - min(x, y, z), the spread of the
# three. Try every triple.
def spread_slow(a_list, b_list, c_list):
    best = None
    looks = 0
    for x in a_list:
        for y in b_list:
            for z in c_list:
                looks += 1
                spread = max(x, y, z) - min(x, y, z)
                if best is None or spread < best:
                    best = spread
    return best, looks


for a_list, b_list, c_list in (([1, 4, 10], [2, 15, 20], [10, 12]),
                               ([20, 24, 100], [2, 19, 22, 79, 800],
                                [10, 12, 23, 24, 119]),
                               ([5], [5], [5])):
    best, looks = spread_slow(a_list, b_list, c_list)
    print(f"{a_list}, {b_list}, {c_list}: {best}, {looks} looks")

n = 1000
print(f"three lists of {n:,}: {n * n * n:,} looks")
```

```text
[1, 4, 10], [2, 15, 20], [10, 12]: 5, 18 looks
[20, 24, 100], [2, 19, 22, 79, 800], [10, 12, 23, 24, 119]: 2, 75 looks
[5], [5], [5]: 0, 1 looks
three lists of 1,000: 1,000,000,000 looks
```

<!-- slide -->

```javascript
// Step 1, the slow way: Array 3 Pointers (and Minimize the absolute
// difference, which asks for the same number). Three sorted lists A, B, C.
// Choose one item from each, x, y, z, so that the biggest of the three
// differences |x - y|, |y - z|, |z - x| is as small as possible. That
// biggest difference is max(x, y, z) - min(x, y, z), the spread of the
// three. Try every triple.
function spreadSlow(aList, bList, cList) {
  let best = null;
  let looks = 0;
  for (const x of aList) {
    for (const y of bList) {
      for (const z of cList) {
        looks += 1;
        const spread = Math.max(x, y, z) - Math.min(x, y, z);
        if (best === null || spread < best) best = spread;
      }
    }
  }
  return [best, looks];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const cases = [[[1, 4, 10], [2, 15, 20], [10, 12]],
  [[20, 24, 100], [2, 19, 22, 79, 800], [10, 12, 23, 24, 119]],
  [[5], [5], [5]]];
for (const [aList, bList, cList] of cases) {
  const [best, looks] = spreadSlow(aList, bList, cList);
  console.log(`${show(aList)}, ${show(bList)}, ${show(cList)}: ${best}, `
    + `${looks} looks`);
}

const n = 1000;
console.log(`three lists of ${comma(n)}: ${comma(n * n * n)} looks`);
```

```text
[1, 4, 10], [2, 15, 20], [10, 12]: 5, 18 looks
[20, 24, 100], [2, 19, 22, 79, 800], [10, 12, 23, 24, 119]: 2, 75 looks
[5], [5], [5]: 0, 1 looks
three lists of 1,000: 1,000,000,000 looks
```

````

For the three lists of the first example it is 18 triples; for three lists of 1,000 it is **1,000,000,000**.

### Step 2: move the pointer of the smallest

One pointer in each list, all at the start. The spread of the three current items is `max - min`. To make it smaller the **minimum** must go up: the maximum cannot come down, because it only gets bigger as the pointers move on. So move the pointer whose item is the smallest, to the next item of its list; the item it leaves is the smallest, and with the other two it cannot give a smaller spread than the best seen. Every look moves one pointer, so there are at most n + m + k looks; when a pointer runs off the end of its list, that list has nothing bigger to offer and the search is over.

````carousel

```python
# Step 2, the finished version: one pointer in each list, all at the
# start. The spread of the three current items is max - min. To make it
# smaller the MINIMUM must go up (the maximum cannot come down: it only
# gets bigger as pointers move on). So move the pointer whose item is
# the smallest, to the next item of its list. Every look moves one
# pointer, so there are at most n + m + k looks. When a pointer runs
# off the end of its list, that list has no bigger item to offer and
# the search is over. Checked against step 1.
def spread_pointers(a_list, b_list, c_list):
    lists = [a_list, b_list, c_list]
    at = [0, 0, 0]
    best = None
    looks = 0
    while all(at[k] < len(lists[k]) for k in range(3)):
        looks += 1
        items = [lists[k][at[k]] for k in range(3)]
        spread = max(items) - min(items)
        if best is None or spread < best:
            best = spread
        at[items.index(min(items))] += 1
    return best, looks


def spread_slow(a_list, b_list, c_list):
    return min(max(x, y, z) - min(x, y, z)
               for x in a_list for y in b_list for z in c_list)


for a_list, b_list, c_list in (([1, 4, 10], [2, 15, 20], [10, 12]),
                               ([20, 24, 100], [2, 19, 22, 79, 800],
                                [10, 12, 23, 24, 119]),
                               ([5], [5], [5])):
    best, looks = spread_pointers(a_list, b_list, c_list)
    print(f"{a_list}, {b_list}, {c_list}: {best}, {looks} looks")

big = [list(range(k, 300000, 3)) for k in range(3)]
best, looks = spread_pointers(*big)
print(f"three lists of 100,000: {best}, {looks:,} looks")

seed = 5
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    lists = []
    for _ in range(3):
        values = []
        for _ in range(1 + seed % 6):
            seed = (seed * 75 + 74) % 65537
            values.append(seed % 50)
        lists.append(sorted(values))
    if spread_pointers(*lists)[0] != spread_slow(*lists):
        wrong += 1
print(f"300 random triples of lists against step 1: {wrong} wrong")
```

```text
[1, 4, 10], [2, 15, 20], [10, 12]: 5, 4 looks
[20, 24, 100], [2, 19, 22, 79, 800], [10, 12, 23, 24, 119]: 2, 11 looks
[5], [5], [5]: 0, 1 looks
three lists of 100,000: 2, 299,998 looks
300 random triples of lists against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: one pointer in each list, all at the
// start. The spread of the three current items is max - min. To make it
// smaller the MINIMUM must go up (the maximum cannot come down: it only
// gets bigger as pointers move on). So move the pointer whose item is
// the smallest, to the next item of its list. Every look moves one
// pointer, so there are at most n + m + k looks. When a pointer runs
// off the end of its list, that list has no bigger item to offer and
// the search is over. Checked against step 1.
function spreadPointers(aList, bList, cList) {
  const lists = [aList, bList, cList];
  const at = [0, 0, 0];
  let best = null;
  let looks = 0;
  while (at.every((p, k) => p < lists[k].length)) {
    looks += 1;
    const items = at.map((p, k) => lists[k][p]);
    const low = Math.min(...items);
    const spread = Math.max(...items) - low;
    if (best === null || spread < best) best = spread;
    at[items.indexOf(low)] += 1;
  }
  return [best, looks];
}

function spreadSlow(aList, bList, cList) {
  let best = null;
  for (const x of aList) {
    for (const y of bList) {
      for (const z of cList) {
        const spread = Math.max(x, y, z) - Math.min(x, y, z);
        if (best === null || spread < best) best = spread;
      }
    }
  }
  return best;
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const cases = [[[1, 4, 10], [2, 15, 20], [10, 12]],
  [[20, 24, 100], [2, 19, 22, 79, 800], [10, 12, 23, 24, 119]],
  [[5], [5], [5]]];
for (const [aList, bList, cList] of cases) {
  const [best, looks] = spreadPointers(aList, bList, cList);
  console.log(`${show(aList)}, ${show(bList)}, ${show(cList)}: ${best}, `
    + `${looks} looks`);
}

const big = [0, 1, 2].map((k) => {
  const list = [];
  for (let v = k; v < 300000; v += 3) list.push(v);
  return list;
});
const [best, looks] = spreadPointers(...big);
console.log(`three lists of 100,000: ${best}, ${comma(looks)} looks`);

let seed = 5;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const lists = [];
  for (let side = 0; side < 3; side++) {
    const values = [];
    const size = 1 + (seed % 6);
    for (let k = 0; k < size; k++) {
      seed = (seed * 75 + 74) % 65537;
      values.push(seed % 50);
    }
    lists.push(values.sort((x, y) => x - y));
  }
  if (spreadPointers(...lists)[0] !== spreadSlow(...lists)) wrong += 1;
}
console.log(`300 random triples of lists against step 1: ${wrong} wrong`);
```

```text
[1, 4, 10], [2, 15, 20], [10, 12]: 5, 4 looks
[20, 24, 100], [2, 19, 22, 79, 800], [10, 12, 23, 24, 119]: 2, 11 looks
[5], [5], [5]: 0, 1 looks
three lists of 100,000: 2, 299,998 looks
300 random triples of lists against step 1: 0 wrong
```

````

For the first example it takes **4 looks** and finds 5 (the slow way took 18); for three lists of 100,000 it takes 299,998 looks and finds 2, where all the triples are 10¹⁵. Checked against step 1 on 300 random triples of lists: **0 wrong**.

## Another Count Rectangles: pointers that meet from both ends

[Another Count Rectangles](/practice/code/another-count-rectangles/): a **sorted** list of positive side lengths and a number B. A rectangle takes two sides from the list, a length at place `i` and a width at place `j`; they may be the same place (a square), and `(i, j)` is not `(j, i)`. Count the pairs `(i, j)` whose area `A[i] × A[j]` is **less than B**, modulo 10⁹ + 7.

### By hand

For `[1, 2, 3, 4, 5]` and B = 12, how many ordered pairs (i, j) have `A[i] × A[j] < 12`?

<details>
<summary>Answer</summary>

**17**. Length 1: all 5 widths (1 to 5). Length 2: 2 × 5 = 10 < 12, all 5. Length 3: widths 1, 2 and 3 (3 × 3 = 9; 3 × 4 = 12 is not less): 3. Length 4: widths 1 and 2 (4 × 3 = 12 is not less): 2. Length 5: widths 1 and 2 (5 × 2 = 10): 2. Total 5 + 5 + 3 + 2 + 2 = 17.

</details>

### Step 1: the slow way

Try every ordered pair of places.

````carousel

```python
# Step 1, the slow way: Another Count Rectangles. A sorted list of
# positive side lengths and a number B. A rectangle takes two sides, a
# length i and a width j (they may be the same place: a square; and the
# pair (i, j) is not the pair (j, i)). Count the pairs of places (i, j)
# whose area A[i] * A[j] is less than B, modulo 10^9 + 7. Try every pair.
MOD = 10**9 + 7


def rectangles_slow(nums, limit):
    count = 0
    looks = 0
    for i in range(len(nums)):
        for j in range(len(nums)):
            looks += 1
            if nums[i] * nums[j] < limit:
                count += 1
    return count % MOD, looks


for nums, limit in (([1, 2, 3, 4, 5], 12), ([1, 1, 1], 1), ([2, 3], 100)):
    count, looks = rectangles_slow(nums, limit)
    print(f"{nums}, limit {limit}: {count} rectangles, {looks} looks")

n = 100000
print(f"{n:,} sides: {n * n:,} looks")
```

```text
[1, 2, 3, 4, 5], limit 12: 17 rectangles, 25 looks
[1, 1, 1], limit 1: 0 rectangles, 9 looks
[2, 3], limit 100: 4 rectangles, 4 looks
100,000 sides: 10,000,000,000 looks
```

<!-- slide -->

```javascript
// Step 1, the slow way: Another Count Rectangles. A sorted list of
// positive side lengths and a number B. A rectangle takes two sides, a
// length i and a width j (they may be the same place: a square; and the
// pair (i, j) is not the pair (j, i)). Count the pairs of places (i, j)
// whose area A[i] * A[j] is less than B, modulo 10^9 + 7. Try every pair.
const MOD = 1000000007;

function rectanglesSlow(nums, limit) {
  let count = 0;
  let looks = 0;
  for (let i = 0; i < nums.length; i++) {
    for (let j = 0; j < nums.length; j++) {
      looks += 1;
      if (nums[i] * nums[j] < limit) count += 1;
    }
  }
  return [count % MOD, looks];
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const cases = [[[1, 2, 3, 4, 5], 12], [[1, 1, 1], 1], [[2, 3], 100]];
for (const [nums, limit] of cases) {
  const [count, looks] = rectanglesSlow(nums, limit);
  console.log(`${show(nums)}, limit ${limit}: ${count} rectangles, `
    + `${looks} looks`);
}

const n = 100000;
console.log(`${comma(n)} sides: ${comma(n * n)} looks`);
```

```text
[1, 2, 3, 4, 5], limit 12: 17 rectangles, 25 looks
[1, 1, 1], limit 1: 0 rectangles, 9 looks
[2, 3], limit 100: 4 rectangles, 4 looks
100,000 sides: 10,000,000,000 looks
```

````

For 100,000 sides that is **10,000,000,000** pairs.

### Step 2: the end of the prefix only moves down

The list is sorted, so for a length `A[i]` the widths that fit (`A[i] × A[j] < B`) are a **prefix** of the list: the first few places. The longer the length, the shorter that prefix, so as `i` goes up the end of the prefix, `j`, only moves **down**. Start `j` at the last place; for each `i`, move `j` down while the product is too big; the places 0 to `j` all fit, which is `j + 1` rectangles for this `i`. The two pointers move in opposite directions and never come back: at most 2 × n looks.

````carousel

```python
# Step 2, the finished version: the list is sorted, so for a length
# A[i] the widths that fit (A[i] * A[j] < B) are a PREFIX of the list:
# the first few places. The longer the length, the shorter that prefix,
# so as i goes up the end of the prefix, j, only moves down. Start j at
# the last place; for each i, move j down while the product is too big;
# the places 0 .. j all fit: j + 1 rectangles for this i. i and j move
# in opposite directions and never come back: at most 2 * n looks.
# Checked against step 1.
MOD = 10**9 + 7


def rectangles_pointers(nums, limit):
    j = len(nums) - 1
    count = 0
    looks = 0
    for i in range(len(nums)):
        while j >= 0 and nums[i] * nums[j] >= limit:
            j -= 1
            looks += 1
        looks += 1
        count += j + 1
    return count % MOD, looks


def rectangles_slow(nums, limit):
    return sum(1 for a in nums for b in nums if a * b < limit) % MOD


for nums, limit in (([1, 2, 3, 4, 5], 12), ([1, 1, 1], 1), ([2, 3], 100)):
    count, looks = rectangles_pointers(nums, limit)
    print(f"{nums}, limit {limit}: {count} rectangles, {looks} looks")

big = list(range(1, 100001))
count, looks = rectangles_pointers(big, 10**9)
print(f"the sides 1 to 100,000, limit 10^9: {count:,} rectangles, "
      f"{looks:,} looks")

seed = 3
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    nums = []
    for _ in range(seed % 12):
        seed = (seed * 75 + 74) % 65537
        nums.append(1 + seed % 10)
    nums.sort()
    for limit in range(1, 60, 4):
        got = rectangles_pointers(nums, limit)[0]
        if got != rectangles_slow(nums, limit):
            wrong += 1
print(f"300 random lists, many limits, against step 1: {wrong} wrong")
```

```text
[1, 2, 3, 4, 5], limit 12: 17 rectangles, 8 looks
[1, 1, 1], limit 1: 0 rectangles, 6 looks
[2, 3], limit 100: 4 rectangles, 2 looks
the sides 1 to 100,000, limit 10^9: 302,495,225 rectangles, 190,001 looks
300 random lists, many limits, against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: the list is sorted, so for a length
// A[i] the widths that fit (A[i] * A[j] < B) are a PREFIX of the list:
// the first few places. The longer the length, the shorter that prefix,
// so as i goes up the end of the prefix, j, only moves down. Start j at
// the last place; for each i, move j down while the product is too big;
// the places 0 .. j all fit: j + 1 rectangles for this i. i and j move
// in opposite directions and never come back: at most 2 * n looks.
// Checked against step 1.
const MOD = 1000000007;

function rectanglesPointers(nums, limit) {
  let j = nums.length - 1;
  let count = 0;
  let looks = 0;
  for (let i = 0; i < nums.length; i++) {
    while (j >= 0 && nums[i] * nums[j] >= limit) {
      j -= 1;
      looks += 1;
    }
    looks += 1;
    count += j + 1;
  }
  return [count % MOD, looks];
}

function rectanglesSlow(nums, limit) {
  let count = 0;
  for (const a of nums) {
    for (const b of nums) if (a * b < limit) count += 1;
  }
  return count % MOD;
}

const show = (xs) => "[" + xs.join(", ") + "]";
const comma = (n) => n.toLocaleString("en-US");
const cases = [[[1, 2, 3, 4, 5], 12], [[1, 1, 1], 1], [[2, 3], 100]];
for (const [nums, limit] of cases) {
  const [count, looks] = rectanglesPointers(nums, limit);
  console.log(`${show(nums)}, limit ${limit}: ${count} rectangles, `
    + `${looks} looks`);
}

const big = [];
for (let v = 1; v <= 100000; v++) big.push(v);
const [count, looks] = rectanglesPointers(big, 10 ** 9);
console.log(`the sides 1 to 100,000, limit 10^9: ${comma(count)} `
  + `rectangles, ${comma(looks)} looks`);

let seed = 3;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const nums = [];
  const size = seed % 12;
  for (let k = 0; k < size; k++) {
    seed = (seed * 75 + 74) % 65537;
    nums.push(1 + (seed % 10));
  }
  nums.sort((x, y) => x - y);
  for (let limit = 1; limit < 60; limit += 4) {
    const got = rectanglesPointers(nums, limit)[0];
    if (got !== rectanglesSlow(nums, limit)) wrong += 1;
  }
}
console.log(`300 random lists, many limits, against step 1: `
  + `${wrong} wrong`);
```

```text
[1, 2, 3, 4, 5], limit 12: 17 rectangles, 8 looks
[1, 1, 1], limit 1: 0 rectangles, 6 looks
[2, 3], limit 100: 4 rectangles, 2 looks
the sides 1 to 100,000, limit 10^9: 302,495,225 rectangles, 190,001 looks
300 random lists, many limits, against step 1: 0 wrong
```

````

For the sides 1 to 100,000 and B = 10⁹ it counts 302,495,225 rectangles in **190,001 looks**. Checked against step 1 on 300 random lists and many limits: **0 wrong**.

## Sort by Color: three pointers

[Sort by Color](/practice/code/sort-colors/) is on the site already, and it is the third form of the idea, with **three** pointers: `lo` and `hi` are the edges of the 0s and the 2s, and `mid` is the item being looked at. A 0 is swapped to the front, a 2 to the back, a 1 stays; each look gives up one item for good. It was built step by step in [Introduction to Sorting](../../03-problem-solving-foundations-2/01-introduction-to-sorting/README.md) (the sort of 0s, 1s and 2s) and used as the three-way partition of quick sort in [Sorting 3](../../04-advanced-dsa-1/14-sorting-3/README.md).

## The day's problems

- **Count of pairs with the given sum**: the two ends of a sorted list; new today. [Solve it](/practice/code/count-of-pairs-with-the-given-sum/).
- **Pairs with given sum II**: the same with repeated values, counting runs; new today. [Solve it](/practice/code/pairs-with-given-sum-ii/).
- **Pairs with Given Difference**: both pointers forward on the sorted different values; new today. [Solve it](/practice/code/pairs-with-given-difference/).
- **Subarray with given sum**: a window over positive numbers; on the site already. [Solve it](/practice/code/subarray-with-given-sum/).
- **Container With Most Water**: give up the shorter wall; on the site already. [Solve it](/practice/code/container-with-most-water/).
- **3 Sum Zero**: fix one, move two, skip repeats; on the site already (as Three Sum). [Solve it](/practice/code/three-sum/).
- **3Sum**: the same loop for the sum closest to a target; new today. [Solve it](/practice/code/three-sum-closest/).
- **Closest pair from sorted arrays**: the pair search on two lists; new today. [Solve it](/practice/code/closest-pair-from-sorted-arrays/).
- **Array 3 Pointers** and **Minimize the absolute difference**: advance the smallest of three; new today, one problem for both. [Solve it](/practice/code/array-3-pointers/).
- **Another Count Rectangles**: the end of a prefix that only moves down; new today. [Solve it](/practice/code/another-count-rectangles/).
- **Sort by Color**: three pointers; on the site already. [Solve it](/practice/code/sort-colors/).

## Which tool?

| The problem says | Use | Cost |
|---|---|---|
| pairs with a sum in a **sorted** list | a pointer at each end: too small moves left, too big moves right | n |
| the same with repeated values | the same, counting the runs at the pointers | n |
| pairs with a difference | sort the different values, both pointers forward | n after the sort |
| a run of **positive** numbers with a given sum | a window that grows on the right and shrinks on the left | n |
| two items that make the most of something that depends on their distance | the two ends, give up the **dominated** one (the shorter wall) | n |
| three items with a sum | sort, fix one, the pair search on the rest | n² |
| a pair from two sorted lists | one pointer in each, moving the way that gets nearer the target | n + m |
| one item from each of k sorted lists, a small spread | a pointer in each, advance the one at the minimum | total length |
| pairs with a product under a limit in a sorted list | the end of the prefix only moves down as the first factor grows | n |
| the list is **not** sorted and sorting is allowed | sort first: n log n, then the pointers | n log n |

## A recipe

1. **Write the slow way and count its looks:** every pair, every triple, every start.
2. **Sort, if the order of the answer does not matter** (sums, differences, counts), and say what a sorted list tells you about one look.
3. **Decide for one look what is given up**, and **why it can never be in a better answer** with what is left: the left item that is too small, the shorter wall, the minimum, the first number of a window that is too big.
4. **Pick the form:** opposite ends, the same direction, a window, or one pointer per list.
5. **Count the cases that look the same:** repeated values (runs, skips), an exact hit (does a pointer move, or both?), the ends of the lists.
6. **Check the fast version against the slow one** on many small random inputs with repeats.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| The list is not sorted | sort first (n log n), or use a hash set when order does not matter | pointers on an unsorted list: the moves are wrong |
| A hit with different values | count and move **both** pointers | moving one: the same pair is counted again |
| A hit with repeated values | count the runs: `run_a * run_b`, or `m * (m - 1) / 2` when both pointers are on one value | counting a pair at a time: a billion pairs |
| Different pairs by value | skip equal items after a hit (3 Sum, differences) | reporting a triple or a pair several times |
| A window with negative numbers | prefix sums and a map | the window: "too big" is no longer final |
| The number of looks | n after the sort, so n log n for the whole | calling it O(n) when the sort is not free |
| Container, equal walls | move either (both are dominated) | assuming the left one |
| A modulus | take it at the end, on the count | a modulus on the pointers or the lengths |
| 3Sum Closest ties | the smaller sum when two are equally close, if the problem says so | whichever is found first |
| Three lists | advance the smallest; stop when any list runs out | advancing the biggest: the spread only grows |

## Cheat sheet

| When you see | Think |
|---|---|
| "sorted", "pairs", "sum" | a pointer at each end |
| "repeated values", "count the pairs" | the runs at the pointers: `run_a * run_b`, `m * (m - 1) / 2` |
| "difference of k", "pairs" | sort the different values, both pointers forward |
| "positive numbers", "subarray with sum" | a window |
| "two walls", "container", "max of min times distance" | the ends, give up the shorter |
| "triplets", "sum", "closest" | sort, fix one, two pointers on the rest |
| "two sorted arrays", "closest sum" | one pointer in each, start at the small end of A and the big end of B |
| "three sorted arrays", "minimise the difference" | advance the smallest |
| "product less than B", "sorted" | one pointer goes up while the other goes down |

```mermaid
flowchart TD
  Q["A search over pairs<br>or triples"] --> S{"Sorted, or can be sorted?"}
  S -->|"no"| H["A hash set, or a window<br>for positive numbers"]
  S -->|"yes"| F{"One list or several?"}
  F -->|"one list, pairs"| E["The two ends,<br>or both forward"]
  F -->|"one list, triples"| T["Fix one,<br>two pointers on the rest"]
  F -->|"several lists"| M["A pointer in each:<br>advance by the rule"]
  E --> G["What is given up, and why?"]
  T --> G
  M --> G
```

## Real-world examples

- **Merging and joining.** Walking two sorted lists with one pointer each is how two sorted files are merged or joined on a key: the smaller key is given up, and nothing is looked at twice. The same walk finds the keys two sorted lists have in common.
- **Matching two sorted price lists.** Finding a bid and an ask that are closest to each other, or a pair of items whose prices come closest to a budget, is the closest pair of two sorted lists: one pointer from the cheap end of one list and one from the dear end of the other.
- **Sliding windows over a stream.** A window that grows when a new reading arrives and shrinks when the oldest leaves, keeping a running total, is the window of Subarray with given sum; it is how a rate limit over the last N seconds or a moving average is kept.
- **De-duplicating after sorting.** Removing repeated values from a sorted list in place uses two pointers in the same direction: one reads, one writes. The skip of equal items in 3 Sum is the same idea.
- **Closest points and ranges.** Finding the smallest range that holds one item of each of k sorted lists, a problem asked about log files and search results, is Array 3 Pointers with k lists: advance the list whose item is the smallest.

## Practice

### 1. By hand

Run the two-ends search for `[1, 3, 5, 7, 9]` and the target 12. Which pairs does it look at, and what does it count?

<details>
<summary>Answer</summary>

(1, 9) = 10, too little: left moves. (3, 9) = 12: a pair, both move. (5, 7) = 12: a pair, both move. The pointers have met. **2 pairs**, 3 looks. The slow way looks at 10 pairs.

</details>

### 2. Runs

How many pairs of `[1, 5, 5, 5, 9]` add up to 10?

<details>
<summary>Answer</summary>

(1, 9) is one pair. The three 5s: 3 × 2 / 2 = 3 pairs. Total **4**. The two-ends search finds (1, 9) as different values (1 × 1 = 1 pair), then both pointers are on a 5 and the run between them has 3 items: 3.

</details>

### 3. A window

For `[1, 2, 3, 7, 5]` and the target 12, how does the window move?

<details>
<summary>Answer</summary>

Take 1, 2, 3 (sum 6), then 7 (13): too big, drop 1 (12): a match, the window is `[2, 3, 7]`. Five steps in all.

</details>

### 4. The container

In `[1, 8, 6, 2, 5, 4, 8, 3, 7]`, the first look is at the walls 1 and 7. Which pointer moves, and why?

<details>
<summary>Answer</summary>

The left one: the wall of height 1 is the shorter. It holds 1 × 8 = 8 with the far wall, and with any wall that is closer it can hold at most 1 × 7, 1 × 6, ...: never more than now. So that wall is given up.

</details>

### 5. 3 Sum Zero

For the sorted list `[-4, -1, -1, 0, 1, 2]`, which triples does the loop report, and where does it skip?

<details>
<summary>Answer</summary>

For `i = 0` (−4): the pair search on the rest needs a sum of 4, and the biggest pair is 1 + 2 = 3: none. For `i = 1` (−1): needs 1: (−1, 2) and (0, 1): the triples [−1, −1, 2] and [−1, 0, 1]. For `i = 2` (−1) the item equals the one before it: **skip**. For `i = 3` (0) needs 0: none. So **two triples**, and the skip is what stops the second −1 from reporting them again.

</details>

### 6. Three lists

For `[1, 4, 10]`, `[2, 15, 20]` and `[10, 12]`, what are the first three looks of Array 3 Pointers?

<details>
<summary>Answer</summary>

(1, 2, 10): spread 9, move the pointer of 1. Then (4, 2, 10): spread 8, move the pointer of 2. Then (4, 15, 10): spread 11, move the pointer of 4. The fourth look is (10, 15, 10): spread **5**, the best. After it the pointer at a 10 moves past the end of its list, and the search is over.

</details>

### 7. Rectangles

For `[1, 2, 3, 4, 5]` and B = 12, what is `j` for the length 3 (the third place)?

<details>
<summary>Answer</summary>

For the length 1 and 2 every width fits (`j` stays at the last place, 4). For the length 3, 3 × 5 = 15 and 3 × 4 = 12 are not less than 12, so `j` moves down to the place of 3 (value 3, 3 × 3 = 9): `j = 2`, so **3** widths fit (places 0, 1 and 2).

</details>

### 8. Find the bug

A two-ends search moves **both** pointers after every look, whatever the sum. What does it count for `[1, 2, 3, 4, 5, 6, 7]` and the target 8?

<details>
<summary>Answer</summary>

(1, 7) = 8, a pair; (2, 6) = 8, a pair; (3, 5) = 8, a pair: **3**, which happens to be right here, because the list is symmetric around 4. For `[1, 3, 5, 7, 9]` and 12 it looks at (1, 9) = 10 and moves both to (3, 7) = 10: it misses (3, 9) and (5, 7), and counts **0** instead of 2. A move is only allowed for the item that is given up.

</details>

## Project: a two-pointer lab

1. Write the two-ends pair search and check it against trying every pair for all sorted lists of up to 8 different numbers from 0 to 12 and every target.
2. Write "remove duplicates from a sorted list in place" with a reader and a writer, and count the moves.
3. Write the smallest range that contains one number from each of k sorted lists, by advancing the list whose item is the smallest, and check it against the slow way for k = 3.
4. Write Subarray with given sum for lists with **zero** and **negative** numbers, and say what you need that the window does not have.
5. Write 4 Sum (four numbers, target sum) by fixing two items and moving two pointers on the rest, and count the looks for 500 numbers.
6. Count the pairs of a sorted list with a **sum less than** a limit with the two ends (lecture 43 did it with a piece), and compare with Another Count Rectangles.
7. A challenge: container with most water in **three dimensions** is not what the problem asks, but think about trapping rain water (the water above each wall): where do two pointers apply, and what do they keep?
8. A challenge: what changes in the two-ends pair search when the list is sorted **in decreasing order**?

## Interview questions

> [!interview] "Find two numbers in a sorted array that add up to a target."
> Two pointers, one at each end. If the sum is too small, move the left pointer right; if too big, move the right pointer left; if it matches, return the pair. It is correct because each move gives up an item that cannot be part of a pair with any item that is left. O(n) time and O(1) memory, against O(n²) for every pair, or O(n) memory for a hash set on an unsorted list.

> [!interview] "Container With Most Water."
> Two pointers at the ends. The area is `min(height) × width`. Moving the taller wall in only shrinks the width without raising the height limit set by the shorter wall, so it cannot help; move the shorter wall in. Keep the best area. O(n) time, O(1) memory.

> [!interview] "3 Sum: all triples that add up to zero."
> Sort, fix the smallest item, and run the two-pointer pair search for `-nums[i]` on the items after it. Skip an item equal to the previous one for the fixed item and after a hit, so that each triple is reported once. O(n²) time, O(1) extra memory besides the output. The three nested loops are O(n³).

> [!interview] "Find a subarray with a given sum when all the numbers are positive."
> A sliding window: add the next number while the sum is too small, drop the first while it is too big, and stop when it matches. Each number enters and leaves once: O(n). It needs positive numbers: with negative ones a longer window can have a smaller sum, so use prefix sums and a hash map.

> [!interview] "Count pairs with a given sum in a sorted array with duplicates."
> Two pointers from the ends. On a hit with different values, the pairs are the length of the left run times the length of the right run; then both pointers jump past their runs. On a hit with the same value at both pointers, every two items between them make a pair: `m * (m - 1) / 2`. O(n), with the count taken modulo a prime if it can be large.

> [!interview] "Find the smallest range that contains a number from each of three sorted lists."
> One pointer in each list. The range is `max - min` of the three items; to shrink it the minimum must go up, so advance the pointer whose item is smallest, and stop when a list runs out. O(total length).

## Quiz

1. In the two-ends search for a pair sum, the two numbers add up to less than the target. What does the search do, and why?
   - A) Moves the right pointer in, because the right number is too big
   - B) Moves the left pointer on, because the left number cannot pair with any number that is left
   - C) Moves both pointers
   - D) Counts a pair
2. For a pair with different values that matches the target, the search moves
   - A) Only the left pointer
   - B) Only the right pointer
   - C) Both pointers
   - D) Neither
3. Why does the window for "subarray with given sum" need positive numbers?
   - A) To avoid zero
   - B) So that dropping the first number can only make the sum smaller and adding can only make it bigger
   - C) To make the list sorted
   - D) It does not
4. In Container With Most Water, why does the search move the shorter wall?
   - A) It is the left one
   - B) The shorter wall can do no better with any wall that is left, because the width only shrinks and the height stays at most its own
   - C) The taller wall is already counted
   - D) To make the water level rise
5. How many pairs of `[2, 2, 2, 2]` add up to 4?
   - A) 4
   - B) 6
   - C) 8
   - D) 16
6. In Array 3 Pointers, which pointer moves?
   - A) The one at the biggest item
   - B) The one at the smallest item
   - C) All three
   - D) The one in the longest list

<details>
<summary>Show Answer Key</summary>

1. **B**: the right number is the biggest left, and the sum is still too small, so the left number can pair with nothing.
2. **C**: the numbers are different, so neither can pair again.
3. **B**: with positive numbers "too big" is final for every window that starts at the same place and is longer.
4. **B**: moving the taller wall cannot help; the shorter wall is dominated by every wall that is left.
5. **B**: every two of the four items: 4 × 3 / 2 = 6.
6. **B**: only raising the minimum can shrink the spread.

</details>

For more practice, take the full quiz set [Two Pointers: the two ends, windows, fix one and move two, and several sorted lists](/practice/quiz/two-pointers-the-two-ends-windows-fix-one-and-move-two-and-several-sorted-lists/) (16 questions).

## Glossary

- **Two pointers:** a technique that replaces a loop over pairs with two places that each move one way, giving up an item at every look.
- **Dominated:** an item that can be in no better answer than some other item that is still available, so it can be given up.
- **Window:** a run of items next to each other, kept by a left and a right pointer, that grows on one side and shrinks on the other.
- **Run:** items next to each other in a sorted list with the same value.
- **Spread:** the biggest value minus the smallest of a group of values.
- **Opposite ends:** two pointers that start at the two ends and move towards each other.
- **Same direction:** two pointers that both move forward, one ahead of the other.
- **Tie rule:** what to return when two answers are equally good, such as the smaller sum for 3Sum Closest, which the code must follow exactly.

## Practice problems for this lecture

The problem map sets 12 coding problems for this lecture's day. Four are on the site already and seven are new (the map's Minimize the absolute difference is the same problem as Array 3 Pointers):

| Problem | Level | |
|---|---|---|
| Count of pairs with the given sum: the two ends | Beginner | [Solve it now](/practice/code/count-of-pairs-with-the-given-sum/) |
| Pairs with given sum II: counting runs | Intermediate | [Solve it now](/practice/code/pairs-with-given-sum-ii/) |
| Pairs with Given Difference: both pointers forward | Beginner | [Solve it now](/practice/code/pairs-with-given-difference/) |
| Subarray with given sum: a window | Beginner | [Solve it now](/practice/code/subarray-with-given-sum/) |
| Container With Most Water: give up the shorter wall | Intermediate | [Solve it now](/practice/code/container-with-most-water/) |
| 3 Sum Zero: fix one, move two | Intermediate | [Solve it now](/practice/code/three-sum/) |
| 3Sum: the sum closest to a target | Intermediate | [Solve it now](/practice/code/three-sum-closest/) |
| Closest pair from sorted arrays: two lists | Intermediate | [Solve it now](/practice/code/closest-pair-from-sorted-arrays/) |
| Array 3 Pointers (and Minimize the absolute difference): advance the smallest | Intermediate | [Solve it now](/practice/code/array-3-pointers/) |
| Another Count Rectangles: the end of the prefix | Beginner | [Solve it now](/practice/code/another-count-rectangles/) |
| Sort by Color: three pointers | Intermediate | [Solve it now](/practice/code/sort-colors/) |

The tests check the answers, not the method. Write the slow way first and check the fast one against it on small inputs. For a practice quiz, take [Two Pointers: the two ends, windows, fix one and move two, and several sorted lists](/practice/quiz/two-pointers-the-two-ends-windows-fix-one-and-move-two-and-several-sorted-lists/) (16 questions).

## Go deeper on the site

- [Binary Search 1](../01-binary-search-1/README.md): throwing half of the input away with every look
- [Introduction to Sorting](../../03-problem-solving-foundations-2/01-introduction-to-sorting/README.md): the sort of 0s, 1s and 2s with three pointers
- [Sorting 2](../../04-advanced-dsa-1/13-sorting-2/README.md): pairs counted from the two ends of a sorted list
- [Prefix Sums and Carry Forward 1](../../02-problem-solving-foundations-1/08-prefix-sums-and-carry-forward-1/README.md): the sum of any window in one step, for numbers of any sign
- The [problem map](/practice/problem-map/#lecture-48): this lecture's place in the program

## Further reading & sources

- [3SUM](https://en.wikipedia.org/wiki/3SUM) (Wikipedia) - the 3SUM problem asks whether a set of n numbers has three elements that sum to zero; the quadratic algorithm sorts the array and, for each first element, moves a start and an end index towards each other, so that it takes O(n²) time in the worst case without hashing, where trying every triple is cubic.
- [Merge algorithm](https://en.wikipedia.org/wiki/Merge_algorithm) (Wikipedia) - two sorted lists can be merged into one in linear time by comparing the fronts of the two lists and taking the smaller one: the same walk with one pointer per sorted list as in the closest pair of two lists and in Array 3 Pointers.

## Next
