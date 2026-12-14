# Subsets
*every way to take some of the items: how many there are, three ways to list them, and when not to*

> [!oneline] A set of n items has 2ⁿ subsets, because each item is in or out. They can be listed by a take-or-leave recursion (2ⁿ⁺¹ − 1 calls, n + 1 deep), by a mask counting from 0 to 2ⁿ − 1, or in Gray order, which changes one item at a time so that a running sum costs one step per subset. All are about 2ⁿ work, so they suit n up to about 20; for repeated items choose a number of copies, and for totals count each item's contribution instead of listing.

## How many subsets

A **subset** takes none, some or all of the items, in any order. The empty set and the whole set are both subsets. It is not the same as a **subarray**, which is a run of neighbours, or a **subsequence**, which keeps the order of the items and is the subject of the next lecture.

Each of the n items is in or out, so the number of subsets is 2 × 2 × … × 2 = **2ⁿ**. The number with exactly k items is C(n, k), the entry of Pascal's triangle in row n, and a row adds up to 2ⁿ.

> [!worked] Twenty toppings
> A pizza place offers 20 toppings, and a pizza is any subset of them. The number of pizzas is 2²⁰ = **1,048,576**, and one a minute would take about two years. The number with exactly 3 toppings is C(20, 3) = 20 × 19 × 18 / 6 = **1,140**. Counting took one line each; listing the pizzas is a different job.

> [!worked] The sizes for 5 and for 10 items
> For 5 items the numbers of subsets of size 0 to 5 are 1, 5, 10, 10, 5, 1, which add up to 32. For 10 items they are 1, 10, 45, 120, 210, 252, 210, 120, 45, 10, 1, which add up to 1,024. There are 252 subsets with exactly 5 items and only one with none or with all ten.

How long does it take to list them? At a million subsets a second:

| Items | Subsets | Time |
|---|---|---|
| 10 | 1,024 | under a second |
| 20 | 1,048,576 | 1.0 seconds |
| 30 | 1,073,741,824 | 17.9 minutes |
| 40 | 1,099,511,627,776 | 12.7 days |
| 50 | 1,125,899,906,842,624 | 35.7 years |
| 60 | 1,152,921,504,606,846,976 | 36,533.9 years |

Counting subsets costs nothing at any n. **Listing** them is for n of about 20 or less, and the rest of this guide is about how to list them well and when to avoid listing.

## Take it or leave it

Decide about the items one at a time: leave the item out, then take it, and ask the same question about the next item. When every item has been decided, what was taken is one subset.

```pseudo
function decide(i, taken)
    if i equals the number of items then record a COPY of taken and return
    decide(i + 1, taken)                        // leave item i out
    add item i to taken
    decide(i + 1, taken)                        // take item i
    remove item i from taken                    // undo, for the caller
```

```mermaid
flowchart TD
  A["item a"]:::blue --> B1["item b|a left out"]:::orange
  A --> B2["item b|a taken"]:::orange
  B1 --> L1["none"]:::green
  B1 --> L2["b"]:::green
  B2 --> L3["a"]:::green
  B2 --> L4["a, b"]:::green
```
Figure: Two items make four leaves, one for each subset. At each level the left branch leaves the item out and the right branch takes it.

Two details matter. The taken list is **one list that is changed and changed back**, so when a subset is recorded it must be a **copy**: recording the list itself would store the same list eight times, all empty by the end. And the **undo** after the second call puts the list back as the caller left it, so the next branch starts clean. Making a choice, going on, and undoing it is called backtracking.

> [!worked] The events for three items, in order
> The recursion does these things, one after the other: decide a: leave; decide b: leave; decide c: leave; **record none**; decide c: take (taken: c); **record c**; undo c (taken: none); decide b: take (taken: b); decide c: leave; **record b**; decide c: take (taken: bc); **record bc**; undo c (taken: b); undo b (taken: none); and the same again with a taken. In all that is 29 events: 7 times leaving an item, 7 times taking one, 8 records and 7 undos. There are 15 calls, and the subsets come out as none, c, b, bc, a, ac, ab, abc.

Each call makes two calls with one item fewer to decide: T(n) = 2T(n − 1) + 1, the Hanoi recurrence, so there are **2ⁿ⁺¹ − 1 calls**, of which the 2ⁿ at the bottom are the subsets, and only **n + 1 are waiting** at once.

