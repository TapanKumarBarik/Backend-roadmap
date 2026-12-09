# Introduction to Sorting
*put things in order once, and the question that looked hard becomes a walk along neighbours*

> [!oneline] A list is sorted when no value is smaller than the one before it, and sorting is rarely the answer by itself: it is the first line that makes the answer visible, because equal values, the closest pair, the gaps and the cheapest order all sit next to each other afterwards. Selection, bubble and insertion sort take up to about n²/2 comparisons, and bubble and insertion sort make exactly one move per inversion (a pair in the wrong order). In the worst case, any sort that works by comparing needs at least log₂(n!) comparisons, about n log₂ n, and merge sort and the built-in sorts reach it. In practice you call the built-in sort with a key, or a comparator for a rule about a pair, and you rely on stability to sort by several fields. Only a list with very few different values can beat n log n: 0s, 1s and 2s sort in one pass with three pointers.

## What "sorted" means

A list is **sorted** (ascending) when a[0] ≤ a[1] ≤ a[2] ≤ ...: no value is smaller than the one before it. Equal values are allowed. If every value must be strictly larger than the one before, the word is **strictly increasing**. A list with 0 or 1 values is sorted, because there is no pair that could be out of order. To check a list, compare each neighbour pair once: n − 1 comparisons.

A sorting job has three separate parts, and most mistakes come from mixing them up.

| Part | Question | Example |
|---|---|---|
| The rule | Which of two values comes first? | smaller number first; shorter word first; a + b before b + a |
| The algorithm | How are the values moved so the rule holds everywhere? | selection, bubble, insertion, merge, quick |
| The tie-break | What happens to values the rule calls equal? | keep input order (stable) or any order |

```pseudo
function is_sorted(A)
    for i from 1 to length of A - 1
        if A[i] < A[i - 1] then return false         // one pair out of order is enough
    return true                                      // n - 1 comparisons
```

## Three simple sorts

All three are short, correct and slow on big lists. What matters is how each one spends its comparisons and its moves.

**Selection sort.** Each pass finds the smallest value that is not in its place and swaps it to the front. After pass i, the first i + 1 values are final.

```pseudo
function selection_sort(A)
    for i from 0 to length of A - 2
        low = i
        for j from i + 1 to length of A - 1
            if A[j] < A[low] then low = j            // the smallest so far
        swap A[i] and A[low]                         // at most one swap per pass
```

**Bubble sort.** Walk along the list and swap any two neighbours that are out of order. After a walk, the largest value that was not in place has reached the end, so the next walk can stop one place earlier. A walk with no swap means the list is sorted.

```pseudo
function bubble_sort(A)
    end = length of A - 1
    while end > 0
        swapped = false
        for j from 0 to end - 1
            if A[j] > A[j + 1]
                swap A[j] and A[j + 1]
                swapped = true
        if not swapped then return                   // a clean walk: sorted
        end = end - 1
```

**Insertion sort.** Keep the front of the list sorted. Take the next value and slide it left past every larger value, until it meets a value that is not larger.

```pseudo
function insertion_sort(A)
    for i from 1 to length of A - 1
        j = i
        while j > 0 and A[j - 1] > A[j]
            swap A[j - 1] and A[j]                   // one step of the slide
            j = j - 1
```

| | Comparisons | Moves | Stable | Sorted list | Reversed list |
|---|---|---|---|---|---|
| Selection | always n(n − 1)/2 | at most n − 1 | no | still n(n − 1)/2 comparisons | n(n − 1)/2 comparisons |
| Bubble, with the early stop | n − 1 to n(n − 1)/2 | one per inversion | yes | n − 1 comparisons, 0 moves | n(n − 1)/2 of both |
| Insertion | n − 1 plus the inversions, at most | one per inversion | yes | n − 1 comparisons, 0 moves | n(n − 1)/2 of both |

Selection sort is not stable with the usual swap: on [2, 2, 1] the first swap puts the 1 in front and the first 2 behind the second one.

