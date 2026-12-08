# Bit Manipulation 2
*clear the lowest one, and look at one bit at a time*

> [!oneline] n AND (n - 1) removes the lowest 1 bit, a higher bit outweighs all lower bits together, and a hard question about whole numbers often becomes 32 easy questions about single bit positions.

## Three ideas behind most bit tricks

The previous lecture gave you the operators. Interview problems about bits are rarely about new operators; they are about a handful of ideas, used again and again.

| Idea | The expression | Where it is used |
|---|---|---|
| Subtracting 1 flips the lowest 1 bit and every 0 below it | n AND (n - 1), n AND -n | Counting bits, powers of two, Fenwick trees |
| Bit k is worth more than all lower bits together | Decide the highest bit first | Smallest and largest XOR, greedy choices |
| Bit positions are independent | Count or decide each position separately | Single Number II, building an answer bit by bit |

A fourth idea runs through all of them: **a number is a set of positions**. A mask with bits 0, 2 and 3 set *is* the set {0, 2, 3}, and AND, OR and NOT are intersection, union and complement.

## Why n AND (n - 1) clears the lowest 1 bit

Subtracting 1 in binary works like subtracting 1 from 1000 in decimal: you borrow from the lowest non-zero digit, it goes down by one, and every 0 below it becomes the largest digit (9 in decimal, 1 in binary). Nothing above the borrowed digit changes.

```mermaid
flowchart LR
  N["n = 88|1011000"]:::blue --> M["n - 1 = 87|1010111"]:::orange
  M --> A["n AND (n - 1) = 80|1010000"]:::green
  N --> L["n AND -n = 8|0001000"]:::purple
```
Figure: The lowest 1 of 88 (worth 8) is cleared by n AND (n - 1) and isolated by n AND -n.

So n and n - 1 agree above the lowest 1 and disagree on it and everything below it. AND keeps only the positions where both are 1: the high part survives, the rest is cleared.

**n AND -n** works because -n is NOT n plus 1. NOT n has a 0 at the lowest 1's position and 1s below it; adding 1 carries through those 1s and stops exactly at that position. Above it, -n is the opposite of n, so AND clears it. What survives is the lowest 1 bit alone.

```pseudo
function count_ones(n)                   // Kernighan: one step per 1 bit
    count = 0
    while n is not 0
        n = n AND (n - 1)                // clear the lowest 1 bit
        count = count + 1
    return count

function is_power_of_two(n)
    return n > 0 and (n AND (n - 1)) is 0

function highest_power_of_two_at_most(n) // n > 0
    while (n AND (n - 1)) is not 0
        n = n AND (n - 1)                // drop 1 bits until one is left
    return n
```

> [!worked] n = 100
> 100 = `1100100`. count_ones clears 4, then 32, then 64: three steps, three 1 bits. is_power_of_two: 100 AND 99 = 96, not 0, so no. highest_power_of_two_at_most clears 4 and 32 and stops at **64**, the only 1 left.

> [!model] A row of lit candles. n AND (n - 1) blows out the rightmost lit candle and nothing else. Counting how many breaths it takes to darken the row counts the candles, and a row that goes dark after one breath had exactly one candle: a power of two.

## Counting bits for a whole range

To get the 1-bit count of **every** number from 0 to n, reuse answers. Shifting i right by 1 drops its last bit and gives a smaller number whose count you already have.

```pseudo
function count_bits_up_to(n)
    ones = list of n + 1 zeros
    for i from 1 to n
        ones[i] = ones[i shifted right by 1] + (i AND 1)
    return ones                          // O(n) for all of them together
```

> [!worked] 0 to 8
> | i | Binary | i shifted right by 1 | i AND 1 | ones[i] |
> |---|---|---|---|---|
> | 1 | 1 | 0 | 1 | 0 + 1 = 1 |
> | 2 | 10 | 1 | 0 | 1 + 0 = 1 |
> | 3 | 11 | 1 | 1 | 1 + 1 = 2 |
> | 4 | 100 | 2 | 0 | 1 + 0 = 1 |
> | 5 | 101 | 2 | 1 | 1 + 1 = 2 |
> | 6 | 110 | 3 | 0 | 2 + 0 = 2 |
> | 7 | 111 | 3 | 1 | 2 + 1 = 3 |
> | 8 | 1000 | 4 | 0 | 1 + 0 = 1 |

