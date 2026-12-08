# Number Systems and Bit Manipulation
*a number is a row of switches*

> [!oneline] every whole number is stored as bits, each worth twice the one to its right; bitwise operators change all the bits at once, and a mask with a single 1 picks out the one bit you want.

## Why a programmer needs bits

You can write a lot of software without ever thinking in binary. Then one day a file has the wrong permissions, a colour comes out green instead of blue, an address lands in the wrong subnet, or an interviewer asks for an answer "in constant extra space". Each of those is a question about bits.

| Where you meet bits | What is going on underneath |
|---|---|
| File permissions such as 755 | Nine yes/no bits, written as three octal digits |
| Colours such as #3A7BD5 | Three bytes (red, green, blue), written in hex |
| Network masks such as /24 | 32 bits; AND with the mask keeps the network part |
| Feature flags, option sets | One named bit per setting, packed into one integer |
| "Use O(1) extra space" problems | XOR, shifts and masks instead of a dictionary |

This guide builds the ideas in order: place value, conversion, the operators, masks, negative numbers, and then the three classic problems of the lecture (the single number, binary addition, counting 1 bits).

## Place value in any base

In base 10, each place is worth ten times the place to its right. In **base b**, each place is worth b times. A digit's worth is the digit times b to the power of its position, counting positions from **0** at the right.

| The number 2024 in | Digits | Check |
|---|---|---|
| Base 10 | 2 0 2 4 | 2 × 1000 + 0 × 100 + 2 × 10 + 4 |
| Base 16 (hex) | 7 E 8 | 7 × 256 + 14 × 16 + 8 = 1792 + 224 + 8 |
| Base 8 (octal) | 3 7 5 0 | 3 × 512 + 7 × 64 + 5 × 8 + 0 |
| Base 2 (binary) | 111 1110 1000 | 1024 + 512 + 256 + 128 + 64 + 32 + 8 |

Hex needs sixteen digits, so after 9 it borrows letters: A = 10, B = 11, C = 12, D = 13, E = 14, F = 15.

> [!model] An odometer. In base 10 a wheel rolls over from 9 to 0 and pushes the next wheel on by one. In binary each wheel has only 0 and 1, so it rolls over at every second step, and the wheels fill up from the right: 0, 1, 10, 11, 100, 101, 110, 111, 1000.

## Converting between bases

**From a number to base b**, divide by b again and again. Each remainder is the next digit, starting from the **lowest**, so the digits come out backwards.

```pseudo
function to_base(n, b)                   // n >= 0, b from 2 to 16
    digits = "0123456789ABCDEF"
    if n is 0 then return "0"
    out = empty list
    while n > 0
        append digits[n mod b] to out    // the lowest digit first
        n = n div b                      // whole-number division
    return out reversed, joined
```

