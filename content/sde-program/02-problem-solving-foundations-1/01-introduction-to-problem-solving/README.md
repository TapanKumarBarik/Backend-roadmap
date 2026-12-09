# Introduction to Problem Solving

<!-- hero: method -->
**Track 02: Problem Solving Foundations 1 · Lecture 4 of 182 · Day 5** · Prerequisites: loops, conditions, lists and functions in Python or JavaScript (rusty? read [Decisions and loops](../../../learn/00-python-refresher/04-decisions-and-loops/README.md) and [Functions](../../../learn/00-python-refresher/05-functions/README.md) first)

> [!sixty]
> 1. **Read before you code.** Pull the input, the output, the constraints and the edge cases out of the statement first.
> 2. **Brute force first.** A slow answer that is right gives you something to check every faster one against, and a count of the work it does.
> 3. **The constraints are the budget.** `n ≤ 10⁵` allows one pass, `n ≤ 5,000` allows every pair, and a single number up to `10¹²` means looping to √n.
> 4. **Remove the waste.** Factors come in pairs, `i` and `n / i`, so counting them or testing a prime takes about √n steps instead of n.
> 5. **Stress-test the fast answer against the slow one.** Run both on small random inputs; the first difference is your bug.

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/02-problem-solving-foundations-1/01-introduction-to-problem-solving.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

## Roadmap

This is the first lecture of the problem-solving tracks, and the one every later lecture leans on. It teaches a **method**: how to read a problem, how to get a correct answer before a fast one, how to tell whether an answer is fast enough *before* you submit it, and how to make it faster. Then it uses the method on the first piece of maths the program needs: counting the factors of a number and testing whether it is prime.

After this lecture you will be able to:

- pull the input, the output, the constraints and the edge cases out of any problem statement
- write a brute-force solution first, and count how much work it does
- use the constraints to decide whether a solution is fast enough, before running it
- find the wasted work in a slow solution and remove it
- count the factors of a number and test a prime in about √n steps instead of n
- check a fast solution against a slow one with a stress test

Time complexity gets two full lectures of its own ([Time Complexity 1](../04-time-complexity-1/README.md) and [2](../05-time-complexity-2/README.md)); here you only need to count steps.

> [!key] Solving a problem is a loop: understand it, solve it slowly but surely, count the work, and remove the waste. The constraints in the statement tell you how much work is allowed, so they tell you when to stop.

## A story: the hidden test case

Riya is taking an online assessment. The question: *"Given n, print how many numbers divide it exactly. 1 ≤ n ≤ 10¹²."* She writes a loop from 1 to n, checks `n % i == 0`, and counts. The two examples (n = 12 gives 6, n = 36 gives 9) pass. She submits.

**Time Limit Exceeded.** One hidden test has n = 10¹². Her loop would run a million million times. A plain loop does somewhere between ten million and a few hundred million simple steps a second, depending on the language, so her program needed hours, not one second.

Her code was *correct*. It was not *fast enough*, and the statement had told her so: the constraint `n ≤ 10¹²` was a warning she did not read. By the end of this lecture her loop will run a million times for that same input, not a million million, and you will know how to see the problem coming before you press Submit.

## Step 1: Read the problem

Every problem statement has the same parts. Find each one before you write a line of code:

| Part | What to look for | Ask yourself |
|---|---|---|
| **Input** | What you are given, and its type: a number, a list, a string, a grid | Can it be empty? Negative? Repeated values? Already sorted? |
| **Output** | Exactly what to return or print, and its form | A count or the items? In which order? What if there is no answer? |
| **Constraints** | The sizes and ranges: `1 ≤ n ≤ 10⁵`, `-10⁹ ≤ a[i] ≤ 10⁹` | How big can the input get? That decides how fast you must be |
| **Examples** | The sample inputs and outputs | Work each one by hand. Does your reading of the problem give their answer? |
| **Edge cases** | The inputs at the borders | Smallest size, largest size, all values equal, zero, negatives |

> [!example] Reading "Smaller and Greater"
> *Given a list of integers, count the values that have at least one value strictly smaller than them and at least one value strictly greater than them in the list.*
>
> - **Input:** a list of integers. It may be empty, values may repeat, and they may be negative.
> - **Output:** one number, a count of values (a repeated value counts every time it appears).
> - **Constraints:** say `0 ≤ n ≤ 10⁵`. Remember that number; it comes back in Step 3.
> - **By hand:** `[3, 1, 4, 1, 5, 9, 2, 6]` gives 5: the two 1s have nothing smaller and 9 has nothing greater; the other five values qualify.
> - **Edge cases:** `[]` gives 0; `[5, 5, 5]` gives 0 (nothing is *strictly* smaller or greater); `[1, 2]` gives 0.

