# Subarrays

<!-- hero: arrays -->
**Track 02: Problem Solving Foundations 1 · Lecture 10 of 182 · Day 11** · Prerequisites: [Arrays and Dynamic Arrays](../06-arrays-and-dynamic-arrays/README.md) (lecture 9): indexes, slices and what copying costs; [Time Complexity 1](../04-time-complexity-1/README.md) (lecture 7): counting the rounds of nested loops

> [!sixty]
> 1. **A subarray is a contiguous piece, and there are n(n + 1) / 2 of them.** A subsequence keeps the order but may skip items (2ⁿ of them); a subset ignores order.
> 2. **Extend a running value instead of adding up again.** Two loops give O(n²); a slice inside them hides an O(n³).
> 3. **Count each item's contribution.** The item at index *i* sits in (i + 1) × (n − i) subarrays, so "the sum over all subarrays" takes one pass.
> 4. **Group subarrays by where they end.** For each end, ask how many starts work, and carry one value forward.
> 5. **Kadane finds the best sum in one pass.** Start again at the current item when the running sum has gone negative; otherwise extend it.

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/02-problem-solving-foundations-1/07-subarrays.pdf) (11 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

## Roadmap

A huge share of array problems ask about **subarrays**: the best stretch, the number of pieces with some property, the total over all pieces. This lecture pins down exactly what a subarray is (and how it differs from a subsequence and a subset), shows how to list every subarray and what that costs, and then teaches the two ideas that make subarray problems fast: the **contribution technique** and **grouping subarrays by where they end**, which leads straight to Kadane's algorithm.

After this lecture you will be able to:

- tell a subarray, a subsequence and a subset apart, and count each for n items
- list every subarray with two loops, and compute each one's sum in O(1) extra work instead of O(n)
- spot the hidden O(n³) of slicing inside two loops
- use the contribution technique: count how many subarrays contain each item, and answer "sum over all subarrays" questions in O(n)
- count subarrays with a property by grouping them by their last index
- find the maximum-sum subarray, and where it is, with Kadane's algorithm
- check whether one list is a subarray or a subsequence of another

> [!key] A subarray is a contiguous piece, fixed by a start and an end: n(n + 1)/2 of them. Listing them all is O(n²) at best. To go faster, stop looking at subarrays one at a time: count how much each item contributes to all of them, or group them by the index where they end and carry one value from each index to the next.

## A story: from n³ to n in one seminar

This one is history, told by Jon Bentley in his *Programming Pearls* columns. In 1977 Ulf Grenander, a statistician at Brown University, was looking for patterns in digitised pictures: the rectangle of pixels with the largest total. Checking every rectangle was hopelessly slow, so he simplified the question to one dimension: **in a list of numbers, positive and negative, which contiguous stretch has the largest sum?**

Trying every subarray and adding each one up from scratch takes O(n³) steps. Grenander improved it to O(n²). When Michael Shamos heard the problem, he found an O(n log n) divide-and-conquer algorithm overnight. Soon after, Shamos described the problem and its history at a seminar at Carnegie Mellon University. Jay Kadane, a statistician in the audience, designed a **linear**, O(n), algorithm within a minute. Every algorithm must look at each number at least once, so nothing can beat it.

Here are the first two steps of that journey, on the same input:

````carousel

```python
# The largest sum of any subarray, by trying every subarray.
def best_cubic(a):                 # add up each subarray from scratch
    best, adds = None, 0
    for i in range(len(a)):
        for j in range(i, len(a)):
            s = 0
            for k in range(i, j + 1):
                s += a[k]
                adds += 1
            if best is None or s > best:
                best = s
    return best, adds

def best_quadratic(a):             # extend the sum one item at a time
    best, adds = None, 0
    for i in range(len(a)):
        s = 0
        for j in range(i, len(a)):
            s += a[j]              # sum of a[i..j] from sum of a[i..j-1]
            adds += 1
            if best is None or s > best:
                best = s
    return best, adds

a = [-2, 1, -3, 4, -1, 2, 1, -5, 4]
print("cubic:", best_cubic(a), " quadratic:", best_quadratic(a))

big = [(i * 37) % 21 - 10 for i in range(200)]
(b1, adds1), (b2, adds2) = best_cubic(big), best_quadratic(big)
print(f"n = 200: same answer {b1 == b2}, "
      f"cubic {adds1:,} additions, quadratic {adds2:,}")
```

```text
cubic: (6, 165)  quadratic: (6, 45)
n = 200: same answer True, cubic 1,353,400 additions, quadratic 20,100
```

<!-- slide -->

```javascript
// The largest sum of any subarray, by trying every subarray.
function bestCubic(a) {            // add up each subarray from scratch
  let best = null, adds = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = i; j < a.length; j++) {
      let s = 0;
      for (let k = i; k <= j; k++) {
        s += a[k];
        adds += 1;
      }
      if (best === null || s > best) best = s;
    }
  }
  return [best, adds];
}

function bestQuadratic(a) {        // extend the sum one item at a time
  let best = null, adds = 0;
  for (let i = 0; i < a.length; i++) {
    let s = 0;
    for (let j = i; j < a.length; j++) {
      s += a[j];                   // sum of a[i..j] from sum of a[i..j-1]
      adds += 1;
      if (best === null || s > best) best = s;
    }
  }
  return [best, adds];
}

const pair = ([x, y]) => `(${x}, ${y})`;
const a = [-2, 1, -3, 4, -1, 2, 1, -5, 4];
console.log("cubic:", pair(bestCubic(a)),
  " quadratic:", pair(bestQuadratic(a)));

const big = Array.from({ length: 200 }, (_, i) => ((i * 37) % 21) - 10);
const [b1, adds1] = bestCubic(big);
const [b2, adds2] = bestQuadratic(big);
const f = (x) => x.toLocaleString("en-US");
console.log(`n = 200: same answer ${b1 === b2 ? "True" : "False"}, ` +
  `cubic ${f(adds1)} additions, quadratic ${f(adds2)}`);
```

```text
cubic: (6, 165)  quadratic: (6, 45)
n = 200: same answer True, cubic 1,353,400 additions, quadratic 20,100
```

````

The quadratic version gets the same answer with about 67 times fewer additions for n = 200, and the gap grows with n. By the end of this lecture you will have Kadane's one-pass version too, and the two ideas that make it, and many other subarray problems, possible.

## Subarray, subsequence, subset

Three words that sound alike and mean different things. Interview questions depend on which one they say.

| | What it is | Example from [1, 2, 3] | How many from n items |
|---|---|---|---|
| **Subarray** (substring, for text) | a **contiguous** piece: a start and an end | [1, 2], [2, 3], [2] | n(n + 1)/2 (non-empty) |
| **Subsequence** | items in their original **order**, gaps allowed | [1, 3], [1, 2, 3], [] | 2ⁿ (including the empty one) |
| **Subset** | items with **no order** at all, as a set | {1, 3} = {3, 1} | 2ⁿ for distinct items |

Every subarray is a subsequence, and every subsequence (forgetting its order) is a subset; not the other way round. Where do the counts come from?

- A non-empty subarray is fixed by a start i and an end j with i ≤ j. There are n choices with length 1, n - 1 with length 2, ..., 1 with length n: n + (n - 1) + ... + 1 = **n(n + 1)/2**.
- A subsequence decides, for each item, "in or out": 2 × 2 × ... × 2 = **2ⁿ** choices. Those yes/no choices are exactly the bits of a number from 0 to 2ⁿ - 1, which is how the code below lists them (the bit tricks from lectures 5 and 6).

````carousel

```python
# Three ways to pick items from [1, 2, 3].
a = [1, 2, 3]
n = len(a)

# Subarrays: contiguous. Choose a start i and an end j >= i.
subarrays = [a[i:j + 1] for i in range(n) for j in range(i, n)]
print("subarrays:", subarrays)

# Subsequences: any items, kept in their order. Each item is in or
# out, so bit k of a number from 0 to 2^n - 1 says whether a[k] is in.
subsequences = []
for mask in range(2 ** n):
    subsequences.append([a[k] for k in range(n) if mask >> k & 1])
print("subsequences:", subsequences)
print("[1, 3] is a subsequence, not a subarray:",
      [1, 3] in subsequences, [1, 3] in subarrays)

for size in [3, 10, 30]:
    print(f"n = {size:>2}: {size * (size + 1) // 2:>3} subarrays, "
          f"{2 ** size:>13,} subsequences (and subsets)")
```

```text
subarrays: [[1], [1, 2], [1, 2, 3], [2], [2, 3], [3]]
subsequences: [[], [1], [2], [1, 2], [3], [1, 3], [2, 3], [1, 2, 3]]
[1, 3] is a subsequence, not a subarray: True False
n =  3:   6 subarrays,             8 subsequences (and subsets)
n = 10:  55 subarrays,         1,024 subsequences (and subsets)
n = 30: 465 subarrays, 1,073,741,824 subsequences (and subsets)
```

<!-- slide -->

```javascript
// Three ways to pick items from [1, 2, 3].
const a = [1, 2, 3];
const n = a.length;
const show = (xs) => "[" + xs.map((x) => "[" + x.join(", ") + "]")
  .join(", ") + "]";

// Subarrays: contiguous. Choose a start i and an end j >= i.
const subarrays = [];
for (let i = 0; i < n; i++) {
  for (let j = i; j < n; j++) subarrays.push(a.slice(i, j + 1));
}
console.log("subarrays:", show(subarrays));

// Subsequences: any items, kept in their order. Each item is in or
// out, so bit k of a number from 0 to 2^n - 1 says whether a[k] is in.
const subsequences = [];
for (let mask = 0; mask < 2 ** n; mask++) {
  subsequences.push(a.filter((_, k) => (mask >> k) & 1));
}
console.log("subsequences:", show(subsequences));
const has = (list, xs) => list.some((s) => s.join() === xs.join());
console.log("[1, 3] is a subsequence, not a subarray:",
  has(subsequences, [1, 3]) ? "True" : "False",
  has(subarrays, [1, 3]) ? "True" : "False");

for (const size of [3, 10, 30]) {
  const subs = String((size * (size + 1)) / 2).padStart(3);
  const seqs = (2 ** size).toLocaleString("en-US").padStart(13);
  console.log(`n = ${String(size).padStart(2)}: ${subs} subarrays, ` +
    `${seqs} subsequences (and subsets)`);
}
```

```text
subarrays: [[1], [1, 2], [1, 2, 3], [2], [2, 3], [3]]
subsequences: [[], [1], [2], [1, 2], [3], [1, 3], [2, 3], [1, 2, 3]]
[1, 3] is a subsequence, not a subarray: True False
n =  3:   6 subarrays,             8 subsequences (and subsets)
n = 10:  55 subarrays,         1,024 subsequences (and subsets)
n = 30: 465 subarrays, 1,073,741,824 subsequences (and subsets)
```

````

The counts decide what is possible. Listing all subarrays is polynomial: 465 for n = 30, about 5 × 10⁹ for n = 10⁵ (too many). Listing all subsequences is exponential: over a billion for n = 30. So a problem that asks you to check every **subsequence** of 10⁵ items is asking for a cleverer idea, never for the list.

```mermaid
flowchart LR
  A["[1, 2, 3]"] --> S["Subarray<br>contiguous: start and end<br>n(n+1)/2"]
  A --> Q["Subsequence<br>in order, gaps allowed<br>2^n"]
  A --> T["Subset<br>no order<br>2^n"]
  S --> E1["[2, 3]"]
  Q --> E2["[1, 3]"]
  T --> E3["{3, 1}"]
```

## Listing every subarray

The direct way picks every start i, then every end j from i to n - 1. Two nested loops, n(n + 1)/2 pairs. The question is how much work each pair costs.

- **Rebuilding each sum from scratch**, with a third loop from i to j, adds up every subarray separately: O(n³) in total. This was the first version in the story.
- **Extending a running value.** For a fixed start i, the subarray a[i..j] is a[i..j-1] plus one item. Keep the running sum (or maximum, or count) as j moves right, and each new subarray costs O(1): O(n²) in total.

> [!pitfall] Slicing hides a loop. `for i ...: for j ...: total += sum(a[i:j + 1])` looks like two loops, but `a[i:j + 1]` copies up to n items and `sum` adds them: the code is O(n³). The same goes for `a.slice(i, j + 1).reduce(...)` in JavaScript. Keep a running value instead.

How big can n be? With about 10⁸ simple steps a second (lecture 7), the three versions of "look at every subarray" cope with very different inputs:

| Approach | Steps for n items | Largest n in about a second |
|---|---|---|
| Rebuild every subarray: three loops | about n³/6 | about 800 |
| Running value: two loops | about n²/2 | about 14,000 |
| One pass: contribution or "by end" (below) | about n | 10⁸ |

Constraints of n ≤ 10⁵ (or more) in a subarray problem mean that **listing the subarrays is off the table**: the answer needs one of the two ideas below.

## The contribution technique

Many questions ask for a total **over all subarrays**: the sum of every subarray's sum, the sum of their lengths, the XOR of their XORs. Instead of visiting the subarrays, turn the question around: **how much does each item contribute to the total?**

For a sum, item a[i] adds its value once for every subarray that contains it. A subarray contains index i when its start is one of 0, 1, ..., i (that is i + 1 choices) and its end is one of i, i + 1, ..., n - 1 (n - i choices):

**a[i] is in (i + 1) × (n - i) subarrays**

So the sum of all subarray sums is Σ a[i] × (i + 1) × (n - i): one pass, O(n).

<!-- play: contribution -->

````carousel

```python
# How many subarrays contain a[i]? Pick a start from 0..i (i + 1 ways)
# and an end from i..n-1 (n - i ways): (i + 1) * (n - i) subarrays.
a = [3, 1, 4, 1, 5]
n = len(a)
for i in range(n):
    print(f"a[{i}] = {a[i]} is in {(i + 1) * (n - i)} subarrays")

def total_brute(a):                # O(n^2): every subarray sum, added
    total, steps = 0, 0
    for i in range(len(a)):
        s = 0
        for j in range(i, len(a)):
            s += a[j]
            total += s
            steps += 1
    return total, steps

def total_by_contribution(a):      # O(n): each item times its count
    n = len(a)
    total = 0
    for i in range(n):
        total += a[i] * (i + 1) * (n - i)
    return total, n

print("brute:", total_brute(a), " contribution:", total_by_contribution(a))
big = list(range(1, 1001))
print("n = 1,000, values 1..1000:")
print("  brute       ", total_brute(big))
print("  contribution", total_by_contribution(big))
```

```text
a[0] = 3 is in 5 subarrays
a[1] = 1 is in 8 subarrays
a[2] = 4 is in 9 subarrays
a[3] = 1 is in 8 subarrays
a[4] = 5 is in 5 subarrays
brute: (92, 15)  contribution: (92, 5)
n = 1,000, values 1..1000:
  brute        (83667083500, 500500)
  contribution (83667083500, 1000)
```

<!-- slide -->

```javascript
// How many subarrays contain a[i]? Pick a start from 0..i (i + 1 ways)
// and an end from i..n-1 (n - i ways): (i + 1) * (n - i) subarrays.
const a = [3, 1, 4, 1, 5];
const n = a.length;
for (let i = 0; i < n; i++) {
  console.log(`a[${i}] = ${a[i]} is in ${(i + 1) * (n - i)} subarrays`);
}

function totalBrute(a) {           // O(n^2): every subarray sum, added
  let total = 0, steps = 0;
  for (let i = 0; i < a.length; i++) {
    let s = 0;
    for (let j = i; j < a.length; j++) {
      s += a[j];
      total += s;
      steps += 1;
    }
  }
  return [total, steps];
}

function totalByContribution(a) {  // O(n): each item times its count
  const n = a.length;
  let total = 0;
  for (let i = 0; i < n; i++) total += a[i] * (i + 1) * (n - i);
  return [total, n];
}

const pair = ([x, y]) => `(${x}, ${y})`;
console.log("brute:", pair(totalBrute(a)),
  " contribution:", pair(totalByContribution(a)));
const big = Array.from({ length: 1000 }, (_, i) => i + 1);
console.log("n = 1,000, values 1..1000:");
console.log("  brute       ", pair(totalBrute(big)));
console.log("  contribution", pair(totalByContribution(big)));
```

```text
a[0] = 3 is in 5 subarrays
a[1] = 1 is in 8 subarrays
a[2] = 4 is in 9 subarrays
a[3] = 1 is in 8 subarrays
a[4] = 5 is in 5 subarrays
brute: (92, 15)  contribution: (92, 5)
n = 1,000, values 1..1000:
  brute        (83667083500, 500500)
  contribution (83667083500, 1000)
```

````

```mermaid
flowchart LR
  L["start: any of<br>0, 1, ..., i<br>(i + 1 ways)"] --> I["a[i]"]
  I --> R["end: any of<br>i, i + 1, ..., n - 1<br>(n - i ways)"]
  R --> C["(i + 1) × (n - i)<br>subarrays contain a[i]"]
```

The middle items are in the most subarrays (9 of 15 for a[2] above), the two ends in the fewest (n each). The same counting answers a family of questions:

| Question | Contribution of item i | Total |
|---|---|---|
| Sum of all subarray sums | a[i] × (i + 1)(n - i) | Σ over i |
| Sum of all subarray lengths | (i + 1)(n - i) | n(n + 1)(n + 2)/6 |
| Number of subarrays containing both i and j (i ≤ j) | start ≤ i, end ≥ j | (i + 1)(n - j) |
| XOR of all subarray XORs | a[i] if it is in an **odd** number of subarrays | XOR over those i |

> [!pitfall] Contribution totals grow fast: values up to 10⁹ and n = 10⁵ give totals near 10²³. Python's integers grow as needed; in Java or C++ a 64-bit integer overflows, and in JavaScript a number loses exactness above 2⁵³. That is why such problems often ask for the answer modulo 10⁹ + 7 (take `% MOD` after every multiplication), or why JavaScript code switches to `BigInt`.

## Group subarrays by where they end

The second idea: every subarray ends somewhere. Group the n(n + 1)/2 subarrays into n groups, one per end index, and ask what you can **carry** from the group ending at i - 1 to the group ending at i. Usually it is one number, and the whole problem becomes one pass.

Count, for example, the subarrays whose values are all positive. If the run of positive values ending at i has length L, the good subarrays ending at i are exactly the last 1, 2, ..., L items: L of them. The run length is the carried value.

````carousel

```python
# Count subarrays whose values are all positive. Group them by where
# they END: if the run of positives ending at i has length L, exactly
# L good subarrays end at i (they start at i, i - 1, ..., i - L + 1).
def count_brute(a):                # O(n^2): test every subarray
    count = 0
    for i in range(len(a)):
        for j in range(i, len(a)):
            if a[j] <= 0:
                break              # every longer one contains a[j] too
            count += 1
    return count

def count_by_end(a):               # O(n): one pass, one counter
    count, run = 0, 0
    for x in a:
        run = run + 1 if x > 0 else 0
        count += run               # good subarrays ending here
    return count

a = [1, 2, -1, 3, 4, 5]
print("brute:", count_brute(a), " by end:", count_by_end(a))
run = 0
for i, x in enumerate(a):
    run = run + 1 if x > 0 else 0
    print(f"  at {i}, value {x:>2}: run length {run}, adds {run}")
```

```text
brute: 9  by end: 9
  at 0, value  1: run length 1, adds 1
  at 1, value  2: run length 2, adds 2
  at 2, value -1: run length 0, adds 0
  at 3, value  3: run length 1, adds 1
  at 4, value  4: run length 2, adds 2
  at 5, value  5: run length 3, adds 3
```

<!-- slide -->

```javascript
// Count subarrays whose values are all positive. Group them by where
// they END: if the run of positives ending at i has length L, exactly
// L good subarrays end at i (they start at i, i - 1, ..., i - L + 1).
function countBrute(a) {           // O(n^2): test every subarray
  let count = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = i; j < a.length; j++) {
      if (a[j] <= 0) break;        // every longer one contains a[j] too
      count += 1;
    }
  }
  return count;
}

function countByEnd(a) {           // O(n): one pass, one counter
  let count = 0, run = 0;
  for (const x of a) {
    run = x > 0 ? run + 1 : 0;
    count += run;                  // good subarrays ending here
  }
  return count;
}

const a = [1, 2, -1, 3, 4, 5];
console.log("brute:", countBrute(a), " by end:", countByEnd(a));
let run = 0;
a.forEach((x, i) => {
  run = x > 0 ? run + 1 : 0;
  console.log(`  at ${i}, value ${String(x).padStart(2)}: ` +
    `run length ${run}, adds ${run}`);
});
```

```text
brute: 9  by end: 9
  at 0, value  1: run length 1, adds 1
  at 1, value  2: run length 2, adds 2
  at 2, value -1: run length 0, adds 0
  at 3, value  3: run length 1, adds 1
  at 4, value  4: run length 2, adds 2
  at 5, value  5: run length 3, adds 3
```

````

The brute force breaks out of the inner loop at the first non-positive value, so it is quicker than n², but its worst case (all positive) is still O(n²). The by-end version is O(n) always, with O(1) extra space. Kadane's algorithm is the same idea with a different carried value.

## Kadane's algorithm

Back to the story's question: the largest sum of any non-empty subarray. Group by the end again. Let `here` be the **best sum of a subarray that ends exactly at i**. That subarray either

- starts fresh at i: its sum is a[i]; or
- extends the best subarray ending at i - 1: its sum is `here + a[i]`.

Extending is better exactly when the previous `here` is positive. A negative past only drags the sum down, so drop it and start fresh. The answer is the best `here` seen at any index.

<!-- play: kadane -->

````carousel

```python
# Kadane's algorithm. The best subarray ENDING at i either starts
# fresh at i, or extends the best one ending at i - 1. Extend only
# when that one has a positive sum: a negative past only drags down.
def kadane(a, trace=False):
    here = best = a[0]                 # best sums ending here / anywhere
    start = best_start = best_end = 0
    if trace:
        print(" i  a[i]  ending here  best so far")
        print(f"{0:>2} {a[0]:>5} {here:>12} {best:>12}")
    for i in range(1, len(a)):
        if here < 0:
            here, start = a[i], i      # start fresh at i
        else:
            here += a[i]               # extend the run
        if here > best:
            best, best_start, best_end = here, start, i
        if trace:
            print(f"{i:>2} {a[i]:>5} {here:>12} {best:>12}")
    return best, best_start, best_end

a = [-2, 1, -3, 4, -1, 2, 1, -5, 4]
best, lo, hi = kadane(a, trace=True)
print(f"best sum {best}: a[{lo}..{hi}] = {a[lo:hi + 1]}")
print("all negative:", kadane([-3, -1, -2]))

big = [(i * 37) % 21 - 10 for i in range(200)]
print("n = 200:", kadane(big), "in 199 steps")
```

```text
 i  a[i]  ending here  best so far
 0    -2           -2           -2
 1     1            1            1
 2    -3           -2            1
 3     4            4            4
 4    -1            3            4
 5     2            5            5
 6     1            6            6
 7    -5            1            6
 8     4            5            6
best sum 6: a[3..6] = [4, -1, 2, 1]
all negative: (-1, 1, 1)
n = 200: (23, 9, 18) in 199 steps
```

<!-- slide -->

```javascript
// Kadane's algorithm. The best subarray ENDING at i either starts
// fresh at i, or extends the best one ending at i - 1. Extend only
// when that one has a positive sum: a negative past only drags down.
const pad = (x, w) => String(x).padStart(w);
const row = (i, x, here, best) =>
  `${pad(i, 2)} ${pad(x, 5)} ${pad(here, 12)} ${pad(best, 12)}`;

function kadane(a, trace = false) {
  let here = a[0], best = a[0];        // best sums ending here / anywhere
  let start = 0, bestStart = 0, bestEnd = 0;
  if (trace) {
    console.log(" i  a[i]  ending here  best so far");
    console.log(row(0, a[0], here, best));
  }
  for (let i = 1; i < a.length; i++) {
    if (here < 0) {
      here = a[i];                     // start fresh at i
      start = i;
    } else {
      here += a[i];                    // extend the run
    }
    if (here > best) [best, bestStart, bestEnd] = [here, start, i];
    if (trace) {
      console.log(row(i, a[i], here, best));
    }
  }
  return [best, bestStart, bestEnd];
}

const a = [-2, 1, -3, 4, -1, 2, 1, -5, 4];
const [best, lo, hi] = kadane(a, true);
console.log(`best sum ${best}: a[${lo}..${hi}] = ` +
  `[${a.slice(lo, hi + 1).join(", ")}]`);
const tuple = (t) => "(" + t.join(", ") + ")";
console.log("all negative:", tuple(kadane([-3, -1, -2])));

const big = Array.from({ length: 200 }, (_, i) => ((i * 37) % 21) - 10);
console.log("n = 200:", tuple(kadane(big)), "in 199 steps");
```

```text
 i  a[i]  ending here  best so far
 0    -2           -2           -2
 1     1            1            1
 2    -3           -2            1
 3     4            4            4
 4    -1            3            4
 5     2            5            5
 6     1            6            6
 7    -5            1            6
 8     4            5            6
best sum 6: a[3..6] = [4, -1, 2, 1]
all negative: (-1, 1, 1)
n = 200: (23, 9, 18) in 199 steps
```

````

Read the trace row by row. At index 3, `here` was -2, so the algorithm drops everything before and starts fresh with 4. It extends through -1, 2 and 1 because the running sum stays positive, reaching 6 at index 6. The -5 brings `here` down to 1, still positive, so it extends again to 5, but never beats 6.

Why is it correct? At every index, `here` really is the best sum ending there: either the subarray is a[i] alone, or it contains a[i - 1], and then the part before a[i] must itself be the best subarray ending at i - 1. Since every subarray ends somewhere, the best of all the `here` values is the best subarray. One pass, O(n) time, O(1) extra space.

> [!pitfall] Starting `best` at 0 (or `here` at 0) silently changes the problem to "empty subarray allowed": for [-3, -1, -2] it returns 0, the sum of nothing, instead of -1. Start both at a[0] when the subarray must be non-empty, as here. Some problems do allow the empty subarray, and then 0 is right: read the statement.

To report **where** the best subarray is, remember the index where the current run started, and copy it when `best` improves: `best_start` and `best_end` above. The same pattern finds the **minimum**-sum subarray (swap the comparisons), the best stretch of daily changes in a time series, or, run on each pair of rows, Grenander's original best rectangle in O(n³).

## Subsequences and subsets

Subsequences keep the order but allow gaps, so checking "is b a subsequence of a?" is different from checking "is b a subarray of a?".

````carousel

```python
# Is b inside a as a SUBARRAY (contiguous) or as a SUBSEQUENCE (in
# order, gaps allowed)? Two different questions with different costs.
def is_subarray(a, b):             # O(n * m): try every start
    m = len(b)
    return any(a[i:i + m] == b for i in range(len(a) - m + 1))

def is_subsequence(a, b):          # O(n + m): one pass, two indexes
    j = 0
    for x in a:
        if j < len(b) and x == b[j]:
            j += 1                 # matched b[j]: now look for b[j + 1]
    return j == len(b)

a = [5, 1, 3, 1, 4, 2]
print("a =", a)
for b in [[3, 1, 4], [1, 4, 2], [5, 4], [4, 1], []]:
    sub = str(is_subarray(a, b))
    seq = str(is_subsequence(a, b))
    print(f"b = {str(b):<10} subarray: {sub:<5}  subsequence: {seq}")
```

```text
a = [5, 1, 3, 1, 4, 2]
b = [3, 1, 4]  subarray: True   subsequence: True
b = [1, 4, 2]  subarray: True   subsequence: True
b = [5, 4]     subarray: False  subsequence: True
b = [4, 1]     subarray: False  subsequence: False
b = []         subarray: True   subsequence: True
```

<!-- slide -->

```javascript
// Is b inside a as a SUBARRAY (contiguous) or as a SUBSEQUENCE (in
// order, gaps allowed)? Two different questions with different costs.
function isSubarray(a, b) {        // O(n * m): try every start
  for (let i = 0; i + b.length <= a.length; i++) {
    if (b.every((x, k) => a[i + k] === x)) return true;
  }
  return false;
}

function isSubsequence(a, b) {     // O(n + m): one pass, two indexes
  let j = 0;
  for (const x of a) {
    if (j < b.length && x === b[j]) j += 1;  // matched: look for b[j + 1]
  }
  return j === b.length;
}

const a = [5, 1, 3, 1, 4, 2];
const show = (xs) => "[" + xs.join(", ") + "]";
const py = (t) => (t ? "True" : "False");
console.log("a =", show(a));
for (const b of [[3, 1, 4], [1, 4, 2], [5, 4], [4, 1], []]) {
  const sub = py(isSubarray(a, b)).padEnd(5);
  console.log(`b = ${show(b).padEnd(10)} subarray: ${sub}  ` +
    `subsequence: ${py(isSubsequence(a, b))}`);
}
```

```text
a = [5, 1, 3, 1, 4, 2]
b = [3, 1, 4]  subarray: True   subsequence: True
b = [1, 4, 2]  subarray: True   subsequence: True
b = [5, 4]     subarray: False  subsequence: True
b = [4, 1]     subarray: False  subsequence: False
b = []         subarray: True   subsequence: True
```

````

`[5, 4]` uses 5 and then 4 with items skipped in between: a subsequence but not a subarray. `[4, 1]` is neither: the only 1 after the 4 does not exist. The empty list is both, by definition.

The subsequence check is greedy, and the greed is safe: matching b[j] with the **earliest** possible item of a leaves the most room for the rest of b. One pass, O(n + m). The subarray check tries each start, O(n × m) as written; lecture 51 (pattern matching: Rabin-Karp and KMP) shows how to do it in O(n + m).

Enumerating subsequences or subsets is 2ⁿ work, so it is only done for small n (up to about 20 to 25), with the bitmask loop from the first example or with recursion (backtracking, later in the program). For larger n, problems about subsequences are solved with dynamic programming, such as the longest increasing subsequence and the longest common subsequence (lecture 76).

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| "Subarray" in the statement | Contiguous: think start and end, or "ending at i" | Treat it as a subsequence |
| "Subsequence" in the statement | Order kept, gaps allowed: 2ⁿ of them | List them all for n > 25 |
| Sums of all subarrays, n ≤ 3,000 | Two loops with a running sum | Slice and `sum` inside two loops: O(n³) |
| Totals over all subarrays, large n | Contribution: (i + 1)(n - i) per item | Enumerate n²/2 subarrays |
| Counting subarrays with a property | Group by end index, carry one value | Test every subarray |
| Maximum-sum subarray | Kadane: extend while the running sum is positive | Start `best` at 0 when it must be non-empty |
| Contribution totals in Java, C++ or JavaScript | 64-bit integers, `BigInt`, or `% MOD` after each multiply | Plain 32-bit `int` or doubles above 2⁵³ |
| "Is b inside a?" | Decide first: contiguous (subarray) or in order (subsequence) | Use one check for both |
| A subsequence check | Two indexes, match greedily | Generate subsequences of a |

## Cheat sheet

| When you see | Think |
|---|---|
| Subarray | Contiguous; start i ≤ end j; n(n + 1)/2 of them |
| Subsequence | In order, gaps allowed; 2ⁿ including empty |
| Subset | No order; 2ⁿ for distinct items |
| Subarrays of length k | n - k + 1 of them |
| List all subarrays | Two loops; extend a running value: O(n²) |
| Slice inside two loops | O(n³): replace with a running value |
| Subarrays containing index i | (i + 1) × (n - i) |
| Subarrays containing i and j (i ≤ j) | (i + 1) × (n - j) |
| Sum of all subarray sums | Σ a[i](i + 1)(n - i): O(n) |
| Count subarrays with a property | For each end i, how many start points work? Carry it |
| Maximum subarray sum | Kadane: here = a[i] if here < 0 else here + a[i] |
| Is b a subsequence of a | Two indexes, greedy match: O(n + m) |

## Real-world examples

- **Genome analysis.** Biologists score each position of a DNA or protein sequence (positive where a feature is present, negative where not) and look for the maximum-sum subarray to find GC-rich regions, conserved segments and other unusual stretches. This is the use the maximum subarray problem is best known for after image analysis.
- **Image analysis.** Grenander's original question: the brightest rectangle in a picture. Running Kadane on the column sums between every pair of rows solves it in O(n³) for an n × n image.
- **Best and worst stretches in a time series.** Given daily changes of a stock, a metric or a balance, the maximum-sum subarray is the best stretch to have been in, and the minimum-sum subarray the worst drawdown: one pass each.
- **Diff tools.** `diff` and `git diff` show changes by finding a longest common **subsequence** of the two files' lines (Myers' algorithm finds the shortest edit script, which is the same thing seen from the other side). Lines may be far apart but must stay in order: a subsequence, not a subarray.
- **Combinatorial testing.** A form with 20 yes/no options has 2²⁰, about a million, subsets of settings: too many to test. Test suites use **pairwise testing** instead, which covers every pair of settings in a small number of cases, because the subset count is exponential.
- **Analytics over all windows.** Questions like "average of all date ranges" or "how often each day appears in a report window" are contribution counts: day i of n appears in (i + 1)(n - i) of the contiguous ranges.

