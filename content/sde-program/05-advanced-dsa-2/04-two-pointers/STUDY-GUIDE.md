# Two Pointers
*pointers from the two ends, in the same direction, as a window, fixed and moving, and over several sorted lists*

> [!oneline] Two pointers replaces a search over all pairs with two places that each move one way. At every look, the pointer that moves leaves an item that can be in no better answer with what is left: from the two ends of a sorted list a sum that is too small gives up the left item and one that is too big the right item; a window over positive numbers grows on the right and shrinks on the left; for a container the shorter wall is given up. Fixing one item and running two pointers on the rest turns three nested loops into two.

## Pairs with a given sum: the two ends

The task: a sorted list of different numbers and a target. Count the pairs of items, at two different places, that add up to the target.

The slow way looks at every pair: 4,999,950,000 pairs for 100,000 numbers.

```pseudo
function pairs_slow(nums, target)               // n * (n - 1) / 2 looks
    count = 0
    for i = 0 to n - 1
        for j = i + 1 to n - 1
            if nums[i] + nums[j] = target: count = count + 1
    return count
```

Put one pointer at each end. If the two numbers add up to too little, the left number cannot make the target with any number that is left, because the right one is the biggest of them and is still too small: give up the left number. If they add up to too much, the right number is too big for every number that is left: give up the right one. On a match count the pair and move both, since the numbers are different. Every look moves a pointer: at most n - 1 looks.

```pseudo
function pairs_ends(nums, target)               // n - 1 looks
    left = 0
    right = n - 1
    count = 0
    while left < right
        total = nums[left] + nums[right]
        if total < target
            left = left + 1
        else if total > target
            right = right - 1
        else
            count = count + 1
            left = left + 1
            right = right - 1
    return count
```

> [!worked] [1, 3, 5, 7, 9], target 12
> (1, 9) = 10 is too little: left moves. (3, 9) = 12: a pair, both move. (5, 7) = 12: a pair, both move. The pointers meet: 2 pairs in 3 looks, where every pair is 10 looks. For 100,000 even numbers and the target 100,000: 25,000 pairs in 74,999 looks.

> [!mistakes]
> - Moving both pointers after every look: pairs are missed.
> - An unsorted list: the moves are only right for a sorted one.

## Pairs with given sum II: runs of equal values

The task: the same, with repeated values; count the pairs of places i < j with the target sum, modulo 10^9 + 7.

When the sum is right there may be a run of equal items at each pointer. On different values every item of the left run pairs with every item of the right run: run_left * run_right pairs, and both pointers jump past their runs. On the same value at both pointers, every two items between them pair: m * (m - 1) / 2 for m items, and the search is over.

```pseudo
function pairs_runs(nums, target)               // n looks at most
    left = 0
    right = n - 1
    count = 0
    while left < right
        total = nums[left] + nums[right]
        if total < target
            left = left + 1
        else if total > target
            right = right - 1
        else if nums[left] = nums[right]
            m = right - left + 1
            count = count + m * (m - 1) / 2
            stop
        else
            a = nums[left]
            b = nums[right]
            run_a = number of items equal to a from left on, and left moves past them
            run_b = number of items equal to b from right down; right moves past them
            count = count + run_a * run_b
    return count mod (10^9 + 7)
```

> [!worked] [1, 1, 2, 2, 3, 3, 4, 4], target 5
> (1, 4): the runs are two 1s and two 4s: 4 pairs, and both jump. (2, 3): two 2s and two 3s: 4 pairs. Total 8, in 2 looks. For 100,000 sevens and the target 14 there is one look and 100,000 * 99,999 / 2 pairs.

> [!mistakes]
> - Counting one pair at a time when there are millions.
> - Forgetting the modulus on the final count.

## Pairs with Given Difference

The task: an unsorted list that can repeat values, and k. Count the different pairs of values (a, b) with |a - b| = k.

Sort and keep only the different values, so that a different pair is a pair of places. Both pointers walk forward: i is the smaller value, j the bigger. A gap that is too small needs a bigger partner: j moves on. A gap that is too big means the smaller value has no partner among the rest: i moves on. An exact gap counts and moves both. For k = 0 the pairs are the values that occur at least twice.

