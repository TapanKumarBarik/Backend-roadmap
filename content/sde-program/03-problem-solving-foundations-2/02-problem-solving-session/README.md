# Problem Solving Session

<!-- hero: method -->
**Track 03: Problem Solving Foundations 2 · Lecture 18 of 182 · Day 19** · Prerequisites: [Time Complexity 2](../../02-problem-solving-foundations-1/05-time-complexity-2/README.md) (lecture 8): reading the constraints; [Problems on Arrays](../../02-problem-solving-foundations-1/11-problems-on-arrays/README.md) (lecture 14): the toolbox of moves on arrays; [Introduction to Sorting](../01-introduction-to-sorting/README.md) (lecture 17): sorting as a first step

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/03-problem-solving-foundations-2/02-problem-solving-session.pdf) (9 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Read the limits before you write a line.** At n = 100,000, trying every pair is 4,999,950,000 steps; sorting and scanning is 1,800,000. If the values are at most 100, a counting array does it in 100,100.
> 2. **Write the slow version, then use it as the checker.** Run the fast and the slow version on hundreds of small random inputs: 500 cases agree, and a slip of `<` for `<=` disagrees on 151 of them.
> 3. **After a sort, a pair question becomes a scan from both ends.** On 2,000 values it counts 1,010,107 pairs in 1,999 steps instead of 1,999,000 comparisons.
> 4. **Ask what the answer is made of.** To make every height equal in the fewest moves, aim at the median: 11 moves for 7, 1, 9, 4, 4. The average, rounded, costs 1,499 against 999 for 1, 1, 1, 1000.
> 5. **Do not sort when the order is the question.** For "buy first, sell later", sorting says 6 for the prices 7, 6, 4, 3, 1; the real answer is 0. Carry the lowest price so far instead.

## Roadmap

You now have a toolbox: counting steps, prefix sums, carrying a value forward, a second pointer, and sorting as a first move. A hard problem is rarely hard because you lack a tool. It is hard because you must pick the right one before you spend twenty minutes on the wrong one. This lecture is practice at that choice. It starts from the limits in a problem statement, which tell you what work you can afford and so which moves are even possible, then gives a five-step routine that starts with the slow solution and ends with a test that tries to break the fast one.

Then it works five problems, one after another, each on a different move: counting pairs under a limit with two pointers, making heights equal with the median, a wave array from a sort, the largest product of three numbers, and the sum of (largest − smallest) over every subset. It ends with the case where sorting is the wrong tool. The lecture is about the choice, so every problem starts from the brute force and says what it repeats.

After this lecture you will be able to:

- read the size of the input and of the values and say which approaches fit before you write code
- turn a brute force into a better solution by asking what it repeats
- count the pairs with a sum under a limit by sorting and scanning from both ends
- explain why the median is the best single target, and when the average is not
- build the dictionary-order smallest wave array, and the largest product of three numbers, including negatives
- sum over all subsets without listing them, by counting where each value is the largest and the smallest
- test a fast solution against a slow one on many small random inputs
- recognise the problems where sorting destroys the information you need

> [!key] Choosing an approach is a skill you can follow step by step: read the limits, price the brute force, find what it repeats, remove that with one move from the toolbox, then check the result against the slow version on small random inputs. Sorting is the first move to try, and the position of a value is what tells you not to use it.

## A story: time limit exceeded on test 7

Imagine a practice session with a 45-minute clock and four problems on the board. (This scene is made up to show a habit; it is not a record of a real contest.) The first problem says: *given up to 100,000 numbers and a limit T, count the pairs whose sum is at most T.* The solution is obvious: two loops, every pair, add, compare, count. Five minutes later the program passes both samples, and the judge answers **time limit exceeded** on test 7.

The statement said so in its first lines: n up to 100,000. Every pair of 100,000 values is 4,999,950,000 sums, about fifty times the 10⁸ steps a second you can count on (lecture 8). No tuning of the inner loop closes a gap of fifty times. The fix is a different approach, found by asking one question before writing anything: *what does this program repeat?* It adds a value to each of 99,999 others, though once the numbers are in order, most of those answers come in blocks.

The rest of the lecture is that question, asked again and again.

## From limits to an approach

Lecture 8 gave you half of the habit: the size of the input says how much work you can afford. This lecture adds the other half: given the work you can afford, which move gets you there. The limits in a statement are not decoration. A problem setter picks them so that the intended solution passes and the obvious slow one does not.

| The limit says | It allows | Moves to try first |
|---|---|---|
| n ≤ 20 | 2ⁿ or n! steps | Try every subset or every order (the recursion lectures, later) |
| n ≤ 500 | n³ | Three nested loops, if nothing smarter comes to mind |
| n ≤ 5,000 | n² | Every pair; a table over pairs |
| n ≤ 10⁵ | n log n | Sort first, then one pass or two pointers; prefix sums for many queries |
| n ≤ 10⁶ or 10⁷ | about n | One pass, a value carried forward, a counting array |
| Values ≤ about 10⁶ | an array indexed by value | Count the values instead of sorting them |
| Values up to 10⁹ | no array by value | Sort; hashing (the next lectures) |
| n items and q queries | n + q, not n · q | Prefix sums, or sort once and answer fast |

The numbers are a guide. The USACO Guide uses a more careful rule of about 7,500 for n² and 5 × 10⁵ for n log n at 10⁸ steps a second, and a Python or JavaScript loop is slower than a compiled one, so the limit tells you the direction first and the exact numbers second.

The statement also talks in words, and its words point at a move:

| The statement says | It points at |
|---|---|
| any pair, the closest, the smallest difference, repeats | Sort, then look at neighbours or scan from both ends (lecture 17) |
| the sum of a range, many queries | Prefix sums (lectures 11 and 12) |
| the best so far, a later day, the maximum subarray | One pass, carrying a value forward |
| the smallest arrangement, the smallest in dictionary order | Sort, perhaps with your own comparator |
| the fewest changes to make all equal, the best single value | The median |
| every subset, with n too big to list them | Count the role of each value instead of listing |
| the positions or the original order matter | Do not sort the values; carry forward, or sort the indices |
| values from 0 to 100 | A counting array |

Here is one question, "count the pairs with a[i] + a[j] ≤ T", under four sets of limits. The program prices each approach.

````carousel

```python
# "Count the pairs with a[i] + a[j] <= T": what does each approach cost
# under four different sets of limits? Budget: about 10^8 simple steps.
import math

BUDGET = 10**8


def steps(n, top):
    log = math.ceil(math.log2(n))
    return {
        "all pairs": n * (n - 1) // 2,
        "sort + scan": n * log + n,
        "counting": n + top,
    }


limits = [(1_000, 10**9), (100_000, 10**9), (100_000, 100), (10**6, 10**9)]
for n, top in limits:
    print(f"n = {n:,}, values up to {top:,}")
    for name, cost in steps(n, top).items():
        verdict = "fits" if cost <= BUDGET else "too slow"
        print(f"  {name:12}{cost:>16,}  {verdict}")
```

```text
n = 1,000, values up to 1,000,000,000
  all pairs            499,500  fits
  sort + scan           11,000  fits
  counting       1,000,001,000  too slow
n = 100,000, values up to 1,000,000,000
  all pairs      4,999,950,000  too slow
  sort + scan        1,800,000  fits
  counting       1,000,100,000  too slow
n = 100,000, values up to 100
  all pairs      4,999,950,000  too slow
  sort + scan        1,800,000  fits
  counting             100,100  fits
n = 1,000,000, values up to 1,000,000,000
  all pairs    499,999,500,000  too slow
  sort + scan       21,000,000  fits
  counting       1,001,000,000  too slow
```

<!-- slide -->

```javascript
// "Count the pairs with a[i] + a[j] <= T": what does each approach cost
// under four different sets of limits? Budget: about 10^8 simple steps.
const BUDGET = 10 ** 8;
const fmt = (x) => x.toLocaleString("en-US");

function steps(n, top) {
  const log = Math.ceil(Math.log2(n));
  return [
    ["all pairs", (n * (n - 1)) / 2],
    ["sort + scan", n * log + n],
    ["counting", n + top],
  ];
}

const limits = [[1000, 1e9], [100000, 1e9], [100000, 100], [1e6, 1e9]];
for (const [n, top] of limits) {
  console.log(`n = ${fmt(n)}, values up to ${fmt(top)}`);
  for (const [name, cost] of steps(n, top)) {
    const verdict = cost <= BUDGET ? "fits" : "too slow";
    const line = name.padEnd(12) + fmt(cost).padStart(16);
    console.log(`  ${line}  ${verdict}`);
  }
}
```

```text
n = 1,000, values up to 1,000,000,000
  all pairs            499,500  fits
  sort + scan           11,000  fits
  counting       1,000,001,000  too slow
n = 100,000, values up to 1,000,000,000
  all pairs      4,999,950,000  too slow
  sort + scan        1,800,000  fits
  counting       1,000,100,000  too slow
n = 100,000, values up to 100
  all pairs      4,999,950,000  too slow
  sort + scan        1,800,000  fits
  counting             100,100  fits
n = 1,000,000, values up to 1,000,000,000
  all pairs    499,999,500,000  too slow
  sort + scan       21,000,000  fits
  counting       1,001,000,000  too slow
```

````

Read the four blocks. With n = 1,000 the plain double loop is 499,500 steps and fits; sorting is faster but unnecessary, and the simplest program wins. With n = 100,000 and values up to 10⁹, only sorting and scanning fits: every pair is five billion steps, and an array indexed by value would need a billion cells. With n = 100,000 but values only up to 100, a counting array (count how often each value occurs, take running totals, and for each value read how many values are at most T minus it, then correct for a value paired with itself) is cheaper still, at 100,100 steps. At a million values, sort and scan is 21 million steps and fits. One question, three different best answers.

```mermaid
flowchart TD
  Q["Count the pairs whose<br>sum is at most T"] --> A{"n at most about 5,000?"}
  A -->|yes| B["Every pair<br>the simplest program"]
  A -->|no| C{"Values at most<br>about a million?"}
  C -->|yes| D["Counting array<br>and running totals"]
  C -->|no| E["Sort, then scan<br>from both ends"]
```

> [!model] The limits do not give you the answer, they shorten the list. After reading n, the value range and the number of queries, you should be able to cross off most of the toolbox in a minute.

## A routine for any problem

When you are stuck, a routine is better than inspiration. Five steps:

1. **Read the limits.** The largest n, the size of the values, the number of queries. Say aloud what grows fit.
2. **Write the brute force**, at least on paper, and price it. If it fits, write it: a correct slow solution beats an unfinished clever one.
3. **Find the repeated work.** What does the brute force recompute, or look at again, that a better order, a running total or a pair of pointers could keep?
4. **Pick one move** from the toolbox that removes that repetition, and price the new solution.
5. **Test it against the brute force** on hundreds of small random inputs, then on the edges: one value, all values equal, negative numbers, zero.

```mermaid
flowchart TD
  L["1. Read the limits<br>what work can I afford?"] --> B["2. Brute force<br>and its cost"]
  B -->|fits| W["Write it, and stop"]
  B -->|too slow| R["3. What does it repeat?"]
  R --> M["4. One move from the toolbox<br>sort, prefix sums, carry forward,<br>two pointers, count"]
  M --> T["5. Check against the brute force<br>on small random inputs"]
  T -->|a case disagrees| R
  T -->|all agree| D["Submit"]
```

Step 5 is the one people skip, and it is the one that makes you fast. The slow version is short and obviously right; the fast version is the one that can be wrong. Running both on a few hundred tiny random inputs finds the off-by-one in seconds, with the failing input printed, long before a judge says "wrong answer on test 12". Testing a program against a second, separate program that computes the same answer is a standard idea; testing theory calls the second program a pseudo-oracle.

## Problem 1: pairs under a limit

> Given a list of n numbers and a limit T, count the pairs of positions i < j with a[i] + a[j] ≤ T. n is up to 100,000.

**Brute force.** Two loops, n(n − 1) / 2 sums. At n = 100,000 that is 4,999,950,000: too slow.

**What it repeats.** Fix a[i] and add it to everything: but if a[i] + 7 is already within the limit, then so is a[i] plus anything smaller than 7, and in sorted order "anything smaller" is a block of neighbours. So sort, put one pointer at each end (`lo` and `hi`), and look at b[lo] + b[hi]:

- **The sum is at most T.** b[lo] fits with every value from lo + 1 up to hi, because all of them are at most b[hi]. That is `hi − lo` pairs at once. b[lo] is now finished (values to the right of `hi` were thrown out earlier, and they were too big for something no larger than b[lo]), so `lo` moves right.
- **The sum is over T.** b[hi] is too big even for b[lo], the smallest value still in play, so it fits with nobody left. `hi` moves left.

Every look moves one pointer by one place, so the pointers meet after at most n − 1 looks. The whole solution is the sort plus a scan: O(n log n).

<!-- play: pair-scan -->
````carousel

```python
# Count the pairs i < j with a[i] + a[j] <= limit, two ways, and count
# the steps each takes on the same 2,000 numbers.
def brute(a, limit):
    count = steps = 0
    for i in range(len(a)):
        for j in range(i + 1, len(a)):
            steps += 1
            if a[i] + a[j] <= limit:
                count += 1
    return count, steps


def fast(a, limit):
    b = sorted(a)
    lo, hi, count, steps = 0, len(b) - 1, 0, 0
    while lo < hi:
        steps += 1
        if b[lo] + b[hi] <= limit:
            # b[lo] pairs with every value from lo + 1 up to hi
            count += hi - lo
            lo += 1
        else:
            hi -= 1
    return count, steps


# a fixed pseudo-random list, so every run is the same
x, a = 12345, []
for _ in range(2000):
    x = x * 48271 % 2147483647
    a.append(x % 1000)

print("brute:", brute(a, 1000))
print("fast: ", fast(a, 1000))
```

```text
brute: (1010107, 1999000)
fast:  (1010107, 1999)
```

<!-- slide -->

```javascript
// Count the pairs i < j with a[i] + a[j] <= limit, two ways, and count
// the steps each takes on the same 2,000 numbers.
const show = (r) => "(" + r.join(", ") + ")";

function brute(a, limit) {
  let count = 0, steps = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = i + 1; j < a.length; j++) {
      steps++;
      if (a[i] + a[j] <= limit) count++;
    }
  }
  return [count, steps];
}

function fast(a, limit) {
  const b = a.slice().sort((p, q) => p - q);
  let lo = 0, hi = b.length - 1, count = 0, steps = 0;
  while (lo < hi) {
    steps++;
    if (b[lo] + b[hi] <= limit) {
      // b[lo] pairs with every value from lo + 1 up to hi
      count += hi - lo;
      lo++;
    } else {
      hi--;
    }
  }
  return [count, steps];
}

// a fixed pseudo-random list, so every run is the same
let x = 12345;
const a = [];
for (let k = 0; k < 2000; k++) {
  x = (x * 48271) % 2147483647;
  a.push(x % 1000);
}

console.log("brute:", show(brute(a, 1000)));
console.log("fast: ", show(fast(a, 1000)));
```

```text
brute: (1010107, 1999000)
fast:  (1010107, 1999)
```

````

On the same 2,000 numbers, trying every pair makes 1,999,000 comparisons, and the scan makes 1,999. The sort adds about 22,000 steps (2,000 values, 11 levels), so the whole solution is about 24,000 steps, some 80 times fewer, and the gap grows with n. Both give 1,010,107 pairs.

Two details are easy to get wrong. The answer counts pairs of **positions**, so equal values are fine: `[5, 5, 5, 5]` with T = 10 makes 6 pairs, as 3 + 2 + 1. And the count itself can be large: at n = 100,000 it can reach 4,999,950,000, which is more than a 32-bit integer holds, so a Java or C++ solution needs a 64-bit counter.

Now the check. The test below runs the scan, and a copy with one deliberate slip, against the brute force on 500 small random lists (up to 8 values, each below 10, with T up to 18). The random numbers come from a fixed generator, so the run is the same every time.

````carousel

```python
# Trust a fast solution only after it agrees with a slow, obvious one on
# many small random inputs. The generator is fixed, so the run repeats.
def brute(a, t):
    n = len(a)
    return sum(1 for i in range(n) for j in range(i + 1, n)
               if a[i] + a[j] <= t)


def fast(a, t, strict=False):
    # strict=True is a deliberate slip: "<" where "<=" belongs
    b = sorted(a)
    lo, hi, count = 0, len(b) - 1, 0
    while lo < hi:
        total = b[lo] + b[hi]
        if total < t if strict else total <= t:
            count += hi - lo
            lo += 1
        else:
            hi -= 1
    return count


state = 7


def draw(m):
    global state
    state = state * 48271 % 2147483647
    return state % m


def random_case():
    n = 1 + draw(8)
    return [draw(10) for _ in range(n)], draw(19)


ok = bad = 0
first = None
for k in range(500):
    a, t = random_case()
    if fast(a, t) == brute(a, t):
        ok += 1
    if fast(a, t, strict=True) != brute(a, t):
        bad += 1
        first = first or (k, a, t, brute(a, t), fast(a, t, strict=True))

print(f"correct version: {ok} of 500 cases agree with brute force")
print(f"slipped version: {bad} of 500 cases disagree")
k, a, t, want, got = first
print(f"first one, case {k}: a = {a}, T = {t}, want {want}, got {got}")
```

```text
correct version: 500 of 500 cases agree with brute force
slipped version: 151 of 500 cases disagree
first one, case 1: a = [4, 6, 1, 0, 2, 7], T = 9, want 12, got 11
```

<!-- slide -->

```javascript
// Trust a fast solution only after it agrees with a slow, obvious one on
// many small random inputs. The generator is fixed, so the run repeats.
const show = (r) => "[" + r.join(", ") + "]";

function brute(a, t) {
  let count = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = i + 1; j < a.length; j++) {
      if (a[i] + a[j] <= t) count++;
    }
  }
  return count;
}

function fast(a, t, strict = false) {
  // strict = true is a deliberate slip: "<" where "<=" belongs
  const b = a.slice().sort((p, q) => p - q);
  let lo = 0, hi = b.length - 1, count = 0;
  while (lo < hi) {
    const total = b[lo] + b[hi];
    if (strict ? total < t : total <= t) {
      count += hi - lo;
      lo++;
    } else {
      hi--;
    }
  }
  return count;
}

let state = 7;
function draw(m) {
  state = (state * 48271) % 2147483647;
  return state % m;
}

function randomCase() {
  const n = 1 + draw(8);
  const a = [];
  for (let i = 0; i < n; i++) a.push(draw(10));
  return [a, draw(19)];
}

let ok = 0, bad = 0, first = null;
for (let k = 0; k < 500; k++) {
  const [a, t] = randomCase();
  if (fast(a, t) === brute(a, t)) ok++;
  if (fast(a, t, true) !== brute(a, t)) {
    bad++;
    first = first || [k, a, t, brute(a, t), fast(a, t, true)];
  }
}

console.log(`correct version: ${ok} of 500 cases agree with brute force`);
console.log(`slipped version: ${bad} of 500 cases disagree`);
const [k, a, t, want, got] = first;
const where = `a = ${show(a)}, T = ${t}`;
console.log(`first one, case ${k}: ${where}, want ${want}, got ${got}`);
```

```text
correct version: 500 of 500 cases agree with brute force
slipped version: 151 of 500 cases disagree
first one, case 1: a = [4, 6, 1, 0, 2, 7], T = 9, want 12, got 11
```

````

The correct scan agrees with the brute force on all 500 cases. The slipped copy, `<` where `<=` belongs, loses every pair whose sum is exactly T, and the random test finds it on the second case it tries. Small values make a sum equal to T common, which is why small random inputs are such good detectors, and why the two samples in a statement, which are chosen to be readable, so often miss this kind of slip.

## Problem 2: making every height equal

> Heights h₀ … hₙ₋₁. One move changes one height by 1, up or down. What is the fewest moves that make all the heights equal? n is up to 100,000 and the heights up to 10⁹.

**Brute force.** The target has to be somewhere between the smallest and the largest height, so try every one and add up the distances: O(n · range). With heights up to 10⁹, that is hopeless.

**What it repeats.** It recomputes the total for each target from scratch, but the total changes in a very regular way. Sort the heights and pair them from the outside in: the smallest with the largest, the next smallest with the next largest, and so on. For any target t, the two heights of a pair cost at least their gap to bring to t: |a − t| + |b − t| ≥ b − a, with equality exactly when t lies between a and b. The middle value lies between every pair, so it reaches that lower bound for every pair at once. The best total is therefore the sum of the gaps of the pairs, and the target is the **median**.

For the heights 1, 4, 4, 7, 9 the pairs are (1, 9) and (4, 7), with gaps 8 and 3, and the middle 4 costs nothing: 8 + 3 = 11 moves. With an even number of heights, any target between the two middle values costs the same, because moving the target away from one middle value moves it toward the other.

<!-- play: median-lab -->
````carousel

```python
# Fewest +1 / -1 moves to make every height equal. Slow: try every
# target height. Fast: sort and aim at the middle value (the median).
def cost(a, target):
    return sum(abs(v - target) for v in a)


def slow(a):
    best = min(range(min(a), max(a) + 1), key=lambda t: cost(a, t))
    return best, cost(a, best)


def fast(a):
    middle = sorted(a)[len(a) // 2]
    return middle, cost(a, middle)


for a in ([7, 1, 9, 4, 4], [2, 10, 4, 8], [1, 1, 1, 1000]):
    print(a, "slow:", slow(a), "fast:", fast(a))

# The average is not the right target: one huge height drags it away.
a = [1, 1, 1, 1000]
mean = round(sum(a) / len(a))
print("mean target", mean, "costs", cost(a, mean), "instead of", cost(a, 1))
```

```text
[7, 1, 9, 4, 4] slow: (4, 11) fast: (4, 11)
[2, 10, 4, 8] slow: (4, 12) fast: (8, 12)
[1, 1, 1, 1000] slow: (1, 999) fast: (1, 999)
mean target 251 costs 1499 instead of 999
```

<!-- slide -->

```javascript
// Fewest +1 / -1 moves to make every height equal. Slow: try every
// target height. Fast: sort and aim at the middle value (the median).
const show = (r) => "[" + r.join(", ") + "]";
const cost = (a, target) =>
  a.reduce((sum, v) => sum + Math.abs(v - target), 0);

function slow(a) {
  let best = Math.min(...a);
  for (let t = best; t <= Math.max(...a); t++) {
    if (cost(a, t) < cost(a, best)) best = t;
  }
  return `(${best}, ${cost(a, best)})`;
}

function fast(a) {
  const sorted = a.slice().sort((p, q) => p - q);
  const middle = sorted[Math.floor(a.length / 2)];
  return `(${middle}, ${cost(a, middle)})`;
}

for (const a of [[7, 1, 9, 4, 4], [2, 10, 4, 8], [1, 1, 1, 1000]]) {
  console.log(show(a), "slow:", slow(a), "fast:", fast(a));
}

// The average is not the right target: one huge height drags it away.
const a = [1, 1, 1, 1000];
const mean = Math.round(a.reduce((s, v) => s + v, 0) / a.length);
console.log("mean target", mean, "costs", cost(a, mean), "instead of",
  cost(a, 1));
```

```text
[7, 1, 9, 4, 4] slow: (4, 11) fast: (4, 11)
[2, 10, 4, 8] slow: (4, 12) fast: (8, 12)
[1, 1, 1, 1000] slow: (1, 999) fast: (1, 999)
mean target 251 costs 1499 instead of 999
```

````

The slow and the fast version agree on the cost. For the four heights 2, 10, 4, 8 they name different targets, 4 and 8, because every target from 4 to 8 costs 12 moves. The last line shows why the average is the wrong idea: for 1, 1, 1, 1000 the average, rounded, is 251 and costs 1,499 moves, while the median, 1, costs 999. One huge height drags the average, and the median is not moved by a small share of extreme values.

The solution is O(n log n), dominated by the sort. (Finding the middle value without sorting everything comes in a later lecture, with quick sort's partition.)

## Problem 3: the wave array

> Rearrange the numbers so that a₀ ≥ a₁ ≤ a₂ ≥ a₃ ≤ … Among all such arrangements, return the smallest one in dictionary order.

**The word that decides.** One pass that swaps any neighbours in the wrong order can make *a* wave in O(n), but the statement asks for the **smallest in dictionary order**, and that is a request for sorted order. Sorted, the list is the smallest possible arrangement; the wave rule then forces the least change to it. In a wave the first value must be at least the second, so the first position needs a partner no larger than itself. With all values different it cannot hold the smallest value, and the smallest it can hold is the second smallest. The first pair of the sorted list therefore swaps, and so does each next pair, so that every even position holds the larger of its pair and every odd position the smaller. (With equal values a swap changes nothing, and the same rule still holds.)

So: sort, then swap positions (0, 1), (2, 3), (4, 5), and so on. If the count is odd, the last value stays. O(n log n).

````carousel

```python
# Rearrange into a wave: a0 >= a1 <= a2 >= a3 <= ..., and among all waves
# return the smallest list in dictionary order. Sort, then swap neighbours.
from itertools import permutations


def wave(a):
    b = sorted(a)
    for i in range(0, len(b) - 1, 2):
        b[i], b[i + 1] = b[i + 1], b[i]
    return b


def is_wave(b):
    return all((b[i] >= b[i + 1]) if i % 2 == 0 else (b[i] <= b[i + 1])
               for i in range(len(b) - 1))


def smallest_wave(a):
    # try every order: fine for a handful of values, hopeless beyond ~10
    return list(min(p for p in permutations(a) if is_wave(p)))


for a in ([1, 2, 3, 4], [5, 1, 3, 2, 2], [4, 4, 4], [9, 8, 7, 1, 2, 3]):
    mine, check = wave(a), smallest_wave(a)
    agrees = mine == check
    print(f"{str(a):18} -> {str(mine):18} brute force agrees: {agrees}")
```

```text
[1, 2, 3, 4]       -> [2, 1, 4, 3]       brute force agrees: True
[5, 1, 3, 2, 2]    -> [2, 1, 3, 2, 5]    brute force agrees: True
[4, 4, 4]          -> [4, 4, 4]          brute force agrees: True
[9, 8, 7, 1, 2, 3] -> [2, 1, 7, 3, 9, 8] brute force agrees: True
```

<!-- slide -->

```javascript
// Rearrange into a wave: a0 >= a1 <= a2 >= a3 <= ..., and among all waves
// return the smallest list in dictionary order. Sort, then swap neighbours.
const show = (r) => "[" + r.join(", ") + "]";

function wave(a) {
  const b = a.slice().sort((p, q) => p - q);
  for (let i = 0; i + 1 < b.length; i += 2) {
    [b[i], b[i + 1]] = [b[i + 1], b[i]];
  }
  return b;
}

function isWave(b) {
  for (let i = 0; i + 1 < b.length; i++) {
    if (i % 2 === 0 ? b[i] < b[i + 1] : b[i] > b[i + 1]) return false;
  }
  return true;
}

function* orders(a) {
  if (a.length <= 1) { yield a; return; }
  for (let i = 0; i < a.length; i++) {
    const rest = [...a.slice(0, i), ...a.slice(i + 1)];
    for (const tail of orders(rest)) yield [a[i], ...tail];
  }
}

function before(p, q) {
  for (let i = 0; i < p.length; i++) {
    if (p[i] !== q[i]) return p[i] < q[i];
  }
  return false;
}

function smallestWave(a) {
  // try every order: fine for a handful of values, hopeless beyond ~10
  let best = null;
  for (const p of orders(a)) {
    if (isWave(p) && (best === null || before(p, best))) best = p;
  }
  return best;
}

const cases = [[1, 2, 3, 4], [5, 1, 3, 2, 2], [4, 4, 4],
  [9, 8, 7, 1, 2, 3]];
for (const a of cases) {
  const mine = wave(a);
  const agrees = show(mine) === show(smallestWave(a));
  console.log(show(a).padEnd(18), "->", show(mine).padEnd(18),
    "brute force agrees:", agrees ? "True" : "False");
}
```

```text
[1, 2, 3, 4]       -> [2, 1, 4, 3]       brute force agrees: True
[5, 1, 3, 2, 2]    -> [2, 1, 3, 2, 5]    brute force agrees: True
[4, 4, 4]          -> [4, 4, 4]          brute force agrees: True
[9, 8, 7, 1, 2, 3] -> [2, 1, 7, 3, 9, 8] brute force agrees: True
```

````

Each of these results is also checked against a brute force that tries every order of the list and keeps the smallest wave. That is only possible for a handful of values (six values have 720 orders, twelve have 479,001,600), which is the point of using it as a checker and not as the solution.

## Problem 4: the largest product of three

> Given n numbers, positive, zero or negative, find the largest product of any three of them (at different positions). n is up to 10⁶.

**Brute force.** Three nested loops: n³. **What it repeats.** It tries triples that obviously cannot win. The best product uses the largest values, with one twist: two negative numbers multiply to a positive. So the answer is one of two candidates, and no others:

- the three largest values, or
- the two smallest values (the most negative) and the largest.

Sorting gives both candidates at once: the answer is the larger of `b[−1] × b[−2] × b[−3]` and `b[0] × b[1] × b[−1]`. At n = 10⁶ that is fine, and for a still tighter limit, one pass can keep the three largest and the two smallest, in O(n) with no sort.

````carousel

```python
# Largest product of any three values. Two negatives make a positive,
# so the answer is either the three largest, or the two smallest and
# the largest.
from itertools import combinations
from math import prod


def brute(a):
    return max(prod(c) for c in combinations(a, 3))


def by_sorting(a):
    b = sorted(a)
    return max(b[-1] * b[-2] * b[-3], b[0] * b[1] * b[-1])


def one_pass(a):
    # the three largest, big[0] the largest; the two smallest
    big = [float("-inf")] * 3
    small = [float("inf")] * 2
    for x in a:
        if x > big[0]:
            big = [x, big[0], big[1]]
        elif x > big[1]:
            big = [big[0], x, big[1]]
        elif x > big[2]:
            big[2] = x
        if x < small[0]:
            small = [x, small[0]]
        elif x < small[1]:
            small[1] = x
    return max(big[0] * big[1] * big[2], small[0] * small[1] * big[0])


cases = ([1, 2, 3, 4], [-10, -10, 1, 3, 2], [-5, -4, -3, -2],
         [0, -1, -2, 5])
for a in cases:
    print(f"{str(a):20} brute {brute(a):4}  sorted {by_sorting(a):4}"
          f"  one pass {one_pass(a):4}")
```

```text
[1, 2, 3, 4]         brute   24  sorted   24  one pass   24
[-10, -10, 1, 3, 2]  brute  300  sorted  300  one pass  300
[-5, -4, -3, -2]     brute  -24  sorted  -24  one pass  -24
[0, -1, -2, 5]       brute   10  sorted   10  one pass   10
```

<!-- slide -->

```javascript
// Largest product of any three values. Two negatives make a positive,
// so the answer is either the three largest, or the two smallest and
// the largest.
const show = (r) => "[" + r.join(", ") + "]";

function brute(a) {
  let best = -Infinity;
  for (let i = 0; i < a.length; i++) {
    for (let j = i + 1; j < a.length; j++) {
      for (let k = j + 1; k < a.length; k++) {
        best = Math.max(best, a[i] * a[j] * a[k]);
      }
    }
  }
  return best;
}

function bySorting(a) {
  const b = a.slice().sort((p, q) => p - q);
  const n = b.length;
  return Math.max(b[n - 1] * b[n - 2] * b[n - 3], b[0] * b[1] * b[n - 1]);
}

function onePass(a) {
  // three largest, big[0] the largest; two smallest, small[0] the least
  let big = [-Infinity, -Infinity, -Infinity];
  let small = [Infinity, Infinity];
  for (const x of a) {
    if (x > big[0]) big = [x, big[0], big[1]];
    else if (x > big[1]) big = [big[0], x, big[1]];
    else if (x > big[2]) big[2] = x;
    if (x < small[0]) small = [x, small[0]];
    else if (x < small[1]) small[1] = x;
  }
  return Math.max(big[0] * big[1] * big[2], small[0] * small[1] * big[0]);
}

const cases = [[1, 2, 3, 4], [-10, -10, 1, 3, 2], [-5, -4, -3, -2],
  [0, -1, -2, 5]];
for (const a of cases) {
  const pad = (v) => String(v).padStart(4);
  console.log(show(a).padEnd(20), "brute", pad(brute(a)),
    " sorted", pad(bySorting(a)), " one pass", pad(onePass(a)));
}
```

```text
[1, 2, 3, 4]         brute   24  sorted   24  one pass   24
[-10, -10, 1, 3, 2]  brute  300  sorted  300  one pass  300
[-5, -4, -3, -2]     brute  -24  sorted  -24  one pass  -24
[0, -1, -2, 5]       brute   10  sorted   10  one pass   10
```

````

The cases that catch beginners are all in the output: a list with two big negatives (−10, −10, 1, 3, 2 gives 300, not 3 × 2 × 1 = 6), a list of only negatives (the best product is of the three negatives closest to zero, −24, and the other candidate, −40, is worse), and a zero (0, −1, −2, 5 gives 10 from the two negatives and the 5). The sorted and the one-pass versions agree with the brute force everywhere.

## Problem 5: the sum of differences over all subsets

> For every non-empty subset of the list, take (largest − smallest), and add them up. Print the sum modulo 10⁹ + 7. n is up to 10⁵ and the values up to 10⁹.

**Brute force.** List the 2ⁿ − 1 subsets: fine for 12 values (4,095 subsets), impossible for 100,000 (a number with about 30,000 digits). **What it repeats.** It builds each subset only to throw away everything but its largest and smallest value. So ask directly: *in how many subsets is this value the largest, and in how many the smallest?*

Sort the list and treat positions as distinct, so equal values are told apart by position. The value at position i is the largest of a subset exactly when i is the highest position in it, so the rest of the subset is any set of the i positions before it: **2ⁱ** subsets. It is the smallest exactly when i is the lowest position, and the rest is any set of the n − 1 − i positions after it: **2ⁿ⁻¹⁻ⁱ** subsets. So

total = Σ b[i] × (2ⁱ − 2ⁿ⁻¹⁻ⁱ)

For the list 1, 2, 3 this is 1 × (1 − 4) + 2 × (2 − 2) + 3 × (4 − 1) = −3 + 0 + 9 = 6, and listing the seven subsets, 0 + 0 + 0 + 1 + 2 + 1 + 2, also gives 6.

<!-- play: subset-roles -->
````carousel

```python
# Sum of (largest - smallest) over every non-empty subset, mod 10^9 + 7.
# After sorting, b[i] is the largest of 2^i subsets (it may take any of
# the i values before it) and the smallest of 2^(n-1-i) subsets.
MOD = 10**9 + 7


def brute(a):
    n, total = len(a), 0
    for mask in range(1, 1 << n):
        chosen = [a[i] for i in range(n) if mask >> i & 1]
        total += max(chosen) - min(chosen)
    return total % MOD


def fast(a):
    b = sorted(a)
    n, total = len(b), 0
    power = [1] * n
    for i in range(1, n):
        power[i] = power[i - 1] * 2 % MOD
    for i in range(n):
        total += b[i] * (power[i] - power[n - 1 - i])
    return total % MOD


for a in ([1, 2, 3], [4, 4, 4], [5, 1, 9, 2, 2, 7]):
    print(a, "brute", brute(a), "fast", fast(a))

# 100,000 values means 2^100000 subsets: only the formula can answer
x, big = 99, []
for _ in range(100_000):
    x = x * 48271 % 2147483647
    big.append(x % 10**9)
print("n = 100,000:", fast(big))
```

```text
[1, 2, 3] brute 6 fast 6
[4, 4, 4] brute 0 fast 0
[5, 1, 9, 2, 2, 7] brute 330 fast 330
n = 100,000: 753622359
```

<!-- slide -->

```javascript
// Sum of (largest - smallest) over every non-empty subset, mod 10^9 + 7.
// After sorting, b[i] is the largest of 2^i subsets (it may take any of
// the i values before it) and the smallest of 2^(n-1-i) subsets.
const MOD = 10n ** 9n + 7n;
const show = (r) => "[" + r.join(", ") + "]";

function brute(a) {
  const n = a.length;
  let total = 0;
  for (let mask = 1; mask < 1 << n; mask++) {
    const chosen = a.filter((_, i) => (mask >> i) & 1);
    total += Math.max(...chosen) - Math.min(...chosen);
  }
  return total % 1000000007;
}

function fast(a) {
  const b = a.slice().sort((p, q) => p - q);
  const n = b.length;
  const power = new Array(n).fill(1n);
  for (let i = 1; i < n; i++) power[i] = (power[i - 1] * 2n) % MOD;
  let total = 0n;
  for (let i = 0; i < n; i++) {
    total += BigInt(b[i]) * (power[i] - power[n - 1 - i]);
  }
  return ((total % MOD) + MOD) % MOD;
}

for (const a of [[1, 2, 3], [4, 4, 4], [5, 1, 9, 2, 2, 7]]) {
  console.log(show(a), "brute", brute(a), "fast", String(fast(a)));
}

// 100,000 values means 2^100000 subsets: only the formula can answer
let x = 99;
const big = [];
for (let k = 0; k < 100000; k++) {
  x = (x * 48271) % 2147483647;
  big.push(x % 1000000000);
}
console.log("n = 100,000:", String(fast(big)));
```

```text
[1, 2, 3] brute 6 fast 6
[4, 4, 4] brute 0 fast 0
[5, 1, 9, 2, 2, 7] brute 330 fast 330
n = 100,000: 753622359
```

````

The powers of two come from one running loop, taken modulo 10⁹ + 7 as they grow. Two things need care. The terms 2ⁱ − 2ⁿ⁻¹⁻ⁱ are negative for the small values, so take the remainder at the end in a way that gives a non-negative result: Python's `%` already does, JavaScript's does not, so add the modulus back. And each term is a value up to 10⁹ times a number up to 10⁹ + 7, about 10¹⁸: that fits a 64-bit integer, but not a JavaScript number, which is why the JavaScript version uses `BigInt`. For the 100,000 pseudo-random values, the answer is 753,622,359, from a loop of 100,000 steps and a sort, where listing the subsets would never finish.

## When sorting is the wrong tool

> Prices of a stock on n days. You buy on one day and sell on a **later** day. What is the largest profit (0 if every trade loses)?

Everything so far began with a sort, and sorting is tempting here: the largest price minus the smallest looks like the answer. It is not, because the question depends on **order**, and a sort throws the order away. Sorted, the prices lose the one fact that matters: which came first.

````carousel

```python
# The biggest gain from buying on one day and selling on a LATER day.
# Sorting is tempting (largest minus smallest) but it forgets the order.
def by_sorting(prices):
    b = sorted(prices)
    return b[-1] - b[0]


def by_carrying(prices):
    lowest, best = prices[0], 0
    for p in prices[1:]:
        best = max(best, p - lowest)
        lowest = min(lowest, p)
    return best


def brute(prices):
    n = len(prices)
    return max([0] + [prices[j] - prices[i]
                      for i in range(n) for j in range(i + 1, n)])


for prices in ([7, 1, 5, 3, 6, 4], [7, 6, 4, 3, 1], [2, 4, 1, 8]):
    print(f"{str(prices):18} sort {by_sorting(prices):2}  "
          f"carry {by_carrying(prices):2}  brute {brute(prices):2}")
```

```text
[7, 1, 5, 3, 6, 4] sort  6  carry  5  brute  5
[7, 6, 4, 3, 1]    sort  6  carry  0  brute  0
[2, 4, 1, 8]       sort  7  carry  7  brute  7
```

<!-- slide -->

```javascript
// The biggest gain from buying on one day and selling on a LATER day.
// Sorting is tempting (largest minus smallest) but it forgets the order.
const show = (r) => "[" + r.join(", ") + "]";

function bySorting(prices) {
  const b = prices.slice().sort((p, q) => p - q);
  return b[b.length - 1] - b[0];
}

function byCarrying(prices) {
  let lowest = prices[0], best = 0;
  for (const p of prices.slice(1)) {
    best = Math.max(best, p - lowest);
    lowest = Math.min(lowest, p);
  }
  return best;
}

function brute(prices) {
  let best = 0;
  for (let i = 0; i < prices.length; i++) {
    for (let j = i + 1; j < prices.length; j++) {
      best = Math.max(best, prices[j] - prices[i]);
    }
  }
  return best;
}

const cases = [[7, 1, 5, 3, 6, 4], [7, 6, 4, 3, 1], [2, 4, 1, 8]];
for (const prices of cases) {
  const pad = (v) => String(v).padStart(2);
  console.log(show(prices).padEnd(18), "sort", pad(bySorting(prices)),
    " carry", pad(byCarrying(prices)), " brute", pad(brute(prices)));
}
```

```text
[7, 1, 5, 3, 6, 4] sort  6  carry  5  brute  5
[7, 6, 4, 3, 1]    sort  6  carry  0  brute  0
[2, 4, 1, 8]       sort  7  carry  7  brute  7
```

````

On 7, 1, 5, 3, 6, 4 sorting says 6 (7 − 1, but the 7 comes before the 1) and the true answer is 5. On the falling prices 7, 6, 4, 3, 1 sorting says 6 where the real answer is 0. On 2, 4, 1, 8 the two happen to agree, which is how this mistake survives a weak test. The right move is the one from the prefix-sum lectures: one pass, carrying the lowest price seen so far, and at each day asking what selling today would earn. O(n), no sort.

The question to ask before any sort is: **does the answer depend on where a value is, or only on which values there are?** If only on which values (repeats, the closest pair, the median, the smallest arrangement), sorting is safe. If it depends on position ("later", "adjacent in the original list", "the index of"), do not sort the values; carry a value forward, or sort the indices and keep the positions.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| A problem with a limit on n | Price the brute force first | Start coding the clever idea |
| n up to 10⁵ and a pair question | Sort, then scan from both ends | Two nested loops: 4,999,950,000 steps |
| Values only up to about 100 | A counting array | A sort you do not need |
| Counting pairs | A 64-bit counter | A 32-bit one: the count can pass 4 × 10⁹ |
| A sum equal to the limit | Test `<=` and look at the case where the sum equals T | Trust two samples |
| Equal heights | Aim at the median | Aim at the average |
| Even count, equal heights | Any target between the two middle values | Argue about which middle value |
| Largest product of three | Compare two candidates, including the two smallest | Take only the three largest |
| The answer depends on order | Carry a value forward | Sort first |
| Sum over all subsets | Count each value's roles | List the subsets |
| A modulus with a negative term | Add the modulus back before the final `%` in JavaScript | Print a negative remainder |
| Products near 10¹⁸ | `BigInt` in JavaScript, 64-bit in Java and C++ | A plain JavaScript number |
| The fast version has passed the samples | Run it against the brute force on small random inputs | Submit |

## Cheat sheet

| When you see | Think |
|---|---|
| n ≤ 10⁵ and "pairs" | Sort, two pointers: O(n log n) |
| Small values (≤ about 10⁶) and a large n | Counting array, running totals |
| n ≤ 5,000 | Every pair is allowed: write it first |
| The fewest unit changes to make all equal | Median of the values |
| The smallest arrangement | Sort, then adjust the least: swap pairs for a wave |
| The largest product of k numbers with negatives | Both ends of the sorted list |
| Every subset, n large | Sort, then 2ⁱ and 2ⁿ⁻¹⁻ⁱ for each value |
| "Later", "after", "before" | Position matters: do not sort; carry forward |
| Sums under 10¹⁸ in JavaScript | `BigInt`; take `%` after each step |
| A fast solution you do not trust | Brute force beside it, on small random inputs |

## Real-world examples

- **Performance budgets are decided early.** Teams that run a job over millions of records choose the method from the size of the data before writing it, and a loop that compares every record with every other is the classic thing that is fine at 1,000 records and stalls at a million. The limits in a problem statement are the same decision made for you.
- **Medians in monitoring.** Dashboards for response times report the median and percentiles (p50, p95, p99), not only the average, because a few very slow requests drag an average up and say little about a typical visit. It is the same reason the median beat the average on the heights 1, 1, 1, 1000.
- **Differential testing.** A fast routine is checked against a slow, trusted one on a stream of generated inputs: a new query planner against a plain scan, an optimised function against the textbook version. The brute force you write in step 2 of the routine is that trusted version.
- **Competitive programming judges.** Contest and online-assessment judges set the limits so that the intended complexity passes and the next slower one does not, which is why the USACO Guide teaches a table from the input size to the complexity that fits.
- **Pairing from the outside in** appears in the median argument above and in every two-pointer scan: a sorted list lets you reason about the smallest and the largest together.

## Practice

### 1. Read the limits

A problem gives n ≤ 3,000 and values up to 10⁹, and asks for the number of pairs with a sum at most T. Which of "every pair", "sort and scan" and "a counting array" fit the budget of 10⁸ steps, and which one would you write first?

<details>
<summary>Answer</summary>

Every pair: 3,000 × 2,999 / 2 = **4,498,500** steps, which fits easily. Sort and scan: about 3,000 × 12 + 3,000 = 39,000 (⌈log₂ 3,000⌉ = 12), which fits too. The counting array needs a slot for every value up to 10⁹, so it does not fit. **Write every pair first**: it is the shortest, hardest to get wrong, and fast enough. Sorting is a refinement you only need if the limit were larger.

</details>

### 2. The scan by hand

Count the pairs with a sum at most 9 in `[2, 8, 5, 3, 7]` with the two-pointer scan. Write each look.

<details>
<summary>Answer</summary>

Sorted: `[2, 3, 5, 7, 8]`, with lo = 0 and hi = 4.
1. 2 + 8 = 10 > 9: drop the 8, hi = 3.
2. 2 + 7 = 9 ≤ 9: take hi − lo = 3 pairs ((2, 3), (2, 5), (2, 7)), lo = 1.
3. 3 + 7 = 10 > 9: drop the 7, hi = 2.
4. 3 + 5 = 8 ≤ 9: take hi − lo = 1 pair, lo = 2.

lo = hi, so the scan stops: **4 pairs** in 4 looks. Checking every pair gives the same four: 2 + 3, 2 + 5, 2 + 7 and 3 + 5.

</details>

### 3. Equal heights

(a) What is the fewest moves to make `[4, 12, 7, 5, 9]` all equal, and which target do you use? (b) For `[1, 1, 1, 9]`, compare the median with the average as a target.

<details>
<summary>Answer</summary>

(a) Sorted: `[4, 5, 7, 9, 12]`, the median is 7, and the distances are 3, 2, 0, 2, 5: **12 moves**. As a check with pairs from the outside in: (4, 12) has gap 8 and (5, 9) has gap 4, and 8 + 4 = 12. (b) The median is 1 and costs 0 + 0 + 0 + 8 = **8**. The average is exactly 3 and costs 2 + 2 + 2 + 6 = **12**. The one tall height pulls the average away from where most of the heights are.

</details>

### 4. A wave

Return the smallest wave (a₀ ≥ a₁ ≤ a₂ ≥ …) of `[3, 1, 4, 1, 5, 9]`.

<details>
<summary>Answer</summary>

Sorted: `[1, 1, 3, 4, 5, 9]`. Swap each pair: **`[1, 1, 4, 3, 9, 5]`**. Check the wave: 1 ≥ 1, 1 ≤ 4, 4 ≥ 3, 3 ≤ 9, 9 ≥ 5. It is the smallest because the third position cannot hold 3: it would need the fourth to be at most 3, and every value left (4, 5, 9) is larger.

</details>

### 5. The largest product of three

Find it for (a) `[-6, -5, 1, 2, 3]` and (b) `[-6, -5, -4, -3]`.

<details>
<summary>Answer</summary>

(a) Candidates: the three largest, 1 × 2 × 3 = 6, and the two smallest with the largest, (−6) × (−5) × 3 = **90**. (b) Candidates: the three largest, (−3) × (−4) × (−5) = **−60**, and (−6) × (−5) × (−3) = −90. All products here are negative, so the best is the one closest to zero: −60.

</details>

### 6. Sorting or not

Prices `[3, 8, 2, 9, 1]`: buy on one day, sell on a later day. What do "largest minus smallest" and the correct method give?

<details>
<summary>Answer</summary>

Largest minus smallest is 9 − 1 = **8**, but the 1 comes after the 9, so that trade does not exist. Carrying the lowest price so far: after 3 the best is 0; at 8, 8 − 3 = 5; at 2 the lowest becomes 2; at 9, 9 − 2 = 7; at 1 nothing improves. The answer is **7** (buy at 2, sell at 9).

</details>

### 7. The roles of a value

Use the formula to find the sum of (largest − smallest) over all subsets of `[1, 3, 4]`, and check by listing the subsets.

<details>
<summary>Answer</summary>

The list is sorted and n = 3. The terms are 1 × (2⁰ − 2²) = −3, 3 × (2¹ − 2¹) = 0 and 4 × (2² − 2⁰) = 12, which add up to **9**. The seven subsets give: {1}, {3}, {4} contribute 0; {1, 3} gives 2; {1, 4} gives 3; {3, 4} gives 1; {1, 3, 4} gives 3. 2 + 3 + 1 + 3 = 9.

</details>

> [!check]
> - I can read the size of the input and the values and say which approaches fit
> - I can price a brute force, and say what it repeats
> - I can count pairs under a limit by sorting and scanning from both ends, and explain why each look moves a pointer
> - I can explain why the median is the best single target, and when the average is wrong
> - I can build the smallest wave array and the largest product of three, including negatives
> - I can sum over all subsets by counting each value's roles, and take the modulus safely
> - I can test a fast solution against a slow one on small random inputs
> - I can tell when sorting destroys the information the problem needs

## Project: a problem-solving lab

1. Write a function `plan(n, top, queries)` that returns the approaches that fit the budget of 10⁸ steps for three problems of your choice (a pair question, a range-sum question and a "best so far" question). Print it for six sets of limits.
2. Write a general `stress(brute, fast, make_case, rounds)` that stops at the first disagreement and prints the input and both answers. Use it on all five problems of this lecture, and then plant a bug in each fast version to see that it is caught.
3. Count steps, not seconds, for the pair problem at n = 1,000, 10,000 and 100,000, for the brute force and for sort-and-scan. How does the ratio grow?
4. For the heights problem, check on 1,000 random lists that the median's cost equals the sum of the outside-in gaps. Then find a list where the average, rounded, is not a best target, and one where it is.
5. Make the wave array by a single pass that swaps neighbours in the wrong order. Use your stress test to show it always makes a valid wave, and that it is sometimes not the smallest one.
6. Take three problems from earlier lectures (Good Pair, Closest MinMax, Count Close Pairs) and write, for each, a three-line card: the limits, the brute force and its cost, the move that removes the repetition.

## Interview questions

> [!interview] "You get a problem with n up to 10⁵. How do you decide on an approach?"
> I read the limits first: n up to 10⁵ means about 10⁸ steps allows O(n log n) and not O(n²). Then I write the brute force in my head and price it. If it is too slow I ask what it repeats, and match that to a move: a sort when order or neighbours help, prefix sums for repeated range queries, a carried value for "best so far", a counting array if the values are small. I say the complexity before I code, then test the fast version against the brute force on small random inputs.

> [!interview] "Make all the elements of an array equal with the fewest +1 or −1 moves."
> The target is the median: sort and take the middle value. Pair the smallest with the largest, the second smallest with the second largest, and so on; each pair needs at least its gap, and the median lies inside every pair, so it reaches that bound for all pairs at once. The cost is the sum of the gaps. O(n log n), or O(n) on average with a selection algorithm. The average is wrong because an outlier moves it, and for an even count any value between the two middle values works.

> [!interview] "Find the largest product of three numbers in an array that may contain negatives."
> Two negatives make a positive, so the answer is the larger of the product of the three largest and the product of the two smallest and the largest. Sort for O(n log n), or one pass tracking the three largest and two smallest for O(n). Mention the all-negative case, where the three largest (closest to zero) are best, and zeros.

> [!interview] "How do you check a clever solution when you cannot see the judge's tests?"
> Write the slow, obviously correct version, and compare the two on many small random inputs, with small values so ties and equal sums come up often. Print the first input that differs. Then try the edges by hand: one element, all equal, all negative, the largest allowed values. A fixed random seed makes a failure repeatable.

## Quiz

1. n ≤ 200,000 and the values go up to 10⁹. You must count the pairs with a sum at most T. Which approach fits?
   - A) Every pair
   - B) A counting array with one slot for every possible value
   - C) Sort, then scan from both ends
   - D) Three nested loops
