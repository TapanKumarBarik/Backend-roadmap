# Dynamic Programming 1

<!-- hero: recursion -->
**Track 07: Advanced DSA 4 · Lecture 73 of 182 · Day 76** · Prerequisites: [Backtracking 1](../../06-advanced-dsa-3/12-backtracking-1/README.md).

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/07-advanced-dsa-4/01-dynamic-programming-1.pdf) (9 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. One table entry answers one question.
> 2. Memoization computes on demand. Tabulation follows a dependency order.
> 3. Count the empty path once.
> 4. Minimize only over legal remainders.
> 5. Compress the table after finding the last use of each entry.

## Roadmap

A stairwell has five steps. You can move up one or two at a time. After taking 1 then 2 you are in exactly the same place as after 2 then 1. Those are two different histories, but they face the same remaining climb. How many times should a program solve the last two steps?

> [!key] Dynamic programming gives each smaller question a precise name, solves it once and reuses the answer. Count different histories separately even when they share a future.

## Count climbs by the last jump

### By hand

Write all routes to step four before running anything. Do 1,2,1 and 2,1,1 describe different climbs?

<details><summary>Reveal the reasoning</summary>

Yes. The five routes are 1111, 112, 121, 211 and 22. Three arrive from step three and two from step two.

</details>

### Step 1 · Trace the direct approach

A recursive call for four asks for three and two. The call for three asks for two again. This overlap grows into an exponential call tree although only five different landing numbers exist.

### Step 2 · Count by final jump

Define S(i) as the number of ways to reach i. The final move must come from i−1 or i−2. These cases cannot overlap because they use different last jumps. Start S(0) at one for the empty climb and S(1) at one. Add the two counts to fill each later position.

![Landing 0 1 2 3 4 5. Routes 1 1 2 3 5 8.](images/stairs.svg)

*The three routes to step 3 and five to step 4 feed step 5.*

| Step | From one back | From two back | Ways |
| --- | --- | --- | --- |
| 0 | base | — | 1 |
| 1 | 1 | — | 1 |
| 2 | 1 | 1 | 2 |
| 3 | 2 | 1 | 3 |
| 4 | 3 | 2 | 5 |
| 5 | 5 | 3 | 8 |

Every positive climb ends in exactly one of the two jump lengths. Stripping that last jump leaves a smaller climb. Both S(0) and S(1) are one. Use O(n) additions and two live counts.

Close step 3. Before advancing, predict which later steps can still be reached and how many ways remain.

<!-- play: dp-stairs -->

### Run the example

````carousel

```python
def stairs(n):
    a, b = 1, 1
    for _ in range(n):
        a, b = b, a+b
    return a

print(stairs(5))
```

```text
8
```

<!-- slide -->

```javascript
function stairs(n) {
  let a = 1n, b = 1n;
  for (let i=0; i<n; i++) [a,b] = [b,a+b];
  return a;
}

console.log(String(stairs(5)));
```

```text
8
```

````

[Solve Stairs in the Practice Center](/practice/code/stairs/)

## Choose memoization or tabulation

### By hand

A request for F(6) asks for F(5) and F(4). How often should F(4) actually be computed?

<details><summary>Reveal the reasoning</summary>

Once. A cache hit may happen many times. Only the first miss needs to expand both children.

</details>

### Step 1 · Test the first idea

The direct recursive definition recomputes earlier values. Drawing the calls for F(6) gives 25 calls when both base cases count as calls. Only seven distinct arguments appear.

### Step 2 · Advance a pair

Top-down memoization checks the cache before recursing. Bottom-up tabulation starts at F(0)=0 and F(1)=1 and visits increasing indices. A rolling pair is enough if only the final value matters. Compare its starting pair with the staircase pair.

| Index | Fibonacci | Stairs |
| --- | --- | --- |
| 0 | 0 | 1 |
| 1 | 1 | 1 |
| 2 | 1 | 2 |
| 3 | 2 | 3 |
| 4 | 3 | 5 |
| 5 | 5 | 8 |
| 6 | 8 | 13 |

Before iteration i the pair holds F(i) and F(i+1). Replacing it by the second value and the sum advances the invariant once. O(n) additions and two live integers. Exact values grow in bit length.

### Top down with a cache

Each missing index creates at most one new entry. For larger inputs, recursion depth can become the limit. Compare the call stack here with the rolling pair below.

````carousel

```python
def fib(n):
    memo = {0: 0, 1: 1}
    def solve(i):
        if i not in memo:
            memo[i] = solve(i-1) + solve(i-2)
        return memo[i]
    return solve(n)

print(fib(6))
```

```text
8
```

<!-- slide -->

```javascript
function fib(n) {
  const memo = new Map([[0,0n], [1,1n]]);
  function solve(i) {
    if (!memo.has(i)) memo.set(i, solve(i-1) + solve(i-2));
    return memo.get(i);
  }
  return solve(n);
}

console.log(String(fib(6)));
```

```text
8
```

````

### Bottom up with two values

````carousel

```python
def fib(n):
    a, b = 0, 1
    for _ in range(n):
        a, b = b, a+b
    return a

print(fib(6))
```

```text
8
```

<!-- slide -->

```javascript
function fib(n) {
  let a = 0n, b = 1n;
  for (let i=0; i<n; i++) [a,b] = [b,a+b];
  return a;
}

console.log(String(fib(6)));
```

```text
8
```

````

[Solve Fibonacci Number in the Practice Center](/practice/code/fibonacci-number/)

## Replace a greedy guess with a minimum

### By hand

For 12, taking 9 leaves three ones. Can you do better?

<details><summary>Reveal the reasoning</summary>

Three copies of 4 suffice. No pair of squares from 1, 4 and 9 sums to 12. The optimum is three.

</details>

### Step 1 · Check the simple approach

Trying every sequence of squares explores the same remainders repeatedly. Always choosing the largest square is faster but already loses at 12.

### Step 2 · Minimize across squares

Let best[s] be the minimum number of squares that add to s. Try every legal final square q and take the smallest of 1 + best[s−q]. If a chosen remainder used too many pieces, replacing it by a cheaper solution would improve the whole answer. This is the optimal-substructure argument.

| Last square | Remainder | Best remainder | Total |
| --- | --- | --- | --- |
| 1 | 11 | 3 | 4 |
| 4 | 8 | 2 | 3 |
| 9 | 3 | 3 | 4 |

Each candidate removes one square and leaves an optimally solved remainder. Ones always give a feasible upper bound. O(n√n) time, O(n) space.

### Run the example

````carousel

```python
def fewest_squares(n):
    from math import isqrt
    dp = [0]
    for s in range(1, n+1):
        dp.append(1 + min(dp[s-k*k] for k in range(1, isqrt(s)+1)))
    return dp[n]

print(fewest_squares(12))
```

```text
3
```

<!-- slide -->

```javascript
function fewest_squares(n) {
  const dp = [0];
  for (let s=1; s<=n; s++) {
    dp[s] = s;
    for (let k=1; k*k<=s; k++)
      dp[s] = Math.min(dp[s], 1+dp[s-k*k]);
  }
  return dp[n];
}

console.log(String(fewest_squares(12)));
```

```text
3
```

````

[Solve Minimum Number of Squares in the Practice Center](/practice/code/minimum-number-of-squares/)

## Read a message with ambiguous boundaries

### By hand

A text message contains 226. How many ways can it be read? What breaks in 206?

<details><summary>Reveal the reasoning</summary>

226 permits 2·2·6, 22·6 and 2·26. In 206 only 20·6 works because neither 0 nor 06 is a code.

</details>

### Step 1 · Find the repeated work

Splitting at every possible gap generates a large collection of invalid strings. In particular an isolated zero makes a branch fail immediately.

### Step 2 · Validate a suffix

Count decodings of the first i characters. Add the previous count only for a nonzero final digit. Add the count two places back only if the final pair lies from 10 through 26. Keep the input as text so leading zeroes cannot vanish.

![Prefix ∅ 1 11 111 1110 11106. Ways 1 1 2 3 2 2.](images/ways-to-decode.svg)

*A trailing zero forces the pair 10. Three readings shrink to two.*

| Prefix | One digit | Two digits | Ways |
| --- | --- | --- | --- |
| empty | base | — | 1 |
| 2 | 1 | — | 1 |
| 22 | 1 | 1 | 2 |
| 226 | 2 | 1 | 3 |

A final nonzero digit extends every valid shorter prefix. A legal final pair extends the prefix two places back. Those groups cannot overlap. The empty prefix contributes one. O(n) time and O(1) space.

### Run the example

````carousel

```python
def decodings(text):
    older, prev = 0, 1
    for i, ch in enumerate(text):
        current = prev if ch != '0' else 0
        if i and '10' <= text[i-1:i+1] <= '26':
            current += older
        older, prev = prev, current % 1_000_000_007
    return prev

print(decodings("11106"))
```

```text
2
```

<!-- slide -->

```javascript
function decodings(text) {
  let older = 0, prev = 1;
  for (let i=0; i<text.length; i++) {
    let next = text[i] === "0" ? 0 : prev;
    const pair = Number(text.slice(i-1,i+1));
    if (i && pair >= 10 && pair <= 26) next += older;
    [older,prev] = [prev, next % 1000000007];
  }
  return prev;
}

console.log(String(decodings("11106")));
```

```text
2
```

````

[Solve Ways to Decode in the Practice Center](/practice/code/ways-to-decode/)

## Compress a two-row choice

### By hand

In a two-row board with top row 8,9,8 and bottom row 0,0,0, should you take 9?

<details><summary>Reveal the reasoning</summary>

No. Taking the outside eights gives 16. The middle choice would block both neighbors.

</details>

### Step 1 · Try the direct solution

An exhaustive search tries each cell and checks all adjacent pairs. That ignores a useful fact about this two-row board.

### Step 2 · Skip or take a column

Vertical conflicts allow at most one pick per column. Horizontal and diagonal conflicts then block the entire next column. Replace a column by its larger value. Either skip it or take it and add the best result from two columns back. Start at zero because an empty selection is allowed.

![Best cell 8 9 8. Best sum 8 9 16.](images/max-sum-without-adjacent-elements.svg)

*Columns zero and two can both be selected.*

| Column | Best cell | Skip | Take | Best |
| --- | --- | --- | --- | --- |
| 0 | 8 | 0 | 8 | 8 |
| 1 | 9 | 8 | 9 | 9 |
| 2 | 8 | 9 | 16 | 16 |

A chosen cell blocks its entire column and both neighboring columns. Either skip the column or take its better value plus the optimum two columns back. O(n) time and O(1) space.

### Run the example

````carousel

```python
def best_columns(grid):
    prev2 = prev = 0
    for x, y in zip(*grid):
        prev2, prev = prev, max(prev, prev2 + max(x, y))
    return prev

print(best_columns([[8,9,8],[0,0,0]]))
```

```text
16
```

<!-- slide -->

```javascript
function best_columns(grid) {
  let older = 0, prev = 0;
  for (let i=0; i<grid[0].length; i++) {
    const take = older + Math.max(grid[0][i],grid[1][i]);
    [older,prev] = [prev, Math.max(prev,take)];
  }
  return prev;
}

console.log(String(best_columns([[8,9,8],[0,0,0]])));
```

```text
16
```

````

[Solve Max Sum Without Adjacent Elements in the Practice Center](/practice/code/max-sum-without-adjacent-elements/)

## Tricks and traps

| Task | Technique | Watch for |
|---|---|---|
| Count climbs by the last jump | Count by final jump | Adding paths through a closed landing |
| Choose memoization or tabulation | Advance a pair | Confusing index zero with stair zero |
| Replace a greedy guess with a minimum | Minimize across squares | Taking the largest square first |
| Read a message with ambiguous boundaries | Validate a suffix | Decoding a leading zero |
| Compress a two-row choice | Skip or take a column | Combining diagonal cells |

## Cheat sheet

- **Count by final jump** — Split histories by last move, then cache.
- **Advance a pair** — Write the two starting values first.
- **Minimize across squares** — Try each square as the final piece.
- **Validate a suffix** — Accept only singles 1–9 or pairs 10–26.
- **Skip or take a column** — Block the neighboring columns on a take.

## Practice

**1.** What is S(0) for ordered climbs?

<details><summary>Check your answer</summary>

1. One empty sequence reaches the ground.

</details>

**2.** What is F(6) with F(0)=0 and F(1)=1?

<details><summary>Check your answer</summary>

8. The sequence begins 0,1,1,2,3,5,8.

</details>

**3.** Which endings can decode 10?

<details><summary>Check your answer</summary>

Only the pair 10. A zero cannot stand alone.

</details>

**4.** What does selecting one cell block in a two-row grid with diagonals?

<details><summary>Check your answer</summary>

Both neighboring columns. Every cell in a neighboring column touches vertically offset or horizontal positions.

</details>

## Project · Plan a climb

Build a climbing planner with a blocked landing. Count routes, then print one legal route. Compare a recursive counter and a table on every blocked position up to step eight. Explain why blocking the ground and blocking the destination both give zero.

## Interview questions

> [!interview] Why does a climb of zero count once?
> There is one empty sequence of jumps. It supplies the direct jump from zero to two. With a zero count at ground level that legal route disappears.

> [!interview] When would you prefer top-down evaluation?
> If a transition graph reaches only a small fraction of possible states, a cache avoids filling untouched entries. For a long dense chain, iteration avoids deep recursion and usually needs less memory.

> [!interview] What changes if every square can be used once?
> The remainder alone no longer says which squares remain. Track the available prefix of squares or use a descending capacity loop for each square. Three copies of 4 would be illegal.

> [!interview] Is a zero count always a safe marker for an uncomputed state?
> No. A prefix such as 30 genuinely has zero readings. Use a separate visited flag or a missing dictionary entry. A zero result must be reusable like any other answer.

> [!interview] Why does a three-row board change the problem?
> The top and bottom cells in one column can both be selected. Represent the chosen rows by a small mask and test compatibility between masks of adjacent columns.

## Quiz

1. What can two routes to step 3 share if future jumps depend only on position?
2. Which last jumps can reach step 2?
3. What does memoization save?
4. How many squares suffice for 12 at minimum?
5. How many ordered die sequences total 3?
6. How many legal two-evening plans use game, film and rest if only rest may repeat?

<details><summary>Check your answers</summary>

1. The remaining climb. The available future moves are identical at the same landing.
2. One or two. There is a path from one and a direct jump from ground.
3. The answer for each solved state. A later request with the same inputs can return the saved answer.
4. 3. Three fours work and no pair of positive squares totals twelve.
5. 4. The sequences are 3, 12, 21 and 111.
6. 7. Of nine ordered pairs only game-game and film-film are illegal.

</details>

[Take the full 16-question quiz with explanations](/practice/quiz/dynamic-programming-1/)

## Glossary

- **State** — The facts needed to answer one smaller question.
- **Memoization** — Saving a result under its complete input state.
- **Optimal substructure** — An optimal solution can use optimal solutions to its remaining parts.
- **Prefix** — The first i characters of a message.
- **Frontier** — The part of an earlier decision that can still constrain the future.

## Practice problems for this lecture

**Ways to have fun** is a BackendRoadmap exercise. Schedule games, films and rest days. Only rest may repeat on consecutive days.

| Problem | What to work out | Level | |
|---|---|---|---|
| Dice throw | Sum six predecessors | Medium | [Solve it now](/practice/code/dice-throw/) |
| Let's Party | Fix one guest | Medium | [Solve it now](/practice/code/let-s-party/) |
| Stairs | Count by final jump | Easy | [Solve it now](/practice/code/stairs/) |
| Fibonacci Number | Advance a pair | Very Easy | [Solve it now](/practice/code/fibonacci-number/) |
| Minimum Number of Squares | Minimize across squares | Medium | [Solve it now](/practice/code/minimum-number-of-squares/) |
| Max Sum Without Adjacent Elements | Skip or take a column | Medium | [Solve it now](/practice/code/max-sum-without-adjacent-elements/) |
| Ways to Decode | Validate a suffix | Medium | [Solve it now](/practice/code/ways-to-decode/) |
| Ways to have fun | Track the final activity | Medium | [Solve it now](/practice/code/ways-to-have-fun/) |

## Go deeper on the site

- [Lecture 73 on the problem map](/practice/problem-map/#lecture-73)
- [Advanced DSA 4](../README.md)
- [Backtracking 1](../../06-advanced-dsa-3/12-backtracking-1/README.md)

## Further reading & sources

- [CP-Algorithms · Intro to DP](https://cp-algorithms.com/dynamic_programming/intro-to-dp.html)

## Next

Next: [Dynamic Programming 2](../02-dynamic-programming-2/README.md) · Track overview: [Track: Advanced DSA 4](../README.md)
