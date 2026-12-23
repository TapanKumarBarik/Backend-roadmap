# Backtracking 1
*How many ways can a customer build a bundle?*

> [!oneline] Backtracking tries one choice, explores what follows and restores the state before the next choice. Define whether order matters, whether a position can be reused and exactly when a partial answer becomes a result.

## Give every item a decision

A shop offers a mug, a notebook and a pen. Choosing a mug and a pen gives the same bundle whichever one goes into the basket first. Printing their names on a gift card is different. The order matters. That small change alters which choices the next recursive call may make.

```mermaid
flowchart TD
  A["Start empty"]:::blue --> B["Skip mug"]:::blue
  A --> C["Take mug"]:::blue
  B --> D["Nothing"]:::green
  B --> E["Pen"]:::green
  C --> F["Mug"]:::green
  C --> G["Mug and pen"]:::green
```
Figure: Each physical item receives one yes or no decision. Each root-to-leaf path is unique.

## 1 · Enumerate the baskets

A mug costs 2 and a pen costs 3. If buying nothing is allowed, how many baskets exist?

Four. They are [], [2], [3] and [2,3]. Buying the pen before the mug does not create another basket.

| Current path | Next index | Saved copy | Return to |
| --- | --- | --- | --- |
| empty | 0 | [] | finish |
| 2 | 1 | [2] | empty |
| 2 then 3 | 2 | [2,3] | 2 |
| 3 | 2 | [3] | empty |

Generating every possible order then discarding repeated baskets creates unnecessary work. For n distinct items the full basket alone would appear n! times.

At the top of each call save a copy of the current basket. Loop from the first unused index. Take one item, recurse starting just after it, then pop it. This visits the same subsets as a tree of take-or-skip decisions, with no need to remember rejected items.

```pseudo
visit(start)
    emit a copy of path
    for i from start to n - 1
        append items[i]
        visit(i + 1)
        remove the last item
```

There are 2^n subsets. Copying them takes O(n·2^n) time, with O(n) working space beyond the answers.

> [!worked] Next index in detail
> In the set of n distinct items, a particular item appears in exactly half of all subsets because every choice of the other n−1 items pairs a version with and without it. The output therefore stores n times 2^(n−1) item references for n positive. A complexity estimate counting only function calls misses this copying cost.

## 2 · Arrange a delivery route

Two stops A and B are mandatory. How many valid visit orders are there? What changes with C?

There are AB and BA. With three stops there are three first choices, then two choices, then one. Six orders.

| Depth | Path | Choices still available |
| --- | --- | --- |
| 0 | empty | A B C |
| 1 | B | A C |
| 2 | B A | C |
| 3 | B A C | none |
| 2 | B C | A |

Taking all n choices at every level creates n^n strings. Most repeat a stop and omit another.

Mark each input position while it is on the path. The next call may pick any unused position, including earlier indices. Emit only at depth n. After returning, pop the last stop and clear its mark.

```pseudo
arrange()
    if path length equals n then emit copy and return
    for each unused position i
        mark i and append its value
        arrange()
        pop and unmark i
```

The n! orders each need n entries. Writing them takes O(n·n!) time. The used flags and active stack need O(n) extra space.

> [!worked] Used flags in detail
> A route planner needs only the cheapest order. Carry a running cost and compare completed routes with the current best. For nonnegative travel costs a partial route already exceeding the best can stop. That pruning is invalid if a later stop can subtract cost. For enumeration, writing every result alone takes Θ(n·n!) time.

## 3 · Allow a price to repeat

With prices 2, 3 and 5 and a budget of 8, which exact bundles exist when the stock is unlimited?

[2,2,2,2], [2,3,3] and [3,5]. Reordering a receipt creates no additional bundle.

| Path | Residual | Next candidates |
| --- | --- | --- |
| empty | 8 | 2 3 5 |
| 2 | 6 | 2 3 5 |
| 2 3 | 3 | 3 |
| 2 3 3 | 0 | emit |
| 3 | 5 | 3 5 |
| 3 5 | 0 | emit |

One branch per possible next price generates 3,5 and 5,3 separately. A set can remove duplicates only after paying for both searches.

Sort distinct positive prices. Keep the next index at i after choosing price i, allowing another copy while preventing return to a cheaper item. Subtract the price. A zero residual emits a copy. When the next price exceeds the residual every later price is also too large.

```pseudo
search(start, left)
    if left equals 0 emit copy and return
    for i from start while price[i] fits
        choose price[i]
        search(i, left - price[i])
        undo choice
```

