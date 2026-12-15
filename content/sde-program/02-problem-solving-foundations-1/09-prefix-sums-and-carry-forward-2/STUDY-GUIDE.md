# Prefix Sums and Carry Forward 2
*carry from the right, from both sides, by position, over windows, and into counting*

> [!oneline] Decide what each position needs to know: about the items on its left, on its right, or on both sides. Carry exactly that from the left, from the right, or both. A range a[l..r] is described by two prefixes, P[l] and P[r + 1], so a question about a range becomes a question about a pair of prefixes. Windows of fixed length slide in O(1) a step, and counting the right pairs of prefixes counts subarrays without visiting any of them.

## What each position needs to know

Lecture 11 carried one running value forward: a sum, a count, a last position. Every question there looked **back** at what came before. Many questions look the other way, or both ways at once. The first step on any array problem is to ask, for one position, what it needs to know, and from which side.

| The question at index i | Needs | Carry |
|---|---|---|
| Sum of everything before i | the left | a running sum, from the left |
| Is a[i] bigger than everything after it? | the right | the maximum so far, from the right |
| Best profit if I sell on day i | the left | the cheapest price so far |
| Product of everything except a[i] | both sides | a left product and a right product |
| Sums by even and odd position if a[i] is removed | both sides, split by parity | two prefix arrays, one per parity |
| Sum of the k items ending at i | the last k items | a sliding window sum |
| How many subarrays end at i with a sum divisible by k | all earlier prefixes | a count per remainder |

If one side is enough, one walk with a carried variable is enough: O(n) time and O(1) extra space. If the answer at i combines both sides, build one array from each end (or carry one side and precompute the other) and combine them at every index.

## Carrying from the right

A **leader** is an item strictly greater than every item to its right. Looking right from every item costs O(n) each, O(n²) in all. But everything a position needs to know about its right side is one number: the largest value there. Walk from the right end and carry it.

The slow way looks right from every item:

```pseudo
function leaders_slow(a)                        // O(n^2): up to n(n - 1)/2 looks
    result = empty list
    for i from 0 to length(a) - 1
        if every a[j] with j > i is smaller than a[i]
            append a[i] to result
    return result
```

Carrying the largest value seen from the right replaces the look:

```pseudo
function leaders(a)                             // O(n) time, O(1) extra space
    result = empty list
    best = minus infinity                       // largest value seen to the right
    for i from length(a) - 1 down to 0
        if a[i] > best
            append a[i] to result               // nothing to its right beats it
            best = a[i]
    reverse result                              // found right to left
    return result
```

The carried value is a **suffix maximum**: the largest of a[i..n - 1]. The last item is always a leader, since nothing is to its right. The leaders come out right to left, so reverse once at the end: inserting each one at the front of a list would shift the list every time, which is O(n²) in the worst case.

> [!worked] Closing prices that were never beaten afterwards
> A share closes at 42, 47, 45, 50, 44, 46 and 43 over seven days. Which closing prices were never beaten on any later day? Walk from the right: 43 (the last day, a leader; best 43), 46 (beats 43; best 46), 44 (no), 50 (beats 46; best 50), 45 (no), 47 (no), 42 (no). Reversed, the answer is 50, 46, 43: seven steps, instead of the 21 comparisons of looking ahead from every day.

Decide the tie rule before writing code. With `>`, an item equal to one on its right is not a leader; with `>=`, it is. Interview questions usually say "strictly greater", and the difference shows up only on inputs with repeats, which is exactly where tests like to look.

The same walk answers "the last time a bigger value appears" questions about the future, and its mirror, a **prefix maximum** carried from the left, marks record highs: a day is an all-time high when it beats the maximum so far.

## Prefix and suffix together

Some answers need both sides of the index. Build `left[i]` from the left, `right[i]` from the right, and combine them at i.

```mermaid
flowchart LR
  L["left array|built from the left end"]:::blue --> C["combine at index i|one step per index"]:::purple
  R["right array|built from the right end"]:::orange --> C
  C --> A["answer for every i|O(n) in all"]:::green
```
Figure: Two passes, one from each end, then one combining pass: three O(n) walks instead of an O(n) look around every index.

