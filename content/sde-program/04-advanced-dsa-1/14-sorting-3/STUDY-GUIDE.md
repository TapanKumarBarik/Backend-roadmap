# Sorting 3
*quick sort and its choices, counting sort, the shortest stretch to sort, the pairing totals and Sum the Difference*

> [!oneline] Quick sort partitions a list around a pivot, with the smaller values before it, the rest after it and the pivot in its final place, and sorts the two sides the same way: a partition is n − 1 comparisons and needs no second list. It is the sort where the choices matter, and each fixed choice has a bad list: with the last item as the pivot a sorted list of 100,000 costs 4,999,950,000 comparisons and 100,000 levels, the middle item fixes the sorted lists, three parts (smaller, equal, bigger, the Dutch national flag of lecture 17) fix equal values, and a random pivot leaves no bad list, with about 2 million comparisons and at most 12 levels when the smaller side is sorted first and the bigger side is looped on. Counting sort needs no comparisons for whole numbers from 0 to k − 1: n + k steps. The shortest stretch whose sorting sorts a list is found from the left with the running maximum and from the right with the running minimum, in 2n steps. The biggest total of the pair differences of an even list pairs the two ends of the sorted list, the smallest pairs neighbours; and the item at sorted place i is the biggest of 2^i choices and the smallest of 2^(n − 1 − i), so Sum the Difference adds a[i] (2^i − 2^(n − 1 − i)). Every section below goes in the same order: the slow way and its cost, the observation that removes the waste, and the finished version last.

## QuickSort

The task: sort a list of up to 100,000 values by partitioning around a pivot, where the tests include sorted, reversed, all equal and ten-value lists.

One partition takes the last item as the pivot and walks along the others: an item smaller than the pivot is swapped to place i, where the next smaller item goes, and at the end the pivot is swapped into place i. Everything before it is smaller, everything after it is not, and the pivot is in its final place: n − 1 comparisons, in place:

```pseudo
function partition_last(a, lo, hi)              // n - 1 comparisons, in place
    pivot = a[hi]
    i = lo
    for j = lo to hi - 1
        if a[j] < pivot
            swap a[i] and a[j]
            i = i + 1
    swap a[i] and a[hi]
    return i
```

Quick sort partitions and sorts the two sides the same way, each on its own range; a range of 0 or 1 items is sorted. With the last item as the pivot a shuffled list of 1,000 takes 9,998 comparisons, but a sorted list leaves one side empty every time: n (n − 1) / 2 comparisons and n levels, 4,999,950,000 and 100,000 levels for 100,000 values:

```pseudo
function quicksort_last(a, lo, hi)              // n log2(n), or n * n / 2 if sorted
    if lo >= hi: return
    i = partition_last(a, lo, hi)
    quicksort_last(a, lo, i - 1)
    quicksort_last(a, i + 1, hi)
```

Take the middle item as the pivot instead: swap it to the end and partition as before. Sorted and reversed lists now split in half (1,468,946 comparisons for 100,000 sorted values, 17 levels), but equal values are as bad as ever, since no value is smaller than an equal pivot:

```pseudo
function quicksort_middle(a, lo, hi)            // fine if sorted, not if all equal
    if lo >= hi: return
    swap a[(lo + hi) div 2] and a[hi]
    i = partition_last(a, lo, hi)
    quicksort_middle(a, lo, i - 1)
    quicksort_middle(a, i + 1, hi)
```

Split into three parts, smaller, equal and bigger than the pivot, which is the sort of 0s, 1s and 2s of lecture 17 with the pivot in the place of 1. The equal items are in their final places and are never looked at again, so 100,000 equal values take 100,000 comparisons:

```pseudo
function quicksort_three(a, lo, hi)             // equal values are looked at once
    if lo >= hi: return
    pivot = a[(lo + hi) div 2]
    lt = lo
    i = lo
    gt = hi
    while i <= gt
        if a[i] < pivot
            swap a[lt] and a[i]
            lt = lt + 1
            i = i + 1
        else if a[i] > pivot
            swap a[i] and a[gt]
            gt = gt - 1
        else
            i = i + 1
    quicksort_three(a, lo, lt - 1)
    quicksort_three(a, gt + 1, hi)
```

Any fixed rule for the pivot has a list that breaks it, so choose the pivot at random: the expected number of comparisons is about 1.39 n log2(n) for every list. And call on the smaller side only, looping on the bigger one, so the recursion is at most log2(n) deep however the pivots fall:

```pseudo
function quicksort(a, lo, hi)                   // about n log2(n) expected, any list
    while lo < hi
        pivot = a[lo + random below (hi - lo + 1)]
        (lt, gt) = three-way partition of a[lo .. hi] around pivot
        if lt - lo < hi - gt
            quicksort(a, lo, lt - 1)            // the smaller side by a call
            lo = gt + 1
        else
            quicksort(a, gt + 1, hi)
            hi = lt - 1                         // the bigger side by the loop
```

