# Dynamic Programming 4
*Two cursors, one table*

> [!oneline] For strings a and b, cell (i,j) describes their first i and j characters. Decide what an empty prefix means, then ask which final action could have produced the cell.

## Read the final letters first

A release tool compares two versions of a configuration key. It can highlight what survived, estimate the number of edits, count where a short tag appears or check a wildcard rule. The same pair of cursor positions serves all four jobs. The values stored at those positions mean different things.

```mermaid
flowchart TD
  A["cat vs cut"]:::blue --> B["Keep t"]:::blue
  B --> C["ca vs cu"]:::blue
  C --> D["Replace a by u"]:::green
  D --> E["c vs c"]:::green
```
Figure: A free final match exposes one paid substitution. The initial c also matches.

## 1 · Keep the longest shared order

Can ACE be preserved in ABCDE and ACE? Is it a common substring too?

It is a common subsequence of length three. In ABCDE the letters are separated so ACE is not a contiguous substring there.

| A prefix vs ACE | empty | A | C | E |
| --- | --- | --- | --- | --- |
| empty | 0 | 0 | 0 | 0 |
| A | 0 | 1 | 1 | 1 |
| AB | 0 | 1 | 1 | 1 |
| ABC | 0 | 1 | 2 | 2 |
| ABCD | 0 | 1 | 2 | 2 |
| ABCDE | 0 | 1 | 2 | 3 |

Generate all subsequences of the shorter string and scan the other for each one. Even a twenty-character source can create over a million index sets.

L(i,j) is the longest common subsequence length for two prefixes. Empty prefixes give zero. Equal last characters extend the diagonal. Otherwise drop one ending and take the larger of above and left. A mismatch cannot use both endings as its final match.

```pseudo
zero the first row and column
for both nonempty prefixes
    on a match take 1 + diagonal
    otherwise take max(above, left)
```

For lengths m and n the table has (m+1)(n+1) entries. It takes O(mn) time for nonempty strings. Keeping only the active row and its predecessor reduces storage to O(n).

> [!worked] Match or drop in detail
> Trace backward from the bottom right. A match emits one character and moves diagonally. At a mismatch follow a neighbor with the same score. Reverse the emitted letters. For AB and BA either A or B is a valid witness. The score is unique even when the witness is not.

## 2 · Charge for the last edit

What does it cost to change cat to cut? Would deleting and inserting be necessary?

A single replacement changes a into u. Forcing a deletion and insertion would charge two operations.

| cat vs cut | empty | c | u | t |
| --- | --- | --- | --- | --- |
| empty | 0 | 1 | 2 | 3 |
| c | 1 | 0 | 1 | 2 |
| ca | 2 | 1 | 1 | 2 |
| cat | 3 | 2 | 2 | 1 |

Trying all edit scripts repeats the same remaining prefix pairs. Allowing arbitrary edits anywhere also creates cycles such as inserting and then deleting a character.

Convert prefixes. Above removes the final source character. Left inserts the target ending. The diagonal copies a match for free or pays one for a replacement. Initialize the first row and column with their lengths.

```pseudo
D[i,0] = i and D[0,j] = j
for positive i and j
    cost = 0 when endings match, otherwise 1
    D[i,j] = min(above + 1, left + 1, diagonal + cost)
```

For positive string lengths m and n, filling every pair of prefixes takes O(mn) time. O(n) working memory suffices for the cost. Retain the full table for simple traceback.

> [!worked] Price the last action in detail
> If substitutions cost three and insertion and deletion each cost one, replacing a with b directly is dominated by deleting and inserting. Keep all three alternatives even when the operation names sound interchangeable. A useful check for unit costs is that the answer lies between the absolute length difference and the larger length.

## 3 · Count embeddings of a tag

How many pairs of positions in aaa spell aa?

Three. Choose positions (0,1), (0,2) or (1,2). Every result prints the same word but the index selections differ.

| Source prefix | empty | a | aa |
| --- | --- | --- | --- |
| empty | 1 | 0 | 0 |
| a | 1 | 1 | 0 |
| aa | 1 | 2 | 1 |
| aaa | 1 | 3 | 3 |

Generating all source subsets repeats prefix work. Converting the selected words to a set would also erase exactly the multiplicity we need.

For each source letter keep every old count for skipping it. If it matches target position j−1, also add ways[j−1]. Move right to left across the target so a new source position cannot be consumed twice.

```pseudo
ways[0] = 1
for each source character
    for target length j decreasing to 1
        if current characters match
            ways[j] += ways[j-1]
```

Skipping keeps the old count. On equality using the new source position adds the previous count for a target one shorter. Descending order prevents reusing one source letter twice. O(mn) additions and O(n) counts for target length n.