> [!worked] The same four values, three ways
> Take [4, 3, 1, 2]. Six pairs exist, and five of them are out of order: (4,3), (4,1), (4,2), (3,1), (3,2). **Selection:** pass 0 scans 3 values and finds 1 at position 2, swap: [1, 3, 4, 2]; pass 1 finds 2 at position 3, swap: [1, 2, 4, 3]; pass 2 finds 3 at position 3, swap: [1, 2, 3, 4]. That is 6 comparisons and 3 moves. **Bubble:** walk 1 swaps 4 past 3, 1 and 2, giving [3, 1, 2, 4] after 3 comparisons; walk 2 swaps 3 past 1 and 2 ([1, 2, 3, 4], 2 comparisons); walk 3 compares 1 and 2, finds nothing to swap, and stops: 6 comparisons and 5 moves. **Insertion:** 3 slides left past 4; 1 slides past 4 and 3; 2 slides past 4 and 3 and stops at 1: 6 comparisons and 5 moves. Both bubble and insertion made 5 moves, which is exactly the number of inversions.

## Counting the work: inversions

An **inversion** is a pair of positions i < j with A[i] > A[j]. A sorted list has none. A list of n values has at most n(n − 1)/2, reached when it is reversed, because then every pair is out of order.

One step of bubble sort or insertion sort swaps two *neighbours* that are out of order. That changes the order of exactly one pair, and the pair becomes correct. No other pair changes its relative order. So each such step removes exactly **one** inversion, and the number of moves equals the number of inversions at the start.

This explains the costs in the table. On a nearly sorted list (few inversions) insertion sort is fast: n − 1 comparisons plus about one per inversion. On a random list, each pair is out of order half the time, so there are about n(n − 1)/4 inversions, and moving neighbours one at a time can remove only one per step. That makes n² a wall for this whole family. To do better, a sort must move a value far in a single step, which is what merge sort and quick sort do.

```pseudo
function count_inversions(A)                         // simple version, O(n squared)
    count = 0
    for i from 0 to length of A - 2
        for j from i + 1 to length of A - 1
            if A[i] > A[j] then count = count + 1
    return count
```

> [!worked] Inversions of the lecture's shuffled list
> The list [5, 2, 8, 1, 9, 3, 7, 4] has 13 inversions: 5 is larger than 2, 1, 3 and 4 (4); 2 is larger than 1 (1); 8 is larger than 1, 3, 7 and 4 (4); 1 is larger than nothing; 9 is larger than 3, 7 and 4 (3); 3 is not larger than 7 or 4; 7 is larger than 4 (1). The total is 4 + 1 + 4 + 0 + 3 + 0 + 1 = 13. Bubble sort and insertion sort both make 13 moves on it, and the reversed list of 8 has 28 inversions, so both make 28.

## How fast can a comparison sort be?

Suppose a sort learns about the list only by asking "is this value smaller than that one?". With n values there are n! possible orders, and the sort must be able to tell all of them apart. Each comparison has two answers, so after k comparisons it can tell apart at most 2ᵏ cases. To separate n! orders you need 2ᵏ ≥ n!, which is k ≥ log₂(n!). Since log₂(n!) is about n log₂ n − 1.44 n, a comparison sort needs about **n log n** comparisons in the worst case, however clever it is. (A list that is already sorted can be finished in n − 1 comparisons, but a sort has to be right for every order, and the bound is about the hardest ones.)

```mermaid
flowchart TB
  Q1["a < b ?|first comparison"]:::dark -- yes --> Q2["b < c ?"]:::blue
  Q1 -- no --> Q3["a < c ?"]:::blue
  Q2 -- yes --> L1["a b c"]:::green
  Q2 -- no --> Q4["a < c ?"]:::blue
  Q4 -- yes --> L2["a c b"]:::green
  Q4 -- no --> L3["c a b"]:::green
  Q3 -- yes --> L4["b a c"]:::green
  Q3 -- no --> Q5["b < c ?"]:::blue
  Q5 -- yes --> L5["b c a"]:::green
  Q5 -- no --> L6["c b a"]:::green
```
Figure: Sorting three values by comparing. Six orders are the leaves; the longest path asks 3 questions, and 3 is the least that works, since 2² = 4 < 6 ≤ 8 = 2³.