> [!worked] Product of the other items, with a zero
> For a = [2, 3, 0, 4], the product of everything before each index is 1, 2, 6, 0 (the empty product is 1), and the product of everything after it is 0, 0, 4, 1. Multiplying them index by index gives 0, 0, 24, 0. The obvious shortcut, the total product divided by a[i], fails here: the total is 0, so it gives 0 everywhere and cannot recover the 24, and it would divide by zero at index 2. The two-sided method never divides.

When one side is all you need, do not build arrays: carry a variable. The best single trade is the standard example: the best sale on day i is the price minus the cheapest price **before** it, so carry the minimum so far.

The slow way tries every buying day and every later selling day, 4,999,950,000 pairs for 100,000 days:

```pseudo
function best_trade_slow(prices)                // O(n^2): every pair of days
    best = 0
    for i from 0 to length(prices) - 1
        for j from i + 1 to length(prices) - 1
            best = max(best, prices[j] - prices[i])
    return best
```

Carrying the cheapest price removes the inner loop:

```pseudo
function best_trade(prices)                     // one buy, then one sell
    cheapest = prices[0]
    best = 0                                    // not trading at all
    for day from 1 to length(prices) - 1
        best = max(best, prices[day] - cheapest)
        cheapest = min(cheapest, prices[day])
    return best
```

> [!worked] One trade, where the extremes mislead
> A reseller sees ticket prices of 30, 22, 28, 19, 25 and 21 on six days. Carry the cheapest so far: 30, 22, 22, 19, 19, 19. Selling each day gives 0, 0, 6, 0, 6, 2. The best profit is 6 (buy at 22 and sell at 28, or buy at 19 and sell at 25). The highest price minus the lowest is 30 - 19 = 11, but the 30 comes first, so that "trade" sells before it buys.

Arrays from both ends earn their keep when the combination truly needs two sides. Allowing **two** trades that do not overlap is the classic case: `best_until[i]`, the best single trade within days 0..i (from the left), and `best_from[i]`, the best within days i..n - 1 (from the right). The answer is the largest `best_until[i] + best_from[i + 1]` over all split points i. Trapped rain water (lecture 31) is another: the water above bar i is min(tallest on the left, tallest on the right) minus its height.

## Even and odd positions

Some questions split the items by the **parity** of their position: even indexes against odd ones. The **special index** problem asks which items, once removed, leave a list whose even-position sum equals its odd-position sum.

Removing a[i] does nothing to the items before it. Every item after it moves one place to the left, so its position changes parity: even becomes odd, odd becomes even.

```mermaid
flowchart LR
  B["before i|positions unchanged"]:::blue --> X["a[i]|removed"]:::grey
  X --> A["after i|each moves left by one, so even and odd swap"]:::orange
```
Figure: Removing a[i] leaves the part before it alone and swaps the parity of every position after it.

Keep two prefix arrays: E[k], the sum of the items before k at even positions, and O[k], the same for odd positions. After removing a[i]:

- **new even sum = E[i] + (O[n] - O[i + 1])**: evens before i, plus the odds after i, which are now even
- **new odd sum = O[i] + (E[n] - E[i + 1])**: odds before i, plus the evens after i, which are now odd

The slow way removes each item, rebuilds the list and adds up both kinds of position, 9,999,900,000 additions for n = 100,000:

```pseudo
function count_special_slow(a)                  // O(n^2): rebuilds the list n times
    count = 0
    for i from 0 to length(a) - 1
        b = a without the item at index i
        if sum of the even positions of b == sum of the odd positions of b
            count = count + 1
    return count
```

The two prefix arrays make each index four lookups:

```pseudo
function count_special(a)                       // O(n) time
    n = length(a)
    E = array of n + 1 zeros, O = array of n + 1 zeros
    for k from 0 to n - 1
        E[k + 1] = E[k] + (a[k] if k is even else 0)
        O[k + 1] = O[k] + (a[k] if k is odd else 0)
    count = 0
    for i from 0 to n - 1
        if E[i] + (O[n] - O[i + 1]) == O[i] + (E[n] - E[i + 1])
            count = count + 1
    return count
```

> [!worked] Testing two indexes of a six-item list
> Take a = [3, 2, 1, 5, 6, 4]. The even positions hold 3, 1, 6 and the odd ones 2, 5, 4, so E = 0, 3, 3, 4, 4, 10, 10 and O = 0, 0, 2, 2, 7, 7, 11. Index 3: new even = E[3] + (O[6] - O[4]) = 4 + 4 = 8, new odd = O[3] + (E[6] - E[4]) = 2 + 6 = 8: special. Check by removing the 5: [3, 2, 1, 6, 4] has 3 + 1 + 4 = 8 at even positions and 2 + 6 = 8 at odd ones. Index 2: new even = 3 + (11 - 2) = 12, new odd = 2 + (10 - 4) = 8: not special.

