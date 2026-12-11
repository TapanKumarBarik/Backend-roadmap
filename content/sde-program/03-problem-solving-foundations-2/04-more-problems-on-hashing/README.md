# More Problems on Hashing

<!-- hero: hashing -->
**Track 03: Problem Solving Foundations 2 · Lecture 20 of 182 · Day 21** · Prerequisites: [Introduction to Hashing](../03-introduction-to-hashing/README.md) (lecture 19): sets, maps, counting, two-sum and a running total seen twice; [Prefix Sums and Carry Forward 1](../../02-problem-solving-foundations-1/08-prefix-sums-and-carry-forward-1/README.md) (lecture 11): P[b] − P[a] is the sum of a run; [Bit Manipulation 2](../../02-problem-solving-foundations-1/03-bit-manipulation-2/README.md) (lecture 6): XOR cancels itself

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/03-problem-solving-foundations-2/04-more-problems-on-hashing.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Ask for the partner, not the pair.** To count pairs whose sum, difference or XOR has a given value, take each value x, work out the value that would complete a pair (`t − x`, `x ± k`, `x ^ b`) and look it up. In `1, 4, 6, 7, 3, 4, 10, 0, 6, 2` that finds 6 pairs with sum 10, 8 with difference 3 and 5 with XOR 6, the same as trying all 45 pairs.
> 2. **A map of running totals counts the runs that add up to k.** For each total, count the earlier totals equal to `total − k`. In `2, -1, 3, 1, -2, 4, 0, 3` with k = 4 there are 4 runs, found in 8 steps instead of 36 sums, and the map must start with the total 0 once.
> 3. **Start counting only where `x − 1` is missing.** The longest run of consecutive numbers among 1,000 scrambled ones costs 2,000 looks, against 500,500 when every number counts upward on its own.
> 4. **A table can hold more than a count.** A letter's place in a made-up alphabet, a Sudoku key `(digit, row, 4)`, or how often each number is in the current window: with `1, 2, 1, 3, 4, 2, 3, 3, 3, 5` and windows of 4 the distinct counts are 3, 4, 4, 3, 3, 2, 2.
> 5. **Two traps decide many answers.** Two pointers needs positive values: on `7, -2, 1` with target 6 it finds nothing and the map finds the whole list. And in JavaScript `-7 % 5` is −2, not 3, so a remainder used as a key needs one more step.

## Roadmap

Lecture 19 built the table and used it four ways: a set that asks "seen it?", a counting map, two-sum, and a running total that comes round again. In each of them the key was a thing you already had: the value, or the running total. The problems of this lecture look different from each other (a sum, a difference, an XOR, a run of consecutive numbers, a custom alphabet, a Sudoku board, a window) and have one thing in common: the key is something you **work out**, and choosing it is the whole solution. The partner a value needs, the number just before it, the remainder of a total, the place of a letter, the unit a cell belongs to.

The lecture goes through the day's seven problems, each with working code in Python and JavaScript, and the places where the quick answer is wrong: a window that cannot handle a negative number, a remainder that changes sign between languages, a set that has to hold a key with three parts.

After this lecture you will be able to:

- count the runs of a list that add up to k with a map of running totals, and say why the map starts with the total 0
- say when two pointers is enough (every value positive) and when the map is needed
- count the pairs whose sum, difference or XOR has a given value in one pass, by looking up the partner, and handle k = 0 and a negative k
- find the longest run of consecutive numbers in O(n) by counting upward only from the numbers that start a run
- use a map as a rank table for a custom alphabet, a set of keys made of parts to check a Sudoku board, and a count map to follow a sliding window
- use the remainder of a running total as a key, and avoid the negative-remainder trap in JavaScript

> [!key] The key of a hash table is chosen, not given: a running total, the partner `target − x` or `x ^ b`, the number `x − 1` before this one, a letter's place, a `(digit, unit)` pair, a count per number in a window. Choosing it turns runs with a given sum, pairs by sum, difference or XOR, the longest run of consecutive numbers, a custom alphabet order, a Sudoku check and distinct counts in a window into single passes.

## A story: the stall's notebook

A market stall keeps a notebook. (This scene is made up to show an idea; it is not a record of a real stall.) Each evening the owner writes one number: the total taken since the first day, in hundreds of coins. A day with more refunds than sales makes the total go down. After 8 days the owner asks: "On how many stretches of consecutive days did we take exactly 4?"

There are 36 stretches in 8 days, and adding up each of them is the slow way. The notebook already has the answer to each one. The takings from day a + 1 to day b are the total on evening b minus the total on evening a. So the question for tonight is not "which stretches end today?" but "how many earlier evenings had a total exactly 4 less than tonight's?". If tonight's total is 4, an evening with a total of 0 qualifies, and the evening before the first day, with its total of 0, is one.

She keeps a second sheet, a tally of how often each total has been written, and for each evening she reads one line of it. The notebook is a list of running totals (lecture 11), the tally is a map (lecture 19), and the thing she looks up, tonight's total minus 4, is a key that was *worked out*. The rest of the lecture is that move, six more times.

## Choosing the key

Each question below can be answered by trying every run, pair or position, and each takes a single pass once the key is right. The table says what is looked up, what the key is, and what the value stored with it is.

| Question | What you look up | Key of the table | Value stored |
|---|---|---|---|
| How many runs add up to k? | `total − k` | a running total | how many times it has appeared |
| A run that adds up to B, values all positive | nothing (two pointers) or `total − B` | a running total | where it first appeared |
| How many pairs have sum t, difference k or XOR b? | `t − x`, `x − k` and `x + k`, `x ^ b` | a value | how many times it has appeared |
| Longest run of consecutive numbers | `x − 1`, then `x + 1`, `x + 2`, ... | a number | nothing (a set) |
| Are the words sorted in a made-up alphabet? | each letter | a letter | its place in the alphabet |
| Does a Sudoku board break a rule? | `(digit, row, 4)`, `(digit, column, 7)`, `(digit, box, 1)` | a digit with a unit | nothing (a set) |
| How many different numbers are in each window? | the number entering, the number leaving | a number | how many times it is in the window |

Every row uses lecture 19's table; what changes is the question asked of it. Two things stay the same all the way through. A lookup is one look on average, so each pass is O(n). And the **order of the two steps matters**: look first, then store, so that an item does not answer its own question.

## Prefix sums with a map that counts

The running total (prefix sum) P[k] is the sum of the first k values, with P[0] = 0, and the run from place a to place b − 1 adds up to P[b] − P[a]. Lecture 19 asked when that is 0, which is when two totals are equal. Asking when it is k instead changes the look-up from "this total" to "this total minus k":

> The run a..b−1 adds up to k **exactly when** P[a] = P[b] − k.

So walk through the list once. At each place b, the number of runs that end there and add up to k is the number of earlier places a whose total is P[b] − k. A map from each running total to how many times it has appeared answers that in one look, and adding them over all places counts every run once. Two details: the map holds the **count** and not just "seen", because several earlier places can have the same total and each is a separate run; and it starts with `{0: 1}`, the total before any value, so that a run starting at the very first value can be found.

```mermaid
flowchart LR
  X["next value x"] --> T["total = total + x"]
  T --> L["hits = seen[total − k]"]
  L --> C["count = count + hits"]
  C --> S["seen[total] = seen[total] + 1"]
  S --> X
```

The program below walks the notebook of the story: the eight takings 2, −1, 3, 1, −2, 4, 0, 3 and k = 4. It prints, for every value, the total, the total to look for, how many earlier totals matched and the count so far, and then checks the count against the slow way of trying all 36 runs.

<!-- play: prefix-count -->
````carousel

```python
# How many runs of the list add up to k? The run a..b-1 has the sum
# P[b] - P[a], so it adds up to k exactly when P[a] == P[b] - k. For each
# running total, ask how many earlier totals have that value.
nums = [2, -1, 3, 1, -2, 4, 0, 3]
k = 4

# How often each running total has appeared. The total 0 is there before
# the first value, so a run may start at the very beginning.
seen = {0: 1}
total = 0
count = 0
print("  x total need hits count")
for x in nums:
    total += x
    need = total - k
    hits = seen.get(need, 0)
    count += hits
    seen[total] = seen.get(total, 0) + 1
    print(str(x).rjust(3), str(total).rjust(5), str(need).rjust(4),
          str(hits).rjust(4), str(count).rjust(5))
print("runs that add up to", k, ":", count)

# The same count by trying every run.
brute = 0
for a in range(len(nums)):
    for b in range(a + 1, len(nums) + 1):
        if sum(nums[a:b]) == k:
            brute += 1
print("by trying every run:", brute)
```

