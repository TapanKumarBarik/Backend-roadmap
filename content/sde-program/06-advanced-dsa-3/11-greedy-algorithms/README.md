# Greedy Algorithms

<!-- hero: sorting -->
**Track 06: Advanced DSA 3 · Lecture 70 of 182 · Day 73** · Prerequisites: [Sorting 1](../../04-advanced-dsa-1/12-sorting-1/README.md) (lecture 42): sorting a list and sorting by a rule; [Heaps 1](../09-heaps-1/README.md) (lecture 68) and [Heaps 2](../10-heaps-2/README.md) (lecture 69): a heap that always hands back the smallest (or largest) number

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/06-advanced-dsa-3/11-greedy-algorithms.pdf) (12 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Finish first, to leave the most room:** from a day of bookings take the one that ends earliest, and again, and again. For 20 requests the slow way tries **1,048,576 subsets**. Sorting 100,000 requests takes about **1,660,964 comparisons**, and the tempting "earliest start" rule is wrong on **31 of 300** random days.
> 2. **Split a two-sided rule into two one-sided passes:** each child needs more candy than a lower-rated neighbour on either side. Repairing neighbours until nothing changes takes **1,000 passes** on a falling row of 1,000 children. Two passes, one from each end, take **2** and give 500,500 candies.
> 3. **Sort both sides and pair by rank, or aim everyone at the median:** the mice and holes are matched in **sorted order** (input-order pairing is wrong on **184 of 300** cases), and people in a seat row all aim at the **median of their offsets**: 200,000 steps instead of **2,500,050,000** additions for a half-full row of 100,000.
> 4. **Keep only the best candidates in a heap, or fix the forced move:** purchases with deadlines and ship tickets need **200,000** heap operations for 100,000 items, against **20,000,000,000** looks to scan. A window flip is forced at the leftmost bit: **100,000** steps, not **250,500** writes for just 1,000 bits.
> 5. **A greedy rule is only as good as its proof:** a sorted coin system of powers of five needs **26** steps for 10^18, but largest-first on coins 1, 3, 4 gives **3** coins for 6 where 3 + 3 uses **2**. Every rule here was checked against the slow way on **300 random inputs: 0 wrong**.

## Roadmap

One recording studio has four requests. A wants hours 0 to 9. B, C and D want 1 to 3, 3 to 5 and 5 to 7. Accept A because it starts first and three creators go home. Choose B instead and the studio can record three sessions. What makes that decision safe on a day with a thousand bookings?

A **greedy algorithm** makes the choice that looks best right now and never takes it back. That is only correct when you can prove that some best answer still starts with that choice. Each of the eight problems below is taught the way the last lectures were: **by hand**, then **the slow way** with its cost counted, then the **one observation** that removes the cost, each version checked against the one before.

After this lecture you will be able to:

- choose the first activity of a schedule by earliest finish, and say why an exchange argument makes it safe
- fix a two-sided rule (candy, left and right neighbours) with two one-sided passes
- pair two sorted lists by rank, and move people into a block by aiming at the median of their offsets
- keep a heap of the best choices when deadlines or prices change after each step
- make change with powers of five by carrying, and give a coin system on which largest-first fails
- decide a window flip at the leftmost bit that is still wrong, with one running parity
- say, for a greedy rule, **what the choice is** and **why nothing is lost by making it**

> [!key] A **greedy algorithm** commits to a local choice. Before you discard the alternatives, show with an **exchange argument** that some optimal solution can still start with that choice: take any optimal answer and swap its first item for yours without making it worse. Then repeat on what is left. If the objective changes (a fee, a weight, a different coin set), test the argument again. Check an empty input, one item, ties, and the rule against a slow brute force on random small inputs.

![A occupies nine hours. B, C and D can share the same day.](images/studio.svg)

*A occupies nine hours. B, C and D can share the same day.*

## Schedule the most jobs

Our goal is the largest number of completed sessions. Every accepted booking counts once, regardless of length or fee. A booking from 1 to 3 uses hours 1 and 2. Another can start at 3.

### By hand

What happens if another customer E wants 2 to 4? Can E run immediately after B?

<details><summary>Reveal the reasoning</summary>

No. B occupies the room until 3. C starts at 3 so it fits exactly. B, C and D are still compatible. E overlaps both B and C.

</details>

### Step 1: the slow way

Enumerate every subset of the requests, sort the bookings in it and reject overlaps. The best one that survives is the answer. For the five bookings above that is 32 subsets, and every extra request doubles the count.

````carousel

```python
import math


def max_jobs_slow(jobs):
    # try every subset, keep the largest one with no overlap
    best, tried = 0, 0
    for mask in range(1 << len(jobs)):
        tried += 1
        picked = sorted(j for i, j in enumerate(jobs) if mask >> i & 1)
        if all(a[1] <= b[0] for a, b in zip(picked, picked[1:])):
            best = max(best, len(picked))
    return best, tried


jobs = [[0, 9], [1, 3], [3, 5], [5, 7], [2, 4]]
best, tried = max_jobs_slow(jobs)
print("best", best, "after", tried, "subsets")
for n in (10, 15, 20):
    print(n, "requests:", 2 ** n, "subsets")
digits = int(100000 * math.log10(2)) + 1
print("100000 requests:", digits, "digits of subsets")
```

```text
best 3 after 32 subsets
10 requests: 1024 subsets
15 requests: 32768 subsets
20 requests: 1048576 subsets
100000 requests: 30103 digits of subsets
```

<!-- slide -->

```javascript
function maxJobsSlow(jobs) {
  // try every subset, keep the largest one with no overlap
  let best = 0, tried = 0;
  for (let mask = 0; mask < (1 << jobs.length); mask++) {
    tried++;
    const picked = jobs.filter((_, i) => (mask >> i) & 1);
    picked.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let ok = true;
    for (let i = 0; i + 1 < picked.length; i++)
      if (picked[i][1] > picked[i + 1][0]) ok = false;
    if (ok) best = Math.max(best, picked.length);
  }
  return [best, tried];
}

const jobs = [[0, 9], [1, 3], [3, 5], [5, 7], [2, 4]];
const [best, tried] = maxJobsSlow(jobs);
console.log("best", best, "after", tried, "subsets");
for (const n of [10, 15, 20])
  console.log(n, "requests:", 2 ** n, "subsets");
const digits = Math.floor(100000 * Math.log10(2)) + 1;
console.log("100000 requests:", digits, "digits of subsets");
```

```text
best 3 after 32 subsets
10 requests: 1024 subsets
15 requests: 32768 subsets
20 requests: 1048576 subsets
100000 requests: 30103 digits of subsets
```

````

For 20 requests that is 1,048,576 subsets. For 100,000 requests the count has 30,103 digits, so this way is out.

### Step 2: sort by finish and keep one boundary

Replace the first job in an optimal plan by the earliest finisher. Every later job still fits, because the earliest finisher leaves the most time. Repeat on the remaining time. So sort by finish and keep a single boundary, the end of the last accepted job. If the next start is at least that boundary, accept and move the boundary. Otherwise the job conflicts with time already booked. Think of each job as [start, finish), so touching is allowed.

| Request | Window | Decision | Free from |
| --- | --- | --- | --- |
| B | 1–3 | take | 3 |
| E | 2–4 | skip | 3 |
| C | 3–5 | take | 5 |
| D | 5–7 | take | 7 |
| A | 0–9 | skip | 7 |

Try both orders on the same five bookings. Which rule records more shows? Which earns more here?

<!-- play: studio-booking -->

The check below runs the slow way and the finish rule on 300 random small days, and also tries the start rule. Sorting costs O(n log n) time and O(n) copy space.

````carousel

```python
import math


def max_jobs_slow(jobs):
    # the reference: try every subset (small inputs only)
    best = 0
    for mask in range(1 << len(jobs)):
        picked = sorted(j for i, j in enumerate(jobs) if mask >> i & 1)
        if all(a[1] <= b[0] for a, b in zip(picked, picked[1:])):
            best = max(best, len(picked))
    return best


def take(jobs, order):
    # walk the jobs in this order, accept each one that fits
    end, count = None, 0
    for start, finish in order:
        if end is None or start >= end:
            end = finish
            count += 1
    return count


def max_jobs(jobs):
    # sort by finish, keep the end of the last accepted job
    return take(jobs, sorted(jobs, key=lambda job: job[1]))


def earliest_start(jobs):
    # the tempting rule: sort by start
    return take(jobs, sorted(jobs))


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = bad_start = 0
for _ in range(300):
    jobs = []
    for _ in range(1 + rnd(8)):
        start = rnd(10)
        jobs.append([start, start + 1 + rnd(5)])
    best = max_jobs_slow(jobs)
    wrong += max_jobs(jobs) != best
    bad_start += earliest_start(jobs) != best
print("300 random lists: finish rule wrong on", wrong)
print("300 random lists: start rule wrong on", bad_start)
n = 100000
print(n, "requests:", round(n * math.log2(n)), "comparisons to sort")
```

```text
300 random lists: finish rule wrong on 0
300 random lists: start rule wrong on 31
100000 requests: 1660964 comparisons to sort
```

<!-- slide -->

```javascript
function maxJobsSlow(jobs) {
  // the reference: try every subset (small inputs only)
  let best = 0;
  for (let mask = 0; mask < (1 << jobs.length); mask++) {
    const picked = jobs.filter((_, i) => (mask >> i) & 1);
    picked.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let ok = true;
    for (let i = 0; i + 1 < picked.length; i++)
      if (picked[i][1] > picked[i + 1][0]) ok = false;
    if (ok) best = Math.max(best, picked.length);
  }
  return best;
}

function take(order) {
  // walk the jobs in this order, accept each one that fits
  let end = -Infinity, count = 0;
  for (const [start, finish] of order) {
    if (start >= end) {
      end = finish;
      count++;
    }
  }
  return count;
}

// sort by finish, keep the end of the last accepted job
const maxJobs = (jobs) => take([...jobs].sort((a, b) => a[1] - b[1]));
// the tempting rule: sort by start
const earliestStart = (jobs) =>
  take([...jobs].sort((a, b) => a[0] - b[0] || a[1] - b[1]));

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrong = 0, badStart = 0;
for (let t = 0; t < 300; t++) {
  const jobs = [];
  const count = 1 + rnd(8);
  for (let k = 0; k < count; k++) {
    const start = rnd(10);
    jobs.push([start, start + 1 + rnd(5)]);
  }
  const best = maxJobsSlow(jobs);
  if (maxJobs(jobs) !== best) wrong++;
  if (earliestStart(jobs) !== best) badStart++;
}
console.log("300 random lists: finish rule wrong on", wrong);
console.log("300 random lists: start rule wrong on", badStart);
const n = 100000;
console.log(n, "requests:", Math.round(n * Math.log2(n)),
  "comparisons to sort");
```

```text
300 random lists: finish rule wrong on 0
300 random lists: start rule wrong on 31
100000 requests: 1660964 comparisons to sort
```

````

[Solve Finish Maximum Jobs in the Practice Center](/practice/code/finish-maximum-jobs/)

## Satisfy both neighbors

### By hand

Four children have ratings 1, 3, 4, 2. Is giving the child rated 4 two candies enough?

<details><summary>Reveal the reasoning</summary>

No. The increasing run forces at least 1, 2 and 3. The last child can take one. The total is seven.

</details>

### Step 1: the slow way

Start everyone at one and repeatedly scan for an unhappy neighbour: a child with a higher rating than a neighbour but no more candy. Raise that child. Stop when a whole pass changes nothing. On a falling row a correction at the right can force changes all the way back, so it takes many passes.

````carousel

```python
def candy_slow(ratings):
    # start everyone at one, fix unhappy neighbours until nothing changes
    gifts = [1] * len(ratings)
    passes = looks = 0
    changed = True
    while changed:
        changed = False
        passes += 1
        for i in range(len(ratings)):
            for j in (i - 1, i + 1):
                if 0 <= j < len(ratings):
                    looks += 1
                    if ratings[i] > ratings[j] and gifts[i] <= gifts[j]:
                        gifts[i] = gifts[j] + 1
                        changed = True
    return sum(gifts), passes, looks


total, passes, looks = candy_slow([1, 3, 4, 2])
print(total, "candies after", passes, "passes and", looks, "looks")
for n in (10, 100, 1000):
    row = list(range(n, 0, -1))
    total, passes, looks = candy_slow(row)
    print("falling row of", n, ":", passes, "passes,", looks, "looks")
n = 100000
print(n, "children, falling row:", 2 * n * (n - 1), "looks")
```

```text
7 candies after 2 passes and 12 looks
falling row of 10 : 10 passes, 180 looks
falling row of 100 : 100 passes, 19800 looks
falling row of 1000 : 1000 passes, 1998000 looks
100000 children, falling row: 19999800000 looks
```

<!-- slide -->

```javascript
function candySlow(ratings) {
  // start everyone at one, fix unhappy neighbours until nothing changes
  const gifts = Array(ratings.length).fill(1);
  let passes = 0, looks = 0, changed = true;
  while (changed) {
    changed = false;
    passes++;
    for (let i = 0; i < ratings.length; i++) {
      for (const j of [i - 1, i + 1]) {
        if (j < 0 || j >= ratings.length) continue;
        looks++;
        if (ratings[i] > ratings[j] && gifts[i] <= gifts[j]) {
          gifts[i] = gifts[j] + 1;
          changed = true;
        }
      }
    }
  }
  return [gifts.reduce((a, b) => a + b, 0), passes, looks];
}

let [total, passes, looks] = candySlow([1, 3, 4, 2]);
console.log(total, "candies after", passes, "passes and", looks, "looks");
for (const n of [10, 100, 1000]) {
  const row = Array.from({ length: n }, (_, i) => n - i);
  [total, passes, looks] = candySlow(row);
  console.log("falling row of", n, ":", passes, "passes,", looks, "looks");
}
const n = 100000;
console.log(n, "children, falling row:", 2 * n * (n - 1), "looks");
```

```text
7 candies after 2 passes and 12 looks
falling row of 10 : 10 passes, 180 looks
falling row of 100 : 100 passes, 19800 looks
falling row of 1000 : 1000 passes, 1998000 looks
100000 children, falling row: 19999800000 looks
```

````

The passes grow with the row, and each pass looks at every neighbour pair: 100,000 children in a falling row would take 19,999,800,000 looks.

### Step 2: use the larger directional requirement

Walk left to right to enforce rises, then right to left to enforce falls. At a peak retain the larger requirement. Equal ratings create no required gap. The rightward rule only affects a child whose right neighbour is lower.

| Rating | Left bound | Right bound | Give |
| --- | --- | --- | --- |
| 1 | 1 | 1 | 1 |
| 3 | 2 | 1 | 2 |
| 4 | 3 | 2 | 3 |
| 2 | 1 | 1 | 1 |

The left pass gives the minimum consistent with the left neighbour. The reverse pass enforces the right bound while preserving any larger left bound. These bounds are individually necessary and jointly feasible. O(n) time and space.

````carousel

```python
def candy_slow(ratings):
    # the reference: fix unhappy neighbours until nothing changes
    gifts = [1] * len(ratings)
    changed = True
    while changed:
        changed = False
        for i in range(len(ratings)):
            for j in (i - 1, i + 1):
                if 0 <= j < len(ratings):
                    if ratings[i] > ratings[j] and gifts[i] <= gifts[j]:
                        gifts[i] = gifts[j] + 1
                        changed = True
    return sum(gifts)


def minimum_candy(ratings):
    gifts = [1] * len(ratings)
    # left to right: a rise needs one more than its left neighbour
    for i in range(1, len(ratings)):
        if ratings[i] > ratings[i - 1]:
            gifts[i] = gifts[i - 1] + 1
    # right to left: a fall needs one more than its right neighbour
    for i in range(len(ratings) - 2, -1, -1):
        if ratings[i] > ratings[i + 1]:
            gifts[i] = max(gifts[i], gifts[i + 1] + 1)
    return sum(gifts)


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(minimum_candy([1, 3, 4, 2]))
wrong = 0
for _ in range(300):
    ratings = [rnd(4) for _ in range(1 + rnd(8))]
    wrong += minimum_candy(ratings) != candy_slow(ratings)
print("300 random rows: wrong on", wrong)
row = list(range(1000, 0, -1))
print("falling row of 1000:", minimum_candy(row), "candies in 2 passes")
n = 100000
print(n, "children:", 2 * n, "steps")
```

```text
7
300 random rows: wrong on 0
falling row of 1000: 500500 candies in 2 passes
100000 children: 200000 steps
```

<!-- slide -->

```javascript
function candySlow(ratings) {
  // the reference: fix unhappy neighbours until nothing changes
  const gifts = Array(ratings.length).fill(1);
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < ratings.length; i++) {
      for (const j of [i - 1, i + 1]) {
        if (j < 0 || j >= ratings.length) continue;
        if (ratings[i] > ratings[j] && gifts[i] <= gifts[j]) {
          gifts[i] = gifts[j] + 1;
          changed = true;
        }
      }
    }
  }
  return gifts.reduce((a, b) => a + b, 0);
}

function minimumCandy(ratings) {
  const gifts = Array(ratings.length).fill(1);
  // left to right: a rise needs one more than its left neighbour
  for (let i = 1; i < ratings.length; i++)
    if (ratings[i] > ratings[i - 1]) gifts[i] = gifts[i - 1] + 1;
  // right to left: a fall needs one more than its right neighbour
  for (let i = ratings.length - 2; i >= 0; i--)
    if (ratings[i] > ratings[i + 1])
      gifts[i] = Math.max(gifts[i], gifts[i + 1] + 1);
  return gifts.reduce((a, b) => a + b, 0);
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(minimumCandy([1, 3, 4, 2]));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const ratings = [];
  const count = 1 + rnd(8);
  for (let k = 0; k < count; k++) ratings.push(rnd(4));
  if (minimumCandy(ratings) !== candySlow(ratings)) wrong++;
}
console.log("300 random rows: wrong on", wrong);
const row = Array.from({ length: 1000 }, (_, i) => 1000 - i);
console.log("falling row of 1000:", minimumCandy(row),
  "candies in 2 passes");
const n = 100000;
console.log(n, "children:", 2 * n, "steps");
```

```text
7
300 random rows: wrong on 0
falling row of 1000: 500500 candies in 2 passes
100000 children: 200000 steps
```

````

[Solve Distribute Candy in the Practice Center](/practice/code/distribute-candy/)

## Keep the most valuable purchases

### By hand

Two items expire at time 1 with profits 5 and 8. Another expires at 2 with profit 3. What should we buy?

<details><summary>Reveal the reasoning</summary>

Buy the item worth 8 in slot zero, then the item worth 3 in slot one. Buying both early items is impossible.

</details>

### Step 1: the slow way

Try every subset of the items. A subset can be scheduled when, with its deadlines sorted, the k-th earliest deadline is at least k. The best profit among the subsets that can be scheduled is the answer. Picking the largest profit for the first slot instead can waste an urgent opportunity if that profitable item could wait.

````carousel

```python
import math


def inventory_slow(items):
    # try every subset, keep the best one that can be scheduled
    best = tried = 0
    for mask in range(1 << len(items)):
        tried += 1
        picked = sorted(t for i, t in enumerate(items) if mask >> i & 1)
        # the k-th earliest deadline must be at least k
        if all(d >= k for k, (d, _) in enumerate(picked, 1)):
            best = max(best, sum(p for _, p in picked))
    return best, tried


best, tried = inventory_slow([[1, 5], [1, 8], [2, 3]])
print("best profit", best, "after", tried, "subsets")
for n in (10, 15, 20):
    print(n, "items:", 2 ** n, "subsets")
digits = int(100000 * math.log10(2)) + 1
print("100000 items:", digits, "digits of subsets")
```

```text
best profit 11 after 8 subsets
10 items: 1024 subsets
15 items: 32768 subsets
20 items: 1048576 subsets
100000 items: 30103 digits of subsets
```

<!-- slide -->

```javascript
function inventorySlow(items) {
  // try every subset, keep the best one that can be scheduled
  let best = 0, tried = 0;
  for (let mask = 0; mask < (1 << items.length); mask++) {
    tried++;
    const picked = items.filter((_, i) => (mask >> i) & 1);
    picked.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    // the k-th earliest deadline must be at least k
    let ok = true, sum = 0;
    picked.forEach(([d, p], i) => {
      if (d < i + 1) ok = false;
      sum += p;
    });
    if (ok) best = Math.max(best, sum);
  }
  return [best, tried];
}

const [best, tried] = inventorySlow([[1, 5], [1, 8], [2, 3]]);
console.log("best profit", best, "after", tried, "subsets");
for (const n of [10, 15, 20])
  console.log(n, "items:", 2 ** n, "subsets");
const digits = Math.floor(100000 * Math.log10(2)) + 1;
console.log("100000 items:", digits, "digits of subsets");
```

```text
best profit 11 after 8 subsets
10 items: 1024 subsets
15 items: 32768 subsets
20 items: 1048576 subsets
100000 items: 30103 digits of subsets
```

````

### Step 2: keep at most d purchases by deadline d

Process deadlines in order. Push the profit into a min-heap of tentative purchases. By deadline d at most d items fit. If the size exceeds d, remove the least valuable entry. These are provisional choices. An actual schedule orders the retained items by deadline.

| Deadline | Profit | Heap values after repair | Total |
| --- | --- | --- | --- |
| 1 | 5 | 5 | 5 |
| 1 | 8 | 8 | 8 |
| 2 | 3 | 3 and 8 | 11 |

In deadline order each new task can violate only the current capacity. Removing any one accepted task restores feasibility. Dropping the minimum loses the least profit, retaining the best feasible selection at every capacity. Reduce only the final sum. O(n log n) time and O(n) space.

````carousel

```python
import heapq


def inventory_slow(items):
    # the reference: try every subset (small inputs only)
    best = 0
    for mask in range(1 << len(items)):
        picked = sorted(t for i, t in enumerate(items) if mask >> i & 1)
        if all(d >= k for k, (d, _) in enumerate(picked, 1)):
            best = max(best, sum(p for _, p in picked))
    return best


def inventory(items):
    kept = []
    # deadlines in order; by deadline d at most d items fit
    for deadline, profit in sorted(items):
        heapq.heappush(kept, profit)
        if len(kept) > deadline:
            heapq.heappop(kept)
    return sum(kept) % 1_000_000_007


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(inventory([[1, 5], [1, 8], [2, 3]]))
wrong = 0
for _ in range(300):
    items = []
    for _ in range(1 + rnd(8)):
        items.append([1 + rnd(4), 1 + rnd(20)])
    wrong += inventory(items) != inventory_slow(items)
print("300 random lists: wrong on", wrong)
n = 100000
print(n, "items: at most", 2 * n, "pushes and pops")
```

```text
11
300 random lists: wrong on 0
100000 items: at most 200000 pushes and pops
```

<!-- slide -->

```javascript
function inventorySlow(items) {
  // the reference: try every subset (small inputs only)
  let best = 0;
  for (let mask = 0; mask < (1 << items.length); mask++) {
    const picked = items.filter((_, i) => (mask >> i) & 1);
    picked.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let ok = true, sum = 0;
    picked.forEach(([d, p], i) => {
      if (d < i + 1) ok = false;
      sum += p;
    });
    if (ok) best = Math.max(best, sum);
  }
  return best;
}

function inventory(items) {
  const heap = [];
  // deadlines in order; by deadline d at most d items fit
  for (const [deadline, profit] of [...items].sort((a, b) => a[0] - b[0])) {
    let i = heap.length;
    heap.push(profit);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (heap[parent] <= profit) break;
      heap[i] = heap[parent];
      i = parent;
    }
    heap[i] = profit;
    if (heap.length <= deadline) continue;
    // too many for this deadline: drop the smallest profit
    const last = heap.pop();
    if (!heap.length) continue;
    i = 0;
    while (2 * i + 1 < heap.length) {
      let j = 2 * i + 1;
      if (j + 1 < heap.length && heap[j + 1] < heap[j]) j++;
      if (heap[j] >= last) break;
      heap[i] = heap[j];
      i = j;
    }
    heap[i] = last;
  }
  return heap.reduce((a, b) => a + b, 0) % 1000000007;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(inventory([[1, 5], [1, 8], [2, 3]]));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const items = [];
  const count = 1 + rnd(8);
  for (let k = 0; k < count; k++) items.push([1 + rnd(4), 1 + rnd(20)]);
  if (inventory(items) !== inventorySlow(items)) wrong++;
}
console.log("300 random lists: wrong on", wrong);
const n = 100000;
console.log(n, "items: at most", 2 * n, "pushes and pops");
```

```text
11
300 random lists: wrong on 0
100000 items: at most 200000 pushes and pops
```

````

[Solve Flipkart's Challenge in Effective Inventory Management in the Practice Center](/practice/code/flipkart-s-challenge-in-effective-inventory-management/)

## Match positions on a line

### By hand

Mice start at 1 and 3. Holes are at 2 and 9. Which mouse should travel to 9?

<details><summary>Reveal the reasoning</summary>

Send 3 to 9. It takes six seconds while the other takes one. Crossing the two routes takes eight seconds.

</details>

### Step 1: the slow way

Try every assignment of mice to holes and keep the one whose slowest mouse finishes first. All mice run at once, so a plan costs its **largest** walk, not the sum.

````carousel

```python
import math
from itertools import permutations


def last_mouse_slow(mice, holes):
    # try every way to send the mice to the holes
    best, tried = None, 0
    for order in permutations(holes):
        tried += 1
        worst = max((abs(m - h) for m, h in zip(mice, order)), default=0)
        if best is None or worst < best:
            best = worst
    return best, tried


best, tried = last_mouse_slow([4, -4, 2], [4, 0, 5])
print("best", best, "after", tried, "assignments")
for n in (8, 10, 12):
    print(n, "mice:", math.factorial(n), "assignments")
digits = int(sum(math.log10(k) for k in range(1, 100001))) + 1
print("100000 mice:", digits, "digits of assignments")
```

```text
best 4 after 6 assignments
8 mice: 40320 assignments
10 mice: 3628800 assignments
12 mice: 479001600 assignments
100000 mice: 456574 digits of assignments
```

<!-- slide -->

```javascript
function lastMouseSlow(mice, holes) {
  // try every way to send the mice to the holes
  let best = Infinity, tried = 0;
  const used = Array(holes.length).fill(false);
  function place(i, worst) {
    if (i === mice.length) {
      tried++;
      best = Math.min(best, worst);
      return;
    }
    for (let j = 0; j < holes.length; j++) {
      if (used[j]) continue;
      used[j] = true;
      place(i + 1, Math.max(worst, Math.abs(mice[i] - holes[j])));
      used[j] = false;
    }
  }
  place(0, 0);
  return [best, tried];
}

const [best, tried] = lastMouseSlow([4, -4, 2], [4, 0, 5]);
console.log("best", best, "after", tried, "assignments");
for (const n of [8, 10, 12]) {
  let f = 1;
  for (let k = 2; k <= n; k++) f *= k;
  console.log(n, "mice:", f, "assignments");
}
let logs = 0;
for (let k = 1; k <= 100000; k++) logs += Math.log10(k);
console.log("100000 mice:", Math.floor(logs) + 1, "digits of assignments");
```

```text
best 4 after 6 assignments
8 mice: 40320 assignments
10 mice: 3628800 assignments
12 mice: 479001600 assignments
100000 mice: 456574 digits of assignments
```

````

For 12 mice there are 479,001,600 assignments, and for 100,000 mice the count has 456,574 digits.

### Step 2: sort both lists and pair by rank

Sort both lists. Pair the first mouse with the first hole and continue by rank. A crossing can always be removed without increasing the maximum. Minimizing each mouse's own walk in input order also fails: a close hole can matter much more to another mouse.

| Mouse | Assigned hole | Time |
| --- | --- | --- |
| −4 | 0 | 4 |
| 2 | 4 | 2 |
| 4 | 5 | 1 |

If x ≤ y and a ≤ b, both uncrossed distances are bounded by the larger of the two crossed distances. Repeated uncrossing yields the sorted assignment. O(n log n) time and O(n) copy space.

````carousel

```python
import math


def last_mouse_slow(mice, holes):
    # the reference: try every assignment (small inputs only)
    from itertools import permutations
    return min(max(abs(m - h) for m, h in zip(mice, order))
               for order in permutations(holes))


def last_mouse(mice, holes):
    # sorted mice meet sorted holes, rank by rank
    times = [abs(x - y) for x, y in zip(sorted(mice), sorted(holes))]
    return max(times, default=0)


def in_input_order(mice, holes):
    # the tempting rule: first mouse to first hole, and so on
    return max(abs(x - y) for x, y in zip(mice, holes))


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(last_mouse([4, -4, 2], [4, 0, 5]))
wrong = bad_order = 0
for _ in range(300):
    n = 1 + rnd(6)
    mice = [rnd(21) - 10 for _ in range(n)]
    holes = [rnd(21) - 10 for _ in range(n)]
    best = last_mouse_slow(mice, holes)
    wrong += last_mouse(mice, holes) != best
    bad_order += in_input_order(mice, holes) != best
print("300 random cases: sorted pairing wrong on", wrong)
print("300 random cases: input-order pairing wrong on", bad_order)
n = 100000
print(n, "mice:", round(2 * n * math.log2(n)), "comparisons to sort both")
```

```text
4
300 random cases: sorted pairing wrong on 0
300 random cases: input-order pairing wrong on 184
100000 mice: 3321928 comparisons to sort both
```

<!-- slide -->

```javascript
function lastMouseSlow(mice, holes) {
  // the reference: try every assignment (small inputs only)
  let best = Infinity;
  const used = Array(holes.length).fill(false);
  function place(i, worst) {
    if (i === mice.length) {
      best = Math.min(best, worst);
      return;
    }
    for (let j = 0; j < holes.length; j++) {
      if (used[j]) continue;
      used[j] = true;
      place(i + 1, Math.max(worst, Math.abs(mice[i] - holes[j])));
      used[j] = false;
    }
  }
  place(0, 0);
  return best;
}

function lastMouse(mice, holes) {
  // sorted mice meet sorted holes, rank by rank
  const a = [...mice].sort((p, q) => p - q);
  const b = [...holes].sort((p, q) => p - q);
  let time = 0;
  for (let i = 0; i < a.length; i++)
    time = Math.max(time, Math.abs(a[i] - b[i]));
  return time;
}

function inInputOrder(mice, holes) {
  // the tempting rule: first mouse to first hole, and so on
  let time = 0;
  for (let i = 0; i < mice.length; i++)
    time = Math.max(time, Math.abs(mice[i] - holes[i]));
  return time;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(lastMouse([4, -4, 2], [4, 0, 5]));
let wrong = 0, badOrder = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(6);
  const mice = [], holes = [];
  for (let k = 0; k < n; k++) mice.push(rnd(21) - 10);
  for (let k = 0; k < n; k++) holes.push(rnd(21) - 10);
  const best = lastMouseSlow(mice, holes);
  if (lastMouse(mice, holes) !== best) wrong++;
  if (inInputOrder(mice, holes) !== best) badOrder++;
}
console.log("300 random cases: sorted pairing wrong on", wrong);
console.log("300 random cases: input-order pairing wrong on", badOrder);
const n = 100000;
console.log(n, "mice:", Math.round(2 * n * Math.log2(n)),
  "comparisons to sort both");
```

```text
4
300 random cases: sorted pairing wrong on 0
300 random cases: input-order pairing wrong on 184
100000 mice: 3321928 comparisons to sort both
```

````

[Solve Assign Mice to Holes in the Practice Center](/practice/code/assign-mice-to-holes/)

## Gather people into a block

### By hand

For x..x.x the occupied indices are 0, 3 and 5. Where should a three-seat block begin?

<details><summary>Reveal the reasoning</summary>

At 2. Destinations 2, 3, 4 require two moves right, no move, and one move left. Total three.

</details>

### Step 1: the slow way

Try each possible block start and add every person's walking distance. People keep their order, so person i ends at start + i. The cheapest start is the answer.

````carousel

```python
def seat_moves_slow(row):
    # try every block start, add up every person's walk
    people = [i for i, ch in enumerate(row) if ch == "x"]
    best, work = None, 0
    for start in range(len(row) - len(people) + 1):
        total = 0
        for i, p in enumerate(people):
            total += abs(p - (start + i))
            work += 1
        if best is None or total < best:
            best = total
    return best, work


best, work = seat_moves_slow("x..x.x")
print("best", best, "after", work, "additions")
for m in (50, 500):
    row = "x." * m
    work = seat_moves_slow(row)[1]
    print("row of", 2 * m, "half full:", work, "additions")
n = 100000
print("row of", n, "half full:", (n // 2 + 1) * (n // 2), "additions")
```

```text
best 3 after 12 additions
row of 100 half full: 2550 additions
row of 1000 half full: 250500 additions
row of 100000 half full: 2500050000 additions
```

<!-- slide -->

```javascript
function seatMovesSlow(row) {
  // try every block start, add up every person's walk
  const people = [];
  for (let i = 0; i < row.length; i++) if (row[i] === "x") people.push(i);
  let best = Infinity, work = 0;
  for (let start = 0; start <= row.length - people.length; start++) {
    let total = 0;
    people.forEach((p, i) => {
      total += Math.abs(p - (start + i));
      work++;
    });
    best = Math.min(best, total);
  }
  return [best, work];
}

const [best, work] = seatMovesSlow("x..x.x");
console.log("best", best, "after", work, "additions");
for (const m of [50, 500]) {
  const row = "x.".repeat(m);
  console.log("row of", 2 * m, "half full:", seatMovesSlow(row)[1],
    "additions");
}
const n = 100000;
console.log("row of", n, "half full:", (n / 2 + 1) * (n / 2), "additions");
```

```text
best 3 after 12 additions
row of 100 half full: 2550 additions
row of 1000 half full: 250500 additions
row of 100000 half full: 2500050000 additions
```

````

For a half-full row this is quadratic work: 100,000 seats take 2,500,050,000 additions.

### Step 2: subtract the rank, then take the median

Preserve the order of people. Person i must end at start + i. Subtract i from the original position so everyone is now aiming for the same block start. The median of these adjusted positions minimizes the total distance.

![The middle person stays at 3. The other two move a total of three seats.](images/block.svg)

*The middle person stays at 3. The other two move a total of three seats.*

| Person i | Position | Adjusted | Destination | Moves |
| --- | --- | --- | --- | --- |
| 0 | 0 | 0 | 2 | 2 |
| 1 | 3 | 2 | 3 | 0 |
| 2 | 5 | 3 | 4 | 1 |

If the block starts at s, person i moves from p[i] to s+i. The cost is the sum of distances from p[i]−i to s. A median minimizes it. Move inward in order from the center to avoid collisions. O(n) time and space.

````carousel

```python
def seat_moves_slow(row):
    # the reference: try every block start
    people = [i for i, ch in enumerate(row) if ch == "x"]
    return min(sum(abs(p - (s + i)) for i, p in enumerate(people))
               for s in range(len(row) - len(people) + 1))


def seat_moves(row):
    positions = [i for i, ch in enumerate(row) if ch == "x"]
    if not positions:
        return 0
    # person i must end at start + i, so aim everyone at p - i
    offsets = [p - i for i, p in enumerate(positions)]
    # the median of the offsets is the best start
    start = offsets[len(offsets) // 2]
    return sum(abs(o - start) for o in offsets) % 10000003


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(seat_moves("x..x.x"))
wrong = 0
for _ in range(300):
    row = "".join("x" if rnd(3) == 0 else "." for _ in range(1 + rnd(12)))
    wrong += seat_moves(row) != seat_moves_slow(row)
print("300 random rows: wrong on", wrong)
n = 100000
print("row of", n, "- one pass to collect, one to add:", 2 * n, "steps")
```

```text
3
300 random rows: wrong on 0
row of 100000 - one pass to collect, one to add: 200000 steps
```

<!-- slide -->

```javascript
function seatMovesSlow(row) {
  // the reference: try every block start
  const people = [];
  for (let i = 0; i < row.length; i++) if (row[i] === "x") people.push(i);
  let best = Infinity;
  for (let s = 0; s <= row.length - people.length; s++) {
    let total = 0;
    people.forEach((p, i) => { total += Math.abs(p - (s + i)); });
    best = Math.min(best, total);
  }
  return best;
}

function seatMoves(row) {
  const offsets = [];
  // person i must end at start + i, so aim everyone at p - i
  for (let p = 0; p < row.length; p++)
    if (row[p] === "x") offsets.push(p - offsets.length);
  if (!offsets.length) return 0;
  // the median of the offsets is the best start
  const start = offsets[Math.floor(offsets.length / 2)];
  let sum = 0;
  for (const o of offsets) sum += Math.abs(o - start);
  return sum % 10000003;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(seatMoves("x..x.x"));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  let row = "";
  const len = 1 + rnd(12);
  for (let k = 0; k < len; k++) row += rnd(3) === 0 ? "x" : ".";
  if (seatMoves(row) !== seatMovesSlow(row)) wrong++;
}
console.log("300 random rows: wrong on", wrong);
const n = 100000;
console.log("row of", n, "- one pass to collect, one to add:", 2 * n,
  "steps");
```

```text
3
300 random rows: wrong on 0
row of 100000 - one pass to collect, one to add: 200000 steps
```

````

[Solve Seats in the Practice Center](/practice/code/seats/)

## Make change with powers of five

### By hand

Make 47 using 1, 5, 25 and higher powers of five. How many coins?

<details><summary>Reveal the reasoning</summary>

One 25, four 5s and two 1s give seven coins. Five 5s could be replaced by a single 25.

</details>

### Step 1: the slow way

Build a table of the best count for every amount up to the target: the best count for `a` is one more than the best count for `a − c` for some coin `c`.

````carousel

```python
def coin_count_slow(amount):
    # best[a] = fewest coins that make a, from 1, 5, 25, 125, ...
    coins, c = [], 1
    while c <= max(amount, 1):
        coins.append(c)
        c *= 5
    best = [0] + [amount + 1] * amount
    cells = 0
    for a in range(1, amount + 1):
        for c in coins:
            cells += 1
            if c <= a:
                best[a] = min(best[a], best[a - c] + 1)
    return best[amount], cells


count, cells = coin_count_slow(47)
print(count, "coins, after", cells, "table cells")
n, sizes, c = 10 ** 18, 0, 1
while c <= n:
    sizes += 1
    c *= 5
print("amount 10**18:", sizes, "coin sizes,", n * sizes, "table cells")
```

```text
7 coins, after 141 table cells
amount 10**18: 26 coin sizes, 26000000000000000000 table cells
```

<!-- slide -->

```javascript
function coinCountSlow(amount) {
  // best[a] = fewest coins that make a, from 1, 5, 25, 125, ...
  const coins = [];
  for (let c = 1; c <= Math.max(amount, 1); c *= 5) coins.push(c);
  const best = [0];
  for (let a = 1; a <= amount; a++) best.push(amount + 1);
  let cells = 0;
  for (let a = 1; a <= amount; a++) {
    for (const c of coins) {
      cells++;
      if (c <= a) best[a] = Math.min(best[a], best[a - c] + 1);
    }
  }
  return [best[amount], cells];
}

const [count, cells] = coinCountSlow(47);
console.log(count, "coins, after", cells, "table cells");
const n = 10n ** 18n;
let sizes = 0n, c = 1n;
while (c <= n) {
  sizes++;
  c *= 5n;
}
console.log("amount 10**18:", String(sizes), "coin sizes,",
  String(n * sizes), "table cells");
```

```text
7 coins, after 141 table cells
amount 10**18: 26 coin sizes, 26000000000000000000 table cells
```

````

The table works, but it cannot scale to a target of 10^18: that is 26 coin sizes and 26,000,000,000,000,000,000 cells.

### Step 2: carry groups of five equal coins

Divide by five repeatedly. Each remainder tells you how many coins of the current size remain after all carries. Add those digits.

| Amount | Quotient | Remainder | Coin size |
| --- | --- | --- | --- |
| 47 | 9 | 2 | 1 |
| 9 | 1 | 4 | 5 |
| 1 | 0 | 1 | 25 |

If a plan contains five equal coins a carry strictly improves it. The unique representation without such a carry is the base-five expansion. Sum the digits in O(log(amount+1)) time with constant auxiliary space.

For amounts above JavaScript's safe integer range, pass a BigInt or a decimal string to preserve every digit. The check below also shows why powers of five are special: the same largest-first idea fails on the coins 1, 3 and 4.

````carousel

```python
def coin_count_slow(amount):
    # the reference: a table of the best count for every amount
    coins, c = [], 1
    while c <= max(amount, 1):
        coins.append(c)
        c *= 5
    best = [0] + [amount + 1] * amount
    for a in range(1, amount + 1):
        for c in coins:
            if c <= a:
                best[a] = min(best[a], best[a - c] + 1)
    return best[amount]


def coin_count(amount):
    count = 0
    # each remainder is the number of coins of the current size
    while amount:
        amount, digit = divmod(amount, 5)
        count += digit
    return count


def largest_first(coins, amount):
    # take the largest coin that fits, again and again
    count = 0
    for c in sorted(coins, reverse=True):
        count += amount // c
        amount %= c
    return count


print(coin_count(47))
wrong = sum(coin_count(a) != coin_count_slow(a) for a in range(301))
print("amounts 0 to 300: wrong on", wrong)
print("1, 3, 4 and 6: largest first", largest_first([1, 3, 4], 6),
      "coins, best is 2 (3 + 3)")
n, steps = 10 ** 18, 0
while n:
    n //= 5
    steps += 1
print("amount 10**18:", coin_count(10 ** 18), "coins in", steps, "steps")
```

```text
7
amounts 0 to 300: wrong on 0
1, 3, 4 and 6: largest first 3 coins, best is 2 (3 + 3)
amount 10**18: 20 coins in 26 steps
```

<!-- slide -->

```javascript
function coinCountSlow(amount) {
  // the reference: a table of the best count for every amount
  const coins = [];
  for (let c = 1; c <= Math.max(amount, 1); c *= 5) coins.push(c);
  const best = [0];
  for (let a = 1; a <= amount; a++) best.push(amount + 1);
  for (let a = 1; a <= amount; a++)
    for (const c of coins)
      if (c <= a) best[a] = Math.min(best[a], best[a - c] + 1);
  return best[amount];
}

function coinCount(amount) {
  let n = BigInt(amount), count = 0;
  // each remainder is the number of coins of the current size
  while (n > 0n) {
    count += Number(n % 5n);
    n /= 5n;
  }
  return count;
}

function largestFirst(coins, amount) {
  // take the largest coin that fits, again and again
  let count = 0;
  for (const c of [...coins].sort((a, b) => b - a)) {
    count += Math.floor(amount / c);
    amount %= c;
  }
  return count;
}

console.log(coinCount(47));
let wrong = 0;
for (let a = 0; a <= 300; a++)
  if (coinCount(a) !== coinCountSlow(a)) wrong++;
console.log("amounts 0 to 300: wrong on", wrong);
console.log("1, 3, 4 and 6: largest first", largestFirst([1, 3, 4], 6),
  "coins, best is 2 (3 + 3)");
let n = 10n ** 18n, steps = 0;
const total = coinCount(n);
while (n > 0n) {
  n /= 5n;
  steps++;
}
console.log("amount 10**18:", total, "coins in", steps, "steps");
```

```text
7
amounts 0 to 300: wrong on 0
1, 3, 4 and 6: largest first 3 coins, best is 2 (3 + 3)
amount 10**18: 20 coins in 26 steps
```

````

[Solve Another Coin Problem in the Practice Center](/practice/code/another-coin-problem/)

## Price seats as they sell

### By hand

Two ships have 2 and 3 seats. Sell three tickets. Can revenue range from five to seven?

<details><summary>Reveal the reasoning</summary>

No. For the maximum sell 3, 2, 2. For the minimum sell 2, 1, 3, which totals six. The proposed lower bound of five is unattainable.

</details>

### Step 1: the slow way

Each ticket sells at the number of seats still free on its ship, so the price falls by one after every sale. Branch on every ship for every sale and keep the largest and smallest total.

````carousel

```python
from itertools import product


def tickets_brute(seats, buyers):
    # try every sequence of ships, one ship per sale
    best = worst = None
    for plan in product(range(len(seats)), repeat=buyers):
        left, total = list(seats), 0
        for s in plan:
            if left[s] == 0:
                break
            total += left[s]
            left[s] -= 1
        else:
            best = total if best is None else max(best, total)
            worst = total if worst is None else min(worst, total)
    return [best, worst]


print(tickets_brute([2, 3], 3))
for ships, buyers in ((3, 10), (5, 10), (10, 10)):
    print(ships, "ships,", buyers, "sales:", ships ** buyers, "sequences")
```

```text
[7, 6]
3 ships, 10 sales: 59049 sequences
5 ships, 10 sales: 9765625 sequences
10 ships, 10 sales: 10000000000 sequences
```

<!-- slide -->

```javascript
function ticketsBrute(seats, buyers) {
  // try every sequence of ships, one ship per sale
  const ships = seats.length;
  let best = null, worst = null;
  for (let code = 0; code < ships ** buyers; code++) {
    const left = [...seats];
    let total = 0, ok = true, rest = code;
    for (let k = 0; k < buyers; k++) {
      const s = rest % ships;
      rest = Math.floor(rest / ships);
      if (left[s] === 0) {
        ok = false;
        break;
      }
      total += left[s]--;
    }
    if (!ok) continue;
    best = best === null ? total : Math.max(best, total);
    worst = worst === null ? total : Math.min(worst, total);
  }
  return [best, worst];
}

console.log("[" + ticketsBrute([2, 3], 3).join(", ") + "]");
for (const [ships, buyers] of [[3, 10], [5, 10], [10, 10]])
  console.log(ships, "ships,", buyers, "sales:", ships ** buyers,
    "sequences");
```

```text
[7, 6]
3 ships, 10 sales: 59049 sequences
5 ships, 10 sales: 9765625 sequences
10 ships, 10 sales: 10000000000 sequences
```

````

With 10 ships and 10 sales that is already 10,000,000,000 sequences.

### Step 2: take the best price at every sale

Each ship offers a descending sequence of prices. For the maximum, take the largest current price. For the minimum, empty the smallest positive ship before starting another. Zero seats means no ticket. Run the two simulations independently.

| Sale | Max price | Max total | Min price | Min total |
| --- | --- | --- | --- | --- |
| 1 | 3 | 3 | 2 | 2 |
| 2 | 2 | 5 | 1 | 3 |
| 3 | 2 | 7 | 3 | 6 |

Each sale lowers that ship's next price. For maximum revenue the largest available head dominates every hidden price. For minimum revenue concentrating sales on the smallest ship unlocks still cheaper tickets. An exchange between two partly used ships favors exhausting the smaller one first. Scanning every ship for every sale is the first version below.

````carousel

```python
from itertools import product


def tickets_brute(seats, buyers):
    # the reference: try every sequence of ships
    best = worst = None
    for plan in product(range(len(seats)), repeat=buyers):
        left, total = list(seats), 0
        for s in plan:
            if left[s] == 0:
                break
            total += left[s]
            left[s] -= 1
        else:
            best = total if best is None else max(best, total)
            worst = total if worst is None else min(worst, total)
    return [best, worst]


def tickets_scan(seats, buyers):
    # one sale at a time, scanning every ship for the next price
    def sell(maximize):
        left, total, looks = list(seats), 0, 0
        for _ in range(buyers):
            pick = None
            for i, s in enumerate(left):
                looks += 1
                if s == 0:
                    continue
                if pick is None:
                    pick = i
                elif maximize and s > left[pick]:
                    pick = i
                elif not maximize and s < left[pick]:
                    pick = i
            total += left[pick]
            left[pick] -= 1
        return total, looks
    (hi, looks_hi), (lo, looks_lo) = sell(True), sell(False)
    return [hi, lo], looks_hi + looks_lo


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


found, looks = tickets_scan([2, 3], 3)
print(found, "after", looks, "looks")
wrong = 0
for _ in range(300):
    seats = [1 + rnd(4) for _ in range(1 + rnd(3))]
    buyers = 1 + rnd(min(sum(seats), 5))
    wrong += tickets_scan(seats, buyers)[0] != tickets_brute(seats, buyers)
print("300 random cases: wrong on", wrong)
n = 100000
print(n, "ships and", n, "sales:", 2 * n * n, "looks")
```

```text
[7, 6] after 12 looks
300 random cases: wrong on 0
100000 ships and 100000 sales: 20000000000 looks
```

<!-- slide -->

```javascript
function ticketsBrute(seats, buyers) {
  // the reference: try every sequence of ships
  const ships = seats.length;
  let best = null, worst = null;
  for (let code = 0; code < ships ** buyers; code++) {
    const left = [...seats];
    let total = 0, ok = true, rest = code;
    for (let k = 0; k < buyers; k++) {
      const s = rest % ships;
      rest = Math.floor(rest / ships);
      if (left[s] === 0) {
        ok = false;
        break;
      }
      total += left[s]--;
    }
    if (!ok) continue;
    best = best === null ? total : Math.max(best, total);
    worst = worst === null ? total : Math.min(worst, total);
  }
  return [best, worst];
}

function ticketsScan(seats, buyers) {
  // one sale at a time, scanning every ship for the next price
  function sell(maximize) {
    const left = [...seats];
    let total = 0, looks = 0;
    for (let k = 0; k < buyers; k++) {
      let pick = -1;
      for (let i = 0; i < left.length; i++) {
        looks++;
        if (left[i] === 0) continue;
        if (pick < 0) pick = i;
        else if (maximize && left[i] > left[pick]) pick = i;
        else if (!maximize && left[i] < left[pick]) pick = i;
      }
      total += left[pick]--;
    }
    return [total, looks];
  }
  const [hi, looksHi] = sell(true), [lo, looksLo] = sell(false);
  return [[hi, lo], looksHi + looksLo];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

const [found, looks] = ticketsScan([2, 3], 3);
console.log("[" + found.join(", ") + "]", "after", looks, "looks");
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const seats = [];
  const ships = 1 + rnd(3);
  for (let k = 0; k < ships; k++) seats.push(1 + rnd(4));
  const total = seats.reduce((a, b) => a + b, 0);
  const buyers = 1 + rnd(Math.min(total, 5));
  const a = ticketsScan(seats, buyers)[0], b = ticketsBrute(seats, buyers);
  if (a[0] !== b[0] || a[1] !== b[1]) wrong++;
}
console.log("300 random cases: wrong on", wrong);
const n = 100000;
console.log(n, "ships and", n, "sales:", 2 * n * n, "looks");
```

```text
[7, 6] after 12 looks
300 random cases: wrong on 0
100000 ships and 100000 sales: 20000000000 looks
```

````

### Step 3: let a heap hand back the next price

The scan looks at every ship for every sale. A heap of the current prices hands back the best one at once: pop it, add it to the total, and push the same ship's next price, one lower. O(n + buyers log(n+1)) time and O(n) storage.

````carousel

```python
import heapq


def tickets_scan(seats, buyers):
    # the reference: scan every ship for every sale
    def sell(maximize):
        left, total = list(seats), 0
        for _ in range(buyers):
            live = [s for s in left if s > 0]
            price = max(live) if maximize else min(live)
            left[left.index(price)] -= 1
            total += price
        return total
    return [sell(True), sell(False)]


def ticket_range(seats, buyers):
    def sell(sign):
        # sign -1: a max-heap of prices; sign 1: a min-heap
        heap = [sign * x for x in seats if x]
        heapq.heapify(heap)
        total = 0
        for _ in range(buyers):
            price = sign * heapq.heappop(heap)
            total += price
            # the ship's next ticket is one cheaper
            if price > 1:
                heapq.heappush(heap, sign * (price - 1))
        return total
    return [sell(-1), sell(1)]


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(ticket_range([2, 3], 3))
wrong = 0
for _ in range(300):
    seats = [rnd(30) for _ in range(1 + rnd(6))]
    seats[0] = max(seats[0], 1)
    buyers = 1 + rnd(max(sum(seats), 1))
    wrong += ticket_range(seats, buyers) != tickets_scan(seats, buyers)
print("300 random cases: wrong on", wrong)
n = 100000
print(n, "ships and", n, "sales:", 2 * n, "pops and pushes, plus", n,
      "to build")
```

```text
[7, 6]
300 random cases: wrong on 0
100000 ships and 100000 sales: 200000 pops and pushes, plus 100000 to build
```

<!-- slide -->

```javascript
function ticketsScan(seats, buyers) {
  // the reference: scan every ship for every sale
  function sell(maximize) {
    const left = [...seats];
    let total = 0;
    for (let k = 0; k < buyers; k++) {
      const live = left.filter((s) => s > 0);
      const price = maximize ? Math.max(...live) : Math.min(...live);
      left[left.indexOf(price)]--;
      total += price;
    }
    return total;
  }
  return [sell(true), sell(false)];
}

function ticketRange(seats, buyers) {
  function sell(maximize) {
    const heap = [];
    const better = (a, b) => (maximize ? a > b : a < b);
    function sink(i) {
      while (2 * i + 1 < heap.length) {
        let j = 2 * i + 1;
        if (j + 1 < heap.length && better(heap[j + 1], heap[j])) j++;
        if (!better(heap[j], heap[i])) break;
        [heap[i], heap[j]] = [heap[j], heap[i]];
        i = j;
      }
    }
    for (const s of seats) if (s > 0) heap.push(s);
    for (let i = (heap.length >> 1) - 1; i >= 0; i--) sink(i);
    let total = 0;
    for (let i = 0; i < buyers; i++) {
      total += heap[0];
      // the ship's next ticket is one cheaper; an empty ship leaves
      if (--heap[0] === 0) {
        const last = heap.pop();
        if (heap.length) heap[0] = last;
      }
      sink(0);
    }
    return total;
  }
  return [sell(true), sell(false)];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log("[" + ticketRange([2, 3], 3).join(", ") + "]");
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const seats = [];
  const ships = 1 + rnd(6);
  for (let k = 0; k < ships; k++) seats.push(rnd(30));
  seats[0] = Math.max(seats[0], 1);
  const total = seats.reduce((a, b) => a + b, 0);
  const buyers = 1 + rnd(Math.max(total, 1));
  const a = ticketRange(seats, buyers), b = ticketsScan(seats, buyers);
  if (a[0] !== b[0] || a[1] !== b[1]) wrong++;
}
console.log("300 random cases: wrong on", wrong);
const n = 100000;
console.log(n, "ships and", n, "sales:", 2 * n, "pops and pushes, plus", n,
  "to build");
```

```text
[7, 6]
300 random cases: wrong on 0
100000 ships and 100000 sales: 200000 pops and pushes, plus 100000 to build
```

````

[Solve The ship company in the Practice Center](/practice/code/the-ship-company/)

## Flip a fixed window

### By hand

Can you make 000 all ones using only windows of two?

<details><summary>Reveal the reasoning</summary>

Flip the first two to obtain 110. The final zero is stranded. Flipping the last pair would break the middle one. Return −1.

</details>

### Step 1: the slow way

Try every subset of window starts. For each subset flip those windows, and keep the smallest subset that leaves all ones. The answer is −1 when none does. The pair printed is the answer and the number of subsets tried.

````carousel

```python
import math


def flips_brute(bits, b):
    # try every subset of window starts, keep the smallest that works
    starts = max(len(bits) - b + 1, 0)
    best, tried = -1, 0
    for mask in range(1 << starts):
        tried += 1
        cur = [int(ch) for ch in bits]
        for s in range(starts):
            if mask >> s & 1:
                for k in range(s, s + b):
                    cur[k] ^= 1
        if all(cur):
            count = bin(mask).count("1")
            if best < 0 or count < best:
                best = count
    return best, tried


print(flips_brute("0110", 3))
print(flips_brute("000", 2))
print("20 bits, window 3:", 2 ** 18, "subsets")
digits = int(99998 * math.log10(2)) + 1
print("100000 bits, window 3:", digits, "digits of subsets")
```

```text
(2, 4)
(-1, 4)
20 bits, window 3: 262144 subsets
100000 bits, window 3: 30103 digits of subsets
```

<!-- slide -->

```javascript
function flipsBrute(bits, b) {
  // try every subset of window starts, keep the smallest that works
  const starts = Math.max(bits.length - b + 1, 0);
  let best = -1, tried = 0;
  for (let mask = 0; mask < (1 << starts); mask++) {
    tried++;
    const cur = [...bits].map(Number);
    let count = 0;
    for (let s = 0; s < starts; s++) {
      if (!((mask >> s) & 1)) continue;
      count++;
      for (let k = s; k < s + b; k++) cur[k] ^= 1;
    }
    if (cur.every((v) => v === 1) && (best < 0 || count < best))
      best = count;
  }
  return [best, tried];
}

console.log("(" + flipsBrute("0110", 3).join(", ") + ")");
console.log("(" + flipsBrute("000", 2).join(", ") + ")");
console.log("20 bits, window 3:", 2 ** 18, "subsets");
const digits = Math.floor(99998 * Math.log10(2)) + 1;
console.log("100000 bits, window 3:", digits, "digits of subsets");
```

```text
(2, 4)
(-1, 4)
20 bits, window 3: 262144 subsets
100000 bits, window 3: 30103 digits of subsets
```

````

For 20 bits and a window of 3 that is 262,144 subsets, and for 100,000 bits the count has 30,103 digits.

### Step 2: repair the leftmost zero

Sweep left to right. If the current bit is a zero, the only move that can fix it is the window that starts here, so flip that whole window. If the window would run past the end, the answer is −1. Flipping twice at the same start cancels, so each start is used at most once.

The pair printed is the answer and the number of bits written. Rewriting every bit of every window is correct, but it is slow when the window is wide.

````carousel

```python
def flips_brute(bits, b):
    # the reference: try every subset of window starts
    starts = max(len(bits) - b + 1, 0)
    best = -1
    for mask in range(1 << starts):
        cur = [int(ch) for ch in bits]
        for s in range(starts):
            if mask >> s & 1:
                for k in range(s, s + b):
                    cur[k] ^= 1
        if all(cur):
            count = bin(mask).count("1")
            if best < 0 or count < best:
                best = count
    return best


def flips_rewrite(bits, b):
    # the leftmost 0 can only be fixed by a window that starts on it
    cur = [int(ch) for ch in bits]
    moves = writes = 0
    for i in range(len(cur)):
        if cur[i] == 0:
            if i + b > len(cur):
                return -1, writes
            for k in range(i, i + b):
                cur[k] ^= 1
                writes += 1
            moves += 1
    return moves, writes


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(flips_rewrite("0110", 3))
wrong = 0
for _ in range(300):
    bits = "".join(str(rnd(2)) for _ in range(1 + rnd(8)))
    b = 1 + rnd(4)
    wrong += flips_rewrite(bits, b)[0] != flips_brute(bits, b)
print("300 random strings: wrong on", wrong)
for n in (100, 1000):
    b = n // 2
    # a string that needs a window at every start: flip them all
    made = [1] * n
    for s in range(n - b + 1):
        for k in range(s, s + b):
            made[k] ^= 1
    moves, writes = flips_rewrite("".join(map(str, made)), b)
    print(n, "bits, window", b, ":", moves, "flips,", writes, "writes")
```

```text
(2, 6)
300 random strings: wrong on 0
100 bits, window 50 : 51 flips, 2550 writes
1000 bits, window 500 : 501 flips, 250500 writes
```

<!-- slide -->

```javascript
function flipsBrute(bits, b) {
  // the reference: try every subset of window starts
  const starts = Math.max(bits.length - b + 1, 0);
  let best = -1;
  for (let mask = 0; mask < (1 << starts); mask++) {
    const cur = [...bits].map(Number);
    let count = 0;
    for (let s = 0; s < starts; s++) {
      if (!((mask >> s) & 1)) continue;
      count++;
      for (let k = s; k < s + b; k++) cur[k] ^= 1;
    }
    if (cur.every((v) => v === 1) && (best < 0 || count < best))
      best = count;
  }
  return best;
}

function flipsRewrite(bits, b) {
  // the leftmost 0 can only be fixed by a window that starts on it
  const cur = [...bits].map(Number);
  let moves = 0, writes = 0;
  for (let i = 0; i < cur.length; i++) {
    if (cur[i] !== 0) continue;
    if (i + b > cur.length) return [-1, writes];
    for (let k = i; k < i + b; k++) {
      cur[k] ^= 1;
      writes++;
    }
    moves++;
  }
  return [moves, writes];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log("(" + flipsRewrite("0110", 3).join(", ") + ")");
let wrong = 0;
for (let t = 0; t < 300; t++) {
  let bits = "";
  const len = 1 + rnd(8);
  for (let k = 0; k < len; k++) bits += rnd(2);
  const b = 1 + rnd(4);
  if (flipsRewrite(bits, b)[0] !== flipsBrute(bits, b)) wrong++;
}
console.log("300 random strings: wrong on", wrong);
for (const n of [100, 1000]) {
  const b = n / 2;
  // a string that needs a window at every start: flip them all
  const made = Array(n).fill(1);
  for (let s = 0; s <= n - b; s++)
    for (let k = s; k < s + b; k++) made[k] ^= 1;
  const [moves, writes] = flipsRewrite(made.join(""), b);
  console.log(n, "bits, window", b, ":", moves, "flips,", writes,
    "writes");
}
```

```text
(2, 6)
300 random strings: wrong on 0
100 bits, window 50 : 51 flips, 2550 writes
1000 bits, window 500 : 501 flips, 250500 writes
```

````

### Step 3: keep one running parity

Do not rewrite the window. Only the **parity** of the active flips at the current bit matters, and a flip stops covering exactly `b` places after it started. Keep the parity, and schedule a second toggle `b` positions later. Expire earlier flips before reading the current bit.

![The two middle bits flip twice. Each endpoint flips once.](images/windows.svg)

*The two middle bits flip twice. Each endpoint flips once.*

| Index in 0110 | Original | Active before choice | Move for width 3 |
| --- | --- | --- | --- |
| 0 | 0 | even | flip |
| 1 | 1 | odd | flip |
| 2 | 1 | even | none |
| 3 | 0 | odd | none |

No later start can repair the current bit. Flipping twice at the same start cancels, so the parity of each start is forced. Mark its expiration b places later. O(n) time and O(n) space.

````carousel

```python
def flips_rewrite(bits, b):
    # the reference: rewrite the whole window at the leftmost 0
    cur = [int(ch) for ch in bits]
    moves = 0
    for i in range(len(cur)):
        if cur[i] == 0:
            if i + b > len(cur):
                return -1
            for k in range(i, i + b):
                cur[k] ^= 1
            moves += 1
    return moves


def window_flips(bits, b):
    # ends[i] = 1 means a flip stops covering from index i on
    ends = [0] * (len(bits) + 1)
    parity = moves = 0
    for i, ch in enumerate(bits):
        # a flip that started b places ago stops here
        parity ^= ends[i]
        # a 0 shows as a bit equal to the parity: a flip must start here
        if int(ch) == parity:
            if i + b > len(bits):
                return -1
            moves += 1
            parity ^= 1
            ends[i + b] = 1
    return moves


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(window_flips("0110", 3))
wrong = 0
for _ in range(300):
    bits = "".join(str(rnd(2)) for _ in range(1 + rnd(30)))
    b = 1 + rnd(6)
    wrong += window_flips(bits, b) != flips_rewrite(bits, b)
print("300 random strings: wrong on", wrong)
n = 100000
print(n, "bits: one pass,", n, "steps and", n + 1, "table cells")
```

```text
2
300 random strings: wrong on 0
100000 bits: one pass, 100000 steps and 100001 table cells
```

<!-- slide -->

```javascript
function flipsRewrite(bits, b) {
  // the reference: rewrite the whole window at the leftmost 0
  const cur = [...bits].map(Number);
  let moves = 0;
  for (let i = 0; i < cur.length; i++) {
    if (cur[i] !== 0) continue;
    if (i + b > cur.length) return -1;
    for (let k = i; k < i + b; k++) cur[k] ^= 1;
    moves++;
  }
  return moves;
}

function windowFlips(bits, b) {
  // ends[i] = 1 means a flip stops covering from index i on
  const ends = Array(bits.length + 1).fill(0);
  let parity = 0, moves = 0;
  for (let i = 0; i < bits.length; i++) {
    // a flip that started b places ago stops here
    parity ^= ends[i];
    // a 0 shows as a bit equal to the parity: a flip must start here
    if (Number(bits[i]) === parity) {
      if (i + b > bits.length) return -1;
      parity ^= 1;
      ends[i + b] = 1;
      moves++;
    }
  }
  return moves;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(windowFlips("0110", 3));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  let bits = "";
  const len = 1 + rnd(30);
  for (let k = 0; k < len; k++) bits += rnd(2);
  const b = 1 + rnd(6);
  if (windowFlips(bits, b) !== flipsRewrite(bits, b)) wrong++;
}
console.log("300 random strings: wrong on", wrong);
const n = 100000;
console.log(n, "bits: one pass,", n, "steps and", n + 1, "table cells");
```

```text
2
300 random strings: wrong on 0
100000 bits: one pass, 100000 steps and 100001 table cells
```

````

[Solve Binary Strings in the Practice Center](/practice/code/binary-strings/)

## Tricks and traps

| Task | Technique | Watch for |
|---|---|---|
| Schedule the most jobs | Earliest finish | Choosing earliest start |
| Satisfy both neighbors | Two passes | Adding both bounds |
| Keep the most valuable purchases | Min-heap | Taking profit modulo too early |
| Match positions on a line | Sorted pairing | Adding travel times |
| Gather people into a block | Median of offsets | Taking the raw median as the start |
| Make change with powers of five | Base five | Assuming every coin system is greedy |
| Price seats as they sell | Price heaps | Selling from a full ship |
| Flip a fixed window | Forced parity | Expiring a flip one index late |

## Cheat sheet

| Task | Choice | Why it is safe | Cost |
|---|---|---|---|
| Schedule the most jobs | Earliest finish | Exchange the first job and keep the suffix | O(n log n) |
| Satisfy both neighbors | Two passes | Use the larger directional requirement | O(n) |
| Keep the most valuable purchases | Min-heap | Keep at most d purchases by deadline d | O(n log n) |
| Match positions on a line | Sorted pairing | Uncrossing never raises the longest walk | O(n log n) |
| Gather people into a block | Median of offsets | The median minimizes the sum of distances | O(n) |
| Make change with powers of five | Base five | Five equal coins always carry | O(log amount) |
| Price seats as they sell | Price heaps | Largest head dominates; empty the smallest ship | O(n + k log n) |
| Flip a fixed window | Forced parity | The leftmost zero has one repair | O(n) |

## Practice

**1.** Which pair can share one studio?

<details><summary>Check your answer</summary>

[1,3) and [3,5). The end is exclusive so a new job can begin at the boundary.

</details>

**2.** For ratings 3, 2, 1 what is the least total candy?

<details><summary>Check your answer</summary>

6. The last child needs one, the middle two and the first three.

</details>

**3.** Mice at 1 and 6 go to holes at 3 and 9. What is the minimum time?

<details><summary>Check your answer</summary>

3. The sorted routes take two and three seconds simultaneously.

</details>

**4.** What is the maximum revenue for two sales from ships with 2 and 4 seats?

<details><summary>Check your answer</summary>

7. Sell at four then three on the larger ship.

</details>

## Project · Audit a room calendar

Build a booking checker. Generate every subset of up to ten requests and reject any schedule whose sorted intervals overlap. Compare its best count with the greedy schedule. Now add a fee to every request and find the smallest input where the best count and best revenue disagree.

## Interview questions

> [!interview] Would choosing the shortest duration first work?
> No. Requests [0,4), [3,5) and [4,8) give a counterexample. The shortest overlaps both other requests, which fit together. The quantity that matters is how early the remaining day can begin.

> [!interview] Can equally rated children receive different counts?
> Yes. In 1, 2, 2 the allocation 1, 2, 1 is valid and minimal. The first 2 must beat its left neighbor. The other has no lower neighbor.

> [!interview] Why delay the modulus?
> A profit of 1,000,000,008 would look like one after reduction. A heap comparing reduced values could discard the most valuable choice. Use the true profits to decide and reduce only the returned total.

> [!interview] Does this argument work on a street map?
> The proof uses a line order and intervals of reachable holes. A road network with barriers can break those intervals. Build a graph of feasible assignments at a proposed time and test whether a complete matching exists.

> [!interview] Why can positions be paired in their original order?
> Two people swapping order cannot improve a sum of distances on a line. Uncross their assigned destinations and the cost stays the same or decreases. Keeping order also avoids moving through another person.

> [!interview] What if each coin size is a multiple of the previous one?
> With unlimited supply and a unit coin, carry the required number of smaller coins into each larger one. The ratios can differ. At each step the remainder determines the smallest possible count at that size.

> [!interview] Why does the largest-first proof differ from the smallest-first proof?
> Every hidden future price is below an exposed price, proving the maximum directly. For the minimum, cheap future prices are hidden. You must justify why unlocking them by draining a small ship is optimal.

> [!interview] Can you reduce the expiry array?
> Only the next b expirations matter. Use a circular buffer of length b and clear the current entry before recording a new start. A queue of active start positions is another option.

## Quiz

1. Which first activity leaves the most time for later jobs?
2. What does exchanging the first request prove?
3. What do equal adjacent ratings require?
4. Mice at 1 and 6 go to holes at 3 and 9. What is the minimum time?
5. How many powers-of-five coins make 31 optimally?
6. What happens to two flips starting at the same index?

<details><summary>Check your answers</summary>

1. Earliest finish. An earlier finish cannot block a job that followed a later finish.
2. Some optimum can start with our choice. Replacing the first job preserves every later compatible booking.
3. No comparison. Only a strictly higher rating imposes a constraint.
4. 3. The sorted routes take two and three seconds simultaneously.
5. 3. One each of 25, 5 and 1 is the fully carried representation.
6. They cancel. Every covered bit is inverted twice.

</details>

[Take the full 16-question quiz with explanations](/practice/quiz/greedy-algorithms/)

## Glossary

- **Greedy algorithm** — An algorithm that makes the best-looking choice now and never undoes it.
- **Exchange argument** — Replacing a choice in an optimal plan without making the result worse.
- **Lower bound** — A quantity that every feasible allocation must reach.
- **Deadline** — The exclusive upper limit on a unit job’s slot.
- **Bottleneck cost** — The largest individual distance in a matching.
- **Offset** — An occupied position minus its rank among occupied seats.
- **Carry** — Replacing five equal coins by one of the next denomination.
- **Marginal price** — What the next sale earns given earlier sales.
- **Parity** — Whether the number of active flips is odd or even.

## Practice problems for this lecture

| Problem | What to work out | Level | |
|---|---|---|---|
| Distribute Candy | Satisfy both neighbors | Medium | [Solve it now](/practice/code/distribute-candy/) |
| Finish Maximum Jobs | Schedule the most jobs | Easy | [Solve it now](/practice/code/finish-maximum-jobs/) |
| Flipkart's Challenge in Effective Inventory Management | Keep the most valuable purchases | Easy | [Solve it now](/practice/code/flipkart-s-challenge-in-effective-inventory-management/) |
| Assign Mice to Holes | Match positions on a line | Easy | [Solve it now](/practice/code/assign-mice-to-holes/) |
| Seats | Gather people into a block | Medium | [Solve it now](/practice/code/seats/) |
| Another Coin Problem | Make change with powers of five | Easy | [Solve it now](/practice/code/another-coin-problem/) |
| The ship company | Price seats as they sell | Easy | [Solve it now](/practice/code/the-ship-company/) |
| Binary Strings | Flip a fixed window | Easy | [Solve it now](/practice/code/binary-strings/) |

## Go deeper on the site

- [Lecture 70 on the problem map](/practice/problem-map/#lecture-70)
- [Advanced DSA 3](../README.md)
- [Sorting 1](../../04-advanced-dsa-1/12-sorting-1/README.md)
- [Heaps 2](../10-heaps-2/README.md)

## Further reading & sources

- [Princeton · Interval scheduling and greedy algorithms](https://www.cs.princeton.edu/~wayne/kleinberg-tardos/pdf/04GreedyAlgorithmsI.pdf#page=14): the earliest-finish-time-first proof by exchange (slides 12 to 14)
- [Princeton · Cashier's algorithm for arbitrary coin denominations](https://www.cs.princeton.edu/~wayne/kleinberg-tardos/pdf/04GreedyAlgorithmsI.pdf#page=6): largest-first fails for some coin sets, with the 140¢ = 70 + 70 example (slide 6 of the same deck)

## Next

Previous: [Heaps 2](../10-heaps-2/README.md) · Next: [Backtracking 1](../12-backtracking-1/README.md) · Track overview: [Track: Advanced DSA 3](../README.md)
