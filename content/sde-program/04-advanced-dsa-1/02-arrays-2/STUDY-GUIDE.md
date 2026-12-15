# Arrays 2
*prefix sums in disguise: range updates, equal sides, the best stretch, flipping a stretch and taking items from both ends*

> [!oneline] A prefix sum P, where P[i] is the sum of the first i items, makes the sum of any stretch a[i..j] one subtraction, P[j + 1] − P[i]. Run backwards it is the difference array, which applies many range updates with two marks each. The equilibrium index needs only the sum on the left carried along, because the right side is the total less the left less the item. The best stretch ending at j is P[j + 1] minus the smallest earlier prefix sum, which is Kadane's rule seen from the other side, and Flip is the same problem once a 0 counts +1 and a 1 counts −1. Items taken from the two ends are a front stretch plus a back stretch, and moving the split one item at a time changes the total by two numbers. Every section below goes in the same order: the slow way and its cost, the one observation that removes the waste, and the finished program last.

## Range updates

There are n stalls in a row, numbered from 1, each holding 0 coins. A gift is a triple (first, last, coins): every stall from `first` to `last` receives `coins`. After all the gifts, what does each stall hold?

The slow way gives each gift to each stall it reaches:

```pseudo
function slow_updates(n, gifts)
    stalls = n zeros
    for each (first, last, coins) in gifts
        for k from first to last
            stalls[k] = stalls[k] + coins
    return stalls
```

The work is the total length of the ranges: 100,000 gifts that each reach 99,999 stalls are 9,999,900,000 additions. The waste is that every stall in the range receives the same amount, and what differs is only **where the gift starts and where it stops**. Walk along the stalls with a running total: it goes up by `coins` at the first stall of a gift and comes down by `coins` just after its last stall. So keep an array of **marks** of size n + 1, put the two marks of each gift in it, and one running total along the marks gives every stall its amount.

```pseudo
function updates(n, gifts)
    marks = n + 1 zeros                       // index 0 is stall 1; n: after the end
    for each (first, last, coins) in gifts
        marks[first - 1] = marks[first - 1] + coins
        marks[last] = marks[last] - coins
    running = 0
    for k from 0 to n - 1
        running = running + marks[k]
        stalls[k] = running
    return stalls
```

It is 2 marks a gift and one pass: 300,000 steps for 100,000 gifts and stalls. The array of marks is a **difference array**: each mark is the difference between a stall's amount and the one before it, so the running total, which is a prefix sum, undoes it. Wikipedia states the relation: the inverses of prefix sums are finite difference operators.

> [!worked] Five stalls, two gifts
> The gifts are (1, 3, 2) and (2, 5, 1). The first marks +2 at index 0 and −2 at index 3. The second marks +1 at index 1 and −1 at index 5. The marks are 2, 1, 0, −2, 0, −1. The running total is 2, then 3, 3, 1, 1: stall 1 holds 2, stall 2 holds 2 + 1, stall 3 the same, stall 4 holds 1 after the first gift has stopped, and stall 5 holds 1.

> [!mistakes]
> - Putting the stop mark one place too early, so that the last stall of a gift loses its coins. With stalls numbered from 1 and a zero-based array, the stop mark is at index `last`.
> - A marks array of size n: a gift that reaches the last stall has no place for its stop mark.
> - Reading the marks array as the answer, without the running total.

## The equilibrium index

An **equilibrium index** is an index whose left side and right side have the same sum, the item itself being on neither side. The task is to find the first one, or −1.

The slow way sums both sides of every index:

```pseudo
function slow_equilibrium(a)
    for i from 0 to length(a) - 1
        if sum(a[0 .. i - 1]) is sum(a[i + 1 ..])
            return i
    return -1
```

For 200,000 items it adds up about 39,999,800,000 items: each index sums the whole list again. A **prefix sum** array P with P[0] = 0 and P[i + 1] = P[i] + a[i] makes each side one lookup: the left side of index i is P[i] and the right side is P[n] − P[i + 1]. That is O(n) time and one array of n + 1 numbers. But the loop reads P only at i and at i + 1, so the array can go: carry `left`, the sum of the items so far, and work the right side out as total − left − a[i].

