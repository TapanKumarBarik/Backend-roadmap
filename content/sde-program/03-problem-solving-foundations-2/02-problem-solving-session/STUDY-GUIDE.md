# Problem Solving Session
*read the limits, price the slow solution, find what it repeats, and check the fast one against the slow one*

> [!oneline] A hard problem is usually a choice problem: you know the tools, and the work is picking the right one before you spend twenty minutes on the wrong one. The limits in the statement make the choice smaller. The largest n says how much work fits in about 10⁸ steps, the size of the values says whether an array indexed by value is possible, and the number of queries says whether you can afford to answer each from scratch. Then a routine does the rest: write the slow solution and price it, ask what it repeats, remove that with one move (sort, prefix sums, a carried value, two pointers, a count), and test the result against the slow solution on hundreds of small random inputs. Five problems practise it: pairs under a limit, equal heights, a wave array, the largest product of three, and the sum over all subsets. The last case is the one where sorting is the wrong tool, because the answer depends on where a value is.

## Reading the limits

The limits of a problem are written to separate the solution the setter wants from the slow one. Read them before the story. There are three of them and each answers a question.

| Limit | Question it answers |
|---|---|
| The largest n | How much work fits? About 10⁸ simple steps is a one-second budget |
| The size of the values | Can I use an array with a slot per value? Do sums fit in 32 bits? |
| The number of queries q | Can I answer each query in O(n), or must a query cost O(1) or O(log n)? |

For the first, the table below gives the largest n whose work stays within 10⁸ steps. It is exact for the formulas shown, and it assumes one step per unit of work; a real step costs more in Python or JavaScript than in a compiled language, so treat it as the upper end.

| Work | Largest n within 10⁸ steps |
|---|---|
| n! | 11 |
| 2ⁿ | 26 |
| n³ | 464 |
| n² | 10,000 (every pair, n(n − 1)/2, is up to about 14,000) |
| n log₂ n | about 4.3 million |
| n | 10⁸ |

Small limits point at a method too. n up to 20 invites trying every subset. n up to 500 allows three nested loops. Values up to 10⁶ allow a counting array. A large n together with large values rules both out, and the answer is usually a sort.

> [!worked] Pricing the brute force
> A problem gives n ≤ 100,000 and a pair question. The brute force makes n(n − 1)/2 = 4,999,950,000 steps: fifty times the budget, so it fails. The idea "sort, then scan from both ends" costs about n log₂ n for the sort (100,000 × 17 = 1,700,000) plus at most n − 1 for the scan: about 1.8 million. Now suppose the same question has n ≤ 3,000: the brute force is 4,498,500 steps, which fits, so you write the double loop first and you are done. The limits did not make the clever solution better; they decided whether it was needed.

## A routine for any problem

```mermaid
flowchart TD
  L["1. Read the limits|what work fits?"]:::blue --> B["2. Brute force|price it"]:::orange
  B -- fits --> W["Write it and stop"]:::green
  B -- too slow --> R["3. What does it repeat?"]:::purple
  R --> M["4. One move|sort, prefix sums, carry forward, two pointers, count"]:::blue
  M --> T["5. Test against the brute force|many small random inputs"]:::pink
  T -- a case disagrees --> R
  T -- all agree --> D["Submit"]:::green
```
Figure: The routine. The brute force is written first, and it comes back at the end as the checker, so the work of step 2 is never wasted.

Step 3 is the one that takes thought. Ask what the slow solution looks at twice, or computes again from nothing. A double loop that adds a value to every other value repeats work when the other values are in order, because "everything smaller than this" is then a block. A loop that recomputes a total for each target repeats work when the total changes in a regular way. A listing of all subsets repeats work when you only ever keep the largest and the smallest of each.

Step 5 is what makes you fast. The brute force is short and obviously right; the fast version is the one that can be wrong. Pick small inputs, with small values, so that ties and sums equal to the limit come up often, and compare the two programs on a few hundred of them with a fixed seed so a failure repeats. Print the first input where they differ.