2. What is the largest number of comparisons the two-pointer scan makes on n sorted values?
   - A) n − 1
   - B) n log₂ n
   - C) n(n − 1) / 2
   - D) 2n
3. The heights are `[1, 1, 1, 9]`. What is the fewest moves to make them equal?
   - A) 12
   - B) 8
   - C) 9
   - D) 0
4. What is the smallest wave arrangement (a₀ ≥ a₁ ≤ a₂ ≥ a₃) of `[4, 3, 2, 1]`?
   - A) `[1, 2, 3, 4]`
   - B) `[2, 1, 4, 3]`
   - C) `[4, 1, 3, 2]`
   - D) `[3, 1, 4, 2]`
5. What is the largest product of three of `[-4, -3, 1, 2]`?
   - A) 24
   - B) −6
   - C) 6
   - D) −24
6. Which problem should you not start by sorting the values?
   - A) Count the pairs with a sum at most T
   - B) Find the largest gain a[j] − a[i] with i < j
   - C) Find the smallest difference between any two values
   - D) Check whether any value appears twice

<details>
<summary>Show Answer Key</summary>

1. **C**: every pair is about 2 × 10¹⁰ steps, a counting array needs a billion slots, and three nested loops is far worse. Sorting and scanning is about 3.8 million steps.
2. **A**: every look moves a pointer, and the pointers start n − 1 places apart. Sorting is extra.
3. **B**: the median is 1, and the distances are 0, 0, 0 and 8. Aiming at 3, the average, would cost 12.
4. **B**: sorted is `[1, 2, 3, 4]`, and swapping the pairs gives `[2, 1, 4, 3]`, where 2 ≥ 1 ≤ 4 ≥ 3. `[1, 2, 3, 4]` is not a wave.
5. **A**: (−4) × (−3) × 2 = 24. The three largest give only 2 × 1 × (−3) = −6.
6. **B**: "later" means the order matters, and a sort throws it away. The other three depend only on which values there are.