Splitting by position parity is common outside interviews too. An ISBN-13 or EAN-13 barcode multiplies the digits at alternate positions by 1 and by 3, and the weighted total of all thirteen digits must be a multiple of 10.

> [!worked] Checking an ISBN-13
> Take the ISBN 978-0-13-468599-1. The first twelve digits are 9 7 8 0 1 3 4 6 8 5 9 9. The digits at even positions (0, 2, 4, ...) are 9, 8, 1, 4, 8, 9, which add up to 39, weight 1. The others are 7, 0, 3, 6, 5, 9, which add up to 30, weight 3. The total is 39 + 3 × 30 = 129. The check digit is the amount that brings it to a multiple of 10: 1, which makes 130, and that is the last digit printed. Swapping two neighbouring digits usually changes the total, which is how a mistyped ISBN gets caught.

## Several prefix arrays from one pass

One pass can build as many prefix arrays as the questions need, side by side. Each must have an operation that **removes** the first l items again:

| Running value | Built by | Range l..r |
|---|---|---|
| Sum | P[k + 1] = P[k] + a[k] | P[r + 1] - P[l] |
| Count of items with a property | C[k + 1] = C[k] + (1 or 0) | C[r + 1] - C[l] |
| XOR | X[k + 1] = X[k] XOR a[k] | X[r + 1] XOR X[l] |
| Sum at even positions only | E[k + 1] = E[k] + (a[k] if k is even) | E[r + 1] - E[l] |
| Maximum | cannot be removed | another structure (sparse table) |

XOR works like subtraction because it undoes itself: x XOR x = 0, so XOR-ing X[l] into X[r + 1] cancels the first l items. For a 0/1 array, the XOR of a range is 1 exactly when it holds an odd number of 1s: it is the **parity** of the range.

> [!worked] A light switched on and off
> A light is logged every minute as 0 (off) or 1 (on): 0 1 1 0 1 1 1 0. Prefix XOR: X = 0, 0, 1, 0, 0, 1, 0, 1, 1. Prefix count of zeros: Z = 0, 1, 1, 1, 2, 2, 2, 2, 3. For minutes 2 to 6 (1 0 1 1 1): the XOR is X[7] XOR X[2] = 1 XOR 1 = 0, since it holds four 1s, an even number, and the light was off for Z[7] - Z[2] = 2 - 1 = 1 minute. Every further question about any stretch is two lookups in each array.

## Windows of a fixed length

A **window** is a subarray of a fixed length k. An array of n items has n - k + 1 of them. Adding each one up from scratch costs O(k), so O(n × k) in all:

```pseudo
function window_sums_slow(a, k)                 // O(n * k): 2,500,050,000 for k = n / 2
    for i from 0 to length(a) - k
        sums[i] = a[i] + a[i + 1] + ... + a[i + k - 1]
    return sums
```

Neighbouring windows share all but two items, so there are two ways to do it in O(n):

- **Prefix sums:** the window starting at i has sum P[i + k] - P[i].
- **Sliding:** keep the current window's sum, and move one step by adding the item that enters and subtracting the one that leaves.

```pseudo
function window_sums(a, k)                      // n - k + 1 sums in O(n)
    s = a[0] + a[1] + ... + a[k - 1]            // the first window
    sums = [s]
    for i from k to length(a) - 1
        s = s + a[i] - a[i - k]                 // a[i] enters, a[i - k] leaves
        append s to sums
    return sums
```

```mermaid
flowchart LR
  W1["window at i - k + 1|sum s"]:::blue -->|"+ a[i + 1], - a[i - k + 1]"| W2["window at i - k + 2|sum s'"]:::green
```
Figure: One slide costs two operations, whatever k is.

> [!worked] The quietest three hours for maintenance
> A service gets 120, 80, 95, 40, 30, 55, 90 and 150 requests in eight consecutive hours, and a three-hour maintenance window should hit the fewest users. The first window is 120 + 80 + 95 = 295. Sliding: + 40 - 120 = 215, + 30 - 80 = 165, + 55 - 95 = 125, + 90 - 40 = 175, + 150 - 30 = 295. The quietest window starts at hour 3 (40 + 30 + 55 = 125 requests). To compare **averages** of windows of the same length, compare their sums: dividing all of them by k changes nothing but adds rounding.

