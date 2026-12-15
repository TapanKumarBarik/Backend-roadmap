# Arrays 1

<!-- hero: arrays -->
**Track 04: Advanced DSA 1 · Lecture 31 of 182 · Day 32** · Prerequisites: [Subarrays](../../02-problem-solving-foundations-1/07-subarrays/README.md) (lecture 10): Kadane's algorithm; [Prefix Sums and Carry Forward 1](../../02-problem-solving-foundations-1/08-prefix-sums-and-carry-forward-1/README.md) (lecture 11): carrying one value along; [Problems on Arrays](../../02-problem-solving-foundations-1/11-problems-on-arrays/README.md) (lecture 14): rain water from both sides; [Arrays and Maths](../../02-problem-solving-foundations-1/12-arrays-and-maths/README.md) (lecture 15): the array as its own hash map

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/04-advanced-dsa-1/01-arrays-1.pdf) (12 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Kadane's algorithm gives the stretch as well as the sum:** carry `here`, the best sum of a stretch that ends at this index, and where that stretch began. Start again when `here` has gone negative. On the lecture's list it finds 6, from index 3 to 6.
> 2. **When the numbers must stay non-negative, a negative number is a wall and not a cost.** Cut the list at the negatives and compare the runs by sum, then length, then earlier start: four runs that all sum to 5 are told apart by their lengths (2, 2, 4, 1).
> 3. **An absolute value is the larger of two signs,** so the biggest `|A[i] - A[j]| + |i - j|` is the larger of two spreads: the max minus the min of `A[i] + i`, or of `A[i] - i`. 4,999,950,000 pairs become two passes.
> 4. **Rain water in constant memory: two pointers, and always work out the lower end.** The tallest bar seen from that side is the lower wall, so three numbers do the work of two arrays of maximums.
> 5. **Three more one-pass ideas:** insert an interval in three phases (before, overlapping, after); put each value `v` at index `v - 1` to find the first missing positive in O(n) time and O(1) memory; add one by carrying from the right until a digit is not 9.

## Roadmap

Every problem of this lecture is one pass over an array in which the code **remembers a little**: the best sum that ends here, the sum of the run so far, the largest and smallest of two shifted copies, the tallest bar from each end, the interval that is growing, which values are already at home, the carry. The art is to decide what to remember, and the lecture takes seven problems in turn and names it each time.

Each problem is taught the same way, so that you can find the next one yourself. First **by hand** on a tiny input, with the answer folded away. Then **the slow way**, with its cost counted, so that the waste is a number. Then **one change at a time**, each step the one before plus a single idea, and each checked against the one before on random inputs. The **finished version comes last**, as the end of the steps and not as the start.

The day has seven problems in the problem map. Max Sum Contiguous Subarray, Merge Intervals, Rain Water Trapped and First Missing Integer are on the site already: Rain Water Trapped and First Missing Integer as [Trapping Rain Water](/practice/code/trapping-rain-water/) and [First Missing Positive](/practice/code/first-missing-positive/), and this lecture is now the "Learn it first" of those two and of Merge Intervals. Three are new: Max Non Negative SubArray, Maximum Absolute Difference and Add One To Number. The map gives a one-line description of each problem and not its statement, so the statements on the site are our own. One more problem is our own addition: the map describes Merge Intervals as inserting one interval into a sorted list, and the older problem of that name merges an unsorted list, so the insert is added next to it.

After this lecture you will be able to:

- find the best subarray with its range, and the best run of non-negative numbers with its tie-breaks
- turn a sum of absolute values into the largest of a few signed sums, and find it with a maximum and a minimum
- count the water over a row of bars with two pointers and no extra arrays
- insert an interval into a sorted list in one pass, and say how the sorted merge differs
- find the first missing positive by swapping each value to its own place
- add one to a number held as a list of digits, including the case of all nines

> [!key] Each problem here keeps one small thing while it walks the array once. Kadane keeps the best sum ending here (and where it began); the non-negative run keeps the sum, length and start of the run it is in; the absolute difference keeps the largest and smallest of `A[i] + i` and of `A[i] - i`; the rain water keeps the tallest bar from each end and moves the lower side; the interval insert keeps the interval being widened; the first missing positive keeps the list itself, with each value moved to index `value - 1`; adding one keeps the carry. When a problem looks like it needs every pair, write the slow way first, count what it repeats, and look for what one pass could remember.

## A story: the shop's notebook

A small shop writes each day's profit or loss in a notebook, one number a line. (The shop is made up, to show an idea.) Over a week the owner asks the notebook seven questions. Which stretch of days made the most? Which stretch made the most with no day of loss in it? Which two days are furthest apart, counting both the gap in takings and the gap in days? After heavy rain, how much water would stay between shelves of different heights? Where does a new booking fit among the bookings already made? Which of the numbers 1, 2, 3 ... has the shop never used for an invoice? And what is the invoice number after 1999, written one digit at a time?

None of them needs the owner to compare every day with every other. Each needs one thing to be carried down the page, and the work of the lecture is to say what it is.

## The best stretch, and where it is

[Subarrays](../../02-problem-solving-foundations-1/07-subarrays/README.md) found the largest sum of a stretch of the list. Problems usually want the stretch too, and the way to the answer is worth walking again, because the same path leads to every other problem of this lecture.

### By hand

In the list [-2, 1, -3, 4, -1, 2, 1, -5, 4], which stretch of consecutive items has the largest sum? Find it before you open the answer.

<details>
<summary>Answer</summary>

**[4, -1, 2, 1]**, with the sum 6, from index 3 to 6. Starting earlier does not help: the stretch from index 1 adds up to 1 − 3 + 4 − 1 + 2 + 1 = 4, because the -3 costs more than the 1 before it gives.

</details>

### Step 1: add up every stretch

The obvious method is to try every start `i` and every end `j`, add the stretch up, and keep the best.

````carousel

```python
# Step 1, the slow way: add up every stretch a[i..j] and keep the best.
# Strict ">" keeps the first one found when two stretches are equal.
def slow(a):
    best, lo, hi, looked = a[0], 0, 0, 0
    for i in range(len(a)):
        total = 0
        for j in range(i, len(a)):
            total += a[j]
            looked += 1
            if total > best:
                best, lo, hi = total, i, j
    return best, lo, hi, looked


a = [-2, 1, -3, 4, -1, 2, 1, -5, 4]
best, lo, hi, looked = slow(a)
print("list:", a)
print("best", best, "from index", lo, "to", hi, "->", a[lo:hi + 1])
print("stretches looked at:", looked)
n = 100000
print("for n = 100000 that would be", n * (n + 1) // 2, "stretches")
```

```text
list: [-2, 1, -3, 4, -1, 2, 1, -5, 4]
best 6 from index 3 to 6 -> [4, -1, 2, 1]
stretches looked at: 45
for n = 100000 that would be 5000050000 stretches
```

<!-- slide -->

```javascript
// Step 1, the slow way: add up every stretch a[i..j] and keep the best.
// Strict ">" keeps the first one found when two stretches are equal.
function slow(a) {
  let [best, lo, hi, looked] = [a[0], 0, 0, 0];
  for (let i = 0; i < a.length; i++) {
    let total = 0;
    for (let j = i; j < a.length; j++) {
      total += a[j];
      looked++;
      if (total > best) [best, lo, hi] = [total, i, j];
    }
  }
  return [best, lo, hi, looked];
}

const a = [-2, 1, -3, 4, -1, 2, 1, -5, 4];
const [best, lo, hi, looked] = slow(a);
console.log("list:", "[" + a.join(", ") + "]");
console.log("best", best, "from index", lo, "to", hi, "->",
  "[" + a.slice(lo, hi + 1).join(", ") + "]");
console.log("stretches looked at:", looked);
const n = 100000;
console.log("for n = 100000 that would be", (n * (n + 1)) / 2, "stretches");
```

```text
list: [-2, 1, -3, 4, -1, 2, 1, -5, 4]
best 6 from index 3 to 6 -> [4, -1, 2, 1]
stretches looked at: 45
for n = 100000 that would be 5000050000 stretches
```

````

It is right, and it looks at 45 stretches for nine items. The number to remove is the last line: for 100,000 items it would look at **5,000,050,000** stretches.

### Step 2: do not start each sum again

Look at what is repeated. The stretches that end at index j are the single item `a[j]`, and `a[j]` added to a stretch that ended at j - 1. Among the second kind, the best is the **best stretch that ends at j - 1**, so there is no need to look at the others. And it is only worth extending if that best stretch is **not negative**: a negative sum can only make the new stretch smaller, and then the item should stand alone. So one number is enough, `here`, the best sum of a stretch that ends at the current index.

````carousel

```python
# Step 2: do not add each stretch up from scratch. The best stretch that
# ENDS at index i is the item alone, or the item added to the best
# stretch that ended at i - 1; extend only if that one is not negative.
# One number, `here`, is enough, so the sum needs one pass.
def best_sum(a, trace=False):
    here = best = a[0]
    if trace:
        print(f"{0:2d} {a[0]:5d} {here:5d} {best:5d}")
    for i in range(1, len(a)):
        here = a[i] if here < 0 else here + a[i]
        best = max(best, here)
        if trace:
            print(f"{i:2d} {a[i]:5d} {here:5d} {best:5d}")
    return best


def slow(a):
    best = a[0]
    for i in range(len(a)):
        total = 0
        for j in range(i, len(a)):
            total += a[j]
            best = max(best, total)
    return best


a = [-2, 1, -3, 4, -1, 2, 1, -5, 4]
print(" i  item  here  best")
print("best sum:", best_sum(a, trace=True))
print("all negative:", best_sum([-3, -1, -2]))

seed = 7
wrong = 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    n = 1 + seed % 12
    items = []
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 21 - 10)
    wrong += best_sum(items) != slow(items)
print("500 random lists against step 1:", wrong, "wrong")
print("steps for n = 100000:", 99999, "instead of 5000050000")
```

```text
 i  item  here  best
 0    -2    -2    -2
 1     1     1     1
 2    -3    -2     1
 3     4     4     4
 4    -1     3     4
 5     2     5     5
 6     1     6     6
 7    -5     1     6
 8     4     5     6
best sum: 6
all negative: -1
500 random lists against step 1: 0 wrong
steps for n = 100000: 99999 instead of 5000050000
```

<!-- slide -->

```javascript
// Step 2: do not add each stretch up from scratch. The best stretch that
// ENDS at index i is the item alone, or the item added to the best
// stretch that ended at i - 1; extend only if that one is not negative.
// One number, `here`, is enough, so the sum needs one pass.
const pad = (x, w) => String(x).padStart(w);
const show = (i, x, here, best) =>
  console.log(pad(i, 2), pad(x, 5), pad(here, 5), pad(best, 5));

function bestSum(a, trace = false) {
  let here = a[0];
  let best = a[0];
  if (trace) show(0, a[0], here, best);
  for (let i = 1; i < a.length; i++) {
    here = here < 0 ? a[i] : here + a[i];
    best = Math.max(best, here);
    if (trace) show(i, a[i], here, best);
  }
  return best;
}

function slow(a) {
  let best = a[0];
  for (let i = 0; i < a.length; i++) {
    let total = 0;
    for (let j = i; j < a.length; j++) {
      total += a[j];
      best = Math.max(best, total);
    }
  }
  return best;
}

const a = [-2, 1, -3, 4, -1, 2, 1, -5, 4];
console.log(" i  item  here  best");
console.log("best sum:", bestSum(a, true));
console.log("all negative:", bestSum([-3, -1, -2]));

let seed = 7;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const n = 1 + (seed % 12);
  const items = [];
  for (let k = 0; k < n; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push((seed % 21) - 10);
  }
  if (bestSum(items) !== slow(items)) wrong++;
}
console.log("500 random lists against step 1:", wrong, "wrong");
console.log("steps for n = 100000:", 99999, "instead of 5000050000");
```

```text
 i  item  here  best
 0    -2    -2    -2
 1     1     1     1
 2    -3    -2     1
 3     4     4     4
 4    -1     3     4
 5     2     5     5
 6     1     6     6
 7    -5     1     6
 8     4     5     6
best sum: 6
all negative: -1
500 random lists against step 1: 0 wrong
steps for n = 100000: 99999 instead of 5000050000
```

````

The table is the trace for the lecture's list: `here` is the best sum ending at the index and `best` the best so far. At index 2 `here` is -2, which is negative, so index 3 starts again with the 4 alone. The best sum is 6, and for a list with no positive number it is the largest single item, -1 for [-3, -1, -2]: `best` starts at the first item, not at 0. (Wikipedia notes the same: the version that allows an empty subarray answers 0 for such a list, and the one that does not returns the largest element.) The last lines are the check against step 1 and the saving: 99,999 steps and not 5,000,050,000.

### Step 3: say where it is

Step 2 knows the best sum and not where the stretch is. Carry one more number, `start`, where the current stretch began, and copy it into the answer's `lo` and `hi` whenever `here` beats `best`.

````carousel

```python
# Step 3, the finished version: carry where the current stretch began as
# well, and copy it into the answer whenever `here` beats `best`. The
# check is step 2 for the sum, and the range must add up to the sum.
def kadane(a):
    best, lo, hi = a[0], 0, 0
    here, start = a[0], 0
    for i in range(1, len(a)):
        if here < 0:
            here, start = a[i], i       # a negative start only hurts
        else:
            here += a[i]
        if here > best:                 # strict: the first one wins a tie
            best, lo, hi = here, start, i
    return best, lo, hi


def slow(a):
    best = a[0]
    for i in range(len(a)):
        total = 0
        for j in range(i, len(a)):
            total += a[j]
            best = max(best, total)
    return best


a = [-2, 1, -3, 4, -1, 2, 1, -5, 4]
best, lo, hi = kadane(a)
print("best", best, "from index", lo, "to", hi, "->", a[lo:hi + 1])
print("all negative:", kadane([-3, -1, -2]))
print("a tie, first stretch wins:", kadane([2, -2, 2]))

seed = 7
wrong = 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    n = 1 + seed % 12
    items = []
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 21 - 10)
    best, lo, hi = kadane(items)
    wrong += best != slow(items) or sum(items[lo:hi + 1]) != best
print("500 random lists against step 1:", wrong, "wrong")
```

```text
best 6 from index 3 to 6 -> [4, -1, 2, 1]
all negative: (-1, 1, 1)
a tie, first stretch wins: (2, 0, 0)
500 random lists against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 3, the finished version: carry where the current stretch began as
// well, and copy it into the answer whenever `here` beats `best`. The
// check is step 2 for the sum, and the range must add up to the sum.
function kadane(a) {
  let [best, lo, hi] = [a[0], 0, 0];
  let [here, start] = [a[0], 0];
  for (let i = 1; i < a.length; i++) {
    if (here < 0) {
      [here, start] = [a[i], i]; // a negative start only hurts
    } else {
      here += a[i];
    }
    if (here > best) [best, lo, hi] = [here, start, i]; // first wins ties
  }
  return [best, lo, hi];
}

function slow(a) {
  let best = a[0];
  for (let i = 0; i < a.length; i++) {
    let total = 0;
    for (let j = i; j < a.length; j++) {
      total += a[j];
      best = Math.max(best, total);
    }
  }
  return best;
}

const tuple = (t) => "(" + t.join(", ") + ")";
const a = [-2, 1, -3, 4, -1, 2, 1, -5, 4];
const [best, lo, hi] = kadane(a);
console.log("best", best, "from index", lo, "to", hi, "->",
  "[" + a.slice(lo, hi + 1).join(", ") + "]");
console.log("all negative:", tuple(kadane([-3, -1, -2])));
console.log("a tie, first stretch wins:", tuple(kadane([2, -2, 2])));

let seed = 7;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const n = 1 + (seed % 12);
  const items = [];
  for (let k = 0; k < n; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push((seed % 21) - 10);
  }
  const [b, l, h] = kadane(items);
  const sum = items.slice(l, h + 1).reduce((x, y) => x + y, 0);
  if (b !== slow(items) || sum !== b) wrong++;
}
console.log("500 random lists against step 1:", wrong, "wrong");
```

```text
best 6 from index 3 to 6 -> [4, -1, 2, 1]
all negative: (-1, 1, 1)
a tie, first stretch wins: (2, 0, 0)
500 random lists against step 1: 0 wrong
```

````

The best stretch is index 3 to 6, [4, -1, 2, 1]. The strict `>` keeps the first stretch when two are equal, which the tie in [2, -2, 2] shows: index 0 to 0. The check is step 1 on 500 random lists, with the extra test that the items of the range add up to the sum. This is the finished version: step 2 with one number added.

## Cutting at the negatives

Change one rule and the problem changes. Now **no negative number may be in the stretch**. The negative number is no longer a cost that a good run beyond it can pay for: it is a **wall**.

### By hand

In [4, 1, -2, 5, 0, -3, 1, 4, 0, 0, -1, 5], cut the list at the negative numbers and add up each piece. Which piece is best?

<details>
<summary>Answer</summary>

The pieces are [4, 1], [5, 0], [1, 4, 0, 0] and [5], and **all four add up to 5**. So the sums do not decide, and the problem needs a rule for ties: the **longer** piece wins, so the answer is **[1, 4, 0, 0]**. If the lengths were equal too, the one that starts first would win.

</details>

### Step 1: try every stretch, throw out the ones with a negative

Try every stretch and skip any that holds a negative number, and keep the best by a **key** `(sum, length, -start)`. Python (and JavaScript, with a small function) compares keys one item at a time: the sum decides, and only if the sums are equal does the length, and only if those are equal the start; the minus sign turns "earlier" into "larger".

````carousel

```python
# Step 1, the slow way: try every stretch, throw out those that hold a
# negative number, and keep the best by the key (sum, length, -start):
# compared one item at a time, so the sum decides, then the length (the
# longer wins), then the start (the earlier wins, as -start is larger).
def slow(a):
    best, best_key, looked, allowed = [], None, 0, 0
    for i in range(len(a)):
        for j in range(i + 1, len(a) + 1):
            looked += 1
            part = a[i:j]
            if min(part) < 0:
                break                   # longer stretches hold it too
            allowed += 1
            key = (sum(part), j - i, -i)
            if best_key is None or key > best_key:
                best, best_key = part, key
    return best, looked, allowed


a = [4, 1, -2, 5, 0, -3, 1, 4, 0, 0, -1, 5]
best, looked, allowed = slow(a)
print("list:", a)
print("stretches looked at:", looked, " without a negative:", allowed)
print("winner:", best)
print([0, -1, 0], "->", slow([0, -1, 0])[0])
print([-1, -2], "->", slow([-1, -2])[0])
```

```text
list: [4, 1, -2, 5, 0, -3, 1, 4, 0, 0, -1, 5]
stretches looked at: 28  without a negative: 17
winner: [1, 4, 0, 0]
[0, -1, 0] -> [0]
[-1, -2] -> []
```

<!-- slide -->

```javascript
// Step 1, the slow way: try every stretch, throw out those that hold a
// negative number, and keep the best by the key (sum, length, -start):
// compared one item at a time, so the sum decides, then the length (the
// longer wins), then the start (the earlier wins, as -start is larger).
const sum = (xs) => xs.reduce((x, y) => x + y, 0);
const list = (xs) => "[" + xs.join(", ") + "]";

// is key p better than key q? (compared one number at a time)
function better(p, q) {
  for (let k = 0; k < 3; k++) if (p[k] !== q[k]) return p[k] > q[k];
  return false;
}

function slow(a) {
  let best = [];
  let bestKey = null;
  let [looked, allowed] = [0, 0];
  for (let i = 0; i < a.length; i++) {
    for (let j = i + 1; j <= a.length; j++) {
      looked++;
      const part = a.slice(i, j);
      if (Math.min(...part) < 0) break; // longer stretches hold it too
      allowed++;
      const key = [sum(part), j - i, -i];
      if (bestKey === null || better(key, bestKey)) {
        best = part;
        bestKey = key;
      }
    }
  }
  return [best, looked, allowed];
}

const a = [4, 1, -2, 5, 0, -3, 1, 4, 0, 0, -1, 5];
const [best, looked, allowed] = slow(a);
console.log("list:", list(a));
console.log("stretches looked at:", looked,
  " without a negative:", allowed);
console.log("winner:", list(best));
console.log(list([0, -1, 0]), "->", list(slow([0, -1, 0])[0]));
console.log(list([-1, -2]), "->", list(slow([-1, -2])[0]));
```

```text
list: [4, 1, -2, 5, 0, -3, 1, 4, 0, 0, -1, 5]
stretches looked at: 28  without a negative: 17
winner: [1, 4, 0, 0]
[0, -1, 0] -> [0]
[-1, -2] -> []
```

````

The list has 12 items and 78 stretches, and the program looks at 28 of them, because it stops growing a stretch at the first negative number; 17 of the 28 are allowed. The winner is [1, 4, 0, 0]. The zeros belong to the run, never lower its sum, and make it longer. [0, -1, 0] has two runs equal in everything but their place, and the first wins; a list of only negative numbers has no run, and the answer is the empty list. In the worst case (no negative numbers at all) this is still n² stretches.

### Step 2: only the runs between the negatives matter

A stretch with a negative number in it is not allowed. And inside a run, a longer stretch never has a smaller sum (nothing in it is negative), and has more items, so **the whole run beats any piece of it**. So the only stretches that can win are the **runs between the walls**, and one pass can find them: skip a negative number; at a non-negative one, walk to the end of the run, adding as you go.

````carousel

```python
# Step 2, the finished version: a stretch with a negative number in it is
# never the best, so the only stretches that matter are the RUNS between
# the negatives. Cut the list there and compare the runs with the same
# key, in one pass. The check is step 1 on 500 random lists.
def best_run(a):
    best, best_key = [], None
    i = 0
    while i < len(a):
        if a[i] < 0:
            i += 1
            continue
        j, total = i, 0
        while j < len(a) and a[j] >= 0:
            total += a[j]
            j += 1
        key = (total, j - i, -i)
        if best_key is None or key > best_key:
            best, best_key = a[i:j], key
        i = j
    return best


def brute(a):
    best, best_key = [], None
    for i in range(len(a)):
        for j in range(i + 1, len(a) + 1):
            part = a[i:j]
            if min(part) < 0:
                break
            key = (sum(part), j - i, -i)
            if best_key is None or key > best_key:
                best, best_key = part, key
    return best


a = [4, 1, -2, 5, 0, -3, 1, 4, 0, 0, -1, 5]
print("list:", a)
i = 0
while i < len(a):
    if a[i] >= 0:
        j = i
        while j < len(a) and a[j] >= 0:
            j += 1
        print(f"run {i:2d}..{j - 1:2d}  sum {sum(a[i:j])}  length {j - i}")
        i = j
    else:
        i += 1
print("winner:", best_run(a), "(all four sum to 5: the longest wins)")
print([1, 2, 5, -7, 2, 3], "->", best_run([1, 2, 5, -7, 2, 3]))
print([0, -1, 0], "->", best_run([0, -1, 0]), "(equal: the first)")
print([-1, -2], "->", best_run([-1, -2]), "(no run at all)")

seed = 11
wrong = 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    n = seed % 12
    items = []
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 9 - 3)
    wrong += best_run(items) != brute(items)
print("500 random lists against step 1:", wrong, "wrong")
```

```text
list: [4, 1, -2, 5, 0, -3, 1, 4, 0, 0, -1, 5]
run  0.. 1  sum 5  length 2
run  3.. 4  sum 5  length 2
run  6.. 9  sum 5  length 4
run 11..11  sum 5  length 1
winner: [1, 4, 0, 0] (all four sum to 5: the longest wins)
[1, 2, 5, -7, 2, 3] -> [1, 2, 5]
[0, -1, 0] -> [0] (equal: the first)
[-1, -2] -> [] (no run at all)
500 random lists against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: a stretch with a negative number in it is
// never the best, so the only stretches that matter are the RUNS between
// the negatives. Cut the list there and compare the runs with the same
// key, in one pass. The check is step 1 on 500 random lists.
const sum = (xs) => xs.reduce((x, y) => x + y, 0);
const list = (xs) => "[" + xs.join(", ") + "]";

// is key p better than key q? (compared one number at a time)
function better(p, q) {
  for (let k = 0; k < 3; k++) if (p[k] !== q[k]) return p[k] > q[k];
  return false;
}

function bestRun(a) {
  let best = [];
  let bestKey = null;
  let i = 0;
  while (i < a.length) {
    if (a[i] < 0) {
      i++;
      continue;
    }
    let j = i;
    let total = 0;
    while (j < a.length && a[j] >= 0) total += a[j++];
    const key = [total, j - i, -i];
    if (bestKey === null || better(key, bestKey)) {
      best = a.slice(i, j);
      bestKey = key;
    }
    i = j;
  }
  return best;
}

function brute(a) {
  let best = [];
  let bestKey = null;
  for (let i = 0; i < a.length; i++) {
    for (let j = i + 1; j <= a.length; j++) {
      const part = a.slice(i, j);
      if (Math.min(...part) < 0) break;
      const key = [sum(part), j - i, -i];
      if (bestKey === null || better(key, bestKey)) {
        best = part;
        bestKey = key;
      }
    }
  }
  return best;
}

const a = [4, 1, -2, 5, 0, -3, 1, 4, 0, 0, -1, 5];
console.log("list:", list(a));
for (let i = 0; i < a.length; ) {
  if (a[i] >= 0) {
    let j = i;
    while (j < a.length && a[j] >= 0) j++;
    console.log("run " + String(i).padStart(2) + ".." +
      String(j - 1).padStart(2) + "  sum " + sum(a.slice(i, j)) +
      "  length " + (j - i));
    i = j;
  } else {
    i++;
  }
}
console.log("winner:", list(bestRun(a)),
  "(all four sum to 5: the longest wins)");
const demo = [1, 2, 5, -7, 2, 3];
console.log(list(demo), "->", list(bestRun(demo)));
console.log(list([0, -1, 0]), "->", list(bestRun([0, -1, 0])),
  "(equal: the first)");
console.log(list([-1, -2]), "->", list(bestRun([-1, -2])),
  "(no run at all)");

let seed = 11;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const n = seed % 12;
  const items = [];
  for (let k = 0; k < n; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push((seed % 9) - 3);
  }
  if (list(bestRun(items)) !== list(brute(items))) wrong++;
}
console.log("500 random lists against step 1:", wrong, "wrong");
```

```text
list: [4, 1, -2, 5, 0, -3, 1, 4, 0, 0, -1, 5]
run  0.. 1  sum 5  length 2
run  3.. 4  sum 5  length 2
run  6.. 9  sum 5  length 4
run 11..11  sum 5  length 1
winner: [1, 4, 0, 0] (all four sum to 5: the longest wins)
[1, 2, 5, -7, 2, 3] -> [1, 2, 5]
[0, -1, 0] -> [0] (equal: the first)
[-1, -2] -> [] (no run at all)
500 random lists against step 1: 0 wrong
```

````

The table lists the four runs of the example and the winner, and the other cases are the three of step 1. The check is step 1 on 500 random lists. Each item is visited once, so the work is O(n) and the memory is the answer and a few numbers.

## Two absolute values in one sum

**Maximum Absolute Difference** asks for the largest value of `abs(A[i] - A[j]) + abs(i - j)` over all pairs of indexes.

### By hand

For [1, 3, -1], work out the value for each of the three pairs of indexes. Which pair is the best?

<details>
<summary>Answer</summary>

The pair (0, 1) gives 2 + 1 = 3, the pair (0, 2) gives 2 + 2 = 4, and the pair (1, 2) gives 4 + 1 = **5**, the best.

</details>

### Step 1: try every pair

````carousel

```python
# Step 1, the slow way: try every pair of indexes and keep the largest
# abs(A[i] - A[j]) + abs(i - j). Pairs with i = j give 0, so they are
# harmless; there are n * (n - 1) / 2 pairs that matter.
def slow(a):
    best, pairs = 0, 0
    for i in range(len(a)):
        for j in range(i + 1, len(a)):
            pairs += 1
            best = max(best, abs(a[i] - a[j]) + abs(i - j))
    return best, pairs


a = [1, 3, -1]
print("pair  |A[i]-A[j]|  |i-j|  total")
for i in range(len(a)):
    for j in range(i + 1, len(a)):
        d, g = abs(a[i] - a[j]), abs(i - j)
        print(f"{i},{j}   {d:10d}  {g:5d}  {d + g:5d}")
print("answer, pairs:", slow(a))
n = 100000
print("for n = 100000 that would be", n * (n - 1) // 2, "pairs")
```

```text
pair  |A[i]-A[j]|  |i-j|  total
0,1            2      1      3
0,2            2      2      4
1,2            4      1      5
answer, pairs: (5, 3)
for n = 100000 that would be 4999950000 pairs
```

<!-- slide -->

```javascript
// Step 1, the slow way: try every pair of indexes and keep the largest
// abs(A[i] - A[j]) + abs(i - j). Pairs with i = j give 0, so they are
// harmless; there are n * (n - 1) / 2 pairs that matter.
function slow(a) {
  let [best, pairs] = [0, 0];
  for (let i = 0; i < a.length; i++) {
    for (let j = i + 1; j < a.length; j++) {
      pairs++;
      best = Math.max(best, Math.abs(a[i] - a[j]) + Math.abs(i - j));
    }
  }
  return [best, pairs];
}

const a = [1, 3, -1];
console.log("pair  |A[i]-A[j]|  |i-j|  total");
for (let i = 0; i < a.length; i++) {
  for (let j = i + 1; j < a.length; j++) {
    const d = Math.abs(a[i] - a[j]);
    const g = Math.abs(i - j);
    console.log(`${i},${j}   ${String(d).padStart(10)}  ` +
      `${String(g).padStart(5)}  ${String(d + g).padStart(5)}`);
  }
}
console.log("answer, pairs:", "(" + slow(a).join(", ") + ")");
const n = 100000;
console.log("for n = 100000 that would be", (n * (n - 1)) / 2, "pairs");
```

```text
pair  |A[i]-A[j]|  |i-j|  total
0,1            2      1      3
0,2            2      2      4
1,2            4      1      5
answer, pairs: (5, 3)
for n = 100000 that would be 4999950000 pairs
```

````

The table is the by-hand answer. The cost is the last line: **4,999,950,000** pairs for 100,000 numbers. The two absolute values are what get in the way of doing better.

### Step 2: remove the absolute values

`abs(x)` is the larger of `x` and `-x`. So each of the two absolute values is a choice of sign, and the whole sum is the largest of **four** signed sums:

- `+(A[i] - A[j]) + (i - j)`, which is `(A[i] + i) - (A[j] + j)`
- `-(A[i] - A[j]) - (i - j)`, which is the same with i and j swapped
- `+(A[i] - A[j]) - (i - j)`, which is `(A[i] - i) - (A[j] - j)`
- `-(A[i] - A[j]) + (i - j)`, which is the same with i and j swapped

````carousel

```python
# Step 2: get rid of the absolute values. abs(x) is the larger of x and
# -x, so each absolute value is a choice of sign, and the sum is the
# largest of four signed sums. Still every pair, but no abs() any more.
def signed(a):
    best = 0
    for s in (1, -1):
        for t in (1, -1):
            for i in range(len(a)):
                for j in range(len(a)):
                    best = max(best, s * (a[i] - a[j]) + t * (i - j))
    return best


def slow(a):
    return max(abs(a[i] - a[j]) + abs(i - j)
               for i in range(len(a)) for j in range(len(a)))


a = [1, 3, -1]
print("the four signed sums, best of each:")
for s in (1, -1):
    for t in (1, -1):
        best = max(s * (a[i] - a[j]) + t * (i - j)
                   for i in range(len(a)) for j in range(len(a)))
        print(f"  sign {s:+d} on the values, {t:+d} on the places: {best}")
print("largest of the four:", signed(a), " step 1:", slow(a))

seed = 3
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    n = 1 + seed % 20
    items = []
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 101 - 50)
    wrong += signed(items) != slow(items)
print("300 random lists against step 1:", wrong, "wrong")
```

```text
the four signed sums, best of each:
  sign +1 on the values, +1 on the places: 3
  sign +1 on the values, -1 on the places: 5
  sign -1 on the values, +1 on the places: 5
  sign -1 on the values, -1 on the places: 3
largest of the four: 5  step 1: 5
300 random lists against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2: get rid of the absolute values. abs(x) is the larger of x and
// -x, so each absolute value is a choice of sign, and the sum is the
// largest of four signed sums. Still every pair, but no abs() any more.
const range = (n) => Array.from({ length: n }, (_, i) => i);
const sign = (x) => (x > 0 ? "+" : "-") + Math.abs(x);

function bestOf(a, s, t) {
  let best = -Infinity;
  for (const i of range(a.length)) {
    for (const j of range(a.length)) {
      best = Math.max(best, s * (a[i] - a[j]) + t * (i - j));
    }
  }
  return best;
}

function signed(a) {
  let best = 0;
  for (const s of [1, -1]) {
    for (const t of [1, -1]) best = Math.max(best, bestOf(a, s, t));
  }
  return best;
}

function slow(a) {
  let best = 0;
  for (const i of range(a.length)) {
    for (const j of range(a.length)) {
      best = Math.max(best, Math.abs(a[i] - a[j]) + Math.abs(i - j));
    }
  }
  return best;
}

const a = [1, 3, -1];
console.log("the four signed sums, best of each:");
for (const s of [1, -1]) {
  for (const t of [1, -1]) {
    console.log(`  sign ${sign(s)} on the values, ` +
      `${sign(t)} on the places: ${bestOf(a, s, t)}`);
  }
}
console.log("largest of the four:", signed(a), " step 1:", slow(a));

let seed = 3;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const n = 1 + (seed % 20);
  const items = [];
  for (let k = 0; k < n; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push((seed % 101) - 50);
  }
  if (signed(items) !== slow(items)) wrong++;
}
console.log("300 random lists against step 1:", wrong, "wrong");
```

```text
the four signed sums, best of each:
  sign +1 on the values, +1 on the places: 3
  sign +1 on the values, -1 on the places: 5
  sign -1 on the values, +1 on the places: 5
  sign -1 on the values, -1 on the places: 3
largest of the four: 5  step 1: 5
300 random lists against step 1: 0 wrong
```

````

The program still tries every pair, but there is no `abs` in it, and it agrees with step 1 on 300 random lists. The four numbers are 3, 5, 5 and 3: the two that have the same signs on both parts (the first and the last) give the best of `(A[i] + i) - (A[j] + j)` and its mirror, 3, and the two with opposite signs give the best of `(A[i] - i) - (A[j] - j)` and its mirror, 5. The mirrors are equal, as they should be.

### Step 3: each signed sum is a spread

Each signed sum has the shape "something at i, minus the same thing at j". The largest value of that over all pairs is the **largest value of the something, minus its smallest**: put i where it is largest and j where it is smallest. So no pairs are needed: the answer is the larger of two **spreads**, that of `A[i] + i` and that of `A[i] - i`.

````carousel

```python
# Step 3, the finished version. Each signed sum is "a thing at i minus
# the same thing at j":  (A[i] + i) - (A[j] + j)  or  (A[i] - i) - (A[j]
# - j), or the mirror of one of them. The best pair of such a sum is the
# largest value of the thing minus its smallest. So: two spreads.
def fast(a):
    p = [x + i for i, x in enumerate(a)]
    q = [x - i for i, x in enumerate(a)]
    return max(max(p) - min(p), max(q) - min(q))


def slow(a):
    return max(abs(a[i] - a[j]) + abs(i - j)
               for i in range(len(a)) for j in range(len(a)))


a = [1, 3, -1]
print("A[i] + i:", [x + i for i, x in enumerate(a)])
print("A[i] - i:", [x - i for i, x in enumerate(a)])
print("fast:", fast(a), " step 1:", slow(a))

seed = 3
wrong = 0
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    n = 1 + seed % 30
    items = []
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 101 - 50)
    wrong += fast(items) != slow(items)
print("300 random lists against step 1:", wrong, "wrong")

big = []
for _ in range(100000):
    seed = (seed * 75 + 74) % 65537
    big.append((seed % 2001 - 1000) * 1000000)
print("n = 100000:", fast(big), "found without looking at",
      100000 * 99999 // 2, "pairs")
```

```text
A[i] + i: [1, 4, 1]
A[i] - i: [1, 2, -3]
fast: 5  step 1: 5
300 random lists against step 1: 0 wrong
n = 100000: 2000098646 found without looking at 4999950000 pairs
```

<!-- slide -->

```javascript
// Step 3, the finished version. Each signed sum is "a thing at i minus
// the same thing at j":  (A[i] + i) - (A[j] + j)  or  (A[i] - i) - (A[j]
// - j), or the mirror of one of them. The best pair of such a sum is the
// largest value of the thing minus its smallest. So: two spreads.
function spread(xs) {
  let [high, low] = [-Infinity, Infinity];
  for (const x of xs) [high, low] = [Math.max(high, x), Math.min(low, x)];
  return high - low;
}

function fast(a) {
  return Math.max(spread(a.map((x, i) => x + i)),
    spread(a.map((x, i) => x - i)));
}

function slow(a) {
  let best = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < a.length; j++) {
      best = Math.max(best, Math.abs(a[i] - a[j]) + Math.abs(i - j));
    }
  }
  return best;
}

const a = [1, 3, -1];
console.log("A[i] + i:", "[" + a.map((x, i) => x + i).join(", ") + "]");
console.log("A[i] - i:", "[" + a.map((x, i) => x - i).join(", ") + "]");
console.log("fast:", fast(a), " step 1:", slow(a));

let seed = 3;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  seed = (seed * 75 + 74) % 65537;
  const n = 1 + (seed % 30);
  const items = [];
  for (let k = 0; k < n; k++) {
    seed = (seed * 75 + 74) % 65537;
    items.push((seed % 101) - 50);
  }
  if (fast(items) !== slow(items)) wrong++;
}
console.log("300 random lists against step 1:", wrong, "wrong");

const big = [];
for (let k = 0; k < 100000; k++) {
  seed = (seed * 75 + 74) % 65537;
  big.push(((seed % 2001) - 1000) * 1000000);
}
console.log("n = 100000:", fast(big), "found without looking at",
  (100000 * 99999) / 2, "pairs");
```

```text
A[i] + i: [1, 4, 1]
A[i] - i: [1, 2, -3]
fast: 5  step 1: 5
300 random lists against step 1: 0 wrong
n = 100000: 2000098646 found without looking at 4999950000 pairs
```

````

`A[i] + i` is [1, 4, 1], with the spread 4 - 1 = 3, and `A[i] - i` is [1, 2, -3], with the spread 2 - (-3) = 5. The answer is 5, as in step 1, and the check is 300 random lists against it. For 100,000 numbers it takes two passes and finds the answer without looking at the 4,999,950,000 pairs.

The idea is general: **a sum of absolute values of differences is a maximum over sign choices, and each sign choice separates into a part at i and a part at j.**

## Rain water

[Problems on Arrays](../../02-problem-solving-foundations-1/11-problems-on-arrays/README.md) solved this problem with two arrays. Here it is taken from the slowest way to the one that needs no extra memory.

### By hand

The bars of a row have the heights [3, 0, 2, 0, 4], each of width 1. After rain, how much water is above each bar? (The water above a bar rises to the **lower** of two walls: the tallest bar at or to its left, and the tallest at or to its right.)

<details>
<summary>Answer</summary>

The first and the last bar hold nothing. Bar 1 (height 0): the walls are 3 and 4, so the water is min(3, 4) - 0 = **3**. Bar 2 (height 2): min(3, 4) - 2 = **1**. Bar 3 (height 0): min(3, 4) - 0 = **3**. In all **7**.

</details>

### Step 1: search both sides of every bar

````carousel

```python
# Step 1, the slow way. The water over a bar is the LOWER of two walls,
# the tallest bar at or to its left and the tallest at or to its right,
# less its own height. Search both sides for every bar.
def slow(h):
    water, looked = 0, 0
    for i in range(len(h)):
        left = max(h[:i + 1])
        right = max(h[i:])
        looked += len(h) + 1
        water += min(left, right) - h[i]
    return water, looked


h = [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]
print("bars:", h)
for i in range(len(h)):
    left, right = max(h[:i + 1]), max(h[i:])
    print(f"bar {i:2d}  height {h[i]}  left {left}  right {right}"
          f"  water {min(left, right) - h[i]}")
print("answer, bars looked at:", slow(h))
n = 100000
print("for n = 100000 that would be about", n * (n + 1),
      "bars looked at")
```

```text
bars: [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]
bar  0  height 0  left 0  right 3  water 0
bar  1  height 1  left 1  right 3  water 0
bar  2  height 0  left 1  right 3  water 1
bar  3  height 2  left 2  right 3  water 0
bar  4  height 1  left 2  right 3  water 1
bar  5  height 0  left 2  right 3  water 2
bar  6  height 1  left 2  right 3  water 1
bar  7  height 3  left 3  right 3  water 0
bar  8  height 2  left 3  right 2  water 0
bar  9  height 1  left 3  right 2  water 1
bar 10  height 2  left 3  right 2  water 0
bar 11  height 1  left 3  right 1  water 0
answer, bars looked at: (6, 156)
for n = 100000 that would be about 10000100000 bars looked at
```

<!-- slide -->

```javascript
// Step 1, the slow way. The water over a bar is the LOWER of two walls,
// the tallest bar at or to its left and the tallest at or to its right,
// less its own height. Search both sides for every bar.
const maxOf = (xs) => xs.reduce((x, y) => Math.max(x, y), 0);

function slow(h) {
  let [water, looked] = [0, 0];
  for (let i = 0; i < h.length; i++) {
    const left = maxOf(h.slice(0, i + 1));
    const right = maxOf(h.slice(i));
    looked += h.length + 1;
    water += Math.min(left, right) - h[i];
  }
  return [water, looked];
}

const h = [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1];
console.log("bars:", "[" + h.join(", ") + "]");
for (let i = 0; i < h.length; i++) {
  const left = maxOf(h.slice(0, i + 1));
  const right = maxOf(h.slice(i));
  console.log(`bar ${String(i).padStart(2)}  height ${h[i]}  ` +
    `left ${left}  right ${right}  water ${Math.min(left, right) - h[i]}`);
}
console.log("answer, bars looked at:", "(" + slow(h).join(", ") + ")");
const n = 100000;
console.log("for n = 100000 that would be about", n * (n + 1),
  "bars looked at");
```

```text
bars: [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]
bar  0  height 0  left 0  right 3  water 0
bar  1  height 1  left 1  right 3  water 0
bar  2  height 0  left 1  right 3  water 1
bar  3  height 2  left 2  right 3  water 0
bar  4  height 1  left 2  right 3  water 1
bar  5  height 0  left 2  right 3  water 2
bar  6  height 1  left 2  right 3  water 1
bar  7  height 3  left 3  right 3  water 0
bar  8  height 2  left 3  right 2  water 0
bar  9  height 1  left 3  right 2  water 1
bar 10  height 2  left 3  right 2  water 0
bar 11  height 1  left 3  right 1  water 0
answer, bars looked at: (6, 156)
for n = 100000 that would be about 10000100000 bars looked at
```

````

The table is the formula, bar by bar, for a row of 12 bars: 6 units in all. To find the walls of a bar the program searches the whole row for it, 13 looks a bar, 156 in all, and for 100,000 bars it would be about **10,000,100,000**.

### Step 2: carry the tallest along

The tallest bar at or to the left of bar i is the larger of bar i and the tallest at or to the left of bar i - 1, so one pass from the left fills a whole array of them, and one from the right fills the other. Each bar is then a lookup.

````carousel

```python
# Step 2: the tallest bar on the left of every bar is the tallest on the
# left of the bar before it, or this bar: one pass fills a whole array.
# The same from the right. Then each bar is a lookup, not a search.
def two_arrays(h):
    n = len(h)
    left, right = [0] * n, [0] * n
    for i in range(n):
        left[i] = max(h[i], left[i - 1] if i else 0)
    for i in range(n - 1, -1, -1):
        right[i] = max(h[i], right[i + 1] if i < n - 1 else 0)
    return sum(min(left[i], right[i]) - h[i] for i in range(n)), left, right


def slow(h):
    return sum(min(max(h[:i + 1]), max(h[i:])) - h[i]
               for i in range(len(h)))


h = [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]
water, left, right = two_arrays(h)
print("bars: ", h)
print("left: ", left)
print("right:", right)
print("answer:", water, " step 1:", slow(h))

seed = 5
wrong = 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    n = seed % 14
    bars = []
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        bars.append(seed % 7)
    if bars:
        wrong += two_arrays(bars)[0] != slow(bars)
print("500 random rows against step 1:", wrong, "wrong")
print("for n = 100000: 2 passes, but 2 arrays of", 100000, "numbers")
```

```text
bars:  [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]
left:  [0, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 3]
right: [3, 3, 3, 3, 3, 3, 3, 3, 2, 2, 2, 1]
answer: 6  step 1: 6
500 random rows against step 1: 0 wrong
for n = 100000: 2 passes, but 2 arrays of 100000 numbers
```

<!-- slide -->

```javascript
// Step 2: the tallest bar on the left of every bar is the tallest on the
// left of the bar before it, or this bar: one pass fills a whole array.
// The same from the right. Then each bar is a lookup, not a search.
const maxOf = (xs) => xs.reduce((x, y) => Math.max(x, y), 0);

function twoArrays(h) {
  const n = h.length;
  const left = new Array(n).fill(0);
  const right = new Array(n).fill(0);
  for (let i = 0; i < n; i++) left[i] = Math.max(h[i], i ? left[i - 1] : 0);
  for (let i = n - 1; i >= 0; i--) {
    right[i] = Math.max(h[i], i < n - 1 ? right[i + 1] : 0);
  }
  let water = 0;
  for (let i = 0; i < n; i++) water += Math.min(left[i], right[i]) - h[i];
  return [water, left, right];
}

function slow(h) {
  let total = 0;
  for (let i = 0; i < h.length; i++) {
    total += Math.min(maxOf(h.slice(0, i + 1)), maxOf(h.slice(i))) - h[i];
  }
  return total;
}

const show = (xs) => "[" + xs.join(", ") + "]";
const h = [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1];
const [water, left, right] = twoArrays(h);
console.log("bars: ", show(h));
console.log("left: ", show(left));
console.log("right:", show(right));
console.log("answer:", water, " step 1:", slow(h));

let seed = 5;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const n = seed % 14;
  const bars = [];
  for (let k = 0; k < n; k++) {
    seed = (seed * 75 + 74) % 65537;
    bars.push(seed % 7);
  }
  if (bars.length && twoArrays(bars)[0] !== slow(bars)) wrong++;
}
console.log("500 random rows against step 1:", wrong, "wrong");
console.log("for n = 100000: 2 passes, but 2 arrays of", 100000, "numbers");
```

```text
bars:  [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]
left:  [0, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 3]
right: [3, 3, 3, 3, 3, 3, 3, 3, 2, 2, 2, 1]
answer: 6  step 1: 6
500 random rows against step 1: 0 wrong
for n = 100000: 2 passes, but 2 arrays of 100000 numbers
```

````

The first array climbs and the second one falls, and the water over a bar is the lower of the two numbers in its column, less its height. The answer is the same as step 1, for 500 random rows. The time is now O(n), and the memory is two arrays of n numbers. Can it be done with three numbers?

### Step 3: two pointers, and the lower end first

Start with a pointer `lo` at the first bar and `hi` at the last, and carry `left`, the tallest bar passed on the left, and `right`, the tallest on the right. Each step works out the bar at the **lower end** (the left one when they are equal) and moves that pointer inwards.

Why is it safe? Say the left end is the lower. Every bar the left pointer has passed was no taller than the bar at the right end at that moment, and all those right-end bars are still on the right. So some bar on the right is at least as tall as `left`: the lower wall of the bar at `lo` is the left one, and the water over it is `left - height`. It is the smaller of the two walls that matters, and the lower end is where you know which one it is. For the right end the same argument works the other way round.

<!-- play: rain-pointers -->
````carousel

```python
# Step 3, the finished version: no arrays, three numbers. Work inwards
# from both ends and always work out the end whose bar is LOWER, then
# move that pointer in. Its tallest-so-far is the lower wall, because
# a bar at least as tall waits on the other side.
def trapped(h, trace=False):
    lo, hi = 0, len(h) - 1
    left = right = water = 0
    while lo < hi:
        if h[lo] <= h[hi]:
            left = max(left, h[lo])
            add = left - h[lo]
            side, at = "left ", lo
            lo += 1
        else:
            right = max(right, h[hi])
            add = right - h[hi]
            side, at = "right", hi
            hi -= 1
        water += add
        if trace:
            print(f"{side} bar {at:2d}  left {left}  right {right}"
                  f"  +{add}  total {water}")
    return water


def brute(h):
    return sum(max(0, min(max(h[:i + 1]), max(h[i:])) - h[i])
               for i in range(len(h)))


def two_arrays(h):
    n = len(h)
    left, right = [0] * n, [0] * n
    for i in range(n):
        left[i] = max(h[i], left[i - 1] if i else 0)
    for i in range(n - 1, -1, -1):
        right[i] = max(h[i], right[i + 1] if i < n - 1 else 0)
    return sum(min(left[i], right[i]) - h[i] for i in range(n))


h = [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]
print("bars:", h)
print("answer:", trapped(h, trace=True))
print("step 1:", brute(h), " step 2:", two_arrays(h))

seed = 5
wrong = 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    n = seed % 14
    bars = []
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        bars.append(seed % 7)
    got = trapped(bars)
    wrong += got != brute(bars) or got != two_arrays(bars)
print("500 random rows against steps 1 and 2:", wrong, "wrong")

big = []
for _ in range(100000):
    seed = (seed * 75 + 74) % 65537
    big.append(seed % 1000)
print("n = 100000:", trapped(big), "after", len(big) - 1,
      "moves of a pointer, with 3 numbers and no arrays")
```

```text
bars: [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]
left  bar  0  left 0  right 0  +0  total 0
left  bar  1  left 1  right 0  +0  total 0
left  bar  2  left 1  right 0  +1  total 1
right bar 11  left 1  right 1  +0  total 1
left  bar  3  left 2  right 1  +0  total 1
left  bar  4  left 2  right 1  +1  total 2
left  bar  5  left 2  right 1  +2  total 4
left  bar  6  left 2  right 1  +1  total 5
right bar 10  left 2  right 2  +0  total 5
right bar  9  left 2  right 2  +1  total 6
right bar  8  left 2  right 2  +0  total 6
answer: 6
step 1: 6  step 2: 6
500 random rows against steps 1 and 2: 0 wrong
n = 100000: 50100747 after 99999 moves of a pointer, with 3 numbers and no arrays
```

<!-- slide -->

```javascript
// Step 3, the finished version: no arrays, three numbers. Work inwards
// from both ends and always work out the end whose bar is LOWER, then
// move that pointer in. Its tallest-so-far is the lower wall, because
// a bar at least as tall waits on the other side.
function trapped(h, trace = false) {
  let [lo, hi] = [0, h.length - 1];
  let [left, right, water] = [0, 0, 0];
  while (lo < hi) {
    let add;
    let side;
    let at;
    if (h[lo] <= h[hi]) {
      left = Math.max(left, h[lo]);
      add = left - h[lo];
      [side, at] = ["left ", lo];
      lo++;
    } else {
      right = Math.max(right, h[hi]);
      add = right - h[hi];
      [side, at] = ["right", hi];
      hi--;
    }
    water += add;
    if (trace) {
      console.log(`${side} bar ${String(at).padStart(2)}  left ${left}` +
        `  right ${right}  +${add}  total ${water}`);
    }
  }
  return water;
}

const maxOf = (xs) => xs.reduce((x, y) => Math.max(x, y), 0);

function brute(h) {
  let total = 0;
  for (let i = 0; i < h.length; i++) {
    const wall = Math.min(maxOf(h.slice(0, i + 1)), maxOf(h.slice(i)));
    total += Math.max(0, wall - h[i]);
  }
  return total;
}

function twoArrays(h) {
  const n = h.length;
  const left = new Array(n).fill(0);
  const right = new Array(n).fill(0);
  for (let i = 0; i < n; i++) left[i] = Math.max(h[i], i ? left[i - 1] : 0);
  for (let i = n - 1; i >= 0; i--) {
    right[i] = Math.max(h[i], i < n - 1 ? right[i + 1] : 0);
  }
  let total = 0;
  for (let i = 0; i < n; i++) total += Math.min(left[i], right[i]) - h[i];
  return total;
}

const h = [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1];
console.log("bars:", "[" + h.join(", ") + "]");
console.log("answer:", trapped(h, true));
console.log("step 1:", brute(h), " step 2:", twoArrays(h));

let seed = 5;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const n = seed % 14;
  const bars = [];
  for (let k = 0; k < n; k++) {
    seed = (seed * 75 + 74) % 65537;
    bars.push(seed % 7);
  }
  const got = trapped(bars);
  if (got !== brute(bars) || got !== twoArrays(bars)) wrong++;
}
console.log("500 random rows against steps 1 and 2:", wrong, "wrong");

const big = [];
for (let k = 0; k < 100000; k++) {
  seed = (seed * 75 + 74) % 65537;
  big.push(seed % 1000);
}
console.log("n = 100000:", trapped(big), "after", big.length - 1,
  "moves of a pointer, with 3 numbers and no arrays");
```

```text
bars: [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]
left  bar  0  left 0  right 0  +0  total 0
left  bar  1  left 1  right 0  +0  total 0
left  bar  2  left 1  right 0  +1  total 1
right bar 11  left 1  right 1  +0  total 1
left  bar  3  left 2  right 1  +0  total 1
left  bar  4  left 2  right 1  +1  total 2
left  bar  5  left 2  right 1  +2  total 4
left  bar  6  left 2  right 1  +1  total 5
right bar 10  left 2  right 2  +0  total 5
right bar  9  left 2  right 2  +1  total 6
right bar  8  left 2  right 2  +0  total 6
answer: 6
step 1: 6  step 2: 6
500 random rows against steps 1 and 2: 0 wrong
n = 100000: 50100747 after 99999 moves of a pointer, with 3 numbers and no arrays
```

````

The table shows each step on the same row of 12 bars: which bar was worked out, the two tallest-so-far numbers, the water added, and the total. The left side moves first three times, then the right end, bar 11 (height 1, lower than the left end, 2), is worked out and holds nothing, and so on. The pointers end on bar 7, of height 3, the tallest bar of the row, which holds nothing, and the total is 6. The answer agrees with steps 1 and 2 for 500 random rows. For 100,000 bars the pointers make 99,999 moves, and the only memory is the three numbers and the two indexes.

## Inserting an interval

An **interval** is a pair `[start, end]`. A list of intervals that are **sorted and do not overlap** is a common way to hold the busy hours of a day, or the ranges of an address block. The problem: add one more interval to the list and keep it sorted and non-overlapping, merging every interval that the new one overlaps. **Touching counts as overlapping**, as on the site's [Merge Intervals](/practice/code/merge-intervals/): `[1, 2]` and `[2, 3]` share the point 2, and merge to `[1, 3]`.

### By hand

The list is [1,2] [3,5] [6,7] [8,10] [12,16], and the new interval is [4,8]. Which intervals does it overlap, and what is the new list?

<details>
<summary>Answer</summary>

[3,5] overlaps it (they share 4 and 5), [6,7] is inside it, and [8,10] touches it at 8. [1,2] ends before 4, and [12,16] starts after 8. So the three are swallowed and the new interval becomes [3,10]: the list is **[1,2] [3,10] [12,16]**.

</details>

### Step 1: put it in, sort, merge

The method that works for any list: add the new interval, sort everything by start, then walk along and merge each interval into the last one when it overlaps it, which is when it starts no later than the last one ends.

````carousel

```python
import math

# Step 1, the slow way, which also works for a list that is not sorted:
# put the new interval in, sort everything by start, then walk along and
# merge each interval into the last one when it overlaps it (touching
# counts, so the test is "starts no later than the last one ends").
def sort_and_merge(intervals, new):
    out = []
    for lo, hi in sorted(intervals + [new]):
        if out and lo <= out[-1][1]:
            out[-1][1] = max(out[-1][1], hi)
        else:
            out.append([lo, hi])
    return out


def show(ivs):
    return " ".join(f"[{a},{b}]" for a, b in ivs) or "(none)"


intervals = [[1, 2], [3, 5], [6, 7], [8, 10], [12, 16]]
print("list:", show(intervals), "  new: [4,8]")
print("sorted with the new one:", show(sorted(intervals + [[4, 8]])))
print("merged:", show(sort_and_merge(intervals, [4, 8])))
print(show([[1, 2], [3, 4]]), "+ [2,3] ->",
      show(sort_and_merge([[1, 2], [3, 4]], [2, 3])))
n = 30000
print("a list of", n, "intervals: sorting takes about",
      round(n * math.log2(n)), "comparisons;")
print("walking it takes", n, "steps")
```

```text
list: [1,2] [3,5] [6,7] [8,10] [12,16]   new: [4,8]
sorted with the new one: [1,2] [3,5] [4,8] [6,7] [8,10] [12,16]
merged: [1,2] [3,10] [12,16]
[1,2] [3,4] + [2,3] -> [1,4]
a list of 30000 intervals: sorting takes about 446180 comparisons;
walking it takes 30000 steps
```

<!-- slide -->

```javascript
// Step 1, the slow way, which also works for a list that is not sorted:
// put the new interval in, sort everything by start, then walk along and
// merge each interval into the last one when it overlaps it (touching
// counts, so the test is "starts no later than the last one ends").
function sortAndMerge(intervals, newOne) {
  const out = [];
  const sorted = [...intervals, newOne].map((iv) => [...iv]);
  sorted.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (const [lo, hi] of sorted) {
    if (out.length && lo <= out[out.length - 1][1]) {
      out[out.length - 1][1] = Math.max(out[out.length - 1][1], hi);
    } else {
      out.push([lo, hi]);
    }
  }
  return out;
}

const show = (ivs) =>
  ivs.map(([a, b]) => `[${a},${b}]`).join(" ") || "(none)";

const intervals = [[1, 2], [3, 5], [6, 7], [8, 10], [12, 16]];
console.log("list:", show(intervals), "  new: [4,8]");
const withNew = [...intervals, [4, 8]].sort((a, b) => a[0] - b[0]);
console.log("sorted with the new one:", show(withNew));
console.log("merged:", show(sortAndMerge(intervals, [4, 8])));
console.log(show([[1, 2], [3, 4]]), "+ [2,3] ->",
  show(sortAndMerge([[1, 2], [3, 4]], [2, 3])));
const n = 30000;
console.log("a list of", n, "intervals: sorting takes about",
  Math.round(n * Math.log2(n)), "comparisons;");
console.log("walking it takes", n, "steps");
```

```text
list: [1,2] [3,5] [6,7] [8,10] [12,16]   new: [4,8]
sorted with the new one: [1,2] [3,5] [4,8] [6,7] [8,10] [12,16]
merged: [1,2] [3,10] [12,16]
[1,2] [3,4] + [2,3] -> [1,4]
a list of 30000 intervals: sorting takes about 446180 comparisons;
walking it takes 30000 steps
```

````

The second line is the sorted list with the new interval in it, and the third the merged one, [1,2] [3,10] [12,16], as in the answer above. [1,2] [3,4] with [2,3] makes [1,4]. Python compares the pairs one item at a time, so they are sorted by start and then by end. This is right even if the list was not sorted, and it costs a sort: about n log₂ n comparisons, 446,180 for 30,000 intervals, against the 30,000 steps of one walk.

### Step 2: the list is already sorted

If the list is sorted and has no overlaps, the sort has already been done. The intervals fall into three groups, **in this order**, and one pass with one index finds them: those that end before the new one starts are copied; those that overlap it are swallowed, by taking the smaller start and the larger end, so that the new interval grows as it goes; the rest are copied. The widened interval is written between the first and the third group.

````carousel

```python
# Step 2, the finished version, for a list that is already sorted with no
# overlaps. The intervals fall into three groups in this order, so one
# pass with one index finds them all and nothing is sorted: copy those
# that end before the new one starts; swallow those that overlap it by
# widening the new one; copy the rest.
def insert(intervals, new):
    start, end = new
    out, i = [], 0
    while i < len(intervals) and intervals[i][1] < start:
        out.append(intervals[i])                 # entirely before
        i += 1
    while i < len(intervals) and intervals[i][0] <= end:
        start = min(start, intervals[i][0])      # overlaps: widen
        end = max(end, intervals[i][1])
        i += 1
    out.append([start, end])
    out.extend(intervals[i:])                    # entirely after
    return out


def sort_and_merge(intervals, new):
    out = []
    for lo, hi in sorted(intervals + [new]):
        if out and lo <= out[-1][1]:
            out[-1][1] = max(out[-1][1], hi)
        else:
            out.append([lo, hi])
    return out


def show(ivs):
    return " ".join(f"[{a},{b}]" for a, b in ivs) or "(none)"


cases = [
    ([[1, 3], [6, 9]], [2, 5]),
    ([[1, 2], [3, 5], [6, 7], [8, 10], [12, 16]], [4, 8]),
    ([], [5, 7]),
    ([[1, 2], [5, 6]], [3, 4]),
    ([[1, 2], [3, 4]], [2, 3]),
    ([[2, 3]], [0, 1]),
    ([[1, 5]], [2, 3]),
]
for intervals, new in cases:
    print(f"{show(intervals):38s} + [{new[0]},{new[1]}]  ->  "
          f"{show(insert(intervals, new))}")

seed = 9
wrong = 0
for _ in range(500):
    intervals, at = [], 0
    seed = (seed * 75 + 74) % 65537
    for _ in range(seed % 8):
        seed = (seed * 75 + 74) % 65537
        lo = at + 1 + seed % 3
        seed = (seed * 75 + 74) % 65537
        hi = lo + seed % 4
        intervals.append([lo, hi])
        at = hi
    seed = (seed * 75 + 74) % 65537
    lo = seed % 30
    seed = (seed * 75 + 74) % 65537
    new = [lo, lo + seed % 8]
    copy = [list(iv) for iv in intervals]
    wrong += insert(copy, new) != sort_and_merge(copy, new)
print("500 random lists against step 1:", wrong, "wrong")
```

```text
[1,3] [6,9]                            + [2,5]  ->  [1,5] [6,9]
[1,2] [3,5] [6,7] [8,10] [12,16]       + [4,8]  ->  [1,2] [3,10] [12,16]
(none)                                 + [5,7]  ->  [5,7]
[1,2] [5,6]                            + [3,4]  ->  [1,2] [3,4] [5,6]
[1,2] [3,4]                            + [2,3]  ->  [1,4]
[2,3]                                  + [0,1]  ->  [0,1] [2,3]
[1,5]                                  + [2,3]  ->  [1,5]
500 random lists against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version, for a list that is already sorted with no
// overlaps. The intervals fall into three groups in this order, so one
// pass with one index finds them all and nothing is sorted: copy those
// that end before the new one starts; swallow those that overlap it by
// widening the new one; copy the rest.
function insert(intervals, newOne) {
  let [start, end] = newOne;
  const out = [];
  let i = 0;
  while (i < intervals.length && intervals[i][1] < start) {
    out.push(intervals[i++]); // entirely before
  }
  while (i < intervals.length && intervals[i][0] <= end) {
    start = Math.min(start, intervals[i][0]); // overlaps: widen
    end = Math.max(end, intervals[i][1]);
    i++;
  }
  out.push([start, end]);
  out.push(...intervals.slice(i)); // entirely after
  return out;
}

function sortAndMerge(intervals, newOne) {
  const out = [];
  const sorted = [...intervals, newOne].map((iv) => [...iv]);
  sorted.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (const [lo, hi] of sorted) {
    if (out.length && lo <= out[out.length - 1][1]) {
      out[out.length - 1][1] = Math.max(out[out.length - 1][1], hi);
    } else {
      out.push([lo, hi]);
    }
  }
  return out;
}

const show = (ivs) =>
  ivs.map(([a, b]) => `[${a},${b}]`).join(" ") || "(none)";

const cases = [
  [[[1, 3], [6, 9]], [2, 5]],
  [[[1, 2], [3, 5], [6, 7], [8, 10], [12, 16]], [4, 8]],
  [[], [5, 7]],
  [[[1, 2], [5, 6]], [3, 4]],
  [[[1, 2], [3, 4]], [2, 3]],
  [[[2, 3]], [0, 1]],
  [[[1, 5]], [2, 3]],
];
for (const [intervals, newOne] of cases) {
  const left = show(intervals).padEnd(38);
  console.log(`${left} + [${newOne[0]},${newOne[1]}]  ->  ` +
    show(insert(intervals, newOne)));
}

let seed = 9;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  const intervals = [];
  let at = 0;
  seed = (seed * 75 + 74) % 65537;
  const count = seed % 8;
  for (let k = 0; k < count; k++) {
    seed = (seed * 75 + 74) % 65537;
    const lo = at + 1 + (seed % 3);
    seed = (seed * 75 + 74) % 65537;
    const hi = lo + (seed % 4);
    intervals.push([lo, hi]);
    at = hi;
  }
  seed = (seed * 75 + 74) % 65537;
  const lo = seed % 30;
  seed = (seed * 75 + 74) % 65537;
  const newOne = [lo, lo + (seed % 8)];
  const copy = intervals.map((iv) => [...iv]);
  const slow = sortAndMerge(copy, newOne);
  if (show(insert(copy, newOne)) !== show(slow)) wrong++;
}
console.log("500 random lists against step 1:", wrong, "wrong");
```

```text
[1,3] [6,9]                            + [2,5]  ->  [1,5] [6,9]
[1,2] [3,5] [6,7] [8,10] [12,16]       + [4,8]  ->  [1,2] [3,10] [12,16]
(none)                                 + [5,7]  ->  [5,7]
[1,2] [5,6]                            + [3,4]  ->  [1,2] [3,4] [5,6]
[1,2] [3,4]                            + [2,3]  ->  [1,4]
[2,3]                                  + [0,1]  ->  [0,1] [2,3]
[1,5]                                  + [2,3]  ->  [1,5]
500 random lists against step 1: 0 wrong
```

````

The cases show the groups: `[1,3] [6,9]` plus `[2,5]` swallows the first interval and gives `[1,5] [6,9]`. In the second row the new `[4,8]` swallows three of the five, the answer of the by-hand question. An empty list gives just the new interval. `[3,4]` between `[1,2]` and `[5,6]` swallows nothing and sits in the gap: 2 < 3 and 4 < 5, so neither touches it. `[2,3]` between `[1,2]` and `[3,4]` touches both of them and makes `[1,4]`. A new interval before everything, or inside one, are the two ends of the idea. The check is step 1 on 500 random lists. The one-pass way is **O(n)**, because the sorting is already done.

## The array as its own table

**First Missing Integer** asks for the smallest positive integer, 1, 2, 3 ..., that is not in the list. The list can be long, unsorted, with repeats, zeros, negatives and huge values.

### By hand

What is the smallest positive integer that is not in [3, 4, -1, 1]?

<details>
<summary>Answer</summary>

**2**. The list has the 1, and not the 2; the 3 and the 4 are there, and so it is the first one missing.

</details>

### Step 1: ask the list, number by number

Try 1, then 2, then 3, and ask the list whether each is in it.

````carousel

```python
# Step 1, the slow way: try 1, then 2, then 3 ..., asking the list "is
# it in you?" each time. Looking for a value in a list means going along
# it, so every question can cost a whole pass. We count the looks.
def first_missing(a):
    looked, k = 0, 1
    while True:
        found = False
        for x in a:
            looked += 1
            if x == k:
                found = True
                break
        if not found:
            return k, looked
        k += 1


for a in ([3, 4, -1, 1], [1, 2, 0], [7, 8, 9, 11, 12], []):
    print(f"{str(a):16s} -> answer, items looked at: {first_missing(a)}")

n = 2000
reverse = list(range(n, 0, -1))
answer, looked = first_missing(reverse)
print("n = 2000, in reverse order:", answer, "after", looked, "looks")
print("n * (n + 1) / 2 + n =", n * (n + 1) // 2 + n)
n = 100000
print("for n = 100000 that would be", n * (n + 1) // 2 + n, "looks")
```

```text
[3, 4, -1, 1]    -> answer, items looked at: (2, 8)
[1, 2, 0]        -> answer, items looked at: (3, 6)
[7, 8, 9, 11, 12] -> answer, items looked at: (1, 5)
[]               -> answer, items looked at: (1, 0)
n = 2000, in reverse order: 2001 after 2003000 looks
n * (n + 1) / 2 + n = 2003000
for n = 100000 that would be 5000150000 looks
```

<!-- slide -->

```javascript
// Step 1, the slow way: try 1, then 2, then 3 ..., asking the list "is
// it in you?" each time. Looking for a value in a list means going along
// it, so every question can cost a whole pass. We count the looks.
function firstMissing(a) {
  let [looked, k] = [0, 1];
  for (;;) {
    let found = false;
    for (const x of a) {
      looked++;
      if (x === k) {
        found = true;
        break;
      }
    }
    if (!found) return [k, looked];
    k++;
  }
}

const lists = [[3, 4, -1, 1], [1, 2, 0], [7, 8, 9, 11, 12], []];
for (const a of lists) {
  const result = "(" + firstMissing(a).join(", ") + ")";
  console.log(`[${a.join(", ")}]`.padEnd(16),
    "-> answer, items looked at:", result);
}

let n = 2000;
const reverse = Array.from({ length: n }, (_, i) => n - i);
const [answer, looked] = firstMissing(reverse);
console.log("n = 2000, in reverse order:", answer, "after", looked,
  "looks");
console.log("n * (n + 1) / 2 + n =", (n * (n + 1)) / 2 + n);
n = 100000;
console.log("for n = 100000 that would be",
  (n * (n + 1)) / 2 + n, "looks");
```

```text
[3, 4, -1, 1]    -> answer, items looked at: (2, 8)
[1, 2, 0]        -> answer, items looked at: (3, 6)
[7, 8, 9, 11, 12] -> answer, items looked at: (1, 5)
[]               -> answer, items looked at: (1, 0)
n = 2000, in reverse order: 2001 after 2003000 looks
n * (n + 1) / 2 + n = 2003000
for n = 100000 that would be 5000150000 looks
```

````

The answers are right. Each question goes along the list, so each can cost a whole pass. The program counts the items looked at: 8 for [3, 4, -1, 1], and for 2,000 numbers in reverse order **2,003,000**, which is n(n + 1)/2 + n, as the next line shows. For 100,000 numbers it would be **5,000,150,000**.

### Step 2: put the values in a set

A set answers "is it in you?" in one step, however big it is, so all the questions together cost one pass to build the set and a few more steps to ask.

````carousel

```python
# Step 2: put the values in a set first. Asking a set "is it in you?"
# costs one step however big it is, so 1, 2, 3 ... can be tried at once.
# The price is memory: the set holds a copy of every value.
def first_missing(a):
    seen = set(a)
    k = 1
    while k in seen:
        k += 1
    return k, len(seen)


def slow(a):
    k = 1
    while k in a:
        k += 1
    return k


for a in ([3, 4, -1, 1], [1, 2, 0], [7, 8, 9, 11, 12], [1, 1, 1], []):
    print(f"{str(a):16s} -> answer, numbers kept: {first_missing(a)}")

seed = 13
wrong = 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    n = seed % 12
    items = []
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % (n + 4) - 2)
    wrong += first_missing(items)[0] != slow(items)
print("500 random lists against step 1:", wrong, "wrong")

reverse = list(range(100000, 0, -1))
print("n = 100000, in reverse order:", first_missing(reverse))
```

```text
[3, 4, -1, 1]    -> answer, numbers kept: (2, 4)
[1, 2, 0]        -> answer, numbers kept: (3, 3)
[7, 8, 9, 11, 12] -> answer, numbers kept: (1, 5)
[1, 1, 1]        -> answer, numbers kept: (2, 1)
[]               -> answer, numbers kept: (1, 0)
500 random lists against step 1: 0 wrong
n = 100000, in reverse order: (100001, 100000)
```

<!-- slide -->

```javascript
// Step 2: put the values in a set first. Asking a set "is it in you?"
// costs one step however big it is, so 1, 2, 3 ... can be tried at once.
// The price is memory: the set holds a copy of every value.
function firstMissing(a) {
  const seen = new Set(a);
  let k = 1;
  while (seen.has(k)) k++;
  return [k, seen.size];
}

function slow(a) {
  let k = 1;
  while (a.includes(k)) k++;
  return k;
}

const tuple = (t) => "(" + t.join(", ") + ")";
const lists = [[3, 4, -1, 1], [1, 2, 0], [7, 8, 9, 11, 12], [1, 1, 1], []];
for (const a of lists) {
  console.log(`[${a.join(", ")}]`.padEnd(16),
    "-> answer, numbers kept:", tuple(firstMissing(a)));
}

let seed = 13;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const n = seed % 12;
  const items = [];
  for (let q = 0; q < n; q++) {
    seed = (seed * 75 + 74) % 65537;
    items.push((seed % (n + 4)) - 2);
  }
  if (firstMissing(items)[0] !== slow(items)) wrong++;
}
console.log("500 random lists against step 1:", wrong, "wrong");

const reverse = Array.from({ length: 100000 }, (_, i) => 100000 - i);
console.log("n = 100000, in reverse order:", tuple(firstMissing(reverse)));
```

```text
[3, 4, -1, 1]    -> answer, numbers kept: (2, 4)
[1, 2, 0]        -> answer, numbers kept: (3, 3)
[7, 8, 9, 11, 12] -> answer, numbers kept: (1, 5)
[1, 1, 1]        -> answer, numbers kept: (2, 1)
[]               -> answer, numbers kept: (1, 0)
500 random lists against step 1: 0 wrong
n = 100000, in reverse order: (100001, 100000)
```

````

The answers are the same as step 1 on 500 random lists, and 100,000 numbers are done at once. The second number in each pair is the cost that is left: **the set keeps a copy of every different value**, 100,000 numbers for the last line. Can the list be its own set?

### Step 3: the list is its own table

The fact that allows it is a **pigeonhole** argument. A list of n numbers cannot hold all of 1, 2, ..., n + 1, so the answer is **at most n + 1**: only the values 1 to n can matter, and everything else (zeros, negatives, huge numbers) can be ignored. The pigeonhole principle, as Wikipedia states it: if n items are put into m containers, with n > m, then at least one container must contain more than one item. Here the list has n places for n + 1 candidates.

So give every value `v` from 1 to n a home: **index v - 1**. Go along the list, and while the item at i is a value from 1 to n that is not yet at its home, swap it there. A swap puts one value at its home for good, so there are **at most n swaps** in all. Then the first index i whose item is not i + 1 gives the answer i + 1, or n + 1 if every index is right.

<!-- play: first-missing -->
````carousel

```python
# Step 3, the finished version: the list is its own set. In a list of n
# items the answer is at most n + 1 (n items cannot hold n + 1 values),
# so only the values 1..n matter. Put each such value v in its own
# place, index v - 1, by swapping: a swap puts one value at home for
# good, so there are at most n swaps. Then the first index i where
# a[i] != i + 1 gives the answer i + 1.
def first_missing(a, trace=False):
    a = list(a)
    n = len(a)
    swaps = 0
    for i in range(n):
        while 1 <= a[i] <= n and a[a[i] - 1] != a[i]:
            j = a[i] - 1                    # where a[i] belongs
            a[i], a[j] = a[j], a[i]
            swaps += 1
            if trace:
                print(f"  swap {i} and {j}: {a}")
    for i in range(n):
        if a[i] != i + 1:
            return i + 1, swaps
    return n + 1, swaps


def with_a_set(a):
    seen = set(a)
    k = 1
    while k in seen:
        k += 1
    return k


print("the list [3, 4, -1, 1]:")
print("answer, swaps:", first_missing([3, 4, -1, 1], trace=True))
for a in ([1, 2, 0], [7, 8, 9, 11, 12], [1, 1, 1], [2, 1], [], [5]):
    print(f"{str(a):18s} -> {first_missing(a)}")

# The one-line swap is a trap: a[i] is changed first, and the second
# place is then worked out from the NEW a[i].
a = [3, 4, -1, 1]
i = 1
a[i], a[a[i] - 1] = a[a[i] - 1], a[i]
print("one-line swap at i = 1 gives", a, "(the 3 is lost)")

seed = 13
wrong, most = 0, 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    n = seed % 12
    items = []
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % (n + 4) - 2)
    answer, swaps = first_missing(items)
    wrong += answer != with_a_set(items)
    most = max(most, swaps - n)
print("500 random lists against step 2:", wrong, "wrong;",
      "swaps never more than n:", most <= 0)

big = list(range(100000, 0, -1))
print("n = 100000, in reverse order:", first_missing(big))
```

```text
the list [3, 4, -1, 1]:
  swap 0 and 2: [-1, 4, 3, 1]
  swap 1 and 3: [-1, 1, 3, 4]
  swap 1 and 0: [1, -1, 3, 4]
answer, swaps: (2, 3)
[1, 2, 0]          -> (3, 0)
[7, 8, 9, 11, 12]  -> (1, 0)
[1, 1, 1]          -> (2, 0)
[2, 1]             -> (3, 1)
[]                 -> (1, 0)
[5]                -> (1, 0)
one-line swap at i = 1 gives [4, 1, -1, 1] (the 3 is lost)
500 random lists against step 2: 0 wrong; swaps never more than n: True
n = 100000, in reverse order: (100001, 50000)
```

<!-- slide -->

```javascript
// Step 3, the finished version: the list is its own set. In a list of n
// items the answer is at most n + 1 (n items cannot hold n + 1 values),
// so only the values 1..n matter. Put each such value v in its own
// place, index v - 1, by swapping: a swap puts one value at home for
// good, so there are at most n swaps. Then the first index i where
// a[i] != i + 1 gives the answer i + 1.
function firstMissing(list, trace = false) {
  const a = [...list];
  const n = a.length;
  let swaps = 0;
  for (let i = 0; i < n; i++) {
    while (a[i] >= 1 && a[i] <= n && a[a[i] - 1] !== a[i]) {
      const j = a[i] - 1; // where a[i] belongs
      [a[i], a[j]] = [a[j], a[i]];
      swaps++;
      if (trace) console.log(`  swap ${i} and ${j}: [${a.join(", ")}]`);
    }
  }
  for (let i = 0; i < n; i++) {
    if (a[i] !== i + 1) return [i + 1, swaps];
  }
  return [n + 1, swaps];
}

function withASet(a) {
  const seen = new Set(a);
  let k = 1;
  while (seen.has(k)) k++;
  return k;
}

const tuple = (t) => "(" + t.join(", ") + ")";
console.log("the list [3, 4, -1, 1]:");
console.log("answer, swaps:", tuple(firstMissing([3, 4, -1, 1], true)));
const lists = [[1, 2, 0], [7, 8, 9, 11, 12], [1, 1, 1], [2, 1], [], [5]];
for (const a of lists) {
  console.log(`[${a.join(", ")}]`.padEnd(18), "->", tuple(firstMissing(a)));
}

// The one-line swap is a trap: a[i] is changed first, and the second
// place is then worked out from the NEW a[i].
const b = [3, 4, -1, 1];
const k = 1;
[b[k], b[b[k] - 1]] = [b[b[k] - 1], b[k]];
console.log(`one-line swap at i = 1 gives [${b.join(", ")}]`,
  "(the 3 is lost)");

let seed = 13;
let wrong = 0;
let most = 0;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const n = seed % 12;
  const items = [];
  for (let q = 0; q < n; q++) {
    seed = (seed * 75 + 74) % 65537;
    items.push((seed % (n + 4)) - 2);
  }
  const [answer, swaps] = firstMissing(items);
  if (answer !== withASet(items)) wrong++;
  most = Math.max(most, swaps - n);
}
console.log("500 random lists against step 2:", wrong, "wrong;",
  "swaps never more than n:", most <= 0 ? "True" : "False");

const big = Array.from({ length: 100000 }, (_, i) => 100000 - i);
console.log("n = 100000, in reverse order:", tuple(firstMissing(big)));
```

```text
the list [3, 4, -1, 1]:
  swap 0 and 2: [-1, 4, 3, 1]
  swap 1 and 3: [-1, 1, 3, 4]
  swap 1 and 0: [1, -1, 3, 4]
answer, swaps: (2, 3)
[1, 2, 0]          -> (3, 0)
[7, 8, 9, 11, 12]  -> (1, 0)
[1, 1, 1]          -> (2, 0)
[2, 1]             -> (3, 1)
[]                 -> (1, 0)
[5]                -> (1, 0)
one-line swap at i = 1 gives [4, 1, -1, 1] (the 3 is lost)
500 random lists against step 2: 0 wrong; swaps never more than n: True
n = 100000, in reverse order: (100001, 50000)
```

````

For [3, 4, -1, 1] there are three swaps. The 3 goes to index 2, which brings the -1 into index 0. The 4 goes to index 3 and brings the 1 into index 1, and the 1 goes to index 0 and leaves the -1 at index 1. The list ends as [1, -1, 3, 4], and index 1 is the first that is wrong: the answer is **2**. The lines under the trace show the other cases: nothing needs moving in [1, 2, 0] (the answer is 3) or [7, 8, 9, 11, 12] (the answer is 1), repeats in [1, 1, 1] are left where they are (the answer is 2), and [2, 1] needs one swap and gives 3.

The condition `a[a[i] - 1] != a[i]` is what stops the loop on a repeat: if the home of the value already holds that value, there is nothing to do, and without the check a repeated value would swap with itself forever. And the line printed after the table is the **trap of this problem**: the one-line swap `a[i], a[a[i] - 1] = a[a[i] - 1], a[i]` changes `a[i]` first and then works out the second place from the **new** `a[i]`. On [3, 4, -1, 1] at index 1 it gives [4, 1, -1, 1]: the 3 is lost. JavaScript's `[a[i], a[a[i] - 1]] = [...]` does the same. Work out `j` first.

The last lines are the checks: 500 random lists against step 2, with the number of swaps never more than n, and 100,000 numbers in reverse order, which take 50,000 swaps (the answer is 100,001). The memory is no longer a set of n numbers: the list is rearranged in place.

## Adding one to a number

**Add One To Number** gives a number as a list of digits, the most significant first, and asks for the digits of the number plus one. The list may start with zeros, and the answer must not.

### By hand

What are the digits of 1999 + 1, and of 129 + 1? Do it the way you would on paper, from the right, and notice where the carrying stops.

<details>
<summary>Answer</summary>

1999 + 1 = **2000**: the three 9s each become 0 and pass a carry on, and the 1 takes it. 129 + 1 = **130**: the 9 becomes 0, and the 2 takes the carry and becomes 3; the 1 is not touched, because the carrying stopped.

</details>

### Step 1: turn it into a number

The shortest program joins the digits, converts them to an integer, adds one, and converts back.

````carousel

```python
# Step 1, the obvious way: join the digits, turn them into an integer,
# add one, and turn the answer back into digits. It is short, and fine
# for numbers that fit; it also drops the leading zeros by itself.
def with_int(digits):
    number = int("".join(map(str, digits))) + 1
    return [int(c) for c in str(number)]


for digits in ([1, 2, 3], [1, 2, 9], [1, 9, 9, 9], [9, 9, 9], [0, 0, 3],
               [0, 9, 9], [0, 0, 0], [0]):
    print(f"{str(digits):14s} -> {with_int(digits)}")
print("25 nines ->", with_int([9] * 25))
```

```text
[1, 2, 3]      -> [1, 2, 4]
[1, 2, 9]      -> [1, 3, 0]
[1, 9, 9, 9]   -> [2, 0, 0, 0]
[9, 9, 9]      -> [1, 0, 0, 0]
[0, 0, 3]      -> [4]
[0, 9, 9]      -> [1, 0, 0]
[0, 0, 0]      -> [1]
[0]            -> [1]
25 nines -> [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
```

<!-- slide -->

```javascript
// Step 1, the obvious way: join the digits, turn them into an integer,
// add one, and turn the answer back into digits. It is short, and fine
// for numbers that fit; it also drops the leading zeros by itself.
function withInt(digits) {
  const number = BigInt(digits.join("")) + 1n;
  return [...String(number)].map(Number);
}

const show = (xs) => "[" + xs.join(", ") + "]";
const lists = [[1, 2, 3], [1, 2, 9], [1, 9, 9, 9], [9, 9, 9], [0, 0, 3],
  [0, 9, 9], [0, 0, 0], [0]];
for (const digits of lists) {
  console.log(show(digits).padEnd(14), "->", show(withInt(digits)));
}
console.log("25 nines ->", show(withInt(new Array(25).fill(9))));
```

```text
[1, 2, 3]      -> [1, 2, 4]
[1, 2, 9]      -> [1, 3, 0]
[1, 9, 9, 9]   -> [2, 0, 0, 0]
[9, 9, 9]      -> [1, 0, 0, 0]
[0, 0, 3]      -> [4]
[0, 9, 9]      -> [1, 0, 0]
[0, 0, 0]      -> [1]
[0]            -> [1]
25 nines -> [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
```

````

It works, and it drops the leading zeros by itself. It does not scale: recent versions of Python refuse by default to turn a string of more than 4,300 digits into an integer (a `ValueError`), and in many languages an integer has a fixed size. A number of 100,000 digits, which is what the problem's tests use, needs another way.

### Step 2: carry, as on paper

It is the carry of school addition. From the right, every 9 becomes 0 and the carry goes on; the first digit that is not 9 takes the one, and the carrying stops. If every digit was 9 the carry falls off the left, and the answer has a new leading 1. (Wikipedia defines a carry as a digit transferred from one column of digits to another column of more significant digits.) Then the leading zeros of the input, which may still be there, are dropped.

````carousel

```python
# Step 2, the finished version: do it as school addition does, digit by
# digit from the right. Every 9 becomes 0 and the carry goes on; the
# first digit that is not 9 takes the one and the carrying stops. If
# every digit was 9 the answer gets a new leading 1. The input may
# start with zeros; the answer must not, so they are dropped.
def add_one(digits):
    d = list(digits)
    i = len(d) - 1
    while i >= 0 and d[i] == 9:
        d[i] = 0
        i -= 1
    if i >= 0:
        d[i] += 1
    else:
        d.insert(0, 1)
    k = 0
    while k < len(d) - 1 and d[k] == 0:
        k += 1
    return d[k:]


def with_int(digits):
    number = int("".join(map(str, digits))) + 1
    return [int(c) for c in str(number)]


for digits in ([1, 2, 3], [1, 2, 9], [1, 9, 9, 9], [9, 9, 9], [0, 0, 3],
               [0, 9, 9], [0, 0, 0], [0]):
    print(f"{str(digits):14s} -> {add_one(digits)}")

seed = 17
wrong = 0
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    n = 1 + seed % 25
    digits = []
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        digits.append(9 if seed % 3 == 0 else seed % 10)
    wrong += add_one(digits) != with_int(digits)
print("500 random numbers against step 1:", wrong, "wrong")

nines = [9] * 100000
answer = add_one(nines)
print("100000 nines:", len(answer), "digits, starting",
      answer[:3], "ending", answer[-3:])
```

```text
[1, 2, 3]      -> [1, 2, 4]
[1, 2, 9]      -> [1, 3, 0]
[1, 9, 9, 9]   -> [2, 0, 0, 0]
[9, 9, 9]      -> [1, 0, 0, 0]
[0, 0, 3]      -> [4]
[0, 9, 9]      -> [1, 0, 0]
[0, 0, 0]      -> [1]
[0]            -> [1]
500 random numbers against step 1: 0 wrong
100000 nines: 100001 digits, starting [1, 0, 0] ending [0, 0, 0]
```

<!-- slide -->

```javascript
// Step 2, the finished version: do it as school addition does, digit by
// digit from the right. Every 9 becomes 0 and the carry goes on; the
// first digit that is not 9 takes the one and the carrying stops. If
// every digit was 9 the answer gets a new leading 1. The input may
// start with zeros; the answer must not, so they are dropped.
function addOne(digits) {
  const d = [...digits];
  let i = d.length - 1;
  while (i >= 0 && d[i] === 9) {
    d[i] = 0;
    i--;
  }
  if (i >= 0) d[i]++;
  else d.unshift(1);
  let k = 0;
  while (k < d.length - 1 && d[k] === 0) k++;
  return d.slice(k);
}

function withBigInt(digits) {
  const number = BigInt(digits.join("")) + 1n;
  return [...String(number)].map(Number);
}

const show = (xs) => "[" + xs.join(", ") + "]";
const lists = [[1, 2, 3], [1, 2, 9], [1, 9, 9, 9], [9, 9, 9], [0, 0, 3],
  [0, 9, 9], [0, 0, 0], [0]];
for (const digits of lists) {
  console.log(show(digits).padEnd(14), "->", show(addOne(digits)));
}

let seed = 17;
let wrong = 0;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const n = 1 + (seed % 25);
  const digits = [];
  for (let k = 0; k < n; k++) {
    seed = (seed * 75 + 74) % 65537;
    digits.push(seed % 3 === 0 ? 9 : seed % 10);
  }
  if (show(addOne(digits)) !== show(withBigInt(digits))) wrong++;
}
console.log("500 random numbers against step 1:", wrong, "wrong");

const answer = addOne(new Array(100000).fill(9));
console.log("100000 nines:", answer.length, "digits, starting",
  show(answer.slice(0, 3)), "ending", show(answer.slice(-3)));
```

```text
[1, 2, 3]      -> [1, 2, 4]
[1, 2, 9]      -> [1, 3, 0]
[1, 9, 9, 9]   -> [2, 0, 0, 0]
[9, 9, 9]      -> [1, 0, 0, 0]
[0, 0, 3]      -> [4]
[0, 9, 9]      -> [1, 0, 0]
[0, 0, 0]      -> [1]
[0]            -> [1]
500 random numbers against step 1: 0 wrong
100000 nines: 100001 digits, starting [1, 0, 0] ending [0, 0, 0]
```

````

The table shows 123 + 1, 129 + 1 = 130 (the 9 becomes 0 and the 2 takes the one), 1999 + 1 = 2000 (three 9s, and the carry goes as far as the 1), 999 + 1 = 1000 (the new digit), 003 + 1 = 4 (the zeros are dropped), 099 + 1 = 100, and 000 + 1 = 1. The check is step 1, on 500 random numbers of up to 25 digits. The last line is the reason for working digit by digit: 100,000 nines are done in one pass and the answer has 100,001 digits.

## The day's problems

- **Max Sum Contiguous Subarray**: Kadane, on the site already. [Solve it](/practice/code/max-sum-contiguous-subarray/).
- **Max Non Negative SubArray** (new): the best run of non-negative numbers, with the tie-breaks of the section above. [Solve it](/practice/code/max-non-negative-subarray/).
- **Maximum Absolute Difference** (new): the largest `|A[i] - A[j]| + |i - j|`, with 100,000 numbers. [Solve it](/practice/code/maximum-absolute-difference/).
- **Rain Water Trapped**: the site's [Trapping Rain Water](/practice/code/trapping-rain-water/), with two pointers or with two arrays.
- **Merge Intervals**: the site's [Merge Intervals](/practice/code/merge-intervals/), which sorts and merges an unsorted list, and the new **Insert Interval** (our own): one interval into a sorted list, in one pass. [Solve it](/practice/code/insert-interval/).
- **First Missing Integer**: the site's [First Missing Positive](/practice/code/first-missing-positive/), in O(n) time and O(1) extra memory.
- **Add One To Number** (new): digits in, digits out, with leading zeros in the input and 100,000 digits. [Solve it](/practice/code/add-one-to-number/).

## Which thing to remember?

| The problem says | Remember | Cost |
|---|---|---|
| the best sum of a stretch | `here`: the best sum ending at this index | O(n), O(1) memory |
| the stretch itself | also where the stretch began | O(n), O(1) |
| a stretch that may not contain a negative | the sum, length and start of the current run | O(n), O(1) |
| `abs(A[i] - A[j]) + abs(i - j)`, any sum of absolute values | the max and min of each signed part | O(n), O(1) |
| water between bars | the tallest from each end, and move the lower end | O(n), O(1) |
| add to a sorted list of intervals | the interval being widened | O(n) |
| the first missing positive, with no extra memory | the list itself: value v at index v - 1 | O(n), O(1) |
| a number as digits | the carry | O(n) |

## A recipe

1. **Write the slow way first and count what it costs.** If it is about all pairs and n is large, find what it repeats, and ask what one pass could carry instead.
2. **Remove absolute values by signs.** `|x|` is the larger of `x` and `-x`; each choice splits the sum into a part at i and a part at j.
3. **Decide what a wall is.** A value that cuts the list (a negative number, a gap between intervals) splits the problem into independent runs.
4. **Know which end is safe.** With two pointers, the lower end is the one whose answer you can finish.
5. **Use the list as the table** when the answer is bounded by n, and swap with a precomputed index.
6. **Check against the slow way** on many small random inputs, as in every lecture of this program.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| Kadane on a list with no positive number | start `best` at the first item | starting `best` at 0 (the answer would be 0, and not -1) |
| Tie-breaks on a run | compare the key `(sum, length, -start)` | comparing the sum alone, or taking the last of equals |
| Maximum absolute difference | two spreads, `A[i] + i` and `A[i] - i` | one of them only, or n² pairs |
| Rain water with two pointers | work out the lower end, and move it | moving both, or the higher end |
| Touching intervals | `lo <= end` merges them, as the site's problem says | `lo < end`, which leaves `[1, 2]` and `[2, 3]` apart |
| Inserting into the sorted list | three phases with one index | sorting again: it works, and costs O(n log n) |
| Swapping a value home | work out `j = a[i] - 1` first | `a[i], a[a[i] - 1] = a[a[i] - 1], a[i]`: it loses a value |
| A repeat in the first missing positive | check `a[a[i] - 1] != a[i]` before swapping | swapping a value with its own copy forever |
| Adding one | stop carrying at the first digit that is not 9 | converting the digits to an integer: it fails on 100,000 digits |
| The leading zeros of the input | drop them from the answer | returning `[0, 0, 4]` for 003 + 1 |

## Cheat sheet

| When you see | Think |
|---|---|
| "maximum sum subarray" | Kadane: best sum ending here |
| "maximum sum non-negative subarray" | cut at the negatives, compare runs by sum, length, start |
| "maximise `abs(A[i] - A[j]) + abs(i - j)`" | max minus min of `A[i] + i` and of `A[i] - i` |
| "water trapped between bars" | two pointers, work out the lower end |
| "insert an interval" | copy before, widen over the overlaps, copy after |
| "merge intervals" | sort by start, then merge the ones that touch |
| "first missing positive, O(1) space" | the answer is at most n + 1; value v goes to index v - 1 |
| "add one to a number as digits" | carry from the right; all nines gives a leading 1 |
| "n² pairs is too many" | what can one pass remember? |

```mermaid
flowchart TD
  Q["One pass over an array"] --> W{"What does the<br>problem ask?"}
  W -->|"best stretch"| K["Kadane: best sum<br>ending here"]
  W -->|"stretch with a wall"| R["Cut at the walls,<br>compare the runs"]
  W -->|"best pair"| A["Split the absolute<br>values by signs"]
  W -->|"water"| P["Two pointers:<br>the lower end first"]
  W -->|"intervals"| I["Before, overlapping,<br>after"]
  W -->|"missing value"| M["Value v to<br>index v - 1"]
  W -->|"digits"| C["Carry from the right"]
```

## Real-world examples

- **Profit and loss.** The best stretch of a running profit is Kadane's problem. The same code finds the best run of rising prices when it is fed the day-to-day changes, as the stock problem of the last lectures did.
- **Calendars and booking.** A list of busy intervals kept sorted and merged is how a calendar shows a day. Adding a meeting is the insert of this lecture, and so is blocking out a range of addresses or seat numbers.
- **Terrain and fill.** The water that a landscape holds, the volume of a reservoir between hills, and the capacity of a heightmap are the rain-water problem in one dimension. Two pointers work in a stream where the whole row is never in memory at once.
- **Finding a free number.** The first unused ticket, port or id is the first missing positive, and the swap trick is how it is found when there is no room for a second table.
- **Big numbers.** Arithmetic on numbers too long for the machine's integers (a counter in a long record, a check digit) is carried digit by digit, and adding one is its simplest case.

## Practice

### 1. Kadane by hand

For the list [3, -5, 4, 2, -1, 6, -10, 2], write `here` and `best` after each index. What is the best sum and its range?

<details>
<summary>Answer</summary>

`here`: 3, -2, 4, 6, 5, 11, 1, 3. `best`: 3, 3, 4, 6, 6, 11, 11, 11. At index 1 `here` is -2, so index 2 starts again with the 4. The best sum is **11**, from index 2 to 5, the stretch [4, 2, -1, 6].

</details>

### 2. The wall

What is the best run of non-negative numbers in [2, 3, -1, 4, 1, 0, -6, 5], by the rules of the lecture?

<details>
<summary>Answer</summary>

The runs are [2, 3] (sum 5), [4, 1, 0] (sum 5) and [5] (sum 5). All three sum to 5, so the longest wins: **[4, 1, 0]**.

</details>

### 3. The four signs

For A = [4, 1, 7], find the maximum of `|A[i] - A[j]| + |i - j|` with the two spreads.

<details>
<summary>Answer</summary>

`A[i] + i` is [4, 2, 9], spread 9 - 2 = 7. `A[i] - i` is [4, 0, 5], spread 5 - 0 = 5. The answer is **7**, from the pair of indexes 1 and 2: |1 - 7| + 1 = 7.

</details>

### 4. Two pointers

For the bars [3, 0, 1, 0, 2], which end is worked out first, and how much water is there in all?

<details>
<summary>Answer</summary>

The ends are 3 and 2, and the right end is lower, so bar 4 is worked out first: `right` is 2 and it holds nothing. The right end is lower than the 3 at every step, so the right pointer moves all the way in: bar 3 (height 0) holds 2 - 0 = 2, bar 2 (height 1) holds 2 - 1 = 1, and bar 1 (height 0) holds 2 - 0 = 2. The pointers meet on bar 0, the 3, which holds nothing. The total is 2 + 1 + 2 = **5**. By the formula: bar 1 holds min(3, 2) - 0 = 2, bar 2 holds min(3, 2) - 1 = 1, and bar 3 holds min(3, 2) - 0 = 2.

</details>

### 5. Inserting

Insert [4, 6] into [[1, 2], [3, 5], [7, 9]]. What is the result, and which intervals were swallowed?

<details>
<summary>Answer</summary>

**[[1, 2], [3, 6], [7, 9]]**. [1, 2] ends before 4, so it is copied. [3, 5] starts at 3, which is not after 6, so it overlaps: the new interval becomes [3, 6]. [7, 9] starts after 6, so it is copied. One interval was swallowed.

</details>

### 6. Swaps

For [2, 3, 1, 5], list the swaps of the first-missing-positive method and give the answer.

<details>
<summary>Answer</summary>

Index 0 holds 2, which belongs at index 1: swap, giving [3, 2, 1, 5]. Index 0 holds 3, which belongs at index 2: swap, giving [1, 2, 3, 5]. Index 0 holds 1, which is home. Indexes 1 and 2 are home. Index 3 holds 5, which is more than n = 4: left alone. The list is [1, 2, 3, 5], and index 3 is the first that does not hold i + 1: the answer is **4**. There were 2 swaps.

</details>

### 7. Adding one

What is [4, 9, 9] plus one, and [0, 0, 9] plus one?

<details>
<summary>Answer</summary>

**[5, 0, 0]**: the two 9s become 0 and the 4 takes the one. And **[1, 0]**: the 9 becomes 0, the next 0 takes the one, giving [0, 1, 0], and the leading zero is dropped.

</details>

### 8. Why n + 1

A list has 6 numbers. What is the largest the first missing positive can be, and why?

<details>
<summary>Answer</summary>

**7**. Six numbers can hold at most the six values 1 to 6, so if they are exactly 1 to 6 the first missing is 7, and in every other case something in 1 to 6 is missing. This is the pigeonhole argument: the candidates 1 to 7 are seven, and the list has only six places.

</details>

## Project: an array toolkit

1. Write `kadane` with the range, and the version for the best run of non-negative numbers, and a **stress test** for both against the n² versions on 1,000 random lists.
2. Write `max_abs_difference` and extend it: for **three** terms, `|A[i] - A[j]| + |B[i] - B[j]| + |i - j|`, how many signed sums are there, and what do you keep?
3. Write both rain-water versions (two arrays, two pointers) and count the memory each one uses for 100,000 bars.
4. Write `insert_interval` and `merge_intervals` (unsorted), and make the second use the first by inserting one interval at a time. What does that cost?
5. Write `first_missing_positive` and then **count the swaps** on 1,000 random permutations: is it always at most n?
6. A challenge: find **the duplicate** in a list of n + 1 numbers from 1 to n, using the same idea of putting each value at its home.
7. A challenge: `add_one` for a number in **base 2**, and for a number held as a linked list.

## Interview questions

> [!interview] "Maximum sum subarray, and return the subarray."
> Kadane: carry `here`, the best sum ending at this index, and where that stretch started. If `here` is negative, start again at the current item; otherwise extend. Whenever `here` is greater than `best`, record `best` and the range. Start with the first item, so an all-negative list gives the largest item. O(n) time, O(1) memory.

> [!interview] "Maximise |A[i] - A[j]| + |i - j|."
> The absolute value is the maximum of two signs, so the sum is the largest of four signed sums, and they pair up. That leaves `(A[i] + i) - (A[j] + j)` and `(A[i] - i) - (A[j] - j)`. For each, the best pair is the largest minus the smallest. One pass, O(n) time, O(1) memory.

> [!interview] "Trapping rain water in O(1) extra space."
> Two pointers from the ends, with the tallest so far from each side. Always work out the lower end: its tallest-so-far is the lower wall, because some bar at least that tall is on the other side. Add the tallest-so-far minus the bar's height, and move that pointer in. O(n) time, O(1) memory.

> [!interview] "Insert an interval into a sorted list of non-overlapping intervals."
> Copy the intervals that end before the new one starts. For those that overlap it, take the smaller start and the larger end. Then add the widened interval and copy the rest. O(n). Say what you do for touching intervals.

> [!interview] "Find the first missing positive in O(n) time and O(1) space."
> The answer is at most n + 1, so ignore anything outside 1 to n. Swap each value v to index v - 1, and do not swap if that index already holds v (a repeat). Then the first index where the item is not i + 1 gives the answer. Each swap puts a value at home for good, so there are at most n swaps. Compute the target index before swapping.

> [!interview] "Add one to a number given as an array of digits."
> From the right, set each 9 to 0 and keep going; add one to the first digit that is not 9 and stop. If all digits were 9, put a 1 at the front. Drop leading zeros if the input may have them. Do not convert to an integer: the number can have 100,000 digits.

## Quiz

1. Kadane's algorithm runs on [5, -9, 3, 4]. What is the best sum, and from which index to which?
   - A) 7, from index 2 to 3
   - B) 3, from index 0 to 0
   - C) 5, from index 0 to 0
   - D) 7, from index 0 to 3