</details>

For more practice, take the full quiz set [Problem solving session: choosing an approach from the constraints](/practice/quiz/choosing-an-approach-from-the-constraints/) (16 questions, each with an explanation).

## Glossary

- **Constraints:** the limits in a statement: the largest n, the size of the values, the number of queries and the time and memory limits.
- **Budget:** the work you can afford, about 10⁸ simple steps for a one-second limit; the constraints are compared against it.
- **Brute force:** the direct solution that tries every possibility. Slow, but short and obviously right, so it is the checker for a faster one.
- **Two pointers (opposite ends):** a pointer at each end of a sorted list, moving toward each other, so a scan takes at most n − 1 looks.
- **Counting array:** an array with one slot per possible value, used to count how often each value occurs instead of sorting.
- **Median:** the middle value of the sorted list; the target that minimises the total distance to all the values.
- **Outlier:** a value far from the rest. It drags the average and barely moves the median.
- **Wave array:** an arrangement with a₀ ≥ a₁ ≤ a₂ ≥ a₃ ≤ …
- **Dictionary order (lexicographic):** compare two lists at the first place they differ.
- **Stress test:** running a fast and a slow solution on many small random inputs and stopping at the first disagreement.
- **Pseudo-oracle:** a second program that computes the same answer in a different way, used to check the first.
- **Modulus:** the divisor, here 10⁹ + 7, for keeping a large answer small.
- **Subset:** a selection of some (or none, or all) of a list's positions; n values have 2ⁿ.

