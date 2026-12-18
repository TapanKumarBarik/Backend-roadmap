# Binary Search 2
*binary search on the answer: square roots, counts, window lengths, the K-th value and the median of a matrix, and rotated and bitonic lists*

> [!oneline] Binary search on the answer: when the answer is a number, ask a yes/no question of each candidate that answers no, no, ..., yes, yes as the candidate grows, and find the first yes by halving, with lo and hi the candidates still possible. The square root of n, the A-th number divisible by B or C, the longest window under a limit, the K-th smallest value and the median of a matrix are this one loop with a different question; a rotated list is searched by "is it at most the last item?", and a bitonic list by a peak search and two plain searches.

## Square Root of Integer

The task: return the square root of n rounded down, the biggest whole number r with r * r <= n, without floating-point numbers.

The slow way counts up from 0 until the next number would be too big: the answer itself is the number of steps, 31,622 for a billion and a billion for the largest n of the problem.

```pseudo
function sqrt_count_up(n)                       // about sqrt(n) steps
    r = 0
    while (r + 1) * (r + 1) <= n
        r = r + 1
    return r
```

The answer is a number from 0 to n, so the candidates are 0, 1, ..., n. Ask of each: "is x * x bigger than n?" As x grows, x * x only grows, so the answers run no, ..., no, yes, ..., yes. The first yes is the first number whose square is too big, and the square root is the candidate just before it. The last candidate, n + 1, is always a yes. It is the loop of the first place not smaller than a target, over candidates in place of places.

```pseudo
function sqrt_halving(n)                        // log2(n) + 1 looks
    lo = 0
    hi = n + 1
    while lo < hi
        mid = (lo + hi) div 2
        if mid * mid > n
            hi = mid
        else
            lo = mid + 1
    return lo - 1
```

> [!worked] n = 50
> lo = 0, hi = 51: 25 * 25 = 625 is bigger (hi = 25), 12 (144: hi = 12), 6 (36 is not: lo = 7), 9 (81: hi = 9), 8 (64: hi = 8), 7 (49 is not: lo = 8). lo = hi = 8 is the first yes, so the root is 7, after 6 looks. For a billion it takes 30 looks, not 31,622.

> [!mistakes]
> - hi = n: the last candidate may be a no (n = 1), and the search cannot return it. Start at n + 1.
> - Asking "is x * x at most n?" and looping for the last yes: the usual off-by-one. Ask so that the answers run no, then yes.
> - mid * mid overflowing a fixed-size integer: compare mid with n div mid instead.

## Rotated Sorted Array Search

The task: a sorted list of different numbers was cut at some place and its two parts swapped. Return the place of a target, or -1. (Find Minimum in Rotated Sorted Array is its first step.)

The slow way reads from the left: 100,000 looks for the last item of 100,000.

```pseudo
function find_scan(a, target)                   // n looks
    for i = 0 to n - 1
        if a[i] = target: return i
    return -1
```

Every item of the first run is bigger than the last item; every item of the second run, which starts at the smallest item, is not. So "is a[i] at most the last item?" answers no, ..., no, yes, ..., yes, and the first yes is where the smallest item stands. Find it by halving. The target can then only be in one run: if it is at most the last item, the second, else the first.

```pseudo
function smallest_place(a)                      // log2(n) looks
    lo = 0
    hi = n - 1
    while lo < hi
        mid = (lo + hi) div 2
        if a[mid] <= a[n - 1]
            hi = mid
        else
            lo = mid + 1
    return lo
```

With the smallest item's place p known, the sorted list is the rotated list read from p: its place k is the item at (p + k) mod n. One plain binary search over k does everything, and no run has to be chosen.

```pseudo
function search_rotated(a, target)              // 2 * log2(n) looks
    p = smallest_place(a)
    lo = 0
    hi = n - 1
    while lo <= hi
        mid = (lo + hi) div 2
        x = a[(p + mid) mod n]
        if x = target: return (p + mid) mod n
        if x < target
            lo = mid + 1
        else
            hi = mid - 1
    return -1
```

> [!worked] [4, 5, 6, 7, 0, 1, 2], target 0
> The last item is 2. Place 3 (7) is bigger: lo = 4. Place 5 (1) is at most 2: hi = 5. Place 4 (0) is at most 2: hi = 4. The smallest item is at place 4. Reading from place 4, the list is 0, 1, 2, 4, 5, 6, 7 and the target 0 is its place 0: the item at (4 + 0) mod 7 = 4. For 100,000 items it takes 32 looks.

> [!mistakes]
> - Comparing with a[0] and not with the last item: it fails on a list that is not rotated.
> - Repeated values: [2, 2, 2, 0, 2] hides the cut, because the last item no longer tells which run an item is in. The search needs different numbers.