```pseudo
function pairs_difference(nums, k)              // n log n sort, then 2 * m looks
    if k = 0: return the number of values that occur at least twice
    u = the different values of nums, sorted
    i = 0
    j = 1
    count = 0
    while j < length of u
        gap = u[j] - u[i]
        if gap < k
            j = j + 1
        else if gap > k
            i = i + 1
            if i = j: j = j + 1
        else
            count = count + 1
            i = i + 1
            j = j + 1
    return count
```

> [!worked] [3, 1, 4, 1, 5, 9, 2, 6], k = 2
> The different values 1, 2, 3, 4, 5, 6, 9. The gaps of 2: (1, 3), (2, 4), (3, 5), (4, 6): 4 pairs, in 7 looks. The slow way looks at 28 pairs.

> [!mistakes]
> - Counting a pair once for every copy of its values.
> - Treating k = 0 like the others: a value is not paired with itself unless it occurs twice.

## Subarray with given sum: a window

The task: positive numbers and a target. Find the run of numbers next to each other that adds up to the target, the one that starts earliest, or [-1].

The slow way adds numbers from every start: 1,125,750 adds for 1,500 ones and a target no run reaches.

```pseudo
function run_slow(nums, target)                 // up to n * n / 2 adds
    for start = 0 to n - 1
        total = 0
        for end = start to n - 1
            total = total + nums[end]
            if total = target: return nums[start .. end]
            if total > target: stop this start
    return [-1]
```

Keep a window and its sum. All the numbers are positive, so taking in the next number only makes the sum bigger and dropping the first only smaller. Too small: take in the next number. Too big: drop the first number; no window that starts there and is at least as long can work. Both pointers only move forward: at most 2 * n steps.

```pseudo
function run_window(nums, target)               // 2 * n steps
    left = 0
    total = 0
    for right = 0 to n - 1
        total = total + nums[right]
        while total > target
            total = total - nums[left]
            left = left + 1
        if total = target: return nums[left .. right]
    return [-1]
```

> [!worked] [1, 2, 3, 7, 5], target 12
> Take 1, 2, 3 (6), then 7 (13): too big, drop 1 (12): the run [2, 3, 7], after 5 steps. The 1,500 ones take 1,500 steps.

> [!mistakes]
> - Negative numbers: dropping the first number can make the sum bigger, so the window is wrong; use prefix sums and a map.

## Container With Most Water

The task: height[i] is the height of a wall at place i. Two walls and the ground hold min(height of the two) * (distance) of water. Return the most any pair can hold.

The slow way tries every pair: 36 pairs for 9 walls, 4,999,950,000 for 100,000.

```pseudo
function water_slow(height)                     // n * (n - 1) / 2 looks
    best = 0
    for i = 0 to n - 1
        for j = i + 1 to n - 1
            best = max(best, min(height[i], height[j]) * (j - i))
    return best
```

Start with the two outer walls, the widest container, and move one pointer in. The container is limited by the shorter wall. Moving the taller wall in shrinks the width and leaves the height limit at the shorter wall: it cannot help. The shorter wall can never do better with any wall that is left, since they are all closer: give it up, and move its pointer in. Every look gives up one wall: n - 1 looks.

```pseudo
function water_ends(height)                     // n - 1 looks
    left = 0
    right = n - 1
    best = 0
    while left < right
        best = max(best, min(height[left], height[right]) * (right - left))
        if height[left] < height[right]
            left = left + 1
        else
            right = right - 1
    return best
```

> [!worked] [1, 8, 6, 2, 5, 4, 8, 3, 7]
> The outer walls 1 and 7 hold 1 * 8 = 8: the wall of 1 is given up. Then 8 and 7 hold 7 * 7 = 49: the wall of 7 is given up. And so on: 8 looks, the best is 49. For 100,000 walls it takes 99,999 looks.

> [!mistakes]
> - Moving the taller wall: the answer can be missed.

## 3 Sum Zero and 3Sum Closest