| n | n! orders | least comparisons, ⌈log₂ n!⌉ |
|---|---|---|
| 3 | 6 | 3 |
| 4 | 24 | 5 |
| 5 | 120 | 7 |
| 10 | 3,628,800 | 22 |
| 1,000 | about 4 × 10²⁵⁶⁷ | 8,530 (n log₂ n is about 9,966) |

The bound is about sorts that only *compare*. Counting sort and radix sort look at the digits of a value, not just its order against another value, and they can run in O(n) when the values are small whole numbers. The last section shows the smallest case.

## The built-in sort, keys and stability

In practice you do not write a sort; you call the one the language gives you and say what to sort by. Python's and JavaScript's sorts take O(n log n) time, and both are **stable**: values the rule calls equal keep their input order.

```pseudo
sorted copy   = sort(A)                      // a new list; A is untouched
sort in place = A.sort()                     // changes A, and returns nothing
by a key      = sort(A, key = f)             // f gives one value per item
several keys  = sort(A, key = (f, g))        // a pair compares f first, then g
descending    = sort(A, reverse)             // equal values still keep input order
```

A **key** turns each item into a value that already sorts the right way. A key is worked out once per item, so it is the fast and simple choice. Several fields at once make a tuple key: (score descending, name ascending) is (−score, name) for numbers.

When the answer needs a rule about a *pair* that no key can express, you give a **comparator**, a function of two items that says which comes first. In Python a comparator is wrapped into a key; in JavaScript it is the argument of sort and it returns a negative number, 0 or a positive number.

**Stability** is what lets you sort by several fields one at a time. Sort first by the *least* important field, then stable-sort by the next, and so on: each later sort leaves equal values in the order the earlier ones made.

```mermaid
flowchart LR
  A["Start|Mia B, Ola A, Raj B, Ana A"]:::grey --> B["Pass 1: by name|Ana A, Mia B, Ola A, Raj B"]:::blue
  B --> C["Pass 2: by grade, stable|Ana A, Ola A, Mia B, Raj B"]:::green
```
Figure: Two stable passes give "grade, then name". The second pass cannot disturb the names inside a grade, because equal grades keep the order pass 1 made.

> [!worked] Four students, two ways
> The records are Mia B, Ola A, Raj B and Ana A, and the order wanted is "grade, then name". **With a tuple key:** the keys are (B, Mia), (A, Ola), (B, Raj), (A, Ana), and one sort gives Ana A, Ola A, Mia B, Raj B. **With two stable passes:** sort by name: Ana, Mia, Ola, Raj; then sort by grade, stable: both A's keep their order (Ana before Ola), both B's keep theirs (Mia before Raj). The same answer. If the grade pass were not stable, Ola could come before Ana, and the name order would be lost.

Two traps. In Python the in-place method returns nothing, so `result = A.sort()` leaves `result` empty. In JavaScript, a sort with no comparator converts the values to text and compares them as text, so 100 comes before 25 and 9 comes last: for numbers, always pass a comparator that returns the difference, never `a > b`, which is a true or false value, not a number.

## A comparator of your own: the largest number

Given a list of non-negative numbers, write them one after another to make the largest number. For [3, 30, 34, 5, 9], sorting by value, largest first, gives 34, 30, 9, 5, 3 and the number 3430953. Sorting the text from largest to smallest gives 9, 5, 34, 30, 3 and 9534303, which is close but still wrong, because 330 is larger than 303 and so 3 must come before 30. What matters is how two numbers *combine*.