```text
  x total need hits count
  2     2   -2    0     0
 -1     1   -3    0     0
  3     4    0    1     1
  1     5    1    1     2
 -2     3   -1    0     2
  4     7    3    1     3
  0     7    3    1     4
  3    10    6    0     4
runs that add up to 4 : 4
by trying every run: 4
```

<!-- slide -->

```javascript
// How many runs of the list add up to k? The run a..b-1 has the sum
// P[b] - P[a], so it adds up to k exactly when P[a] == P[b] - k. For each
// running total, ask how many earlier totals have that value.
const nums = [2, -1, 3, 1, -2, 4, 0, 3];
const k = 4;

// How often each running total has appeared. The total 0 is there before
// the first value, so a run may start at the very beginning.
const seen = new Map([[0, 1]]);
let total = 0;
let count = 0;
const pad = (v, w) => String(v).padStart(w);
console.log("  x total need hits count");
for (const x of nums) {
  total += x;
  const need = total - k;
  const hits = seen.get(need) ?? 0;
  count += hits;
  seen.set(total, (seen.get(total) ?? 0) + 1);
  console.log(pad(x, 3), pad(total, 5), pad(need, 4), pad(hits, 4),
    pad(count, 5));
}
console.log("runs that add up to", k, ":", count);

// The same count by trying every run.
let brute = 0;
for (let a = 0; a < nums.length; a++) {
  let sum = 0;
  for (let b = a; b < nums.length; b++) {
    sum += nums[b];
    if (sum === k) brute += 1;
  }
}
console.log("by trying every run:", brute);
```

```text
  x total need hits count
  2     2   -2    0     0
 -1     1   -3    0     0
  3     4    0    1     1
  1     5    1    1     2
 -2     3   -1    0     2
  4     7    3    1     3
  0     7    3    1     4
  3    10    6    0     4
runs that add up to 4 : 4
by trying every run: 4
```

````

Read the table row by row. The first two totals, 2 and 1, look for −2 and −3, which have not appeared, so nothing is found. At the third value the total is 4 and the total to look for is 0: the starting 0 is in the map, so the run `2, -1, 3` is found. At the fourth value the total is 5 and the total to look for is 1, which is the total after the second value: the run `3, 1`. Then 3 finds nothing, and at the sixth value the total 7 looks for 3 and finds the run `4`. The seventh value is a 0, so the total is 7 again, it looks for 3 once more and finds the run `4, 0`, and only then is 7 stored a second time. The four runs are `2, -1, 3`, `3, 1`, `4` and `4, 0`, and the count agrees with the 36 runs tried one by one.

> [!model] The order is **look, then store**. If the total were stored before the lookup, a k of 0 would find every place matching itself: the program would count n runs of sum 0 that do not exist. With the lookup first, the map holds only the totals of earlier places, so every match is a run with at least one value. With k = 0 this is lecture 19's question, and a total that has appeared c times gives c(c − 1) / 2 runs of sum 0; in this list the total 7 appears twice and there is exactly one run that adds up to 0, the single value `0`.

The cost is one lookup and one update per value: O(n) on average, with a map of at most n + 1 totals. For 100,000 values there are 5,000,050,000 runs and 100,000 steps.

### When two pointers is enough

Many problems ask for **a** run with a given sum and promise that every value is positive: "find the run of positive numbers that adds up to B". Then there is no need for a map, because the sum of a run only grows when you add a value on the right and only shrinks when you drop one on the left. Keep a window `[left, right]`. Add the next value on the right; while the sum is too big, drop values from the left; if the sum is exactly the target, that is the run. Each value enters the window once and leaves once, so it is O(n) time and **O(1) memory**, which beats the map.

When the values are positive, two runs with the same sum cannot start at the same place, and a run that ends later also starts later, so the first run the scan finds is the one that starts earliest.

With a negative value, the argument fails: the sum can fall when a value is added, so "too big" no longer means that the left end must move, and dropping a value can throw away a run that was needed. The map has no such assumption. The program below finds the run with both methods on positive values, then on the list `7, -2, 1` with the target 6.

````carousel

```python
# Find a run of the list that adds up to target, in two ways.

def with_window(nums, target):
    # Grow the run on the right; while it is too big, shrink it from the
    # left. This is right only when every value is positive.
    left = 0
    total = 0
    for right, x in enumerate(nums):
        total += x
        while total > target and left <= right:
            total -= nums[left]
            left += 1
        if total == target:
            return nums[left:right + 1]
    return None

def with_map(nums, target):
    # Remember where each running total first appeared.
    first = {0: 0}
    total = 0
    for k, x in enumerate(nums, 1):
        total += x
        if total - target in first:
            return nums[first[total - target]:k]
        first.setdefault(total, k)
    return None

def show(run):
    return "none" if run is None else "[" + ", ".join(map(str, run)) + "]"

nums = [3, 1, 4, 1, 5, 9, 2, 6]
for target in [14, 15, 100]:
    w = show(with_window(nums, target))
    m = show(with_map(nums, target))
    print(f"target {target}: window {w}, map {m}")

# One negative value, and the window loses the run.
mixed = [7, -2, 1]
print("values", show(mixed), "and target 6")
print("window", show(with_window(mixed, 6)))
print("map   ", show(with_map(mixed, 6)))
```

```text
target 14: window [3, 1, 4, 1, 5], map [3, 1, 4, 1, 5]
target 15: window [1, 5, 9], map [1, 5, 9]
target 100: window none, map none
values [7, -2, 1] and target 6
window none
map    [7, -2, 1]
```

<!-- slide -->

```javascript
// Find a run of the list that adds up to target, in two ways.

function withWindow(nums, target) {
  // Grow the run on the right; while it is too big, shrink it from the
  // left. This is right only when every value is positive.
  let left = 0;
  let total = 0;
  for (let right = 0; right < nums.length; right++) {
    total += nums[right];
    while (total > target && left <= right) {
      total -= nums[left];
      left += 1;
    }
    if (total === target) return nums.slice(left, right + 1);
  }
  return null;
}

function withMap(nums, target) {
  // Remember where each running total first appeared.
  const first = new Map([[0, 0]]);
  let total = 0;
  for (let k = 1; k <= nums.length; k++) {
    total += nums[k - 1];
    const need = total - target;
    if (first.has(need)) return nums.slice(first.get(need), k);
    if (!first.has(total)) first.set(total, k);
  }
  return null;
}

const show = (run) => (run === null ? "none" : "[" + run.join(", ") + "]");

const nums = [3, 1, 4, 1, 5, 9, 2, 6];
for (const target of [14, 15, 100]) {
  const w = show(withWindow(nums, target));
  const m = show(withMap(nums, target));
  console.log(`target ${target}: window ${w}, map ${m}`);
}

// One negative value, and the window loses the run.
const mixed = [7, -2, 1];
console.log("values", show(mixed), "and target 6");
console.log("window", show(withWindow(mixed, 6)));
console.log("map   ", show(withMap(mixed, 6)));
```

```text
target 14: window [3, 1, 4, 1, 5], map [3, 1, 4, 1, 5]
target 15: window [1, 5, 9], map [1, 5, 9]
target 100: window none, map none
values [7, -2, 1] and target 6
window none
map    [7, -2, 1]
```

````

On positive values the two agree on all three targets, and no run adds up to 100. On `7, -2, 1` the window adds 7, sees 7 > 6, and drops it, leaving nothing; then the rest, −2 and 1, never reaches 6. The run is the whole list, 7 − 2 + 1 = 6, and the map finds it because the total 6 looks for the total 0 it started with.

> [!pitfall] Two pointers is the right tool exactly when the values are positive, and the wrong one for a list with negatives or zeros-and-negatives mixed. If a problem does not say "positive", assume it can be negative and use the map.

### A different key: the remainder

A run adds up to a multiple of k when P[b] − P[a] is a multiple of k, which is when the two totals leave the **same remainder** when divided by k. So the key is the remainder of the total, and the map counts how many times each remainder has appeared. The map starts with the remainder 0 for the total 0, as before.

A side result follows from counting remainders: a list of k or more values always has a run whose sum is a multiple of k. There are n + 1 totals and only k remainders, so with n ≥ k two totals must share one. Any 5 whole numbers contain a run whose sum is a multiple of 5.

