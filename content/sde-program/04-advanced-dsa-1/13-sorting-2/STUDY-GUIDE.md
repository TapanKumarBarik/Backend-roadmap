# Sorting 2
*counting while merging, a rule about two items, and a key of several numbers: the inversion count, the largest number, Unique Elements, reverse pairs and the closest points*

> [!oneline] A sort does two more things than put items in order: a merge sort counts while it merges, and a sort can be told what order to use. An inversion is a pair i < j with a[i] > a[j]; looking at every pair takes 4,999,950,000 looks for 100,000 values, while a merge sort that adds len(left) − i whenever the right half's item goes first, since it is smaller than the front of the sorted left half and everything after it, counts them in about n log2 n steps. The same merge sort counts the pairs with a[i] > 2 a[j] when a pointer over the two sorted halves does the counting before the merge. The largest number sorts by a comparator, x before y when the text x + y beats y + x, which is consistent because it orders the numbers by x / (10^len(x) − 1); sorting by value or by text alone fails. Unique Elements sorts and raises each item that is not above the one before to one more than it, with last + 1 − x moves for each, where adding 1 one at a time costs as many steps as the answer. The closest points sort on the key (x² + y², x, y): the squared distance is a whole number with the same order as the distance, and the tuple settles ties. Every section below goes in the same order: the slow way and its cost, the observation that removes the waste, and the finished version last.

## Inversion count in an array

The task: an inversion is a pair of places i < j with a[i] > a[j]; return the number of inversions of a list of up to 100,000 values. Equal values are not an inversion.

The slow way looks at every pair and counts those that are in the wrong order. A list of n values has n (n − 1) / 2 pairs: 4,999,950,000 for 100,000 values:

```pseudo
function inversions_pairs(a)                    // n * (n - 1) / 2 looks
    count = 0
    for i = 0 to n - 1
        for j = i + 1 to n - 1
            if a[i] > a[j]
                count = count + 1
    return count
```

The inversions are inside the left half, inside the right half, or between the halves. Sort both halves and merge them. When the front of the right half goes first, it is smaller than the front of the left half, and than every item after that, since the left half is sorted: len(left) − i pairs, counted at once. When the left front goes first, nothing is counted; a tie goes to the left, since equal values are no inversion:

```pseudo
function cross_inversions(left, right)          // O(len(left) + len(right))
    i = 0
    j = 0
    count = 0
    while i < length(left) and j < length(right)
        if left[i] <= right[j]
            i = i + 1
        else
            count = count + length(left) - i
            j = j + 1
    return count
```

Put the counting into merge sort. The inversions of a list are those inside the left half, inside the right half and between them, and the sort returns the sorted halves so that the next level up can count too:

```pseudo
function sort_count(a)                          // about n log2(n) steps
    if length(a) <= 1
        return (a, 0)
    middle = length(a) div 2
    (left, inside_left) = sort_count(a[0 .. middle - 1])
    (right, inside_right) = sort_count(a[middle .. end])
    out = empty list
    i = 0
    j = 0
    between = 0
    while i < length(left) and j < length(right)
        if left[i] <= right[j]
            append left[i] to out
            i = i + 1
        else
            append right[j] to out
            between = between + length(left) - i
            j = j + 1
    append left[i ..] and right[j ..] to out
    return (out, inside_left + inside_right + between)
```

> [!worked] [2, 5, 8, 11] with [1, 4, 6, 12]
> The 1 goes first and is smaller than all 4 items of the left half: 4. The 4 goes before 5, 8 and 11: 3. The 6 goes before 8 and 11: 2. Then 8, 11 and 12 follow with nothing to count: 9 pairs between the halves, in 7 comparisons. A shuffled list of 100,000 has 2,502,234,114 inversions, about half of all the pairs.

> [!mistakes]
> - A tie sent to the right item: it is counted as an inversion.
> - Adding 1 when the right item goes first, instead of len(left) − i.
> - A 32-bit count: it can reach 5 × 10^9.

## Largest Number

The task: write all the numbers one after another, in any order, to make the largest number; return it as text.

The slow way tries every order of the numbers and keeps the largest: 120 orders for five numbers, 479,001,600 for 12, and hopeless for 100,000:

```pseudo
function largest_every_order(nums)              // n! orders
    best = none
    for each order of nums
        text = the numbers of order written one after another
        if best is none or number(text) > number(best)
            best = text
    return best
```

Two sorts that sound right fail. Biggest number first gives 102 for [10, 2], but 210 is larger. Biggest text first gives 9534303 for [3, 30, 34, 5, 9], since "30" is bigger than "3" letter by letter, but 9534330 is larger. So decide each pair directly: x goes before y when the text x + y is larger than the text y + x. A rule about two items is a comparator: negative when x goes first, positive when y does, zero for a tie.

The rule is consistent, which a sort needs: x + y ≥ y + x means x (10^len(y) − 1) ≥ y (10^len(x) − 1), that is, x / (10^len(x) − 1) ≥ y / (10^len(y) − 1). So the numbers are ordered by one value each, and such an order never loops. If the result starts with 0, every number was 0:

```pseudo
function x_before_y(x, y)                       // a comparator on the texts
    if x + y > y + x: return -1
    if x + y < y + x: return 1
    return 0

function largest_number(nums)                   // O(n log n) comparisons
    texts = [text(x) for each x in nums]
    sort texts with x_before_y
    result = join of texts
    if result starts with "0": return "0"
    return result
```

> [!worked] [3, 30, 34, 5, 9]
> 3 before 30 ("330" beats "303"), 9 before 5, 5 before 34, 34 before 3: the order 9, 5, 34, 3, 30 gives 9534330. Sorting by value gives 3430953 and by text 9534303. [0, 0] gives "0".

> [!mistakes]
> - Sorting by value or by text alone.
> - Returning "000" when every number is 0.
> - JavaScript's sort() with no comparator: it compares numbers as text.

## Unique Elements

The task: one move adds 1 to one item; return the fewest moves after which all the items are different.

The slow way takes the items one at a time and, while the value is taken, adds 1 and counts a move. It is right, but each move is a step, so the cost is the answer: 4,999,950,000 for 100,000 equal values:

```pseudo
function unique_by_moving(a)                    // as many steps as the answer
    taken = empty set
    moves = 0
    for each x in a
        while x is in taken
            x = x + 1
            moves = moves + 1
        add x to taken
    return moves
```

After the moves the values are all different, so in sorted order each is above the one before it. Walk along the sorted list with last, the value the previous item ended up with. An item above last stays; any other is raised to last + 1, which costs last + 1 − x. Raising it as little as possible leaves the most room for the rest:

```pseudo
function unique_elements(nums)                  // O(n log n)
    moves = 0
    last = none
    for each x in sorted copy of nums
        if last is not none and x <= last
            moves = moves + last + 1 - x
            last = last + 1
        else
            last = x
    return moves
```

> [!worked] [3, 2, 1, 2, 1, 7]
> Sorted: 1, 1, 2, 2, 3, 7. The second 1 becomes 2 (1 move), the 2 becomes 3 (1), the next 2 becomes 4 (2), the 3 becomes 5 (2), the 7 stays: 6 moves, for 1, 2, 3, 4, 5, 7. [2, 2, 2, 2] needs 0 + 1 + 2 + 3 = 6.

> [!mistakes]
> - Starting last at 0: zeros and negative values are raised.
> - One move for each raise instead of last + 1 − x.
> - Not moving last up by one after a raise.

## Reverse pairs

The task: count the pairs of places i < j with a[i] > 2 a[j]. Values can be negative, and a doubled negative value is smaller.

The slow way looks at every pair and tests a[i] > 2 a[j]: n (n − 1) / 2 looks, 4,999,950,000 for 100,000 values:

```pseudo
function reverse_pairs_all(a)                   // n * (n - 1) / 2 looks
    count = 0
    for i = 0 to n - 1
        for j = i + 1 to n - 1
            if a[i] > 2 * a[j]
                count = count + 1
    return count
```

The merge's own comparison is left against right, so it cannot count a test with a 2 in it. But both halves are sorted, so a pointer can. Take the items y of the right half in increasing order: the items of the left half that are more than 2y are all those from the first such item to the end, and that first item only moves to the right as y grows. One pointer walks the left half once:

```pseudo
function cross_reverse(left, right)             // O(len(left) + len(right))
    i = 0
    count = 0
    for each y in right, in order
        while i < length(left) and left[i] <= 2 * y
            i = i + 1
        count = count + length(left) - i
    return count
```

At each level of merge sort, count the pairs between the sorted halves with the pointer, and then merge the halves in the usual way so that the next level up gets sorted halves:

```pseudo
function sort_count(a)                          // about n log2(n) steps
    if length(a) <= 1
        return (a, 0)
    middle = length(a) div 2
    (left, inside_left) = sort_count(a[0 .. middle - 1])
    (right, inside_right) = sort_count(a[middle .. end])
    between = cross_reverse(left, right)        // count first, on sorted halves
    out = merge(left, right)                    // then merge as always
    return (out, inside_left + inside_right + between)
```

> [!worked] [2, 4, 3, 5, 1]
> The reverse pairs are (4, 1), (3, 1) and (5, 1): 3. The list has 5 inversions, and (2, 1) and (4, 3) are inversions that are not reverse pairs. For [-5, -2, -3] there are 2: -5 is not more than -4 but is more than -6, and -2 is more than -6.

> [!mistakes]
> - Using < instead of <= in the pointer's test: it counts x = 2y.
> - Restarting the pointer for each y: the pass becomes quadratic.
> - Counting on halves that are not sorted yet.

## B Closest Points to Origin

The task: return the B points nearest to the origin, nearest first, ties by x and then y.

The slow way takes the nearest remaining point away B times, each time looking at everything left: about B n looks, 3,750,000,000 for 100,000 points and B = n / 2. It compares squared distances x² + y², whole numbers that order the points like the distances do, with no square root and no rounding:

```pseudo
function closest_by_taking(points, B)           // about B * n looks
    left = copy of points
    chosen = empty list
    repeat B times
        best = the point of left with the smallest (x*x + y*y, x, y)
        remove best from left
        append best to chosen
    return chosen
```

Sort all the points on the key (x² + y², x, y) and cut at B. A tuple is compared item by item from the first, and the next item only when the earlier ones are equal, so a tie in the distance is settled by x and then y:

```pseudo
function closest(points, B)                     // O(n log n), whatever B is
    ordered = sorted copy of points by key (x*x + y*y, x, y)
    return ordered[0 .. B - 1]
```

> [!worked] Three nearest
> [[1, 3], [-2, 2], [3, 3], [5, -1], [-2, 4]] has the squared distances 10, 8, 18, 26 and 20: the three nearest are [-2, 2], [1, 3], [3, 3]. The four points [2, 0], [0, 2], [-2, 0], [0, -2] are all at distance 2, so by x then y: [-2, 0], [0, -2], [0, 2], [2, 0].

> [!mistakes]
> - A square root: rounding can reverse a tie.
> - abs(x) + abs(y): that is the taxicab distance.
> - No tie-break: equal distances then keep the input order.

## A recipe

1. **Write the slow way and count what it looks at:** every pair, every order, every one-at-a-time move.
2. **Is it about pairs out of order?** Count them while merging: what is stepped over in a merge is what is counted.
3. **Is the test on the pair not a[i] > a[j]?** Keep the merge sort and count the pairs between the sorted halves with a pointer, before the merge.
4. **Is the order itself the problem?** Write it as a key if each item has a value (a tuple for ties), or as a comparator if it is a rule about two items, and check that the rule is consistent.
5. **Check the fast version against the slow one** on many small random lists, with repeated values, zeros and negative numbers in them.
6. **Say what the count can be:** up to n (n − 1) / 2, which does not fit in 32 bits for 100,000 values.

```mermaid
flowchart TD
  Q["Pairs, or an order<br>of items?"] --> P{"Count pairs?"}
  P -->|"yes"| M["Merge sort that counts"]
  M --> T{"Test is a[i] > a[j]?"}
  T -->|"yes"| C1["Add len(left) - i<br>in the merge"]
  T -->|"no"| C2["Pointer over the sorted<br>halves, before the merge"]
  P -->|"no, an order"| O{"One value per item?"}
  O -->|"yes"| K["A key: a number<br>or a tuple"]
  O -->|"no, a rule on two"| X["A comparator"]
```
Figure: Count pairs while merging, or choose the order of the sort.

