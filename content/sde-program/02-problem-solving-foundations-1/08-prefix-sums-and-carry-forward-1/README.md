# Prefix Sums and Carry Forward 1

<!-- hero: prefix -->
**Track 02: Problem Solving Foundations 1 · Lecture 11 of 182 · Day 12** · Prerequisites: [Subarrays](../07-subarrays/README.md) (lecture 10): ranges a[l..r] and the contribution technique; [Arrays and Dynamic Arrays](../06-arrays-and-dynamic-arrays/README.md) (lecture 9): indexes and building a list by appending

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/02-problem-solving-foundations-1/08-prefix-sums-and-carry-forward-1.pdf) (9 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Add up once, answer forever.** With `P[0] = 0` and `P[k + 1] = P[k] + a[k]`, the sum of `a[l..r]` is `P[r + 1] - P[l]`, in O(1) for any `l` and `r`.
> 2. **Q questions cost O(n + Q), not O(n × Q).** The one pass that builds the prefix array pays for every question after it.
> 3. **Anything that can be undone works the same way.** Sums, counts and XOR have prefixes; a prefix maximum does not, because a maximum cannot be taken back out.
> 4. **Carry a count forward for "x before y" questions.** Keep the number of x's seen so far and add it at every y.
> 5. **A difference array is a prefix sum run backwards.** `D[l] += v` and `D[r + 1] -= v` add to a whole range in O(1); the prefix sums of `D` give the final array.

## Roadmap

The last lecture listed subarrays; this one answers questions about them **fast**. A huge number of array problems ask the same kind of question again and again: what is the sum of a[l..r], how many errors happened between minute l and minute r, is the left side as heavy as the right side. Recomputing each answer from scratch costs O(n) per question. This lecture shows how one pass of preparation, a **prefix sum array**, answers each of them in O(1), and its companion, **carry forward**: walk the array once and carry what you have seen so far, instead of looking back.

Each idea is taught the same way, so that you can find the next one yourself: first **by hand** on a tiny input, with the answer folded away; then **the slow way**, with its cost counted, so that the waste is a number; then **one change at a time**, each step checked against the one before; and the **finished version last**.

After this lecture you will be able to:

- build a prefix sum array with a leading 0 and answer any range sum with one subtraction
- avoid the classic off-by-one mistakes of range formulas
- use prefix counts and prefix XOR, and say why a prefix maximum cannot answer range questions
- find an equilibrium index in one pass with O(1) extra space
- count pairs such as "an A before a G" by carrying a count forward, or backward
- apply many range additions at once with a difference array, the inverse of a prefix sum

> [!key] Precompute running totals once: P[0] = 0 and P[k + 1] = P[k] + a[k]. Then the sum of a[l..r] is P[r + 1] - P[l], in O(1), for any l and r. Any operation that can be undone (addition, counting, XOR) works the same way. When a question only looks backwards ("how many A's before this G?"), do not look back at all: carry the answer forward in one variable.

## A story: the odometer and the integral image

A car's odometer never records a single trip. It only counts up: 41,250 km, then 41,318 km, then 41,402 km. Yet it answers a question about any trip: the drive between the second and third reading was 41,402 - 41,318 = 84 km. One running total, kept up to date, turns every "how far between here and there?" into one subtraction. The balance column of a bank statement does the same for money: what you spent between two dates is the difference of two balances.

In 1984 Franklin Crow, a computer graphics researcher, brought the idea to pictures. When a texture is drawn smaller or at an angle, each pixel on the screen should show the average of a whole rectangle of texture pixels, and the rectangles change size from pixel to pixel. Crow's **summed-area table** stores, for every pixel, the total of all the pixels above it and to its left. The sum of any rectangle then takes four lookups, whatever its size. In 2001 Paul Viola and Michael Jones used the same table, which they called an **integral image**, in their face detector: it evaluates rectangle features at every position and scale of an image, and each one costs only a few lookups. The detector was fast enough for live video on the computers of the time.

This lecture is the one-dimensional version: the prefix sum. Two-dimensional prefix sums come in lecture 32.

## Range sums, asked many times

The problem: an array of n numbers, and Q questions of the form "what is a[l] + a[l + 1] + ... + a[r]?". Adding up each range is O(r - l + 1), up to O(n), so all the questions cost O(n × Q). For n = Q = 10⁵ that is billions of additions.

### By hand

In [3, -1, 4, 1, 5, -9, 2], what is the sum of a[2..4]? And of a[1..5]?

<details>
<summary>Answer</summary>

a[2..4] is 4 + 1 + 5 = **10**. a[1..5] is -1 + 4 + 1 + 5 - 9 = **0**.

</details>

### Step 1: add up each range

The direct way follows the question: for each query, add up the items of its range.

````carousel

```python
# Step 1, the slow way: Q range-sum queries on n items, each answered by
# adding up its range. A query costs the length of its range, so Q
# queries cost O(n * Q). We count the additions.
n, Q = 1000, 1000
a = [(i * 37) % 101 - 50 for i in range(n)]
queries = []
for k in range(Q):
    l, r = (k * 7919) % n, (k * 104729) % n
    queries.append((min(l, r), max(l, r)))


def answer_naive(a, queries):
    out, ops = [], 0
    for l, r in queries:
        s = 0
        for i in range(l, r + 1):
            s += a[i]
            ops += 1
        out.append(s)
    return out, ops


slow, ops = answer_naive(a, queries)
print(f"{Q} queries on {n} items: {ops:,} additions")
print("first three answers:", slow[:3])
print("for n = Q = 100,000: about 3.3 * 10^9 additions")
```

```text
1000 queries on 1000 items: 350,800 additions
first three answers: [-50, -3, 51]
for n = Q = 100,000: about 3.3 * 10^9 additions
```

<!-- slide -->

```javascript
// Step 1, the slow way: Q range-sum queries on n items, each answered by
// adding up its range. A query costs the length of its range, so Q
// queries cost O(n * Q). We count the additions.
const n = 1000, Q = 1000;
const a = Array.from({ length: n }, (_, i) => (i * 37) % 101 - 50);
const queries = [];
for (let k = 0; k < Q; k++) {
  const l = (k * 7919) % n, r = (k * 104729) % n;
  queries.push([Math.min(l, r), Math.max(l, r)]);
}

function answerNaive(a, queries) {
  const out = [];
  let ops = 0;
  for (const [l, r] of queries) {
    let s = 0;
    for (let i = l; i <= r; i++) { s += a[i]; ops += 1; }
    out.push(s);
  }
  return [out, ops];
}

const [slow, ops] = answerNaive(a, queries);
console.log(`${Q} queries on ${n} items: ` +
  `${ops.toLocaleString("en-US")} additions`);
const firstThree = slow.slice(0, 3).join(", ");
console.log("first three answers:", `[${firstThree}]`);
console.log("for n = Q = 100,000: about 3.3 * 10^9 additions");
```

```text
1000 queries on 1000 items: 350,800 additions
first three answers: [-50, -3, 51]
for n = Q = 100,000: about 3.3 * 10^9 additions
```

````

It is right, and it costs 350,800 additions for 1,000 queries on 1,000 items, because the ranges are about 350 items long on average. The last line is the cost to remove: for n = Q = 10⁵ it is about 3.3 billion additions.

### Step 2: do the work once, before the questions

Look at what is repeated: the same items are added again for every query that covers them. The fix is to do one pass of work **before** the questions: build an array of running totals. After that, each question costs one subtraction. (The next section defines the array exactly.)

````carousel

```python
# Step 2: do the work once, before the questions. A prefix array costs n
# additions to build and then ONE subtraction per query. The naive
# version of step 1 is kept to check the answers and count its work.
n, Q = 1000, 1000
a = [(i * 37) % 101 - 50 for i in range(n)]
queries = []
for k in range(Q):
    l, r = (k * 7919) % n, (k * 104729) % n
    queries.append((min(l, r), max(l, r)))

def answer_naive(a, queries):       # O(n) per query: O(n * Q)
    out, ops = [], 0
    for l, r in queries:
        s = 0
        for i in range(l, r + 1):
            s += a[i]
            ops += 1
        out.append(s)
    return out, ops

def answer_prefix(a, queries):      # O(n) once, O(1) per query
    P, ops = [0], 0
    for x in a:
        P.append(P[-1] + x)
        ops += 1
    out = []
    for l, r in queries:
        out.append(P[r + 1] - P[l])
        ops += 1
    return out, ops

slow, slow_ops = answer_naive(a, queries)
fast, fast_ops = answer_prefix(a, queries)
print(f"naive:  {slow_ops:>9,} operations")
print(f"prefix: {fast_ops:>9,} operations")
print("same answers:", slow == fast, "  first three:", fast[:3])
print("for n = Q = 100,000: about 3.3 * 10^9 against 2 * 10^5")
```

```text
naive:    350,800 operations
prefix:     2,000 operations
same answers: True   first three: [-50, -3, 51]
for n = Q = 100,000: about 3.3 * 10^9 against 2 * 10^5
```

<!-- slide -->

```javascript
// Step 2: do the work once, before the questions. A prefix array costs n
// additions to build and then ONE subtraction per query. The naive
// version of step 1 is kept to check the answers and count its work.
const n = 1000, Q = 1000;
const a = Array.from({ length: n }, (_, i) => (i * 37) % 101 - 50);
const queries = [];
for (let k = 0; k < Q; k++) {
  const l = (k * 7919) % n, r = (k * 104729) % n;
  queries.push([Math.min(l, r), Math.max(l, r)]);
}

function answerNaive(a, queries) {  // O(n) per query: O(n * Q)
  const out = [];
  let ops = 0;
  for (const [l, r] of queries) {
    let s = 0;
    for (let i = l; i <= r; i++) { s += a[i]; ops += 1; }
    out.push(s);
  }
  return [out, ops];
}

function answerPrefix(a, queries) { // O(n) once, O(1) per query
  const P = [0];
  let ops = 0;
  for (const x of a) { P.push(P[P.length - 1] + x); ops += 1; }
  const out = [];
  for (const [l, r] of queries) { out.push(P[r + 1] - P[l]); ops += 1; }
  return [out, ops];
}

const [slow, slowOps] = answerNaive(a, queries);
const [fast, fastOps] = answerPrefix(a, queries);
const fmt = (x) => x.toLocaleString("en-US").padStart(9);
console.log(`naive:  ${fmt(slowOps)} operations`);
console.log(`prefix: ${fmt(fastOps)} operations`);
const same = slow.every((x, i) => x === fast[i]);
console.log("same answers:", same, "  first three:",
  "[" + fast.slice(0, 3).join(", ") + "]");
console.log("for n = Q = 100,000: about 3.3 * 10^9 against 2 * 10^5");
```

```text
naive:    350,800 operations
prefix:     2,000 operations
same answers: true   first three: [-50, -3, 51]
for n = Q = 100,000: about 3.3 * 10^9 against 2 * 10^5
```

````

The naive version of step 1, kept here to check the answers, did 175 times more work for n = Q = 1,000. For n = Q = 10⁵ the ratio is about 16,000: minutes in Python against a fraction of a second.

## Building the prefix sum array

Define P with **one more slot than a**:

- P[0] = 0, the sum of no items;
- P[k + 1] = P[k] + a[k], so P[k] is the sum of the **first k items**, a[0] to a[k - 1].

Then the sum of a[l..r] (both ends included) is the first r + 1 items minus the first l items:

**sum(a[l..r]) = P[r + 1] - P[l]**

<!-- play: prefix-range -->

````carousel

```python
# A prefix sum array P has one more slot than a: P[0] = 0, and
# P[k + 1] = P[k] + a[k]. So P[k] is the sum of the first k items.
a = [3, -1, 4, 1, 5, -9, 2]
P = [0]
for x in a:
    P.append(P[-1] + x)
print("a =", a)
print("P =", P)

def range_sum(P, l, r):            # sum of a[l..r], both ends included
    return P[r + 1] - P[l]         # first r + 1 items minus first l

for l, r in [(0, 6), (2, 4), (3, 3), (1, 5)]:
    print(f"a[{l}..{r}]: P[{r + 1}] - P[{l}] = {P[r + 1]} - {P[l]}"
          f" = {range_sum(P, l, r)}   check: {sum(a[l:r + 1])}")

# The standard library builds the same array in one line.
from itertools import accumulate
print("accumulate:", list(accumulate(a, initial=0)))
```

```text
a = [3, -1, 4, 1, 5, -9, 2]
P = [0, 3, 2, 6, 7, 12, 3, 5]
a[0..6]: P[7] - P[0] = 5 - 0 = 5   check: 5
a[2..4]: P[5] - P[2] = 12 - 2 = 10   check: 10
a[3..3]: P[4] - P[3] = 7 - 6 = 1   check: 1
a[1..5]: P[6] - P[1] = 3 - 3 = 0   check: 0
accumulate: [0, 3, 2, 6, 7, 12, 3, 5]
```

<!-- slide -->

```javascript
// A prefix sum array P has one more slot than a: P[0] = 0, and
// P[k + 1] = P[k] + a[k]. So P[k] is the sum of the first k items.
const show = (xs) => "[" + xs.join(", ") + "]";
const a = [3, -1, 4, 1, 5, -9, 2];
const P = [0];
for (const x of a) P.push(P[P.length - 1] + x);
console.log("a =", show(a));
console.log("P =", show(P));

function rangeSum(P, l, r) {       // sum of a[l..r], both ends included
  return P[r + 1] - P[l];          // first r + 1 items minus first l
}

const sumSlice = (l, r) => a.slice(l, r + 1).reduce((s, x) => s + x, 0);
for (const [l, r] of [[0, 6], [2, 4], [3, 3], [1, 5]]) {
  console.log(`a[${l}..${r}]: P[${r + 1}] - P[${l}] = ${P[r + 1]} - ` +
    `${P[l]} = ${rangeSum(P, l, r)}   check: ${sumSlice(l, r)}`);
}

// JavaScript has no built-in for it; a loop (as above) is the usual way.
```

```text
a = [3, -1, 4, 1, 5, -9, 2]
P = [0, 3, 2, 6, 7, 12, 3, 5]
a[0..6]: P[7] - P[0] = 5 - 0 = 5   check: 5
a[2..4]: P[5] - P[2] = 12 - 2 = 10   check: 10
a[3..3]: P[4] - P[3] = 7 - 6 = 1   check: 1
a[1..5]: P[6] - P[1] = 3 - 3 = 0   check: 0
```

````

```mermaid
flowchart LR
  A["P[5] = 12<br>a[0] + a[1] + a[2] + a[3] + a[4]"] --> C["a[2] + a[3] + a[4]<br>= 12 - 2 = 10"]
  B["P[2] = 2<br>a[0] + a[1]"] -->|"subtract"| C
```

Building P is one pass, O(n) time and O(n) extra space; each query afterwards is O(1). The leading 0 is what keeps the formula free of special cases: a range that starts at index 0 is P[r + 1] - P[0] = P[r + 1], no `if` needed.

> [!pitfall] Off by one is the classic prefix-sum bug. With the leading 0, `P[r] - P[l]` misses a[r]; it is right only when a[r] happens to be 0, which is why a few lucky tests can pass. Some code defines the prefix array **without** the leading 0 (pre[i] = a[0] + ... + a[i]); then the sum is `pre[r] - pre[l - 1]`, and l = 0 needs its own case. Pick one convention and write the formula next to the code.

In Python, `itertools.accumulate(a, initial=0)` builds the same array; in JavaScript a loop is the usual way. Prefix sums also have a limit: they are for an array that **does not change** between questions. If values change, every later P[k] changes too, and rebuilding costs O(n). Arrays that change and are queried need a Fenwick tree or a segment tree, later in the program.

## Prefix sums of anything you can undo

The trick works for more than sums. It needs two things: a running total you can extend by one item, and a way to **remove** the first l items again. Subtraction undoes addition, so counts work too: put 1 where an item has some property and 0 elsewhere, and the prefix sums count them.

````carousel

```python
# Prefix sums work for counts too. One status code per minute;
# C[k] = how many of the first k minutes had a server error (5xx).
status = [200, 200, 503, 200, 500, 500, 200, 404, 502, 200, 200, 500]
C = [0]
for s in status:
    C.append(C[-1] + (1 if s >= 500 else 0))
print("C =", C)
for l, r in [(0, 11), (0, 3), (4, 8), (9, 10)]:
    print(f"errors in minutes {l}..{r}: C[{r + 1}] - C[{l}] = "
          f"{C[r + 1] - C[l]}")

# Any operation you can undo works. XOR undoes itself: x ^ x = 0.
a = [5, 3, 6, 1]
X = [0]
for v in a:
    X.append(X[-1] ^ v)
print("X =", X, " xor of a[1..3]:", X[4] ^ X[1], " check:", 3 ^ 6 ^ 1)

# Max cannot be undone: the max of a[0..r] says little about a[l..r].
M = []
for v in a:
    M.append(max(M[-1], v) if M else v)
print("prefix max =", M, " but max of a[3..3] is", a[3])
```

```text
C = [0, 0, 0, 1, 1, 2, 3, 3, 3, 4, 4, 4, 5]
errors in minutes 0..11: C[12] - C[0] = 5
errors in minutes 0..3: C[4] - C[0] = 1
errors in minutes 4..8: C[9] - C[4] = 3
errors in minutes 9..10: C[11] - C[9] = 0
X = [0, 5, 6, 0, 1]  xor of a[1..3]: 4  check: 4
prefix max = [5, 5, 6, 6]  but max of a[3..3] is 1
```

<!-- slide -->

```javascript
// Prefix sums work for counts too. One status code per minute;
// C[k] = how many of the first k minutes had a server error (5xx).
const show = (xs) => "[" + xs.join(", ") + "]";
const status = [200, 200, 503, 200, 500, 500, 200, 404, 502, 200, 200, 500];
const C = [0];
for (const s of status) C.push(C[C.length - 1] + (s >= 500 ? 1 : 0));
console.log("C =", show(C));
for (const [l, r] of [[0, 11], [0, 3], [4, 8], [9, 10]]) {
  console.log(`errors in minutes ${l}..${r}: C[${r + 1}] - C[${l}] = ` +
    `${C[r + 1] - C[l]}`);
}

// Any operation you can undo works. XOR undoes itself: x ^ x = 0.
const a = [5, 3, 6, 1];
const X = [0];
for (const v of a) X.push(X[X.length - 1] ^ v);
console.log("X =", show(X), " xor of a[1..3]:", X[4] ^ X[1],
  " check:", 3 ^ 6 ^ 1);

// Max cannot be undone: the max of a[0..r] says little about a[l..r].
const M = [];
for (const v of a) M.push(M.length ? Math.max(M[M.length - 1], v) : v);
console.log("prefix max =", show(M), " but max of a[3..3] is", a[3]);
```

```text
C = [0, 0, 0, 1, 1, 2, 3, 3, 3, 4, 4, 4, 5]
errors in minutes 0..11: C[12] - C[0] = 5
errors in minutes 0..3: C[4] - C[0] = 1
errors in minutes 4..8: C[9] - C[4] = 3
errors in minutes 9..10: C[11] - C[9] = 0
X = [0, 5, 6, 0, 1]  xor of a[1..3]: 4  check: 4
prefix max = [5, 5, 6, 6]  but max of a[3..3] is 1
```

````

| Question about a[l..r] | Prefix array | Answer |
|---|---|---|
| Sum | P[k + 1] = P[k] + a[k] | P[r + 1] - P[l] |
| How many items have a property | C[k + 1] = C[k] + (1 if a[k] has it else 0) | C[r + 1] - C[l] |
| XOR | X[k + 1] = X[k] ^ a[k] | X[r + 1] ^ X[l] (XOR undoes itself) |
| Sum of squares, or of any f(a[k]) | S[k + 1] = S[k] + f(a[k]) | S[r + 1] - S[l] |
| Maximum or minimum | not possible: a max cannot be "subtracted" | needs another structure |

A prefix maximum still has its uses: it answers "the largest value **so far**", which is exactly the carry-forward idea below. It just cannot answer a range that starts after index 0.

## Equilibrium index

An **equilibrium index** is a position i where the sum of the items to its left equals the sum of the items to its right; a[i] itself belongs to neither side. ### By hand

In [1, 4, 2, 5, 0], which index has the same sum on its left and on its right?

<details>
<summary>Answer</summary>

**Index 2**, the 2: the left side is 1 + 4 = 5 and the right side is 5 + 0 = 5.

</details>

### Step 1: add up both sides of every index

````carousel

```python
# Step 1, the slow way: for every index add up everything to its left and
# everything to its right (the item itself is on neither side), and list
# the indexes where the two sums are equal. We count the items added.
def equilibrium_slow(a):
    found, added = [], 0
    for i in range(len(a)):
        left = sum(a[:i])
        right = sum(a[i + 1:])
        added += len(a) - 1
        if left == right:
            found.append(i)
    return found, added


for a in ([1, 4, 2, 5, 0], [1, -1, 1, -1, 1], [1, 2, 3]):
    print(a, "->", equilibrium_slow(a))
n = 100000
print("for n = 100,000:", n * (n - 1), "items added")
```

```text
[1, 4, 2, 5, 0] -> ([2], 20)
[1, -1, 1, -1, 1] -> ([0, 1, 2, 3, 4], 20)
[1, 2, 3] -> ([], 6)
for n = 100,000: 9999900000 items added
```

<!-- slide -->

```javascript
// Step 1, the slow way: for every index add up everything to its left and
// everything to its right (the item itself is on neither side), and list
// the indexes where the two sums are equal. We count the items added.
const sum = (xs) => xs.reduce((x, y) => x + y, 0);

function equilibriumSlow(a) {
  const found = [];
  let added = 0;
  for (let i = 0; i < a.length; i++) {
    const left = sum(a.slice(0, i));
    const right = sum(a.slice(i + 1));
    added += a.length - 1;
    if (left === right) found.push(i);
  }
  return [found, added];
}

for (const a of [[1, 4, 2, 5, 0], [1, -1, 1, -1, 1], [1, 2, 3]]) {
  const [found, added] = equilibriumSlow(a);
  const result = `([${found.join(", ")}], ${added})`;
  console.log("[" + a.join(", ") + "]", "->", result);
}
const n = 100000;
console.log("for n = 100,000:", n * (n - 1), "items added");
```

```text
[1, 4, 2, 5, 0] -> ([2], 20)
[1, -1, 1, -1, 1] -> ([0, 1, 2, 3, 4], 20)
[1, 2, 3] -> ([], 6)
for n = 100,000: 9999900000 items added
```

````

The first list balances at index 2, as by hand. In [1, -1, 1, -1, 1] every index balances, and [1, 2, 3] has none. The cost is the last line: each index adds up the whole list again, so n = 100,000 means 9,999,900,000 additions.

### Step 2: carry the left sum

With a prefix array, the left sum is P[i] and the right sum is P[n] - P[i + 1]. But one pass needs no array at all: carry the left sum as you walk, and get the right sum from the total.

````carousel

```python
# Equilibrium index: the sum left of i equals the sum right of i
# (a[i] itself is in neither). Carry the left sum as you go, and get
# the right sum from the total: right = total - left - a[i].
def equilibrium_indexes(a):
    total, left, found = sum(a), 0, []
    for i, x in enumerate(a):
        right = total - left - x
        mark = "  <- equal" if left == right else ""
        print(f"  i = {i}: left {left:>2}, a[i] {x:>2}, right {right:>2}"
              + mark)
        if left == right:
            found.append(i)
        left += x                  # a[i] joins the left side
    return found

for a in ([1, 4, 2, 5, 0], [1, -1, 1, -1, 1], [1, 2, 3]):
    print(a, "total", sum(a))
    print("  equilibrium indexes:", equilibrium_indexes(a))
```

```text
[1, 4, 2, 5, 0] total 12
  i = 0: left  0, a[i]  1, right 11
  i = 1: left  1, a[i]  4, right  7
  i = 2: left  5, a[i]  2, right  5  <- equal
  i = 3: left  7, a[i]  5, right  0
  i = 4: left 12, a[i]  0, right  0
  equilibrium indexes: [2]
[1, -1, 1, -1, 1] total 1
  i = 0: left  0, a[i]  1, right  0  <- equal
  i = 1: left  1, a[i] -1, right  1  <- equal
  i = 2: left  0, a[i]  1, right  0  <- equal
  i = 3: left  1, a[i] -1, right  1  <- equal
  i = 4: left  0, a[i]  1, right  0  <- equal
  equilibrium indexes: [0, 1, 2, 3, 4]
[1, 2, 3] total 6
  i = 0: left  0, a[i]  1, right  5
  i = 1: left  1, a[i]  2, right  3
  i = 2: left  3, a[i]  3, right  0
  equilibrium indexes: []
```

<!-- slide -->

```javascript
// Equilibrium index: the sum left of i equals the sum right of i
// (a[i] itself is in neither). Carry the left sum as you go, and get
// the right sum from the total: right = total - left - a[i].
const pad = (x) => String(x).padStart(2);
function equilibriumIndexes(a) {
  const total = a.reduce((s, x) => s + x, 0);
  let left = 0;
  const found = [];
  a.forEach((x, i) => {
    const right = total - left - x;
    const mark = left === right ? "  <- equal" : "";
    console.log(`  i = ${i}: left ${pad(left)}, a[i] ${pad(x)}, ` +
      `right ${pad(right)}` + mark);
    if (left === right) found.push(i);
    left += x;                     // a[i] joins the left side
  });
  return found;
}

for (const a of [[1, 4, 2, 5, 0], [1, -1, 1, -1, 1], [1, 2, 3]]) {
  console.log("[" + a.join(", ") + "] total", a.reduce((s, x) => s + x));
  const found = equilibriumIndexes(a);
  console.log("  equilibrium indexes:", "[" + found.join(", ") + "]");
}
```

```text
[1, 4, 2, 5, 0] total 12
  i = 0: left  0, a[i]  1, right 11
  i = 1: left  1, a[i]  4, right  7
  i = 2: left  5, a[i]  2, right  5  <- equal
  i = 3: left  7, a[i]  5, right  0
  i = 4: left 12, a[i]  0, right  0
  equilibrium indexes: [2]
[1, -1, 1, -1, 1] total 1
  i = 0: left  0, a[i]  1, right  0  <- equal
  i = 1: left  1, a[i] -1, right  1  <- equal
  i = 2: left  0, a[i]  1, right  0  <- equal
  i = 3: left  1, a[i] -1, right  1  <- equal
  i = 4: left  0, a[i]  1, right  0  <- equal
  equilibrium indexes: [0, 1, 2, 3, 4]
[1, 2, 3] total 6
  i = 0: left  0, a[i]  1, right  5
  i = 1: left  1, a[i]  2, right  3
  i = 2: left  3, a[i]  3, right  0
  equilibrium indexes: []
```

````

The table shows the left sum, the item and the right sum at each index, and the same three answers as step 1. Problems usually ask for the first such index, or -1. One pass for the total and one for the walk: O(n) time, O(1) extra space.

## Carry forward

Prefix sums carry a running total. The same habit works for other questions that only look **backwards**: for each position, carry whatever you need to know about everything before it, and update it in O(1) as you move. This is the **carry forward** technique.

Take the problem of counting the pairs i < j where s[i] is "A" and s[j] is "G".

### By hand

In "GAXAGAG", how many pairs have an A before a G?

<details>
<summary>Answer</summary>

The A's are at positions 1, 3 and 5; the G's at 0, 4 and 6. The G at 0 has no A before it. The G at 4 has two (positions 1 and 3), and the G at 6 has three (1, 3 and 5): 0 + 2 + 3 = **5** pairs.

</details>

### Step 1: try every pair

Two loops try all n(n - 1)/2 pairs of positions.

````carousel

```python
# Step 1, the slow way: count the pairs i < j with s[i] == "A" and
# s[j] == "G" by trying every pair of positions. We count the pairs tried.
def count_ag_brute(s):
    count = steps = 0
    for i in range(len(s)):
        for j in range(i + 1, len(s)):
            steps += 1
            if s[i] == "A" and s[j] == "G":
                count += 1
    return count, steps


s = "GAXAGAG"
print(s, "->", count_ag_brute(s))
long = ("AXG" * 334)[:1000]
print("n = 1,000:", count_ag_brute(long))
n = 100000
print("n = 100,000 would try", n * (n - 1) // 2, "pairs")
```

```text
GAXAGAG -> (5, 21)
n = 1,000: (55611, 499500)
n = 100,000 would try 4999950000 pairs
```

<!-- slide -->

```javascript
// Step 1, the slow way: count the pairs i < j with s[i] === "A" and
// s[j] === "G" by trying every pair of positions. We count the pairs tried.
function countAgBrute(s) {
  let count = 0, steps = 0;
  for (let i = 0; i < s.length; i++) {
    for (let j = i + 1; j < s.length; j++) {
      steps += 1;
      if (s[i] === "A" && s[j] === "G") count += 1;
    }
  }
  return [count, steps];
}

const pair = ([x, y]) => `(${x}, ${y})`;
const s = "GAXAGAG";
console.log(s, "->", pair(countAgBrute(s)));
const long = "AXG".repeat(334).slice(0, 1000);
console.log("n = 1,000:", pair(countAgBrute(long)));
const n = 100000;
console.log("n = 100,000 would try", (n * (n - 1)) / 2, "pairs");
```

```text
GAXAGAG -> (5, 21)
n = 1,000: (55611, 499500)
n = 100,000 would try 4999950000 pairs
```

````

The answer is 5, with 21 pairs tried for 7 letters, as by hand. For 1,000 letters it is 499,500 pairs, and for 100,000 letters 4,999,950,000.

### Step 2: carry the number of A's seen so far

At each G, the number of pairs it ends is just the number of A's seen so far. Carry that count, and add it at each G.

<!-- play: carry-forward -->

````carousel

```python
# Step 2, the finished version: do not try pairs, carry a count. At each
# G, the pairs it ends are exactly the A's seen so far, so carry that
# number forward and add it at each G. Step 1 stays as the check.
def count_ag_brute(s):             # O(n^2): try every pair
    count = steps = 0
    for i in range(len(s)):
        for j in range(i + 1, len(s)):
            steps += 1
            if s[i] == "A" and s[j] == "G":
                count += 1
    return count, steps

def count_ag(s, show=False):       # O(n): carry the A's seen so far
    a_seen = pairs = 0
    for i, ch in enumerate(s):
        if ch == "A":
            a_seen += 1
        elif ch == "G":
            pairs += a_seen        # this G pairs with every earlier A
        if show:
            print(f"  {i}: {ch}  A's so far {a_seen}, pairs {pairs}")
    return pairs, len(s)

s = "GAXAGAG"
print(s)
count_ag(s, show=True)
print("brute:", count_ag_brute(s), " carry forward:", count_ag(s))

# The same from the right: carry the G's still to come.
g_after = pairs = 0
for ch in reversed(s):
    if ch == "G":
        g_after += 1
    elif ch == "A":
        pairs += g_after
print("from the right:", pairs)

long = ("AXG" * 334)[:1000]
print("n = 1,000:", count_ag_brute(long), count_ag(long))
```

```text
GAXAGAG
  0: G  A's so far 0, pairs 0
  1: A  A's so far 1, pairs 0
  2: X  A's so far 1, pairs 0
  3: A  A's so far 2, pairs 0
  4: G  A's so far 2, pairs 2
  5: A  A's so far 3, pairs 2
  6: G  A's so far 3, pairs 5
brute: (5, 21)  carry forward: (5, 7)
from the right: 5
n = 1,000: (55611, 499500) (55611, 1000)
```

<!-- slide -->

```javascript
// Step 2, the finished version: do not try pairs, carry a count. At each
// G, the pairs it ends are exactly the A's seen so far, so carry that
// number forward and add it at each G. Step 1 stays as the check.
function countAgBrute(s) {         // O(n^2): try every pair
  let count = 0, steps = 0;
  for (let i = 0; i < s.length; i++) {
    for (let j = i + 1; j < s.length; j++) {
      steps += 1;
      if (s[i] === "A" && s[j] === "G") count += 1;
    }
  }
  return [count, steps];
}

function countAg(s, show = false) { // O(n): carry the A's seen so far
  let aSeen = 0, pairs = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "A") aSeen += 1;
    else if (s[i] === "G") pairs += aSeen; // pairs with every earlier A
    if (show) console.log(`  ${i}: ${s[i]}  A's so far ${aSeen}, ` +
      `pairs ${pairs}`);
  }
  return [pairs, s.length];
}

