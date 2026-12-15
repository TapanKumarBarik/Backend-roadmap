# Bit Manipulation 2
*two single values by a splitting bit, the 1 bits of 1 to A by the cycle of each column, the sum that equals the XOR, and division with shifts*

> [!oneline] When two values appear once among pairs, the XOR of the whole list is x ^ y, which has a 1 exactly where the two differ; its lowest 1 bit, d & −d, splits the list into two groups with equal values together, and each group XORs to one of the two singles. The bit b of the numbers 0, 1, 2, ... is 2^b zeros and then 2^b ones, repeating with the period 2^(b+1), so the 1s of a column up to A are the full cycles times 2^b plus what the last partial cycle holds past its zeros, and all the 1 bits of 1 to A are counted in 31 steps. A + X equals A ^ X exactly when no carry is made, that is when A and X have no 1 bit in common, which gives the nearest such numbers below and above A directly. And a quotient is found by going over the pieces b << k from the biggest k down, taking each away when it fits and setting the matching bit of the answer, in 32 steps instead of one subtraction for each unit of the answer. Every section below goes in the same order: the slow way and its cost, the one observation that removes the waste, and the finished program last.

## Single Number III: two values without a partner

The task: every value of a list appears twice, except two values that appear once each. Find both.

The slow way keeps a counter for each different value and returns the two whose count is 1, about 500,000 counters for a million items:

```pseudo
function single_number_iii_counts(nums)         // O(n) time, O(n) memory
    counts = empty map from value to count
    for each x in nums
        counts[x] = counts[x] + 1
    return the two values whose count is 1, smaller first
```

XOR the whole list: the pairs cancel and x ^ y is left. It is not 0, because x and y are different, so it has a 1 somewhere, and a 1 in x ^ y means exactly one of x and y has that bit. Take the lowest 1 bit, d & −d. Split the list by that bit: equal values have the same bit and stay together, while x and y land in different groups. XOR each group:

```pseudo
function single_number_iii(nums)                // O(n) time, O(1) memory
    both = 0
    for each x in nums
        both = both xor x
    low = both and (-both)                      // the lowest 1 bit of x xor y
    first = 0
    second = 0
    for each x in nums
        if x and low != 0
            first = first xor x
        else
            second = second xor x
    return the pair (first, second), smaller first
```

> [!worked] The list 1, 2, 1, 3, 2, 5
> The XOR is 3 ^ 5 = 110, the lowest 1 bit is 010. The numbers with that bit are 2, 2 and 3, which XOR to 3; the others are 1, 1 and 5, which XOR to 5. The singles are 3 and 5.

> [!mistakes]
> - Splitting by a bit where x ^ y has a 0: x and y fall in the same group.
> - Using d & (d − 1), which removes the lowest 1 bit, instead of d & −d, which keeps it.
> - Forgetting that the two groups also contain pairs: each group must be XORed completely.

## Count Total Set Bits: the 1 bits of 1 to A

The task: the number of 1 bits in the binary forms of all the numbers from 1 to A, modulo 10⁹ + 7, for A up to 10⁹.

The slow way counts the 1 bits of each number, with x & (x − 1) removing the lowest 1 bit, and adds them up. It looks at every number: a billion, and 14.8 billion 1 bits:

```pseudo
function total_set_bits_each(A)                 // O(A log A)
    total = 0
    for x from 1 to A
        while x != 0
            x = x and (x - 1)
            total = total + 1
    return total
```

Read the columns instead of the rows. Bit b of 0, 1, 2, ... is 2^b zeros and then 2^b ones, repeating with the period 2^(b + 1). Among the numbers 0 to A, which are A + 1 of them, there are (A + 1) div 2^(b + 1) full cycles with 2^b ones each. The last, partial cycle has (A + 1) mod 2^(b + 1) numbers, and only those past the first 2^b zeros are ones. Zero has no 1 bits, so starting at 0 or 1 gives the same total:

```pseudo
function total_set_bits(A)                      // O(31)
    total = 0
    for b from 0 to 30
        period = 2^(b + 1)
        cycles = (A + 1) div period
        rest = (A + 1) mod period
        total = total + cycles * 2^b + max(0, rest - 2^b)
    return total mod 1000000007
```

> [!worked] The numbers 0 to 13
> Bit 0: 7 cycles of 2, 7 ones. Bit 1: 3 cycles of 4 (6 ones) and 2 left over, which are both zeros: 6. Bit 2: 1 cycle of 8 (4 ones) and 6 left over, 2 past the zeros: 6. Bit 3: no full cycle, 14 left over, 6 past the 8 zeros: 6. The total is 7 + 6 + 6 + 6 = 25. For A = 10⁹ it is 14,846,928,141, which is 846,928,043 modulo 10⁹ + 7.

