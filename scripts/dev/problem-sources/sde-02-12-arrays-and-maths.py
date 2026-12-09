# SDE Program, track 02, lecture 12 (Arrays and Maths). The problem map's problems for this lecture's day, plus one
# online-assessment style problem: remainders of many substrings of a 100,000-digit number, with prefix remainders.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-02-12-arrays-and-maths.py
LECTURE = 'sde-program/02-problem-solving-foundations-1/12-arrays-and-maths/README.md'

PROBLEMS = [
P(
    slug='excel-column-number', title='Excel Column Number', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Turn a spreadsheet column title such as AZ or XFD into its number: base 26 with digits 1 to 26 and no zero.',
    related=[
        {'slug': 'convert-to-base', 'why': 'Ordinary base conversion, with a zero digit.'},
        {'slug': 'mod-string', 'why': 'The same left-to-right reading of digits: n * base + digit.'},
        {'slug': 'base62-url-shortener', 'why': 'Another base used for names: 62 symbols for short links.'},
    ],
    statement=r'''Write `excel_column_number(title)`. Spreadsheet columns are named `A`, `B`, ..., `Z`, then `AA`, `AB`, ..., `AZ`, `BA`, ..., `ZZ`, then `AAA`, and so on. Return the number of the column called `title`, counting `A` as 1.

- `title` has 1 to 12 capital letters `A` to `Z`.

**Examples**

```python
excel_column_number("A")      # 1
excel_column_number("Z")      # 26
excel_column_number("AA")     # 27
excel_column_number("XFD")    # 16384
```

`XFD` is the last column of a worksheet in current versions of Excel.''',
    starter=r'''def excel_column_number(title):
    """The column number of a title such as "A", "AZ" or "XFD"."""
    ...''',
    tests=r'''assert excel_column_number("A") == 1
assert excel_column_number("Z") == 26
assert excel_column_number("AA") == 27, "after Z comes AA, not BA"
assert excel_column_number("AB") == 28
assert excel_column_number("AZ") == 52
assert excel_column_number("BA") == 53, "BA is not AB: the first letter counts 26 times more"
assert excel_column_number("ZY") == 701
assert excel_column_number("ZZ") == 702
assert excel_column_number("AAA") == 703
assert excel_column_number("XFD") == 16384
assert excel_column_number("FXSHRXW") == 2147483647, "seven letters: 2**31 - 1"
assert excel_column_number("Z" * 12) == sum(26**k for k in range(1, 13)), "twelve Zs"
def title_of(n):
    s = ""
    while n:
        n, d = divmod(n - 1, 26)
        s = chr(65 + d) + s
    return s
assert all(excel_column_number(title_of(k)) == k for k in range(1, 20001)), "every column from 1 to 20,000"''',
    hints=[
        r'''Read the title from left to right, as you would read a decimal number: each new letter makes the number so far 26 times bigger, plus the value of the letter.''',
        r'''The letters are digits from 1 to 26: `A` is 1 and `Z` is 26. `ord(ch) - ord("A") + 1` gives that value. There is no digit 0, which is why `Z` is 26 and `AA` comes next.''',
        r'''`n = n * 26 + (ord(ch) - ord("A") + 1)` for every letter, starting from `n = 0`. O(length of the title).''',
    ],
    solution=r'''def excel_column_number(title):
    n = 0
    for ch in title:
        n = n * 26 + (ord(ch) - ord("A") + 1)   # A = 1, ..., Z = 26
    return n''',
    explanation=r'''**The idea.** A column title is a number in base 26, read left to right like a decimal number: each new letter multiplies what came before by 26 and adds the letter's value. The twist is the digits: they run from 1 (`A`) to 26 (`Z`), with no zero. So `Z` is 26, `AA` is 1 × 26 + 1 = 27, and `XFD` is 24 × 676 + 6 × 26 + 4 = 16384. This is called **bijective base 26**.

**The other direction.** From a number to a title, subtract 1 before each division: `n, d = divmod(n - 1, 26)` gives the last letter `chr(ord("A") + d)`. Forgetting the `- 1` is the classic bug: it turns 26 into "A@" or "BZ" instead of "Z".

**Complexity.** O(L) for a title of L letters.

**Where it is used.** Spreadsheet column names (A1 notation in Excel, Google Sheets and LibreOffice), and the same scheme for naming things in sequence without a zero: generated labels, short codes, licence-plate style series.

**Mistakes to avoid.** Using `ord(ch) - ord("A")`, which makes `A` worth 0 and every title one off per position. Reading the letters right to left with the multiplier in the wrong place, which swaps `AB` and `BA`. Treating the title as base 27.'''
),
P(
    slug='repeat-and-missing-number-array', title='Repeat and Missing Number Array', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='The numbers 1 to n with one repeated and one missing: find both in O(n) time and O(1) extra memory, with two equations, XOR or the array as its own hash map.',
    related=[
        {'slug': 'missing-number', 'why': 'Only a missing number: one equation is enough.'},
        {'slug': 'single-number-iii', 'why': 'The XOR split by one differing bit, on its own.'},
        {'slug': 'first-missing-positive', 'why': 'The array as its own hash map, with numbers out of range too.'},
        {'slug': 'count-duplicates', 'why': 'Counting repeats with extra memory, the simple way.'},
    ],
    statement=r'''Write `repeat_and_missing(A)`. `A` holds `n` numbers. Each number from 1 to `n` should appear exactly once, but one number appears **twice** and one number does **not appear**. Return `[repeated, missing]`.

- `2 <= n <= 2 * 10**5`, and `A` can be in any order.
- When your function returns, `A` must hold exactly what it held before. Changing it on the way and putting it back is allowed.
- Aim for O(n) time and O(1) extra memory: no counting list and no set.

**Examples**

```python
repeat_and_missing([3, 1, 2, 5, 3])   # [3, 4]
repeat_and_missing([1, 1])            # [1, 2]
```''',
    starter=r'''def repeat_and_missing(A):
    """[the number that appears twice, the number that is missing]."""
    ...''',
    tests=r'''assert repeat_and_missing([3, 1, 2, 5, 3]) == [3, 4]
assert repeat_and_missing([1, 1]) == [1, 2], "n = 2"
assert repeat_and_missing([2, 2]) == [2, 1], "the missing number is 1"
assert repeat_and_missing([4, 6, 1, 2, 6, 3]) == [6, 5]
assert repeat_and_missing([1, 2, 3, 4, 4]) == [4, 5], "the missing number is n"
assert repeat_and_missing([7, 3, 6, 1, 8, 2, 7, 4]) == [7, 5]
assert repeat_and_missing([5, 5, 4, 3, 2]) == [5, 1], "the repeated number is n"
A = [3, 1, 2, 5, 3]
repeat_and_missing(A)
assert A == [3, 1, 2, 5, 3], "A holds what it held before"
n = 200000
A = [(i * 7919) % n + 1 for i in range(n)]
A[A.index(77777)] = 150000
copy = A[:]
assert repeat_and_missing(A) == [150000, 77777], "n = 200,000, shuffled"
assert A == copy, "n = 200,000: A holds what it held before"
A = list(range(1, n + 1))
A[0] = n
assert repeat_and_missing(A) == [n, 1], "n = 200,000: n twice, 1 missing"
A = list(range(1, n + 1))
A[-1] = 1
assert repeat_and_missing(A) == [1, n], "n = 200,000: 1 twice, n missing"''',
    hints=[
        r'''Call the repeated number r and the missing one m. Compare A with the list 1, 2, ..., n: the sum of A is too big by r - m. That is one equation; you need one more.''',
        r'''The sum of the squares of A is too big by r² - m² = (r - m)(r + m). Divide by r - m to get r + m. Then r and m follow from their sum and their difference.''',
        r'''Other O(1)-memory ways: XOR everything in A and 1..n to get r ^ m, then split all the numbers by one bit where r and m differ. Or use A as its own hash map: flip the sign at index v - 1 for each value v; a sign already negative means v is the repeat. Restore the signs afterwards.''',
    ],
    solution=r'''def repeat_and_missing(A):
    n = len(A)
    d1 = sum(A) - n * (n + 1) // 2                       # r - m
    d2 = sum(v * v for v in A) - n * (n + 1) * (2 * n + 1) // 6
    s = d2 // d1                     # r + m, as d2 = (r - m)(r + m)
    return [(d1 + s) // 2, (s - d1) // 2]''',
    explanation=r'''**The idea.** Let r be the repeated number and m the missing one. A is the list 1..n with one m replaced by an r. So the sum of A minus 1 + 2 + ... + n = n(n + 1)/2 is r - m, and the sum of the squares of A minus 1² + ... + n² = n(n + 1)(2n + 1)/6 is r² - m² = (r - m)(r + m). Dividing the second difference by the first gives r + m, and r and m are half the sum and half the difference of those two. r and m are different, so r - m is never 0.

**Two other O(1)-memory ways.** **XOR**: XOR every value of A and every number 1..n; pairs cancel and r ^ m remains. Pick a bit where r and m differ (`x & -x`), XOR the numbers with that bit and those without it separately: one group gives r, the other m; check which one is in A. **The array as a hash map**: value v "owns" index v - 1. For each v, look at A[|v| - 1]: if it is already negative, v is the repeat; otherwise make it negative. At the end the one index still positive belongs to the missing number. Then make every value positive again, since the caller's list must be unchanged.

**Complexity.** O(n) time and O(1) extra memory for all three. A counting list or a set also gives O(n) time, but O(n) extra memory.

**Where it is used.** Checking a sequence of ticket numbers, invoice numbers or packet sequence numbers for one duplicate and one gap; reconciling a list of IDs against the range it should cover.

**Mistakes to avoid.** Integer overflow in languages with fixed-size integers: the sum of squares reaches about n³/3, 2.7 × 10¹⁵ for n = 200,000, so use 64-bit integers (Python's integers do not overflow). Returning the two numbers in the wrong order. Marking signs in A and forgetting to restore them. Sorting A in place, which changes the caller's list.'''
),
P(
    slug='a-b-and-modulo', title='A, B and Modulo', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Find the largest M for which A and B leave the same remainder: M must divide A - B, so the answer is |A - B|.',
    related=[
        {'slug': 'least-common-multiple', 'why': 'Another question answered by divisibility.'},
        {'slug': 'count-factors', 'why': 'Every divisor of A - B works; the largest is A - B itself.'},
        {'slug': 'divisible-subarray-sums', 'why': 'Equal remainders mean the difference is divisible, the key step there too.'},
    ],
    statement=r'''Write `largest_modulus(A, B)`. Return the largest whole number `M >= 1` for which `A % M == B % M`.

- `1 <= A, B <= 10**9` and `A != B`.
- Trying every M from the largest down is far too slow when the answer is small.

**Examples**

```python
largest_modulus(1, 2)     # 1
largest_modulus(5, 10)    # 5
largest_modulus(10, 3)    # 7: both leave 3
```''',
    starter=r'''def largest_modulus(A, B):
    """The largest M with A % M == B % M."""
    ...''',
    tests=r'''assert largest_modulus(1, 2) == 1
assert largest_modulus(5, 10) == 5
assert largest_modulus(10, 3) == 7, "10 % 7 == 3 % 7 == 3"
assert largest_modulus(10, 5) == 5, "the order of A and B does not matter"
assert largest_modulus(10**9, 1) == 10**9 - 1
assert largest_modulus(1, 10**9) == 10**9 - 1
assert largest_modulus(10**9, 10**9 - 2) == 2, "a small answer for big numbers"
assert all(largest_modulus(a, b) == max(M for M in range(1, 100) if a % M == b % M) for a in range(1, 41) for b in range(1, 41) if a != b), "every pair from 1 to 40"''',
    hints=[
        r'''If A and B leave the same remainder when divided by M, what can you say about A - B?''',
        r'''Write A = q1 × M + t and B = q2 × M + t, with the same remainder t. Then A - B = (q1 - q2) × M: M divides A - B.''',
        r'''Every divisor of |A - B| works, and no M bigger than |A - B| (which is not 0) can divide it. So the answer is `abs(A - B)`.''',
    ],
    solution=r'''def largest_modulus(A, B):
    # A % M == B % M exactly when M divides A - B
    return abs(A - B)''',
    explanation=r'''**The idea.** A and B leave the same remainder when divided by M exactly when M divides their difference: if A = q1·M + t and B = q2·M + t, then A - B = (q1 - q2)·M, and the other way round. The largest number that divides |A - B| is |A - B| itself, which is at least 1 because A ≠ B. In the notation of modular arithmetic, A ≡ B (mod M) means M | (A - B).

**Complexity.** O(1).

**Where it is used.** "Same remainder means the difference is divisible" is the step behind counting subarrays with a sum divisible by k (two prefix sums with the same remainder), checking whether two times fall on the same weekday (their day numbers differ by a multiple of 7), and the checksums of ISBNs and bank account numbers.

**Mistakes to avoid.** Returning `A - B` without `abs`, which is negative when A < B. Searching for M with a loop: from the top it can take a billion steps, and from the bottom it finds the smallest M, not the largest. Forgetting that M = 1 always works, which is why the answer is never smaller than 1.'''
),
P(
    slug='divisibility-by-8', title='Divisibility by 8', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Decide whether a number of up to 100,000 digits is divisible by 8 from its last three digits alone.',
    related=[
        {'slug': 'mod-string', 'why': 'Any remainder of a long number, digit by digit.'},
        {'slug': 'substring-remainder-queries', 'why': 'Remainders of many pieces of one long number.'},
        {'slug': 'power-of-two', 'why': 'Powers of two in binary; 8 = 2³ is why three digits are enough.'},
    ],
    statement=r'''Write `divisible_by_8(s)`. `s` is a whole number written in decimal: a string of up to 100,000 digits with no leading zeros (or just `"0"`). Return `True` if the number is divisible by 8, and `False` otherwise.

- A number this long does not fit any fixed-size integer type, and Python's `int(s)` refuses strings longer than 4,300 digits unless that limit is raised.

**Examples**

```python
divisible_by_8("16")      # True
divisible_by_8("1234")    # False
divisible_by_8("5000")    # True
```''',
    starter=r'''def divisible_by_8(s):
    """True if the decimal number in s is divisible by 8."""
    ...''',
    tests=r'''assert divisible_by_8("16") is True
assert divisible_by_8("1234") is False, "1234 = 8 * 154 + 2"
assert divisible_by_8("5000") is True
assert divisible_by_8("0") is True, "0 is divisible by 8"
assert divisible_by_8("8") is True
assert divisible_by_8("7") is False
assert divisible_by_8("100") is False, "100 = 8 * 12 + 4"
assert divisible_by_8("104") is True, "the last two digits, 04, are not enough"
assert divisible_by_8("2104") is True
assert divisible_by_8("9000000000000000001000") is True
assert all(divisible_by_8(str(v)) == (v % 8 == 0) for v in range(3000)), "every number from 0 to 2,999"
assert divisible_by_8("1" + "0" * 99999) is True, "10**99999"
assert divisible_by_8("1" * 100000) is False, "100,000 ones: ends in 111"
assert divisible_by_8("9" * 99997 + "992") is True, "100,000 digits ending in 992 = 8 * 124"
assert divisible_by_8("9" * 99997 + "994") is False, "100,000 digits ending in 994"''',
    hints=[
        r'''Split the number into the part before its last three digits and the last three digits: it is (something) × 1000 + (last three digits).''',
        r'''1000 = 8 × 125, so (something) × 1000 is always divisible by 8. Whether the whole number is divisible by 8 depends only on the last three digits.''',
        r'''`int(s[-3:]) % 8 == 0`. For a string shorter than three digits, `s[-3:]` is the whole string.''',
    ],
    solution=r'''def divisible_by_8(s):
    # s = (the rest) * 1000 + (last three digits), and 1000 = 8 * 125
    return int(s[-3:]) % 8 == 0''',
    explanation=r'''**The idea.** Write the number as `rest × 1000 + last3`, where `last3` is the number made by its last three digits. Because 1000 = 8 × 125, the first part is always a multiple of 8, so the whole number is divisible by 8 exactly when `last3` is. The rest of the digits, however many, never matter.

**The family of rules.** The same reasoning gives the other quick tests: 10 = 2 × 5, so divisibility by 2 and 5 depends on the last digit; 100 = 4 × 25, so by 4 and 25 on the last two; 1000 = 8 × 125, so by 8 and 125 on the last three. Since 10 leaves remainder 1 when divided by 9 (and by 3), a number leaves the same remainder as its digit sum; since 10 leaves remainder -1 when divided by 11, a number leaves the same remainder as its alternating digit sum taken from the right. For any other divisor, compute the remainder digit by digit.

**Complexity.** O(1): three digits, whatever the length.

**Where it is used.** Mental arithmetic and quick checks, and the general habit for big numbers given as strings (IDs, card numbers, values from a file): never convert the whole string when a few digits or a running remainder answer the question.

**Mistakes to avoid.** Converting the whole string with `int(s)`: in recent Python versions it raises an error past 4,300 digits, and in other languages it overflows. Using only the last two digits (that is the rule for 4: 104 is divisible by 8, but 04 is not). Assuming the string has at least three characters.'''
),
P(
    slug='concatenate-three-numbers', title='Concatenate Three Numbers', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Write three two-digit numbers one after another in the order that makes the smallest number: equal lengths mean sorted order wins.',
    related=[
        {'slug': 'excel-column-number', 'why': 'Building a number digit by digit, position by position.'},
        {'slug': 'smallest-xor', 'why': 'Another "arrange the digits for the smallest value" problem, in binary.'},
        {'slug': 'leap-year-iii', 'why': 'Another short problem from the same day.'},
    ],
    statement=r'''Write `smallest_concatenation(A, B, C)`. `A`, `B` and `C` are two-digit numbers (from 10 to 99). Writing all three one after another, in some order, makes a six-digit number. Return the smallest number you can make this way, as an `int`.

**Examples**

```python
smallest_concatenation(10, 20, 30)   # 102030
smallest_concatenation(55, 54, 53)   # 535455
smallest_concatenation(99, 12, 99)   # 129999
```''',
    starter=r'''def smallest_concatenation(A, B, C):
    """The smallest number made by writing A, B and C in some order."""
    ...''',
    tests=r'''assert smallest_concatenation(10, 20, 30) == 102030
assert smallest_concatenation(55, 54, 53) == 535455
assert smallest_concatenation(99, 12, 99) == 129999, "two equal numbers"
assert smallest_concatenation(11, 11, 11) == 111111
assert smallest_concatenation(30, 10, 20) == 102030, "any order in, sorted out"
assert smallest_concatenation(91, 19, 50) == 195091
assert type(smallest_concatenation(10, 20, 30)) is int, "return a number, not a string"
from itertools import permutations
values = [10, 11, 19, 20, 55, 90, 91, 99]
assert all(smallest_concatenation(a, b, c) == min(int(f"{x}{y}{z}") for x, y, z in permutations((a, b, c))) for a in values for b in values for c in values), "every triple from eight values, against all six orders"''',
    hints=[
        r'''There are only six orders. But think about which order must win: all three numbers have two digits, so the first one fills the two most significant digits.''',
        r'''Comparing two orders of the same three two-digit numbers is like comparing words of the same length: the one with the smaller first part is smaller. So the smallest number should go first, then the next.''',
        r'''Sort the three numbers; the answer is `a * 10000 + b * 100 + c` for the sorted `a <= b <= c`.''',
    ],
    solution=r'''def smallest_concatenation(A, B, C):
    a, b, c = sorted([A, B, C])        # equal lengths: sorted order wins
    return a * 10000 + b * 100 + c     # each number fills two digits''',
    explanation=r'''**The idea.** Writing x then y gives `x × 10^(digits of y) + y`. When all the numbers have the same number of digits, every order gives a six-digit number whose first two digits are the first number, the next two the second, and so on. The smallest such number puts the smallest value first, then the next smallest: sorted order. The answer is `a × 10000 + b × 100 + c`.

**When the lengths differ.** Sorting by value no longer works: for 3, 30 and 34, sorted order gives 33034, but 30334 is smaller. Sort with the rule "x goes before y when the string x + y is smaller than y + x" instead; it gives 30, 3, 34. This is the comparator behind the classic "largest number" and "smallest number" problems.

**Complexity.** O(1) here; O(k log k) comparisons for k numbers.

**Where it is used.** Building IDs and keys from fixed-width parts (a date as year, month and day; a sort key from several fixed-width fields), where the joined value orders the same way as the parts in turn.

**Mistakes to avoid.** Returning the joined string instead of a number. Multiplying by 10 instead of 100 per two-digit part. Sorting in decreasing order, which gives the largest number.'''
),
P(
    slug='find-if-two-rectangles-overlap', title='Find if Two Rectangles Overlap', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Decide whether two axis-aligned rectangles share a positive area: their x ranges and their y ranges must both overlap.',
    related=[
        {'slug': 'oop-rectangle-basics', 'why': 'Rectangles as objects, with their corners and area.'},
        {'slug': 'leap-year-iii', 'why': 'Another rule to turn into one exact condition.'},
        {'slug': 'count-close-pairs', 'why': 'Comparing ranges of values on a line.'},
    ],
    statement=r'''Write `rectangles_overlap(r1, r2)`. Each rectangle has its sides parallel to the axes and is given as `[x1, y1, x2, y2]`: its bottom-left corner `(x1, y1)` and its top-right corner `(x2, y2)`, with `x1 < x2` and `y1 < y2`. Return `True` if the two rectangles share an area greater than 0, and `False` otherwise. Touching along an edge or at a corner does not count.

- The coordinates are whole numbers between `-10**9` and `10**9`.

**Examples**

```python
rectangles_overlap([0, 0, 4, 3],
                   [2, 1, 6, 5])   # True
rectangles_overlap([0, 0, 2, 2],
                   [2, 0, 4, 2])   # False
```

The second pair only shares an edge.''',
    starter=r'''def rectangles_overlap(r1, r2):
    """True if the rectangles [x1, y1, x2, y2] share a positive area."""
    ...''',
    tests=r'''assert rectangles_overlap([0, 0, 4, 3], [2, 1, 6, 5]) is True
assert rectangles_overlap([0, 0, 2, 2], [2, 0, 4, 2]) is False, "they share an edge only"
assert rectangles_overlap([0, 0, 2, 2], [2, 2, 3, 3]) is False, "they share a corner only"
assert rectangles_overlap([0, 0, 9, 9], [3, 3, 5, 4]) is True, "one inside the other"
assert rectangles_overlap([3, 3, 5, 4], [0, 0, 9, 9]) is True, "the other way round"
assert rectangles_overlap([0, 0, 2, 2], [5, 0, 7, 2]) is False, "apart along x"
assert rectangles_overlap([0, 0, 2, 2], [0, 5, 2, 7]) is False, "apart along y"
assert rectangles_overlap([0, 0, 10, 1], [4, -5, 5, 5]) is True, "a cross: no corner inside the other"
assert rectangles_overlap([0, 0, 2, 2], [0, 0, 2, 2]) is True, "the same rectangle"
assert rectangles_overlap([-10**9, -10**9, 10**9, 10**9], [0, 0, 1, 1]) is True, "big coordinates"
assert rectangles_overlap([-10**9, -10**9, -1, -1], [-1, -1, 10**9, 10**9]) is False, "big coordinates, a shared corner"
def cells(r):
    return {(x, y) for x in range(r[0], r[2]) for y in range(r[1], r[3])}
rects = [[x1, y1, x2, y2] for x1 in range(4) for x2 in range(x1 + 1, 5) for y1 in range(3) for y2 in range(y1 + 1, 4)]
assert all(rectangles_overlap(a, b) == bool(cells(a) & cells(b)) for a in rects for b in rects), "all 3,600 pairs of 60 small rectangles, against their unit squares"''',
    hints=[
        r'''Look at the shadows of the two rectangles on the x axis: two intervals. If those intervals do not overlap, the rectangles cannot. The same holds for the y axis.''',
        r'''Two intervals [a1, a2] and [b1, b2] share a length greater than 0 exactly when the larger start is less than the smaller end: `max(a1, b1) < min(a2, b2)`.''',
        r'''The rectangles overlap when both the x intervals and the y intervals overlap. Use `<`, not `<=`, so that a shared edge (length 0) does not count.''',
    ],
    solution=r'''def rectangles_overlap(r1, r2):
    x1, y1, x2, y2 = r1
    a1, b1, a2, b2 = r2
    # the x ranges must overlap, and so must the y ranges
    return max(x1, a1) < min(x2, a2) and max(y1, b1) < min(y2, b2)''',
    explanation=r'''**The idea.** An axis-aligned rectangle is an x range times a y range. Two of them share area exactly when their x ranges overlap **and** their y ranges overlap, and the shared part is itself a rectangle: from `max(x1, a1)` to `min(x2, a2)` across and from `max(y1, b1)` to `min(y2, b2)` up. It has positive area when both of those lengths are positive, which is the strict `<` in the solution. Its area is `max(0, w) × max(0, h)` if you need it.

**Complexity.** O(1).

**Where it is used.** Collision checks in games (axis-aligned bounding boxes, AABBs, are the cheap first test before exact shapes), hit testing and layout in user interfaces, map tiles and viewports, and spatial indexes such as R-trees that store bounding boxes.

**Mistakes to avoid.** Checking whether a corner of one rectangle lies inside the other: two rectangles in a cross shape overlap with no corner inside either. Using `<=`, which counts a shared edge or corner as an overlap. Mixing up the order of the four numbers. Checking only one axis.'''
),
P(
    slug='leap-year-iii', title='Leap Year? - III', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Decide whether a year is a leap year in the Gregorian calendar: every fourth year, except centuries, except every 400th year.',
    related=[
        {'slug': 'find-if-two-rectangles-overlap', 'why': 'Another rule written as one exact condition.'},
        {'slug': 'count-multiples-in-range', 'why': 'Counting leap years in a range is counting multiples of 4, 100 and 400.'},
        {'slug': 'a-b-and-modulo', 'why': 'Remainders again: divisibility tested with %.'},
    ],
    statement=r'''Write `is_leap(year)`. Return `True` if `year` is a leap year in the Gregorian calendar, and `False` otherwise. A year is a leap year if it is divisible by 4, **except** that a year divisible by 100 is a leap year only if it is also divisible by 400.

- `1 <= year <= 10**9`.

**Examples**

```python
is_leap(2024)    # True
is_leap(2023)    # False
is_leap(1900)    # False: a century
is_leap(2000)    # True: divisible by 400
```''',
    starter=r'''def is_leap(year):
    """True if year is a leap year in the Gregorian calendar."""
    ...''',
    tests=r'''assert is_leap(2024) is True
assert is_leap(2023) is False
assert is_leap(1900) is False, "a century not divisible by 400"
assert is_leap(2000) is True, "divisible by 400"
assert is_leap(2100) is False
assert is_leap(2400) is True
assert is_leap(4) is True
assert is_leap(1) is False
assert is_leap(100) is False
assert is_leap(400) is True
assert sum(is_leap(y) for y in range(1, 401)) == 97, "97 leap years in every 400"
assert sum(is_leap(y) for y in range(1, 4001)) == 4000 // 4 - 4000 // 100 + 4000 // 400, "years 1 to 4,000"
assert is_leap(10**9) is True, "10**9 is divisible by 400"
assert is_leap(999999996) is True
assert is_leap(999999900) is False''',
    hints=[
        r'''There are three rules, and the exceptions win: divisible by 400 is a leap year; otherwise divisible by 100 is not; otherwise divisible by 4 is.''',
        r'''Check the most specific rule first: `if year % 400 == 0`, then `if year % 100 == 0`, then `if year % 4 == 0`.''',
        r'''As one expression: `year % 4 == 0 and (year % 100 != 0 or year % 400 == 0)`.''',
    ],
    solution=r'''def is_leap(year):
    # every 4th year, except centuries, except every 400th year
    return year % 4 == 0 and (year % 100 != 0 or year % 400 == 0)''',
    explanation=r'''**The idea.** The Gregorian rule has a rule and two exceptions: divisible by 4 is a leap year, unless divisible by 100, unless divisible by 400. Written as one condition: divisible by 4, and either not a century or divisible by 400. If you write it as `if` statements, test the most specific case (400) first.

**Why those numbers.** A year of the seasons is about 365.2422 days. Adding a day every 4 years gives 365.25, slightly too long; dropping 3 leap days every 400 years gives 365 + 97/400 = 365.2425 days, close enough for thousands of years. A 400-year cycle has 146,097 days, exactly 20,871 weeks, so the calendar repeats, weekdays included, every 400 years.

**Complexity.** O(1).

**Where it is used.** Every date library (Python's `calendar.isleap` and `datetime`, JavaScript's `Date`), date validation (is 29 February valid this year?), and counting days between dates.

**Mistakes to avoid.** Only checking `year % 4 == 0`, which is wrong for 1900 and 2100. Checking the century rule without the 400 exception, which is wrong for 2000. Writing the conditions in the wrong order with early returns. Remember that the rule applies to the Gregorian calendar; historical dates before a country adopted it used the Julian rule (every fourth year).'''
),
P(
    slug='least-common-multiple', title='Least Common Multiple', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description="Find the least common multiple of two numbers up to 10⁹ with Euclid's algorithm: lcm = a / gcd(a, b) × b.",
    related=[
        {'slug': 'a-b-and-modulo', 'why': 'Another question about which numbers divide which.'},
        {'slug': 'count-factors', 'why': 'Divisors of one number, found up to its square root.'},
        {'slug': 'count-multiples-in-range', 'why': 'Multiples of a number in a range, without listing them.'},
        {'slug': 'is-prime', 'why': 'Numbers whose only divisors are 1 and themselves.'},
    ],
    statement=r'''Write `lcm(a, b)`: the **least common multiple** of `a` and `b`, the smallest positive whole number that both `a` and `b` divide.

- `1 <= a, b <= 10**9`, so the answer can be close to `10**18`.
- Counting up through the multiples of the larger number is too slow: when `a` and `b` share no factor, the answer is their product.
- Try it with Euclid's algorithm for the greatest common divisor, rather than `math.gcd` or `math.lcm`.

**Examples**

```python
lcm(4, 6)      # 12
lcm(5, 7)      # 35
lcm(12, 12)    # 12
```''',
    starter=r'''def lcm(a, b):
    """The smallest positive number that both a and b divide."""
    ...''',
    tests=r'''assert lcm(4, 6) == 12
assert lcm(5, 7) == 35, "no common factor: the product"
assert lcm(12, 12) == 12
assert lcm(1, 1) == 1
assert lcm(1, 10**9) == 10**9
assert lcm(21, 6) == 42
assert lcm(6, 21) == 42, "the order does not matter"
assert lcm(8, 32) == 32, "one divides the other"
import math
assert all(lcm(a, b) == a * b // math.gcd(a, b) for a in range(1, 80) for b in range(1, 80)), "every pair from 1 to 79"
assert lcm(999999999, 999999997) == 999999996000000003, "no common factor, close to 10**18"
assert lcm(2**29, 3**18) == 2**29 * 3**18, "a power of 2 and a power of 3"
assert lcm(10**9, 10**9) == 10**9
assert lcm(10**9, 999999999) == 999999999000000000
assert lcm(2 * 3 * 5 * 7 * 11 * 13 * 17 * 19, 23 * 29 * 31 * 37 * 19) == 2 * 3 * 5 * 7 * 11 * 13 * 17 * 19 * 23 * 29 * 31 * 37, "one shared prime factor, 19"''',
    hints=[
        r'''For any two numbers, gcd(a, b) × lcm(a, b) = a × b. So the LCM follows from the greatest common divisor.''',
        r'''Euclid's algorithm: gcd(a, b) = gcd(b, a mod b), and gcd(a, 0) = a. Repeat `a, b = b, a % b` until `b` is 0. It takes at most about 90 steps for numbers up to 10⁹.''',
        r'''Return `a // g * b`, dividing first: the result is the same as `a * b // g`, but the intermediate value stays small, which matters in languages with 64-bit integers.''',
    ],
    solution=r'''def lcm(a, b):
    x, y = a, b
    while y:                       # Euclid: gcd(x, y) = gcd(y, x mod y)
        x, y = y, x % y
    return a // x * b              # divide first: the numbers stay small''',
    explanation=r'''**The idea.** Write a and b as products of primes. The GCD takes each prime the smaller number of times, the LCM the larger number of times, so gcd × lcm = a × b, and lcm = a / gcd × b. The GCD comes from **Euclid's algorithm**: any number dividing both a and b also divides a mod b, so gcd(a, b) = gcd(b, a mod b), and the numbers shrink until the remainder is 0. For 1071 and 462: 1071 mod 462 = 147, 462 mod 147 = 21, 147 mod 21 = 0, so the GCD is 21.

**Complexity.** O(log min(a, b)) steps: the larger number at least halves every two steps. For numbers up to 10⁹ that is a few dozen steps, against up to 10⁹ for counting multiples.

**Where it is used.** When two repeating events line up again: buses every 12 and 18 minutes meet every lcm = 36 minutes, gears with 12 and 18 teeth return to the same position after 36 teeth, two cron jobs every 4 and 6 hours coincide every 12. Adding fractions uses the LCM of the denominators. The GCD itself simplifies fractions and appears in hashing and cryptography.

**Mistakes to avoid.** Computing `a * b // gcd` in a language with 64-bit integers: a × b can overflow even when the LCM fits, so divide first. Counting up through multiples. Using floating-point division `/`, which loses precision near 10¹⁸ (Python's `//` on integers is exact).'''
),
P(
    slug='mod-string', title='Mod String', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Compute a number of up to 100,000 digits, given as a string, modulo B, one digit at a time with (r × 10 + d) mod B.',
    related=[
        {'slug': 'divisibility-by-8', 'why': 'A shortcut for one divisor: the last three digits.'},
        {'slug': 'substring-remainder-queries', 'why': 'The same remainder for many pieces of the number, with prefix remainders.'},
        {'slug': 'excel-column-number', 'why': 'The same left-to-right reading, in base 26.'},
        {'slug': 'fast-power', 'why': 'Powers taken mod m, the other basic tool of modular arithmetic.'},
    ],
    statement=r'''Write `mod_string(s, b)`. `s` is a whole number written in decimal: a string of up to 100,000 digits with no leading zeros (or just `"0"`). Return the remainder of that number divided by `b`.

- `1 <= b <= 10**9`.
- Python's `int(s)` refuses strings longer than 4,300 digits unless that limit is raised, and other languages have no integer type this big. Work with the digits.

**Examples**

```python
mod_string("43535321", 47)    # 20
mod_string("1234", 10)        # 4
mod_string("0", 5)            # 0
```''',
    starter=r'''def mod_string(s, b):
    """The decimal number in s, modulo b."""
    ...''',
    tests=r'''assert mod_string("43535321", 47) == 20
assert mod_string("1234", 10) == 4
assert mod_string("0", 5) == 0
assert mod_string("7", 1) == 0, "everything is divisible by 1"
assert mod_string("98765432109876543210", 7) == 3
assert all(mod_string(str(v), b) == v % b for v in [1, 9, 10, 99, 12345, 10**9, 10**18 + 9, 2**64 - 1] for b in [1, 2, 3, 7, 97, 10**9 - 1, 10**9]), "small numbers, checked with int"
assert mod_string("1" + "0" * 99999, 999999937) == pow(10, 99999, 999999937), "10**99999"
assert mod_string("7" * 100000, 10**9 + 7) == 855498948, "100,000 sevens"
assert mod_string("9" * 100000, 9) == 0, "digit sum 900,000"
assert mod_string("9" * 100000, 10**9) == 999999999, "the last nine digits"''',
    hints=[
        r'''Read the number from left to right. Each new digit d turns the number so far, N, into N × 10 + d.''',
        r'''You only need N mod b, not N. Remainders survive multiplication and addition: (N × 10 + d) mod b = ((N mod b) × 10 + d) mod b.''',
        r'''`r = (r * 10 + int(ch)) % b` for every digit, starting from `r = 0`. `r` stays below `b`, so `r * 10 + 9` stays below 10¹⁰. O(length of s).''',
    ],
    solution=r'''def mod_string(s, b):
    r = 0
    for ch in s:
        r = (r * 10 + int(ch)) % b    # (N * 10 + d) mod b, from N mod b
    return r''',
    explanation=r'''**The idea.** Reading a decimal number left to right, each digit turns the value so far into value × 10 + digit (Horner's rule). Remainders can be taken at any point of a sum or a product without changing the final remainder: (x × 10 + d) mod b = ((x mod b) × 10 + d) mod b. So keep only the remainder `r`, which never exceeds b - 1, and update it with every digit.

**Complexity.** O(n) time for n digits and O(1) extra space. Converting the whole string to a big integer is also possible in Python if you raise the limit with `sys.set_int_max_str_digits`, but the conversion itself costs much more than O(n) for 100,000 digits, and the running remainder works in every language.

**Where it is used.** Check digits of long identifiers: an IBAN bank account number is valid when the number made from it, often 20 to 40 digits long and usually too long for a 64-bit integer, leaves remainder 1 when divided by 97, and that is checked exactly this way, piece by piece. Hashing strings (a polynomial rolling hash is this loop with base 31 or 131 instead of 10). Arithmetic on numbers far beyond machine words, as in cryptography.

**Mistakes to avoid.** `int(s) % b` on a 100,000-digit string (a `ValueError` in recent Python, an overflow elsewhere). Taking the remainder only at the end, which keeps the full number in memory. Starting `r` at 1. Forgetting that `b` can be 1, where every answer is 0.'''
),
P(
    slug='substring-remainder-queries', title='Substring Remainder Queries', topic='math-and-bits', difficulty='intermediate', module=LECTURE,
    description='Answer 100,000 questions "what is the number s[l..r] mod m?" about a 100,000-digit string, with prefix remainders and powers of ten (online assessment).',
    related=[
        {'slug': 'mod-string', 'why': 'The remainder of the whole number, digit by digit.'},
        {'slug': 'range-sum-queries', 'why': 'The same plan with sums: prefix values, then one formula per question.'},
        {'slug': 'divisible-subarray-sums', 'why': 'Prefix values taken modulo a number.'},
        {'slug': 'fast-power', 'why': 'Powers of ten mod m, if you do not store them all.'},
        {'slug': 'divisibility-by-8', 'why': 'For one divisor, a shortcut that skips most digits.'},
    ],
    statement=r'''Write `substring_remainders(s, m, queries)`. `s` is a string of decimal digits, and each query `(l, r)` asks for the number written by `s[l..r]` (both ends included, counted from 0), modulo `m`. Leading zeros are allowed: `"0071"` is the number 71. Return the answers as a list, in the order of the queries.

- `1 <= len(s) <= 10**5`, `1 <= len(queries) <= 10**5` and `2 <= m <= 10**9`.
- An online-assessment problem: reading the digits of every query one by one costs up to 10⁵ steps per query, 10¹⁰ in all. Prepare something once, then answer each query in O(1).

**Examples**

```python
substring_remainders("4732918", 7,
                     [(0, 6), (2, 4), (3, 3)])
# [1, 0, 2]: 4732918 = 7 * 676131 + 1,
# 329 = 7 * 47, and 2
```''',
    starter=r'''def substring_remainders(s, m, queries):
    """For each (l, r): the number s[l..r], modulo m."""
    ...''',
    tests=r'''assert substring_remainders("4732918", 7, [(0, 6), (2, 4), (3, 3)]) == [1, 0, 2]
assert substring_remainders("0071", 10, [(0, 3), (0, 1), (2, 3)]) == [1, 0, 1], "leading zeros"
assert substring_remainders("5", 3, [(0, 0)]) == [2], "one digit"
assert substring_remainders("123456789", 1000, [(0, 8), (6, 8), (0, 2)]) == [789, 789, 123]
assert substring_remainders("99999", 2, [(0, 4), (1, 3)]) == [1, 1], "m = 2: the last digit decides"
s = "31415926535897932384626433832795028841971693993751"
qs = [(l, r) for l in range(len(s)) for r in range(l, len(s))]
assert substring_remainders(s, 97, qs) == [int(s[l:r + 1]) % 97 for l, r in qs], "all 1,275 substrings of 50 digits of pi, mod 97"
assert substring_remainders(s, 10**9, qs) == [int(s[l:r + 1]) % 10**9 for l, r in qs], "the same, mod 10**9"
n, m = 100000, 999999937
ones = "1" * n
qs = [(i % 1000, n - 1 - (i * 37) % 1000) for i in range(100000)]
want = [(pow(10, r - l + 1, 9 * m) - 1) // 9 % m for l, r in qs]
assert substring_remainders(ones, m, qs) == want, "100,000 ones, 100,000 queries each about 99,000 digits long"
n, m = 20000, 998244353
digits = "".join(str((i * i * 7 + i * 3 + 1) % 10) for i in range(n))
qs = [((i * 7919) % n, min(n - 1, (i * 7919) % n + (i * 104729) % 15000)) for i in range(20000)]
got = substring_remainders(digits, m, qs)
assert sum(i * a for i, a in enumerate(got, 1)) % (10**9 + 7) == 254475956, "20,000 mixed digits, 20,000 queries up to 15,000 digits long (a checksum of the answers)"''',
    hints=[
        r'''Use the idea of prefix sums. Let `P[i]` be the number written by the first i digits, `s[:i]`, modulo m. Each `P[i + 1]` comes from `P[i]` with one digit, as in Mod String.''',
        r'''The number `s[:r+1]` is the number `s[:l]` followed by the digits of `s[l..r]`: that is `s[:l]` × 10^(r - l + 1) + `s[l..r]`. So `s[l..r]` = `s[:r+1]` - `s[:l]` × 10^(r - l + 1).''',
        r'''Store `pw[k] = 10**k mod m` for every k as well. Then each answer is `(P[r + 1] - P[l] * pw[r - l + 1]) % m`. Python's `%` already returns a value from 0 to m - 1 for a negative left side; in other languages add m first.''',
    ],
    solution=r'''def substring_remainders(s, m, queries):
    n = len(s)
    P = [0] * (n + 1)               # P[i] = (the number s[:i]) mod m
    pw = [1] * (n + 1)              # pw[k] = 10**k mod m
    for i in range(n):
        P[i + 1] = (P[i] * 10 + ord(s[i]) - 48) % m
        pw[i + 1] = pw[i] * 10 % m
    # s[:r+1] is s[:l] shifted left by r - l + 1 digits, plus s[l..r]
    return [(P[r + 1] - P[l] * pw[r - l + 1]) % m for l, r in queries]''',
    explanation=r'''**The idea.** This is range-sum queries (lecture 11) with a twist. A prefix value `P[i]` is the number written by the first i digits, mod m, built digit by digit as in Mod String. A piece in the middle is not a plain difference of two prefixes, because the earlier prefix is "shifted": the number `s[:r+1]` equals `s[:l] × 10^(r-l+1) + s[l..r]`. So `s[l..r] ≡ P[r+1] - P[l] × 10^(r-l+1) (mod m)`. With the powers of ten mod m stored in a second array, every query is one multiplication, one subtraction and one remainder.

**Complexity.** O(n) to build the two arrays and O(1) per query: O(n + q) in all, about 2 × 10⁵ steps here, against up to 10¹⁰ for reading every query's digits. O(n) extra space.

**Where it is used.** This is exactly the **polynomial rolling hash** behind Rabin-Karp string search and many string algorithms, with base 10 here and a larger base there: prefix hashes and powers of the base let you compare any two substrings in O(1). The same prefix-and-power trick answers "is this piece of the number divisible by m?" in bulk.

**Mistakes to avoid.** Forgetting the power of ten and computing `P[r + 1] - P[l]`. Using the wrong power: the shift is by the length of the piece, r - l + 1. A negative result in C++, Java or JavaScript, whose `%` keeps the sign: add m before the final remainder. Overflow in 64-bit languages: `P[l] × pw[...]` is below 10¹⁸, which fits, but only if both are reduced mod m first.'''
),
]