const pair = ([x, y]) => `(${x}, ${y})`;
const s = "GAXAGAG";
console.log(s);
countAg(s, true);
console.log("brute:", pair(countAgBrute(s)),
  " carry forward:", pair(countAg(s)));

// The same from the right: carry the G's still to come.
let gAfter = 0, pairs = 0;
for (let i = s.length - 1; i >= 0; i--) {
  if (s[i] === "G") gAfter += 1;
  else if (s[i] === "A") pairs += gAfter;
}
console.log("from the right:", pairs);

const long = "AXG".repeat(334).slice(0, 1000);
console.log("n = 1,000:", pair(countAgBrute(long)), pair(countAg(long)));
```

```text
GAXAGAG
  0: G  A's so far 0, pairs 0
  1: A  A's so far 1, pairs 0
  2: X  A's so far 1, pairs 0
  3: A  A's so far 2, pairs 0
  4: G  A's so far 2, pairs 2
  5: A  A's so far 3, pairs 2
  6: G  A's so far 3, pairs 5
brute: (5, 21)  carry forward: (5, 7)
from the right: 5
n = 1,000: (55611, 499500) (55611, 1000)
```

````

The trace shows the whole method: an A raises the count, a G adds the current count to the answer. Walking from the right and carrying the number of G's still to come gives the same total, which is a useful check. Two loops took 499,500 steps for 1,000 letters, the carry 1,000.

What you carry depends on the question:

| Question | Carry forward |
|---|---|
| Pairs "x before y" | how many x's so far; add it at each y |
| Largest value so far, best profit so far | the maximum (or minimum) so far |
| Shortest stretch containing both the minimum and the maximum | the index where each was last seen |
| Sum to the left of each index | the running sum (equilibrium) |
| Something about everything to the **right** | walk from the right and carry backwards (a suffix) |

The next lecture, Prefix Sums and Carry Forward 2, builds on both: prefix sums over even and odd positions, prefix XOR queries, and carrying a maximum from the right.

## Range updates: the difference array

Now turn the problem round. Instead of many questions about a fixed array, there are many **updates**: "add v to every item from l to r", and the final array is read once at the end.

### By hand

An array of 5 zeros gets two updates, "add 4 to a[0..2]" and "add 1 to a[1..3]". What is the array?

<details>
<summary>Answer</summary>

**[4, 5, 5, 1, 0]**: the first update gives [4, 4, 4, 0, 0], and the second adds 1 to the items at 1, 2 and 3.

</details>

### Step 1: update item by item

````carousel

```python
# Step 1, the slow way: range updates "add v to every item from l to r",
# applied one item at a time. An update costs the length of its range.
# We count the additions.
n = 8
updates = [(1, 4, 10), (3, 7, 5), (0, 2, -3), (6, 6, 2)]
a, steps = [0] * n, 0
for l, r, v in updates:
    for i in range(l, r + 1):
        a[i] += v
        steps += 1