```pseudo
function equilibrium(a)
    total = sum(a)
    left = 0
    for i from 0 to length(a) - 1
        if left is total - left - a[i]        // the right side
            return i
        left = left + a[i]
    return -1
```

An empty list has no index, so −1; a list of one item has index 0, because both sides are empty and 0 equals 0.

> [!worked] The list 1, 7, 3, 6, 5, 6
> The total is 28. At index 0 the left is 0 and the right is 27. At index 1 the left is 1 and the right is 20. At index 2 the left is 8 and the right is 17. At index 3 the left is 11 and the right is 28 − 11 − 6 = 11: equal. The answer is **3**. With the prefix array (0, 1, 8, 11, 17, 22, 28) the left is P[3] = 11 and the right is P[6] − P[4] = 28 − 17 = 11.

> [!mistakes]
> - Forgetting to take the item itself out of the right side.
> - Returning 0 for the empty list: there is no index at all.
> - Adding the item to `left` before the comparison.

## The best stretch, a second way

The sum of the stretch a[i..j] is P[j + 1] − P[i]. So the best stretch is the largest difference of a later prefix sum minus an earlier one. Trying every pair of prefix sums costs one subtraction a stretch, instead of a sum, and is still n² stretches:

```pseudo
function best_by_pairs(a)
    P = prefix sums of a, with P[0] = 0
    best = a[0]
    for i from 0 to length(a) - 1
        for j from i to length(a) - 1
            best = max(best, P[j + 1] - P[i])
    return best
```

Now fix the end j. The stretch is P[j + 1] − P[i], and to make it as large as possible P[i] must be as **small** as possible among the earlier prefix sums, P[0] to P[j]. So nothing needs to be tried: carry the smallest prefix sum seen so far.

```pseudo
function best_stretch(a)
    prefix = 0; low = 0; low_at = 0
    best = none
    for j from 0 to length(a) - 1
        prefix = prefix + a[j]                // P[j + 1]
        here = prefix - low                   // the best stretch ending at j
        if best is none or here > best
            best = here; start = low_at; end = j
        if prefix < low
            low = prefix; low_at = j + 1
    return best, start, end
```

The values of `here` are exactly Kadane's. When the best stretch ending at j − 1 was negative, the new prefix sum is below every earlier one, so it becomes the minimum and the stretch starts again at j.

> [!worked] The list 4, −1, 2, −5, 3
> The prefix sums are 0, 4, 3, 5, 0, 3. The smallest earlier prefix is 0 at every index, so `here` is 4, 3, 5, 0, 3. The best is **5**, from index 0 to 2, the stretch 4, −1, 2: P[3] − P[0] = 5 − 0.

> [!mistakes]
> - Taking the smallest of all the prefix sums, including the later ones: the stretch would end before it starts.
> - Updating the smallest before using it for the current index.
> - Starting `best` at 0 for a problem that needs a non-empty stretch.

## Flip

A string of 0s and 1s may have **one stretch flipped** (each 0 becomes 1 and each 1 becomes 0). Which stretch gives the most 1s? The answer is `[L, R]`, numbered from 1, with the smallest L and then the smallest R among the best, or the empty answer if no flip gives more 1s than the string has.

The slow way flips every stretch and counts:

```pseudo
function slow_flip(bits)
    best = number of ones in bits; answer = empty
    for lo from 1 to length(bits)
        for hi from lo to length(bits)
            after = bits with the stretch lo..hi flipped
            if ones(after) > best
                best = ones(after); answer = [lo, hi]
    return answer
```

It tries n(n + 1)/2 stretches and counts each one in a pass. But flipping a stretch changes the number of ones by (the zeros in it) − (the ones in it): each 0 becomes a 1, one more; each 1 becomes a 0, one fewer. So write **+1 for a 0 and −1 for a 1**. The gain of a flip is then the sum of the numbers in the stretch, and the best flip is the stretch with the largest sum, which the last section solved.

