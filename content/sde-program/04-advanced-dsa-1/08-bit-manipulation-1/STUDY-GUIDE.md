# Bit Manipulation 1
*XOR over a whole list, bit counts mod k, adding with XOR and AND, an invariant, the closest XOR pair, and the bits that differ over all pairs*

> [!oneline] XOR cancels: x ^ x = 0, x ^ 0 = x, and the order does not matter, so the XOR of a list in which every value appears twice except one is that one value, with no dictionary. When three copies appear, they do not cancel, but each bit position can be treated alone: the number of values with bit b set, taken mod 3, is the bit b of the single value. Addition itself splits into XOR for the sum with the carries forgotten and AND shifted left for the carries, so a + b = (a ^ b) + ((a & b) << 1), repeated until the carry is 0. A move that replaces two items by their XOR never changes the XOR of the whole list, so the last item is that XOR, and a search over all orders becomes one pass. The smallest XOR of a pair is between two neighbours in sorted order, and the bits that differ over all ordered pairs are the sum over the bit positions of 2 × ones × zeros. Every section below goes in the same order: the slow way and its cost, the one observation that removes the waste, and the finished program last.

## Single Number: the value without a partner

The task: every value of a list appears twice, except one that appears once. Find it.

The slow way keeps a counter for each different value and returns the one whose count is 1, about 500,000 counters for a million items:

```pseudo
function single_number_counts(nums)             // O(n) time, O(n) memory
    counts = empty map from value to count
    for each x in nums
        counts[x] = counts[x] + 1
    return the value whose count is 1
```

XOR is commutative and associative, x ^ x = 0 and x ^ 0 = x. Two copies of a value cancel wherever they are, and what is left is the single value:

```pseudo
function single_number(nums)                    // O(n) time, O(1) memory
    result = 0
    for each x in nums
        result = result xor x
    return result
```

> [!worked] The list 4, 1, 2, 1, 2
> The running XOR in binary: 100, 101, 111, 110, 100. The 1s and the 2s toggle bits on and off again, and the 4 is what remains.

> [!mistakes]
> - Sorting or counting when one number of memory is enough.
> - Starting the result at the first item and then also including it.
> - Using it for a list with three copies: three copies leave one copy.

## Single Number II: three copies

The task: every value appears three times, except one that appears once, with 32-bit signed values.

The slow way is the same dictionary: 10,000 counters for 29,999 items. XOR does not help, since 2 ^ 2 ^ 2 is 2. Look at one bit position b instead. Each value that appears three times has the bit set in all three copies or in none, so a multiple of 3 values contribute; only the single value adds 0 or 1 more. The number of values with bit b set, mod 3, is the bit b of the answer:

```pseudo
function single_number_ii(nums)                 // O(32 n) time, 32 counters
    result = 0
    for b from 0 to 31
        ones = number of x in nums with bit b set
        if ones mod 3 == 1
            result = result with bit b set
    if bit 31 of result is set
        result = result - 2^32                  // back to a signed number
    return result
```

> [!worked] The list 5, 3, 5, 5
> 5 = 101 and 3 = 011. Bit 0 is set in four numbers (4 mod 3 = 1), bit 1 in one (1), bit 2 in three (0). The answer has the bits 011: 3.

> [!mistakes]
> - Looking only at 31 bit positions: a negative answer has bit 31 set.
> - Returning the unsigned number for a negative answer.
> - Using XOR: three copies do not cancel.

## Adding with bit operations

The task: add two non-negative numbers without the plus operator.

The slow way is what an adder circuit does, one bit position at a time from the lowest: the sum bit is a ^ b ^ carry, and the carry into the next position is 1 when at least two of the three bits are 1. It looks at every position, 30 of them, even for small numbers:

```pseudo
function add_bit_by_bit(a, b)                   // 30 positions
    total = 0
    carry = 0
    for i from 0 to 29
        x = bit i of a
        y = bit i of b
        total = total with bit i set to x xor y xor carry
        carry = 1 if at least two of x, y, carry are 1, else 0
    return total + carry * 2^30
```

The XOR of two numbers is their sum with every carry forgotten: a position is 1 when exactly one of them has a 1 there. The carries are made where both have a 1, a & b, and they are added in the place to the left, (a & b) << 1. So a + b = (a ^ b) + ((a & b) << 1), a sum of the same kind with a different second number. Repeat until the carry is 0:

```pseudo
function add_xor_carry(a, b)                    // at most 32 rounds
    while b != 0
        carry = (a and b) shift left 1
        a = a xor b
        b = carry
    return a
```

> [!worked] 11 + 6
> The rounds: sum 01101, carry 00100; sum 01001, carry 01000; sum 00001, carry 10000; sum 10001, carry 0. Four rounds, and 10001 is 17. 2^30 − 1 plus 1 takes 31 rounds, since the carry ripples through every bit.

> [!mistakes]
> - Using the loop on negative numbers in a language with unbounded integers: it never ends, so mask to 32 bits.
> - Shifting the XOR instead of the AND.
> - Stopping when the first number is 0 instead of when the carry is 0.

