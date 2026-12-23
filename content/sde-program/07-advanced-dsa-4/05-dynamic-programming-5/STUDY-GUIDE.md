# Dynamic Programming 5
*What does the best ending let you do next?*

> [!oneline] Compress a state only when you can explain why every future extension remains possible. For ordered sequences smaller tails dominate. For a small value range, lighter loads dominate. Other problems need an entire interval.

## How much history should you keep?

A monitoring dashboard receives latency samples 3, 1, 5, 2, 6. The longest strictly increasing trend has length three. Two trends of equal length can leave very different options for tomorrow. Keep the ending that makes the next step easiest.

```mermaid
flowchart TD
  A["Read 2"]:::blue --> B["Old tails 1 and 5"]:::blue
  B --> C["Replace 5"]:::blue
  C --> D["New tails 1 and 2"]:::green
  D --> E["Read 6 to extend"]:::green
```
Figure: Two improves the ending of a length-two chain without increasing its length.

## 1 · Keep the smallest useful tail

After reading 3,1,5,2 should you keep [1,5] or [1,2] for a future extension?

Both have length two. Any future value above 5 is also above 2. A value such as 4 extends only the second. Keep the smaller tail.

| Read | Tails after update | Length |
| --- | --- | --- |
| 3 | 3 | 1 |
| 1 | 1 | 1 |
| 5 | 1 5 | 2 |
| 2 | 1 2 | 2 |
| 6 | 1 2 6 | 3 |

For each index i, compute the longest increasing subsequence ending there by checking all earlier j with a[j] below a[i]. This O(n²) baseline is useful for testing.

Keep sorted tails by length. For each value replace the first tail greater than or equal to it. Append only if no such tail exists. Earlier smaller tails certify that the new length can be realized. Equality replaces a tail and never creates a strictly longer chain.

```pseudo
tails = empty
for x in arrival order
    p = first tail at least x
    if p is past the end append x
    otherwise overwrite position p with x
return length of tails
```

Binary search across the tails takes O(n log n) time overall and O(n) space. Replacing an equal tail keeps the sequence strictly increasing.

> [!worked] Search minimum tails in detail
> On 2,6,8,3,4,1 the last tails array is [1,3,4]. It is not an input subsequence because 1 arrived last. A valid length-three witness is [2,3,4]. Store the input index of each tail and record its predecessor before replacing it. Follow indices from the final longest tail to recover a witness.

## 2 · Grow a palindrome around its middle

How can bbbab give a palindrome of length four when the longest uninterrupted run of b has length three?

Keep both ends and skip the a. The four selected b characters form a palindrome. A subsequence may skip a character inside its interval.

| Text | Decision | Length |
| --- | --- | --- |
| b | single | 1 |
| bb | wrap empty | 2 |
| ba | drop one | 1 |
| bab | wrap a | 3 |
| bbab | wrap ba | 3 |
| bbbab | wrap bba | 4 |

Generate every subsequence and check whether it reads the same backwards. Several branches ask for the best palindrome inside the same boundaries.

Let L(i,j) be the best length inside inclusive endpoints. A singleton gives one and an empty interior gives zero. Equal endpoints wrap an optimal interior. With different endpoints at least one must go. Try both and keep the longer result.

```pseudo
for i from last index down to zero
    L[i,i] = 1
    for j from i + 1 upward
        equal ends take 2 + L[i+1,j-1]
        different ends take max(L[i+1,j], L[i,j-1])
```

If endpoints differ no palindrome uses both. When equal, any solution using at most one endpoint can be matched or improved by wrapping an optimal interior with both. Fill shorter intervals first. O(n²) time and space.

> [!worked] Wrap matching ends in detail
> If an optimal palindrome omits both matching endpoints, adding them improves it. If it uses only the left endpoint as its first letter, replace its matching final letter by the right endpoint without losing length. The symmetric case is identical. Thus at least one optimum may use both.

## 3 · Repeat one atom in a pattern

Does the pattern a*b match b, aaab and axb?

It matches b using zero copies of a and aaab using three. It rejects axb. Here the star repeats the preceding atom. The dot matches any single character.

| Text vs a*b | empty | a | a* | a*b |
| --- | --- | --- | --- | --- |
| empty | yes | no | yes | no |
| a | no | yes | yes | no |
| aa | no | no | yes | no |
| aab | no | no | no | yes |

