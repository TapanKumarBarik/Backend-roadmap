# Arrays 1
*one pass, and the one thing to remember: best stretch, best run, best pair, rain water, intervals, the first missing number and a carry*

> [!oneline] Each problem in this lecture is a single pass over an array in which the code remembers a little. Kadane remembers the best sum that ends at this index, and where that stretch began. The best run of non-negative numbers remembers the sum, length and start of the run it is in, and resets at every negative. A sum of absolute values is the largest of a few signed sums, so it needs only the largest and smallest of two shifted copies. Rain water remembers the tallest bar from each end and always works out the lower end. An interval insert remembers the interval it is widening. The first missing positive uses the list itself as its table, with value v at index v − 1. Adding one remembers the carry. When a problem seems to need every pair, write the slow way first, count what it repeats, and ask what one pass could carry instead. Every section below goes in that order: the slow way and its cost, the one observation that removes the waste, and the finished program last.

## The best stretch, with its range

A **subarray** is a stretch of consecutive items. The largest sum of a non-empty subarray can be found by looking at every stretch, which takes n² steps:

```pseudo
function slow(a)                            // every start i, every end j
    best = a[0]
    for i from 0 to length(a) - 1
        total = 0
        for j from i to length(a) - 1
            total = total + a[j]
            best = max(best, total)
    return best
```

That is n(n + 1)/2 stretches, 5,000,050,000 for n = 100,000. What it repeats is the work of adding: the stretches that end at j all reuse what ended at j − 1. In one pass, **Kadane's algorithm** uses that. Think about the best stretch that **ends** at index i. It is either the item alone, or the item added to the best stretch that ended at i − 1. Extending is worth it only if that earlier stretch has a sum that is not negative, because a negative sum can only make the new stretch smaller. So the program needs one number, `here`, the best sum ending at the current index, and one more, `best`, the best seen anywhere.

Problems usually want the stretch and not only its sum, so the program also remembers where the current stretch began, and copies that into the answer's `lo` and `hi` whenever `here` beats `best`.

```pseudo
function kadane(a)
    best = a[0]; lo = 0; hi = 0
    here = a[0]; start = 0
    for i from 1 to length(a) - 1
        if here < 0
            here = a[i]; start = i          // a negative start only hurts: start again
        else
            here = here + a[i]
        if here > best                      // strict: on a tie the first one stays
            best = here; lo = start; hi = i
    return best, lo, hi
```

Two decisions in this short program are easy to get wrong. Starting `best` at the first item, and not at 0, makes a list with no positive number answer with its largest item (−1 for −3, −1, −2). The version that allows an **empty** stretch starts `best` at 0 and answers 0 for such a list; the problem statement says which one is wanted. And the test is `here < 0` and not `here <= 0`: with a sum of exactly 0 both choices give the same sum, and keeping the longer stretch or the shorter one is a matter of the problem's tie rule.

> [!worked] The list −1, 2, 3, −4, 5, −2
> At index 0, `here` and `best` are −1. At index 1 `here` is negative, so the stretch starts again with 2: `here` = 2, `best` = 2, `start` = 1. Index 2 extends: `here` = 5, `best` = 5. Index 3 extends: `here` = 1, `best` stays 5. Index 4 extends: `here` = 6, which beats 5, so `best` = 6 and the range is 1 to 4. Index 5 extends: `here` = 4. The answer is 6, from index 1 to 4, the stretch 2, 3, −4, 5. A check: 2 + 3 − 4 + 5 = 6, and the other good stretches, 2, 3 and 5, have the smaller sums 5 and 5.

> [!mistakes]
> - Starting `best` at 0 for a problem that needs a non-empty stretch.
> - Forgetting to record `start`, so that the sum is right and the range is wrong.
> - Using `>=` when updating `best`, which moves the range to the last of equal stretches when the problem wants the first.

## Cutting at the negatives

Change one rule: the stretch may now contain **no negative number**. A negative number is no longer a cost that a good run beyond it can pay for; it is a **wall**, and no stretch may cross it. The list falls into **runs** of non-negative numbers, each a stretch between two walls, and the answer is the best of the runs.

"Best" needs a rule, because runs can be equal. A common rule: the run with the **larger sum** wins; if the sums are equal, the **longer** run; if the lengths are equal too, the one that **starts earlier**. A tuple key does it: compare `(sum, length, −start)`, first items first, so the second item is looked at only when the first two are equal, and the minus sign turns "earlier" into "larger". Zeros are part of a run: a zero never lowers a sum, and it makes the run longer.

