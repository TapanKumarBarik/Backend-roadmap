# Dynamic Programming 1
*When two different paths leave the same work*

> [!oneline] Dynamic programming gives each smaller question a precise name, solves it once and reuses the answer. Count different histories separately even when they share a future.

## Two histories, one landing

A stairwell has five steps. You can move up one or two at a time. After taking 1 then 2 you are in exactly the same place as after 2 then 1. Those are two different histories, but they face the same remaining climb. How many times should a program solve the last two steps?

```mermaid
flowchart TD
  A["S5 routes"]:::blue --> B["S4 routes"]:::blue
  A --> C["S3 routes"]:::blue
  B --> C
  B --> D["S2 routes"]:::green
  C --> D
  C --> E["S1 route"]:::green
```
Figure: The S3 subproblem appears on two branches. Compute it once and keep its answer.

## 1 · Count climbs by the last jump

Write all routes to step four before running anything. Do 1,2,1 and 2,1,1 describe different climbs?

Yes. The five routes are 1111, 112, 121, 211 and 22. Three arrive from step three and two from step two.

| Step | From one back | From two back | Ways |
| --- | --- | --- | --- |
| 0 | base | — | 1 |
| 1 | 1 | — | 1 |
| 2 | 1 | 1 | 2 |
| 3 | 2 | 1 | 3 |
| 4 | 3 | 2 | 5 |
| 5 | 5 | 3 | 8 |

A recursive call for four asks for three and two. The call for three asks for two again. This overlap grows into an exponential call tree although only five different landing numbers exist.

Define S(i) as the number of ways to reach i. The final move must come from i−1 or i−2. These cases cannot overlap because they use different last jumps. Start S(0) at one for the empty climb and S(1) at one. Add the two counts to fill each later position.

```pseudo
S[0] = S[1] = 1
for landing i from 2 through n
    S[i] = S[i-1] + S[i-2]
return S[n]
```

Every positive climb ends in exactly one of the two jump lengths. Stripping that last jump leaves a smaller climb. Both S(0) and S(1) are one. Use O(n) additions and two live counts.

> [!worked] Count by final jump in detail
> Close landing 3. The counts for landings 0 through 5 become 1, 1, 2, 0, 2, 2. Setting the closed state to zero removes every arrival there while still allowing a jump from 2 to 4. Deleting the step from the array would accidentally shorten the stairwell.

## 2 · Choose memoization or tabulation

A request for F(6) asks for F(5) and F(4). How often should F(4) actually be computed?

Once. A cache hit may happen many times. Only the first miss needs to expand both children.

| Index | Fibonacci | Stairs |
| --- | --- | --- |
| 0 | 0 | 1 |
| 1 | 1 | 1 |
| 2 | 1 | 2 |
| 3 | 2 | 3 |
| 4 | 3 | 5 |
| 5 | 5 | 8 |
| 6 | 8 | 13 |

The direct recursive definition recomputes earlier values. Drawing the calls for F(6) gives 25 calls when both base cases count as calls. Only seven distinct arguments appear.

Top-down memoization checks the cache before recursing. Bottom-up tabulation starts at F(0)=0 and F(1)=1 and visits increasing indices. A rolling pair is enough if only the final value matters. Compare its starting pair with the staircase pair.

```pseudo
F(i)
    if cached return the stored value
    if i below 2 then answer = i
    otherwise answer = F(i-1) + F(i-2)
    cache answer for i
    return answer
```

Before iteration i the pair holds F(i) and F(i+1). Replacing it by the second value and the sum advances the invariant once. O(n) additions and two live integers. Exact values grow in bit length.

> [!worked] Advance a pair in detail
> For F(6), a memoized depth-first walk that caches even the bases makes seven first visits and four repeated calls. Its longest call chain still grows with n. Rolling evaluation avoids the stack. Both perform a linear number of additions. Exact Fibonacci values grow, so counting additions differs from measuring bit operations.

## 3 · Replace a greedy guess with a minimum

For 12, taking 9 leaves three ones. Can you do better?

Three copies of 4 suffice. No pair of squares from 1, 4 and 9 sums to 12. The optimum is three.

| Last square | Remainder | Best remainder | Total |
| --- | --- | --- | --- |
| 1 | 11 | 3 | 4 |
| 4 | 8 | 2 | 3 |
| 9 | 3 | 3 | 4 |

Trying every sequence of squares explores the same remainders repeatedly. Always choosing the largest square is faster but already loses at 12.