Trying every possible repetition length for each star creates many copies of the same remaining match. We assume a well-formed pattern of lowercase literals, dot and star, without a leading or doubled star.

Let M(i,j) mean the first i text characters match the first j pattern characters. An ordinary atom reads the diagonal. With a star, skipping the atom and star reads two columns left. If the atom matches, consuming a character reads above in the same column so the star remains active.

```pseudo
match empty text against zero repetitions
for each pair of nonempty prefixes
    if token is star
        try dropping its atom and star
        or consume a compatible letter and keep the star
    otherwise use a compatible diagonal
```

For a well-formed pattern of length n and text of length m, the table takes O(mn) time and space for positive lengths. The empty row handles atoms used zero times. A leading star or consecutive stars are outside this grammar.

> [!worked] Repeat a single atom in detail
> Pattern c*a*b matches aab. The empty row reaches both c* and c*a* without consuming text. The first two letters stay at a* and the final b moves diagonally. Under the wildcard exercise from the previous lesson the initial c is compulsory. Do not use the two star transitions interchangeably.

## 4 · Index by value when capacity is huge

A truck can hold a billion units, but the combined value of its cargo is only 300. How many entries do you need?

301 entries including value zero. Store minimum weight at each exact value. A capacity-indexed row would require over a billion.

| Exact value | 0 | 1 | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- | --- |
| Empty | 0 | ∞ | ∞ | ∞ | ∞ | ∞ |
| Weight 4 value 3 | 0 | ∞ | ∞ | 4 | ∞ | ∞ |
| Weight 3 value 2 | 0 | ∞ | 3 | 4 | ∞ | 7 |

A normal capacity table is polynomial in the numeric capacity. Changing the unit from tonnes to grams can multiply its size without changing which loads fit.

Reverse the roles. Weight zero attains value zero. Every other value begins unreachable. For each item sweep value totals downward and minimize the weight of taking or skipping it. Return the greatest value whose minimum weight is within the capacity.

```pseudo
weight[0] = 0 and all other values = infinity
for item of weight w and value v
    for score decreasing down to v
        weight[score] = min(weight[score], weight[score-v] + w)
return greatest affordable score
```

Saving the least weight at a value dominates every heavier way of attaining that value. Descending updates enforce one use. Scan for the largest affordable value. O(nV) time and O(V) space for total value V.

> [!worked] Index by exact value in detail
> For weights [6,4,3], values [4,3,2] and capacity seven, values two and three together win with five. The value-four item weighs six and leaves one unusable unit. A minimum-weight row need not be monotone because exact intermediate values can be impossible. Scan for feasibility instead of assuming a binary search applies.

## 5 · Optimize the result before the tie-break

For [1,2,3], flipping 1 and 2 gives zero. Is that the best answer?

The final sum is ideal but two flips are unnecessary. Flipping only 3 reaches the same sum. Return one.

| After processing | Sum 0 | Sum 1 | Sum 2 | Sum 3 |
| --- | --- | --- | --- | --- |
| Nothing | 0 | ∞ | ∞ | ∞ |
| 1 | 0 | 1 | ∞ | ∞ |
| 1 and 2 | 0 | 1 | 1 | 2 |
| 1,2,3 | 0 | 1 | 1 | 1 |

Try all sign assignments, reject negative totals and compare the remaining results by total first and flips second.

Flipping a subset of sum s reduces the original total by 2s. Keep s at most half the total. For each exact s record the minimum number of positions. Scan downward from half until the first reachable s. Return its count.

```pseudo
limit = floor(total divided by two)
count[0] = 0 and positive sums = infinity
for x in values
    update sums descending using 1 + count[sum-x]
return first finite count scanning from limit downward
```

A subset of sum s leaves total−2s. Restrict to s at most half the total and minimize item count for each exact s. Scan down to the first reachable sum. O(nS) time and O(S) space for total S.

> [!worked] Rank two objectives in detail
> For [2,7], the half limit is four. An ascending update invents a second 2 and marks four reachable in two flips. The only useful legal subset is the single 2, giving final sum five in one flip. This is a compact regression test for update direction.

## Design lab · Reconstruct an increasing trend

A monitoring tool reports the longest strict rise in [2,6,8,3,4,1]. Returning the final tails as a time series would put the last sample first. Keep a second array of input indices and one immutable predecessor per sample.