For smallest candidate m and target T the maximum depth is floor(T/m). Search time can be exponential. Path storage grows with this depth.

> [!worked] Reuse index in detail
> If the smallest price is m and the budget T, depth is at most floor(T/m). A loose bound for d distinct prices is a tree with d branches at each level. A zero price removes the decreasing measure. A negative price could enlarge the residual. This template needs strictly positive reusable candidates.

## 4 · Respect physical stock

Stock contains prices 1, 1, 2 and 3. Can a receipt totaling 3 use two 1s? How many distinct receipts exist?

Two 1s total only 2 and there is no third 1. The answers are [1,2] and [3]. Either physical 1 can supply the first receipt.

| At target 2 | Start | Candidate | Action |
| --- | --- | --- | --- |
| Root | 0 | first 1 | take |
| Child | 1 | second 1 | take and emit |
| Root | 0 | second 1 | skip sibling |
| Root | 0 | 2 | emit |

Enumerate every subset of positions and insert its sorted price list into a set. This works but even twenty equal items create over a million index subsets.

After taking position i move to i+1. Skip a duplicate only when i is beyond the first index of this call and the previous value equals the current one. A child call may legally start on the second copy.

```pseudo
sort stock
for i from start to end
    skip if i exceeds start and value equals previous
    break when value exceeds residual
    take item and search from i + 1
    restore path
```

Every recursive call owns a suffix. Choosing the first available copy leaves the largest possible suffix for a given value. Later equal choices at the same depth would repeat its results. O(n·2^n) worst-case time, O(n) working space beyond results.

> [!worked] Skip siblings in detail
> For [1,1,1,2,2] and target 4 there are two value answers. The receipt [1,1,2] has three choices of the pair of 1s and two choices of the 2, giving six positional ways. The receipt [2,2] has one. Skipping equal siblings is correct only when the requested objects are value combinations.

## 5 · Count selections within a budget

Choose two positions from 500, 500, 600 with sum at most 1000. How many qualify?

Only the pair of 500s. Equality is legal. With three copies of 500 there would be three qualifying pairs of positions.

| Call | Need | Budget | Outcome |
| --- | --- | --- | --- |
| Start | 2 | 1000 | split |
| First 500 chosen | 1 | 500 | split |
| Both 500s chosen | 0 | 0 | count one |
| 500 and 600 | 0 | −100 | reject |

Generate a list of every subset and then test its size and sum. Most results have the wrong length and storing them is unnecessary.

Carry an index, a number of remaining picks and a remaining budget. A negative budget or too few remaining positions yields zero. If the picks are complete return one. Add the counts from taking and skipping the current position.

```pseudo
count(i, need, budget)
    if over budget or too few positions return 0
    if need equals 0 return 1
    take = count(i + 1, need - 1, budget - a[i])
    return take + count(i + 1, need, budget)
```

Every index set makes one sequence of take and skip decisions. Overspending is irreversible because inputs are nonnegative. Returning one immediately when no picks remain avoids counting ignored suffixes repeatedly. O(2^n) time and O(n) stack space.

> [!worked] Take or skip in detail
> With twenty identical zeroes, choosing ten positions yields 184,756 answers. Materializing them wastes memory. The recursion can cache calls by index, need and remaining budget. Two paths with equal triples have identical suffixes to inspect. Summing the cached counts still counts distinct prefixes correctly.

## 6 · Reject a broken adjacency

Try arranging 1, 17 and 8 so adjacent sums are squares. Which value must be in the middle?

8. The sums 1 + 8 and 8 + 17 are 9 and 25. The sum 18 is invalid, so 1 and 17 cannot touch. Two orders survive.

| Last | Candidate | Sum | Action |
| --- | --- | --- | --- |
| 1 | 17 | 18 | reject |
| 1 | 8 | 9 | take |
| 8 | 17 | 25 | complete |
| 17 | 8 | 25 | take |
| 8 | 1 | 9 | complete |

Enumerate all permutations and scan every adjacent pair. An invalid first pair then repeats for every arrangement of the suffix.

Store remaining counts per value. At each extension test only the sum of the last value and the new one. Try each distinct value with positive count, decrement before entering and restore after returning.

```pseudo
extend(last)
    if no values remain return 1
    for each available value x
        skip if last exists and last + x is not a square
        consume x and add extend(x) to total
        restore x
    return total
```

