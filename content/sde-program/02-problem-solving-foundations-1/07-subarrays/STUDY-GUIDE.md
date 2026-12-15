# Subarrays
*every contiguous piece, and how to count them without listing them*

> [!oneline] A subarray is a contiguous piece, fixed by a start and an end: n(n + 1)/2 of them, so listing them is O(n²) at best. Fast subarray solutions never list them. They either count how much each item contributes to all the subarrays at once, or group the subarrays by the index where they end and carry one value from each index to the next. Kadane's algorithm is the second idea applied to the largest sum.

## Three kinds of piece

Three words that sound alike decide what a problem is asking. Read the statement for the exact one.

| Word | What it is | Order kept? | Gaps allowed? | How many from n items |
|---|---|---|---|---|
| **Subarray** (substring for text) | a contiguous stretch | yes | no | n(n + 1)/2, not counting the empty one |
| **Subsequence** | items in their original order | yes | yes | 2ⁿ, counting the empty one |
| **Subset** | a selection, as a set | no | yes | 2ⁿ for distinct items |

Every subarray is a subsequence (one with no gaps), and every subsequence, once its order is forgotten, is a subset. The reverse fails both times.

Where do the counts come from? A subarray is decided by two numbers, a start i and an end j with i ≤ j: n of them have length 1, n - 1 have length 2, and so on down to one of length n. Adding those up gives n + (n - 1) + ... + 1 = **n(n + 1)/2**. A subsequence is decided by one yes-or-no choice per item, "in or out": **2ⁿ** choices.

```mermaid
flowchart LR
  A["a list of n items|which pieces?"]:::dark --> S["Subarray|start and end, no gaps"]:::blue
  A --> Q["Subsequence|order kept, gaps allowed"]:::purple
  A --> T["Subset|no order"]:::orange
  S --> SC["n(n + 1)/2|polynomial: listable"]:::green
  Q --> QC["2 to the n|exponential"]:::pink
  T --> QC
```
Figure: The three kinds of piece. Only subarrays are few enough to list for large n; subsequences and subsets double with every item.

> [!worked] Pieces of the word code
> The word has 4 letters, so it has 4 × 5 / 2 = 10 substrings: c, co, cod, code, o, od, ode, d, de, e. It has 2⁴ = 16 subsequences, counting the empty one. "ode" is a substring (and so a subsequence too). "cd" is a subsequence but not a substring: it skips the o. "dc" is neither, because d comes after c in the word.

The counts are of **positions**, not of different values. The array [1, 1, 1] has 6 subarrays by position, but only 3 different ones: [1], [1, 1] and [1, 1, 1]. When a problem asks for **distinct** subarrays or subsequences, the formulas above are only upper bounds, and you need a set or a cleverer count.

What the counts mean in practice:

| n | Subarrays: n(n + 1)/2 | Subsequences: 2ⁿ |
|---|---|---|
| 10 | 55 | 1,024 |
| 30 | 465 | 1,073,741,824 |
| 1,000 | 500,500 | a 302-digit number |
| 100,000 | 5,000,050,000 | far beyond any computer |

So listing subsequences is only possible for n up to about 20 to 25, and listing subarrays only for n up to a few thousand.

## Listing every subarray

Two nested loops, start i and end j, visit every subarray once. What decides the cost is the work done for each pair.

```pseudo
function all_subarray_sums_slow(a)              // O(n^3): rebuilds every sum
    n = length(a)
    for i from 0 to n - 1
        for j from i to n - 1
            s = 0
            for k from i to j
                s = s + a[k]
            report(i, j, s)

function all_subarray_sums(a)                   // O(n^2): extends a running sum
    n = length(a)
    for i from 0 to n - 1
        s = 0
        for j from i to n - 1
            s = s + a[j]                        // a[i..j] is a[i..j-1] plus one item
            report(i, j, s)
```

