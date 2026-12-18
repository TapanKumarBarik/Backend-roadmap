# Binary Search 1
*halving a sorted list: the first place not smaller, the range of a value, the single item of pairs, a peak and a sorted matrix*

> [!oneline] A binary search throws half of a sorted list away with every look, so n items take at most about log2(n) + 1 looks: 17 for 100,000 and 30 for a billion. Its most useful form finds the first place where a yes/no question turns from no to yes, with lo = 0, hi = n and the loop "while lo < hi"; insert position, the first and last place of a value, the single item of pairs, a peak and a sorted matrix all use it.

## Binary Search

The task: a sorted list and a target. Return the place of the target, or -1.

The slow way reads from the left and stops as soon as an item is bigger than the target. For 100,000 items the last item takes 100,000 looks.

```pseudo
function find_scan(a, target)                   // n looks at the worst
    for i = 0 to n - 1
        if a[i] = target: return i
        if a[i] > target: return -1
    return -1
```

The list is sorted, so one look at the middle answers three questions. If the middle item is the target, stop. If it is smaller, everything up to it is too small: throw it away. If it is bigger, everything from it on is too big. lo and hi are the first and last places that are still possible, both included.

```pseudo
function find_halving(a, target)                // log2(n) + 1 looks at the worst
    lo = 0
    hi = n - 1
    while lo <= hi
        mid = (lo + hi) div 2
        if a[mid] = target: return mid
        if a[mid] < target
            lo = mid + 1
        else
            hi = mid - 1
    return -1
```

> [!worked] [2, 5, 8, 12, 16, 23, 38, 56, 72, 91], target 23
> The looks are at places 4 (16: smaller, lo = 5), 7 (56: bigger, hi = 6) and 5 (23: found): 3 looks, where reading from the left takes 6. For 100,000 items the worst case is 17 looks, and the number is floor(log2(n)) + 1: 4 for 10, 10 for 1,000, 20 for a million, 30 for a billion.

> [!mistakes]
> - lo = mid instead of mid + 1: the range may not shrink, and the loop never ends.
> - Using it on a list that is not sorted: the throw-away is only right when everything to the right of the middle is at least as big.
> - Believing it is always faster: a target at the front takes 1 look by reading and 16 by halving. It wins on the worst case.

## Sorted Insert Position

The task: return the place where the target is, or where it would be inserted to keep the list sorted.

The answer is the place of the first item that is not smaller than the target, or n if there is none. The slow way walks from the left to find it: 100,000 looks for an insert position at the end.

```pseudo
function insert_scan(a, target)                 // n looks
    for i = 0 to n - 1
        if a[i] >= target: return i
    return n
```

Write next to each item the answer to "is it not smaller than the target?". In a sorted list the answers are some "no" items and then some "yes" items, so the answer to the problem is the turning point, and halving finds it. If the middle answer is yes, the turn is at the middle or before it (hi = mid). If no, it is after the middle (lo = mid + 1). hi starts at n, one past the last place, because "every item is smaller" puts the turn at the end, and the loop is "while lo < hi".

```pseudo
function insert_position(a, target)             // log2(n) + 1 looks
    lo = 0
    hi = n
    while lo < hi
        mid = (lo + hi) div 2
        if a[mid] >= target
            hi = mid
        else
            lo = mid + 1
    return lo
```

> [!worked] [1, 3, 5, 6]
> Target 5: the middle place 2 holds 5, yes, so hi = 2; place 1 holds 3, no, so lo = 2: the answer is 2. Target 7: places 2 and 3 both say no, so lo reaches 4, the end. Target 0: three yeses, so hi falls to 0.

> [!mistakes]
> - hi = n - 1: the search can never say "after every item".
> - hi = mid - 1 after a yes: it throws away a place that may be the answer.
> - Stopping at an item equal to the target: with repeats it is not the first one.

## Search for a Range

The task: a sorted list may repeat a value. Return the first and the last place of the target, or [-1, -1].

The slow way walks the whole list and notes the first and the last place the target is seen: n looks, always.

```pseudo
function range_scan(a, target)                  // n looks, always
    first = -1
    last = -1
    for i = 0 to n - 1
        if a[i] = target
            if first = -1: first = i
            last = i
    return [first, last]
```

