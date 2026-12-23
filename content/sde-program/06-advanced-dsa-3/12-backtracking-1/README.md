# Backtracking 1

<!-- hero: recursion -->
**Track 06: Advanced DSA 3 · Lecture 71 of 182 · Day 74** · Prerequisites: [Recursion 3](../../03-problem-solving-foundations-2/08-recursion-3/README.md) (lecture 24): a call, its children and the recursion tree; [Subsets](../../03-problem-solving-foundations-2/09-subsets/README.md) (lecture 25): take or leave each item

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/06-advanced-dsa-3/12-backtracking-1.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Write down what one call represents:** the choices made so far, and where the next choice may start. For 10 items that gives **1,024 baskets**, each written once, where writing every order first and dropping repeats writes **9,864,101 orders**.
> 2. **Choose from later positions when order does not matter, and from every unused position when it does:** 8 stops give **40,320 routes**. Writing every string of 8 stops and filtering would write **16,777,216**.
> 3. **Keep the same index when a price may repeat, move on when stock is physical, and skip an equal sibling:** target 32 from the prices 2, 3 and 5 is **23 bundles**, against **32,222 orders** written by the ordered search. Twenty equal items give **1 receipt**, not **1,048,576** subsets of positions.
> 4. **Test each new choice the moment it is made:** for the numbers 1 to 15 the squareful search makes **344 calls**, where building every order means **1,307,674,368,000**. A budget count over 20 numbers makes **107,971 calls**, against **1,048,576** lists.
> 5. **Copy a finished answer before you undo a choice.** Every search here was checked against the slow way on **300 random inputs: 0 wrong**.

## Roadmap

A shop offers a mug, a notebook and a pen. Choosing a mug and a pen gives the same bundle whichever one goes into the basket first. Printing their names on a gift card is different. The order matters. That small change alters which choices the next recursive call may make.

**Backtracking** builds an answer one choice at a time. Each time it makes a choice it explores what follows, and then **takes the choice back** so the next choice starts from the same state. This lecture teaches seven problems, each the same way as the last lectures: **by hand**, then **the slow way** with its cost counted, then **one change at a time**, each version checked against the one before.

After this lecture you will be able to:

- write the choose, explore, undo template, and say what one call represents
- list every subset, and every ordering, and say why the first moves forward only and the second may use any unused position
- let a price repeat by keeping the same index, and respect physical stock by moving on and skipping equal siblings
- count selections within a budget by taking or skipping each position, and stop as soon as the budget is overspent
- test only the newest adjacent pair while building a squareful ordering, and expand a keypad one digit per level
- copy a finished path before undoing a choice, and say what breaks when you do not

> [!key] Backtracking tries one choice, explores what follows and restores the state before the next choice. Define whether order matters, whether a position can be reused and exactly when a partial answer becomes a result. Prune a branch only when a test proves that **no** continuation can qualify. Copy a finished path before undoing choices. Check an empty input, one item, equal values, and the search against a slow brute force on random small inputs.

![Each branch decides whether one more item joins the basket.](images/bundles.svg)

*At each fork, skip on the left or take on the right. The mug costs 2 and the pen costs 3.*

## The backtracking template

A call owns the current path. If the path already qualifies, copy it into the result. Otherwise, or if a longer path can also qualify, examine the legal next choices. For each one, **choose, explore, undo**. The next sibling must see the path exactly as it was before that choice.

## Enumerate the baskets

### By hand

A mug costs 2 and a pen costs 3. If buying nothing is allowed, how many baskets exist?

<details><summary>Reveal the reasoning</summary>

Four. They are [], [2], [3] and [2,3]. Buying the pen before the mug does not create another basket.

</details>

### Step 1: the slow way

Write every possible **order** of every size, and put each one into a set after sorting it, so that repeats disappear. It works, but for n distinct items the full basket alone is written n! times.

````carousel

```python
from itertools import permutations
from math import perm


def baskets_by_orders(items):
    # write every ordered pick of every size, then drop the repeats
    seen, written = set(), 0
    for size in range(len(items) + 1):
        for order in permutations(items, size):
            written += 1
            seen.add(",".join(map(str, sorted(order))))
    return seen, written


seen, written = baskets_by_orders([2, 3])
print(len(seen), "baskets from", written, "orders written")
for n in (3, 8, 10):
    orders = sum(perm(n, size) for size in range(n + 1))
    print(n, "items:", orders, "orders written for", 2 ** n, "baskets")
```

```text
4 baskets from 5 orders written
3 items: 16 orders written for 8 baskets
8 items: 109601 orders written for 256 baskets
10 items: 9864101 orders written for 1024 baskets
```

<!-- slide -->

```javascript
function basketsByOrders(items) {
  // write every ordered pick of every size, then drop the repeats
  const seen = new Set();
  const used = Array(items.length).fill(false);
  const order = [];
  let written = 0;
  function pick() {
    written++;
    seen.add([...order].sort((a, b) => a - b).join(","));
    for (let i = 0; i < items.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      order.push(items[i]);
      pick();
      order.pop();
      used[i] = false;
    }
  }
  pick();
  return [seen, written];
}

const [seen, written] = basketsByOrders([2, 3]);
console.log(seen.size, "baskets from", written, "orders written");
for (const n of [3, 8, 10]) {
  // the number of ordered picks of size k from n is n!/(n-k)!
  let orders = 0, term = 1;
  for (let k = 0; k <= n; k++) {
    orders += term;
    term *= n - k;
  }
  console.log(n, "items:", orders, "orders written for", 2 ** n, "baskets");
}
```

```text
4 baskets from 5 orders written
3 items: 16 orders written for 8 baskets
8 items: 109601 orders written for 256 baskets
10 items: 9864101 orders written for 1024 baskets
```

````

For 10 items that is 9,864,101 orders written for 1,024 baskets.

### Step 2: emit on entry and advance past the chosen position

At the top of each call save a copy of the current basket. Loop from the first unused index. Take one item, recurse starting just after it, then pop it. This visits the same subsets as a tree of take-or-skip decisions, with no need to remember rejected items.

| Current path | Next index | Saved copy | Return to |
| --- | --- | --- | --- |
| empty | 0 | [] | finish |
| 2 | 1 | [2] | empty |
| 2 then 3 | 2 | [2,3] | 2 |
| 3 | 2 | [3] | empty |

There are 2^n subsets. Copying them takes O(n·2^n) time, with O(n) working space beyond the answers.

Choose two items and follow the take-or-skip version. Compare the final baskets with the increasing-index version below.

<!-- play: subset-choices -->

The check runs the slow way on 300 random lists of distinct numbers and compares the baskets.

````carousel

