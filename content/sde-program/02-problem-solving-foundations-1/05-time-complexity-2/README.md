# Time Complexity 2

<!-- hero: complexity -->
**Track 02: Problem Solving Foundations 1 · Lecture 8 of 182 · Day 9** · Prerequisites: [Time Complexity 1](../04-time-complexity-1/README.md) (lecture 7): Big-O, counting loop rounds, logarithms and two pointers

> [!sixty]
> 1. **Space complexity is the extra memory held at the peak.** A fixed handful of variables is O(1); a set, a copy or a slice is O(n). Input and output are counted separately.
> 2. **Recursion's memory is its deepest chain of calls.** Every call waits on the stack until the calls it made return.
> 3. **You can trade memory for time on purpose.** Do it knowingly, and say what you paid.
> 4. **Appending to a list is O(1) amortised.** A capacity that doubles copies rarely enough that n appends cost O(n) in total; one that grows by a constant makes each append O(n).
> 5. **Read the constraints before you write code.** The size of n, the size of the values, the time limit and the memory limit say which complexity to aim for: 256 MB holds about 6 × 10⁷ 32-bit numbers.

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/02-problem-solving-foundations-1/05-time-complexity-2.pdf) (8 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

## Roadmap

The last lecture measured one cost of an algorithm: time. This one adds the second, **memory**, then a way to count costs that are uneven (**amortised analysis**), and puts it all together: reading a problem's constraints and choosing an approach before you write any code.

After this lecture you will be able to:

- tell input, output and extra (auxiliary) space apart, and give an algorithm's space complexity
- count the memory that recursion uses on the call stack
- trade memory for time on purpose, and say what you paid for it
- explain why adding to the end of a list is O(1) even though it sometimes copies the whole list
- prove an amortised bound two ways: add up the total, or keep a "bank account" of saved work
- read the constraints (n, the size of the values, the time limit and the memory limit) and pick the complexity to aim for
- compare two algorithms honestly, including when the smaller Big-O loses

> [!key] Every algorithm pays in time and in memory. Space complexity is the extra memory it holds at its peak; amortised analysis averages an uneven cost over a whole run of operations; and the constraints tell you, before any code, which costs you can afford.

## A story: the report that was killed at 3 a.m.

Picture a team whose nightly job adds up the day's sales from a CSV export. The script reads the whole file into a list, then adds up one column. It runs in a container with a memory limit of 2 GB, and for a year it works.

Then a sales campaign triples the orders. One night the job dies, and the script prints no error at all. The only clue is its exit code, **137**, and the platform's note beside it: **OOMKilled**, out of memory, killed. 137 is 128 + 9: the process received signal 9, `SIGKILL`, which the system sends to a process that goes over its memory limit. There is no warning and no chance to clean up.

The fix changes one thing. The job reads the file one line at a time and keeps a running total. It does exactly as many steps as before, one pass, O(n). But its memory falls from O(n), every row at once, to O(1), one row and a total, and the size of the file no longer matters.

````carousel

```python
# The story's report: add up one column of n rows. How many values does
# each version hold in memory at the same time?


def rows(n):
    for i in range(n):
        yield i % 1000              # one row's value, read as it arrives


def total_after_loading(n):
    values = list(rows(n))          # every row held at once
    return sum(values), len(values)


def total_while_streaming(n):
    total = 0
    for v in rows(n):               # one row held at a time
        total += v
    return total, 1


for n in (1_000, 1_000_000):
    a, held_a = total_after_loading(n)
    b, held_b = total_while_streaming(n)
    print(f"n = {n:>9,}   totals {a:,} and {b:,}")
    print(f"{'':16}held at once: {held_a:,} values vs {held_b}")
```

```text
n =     1,000   totals 499,500 and 499,500
                held at once: 1,000 values vs 1
n = 1,000,000   totals 499,500,000 and 499,500,000
                held at once: 1,000,000 values vs 1
```

<!-- slide -->

```javascript
// The story's report: add up one column of n rows. How many values does
// each version hold in memory at the same time?

function* rows(n) {
  for (let i = 0; i < n; i++) {
    yield i % 1000;                 // one row's value, read as it arrives
  }
}

function totalAfterLoading(n) {
  const values = [...rows(n)];      // every row held at once
  let total = 0;
  for (const v of values) total += v;
  return [total, values.length];
}

function totalWhileStreaming(n) {
  let total = 0;
  // one row held at a time
  for (const v of rows(n)) total += v;
  return [total, 1];
}

const f = (x, w = 0) => x.toLocaleString("en-US").padStart(w);
for (const n of [1_000, 1_000_000]) {
  const [a, heldA] = totalAfterLoading(n);
  const [b, heldB] = totalWhileStreaming(n);
  console.log(`n = ${f(n, 9)}   totals ${f(a)} and ${f(b)}`);
  const held = `held at once: ${f(heldA)} values vs ${heldB}`;
  console.log(`${" ".repeat(16)}${held}`);
}
```

```text
n =     1,000   totals 499,500 and 499,500
                held at once: 1,000 values vs 1
n = 1,000,000   totals 499,500,000 and 499,500,000
                held at once: 1,000,000 values vs 1
```

````

Both versions compute the same total in the same number of steps. One holds a million values at the same time, the other holds one. Time complexity cannot see the difference. **Space complexity** can.

## Space complexity: what counts

Space complexity is the memory an algorithm needs, as a function of the input size n, written in the same Big-O language as time. Its memory falls into three parts:

- **Input space:** the input itself. It is usually not counted, because every algorithm has to receive it.
- **Output space:** the answer. If a function returns a new list of n items, that list needs O(n) whatever the algorithm does, so it is usually stated separately.
- **Extra (auxiliary) space:** everything else the algorithm creates while it runs: variables, copies, sets and dicts, and the call stack. In interviews, "space complexity" means this part unless someone says otherwise.

```mermaid
flowchart LR
  I["Input<br>n values<br>(not counted)"] --> A["Your algorithm<br>extra space: variables,<br>copies, sets, call stack"]
  A --> O["Output<br>(stated separately)"]
```

| Code | Extra space | Why |
|---|---|---|
| A running total, a maximum, two indexes | O(1) | a fixed number of variables, whatever n is |
| A set or dict of the values seen | O(n) | up to one entry per value |
| A copy, a slice, `sorted(a)` / `[...a].sort()` | O(n) | a whole new list |
| An n × n table | O(n²) | n² cells |
| Recursion n calls deep | O(n) | one waiting call per level (next section) |
| Recursion that halves n each call | O(log n) | log n waiting calls at most |

Big-O counts values, not bytes. To check a real memory limit, multiply by the size of one value, and the size depends on the language. A list of ten million distinct integers takes roughly 400 MB in Python (each integer is an object of about 28 bytes, plus an 8-byte slot in the list pointing to it), about 80 MB as a JavaScript array of small whole numbers, and 40 MB as 32-bit integers in C++ or Java.

> [!model] A kitchen. The ingredients you are handed are the input, and the dish you hand back is the output. Space complexity is the counter space you need while you cook: one chopping board whatever the recipe (O(1)), a bowl for every ingredient (O(n)), or a bowl for every pair of ingredients (O(n²)).

## The call stack is memory too

When a function calls another, the first one waits, and its local variables and the place to return to are kept in a **frame** on the **call stack**. A recursion that goes n calls deep keeps n frames at the same time, so it uses O(n) memory even if it never creates a list.

<!-- play: call-stack -->

````carousel

```python
# A recursive call waits on the call stack until the calls it made return.
# The deepest the stack gets is the memory the recursion needs.


def sum_to(n, depth=1):
    """1 + 2 + ... + n, one call per number. Returns (sum, deepest)."""
    if n == 0:
        return 0, depth
    rest, deepest = sum_to(n - 1, depth + 1)
    return n + rest, deepest


def halvings(n, depth=1):
    """How many halvings take n to 1. Returns (count, deepest)."""
    if n <= 1:
        return 0, depth
    rest, deepest = halvings(n // 2, depth + 1)
    return 1 + rest, deepest


for n in (10, 100, 500):
    total, deep = sum_to(n)
    print(f"sum_to({n}) = {total:,}   deepest stack: {deep} calls")
for n in (1_000, 1_000_000, 10**12):
    count, deep = halvings(n)
    print(f"halvings({n:,}) = {count}   deepest stack: {deep} calls")
```

```text
sum_to(10) = 55   deepest stack: 11 calls
sum_to(100) = 5,050   deepest stack: 101 calls
sum_to(500) = 125,250   deepest stack: 501 calls
halvings(1,000) = 9   deepest stack: 10 calls
halvings(1,000,000) = 19   deepest stack: 20 calls
halvings(1,000,000,000,000) = 39   deepest stack: 40 calls
```

<!-- slide -->

```javascript
// A recursive call waits on the call stack until the calls it made return.
// The deepest the stack gets is the memory the recursion needs.

// 1 + 2 + ... + n, one call per number. Returns [sum, deepest].
function sumTo(n, depth = 1) {
  if (n === 0) return [0, depth];
  const [rest, deepest] = sumTo(n - 1, depth + 1);
  return [n + rest, deepest];
}

// How many halvings take n to 1. Returns [count, deepest].
function halvings(n, depth = 1) {
  if (n <= 1) return [0, depth];
  const [rest, deepest] = halvings(Math.floor(n / 2), depth + 1);
  return [1 + rest, deepest];
}

const f = (x) => x.toLocaleString("en-US");
for (const n of [10, 100, 500]) {
  const [total, deep] = sumTo(n);
  console.log(`sum_to(${n}) = ${f(total)}   deepest stack: ${deep} calls`);
}
for (const n of [1_000, 1_000_000, 10 ** 12]) {
  const [count, deep] = halvings(n);
  const stack = `deepest stack: ${deep} calls`;
  console.log(`halvings(${f(n)}) = ${count}   ${stack}`);
}
```

```text
sum_to(10) = 55   deepest stack: 11 calls
sum_to(100) = 5,050   deepest stack: 101 calls
sum_to(500) = 125,250   deepest stack: 501 calls
halvings(1,000) = 9   deepest stack: 10 calls
halvings(1,000,000) = 19   deepest stack: 20 calls
halvings(1,000,000,000,000) = 39   deepest stack: 40 calls
```

````

`sum_to(n)` needs n + 1 frames at its deepest, while `halvings(n)` needs only about log₂ n: 40 frames for a million million. The stack is also small. Python stops a recursion at about 1,000 levels by default with a `RecursionError`, and JavaScript engines allow around ten thousand, depending on the engine and the function, before a `RangeError`. A loop that does the same job keeps one set of variables: O(1).

> [!pitfall] "It creates no lists, so it uses O(1) space" is wrong for recursion. A recursive `sum_to(n)` uses O(n) space for its frames, and with n = 100,000 Python stops it with a `RecursionError` long before it finishes. Its loop version uses O(1).

## Trading memory for time

Many speed-ups buy time with memory: keep something so that you do not have to compute it again. Here is one you met in the last lecture's story: is there a pair that adds up to a target?

<!-- play: pair-set -->

````carousel

```python
# Does any pair add up to the target? Two ways, with different costs in
# time (steps) and in memory (extra values kept).


def has_pair_brute(nums, target):
    steps = 0
    for i in range(len(nums)):
        for j in range(i + 1, len(nums)):
            steps += 1
            if nums[i] + nums[j] == target:
                return True, steps, 0
    return False, steps, 0          # nothing extra is kept


def has_pair_set(nums, target):
    seen, steps = set(), 0
    for x in nums:
        steps += 1
        if target - x in seen:
            return True, steps, len(seen)
        seen.add(x)
    return False, steps, len(seen)  # the set holds what it has seen


# n odd numbers and an odd target: no pair can make it, so both
# versions have to look at everything (their worst case).
for n in (1_000, 2_000):
    nums = list(range(1, 2 * n, 2))
    _, s1, m1 = has_pair_brute(nums, 7)
    _, s2, m2 = has_pair_set(nums, 7)
    print(f"n = {n:,}   all pairs: {s1:>9,} steps, {m1:>5,} kept")
    print(f"{'':11}a set:     {s2:>9,} steps, {m2:>5,} kept")
```

```text
n = 1,000   all pairs:   499,500 steps,     0 kept
           a set:         1,000 steps, 1,000 kept
n = 2,000   all pairs: 1,999,000 steps,     0 kept
           a set:         2,000 steps, 2,000 kept
```

<!-- slide -->

```javascript
// Does any pair add up to the target? Two ways, with different costs in
// time (steps) and in memory (extra values kept).

function hasPairBrute(nums, target) {
  let steps = 0;
  for (let i = 0; i < nums.length; i++) {
    for (let j = i + 1; j < nums.length; j++) {
      steps += 1;
      if (nums[i] + nums[j] === target) return [true, steps, 0];
    }
  }
  return [false, steps, 0];         // nothing extra is kept
}

function hasPairSet(nums, target) {
  const seen = new Set();
  let steps = 0;
  for (const x of nums) {
    steps += 1;
    if (seen.has(target - x)) return [true, steps, seen.size];
    seen.add(x);
  }
  return [false, steps, seen.size]; // the set holds what it has seen
}

// n odd numbers and an odd target: no pair can make it, so both
// versions have to look at everything (their worst case).
const f = (x, w = 0) => x.toLocaleString("en-US").padStart(w);
for (const n of [1_000, 2_000]) {
  const nums = Array.from({ length: n }, (_, i) => 2 * i + 1);
  const [, s1, m1] = hasPairBrute(nums, 7);
  const [, s2, m2] = hasPairSet(nums, 7);
  const cost = (s, m) => `${f(s, 9)} steps, ${f(m, 5)} kept`;
  console.log(`n = ${f(n)}   all pairs: ${cost(s1, m1)}`);
  console.log(`${" ".repeat(11)}a set:     ${cost(s2, m2)}`);
}
```

```text
n = 1,000   all pairs:   499,500 steps,     0 kept
           a set:         1,000 steps, 1,000 kept
n = 2,000   all pairs: 1,999,000 steps,     0 kept
           a set:         2,000 steps, 2,000 kept
```

````

Checking every pair keeps nothing and takes n²/2 steps. Remembering every value seen in a set takes n steps and keeps up to n values. Here that is 1,000 times fewer steps for a few kilobytes, an excellent trade. It stops being a good trade only when memory is the tight constraint: a small device, a strict memory limit, or data too large to hold at all.

| Approach to "is there a pair with this sum?" | Time | Extra space |
|---|---|---|
| Check every pair | O(n²) | O(1) |
| Sort, then two pointers from both ends | O(n log n) | O(1) to O(n), depending on the sort |
| A set of the values seen | O(n) | O(n) |

The same trade appears all through the program: **prefix sums** (lecture 11) keep n running totals so that any range sum is one subtraction; **caches** keep answers a server already computed; **dynamic programming** keeps the answers to smaller problems.

## Amortised analysis: when some steps are expensive

Some operations are cheap almost every time and expensive now and then. Appending to a Python list (or pushing to a JavaScript array) usually writes into a free slot: one step. But when the list's block of memory is full, it gets a bigger block and moves every item across: n steps. So one append can cost O(n). Does that make n appends cost O(n²)?

<!-- play: append-costs -->

````carousel

```python
# A list grows by moving its items into a bigger block of memory. How many
# moves do n appends cost if the block doubles, or grows by 10 slots?


def moves_for(n, grow):
    capacity, size, moves = 1, 0, 0
    for _ in range(n):
        if size == capacity:            # full: move into a bigger block
            moves += size
            capacity = grow(capacity)
        size += 1
    return moves


def double(capacity):
    return 2 * capacity


def plus_10(capacity):
    return capacity + 10


for n in (100, 10_000, 1_000_000):
    d, p = moves_for(n, double), moves_for(n, plus_10)
    print(f"n = {n:>9,}   doubling: {d:>9,} moves, {d / n:.2f} each")
    print(f"{'':16}plus 10: {p:>15,} moves, {p / n:,.1f} each")
```

```text
n =       100   doubling:       127 moves, 1.27 each
                plus 10:             460 moves, 4.6 each
n =    10,000   doubling:    16,383 moves, 1.64 each
                plus 10:       4,996,000 moves, 499.6 each
n = 1,000,000   doubling: 1,048,575 moves, 1.05 each
                plus 10:  49,999,600,000 moves, 49,999.6 each
```

<!-- slide -->

```javascript
// A list grows by moving its items into a bigger block of memory. How many
// moves do n appends cost if the block doubles, or grows by 10 slots?

function movesFor(n, grow) {
  let capacity = 1, size = 0, moves = 0;
  for (let i = 0; i < n; i++) {
    if (size === capacity) {          // full: move into a bigger block
      moves += size;
      capacity = grow(capacity);
    }
    size += 1;
  }
  return moves;
}

const double = (capacity) => 2 * capacity;
const plus10 = (capacity) => capacity + 10;

const f = (x, w = 0, d = 0) => x.toLocaleString("en-US", {
  minimumFractionDigits: d, maximumFractionDigits: d,
}).padStart(w);
for (const n of [100, 10_000, 1_000_000]) {
  const d = movesFor(n, double), p = movesFor(n, plus10);
  const a = `doubling: ${f(d, 9)} moves, ${f(d / n, 0, 2)} each`;
  const b = `plus 10: ${f(p, 15)} moves, ${f(p / n, 0, 1)} each`;
  console.log(`n = ${f(n, 9)}   ${a}`);
  console.log(`${" ".repeat(16)}${b}`);
}
```

```text
n =       100   doubling:       127 moves, 1.27 each
                plus 10:             460 moves, 4.6 each
n =    10,000   doubling:    16,383 moves, 1.64 each
                plus 10:       4,996,000 moves, 499.6 each
n = 1,000,000   doubling: 1,048,575 moves, 1.05 each
                plus 10:  49,999,600,000 moves, 49,999.6 each
```

````

No: when the block **doubles**, the moves add up to 1 + 2 + 4 + ... , which is less than 2n in total, so fewer than 2 moves per append. When the block grows by a fixed **10 slots**, the moves add up to about n²/20: almost 50,000 per append for a million appends. The rare expensive copy is cheap on average only if the growth is by a **factor**.

That average is the **amortised cost**: the total cost of a sequence of operations divided by the number of operations, for the **worst** sequence. It is not an average over lucky inputs; it is a guarantee. Appending is **O(1) amortised**. Real lists grow by a factor smaller than 2, which wastes less memory and gives the same O(1): CPython adds about one eighth, V8 (Chrome and Node) about a half, and Java's `ArrayList` a half too.

There are two classic ways to prove an amortised bound:

- **Add up the total (the aggregate method).** Bound the total cost of any n operations, then divide by n. For doubling: the moves are 1 + 2 + 4 + ... up to n, under 2n.
- **Keep a bank account (the accounting method).** Charge every cheap operation a little more than it costs and save the difference. Show that the savings always cover the expensive operations. For doubling: charge each append 3 coins, 1 to write itself and 2 saved. When the block of size m fills up, the m/2 items added since the last copy have saved m coins, exactly enough to move all m items.

A binary counter shows the same idea. Adding 1 to `0111` flips four bits; adding 1 to `0110` flips one.

````carousel

```python
# Add 1 to a binary counter k times. One increment can flip many bits
# (0111 + 1 = 1000), but how many flips is that on average?


def increment(bits):
    """bits[0] is the lowest bit. Returns how many bits flipped."""
    flips, i = 0, 0
    while i < len(bits) and bits[i] == 1:
        bits[i] = 0                     # a carry: this 1 becomes 0
        flips += 1
        i += 1
    if i < len(bits):
        bits[i] = 1                     # the 0 that takes the carry
        flips += 1
    return flips


for k in (10, 1_000, 100_000):
    bits = [0] * 32
    total = worst = 0
    for _ in range(k):
        flips = increment(bits)
        total += flips
        worst = max(worst, flips)
    per = f"{total / k:.3f} each"
    print(f"k = {k:>7,}   flips {total:>7,}   {per}   worst {worst}")
```

```text
k =      10   flips      18   1.800 each   worst 4
k =   1,000   flips   1,994   1.994 each   worst 10
k = 100,000   flips 199,994   2.000 each   worst 17
```

<!-- slide -->

```javascript
// Add 1 to a binary counter k times. One increment can flip many bits
// (0111 + 1 = 1000), but how many flips is that on average?

// bits[0] is the lowest bit. Returns how many bits flipped.
function increment(bits) {
  let flips = 0, i = 0;
  while (i < bits.length && bits[i] === 1) {
    bits[i] = 0;                      // a carry: this 1 becomes 0
    flips += 1;
    i += 1;
  }
  if (i < bits.length) {
    bits[i] = 1;                      // the 0 that takes the carry
    flips += 1;
  }
  return flips;
}

const f = (x, w) => x.toLocaleString("en-US").padStart(w);
for (const k of [10, 1_000, 100_000]) {
  const bits = new Array(32).fill(0);
  let total = 0, worst = 0;
  for (let j = 0; j < k; j++) {
    const flips = increment(bits);
    total += flips;
    worst = Math.max(worst, flips);
  }
  const per = `${(total / k).toFixed(3)} each`;
  const flipped = `flips ${f(total, 7)}`;
  console.log(`k = ${f(k, 7)}   ${flipped}   ${per}   worst ${worst}`);
}
```

```text
k =      10   flips      18   1.800 each   worst 4
k =   1,000   flips   1,994   1.994 each   worst 10
k = 100,000   flips 199,994   2.000 each   worst 17
```

````

The worst single increment flips 17 bits, but the average is under 2. Bit 0 flips on every increment, bit 1 on every second, bit 2 on every fourth, and so on: k + k/2 + k/4 + ... < 2k flips in total. In bank-account terms: every increment turns exactly one bit from 0 to 1, pays 1 coin for that flip and leaves 1 coin on the bit, which later pays for turning it back to 0.

The two pointers of the last lecture are the same argument once more: the inner pointer can only move forward, so its moves add up to at most n, however unevenly they are spread over the outer rounds.

> [!pitfall] Amortised O(1) does not mean every operation is fast. One append can still take O(n), and that matters for code that must answer every request within a few milliseconds. Where a pause is not acceptable, systems avoid it: Redis resizes its hash tables **incrementally**, moving a few entries on each operation instead of all at once, and you can create a list of known size up front (`[0] * n` in Python, `new Array(n).fill(0)` in JavaScript) so it never grows.

## Reading the constraints: choose before you code

A problem's constraints are the budget. Read them in this order:

1. **The size of the input.** Find the largest n and look up the work that fits in about a second (about 10⁷ to 10⁸ simple steps): lecture 4's table, made exact below.
2. **The size of the values.** Values up to 10⁹ in a list of 10⁵ can add up to 10¹⁴: too big for a 32-bit integer in Java or C++, fine in Python, and fine in a JavaScript number up to about 9 × 10¹⁵.
3. **The memory limit.** 256 MB is common. Ten million numbers fit easily as 32-bit integers, but not as a Python list of distinct integers (about 400 MB).
4. **More than one size.** n items and q queries: n · q is not the same as (n + q) log n. Check each size.

````carousel

```python
# Read the constraints: which growth rate fits in a budget of about 10^8
# simple steps? Try the fastest-growing first and take the first that fits.
import math

BUDGET = 10**8
RATES = [
    ("n!", lambda n: math.factorial(n) if n <= 20 else math.inf),
    ("2^n", lambda n: 2**n if n <= 60 else math.inf),
    ("n^3", lambda n: n**3),
    ("n^2", lambda n: n**2),
    ("n log n", lambda n: n * math.ceil(math.log2(n))),
    ("n", lambda n: n),
    ("sqrt(n)", lambda n: math.isqrt(n)),
    ("log n", lambda n: math.ceil(math.log2(n))),
]

for n in (10, 20, 400, 5_000, 10**6, 10**8, 10**12, 10**18):
    for name, steps in RATES:
        if steps(n) <= BUDGET:
            print(f"n = {n:>25,}   {name:<8} {steps(n):>11,} steps")
            break
```

```text
n =                        10   n!         3,628,800 steps
n =                        20   2^n        1,048,576 steps
n =                       400   n^3       64,000,000 steps
n =                     5,000   n^2       25,000,000 steps
n =                 1,000,000   n log n   20,000,000 steps
n =               100,000,000   n        100,000,000 steps
n =         1,000,000,000,000   sqrt(n)    1,000,000 steps
n = 1,000,000,000,000,000,000   log n             60 steps
```

<!-- slide -->

```javascript
// Read the constraints: which growth rate fits in a budget of about 10^8
// simple steps? Try the fastest-growing first and take the first that fits.

const BUDGET = 10 ** 8;
const factorial = (n) => (n <= 1 ? 1 : n * factorial(n - 1));
const RATES = [
  ["n!", (n) => (n <= 20 ? factorial(n) : Infinity)],
  ["2^n", (n) => (n <= 60 ? 2 ** n : Infinity)],
  ["n^3", (n) => n ** 3],
  ["n^2", (n) => n ** 2],
  ["n log n", (n) => n * Math.ceil(Math.log2(n))],
  ["n", (n) => n],
  ["sqrt(n)", (n) => Math.floor(Math.sqrt(n))],
  ["log n", (n) => Math.ceil(Math.log2(n))],
];

const f = (x, w) => x.toLocaleString("en-US").padStart(w);
const sizes = [10, 20, 400, 5_000, 1e6, 1e8, 1e12, 1e18];
for (const n of sizes) {
  const [name, steps] = RATES.find(([, s]) => s(n) <= BUDGET);
  const fits = `${name.padEnd(8)} ${f(steps(n), 11)} steps`;
  console.log(`n = ${f(n, 25)}   ${fits}`);
}
```

```text
n =                        10   n!         3,628,800 steps
n =                        20   2^n        1,048,576 steps
n =                       400   n^3       64,000,000 steps
n =                     5,000   n^2       25,000,000 steps
n =                 1,000,000   n log n   20,000,000 steps
n =               100,000,000   n        100,000,000 steps
n =         1,000,000,000,000   sqrt(n)    1,000,000 steps
n = 1,000,000,000,000,000,000   log n             60 steps
```

````

Small limits are hints too. n ≤ 20 invites trying every subset; n ≤ 500 allows three nested loops; values up to 10⁶ allow an array with one slot per possible value instead of a sort.

```mermaid
flowchart TD
  N["Largest n in the<br>constraints"] --> T["Pick the fastest-growing<br>complexity that fits<br>about 10^8 steps"]
  T --> V["Check the values:<br>do sums fit your<br>integer type?"]
  V --> M["Check memory: values<br>held at once × bytes<br>each, under the limit?"]
  M --> W["Write the brute force<br>if it fits; otherwise<br>aim for the complexity"]
```

## When the smaller Big-O loses

Big-O tells you which algorithm wins **eventually**, as n grows. For small n, the constants decide, and the simpler algorithm often wins.

````carousel

```python
# Same job, two sorts: insertion sort is O(n^2), merge sort O(n log n).
# Count their steps (comparisons + moves) on small and larger lists.


def insertion_steps(items):
    a, steps = list(items), 0
    for i in range(1, len(a)):
        x, j = a[i], i - 1
        while j >= 0:
            steps += 1                  # compare
            if a[j] <= x:
                break
            a[j + 1] = a[j]             # move one place right
            steps += 1
            j -= 1
        a[j + 1] = x
        steps += 1
    return steps


def merge_steps(a):
    if len(a) <= 1:
        return list(a), 0
    mid = len(a) // 2
    left, s1 = merge_steps(a[:mid])
    right, s2 = merge_steps(a[mid:])
    out, i, j, steps = [], 0, 0, s1 + s2
    while i < len(left) and j < len(right):
        steps += 1                      # compare
        if left[i] <= right[j]:
            out.append(left[i])
            i += 1
        else:
            out.append(right[j])
            j += 1
    out += left[i:] + right[j:]
    return out, steps + len(a)          # every item is moved once


for n in (4, 8, 16, 32, 64, 1_000):
    items = [(i * 7919 + 13) % 10007 for i in range(n)]
    ins, mer = insertion_steps(items), merge_steps(items)[1]
    win = "insertion" if ins < mer else "merge"
    print(f"n = {n:>5,}   insertion {ins:>7,}   merge {mer:>6,}   {win}")
```

```text
n =     4   insertion      12   merge     13   insertion
n =     8   insertion      38   merge     41   insertion
n =    16   insertion     156   merge    112   merge
n =    32   insertion     542   merge    284   merge
n =    64   insertion   2,196   merge    692   merge
n = 1,000   insertion 502,089   merge 18,768   merge
```

<!-- slide -->

```javascript
// Same job, two sorts: insertion sort is O(n^2), merge sort O(n log n).
// Count their steps (comparisons + moves) on small and larger lists.

function insertionSteps(items) {
  const a = [...items];
  let steps = 0;
  for (let i = 1; i < a.length; i++) {
    const x = a[i];
    let j = i - 1;
    while (j >= 0) {
      steps += 1;                     // compare
      if (a[j] <= x) break;
      a[j + 1] = a[j];                // move one place right
      steps += 1;
      j -= 1;
    }
    a[j + 1] = x;
    steps += 1;
  }
  return steps;
}

function mergeSteps(a) {
  if (a.length <= 1) return [[...a], 0];
  const mid = Math.floor(a.length / 2);
  const [left, s1] = mergeSteps(a.slice(0, mid));
  const [right, s2] = mergeSteps(a.slice(mid));
  const out = [];
  let i = 0, j = 0, steps = s1 + s2;
  while (i < left.length && j < right.length) {
    steps += 1;                       // compare
    if (left[i] <= right[j]) out.push(left[i++]);
    else out.push(right[j++]);
  }
  out.push(...left.slice(i), ...right.slice(j));
  return [out, steps + a.length];     // every item is moved once
}

const f = (x, w) => x.toLocaleString("en-US").padStart(w);
for (const n of [4, 8, 16, 32, 64, 1_000]) {
  const items = Array.from({ length: n },
    (_, i) => (i * 7919 + 13) % 10007);
  const ins = insertionSteps(items), mer = mergeSteps(items)[1];
  const win = ins < mer ? "insertion" : "merge";
  const both = `insertion ${f(ins, 7)}   merge ${f(mer, 6)}`;
  console.log(`n = ${f(n, 5)}   ${both}   ${win}`);
}
```

```text
n =     4   insertion      12   merge     13   insertion
n =     8   insertion      38   merge     41   insertion
n =    16   insertion     156   merge    112   merge
n =    32   insertion     542   merge    284   merge
n =    64   insertion   2,196   merge    692   merge
n = 1,000   insertion 502,089   merge 18,768   merge
```

````

Insertion sort is O(n²) and merge sort O(n log n), yet insertion sort does less work up to 8 items: it has no splitting, no extra lists, and on short lists it barely moves anything. From 16 items on, merge sort wins, and by a thousand items it does 27 times less work. This is why real sort functions combine them: Python's sort (Timsort) and V8's sort use insertion sort on short runs and merge the runs.

So compare in this order: Big-O first, for the sizes the constraints allow; then, if two approaches have the same Big-O, or n is small, measure. Never trust a single timing (the last lecture), and never trust Big-O for a list of ten items.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| Giving a space complexity | Count the extra memory at its peak, and say whether the output is included | Count the input, or forget the call stack |
| Recursion n levels deep | O(n) space; in Python, n near 1,000 already fails | Call it O(1) because it makes no lists |
| A huge file | Stream it: one line at a time, O(1) memory | Read it all into a list first |
| "Is appending O(1)?" | O(1) amortised; one append can be O(n) | "Always O(1)", or "O(n), so n appends are O(n²)" |
| Growing your own buffer | Multiply the capacity (×1.5 or ×2) | Add a fixed number of slots: O(n²) in total |
| A list whose final size you know | Create it at full size: `[0] * n` / `new Array(n).fill(0)` | Append n times and pay for the resizes |
| n ≤ 10⁵ and values ≤ 10⁹ | Check that sums fit: up to 10¹⁴ | Assume 32-bit integers are enough |
| Two approaches with the same Big-O | Measure them on realistic sizes | Pick one by guesswork |
| A tiny n (under about 16) | Simple code is fine and often fastest | Reach for the asymptotically best algorithm |

## Cheat sheet

| When you see | Think |
|---|---|
| Variables only, a fixed number of them | O(1) extra space |
| A set, dict, copy, slice or sort into a new list | O(n) extra space |
| Recursion | Extra space = the deepest chain of calls |
| "Return a new list" | O(n) output; say whether you count it |
| "In place" | Change the input itself; usually O(1) extra |
| A cost that is usually tiny but sometimes huge | Amortised analysis: total cost / number of operations |
| A capacity that doubles (or × any factor) | O(1) amortised per append |
| A capacity that grows by a constant | O(n) amortised per append |
| Proving amortised cost | Add up the total, or charge extra and save it |
| Memory limit 256 MB | About 6 × 10⁷ 32-bit numbers; far fewer Python objects |
| Faster but uses memory | A trade: say what you paid |

## Real-world examples

- **OOMKilled, exit code 137.** The story is how it really looks: Kubernetes and Docker kill a container that goes over its memory limit with `SIGKILL`, and the only trace is exit code 137 and the reason OOMKilled. The site's [Pods and workloads](../../../learn/03-kubernetes/02-pods-and-workloads/README.md) lesson reproduces one on purpose.
- **Streaming instead of loading.** `for line in open(path)` in Python and the `readline` module in Node.js read a file of any size in a fixed amount of memory. Log processors, CSV importers and database exports are written this way for the same reason as the fixed report.
- **Lists that grow by a factor.** Python lists, JavaScript arrays, Java's `ArrayList`, C++'s `std::vector` and Go slices all grow their storage by a factor, which is what makes adding to the end O(1) amortised. The next lecture builds one.
- **Hash tables that resize.** A Python dict grows when it is about two-thirds full, moving every entry: O(n) for that insert, O(1) amortised. Redis avoids the pause by moving entries a few at a time across later operations.
- **Recursion limits.** `sys.setrecursionlimit` in Python and the stack size of a JavaScript engine exist because each waiting call takes memory. Code that walks deep trees or long linked lists is usually written with a loop and an explicit stack instead.
- **Memory limits in judges.** Competitive programming sites usually allow 256 MB. A solution that keeps a 10⁴ × 10⁴ table of 4-byte integers needs 400 MB and fails, however fast it is.

## Practice

### 1. Space by hand

Give the extra space of each: (a) finding the largest value with a loop; (b) returning a reversed copy of a list; (c) computing n! recursively, as `n * factorial(n - 1)`; (d) building an n × n multiplication table.

<details>
<summary>Answer</summary>

(a) **O(1)**: one variable for the largest so far. (b) **O(n)** for the copy (it is the output; reversing in place would be O(1)). (c) **O(n)**: n frames wait on the call stack at the deepest point. (d) **O(n²)**: n² cells (again, the output).

</details>

### 2. Count the moves

A list starts with room for 1 item and doubles whenever it is full. How many item moves do 17 appends cause in total, and how many per append?

<details>
<summary>Answer</summary>

It is full, and moves everything, when it holds 1, 2, 4, 8 and 16 items: 1 + 2 + 4 + 8 + 16 = **31 moves**, about **1.8 per append**. The 18th to 32nd appends then cause no moves at all, so the average keeps falling until the next doubling.

</details>

### 3. Grow by half

A list grows by a factor of 1.5 instead of 2. Is appending still O(1) amortised? Roughly how many moves per append, at most?

<details>
<summary>Answer</summary>

**Yes.** The moves form a geometric series: the last copy moved at most n items, the one before at most n/1.5, then n/1.5², ... The total is at most n · (1 + 2/3 + 4/9 + ...) = n · 3, so at most about **3 moves per append**: O(1). A smaller factor means more frequent copies but less unused space; any factor above 1 keeps it O(1).

</details>

### 4. A binary counter

A counter starts at 0 and is incremented 16 times, ending at 16 (`10000`). How many bit flips is that in total, and which single increment flips the most bits?

<details>
<summary>Answer</summary>

Bit 0 flips 16 times, bit 1 8 times, bit 2 4 times, bit 3 2 times and bit 4 once: **31 flips**, under 2 per increment. The last increment, 15 → 16 (`01111` → `10000`), flips the most: **5 bits**.

</details>

### 5. Choose by the constraints

n ≤ 2 × 10⁵ numbers, each up to 10⁹; one second; 256 MB. You must count the distinct values. Which of these approaches fit: compare every pair; sort a copy and count the changes; add everything to a set?

<details>
<summary>Answer</summary>

Every pair: n²/2 = 2 × 10¹⁰ steps, **too slow**. Sorting: about n log n ≈ 3.6 × 10⁶ steps and O(n) memory for the copy, **fits**. A set: O(n) steps on average and 2 × 10⁵ entries, a few megabytes even in Python, **fits** and is the simplest. Both of the last two are fine; the set is O(n), the sort O(n log n).

</details>

### 6. From recursion to a loop

`sum_to(n)` from this lecture's example is recursive. Rewrite it as a loop. What happens to its space complexity, and why does that matter for n = 100,000 in Python?

<details>
<summary>Answer</summary>

`total = 0`, then add each number from 1 to n in a loop (or use the formula n(n + 1) / 2 for O(1) time as well). The loop keeps two variables: **O(1)** space instead of O(n). With recursion, n = 100,000 needs 100,001 frames, far over Python's default limit of about 1,000, so it fails with a `RecursionError`; the loop does not care how big n is.

</details>

> [!check]
> - I can separate input, output and extra space, and state an algorithm's extra space in Big-O
> - I can count the memory of a recursion as its deepest chain of calls
> - I can describe a memory-for-time trade and say when it is a bad deal
> - I can explain amortised O(1) for appending, with the total method and the bank-account method
> - I can say why growing by a factor works and growing by a constant does not
> - I can read n, the values, the time limit and the memory limit, and name the complexity to aim for

## Project: a growable array and a memory meter

1. Write a class `GrowableArray` with `append(x)`, `get(i)` and `len`, backed by a fixed-size list (Python) or array (JavaScript) that you replace with a bigger one when it is full. Give it a `growth` setting.
2. Count the moves, and record the most unused slots it ever had.
3. Compare growth factors 1.25, 1.5, 2 and 3 for a million appends: moves per append against wasted slots. Which would you choose, and why do real languages pick 1.125 to 2?
4. Add "plus 1,000 slots" growth and watch the moves explode.
5. Measure real memory: in Python, use `tracemalloc` to compare summing a million numbers from a list with summing them from a generator; in Node.js, compare `process.memoryUsage().heapUsed` before and after building a big array.

## Interview questions

> [!interview] "What is the space complexity of this recursive function?"
> Count the deepest chain of calls that are waiting at the same time, times the memory each frame holds, plus anything the function allocates. A recursion that goes n deep is O(n) even if it creates nothing; one that halves its input is O(log n). Then mention the practical limit: Python's default of about 1,000 frames, and the option of rewriting it as a loop for O(1).

> [!interview] "Appending to a Python list (or a JavaScript array) is O(1). Is that true?"
> Amortised, yes. When the list's storage is full, it allocates a block larger by a constant factor and moves every item: O(n) for that append. Because the capacity grows geometrically, the moves over n appends add up to less than a constant times n, so the cost per append, averaged over any sequence, is O(1). A single append can still be slow, which matters for latency-sensitive code.

> [!interview] "You have 1 GB of memory and a 100 GB file of numbers. Find their sum, and then the number of distinct values."
> The sum is easy: stream the file and keep a running total, O(1) memory. Distinct values need more thought, because a set of every value may not fit. Options: split the file into buckets by hash, each small enough to dedupe in memory, then add up the counts; or sort it externally in chunks and count the changes; or, if an estimate is enough, use HyperLogLog, which counts distinct values to within a few percent in a few kilobytes.

> [!interview] "One solution is O(n) time and O(n) space, the other O(n log n) time and O(1) space. Which do you pick?"
> It depends on the constraints. If memory is plentiful (n = 10⁵ numbers is a megabyte or two), the O(n) solution is faster and usually simpler. If memory is tight, the data does not fit, or the input must not be copied, the O(1)-space one wins, and log n is only about 17 for n = 10⁵. Say which constraint drives the choice; that reasoning is what the question is testing.

## Quiz

1. A function finds the largest value of a list with one loop and one variable. What is its extra space?
   - A) O(1)
   - B) O(log n)
   - C) O(n)
   - D) O(n²)
