# SDE Program, track 03, lecture 28 (Problem Solving 2). The problem map sets no coding problem for this lecture's day (Day 29), so the five here are our own, like the problems of lecture 18: five
# problems of one shape, building an answer one choice at a time with a check that cuts a branch (backtracking). Generate the well-formed strings of n pairs of parentheses, the letter
# combinations of a phone keypad, the different orderings of a list with repeats, the ways to cut a string into palindromes, and count the ways to place n queens that attack no one. Every
# answer is checked against a slow version (try everything and filter) on small inputs.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-03-12-problem-solving-2.py
LECTURE = 'sde-program/03-problem-solving-foundations-2/12-problem-solving-2/README.md'

PROBLEMS = [
P(
    slug='generate-parentheses', title='Generate Parentheses', topic='graphs-and-backtracking', difficulty='intermediate', module=LECTURE,
    description='List every well-formed string of n pairs of parentheses, in order: build it one character at a time, and only add a closing parenthesis while one is open.',
    related=[
        {'slug': 'valid-parentheses', 'why': 'The question for one string: is it well-formed?'},
        {'slug': 'subsets', 'why': 'The same choose, explore and undo recursion, over items.'},
        {'slug': 'permutations', 'why': 'Another list built one choice at a time.'},
    ],
    statement=r'''Write `generate_parentheses(n)` that returns **every well-formed string** made of `n` pairs of parentheses, as a list of strings. A string is well-formed when every `)` closes an earlier `(`, and every `(` is closed.

- `1 <= n <= 8`.
- Return the strings in **dictionary order**, where `(` comes before `)`. (The recursion that adds `(` first and `)` second finds them in this order.)
- There are 1, 2, 5, 14, 42, 132, 429 and 1,430 strings for `n` from 1 to 8. Trying all `4**n` strings of the right length and keeping the well-formed ones works for small `n` but wastes almost everything.

**Examples**

```python
generate_parentheses(1)  # ["()"]
generate_parentheses(2)  # ["(())", "()()"]
generate_parentheses(3)
# ["((()))", "(()())", "(())()", "()(())", "()()()"]
```

For `n = 3` there are 5 strings. `"())("` has the right number of each but closes a parenthesis that was never opened.''',
    starter=r'''def generate_parentheses(n):
    """Return every well-formed string of n pairs, in order."""
    ...''',
    tests=r'''from itertools import product

assert generate_parentheses(1) == ["()"]
assert generate_parentheses(2) == ["(())", "()()"]
assert generate_parentheses(3) == ["((()))", "(()())", "(())()", "()(())", "()()()"]
assert [len(generate_parentheses(n)) for n in range(1, 9)] == [1, 2, 5, 14, 42, 132, 429, 1430]
assert generate_parentheses(4)[0] == "(((())))" and generate_parentheses(4)[-1] == "()()()()"


def well_formed(text):
    depth = 0
    for ch in text:
        depth += 1 if ch == "(" else -1
        if depth < 0:
            return False
    return depth == 0


for n in range(1, 6):
    every = sorted(s for s in map("".join, product("()", repeat=2 * n)) if well_formed(s))
    assert generate_parentheses(n) == every, f"n = {n}"

big = generate_parentheses(8)
assert len(set(big)) == 1430, "no string twice"
assert all(len(s) == 16 and well_formed(s) for s in big)
assert big == sorted(big), "in dictionary order"
first = generate_parentheses(3)
first.append("x")
assert generate_parentheses(3) == ["((()))", "(()())", "(())()", "()(())", "()()()"], "a new list each time"''',
    hints=[
        r'''List the 5 strings for `n = 3` by hand. What do they have in common that `"())("` does not? Read each string from the left: how many `)` have there been compared with `(`?''',
        r'''Build the string one character at a time. You can add `(` while fewer than `n` have been used. You can add `)` only while it would close an open one, that is while the `)` used so far are fewer than the `(` used. A string built by these two rules never needs to be thrown away.''',
        r'''Recurse with `(text, opens, closes)`. When `len(text) == 2 * n` record it. Add `(` first and `)` second, and the strings come out in dictionary order.''',
    ],
    solution=r'''def generate_parentheses(n):
    found = []

    def build(text, opens, closes):
        if len(text) == 2 * n:
            found.append(text)
            return
        if opens < n:
            build(text + "(", opens + 1, closes)
        if closes < opens:
            build(text + ")", opens, closes + 1)

    build("", 0, 0)
    return found''',
    explanation=r'''**The idea.** Build the string from the left, one character at a time. Two rules say when a character may be added: a `(` while fewer than `n` have been used, and a `)` only while there is an open parenthesis for it to close, that is while the number of `)` is less than the number of `(`. A string built by these rules can **always be completed**, so every branch of the recursion ends in a string: nothing is built and thrown away.

**Order.** The recursion adds `(` before `)`, and `(` comes before `)` in dictionary order, so the strings are found in order without sorting.

**How many.** The counts 1, 2, 5, 14, 42, 132, 429, 1,430 are the Catalan numbers. The recursion makes 3, 8, 22, 64, 196, 625, 2,055 and 6,917 calls for `n` from 1 to 8, where `4**n` strings of the right length would be 65,536 for `n = 8`.

**Checking it.** The tests compare the answer with trying every string of `2n` characters and keeping the well-formed ones, for `n` up to 5, and check the counts, the order and the shape of every string for `n` = 8.

**Complexity.** The work is proportional to the output: about `n` characters for each of the Catalan(n) strings. Mistakes to avoid: allowing `)` whenever `closes < n` (which builds `"())("`), adding `)` before `(` (the order is then wrong), and recording `text` after mutating a shared list instead of building new strings.''',
),
P(
    slug='letter-combinations', title='Letter Combinations of a Phone Number', topic='graphs-and-backtracking', difficulty='beginner', module=LECTURE,
    description='List every string that a string of keypad digits can spell: one letter for each digit, in order, decided digit by digit.',
    related=[
        {'slug': 'permutations', 'why': 'Another list built by a choice for each position.'},
        {'slug': 'subsets', 'why': 'The same choose and explore recursion with two choices at each step.'},
        {'slug': 'generate-parentheses', 'why': 'A choice at each position, with a rule that cuts some branches.'},
    ],
    statement=r'''On a phone keypad each digit from 2 to 9 stands for some letters: `2` is `abc`, `3` is `def`, `4` is `ghi`, `5` is `jkl`, `6` is `mno`, `7` is `pqrs`, `8` is `tuv` and `9` is `wxyz`. Write `letter_combinations(digits)` that returns every string that the digits could spell, taking one letter for each digit, in the order of the digits.

- `digits` is a string of the characters `2` to `9`, with `0 <= len(digits) <= 6`.
- Return the strings in dictionary order. For an empty `digits`, return an empty list.
- There are `3` or `4` letters on each key, so up to `4**6 = 4,096` strings.

**Examples**

```python
letter_combinations("23")
# ["ad", "ae", "af", "bd", "be", "bf",
#  "cd", "ce", "cf"]
letter_combinations("7")  # ["p", "q", "r", "s"]
letter_combinations("")  # []
```

For `"23"` the first letter comes from `abc` and the second from `def`: 3 × 3 = 9 strings.''',
    starter=r'''def letter_combinations(digits):
    """Return every string the digits could spell, in order."""
    ...''',
    tests=r'''from itertools import product

KEYPAD = {"2": "abc", "3": "def", "4": "ghi", "5": "jkl", "6": "mno", "7": "pqrs", "8": "tuv", "9": "wxyz"}

assert letter_combinations("23") == ["ad", "ae", "af", "bd", "be", "bf", "cd", "ce", "cf"]
assert letter_combinations("7") == ["p", "q", "r", "s"]
assert letter_combinations("") == []
assert letter_combinations("9") == ["w", "x", "y", "z"]
assert letter_combinations("22") == ["aa", "ab", "ac", "ba", "bb", "bc", "ca", "cb", "cc"]
assert letter_combinations("79")[0] == "pw" and letter_combinations("79")[-1] == "sz" and len(letter_combinations("79")) == 16
assert len(letter_combinations("234")) == 27
assert len(letter_combinations("777777")) == 4096


def by_product(digits):
    if not digits:
        return []
    return ["".join(p) for p in product(*[KEYPAD[d] for d in digits])]


seed = 4
for _ in range(120):
    digits = ""
    seed = (seed * 75 + 74) % 65537
    for _ in range(seed % 7):
        seed = (seed * 75 + 74) % 65537
        digits += "23456789"[seed % 8]
    assert letter_combinations(digits) == by_product(digits), f"{digits!r}"
every = letter_combinations("23456")
assert every == sorted(every) and len(set(every)) == len(every) == 243
a = letter_combinations("2")
a.append("x")
assert letter_combinations("2") == ["a", "b", "c"], "a new list each time"''',
    hints=[
        r'''Write the strings for `"23"` by hand. How many are there, and in what order did you write them?''',
        r'''Decide the letter for digit 0, then for digit 1, and so on. At each position every letter of that key is allowed, so nothing needs cutting. Use a recursion on the position `i` and the text built so far.''',
        r'''When `i == len(digits)` the text is complete: record it. Otherwise loop over the letters of `KEYS[digits[i]]` in order and recurse on `i + 1`. Return `[]` for an empty `digits`, not `[""]`.''',
    ],
    solution=r'''KEYS = {"2": "abc", "3": "def", "4": "ghi", "5": "jkl", "6": "mno",
        "7": "pqrs", "8": "tuv", "9": "wxyz"}


def letter_combinations(digits):
    if not digits:
        return []
    found = []

    def build(i, text):
        if i == len(digits):
            found.append(text)
            return
        for letter in KEYS[digits[i]]:
            build(i + 1, text + letter)

    build(0, "")
    return found''',
    explanation=r'''**The idea.** A string that the digits could spell takes one letter for each digit, so decide the letters one digit at a time: for digit `i` try every letter of its key, and recurse on the next digit. When every digit has a letter, the string is complete. The tree has as many levels as there are digits and 3 or 4 branches at each, so there are 3 or 4 to the power of the number of digits strings.

**Nothing to cut.** Every choice at every level is allowed, so this is the simplest backtracking problem: a choice for each position, no rule that rules a branch out. It is a good problem to get the shape of the recursion right before the ones that cut.

**The empty string.** With no digits there is nothing to spell, and the answer is `[]`, not `[""]`; a recursion that starts at position 0 with nothing to decide would return the empty string, so the case is handled first.

**Order.** Trying the letters of a key in order, and the digits left to right, gives the strings in dictionary order.

**Checking it.** The tests compare the answer with `itertools.product` over the keys for 120 random digit strings, and check the count of 4,096 for six sevens.

**Complexity.** The work is proportional to the output: up to `4**6` strings of up to 6 letters. Mistakes to avoid: returning `[""]` for an empty input, building the strings with a shared list and recording it without a copy, and using the digit `1` or `0`, which have no letters here.''',
),
P(
    slug='unique-permutations', title='Unique Permutations', topic='graphs-and-backtracking', difficulty='intermediate', module=LECTURE,
    description='List every different ordering of a list that may have repeated numbers, in order: fill the places one at a time, and never let an equal number jump the queue.',
    related=[
        {'slug': 'permutations', 'why': 'The same search for a list of different numbers.'},
        {'slug': 'subsets', 'why': 'Another list of choices, with a different shape.'},
        {'slug': 'combination-sum', 'why': 'Another search that must not list the same answer twice.'},
    ],
    statement=r'''You are given a list `a` of integers that may contain **repeated** values. Write `unique_permutations(a)` that returns every **different** ordering of its numbers, as a list of lists, in **dictionary order** (compare two orderings from the left, the smaller first number comes first).

- `1 <= len(a) <= 8` and `-10 <= a[i] <= 10`.
- Two orderings are the same if they have the same numbers in the same places, so `[1, 1, 2]` has 3 different orderings, not 6.
- Do not change `a`.
- Listing all `n!` orderings and removing the repeats is possible for small lists, but the number of repeats can be huge.

**Examples**

```python
unique_permutations([1, 1, 2])
# [[1, 1, 2], [1, 2, 1], [2, 1, 1]]
unique_permutations([2, 1])  # [[1, 2], [2, 1]]
unique_permutations([5])  # [[5]]
```

For `[1, 1, 2]` there are 3! = 6 orderings of the three positions, but only 3 different lists, because the two ones can swap without anyone noticing.''',
    starter=r'''def unique_permutations(a):
    """Return every different ordering of a, in order."""
    ...''',
    tests=r'''from itertools import permutations
from math import factorial

assert unique_permutations([1, 1, 2]) == [[1, 1, 2], [1, 2, 1], [2, 1, 1]]
assert unique_permutations([2, 1]) == [[1, 2], [2, 1]]
assert unique_permutations([5]) == [[5]]
assert unique_permutations([1, 1]) == [[1, 1]]
assert unique_permutations([2, 1, 2, 1]) == [[1, 1, 2, 2], [1, 2, 1, 2], [1, 2, 2, 1], [2, 1, 1, 2], [2, 1, 2, 1], [2, 2, 1, 1]]
assert unique_permutations([3, 1, 2]) == [[1, 2, 3], [1, 3, 2], [2, 1, 3], [2, 3, 1], [3, 1, 2], [3, 2, 1]]
assert unique_permutations([-1, 0, -1]) == [[-1, -1, 0], [-1, 0, -1], [0, -1, -1]]
assert len(unique_permutations([1, 1, 1, 1, 1, 1, 1, 1])) == 1
assert len(unique_permutations([1, 2, 3, 4, 5, 6, 7, 8])) == factorial(8)
assert len(unique_permutations([1, 1, 2, 2, 3, 3, 4, 4])) == factorial(8) // 16


def by_all_orderings(a):
    return [list(p) for p in sorted(set(permutations(a)))]


seed = 6
for _ in range(120):
    numbers = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(1 + seed % 6):
        seed = (seed * 75 + 74) % 65537
        numbers.append(seed % 4 - 1)
    assert unique_permutations(numbers) == by_all_orderings(numbers), f"{numbers}"
numbers = [2, 1, 2]
unique_permutations(numbers)
assert numbers == [2, 1, 2], "the list is left as it was"
first = unique_permutations([1, 2])
first.append([9])
assert unique_permutations([1, 2]) == [[1, 2], [2, 1]], "a new list each time"''',
    hints=[
        r'''List the 3 different orderings of `[1, 1, 2]` by hand. Why does the usual search for 6 list some of them twice?''',
        r'''Sort the numbers first, so equal numbers sit side by side. Fill the places one at a time with a number that has not been used yet, using a `used` list. Where does a repeat come from? From choosing the second `1` for a place when the first `1` is still unused.''',
        r'''Skip a number if it equals the one just before it in the sorted list and that one is **unused**: `if i > 0 and items[i] == items[i - 1] and not used[i - 1]: continue`. Equal numbers are then always used in their sorted order. Record a **copy** of the list when it is full.''',
    ],
    solution=r'''def unique_permutations(a):
    items = sorted(a)
    n = len(items)
    used = [False] * n
    taken = []
    found = []

    def build():
        if len(taken) == n:
            found.append(list(taken))
            return
        for i in range(n):
            if used[i]:
                continue
            if i > 0 and items[i] == items[i - 1] and not used[i - 1]:
                continue                  # an equal number goes first
            used[i] = True
            taken.append(items[i])
            build()
            taken.pop()
            used[i] = False

    build()
    return found''',
    explanation=r'''**The idea.** The search for permutations fills the places one at a time with a number not used yet. With repeated numbers it lists the same ordering more than once, because the two copies of a number can swap places. Fix the order of the copies: **equal numbers are used in their sorted order**, so the copy that comes first in the sorted list is always taken before the copy that comes after it.

**The skip.** After sorting, if `items[i] == items[i - 1]` and `used[i - 1]` is false, the earlier copy is still free, and taking this one would let a later copy jump the queue. Skipping it removes exactly the repeats and nothing else.

**Order.** The sorted list is tried from the smallest number up, so the orderings come out in dictionary order.

**How many.** The number of different orderings is `n!` divided by the product of `c!` for each repeated number that appears `c` times: 6 for `[1, 1, 2, 2]`, 90 for `[1, 1, 2, 2, 3, 3]`.

**Checking it.** The tests compare the answer with listing all `n!` orderings and removing the repeats for 120 small lists, and check the counts for 8 numbers.

**Complexity.** The work is proportional to the output, `n` numbers for each ordering. Mistakes to avoid: forgetting to sort, skipping on equal numbers without looking at `used[i - 1]` (which loses orderings), and recording the list without a copy. (The opposite test, skip when `used[i - 1]` is true, also gives the right lists, using equal numbers in reverse order, but most of its branches are dead ends.)''',
),
P(
    slug='palindrome-partitioning', title='Palindrome Partitioning', topic='graphs-and-backtracking', difficulty='intermediate', module=LECTURE,
    description='List every way to cut a string into pieces that are all palindromes: choose where the next piece ends, and only go on when the piece reads the same backwards.',
    related=[
        {'slug': 'valid-palindrome', 'why': 'The check for one piece.'},
        {'slug': 'longest-palindromic-substring', 'why': 'Another question about palindromes inside a string.'},
        {'slug': 'optimal-partitioning', 'why': 'Another problem about cutting something into two or more parts.'},
    ],
    statement=r'''You are given a string `s` of lowercase letters. Write `partition_palindromes(s)` that returns **every way to cut `s` into pieces that are all palindromes** (read the same backwards), as a list of lists of strings. The pieces of a way, joined, give `s` again.

- `1 <= len(s) <= 12`.
- Compare two ways from the left: the way whose first different piece is **shorter** comes first.
- A string of `n` letters has `2**(n - 1)` ways to cut it, and most of them have a piece that is not a palindrome.

**Examples**

```python
partition_palindromes("aab")
# [["a", "a", "b"], ["aa", "b"]]
partition_palindromes("aba")
# [["a", "b", "a"], ["aba"]]
partition_palindromes("ab")  # [["a", "b"]]
```

A single letter is a palindrome, so there is always at least the way that cuts every letter apart.''',
    starter=r'''def partition_palindromes(s):
    """Return every way to cut s into palindromes, in order."""
    ...''',
    tests=r'''assert partition_palindromes("aab") == [["a", "a", "b"], ["aa", "b"]]
assert partition_palindromes("aba") == [["a", "b", "a"], ["aba"]]
assert partition_palindromes("ab") == [["a", "b"]]
assert partition_palindromes("a") == [["a"]]
assert partition_palindromes("aa") == [["a", "a"], ["aa"]]
assert partition_palindromes("abc") == [["a", "b", "c"]]
assert partition_palindromes("aaa") == [["a", "a", "a"], ["a", "aa"], ["aa", "a"], ["aaa"]]
assert len(partition_palindromes("aaaaaaaaaaaa")) == 2048
assert partition_palindromes("abcdefghijkl") == [list("abcdefghijkl")]
assert len(partition_palindromes("abacabacabac")) == 39


def is_palindrome(p):
    return p == p[::-1]


def by_every_cut(s):
    n = len(s)
    found = []
    for mask in range(1 << (n - 1)):
        pieces = []
        start = 0
        for i in range(1, n + 1):
            if i == n or mask >> (i - 1) & 1:
                pieces.append(s[start:i])
                start = i
        if all(is_palindrome(p) for p in pieces):
            found.append(pieces)
    return sorted(found, key=lambda ways: [len(p) for p in ways])


seed = 8
for _ in range(150):
    seed = (seed * 75 + 74) % 65537
    text = ""
    for _ in range(1 + seed % 11):
        seed = (seed * 75 + 74) % 65537
        text += "abc"[seed % 3] if seed % 5 else "a"
    assert partition_palindromes(text) == by_every_cut(text), f"{text!r}"
for text in ["abababab", "aabbaabb", "racecar", "abcbabcba"]:
    assert partition_palindromes(text) == by_every_cut(text), text
first = partition_palindromes("aab")
first[0].append("x")
assert partition_palindromes("aab") == [["a", "a", "b"], ["aa", "b"]], "new lists each time"''',
    hints=[
        r'''Cut `"aab"` by hand in every way and mark the ways where every piece is a palindrome. Which cuts did you not even need to finish?''',
        r'''Choose where the next piece ends. From position `start`, try each end `end` from `start + 1` to the end of the string; the piece is `s[start:end]`. If it is not a palindrome, do not go on with it.''',
        r'''Recurse with `start` and the list of pieces so far. When `start == len(s)` record a **copy** of the pieces. Trying the shortest piece first gives the order the problem asks for.''',
    ],
    solution=r'''def partition_palindromes(s):
    found = []

    def build(start, pieces):
        if start == len(s):
            found.append(list(pieces))
            return
        for end in range(start + 1, len(s) + 1):
            piece = s[start:end]
            if piece == piece[::-1]:
                pieces.append(piece)
                build(end, pieces)
                pieces.pop()

    build(0, [])
    return found''',
    explanation=r'''**The idea.** A way to cut the string is a choice of where each piece ends. Choose the end of the first piece, then of the next, and so on until the whole string is used. A piece that is not a palindrome can never be part of an answer, so **do not go on from it**: that is the cut. For `"abcdefghijkl"` only the single letters are palindromes, so the search makes 13 calls where listing all 2,048 sets of cuts would not.

**The undo.** The list of pieces is changed and changed back (append before the call, `pop` after), and a copy is recorded when the string is used up.

**Order.** From each start the ends are tried in increasing order, so shorter first pieces come first, as the problem says.

**How many.** For a string of one repeated letter every cut is allowed, so there are `2**(n - 1)`: 2,048 for 12 letters. For a string with no palindrome longer than one letter there is exactly 1.

**Checking it.** The tests compare the answer with trying every set of cuts and keeping the ways whose pieces are all palindromes, for 150 small random strings and a few chosen ones.

**Complexity.** At most `2**(n - 1)` ways, each of up to `n` letters, and the palindrome test costs the length of the piece. Mistakes to avoid: recording `pieces` without a copy, forgetting the `pop`, and testing the whole rest of the string and not the piece.''',
),
P(
    slug='count-queens', title='Count the Queens', topic='graphs-and-backtracking', difficulty='intermediate', module=LECTURE,
    description='Count the ways to put n queens on an n by n board so that no two attack each other: one queen for each row, a column tried at a time, and no branch started on a square that is under attack.',
    related=[
        {'slug': 'permutations', 'why': 'Every placement without a shared column is an ordering of the columns.'},
        {'slug': 'subsets', 'why': 'The same choose, explore and undo recursion.'},
        {'slug': 'unique-permutations', 'why': 'Another search that is only fast because it cuts.'},
    ],
    statement=r'''A queen attacks every square in her row, in her column and on both of her diagonals. Write `count_queens(n)` that returns the number of ways to put `n` queens on an `n` by `n` board so that **no two queens attack each other**.

- `1 <= n <= 8`.
- Two placements are different if some queen is on a different square. Do not count rotations or reflections as the same.
- Trying every placement of `n` queens is hopeless: for `n = 8` there are 16,777,216 ways to choose a column for each row, and far more to choose squares.

**Examples**

```python
count_queens(1)  # 1
count_queens(2)  # 0
count_queens(4)  # 2
count_queens(6)  # 4
count_queens(8)  # 92
```

On a 4 by 4 board the two ways are the mirror images of each other: queens in the columns 2, 4, 1, 3 and in 3, 1, 4, 2 (counting from 1).''',
    starter=r'''def count_queens(n):
    """Return how many ways n queens attack no one."""
    ...''',
    tests=r'''from itertools import permutations

assert count_queens(1) == 1
assert count_queens(2) == 0
assert count_queens(3) == 0
assert count_queens(4) == 2
assert count_queens(5) == 10
assert count_queens(6) == 4
assert count_queens(7) == 40
assert count_queens(8) == 92


def by_orderings(n):
    count = 0
    for p in permutations(range(n)):
        if all(abs(p[i] - p[j]) != j - i for i in range(n) for j in range(i + 1, n)):
            count += 1
    return count


for n in range(1, 7):
    assert count_queens(n) == by_orderings(n), f"n = {n}"
assert [count_queens(n) for n in range(1, 9)] == [1, 0, 0, 2, 10, 4, 40, 92]''',
    hints=[
        r'''Two queens in the same row attack each other, so every row has exactly one queen. Put them in one row at a time, from the top. What do you have to remember about the queens already placed?''',
        r'''For the queen of row `r`, try each column `c`. A square is safe if no queen already placed is in column `c`, or on a diagonal: a queen at `(r2, c2)` attacks `(r, c)` on a diagonal when `abs(c - c2) == r - r2`. Only recurse on a safe square.''',
        r'''Keep a list `cols` where `cols[r]` is the column of the queen of row `r`. When `r == n` all the queens are placed: count 1. Add the queen before the recursive call and `pop` it after.''',
    ],
    solution=r'''def count_queens(n):
    cols = []
    count = 0

    def safe(r, c):
        return all(c != c2 and abs(c - c2) != r - r2
                   for r2, c2 in enumerate(cols))

    def place(r):
        nonlocal count
        if r == n:
            count += 1
            return
        for c in range(n):
            if safe(r, c):
                cols.append(c)
                place(r + 1)
                cols.pop()

    place(0)
    return count''',
    explanation=r'''**The idea.** One queen goes in each row, so the choice is only **which column** in each row. Place the queens from the top, and for each row try the columns from the left. A square is **safe** if no queen already placed is in its column or on one of its diagonals: a queen at `(r2, c2)` and a square at `(r, c)` are on a diagonal when `abs(c - c2) == r - r2`. Do not start a branch from an unsafe square: that is the cut, and it is what makes the search finish.

**How much it saves.** For `n = 8` the search makes 2,057 calls. Trying every way to choose a column for each row would look at 16,777,216 boards, and every ordering of the columns (no shared column) at 40,320.

**The undo.** `cols` is changed and changed back, as in the other searches of the lecture: append before the recursive call and `pop` after it.

**The counts.** 1, 0, 0, 2, 10, 4, 40, 92 for `n` from 1 to 8.

**Checking it.** The tests compare the count with trying every ordering of the columns and checking only the diagonals, for `n` up to 6, and check the values for 7 and 8.

**Complexity.** Exponential, but small for these boards. Mistakes to avoid: checking only columns and not diagonals, comparing `abs(c - c2)` with the wrong difference of rows, and counting a placement more than once by recording it when a row is full and again at the next level.''',
),
]
