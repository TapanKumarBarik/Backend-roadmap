# Sorting 1
*merging two sorted lists, merge sort, and sorting as a tool: the kth smallest, the closest m values, the biggest remainder, a wave, and a run of consecutive numbers*

> [!oneline] A sorted list gives its answers away: the smallest is at the front, the biggest at the back, the neighbours are next to each other and every value is at a known place. Two sorted lists are merged by comparing only their fronts and taking the smaller, which places one item per comparison, so at most m + n − 1 comparisons, where sliding each item of b into a takes 10^10 slides for 100,000 items each; done from the back of a, where the empty room is, nothing is overwritten early and no extra list is needed. Merge sort is two sorted halves, merged: about n log2 n comparisons, 1,536,422 for a shuffled list of 100,000 where insertion sort needs 4,999,950,000 on a reversed one, and stable when a tie takes the left item. After a sort the kth smallest is at place k − 1, the m packets with the smallest gap are a window of m neighbours, and the smallest wave swaps each pair of neighbours; and when only the ends matter, one pass does it: the biggest a[i] mod a[j] is the second biggest distinct value, and a list is a run of consecutive numbers when max − min + 1 = n and nothing repeats. Every section below goes in the same order: the slow way and its cost, the observation that removes the waste, and the finished version last.

## Merge Two Sorted Arrays

The task: a has m real items in order and room for n more at its end, b has n items in order; put all of them into a, in order, in place.

The slow way slides each item of b into place, as insertion sort does: move the bigger items of a one place to the right and drop the item in. When every item of b goes before every item of a, that is m × n slides, 10^10 for 100,000 items each:

```pseudo
function merge_by_inserting(a, m, b, n)         // up to m * n slides
    size = m
    for each x in b
        i = size
        while i > 0 and a[i - 1] > x
            a[i] = a[i - 1]
            i = i - 1
        a[i] = x
        size = size + 1
```

Both lists are sorted, so the smallest item not yet placed is at the front of one of them. Keep a pointer in each, compare the two items, copy the smaller to a new list and move its pointer. When one list is used up, copy the rest of the other. Each comparison places one item, so at most m + n − 1 comparisons:

```pseudo
function merge_front(a, m, b, n)                // at most m + n - 1 comparisons
    out = empty list
    i = 0
    j = 0
    while i < m and j < n
        if a[i] <= b[j]                         // a tie takes the item of a
            append a[i] to out
            i = i + 1
        else
            append b[j] to out
            j = j + 1
    append a[i .. m - 1] and b[j .. n - 1] to out
    return out
```

That needs a new list, and a has empty room at its back where the biggest items belong. So fill a from its last place: a pointer i on the last real item of a, j on the last item of b, and a place k, the last place of a. The bigger of a[i] and b[j] goes to place k. Since k = i + j + 1, the place stays ahead of the item being read, so nothing is overwritten, and when b is used up the rest of a is already where it belongs:

```pseudo
function merge_back(a, m, b, n)                 // O(m + n), no extra list
    i = m - 1
    j = n - 1
    k = m + n - 1
    while j >= 0
        if i >= 0 and a[i] > b[j]
            a[k] = a[i]
            i = i - 1
        else
            a[k] = b[j]
            j = j - 1
        k = k - 1
```

> [!worked] [1, 3, 5, _, _, _] with [2, 4, 6]
> From the back: 5 against 6, 6 goes to place 5. 5 against 4, 5 goes to place 4. 3 against 4, 4 goes to place 3. 3 against 2, 3 goes to place 2. 1 against 2, 2 goes to place 1. b is used up, and 1 is already at place 0: [1, 2, 3, 4, 5, 6] in 5 comparisons, where step 1 slid 3 times. With [4, 5, 6, _, _, _] and [1, 2, 3] the front merge would write 1 on top of 4 at place 0, and lose it.

> [!mistakes]
> - Merging in place from the front: it overwrites items of a not yet read.
> - Looping while i >= 0 instead of while j >= 0: the rest of b is left unplaced.
> - Taking the item of b on a tie in a sort: equal items swap their order.

## Merge sort

The task: sort a list of n numbers with about n log2 n comparisons.

The slow way is insertion sort: take each item and slide it back past the bigger ones. A list in reverse order is the worst, with 1 + 2 + ... + (n − 1) = n(n − 1) / 2 comparisons: 45, 4,950 and 499,500 for 10, 100 and 1,000 items, and 4,999,950,000 for 100,000:

```pseudo
function insertion_sort(a)                      // n (n - 1) / 2 comparisons at worst
    for i = 1 to n - 1
        x = a[i]
        j = i - 1
        while j >= 0 and a[j] > x
            a[j + 1] = a[j]
            j = j - 1
        a[j + 1] = x
```

A list of one item, or none, is sorted: the base case. Any other list is cut into two halves, each sorted the same way, and the halves are merged with the loop above. A merge takes at most one comparison per item, the halving is about log2 n levels deep, and every level merges n items in all: about n log2 n comparisons, 1,536,422 for a shuffled list of 100,000. A tie takes the left item, so equal items keep their order:

```pseudo
function merge_sort(a)                          // about n log2(n) comparisons
    if length(a) <= 1
        return a
    middle = length(a) div 2
    left = merge_sort(a[0 .. middle - 1])
    right = merge_sort(a[middle .. end])
    return merge_front(left, length(left), right, length(right))
```

> [!worked] [5, 2, 4, 6, 1, 3]
> The halves [5, 2, 4] and [6, 1, 3]. [2, 4] takes 1 comparison and merging [5] into it 2; [1, 3] takes 1 and merging [6] into it 2; the last merge, [2, 4, 5] with [1, 3, 6], takes 5. In all 11 comparisons, for the list [1, 2, 3, 4, 5, 6].

> [!mistakes]
> - A base case of only one item: an empty list never stops.
> - Using < in the merge: the sort is no longer stable.
> - Forgetting that the merges build lists: about n items of extra memory.

## Kth Smallest Element

The task: the kth smallest value of a list, k counted from 1, every copy of a repeated value counting on its own.

The slow way removes the smallest value k times; the last one removed is the answer. Every search looks at everything left, about k × n looks, 3,750,000,000 for n = 100,000 and k = n / 2:

```pseudo
function kth_by_removing(a, k)                  // about k * n looks
    repeat k times
        best = index of the smallest of a
        value = a[best]
        remove a[best]
    return value
```

Sort the list: the kth smallest value is at place k − 1, whatever k is. Sorting costs about n log2 n, which beats k × n whenever k is above log2 n:

```pseudo
function kth_smallest(a, k)                     // O(n log n)
    b = sorted copy of a
    return b[k - 1]
```

> [!worked] [7, 10, 4, 3, 20, 15], k = 3
> Removing: 5 + 4 + 3 = 12 looks. Sorted: 3, 4, 7, 10, 15, 20, and place 2 holds 7. For [2, 2, 1, 3] and k = 3 the sorted list is 1, 2, 2, 3 and the answer is 2.

> [!mistakes]
> - Place k instead of place k − 1.
> - Sorting the caller's list in place, when a copy is wanted.
> - Dropping repeated values: a repeated value counts once for each copy.

## Chocolate Distribution

The task: packets hold different numbers of chocolates, m students get one each; return the smallest possible difference between the biggest and the smallest packet given out, or −1 when there are fewer packets than students.

The slow way tries every choice of m packets, C(n, m) of them: 35 for 7 packets and 3 students, and more than the atoms in the universe for n = 100,000 and m = 50,000:

```pseudo
function chocolate_all(packets, m)              // C(n, m) choices
    best = infinity
    for each choice of m packets
        best = min(best, biggest of the choice - smallest of the choice)
    return best
```

Take any choice with smallest packet s and biggest t. Every packet of the list between s and t could be given out without widening the gap, and there are at least m of them, so m neighbours in the sorted list do at least as well. The best choice is a window of m neighbours of the sorted list:

```pseudo
function chocolate(packets, m)                  // O(n log n)
    if m > length(packets)
        return -1
    b = sorted copy of packets
    best = infinity
    for i = 0 to length(b) - m                  // n - m + 1 windows
        best = min(best, b[i + m - 1] - b[i])
    return best
```

> [!worked] [7, 3, 2, 4, 9, 12, 56], 3 students
> Sorted: 2, 3, 4, 7, 9, 12, 56. The windows of 3 have the gaps 2, 4, 5, 5 and 47. The smallest is 2, for the packets 2, 3 and 4.

> [!mistakes]
> - Looking at windows of the unsorted list.
> - Running the last windows off the end: there are n − m + 1 windows.
> - Forgetting the case m > n, which has no answer.

## MaxMod

The task: the biggest a[i] mod a[j] over all pairs of different places, for values that are at least 1; one value gives 0.

The slow way tries every pair, n × (n − 1) of them: 9,999,900,000 for 100,000 values:

