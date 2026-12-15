# Prefix Sums and Carry Forward 1
*one pass of preparation, then every range question in one step*

> [!oneline] Build running totals once, with P[0] = 0 and P[k + 1] = P[k] + a[k]; then the sum of any range a[l..r] is P[r + 1] - P[l]. The same works for anything you can undo: counts, XOR, sums of squares. When a question only looks back at what came before, carry the answer forward in a variable instead of looking back. And when many updates hit whole ranges, record each one at its two ends in a difference array and rebuild once with a prefix sum.

## The repeated question

Some questions are asked once. Many are asked again and again about the same data: the sales between two dates, the errors between two minutes, the distance between two points of a route. If each answer is computed from scratch, every question costs O(n), and Q questions cost O(n × Q).

The slow way answers each question by adding up its range:

```pseudo
function range_sum_slow(a, l, r)                // O(r - l + 1) for every question
    total = 0
    for i from l to r
        total = total + a[i]
    return total
```

For n = Q = 100,000 that is about 3.3 billion additions in all, because the same items are added again for every question that covers them. The fix is to move work **out of the questions and into one preparation step**. Pay O(n) once, then answer each question in O(1).

| Approach | Preparation | Per question | Q questions on n items |
|---|---|---|---|
| Add up each range | none | O(n) | O(n × Q): 10¹⁰ for n = Q = 10⁵ |
| Prefix sum array | O(n) | O(1) | O(n + Q): 2 × 10⁵ |

This "precompute, then answer fast" trade appears everywhere: indexes in a database, caches, lookup tables. The prefix sum is its simplest form.

## Building and reading the prefix array

The prefix array has **one more slot** than the data. P[0] = 0 is the sum of nothing, and each next slot adds one more item:

**P[k + 1] = P[k] + a[k]**, so **P[k] = a[0] + a[1] + ... + a[k - 1]**, the sum of the first k items.

A useful picture: the items stand in a row, and P lives on the **fence posts between them**. P[0] is the post before a[0], P[n] the post after the last item. A range a[l..r] runs from post l to post r + 1, so its sum is the difference of those two posts.

**sum(a[l..r]) = P[r + 1] - P[l]**

```mermaid
flowchart LR
  P0["P0|post 0: 0"]:::grey --> A0["a0"]:::blue
  A0 --> P1["P1|post 1"]:::grey
  P1 --> A1["a1"]:::orange
  A1 --> P2["P2|post 2"]:::grey
  P2 --> A2["a2"]:::orange
  A2 --> P3["P3|post 3"]:::grey
  P3 --> A3["a3"]:::blue
```
Figure: Prefix sums sit on the posts between items. The range a1..a2 runs from post 1 to post 3, so its sum is P3 - P1.

```pseudo
function build_prefix(a)                        // O(n) time, n + 1 slots
    P = array of length(a) + 1, P[0] = 0
    for k from 0 to length(a) - 1
        P[k + 1] = P[k] + a[k]
    return P

function range_sum(P, l, r)                     // O(1): a[l] + ... + a[r]
    return P[r + 1] - P[l]
```

> [!worked] Steps walked over eight days
> A fitness tracker records 4000, 6500, 3000, 8000, 7200, 1000, 9500 and 5000 steps on days 0 to 7. The prefix array is 0, 4000, 10500, 13500, 21500, 28700, 29700, 39200, 44200. The steps of days 2 to 5 are P[6] - P[2] = 29700 - 10500 = 19200, which is 3000 + 8000 + 7200 + 1000. The whole week and a day is P[8] = 44200. Every such question is now one subtraction, however long the range.

Two conventions are in use, and mixing them is the most common bug:

| | With a leading 0 (this guide) | Without (pre[i] includes a[i]) |
|---|---|---|
| Length | n + 1 | n |
| Holds | P[k] = first k items | pre[i] = a[0] to a[i] |
| Sum of a[l..r] | P[r + 1] - P[l] | pre[r] - pre[l - 1] |
| Range starting at 0 | no special case | needs pre[r] alone |