Let best[s] be the minimum number of squares that add to s. Try every legal final square q and take the smallest of 1 + best[s−q]. If a chosen remainder used too many pieces, replacing it by a cheaper solution would improve the whole answer. This is the optimal-substructure argument.

```pseudo
best[0] = 0
for s from 1 through n
    best[s] = s
    for each positive square q at most s
        best[s] = min(best[s], 1 + best[s-q])
```

Each candidate removes one square and leaves an optimally solved remainder. Ones always give a feasible upper bound. O(n√n) time, O(n) space.

> [!worked] Minimize across squares in detail
> To print a decomposition, store the square that wins each comparison. Starting at 13 a winning choice of 4 leaves 9, which leaves zero. Choosing 9 first is equally valid. Compare the number of pieces and their sum in tests instead of requiring a particular ordering.

## 4 · Read a message with ambiguous boundaries

A text message contains 226. How many ways can it be read? What breaks in 206?

226 permits 2·2·6, 22·6 and 2·26. In 206 only 20·6 works because neither 0 nor 06 is a code.

| Prefix | One digit | Two digits | Ways |
| --- | --- | --- | --- |
| empty | base | — | 1 |
| 2 | 1 | — | 1 |
| 22 | 1 | 1 | 2 |
| 226 | 2 | 1 | 3 |

Splitting at every possible gap generates a large collection of invalid strings. In particular an isolated zero makes a branch fail immediately.

Count decodings of the first i characters. Add the previous count only for a nonzero final digit. Add the count two places back only if the final pair lies from 10 through 26. Keep the input as text so leading zeroes cannot vanish.

```pseudo
ways[0] = 1
for each prefix length i
    ways[i] = 0
    if final digit valid add ways[i-1]
    if final pair valid add ways[i-2]
    reduce the sum by the required modulus
```

A final nonzero digit extends every valid shorter prefix. A legal final pair extends the prefix two places back. Those groups cannot overlap. The empty prefix contributes one. O(n) time and O(1) space.

> [!worked] Validate a suffix in detail
> For 11106 the table is 1, 1, 2, 3, 2, 2 including the empty prefix. Appending 0 forces the preceding 1 to join it. The final 6 can stand alone but 06 cannot form a second choice. The two complete readings are 1·1·10·6 and 11·10·6.

## 5 · Compress a two-row choice

In a two-row board with top row 8,9,8 and bottom row 0,0,0, should you take 9?

No. Taking the outside eights gives 16. The middle choice would block both neighbors.

| Column | Best cell | Skip | Take | Best |
| --- | --- | --- | --- | --- |
| 0 | 8 | 0 | 8 | 8 |
| 1 | 9 | 8 | 9 | 9 |
| 2 | 8 | 9 | 16 | 16 |

An exhaustive search tries each cell and checks all adjacent pairs. That ignores a useful fact about this two-row board.

Vertical conflicts allow at most one pick per column. Horizontal and diagonal conflicts then block the entire next column. Replace a column by its larger value. Either skip it or take it and add the best result from two columns back. Start at zero because an empty selection is allowed.

```pseudo
older = previous = 0
for each column
    take = older + larger cell
    current = max(previous, take)
    older, previous = previous, current
return previous
```

A chosen cell blocks its entire column and both neighboring columns. Either skip the column or take its better value plus the optimum two columns back. O(n) time and O(1) space.

> [!worked] Skip or take a column in detail
> Remove the diagonal restriction. On columns (8,1) and (1,9) the picks 8 and 9 are now compatible. The old compression returns 9 instead of 17. A correct state remembers whether the previous column chose the upper cell, the lower cell or neither.

## Design lab · The third jump changes the state

A fitness app awards a bonus for landing exactly on step six. One- and two-step moves are legal. A user may spend a single boost to jump three. How many climbs reach six without using a second boost?

### Try a state that is too small

At position three compare the histories 1,1,1 and 3. The first can still jump straight to six. The second cannot. A table indexed only by position merges these two histories even though their future moves differ. One extra bit separates them.

```mermaid
flowchart TD
  A["Start|boost available"]:::blue --> B["Step 3|three singles"]:::green
  A --> C["Step 3|boost spent"]:::grey
  B --> D["Jump 3|reach 6"]:::green
  C --> E["Only 1 or 2|no second boost"]:::grey
```
Figure: Equal landing numbers need different states when their remaining actions differ.