```python
from itertools import permutations


def baskets_by_orders(items):
    # the reference: every ordered pick of every size, repeats dropped
    seen = set()
    for size in range(len(items) + 1):
        for order in permutations(items, size):
            seen.add(",".join(map(str, sorted(order))))
    return seen


def subsets(nums):
    result = []
    chosen = []

    def build(start):
        # whatever is chosen so far is a subset: store a copy
        result.append(chosen[:])
        for i in range(start, len(nums)):
            chosen.append(nums[i])      # choose
            build(i + 1)                # explore the subsets that extend it
            chosen.pop()                # un-choose, so the next is clean

    build(0)
    return result


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


wrong = 0
for _ in range(300):
    items = []
    size = rnd(7)
    while len(items) < size:
        v = rnd(10)
        if v not in items:
            items.append(v)
    found = subsets(items)
    keys = {",".join(map(str, sorted(s))) for s in found}
    wrong += keys != baskets_by_orders(items) or len(keys) != len(found)
print("300 random lists: wrong on", wrong)
ten = len(subsets(list(range(10))))
print("10 items:", ten, "baskets, each written once")
print("20 items:", 2 ** 20, "baskets to write")
```

```text
300 random lists: wrong on 0
10 items: 1024 baskets, each written once
20 items: 1048576 baskets to write
```

<!-- slide -->

```javascript
function basketsByOrders(items) {
  // the reference: every ordered pick of every size, repeats dropped
  const seen = new Set();
  const used = Array(items.length).fill(false);
  const order = [];
  function pick() {
    seen.add([...order].sort((a, b) => a - b).join(","));
    for (let i = 0; i < items.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      order.push(items[i]);
      pick();
      order.pop();
      used[i] = false;
    }
  }
  pick();
  return seen;
}

function subsets(nums) {
  const out = [], path = [];
  function visit(start) {
    // whatever is chosen so far is a subset: store a copy
    out.push([...path]);
    for (let i = start; i < nums.length; i++) {
      path.push(nums[i]);               // choose
      visit(i + 1);                     // explore its extensions
      path.pop();                       // un-choose, so the next is clean
    }
  }
  visit(0);
  return out;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

let wrong = 0;
for (let t = 0; t < 300; t++) {
  const items = [];
  const size = rnd(7);
  while (items.length < size) {
    const v = rnd(10);
    if (!items.includes(v)) items.push(v);
  }
  const found = subsets(items);
  const key = (s) => [...s].sort((a, b) => a - b).join(",");
  const keys = new Set(found.map(key));
  const slow = basketsByOrders(items);
  let same = keys.size === slow.size && keys.size === found.length;
  for (const k of keys) if (!slow.has(k)) same = false;
  if (!same) wrong++;
}
console.log("300 random lists: wrong on", wrong);
const ten = subsets(Array.from({ length: 10 }, (_, i) => i)).length;
console.log("10 items:", ten, "baskets, each written once");
console.log("20 items:", 2 ** 20, "baskets to write");
```

```text
300 random lists: wrong on 0
10 items: 1024 baskets, each written once
20 items: 1048576 baskets to write
```

````

[Solve Subsets in the Practice Center](/practice/code/subsets/)

## Arrange a delivery route

### By hand

Two stops A and B are mandatory. How many valid visit orders are there? What changes with C?

<details><summary>Reveal the reasoning</summary>

There are AB and BA. With three stops there are three first choices, then two choices, then one. Six orders.

</details>

### Step 1: the slow way

Write every string of n stops, where each place may take any stop, and keep the strings with no repeated stop. Most strings repeat a stop and omit another.

````carousel

```python
from itertools import product
from math import factorial


def routes_by_strings(stops):
    # write every string of n stops, keep those with no repeated stop
    kept = tried = 0
    for pick in product(range(len(stops)), repeat=len(stops)):
        tried += 1
        if len(set(pick)) == len(stops):
            kept += 1
    return kept, tried


kept, tried = routes_by_strings(["A", "B", "C"])
print(kept, "orders kept out of", tried, "strings")
for n in (5, 8, 10):
    print(n, "stops:", n ** n, "strings for", factorial(n), "orders")
```

```text
6 orders kept out of 27 strings
5 stops: 3125 strings for 120 orders
8 stops: 16777216 strings for 40320 orders
10 stops: 10000000000 strings for 3628800 orders
```

<!-- slide -->

```javascript
function routesByStrings(stops) {
  // write every string of n stops, keep those with no repeated stop
  const n = stops.length;
  let kept = 0, tried = 0;
  for (let code = 0; code < n ** n; code++) {
    tried++;
    const picks = new Set();
    let rest = code;
    for (let k = 0; k < n; k++) {
      picks.add(rest % n);
      rest = Math.floor(rest / n);
    }
    if (picks.size === n) kept++;
  }
  return [kept, tried];
}

const [kept, tried] = routesByStrings(["A", "B", "C"]);
console.log(kept, "orders kept out of", tried, "strings");
for (const n of [5, 8, 10]) {
  let f = 1;
  for (let k = 2; k <= n; k++) f *= k;
  console.log(n, "stops:", n ** n, "strings for", f, "orders");
}
```

```text
6 orders kept out of 27 strings
5 stops: 3125 strings for 120 orders
8 stops: 16777216 strings for 40320 orders
10 stops: 10000000000 strings for 3628800 orders
```

````

With 8 stops that is 16,777,216 strings for 40,320 orders.

### Step 2: consider every remaining position

Mark each input position while it is on the path. The next call may pick any unused position, including earlier indices. Emit only at depth n. After returning, pop the last stop and clear its mark.

![Fixing the first stop leaves two possible orders for the others.](images/routes.svg)

*Fixing the first stop leaves two possible orders for the others.*

| Depth | Path | Choices still available |
| --- | --- | --- |
| 0 | empty | A B C |
| 1 | B | A C |
| 2 | B A | C |
| 3 | B A C | none |
| 2 | B C | A |

The n! orders each need n entries. Writing them takes O(n·n!) time. The used flags and active stack need O(n) extra space. The slow strings come out in index order, which is also the order of this search, so the check compares the two lists exactly.

````carousel

```python
from itertools import product


def routes_by_strings(stops):
    # the reference: every string of n stops, keep those with no repeat
    n = len(stops)
    return [[stops[i] for i in pick]
            for pick in product(range(n), repeat=n) if len(set(pick)) == n]


def permutations(nums):
    result = []
    chosen = []
    used = [False] * len(nums)

    def build():
        if len(chosen) == len(nums):
            # every position is filled: store a copy
            result.append(chosen[:])
            return
        for i in range(len(nums)):
            if not used[i]:
                used[i] = True          # choose nums[i] for the next place
                chosen.append(nums[i])
                build()                 # fill the remaining places
                chosen.pop()            # un-choose, so the next can take it
                used[i] = False

    build()
    return result


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(len(permutations(["A", "B", "C"])), "orders")
wrong = 0
for _ in range(300):
    stops = [rnd(5) for _ in range(1 + rnd(5))]
    wrong += permutations(stops) != routes_by_strings(stops)
print("300 random lists: wrong on", wrong)
print("8 stops:", len(permutations(list(range(8)))), "orders written")
```

