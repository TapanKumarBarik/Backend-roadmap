# Dynamic Programming 1

<!-- hero: recursion -->
**Track 07: Advanced DSA 4 · Lecture 73 of 182 · Day 76** · Prerequisites: [Recursion 3](../../03-problem-solving-foundations-2/08-recursion-3/README.md) (lecture 24): a recursion tree and the calls it repeats; [Backtracking 1](../../06-advanced-dsa-3/12-backtracking-1/README.md) (lecture 71): choose, explore, undo

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/07-advanced-dsa-4/01-dynamic-programming-1.pdf) (9 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **One table entry answers one question:** "how many ways to reach step i?" Asked directly, step 25 takes **242,785 calls** and step 50 would take **40,730,022,147**. With one answer per step it takes **100,000 additions** for step 100,000.
> 2. **Memoization computes on demand, tabulation follows a dependency order:** F(50) takes **99 calls** with a cache, where the direct definition makes 40,730,022,147. The pair version needs two saved numbers.
> 3. **Count the empty path once:** "11106" has **2** readings, "206" has **1** and "30" has **0**. Twenty-five ones have **121,393** readings, found in 25 steps instead of **317,810** calls.
> 4. **Minimize only over legal remainders:** 12 needs **3** squares (4 + 4 + 4), and largest-first is wrong for **29 of the numbers 1 to 100**. The table needs **21,032,170** lookups for 100,000.
> 5. **Compress the table once you know the last use of each entry:** the two-row board with 15 columns has **1,073,741,824** sets of cells, and needs 15 steps with two saved values. Every table here was checked against the slow way: **0 wrong**.

## Roadmap

A stairwell has five steps. You can move up one or two at a time. After taking 1 then 2 you are in exactly the same place as after 2 then 1. Those are two different histories, but they face the same remaining climb. How many times should a program solve the last two steps?

After this lecture you will be able to:

- name a state precisely (one table entry answers one question) and say why the direct recursion repeats it
- write the same answer top down with a cache and bottom up in a dependency order, and say when each is better
- replace a greedy guess by a minimum over the legal last pieces, and say why the greedy guess fails at 12
- count the readings of a digit string with the empty prefix as the base case
- shrink a table to the two values that are still needed

> [!key] Dynamic programming gives each smaller question a precise name, solves it once and reuses the answer. Count different histories separately even when they share a future.

## Count climbs by the last jump

### By hand

Write all routes to step four before running anything. Do 1,2,1 and 2,1,1 describe different climbs?

<details><summary>Reveal the reasoning</summary>

Yes. The five routes are 1111, 112, 121, 211 and 22. Three arrive from step three and two from step two.

</details>

### Step 1: the slow way

A recursive call for four asks for three and two. The call for three asks for two again. This overlap grows into an exponential call tree although only five different landing numbers exist.

````carousel

```python
calls = 0


def stairs_slow(n):
    # the direct definition: the last jump was 1 or 2
    global calls
    calls += 1
    if n <= 1:
        return 1
    return stairs_slow(n - 1) + stairs_slow(n - 2)


for n in (5, 10, 20, 25):
    calls = 0
    ways = stairs_slow(n)
    print("step", n, ":", ways, "ways,", calls, "calls")
# calls(n) = 1 + calls(n-1) + calls(n-2), counted without making the calls
seen = [1, 1]
for n in range(2, 51):
    seen.append(1 + seen[-1] + seen[-2])
print("step 50 would make", seen[50], "calls")
```

```text
step 5 : 8 ways, 15 calls
step 10 : 89 ways, 177 calls
step 20 : 10946 ways, 21891 calls
step 25 : 121393 ways, 242785 calls
step 50 would make 40730022147 calls
```

<!-- slide -->

```javascript
let calls = 0;

function stairsSlow(n) {
  // the direct definition: the last jump was 1 or 2
  calls++;
  if (n <= 1) return 1;
  return stairsSlow(n - 1) + stairsSlow(n - 2);
}

for (const n of [5, 10, 20, 25]) {
  calls = 0;
  const ways = stairsSlow(n);
  console.log("step", n, ":", ways, "ways,", calls, "calls");
}
// calls(n) = 1 + calls(n-1) + calls(n-2), counted without making the calls
const seen = [1, 1];
for (let n = 2; n <= 50; n++) seen.push(1 + seen[n - 1] + seen[n - 2]);
console.log("step 50 would make", seen[50], "calls");
```

```text
step 5 : 8 ways, 15 calls
step 10 : 89 ways, 177 calls
step 20 : 10946 ways, 21891 calls
step 25 : 121393 ways, 242785 calls
step 50 would make 40730022147 calls
```

````

Step 25 already takes 242,785 calls, and step 50 would take 40,730,022,147, although only 51 different landings exist.

### Step 2: count by the final jump

Define S(i) as the number of ways to reach i. The final move must come from i−1 or i−2. These cases cannot overlap because they use different last jumps. Start S(0) at one for the empty climb and S(1) at one. Add the two counts to fill each later position.

![Landing 0 1 2 3 4 5. Routes 1 1 2 3 5 8.](images/stairs.svg)

*The three routes to step 3 and five to step 4 feed step 5.*

| Step | From one back | From two back | Ways |
| --- | --- | --- | --- |
| 0 | base | — | 1 |
| 1 | 1 | — | 1 |
| 2 | 1 | 1 | 2 |
| 3 | 2 | 1 | 3 |
| 4 | 3 | 2 | 5 |
| 5 | 5 | 3 | 8 |

Every positive climb ends in exactly one of the two jump lengths. Stripping that last jump leaves a smaller climb. Both S(0) and S(1) are one. Use O(n) additions and two live counts.

Close step 3. Before advancing, predict which later steps can still be reached and how many ways remain.

<!-- play: dp-stairs -->

### Run the example

````carousel

```python
def stairs_slow(n):
    # the reference: the direct definition
    return 1 if n <= 1 else stairs_slow(n - 1) + stairs_slow(n - 2)


def stairs(n):
    # a holds the ways to reach step i, b the ways to reach step i + 1
    a, b = 1, 1
    for _ in range(n):
        a, b = b, a + b
    return a


print(stairs(5))
wrong = sum(stairs(n) != stairs_slow(n) for n in range(21))
print("steps 0 to 20: wrong on", wrong)
n = 100000
big = stairs(n)
print("step", n, ":", big.bit_length(), "bits, last digits", big % 10 ** 6,
      "after", n, "additions")
```

```text
8
steps 0 to 20: wrong on 0
step 100000 : 69424 bits, last digits 537501 after 100000 additions
```

<!-- slide -->

```javascript
function stairsSlow(n) {
  // the reference: the direct definition
  return n <= 1 ? 1 : stairsSlow(n - 1) + stairsSlow(n - 2);
}

function stairs(n) {
  // a holds the ways to reach step i, b the ways to reach step i + 1
  let a = 1n, b = 1n;
  for (let i = 0; i < n; i++) [a, b] = [b, a + b];
  return a;
}

console.log(String(stairs(5)));
let wrong = 0;
for (let n = 0; n <= 20; n++)
  if (stairs(n) !== BigInt(stairsSlow(n))) wrong++;
console.log("steps 0 to 20: wrong on", wrong);
const n = 100000;
const big = stairs(n);
console.log("step", n, ":", big.toString(2).length, "bits, last digits",
  String(big % 1000000n), "after", n, "additions");
```

```text
8
steps 0 to 20: wrong on 0
step 100000 : 69424 bits, last digits 537501 after 100000 additions
```

````

[Solve Stairs in the Practice Center](/practice/code/stairs/)

## Choose memoization or tabulation

### By hand

A request for F(6) asks for F(5) and F(4). How often should F(4) actually be computed?

<details><summary>Reveal the reasoning</summary>

Once. A cache hit may happen many times. Only the first miss needs to expand both children.

</details>

### Step 1: the slow way

The direct recursive definition recomputes earlier values. Drawing the calls for F(6) gives 25 calls when both base cases count as calls. Only seven distinct arguments appear.

````carousel

```python
from collections import Counter

args = Counter()


def fib_slow(n):
    # the direct definition
    args[n] += 1
    if n < 2:
        return n
    return fib_slow(n - 1) + fib_slow(n - 2)


value = fib_slow(6)
print("F(6) =", value, ":", sum(args.values()), "calls,", len(args),
      "different arguments")
print("how often each argument was asked:", dict(sorted(args.items())))
for n in (20, 25):
    args.clear()
    fib_slow(n)
    print("F(" + str(n) + "):", sum(args.values()), "calls,", len(args),
          "different arguments")
```

```text
F(6) = 8 : 25 calls, 7 different arguments
how often each argument was asked: {0: 5, 1: 8, 2: 5, 3: 3, 4: 2, 5: 1, 6: 1}
F(20): 21891 calls, 21 different arguments
F(25): 242785 calls, 26 different arguments
```

<!-- slide -->

```javascript
const args = new Map();

function fibSlow(n) {
  // the direct definition
  args.set(n, (args.get(n) ?? 0) + 1);
  if (n < 2) return n;
  return fibSlow(n - 1) + fibSlow(n - 2);
}

const value = fibSlow(6);
let total = 0;
for (const v of args.values()) total += v;
console.log("F(6) =", value, ":", total, "calls,", args.size,
  "different arguments");
const asked = [...args.entries()].sort((p, q) => p[0] - q[0]);
console.log("how often each argument was asked:",
  "{" + asked.map(([k, v]) => k + ": " + v).join(", ") + "}");
for (const n of [20, 25]) {
  args.clear();
  fibSlow(n);
  let t = 0;
  for (const v of args.values()) t += v;
  console.log("F(" + n + "):", t, "calls,", args.size,
    "different arguments");
}
```

```text
F(6) = 8 : 25 calls, 7 different arguments
how often each argument was asked: {0: 5, 1: 8, 2: 5, 3: 3, 4: 2, 5: 1, 6: 1}
F(20): 21891 calls, 21 different arguments
F(25): 242785 calls, 26 different arguments
```

````

The same few arguments are asked again and again: F(1) is asked 8 times for F(6).

### Step 2: advance a pair

Top-down memoization checks the cache before recursing. Bottom-up tabulation starts at F(0)=0 and F(1)=1 and visits increasing indices. A rolling pair is enough if only the final value matters. Compare its starting pair with the staircase pair.

| Index | Fibonacci | Stairs |
| --- | --- | --- |
| 0 | 0 | 1 |
| 1 | 1 | 1 |
| 2 | 1 | 2 |
| 3 | 2 | 3 |
| 4 | 3 | 5 |
| 5 | 5 | 8 |
| 6 | 8 | 13 |

Before iteration i the pair holds F(i) and F(i+1). Replacing it by the second value and the sum advances the invariant once. O(n) additions and two live integers. Exact values grow in bit length.

### Top down with a cache

Each missing index creates at most one new entry. For larger inputs, recursion depth can become the limit. Compare the call stack here with the rolling pair below.

````carousel

```python
calls = 0


def fib(n):
    memo = {0: 0, 1: 1}

    def solve(i):
        global calls
        calls += 1
        # a missing index is computed once and saved
        if i not in memo:
            memo[i] = solve(i - 1) + solve(i - 2)
        return memo[i]

    return solve(n)


print(fib(6))
for n in (20, 25, 50):
    calls = 0
    fib(n)
    print("F(" + str(n) + "):", calls, "calls with the cache")
```

```text
8
F(20): 39 calls with the cache
F(25): 49 calls with the cache
F(50): 99 calls with the cache
```

<!-- slide -->

```javascript
let calls = 0;

function fib(n) {
  const memo = new Map([[0, 0n], [1, 1n]]);
  function solve(i) {
    calls++;
    // a missing index is computed once and saved
    if (!memo.has(i)) memo.set(i, solve(i - 1) + solve(i - 2));
    return memo.get(i);
  }
  return solve(n);
}

console.log(String(fib(6)));
for (const n of [20, 25, 50]) {
  calls = 0;
  fib(n);
  console.log("F(" + n + "):", calls, "calls with the cache");
}
```

```text
8
F(20): 39 calls with the cache
F(25): 49 calls with the cache
F(50): 99 calls with the cache
```

````

### Bottom up with two values

````carousel

```python
def fib_slow(n):
    # the reference: the direct definition
    return n if n < 2 else fib_slow(n - 1) + fib_slow(n - 2)


def fib(n):
    # before step i the pair holds F(i) and F(i + 1)
    a, b = 0, 1
    for _ in range(n):
        a, b = b, a + b
    return a


print(fib(6))
wrong = sum(fib(n) != fib_slow(n) for n in range(23))
print("F(0) to F(22): wrong on", wrong)
n = 100000
big = fib(n)
print("F(" + str(n) + "):", big.bit_length(), "bits after", n, "additions")
```

```text
8
F(0) to F(22): wrong on 0
F(100000): 69424 bits after 100000 additions
```

<!-- slide -->

```javascript
function fibSlow(n) {
  // the reference: the direct definition
  return n < 2 ? n : fibSlow(n - 1) + fibSlow(n - 2);
}

function fib(n) {
  // before step i the pair holds F(i) and F(i + 1)
  let a = 0n, b = 1n;
  for (let i = 0; i < n; i++) [a, b] = [b, a + b];
  return a;
}

console.log(String(fib(6)));
let wrong = 0;
for (let n = 0; n < 23; n++) if (fib(n) !== BigInt(fibSlow(n))) wrong++;
console.log("F(0) to F(22): wrong on", wrong);
const n = 100000;
const big = fib(n);
console.log("F(" + n + "):", big.toString(2).length, "bits after", n,
  "additions");
```

```text
8
F(0) to F(22): wrong on 0
F(100000): 69424 bits after 100000 additions
```

````

[Solve Fibonacci Number in the Practice Center](/practice/code/fibonacci-number/)

## Replace a greedy guess with a minimum

### By hand

For 12, taking 9 leaves three ones. Can you do better?

<details><summary>Reveal the reasoning</summary>

Three copies of 4 suffice. No pair of squares from 1, 4 and 9 sums to 12. The optimum is three.

</details>

### Step 1: the slow way

Trying every sequence of squares explores the same remainders repeatedly. Always choosing the largest square is faster but already loses at 12.

````carousel

```python
from math import isqrt


def squares_slow(s):
    # try every sequence of squares: each call removes one square
    global calls
    calls += 1
    if s == 0:
        return 0
    return 1 + min(squares_slow(s - k * k) for k in range(1, isqrt(s) + 1))


calls = 0
print(squares_slow(12), "squares for 12 after", calls, "calls")
for n in (20, 30, 40):
    calls = 0
    squares_slow(n)
    print("n =", n, ":", calls, "calls")
```

```text
3 squares for 12 after 104 calls
n = 20 : 1701 calls
n = 30 : 55778 calls
n = 40 : 1829911 calls
```

<!-- slide -->

```javascript
let calls = 0;

function squaresSlow(s) {
  // try every sequence of squares: each call removes one square
  calls++;
  if (s === 0) return 0;
  let best = Infinity;
  for (let k = 1; k * k <= s; k++)
    best = Math.min(best, 1 + squaresSlow(s - k * k));
  return best;
}

console.log(squaresSlow(12), "squares for 12 after", calls, "calls");
for (const n of [20, 30, 40]) {
  calls = 0;
  squaresSlow(n);
  console.log("n =", n, ":", calls, "calls");
}
```

```text
3 squares for 12 after 104 calls
n = 20 : 1701 calls
n = 30 : 55778 calls
n = 40 : 1829911 calls
```

````

The calls multiply: 1,829,911 calls for n = 40.

### Step 2: minimize across squares

Let best[s] be the minimum number of squares that add to s. Try every legal final square q and take the smallest of 1 + best[s−q]. If a chosen remainder used too many pieces, replacing it by a cheaper solution would improve the whole answer. This is the optimal-substructure argument.

| Last square | Remainder | Best remainder | Total |
| --- | --- | --- | --- |
| 1 | 11 | 3 | 4 |
| 4 | 8 | 2 | 3 |
| 9 | 3 | 3 | 4 |

Each candidate removes one square and leaves an optimally solved remainder. Ones always give a feasible upper bound. O(n√n) time, O(n) space.

### Run the example

````carousel

```python
from math import isqrt


def squares_slow(s):
    # the reference: every sequence of squares
    if s == 0:
        return 0
    return 1 + min(squares_slow(s - k * k) for k in range(1, isqrt(s) + 1))


def largest_first(s):
    # the tempting rule: always take the largest square that fits
    count = 0
    while s:
        s -= isqrt(s) ** 2
        count += 1
    return count


def fewest_squares(n):
    dp = [0]
    for s in range(1, n + 1):
        # try every square as the last piece, keep the best remainder
        dp.append(1 + min(dp[s - k * k] for k in range(1, isqrt(s) + 1)))
    return dp[n]


print(fewest_squares(12))
wrong = sum(fewest_squares(n) != squares_slow(n) for n in range(31))
print("n = 0 to 30: wrong on", wrong)
bad = [n for n in range(1, 101) if largest_first(n) != fewest_squares(n)]
print("largest first is wrong for", len(bad), "of 1 to 100, first at",
      bad[0])
n = 100000
steps = sum(isqrt(s) for s in range(1, n + 1))
print("n =", n, ":", steps, "table lookups")
```

```text
3
n = 0 to 30: wrong on 0
largest first is wrong for 29 of 1 to 100, first at 12
n = 100000 : 21032170 table lookups
```

<!-- slide -->

```javascript
function squaresSlow(s) {
  // the reference: every sequence of squares
  if (s === 0) return 0;
  let best = Infinity;
  for (let k = 1; k * k <= s; k++)
    best = Math.min(best, 1 + squaresSlow(s - k * k));
  return best;
}

function largestFirst(s) {
  // the tempting rule: always take the largest square that fits
  let count = 0;
  while (s) {
    const k = Math.floor(Math.sqrt(s));
    s -= k * k;
    count++;
  }
  return count;
}

function fewestSquares(n) {
  const dp = [0];
  for (let s = 1; s <= n; s++) {
    dp[s] = s;
    // try every square as the last piece, keep the best remainder
    for (let k = 1; k * k <= s; k++)
      dp[s] = Math.min(dp[s], 1 + dp[s - k * k]);
  }
  return dp[n];
}

console.log(fewestSquares(12));
let wrong = 0;
for (let n = 0; n <= 30; n++)
  if (fewestSquares(n) !== squaresSlow(n)) wrong++;
console.log("n = 0 to 30: wrong on", wrong);
const bad = [];
for (let n = 1; n <= 100; n++)
  if (largestFirst(n) !== fewestSquares(n)) bad.push(n);
console.log("largest first is wrong for", bad.length,
  "of 1 to 100, first at", bad[0]);
const n = 100000;
let steps = 0;
for (let s = 1; s <= n; s++) steps += Math.floor(Math.sqrt(s));
console.log("n =", n, ":", steps, "table lookups");
```

```text
3
n = 0 to 30: wrong on 0
largest first is wrong for 29 of 1 to 100, first at 12
n = 100000 : 21032170 table lookups
```

````

[Solve Minimum Number of Squares in the Practice Center](/practice/code/minimum-number-of-squares/)

## Read a message with ambiguous boundaries

### By hand

A text message contains 226. How many ways can it be read? What breaks in 206?

<details><summary>Reveal the reasoning</summary>

226 permits 2·2·6, 22·6 and 2·26. In 206 only 20·6 works because neither 0 nor 06 is a code.

</details>

### Step 1: the slow way

Splitting at every possible gap generates a large collection of invalid strings. In particular an isolated zero makes a branch fail immediately.

````carousel

```python
calls = 0


def decodings_slow(text):
    # try every way to cut the text into codes 1..26
    global calls
    calls += 1
    if not text:
        return 1
    ways = 0
    if text[0] != "0":
        ways += decodings_slow(text[1:])
        if len(text) > 1 and 10 <= int(text[:2]) <= 26:
            ways += decodings_slow(text[2:])
    return ways


print(decodings_slow("11106"), "readings of 11106 after", calls, "calls")
for n in (10, 20, 25):
    calls = 0
    ways = decodings_slow("1" * n)
    print(n, "ones:", ways, "readings,", calls, "calls")
```

```text
2 readings of 11106 after 11 calls
10 ones: 89 readings, 232 calls
20 ones: 10946 readings, 28656 calls
25 ones: 121393 readings, 317810 calls
```

<!-- slide -->

```javascript
let calls = 0;

function decodingsSlow(text) {
  // try every way to cut the text into codes 1..26
  calls++;
  if (!text) return 1;
  let ways = 0;
  if (text[0] !== "0") {
    ways += decodingsSlow(text.slice(1));
    const pair = Number(text.slice(0, 2));
    if (text.length > 1 && pair >= 10 && pair <= 26)
      ways += decodingsSlow(text.slice(2));
  }
  return ways;
}

console.log(decodingsSlow("11106"), "readings of 11106 after", calls,
  "calls");
for (const n of [10, 20, 25]) {
  calls = 0;
  const ways = decodingsSlow("1".repeat(n));
  console.log(n, "ones:", ways, "readings,", calls, "calls");
}
```

```text
2 readings of 11106 after 11 calls
10 ones: 89 readings, 232 calls
20 ones: 10946 readings, 28656 calls
25 ones: 121393 readings, 317810 calls
```

````

For 25 ones the count is 121,393 readings and 317,810 calls. The same suffix is counted again from every route that reaches it.

### Step 2: validate a suffix

Count decodings of the first i characters. Add the previous count only for a nonzero final digit. Add the count two places back only if the final pair lies from 10 through 26. Keep the input as text so leading zeroes cannot vanish.

![Prefix ∅ 1 11 111 1110 11106. Ways 1 1 2 3 2 2.](images/ways-to-decode.svg)

*A trailing zero forces the pair 10. Three readings shrink to two.*

| Prefix | One digit | Two digits | Ways |
| --- | --- | --- | --- |
| empty | base | — | 1 |
| 2 | 1 | — | 1 |
| 22 | 1 | 1 | 2 |
| 226 | 2 | 1 | 3 |

A final nonzero digit extends every valid shorter prefix. A legal final pair extends the prefix two places back. Those groups cannot overlap. The empty prefix contributes one. O(n) time and O(1) space.

### Run the example

````carousel

```python
def decodings_slow(text):
    # the reference: every way to cut the text into codes 1..26
    if not text:
        return 1
    ways = 0
    if text[0] != "0":
        ways += decodings_slow(text[1:])
        if len(text) > 1 and 10 <= int(text[:2]) <= 26:
            ways += decodings_slow(text[2:])
    return ways


def decodings(text):
    # prev: readings of the text so far; older: one place earlier
    older, prev = 0, 1
    for i, ch in enumerate(text):
        # a nonzero last digit reads alone
        current = prev if ch != "0" else 0
        # a last pair from 10 to 26 reads together
        if i and "10" <= text[i - 1:i + 1] <= "26":
            current += older
        older, prev = prev, current % 1_000_000_007
    return prev


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(decodings("11106"), decodings("206"), decodings("30"))
wrong = 0
for _ in range(300):
    text = "".join(str(rnd(4) if rnd(2) else 1 + rnd(9))
                   for _ in range(1 + rnd(12)))
    wrong += decodings(text) != decodings_slow(text)
print("300 random digit strings: wrong on", wrong)
n = 100000
print(n, "digits:", n, "steps and 2 saved values")
```

```text
2 1 0
300 random digit strings: wrong on 0
100000 digits: 100000 steps and 2 saved values
```

<!-- slide -->

```javascript
function decodingsSlow(text) {
  // the reference: every way to cut the text into codes 1..26
  if (!text) return 1;
  let ways = 0;
  if (text[0] !== "0") {
    ways += decodingsSlow(text.slice(1));
    const pair = Number(text.slice(0, 2));
    if (text.length > 1 && pair >= 10 && pair <= 26)
      ways += decodingsSlow(text.slice(2));
  }
  return ways;
}

function decodings(text) {
  // prev: readings of the text so far; older: one place earlier
  let older = 0, prev = 1;
  for (let i = 0; i < text.length; i++) {
    // a nonzero last digit reads alone
    let next = text[i] === "0" ? 0 : prev;
    // a last pair from 10 to 26 reads together
    const pair = Number(text.slice(i - 1, i + 1));
    if (i && pair >= 10 && pair <= 26) next += older;
    [older, prev] = [prev, next % 1000000007];
  }
  return prev;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(decodings("11106"), decodings("206"), decodings("30"));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  let text = "";
  const len = 1 + rnd(12);
  for (let k = 0; k < len; k++) text += rnd(2) ? rnd(4) : 1 + rnd(9);
  if (decodings(text) !== decodingsSlow(text)) wrong++;
}
console.log("300 random digit strings: wrong on", wrong);
const n = 100000;
console.log(n, "digits:", n, "steps and 2 saved values");
```

```text
2 1 0
300 random digit strings: wrong on 0
100000 digits: 100000 steps and 2 saved values
```

````

[Solve Ways to Decode in the Practice Center](/practice/code/ways-to-decode/)

## Compress a two-row choice

### By hand

In a two-row board with top row 8,9,8 and bottom row 0,0,0, should you take 9?

<details><summary>Reveal the reasoning</summary>

No. Taking the outside eights gives 16. The middle choice would block both neighbors.

</details>

### Step 1: the slow way

An exhaustive search tries each cell and checks all adjacent pairs. That ignores a useful fact about this two-row board.

````carousel

```python
from itertools import combinations


def best_columns_slow(grid):
    # try every set of cells, keep those with no two cells in the same
    # or in neighbouring columns
    cells = [(r, c) for r in range(2) for c in range(len(grid[0]))]
    best, tried = 0, 0
    for size in range(len(cells) + 1):
        for picked in combinations(cells, size):
            tried += 1
            pairs = combinations(picked, 2)
            if all(abs(a[1] - b[1]) > 1 for a, b in pairs):
                best = max(best, sum(grid[r][c] for r, c in picked))
    return best, tried


print(best_columns_slow([[8, 9, 8], [0, 0, 0]]))
for n in (3, 6, 10, 15):
    print(n, "columns:", 2 ** (2 * n), "sets of cells")
```

```text
(16, 64)
3 columns: 64 sets of cells
6 columns: 4096 sets of cells
10 columns: 1048576 sets of cells
15 columns: 1073741824 sets of cells
```

<!-- slide -->

```javascript
function bestColumnsSlow(grid) {
  // try every set of cells, keep those with no two cells in the same
  // or in neighbouring columns
  const n = grid[0].length;
  let best = 0, tried = 0;
  for (let mask = 0; mask < 2 ** (2 * n); mask++) {
    tried++;
    const picked = [];
    for (let k = 0; k < 2 * n; k++)
      if ((mask >> k) & 1) picked.push([Math.floor(k / n), k % n]);
    let ok = true, sum = 0;
    for (let i = 0; i < picked.length; i++) {
      sum += grid[picked[i][0]][picked[i][1]];
      for (let j = i + 1; j < picked.length; j++)
        if (Math.abs(picked[i][1] - picked[j][1]) <= 1) ok = false;
    }
    if (ok) best = Math.max(best, sum);
  }
  return [best, tried];
}

const [best, tried] = bestColumnsSlow([[8, 9, 8], [0, 0, 0]]);
console.log("(" + best + ", " + tried + ")");
for (const n of [3, 6, 10, 15])
  console.log(n, "columns:", 2 ** (2 * n), "sets of cells");
```

```text
(16, 64)
3 columns: 64 sets of cells
6 columns: 4096 sets of cells
10 columns: 1048576 sets of cells
15 columns: 1073741824 sets of cells
```

````

The cost doubles with every cell: 15 columns already mean 1,073,741,824 sets of cells.

### Step 2: skip or take a column

Vertical conflicts allow at most one pick per column. Horizontal and diagonal conflicts then block the entire next column. Replace a column by its larger value. Either skip it or take it and add the best result from two columns back. Start at zero because an empty selection is allowed.

![Best cell 8 9 8. Best sum 8 9 16.](images/max-sum-without-adjacent-elements.svg)

*Columns zero and two can both be selected.*

| Column | Best cell | Skip | Take | Best |
| --- | --- | --- | --- | --- |
| 0 | 8 | 0 | 8 | 8 |
| 1 | 9 | 8 | 9 | 9 |
| 2 | 8 | 9 | 16 | 16 |

A chosen cell blocks its entire column and both neighboring columns. Either skip the column or take its better value plus the optimum two columns back. O(n) time and O(1) space.

### Run the example

````carousel

```python
from itertools import combinations


def best_columns_slow(grid):
    # the reference: every set of cells with no two in neighbouring columns
    cells = [(r, c) for r in range(2) for c in range(len(grid[0]))]
    best = 0
    for size in range(len(cells) + 1):
        for picked in combinations(cells, size):
            pairs = combinations(picked, 2)
            if all(abs(a[1] - b[1]) > 1 for a, b in pairs):
                best = max(best, sum(grid[r][c] for r, c in picked))
    return best


def best_columns(grid):
    prev2 = prev = 0
    for x, y in zip(*grid):
        # skip this column, or take its better cell and the best two back
        prev2, prev = prev, max(prev, prev2 + max(x, y))
    return prev


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(best_columns([[8, 9, 8], [0, 0, 0]]))
wrong = 0
for _ in range(300):
    n = 1 + rnd(5)
    grid = [[rnd(10) for _ in range(n)] for _ in range(2)]
    wrong += best_columns(grid) != best_columns_slow(grid)
print("300 random boards: wrong on", wrong)
n = 100000
print(n, "columns:", n, "steps and 2 saved values")
```

```text
16
300 random boards: wrong on 0
100000 columns: 100000 steps and 2 saved values
```

<!-- slide -->

```javascript
function bestColumnsSlow(grid) {
  // the reference: every set of cells with no two in neighbouring columns
  const n = grid[0].length;
  let best = 0;
  for (let mask = 0; mask < 2 ** (2 * n); mask++) {
    const picked = [];
    for (let k = 0; k < 2 * n; k++)
      if ((mask >> k) & 1) picked.push([Math.floor(k / n), k % n]);
    let ok = true, sum = 0;
    for (let i = 0; i < picked.length; i++) {
      sum += grid[picked[i][0]][picked[i][1]];
      for (let j = i + 1; j < picked.length; j++)
        if (Math.abs(picked[i][1] - picked[j][1]) <= 1) ok = false;
    }
    if (ok) best = Math.max(best, sum);
  }
  return best;
}

function bestColumns(grid) {
  let older = 0, prev = 0;
  for (let i = 0; i < grid[0].length; i++) {
    // skip this column, or take its better cell and the best two back
    const take = older + Math.max(grid[0][i], grid[1][i]);
    [older, prev] = [prev, Math.max(prev, take)];
  }
  return prev;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(bestColumns([[8, 9, 8], [0, 0, 0]]));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(5);
  const grid = [[], []];
  for (let r = 0; r < 2; r++)
    for (let c = 0; c < n; c++) grid[r].push(rnd(10));
  if (bestColumns(grid) !== bestColumnsSlow(grid)) wrong++;
}
console.log("300 random boards: wrong on", wrong);
const n = 100000;
console.log(n, "columns:", n, "steps and 2 saved values");
```

```text
16
300 random boards: wrong on 0
100000 columns: 100000 steps and 2 saved values
```

````

[Solve Max Sum Without Adjacent Elements in the Practice Center](/practice/code/max-sum-without-adjacent-elements/)

## Tricks and traps

| Task | Technique | Watch for |
|---|---|---|
| Count climbs by the last jump | Count by final jump | Adding paths through a closed landing |
| Choose memoization or tabulation | Advance a pair | Confusing index zero with stair zero |
| Replace a greedy guess with a minimum | Minimize across squares | Taking the largest square first |
| Read a message with ambiguous boundaries | Validate a suffix | Decoding a leading zero |
| Compress a two-row choice | Skip or take a column | Combining diagonal cells |

## Cheat sheet

| Task | State | Move | Cost |
|---|---|---|---|
| Count climbs by the last jump | ways to reach step i | add the ways one and two back | O(n) |
| Choose memoization or tabulation | F(i) | advance a pair of values | O(n) |
| Replace a greedy guess with a minimum | fewest squares for s | try each square as the last piece | O(n√n) |
| Read a message with ambiguous boundaries | readings of the first i characters | add a single and a legal pair | O(n) |
| Compress a two-row choice | best sum up to a column | skip it, or take it plus two back | O(n) |

## Practice

**1.** What is S(0) for ordered climbs?

<details><summary>Check your answer</summary>

1. One empty sequence reaches the ground.

</details>

**2.** What is F(6) with F(0)=0 and F(1)=1?

<details><summary>Check your answer</summary>

8. The sequence begins 0,1,1,2,3,5,8.

</details>

**3.** Which endings can decode 10?

<details><summary>Check your answer</summary>

Only the pair 10. A zero cannot stand alone.

</details>

**4.** What does selecting one cell block in a two-row grid with diagonals?

<details><summary>Check your answer</summary>

Both neighboring columns. Every cell in a neighboring column touches vertically offset or horizontal positions.

</details>

## Project · Plan a climb

Build a climbing planner with a blocked landing. Count routes, then print one legal route. Compare a recursive counter and a table on every blocked position up to step eight. Explain why blocking the ground and blocking the destination both give zero.

## Interview questions

> [!interview] Why does a climb of zero count once?
> There is one empty sequence of jumps. It supplies the direct jump from zero to two. With a zero count at ground level that legal route disappears.

> [!interview] When would you prefer top-down evaluation?
> If a transition graph reaches only a small fraction of possible states, a cache avoids filling untouched entries. For a long dense chain, iteration avoids deep recursion and usually needs less memory.

> [!interview] What changes if every square can be used once?
> The remainder alone no longer says which squares remain. Track the available prefix of squares or use a descending capacity loop for each square. Three copies of 4 would be illegal.

> [!interview] Is a zero count always a safe marker for an uncomputed state?
> No. A prefix such as 30 genuinely has zero readings. Use a separate visited flag or a missing dictionary entry. A zero result must be reusable like any other answer.

> [!interview] Why does a three-row board change the problem?
> The top and bottom cells in one column can both be selected. Represent the chosen rows by a small mask and test compatibility between masks of adjacent columns.

## Quiz

1. What can two routes to step 3 share if future jumps depend only on position?
2. Which last jumps can reach step 2?
3. What does memoization save?
4. How many squares suffice for 12 at minimum?
5. How many ordered die sequences total 3?
6. How many legal two-evening plans use game, film and rest if only rest may repeat?

<details><summary>Check your answers</summary>

1. The remaining climb. The available future moves are identical at the same landing.
2. One or two. There is a path from one and a direct jump from ground.
3. The answer for each solved state. A later request with the same inputs can return the saved answer.
4. 3. Three fours work and no pair of positive squares totals twelve.
5. 4. The sequences are 3, 12, 21 and 111.
6. 7. Of nine ordered pairs only game-game and film-film are illegal.

</details>

[Take the full 16-question quiz with explanations](/practice/quiz/dynamic-programming-1/)

## Glossary

- **Dynamic programming** — Naming each smaller question, solving it once and reusing the answer.
- **State** — The facts needed to answer one smaller question.
- **Memoization** — Saving a result under its complete input state.
- **Optimal substructure** — An optimal solution can use optimal solutions to its remaining parts.
- **Prefix** — The first i characters of a message.
- **Frontier** — The part of an earlier decision that can still constrain the future.

## Practice problems for this lecture

**Ways to have fun** is a BackendRoadmap exercise. Schedule games, films and rest days. Only rest may repeat on consecutive days.

| Problem | What to work out | Level | |
|---|---|---|---|
| Dice throw | Sum six predecessors | Medium | [Solve it now](/practice/code/dice-throw/) |
| Let's Party | Fix one guest | Medium | [Solve it now](/practice/code/let-s-party/) |
| Stairs | Count by final jump | Easy | [Solve it now](/practice/code/stairs/) |
| Fibonacci Number | Advance a pair | Very Easy | [Solve it now](/practice/code/fibonacci-number/) |
| Minimum Number of Squares | Minimize across squares | Medium | [Solve it now](/practice/code/minimum-number-of-squares/) |
| Max Sum Without Adjacent Elements | Skip or take a column | Medium | [Solve it now](/practice/code/max-sum-without-adjacent-elements/) |
| Ways to Decode | Validate a suffix | Medium | [Solve it now](/practice/code/ways-to-decode/) |
| Ways to have fun | Track the final activity | Medium | [Solve it now](/practice/code/ways-to-have-fun/) |

## Go deeper on the site

- [Lecture 73 on the problem map](/practice/problem-map/#lecture-73)
- [Advanced DSA 4](../README.md)
- [Backtracking 1](../../06-advanced-dsa-3/12-backtracking-1/README.md)
- [Recursion 3](../../03-problem-solving-foundations-2/08-recursion-3/README.md)

## Further reading & sources

- [CP-Algorithms · Introduction to Dynamic Programming](https://cp-algorithms.com/dynamic_programming/intro-to-dp.html): states, transitions and the order in which a table is filled
- [Wikipedia · Dynamic programming](https://en.wikipedia.org/wiki/Dynamic_programming): the two attributes a problem needs, optimal substructure and overlapping subproblems
- [Python documentation · functools.cache and lru_cache](https://docs.python.org/3/library/functools.html#functools.cache): memoization as a decorator, with a Fibonacci example

## Next

Next: [Dynamic Programming 2](../02-dynamic-programming-2/README.md) · Track overview: [Track: Advanced DSA 4](../README.md)