2. The best run of non-negative numbers of [1, 2, -1, 3, 0, 0, -2, 3]: which run wins?
   - A) [1, 2]
   - B) [3, 0, 0]
   - C) [3]
   - D) [1, 2, 3]
3. For A = [2, 6, 3], what is the maximum of `|A[i] - A[j]| + |i - j|`?
   - A) 4
   - B) 5
   - C) 6
   - D) 7
4. In the two-pointer rain-water method, which end is worked out first?
   - A) always the left
   - B) the lower end
   - C) the higher end
   - D) the middle bar
5. [1, 2] is inserted into [[2, 5], [7, 8]] (touching counts as overlapping). What is the result?
   - A) [[1, 2], [2, 5], [7, 8]]
   - B) [[1, 5], [7, 8]]
   - C) [[1, 2], [7, 8]]
   - D) [[1, 8]]
6. A list has 5 numbers. The largest the first missing positive can be is:
   - A) 5
   - B) 4
   - C) 6
   - D) 10

<details>
<summary>Show Answer Key</summary>

1. **A**: `here` goes 5, -4, 3, 7, and the best is 7: at index 2 the -4 is negative, so the 3 starts again, and the 4 extends it.
2. **B**: the runs are [1, 2] (sum 3), [3, 0, 0] (sum 3) and [3] (sum 3). All three sum to 3, and the longest run is [3, 0, 0].
3. **B**: `A[i] + i` is [2, 7, 5], whose spread is 5, and `A[i] - i` is [2, 5, 1], whose spread is 4. The answer is 5, from the indexes 0 and 1: |2 - 6| + 1.
4. **B**: the lower end, because the tallest bar seen from that side is the lower wall.
5. **B**: [1, 2] and [2, 5] share the point 2, so they merge into [1, 5], and [7, 8] starts after 5.
6. **C**: six, one more than the length.

