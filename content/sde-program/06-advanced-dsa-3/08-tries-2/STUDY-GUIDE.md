# Tries 2
*Find the most different bit pattern*

> [!oneline] Follow a fixed-width path from the most significant bit. Prefer an opposite bit when maximizing XOR. For other applications, the same prefix tree can store a total, detect a conflict or identify the first unique path.

## Find the most different bit pattern

A dashboard stores 16 on/off settings in a number. It wants the pair with the largest numeric XOR, so a disagreement at the highest switch outweighs every lower switch combined. How can you choose a partner without comparing every pair?

```mermaid
flowchart TD
  N0["∅"]:::green --> N1["0"]:::blue
  N0 --> N2["1"]:::green
  N1 --> N3["00"]:::blue
  N1 --> N4["01"]:::blue
  N2 --> N5["10"]:::green
  N2 --> N6["11"]:::blue
```
Figure: A two-bit index. Query 01 chooses 10. 01 XOR 10 = 11.

Which prefixes distinguish 000, 001 and 110?

000 and 001 need all three bits. The single bit 1 identifies 110. A leading zero is part of the path.

## 1 · Choose a distinguishing prefix

Pairwise comparison of n keys of width W can cost O(n²W).

Count distinct keys below each node. Descend to the first count of one. Preserve width when converting numbers to bit strings, otherwise the same depth can describe different place values.

| Path | First count | Second | Third | Shortest |
| --- | --- | --- | --- | --- |
| 000 | 2 | 2 | 1 | 000 |
| 001 | 2 | 2 | 1 | 001 |
| 110 | 1 | 1 | 1 | 1 |

Construction and all lookups take O(nW). A variable-length word can be a prefix of another, so counts may never reach one. Numeric XOR still needs access to the full suffix after uniqueness.

> [!worked] Distinguish fixed-width keys
> A sensor stores decimal 1, 2 and 3 using three bits. A display strips leading zeros. Compare the trie built from display labels with one built from fixed-width paths.
>
> | Value | Display | Stored | Unique stored prefix |
> | --- | --- | --- | --- |
> | 1 | 1 | 001 | 00 |
> | 2 | 10 | 010 | 010 |
> | 3 | 11 | 011 | 011 |

The display string 1 ends above both 10 and 11, making ordinary prefix uniqueness impossible for that word. Padding aligns place values. If a path is compressed, retain its skipped bit sequence so future queries can still score those positions.

```pseudo
insert each distinct padded key and count visitors
for each key
    start at root
    for each bit from high to low
        descend along bit
        if count equals 1 report consumed prefix and stop
```

## 2 · Maximize XOR over a pair

Choose a partner for 5 among 3, 10 and 12 using four bits. Is the largest number the best partner?

5 XOR 3 = 6, 5 XOR 10 = 15 and 5 XOR 12 = 9. Partner 10 wins.

Compare every index pair. With 20,000 entries that requires 199,990,000 pair scores.

Insert the first number. For each later number search earlier paths from bit 15 down to 0. Follow the opposite bit if present and set that result bit, otherwise follow the matching edge. Insert the current number only after querying.

| Query bit | Desired | Candidates left | Score so far |
| --- | --- | --- | --- |
| 0 | 1 | 10 12 | 8 |
| 1 | 0 | 10 | 12 |
| 0 | 1 | 10 | 14 |
| 1 | 0 | 10 | 15 |

A high bit worth 2^b exceeds the sum 2^b − 1 of all lower weights. The greedy choice is therefore final. Each operation takes O(W) with at most 1 + nW nodes. Equal values at distinct indices are legal.

> [!worked] Maximize a pair score
> With six bits, compare 31 against candidates 0 and 63. One option differs at five low positions and the other only at the highest. A similarity metric counting changed switches would choose differently.
>
> | Candidate | Query | XOR | Decimal |
> | --- | --- | --- | --- |
> | 000000 | 011111 | 011111 | 31 |
> | 111111 | 011111 | 100000 | 32 |

A trie query optimizes numeric order. At the first branching decision leading to different scores, the branch with a one wins regardless of suffix. Counting differing positions assigns every bit equal weight, so that proof would fail.

```pseudo
insert first value
best = 0
for x in remaining values
    p = root and score = 0
    for b from W - 1 down to 0
        bit = (x >> b) AND 1
        if opposite exists follow it and set bit b in score
        otherwise follow bit
    best = max(best, score)
    insert x
return best
```

## 3 · Turn an interval into two prefixes

For [1,2,3], both [1,2] and [3] score 3. Which inclusive indices win?

(2,2). The one-element interval is shorter. If lengths also tie, choose the smaller start.

Fix a start, extend the end and maintain a running XOR. This takes quadratic time but only constant working space.

Equal prefix contributions cancel. For an exclusive end j, query P[j] against earlier P[i]. The score is P[j] XOR P[i] and the inclusive answer is (i,j−1). Seed zero at index 0. Query before inserting to exclude empty intervals.

| j | P[j] | Partner index i | Interval | Score |
| --- | --- | --- | --- | --- |
| 1 | 1 | 0 | 0..0 | 1 |
| 2 | 3 | 0 | 0..1 | 3 |
| 3 | 0 | 2 | 2..2 | 3 |