## Practice

### 1. Count them

An array has 6 items. How many non-empty subarrays does it have? How many of length exactly 3? How many subsequences, including the empty one? How many subsequences of length exactly 2?

<details>
<summary>Answer</summary>

Subarrays: 6 × 7 / 2 = **21**. Of length 3: n - k + 1 = **4** (starting at 0, 1, 2 or 3). Subsequences: 2⁶ = **64**. Of length 2: any 2 of the 6 positions, kept in order: 6 × 5 / 2 = **15** (the binomial coefficient C(6, 2)).

</details>

### 2. Subarray, subsequence or neither?

For a = [4, 7, 1, 9, 3], classify: (a) [7, 1, 9]; (b) [4, 9]; (c) [9, 7]; (d) [3]; (e) [4, 7, 1, 9, 3, 3].

<details>
<summary>Answer</summary>

(a) **Subarray** (and so also a subsequence): contiguous, positions 1 to 3. (b) **Subsequence only**: 4 then 9, skipping 7 and 1. (c) **Neither**: 9 comes after 7 in a, so the order is wrong. (d) **Subarray**: a single item is contiguous. (e) **Neither**: it is longer than a, and there is only one 3.

</details>

### 3. Contribution by hand

Find the sum of all subarray sums of [2, 5, 1] with the contribution formula, then check it by listing the subarrays.