</details>

For more practice, take the full quiz set [Arrays: one pass, and what to remember](/practice/quiz/arrays-one-pass-and-what-to-remember/) (16 questions).

## Glossary

- **Kadane's algorithm:** the best sum of a stretch in one pass, by carrying the best sum that ends at each index.
- **Run:** a stretch of the list with no wall in it, such as a stretch of non-negative numbers.
- **Wall:** an item that no stretch may cross.
- **Tie-break:** the rule that chooses between answers that are equal in the main measure; a tuple key gives several in order.
- **Signed sum:** a sum in which each absolute value has been replaced by a choice of sign.
- **Spread:** the largest value of a list minus its smallest.
- **Two pointers:** two indexes that move towards each other (or in the same direction), each step deciding which one moves.
- **Interval:** a pair `[start, end]`; two intervals overlap if they share a point (touching counts here).
- **Pigeonhole principle:** if n items are put into m containers, with n > m, then at least one container holds more than one item.
- **Carry:** a digit passed from one column to the next more significant column when a sum is too big for one digit.

## Practice problems for this lecture

The problem map sets 7 coding problems for this lecture's day. Four are on the site already, three are new, and one more of our own is added next to Merge Intervals:

| Problem | Level | |
|---|---|---|
| Max Sum Contiguous Subarray: Kadane's algorithm | Intermediate | [Solve it now](/practice/code/max-sum-contiguous-subarray/) |
| Max Non Negative SubArray: the best run of non-negative numbers | Beginner | [Solve it now](/practice/code/max-non-negative-subarray/) |
| Maximum Absolute Difference: the largest of a sum of absolute values | Intermediate | [Solve it now](/practice/code/maximum-absolute-difference/) |
| Rain Water Trapped (on the site as Trapping Rain Water) | Advanced | [Solve it now](/practice/code/trapping-rain-water/) |
| Merge Intervals: merge an unsorted list | Intermediate | [Solve it now](/practice/code/merge-intervals/) |
| Insert Interval (our own): one interval into a sorted list | Intermediate | [Solve it now](/practice/code/insert-interval/) |
| First Missing Integer (on the site as First Missing Positive) | Advanced | [Solve it now](/practice/code/first-missing-positive/) |
| Add One To Number: digits in, digits out | Beginner | [Solve it now](/practice/code/add-one-to-number/) |