Store the latest index at a repeated prefix leaf. For a fixed end it gives the shortest interval with that score. Compare candidates globally by score descending, length ascending, then start ascending. Time and worst-case storage are O(nW).

> [!worked] Maximize interval XOR
> For [0,7,0,7], zero appears twice before the first 7. A map keeping the earliest occurrence finds a longer interval than necessary. Trace every exclusive end.
>
> | j | Prefix | Best i | Score | Winner so far |
> | --- | --- | --- | --- | --- |
> | 1 | 0 | 0 | 0 | 0..0 |
> | 2 | 7 | 1 | 7 | 1..1 |
> | 3 | 7 | 1 | 7 | 1..1 |
> | 4 | 0 | 3 | 7 | 1..1 |

At j = 4 the new singleton ties on score and length, but starts later. For fixed x, XOR with x maps distinct bit patterns to distinct scores. The only partners tying within one query are duplicate occurrences of one prefix pattern.

```pseudo
store prefix 0 at index 0
running = 0 and best = missing
for j from 1 through n
    running = running XOR values[j - 1]
    score, i = query best earlier partner
    compare (score, j - i, i) with best
    overwrite index for running with j
return best.start, best.start + best.length - 1
```

## 4 · Replace a value in a prefix total

Put app = 4, apple = 7, then app = −2. What is the sum for app?

5. The change for app is −6, which takes the old total of 11 down to 5.

Scan every stored key on each sum request and test whether it starts with the prefix. A hot prefix repeats the same additions.

Remember the old value by full key. Add the difference to the root and each node on the key path. A query follows its prefix and returns the stored sum, or zero if missing.

| Update | Delta | Root | app | apple |
| --- | --- | --- | --- | --- |
| app = 4 | 4 | 4 | 4 | 0 |
| apple = 7 | 7 | 11 | 11 | 7 |
| app = −2 | −6 | 5 | 5 | 7 |

Updates and reads take expected O(L + 1) time. A zero sum can hide several entries with opposite signs. Never prune by sum alone.

> [!worked] Update a prefix sum
> A ledger stores eu = 3, eur = −3 and us = 5. Someone proposes deleting all zero-total branches. Then a correction sets eur to 4.
>
> | State | All | eu | eur |
> | --- | --- | --- | --- |
> | Before | 5 | 0 | −3 |
> | Change | +7 | +7 | +7 |
> | After | 12 | 7 | 4 |

A node's total is the value ending there plus all child totals. A single replacement changes exactly the ancestors of its terminal, including itself. For physical deletion track active keys separately from signed totals.

```pseudo
delta = value - previous.get(key, 0)
previous[key] = value
p = root
p.total += delta
for letter in key
    p = get or create child
    p.total += delta
```

## 5 · Validate a phone directory

Can 01 and 012 coexist? Does changing insertion order help?

No in either order. Dialing 01 leaves it unclear whether to connect or wait. The leading zero must be preserved.

Compare all pairs of strings in both directions. A sorted copy also works offline by checking adjacent strings.

While walking a new number, reject an existing terminal before the next digit. At the endpoint reject a terminal for duplication or any children for a longer stored number. Otherwise mark it complete.

| Existing | New | Conflict |
| --- | --- | --- |
| 01 | 012 | terminal on the way |
| 012 | 01 | children at end |
| 01 | 01 | duplicate |
| 01 | 02 | none |

A complete batch takes O(S) time and space for S digits with fixed alphabet size ten. An empty directory is valid. Numbers are strings throughout.

> [!worked] Reject ambiguous numbers
> An import API accepts or rejects one number at a time. A rejected insert must leave the directory usable. Check 9112, 911, 9112, 912 against an initially empty directory.
>
> | Incoming | Decision | Directory after |
> | --- | --- | --- |
> | 9112 | accept | 9112 |
> | 911 | reject shorter | 9112 |
> | 9112 | reject duplicate | 9112 |
> | 912 | accept sibling | 9112 and 912 |

On a valid directory, the first missing edge proves no stored key can continue along the new suffix. If no earlier terminal was crossed it is safe to append the entire suffix. When every edge exists, perform all endpoint checks before setting a flag.

```pseudo
p = root
for digit in number
    if p.terminal return false
    p = get or create digit child
if p.terminal or p has children return false
p.terminal = true
return true
```

## Design lab · A moving window of XOR scores

The best score over an entire history can be misleading when the product only displays intervals of length at most two. Use the readings [4,1,2,7]. A global search would allow the first three values to combine into 7. A bounded search must discard that candidate before evaluating the third reading.

```mermaid
flowchart LR
  A["P0 = 0"]:::grey --> B["P1 = 4"]:::green
  B --> C["P2 = 5"]:::green
  C --> D["P3 = 7|query"]:::blue
```
Figure: At exclusive end 3 the legal starts are 1 and 2. Prefix 0 has expired.

| End j | P[j] | Live start indices | Best start | Score |
|---|---|---|---|---|
| 1 | 4 | 0 | 0 | 4 |
| 2 | 5 | 0, 1 | 0 | 5 |
| 3 | 7 | 1, 2 | 1 | 3 |
| 4 | 0 | 2, 3 | 3 | 7 |