> [!worked] Running sums for four, minus one, two
> Take a = [4, -1, 2]. Start 0: add 4 (sum 4), add -1 (sum 3), add 2 (sum 5). Start 1: add -1 (sum -1), add 2 (sum 1). Start 2: add 2 (sum 2). Six subarrays, six additions, and every sum came from the one before it. The three-loop version would have done 1 + 2 + 3 + 1 + 2 + 1 = 10 additions, and for large n it does about n/3 times as many as the running sum.

The running value can be anything that extends one item at a time: a sum, a maximum, a count of odd numbers, a flag that says "still sorted". Anything that needs the subarray's items in some other order (its median, say) does not extend so cheaply.

> [!mistakes]
> - **A slice inside two loops is a third loop:** `sum(a[i:j + 1])` or `a.slice(i, j + 1)` copies up to n items, so the code is O(n³).
> - **Counting with n² instead of n(n + 1)/2:** the start must not pass the end. Pairs with i > j are not subarrays.

The two loops are the right answer when n is at most a few thousand, or when the problem asks you to **output** every subarray (then O(n²) pieces must be written anyway). For n up to 10⁵ the answer needs one of the next two ideas.

| Approach | Steps | Largest n in about a second (10⁸ steps) |
|---|---|---|
| Three loops | about n³/6 | about 800 |
| Two loops and a running value | about n²/2 | about 14,000 |
| Contribution, or grouping by end | about n | 10⁸ |

Subarrays of one fixed length k are a special case: there are n - k + 1 of them, and the sum of each follows from the previous one by adding the item that enters and subtracting the one that leaves. That is the **sliding window**, which comes back many times in later lectures.

## Counting contributions

Many problems ask for a total **over all subarrays**: the sum of their sums, the sum of their lengths, the XOR of their XORs. Turn the question round. Instead of asking what each subarray contains, ask **how many subarrays contain each item**.

A subarray contains index i exactly when it starts at or before i and ends at or after i. There are i + 1 possible starts (0 to i) and n - i possible ends (i to n - 1), and any start goes with any end:

**index i is in (i + 1) × (n - i) subarrays**

```mermaid
flowchart LR
  L["starts|0, 1, ..., i: i + 1 ways"]:::blue --> X["a[i]"]:::orange
  X --> R["ends|i, ..., n - 1: n - i ways"]:::purple
  R --> C["product|subarrays that contain a[i]"]:::green
```
Figure: Every subarray that contains a[i] is one choice of start on the left and one choice of end on the right, so the count is a product.

The slow way visits every subarray, keeping a running sum for each start, and adds each sum to the total:

```pseudo
function sum_of_all_subarray_sums_slow(a)       // O(n^2): visits n(n + 1)/2 subarrays
    total = 0
    for i from 0 to length(a) - 1
        running = 0
        for j from i to length(a) - 1
            running = running + a[j]
            total = total + running
    return total
```

For n = 100,000 that is 5,000,050,000 subarrays. Counting the subarrays per item replaces both loops with one:

```pseudo
function sum_of_all_subarray_sums(a)            // O(n), no subarray listed
    n = length(a)
    total = 0
    for i from 0 to n - 1
        total = total + a[i] * (i + 1) * (n - i)
    return total
```

> [!worked] One, four, two, three by contribution
> For a = [1, 4, 2, 3], n = 4. The counts (i + 1)(n - i) are 1 × 4 = 4, 2 × 3 = 6, 3 × 2 = 6 and 4 × 1 = 4. Total: 1 × 4 + 4 × 6 + 2 × 6 + 3 × 4 = 4 + 24 + 12 + 12 = 52. Listing all 10 subarrays and adding their sums gives 52 as well, but with 20 additions instead of 4 multiplications. Adding up the counts alone, 4 + 6 + 6 + 4 = 20, gives the total length of all subarrays: n(n + 1)(n + 2)/6 = 4 × 5 × 6 / 6 = 20.

The same counting answers a family of questions:

| Total over all subarrays | Contribution of index i |
|---|---|
| Sum of the sums | a[i] × (i + 1)(n - i) |
| Sum of the lengths | (i + 1)(n - i); in all, n(n + 1)(n + 2)/6 |
| Subarrays containing both i and j, for i ≤ j | (i + 1)(n - j) |
| XOR of the XORs | a[i] if (i + 1)(n - i) is **odd**, nothing if even |
| Sum of the minimums | a[i] × (subarrays in which a[i] is the minimum) |

The XOR row works because x XOR x = 0: an item that appears an even number of times cancels itself. The two factors (i + 1) and (n - i) add up to n + 1. When n is even, n + 1 is odd, so one factor is even and every count is even: the answer is 0 whatever the values. When n is odd, the count is odd exactly when both factors are odd, which happens at the even indexes 0, 2, 4, and so on.

> [!worked] XOR of all subarray XORs of six, three, five, one, seven
> n = 5 is odd, so only the items at indexes 0, 2 and 4 survive: 6, 5 and 7. 6 XOR 5 = 3 (110 and 101 differ in the last two bits), and 3 XOR 7 = 4 (011 and 111 differ only in the top bit). The answer is 4, without computing any of the 15 subarray XORs.

The last row of the table shows where the idea goes next. a[i] is the minimum of a subarray when the subarray stays between the nearest smaller item on the left (at index p) and the nearest smaller item on the right (at index q), with p = -1 and q = n when there is none: (i - p) × (q - i) subarrays. For [2, 1, 3], the 1 is the minimum of 2 × 2 = 4 subarrays, the 2 of 1, the 3 of 1: total 1 × 4 + 2 × 1 + 3 × 1 = 9. Finding every p and q in O(n) needs a monotonic stack, the subject of lecture 57 (Stacks 2).

> [!mistakes]
> - **Off by one in the count:** i × (n - i) or (i + 1)(n - i - 1) forget that the start can be i itself and the end can be i itself.
> - **Overflow:** with values up to 10⁹ and n = 10⁵ the sum of all subarray sums is about 1.7 × 10²³. A 64-bit integer holds about 9.2 × 10¹⁸, and a JavaScript number is exact only up to 2⁵³, about 9 × 10¹⁵. Use Python, `BigInt`, or the answer modulo 10⁹ + 7, reducing after every multiplication.

## Grouping by where they end

The second idea: every subarray ends somewhere. Split the n(n + 1)/2 subarrays into n groups by their last index, and ask what one number about the group ending at i - 1 tells you about the group ending at i. Then a single pass carries that number from left to right.

The slow way tests every subarray, growing the end until a value that is not positive stops it (every longer subarray contains that value too):

```pseudo
function count_positive_subarrays_slow(a)       // O(n^2) when every value is positive
    count = 0
    for i from 0 to length(a) - 1
        for j from i to length(a) - 1
            if a[j] <= 0: stop growing this start
            count = count + 1
    return count
```

The simplest carried value is the **length of a run**. If a property holds for a subarray exactly when it holds for every adjacent pair (all positive, strictly increasing, all equal), then the good subarrays ending at i are the last 1, 2, ..., L items, where L is the length of the good run ending at i. Count L at each index and add them up.

```pseudo
function count_increasing_subarrays(a)          // O(n), O(1) extra space
    if length(a) == 0
        return 0
    run = 1                                     // longest increasing run ending here
    count = 1
    for i from 1 to length(a) - 1
        if a[i] > a[i - 1]
            run = run + 1
        else
            run = 1                             // the run restarts at a[i] alone
        count = count + run                     // run subarrays end at i
    return count
```

> [!worked] Increasing subarrays of one, three, five, four, seven
> The run lengths at each index are 1, 2, 3, 1, 2: the run grows through 1, 3, 5, restarts at 4 (because 4 < 5), and grows again to 7. So 1 + 2 + 3 + 1 + 2 = 9 subarrays are strictly increasing: the five single items, plus [1, 3], [3, 5], [1, 3, 5] and [4, 7]. The largest run, 3, is the longest increasing subarray. One pass answers both questions.