## Search in Bitonic Array

The task: a list of different numbers rises to one top and then falls. Return the place of a target, or -1.

The slow way reads from the left: 100,000 looks for the target in the falling half.

```pseudo
function find_scan(a, target)                   // n looks
    for i = 0 to n - 1
        if a[i] = target: return i
    return -1
```

Find the top by the peak search (compare a[mid] with a[mid + 1]). Left of the top the list is sorted rising and right of it sorted falling, so search the rising part by the plain binary search and, if the target is not there, the falling part with the comparison turned round: a middle item bigger than the target now means go right.

```pseudo
function find_bitonic(a, target)                // 3 * log2(n) looks
    top = peak_place(a)                         // lo = mid + 1 if a[mid] < a[mid + 1]
    p = halve(a, 0, top, target, rising)
    if p = -1
        p = halve(a, top + 1, n - 1, target, falling)
    return p
```

> [!worked] [1, 3, 8, 12, 4, 2], target 4
> The top is 12 at place 3. The rising part 1, 3, 8, 12 does not hold 4. The falling part 4, 2: the middle item 4 is the target, at place 4. For 100,000 items the target 1 takes 49 looks (16 for the top, 16 and 17 for the two parts).

## Special Integer

The task: a list of positive numbers and a limit B. Return the biggest K such that no window of K neighbours adds up to more than B, or 0 if even one number is too big.

The slow way tries K = 1, 2, 3, ... and stops at the first K that has a window over the limit, with prefix sums so that a window's sum is one subtraction. For 20,000 ones and B = 12,345 it looks at 170,706,661 windows.

```pseudo
function special_slow(nums, b)                  // up to n * n / 2 windows
    prefix = running totals of nums
    for k = 1 to n
        for start = 0 to n - k
            if prefix[start + k] - prefix[start] > b: return k - 1
    return n
```

All the numbers are positive, so a window of K + 1 always adds up to more than the K inside it: if some window of K is over the limit, so is some window of every longer length. So "does some window of K items add up to more than B?" answers no, ..., no, yes, ..., yes as K grows, and the answer is the length just before the first yes. The candidates are 1 to n + 1, where n + 1 stands for "no length is too long". Each question is one pass over the windows.

```pseudo
function special_halving(nums, b)               // n * log2(n) windows
    lo = 1
    hi = n + 1
    while lo < hi
        mid = (lo + hi) div 2
        if some window of mid items adds up to more than b
            hi = mid
        else
            lo = mid + 1
    return lo - 1
```

> [!worked] [1, 2, 3, 4, 5], B = 10
> lo = 1, hi = 6: K = 3 has the window 3 + 4 + 5 = 12, over 10: hi = 3. K = 2: the windows add up to 3, 5, 7, 9, none over: lo = 3. The answer is 2. For 20,000 ones it tries 15 lengths and looks at 42,353 windows.

> [!mistakes]
> - Negative numbers: a longer window can add up to less, so the answers no longer turn once.
> - The question "is every window at most B?": it answers yes, ..., no, and the answer is the last yes, a loop that is easy to get wrong by one.

## Ath Magical Number

The task: a number is magical if B or C divides it. Return the A-th magical number, modulo 10^9 + 7. A can be 10^9.

The slow way counts up with a tally; the number of steps is the answer, up to 4 * 10^13.

```pseudo
function magical_slow(a, b, c)                  // as many steps as the answer
    x = 0
    tally = 0
    while tally < a
        x = x + 1
        if x mod b = 0 or x mod c = 0: tally = tally + 1
    return x
```

The count of magical numbers up to x is the multiples of B plus the multiples of C minus the numbers counted twice, the multiples of both, which are the multiples of lcm(B, C): x div B + x div C - x div lcm. It only grows with x, so "are there at least A magical numbers up to x?" answers no, ..., yes, and the first yes is the A-th magical number (the count reaches A at a magical number). The candidates run from 1 to A * min(B, C). The modulus is taken after the search.

```pseudo
function magical_halving(a, b, c)               // log2(a * min(b, c)) looks
    lcm = b * c div gcd(b, c)
    lo = 1
    hi = a * min(b, c)
    while lo < hi
        mid = (lo + hi) div 2
        if mid div b + mid div c - mid div lcm >= a
            hi = mid
        else
            lo = mid + 1
    return lo mod (10^9 + 7)
```

> [!worked] A = 5, B = 2, C = 3
> lcm = 6. lo = 1, hi = 10: mid = 5 has 2 + 1 - 0 = 3 magical numbers up to it (2, 3, 4), fewer than 5: lo = 6. mid = 8: 4 + 2 - 1 = 5: hi = 8. mid = 7: 3 + 2 - 1 = 4: lo = 8. The answer is 8. For A = 10^9, B = 40,000 and C = 39,999 the answer is 20,000,000,000,000, in 45 looks.