The trap is a negative total. In Python the remainder of a division always has the sign of the divisor, so `-7 % 5` is 3 and every remainder is between 0 and k − 1. The Python documentation states it: "The modulo operator always yields a result with the same sign as its second operand (or zero)". In JavaScript the `%` operator is a *remainder* and it takes the sign of the left side, so `-7 % 5` is −2; MDN says "It always takes the sign of the dividend" and gives `((n % d) + d) % d` to get a true modulo. A total that should have remainder 3 would get −2 and not match the totals that really have remainder 3. The program counts the runs of `-3, 4, -5, 6, 2, -4, 7` whose sum is a multiple of 5; the JavaScript slide counts once with plain `%` and once with the fix.

````carousel

```python
# How many runs add up to a multiple of k? Two running totals with the
# same remainder mod k differ by a multiple of k, so the key is the
# remainder, and the map counts how often each remainder has appeared.
def count_runs(nums, k):
    seen = {0: 1}
    total = 0
    count = 0
    for x in nums:
        total += x
        r = total % k
        count += seen.get(r, 0)
        seen[r] = seen.get(r, 0) + 1
    return count

nums = [-3, 4, -5, 6, 2, -4, 7]
k = 5

# Python's % gives 0 to k-1 even for a negative total: -7 % 5 is 3.
print("-7 % 5 =", -7 % 5)
print("runs whose sum is a multiple of", k, ":", count_runs(nums, k))

# The same count by trying every run.
brute = 0
for a in range(len(nums)):
    for b in range(a + 1, len(nums) + 1):
        if sum(nums[a:b]) % k == 0:
            brute += 1
print("by trying every run:", brute)
```

```text
-7 % 5 = 3
runs whose sum is a multiple of 5 : 5
by trying every run: 5
```

<!-- slide -->

```javascript
// How many runs add up to a multiple of k? Two running totals with the
// same remainder mod k differ by a multiple of k, so the key is the
// remainder, and the map counts how often each remainder has appeared.
function countRuns(nums, k, remainder) {
  const seen = new Map([[0, 1]]);
  let total = 0;
  let count = 0;
  for (const x of nums) {
    total += x;
    const r = remainder(total, k);
    count += seen.get(r) ?? 0;
    seen.set(r, (seen.get(r) ?? 0) + 1);
  }
  return count;
}

const nums = [-3, 4, -5, 6, 2, -4, 7];
const k = 5;

// JavaScript's % keeps the sign of the left side: -7 % 5 is -2. A
// negative total then gets a remainder from -4 to 0, not 0 to 4, and
// totals that should match no longer do. One more step fixes it.
console.log("-7 % 5 =", -7 % 5);
const plain = (a, m) => a % m;
const mod = (a, m) => ((a % m) + m) % m;
console.log("with plain %:", countRuns(nums, k, plain));
const fixed = countRuns(nums, k, mod);
console.log("runs whose sum is a multiple of", k, ":", fixed);

// The same count by trying every run.
let brute = 0;
for (let a = 0; a < nums.length; a++) {
  let sum = 0;
  for (let b = a; b < nums.length; b++) {
    sum += nums[b];
    if (sum % k === 0) brute += 1;
  }
}
console.log("by trying every run:", brute);
```

```text
-7 % 5 = -2
with plain %: 2
runs whose sum is a multiple of 5 : 5
by trying every run: 5
```

````

The answer is 5. With plain `%` JavaScript counts only 2: the totals −3 and −4 get the remainders −3 and −4 instead of 2 and 1, so they never meet the totals 2, 7 and 1 that they should pair with. Python gets the right answer with no extra step, and the JavaScript fix is the one the MDN page recommends. In both languages the program is checked by trying every run.

## Pairs: solve for the partner

Lecture 19's two-sum asked, for each value x, whether the partner `target − x` had been seen. The same move works for any relation where you can **solve for the partner** once x is known:

| The pair (x, y) must satisfy | The partner of x |
|---|---|
| x + y = t | `y = t − x` |
| x − y = k or y − x = k | `y = x − k` or `y = x + k` |
| x XOR y = b | `y = x ^ b` |

The XOR line works because XOR undoes itself: if `y = x ^ b` then `x ^ y = x ^ x ^ b = b`, since a value XOR-ed with itself is 0 (Wikipedia: "bits XOR-ed with themselves are always zero"). This is the cancelling of lecture 6, where RAID parity recovers a lost block by XOR-ing the others.

The counting version needs a **count** of how often each earlier value occurred, because each earlier copy of the partner makes a separate pair, and it needs the order **look first, then store** so a value is not paired with itself. One function does all three relations: it takes the list of partners of x as a parameter.

````carousel

```python
# Count the pairs i < j whose values stand in some relation, in one pass.
# For each value x, work out which partner values would complete a pair,
# and add up how many of them have been seen already.
def count_pairs(nums, partners):
    seen = {}
    pairs = 0
    for x in nums:
        for p in partners(x):
            pairs += seen.get(p, 0)
        seen[x] = seen.get(x, 0) + 1
    return pairs

# The same count by trying every pair.
def brute(nums, related):
    n = len(nums)
    return sum(1 for i in range(n) for j in range(i + 1, n)
               if related(nums[i], nums[j]))

nums = [1, 4, 6, 7, 3, 4, 10, 0, 6, 2]
relations = [
    ("sum is 10", lambda x: [10 - x], lambda a, b: a + b == 10),
    ("differ by 3", lambda x: [x - 3, x + 3], lambda a, b: abs(a - b) == 3),
    ("xor is 6", lambda x: [x ^ 6], lambda a, b: a ^ b == 6),
    ("xor is 0", lambda x: [x ^ 0], lambda a, b: a ^ b == 0),
]
print("pairs where".ljust(12), "one pass", "every pair")
for name, partners, related in relations:
    fast = count_pairs(nums, partners)
    every = brute(nums, related)
    print(name.ljust(12), str(fast).rjust(8), str(every).rjust(10))
```

```text
pairs where  one pass every pair
sum is 10           6          6
differ by 3         8          8
xor is 6            5          5
xor is 0            2          2
```

<!-- slide -->

```javascript
// Count the pairs i < j whose values stand in some relation, in one pass.
// For each value x, work out which partner values would complete a pair,
// and add up how many of them have been seen already.
function countPairs(nums, partners) {
  const seen = new Map();
  let pairs = 0;
  for (const x of nums) {
    for (const p of partners(x)) pairs += seen.get(p) ?? 0;
    seen.set(x, (seen.get(x) ?? 0) + 1);
  }
  return pairs;
}

// The same count by trying every pair.
function brute(nums, related) {
  let pairs = 0;
  for (let i = 0; i < nums.length; i++) {
    for (let j = i + 1; j < nums.length; j++) {
      if (related(nums[i], nums[j])) pairs += 1;
    }
  }
  return pairs;
}

const nums = [1, 4, 6, 7, 3, 4, 10, 0, 6, 2];
const relations = [
  ["sum is 10", (x) => [10 - x], (a, b) => a + b === 10],
  ["differ by 3", (x) => [x - 3, x + 3], (a, b) => Math.abs(a - b) === 3],
  ["xor is 6", (x) => [x ^ 6], (a, b) => (a ^ b) === 6],
  ["xor is 0", (x) => [x ^ 0], (a, b) => (a ^ b) === 0],
];
console.log("pairs where".padEnd(12), "one pass", "every pair");
for (const [name, partners, related] of relations) {
  const fast = String(countPairs(nums, partners)).padStart(8);
  const every = String(brute(nums, related)).padStart(10);
  console.log(name.padEnd(12), fast, every);
}
```

```text
pairs where  one pass every pair
sum is 10           6          6
differ by 3         8          8
xor is 6            5          5
xor is 0            2          2
```

````

The three counts, 6, 8 and 5, equal the counts of trying all 45 pairs of the 10 values, and the XOR with b = 0 counts the pairs of equal values: 4 and 4, 6 and 6. For b = 0 the partner of x is x itself, which is why the lookup must come before the store; the copy of x that is being processed has not been stored yet, and only an earlier copy is found. The difference needs two partners, `x − 3` and `x + 3`, since the earlier value can be on either side.

### Differences: k = 0 and a negative k

"Are there two different places i and j with a[i] − a[j] = k?" is the same lookup with a yes-or-no answer, so a set is enough. Two edge cases decide most failures. A pair (i, j) and the pair (j, i) have differences k and −k, so there is a solution for k exactly when there is one for −k, and the program can work with |k|. And when k is 0 the partners `x − 0` and `x + 0` are x itself: a single value must not match itself, and a pair of equal values at two places must match. Looking before storing does both.

````carousel