The first place is the first place not smaller than the target, which the insert position found. The last place is just before the first place bigger than the target. Two halvings, and one check that the target is there at all.

```pseudo
function first_not_smaller(a, x)                // the halving of Sorted Insert Position
    lo = 0
    hi = n
    while lo < hi
        mid = (lo + hi) div 2
        if a[mid] >= x: hi = mid else lo = mid + 1
    return lo

function first_bigger(a, x)                     // the same loop with > in place of >=
    lo = 0
    hi = n
    while lo < hi
        mid = (lo + hi) div 2
        if a[mid] > x: hi = mid else lo = mid + 1
    return lo

function search_range(a, target)                // 2 * (log2(n) + 1) looks
    first = first_not_smaller(a, target)
    if first = n or a[first] != target: return [-1, -1]
    return [first, first_bigger(a, target) - 1]
```

> [!worked] [5, 7, 7, 8, 8, 10]
> The first place not smaller than 8 is 3 and the first place bigger than 8 is 5, so the range is [3, 4]. For 6, the first place not smaller is 1, where a[1] is 7, not 6: [-1, -1]. For 100,000 items the range of one value takes 34 looks, not 100,000. The second loop is not "target + 1": that only works for whole numbers.

> [!mistakes]
> - Returning first without checking that a[first] is the target.
> - Using target + 1 for decimals or strings: the next value is not x + 1.
> - One loop that stops at any place equal to the target: it finds some place of the range, not its ends.

## Single Element in Sorted Array

The task: a sorted list holds every value twice except one. Return it. The list has an odd number of items.

The slow way walks the pairs of places (0, 1), (2, 3), ... and stops at the first pair that does not match: n / 2 looks, 35,001 for 99,999 items with the single item at place 70,000.

```pseudo
function single_scan(a)                         // about n / 2 looks
    for i = 0 to n - 2 step 2
        if a[i] != a[i + 1]: return a[i]
    return a[n - 1]
```

Before the single item every pair starts on an even place and matches. After it everything is shifted by one place, so the pairs that start on an even place do not match. Number the pairs 0, 1, 2, ...: pair k is the places 2k and 2k + 1. The answers to "does pair k match?" are yes, yes, ..., no, no, and the single item is where they turn. If pair mid matches, the single item is after it; if not, it is in this pair or before. The last pair is the last place on its own and counts as "no".

```pseudo
function single_halving(a)                      // log2(n) looks
    lo = 0
    hi = (n - 1) div 2
    while lo < hi
        mid = (lo + hi) div 2
        if a[2 * mid] = a[2 * mid + 1]
            lo = mid + 1
        else
            hi = mid
    return a[2 * lo]
```

> [!worked] [1, 1, 2, 3, 3, 4, 4, 8, 8]
> The pairs are 0 to 4. Pair 2 (places 4 and 5) holds 3 and 4: differ, hi = 2. Pair 1 (places 2 and 3) holds 2 and 3: differ, hi = 1. Pair 0 (places 0 and 1) holds 1 and 1: match, lo = 1. The answer is a[2] = 2, after 3 looks. For 99,999 items it takes 16.

> [!mistakes]
> - Halving on places and reading mid + 1 for the partner: the parity of mid decides everything, so halve on the pair number.
> - Running mid past the last pair: with lo < hi and hi = (n - 1) div 2, mid + 1 is always a real place.

## Find a Peak Element

The task: a peak is an item not smaller than the item on each side (an end has one side). Return the place of any peak. The list is not sorted. Every list has a peak: its biggest item.

The slow way walks from the left and returns the first place that is a peak. For 0, 1, 2, ..., 99,999 the only peak is the last place: 100,000 looks.

```pseudo
function peak_scan(a)                           // n looks at the worst
    for i = 0 to n - 1
        left_ok = (i = 0 or a[i - 1] <= a[i])
        right_ok = (i = n - 1 or a[i + 1] <= a[i])
        if left_ok and right_ok: return i
```