Sometimes one number is not enough and the carried value is a pair. A product changes sign with each negative factor, so the maximum-product subarray carries both the largest and the smallest product ending at i: a negative item turns the smallest into the largest. Parity problems carry two counts, how many subarrays ending at i have an even sum and how many an odd sum; the Even Sum Subarrays practice problem is built on exactly that.

```mermaid
flowchart LR
  P["group ending at i - 1|summarised by one value"]:::grey --> U["update with a[i]|O(1) work"]:::blue
  U --> G["group ending at i|its value"]:::purple
  G --> A["add or compare|into the answer"]:::green
  G --> N["carried to i + 1"]:::grey
```
Figure: Grouping by the end index. Each step turns the summary of one group into the summary of the next in O(1), so n groups cost O(n) in all.

## Kadane's algorithm

The largest sum of any non-empty subarray is the same idea with a different carried value. Let **here** be the best sum of a subarray that ends exactly at index i. That subarray is either a[i] alone, or a[i] added to the best subarray ending at i - 1. Adding the past is worth it unless the past is negative, so:

**here = a[i] if here < 0, otherwise here + a[i]**, and the answer is the best value of here at any index.

The slow way adds up every subarray, with a running sum for each start, and keeps the best: n(n + 1)/2 sums, 5,000,050,000 for n = 100,000.

```pseudo
function max_subarray_slow(a)                   // O(n^2)
    best = a[0]
    for i from 0 to length(a) - 1
        running = 0
        for j from i to length(a) - 1
            running = running + a[j]
            best = max(best, running)
    return best
```

Kadane's algorithm removes the inner loop and adds the range:

```pseudo
function max_subarray(a)                        // non-empty; O(n) time, O(1) space
    here = a[0]
    best = a[0]
    start = 0
    best_start = 0
    best_end = 0
    for i from 1 to length(a) - 1
        if here < 0
            here = a[i]                         // a negative past only hurts: drop it
            start = i
        else
            here = here + a[i]
        if here > best
            best = here
            best_start = start
            best_end = i
    return best, best_start, best_end
```

> [!worked] Daily changes of a share price
> The changes over seven days, numbered from 0, are -2, 3, -1, 4, -6, 2, 2. here and best after each day: -2 and -2; 3 and 3 (here was negative, so start fresh at day 1); 2 and 3; 6 and 6; 0 and 6; 2 and 6; 4 and 6. After day 4, here is exactly 0, so on day 5 extending and starting fresh give the same sum; the code extends. The best stretch is days 1 to 3, a total gain of 3 - 1 + 4 = 6. The last two days add up to 4, which never beats it.

Why it is correct: suppose the best subarray ending at i contains a[i - 1]. Then the part before a[i] is itself a subarray ending at i - 1, and replacing it with the best subarray ending at i - 1 can only help, so that is what it is. Every subarray ends somewhere, so the best here, over all i, is the best subarray of all. Every item is looked at once.

```mermaid
flowchart LR
  S["here = best = a[0]"]:::dark --> C{"here < 0 ?"}
  C -->|"yes"| F["start fresh|here = a[i]"]:::orange
  C -->|"no"| E["extend|here = here + a[i]"]:::blue
  F --> B["best = max(best, here)"]:::green
  E --> B
  B -->|"next i"| C
```
Figure: Kadane's algorithm. A negative running sum is dropped; anything else is extended. The answer is the largest value here ever reaches.

Variants follow by changing one detail:

| Problem | Change |
|---|---|
| Empty subarray allowed | start best at 0 (an all-negative array then gives 0) |
| Minimum-sum subarray | swap the comparisons: start fresh when here > 0, keep the smallest |
| Subarray may wrap round (circular) | max(plain Kadane, total - minimum subarray); if every item is negative, plain Kadane only |
| Largest rectangle in a grid (2D) | for each pair of rows, add the columns between them and run Kadane: O(rows² × columns) |
| Best profit from one buy and one sell | Kadane on the day-to-day price differences |