2. What is the extra space of a recursive function that calls itself on n - 1 until it reaches 0?
   - A) O(1)
   - B) O(log n)
   - C) O(n)
   - D) It depends only on the variables it creates
3. A list doubles its capacity when full. What is the amortised cost of one append?
   - A) O(1)
   - B) O(log n)
   - C) O(n)
   - D) O(n²)
4. A buffer grows by exactly 100 slots whenever it is full. What do n appends cost in total?
   - A) O(n)
   - B) O(n log n)
   - C) O(n²)
   - D) O(100n)
5. A binary counter is incremented 1,000 times from 0. About how many bit flips is that in total?
   - A) 1,000
   - B) 2,000
   - C) 10,000
   - D) 1,000,000
6. Which is the better reason to choose an O(n log n)-time, O(1)-space solution over an O(n)-time, O(n)-space one?
   - A) O(n log n) is always faster
   - B) The data is too big to hold a second copy in the memory limit
   - C) Interviewers prefer sorting
   - D) O(1) space means the code is shorter

<details>
<summary>Show Answer Key</summary>

1. **A**: a fixed number of variables, whatever n is.
2. **C**: n + 1 calls wait on the call stack at the deepest point.
3. **A**: the rare copies add up to less than 2n moves over n appends.
4. **C**: the copies move 100, 200, 300, ... items: about n²/200 in total.
5. **B**: a little under 2 flips per increment (1,994 exactly).
6. **B**: memory is the constraint the slower solution respects; it is not faster.