> [!model] Constraints are a budget. A recipe that says "ready in 10 minutes" tells you not to slow-roast anything; `n ≤ 10⁵` tells you not to compare every pair. Read the budget before you choose the recipe.

How much work fits in the budget? Judges usually give about one second. A rule of thumb, adapted from the table in the [Competitive Programmer's Handbook](https://cses.fi/book/book.pdf), with **n** the size of the input:

| If n is at most | Work that usually fits in about a second | Example |
|---|---|---|
| 10 to 12 | n! (every ordering) | Try every order of 10 cities |
| 20 to 25 | 2ⁿ (every subset) | Try every subset of 20 items |
| 500 | n³ | Three nested loops over the list |
| 5,000 | n² | Compare every pair |
| 10⁵ to 10⁶ | n log n or n | Sort once, or one pass |
| 10¹² | √n | Loop up to the square root (this lecture) |
| 10¹⁸ | log n | Halve the problem each step (binary search) |

The table assumes simple steps in a fast language. A plain Python or JavaScript loop is slower, so read it as a first guess, not a law; the two time complexity lectures make it precise.

<!-- play: work-budget -->

## Step 2: Brute force first

A **brute-force** solution does the obvious thing, however slow: try every candidate, check every pair. Write it first, on purpose:

- **It is correct, and correct is the hard part.** A fast wrong answer scores nothing.
- **It proves you understood the problem.** If the brute force disagrees with an example, your reading of the statement is wrong, and you found out cheaply.
- **It is a referee for later.** When you write the clever version, you can check it against the brute force on thousands of random inputs (a stress test, below).

For Smaller and Greater, the obvious way is: for each value, scan the whole list for something smaller and something greater.

## Step 3: Count the work

Before you run it, count it. For each of the **n** values, the brute force scans the list, up to **n** steps, twice. That is about 2 × n × n steps. With the constraint `n ≤ 10⁵`, that is 2 × 10¹⁰ steps: far too many for one second.

Counting nested loops is a skill on its own. When the inner loop's length changes with the outer loop, add the rows up. Printing a number triangle is the classic case: row 1 has 1 number, row 2 has 2, row *n* has *n*.

````carousel

```python
# A number triangle: row i holds 1 to i. How much work is it?


def number_triangle(n):
    rows = []
    for i in range(1, n + 1):                                   # n rows
        rows.append(" ".join(str(j) for j in range(1, i + 1)))  # row i: i numbers
    return rows


for row in number_triangle(4):
    print(row)

for n in (4, 100, 100_000):
    print(f"n = {n:,}: {n * (n + 1) // 2:,} numbers in all")
```

```text
1
1 2
1 2 3
1 2 3 4
n = 4: 10 numbers in all
n = 100: 5,050 numbers in all
n = 100,000: 5,000,050,000 numbers in all
```

<!-- slide -->

```javascript
// A number triangle: row i holds 1 to i. How much work is it?

function numberTriangle(n) {
  const rows = [];
  for (let i = 1; i <= n; i++) {                                      // n rows
    rows.push(Array.from({ length: i }, (_, k) => k + 1).join(" "));  // row i: i numbers
  }
  return rows;
}

for (const row of numberTriangle(4)) console.log(row);

for (const n of [4, 100, 100_000]) {
  console.log(`n = ${n.toLocaleString("en-US")}: ${(n * (n + 1) / 2).toLocaleString("en-US")} numbers in all`);
}
```

```text
1
1 2
1 2 3
1 2 3 4
n = 4: 10 numbers in all
n = 100: 5,050 numbers in all
n = 100,000: 5,000,050,000 numbers in all
```

````

The total is 1 + 2 + ... + n = **n(n + 1) / 2**. The story goes that the mathematician Carl Friedrich Gauss found it as a schoolboy, told to add up 1 to 100: he paired the numbers from the two ends, 1 + 100, 2 + 99, 3 + 98, and saw 50 pairs that each make 101, so 5,050. Remember the shape: a loop inside a loop where the inner one grows is still about n²/2 steps, which is "n² work" for the budget table.

## Step 4: Remove the waste

Now look at what the brute force does over and over. For every value it asks "is there anything smaller?", and the answer is always the same: *yes, unless this value is the minimum*. Likewise, there is something greater unless the value is the maximum. So find the minimum and the maximum once, and count the values strictly between them. One pass, about n steps instead of 2n².

````carousel

```python
# Smaller and Greater: how many values have something smaller AND something greater in the list?
import random


def brute(nums):
    """The obvious way: for each value, look through the whole list."""
    count = 0
    for x in nums:
        has_smaller = any(y < x for y in nums)
        has_greater = any(y > x for y in nums)
        if has_smaller and has_greater:
            count += 1
    return count


def fast(nums):
    """x has something smaller unless it is the minimum, and something greater unless it is the maximum."""
    if not nums:
        return 0
    low, high = min(nums), max(nums)
    return sum(1 for x in nums if low < x < high)


for nums in ([1, 2, 3], [5, 5, 5], [3, 1, 4, 1, 5, 9, 2, 6], []):
    print(nums, "->", brute(nums), fast(nums))

# Stress test: the slow version checks the fast one on many small random lists.
for _ in range(1000):
    nums = [random.randint(-3, 3) for _ in range(random.randint(0, 7))]
    assert brute(nums) == fast(nums), nums
print("1000 random lists: both agree")
```

```text
[1, 2, 3] -> 1 1
[5, 5, 5] -> 0 0
[3, 1, 4, 1, 5, 9, 2, 6] -> 5 5
[] -> 0 0
1000 random lists: both agree
```

<!-- slide -->

```javascript
// Smaller and Greater: how many values have something smaller AND something greater in the list?

function brute(nums) {
  // The obvious way: for each value, look through the whole list.
  let count = 0;
  for (const x of nums) {
    const hasSmaller = nums.some((y) => y < x);
    const hasGreater = nums.some((y) => y > x);
    if (hasSmaller && hasGreater) count += 1;
  }
  return count;
}

function fast(nums) {
  // x has something smaller unless it is the minimum, and something greater unless it is the maximum.
  if (nums.length === 0) return 0;
  const low = Math.min(...nums);
  const high = Math.max(...nums);
  return nums.filter((x) => low < x && x < high).length;
}

for (const nums of [[1, 2, 3], [5, 5, 5], [3, 1, 4, 1, 5, 9, 2, 6], []]) {
  console.log(JSON.stringify(nums), "->", brute(nums), fast(nums));
}

// Stress test: the slow version checks the fast one on many small random lists.
const randint = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
for (let t = 0; t < 1000; t++) {
  const nums = Array.from({ length: randint(0, 7) }, () => randint(-3, 3));
  if (brute(nums) !== fast(nums)) throw new Error("they disagree on " + JSON.stringify(nums));
}
console.log("1000 random lists: both agree");
```

```text
[1,2,3] -> 1 1
[5,5,5] -> 0 0
[3,1,4,1,5,9,2,6] -> 5 5
[] -> 0 0
1000 random lists: both agree
```

````

The last loop is a **stress test**: random small inputs, both versions, and a loud failure the moment they disagree. Small inputs on purpose: when it fails, the failing list is short enough to check by hand. Professional competitive programmers do this whenever a clever solution is wrong and they cannot see why.

Where does waste usually hide? A short list of moves you will use for the rest of the program:

| The waste | The move | Lecture where it gets its own treatment |
|---|---|---|
| The same question answered again and again | Answer it once and keep the answer (here: min and max) | [Prefix sums](../08-prefix-sums-and-carry-forward-1/README.md), [carry forward](../09-prefix-sums-and-carry-forward-2/README.md) |
| Checking candidates that cannot be the answer | Stop early, or skip them (only odd numbers can be odd primes) | This lecture |
| Things that come in pairs | Visit one of each pair (factor pairs, below) | This lecture |
| Adding up a pattern step by step | A formula (1 + 2 + ... + n = n(n + 1)/2) | [Arrays and maths](../12-arrays-and-maths/README.md) |
| Searching an unsorted list again and again | Sort once, or use a set or dictionary | Later tracks |

## The problem-solving loop

Put the four steps together and you have the method this whole program uses:

```mermaid
flowchart TD
  R["1. Read: input, output,<br>constraints, edge cases"] --> H["Work the examples<br>by hand"]
  H --> B["2. Brute force:<br>correct first"]
  B --> C["3. Count the work<br>against the constraints"]
  C --> Q{"Fast enough?"}
  Q -- "no" --> W["4. Find the waste<br>and remove it"]
  W --> S["Stress test: fast<br>against brute force"]
  S --> C
  Q -- "yes" --> E["Check the edge cases,<br>then submit"]
```

Interviewers watch for exactly this order. Saying "the brute force is n², which is too slow for n up to 10⁵, so let me look for repeated work" out loud is worth more than jumping silently to a clever trick.

## Counting factors

A **factor** (or divisor) of n is a whole number that divides n exactly: `n % i == 0`. The factors of 12 are 1, 2, 3, 4, 6 and 12.

**Brute force:** try every i from 1 to n. That is n steps, and for Riya's n = 10¹² it is hopeless.

**The waste:** factors come in **pairs**. If i divides n, so does n / i: 2 × 6 = 12, so 2 and 6 are both factors. In every pair, one number is at most √n and the other at least √n (if both were bigger than √n, their product would be bigger than n). So only try i up to √n, and count **two** factors for each i that divides n: i and n / i.

```mermaid
flowchart LR
  N["n = 36, √36 = 6"] --> P1["1 × 36"]
  N --> P2["2 × 18"]
  N --> P3["3 × 12"]
  N --> P4["4 × 9"]
  N --> P5["6 × 6<br>count once"]
```

The one trap: when n is a **perfect square**, the middle pair is a number times itself (6 × 6 = 36). Count it once, not twice. So 36 has 4 × 2 + 1 = **9** factors.

<!-- play: factor-pairs -->

````carousel

```python
# Count the factors of n two ways, and count the steps each way takes.


def count_factors_slow(n):
    count = steps = 0
    for i in range(1, n + 1):            # try every number from 1 to n
        steps += 1
        if n % i == 0:
            count += 1
    return count, steps


def count_factors(n):
    count = steps = 0
    i = 1
    while i * i <= n:                    # only up to the square root
        steps += 1
        if n % i == 0:
            count += 1 if i * i == n else 2   # i and n // i, or just i when they are the same
        i += 1
    return count, steps


for n in (1, 12, 36, 97, 1_000_000):
    slow, slow_steps = count_factors_slow(n)
    fast, fast_steps = count_factors(n)
    print(f"n = {n:>9,} | factors {fast:>2} | slow loop {slow_steps:>9,} steps | pairs loop {fast_steps:>5,} steps")
```

```text
n =         1 | factors  1 | slow loop         1 steps | pairs loop     1 steps
n =        12 | factors  6 | slow loop        12 steps | pairs loop     3 steps
n =        36 | factors  9 | slow loop        36 steps | pairs loop     6 steps
n =        97 | factors  2 | slow loop        97 steps | pairs loop     9 steps
n = 1,000,000 | factors 49 | slow loop 1,000,000 steps | pairs loop 1,000 steps
```

<!-- slide -->

```javascript
// Count the factors of n two ways, and count the steps each way takes.

function countFactorsSlow(n) {
  let count = 0, steps = 0;
  for (let i = 1; i <= n; i++) {        // try every number from 1 to n
    steps += 1;
    if (n % i === 0) count += 1;
  }
  return [count, steps];
}

function countFactors(n) {
  let count = 0, steps = 0;
  for (let i = 1; i * i <= n; i++) {    // only up to the square root
    steps += 1;
    if (n % i === 0) count += i * i === n ? 1 : 2; // i and n / i, or just i when they are the same
  }
  return [count, steps];
}

const fmt = (x, width) => x.toLocaleString("en-US").padStart(width);
for (const n of [1, 12, 36, 97, 1_000_000]) {
  const [, slowSteps] = countFactorsSlow(n);
  const [fast, fastSteps] = countFactors(n);
  console.log(`n = ${fmt(n, 9)} | factors ${fmt(fast, 2)} | slow loop ${fmt(slowSteps, 9)} steps | pairs loop ${fmt(fastSteps, 5)} steps`);
}
```

```text
n =         1 | factors  1 | slow loop         1 steps | pairs loop     1 steps
n =        12 | factors  6 | slow loop        12 steps | pairs loop     3 steps
n =        36 | factors  9 | slow loop        36 steps | pairs loop     6 steps
n =        97 | factors  2 | slow loop        97 steps | pairs loop     9 steps
n = 1,000,000 | factors 49 | slow loop 1,000,000 steps | pairs loop 1,000 steps
```

````

For a million, the pairs loop does a thousand steps instead of a million. For Riya's 10¹² it does a million instead of a million million: well under a second, even in a slow language.

> [!pitfall] Write the loop as `i * i <= n`, not `i <= sqrt(n)`. A square root computed with floating-point numbers can come out a hair too big or too small for large n (see Tricks and traps, below), and then the loop checks one number too many or misses the last one. Multiplying whole numbers is exact.

## Prime numbers

A **prime** is a whole number greater than 1 whose only factors are 1 and itself: 2, 3, 5, 7, 11, 13 and so on. A number greater than 1 that is not prime is **composite** (12 = 2 × 6). Three facts that catch people out:

- **1 is not prime.** It has only one factor. (Mathematicians agreed on this so that every number breaks into primes in exactly one way.)
- **2 is the only even prime.** Every other even number has the factor 2.
- **0 and negative numbers are not prime.**

So "is n prime?" is "does n have exactly two factors?", and you could reuse `count_factors`. But you can do better: you do not need to *count* the factors, only to find *one* that is not 1 or n. Stop at the first one (**trial division**), and after checking 2, try only odd numbers.

<!-- play: prime-test -->

````carousel

```python
# Is n prime? Trial division up to the square root, stopping at the first factor.


def is_prime(n):
    if n < 2:
        return False          # 0, 1 and negative numbers are not prime
    if n < 4:
        return True           # 2 and 3
    if n % 2 == 0:
        return False          # every other even number has the factor 2
    i = 3
    while i * i <= n:
        if n % i == 0:
            return False      # found a factor: stop at once
        i += 2                # odd candidates only
    return True


print([n for n in range(50) if is_prime(n)])
print(is_prime(91), is_prime(97), is_prime(999_999_999_989))
```

```text
[2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47]
False True True
```

<!-- slide -->

```javascript
// Is n prime? Trial division up to the square root, stopping at the first factor.

function isPrime(n) {
  if (n < 2) return false;        // 0, 1 and negative numbers are not prime
  if (n < 4) return true;         // 2 and 3
  if (n % 2 === 0) return false;  // every other even number has the factor 2
  for (let i = 3; i * i <= n; i += 2) {  // odd candidates only
    if (n % i === 0) return false;       // found a factor: stop at once
  }
  return true;
}

const small = [];
for (let n = 0; n < 50; n++) if (isPrime(n)) small.push(n);
console.log(small.join(", "));
console.log(isPrime(91), isPrime(97), isPrime(999_999_999_989));
```

```text
2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47
false true true
```

````

91 looks prime and is not (7 × 13). 999,999,999,989 is the largest prime below 10¹², and the loop proves it with about half a million tries, because a composite number always has a factor no bigger than its square root: if it had two factors both bigger than √n, their product would be bigger than n.

**When you need all the primes up to n**, testing each one is wasteful. The **sieve of Eratosthenes** crosses out the multiples of each prime instead, and finds every prime below ten million in a fraction of a second. It is the next step once this lecture feels easy: try [Count Primes](/practice/code/count-primes/).

**In the real world**, primes keep your connection to this page private. RSA, one of the systems behind HTTPS, builds a key by multiplying two huge primes, hundreds of digits each. Finding those primes uses fast *probabilistic* tests such as [Miller–Rabin](https://en.wikipedia.org/wiki/Miller%E2%80%93Rabin_primality_test), not trial division: for a 600-digit number, √n has 300 digits, and no computer will ever count that high. The security rests on the same √n idea, turned around: nobody knows a fast way to split the product back into its two primes.

## Tricks and traps

| Trap | What goes wrong | The fix |
|---|---|---|
| `i <= sqrt(n)` with a float square root | For big n the float is rounded and the loop is off by one | `i * i <= n`, or an integer square root (`math.isqrt` in Python) |
| A perfect square in a factor count | 6 × 6 counted twice, so 36 seems to have 10 factors | Count 1, not 2, when `i * i == n` |
| Starting the max at 0 | A list of negative numbers reports a maximum of 0 | Start from the first value, or use `min()`/`max()` (`Math.min`/`Math.max`) |
| 1 treated as prime | `is_prime(1)` returns true | Return false for everything below 2 first |
| Off by one in a range | Python's `range(1, k)` stops at k - 1 | Say aloud which end is included; test the boundary |
| Big whole numbers in JavaScript | A `Number` is exact only up to 2⁵³ - 1 (about 9 × 10¹⁵) | Use `BigInt` beyond that; Python's integers are exact at any size |

The last two rows are worth seeing:

````carousel

```python
# Square roots of big numbers: a float is not exact, an integer square root is.
import math

n = 10**18 - 1
print(int(math.sqrt(n)), math.isqrt(n))   # the float rounds up to 10**9
r = math.isqrt(n)
print(r * r <= n < (r + 1) * (r + 1))      # isqrt is the largest r with r*r <= n
```

```text
1000000000 999999999
True
```

<!-- slide -->

```javascript
// Big whole numbers: a Number is exact only up to 2**53 - 1; past that, use BigInt.

const n = 10 ** 18 - 1;
console.log(n === 10 ** 18);             // the -1 is lost: the Number cannot hold it
console.log(Number.MAX_SAFE_INTEGER);    // the largest exact whole number
const big = 10n ** 18n - 1n;             // BigInt: exact at any size
console.log(big.toString());
```

```text
true
9007199254740991
999999999999999999
```

````

## Cheat sheet

| When you see | Think |
|---|---|
| `n ≤ 10⁵` or `n ≤ 10⁶` | One pass, or sort once. No pairs. |
| `n ≤ 5,000` | Comparing every pair is fine |
| `n ≤ 10¹²`, a single number | Loop to √n |
| "Count the factors" | Pairs i and n / i, i up to √n, count a perfect square's root once |
| "Is it prime?" | Below 2: no. 2 and 3: yes. Even: no. Odd i from 3 while i × i ≤ n |
| "Has something smaller and something greater" | Not the minimum and not the maximum |
| Your fast answer is wrong and you cannot see why | Stress test it against the brute force on small random inputs |
| A loop inside a loop whose inner length grows | About n²/2 steps: n(n + 1)/2 |

## Real-world examples

- **Hidden tests in assessments.** Online coding rounds grade on hidden inputs at the largest constraint. The examples are small on purpose; the budget table is what you are really tested against.
- **Search as you type.** A search box has to answer before the next key press, well under a tenth of a second. An approach that compares every product with every other one is ruled out before anyone writes code, by the same counting as Step 3.
- **A nightly job over all users.** Comparing every pair of a million users is 10¹² comparisons: the job would still be running tomorrow night. One pass with a dictionary is a million steps.
- **Secure connections.** RSA keys are made from large primes, and their safety comes from the gap between testing primes (fast) and factoring a product (no known fast way).

## Practice

### 1. Read a statement

*"Given a list of daily temperatures, return how many days were warmer than the day before. 1 ≤ n ≤ 10⁵, -50 ≤ t ≤ 50."* Write down the input, the output, the budget, and three edge cases.

<details>
<summary>Answer</summary>

- **Input:** a list of integers, at least one, values from -50 to 50 (so negatives and zero, and repeats).
- **Output:** a count; the first day has no day before it, so it never counts.
- **Budget:** n up to 10⁵, so one pass. Comparing each day with the one before it is one pass already.
- **Edge cases:** one day (answer 0); all equal (answer 0, because "warmer" is strict); steadily rising (answer n - 1).

</details>

### 2. Count the steps

How many times does the innermost line run, for each of these? (a) For each i from 1 to n, for each j from 1 to n. (b) For each i from 1 to n, for each j from i to n. (c) i starts at 1 and goes up by 1 while i × i ≤ n.

<details>
<summary>Answer</summary>

(a) n × n = n². (b) n + (n - 1) + ... + 1 = n(n + 1)/2, still "n² work". (c) about √n: the loop stops once i passes the square root.

</details>

### 3. Factors of 100, by hand

List the factor pairs of 100 and count the factors.

<details>
<summary>Answer</summary>

√100 = 10. Pairs: 1 × 100, 2 × 50, 4 × 25, 5 × 20, and 10 × 10. Four pairs make 8 factors, plus 10 once: **9** factors (1, 2, 4, 5, 10, 20, 25, 50, 100). 3 does not divide 100, and neither do 6, 7, 8 or 9.

</details>

### 4. Prime or not?

1, 2, 51, 91, 97, 121.

<details>
<summary>Answer</summary>

1: no (one factor). 2: yes. 51: no (3 × 17). 91: no (7 × 13). 97: yes (no factor up to 9, and √97 is about 9.8). 121: no (11 × 11, a perfect square).

</details>

### 5. Find the bug

Someone counts factors with a loop over `range(1, int(n ** 0.5))` (in JavaScript, `i < Math.floor(Math.sqrt(n))`), adding 2 for every factor found. For n = 36 it reports 8. What is wrong? Fix it.

<details>
<summary>Answer</summary>

Two bugs. The range stops one short, so i = 6 (= √36) is never tried; and even if it were, 6 × 6 would be counted twice. Loop while `i * i <= n`, and add 1 instead of 2 when `i * i == n`. Then 36 gives 9.

</details>

### 6. Minimum Picks, by hand

The difference between the largest even number and the smallest odd number of `[0, 2, 9, 3, 7, 4]`? And of `[-4, -7, 10, -1]`?

<details>
<summary>Answer</summary>

First list: largest even 4, smallest odd 3, so 1. Second: largest even 10, smallest odd -7, so 17. Watch the negatives: in Python `-7 % 2` is 1, but in JavaScript it is `-1`, so test oddness with `x % 2 !== 0`, not `x % 2 === 1`. Then solve it for real: [Minimum Picks](/practice/code/minimum-picks/).

</details>

> [!check]
> - I can name the input, output, constraints and edge cases of a problem before coding
> - I write a brute force first and count its steps against the constraints
> - I can count the factors of n in about √n steps, and I count a perfect square's root once
> - I can test a prime by trial division, and I know 1 is not prime
> - I can write a stress test that checks a fast solution against a slow one

## Project: a number inspector

Write a small program that takes a whole number n (up to 10¹²) and prints:

1. all its factors **in increasing order**, found with the pairs loop (hint: collect the small factor of each pair in one list and the large one in another, then join them, the second list reversed);
2. how many there are, and whether n is prime and whether it is a perfect square;
3. how many steps your loop took.

Then add a stress test: for every n from 1 to 2,000, compare your factor list with the one from the slow loop. Finally, run it on 999,999,999,989 and on 963,761,198,400 (which has 6,720 factors) and check that both answer in well under a second.

## Interview questions

> [!interview] "How do you approach a problem you have not seen before?"
> Restate it and confirm the input, output and constraints. Work an example by hand. State a brute force and its cost. Compare the cost with the constraints; if it is too slow, look for repeated work and remove it. Test the edge cases. Say each step out loud: the interviewer is grading the reasoning as much as the answer.

> [!interview] "Count the divisors of n, where n can be up to 10¹²."
> Divisors come in pairs i and n / i, with i at most √n, so loop i from 1 while i × i ≤ n, add 2 for each divisor, and 1 when i × i = n. About 10⁶ steps for the largest input. Mention the perfect-square case before they ask.

> [!interview] "Why is it enough to check up to √n to know that n is prime?"
> If n = a × b with both a and b bigger than √n, then a × b would be bigger than n. So every composite number has a factor no larger than √n, and if none is found up to there, n is prime.

> [!interview] "Your solution passes the samples but gets Time Limit Exceeded. What now?"
> Reread the constraints and count the work of the current solution at the largest input; find the repeated or unnecessary work; write the faster version; and check it against the slow one on random small inputs before resubmitting, so the speed-up does not cost correctness.

## Quiz

1. Which part of a problem statement tells you how fast your solution has to be?
   - A) The examples
   - B) The constraints
   - C) The title
   - D) The output format