> [!worked] Count index selections in detail
> On source a and target aa, a forward update first writes one into the first target column and then reads that new one into the second. It invents a second source position. A one-letter failing input demonstrates the same temporal dependency as single-use knapsack.

## 4 · Match a whole wildcard pattern

Does a*b match ab and axxb? Does it match axxbc?

It matches the first two. The star can consume zero or two letters. The final c in the third string remains unmatched.

| Text vs a*b | empty | a | a* | a*b |
| --- | --- | --- | --- | --- |
| empty | yes | no | no | no |
| a | no | yes | yes | no |
| ax | no | no | yes | no |
| axb | no | no | yes | yes |

Trying every possible length for each star branches heavily. Adjacent stars explore many identical suffixes.

Here ? consumes exactly one letter. The wildcard * either disappears, reading the current row to the left, or consumes one more text letter, reading above. Only a leading run of stars can match empty text. Accept only the bottom-right cell.

```pseudo
match[0,0] = true
extend the empty row through leading stars only
for each text and pattern prefix
    star takes left OR above
    otherwise require diagonal AND a compatible character
```

The table matches prefixes. A star uses either the current row to its left or the previous row above. A literal or question mark consumes one character and moves diagonally. O(mn) time and O(pattern length) space.

> [!worked] Consume or skip a star in detail
> Under glob syntax a* starts with a literal a and can then consume any suffix. Under the reduced regular-expression syntax in the next lesson, a* means zero or more copies of a. Test the empty string and the word ab before deciding which implementation matches a specification.

## Design lab · Output an edit script

A synchronization tool must explain how cart became cat. Start at the bottom-right cell of a unit-cost edit table. The final t matches for free. At car versus ca, deleting r leaves the equal prefixes ca. Walk diagonally through a and c. Reverse the recorded actions before replay.

| Source prefix | Empty | c | ca | cat |
|---|---|---|---|---|
| Empty | 0 | 1 | 2 | 3 |
| c | 1 | 0 | 1 | 2 |
| ca | 2 | 1 | 0 | 1 |
| car | 3 | 2 | 1 | 1 |
| cart | 4 | 3 | 2 | 1 |

```mermaid
flowchart TD
  A["cart to cat|cost 1"]:::blue --> B["Keep t|car to ca"]:::green
  B --> C["Delete r|ca to ca"]:::grey
  C --> D["Keep a and c|cost 0"]:::green
```
Figure: Backtracking consumes prefixes. Replay consumes the original string from left to right.

### Keep the cursors separate

Copy and replace consume a source letter and emit a destination letter. Delete consumes a source letter without output. Insert emits a destination letter without consuming source. Constructing a fresh output buffer avoids adjusting every later edit index when an insertion shifts the text.

```pseudo
source index = 0
for action in forward script
    if copy then emit current source letter
    if insert or replace then emit supplied destination letter
    if action is not insert then advance source index
require every source letter consumed
require output equals requested target
```

### Investigate ties

For ab to ba both replacements cost two. Deleting the first a and inserting a at the end also costs two. Choose a fixed order among equally cheap predecessor edges. Independent tests should check replay and total cost while accepting any optimum unless tie order is part of the interface.

> [!mistakes] A neighboring score alone does not identify an edit
> A predecessor is legal only when its score plus the action cost equals the current score. A diagonal copy requires matching characters. Reading just the smallest adjacent number can claim an impossible free edit.

### Compare two meanings of similarity

For cart and cat, LCS length three gives one deletion. For cat and cut, LCS length two implies one deletion and one insertion if replacement is forbidden. Allowing replacement reduces that cost to one. Define the allowed actions before showing users a difference score.

## Practice workbook

For each problem, predict the result on paper. Change one constraint and check whether the same state still works.

### Unbounded Knapsack

Maximize total value with total weight at most capacity. Each item type is reusable without limit. The two equal-length lists hold at most 100 types. Weights are positive integers up to 10000, values are integers in [0,100000]. Capacity is an integer from 0 to 10000.

Three copies of weight two fit in six. A three-unit item worth seven at capacity seven gives fourteen with one unit unused. Requiring a perfect fill would make that request impossible.

**Watch for** — Keeping a descending sweep. Scan capacities upward to allow another copy.

### 0-1 Knapsack

Return the largest total value you can carry. Each item can be taken at most once, which is the "0/1" in the name.

One two-unit kit in four units still earns four. At capacity five a weight-two value-four item and a weight-three value-five item both fit. A capacity-six result stays at nine.

**Watch for** — Spending one kit twice. Scan capacities downward for single use.

### Buying Candies

