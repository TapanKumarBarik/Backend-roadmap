# Time Complexity 1

<!-- hero: complexity -->
**Track 02: Problem Solving Foundations 1 · Lecture 7 of 182 · Day 8** · Prerequisites: [Introduction to Problem Solving](../01-introduction-to-problem-solving/README.md) (lecture 4): counting the steps of a loop, and the table of how much work fits in a second

> [!sixty]
> 1. **Big-O is how the work grows, not how long it takes.** Ask what happens to the number of steps when the input doubles.
> 2. **Keep the term that wins and drop the constants.** `2n² + 5n + 3` is O(n²).
> 3. **Add loops that follow each other; multiply loops that are nested.** An inner loop that runs from `i` to `n` does n(n + 1) / 2 steps, which is still O(n²).
> 4. **A loop that halves or doubles runs about log n times.** `i *= 2` and `n //= 10` are O(log n); `i * i <= n` is O(√n).
> 5. **One line can hide a loop.** `in` on a list, slicing and `insert(0, ...)` each cost O(n), however short they look.

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/02-problem-solving-foundations-1/04-time-complexity-1.pdf) (11 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

## Roadmap

Lecture 4 counted steps by hand: "about 2 × n × n", "about n(n + 1) / 2". That works, but it is slow and it hides what matters. This lecture gives the counting a language, **Big-O**, and a method, so that you can look at a loop and say how its work grows before you run anything.

After this lecture you will be able to:

- say how a program's work grows when its input doubles, and why that matters more than its time in seconds
- simplify a step count to its Big-O: keep the term that wins, drop the constants
- tell Big-O, Big-Omega and Big-Theta apart, and prove a bound from the definition
- count the iterations of any loop: stepped, doubling, square-root, nested and dependent
- read a logarithm as "how many times can I halve this?"
- spot the loops that hide inside one line (`in`, slicing, `insert(0, ...)`), and the nested loops that are not n² at all

> [!key] Big-O describes how the work grows as the input grows, not how long it takes. Count how many times the loops run, multiply what is nested, add what is not, then keep only the biggest term.

## A story: the job that got 256 times slower

Picture a small online shop. Every night at 2 a.m. a job cleans its customer table: the same person often signs up twice, so the job walks through the records and keeps each customer once. To know whether it has seen a customer before, it checks a **list** of the ones it has kept.

With 10,000 customers the job takes a minute. Nobody thinks about it again.

Two years later the shop has 160,000 customers, sixteen times as many. Nobody has touched the code. The job now takes **256 minutes**, more than four hours, and it is still running when the morning traffic arrives.

Why 256 and not 16? Every record is checked against the list of kept customers, and that list grows with the input. So the work is roughly n × n. Sixteen times the customers means 16 × 16 = **256 times** the work. Swap the list for a **set**, where checking for a member takes about one step, and the job does n steps instead of n × n: sixteen times the customers is sixteen times the work, a few seconds in all.

The example below runs both versions. It counts steps instead of measuring seconds, so the result is the same on every computer.

````carousel

```python
# The story's job: drop repeated IDs. A list is scanned; a set jumps.


def dedupe_with_list(ids):
    seen, steps = [], 0
    for x in ids:
        found = False
        for y in seen:              # what `x in seen` does for a list
            steps += 1
            if y == x:
                found = True
                break
        if not found:
            seen.append(x)
    return steps


def dedupe_with_set(ids):
    seen, steps = set(), 0
    for x in ids:
        steps += 1                  # a set lookup: about one step
        seen.add(x)
    return steps


for n in (500, 1_000, 2_000):
    ids = [i % (n // 2) for i in range(n)]      # every ID appears twice
    a, b = dedupe_with_list(ids), dedupe_with_set(ids)
    print(f"n = {n:>5,}   list {a:>9,} steps   set {b:>5,} steps")
```

```text
n =   500   list    62,500 steps   set   500 steps
n = 1,000   list   250,000 steps   set 1,000 steps
n = 2,000   list 1,000,000 steps   set 2,000 steps
```

<!-- slide -->

```javascript
// The story's job: drop repeated IDs. A list is scanned; a set jumps.

function dedupeWithList(ids) {
  const seen = [];
  let steps = 0;
  for (const x of ids) {
    let found = false;
    for (const y of seen) {         // what seen.includes(x) does
      steps += 1;
      if (y === x) { found = true; break; }
    }
    if (!found) seen.push(x);
  }
  return steps;
}

function dedupeWithSet(ids) {
  const seen = new Set();
  let steps = 0;
  for (const x of ids) {
    steps += 1;                     // a Set lookup: about one step
    seen.add(x);
  }
  return steps;
}

const fmt = (x, w) => x.toLocaleString("en-US").padStart(w);
for (const n of [500, 1_000, 2_000]) {
  // every ID appears twice
  const ids = Array.from({ length: n }, (_, i) => i % (n / 2));
  const [list, set] = [dedupeWithList(ids), dedupeWithSet(ids)];
  const row = `list ${fmt(list, 9)} steps   set ${fmt(set, 5)} steps`;
  console.log(`n = ${fmt(n, 5)}   ${row}`);
}
```

```text
n =   500   list    62,500 steps   set   500 steps
n = 1,000   list   250,000 steps   set 1,000 steps
n = 2,000   list 1,000,000 steps   set 2,000 steps
```

````

Look at how the numbers move, not at the numbers. Each time n doubles, the list version's steps go up **four times** and the set version's go up **two times**. That ratio is what this lecture is about: it tells you what will happen at 160,000 customers before you get there.

## Count steps, not seconds

Seconds depend on everything except your algorithm: the computer, the language, what else is running. Run the same program twice and you get two times. The number of **steps** (comparisons, additions, loop rounds) depends only on the input, and that is what we study.

The most useful question to ask about a step count is: **what happens when n doubles?**

````carousel

```python
# Double n and watch the work grow: that, not seconds, tells them apart.


def constant(n):
    return 1                    # one step, whatever n is


def logarithmic(n):
    steps = 0
    while n > 1:
        n //= 2                 # halve until 1 is left
        steps += 1
    return steps


def linear(n):
    return sum(1 for _ in range(n))                     # one step per item


def quadratic(n):
    return sum(1 for _ in range(n) for _ in range(n))   # every pair


for f in (constant, logarithmic, linear, quadratic):
    a, b, c = f(500), f(1000), f(2000)
    print(f"{f.__name__:<12} {a:>9,} {b:>9,} {c:>10,}   x{c / b:.1f}")
```

```text
constant             1         1          1   x1.0
logarithmic          8         9         10   x1.1
linear             500     1,000      2,000   x2.0
quadratic      250,000 1,000,000  4,000,000   x4.0
```

<!-- slide -->

```javascript
// Double n and watch the work grow: that, not seconds, tells them apart.

const constant = (n) => 1;            // one step, whatever n is

function logarithmic(n) {
  let steps = 0;
  while (n > 1) {
    n = Math.floor(n / 2);              // halve until 1 is left
    steps += 1;
  }
  return steps;
}

function linear(n) {
  let steps = 0;
  for (let i = 0; i < n; i++) steps += 1;     // one step per item
  return steps;
}

function quadratic(n) {
  let steps = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) steps += 1;
  return steps;                               // every pair
}

const fmt = (x, w) => x.toLocaleString("en-US").padStart(w);
for (const f of [constant, logarithmic, linear, quadratic]) {
  const [a, b, c] = [f(500), f(1000), f(2000)];
  const row = `${fmt(a, 9)} ${fmt(b, 9)} ${fmt(c, 10)}`;
  console.log(`${f.name.padEnd(12)} ${row}   x${(c / b).toFixed(1)}`);
}
```

```text
constant             1         1          1   x1.0
logarithmic          8         9         10   x1.1
linear             500     1,000      2,000   x2.0
quadratic      250,000 1,000,000  4,000,000   x4.0
```

````

Four functions, four behaviours. Doubling n does nothing to the constant one, adds **one** step to the logarithmic one, doubles the linear one and quadruples the quadratic one. You can measure this for any program: run it at n and at 2n and look at the ratio.

| When n doubles, the work... | Growth | Big-O |
|---|---|---|
| stays the same | constant | O(1) |
| goes up by one step | logarithmic | O(log n) |
| goes up about 1.4 times | square root | O(√n) |
| doubles | linear | O(n) |
| a little more than doubles | linearithmic | O(n log n) |
| goes up 4 times | quadratic | O(n²) |
| goes up 8 times | cubic | O(n³) |
| is squared | exponential | O(2ⁿ) |

> [!model] Think of a taxi fare. A fixed booking fee is O(1). A price per kilometre is O(n). A driver who charges per kilometre for every kilometre already driven (1 for the first, 2 for the second, ...) is O(n²): a trip twice as long costs four times as much. For short trips you might not notice; for long ones nothing else matters.

## Big-O: keep the term that wins

Say a program does exactly 3n² + 5n + 7 steps. For small n all three terms matter. As n grows, the n² term takes over:

<!-- play: term-share -->

````carousel

```python
# Why smaller terms are dropped: how much of 3n² + 5n + 7 is 3n²?
for n in (10, 100, 1_000, 1_000_000):
    total = 3 * n * n + 5 * n + 7
    share = 3 * n * n / total * 100
    print(f"n = {n:>9,}   total {total:>17,}   3n^2 is {share:6.2f}%")
```

```text
n =        10   total               357   3n^2 is  84.03%
n =       100   total            30,507   3n^2 is  98.34%
n =     1,000   total         3,005,007   3n^2 is  99.83%
n = 1,000,000   total 3,000,005,000,007   3n^2 is 100.00%
```

<!-- slide -->

```javascript
// Why smaller terms are dropped: how much of 3n² + 5n + 7 is 3n²?
for (const n of [10, 100, 1_000, 1_000_000]) {
  const total = 3 * n * n + 5 * n + 7;
  const share = ((3 * n * n) / total * 100).toFixed(2).padStart(6);
  const fmt = (x, w) => x.toLocaleString("en-US").padStart(w);
  const t = fmt(total, 17);
  console.log(`n = ${fmt(n, 9)}   total ${t}   3n^2 is ${share}%`);
}
```

```text
n =        10   total               357   3n^2 is  84.03%
n =       100   total            30,507   3n^2 is  98.34%
n =     1,000   total         3,005,007   3n^2 is  99.83%
n = 1,000,000   total 3,000,005,000,007   3n^2 is 100.00%
```

````

At a thousand items the 5n + 7 part is less than 0.2% of the work, and at a million it does not show at all. So we drop it. We also drop the 3 in front: it depends on how you count a "step" and on the language and machine, and it does not change the **shape** of the growth. What is left is n², and we write **O(n²)**: "order n squared".

Two rules do almost all the work:

1. **Drop lower-order terms.** 3n² + 5n + 7 becomes 3n².
2. **Drop constant factors.** 3n² becomes n². Likewise 100n is O(n), n / 2 is O(n), and 500 is O(1).

A ranking you should know by heart, from slowest growing to fastest:

**O(1) < O(log n) < O(√n) < O(n) < O(n log n) < O(n²) < O(n³) < O(2ⁿ) < O(n!)**

| Big-O | Name | Steps for n = 10⁶ | Typical code |
|---|---|---|---|
| O(1) | constant | 1 | a formula, a list index, a dict or set lookup |
| O(log n) | logarithmic | about 20 | halving the range: binary search |
| O(√n) | square root | 1,000 | `i * i <= n`: factors, prime tests |
| O(n) | linear | 10⁶ | one pass over the input |
| O(n log n) | linearithmic | about 2 × 10⁷ | a good sort |
| O(n²) | quadratic | 10¹² | every pair |
| O(2ⁿ) | exponential | (already 10¹⁵ at n = 50) | every subset |
| O(n!) | factorial | (already 1.3 × 10¹² at n = 15) | every ordering |

Put that next to lecture 4's budget of roughly 10⁷ to 10⁸ simple steps a second and the table answers most "will this pass?" questions on its own: at n = 10⁶, O(n log n) is fine and O(n²) is hopeless.

> [!pitfall] Dropping constants is right for comparing **growth**, not for comparing two programs of the same class. An O(n) loop that does 100 hash lookups per item can be slower than an O(n) loop that does one addition, and for small n an O(n²) method can beat an O(n log n) one. Python's own sort switches to a simple quadratic method for short runs for exactly this reason. Big-O tells you which program wins **eventually**.

## O, Ω and Θ: at most, at least, exactly

Big-O has a precise meaning, and two relatives.

- **f(n) = O(g(n))** means f grows **no faster** than g: there are a constant c > 0 and a starting point n₀ such that **f(n) ≤ c · g(n) for every n ≥ n₀**. It is an upper bound.
- **f(n) = Ω(g(n))** (Big-Omega) means f grows **at least as fast** as g: f(n) ≥ c · g(n) from some n₀ on. It is a lower bound.
- **f(n) = Θ(g(n))** (Big-Theta) means both at once: f grows **like** g. It is a tight bound.

```mermaid
flowchart LR
  O["f = O(g)<br>at most c · g<br>an upper bound"] --> T["f = Θ(g)<br>both bounds hold:<br>f grows like g"]
  W["f = Ω(g)<br>at least c · g<br>a lower bound"] --> T
```

The definition lets you **prove** a bound: find a c and an n₀ that work. Take f(n) = 3n² + 5n + 7 again and try c = 4. Is f(n) ≤ 4n²?

````carousel

```python
# Big-O by its definition: is 3n² + 5n + 7 <= 4n² from some n0 onwards?


def f(n):
    return 3 * n * n + 5 * n + 7


for n in range(1, 11):
    ok = "yes" if f(n) <= 4 * n * n else "no"
    print(f"n = {n:>2}   f(n) = {f(n):>3}   4n^2 = {4 * n * n:>3}   {ok}")
```

```text
n =  1   f(n) =  15   4n^2 =   4   no
n =  2   f(n) =  29   4n^2 =  16   no
n =  3   f(n) =  49   4n^2 =  36   no
n =  4   f(n) =  75   4n^2 =  64   no
n =  5   f(n) = 107   4n^2 = 100   no
n =  6   f(n) = 145   4n^2 = 144   no
n =  7   f(n) = 189   4n^2 = 196   yes
n =  8   f(n) = 239   4n^2 = 256   yes
n =  9   f(n) = 295   4n^2 = 324   yes
n = 10   f(n) = 357   4n^2 = 400   yes
```

<!-- slide -->

```javascript
// Big-O by its definition: is 3n² + 5n + 7 <= 4n² from some n0 onwards?

const f = (n) => 3 * n * n + 5 * n + 7;

for (let n = 1; n <= 10; n++) {
  const ok = f(n) <= 4 * n * n ? "yes" : "no";
  const p = (x, w) => String(x).padStart(w);
  const row = `f(n) = ${p(f(n), 3)}   4n^2 = ${p(4 * n * n, 3)}`;
  console.log(`n = ${p(n, 2)}   ${row}   ${ok}`);
}
```

```text
n =  1   f(n) =  15   4n^2 =   4   no
n =  2   f(n) =  29   4n^2 =  16   no
n =  3   f(n) =  49   4n^2 =  36   no
n =  4   f(n) =  75   4n^2 =  64   no
n =  5   f(n) = 107   4n^2 = 100   no
n =  6   f(n) = 145   4n^2 = 144   no
n =  7   f(n) = 189   4n^2 = 196   yes
n =  8   f(n) = 239   4n^2 = 256   yes
n =  9   f(n) = 295   4n^2 = 324   yes
n = 10   f(n) = 357   4n^2 = 400   yes
```

````

It fails for n up to 6 and holds from 7 on (and keeps holding: 4n² - f(n) = n² - 5n - 7 only grows from there). So c = 4 and n₀ = 7 prove that f(n) = O(n²). Since f(n) ≥ 3n² for every n ≥ 1, c = 3 and n₀ = 1 prove f(n) = Ω(n²) as well, so f(n) = Θ(n²).

Two consequences surprise people:

- **O is only a ceiling.** 3n² + 5n + 7 is also O(n³), and O(2ⁿ): those ceilings are true, just useless. When you state a complexity, give the tightest one you can.
- **In interviews, "O" usually means Θ.** When someone says "this is O(n log n)" they almost always mean "this grows like n log n". Answer the same way, but know the difference: it is a common follow-up question.

> [!tip] A loose version that is enough for everyday work: f is O(g) if f / g stays below some fixed number as n grows. For 3n² + 5n + 7 over n² the ratio falls towards 3, so it stays below 4 (from n = 7 on): O(n²).

## Best, worst and average case

Big-O and the **case** are two separate questions. The case says *which input* you are talking about; O, Ω and Θ say how tightly you bound the work for it.

Searching a list of n items one by one:

- **Best case:** the item is first. 1 step: Θ(1).
- **Worst case:** the item is last, or missing. n steps: Θ(n).
- **Average case:** if every position is equally likely, about n / 2 steps: Θ(n).

When people say "linear search is O(n)" they mean the worst case, and that is the one to quote by default: a judge's hidden tests, and real traffic, contain the worst input sooner or later. The average case matters for structures such as hash tables, whose lookups are O(1) on average and O(n) in a worst case that good hash functions make very unlikely.

> [!pitfall] "Big-O means worst case, Big-Omega means best case" is a common mix-up. They are not the same idea: the worst case of linear search is Θ(n), so it is O(n) **and** Ω(n); the best case is Θ(1).

## Counting loop iterations

Here is the method. Most of the time it is all you need.

```mermaid
flowchart TD
  A["Find every loop, including<br>hidden ones: in, slicing, sort"] --> B["How many times does<br>each loop run?"]
  B --> C{"Is one loop<br>inside another?"}
  C -->|"yes"| D["Multiply the counts<br>(add up the rows when the<br>inner loop changes length)"]
  C -->|"no, one after the other"| E["Add the counts"]
  D --> F["Keep the biggest term,<br>drop the constants"]
  E --> F
```

How many times a single loop runs depends on how its variable moves:

- **It adds a fixed step** (`i += 3`): about n / 3 rounds. Still O(n): a step of 3, 10 or 1,000 is a constant.
- **It multiplies or divides by a fixed number** (`i *= 2`, `n //= 10`): about log n rounds. O(log n).
- **It stops at the square root** (`while i * i <= n`): about √n rounds. O(√n).
- **It counts to a constant** (`for j in range(10)`): 10 rounds whatever n is. O(1).

For nested loops, ask whether the inner loop's length depends on the outer one. If it does not, multiply. If it does, add up its lengths row by row, as lecture 4 did for the number triangle: 1 + 2 + ... + n = n(n + 1) / 2, which is O(n²).

The example counts six loop shapes for n = 1,000 and checks each count against its formula:

<!-- play: loop-shapes -->

````carousel

```python
# Count the iterations of six loop shapes; check each against a formula.
import math

n = 1000
counts = {}

c = 0
for i in range(0, n, 3):          # step 3
    c += 1
counts["step of 3"] = (c, math.ceil(n / 3))

c = 0
for i in range(n):                # inner loop starts where the outer one is
    for j in range(i, n):
        c += 1
counts["j from i to n"] = (c, n * (n + 1) // 2)

c, i = 0, 1
while i < n:                      # i doubles
    i *= 2
    c += 1
counts["i doubles"] = (c, math.ceil(math.log2(n)))

c = 0
for i in range(n):                # n times a doubling loop
    j = 1
    while j < n:
        j *= 2
        c += 1
counts["n x doubling"] = (c, n * math.ceil(math.log2(n)))

c, i = 0, 1
while i * i <= n:                 # up to the square root
    i += 1
    c += 1
counts["i * i <= n"] = (c, math.isqrt(n))

c = 0
for i in range(n):                # three nested loops, each to 10
    for j in range(10):
        for k in range(10):
            c += 1
counts["n x 10 x 10"] = (c, 100 * n)

for name, (got, formula) in counts.items():
    print(f"{name:<14} {got:>8,}  formula {formula:>8,}")
```

```text
step of 3           334  formula      334
j from i to n   500,500  formula  500,500
i doubles            10  formula       10
n x doubling     10,000  formula   10,000
i * i <= n           31  formula       31
n x 10 x 10     100,000  formula  100,000
```

<!-- slide -->

```javascript
// Count the iterations of six loop shapes; check each against a formula.

const n = 1000;
const counts = [];
let c;

c = 0;
for (let i = 0; i < n; i += 3) c += 1;              // step 3
counts.push(["step of 3", c, Math.ceil(n / 3)]);

c = 0;
for (let i = 0; i < n; i++) {                 // inner loop starts at i
  for (let j = i; j < n; j++) c += 1;
}
counts.push(["j from i to n", c, (n * (n + 1)) / 2]);

c = 0;
for (let i = 1; i < n; i *= 2) c += 1;              // i doubles
counts.push(["i doubles", c, Math.ceil(Math.log2(n))]);

c = 0;
for (let i = 0; i < n; i++) {                 // n times a doubling loop
  for (let j = 1; j < n; j *= 2) c += 1;
}
counts.push(["n x doubling", c, n * Math.ceil(Math.log2(n))]);

c = 0;
for (let i = 1; i * i <= n; i++) c += 1;            // up to the square root
counts.push(["i * i <= n", c, Math.floor(Math.sqrt(n))]);

c = 0;
for (let i = 0; i < n; i++) {                       // three nested loops
  for (let j = 0; j < 10; j++) for (let k = 0; k < 10; k++) c += 1;
}
counts.push(["n x 10 x 10", c, 100 * n]);

const fmt = (x) => x.toLocaleString("en-US").padStart(8);
for (const [name, got, formula] of counts) {
  console.log(`${name.padEnd(14)} ${fmt(got)}  formula ${fmt(formula)}`);
}
```

```text
step of 3           334  formula      334
j from i to n   500,500  formula  500,500
i doubles            10  formula       10
n x doubling     10,000  formula   10,000
i * i <= n           31  formula       31
n x 10 x 10     100,000  formula  100,000
```

````

| Loop shape | Rounds | Big-O |
|---|---|---|
| `i` from 0 to n, step 3 | ⌈n / 3⌉ | O(n) |
| `j` from `i` to n inside `i` from 0 to n | n(n + 1) / 2 | O(n²) |
| `i` doubles until it reaches n | ⌈log₂ n⌉ | O(log n) |
| a doubling loop inside a loop of n | n · ⌈log₂ n⌉ | O(n log n) |
| `i * i <= n` | ⌊√n⌋ | O(√n) |
| two loops to 10 inside a loop of n | 100n | O(n) |

The last row is the reminder that **nesting is not what makes code slow; the lengths are.** Three nested loops can be O(n), and one innocent-looking line can be O(n).

**Different inputs get different letters.** A loop over a list of n orders followed by a loop over m customers is O(n + m), not O(n). A loop over the orders with a loop over the customers inside it is O(n · m), not O(n²): if there are a million orders and ten customers, that difference is everything.

## Logarithms without fear

A logarithm answers one question: **how many times can you halve n before you reach 1?** That number is log₂ n.

<!-- play: halving -->

````carousel

```python
# How many times can you halve n before reaching 1? That count is log2(n).
import math

for n in (16, 1_000, 1_000_000, 10**9, 10**12):
    halvings, m = 0, n
    while m > 1:
        m //= 2
        halvings += 1
    log = math.log2(n)
    print(f"n = {n:>17,}   halvings {halvings:>2}   log2(n) = {log:5.1f}")
```

```text
n =                16   halvings  4   log2(n) =   4.0
n =             1,000   halvings  9   log2(n) =  10.0
n =         1,000,000   halvings 19   log2(n) =  19.9
n =     1,000,000,000   halvings 29   log2(n) =  29.9
n = 1,000,000,000,000   halvings 39   log2(n) =  39.9
```

<!-- slide -->

```javascript
// How many times can you halve n before reaching 1? That count is log2(n).

for (const n of [16, 1_000, 1_000_000, 10 ** 9, 10 ** 12]) {
  let halvings = 0;
  for (let m = n; m > 1; m = Math.floor(m / 2)) halvings += 1;
  const shown = n.toLocaleString("en-US").padStart(17);
  const log = Math.log2(n).toFixed(1).padStart(5);
  const h = String(halvings).padStart(2);
  console.log(`n = ${shown}   halvings ${h}   log2(n) = ${log}`);
}
```

```text
n =                16   halvings  4   log2(n) =   4.0
n =             1,000   halvings  9   log2(n) =  10.0
n =         1,000,000   halvings 19   log2(n) =  19.9
n =     1,000,000,000   halvings 29   log2(n) =  29.9
n = 1,000,000,000,000   halvings 39   log2(n) =  39.9
```

````

The halvings column is ⌊log₂ n⌋, which is why it sits just under the exact value. Read the bottom row again: a **million million** items need only 39 halvings. That is the power of O(log n), and why binary search, balanced trees and database indexes are so fast: the input can grow a thousand times and the work grows by only ten steps.

Three facts make logs easy to handle:

- **Halving and doubling are the same count.** "Halve n until 1" and "double 1 until n" both take about log₂ n rounds.
- **The base does not matter in Big-O.** log₁₀ n is log₂ n divided by about 3.32, a constant, so O(log₂ n) = O(log₁₀ n) = O(log n). A loop that removes one decimal digit at a time (`n //= 10`) is O(log n) too.
- **Logs and bits are the same thing.** A number n has ⌊log₂ n⌋ + 1 bits, which is why lecture 5's loops over the bits of a number were O(log n).

| n | 10³ | 10⁶ | 10⁹ | 10¹² | 10¹⁸ |
|---|---|---|---|---|---|
| log₂ n, about | 10 | 20 | 30 | 40 | 60 |

## Nested loops that are not n²

Two nested loops are not always O(n²). Count what the inner loop does **in total**, not per round.

Take a sorted list and count the pairs whose values differ by at most k. The obvious way checks every pair. A better way keeps two positions: `j` walks forward through the list, and `i` trails behind, moving forward only while `nums[j] - nums[i]` is too big. `i` is never reset; it only ever moves forward. So across the whole run it moves at most n times, and the inner `while` does at most n rounds **altogether**, not n rounds each time. O(n) in total.

````carousel

```python
# Nested loops are not always n²: here the inner pointer never goes back.


def close_pairs(nums, k):
    """Pairs i < j of a sorted list with nums[j] - nums[i] <= k."""
    count = steps = 0
    i = 0
    for j in range(len(nums)):          # j: the right end of a pair
        while nums[j] - nums[i] > k:    # i only ever moves forward
            i += 1
            steps += 1
        count += j - i                  # i..j-1 are all close to j
        steps += 1
    return count, steps


def close_pairs_brute(nums, k):
    count = steps = 0
    for i in range(len(nums)):
        for j in range(i + 1, len(nums)):
            steps += 1
            count += nums[j] - nums[i] <= k
    return count, steps


for n in (1_000, 2_000):
    nums = [3 * x for x in range(n)]    # sorted: 0, 3, 6, 9, ...
    a, fast = close_pairs(nums, 10)
    b, slow = close_pairs_brute(nums, 10)
    print(f"n = {n:,}: {a:,} pairs ({b:,})   {fast:,} steps vs {slow:,}")
```

```text
n = 1,000: 2,994 pairs (2,994)   1,996 steps vs 499,500
n = 2,000: 5,994 pairs (5,994)   3,996 steps vs 1,999,000
```

<!-- slide -->

```javascript
// Nested loops are not always n²: here the inner pointer never goes back.

function closePairs(nums, k) {
  // Pairs i < j of a sorted list with nums[j] - nums[i] <= k.
  let count = 0, steps = 0, i = 0;
  for (let j = 0; j < nums.length; j++) {  // j: the right end of a pair
    while (nums[j] - nums[i] > k) {        // i only ever moves forward
      i += 1;
      steps += 1;
    }
    count += j - i;                        // i..j-1 are all close to j
    steps += 1;
  }
  return [count, steps];
}

function closePairsBrute(nums, k) {
  let count = 0, steps = 0;
  for (let i = 0; i < nums.length; i++) {
    for (let j = i + 1; j < nums.length; j++) {
      steps += 1;
      if (nums[j] - nums[i] <= k) count += 1;
    }
  }
  return [count, steps];
}

const f = (x) => x.toLocaleString("en-US");
for (const n of [1_000, 2_000]) {
  const nums = Array.from({ length: n }, (_, x) => 3 * x); // 0, 3, 6, ...
  const [a, fast] = closePairs(nums, 10);
  const [b, slow] = closePairsBrute(nums, 10);
  const steps = `${f(fast)} steps vs ${f(slow)}`;
  console.log(`n = ${f(n)}: ${f(a)} pairs (${f(b)})   ${steps}`);
}
```

```text
n = 1,000: 2,994 pairs (2,994)   1,996 steps vs 499,500
n = 2,000: 5,994 pairs (5,994)   3,996 steps vs 1,999,000
```

````

Same answers, and the fast version's steps double when n doubles while the slow version's quadruple. This pattern, **two pointers**, comes back many times in the program, and the idea of counting work in total across all the rounds has a name you will meet next lecture: **amortised analysis**.

The opposite trap is a single line that hides a loop. These all look like one step and are not:

| Code (Python / JavaScript) | Cost | Why |
|---|---|---|
| `x in a_list` / `arr.includes(x)` | O(n) | compares with the items one by one |
| `x in a_set` / `set.has(x)` | O(1) on average | jumps to the right place by hashing |
| `a[1:]` / `arr.slice(1)` | O(n) | copies the items |
| `a.insert(0, x)`, `a.pop(0)` / `arr.unshift(x)`, `arr.shift()` | O(n) | moves every other item along by one |
| `a.append(x)`, `a.pop()` / `arr.push(x)`, `arr.pop()` | O(1) | works at the end; nothing moves |
| `sorted(a)` / `arr.sort()` | O(n log n) | sorting |
| `len(a)` / `arr.length` | O(1) | the length is stored |

JavaScript engines sometimes make `shift()` cheaper than this, but do not count on it. When you need to add and remove at both ends, Python's `collections.deque` does both in O(1).

Put an O(n) line inside a loop of n and you have O(n²), which is exactly what happened to the shop's job in the story: `if customer in kept_list`.

> [!note] Building a string with `s = s + piece` in a loop may copy the whole string every time, which makes the loop O(n²). CPython often avoids the copy and JavaScript engines use clever string representations, but neither is promised. Collect the pieces in a list and `"".join(pieces)` (or `parts.join("")` in JavaScript) once at the end: O(n), everywhere.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| You want to know a program's growth | Count steps at n, 2n and 4n and look at the ratios | Time it once and guess |
| Stating a complexity | Give the tightest bound: Θ, or the "O" an interviewer means by it | Give a true but loose ceiling such as O(n³) for an O(n²) loop |
| Two different inputs | O(n + m) or O(n · m) | O(n) or O(n²): you lose the information |
| A loop with `i *= 2` or `n //= 10` | O(log n) | O(n): it is not counting one by one |
| A nested loop whose inner pointer never goes back | Count its moves in total: often O(n) | O(n²) on sight |
| `if x in some_list` inside a loop | Use a set or a dict: O(1) average per check | Leave it: O(n²) in total |
| `while i * i <= n` | O(√n): for n = 10¹² that is 10⁶ rounds | Treat it as O(n) and give up on it |
| A loop to a fixed 26 or 100 | O(1) | O(n): it does not grow with the input |
| Comparing two O(n log n) sorts | Measure: the constants decide | Expect Big-O to say which is faster |

## Cheat sheet

| When you see | Think |
|---|---|
| A formula, an index, a dict or set lookup | O(1) |
| `i *= 2`, `i //= 2`, `n //= 10` | O(log n) |
| `i * i <= n` | O(√n) |
| One loop over the input, a constant amount of work inside | O(n) |
| A sort, or a halving loop inside a loop of n | O(n log n) |
| Every pair of items | O(n²) |
| Inner loop from `i` to n | n(n + 1) / 2: O(n²) |
| Loops one after the other | Add: O(n + m) |
| Loops one inside the other | Multiply: O(n · m) |
| Two pointers that only move forward | O(n) in total |
| Every subset / every ordering | O(2ⁿ) / O(n!) |
| "Prove f(n) = O(g(n))" | Find c and n₀ with f(n) ≤ c · g(n) for all n ≥ n₀ |
| n ≤ 10⁵ in the constraints | O(n log n) or better; O(n²) is 10¹⁰ steps |

## Real-world examples

- **Database indexes.** Ask a database for one row by a column with no index and it reads the whole table: O(n). With an index (a B-tree), it walks down a tree whose every level splits hundreds of ways, so a table of a billion rows needs only a few page reads. PostgreSQL's `EXPLAIN` shows which one you got: a "Seq Scan" or an "Index Scan".
- **`git bisect`.** A build broke somewhere in the last 1,000 commits. `git bisect` tests the middle commit, keeps the half that contains the change, and repeats: about 10 tests instead of up to 1,000, because log₂ 1,000 ≈ 10. This lecture's [Find the First Bad Build](/practice/code/first-bad-build/) problem is the same search.
- **A regex that took down a network.** On 2 July 2019, a new firewall rule at Cloudflare contained a regular expression whose matching work grew explosively with the input (catastrophic backtracking). CPUs across their network went to nearly 100%, and many sites were down for 27 minutes. The pattern looked like one line; its growth was the problem.
- **Hash flooding.** A dict or set lookup is O(1) on average, but if an attacker can send keys that all land in the same place, each insert becomes O(n) and a request with many such keys becomes O(n²). In 2011 researchers showed this against many web platforms; it is why Python, since 3.3, adds a random salt to string hashes on every start.
- **Accidentally quadratic.** A whole blog, *Accidentally Quadratic*, collects real bugs in well-known software where a hidden O(n) inside a loop turned a fast program into a slow one once the input grew: the story at the top of this lecture, many times over.

## Practice

### 1. Count by hand

A loop starts from n and divides it by 3 (whole-number division: `n //= 3` in Python, `n = Math.floor(n / 3)` in JavaScript) until n is 0. How many rounds does it run for n = 81, and for n = 100? What is its Big-O?

<details>
<summary>Answer</summary>

n = 81: 81 → 27 → 9 → 3 → 1 → 0, so **5** rounds. n = 100: 100 → 33 → 11 → 3 → 1 → 0, also **5**. Dividing by 3 each time gives about log₃ n rounds (one more, because it runs until 0, not 1): **O(log n)**.

</details>

### 2. Simplify

Give the Big-O of each: (a) 7n² + 3n log n + 1,000, (b) n + n/2 + n/4 + n/8 + ... + 1, (c) 2ⁿ + n¹⁰, (d) log(n²), (e) 500.

<details>
<summary>Answer</summary>

(a) **O(n²)**: n² outgrows n log n. (b) **O(n)**: the sum is less than 2n. (c) **O(2ⁿ)**: an exponential beats any power in the end, although n¹⁰ is the bigger one for every n from 2 to 58. (d) **O(log n)**: log(n²) = 2 log n. (e) **O(1)**.

</details>

### 3. A loop inside a loop

An outer loop runs `i` from 1 to n. Inside it, `j` starts at 1 and doubles (`j *= 2`) while `j < i`. What is the Big-O of the whole thing?

<details>
<summary>Answer</summary>

The inner loop runs about log₂ i times for each i. Adding those up for i from 1 to n gives log 1 + log 2 + ... + log n, which is at most n log n and at least (n/2) · log(n/2) (the top half of the terms). So it is **Θ(n log n)**.

</details>

### 4. Find the hidden loop

A function removes duplicates from a list and keeps the first copy of each. For every item x it runs `if x not in result: result.append(x)` (in JavaScript, `if (!result.includes(x)) result.push(x)`). It is correct. What is its complexity, and how do you make it O(n)?

<details>
<summary>Answer</summary>

`x not in result` scans the list, up to n items, for each of n items: **O(n²)**. Keep a set of what you have seen beside the list (so the order is kept): `if x not in seen: seen.add(x); result.append(x)`. Each check is O(1) on average, so **O(n)**. In JavaScript use a `Set` and `seen.has(x)`.

</details>

### 5. Prove it

Show from the definition that 2n + 10 = O(n). Is it also Ω(n), and so Θ(n)?

<details>
<summary>Answer</summary>

Try c = 3: 2n + 10 ≤ 3n exactly when n ≥ 10. So **c = 3, n₀ = 10** works, and 2n + 10 = O(n). For the lower bound, 2n + 10 ≥ 2n for every n ≥ 1, so **c = 2, n₀ = 1** shows Ω(n). Both hold: **Θ(n)**. (Many other choices of c and n₀ work too; you need only one.)

</details>

### 6. Read the constraints

n ≤ 10⁵ and the time limit is one second. Which of these fit: O(n²), O(n log n), O(n√n), O(n log² n)?

<details>
<summary>Answer</summary>

n² = 10¹⁰: **no**. n log n ≈ 10⁵ × 17 ≈ 1.7 × 10⁶: **yes**. n√n ≈ 10⁵ × 316 ≈ 3.2 × 10⁷: **yes**, with care in a slow language. n log² n ≈ 10⁵ × 289 ≈ 2.9 × 10⁷: **yes**. Only the quadratic one is out.

</details>

> [!check]
> - I can say what happens to O(1), O(log n), O(n), O(n log n) and O(n²) work when n doubles
> - I can simplify a step count by dropping lower terms and constants, and I know when constants still matter
> - I can explain O, Ω and Θ, and prove a bound by finding c and n₀
> - I can count the rounds of stepped, doubling, square-root, constant and dependent nested loops
> - I can read log₂ n as the number of halvings, and I know the base does not matter in Big-O
> - I can spot one-line O(n) operations inside loops, and two-pointer loops that are O(n) in total

## Project: a growth detective

Write a tool that guesses the Big-O of a function by experiment.

1. Give each function under test a step counter (a global, or an object passed in) and have it add 1 for each unit of work.
2. Write `ratios(f, sizes)` that runs `f` at n, 2n, 4n and 8n and prints the step counts and the ratio between neighbours.
3. Write `guess(ratio)`: about 1 means O(1), between 1 and 1.3 O(log n) (look at the *difference*: it goes up by one each time), about 1.4 O(√n), about 2 O(n), a bit over 2 O(n log n), about 4 O(n²), about 8 O(n³).
4. Test it on seven functions: one for each class, including a halving loop, a `while i * i <= n` loop, a dependent nested loop and the two-pointer loop from this lecture.
5. Then try to fool it. f(n) = 1,000n + n² looks linear at small n: at which n does your detective start answering O(n²)? Explain why, using the definition of Big-O.

## Interview questions

> [!interview] "What is the difference between Big-O, Big-Omega and Big-Theta?"
> Big-O is an upper bound: f grows no faster than g, f(n) ≤ c · g(n) from some n₀ on. Big-Omega is a lower bound: f(n) ≥ c · g(n). Big-Theta is both, a tight bound. They are separate from best, worst and average case, which pick the input: linear search's worst case is Θ(n) and its best case is Θ(1). In everyday talk "O" usually means the tight bound.

> [!interview] "Is O(2n) different from O(n)? When do constants matter?"
> As Big-O they are the same set: constants are dropped because they depend on the machine and on what you call a step, and they do not change how the work grows. They matter when you compare two algorithms of the same class, or work with small inputs: an O(n) pass with a slow hash lookup per item can lose to an O(n) pass with one addition, and simple O(n²) sorts beat O(n log n) ones on a handful of items, which is why real sort functions switch to them for short runs.

> [!interview] "Two nested loops means O(n²). True?"
> Not always. It depends on how many times the inner loop runs in total. If its length is a constant, the code is O(n). If the inner pointer only moves forward and is never reset, as in two pointers or a sliding window, it moves at most n times overall, so the code is O(n). And if the inner loop halves or doubles, it is O(n log n). Count the inner work across the whole run, not per round.

> [!interview] "What is the time complexity of this?" (a loop with `i *= 2` inside a loop of n)
> The outer loop runs n times; the inner one starts at 1 and doubles until it reaches n, so about log₂ n rounds. They are nested and independent, so multiply: O(n log n). If the inner loop went up to the outer variable `i` instead of n, the total would be log 1 + log 2 + ... + log n, which is still Θ(n log n).

## Quiz

1. What is the Big-O of 4n² + 100n + 7?
   - A) O(4n²)
   - B) O(n²)
   - C) O(n² + n)
   - D) O(100n)
