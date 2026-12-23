# Dynamic Programming 4

<!-- hero: strings -->
**Track 07: Advanced DSA 4 · Lecture 76 of 182 · Day 79** · Prerequisites: [Dynamic Programming 3](../03-dynamic-programming-3/README.md).

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/07-advanced-dsa-4/04-dynamic-programming-4.pdf) (8 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. A prefix length of zero describes an empty string.
> 2. An LCS match extends the diagonal.
> 3. An edit table prices three last actions.
> 4. Counting target embeddings keeps skip and take branches.
> 5. A wildcard star can consume nothing.

## Roadmap

A release tool compares two versions of a configuration key. It can highlight what survived, estimate the number of edits, count where a short tag appears or check a wildcard rule. The same pair of cursor positions serves all four jobs. The values stored at those positions mean different things.

> [!key] For strings a and b, cell (i,j) describes their first i and j characters. Decide what an empty prefix means, then ask which final action could have produced the cell.

## Keep the longest shared order

### By hand

Can ACE be preserved in ABCDE and ACE? Is it a common substring too?

<details><summary>Reveal the reasoning</summary>

It is a common subsequence of length three. In ABCDE the letters are separated so ACE is not a contiguous substring there.

</details>

### Step 1 · Trace the direct approach

Generate all subsequences of the shorter string and scan the other for each one. Even a twenty-character source can create over a million index sets.

### Step 2 · Match or drop

L(i,j) is the longest common subsequence length for two prefixes. Empty prefixes give zero. Equal last characters extend the diagonal. Otherwise drop one ending and take the larger of above and left. A mismatch cannot use both endings as its final match.

![LCS · cat / cut 0,0,0,0 0,1,1,1 0,1,1,1 0,1,1,2. Edits · cat / cut 0,1,2,3 1,0,1,2 2,1,1,2 3,2,2,1.](images/longest-common-subsequence.svg)

*Read cat down and cut across after the empty borders. Two shared letters, one edit.*

| A prefix vs ACE | empty | A | C | E |
| --- | --- | --- | --- | --- |
| empty | 0 | 0 | 0 | 0 |
| A | 0 | 1 | 1 | 1 |
| AB | 0 | 1 | 1 | 1 |
| ABC | 0 | 1 | 2 | 2 |
| ABCD | 0 | 1 | 2 | 2 |
| ABCDE | 0 | 1 | 2 | 3 |

For lengths m and n the table has (m+1)(n+1) entries. It takes O(mn) time for nonempty strings. Keeping only the active row and its predecessor reduces storage to O(n).

Switch from LCS to edit distance. Check the empty borders first, then follow the mismatch in the center.

<!-- play: dp-words -->

### Run the example

````carousel

```python
def lcs_length(a, b):

    table = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            if a[i - 1] == b[j - 1]:
                table[i][j] = table[i - 1][j - 1] + 1
            else:
                table[i][j] = max(table[i - 1][j], table[i][j - 1])
    return table[len(a)][len(b)]

print(lcs_length("ABCDE","ACE"))
```

```text
3
```

<!-- slide -->

```javascript
function lcs_length(a,b) {
  const dp = Array.from({length:a.length+1}, () => Array(b.length+1).fill(0));
  for (let i=1; i<=a.length; i++)
    for (let j=1; j<=b.length; j++)
      dp[i][j] = a[i-1] === b[j-1] ? dp[i-1][j-1]+1
        : Math.max(dp[i-1][j],dp[i][j-1]);
  return dp[a.length][b.length];
}

console.log(String(lcs_length("ABCDE","ACE")));
```

```text
3
```

````

[Solve Longest Common Subsequence in the Practice Center](/practice/code/longest-common-subsequence/)

## Charge for the last edit

### By hand

What does it cost to change cat to cut? Would deleting and inserting be necessary?

<details><summary>Reveal the reasoning</summary>

A single replacement changes a into u. Forcing a deletion and insertion would charge two operations.

</details>

### Step 1 · Test the first idea

Trying all edit scripts repeats the same remaining prefix pairs. Allowing arbitrary edits anywhere also creates cycles such as inserting and then deleting a character.

### Step 2 · Price the last action

Convert prefixes. Above removes the final source character. Left inserts the target ending. The diagonal copies a match for free or pays one for a replacement. Initialize the first row and column with their lengths.

| cat vs cut | empty | c | u | t |
| --- | --- | --- | --- | --- |
| empty | 0 | 1 | 2 | 3 |
| c | 1 | 0 | 1 | 2 |
| ca | 2 | 1 | 1 | 2 |
| cat | 3 | 2 | 2 | 1 |

For positive string lengths m and n, filling every pair of prefixes takes O(mn) time. O(n) working memory suffices for the cost. Retain the full table for simple traceback.

### Run the example

````carousel

```python
def edit_distance(a, b):

    table = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i in range(len(a) + 1):
        table[i][0] = i
    for j in range(len(b) + 1):
        table[0][j] = j
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            if a[i - 1] == b[j - 1]:
                table[i][j] = table[i - 1][j - 1]
            else:
                table[i][j] = 1 + min(table[i - 1][j],
                                      table[i][j - 1],
                                      table[i - 1][j - 1])
    return table[len(a)][len(b)]

print(edit_distance("cat","cut"))
```

```text
1
```

<!-- slide -->

```javascript
function edit_distance(a,b) {
  const dp = Array.from({length:a.length+1}, (_,i) => [i]);
  dp[0] = Array.from({length:b.length+1}, (_,j) => j);
  for (let i=1; i<=a.length; i++) {
    for (let j=1; j<=b.length; j++) {
      const cost = a[i-1] === b[j-1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i-1][j]+1, dp[i][j-1]+1, dp[i-1][j-1]+cost);
    }
  }
  return dp[a.length][b.length];
}

console.log(String(edit_distance("cat","cut")));
```

```text
1
```

````

[Solve Edit Distance in the Practice Center](/practice/code/edit-distance/)

## Count embeddings of a tag

### By hand

How many pairs of positions in aaa spell aa?

<details><summary>Reveal the reasoning</summary>

Three. Choose positions (0,1), (0,2) or (1,2). Every result prints the same word but the index selections differ.

</details>

### Step 1 · Check the simple approach

Generating all source subsets repeats prefix work. Converting the selected words to a set would also erase exactly the multiplicity we need.

### Step 2 · Count index selections

For each source letter keep every old count for skipping it. If it matches target position j−1, also add ways[j−1]. Move right to left across the target so a new source position cannot be consumed twice.

![Source ∅ a aa aaa. Ways to aa 0 0 1 3.](images/count-target-subsequences.svg)

*Three pairs of positions spell the same two-letter target.*

| Source prefix | empty | a | aa |
| --- | --- | --- | --- |
| empty | 1 | 0 | 0 |
| a | 1 | 1 | 0 |
| aa | 1 | 2 | 1 |
| aaa | 1 | 3 | 3 |

Skipping keeps the old count. On equality using the new source position adds the previous count for a target one shorter. Descending order prevents reusing one source letter twice. O(mn) additions and O(n) counts for target length n.

### Run the example

````carousel

```python
def embedding_count(source, target):
    ways = [1] + [0]*len(target)
    for ch in source:
        for j in range(len(target), 0, -1):
            if ch == target[j-1]:
                ways[j] += ways[j-1]
    return ways[-1]

print(embedding_count("aaa","aa"))
```

```text
3
```

<!-- slide -->

```javascript
function embedding_count(source,target) {
  const ways = Array(target.length+1).fill(0n);
  ways[0] = 1n;
  for (const ch of source)
    for (let j=target.length; j>0; j--)
      if (ch === target[j-1]) ways[j] += ways[j-1];
  return ways[target.length];
}

console.log(String(embedding_count("aaa","aa")));
```

```text
3
```

````

[Solve Distinct Subsequences in the Practice Center](/practice/code/count-target-subsequences/)

## Match a whole wildcard pattern

### By hand

Does `a*b` match ab and axxb? Does it match axxbc?

<details><summary>Reveal the reasoning</summary>

It matches the first two. The star can consume zero or two letters. The final c in the third string remains unmatched.

</details>

### Step 1 · Find the repeated work

Trying every possible length for each star branches heavily. Adjacent stars explore many identical suffixes.

### Step 2 · Consume or skip a star

Here ? consumes exactly one letter. The wildcard * either disappears, reading the current row to the left, or consumes one more text letter, reading above. Only a leading run of stars can match empty text. Accept only the bottom-right cell.

![Token a * b. Consumes a xx b.](images/regular-expression-match.svg)

*The wildcard absorbs both middle letters in axxb.*

| Text vs `a*b` | empty | a | `a*` | `a*b` |
| --- | --- | --- | --- | --- |
| empty | yes | no | no | no |
| a | no | yes | yes | no |
| ax | no | no | yes | no |
| axb | no | no | yes | yes |

The table matches prefixes. A star uses either the current row to its left or the previous row above. A literal or question mark consumes one character and moves diagonally. O(mn) time and O(pattern length) space.

### Run the example

````carousel

```python
def wildcard(text, pattern):
    dp = [True] + [False]*len(pattern)
    for j,p in enumerate(pattern, 1):
        dp[j] = dp[j-1] and p == '*'
    for ch in text:
        diagonal, dp[0] = dp[0], False
        for j,p in enumerate(pattern, 1):
            above = dp[j]
            if p == '*':
                dp[j] = dp[j-1] or above
            else:
                dp[j] = diagonal and p in ('?', ch)
            diagonal = above
    return dp[-1]

print(wildcard("axb","a*b"))
```

```text
True
```

<!-- slide -->

```javascript
function wildcard(text, pattern) {
  const dp = Array(pattern.length+1).fill(false);
  dp[0] = true;
  for (let j=1; j<=pattern.length; j++)
    dp[j] = dp[j-1] && pattern[j-1] === "*";
  for (const ch of text) {
    let diagonal = dp[0];
    dp[0] = false;
    for (let j=1; j<=pattern.length; j++) {
      const above = dp[j], p = pattern[j-1];
      dp[j] = p === "*" ? dp[j-1] || above
        : diagonal && (p === "?" || p === ch);
      diagonal = above;
    }
  }
  return dp[pattern.length];
}

console.log(String(wildcard("axb","a*b")));
```

```text
true
```

````

[Solve Regular Expression Match in the Practice Center](/practice/code/regular-expression-match/)

## Tricks and traps

| Task | Technique | Watch for |
|---|---|---|
| Keep the longest shared order | Match or drop | Requiring contiguity |
| Charge for the last edit | Price the last action | Making empty prefixes free |
| Count embeddings of a tag | Count index selections | Reusing one source character |
| Match a whole wildcard pattern | Consume or skip a star | Mixing glob and regex syntax |

## Cheat sheet

- **Match or drop** — A match extends the diagonal by one.
- **Price the last action** — Use insertion, deletion and substitution costs.
- **Count index selections** — Update target positions from right to left.
- **Consume or skip a star** — A wildcard star can skip one token.

## Practice

**1.** What is the LCS length of ABCDE and ACE?

<details><summary>Check your answer</summary>

3. Gaps can be skipped.

</details>

**2.** What must a common substring preserve that a subsequence may skip?

<details><summary>Check your answer</summary>

Contiguity. A substring cannot jump over an interior letter.

</details>

**3.** How many embeddings of aa occur in aaa?

<details><summary>Check your answer</summary>

3. Choose two of the three positions.

</details>

**4.** Does wildcard a*b match ab?

<details><summary>Check your answer</summary>

Yes. The star may consume zero characters.

</details>

## Project · Build a diff tool

Build a tiny diff tool. Print a longest shared subsequence and an edit script for cart and cat. Apply the script and compare with the target. Add a counter for the number of index selections spelling a repeated tag. Keep the three outputs separate.

## Interview questions

> [!interview] What changes for a common substring?
> A mismatch breaks the contiguous run. Store the length of a matching suffix ending here, reset it to zero on mismatch and track the maximum over every cell.

> [!interview] Can LCS replace edit distance?
> With insertions and deletions only, the cost is m+n−2L. For a and b that yields two, while one allowed replacement costs one. The operation set determines the recurrence.

> [!interview] Why is the empty target column always one?
> There is exactly one way to choose no positions in any source prefix. Different ways of thinking about deleted letters do not create different empty index lists.

> [!interview] Why must matching consume the entire input?
> A true cell before the last row describes a match to a prefix. Searching for any matching substring is a separate problem with different initialization and acceptance rules.

## Quiz

1. What does cell (2,3) compare in a prefix table?
2. Which transition applies at matching LCS endings?
3. What is the edit cost from empty to cat?
4. What cost relates LCS to insertion and deletion only?
5. How many index selections spell the empty target?
6. Can wildcard abc match abcd as a whole?

<details><summary>Check your answers</summary>

1. First two and first three letters. Coordinates are consumed lengths.
2. One plus diagonal. The match extends two shorter prefixes.
3. 3. Insert three characters.
4. m+n−2L. Every shared letter saves one deletion and one insertion.
5. 1. The empty index list is unique.
6. No. The last character is unconsumed.

</details>

[Take the full 16-question quiz with explanations](/practice/quiz/dynamic-programming-4/)

## Glossary

- **Subsequence** — Characters kept in order with gaps allowed.
- **Edit distance** — Minimum unit-cost insertions, deletions and substitutions.
- **Embedding** — One increasing sequence of source positions that spells the target.
- **Wildcard** — A pattern token standing for a character or a run of characters.

## Practice problems for this lecture

Try the string examples above first. The assigned set revisits [packing and exact fills](../03-dynamic-programming-3/README.md) and finishes with a counting exercise.

| Problem | What to work out | Level | |
|---|---|---|---|
| Unbounded Knapsack | Reuse the current row | Medium | [Solve it now](/practice/code/unbounded-knapsack/) |
| 0-1 Knapsack | Read the previous row | Medium | [Solve it now](/practice/code/zero-one-knapsack/) |
| Buying Candies | Price a whole packet | Medium | [Solve it now](/practice/code/buying-candies/) |
| Tushar's Birthday Party | Meet an exact need | Medium | [Solve it now](/practice/code/tushar-s-birthday-party/) |
| Ways to send the signal | Remember the last bit | Easy | [Solve it now](/practice/code/ways-to-send-the-signal/) |

## Go deeper on the site

- [Lecture 76 on the problem map](/practice/problem-map/#lecture-76)
- [Advanced DSA 4](../README.md)
- [Backtracking 1](../../06-advanced-dsa-3/12-backtracking-1/README.md)

## Further reading & sources

- [CP-Algorithms · Intro to DP](https://cp-algorithms.com/dynamic_programming/intro-to-dp.html)

## Next

Previous: [Dynamic Programming 3](../03-dynamic-programming-3/README.md) · Next: [Dynamic Programming 5](../05-dynamic-programming-5/README.md) · Track overview: [Track: Advanced DSA 4](../README.md)