```pseudo
function stress(brute, fast, make_case, rounds)
    seed the random generator with a fixed number
    for round from 1 to rounds
        input = make_case()                          // small length, small values
        want = brute(input)
        got = fast(input)
        if want is not got
            print input, want, got                   // the evidence, ready to debug
            return false
    return true
```

## Problem 1: pairs under a limit

*Count the pairs of positions i < j with a[i] + a[j] ≤ T, for up to 100,000 numbers.*

The brute force loops over every pair. To remove its repetition, sort and put one pointer at each end.

```pseudo
function count_pairs_under(A, T)
    B = sorted copy of A
    lo = 0
    hi = length of B - 1
    count = 0
    while lo < hi
        if B[lo] + B[hi] <= T
            count = count + (hi - lo)                // B[lo] fits with B[lo+1 .. hi]
            lo = lo + 1
        else
            hi = hi - 1                              // B[hi] is too big for anyone left
    return count
```

**Why it is right.** Keep two facts true at every step. First, every value left of `lo` has already been counted with every partner it can have. Second, every value right of `hi` fits with nobody still in play. When the sum at (lo, hi) is within the limit, all of B[lo+1] to B[hi] are at most B[hi], so each of them fits with B[lo]: that is `hi − lo` pairs, and B[lo] is finished. A value right of `hi` could only fit with B[lo] if it fit with a smaller partner earlier, and it did not, so none is missed. When the sum is over the limit, B[hi] is too big even for the smallest value left, so it is finished. Each step finishes one value, so there are at most n − 1 steps.

> [!worked] Counting by the scan
> Take A = [9, 1, 6, 4, 8, 3, 5] and T = 11. Sorted: [1, 3, 4, 5, 6, 8, 9]. (lo, hi) = (0, 6): 1 + 9 = 10, within the limit, so add 6 pairs and lo = 1. Then (1, 6): 3 + 9 = 12, over, hi = 5. (1, 5): 3 + 8 = 11, add 4, lo = 2. (2, 5): 4 + 8 = 12, over, hi = 4. (2, 4): 4 + 6 = 10, add 2, lo = 3. (3, 4): 5 + 6 = 11, add 1, lo = 4. The pointers meet. Total 6 + 4 + 2 + 1 = **13** in 6 looks. Trying every pair makes 21 comparisons and finds the same 13.

Three details. The scan counts pairs of **positions**, so equal values are fine: four 5s with T = 10 make 3 + 2 + 1 = 6 pairs. The answer can reach about 5 × 10⁹, more than a 32-bit integer holds, so use a 64-bit counter. And a slip in the comparison is the typical bug: test `<` where `≤` belongs and every pair whose sum equals T is lost. A random stress test finds that within a few cases, because with small values a sum equal to T is common.

**When the values are small.** If n is large but the values are at most V (say 100), a counting array is cheaper than a sort. Count how many times each value occurs, take running totals of the counts, and for each value v read the number of values at most T − v. That counts ordered pairs including each value paired with itself; remove the pairs of a value with itself (those with 2v ≤ T) and halve. The cost is n + V.

```pseudo
function count_pairs_small_values(A, T, V)
    count = array of V + 1 zeros
    for each x in A: count[x] = count[x] + 1
    upto = running totals of count                   // upto[v]: values at most v
    ordered = 0
    for v from 0 to V
        limit = min(T - v, V)
        if limit >= 0 then ordered = ordered + count[v] * upto[limit]
    self = number of values x in A with 2 * x <= T
    return (ordered - self) / 2
```

## Problem 2: making every height equal

*One move changes one height by 1. What is the fewest moves to make all heights equal?*

The brute force tries every target from the smallest height to the largest and adds up the distances. It recomputes each total from nothing. The total has a simple shape, and the median is its lowest point.