> [!mistakes]
> - **`P[r] - P[l]` with the leading 0:** misses a[r]. It passes any test whose range ends at a 0.
> - **`pre[l - 1]` when l = 0:** in Python, pre[-1] silently reads the **last** item.
> - **Overflow:** 10⁵ values up to 10⁹ add up to 10¹⁴, far beyond a 32-bit integer (about 2.1 × 10⁹). Use 64-bit integers; JavaScript numbers are exact up to 2⁵³, about 9 × 10¹⁵.
> - **Building P from data that later changes:** every later P[k] is then wrong.

## Prefix sums of other things

The method needs two things: a running value that can be extended by one item, and an operation that **removes** the first l items again. Subtraction removes a sum, so anything that is a sum works, including counts.

| Range question | Prefix array | Answer for l..r |
|---|---|---|
| Sum | P[k + 1] = P[k] + a[k] | P[r + 1] - P[l] |
| Count of items with a property | C[k + 1] = C[k] + (1 or 0) | C[r + 1] - C[l] |
| Sum of any f(a[k]), such as squares | S[k + 1] = S[k] + f(a[k]) | S[r + 1] - S[l] |
| XOR | X[k + 1] = X[k] XOR a[k] | X[r + 1] XOR X[l] |
| Product, no zeros, exact division | M[k + 1] = M[k] × a[k] | M[r + 1] / M[l] |
| Maximum or minimum | cannot be undone | sparse table or segment tree |

> [!worked] Vowels in part of a word
> In ALGORITHMS, mark each vowel with 1 and every other letter with 0: 1 0 0 1 0 1 0 0 0 0. The prefix counts are C = 0, 1, 1, 1, 2, 2, 3, 3, 3, 3, 3. The letters at positions 2 to 6 are G, O, R, I, T, and C[7] - C[2] = 3 - 1 = 2 of them are vowels: O and I. A thousand such questions about one long text each cost one subtraction.

Why not the maximum? The prefix maxima of [2, 9, 1, 3] are 2, 9, 9, 9. The maximum of the range 2..3 is 3, but every prefix maximum from index 1 on is 9: the 9 hides everything after it, and there is no way to take it out again. A prefix maximum answers "the largest so far", which is carry forward, not ranges.

## Two sides of every index

Many questions compare what is left of an index with what is right of it. The left side of i is P[i]; the right side is P[n] - P[i + 1], everything after a[i]. With only the total and a running left sum, no array is needed at all:

**right = total - left - a[i]**

The slow way adds up both sides of every index, 9,999,900,000 items for n = 100,000:

```pseudo
function equilibrium_index_slow(a)              // O(n^2): both sides, every index
    for i from 0 to length(a) - 1
        if sum of a[0 .. i - 1] == sum of a[i + 1 .. end]
            return i
    return -1
```

Carrying the left sum removes both inner sums:

```pseudo
function equilibrium_index(a)                   // O(n) time, O(1) extra space
    total = sum of a
    left = 0
    for i from 0 to length(a) - 1
        if left == total - left - a[i]
            return i                            // first balanced index
        left = left + a[i]                      // a[i] joins the left side
    return -1
```

> [!worked] Balancing a list with negative values
> Take [2, -3, 6, 4, -5], total 4. Index 0: left 0, right 2. Index 1: left 2, right 5. Index 2: left 2 + (-3) = -1, right 4 + (-5) = -1: equal, so the answer is 2. The two sides balance at a negative sum, which is fine: nothing requires the sums to be positive, and with negative values they need not grow from left to right either, so the search cannot stop early.

The same two-sided view solves "product of the array except self": the product of everything left of i times the product of everything right of i, carried in two passes, one from each end.

## Carry forward

A prefix sum carries one running total. The general habit is: **for each position, decide what it needs to know about everything before it, and carry exactly that**, updating it in O(1) per step. A question that seems to need a look back over the past (O(n) per position, O(n²) in all) becomes one pass.

| The question at position j | What to carry |
|---|---|
| How many x's came before this y? | a count of x's |
| What is the largest value so far? | the maximum so far |
| Where was the other kind of item seen last? | its last index |
| What is the sum before this index? | the running sum |
| Something about what comes after | walk from the right and carry that instead |

