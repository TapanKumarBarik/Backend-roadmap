# Dynamic Programming 3

<!-- hero: arrays -->
**Track 07: Advanced DSA 4 · Lecture 75 of 182 · Day 78** · Prerequisites: [Dynamic Programming 1](../01-dynamic-programming-1/README.md) (lecture 73): a state and a table; [Dynamic Programming 2](../02-dynamic-programming-2/README.md) (lecture 74): a table filled in dependency order, and one rolling row

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/07-advanced-dsa-4/03-dynamic-programming-3.pdf) (8 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Name the available items and the capacity:** a cell is "the best value with the first i items and capacity c". Take-or-skip recursion makes **2,097,151 calls** for 20 items, and the table needs **1,000,000 cell updates** for 100 items and capacity 10,000.
> 2. **A descending loop spends a physical item once:** the same loop run upward is wrong on **191 of 300** random cases, because it reuses the item.
> 3. **An ascending loop can reuse a type:** with unlimited kits the van earns **12** instead of 9, in one changed loop direction.
> 4. **For combinations process denominations before amounts:** the coins 1 and 2 make 4 in **3** ways, and **5** if the loops are swapped. For 25 there are 121,393 sequences but only 13 multisets.
> 5. **An impossible exact fill needs a separate marker:** infinity. Solving every guest separately takes **595,807** cells for 2,000 guests, one shared table takes **602**. Every table was checked against the slow way: **0 wrong**.

## Roadmap

A delivery van holds six crates. A two-crate kit earns four credits and a three-crate kit earns five. With one of each the best load earns nine. With a warehouse full of copies the same van can earn twelve. Look for the single line that changes the answer.

After this lecture you will be able to:

- define a knapsack cell as the best value with the first i items and capacity c
- say which loop direction spends an item once and which lets a type repeat, and why
- count combinations instead of orders by putting the types in the outer loop
- fill a table for exact amounts with infinity as the marker for "impossible"
- recognise that the work grows with the numeric capacity, not with its number of digits

> [!key] Knapsack states describe an item prefix and a capacity. In a compressed table, the direction of the capacity loop determines whether taking an item can use it again.

## Pack each item at most once

### By hand

One kit weighs two and earns four. Capacity is four. Can the answer be eight?

<details><summary>Reveal the reasoning</summary>

Only if the supplier has another kit. With a single physical item the answer is four, even with room left over.

</details>

### Step 1: the slow way

Choose or skip each of n items. The resulting 2^n leaves include many suffixes with identical remaining capacity.

````carousel

```python
calls = 0


def knapsack_slow(weights, values, capacity, i=0):
    # every item is taken or skipped; the suffix repeats for equal capacity
    global calls
    calls += 1
    if i == len(weights):
        return 0
    best = knapsack_slow(weights, values, capacity, i + 1)
    if weights[i] <= capacity:
        take = values[i] + knapsack_slow(weights, values,
                                         capacity - weights[i], i + 1)
        best = max(best, take)
    return best


print(knapsack_slow([2, 3], [4, 5], 6), "after", calls, "calls")
for n in (10, 16, 20):
    calls = 0
    knapsack_slow([1] * n, [1] * n, n)
    print(n, "items:", calls, "calls")
```

```text
9 after 7 calls
10 items: 2047 calls
16 items: 131071 calls
20 items: 2097151 calls
```

<!-- slide -->

```javascript
let calls = 0;

function knapsackSlow(weights, values, capacity, i = 0) {
  // every item is taken or skipped; the suffix repeats for equal capacity
  calls++;
  if (i === weights.length) return 0;
  let best = knapsackSlow(weights, values, capacity, i + 1);
  if (weights[i] <= capacity) {
    const take = values[i] +
      knapsackSlow(weights, values, capacity - weights[i], i + 1);
    best = Math.max(best, take);
  }
  return best;
}

console.log(knapsackSlow([2, 3], [4, 5], 6), "after", calls, "calls");
for (const n of [10, 16, 20]) {
  calls = 0;
  knapsackSlow(Array(n).fill(1), Array(n).fill(1), n);
  console.log(n, "items:", calls, "calls");
}
```

```text
9 after 7 calls
10 items: 2047 calls
16 items: 131071 calls
20 items: 2097151 calls
```

````

The calls double with every item: 2,097,151 calls for 20 items, 2^20 leaves.

### Step 2: read the previous row

Let V(i,c) be the most value possible with the first i items and capacity c. Skipping reads V(i−1,c). Taking adds v to V(i−1,c−w) when the item fits. In one row visit capacities from high to low so the smaller slot still describes the previous item set.

![Capacity 0 1 2 3 4 5 6. One each 0 0 4 5 5 9 9.](images/zero-one-knapsack.svg)

*Both kits fit at capacity five. One more space adds no value.*

| Items available | 0 | 1 | 2 | 3 | 4 | 5 | 6 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| None | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Kit 2 worth 4 | 0 | 0 | 4 | 4 | 4 | 4 | 4 |
| Add 3 worth 5 | 0 | 0 | 4 | 5 | 5 | 9 | 9 |

Each of n items visits at most C capacity cells. This costs O(nC) time and O(C) storage. Doubling the numeric capacity doubles the potential work even if it adds only one binary digit.

Switch to unlimited stock. Follow the highlighted source at capacity four. Which row supplies it now?

<!-- play: dp-pack -->

### Run the example

````carousel

```python
def knapsack_slow(weights, values, capacity, i=0):
    # the reference: take or skip every item
    if i == len(weights):
        return 0
    best = knapsack_slow(weights, values, capacity, i + 1)
    if weights[i] <= capacity:
        best = max(best, values[i] + knapsack_slow(
            weights, values, capacity - weights[i], i + 1))
    return best


def knapsack(weights, values, capacity, down=True):
    best = [0] * (capacity + 1)
    for weight, value in zip(weights, values):
        # downward: a smaller slot still describes the previous items
        cells = range(capacity, weight - 1, -1) if down else \
            range(weight, capacity + 1)
        for c in cells:
            best[c] = max(best[c], best[c - weight] + value)
    return best[capacity]


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(knapsack([2, 3], [4, 5], 6))
wrong = upward = 0
for _ in range(300):
    n = 1 + rnd(7)
    w = [1 + rnd(6) for _ in range(n)]
    v = [rnd(10) for _ in range(n)]
    cap = rnd(16)
    answer = knapsack_slow(w, v, cap)
    wrong += knapsack(w, v, cap) != answer
    upward += knapsack(w, v, cap, down=False) != answer
print("300 random cases: wrong on", wrong)
print("the same loop upward (reuse) is wrong on", upward, "of them")
n, cap = 100, 10000
print(n, "items, capacity", cap, ":", n * cap, "cell updates")
```

```text
9
300 random cases: wrong on 0
the same loop upward (reuse) is wrong on 191 of them
100 items, capacity 10000 : 1000000 cell updates
```

<!-- slide -->

```javascript
function knapsackSlow(weights, values, capacity, i = 0) {
  // the reference: take or skip every item
  if (i === weights.length) return 0;
  let best = knapsackSlow(weights, values, capacity, i + 1);
  if (weights[i] <= capacity)
    best = Math.max(best, values[i] +
      knapsackSlow(weights, values, capacity - weights[i], i + 1));
  return best;
}

function knapsack(weights, values, capacity, down = true) {
  const best = Array(capacity + 1).fill(0);
  weights.forEach((w, i) => {
    if (down) {
      // downward: a smaller slot still describes the previous items
      for (let c = capacity; c >= w; c--)
        best[c] = Math.max(best[c], best[c - w] + values[i]);
    } else {
      for (let c = w; c <= capacity; c++)
        best[c] = Math.max(best[c], best[c - w] + values[i]);
    }
  });
  return best[capacity];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(knapsack([2, 3], [4, 5], 6));
let wrong = 0, upward = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(7);
  const w = [], v = [];
  for (let k = 0; k < n; k++) w.push(1 + rnd(6));
  for (let k = 0; k < n; k++) v.push(rnd(10));
  const cap = rnd(16);
  const answer = knapsackSlow(w, v, cap);
  if (knapsack(w, v, cap) !== answer) wrong++;
  if (knapsack(w, v, cap, false) !== answer) upward++;
}
console.log("300 random cases: wrong on", wrong);
console.log("the same loop upward (reuse) is wrong on", upward, "of them");
const n = 100, cap = 10000;
console.log(n, "items, capacity", cap, ":", n * cap, "cell updates");
```

```text
9
300 random cases: wrong on 0
the same loop upward (reuse) is wrong on 191 of them
100 items, capacity 10000 : 1000000 cell updates
```

````

[Solve 0/1 Knapsack in the Practice Center](/practice/code/zero-one-knapsack/)

## Allow repeated purchases

### By hand

With unlimited kits (2,4) and (3,5), how should you fill capacity six?

<details><summary>Reveal the reasoning</summary>

Three copies of the first kit earn twelve. Two copies of the second earn ten. A mixed pair earns nine and leaves one space.

</details>

### Step 1: the slow way

Enumerate a quantity for each type. Trying every possible quantity at every state adds work even when the best way to buy one fewer copy is already known.

````carousel

```python
calls = 0


def unbounded_slow(weights, values, capacity, i=0):
    # for each type, try every quantity that fits
    global calls
    calls += 1
    if i == len(weights):
        return 0
    best = 0
    for q in range(capacity // weights[i] + 1):
        rest = unbounded_slow(weights, values, capacity - q * weights[i],
                              i + 1)
        best = max(best, q * values[i] + rest)
    return best


print(unbounded_slow([2, 3], [4, 5], 6), "after", calls, "calls")
for cap in (30, 60, 90):
    calls = 0
    unbounded_slow([2, 3, 5, 7], [3, 4, 8, 11], cap)
    print("4 types, capacity", cap, ":", calls, "calls")
```

```text
12 after 12 calls
4 types, capacity 30 : 801 calls
4 types, capacity 60 : 6377 calls
4 types, capacity 90 : 24576 calls
```

<!-- slide -->

```javascript
let calls = 0;

function unboundedSlow(weights, values, capacity, i = 0) {
  // for each type, try every quantity that fits
  calls++;
  if (i === weights.length) return 0;
  let best = 0;
  for (let q = 0; q <= Math.floor(capacity / weights[i]); q++) {
    const rest = unboundedSlow(weights, values, capacity - q * weights[i],
      i + 1);
    best = Math.max(best, q * values[i] + rest);
  }
  return best;
}

console.log(unboundedSlow([2, 3], [4, 5], 6), "after", calls, "calls");
for (const cap of [30, 60, 90]) {
  calls = 0;
  unboundedSlow([2, 3, 5, 7], [3, 4, 8, 11], cap);
  console.log("4 types, capacity", cap, ":", calls, "calls");
}
```

```text
12 after 12 calls
4 types, capacity 30 : 801 calls
4 types, capacity 60 : 6377 calls
4 types, capacity 90 : 24576 calls
```

````

The calls grow quickly with the capacity: 24,576 for four types and capacity 90.

### Step 2: reuse the current row

Either exclude this type or take one copy and leave the same type available. The take branch now reads V(i,c−w). Scan capacities upward. Positive weights ensure this dependency has already been filled.

![Capacity 0 1 2 3 4 5 6. Reusable 0 0 4 5 8 9 12.](images/unbounded-knapsack.svg)

*Three copies of the two-unit kit now earn twelve.*

| Capacity | 0 | 1 | 2 | 3 | 4 | 5 | 6 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Only weight 2 | 0 | 0 | 4 | 4 | 8 | 8 | 12 |
| Both types | 0 | 0 | 4 | 5 | 8 | 9 | 12 |

At capacity c, skipping keeps the old answer. Taking a copy adds its value to the best answer at c−w including this type. Ascending capacities allow repeats. O(nC) time and O(C) space.

### Run the example

````carousel

```python
def unbounded_slow(weights, values, capacity, i=0):
    # the reference: every quantity of every type
    if i == len(weights):
        return 0
    return max(q * values[i] + unbounded_slow(
        weights, values, capacity - q * weights[i], i + 1)
        for q in range(capacity // weights[i] + 1))


def unbounded(weights, values, capacity):
    best = [0] * (capacity + 1)
    for w, v in zip(weights, values):
        # upward: best[c - w] already includes this type, so it can repeat
        for c in range(w, capacity + 1):
            best[c] = max(best[c], best[c - w] + v)
    return best[capacity]


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(unbounded([2, 3], [4, 5], 6))
wrong = 0
for _ in range(300):
    n = 1 + rnd(4)
    w = [1 + rnd(6) for _ in range(n)]
    v = [rnd(10) for _ in range(n)]
    cap = rnd(20)
    wrong += unbounded(w, v, cap) != unbounded_slow(w, v, cap)
print("300 random cases: wrong on", wrong)
n, cap = 100, 10000
print(n, "types, capacity", cap, ":", n * cap, "cell updates")
```

```text
12
300 random cases: wrong on 0
100 types, capacity 10000 : 1000000 cell updates
```

<!-- slide -->

```javascript
function unboundedSlow(weights, values, capacity, i = 0) {
  // the reference: every quantity of every type
  if (i === weights.length) return 0;
  let best = 0;
  for (let q = 0; q <= Math.floor(capacity / weights[i]); q++)
    best = Math.max(best, q * values[i] +
      unboundedSlow(weights, values, capacity - q * weights[i], i + 1));
  return best;
}

function unbounded(weights, values, capacity) {
  const dp = Array(capacity + 1).fill(0);
  weights.forEach((w, i) => {
    // upward: dp[c - w] already includes this type, so it can repeat
    for (let c = w; c <= capacity; c++)
      dp[c] = Math.max(dp[c], dp[c - w] + values[i]);
  });
  return dp[capacity];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(unbounded([2, 3], [4, 5], 6));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const n = 1 + rnd(4);
  const w = [], v = [];
  for (let k = 0; k < n; k++) w.push(1 + rnd(6));
  for (let k = 0; k < n; k++) v.push(rnd(10));
  const cap = rnd(20);
  if (unbounded(w, v, cap) !== unboundedSlow(w, v, cap)) wrong++;
}
console.log("300 random cases: wrong on", wrong);
const n = 100, cap = 10000;
console.log(n, "types, capacity", cap, ":", n * cap, "cell updates");
```

```text
12
300 random cases: wrong on 0
100 types, capacity 10000 : 1000000 cell updates
```

````

[Solve Unbounded Knapsack in the Practice Center](/practice/code/unbounded-knapsack/)

## Count combinations without counting orders

### By hand

For denominations 1 and 2, how many ways make four?

<details><summary>Reveal the reasoning</summary>

Three multisets. Four ones, two ones and a two, or two twos. If order matters the middle group alone gives three sequences, for five sequences overall.

</details>

### Step 1: the slow way

Generating all sequences and sorting each receipt after the fact creates duplicates. They come from making the final coin the outer decision for every amount.

````carousel

```python
def sequences(coins, amount):
    # every ordered sequence of coins that adds up, 1 + 2 and 2 + 1 apart
    out = []

    def go(path, left):
        if left == 0:
            out.append(tuple(path))
            return
        for c in coins:
            if c <= left:
                go(path + [c], left - c)

    go([], amount)
    return out


found = sequences([1, 2], 4)
print(len(found), "sequences,", len({tuple(sorted(s)) for s in found}),
      "different multisets")
for amount in (10, 20, 25):
    found = sequences([1, 2], amount)
    print("amount", amount, ":", len(found), "sequences for",
          len({tuple(sorted(s)) for s in found}), "multisets")
```

```text
5 sequences, 3 different multisets
amount 10 : 89 sequences for 6 multisets
amount 20 : 10946 sequences for 11 multisets
amount 25 : 121393 sequences for 13 multisets
```

<!-- slide -->

```javascript
function sequences(coins, amount) {
  // every ordered sequence of coins that adds up, 1 + 2 and 2 + 1 apart
  const out = [];
  function go(path, left) {
    if (left === 0) {
      out.push(path);
      return;
    }
    for (const c of coins) if (c <= left) go([...path, c], left - c);
  }
  go([], amount);
  return out;
}

const key = (s) => [...s].sort((a, b) => a - b).join(",");
let found = sequences([1, 2], 4);
console.log(found.length, "sequences,", new Set(found.map(key)).size,
  "different multisets");
for (const amount of [10, 20, 25]) {
  found = sequences([1, 2], amount);
  console.log("amount", amount, ":", found.length, "sequences for",
    new Set(found.map(key)).size, "multisets");
}
```

```text
5 sequences, 3 different multisets
amount 10 : 89 sequences for 6 multisets
amount 20 : 10946 sequences for 11 multisets
amount 25 : 121393 sequences for 13 multisets
```

````

Orders are counted separately: 121,393 sequences make 25 with the coins 1 and 2, though only 13 different multisets do.

### Step 2: count multisets

Initialize ways[0] to one. For each denomination, scan amounts upwards and add the count from one coin less. After type i every combination uses only the first i types. All copies of the new coin enter in that fixed order.

![Amount 0 1 2 3 4. Ways 1 1 2 2 3.](images/coin-sum-infinite.svg)

*With coins 1 and 2, adding a two extends every way to make two.*

| Allowed coins | 0 | 1 | 2 | 3 | 4 |
| --- | --- | --- | --- | --- | --- |
| None | 1 | 0 | 0 | 0 | 0 |
| 1 | 1 | 1 | 1 | 1 | 1 |
| 1 and 2 | 1 | 1 | 2 | 2 | 3 |

After processing a type, ways[s] counts multisets using only types seen so far. Taking a coin extends the same row at s−coin. The type order gives each multiset one representation. O(nA) time and O(A) space.

### Run the example

````carousel

```python
def multisets_slow(coins, amount):
    # the reference: every ordered sequence, counted by sorted contents
    seen = set()

    def go(path, left):
        if left == 0:
            seen.add(tuple(sorted(path)))
            return
        for c in coins:
            if c <= left:
                go(path + [c], left - c)

    go([], amount)
    return len(seen)


def coin_ways(coins, amount):
    ways = [1] + [0] * amount
    for c in coins:                 # coin types outside ...
        for s in range(c, amount + 1):      # ... amounts upward inside
            ways[s] = (ways[s] + ways[s - c]) % 1_000_007
    return ways[amount]


def orders_by_mistake(coins, amount):
    # amounts outside, coins inside: this counts every order
    ways = [1] + [0] * amount
    for s in range(1, amount + 1):
        for c in coins:
            if c <= s:
                ways[s] += ways[s - c]
    return ways[amount]


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(coin_ways([1, 2], 4), "ways;", orders_by_mistake([1, 2], 4),
      "if the loops are swapped")
wrong = 0
for _ in range(300):
    coins = sorted({1 + rnd(5) for _ in range(1 + rnd(3))})
    amount = rnd(16)
    wrong += coin_ways(coins, amount) != multisets_slow(coins, amount)
print("300 random coin sets: wrong on", wrong)
print("amount 100000 with 1, 2, 5, modulo 1,000,007:",
      coin_ways([1, 2, 5], 100000))
```

```text
3 ways; 5 if the loops are swapped
300 random coin sets: wrong on 0
amount 100000 with 1, 2, 5, modulo 1,000,007: 36501
```

<!-- slide -->

```javascript
function multisetsSlow(coins, amount) {
  // the reference: every ordered sequence, counted by sorted contents
  const seen = new Set();
  function go(path, left) {
    if (left === 0) {
      seen.add([...path].sort((a, b) => a - b).join(","));
      return;
    }
    for (const c of coins) if (c <= left) go([...path, c], left - c);
  }
  go([], amount);
  return seen.size;
}

function coinWays(coins, amount) {
  const ways = Array(amount + 1).fill(0);
  ways[0] = 1;
  for (const coin of coins)         // coin types outside ...
    for (let s = coin; s <= amount; s++)    // ... amounts upward inside
      ways[s] = (ways[s] + ways[s - coin]) % 1000007;
  return ways[amount];
}

function ordersByMistake(coins, amount) {
  // amounts outside, coins inside: this counts every order
  const ways = Array(amount + 1).fill(0);
  ways[0] = 1;
  for (let s = 1; s <= amount; s++)
    for (const c of coins) if (c <= s) ways[s] += ways[s - c];
  return ways[amount];
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(coinWays([1, 2], 4), "ways;", ordersByMistake([1, 2], 4),
  "if the loops are swapped");
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const set = new Set();
  const size = 1 + rnd(3);
  for (let k = 0; k < size; k++) set.add(1 + rnd(5));
  const coins = [...set].sort((a, b) => a - b);
  const amount = rnd(16);
  if (coinWays(coins, amount) !== multisetsSlow(coins, amount)) wrong++;
}
console.log("300 random coin sets: wrong on", wrong);
console.log("amount 100000 with 1, 2, 5, modulo 1,000,007:",
  coinWays([1, 2, 5], 100000));
```

```text
3 ways; 5 if the loops are swapped
300 random coin sets: wrong on 0
amount 100000 with 1, 2, 5, modulo 1,000,007: 36501
```

````

[Solve Coin Sum Infinite in the Practice Center](/practice/code/coin-sum-infinite/)

## Meet each exact appetite

### By hand

Two guests each want two units of food. One unsplittable dish supplies four. Can you serve both?

<details><summary>Reveal the reasoning</summary>

No. The combined requirement is four but neither guest can accept that dish. Each appetite must be met separately.

</details>

### Step 1: the slow way

Solving an independent unbounded problem for every guest repeats work when the menu is identical.

````carousel

```python
from math import inf


def party_slow(needs, fills, costs):
    # a fresh table for every guest
    total, cells = 0, 0
    for need in needs:
        dp = [0] + [inf] * need
        for f, c in zip(fills, costs):
            for t in range(f, need + 1):
                cells += 1
                dp[t] = min(dp[t], dp[t - f] + c)
        total += dp[need]
    return (-1 if total == inf else total), cells


print(party_slow([4, 5, 4], [2, 3], [3, 5]))
for guests in (10, 100, 2000):
    needs = [(i * 37) % 300 + 1 for i in range(guests)]
    cells = party_slow(needs, [2, 3], [3, 5])[1]
    print(guests, "guests, needs up to 300:", cells, "cells")
```

```text
(20, 17)
10 guests, needs up to 300: 2721 cells
100 guests, needs up to 300: 29601 cells
2000 guests, needs up to 300: 595807 cells
```

<!-- slide -->

```javascript
function partySlow(needs, fills, costs) {
  // a fresh table for every guest
  let total = 0, cells = 0;
  for (const need of needs) {
    const dp = Array(need + 1).fill(Infinity);
    dp[0] = 0;
    fills.forEach((f, i) => {
      for (let t = f; t <= need; t++) {
        cells++;
        dp[t] = Math.min(dp[t], dp[t - f] + costs[i]);
      }
    });
    total += dp[need];
  }
  return [total === Infinity ? -1 : total, cells];
}

console.log("(" + partySlow([4, 5, 4], [2, 3], [3, 5]).join(", ") + ")");
for (const guests of [10, 100, 2000]) {
  const needs = Array.from({ length: guests },
    (_, i) => ((i * 37) % 300) + 1);
  const cells = partySlow(needs, [2, 3], [3, 5])[1];
  console.log(guests, "guests, needs up to 300:", cells, "cells");
}
```

```text
(20, 17)
10 guests, needs up to 300: 2721 cells
100 guests, needs up to 300: 29601 cells
2000 guests, needs up to 300: 595807 cells
```

````

With 2,000 guests that is 595,807 cells, and every guest solves the same small problems again.

### Step 2: meet an exact need

Compute minimum cost for every exact fill up to the largest appetite. Only fill zero starts at cost zero. For each dish scan upwards and minimize. Add the table entries for the requested appetites, returning −1 if any is unreachable.

| Fill | 0 | 1 | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- | --- |
| Dish 2 costs 3 | 0 | ∞ | 3 | ∞ | 6 | ∞ |
| Add 3 costs 5 | 0 | ∞ | 3 | 5 | 6 | 8 |

A last dish of fill f extends an exact solution for t−f. Infinity protects impossible remainders. Sum separate answers because dishes cannot be shared. O(types × max need + guests) time and O(max need + 1) extra space.

### Run the example

````carousel

```python
from itertools import product
from math import inf


def party_slow(needs, fills, costs):
    # the reference: for each guest try every quantity of every dish
    total = 0
    for need in needs:
        best = inf
        for q in product(*[range(need // f + 1) for f in fills]):
            if sum(a * f for a, f in zip(q, fills)) == need:
                best = min(best, sum(a * c for a, c in zip(q, costs)))
        total += best
    return -1 if total == inf else total


def party_cost(needs, fills, costs):
    dp = [0] + [inf] * max(needs, default=0)
    for f, c in zip(fills, costs):
        for t in range(f, len(dp)):
            dp[t] = min(dp[t], dp[t - f] + c)   # one shared table
    answer = sum(dp[t] for t in needs)
    return -1 if answer == inf else answer


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(party_cost([4, 5, 4], [2, 3], [3, 5]))
wrong = 0
for _ in range(300):
    fills = [2 + rnd(4) for _ in range(1 + rnd(3))]
    costs = [1 + rnd(9) for _ in fills]
    needs = [rnd(13) for _ in range(rnd(4))]
    wrong += party_cost(needs, fills, costs) != party_slow(needs, fills,
                                                           costs)
print("300 random parties: wrong on", wrong)
print("2000 guests, needs up to 300:", 301 * 2, "cells in one shared table")
```

```text
20
300 random parties: wrong on 0
2000 guests, needs up to 300: 602 cells in one shared table
```

<!-- slide -->

```javascript
function partySlow(needs, fills, costs) {
  // the reference: for each guest try every quantity of every dish
  let total = 0;
  for (const need of needs) {
    let best = Infinity;
    function go(i, left, cost) {
      if (i === fills.length) {
        if (left === 0) best = Math.min(best, cost);
        return;
      }
      for (let q = 0; q * fills[i] <= need; q++)
        go(i + 1, left - q * fills[i], cost + q * costs[i]);
    }
    go(0, need, 0);
    total += best;
  }
  return total === Infinity ? -1 : total;
}

function partyCost(needs, fills, costs) {
  const dp = Array(1 + Math.max(0, ...needs)).fill(Infinity);
  dp[0] = 0;
  fills.forEach((f, i) => {
    for (let s = f; s < dp.length; s++)
      dp[s] = Math.min(dp[s], dp[s - f] + costs[i]);   // one shared table
  });
  const total = needs.reduce((acc, t) => acc + dp[t], 0);
  return total === Infinity ? -1 : total;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(partyCost([4, 5, 4], [2, 3], [3, 5]));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const fills = [], costs = [], needs = [];
  const kinds = 1 + rnd(3);
  for (let k = 0; k < kinds; k++) fills.push(2 + rnd(4));
  for (let k = 0; k < kinds; k++) costs.push(1 + rnd(9));
  const guests = rnd(4);
  for (let k = 0; k < guests; k++) needs.push(rnd(13));
  if (partyCost(needs, fills, costs) !== partySlow(needs, fills, costs))
    wrong++;
}
console.log("300 random parties: wrong on", wrong);
console.log("2000 guests, needs up to 300:", 301 * 2,
  "cells in one shared table");
```

```text
20
300 random parties: wrong on 0
2000 guests, needs up to 300: 602 cells in one shared table
```

````

[Solve Tushar's Birthday Party in the Practice Center](/practice/code/tushar-s-birthday-party/)

## Tricks and traps

| Task | Technique | Watch for |
|---|---|---|
| Pack each item at most once | Read the previous row | Spending one kit twice |
| Allow repeated purchases | Reuse the current row | Keeping a descending sweep |
| Count combinations without counting orders | Count multisets | Counting every order |
| Meet each exact appetite | Meet an exact need | Pooling separate appetites |

## Cheat sheet

| Task | Loop | Why | Cost |
|---|---|---|---|
| Pack each item at most once | items outside, capacity downward | a smaller slot still describes the previous items | O(nC) |
| Allow repeated purchases | items outside, capacity upward | a smaller slot already includes this type | O(nC) |
| Count combinations | types outside, amounts upward | each multiset has one fixed type order | O(nA) |
| Meet each exact appetite | dishes outside, fills upward, infinity as marker | only fill zero is reachable at first | O(types × max need) |

## Practice

**1.** One item weighs 2 and earns 4. Capacity 4, single use. Best value?

<details><summary>Check your answer</summary>

4. There is only one physical copy.

</details>

**2.** A zero-weight reusable item has positive value. What happens?

<details><summary>Check your answer</summary>

Unbounded value. Every additional copy improves the score for free.

</details>

**3.** What is a packet of four candies worth at three sweetness units each?

<details><summary>Check your answer</summary>

12. The value includes every candy in the packet.

</details>

**4.** What seeds a coin combination table at amount zero?

<details><summary>Check your answer</summary>

One empty choice. The first coin extends the empty multiset.

</details>

## Project · Verify a cargo receipt

Build two versions of a cargo planner. Run them on the same item list under single-copy and unlimited inventory. Print a receipt and verify the counts, weight and value. Include a case where unused capacity is optimal and a separate case where an exact fill is impossible.

## Interview questions

> [!interview] Why does value per unit fail here?
> Capacity four and items (3,5), (2,3), (2,3) expose the problem. The first ratio is higher but leaves a useless unit. Two smaller items earn six. Indivisible choices prevent the usual fractional exchange.

> [!interview] Do we need to fill every space?
> No. The zero initialization permits unused capacity. For an exact weight target initialize all positive weights to unreachable and allow transitions only from reachable states.

> [!interview] Why reduce after adding instead of before comparing?
> This is a counting problem. Modular addition preserves the final residue, so intermediate reduction is safe. In a maximum-value problem, reducing the scores could reverse their ordering.

> [!interview] What if someone is content with at least their target?
> Overshooting becomes legal. Clamp fill to the target or consider larger totals before selecting the cheapest. The exact-fill answer can then be too expensive or incorrectly impossible.

## Quiz

1. What does a standard at-most knapsack cell store?
2. Which way should a single-use capacity loop move?
3. Capacity 4 with items (3,5),(2,3),(2,3). Best single-use value?
4. Can one unsplittable four-unit dish feed two guests needing two each?
5. Which loop belongs outside when counting coin combinations?
6. If integer weights and capacity all double, what happens to a dense capacity row?

<details><summary>Check your answers</summary>

1. Best value within capacity. Feasible loads can leave capacity unused.
2. Down. Smaller slots must still belong to the previous item set.
3. 6. Both lighter items fit together.
4. No. Each guest must independently receive exactly two.
5. Denominations. Each combination then has a fixed type order.
6. About twice as many cells. The numeric capacity sets the row length.

</details>

[Take the full 16-question quiz with explanations](/practice/quiz/dynamic-programming-3/)

## Glossary

- **Knapsack** — Choosing items with weights and values under a weight limit.
- **Capacity** — An upper bound on the weight a solution may use.
- **Unbounded choice** — A type may be selected any number of times while it fits.
- **Loop order** — The sequence in which types and amounts become available.
- **Unreachable state** — A target for which no legal combination has been found.

## Practice problems for this lecture

The examples above link directly to packing problems. This day’s assigned set also introduces pairs of string prefixes. Use [Dynamic Programming 4](../04-dynamic-programming-4/README.md) for the string walkthroughs.

| Problem | What to work out | Level | |
|---|---|---|---|
| Longest Common Subsequence | Match or drop | Easy | [Solve it now](/practice/code/longest-common-subsequence/) |
| Edit Distance | Price the last action | Medium | [Solve it now](/practice/code/edit-distance/) |
| Regular Expression Match | Consume or skip a star | Hard | [Solve it now](/practice/code/regular-expression-match/) |
| Distinct Subsequences | Count index selections | Medium | [Solve it now](/practice/code/count-target-subsequences/) |
| Repeating Subsequence | Compare unequal positions | Medium | [Solve it now](/practice/code/repeating-subsequence/) |

## Go deeper on the site

- [Lecture 75 on the problem map](/practice/problem-map/#lecture-75)
- [Advanced DSA 4](../README.md)
- [Dynamic Programming 2](../02-dynamic-programming-2/README.md)

## Further reading & sources

- [CP-Algorithms · Knapsack problem](https://cp-algorithms.com/dynamic_programming/knapsack.html): the 0-1 knapsack and the complete (unbounded) knapsack, each with an implementation
- [Wikipedia · Knapsack problem](https://en.wikipedia.org/wiki/Knapsack_problem): the 0/1 and unbounded versions, and the dynamic programming running time in the numeric capacity

## Next

Previous: [Dynamic Programming 2](../02-dynamic-programming-2/README.md) · Next: [Dynamic Programming 4](../04-dynamic-programming-4/README.md) · Track overview: [Track: Advanced DSA 4](../README.md)