<details>
<summary>Answer</summary>

n = 3. Counts: a[0] is in 1 × 3 = 3 subarrays, a[1] in 2 × 2 = 4, a[2] in 3 × 1 = 3. Total: 2 × 3 + 5 × 4 + 1 × 3 = 6 + 20 + 3 = **29**. Listing: [2] = 2, [2, 5] = 7, [2, 5, 1] = 8, [5] = 5, [5, 1] = 6, [1] = 1, and 2 + 7 + 8 + 5 + 6 + 1 = 29.

</details>

### 4. Kadane by hand

Run Kadane's algorithm on [2, -3, 4, -1, 2, -6, 3]. Write `here` and `best` after each item. What is the best subarray?

<details>
<summary>Answer</summary>

here / best: 2 / 2; -1 / 2; 4 / 4 (here was negative: start fresh); 3 / 4; 5 / 5; -1 / 5; 3 / 5 (fresh again). The best sum is **5**, from **[4, -1, 2]** (indexes 2 to 4). The final 3 starts fresh because `here` was -1, but 3 never beats 5.

</details>

### 5. Pairs of positions

In an array of 8 items, how many subarrays contain both index 2 and index 5? And how many contain index 2 but not index 5?

<details>
<summary>Answer</summary>

Both: the start must be at most 2 (3 choices: 0, 1, 2) and the end at least 5 (3 choices: 5, 6, 7): 3 × 3 = **9**. Index 2 alone is in (2 + 1) × (8 - 2) = 18 subarrays, so 18 - 9 = **9** contain index 2 but not index 5 (those end at 2, 3 or 4).