The slow way tries every pair of positions, n(n - 1)/2 of them, 4,999,950,000 for n = 100,000:

```pseudo
function count_pairs_slow(s, x, y)              // O(n^2): every pair i < j
    count = 0
    for i from 0 to length(s) - 1
        for j from i + 1 to length(s) - 1
            if s[i] == x and s[j] == y
                count = count + 1
    return count
```

At each y, the pairs it ends are exactly the x's seen so far, so carry that count:

```pseudo
function count_pairs(s, x, y)                   // pairs i < j, s[i] == x, s[j] == y
    x_seen = 0
    pairs = 0
    for ch in s
        if ch == y
            pairs = pairs + x_seen              // every earlier x pairs with it
        if ch == x
            x_seen = x_seen + 1
    return pairs
```

The order of the two tests matters only when x and y are the same letter: checking for y first means a letter is never paired with itself.

> [!worked] Views before purchases
> A shop logs the events of one visit: V V B V B B (V = viewed an item, B = bought one). How many (view, later purchase) pairs are there? Carry the views: V gives 1, V gives 2, B adds 2 (pairs 2), V gives 3, B adds 3 (pairs 5), B adds 3 (pairs 8). The answer is 8, in one pass. Two loops would test all 15 pairs of positions.

Carrying a **position** answers "nearest" questions. To find the shortest stretch of a log that contains both a deploy (D) and an error (E), walk forward carrying the index of the last D and the last E; at each D or E, the other one's last index gives a candidate length.

> [!worked] Shortest stretch with a deploy and an error
> The log is D . . E . D E (positions 0 to 6). At 3 (E), the last D is at 0: length 4. At 5 (D), the last E is at 3: length 3. At 6 (E), the last D is at 5: length 2. The answer is 2. Only the most recent copy can be the nearest partner from the left, so older copies are never needed.

Carrying several counts handles longer patterns. To count the subsequences A, B, C in that order, carry three numbers: how many A's, how many A-B pairs and how many A-B-C triples so far. Each B adds the A count to the pairs; each C adds the pair count to the triples. In ABCBC this gives 1 pair after the first B, 1 triple after the first C, 2 pairs after the second B, and 1 + 2 = 3 triples after the second C.

## Range updates with a difference array

The reverse situation: many updates that each add v to a whole range a[l..r], and one read at the end. The **difference array** D stores how each item differs from the one before it, so a range update changes only two entries: D[l] += v, where the range starts, and D[r + 1] -= v, just after it ends. A prefix sum over D then carries each +v forward and cancels it after the range.

The slow way adds v to each item of the range, one at a time: O(length of the range) for each update, 9,999,900,000 additions for 100,000 updates that each reach 99,999 items.

```pseudo
function apply_range_updates_slow(n, updates)   // O(sum of the range lengths)
    a = array of n zeros
    for each (l, r, v) in updates
        for i from l to r
            a[i] = a[i] + v
    return a
```

A difference array replaces the inner loop by two marks:

```pseudo
function apply_range_updates(n, updates)        // O(n + number of updates)
    D = array of n + 1 zeros                    // slot n absorbs r + 1 = n
    for (l, r, v) in updates
        D[l] = D[l] + v
        D[r + 1] = D[r + 1] - v
    a = array of n zeros
    running = 0
    for i from 0 to n - 1
        running = running + D[i]
        a[i] = running
    return a
```

> [!worked] The busiest night of a small hotel
> Four bookings, one room each, for nights 0 to 2, 1 to 4, 2 to 2 and 4 to 6. Record +1 at each first night and -1 after each last night: D = 1, 1, 1, -2, 1, -1, 0, -1. The running sums give the rooms in use each night: 1, 2, 3, 1, 2, 1, 1. The busiest night is night 2, with 3 rooms. With 50,000 bookings over a year, this is 100,000 updates and one pass over 365 nights.

```mermaid
flowchart LR
  D["difference array D|two changes per range update"]:::purple -->|"prefix sums"| A["array a|the values"]:::blue
  A -->|"prefix sums"| P["prefix array P|one subtraction per range sum"]:::green
```
Figure: Prefix sums move one step to the right; taking differences undoes them and moves one step to the left. D is for changing ranges, P for asking about ranges.