| Items | Subsets | Calls | Waiting at most | Items written in all |
|---|---|---|---|---|
| 1 | 2 | 3 | 2 | 1 |
| 2 | 4 | 7 | 3 | 4 |
| 3 | 8 | 15 | 4 | 12 |
| 4 | 16 | 31 | 5 | 32 |
| 5 | 32 | 63 | 6 | 80 |
| 6 | 64 | 127 | 7 | 192 |
| 10 | 1,024 | 2,047 | 11 | 5,120 |

The last column is n × 2ⁿ⁻¹, because each item is in half of the subsets. Once n is above 4 the copying costs more than the calls: the brute-force cost of trying every subset is O(2ⁿ · n).

**Cutting a branch.** The recursion can stop a branch that cannot lead anywhere. Say the items are positive and the sum of the subset must not pass a limit: add the taken item to a running total, and return at once when the total is over the limit.

```pseudo
function decide(i, taken, total)
    if total is more than the limit then return          // cut: nothing below can work
    if i equals the number of items then record a copy of taken and return
    decide(i + 1, taken, total)
    add item i to taken
    decide(i + 1, taken, total plus item i)
    remove item i from taken
```

> [!worked] Twenty items of 5, with a limit of 10
> With the cut the recursion makes **2,701** calls and finds **211** subsets (1 empty, 20 with one item and 190 with two). Without the cut it makes 2²¹ − 1 = **2,097,151** calls. Ten items of 5 with the same limit make 351 calls against 2,047. The saving is the point of using the recursion for a search.

> [!mistakes]
> - Recording `taken` and not a copy of it. Every entry is the same list, and it is empty when the recursion ends.
> - Leaving out the undo. The taken list then keeps items from other branches, and the subsets get longer and wrong.
> - Mixing up calls and subsets. The calls are 2ⁿ⁺¹ − 1; the subsets are the 2ⁿ at the bottom.
> - Forgetting that writing out the subsets is itself work: n × 2ⁿ⁻¹ items.

## Masks

Count a number `mask` from 0 to 2ⁿ − 1 and read bit i as "item i is in". Testing the bit is `mask shifted right by i, and 1`.

```pseudo
function subsets_by_masks(items)
    n = the number of items
    for mask from 0 to 2 to the n minus 1
        subset = the items i from 0 to n minus 1 whose bit i of mask is 1
        record subset
```

> [!worked] The eight masks of a, b, c
> With a as item 0: mask 0 is none, 1 is {a}, 2 is {b}, 3 (011) is {a, b}, 4 is {c}, 5 (101) is {a, c}, 6 (110) is {b, c} and 7 is {a, b, c}. In the other direction, {b, d} of the items a, b, c, d is bits 1 and 3: 2 + 8 = 10 (1010), and mask 13 (1101) is bits 0, 2 and 3: {a, c, d}.

The list has the same eight subsets as the recursion in a different order: the masks give none, a, b, ab, c, ac, bc, abc, and the recursion gives none, c, b, bc, a, ac, ab, abc. A mask counts in binary, so the lowest bit, item a, changes at every step.

| | Recursion | Masks |
|---|---|---|
| The code | a helper with an undo | one loop and a shift |
| Stopping a branch early | easy | not possible: the loop is over all 2ⁿ |
| A subset as a number | no | yes: it indexes an array of answers |
| How big n can be | about 20 | below 31 (a 32-bit integer) |

> [!mistakes]
> - A mask for 40 items. In JavaScript `1 << 31` is already negative, and 2⁴⁰ masks could not be visited anyway.
> - Mixing up the item number and the bit's value: item 3 is the bit worth 8, not the number 3.
> - Using a mask when the problem needs a cut. The loop cannot skip the subsets under a branch.

## Repeated items

[1, 2, 2] has 2³ = 8 take-or-leave subsets, but they are not all different: taking the first 2 or the second 2 gives the same subset, so `[2]` appears twice and `[1, 2]` twice. To list each different subset once, go through the **different values** and choose **how many copies** of each to take, from none to all of them.

```pseudo
function choose(i, taken)
    if i equals the number of different values then record taken and return
    for copies from 0 to the count of value i
        choose(i + 1, taken followed by copies of value i)
```

