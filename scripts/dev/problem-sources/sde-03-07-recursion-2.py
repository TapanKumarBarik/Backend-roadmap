# SDE Program, track 03, lecture 23 (Recursion 2). The problem map sets five coding problems for this lecture's day (Day 24): Sum of Digits is already on the site (from
# lecture 22), and the other four are our own versions: whether repeated digit sums end in 1, a power modulo d by halving the exponent, the kth symbol of the grammar
# 0 -> 01, 1 -> 10, and the reflected Gray code. Each statement asks for a recursion; a judge cannot tell a recursion from a loop, so the tests check the answers, and the
# sizes are chosen so that the slow way (n steps for a power, building a row of 2^499 symbols) cannot finish.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-03-07-recursion-2.py
LECTURE = 'sde-program/03-problem-solving-foundations-2/07-recursion-2/README.md'

PROBLEMS = [
P(
    slug='is-magic', title='Is magic?', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Add the digits of a number again and again until one digit is left, and say whether that digit is 1: a recursion on the digit sum.',
    related=[
        {'slug': 'sum-of-digits', 'why': 'The digit sum that this problem repeats until one digit is left.'},
        {'slug': 'a-b-and-modulo', 'why': 'Remainders: a number and its digit sum leave the same remainder when divided by 9.'},
        {'slug': 'mod-string', 'why': 'Working through the digits of a big number one at a time.'},
    ],
    statement=r'''A number is **magic** if adding its digits, then adding the digits of the result, and so on until one digit is left, ends in 1.

Write `is_magic(n)` that returns `True` if `n` is magic and `False` if it is not. Write it as a **recursion**: a base case for a number of one digit, and a recursive case that calls `is_magic` on the sum of the digits.

- `1 <= n <= 10**18`.
- Return a `bool`.

**Examples**

```python
is_magic(83557)  # True: 28, then 10, then 1
is_magic(99)     # False: 18, then 9
is_magic(10)     # True: 10, then 1
is_magic(1)      # True: one digit, and it is 1
```

For 83557 the chain is 8 + 3 + 5 + 5 + 7 = 28, then 2 + 8 = 10, then 1 + 0 = 1. The chain is always short, because the sum of the digits of a number is tiny next to the number.''',
    starter=r'''def is_magic(n):
    """True if adding the digits again and again ends in 1."""
    ...''',
    tests=r'''assert is_magic(83557) is True
assert is_magic(99) is False
assert is_magic(10) is True
assert is_magic(1) is True
assert is_magic(2) is False, "one digit, and not 1"
assert is_magic(9) is False
assert is_magic(19) is True
assert is_magic(1729) is True
assert is_magic(100) is True
assert is_magic(999) is False
for n in range(1, 3000):
    assert is_magic(n) == (n % 9 == 1), f"is_magic({n})"
assert is_magic(10 ** 18) is True, "a 19-digit number"
assert is_magic(10 ** 18 - 1) is False
assert is_magic(123456789123456789) is False
assert is_magic(1000000000000000009) is True
assert isinstance(is_magic(5), bool)''',
    hints=[
        r'''Follow `83557` by hand: add its digits, then add the digits of the answer. When does it stop, and what decides the result?''',
        r'''The base case is a number of one digit: it is magic only if it is 1. For any other number, the answer is the answer for the sum of its digits, which is a smaller number.''',
        r'''You need the sum of the digits of a number. Write it as a helper (its own recursion is `n % 10` plus the sum for `n // 10`), and remember to `return` the result of the recursive call.''',
    ],
    solution=r'''def is_magic(n):
    def digit_sum(m):
        if m < 10:
            return m
        return m % 10 + digit_sum(m // 10)

    if n < 10:
        return n == 1
    return is_magic(digit_sum(n))''',
    explanation=r'''**The idea.** The answer for `n` is the answer for the sum of its digits, a smaller number, until one digit is left. That digit is magic only if it is 1, which is the base case.

**The depth.** The sum of the digits of a number is tiny next to the number (at most 9 times its number of digits), so the chain is short: for every n below 100,000 it takes at most 3 steps, and for a 19-digit number about 3 or 4. This recursion is nowhere near the stack limit.

**A shortcut.** A number and the sum of its digits leave the same remainder when divided by 9, so for n > 0 the single digit left (the digital root) is `1 + (n - 1) % 9`, and `n` is magic exactly when `n % 9 == 1`. The tests check the recursion against that formula for every n below 3,000. In an interview, give the recursion first and the formula after, with the reason.

**Complexity.** One digit sum costs O(number of digits) and there are a handful of steps, so O(log n) time and O(log n) memory for the frames of the digit sum.

**Mistakes to avoid.** A base case that accepts any digit, or only 9. Stopping after one digit sum, which gives the wrong answer for 83557 (28 is not 1). Recursing on `n - 1`, which is far too deep. Forgetting `return` in front of the recursive call.''',
),
P(
    slug='implement-power-function', title='Implement Power Function', topic='binary-search-and-sorting', difficulty='beginner', module=LECTURE,
    description='Compute x to the power n, modulo d, with a recursion that halves the exponent: about 60 calls for an exponent of 10**18.',
    related=[
        {'slug': 'fast-power', 'why': 'The same halving of the exponent, with floats and negative powers instead of a modulus.'},
        {'slug': 'last-digit-of-a-power', 'why': 'Another huge power, where only a remainder matters.'},
        {'slug': 'power-of-two', 'why': 'Powers of two and the bits of an exponent.'},
        {'slug': 'a-b-and-modulo', 'why': 'Remainders and what stays the same when you take them.'},
    ],
    statement=r'''Write `power(x, n, d)` that returns `(x ** n) % d`, using a **recursion that halves the exponent**.

- `-10**9 <= x <= 10**9`, `0 <= n <= 10**18`, `1 <= d <= 10**9 + 7`.
- The answer is in the range `0` to `d - 1`, also for a negative `x`.
- `power(x, 0, d)` is `1 % d`, so it is `0` when `d` is 1. `power(0, 0, d)` is also `1 % d`.
- Multiplying `x` by itself `n` times would take 10**18 steps, and `x ** n` has hundreds of millions of digits, so take the remainder after every multiplication.

**Examples**

```python
power(2, 10, 1000)           # 24
power(3, 13, 10 ** 9 + 7)    # 1594323
power(-2, 3, 5)              # 2
power(7, 0, 1)               # 0
```

The recursion needs about log2(n) calls: for n = 10**18 that is about 60.''',
    starter=r'''def power(x, n, d):
    """Return (x ** n) % d, halving the exponent at each call."""
    ...''',
    tests=r'''assert power(2, 10, 1000) == 24
assert power(3, 13, 10 ** 9 + 7) == 1594323
assert power(-2, 3, 5) == 2, "a negative base still gives a result from 0 to d - 1"
assert power(7, 0, 1) == 0, "1 % 1 is 0"
assert power(7, 0, 5) == 1
assert power(0, 0, 9) == 1
assert power(0, 5, 9) == 0
assert power(5, 1, 3) == 2
assert power(2, 1, 1) == 0
assert power(10, 2, 7) == 2
for x in [-9, -2, 0, 1, 2, 3, 10, 123456789]:
    for n in range(0, 40):
        for d in [1, 2, 7, 1000, 10 ** 9 + 7]:
            assert power(x, n, d) == pow(x, n, d), f"power({x}, {n}, {d})"
D = 10 ** 9 + 7
assert power(2, 10 ** 6, D) == pow(2, 10 ** 6, D)
assert power(3, 10 ** 12, D) == pow(3, 10 ** 12, D)
assert power(2, 10 ** 18, D) == 719476260
assert power(-999999999, 10 ** 18 - 1, D) == pow(-999999999, 10 ** 18 - 1, D), "an odd exponent of 60 bits"
assert power(10 ** 9, 10 ** 18, 10 ** 9) == 0
assert power(123456789, 987654321987654321, 998244353) == pow(123456789, 987654321987654321, 998244353)''',
    hints=[
        r'''Look at `x ** 10`. It is `(x ** 5)` squared. What is `x ** 11` in terms of `x ** 5`? How many calls does it take to get from 10**18 down to 0 if the exponent halves each time?''',
        r'''The base case is `n == 0`, which gives `1 % d`. Otherwise work out `half = power(x, n // 2, d)` **once**, and the answer is `half * half`, times `x` more when `n` is odd. Take `% d` after each multiplication.''',
        r'''Asking for the half twice (`power(...) * power(...)`) makes two calls at every level and brings back about n calls. And `1 % d`, not `1`, is the base case: with `d = 1` every answer is 0.''',
    ],
    solution=r'''def power(x, n, d):
    if n == 0:
        return 1 % d
    half = power(x, n // 2, d)
    result = half * half % d
    if n % 2 == 1:
        result = result * x % d
    return result''',
    explanation=r'''**The idea.** `x ** n` is the square of `x ** (n // 2)`, times `x` when `n` is odd. So the answer for `n` needs the answer for `n // 2`, which needs the one for `n // 4`, and so on, down to `n == 0`: about log2(n) calls. For 10**18 that is 61 calls, against 10**18 for one factor at a time.

**Use the half once.** `half = power(x, n // 2, d)` is worked out once and used twice. Writing `power(x, n // 2, d) * power(x, n // 2, d)` makes two calls at every level, a tree with about n leaves, and the speed is gone.

**The remainder.** `(a * b) % d == ((a % d) * (b % d)) % d`, so every product can be reduced at once and no number grows beyond `d * d`. In Python a negative `x` is fine: `%` with a positive `d` always gives 0 to `d - 1`.

**Complexity.** O(log n) time and O(log n) memory for the frames. Python's built-in `pow(x, n, d)` does the same; write the recursion to know what is behind it.

**Mistakes to avoid.** A base case of `1` instead of `1 % d`, which is wrong when `d` is 1. Forgetting the extra `x` for an odd exponent. Not reducing the product, so the numbers grow as large as `x ** n`. Calling the function twice for the half.''',
),
P(
    slug='kth-symbol', title='Kth Symbol', topic='graphs-and-backtracking', difficulty='intermediate', module=LECTURE,
    description='Row 1 is 0, and each 0 becomes 01 and each 1 becomes 10 in the next row: find the kth symbol of row n without building the row, by asking its parent.',
    related=[
        {'slug': 'counting-bits', 'why': 'The symbol is the parity of the 1 bits of k - 1, so bit counting is the shortcut.'},
        {'slug': 'number-of-1-bits', 'why': 'Counting the 1 bits of a number, the other way to the same answer.'},
        {'slug': 'find-fibonacci-i', 'why': 'Another recursion, with two calls instead of one.'},
        {'slug': 'implement-power-function', 'why': 'Another recursion that works with a size that is far too large to build.'},
    ],
    statement=r'''Row 1 is `0`. In each next row, every `0` becomes `01` and every `1` becomes `10`:

```
row 1: 0
row 2: 01
row 3: 0110
row 4: 01101001
```

Write `kth_symbol(n, k)` that returns the symbol at place `k` of row `n` as the number `0` or `1`. Places count from 1.

- `1 <= n <= 500` and `1 <= k <= 2 ** (n - 1)`, so row `n` has `2 ** (n - 1)` symbols: far too many to build for a large `n`.
- Write it as a **recursion** that asks the place above, one row at a time.

**Examples**

```python
kth_symbol(1, 1)   # 0
kth_symbol(2, 2)   # 1
kth_symbol(4, 6)   # 0
kth_symbol(4, 5)   # 1
```

Each symbol of a row has two children in the row below it, at places `2p - 1` and `2p`.''',
    starter=r'''def kth_symbol(n, k):
    """The symbol (0 or 1) at place k of row n."""
    ...''',
    tests=r'''assert kth_symbol(1, 1) == 0
assert kth_symbol(2, 1) == 0
assert kth_symbol(2, 2) == 1
assert kth_symbol(3, 3) == 1
assert kth_symbol(4, 6) == 0
assert kth_symbol(4, 5) == 1
rows = ["0"]
for _ in range(11):
    rows.append("".join("01" if c == "0" else "10" for c in rows[-1]))
for n, text in enumerate(rows, start=1):
    for k, symbol in enumerate(text, start=1):
        assert kth_symbol(n, k) == int(symbol), f"row {n}, place {k}"
assert kth_symbol(30, 1) == 0
assert kth_symbol(30, 2 ** 29) == bin(2 ** 29 - 1).count("1") % 2
assert kth_symbol(30, 1000000) == bin(999999).count("1") % 2
for n in [20, 60, 200, 500]:
    for k in [1, 2, 3, 2 ** (n - 1), 2 ** (n - 1) - 1, 2 ** (n - 2) + 1, 12345678901234567 % 2 ** (n - 1) + 1]:
        assert kth_symbol(n, k) == bin(k - 1).count("1") % 2, f"row {n}, place {k}"
assert isinstance(kth_symbol(5, 7), int)''',
    hints=[
        r'''Write rows 1 to 4. Where in row 3 does the 6th symbol of row 4 come from? Which two places of row 4 came from place 3 of row 3?''',
        r'''Place `p` of a row has its children at places `2p - 1` and `2p` of the next row. So place `k` of row `n` came from place `(k + 1) // 2` of row `n - 1`. Row 1 is `0`.''',
        r'''An odd `k` is the first child, `01` or `10`, so it has the parent's symbol; an even `k` is the second child, so it has the other symbol: `1 - parent`.''',
    ],
    solution=r'''def kth_symbol(n, k):
    if n == 1:
        return 0
    parent = kth_symbol(n - 1, (k + 1) // 2)
    if k % 2 == 1:
        return parent
    return 1 - parent''',
    explanation=r'''**The idea.** Do not build the row. Place `k` of row `n` came from place `(k + 1) // 2` of row `n - 1`: an odd place is the first child, which has the parent's symbol (`0` became `01`, `1` became `10`), and an even place is the second child, which has the other symbol. Ask the parent, then keep or flip its answer.

**Complexity.** `n` calls and O(n) memory for the frames, against 2^(n-1) symbols to build. With n up to 500 the recursion is at most 500 deep, under Python's default limit of 1,000.

**A shortcut.** Going to the parent drops the last bit of `k - 1`, and the symbol flips when that bit is 1, so the answer is the parity of the number of 1 bits of `k - 1`: `bin(k - 1).count("1") % 2`. This is the Thue-Morse sequence. The tests use it as the reference for big rows.

**Where it is used.** A structure defined by a rule that grows it, where one place has to be read without growing the whole structure.

**Mistakes to avoid.** Using `k // 2` for the parent, which is off by one for odd `k`. Flipping for the odd place and keeping for the even one. Asking the same row again (`n` instead of `n - 1`), which never reaches the base case. Building the rows, which is far too much memory for n = 60.''',
),
P(
    slug='gray-code', title='Gray Code', topic='graphs-and-backtracking', difficulty='intermediate', module=LECTURE,
    description='List all numbers of n bits so that each differs from the one before in exactly one bit, by reflecting the list for n - 1 bits.',
    related=[
        {'slug': 'subsets', 'why': 'Another list built from the list for a smaller input, by adding one more choice.'},
        {'slug': 'counting-bits', 'why': 'Counting the bits that differ between two numbers uses the same bit tricks.'},
        {'slug': 'reverse-bits', 'why': 'More work on the bits of a number.'},
        {'slug': 'permutations', 'why': 'Another list of all arrangements, built recursively.'},
    ],
    statement=r'''A **Gray code** of `n` bits is a list of all `2 ** n` numbers from 0 to `2 ** n - 1`, in an order where each number differs from the one before it in exactly **one bit**.

Write `gray_code(n)` that returns the **reflected** Gray code as a list of whole numbers, built **recursively**: the code for `n - 1` bits, followed by the same list backwards with `2 ** (n - 1)` added to each number. It starts at 0.

- `0 <= n <= 16`. For `n = 0` the answer is `[0]`.
- Many orders satisfy the one-bit rule, but the answer must be this one.

**Examples**

```python
gray_code(1)   # [0, 1]
gray_code(2)   # [0, 1, 3, 2]
gray_code(3)   # [0, 1, 3, 2, 6, 7, 5, 4]
```

In binary the 3-bit code is 000, 001, 011, 010, 110, 111, 101, 100.''',
    starter=r'''def gray_code(n):
    """The reflected Gray code of n bits, as a list of numbers."""
    ...''',
    tests=r'''assert gray_code(0) == [0]
assert gray_code(1) == [0, 1]
assert gray_code(2) == [0, 1, 3, 2]
assert gray_code(3) == [0, 1, 3, 2, 6, 7, 5, 4]
assert gray_code(4)[8:] == [12, 13, 15, 14, 10, 11, 9, 8]
for n in range(0, 13):
    code = gray_code(n)
    assert code == [i ^ (i >> 1) for i in range(2 ** n)], f"n = {n}"
code = gray_code(16)
assert len(code) == 65536 and len(set(code)) == 65536
assert all(bin(a ^ b).count("1") == 1 for a, b in zip(code, code[1:])), "one bit changes at each step"
assert code[0] == 0 and code[-1] == 2 ** 15, "the last number is the top bit alone"
assert isinstance(gray_code(2), list)''',
    hints=[
        r'''Write the codes for 1, 2 and 3 bits, and look at the 3-bit code: its first four numbers are the 2-bit code. What are the last four?''',
        r'''The code for `n` bits is the code for `n - 1` bits, then the same list **backwards**, with `2 ** (n - 1)` added to each number. The base case is `n == 0`, which is `[0]`.''',
        r'''Use `reversed(smaller)` for the second half, and add the new top bit `1 << (n - 1)` only to the second half. A plain copy of the first half in the same order breaks the one-bit rule at the seam.''',
    ],
    solution=r'''def gray_code(n):
    if n == 0:
        return [0]
    smaller = gray_code(n - 1)
    top = 1 << (n - 1)
    return smaller + [top + x for x in reversed(smaller)]''',
    explanation=r'''**The idea.** The code for `n` bits is the code for `n - 1` bits, then the same list backwards with the new top bit set. Inside each half neighbours differ by one bit because they do in the smaller code; at the seam the last number of the first half, `x`, meets `x` with the top bit set: one bit. The reflection is what makes the seam work. A plain copy would jump from the last entry to the first one, which can differ in many bits.

**Complexity.** There are 2^n numbers, so O(2^n) time and memory; the recursion is only n deep.

**Another way.** The number at place `i` is `i ^ (i >> 1)`. The tests use that as the reference, and check the structure of the biggest case directly.

**Where it is used.** Position encoders, where only one bit changes between neighbouring positions, and any enumeration in which each step should be a small change.

**Mistakes to avoid.** Copying the list without reversing it. Adding `1 << n` (the wrong top bit) or adding the top bit to the first half. A base case of `[]`, which makes every answer empty. Returning the second half only.''',
),
]