```pseudo
function comes_first(a, b)                           // a and b are written as text
    if a + b > b + a then return a before b          // "330" against "303"
    if a + b < b + a then return b before a
    return they are equal                            // the same text either way

function largest_number(numbers)
    texts = each number written as text
    sort texts using comes_first
    result = all texts joined
    if the first text is "0" then return "0"         // all zeros: one 0, not 000
    return result
```

The rule is a valid ordering: a + b > b + a says the same as the repeating decimal 0.aaa... being larger than 0.bbb..., which compares ordinary numbers, so it cannot go in a circle. A comparator must always be consistent: if a goes before b then b does not go before a, and if a goes before b and b before c then a goes before c. A rule that breaks this, like rock-paper-scissors, gives an unpredictable order.

> [!worked] Why 824 comes before 8247
> The texts are "824" and "8247". Joined as 824 + 8247 they make 8248247; joined as 8247 + 824 they make 8247824. The first is larger (8248 against 8247, at the fourth digit), so 824 goes first and the answer is 8248247. Sorting the plain text from largest to smallest would put 8247 first, because it starts the same way and is longer, and give the smaller 8247824; for 3 and 30 it would put 30 first and give 303 instead of 330. The comparator looks at the combined text every time, so it gets both right, and for [3, 30, 34, 5, 9] it gives 9, 5, 34, 3, 30 and the number 9534330.

## Sorting as a first step

Most problems in this lecture have one shape: sort, then look at neighbours or at positions. The sort is one line. The thinking goes into what the sorted list lets you see.

**Repeats.** Sorting puts equal values next to each other, so a duplicate is a pair of neighbours, found in one pass after O(n log n), instead of comparing every pair in O(n²). With a hash set it is O(n) on average; sorting is the option that needs no set.

**Noble integer.** A value p is noble if exactly p other values are strictly greater than it. After sorting, the number of values larger than A[i] is n − 1 − i, *if* A[i] is the **last copy** of its value. With duplicates, an earlier copy counts its own later copies as larger, which they are not. So test an index only when the next value is different (or when it is the last index).

```pseudo
function has_noble(A)
    sort A
    n = length of A
    for i from 0 to n - 1
        if i == n - 1 or A[i] != A[i + 1]            // the last copy of this value
            if A[i] == n - 1 - i then return true    // that many values are larger
    return false
```

> [!worked] Noble integer, with a trap
> [1, 5, 5, 2] sorts to [1, 2, 5, 5]. Index 0: 1 against n − 1 − 0 = 3: no. Index 1: the value 2 is followed by a different value, and 2 equals n − 1 − 1 = 2: **noble**, since exactly two values (the two 5s) are larger. Now [2, 2, 2]: index 0 sees 2 = n − 1 − 0 = 2, which looks noble, but it is not the last copy, and no value in this list has anything larger than it. Only the last index counts, and 2 ≠ 0. The answer is **no noble integer**. Testing every index would have said yes.

**A cost that depends on the order.** Remove the elements of a list one at a time; removing an element costs the sum of everything still in the list, itself included. The cheapest order removes the **largest first**. The proof is an exchange argument: look at two neighbours in the order, x removed right before y, with x < y, and let S be the sum just before x. In that order the two removals cost S + (S − x). Swap them and they cost S + (S − y), which is smaller because y > x. So a smaller value before a larger one can always be improved, and the best order has none: it is descending.

```pseudo
function least_removal_cost(A)
    sort A from largest to smallest
    left = sum of A
    total = 0
    for each value v in A
        total = total + left                         // the cost includes v itself
        left = left - v
    return total
```

> [!worked] Cheapest order for [2, 5, 3]
> The sum is 10. **Largest first** (5, 3, 2): costs 10, then 10 − 5 = 5, then 5 − 3 = 2: total **17**. **Smallest first** (2, 3, 5): costs 10, then 8, then 5: total 23. The exchange argument on the first pair of the second order: S = 10, x = 2 removed before y = 3 would cost 10 + 8 = 18 for the two, and swapping them costs 10 + 7 = 17, a saving of 1, which is exactly y − x.