```python
# Are there two different places i and j with nums[i] - nums[j] == k?
# a - b == k and b - a == -k describe the same pair, so only |k| matters.
def has_difference(nums, k):
    k = abs(k)
    seen = set()
    for x in nums:
        if x - k in seen or x + k in seen:
            return True
        seen.add(x)
    return False

cases = [
    ([8, 3], 5),
    ([8, 3], -5),
    ([8, 3], 4),
    ([5], 0),
    ([5, 5], 0),
    ([5, 9, 5], 4),
]
for nums, k in cases:
    print(nums, "k =", k, "->", "yes" if has_difference(nums, k) else "no")

# The cost: 1,000 even numbers and an odd k, so no pair exists.
big = list(range(0, 2000, 2))
pairs = len(big) * (len(big) - 1) // 2
print("every pair:", pairs, "lookups:", 2 * len(big))
print("answer:", "yes" if has_difference(big, 3) else "no")
```

```text
[8, 3] k = 5 -> yes
[8, 3] k = -5 -> yes
[8, 3] k = 4 -> no
[5] k = 0 -> no
[5, 5] k = 0 -> yes
[5, 9, 5] k = 4 -> yes
every pair: 499500 lookups: 2000
answer: no
```

<!-- slide -->

```javascript
// Are there two different places i and j with nums[i] - nums[j] == k?
// a - b == k and b - a == -k describe the same pair, so only |k| matters.
function hasDifference(nums, k) {
  k = Math.abs(k);
  const seen = new Set();
  for (const x of nums) {
    if (seen.has(x - k) || seen.has(x + k)) return true;
    seen.add(x);
  }
  return false;
}

const cases = [
  [[8, 3], 5],
  [[8, 3], -5],
  [[8, 3], 4],
  [[5], 0],
  [[5, 5], 0],
  [[5, 9, 5], 4],
];
for (const [nums, k] of cases) {
  const answer = hasDifference(nums, k) ? "yes" : "no";
  console.log(`[${nums.join(", ")}] k = ${k} -> ${answer}`);
}

// The cost: 1,000 even numbers and an odd k, so no pair exists.
const big = Array.from({ length: 1000 }, (_, i) => 2 * i);
const pairs = (big.length * (big.length - 1)) / 2;
console.log("every pair:", pairs, "lookups:", 2 * big.length);
console.log("answer:", hasDifference(big, 3) ? "yes" : "no");
```

```text
[8, 3] k = 5 -> yes
[8, 3] k = -5 -> yes
[8, 3] k = 4 -> no
[5] k = 0 -> no
[5, 5] k = 0 -> yes
[5, 9, 5] k = 4 -> yes
every pair: 499500 lookups: 2000
answer: no
```

````

`[8, 3]` has the pair for k = 5 and for k = −5 and none for k = 4. `[5]` with k = 0 is no, because the one 5 has not been stored when it is looked up; `[5, 5]` with k = 0 is yes. In the last line, 1,000 even numbers and an odd k have no pair, every pair is 499,500 and the set needs 2,000 lookups (two per value).

> [!pitfall] A count of pairs can be larger than a 32-bit integer: 100,000 equal values with b = 0 make 4,999,950,000 pairs, more than 2,147,483,647. Python integers and JavaScript numbers hold it; in Java or C++ the counter must be a 64-bit type. JavaScript's `^` has its own limit: MDN says it converts both operands to 32-bit integers, and "numbers with more than 32 bits get their most significant bits discarded", so XOR of values above 2³¹ − 1 needs `BigInt`.

## The longest run of consecutive numbers

> Given numbers in any order, find the length of the longest run `x, x+1, x+2, ...` that all occur among them.

Sorting works: put the numbers in order and count the longest stretch where each is one more than the one before (ignoring repeats), which is O(n log n). To avoid the sort, the question is "is `x + 1` in the list?", a membership question for a set.

The first idea is to put the numbers in a set and, from every number, count upward while the next number is present. It is right and slow: a run of 1,000 numbers is counted from its first number (1,000 looks), from its second number (999 looks), and so on, 500,500 looks for one run. The fix is to count a run only once, **from its first number**. A number x is the first of its run when `x − 1` is **not** in the set, so every number asks that one question first and skips itself if the answer is yes.

```mermaid
flowchart LR
  A["39<br>not in the set"] -.-> B["40<br>start"]
  B --> C["41"]
  C --> D["42"]
  D --> E["43"]
  E -.-> F["44<br>not in the set"]
```

Each number is looked at once to ask whether it starts a run, and each start walks over its own run once. Runs do not overlap, so over the whole pass every number is walked over at most once: 2n looks at most, O(n) on average. The program counts the looks. In the first list the runs are `5`, `7 8 9`, `40 41 42 43` and `100`; the second is 1,000 numbers that make one run in a scrambled order.

<!-- play: run-starts -->
````carousel

```python
# The longest run of whole numbers that follow each other (4, 5, 6, ...)
# among values given in any order. `looks` counts the questions we ask
# of the set: "is this number in it?".
def longest_run(nums, only_starts):
    values = set(nums)
    best = 0
    looks = 0
    for x in values:
        if only_starts:
            looks += 1
            # x is in the middle of a run: skip it
            if x - 1 in values:
                continue
        length = 1
        looks += 1
        while x + length in values:
            length += 1
            looks += 1
        best = max(best, length)
    return best, looks

nums = [41, 7, 40, 9, 8, 100, 42, 5, 43]
print("runs: 5 | 7 8 9 | 40 41 42 43 | 100")
print("longest:", longest_run(nums, True)[0])

# 1,000 numbers that make one run, in a scrambled order.
one_run = [(i * 7) % 1000 for i in range(1000)]
for only_starts in [False, True]:
    best, looks = longest_run(one_run, only_starts)
    label = "from run starts" if only_starts else "from every number"
    print(label.ljust(18), "longest", best, "looks", looks)
```

```text
runs: 5 | 7 8 9 | 40 41 42 43 | 100
longest: 4
from every number  longest 1000 looks 500500
from run starts    longest 1000 looks 2000
```

<!-- slide -->

```javascript
// The longest run of whole numbers that follow each other (4, 5, 6, ...)
// among values given in any order. `looks` counts the questions we ask
// of the set: "is this number in it?".
function longestRun(nums, onlyStarts) {
  const values = new Set(nums);
  let best = 0;
  let looks = 0;
  for (const x of values) {
    if (onlyStarts) {
      looks += 1;
      // x is in the middle of a run: skip it
      if (values.has(x - 1)) continue;
    }
    let length = 1;
    looks += 1;
    while (values.has(x + length)) {
      length += 1;
      looks += 1;
    }
    best = Math.max(best, length);
  }
  return [best, looks];
}

const nums = [41, 7, 40, 9, 8, 100, 42, 5, 43];
console.log("runs: 5 | 7 8 9 | 40 41 42 43 | 100");
console.log("longest:", longestRun(nums, true)[0]);

// 1,000 numbers that make one run, in a scrambled order.
const oneRun = Array.from({ length: 1000 }, (_, i) => (i * 7) % 1000);
for (const onlyStarts of [false, true]) {
  const [best, looks] = longestRun(oneRun, onlyStarts);
  const label = onlyStarts ? "from run starts" : "from every number";
  console.log(label.padEnd(18), "longest", best, "looks", looks);
}
```

```text
runs: 5 | 7 8 9 | 40 41 42 43 | 100
longest: 4
from every number  longest 1000 looks 500500
from run starts    longest 1000 looks 2000
```

````

The longest run is 4 in the first list. In the second, counting from every number costs 500,500 looks and counting from the starts costs 2,000: 1,000 questions "does it start a run?" (the 999 numbers inside the run answer "no" and stop) plus one walk of 1,000. The set also removes repeated numbers, which is why `[1, 2, 2, 3]` has a longest run of 3.

> [!model] A hash table cannot answer "what is the next larger number?", but it answers "is *this* number here?" in one look, and the problem is built from the second. Walking along `x + 1, x + 2, ...` asks one such question per step.

## A table that stores a rank: sorted in a made-up alphabet

> Given a list of words and an alphabet order, are the words in dictionary order?

Dictionary order compares two words letter by letter and stops at the first place where they differ: the word with the earlier letter comes first. If one word is the start of the other, the shorter comes first: `app` before `apple`. Wikipedia states the same prefix rule for lexicographic order: if a is a prefix of b, then a is smaller. All of this works in any alphabet, and only the answer to "which of two letters is earlier?" changes. A table that stores each letter's **place** in the alphabet turns that question into two lookups.

Two more facts shorten the work. Comparing two neighbouring words needs only the first place where they differ, so a pair costs at most the length of the shorter word. And dictionary order is transitive (if each word is at or before the next, then each is at or before every later word), so it is enough to compare **neighbours**: n − 1 pairs, and not all n(n − 1) / 2.

````carousel