```text
6 orders
300 random lists: wrong on 0
8 stops: 40320 orders written
```

<!-- slide -->

```javascript
function routesByStrings(stops) {
  // the reference: every string of n stops, keep those with no repeat
  const n = stops.length, out = [];
  for (let code = 0; code < n ** n; code++) {
    const pick = [];
    let rest = code;
    for (let k = 0; k < n; k++) {
      pick.unshift(rest % n);
      rest = Math.floor(rest / n);
    }
    if (new Set(pick).size === n) out.push(pick.map((i) => stops[i]));
  }
  return out;
}

function permutations(nums) {
  const out = [], path = [], used = new Set();
  function visit() {
    if (path.length === nums.length) {
      // every position is filled: store a copy
      out.push([...path]);
      return;
    }
    for (let i = 0; i < nums.length; i++) {
      if (used.has(i)) continue;
      used.add(i);                      // choose nums[i] next
      path.push(nums[i]);
      visit();                          // fill the remaining places
      path.pop();                       // un-choose: the next can take it
      used.delete(i);
    }
  }
  visit();
  return out;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(permutations(["A", "B", "C"]).length, "orders");
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const stops = [];
  const count = 1 + rnd(5);
  for (let k = 0; k < count; k++) stops.push(rnd(5));
  if (JSON.stringify(permutations(stops)) !==
      JSON.stringify(routesByStrings(stops))) wrong++;
}
console.log("300 random lists: wrong on", wrong);
const eight = permutations([0, 1, 2, 3, 4, 5, 6, 7]).length;
console.log("8 stops:", eight, "orders written");
```

```text
6 orders
300 random lists: wrong on 0
8 stops: 40320 orders written
```

````

[Solve Permutations in the Practice Center](/practice/code/permutations/)

## Allow a price to repeat

### By hand

With prices 2, 3 and 5 and a budget of 8, which exact bundles exist when the stock is unlimited?

<details><summary>Reveal the reasoning</summary>

[2,2,2,2], [2,3,3] and [3,5]. Reordering a receipt creates no additional bundle.

</details>

### Step 1: the slow way

One branch per possible next price generates 3,5 and 5,3 separately. A set can remove duplicates only after paying for both searches.

````carousel

```python
def bundles_by_orders(prices, target):
    # one branch per next price: every ordering is a separate path
    found, orders = set(), 0

    def go(path, left):
        nonlocal orders
        if left == 0:
            orders += 1
            found.add(",".join(map(str, sorted(path))))
            return
        for p in prices:
            if p <= left:
                go(path + [p], left - p)

    go([], target)
    return found, orders


found, orders = bundles_by_orders([2, 3, 5], 8)
print(len(found), "bundles from", orders, "orders")
for target in (16, 24, 32):
    orders = bundles_by_orders([2, 3, 5], target)[1]
    print("target", target, ":", orders, "orders")
```

```text
3 bundles from 6 orders
target 16 : 103 orders
target 24 : 1849 orders
target 32 : 32222 orders
```

<!-- slide -->

```javascript
function bundlesByOrders(prices, target) {
  // one branch per next price: every ordering is a separate path
  const found = new Set();
  let orders = 0;
  function go(path, left) {
    if (left === 0) {
      orders++;
      found.add([...path].sort((a, b) => a - b).join(","));
      return;
    }
    for (const p of prices) if (p <= left) go([...path, p], left - p);
  }
  go([], target);
  return [found, orders];
}

const [found, orders] = bundlesByOrders([2, 3, 5], 8);
console.log(found.size, "bundles from", orders, "orders");
for (const target of [16, 24, 32])
  console.log("target", target, ":",
    bundlesByOrders([2, 3, 5], target)[1], "orders");
```

```text
3 bundles from 6 orders
target 16 : 103 orders
target 24 : 1849 orders
target 32 : 32222 orders
```

````

The orders grow quickly with the target: 32,222 orders for target 32.

### Step 2: repeat this index while the residual falls

Sort distinct positive prices. Keep the next index at i after choosing price i, allowing another copy while preventing return to a cheaper item. Subtract the price. A zero residual emits a copy. When the next price exceeds the residual every later price is also too large.

| Path | Residual | Next candidates |
| --- | --- | --- |
| empty | 8 | 2 3 5 |
| 2 | 6 | 2 3 5 |
| 2 3 | 3 | 3 |
| 2 3 3 | 0 | emit |
| 3 | 5 | 3 5 |
| 3 5 | 0 | emit |

For smallest candidate m and target T the maximum depth is floor(T/m). Search time can be exponential. Path storage grows with this depth.

````carousel

```python
def bundles_by_orders(prices, target):
    # the reference: every ordering, repeats dropped
    found = set()

    def go(path, left):
        if left == 0:
            found.add(",".join(map(str, sorted(path))))
            return
        for p in prices:
            if p <= left:
                go(path + [p], left - p)

    go([], target)
    return found


def combination_sum(candidates, target):
    candidates = sorted(candidates)
    result = []
    chosen = []

    def build(start, remaining):
        if remaining == 0:
            result.append(chosen[:])    # target reached: store a copy
            return
        for i in range(start, len(candidates)):
            if candidates[i] > remaining:
                break                   # sorted: all later ones are too big
            chosen.append(candidates[i])
            build(i, remaining - candidates[i])    # i, not i + 1: reuse
            chosen.pop()

    build(0, target)
    return result


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(combination_sum([2, 3, 5], 8))
wrong = 0
for _ in range(300):
    prices = []
    size = 1 + rnd(3)
    while len(prices) < size:
        v = 1 + rnd(6)
        if v not in prices:
            prices.append(v)
    target = 1 + rnd(12)
    keys = {",".join(map(str, b)) for b in combination_sum(prices, target)}
    wrong += keys != bundles_by_orders(prices, target)
print("300 random cases: wrong on", wrong)
print("target 32:", len(combination_sum([2, 3, 5], 32)), "bundles")
```

```text
[[2, 2, 2, 2], [2, 3, 3], [3, 5]]
300 random cases: wrong on 0
target 32: 23 bundles
```

<!-- slide -->