| Index | Value | Updated length | Previous index | Tail indices |
|---|---|---|---|---|
| 0 | 2 | 1 | none | 0 |
| 1 | 6 | 2 | 0 | 0, 1 |
| 2 | 8 | 3 | 1 | 0, 1, 2 |
| 3 | 3 | 2 | 0 | 0, 3, 2 |
| 4 | 4 | 3 | 3 | 0, 3, 4 |
| 5 | 1 | 1 | none | 5, 3, 4 |

The last tail for length three points to index four. Its predecessor is three. The predecessor of three is zero. Read those indices in reverse for [0,3,4], which gives the valid trend [2,3,4].

```mermaid
flowchart LR
  A["Index 4|value 4"]:::blue --> B["Index 3|value 3"]:::green
  B --> C["Index 0|value 2"]:::green
```
Figure: The earlier predecessor of index three stays at zero even after the minimum length-one tail moves to index five.

```pseudo
for each input index i and value x
    p = first tail slot whose value is at least x
    previous[i] = index at p-1 if p positive else missing
    replace or append x at p
    replace or append i in the parallel index array
follow previous from the last tail index and reverse the path
```

### What should a test prove?

Verify that indices rise strictly, the corresponding values rise strictly and the number of selected indices agrees with the quadratic reference. Do not require one particular trend. The first three samples [2,6,8] also form an optimum.

> [!mistakes] Smallest ending does not mean earliest ending
> Replacing an equal tail with a later equal value preserves the maximum length. It can change the returned indices. An interface promising the earliest witness needs its own tie policy and proof.

### Connect the idea to value knapsack

Two packs with identical value can have different weight. Keeping the lighter one is safe when only capacity matters. If fragile items require different storage rules, the lighter pack may be less compatible with what comes next. Dominance is valid only after comparing all relevant constraints.

## Practice workbook

For each problem, predict the result on paper. Change one constraint and check whether the same state still works.

### Cutting a Rod

A rod has length len(prices). A piece of length i earns prices[i−1]. Cut into positive integer lengths totaling the full rod, or leave it whole. Return maximum revenue. Up to 1000 nonnegative integer prices of at most 1000000.

Prices 1,5,8,9 make a four-unit rod worth ten. Two pieces of length two earn ten. One plus three earns nine. Four unit pieces earn only four. Every decomposition has a first piece, so no ordering is missed.

**Watch for** — Forgetting the whole rod. Keep the optimal revenue of the remainder.

### Coin Sum Infinite

Return the number of unordered combinations of unlimited coins totaling amount, modulo 1,000,007. Coin values are distinct positive integers. Up to 100 denominations at most 10000. Integer amount from 0 to 10000. Count the empty combination once for zero.

There are three ways to make four from 1 and 2. For target five with types 1, 2 and 5, either take the five or use zero, one or two twos with ones. The answer is four.

**Watch for** — Counting every order. Process types outside and amounts upward.

### 0-1 Knapsack II

Each item may be taken once. Return the maximum total value within capacity. Up to 100 items with integer weights in [1,10^9] and values in [1,100]. The two arrays have equal length. Integer capacity from 0 to 10^12. Avoid a table indexed by capacity.

Total value forty needs forty-one cells. With weights [2,8], equal values [3,3] and capacity four, value three is attainable at weight two. Using the lighter item twice would incorrectly claim six.

**Watch for** — Allocating one cell per huge capacity. Keep the lightest load at each value.

### Flip Array

Negate a subset of positions. Minimize the resulting sum subject to it remaining nonnegative. Among subsets attaining that sum return the smallest number of flipped positions. Up to 100 positive integers with total at most 20000.

Flip only the three in [1,2,3]. For [15,10,6] half the total rounds down to 15. Flipping 15 leaves one. Flipping 10 and 6 would cross zero.

**Watch for** — Using the same index twice. Maximize feasible flipped sum before minimizing picks.

### Intersecting Chords in a Circle

Arrange 2n labeled points on a circle. Pair every point with exactly one other point using straight chords. Count pairings with no interior crossings modulo 1,000,000,007. Rotations that change the pairs count separately. Integer n from 0 to 500.

Three chords give five drawings. For four chords the first partner splits the remaining three into 0+3, 1+2, 2+1 or 3+0. The counts are 5,2,2,5 for a total of fourteen.