```python
# Are the words in dictionary order, when the alphabet is `order`?
# A map from each letter to its place in the alphabet turns "which
# letter comes first?" into one lookup per letter.
def in_order(words, order):
    rank = {letter: place for place, letter in enumerate(order)}
    for a, b in zip(words, words[1:]):
        if not may_come_first(a, b, rank):
            return False
    return True

def may_come_first(a, b, rank):
    for x, y in zip(a, b):
        if x != y:
            return rank[x] < rank[y]
    # One word starts with the other: the shorter one goes first.
    return len(a) <= len(b)

normal = "abcdefghijklmnopqrstuvwxyz"
keyboard = "qwertyuiopasdfghjklzxcvbnm"
tests = [
    (["eat", "ant", "sit"], normal),
    (["eat", "ant", "sit"], keyboard),
    (["queen", "quiet", "was"], keyboard),
    (["quiet", "queen", "was"], keyboard),
    (["app", "apple"], normal),
    (["apple", "app"], normal),
    (["tea", "tea", "ten"], normal),
]
for words, order in tests:
    name = "normal" if order == normal else "keyboard"
    print(", ".join(words).ljust(18), name.ljust(9),
          "yes" if in_order(words, order) else "no")
```

```text
eat, ant, sit      normal    no
eat, ant, sit      keyboard  yes
queen, quiet, was  keyboard  yes
quiet, queen, was  keyboard  no
app, apple         normal    yes
apple, app         normal    no
tea, tea, ten      normal    yes
```

<!-- slide -->

```javascript
// Are the words in dictionary order, when the alphabet is `order`?
// A map from each letter to its place in the alphabet turns "which
// letter comes first?" into one lookup per letter.
function inOrder(words, order) {
  const rank = new Map([...order].map((letter, place) => [letter, place]));
  for (let i = 0; i + 1 < words.length; i++) {
    if (!mayComeFirst(words[i], words[i + 1], rank)) return false;
  }
  return true;
}

function mayComeFirst(a, b, rank) {
  const shorter = Math.min(a.length, b.length);
  for (let i = 0; i < shorter; i++) {
    if (a[i] !== b[i]) return rank.get(a[i]) < rank.get(b[i]);
  }
  // One word starts with the other: the shorter one goes first.
  return a.length <= b.length;
}

const normal = "abcdefghijklmnopqrstuvwxyz";
const keyboard = "qwertyuiopasdfghjklzxcvbnm";
const tests = [
  [["eat", "ant", "sit"], normal],
  [["eat", "ant", "sit"], keyboard],
  [["queen", "quiet", "was"], keyboard],
  [["quiet", "queen", "was"], keyboard],
  [["app", "apple"], normal],
  [["apple", "app"], normal],
  [["tea", "tea", "ten"], normal],
];
for (const [words, order] of tests) {
  const name = order === normal ? "normal" : "keyboard";
  const answer = inOrder(words, order) ? "yes" : "no";
  console.log(words.join(", ").padEnd(18), name.padEnd(9), answer);
}
```

```text
eat, ant, sit      normal    no
eat, ant, sit      keyboard  yes
queen, quiet, was  keyboard  yes
quiet, queen, was  keyboard  no
app, apple         normal    yes
apple, app         normal    no
tea, tea, ten      normal    yes
```

````

The same words, `eat, ant, sit`, are out of order in the normal alphabet (e comes after a) and in order in the keyboard alphabet `qwertyuiop...`, where e comes before a. `queen, quiet` is in order because the first difference is e against i, and e is earlier on the keyboard row. `app, apple` is in order and `apple, app` is not: the loop finds no letter that differs, and the answer comes from the lengths. Equal words, as in `tea, tea`, are allowed.

> [!pitfall] The check "no letter differs, so the words are equal" is wrong when the lengths differ. `apple` before `app` is out of order, and a loop that finishes without finding a difference and returns True accepts it.

Choosing a different order for the same letters is called collation. Wikipedia says that "Languages have different conventions for treating modified letters and certain letter combinations", and gives examples: German and Turkish dictionaries do not agree on where ö goes. Software that sorts text for a person uses a collation to decide, which is a rank table with more rules.

## A key made of parts: a Sudoku board

A Sudoku board is a 9 × 9 grid with nine 3 × 3 boxes, and each row, each column and each box may hold each of the digits 1 to 9 once (Wikipedia: "each column, each row, and each of the nine 3×3 subgrids ... contains all of the digits from 1 to 9"). The question here is smaller than solving it: is a partly filled board allowed so far, with no digit twice in any row, column or box? Empty cells are ignored, and the board need not be solvable.

There are 27 **units** (9 rows, 9 columns, 9 boxes), and each filled cell lies in 3 of them. For each filled cell, the program needs to ask for each of its 3 units whether the digit has been seen there. The key is the three things together: the digit, the kind of unit, and which one. One set of such keys is enough; no table of 27 sets is needed. The box of the cell in row r and column c is `r // 3 * 3 + c // 3`, numbered like this:

| | columns 0–2 | columns 3–5 | columns 6–8 |
|---|---|---|---|
| **rows 0–2** | 0 | 1 | 2 |
| **rows 3–5** | 3 | 4 | 5 |
| **rows 6–8** | 6 | 7 | 8 |

The board below has 33 digits, so the set ends with 99 keys at most (3 per digit). The first run says `ok`. The second puts a 2 into row 2, column 2: the row has no other 2 and neither does the column, but the box in the top left corner already holds a 2, and only the box key notices. The third puts two 8s in row 4.

````carousel

```python
# Is a partly filled 9 x 9 Sudoku board allowed so far? No digit may
# appear twice in a row, a column or a 3 x 3 box. One set holds a key for
# every (digit, kind of unit, which unit) already placed.
def check(board):
    seen = set()
    for r in range(9):
        for c in range(9):
            d = board[r][c]
            if d == ".":
                continue
            box = r // 3 * 3 + c // 3
            for kind, which in [("row", r), ("column", c), ("box", box)]:
                key = (d, kind, which)
                if key in seen:
                    return f"{d} twice in {kind} {which}"
                seen.add(key)
    return "ok"

board = [
    ".23..6..9",
    "4...89.23",
    "78.......",
    "..4.6.8..",
    "5678....4",
    ".9.23..6.",
    "3..67...2",
    "6....2.4.",
    ".1.3....8",
]
print(check(board))

# Put a 2 in row 2, column 2 (counting from 0). No row or column has
# two 2s now, but the box in the top left corner does.
board[2] = "782......"
print(check(board))

# Put an 8 next to the 8 in row 4: the row has two.
board[2] = "78......."
board[4] = "56788...4"
print(check(board))
```

```text
ok
2 twice in box 0
8 twice in row 4
```

<!-- slide -->

```javascript
// Is a partly filled 9 x 9 Sudoku board allowed so far? No digit may
// appear twice in a row, a column or a 3 x 3 box. One set holds a key for
// every (digit, kind of unit, which unit) already placed.
function check(board) {
  const seen = new Set();
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const d = board[r][c];
      if (d === ".") continue;
      const box = Math.floor(r / 3) * 3 + Math.floor(c / 3);
      const units = [["row", r], ["column", c], ["box", box]];
      for (const [kind, which] of units) {
        const key = `${d} ${kind} ${which}`;
        if (seen.has(key)) return `${d} twice in ${kind} ${which}`;
        seen.add(key);
      }
    }
  }
  return "ok";
}

const board = [
  ".23..6..9",
  "4...89.23",
  "78.......",
  "..4.6.8..",
  "5678....4",
  ".9.23..6.",
  "3..67...2",
  "6....2.4.",
  ".1.3....8",
];
console.log(check(board));

// Put a 2 in row 2, column 2 (counting from 0). No row or column has
// two 2s now, but the box in the top left corner does.
board[2] = "782......";
console.log(check(board));

// Put an 8 next to the 8 in row 4: the row has two.
board[2] = "78.......";
board[4] = "56788...4";
console.log(check(board));
```

```text
ok
2 twice in box 0
8 twice in row 4
```

````

> [!pitfall] A key of `(digit, which)` is not enough. The digit 5 in row 3 and the digit 5 in column 3 would both give `(5, 3)` and report a clash that does not exist. The **kind** of unit is part of the key, and the three sets are really one set. In Python the key is a tuple; in JavaScript it is a string such as `5 row 3`, because an array key would be compared by identity (lecture 19). And `r / 3` in JavaScript is a fraction, so the box uses `Math.floor`.

The cost is 81 cells with 3 lookups each: constant, since the board is a fixed size.

## A table as the state of a window

> Given a list and a window size k, how many different numbers are in each window of k neighbours?

