# Dynamic Programming 6

<!-- hero: tree -->
**Track 07: Advanced DSA 4 · Lecture 78 of 182 · Day 81** · Prerequisites: [Dynamic Programming 5](../05-dynamic-programming-5/README.md).

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/07-advanced-dsa-4/06-dynamic-programming-6.pdf) (9 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. Evaluate short ranges before long ones.
> 2. The last matrix product determines a split.
> 3. A palindromic suffix closes a partition.
> 4. A fixed chord creates two independent regions.
> 5. Check whether the two coordinates describe an interval or two prefixes.

## Roadmap

Your reporting service multiplies three matrices with shapes 10 by 30, 30 by 5 and 5 by 60. The data and final shape are fixed. One evaluation order costs 4,500 scalar multiplications and the other costs 27,000. A pair of parentheses decides how much work the service does.

> [!key] Interval dynamic programming solves consecutive ranges from short to long. Choose the final merge or the outermost pair, then combine smaller answers whose boundaries are already known.

## Price the last matrix product

### By hand

Multiply A and B first, then C. What dimensions survive the first product? What if B and C go first?

<details><summary>Reveal the reasoning</summary>

AB is 10 by 5. Its cost is 1,500 and the last multiplication costs 3,000. BC is 30 by 60. Its cost is 9,000 and the last multiplication costs 18,000.

</details>

### Step 1 · Trace the direct approach

Enumerating parentheses repeats shorter products such as AB in many larger expressions. For n matrices there are Catalan(n−1) possible parenthesizations. Even the cheapest adjacent pair can lead to an expensive final product.

### Step 2 · Choose the last split

Store dimensions d[0..n]. Let M(i,j) cover matrices i through j−1 with final shape d[i] by d[j]. One matrix costs zero. For every internal k add the costs of both subchains and d[i] × d[k] × d[j]. Fill by increasing gap and remember the best k.

![Order (AB)C A(BC). Cost 4500 27000.](images/matrix-chain-multiplication.svg)

*Multiplying A and B first uses one sixth as many scalar multiplications.*

| Range | Split | Children | Final cost | Total |
| --- | --- | --- | --- | --- |
| AB | 1 | 0 + 0 | 1500 | 1500 |
| BC | 2 | 0 + 0 | 9000 | 9000 |
| ABC | 1 | 0 + 9000 | 18000 | 27000 |
| ABC | 2 | 1500 + 0 | 3000 | 4500 |

Interval [i,j] in the dimension list describes matrices i through j−1. Any split k produces outer dimensions dims[i] and dims[j]. Only the inner dimension depends on k. O(n³) time and O(n²) space.

Change the matrix dimensions. Predict which intermediate product will become cheaper, then trace both splits.

<!-- play: dp-chain -->

### Run the example

````carousel

```python
def chain_cost(dims):
    n = len(dims)
    dp = [[0]*n for _ in range(n)]
    for width in range(2,n):
        for i in range(n-width):
            j = i+width
            dp[i][j] = min(dp[i][k]+dp[k][j]+dims[i]*dims[k]*dims[j]
                           for k in range(i+1,j))
    return dp[0][-1]

print(chain_cost([10,30,5,60]))
```

```text
4500
```

<!-- slide -->

```javascript
function chain_cost(dims) {
  const n = dims.length;
  const dp = Array.from({length:n}, () => Array(n).fill(0));
  for (let gap=2; gap<n; gap++) {
    for (let i=0; i+gap<n; i++) {
      const j = i+gap;
      dp[i][j] = Infinity;
      for (let k=i+1; k<j; k++)
        dp[i][j] = Math.min(dp[i][j],
          dp[i][k]+dp[k][j]+dims[i]*dims[k]*dims[j]);
    }
  }
  return dp[0][n-1];
}

console.log(String(chain_cost([10,30,5,60])));
```

```text
4500
```

````

[Solve Matrix Chain Multiplication in the Practice Center](/practice/code/matrix-chain-multiplication/)

## Cut only between palindrome blocks

### By hand

How many cuts does aab need? Why is the answer different from its number of blocks?

<details><summary>Reveal the reasoning</summary>

One cut makes aa and b. There are two blocks but only one boundary between them. The entire string is not a palindrome.

</details>

### Step 1 · Test the first idea

There are n−1 possible gaps. Trying every cut mask and rescanning each block repeats the same palindrome checks many times.

### Step 2 · Close a palindrome suffix

First mark [i,j] as a palindrome if its endpoints match and its interior is empty, a singleton or already marked. Then try every palindromic final block of each prefix. Charge one new cut after its predecessor. A virtual cost of −1 for the empty prefix removes the charge for the first block.

![Index 0 1 2 3 4 5 6. Text a b b a e a e.](images/palindrome-partitioning-ii.svg)

*A single cut after index 3 separates abba and eae.*

| Prefix | Valid suffixes | Fewest cuts |
| --- | --- | --- |
| empty | seed for recurrence | −1 |
| a | a | 0 |
| aa | a and aa | 0 |
| aab | b | 1 |

If text[i..j] is a palindrome, append it to an optimal partition of the first i characters. A virtual cost of −1 for the empty prefix cancels the cut before the first block. O(n²) time and space.

### Run the example

````carousel

```python
def min_cuts(text):
    n = len(text)
    if n == 0:
        return 0
    pal = [[False]*n for _ in range(n)]
    cuts = [-1] + list(range(n))
    for j in range(n):
        for i in range(j+1):
            if text[i] == text[j] and (j-i < 2 or pal[i+1][j-1]):
                pal[i][j] = True
                cuts[j+1] = min(cuts[j+1], cuts[i]+1)
    return cuts[n]

print(min_cuts("abbaeae"))
```

```text
1
```

<!-- slide -->

```javascript
function min_cuts(text) {
  const n = text.length;
  if (!n) return 0;
  const pal = Array.from({length:n}, () => Array(n).fill(false));
  const cuts = Array.from({length:n+1}, (_,i) => i-1);
  for (let j=0; j<n; j++) {
    for (let i=0; i<=j; i++) {
      if (text[i] === text[j] && (j-i<2 || pal[i+1][j-1])) {
        pal[i][j] = true;
        cuts[j+1] = Math.min(cuts[j+1], cuts[i]+1);
      }
    }
  }
  return cuts[n];
}

console.log(String(min_cuts("abbaeae")));
```

```text
1
```

````

[Solve Palindrome Partitioning II in the Practice Center](/practice/code/palindrome-partitioning-ii/)

## Count noncrossing chord pairings

### By hand

Four labeled points sit on a circle. Of their three possible pairings, how many avoid a crossing?

<details><summary>Reveal the reasoning</summary>

Two. Joining opposite points to their opposite partners creates the sole crossing. The other two pairings use neighboring partners.

</details>

### Step 1 · Check the simple approach

Generate all pairings and test every chord pair for intersection. The number of candidates grows even faster than the number of valid drawings.

### Step 2 · Choose the first partner

Fix the partner of point one. Each side must have an even number of remaining points. A chord between the two sides would cross the fixed one. If there are k pairs on one side, the other has n−1−k. Multiply their independent counts and add over k.

| Three chords | Pairs left | Pairs right | Ways |
| --- | --- | --- | --- |
| Partner 2 | 0 | 2 | 1 × 2 |
| Partner 4 | 1 | 1 | 1 × 1 |
| Partner 6 | 2 | 0 | 2 × 1 |
| All choices | — | — | 5 |

If the first chord leaves k pairs on one side, there are n−1−k on the other. No valid chord can cross between them. Independent choices multiply and alternative first partners add. O(n²) time, O(n) space.

### Run the example

````carousel

```python
def chord_ways(n):
    ways = [1]
    for p in range(1, n+1):
        total = sum(ways[k]*ways[p-1-k] for k in range(p))
        ways.append(total % 1_000_000_007)
    return ways[n]

print(chord_ways(4))
```

```text
14
```

<!-- slide -->

```javascript
function chord_ways(n) {
  const ways = [1n];
  for (let p=1; p<=n; p++) {
    let total = 0n;
    for (let k=0; k<p; k++) total += ways[k]*ways[p-1-k];
    ways.push(total % 1000000007n);
  }
  return ways[n];
}

console.log(String(chord_ways(4)));
```

```text
14
```

````

[Solve Intersecting Chords in a Circle in the Practice Center](/practice/code/intersecting-chords-in-a-circle/)

## Identify when a problem needs two prefixes

### By hand

Can aa and ab form abaa? What goes wrong if you always take the first matching character from aa?

<details><summary>Reveal the reasoning</summary>

Yes. Take ab from the second source, then aa from the first. Taking the first a from aa would leave both available heads equal to a when the required next letter is b.

</details>

### Step 1 · Find the repeated work

Branch whenever both source heads match the target. With many repeated letters the same pair of source positions appears along many paths.

### Step 2 · Advance either source

This state uses two consumed prefix lengths. If i letters came from A and j from B, the consumed target length must be i+j. Check both possible sources for the last letter. Reject a length mismatch before indexing the target.

![Target a b a a. Source B B A A.](images/interleaving-strings.svg)

*Taking both letters from B first preserves the order of both sources.*

| A consumed | B consumed | Target prefix | Possible |
| --- | --- | --- | --- |
| 0 | 0 | empty | yes |
| 1 | 0 | a | yes |
| 0 | 1 | a | yes |
| 1 | 1 | ab | no |
| 0 | 2 | ab | yes |
| 2 | 2 | abaa | yes |

The next target prefix has length i+j. A reachable predecessor above can supply the last character from a and one to the left can supply it from b. Preserve both alternatives on ties. O((m+1)(n+1)) time and O(n+1) space.

### Run the example

````carousel

```python
def weaves(a, b, target):
    if len(a)+len(b) != len(target):
        return False
    dp = [True] + [False]*len(b)
    for i in range(len(a)+1):
        for j in range(len(b)+1):
            if i+j == 0:
                continue
            ch = target[i+j-1]
            above = i > 0 and dp[j] and a[i-1] == ch
            left = j > 0 and dp[j-1] and b[j-1] == ch
            dp[j] = left or above
    return dp[-1]

print(weaves("aa","ab","abaa"))
```

```text
True
```

<!-- slide -->

```javascript
function weaves(a,b,target) {
  if (a.length+b.length !== target.length) return false;
  const dp = Array(b.length+1).fill(false);
  dp[0] = true;
  for (let i=0; i<=a.length; i++) {
    for (let j=0; j<=b.length; j++) {
      if (i+j === 0) continue;
      const ch = target[i+j-1];
      dp[j] = (i>0 && dp[j] && a[i-1] === ch) ||
        (j>0 && dp[j-1] && b[j-1] === ch);
    }
  }
  return dp[b.length];
}

console.log(String(weaves("aa","ab","abaa")));
```

```text
true
```

````

[Solve Interleaving Strings in the Practice Center](/practice/code/interleaving-strings/)

## Reduce two dimensions to a strict sequence

### By hand

Can envelopes (2,2), (2,3) and (3,4) all nest?

<details><summary>Reveal the reasoning</summary>

No. The first two have equal widths. Either fits inside the third, so the answer is two.

</details>

### Step 1 · Try the direct solution

After sorting by width, try every earlier envelope as the predecessor. Comparing both dimensions gives a correct O(n²) baseline.

### Step 2 · Break width ties

Sort by width increasing and by height decreasing within a shared width. Now a strictly increasing height subsequence cannot contain two envelopes from the same width group. Run the tails algorithm on heights. Rotation is not permitted.

| Sorted pair | Heights processed | Tails |
| --- | --- | --- |
| 2 by 3 | 3 | 3 |
| 2 by 2 | 3 2 | 2 |
| 3 by 4 | 3 2 4 | 2 4 |

Sort equal widths by descending height to prevent a strictly increasing height sequence from taking two of them. Maintain the least possible tail for each chain length. O(n log n) time and O(n) space.

### Run the example

````carousel

```python
def nest(envelopes):
    from bisect import bisect_left
    tails = []
    for w,h in sorted(envelopes, key=lambda e: (e[0], -e[1])):
        i = bisect_left(tails, h)
        if i == len(tails):
            tails.append(h)
        else:
            tails[i] = h
    return len(tails)

print(nest([[2,2],[2,3],[3,4]]))
```

```text
2
```

<!-- slide -->

```javascript
function nest(envelopes) {
  const tails = [];
  const sorted = [...envelopes].sort((a,b) => a[0]-b[0] || b[1]-a[1]);
  for (const [,h] of sorted) {
    let lo = 0, hi = tails.length;
    while (lo < hi) {
      const mid = (lo+hi) >> 1;
      if (tails[mid] < h) lo = mid+1;
      else hi = mid;
    }
    tails[lo] = h;
  }
  return tails.length;
}

console.log(String(nest([[2,2],[2,3],[3,4]])));
```

```text
2
```

````

[Solve Russian Doll Envelopes in the Practice Center](/practice/code/russian-doll-envelopes/)

## Tricks and traps

| Task | Technique | Watch for |
|---|---|---|
| Price the last matrix product | Choose the last split | Minimizing only the first product |
| Cut only between palindrome blocks | Close a palindrome suffix | Counting blocks instead of cuts |
| Count noncrossing chord pairings | Choose the first partner | Multiplying alternatives instead of adding |
| Identify when a problem needs two prefixes | Advance either source | Greedily taking the first matching head |
| Reduce two dimensions to a strict sequence | Break width ties | Sorting tied heights upward |

## Cheat sheet

- **Choose the last split** — Combine two subcosts and a final product.
- **Close a palindrome suffix** — The first block needs no separator.
- **Choose the first partner** — Multiply independent regions and add over partners.
- **Advance either source** — The next target position is fixed by i+j.
- **Break width ties** — Equal widths need decreasing heights.

## Practice

**1.** What is the chain cost of a single matrix?

<details><summary>Check your answer</summary>

0. There is no product to evaluate.

</details>

**2.** Why is the ordinary matrix-chain algorithm cubic?

<details><summary>Check your answer</summary>

Quadratic intervals and linear splits. Each endpoint pair can have many internal split positions.

</details>

**3.** How many noncrossing pairings for four labeled points?

<details><summary>Check your answer</summary>

2. One of the three possible pairings crosses.

</details>

**4.** Does ab and cd interleave to adbc?

<details><summary>Check your answer</summary>

No. The d occurs before c, reversing their required order.

</details>

## Project · Replay a multiplication plan

Build a parenthesization planner. Return the cost, expression and output dimensions for each internal multiplication. Replay the expression to verify the total. Compare against all parenthesizations for chains of at most six matrices. Add a deterministic tie rule for equal dimensions.

## Interview questions

> [!interview] Why can the cheapest subchain be reused in every parent?
> Its outside dimensions depend only on its endpoints. Replacing its evaluation order changes the internal cost without changing any later multiplication shape. The proof assumes ordinary scalar multiplication costs.

> [!interview] Why is a longest palindromic subsequence insufficient?
> A partition cannot skip letters. For abca, a subsequence such as aba uses a gap, while no contiguous block longer than one is a palindrome. Three cuts are necessary.

> [!interview] Why does multiplying the two counts avoid double counting?
> Fixing the first chord uniquely determines its two regions. Each valid drawing restricts to one drawing in each region. Conversely any such pair can be joined safely to the fixed chord. Different partners give disjoint families.

> [!interview] Why is a third target index unnecessary?
> Every legal move consumes exactly one character from one source and one from the target. The sum i+j is invariant. A separate target coordinate would store many impossible combinations.

> [!interview] Can the tails array itself be printed as a valid envelope chain?
> No. Each entry may have been replaced at a different point in the scan. Save original indices and predecessor links when replacing tails. Reconstruct from the longest tail after the scan.

## Quiz

1. How many dimension entries describe five compatible matrices?
2. Which intervals are solved first?
3. How many cuts split aab into palindromes at minimum?
4. Which requirement distinguishes palindrome blocks from subsequences?
5. Why multiply counts on two sides of a fixed chord?
6. How should equal envelope widths be ordered before height LIS?

<details><summary>Check your answers</summary>

1. 6. Adjacent matrices share one dimension.
2. Shortest. Every split uses shorter chains.
3. 1. Separate aa from b.
4. Contiguous coverage. Every input letter must belong to one block.
5. Choices are independent. Every valid drawing on one side combines with every drawing on the other.
6. Descending height. A strict increasing run cannot then take two envelopes with equal width.

</details>

[Take the full 16-question quiz with explanations](/practice/quiz/dynamic-programming-6/)

## Glossary

- **Split point** — The boundary between two consecutive subchains.
- **Partition** — Consecutive nonempty blocks covering every character exactly once.
- **Catalan recurrence** — A sum over products of independent left and right structures.
- **Interleaving** — A merge that preserves the order within each source.
- **Tie order** — How equal values in the first sort key are ordered.

## Practice problems for this lecture

Compare the interval tasks with the two-prefix merge and the envelope sort. Before writing a loop, say what each of the two indices represents.

| Problem | What to work out | Level | |
|---|---|---|---|
| Longest Palindromic Subsequence | Wrap matching ends | Medium | [Solve it now](/practice/code/longest-palindromic-subsequence/) |
| Matrix Chain Multiplication | Choose the last split | Medium | [Solve it now](/practice/code/matrix-chain-multiplication/) |
| Russian Doll Envelopes | Break width ties | Medium | [Solve it now](/practice/code/russian-doll-envelopes/) |
| Interleaving Strings | Advance either source | Medium | [Solve it now](/practice/code/interleaving-strings/) |
| Palindrome Partitioning II | Close a palindrome suffix | Medium | [Solve it now](/practice/code/palindrome-partitioning-ii/) |

## Go deeper on the site

- [Lecture 78 on the problem map](/practice/problem-map/#lecture-78)
- [Advanced DSA 4](../README.md)
- [Backtracking 1](../../06-advanced-dsa-3/12-backtracking-1/README.md)

## Further reading & sources

- [CP-Algorithms · Intro to DP](https://cp-algorithms.com/dynamic_programming/intro-to-dp.html)

## Next

Previous: [Dynamic Programming 5](../05-dynamic-programming-5/README.md) · Next: [Graphs 1](../07-graphs-1/README.md) · Track overview: [Track: Advanced DSA 4](../README.md)