## Interesting Array: a quantity that cannot change

The task: a move picks any two items of a list of non-negative numbers, removes both and puts their XOR in their place. Can the moves leave the single item 0?

The slow way searches: from a list, try every pair, and remember the lists already seen. For the numbers 1, 2, 4, 8, ..., whose XOR is never 0, it must see every list, and the number of lists is the Bell number: 1, 2, 5, 15, 52, 203, 877, 4,140, 21,147 and 115,975 for 10 items:

```pseudo
function can_reach_zero_search(nums)            // as many lists as the Bell number
    seen = empty set of lists
    stack = [sorted(nums)]
    while stack is not empty
        state = pop(stack)
        if state in seen: continue
        add state to seen
        if length(state) == 1
            if state[0] == 0: return true
            continue
        for each pair of places i < j in state
            push the sorted list made by replacing state[i] and state[j] by their XOR
    return false
```

A move replaces x and y by x ^ y. The XOR of the whole list is x ^ y ^ (the rest) before and (x ^ y) ^ (the rest) after: the same, because XOR is associative. A quantity that no move changes is an invariant. At the end there is one item, so it is the XOR of the original list, whatever the order of the moves:

```pseudo
function can_reach_zero(nums)                   // O(n)
    total = 0
    for each x in nums
        total = total xor x
    return total == 0
```

> [!worked] The lists 1, 2, 3 and 1, 2, 4
> 1 ^ 2 ^ 3 = 0: yes (1 ^ 2 = 3, then 3 ^ 3 = 0). 1 ^ 2 ^ 4 = 7: the last item is always 7, never 0, so no.

> [!mistakes]
> - Searching when an invariant answers at once.
> - Answering yes for a list of one item that is not 0.
> - Thinking the order of the moves matters.

## Min XOR value: the closest pair

The task: the smallest a ^ b over all pairs of different places of a list of at least two numbers.

The slow way tries every pair: n (n − 1) / 2 of them, 4,999,950,000 for n = 100,000:

```pseudo
function min_xor_pairs(nums)                    // O(n^2)
    best = infinity
    for i from 0 to length(nums) - 1
        for j from i + 1 to length(nums) - 1
            best = min(best, nums[i] xor nums[j])
    return best
```

Read the XOR as a number: the smallest XOR is the pair that agrees in the most high bits. Take a < b < c in sorted order and the highest bit where a and c differ: a has 0 there, c has 1, and above it all three agree. If b has 0 at that bit, a ^ b is below 2^bit while a ^ c is at least 2^bit; if b has 1, b ^ c is below 2^bit. So a ^ c is never the smallest, and the best pair is two neighbours of the sorted list:

```pseudo
function min_xor(nums)                          // O(n log n)
    sort nums
    best = infinity
    for i from 0 to length(nums) - 2
        best = min(best, nums[i] xor nums[i + 1])
    return best
```

> [!worked] The list 0, 2, 5, 7
> Sorted already: 0 ^ 2 = 2, 2 ^ 5 = 7, 5 ^ 7 = 2. The smallest is 2. For 8, 1, 2, 15, 0: sorted 0, 1, 2, 8, 15 gives 1, 3, 10, 7, and the smallest is 1.

> [!mistakes]
> - Comparing neighbours of the unsorted list.
> - Skipping equal neighbours: their XOR is 0, the best possible.
> - Using it for the largest XOR: that needs the highest differing bit, not neighbours.

## Different Bits Sum Pairwise: the bits that differ

The task: the sum, over all ordered pairs (i, j) of a list of n numbers, of the number of bit positions in which the two numbers differ, modulo 10⁹ + 7.

The slow way adds the popcount of a ^ b over every ordered pair (the Hamming distance of two binary strings is the number of ones in their XOR): n² pairs, 10¹⁰ for n = 100,000:

```pseudo
function different_bits_pairs(nums)             // O(n^2)
    total = 0
    for each a in nums
        for each b in nums
            total = total + popcount(a xor b)
    return total mod 1000000007
```

Two numbers differ in a bit position when exactly one has a 1 there. In one position, if ones of the n numbers have a 1 and zeros have a 0, each 1 pairs with each 0: ones × zeros pairs, twice that for ordered pairs. Add that up over the positions, and no pair is ever looked at:

```pseudo
function different_bits(nums)                   // O(30 n)
    n = length(nums)
    total = 0
    for b from 0 to 29
        ones = number of x in nums with bit b set
        zeros = n - ones
        total = (total + 2 * ones * zeros) mod 1000000007
    return total
```

> [!worked] The list 1, 3, 5
> 1 = 001, 3 = 011, 5 = 101. Bit 0: 3 ones, 0 zeros: 0. Bit 1: 1 one, 2 zeros: 2 × 1 × 2 = 4. Bit 2: 1 one, 2 zeros: 4. The total is 8.

