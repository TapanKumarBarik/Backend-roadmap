# SDE Program, track 05, lecture 51 (Strings: Pattern Matching). The problem map sets six coding problems for this lecture's day (Day 52), all new: Smallest Prefix String, Closest Palindrome, Make String
# Palindrome (the lps array), CountA, Cyclic Permutations (the Z-array) and Period of a string (the lps array). The map gives a one-line description of each and not its statement, so the statements here are our
# own: Closest Palindrome asks whether the string can become a palindrome by changing exactly one letter, Cyclic Permutations counts the turns of B that equal A, and the period is the length of the shortest
# prefix that makes the whole string when it is written whole times. Every answer is checked against a slow version that tries everything on small inputs; the big inputs have answers that are worked out another way.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-05-07-strings-pattern-matching.py
LECTURE = 'sde-program/05-advanced-dsa-2/07-strings-pattern-matching/README.md'

PROBLEMS = [
P(
    slug='smallest-prefix-string', title='Smallest Prefix String', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Build the smallest string made of a non-empty prefix of A followed by a non-empty prefix of B: one letter of B, and as many letters of A as are smaller than it.',
    related=[
        {'slug': 'longest-common-prefix', 'why': 'Another question about the starts of strings.'},
        {'slug': 'closest-palindrome', 'why': 'Another string problem solved by looking at the places that decide the answer.'},
        {'slug': 'counta', 'why': 'Another string question where the answer comes from counting, not from trying every substring.'},
    ],
    statement=r'''Write `smallest_prefix_string(a, b)`. `a` and `b` are non-empty strings of lowercase letters. Return the **smallest** string (in dictionary order) of the form `a[:i] + b[:j]`, where `i` is at least 1 and at most `len(a)` and `j` is at least 1 and at most `len(b)`.

- `1 <= len(a), len(b) <= 10**5`.
- A shorter string is smaller than a longer one that starts with it: `"ab"` is smaller than `"abc"`.
- Building every pair takes up to 10**10 pairs. Aim for O(n).

**Examples**

```python
smallest_prefix_string("abba", "cdc")   # "abbac"
smallest_prefix_string("dba", "bcd")    # "db"
smallest_prefix_string("abb", "abz")    # "aa"
```''',
    starter=r'''def smallest_prefix_string(a, b):
    """The smallest a[:i] + b[:j], with i and j at least 1."""
    ...''',
    tests=r'''assert smallest_prefix_string("abba", "cdc") == "abbac"
assert smallest_prefix_string("dba", "bcd") == "db"
assert smallest_prefix_string("abb", "abz") == "aa"
assert smallest_prefix_string("a", "a") == "aa"
assert smallest_prefix_string("z", "a") == "za"
assert smallest_prefix_string("ab", "c") == "abc", "every letter of a is smaller"
assert smallest_prefix_string("ba", "b") == "bab", "a is smaller than b: take it"
assert smallest_prefix_string("bb", "b") == "bb", "an equal letter is not taken"
assert smallest_prefix_string("aab", "a") == "aa"
assert smallest_prefix_string("abcd", "bz") == "ab"


def slow(a, b):
    best = None
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            word = a[:i] + b[:j]
            if best is None or word < best:
                best = word
    return best


seed = 5
for _ in range(300):
    words = []
    for _ in range(2):
        seed = (seed * 75 + 74) % 65537
        size = 1 + seed % 7
        word = ""
        for _ in range(size):
            seed = (seed * 75 + 74) % 65537
            word += "abc"[seed % 3]
        words.append(word)
    assert smallest_prefix_string(*words) == slow(*words), f"{words}"

assert smallest_prefix_string("a" * 100000, "b" * 100000) == "a" * 100000 + "b"
assert smallest_prefix_string("b" * 100000, "a" * 100000) == "ba"
assert smallest_prefix_string("a" * 50000 + "c" * 50000, "b" * 10) == "a" * 50000 + "b"''',
    solution=r'''def smallest_prefix_string(a, b):
    i = 1
    while i < len(a) and a[i] < b[0]:
        i += 1
    return a[:i] + b[0]''',
    explanation=r'''**From b.** Any prefix of `b` longer than one letter only adds letters to the end, and a shorter string is smaller than a longer string that starts with it. So the best prefix of `b` is its **first letter**.

**From a.** Take the first letter of `a` (the prefix must not be empty). After that, taking the next letter `a[i]` makes the word start with `a[:i + 1]` instead of ending at `a[:i] + b[0]`. At place `i` the first word has `a[i]` and the second has `b[0]`. If `a[i] < b[0]` the first word is smaller, so take it and look at the next letter. If `a[i] > b[0]` it is bigger, so stop. If they are **equal**, the second word then ends one letter before the first would continue, and a shorter word that is a start of a longer one is smaller: stop. So the rule is `a[i] < b[0]`, strictly.

**Checking it.** The tests compare with building every pair for 300 random words of up to 7 letters, and use big words whose answer is known: 100,000 letters `a` and 100,000 letters `b` give all of `a` and one `b`.

**Complexity.** O(len(a)) time. Mistakes to avoid: `<=` instead of `<`, taking none of `a` (the prefix must be non-empty) and adding the whole of `b`.''',
    hints=[
        r'''Does a longer prefix of `b` ever help? Compare `x + "c"` with `x + "cd"`.''',
        r'''Take the first letter of `a` (it must not be empty), and add `b[0]`. When does taking one more letter of `a` make the word smaller?''',
        r'''Compare `a[i]` with `b[0]` at the place where the two words first differ. Take the letter only when it is strictly smaller.''',
    ],
),
P(
    slug='closest-palindrome', title='Closest Palindrome', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Say whether a string can become a palindrome by changing exactly one letter: count the pairs of places, mirrored from the two ends, that differ.',
    related=[
        {'slug': 'valid-palindrome', 'why': 'The same walk from the two ends, stopping at the first pair that differs.'},
        {'slug': 'check-palindrome-ii', 'why': 'Another question about palindromes: one answered by counting letters.'},
        {'slug': 'make-string-palindrome', 'why': 'The palindrome made by adding letters instead of changing one.'},
    ],
    statement=r'''Write `one_change_palindrome(s)`. Return `True` if you can make `s` a **palindrome** (reads the same forwards and backwards) by changing **exactly one** letter to a **different** letter, and `False` if not.

- `1 <= len(s) <= 10**5`, and `s` has only lowercase letters.
- A change that leaves a letter as it is does not count: you must really change one letter.
- Trying every place and every other letter takes up to 2.6 * 10**6 palindrome checks of 10**5 letters. Aim for O(n).

**Examples**

```python
one_change_palindrome("abca")   # True: change the last a to... or the c to b
one_change_palindrome("abba")   # False: any change breaks it
one_change_palindrome("aba")    # True: change the middle letter
```''',
    starter=r'''def one_change_palindrome(s):
    """True if changing exactly one letter can make s a palindrome."""
    ...''',
    tests=r'''assert one_change_palindrome("abca") is True
assert one_change_palindrome("abba") is False
assert one_change_palindrome("aba") is True
assert one_change_palindrome("a") is True, "one letter: change it to another letter"
assert one_change_palindrome("ab") is True
assert one_change_palindrome("aa") is False
assert one_change_palindrome("abcd") is False
assert one_change_palindrome("abcba") is True, "an odd palindrome: change the middle"
assert one_change_palindrome("abccba") is False, "an even palindrome"
assert one_change_palindrome("abcdba") is True


def slow(s):
    for i in range(len(s)):
        for letter in "abcdefghijklmnopqrstuvwxyz":
            if letter != s[i]:
                t = s[:i] + letter + s[i + 1:]
                if t == t[::-1]:
                    return True
    return False


seed = 5
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    size = 1 + seed % 8
    word = ""
    for _ in range(size):
        seed = (seed * 75 + 74) % 65537
        word += "abc"[seed % 3]
    assert one_change_palindrome(word) is slow(word), word

assert one_change_palindrome("a" * 100000) is False
assert one_change_palindrome("a" * 99999) is True
assert one_change_palindrome("a" * 49999 + "b" + "a" * 50000) is True
assert one_change_palindrome("a" * 49999 + "bc" + "a" * 49999) is True
assert one_change_palindrome("ab" * 50000) is False''',
    solution=r'''def one_change_palindrome(s):
    n = len(s)
    differ = 0
    for i in range(n // 2):
        if s[i] != s[n - 1 - i]:
            differ += 1
    return differ == 1 or (differ == 0 and n % 2 == 1)''',
    explanation=r'''**Pairs.** A palindrome has `s[i] == s[n - 1 - i]` for every place. Count the pairs of mirrored places `(i, n - 1 - i)` that **differ**. One change touches one letter, so it can mend at most one pair.

**Three cases.** If exactly **one** pair differs, change either letter of that pair to the other: a palindrome. If **more** than one pair differs, one change cannot mend them. If **no** pair differs, the string is already a palindrome, and a change must really change a letter: for an **odd** length the middle letter is in no pair, so changing it keeps the string a palindrome; for an **even** length every letter is in a pair, and any change breaks it.

**Checking it.** The tests compare with trying every place and every other letter (300 random words of up to 8 letters), and use words of 100,000 letters: all `a` is an even palindrome (False), 99,999 letters `a` is an odd one (True).

**Complexity.** O(n) time, O(1) memory. Mistakes to avoid: forgetting the middle letter of an odd palindrome, answering True for an even palindrome, and counting each pair twice.''',
    hints=[
        r'''Look at the pairs of places that must be equal in a palindrome: the first and the last, the second and the one before the last. How many pairs differ?''',
        r'''One change mends at most one pair. What do you answer for 0 differing pairs, for 1, and for 2 or more?''',
        r'''For 0 differing pairs the string is a palindrome already: a change must really change a letter, so it only works when there is a middle letter (an odd length).''',
    ],
),
P(
    slug='make-string-palindrome', title='Make String Palindrome', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Find the fewest letters to add in front of a string to make it a palindrome: the longest palindromic prefix is the last lps value of the string, a separator and its reverse.',
    related=[
        {'slug': 'period-of-a-string', 'why': 'The same lps array, used for the shortest block that repeats.'},
        {'slug': 'cyclic-permutations', 'why': 'Another pattern-matching problem for a linear-time search.'},
        {'slug': 'longest-palindromic-substring', 'why': 'The longest palindrome anywhere in the string, grown from the centres.'},
    ],
    statement=r'''Write `letters_to_add(s)`. Return the **smallest number of letters** you must add **at the front** of `s` to make it a palindrome.

- `1 <= len(s) <= 10**5`, and `s` has only lowercase letters.
- The letters you add can be any letters. A string that is a palindrome already needs 0.
- Trying every prefix and checking it takes up to 5 * 10**9 steps. Aim for O(n).

**Examples**

```python
letters_to_add("abc")        # 2: "cbabc"
letters_to_add("aacecaaa")   # 1: "aaacecaaa"
letters_to_add("aba")        # 0
```''',
    starter=r'''def letters_to_add(s):
    """The fewest letters to add at the front to make s a palindrome."""
    ...''',
    tests=r'''assert letters_to_add("abc") == 2
assert letters_to_add("aacecaaa") == 1
assert letters_to_add("aba") == 0
assert letters_to_add("a") == 0
assert letters_to_add("ab") == 1
assert letters_to_add("aa") == 0
assert letters_to_add("abcd") == 3
assert letters_to_add("aabaaab") == 2, "the longest palindromic prefix is aabaa"
assert letters_to_add("abab") == 1, "the longest palindromic prefix is aba"
assert letters_to_add("aaabaabaa") == 6, "the border must fall back more than once"


def slow(s):
    for size in range(len(s), 0, -1):
        if s[:size] == s[:size][::-1]:
            return len(s) - size


seed = 5
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    size = 1 + seed % 12
    word = ""
    for _ in range(size):
        seed = (seed * 75 + 74) % 65537
        word += "ab"[seed % 2]
    assert letters_to_add(word) == slow(word), word

assert letters_to_add("a" * 100000) == 0
assert letters_to_add("a" * 99999 + "b") == 1
assert letters_to_add("ab" * 49999 + "c") == 2
assert letters_to_add("b" + "a" * 99999) == 99999
assert letters_to_add("abcde" * 20000) == 99999, "only the first letter is a palindrome"''',
    solution=r'''def letters_to_add(s):
    t = s + "#" + s[::-1]
    lps = [0] * len(t)
    k = 0
    for i in range(1, len(t)):
        while k > 0 and t[i] != t[k]:
            k = lps[k - 1]
        if t[i] == t[k]:
            k += 1
        lps[i] = k
    return len(s) - lps[-1]''',
    explanation=r'''**The idea.** The letters added at the front are the reverse of the part of `s` that is **not** in the longest palindromic **prefix**. So the answer is `len(s)` minus the length of the longest prefix of `s` that is a palindrome.

**Finding that prefix.** A prefix of `s` is a palindrome when it equals its own reverse. Write `t = s + "#" + reverse(s)`. The reverse of a prefix of `s` is a **suffix** of `reverse(s)`, and so a suffix of `t`. So the longest prefix of `s` that is also a suffix of `t`, which is what the last value of the **lps array** of `t` says, is the longest palindromic prefix. The `#` (a letter that is not in `s`) stops the border from being longer than `s`.

**The lps array.** `lps[i]` is the length of the longest proper prefix of `t[:i + 1]` that is also its suffix. It is built in O(n): when the next letter does not extend the border of length `k`, fall back to the next shorter border, `lps[k - 1]`.

**Checking it.** The tests compare with trying every prefix (300 random words of up to 12 letters), and use words of 100,000 letters with known answers: `"ab" * 49999 + "c"` has the palindromic prefix `"ab" * 49999 + "a"` minus its last letter, so 2.

**Complexity.** O(n) time and memory. Mistakes to avoid: no separator (the border can run over the join), falling back only once instead of in a loop, and returning the border length instead of `len(s)` minus it.''',
    hints=[
        r'''Which letters have to be added? If the longest palindrome that starts at the front has length `L`, what is added?''',
        r'''Reading `s + "#" + reverse(s)`, a prefix of `s` that is a palindrome is also a suffix of this string. Which array tells the longest prefix that is also a suffix?''',
        r'''Build the lps array of `s + "#" + reverse(s)`. The answer is `len(s)` minus its last value.''',
    ],
),
P(
    slug='counta', title='CountA', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Count the substrings of a string that start and end with the letter a: with k letters a, every pair of them, and every single a, gives one.',
    related=[
        {'slug': 'smallest-prefix-string', 'why': 'Another string question answered by looking at a few letters, not at every substring.'},
        {'slug': 'substring-remainder-queries', 'why': 'Another count over the substrings of a string.'},
        {'slug': 'closest-palindrome', 'why': 'A string question answered by counting what differs.'},
    ],
    statement=r'''Write `count_a(s)`. Return how many **substrings** of `s` start with the letter `"a"` and end with the letter `"a"`.

- A substring is a run of neighbouring letters, counted by its **place**: the same text at two places counts twice. A single `"a"` is a substring that starts and ends with `"a"`.
- `0 <= len(s) <= 10**5`, and `s` has only lowercase letters.
- Looking at every substring takes about 5 * 10**9 looks. Aim for O(n).

**Examples**

```python
count_a("abaca")   # 6: a, a, a, aba, aca, abaca
count_a("bcd")     # 0
count_a("aa")      # 3: a, a, aa
```''',
    starter=r'''def count_a(s):
    """The number of substrings that start and end with a."""
    ...''',
    tests=r'''assert count_a("abaca") == 6
assert count_a("bcd") == 0
assert count_a("aa") == 3
assert count_a("") == 0
assert count_a("a") == 1
assert count_a("b") == 0
assert count_a("aaa") == 6
assert count_a("abababa") == 10


def slow(s):
    count = 0
    for i in range(len(s)):
        for j in range(i, len(s)):
            if s[i] == "a" and s[j] == "a":
                count += 1
    return count


seed = 5
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    size = seed % 14
    word = ""
    for _ in range(size):
        seed = (seed * 75 + 74) % 65537
        word += "abc"[seed % 3]
    assert count_a(word) == slow(word), word

assert count_a("a" * 100000) == 5000050000
assert count_a("b" * 100000) == 0
assert count_a("ab" * 50000) == 50000 * 50001 // 2''',
    solution=r'''def count_a(s):
    k = s.count("a")
    return k * (k + 1) // 2''',
    explanation=r'''**The idea.** A substring that starts and ends with `"a"` is fixed by the **place of its first `a`** and the **place of its last `a`**, with the first place not after the last. If `s` has `k` letters `a`, a substring starting and ending with `"a"` is either one `a` alone (`k` of them) or a pair of two different `a`s, one for each end (`k * (k - 1) / 2` of them).

**The total.** `k + k * (k - 1) / 2 = k * (k + 1) / 2`. Only the number of `a`s matters, not where they are.

**Checking it.** The tests compare with trying every start and end (300 random words), and use 100,000 letters `a`, which give `100000 * 100001 / 2 = 5,000,050,000` (more than 2³², which is fine in Python).

**Complexity.** O(n) time. Mistakes to avoid: counting only the pairs (and forgetting the single `a`), and `k * k`, which counts each pair twice.''',
    hints=[
        r'''Which two letters decide a substring that starts and ends with a?''',
        r'''Count the letters `a`. How many substrings start and end at the same `a`? How many choose two different `a`s?''',
        r'''The answer is `k + k * (k - 1) / 2`, which is `k * (k + 1) / 2`.''',
    ],
),
P(
    slug='cyclic-permutations', title='Cyclic Permutations', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Count how many of the turns of one binary string equal another: the turns of B are the windows of B written twice, found with the Z-array of A, a separator and B twice.',
    related=[
        {'slug': 'period-of-a-string', 'why': 'A string that repeats has turns that equal it: the period says how many.'},
        {'slug': 'make-string-palindrome', 'why': 'Another pattern-matching problem for a linear-time search.'},
        {'slug': 'find-all-anagrams', 'why': 'Another search for a pattern in a text, with letter counts.'},
    ],
    statement=r'''Write `count_turns(a, b)`. `a` and `b` are binary strings (only `"0"` and `"1"`) of the **same length** `n`. A **turn** of `b` by `i` places (`0 <= i < n`) moves its first `i` letters to the end: `b[i:] + b[:i]`. Return how many turns `i` of `b` are equal to `a`.

- `1 <= n <= 50000`.
- Turns by different `i` are counted separately, even when they give the same string.
- Writing all `n` turns takes about 2.5 * 10**9 letters. Aim for O(n).

**Examples**

```python
count_turns("1001", "0110")   # 1: the turn by 2
count_turns("0101", "0101")   # 2: the turns by 0 and 2
count_turns("10", "11")       # 0
```''',
    starter=r'''def count_turns(a, b):
    """How many turns of b equal a."""
    ...''',
    tests=r'''assert count_turns("1001", "0110") == 1
assert count_turns("0101", "0101") == 2
assert count_turns("10", "11") == 0
assert count_turns("1", "1") == 1
assert count_turns("1", "0") == 0
assert count_turns("11", "11") == 2
assert count_turns("1010", "0101") == 2
assert count_turns("001", "100") == 1
assert count_turns("0000", "0000") == 4


def slow(a, b):
    return sum(1 for i in range(len(b)) if b[i:] + b[:i] == a)


seed = 5
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    n = 1 + seed % 10
    a = b = ""
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        a += "01"[seed % 2]
        seed = (seed * 75 + 74) % 65537
        b += "01"[seed % 2]
    assert count_turns(a, b) == slow(a, b), f"{a} {b}"

alt = "01" * 25000
assert count_turns(alt, alt) == 25000
assert count_turns(alt, "10" * 25000) == 25000
assert count_turns("0" * 50000, "0" * 50000) == 50000
assert count_turns("0" * 49999 + "1", "1" + "0" * 49999) == 1
assert count_turns("1" + "0" * 49999, "0" * 50000) == 0''',
    solution=r'''def count_turns(a, b):
    n = len(a)
    s = a + "#" + b + b
    z = [0] * len(s)
    z[0] = len(s)
    l = r = 0
    for i in range(1, len(s)):
        k = min(r - i, z[i - l]) if i < r else 0
        while i + k < len(s) and s[k] == s[i + k]:
            k += 1
        z[i] = k
        if i + k > r:
            l, r = i, i + k
    count = 0
    for i in range(n):
        if z[n + 1 + i] == n:
            count += 1
    return count''',
    explanation=r'''**The turns as windows.** Write `b` twice: `b + b`. Its window of length `n` that starts at place `i` (for `0 <= i < n`) is exactly the turn `b[i:] + b[:i]`. So the question is how many starts `i` in the first `n` places of `b + b` have `a` written there.

**The Z-array.** For the string `s = a + "#" + b + b`, `z[k]` is the length of the longest common start of `s` and `s[k:]`. The window starting at place `i` of `b + b` is at place `n + 1 + i` of `s`, and it equals `a` exactly when `z[n + 1 + i] == n`. The `#`, a letter that is not in `a` or `b`, stops any match from running on.

**Building z in O(n).** Keep the box `[l, r)`, the furthest stretch found to be a copy of the start. A place inside the box is a copy of a place whose answer is known, so it starts at `min(r - i, z[i - l])` and only compares letters beyond the box.

**Checking it.** The tests compare with writing every turn (300 random pairs of up to 10 letters), and use strings of 50,000 letters: `"01"` repeated against itself has 25,000 equal turns, and a single 1 moved to the front has exactly one.

**Complexity.** O(n) time and memory for a string of 3n + 1 letters. Mistakes to avoid: counting the turn by `n` as well (`i` goes up to `n - 1`), no separator, and forgetting that a repeating string has several equal turns.''',
    hints=[
        r'''Which string contains every turn of `b` as a window of length `n`?''',
        r'''In `b + b`, the window starting at `i` is the turn by `i` places. How can you find where `a` occurs in a text in O(n)?''',
        r'''Build the Z-array of `a + "#" + b + b`. Count the starts `i` from 0 to `n - 1` where the z value at place `n + 1 + i` is `n`.''',
    ],
),
P(
    slug='period-of-a-string', title='Period of a string', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Find the length of the shortest prefix that makes the whole string when written whole times: n minus the last lps value when it divides n, and n otherwise.',
    related=[
        {'slug': 'make-string-palindrome', 'why': 'The same lps array, used for the longest palindromic prefix.'},
        {'slug': 'replicating-substring', 'why': 'Letters that can be rearranged into copies of one block, counted by letter.'},
        {'slug': 'cyclic-permutations', 'why': 'A string with a period shorter than its length has several equal turns.'},
    ],
    statement=r'''Write `smallest_period(s)`. The **period** of `s` is the length `p` of a prefix `s[:p]` such that `s` is that prefix written **a whole number of times** (`p` divides `len(s)`). Return the **smallest** such `p`.

- `1 <= len(s) <= 10**5`, and `s` has only lowercase letters.
- The whole string is always a block of itself (`p = len(s)`), so there is always an answer.
- Trying every `p` and building the string again takes up to 10**10 steps. Aim for O(n).

**Examples**

```python
smallest_period("abcabcabc")   # 3
smallest_period("abcab")       # 5: abcab is not a whole number of blocks
smallest_period("aaaa")        # 1
```''',
    starter=r'''def smallest_period(s):
    """The length of the shortest prefix that makes s when written whole times."""
    ...''',
    tests=r'''assert smallest_period("abcabcabc") == 3
assert smallest_period("abcab") == 5
assert smallest_period("aaaa") == 1
assert smallest_period("a") == 1
assert smallest_period("ab") == 2
assert smallest_period("abab") == 2
assert smallest_period("ababab") == 2
assert smallest_period("aabaab") == 3
assert smallest_period("aabaa") == 5, "aabaa has the border aa but 3 does not divide 5"


def slow(s):
    for p in range(1, len(s) + 1):
        if len(s) % p == 0 and s[:p] * (len(s) // p) == s:
            return p


seed = 5
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    size = 1 + seed % 12
    word = ""
    for _ in range(size):
        seed = (seed * 75 + 74) % 65537
        word += "ab"[seed % 2]
    assert smallest_period(word) == slow(word), word
    block = word[:1 + seed % 4]
    word = block * (1 + seed % 5)
    assert smallest_period(word) == slow(word), word

assert smallest_period("a" * 100000) == 1
assert smallest_period("ab" * 50000) == 2
assert smallest_period("abcdefghij" * 10000) == 10
assert smallest_period("a" * 99999 + "b") == 100000
assert smallest_period("abc" * 33333 + "a") == 100000''',
    solution=r'''def smallest_period(s):
    n = len(s)
    lps = [0] * n
    k = 0
    for i in range(1, n):
        while k > 0 and s[i] != s[k]:
            k = lps[k - 1]
        if s[i] == s[k]:
            k += 1
        lps[i] = k
    p = n - lps[-1]
    return p if n % p == 0 else n''',
    explanation=r'''**The border.** A string `s` of length `n` with a **border** of length `b` (a prefix that is also a suffix) repeats with the block `n - b`: the letters of `s` are copies of the letters `n - b` places before. The **longest** border, which is the last value of the lps array, gives the **shortest** block `p = n - lps[n - 1]`.

**Whole blocks.** The block `p` makes the whole string only if it fits a **whole** number of times: `n % p == 0`. If it does not (`"aabaa"` has the border `"aa"`, so `p = 3`, and 3 does not divide 5), no block works but the whole string. The reason: if a shorter block `q` that divides `n` made the whole string (`q < n`, so `q <= n / 2`), then `p <= q` and `p + q <= n`, and a known result (Fine and Wilf) says the string then also repeats with block `gcd(p, q)`. As `p` is the shortest, `gcd(p, q) = p`, so `p` divides `q` and so `n`. So if `p` does not divide `n`, no block shorter than `n` works and the answer is `n`.

**The lps array.** `lps[i]` is the length of the longest proper prefix of `s[:i + 1]` that is also its suffix; it is built in O(n) by falling back to shorter borders when the next letter does not extend the current one.

**Checking it.** The tests compare with trying every `p` and building the string again (300 random words, and words made by repeating a block), and use words of 100,000 letters with known answers: `"abc" * 33333 + "a"` has the border `"abc" * 33332 + "a"`, so `p = 3`, but 3 does not divide 100,000: the answer is the whole length, 100,000.

**Complexity.** O(n) time and memory. Mistakes to avoid: not checking that `p` divides `n`, using the first border instead of the longest, and a loop that falls back once instead of until the letters match.''',
    hints=[
        r'''If a prefix of `s` is also a suffix (a border of length `b`), how long is a block that `s` repeats?''',
        r'''Build the lps array. The longest border is its last value, so the shortest block is `n - lps[n - 1]`.''',
        r'''The block must fit a whole number of times: check that `n % p == 0`, otherwise the answer is `n`.''',
    ],
),
]