> [!worked] [5, 2, 8, 1, 9, 3, 7, 4]
> The partition around 4 gives [2, 1, 3, 4, 9, 8, 7, 5]: 4 is at place 3 with 3 values before it and 4 after it. For [1, ..., 8] the pivot 8 ends at place 7 with 7 values on one side and none on the other, and for eight 4s, with a two-part partition, the pivot ends at place 0 with 0 and 7. With a random pivot and three parts, 100,000 values take at most about 2.2 million comparisons whatever their order, and the recursion is at most 12 levels deep.

> [!mistakes]
> - A fixed first or last pivot: a sorted list costs n² / 2.
> - Two parts when values repeat: equal values cost n² / 2.
> - Calling on the bigger side first: the stack can be n deep.

## Counting sort

The task: sort whole numbers from 0 to k − 1, for small k, without comparing.

A comparison sort needs about n log2(n) comparisons at the least: 1.66 million for 100,000 values. But when the values are whole numbers in a small range, count how many times each value occurs and write each out as many times as it was counted: n steps to count and k + n to write out, 201,000 steps for 100,000 values below 1,000:

```pseudo
function counting_sort(a, k)                    // n + k steps, no comparisons
    counts = k counters, all 0
    for each x in a
        counts[x] = counts[x] + 1
    out = empty list
    for value = 0 to k - 1
        append value to out, counts[value] times
    return out
```

> [!worked] [3, 0, 2, 3, 1, 0, 3]
> The counters for 0, 1, 2, 3 are 2, 1, 1, 3: written out, [0, 0, 1, 2, 3, 3, 3]. A range of a billion values would need a billion counters, so it is only good while k is not much bigger than n; radix sort uses it one digit at a time for bigger numbers.

> [!mistakes]
> - A large range of values: k counters for a huge k.
> - Negative values or values from k up: they are not indexes.
> - Using it for items that are not whole numbers.

## Maximum Unsorted Subarray

The task: find the shortest stretch nums[start .. end] such that sorting only that stretch sorts the whole list; return [start, end], or [-1] when the list is in order. Equal values are in order.

The slow way tries every stretch, shortest first: sort a copy of it into the list and look at whether the whole list is in order. That is up to n (n − 1) / 2 stretches, each sorted: 4,999,950,000 stretches for 100,000 values:

```pseudo
function shortest_by_trying(a)                  // n * n / 2 stretches, each sorted
    if a is in order: return [-1]
    for length = 2 to n
        for lo = 0 to n - length
            hi = lo + length - 1
            b = a with a[lo .. hi] sorted
            if b is in order: return [lo, hi]
```

The items before the unsorted stretch are already where they belong in the sorted list, and so are the items after it. So the stretch begins at the first place where the list and its sorted copy differ and ends at the last: one sort, n log2(n):

```pseudo
function shortest_sorted_copy(a)                // O(n log n)
    ordered = sorted copy of a
    first = first place where a differs from ordered
    last = last place where a differs from ordered
    if there is none: return [-1]
    return [first, last]
```

An item is out of place when a bigger item stands before it or a smaller one after it. Walk from the left with the biggest value so far: the last item below it is the end. Walk from the right with the smallest so far: the last item above it, counting from the right, is the start. The tests are strict, since an equal value is in order:

```pseudo
function shortest_two_passes(a)                 // O(n), no sort, no extra list
    end = -1
    biggest = a[0]
    for i = 1 to n - 1
        if a[i] < biggest: end = i
        else: biggest = a[i]
    if end == -1: return [-1]
    start = 0
    smallest = a[n - 1]
    for i = n - 2 down to 0
        if a[i] > smallest: start = i
        else: smallest = a[i]
    return [start, end]
```

> [!worked] [1, 5, 3, 4, 2, 6]
> From the left the biggest so far is 1, 5, and then 3, 4 and 2 are below it: the end is place 4 (the 6 is above it). From the right the smallest so far is 6, 2, and then 4, 3 and 5 are above it: the start is place 1. The stretch is [1, 4], and the 1 and the 6 are in place. For [1, 3, 3, 2, 2, 5] it is [1, 4].

> [!mistakes]
> - A non-strict test: [2, 2, 2] would get a stretch.
> - The stretch between the first and last descent: [1, 3, 2, 2, 2] ends at the last place.
> - Walking from the left only.

## Maximum & Minimum Magic

The task: an even list is split into pairs; a pair is worth the difference of its two items, and the magic of a splitting is the total. Return the biggest and the smallest magic, each modulo 10^9 + 7.