2. n can be up to 10⁵. Which approach is too slow for about a second?
   - A) One pass over the list
   - B) Sorting the list once
   - C) Comparing every pair of values
   - D) Finding the minimum and the maximum
3. How many factors does 49 have?
   - A) 2
   - B) 3
   - C) 4
   - D) 7
4. Why write the loop condition as `i * i <= n` rather than `i <= sqrt(n)`?
   - A) Multiplication is always faster than a square root
   - B) A floating-point square root can be rounded the wrong way for large n
   - C) `sqrt` does not exist in JavaScript
   - D) It skips the even numbers
5. Which of these is prime?
   - A) 1
   - B) 51
   - C) 91
   - D) 97
6. You find the integer square root of 10¹² by trying i = 1, 2, 3, ... while i × i ≤ n. About how many steps is that?
   - A) 10³
   - B) 10⁶
   - C) 10⁹
   - D) 10¹²

<details>
<summary>Show Answer Key</summary>

1. **B**: the constraints give the largest input, and so the amount of work allowed.
2. **C**: about n² = 10¹⁰ comparisons; the other three are about n or n log n.
3. **B**: 1, 7 and 49. 49 is a perfect square, so 7 is counted once.
4. **B**: whole-number multiplication is exact; a float square root of a large number can be off by one.
5. **D**: 1 is not prime, 51 = 3 × 17 and 91 = 7 × 13.
6. **B**: the loop stops at √10¹² = 10⁶. Binary search, in a later lecture, does it in about 40 steps.

