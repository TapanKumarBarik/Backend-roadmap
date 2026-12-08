# SDE Program, track 02, lecture 03 (Bit Manipulation 2): the problems its day sets, and two more for the rest of the lecture.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-02-03-bit-manipulation-2.py
LECTURE = 'sde-program/02-problem-solving-foundations-1/03-bit-manipulation-2/README.md'

PROBLEMS = [
P(
    slug='power-of-two', title='Power of Two', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Decide whether an integer is a power of two in one line, with n & (n - 1), without forgetting 0.',
    related=[
        {'slug': 'number-of-1-bits', 'why': 'A power of two is exactly the numbers with one 1 bit.'},
        {'slug': 'bit-toolkit', 'why': 'The single-bit masks that every power of two is.'},
        {'slug': 'fast-power', 'why': 'Powers the other way round: raising to a big power by walking the bits of the exponent.'},
    ],
    statement=r'''Write `is_power_of_two(n)`. Return `True` if `n` is a power of two (1, 2, 4, 8, 16, ...) and `False` otherwise.

- `n` can be any integer: zero, negative, or as large as `2**100`.
- Return a real `True` or `False`.

**Examples**

```python
is_power_of_two(16)    # True
is_power_of_two(1)     # True     (2**0)
is_power_of_two(6)     # False
is_power_of_two(0)     # False
is_power_of_two(-8)    # False
```

A loop that keeps dividing by 2 works. Do it in one line instead, with `&`.''',
    starter=r'''def is_power_of_two(n):
    """True if n is 1, 2, 4, 8, ..., else False."""
    ...''',
    tests=r'''assert is_power_of_two(16) is True
assert is_power_of_two(1) is True
assert is_power_of_two(6) is False
assert is_power_of_two(0) is False, "0 has no 1 bits at all: it is not a power of two"
assert is_power_of_two(-8) is False, "negative numbers are not powers of two"
assert is_power_of_two(2) is True
assert is_power_of_two(3) is False
assert is_power_of_two(2**31) is True
assert is_power_of_two(2**100) is True
assert is_power_of_two(2**100 + 1) is False
assert is_power_of_two(-(2**40)) is False
assert sum(is_power_of_two(n) for n in range(-1024, 1025)) == 11, "exactly 11 powers of two from -1024 to 1024: 1, 2, 4, ..., 1024"
assert all(is_power_of_two(2**k) for k in range(200))''',
    hints=[
        r'''In binary, a power of two has exactly one 1 bit: `1`, `10`, `100`, `1000`, ...''',
        r'''`n & (n - 1)` clears the lowest 1 bit of `n`. If that leaves 0, `n` had at most one 1 bit.''',
        r'''"At most one" includes 0, which has none. Add `n > 0`, which also rules out negative numbers: `n > 0 and (n & (n - 1)) == 0`.''',
    ],
    solution=r'''def is_power_of_two(n):
    return n > 0 and (n & (n - 1)) == 0   # exactly one 1 bit''',
    explanation=r'''**The idea.** A power of two has exactly one 1 bit. `n - 1` flips that bit and every bit below it, so `n & (n - 1)` is 0 exactly when `n` had at most one 1 bit. `n > 0` removes the "none" case (0) and all negative numbers.

**Complexity.** O(1) for numbers that fit a machine word; Python's big integers make it O(number of digits), still one line.

**Other ways.** Divide by 2 while even and check you reach 1 (O(log n)). Count the 1 bits and compare with 1. `n & -n == n` for positive `n` (the lowest 1 bit is the only one).

**Mistakes to avoid.** Forgetting `n > 0`, so 0 passes. In JavaScript, C or Java, writing `n & (n - 1) == 0` without brackets: there `==` binds tighter than `&`. Testing "even" (`n % 2 == 0`) instead: 6 is even and not a power of two.'''
),
P(
    slug='smallest-xor', title='Smallest XOR', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Build the X with exactly b set bits that makes a XOR X as small as possible, greedily from the highest bit.',
    related=[
        {'slug': 'bit-toolkit', 'why': 'Setting and reading single bits, the moves this greedy is made of.'},
        {'slug': 'number-of-1-bits', 'why': 'Counting the 1 bits that X must have exactly b of.'},
        {'slug': 'power-of-two', 'why': 'Another short bit problem from the same lecture.'},
    ],
    statement=r'''Write `smallest_xor(a, b)`. Return the number `X` that has **exactly `b` bits set to 1** and makes `a ^ X` as **small** as possible. Exactly one `X` does.

- `0 <= a < 2**30` and `0 <= b <= 30`.

**Examples**

```python
smallest_xor(15, 2)    # 12   (a ^ X = 3)
smallest_xor(13, 1)    # 8    (a ^ X = 5)
smallest_xor(4, 3)     # 7    (a ^ X = 3)
smallest_xor(0, 3)     # 7    (a ^ X = 7)
```

In the first, `a` = `1111` and `X` = `1100` cancels its two highest 1s. In the third, `a` = `0100` has only one 1 bit, so `X` = `0111` covers it and has to place two more 1s somewhere.''',
    starter=r'''def smallest_xor(a, b):
    """The X with exactly b one-bits that makes a ^ X smallest."""
    ...''',
    tests=r'''assert smallest_xor(15, 2) == 12
assert smallest_xor(13, 1) == 8, "cancel the highest 1 of a first"
assert smallest_xor(4, 3) == 7, "extra 1s go in the lowest free positions"
assert smallest_xor(0, 3) == 7
assert smallest_xor(10, 3) == 11
assert smallest_xor(22, 4) == 23
assert smallest_xor(5, 0) == 0
assert smallest_xor(0, 0) == 0
assert smallest_xor(2**30 - 1, 30) == 2**30 - 1
assert smallest_xor(2**29, 30) == 2**30 - 1
def _brute(a, b):
    best = None
    for x in range(1 << 7):
        if bin(x).count("1") == b and (best is None or a ^ x < a ^ best):
            best = x
    return best
assert all(smallest_xor(a, b) == _brute(a, b) for a in range(32) for b in range(6)), "wrong for some small a and b (checked against trying every X)"
assert all(bin(smallest_xor((k * 2654435761) % 2**30, k % 31)).count("1") == k % 31 for k in range(3000)), "X must have exactly b 1 bits"''',
    hints=[
        r'''A bit is worth more than all the bits below it together (8 > 4 + 2 + 1). So to make `a ^ X` small, get the **highest** bits right first.''',
        r'''Where `a` has a 1 and `X` also has a 1, `a ^ X` has a 0. Spend `X`'s 1s on `a`'s 1s, going from the highest bit down, until you run out.''',
        r'''If `b` is larger than the number of 1s in `a`, the extra 1s must make new 1s in `a ^ X`. Put them where they cost least: the lowest positions where `X` still has a 0, going up from bit 0.''',
    ],
    solution=r'''def smallest_xor(a, b):
    x = 0
    for bit in range(31, -1, -1):          # cancel a's highest 1s first
        if b and (a >> bit) & 1:
            x |= 1 << bit
            b -= 1
    for bit in range(32):                  # 1s left: the lowest free bits
        if b and ((x >> bit) & 1) == 0:
            x |= 1 << bit
            b -= 1
    return x''',
    explanation=r'''**The idea.** Greedy from the top. Bit k is worth 2ᵏ, more than bits 0 to k - 1 together (2ᵏ - 1), so any choice that clears a higher 1 of `a ^ X` beats every saving below it. That gives two passes:

1. From bit 31 down, wherever `a` has a 1, give `X` a 1 too (it becomes a 0 in `a ^ X`), until `X` has `b` ones.
2. If ones are left, `a ^ X` must gain new 1s; place them in the lowest positions where `X` is still 0.

**Complexity.** Two passes over 32 bits: O(1).

**Why it is unique.** The smallest `a ^ X` is one number `m`, and then `X = a ^ m`.

**Mistakes to avoid.** Covering `a`'s **lowest** 1s first (13 and 1 would give `X` = 1 and `a ^ X` = 12, not 5). Filling the extra 1s from the top. Returning `a ^ X` instead of `X`.'''
),
P(
    slug='reverse-bits', title='Reverse Bits', topic='math-and-bits', difficulty='intermediate', module=LECTURE,
    description='Reverse the 32 bits of an unsigned integer, keeping the leading zeros that become trailing ones.',
    related=[
        {'slug': 'number-of-1-bits', 'why': 'The same loop over the bits of a 32-bit number, counting instead of moving them.'},
        {'slug': 'bit-toolkit', 'why': 'Reading the last bit and building a number bit by bit.'},
        {'slug': 'convert-to-base', 'why': 'Writing a number digit by digit, the decimal cousin of this loop.'},
    ],
    statement=r'''Write `reverse_bits(n)`. `n` is a 32-bit unsigned integer (`0 <= n < 2**32`). Write it as exactly 32 bits, leading zeros included, reverse their order, and return the number those bits make.

**Examples**

```python
reverse_bits(1)            # 2147483648
reverse_bits(6)            # 1610612736
reverse_bits(43261596)     # 964176192
reverse_bits(4294967293)   # 3221225471
```

`1` is thirty-one 0s and a 1; reversed, the 1 comes first, which is `2**31`. In the third example, `00000010100101000001111010011100` becomes `00111001011110000010100101000000`.

`int(format(n, "032b")[::-1], 2)` does it with strings. Do it with `&`, `|`, `<<` and `>>`, as you would in a language where the string route is slow or not allowed.''',
    starter=r'''def reverse_bits(n):
    """n's 32 bits in reverse order, as a number."""
    ...''',
    tests=r'''assert reverse_bits(1) == 2147483648
assert reverse_bits(6) == 1610612736
assert reverse_bits(43261596) == 964176192
assert reverse_bits(4294967293) == 3221225471
assert reverse_bits(0) == 0
assert reverse_bits(2**32 - 1) == 2**32 - 1
assert reverse_bits(2**31) == 1
assert reverse_bits(0b1011) == 3489660928, "leading zeros become trailing zeros: always reverse all 32 bits"
values = [(k * 2654435761) % 2**32 for k in range(5000)]
assert [reverse_bits(v) for v in values] == [int(format(v, "032b")[::-1], 2) for v in values], "wrong for some 32-bit values"
assert all(reverse_bits(reverse_bits(v)) == v for v in values[:500]), "reversing twice gives back n"''',
    hints=[
        r'''`n & 1` is the last bit of `n`. It should become the **first** (highest) bit of the answer.''',
        r'''Build the answer by pushing bits onto its right end: `result = (result << 1) | (n & 1)`, then `n >>= 1`. The first bit you push ends up furthest left.''',
        r'''Run exactly 32 rounds, not "until `n` is 0". The zeros at the top of `n` still have to be pushed, or the answer comes out shifted right.''',
    ],
    solution=r'''def reverse_bits(n):
    result = 0
    for _ in range(32):
        result = (result << 1) | (n & 1)   # make room, add n's last bit
        n >>= 1
    return result''',
    explanation=r'''**The idea.** Take bits off the right of `n` and push them onto the right of `result`, like moving a stack of plates to a new stack: the first plate moved ends up at the bottom. After 32 rounds, `n`'s bit 0 is `result`'s bit 31 and so on.

**Complexity.** 32 rounds: O(1).

**If it is called millions of times**, precompute the reversal of all 256 bytes once; then a 32-bit reversal is four table lookups, with the bytes put back in the opposite order. There is also a branch-free version that swaps halves, then quarters, and so on, with masks (five steps).

**In JavaScript** the result can have bit 31 set, which reads as negative: end with `result >>> 0`, and shift `n` with `>>>`.

**Mistakes to avoid.** Looping `while n` (leading zeros are lost). 31 rounds instead of 32. Building with `result | (n & 1) << 1`, which puts the bit in the wrong place.'''
),
P(
    slug='single-number-ii', title='Single Number II', topic='math-and-bits', difficulty='intermediate', module=LECTURE,
    description='Every value appears three times except one: rebuild it by counting each bit position mod 3, negatives included.',
    related=[
        {'slug': 'single-number', 'why': 'The version with pairs, where XOR alone cancels them.'},
        {'slug': 'single-number-iii', 'why': 'Pairs again, but two values without a partner.'},
        {'slug': 'number-of-1-bits', 'why': 'Reading the bits of a number one position at a time.'},
    ],
    statement=r'''Write `single_number_ii(nums)`. Every value in `nums` appears **exactly three times**, except one value that appears **once**. Return that value.

- Values are 32-bit signed integers: from `-2**31` to `2**31 - 1`. The single value can be negative.
- `nums` can hold 30,000 values.

**Examples**

```python
single_number_ii([5, 3, 5, 5])               # 3
single_number_ii([2, 2, 3, 2])               # 3
single_number_ii([-2, 7, 7, -2, 7, -2, -9])  # -9
```

A dictionary of counts solves it with O(n) extra memory. The classic interview version asks for O(1) extra memory: XOR does not work here (three copies do not cancel), so look at one bit position at a time.''',
    starter=r'''def single_number_ii(nums):
    """The value that appears once; the others appear three times."""
    ...''',
    tests=r'''assert single_number_ii([5, 3, 5, 5]) == 3
assert single_number_ii([2, 2, 3, 2]) == 3
assert single_number_ii([-2, 7, 7, -2, 7, -2, -9]) == -9, "the single value can be negative"
assert single_number_ii([7]) == 7
assert single_number_ii([0, 1, 0, 1, 0, 1, 99]) == 99
assert single_number_ii([-1, -1, -1, -2]) == -2
assert single_number_ii([2**31 - 1] * 3 + [-2**31]) == -2**31, "the smallest 32-bit value"
assert single_number_ii([-2**31] * 3 + [2**31 - 1]) == 2**31 - 1, "the largest 32-bit value"
many = sorted([(k * 2654435761) % 2**32 - 2**31 for k in range(1, 10_000)] * 3 + [-123456789])
assert single_number_ii(many) == -123456789, "wrong for 30,000 values"''',
    hints=[
        r'''Pick one bit position and count how many values have a 1 there. Each value that appears three times adds 0 or 3 to that count.''',
        r'''So the count **mod 3** is exactly the single value's bit at that position. Do it for all 32 positions and set those bits in the answer: `result |= 1 << bit`.''',
        r'''Python's integers have no fixed width, so the 32 bits you rebuilt read as a positive number. If bit 31 is set the value is negative: subtract `2**32`. (`(x >> bit) & 1` already gives the right bits for negative `x`.)''',
    ],
    solution=r'''def single_number_ii(nums):
    result = 0
    for bit in range(32):
        count = sum((x >> bit) & 1 for x in nums)
        if count % 3:                        # the single value has this bit
            result |= 1 << bit
    if result >= 2**31:                      # bit 31 is the sign bit
        result -= 2**32
    return result''',
    explanation=r'''**The idea.** Bit positions are independent. At each of the 32 positions, the values that appear three times contribute a multiple of 3 to the count of 1s, so `count % 3` is the single value's bit. Rebuild the value bit by bit.

**Negative numbers.** In two's complement, bit 31 has weight `-2**31`. Python's `(x >> bit) & 1` gives the two's complement bits of a negative `x`, but the rebuilt `result` has no sign, so a set bit 31 must be converted: subtract `2**32`. (In JavaScript, `|` works on 32-bit signed numbers, so the result is already negative.)

**Complexity.** 32 passes: O(32 · n) = O(n) time, O(1) extra space.

**The two-mask version.** Track `ones` and `twos`, the bits seen once and twice (mod 3): `ones = (ones ^ x) & ~twos` then `twos = (twos ^ x) & ~ones` for each `x`, and return `ones`. One pass, but derive it from the counting idea before trusting it.

**Mistakes to avoid.** XOR of everything (three copies leave one behind). Forgetting the sign conversion. Looping over 31 bits. Using `count % 3 == 2`.'''
),
P(
    slug='single-number-iii', title='Single Number III', topic='math-and-bits', difficulty='intermediate', module=LECTURE,
    description='Two values appear once and every other value twice: XOR everything, split by a differing bit, and find both.',
    related=[
        {'slug': 'single-number', 'why': 'The one-unknown version this reduces to after the split.'},
        {'slug': 'single-number-ii', 'why': 'Triples instead of pairs, solved by counting each bit position.'},
        {'slug': 'missing-number', 'why': 'Another value found by XOR cancelling everything else.'},
    ],
    statement=r'''Write `single_number_iii(nums)`. Exactly **two** values in `nums` appear **once**; every other value appears **exactly twice**. Return the two single values as a list, **smaller first**.

- Values are integers from `-2**31` to `2**31 - 1`, negatives included.
- `nums` can hold 200,000 values.

**Examples**

```python
single_number_iii([1, 2, 1, 3, 2, 5])   # [3, 5]
single_number_iii([4, -1, 4, 7])        # [-1, 7]
single_number_iii([0, 1])               # [0, 1]
```

A set or dictionary solves it with O(n) extra memory. Aim for O(n) time and O(1) extra memory: two passes and a few variables.''',
    starter=r'''def single_number_iii(nums):
    """The two values that appear once, smaller first."""
    ...''',
    tests=r'''assert single_number_iii([1, 2, 1, 3, 2, 5]) == [3, 5]
assert single_number_iii([4, -1, 4, 7]) == [-1, 7]
assert single_number_iii([0, 1]) == [0, 1], "smaller first"
assert single_number_iii([1, 0]) == [0, 1]
assert single_number_iii([-5, -3]) == [-5, -3]
assert single_number_iii([2**31 - 1, 5, -2**31, 5]) == [-2**31, 2**31 - 1]
assert single_number_iii([8, 9, 8, 6, 9, 2]) == [2, 6], "the two singles may share their lowest bits"
pairs = [(k * 2654435761) % 2**31 for k in range(1, 100_000)]
assert single_number_iii(pairs + [-7, -2**31 + 5] + pairs[::-1]) == [-2**31 + 5, -7], "wrong for 200,000 values"''',
    hints=[
        r'''XOR everything. The pairs cancel, and you are left with `a ^ b`: not the answer, but not useless either.''',
        r'''`a` and `b` are different, so `a ^ b` has at least one 1 bit, and at that position one of them has a 1 and the other a 0. `x & -x` gives the lowest 1 bit of `x`.''',
        r'''Split all the values by that bit. `a` and `b` go to different sides, and both copies of every pair go to the same side. XOR one side to get `a`; then `b = (a ^ b) ^ a`. Return them sorted.''',
    ],
    solution=r'''def single_number_iii(nums):
    both = 0
    for x in nums:
        both ^= x                  # the pairs cancel: both is a ^ b
    low = both & -both             # one bit where a and b differ
    a = 0
    for x in nums:
        if x & low:                # only the values with that bit set
            a ^= x
    return sorted([a, both ^ a])''',
    explanation=r'''**The idea.** One unknown is the plain XOR trick; two unknowns need a split.

1. XOR of everything is `a ^ b`, because the pairs cancel.
2. `a != b`, so `a ^ b` has a 1 bit; there `a` and `b` differ. `both & -both` isolates the lowest such bit.
3. Values with that bit set form one group, the rest the other. `a` and `b` are in different groups, and equal values (pairs) are always in the same group.
4. XOR of one group is one single value; the other is `both ^ a`.

**Negative values.** `both & -both` works whatever the sign: in two's complement it keeps exactly the lowest 1 bit.

**Complexity.** Two passes: O(n) time, O(1) extra space (the sorted list of two is constant).

**Mistakes to avoid.** Assuming they differ in bit 0 (`both & 1` can be 0). Returning them unsorted. Using OR instead of XOR to combine.'''
),
]