The number of different subsets is the product of (copies + 1) over the values.

> [!worked] Two lists with repeats
> For [1, 2, 2], the value 1 has one copy (2 choices) and 2 has two (3 choices): 2 × 3 = **6** different subsets, in this order: none, 2, 2 2, 1, 1 2, 1 2 2, against 8 take-or-leave subsets. For [1, 2, 2, 3, 3, 3] it is 2 × 3 × 4 = **24**, against 2⁶ = 64. For [5, 5, 5, 7, 7] it is 4 × 3 = **12**, against 32.

The other well-known solution sorts the list and skips an item equal to the one before it when that one was left out. It needs equal items side by side; choosing copies counts the repeats itself and needs no sort.

> [!mistakes]
> - Using take-or-leave on every copy and then removing duplicates with a set. It works, but it does 2ⁿ work to find a smaller number of answers.
> - Skipping an equal item without checking whether the one before it was taken. Then [2, 2] itself would never be listed.

## The Gray order

Counting through the masks changes many bits at once: 011 to 100 removes two items and adds a third. The Gray order visits the same masks changing **exactly one bit** each time: the mask at step k is `k xor (k shifted right by one)`, and the item that changes at step k is the **lowest 1 bit of k**, the same rule that picks the disk in the Tower of Hanoi.

| Step k | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|
| Counting mask | 001 | 010 | 011 | 100 | 101 | 110 | 111 |
| Bits that change | 1 | 2 | 1 | 3 | 1 | 2 | 1 |
| Gray mask | 001 | 011 | 010 | 110 | 111 | 101 | 100 |
| Bits that change | 1 | 1 | 1 | 1 | 1 | 1 | 1 |
| Item that changes (Gray) | 0 | 1 | 0 | 2 | 0 | 1 | 0 |

```mermaid
flowchart LR
  g0["000"]:::blue --> g1["001"]:::orange --> g2["011"]:::orange --> g3["010"]:::orange --> g4["110"]:::green --> g5["111"]:::green --> g6["101"]:::green --> g7["100"]:::green
```
Figure: The Gray order of three bits. Each neighbour differs in exactly one bit, so each step adds one item or removes one.

Counting order changes 2ⁿ⁺¹ − n − 2 bits in all and up to n at one step, and the Gray order changes 2ⁿ − 1 bits, always one at a time:

| Items | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| Changes, counting order | 1 | 4 | 11 | 26 | 57 | 120 |
| Changes, Gray order | 1 | 3 | 7 | 15 | 31 | 63 |

That is the point. If you know the sum of the subset you are on, the next subset's sum is that number plus or minus **one** item.

```pseudo
function subset_sums_by_walking(values)
    mask = 0, total = 0, sums = [0]
    for k from 1 to 2 to the n minus 1
        bit = the position of the lowest 1 bit of k
        flip bit in mask
        if bit is now in the mask then add values[bit] to total else subtract it
        append total to sums
    return sums
```

> [!worked] Items 3, 5 and 9
> The items that change at steps 1 to 7 are 0, 1, 0, 2, 0, 1, 0 and the running sum goes 3, 8, 5, 14, 17, 12, 9. With the starting 0 these are the eight subset sums (0, 3, 5, 8, 9, 12, 14 and 17 when sorted), each reached by one addition or subtraction. Step 3 removes item 0 (3) from {a, b} (sum 8) and leaves {b} with 5; step 4 adds item 2 (9) and reaches {b, c}: 14.

> [!worked] Twelve items
> For the items 1, 4, 9, …, 144 the walk finds all 4,096 subset sums with **4,095** additions or subtractions. Recounting each subset from nothing needs 12 × 2¹¹ = **24,576** additions. The two methods give the same set of sums.

> [!mistakes]
> - Flipping the wrong bit: it is the lowest 1 bit of the **step number** k, not of the mask.
> - Updating the sum with the wrong sign. Look at the bit after the flip: if it is now in the mask the item entered (add), otherwise it left (subtract).
> - Expecting the same order as counting. The set of subsets is the same; the sequence is different.

## Do not list: count the contributions

