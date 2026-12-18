# SDE Program, track 05, lecture 52 (Problems on Strings with Hash Maps). The problem map sets four coding problems for this lecture's day (Day 53): Boring substring, Permutations of A in B,
# Window String and Longest Substring Without Repeat. Permutations of A in B was taught in lecture 27, and Window String and Longest Substring Without Repeat are on the site already as Minimum Window Substring
# and Longest Substring Without Repeating Characters, so only Boring substring is new. The map gives a one-line description and not a statement, so ours is our own: the string is rearranged, and no two
# neighbours may be next to each other in the alphabet. A second problem, Longest Substring With At Most K Different Letters, is our own addition: it is the window of the lecture with one more counter.
# Every answer is checked against a slow version that tries everything on small inputs; the big inputs have answers that are worked out another way.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-05-08-problems-on-strings-with-hash-maps.py
LECTURE = 'sde-program/05-advanced-dsa-2/08-problems-on-strings-with-hash-maps/README.md'

PROBLEMS = [
P(
    slug='boring-substring', title='Boring substring', topic='strings-and-parsing', difficulty='beginner', module=LECTURE,
    description='Say whether the letters of a string can be rearranged so that no two neighbours are next to each other in the alphabet: even and odd places of the alphabet never clash inside a group.',
    related=[
        {'slug': 'anagrams', 'why': 'Another question about rearranging the letters of a string, answered from what letters there are.'},
        {'slug': 'valid-anagram', 'why': 'Another question that depends only on which letters a string has and how many.'},
        {'slug': 'closest-palindrome', 'why': 'Another string question answered by looking at the few places that decide.'},
    ],
    statement=r'''Write `can_rearrange(s)`. Return `True` if the letters of `s` can be **rearranged** (written in any other order) so that no two **neighbouring** letters are next to each other in the alphabet, and `False` if not.

- Two letters are next to each other in the alphabet when they are `"a"` and `"b"`, `"b"` and `"c"`, and so on up to `"y"` and `"z"`. The same letter twice (`"aa"`) is **not** next to each other.
- `1 <= len(s) <= 10**5`, and `s` has only lowercase letters.
- Writing every arrangement takes up to 10**5 factorial tries. Aim for O(n).

**Examples**

```python
can_rearrange("abd")    # True: "adb"
can_rearrange("abc")    # False
can_rearrange("aabb")   # False
```''',
    starter=r'''def can_rearrange(s):
    """True if the letters of s can be rearranged with no two neighbours next to each other in the alphabet."""
    ...''',
    tests=r'''assert can_rearrange("abd") is True
assert can_rearrange("abc") is False
assert can_rearrange("aabb") is False
assert can_rearrange("a") is True
assert can_rearrange("ab") is False
assert can_rearrange("aa") is True, "the same letter is not a neighbour in the alphabet"
assert can_rearrange("ac") is True
assert can_rearrange("abcdefgh") is True
assert can_rearrange("acegik") is True, "one kind of place only"
assert can_rearrange("bdfh") is True
assert can_rearrange("abz") is True, "a and z are far apart"
assert can_rearrange("yz") is False


def arrangements(count, size, word=""):
    if len(word) == size:
        yield word
        return
    for c in sorted(count):
        if count[c] > 0:
            count[c] -= 1
            yield from arrangements(count, size, word + c)
            count[c] += 1


def slow(s):
    count = {}
    for c in s:
        count[c] = count.get(c, 0) + 1
    for word in arrangements(count, len(s)):
        if all(abs(ord(word[i]) - ord(word[i + 1])) != 1 for i in range(len(word) - 1)):
            return True
    return False


seed = 5
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    size = 1 + seed % 7
    word = ""
    for _ in range(size):
        seed = (seed * 75 + 74) % 65537
        word += "abcdefg"[seed % 7]
    assert can_rearrange(word) is slow(word), word

assert can_rearrange("a" * 100000) is True
assert can_rearrange("ab" * 50000) is False
assert can_rearrange("ab" * 50000 + "d") is True
assert can_rearrange("abc" * 33333) is False
assert can_rearrange("abcz" * 25000) is True''',
    solution=r'''def can_rearrange(s):
    even = {c for c in s if (ord(c) - 97) % 2 == 0}
    odd = {c for c in s if (ord(c) - 97) % 2 == 1}
    if not even or not odd:
        return True
    for x in even:
        for y in odd:
            if abs(ord(x) - ord(y)) != 1:
                return True
    return False''',
    explanation=r'''**The idea.** Number the letters `a = 0, b = 1, ...`. Two letters whose numbers are **both even** or **both odd** differ by an even number, so they are the same letter or at least two apart: never neighbours in the alphabet. So write all the even letters together and all the odd letters together, and only the **join** between the two groups can go wrong.

**The join.** Inside a group the letters can be written in any order. The group of even letters can end with any of its letters `x`, and the group of odd letters can start with any of its letters `y`. So the join can be made safe exactly when some even letter `x` and some odd letter `y` are **not** next to each other in the alphabet (`|x - y| != 1`). If one group is empty there is no join, and the answer is `True`.

**Why nothing else can work.** Suppose every even letter is next to every odd letter in the alphabet. In any arrangement with both kinds of letters, some even letter is the neighbour of some odd letter (go along the string from an even letter to an odd one), and that pair is next to each other in the alphabet. So no arrangement works: `False`.

**Checking it.** The tests compare with writing every arrangement (300 random strings of up to 7 letters over `a` to `g`), and use strings of 100,000 letters: `"ab"` repeated is `False` (every even letter `a` is next to every odd letter `b`), and adding one `d` gives `True` (`a` and `d` are three apart).

**Complexity.** O(n) to find the different letters, then at most 13 × 13 pairs. Mistakes to avoid: counting `"aa"` as a clash, forgetting that one group can be empty, and checking every pair of letters of the string instead of the different letters.''',
    hints=[
        r'''Which pairs of letters are never neighbours in the alphabet? Look at the numbers of the letters: 0, 1, 2, ...''',
        r'''Two letters with both numbers even (or both odd) are never next to each other. Write each kind in one block: where can it go wrong?''',
        r'''Only the join of the two blocks can go wrong. It is safe when some even letter and some odd letter are not neighbours in the alphabet, or when one block is empty.''',
    ],
),
P(
    slug='longest-substring-at-most-k-different', title='Longest Substring With At Most K Different Letters', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Find the length of the longest run of a string that has at most k different letters, with a window, a count per letter and a count of the different letters.',
    related=[
        {'slug': 'longest-substring-without-repeating-characters', 'why': 'The same window with a count per letter, where every letter may be there once.'},
        {'slug': 'minimum-window-substring', 'why': 'The same window and table, grown until it holds what is needed and then shrunk.'},
        {'slug': 'distinct-numbers-in-window', 'why': 'Another table of counts that follows a window over a list.'},
    ],
    statement=r'''Write `longest_k_different(s, k)`. Return the length of the **longest substring** of `s` that has **at most `k` different letters**.

- A substring is a run of neighbouring letters. `"aabb"` has two different letters.
- `0 <= len(s) <= 10**5`, `0 <= k <= 26`, and `s` has only lowercase letters. With `k = 0` the answer is 0.
- Looking at every substring takes up to 5 * 10**9 substrings. Aim for O(n).

**Examples**

```python
longest_k_different("eceba", 2)         # 3: "ece"
longest_k_different("aabacbebebe", 3)   # 7: "cbebebe"
longest_k_different("abc", 0)           # 0
```''',
    starter=r'''def longest_k_different(s, k):
    """The length of the longest substring of s with at most k different letters."""
    ...''',
    tests=r'''assert longest_k_different("eceba", 2) == 3
assert longest_k_different("aabacbebebe", 3) == 7
assert longest_k_different("abc", 0) == 0
assert longest_k_different("", 3) == 0
assert longest_k_different("a", 1) == 1
assert longest_k_different("aaaa", 1) == 4
assert longest_k_different("abcd", 1) == 1
assert longest_k_different("abcd", 4) == 4
assert longest_k_different("abcd", 26) == 4, "k bigger than the letters there are"
assert longest_k_different("abaccc", 2) == 4, "the run accc"
assert longest_k_different("abcabc", 2) == 2


def slow(s, k):
    best = 0
    for i in range(len(s)):
        for j in range(i, len(s)):
            if len(set(s[i:j + 1])) <= k:
                best = max(best, j - i + 1)
    return best


seed = 5
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    size = seed % 14
    word = ""
    for _ in range(size):
        seed = (seed * 75 + 74) % 65537
        word += "abcde"[seed % 5]
    seed = (seed * 75 + 74) % 65537
    k = seed % 6
    assert longest_k_different(word, k) == slow(word, k), f"{word} {k}"

assert longest_k_different("a" * 100000, 1) == 100000
assert longest_k_different("ab" * 50000, 1) == 1
assert longest_k_different("ab" * 50000, 2) == 100000
assert longest_k_different("abc" * 33333, 2) == 2
assert longest_k_different("a" * 50000 + "b" * 50000, 1) == 50000
assert longest_k_different("abcdefghij" * 10000, 3) == 3''',
    solution=r'''def longest_k_different(s, k):
    count = {}
    different = 0
    left = 0
    best = 0
    for right in range(len(s)):
        c = s[right]
        count[c] = count.get(c, 0) + 1
        if count[c] == 1:
            different += 1
        while different > k:
            d = s[left]
            count[d] -= 1
            if count[d] == 0:
                different -= 1
            left += 1
        best = max(best, right - left + 1)
    return best''',
    explanation=r'''**The window.** Keep a window `s[left..right]` that has at most `k` different letters, and a table of how many of each letter it holds. The number of different letters is the number of letters with a count above 0; keep it as a number, `different`, so that it never has to be counted again.

**One step.** Take in the letter at `right`: its count goes up, and if it was 0 before, `different` goes up. While `different > k`, let the letter at `left` go: its count goes down, and if it reaches 0, `different` goes down; then `left` moves on. After that the window has at most `k` different letters, and it is the **longest** one that ends at `right`, because it can not start earlier (a window that started earlier would hold the letters of this one and more). The best window of the string is one of them.

**Why it is O(n).** `right` moves n times, and `left` moves at most n times in all, because it only moves forward.

**Checking it.** The tests compare with trying every substring (300 random strings of up to 13 letters and every `k` up to 5), and use big strings with known answers: `"ab"` repeated 50,000 times has 100,000 letters with two different letters, and with `k = 1` the best is 1.

**Complexity.** O(n) time, O(26) memory. Mistakes to avoid: counting the different letters again at every step, a window that never shrinks, and leaving `k = 0` out (the window is empty then: the answer is 0).''',
    hints=[
        r'''For the strings that end at `right`, which one is the longest that has at most k different letters? Does it start earlier or later when `right` moves on?''',
        r'''Keep a window, a count for each letter in it, and the number of letters whose count is above 0. When there are more than k, let letters go on the left.''',
        r'''Update `different` when a count goes from 0 to 1 (up) and from 1 to 0 (down); do not count again.''',
    ],
),
]