```javascript
function bundlesByOrders(prices, target) {
  // the reference: every ordering, repeats dropped
  const found = new Set();
  function go(path, left) {
    if (left === 0) {
      found.add([...path].sort((a, b) => a - b).join(","));
      return;
    }
    for (const p of prices) if (p <= left) go([...path, p], left - p);
  }
  go([], target);
  return found;
}

function combinationSum(nums, target) {
  const a = [...nums].sort((x, y) => x - y);
  const path = [], out = [];
  function visit(start, left) {
    if (left === 0) {
      out.push([...path]);              // target reached: store a copy
      return;
    }
    // sorted: once a price is too big, all later ones are too
    for (let i = start; i < a.length && a[i] <= left; i++) {
      path.push(a[i]);
      visit(i, left - a[i]);            // i, not i + 1: reuse
      path.pop();
    }
  }
  visit(0, target);
  return out;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

const first = combinationSum([2, 3, 5], 8);
console.log(JSON.stringify(first).replace(/,/g, ", "));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const prices = [];
  const size = 1 + rnd(3);
  while (prices.length < size) {
    const v = 1 + rnd(6);
    if (!prices.includes(v)) prices.push(v);
  }
  const target = 1 + rnd(12);
  const found = combinationSum(prices, target);
  const keys = new Set(found.map((b) => b.join(",")));
  const slow = bundlesByOrders(prices, target);
  let same = keys.size === slow.size;
  for (const k of keys) if (!slow.has(k)) same = false;
  if (!same) wrong++;
}
console.log("300 random cases: wrong on", wrong);
console.log("target 32:", combinationSum([2, 3, 5], 32).length, "bundles");
```

```text
[[2, 2, 2, 2], [2, 3, 3], [3, 5]]
300 random cases: wrong on 0
target 32: 23 bundles
```

````

[Solve Combination Sum in the Practice Center](/practice/code/combination-sum/)

## Respect physical stock

### By hand

Stock contains prices 1, 1, 2 and 3. Can a receipt totaling 3 use two 1s? How many distinct receipts exist?

<details><summary>Reveal the reasoning</summary>

Two 1s total only 2 and there is no third 1. The answers are [1,2] and [3]. Either physical 1 can supply the first receipt.

</details>

### Step 1: the slow way

Enumerate every subset of positions, keep those that add up, and insert the sorted price list into a set. This works, but even twenty equal items create over a million index subsets.

````carousel

```python
def receipts_by_subsets(stock, target):
    # try every subset of positions, keep the distinct sorted price lists
    found, tried, hits = set(), 0, 0
    for mask in range(1 << len(stock)):
        tried += 1
        picked = [stock[i] for i in range(len(stock)) if mask >> i & 1]
        if sum(picked) == target:
            hits += 1
            found.add(",".join(map(str, sorted(picked))))
    return found, tried, hits


found, tried, hits = receipts_by_subsets([1, 1, 2, 3], 3)
print(len(found), "receipts from", hits, "subsets that add up,")
print("out of", tried, "subsets tried")
for n in (10, 20, 30):
    print(n, "equal items:", 2 ** n, "subsets of positions")
```

```text
2 receipts from 3 subsets that add up,
out of 16 subsets tried
10 equal items: 1024 subsets of positions
20 equal items: 1048576 subsets of positions
30 equal items: 1073741824 subsets of positions
```

<!-- slide -->

```javascript
function receiptsBySubsets(stock, target) {
  // try every subset of positions, keep the distinct sorted price lists
  const found = new Set();
  let tried = 0, hits = 0;
  for (let mask = 0; mask < (1 << stock.length); mask++) {
    tried++;
    const picked = stock.filter((_, i) => (mask >> i) & 1);
    if (picked.reduce((a, b) => a + b, 0) === target) {
      hits++;
      found.add(picked.sort((a, b) => a - b).join(","));
    }
  }
  return [found, tried, hits];
}

const [found, tried, hits] = receiptsBySubsets([1, 1, 2, 3], 3);
console.log(found.size, "receipts from", hits, "subsets that add up,");
console.log("out of", tried, "subsets tried");
for (const n of [10, 20, 30])
  console.log(n, "equal items:", 2 ** n, "subsets of positions");
```

```text
2 receipts from 3 subsets that add up,
out of 16 subsets tried
10 equal items: 1024 subsets of positions
20 equal items: 1048576 subsets of positions
30 equal items: 1073741824 subsets of positions
```

````

### Step 2: consume a position and skip equivalent siblings

After taking position i move to i+1. Skip a duplicate only when i is beyond the first index of this call and the previous value equals the current one. A child call may legally start on the second copy.

![At target 2, the second 1 is legal below the first 1. Skip its duplicate root branch.](images/copies.svg)

*At target 2, the second 1 is legal below the first 1. Skip its duplicate root branch.*

| At target 2 | Start | Candidate | Action |
| --- | --- | --- | --- |
| Root | 0 | first 1 | take |
| Child | 1 | second 1 | take and emit |
| Root | 0 | second 1 | skip sibling |
| Root | 0 | 2 | emit |

Every recursive call owns a suffix. Choosing the first available copy leaves the largest possible suffix for a given value. Later equal choices at the same depth would repeat its results. O(n·2^n) worst-case time, O(n) working space beyond results.

````carousel

```python
def receipts_by_subsets(stock, target):
    # the reference: every subset of positions, repeats dropped
    found = set()
    for mask in range(1 << len(stock)):
        picked = [stock[i] for i in range(len(stock)) if mask >> i & 1]
        if sum(picked) == target:
            found.add(",".join(map(str, sorted(picked))))
    return found


def single_use(nums, target):
    a = sorted(nums)
    path, out = [], []

    def visit(start, left):
        if left == 0:
            out.append(path[:])
            return
        for i in range(start, len(a)):
            if a[i] > left:
                break
            # an equal sibling already explored this: skip it
            if i > start and a[i] == a[i - 1]:
                continue
            path.append(a[i])
            visit(i + 1, left - a[i])
            path.pop()

    visit(0, target)
    return out


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(single_use([1, 1, 2, 3], 3))
wrong = 0
for _ in range(300):
    stock = [1 + rnd(4) for _ in range(1 + rnd(8))]
    target = 1 + rnd(10)
    found = single_use(stock, target)
    keys = {",".join(map(str, r)) for r in found}
    wrong += keys != receipts_by_subsets(stock, target)
    wrong += len(keys) != len(found)
print("300 random cases: wrong on", wrong)
print("20 equal items, target 10:", single_use([1] * 20, 10))
```

```text
[[1, 2], [3]]
300 random cases: wrong on 0
20 equal items, target 10: [[1, 1, 1, 1, 1, 1, 1, 1, 1, 1]]
```

<!-- slide -->