The slow way tries every stretch, throws out those that hold a negative number, and keeps the best key:

```pseudo
function slow_run(a)
    best = empty list; best_key = none
    for i from 0 to length(a) - 1
        for j from i to length(a) - 1
            part = a[i .. j]
            if part holds a negative number: stop growing this stretch
            key = (sum(part), length(part), -i)
            if best_key is none or key > best_key
                best = part; best_key = key
    return best
```

It is n² in the worst case. What it wastes: inside a run, a longer stretch never has a smaller sum and has more items, so **the whole run beats every piece of it**, and only the runs between the walls can win. One pass finds them:

```pseudo
function best_run(a)
    best = empty list; best_key = none
    i = 0
    while i < length(a)
        if a[i] < 0
            i = i + 1                       // a wall
        else
            j = i; total = 0
            while j < length(a) and a[j] >= 0
                total = total + a[j]
                j = j + 1
            key = (total, j - i, -i)        // compared item by item
            if best_key is none or key > best_key
                best = a[i .. j - 1]; best_key = key
            i = j                           // the run ended at a wall or at the end
    return best
```

Each item is looked at once, by the inner loop or by the outer one, so the work is O(n), and the memory is the answer and a few numbers. A list of only negative numbers has no run, and the answer is the empty list.

> [!worked] The list 3, 0, −1, 2, 1, −5, 3
> The walls are −1 and −5, and the runs are 3, 0 (sum 3, length 2, start 0), then 2, 1 (sum 3, length 2, start 3), then 3 (sum 3, length 1, start 6). All three sums are 3. The lengths 2, 2, 1 take the last run out. The first two are equal in sum and length, and the earlier start wins: the answer is **3, 0**. The key of the first run is (3, 2, 0) and of the second (3, 2, −3), and 0 is larger than −3.

> [!mistakes]
> - Treating the problem as Kadane: a negative number must end the run, and not be paid for.
> - Comparing runs by sum only, and so choosing the last or the first of equals by accident.
> - Forgetting that a run of zeros is a run (its sum is 0, which beats having no run at all).

## Two absolute values in one sum

The problem: given a list A, find the largest value of `abs(A[i] − A[j]) + abs(i − j)` over all pairs of indexes. Trying every pair is n² work: for n = 100,000 that is 4,999,950,000 pairs. The slow way is:

```pseudo
function slow_pairs(a)
    best = 0
    for i from 0 to length(a) - 1
        for j from i + 1 to length(a) - 1
            best = max(best, abs(a[i] - a[j]) + abs(i - j))
    return best
```

The two absolute values are what stand in the way of doing better, and they can be removed by a fact: `abs(x)` is the **larger** of `x` and `−x`. Each absolute value is therefore a choice between two signs, and the whole sum is the **largest of four signed sums**:

- `(A[i] − A[j]) + (i − j)`, which is `(A[i] + i) − (A[j] + j)`
- `−(A[i] − A[j]) − (i − j)`, the same with i and j swapped
- `(A[i] − A[j]) − (i − j)`, which is `(A[i] − i) − (A[j] − j)`
- `−(A[i] − A[j]) + (i − j)`, the same with i and j swapped

Each of them has the shape "something at i, minus the same thing at j". The largest value of that over all pairs is the **largest value of the something minus its smallest** (put i where it is largest and j where it is smallest; the pair may be the same index, which gives 0, and 0 is never the best unless all are equal). The two swapped forms give the same numbers, so only two **spreads** remain: that of `A[i] + i` and that of `A[i] − i`.

```pseudo
function max_abs_difference(a)
    hi_plus = -infinity; lo_plus = +infinity        // for A[i] + i
    hi_minus = -infinity; lo_minus = +infinity      // for A[i] - i
    for i from 0 to length(a) - 1
        hi_plus = max(hi_plus, a[i] + i);  lo_plus = min(lo_plus, a[i] + i)
        hi_minus = max(hi_minus, a[i] - i); lo_minus = min(lo_minus, a[i] - i)
    return max(hi_plus - lo_plus, hi_minus - lo_minus)
```

One pass, four numbers. The idea is general. **A sum of absolute values of differences is a maximum over sign choices, and each sign choice separates into a part at i and a part at j.** With three terms, `abs(A[i] − A[j]) + abs(B[i] − B[j]) + abs(i − j)`, there are eight sign choices, four after the mirror pairs are joined, and so four spreads.

