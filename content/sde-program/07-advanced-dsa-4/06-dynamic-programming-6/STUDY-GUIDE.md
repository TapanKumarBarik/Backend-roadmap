# Dynamic Programming 6
*Choose the final split first*

> [!oneline] Interval dynamic programming solves consecutive ranges from short to long. Choose the final merge or the outermost pair, then combine smaller answers whose boundaries are already known.

## Two orders for three matrices

Your reporting service multiplies three matrices with shapes 10 by 30, 30 by 5 and 5 by 60. The data and final shape are fixed. One evaluation order costs 4,500 scalar multiplications and the other costs 27,000. A pair of parentheses decides how much work the service does.

```mermaid
flowchart TD
  A["ABC"]:::blue --> B["A with BC"]:::blue
  A --> C["AB with C"]:::blue
  B --> D["27000 products"]:::green
  C --> E["4500 products"]:::green
```
Figure: Two possible last multiplications give the same shape but different workloads.

## 1 · Price the last matrix product

Multiply A and B first, then C. What dimensions survive the first product? What if B and C go first?

AB is 10 by 5. Its cost is 1,500 and the last multiplication costs 3,000. BC is 30 by 60. Its cost is 9,000 and the last multiplication costs 18,000.

| Range | Split | Children | Final cost | Total |
| --- | --- | --- | --- | --- |
| AB | 1 | 0 + 0 | 1500 | 1500 |
| BC | 2 | 0 + 0 | 9000 | 9000 |
| ABC | 1 | 0 + 9000 | 18000 | 27000 |
| ABC | 2 | 1500 + 0 | 3000 | 4500 |

Enumerating parentheses repeats shorter products such as AB in many larger expressions. For n matrices there are Catalan(n−1) possible parenthesizations. Even the cheapest adjacent pair can lead to an expensive final product.

Store dimensions d[0..n]. Let M(i,j) cover matrices i through j−1 with final shape d[i] by d[j]. One matrix costs zero. For every internal k add the costs of both subchains and d[i] × d[k] × d[j]. Fill by increasing gap and remember the best k.

```pseudo
for gap from 2 through matrix count
    for each valid i with j = i + gap
        try every k strictly inside (i,j)
        score = M[i,k] + M[k,j] + d[i] * d[k] * d[j]
        save smallest score and its split
```

Interval [i,j] in the dimension list describes matrices i through j−1. Any split k produces outer dimensions dims[i] and dims[j]. Only the inner dimension depends on k. O(n³) time and O(n²) space.

> [!worked] Choose the last split in detail
> Dimensions [10,2,3,4] illustrate the calculation. AB costs 60, then multiplying by C costs 120. BC costs only 24 and its result combines with A for 80. With a stored split of one, print A followed by the parenthesized product BC. The total is 104.

## 2 · Cut only between palindrome blocks

How many cuts does aab need? Why is the answer different from its number of blocks?

One cut makes aa and b. There are two blocks but only one boundary between them. The entire string is not a palindrome.

| Prefix | Valid suffixes | Fewest cuts |
| --- | --- | --- |
| empty | seed for recurrence | −1 |
| a | a | 0 |
| aa | a and aa | 0 |
| aab | b | 1 |

There are n−1 possible gaps. Trying every cut mask and rescanning each block repeats the same palindrome checks many times.

First mark [i,j] as a palindrome if its endpoints match and its interior is empty, a singleton or already marked. Then try every palindromic final block of each prefix. Charge one new cut after its predecessor. A virtual cost of −1 for the empty prefix removes the charge for the first block.

```pseudo
cuts before first character = -1
for right endpoint j increasing
    for every start i through j
        test equal ends and the shorter interior
        if valid minimize cuts[j+1] using cuts[i] + 1
```

If text[i..j] is a palindrome, append it to an optimal partition of the first i characters. A virtual cost of −1 for the empty prefix cancels the cut before the first block. O(n²) time and space.

> [!worked] Close a palindrome suffix in detail
> For abbaeae, the suffix eae leaves abba, which is itself a palindrome. One cut works. A suffix of just e also qualifies but asks us to split abbaea first. Store the chosen start of each winning suffix so the original blocks can be printed backward. Return zero explicitly for the empty input.

## 3 · Count noncrossing chord pairings

Four labeled points sit on a circle. Of their three possible pairings, how many avoid a crossing?

Two. Joining opposite points to their opposite partners creates the sole crossing. The other two pairings use neighboring partners.