**The argument.** Sort the heights and pair the smallest with the largest, the second smallest with the second largest, and so on. For any target t and any pair a ≤ b, |a − t| + |b − t| ≥ b − a, with equality exactly when t lies between a and b. So every target costs at least the sum of the pair gaps. The median lies between the two values of every pair (each pair straddles the middle), so it costs exactly that sum, which is therefore the minimum. If the count is odd, the middle value is the pair-less one and costs nothing at the median.

```pseudo
function fewest_moves(H)
    B = sorted copy of H
    target = B[length of B / 2]                      // integer division: a middle value
    return sum of absolute value of (x - target) for each x in B
```

> [!worked] An even number of heights
> Take [6, 2, 9, 4, 14, 3]. Sorted: [2, 3, 4, 6, 9, 14]. The pair gaps are (2, 14) = 12, (3, 9) = 6 and (4, 6) = 2, a total of **20**. The two middle values are 4 and 6, and every target from 4 to 6 costs 20: at 4 the distances are 2, 1, 0, 2, 5, 10 (total 20) and at 5 they are 1, 2, 1, 1, 4, 9 (also 20). At 3 the cost is 22 and at 7 it is 22: it rises on both sides. For an odd count the flat part is a single point.

**Why not the average.** The average is the target that minimises the sum of *squares*, not the sum of distances, and a single huge height drags it. For [1, 1, 1, 9] the average is 3 and costs 2 + 2 + 2 + 6 = 12, but the median 1 costs 8.

## Problem 3: the wave array

*Rearrange into a₀ ≥ a₁ ≤ a₂ ≥ a₃ ≤ …, the smallest such list in dictionary order.*

Reading the statement for its signal: *the smallest in dictionary order* is the phrase that asks for a sort. Without that phrase, a single pass that swaps neighbours in the wrong order would give a wave in O(n), but not the smallest one.

```pseudo
function smallest_wave(A)
    B = sorted copy of A
    for i from 0 to length of B - 2, in steps of 2
        swap B[i] and B[i + 1]                       // the larger value goes first
    return B
```

**Why it is the smallest.** A wave needs the first value at least the second. With different values, the first position cannot hold the smallest value (the second would have to be even smaller), so the smallest it can hold is the second smallest; and so on pair by pair. Sorted order is the smallest list there is, and swapping each pair moves as little as the wave rule allows. Equal values change nothing when swapped, so the rule still holds. If the count is odd, the last value has no partner and stays.

> [!worked] Two checks
> [7, 2, 9, 4, 4, 1, 6] sorts to [1, 2, 4, 4, 6, 7, 9]; swapping the pairs (1, 2), (4, 4) and (6, 7) gives **[2, 1, 4, 4, 7, 6, 9]**, a wave: 2 ≥ 1 ≤ 4 ≥ 4 ≤ 7 ≥ 6 ≤ 9. A brute force over all 5,040 orders of the seven values, keeping the smallest wave, returns the same list. For [3, 1, 4, 1, 5, 9] the answer is [1, 1, 4, 3, 9, 5].

## Problem 4: the largest product of three

*Find the largest product of three numbers at different positions; negatives allowed.*

The brute force tries every triple: n³. Most of them cannot win. The product is largest either when it uses the three largest values, or when two of them are big negatives, whose product is a large positive, multiplied by the largest value. These are the only two shapes of a best answer.

```pseudo
function largest_product_of_three(A)
    B = sorted copy of A
    n = length of B
    three_largest = B[n - 1] * B[n - 2] * B[n - 3]
    two_smallest_and_largest = B[0] * B[1] * B[n - 1]
    return the larger of three_largest and two_smallest_and_largest
```

With a tight limit, one pass can keep the three largest and two smallest seen so far and finish in O(n) with no sort: for each value, compare it to the three largest, then to the two smallest, and shift the smaller ones down.