For `1, 2, 1, 3, 4, 2, 3, 3, 3, 5` and k = 4 there are 7 windows. Counting the different numbers of each from scratch builds a set of k numbers 7 times. The windows overlap: moving to the next window **adds one number on the right and removes one on the left**, and everything else stays. So keep a map from each number to how many times it is in the window: add the new number's count, subtract the leaving number's, and the number of keys in the map is the answer for that window.

The step that is easy to forget is **deleting a key whose count has fallen to 0**. A key with a count of 0 is not in the window, but it is still a key, so the size of the map would count it. In the program the window `[1, 3, 4, 2]` slides to `[3, 4, 2, 3]`: the only 1 leaves, its count goes to 0, the key is deleted, and the answer is 3 and not 4.

<!-- play: window-counts -->
````carousel

```python
# How many different numbers are in each window of k neighbours?
# The map holds how often each number occurs in the current window.
def distinct_in_windows(nums, k):
    count = {}
    out = []
    for i, x in enumerate(nums):
        count[x] = count.get(x, 0) + 1
        if i >= k:
            old = nums[i - k]
            count[old] -= 1
            if count[old] == 0:
                del count[old]
        if i >= k - 1:
            out.append(len(count))
    return out

nums = [1, 2, 1, 3, 4, 2, 3, 3, 3, 5]
print(distinct_in_windows(nums, 4))

# The same answer by building a fresh set for every window.
fresh = [len(set(nums[i:i + 4])) for i in range(len(nums) - 3)]
print(fresh)

# The work for 1,000 numbers and windows of 100: a fresh set for each
# window adds 100 numbers 901 times; the map adds each number once and
# removes it once.
n, k = 1000, 100
print("fresh set per window:", k * (n - k + 1))
print("sliding map:", n + (n - k))
```

```text
[3, 4, 4, 3, 3, 2, 2]
[3, 4, 4, 3, 3, 2, 2]
fresh set per window: 90100
sliding map: 1900
```

<!-- slide -->

```javascript
// How many different numbers are in each window of k neighbours?
// The map holds how often each number occurs in the current window.
function distinctInWindows(nums, k) {
  const count = new Map();
  const out = [];
  for (let i = 0; i < nums.length; i++) {
    const x = nums[i];
    count.set(x, (count.get(x) ?? 0) + 1);
    if (i >= k) {
      const old = nums[i - k];
      count.set(old, count.get(old) - 1);
      if (count.get(old) === 0) count.delete(old);
    }
    if (i >= k - 1) out.push(count.size);
  }
  return out;
}

const nums = [1, 2, 1, 3, 4, 2, 3, 3, 3, 5];
console.log(`[${distinctInWindows(nums, 4).join(", ")}]`);

// The same answer by building a fresh set for every window.
const fresh = [];
for (let i = 0; i + 4 <= nums.length; i++) {
  fresh.push(new Set(nums.slice(i, i + 4)).size);
}
console.log(`[${fresh.join(", ")}]`);

// The work for 1,000 numbers and windows of 100: a fresh set for each
// window adds 100 numbers 901 times; the map adds each number once and
// removes it once.
const n = 1000;
const k = 100;
console.log("fresh set per window:", k * (n - k + 1));
console.log("sliding map:", n + (n - k));
```

```text
[3, 4, 4, 3, 3, 2, 2]
[3, 4, 4, 3, 3, 2, 2]
fresh set per window: 90100
sliding map: 1900
```

````

The two lists agree: 3, 4, 4, 3, 3, 2, 2. The last lines are the cost for 1,000 numbers and windows of 100: building a set for each window adds 100 numbers 901 times, 90,100 additions, and the sliding map makes 1,900 updates (1,000 additions, 900 removals), whatever the window size. This is the same idea as a running total: update the answer for the next position instead of recomputing it. Another problem on the site slides a window over a string with a table of where each character was last seen: [Longest Substring Without Repeating Characters](/practice/code/longest-substring-without-repeating-characters/).

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| Counting runs with sum k | Start the map with `{0: 1}`, look up `total − k`, then store `total` | An empty map: the runs that start at the first value are missed |
| Counting runs with sum 0 or pairs with XOR 0 | Look first, then store | Store first: every place matches itself |
| A run with a given sum, all values positive | Two pointers: O(n), O(1) memory | A map, which also works but uses O(n) memory |
| A run with a given sum, values that may be negative | The map of totals | Two pointers: "too big, shrink" is wrong when a value is negative |
| Count of pairs | A map that counts each value | A set: two earlier copies of the partner are two pairs |
| Is there a pair? | A set | A count you will not use |
| Pairs with difference k | Partners `x − k` and `x + k` (so the sign of k does not matter) | Partners only on one side, and no case for k = 0 |
| XOR of large values in JavaScript | `BigInt`, or keep values below 2³¹ | `^` on values above 2³¹ − 1: the high bits are discarded |
| A counter of pairs | A 64-bit integer where integers have a size | A 32-bit one: 4,999,950,000 pairs overflow it |
| Remainders of running totals | `total % k` in Python; `((a % m) + m) % m` in JavaScript | Plain `%` in JavaScript when a total can be negative |
| Longest run of consecutive numbers | Count upward only from numbers whose `x − 1` is missing | Counting upward from every number: n² looks for one long run |
| Repeated numbers in that problem | Build a set first | Walk the list: a repeated number is counted twice |
| Words in a made-up alphabet | A letter-to-place map, and the lengths when one word starts the other | Treating "no letter differs" as "equal" |
| Checking sortedness | Compare neighbours: n − 1 pairs | Comparing every pair |
| A key with several parts | A tuple (Python) or a joined string (JavaScript) | `(digit, which)` without the kind of unit, or an array key in JavaScript |
| A count map for a window | Delete the key when its count reaches 0 | Leave a key with the count 0: the size is then wrong |

## Cheat sheet

| When you see | Think |
|---|---|
| "How many runs add up to k?" | Running totals, a map of counts started with `{0: 1}`, look up `total − k` |
| "A run of positive numbers adding up to B" | Two pointers, O(1) memory |
| "Runs whose sum is a multiple of k" | The remainder of the total is the key; fix the sign in JavaScript |
| "Pairs with sum t", "differ by k", "XOR is b" | Look up the partner `t − x`, `x ± k`, `x ^ b`, then store x |
| "Longest run of consecutive numbers" | A set; count only from the numbers whose `x − 1` is missing |
| "Sorted in this alphabet", "custom order" | A letter-to-place map, compare neighbours |
| "No repeats in any row, column or group" | One set of `(item, kind of group, which group)` keys |
| "In every window of size k" | A count map: add one, remove one, delete at 0 |
| The keys are 0 to a few thousand | A counting array (lecture 18) |
| The data is already sorted | Two pointers, no table (lecture 17) |

```mermaid
flowchart TD
  Q["What is asked?"] --> A{"Runs with a<br>given sum?"}
  A -->|positive values| W["Two pointers"]
  A -->|any values| M["Map of running totals"]
  Q --> B{"Pairs by a relation<br>you can solve?"}
  B -->|yes| P["Look up the partner,<br>then store"]
  Q --> C{"Consecutive<br>numbers?"}
  C -->|yes| R["Set, count from<br>run starts"]
  Q --> D{"A window that<br>slides?"}
  D -->|yes| N["Count map, delete at 0"]
  Q --> E{"A rule about<br>groups?"}
  E -->|yes| S["Set of keys with<br>the group in them"]
```

## Real-world examples

- **Balances and statements.** A running balance is a prefix sum, and the net of any stretch of transactions is the difference of two balances. Looking for "the stretches that net to a given amount" is the first section of this lecture.
- **Selective acknowledgments in TCP.** A TCP receiver tells the sender which data has arrived by sending blocks of *contiguous* data: RFC 2018 defines each block by a left edge, the first sequence number of the block, and a right edge, the sequence number immediately following its last. The RFC's abstract says that the sender "can then retransmit only the missing data segments". A set of the numbers received and the "does it start a run?" test is the same idea in miniature.
- **RAID parity.** Wikipedia says XOR "is used in RAID 3–6 for creating parity information", and that if a drive fails, the lost byte can be re-created by XOR-ing the bytes of the remaining drives. That is solving for the partner: with the parity known, the partner of the other blocks is `parity ^ others`.
- **Uniqueness rules in a database.** A unique constraint over several columns is the Sudoku key. The PostgreSQL documentation says it "specifies that the combination of values in the indicated columns is unique across the whole table, though any one of the columns need not be (and ordinarily isn't) unique", and that adding one creates a unique B-tree index on the columns, so a duplicate is found by a lookup.
- **Sorting text for people.** A database or an operating system sorts names under a collation chosen for a language, a rank table with more rules than a table of letters.
- **Counting distinct things in a recent stretch.** "How many different users were active in the last 100 events" is the window with a count map, where the count of 0 must be removed.