```javascript
function receiptsBySubsets(stock, target) {
  // the reference: every subset of positions, repeats dropped
  const found = new Set();
  for (let mask = 0; mask < (1 << stock.length); mask++) {
    const picked = stock.filter((_, i) => (mask >> i) & 1);
    if (picked.reduce((a, b) => a + b, 0) === target)
      found.add(picked.sort((a, b) => a - b).join(","));
  }
  return found;
}

function singleUse(nums, target) {
  const a = [...nums].sort((x, y) => x - y);
  const out = [], path = [];
  function visit(start, left) {
    if (left === 0) {
      out.push([...path]);
      return;
    }
    for (let i = start; i < a.length && a[i] <= left; i++) {
      // an equal sibling already explored this: skip it
      if (i > start && a[i] === a[i - 1]) continue;
      path.push(a[i]);
      visit(i + 1, left - a[i]);
      path.pop();
    }
  }
  visit(0, target);
  return out;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

const show = (v) => JSON.stringify(v).replace(/,/g, ", ");
console.log(show(singleUse([1, 1, 2, 3], 3)));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const stock = [];
  const size = 1 + rnd(8);
  for (let k = 0; k < size; k++) stock.push(1 + rnd(4));
  const target = 1 + rnd(10);
  const found = singleUse(stock, target);
  const keys = new Set(found.map((r) => r.join(",")));
  const slow = receiptsBySubsets(stock, target);
  let same = keys.size === slow.size && keys.size === found.length;
  for (const k of keys) if (!slow.has(k)) same = false;
  if (!same) wrong++;
}
console.log("300 random cases: wrong on", wrong);
const twenty = singleUse(Array(20).fill(1), 10);
console.log("20 equal items, target 10:", show(twenty));
```

```text
[[1, 2], [3]]
300 random cases: wrong on 0
20 equal items, target 10: [[1, 1, 1, 1, 1, 1, 1, 1, 1, 1]]
```

````

[Solve Combination Sum II in the Practice Center](/practice/code/combination-sum-ii/)

## Count selections within a budget

### By hand

Choose two positions from 500, 500, 600 with sum at most 1000. How many qualify?

<details><summary>Reveal the reasoning</summary>

Only the pair of 500s. Equality is legal. With three copies of 500 there would be three qualifying pairs of positions.

</details>

### Step 1: the slow way

Generate a list of every subset and then test its size and sum. Most results have the wrong length and storing them is unnecessary.

````carousel

```python
def sixlets_by_lists(nums, b):
    # build every subset as a list, then test its size and its sum
    every = []
    for mask in range(1 << len(nums)):
        every.append([nums[i] for i in range(len(nums)) if mask >> i & 1])
    good = sum(1 for s in every if len(s) == b and sum(s) <= 1000)
    return good, len(every)


good, built = sixlets_by_lists([500, 500, 600], 2)
print(good, "qualifies; built", built, "lists")
for n in (16, 20, 30):
    print(n, "numbers:", 2 ** n, "lists to build")
```

```text
1 qualifies; built 8 lists
16 numbers: 65536 lists to build
20 numbers: 1048576 lists to build
30 numbers: 1073741824 lists to build
```

<!-- slide -->

```javascript
function sixletsByLists(nums, b) {
  // build every subset as a list, then test its size and its sum
  const every = [];
  for (let mask = 0; mask < (1 << nums.length); mask++)
    every.push(nums.filter((_, i) => (mask >> i) & 1));
  let good = 0;
  for (const s of every)
    if (s.length === b && s.reduce((p, q) => p + q, 0) <= 1000) good++;
  return [good, every.length];
}

const [good, built] = sixletsByLists([500, 500, 600], 2);
console.log(good, "qualifies; built", built, "lists");
for (const n of [16, 20, 30])
  console.log(n, "numbers:", 2 ** n, "lists to build");
```

```text
1 qualifies; built 8 lists
16 numbers: 65536 lists to build
20 numbers: 1048576 lists to build
30 numbers: 1073741824 lists to build
```

````

### Step 2: count index sets with a remaining budget

Carry an index, a number of remaining picks and a remaining budget. A negative budget or too few remaining positions yields zero. If the picks are complete return one. Add the counts from taking and skipping the current position.

| Call | Need | Budget | Outcome |
| --- | --- | --- | --- |
| Start | 2 | 1000 | split |
| First 500 chosen | 1 | 500 | split |
| Both 500s chosen | 0 | 0 | count one |
| 500 and 600 | 0 | −100 | reject |

Every index set makes one sequence of take and skip decisions. Overspending is irreversible because inputs are nonnegative. Returning one immediately when no picks remain avoids counting ignored suffixes repeatedly. O(2^n) time and O(n) stack space.

````carousel

```python
def sixlets_by_lists(nums, b):
    # the reference: every subset as a list, then test size and sum
    every = []
    for mask in range(1 << len(nums)):
        every.append([nums[i] for i in range(len(nums)) if mask >> i & 1])
    return sum(1 for s in every if len(s) == b and sum(s) <= 1000)


calls = 0


def sixlets(nums, b):
    def count(i, need, budget):
        global calls
        calls += 1
        # overspent, or too few positions left to finish the picks
        if budget < 0 or len(nums) - i < need:
            return 0
        if need == 0:
            return 1
        # take position i, or skip it
        return (count(i + 1, need - 1, budget - nums[i]) +
                count(i + 1, need, budget))
    return count(0, b, 1000)


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(sixlets([500, 500, 600], 2))
wrong = 0
for _ in range(300):
    nums = [rnd(700) for _ in range(1 + rnd(10))]
    b = 1 + rnd(4)
    wrong += sixlets(nums, b) != sixlets_by_lists(nums, b)
print("300 random cases: wrong on", wrong)
nums = [rnd(300) for _ in range(20)]
calls = 0
ways = sixlets(nums, 6)
print("20 numbers, 6 picks:", ways, "ways,", calls, "calls")
print("a list of every subset would hold", 2 ** 20, "lists")
```

```text
1
300 random cases: wrong on 0
20 numbers, 6 picks: 37378 ways, 107971 calls
a list of every subset would hold 1048576 lists
```

<!-- slide -->

```javascript
function sixletsByLists(nums, b) {
  // the reference: every subset as a list, then test size and sum
  const every = [];
  for (let mask = 0; mask < (1 << nums.length); mask++)
    every.push(nums.filter((_, i) => (mask >> i) & 1));
  let good = 0;
  for (const s of every)
    if (s.length === b && s.reduce((p, q) => p + q, 0) <= 1000) good++;
  return good;
}

let calls = 0;

function sixlets(nums, b) {
  function count(i, need, budget) {
    calls++;
    // overspent, or too few positions left to finish the picks
    if (budget < 0 || nums.length - i < need) return 0;
    if (need === 0) return 1;
    // take position i, or skip it
    return count(i + 1, need - 1, budget - nums[i]) +
           count(i + 1, need, budget);
  }
  return count(0, b, 1000);
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(sixlets([500, 500, 600], 2));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const nums = [];
  const size = 1 + rnd(10);
  for (let k = 0; k < size; k++) nums.push(rnd(700));
  const b = 1 + rnd(4);
  if (sixlets(nums, b) !== sixletsByLists(nums, b)) wrong++;
}
console.log("300 random cases: wrong on", wrong);
const nums = [];
for (let k = 0; k < 20; k++) nums.push(rnd(300));
calls = 0;
const ways = sixlets(nums, 6);
console.log("20 numbers, 6 picks:", ways, "ways,", calls, "calls");
console.log("a list of every subset would hold", 2 ** 20, "lists");
```

