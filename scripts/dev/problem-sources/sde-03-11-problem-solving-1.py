# SDE Program, track 03, lecture 27 (Problem Solving 1). The problem map sets five coding problems for this lecture's day (Day 28): Is Dictionary? is already on the site, and the others follow the
# map's one-line descriptions: Anagrams (group the positions of the words that are anagrams of each other), Replicating Substring (can the letters be rearranged into B copies of one
# string), Permutations of A in B (count the windows of B that are permutations of A) and Odds Removed (take the odd numbers out of a list in place). One more is our own addition:
# counting the pairs of anagrams. Every answer is checked against a slow version on small inputs, and the big inputs against a second, different method.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-03-11-problem-solving-1.py
LECTURE = 'sde-program/03-problem-solving-foundations-2/11-problem-solving-1/README.md'

PROBLEMS = [
P(
    slug='anagrams', title='Anagrams', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Group the positions of the words that are anagrams of each other: give every word a signature that anagrams share, and collect the positions by signature.',
    related=[
        {'slug': 'group-anagrams', 'why': 'The same grouping, returning the words and not their positions.'},
        {'slug': 'valid-anagram', 'why': 'The question for one pair of words.'},
        {'slug': 'anagram-pairs', 'why': 'The same signatures, counting the pairs instead of listing the groups.'},
    ],
    statement=r'''You are given a list `words` of lowercase words (a word may be empty). Two words are **anagrams** when they have the same letters the same number of times. Write `group_anagram_indices(words)` that returns the groups of **positions** of words that are anagrams of each other, as a list of lists.

- Inside a group, the positions are in increasing order.
- The groups are ordered by their smallest position.
- Every position is in exactly one group. A word that has no anagram is a group of one.
- `1 <= len(words) <= 50_000` and every word has up to 20 letters.
- Comparing every pair of words is about a billion steps for the largest lists.

**Examples**

```python
w = ["listen", "silent", "enlist", "google",
     "gogole", "cat", "act", "tac", "dog"]
group_anagram_indices(w)
# [[0, 1, 2], [3, 4], [5, 6, 7], [8]]
group_anagram_indices(["a", "b", "a"])
# [[0, 2], [1]]
```

In the first list `listen`, `silent` and `enlist` use the same letters, so their positions 0, 1 and 2 are one group.''',
    starter=r'''def group_anagram_indices(words):
    """Return the groups of positions of anagram words."""
    ...''',
    tests=r'''assert group_anagram_indices(["listen", "silent", "enlist", "google", "gogole", "cat", "act", "tac", "dog"]) == [[0, 1, 2], [3, 4], [5, 6, 7], [8]]
assert group_anagram_indices(["a", "b", "a"]) == [[0, 2], [1]]
assert group_anagram_indices(["abc"]) == [[0]]
assert group_anagram_indices(["", "", "a"]) == [[0, 1], [2]]
assert group_anagram_indices(["ab", "ba", "ab"]) == [[0, 1, 2]]
assert group_anagram_indices(["aab", "aba", "abb", "bba"]) == [[0, 1], [2, 3]]
assert group_anagram_indices(["ab", "abb"]) == [[0], [1]], "the same letters are not enough: the counts matter"
assert group_anagram_indices(["abc", "abd"]) == [[0], [1]]
assert group_anagram_indices(["b", "a"]) == [[0], [1]], "groups are ordered by their first position, not by their letters"
assert group_anagram_indices(["zz", "a", "zz", "a", "az"]) == [[0, 2], [1, 3], [4]]


def slow(words):
    n = len(words)
    done = [False] * n
    found = []
    for i in range(n):
        if not done[i]:
            same = [j for j in range(i, n) if sorted(words[j]) == sorted(words[i])]
            for j in same:
                done[j] = True
            found.append(same)
    return found


seed = 3
for _ in range(200):
    words = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(1 + seed % 9):
        word = ""
        for _ in range(seed % 5):
            seed = (seed * 75 + 74) % 65537
            word += "abc"[seed % 3]
        seed = (seed * 75 + 74) % 65537
        words.append(word)
    assert group_anagram_indices(words) == slow(words), f"{words}"


def by_counts(words):
    groups = {}
    for i, word in enumerate(words):
        counts = [0] * 26
        for ch in word:
            counts[ord(ch) - 97] += 1
        groups.setdefault(tuple(counts), []).append(i)
    return list(groups.values())


big = []
for _ in range(20000):
    word = ""
    for _ in range(6):
        seed = (seed * 75 + 74) % 65537
        word += "abcde"[seed % 5]
    big.append(word)
result = group_anagram_indices(big)
assert result == by_counts(big)
assert sum(map(len, result)) == 20000
assert group_anagram_indices(["ab", "ba"] * 10000) == [list(range(0, 20000))]
w = ["ba", "ab"]
group_anagram_indices(w)
assert w == ["ba", "ab"], "the list is left as it was"''',
    hints=[
        r'''Work out `["listen", "silent", "enlist"]` by hand. What do the three words have in common that you could write down for each word on its own?''',
        r'''Give each word a **signature** that is the same for all its anagrams, for example its letters in sorted order. Then two words are anagrams exactly when their signatures are equal.''',
        r'''Keep a dict from a signature to the list of positions that have it. Visit the words in order, so each list is in increasing order, and a dict keeps the order in which its keys first appeared, which is the order of the groups.''',
    ],
    solution=r'''def group_anagram_indices(words):
    groups = {}
    for i, word in enumerate(words):
        signature = "".join(sorted(word))
        groups.setdefault(signature, []).append(i)
    return list(groups.values())''',
    explanation=r'''**The idea.** Two words are anagrams exactly when they have the same letters with the same counts, so if every word is given a **signature** that depends only on those counts, anagrams are the words with equal signatures. The letters of the word in sorted order are such a signature: `"listen"` and `"silent"` both become `"eilnst"`.

**Grouping.** A dict from signature to a list of positions does the rest. Visiting the words in order puts the positions of a group in increasing order, and a Python dict remembers the order in which its keys first appeared, so the groups come out ordered by their smallest position without any sorting.

**Why not compare pairs.** Asking about every pair of words is `n * (n - 1) / 2` comparisons, about 1.25 billion for 50,000 words. The signatures make it one pass.

**Checking it.** The tests compare the answer with the pair-by-pair method on 200 small lists, and with a different signature (the 26 letter counts) on 20,000 words.

**Complexity.** O(total letters x log of the word length) for sorting each word, or O(total letters) with counts as the signature; O(n) extra memory. Mistakes to avoid: a signature that forgets the counts (a set of the letters, so `"ab"` and `"abb"` meet), and returning the groups ordered by their letters and not their first position.''',
),
P(
    slug='replicating-substring', title='Replicating Substring', topic='strings-and-parsing', difficulty='beginner', module=LECTURE,
    description='Can the letters of a string be rearranged into B copies of one string? Count the letters: it is possible exactly when every count divides by B.',
    related=[
        {'slug': 'valid-anagram', 'why': 'Another question that is answered by comparing letter counts.'},
        {'slug': 'anagrams', 'why': 'Letter counts as the thing that anagrams share.'},
        {'slug': 'permutations-of-a-in-b', 'why': 'Letter counts kept for a window.'},
    ],
    statement=r'''You are given a string `s` of lowercase letters and a whole number `b`. Write `can_replicate(s, b)` that returns `True` when the letters of `s` can be rearranged into **`b` copies of one string** `t` (so the rearranged string is `t` written `b` times in a row), and `False` when they cannot.

- `1 <= len(s) <= 10**5` and `1 <= b <= 10**5`.
- You may rearrange the letters of `s` in any way, but you must use every letter exactly once.
- Trying every rearrangement is far too slow: 100,000 letters have more arrangements than any computer could count.

**Examples**

```python
can_replicate("aabb", 2)  # True ("abab")
can_replicate("aabbb", 2)  # False
can_replicate("abcabc", 3)  # False
can_replicate("aaaaaa", 3)  # True ("aa" x 3)
```

`"aabb"` becomes `"abab"`, which is `"ab"` twice. In `"aabbb"` there are three `b` letters, and three cannot be shared between two equal copies.''',
    starter=r'''def can_replicate(s, b):
    """True if the letters of s make b copies of one string."""
    ...''',
    tests=r'''from itertools import product

assert can_replicate("aabb", 2) is True
assert can_replicate("aabbb", 2) is False
assert can_replicate("abcabc", 3) is False
assert can_replicate("abcabc", 2) is True
assert can_replicate("aaaaaa", 3) is True
assert can_replicate("ab", 1) is True
assert can_replicate("ab", 3) is False
assert can_replicate("a", 1) is True
assert can_replicate("a", 2) is False
assert can_replicate("aabbcc", 2) is True
assert can_replicate("aabbcc", 3) is False
assert can_replicate("aaabbb", 3) is True
assert can_replicate("abab", 4) is False, "four copies of a one-letter string need four a's"
assert can_replicate("aaaa", 4) is True


def by_trying_every_t(s, b):
    n = len(s)
    if n % b:
        return False
    letters = sorted(set(s))
    return any(sorted(t * b) == sorted(s) for t in map("".join, product(letters, repeat=n // b)))


for size in range(1, 6):
    for letters in product("abc", repeat=size):
        text = "".join(letters)
        for b in range(1, 5):
            assert can_replicate(text, b) == by_trying_every_t(text, b), f"{text}, {b}"

big = "ab" * 50000
for b, expected in [(1, True), (2, True), (3, False), (4, True), (5, True), (6, False), (50000, True), (100000, False)]:
    assert can_replicate(big, b) is expected, f"ab * 50000, b = {b}"
assert can_replicate("a" * 100000, 100000) is True
assert can_replicate("a" * 99999, 100000) is False
assert can_replicate("a" * 99999 + "b", 3) is False, "b appears once, which three copies cannot share"
assert can_replicate("abcdefghijklmnopqrstuvwxyz" * 3846, 3846) is True
assert can_replicate("abcdefghijklmnopqrstuvwxyz" * 3846, 7) is False
text = "aabb"
can_replicate(text, 2)
assert text == "aabb"
assert isinstance(can_replicate("a", 1), bool)''',
    hints=[
        r'''Try `"aabb"` with `b = 2`: what string `t` written twice uses the letters? Then try `"aabbb"`. What stops it?''',
        r'''If `s` is `b` copies of `t`, then each letter appears in `s` exactly `b` times as often as in `t`. So what must be true about the count of every letter in `s`?''',
        r'''Every count must divide by `b`. And that is enough: take each letter `count // b` times to make `t`, and `b` copies of `t` use up `s`. Count the letters with a dict and check `count % b == 0` for all of them.''',
    ],
    solution=r'''def can_replicate(s, b):
    counts = {}
    for ch in s:
        counts[ch] = counts.get(ch, 0) + 1
    return all(c % b == 0 for c in counts.values())''',
    explanation=r'''**The idea.** Suppose the rearranged string is `t` written `b` times. Each letter then appears in it exactly `b` times as often as it does in `t`, so **every letter count of `s` is a multiple of `b`**. The other direction works too: if every count divides by `b`, let `t` hold each letter `count // b` times; writing `t` `b` times uses every letter of `s` exactly. So the answer is "every count divides by `b`", and the order of the letters never matters.

**Length.** `len(s)` divides by `b` automatically: it is the sum of the counts, each a multiple of `b`. A `b` bigger than a count makes that count fail, so a `b` above the length is always `False`.

**Checking it.** The tests compare the answer with trying every string `t` of the right length for all strings over `abc` of up to 5 letters and `b` from 1 to 4, and use long strings whose answers follow from the counts.

**Complexity.** O(n) time to count, O(1) memory for 26 letters. Mistakes to avoid: checking only that the length divides by `b` (`"abcabc"` has length 6 and cannot be split into 3 equal copies), checking only that the number of different letters divides, and trying to build the arrangement.''',
),
P(
    slug='permutations-of-a-in-b', title='Permutations of A in B', topic='two-pointers-and-sliding-window', difficulty='intermediate', module=LECTURE,
    description='Count the substrings of B that are permutations of A: slide a window of the length of A along B, adding the letter that enters and removing the one that leaves, and compare the letter counts.',
    related=[
        {'slug': 'find-all-anagrams', 'why': 'The same windows, returning where each one starts.'},
        {'slug': 'minimum-window-substring', 'why': 'A window with letter counts, the other way round: the shortest one that has enough.'},
        {'slug': 'anagrams', 'why': 'Letter counts as what anagrams have in common.'},
    ],
    statement=r'''You are given two strings `a` and `b` of lowercase letters. A **permutation** of `a` is any rearrangement of its letters. Write `count_permutations(a, b)` that returns how many **substrings** of `b` (runs of neighbouring letters, counted by their position) are a permutation of `a`.

- `1 <= len(a) <= 10**5` and `1 <= len(b) <= 10**5`. If `a` is longer than `b` the answer is 0.
- Substrings are counted by position: the string `"aa"` has two substrings `"a"`, so `count_permutations("a", "aa")` is 2.
- Sorting every window is `O(n * k log k)`, too slow for the largest inputs.

**Examples**

```python
count_permutations("abc", "abcbacabc")  # 5
count_permutations("aa", "aaaa")  # 3
count_permutations("ab", "ba")  # 1
count_permutations("abc", "ab")  # 0
```

In `"abcbacabc"` the windows of length 3 are `abc`, `bcb`, `cba`, `bac`, `aca`, `cab` and `abc`; all but `bcb` and `aca` are permutations of `"abc"`.''',
    starter=r'''def count_permutations(a, b):
    """Count the substrings of b that are permutations of a."""
    ...''',
    tests=r'''assert count_permutations("abc", "abcbacabc") == 5
assert count_permutations("aa", "aaaa") == 3
assert count_permutations("ab", "ba") == 1
assert count_permutations("abc", "ab") == 0
assert count_permutations("a", "aa") == 2
assert count_permutations("a", "b") == 0
assert count_permutations("ab", "abab") == 3
assert count_permutations("aab", "abaab") == 3
assert count_permutations("abc", "abc") == 1
assert count_permutations("abc", "abd") == 0
assert count_permutations("aab", "aabb") == 1
assert count_permutations("ab", "aabb") == 1, "the counts must match, not just the letters"
assert count_permutations("abcd", "dcbaabcd") == 2
assert count_permutations("z", "zzzz") == 4


def by_sorting(a, b):
    k = len(a)
    return sum(sorted(b[i:i + k]) == sorted(a) for i in range(len(b) - k + 1))


seed = 5
for _ in range(300):
    pattern = ""
    seed = (seed * 75 + 74) % 65537
    for _ in range(1 + seed % 4):
        seed = (seed * 75 + 74) % 65537
        pattern += "abc"[seed % 3]
    text = ""
    for _ in range(seed % 14):
        seed = (seed * 75 + 74) % 65537
        text += "abc"[seed % 3]
    assert count_permutations(pattern, text) == by_sorting(pattern, text), f"{pattern!r}, {text!r}"

letters = []
for _ in range(100000):
    seed = (seed * 75 + 74) % 65537
    letters.append("abcd"[seed % 4])
big = "".join(letters)
expected = by_sorting("abca", big[:3000])
assert count_permutations("abca", big[:3000]) == expected


def by_matches(a, b):
    k = len(a)
    need = [0] * 26
    have = [0] * 26
    for ch in a:
        need[ord(ch) - 97] += 1
    matches = need.count(0)
    total = 0
    for i, ch in enumerate(b):
        moves = [(ord(ch) - 97, 1)] + ([(ord(b[i - k]) - 97, -1)] if i >= k else [])
        for c, delta in moves:
            matches -= have[c] == need[c]
            have[c] += delta
            matches += have[c] == need[c]
        if i >= k - 1 and matches == 26:
            total += 1
    return total


assert count_permutations("abca", big) == by_matches("abca", big)
assert count_permutations("abcd", big) == by_matches("abcd", big)
assert count_permutations("a", "a" * 100000) == 100000
assert count_permutations("a" * 50000, "a" * 100000) == 50001
assert count_permutations("ab", "ab" * 50000) == 99999
assert count_permutations("a" * 100000, "a" * 99999) == 0
assert count_permutations("abcdefghijklmnopqrstuvwxyz", "abcdefghijklmnopqrstuvwxyz" * 3846) == 3846 * 26 - 25
text = "abcbac"
count_permutations("abc", text)
assert text == "abcbac"''',
    hints=[
        r'''Write the windows of length `len(a)` of `"abcbacabc"` and mark which are permutations of `"abc"`. What would you do for each window to decide, and how much of the work is repeated from one window to the next?''',
        r'''Two windows next to each other differ by one letter coming in on the right and one going out on the left. Keep an array of 26 counts for the window and change two of them at every step.''',
        r'''A window is a permutation of `a` exactly when its 26 counts equal the 26 counts of `a`. Compare the two arrays (a list compares equal in one go in Python) once the window is full, that is from position `len(a) - 1` on.''',
    ],
    solution=r'''def count_permutations(a, b):
    k = len(a)
    need = [0] * 26
    have = [0] * 26
    for ch in a:
        need[ord(ch) - 97] += 1
    total = 0
    for i, ch in enumerate(b):
        have[ord(ch) - 97] += 1                 # the letter that comes in
        if i >= k:
            have[ord(b[i - k]) - 97] -= 1       # the letter that goes out
        if i >= k - 1 and have == need:
            total += 1
    return total''',
    explanation=r'''**The idea.** A window of `b` is a permutation of `a` exactly when it has the same letters the same number of times, that is, the same 26 counts. Sorting each window finds that out but costs `k log k` for each of up to `n` windows. Neighbouring windows are almost the same: one letter enters and one leaves, so **keep the counts and change two of them** at each step.

**The loop.** For each position `i` of `b`, add `b[i]` to `have`. Once `i >= k` the window already had `k` letters, so the letter at `i - k` leaves. From `i = k - 1` on the window is full, and a full window counts when `have == need`.

**A faster comparison.** Comparing 26 numbers at every step is `26 n`. To make it constant, keep `matches`, the number of letters whose counts agree, and change it only for the two letters that move: the window counts when `matches` is 26.

**Checking it.** The tests compare the answer with sorting every window on 300 small cases and on the start of a 3,000-letter text, and use long strings with answers that follow from the counts.

**Complexity.** O(26 n) time and O(1) memory (O(n) with the `matches` version). Mistakes to avoid: letting the window grow to `k + 1`, forgetting to remove the outgoing letter, starting to compare before the window is full, and comparing only which letters appear and not how often.''',
),
P(
    slug='odds-removed', title='Odds Removed', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Take the odd numbers out of a list in place, keeping the even numbers in order at the front: one pass with a read position and a write position, no second list.',
    related=[
        {'slug': 'move-zeroes', 'why': 'The same read and write positions, moving the zeros to the back.'},
        {'slug': 'even-odd-elements', 'why': 'Another list question about the parity of each number.'},
        {'slug': 'odd-even-subsequences', 'why': 'A different question about parity: the longest subsequence that alternates.'},
    ],
    statement=r'''You are given a list `a` of integers. Write `remove_odds(a)` that removes the odd numbers **in place**: when it returns, the first `k` places of `a` hold the even numbers, in their original order, and `k` is what the function returns. What is in `a` after the first `k` places does not matter.

- `0 <= len(a) <= 200_000` and `-10**9 <= a[i] <= 10**9`. Zero and negative even numbers are even; `-3` is odd.
- Do **not** make a second list of the answer. Use `O(1)` extra memory.
- Removing numbers from the list inside a loop over the same list skips numbers: do not do that.

**Examples**

```python
a = [4, 7, 2, 9, 9, 6, 1, 8]
k = remove_odds(a)
# k == 4 and a[:k] == [4, 2, 6, 8]
b = [1, 3, 5]
remove_odds(b)  # 0
```

For the first list the even numbers are 4, 2, 6 and 8, so `k` is 4 and they fill the first four places.''',
    starter=r'''def remove_odds(a):
    """Move the even numbers to the front of a; return how many."""
    ...''',
    tests=r'''a = [4, 7, 2, 9, 9, 6, 1, 8]
k = remove_odds(a)
assert k == 4
assert a[:k] == [4, 2, 6, 8]
b = [1, 3, 5]
assert remove_odds(b) == 0
c = [2, 4, 6]
assert remove_odds(c) == 3 and c == [2, 4, 6]
d = []
assert remove_odds(d) == 0
e = [0]
assert remove_odds(e) == 1 and e[:1] == [0]
f = [-3, -2, -1, 0, 1, 2]
k = remove_odds(f)
assert k == 3 and f[:k] == [-2, 0, 2]
g = [1, 2, 3, 4, 5, 6, 7, 8]
k = remove_odds(g)
assert k == 4 and g[:k] == [2, 4, 6, 8]
h = [10**9, -10**9, 10**9 - 1, -10**9 + 1]
k = remove_odds(h)
assert k == 2 and h[:k] == [10**9, -10**9]
i = [3, 3, 2]
k = remove_odds(i)
assert k == 1 and i[:1] == [2]
same = [2, 3, 4]
alias = same
remove_odds(same)
assert alias is same and alias[:2] == [2, 4], "the list itself is changed"

seed = 7
for _ in range(500):
    numbers = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(seed % 14):
        seed = (seed * 75 + 74) % 65537
        numbers.append(seed % 41 - 20)
    expected = [v for v in numbers if v % 2 == 0]
    k = remove_odds(numbers)
    assert k == len(expected) and numbers[:k] == expected, f"{numbers}"

big = list(range(1, 200001))
k = remove_odds(big)
assert k == 100000 and big[0] == 2 and big[k - 1] == 200000
assert big[:k] == list(range(2, 200001, 2))
allodd = [1] * 200000
assert remove_odds(allodd) == 0
alleven = [2] * 200000
assert remove_odds(alleven) == 200000''',
    hints=[
        r'''Work out `[4, 7, 2, 9]` by hand. Which numbers stay, and where do they have to end up? Can you fill the front of the same list as you go?''',
        r'''Use two positions. `read` visits every number. `write` is the place where the next number that stays has to go, and it only moves when a number stays. It never gets ahead of `read`, so you never overwrite a number you still need.''',
        r'''For each `read`, if `a[read]` is even, copy it to `a[write]` and add 1 to `write`. At the end `write` is the number of even numbers, and the first `write` places hold them in order.''',
    ],
    solution=r'''def remove_odds(a):
    write = 0
    for read in range(len(a)):
        if a[read] % 2 == 0:
            a[write] = a[read]
            write += 1
    return write''',
    explanation=r'''**The idea.** Walk along the list with `read`. Keep a second position `write`, the place where the next number that stays must go. A number that stays is copied to `a[write]`, and `write` moves on; a number that goes is simply not copied. `write` is never ahead of `read`, so the copy never overwrites a number that has not been looked at yet. At the end the first `write` places hold the even numbers in their original order and `write` is how many there are.

**Why not remove inside the loop.** Deleting an element from a list while looping over it shifts the rest one place left, and the loop moves on past the number that slid into the removed place. For `[1, 3, 5, 2, 4]` that loop removes the 1 and the 5 and leaves `[3, 2, 4]`. The write position never deletes anything while it reads.

**Even numbers.** `a[read] % 2 == 0` is right for negative numbers too (`-4 % 2` is 0 and `-3 % 2` is 1 in Python), and `0` is even.

**Checking it.** The tests compare the first `k` places with a list of the even numbers for 500 small lists, check that the same list object is changed, and run 200,000 numbers.

**Complexity.** O(n) time, O(1) extra memory. Mistakes to avoid: building a second list, `list.remove` or `pop(0)` in a loop (each is O(n), so O(n squared) in all), returning the list instead of the count, and letting `write` start at 1.''',
),
P(
    slug='anagram-pairs', title='Anagram Pairs', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Count the pairs of words that are anagrams of each other: count the words with each signature, and a group of g words makes g * (g - 1) / 2 pairs.',
    related=[
        {'slug': 'anagrams', 'why': 'The same signatures, listing the groups instead of counting the pairs.'},
        {'slug': 'group-anagrams', 'why': 'Grouping the words by what they are made of.'},
        {'slug': 'valid-anagram', 'why': 'The question for one pair of words.'},
    ],
    statement=r'''You are given a list `words` of lowercase words (a word may be empty). Write `count_anagram_pairs(words)` that returns how many pairs of **positions** `i < j` have `words[i]` and `words[j]` as anagrams of each other (the same letters the same number of times).

- `1 <= len(words) <= 50_000` and every word has up to 20 letters.
- Equal words are anagrams of each other, and two empty words are too.
- There can be about 1.25 billion pairs of positions, so they cannot all be asked about.

**Examples**

```python
w = ["listen", "silent", "enlist", "google",
     "gogole", "cat", "act", "tac", "dog"]
count_anagram_pairs(w)  # 7
count_anagram_pairs(["a", "a", "a"])  # 3
count_anagram_pairs(["ab", "cd"])  # 0
```

The groups are of 3, 2, 3 and 1 words, and a group of `g` words makes `g * (g - 1) / 2` pairs: 3 + 1 + 3 + 0 = 7.''',
    starter=r'''def count_anagram_pairs(words):
    """Count the pairs of positions whose words are anagrams."""
    ...''',
    tests=r'''assert count_anagram_pairs(["listen", "silent", "enlist", "google", "gogole", "cat", "act", "tac", "dog"]) == 7
assert count_anagram_pairs(["a", "a", "a"]) == 3
assert count_anagram_pairs(["ab", "cd"]) == 0
assert count_anagram_pairs(["abc"]) == 0
assert count_anagram_pairs(["", ""]) == 1
assert count_anagram_pairs(["", "", "", ""]) == 6
assert count_anagram_pairs(["ab", "ba", "ab", "ba"]) == 6
assert count_anagram_pairs(["ab", "abb"]) == 0, "the counts matter"
assert count_anagram_pairs(["aab", "aba", "baa", "abb"]) == 3
assert count_anagram_pairs(["a", "b", "c"]) == 0


def slow(words):
    return sum(sorted(words[i]) == sorted(words[j]) for i in range(len(words)) for j in range(i + 1, len(words)))


seed = 8
for _ in range(200):
    words = []
    seed = (seed * 75 + 74) % 65537
    for _ in range(1 + seed % 10):
        word = ""
        for _ in range(seed % 5):
            seed = (seed * 75 + 74) % 65537
            word += "abc"[seed % 3]
        seed = (seed * 75 + 74) % 65537
        words.append(word)
    assert count_anagram_pairs(words) == slow(words), f"{words}"


def by_sorted_groups(words):
    sizes = {}
    for word in words:
        key = "".join(sorted(word))
        sizes[key] = sizes.get(key, 0) + 1
    return sum(g * (g - 1) // 2 for g in sizes.values())


big = []
for _ in range(20000):
    word = ""
    for _ in range(6):
        seed = (seed * 75 + 74) % 65537
        word += "abcde"[seed % 5]
    big.append(word)
assert count_anagram_pairs(big) == by_sorted_groups(big)
assert count_anagram_pairs(["ab"] * 50000) == 50000 * 49999 // 2
assert count_anagram_pairs(["a" * i for i in range(1, 20)] * 2000) == 19 * (2000 * 1999 // 2) + 0
w = ["ba", "ab"]
count_anagram_pairs(w)
assert w == ["ba", "ab"], "the list is left as it was"''',
    hints=[
        r'''For `["listen", "silent", "enlist"]` count the pairs by hand: 3. For a group of 4 equal-letter words, how many pairs are there? Is there a formula in the size of the group?''',
        r'''Give each word a signature that all its anagrams share (its sorted letters, or its 26 letter counts). Count how many words have each signature.''',
        r'''A group of `g` words has `g * (g - 1) // 2` pairs: each of the `g` words pairs with the other `g - 1`, and every pair was counted twice. Add that up over the signatures. No pair is ever compared.''',
    ],
    solution=r'''def count_anagram_pairs(words):
    sizes = {}
    for word in words:
        counts = [0] * 26
        for ch in word:
            counts[ord(ch) - 97] += 1
        key = tuple(counts)
        sizes[key] = sizes.get(key, 0) + 1
    return sum(g * (g - 1) // 2 for g in sizes.values())''',
    explanation=r'''**The idea.** The pairs of anagrams are pairs inside the groups of words with the same signature, so there is no need to look at pairs at all. Count the words for each signature, and a group of `g` words has `g * (g - 1) / 2` pairs.

**The signature.** Here it is the tuple of the 26 letter counts, which costs one pass over the word. The sorted letters would do as well and costs a sort for each word; either way two words have the same signature exactly when they are anagrams.

**Checking it.** The tests compare the answer with asking about every pair on 200 small lists, and with a different signature (the sorted letters) on 20,000 words.

**Complexity.** O(total letters) time, O(n) memory for the groups. Mistakes to avoid: `g * (g - 1)` without halving, `g * g // 2`, counting the number of groups, and a signature that ignores how many times a letter appears.''',
),
]