Sliding uses O(1) extra space and works on a stream that never ends (a moving average on a live dashboard). Prefix sums need O(n) space but answer windows of any length afterwards. Both rely on taking an item **out** of the window, so both work for sums, counts and XOR, and neither works for a maximum: when the largest item leaves, the new maximum is unknown. A sliding maximum needs a double-ended queue of candidates, a later topic.

## Counting subarrays by pairing prefixes

Every subarray a[l..r] is described by two fence posts of the prefix array, P[l] and P[r + 1]. So any condition on the subarray's sum is a condition on a **pair of prefixes**:

| Subarrays whose sum is | Pair up prefixes that | Kept in |
|---|---|---|
| even | have the same parity | 2 counters |
| divisible by k | leave the same remainder mod k | k counters |
| exactly t | differ by exactly t | a hash map of counts (lecture 20) |

The slow way visits every subarray, with a running sum for each start, and tests its sum: n(n + 1)/2 subarrays, 5,000,050,000 for n = 100,000.

```pseudo
function count_divisible_slow(a, k)             // O(n^2)
    count = 0
    for i from 0 to length(a) - 1
        running = 0
        for j from i to length(a) - 1
            running = running + a[j]
            if running mod k == 0
                count = count + 1
    return count
```

A group of c prefixes that match each other gives c(c - 1)/2 subarrays. Or, walking from the left, each new prefix pairs with every earlier one in its group, so add the group's count before adding the new prefix to it. Start with the empty prefix P[0] = 0 already counted.

```pseudo
function count_divisible(a, k)                  // O(n) time, O(k) space
    seen = array of k zeros
    seen[0] = 1                                 // the empty prefix P[0] = 0
    prefix = 0, count = 0
    for x in a
        prefix = prefix + x
        r = ((prefix mod k) + k) mod k          // never negative, in any language
        count = count + seen[r]                 // pairs with each earlier prefix
        seen[r] = seen[r] + 1
    return count
```

```mermaid
flowchart LR
  P["prefix sums|0, 2, 9, 14, 15, 21"]:::grey --> R0["remainder 0|P0, P2, P4, P5: 6 pairs"]:::blue
  P --> R2["remainder 2|P1, P3: 1 pair"]:::orange
  R0 --> T["7 subarrays|sum divisible by 3"]:::green
  R2 --> T
```
Figure: Prefixes with equal remainders mod 3 pair up; each pair is one subarray whose sum is divisible by 3.

> [!worked] Subarrays divisible by 3, without listing them
> For a = [2, 7, 5, 1, 6] and k = 3, the prefix sums are 0, 2, 9, 14, 15, 21 and their remainders mod 3 are 0, 2, 0, 2, 0, 0. Four prefixes leave remainder 0: 4 × 3 / 2 = 6 pairs. Two leave remainder 2: 1 pair. So 7 subarrays have a sum divisible by 3. Checking a few: P[2] - P[0] = 9 is [2, 7]; P[3] - P[1] = 12 is [7, 5]; P[5] - P[4] = 6 is [6]. The array has 15 subarrays, and none of them were visited.

The remainder of a negative number depends on the language. Python's `%` takes the sign of the divisor, so -7 % 3 is 2. JavaScript, Java, C and C++ take the sign of the dividend, so -7 % 3 is -1, which crashes or silently misreads an array index. Prefix sums of negative values are often negative, so outside Python always normalise with ((p % k) + k) % k.

## Sort first, then look at neighbours

Some pair questions become neighbour questions once the data is sorted. The closest two values in a list are always adjacent in sorted order: for x ≤ y ≤ z, z - x = (z - y) + (y - x) ≥ y - x, so any pair that is not adjacent contains an adjacent pair that is at least as close. Sorting costs O(n log n), and one walk then carries the smallest gap.

> [!worked] Two payments too close together
> Payments from one card arrive at seconds 34, 7, 61, 19, 52, 9 and 40 of a minute, and two within 3 seconds of each other look like a double charge. Sorted: 7, 9, 19, 34, 40, 52, 61, with gaps 2, 10, 15, 6, 12, 9. The smallest gap is 2 (seconds 7 and 9), found with 6 comparisons instead of all 21 pairs. For a million payments, that is the difference between about 5 × 10¹¹ comparisons and one sort.