> [!worked] A circular array of five, minus three, five
> Plain Kadane finds 5 - 3 + 5 = 7. But if the array is circular, the last 5 can be followed by the first 5, skipping the -3: a sum of 10. A wrapping subarray leaves out one contiguous piece in the middle, so its best sum is the total minus the smallest piece. Here the total is also 7 and the smallest piece is [-3], so 7 - (-3) = 10. The answer is the larger of 7 and 10, which is 10.

Kadane's algorithm and its variants come back in lecture 31 (Arrays 1).

## Subsequences and subsets

A subsequence keeps the order but may skip items, so "is b inside a?" has two different answers depending on the word. The subarray check tries every start; the subsequence check walks both lists once, matching greedily.

The slow way makes every subsequence of a with a bitmask and compares each with b: 2ⁿ of them, over a billion for n = 30.

```pseudo
function is_subsequence_slow(b, a)              // O(2^n * n)
    for mask from 0 to 2^length(a) - 1
        picked = the items a[k] whose bit k of mask is 1, in order
        if picked == b: return true
    return false
```

The greedy check needs none of that:

```pseudo
function is_subsequence(b, a)                   // O(len(a) + len(b))
    j = 0                                       // next item of b to find
    for x in a
        if j < length(b) and x == b[j]
            j = j + 1                           // match it with the earliest x
    return j == length(b)

function is_subarray(b, a)                      // O(len(a) * len(b)) as written
    for start from 0 to length(a) - length(b)
        if a[start .. start + length(b) - 1] == b
            return true
    return false
```

> [!worked] Hidden words in programming
> Is "ring" a subsequence of "programming"? r is found at index 1, i at index 8, n at 9, g at 10: yes. "rag" is too (r at 1, a at 5, g at 10). "nip" is not: n is found at index 9, and there is no i after it. None of the three is a substring of programming: their letters are spread out.

Matching each item of b with the **earliest** possible item of a is safe: if any match exists, the greedy one leaves at least as much of a for the rest of b. The subarray check can be made O(n + m) with string matching, lecture 51 (Strings: pattern matching).

Listing all subsets of n items uses the numbers 0 to 2ⁿ - 1 as yes-or-no masks: bit k of the number says whether item k is in.

```pseudo
function all_subsets(a)                         // 2^n subsets, only for small n
    n = length(a)
    for mask from 0 to 2^n - 1
        pick = []
        for k from 0 to n - 1
            if (mask >> k) & 1 == 1             // bit k set: item k is in
                append a[k] to pick
        report(pick)
```

> [!worked] Mask five over a, b, c
> 5 in binary is 101. Bit 0 is 1, bit 1 is 0, bit 2 is 1, so mask 5 picks items 0 and 2: [a, c]. Mask 0 is the empty subset and mask 7 (111) the whole list. Eight masks, eight subsets, and because the items are picked in index order, each subset comes out as a subsequence.

Subsets and subsequences are covered with recursion in lectures 25 and 26 (Subsets, Subsequences). Problems about subsequences of large lists, such as the longest increasing subsequence, are solved with dynamic programming, never by listing.

> [!mistakes]
> - **Treating "subsequence" as "subarray"** or the other way round: check the word in the statement first.
> - **Starting Kadane's best (or here) at 0** when the subarray must be non-empty: an all-negative array then returns 0, the sum of nothing.
> - **Comparing with the wrong neighbour** in a run: a[i] with a[i - 1], not with the run's first item.
> - **Resetting an increasing run to 0 instead of 1:** a[i] alone is always increasing, a run of length 1.
> - **Updating best only when a run breaks:** the best run may be the last one, so compare at every index.
> - **Listing subsequences for n = 40:** about a trillion of them.

