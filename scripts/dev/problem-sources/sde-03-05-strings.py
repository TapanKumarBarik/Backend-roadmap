# SDE Program, track 03, lecture 21 (Strings). The problem map sets twelve problems for this lecture's day (Day 22); Longest Palindromic Substring and Longest Common Prefix are
# already on the site, so these are our own versions of the other ten, in the style of an online assessment: four tests of a character by its code (a letter, a letter or digit,
# to lower case, to upper case), reversing a string, reversing the words of a sentence, counting a word with overlaps, a chain of three operations, counting the substrings that start
# with a vowel, and the fewest different letters after some changes.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-03-05-strings.py
LECTURE = 'sde-program/03-problem-solving-foundations-2/05-strings/README.md'

PROBLEMS = [
P(
    slug='isalpha', title='Isalpha()', topic='strings-and-parsing', difficulty='beginner', module=LECTURE,
    description='Decide whether every character of a list is an English letter, by testing its code against the two ranges A-Z and a-z.',
    related=[
        {'slug': 'isalnum', 'why': 'The same test with the digits added to the ranges.'},
        {'slug': 'valid-palindrome', 'why': 'Needs the same "is this character a letter or digit?" test to skip the others.'},
        {'slug': 'valid-anagram', 'why': 'Another problem about the letters of a text.'},
        {'slug': 'tolower', 'why': 'Changes the case of a letter using the same ranges.'},
    ],
    statement=r'''Write `is_alpha(chars)`. `chars` is a list of one-character strings. Return `True` if **every** character is an English letter, `A` to `Z` or `a` to `z`, and `False` if any is not.

- Only the 52 ASCII letters count. A letter with an accent such as `é`, a digit, a space and punctuation are not letters here.
- `1 <= len(chars) <= 10**5`.
- Python's own `str.isalpha()` is not the rule: it accepts the letters of every alphabet.

**Examples**

```python
is_alpha(["a", "B", "z"])  # True
is_alpha(["a", "1"])       # False
is_alpha(["h", "é"])       # False
```

In the last example `é` is a letter, but not one of the 52.''',
    starter=r'''def is_alpha(chars):
    """True if every character is a letter from A to Z or a to z."""
    ...''',
    tests=r'''import random
LETTERS = set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ")
def by_set(chars):
    """The same answer another way: ask whether each character is one of the 52."""
    return all(c in LETTERS for c in chars)
rng = random.Random(5)
pool = list("abcXYZ019 _@[`{") + ["\u00e9", "\u00b5", "\u0627"]
small = [[rng.choice(pool) for _ in range(rng.randint(1, 6))] for _ in range(800)]
big = [chr(65 + i % 26) if i % 2 else chr(97 + i % 26) for i in range(100_000)]
assert is_alpha(["a", "B", "z"]) is True
assert is_alpha(["a", "1"]) is False
assert is_alpha(["h", "\u00e9"]) is False, "an accented letter is not one of the 52"
assert is_alpha(["A"]) is True and is_alpha(["Z"]) is True, "both ends of A to Z"
assert is_alpha(["a"]) is True and is_alpha(["z"]) is True, "both ends of a to z"
assert is_alpha(["@"]) is False, "the code before A"
assert is_alpha(["["]) is False, "the code after Z"
assert is_alpha(["`"]) is False, "the code before a"
assert is_alpha(["{"]) is False, "the code after z"
assert is_alpha([" "]) is False
assert is_alpha(["a", "b", "_"]) is False, "the underscore lies between the capitals and the small letters"
assert is_alpha(["\u00b5"]) is False, "the micro sign is a letter to Python's isalpha"
assert is_alpha(["\u0627"]) is False, "an Arabic letter"
assert is_alpha(["0"]) is False and is_alpha(["9"]) is False
wrong = [c for c in small if is_alpha(c) != by_set(c)]
assert not wrong, f"{len(wrong)} small lists went wrong, for example {wrong[0]}"
assert is_alpha(big) is True, "100,000 letters"
assert is_alpha(big[:-1] + ["!"]) is False, "the last character decides"
assert is_alpha(["!"] + big[1:]) is False, "the first character decides"''',
    hints=[
        r'''What are the codes of `A`, `Z`, `a` and `z`? You can get a code with `ord("A")`. The capitals are one run of consecutive codes and the small letters are another.''',
        r'''A character is a letter if its code is in one of the two runs. In Python you can compare one-character strings directly: `"A" <= c <= "Z"` is true exactly for the capitals. Write the same for the small letters and join them with `or`.''',
        r'''Loop over the list and return `False` at the first character that is in neither range; return `True` only after the loop. Use `<=` at both ends: a test with `<` loses `A` and `Z`. Avoid `c.isalpha()`, which accepts `é`.''',
    ],
    solution=r'''def is_alpha(chars):
    for c in chars:
        if not ("A" <= c <= "Z" or "a" <= c <= "z"):
            return False
    return True''',
    explanation=r'''**The idea.** In ASCII the capitals are the consecutive codes 65 to 90 and the small letters are 97 to 122, so "is this a letter?" is a test on two ranges. Comparing one-character strings compares their codes, so `"A" <= c <= "Z"` does it without `ord`.

**Both ends.** The code before `A` is `@` and the one after `Z` is `[`; before `a` is the backtick and after `z` is `{`. The characters `[ \ ] ^ _` and the backtick sit between the two ranges and are not letters, which is why a range from `A` to `z` is wrong. Use `<=` at both ends.

**Why not `isalpha`.** Python's `isalpha()` is true for any character with the Unicode category Letter, so it accepts `é` and the letters of every other alphabet. This problem says the 52 ASCII letters, so the ranges are the right tool.

**Complexity.** One pass, O(n) time and O(1) memory, and it can stop at the first character that is not a letter.

**Where it is used.** Validating a name or an identifier, tokenising a program, or deciding which characters a pointer should skip in a palindrome check.

**Mistakes to avoid.** `<` instead of `<=` at an end. A range from `A` to `z`. Testing only the first character. Returning `True` inside the loop at the first letter.'''
),
P(
    slug='isalnum', title='Isalnum()', topic='strings-and-parsing', difficulty='beginner', module=LECTURE,
    description='Decide whether every character of a list is an English letter or a digit, by testing its code against the three ranges A-Z, a-z and 0-9.',
    related=[
        {'slug': 'isalpha', 'why': 'The same test without the digits.'},
        {'slug': 'valid-palindrome', 'why': 'Skips the characters that fail this very test.'},
        {'slug': 'parse-query-string', 'why': 'Another problem that decides what to do with a character from its kind.'},
        {'slug': 'toupper', 'why': 'Changes the case of a letter using the same ranges.'},
    ],
    statement=r'''Write `is_alnum(chars)`. `chars` is a list of one-character strings. Return `True` if **every** character is an English letter (`A` to `Z`, `a` to `z`) or a digit (`0` to `9`), and `False` if any is not.

- Only the 52 ASCII letters and the 10 ASCII digits count. Spaces, punctuation, letters with accents and digits of other scripts do not.
- `1 <= len(chars) <= 10**5`.
- Python's own `str.isalnum()` is not the rule: it accepts the letters and digits of every script.

**Examples**

```python
is_alnum(["a", "7", "Z"])  # True
is_alnum(["a", "_"])       # False
is_alnum(["4", "٣"])       # False
```

In the last example `٣` is the Arabic-Indic digit three.''',
    starter=r'''def is_alnum(chars):
    """True if every character is a letter or a digit."""
    ...''',
    tests=r'''import random
ALNUM = set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789")
def by_set(chars):
    """The same answer another way: ask whether each character is one of the 62."""
    return all(c in ALNUM for c in chars)
rng = random.Random(9)
pool = list("abcXYZ019 _@[`{/:") + ["\u00e9", "\u00b2", "\u0663"]
small = [[rng.choice(pool) for _ in range(rng.randint(1, 6))] for _ in range(800)]
big = [chr(48 + i % 10) if i % 3 == 0 else chr(97 + i % 26) for i in range(100_000)]
assert is_alnum(["a", "7", "Z"]) is True
assert is_alnum(["a", "_"]) is False
assert is_alnum(["4", "\u0663"]) is False, "an Arabic-Indic digit is not one of 0 to 9"
assert is_alnum(["0"]) is True and is_alnum(["9"]) is True, "both ends of the digits"
assert is_alnum(["A"]) is True and is_alnum(["z"]) is True
assert is_alnum(["/"]) is False, "the code before 0"
assert is_alnum([":"]) is False, "the code after 9"
assert is_alnum(["@"]) is False and is_alnum(["["]) is False, "around A to Z"
assert is_alnum(["`"]) is False and is_alnum(["{"]) is False, "around a to z"
assert is_alnum([" "]) is False
assert is_alnum(["\u00e9"]) is False, "an accented letter"
assert is_alnum(["\u00b2"]) is False, "superscript two is a digit to Python's isalnum"
assert is_alnum(["1", "2", "3"]) is True, "digits alone"
wrong = [c for c in small if is_alnum(c) != by_set(c)]
assert not wrong, f"{len(wrong)} small lists went wrong, for example {wrong[0]}"
assert is_alnum(big) is True, "100,000 letters and digits"
assert is_alnum(big[:-1] + ["-"]) is False, "the last character decides"
assert is_alnum([" "] + big[1:]) is False, "the first character decides"''',
    hints=[
        r'''The digits `0` to `9` are one run of consecutive codes, just as the capitals and the small letters are. What are the codes just before `0` and just after `9`?''',
        r'''A character passes if it lies in any of three ranges: `"A" <= c <= "Z"`, `"a" <= c <= "z"` or `"0" <= c <= "9"`. Join them with `or`.''',
        r'''Return `False` as soon as one character is in none of the ranges, and `True` after the loop. Do not use `c.isalnum()`: it accepts `é`, `²` and the digits of other scripts.''',
    ],
    solution=r'''def is_alnum(chars):
    for c in chars:
        if not ("A" <= c <= "Z" or "a" <= c <= "z" or "0" <= c <= "9"):
            return False
    return True''',
    explanation=r'''**The idea.** The digits are the consecutive codes 48 to 57, next to the two runs of letters, so "letter or digit" is a test on three ranges. Comparing one-character strings compares their codes.

**Both ends.** The code before `0` is `/` and the one after `9` is `:`; the other four edges are `@ [` and the backtick with `{`. Use `<=` at both ends of each range.

**Why not `isalnum`.** Python's `isalnum()` accepts any character for which `isalpha()`, `isdecimal()`, `isdigit()` or `isnumeric()` is true: letters with accents, the superscript `²`, and the digits of other scripts. The problem says ASCII, so the ranges are the right tool.

**Complexity.** One pass, O(n) time and O(1) memory, stopping at the first failure.

**Where it is used.** Checking a username, an identifier or a token; skipping punctuation in a palindrome check.

**Mistakes to avoid.** `<` instead of `<=`. Forgetting the digits' range, or writing it as `"0" <= c <= "z"`, which lets in `:` `;` `<` and the other characters between `9` and `a`. Using the built-in for a rule that says ASCII.'''
),
P(
    slug='tolower', title='Tolower()', topic='strings-and-parsing', difficulty='beginner', module=LECTURE,
    description='Turn the capital letters of a list of characters into small letters by adding 32 to their codes, and leave every other character alone.',
    related=[
        {'slug': 'toupper', 'why': 'The same conversion in the other direction.'},
        {'slug': 'isalpha', 'why': 'Uses the same ranges to decide what is a letter.'},
        {'slug': 'valid-palindrome', 'why': 'Needs this conversion to compare letters without regard to case.'},
        {'slug': 'valid-anagram', 'why': 'Another problem about the letters of a text.'},
    ],
    statement=r'''Write `to_lower(chars)`. `chars` is a list of one-character strings. Return a **new list** in which every capital letter `A` to `Z` has become the small letter `a` to `z`, and every other character is unchanged.

- Only the 26 ASCII capitals change. A capital with an accent such as `É`, digits, spaces and punctuation stay as they are.
- `1 <= len(chars) <= 10**5`.
- Python's own `str.lower()` is not the rule: it converts the capitals of every alphabet.

**Examples**

```python
to_lower(["H", "i", "!"])  # ["h", "i", "!"]
to_lower(["A", "Z", "1"])  # ["a", "z", "1"]
to_lower(["É"])            # ["É"]
```

In the last example `É` is not one of the 26 capitals, so it does not change.''',
    starter=r'''def to_lower(chars):
    """A new list with the capital letters made small."""
    ...''',
    tests=r'''import random
def by_table(chars):
    """The same answer another way: look every character up in a table of the 26 pairs."""
    table = {chr(65 + i): chr(97 + i) for i in range(26)}
    return [table.get(c, c) for c in chars]
rng = random.Random(12)
pool = list("abcXYZ019 _@[`{") + ["\u00c9", "\u00df", "\u0416"]
small = [[rng.choice(pool) for _ in range(rng.randint(1, 8))] for _ in range(800)]
big = [chr(32 + i % 95) for i in range(100_000)]
assert to_lower(["H", "i", "!"]) == ["h", "i", "!"]
assert to_lower(["A", "Z", "1"]) == ["a", "z", "1"], "both ends of A to Z"
assert to_lower(["\u00c9"]) == ["\u00c9"], "a capital with an accent is not one of the 26"
assert to_lower(["@", "["]) == ["@", "["], "the codes just outside A to Z do not change"
assert to_lower(["`", "{"]) == ["`", "{"]
assert to_lower(list("Hello, World 42!")) == list("hello, world 42!")
assert to_lower(["a", "b"]) == ["a", "b"], "small letters stay"
assert to_lower(["\u0416"]) == ["\u0416"], "a Cyrillic capital"
assert to_lower(list("ABCDEFGHIJKLMNOPQRSTUVWXYZ")) == list("abcdefghijklmnopqrstuvwxyz")
assert to_lower([" "]) == [" "] and to_lower(["~"]) == ["~"]
assert len(to_lower(list("A1 b"))) == 4, "the list keeps its length"
wrong = [c for c in small if to_lower(c) != by_table(c)]
assert not wrong, f"{len(wrong)} small lists went wrong, for example {wrong[0]}"
assert to_lower(big) == by_table(big), "100,000 printable characters"''',
    hints=[
        r'''`A` has code 65 and `a` has code 97. What is the difference, and is it the same for `B` and `b`?''',
        r'''Every capital is its small letter minus 32. So for a character in `"A"` to `"Z"` the answer is `chr(ord(c) + 32)`, and every other character is kept as it is.''',
        r'''Build a new list, appending the converted or the original character for each. Test for a capital with `"A" <= c <= "Z"`. Do not call `c.lower()`: it also converts `É` and the capitals of other alphabets, which this problem leaves alone.''',
    ],
    solution=r'''def to_lower(chars):
    out = []
    for c in chars:
        if "A" <= c <= "Z":
            c = chr(ord(c) + 32)
        out.append(c)
    return out''',
    explanation=r'''**The idea.** In ASCII a small letter's code is its capital's code plus 32: `A` is 65 and `a` is 97. So lower-casing a capital is `chr(ord(c) + 32)`, and anything that is not a capital must be left alone.

**Why only the capitals.** The same arithmetic applied to a digit or a space gives another character: `0` plus 32 is `P`. The test `"A" <= c <= "Z"` decides which characters take part, and both ends are included.

**Why not `lower()`.** Python's `lower()` follows Unicode: it converts `É` to `é` and the capitals of Greek and Cyrillic too. This problem is about the 26 ASCII capitals, so the arithmetic is the right tool.

**Complexity.** One pass, O(n) time and O(n) memory for the new list.

**Where it is used.** Comparing text without regard to case (for ASCII text such as HTTP header names), normalising identifiers, and the first step of many palindrome and anagram checks.

**Mistakes to avoid.** Adding 32 to every character. A range that leaves out `A` or `Z`. Subtracting 32 (that is the other direction). Returning the list that was passed in, changed, when a new list was asked for is fine but the characters must still be right.'''
),
P(
    slug='toupper', title='Toupper()', topic='strings-and-parsing', difficulty='beginner', module=LECTURE,
    description='Turn the small letters of a list of characters into capitals by subtracting 32 from their codes, and leave every other character alone.',
    related=[
        {'slug': 'tolower', 'why': 'The same conversion in the other direction.'},
        {'slug': 'isalnum', 'why': 'Uses the same ranges to decide what is a letter.'},
        {'slug': 'valid-palindrome', 'why': 'Needs a conversion like this to compare letters without regard to case.'},
        {'slug': 'group-anagrams', 'why': 'Another problem where the letters of a text are what matter.'},
    ],
    statement=r'''Write `to_upper(chars)`. `chars` is a list of one-character strings. Return a **new list** in which every small letter `a` to `z` has become the capital `A` to `Z`, and every other character is unchanged.

- Only the 26 ASCII small letters change. A letter with an accent such as `é`, the German `ß`, digits, spaces and punctuation stay as they are.
- `1 <= len(chars) <= 10**5`.
- Python's own `str.upper()` is not the rule: it follows Unicode, and the capital of `ß` is the two letters `SS`.

**Examples**

```python
to_upper(["h", "i", "!"])  # ["H", "I", "!"]
to_upper(["a", "z", "1"])  # ["A", "Z", "1"]
to_upper(["ß"])            # ["ß"]
```

In the last example `ß` is not one of the 26 small letters, so it does not change.''',
    starter=r'''def to_upper(chars):
    """A new list with the small letters made into capitals."""
    ...''',
    tests=r'''import random
def by_table(chars):
    """The same answer another way: look every character up in a table of the 26 pairs."""
    table = {chr(97 + i): chr(65 + i) for i in range(26)}
    return [table.get(c, c) for c in chars]
rng = random.Random(15)
pool = list("abcXYZ019 _@[`{") + ["\u00e9", "\u00df", "\u0436"]
small = [[rng.choice(pool) for _ in range(rng.randint(1, 8))] for _ in range(800)]
big = [chr(32 + i % 95) for i in range(100_000)]
assert to_upper(["h", "i", "!"]) == ["H", "I", "!"]
assert to_upper(["a", "z", "1"]) == ["A", "Z", "1"], "both ends of a to z"
assert to_upper(["\u00df"]) == ["\u00df"], "the sharp s is not one of the 26, and Python's upper() would give two letters"
assert to_upper(["\u00e9"]) == ["\u00e9"], "a small letter with an accent"
assert to_upper(["`", "{"]) == ["`", "{"], "the codes just outside a to z do not change"
assert to_upper(["@", "["]) == ["@", "["]
assert to_upper(list("Hello, World 42!")) == list("HELLO, WORLD 42!")
assert to_upper(["A", "B"]) == ["A", "B"], "capitals stay"
assert to_upper(["\u0436"]) == ["\u0436"], "a Cyrillic small letter"
assert to_upper(list("abcdefghijklmnopqrstuvwxyz")) == list("ABCDEFGHIJKLMNOPQRSTUVWXYZ")
assert to_upper([" "]) == [" "] and to_upper(["~"]) == ["~"]
assert len(to_upper(list("a1 B\u00df"))) == 5, "the list keeps its length"
wrong = [c for c in small if to_upper(c) != by_table(c)]
assert not wrong, f"{len(wrong)} small lists went wrong, for example {wrong[0]}"
assert to_upper(big) == by_table(big), "100,000 printable characters"''',
    hints=[
        r'''`a` has code 97 and `A` has code 65. What do you do to a small letter's code to get the capital?''',
        r'''Every small letter is its capital plus 32, so for a character in `"a"` to `"z"` the answer is `chr(ord(c) - 32)`. Every other character is kept as it is.''',
        r'''Build a new list. Test for a small letter with `"a" <= c <= "z"`, using `<=` at both ends. Do not call `c.upper()`: for `ß` it returns the two letters `SS`, which would put two characters in one place of the list.''',
    ],
    solution=r'''def to_upper(chars):
    out = []
    for c in chars:
        if "a" <= c <= "z":
            c = chr(ord(c) - 32)
        out.append(c)
    return out''',
    explanation=r'''**The idea.** A capital's code is its small letter's code minus 32, so upper-casing a small letter is `chr(ord(c) - 32)`, applied only to the characters in the range `a` to `z`.

**Why only the small letters.** Subtracting 32 from a digit or from a capital gives some other character, often a control code. The range test decides which characters take part, with both ends included.

**Why not `upper()`.** Python's `upper()` follows the Unicode rules, under which the capital of `ß` is `SS`: one character becomes two, and the length of the result differs from the length of the input. The 26 ASCII letters never change length.

**Complexity.** One pass, O(n) time and O(n) memory for the new list.

**Where it is used.** Normalising identifiers and codes for ASCII-only formats, and comparing text without regard to case.

**Mistakes to avoid.** Subtracting 32 from every character. Leaving out `a` or `z` from the range. Adding 32 (that is the other direction). Using `upper()` and getting `SS` for `ß`.'''
),
P(
    slug='simple-reverse', title='Simple Reverse', topic='strings-and-parsing', difficulty='beginner', module=LECTURE,
    description='Reverse a string: copy it into a list, swap the two ends with two pointers and walk inward, then join the list back into a string.',
    related=[
        {'slug': 'reverse-the-array', 'why': 'The same swap loop on a list of numbers.'},
        {'slug': 'valid-palindrome', 'why': 'Walks two pointers in from the ends of a string, comparing instead of swapping.'},
        {'slug': 'fix-quadratic-string-building', 'why': 'About why adding to a string one piece at a time is slow.'},
        {'slug': 'reverse-the-string', 'why': 'Reverses the order of the words instead of the letters.'},
    ],
    statement=r'''Write `reverse_text(text)`. Return the characters of `text` in the opposite order.

- `1 <= len(text) <= 10**6`; the characters are any printable ASCII characters.
- The large tests have a million characters: building the answer by adding one character at a time to the front of a string copies the whole string every time, which is about 5 × 10¹¹ characters in all.

**Examples**

```python
reverse_text("stressed")  # "desserts"
reverse_text("level")     # "level"
reverse_text("a b")       # "b a"
```

`level` reads the same backwards, so it is its own reverse.''',
    starter=r'''def reverse_text(text):
    """The characters of text in the opposite order."""
    ...''',
    tests=r'''import random
rng = random.Random(17)
small = ["".join(chr(rng.randint(32, 126)) for _ in range(rng.randint(1, 12))) for _ in range(500)]
big = "".join(chr(97 + (i * 7) % 26) for i in range(1_000_000))
assert reverse_text("stressed") == "desserts"
assert reverse_text("level") == "level", "its own reverse"
assert reverse_text("a b") == "b a", "a space is a character"
assert reverse_text("a") == "a", "one character"
assert reverse_text("ab") == "ba", "two characters: one swap"
assert reverse_text("abc") == "cba", "the middle one stays"
assert reverse_text("abcd") == "dcba"
assert reverse_text("Hello, World!") == "!dlroW ,olleH"
assert reverse_text("  x ") == " x  ", "spaces at the ends move to the other end"
assert reverse_text("12345") == "54321"
wrong = [s for s in small if reverse_text(s) != "".join(reversed(s))]
assert not wrong, f"{len(wrong)} small texts went wrong, for example {wrong[0]!r}"
answer = reverse_text(big)
assert len(answer) == 1_000_000, "the answer has as many characters as the text"
assert answer == "".join(reversed(big)), "one million characters; too slow if every step copies the whole string"''',
    hints=[
        r'''Reverse `abcde` by hand: which two characters change places first? Which pair next? Where do you stop?''',
        r'''Keep two places: `left` at the first character and `right` at the last. Swap the two characters, move `left` up and `right` down, and stop when they meet. A string cannot be changed, so do it on a list of its characters.''',
        r'''`chars = list(text)` makes the list and `"".join(chars)` makes the string at the end. The loop runs while `left < right`; a middle character that has no partner stays where it is. Do not build the answer with `result = c + result`: every step copies everything built so far.''',
    ],
    solution=r'''def reverse_text(text):
    chars = list(text)
    left, right = 0, len(chars) - 1
    while left < right:
        chars[left], chars[right] = chars[right], chars[left]
        left += 1
        right -= 1
    return "".join(chars)''',
    explanation=r'''**The idea.** The first character belongs where the last one is, the second where the second to last is, and so on. Swap the two ends, move both pointers inward, and stop when they meet: n div 2 swaps.

**Why a list.** A Python string cannot be changed, so a swap needs a list of the characters, and `join` turns the list back into a string at the end. Building the answer with `result = c + result` instead would make a new string at every step, each as long as the answer so far: 1 + 2 + … + n characters copied, which for a million characters is about 5 × 10¹¹.

**Complexity.** O(n) time and O(n) extra memory (the list). A language with mutable character arrays does the same loop in place in O(1) extra memory. `text[::-1]` is also O(n) and is the shortest way when a copy is fine.

**Where it is used.** The same swap loop reverses an array, rotates part of a list, and reverses the words of a sentence after reversing the whole of it.

**Mistakes to avoid.** Looping until `left > right`, which swaps the pairs back. Starting `right` at `len(chars)` instead of `len(chars) - 1`. Building the answer one character at a time at the front of a string. Reversing `text` itself: a string cannot be changed.'''
),
P(
    slug='count-occurrences', title='Count Occurrences', topic='strings-and-parsing', difficulty='beginner', module=LECTURE,
    description='Count how many times the word bob occurs in a text, counting every place it starts even when two copies share a letter: slide a window of three characters along the text.',
    related=[
        {'slug': 'amazing-subarrays', 'why': 'Another count over a string where every start place matters.'},
        {'slug': 'find-all-anagrams', 'why': 'Slides a window of fixed length along a string.'},
        {'slug': 'count-duplicates', 'why': 'Counts repeats, with a table instead of a window.'},
        {'slug': 'longest-common-prefix', 'why': 'Another question about what a string starts with.'},
    ],
    statement=r'''Write `count_bob(text)`. Return the number of places in `text` where the word `bob` starts, **counting copies that overlap**.

- Matching is case-sensitive: `BOB` is not `bob`.
- In `bobob` the word starts at place 0 and at place 2, and the two copies share the `b` between them: the answer is 2.
- `1 <= len(text) <= 10**5`; the characters are letters.
- Python's `text.count("bob")` is not the rule: it never reuses a character, so it counts only 1 in `bobob`.

**Examples**

```python
count_bob("bobob")      # 2
count_bob("bobobobob")  # 4
count_bob("BobBOB")     # 0
```

In `bobobobob` the word starts at places 0, 2, 4 and 6.''',
    starter=r'''def count_bob(text):
    """How many places the word bob starts at, overlaps included."""
    ...''',
    tests=r'''import random
import re
def by_lookahead(text):
    """The same answer another way: a regular expression that looks ahead without using up characters."""
    return len(re.findall("(?=bob)", text))
rng = random.Random(23)
small = ["".join(rng.choice("bobBO") for _ in range(rng.randint(1, 14))) for _ in range(800)]
chain = "bo" * 49_999 + "b"
assert count_bob("bobob") == 2, "the two copies share a b"
assert count_bob("bobobobob") == 4
assert count_bob("BobBOB") == 0, "matching is case-sensitive"
assert count_bob("bob") == 1
assert count_bob("bo") == 0, "shorter than the word"
assert count_bob("b") == 0
assert count_bob("bbob") == 1, "a b before the word"
assert count_bob("bobb") == 1, "a b after the word"
assert count_bob("bobbob") == 2, "two copies that do not overlap"
assert count_bob("boob") == 0, "the letters are not in a row"
assert count_bob("xbobx") == 1
assert count_bob("bobBOBbob") == 2
wrong = [s for s in small if count_bob(s) != by_lookahead(s)]
assert not wrong, f"{len(wrong)} small texts went wrong, for example {wrong[0]!r}"
assert count_bob("bob" * 33_333) == 33_333, "copies that follow each other, 99,999 letters"
assert count_bob(chain) == 49_999, "99,999 letters in which every other place starts a copy"
assert count_bob("a" * 100_000) == 0''',
    hints=[
        r'''Write out `bobobob` and mark every place where `bob` starts. How many are there, and how many does `text.count("bob")` find?''',
        r'''Look at every place `i` of the text and ask whether the three characters from `i` spell `bob`: `text[i:i + 3] == "bob"`. Each place is asked once, so copies that share a letter are all counted.''',
        r'''The last place a copy can start is `len(text) - 3`, so loop `i` over `range(len(text) - 2)`. If the text is shorter than 3 the range is empty and the answer is 0.''',
    ],
    solution=r'''def count_bob(text):
    count = 0
    for i in range(len(text) - 2):
        if text[i:i + 3] == "bob":
            count += 1
    return count''',
    explanation=r'''**The idea.** A copy of `bob` is a place where it starts, so ask at every place whether the next three characters spell the word. A window of the word's length slides along the text one place at a time.

**Why not `count`.** `str.count` returns "the number of non-overlapping occurrences": after a match it resumes after the match, so in `bobob` it finds the copy at 0 and then looks at `ob`, and misses the copy at 2. The window finds both.

**Complexity.** n − 2 windows of 3 characters: O(n) time and O(1) memory. For a longer word of length m it is O(n · m), and algorithms such as Knuth-Morris-Pratt bring it to O(n).

**Where it is used.** Counting a pattern in a log or a DNA sequence where copies may overlap, and any "how many places match" question.

**Mistakes to avoid.** `text.count("bob")`. Stopping the loop one place too early, so a copy at the very end is missed. Skipping three places after a match. Comparing case-insensitively when the problem says case-sensitive.'''
),
P(
    slug='string-operations', title='String operations', topic='strings-and-parsing', difficulty='beginner', module=LECTURE,
    description='Apply three operations to a text in order: remove the capital letters, replace every vowel with a hash, then write the result twice in a row.',
    related=[
        {'slug': 'tolower', 'why': 'Uses the same range test for the capital letters.'},
        {'slug': 'isalpha', 'why': 'Decides what a character is from its code, the way the first step does.'},
        {'slug': 'fix-quadratic-string-building', 'why': 'About building the result of a loop efficiently.'},
        {'slug': 'valid-anagram', 'why': 'Another small problem about the letters of a text.'},
    ],
    statement=r'''Write `transform(text)`. Apply these three steps to `text`, in this order, and return the result:

1. Remove every capital letter `A` to `Z`.
2. Replace every vowel with `#`. The vowels are `a`, `e`, `i`, `o` and `u`.
3. Write the result twice in a row: the result followed by itself, with nothing between.

- Every other character (digits, spaces, punctuation, the small consonants) stays as it is.
- `1 <= len(text) <= 10**5`; the characters are printable ASCII.
- Capital vowels are removed in step 1, so they never reach step 2.

**Examples**

```python
transform("AbcaZeoB")  # "bc###bc###"
transform("Hi, Ann!")  # "#, nn!#, nn!"
transform("XYZ")       # ""
```

For `AbcaZeoB`: step 1 leaves `bcaeo`, step 2 gives `bc###`, step 3 gives `bc###bc###`.''',
    starter=r'''def transform(text):
    """Remove capitals, hide the vowels, write the result twice."""
    ...''',
    tests=r'''import random
def by_translation(text):
    """The same answer another way: delete and replace with translation tables."""
    capitals = {ord(c): None for c in "ABCDEFGHIJKLMNOPQRSTUVWXYZ"}
    vowels = {ord(c): "#" for c in "aeiou"}
    result = text.translate(capitals).translate(vowels)
    return result * 2
rng = random.Random(31)
pool = "abcdeiouyAEIOUXZ09 ,.!#"
small = ["".join(rng.choice(pool) for _ in range(rng.randint(1, 12))) for _ in range(800)]
big = "".join(chr(32 + (i * 13) % 95) for i in range(100_000))
assert transform("AbcaZeoB") == "bc###bc###"
assert transform("Hi, Ann!") == "#, nn!#, nn!", "H and A go, then the i becomes a hash"
assert transform("XYZ") == "", "nothing is left after the capitals go"
assert transform("AEIOUaeiou") == "#####" * 2, "capital vowels are removed first, so they never become hashes"
assert transform("abc") == "#bc#bc", "a vowel at the start"
assert transform("xyz") == "xyzxyz", "no vowel and no capital: the text twice"
assert transform("y") == "yy", "y is not a vowel"
assert transform("a") == "##"
assert transform("a1 b2") == "#1 b2#1 b2", "digits and spaces stay"
assert transform("Zebra") == "#br##br#", "Z goes, then e and a become hashes"
assert transform("A#") == "##", "a hash in the text stays"
assert transform("Q") == ""
wrong = [s for s in small if transform(s) != by_translation(s)]
assert not wrong, f"{len(wrong)} small texts went wrong, for example {wrong[0]!r}"
assert transform(big) == by_translation(big), "100,000 printable characters"''',
    hints=[
        r'''Run the three steps on `AbcaZeoB` by hand, writing the text after each step. What does each step need to know about a character?''',
        r'''Step 1 keeps a character unless it is in `"A"` to `"Z"`. Step 2 turns a character into `#` if it is in `"aeiou"` and keeps it otherwise. Step 3 is `result + result`. Do them in that order, one after the other.''',
        r'''Write one small piece of code for each step and feed the output of one into the next; collect characters in a list and `join` it, rather than adding to a string in a loop. Because capitals go first, you never have to test for capital vowels.''',
    ],
    solution=r'''def transform(text):
    kept = [c for c in text if not "A" <= c <= "Z"]
    hidden = ["#" if c in "aeiou" else c for c in kept]
    result = "".join(hidden)
    return result + result''',
    explanation=r'''**The idea.** Three small steps, each applied to the result of the one before. Step 1 filters: keep a character unless it is a capital. Step 2 maps: a vowel becomes `#`. Step 3 repeats the whole result.

**The order.** The statement fixes it, and it matters: capitals go first, so a capital vowel is removed before the vowel step and never becomes a `#`. If the vowels were hidden first (counting capital vowels as vowels), a `#` would take the place of each capital vowel and survive the removal of the capitals.

**Building the result.** Collect the characters in a list and join once, instead of adding to a string in a loop: each addition to a string makes a new string.

**Complexity.** O(n) time and O(n) memory; the result is up to twice as long as the input.

**Where it is used.** Cleaning and masking text before logging it or comparing it: remove what does not matter, replace what must be hidden, then use the result.

**Mistakes to avoid.** Doing the steps in another order. Counting `y` as a vowel. Writing a space or a separator between the two copies. Forgetting that digits, spaces and punctuation are kept.'''
),
P(
    slug='reverse-the-string', title='Reverse the String', topic='strings-and-parsing', difficulty='beginner', module=LECTURE,
    description='Reverse the order of the words of a sentence, with one space between words and none at the ends, however many spaces the text has: scan the characters, collect the words, and join them backwards.',
    related=[
        {'slug': 'simple-reverse', 'why': 'Reverses the letters of one string instead of the order of its words.'},
        {'slug': 'valid-palindrome', 'why': 'Walks through a string with two pointers, skipping what does not count.'},
        {'slug': 'longest-common-prefix', 'why': 'Another problem that reads a list of words one character at a time.'},
        {'slug': 'fix-quadratic-string-building', 'why': 'About building a string from pieces without copying it at every step.'},
    ],
    statement=r'''Write `reverse_words(text)`. Return the words of `text` in the opposite order, separated by **one** space.

- A word is a run of letters; words are separated by one or more spaces.
- The answer has no space at the start or at the end, even if `text` has some, and it has exactly one space between two words.
- A text that is only spaces has no words: return `""`.
- `1 <= len(text) <= 10**5`; the characters are letters and spaces.

**Examples**

```python
reverse_words("the sky is blue")      # "blue is sky the"
reverse_words("  hello   world  ")    # "world hello"
reverse_words("   ")                  # ""
```

The letters inside each word keep their order: only the order of the words is reversed.''',
    starter=r'''def reverse_words(text):
    """The words of text in the opposite order, one space between them."""
    ...''',
    tests=r'''import random
rng = random.Random(37)
def sentence(words, rng):
    """Words with one to three spaces between them and some at the ends, so every case of spacing is met."""
    spaces = lambda: " " * rng.randint(0, 3)
    out = spaces()
    for w in words:
        out += w + " " * rng.randint(1, 3)
    return out + spaces()
small = []
for _ in range(600):
    words = ["".join(rng.choice("abcXY") for _ in range(rng.randint(1, 4))) for _ in range(rng.randint(0, 5))]
    small.append(sentence(words, rng) or " ")
many = ["".join(rng.choice("abcdefgXYZ") for _ in range(rng.randint(1, 8))) for _ in range(12_000)]
big = sentence(many, rng)
assert len(big) <= 100_000
assert reverse_words("the sky is blue") == "blue is sky the"
assert reverse_words("  hello   world  ") == "world hello", "extra spaces everywhere"
assert reverse_words("   ") == "", "only spaces"
assert reverse_words("one") == "one", "one word"
assert reverse_words(" one") == "one" and reverse_words("one ") == "one", "a space at one end"
assert reverse_words("a b") == "b a"
assert reverse_words("ab  cd") == "cd ab", "two spaces between words become one"
assert reverse_words("Hello World") == "World Hello", "the letters keep their case and order"
assert reverse_words(" a  b   c    d ") == "d c b a"
assert reverse_words("x") == "x"
wrong = [s for s in small if reverse_words(s) != " ".join(reversed(s.split()))]
assert not wrong, f"{len(wrong)} small texts went wrong, for example {wrong[0]!r}"
assert reverse_words(big) == " ".join(reversed(big.split())), "about 100,000 characters in 12,000 words"''',
    hints=[
        r'''Reverse `  hello   world  ` by hand. Which characters of the answer come from the spaces of the input?''',
        r'''Go through the text one character at a time, building the current word. When you reach a space and a word is being built, the word is finished: save it and start a new one. A space with no word being built is an extra space: ignore it.''',
        r'''Do not forget the word that is still being built when the text ends: it is not followed by a space. Finally join the saved words in reverse order with a single space. Collect the letters of a word in a list, not by adding to a string.''',
    ],
    solution=r'''def reverse_words(text):
    words = []
    word = []
    for c in text:
        if c == " ":
            if word:
                words.append("".join(word))
                word = []
        else:
            word.append(c)
    if word:
        words.append("".join(word))
    return " ".join(reversed(words))''',
    explanation=r'''**The idea.** Split the text into words, reverse their order, and join them with single spaces. Doing the split by hand is a scan with one piece of state, the word being built: a space ends it if it is not empty, and any other character extends it.

**The last word.** The scan saves a word when it meets a space, so a word at the very end of the text, which has no space after it, has to be saved after the loop. Forgetting that line is the usual bug.

**Extra spaces.** A space that arrives while no word is being built is an extra one (at the start, at the end or after another space) and is ignored, which is how the answer ends up with exactly one space between words and none at the ends. Python's `text.split()` does the same; this version shows what it does.

**Complexity.** O(n) time and O(n) memory.

**Where it is used.** Reordering a path or a name, and the first step of the trick that reverses the words of a sentence in place: reverse the whole text, then each word.

**Mistakes to avoid.** Splitting on one space and keeping the empty pieces. Not saving the last word. Joining with `""` instead of `" "`. Reversing the letters of each word as well.'''
),
P(
    slug='amazing-subarrays', title='Amazing Subarrays', topic='strings-and-parsing', difficulty='beginner', module=LECTURE,
    description='Count the substrings of a text that start with a vowel without listing them: a vowel at place i starts n - i of them, so one pass adds those up, reported modulo 10003.',
    related=[
        {'slug': 'count-occurrences', 'why': 'Another count over the places of a string.'},
        {'slug': 'count-duplicates', 'why': 'Counts repeated values, with a table.'},
        {'slug': 'longest-palindromic-substring', 'why': 'Another question about the substrings of a text.'},
        {'slug': 'subarray-sum-equals-k', 'why': 'Counts runs of a list by their start and end places, with running totals.'},
    ],
    statement=r'''Write `count_vowel_substrings(text)`. A **substring** is a run of consecutive characters, identified by where it starts and where it ends. Count the substrings that **start with a vowel** (`a`, `e`, `i`, `o`, `u`, capital or small), and return the count **modulo 10003**.

- Equal texts at different places are different substrings and each counts: in `banana` the two copies of `ana` are two substrings.
- `1 <= len(text) <= 10**5`; the characters are letters.
- A text of 100,000 vowels has 5,000,050,000 such substrings: far too many to list, so count them without listing.

**Examples**

```python
count_vowel_substrings("ABEC")    # 6
count_vowel_substrings("banana")  # 9
count_vowel_substrings("rhythm")  # 0
```

In `ABEC` the vowel `A` starts 4 substrings (`A`, `AB`, `ABE`, `ABEC`) and the vowel `E` starts 2 (`E`, `EC`).''',
    starter=r'''def count_vowel_substrings(text):
    """Substrings that start with a vowel, modulo 10003."""
    ...''',
    tests=r'''import random
def by_listing(text):
    """The same answer another way: list every substring and look at its first character."""
    total = 0
    for i in range(len(text)):
        for j in range(i + 1, len(text) + 1):
            if text[i:j][0] in "aeiouAEIOU":
                total += 1
    return total % 10003
def by_prefix_counts(text):
    """And another: a substring ends at place j and starts at any earlier vowel, so add up the number of vowels at or before each place."""
    total = 0
    vowels = 0
    for c in text:
        if c in "aeiouAEIOU":
            vowels += 1
        total += vowels
    return total % 10003
rng = random.Random(41)
small = ["".join(rng.choice("abcdeAEXYiou") for _ in range(rng.randint(1, 14))) for _ in range(800)]
mixed = "".join(rng.choice("aeiouAEIOUbcdfghjklmnpqrstvwxyz") for _ in range(100_000))
assert count_vowel_substrings("ABEC") == 6
assert count_vowel_substrings("banana") == 9, "the vowels are at places 1, 3 and 5 of 6: 5 + 3 + 1"
assert count_vowel_substrings("rhythm") == 0, "y is not a vowel"
assert count_vowel_substrings("aaaa") == 10, "4 + 3 + 2 + 1"
assert count_vowel_substrings("a") == 1
assert count_vowel_substrings("b") == 0
assert count_vowel_substrings("AEIOU") == 15
assert count_vowel_substrings("aeiouAEIOU") == 55, "all ten are vowels: 10 x 11 / 2"
assert count_vowel_substrings("bcda") == 1, "a vowel at the last place starts one substring"
assert count_vowel_substrings("abcd") == 4, "a vowel at the first place starts all of them"
assert count_vowel_substrings("xyz") == 0
wrong = [s for s in small if count_vowel_substrings(s) != by_listing(s)]
assert not wrong, f"{len(wrong)} small texts went wrong, for example {wrong[0]!r}"
assert count_vowel_substrings("a" * 100_000) == 5_000_050_000 % 10003 == 435, "100,000 vowels: n(n + 1) / 2 substrings, modulo 10003"
assert count_vowel_substrings(mixed) == by_prefix_counts(mixed), "100,000 mixed letters"
assert count_vowel_substrings("b" * 100_000) == 0''',
    hints=[
        r'''List the substrings of `ABEC` that start with a vowel. How many start at the `A`? At the `E`? What decides how many start at one place?''',
        r'''A substring is fixed by its start and its end. If it starts at place `i`, the end can be any of the places `i, i + 1, ..., n - 1`: that is `n - i` substrings. So you only have to look at the start.''',
        r'''Go through the text once, and for every place `i` holding a vowel add `n - i` to a total. Take the total modulo 10003 at the end (Python's integers do not overflow, so once at the end is fine). Check `banana`: 5 + 3 + 1.''',
    ],
    solution=r'''def count_vowel_substrings(text):
    n = len(text)
    total = 0
    for i, c in enumerate(text):
        if c in "aeiouAEIOU":
            total += n - i
    return total % 10003''',
    explanation=r'''**The idea.** A substring is a start place and an end place. Whether it starts with a vowel depends only on its start, and for a start at place `i` the end can be any place from `i` to `n - 1`: `n - i` choices. So every vowel at place `i` adds `n - i`, and nothing needs listing.

**Counting by place.** Equal texts at different places are different substrings (`ana` twice in `banana`), which is what "start place and end place" gives for free. A text of n characters has n(n + 1) / 2 substrings in all.

**The modulo.** The total can reach about 5 × 10⁹, which does not fit a 32-bit integer, so the original problem asks for the remainder after dividing by 10003. Python's integers are unbounded, so one `% 10003` at the end gives the same result as taking it at every step.

**Complexity.** One pass: O(n) time, O(1) memory. Listing every substring is O(n²) substrings, each looked at in O(1).

**Where it is used.** Counting the places a pattern can start or end, which is how many string and array counting problems are shaped.

**Mistakes to avoid.** Counting the substrings that *end* with a vowel (`i + 1` for each vowel). Counting the vowels instead of the substrings. Missing the capital vowels. Treating `y` as a vowel. Forgetting the modulo.'''
),
P(
    slug='change-character', title='Change character', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Change at most B characters of a text of lowercase letters to leave as few different letters as possible: count the letters and give up the rarest ones first while the changes last.',
    related=[
        {'slug': 'count-duplicates', 'why': 'Starts the same way: count how often each value occurs.'},
        {'slug': 'top-k-frequent-elements', 'why': 'Also orders the values by how often they occur.'},
        {'slug': 'valid-anagram', 'why': 'Another problem decided by the count of each letter.'},
        {'slug': 'first-repeating-element', 'why': 'Counts first and decides afterwards, as this one does.'},
    ],
    statement=r'''Write `fewest_distinct(text, changes)`. You may change **at most** `changes` characters of `text` to any letters you like. Return the smallest possible number of **different** letters in the text afterwards.

- `text` has `1` to `10**5` lowercase letters and `0 <= changes <= len(text)`.
- To make a letter disappear you must change **every** copy of it.
- At least one letter always remains, because a text has at least one character.

**Examples**

```python
fewest_distinct("aaabbcdd", 0)  # 4
fewest_distinct("aaabbcdd", 3)  # 2
fewest_distinct("aaabbcdd", 8)  # 1
```

With 3 changes, change the `c` (1 change) and the two `b`s (2 changes) to `a`: only `a` and `d` are left.''',
    starter=r'''def fewest_distinct(text, changes):
    """The smallest number of different letters after at most `changes` changes."""
    ...''',
    tests=r'''import random
from itertools import combinations
def by_kept_letters(text, changes):
    """The same answer another way: try every set of letters to keep, and take the smallest that costs at most `changes`."""
    letters = sorted(set(text))
    for size in range(1, len(letters) + 1):
        for keep in combinations(letters, size):
            cost = sum(1 for c in text if c not in keep)
            if cost <= changes:
                return size
def by_largest_first(text, changes):
    """And another: keep the largest groups, as few as will do."""
    sizes = sorted((text.count(c) for c in set(text)), reverse=True)
    for k in range(1, len(sizes) + 1):
        if len(text) - sum(sizes[:k]) <= changes:
            return k
rng = random.Random(47)
small = []
for _ in range(700):
    text = "".join(rng.choice("abcdef") for _ in range(rng.randint(1, 10)))
    small.append((text, rng.randint(0, len(text))))
weights = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610, 987, 1597, 2584, 4181, 6765, 10946, 17711, 28657, 5, 7, 11, 9]
big = "".join(chr(97 + i) * w for i, w in enumerate(weights))
big = "".join(rng.sample(big, len(big)))
assert fewest_distinct("aaabbcdd", 0) == 4
assert fewest_distinct("aaabbcdd", 3) == 2
assert fewest_distinct("aaabbcdd", 8) == 1
assert fewest_distinct("aaabbcdd", 1) == 3, "the one change removes c"
assert fewest_distinct("aaabbcdd", 2) == 3, "the next group has two copies and only one change is left"
assert fewest_distinct("aaabbcdd", 5) == 1, "c, b and d cost 1 + 2 + 2"
assert fewest_distinct("a", 0) == 1 and fewest_distinct("a", 1) == 1, "one letter is the least there can be"
assert fewest_distinct("abc", 0) == 3
assert fewest_distinct("abc", 1) == 2
assert fewest_distinct("abc", 2) == 1
assert fewest_distinct("abc", 3) == 1, "more changes than letters do not go below one"
assert fewest_distinct("aabbbcccc", 4) == 2, "a costs 2, then b costs 3 and only 2 are left"
assert fewest_distinct("aabbbcccc", 5) == 1
assert fewest_distinct("zzzz", 4) == 1
wrong = [(t, c) for t, c in small if fewest_distinct(t, c) != by_kept_letters(t, c)]
assert not wrong, f"{len(wrong)} small texts went wrong, for example {wrong[0]}"
for changes in [0, 5, 60, 400, 3000, 20000, 60000, len(big)]:
    assert fewest_distinct(big, changes) == by_largest_first(big, changes), f"changes = {changes} on a text of {len(big)} letters"''',
    hints=[
        r'''For `aaabbcdd` the letters occur 3, 2, 1 and 2 times. What does it cost to make `c` disappear? To make `b` disappear? Which letters are cheapest to remove?''',
        r'''A letter is gone only when every copy of it is changed, and the changed characters can become a letter that stays. So removing a letter costs as many changes as it has copies, and you should remove the cheapest letters first.''',
        r'''Count the letters, sort the counts from smallest to largest, and walk through them: if the next count is more than the changes you have left, stop; otherwise spend that many changes and count one letter fewer. Return the letters left, but never less than 1.''',
    ],
    solution=r'''def fewest_distinct(text, changes):
    count = {}
    for c in text:
        count[c] = count.get(c, 0) + 1
    sizes = sorted(count.values())
    left = len(sizes)
    for size in sizes:
        if size > changes:
            break
        changes -= size
        left -= 1
    return max(left, 1)''',
    explanation=r'''**The idea.** To get rid of a letter you must change every copy of it, and each changed character becomes some letter that stays. So the cost of removing a letter is its count, and to remove as many letters as possible with a fixed budget you remove the cheapest ones first.

**Why greedy is right.** Removing r letters costs the sum of their counts, which is smallest when they are the r rarest. If r letters can be removed at all, the r rarest can.

**The floor of one.** If the budget is large enough to remove every group, the last removal is not needed: the changed characters have to become some letter, so at least one stays. `max(left, 1)` covers it.

**Complexity.** Counting is O(n), the sort is O(k log k) for k different letters (at most 26 here), so O(n) in all.

**Where it is used.** Reducing the variety of a text or a column of values at the least cost, and the pattern "count, sort the counts, spend a budget from the cheap end".

**Mistakes to avoid.** Removing the most frequent letters first. Using `>=` and wasting a change that would exactly pay for a group. Returning 0 when everything can be removed. Counting positions instead of copies.'''
),
]