```text
1
300 random cases: wrong on 0
20 numbers, 6 picks: 37378 ways, 107971 calls
a list of every subset would hold 1048576 lists
```

````

[Solve SIXLETS in the Practice Center](/practice/code/sixlets/)

## Reject a broken adjacency

### By hand

Try arranging 1, 17 and 8 so adjacent sums are squares. Which value must be in the middle?

<details><summary>Reveal the reasoning</summary>

8. The sums 1 + 8 and 8 + 17 are 9 and 25. The sum 18 is invalid, so 1 and 17 cannot touch. Two orders survive.

</details>

### Step 1: the slow way

Enumerate all permutations and scan every adjacent pair. An invalid first pair then repeats for every arrangement of the suffix.

````carousel

```python
from itertools import permutations
from math import factorial, isqrt


def is_square(n):
    return isqrt(n) ** 2 == n


def squareful_by_orders(nums):
    # build every order, then scan every adjacent pair
    good, seen = set(), 0
    for order in permutations(nums):
        seen += 1
        if all(is_square(a + b) for a, b in zip(order, order[1:])):
            good.add(order)
    return len(good), seen


good, seen = squareful_by_orders([1, 17, 8])
print(good, "valid orders out of", seen, "built")
for n in (8, 10, 12):
    print(n, "numbers:", factorial(n), "orders to build")
```

```text
2 valid orders out of 6 built
8 numbers: 40320 orders to build
10 numbers: 3628800 orders to build
12 numbers: 479001600 orders to build
```

<!-- slide -->

```javascript
const isSquare = (n) => Number.isInteger(Math.sqrt(n));

function squarefulByOrders(nums) {
  // build every order, then scan every adjacent pair
  const good = new Set();
  const used = Array(nums.length).fill(false);
  const order = [];
  let seen = 0;
  function build() {
    if (order.length === nums.length) {
      seen++;
      let ok = true;
      for (let i = 0; i + 1 < order.length; i++)
        if (!isSquare(order[i] + order[i + 1])) ok = false;
      if (ok) good.add(order.join(","));
      return;
    }
    for (let i = 0; i < nums.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      order.push(nums[i]);
      build();
      order.pop();
      used[i] = false;
    }
  }
  build();
  return [good.size, seen];
}

const [good, seen] = squarefulByOrders([1, 17, 8]);
console.log(good, "valid orders out of", seen, "built");
for (const n of [8, 10, 12]) {
  let f = 1;
  for (let k = 2; k <= n; k++) f *= k;
  console.log(n, "numbers:", f, "orders to build");
}
```

```text
2 valid orders out of 6 built
8 numbers: 40320 orders to build
10 numbers: 3628800 orders to build
12 numbers: 479001600 orders to build
```

````

### Step 2: check each new adjacent sum immediately

Store remaining counts per value. At each extension test only the sum of the last value and the new one. Try each distinct value with positive count, decrement before entering and restore after returning.

| Last | Candidate | Sum | Action |
| --- | --- | --- | --- |
| 1 | 17 | 18 | reject |
| 1 | 8 | 9 | take |
| 8 | 17 | 25 | complete |
| 17 | 8 | 25 | take |
| 8 | 1 | 9 | complete |

Only the new adjacent pair changes on extension. Iterate distinct remaining values and restore each frequency on return. A full path is a unique value sequence. Worst-case O(n·n!) time with O(n) working space.

````carousel

```python
from collections import Counter
from itertools import permutations
from math import isqrt


def squareful_by_orders(nums):
    # the reference: every order, then every adjacent pair
    good = set()
    for order in permutations(nums):
        sums = [a + b for a, b in zip(order, order[1:])]
        if all(isqrt(s) ** 2 == s for s in sums):
            good.add(order)
    return len(good)


calls = 0


def squareful(nums):
    counts = Counter(nums)

    def visit(last, left):
        global calls
        calls += 1
        if not left:
            return 1
        ways = 0
        for x in counts:
            if not counts[x]:
                continue
            # only the new adjacent pair needs a test
            if last is not None and isqrt(x + last) ** 2 != x + last:
                continue
            counts[x] -= 1              # choose x
            ways += visit(x, left - 1)
            counts[x] += 1              # un-choose
        return ways

    return visit(None, len(nums))


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(squareful([1, 17, 8]))
wrong = 0
for _ in range(300):
    nums = [1 + rnd(17) for _ in range(1 + rnd(6))]
    wrong += squareful(nums) != squareful_by_orders(nums)
print("300 random lists: wrong on", wrong)
calls = 0
ways = squareful(list(range(1, 16)))
print("1 to 15:", ways, "orders found,", calls, "calls")
print("building every order would take", 1307674368000, "orders")
```

```text
2
300 random lists: wrong on 0
1 to 15: 2 orders found, 344 calls
building every order would take 1307674368000 orders
```

<!-- slide -->

```javascript
function squarefulByOrders(nums) {
  // the reference: every order, then every adjacent pair
  const good = new Set();
  const used = Array(nums.length).fill(false);
  const order = [];
  function build() {
    if (order.length === nums.length) {
      let ok = true;
      for (let i = 0; i + 1 < order.length; i++) {
        const s = order[i] + order[i + 1];
        if (!Number.isInteger(Math.sqrt(s))) ok = false;
      }
      if (ok) good.add(order.join(","));
      return;
    }
    for (let i = 0; i < nums.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      order.push(nums[i]);
      build();
      order.pop();
      used[i] = false;
    }
  }
  build();
  return good.size;
}

let calls = 0;

function squareful(nums) {
  const freq = new Map();
  for (const x of nums) freq.set(x, (freq.get(x) ?? 0) + 1);
  function visit(last, left) {
    calls++;
    if (!left) return 1;
    let ways = 0;
    for (const [x, n] of freq) {
      if (!n) continue;
      // only the new adjacent pair needs a test
      if (last !== null && !Number.isInteger(Math.sqrt(last + x))) continue;
      freq.set(x, n - 1);               // choose x
      ways += visit(x, left - 1);
      freq.set(x, n);                   // un-choose
    }
    return ways;
  }
  return visit(null, nums.length);
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(squareful([1, 17, 8]));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  const nums = [];
  const size = 1 + rnd(6);
  for (let k = 0; k < size; k++) nums.push(1 + rnd(17));
  if (squareful(nums) !== squarefulByOrders(nums)) wrong++;
}
console.log("300 random lists: wrong on", wrong);
calls = 0;
const ways = squareful(Array.from({ length: 15 }, (_, i) => i + 1));
console.log("1 to 15:", ways, "orders found,", calls, "calls");
console.log("building every order would take", 1307674368000, "orders");
```