## Practice problems for this lecture

The problem map sets no problem for this day, so these are ours, in the style of an online assessment, easiest first:

| Problem | Level | |
|---|---|---|
| Maximum Product of Three: the largest product of any three values, with negatives and zeros | Beginner | [Solve it now](/practice/code/maximum-product-of-three/) |
| Wave Array: the smallest arrangement in dictionary order with a₀ ≥ a₁ ≤ a₂ ≥ … | Beginner | [Solve it now](/practice/code/wave-array/) |
| Equal Heights: the fewest +1 or −1 moves to make all heights equal, up to 100,000 heights | Intermediate | [Solve it now](/practice/code/equal-heights/) |
| Pairs Under a Limit: count the pairs with a sum at most T among up to 100,000 values | Intermediate | [Solve it now](/practice/code/pairs-under-a-limit/) |
| Sum the Difference: the sum of (largest − smallest) over every subset, modulo 10⁹ + 7 | Advanced | [Solve it now](/practice/code/sum-the-difference/) |

Start with Maximum Product of Three and Wave Array, and keep Sum the Difference for last: it needs the sort, the powers of two and the modulus together. Related problems already on the site use the same moves: [Count Close Pairs](/practice/code/count-close-pairs/), [Pairs Within Budget](/practice/code/pairs-within-budget/), [Best Time to Buy and Sell Stock](/practice/code/best-time-to-buy-and-sell-stock/) and [Closest MinMax](/practice/code/closest-minmax/).