> [!worked] The list 5, 2, 9, 4
> `A[i] + i` is 5, 3, 11, 7, and its spread is 11 − 3 = 8. `A[i] − i` is 5, 1, 7, 1, and its spread is 7 − 1 = 6. The answer is **8**. Check by listing the pairs: (0,1) gives 3 + 1 = 4; (0,2) gives 4 + 2 = 6; (0,3) gives 1 + 3 = 4; (1,2) gives 7 + 1 = 8; (1,3) gives 2 + 2 = 4; (2,3) gives 5 + 1 = 6. The best is the pair of indexes 1 and 2, where `A[i] + i` is at its smallest (3) and its largest (11).

> [!mistakes]
> - Using only one of the two spreads.
> - Writing the four sign cases and then comparing them pair by pair, which is the n² loop again.
> - Forgetting that the same index may be used for both, so the answer is never negative.

## Rain water with two pointers

A row of bars of width 1 holds water. The water above bar k is the **lower** of two walls, the tallest bar at or to the left of k and the tallest at or to the right, less the height of k itself. The slow way searches the whole row on both sides of every bar:

```pseudo
function slow_rain(h)
    water = 0
    for k from 0 to length(h) - 1
        left = largest of h[0 .. k]; right = largest of h[k .. end]
        water = water + min(left, right) - h[k]
    return water
```

That is about n² looks. The next step carries the tallest along instead: one pass from the left fills an array of the tallest at or to the left of each bar (each is the larger of the bar and the one before it), one pass from the right fills the other, and each bar is a lookup. It is O(n) time, and the memory is two arrays of n numbers. Two pointers do it with three numbers.

Put `lo` at the first bar and `hi` at the last. Carry `left`, the tallest bar passed on the left, and `right`, the tallest passed on the right. At each step work out the bar at the **lower end** (the left one when the two are equal) and move that pointer in. Why is it safe? Suppose the left end is the lower. Every bar the left pointer has passed was no taller than the bar at the right end at that time, and all of those right-end bars are still on the right side. So some bar on the right is at least as tall as `left`, which means the lower wall of the bar at `lo` is the left one, and its water is `left − height`. For the right end the same argument works, with "lower than" in place of "no taller than". The lower end is exactly the one whose answer is known.

```pseudo
function rain_water(h)
    lo = 0; hi = length(h) - 1
    left = 0; right = 0; water = 0
    while lo < hi
        if h[lo] <= h[hi]
            left = max(left, h[lo])
            water = water + (left - h[lo])
            lo = lo + 1
        else
            right = max(right, h[hi])
            water = water + (right - h[hi])
            hi = hi - 1
    return water
```

The pointers end on the same bar, a tallest bar of the row, which holds nothing, so it is never worked out. There are n − 1 moves, and the memory is the two pointers and three numbers.

> [!worked] The bars 2, 0, 3, 0, 1
> The ends are 2 and 1, so the right end is lower: bar 4 is worked out, `right` = 1, water 0, and `hi` moves to 3. The ends are 2 and 0: bar 3 is the lower, water 1 − 0 = 1, `hi` moves to 2. The ends are 2 and 3, so the left end is lower: bar 0 is worked out, `left` = 2, water 0, `lo` moves to 1. The ends are 0 and 3: bar 1, water 2 − 0 = 2, `lo` moves to 2. The pointers meet on bar 2, the 3. The total is 1 + 2 = **3**. By the formula: bar 1 holds min(2, 3) − 0 = 2, and bar 3 holds min(3, 1) − 0 = 1.

> [!mistakes]
> - Moving the higher end, or both ends: then the carried number is not the lower wall.
> - Adding `height − left` and getting negative water: the carried maximum includes the bar itself, which is why it is never below the bar.
> - Taking `min(left, right)` of the two carried numbers: the number carried on the other side may be smaller than the real wall there, and only the lower end's number is known to be the lower wall.

## Inserting an interval

An **interval** is a pair `[start, end]`. A list of intervals that is **sorted by start** and has **no overlaps** is a common shape for busy hours, bookings and address ranges. Two intervals **overlap** when they share a point, and here touching counts: `[1, 2]` and `[2, 3]` share the point 2 and are one interval, `[1, 3]`. The task is to add one new interval, merging with every interval it overlaps, and to keep the list sorted and without overlaps.

The slow way, which is also right for an **unsorted** list, adds the new interval, sorts all of them by start, and merges neighbours:

```pseudo
function sort_and_merge(intervals, new)
    all = intervals plus new, sorted by start
    out = empty list
    for each interval in all
        if out is not empty and interval.start <= last(out).end
            last(out).end = max(last(out).end, interval.end)
        else
            append interval to out
    return out
```

That takes O(n log n) because of the sort. When the list is already sorted, the sort is wasted work. Because the list is sorted, the intervals fall into three groups in this order. **Before** the new one: they end before it starts, and are copied. **Overlapping** it: they start no later than the new one's end; each of them widens the new one, to the smaller start and the larger end. **After** it: the rest, which are copied. The widened interval is written between the first and the third group. One index walks through all three, and nothing is sorted.

```pseudo
function insert_interval(intervals, new)
    start = new.start; end = new.end
    out = empty list; i = 0
    while i < length(intervals) and intervals[i].end < start         // before
        append intervals[i] to out; i = i + 1
    while i < length(intervals) and intervals[i].start <= end        // overlapping
        start = min(start, intervals[i].start)
        end = max(end, intervals[i].end)
        i = i + 1
    append [start, end] to out
    while i < length(intervals)                                      // after
        append intervals[i] to out; i = i + 1
    return out
```

It is O(n) time.

> [!worked] Two insertions into [1, 3], [6, 9], [10, 12]
> Insert [4, 5]: [1, 3] ends at 3, before 4, so it is copied. [6, 9] starts at 6, which is after 5, so nothing overlaps. The new interval is written and the rest copied: **[1, 3], [4, 5], [6, 9], [10, 12]**. Insert [5, 10]: [1, 3] is copied. [6, 9] starts at 6, no later than 10: the interval becomes [5, 10]. [10, 12] starts at 10, which touches: the end becomes 12. The result is **[1, 3], [5, 12]**.

> [!mistakes]
> - Using `<` where touching intervals should merge, which leaves `[1, 2]` and `[2, 3]` apart.
> - Forgetting that the new interval may come before all of the list or after all of it.
> - Merging by changing the intervals of the input; build a new list.

## The array as its own table

The problem: the smallest positive integer, 1, 2, 3 ..., that is not in the list. The list is unsorted, may repeat values, and may hold zeros, negative numbers and huge values. The slow way tries 1, 2, 3, ... and scans the list for each:

```pseudo
function slow_missing(a)
    k = 1
    while k is in a                         // a scan of the list for every k
        k = k + 1
    return k
```

That is about n² looks (5,000,150,000 for 100,000 numbers in reverse order). A set of the values present makes each question one step, so the whole is O(n) time, but it needs O(n) memory. One fact lets the list be its own set.

The fact is a **pigeonhole** argument. Wikipedia states the principle as: if n items are put into m containers, with n > m, then at least one container must contain more than one item. A list of n numbers has n places and cannot hold all of the n + 1 candidates 1, 2, ..., n + 1, so the answer is **at most n + 1**. Only the values 1 to n matter; zeros, negatives and everything bigger can be ignored.

So give every value v from 1 to n a **home**, the index v − 1, and swap values there. For each index i, while the item at i is a value from 1 to n that is **not already at its home**, swap it with the item that is at its home. A swap puts one value at its home for good, so there are at most n swaps in all, and the loop is O(n). At the end, the first index i where the item is not i + 1 gives the answer i + 1, and if every index is right the answer is n + 1.

```pseudo
function first_missing_positive(a)
    n = length(a)
    for i from 0 to n - 1
        while 1 <= a[i] <= n and a[a[i] - 1] is not a[i]
            j = a[i] - 1                    // the home of a[i]: work it out first
            swap a[i] and a[j]
    for i from 0 to n - 1
        if a[i] is not i + 1
            return i + 1
    return n + 1
```

The test `a[a[i] − 1] is not a[i]` is what makes repeats safe: if the home of the value already holds that value, there is nothing to do, and without the test a repeated value would swap with its own copy for ever. And the home `j` is worked out **before** the swap. A one-line swap `a[i], a[a[i] − 1] = a[a[i] − 1], a[i]` changes `a[i]` first and then finds the second place from the new `a[i]`: on 3, 4, −1, 1 at index 1 it leaves 4, 1, −1, 1, and the 3 is lost.