Many questions about all the subsets can be answered by asking how often each item is used. Fix one item as "in": the other n − 1 items are free, 2ⁿ⁻¹ ways. So every item is in **exactly half** of the subsets, and the **sum of all the subset sums is (the sum of the items) × 2ⁿ⁻¹**.

> [!worked] Two, three, five
> The items add up to 10 and each is in 2² = 4 of the 8 subsets: 10 × 4 = **40**. Listing agrees: the subset sums are 0, 2, 3, 5, 5, 7, 8 and 10, and they add up to 40.

> [!worked] Sixty items
> For the numbers 1 to 60 the items add up to 1,830, and the answer is 1,830 × 2⁵⁹ = 1,054,923,176,715,264,983,040. Nobody could list 2⁶⁰ subsets, and the formula took one multiplication. For 3, 1, 4, 1, 5 the same formula gives 14 × 16 = 224, which listing confirms.

The same idea counts the **subarrays**. Item i of n items is in (i + 1)(n − i) subarrays: i + 1 choices for where the subarray starts (at or before the item) times n − i for where it ends (at or after it). For four items the counts are 4, 6, 6 and 4, which add up to 20.

> [!mistakes]
> - Listing the subsets to add them. Ask first whether each item's share is the same.
> - Using 2ⁿ instead of 2ⁿ⁻¹. An item is in half of the subsets, not all of them.
> - Applying the subset count to subarrays. Subarrays are not all equally likely to contain an item: the middle ones are in more.

## Two groups

**A group of b and the rest, as far apart as possible.** If the group of b has the sum g and the total of everything is t, the other group has t − g and the difference is |g − (t − g)| = **|2g − t|**. As the group changes, g ranges between a smallest and a largest value, and |2g − t| is biggest at one end, never in the middle. So the best group is the **b smallest numbers or the b biggest**: sort, add up the first b and the last b, and take the better. Trying every group would be about 2ⁿ work; sorting is n log n.

> [!worked] Group of 3 from 3, 1, 4, 1, 5, 9, 2, 6
> Sorted, the numbers are 1, 1, 2, 3, 4, 5, 6, 9 and the total is 31. The three smallest add to 4: |8 − 31| = 23. The three biggest add to 20: |40 − 31| = 9. The answer is **23**. Here the smallest group wins.

> [!worked] When the biggest group wins
> For −3, −1, −4 with a group of 1 the total is −8. The smallest number, −4, gives |−8 + 8| = 0; the biggest, −1, gives |−2 + 8| = **6**. With negative numbers either end can win, which is why both must be tried. For 1, 2, 3, 10 with a group of 1 the smallest wins (14 against 4).

**Two groups as close as possible.** For a split with group sum g the difference is |t − 2g|, and there is no greedy rule that always finds the smallest, so every group is tried, with a mask. The sum of a mask is the sum of the mask without its lowest 1 bit plus the number at that bit, so every group costs one addition.

```pseudo
function smallest_difference(numbers)
    total = the sum of numbers
    sums = a list of 2 to the n zeros, best = total
    for mask from 1 to 2 to the n minus 1
        low = mask and negative mask                       // the lowest 1 bit
        sums[mask] = sums[mask without low] + the number at the position of low
        best = the smaller of best and |total minus 2 times sums[mask]|
    return best
```

> [!worked] Eight numbers
> For 3, 1, 4, 1, 5, 9, 2, 6 the total is 31, which is odd, so the groups cannot be equal, and the best possible difference is 1. It is reached: {9, 6} adds to 15 and the rest, 3, 1, 4, 1, 5 and 2, adds to 16. For [1, 2, 3, 4] the answer is 0 ({1, 4} and {2, 3}), for [100, 1, 1] it is 98, and for [10] it is 10.

For 16 numbers the loop makes 65,536 steps; for 40 it would make over a trillion and not finish. The problem of splitting into two equal sums is a close relative of subset sum, and what is known for subset sum: trying every subset is O(2ⁿ · n), meet in the middle (list the sums of each half and combine them) is about 2ⁿ/² with more memory, dynamic programming is pseudo-polynomial, and the problem is NP-complete.

> [!mistakes]
> - Taking only the biggest numbers for the maximum difference. Negative numbers (and totals that favour the other end) make the smallest group win.
> - Starting `best` at 0 in the partition search, which says every list splits evenly. Start at the total.
> - Forgetting the empty group is allowed. The split of everything against nothing is a candidate, and it is the answer for a single number.
> - Trusting a greedy rule from one example. Check it against all the groups on a few hundred small lists.

