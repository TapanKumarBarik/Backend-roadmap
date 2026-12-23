# Dynamic Programming 3
*Can the same item go in twice?*

> [!oneline] Knapsack states describe an item prefix and a capacity. In a compressed table, the direction of the capacity loop determines whether taking an item can use it again.

## What remains after a choice?

A delivery van holds six crates. A two-crate kit earns four credits and a three-crate kit earns five. With one of each the best load earns nine. With a warehouse full of copies the same van can earn twelve. Look for the single line that changes the answer.

```mermaid
flowchart TD
  A["Capacity 6"]:::blue --> B["Skip kit 3"]:::blue
  A --> C["Take kit 3"]:::blue
  B --> D["Capacity 6"]:::green
  C --> E["Capacity 3"]:::green
```
Figure: A single-use decision sends both branches to the preceding item row.

## 1 · Pack each item at most once

One kit weighs two and earns four. Capacity is four. Can the answer be eight?

Only if the supplier has another kit. With a single physical item the answer is four, even with room left over.

| Items available | 0 | 1 | 2 | 3 | 4 | 5 | 6 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| None | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Kit 2 worth 4 | 0 | 0 | 4 | 4 | 4 | 4 | 4 |
| Add 3 worth 5 | 0 | 0 | 4 | 5 | 5 | 9 | 9 |

Choose or skip each of n items. The resulting 2^n leaves include many suffixes with identical remaining capacity.

Let V(i,c) be the most value possible with the first i items and capacity c. Skipping reads V(i−1,c). Taking adds v to V(i−1,c−w) when the item fits. In one row visit capacities from high to low so the smaller slot still describes the previous item set.

```pseudo
best[0 through C] = 0
for each weight w and value v
    for c from C down to w
        best[c] = max(best[c], v + best[c-w])
```

Each of n items visits at most C capacity cells. This costs O(nC) time and O(C) storage. Doubling the numeric capacity doubles the potential work even if it adds only one binary digit.

> [!worked] Read the previous row in detail
> With capacity four, scan upwards for the single two-unit kit. At capacity two you write four. At four you read that freshly written four and add another four. The result is feasible only in a different inventory model. A one-item test is a faster diagnosis than a large random input.

## 2 · Allow repeated purchases

With unlimited kits (2,4) and (3,5), how should you fill capacity six?

Three copies of the first kit earn twelve. Two copies of the second earn ten. A mixed pair earns nine and leaves one space.

| Capacity | 0 | 1 | 2 | 3 | 4 | 5 | 6 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Only weight 2 | 0 | 0 | 4 | 4 | 8 | 8 | 12 |
| Both types | 0 | 0 | 4 | 5 | 8 | 9 | 12 |

Enumerate a quantity for each type. Trying every possible quantity at every state adds work even when the best way to buy one fewer copy is already known.

Either exclude this type or take one copy and leave the same type available. The take branch now reads V(i,c−w). Scan capacities upward. Positive weights ensure this dependency has already been filled.

```pseudo
for every item type
    for c from weight up to capacity
        compare skipping with taking one more copy
        keep the larger attainable value
```

At capacity c, skipping keeps the old answer. Taking a copy adds its value to the best answer at c−w including this type. Ascending capacities allow repeats. O(nC) time and O(C) space.

> [!worked] Reuse the current row in detail
> A free item with positive value breaks this recurrence. It points from a capacity back to itself, and no finite best value exists. Zero-value free items can be discarded. For bounded stock, split a quantity such as thirteen into bundles of 1, 2, 4 and 6 copies and solve a single-use problem on those bundles.

## 3 · Count combinations without counting orders

For denominations 1 and 2, how many ways make four?

Three multisets. Four ones, two ones and a two, or two twos. If order matters the middle group alone gives three sequences, for five sequences overall.

| Allowed coins | 0 | 1 | 2 | 3 | 4 |
| --- | --- | --- | --- | --- | --- |
| None | 1 | 0 | 0 | 0 | 0 |
| 1 | 1 | 1 | 1 | 1 | 1 |
| 1 and 2 | 1 | 1 | 2 | 2 | 3 |

Generating all sequences and sorting each receipt after the fact creates duplicates. They come from making the final coin the outer decision for every amount.

Initialize ways[0] to one. For each denomination, scan amounts upwards and add the count from one coin less. After type i every combination uses only the first i types. All copies of the new coin enter in that fixed order.

```pseudo
ways[0] = 1 and all other counts = 0
for coin in denominations
    for sum from coin up through target
        ways[sum] += ways[sum - coin]
        reduce modulo 1000007
```

After processing a type, ways[s] counts multisets using only types seen so far. Taking a coin extends the same row at s−coin. The type order gives each multiset one representation. O(nA) time and O(A) space.