Only the new adjacent pair changes on extension. Iterate distinct remaining values and restore each frequency on return. A full path is a unique value sequence. Worst-case O(n·n!) time with O(n) working space.

> [!worked] Last value in detail
> For [2,2,2], every adjacent sum is four but only one value permutation exists. Position-based branching would count six. For repeated queries, precompute allowed neighbors among distinct values including self-loops. A self-loop still requires a remaining copy. Use an exact integer square test.

## 7 · Expand a phone keypad

Digit 2 offers abc and 7 offers pqrs. How many strings appear? Which comes after as?

Twelve. After ap, aq, ar, as the first character changes and the next string is bp.

| Digit | Group | Prefix count |
| --- | --- | --- |
| 2 | a b c | 3 |
| 7 | p q r s | 12 |
| 0 | 0 | 12 |

Build a new list of strings for every digit by appending each letter to every existing prefix. It works but keeps a whole intermediate layer.

Use depth as the digit index. Append each possible character in order, visit the next digit and remove the character. Keep 0 and 1 literal under this keypad contract. Empty input has no requested phone words.

```pseudo
if input empty return empty list
visit(index)
    if all digits used emit joined path and return
    for letter mapped from this digit
        append letter and visit(index + 1)
        pop letter
```

The choices form a Cartesian product. Increasing letter order gives lexicographic output because all strings have equal length. For P emitted strings of length n the cost is O(nP), with O(n) path storage.

> [!worked] Digit index in detail
> For seven digits all drawn from 7 and 9 the result contains 4^7 = 16,384 strings, or 114,688 characters before object overhead. A generator that yields one completed string at a time can reduce peak memory when the consumer stops after a few matches. Building all strings still costs their total length.

## Design lab · How many receipts really exist?

A warehouse holds two one-unit vouchers, a two-unit voucher and a three-unit voucher. A customer wants to spend exactly three. The checkout screen shows value combinations, while inventory reconciliation counts physical ways to supply them. Label the two copies A and B for the inventory team.

```mermaid
flowchart TD
  A["Budget 3"]:::blue --> B["Choose 1A"]:::blue
  A --> C["Choose 1B"]:::blue
  A --> D["Choose 3"]:::green
  B --> E["Choose 2|receipt 1,2"]:::green
  C --> F["Choose 2|receipt 1,2"]:::green
```
Figure: Three physical selections collapse to two receipts. Only successful paths are shown.

### Write the contract before the recursion

| Customer asks for | State to keep | Result on this stock |
|---|---|---|
| Unique receipts | Start and residual | Two |
| Physical selections | Index and residual | Three |
| Ordered value sequences | Counts and residual | Three |
| Reusable value combinations | Current index and residual | Three |

Ordered sequences are [1,2], [2,1] and [3]. Reusable combinations are [1,1,1], [1,2] and [3]. Their counts agree by accident. A test that checks only the length would miss the error. Compare normalized contents and separately verify there are no duplicate rows.

### Count without constructing receipts

Let ways(i,t) be the number of index selections from position i onward totaling t. Take or skip position i. With strictly positive prices a zero residual has exactly one completion. Cache the pair (i,t) after computing it. The two different prefixes that used A or B can still share later suffix work.

```pseudo
ways(i, t)
    if t equals 0 return 1
    if t negative or i equals n return 0
    if memo contains (i, t) return memo[i, t]
    answer = ways(i + 1, t) + ways(i + 1, t - price[i])
    memo[i, t] = answer
    return answer
```

At most (n+1)(T+1) nonnegative states exist for integer target T. This is helpful for modest budgets. A target of a billion makes a dense table expensive even when few states are reachable. Use a sparse cache or enumerate a small stock directly.

> [!mistakes] Do not memoize a mutable answer list under the residual alone
> Two calls with the same budget can permit different suffixes. Two calls sharing a valid suffix can also have different prefixes. Cache a count or a collection of suffixes independent of the caller’s path.

## Trace the return, not just the descent

With unlimited prices 2 and 3, target 7, the first branch consumes three copies of 2 and leaves one unit. That call has no candidates. It returns to a path of two copies, where 3 is still available.

```mermaid
flowchart TD
  R["7 left"]:::blue --> A["Take 2|5 left"]:::blue
  A --> B["Take 2|3 left"]:::blue
  B --> C["Take 2|1 left"]:::grey
  B --> D["Take 3|0 left"]:::green
  A --> E["Take 3|2 left"]:::grey
  R --> F["Take 3|4 left"]:::grey
```
Figure: The successful path shares its first two choices with a failed branch.