</details>

### 6. The hidden cube

A solution computes the total of all subarray sums with two loops over i and j, and inside them `total += sum(a[i:j + 1])` (in JavaScript, `a.slice(i, j + 1)` added up with `reduce`). It times out for n = 5,000. What is its complexity, and what are two ways to fix it?

<details>
<summary>Answer</summary>

The slice copies j - i + 1 items and the sum adds them, inside two loops: **O(n³)**, about 2 × 10¹⁰ steps for n = 5,000. Fix 1: keep a running sum for each start i and add it to the total as j moves right: O(n²), about 1.25 × 10⁷ steps. Fix 2: the contribution formula, Σ a[i](i + 1)(n - i): **O(n)**, 5,000 steps.

</details>

> [!check]
> - I can define subarray, subsequence and subset, give an example of each, and count them for n items
> - I can list all subarrays in O(n²) with a running value, and I can spot an O(n³) slice inside two loops
> - I can count the subarrays that contain a given index, or two given indexes
> - I can compute totals over all subarrays with the contribution technique in O(n)
> - I can count subarrays with a property by grouping them by their end index
> - I can run Kadane's algorithm by hand, explain why it is correct, and return the best subarray's position
> - I can check whether one list is a subarray or a subsequence of another

## Project: the best window finder

1. Write `best_window(changes)` that returns the maximum-sum subarray of a list of daily changes **and** its first and last index, with Kadane's algorithm. Add `worst_window` for the minimum-sum subarray (the worst drawdown).
2. Add a minimum length L: the best subarray with at least L items. (Hint: for each end j, you want the best start among those at least L before it; a running value of the best prefix to the left helps, and lecture 11's prefix sums make it neat.)
3. Compare three versions on random data of n = 100, 1,000 and 5,000: three loops, two loops with a running sum, and Kadane. Time them and draw how the time grows.
4. Solve Grenander's original 2D problem for a small grid of numbers: for each pair of rows (top, bottom), add the rows' columns together and run Kadane on the resulting list. Check it against a brute force over all rectangles for a 6 × 6 grid.
5. JavaScript extra: write the contribution total with `BigInt` and check that it agrees with Python for 100,000 values near 10⁹.

## Interview questions

> [!interview] "Find the maximum-sum contiguous subarray. Explain why your algorithm works."
> Kadane's algorithm: keep `here`, the best sum of a subarray ending at the current index, and `best`, the best seen anywhere. For each item, `here` is either the item alone or the item added to the previous `here`; extend only when the previous `here` is positive. It is correct because the best subarray ending at i either is a[i] alone or extends the best subarray ending at i - 1. O(n) time, O(1) space. Mention the all-negative case: start from a[0], not 0, unless the empty subarray is allowed.

> [!interview] "Return the sum of all subarray sums of an array of 10⁵ numbers."
> Listing the subarrays is about 5 × 10⁹ of them: too slow. Count contributions instead: a[i] appears in every subarray whose start is at most i and whose end is at least i, (i + 1)(n - i) of them, so the answer is Σ a[i](i + 1)(n - i), one pass. The total can be about 10²³, so in a fixed-width language use 64-bit integers with a modulus, or big integers.

> [!interview] "What is the difference between a subarray, a subsequence and a subset? Which ones can you enumerate for n = 30?"
> A subarray is contiguous, a subsequence keeps order but allows gaps, a subset ignores order. For n items there are n(n + 1)/2 non-empty subarrays but 2ⁿ subsequences or subsets. For n = 30 that is 465 subarrays, easy to list, against over a billion subsequences, which is not; problems about subsequences at that size need dynamic programming or a greedy argument instead.

> [!interview] "What if the array is circular, so a subarray may wrap from the end to the start?"
> A wrapping subarray leaves out a contiguous middle piece, so its sum is the total minus that piece's sum, and the best wrapping subarray leaves out the minimum-sum subarray. Answer: the larger of plain Kadane and (total - minimum subarray), both O(n). One trap: if every number is negative, the minimum subarray is the whole array and "total minus it" describes the empty subarray, so return plain Kadane's answer in that case.

## Quiz

1. How many non-empty subarrays does an array of 8 items have?
   - A) 8
   - B) 36
   - C) 64
   - D) 256