```pseudo
function maxmod_pairs(a)                        // n * (n - 1) pairs
    best = 0
    for i = 0 to n - 1
        for j = 0 to n - 1
            if i != j
                best = max(best, a[i] mod a[j])
    return best
```

Let M be the biggest value and s the biggest value below M. The pair (s, M) gives s mod M = s. No pair beats it: x mod M is x, at most s, or 0 for x = M, and x mod y for y below M is below y, which is at most s. With all values equal the answer is 0. So the answer is the second biggest distinct value, and only the two biggest matter, so one pass keeps them:

```pseudo
function maxmod(a)                              // O(n), no sort
    top = 0
    second = 0
    for each x in a
        if x > top
            second = top
            top = x
        else if x > second and x < top
            second = x
    return second
```

> [!worked] [10, 3, 10, 6]
> The distinct values are 3, 6, 10, and the answer is 6 (6 mod 10). The second from the end of the sorted list, [3, 6, 10, 10], is 10: wrong, which is why the values must be distinct.

> [!mistakes]
> - The second from the end of the sorted list, with repeated values.
> - Starting top and second at values that can be above the data.
> - Updating second with a value equal to top.

## Wave Array

The task: rearrange a list so that a0 ≥ a1 ≤ a2 ≥ a3 ≤ ..., and return the smallest such list in dictionary order.

The slow way tries every order of the values and keeps the smallest wave: 24 orders for 4 values, 5 of them waves, and for 20 values 2,432,902,008,176,640,000 orders:

```pseudo
function wave_all(values)                       // n! orders
    best = none
    for each order of values
        if order is a wave and (best is none or order comes before best)
            best = order
    return best
```

The smallest value cannot go first: a0 ≥ a1 puts the smaller value at place 1, so the smallest goes to place 1 and the next smallest to place 0. The same argument holds for each pair of places. So sort, and swap each pair of neighbours; an odd one out stays last:

```pseudo
function wave_array(nums)                       // O(n log n)
    b = sorted copy of nums
    for i = 0 to length(b) - 2 step 2
        swap b[i] and b[i + 1]
    return b
```

> [!worked] [1, 2, 3, 4]
> Of the 24 orders, 5 are waves: [2, 1, 4, 3], [3, 1, 4, 2], [3, 2, 4, 1], [4, 1, 3, 2], [4, 2, 3, 1]. The smallest is [2, 1, 4, 3], which is the sorted list with places 0 and 1, and 2 and 3, swapped.

> [!mistakes]
> - Sorting in descending order instead of swapping ascending pairs.
> - Swapping the last value with a place that is not there.
> - Changing the caller's list.

## Array with consecutive elements

The task: are the values all different and, in some order, a run of consecutive whole numbers like 4, 5, 6, 7?

The slow way looks in the list for each of m, m + 1, ..., m + n − 1, where m is the smallest value, and says no at the first that is missing. Each look goes through the list: up to n² looks, 10,000,000,000 for 100,000 values:

```pseudo
function is_run_searching(a)                    // up to n * n looks
    m = smallest of a
    for k = 0 to n - 1
        if m + k is not in a
            return false
    return true
```

A run of n different numbers spans exactly n values, so its biggest minus its smallest is n − 1. A list that spans n values and has no repeat has to fill every value in between, so those two checks are enough, and a set counts the different values. (After a sort, the same fact reads: each value is exactly 1 more than the one before it.)

```pseudo
function is_run(a)                              // O(n), no sort
    spans_n = (biggest of a) - (smallest of a) + 1 == n
    no_repeat = number of different values in a == n
    return spans_n and no_repeat
```

> [!worked] [5, 2, 3, 4], [1, 2, 4], [1, 3, 3, 4]
> The first sorts to 2, 3, 4, 5: true. The second misses 3: spans 4 values for 3 items, false. The third spans 4 values for 4 items, but 3 repeats, so the second check is what makes it false.

> [!mistakes]
> - Only the span check: [1, 3, 3, 4] passes it.
> - Only the repeat check: [1, 2, 4] has no repeat.
> - Sorting when the ends and a set are enough.

## A recipe

1. **Write the slow way and count what it looks at:** every pair, every choice, every order, every slide.
2. **Ask what a sorted list gives for free:** the smallest at the front, the biggest at the back, the neighbours next to each other, a value at a known place.
3. **Sort, and read it off:** a place, a window, a swap of neighbours, a neighbour test.
4. **Ask whether the whole sort is needed:** if only the ends or the two biggest matter, one pass does it in O(n).
5. **Check the fast version against the slow one** on many small random lists, with repeated values in them.
6. **When two sorted lists are given, merge them:** do not sort their join again.

