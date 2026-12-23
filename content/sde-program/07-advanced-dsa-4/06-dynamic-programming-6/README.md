# Dynamic Programming 6

<!-- hero: tree -->
**Track 07: Advanced DSA 4 · Lecture 78 of 182 · Day 81** · Prerequisites: [Dynamic Programming 4](../04-dynamic-programming-4/README.md) (lecture 76): a table over two prefixes; [Dynamic Programming 5](../05-dynamic-programming-5/README.md) (lecture 77): the tails array and the interval table for a palindrome

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/07-advanced-dsa-4/06-dynamic-programming-6.pdf) (9 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Evaluate short ranges before long ones, and choose the last split:** the chain 10 by 30, 30 by 5, 5 by 60 costs **4,500** in the best order and 27,000 in the other. Trying every split takes **177,147 calls** for 12 matrices, and the table at most 1,333,300 split tries for 200.
> 2. **A palindromic suffix closes a partition:** aab needs **1** cut (two blocks, one boundary), abca needs **3**. Trying every set of cuts means **536,870,912** for 30 letters.
> 3. **A fixed chord creates two independent regions:** 4 chords have **14** noncrossing pairings out of 105, and 6 chords have 132 out of **10,395**. Multiply the two sides, add over the partners.
> 4. **Check whether the two coordinates describe an interval or two prefixes:** for the weave, i + j fixes the target position, and always taking the head of the first string is wrong on **16 of 300** random cases. Eleven letters each take **1,998,723** calls the slow way.
> 5. **Break width ties by descending height:** without it the chain is wrong on **88 of 300** random sets. Quadratic needs 7,998,000 looks for 4,000 envelopes. Every table here was checked against the slow way: **0 wrong**.

## Roadmap

Your reporting service multiplies three matrices with shapes 10 by 30, 30 by 5 and 5 by 60. The data and final shape are fixed. One evaluation order costs 4,500 scalar multiplications and the other costs 27,000. A pair of parentheses decides how much work the service does.

After this lecture you will be able to:

- fill an interval table from short ranges to long ones, trying every last split
- cut a string into palindromes with the fewest cuts, and say why the first block costs no cut
- count noncrossing pairings by fixing the first partner, and recognise the Catalan recurrence
- decide, for a two-index state, whether it is an interval or a pair of prefixes (the weave of two strings)
- reduce two dimensions to one sequence by sorting, and say why equal widths need descending heights

> [!key] Interval dynamic programming solves consecutive ranges from short to long. Choose the final merge or the outermost pair, then combine smaller answers whose boundaries are already known.

## Price the last matrix product

### By hand

Multiply A and B first, then C. What dimensions survive the first product? What if B and C go first?

<details><summary>Reveal the reasoning</summary>

AB is 10 by 5. Its cost is 1,500 and the last multiplication costs 3,000. BC is 30 by 60. Its cost is 9,000 and the last multiplication costs 18,000.

</details>

### Step 1: the slow way

Enumerating parentheses repeats shorter products such as AB in many larger expressions. For n matrices there are Catalan(n−1) possible parenthesizations. Even the cheapest adjacent pair can lead to an expensive final product.

````carousel

```python
calls = 0


def chain_slow(dims, i, j):
    # try every last split k of the chain from matrix i to matrix j - 1
    global calls
    calls += 1
    if j - i == 1:
        return 0
    return min(chain_slow(dims, i, k) + chain_slow(dims, k, j) +
               dims[i] * dims[k] * dims[j] for k in range(i + 1, j))


dims = [10, 30, 5, 60]
print(chain_slow(dims, 0, 3), "after", calls, "calls")
for n in (6, 9, 12):
    calls = 0
    chain_slow([5 + i % 3 for i in range(n + 1)], 0, n)
    print(n, "matrices:", calls, "calls")
```

```text
4500 after 9 calls
6 matrices: 243 calls
9 matrices: 6561 calls
12 matrices: 177147 calls
```

<!-- slide -->

```javascript
let calls = 0;

function chainSlow(dims, i, j) {
  // try every last split k of the chain from matrix i to matrix j - 1
  calls++;
  if (j - i === 1) return 0;
  let best = Infinity;
  for (let k = i + 1; k < j; k++)
    best = Math.min(best, chainSlow(dims, i, k) + chainSlow(dims, k, j) +
      dims[i] * dims[k] * dims[j]);
  return best;
}

console.log(chainSlow([10, 30, 5, 60], 0, 3), "after", calls, "calls");
for (const n of [6, 9, 12]) {
  calls = 0;
  chainSlow(Array.from({ length: n + 1 }, (_, i) => 5 + (i % 3)), 0, n);
  console.log(n, "matrices:", calls, "calls");
}
```

```text
4500 after 9 calls
6 matrices: 243 calls
9 matrices: 6561 calls
12 matrices: 177147 calls
```

````

Twelve matrices already take 177,147 calls, and the number of parenthesizations is a Catalan number.

### Step 2: choose the last split

Store dimensions d[0..n]. Let M(i,j) cover matrices i through j−1 with final shape d[i] by d[j]. One matrix costs zero. For every internal k add the costs of both subchains and d[i] × d[k] × d[j]. Fill by increasing gap and remember the best k.

![Order (AB)C A(BC). Cost 4500 27000.](images/matrix-chain-multiplication.svg)

*Multiplying A and B first uses one sixth as many scalar multiplications.*

| Range | Split | Children | Final cost | Total |
| --- | --- | --- | --- | --- |
| AB | 1 | 0 + 0 | 1500 | 1500 |
| BC | 2 | 0 + 0 | 9000 | 9000 |
| ABC | 1 | 0 + 9000 | 18000 | 27000 |
| ABC | 2 | 1500 + 0 | 3000 | 4500 |

Interval [i,j] in the dimension list describes matrices i through j−1. Any split k produces outer dimensions dims[i] and dims[j]. Only the inner dimension depends on k. O(n³) time and O(n²) space.

Change the matrix dimensions. Predict which intermediate product will become cheaper, then trace both splits.

<!-- play: dp-chain -->

### Run the example

````carousel

```python
def chain_slow(dims, i, j):
    # the reference: every last split
    if j - i == 1:
        return 0
    return min(chain_slow(dims, i, k) + chain_slow(dims, k, j) +
               dims[i] * dims[k] * dims[j] for k in range(i + 1, j))


def chain_cost(dims):
    n = len(dims)
    dp = [[0] * n for _ in range(n)]
    for width in range(2, n):               # short ranges first
        for i in range(n - width):
            j = i + width
            # the last product splits the range at k
            dp[i][j] = min(dp[i][k] + dp[k][j] + dims[i] * dims[k] * dims[j]
                           for k in range(i + 1, j))
    return dp[0][-1]


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(chain_cost([10, 30, 5, 60]))
wrong = 0
for _ in range(300):
    dims = [1 + rnd(20) for _ in range(2 + rnd(6))]
    wrong += chain_cost(dims) != chain_slow(dims, 0, len(dims) - 1)
print("300 random chains: wrong on", wrong)
n = 200
print(n, "matrices:", (n ** 3 - n) // 6, "split tries at most")
```

```text
4500
300 random chains: wrong on 0
200 matrices: 1333300 split tries at most
```

<!-- slide -->

```javascript
function chainSlow(dims, i, j) {
  // the reference: every last split
  if (j - i === 1) return 0;
  let best = Infinity;
  for (let k = i + 1; k < j; k++)
    best = Math.min(best, chainSlow(dims, i, k) + chainSlow(dims, k, j) +
      dims[i] * dims[k] * dims[j]);
  return best;
}

function chainCost(dims) {
  const n = dims.length;
  const dp = Array.from({ length: n }, () => Array(n).fill(0));
  for (let gap = 2; gap < n; gap++) {       // short ranges first
    for (let i = 0; i + gap < n; i++) {
      const j = i + gap;
      dp[i][j] = Infinity;
      // the last product splits the range at k
      for (let k = i + 1; k < j; k++)
        dp[i][j] = Math.min(dp[i][j],
          dp[i][k] + dp[k][j] + dims[i] * dims[k] * dims[j]);
    }
  }
  return dp[0][n - 1];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(chainCost([10, 30, 5, 60]));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const dims = [];
  const size = 2 + rnd(6);
  for (let k = 0; k < size; k++) dims.push(1 + rnd(20));
  if (chainCost(dims) !== chainSlow(dims, 0, dims.length - 1)) wrong++;
}
console.log("300 random chains: wrong on", wrong);
const n = 200;
console.log(n, "matrices:", (n ** 3 - n) / 6, "split tries at most");
```

```text
4500
300 random chains: wrong on 0
200 matrices: 1333300 split tries at most
```

````

[Solve Matrix Chain Multiplication in the Practice Center](/practice/code/matrix-chain-multiplication/)

## Cut only between palindrome blocks

### By hand

How many cuts does aab need? Why is the answer different from its number of blocks?

<details><summary>Reveal the reasoning</summary>

One cut makes aa and b. There are two blocks but only one boundary between them. The entire string is not a palindrome.

</details>

### Step 1: the slow way

There are n−1 possible gaps. Trying every cut mask and rescanning each block repeats the same palindrome checks many times.

````carousel

```python
def cuts_slow(text):
    # try every set of cuts, keep those whose blocks are all palindromes
    n = len(text)
    best, tried, scans = None, 0, 0
    for mask in range(1 << max(n - 1, 0)):
        tried += 1
        blocks, start = [], 0
        for g in range(n - 1):
            if mask >> g & 1:
                blocks.append(text[start:g + 1])
                start = g + 1
        blocks.append(text[start:])
        scans += len(blocks)
        if all(b == b[::-1] for b in blocks):
            cuts = bin(mask).count("1")
            best = cuts if best is None else min(best, cuts)
    return best, tried, scans


print(cuts_slow("aab"))
print(cuts_slow("abbaeae"))
for n in (10, 20, 30):
    print(n, "letters:", 2 ** (n - 1), "sets of cuts")
```

```text
(1, 4, 8)
(1, 64, 256)
10 letters: 512 sets of cuts
20 letters: 524288 sets of cuts
30 letters: 536870912 sets of cuts
```

<!-- slide -->

```javascript
function cutsSlow(text) {
  // try every set of cuts, keep those whose blocks are all palindromes
  const n = text.length;
  let best = null, tried = 0, scans = 0;
  for (let mask = 0; mask < 2 ** Math.max(n - 1, 0); mask++) {
    tried++;
    const blocks = [];
    let start = 0, cuts = 0;
    for (let g = 0; g < n - 1; g++) {
      if ((mask >> g) & 1) {
        blocks.push(text.slice(start, g + 1));
        start = g + 1;
        cuts++;
      }
    }
    blocks.push(text.slice(start));
    scans += blocks.length;
    if (blocks.every((b) => b === [...b].reverse().join("")))
      best = best === null ? cuts : Math.min(best, cuts);
  }
  return [best, tried, scans];
}

console.log("(" + cutsSlow("aab").join(", ") + ")");
console.log("(" + cutsSlow("abbaeae").join(", ") + ")");
for (const n of [10, 20, 30])
  console.log(n, "letters:", 2 ** (n - 1), "sets of cuts");
```

```text
(1, 4, 8)
(1, 64, 256)
10 letters: 512 sets of cuts
20 letters: 524288 sets of cuts
30 letters: 536870912 sets of cuts
```

````

Thirty letters mean 536,870,912 sets of cuts, and each set rescans its blocks.

### Step 2: close a palindrome suffix

First mark [i,j] as a palindrome if its endpoints match and its interior is empty, a singleton or already marked. Then try every palindromic final block of each prefix. Charge one new cut after its predecessor. A virtual cost of −1 for the empty prefix removes the charge for the first block.

![Index 0 1 2 3 4 5 6. Text a b b a e a e.](images/palindrome-partitioning-ii.svg)

*A single cut after index 3 separates abba and eae.*

| Prefix | Valid suffixes | Fewest cuts |
| --- | --- | --- |
| empty | seed for recurrence | −1 |
| a | a | 0 |
| aa | a and aa | 0 |
| aab | b | 1 |

If text[i..j] is a palindrome, append it to an optimal partition of the first i characters. A virtual cost of −1 for the empty prefix cancels the cut before the first block. O(n²) time and space.

### Run the example

````carousel

```python
def cuts_slow(text):
    # the reference: every set of cuts
    n = len(text)
    best = None
    for mask in range(1 << max(n - 1, 0)):
        blocks, start = [], 0
        for g in range(n - 1):
            if mask >> g & 1:
                blocks.append(text[start:g + 1])
                start = g + 1
        blocks.append(text[start:])
        if all(b == b[::-1] for b in blocks):
            cuts = bin(mask).count("1")
            best = cuts if best is None else min(best, cuts)
    return best if best is not None else 0


def min_cuts(text):
    n = len(text)
    if n == 0:
        return 0
    pal = [[False] * n for _ in range(n)]
    cuts = [-1] + list(range(n))        # -1: the first block costs no cut
    for j in range(n):
        for i in range(j + 1):
            # text[i..j] is a palindrome: close a block here
            if text[i] == text[j] and (j - i < 2 or pal[i + 1][j - 1]):
                pal[i][j] = True
                cuts[j + 1] = min(cuts[j + 1], cuts[i] + 1)
    return cuts[n]


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(min_cuts("abbaeae"), min_cuts("aab"), min_cuts("abca"))
wrong = 0
for _ in range(300):
    text = "".join("abc"[rnd(3)] for _ in range(rnd(12)))
    wrong += min_cuts(text) != cuts_slow(text)
print("300 random strings: wrong on", wrong)
n = 2000
print(n, "letters:", n * (n + 1) // 2, "intervals at most")
```

```text
1 1 3
300 random strings: wrong on 0
2000 letters: 2001000 intervals at most
```

<!-- slide -->

```javascript
function cutsSlow(text) {
  // the reference: every set of cuts
  const n = text.length;
  let best = null;
  for (let mask = 0; mask < 2 ** Math.max(n - 1, 0); mask++) {
    const blocks = [];
    let start = 0, cuts = 0;
    for (let g = 0; g < n - 1; g++) {
      if ((mask >> g) & 1) {
        blocks.push(text.slice(start, g + 1));
        start = g + 1;
        cuts++;
      }
    }
    blocks.push(text.slice(start));
    if (blocks.every((b) => b === [...b].reverse().join("")))
      best = best === null ? cuts : Math.min(best, cuts);
  }
  return best !== null ? best : 0;
}

function minCuts(text) {
  const n = text.length;
  if (!n) return 0;
  const pal = Array.from({ length: n }, () => Array(n).fill(false));
  const cuts = Array.from({ length: n + 1 }, (_, i) => i - 1);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i <= j; i++) {
      // text[i..j] is a palindrome: close a block here
      if (text[i] === text[j] && (j - i < 2 || pal[i + 1][j - 1])) {
        pal[i][j] = true;
        cuts[j + 1] = Math.min(cuts[j + 1], cuts[i] + 1);
      }
    }
  }
  return cuts[n];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(minCuts("abbaeae"), minCuts("aab"), minCuts("abca"));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  let text = "";
  const len = rnd(12);
  for (let k = 0; k < len; k++) text += "abc"[rnd(3)];
  if (minCuts(text) !== cutsSlow(text)) wrong++;
}
console.log("300 random strings: wrong on", wrong);
const n = 2000;
console.log(n, "letters:", (n * (n + 1)) / 2, "intervals at most");
```

```text
1 1 3
300 random strings: wrong on 0
2000 letters: 2001000 intervals at most
```

````

[Solve Palindrome Partitioning II in the Practice Center](/practice/code/palindrome-partitioning-ii/)

## Count noncrossing chord pairings

### By hand

Four labeled points sit on a circle. Of their three possible pairings, how many avoid a crossing?

<details><summary>Reveal the reasoning</summary>

Two. Joining opposite points to their opposite partners creates the sole crossing. The other two pairings use neighboring partners.

</details>

### Step 1: the slow way

Generate all pairings and test every chord pair for intersection. The number of candidates grows even faster than the number of valid drawings.

````carousel

```python
def pairings(points):
    # every way to pair up the points 0 .. points - 1
    def go(free):
        if not free:
            yield []
            return
        a = free[0]
        for k in range(1, len(free)):
            rest = free[1:k] + free[k + 1:]
            for tail in go(rest):
                yield [(a, free[k])] + tail
    return go(list(range(points)))


def crossing(p, q):
    (a, b), (c, d) = sorted(p), sorted(q)
    return a < c < b < d or c < a < d < b


def noncrossing_slow(n):
    # generate every pairing, test every pair of chords
    total = good = 0
    for chords in pairings(2 * n):
        total += 1
        if not any(crossing(p, q) for i, p in enumerate(chords)
                   for q in chords[i + 1:]):
            good += 1
    return good, total


print(noncrossing_slow(2), noncrossing_slow(3))
for n in (4, 5, 6):
    print(n, "chords:", noncrossing_slow(n))
count = 1
for k in range(1, 20, 2):
    count *= k
print("20 points would have", count, "pairings to test")
```

```text
(2, 3) (5, 15)
4 chords: (14, 105)
5 chords: (42, 945)
6 chords: (132, 10395)
20 points would have 654729075 pairings to test
```

<!-- slide -->

```javascript
function pairings(points) {
  // every way to pair up the points 0 .. points - 1
  const out = [];
  function go(free, chords) {
    if (!free.length) {
      out.push(chords);
      return;
    }
    const a = free[0];
    for (let k = 1; k < free.length; k++) {
      const rest = [...free.slice(1, k), ...free.slice(k + 1)];
      go(rest, [...chords, [a, free[k]]]);
    }
  }
  go(Array.from({ length: points }, (_, i) => i), []);
  return out;
}

function crossing(p, q) {
  const [a, b] = [...p].sort((u, v) => u - v);
  const [c, d] = [...q].sort((u, v) => u - v);
  return (a < c && c < b && b < d) || (c < a && a < d && d < b);
}

function noncrossingSlow(n) {
  // generate every pairing, test every pair of chords
  let total = 0, good = 0;
  for (const chords of pairings(2 * n)) {
    total++;
    let ok = true;
    for (let i = 0; i < chords.length; i++)
      for (let j = i + 1; j < chords.length; j++)
        if (crossing(chords[i], chords[j])) ok = false;
    if (ok) good++;
  }
  return [good, total];
}

const show = (r) => "(" + r.join(", ") + ")";
console.log(show(noncrossingSlow(2)), show(noncrossingSlow(3)));
for (const n of [4, 5, 6])
  console.log(n, "chords:", show(noncrossingSlow(n)));
let count = 1;
for (let k = 1; k < 20; k += 2) count *= k;
console.log("20 points would have", count, "pairings to test");
```

```text
(2, 3) (5, 15)
4 chords: (14, 105)
5 chords: (42, 945)
6 chords: (132, 10395)
20 points would have 654729075 pairings to test
```

````

Six chords already have 10,395 pairings for 132 noncrossing ones, and 20 points would have 654,729,075 pairings.

### Step 2: choose the first partner

Fix the partner of point one. Each side must have an even number of remaining points. A chord between the two sides would cross the fixed one. If there are k pairs on one side, the other has n−1−k. Multiply their independent counts and add over k.

| Three chords | Pairs left | Pairs right | Ways |
| --- | --- | --- | --- |
| Partner 2 | 0 | 2 | 1 × 2 |
| Partner 4 | 1 | 1 | 1 × 1 |
| Partner 6 | 2 | 0 | 2 × 1 |
| All choices | — | — | 5 |

If the first chord leaves k pairs on one side, there are n−1−k on the other. No valid chord can cross between them. Independent choices multiply and alternative first partners add. O(n²) time, O(n) space.

### Run the example

````carousel

```python
def noncrossing_slow(n):
    # the reference: every pairing, every pair of chords
    def go(free, chords):
        if not free:
            return 0 if any(c1 < c2 < d1 < d2 for (c1, d1) in chords
                            for (c2, d2) in chords) else 1
        a = free[0]
        return sum(go(free[1:k] + free[k + 1:], chords + [(a, free[k])])
                   for k in range(1, len(free)))
    return go(list(range(2 * n)), [])


def chord_ways(n):
    ways = [1]
    for p in range(1, n + 1):
        # the first point's partner leaves k pairs on one side
        total = sum(ways[k] * ways[p - 1 - k] for k in range(p))
        ways.append(total % 1_000_000_007)
    return ways[n]


print(chord_ways(4))
wrong = sum(chord_ways(n) != noncrossing_slow(n) for n in range(7))
print("n = 0 to 6: wrong on", wrong)
n = 1000
print(n, "chords:", chord_ways(n), "modulo 1,000,000,007 after",
      n * (n + 1) // 2, "products")
```

```text
14
n = 0 to 6: wrong on 0
1000 chords: 110961515 modulo 1,000,000,007 after 500500 products
```

<!-- slide -->

```javascript
function noncrossingSlow(n) {
  // the reference: every pairing, every pair of chords
  function go(free, chords) {
    if (!free.length) {
      for (const [c1, d1] of chords)
        for (const [c2, d2] of chords)
          if (c1 < c2 && c2 < d1 && d1 < d2) return 0;
      return 1;
    }
    let sum = 0;
    for (let k = 1; k < free.length; k++)
      sum += go([...free.slice(1, k), ...free.slice(k + 1)],
        [...chords, [free[0], free[k]]]);
    return sum;
  }
  return go(Array.from({ length: 2 * n }, (_, i) => i), []);
}

function chordWays(n) {
  const ways = [1n];
  for (let p = 1; p <= n; p++) {
    // the first point's partner leaves k pairs on one side
    let total = 0n;
    for (let k = 0; k < p; k++) total += ways[k] * ways[p - 1 - k];
    ways.push(total % 1000000007n);
  }
  return ways[n];
}

console.log(String(chordWays(4)));
let wrong = 0;
for (let n = 0; n <= 6; n++)
  if (chordWays(n) !== BigInt(noncrossingSlow(n))) wrong++;
console.log("n = 0 to 6: wrong on", wrong);
const n = 1000;
console.log(n, "chords:", String(chordWays(n)),
  "modulo 1,000,000,007 after", (n * (n + 1)) / 2, "products");
```

```text
14
n = 0 to 6: wrong on 0
1000 chords: 110961515 modulo 1,000,000,007 after 500500 products
```

````

[Solve Intersecting Chords in a Circle in the Practice Center](/practice/code/intersecting-chords-in-a-circle/)

## Identify when a problem needs two prefixes

### By hand

Can aa and ab form abaa? What goes wrong if you always take the first matching character from aa?

<details><summary>Reveal the reasoning</summary>

Yes. Take ab from the second source, then aa from the first. Taking the first a from aa would leave both available heads equal to a when the required next letter is b.

</details>

### Step 1: the slow way

Branch whenever both source heads match the target. With many repeated letters the same pair of source positions appears along many paths.

````carousel

```python
calls = 0


def weaves_slow(a, b, target):
    # branch whenever a head of a or of b matches the next target letter
    global calls
    calls += 1
    if not target:
        return not a and not b
    if a and a[0] == target[0] and weaves_slow(a[1:], b, target[1:]):
        return True
    return bool(b) and b[0] == target[0] and weaves_slow(a, b[1:],
                                                         target[1:])


print(weaves_slow("aa", "ab", "abaa"), "after", calls, "calls")
for n in (5, 8, 11):
    calls = 0
    weaves_slow("a" * n, "a" * n, "a" * (2 * n - 1) + "b")
    print(n, "letters each, no weave:", calls, "calls")
```

```text
True after 6 calls
5 letters each, no weave: 671 calls
8 letters each, no weave: 35749 calls
11 letters each, no weave: 1998723 calls
```

<!-- slide -->

```javascript
let calls = 0;

function weavesSlow(a, b, target) {
  // branch whenever a head of a or of b matches the next target letter
  calls++;
  if (!target) return !a && !b;
  if (a && a[0] === target[0] &&
      weavesSlow(a.slice(1), b, target.slice(1))) return true;
  return b.length > 0 && b[0] === target[0] &&
    weavesSlow(a, b.slice(1), target.slice(1));
}

const found = weavesSlow("aa", "ab", "abaa");
console.log(found ? "True" : "False", "after", calls, "calls");
for (const n of [5, 8, 11]) {
  calls = 0;
  weavesSlow("a".repeat(n), "a".repeat(n), "a".repeat(2 * n - 1) + "b");
  console.log(n, "letters each, no weave:", calls, "calls");
}
```

```text
True after 6 calls
5 letters each, no weave: 671 calls
8 letters each, no weave: 35749 calls
11 letters each, no weave: 1998723 calls
```

````

Eleven letters on each side take 1,998,723 calls when no weave exists.

### Step 2: advance either source

This state uses two consumed prefix lengths. If i letters came from A and j from B, the consumed target length must be i+j. Check both possible sources for the last letter. Reject a length mismatch before indexing the target.

![Target a b a a. Source B B A A.](images/interleaving-strings.svg)

*Taking both letters from B first preserves the order of both sources.*

| A consumed | B consumed | Target prefix | Possible |
| --- | --- | --- | --- |
| 0 | 0 | empty | yes |
| 1 | 0 | a | yes |
| 0 | 1 | a | yes |
| 1 | 1 | ab | no |
| 0 | 2 | ab | yes |
| 2 | 2 | abaa | yes |

The next target prefix has length i+j. A reachable predecessor above can supply the last character from a and one to the left can supply it from b. Preserve both alternatives on ties. O((m+1)(n+1)) time and O(n+1) space.

### Run the example

````carousel

```python
def weaves_slow(a, b, target):
    # the reference: branch on both heads
    if not target:
        return not a and not b
    if a and a[0] == target[0] and weaves_slow(a[1:], b, target[1:]):
        return True
    return bool(b) and b[0] == target[0] and weaves_slow(a, b[1:],
                                                         target[1:])


def greedy_first_head(a, b, target):
    # the tempting rule: always take the head of a when it matches
    i = j = 0
    for ch in target:
        if i < len(a) and a[i] == ch:
            i += 1
        elif j < len(b) and b[j] == ch:
            j += 1
        else:
            return False
    return i == len(a) and j == len(b)


def weaves(a, b, target):
    if len(a) + len(b) != len(target):
        return False
    dp = [True] + [False] * len(b)
    for i in range(len(a) + 1):
        for j in range(len(b) + 1):
            if i + j == 0:
                continue
            ch = target[i + j - 1]      # the target position is i + j - 1
            above = i > 0 and dp[j] and a[i - 1] == ch
            left = j > 0 and dp[j - 1] and b[j - 1] == ch
            dp[j] = left or above
    return dp[-1]


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(weaves("aa", "ab", "abaa"))
wrong = greedy_wrong = 0
for _ in range(300):
    a = "".join("ab"[rnd(2)] for _ in range(rnd(5)))
    b = "".join("ab"[rnd(2)] for _ in range(rnd(5)))
    if rnd(2):
        ia = ib = 0
        target = ""
        while ia < len(a) or ib < len(b):
            if ib >= len(b) or (ia < len(a) and rnd(2)):
                target += a[ia]
                ia += 1
            else:
                target += b[ib]
                ib += 1
    else:
        target = "".join("ab"[rnd(2)] for _ in range(len(a) + len(b)))
    answer = weaves_slow(a, b, target)
    wrong += weaves(a, b, target) != answer
    greedy_wrong += greedy_first_head(a, b, target) != answer
print("300 random cases: wrong on", wrong)
print("always taking the head of a is wrong on", greedy_wrong, "of them")
m = n = 2000
print(m, "and", n, "letters:", (m + 1) * (n + 1), "cells, one row saved")
```

```text
True
300 random cases: wrong on 0
always taking the head of a is wrong on 16 of them
2000 and 2000 letters: 4004001 cells, one row saved
```

<!-- slide -->

```javascript
function weavesSlow(a, b, target) {
  // the reference: branch on both heads
  if (!target) return !a && !b;
  if (a && a[0] === target[0] &&
      weavesSlow(a.slice(1), b, target.slice(1))) return true;
  return b.length > 0 && b[0] === target[0] &&
    weavesSlow(a, b.slice(1), target.slice(1));
}

function greedyFirstHead(a, b, target) {
  // the tempting rule: always take the head of a when it matches
  let i = 0, j = 0;
  for (const ch of target) {
    if (i < a.length && a[i] === ch) i++;
    else if (j < b.length && b[j] === ch) j++;
    else return false;
  }
  return i === a.length && j === b.length;
}

function weaves(a, b, target) {
  if (a.length + b.length !== target.length) return false;
  const dp = Array(b.length + 1).fill(false);
  dp[0] = true;
  for (let i = 0; i <= a.length; i++) {
    for (let j = 0; j <= b.length; j++) {
      if (i + j === 0) continue;
      const ch = target[i + j - 1];     // the target position is i + j - 1
      dp[j] = (i > 0 && dp[j] && a[i - 1] === ch) ||
        (j > 0 && dp[j - 1] && b[j - 1] === ch);
    }
  }
  return dp[b.length];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

const word = (len) => {
  let s = "";
  for (let k = 0; k < len; k++) s += "ab"[rnd(2)];
  return s;
};
console.log(weaves("aa", "ab", "abaa") ? "True" : "False");
let wrong = 0, greedyWrong = 0;
for (let t = 0; t < 300; t++) {
  const a = word(rnd(5)), b = word(rnd(5));
  let target = "";
  if (rnd(2)) {
    let ia = 0, ib = 0;
    while (ia < a.length || ib < b.length) {
      if (ib >= b.length || (ia < a.length && rnd(2))) target += a[ia++];
      else target += b[ib++];
    }
  } else target = word(a.length + b.length);
  const answer = weavesSlow(a, b, target);
  if (weaves(a, b, target) !== answer) wrong++;
  if (greedyFirstHead(a, b, target) !== answer) greedyWrong++;
}
console.log("300 random cases: wrong on", wrong);
console.log("always taking the head of a is wrong on", greedyWrong,
  "of them");
const m = 2000, n = 2000;
console.log(m, "and", n, "letters:", (m + 1) * (n + 1),
  "cells, one row saved");
```

```text
True
300 random cases: wrong on 0
always taking the head of a is wrong on 16 of them
2000 and 2000 letters: 4004001 cells, one row saved
```

````

[Solve Interleaving Strings in the Practice Center](/practice/code/interleaving-strings/)

## Reduce two dimensions to a strict sequence

### By hand

Can envelopes (2,2), (2,3) and (3,4) all nest?

<details><summary>Reveal the reasoning</summary>

No. The first two have equal widths. Either fits inside the third, so the answer is two.

</details>

### Step 1: the slow way

After sorting by width, try every earlier envelope as the predecessor. Comparing both dimensions gives a correct O(n²) baseline.

````carousel

```python
def nest_quadratic(envelopes):
    # sort by width, then ask every earlier envelope: does it fit inside?
    items = sorted(envelopes)
    best = [1] * len(items)
    looks = 0
    for i in range(len(items)):
        for j in range(i):
            looks += 1
            if items[j][0] < items[i][0] and items[j][1] < items[i][1]:
                best[i] = max(best[i], best[j] + 1)
    return max(best, default=0), looks


print(nest_quadratic([[2, 2], [2, 3], [3, 4]]))
x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


for n in (1000, 2000, 4000):
    items = [[rnd(1000000), rnd(1000000)] for _ in range(n)]
    print(n, "envelopes:", nest_quadratic(items)[1], "looks")
n = 100000
print(n, "envelopes would need", n * (n - 1) // 2, "looks")
```

```text
(2, 3)
1000 envelopes: 499500 looks
2000 envelopes: 1999000 looks
4000 envelopes: 7998000 looks
100000 envelopes would need 4999950000 looks
```

<!-- slide -->

```javascript
function nestQuadratic(envelopes) {
  // sort by width, then ask every earlier envelope: does it fit inside?
  const items = [...envelopes].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const best = Array(items.length).fill(1);
  let looks = 0, top = 0;
  for (let i = 0; i < items.length; i++) {
    for (let j = 0; j < i; j++) {
      looks++;
      if (items[j][0] < items[i][0] && items[j][1] < items[i][1])
        best[i] = Math.max(best[i], best[j] + 1);
    }
    top = Math.max(top, best[i]);
  }
  return [top, looks];
}

console.log("(" + nestQuadratic([[2, 2], [2, 3], [3, 4]]).join(", ") + ")");
let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

for (const n of [1000, 2000, 4000]) {
  const items = [];
  for (let k = 0; k < n; k++) items.push([rnd(1000000), rnd(1000000)]);
  console.log(n, "envelopes:", nestQuadratic(items)[1], "looks");
}
const n = 100000;
console.log(n, "envelopes would need", (n * (n - 1)) / 2, "looks");
```

```text
(2, 3)
1000 envelopes: 499500 looks
2000 envelopes: 1999000 looks
4000 envelopes: 7998000 looks
100000 envelopes would need 4999950000 looks
```

````

For 4,000 envelopes that is 7,998,000 looks, and 100,000 would need 4,999,950,000.

### Step 2: break the width ties

Sort by width increasing and by height decreasing within a shared width. Now a strictly increasing height subsequence cannot contain two envelopes from the same width group. Run the tails algorithm on heights. Rotation is not permitted.

| Sorted pair | Heights processed | Tails |
| --- | --- | --- |
| 2 by 3 | 3 | 3 |
| 2 by 2 | 3 2 | 2 |
| 3 by 4 | 3 2 4 | 2 4 |

Sort equal widths by descending height to prevent a strictly increasing height sequence from taking two of them. Maintain the least possible tail for each chain length. O(n log n) time and O(n) space.

### Run the example

````carousel

```python
from bisect import bisect_left


def nest_quadratic(envelopes):
    # the reference: every earlier envelope as the predecessor
    items = sorted(envelopes)
    best = [1] * len(items)
    for i in range(len(items)):
        for j in range(i):
            if items[j][0] < items[i][0] and items[j][1] < items[i][1]:
                best[i] = max(best[i], best[j] + 1)
    return max(best, default=0)


def nest(envelopes, tie_break=True):
    tails = []
    # equal widths: tallest first, so a strict rise cannot take two of them
    order = (lambda e: (e[0], -e[1])) if tie_break else (lambda e: e)
    for w, h in sorted(envelopes, key=order):
        i = bisect_left(tails, h)
        if i == len(tails):
            tails.append(h)
        else:
            tails[i] = h
    return len(tails)


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(nest([[2, 2], [2, 3], [3, 4]]))
wrong = untied = 0
for _ in range(300):
    items = [[1 + rnd(5), 1 + rnd(5)] for _ in range(rnd(9))]
    answer = nest_quadratic(items)
    wrong += nest(items) != answer
    untied += nest(items, tie_break=False) != answer
print("300 random sets: wrong on", wrong)
print("with heights sorted upward on equal widths: wrong on", untied)
n = 100000
items = [[rnd(1000000), rnd(1000000)] for _ in range(n)]
print(n, "envelopes: chain of", nest(items), "after one sort and", n,
      "searches")
```

```text
2
300 random sets: wrong on 0
with heights sorted upward on equal widths: wrong on 88
100000 envelopes: chain of 611 after one sort and 100000 searches
```

<!-- slide -->

```javascript
function nestQuadratic(envelopes) {
  // the reference: every earlier envelope as the predecessor
  const items = [...envelopes].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const best = Array(items.length).fill(1);
  let top = 0;
  for (let i = 0; i < items.length; i++) {
    for (let j = 0; j < i; j++)
      if (items[j][0] < items[i][0] && items[j][1] < items[i][1])
        best[i] = Math.max(best[i], best[j] + 1);
    top = Math.max(top, best[i]);
  }
  return top;
}

function nest(envelopes, tieBreak = true) {
  const tails = [];
  // equal widths: tallest first, so a strict rise cannot take two of them
  const sorted = [...envelopes].sort((a, b) =>
    a[0] - b[0] || (tieBreak ? b[1] - a[1] : a[1] - b[1]));
  for (const [, h] of sorted) {
    let lo = 0, hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tails[mid] < h) lo = mid + 1;
      else hi = mid;
    }
    tails[lo] = h;
  }
  return tails.length;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(nest([[2, 2], [2, 3], [3, 4]]));
let wrong = 0, untied = 0;
for (let t = 0; t < 300; t++) {
  const items = [];
  const size = rnd(9);
  for (let k = 0; k < size; k++) items.push([1 + rnd(5), 1 + rnd(5)]);
  const answer = nestQuadratic(items);
  if (nest(items) !== answer) wrong++;
  if (nest(items, false) !== answer) untied++;
}
console.log("300 random sets: wrong on", wrong);
console.log("with heights sorted upward on equal widths: wrong on", untied);
const n = 100000;
const items = [];
for (let k = 0; k < n; k++) items.push([rnd(1000000), rnd(1000000)]);
console.log(n, "envelopes: chain of", nest(items), "after one sort and", n,
  "searches");
```

```text
2
300 random sets: wrong on 0
with heights sorted upward on equal widths: wrong on 88
100000 envelopes: chain of 611 after one sort and 100000 searches
```

````

[Solve Russian Doll Envelopes in the Practice Center](/practice/code/russian-doll-envelopes/)

## Tricks and traps

| Task | Technique | Watch for |
|---|---|---|
| Price the last matrix product | Choose the last split | Minimizing only the first product |
| Cut only between palindrome blocks | Close a palindrome suffix | Counting blocks instead of cuts |
| Count noncrossing chord pairings | Choose the first partner | Multiplying alternatives instead of adding |
| Identify when a problem needs two prefixes | Advance either source | Greedily taking the first matching head |
| Reduce two dimensions to a strict sequence | Break width ties | Sorting tied heights upward |

## Cheat sheet

| Task | State | Move | Cost |
|---|---|---|---|
| Price the last matrix product | an interval of matrices | try every last split k | O(n³) |
| Cut only between palindrome blocks | a prefix of the text | close a palindrome suffix, one new cut | O(n²) |
| Count noncrossing chord pairings | the number of chords | fix the first partner, multiply two sides | O(n²) |
| Identify when a problem needs two prefixes | letters taken from each source | the target position is i + j | O(mn) |
| Reduce two dimensions to a strict sequence | the tails of the heights | sort widths up, equal widths heights down | O(n log n) |

## Practice

**1.** What is the chain cost of a single matrix?

<details><summary>Check your answer</summary>

0. There is no product to evaluate.

</details>

**2.** Why is the ordinary matrix-chain algorithm cubic?

<details><summary>Check your answer</summary>

Quadratic intervals and linear splits. Each endpoint pair can have many internal split positions.

</details>

**3.** How many noncrossing pairings for four labeled points?

<details><summary>Check your answer</summary>

2. One of the three possible pairings crosses.

</details>

**4.** Does ab and cd interleave to adbc?

<details><summary>Check your answer</summary>

No. The d occurs before c, reversing their required order.

</details>

## Project · Replay a multiplication plan

Build a parenthesization planner. Return the cost, expression and output dimensions for each internal multiplication. Replay the expression to verify the total. Compare against all parenthesizations for chains of at most six matrices. Add a deterministic tie rule for equal dimensions.

## Interview questions

> [!interview] Why can the cheapest subchain be reused in every parent?
> Its outside dimensions depend only on its endpoints. Replacing its evaluation order changes the internal cost without changing any later multiplication shape. The proof assumes ordinary scalar multiplication costs.

> [!interview] Why is a longest palindromic subsequence insufficient?
> A partition cannot skip letters. For abca, a subsequence such as aba uses a gap, while no contiguous block longer than one is a palindrome. Three cuts are necessary.

> [!interview] Why does multiplying the two counts avoid double counting?
> Fixing the first chord uniquely determines its two regions. Each valid drawing restricts to one drawing in each region. Conversely any such pair can be joined safely to the fixed chord. Different partners give disjoint families.

> [!interview] Why is a third target index unnecessary?
> Every legal move consumes exactly one character from one source and one from the target. The sum i+j is invariant. A separate target coordinate would store many impossible combinations.

> [!interview] Can the tails array itself be printed as a valid envelope chain?
> No. Each entry may have been replaced at a different point in the scan. Save original indices and predecessor links when replacing tails. Reconstruct from the longest tail after the scan.

## Quiz

1. How many dimension entries describe five compatible matrices?
2. Which intervals are solved first?
3. How many cuts split aab into palindromes at minimum?
4. Which requirement distinguishes palindrome blocks from subsequences?
5. Why multiply counts on two sides of a fixed chord?
6. How should equal envelope widths be ordered before height LIS?

<details><summary>Check your answers</summary>

1. 6. Adjacent matrices share one dimension.
2. Shortest. Every split uses shorter chains.
3. 1. Separate aa from b.
4. Contiguous coverage. Every input letter must belong to one block.
5. Choices are independent. Every valid drawing on one side combines with every drawing on the other.
6. Descending height. A strict increasing run cannot then take two envelopes with equal width.

</details>

[Take the full 16-question quiz with explanations](/practice/quiz/dynamic-programming-6/)

## Glossary

- **Interval table** — A table over consecutive ranges, filled from short ranges to long ones.
- **Split point** — The boundary between two consecutive subchains.
- **Partition** — Consecutive nonempty blocks covering every character exactly once.
- **Catalan recurrence** — A sum over products of independent left and right structures.
- **Interleaving** — A merge that preserves the order within each source.
- **Tie order** — How equal values in the first sort key are ordered.

## Practice problems for this lecture

Compare the interval tasks with the two-prefix merge and the envelope sort. Before writing a loop, say what each of the two indices represents.

| Problem | What to work out | Level | |
|---|---|---|---|
| Longest Palindromic Subsequence | Wrap matching ends | Medium | [Solve it now](/practice/code/longest-palindromic-subsequence/) |
| Matrix Chain Multiplication | Choose the last split | Medium | [Solve it now](/practice/code/matrix-chain-multiplication/) |
| Russian Doll Envelopes | Break width ties | Medium | [Solve it now](/practice/code/russian-doll-envelopes/) |
| Interleaving Strings | Advance either source | Medium | [Solve it now](/practice/code/interleaving-strings/) |
| Palindrome Partitioning II | Close a palindrome suffix | Medium | [Solve it now](/practice/code/palindrome-partitioning-ii/) |

## Go deeper on the site

- [Lecture 78 on the problem map](/practice/problem-map/#lecture-78)
- [Advanced DSA 4](../README.md)
- [Dynamic Programming 5](../05-dynamic-programming-5/README.md)

## Further reading & sources

- [Wikipedia · Matrix chain multiplication](https://en.wikipedia.org/wiki/Matrix_chain_multiplication): the dynamic programming algorithm, and why the number of parenthesizations is a Catalan number
- [Wikipedia · Catalan number](https://en.wikipedia.org/wiki/Catalan_number): the sequence behind the chord pairings and the parenthesizations, with the other things it counts

## Next

Previous: [Dynamic Programming 5](../05-dynamic-programming-5/README.md) · Next: [Graphs 1](../07-graphs-1/README.md) · Track overview: [Track: Advanced DSA 4](../README.md)