The slow way tries every splitting into pairs: take the first item, pair it with each of the others, and split the rest the same way. The ways are 1 × 3 × 5 × ... × (n − 1): 105 for 8 items, 654,729,075 for 20:

```pseudo
function best_pairings(a)                       // (n - 1) * (n - 3) * ... * 1 ways
    biggest = none
    smallest = none
    pair_up(a, 0)                               // tries each partner of the first item
    return [biggest, smallest]
```

Write the total as the sum of the bigger item of each pair minus the sum of the smaller item of each pair. The bigger items cannot add up to more than the top half of the sorted list, nor the smaller ones to less than the bottom half, and pairing place i with place n − 1 − i achieves both. The smallest total pairs neighbours of the sorted list, since a pair with an item between its two can be regrouped to make the total smaller:

```pseudo
function magic(a)                               // O(n log n)
    ordered = sorted copy of a
    half = n div 2
    biggest = sum(ordered[half .. n - 1]) - sum(ordered[0 .. half - 1])
    smallest = 0
    for k = 0 to n - 2 step 2
        smallest = smallest + ordered[k + 1] - ordered[k]
    return [biggest mod 1000000007, smallest mod 1000000007]
```

> [!worked] [3, 5, 1, 4]
> The three splittings give 5, 3 and 5. Sorted, 1, 3, 4, 5: biggest (4 + 5) − (1 + 3) = 5, smallest (3 − 1) + (5 − 4) = 3. For 1 to 100,000 the biggest is 50,000² = 2,500,000,000, above the modulus, and the smallest 50,000; the smallest never passes 10^9, since its gaps do not overlap.

> [!mistakes]
> - Pairing neighbours for the biggest and the ends for the smallest.
> - Pairing places 1 and 2, 3 and 4 for the neighbours.
> - No modulus on the biggest total.

## Sum the Difference

The task: for every non-empty choice of items of the list, take its biggest item minus its smallest, and return the sum over all the choices, modulo 10^9 + 7.

The slow way goes through every non-empty choice with a bitmask: 2^n − 1 choices, 1,048,575 for 20 items, and impossible for 100,000:

```pseudo
function sum_by_masks(a)                        // 2^n - 1 choices
    total = 0
    for mask = 1 to 2^n - 1
        chosen = the items a[k] with bit k of mask set
        total = total + max(chosen) - min(chosen)
    return total
```

Sort the list. In a choice, the biggest is the item at the highest sorted place and the smallest the one at the lowest (equal items are told apart by their place). The item at sorted place i is the biggest of the choices that take it and any of the i items below: 2^i of them, and the smallest of the choices that take it and any of the n − 1 − i items above: 2^(n − 1 − i). So it adds a[i] 2^i and takes away a[i] 2^(n − 1 − i):

```pseudo
function sum_difference(a)                      // O(n log n)
    ordered = sorted copy of a
    powers[0] = 1
    for k = 1 to n - 1
        powers[k] = powers[k - 1] * 2 mod 1000000007
    total = 0
    for i = 0 to n - 1
        total = total + ordered[i] * (powers[i] - powers[n - 1 - i])
    return total mod 1000000007           // not negative
```

> [!worked] [4, 1, 7, 2]
> Sorted: 1, 2, 4, 7. The sum is 1 (1 − 8) + 2 (2 − 4) + 4 (4 − 2) + 7 (8 − 1) = −7 − 4 + 8 + 49 = 46, which is what the 15 choices give. For [1, 2, 3] it is −3 + 0 + 9 = 6.

> [!mistakes]
> - The unsorted places for the powers.
> - A negative total without the modulus.
> - Building the powers by a call to a power function for each item: one pass is enough.

## A recipe

1. **Write the slow way and count what it looks at:** every stretch, every pairing, every choice, a sort that goes quadratic.
2. **For a sort: try your pivot rule on four lists:** sorted, reversed, all equal and shuffled. Each rule that has a bad list is a rule someone can break.
3. **Fix one bad list at a time:** the middle item for sorted lists, three parts for equal values, a random pivot for the rest, the smaller side first for the stack.
4. **Is the range small?** For whole numbers from 0 to k − 1 with k about n or less, count instead of comparing.
5. **What does a sorted list give?** The ends (for the biggest and the smallest), the neighbours (for the smallest gaps), and the count of choices by place (for totals over all choices).
6. **Check the fast version against the slow one** on many small random lists, with repeated values in them.