> [!mistakes]
> - Counting A numbers and not A + 1 (0 to A): the cycle starts at 0.
> - Adding the whole partial cycle instead of what is past the first 2^b zeros.
> - A 32-bit total: it reaches 1.6 × 10¹⁰.

## Strange Equality: when does the sum have no carry?

The task: for a number A, X is the largest number below A with A + X = A ^ X, and Y is the smallest number above A with A + Y = A ^ Y. Return X ^ Y.

The slow way starts at A − 1 and goes down, and at A + 1 and goes up, until the equality holds: 101 tries for A = 100, and about 73 million for A = 10⁹:

```pseudo
function strange_equality_search(A)             // up to about A steps
    X = A - 1
    while A + X != A xor X
        X = X - 1
    Y = A + 1
    while A + Y != A xor Y
        Y = Y + 1
    return X xor Y
```

The XOR of two numbers is their sum with every carry forgotten, and a carry is made where both have a 1. So A + X = A ^ X exactly when there is no carry: A and X have no 1 bit in common, A & X = 0. Let L be the number of bits of A. X below A can have a 1 wherever A has a 0, and the best is all of them: X = (2^L − 1) ^ A, which is below A because it has a 0 where A has its top 1. Y above A cannot have the top bit of A, so it has more bits, and the smallest such number is 2^L:

```pseudo
function strange_equality(A)                    // O(1)
    L = number of bits of A
    X = (2^L - 1) xor A
    Y = 2^L
    return X xor Y
```

> [!worked] A = 5 and A = 12
> A = 5 = 101: L = 3, X = 7 ^ 5 = 2 (5 + 2 = 7 = 5 ^ 2), Y = 8 (5 + 8 = 13 = 5 ^ 8), and 2 ^ 8 = 10. A = 12 = 1100: L = 4, X = 15 ^ 12 = 3, Y = 16, and 3 ^ 16 = 19.

> [!mistakes]
> - Using ~A: it flips the bits above the top one too.
> - Taking Y = A + 1 or the next number with a 0: it shares a bit with A.
> - Forgetting A = 2^L − 1 (all ones): then X = 0.

## Divide Integers: dividing with shifts

The task: the quotient of two 32-bit signed integers, the fraction dropped toward zero, without multiplication, division or the remainder operator. If it does not fit in 32 bits (only −2^31 divided by −1), return 2^31 − 1.

The slow way takes the divisor away from the dividend, as long as it fits, and counts. It works on the sizes and puts the sign on at the end, negative when the signs differ. Its cost is the answer, 2,147,483,647 subtractions for 2^31 − 1 divided by 1:

```pseudo
function divide_subtract(a, b)                  // as many steps as the quotient
    negative = (a < 0) != (b < 0)
    a = abs(a)
    b = abs(b)
    quotient = 0
    while a >= b
        a = a - b
        quotient = quotient + 1
    return -quotient if negative else min(quotient, 2^31 - 1)
```

Take away bigger pieces: b, 2b, 4b, ... The piece is doubled while twice the piece still fits in what is left; take it away and add how many b it was to the answer. Doubling is a left shift, so nothing is multiplied. The steps are at most 31 pieces, but each builds its piece from the bottom again:

```pseudo
function divide_doubling(a, b)                  // at most 31 pieces
    negative = (a < 0) != (b < 0)
    a = abs(a)
    b = abs(b)
    quotient = 0
    while a >= b
        piece = b
        copies = 1
        while a >= piece shift left 1
            piece = piece shift left 1
            copies = copies shift left 1
        a = a - piece
        quotient = quotient + copies
    return -quotient if negative else min(quotient, 2^31 - 1)
```

Long division goes over the pieces once, from the biggest to the smallest: for k from 31 down to 0, if b << k fits in what is left, take it away and set bit k of the answer. What is left is less than the piece just tried, so each bit is decided exactly once:

```pseudo
function divide(a, b)                           // 32 steps
    negative = (a < 0) != (b < 0)
    a = abs(a)
    b = abs(b)                                  // sizes up to 2^31 need a wide type
    quotient = 0
    for k from 31 down to 0
        if a >= b shift left k
            a = a - (b shift left k)
            quotient = quotient or (1 shift left k)
    return -quotient if negative else min(quotient, 2^31 - 1)
```

> [!worked] 53 divided by 5
> The pieces that fit are 5 << 3 = 40 (13 is left) and 5 << 1 = 10 (3 is left), so bits 3 and 1 are set: 1010, which is 10, with 3 left over. −7 / 2: the sizes give 3, and the signs differ: −3, not −4.

> [!mistakes]
> - Trying the pieces from the smallest: 53 / 5 comes out as 7.
> - Using floor division: −7 // 2 is −4 in Python.
> - Taking abs of −2^31 in a 32-bit type: it needs 33 bits.
> - Shifts up to 2^62 in a 32-bit type.

## A recipe

