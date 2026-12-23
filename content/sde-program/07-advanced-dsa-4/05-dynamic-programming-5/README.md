# Dynamic Programming 5

<!-- hero: subsequence -->
**Track 07: Advanced DSA 4 · Lecture 77 of 182 · Day 80** · Prerequisites: [Dynamic Programming 4](../04-dynamic-programming-4/README.md).

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/07-advanced-dsa-4/05-dynamic-programming-5.pdf) (9 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. Minimum tails preserve future extensions.
> 2. Equal heights cannot extend a strict increase.
> 3. A palindrome can wrap a shorter interval.
> 4. A repetition star belongs to the preceding atom.
> 5. Use total value as the axis when capacity is enormous.

## Roadmap

A monitoring dashboard receives latency samples 3, 1, 5, 2, 6. The longest strictly increasing trend has length three. Two trends of equal length can leave very different options for tomorrow. Keep the ending that makes the next step easiest.

> [!key] Compress a state only when you can explain why every future extension remains possible. For ordered sequences smaller tails dominate. For a small value range, lighter loads dominate. Other problems need an entire interval.

## Keep the smallest useful tail

### By hand

After reading 3,1,5,2 should you keep [1,5] or [1,2] for a future extension?

<details><summary>Reveal the reasoning</summary>

Both have length two. Any future value above 5 is also above 2. A value such as 4 extends only the second. Keep the smaller tail.

</details>

### Step 1 · Trace the direct approach

For each index i, compute the longest increasing subsequence ending there by checking all earlier j with a[j] below a[i]. This O(n²) baseline is useful for testing.

### Step 2 · Search minimum tails

Keep sorted tails by length. For each value replace the first tail greater than or equal to it. Append only if no such tail exists. Earlier smaller tails certify that the new length can be realized. Equality replaces a tail and never creates a strictly longer chain.

![Reading 3 1 5 2 6. Length 1 1 2 2 3.](images/longest-increasing-subsequence.svg)

*The readings 1, 2 and 6 form one longest increasing subsequence.*

| Read | Tails after update | Length |
| --- | --- | --- |
| 3 | 3 | 1 |
| 1 | 1 | 1 |
| 5 | 1 5 | 2 |
| 2 | 1 2 | 2 |
| 6 | 1 2 6 | 3 |

Binary search across the tails takes O(n log n) time overall and O(n) space. Replacing an equal tail keeps the sequence strictly increasing.

Try repeated values. Predict whether the second copy will extend the sequence or replace a tail.

<!-- play: dp-tails -->

### Run the example

````carousel

```python
from bisect import bisect_left


def length_of_lis(nums):

    tails = []
    for x in nums:
        i = bisect_left(tails, x)
        if i == len(tails):
            tails.append(x)
        else:
            tails[i] = x
    return len(tails)

print(length_of_lis([3,1,5,2,6]))
```

```text
3
```

<!-- slide -->

```javascript
function length_of_lis(nums) {
  const tails = [];
  for (const x of nums) {
    let lo = 0, hi = tails.length;
    while (lo < hi) {
      const mid = (lo+hi) >> 1;
      if (tails[mid] < x) lo = mid+1;
      else hi = mid;
    }
    tails[lo] = x;
  }
  return tails.length;
}

console.log(String(length_of_lis([3,1,5,2,6])));
```

```text
3
```

````

[Solve Longest Increasing Subsequence in the Practice Center](/practice/code/longest-increasing-subsequence/)

## Grow a palindrome around its middle

### By hand

How can bbbab give a palindrome of length four when the longest uninterrupted run of b has length three?

<details><summary>Reveal the reasoning</summary>

Keep both ends and skip the a. The four selected b characters form a palindrome. A subsequence may skip a character inside its interval.

</details>

### Step 1 · Test the first idea

Generate every subsequence and check whether it reads the same backwards. Several branches ask for the best palindrome inside the same boundaries.

### Step 2 · Wrap matching ends

Let L(i,j) be the best length inside inclusive endpoints. A singleton gives one and an empty interior gives zero. Equal endpoints wrap an optimal interior. With different endpoints at least one must go. Try both and keep the longer result.

![Input b b b a b. Keep b b b – b.](images/longest-palindromic-subsequence.svg)

*Skip the fourth character to retain four matching letters.*

| Text | Decision | Length |
| --- | --- | --- |
| b | single | 1 |
| bb | wrap empty | 2 |
| ba | drop one | 1 |
| bab | wrap a | 3 |
| bbab | wrap ba | 3 |
| bbbab | wrap bba | 4 |

If endpoints differ no palindrome uses both. When equal, any solution using at most one endpoint can be matched or improved by wrapping an optimal interior with both. Fill shorter intervals first. O(n²) time and space.

### Run the example

````carousel

```python
def mirror_length(text):
    n = len(text)
    dp = [[0]*n for _ in range(n)]
    for i in range(n-1, -1, -1):
        dp[i][i] = 1
        for j in range(i+1,n):
            if text[i] == text[j]:
                dp[i][j] = 2 + dp[i+1][j-1]
            else:
                dp[i][j] = max(dp[i+1][j], dp[i][j-1])
    return dp[0][-1] if n else 0

print(mirror_length("bbbab"))
```

```text
4
```

<!-- slide -->

```javascript
function mirror_length(s) {
  const n = s.length;
  const dp = Array.from({length:n}, () => Array(n).fill(0));
  for (let i=n-1; i>=0; i--) {
    dp[i][i] = 1;
    for (let j=i+1; j<n; j++)
      dp[i][j] = s[i] === s[j] ? 2+dp[i+1][j-1]
        : Math.max(dp[i+1][j],dp[i][j-1]);
  }
  return n ? dp[0][n-1] : 0;
}

console.log(String(mirror_length("bbbab")));
```

```text
4
```

````

[Solve Longest Palindromic Subsequence in the Practice Center](/practice/code/longest-palindromic-subsequence/)

## Repeat one atom in a pattern

### By hand

Does the pattern `a*b` match b, aaab and axb?

<details><summary>Reveal the reasoning</summary>

It matches b using zero copies of a and aaab using three. It rejects axb. Here the star repeats the preceding atom. The dot matches any single character.

</details>

### Step 1 · Check the simple approach

Trying every possible repetition length for each star creates many copies of the same remaining match. We assume a well-formed pattern of lowercase literals, dot and star, without a leading or doubled star.

### Step 2 · Repeat a single atom

Let M(i,j) mean the first i text characters match the first j pattern characters. An ordinary atom reads the diagonal. With a star, skipping the atom and star reads two columns left. If the atom matches, consuming a character reads above in the same column so the star remains active.

| Text vs `a*b` | empty | a | `a*` | `a*b` |
| --- | --- | --- | --- | --- |
| empty | yes | no | yes | no |
| a | no | yes | yes | no |
| aa | no | no | yes | no |
| aab | no | no | no | yes |

For a well-formed pattern of length n and text of length m, the table takes O(mn) time and space for positive lengths. The empty row handles atoms used zero times. A leading star or consecutive stars are outside this grammar.

### Run the example

Assume every star follows a literal or dot. The pattern `a*b` matches `b` and `aaab`.

````carousel

```python
def matches(text, p):
    dp = [[False]*(len(p)+1) for _ in range(len(text)+1)]
    dp[0][0] = True
    for j in range(2, len(p)+1):
        if p[j-1] == '*':
            dp[0][j] = dp[0][j-2]
    for i, letter in enumerate(text, 1):
        for j, token in enumerate(p, 1):
            if token == '*':
                fits = p[j-2] in (letter, '.')
                dp[i][j] = dp[i][j-2] or (fits and dp[i-1][j])
            else:
                dp[i][j] = token in (letter, '.') and dp[i-1][j-1]
    return dp[-1][-1]

print(matches("aaab","a*b"))
```

```text
True
```

<!-- slide -->

```javascript
function matches(text,p) {
  const dp = Array.from({length:text.length+1}, () => Array(p.length+1).fill(false));
  dp[0][0] = true;
  for (let j=2; j<=p.length; j++)
    if (p[j-1] === "*") dp[0][j] = dp[0][j-2];
  for (let i=1; i<=text.length; i++) {
    const fits = ch => ch === "." || ch === text[i-1];
    for (let j=1; j<=p.length; j++)
      dp[i][j] = p[j-1] === "*"
        ? dp[i][j-2] || (fits(p[j-2]) && dp[i-1][j])
        : fits(p[j-1]) && dp[i-1][j-1];
  }
  return dp[text.length][p.length];
}

console.log(String(matches("aaab","a*b")));
```

```text
true
```

````

[Compare with the wildcard exercise](/practice/code/regular-expression-match/), where a star stands alone and can consume any run of characters.

## Index by value when capacity is huge

### By hand

A truck can hold a billion units, but the combined value of its cargo is only 300. How many entries do you need?

<details><summary>Reveal the reasoning</summary>

301 entries including value zero. Store minimum weight at each exact value. A capacity-indexed row would require over a billion.

</details>

### Step 1 · Find the repeated work

A normal capacity table is polynomial in the numeric capacity. Changing the unit from tonnes to grams can multiply its size without changing which loads fit.

### Step 2 · Index by exact value

Reverse the roles. Weight zero attains value zero. Every other value begins unreachable. For each item sweep value totals downward and minimize the weight of taking or skipping it. Return the greatest value whose minimum weight is within the capacity.

| Exact value | 0 | 1 | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- | --- |
| Empty | 0 | ∞ | ∞ | ∞ | ∞ | ∞ |
| Weight 4 value 3 | 0 | ∞ | ∞ | 4 | ∞ | ∞ |
| Weight 3 value 2 | 0 | ∞ | 3 | 4 | ∞ | 7 |

Saving the least weight at a value dominates every heavier way of attaining that value. Descending updates enforce one use. Scan for the largest affordable value. O(nV) time and O(V) space for total value V.

### Run the example

````carousel

```python
def value_pack(weights, values, capacity):
    from math import inf
    total = sum(values)
    weight = [0] + [inf]*total
    for w,v in zip(weights, values):
        for s in range(total, v-1, -1):
            weight[s] = min(weight[s], weight[s-v]+w)
    return max(s for s in range(total+1) if weight[s] <= capacity)

print(value_pack([6,4,3],[4,3,2],7))
```

```text
5
```

<!-- slide -->

```javascript
function value_pack(weights, values, capacity) {
  const total = values.reduce((a,b) => a+b, 0);
  const dp = Array(total+1).fill(Infinity);
  dp[0] = 0;
  values.forEach((v,i) => {
    for (let s=total; s>=v; s--)
      dp[s] = Math.min(dp[s], dp[s-v]+weights[i]);
  });
  for (let s=total; s>=0; s--) if (dp[s] <= capacity) return s;
}

console.log(String(value_pack([6,4,3],[4,3,2],7)));
```

```text
5
```

````

[Solve 0-1 Knapsack II in the Practice Center](/practice/code/0-1-knapsack-ii/)

## Optimize the result before the tie-break

### By hand

For [1,2,3], flipping 1 and 2 gives zero. Is that the best answer?

<details><summary>Reveal the reasoning</summary>

The final sum is ideal but two flips are unnecessary. Flipping only 3 reaches the same sum. Return one.

</details>

### Step 1 · Try the direct solution

Try all sign assignments, reject negative totals and compare the remaining results by total first and flips second.

### Step 2 · Rank two objectives

Flipping a subset of sum s reduces the original total by 2s. Keep s at most half the total. For each exact s record the minimum number of positions. Scan downward from half until the first reachable s. Return its count.

![Original +1 +2 +3. Changed +1 +2 −3.](images/flip-array.svg)

*One flipped sign brings the total to zero.*

| After processing | Sum 0 | Sum 1 | Sum 2 | Sum 3 |
| --- | --- | --- | --- | --- |
| Nothing | 0 | ∞ | ∞ | ∞ |
| 1 | 0 | 1 | ∞ | ∞ |
| 1 and 2 | 0 | 1 | 1 | 2 |
| 1,2,3 | 0 | 1 | 1 | 1 |

A subset of sum s leaves total−2s. Restrict to s at most half the total and minimize item count for each exact s. Scan down to the first reachable sum. O(nS) time and O(S) space for total S.

### Run the example

````carousel

```python
def fewest_flips(nums):
    from math import inf
    limit = sum(nums)//2
    count = [0] + [inf]*limit
    for x in nums:
        for s in range(limit, x-1, -1):
            count[s] = min(count[s], count[s-x]+1)
    return next(k for k in reversed(count) if k != inf)

print(fewest_flips([1,2,3]))
```

```text
1
```

<!-- slide -->

```javascript
function fewest_flips(nums) {
  const limit = Math.floor(nums.reduce((a,b) => a+b,0)/2);
  const count = Array(limit+1).fill(Infinity);
  count[0] = 0;
  for (const x of nums)
    for (let s=limit; s>=x; s--)
      count[s] = Math.min(count[s], count[s-x]+1);
  for (let s=limit; s>=0; s--) if (count[s] < Infinity) return count[s];
}

console.log(String(fewest_flips([1,2,3])));
```

```text
1
```

````

[Solve Flip Array in the Practice Center](/practice/code/flip-array/)

## Tricks and traps

| Task | Technique | Watch for |
|---|---|---|
| Keep the smallest useful tail | Search minimum tails | Extending through equality |
| Grow a palindrome around its middle | Wrap matching ends | Confusing a subsequence with a substring |
| Repeat one atom in a pattern | Repeat a single atom | Dropping just the star |
| Index by value when capacity is huge | Index by exact value | Allocating one cell per huge capacity |
| Optimize the result before the tie-break | Rank two objectives | Using the same index twice |

## Cheat sheet

- **Search minimum tails** — Replace the first tail at least x.
- **Wrap matching ends** — Score the shorter interior first.
- **Repeat a single atom** — Skip the atom and its star together.
- **Index by exact value** — Keep the lightest load at each value.
- **Rank two objectives** — Maximize feasible flipped sum before minimizing picks.

## Practice

**1.** Which tail gets replaced for strict LIS?

<details><summary>Check your answer</summary>

First tail at least x. Equality replaces instead of extending.

</details>

**2.** What is the palindrome subsequence length of bbbab?

<details><summary>Check your answer</summary>

4. Delete a and retain four copies of b.

</details>

**3.** How far left does skipping a regex atom and star move?

<details><summary>Check your answer</summary>

Two columns. The optional unit contains both tokens.

</details>

**4.** For [1,2,3], how many flips optimally achieve zero?

<details><summary>Check your answer</summary>

1. Flipping the three beats flipping one and two on the tie-break.

</details>

## Project · Report a trend

Build a trend analyzer that prints the length after every sample. Compare the fast method with a quadratic reference on repeated, descending and alternating inputs. Store predecessors and return a real trend, then verify its indices and values both strictly increase.

## Interview questions

> [!interview] Which comparison gives a nondecreasing subsequence?
> Replace the first tail strictly greater than the current value. Equal values can then extend the chain. For [4,4,4] the strict length is one and the nondecreasing length is three.

> [!interview] Can a rolling row recover the actual palindrome?
> A row can preserve the length if you save the old interior diagonal, but it loses earlier decisions. Keep the full table for a straightforward reconstruction or recompute the choices.

> [!interview] Why does the skip move go two columns left?
> The two characters form one optional unit. Moving one column left would leave its atom compulsory and reject b against a*b. A glob star stands alone, which is why its skip is only one column.

> [!interview] When would you go back to weight indexing?
> Compare capacity with total value and include numeric precision. Integer weights with a small capacity can be cheaper. If both dimensions are enormous, a dense array in either direction may be unsuitable.

> [!interview] Why not minimize flips before minimizing the sum?
> With positive inputs doing nothing is feasible and always uses the fewest flips. It often leaves the worst residual. The order of the objectives is part of the problem.

## Quiz

1. What is the strict LIS length of [4,4,4]?
2. Can the final tails array always be printed as a witness?
3. How long is a singleton palindrome?
4. What can regex a* match?
5. What belongs in an exact-value slot?
6. What upper bound keeps a flipped total nonnegative?

<details><summary>Check your answers</summary>

1. 1. Equal neighbors cannot extend a strict chain.
2. No. Replacements can put late indices before earlier ones.
3. 1. Its only letter mirrors itself.
4. Empty text. It repeats only the atom a, possibly zero times.
5. Minimum weight. Lighter solutions allow all extensions available to heavier ones.
6. Half the original sum rounded down. The residual must satisfy total−2s at least zero.

</details>

[Take the full 16-question quiz with explanations](/practice/quiz/dynamic-programming-5/)

## Glossary

- **Tail** — Smallest final value seen for an increasing subsequence of a fixed length.
- **Interval** — A contiguous range of input positions describing a smaller problem.
- **Atom** — A literal or dot that can be followed by a repetition star.
- **Dominance** — One state makes every future choice of another state at least as feasible.
- **Secondary objective** — A preference applied only among equally good primary answers.

## Practice problems for this lecture

Use the examples above for subsequences. In the assigned set, apply [capacity loops](../03-dynamic-programming-3/README.md) to rods and coins, then preview [interval splits](../06-dynamic-programming-6/README.md) with chords.

| Problem | What to work out | Level | |
|---|---|---|---|
| Cutting a Rod | Try every first piece | Medium | [Solve it now](/practice/code/cutting-a-rod/) |
| Coin Sum Infinite | Count multisets | Medium | [Solve it now](/practice/code/coin-sum-infinite/) |
| 0-1 Knapsack II | Index by exact value | Medium | [Solve it now](/practice/code/0-1-knapsack-ii/) |
| Flip Array | Rank two objectives | Medium | [Solve it now](/practice/code/flip-array/) |
| Intersecting Chords in a Circle | Choose the first partner | Medium | [Solve it now](/practice/code/intersecting-chords-in-a-circle/) |

## Go deeper on the site

- [Lecture 77 on the problem map](/practice/problem-map/#lecture-77)
- [Advanced DSA 4](../README.md)
- [Backtracking 1](../../06-advanced-dsa-3/12-backtracking-1/README.md)

## Further reading & sources

- [CP-Algorithms · Longest increasing subsequence](https://cp-algorithms.com/sequences/longest_increasing_subsequence.html)

## Next

Previous: [Dynamic Programming 4](../04-dynamic-programming-4/README.md) · Next: [Dynamic Programming 6](../06-dynamic-programming-6/README.md) · Track overview: [Track: Advanced DSA 4](../README.md)