## Subsets of a subset

Sometimes the items are the 1 bits of a mask, and you need all the subsets of **that**. Start with `sub = mask` and repeat `sub = (sub − 1) and mask` until 0 has been listed. Subtracting 1 clears the lowest 1 bit and sets all the bits below it, and the `and` cuts the result back to the bits of the mask, which is the next smaller submask. Each submask is visited once, in decreasing order.

```pseudo
function submasks(mask)
    sub = mask
    loop
        record sub
        if sub is 0 then stop
        sub = (sub minus 1) and mask
```

> [!worked] The submasks of 1011
> 1011 has three 1 bits, so it has 2³ = 8 submasks, and the loop lists them as 1011, 1010, 1001, 1000, 0011, 0010, 0001 and 0000: from the mask itself down to 0.

Over **all** masks of n bits, the total number of (mask, submask) pairs is **3ⁿ**, because each bit is in one of three states: not in the mask, in the mask but not in the submask, or in both. For n = 1 to 8 the totals are 3, 9, 27, 81, 243, 729, 2,187 and 6,561. So a search over "every set and every part of it" is possible for n of about 15 to 20.

> [!mistakes]
> - Writing the loop as `while sub > 0`, which never lists 0, the empty submask.
> - Forgetting the `and mask`: subtracting 1 alone also visits numbers that are not submasks.

## Choosing

```mermaid
flowchart TD
  Q["A question about|all subsets"]:::blue --> C{"Is a count or a|total enough?"}
  C -->|"yes"| F["Count: 2^n, C(n,k),|each item in half"]:::green
  C -->|"no"| N{"How big is n?"}
  N -->|"about 20 or less"| H{"What do you need?"}
  N -->|"40 or more"| X["Another idea:|meet in the middle, DP"]:::pink
  H -->|"cut branches, search"| R["Take or leave,|with an undo"]:::orange
  H -->|"a number per subset"| M["Masks 0 to 2^n - 1"]:::orange
  H -->|"a running sum or count"| G["Gray order,|one item per step"]:::orange
```
Figure: Count first. List only when you must, and then choose by what you need from each subset.

## A recipe

1. **Count first:** 2ⁿ, C(n, k), the product of (copies + 1), or "each item is in half".
2. If a total over all subsets is wanted, count each item's share before thinking of listing.
3. If you must list, choose: the recursion when branches can be cut, masks when the subset must be a number, the Gray order when a value can be updated one item at a time.
4. Check a greedy rule against the full search on small lists.

> [!model] A restaurant menu with n dishes, where a meal is any combination of dishes. Counting the meals is one line of arithmetic: each dish is in or out. Writing every meal down is a different job, and it doubles with every new dish.

> [!say] "A set of n items has 2ⁿ subsets, so I count before I list. If I do list them I use take-or-leave recursion, with an undo, when I can cut branches, a mask when each subset needs a number, and Gray order when I can update a running sum one item at a time. For totals I count how many times each item is used, and for repeated items I choose how many copies of each value."

## Key terms

- **Subset:** some, none or all of the items; a set of n items has 2ⁿ of them.
- **Power set:** the set of all the subsets of a set.
- **Take-or-leave:** deciding about one item at a time, to leave it out or take it.
- **Backtracking:** making a choice, going on, and undoing it when the call returns.
- **Mask:** a number whose bit i says that item i is in the subset.
- **Gray order:** visiting all the masks with one bit changing each step; the changing item is the lowest 1 bit of the step number.
- **Running sum:** a total updated by one addition or subtraction as one item enters or leaves.
- **Submask:** a mask whose 1 bits are among those of another mask.
- **Contribution:** how often an item is counted in a total: 2ⁿ⁻¹ over all subsets, (i + 1)(n − i) over all subarrays.
- **Meet in the middle:** listing the sums of each half of the items and combining them, about 2ⁿ/² instead of 2ⁿ.

## Interview questions

### Generate all subsets of a list. {basic}