> [!model] A merge is a zip of two sorted lines of people: when someone from the right line steps in front of the people still waiting in the left line, every one of them is a pair that was out of order, and the sorted line is why you can count them all at once. The order of a sort is the other half: a key hands each item a number to stand on, and a comparator is a referee who looks at two items and says who goes first.

> [!say] "To count the inversions I use merge sort: when the right half's item goes first it is smaller than everything still left in the sorted left half, so I add the length of the left minus i, and a tie goes left. For another test on the pair I count with a pointer over the sorted halves before the merge. For the largest number I sort with a comparator, x before y when x plus y as text beats y plus x, and for the closest points I sort on the tuple of squared distance, x and y."

## Key terms

- **Inversion:** a pair of places i < j with a[i] > a[j]; the number of them says how far a list is from sorted.
- **Cross pairs:** the pairs with one item in the left half and one in the right half of a list that merge sort has cut in two.
- **Comparator:** a rule about two items that says which goes first, returning a negative number, 0 or a positive number.
- **Key function:** a function that gives each item one value (or a tuple) to sort by.
- **Tuple key:** a key of several values, compared first value first, and the next only on a tie.
- **Squared distance:** x² + y², a whole number that orders points like the distance does.
- **Consistent order:** a rule where a before b and b before c always means a before c, which a sort needs.
- **Move:** here, adding 1 to one item.

## Interview questions

### Count the inversions in an array. {basic}

An inversion is a pair i < j with a[i] > a[j]. Use merge sort: the inversions are inside the left half, inside the right half, and between them. In the merge, when the right item goes first it makes a pair with every item still to come in the left half, len(left) − i of them, since the left half is sorted. A tie goes to the left. O(n log n) time and O(n) memory, against O(n²) for every pair.

### Why does the merge count the pairs between the halves correctly? {tricky}

The pairs between the halves are the pairs (x in the left half, y in the right half) with x > y. When y goes into the output, the items of the left half that are still there are exactly the ones bigger than y (the smaller ones went out before it), and the left half is sorted, so they are all the items from the front to the end: len(left) − i. Each pair is counted once, when its right item leaves.

### Count the pairs with a[i] > 2 a[j]. {tricky}

The same merge sort, but the test is not the merge's own comparison, so count it with a pointer before the merge: for each y in the sorted right half, in increasing order, the first item of the sorted left half that is more than 2y only moves right, so one pointer does the pass, and len(left) − i is added for each y. Then merge normally. O(n log n).

### Given a list of numbers, arrange them to form the largest number. {scenario}

Sort by the comparator: x before y when x + y as text is larger than y + x. Sorting by value or by text alone fails (3 and 30). The comparator is consistent because it orders the numbers by x / (10^len(x) − 1). Join the result, and return "0" if it starts with 0.

### Make all the elements of an array unique with the fewest +1 operations. {basic}

Sort, and keep last, the value the previous item ended up with. An item not above last is raised to last + 1, which costs last + 1 − x, and last goes up by 1. O(n log n), and the answer can reach about n² / 2, so use a wide integer.

### Return the B points closest to the origin. {scenario}

Sort on the key (x² + y², x, y) and take the first B: squared distances are whole numbers and give the same order as distances, and the tuple settles ties. O(n log n). For small B a max-heap of size B is O(n log B), and quickselect on the squared distance is O(n) on average.

> [!cheat]
> - Inversions: merge sort, add len(left) − i when the right goes first, a tie goes left; up to n (n − 1) / 2.
> - Another test on the pair: a pointer over the sorted halves, before the merge, never reset.
> - Largest number: x before y when text x + y > text y + x; "0" if all zeros.
> - Unique Elements: sort, raise each item not above last to last + 1, cost last + 1 − x.
> - Closest points: key (x² + y², x, y); no square root.
> - Recipe: slow way, pairs or order, merge to count or key to order, check against the slow way.

**Further reading:** Wikipedia, "Inversion (discrete mathematics)" · Wikipedia, "Merge sort" · Python documentation, "Sorting Techniques" · Wikipedia, "Kendall tau distance" · MDN, "Array.prototype.sort()"