Look at the middle item and the one after it. If the middle is smaller, the list is climbing there: walk right, and it either keeps climbing to the end (the end is a peak) or stops at a peak. So a peak is to the right: lo = mid + 1. Otherwise the middle is not below its right neighbour, so a peak is at the middle or to its left: hi = mid. The range keeps this true: the item before lo is smaller than a[lo], and the item after hi is not bigger than a[hi], so the biggest item of the range is a peak of the whole list.

```pseudo
function peak_halving(a)                        // log2(n) looks
    lo = 0
    hi = n - 1
    while lo < hi
        mid = (lo + hi) div 2
        if a[mid] < a[mid + 1]
            lo = mid + 1
        else
            hi = mid
    return lo
```

> [!worked] [1, 3, 20, 4, 1, 0]
> lo = 0, hi = 5, mid = 2: 20 is not smaller than 4, so hi = 2. mid = 1: 3 is smaller than 20, so lo = 2. The peak is at place 2. For 0 to 99,999 it takes 16 looks. In [2, 6, 3, 8, 1] there are two peaks, 6 and 8; either is right.

> [!mistakes]
> - Comparing both neighbours in one test: mid + 1 can be past the end.
> - Expecting the same peak as a scan: the list can have several, and the search finds one.
> - Using it when a peak must be strictly bigger than its neighbours and equal values are allowed: a flat stretch hides the turn.

## Matrix Search

The task: the rows of an n by m matrix are sorted and each row starts with a number bigger than the last number of the row before. Is the target in it?

The slow way looks at every cell: 1,000,000 looks for a 1,000 by 1,000 matrix.

```pseudo
function matrix_scan(rows, target)              // n * m looks
    for each row in rows
        for each x in row
            if x = target: return true
    return false
```

The first numbers of the rows are sorted too: halve over the rows to find the last row whose first number is not bigger than the target, then halve inside that row. That is log2(n) + log2(m) looks. But the condition of the problem says more: read row after row, the matrix is one sorted list of n * m numbers. Search that list, where place k is row k div m and column k mod m, and nothing is copied.

```pseudo
function matrix_search(rows, target)            // log2(n * m) + 1 looks
    lo = 0
    hi = n * m - 1
    while lo <= hi
        mid = (lo + hi) div 2
        x = rows[mid div m][mid mod m]
        if x = target: return true
        if x < target
            lo = mid + 1
        else
            hi = mid - 1
    return false
```

> [!worked] [[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]]
> Read row by row it is 1, 3, 5, 7, 10, 11, 16, 20, 23, 30, 34, 60. For 3 the places looked at are 5 (11), 2 (5), 0 (1) and 1 (3): found after 4 looks. A 1,000 by 1,000 matrix takes 20 looks.

> [!mistakes]
> - Copying the matrix into one list: it costs n * m.
> - Using it when only the rows and the columns are sorted: the matrix is not one sorted list, and the corner walk (O(n + m)) is the right tool.

## Which tool?

| The problem says | Use |
|---|---|
| a value in a sorted list | halving, lo and hi included, while lo <= hi |
| the place where a value goes | the first place not smaller: hi = n, while lo < hi |
| the first and last place of a value, or how many times | first not smaller and first bigger |
| a yes/no question that turns once down the list | halve on it: the first yes |
| a place that must exist in one half | compare the middle with its neighbour |
| a sorted matrix, each row after the last | one halving over n * m places |

## A recipe

1. **Write the slow way and count its looks:** a scan, every cell, every pair.
2. **Find the yes/no question** whose answers run "no, no, ..., yes, yes" down the list. If there is one, the answer is its turning point.
3. **Choose the range with its meaning:** [lo, hi] holds the answer; say whether hi can be one past the end.
4. **Pick the loop to match:** "while lo < hi" with hi = mid for the first yes; "while lo <= hi" with hi = mid - 1 for "is it here?".
5. **Check the ends:** an empty list, one item, a target below everything, above everything, equal to the first and to the last.
6. **Check the fast version against the slow one** on many small random lists with repeated values.

```mermaid
flowchart TD
  Q["A search problem"] --> S{"Sorted, or a<br>yes/no turning point?"}
  S -->|"no"| N["Scan, or sort first"]
  S -->|"yes"| W{"What is wanted?"}
  W -->|"is it here?"| A["lo, hi included<br>while lo <= hi"]
  W -->|"the first yes"| B["hi = n<br>while lo < hi<br>hi = mid on yes"]
  B --> C["The last: first bigger, minus one"]
```
Figure: Choosing the form of a binary search.