The tests check the answers, not the method. Write the slow way first, on small inputs, and check the fast one against it. For a practice quiz, take [Arrays: one pass, and what to remember](/practice/quiz/arrays-one-pass-and-what-to-remember/) (16 questions).

## Go deeper on the site

- [Subarrays](../../02-problem-solving-foundations-1/07-subarrays/README.md): Kadane's algorithm and the contribution technique
- [Prefix Sums and Carry Forward 1](../../02-problem-solving-foundations-1/08-prefix-sums-and-carry-forward-1/README.md): carrying one value along a list
- [Problems on Arrays](../../02-problem-solving-foundations-1/11-problems-on-arrays/README.md): rain water from both sides, and the sorted matrix
- [Arrays and Maths](../../02-problem-solving-foundations-1/12-arrays-and-maths/README.md): the array as its own hash map
- [Introduction to Sorting](../../03-problem-solving-foundations-2/01-introduction-to-sorting/README.md): sorting by a key, which the merge of unsorted intervals uses
- The [problem map](/practice/problem-map/#lecture-31): this lecture's place in the program

## Further reading & sources

- [Maximum subarray problem](https://en.wikipedia.org/wiki/Maximum_subarray_problem) (Wikipedia) - Kadane's algorithm in O(n) time and O(1) space, the best subarray ending at each position, the difference between the version that allows an empty subarray (0 for a list with no positive number) and the one that returns the largest element, and the history from Grenander to Kadane.
- [Pigeonhole principle](https://en.wikipedia.org/wiki/Pigeonhole_principle) (Wikipedia) - the statement: if n items are put into m containers, with n > m, then at least one container must contain more than one item.
- [Carry (arithmetic)](https://en.wikipedia.org/wiki/Carry_(arithmetic)) (Wikipedia) - a carry is a digit transferred from one column of digits to another column of more significant digits.
- [Comparing sequences and other types](https://docs.python.org/3/tutorial/datastructures.html#comparing-sequences-and-other-types) (Python tutorial) - tuples and lists are compared lexicographically, item by item, which is what makes a key such as `(sum, length, -start)` order the runs by sum, then by length, then by start.

## Next