> [!worked] Count multisets in detail
> Use coins 2 and 3 at target six. The only combinations are 2+2+2 and 3+3. Target five distinguishes order better. There is one combination but two sequences. Include both tests so that an accidental reversal of the loops cannot pass on an uninformative target.

## 4 · Meet each exact appetite

Two guests each want two units of food. One unsplittable dish supplies four. Can you serve both?

No. The combined requirement is four but neither guest can accept that dish. Each appetite must be met separately.

| Fill | 0 | 1 | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- | --- |
| Dish 2 costs 3 | 0 | ∞ | 3 | ∞ | 6 | ∞ |
| Add 3 costs 5 | 0 | ∞ | 3 | 5 | 6 | 8 |

Solving an independent unbounded problem for every guest repeats work when the menu is identical.

Compute minimum cost for every exact fill up to the largest appetite. Only fill zero starts at cost zero. For each dish scan upwards and minimize. Add the table entries for the requested appetites, returning −1 if any is unreachable.

```pseudo
cost[0] = 0 and positive fills = infinity
for each dish
    for fill from dish size through largest need
        minimize cost using the smaller exact fill
reject if any requested cost is infinity
return sum of the requested costs
```

A last dish of fill f extends an exact solution for t−f. Infinity protects impossible remainders. Sum separate answers because dishes cannot be shared. O(types × max need + guests) time and O(max need + 1) extra space.

> [!worked] Meet an exact need in detail
> The same menu serves guests requiring 4, 5 and 4 for 6 + 8 + 6 = 20. Serving a single guest requiring 13 could use a different assortment. If stock were limited, even two individually feasible orders could compete for the same dish. Independence relies on unlimited supply.

## Design lab · Recover a packing receipt

A mobile clinic chooses from kits A, B and C. They weigh 2, 3 and 4 units and are worth 4, 5 and 7 points. Each is unique. The vehicle holds six units. A score without a packing list is difficult for the driver to use.

| Available kits | 0 | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|---|
| None | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| A | 0 | 0 | 4 | 4 | 4 | 4 | 4 |
| A, B | 0 | 0 | 4 | 5 | 5 | 9 | 9 |
| A, B, C | 0 | 0 | 4 | 5 | 7 | 9 | 11 |

At row C and capacity six the score exceeds the nine above it, so take C and move to row B with capacity two. At B the current four equals the four above, so skip B. At A the score drops to zero without it. Take A. Replaying gives total weight six and value eleven.

```mermaid
flowchart TD
  A["C at 6|score 11"]:::blue --> B["Take C|2 left"]:::green
  B --> C["Skip B|still 2"]:::grey
  C --> D["Take A|0 left"]:::green
```
Figure: Walking backward through the item rows produces the receipt C, A.

```pseudo
remaining = capacity
for row from last item down to first
    if table[row, remaining] equals table[row-1, remaining]
        skip this item
    otherwise
        record this item
        remaining -= its weight
reverse the recorded list
```

### What if there are ties?

Add kit D with weight six and value eleven. The optimal score remains eleven. The skip-on-equality policy gives A and C. If the clinic also wants the fewest packages, store the count with the value and prefer smaller counts on equal scores. That change makes D the winner.

> [!mistakes] A rolling parent pointer can go stale
> A single row stores the newest score at each capacity. Its predecessor capacity may later be overwritten by another choice. Reconstruct from a full table or save immutable decision records. Check that no physical item occurs twice.

### Price the storage

For 100 items and capacity 10,000, a full table holds 1,010,101 cells including borders. At eight bytes per score that is 8,080,808 bytes before container overhead. A rolling row uses 10,001 scores. Choose the representation after deciding whether the caller needs a witness.

## Practice workbook

For each problem, predict the result on paper. Change one constraint and check whether the same state still works.

### Longest Common Subsequence

Return the length of the longest common subsequence of the strings a and b: the longest sequence of characters that appears in both, in the same order, though not necessarily next to each other.

ACE survives inside ABCDE. For abc and bac the optimum length is two. Both ac and bc are witnesses. Check order inside each source before accepting either.

**Watch for** — Requiring contiguity. A match extends the diagonal by one.

### Edit Distance

One edit is: inserting a character anywhere, deleting a character, or replacing a character with a different one.

One replacement turns cat into cut. Changing kitten to sitting takes three edits. Replace k with s, replace e with i and append g. Length difference alone gives a weaker lower bound of one.

**Watch for** — Making empty prefixes free. Use insertion, deletion and substitution costs.

### Regular Expression Match