The task: return every different triple of values, from three different places, that adds up to 0; and the sum of three items closest to a target (the smaller one when two are equally close).

The slow way tries every three places: 166,661,666,700,000 triples for 100,000 numbers.

```pseudo
function triples_slow(nums)                     // n * (n - 1) * (n - 2) / 6 looks
    found = empty set
    for each three places i < j < k
        if nums[i] + nums[j] + nums[k] = 0: add the sorted triple to found
    return found
```

Sort. Fix the smallest item of the triple, nums[i]; the other two must add up to -nums[i], which is the pair search on the items after i. To report each triple once, skip an item equal to the one before it, for i and for the pointers after a hit.

```pseudo
function triples_pointers(nums)                 // about n * n / 2 looks
    sort nums
    for i = 0 to n - 3
        if i > 0 and nums[i] = nums[i - 1]: continue
        left = i + 1
        right = n - 1
        while left < right
            total = nums[i] + nums[left] + nums[right]
            if total < 0
                left = left + 1
            else if total > 0
                right = right - 1
            else
                report [nums[i], nums[left], nums[right]]
                left = left + 1
                right = right - 1
                skip items equal to the one before left, and to the one after right
```

3Sum Closest keeps the loop. At each look compare the sum with the best so far by the distance to the target (the smaller sum on a tie), then move the pointer that brings the sum nearer: below the target, left moves on; above, right moves in; an exact hit ends the search.

> [!worked] [-1, 0, 1, 2, -1, -4]
> Sorted: -4, -1, -1, 0, 1, 2. i = 0 (-4) needs 4: none. i = 1 (-1) needs 1: (-1, 2) and (0, 1), so [-1, -1, 2] and [-1, 0, 1]. i = 2 is a -1 again: skipped. 7 looks. For 1,000 numbers from -500 to 500 it takes 247,024 looks, where trying every triple takes 166,167,000.

> [!mistakes]
> - Not skipping repeated values: a triple is reported several times.
> - An unsorted list.

## Closest pair from sorted arrays

The task: two sorted lists A and B and a target C. Choose a from A and b from B so that a + b is as close to C as possible; on a tie, the smaller a, then the smaller b.

The slow way tries every pair: 10,000,000,000 for two lists of 100,000.

```pseudo
function closest_slow(A, B, c)                  // n * m looks
    best = none
    for each a in A
        for each b in B
            best = the smaller of best and (abs(a + b - c), a, b)
    return [a, b] of best
```

One pointer in each list: i at the smallest item of A and j at the biggest of B. If a + b is below the target, no item of B that is left can bring this a closer (this b is the biggest of them): give up a. If it is above, this b is too big for every a that is left: give up b. Look at the sum at every look and keep the best by (distance, a, b). n + m looks.

```pseudo
function closest_pointers(A, B, c)              // n + m looks
    i = 0
    j = m - 1
    best = none
    while i < n and j >= 0
        best = the smaller of best and (abs(A[i] + B[j] - c), A[i], B[j])
        if A[i] + B[j] < c
            i = i + 1
        else if A[i] + B[j] > c
            j = j - 1
        else
            stop
    return [a, b] of best
```

> [!worked] A = [1, 4, 5, 8, 10], B = [2, 3, 6, 9, 12], target 15
> 1 + 12 = 13: i moves. 4 + 12 = 16 (distance 1): j moves. 4 + 9 = 13: i moves. 5 + 9 = 14 (1): i moves. 8 + 9 = 17: j moves. 8 + 6 = 14 (1): i moves. 10 + 6 = 16 (1): j moves. 10 + 3 = 13: end. Of the pairs at distance 1 the smallest a is 4: [4, 12]. 8 looks, where every pair is 25.

## Array 3 Pointers