**An arithmetic progression.** The values 1, 3, 5, 7 have the same gap between neighbours. If any rearrangement of a set is an arithmetic progression, then the sorted order is one too, since a progression with a positive gap is already increasing and one with a negative gap is its reverse. So: sort, and check that every neighbour gap is the same. Lists of 1 or 2 values always qualify.

```pseudo
function is_arithmetic(A)
    sort A
    if length of A <= 2 then return true
    gap = A[1] - A[0]
    for i from 2 to length of A - 1
        if A[i] - A[i - 1] != gap then return false
    return true
```

## Beating n log n: three values

The n log n wall is for sorts that compare. A list with only three different values, 0, 1 and 2, can be sorted in **one pass**, in place, with three pointers. Everything before **lo** is a 0. From lo to mid − 1 it is all 1s. From **mid** to **hi** the values have not been looked at. Everything after **hi** is a 2. Look at A[mid]:

- a **0** belongs in the front block: swap it with A[lo], then move lo and mid on
- a **1** is already in the middle block: move mid on
- a **2** belongs in the back block: swap it with A[hi], and move hi back. **Mid does not move**, because the value swapped in from the back has not been looked at yet

```pseudo
function sort_colors(A)
    lo = 0, mid = 0, hi = length of A - 1
    while mid <= hi
        if A[mid] == 0
            swap A[lo] and A[mid]
            lo = lo + 1, mid = mid + 1
        else if A[mid] == 1
            mid = mid + 1
        else
            swap A[mid] and A[hi]
            hi = hi - 1                              // mid stays: A[mid] is new
```

Every look either moves mid forward or moves hi back, so the unseen block shrinks by one each time and the loop ends after n looks: O(n) time and O(1) extra memory. The invariant that makes it correct: at every step the four blocks (0s, 1s, unseen, 2s) cover the list exactly.

> [!worked] One pass over [1, 2, 0, 1, 2, 0]
> Pointers start at lo = 0, mid = 0, hi = 5.
> 1. A[0] = 1: a 1 stays. mid = 1. List [1, 2, 0, 1, 2, 0].
> 2. A[1] = 2: swap with A[5] = 0. hi = 4. List [1, 0, 0, 1, 2, 2]. Mid stays at 1, and now holds a 0.
> 3. A[1] = 0: swap with A[lo = 0] = 1. lo = 1, mid = 2. List [0, 1, 0, 1, 2, 2].
> 4. A[2] = 0: swap with A[lo = 1] = 1. lo = 2, mid = 3. List [0, 0, 1, 1, 2, 2].
> 5. A[3] = 1: stays. mid = 4.
> 6. A[4] = 2: swap with A[hi = 4], itself. hi = 3. Now mid = 4 > hi = 3, so the loop ends.
> Six looks for six values, 4 swaps (one of them with itself), and the list is [0, 0, 1, 1, 2, 2]. No sort call was needed, and no second list.

> [!mistakes]
> - **`sort()` on numbers in JavaScript with no comparator:** it sorts as text, so 100 comes before 25.
> - **A comparator that returns `a > b`:** a true or false value is not a negative number, 0 or a positive number.
> - **`result = A.sort()` in Python:** the in-place sort returns nothing.
> - **A comparator that breaks consistency,** such as `a <= b` for "equal", or one that goes in a circle.
> - **Testing every index for a noble integer,** not only the last copy of each value.
> - **Moving mid after swapping with hi** in the flag sort: the value that arrives has not been looked at.
> - **Sorting by the most important field last with an unstable sort,** which loses the order of the earlier pass.
> - **A sort inside a loop:** n sorts of n values is n × n log n. Sort once, outside.
> - **Joining the largest-number answer without a check for all zeros:** [0, 0] gives "00".
> - **Treating a sort as O(n) in a cost count:** every comparison sort takes at least n log n, however short the call looks.