Building each answer from a smaller stored answer is the heart of **dynamic programming**, which gets whole tracks later. A second recurrence works too: ones[i] = ones[i AND (i - 1)] + 1.

## Masks as subsets

Number the items from 0. A mask is a number whose bit i says whether item i is chosen; the masks from 0 to 2ⁿ - 1 are exactly the 2ⁿ subsets.

```pseudo
function all_subsets(items)              // n = length of items, about 20 at most
    n = length of items
    result = empty list
    for mask from 0 to (1 shifted left by n) - 1
        chosen = empty list
        for i from 0 to n - 1
            if (mask shifted right by i) AND 1 is 1 then append items[i] to chosen
        append chosen to result
    return result                        // n * 2^n steps in all
```

Masks are sets you can combine in one step:

> [!worked] A = {0, 2, 3}, B = {2, 4}
> A = `01101` (13), B = `10100` (20).
>
> - Union, A OR B = `11101`: {0, 2, 3, 4}
> - Intersection, A AND B = `00100`: {2}
> - Difference, A AND NOT B = `01001`: {0, 3}
> - Size of A: popcount of 13 = 3

The size limit matters. 2²⁰ is about a million masks, comfortable; 2³⁰ is a billion, too many for a second. The budget table from lecture 4 says the same: "every subset" fits when n is about 20.

Advanced, but worth knowing exists: to visit every **sub**mask of a mask, step with sub = (sub - 1) AND mask until sub reaches 0. Over all masks of n bits that visits 3ⁿ pairs in total.

## Reversing bits

Take bits off the right of n and push them onto the right of the result. Always do the full width, because n's leading zeros become the result's trailing zeros.

```pseudo
function reverse_bits(n)                 // 32-bit unsigned
    result = 0
    repeat 32 times
        result = (result shifted left by 1) OR (n AND 1)
        n = n shifted right by 1 (unsigned)
    return result
```

> [!worked] 8 bits: 13
> 13 = `00001101`. The bits come off in the order 1, 0, 1, 1, 0, 0, 0, 0 and are pushed onto the result in that order: `10110000` = **176**. With 32 bits, the same 1011 pattern ends up in the top four bits.

If you reverse millions of numbers, precompute the reverse of all 256 bytes once, then reverse a 32-bit number as four table lookups with the bytes swapped end to end.

## Single Number II: count bits mod 3

When every value appears three times except one, XOR fails: a XOR a XOR a is a, not 0. Look at one bit position at a time instead. Each tripled value adds 0 or 3 to the count of 1s at that position, so the count **mod 3** is the single value's bit there.

```pseudo
function single_number_ii(nums)          // 32-bit signed values
    result = 0
    for bit from 0 to 31
        count = 0
        for each x in nums
            count = count + ((x shifted right by bit) AND 1)
        if count mod 3 is 1 then result = result OR (1 shifted left by bit)
    if result >= 2^31 then result = result - 2^32   // only without a fixed width
    return result
```

> [!worked] [2, 2, 3, 2]
> 2 = `10`, 3 = `11`. Bit 0: only 3 has it, count 1, mod 3 = 1. Bit 1: all four values have it, count 4, mod 3 = 1. The single value is `11` = **3**.

The same works for "every value k times except one": count mod k. For k = 3 there is also a compact version that keeps two masks, "seen once" and "seen twice", updated with XOR and AND NOT for every value. It is elegant and easy to get wrong; derive it from the counting version, never memorise it blind.

```pseudo
function single_number_ii_two_masks(nums)
    ones = 0
    twos = 0
    for each x in nums
        ones = (ones XOR x) AND NOT twos
        twos = (twos XOR x) AND NOT ones
    return ones
```