</details>

For more practice, take the full quiz set [Problem solving: constraints, brute force and the square root](/practice/quiz/problem-solving-and-constraints/) (16 questions, each with an explanation).

## Glossary

- **Constraint:** a limit the statement puts on the input (its size, the range of its values). It sets the budget for your solution.
- **Brute force:** a solution that tries every candidate. Usually slow, nearly always correct, and the best place to start.
- **Edge case:** an input at the border of what is allowed: empty, one item, all equal, the largest size.
- **Time Limit Exceeded (TLE):** the verdict when a correct program is too slow for the judge's time limit.
- **Factor (divisor):** a whole number that divides another exactly.
- **Prime:** a whole number above 1 whose only factors are 1 and itself. **Composite:** a whole number above 1 that is not prime.
- **Perfect square:** a number that is a whole number times itself (36 = 6 × 6).
- **Trial division:** testing a prime by trying candidate factors up to √n.
- **Integer square root:** the largest whole number r with r × r ≤ n.
- **Stress test:** checking a fast solution against a slow, trusted one on many random inputs.
- **Sieve of Eratosthenes:** finding every prime up to n by crossing out multiples.

## Practice problems for this lecture

The problem map sets these for this lecture's day, easiest first. Each one is a step of the method above:

| Problem | Kind | Level | |
|---|---|---|---|
| Smaller and Greater | Code | Beginner | [Solve it now](/practice/code/smaller-and-greater/) |
| At Least Two Greater (the map's "Elements which have at-least two greater elements") | Code | Beginner | [Solve it now](/practice/code/at-least-two-greater/) |
| Minimum Picks | Code | Beginner | [Solve it now](/practice/code/minimum-picks/) |
| Pattern Printing: Number Triangle (the map's "Pattern Printing -1") | Code | Beginner | [Solve it now](/practice/code/number-triangle-pattern/) |
| Find SQRT?, solved in code: Integer Square Root | Code | Beginner | [Solve it now](/practice/code/integer-square-root/) |
| Decision 4 | Quiz | Easy | *Soon*: a decision-tree question, written with the machine learning lectures |
| Damage Detection | Quiz | Easy | *Soon*: a probability question, written with the maths lectures |

And this lecture's own maths, as problems that only pass when they run in about √n:

| Problem | Level | |
|---|---|---|
| Count the Factors: n up to 10¹² | Beginner | [Solve it now](/practice/code/count-factors/) |
| Is It Prime?: n up to 10¹² | Beginner | [Solve it now](/practice/code/is-prime/) |
| Count Primes: every prime below n, with a sieve | Intermediate | [Solve it now](/practice/code/count-primes/) |

## Go deeper on the site

- [Decisions and loops](../../../learn/00-python-refresher/04-decisions-and-loops/README.md), [lists, tuples and sets](../../../learn/00-python-refresher/02-lists-tuples-and-sets/README.md) and [functions](../../../learn/00-python-refresher/05-functions/README.md) in the Python refresher, if any of the code above felt unfamiliar
- [Time Complexity 1](../04-time-complexity-1/README.md) and [Time Complexity 2](../05-time-complexity-2/README.md): the counting from Step 3, made precise
- The [problem map](/practice/problem-map/#lecture-4): this lecture's problems in the program's order

## Further reading & sources

- [How to Solve It](https://en.wikipedia.org/wiki/How_to_Solve_It) - George Pólya's four steps (understand, plan, carry out, look back), the 1945 ancestor of the loop in this lecture.
- [Competitive Programmer's Handbook](https://cses.fi/book/book.pdf) - Antti Laaksonen's free book; chapter 2 has the input-size table the budget table above is adapted from.
- [Time Complexity](https://usaco.guide/bronze/time-comp) (USACO Guide) - the same budget reasoning with more worked examples, and the common complexity classes.
- [Trial division](https://en.wikipedia.org/wiki/Trial_division) - the method behind `is_prime`, and why √n is enough.
- [Divisor function](https://en.wikipedia.org/wiki/Divisor_function) - the number of divisors as a function, with a table of values to check your answers against.
- [Primality tests](https://cp-algorithms.com/algebra/primality_tests.html) and [Number of divisors](https://cp-algorithms.com/algebra/divisors.html) (cp-algorithms) - trial division, then the faster methods (Fermat, Miller–Rabin) and the divisor-count formula from prime factors.
- [Sieve of Eratosthenes](https://en.wikipedia.org/wiki/Sieve_of_Eratosthenes) - all the primes up to n at once, the idea behind Count Primes.
- [Triangular number](https://en.wikipedia.org/wiki/Triangular_number) - 1 + 2 + ... + n = n(n + 1)/2, with pictures of why.
- [math.isqrt](https://docs.python.org/3/library/math.html#math.isqrt) (Python) and [Number.MAX_SAFE_INTEGER](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Number/MAX_SAFE_INTEGER) and [BigInt](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/BigInt) (MDN) - exact square roots, and where JavaScript numbers stop being exact.

## Next

Previous: [Low-Level Design: The Basics](../../01-introduction/03-low-level-design-the-basics/README.md) · Next: [Number Systems and Bit Manipulation](../02-number-systems-and-bit-manipulation/README.md) · Track overview: [Track: Problem Solving Foundations 1](../README.md)