2. Which of these is a subsequence but **not** a subarray of [3, 8, 2, 7]?
   - A) [8, 2]
   - B) [3, 2]
   - C) [2, 3]
   - D) [8, 2, 7]
3. In an array of 5 items, how many subarrays contain a[1]?
   - A) 4
   - B) 5
   - C) 8
   - D) 10
4. What does Kadane's algorithm (non-empty subarrays) return for [-4, -2, -7]?
   - A) 0
   - B) -2
   - C) -13
   - D) -4
5. Two loops over (i, j) compute `sum(a[i:j + 1])` for every pair. What is the time complexity?
   - A) O(n)
   - B) O(n²)
   - C) O(n³)
   - D) O(2ⁿ)
6. How many subsequences, including the empty one, does a list of 20 items have?
   - A) 20
   - B) 210
   - C) 400
   - D) 1,048,576

<details>
<summary>Show Answer Key</summary>

1. **B**: n(n + 1)/2 = 8 × 9 / 2 = 36.
2. **B**: 3 and 2 appear in that order with 8 skipped. [8, 2] and [8, 2, 7] are contiguous (subarrays, and so subsequences too); [2, 3] has the wrong order.
3. **C**: (i + 1)(n - i) = 2 × 4 = 8: start at 0 or 1, end at 1, 2, 3 or 4.
4. **B**: the best non-empty subarray is [-2] alone. 0 would be the empty subarray, which is not allowed here.
5. **C**: the slice and the sum each cost up to n inside n²/2 pairs.
6. **D**: each item is in or out: 2²⁰ = 1,048,576.