Let A(i) count climbs with no boost used. B(i) counts climbs with exactly one boost used. A follows the staircase rule. A climb counted by B either used the boost earlier and ends in one or two, or uses the boost as its final jump. This gives B(i) = B(i−1) + B(i−2) + A(i−3). Negative subscripts contribute zero.

| Landing | A | B | Either |
|---|---|---|---|
| 0 | 1 | 0 | 1 |
| 1 | 1 | 0 | 1 |
| 2 | 2 | 0 | 2 |
| 3 | 3 | 1 | 4 |
| 4 | 5 | 2 | 7 |
| 5 | 8 | 5 | 13 |
| 6 | 13 | 10 | 23 |

### Verify with a second argument

A climb using one boost has three units left for ordinary jumps. Three ones allow four insertion positions for the boost. The orders 1,2 and 2,1 each allow three positions. That makes ten boosted routes. Add the thirteen ordinary routes to obtain 23.

> [!mistakes] At most once versus exactly once
> The table can answer either question. Return B(6) for exactly one boost and A(6) + B(6) when spending the boost is optional. Check the return expression as carefully as the update.

### Remove a blocked landing

If step three is closed, set A(3) and B(3) to zero. A three-unit leap may still cross that step. The remaining A values for 4, 5, 6 become 2, 2, 4. The corresponding B values become 1, 3, 4. The answer is eight. A route generator should reject visits to the closed landing while permitting jumps over it.

## Practice workbook

For each problem, predict the result on paper. Change one constraint and check whether the same state still works.

### Dice throw

Roll a standard six-sided die any number of times. Count ordered sequences with sum exactly target, modulo 1,000,000,007. The empty sequence scores zero. 0 ≤ target ≤ 100000.

Three can be made in four ordered ways. Seven is the first total where a single roll is missing. The count is 32 + 16 + 8 + 4 + 2 + 1 = 63.

**Watch for** — Treating different roll orders as one. A final face determines its predecessor.

### Let's Party

Split n distinct people into singles and unordered pairs. The order of groups does not matter. Return the number of arrangements modulo 10003. The empty group has one arrangement. 0 ≤ n ≤ 100000.

Three guests form four arrangements. For four guests there is one all-single grouping, six with exactly one pair and three with two pairs. The total is ten.

**Watch for** — Counting both orders of a pair. Pair the distinguished guest in i−1 ways.

### Stairs

Count ordered ways to reach stair n from ground level with steps of length 1 or 2. Staying at ground counts as one way. Return the exact integer for 0 ≤ n ≤ 500.

One or two steps make five paths to four. Close step two on a three-step staircase. Only the path 1 then 2 survives.

**Watch for** — Adding paths through a closed landing. Split histories by last move, then cache.

### Fibonacci Number

Return the exact Fibonacci number at index n. Index zero is 0 and index one is 1. Each later value is the sum of its two predecessors. 0 ≤ n ≤ 1000.

F(10) is 55. A cache of the last two answers suffices for a forward scan. Random requests for earlier indices need retained entries or recomputation.

**Watch for** — Confusing index zero with stair zero. Write the two starting values first.

### Minimum Number of Squares

Return the smallest number of positive perfect squares summing to n. Repetitions are allowed. Return 0 for zero. 0 ≤ n ≤ 10000.

13 needs 9 and 4. For 7 the best sum is 4 + 1 + 1 + 1. Try three squares and the only candidates are ones and fours. None can sum to seven.

**Watch for** — Taking the largest square first. Try each square as the final piece.

### Max Sum Without Adjacent Elements

Choose cells in a two-row grid. No two selected cells may touch horizontally, vertically or diagonally. Maximize the sum. Choosing no cells is allowed. Two equal-length rows of up to 100000 integers, each in [-10^6,10^6].

The outside eights beat the middle nine. If all cells are negative the empty selection wins. A requirement to choose at least one cell would need a distinct state.

**Watch for** — Combining diagonal cells. Block the neighboring columns on a take.

### Ways to Decode

Count ways to split a digit string into codes 1 through 26, with no leading zero in any code. Return the count modulo 1,000,000,007. Length 1 to 100000.

110 has one valid reading. Compare 101, 100 and 06. The counts are one, zero and zero. Keeping the input as a string is essential for the last case.

**Watch for** — Decoding a leading zero. Accept only singles 1–9 or pairs 10–26.

### Ways to have fun