Take the quiz set as well: [Problem solving session: choosing an approach from the constraints](/practice/quiz/choosing-an-approach-from-the-constraints/) (16 questions).

## Go deeper on the site

- [Time Complexity 2](../../02-problem-solving-foundations-1/05-time-complexity-2/README.md): reading the constraints, and the table behind the budget
- [Problems on Arrays](../../02-problem-solving-foundations-1/11-problems-on-arrays/README.md) and the two prefix-sum lectures ([Prefix Sums and Carry Forward 1](../../02-problem-solving-foundations-1/08-prefix-sums-and-carry-forward-1/README.md) and [2](../../02-problem-solving-foundations-1/09-prefix-sums-and-carry-forward-2/README.md)): the moves for ranges and "best so far"
- [Introduction to Sorting](../01-introduction-to-sorting/README.md): sorting as a first step, and keys and comparators
- [Introduction to Hashing](../03-introduction-to-hashing/README.md): the next lecture, the move for values too big to index by
- [Two Pointers](../../05-advanced-dsa-2/04-two-pointers/README.md): the scan from both ends, and the pointers that move together
- Related problems: [Sort by Color](/practice/code/sort-colors/), [First Missing Positive](/practice/code/first-missing-positive/) and [Merge Intervals](/practice/code/merge-intervals/)
- The [problem map](/practice/problem-map/#lecture-18): this lecture's place in the program

## Further reading & sources

- [Time Complexity](https://usaco.guide/bronze/time-comp) (USACO Guide) - the table from the input size to the complexity that fits, at about 10⁸ operations a second.
- [Two Pointers](https://usaco.guide/silver/two-pointers) (USACO Guide) - the opposite-ends method on a sorted array, and why it is linear after the sort.
- [Median](https://en.wikipedia.org/wiki/Median) (Wikipedia) - the median minimises the mean of the absolute deviations, the property behind Problem 2; for an even count the minimiser is not unique.
- [Test oracle](https://en.wikipedia.org/wiki/Test_oracle) (Wikipedia) - checking a program against a second program that computes the same answer in a different way.

## Next

Previous: [Introduction to Sorting](../01-introduction-to-sorting/README.md) · Next: [Introduction to Hashing](../03-introduction-to-hashing/README.md) · Track overview: [Track: Problem Solving Foundations 2](../README.md)