> [!model] Think of a deck of cards. Insertion sort is how most people sort a hand: take the next card and slide it left into the sorted part. Selection sort is picking the smallest card from the pile each time. Bubble sort is fixing neighbours that are the wrong way round, again and again, like straightening a crowd by letting each person swap with the neighbour. For all three, the work is the number of pairs of cards that are in the wrong order. A faster method has to move a card a long way in one go. And the three-colour sort is a card dealer separating a pile of red, white and blue: the reds go to the left edge, the blues to the right edge, and whatever is not looked at yet stays in the middle.

> [!say] "Sorting costs O(n log n), which is the least a comparison sort can do in the worst case, because n values have n! orders and each comparison halves the possibilities at best. I'd call the built-in sort with a key, a tuple key for several fields, and write a comparator only when the rule is about a pair, as in the largest number, where a goes before b if a + b is larger than b + a. Sorting is usually the first step: once it is sorted, repeats, gaps and the cheapest order are all about neighbours. For a list of only 0s, 1s and 2s I'd skip the sort and use three pointers, one pass, no extra memory."

## Key terms

- **Sorted:** each value is not smaller than the one before it.
- **Strictly increasing:** each value is larger than the one before it, so no repeats.
- **Inversion:** a pair of positions i < j with A[i] > A[j].
- **Stable sort:** values the rule calls equal keep their input order.
- **In place:** the sort uses a constant amount of extra memory beyond the list.
- **Comparison sort:** a sort that learns about the data only by comparing two values.
- **Key:** a value computed from each item that sorts the way you want.
- **Comparator:** a function of two items that says which one comes first.
- **Exchange argument:** a proof that swapping two neighbours that are out of the chosen order never makes the answer worse.
- **Timsort:** the stable sort of Python and, in V8, of JavaScript; it uses runs that are already in order.
- **Dutch national flag:** sorting values of three kinds in one pass with three pointers.
- **Decision tree:** every comparison as a node and every possible order as a leaf; its depth is the number of comparisons.

## Interview questions

### What does it mean for a sort to be stable, and when does it matter? {basic}

Records the rule calls equal stay in their input order. It matters when the input order carries meaning, such as time, and when you sort the same data by one field after another: the last pass keeps the earlier order inside each group, so you sort the least important field first. Python's and JavaScript's built-in sorts are stable; a typical selection sort and a plain quick sort are not.

### How do selection, bubble and insertion sort work, and what do they cost? {basic}

Selection sort finds the smallest value left and swaps it to the front: always about n²/2 comparisons, at most n − 1 swaps. Bubble sort swaps out-of-order neighbours along the list, stopping early on a clean walk. Insertion sort slides each value left into the sorted part. Bubble and insertion sort make one move per inversion, so they cost O(n²) on average and O(n) on a nearly sorted list.

### What is an inversion, and why does it matter? {basic}

A pair of positions i < j with A[i] > A[j]. A sorted list has 0, a reversed one has n(n − 1)/2. Swapping two neighbours removes exactly one inversion, so bubble sort and insertion sort need exactly as many moves as there are inversions. That is also why they are quick on a nearly sorted list and slow on a random one, which has about n(n − 1)/4.

### How do you sort numbers correctly in JavaScript? {basic}

Pass a comparator that returns a number: `(a, b) => a - b` for ascending. Without it, sort converts the values to text and compares text, so 100 comes before 25 and 9 comes last. Never return `a > b`: a true or false value does not tell the sort which of three outcomes it is. For values that may be huge or non-finite, compare with `<` and `>` and return −1, 0 or 1 instead of subtracting.

### Why can no comparison sort beat n log n in the worst case? {tricky}

n values can be in n! orders and the sort must tell them apart. Each comparison has two answers, so after k comparisons it can separate 2ᵏ cases at most; it needs 2ᵏ ≥ n!, so k ≥ log₂(n!), which is about n log₂ n. The picture is a binary tree with n! leaves, whose depth is at least log₂(n!). The proof says nothing about sorts that look inside values, such as counting sort or radix sort.