print("updates:", updates)
print("array:  ", a)
print("additions:", steps)
big = 100000
print(big, "updates that each reach", big - 1, "items:",
      big * (big - 1), "additions")
```

```text
updates: [(1, 4, 10), (3, 7, 5), (0, 2, -3), (6, 6, 2)]
array:   [-3, 7, 7, 15, 15, 5, 7, 5]
additions: 13
100000 updates that each reach 99999 items: 9999900000 additions
```

<!-- slide -->

```javascript
// Step 1, the slow way: range updates "add v to every item from l to r",
// applied one item at a time. An update costs the length of its range.
// We count the additions.
const show = (xs) => "[" + xs.join(", ") + "]";
const n = 8;
const updates = [[1, 4, 10], [3, 7, 5], [0, 2, -3], [6, 6, 2]];
const a = new Array(n).fill(0);
let steps = 0;
for (const [l, r, v] of updates) {
  for (let i = l; i <= r; i++) {
    a[i] += v;
    steps += 1;
  }
}
const text = updates.map((u) => "(" + u.join(", ") + ")").join(", ");
console.log("updates:", `[${text}]`);
console.log("array:  ", show(a));
console.log("additions:", steps);
const big = 100000;
console.log(big, "updates that each reach", big - 1, "items:",
  big * (big - 1), "additions");