> [!worked] Why two candidates and no more
> [-7, -3, 2, 4, 5] sorted is the same list. The three largest give 2 × 4 × 5 = 40. The two smallest and the largest give (−7) × (−3) × 5 = **105**, which wins. A brute force over the ten triples agrees. If every value is negative, as in [-6, -5, -4, -3], the three largest, −3 × −4 × −5 = −60, are the best, because every product is negative and the best is the one closest to zero; the other candidate, −6 × −5 × −3 = −90, is worse.

## Problem 5: the sum over all subsets

*For every non-empty subset, take (largest − smallest). Add them up, modulo 10⁹ + 7.*

The brute force lists the 2ⁿ − 1 subsets, and for n = 100,000 that is a number with about 30,000 digits. It builds each subset only to keep two of its values. Ask directly: how many subsets has each value as its largest, and how many as its smallest?

Sort the values and treat positions as distinct (equal values are told apart by position). The value at position i is the **largest** of a subset exactly when i is the highest position in it, and the rest of the subset is any selection from the i positions before it: 2ⁱ subsets. It is the **smallest** exactly when i is the lowest position, and the rest is any selection from the n − 1 − i positions after it: 2ⁿ⁻¹⁻ⁱ subsets. Each subset has one largest and one smallest, so these counts together cover every subset exactly once on each side, and

total = Σ B[i] × (2ⁱ − 2ⁿ⁻¹⁻ⁱ).

```pseudo
function sum_of_differences(A, M)                    // M = 1,000,000,007
    B = sorted copy of A
    n = length of B
    power[0] = 1
    for i from 1 to n - 1: power[i] = power[i - 1] * 2 mod M
    total = 0
    for i from 0 to n - 1
        total = (total + B[i] * (power[i] - power[n - 1 - i])) mod M
    return (total mod M + M) mod M                   // never negative
```

> [!worked] Four values
> Take [2, 3, 5, 8], with n = 4 and powers of two 1, 2, 4, 8. The terms are 2 × (1 − 8) = −14, 3 × (2 − 4) = −6, 5 × (4 − 2) = 10 and 8 × (8 − 1) = 56, so the total is **46**. Listing the 15 subsets: the four single values give 0; the six pairs give 1, 3, 6, 2, 5 and 3 (20); the four triples give 3, 6, 6 and 5 (20); the whole list gives 6. 0 + 20 + 20 + 6 = 46.

Two cautions. The terms 2ⁱ − 2ⁿ⁻¹⁻ⁱ are negative for the small values, so the remainder must be taken in a way that gives a non-negative result (a language whose `%` can be negative needs the modulus added back). And a term is a value up to 10⁹ times a number up to 10⁹ + 7, about 10¹⁸: it fits a signed 64-bit integer, but not a floating-point number, so a language with only doubles needs a big-integer type.

## When sorting is the wrong tool

*Prices on n days: buy on one day, sell on a later day. What is the largest profit, or 0?*

The tempting answer is the largest price minus the smallest, and a sort delivers it quickly. It is wrong, because the question depends on **order**, and a sort throws the order away: the largest price may come before the smallest, and then that trade is not possible.

```pseudo
function best_trade(P)
    lowest = P[0]
    best = 0
    for each price in P after the first
        best = the larger of best and (price - lowest)   // sell today
        lowest = the smaller of lowest and price         // the best day to have bought
    return best
```

> [!worked] Largest minus smallest against the real answer
> Take [5, 11, 3, 8, 10, 2]. Largest minus smallest is 11 − 2 = 9, but the 2 comes last, so nobody can sell after buying at it. Carrying the lowest price so far: day 1 gives 0; day 2 sells at 11 after buying at 5, a profit of 6; day 3 resets the lowest to 3; day 4 sells at 8 for 5; day 5 sells at 10 for **7**; day 6 is 2, which lowers `lowest` but has no later day to sell. The answer is 7.