> [!mistakes]
> - **Inserting leaders at the front:** quadratic. Append, then reverse once.
> - **Forgetting the parity swap:** after removing a[i], the items after i swap even and odd; E[i] + (E[n] - E[i + 1]) is wrong.
> - **Counting a[i] on one side:** "after i" is from i + 1, so use O[i + 1], not O[i].
> - **`X[r] XOR X[l]`:** drops a[r], like P[r] - P[l] for sums.
> - **Sliding the wrong item out:** the item leaving the window ending at i is a[i - k], not a[i - k + 1].
> - **Ties:** `<=` keeps the last of equal windows; most problems want the first, which needs `<`.
> - **Sliding a maximum like a sum:** a maximum cannot be taken out.
> - **Forgetting the empty prefix:** without seen[0] = 1, every subarray that starts at index 0 is missed.
> - **Negative remainders** in JavaScript, Java and C++ used as indexes.
> - **Max minus min for the best trade:** the cheapest day may come after the dearest one.

> [!model] Walking from the right is a lifeguard on a beach looking inland: each person sees the sea only if nobody taller stands in front, so the lifeguard tracks one number, the tallest person so far. Prefix and suffix arrays are two surveyors starting from opposite ends of a road, each writing down what they have seen; at any milestone, their two notebooks together describe the whole road. A sliding window is a train window: as the train moves, one tree comes into view and one leaves, and you never recount the trees in between. Pairing prefixes is sorting people into rooms by their remainder: everyone in the same room can shake hands, and each handshake is one subarray.

> [!say] "Each index needs the largest value to its right, so I'll walk from the right carrying the maximum, collect the leaders, and reverse once at the end: O(n) time, O(1) extra space. For the window question all windows have length k, so I'll compare sums, not averages, and slide: add the item that enters, subtract the one that leaves, and keep the first window on a tie. For counting subarrays with a sum divisible by k, I'll pair prefix sums with the same remainder, starting with the empty prefix, and normalise negative remainders."

## Key terms

- **Suffix maximum:** the largest value from index i to the end; carried from the right.
- **Leader:** an item strictly greater than every item to its right.
- **Prefix and suffix arrays:** left[i] built from the left and right[i] from the right, combined at each index.
- **Special index:** an index whose removal makes the even-position and odd-position sums equal.
- **Parity:** whether a number or a position is even or odd; for 0/1 data, the XOR of a range.
- **Prefix XOR:** running XOR; X[r + 1] XOR X[l] is the XOR of a[l..r].
- **Window:** a subarray of fixed length k; an array of n items has n - k + 1.
- **Sliding window:** moving a window one step by adding the entering item and removing the leaving one.
- **Moving average:** the average of each window as it slides along a series.
- **Pairing prefixes:** counting subarrays as pairs of prefix sums that satisfy a condition.
- **Remainder class:** all the numbers that leave the same remainder mod k.
- **Double-ended queue (deque):** a queue that adds and removes at both ends; used for sliding maximums.

## Interview questions

### What is a leader in an array, and how do you find all of them in O(n)? {basic}

An item strictly greater than every item to its right; the last item is always one. Walk from the right, carrying the largest value seen so far. When an item beats it, the item is a leader and becomes the new maximum. Collect the leaders and reverse once at the end. O(n) time and O(1) extra space besides the output. Ask whether ties count.

### How do you find the best profit from one buy followed by one sell? {basic}

Carry the cheapest price so far. On each day, the best sale is today's price minus that minimum; keep the largest. Return 0 if prices only fall. One pass, O(1) space. The highest minus the lowest price is not the answer when the lowest comes later.

### How do you compute the sum of every window of length k in O(n)? {basic}

Compute the first window's sum, then slide: each step adds the item that enters and subtracts the one that leaves, O(1) per step. Or build a prefix array once and take P[i + k] - P[i]. Both are O(n); sliding needs O(1) space and works on a stream.

### How does a prefix XOR array answer the XOR of any range? {basic}

X[0] = 0 and X[k + 1] = X[k] XOR a[k]. Since x XOR x = 0, the XOR of a[l..r] is X[r + 1] XOR X[l]: the first l items appear in both and cancel out. O(n) to build, O(1) per query. For a 0/1 array that value is the parity of the range.