## Single Number III: split by a differing bit

Two values, a and b, appear once; everything else twice. XOR of everything is a XOR b, which is not 0 because a and b differ. Any 1 bit of it is a position where they differ. Split by that bit and each half is the one-unknown problem.

```pseudo
function single_number_iii(nums)
    both = 0
    for each x in nums
        both = both XOR x                // pairs cancel: a XOR b
    low = both AND -both                 // a bit where a and b differ
    a = 0
    for each x in nums
        if (x AND low) is not 0 then a = a XOR x
    b = both XOR a
    return the smaller of a and b, then the larger
```

> [!worked] [4, 1, 2, 1, 2, 3]
> XOR of all: 4 XOR 3 = `111` (7). Lowest 1 bit: `001`. Values with bit 0 set: 1, 1, 3, whose XOR is **3**. The other value: 7 XOR 3 = **4**. Each pair (1 and 1, 2 and 2) stayed together, because equal values have equal bits.

## Greedy from the highest bit: Smallest XOR

*Find X with exactly b 1 bits that makes a XOR X smallest.* Since bit k is worth more than bits 0 to k - 1 together (2ᵏ > 2ᵏ - 1), getting a high bit right beats any savings below it. So decide from the top.

```pseudo
function smallest_xor(a, b)              // b = how many 1 bits X must have
    x = 0
    for k from 31 down to 0              // first cancel a's highest 1s
        if b > 0 and bit k of a is 1 then
            x = x OR (1 shifted left by k)
            b = b - 1
    for k from 0 up to 31                // then the cheapest places left
        if b > 0 and bit k of x is 0 then
            x = x OR (1 shifted left by k)
            b = b - 1
    return x
```

> [!worked] a = 22, b = 4
> 22 = `10110` has three 1s. X covers all three: `10110`, with one 1 left. The lowest bit still 0 in X is bit 0: X = `10111` = **23**, and a XOR X = **1**. Any other placement of the fourth 1 would put it at a higher position, and a XOR X would be at least 8.

The same "decide the highest bit first" argument solves "maximum XOR of two numbers in a list", with a trie of bits, later in the program.

> [!mistakes]
> - **Calling 0 a power of two:** (n AND (n - 1)) is 0 for n = 0 too. Check n > 0.
> - **Unbracketed bitwise tests:** in C, Java and JavaScript, == binds tighter than AND.
> - **Expecting XOR to cancel triples:** it cancels pairs only.
> - **Forgetting the sign in Single Number II** in a language without fixed-width integers: the rebuilt 32 bits look like a huge positive number.
> - **Stopping a bit reversal when n reaches 0:** the leading zeros never become trailing zeros.
> - **Subsets by mask for large n:** 2ⁿ grows past a billion at n = 30.
> - **Filling Smallest XOR's extra 1s from the top:** they belong in the lowest free positions.

> [!say] "XOR of everything gives a XOR b, since the pairs cancel. a and b are different, so that value has at least one 1 bit, and there a and b differ. I'll take the lowest one with x AND minus x and split the numbers by it: each pair stays together, and a and b go to different sides. XOR one side gives a, and b is the total XOR a. Two passes, O(n) time, O(1) space."

## Key terms

- **Lowest set bit:** the rightmost 1; n AND -n isolates it, n AND (n - 1) clears it.
- **Kernighan's method:** counting 1 bits by clearing the lowest one, one step per 1.
- **Power of two:** exactly one 1 bit.
- **Mask:** a number used as a set of bit positions.
- **Submask:** a mask whose 1s are all inside another mask.
- **Bitset or bitmap:** a set of small integers stored as bits.
- **Recurrence:** an answer built from smaller stored answers.
- **Dynamic programming:** solving by recurrences over stored answers.
- **Greedy algorithm:** the best-looking choice at each step, never undone.
- **Parity:** the XOR of a group of bits or blocks.
- **Lookup table:** precomputed answers for all small inputs, such as the 256 reversed bytes.

## Interview questions

### Why does n AND (n - 1) clear the lowest set bit? {basic}