```text
2
300 random lists: wrong on 0
1 to 15: 2 orders found, 344 calls
building every order would take 1307674368000 orders
```

````

[Solve Number of Squareful Arrays in the Practice Center](/practice/code/number-of-squareful-arrays/)

## Expand a phone keypad

### By hand

Digit 2 offers abc and 7 offers pqrs. How many strings appear? Which comes after as?

<details><summary>Reveal the reasoning</summary>

Twelve. After ap, aq, ar, as the first character changes and the next string is bp.

</details>

### Step 1: the slow way

Build a new list of strings for every digit by appending each letter to every existing prefix. It works but keeps a whole intermediate layer.

````carousel

```python
LETTERS = ["0", "1", "abc", "def", "ghi", "jkl", "mno", "pqrs", "tuv",
           "wxyz"]


def phone_by_layers(digits):
    # build a whole new list of prefixes for every digit
    if not digits:
        return [], 0
    words, built = [""], 0
    for d in digits:
        words = [w + c for w in words for c in LETTERS[int(d)]]
        built += len(words)
    return words, built


words, built = phone_by_layers("27")
print(len(words), "words;", built, "strings built on the way")
words, built = phone_by_layers("23456789")
print(len(words), "words;", built, "strings built on the way")
print("the longest list held at once:", len(words), "strings")
```

```text
12 words; 15 strings built on the way
11664 words; 15915 strings built on the way
the longest list held at once: 11664 strings
```

<!-- slide -->

```javascript
const LETTERS = ["0", "1", "abc", "def", "ghi", "jkl", "mno", "pqrs", "tuv",
  "wxyz"];

function phoneByLayers(digits) {
  // build a whole new list of prefixes for every digit
  if (!digits) return [[], 0];
  let words = [""], built = 0;
  for (const d of digits) {
    const next = [];
    for (const w of words)
      for (const c of LETTERS[Number(d)]) next.push(w + c);
    words = next;
    built += words.length;
  }
  return [words, built];
}

let [words, built] = phoneByLayers("27");
console.log(words.length, "words;", built, "strings built on the way");
[words, built] = phoneByLayers("23456789");
console.log(words.length, "words;", built, "strings built on the way");
console.log("the longest list held at once:", words.length, "strings");
```

```text
12 words; 15 strings built on the way
11664 words; 15915 strings built on the way
the longest list held at once: 11664 strings
```

````

### Step 2: use one recursion level per digit

Use depth as the digit index. Append each possible character in order, visit the next digit and remove the character. Keep 0 and 1 literal under this keypad contract. Empty input has no requested phone words.

| Digit | Group | Prefix count |
| --- | --- | --- |
| 2 | a b c | 3 |
| 7 | p q r s | 12 |
| 0 | 0 | 12 |

The choices form a Cartesian product. Increasing letter order gives lexicographic output because all strings have equal length. For P emitted strings of length n the cost is O(nP), with O(n) path storage.

````carousel

```python
LETTERS = ["0", "1", "abc", "def", "ghi", "jkl", "mno", "pqrs", "tuv",
           "wxyz"]


def phone_by_layers(digits):
    # the reference: a whole new list of prefixes for every digit
    if not digits:
        return []
    words = [""]
    for d in digits:
        words = [w + c for w in words for c in LETTERS[int(d)]]
    return words


def phone_words(digits):
    if not digits:
        return []
    out, path = [], []

    def visit(i):
        if i == len(digits):
            out.append("".join(path))
            return
        # one level per digit, one branch per letter on its key
        for ch in LETTERS[int(digits[i])]:
            path.append(ch)
            visit(i + 1)
            path.pop()

    visit(0)
    return out


x = 7


def rnd(m):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % m


print(" ".join(phone_words("27")))
wrong = 0
for _ in range(300):
    digits = "".join(str(rnd(10)) for _ in range(rnd(5)))
    wrong += phone_words(digits) != phone_by_layers(digits)
print("300 random digit strings: wrong on", wrong)
print("10:", phone_words("10"), "and an empty string:", phone_words(""))
words = phone_words("23456789")
print(len(words), "words, at most 8 letters on the path at once")
```

```text
ap aq ar as bp bq br bs cp cq cr cs
300 random digit strings: wrong on 0
10: ['10'] and an empty string: []
11664 words, at most 8 letters on the path at once
```

<!-- slide -->

```javascript
const LETTERS = ["0", "1", "abc", "def", "ghi", "jkl", "mno", "pqrs", "tuv",
  "wxyz"];

function phoneByLayers(digits) {
  // the reference: a whole new list of prefixes for every digit
  if (!digits) return [];
  let words = [""];
  for (const d of digits) {
    const next = [];
    for (const w of words)
      for (const c of LETTERS[Number(d)]) next.push(w + c);
    words = next;
  }
  return words;
}

function phoneWords(digits) {
  const path = [], out = [];
  function visit(i) {
    if (i === digits.length) {
      out.push(path.join(""));
      return;
    }
    // one level per digit, one branch per letter on its key
    for (const c of LETTERS[Number(digits[i])]) {
      path.push(c);
      visit(i + 1);
      path.pop();
    }
  }
  if (digits) visit(0);
  return out;
}

let x = 7;
function rnd(m) {
  x = (x * 7919 + 13) % 1000003;
  return x % m;
}

console.log(phoneWords("27").join(" "));
let wrong = 0;
for (let t = 0; t < 300; t++) {
  let digits = "";
  const len = rnd(5);
  for (let k = 0; k < len; k++) digits += rnd(10);
  if (JSON.stringify(phoneWords(digits)) !==
      JSON.stringify(phoneByLayers(digits))) wrong++;
}
console.log("300 random digit strings: wrong on", wrong);
const show = (v) => "[" + v.map((s) => "'" + s + "'").join(", ") + "]";
console.log("10:", show(phoneWords("10")), "and an empty string:",
  show(phoneWords("")));
const words = phoneWords("23456789");
console.log(words.length, "words, at most 8 letters on the path at once");
```

```text
ap aq ar as bp bq br bs cp cq cr cs
300 random digit strings: wrong on 0
10: ['10'] and an empty string: []
11664 words, at most 8 letters on the path at once
```

````

[Solve Letter Phone in the Practice Center](/practice/code/letter-phone/)

## Tricks and traps