2. How many times does `i = 1; while i < n: i *= 3` run, as a Big-O?
   - A) O(1)
   - B) O(log n)
   - C) O(n / 3)
   - D) O(n)
3. A loop over n orders is followed (not nested) by a loop over m customers. What is the total?
   - A) O(n)
   - B) O(n · m)
   - C) O(n + m)
   - D) O(n²)
4. f(n) = 3n² + 5. Which statement is **false**?
   - A) f(n) = O(n²)
   - B) f(n) = O(n³)
   - C) f(n) = Θ(n³)
   - D) f(n) = Ω(n)
5. A program takes 2 seconds for n = 100,000 and 8 seconds for n = 200,000. What is its growth most likely to be?
   - A) O(log n)
   - B) O(n)
   - C) O(n log n)
   - D) O(n²)
6. What is the Big-O of `for i in range(n): for j in range(i, i + 5): ...`?
   - A) O(n)
   - B) O(n log n)
   - C) O(n²)
   - D) O(5ⁿ)

<details>
<summary>Show Answer Key</summary>

1. **B**: drop the lower terms and the constant 4. A and C are not wrong as sets, but they are not simplified.
2. **B**: i is multiplied by 3 each round, so about log₃ n rounds.
3. **C**: loops one after the other add. B would be nested loops.
4. **C**: f grows like n², not n³, so it is not Θ(n³). It is O(n³) (a loose ceiling) and Ω(n) (a loose floor).
5. **D**: doubling n made it four times slower.
6. **A**: the inner loop always runs 5 times: 5n in all.