```pseudo
function flip(bits)
    gains = for each character: +1 if it is 0, -1 if it is 1
    best, lo, hi = kadane(gains)              // strict ">" keeps the first one found
    if best > 0
        return [lo + 1, hi + 1]
    return empty
```

A string of only ones has gains all −1, the best sum is −1, and the answer is empty. The strict comparison in Kadane's algorithm keeps the first stretch found, which gives the smallest L, as the random tests of the lecture confirm.

> [!worked] The string 0110
> The gains are +1, −1, −1, +1. The stretches with the largest sum, 1, are positions 1 to 1 and 4 to 4; positions 1 to 4 add up to 0. The smallest L is 1, so the answer is **[1, 1]**: flipping the first character gives 1110, with three ones.

> [!mistakes]
> - Counting the ones of the whole string again for every stretch.
> - Returning the stretch when the best gain is 0 or less: a flip must give strictly more ones.
> - Taking the last of equal stretches, when the problem wants the smallest L.

## Picking from both sides

Take exactly B items from the two ends of a list of n: k from the front and B − k from the back, for any k from 0 to B. Which choice has the largest sum?

The slow way adds up each choice from scratch:

```pseudo
function slow_pick(a, B)
    best = none
    for k from 0 to B
        total = sum(a[0 .. k - 1]) + sum(the last B - k items of a)
        best = max(best, total)
    return best
```

Each of the B + 1 choices adds up B items: B(B + 1) additions, 2,500,050,000 for B = 50,000. Look at two neighbouring choices. Going from k items at the front to k − 1 at the front and one more at the back lets go of one front item and takes one more back item, so the total changes by **+ (the new back item) − (the front item let go)**. So start with all B from the front, and make B moves.

```pseudo
function pick(a, B)
    n = length(a)
    total = sum(a[0 .. B - 1]); best = total
    for k from B - 1 down to 0
        total = total + a[n - (B - k)] - a[k]
        best = max(best, total)
    return best
```

The items that are **not** taken form one block of n − B consecutive items in the middle, so the best choice is the total of the list minus the smallest such block, which prefix sums give for every position of the block. The two views agree.

> [!worked] The list 2, 9, −4, 1, 7, 3 and B = 4
> All 4 from the front: 2 + 9 − 4 + 1 = 8. One move: let go of 1, take 3: 10. Next: let go of −4, take 7: 10 + 4 + 7 = 21. Next: let go of 9, take 1: 13. Last: let go of 2, take −4: 13 − 2 − 4 = 7. The totals are 8, 10, 21, 13, 7 and the best is **21**, with 2 from the front and 2 from the back (2 + 9 + 7 + 3). By the middle block: the list adds up to 18, the blocks of two items are 11, 5, −3, 8 and 10, the smallest is −3, and 18 + 3 = 21.

> [!mistakes]
> - Forgetting the splits at the two extremes, all from the front and all from the back.
> - Taking the back item at the wrong index: for k from the front it is n − (B − k).
> - Adding up B items for each split, which is the slow way again.

## A recipe

1. **Write the slow way and count what it adds up.** If it adds up the same items again and again, a prefix sum is the cure.
2. **Say what a stretch sum is:** P[j + 1] − P[i]. Most stretch problems become a question about pairs of prefix sums.
3. **Run it backwards for updates:** many range updates and one reading is a difference array.
4. **Turn the effect into numbers.** If an operation changes a count by a fixed amount for each item, the best operation is the best stretch of those numbers.
5. **Carry instead of storing** when the loop reads the prefix array only at i and i + 1.
6. **Check against the slow way** on many small random inputs.

```mermaid
flowchart TD
  Q["A question about<br>stretches of an array"] --> W{"What kind?"}
  W -->|"sum of a range"| P["Prefix sums:<br>P[j+1] - P[i]"]
  W -->|"add to a range"| D["Difference array:<br>two marks a gift"]
  W -->|"equal sides"| E["Carry the left sum"]
  W -->|"best stretch"| K["Smallest earlier prefix<br>(or Kadane)"]
  W -->|"change a stretch"| F["Gain +1 / -1 per item,<br>then the best stretch"]
  W -->|"the two ends"| B["All from the front,<br>move one at a time"]
```
Figure: Which prefix-sum idea answers which kind of question about the stretches of an array.