Use full-string wildcard matching. A question mark matches exactly one character and a star matches any sequence, even empty. All other characters are literal lowercase letters. This exercise uses glob rules. Both strings may be empty and have length at most 500. Return a boolean.

a*b matches ab and axxb. For an empty text, two stars match while star followed by question mark fails. A trailing required character cannot disappear.

**Watch for** — Mixing glob and regex syntax. A wildcard star can skip one token.

### Distinct Subsequences

How many selections of increasing source indices spell target? Equal letters at different positions are separate choices. Return the exact count. Each string contains up to 200 lowercase letters. An empty target has one selection.

Three copies of a supply three pairs. For source babgbag and target bag the first b can lead to three selections, the second b to one and the last b to one. Total five.

**Watch for** — Reusing one source character. Update target positions from right to left.

### Repeating Subsequence

Return True if two equal subsequences of length at least two exist with different source indices at every corresponding position. A position may appear at different offsets in the two subsequences. Up to 500 lowercase letters.

aaa contains two shifted copies of aa. The two witnesses use positions (0,1) and (1,2). The shared position has a different offset in each. Demanding entirely disjoint sets would change the problem.

**Watch for** — Matching a character to itself. Use LCS with equal positions forbidden.

## Implementation challenge

Build two versions of a cargo planner. Run them on the same item list under single-copy and unlimited inventory. Print a receipt and verify the counts, weight and value. Include a case where unused capacity is optimal and a separate case where an exact fill is impossible.

### Review checklist

| Task | Technique | Watch for |
|---|---|---|
| Pack each item at most once | Read the previous row | Spending one kit twice |
| Allow repeated purchases | Reuse the current row | Keeping a descending sweep |
| Count combinations without counting orders | Count multisets | Counting every order |
| Meet each exact appetite | Meet an exact need | Pooling separate appetites |

## Practice with explanations

**1. What does a standard at-most knapsack cell store?**

Best value within capacity. Feasible loads can leave capacity unused.

**2. The same type can be reused. Best value now?**

8. Two copies fit exactly.

**3. Which way permits unlimited copies?**

Up. The take branch may read a smaller state already updated by this type.

**4. Capacity 4 with items (3,5),(2,3),(2,3). Best single-use value?**

6. Both lighter items fit together.

**5. Which initial exact costs are unreachable before any dish?**

All positive fills. No positive amount can be supplied yet.

**6. What is a packet of four candies worth at three sweetness units each?**

12. The value includes every candy in the packet.

**7. Which loop belongs outside when counting coin combinations?**

Denominations. Each combination then has a fixed type order.

**8. What seeds a coin combination table at amount zero?**

One empty choice. The first coin extends the empty multiset.

## Key terms

- **Capacity** — An upper bound on the weight a solution may use.
- **Unbounded choice** — A type may be selected any number of times while it fits.
- **Loop order** — The sequence in which types and amounts become available.
- **Unreachable state** — A target for which no legal combination has been found.

## Interview questions

### Why does value per unit fail here? {basic}

Capacity four and items (3,5), (2,3), (2,3) expose the problem. The first ratio is higher but leaves a useless unit. Two smaller items earn six. Indivisible choices prevent the usual fractional exchange.

### Do we need to fill every space? {tricky}

No. The zero initialization permits unused capacity. For an exact weight target initialize all positive weights to unreachable and allow transitions only from reachable states.

### Why reduce after adding instead of before comparing? {scenario}

This is a counting problem. Modular addition preserves the final residue, so intermediate reduction is safe. In a maximum-value problem, reducing the scores could reverse their ordering.

### What if someone is content with at least their target? {scenario}

Overshooting becomes legal. Clamp fill to the target or consider larger totals before selecting the cheapest. The exact-fill answer can then be too expensive or incorrectly impossible.

## Debugging clinic · A second copy appeared

A warehouse holds a single two-kilogram kit worth four points. A four-kilogram bag somehow earns eight. Log the source of each update for the first item.

| Capacity | Forward scan | Backward scan |
|---|---|---|
| 2 | 0 + 4 | 0 + 4 |
| 3 | 0 + 4 | 0 + 4 |
| 4 | 4 + 4 | 0 + 4 |

The table lists capacities in numeric order. The backward scan visits the last line first. At capacity four it reads the old value at two, before two has received the kit. A forward scan has already taken it.

**Regression test.** Add a second physical copy. Eight is now legal even with descending scans. A fix that removes all equal weights would fail this case.

> [!cheat]
> - **Read the previous row** — Scan capacities downward for single use.
> - **Reuse the current row** — Scan capacities upward to allow another copy.
> - **Count multisets** — Process types outside and amounts upward.
> - **Meet an exact need** — Only zero fill is initially reachable.