The question to ask before any sort: **does the answer depend on where a value is, or only on which values there are?** Only the values (repeats, the closest pair, the median, the smallest arrangement): sort. Where a value is ("later", "next", "the index of", "in the original order"): do not sort the values. Carry a value forward, use a prefix total, or sort the indices and keep the positions.

> [!mistakes]
> - **Coding the clever idea before pricing the obvious one:** at n ≤ 3,000 the double loop fits and is the better answer.
> - **A comparison of `<` where `≤` belongs** in a pair count: every pair whose sum equals the limit is lost.
> - **A 32-bit counter** for a count that can reach 5 × 10⁹.
> - **Aiming at the average** to make heights equal: one outlier drags it.
> - **Taking only the three largest values** for the largest product of three, and missing two big negatives.
> - **Listing the subsets** when only the largest and smallest of each matter.
> - **A negative remainder** printed from a modulus, in a language whose `%` can be negative.
> - **Sorting a problem about order**, such as "buy then sell later".
> - **Trusting two samples:** run the fast solution against the slow one on a few hundred small random inputs.

> [!model] Think of choosing a vehicle for a trip. You do not pick by how much you like it: you read the distance and the road first. A walk is fine for the corner shop, a bicycle for the next town, a train for another city. The limits are the distance, the toolbox is the garage, and the brute force is walking, which always gets you there if the trip is short. The test against the brute force is checking the new vehicle's route against a map you trust.

> [!say] "I start with the limits: n up to 10⁵ means about 10⁸ steps allows O(n log n), not O(n²). I write the brute force and price it, then ask what it repeats. For pairs under a limit, it adds a value to everything, so after a sort I scan from both ends and count a whole block at a time: O(n log n). For making heights equal I aim at the median, because pairing the smallest with the largest gives a lower bound that the median reaches. Before I submit I test the fast version against the brute force on small random inputs, with small values, so equal sums and ties come up. And I check whether order matters: if it does, I do not sort."

## Key terms

- **Constraints:** the limits in a statement: n, the size of the values, queries, time and memory.
- **Budget:** about 10⁸ simple steps for a one-second limit.
- **Brute force:** the direct solution that tries everything; the checker for a faster one.
- **Two pointers (opposite ends):** a pointer at each end of a sorted list moving inward, so a scan takes at most n − 1 steps.
- **Counting array:** an array with one slot per possible value, used to count occurrences.
- **Median:** the middle value of the sorted list; the target that minimises the total distance.
- **Outlier:** a value far from the rest.
- **Wave array:** a₀ ≥ a₁ ≤ a₂ ≥ a₃ ≤ …
- **Dictionary order:** compare lists at the first place they differ.
- **Stress test:** running a fast and a slow solution on many small random inputs.
- **Pseudo-oracle:** a second program that computes the same answer another way, used as a checker.
- **Modulus:** the divisor, here 10⁹ + 7, that keeps an answer small.
- **Subset:** a selection of some of a list's positions; n values have 2ⁿ of them.

## Interview questions

### How do you decide on an approach when you see a new problem? {basic}

Read the limits first. The largest n says how much work fits in about 10⁸ steps: n up to 5,000 allows every pair, n up to 10⁵ allows n log n, n up to 10⁶ or 10⁷ needs about one pass. The size of the values says whether an array indexed by value is possible, and the number of queries says whether each one can cost O(n). Then price the brute force, ask what it repeats, and pick one move that removes it.

### Why is the median the best target for making all values equal with unit moves? {basic}

Pair the smallest value with the largest, the second smallest with the second largest, and so on. For each pair a ≤ b and any target t, the two distances add up to at least b − a, with equality when t lies between them. So every target costs at least the sum of the gaps. The median lies between the values of every pair, so it costs exactly that sum, which is the minimum. For an even count, every target between the two middle values is equally good.