> [!model] A bank statement with a balance column. The balance after a line is a prefix sum. What came in between two dates is the balance at the later date minus the balance at the earlier one. Applying a bonus to a range of dates is writing "+ bonus" on the first date and "− bonus" on the day after the last, and letting the balance column add it up as it goes.

> [!say] "A prefix sum makes the sum of any stretch one subtraction. For many range updates I use the difference array, two marks per update and one running total. For equal sums on both sides I carry the left sum and get the right as the total less the left less the item. For the best stretch I carry the smallest earlier prefix sum, which is Kadane's rule. For a flip I give each 0 the value plus one and each 1 minus one, and it becomes the best stretch. For items from both ends I start with all of them from the front and move one at a time to the back, changing the total by two numbers."

## Key terms

- **Prefix sum:** the sum of the first i items; a list of them is the list of running totals.
- **Difference array:** an array of marks (plus at the start of a range, minus after its end) whose running total gives the final values; the prefix sum run backwards.
- **Running total:** the sum so far, carried along a loop.
- **Equilibrium index:** an index whose left side and right side have equal sums.
- **Stretch:** consecutive items of a list.
- **Gain:** the change that one item makes to a count when an operation is done on it, such as +1 for a 0 that is flipped.
- **Split:** the choice of how many items come from the front, the rest coming from the back.
- **Middle block:** the consecutive items that are not taken when items are taken from the two ends.

## Interview questions

### Apply many range updates to an array, and print the array. {basic}

A difference array. For each update (first, last, value) add `value` at `first` and subtract it at `last + 1`, in an array of size n + 1, then one running total gives every item. O(updates + n), against O(updates × range length).

### Find the index where the sum on the left equals the sum on the right. {basic}

Carry `left` and compute the right side as total − left − a[i]. Return the first index where they match, or −1. O(n) time and O(1) memory. Say what an empty list and a list of one item return.

### Maximum sum subarray, two ways. {tricky}

Kadane: carry the best sum ending here. Prefix sums: the best stretch ending at j is P[j + 1] minus the smallest earlier prefix sum, so carry that minimum. They are the same rule: when the previous best is negative, the new prefix sum is the new minimum, which is a fresh start.

### Flip a substring of a binary string to maximise the ones. {tricky}

Give each 0 the value +1 and each 1 the value −1. Flipping a stretch changes the count of ones by the sum of its values, so the best stretch is the one with the largest sum: Kadane. If the largest sum is not above 0 there is nothing to improve. Say how you break ties.

### Pick exactly B items from the two ends of an array to maximise the sum. {scenario}

Start with the sum of the first B. Then move one item at a time from the front to the back: the total changes by the new back item minus the front item let go. Keep the best. O(B). Equivalently, the answer is the total minus the smallest block of n − B consecutive items.

### Many range additions, then a few range-sum queries. {scenario}

A difference array turns the additions into marks, a running total gives the array, and a prefix sum of that array answers each range-sum query with one subtraction. Do the three passes once, then every query is O(1). If additions and queries are interleaved, a different structure (a Fenwick tree) is needed.

> [!cheat]
> - Stretch sum: P[j + 1] − P[i], with P[0] = 0 and n + 1 entries.
> - Range update: +value at first, −value at last + 1, array of size n + 1, then a running total.
> - Equilibrium: carry left; right = total − left − a[i]; empty list −1, one item 0.
> - Best stretch: here = P[j + 1] − (smallest earlier prefix); the same as Kadane's here.
> - Flip: +1 for a 0, −1 for a 1, the best stretch; the best sum must be above 0.
> - Both ends: all B from the front, then move one at a time: total += new back item − front item let go.
> - Check each against the slow way on small random inputs.

**Further reading:** Wikipedia, "Prefix sum" · Python documentation, "itertools.accumulate" · Wikipedia, "Maximum subarray problem"