```

```text
updates: [(1, 4, 10), (3, 7, 5), (0, 2, -3), (6, 6, 2)]
array:   [-3, 7, 7, 15, 15, 5, 7, 5]
additions: 13
100000 updates that each reach 99999 items: 9999900000 additions
```

````

The four updates on 8 items cost 13 additions, and the array is [-3, 7, 7, 15, 15, 5, 7, 5]. An update costs the length of its range, O(r - l + 1), up to O(n) each: 100,000 updates that each reach 99,999 items are 9,999,900,000 additions.

### Step 2: record each update in O(1)

A **difference array** records each update in O(1). Add v at D[l] and subtract v at D[r + 1]. When you take the prefix sums of D, the +v is carried forward from l onwards, and the -v cancels it from r + 1 onwards: exactly a[l..r] gets v.

<!-- play: difference-array -->

````carousel

```python
# Step 2, the finished version: record each update in O(1) in a difference
# array D: D[l] += v and D[r + 1] -= v. The running total of D carries +v
# forward from l and the -v cancels it after r, so exactly a[l..r] gets v.
# Step 1 is kept to check the answer and count its work.
n = 8
updates = [(1, 4, 10), (3, 7, 5), (0, 2, -3), (6, 6, 2)]
D = [0] * (n + 1)                  # one extra slot for r + 1 = n
for l, r, v in updates:
    D[l] += v
    D[r + 1] -= v