### Why must a comparator be consistent, and how do you know a + b against b + a is? {tricky}

If a rule is not an ordering, the result depends on which pairs the algorithm happens to compare, and some libraries fail outright. For the largest number, a + b > b + a says that the repeating decimal 0.aaa... is larger than 0.bbb..., which compares ordinary numbers. So it cannot go in a circle, and equal texts are equal both ways. That makes the order total, and sorting by it puts the best first.

### Why test only the last copy of a value for the noble integer? {tricky}

After sorting, the count of larger values for A[i] is n − 1 − i only if everything after i is strictly larger, which is true only for the last copy. An earlier copy has its own later copies after it, and they are not larger. With [2, 2, 2], testing every index sees 2 = n − 1 − 0 at index 0 and reports yes, though nothing is larger than a 2.

### In the three-colour sort, why does mid move after a swap with lo but not after a swap with hi? {tricky}

The value that arrives at mid from lo was already looked at: everything from lo up to mid is a 1 (or lo is mid itself), so what arrives is a 1 and is in the right block. The value that arrives from hi comes from the unseen part, so nothing is known about it, and it must be looked at next. Moving mid past it would skip a value that could be a 0 or a 2.

### Rank players by score, highest first, and by sign-up time for equal scores, with a sort that has no tuple key. How? {scenario}

Use two stable passes with the least important field first: sort by sign-up time, then sort by score descending. Stability keeps the time order inside each equal score. If the sort is not guaranteed stable, build one key (−score, time) and sort once. Check the result on a case with two equal scores and different times.

### A log feed arrives almost in time order, with a few late entries. Which sort fits and why? {scenario}

The built-in sort, because Timsort looks for runs that are already in order and does close to n work when most of the data is. Insertion sort is also good here, since it costs n − 1 plus the number of inversions, and a few late entries add few. A sort that always does n log n work, or one that is quadratic on sorted input, is the wrong choice.

### A stream carries tasks tagged high, normal or low, and they must be grouped by tag as they are read, in memory, once. What do you do? {scenario}

Only three values, so no general sort is needed: use the three-pointer pass, with low as 0, normal as 1 and high as 2, or count each tag and write them back. Either is O(n) time and O(1) extra memory, and the list is read once. If the order inside each tag must be kept, counting alone loses the records, and the three-pointer swaps do not keep that order; use a stable bucket pass instead.

> [!cheat]
> - Sorted: a[0] ≤ a[1] ≤ ...; check n − 1 neighbours.
> - Selection: n(n − 1)/2 comparisons, at most n − 1 swaps. Bubble and insertion: one move per inversion.
> - Inversions: at most n(n − 1)/2; a random list has about half.
> - A comparison sort needs at least log₂(n!) ≈ n log₂ n comparisons in the worst case.
> - Python: sorted() makes a new list; A.sort() returns None. JavaScript: sort((a, b) => a - b) for numbers.
> - Sort by several fields: a tuple key, or stable passes with the least important field first.
> - Largest number: a before b when a + b > b + a; all zeros give "0".
> - Repeats, closest pair, gaps, arithmetic progression: sort, then compare neighbours.
> - Noble integer: test the last copy of each value only.
> - Cheapest removal order: largest first, by the exchange argument.
> - 0s, 1s and 2s: lo, mid, hi; a 0 swaps with lo, a 2 swaps with hi, mid stays on a 2.

**Further reading:** Wikipedia, "Sorting algorithm", "Selection sort", "Bubble sort", "Insertion sort", "Inversion (discrete mathematics)", "Comparison sort", "Timsort" and "Dutch national flag problem" · Donald Knuth, *The Art of Computer Programming*, volume 3, "Sorting and Searching", section 5.3.1 on the lower bound · Edsger Dijkstra, *A Discipline of Programming*, the Dutch national flag problem · Python documentation, "Sorting HOW TO" · MDN, "Array.prototype.sort".