Subtracting 1 borrows from the lowest 1: it becomes 0 and every 0 below it becomes 1, and the bits above do not change. ANDing with n keeps the unchanged high bits and clears everything from the lowest 1 down.

### How do you test whether n is a power of two? {basic}

A power of two has exactly one 1 bit, so n > 0 and (n AND (n - 1)) = 0. The n > 0 part rejects 0 and negative numbers.

### Count the set bits of n. What are your options? {basic}

Shift and test the last bit: one step per bit. Clear the lowest 1 with n AND (n - 1) until 0: one step per 1 bit. A lookup table of 256 byte counts: four steps for 32 bits. Or a built-in popcount, often one CPU instruction.

### Generate every subset of n items without recursion. {basic}

Loop a mask from 0 to 2ⁿ - 1 and take item i when bit i of the mask is set. It costs n × 2ⁿ, like backtracking, and fits in time for n up to about 20.

### What does n AND -n give, and why? {tricky}

The lowest 1 bit of n, alone. -n is NOT n plus 1: the carry from adding 1 runs through the low 1s of NOT n and stops at the position of n's lowest 1, so n and -n share that one bit and are opposite above it.

### Why can XOR not solve "every value three times except one"? {tricky}

XOR cancels pairs, and three copies leave one copy behind, so XOR of everything mixes all the values. Count the 1s at each bit position instead; mod 3, only the single value's bits remain.

### Count the 1 bits of every number from 0 to n in O(n). {tricky}

ones[i] = ones[i shifted right by 1] + (i AND 1): dropping the last bit gives a smaller number already computed. Equivalently ones[i] = ones[i AND (i - 1)] + 1.

### Every value appears three times except one. Find it in O(1) space. {scenario}

For each of the 32 bit positions, count the values with that bit set; the count mod 3 is the answer's bit. O(32n) time. In a language without fixed-width integers, convert the 32 rebuilt bits to a signed value at the end.

### Two values appear once and the rest twice. Find both in O(1) space. {scenario}

XOR everything to get a XOR b, take its lowest set bit, split the values by that bit, and XOR one group to get a; b is the total XOR a.

### Reverse the bits of a 32-bit number. What if it is called millions of times? {scenario}

Loop 32 times: shift the result left, OR in n's last bit, shift n right. For heavy use, precompute the reverses of all 256 bytes and combine four lookups, swapping the byte order.

### Given a and b, find X with b set bits minimising a XOR X. {scenario}

Greedy from the top: use X's 1s to cancel a's highest 1s first; put any left over in the lowest positions still 0 in X. It is optimal because a higher bit outweighs all lower bits together.

### How would you track daily active users among 100 million user IDs? {scenario}

A bitmap: one bit per user ID, set on each visit, popcount for the total. 10⁸ bits is 12.5 MB, against hundreds of megabytes for a set of IDs. AND of two days' bitmaps gives users active on both. Redis offers exactly this with SETBIT and BITCOUNT.

> [!cheat]
> - n & (n - 1) clears the lowest 1; n & -n keeps only it.
> - Power of two: n > 0 and (n & (n - 1)) == 0.
> - Kernighan: one step per 1 bit.
> - ones[i] = ones[i >> 1] + (i & 1) for all i up to n.
> - Subsets: masks 0 to 2ⁿ - 1, n about 20 at most.
> - Reverse: always the full 32 rounds.
> - Three times except one: each bit's count mod 3.
> - Two singles: XOR all, split by the lowest 1, XOR one half.
> - XOR minimise or maximise: decide from the highest bit down.

**Further reading:** Sean Eron Anderson, "Bit Twiddling Hacks" (Stanford), sections on counting and reversing bits · cp-algorithms, "Bit manipulation" and "Enumerating submasks" · Henry S. Warren, *Hacker's Delight* (2nd edition, 2012), chapters 2, 5 and 7 · Wikipedia, "Hamming weight" and "Standard RAID levels" · Daniel Lemire and others, the Roaring Bitmaps papers (roaringbitmap.org).