| Task | Technique | Watch for |
|---|---|---|
| Enumerate the baskets | Next index | Saving a mutable path |
| Arrange a delivery route | Used flags | Forgetting to clear a mark |
| Allow a price to repeat | Reuse index | Allowing a zero price |
| Respect physical stock | Skip siblings | Discarding all copies of a price |
| Count selections within a budget | Take or skip | Accepting an overspent final pick |
| Reject a broken adjacency | Last value | Counting identical copies separately |
| Expand a phone keypad | Digit index | Dropping literal digits |

## Cheat sheet

| Task | Technique | What a call represents | Cost |
|---|---|---|---|
| Enumerate the baskets | Next index | The chosen items, and the first index allowed next | O(n·2^n) |
| Arrange a delivery route | Used flags | The chosen stops, and which positions are used | O(n·n!) |
| Allow a price to repeat | Reuse index | The chosen prices, the residual, the same index | exponential |
| Respect physical stock | Skip siblings | The chosen prices, the residual, the next index | O(n·2^n) |
| Count selections within a budget | Take or skip | An index, picks needed, budget left | O(2^n) |
| Reject a broken adjacency | Last value | The last value, the counts left | O(n·n!) |
| Expand a phone keypad | Digit index | The digit index and the letters so far | O(n·P) |

## Practice

**1.** What is the subset result for empty input?

<details><summary>Check your answer</summary>

One empty subset. Choosing nothing is a valid subset.

</details>

**2.** A reusable combination takes index i. Where can its next loop begin?

<details><summary>Check your answer</summary>

i. Starting at i allows reuse without moving back to smaller candidates.

</details>

**3.** Where do equal candidates cause duplicate branches?

<details><summary>Check your answer</summary>

At the same decision depth in one call. An earlier equal sibling already explored those possibilities.

</details>

**4.** How many squareful value orders does [2,2,2] have?

<details><summary>Check your answer</summary>

1. All adjacent sums are four and every labeled ordering looks identical.

</details>

## Project · Build a bundle generator

Build a bundle generator for items priced 2, 3 and 5. Ask for every bundle totaling 8 with and without restocking. Add a second item priced 3. Display unique receipts and separately count the ways to fill each receipt from physical stock. Explain why the two counts can differ.

## Interview questions

> [!interview] Why does saving the path itself break the result?
> Every saved entry would reference the same mutable list. Later pops change all earlier entries. After the search the shared path is empty. Copy the container when emitting an answer.

> [!interview] What is the result for no stops?
> There is one ordering of no stops, the empty ordering. Returning a list containing the empty path keeps the recurrence valid when the last remaining stop is removed.

> [!interview] Why can a sorted search break instead of continue?
> Once a candidate is larger than the remaining target every later candidate is at least as large. Without sorting only that single candidate can be rejected.

> [!interview] Why does skipping all adjacent equals fail?
> It rejects a second copy even in a child call where using it is legitimate. For stock [2,2] and target 4 the only valid receipt would disappear.

> [!interview] Which base case must come first?
> Reject a negative budget before accepting zero remaining picks. Otherwise the last choice can overspend and still count. With negative input prices the entire early overspend test would need revision.

> [!interview] Is the last value enough for memoization?
> No. Two paths can end at the same value and leave different choices. Include the remaining frequency tuple, in a fixed value order, together with the last value.

> [!interview] How could a dictionary cut the search short?
> Walk a trie alongside the keypad search. If the next letter has no child, that prefix cannot form a stored word. At the final digit require a terminal node.

## Quiz

1. How many subsets have five distinct items?
2. How many permutations use all four distinct items?
3. What threatens termination with unlimited reuse?
4. Where do equal candidates cause duplicate branches?
5. What is the only possible middle in a squareful ordering of 1, 8, 17?
6. What does the keypad mapping do with 10 here?

<details><summary>Check your answers</summary>

1. 32. Each item has two independent decisions.
2. 24. There are four, then three, then two, then one choices.
3. A zero candidate. Taking zero leaves both the residual and the available choices unchanged.
4. At the same decision depth in one call. An earlier equal sibling already explored those possibilities.
5. 8. The other two sum to 18, which is not square.
6. Returns the single string 10. Each digit in this pair has exactly one literal choice.

</details>

[Take the full 16-question quiz with explanations](/practice/quiz/backtracking-1/)

## Glossary

- **Backtracking** — Building an answer one choice at a time, and taking each choice back before trying the next.
- **Search node** — One partial choice together with the options that remain.
- **Used set** — Positions already present in the current ordering.
- **Residual target** — The amount left after paying for the current choices.
- **Sibling duplicate** — An equal candidate already considered by the same call.
- **Pruning** — Stopping a branch after proving no descendant can qualify.
- **Local constraint** — A condition that can be checked as soon as a choice is made.
- **Cartesian product** — One selection from each independent group.

## Practice problems for this lecture

| Problem | What to work out | Level | |
|---|---|---|---|
| Subsets | Enumerate the baskets | Medium | [Solve it now](/practice/code/subsets/) |
| Combination Sum II | Respect physical stock | Medium | [Solve it now](/practice/code/combination-sum-ii/) |
| Combination Sum | Allow a price to repeat | Medium | [Solve it now](/practice/code/combination-sum/) |
| SIXLETS | Count selections within a budget | Easy | [Solve it now](/practice/code/sixlets/) |
| Permutations | Arrange a delivery route | Medium | [Solve it now](/practice/code/permutations/) |
| Number of Squareful Arrays | Reject a broken adjacency | Medium | [Solve it now](/practice/code/number-of-squareful-arrays/) |
| Letter Phone | Expand a phone keypad | Medium | [Solve it now](/practice/code/letter-phone/) |

## Go deeper on the site

- [Lecture 71 on the problem map](/practice/problem-map/#lecture-71)
- [Advanced DSA 3](../README.md)
- [Recursion 3](../../03-problem-solving-foundations-2/08-recursion-3/README.md)
- [Subsets](../../03-problem-solving-foundations-2/09-subsets/README.md)

## Further reading & sources

- [Wikipedia · Backtracking](https://en.wikipedia.org/wiki/Backtracking): the definition, the eight queens example, and when backtracking is useful
- [Python documentation · itertools.permutations and itertools.product](https://docs.python.org/3/library/itertools.html#itertools.permutations): permutations are the entries of a product with the repeats filtered out, which is how the slow route search is written
- [Stanford CS106B · Backtracking 1](https://web.stanford.edu/class/cs106b/lectures/11-backtracking1/): the course page for the lecture, with its slides and code

## Next

Previous: [Greedy Algorithms](../11-greedy-algorithms/README.md) · Next: [Backtracking 2](../13-backtracking-2/README.md) · Track overview: [Track: Advanced DSA 3](../README.md)