**From base b to a number**, read the digits from the left. For each one, multiply what you have by b and add the digit (this is Horner's method). It never needs a power of b.

```pseudo
function from_base(s, b)
    value = 0
    for each character c in s, from the left
        value = value * b + (the digit value of c)
    return value
```

> [!worked] 2024 to hex, and back
> | Step | n | n div 16 | n mod 16 | Digit |
> |---|---|---|---|---|
> | 1 | 2024 | 126 | 8 | 8 |
> | 2 | 126 | 7 | 14 | E |
> | 3 | 7 | 0 | 7 | 7 |
>
> Read the digits from the last step to the first: **7E8**. Back with Horner: 7; 7 × 16 + 14 = 126; 126 × 16 + 8 = 2024.

How many digits does n need? In base b, about log_b(n) + 1, which is why both loops run in about log n steps: 2024 needs 11 bits but only 3 hex digits.

## Octal and hex are binary in short form

Because 8 = 2³ and 16 = 2⁴, you do not need division to go between them and binary. Group the bits from the **right**: threes for octal, fours for hex. Each group is one digit.

```mermaid
flowchart LR
  B["2024 in binary|11111101000"]:::dark --> H["groups of 4|111 1110 1000"]:::blue
  H --> HX["hex 7E8"]:::green
  B --> O["groups of 3|11 111 101 000"]:::orange
  O --> OC["octal 3750"]:::green
```
Figure: Grouping bits from the right turns binary into hex or octal without any arithmetic.

A 4-bit group is called a **nibble**, and two hex digits are exactly one byte. That is why memory dumps, colours and hashes are written in hex, and why Unix permissions, which come in threes, are written in octal.

## The six bitwise operators

A bitwise operator takes each column of bits on its own. There is no carrying between columns.

| a | b | a AND b | a OR b | a XOR b |
|---|---|---|---|---|
| 0 | 0 | 0 | 0 | 0 |
| 0 | 1 | 0 | 1 | 1 |
| 1 | 0 | 0 | 1 | 1 |
| 1 | 1 | 1 | 1 | 0 |

NOT flips one number's bits. The shifts slide the whole row: a left shift by k appends k zeros on the right (multiplying by 2ᵏ), and a right shift by k drops the lowest k bits (dividing by 2ᵏ, rounding down).

> [!worked] 22 and 13
> 22 = `10110`, 13 = `01101`.
>
> - AND = `00100` = **4**: only bit 2 is set in both.
> - OR = `11111` = **31**: every bit is set in one or the other.
> - XOR = `11011` = **27**: the bits where they differ.
> - 22 shifted left by 1 = `101100` = **44**; 22 shifted right by 2 = `101` = **5** (22 / 4 = 5.5, rounded down).

One identity ties AND and XOR to addition: **a + b = (a XOR b) + 2 × (a AND b)**. XOR is addition without the carries, and AND finds the columns that carry (each carry is worth twice its column, hence the 2). Check: 27 + 2 × 4 = 35 = 22 + 13. Repeating that step until there is no carry left adds two numbers with no + at all, a favourite interview puzzle.

## Masks: one bit, or a group of bits

A **mask** is a number whose 1 bits mark the bits you care about. `1 shifted left by i` is a mask for bit i alone.

```pseudo
function get_bit(x, i)    return (x shifted right by i) AND 1
function set_bit(x, i)    return x OR (1 shifted left by i)
function clear_bit(x, i)  return x AND NOT (1 shifted left by i)
function toggle_bit(x, i) return x XOR (1 shifted left by i)
function low_bits(x, k)   return x AND ((1 shifted left by k) - 1)  // lowest k bits
```

The last line deserves a second look: `(1 shifted left by k) - 1` is k ones in a row (1000 - 1 = 0111), so ANDing with it keeps the lowest k bits and clears the rest. To pull a **field** out of the middle of a number, shift it down first, then mask.

```mermaid
flowchart LR
  C["#3A7BD5|24 bits"]:::dark --> R["red|bits 23 to 16"]:::pink
  C --> G["green|bits 15 to 8"]:::green
  C --> B["blue|bits 7 to 0"]:::blue
```
Figure: A colour packs three bytes into one number. Shift the field down to bit 0, then AND with 0xFF.

> [!worked] Unpacking #3A7BD5
> - red = (c shifted right by 16) AND 0xFF = 0x3A = **58**
> - green = (c shifted right by 8) AND 0xFF = 0x7B = **123**
> - blue = c AND 0xFF = 0xD5 = **213**
>
> Packing goes the other way: (red shifted left by 16) OR (green shifted left by 8) OR blue.

**Flags** are masks with names. A permission system might define READ = 4, WRITE = 2, EXECUTE = 1 (bits 2, 1 and 0), and then:

```pseudo
function has(mode, flag)     return (mode AND flag) is not 0
function grant(mode, flag)   return mode OR flag
function revoke(mode, flag)  return mode AND NOT flag
```

Many settings fit in one integer, the check is one instruction, and the whole set is copied or stored as one number. This is how Unix modes, open-file options and many database and network header fields work.

## Negative numbers: two's complement

A computer stores a signed whole number in a fixed number of bits, and almost every computer uses **two's complement**: the top bit's weight is **negative**. In 8 bits the places are worth -128, 64, 32, 16, 8, 4, 2 and 1, so the range is -128 to 127.

To negate: **flip every bit, then add 1.** Why that works: x plus (NOT x) has a 1 in every column, which in two's complement is -1. So NOT x = -x - 1, and NOT x + 1 = -x.

> [!worked] -37 in 8 bits
> 37 = `00100101`. Flip: `11011010`. Add 1: **`11011011`**. Check with the weights: -128 + 64 + 16 + 8 + 2 + 1 = -37.

Three consequences to remember:

- **The top bit is the sign.** 1 means negative. That is why right-shifting a negative number usually copies the sign bit in (an **arithmetic** shift): -8 shifted right by 1 is -4, not a large positive number.
- **Overflow wraps around.** In 8 bits, 127 + 1 is `10000000`, which is -128. A fixed width cannot hold the true answer, and it fails silently.
- **There is only one zero,** and addition is the same circuit for signed and unsigned numbers. Older schemes (sign and magnitude) had a +0 and a -0 and needed extra logic.

Languages differ in the width they give you. Some have fixed 32- or 64-bit integers; JavaScript applies its bitwise operators to 32 bits; Python's integers have no width at all and behave as if a negative number had infinitely many 1s on its left. When a problem says "a 32-bit unsigned integer", in a language without that width you **mask** every result to 32 bits yourself.

## XOR cancels

Three facts make XOR special:

1. a XOR a = 0
2. a XOR 0 = a
3. the order does not matter (XOR is commutative and associative)

So in any list where values come in pairs, the pairs vanish when you XOR everything together, wherever they sit.

```pseudo
function single_number(nums)             // every value twice, except one
    result = 0
    for each x in nums
        result = result XOR x
    return result                        // n steps, no extra memory
```

The same trick finds the **missing number**: a list holds n different values from 0 to n, with one missing. XOR together every number from 0 to n **and** every value in the list. Each present value appears twice and cancels; the missing one appears once.

> [!worked] Missing from [3, 0, 1]
> 0 XOR 1 XOR 2 XOR 3 = 0. The list: 3 XOR 0 XOR 1 = 2. And 0 XOR 2 = **2**, the missing value. A sum works too (0 + 1 + 2 + 3 - 4 = 2), but XOR can never overflow, because it has no carries.

## Adding binary strings

When numbers arrive as strings of 0s and 1s, possibly thousands of digits long, you add them the way you add on paper: right to left, one column at a time, with a carry.

```pseudo
function add_binary(a, b)
    i = length of a - 1
    j = length of b - 1
    carry = 0
    out = empty list
    while i >= 0 or j >= 0 or carry > 0
        total = carry
        if i >= 0 then total = total + digit a[i]; i = i - 1
        if j >= 0 then total = total + digit b[j]; j = j - 1
        append (total mod 2) to out      // the digit that stays
        carry = total div 2              // the digit that moves left
    return out reversed, joined
```

> [!worked] 1101 + 111 (13 + 7)
> | Column | a | b | Carry in | Total | Write | Carry out |
> |---|---|---|---|---|---|---|
> | 0 | 1 | 1 | 0 | 2 | 0 | 1 |
> | 1 | 0 | 1 | 1 | 2 | 0 | 1 |
> | 2 | 1 | 1 | 1 | 3 | 1 | 1 |
> | 3 | 1 | none | 1 | 2 | 0 | 1 |
> | 4 | none | none | 1 | 1 | 1 | 0 |
>
> Read the written digits from the bottom: **10100** = 20. Column 4 exists only because of the carry, which is why the loop runs while there is a carry left.

The loop runs max(length of a, length of b) + 1 times at most. It never turns the strings into numbers, so it works for any length.

## Counting the 1 bits

The number of 1 bits in n is its **population count** (also popcount or Hamming weight). The simplest way: test the last bit, shift it away, repeat until nothing is left.

```pseudo
function count_ones(n)                   // n >= 0
    count = 0
    while n is not 0
        count = count + (n AND 1)
        n = n shifted right by 1         // in a 32-bit language: the unsigned shift
    return count                         // one step per bit
```

44 = `101100` has **3** ones, found in 6 steps. In a language with 32-bit signed bitwise operators, a number with bit 31 set looks negative; an arithmetic right shift keeps copying the 1 in, and the loop never ends. Use the **unsigned** (logical) shift there. The next lecture counts in one step per **1 bit** instead of one per bit, with the trick n AND (n - 1).

> [!mistakes]
> - **A bit value written in decimal:** 755 is not octal 755. Write permissions and masks with their base prefix.
> - **The precedence of AND against ==:** in C, Java and JavaScript, `x & 1 == 0` compares first. Bracket every bitwise test.
> - **Expecting NOT to give a small positive number:** NOT 12 is -13. Mask it to the width you mean.
> - **An arithmetic right shift in a bit-counting loop:** a negative-looking 32-bit value never reaches 0.
> - **Forgetting the final carry** in binary addition: 1 + 1 becomes 0 instead of 10.
> - **Using ^ for a power:** it is XOR. 2 ^ 3 is 1.
> - **Assuming every language has the same width:** 1 shifted left by 31 is negative in 32 bits and 2147483648 in a language without a width.

> [!say] "The values come in pairs except one, so I'll XOR them all together: a XOR a is 0, a XOR 0 is a, and the order doesn't matter, so every pair cancels and the single value is what's left. That is one pass, O(n) time, and O(1) extra space, against O(n) space for a dictionary of counts. Edge case: a list of one value returns that value."

## Key terms

- **Bit, byte, nibble:** a binary digit; 8 bits; 4 bits (one hex digit).
- **Base (radix):** the number of digits a system uses; each place is worth base times the one to its right.
- **Bit position:** counted from 0 at the right; bit i is worth 2ⁱ.
- **Horner's method:** reading digits left to right with "multiply by the base, add the digit".
- **Bitwise operator:** AND, OR, XOR, NOT and the shifts, applied to each bit position on its own.
- **Mask:** a number whose 1 bits select the bits to read or change.
- **Field:** a group of neighbouring bits with one meaning, such as the green byte of a colour.
- **Flag:** a single named bit in a number that holds several yes/no settings.
- **Two's complement:** signed numbers with a negative-weight top bit; negate by flipping and adding 1.
- **Sign bit:** the top bit of a signed fixed-width number.
- **Overflow:** a result too big for the width, which wraps around.
- **Arithmetic / logical right shift:** copies the sign bit in / shifts in zeros.
- **Population count:** the number of 1 bits.
- **Hamming distance:** the number of bit positions where two values differ.

## Interview questions

### What is the difference between & and &&? {basic}

The single `&` is bitwise: it ANDs each pair of bits and returns a number. The double `&&` (Python's `and`) is logical: it works on true and false and stops early once the answer is known. `6 & 3` is 2 (`110` AND `011` = `010`); `6 && 3` only asks whether both sides count as true.

### How do you test whether a number is odd without the remainder operator? {basic}

Look at bit 0: n AND 1 is 1 for odd numbers and 0 for even ones, because every other place value is even. In two's complement this works for negative numbers too.

### How do you check, set, clear and toggle bit i? {basic}

Build the mask 1 shifted left by i. Check with (x shifted right by i) AND 1; set with x OR mask; clear with x AND NOT mask; toggle with x XOR mask.

### Every number appears twice except one. Find it in O(1) extra space. {basic}

XOR them all. Pairs cancel because a XOR a = 0, XOR with 0 changes nothing, and the order does not matter, so the single value is left. One pass, no memory beyond one variable.

### What is two's complement? {basic}

The usual way to store signed integers: in a fixed width, the top bit has a negative weight. You negate by flipping every bit and adding 1. It gives one zero and lets one adder handle signed and unsigned numbers.

### What is NOT 5, and why? {tricky}

-6. NOT flips every bit, and x + NOT x is all ones, which is -1 in two's complement; so NOT x = -x - 1. To get the 3-bit answer (`010` = 2), mask it: NOT 5 AND 0b111.

### Is n a power of two? {tricky}

A power of two has exactly one 1 bit. n AND (n - 1) clears the lowest 1 bit, so the test is n > 0 and (n AND (n - 1)) = 0. The n > 0 part rejects 0, which would otherwise pass.

### Add two integers without using + or -. {tricky}

XOR adds without carries; AND shifted left by 1 gives the carries. Repeat sum = a XOR b, carry = (a AND b) shifted left by 1, with a = sum and b = carry, until the carry is 0. In a language without a fixed width, mask to 32 bits at each step, or a negative number never stops carrying.

### Add two binary numbers given as strings of up to 10,000 digits. {scenario}

Do not convert them to numbers: they are too long for a fixed-width integer. Walk both strings from the right with a carry, write total mod 2, carry total div 2, keep going while either string has digits or the carry is 1, and reverse the result. O(n) time.

### A list holds n different numbers from 0 to n, one missing. Find it. {scenario}

XOR every number from 0 to n with every value in the list; everything present cancels and the missing value remains. The sum formula n(n + 1)/2 minus the list's sum also works, but XOR cannot overflow.

### A service stores each user's permissions in one integer. How do you design the operations? {scenario}

Give each permission one bit: READ = 1, WRITE = 2, ADMIN = 4, and so on. Check with mode AND flag, grant with OR, revoke with AND NOT. A 64-bit integer holds 64 permissions, checks are one instruction, and the database stores one column. The cost: the meaning of each bit must never change once data is stored, so add new permissions at new bits only.

### Why does a JavaScript bit loop on 2³¹ never finish with `>>`, but finish with `>>>`? {tricky}

JavaScript's bitwise operators work on 32-bit signed integers, so 2³¹ has the sign bit set and reads as negative. `>>` copies the sign bit in on every shift, so the value becomes -1 and stays there. `>>>` shifts in zeros, so the value reaches 0 after 32 shifts.

> [!cheat]
> - Bit i is worth 2ⁱ, counted from 0 at the right.
> - To base b: divide by b, keep remainders, reverse. From base b: times b, plus digit.
> - Octal = 3 bits a digit, hex = 4 bits a digit; group from the right.
> - Bit i: get (x >> i) & 1; set x | 1 << i; clear x & ~(1 << i); toggle x ^ 1 << i.
> - The lowest k bits: x & ((1 << k) - 1).
> - Two's complement: flip and add 1; ~x = -x - 1.
> - XOR: a ^ a = 0, a ^ 0 = a; pairs cancel in any order.
> - Binary addition: write total mod 2, carry total div 2, loop while a carry is left.
> - Bracket bitwise tests; use the unsigned shift in 32-bit loops.

**Further reading:** Wikipedia, "Binary number" and "Two's complement" · cp-algorithms, "Bit manipulation" · Sean Eron Anderson, "Bit Twiddling Hacks" (Stanford) · Henry S. Warren, *Hacker's Delight* (2nd edition, 2012), chapters 2 and 5 · Charles Petzold, *Code: The Hidden Language of Computer Hardware and Software* (2nd edition, 2022), for how binary becomes circuits.