| Event | Path | Residual | First legal price |
|---|---|---|---|
| Enter | 2, 2 | 3 | 2 |
| Take | 2, 2, 2 | 1 | 2 |
| Undo | 2, 2 | 3 | 2 |
| Advance | 2, 2, 3 | 0 | 3 |
| Copy and undo | 2, 2 | 3 | 3 |

To debug an implementation, record the length of the path before a child call. Verify that the same length and contents return after its undo. A residual passed as a number is local to the call, while the shared path is mutable. This difference explains why the caller pops a value but need not add a price back when it passed a freshly computed residual.

## Implementation challenge

Build a bundle generator for items priced 2, 3 and 5. Ask for every bundle totaling 8 with and without restocking. Add a second item priced 3. Display unique receipts and separately count the ways to fill each receipt from physical stock. Explain why the two counts can differ.

### Review checklist

| Task | Technique | Watch for |
|---|---|---|
| Enumerate the baskets | Next index | Saving a mutable path |
| Arrange a delivery route | Used flags | Forgetting to clear a mark |
| Allow a price to repeat | Reuse index | Allowing a zero price |
| Respect physical stock | Skip siblings | Discarding all copies of a price |
| Count selections within a budget | Take or skip | Accepting an overspent final pick |
| Reject a broken adjacency | Last value | Counting identical copies separately |
| Expand a phone keypad | Digit index | Dropping literal digits |

## Practice with explanations

**1. How many subsets have five distinct items?**

32. Each item has two independent decisions.

**2. Why copy a path when emitting it?**

Later pops mutate the same list. The saved result needs independent storage.

**3. Which positions are legal after a permutation chooses index 2?**

All unused positions. Order matters, so a smaller unused index can still follow.

**4. What threatens termination with unlimited reuse?**

A zero candidate. Taking zero leaves both the residual and the available choices unchanged.

**5. Which receipt works for stock [2,2] and target 4?**

[2,2]. Each physical copy may be taken once.

**6. Choose two positions from three copies of 500. How many sums are at most 1000?**

3. Each of the three pairs uses distinct indices and reaches the inclusive limit.

**7. What is the only possible middle in a squareful ordering of 1, 8, 17?**

8. The other two sum to 18, which is not square.

**8. How many keypad results does 79 produce?**

16. Both digits supply four choices.

## Key terms

- **Search node** — One partial choice together with the options that remain.
- **Used set** — Positions already present in the current ordering.
- **Residual target** — The amount left after paying for the current choices.
- **Sibling duplicate** — An equal candidate already considered by the same call.
- **Pruning** — Stopping a branch after proving no descendant can qualify.
- **Local constraint** — A condition that can be checked as soon as a choice is made.
- **Cartesian product** — One selection from each independent group.

## Interview questions

### Why does saving the path itself break the result? {basic}

Every saved entry would reference the same mutable list. Later pops change all earlier entries. After the search the shared path is empty. Copy the container when emitting an answer.

### What is the result for no stops? {tricky}

There is one ordering of no stops, the empty ordering. Returning a list containing the empty path keeps the recurrence valid when the last remaining stop is removed.

### Why can a sorted search break instead of continue? {scenario}

Once a candidate is larger than the remaining target every later candidate is at least as large. Without sorting only that single candidate can be rejected.

### Why does skipping all adjacent equals fail? {scenario}

It rejects a second copy even in a child call where using it is legitimate. For stock [2,2] and target 4 the only valid receipt would disappear.

### Which base case must come first? {scenario}

Reject a negative budget before accepting zero remaining picks. Otherwise the last choice can overspend and still count. With negative input prices the entire early overspend test would need revision.

### Is the last value enough for memoization? {scenario}

No. Two paths can end at the same value and leave different choices. Include the remaining frequency tuple, in a fixed value order, together with the last value.

### How could a dictionary cut the search short? {scenario}

Walk a trie alongside the keypad search. If the next letter has no child, that prefix cannot form a stored word. At the final digit require a terminal node.

> [!cheat]
> - **Next index** — Emit on entry and advance past the chosen position.
> - **Used flags** — Consider every remaining position.
> - **Reuse index** — Repeat this index while the residual falls.
> - **Skip siblings** — Consume a position and skip equivalent siblings.
> - **Take or skip** — Count index sets with a remaining budget.
> - **Last value** — Check each new adjacent sum immediately.
> - **Digit index** — Use one recursion level per digit.