Type i is a packet with counts[i] candies, each worth scores[i] sweetness. Buy whole packets at prices[i], with unlimited copies and total cost at most budget. Return maximum sweetness. Equal-length lists of up to 100 positive integers each at most 1000. Budget is an integer in [0,10000].

Two packets of two sweets worth three score twelve. At budget six a packet costing four worth eight loses to two packets costing three worth six each. A locally larger packet need not be the best load.

**Watch for** — Ignoring candies per packet. Multiply count by sweetness before the update.

### Tushar's Birthday Party

Each guest must receive exactly their required fill. Dishes cannot be split or shared. Dish i supplies fills[i] for costs[i] and can be ordered repeatedly. Return minimum combined cost, or -1 if impossible. Up to 1000 integer needs in [0,10000] and up to 100 dish types with positive integer fills and costs no larger than 10000.

One dish of four cannot be split between two people. For needs two and three with a unit dish costing three and a two-unit dish costing four, the independent minimum costs are four and seven. Total eleven.

**Watch for** — Pooling separate appetites. Only zero fill is initially reachable.

### Ways to send the signal

Count binary strings of length n containing no consecutive ones. Return the result modulo 1,000,000,007. Include the empty string for n = 0. Integer n lies in [0,100000].

There are five legal strings of length three. List 000, 001, 010, 100 and 101. Three end in zero and two end in one. The next state has five ending in zero and three ending in one.

**Watch for** — Appending one after one. Only a zero-ending prefix permits a one.

## Implementation challenge

Build a tiny diff tool. Print a longest shared subsequence and an edit script for cart and cat. Apply the script and compare with the target. Add a counter for the number of index selections spelling a repeated tag. Keep the three outputs separate.

### Review checklist

| Task | Technique | Watch for |
|---|---|---|
| Keep the longest shared order | Match or drop | Requiring contiguity |
| Charge for the last edit | Price the last action | Making empty prefixes free |
| Count embeddings of a tag | Count index selections | Reusing one source character |
| Match a whole wildcard pattern | Consume or skip a star | Mixing glob and regex syntax |

## Practice with explanations

**1. What does cell (2,3) compare in a prefix table?**

First two and first three letters. Coordinates are consumed lengths.

**2. What is the LCS with an empty string?**

0. No letter can be shared.

**3. Which transition applies at mismatching LCS endings?**

Maximum of above and left. Drop either unmatched ending.

**4. What is the edit cost from empty to cat?**

3. Insert three characters.

**5. Which edit comes from above when rows track source prefixes?**

Deletion. Remove the extra source character.

**6. How many embeddings of aa occur in aaa?**

3. Choose two of the three positions.

**7. How many index selections spell the empty target?**

1. The empty index list is unique.

**8. Does wildcard a*b match ab?**

Yes. The star may consume zero characters.

## Key terms

- **Subsequence** — Characters kept in order with gaps allowed.
- **Edit distance** — Minimum unit-cost insertions, deletions and substitutions.
- **Embedding** — One increasing sequence of source positions that spells the target.
- **Wildcard** — A pattern token standing for a character or a run of characters.

## Interview questions

### What changes for a common substring? {basic}

A mismatch breaks the contiguous run. Store the length of a matching suffix ending here, reset it to zero on mismatch and track the maximum over every cell.

### Can LCS replace edit distance? {tricky}

With insertions and deletions only, the cost is m+n−2L. For a and b that yields two, while one allowed replacement costs one. The operation set determines the recurrence.

### Why is the empty target column always one? {scenario}

There is exactly one way to choose no positions in any source prefix. Different ways of thinking about deleted letters do not create different empty index lists.

### Why must matching consume the entire input? {scenario}

A true cell before the last row describes a match to a prefix. Searching for any matching substring is a separate problem with different initialization and acceptance rules.

## Debugging clinic · One letter used twice

A tag counter reports one way to spell aa in the single-letter source a. Trace the counts for target lengths zero through two. Each source letter must contribute to at most one new position in any embedding.

| State | Empty | a | aa |
|---|---|---|---|
| Before reading | 1 | 0 | 0 |
| Update left to right | 1 | 1 | 1 |
| Update right to left | 1 | 1 | 0 |

The rightmost update needs the previous row’s count for a. A forward scan has just written a new one there. Descending target lengths leave the old count intact until it has been read.

**Regression test.** Append two more copies of a. After reading aa, the correct row is 1, 2, 1. After aaa it becomes 1, 3, 3. The last three counts come from keeping the old pair and forming two new pairs ending at the third letter.

> [!cheat]
> - **Match or drop** — A match extends the diagonal by one.
> - **Price the last action** — Use insertion, deletion and substitution costs.
> - **Count index selections** — Update target positions from right to left.
> - **Consume or skip a star** — A wildcard star can skip one token.