print("D     =", D)

final, running = [], 0
for i in range(n):
    running += D[i]                # the prefix sum of D up to i
    final.append(running)
print("final =", final)

naive, steps = [0] * n, 0          # O(length) per update
for l, r, v in updates:
    for i in range(l, r + 1):
        naive[i] += v
        steps += 1
print("naive =", naive, " same:", naive == final)
print("steps here: naive", steps, " difference array",
      2 * len(updates) + n)
print("10^5 updates on 10^5 slots: up to 10^10 against 3 * 10^5")
```

```text
D     = [-3, 10, 0, 8, 0, -10, 2, -2, -5]
final = [-3, 7, 7, 15, 15, 5, 7, 5]
naive = [-3, 7, 7, 15, 15, 5, 7, 5]  same: True
steps here: naive 13  difference array 16
10^5 updates on 10^5 slots: up to 10^10 against 3 * 10^5
```

<!-- slide -->

```javascript
// Step 2, the finished version: record each update in O(1) in a difference
// array D: D[l] += v and D[r + 1] -= v. The running total of D carries +v
// forward from l and the -v cancels it after r, so exactly a[l..r] gets v.
// Step 1 is kept to check the answer and count its work.
const show = (xs) => "[" + xs.join(", ") + "]";
const n = 8;
const updates = [[1, 4, 10], [3, 7, 5], [0, 2, -3], [6, 6, 2]];
const D = new Array(n + 1).fill(0); // one extra slot for r + 1 = n
for (const [l, r, v] of updates) {
  D[l] += v;
  D[r + 1] -= v;
}
console.log("D     =", show(D));

