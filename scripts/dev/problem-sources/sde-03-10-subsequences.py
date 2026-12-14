# SDE Program, track 03, lecture 26 (Subsequences). The problem map sets seven coding problems for this lecture's day (Day 27): Special Subsequences "AG" and Sum the Difference are already on the
# site, and Find subsequence is an objective question (the lecture's quiz set). The problems here follow the map's descriptions: a target sum over a hundred numbers (the reachable sums as the
# bits of a number), the longest odd/even alternating subsequence (one number from each run), the sum of the OR of every subarray (one bit at a time), and the smallest subsequence of length 2.
# Two more are our own additions: the even and odd sums of all the subsequences (pairing), and the different subsequences of a string (the count doubled, minus the count before the letter's last visit).
# Every answer is checked against a slow version that lists everything on small inputs, and the big inputs against a second, different method.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-03-10-subsequences.py
LECTURE = 'sde-program/03-problem-solving-foundations-2/10-subsequences/README.md'

PROBLEMS = [
P(
    slug='subsequence-sum-problem', title='Subsequence-Sum Problem', topic='dynamic-programming', difficulty='intermediate', module=LECTURE,
    description='Is there a subsequence of up to 100 positive numbers that adds up to a target? Taking or leaving each number cannot finish: keep the sums that can be made as the bits of one number.',
    related=[
        {'slug': 'partition-equal-subset-sum', 'why': 'The same idea with the target fixed at half the total.'},
        {'slug': 'subsets', 'why': 'The take-or-leave recursion this problem is too big for.'},
        {'slug': 'optimal-partitioning', 'why': 'A search over every group, for 16 numbers, where this one has 100.'},
    ],
    statement=r'''You are given a list `numbers` of positive integers and a target. A **subsequence** is any choice of some of the numbers (none at all is allowed). Write `can_make_sum(numbers, target)` that returns `True` when some subsequence of `numbers` adds up to exactly `target`, and `False` when none does.

- `1 <= len(numbers) <= 100`, `1 <= numbers[i] <= 1000`, `1 <= target <= 100000`.
- Equal numbers at different places are different choices: `[5, 5]` can make 5, 10, but not 15.
- Do not change `numbers`.
- Taking or leaving every number is `2**100` choices in the worst case, so a plain recursion cannot finish. Keep the set of sums that can be made so far.

**Examples**

```python
can_make_sum([3, 34, 4, 12, 5, 2], 9)  # True
can_make_sum([3, 34, 4, 12, 5, 2], 13)  # False
can_make_sum([5, 5], 15)  # False
can_make_sum([7], 7)  # True
```

`9` is `3 + 4 + 2`. `13` would need a 1: with the 12 it is `12 + 1`, and without it the small numbers 3, 4, 5 and 2 add up to 14.''',
    starter=r'''def can_make_sum(numbers, target):
    """Return True if some subsequence adds up to target."""
    ...''',
    tests=r'''from itertools import combinations

assert can_make_sum([3, 34, 4, 12, 5, 2], 9) is True
assert can_make_sum([3, 34, 4, 12, 5, 2], 13) is False
assert can_make_sum([5, 5], 15) is False
assert can_make_sum([7], 7) is True
assert can_make_sum([7], 6) is False
assert can_make_sum([5, 5, 5], 10) is True
assert can_make_sum([5, 5, 5], 15) is True
assert can_make_sum([5, 5, 5], 20) is False
assert can_make_sum([3, 34, 4, 12, 5, 2], 30) is False
assert can_make_sum([3, 34, 4, 12, 5, 2], 60) is True
assert can_make_sum([3, 34, 4, 12, 5, 2], 61) is False
assert can_make_sum([1000] * 100, 100000) is True
assert can_make_sum([1000] * 100, 99999) is False
assert can_make_sum([1000] * 100, 99000) is True
assert can_make_sum([1], 100000) is False


def every_sum(numbers):
    return {sum(c) for r in range(len(numbers) + 1) for c in combinations(numbers, r)}


seed = 5
for _ in range(80):
    seed = (seed * 75 + 74) % 65537
    n = 1 + seed % 9
    numbers = []
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        numbers.append(1 + seed % 30)
    sums = every_sum(numbers)
    for target in range(1, sum(numbers) + 3):
        assert can_make_sum(numbers, target) == (target in sums), f"{numbers}, {target}"

sixes = [6 * ((i * 37) % 23 + 1) for i in range(100)]
assert sum(sixes) == 7092
targets = list(range(0, 7100, 3)) + list(range(1, 7100, 11)) + [3000, 3001, 7086, 7087, 7092, 7093, 7098]
for target in targets:
    if target >= 1:
        assert can_make_sum(sixes, target) == (target % 6 == 0 and target <= 7092), f"100 multiples of 6, {target}"


def sums_made(numbers):
    made = {0}
    for x in numbers:
        made |= {s + x for s in made}
    return made


seed = 11
numbers = []
for _ in range(40):
    seed = (seed * 75 + 74) % 65537
    numbers.append(500 + seed % 501)
made = sums_made(numbers)
for target in [1, 499, 500, 1000, 1001, 12345, 19999, 20000, 20001, sum(numbers), sum(numbers) + 1, 100000]:
    assert can_make_sum(numbers, target) == (target in made), f"40 numbers from 500 to 1000, {target}"
for target in range(600, sum(numbers), 211):
    assert can_make_sum(numbers, target) == (target in made), f"40 numbers from 500 to 1000, {target}"
a = [3, 34, 4, 12, 5, 2]
can_make_sum(a, 9)
assert a == [3, 34, 4, 12, 5, 2], "the list is left as it was"
assert isinstance(can_make_sum([1, 2], 3), bool)''',
    hints=[
        r'''Try `[2, 5, 9]` by hand. Start with the sums you can make with no numbers: only 0. After the 2, which sums can you make? After the 5?''',
        r'''Keep a set of the sums that can be made so far. A new number `x` gives every old sum `s` a partner `s + x`, and the old sums stay. How big can the set get with a target of at most 100,000?''',
        r'''A set of whole numbers can be one big integer: bit `s` is 1 when the sum `s` can be made. Moving every sum up by `x` is `bits << x`, and keeping the old ones is `bits | (bits << x)`. The answer is bit `target`. Python integers have no size limit.''',
    ],
    solution=r'''def can_make_sum(numbers, target):
    bits = 1                              # bit s says "the sum s can be made"
    keep = (1 << (target + 1)) - 1        # forget the sums over the target
    for x in numbers:
        bits |= bits << x
        bits &= keep
    return bool(bits >> target & 1)''',
    explanation=r'''**The idea.** Taking or leaving each of 100 numbers is up to `2**100` choices, but the sums are at most 100,000, so there are at most 100,001 different sums to know about. Keep **the set of sums that can be made** and update it for each number: a new number `x` gives every old sum `s` a partner `s + x` (take it), and the old sums remain (leave it).

**The bits.** The set is stored as the bits of one integer: bit `s` is 1 when `s` can be made, and the empty choice makes sum 0, so it starts as `1`. Moving every sum up by `x` is a shift left by `x`, and keeping the old ones is an OR: `bits |= bits << x`. Cutting with `& keep` forgets the sums over the target, which cannot help.

**Cost.** One shift and one OR of a number of about 100,000 bits for each of the 100 numbers: a few thousand word operations each, instant. This is a **pseudo-polynomial** time, polynomial in the size of the target and not in the number of its digits. The same problem with 12-digit numbers would need a different idea (a search with cuts, or meet in the middle).

**Checking it.** The tests compare the answer for every target with listing all the choices (up to 9 numbers), with the list of 100 multiples of 6 whose sums are exactly the multiples of 6 up to the total 7,092, and with a set of sums, a different representation of the same idea, for 40 numbers between 500 and 1,000.

**Mistakes to avoid.** Starting from `0`, where nothing is ever reachable. Using `bits = bits << x` and losing the "leave it" case. Shifting by `x + 1`. Reading bit `target - 1`. Cutting with a mask one bit too short, which drops the target itself.''',
),
P(
    slug='odd-even-subsequences', title='Odd Even Subsequences', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Find the length of the longest subsequence whose numbers alternate between odd and even: keep one number from each run of the same parity.',
    related=[
        {'slug': 'even-odd-elements', 'why': 'Another question about the parity of each number in a list.'},
        {'slug': 'is-subsequence', 'why': 'Deciding whether a given list is one of the subsequences.'},
        {'slug': 'wave-array', 'why': 'Another list rearranged to alternate, by a different rule.'},
    ],
    statement=r'''You are given a list `a` of integers. A **subsequence** keeps some of the numbers in their original order (the numbers do not have to be neighbours). Write `longest_odd_even(a)` that returns the length of the longest subsequence in which the numbers **alternate** between odd and even: odd, even, odd, ... or even, odd, even, ....

- `1 <= len(a) <= 10**5`.
- `-10**9 <= a[i] <= 10**9`. Zero is even, and `-3` is odd.
- A subsequence of one number is alternating, so the answer is at least 1.
- Trying every subsequence is `2**n` choices. There is a one-pass answer.

**Examples**

```python
longest_odd_even([1, 2, 3, 4])  # 4
longest_odd_even([2, 4, 6])  # 1
longest_odd_even([3, 5, 8, 6, 7, 2, 1])  # 5
longest_odd_even([7])  # 1
```

In the third list the parities are odd odd even even odd even odd, which fall into 5 runs of the same parity. One number from each run, `3, 8, 7, 2, 1`, alternates.''',
    starter=r'''def longest_odd_even(a):
    """Return the length of the longest odd/even alternating subsequence."""
    ...''',
    tests=r'''assert longest_odd_even([1, 2, 3, 4]) == 4
assert longest_odd_even([2, 4, 6]) == 1
assert longest_odd_even([3, 5, 8, 6, 7, 2, 1]) == 5
assert longest_odd_even([7]) == 1
assert longest_odd_even([2]) == 1
assert longest_odd_even([1, 3]) == 1
assert longest_odd_even([1, 2]) == 2
assert longest_odd_even([-1, -2]) == 2
assert longest_odd_even([0, 1, 0, 1, 0]) == 5
assert longest_odd_even([-3, 5, 0, 2, -7]) == 3
assert longest_odd_even([10**9, 10**9 - 1, 10**9]) == 3
assert longest_odd_even([1, 1, 1, 2, 2, 2, 1, 1, 1]) == 3


def by_masks(a):
    n = len(a)
    best = 0
    for mask in range(1, 1 << n):
        chosen = [a[i] % 2 for i in range(n) if mask >> i & 1]
        if all(chosen[k] != chosen[k + 1] for k in range(len(chosen) - 1)):
            best = max(best, len(chosen))
    return best


seed = 4
for _ in range(120):
    seed = (seed * 75 + 74) % 65537
    n = 1 + seed % 11
    numbers = []
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        numbers.append(seed % 41 - 20)
    assert longest_odd_even(numbers) == by_masks(numbers), f"{numbers}"


def by_two_counts(a):
    # the longest alternating subsequence ending in an odd number, and ending in an even one
    odd = even = 0
    for x in a:
        if x % 2:
            odd = max(odd, even + 1)
        else:
            even = max(even, odd + 1)
    return max(odd, even)


seed = 21
big = []
for _ in range(100000):
    seed = (seed * 75 + 74) % 65537
    big.append(seed - 30000)
assert longest_odd_even(big) == by_two_counts(big)
assert longest_odd_even(list(range(100000))) == 100000
assert longest_odd_even([4] * 100000) == 1
assert longest_odd_even([1] * 50000 + [2] * 50000) == 2
a = [1, 2, 3]
longest_odd_even(a)
assert a == [1, 2, 3], "the list is left as it was"''',
    hints=[
        r'''Write the parity of each number: `[3, 5, 8, 6, 7, 2, 1]` is odd odd even even odd even odd. Which numbers can you keep so that the parities alternate?''',
        r'''If two numbers side by side have the same parity, you can keep at most one of them in an alternating subsequence. Take one number from each **run** of the same parity.''',
        r'''So the answer is the number of runs: 1, plus one for each position where the parity differs from the position before. Check parity with `x % 2` (which is 1 for negative odd numbers too in Python).''',
    ],
    solution=r'''def longest_odd_even(a):
    runs = 1
    for i in range(1, len(a)):
        if a[i] % 2 != a[i - 1] % 2:      # the parity changes: a new run
            runs += 1
    return runs''',
    explanation=r'''**The idea.** In an alternating subsequence no two chosen numbers next to each other have the same parity. If the list has a run of numbers of the same parity, at most one of them can be chosen. So the answer cannot be more than the number of runs, and it is exactly that: choose one number from each run, and the parities alternate because neighbouring runs have different parities.

**Counting runs.** There is 1 run to begin with, and a new run starts at every position whose parity differs from the one before. For `[3, 5, 8, 6, 7, 2, 1]` the parities change at 8, 7, 2 and 1: 4 changes, 5 runs.

**Checking it.** The tests compare the answer with trying every subsequence on 120 small lists with negative numbers, and with a different method on 100,000 numbers: the longest alternating subsequence ending in an odd number and the longest ending in an even one, each updated as the numbers are read.

**Complexity.** O(n) time, O(1) memory. Mistakes to avoid: starting `runs` at 0, comparing each number with the first one and not the one before, and treating a negative odd number as even (in some languages `-3 % 2` is `-1`; here `!=` between the two remainders still works, but `== 1` would not).''',
),
P(
    slug='little-ponny-and-2-subsequence', title='Little Ponny and 2-Subsequence', topic='strings-and-parsing', difficulty='beginner', module=LECTURE,
    description='Find the lexicographically smallest subsequence of length 2 of a string: the smallest letter that has something after it, taken as early as possible, and then the smallest letter after it.',
    related=[
        {'slug': 'is-subsequence', 'why': 'Deciding whether a given string is a subsequence.'},
        {'slug': 'special-subsequences-ag', 'why': 'Another question about two letters taken in order.'},
        {'slug': 'distinct-subsequences', 'why': 'Counting all the different subsequences of a string.'},
    ],
    statement=r'''You are given a string `s` of lowercase letters. A **subsequence of length 2** takes two letters at positions `i < j`, in that order, and spells `s[i] + s[j]`. Write `smallest_two(s)` that returns the **lexicographically smallest** one: the first one in dictionary order.

- `2 <= len(s) <= 10**5`.
- There are `n * (n - 1) / 2` choices of two positions, far too many to try when `n` is large.

**Examples**

```python
smallest_two("bca")  # "ba"
smallest_two("cab")  # "ab"
smallest_two("aa")  # "aa"
smallest_two("zyx")  # "yx"
```

For `"bca"` the choices are `bc`, `ba` and `ca`, and `ba` comes first. The smallest letter, `a`, is last, so it cannot be the first letter of a two-letter subsequence.''',
    starter=r'''def smallest_two(s):
    """Return the smallest two-letter subsequence of s."""
    ...''',
    tests=r'''from itertools import combinations

assert smallest_two("bca") == "ba"
assert smallest_two("cab") == "ab"
assert smallest_two("aa") == "aa"
assert smallest_two("zyx") == "yx"
assert smallest_two("ab") == "ab"
assert smallest_two("ba") == "ba"
assert smallest_two("abc") == "ab"
assert smallest_two("bdca") == "ba"
assert smallest_two("cbacb") == "ab"
assert smallest_two("aab") == "aa"
assert smallest_two("zzza") == "za"
assert smallest_two("ccccc") == "cc"


def every_pair(s):
    return min(s[i] + s[j] for i, j in combinations(range(len(s)), 2))


seed = 6
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    n = 2 + seed % 9
    letters = []
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        letters.append("abcde"[seed % 5])
    text = "".join(letters)
    assert smallest_two(text) == every_pair(text), text

assert smallest_two("b" * 50000 + "a" + "c" * 49999) == "ac"
assert smallest_two("c" * 99999 + "a") == "ca"
assert smallest_two("a" * 100000) == "aa"
assert smallest_two("ba" * 50000) == "aa"
assert smallest_two("z" * 99998 + "ba") == "ba"
assert smallest_two("abcdefghijklmnopqrstuvwxyz" * 3000) == "aa"
s = "bca"
smallest_two(s)
assert s == "bca"''',
    hints=[
        r'''Try `"bca"` by hand. List the three choices of two positions and pick the first in dictionary order. Is the smallest letter of the string always the first letter of the answer?''',
        r'''The first letter of the answer must have a letter after it, so it is the smallest letter among all the positions **except the last**. If that letter appears more than once, take the earliest one: it leaves the most letters to choose from.''',
        r'''The second letter is the smallest letter after the position you chose. `min(s[i + 1:])` finds it. Both steps are one pass, so O(n) in all.''',
    ],
    solution=r'''def smallest_two(s):
    # the first letter: the smallest of all but the last, as early as possible
    i = min(range(len(s) - 1), key=lambda k: s[k])
    # the second letter: the smallest after it
    return s[i] + min(s[i + 1:])''',
    explanation=r'''**The idea.** Dictionary order compares the first letters first, so the answer's first letter must be as small as possible: the smallest letter that **has at least one letter after it**, which is the smallest among all positions but the last. (For `"bca"` the `a` is last, so the first letter is `b`.) Among equal smallest letters take the **earliest**: any later copy leaves fewer letters to choose the second one from, never more.

**The second letter.** Once the first position `i` is fixed, the answer is smallest when the second letter is the smallest of everything after it, `min(s[i + 1:])`.

**Checking it.** The tests compare the answer with trying every pair of positions on 300 small strings over five letters, and use long strings whose answer is known: a smallest letter that is last, a string of one letter, and `"ba"` repeated.

**Complexity.** O(n) time. `min` with a `key` returns the first position of the smallest value, which is the earliest one. Mistakes to avoid: taking the smallest letter of the whole string when it is the last letter, taking `min(s[i:])` (which can pick the first letter again), and choosing the last copy of the smallest letter instead of the first.''',
),
P(
    slug='even-sum-subsequences', title='Even Sum Subsequences', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Count the non-empty subsequences whose sum is even and the ones whose sum is odd, modulo 10**9 + 7: pair each subsequence with the one that differs in the first odd number, and no listing is needed.',
    related=[
        {'slug': 'even-sum-subarrays', 'why': 'The same parity question for runs of neighbours.'},
        {'slug': 'fast-power', 'why': 'The count is a power of 2, taken modulo a prime.'},
        {'slug': 'subsets', 'why': 'Listing every subset, which is how to check this one on small lists.'},
    ],
    statement=r'''You are given a list `a` of integers. A **subsequence** is any choice of some of the numbers by position (equal numbers at different places are different choices). Write `count_even_odd(a)` that returns a pair `(even, odd)`: how many **non-empty** subsequences have an even sum and how many have an odd sum, each modulo `10**9 + 7`.

- `1 <= len(a) <= 10**5`.
- `-10**9 <= a[i] <= 10**9`, so there can be negative numbers. The parity of a negative number works as usual: `-3` is odd.
- There are `2**n - 1` non-empty subsequences, far too many to list when `n` is large.
- Do not change `a`.

**Examples**

```python
count_even_odd([1, 2, 4])  # (3, 4)
count_even_odd([2, 4, 6])  # (7, 0)
count_even_odd([7])  # (0, 1)
count_even_odd([3, 3, 3, 3])  # (7, 8)
```

For `[1, 2, 4]` the non-empty subsequences have the sums 1, 2, 3, 4, 5, 6, 7: three are even and four are odd.''',
    starter=r'''def count_even_odd(a):
    """Return (even, odd): the non-empty subsequences by parity."""
    ...''',
    tests=r'''MOD = 10**9 + 7

assert count_even_odd([1, 2, 4]) == (3, 4)
assert count_even_odd([2, 4, 6]) == (7, 0)
assert count_even_odd([7]) == (0, 1)
assert count_even_odd([2]) == (1, 0)
assert count_even_odd([3, 3, 3, 3]) == (7, 8)
assert count_even_odd([-3]) == (0, 1)
assert count_even_odd([-2, -4]) == (3, 0)
assert count_even_odd([0, 0, 0]) == (7, 0)
assert count_even_odd([1, 1]) == (1, 2)
assert count_even_odd([5, 8]) == (1, 2)
assert count_even_odd([10**9]) == (1, 0)
assert count_even_odd([10**9 - 1]) == (0, 1)


def by_masks(a):
    n = len(a)
    even = odd = 0
    for mask in range(1, 1 << n):
        total = sum(a[i] for i in range(n) if mask >> i & 1)
        if total % 2 == 0:
            even += 1
        else:
            odd += 1
    return even, odd


seed = 9
for _ in range(60):
    seed = (seed * 75 + 74) % 65537
    n = 1 + seed % 9
    numbers = []
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        numbers.append(seed % 41 - 20)
    assert count_even_odd(numbers) == by_masks(numbers), f"{numbers}"

power = 1
for _ in range(99999):
    power = power * 2 % MOD
assert power == 303861760
assert count_even_odd([4] * 100000) == (power * 2 % MOD - 1, 0)
assert count_even_odd([4] * 99999 + [1]) == (power - 1, power)
assert count_even_odd([1] + [4] * 99999) == (power - 1, power)
assert count_even_odd([-7] * 100000) == (power - 1, power)
assert count_even_odd([i * 1000003 % 10**9 for i in range(100000)]) == (power - 1, power)
a = [1, 2, 4]
count_even_odd(a)
assert a == [1, 2, 4], "the list is left as it was"
assert isinstance(count_even_odd([1]), tuple)''',
    hints=[
        r'''List the sums for `[1, 2, 4]`: 0, 1, 2, 3, 4, 5, 6, 7 for the eight choices (the empty one is the first). How many are even?''',
        r'''Take the first odd number. Pair every choice with the one that differs only in that number. What does adding an odd number do to the parity of a sum?''',
        r'''So exactly half of the `2**n` choices have an even sum when there is an odd number, `2**(n - 1)`, and all `2**n` do when there is not. The empty choice has sum 0, which is even, so it has to come off the even count. Use `pow(2, k, MOD)`.''',
    ],
    solution=r'''MOD = 10**9 + 7


def count_even_odd(a):
    n = len(a)
    if any(x % 2 for x in a):
        half = pow(2, n - 1, MOD)         # the choices come in pairs
        return (half - 1) % MOD, half     # the empty one is even: take it off
    return (pow(2, n, MOD) - 1) % MOD, 0''',
    explanation=r'''**The idea.** If some number is odd, take the first odd one and **pair** every choice of numbers with the choice that differs from it only in that number. Adding an odd number to a sum changes its parity, so each pair has exactly one even sum and one odd sum. The `2**n` choices make `2**(n - 1)` pairs, so `2**(n - 1)` choices have an even sum and `2**(n - 1)` have an odd one.

**The empty choice.** The empty subsequence has the sum 0, which is even, and it is one of the even ones, but the problem asks for non-empty subsequences. So the even count is `2**(n - 1) - 1` and the odd count is `2**(n - 1)`. If every number is even, every sum is even: `2**n - 1` and 0.

**Why no listing.** Only one fact about the numbers matters: whether any is odd. The count is a power of 2 taken modulo a prime, with `pow(2, k, MOD)`.

**Checking it.** The tests compare the answer with adding up every non-empty mask for 60 small lists with negative numbers, and the big lists with the power of 2 worked out by doubling a number 99,999 times.

**Complexity.** O(n) to look for an odd number, O(log n) for the power. Mistakes to avoid: forgetting that the empty subsequence is even, counting half of `2**n` when there is no odd number, and writing `x % 2 == 1`, which is wrong for negative numbers in some languages (in Python `-3 % 2` is 1).''',
),
P(
    slug='subarray-or', title='SUBARRAY OR', topic='math-and-bits', difficulty='intermediate', module=LECTURE,
    description='The sum of the bitwise OR of every subarray of up to 100,000 numbers, modulo 10**9 + 7: count, for each bit, the subarrays that have it, by taking away the runs without it.',
    related=[
        {'slug': 'sum-of-all-subarrays', 'why': 'Another sum over every subarray, found by counting instead of listing.'},
        {'slug': 'bit-toolkit', 'why': 'Testing and setting one bit at a time.'},
        {'slug': 'even-sum-subarrays', 'why': 'Another yes-or-no about every subarray.'},
    ],
    statement=r'''You are given a list `a` of non-negative integers. A **subarray** is a run of neighbouring numbers. The OR of a subarray is the bitwise OR of its numbers. Write `subarray_or_sum(a)` that returns the sum of the ORs of **all** the subarrays, modulo `10**9 + 7`.

- `1 <= len(a) <= 10**5`.
- `0 <= a[i] < 2**30`.
- A list of `n` numbers has `n * (n + 1) / 2` subarrays: up to about 5 billion, and 200 million in the large tests (20,000 numbers). They cannot all be visited.
- Do not change `a`.

**Examples**

```python
subarray_or_sum([1, 2, 3])  # 15
subarray_or_sum([1, 1, 2])  # 11
subarray_or_sum([5])  # 5
subarray_or_sum([0, 0])  # 0
```

For `[1, 2, 3]` the six subarrays have the ORs 1, 3, 3, 2, 3, 3 (the subarrays [1], [1, 2], [1, 2, 3], [2], [2, 3], [3]), which add up to 15.''',
    starter=r'''def subarray_or_sum(a):
    """Return the sum of the OR of every subarray, modulo 10**9 + 7."""
    ...''',
    tests=r'''MOD = 10**9 + 7

assert subarray_or_sum([1, 2, 3]) == 15
assert subarray_or_sum([1, 1, 2]) == 11
assert subarray_or_sum([5]) == 5
assert subarray_or_sum([0, 0]) == 0
assert subarray_or_sum([0]) == 0
assert subarray_or_sum([2 ** 29]) == 2 ** 29
assert subarray_or_sum([2 ** 30 - 1, 0]) == 2 * (2 ** 30 - 1) % MOD
assert subarray_or_sum([4, 0, 1]) == 15
assert subarray_or_sum([1, 2, 3]) != 18, "subsequences would give 18"


def by_slices(a):
    total = 0
    for i in range(len(a)):
        current = 0
        for j in range(i, len(a)):
            current |= a[j]
            total += current
    return total % MOD


seed = 13
for _ in range(250):
    seed = (seed * 75 + 74) % 65537
    n = 1 + seed % 12
    numbers = []
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        numbers.append(seed * 16411 % 2 ** 30 if seed % 3 else seed % 8)
    assert subarray_or_sum(numbers) == by_slices(numbers), f"{numbers}"


def by_distinct_values(a):
    # the ORs of the subarrays ending at each position take at most 31 different values
    ending = []
    total = 0
    for x in a:
        merged = {}
        for value, count in ending + [(0, 1)]:
            merged[value | x] = merged.get(value | x, 0) + count
        ending = list(merged.items())
        total += sum(value * count for value, count in ending)
    return total % MOD


big = [i * 2654435761 % 2 ** 30 for i in range(20000)]
assert subarray_or_sum(big) == by_distinct_values(big)
sparse = [(1 << (i % 30)) if i % 7 == 0 else 0 for i in range(20000)]
assert subarray_or_sum(sparse) == by_distinct_values(sparse)
assert subarray_or_sum([2 ** 30 - 1] * 20000) == (2 ** 30 - 1) * (20000 * 20001 // 2) % MOD
assert subarray_or_sum([0] * 20000) == 0
a = [1, 2, 3]
subarray_or_sum(a)
assert a == [1, 2, 3], "the list is left as it was"''',
    hints=[
        r'''Work out the ORs of the subarrays of `[1, 2, 3]` and add them up: 15. Then look at one bit only. Which subarrays have bit 0 in their OR?''',
        r'''A subarray has a bit in its OR unless **every** number in it lacks the bit. So for each bit, count all the subarrays and take away those made only of numbers without the bit. Those lie inside runs of numbers without it.''',
        r'''Walk along the list keeping `run`, the number of numbers without the bit that end at this position (back to 0 at a number that has it). `run` is also the number of subarrays that end here without the bit, so add it up. The bit adds `2**bit` for each subarray that has it. 30 bits, one pass each.''',
    ],
    solution=r'''MOD = 10**9 + 7


def subarray_or_sum(a):
    n = len(a)
    total = n * (n + 1) // 2              # the number of subarrays
    answer = 0
    for bit in range(30):
        without = 0
        run = 0
        for x in a:
            run = 0 if x >> bit & 1 else run + 1
            without += run                # subarrays ending here with no such bit
        answer += (total - without) << bit
    return answer % MOD''',
    explanation=r'''**The idea.** The OR of a group has a bit when at least one number of the group has it, so the sum of the ORs splits into 30 separate questions, one for each bit: **how many subarrays have this bit in their OR?** Each such subarray adds `2**bit` to the answer.

**Turned round.** It is easier to count the subarrays that do **not** have the bit: those made only of numbers that lack it. Walk along the list and keep `run`, the number of consecutive numbers without the bit that end at this position (it falls to 0 at a number that has the bit). That is also the number of subarrays that end here and lack the bit, so adding `run` at every position counts all of them. The subarrays with the bit are all `n * (n + 1) / 2` minus those.

**Not subsequences.** A subsequence may join numbers that are far apart, so its OR is a different sum: for `[1, 2, 3]` the subsequences give 18, and the subarrays 15. One of the tests makes sure of that.

**Checking it.** The tests compare the answer with listing every subarray for 250 small lists, and with a different method on 20,000 numbers: for each position the ORs of the subarrays ending there take only about 30 different values, which can be kept with their counts.

**Complexity.** O(30 n) time, O(1) extra memory. Mistakes to avoid: counting the subsequences instead, using `range(29)` and missing the top bit, resetting `run` at the wrong place, and forgetting the remainder (the sum is far bigger than `10**9 + 7`).''',
),
P(
    slug='distinct-subsequences', title='Distinct Subsequences', topic='strings-and-parsing', difficulty='intermediate', module=LECTURE,
    description='Count the different non-empty subsequences of a string of up to 100,000 letters, modulo 10**9 + 7: each letter doubles the count, except for the results made again at that letter\'s last visit.',
    related=[
        {'slug': 'is-subsequence', 'why': 'Deciding whether one given string is one of the subsequences.'},
        {'slug': 'special-subsequences-ag', 'why': 'Counting the occurrences of one pattern by carrying a count forward.'},
        {'slug': 'longest-common-subsequence', 'why': 'Another question about subsequences of two strings.'},
    ],
    statement=r'''You are given a string `s` of lowercase letters. A **subsequence** is what is left after deleting some of the letters (none, or all but one, or any number) without changing the order of the rest. Write `count_distinct(s)` that returns the number of **different non-empty** subsequences of `s`, modulo `10**9 + 7`. Two choices of positions that spell the same word count once.

- `1 <= len(s) <= 10**5`.
- A string of `n` letters has `2**n - 1` non-empty choices of positions, but fewer different words when letters repeat.

**Examples**

```python
count_distinct("abc")  # 7
count_distinct("aab")  # 5
count_distinct("aaa")  # 3
count_distinct("abcab")  # 27
```

`"aab"` has 7 non-empty choices of positions but 5 different words: `a`, `b`, `aa`, `ab` and `aab`.''',
    starter=r'''def count_distinct(s):
    """Return the number of different non-empty subsequences of s."""
    ...''',
    tests=r'''from itertools import product

MOD = 10**9 + 7

assert count_distinct("abc") == 7
assert count_distinct("aab") == 5
assert count_distinct("aaa") == 3
assert count_distinct("abcab") == 27
assert count_distinct("a") == 1
assert count_distinct("ab") == 3
assert count_distinct("aba") == 6
assert count_distinct("abab") == 11
assert count_distinct("abcabc") == 51
assert count_distinct("abcdefghijklmnopqrstuvwxyz") == 2 ** 26 - 1
assert count_distinct("a" * 100000) == 100000


def by_masks(s):
    n = len(s)
    found = {"".join(s[i] for i in range(n) if mask >> i & 1) for mask in range(1, 1 << n)}
    return len(found)


for size in range(1, 7):
    for letters in product("abc", repeat=size):
        s = "".join(letters)
        assert count_distinct(s) == by_masks(s), s
for size in range(1, 8):
    for letters in product("ab", repeat=size):
        s = "".join(letters)
        assert count_distinct(s) == by_masks(s), s


def by_last_letter(s):
    # count the different subsequences by the letter they end with: ending[c] = 1 + all of them
    ending = {}
    everything = 0
    for c in s:
        new = (1 + everything) % MOD
        everything = (everything - ending.get(c, 0) + new) % MOD
        ending[c] = new
    return everything


seed = 17
text = []
for _ in range(100000):
    seed = (seed * 75 + 74) % 65537
    text.append("abcdefghijklmnopqrstuvwxyz"[seed % 26])
text = "".join(text)
assert count_distinct(text) == by_last_letter(text)
two = "ab" * 50000
assert count_distinct(two) == by_last_letter(two)
s = "abcab"
count_distinct(s)
assert s == "abcab"
assert isinstance(count_distinct("ab"), int)''',
    hints=[
        r'''Work out `"aab"` by hand: list the non-empty choices of positions (7 of them) and cross out the words that appear twice. 5 are different.''',
        r'''Let `N` be the number of different subsequences, the empty one included, of the part read so far. A new letter `c` can go after each of them. Doubling counts too many: some of the results were already made when `c` was read before. How many?''',
        r'''Exactly as many as `N` was just **before** the last time `c` was read, because those are the subsequences that the earlier `c` was added to. So `N` becomes `2 * N - before[c]`, then `before[c]` becomes the old `N`. Start with `N = 1` and take 1 off at the end for the empty one. Take the remainder at every step.''',
    ],
    solution=r'''MOD = 10**9 + 7


def count_distinct(s):
    total = 1                             # the empty subsequence
    before = {}                           # letter -> the total before its last visit
    for ch in s:
        old = total
        total = (2 * total - before.get(ch, 0)) % MOD
        before[ch] = old
    return (total - 1) % MOD''',
    explanation=r'''**The idea.** Let `N` be the number of different subsequences, the empty one included, of the letters read so far. A new letter `c` can be put after each of them, which gives `N` new strings, and the new strings together with the old ones are the answer, except for the new strings that were already there. A string `t + c` was already there exactly when `t` was a subsequence of what had been read before the **last** time `c` was read. So the number made again is the value `N` had just before that visit, `before[c]`, and the count becomes `N + (N - before[c]) = 2N - before[c]`. For a letter not seen before nothing is made twice and `N` just doubles.

**One pass.** Keep `N` and one number for each letter. Update `before[c]` to the old `N` **after** computing the new one. At the end take off 1 for the empty subsequence, which the problem does not count.

**Checking it.** The tests compare the answer with the number of different words among all the masks for every string of up to 6 letters over `abc` and 7 over `ab`, and with a different method on 100,000 letters: count the subsequences by the letter they end with, where a letter's own count becomes 1 plus the count of everything.

**Complexity.** O(n) time, O(1) memory for 26 letters. Mistakes to avoid: subtracting the current total, saving `before[c]` before the new total is worked out (so it holds the new value), forgetting that the count of 1 includes the empty subsequence, and a remainder that goes negative in other languages.''',
),
]