</details>

For more practice, take the full quiz set [Big-O and counting loops](/practice/quiz/big-o-and-counting-loops/) (16 questions, each with an explanation).

## Glossary

- **Time complexity:** how the number of steps a program takes grows with the size of its input.
- **Growth rate:** what happens to the work when the input grows; the easiest test is to double n.
- **Big-O, O(g):** an upper bound. f(n) = O(g(n)) if f(n) ≤ c · g(n) for some constant c and every n from some n₀ on.
- **Big-Omega, Ω(g):** a lower bound: f(n) ≥ c · g(n) from some n₀ on.
- **Big-Theta, Θ(g):** a tight bound: both O(g) and Ω(g).
- **Dominant term:** the term of a step count that grows fastest, and the only one Big-O keeps.
- **Logarithm, log₂ n:** how many times n can be halved before reaching 1; the base does not matter in Big-O.
- **Best, worst and average case:** the work on the easiest input, the hardest input, and on a typical input.
- **Two pointers:** two positions moving through a list in the same direction, each only forward, so the total work is O(n).
- **Catastrophic backtracking:** a regular expression whose matching work grows explosively with the input.

## Practice problems for this lecture

The problem map sets 16 quiz items for this lecture's day (Time-Complexity-1, AMORTIZED2, Identifying O(log n) Complexity and others). It gives only their titles, so their questions are not on this site. This quiz set covers the same ground, with an explanation for every answer:

| Quiz | Questions | |
|---|---|---|
| Big-O and counting loops | 16 | [Take the quiz](/practice/quiz/big-o-and-counting-loops/) |

And problems to solve, where the complexity is the whole point:

| Problem | Level | |
|---|---|---|
| Sum of a Range: a formula, because b can be 10¹⁸ | Beginner | [Solve it now](/practice/code/range-sum/) |
| Count Multiples in a Range: two divisions, no loop | Beginner | [Solve it now](/practice/code/count-multiples-in-range/) |
| Find the First Bad Build: at most 64 checks for 10¹⁸ builds (online assessment) | Intermediate | [Solve it now](/practice/code/first-bad-build/) |
| Count Close Pairs: nested loops that are O(n) (online assessment) | Intermediate | [Solve it now](/practice/code/count-close-pairs/) |
| Fix Quadratic String Building: a hidden copy inside a loop | Intermediate | [Solve it now](/practice/code/fix-quadratic-string-building/) |

## Go deeper on the site

- [Introduction to Problem Solving](../01-introduction-to-problem-solving/README.md): lecture 4's budget table, which this lecture's Big-O plugs into
- [Time Complexity 2](../05-time-complexity-2/README.md): the next lecture: memory (space complexity), amortised analysis and choosing an approach from the constraints
- [Big-O and data structures](/practice/quiz/big-o-and-data-structures/): a quiz on what list, dict, set, heap and deque operations cost
- [Database indexes](/practice/quiz/database-indexes/): a quiz on the O(log n) lookups from the real-world examples
- The [problem map](/practice/problem-map/#lecture-7): this lecture's items in the program's order

## Further reading & sources

- [Competitive Programmer's Handbook](https://cses.fi/book/book.pdf) (Antti Laaksonen), chapter 2 - time complexity for programming contests, with the table of what fits in a second.
- [Big O notation](https://en.wikipedia.org/wiki/Big_O_notation) - the formal definitions, the family of notations, and their history.
- [Asymptotic notation](https://www.khanacademy.org/computing/computer-science/algorithms/asymptotic-notation/a/asymptotic-notation) (Khan Academy) - Θ, O and Ω explained step by step, with pictures.
- [Introduction to Algorithms, 6.006](https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/) (MIT OpenCourseWare) - free lectures and notes; the first ones cover asymptotic analysis.
- [TimeComplexity](https://wiki.python.org/moin/TimeComplexity) (Python wiki) - what each list, deque, set and dict operation costs in CPython.
- [Big-O cheat sheet](https://www.bigocheatsheet.com/) - the costs of common data structure operations and sorts on one page.
- [Details of the Cloudflare outage on July 2, 2019](https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/) - the regular expression whose work exploded, explained by the people who fixed it.
- [object.\_\_hash\_\_](https://docs.python.org/3/reference/datamodel.html#object.__hash__) (Python docs) - why string hashes are salted: to stop inputs chosen to make dict inserts quadratic.
- [Accidentally Quadratic](https://accidentallyquadratic.tumblr.com/) - real O(n²) bugs found in well-known software.
- [git bisect](https://git-scm.com/docs/git-bisect) and [Using EXPLAIN](https://www.postgresql.org/docs/current/using-explain.html) (PostgreSQL) - a logarithmic search through history, and how to see whether a query scans or uses an index.

## Next

Previous: [Bit Manipulation 2](../03-bit-manipulation-2/README.md) · Next: [Time Complexity 2](../05-time-complexity-2/README.md) · Track overview: [Track: Problem Solving Foundations 1](../README.md)