The difference array is the right tool only when the reads come **after** the updates. If reads and updates interleave, a Fenwick tree handles both in O(log n); range updates come back in lecture 31 (Arrays 1).

> [!mistakes]
> - **Forgetting the extra slot:** an update that reaches the last item writes D[n].
> - **Subtracting at r instead of r + 1:** the update then misses a[r].
> - **1-based positions used as indexes:** convert first, or every update lands one place to the right.
> - **Reading the array between updates** with a difference array: each read is then O(n).
> - **Carrying the wrong thing:** the count of G's when the pair is "A before G" from the left, or the first copy when the question needs the nearest.

> [!model] A prefix array is the odometer of a car: it never records a trip, only the running total, and any trip is the difference between two readings. Carry forward is a tally counter in your pocket: as you walk past things you click it, and at any moment it tells you how many you have passed without turning round. A difference array is a list of "start here" and "stop here" signs along a road: each sign is cheap to put up, and one drive along the road tells every stretch how many signs apply to it.

> [!say] "The array doesn't change and I get up to 10⁵ range questions, so I'll build a prefix array with a leading zero: P[k + 1] = P[k] + a[k], O(n). Each question is then P[r + 1] - P[l], O(1), so O(n + Q) overall. I'll keep the sums in 64-bit integers. If the values could change between questions, I'd switch to a Fenwick tree."

## Key terms

- **Prefix sum array:** P with P[0] = 0 and P[k] the sum of the first k items.
- **Range query:** a question about a contiguous part a[l..r] of an array.
- **Prefix count:** prefix sums of a 0/1 flag; counts items with a property in any range.
- **Prefix XOR:** running XOR; X[r + 1] XOR X[l] is the XOR of a[l..r].
- **Suffix sum:** the sum from index k to the end; a prefix sum taken from the right.
- **Equilibrium index:** a position whose left and right sides have equal sums.
- **Carry forward:** walking once and keeping, in a few variables, what each position needs to know about the past.
- **Difference array:** D[i] = a[i] - a[i - 1]; a range update is two point changes.
- **Range update:** adding a value to every item of a range.
- **Sweep line:** walking through start and end events in order with a running count.
- **Summed-area table (integral image):** the two-dimensional prefix sum; any rectangle in four lookups.
- **Fenwick tree:** a structure for prefix sums of an array that changes, O(log n) per update and per query.

## Interview questions

### What is a prefix sum array, and how do you get the sum of a[l..r] from it? {basic}

An array P of n + 1 running totals: P[0] = 0 and P[k + 1] = P[k] + a[k], so P[k] is the sum of the first k items. The sum of a[l..r] is the first r + 1 items minus the first l items, P[r + 1] - P[l]. Building P is O(n); each range sum is O(1) afterwards.

### Why does the prefix array usually start with a 0? {basic}

So that one formula covers every range. With P[0] = 0, a range starting at index 0 is P[r + 1] - P[0] like any other. Without it (pre[i] including a[i]), the formula pre[r] - pre[l - 1] needs a special case for l = 0, and in Python pre[-1] silently reads the last item instead of failing.

### How do you find an equilibrium index in O(n) time and O(1) extra space? {basic}

Compute the total. Walk the array with a running left sum; at index i the right sum is total - left - a[i]. Return the first i where they are equal, adding a[i] to left only after the check. Return -1 if none balances. No prefix array is needed, because the running sum and the total give both sides.

### What is a difference array used for? {basic}

Applying many range updates ("add v to a[l..r]") when the array is read only at the end. Each update becomes two O(1) changes, D[l] += v and D[r + 1] -= v, and one prefix pass over D builds the final array: O(n + U) instead of O(n × U). It is the inverse of a prefix sum.

### Why can't a prefix array answer range-maximum queries, and what can? {tricky}

Prefix sums work because subtraction removes the first l items from a total. A maximum cannot be removed: once a large value appears, every later prefix maximum equals it, and nothing about the values after it survives. Range maximums need another structure: a sparse table (O(n log n) to build, O(1) per query, for data that does not change) or a segment tree (O(log n) per query and per update).