| Three chords | Pairs left | Pairs right | Ways |
| --- | --- | --- | --- |
| Partner 2 | 0 | 2 | 1 × 2 |
| Partner 4 | 1 | 1 | 1 × 1 |
| Partner 6 | 2 | 0 | 2 × 1 |
| All choices | — | — | 5 |

Generate all pairings and test every chord pair for intersection. The number of candidates grows even faster than the number of valid drawings.

Fix the partner of point one. Each side must have an even number of remaining points. A chord between the two sides would cross the fixed one. If there are k pairs on one side, the other has n−1−k. Multiply their independent counts and add over k.

```pseudo
ways[0] = 1
for p from 1 through n
    for k from 0 through p - 1
        ways[p] += ways[k] * ways[p-1-k]
    reduce modulo 1000000007
```

If the first chord leaves k pairs on one side, there are n−1−k on the other. No valid chord can cross between them. Independent choices multiply and alternative first partners add. O(n²) time, O(n) space.

> [!worked] Choose the first partner in detail
> The first five counts beginning at zero chords are 1,1,2,5,14. The empty region contributes one completion. Giving it zero would annihilate every term where the first chord hugs the boundary. Matrix chains share this family because each last multiplication splits an ordered list into two subexpressions.

## 4 · Identify when a problem needs two prefixes

Can aa and ab form abaa? What goes wrong if you always take the first matching character from aa?

Yes. Take ab from the second source, then aa from the first. Taking the first a from aa would leave both available heads equal to a when the required next letter is b.

| A consumed | B consumed | Target prefix | Possible |
| --- | --- | --- | --- |
| 0 | 0 | empty | yes |
| 1 | 0 | a | yes |
| 0 | 1 | a | yes |
| 1 | 1 | ab | no |
| 0 | 2 | ab | yes |
| 2 | 2 | abaa | yes |

Branch whenever both source heads match the target. With many repeated letters the same pair of source positions appears along many paths.

This state uses two consumed prefix lengths. If i letters came from A and j from B, the consumed target length must be i+j. Check both possible sources for the last letter. Reject a length mismatch before indexing the target.

```pseudo
reject mismatched total length
reachable[0,0] = true
for all nonempty prefix pairs
    try matching target[i+j-1] from A using above
    try matching it from B using left
    keep either successful choice
```

The next target prefix has length i+j. A reachable predecessor above can supply the last character from a and one to the left can supply it from b. Preserve both alternatives on ties. O((m+1)(n+1)) time and O(n+1) space.

> [!worked] Advance either source in detail
> For A=ab, B=cd and target adbc, the character counts match. Yet d cannot arrive before c. A character-frequency test can reject some impossible inputs cheaply but cannot certify source order. Parent pointers in a true cell can reconstruct one legal merge.

## 5 · Reduce two dimensions to a strict sequence

Can envelopes (2,2), (2,3) and (3,4) all nest?

No. The first two have equal widths. Either fits inside the third, so the answer is two.

| Sorted pair | Heights processed | Tails |
| --- | --- | --- |
| 2 by 3 | 3 | 3 |
| 2 by 2 | 3 2 | 2 |
| 3 by 4 | 3 2 4 | 2 4 |

After sorting by width, try every earlier envelope as the predecessor. Comparing both dimensions gives a correct O(n²) baseline.

Sort by width increasing and by height decreasing within a shared width. Now a strictly increasing height subsequence cannot contain two envelopes from the same width group. Run the tails algorithm on heights. Rotation is not permitted.

```pseudo
sort by increasing width then decreasing height
for each height
    replace the first tail at least this high
    append if no such tail exists
return number of tails
```

Sort equal widths by descending height to prevent a strictly increasing height sequence from taking two of them. Maintain the least possible tail for each chain length. O(n log n) time and O(n) space.

> [!worked] Break width ties in detail
> Consider (1,2), (2,2), (2,3), (3,4). Descending tie order yields heights 2,3,2,4. Using a nondecreasing subsequence rule on two identical heights can accept an illegal equal-height pair across distinct widths. Strictness is needed in both dimensions.

## Design lab · Find a counterexample to local matrix choices

Try dimensions [3,2,4,8]. The matrices are A of shape 3 by 2, B of shape 2 by 4 and C of shape 4 by 8. A planner that minimizes the first multiplication chooses AB because 24 is smaller than 64.

