# SDE Program, track 04, lecture 39 (Bit Manipulation 2). The problem map sets six coding problems for this lecture's day (Day 40): Single Number III, Smallest XOR and Reverse Bits are on the site already
# (they were taught in lecture 6). Three are built here from the map's one-line descriptions: Count Total Set Bits (the 1 bits of 1 to A, by the cycle of each bit position, modulo 10^9 + 7), Strange Equality
# (the nearest numbers below and above A that share no bit with A, so that A + X is A ^ X) and Divide Integers (the quotient of two 32-bit signed integers by shifts and subtractions).
# Every answer is checked against a slow version that tries everything on small inputs; the big inputs have answers that are worked out another way.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-04-09-bit-manipulation-2.py
LECTURE = 'sde-program/04-advanced-dsa-1/09-bit-manipulation-2/README.md'

PROBLEMS = [
P(
    slug='count-total-set-bits', title='Count Total Set Bits', topic='math-and-bits', difficulty='intermediate', module=LECTURE,
    description='Count the 1 bits in the binary forms of all the numbers from 1 to A, modulo 10^9 + 7: bit b of the numbers repeats a cycle of 2^b zeros and 2^b ones, so each column is counted in O(1).',
    related=[
        {'slug': 'number-of-1-bits', 'why': 'The count of the 1 bits of one number, which the slow way adds up.'},
        {'slug': 'different-bits-sum-pairwise', 'why': 'Another total counted one bit position at a time.'},
        {'slug': 'xor-of-all-subarrays', 'why': 'Another answer found by looking at each bit position.'},
    ],
    statement=r'''Write `count_total_set_bits(a)`. Return the total number of **1 bits** in the binary forms of all the numbers from `1` to `a`, **modulo `10**9 + 7`**.

- `1 <= a <= 10**9`.
- Counting the bits of each number visits a billion numbers for the largest input, and the total is about 1.5 × 10¹⁰.
- Look at the **columns** of the binary numbers: bit `b` of `0, 1, 2, ...` is `2**b` zeros, then `2**b` ones, over and over.

**Examples**

```python
count_total_set_bits(1)     # 1
count_total_set_bits(6)     # 9     (1, 1, 2, 1, 2, 2)
count_total_set_bits(13)    # 25
count_total_set_bits(100)   # 319
```''',
    starter=r'''def count_total_set_bits(a):
    """The 1 bits of all the numbers from 1 to a, modulo 10**9 + 7."""
    ...''',
    tests=r'''P = 10**9 + 7
assert count_total_set_bits(1) == 1
assert count_total_set_bits(6) == 9
assert count_total_set_bits(13) == 25
assert count_total_set_bits(100) == 319
assert count_total_set_bits(2) == 2
assert count_total_set_bits(3) == 4
assert count_total_set_bits(7) == 12
assert count_total_set_bits(8) == 13
assert count_total_set_bits(10**9) == 846928043, "14846928141 modulo 10**9 + 7"
assert count_total_set_bits(2**30 - 1) == 30 * 2**29 % P, "every one of the 30 columns is half ones"
assert count_total_set_bits(2**29) == (29 * 2**28 + 1) % P

total = 0
for a in range(1, 700):
    total += bin(a).count("1")
    assert count_total_set_bits(a) == total % P, f"A = {a}"

for k in range(1, 30):
    assert count_total_set_bits(2**k - 1) == k * 2**(k - 1) % P, f"2**{k} - 1"
    assert count_total_set_bits(2**k) == (k * 2**(k - 1) + 1) % P, f"2**{k}"

seed = 5
for _ in range(60):
    seed = (seed * 75 + 74) % 65537
    a = 1 + seed * 15213 % 100000
    assert count_total_set_bits(a) == sum(bin(x).count("1") for x in range(1, a + 1)) % P, f"A = {a}"''',
    solution=r'''def count_total_set_bits(a):
    total = 0
    for b in range(31):
        period = 2 << b
        cycles, rest = divmod(a + 1, period)
        total += cycles * (period >> 1) + max(0, rest - (period >> 1))
    return total % (10**9 + 7)''',
    explanation=r'''**The idea.** Write the numbers `0, 1, 2, ...` in binary and read the **columns**. Bit 0 goes `0 1 0 1 ...`, bit 1 goes `0 0 1 1 0 0 1 1 ...`, bit 2 goes `0 0 0 0 1 1 1 1 ...`. Each column is a **cycle** that repeats: bit `b` is 0 for `2**b` numbers, then 1 for `2**b` numbers, with the period `2**(b + 1)`.

**Count a column.** Among the numbers `0` to `a` (there are `a + 1` of them), a column has `(a + 1) // period` full cycles, each holding `2**b` ones. The last, **partial** cycle has `(a + 1) % period` numbers, and only the ones after the first `2**b` zeros count: `max(0, that - 2**b)`. Zero has no 1 bits, so starting at 0 or at 1 gives the same total. The answer is the sum of the columns, 31 of them for `a` up to 10⁹.

**Checking it.** The tests compare with adding the bit counts of the numbers for every `a` up to 699 and for 60 random values up to 100,000, and use the closed forms for `2**k - 1` (which gives `k * 2**(k - 1)`: half of the `k` columns) and for `2**k` (one more), and the value for `a = 10**9`.

**Complexity.** O(31) time and O(1) memory. Mistakes to avoid: counting `a` numbers instead of `a + 1`, adding the whole partial cycle instead of what is past the zeros, and a 32-bit total (the sum reaches 1.5 × 10¹⁰).''',
    hints=[
        r'''Count the 1 bits of 1 to 6 by hand. Then write the numbers 0 to 15 in binary and read the columns instead of the rows: what does the column of bit 2 look like?''',
        r'''Bit `b` is `2**b` zeros and then `2**b` ones, repeating. How many ones are there in one full cycle, and how many full cycles fit in `a + 1` numbers?''',
        r'''For each `b` add `cycles * 2**b + max(0, rest - 2**b)`, where `period = 2**(b + 1)` and `cycles, rest = divmod(a + 1, period)`. Sum the 31 columns and take the remainder.''',
    ],
),
P(
    slug='strange-equality', title='Strange Equality', topic='math-and-bits', difficulty='intermediate', module=LECTURE,
    description='Given A, find X, the largest number below A with A + X == A ^ X, and Y, the smallest number above A with A + Y == A ^ Y, and return X ^ Y: the sum equals the XOR exactly when the two numbers share no bit.',
    related=[
        {'slug': 'smallest-xor', 'why': 'Another problem that chooses a number by its bits from the top.'},
        {'slug': 'add-binary-strings', 'why': 'The carries that the sum has and the XOR forgets.'},
        {'slug': 'count-total-set-bits', 'why': 'Another answer that comes from the length of a number in bits.'},
    ],
    statement=r'''Write `strange_equality(a)`. For a positive whole number `a`, let

- `X` be the **largest** number **below** `a` (and at least 0) such that `a + X == a ^ X`, and
- `Y` be the **smallest** number **above** `a` such that `a + Y == a ^ Y`.

Return `X ^ Y`.

- `1 <= a <= 10**9`.
- Searching away from `a` can take about 7 × 10⁷ steps. A sum and an XOR differ by the **carries**, and a carry is made where both numbers have a 1.

**Examples**

```python
strange_equality(5)     # 10    (X = 2, Y = 8)
strange_equality(1)     # 2     (X = 0, Y = 2)
strange_equality(12)    # 19    (X = 3, Y = 16)
strange_equality(10)    # 21    (X = 5, Y = 16)
```''',
    starter=r'''def strange_equality(a):
    """X ^ Y, for X below a and Y above a with no bit in common with a."""
    ...''',
    tests=r'''assert strange_equality(5) == 10
assert strange_equality(1) == 2
assert strange_equality(12) == 19
assert strange_equality(10) == 21
assert strange_equality(8) == 23, "X = 7, Y = 16"
assert strange_equality(100) == 155, "X = 27, Y = 128"
assert strange_equality(1023) == 1024, "all ones: X = 0, Y = 1024"
assert strange_equality(1024) == 3071, "X = 1023, Y = 2048"
assert strange_equality(2) == 5, "X = 1, Y = 4"
assert strange_equality(3) == 4, "X = 0, Y = 4"
assert strange_equality(10**9) == 1147483647, "X = 73741823, Y = 2**30"
assert strange_equality(2**29) == 2**30 + 2**29 - 1
assert strange_equality(2**30 - 1) == 2**30

def search(a):
    x = a - 1
    while a + x != a ^ x:
        x -= 1
    y = a + 1
    while a + y != a ^ y:
        y += 1
    return x ^ y

for a in range(1, 1500):
    assert strange_equality(a) == search(a), f"A = {a}"

for a in (7, 63, 64, 100000, 99999, 123456):
    assert strange_equality(a) == search(a), f"A = {a}"''',
    solution=r'''def strange_equality(a):
    length = a.bit_length()
    x = (1 << length) - 1 ^ a
    y = 1 << length
    return x ^ y''',
    explanation=r'''**The idea.** `a ^ x` is `a + x` with every **carry** forgotten, and a carry is made in a bit position where **both** numbers have a 1. So `a + x == a ^ x` exactly when there is no carry: when `a` and `x` have **no 1 bit in common**, `a & x == 0`.

**X below A.** Let `L` be the number of bits of `a`: its top 1 bit is bit `L - 1`. A number `x` with no bit in common can have a 1 only where `a` has a 0. The largest `x` below `a` takes **all** of those positions: `x = (2**L - 1) ^ a` (the zeros of `a` under its top bit, turned into ones). It is below `a` because it has a 0 where `a` has its top 1.

**Y above A.** A number above `a` with the same `L` bits would have the top bit of `a`, a common bit. So `y` has more bits, and the smallest such number is `2**L`, a single 1 above everything in `a`. Then `x ^ y` is `x + 2**L`.

**Checking it.** The tests compare with searching away from `a` (the slow way) for every `a` below 1,500 and six larger values, and use the known answers for `a = 5`, 12, 100, all ones (`1023`, where `X = 0`), powers of two and `10**9`.

**Complexity.** O(1). Mistakes to avoid: using `~a` (it flips the bits above the top one too), taking `y = a + 1` or the next number with a 0, and forgetting the all-ones `a`, where `x = 0`.''',
    hints=[
        r'''Find the numbers X below 16 with `5 + X == 5 ^ X` by trying them. What do they have in common with each other's bits?''',
        r'''`a ^ x` is `a + x` without the carries. When is there no carry at all? Think of the bit positions where both numbers have a 1.''',
        r'''No common bit: `a & x == 0`. With `L = a.bit_length()`: the largest `X` below `a` is `(2**L - 1) ^ a`, and the smallest `Y` above `a` is `2**L`. Return `X ^ Y`.''',
    ],
),
P(
    slug='divide-integers', title='Divide Integers', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Divide two 32-bit signed integers without multiplication, division or the remainder operator, with shifts: try b << k from the highest k down and take it away when it fits.',
    related=[
        {'slug': 'reverse-bits', 'why': 'Another problem about the 32 bits of an integer.'},
        {'slug': 'implement-power-function', 'why': 'Another algorithm that halves a number of steps with shifts.'},
        {'slug': 'integer-square-root', 'why': 'Another search for a number by its bits.'},
    ],
    statement=r'''Write `divide(dividend, divisor)`. Return the quotient of `dividend` divided by `divisor`, as a whole number with the fraction **dropped toward zero** (so `-7 / 2` is `-3`, and `7 / -2` is `-3`).

- Both are 32-bit signed integers (from `-2**31` to `2**31 - 1`), and `divisor` is not 0.
- If the quotient does not fit in 32 bits (it can only be `2**31`, for `-2**31 / -1`), return `2**31 - 1`.
- Write it **without** using multiplication, division or the remainder operator (the tests only check the answers, not the operators). Taking the divisor away one time at a time costs the quotient, up to two billion steps.

**Examples**

```python
divide(53, 5)         # 10
divide(-7, 2)         # -3
divide(10, -3)        # -3
divide(-2**31, -1)    # 2147483647   (2**31 does not fit)
```''',
    starter=r'''def divide(dividend, divisor):
    """The quotient, dropped toward zero, clamped to 2**31 - 1."""
    ...''',
    tests=r'''assert divide(53, 5) == 10
assert divide(-7, 2) == -3
assert divide(10, -3) == -3
assert divide(-2**31, -1) == 2147483647
assert divide(7, 2) == 3
assert divide(-9, -3) == 3
assert divide(1, 5) == 0
assert divide(0, 5) == 0
assert divide(-1, 5) == 0, "a fraction below 1 drops to 0"
assert divide(7, 7) == 1
assert divide(100, 1) == 100
assert divide(2**31 - 1, 1) == 2**31 - 1
assert divide(2**31 - 1, -1) == -(2**31 - 1)
assert divide(-2**31, 1) == -2**31
assert divide(-2**31, 2) == -2**30
assert divide(-2**31, -2) == 2**30
assert divide(-2**31, 3) == -715827882
assert divide(2**31 - 1, 2) == 2**30 - 1
assert divide(123456789, 1000) == 123456
assert divide(-2**31, 2**31 - 1) == -1
assert divide(2**31 - 1, -2**31) == 0

def reference(a, b):
    q = abs(a) // abs(b)
    return -q if (a < 0) != (b < 0) else min(q, 2**31 - 1)

for a in range(-80, 81):
    for b in range(-15, 16):
        if b:
            assert divide(a, b) == reference(a, b), f"{a} / {b}"

seed = 9
for _ in range(3000):
    seed = (seed * 75 + 74) % 65537
    a = seed * 32771 % 2**32 - 2**31
    seed = (seed * 75 + 74) % 65537
    b = (seed * 40009 % 2**32 - 2**31) // (1 + seed % 40000) or 1
    assert divide(a, b) == reference(a, b), f"{a} / {b}"''',
    solution=r'''def divide(dividend, divisor):
    negative = (dividend < 0) != (divisor < 0)
    a, b = abs(dividend), abs(divisor)
    quotient = 0
    for k in range(31, -1, -1):
        if a >= b << k:
            a -= b << k
            quotient |= 1 << k
    if negative:
        return -quotient
    return min(quotient, 2**31 - 1)''',
    explanation=r'''**The idea.** The quotient is a sum of pieces `b * 2**k`. Taking `b` away again and again needs as many steps as the quotient (two billion for `2**31 - 1` divided by 1; Wikipedia calls repeated subtraction the simplest division method and says its steps grow with the quotient). Binary **long division** instead goes over the pieces **once**, from the biggest to the smallest: for `k` from 31 down to 0, if `b << k` still fits in what is left, take it away and set bit `k` of the answer. What is left is always less than the piece just tried, so each bit of the answer is decided exactly once, in 32 steps.

**Why from the top.** The pieces must be tried from the biggest to the smallest: from the smallest, `53 / 5` would take 5, 10 and 20 first, leave 18, and then 40 would not fit: the answer would be 7 instead of 10.

**Signs and sizes.** Work with the absolute values and put the sign on at the end: negative when the signs differ, and the fraction is dropped toward zero (Python's `//` rounds down, so `-7 // 2` is `-4`). `abs(-2**31)` is `2**31`, which needs 33 bits, and `b << 31` can reach `2**62`, so the program needs a type wider than 32 bits (Python's integers are). The only quotient that does not fit is `2**31`, for `-2**31 / -1`, which returns `2**31 - 1`.

**Checking it.** The tests compare with a reference that uses `//` on the absolute values for every pair of a from −80 to 80 and b from −15 to 15, and for 3,000 random 32-bit dividends with random divisors of many sizes, and check the boundary cases: `-2**31` divided by 1, −1, 2, −2 and 3, and `2**31 - 1` by 1 and −1.

**Complexity.** O(32) time and O(1) memory. Mistakes to avoid: trying the pieces from the smallest, rounding down instead of toward zero, taking the absolute value in a 32-bit type, and forgetting the one overflowing quotient.''',
    hints=[
        r'''Divide 53 by 5 by taking 5 away again and again, and count. How many steps would 2**31 - 1 divided by 1 take?''',
        r'''The answer is a sum of pieces `b * 2**k`. Could you try the pieces from the biggest to the smallest, taking each away when it fits? What happens if you go from the smallest instead?''',
        r'''Work with `abs` of both and the sign at the end. For `k` from 31 down to 0: if `a >= b << k`, then `a -= b << k` and `quotient |= 1 << k`. Negate if the signs differ, and clamp to `2**31 - 1`.''',
    ],
),
]