```mermaid
flowchart TD
  Q["A sorting problem"] --> R{"Small whole numbers,<br>range about n?"}
  R -->|"yes"| C["Counting sort: n + k"]
  R -->|"no"| S{"Stable, or no<br>extra memory?"}
  S -->|"stable"| M["Merge sort"]
  S -->|"in place"| P["Quick sort"]
  P --> P1["Random pivot"]
  P1 --> P2["Three parts for repeats"]
  P2 --> P3["Smaller side first"]
```
Figure: Choosing a sort, and the choices inside quick sort.

> [!model] A teacher with no tape measure puts a class in order by height: she picks one child as the reference, everyone else stands back to back with the reference, the shorter ones go left and the rest go right, and now the reference is exactly where they belong. Then she does the same in each group. The sorting is fast when the reference splits a group evenly, and slow when it is always the shortest or the tallest child, so the rule for picking the reference is the whole art.

> [!say] "Quick sort partitions around a pivot in n minus 1 comparisons and sorts the two sides the same way. A fixed pivot has a bad list, a sorted one for the first or last item, so I pick the pivot at random, split into smaller, equal and bigger so that equal values are done, and recurse on the smaller side first, which keeps the stack at log n and the comparisons at about n log n for every list. For whole numbers in a small range I count instead. For the unsorted stretch I walk from both ends with the running maximum and minimum, and for the pairings I sort and pair the ends for the biggest and neighbours for the smallest."

## Key terms

- **Pivot:** the value a partition is made around: smaller values go before it, the rest after it.
- **Partition:** rearranging a range of a list around a pivot, in one pass and in place.
- **Quick sort:** sorting by partitioning around a pivot and sorting the two sides the same way.
- **Three-way partition:** a partition into smaller than, equal to and bigger than the pivot, also called the Dutch national flag.
- **Quickselect:** finding the kth smallest value by partitioning and following only the side that holds place k.
- **Counting sort:** sorting whole numbers in a small range by counting how many times each occurs; no comparisons.
- **Stable sort:** a sort that keeps equal items in the order they had; quick sort is usually not stable.
- **Running maximum:** the biggest value seen so far while walking along a list.

## Interview questions

### Explain quick sort, and what its worst case is. {basic}

Pick a pivot, partition the list into the values smaller than the pivot, equal to it and bigger, and sort the smaller and the bigger part the same way. A partition is n − 1 comparisons and in place. On average it is about 1.39 n log2(n) comparisons. The worst case is O(n²): the pivot is always the smallest or biggest value of its range, which happens for a sorted list with the first or last item as the pivot, and for equal values with a two-part partition.

### How do you avoid the worst case of quick sort? {tricky}

Choose the pivot at random (or median of three, with a fallback), split into three parts so that equal values are never looked at again, and call on the smaller side first and loop on the bigger one, so the stack is at most log2(n) deep. A fixed pivot rule has a list that breaks it.

### Quick sort or merge sort? {scenario}

Merge sort is stable, always n log2(n), and good for linked lists and files, but it needs O(n) extra memory. Quick sort is in place and often faster in practice on arrays, but it is not stable and needs a good pivot. A stable sort is chosen when equal items must keep their order.

### Sort an array of numbers from 0 to k − 1 in O(n + k). {basic}

Counting sort: count the occurrences of each value in an array of k counters, then write each value out as many times as it was counted. It does not compare, so the n log2(n) bound for comparison sorts does not apply; it is only good when k is not much bigger than n.

### Find the smallest subarray that, if sorted, sorts the whole array. {tricky}

Walk from the left with the running maximum: the last item below it is the end. Walk from the right with the running minimum: the last item above it, counting from the right, is the start. O(n) time and O(1) memory, with strict comparisons so that equal values are in order. Or compare with a sorted copy: the first and last places that differ, O(n log n).

### Pair up the numbers of an even list to make the total of the differences as big or as small as possible. {scenario}

Sort. The biggest total is the top half minus the bottom half (pair the two ends); the smallest is the sum of the gaps between neighbours at places 0 and 1, 2 and 3, and so on. O(n log n).

> [!cheat]
> - Partition: n − 1 comparisons, in place, the pivot in its final place; quick sort = partition + the two sides.
> - Quick sort choices: random pivot, three parts (smaller, equal, bigger), smaller side first; about 1.39 n log2(n) expected.
> - Counting sort: n + k, no comparisons, whole numbers 0 .. k − 1.
> - Unsorted stretch: from the left the last item below the running max, from the right the last above the running min; strict.
> - Pairing totals: biggest = top half − bottom half; smallest = neighbours at 0-1, 2-3, ...; modulo 10^9 + 7.
> - Sum the Difference: sorted, a[i] (2^i − 2^(n − 1 − i)), modulo.

**Further reading:** Wikipedia, "Quicksort" · Wikipedia, "Dutch national flag problem" · Wikipedia, "Counting sort" · Wikipedia, "Merge sort"