| Order | First product | Intermediate shape | Second product | Total |
|---|---|---|---|---|
| (AB)C | 24 | 3 by 4 | 96 | 120 |
| A(BC) | 64 | 2 by 8 | 48 | 112 |

The cheaper first product exposes a more expensive final multiplication. Splitting at every possible final product catches the eight-operation saving. Both orders preserve the final shape 3 by 8.

```mermaid
flowchart TD
  A["Final shape|3 by 8"]:::blue --> B["First AB|cost 24"]:::grey
  A --> C["First BC|cost 64"]:::green
  B --> D["Add 96|total 120"]:::grey
  C --> E["Add 48|total 112"]:::green
```
Figure: The first multiplication alone reverses the ranking of the two complete plans.

### Build a plan that can be audited

Save the lowest-cost split beside the cost of each range. On equal costs keep the smaller split index. To produce a readable expression, print a matrix label at a unit gap. Otherwise recursively print both child expressions inside parentheses. No matrix data is required for planning.

```pseudo
expression(i, j)
    if j equals i + 1 return label of matrix i
    k = split[i,j]
    left = expression(i, k)
    right = expression(k, j)
    return opening bracket, left, right, closing bracket
```

### Independently replay the plan

A leaf returns its known shape and zero cost. Each internal node must verify that left columns equal right rows. Return left rows, right columns and the sum of both child costs plus the cost of this multiplication. Compare the replayed total with the root table entry. Also check that leaf labels appear in original order.

> [!mistakes] Multiplication count is one objective
> Matrices with large intermediate outputs may exceed a memory budget even when their arithmetic count is excellent. If peak storage matters, track it separately. Two plans with the same outer dimensions can trade speed for memory.

### Count how many plans were avoided

For four matrices there are five ordered parenthesizations. For five matrices there are fourteen. Split the chain at the final multiplication and multiply the numbers of legal left and right expressions. This is the same counting rule as the chord exercise, with one fewer structural split than there are matrices.

## Practice workbook

For each problem, predict the result on paper. Change one constraint and check whether the same state still works.

### Longest Palindromic Subsequence

Return the length of the longest subsequence that reads the same in both directions. Deletions may create gaps. Up to 700 lowercase letters. Empty input has length zero.

bbbab keeps four copies of b. For agbdba keep abdba. Five letters remain after removing g. The full six do not mirror, proving the answer is five.

**Watch for** — Confusing a subsequence with a substring. Score the shorter interior first.

### Matrix Chain Multiplication

Matrix i has dimensions dims[i] by dims[i+1]. Keep the order and choose parentheses minimizing scalar multiplications. Multiplying a by b and b by c costs a*b*c. Return the minimum. There are 2 to 101 dimensions, positive integers at most 1000.

The two orders cost 4500 and 27000. For four square matrices of side two every parenthesization uses three products of cost eight each. The cost is 24 even though five expressions tie.

**Watch for** — Minimizing only the first product. Combine two subcosts and a final product.

### Russian Doll Envelopes

Return the maximum number of envelopes in a nesting chain. Each envelope is [width,height] with integer dimensions from 1 to 10^9. Both dimensions must strictly increase. Rotation is forbidden. Up to 100000 envelopes.

Two equal-width envelopes cannot nest. For (5,4), (6,4), (6,7), (2,3), the sorted heights are 3,4,7,4. The strict chain 3,4,7 has length three.

**Watch for** — Sorting tied heights upward. Equal widths need decreasing heights.

### Interleaving Strings

Return True if target uses every character of a and b exactly once while preserving the order inside each source. The two sources contain up to 400 lowercase letters each. The target length is at most 800.

Two possible heads can demand different futures. A merge of ab and cd may yield acbd. It cannot yield adbc because d would precede c. A frequency check alone accepts both.

**Watch for** — Greedily taking the first matching head. The next target position is fixed by i+j.

### Palindrome Partitioning II

Cut a string of up to 700 lowercase letters into contiguous palindromes. Return the minimum number of cuts. Empty text needs zero cuts.

aa followed by b needs one cut. For banana, cutting after b leaves anana. One cut is enough and zero is impossible because the entire word is not a palindrome.

**Watch for** — Counting blocks instead of cuts. The first block needs no separator.

## Implementation challenge

Build a parenthesization planner. Return the cost, expression and output dimensions for each internal multiplication. Replay the expression to verify the total. Compare against all parenthesizations for chains of at most six matrices. Add a deterministic tie rule for equal dimensions.