The final winner is the singleton at index 3. At the third step a stale zero path would claim 7, even though neither legal interval can produce it. Checking just the final answer can hide this bug. Compare the winner at every end.

### Remove one occurrence at a time

Maintain a count of live prefix occurrences on each node. A leaf stores indices in increasing order. Expiration removes the oldest index. Querying uses the newest one for the shortest interval. If a count becomes zero, free the branch or ignore it until it becomes live again.

```pseudo
insert (0, 0)
for j from 1 through n
    expired = j - K - 1
    if expired >= 0 remove (P[expired], expired)
    score, i = query P[j] using positive counts only
    update best using score, length and start
    insert (P[j], j)
```

```mermaid
flowchart TD
  A["Prefix 7|two copies"]:::blue --> B["Old index 2|expires"]:::grey
  A --> C["New index 5|still live"]:::green
```
Figure: A repeated prefix survives expiration of its first occurrence.

### Measure the window

For K at least one the structure always has a partner at query time. Each prefix enters once and expires at most once. With W bits the running time is O(nW). Reclaiming dead nodes and retaining recent prefixes in a ring buffer limits storage to O(KW) for K no larger than n.

> [!mistakes] Distinguish logical and physical removal
> Keeping zero-count nodes is correct only if every query checks the count. It can still use memory proportional to the entire history. Test a stream of distinct prefixes followed by a long run of repeated zeros to see the difference.

## Implementation lab

Build a stream inspector. On each new reading update the best pair and best contiguous interval. Print the winning endpoints and score. Compare against exhaustive enumeration for every array of length one to four over 0, 1, 2 and 3, skipping pair queries on singletons.

### Checks to run by hand

| Task | Watch for | Rule |
|---|---|---|
| Distinguish fixed-width keys | Dropping significant path zeros | Pad keys to align corresponding bit positions. |
| Maximize a pair score | Counting mismatches instead of weights | Choose an opposite bit from high to low. |
| Maximize interval XOR | Letting an empty interval win | Query earlier prefixes and keep their latest indices. |
| Update a prefix sum | Adding the full value twice | Propagate only the difference on replacement. |
| Reject ambiguous numbers | Checking only one insertion order | Check for shorter, equal and longer numbers. |

## Practice with explanations

**1. How many bits represent every unsigned value through 65,535?**

16. Sixteen bits give 65,536 different patterns.

**2. Which prefix isolates 100 among 000, 001 and 100?**

1. Only the last key begins with one.

**3. Which partner maximizes XOR with 6 among 1, 2 and 7?**

1. The scores are 7, 4 and 1 respectively.

**4. Why query earlier entries before inserting the current one?**

Ensure distinct indices. Every returned partner is strictly earlier.

**5. Why store zero at prefix index zero?**

Allow intervals starting at zero. XOR of the empty prefix is zero.

**6. Which interval wins on [0,0] using inclusive indices?**

0..0. All scores tie. Choose a singleton then the earliest start.

**7. A prefix total equals zero. Can it still have entries?**

Yes, signed values can cancel. Positive and negative values can coexist.

**8. Inserting 412 after 41 fails which check?**

Terminal before the next digit. The old number already ends before the new one.

## Key terms

- **Shared depth** — The number of leading characters or bits two paths have in common.
- **Binary trie** — A prefix tree with one edge for each possible bit.
- **Prefix XOR** — The XOR of the first i values, with P[0] equal to zero.
- **Delta** — New value minus the previous value of the same key.
- **Prefix-free set** — A collection in which no entry starts with another entry.

## Interview questions

### How do duplicates change the meaning? {basic}

A prefix can distinguish a value from other values but cannot distinguish equal records. Decide whether counts represent unique values or positions. Store positions at leaves for pair and interval queries.

### Why fix width at sixteen? {tricky}

The inputs are unsigned values from 0 to 65,535 inclusive. Sixteen levels include the top bit and represent zero uniformly. Larger inputs would need a wider representation and signed ordering would require a separate policy.

### How do you constrain the interval length to at most K? {scenario}

Before querying end j, evict indices below j−K. Keep occurrence queues at leaves and counts along paths. An edge with zero live count must be ignored. The newest remaining copy still wins the length tie.

### What if an identical update is replayed? {tricky}

The second delta is zero. Adding the entire submitted value twice would inflate the total. This is why a replacement needs the previous exact value as well as the aggregate.

### Why is an adjacent comparison enough after sorting? {scenario}

All extensions of a prefix occur consecutively just after that prefix in lexicographic order. If a conflict exists the shorter number is followed immediately by a conflicting extension or an equal copy.

> [!cheat]
> - **Distinguish fixed-width keys** — Pad keys to align corresponding bit positions.
> - **Maximize a pair score** — Choose an opposite bit from high to low.
> - **Maximize interval XOR** — Query earlier prefixes and keep their latest indices.
> - **Update a prefix sum** — Propagate only the difference on replacement.
> - **Reject ambiguous numbers** — Check for shorter, equal and longer numbers.