const final = [];
let running = 0;
for (let i = 0; i < n; i++) {
  running += D[i];                 // the prefix sum of D up to i
  final.push(running);
}
console.log("final =", show(final));

const naive = new Array(n).fill(0); // O(length) per update
let steps = 0;
for (const [l, r, v] of updates) {
  for (let i = l; i <= r; i++) { naive[i] += v; steps += 1; }
}
const same = naive.every((x, i) => x === final[i]);
console.log("naive =", show(naive), " same:", same);
console.log("steps here: naive", steps, " difference array",
  2 * updates.length + n);
console.log("10^5 updates on 10^5 slots: up to 10^10 against 3 * 10^5");
```

```text
D     = [-3, 10, 0, 8, 0, -10, 2, -2, -5]
final = [-3, 7, 7, 15, 15, 5, 7, 5]
naive = [-3, 7, 7, 15, 15, 5, 7, 5]  same: true
steps here: naive 13  difference array 16
10^5 updates on 10^5 slots: up to 10^10 against 3 * 10^5
```

````

```mermaid
flowchart LR
  U["updates<br>(l, r, v)"] -->|"D[l] += v<br>D[r + 1] -= v"| D["difference array D<br>n + 1 slots"]
  D -->|"prefix sums"| F["final array<br>O(n) once"]
