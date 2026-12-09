# SDE Program, track 02, lecture 13 (Basics of Maths 2). The problem map's code problems for this lecture's day
# (N/3 Repeat Number, Find nth Magic Number), two more that turn the lecture's puzzles and cycles into code, and
# one online-assessment style problem: the last person standing in a circle of up to a million.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-02-13-basics-of-maths-2.py
LECTURE = 'sde-program/02-problem-solving-foundations-1/13-basics-of-maths-2/README.md'

PROBLEMS = [
P(
    slug='n-3-repeat-number', title='N/3 Repeat Number', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Find the value that appears more than n/3 times, in one pass and O(1) extra memory: Boyer-Moore voting with two candidates.',
    related=[
        {'slug': 'majority-element', 'why': 'More than n/2 times: the same voting with one candidate.'},
        {'slug': 'top-k-frequent-elements', 'why': 'The most frequent values when memory is not limited.'},
        {'slug': 'count-min-sketch', 'why': 'Approximate counts of frequent items in a stream, in fixed memory.'},
        {'slug': 'count-duplicates', 'why': 'Counting repeats with a dictionary, the simple way.'},
    ],
    statement=r'''Write `repeat_more_than_third(A)`. Return the value that appears **more than** `len(A) / 3` times in `A`. At most two values can do that; if two do, return the smaller one. If no value does, return `-1`.

- `1 <= len(A) <= 2 * 10**5` and `1 <= A[i] <= 10**9`.
- Aim for O(n) time and O(1) extra memory: no dictionary and no sorting.

**Examples**

```python
repeat_more_than_third([1, 2, 3, 1, 1])   # 1
repeat_more_than_third([1, 2, 3, 4])      # -1
repeat_more_than_third([5, 9, 5, 9])      # 5
```

In the last example both 5 and 9 appear twice, more than 4 / 3 times, and 5 is the smaller.''',
    starter=r'''def repeat_more_than_third(A):
    """The value seen more than len(A) / 3 times, or -1."""
    ...''',
    tests=r'''assert repeat_more_than_third([1, 2, 3, 1, 1]) == 1
assert repeat_more_than_third([1, 2, 3, 4]) == -1, "no value appears more than 4/3 times"
assert repeat_more_than_third([5, 9, 5, 9]) == 5, "two values qualify: the smaller one"
assert repeat_more_than_third([7]) == 7, "one value: 1 > 1/3"
assert repeat_more_than_third([8, 3]) == 3, "two values, each 1 > 2/3: the smaller"
assert repeat_more_than_third([1, 1, 2, 2, 3, 3]) == -1, "exactly n/3 is not more than n/3"
assert repeat_more_than_third([4, 4, 1, 2, 3]) == 4, "2 > 5/3"
assert repeat_more_than_third([1, 1, 2, 2, 2]) == 1, "1 twice and 2 three times out of 5: both are more than 5/3"
assert repeat_more_than_third([2, 1, 1, 3, 3, 4, 3]) == 3, "3 appears 3 times out of 7"
assert repeat_more_than_third([3, 3, 4, 2, 4, 4, 2, 4, 4]) == 4
assert repeat_more_than_third([1, 2, 1, 2, 3, 4, 1, 2]) == 1, "1 and 2 both appear 3 times out of 8"
assert repeat_more_than_third([1, 2, 1, 2, 3, 4, 5, 6, 1, 2]) == -1, "3 times out of 10 is not more than 10/3"
assert repeat_more_than_third([9, 9, 9, 1, 2, 3, 4, 5, 6]) == -1, "3 times out of 9 is exactly n/3"
n = 200000
A = [123456789 if i % 3 == 0 else i + 1 for i in range(n)]
assert repeat_more_than_third(A) == 123456789, "n = 200,000: 66,667 copies, spread out"
A = [123456789 if i % 3 == 0 and i < n - 2 else i + 1 for i in range(n)]
assert repeat_more_than_third(A) == -1, "n = 200,000: 66,666 copies is not enough"
A = [7 if i % 5 < 2 else 3 if i % 5 < 4 else i + 10 for i in range(n)]
assert repeat_more_than_third(A) == 3, "n = 200,000: 7 and 3 both 80,000 times"''',
    hints=[
        r'''How many different values can each appear more than n/3 times? If three did, they would need more than n items together. So there are at most two answers: two candidates are enough.''',
        r'''Keep two candidates with a count each. A value equal to a candidate adds 1 to its count; a value that fits an empty slot (count 0) takes it; any other value removes one vote from **both** candidates, as if three different values left the list together. A value with more than n/3 copies survives that.''',
        r'''After the pass the two candidates are only suspects. Count each of them in a second pass and keep those with `3 * count > len(A)`; return the smaller, or `-1`.''',
    ],
    solution=r'''def repeat_more_than_third(A):
    c1, n1, c2, n2 = None, 0, None, 0
    for v in A:
        if v == c1:
            n1 += 1
        elif v == c2:
            n2 += 1
        elif n1 == 0:
            c1, n1 = v, 1
        elif n2 == 0:
            c2, n2 = v, 1
        else:
            n1, n2 = n1 - 1, n2 - 1      # v, c1 and c2 cancel
    found = [c for c in (c1, c2)
             if c is not None and 3 * A.count(c) > len(A)]
    return min(found) if found else -1''',
    explanation=r'''**The idea.** At most two values can appear more than n/3 times, because three of them would need more than n items. The Boyer-Moore voting algorithm for a majority (more than n/2) keeps one candidate and cancels it against any different value. Here keep **two** candidates: a value matching one of them adds a vote; a value that fits an empty slot starts a new candidate; any other value cancels one vote from each, so three different values are removed together. Every cancellation removes three items, at most one of them a copy of a given value, so a value with more than n/3 copies cannot be cancelled away completely and ends as one of the candidates.

**Check the suspects.** The pass guarantees that every true answer is a candidate, not that every candidate is an answer: in `[1, 2, 3, 4]` the candidates are 4 and 2, and neither qualifies. A second pass counts the (at most two) candidates.

**Complexity.** O(n) time, two passes, and O(1) extra memory. A dictionary of counts is simpler and also O(n), but uses O(n) memory.

**Where it is used.** Finding heavy hitters in a stream you can read only once with little memory: the most active IP addresses on a busy link, the hottest keys in a cache, the most frequent search terms. The general version keeps k - 1 counters to find every value above n/k (the Misra-Gries algorithm).

**Mistakes to avoid.** Skipping the second pass and returning a candidate that only survived. Using `>=` instead of `>`: exactly n/3 is not enough. Checking "fits an empty slot" before "matches a candidate", which can put the same value in both slots. Returning the first candidate instead of the smaller.'''
),
P(
    slug='find-nth-magic-number', title='Find nth Magic Number', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Sums of distinct powers of 5, in order: the n-th one is the binary digits of n read with the weights 5, 25, 125, ...',
    related=[
        {'slug': 'convert-to-base', 'why': 'Writing a number in another base, digit by digit.'},
        {'slug': 'number-of-1-bits', 'why': 'Reading the bits of a number one at a time.'},
        {'slug': 'counting-bits', 'why': 'More patterns hidden in the binary digits of 0..n.'},
        {'slug': 'power-of-two', 'why': 'Another question answered by the bits of n.'},
    ],
    statement=r'''Write `nth_magic_number(n)`. A **magic number** is a power of 5 (5, 25, 125, ...) or a sum of **distinct** powers of 5, using 5¹ and higher (1 = 5⁰ is not used). In increasing order they are 5, 25, 30, 125, 130, 150, 155, 625, ... Return the `n`-th magic number, counting from 1.

- `1 <= n <= 10**9`. The answer can be above 10²¹; Python's integers hold it exactly.

**Examples**

```python
nth_magic_number(1)    # 5
nth_magic_number(3)    # 30 = 25 + 5
nth_magic_number(13)   # 755 = 625 + 125 + 5
```''',
    starter=r'''def nth_magic_number(n):
    """The n-th sum of distinct powers of 5 (5, 25, 125, ...)."""
    ...''',
    tests=r'''assert nth_magic_number(1) == 5
assert nth_magic_number(2) == 25, "25 comes before 25 + 5"
assert nth_magic_number(3) == 30
assert nth_magic_number(4) == 125
assert nth_magic_number(5) == 130
assert nth_magic_number(7) == 155, "5 + 25 + 125"
assert nth_magic_number(8) == 625
assert nth_magic_number(13) == 755
assert nth_magic_number(1000) == 12203750
assert [nth_magic_number(n) for n in range(1, 11)] == [5, 25, 30, 125, 130, 150, 155, 625, 630, 650]
powers = [5**i for i in range(1, 11)]
sums = sorted(sum(p for i, p in enumerate(powers) if m >> i & 1) for m in range(1, 1 << 10))
assert [nth_magic_number(n) for n in range(1, 1 << 10)] == sums, "the first 1,023 magic numbers, by brute force"
assert nth_magic_number(2**29) == 5**30, "a single power: 5^30"
assert nth_magic_number(2**30 - 1) == sum(5**i for i in range(1, 31)), "thirty powers together"
assert nth_magic_number(10**9) == 1156688312713876953125, "n = 10^9"''',
    hints=[
        r'''Building a magic number is a yes/no choice for each power: use 5 or not, use 25 or not, and so on. What other way of writing numbers is a yes/no choice per position?''',
        r'''Binary. And the order matches: a higher power of 5 outweighs all the lower ones together (5 + 25 + ... + 5^k < 5^(k+1)), just as a higher bit outweighs all the lower bits. So the n-th magic number uses exactly the powers where n has a 1 bit.''',
        r'''Walk the bits of n from the lowest, with a weight that starts at 5 and is multiplied by 5 each step: `if n & 1: total += weight`, then `n >>= 1` and `weight *= 5`. O(log n) steps.''',
    ],
    solution=r'''def nth_magic_number(n):
    total, weight = 0, 5             # bit i of n stands for 5^(i + 1)
    while n > 0:
        if n & 1:
            total += weight
        n >>= 1
        weight *= 5
    return total''',
    explanation=r'''**The idea.** Each magic number is a set of powers of 5: for each of 5, 25, 125, ..., use it or not. Write that choice as bits, lowest power first, and every magic number becomes a binary number, and every positive binary number a magic number. The order agrees too: 5 + 25 + ... + 5^k = (5^(k+1) - 5) / 4 is less than 5^(k+1), so a higher power outweighs all lower ones, exactly as a higher bit outweighs all lower bits. So the n-th magic number is n written in binary and read as if its digits were in base 5, with weights 5, 25, 125, ... instead of 1, 2, 4, ...

**Complexity.** O(log n) steps: about 30 for n up to 10⁹. Generating the magic numbers in order with a heap or by brute force over subsets would take at least O(n) and is hopeless for n = 10⁹.

**Where it is used.** The same "bits of n as choices" idea enumerates every subset of a set (bit masks), and reading one number's digits in another base is how base conversion works. Sums of distinct powers of 4, listed the same way, form the Moser-de Bruijn sequence.

**Mistakes to avoid.** Starting the weight at 1 (5⁰), which gives 1, 5, 6, 25, ... Reading the bits from the highest down with the weights in the wrong order. Using floating-point powers, which lose exactness past 2⁵³.'''
),
P(
    slug='count-the-open-doors', title='Count the Open Doors', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Monkeys and doors: monkey k toggles every k-th door. Only doors with an odd number of divisors stay open, the perfect squares.',
    related=[
        {'slug': 'integer-square-root', 'why': 'The exact square root of a big number, without floating point.'},
        {'slug': 'count-factors', 'why': 'Divisors come in pairs: the same idea, counted.'},
        {'slug': 'is-prime', 'why': 'Another question about divisors, answered up to the square root.'},
    ],
    statement=r'''Write `open_doors(n)`. A corridor has `n` closed doors, numbered 1 to `n`. Then `n` monkeys walk down it one after another: monkey `k` toggles every door whose number is a multiple of `k`, opening it if it is closed and closing it if it is open. How many doors are open after the last monkey?

- `1 <= n <= 10**18`: far too many doors to simulate.

**Examples**

```python
open_doors(10)    # 3: doors 1, 4 and 9
open_doors(100)   # 10
```''',
    starter=r'''def open_doors(n):
    """How many of the n doors are open after n monkeys have passed."""
    ...''',
    tests=r'''assert open_doors(1) == 1
assert open_doors(2) == 1
assert open_doors(3) == 1, "door 2 is toggled by monkeys 1 and 2, door 3 by 1 and 3"
assert open_doors(4) == 2, "door 4: monkeys 1, 2 and 4, an odd number"
assert open_doors(10) == 3
assert open_doors(15) == 3
assert open_doors(16) == 4
assert open_doors(100) == 10
assert open_doors(1000) == 31
def sim(n):
    d = [False] * (n + 1)
    for k in range(1, n + 1):
        for j in range(k, n + 1, k):
            d[j] = not d[j]
    return sum(d)
assert all(open_doors(n) == sim(n) for n in range(1, 301)), "every n up to 300, simulated"
assert open_doors(10**12) == 10**6
assert open_doors(10**18) == 10**9
assert open_doors(10**18 - 1) == 999999999, "int(n ** 0.5) rounds up to 10^9 here: use an exact integer square root"
assert open_doors(999999998000000001) == 999999999, "(10^9 - 1) squared"
assert open_doors(999999999999999999) == 999999999''',
    hints=[
        r'''Follow one door, say door 12. Which monkeys touch it? Exactly the monkeys whose number divides 12: 1, 2, 3, 4, 6 and 12. The door ends open if it was toggled an odd number of times.''',
        r'''Divisors come in pairs: i and d / i. The only way to have an odd number of divisors is a divisor that pairs with itself, i × i = d. So the open doors are the perfect squares 1, 4, 9, 16, ... up to n.''',
        r'''Count the squares up to n: that is the integer square root of n. Use `math.isqrt(n)`, which is exact; `int(n ** 0.5)` goes through a float and is off by one for some n near 10¹⁸.''',
    ],
    solution=r'''import math

def open_doors(n):
    # door d stays open exactly when d has an odd number of divisors,
    # that is when d is a perfect square
    return math.isqrt(n)''',
    explanation=r'''**The idea.** Door d is toggled once by every monkey whose number divides d, so its final state depends only on how many divisors d has: odd means open. Divisors pair up as i and d / i, and the two are different unless i × i = d. So every number has an even number of divisors except the perfect squares, which have one unpaired divisor, their square root. The open doors are 1, 4, 9, ..., and there are ⌊√n⌋ of them.

**Exact square roots.** For n up to 10¹⁸, `n ** 0.5` is a float with 53 bits of precision, and for n = 10¹⁸ - 1 it rounds to exactly 10⁹, so `int(n ** 0.5)` says 10⁹ when the answer is 999,999,999. `math.isqrt(n)` works on integers and is always exact.

**Complexity.** O(log n) for the integer square root, against O(n log n) toggles for the simulation, about 4 × 10¹⁹ for n = 10¹⁸.

**Where it is used.** The pairing of divisors is why trial division only needs to test up to √n, and why counting divisors runs to √n. Puzzles like this one are common warm-ups because the simulation is easy to write and the insight makes it unnecessary.

**Mistakes to avoid.** Simulating. Counting divisors for every door, which is still O(n√n). Floating-point square roots for large n. Off-by-one: door n itself counts if n is a square.'''
),
P(
    slug='last-digit-of-a-power', title='Last Digit of a Power', topic='math-and-bits', difficulty='intermediate', module=LECTURE,
    description='The last digit of a^b for numbers with 100,000 digits: last digits of powers repeat every 4, so only b mod 4 matters.',
    related=[
        {'slug': 'mod-string', 'why': 'A remainder of a number too long to hold, digit by digit.'},
        {'slug': 'divisibility-by-8', 'why': 'Only the last digits matter: here the last two give b mod 4.'},
        {'slug': 'fast-power', 'why': 'Raising to a power in O(log n) steps.'},
    ],
    statement=r'''Write `last_digit_of_power(a, b)`. `a` and `b` are whole numbers written in decimal, as strings of up to 100,000 digits with no leading zeros. Return the last digit of a raised to the power b, as an `int`.

- `a` may be `"0"`; `b` is at least `"1"`.
- a^b can have far more digits than there are atoms in the universe. Python's `int()` also refuses strings longer than 4,300 digits by default.

**Examples**

```python
last_digit_of_power("7", "2")    # 9: 7^2 = 49
last_digit_of_power("12", "5")   # 2: 248832
last_digit_of_power("2027",
                    "98765432109876543210")  # 9
```''',
    starter=r'''def last_digit_of_power(a, b):
    """The last digit of a**b, for a and b given as decimal strings."""
    ...''',
    tests=r'''assert last_digit_of_power("7", "2") == 9
assert last_digit_of_power("12", "5") == 2
assert last_digit_of_power("2027", "98765432109876543210") == 9
assert last_digit_of_power("0", "1") == 0, "0^1 = 0"
assert last_digit_of_power("0", "100") == 0
assert last_digit_of_power("10", "3") == 0
assert last_digit_of_power("5", "12345") == 5
assert last_digit_of_power("6", "999") == 6
assert last_digit_of_power("1", "7") == 1
assert last_digit_of_power("2", "4") == 6, "b mod 4 = 0 means the fourth step of the cycle, not 2^0"
assert last_digit_of_power("3", "8") == 1
assert last_digit_of_power("4", "1") == 4
assert last_digit_of_power("4", "2") == 6
assert last_digit_of_power("9", "3") == 9
assert last_digit_of_power("8", "100") == 6
assert last_digit_of_power("2", "1") == 2
assert all(last_digit_of_power(str(x), str(y)) == pow(x, y, 10) for x in range(0, 60) for y in range(1, 60)), "every a < 60 and b < 60"
a = "3" * 99999 + "7"
b = "1" * 99998 + "34"
assert last_digit_of_power(a, b) == 9, "100,000-digit numbers: 7^(... 34), and 34 mod 4 = 2"
b = "9" * 99999 + "6"
assert last_digit_of_power("2" * 100000, b) == 6, "2^(... 96), and 96 mod 4 = 0"
assert last_digit_of_power("8" + "0" * 99999, "5" * 100000) == 0, "a ends in 0"''',
    hints=[
        r'''The last digit of a product depends only on the last digits of the factors. So only the last digit of a matters. Write out the last digits of d, d², d³, ... for d = 2: 2, 4, 8, 6, 2, 4, 8, 6, ...''',
        r'''For every last digit the pattern repeats with a cycle of length 1, 2 or 4, and all of those divide 4. So only b mod 4 matters. And b mod 4 depends only on the last two digits of b, because 100 is a multiple of 4.''',
        r'''Let d = the last digit of a and k = (the last two digits of b) mod 4. The answer is the last digit of d^(k + 4): adding 4 keeps you on the same step of the cycle and avoids d^0 when k is 0. `pow(d, k + 4, 10)`.''',
    ],
    solution=r'''def last_digit_of_power(a, b):
    d = int(a[-1])                  # only the last digit of a matters
    k = int(b[-2:]) % 4             # b mod 4, as 100 is a multiple of 4
    return pow(d, k + 4, 10)        # same step of the cycle, never d^0''',
    explanation=r'''**The idea.** Two facts from modular arithmetic. First, the last digit of a product depends only on the last digits of the factors, so a^b mod 10 is d^b mod 10 where d is a's last digit. Second, the last digits of d, d², d³, ... repeat: with a cycle of length 1 for 0, 1, 5 and 6, length 2 for 4 and 9, and length 4 for 2, 3, 7 and 8. Every cycle length divides 4, so d^b and d^(b + 4) end in the same digit, and only b mod 4 matters. b mod 4 is (the last two digits of b) mod 4, because b = 100q + (last two digits) and 100 is divisible by 4.

**The k = 0 trap.** When b is a multiple of 4, the right step of the cycle is the fourth, d⁴, not d⁰ = 1: 2⁴ ends in 6. Using exponent k + 4 (4 to 7) is always on the correct step and is never 0.

**Complexity.** O(1): two characters of b and one character of a are read. Even reading the whole strings once would be fine; computing a^b is not.

**Where it is used.** Cycles of powers mod m are the heart of modular exponentiation in cryptography (Euler's theorem says a^φ(m) ≡ 1 mod m when a and m share no factor), and of "last digits" and "what day of the week" questions. The same "only the last digits matter" rule is the divisibility test for 4 and 8.

**Mistakes to avoid.** `int(a) ** int(b)`: impossible. `int(b) % 4` on a 100,000-digit string: a `ValueError` in recent Python. `pow(d, int(b[-2:]) % 4, 10)` without the + 4, which turns every multiple of 4 into 1 (or `0^0 = 1` for a ending in 0).'''
),
P(
    slug='last-one-standing', title='Last One Standing', topic='math-and-bits', difficulty='intermediate', module=LECTURE,
    description='n people in a circle, every k-th leaves: find the last one for n up to a million and k up to a billion, with the Josephus recurrence.',
    related=[
        {'slug': 'queue-using-two-stacks', 'why': 'Simulating a circle needs a queue; this problem needs none.'},
        {'slug': 'rotate-array', 'why': 'Rotating by k positions: the same "mod the size" step.'},
        {'slug': 'count-the-open-doors', 'why': 'Another puzzle where a formula replaces a hopeless simulation.'},
    ],
    statement=r'''Write `last_survivor(n, k)`. `n` people stand in a circle, numbered 1 to `n`. Counting starts at person 1 and goes around the circle; the `k`-th person counted leaves, and counting starts again from the next person. Return the number of the last person left.

- `1 <= n <= 10**6` and `1 <= k <= 10**9`.
- An online-assessment problem: removing people from a list costs O(n) per removal, about 10¹² steps for a million people, and stepping round the circle k places at a time is worse. Build the answer for 1 person, then 2, then 3, up to n.

**Examples**

```python
last_survivor(7, 3)    # 4: 3, 6, 2, 7, 5, 1 leave
last_survivor(100, 2)  # 73
last_survivor(5, 1)    # 5: people leave in order
```''',
    starter=r'''def last_survivor(n, k):
    """The number (1..n) of the last one left when every k-th leaves."""
    ...''',
    tests=r'''assert last_survivor(7, 3) == 4
assert last_survivor(100, 2) == 73
assert last_survivor(5, 1) == 5, "k = 1: everyone leaves in order"
assert last_survivor(1, 1) == 1
assert last_survivor(1, 10**9) == 1, "one person is always the survivor"
assert last_survivor(2, 2) == 1
assert last_survivor(2, 3) == 2
assert last_survivor(41, 3) == 31, "the classic: 41 people, every third"
assert last_survivor(10, 10**9) == 6, "k much larger than n"
def sim(n, k):
    people, i = list(range(1, n + 1)), 0
    while len(people) > 1:
        i = (i + k - 1) % len(people)
        people.pop(i)
    return people[0]
assert all(last_survivor(n, k) == sim(n, k) for n in range(1, 40) for k in range(1, 12)), "every n < 40 and k < 12, simulated"
assert last_survivor(1000, 7) == sim(1000, 7)
assert last_survivor(10**6, 2) == 951425, "k = 2: 10^6 = 2^19 + 475712, so 2 * 475712 + 1"
assert last_survivor(10**6, 10**9) == 642255, "n = 10^6, k = 10^9"
assert last_survivor(999983, 123456789) == 105905, "n = 999,983, k = 123,456,789"''',
    hints=[
        r'''Number the people from 0 instead of 1. Suppose you already know the survivor's position, s, in a circle of size - 1 people. In a circle of size people, the first to leave is at position (k - 1) % size, and counting restarts right after them.''',
        r'''After that first removal, the remaining size - 1 people form a circle that starts k places further on (mod size). So the survivor among size people is at (s + k) % size, where s is the survivor's position among size - 1.''',
        r'''Start with pos = 0 for one person, then `for size in range(2, n + 1): pos = (pos + k) % size`, and return pos + 1. O(n) time, O(1) memory, and k can be as large as you like.''',
    ],
    solution=r'''def last_survivor(n, k):
    pos = 0                          # 0-based survivor of a circle of 1
    for size in range(2, n + 1):
        pos = (pos + k) % size       # one more person, k places shift
    return pos + 1''',
    explanation=r'''**The idea.** This is the Josephus problem. Number the seats 0 to size - 1. In a circle of size people the first to leave is at (k - 1) % size, and the counting restarts at the next seat, k % size. The size - 1 people left form a smaller circle of the same kind, only with its seat 0 at k % size. So if s is the survivor's seat in a circle of size - 1, the survivor's seat in a circle of size is (s + k) % size. Start from a circle of one person, s = 0, and grow it to n: n - 1 steps of one addition and one remainder each.

**k = 2 has a closed form.** Write n = 2^a + L with 0 <= L < 2^a: the survivor is 2L + 1 (1-based). After L people have left, 2^a remain and the count starts at person 2L + 1, and in a circle of a power of 2 the person the count starts with always survives. In binary, the answer is n with its top bit moved to the bottom: 100 = 1100100 becomes 1001001 = 73.

**Complexity.** O(n) time and O(1) memory, independent of k. A list simulation is O(n²) for small k (each removal shifts the list), and stepping k places at a time is O(n × k). A balanced tree or a Fenwick tree simulation is O(n log n), more code for the same answer.

**Where it is used.** Round-robin elimination and counting-out games, which is where the puzzle comes from (the historian Flavius Josephus); circular buffers and token rings, where "k places further, mod the size" is the everyday step; and as a model for turning a simulation into a recurrence on the problem size.

**Mistakes to avoid.** Simulating with a list for n = 10⁶. Mixing 0-based and 1-based numbering: the recurrence is 0-based, so add 1 at the end. Using `(pos + k) % n` with the final n at every step instead of the current size. Starting the loop at size 1, which shifts every answer.'''
),
]