### Why does removing an item swap the parity of later positions, and how do you count special indexes in O(n)? {tricky}

Every item after the removed one moves one place to the left, so even positions become odd and odd become even; the items before it do not move. With prefix sums E and O per parity, the new even sum is E[i] + (O[n] - O[i + 1]) and the new odd sum is O[i] + (E[n] - E[i + 1]). Each index costs O(1), so all of them cost O(n).

### Why can't a window maximum be slid like a window sum, and what do you use instead? {tricky}

A sum can take an item out by subtraction; a maximum cannot. When the largest item leaves the window, the old maximum says nothing about the new one, so recomputing costs O(k) per window. A double-ended queue that keeps candidate indexes in decreasing order of value gives every window maximum in O(n) in total.

### How do you count the subarrays whose sum is divisible by k? {tricky}

A subarray's sum is P[r + 1] - P[l], divisible by k exactly when both prefixes leave the same remainder. Walk the array, keep a count per remainder starting with 1 for remainder 0 (the empty prefix), and add each new prefix's count before incrementing it. O(n) time and O(k) space. Outside Python, normalise negative remainders with ((p % k) + k) % k.

### Why are the two closest values always neighbours after sorting? {tricky}

For sorted x ≤ y ≤ z, z - x = (z - y) + (y - x), which is at least y - x. So any non-adjacent pair contains an adjacent pair that is at least as close, and only the n - 1 neighbouring gaps need checking. Sorting is O(n log n), the scan O(n), against O(n²) for all pairs.

### A trading desk allows at most two trades that do not overlap. How do you find the best total profit? {scenario}

Build best_until[i], the best single trade within days 0..i, from the left by carrying the minimum price, and best_from[i], the best within days i..n - 1, from the right by carrying the maximum price. The answer is the largest best_until[i] + best_from[i + 1] over all split points, or the best single trade. Three O(n) passes.

### An API gateway must reject any client that sends more than 100 requests in any 60 seconds. How do you track it? {scenario}

Keep, per client, a count for each of the last 60 seconds in a circular buffer, plus a running total. Each second, subtract the count that leaves the window and reset its slot; each request adds 1 to the current slot and the total. A request is rejected when the total would exceed 100. That is a sliding window sum, O(1) per request and 60 counters per client.

### A dashboard shows a 7-day moving average for 10,000 metrics, updated once a day. How do you keep it cheap? {scenario}

Store each metric's running 7-day sum. When a new day arrives, add its value and subtract the value from 7 days earlier, then divide by 7 for display: O(1) per metric per day, 10,000 updates in all, instead of re-reading 7 values for each. If users can pick any window length, keep a prefix sum per metric and answer any window with one subtraction.

### Among a million payment timestamps you must find whether any two are less than one second apart. How? {scenario}

Sort the timestamps, O(n log n), and compare each with the next one: the closest pair is always adjacent, so one scan finds the smallest gap. All pairs would be about 5 × 10¹¹ comparisons. If the timestamps already arrive in order, which logs usually do, skip the sort and carry the previous timestamp.

> [!cheat]
> - Ask what each index needs: the left, the right or both, and carry exactly that.
> - Leaders: walk from the right, carry the maximum, reverse once.
> - Best trade: carry the minimum so far; profit = price - minimum.
> - Both sides: left[i] from the left, right[i] from the right, combine at i.
> - Remove a[i]: even = E[i] + (O[n] - O[i + 1]), odd = O[i] + (E[n] - E[i + 1]).
> - Range XOR: X[r + 1] XOR X[l]. Range count: C[r + 1] - C[l].
> - n - k + 1 windows; slide: s + a[i] - a[i - k]; least average = least sum.
> - Sliding maximum: a deque, not add and subtract.
> - Subarray sums: pair prefixes by parity, remainder or exact difference.
> - Start the counts with the empty prefix; normalise negative remainders.
> - Closest values: sort, then neighbours.

**Further reading:** USACO Guide, "More on Prefix Sums" · CSES problem set, "Range Xor Queries" and "Subarray Divisibility" · David A. Patterson, Garth Gibson and Randy H. Katz, "A Case for Redundant Arrays of Inexpensive Disks (RAID)" (SIGMOD 1988) · Wikipedia, "Moving average", "Parity bit" and "ISBN" · pandas documentation, "DataFrame.rolling" · Python documentation, "itertools.accumulate".