```

For U updates on n items the cost is O(U + n) instead of O(U × n). On the tiny example the naive way did 13 additions and the difference array 16 steps, so the naive way was actually cheaper, which is normal: the difference array pays O(n) once, and wins as soon as the updates are many and wide. The name says what D is: the differences between neighbours, D[i] = a[i] - a[i - 1] (taking a[-1] as 0), which is lecture 8's adjacent-differences array with the first value kept in front. **Prefix sums and differences undo each other**: the prefix sums of the differences give back the array, and the differences of the prefix sums give back the array too.

> [!note] The same +1 / -1 trick answers "how many meetings are going on at each minute?": +1 at each start, -1 just after each end, then a prefix sum. The largest prefix value is the number of rooms needed. Scheduling, ticket systems and capacity planning use it constantly, often under the name **sweep line**.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| Many range sums on a fixed array | A prefix array, built once | Add up each range: O(n) per question |
| Writing the range formula | P[r + 1] - P[l], with P[0] = 0 | P[r] - P[l] (misses a[r]) |
| Prefix array without the leading 0 | pre[r] - pre[l - 1], with a case for l = 0 | Forget the l = 0 case |
| Counting items with a property in ranges | Prefix counts of a 0/1 flag | Loop over the range for each question |
| Range maximum or minimum | Another structure (sparse table, segment tree) | A prefix maximum array |
| Values change between questions | A Fenwick or segment tree (later) | Rebuild P after every change |
| Left sum against right sum | right = total - left - a[i] | Add up both sides for every i |
| Pairs "x before y" | Carry the count of x seen so far | Two loops over all pairs |
| Many range additions, read once | Difference array, then one prefix pass | Add v to every item of each range |
| Big totals | Python ints; 64-bit integers; `BigInt` past 2⁵³ in JavaScript | 32-bit `int` |

## Cheat sheet

| When you see | Think |
|---|---|
| Sum of a[l..r], many times | P[0] = 0, P[k + 1] = P[k] + a[k]; answer P[r + 1] - P[l] |
| Q questions on n items | O(n + Q) with prefix sums, not O(n × Q) |
| Count of something in l..r | C[r + 1] - C[l] over a 0/1 flag |
| XOR of a[l..r] | X[r + 1] ^ X[l] |
| Sum left of i, sum right of i | P[i] and P[n] - P[i + 1], or carry left and use total - left - a[i] |
| Equilibrium index | left == total - left - a[i] |
| Pairs "x before y" | Carry the count of x; add it at every y |
| Something about the right side | Walk from the right; carry a suffix value |
| Add v to a[l..r], many times | D[l] += v, D[r + 1] -= v; final = prefix sums of D |
| Prefix sums and differences | Each undoes the other |

## Real-world examples

- **Monitoring counters.** In Prometheus, a counter such as "requests served" is a running total that only goes up. To get the requests of the last five minutes, the query subtracts the reading at the start of the window from the one at the end (allowing for restarts), like an odometer. Histogram buckets are cumulative too: "requests that took at most 0.5 s" minus "at most 0.25 s" is the number between the two.
- **Running totals in SQL.** `SUM(amount) OVER (ORDER BY day)` produces a prefix sum column in a report: the balance after each day, revenue to date, cumulative sign-ups.
- **Image processing.** Integral images give the sum of any rectangle of pixels in four lookups. A box blur, the Viola-Jones face detector and many feature detectors rely on it.
- **Calendars and capacity.** +1 when a booking starts, -1 when it ends, then a prefix sum: rooms in use at each moment, the peak number of concurrent users, the number of servers needed.
- **Bank statements and ledgers.** The balance column is a prefix sum of the transactions, so the money spent between two dates is one subtraction.
- **Parallel computing.** On GPUs, the prefix sum ("scan") is a basic building block for jobs such as compacting a list or sorting by digits: each item learns where to write its output from the prefix sum of the counts before it.

## Practice

### 1. Build it by hand

For a = [6, -2, 3, 0, 5], write the prefix array P with P[0] = 0. Then use it to find the sums of a[1..3], a[0..4] and a[2..2].

<details>
<summary>Answer</summary>

P = [0, 6, 4, 7, 7, 12]. Sum of a[1..3] = P[4] - P[1] = 7 - 6 = **1** (-2 + 3 + 0). Sum of a[0..4] = P[5] - P[0] = **12**. Sum of a[2..2] = P[3] - P[2] = 7 - 4 = **3**, which is a[2] alone.

</details>

### 2. The lucky bug

A solution builds P with the leading 0 and returns `P[r] - P[l]`. With a = [6, -2, 3, 0, 5], it passes a test for the range 1..3. What does it return for 2..4, and what does it really compute?

<details>
<summary>Answer</summary>

For 2..4 it returns P[4] - P[2] = 7 - 4 = 3, but the right answer is P[5] - P[2] = 12 - 4 = **8**. `P[r] - P[l]` is the sum of a[l..r - 1]: it always misses the last item. It passed for 1..3 only because a[3] = 0. One reason to test ranges that end at a non-zero value, at the last index, and of length 1.

</details>

### 3. Equilibrium by hand

Find the equilibrium index of [2, 3, -1, 8, 4], writing the left sum and the right sum at each index.

<details>
<summary>Answer</summary>

The total is 16, and right = 16 - left - a[i]. Index 0: left 0, right 14. Index 1: left 2, right 11. Index 2: left 5, right 12. Index 3: left 4, right **4**: equal. Index 4: left 12, right 0. The answer is **3**: 2 + 3 + (-1) = 4 on the left, 4 on the right.

</details>

### 4. Carry the count

Count the pairs i < j with s[i] = "A" and s[j] = "G" in "AAGGAG" by carrying a count. Write the count of A's and the number of pairs after each letter.

<details>
<summary>Answer</summary>

A: 1 A, 0 pairs. A: 2 A's, 0. G: 2 A's, 0 + 2 = 2. G: 2 A's, 2 + 2 = 4. A: 3 A's, 4. G: 3 A's, 4 + 3 = **7**. Check: the first two A's each pair with three G's, the last A with one: 3 + 3 + 1 = 7.

</details>

### 5. A difference array by hand

Five zeros receive three updates: add 3 to a[0..2], add 2 to a[1..4], add -1 to a[3..3]. Write the difference array D (6 slots) and the final array.

<details>
<summary>Answer</summary>

Update 1: D[0] += 3, D[3] -= 3. Update 2: D[1] += 2, D[5] -= 2. Update 3: D[3] -= 1, D[4] += 1. So D = [3, 2, 0, -4, 1, -2]. Prefix sums of the first five slots: **[3, 5, 5, 1, 2]**. Check index 3: it gets +2 from update 2 and -1 from update 3, so 1.

</details>

### 6. What can a prefix array answer?

For a fixed array and many ranges l..r, which of these can be answered in O(1) per range after O(n) preparation with a prefix array? (a) the number of even values; (b) the sum of the squares; (c) the minimum; (d) whether the range contains a 0.

<details>
<summary>Answer</summary>

(a) **Yes**: prefix counts over the flag "is even". (b) **Yes**: prefix sums of a[k]². (c) **No**: a minimum cannot be undone, so the minimum of the first r + 1 items says nothing about a range that starts later; a sparse table or a segment tree answers it. (d) **Yes**: count the zeros with a prefix count, and check that the count for the range is above 0.

</details>

> [!check]
> - I can build a prefix sum array with a leading 0 and write sum(a[l..r]) = P[r + 1] - P[l] without looking
> - I can explain why Q range questions cost O(n + Q) with prefix sums and O(n × Q) without
> - I can build prefix counts and prefix XOR, and say why a prefix maximum cannot answer ranges
> - I can find an equilibrium index in one pass with O(1) extra space
> - I can count "x before y" pairs by carrying a count, from the left or from the right
> - I can apply many range additions with a difference array, and say how it relates to prefix sums

## Project: a range-query toolkit

1. Write a `RangeSum` class (in Python and JavaScript): the constructor builds the prefix array, and `query(l, r)` returns the sum of a[l..r]. Add `count_if(predicate)` that returns an object answering "how many items in l..r satisfy the predicate" in O(1).
2. Time it: n = 10⁵ random values and 10⁵ random ranges, answered by adding up each range and by your class. How many times faster is the class? How long would the slow version take for 10⁶ ranges?
3. Bookings: given a list of meetings as (start minute, end minute) in one day, find the largest number of meetings going on at the same minute, with a difference array over the 1,440 minutes of the day. Then print the busiest hour.
4. Write `apply_updates(n, updates)` with a difference array and check it against the slow version on 1,000 random cases with small n.
5. JavaScript extra: prefix sums of 10⁵ values up to 10⁹ reach 10¹⁴. Check that JavaScript numbers still add them exactly (2⁵³ is about 9 × 10¹⁵), then find an input size where they no longer would and redo it with `BigInt`.

## Interview questions

> [!interview] "You get an array of 100,000 numbers and then 100,000 questions: what is the sum from index l to index r? How do you answer them?"
> Build a prefix array once: P[0] = 0 and P[k + 1] = P[k] + a[k], O(n). Each question is then P[r + 1] - P[l], O(1), so everything is O(n + Q) instead of O(n × Q). Mention the leading zero, which removes the l = 0 special case, and overflow: in a fixed-width language the sums need 64-bit integers. If the array can change between questions, prefix sums no longer work; a Fenwick tree or a segment tree handles updates in O(log n).

> [!interview] "Find an index where the sum of the items on its left equals the sum on its right."
> Compute the total, then walk the array carrying the left sum. At index i the right sum is total - left - a[i]; if it equals left, return i; then add a[i] to left. O(n) time and O(1) extra space. Edge cases: index 0 has an empty left side (sum 0), negative values mean the sums need not grow, there may be several answers (return the first) or none (return -1).

> [!interview] "Count the pairs i < j such that s[i] is 'A' and s[j] is 'G', in a string of 100,000 letters."
> Two loops are O(n²), about 5 × 10⁹ pairs. Instead, walk once and carry the number of A's seen so far; at each G, add that number to the answer. O(n) time, O(1) space. The count can reach 2.5 × 10⁹, more than a 32-bit integer holds, so use 64 bits (or the problem's modulus). Walking from the right and carrying the number of G's gives the same answer.

> [!interview] "There are 100,000 operations 'add v to every element from l to r', and then you must print the array. How?"
> A difference array: for each operation, D[l] += v and D[r + 1] -= v, which is O(1). At the end, take prefix sums of D to get the final array, O(n). Total O(n + U) instead of O(n × U). If reads are mixed with the updates, a difference array is not enough; a Fenwick tree over the differences supports both in O(log n).

## Quiz

1. For a = [2, 7, 1, 8], what is the prefix array P with P[0] = 0?
   - A) [2, 9, 10, 18]
   - B) [0, 2, 9, 10, 18]
   - C) [0, 2, 7, 1, 8]
   - D) [0, 2, 9, 10]
2. With P[0] = 0, which expression is the sum of a[l..r], both ends included?
   - A) P[r] - P[l]
   - B) P[r + 1] - P[l]
   - C) P[r + 1] - P[l + 1]
   - D) P[r] - P[l - 1]
3. An array of n items and Q range-sum questions, answered with a prefix array. What is the total time?
   - A) O(n + Q)
   - B) O(n × Q)
   - C) O(Q log n)
   - D) O(n²)
4. Which range question can a single prefix array **not** answer in O(1)?
   - A) The sum of a[l..r]
   - B) The number of zeros in a[l..r]
   - C) The XOR of a[l..r]
   - D) The maximum of a[l..r]
5. How many pairs i < j with s[i] = "A" and s[j] = "G" does "ABGAG" have?
   - A) 2
   - B) 3
   - C) 4
   - D) 5
6. Five zeros, and one update: add 4 to a[1..3]. What is the difference array D (six slots)?
   - A) [0, 4, 0, 0, -4, 0]
   - B) [0, 4, 4, 4, 0, 0]
   - C) [4, 0, 0, -4, 0, 0]
   - D) [0, 4, 0, -4, 0, 0]

<details>
<summary>Show Answer Key</summary>

1. **B**: 0, then 2, 2 + 7 = 9, 9 + 1 = 10, 10 + 8 = 18. P has one more slot than a.
2. **B**: the first r + 1 items minus the first l items. A misses a[r]; D is the formula for a prefix array without the leading 0.
3. **A**: O(n) to build once, then O(1) per question.
4. **D**: a maximum cannot be undone; the others can (subtraction for sums and counts, XOR for XOR).
5. **B**: the A at 0 pairs with the G's at 2 and 4, the A at 3 with the G at 4.
6. **A**: D[1] += 4 and D[4] -= 4. Its prefix sums are 0, 4, 4, 4, 0.

</details>

For more practice, take the full quiz set [Prefix sums, difference arrays and carry forward](/practice/quiz/prefix-sums-and-carry-forward/) (16 questions, each with an explanation).

## Glossary

- **Prefix sum:** the sum of the first k items of an array; the **prefix sum array** P holds it for every k, with P[0] = 0.
- **Range query:** a question about a contiguous piece a[l..r], such as its sum.
- **Prefix count:** a prefix sum over a 0/1 flag, counting the items with some property.
- **Prefix XOR:** the XOR of the first k items; X[r + 1] ^ X[l] is the XOR of a[l..r].
- **Suffix sum:** the sum of the items from index k to the end; the mirror image of a prefix sum.
- **Equilibrium index:** a position whose left side and right side have equal sums.
- **Carry forward:** walking an array once and carrying what you need to know about everything before (or, from the right, after) the current position.
- **Difference array:** D[i] = a[i] - a[i - 1]; range additions become two point updates, and prefix sums of D rebuild the array.
- **Range update:** an operation that changes every item of a[l..r].
- **Sweep line:** walking through events in order (starts and ends) while carrying a running count.
- **Summed-area table (integral image):** the two-dimensional prefix sum, giving any rectangle's sum in four lookups.

## Practice problems for this lecture

The problem map sets these for this lecture's day:

| Problem | Kind | Level | |
|---|---|---|---|
| Continuous Sum Query | Code | Intermediate | [Solve it now](/practice/code/continuous-sum-query/) |
| Sum of All Subarrays | Code | Beginner | [Solve it now](/practice/code/sum-of-all-subarrays/) (taught in the previous lecture) |
| Closest MinMax | Code | Intermediate | [Solve it now](/practice/code/closest-minmax/) |
| Special Subsequences "AG" | Code | Beginner | [Solve it now](/practice/code/special-subsequences-ag/) |
| Pattern Printing -2 | Code | Beginner | [Solve it now](/practice/code/right-aligned-triangle-pattern/) (as Pattern Printing: Right-Aligned Triangle) |
| Pattern Printing -1 | Code | Beginner | [Solve it now](/practice/code/number-triangle-pattern/) (as Pattern Printing: Number Triangle) |
| Arithmetic Progression? | Code | Beginner | [Solve it now](/practice/code/arithmetic-progression/) |
| Equilibrium index of an array | Code | Intermediate | [Solve it now](/practice/code/equilibrium-index/) |

And one more in the style of an online assessment:

| Problem | Level | |
|---|---|---|
| Range Sum Queries: 200,000 ranges over 200,000 values, each answered in O(1) (online assessment) | Intermediate | [Solve it now](/practice/code/range-sum-queries/) |

Take the quiz set too: [Prefix sums, difference arrays and carry forward](/practice/quiz/prefix-sums-and-carry-forward/) (16 questions).

## Go deeper on the site

- [Subarrays](../07-subarrays/README.md): the previous lecture, on ranges a[l..r] and totals over all of them
- [Prefix Sums and Carry Forward 2](../09-prefix-sums-and-carry-forward-2/README.md): the next lecture, with prefix sums over even and odd positions, XOR queries and carrying values from the right
- [Adjacent Differences Array](/practice/code/adjacent-differences-array/): the inverse of a prefix sum, from lecture 8
- Related problems: [Subarray Sum Equals K](/practice/code/subarray-sum-equals-k/) (prefix sums with a hash map, lecture 20), [Product of Array Except Self](/practice/code/product-of-array-except-self/) (prefix and suffix products) and [Running Revenue by Day](/practice/code/running-revenue/) (a running total in SQL)
- The [problem map](/practice/problem-map/#lecture-11): this lecture's place in the program

## Further reading & sources

- [Prefix sum](https://en.wikipedia.org/wiki/Prefix_sum) (Wikipedia) - the definition, its use as a parallel "scan", and applications.
- [Summed-area table](https://en.wikipedia.org/wiki/Summed-area_table) (Wikipedia) - the two-dimensional version, with Crow's 1984 paper and its use as the integral image of the Viola-Jones detector.
- [Introduction to Prefix Sums](https://usaco.guide/silver/prefix-sums) (USACO Guide) - range sums with worked problems, in Python, Java and C++.
- [Static Range Sum Queries](https://cses.fi/problemset/task/1646) (CSES problem set) - the classic problem with n and q up to 2 × 10⁵, to submit and test your prefix sums.
- [itertools.accumulate](https://docs.python.org/3/library/itertools.html) (Python documentation) - running totals in one call, with the `initial` argument for the leading 0.
- [Metric types](https://prometheus.io/docs/concepts/metric_types/) (Prometheus documentation) - counters and cumulative histogram buckets: prefix sums in monitoring.
- [Window functions](https://www.postgresql.org/docs/current/tutorial-window.html) (PostgreSQL tutorial) - running totals in SQL with `SUM() OVER`.
- [Parallel Prefix Sum (Scan) with CUDA](https://developer.nvidia.com/gpugems/gpugems3/part-vi-gpu-computing/chapter-39-parallel-prefix-sum-scan-cuda) (GPU Gems 3, chapter 39) - how prefix sums are computed in parallel, and what they are used for on GPUs.

## Next

Previous: [Subarrays](../07-subarrays/README.md) · Next: [Prefix Sums and Carry Forward 2](../09-prefix-sums-and-carry-forward-2/README.md) · Track overview: [Track: Problem Solving Foundations 1](../README.md)