BackendRoadmap original variant. Plan n evenings. Each evening choose a game, a film or a rest. Games cannot occur on consecutive evenings and neither can films. Rest may repeat. Count schedules modulo 1,000,000,007. The empty plan counts once. 0 ≤ n ≤ 100000.

Two evenings give seven plans. For three evenings compute directly from two-day counts (2,2,3). The next counts are (5,5,7), totaling 17.

**Watch for** — Banning consecutive rest days. Use one count per ending.

## Implementation challenge

Build a climbing planner with a blocked landing. Count routes, then print one legal route. Compare a recursive counter and a table on every blocked position up to step eight. Explain why blocking the ground and blocking the destination both give zero.

### Review checklist

| Task | Technique | Watch for |
|---|---|---|
| Count climbs by the last jump | Count by final jump | Adding paths through a closed landing |
| Choose memoization or tabulation | Advance a pair | Confusing index zero with stair zero |
| Replace a greedy guess with a minimum | Minimize across squares | Taking the largest square first |
| Read a message with ambiguous boundaries | Validate a suffix | Decoding a leading zero |
| Compress a two-row choice | Skip or take a column | Combining diagonal cells |

## Practice with explanations

**1. What can two routes to step 3 share if future jumps depend only on position?**

The remaining climb. The available future moves are identical at the same landing.

**2. How many climbs reach step 5 using ones and twos?**

8. Steps four and three supply five and three routes.

**3. How many climbs reach 4 if step 3 is closed?**

2. Both ways to reach step two can jump over the closed step.

**4. What does memoization save?**

The answer for each solved state. A later request with the same inputs can return the saved answer.

**5. What must a bottom-up order respect?**

Dependencies before their users. An update needs its input states to be ready.

**6. Which endings can decode 10?**

Only the pair 10. A zero cannot stand alone.

**7. How many ordered die sequences total 3?**

4. The sequences are 3, 12, 21 and 111.

**8. What does selecting one cell block in a two-row grid with diagonals?**

Both neighboring columns. Every cell in a neighboring column touches vertically offset or horizontal positions.

## Key terms

- **State** — The facts needed to answer one smaller question.
- **Memoization** — Saving a result under its complete input state.
- **Optimal substructure** — An optimal solution can use optimal solutions to its remaining parts.
- **Prefix** — The first i characters of a message.
- **Frontier** — The part of an earlier decision that can still constrain the future.

## Interview questions

### Why does a climb of zero count once? {basic}

There is one empty sequence of jumps. It supplies the direct jump from zero to two. With a zero count at ground level that legal route disappears.

### When would you prefer top-down evaluation? {tricky}

If a transition graph reaches only a small fraction of possible states, a cache avoids filling untouched entries. For a long dense chain, iteration avoids deep recursion and usually needs less memory.

### What changes if every square can be used once? {scenario}

The remainder alone no longer says which squares remain. Track the available prefix of squares or use a descending capacity loop for each square. Three copies of 4 would be illegal.

### Is a zero count always a safe marker for an uncomputed state? {scenario}

No. A prefix such as 30 genuinely has zero readings. Use a separate visited flag or a missing dictionary entry. A zero result must be reusable like any other answer.

### Why does a three-row board change the problem? {scenario}

The top and bottom cells in one column can both be selected. Represent the chosen rows by a small mask and test compatibility between masks of adjacent columns.

## Debugging clinic · The missing pair

A decoder rejects 101 but accepts 11. The programmer treats every zero as fatal. Trace the two decisions independently before checking the combined count.

| Prefix | Last digit | Last pair | Total |
|---|---|---|---|
| Empty | Seed | — | 1 |
| 1 | 1 | — | 1 |
| 10 | 0 | 1 from empty | 1 |
| 101 | 1 from 10 | 0 | 1 |

The last digit of 10 contributes nothing on its own. Its pair borrows the empty prefix, so the count recovers immediately. In 101 the pair 01 fails, but the final 1 can stand on its own after 10.

**Regression test.** Keep 101, 100 and 30 together. Their answers are 1, 0 and 0. The first checks recovery, the second rejects a stranded zero and the third enforces the upper bound of 26.

> [!cheat]
> - **Count by final jump** — Split histories by last move, then cache.
> - **Advance a pair** — Write the two starting values first.
> - **Minimize across squares** — Try each square as the final piece.
> - **Validate a suffix** — Accept only singles 1–9 or pairs 10–26.
> - **Skip or take a column** — Block the neighboring columns on a take.