> [!model] A friend thinks of a number from 1 to 100 and says only "higher", "lower" or "yes". Guess the middle of what is left each time: the numbers that can still be the answer are at most 50, 25, 12, 6, 3, 1, 0 after each guess, so 7 guesses are enough, because 2 to the power 7 is 128. A binary search is this game played on a sorted list.

> [!say] "A binary search looks at the middle of a sorted range and throws half of it away, so n items take about log2(n) looks. I write it as the first place where a yes/no question turns from no to yes, with hi starting at n, because that one loop gives the insert position and, with the second question 'bigger than', the first and last place of a value. I check it against a scan on small random lists with repeats."

## Key terms

- **Binary search:** finding a value in a sorted list by looking at the middle item and throwing away the half that cannot hold it.
- **Search range (lo, hi):** the places that can still hold the answer; the meaning of hi (included or one past the end) decides the loop.
- **First place not smaller (lower bound):** the first place whose item is at least the target, or the end of the list.
- **First place bigger (upper bound):** the first place whose item is bigger than the target, or the end of the list.
- **Turning point:** the place where the answers to a yes/no question change from no to yes down a list.
- **Peak:** an item that is not smaller than its neighbours (an end has one neighbour).
- **Off by one:** a slip of one place at an end of a range, such as lo = mid for lo = mid + 1.
- **Row-major order:** reading a matrix row after row; place k of a matrix with m columns is row k div m and column k mod m.

## Interview questions

### Explain binary search and its cost. {basic}

In a sorted list, look at the middle item. If it is the target, done. If it is smaller than the target, the target is in the right half; if bigger, in the left half. Each look halves the range, so n items take at most floor(log2(n)) + 1 looks: O(log n) time and O(1) memory, against O(n) for a scan. It needs the list sorted and random access to the middle.

### How do you find the first and the last position of a value in a sorted list? {tricky}

Two binary searches: the first place not smaller than the value, and the first place bigger than the value; the range is from the first to just before the second, and the value is not in the list when the first place holds something else or is the end. O(log n). The loop is the same with the test changed from "at least" to "bigger".

### A sorted array has every number twice except one. Find it in O(log n). {tricky}

Halve on the pair numbers: pair k is the places 2k and 2k + 1. Before the single item the pair matches, after it the pair does not, because everything is shifted by one place. If pair mid matches go right, else left; the answer is the first item of the pair where lo ends. O(log n) and O(1), against O(n) for the XOR of all the items.

### Find a peak element in O(log n). {tricky}

Compare the middle item with the next. If the middle is smaller, a peak is to the right (the list climbs, and ends in a peak at the latest at the last place); otherwise one is at the middle or to its left. The list need not be sorted. It returns some peak, not a particular one.

### Search a matrix whose rows are sorted and where each row starts after the last number of the row before. {scenario}

Treat it as one sorted list of n * m numbers: binary search over the places 0 to n * m - 1 and read place k as row k div m, column k mod m. O(log(n * m)) with no extra memory. If only the rows and the columns are sorted, it is not one sorted list: start at a corner and walk, O(n + m).

### Where would you insert a value into a sorted list? {basic}

At the first place whose item is not smaller than the value (the end if there is none). Binary search with lo = 0, hi = n, "while lo < hi", hi = mid when a[mid] is at least the value and lo = mid + 1 otherwise; the answer is lo. O(log n).

> [!cheat]
> - Halving: look at the middle, throw away the half that cannot hold the target; at most floor(log2(n)) + 1 looks.
> - Insert position: the first place not smaller; lo = 0, hi = n, while lo < hi, hi = mid on yes.
> - Range of a value: first not smaller, and first bigger minus one; check a[first] = target.
> - Single item of pairs: halve on pair numbers, match means go right; answer a[2 * lo].
> - Peak: a[mid] < a[mid + 1] means lo = mid + 1, else hi = mid.
> - Sorted matrix: one search over n * m places, row k div m, column k mod m.

**Further reading:** Python documentation, "bisect" · Wikipedia, "Binary search" · Git documentation, "git bisect"
