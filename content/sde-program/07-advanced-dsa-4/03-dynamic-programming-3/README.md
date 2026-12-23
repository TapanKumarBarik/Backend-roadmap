# Dynamic Programming 3

<!-- hero: arrays -->
**Track 07: Advanced DSA 4 · Lecture 75 of 182 · Day 78** · Prerequisites: [Dynamic Programming 2](../02-dynamic-programming-2/README.md).

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/07-advanced-dsa-4/03-dynamic-programming-3.pdf) (8 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. Name the available items and the capacity.
> 2. A descending loop spends a physical item once.
> 3. An ascending loop can reuse a type.
> 4. For combinations process denominations before amounts.
> 5. An impossible exact fill needs a separate marker.

## Roadmap

A delivery van holds six crates. A two-crate kit earns four credits and a three-crate kit earns five. With one of each the best load earns nine. With a warehouse full of copies the same van can earn twelve. Look for the single line that changes the answer.

> [!key] Knapsack states describe an item prefix and a capacity. In a compressed table, the direction of the capacity loop determines whether taking an item can use it again.

## Pack each item at most once

### By hand

One kit weighs two and earns four. Capacity is four. Can the answer be eight?

<details><summary>Reveal the reasoning</summary>

Only if the supplier has another kit. With a single physical item the answer is four, even with room left over.

</details>

### Step 1 · Trace the direct approach

Choose or skip each of n items. The resulting 2^n leaves include many suffixes with identical remaining capacity.

### Step 2 · Read the previous row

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
def knapsack(weights, values, capacity):
    best = [0] * (capacity + 1)
    for weight, value in zip(weights, values):
        for c in range(capacity, weight - 1, -1):
            best[c] = max(best[c], best[c - weight] + value)
    return best[capacity]

print(knapsack([2,3],[4,5],6))
```

```text
9
```

<!-- slide -->

```javascript
function knapsack(weights, values, capacity) {
  const dp = Array(capacity+1).fill(0);
  weights.forEach((w,i) => {
    for (let c=capacity; c>=w; c--)
      dp[c] = Math.max(dp[c], dp[c-w]+values[i]);
  });
  return dp[capacity];
}

console.log(String(knapsack([2,3],[4,5],6)));
```

```text
9
```

````

[Solve 0/1 Knapsack in the Practice Center](/practice/code/zero-one-knapsack/)

## Allow repeated purchases

### By hand

With unlimited kits (2,4) and (3,5), how should you fill capacity six?

<details><summary>Reveal the reasoning</summary>

Three copies of the first kit earn twelve. Two copies of the second earn ten. A mixed pair earns nine and leaves one space.

</details>

### Step 1 · Test the first idea

Enumerate a quantity for each type. Trying every possible quantity at every state adds work even when the best way to buy one fewer copy is already known.

### Step 2 · Reuse the current row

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
def unbounded(weights, values, capacity):
    best = [0]*(capacity+1)
    for w,v in zip(weights, values):
        for c in range(w, capacity+1):
            best[c] = max(best[c], best[c-w]+v)
    return best[capacity]

print(unbounded([2,3],[4,5],6))
```

```text
12
```

<!-- slide -->

```javascript
function unbounded(weights, values, capacity) {
  const dp = Array(capacity+1).fill(0);
  weights.forEach((w,i) => {
    for (let c=w; c<=capacity; c++)
      dp[c] = Math.max(dp[c], dp[c-w]+values[i]);
  });
  return dp[capacity];
}

console.log(String(unbounded([2,3],[4,5],6)));
```

```text
12
```

````

[Solve Unbounded Knapsack in the Practice Center](/practice/code/unbounded-knapsack/)

## Count combinations without counting orders

### By hand

For denominations 1 and 2, how many ways make four?

<details><summary>Reveal the reasoning</summary>

Three multisets. Four ones, two ones and a two, or two twos. If order matters the middle group alone gives three sequences, for five sequences overall.

</details>

### Step 1 · Check the simple approach

Generating all sequences and sorting each receipt after the fact creates duplicates. They come from making the final coin the outer decision for every amount.

### Step 2 · Count multisets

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
def coin_ways(coins, amount):
    ways = [1] + [0]*amount
    for c in coins:
        for s in range(c, amount+1):
            ways[s] = (ways[s]+ways[s-c]) % 1_000_007
    return ways[amount]

print(coin_ways([1,2],4))
```

```text
3
```

<!-- slide -->

```javascript
function coin_ways(coins, amount) {
  const ways = Array(amount+1).fill(0);
  ways[0] = 1;
  for (const coin of coins)
    for (let s=coin; s<=amount; s++)
      ways[s] = (ways[s]+ways[s-coin]) % 1000007;
  return ways[amount];
}

console.log(String(coin_ways([1,2],4)));
```

```text
3
```

````

[Solve Coin Sum Infinite in the Practice Center](/practice/code/coin-sum-infinite/)

## Meet each exact appetite

### By hand

Two guests each want two units of food. One unsplittable dish supplies four. Can you serve both?

<details><summary>Reveal the reasoning</summary>

No. The combined requirement is four but neither guest can accept that dish. Each appetite must be met separately.

</details>

### Step 1 · Find the repeated work

Solving an independent unbounded problem for every guest repeats work when the menu is identical.

### Step 2 · Meet an exact need

Compute minimum cost for every exact fill up to the largest appetite. Only fill zero starts at cost zero. For each dish scan upwards and minimize. Add the table entries for the requested appetites, returning −1 if any is unreachable.

| Fill | 0 | 1 | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- | --- |
| Dish 2 costs 3 | 0 | ∞ | 3 | ∞ | 6 | ∞ |
| Add 3 costs 5 | 0 | ∞ | 3 | 5 | 6 | 8 |

A last dish of fill f extends an exact solution for t−f. Infinity protects impossible remainders. Sum separate answers because dishes cannot be shared. O(types × max need + guests) time and O(max need + 1) extra space.

### Run the example

````carousel

```python
def party_cost(needs, fills, costs):
    from math import inf
    dp = [0] + [inf]*max(needs, default=0)
    for f,c in zip(fills, costs):
        for t in range(f, len(dp)):
            dp[t] = min(dp[t], dp[t-f]+c)
    answer = sum(dp[t] for t in needs)
    return -1 if answer == inf else answer

print(party_cost([4,5,4],[2,3],[3,5]))
```

```text
20
```

<!-- slide -->

```javascript
function party_cost(needs, fills, costs) {
  const dp = Array(1+Math.max(0,...needs)).fill(Infinity);
  dp[0] = 0;
  fills.forEach((f,i) => {
    for (let s=f; s<dp.length; s++)
      dp[s] = Math.min(dp[s], dp[s-f]+costs[i]);
  });
  const total = needs.reduce((acc,t) => acc+dp[t],0);
  return total === Infinity ? -1 : total;
}

console.log(String(party_cost([4,5,4],[2,3],[3,5])));
```

```text
20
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

- **Read the previous row** — Scan capacities downward for single use.
- **Reuse the current row** — Scan capacities upward to allow another copy.
- **Count multisets** — Process types outside and amounts upward.
- **Meet an exact need** — Only zero fill is initially reachable.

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
- [Backtracking 1](../../06-advanced-dsa-3/12-backtracking-1/README.md)

## Further reading & sources

- [CP-Algorithms · Knapsack](https://cp-algorithms.com/dynamic_programming/knapsack.html)

## Next

Previous: [Dynamic Programming 2](../02-dynamic-programming-2/README.md) · Next: [Dynamic Programming 4](../04-dynamic-programming-4/README.md) · Track overview: [Track: Advanced DSA 4](../README.md)