> [!mistakes]
> - Subtracting nothing: the multiples of both are counted twice.
> - A modulus inside the search: the question stops turning once.
> - B = C: the lcm is B and the count is x div B; no special case is needed.

## KthPrice

The task: find the K-th smallest price of a list that must not be changed.

The obvious way sorts a copy: about n log2(n) comparisons and a second list of n items.

```pseudo
function kth_sorted(prices, k)                  // n log2(n) comparisons, n extra places
    copy = sorted copy of prices
    return copy[k - 1]
```

Search the values. "Are there at least K prices that are at most x?" answers no, ..., yes as x grows, and the first yes is the K-th smallest price: the smallest x with K prices at most x is itself a price, or the count could not have just reached K. The candidates run from the smallest price to the biggest, and each question is one pass over the prices.

```pseudo
function kth_price(prices, k)                   // n * log2(range) looks, O(1) memory
    lo = smallest price
    hi = biggest price
    while lo < hi
        mid = (lo + hi) div 2
        count = number of prices <= mid
        if count >= k
            hi = mid
        else
            lo = mid + 1
    return lo
```

> [!worked] [7, 10, 4, 3, 20, 15], K = 3
> lo = 3, hi = 20: mid = 11 has 4 prices at most 11: hi = 11. mid = 7: 3 prices (3, 4, 7): hi = 7. mid = 5: 2 prices: lo = 6. mid = 6: 2: lo = 7. The answer is 7, after 4 passes. For 50,000 prices below 10^9 it takes 30 passes, 1,500,000 looks: more than the sort's 780,482 comparisons, but with no copy and no change to the list.

> [!mistakes]
> - count > K instead of count >= K: the answer is one value too late.

## Matrix Median

The task: every row of an n by m matrix is sorted, the columns are not, and n * m is odd. Return the median, the ((n * m + 1) div 2)-th smallest number.

The obvious way copies every number into one list and sorts it: about 290,492 comparisons and 20,301 extra places for 101 rows of 201.

```pseudo
function median_sort(rows)                      // n * m * log2(n * m) comparisons
    flat = every number of rows, sorted
    return flat[(n * m) div 2]
```

The median is the K-th smallest with K = (n * m + 1) div 2, so search the values as KthPrice did. What changes is the count: every row is sorted, so in a row the numbers at most x are the places before the first place bigger than x, found by halving, and the row is never read in full.

```pseudo
function matrix_median(rows)                    // n * log2(m) looks per question
    want = (n * m + 1) div 2
    lo = smallest first number of a row
    hi = biggest last number of a row
    while lo < hi
        mid = (lo + hi) div 2
        count = 0
        for each row: count = count + (first place bigger than mid in row)
        if count >= want
            hi = mid
        else
            lo = mid + 1
    return lo
```

> [!worked] [[1, 3, 5], [2, 6, 9], [3, 6, 9]]
> want = 5. lo = 1, hi = 9: mid = 5 has 3 + 1 + 1 = 5 numbers at most 5: hi = 5. mid = 3: 2 + 1 + 1 = 4: lo = 4. mid = 4: 4: lo = 5. The median is 5, after 3 passes and 18 looks. For the 101 by 201 matrix it takes 20 passes and 15,520 looks, against 290,492 comparisons.

> [!mistakes]
> - Using the columns: they are not sorted, and only each row is.

## Which tool?

| The problem says | Use |
|---|---|
| the answer is a number and "is x big enough?" turns once | halve over the candidates: the first yes |
| a square root, "the biggest x with f(x) <= n" | the first x with f(x) > n, minus one |
| the A-th number with a divisibility property | the count by inclusion and exclusion as the question |
| the longest stretch under a limit, positive numbers | "does some stretch of K break the limit?" |
| the K-th smallest of a list that must not change | search the values, count with a pass |
| the median of a matrix with sorted rows | search the values, count with a halving per row |
| a rotated sorted list of different numbers | "is it at most the last item?" |
| a list that rises and then falls | the peak, then a plain search of each side |

## A recipe

1. **Write the slow way and count its steps.**
2. **Say what the answer is:** a place (halve over places) or a number (halve over candidates).
3. **Find the yes/no question** whose answers run no, ..., no, yes, ..., yes as the candidate grows. Ask it so that the answer you want is the first yes (or the one before it).
4. **Write the count or the test** for one candidate, and check that it only moves one way.
5. **Choose the ends:** the smallest and the biggest candidate, with the biggest known to be a yes.
6. **Check the fast version against the slow one** on many small random inputs.