## Practice

### 1. The tally by hand

Take the values `1, 2, -3, 3, 1` and k = 3. Write the running total, the total to look for, and the count after each value, starting with `{0: 1}`. Which runs are found?

<details>
<summary>Answer</summary>

The totals are 1, 3, 0, 3, 4. Starting with `seen = {0: 1}`:

1. Value 1: total 1, look for −2. No. Store 1.
2. Value 2: total 3, look for 0. It is in the map once, so one run: **`1, 2`**. Count 1. Store 3.
3. Value −3: total 0, look for −3. No. Store 0, so 0 has been seen twice.
4. Value 3: total 3, look for 0, which has been seen **twice** (before the first value, and after the third value): two runs, **`1, 2, -3, 3`** and **`3`**. Count 3. Store 3, so 3 has been seen twice.
5. Value 1: total 4, look for 1. It has been seen once, so one run: **`2, -3, 3, 1`**. Count 4.

There are 4 runs with sum 3. Trying all 15 runs gives the same four: `1, 2`; `1, 2, -3, 3`; `3`; and `2, -3, 3, 1`.

</details>

### 2. Window or map?

For each, say whether two pointers works or a map is needed: (a) a run of `[4, 1, 7, 2, 9]` that adds up to 10; (b) a run of `[4, -1, 7, 2, -9, 5]` that adds up to 10; (c) the number of runs of `[1, 2, 3, 4]` that add up to 5.

<details>
<summary>Answer</summary>

(a) **Two pointers**: all the values are positive, so the window works. (The run is `1, 7, 2`.) (b) **The map**: there are negative values, so "too big, shrink from the left" is not safe. (c) Either. The values are positive, so a window finds every run: it can find at most one run per right end. The map counts the same runs with no condition on the signs. Only `2, 3` adds up to 5 (`1, 2` is 3, `3, 4` is 7), so the answer is **1**.

</details>

### 3. Pairs by hand

How many pairs (i < j) of `[5, 1, 4, 5, 2]` have a difference of exactly 3? Which have an XOR of 4?

<details>
<summary>Answer</summary>

Differences of 3: `5` and `2` at positions 0 and 4, and `5` and `2` at positions 3 and 4, and `1` and `4` at positions 1 and 2: **3** pairs. For XOR 4, the partner of x is `x ^ 4`: 5 ^ 4 = 1, 1 ^ 4 = 5, 4 ^ 4 = 0, 2 ^ 4 = 6. Walking left to right: 5 finds nothing (store 5); 1 looks for 5 and finds one (the pair at positions 0 and 1); 4 looks for 0, none; the second 5 looks for 1 and finds one (positions 1 and 3); 2 looks for 6, none. **2** pairs.

</details>

### 4. The remainder of a negative total

What is `-8 % 3` in Python, and what is it in JavaScript? Which remainder should the total −8 have, as a key, when k = 3?

<details>
<summary>Answer</summary>

In Python `-8 % 3` is **1**, because −8 = 3 × (−3) + 1. In JavaScript it is **−2**, because −8 = 3 × (−2) + (−2) and the result takes the sign of the left side. As a key the total −8 should be in the class of 1 (it differs by a multiple of 3 from 1, 4, 7, ...), so the JavaScript value must be fixed: `((−8 % 3) + 3) % 3` = `(−2 + 3) % 3` = 1.

</details>

### 5. The longest run by hand

Find the longest run of consecutive numbers in `[10, 3, 11, 2, 12, 5, 4, 3, 13]` and say which numbers start a run.

<details>
<summary>Answer</summary>

The set is `{2, 3, 4, 5, 10, 11, 12, 13}`. A number starts a run when its predecessor is missing: **2** (1 is missing) and **10** (9 is missing). From 2 the run is 2, 3, 4, 5, of length 4; from 10 it is 10, 11, 12, 13, also length 4. The longest is **4**, and the repeated 3 changes nothing, because the set holds it once.

</details>

### 6. Sorted in the keyboard alphabet?

With the order `qwertyuiopasdfghjklzxcvbnm`, are `["tea", "yes", "apple", "app"]` in order?

<details>
<summary>Answer</summary>

`tea` and `yes`: the first letters are t and y, and t is before y on the keyboard row (t is the 5th letter, y the 6th), so this pair is fine. `yes` and `apple`: y is before a (a is the 11th letter), so this pair is fine. `apple` and `app`: no letter differs, and `apple` is longer, so `apple` cannot stand before `app`. The list is **not** in order, because of the last pair.

</details>

### 7. Delete at zero

For the list `[1, 2, 1, 3]` and windows of 2, write the count map after each step, and the answer, with the deletion and without it.

<details>
<summary>Answer</summary>

After the first two values the map is `{1: 1, 2: 1}` and the first window has 2 distinct numbers. Adding the second 1 makes `{1: 2, 2: 1}`; removing the leaving 1 makes `{1: 1, 2: 1}`: 2 distinct. Adding 3 makes `{1: 1, 2: 1, 3: 1}`; removing the leaving 2 makes its count 0. **With** the deletion the map is `{1: 1, 3: 1}`: 2 distinct. **Without** it the map still holds `2: 0` and has 3 keys, so it would say 3, which is wrong.

</details>

## Project: a checker of your own

1. Write `count_runs(nums, k)` with a map of totals, and test it on 500 small random lists, including negative numbers and zeros, against the sum of every run.
2. Add `has_run(nums, target)` with two pointers, and find a list of positive values, and one with a negative value, where the two functions agree and disagree.
3. Write `count_pairs(nums, partners)` of this lecture and use it for a relation of your own: pairs whose product is 12, or whose sum is a multiple of 5. What would the partner of x be, and when does it not exist?
4. Write `longest_run(nums)` with a counter of looks, and measure the looks for a run of 1,000, 10,000 and 100,000 numbers, with and without the "starts only" rule. How does each grow?
5. Write `is_valid_sudoku(board)` and test it on a solved board with one cell changed at a time: the change should be caught in a row, a column or a box, and name which.
6. Write `distinct_in_windows(nums, k)` for every k from 1 to the length of the list, and compare it with a set built for each window.

## Interview questions

> [!interview] "Count the subarrays that add up to k."
> The sum of a run is the difference of two prefix sums, so I look for earlier prefix sums equal to the current total minus k. I keep a map from each total to how many times it has appeared, started with `{0: 1}`, and for each value add `seen[total − k]` to the count and then store the total. It is O(n) on average and O(n) memory, and it works for negative numbers, unlike a window. Looking first and storing second matters when k is 0.

> [!interview] "Find a subarray of positive numbers with a given sum."
> Two pointers: grow the window on the right, shrink it from the left while the sum is too big, and stop when it equals the target. Each value enters and leaves once, so it is O(n) time and O(1) memory. It needs positive values, because with negatives a sum that is too big does not mean the left end should move; then I would use the map of prefix sums.

> [!interview] "Count the pairs whose XOR is b."
> XOR undoes itself, so the partner of x is `x ^ b`. I walk the list with a map of counts: for each x add the count of `x ^ b`, then store x. Looking before storing means a value pairs only with earlier ones, and for b = 0 it counts the pairs of equal values. It is O(n), and the number of pairs can be about n² / 2, so the counter has to be 64-bit in a language with fixed-size integers.

> [!interview] "Find the longest run of consecutive integers in an unsorted array in O(n)."
> Put the numbers in a set. A number starts a run when `x − 1` is not in the set; only from those I count upward while `x + 1`, `x + 2`, ... are present. Every number is walked over at most once, since runs do not overlap, so it is O(n) on average. Counting from every number would be O(n²) for one long run. Sorting is the O(n log n) alternative with no extra table.

> [!interview] "How do you check a Sudoku board for validity?"
> One pass over the 81 cells. For a filled cell I make three keys, `(digit, row, r)`, `(digit, column, c)` and `(digit, box, r // 3 * 3 + c // 3)`, and if any is already in a set the board is invalid; otherwise I add them. The kind of unit must be in the key, or the row 3 and the column 3 would clash. It is constant time for a board of fixed size, and it does not check that the board can be solved.

## Quiz

1. In the map-of-totals method, why does the map start as `{0: 1}`?
   - A) So the dictionary is not empty
   - B) So the count is always at least 1
   - C) So a run that starts at the very first value can be found: its start total is 0
   - D) So that negative numbers work