### Your range-sum code passes most tests but fails a few. What do you check? {tricky}

The formula first: P[r] - P[l] misses a[r] and only passes when a[r] is 0. Then the l = 0 case if the prefix array has no leading 0. Then whether the indexes in the input are 1-based. Then overflow: in a fixed-width language, sums of many large values need 64 bits. Finally, whether the array was changed after P was built.

### How do you count the subsequences "ABC" in a string of a million letters? {tricky}

Carry three counts while walking once: a = A's so far, ab = A-B pairs so far, abc = A-B-C triples so far. At each A, a += 1; at each B, ab += a; at each C, abc += ab. Each count extends the previous one by one letter, so the answer is abc at the end: O(n) time, O(1) space. The counts grow fast, so use big integers or the required modulus.

### How are prefix sums and differences related? {tricky}

They undo each other, like integration and differentiation. Taking the differences of the prefix sums gives back the array, P[k + 1] - P[k] = a[k]; taking the prefix sums of the differences gives it back too. That is why a range update (a change in the differences at two points) turns into a change over a whole range after the prefix pass.

### A dashboard must show "requests in the last N minutes" for any N a user picks, over a year of per-minute counts. How do you make it fast? {scenario}

Keep a prefix array over the minutes: a year is 525,600 minutes, so it is small. Any window is P[end] - P[start], O(1), whatever N is. New minutes are appended to the end, which extends P in O(1) per minute. Monitoring systems do the same with cumulative counters: a counter only goes up, and the requests in a window are the difference of two readings.

### A hotel system must report its busiest night from 50,000 bookings over a year. How? {scenario}

A difference array over the 365 nights: for each booking, +rooms on its first night and -rooms on the night after its last. One prefix pass gives the rooms in use each night, and the maximum is the busiest night. O(bookings + nights), instead of adding each booking night by night. The same sweep finds peak concurrent users or the number of meeting rooms needed.

### You have 10 million click events, grouped by session, and need the number of (view, later purchase) pairs in each session. How? {scenario}

Process each session's events in time order and carry the number of views so far; at each purchase, add it to the session's total, and reset the count when a new session starts. One pass over all events, O(1) memory per session in progress, and it streams, so the 10 million events never need to fit in memory at once.

### Range-sum questions must be answered on a scoreboard whose values keep changing. What changes in your design? {scenario}

A prefix array breaks: one change invalidates every later prefix, O(n) to repair. Use a Fenwick (binary indexed) tree or a segment tree, which support both a point update and a prefix or range sum in O(log n). If updates are rare and queries very frequent, rebuilding the prefix array after each batch of updates can still be the simplest choice.

> [!cheat]
> - P[0] = 0, P[k + 1] = P[k] + a[k]; sum(a[l..r]) = P[r + 1] - P[l].
> - Q questions on n items: O(n + Q), not O(n × Q).
> - Counts: prefix sums of a 0/1 flag. XOR: X[r + 1] XOR X[l]. Max and min: no.
> - Left of i: P[i]. Right of i: total - left - a[i].
> - Carry forward: keep what each position needs about the past, update it in O(1).
> - Pairs x before y: carry the count of x, add it at each y.
> - Nearest of two kinds: carry the last index of each.
> - Range updates read once: D[l] += v, D[r + 1] -= v, then prefix sums of D.
> - Prefix sums and differences undo each other.
> - Use 64-bit sums; values that change need a Fenwick tree.

**Further reading:** Guy E. Blelloch, "Prefix Sums and Their Applications" (Carnegie Mellon University technical report CMU-CS-90-190, 1990) · Franklin C. Crow, "Summed-Area Tables for Texture Mapping" (SIGGRAPH 1984) · Paul Viola and Michael Jones, "Rapid Object Detection using a Boosted Cascade of Simple Features" (CVPR 2001) · Wikipedia, "Prefix sum" and "Summed-area table" · USACO Guide, "Introduction to Prefix Sums" · CSES problem set, "Static Range Sum Queries" · GPU Gems 3, chapter 39, "Parallel Prefix Sum (Scan) with CUDA".