### Why does the two-pointer scan for pairs under a limit take at most n − 1 steps, and why does it miss nothing? {tricky}

Every step finishes one value and moves a pointer, and the pointers start n − 1 places apart. It misses nothing because of two facts: a value to the left of `lo` has already been counted with every partner it can have, and a value to the right of `hi` is too big for some value no larger than everything remaining, so it fits with nobody left. When the sum is within the limit, everything from lo + 1 to hi fits with B[lo] because all of it is at most B[hi].

### For the largest product of three, why are two candidates enough? {tricky}

A product of three values is largest when the values have large magnitude and an even number of negatives among them. With two negatives the best is the two with the largest magnitude, the two smallest values, times the largest positive. With no negatives it is the three largest. One negative or three negatives gives a negative product, which can only win when every product is negative, and then the three largest, closest to zero, are the answer. So comparing the three largest with the two smallest and the largest covers every case.

### Why is the sum of (largest − smallest) over all subsets equal to Σ B[i] × (2ⁱ − 2ⁿ⁻¹⁻ⁱ)? {tricky}

After sorting, the value at position i is the largest of a subset when i is its highest position, and the other members are any choice from the i earlier positions: 2ⁱ subsets. It is the smallest when i is the lowest position and the others are any choice from the n − 1 − i later positions: 2ⁿ⁻¹⁻ⁱ subsets. The sum of the maxima is Σ B[i] × 2ⁱ and the sum of the minima is Σ B[i] × 2ⁿ⁻¹⁻ⁱ; their difference is the answer. Ties are broken by position, so each subset has exactly one largest and one smallest position.

### You solved a problem and it passes the samples. How do you gain confidence before submitting? {scenario}

Write the slow, obviously correct version and compare the two on a few hundred small random inputs, with small values so that ties and sums equal to a limit are common, using a fixed seed so a failure repeats. Print the first input that differs. Then test by hand: one element, all elements equal, all negative, and the largest values the limits allow, to check overflow and time.

### A log service reports the average response time, and a few very slow requests make it look bad. What would you report instead? {scenario}

The median, and percentiles such as p95 and p99. The median is not moved by a small share of extreme values, just as the median target ignores the far height in the equal-heights problem, and the high percentiles still show how bad the slow tail is. Report the average only as one number next to them.

### A teammate sorts a list of daily prices to find the best day to buy and the best day to sell. What is wrong? {scenario}

Sorting throws away the order of the days, and the problem needs the buy day to come before the sell day. The largest price may be earlier than the smallest, so largest minus smallest can name a trade that cannot happen. A single pass that carries the lowest price so far, and at each day computes the profit of selling today, is O(n) and respects the order.

> [!cheat]
> - Budget: about 10⁸ steps. Largest n: n! → 11, 2ⁿ → 26, n³ → 464, n² → 10,000, n log n → about 4.3 million.
> - Routine: limits, brute force and its cost, what it repeats, one move, then test it against the brute force on small random inputs.
> - Pairs under a limit: sort, two pointers; sum within T adds hi − lo pairs, otherwise hi moves left. At most n − 1 steps.
> - Small values (≤ 10⁶): a counting array and running totals; the cost is n + V.
> - Equal heights: the median; the cost is the sum of the pair gaps. The average is wrong.
> - Wave array: sort, swap each pair (0, 1), (2, 3), …; the last stays when n is odd.
> - Largest product of three: the larger of (three largest) and (two smallest × largest).
> - All subsets: Σ B[i] × (2ⁱ − 2ⁿ⁻¹⁻ⁱ), powers of two mod 10⁹ + 7; add the modulus back if `%` can be negative.
> - Order matters ("later", "next"): do not sort; carry a value forward.

**Further reading:** USACO Guide, "Time Complexity" and "Two Pointers" · Wikipedia, "Median" and "Test oracle" · Python documentation, "Sorting HOW TO" · MDN, "Array.prototype.sort"