**Watch for** — Multiplying alternatives instead of adding. Multiply independent regions and add over partners.

## Implementation challenge

Build a trend analyzer that prints the length after every sample. Compare the fast method with a quadratic reference on repeated, descending and alternating inputs. Store predecessors and return a real trend, then verify its indices and values both strictly increase.

### Review checklist

| Task | Technique | Watch for |
|---|---|---|
| Keep the smallest useful tail | Search minimum tails | Extending through equality |
| Grow a palindrome around its middle | Wrap matching ends | Confusing a subsequence with a substring |
| Repeat one atom in a pattern | Repeat a single atom | Dropping just the star |
| Index by value when capacity is huge | Index by exact value | Allocating one cell per huge capacity |
| Optimize the result before the tie-break | Rank two objectives | Using the same index twice |

## Practice with explanations

**1. What is the strict LIS length of [4,4,4]?**

1. Equal neighbors cannot extend a strict chain.

**2. After 3,1,5,2 what are the minimum tails?**

1,2. Two replaces five for length two.

**3. How fast is binary-search tails tracking for n inputs?**

O(n log n). Each element uses one search and one slot change.

**4. How long is a singleton palindrome?**

1. Its only letter mirrors itself.

**5. In the reduced regex syntax, what does dot consume?**

Exactly one character. Dot represents one atom matching any letter.

**6. How far left does skipping a regex atom and star move?**

Two columns. The optional unit contains both tokens.

**7. What belongs in an exact-value slot?**

Minimum weight. Lighter solutions allow all extensions available to heavier ones.

**8. For [1,2,3], how many flips optimally achieve zero?**

1. Flipping the three beats flipping one and two on the tie-break.

## Key terms

- **Tail** — Smallest final value seen for an increasing subsequence of a fixed length.
- **Interval** — A contiguous range of input positions describing a smaller problem.
- **Atom** — A literal or dot that can be followed by a repetition star.
- **Dominance** — One state makes every future choice of another state at least as feasible.
- **Secondary objective** — A preference applied only among equally good primary answers.

## Interview questions

### Which comparison gives a nondecreasing subsequence? {basic}

Replace the first tail strictly greater than the current value. Equal values can then extend the chain. For [4,4,4] the strict length is one and the nondecreasing length is three.

### Can a rolling row recover the actual palindrome? {tricky}

A row can preserve the length if you save the old interior diagonal, but it loses earlier decisions. Keep the full table for a straightforward reconstruction or recompute the choices.

### Why does the skip move go two columns left? {scenario}

The two characters form one optional unit. Moving one column left would leave its atom compulsory and reject b against a*b. A glob star stands alone, which is why its skip is only one column.

### When would you go back to weight indexing? {scenario}

Compare capacity with total value and include numeric precision. Integer weights with a small capacity can be cheaper. If both dimensions are enormous, a dense array in either direction may be unsuitable.

### Why not minimize flips before minimizing the sum? {scenario}

With positive inputs doing nothing is feasible and always uses the fewest flips. It often leaves the worst residual. The order of the objectives is part of the problem.

## Debugging clinic · A trend that never happened

An alert includes the values 1, 3, 4 for readings 2, 6, 8, 3, 4, 1. The length is correct. The alert is impossible because the only 1 is the last reading. Separate the data used for searching from the evidence needed for reporting.

| Check | Reported trend | Recovered trend |
|---|---|---|
| Values | 1, 3, 4 | 2, 3, 4 |
| Original indices | 5, 3, 4 | 0, 3, 4 |
| Strict value growth | Yes | Yes |
| Strict time order | No | Yes |

Keep each predecessor index fixed at insertion time. The reading 4 at index 4 points to the 3 at index 3. That 3 already points to index 0. A later replacement of the first tail can help a future alert, but it cannot rewrite the chain that led to index 4.

**Regression test.** Accept 2, 6, 8 as another valid optimum. Reject 1, 3, 4 even though its values grow. Tests that compare against one hard-coded sequence can reject a correct program.

> [!cheat]
> - **Search minimum tails** — Replace the first tail at least x.
> - **Wrap matching ends** — Score the shorter interior first.
> - **Repeat a single atom** — Skip the atom and its star together.
> - **Index by exact value** — Keep the lightest load at each value.
> - **Rank two objectives** — Maximize feasible flipped sum before minimizing picks.