```mermaid
flowchart TD
  Q["A question about<br>a list of numbers"] --> S{"Is the list<br>already sorted?"}
  S -->|"two sorted lists"| M["Merge them:<br>compare the fronts"]
  S -->|"no"| E{"Do only the ends or<br>the two biggest matter?"}
  E -->|"yes"| P["One pass: keep the<br>few values that matter"]
  E -->|"no"| T["Sort, then read a place,<br>a window or the neighbours"]
```
Figure: Merge, one pass, or sort and read.

> [!model] Two piles of cards, each sorted with the smallest on top. The smallest card of all is on top of one of the piles, so you only ever compare the two tops, and every comparison puts a card into its final place; when one pile is empty the other goes across as it is. Merge sort is that merge applied to halves of halves. A sorted list is the same idea at rest: its structure answers the question, as long as you ask which part of it the answer uses.

> [!say] "To merge two sorted lists I compare the two fronts and take the smaller, so at most m plus n minus 1 comparisons, and in place I fill from the back of the first list, where the room is. Merge sort sorts the halves and merges them, n log n comparisons and stable if a tie takes the left item. For the kth smallest I sort and read place k minus 1, for the closest m values I slide a window of m over the sorted list, and when only the two biggest or the ends matter I do one pass instead of the sort."

## Key terms

- **Merge:** combining two sorted lists into one sorted list by comparing their front items and taking the smaller.
- **Run:** a stretch of a list that is already in order; a list of one item is a run, and a merge joins two runs into a longer one.
- **Merge sort:** sorting by cutting a list into halves, sorting each half the same way, and merging.
- **Stable sort:** a sort that keeps equal items in the order they had.
- **In place:** using no extra list of the size of the input, only a few variables.
- **Window:** m items next to each other in a list, which slides along it one place at a time.
- **Distinct values:** the values with repeats counted once.
- **Quickselect:** finding the kth smallest value by partitioning around a pivot and working on one side only.

## Interview questions

### Merge two sorted arrays, where the first has room for the second at its end. {basic}

Fill from the back: pointers on the last real item of a, on the last item of b, and on the last place of a; put the bigger one in that place and move on. The place stays ahead of the item being read, so nothing is overwritten, and once b is used up the rest of a is already in place. O(m + n) time and O(1) extra space.

### How does merge sort work, what does it cost, and is it stable? {basic}

A list of one item is sorted; otherwise sort the two halves and merge them. The merge takes at most one comparison per item and the halving is log2 n levels deep with n items on every level, so about n log2 n comparisons and O(n) extra memory. It is stable if a tie takes the left item.

### Find the kth smallest element of an array. {tricky}

Sort and read place k − 1: O(n log n). If k is tiny, taking the minimum k times is O(k n). A partition-based quickselect is O(n) on average and O(n²) in the worst case.

### Give n packets to students, one each, so that the biggest minus the smallest packet is as small as possible. {scenario}

Sort the sizes. The best choice is m neighbours, so slide a window of m over the sorted list and take the smallest sorted[i + m − 1] − sorted[i]. O(n log n), and −1 if m is larger than n.

### Do you always have to sort to answer a question about order? {tricky}

No. Ask what part of the sorted list the answer uses. If it is the two biggest values (MaxMod) or the smallest and the biggest (a run of consecutive numbers), one pass that keeps those values gives O(n), against O(n log n) for the sort.

> [!cheat]
> - Merge: compare the fronts, take the smaller; at most m + n − 1 comparisons; in place, fill from the back with while j >= 0.
> - Merge sort: halves, merged; n log2 n; stable if a tie takes the left item; base case length <= 1.
> - Kth smallest: sort, place k − 1. Closest m values: sort, windows of m (n − m + 1 of them, −1 if m > n).
> - MaxMod: the second biggest distinct value, one pass. Wave: sort, swap pairs. Run: max − min + 1 == n and no repeat.
> - Recipe: slow way, what a sorted list gives, sort and read, is the sort needed, check.

**Further reading:** Wikipedia, "Merge algorithm" · Wikipedia, "Merge sort" · Wikipedia, "Insertion sort" · Wikipedia, "Selection algorithm" · Python documentation, "Sorting Techniques" · MDN, "Array.prototype.sort()"