</details>

For more practice, take the full quiz set [Subarrays and the contribution technique](/practice/quiz/subarrays-and-contribution/) (16 questions, each with an explanation).

## Glossary

- **Subarray:** a contiguous piece of an array, fixed by a start and an end index (a **substring** for text).
- **Subsequence:** items taken in their original order, with gaps allowed.
- **Subset:** a selection of items with no order.
- **Enumerate:** list every candidate, one by one.
- **Running value:** a sum, maximum or count kept up to date as a loop extends a subarray by one item.
- **Contribution technique:** computing a total over many groups by adding up how much each item contributes to all of them.
- **Group by end:** organising subarrays by their last index, and carrying one value from each index to the next.
- **Kadane's algorithm:** the one-pass maximum-subarray algorithm: extend the run while its sum is positive, otherwise start fresh.
- **Greedy matching:** matching each item of b with the earliest possible item of a, as in the subsequence check.
- **Bitmask enumeration:** listing all 2ⁿ subsets or subsequences by reading the bits of the numbers 0 to 2ⁿ - 1.

## Practice problems for this lecture

The problem map sets no problems for this lecture's day, so these cover it. Two come from neighbouring days: **Max Sum Contiguous Subarray** (from the day before) and **Sum of All Subarrays** (from the day after), because this lecture teaches exactly what they need.