> [!model] Think of a subarray as a train of carriages coupled together: you choose where it starts and where it ends, nothing in between can be skipped. A subsequence is a set of passengers picked from the queue in the order they stood. The contribution technique is a ticket inspector who counts how many trains each carriage was part of, instead of walking through every train. Kadane's algorithm is a driver who keeps the carriages behind as long as they add value and uncouples them the moment they become a net loss.

> [!say] "Listing all subarrays is n(n + 1)/2, about 5 × 10⁹ for n = 10⁵, so I won't enumerate them. For a total over all subarrays I'll count contributions: a[i] is in (i + 1)(n - i) of them, so it's one pass. For the maximum sum I'll use Kadane: carry the best sum ending at each index, start fresh when it goes negative, and keep the best seen. Both are O(n) time and O(1) extra space. Edge cases: an all-negative array, an empty array, and overflow in languages with fixed-width integers."

## Key terms

- **Subarray:** a contiguous piece of an array, fixed by a start and an end; a **substring** for text.
- **Subsequence:** items taken in their original order, gaps allowed.
- **Subset:** a selection of items with no order.
- **Running value:** a sum, maximum or count kept up to date as a subarray grows by one item.
- **Contribution technique:** adding up how much each item contributes to all the groups, instead of visiting the groups.
- **Group by end:** sorting subarrays by their last index and carrying one value from each index to the next.
- **Run:** a maximal stretch of items in which every adjacent pair has some property.
- **Kadane's algorithm:** the one-pass maximum-sum subarray algorithm.
- **Circular subarray:** a subarray that may wrap from the end of the array round to its start.
- **Sliding window:** a subarray of fixed length moved along the array one item at a time.
- **Greedy matching:** matching each item with the earliest possible partner, as in the subsequence check.
- **Bitmask:** a number whose bits mark which items are chosen.

## Interview questions

### How many subarrays, subsequences and subsets does an array of n items have? {basic}

n(n + 1)/2 non-empty subarrays: one for each pair of start i and end j with i ≤ j. 2ⁿ subsequences counting the empty one, because each item is in or out. 2ⁿ subsets for distinct items, the same choices with the order forgotten. These count positions; with repeated values the number of distinct pieces can be smaller.

### How do you get the sums of all subarrays in O(n²) instead of O(n³)? {basic}

Fix the start i, then move the end j to the right and keep a running sum: the sum of a[i..j] is the sum of a[i..j-1] plus a[j], one addition. That makes each of the n(n + 1)/2 subarrays O(1). Recomputing each sum with an inner loop, or slicing and summing, is O(n) per subarray and O(n³) in total.

### How many subarrays contain index i, and why? {basic}

(i + 1)(n - i). A subarray contains i when it starts at one of 0 to i (i + 1 choices) and ends at one of i to n - 1 (n - i choices), and every start can pair with every end. The middle items are in the most subarrays, the two ends in n each.

### Explain Kadane's algorithm. {basic}

Walk the array once, keeping here, the best sum of a subarray that ends at the current index, and best, the best sum seen anywhere. At each item, here becomes the item alone if the previous here is negative, otherwise here plus the item; then best takes the larger of best and here. O(n) time, O(1) space. To return the position, remember where the current run started and copy it when best improves.

### When is starting Kadane's best at 0 wrong, and when is it right? {tricky}

It is wrong when the subarray must be non-empty: for an all-negative array such as [-5, -2, -9], best stays 0, which is the sum of the empty subarray, but the right answer is -2. Start both here and best at a[0] then. It is right when the problem allows the empty subarray (often phrased as "you may choose not to take any"), because then 0 is a valid answer.

### Why is the XOR of all subarray XORs 0 when the array has an even length? {tricky}

An item survives the XOR only if it appears in an odd number of subarrays, since x XOR x = 0. Index i is in (i + 1)(n - i) subarrays, and those two factors add up to n + 1. For even n that sum is odd, so one factor is even and so is the product. Every item appears an even number of times and cancels out.

