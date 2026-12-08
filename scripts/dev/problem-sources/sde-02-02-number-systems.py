# SDE Program, track 02, lecture 02 (Number Systems and Bit Manipulation): the problems its day sets, and two for the rest of the lecture.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-02-02-number-systems.py
LECTURE = 'sde-program/02-problem-solving-foundations-1/02-number-systems-and-bit-manipulation/README.md'

PROBLEMS = [
P(
    slug='number-of-1-bits', title='Number of 1 Bits', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Count the 1 bits of a 32-bit unsigned integer with & and >>, one bit at a time.',
    related=[
        {'slug': 'counting-bits', 'why': 'The same count for every number from 0 to n, reusing the answers you already have.'},
        {'slug': 'bit-toolkit', 'why': 'Reading one bit at a time with a mask, the building block of this loop.'},
        {'slug': 'single-number', 'why': 'Another problem that is one short loop once you think in bits.'},
    ],
    statement=r'''Write `count_ones(n)`. `n` is a whole number from `0` to `2**32 - 1` (a 32-bit unsigned integer). Return how many of its bits are `1`.

This count has several names: the **population count**, the **popcount** or the **Hamming weight**.

**Examples**

```python
count_ones(11)            # 3     (11 is 1011)
count_ones(128)           # 1     (10000000)
count_ones(0)             # 0
count_ones(4294967295)    # 32    (2**32 - 1)
```

`bin(n).count("1")` and, from Python 3.10, `n.bit_count()` would do it in one line. Write it with `&` and `>>` instead, the way an interviewer asks for it and the way you would in a language without those helpers.''',
    starter=r'''def count_ones(n):
    """Return how many bits of n (0 <= n < 2**32) are 1."""
    ...''',
    tests=r'''assert count_ones(11) == 3
assert count_ones(128) == 1
assert count_ones(0) == 0
assert count_ones(1) == 1
assert count_ones(4294967295) == 32
assert count_ones(2**31) == 1, "the top bit of 32 counts too"
assert count_ones(0b10110100) == 4
assert count_ones(255) == 8
assert all(count_ones(n) == bin(n).count("1") for n in range(4096))
values = [(k * 2654435761) % 2**32 for k in range(20_000)]
assert [count_ones(v) for v in values] == [bin(v).count("1") for v in values], "wrong for some large 32-bit values"''',
    hints=[
        r'''`n & 1` is the last bit of `n`: 1 if it is set, 0 if not.''',
        r'''After you look at the last bit, throw it away with `n >>= 1`, so the next bit becomes the last. Stop when `n` is 0.''',
        r'''Add `n & 1` to a counter on every step. The loop runs once per bit, at most 32 times. Make sure the condition is `while n`, not `while n > 1`, or the top bit is never counted.''',
    ],
    solution=r'''def count_ones(n):
    count = 0
    while n:
        count += n & 1     # is the last bit 1?
        n >>= 1            # drop it; the next bit becomes the last
    return count''',
    explanation=r'''**The idea.** `n & 1` reads the last bit; `n >>= 1` removes it. Repeat until nothing is left, adding up the bits you read.

**Complexity.** One step per bit of `n`: at most 32 for a 32-bit number, so O(1) for a fixed width, or O(log n) in general.

**Faster.** `n &= n - 1` clears the **lowest 1 bit** in one step (subtracting 1 turns that 1 into 0 and every 0 below it into 1). Counting how many times you can do that before `n` is 0 takes one step per **1 bit**, not per bit. The next lecture explains why it works.

**In JavaScript** the same loop needs `n >>>= 1`, not `n >>= 1`: bitwise operators there work on 32-bit signed integers, so `2**31` reads as negative, `>>` keeps copying its sign bit in, and the loop never ends.

**Mistakes to avoid.** `while n > 1` (the top bit is never counted). Shifting by more than 1. Counting the length of the binary string instead of its 1s.'''
),
P(
    slug='add-binary-strings', title='Add Binary Strings', topic='strings-and-parsing', difficulty='beginner', module=LECTURE,
    description='Add two binary numbers given as strings of up to 10,000 digits, column by column with a carry.',
    related=[
        {'slug': 'add-two-numbers', 'why': 'The same column-by-column addition with a carry, on linked lists of decimal digits.'},
        {'slug': 'convert-to-base', 'why': 'Writing a number in base 2 (or any base) in the first place.'},
        {'slug': 'string-to-integer', 'why': 'Reading digits from a string one at a time, with the edge cases that come with it.'},
    ],
    statement=r'''Write `add_binary(a, b)`. `a` and `b` are binary numbers written as strings of `0`s and `1`s. Return their sum, also as a binary string.

- Each string has 1 to 10,000 digits and no leading zeros, except the number zero itself, which is `"0"`.
- The answer must have no leading zeros either.

**Examples**

```python
add_binary("11", "1")        # "100"    (3 + 1)
add_binary("1010", "1011")   # "10101"  (10 + 11)
add_binary("0", "0")         # "0"
```

Python could turn both strings into numbers with `int(a, 2)` and back with `bin`, because its integers have no size limit. In most languages a 10,000-digit number does not fit in any integer type, so add the strings the way you add on paper: right to left, one column at a time.''',
    starter=r'''def add_binary(a, b):
    """Return the sum of the binary strings a and b, as a binary string."""
    ...''',
    tests=r'''assert add_binary("11", "1") == "100"
assert add_binary("1010", "1011") == "10101"
assert add_binary("0", "0") == "0"
assert add_binary("1", "0") == "1"
assert add_binary("0", "1") == "1"
assert add_binary("1", "1") == "10", "do not forget the last carry"
assert add_binary("1111", "1") == "10000"
assert add_binary("1", "111") == "1000", "the shorter string can be either one"
assert add_binary("100", "110010") == "110110"
ones = "1" * 10_000
assert add_binary(ones, "1") == "1" + "0" * 10_000, "a carry that runs through 10,000 digits"
pattern = "10" * 5_000
assert add_binary(pattern, pattern) == pattern + "0", "adding a number to itself doubles it: one 0 more on the right"''',
    hints=[
        r'''Start from the **last** character of each string, as in long addition, and keep a `carry` (0 or 1).''',
        r'''In each column, `total = carry + digit of a + digit of b` (a string that has run out adds 0). Write `total % 2` and carry `total // 2`.''',
        r'''Keep going while either string has digits **or the carry is 1**, or `"1" + "1"` gives `"0"`. You collect the digits backwards, so reverse them at the end.''',
    ],
    solution=r'''def add_binary(a, b):
    i, j = len(a) - 1, len(b) - 1
    carry = 0
    out = []
    while i >= 0 or j >= 0 or carry:
        total = carry
        if i >= 0:
            total += int(a[i])
            i -= 1
        if j >= 0:
            total += int(b[j])
            j -= 1
        out.append(str(total % 2))   # the digit that stays in this column
        carry = total // 2           # the digit that moves left
    return "".join(reversed(out))''',
    explanation=r'''**The idea.** Long addition in base 2. Walk both strings from the right with one index each. A column's total is at most 1 + 1 + 1 = 3, so write `total % 2` and carry `total // 2`. A string that runs out simply stops adding.

**Complexity.** O(max(len(a), len(b))) time; the output list is the only extra space.

**Why not `bin(int(a, 2) + int(b, 2))[2:]`?** In Python it works and is fast. But it hides the algorithm the question is testing, and in a language with fixed-width integers the conversion overflows long before 10,000 digits.

**Mistakes to avoid.** Stopping when both strings run out while a carry is still 1. Forgetting to reverse the digits. Padding the shorter string with zeros on the **right** instead of the left. Writing the carry into the column and carrying the digit (swapping `%` and `//`).'''
),
P(
    slug='convert-to-base', title='Convert to Base', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Write a whole number in any base from 2 to 16 by repeated division, negatives and zero included.',
    related=[
        {'slug': 'base62-url-shortener', 'why': 'The same repeated division in base 62, turning database IDs into short links.'},
        {'slug': 'add-binary-strings', 'why': 'Arithmetic on numbers once they are written in base 2.'},
        {'slug': 'string-to-integer', 'why': 'The other direction: reading digits from a string back into a number.'},
    ],
    statement=r'''Write `to_base(n, base)`. Return the whole number `n` written in `base`, as a string.

- `base` is from 2 to 16. Digits above 9 are the uppercase letters `A` to `F` (A = 10, ..., F = 15).
- `n` can be any integer, up to 10¹⁸ in size. A negative number is a `-` followed by the digits of its absolute value.
- No leading zeros; zero itself is `"0"`.

**Examples**

```python
to_base(493, 8)      # "755"
to_base(13, 2)       # "1101"
to_base(255, 16)     # "FF"
to_base(2024, 16)    # "7E8"
to_base(0, 7)        # "0"
to_base(-10, 2)      # "-1010"
```

The first is the file mode from the lecture's story. Python's `bin`, `oct`, `hex` and `format` cover only bases 2, 8 and 16, so this one you write yourself.''',
    starter=r'''def to_base(n, base):
    """Return the integer n written in base (2 to 16), uppercase digits, '-' for negatives."""
    ...''',
    tests=r'''assert to_base(493, 8) == "755"
assert to_base(13, 2) == "1101"
assert to_base(255, 16) == "FF"
assert to_base(2024, 16) == "7E8"
assert to_base(0, 7) == "0", "zero is written as 0"
assert to_base(0, 2) == "0"
assert to_base(-10, 2) == "-1010", "a negative number keeps its sign"
assert to_base(-255, 16) == "-FF"
assert to_base(7, 7) == "10"
assert to_base(10**18, 16) == "DE0B6B3A7640000"
assert to_base(10**18, 3) == "20122212221021011100201020220212020001", "large numbers in an odd base"
assert all(int(to_base(n, b), b) == n for b in range(2, 17) for n in range(-300, 301)), "wrong for some number from -300 to 300"
assert all(to_base(n, 16) == to_base(n, 16).upper() for n in range(256)), "digits above 9 are uppercase"''',
    hints=[
        r'''`n % base` is the last digit of `n` in that base, and `n // base` is what is left once that digit is removed.''',
        r'''Repeat until `n` is 0, collecting the remainders. They come out last digit first, so reverse them. Index into `"0123456789ABCDEF"` to turn a remainder into a character.''',
        r'''Handle the two special cases before the loop: `0` (the loop would never run and return an empty string) and negative numbers (remember the sign, then convert `abs(n)`).''',
    ],
    solution=r'''DIGITS = "0123456789ABCDEF"


def to_base(n, base):
    if n == 0:
        return "0"
    sign = "-" if n < 0 else ""
    n = abs(n)
    out = []
    while n > 0:
        out.append(DIGITS[n % base])   # the lowest digit first
        n //= base
    return sign + "".join(reversed(out))''',
    explanation=r'''**The idea.** Repeated division. `n % base` is the lowest digit and `n // base` drops it, exactly as `n % 10` and `n // 10` peel off decimal digits. The digits come out lowest first, so reverse them.

**Complexity.** One step per digit: O(log n) for base n. 10¹⁸ in base 2 is 60 steps.

**Why the special cases.** The loop never runs for 0, so 0 needs its own answer. For a negative `n`, `while n > 0` never runs either, and `while n != 0` never stops: `//` rounds down, so `-1 // 2` is `-1` forever. Convert `abs(n)` and put the sign back.

**The other direction** is Horner's method: start at 0 and, for each digit from the left, multiply by the base and add the digit. Python's `int(text, base)` does exactly that, which is how the tests check your answers.

**Mistakes to avoid.** Not reversing. Returning `""` for 0. Lowercase letters. A leading zero from a loop that runs one step too many.'''
),
P(
    slug='bit-toolkit', title='Bit Toolkit: Get, Set, Clear and Toggle', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Write the four one-line bit operations every bit trick is built from: get, set, clear and toggle bit i.',
    related=[
        {'slug': 'number-of-1-bits', 'why': 'Reading every bit of a number, one after another.'},
        {'slug': 'single-number', 'why': 'XOR, the operator behind toggle, finding the one value without a partner.'},
        {'slug': 'subsets', 'why': 'Each subset of n items is an n-bit mask: bit i says whether item i is in.'},
    ],
    statement=r'''Write four functions. In each, `x` is a whole number from `0` to `2**64 - 1`, and `i` is a bit position from `0` (the rightmost bit, worth 1) to `63`.

| Function | Returns |
|---|---|
| `get_bit(x, i)` | `1` if bit `i` of `x` is set, else `0` |
| `set_bit(x, i)` | `x` with bit `i` made 1 |
| `clear_bit(x, i)` | `x` with bit `i` made 0 |
| `toggle_bit(x, i)` | `x` with bit `i` flipped |

Every other bit stays as it was, and setting a bit that is already set (or clearing one that is already clear) changes nothing.

**Examples**, with `x = 0b1010` (10):

```python
get_bit(0b1010, 3)       # 1
get_bit(0b1010, 2)       # 0
set_bit(0b1010, 0)       # 0b1011    (11)
clear_bit(0b1010, 3)     # 0b0010    (2)
toggle_bit(0b1010, 1)    # 0b1000    (8)
```

`get_bit` returns `0` or `1`, never the value of the bit (`8` for bit 3). Each one is a single line with `&`, `|`, `^`, `~`, `<<` or `>>`.''',
    starter=r'''def get_bit(x, i):
    """1 if bit i of x is set, else 0."""
    ...


def set_bit(x, i):
    """x with bit i made 1."""
    ...


def clear_bit(x, i):
    """x with bit i made 0."""
    ...


def toggle_bit(x, i):
    """x with bit i flipped."""
    ...''',
    tests=r'''assert get_bit(0b1010, 1) == 1
assert get_bit(0b1010, 2) == 0
assert get_bit(0b1010, 3) == 1, "return 1, not the value of the bit (8)"
assert get_bit(0b1010, 0) == 0
assert set_bit(0b1010, 0) == 0b1011
assert set_bit(0b1010, 1) == 0b1010, "setting a bit that is already 1 changes nothing"
assert clear_bit(0b1010, 3) == 0b0010
assert clear_bit(0b1010, 0) == 0b1010, "clearing a bit that is already 0 changes nothing"
assert toggle_bit(0b1010, 2) == 0b1110
assert toggle_bit(0b1010, 1) == 0b1000
assert set_bit(0, 63) == 2**63
assert clear_bit(2**64 - 1, 63) == 2**63 - 1
assert get_bit(2**63, 63) == 1 and get_bit(2**63, 62) == 0
assert all(toggle_bit(toggle_bit(x, i), i) == x for x in (0, 5, 2**40 + 3) for i in range(64)), "toggling twice gives back x"
assert all(get_bit(set_bit(x, i), i) == 1 and get_bit(clear_bit(x, i), i) == 0 for x in (0, 2**64 - 1, 0xF0F0) for i in range(64))''',
    hints=[
        r'''`1 << i` is a number with a single 1, at position `i`. It is the **mask** for bit `i`.''',
        r'''OR with the mask makes the bit 1, XOR with it flips the bit, and AND with `~mask` (all 1s except bit `i`) makes it 0. The other bits are untouched in all three.''',
        r'''For `get_bit`, `x & (1 << i)` is either 0 or `2**i`, not 0 or 1. Shift the bit down to position 0 first, then keep only it: `(x >> i) & 1`.''',
    ],
    solution=r'''def get_bit(x, i):
    return (x >> i) & 1          # move bit i to the end, keep only it


def set_bit(x, i):
    return x | (1 << i)          # OR with 1 makes it 1


def clear_bit(x, i):
    return x & ~(1 << i)         # AND with 0 makes it 0


def toggle_bit(x, i):
    return x ^ (1 << i)          # XOR with 1 flips it''',
    explanation=r'''**The idea.** Build the mask `1 << i`, then pick the operator whose rule does the job on one column and leaves the others alone:

- `x | mask`: OR with 1 is 1, OR with 0 changes nothing.
- `x & ~mask`: `~mask` has a 0 only at bit `i`; AND with 0 is 0, AND with 1 changes nothing.
- `x ^ mask`: XOR with 1 flips, XOR with 0 changes nothing.
- `(x >> i) & 1`: slide bit `i` down to position 0, then keep only that bit.

**Complexity.** O(1) each.

**Where you will use them.** Permission and feature flags (`mode | WRITE`, `mode & ~WRITE`), bit masks as sets (the next lecture's subsets), and almost every bit trick, which is one of these four applied in a loop.

**Mistakes to avoid.** Returning `x & (1 << i)` from `get_bit` (8 instead of 1). Using `^` to set or clear (it flips a bit that was already right). `x & (1 << i)` to clear (that keeps only bit `i` and clears everything else). Writing `~1 << i` (which shifts `~1`) instead of `~(1 << i)`.'''
),
]