> [!worked] The list 2, 4, 1, 6, 3
> n = 5, so only 1 to 5 matter. Index 0 holds 2, whose home is index 1: swap, giving 4, 2, 1, 6, 3. Index 0 holds 4, whose home is index 3: swap, giving 6, 2, 1, 4, 3. Index 0 holds 6, more than 5: leave it. Index 1 holds 2, at home. Index 2 holds 1, whose home is index 0: swap, giving 1, 2, 6, 4, 3. Index 2 holds 6: leave it. Index 3 holds 4, at home. Index 4 holds 3, whose home is index 2: swap, giving 1, 2, 3, 4, 6. Index 4 holds 6: leave it. That was 4 swaps. Scanning, indexes 0 to 3 are right and index 4 holds 6 and not 5, so the answer is **5**.

> [!mistakes]
> - The one-line swap that works out the second place after changing the first.
> - No check for a repeat, so the loop never ends on a list such as 1, 1.
> - Forgetting that the answer can be n + 1.

## Adding one to a number

A number is given as a list of digits, the most significant first, and the digits of the number plus one are wanted. The list may start with zeros; the answer may not. It is the **carry** of school addition. From the right, every 9 becomes 0 and the carry goes on; the first digit that is not 9 takes the one, and the carrying stops. If every digit was 9 the carry falls off the left end and the answer has a new leading 1. A carry, in Wikipedia's definition, is a digit that is transferred from one column of digits to another column of more significant digits.

The slow way is to join the digits, convert them to an integer, add one, and convert back. It works for numbers that fit and fails for 100,000 digits, as the next paragraph says. Done as on paper:

```pseudo
function add_one(d)
    i = length(d) - 1
    while i >= 0 and d[i] is 9
        d[i] = 0
        i = i - 1
    if i >= 0
        d[i] = d[i] + 1
    else
        put 1 at the front of d
    k = 0
    while k < length(d) - 1 and d[k] is 0   // drop leading zeros of the input
        k = k + 1
    return d[k ..]
```

Converting the digits to a number looks simpler, and for long numbers it fails: recent versions of Python refuse by default to convert a string of more than 4,300 digits into an integer, and in many languages an integer has a fixed size. The digit loop does 100,000 nines in one pass and gives 100,001 digits.

> [!worked] Two numbers
> For 1, 9, 9: the last two 9s become 0, and the 1 takes the carry: **2, 0, 0**. For 9, 9: both become 0 and the carry falls off the left: a 1 is put in front, **1, 0, 0**. For 0, 0, 9: the 9 becomes 0, the next 0 takes the carry, giving 0, 1, 0, and the leading zero is dropped: **1, 0**.

> [!mistakes]
> - Stopping the carry too early, or not stopping it at the first digit that is not 9.
> - Forgetting the all-9s case, which makes the answer one digit longer.
> - Leaving the leading zeros of the input in the answer.

## A recipe

1. **Say what a pair of positions costs.** If the problem is about all pairs and n is large, ask what one pass could carry instead.
2. **Remove absolute values by signs.** `abs(x)` is the larger of `x` and `−x`, and each choice splits the sum into a part at i and a part at j.
3. **Decide what a wall is.** A value that cuts the list, such as a negative number or a gap between intervals, splits the problem into independent runs.
4. **Know which end is safe.** With two pointers, the lower end is the one whose answer you can finish.
5. **Use the list as the table** when the answer is bounded by n, and work out the target index before swapping.
6. **Check against the slow way** on many small random inputs.

```mermaid
flowchart TD
  Q["One pass over an array"] --> W{"What does the<br>problem ask?"}
  W -->|"best stretch"| K["Kadane: best sum<br>ending here"]
  W -->|"stretch with a wall"| R["Cut at the walls,<br>compare the runs"]
  W -->|"best pair"| A["Split the absolute<br>values by signs"]
  W -->|"water"| P["Two pointers:<br>the lower end first"]
  W -->|"intervals"| I["Before, overlapping,<br>after"]
  W -->|"missing value"| M["Value v to<br>index v - 1"]
  W -->|"digits"| C["Carry from the right"]
```
Figure: What to remember in a single pass, for each kind of problem of the lecture.

> [!model] A conveyor belt of parcels passing a worker who has only a notepad. For the best stretch the notepad says "profit since the last good start, and where it started". For the rain water two workers stand at the two ends of a row of shelves and each writes down the tallest shelf met so far; the one at the lower shelf may calculate, because the other end has something at least as tall. When the belt is the array itself, a worker may rearrange the parcels in place, putting parcel number v on hook v.