| Problem | Level | |
|---|---|---|
| All Subarrays: list every subarray in order | Beginner | [Solve it now](/practice/code/all-subarrays/) |
| Longest Increasing Subarray: a run carried from index to index | Beginner | [Solve it now](/practice/code/longest-increasing-subarray/) |
| Sum of All Subarrays: the contribution technique, n = 10⁵ | Beginner | [Solve it now](/practice/code/sum-of-all-subarrays/) |
| XOR of All Subarray XORs: contribution with parity | Intermediate | [Solve it now](/practice/code/xor-of-all-subarrays/) |
| Max Sum Contiguous Subarray: Kadane's algorithm | Intermediate | [Solve it now](/practice/code/max-sum-contiguous-subarray/) |

And one more in the style of an online assessment:

| Problem | Level | |
|---|---|---|
| Even Sum Subarrays: count 2 × 10¹⁰ candidate subarrays in one pass (online assessment) | Intermediate | [Solve it now](/practice/code/even-sum-subarrays/) |

Take the quiz set too: [Subarrays and the contribution technique](/practice/quiz/subarrays-and-contribution/) (16 questions).

## Go deeper on the site

- [Arrays and Dynamic Arrays](../06-arrays-and-dynamic-arrays/README.md): the previous lecture, on what slicing and copying cost
- [Prefix Sums and Carry Forward 1](../08-prefix-sums-and-carry-forward-1/README.md): the next lecture, which answers "sum of a[i..j]" in O(1) for any i and j
- [Number Systems and Bit Manipulation](../02-number-systems-and-bit-manipulation/README.md): the bits behind the subsequence loop
- Related problems: [Is Subsequence](/practice/code/is-subsequence/), [Subsets](/practice/code/subsets/), [Longest Increasing Subsequence](/practice/code/longest-increasing-subsequence/) and [Subarray Sum Equals K](/practice/code/subarray-sum-equals-k/)
- The [problem map](/practice/problem-map/#lecture-10): this lecture's place in the program

## Further reading & sources

- [Maximum subarray problem](https://en.wikipedia.org/wiki/Maximum_subarray_problem) (Wikipedia) - the history (Grenander, Shamos, Kadane), Kadane's algorithm with and without empty subarrays, and the uses in genomics and computer vision.
- [Programming Pearls](https://en.wikipedia.org/wiki/Programming_Pearls) (Jon Bentley) - the book whose column on algorithm design tells the story of this lecture, with the cubic, quadratic, n log n and linear solutions side by side.
- [Search the subsegment with the maximum/minimum sum](https://cp-algorithms.com/others/maximum_average_segment.html) (cp-algorithms) - Kadane's algorithm through prefix sums, and variants.
- [Subsequence](https://en.wikipedia.org/wiki/Subsequence) and [Substring](https://en.wikipedia.org/wiki/Substring) (Wikipedia) - the exact definitions and how they are counted.
- [Maximum Subarray Sum](https://cses.fi/problemset/task/1643) (CSES problem set) - the classic problem with n up to 2 × 10⁵, to submit and test your Kadane.
- [Diff](https://en.wikipedia.org/wiki/Diff) (Wikipedia) - how diff tools use the longest common subsequence.
- [Pairwise testing](https://en.wikipedia.org/wiki/All-pairs_testing) (Wikipedia) - why test suites avoid enumerating every subset of options.

## Next

Previous: [Arrays and Dynamic Arrays](../06-arrays-and-dynamic-arrays/README.md) · Next: [Prefix Sums and Carry Forward 1](../08-prefix-sums-and-carry-forward-1/README.md) · Track overview: [Track: Problem Solving Foundations 1](../README.md)