### Review checklist

| Task | Technique | Watch for |
|---|---|---|
| Price the last matrix product | Choose the last split | Minimizing only the first product |
| Cut only between palindrome blocks | Close a palindrome suffix | Counting blocks instead of cuts |
| Count noncrossing chord pairings | Choose the first partner | Multiplying alternatives instead of adding |
| Identify when a problem needs two prefixes | Advance either source | Greedily taking the first matching head |
| Reduce two dimensions to a strict sequence | Break width ties | Sorting tied heights upward |

## Practice with explanations

**1. How many dimension entries describe five compatible matrices?**

6. Adjacent matrices share one dimension.

**2. How many scalar multiplications combine 2 by 3 and 3 by 4?**

24. Every one of eight output entries uses three products.

**3. For dimensions 10,30,5,60, which order wins?**

(AB)C. The totals are 4500 and 27000.

**4. How many cuts split aab into palindromes at minimum?**

1. Separate aa from b.

**5. Why use a virtual prefix cost of −1?**

Cancel the charge before the first block. The first block needs no separator.

**6. How many noncrossing pairings for four labeled points?**

2. One of the three possible pairings crosses.

**7. Why multiply counts on two sides of a fixed chord?**

Choices are independent. Every valid drawing on one side combines with every drawing on the other.

**8. Does ab and cd interleave to adbc?**

No. The d occurs before c, reversing their required order.

## Key terms

- **Split point** — The boundary between two consecutive subchains.
- **Partition** — Consecutive nonempty blocks covering every character exactly once.
- **Catalan recurrence** — A sum over products of independent left and right structures.
- **Interleaving** — A merge that preserves the order within each source.
- **Tie order** — How equal values in the first sort key are ordered.

## Interview questions

### Why can the cheapest subchain be reused in every parent? {basic}

Its outside dimensions depend only on its endpoints. Replacing its evaluation order changes the internal cost without changing any later multiplication shape. The proof assumes ordinary scalar multiplication costs.

### Why is a longest palindromic subsequence insufficient? {tricky}

A partition cannot skip letters. For abca, a subsequence such as aba uses a gap, while no contiguous block longer than one is a palindrome. Three cuts are necessary.

### Why does multiplying the two counts avoid double counting? {scenario}

Fixing the first chord uniquely determines its two regions. Each valid drawing restricts to one drawing in each region. Conversely any such pair can be joined safely to the fixed chord. Different partners give disjoint families.

### Why is a third target index unnecessary? {scenario}

Every legal move consumes exactly one character from one source and one from the target. The sum i+j is invariant. A separate target coordinate would store many impossible combinations.

### Can the tails array itself be printed as a valid envelope chain? {scenario}

No. Each entry may have been replaced at a different point in the scan. Save original indices and predecessor links when replacing tails. Reconstruct from the longest tail after the scan.

## Debugging clinic · A correct answer with the wrong units

A planner prices a chain using the number of elements in each result matrix. The output shape can be correct even when the estimate is far too small. Check the inner dimension at every join. Each result entry is a dot product of that length.

| Operation | Output entries | Inner length | Scalar products |
|---|---|---|---|
| A with B | 50 | 30 | 1,500 |
| AB with C | 600 | 5 | 3,000 |
| B with C | 1,800 | 5 | 9,000 |
| A with BC | 600 | 30 | 18,000 |

The first two rows form one plan, the last two another. Both end with 600 entries. The last multiplication alone is six times as expensive in the second plan. Summing output sizes gives 650 and 2,400, neither of which measures scalar multiplications.

### A test that isolates the missing factor

Hold the outside dimensions at two and four. Multiply a two-by-three matrix by a three-by-four matrix. Then change both inner dimensions to six. The result still has eight entries, but the work doubles from 24 to 48. There is only one legal parenthesization, so a failure here belongs to the cost formula.

**Regression test.** A chain containing one matrix costs zero. A chain containing two must equal rows times inner dimension times columns. Only after those pass should a test depend on which split wins.

> [!cheat]
> - **Choose the last split** — Combine two subcosts and a final product.
> - **Close a palindrome suffix** — The first block needs no separator.
> - **Choose the first partner** — Multiply independent regions and add over partners.
> - **Advance either source** — The next target position is fixed by i+j.
> - **Break width ties** — Equal widths need decreasing heights.