For each item, leave it out or take it and recurse on the next item; at the end of the list record a copy of what was taken, and remove the item you took after the second call. There are 2ⁿ⁺¹ − 1 calls, n + 1 deep, and 2ⁿ subsets, and the copying costs O(n · 2ⁿ). Without recursion, count a mask from 0 to 2ⁿ − 1 and read bit i as "item i is in".

### How many subsets are there, and how many have exactly k items? {basic}

2ⁿ in all, because each of the n items is in or out. With exactly k items there are C(n, k), the entry of Pascal's triangle in row n, and the row adds up to 2ⁿ. For 10 items the sizes are 1, 10, 45, 120, 210, 252, 210, 120, 45, 10, 1.

### Generate all the different subsets of a list with repeated numbers. {tricky}

Take-or-leave on each copy lists a subset more than once. Either sort and skip an item equal to the one before it when that one was left out, or go through the different values and choose how many copies to take, from none to all: the number of different subsets is the product of (copies + 1).

### Find the sum of all subset sums of n numbers. {tricky}

Do not list them. Each number is in exactly half of the subsets, 2ⁿ⁻¹ of 2ⁿ, so the answer is the sum of the numbers times 2ⁿ⁻¹, in O(n). Counting by contribution also gives the sum of all subarray sums: item i is in (i + 1)(n − i) subarrays.

### Split n numbers into a group of b and the rest so the sums are as far apart as possible. {tricky}

The difference is |2g − t|, g being the sum of the group of b and t the total, so the best group is at an end of the range of g: the b smallest or the b biggest numbers. Sort, try both, take the larger difference, in O(n log n). I would test it against all groups on small random lists with negative numbers.

### Split an array into two groups with the sums as close as possible. {scenario}

For n up to about 20, try every subset with a mask, computing each sum from a smaller mask with one addition (O(2ⁿ)), and keep the smallest |total − 2 × sum|. For larger n with bounded sums, dynamic programming over the reachable sums does it, and meet in the middle is the other way out. Say that the problem is NP-complete in general.

### How can you visit all the subsets so that each step changes one item? {scenario}

Use the Gray code: the mask at step k is k xor (k shifted right by one), and the item that changes is the lowest 1 bit of k. A running sum or count then needs one update per subset instead of a recount: 2ⁿ − 1 updates against about n × 2ⁿ⁻¹ additions.

### You must count the subsets of 40 numbers whose sum is a given target. What do you do? {scenario}

2⁴⁰ subsets is over a trillion, too many to visit. Split the numbers into two halves of 20, list the sums of each half (about a million each), and combine them: for each sum in one half, look up how many sums in the other half equal the target minus it, with a sorted list or a map. That is about 2ⁿ/² work and memory. If the numbers are small, dynamic programming over the reachable sums is another way.

### List all the submasks of a mask. {tricky}

Start with sub = mask, and repeat sub = (sub − 1) & mask, recording each value, down to 0. It visits each of the 2^(number of 1 bits) submasks once, in decreasing order. Over all masks of n bits the loop runs 3ⁿ times in total.

> [!cheat]
> - n items: 2ⁿ subsets; C(n, k) with k items; with repeats the product of (copies + 1).
> - Take-or-leave: 2ⁿ⁺¹ − 1 calls, n + 1 deep, 2ⁿ subsets, n × 2ⁿ⁻¹ items written; record a COPY, undo the take; a cut branch saves almost everything (2,701 calls against 2,097,151 for 20 items with a limit).
> - Mask 0 to 2ⁿ − 1, bit i = item i; JavaScript needs n below 31.
> - Gray order: mask k xor (k >> 1); the item that changes is the lowest 1 bit of k; 2ⁿ − 1 changes (counting order: 2ⁿ⁺¹ − n − 2).
> - All subset sums: sums[mask] = sums[mask without its lowest bit] + that item. Sum of all subset sums: total × 2ⁿ⁻¹.
> - Group of b, sums as far apart as possible: sort; the b smallest or the b biggest; |2g − t|.
> - Two groups as close as possible: every mask, the smallest |t − 2g|; n up to about 16 to 20.
> - Submasks of m: s = (s − 1) & m down to 0; 2^(bits of m) of them; 3ⁿ pairs over all masks.

**Further reading:** Wikipedia, "Power set", "Subset sum problem", "Tower of Hanoi" and "Gray code" · cp-algorithms, "Enumerating submasks of a bitmask"