> [!say] "For the best stretch I use Kadane: carry the best sum that ends here and where it began, and start again when it has gone negative. If negatives are not allowed I cut the list at them and compare the runs by sum, then length, then start. For the sum of two absolute values I use that an absolute value is the larger of two signs, which leaves the spread of A[i] plus i and of A[i] minus i. For rain water I use two pointers and always work out the lower end. For intervals I copy the ones before, widen over the ones that overlap, and copy the rest. For the first missing positive I put each value at its own index by swaps. And to add one I carry from the right until a digit is not 9."

## Key terms

- **Kadane's algorithm:** the best sum of a stretch in one pass, by carrying the best sum that ends at each index.
- **Run:** a stretch of the list with no wall in it, such as a stretch of non-negative numbers.
- **Wall:** an item that no stretch may cross.
- **Tie-break:** the rule that chooses between answers that are equal in the main measure; a tuple key gives several in order.
- **Signed sum:** a sum in which every absolute value has been replaced by a choice of sign.
- **Spread:** the largest value of a list minus its smallest.
- **Two pointers:** two indexes that move towards each other, each step deciding which one moves.
- **Interval:** a pair of a start and an end. Two intervals overlap when they share a point; touching counts here.
- **Home (of a value):** the index where a value belongs, v − 1 for the value v.
- **Pigeonhole principle:** if n items are put into m containers, with n > m, at least one container holds more than one item.
- **Carry:** a digit passed to the next more significant column when a sum is too big for one digit.

## Interview questions

### Maximum sum subarray, and return the subarray. {basic}

Kadane: carry `here`, the best sum ending at this index, and where that stretch started. If `here` is negative, start again at the current item; otherwise extend. Whenever `here` is greater than `best`, record `best` and the range. Start with the first item, so that an all-negative list gives its largest item. O(n) time and O(1) memory.

### Add one to a number given as an array of digits. {basic}

From the right, set each 9 to 0 and carry on; add one to the first digit that is not 9 and stop. If every digit was 9, put a 1 in front. Drop the leading zeros if the input may have them. Do not convert to an integer: the number can have 100,000 digits.

### Maximise |A[i] − A[j]| + |i − j|. {tricky}

An absolute value is the larger of two signs, so the sum is the largest of four signed sums, which pair up. What is left is `(A[i] + i) − (A[j] + j)` and `(A[i] − i) − (A[j] − j)`, and for each the best pair is the largest value minus the smallest. One pass, O(n) time and O(1) memory, against n² pairs.

### Trapping rain water in O(1) extra space. {tricky}

Two pointers from the ends, with the tallest so far from each side. Always work out the lower end: its tallest-so-far is the lower wall, because some bar at least that tall is on the other side. Add the tallest minus the bar's height, and move that pointer in. O(n) time and O(1) memory, against two arrays of maximums.

### Insert an interval into a sorted list of non-overlapping intervals. {scenario}

Copy the intervals that end before the new one starts. For those that overlap it, take the smaller start and the larger end. Write the widened interval, then copy the rest. O(n). Say what you do for touching intervals, and what changes if the list is not sorted (sort first, O(n log n), and merge).

### Find the first missing positive in O(n) time and O(1) space. {scenario}

The answer is at most n + 1, so ignore anything outside 1 to n. Swap each value v to the index v − 1, and do not swap if that index already holds v (a repeat). Then the first index whose item is not i + 1 gives the answer. Each swap puts a value at home for good, so there are at most n swaps. Work out the target index before swapping.

> [!cheat]
> - Kadane: `here` = best sum ending here; start again if it is negative; record `lo` and `hi` when it beats `best`; start `best` at the first item.
> - Non-negative runs: cut at the negatives; compare `(sum, length, -start)`.
> - Sum of absolute values: the largest of four signed sums; spread of `A[i] + i` and of `A[i] - i`.
> - Rain water: two pointers, work out the lower end, carry the tallest from each side.
> - Interval insert: before, overlapping (widen), after; touching merges; sorted merge is O(n log n).
> - First missing positive: the answer is at most n + 1; value v to index v − 1; work out the target first; check for repeats.
> - Add one: carry from the right; all nines gives a leading 1; drop leading zeros; never convert to an integer.

**Further reading:** Wikipedia, "Maximum subarray problem" · Wikipedia, "Pigeonhole principle" · Wikipedia, "Carry (arithmetic)" · Python tutorial, "Comparing sequences and other types"