2. A two-pointers window looks for a run of `[7, -2, 1]` that adds up to 6. What does it find?
   - A) Nothing
   - B) The whole list
   - C) `7, -2`
   - D) `1`
3. In JavaScript, what is `-7 % 5`?
   - A) 3
   - B) −2
   - C) 2
   - D) −3
4. Why does the longest-run solution count upward only from a number whose predecessor is missing?
   - A) The set would raise an error otherwise
   - B) The numbers have to be sorted first
   - C) A number can only be looked at once
   - D) Counting from every number walks a long run again from each of its members, which is O(n²) for one run
5. A Sudoku check keeps `(digit, kind, which)` keys. What goes wrong with `(digit, which)` and no kind?
   - A) Nothing: the kind is optional
   - B) The box number cannot be worked out
   - C) The set grows too fast
   - D) A 5 in row 3 and a 5 in column 3 would both be `(5, 3)` and look like a repeat
6. In a count map that follows a sliding window, why is a key deleted when its count falls to 0?
   - A) The size of the map is the answer, and a key with a count of 0 would still be counted
   - B) To save memory only
   - C) A count cannot be 0
   - D) Python does not allow a 0 in a dictionary

<details>
<summary>Show Answer Key</summary>

1. **C**: The run from the first value to place b has the sum P[b] − P[0] = P[b] − 0, so the total 0 has to be in the map before any value is read.
2. **A**: The window adds 7, sees that 7 is more than 6 and drops it, and then −2 and 1 never reach 6. The run is the whole list, and the map of totals finds it, because the negative number breaks the window's reasoning.
3. **B**: JavaScript's % takes the sign of the left side, so −7 % 5 is −2. Python gives 3. For a remainder used as a key, write `((a % m) + m) % m` in JavaScript.
4. **D**: One run of 1,000 numbers costs 500,500 looks when every number counts upward, and 2,000 when only the first one does.
5. **D**: Rows, columns and boxes are numbered from 0 each, so without the kind the unit 3 of one kind is the unit 3 of another.
6. **A**: For `1, 2, 1, 3, 4, 2, 3, 3, 3, 5` and windows of 4, the window `[3, 4, 2, 3]` has 3 distinct numbers; without the deletion the map would still hold the 1 and say 4.

</details>

For more practice, take the full quiz set [Hashing: choosing the key](/practice/quiz/hashing-choosing-the-key/) (16 questions).

## Glossary

- **Running total (prefix sum):** P[k], the sum of the first k values, with P[0] = 0. The run from place a to place b − 1 adds up to P[b] − P[a].
- **Partner:** the value that completes a pair with x for a given relation: `t − x` for a sum, `x ± k` for a difference, `x ^ b` for an XOR.
- **Two pointers (sliding window):** two places, `left` and `right`, that only move forward; with positive values the sum of the run between them only grows when `right` moves and only shrinks when `left` moves.
- **Remainder (modulo):** what is left when dividing. Python's `%` has the sign of the divisor and JavaScript's has the sign of the dividend, so −7 % 5 is 3 and −2.
- **Pigeonhole principle:** if more things are put into fewer boxes, some box holds two; here, n + 1 running totals into k remainders.
- **Run of consecutive numbers:** values `x, x + 1, x + 2, ...` that all occur; a run starts at the x whose `x − 1` does not occur.
- **Lexicographic (dictionary) order:** comparing words at the first letter where they differ, with a word that is the start of another coming first.
- **Collation:** the rules that put text in a standard order for a language; a rank table with more rules.
- **Composite key:** a key made of several parts, as `(digit, kind, which)`; a tuple in Python, a joined string in JavaScript.
- **Unit (Sudoku):** a row, a column or a 3 × 3 box; a board has 27.
- **Window:** the k neighbours currently in view; it slides by adding one value on the right and removing one on the left.
- **Count map:** a map from each value to how many times it occurs; deleting a key at 0 keeps its size equal to the number of distinct values.

## Practice problems for this lecture

These seven are the day's problems, in the style of an online assessment, easiest first:

| Problem | Level | |
|---|---|---|
| Is Dictionary?: are the words in order under a made-up alphabet? | Beginner | [Solve it now](/practice/code/is-dictionary/) |
| Subarray with given sum: the run of positive numbers that adds up to a target | Beginner | [Solve it now](/practice/code/subarray-with-given-sum/) |
| Longest Consecutive Sequence: the longest run of consecutive numbers | Intermediate | [Solve it now](/practice/code/longest-consecutive-sequence/) |
| Diffk II: are there two places whose values differ by k? | Intermediate | [Solve it now](/practice/code/diffk-ii/) |
| Pairs With Given Xor: how many pairs have the XOR b? | Intermediate | [Solve it now](/practice/code/pairs-with-given-xor/) |
| Valid Sudoku: does a partly filled board break a rule? | Intermediate | [Solve it now](/practice/code/valid-sudoku/) |
| Distinct Numbers in Window: how many different numbers in each window? | Intermediate | [Solve it now](/practice/code/distinct-numbers-in-window/) |

Start with the first two, which ask one question of one pass, then do the pair problems, and last the board and the window, which need a key made of parts and a map that is updated twice per step. Related problems already on the site use the same moves: [Subarray Sum Equals K](/practice/code/subarray-sum-equals-k/), [Two Sum](/practice/code/two-sum/), [Contains Duplicate](/practice/code/contains-duplicate/) and [Longest Substring Without Repeating Characters](/practice/code/longest-substring-without-repeating-characters/).

Take the quiz set as well: [Hashing: choosing the key](/practice/quiz/hashing-choosing-the-key/) (16 questions).

## Go deeper on the site

- [Introduction to Hashing](../03-introduction-to-hashing/README.md): the table itself, counting, two-sum and the zero-sum run this lecture builds on
- [Prefix Sums and Carry Forward 1](../../02-problem-solving-foundations-1/08-prefix-sums-and-carry-forward-1/README.md) and [2](../../02-problem-solving-foundations-1/09-prefix-sums-and-carry-forward-2/README.md): the running totals the first section counts with a map
- [Bit Manipulation 2](../../02-problem-solving-foundations-1/03-bit-manipulation-2/README.md): XOR cancelling, RAID parity and Single Number, the reason the XOR partner works
- [Problem Solving Session](../02-problem-solving-session/README.md): choosing an approach from the limits
- [Strings](../05-strings/README.md): the next lecture
- [Dictionaries](../../../learn/00-python-refresher/03-dictionaries/README.md) and [lists, tuples and sets](../../../learn/00-python-refresher/02-lists-tuples-and-sets/README.md) in the Python refresher
- The [problem map](/practice/problem-map/#lecture-20): this lecture's place in the program

## Further reading & sources

- [Binary arithmetic operations](https://docs.python.org/3/reference/expressions.html#binary-arithmetic-operations) (Python documentation) - the `%` operator: "always yields a result with the same sign as its second operand (or zero)", and the identity `x == (x//y)*y + (x%y)`.
- [Remainder (%)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/Remainder) (MDN) - the result "always takes the sign of the dividend", `-13 % 5` is −3, and `((n % d) + d) % d` as the way to get a modulo.
- [Bitwise XOR (^)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/Bitwise_XOR) (MDN) - operands become 32-bit integers, higher bits are discarded, and BigInt operands are not truncated.
- [Exclusive or](https://en.wikipedia.org/wiki/Exclusive_or) (Wikipedia) - bits XOR-ed with themselves are zero, XOR with a fixed input is its own inverse, and RAID 3-6 use it for parity.
- [Lexicographic order](https://en.wikipedia.org/wiki/Lexicographic_order) (Wikipedia) - words compared by the order of the alphabet, and the rule that a prefix is smaller.
- [Collation](https://en.wikipedia.org/wiki/Collation) (Wikipedia) - the standard order of written information and how languages differ, for example German and Turkish dictionaries.
- [Sudoku](https://en.wikipedia.org/wiki/Sudoku) (Wikipedia) - the 9 × 9 grid, the nine 3 × 3 boxes and the rule for rows, columns and boxes.
- [Unique constraints](https://www.postgresql.org/docs/current/ddl-constraints.html) (PostgreSQL documentation) - a constraint over a group of columns rejects a second row with the same combination of values, and is enforced with a unique B-tree index.
- [RFC 2018: TCP Selective Acknowledgment Options](https://www.rfc-editor.org/rfc/rfc2018) (IETF) - each contiguous block of received data is described by a left edge and a right edge; at most four blocks fit in the option space.

## Next

Previous: [Introduction to Hashing](../03-introduction-to-hashing/README.md) · Next: [Strings](../05-strings/README.md) · Track overview: [Track: Problem Solving Foundations 2](../README.md)