The task: three sorted lists. Choose one item from each, x, y and z, to minimise the biggest of |x - y|, |y - z|, |z - x|, which is max(x, y, z) - min(x, y, z). (The map's Minimize the absolute difference is the same number.)

The slow way tries every triple: 10^9 for three lists of 1,000.

```pseudo
function spread_slow(A, B, C)                   // n * m * k looks
    best = infinity
    for each x in A, y in B, z in C
        best = min(best, max(x, y, z) - min(x, y, z))
    return best
```

One pointer in each list. To make the spread smaller the minimum must go up (the maximum cannot come down), so advance the pointer whose item is the smallest. When a pointer runs off its list, that list has nothing bigger to offer: stop.

```pseudo
function spread_pointers(A, B, C)               // n + m + k looks
    a = 0
    b = 0
    c = 0
    best = infinity
    while a < n and b < m and c < k
        x = A[a]
        y = B[b]
        z = C[c]
        best = min(best, max(x, y, z) - min(x, y, z))
        advance the pointer of the smallest of x, y, z
    return best
```

> [!worked] [1, 4, 10], [2, 15, 20], [10, 12]
> (1, 2, 10): spread 9, advance 1. (4, 2, 10): 8, advance 2. (4, 15, 10): 11, advance 4. (10, 15, 10): 5, the best; advance a 10 and a list runs out. 4 looks, where every triple is 18.

## Another Count Rectangles

The task: a sorted list of positive side lengths and B. Count the ordered pairs of places (i, j), possibly equal, with A[i] * A[j] < B, modulo 10^9 + 7.

The slow way tries every ordered pair: 10^10 for 100,000 sides.

```pseudo
function rectangles_slow(A, b)                  // n * n looks
    count = 0
    for i = 0 to n - 1
        for j = 0 to n - 1
            if A[i] * A[j] < b: count = count + 1
    return count mod (10^9 + 7)
```

For a length A[i] the widths that fit are a prefix of the list. The longer the length the shorter the prefix, so as i goes up the end of the prefix, j, only moves down. Start j at the last place; for each i move j down while the product is too big; the places 0 to j fit: j + 1 rectangles.

```pseudo
function rectangles_pointers(A, b)              // 2 * n looks
    j = n - 1
    count = 0
    for i = 0 to n - 1
        while j >= 0 and A[i] * A[j] >= b
            j = j - 1
        count = count + j + 1
    return count mod (10^9 + 7)
```

> [!worked] [1, 2, 3, 4, 5], B = 12
> Lengths 1 and 2: all 5 widths. Length 3: j moves down to place 2: 3 widths. Length 4: 2. Length 5: 2. Total 17, in 8 looks.

## Which tool?

| The problem says | Use |
|---|---|
| pairs with a sum in a sorted list | a pointer at each end |
| repeated values, count the pairs | the runs at the pointers |
| pairs with a difference | sort the different values, both pointers forward |
| a run of positive numbers with a sum | a window |
| the most of something that depends on a distance | the two ends, give up the dominated one |
| triples with a sum | sort, fix one, two pointers |
| a pair from two sorted lists | one pointer in each |
| one item from each of k sorted lists | a pointer in each, advance the smallest |
| pairs with a product under a limit | one pointer up while the other goes down |

## A recipe

1. **Write the slow way and count its looks.**
2. **Sort, if the order of the answer does not matter.**
3. **Decide for one look what is given up, and why it can never be in a better answer.**
4. **Pick the form:** opposite ends, the same direction, a window, or one pointer per list.
5. **Count the cases that look the same:** repeated values, an exact hit, the ends of the lists.
6. **Check the fast version against the slow one** on many small random inputs with repeats.

```mermaid
flowchart TD
  Q["A search over pairs<br>or triples"] --> S{"Sorted, or can be sorted?"}
  S -->|"no"| H["A hash set, or a window<br>for positive numbers"]
  S -->|"yes"| F{"One list or several?"}
  F -->|"one list, pairs"| E["The two ends,<br>or both forward"]
  F -->|"one list, triples"| T["Fix one,<br>two pointers on the rest"]
  F -->|"several lists"| M["A pointer in each:<br>advance by the rule"]
  E --> G["What is given up, and why?"]
  T --> G
  M --> G
```
Figure: Choosing the form of a two-pointer search.

> [!model] Two friends read a menu sorted by price, one from the cheap end and one from the dear end, to find two dishes that cost exactly 20 together: 3 + 18 = 21 is too much, and 18 is too dear for every dish left, so the friend at the dear end moves down; 3 + 14 = 17 is too little, and 3 is too cheap even with the dearest dish left, so the friend at the cheap end moves up. After five looks they have 8 + 12 = 20, and they never looked at a pair twice.

> [!say] "With two pointers I replace a search over all pairs by two places that each move one way. For every move I can say which item is given up and why it cannot be in a better answer with what is left: for a pair sum in a sorted list, a sum that is too small gives up the left item; for a container, the shorter wall. Fixing one item and running two pointers on the rest makes three sum quadratic. I sort first when order does not matter, so the total is n log n, and I check against the slow version on small inputs with repeated values."

## Key terms

- **Two pointers:** a technique that replaces a loop over pairs with two places that each move one way, giving up an item at every look.
- **Dominated:** an item that can be in no better answer than some other item that is still available, so it can be given up.
- **Window:** a run of items next to each other, kept by a left and a right pointer, that grows on one side and shrinks on the other.
- **Run:** items next to each other in a sorted list with the same value.
- **Spread:** the biggest value minus the smallest of a group of values.
- **Opposite ends:** two pointers that start at the two ends and move towards each other.
- **Same direction:** two pointers that both move forward, one ahead of the other.
- **Tie rule:** what to return when two answers are equally good, such as the smaller sum for 3Sum Closest.

## Interview questions

### Find two numbers in a sorted array that add up to a target. {basic}

Two pointers, one at each end. If the sum is too small, move the left pointer right; if too big, move the right pointer left; if it matches, return the pair. It is correct because each move gives up an item that cannot be part of a pair with any item that is left. O(n) time and O(1) memory, against O(n^2) for every pair, or O(n) memory for a hash set on an unsorted list.

### Container With Most Water. {tricky}

Two pointers at the ends. The area is min(height) * width. Moving the taller wall in only shrinks the width without raising the height limit set by the shorter wall, so it cannot help; move the shorter wall in. Keep the best area. O(n) time, O(1) memory.

### 3 Sum: all triples that add up to zero. {tricky}

Sort, fix the smallest item, and run the two-pointer pair search for the opposite of it on the items after it. Skip an item equal to the previous one for the fixed item and after a hit, so that each triple is reported once. O(n^2) time, O(1) extra memory besides the output. Three nested loops are O(n^3).

### Find a subarray with a given sum when all the numbers are positive. {basic}

A sliding window: add the next number while the sum is too small, drop the first while it is too big, and stop when it matches. Each number enters and leaves once: O(n). It needs positive numbers: with negative ones a longer window can have a smaller sum, so use prefix sums and a hash map.

### Count pairs with a given sum in a sorted array with duplicates. {scenario}

Two pointers from the ends. On a hit with different values, the pairs are the length of the left run times the length of the right run; then both pointers jump past their runs. On a hit with the same value at both pointers, every two items between them make a pair: m * (m - 1) / 2. O(n), with the count taken modulo a prime if it can be large.

### Find the smallest range that contains a number from each of three sorted lists. {scenario}

One pointer in each list. The range is max - min of the three items; to shrink it the minimum must go up, so advance the pointer whose item is smallest, and stop when a list runs out. O(total length).

> [!cheat]
> - Pair sum in a sorted list: ends; too small moves left, too big moves right, a hit counts and moves both.
> - Repeated values: the runs: run_a * run_b, or m * (m - 1) / 2 inside one run; modulus at the end.
> - Difference k: sort the different values, both pointers forward; k = 0 is the values that occur twice.
> - Positive numbers, subarray sum: a window; drop the first when the sum is too big.
> - Container: give up the shorter wall. 3 Sum: sort, fix one, pair search, skip repeats.
> - Two lists: i from the small end of A, j from the big end of B. Three lists: advance the smallest.
> - Product under a limit in a sorted list: j only moves down as i goes up.

**Further reading:** Wikipedia, "3SUM" · Wikipedia, "Merge algorithm"