1. **Write the slow way and count what it tries:** a counter per value, a pass over every number up to A, a search away from A, or a subtraction per unit of the answer.
2. **Find where two values differ**, and let that bit split the problem into two easy ones.
3. **Look at each bit position as a column** and ask whether it has a period you can count.
4. **Turn the arithmetic into a bit question** when a sum and an XOR meet: they are equal exactly when there is no carry.
5. **Decide an answer bit by bit from the top**, once each, when the answer is a sum of powers of two times something.
6. **Check against the slow way** on many small inputs.

```mermaid
flowchart TD
  Q["A question about<br>bits and arithmetic"] --> W{"What is asked?"}
  W -->|"two odd ones out"| S["XOR all, split by a bit of x ^ y,<br>XOR each group"]
  W -->|"1 bits of 1 to A"| C["Each bit position is a cycle:<br>full cycles plus the partial one"]
  W -->|"sum equals XOR"| N["No carry: A & X == 0"]
  W -->|"divide without / and *"| D["b << k from k = 31 down,<br>take away when it fits"]
```
Figure: Which idea answers which question about bits and arithmetic.

> [!model] A row of counters, each with its own blinking lamp. The lamp of bit 0 blinks every count, the lamp of bit 1 every second count, and in general the lamp of bit b stays off for 2^b counts and on for 2^b counts. Counting how many times each lamp was on up to A is counting full blinks and the part of the last one. Long division is paying a bill with coins of size b, 2b, 4b, ... starting with the biggest coin that still fits.

> [!say] "For two singles I XOR everything to get x xor y, take its lowest set bit, which is a place where they differ, and split the list by it so that each group has one single and XOR each group. To count the set bits of 1 to A I treat each bit position as a cycle of two to the b zeros and ones, count the full cycles and the part of the last one, 31 steps in all. A plus X equals A xor X exactly when there is no carry, so A and X share no bit, and the nearest such numbers are the complement within A's length and the next power of two. And I divide by going over b shifted left by k from 31 down, taking it away when it fits and setting that bit of the answer."

## Key terms

- **Lowest set bit:** the lowest 1 bit of a number, isolated by d & −d.
- **Cycle of a bit position:** bit b of 0, 1, 2, ... repeats every 2^(b + 1) numbers: 2^b zeros and then 2^b ones.
- **Population count:** the number of 1 bits of a number.
- **Carry:** a 1 moved to the next position when two 1s are added; A + X equals A ^ X exactly when there are none.
- **Binary long division:** dividing by taking away shifted copies of the divisor from the biggest to the smallest and setting the answer's bit for each one that fits.
- **Truncation toward zero:** dropping the fraction of a quotient, so −4.5 becomes −4.

## Interview questions

### Two numbers appear once, all the others twice. Find them in O(n) time and O(1) memory. {tricky}

XOR everything to get x ^ y, which is not 0. Take its lowest 1 bit with d & −d: x and y differ there. Split the list by that bit and XOR each group: equal values stay together, and each group has one single. Three passes.

### Count the set bits in all the numbers from 1 to N. {tricky}

Treat each bit position as a column with the cycle 2^b zeros, 2^b ones, period 2^(b + 1). In 0 to N there are (N + 1) div period full cycles, each with 2^b ones, plus max(0, (N + 1) mod period − 2^b) from the last partial cycle. O(log N) against O(N log N) for counting each number.

### When does a + x equal a ^ x? {basic}

a ^ x is the sum without the carries, so they are equal exactly when no carry is made: when a and x have no 1 bit in common, a & x = 0.

### Divide two integers without *, / or %. {tricky}

Work with the absolute values in a wide type. For k from 31 down to 0, if b << k is at most what is left, subtract it and set bit k of the answer. 32 steps. Put the sign on (negative when the signs differ, fraction dropped toward zero), and return 2^31 − 1 for −2^31 / −1. Repeated subtraction takes as many steps as the quotient.

### How does x & −x work? {scenario}

In two's complement, negating is flipping every bit and adding 1. The flip turns the trailing zeros into ones, and the +1 carries through them and stops at the lowest 1 bit, which is 1 in both. Every bit above is flipped, so the AND keeps only the lowest 1 bit.

> [!cheat]
> - Two singles: XOR all, split by d & −d of the XOR, XOR each group.
> - 1 bits of 0 to A: per column, (A + 1) div 2^(b + 1) × 2^b + max(0, (A + 1) mod 2^(b + 1) − 2^b); 31 columns.
> - A + X = A ^ X exactly when A & X = 0; below A: (2^L − 1) ^ A; above A: 2^L; L = bits of A.
> - Divide: k from 31 down to 0, take b << k away when it fits, set bit k; sizes in a wide type; sign last; clamp −2^31 / −1.
> - d & −d keeps the lowest 1 bit; d & (d − 1) removes it.

**Further reading:** Wikipedia, "Division algorithm" · Wikipedia, "Two's complement" · Wikipedia, "Exclusive or"