> [!mistakes]
> - Counting each pair once when the problem says ordered pairs.
> - A 32-bit product: 2 × ones × zeros can reach 5 × 10⁹.
> - Forgetting the remainder at each step.

## A recipe

1. **Write the slow way and count what it tries:** a counter per value, a search over moves, or every pair.
2. **Ask what cancels.** x ^ x = 0 removes pairs; doing something twice with XOR undoes it.
3. **Ask whether each bit position can be treated alone.** XOR, AND and OR never mix positions, and only addition carries.
4. **Look for an invariant** when a move is repeated: something that stays the same however the moves are chosen.
5. **Look at neighbours** in sorted order for a pair that is best in a bit-wise sense.
6. **Check against the slow way** on many small inputs.

```mermaid
flowchart TD
  Q["A question about the<br>bits of many numbers"] --> W{"What is asked?"}
  W -->|"the odd one out"| P{"How many copies?"}
  P -->|"two"| X["XOR the list"]
  P -->|"three or more"| C["Count each bit<br>position mod k"]
  W -->|"add"| A["XOR for the sum,<br>AND shifted for the carry"]
  W -->|"XOR moves"| I["The XOR of the list<br>is invariant"]
  W -->|"smallest XOR of a pair"| S["Sort, compare<br>neighbours"]
  W -->|"bits over all pairs"| B["Ones times zeros<br>per bit position"]
```
Figure: Which idea answers which question about the bits of many numbers.

> [!model] A row of lamps, each with a switch that flips it. Pressing a switch twice does nothing, and the order of the presses does not matter, so only how many times each switch was pressed, odd or even, decides what is lit. A list of numbers is a pile of presses, and XOR is the board that shows which lamps are on. Looking at one bit position is looking at one lamp across the whole pile.

> [!say] "XOR cancels pairs, so for a list with every value twice except one I XOR everything and get the single value with no extra memory. For three copies I count each of the 32 bit positions mod 3. I can add without a plus by taking the XOR as the sum without carries and the AND shifted left as the carries, repeating until the carry is zero. When a move replaces two items by their XOR, the XOR of the whole list is an invariant, so the answer is one pass. The smallest XOR of a pair is between sorted neighbours, and the bits that differ over all pairs are two times ones times zeros for each position."

## Key terms

- **XOR:** 1 where exactly one of the two bits is 1; adds bits modulo 2, with no carry.
- **Invariant:** a quantity that a move cannot change.
- **Half adder:** a circuit that adds two bits: the sum is their XOR and the carry is their AND.
- **Carry:** the 1 that moves to the next place when a column adds to 2 or more.
- **Hamming distance:** the number of positions in which two equal-length strings differ; for numbers, the popcount of their XOR.
- **Ordered pair:** a pair (i, j) in which the order matters.
- **Bell number:** the number of ways to split n items into groups.

## Interview questions

### Every number appears twice except one. Find it in O(n) time and O(1) memory. {basic}

XOR the whole list: x ^ x = 0, x ^ 0 = x, and XOR is commutative and associative, so the pairs cancel wherever they are. A dictionary costs O(n) memory, and sorting costs O(n log n).

### Every number appears three times except one. {tricky}

XOR no longer cancels. For each of the 32 bit positions count how many numbers have it set; the count mod 3 is the single number's bit. O(32 n) time, 32 counters. Convert the 32-bit result back to a signed number.

### Add two numbers without using +. {tricky}

a + b = (a ^ b) + ((a & b) << 1): the sum with the carries forgotten, plus the carries moved one place left. Repeat with the new pair until the carry is 0, at most 32 rounds. In a language with unbounded integers, mask to 32 bits for negative numbers.

### You may replace two elements by their XOR. Can you reach a single 0? {scenario}

A move does not change the XOR of the whole list, so the last element is the XOR of the list, whatever the order of the moves. Yes exactly when that XOR is 0. O(n).

### Find the minimum XOR of a pair in an array. {tricky}

Sort, and take the minimum XOR of neighbours. For a < b < c, either a ^ b or b ^ c is smaller than a ^ c, because b agrees with one of them on the highest bit where a and c differ. O(n log n).

### Sum of the bit differences over all pairs of an array. {scenario}

Per bit position count the numbers with a 1 and with a 0: ones × zeros unordered pairs differ there, twice that for ordered pairs. Sum over the positions, with the remainder the problem asks for. O(32 n) against O(n²) pairs.

> [!cheat]
> - Twice except one: XOR. k times except one: count each bit mod k.
> - a + b = (a ^ b) + ((a & b) << 1), until the carry is 0; mask to 32 bits in Python for negatives.
> - Moves that replace two items by their XOR: the XOR of the list is invariant; yes for 0 exactly when it is 0.
> - Smallest XOR of a pair: sort, neighbours.
> - Bits that differ over all ordered pairs: the sum over positions of 2 × ones × zeros, mod 10⁹ + 7.

**Further reading:** Wikipedia, "Exclusive or" · Wikipedia, "Adder (electronics)" · Wikipedia, "Hamming distance"