### Why is the greedy subsequence check correct? {tricky}

Suppose some way of matching b inside a exists. Move its first match to the earliest equal item of a: the rest of the matching still works, because it starts no earlier than before. Repeat for each item of b in turn and you get exactly the greedy matching. So if any matching exists, the greedy one does too, and one pass over a decides it.

### Why does Kadane's algorithm alone not solve the maximum-product subarray? {tricky}

A product can flip sign: the smallest (most negative) product ending at i - 1, multiplied by a negative a[i], can become the largest product ending at i. So the algorithm must carry two values, the largest and the smallest product ending at each index, and update both from a[i], max × a[i] and min × a[i]. A zero resets both. It is still one pass, O(n).

### A job sums every subarray of 20,000-item arrays with two loops and sum(a[i:j + 1]), and it runs for hours. What do you say in the review? {scenario}

The slice copies up to n items and the sum adds them, inside about 2 × 10⁸ (i, j) pairs: O(n³), around 10¹² steps per array. If the job needs every subarray's sum, keep a running sum per start: O(n²), about 2 × 10⁸ steps. If it only needs a total over all subarrays, use the contribution formula: O(n), 20,000 steps. Ask which of the two it really needs.

### You have ten years of daily price changes. How do you find the stretch of days with the largest total gain, and its dates? {scenario}

That is the maximum-sum subarray of the changes: Kadane's algorithm, one pass over about 2,500 trading days, keeping the index where the current run started and copying it into best_start and best_end when best improves. If the input is prices rather than changes, take the differences first; the best gain is the best time to buy and then sell.

### A monitoring system must count the time windows in which every reading stayed above a limit. How do you do it? {scenario}

Group the windows by the reading they end at. Keep the length of the current run of readings above the limit: increase it on a good reading, set it to 0 on a bad one. The number of good windows ending at that reading is the run length, so add it to the total. One pass and O(1) memory, so it also works on a stream that never ends.

### A product manager wants, for each day of a 365-day report, how many contiguous date ranges include it. What is the answer? {scenario}

It is the contribution count: day i (from 0) is in (i + 1)(365 - i) ranges. The first and last days are in 365 ranges each, the middle day, i = 182, in 183 × 183 = 33,489, the most. All 66,795 ranges can be described without listing any of them, and the counts can be used as weights for "average over all date ranges".

> [!cheat]
> - Subarray: contiguous, start ≤ end, n(n + 1)/2. Subsequence: in order, 2ⁿ. Subset: no order, 2ⁿ.
> - Subarrays of length k: n - k + 1.
> - All subarrays with a running value: O(n²). A slice inside two loops: O(n³).
> - Index i is in (i + 1)(n - i) subarrays; i and j together (i ≤ j) in (i + 1)(n - j).
> - Sum of all subarray sums: Σ a[i](i + 1)(n - i), O(n). Watch overflow.
> - XOR of all subarray XORs: 0 for even n; XOR of even indexes for odd n.
> - Count subarrays with a property: group by end, carry a run length or a pair of counts.
> - Kadane: here = a[i] if here < 0 else here + a[i]; best = max(best, here); both start at a[0].
> - Circular maximum: max(Kadane, total - minimum subarray), unless every item is negative.
> - Is b a subsequence of a: two indexes, greedy, O(n + m).

**Further reading:** Jon Bentley, *Programming Pearls* (2nd edition, 1999), column 8, "Algorithm Design Techniques", the maximum subarray problem from cubic to linear · Cormen, Leiserson, Rivest and Stein, *Introduction to Algorithms* (3rd edition, 2009), section 4.1, "The maximum-subarray problem" · Wikipedia, "Maximum subarray problem" · cp-algorithms, "Search the subsegment with the maximum/minimum sum" · CSES problem set, "Maximum Subarray Sum" · Eugene W. Myers, "An O(ND) Difference Algorithm and Its Variations" (Algorithmica, 1986), the subsequence behind diff tools.