```mermaid
flowchart TD
  Q["A search problem"] --> A{"Is the answer a<br>place or a number?"}
  A -->|"a place"| P["Halve over the places"]
  A -->|"a number"| N["Halve over the candidates"]
  N --> T{"Does 'is x big enough?'<br>turn once?"}
  T -->|"yes"| F["The first yes<br>(or the one before it)"]
  T -->|"no"| X["Another method"]
  F --> C["A test or a count for one candidate"]
```
Figure: Choosing between searching places and searching candidates.

> [!model] A warehouse stacks boxes of 40 cm under a roof 5 m high. Nobody tries 1 box, then 2, then 3: ask "does a stack of 13 boxes fit?" (5.2 m: no), "does 12?" (4.8 m: yes), and 12 is the answer. The answers to "does a stack of x boxes fit?" run yes, ..., yes, no, ..., no as x grows, and the answer to the problem is where they turn. Nothing in the problem is a sorted list, and halving works.

> [!say] "When the answer is a number I do binary search on the answer: I find a yes/no question about a candidate that turns from no to yes once as the candidate grows, then halve over the candidates for the first yes. I ask it so that the answer I want is the first yes, I make sure the biggest candidate is a yes, and I check against a slow version on small inputs. The cost is log2(range) tests, so the test per candidate decides the total."

## Key terms

- **Binary search on the answer:** halving over the candidate values of an answer that is a number, using a yes/no question that turns once as the candidate grows.
- **Monotone question:** a yes/no question about a candidate whose answers, as the candidate grows, are all no and then all yes (or the reverse), never alternating.
- **Candidates:** the numbers the answer can be: the line the search halves over, such as 0 to n for a square root.
- **Inclusion and exclusion:** counting the multiples of B or C as the multiples of B plus those of C minus those of both.
- **Least common multiple (lcm):** the smallest positive number that both B and C divide: B * C div gcd(B, C).
- **Rotated sorted list:** a sorted list cut at some place with its two parts swapped.
- **Bitonic list:** a list that rises to one top and then falls.
- **Median:** the middle number of an odd count of numbers when sorted.

## Interview questions

### What is binary search on the answer? {basic}

When the answer is a number and not a place, ask a yes/no question of each candidate that turns from no to yes only once as the candidate grows, then find the first yes by halving over the candidates. It needs the question to be monotone (once yes, always yes for bigger candidates), the candidates to be bounded, and a test for one candidate that is cheaper than finding the answer directly. The cost is log2(range) tests.

### Compute the integer square root of n without floating-point numbers. {basic}

Binary search the candidates 0 to n + 1 for the first x with x * x greater than n; the answer is that x minus one. O(log n) steps. Watch for overflow of mid * mid in a fixed-width language, and use n + 1 so that the last candidate is a yes.

### Find the K-th number divisible by A or B. {tricky}

Binary search the value x: the count up to x is x div A + x div B - x div lcm(A, B), which does not fall as x grows, so the answer is the first x with a count of at least K. The upper end is K * min(A, B). O(log(K * min(A, B))), and the modulus is taken only on the answer.

### Find the median of a matrix with sorted rows without sorting it. {scenario}

Search the values: the median is the first x such that at least (n * m + 1) div 2 numbers are at most x. In each sorted row the count is a binary search for the first place bigger than x. O(n log(m) log(range)) time and O(1) memory, against O(n m log(n m)) and O(n m) for sorting a copy.

### Search a rotated sorted array in O(log n). {tricky}

Find the smallest item by halving on the question "is this item at most the last one?", then do a binary search on the run that can hold the target, or on the whole list with the place read as (smallest + k) mod n. It needs different numbers: with repeats the last item no longer tells which run an item is in, and the worst case is O(n).

### How do you search a bitonic array? {basic}

Find the top with the peak search (compare the middle with the next item), then binary search the rising part, and if the target is not there, the falling part with the comparison turned round. Three O(log n) searches.

> [!cheat]
> - On the answer: a yes/no question that turns once as the candidate grows; the first yes by halving; the biggest candidate must be a yes.
> - Square root: the first x with x * x > n, minus one; candidates 0 to n + 1.
> - A-th number divisible by B or C: count x div B + x div C - x div lcm >= A; candidates 1 to A * min(B, C); modulus last.
> - Special Integer: "does some window of K break the limit?"; positive numbers; answer = first yes - 1.
> - K-th value and matrix median: first x with count of numbers <= x at least K; a pass per count, or a halving per row.
> - Rotated list: "is it at most the last item?" finds the smallest; read the list from there. Bitonic: peak, then two searches.

**Further reading:** Wikipedia, "Integer square root" · Python documentation, "math" · Wikipedia, "Inclusion-exclusion principle" · Wikipedia, "Selection algorithm"