</details>

For more practice, take the full quiz set [Space complexity and amortised analysis](/practice/quiz/space-complexity-and-amortised-analysis/) (16 questions, each with an explanation).

## Glossary

- **Space complexity:** how the memory an algorithm needs grows with the input size n.
- **Extra (auxiliary) space:** the memory an algorithm uses besides its input (and, usually, its output).
- **In place:** changing the input itself instead of building a new copy; usually O(1) extra space.
- **Call stack:** the memory where each function call that has not returned keeps its variables; one **frame** per waiting call.
- **Streaming:** processing data one piece at a time as it arrives, without holding all of it.
- **Amortised cost:** the total cost of a sequence of operations divided by their number, for the worst sequence.
- **Aggregate method:** proving an amortised bound by adding up the total cost of n operations.
- **Accounting (bank-account) method:** proving one by charging cheap operations extra and spending the savings on expensive ones.
- **Capacity:** how many items a list's current block of memory can hold, as opposed to how many it does hold.
- **Geometric growth:** growing by a fixed factor (× 1.5, × 2) rather than by a fixed amount.
- **OOMKilled:** a process killed by the system for going over its memory limit (exit code 137).

## Practice problems for this lecture

The problem map sets 6 quiz items for this lecture's day (CHOOSE1, LOOP_CMPL, NESTED_CMPL and others). It gives only their titles, so their questions are not on this site. This quiz set covers the same ground, with an explanation for every answer:

| Quiz | Questions | |
|---|---|---|
| Space complexity and amortised analysis | 16 | [Take the quiz](/practice/quiz/space-complexity-and-amortised-analysis/) |

The problem map also sets these, where you should state the time and the extra space of your answer:

| Problem | Kind | Level | |
|---|---|---|---|
| Adjacent Differences Array | Code | Beginner | [Solve it now](/practice/code/adjacent-differences-array/) |
| Array with Consecutive Elements | Code | Beginner | [Solve it now](/practice/code/array-with-consecutive-elements/) |
| Count Duplicates | Code | Beginner | [Solve it now](/practice/code/count-duplicates/) |
| Even Odd Elements | Code | Beginner | [Solve it now](/practice/code/even-odd-elements/) |
| Lower Triangular Matrix | Code | Beginner | [Solve it now](/practice/code/lower-triangular-matrix/) |
| Is It Identity Matrix? | Code | Beginner | [Solve it now](/practice/code/is-it-identity-matrix/) |

And one more for the rest of the lecture:

| Problem | Level | |
|---|---|---|
| Remove Adjacent Pairs: amortised O(n) with a list as a stack (online assessment) | Intermediate | [Solve it now](/practice/code/remove-adjacent-pairs/) |

## Go deeper on the site

- [Time Complexity 1](../04-time-complexity-1/README.md): Big-O, loop counting and two pointers, which this lecture builds on
- [Arrays and Dynamic Arrays](../06-arrays-and-dynamic-arrays/README.md): the next lecture, where you build the growing list from this one
- [Pods and workloads](../../../learn/03-kubernetes/02-pods-and-workloads/README.md): memory limits, OOMKilled and exit code 137 in a real cluster
- [Python memory and execution](/practice/quiz/python-memory-and-execution/): a quiz on how Python stores objects and frames
- The [problem map](/practice/problem-map/#lecture-8): this lecture's items in the program's order

## Further reading & sources

- [Amortized analysis](https://en.wikipedia.org/wiki/Amortized_analysis) and [Dynamic array](https://en.wikipedia.org/wiki/Dynamic_array) - the aggregate, accounting and potential methods, and the growth factors different languages use.
- [Design and Analysis of Algorithms, 6.046J](https://ocw.mit.edu/courses/6-046j-design-and-analysis-of-algorithms-spring-2015/) (MIT OpenCourseWare) - free lectures; the one on amortization covers the binary counter and table doubling.
- [listobject.c](https://github.com/python/cpython/blob/main/Objects/listobject.c) (CPython) - the real growth rule of a Python list, with the comment "The growth pattern is: 0, 4, 8, 16, 24, ...".
- [dict.c](https://github.com/redis/redis/blob/unstable/src/dict.c) (Redis) - the comment on incremental rehashing: resizing a hash table without one long pause.
- [Resource management for pods and containers](https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/) (Kubernetes docs) - memory requests and limits, and what happens when a container exceeds them.
- [tracemalloc](https://docs.python.org/3/library/tracemalloc.html) and [sys.setrecursionlimit](https://docs.python.org/3/library/sys.html#sys.setrecursionlimit) (Python docs) - measuring memory, and the recursion limit.
- [InternalError: too much recursion](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Errors/Too_much_recursion) (MDN) - what a JavaScript engine does when the call stack runs out.
- [Competitive Programmer's Handbook](https://cses.fi/book/book.pdf) (Antti Laaksonen), chapter 2 - estimating efficiency from the input size.

## Next

Previous: [Time Complexity 1](../04-time-complexity-1/README.md) · Next: [Arrays and Dynamic Arrays](../06-arrays-and-dynamic-arrays/README.md) · Track overview: [Track: Problem Solving Foundations 1](../README.md)
