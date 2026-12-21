# Python Refresher, lesson 03 (Dictionaries): three problems on counting, grouping and merging with a dictionary.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/py-refresher-03-dicts.py
LECTURE = 'learn/00-python-refresher/03-dictionaries/README.md'

PROBLEMS = [
P(
    slug='word-frequencies', title='Word Frequencies', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Count how often each word appears in a text, ignoring case and the punctuation at the ends of words, with a dictionary.',
    related=[
        {'slug': 'group-words-by-length', 'why': 'The sibling of counting: each key holds a list instead of a number.'},
        {'slug': 'merge-shopping-lists', 'why': 'Adds counts from two dictionaries into one.'},
    ],
    statement=r'''Write `word_frequencies(text)` which returns a dictionary from each **word** to the number of times it appears.

- Words are separated by whitespace. Ignore case (`"The"` and `"the"` are one word).
- Remove these punctuation marks from the **start and the end** of a word: `. , ! ? ; : " '` (but not from the middle: `don't` stays `don't`).
- A piece that is only punctuation is not a word, and is left out.
- The keys must come in the order the words first appear.

**Examples**

```python
word_frequencies("To be, or not to be!")    # {'to': 2, 'be': 2, 'or': 1, 'not': 1}
word_frequencies("Don't stop. Don't!")      # {"don't": 2, 'stop': 1}
word_frequencies("")                        # {}
```''',
    starter=r'''def word_frequencies(text):
    """Return {word: count}, ignoring case and punctuation at the ends of words."""
    ...''',
    tests=r'''assert word_frequencies("To be, or not to be!") == {"to": 2, "be": 2, "or": 1, "not": 1}
assert list(word_frequencies("To be, or not to be!")) == ["to", "be", "or", "not"]
assert word_frequencies("Don't stop. Don't!") == {"don't": 2, "stop": 1}
assert word_frequencies("") == {}
assert word_frequencies("   ") == {}
assert word_frequencies("... !!! ,") == {}
assert word_frequencies("a A a") == {"a": 3}
assert word_frequencies('"Hello," she said; "hello!"') == {"hello": 2, "she": 1, "said": 1}
assert word_frequencies("well-known well-known") == {"well-known": 2}
assert word_frequencies("one\ttwo\nthree  one") == {"one": 2, "two": 1, "three": 1}
words = ["w" + str(i % 500) for i in range(100000)]
got = word_frequencies(" ".join(words))
assert len(got) == 500 and all(v == 200 for v in got.values()) and list(got)[:2] == ["w0", "w1"]''',
    solution=r'''def word_frequencies(text):
    counts = {}
    for piece in text.lower().split():
        word = piece.strip(".,!?;:\"'")
        if word:
            counts[word] = counts.get(word, 0) + 1
    return counts''',
    explanation=r'''Counting is the classic dictionary job: the keys are the words and the values are how many. `counts.get(word, 0) + 1` reads the count so far (0 for a new word), adds one and stores it, so the code never reads a missing key. A dictionary keeps the order keys were first added in, which gives the order the problem asks for.

`strip` with a set of characters removes them from **both ends only**, so `don't` keeps its apostrophe. A piece such as `"..."` becomes `''`, which is false, so the `if word:` leaves it out. `collections.Counter(words)` does the counting in one line.''',
    hints=[
        r'''Make the text lower case first, then split it on whitespace.''',
        r'''`piece.strip(chars)` removes any of those characters from both ends of the piece.''',
        r'''Use `counts.get(word, 0) + 1` so a new word starts at 0, and skip words that became empty.''',
    ],
),
P(
    slug='group-words-by-length', title='Group Words by Length', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Group words into a dictionary from word length to the list of words of that length, keeping the order the words came in.',
    related=[
        {'slug': 'word-frequencies', 'why': 'Counting is grouping where each group only needs a number.'},
        {'slug': 'merge-shopping-lists', 'why': 'Another dictionary built from other data without changing it.'},
    ],
    statement=r'''Write `group_by_length(words)` which returns a dictionary whose **keys are lengths** and whose **values are lists** of the words with that length.

- Inside each list the words keep the order they had in `words`, and repeats are kept.
- The keys come in the order each length is first met.
- An empty list gives an empty dictionary. Do not change `words`.

**Examples**

```python
group_by_length(["a", "to", "be", "the", "cat", "is"])
# {1: ['a'], 2: ['to', 'be', 'is'], 3: ['the', 'cat']}
group_by_length(["hi", "hi"])    # {2: ['hi', 'hi']}
group_by_length([])              # {}
```''',
    starter=r'''def group_by_length(words):
    """Return {length: [words of that length]}."""
    ...''',
    tests=r'''assert group_by_length(["a", "to", "be", "the", "cat", "is"]) == {1: ["a"], 2: ["to", "be", "is"], 3: ["the", "cat"]}
assert list(group_by_length(["a", "to", "be", "the", "cat", "is"])) == [1, 2, 3]
assert list(group_by_length(["ccc", "a", "bb"])) == [3, 1, 2]
assert group_by_length(["hi", "hi"]) == {2: ["hi", "hi"]}
assert group_by_length([]) == {}
assert group_by_length([""]) == {0: [""]}
assert group_by_length(["abc", "xyz", "abc"]) == {3: ["abc", "xyz", "abc"]}
words = ["w"]
out = group_by_length(words)
out[1].append("z")
assert words == ["w"]
a = group_by_length(["x", "yy"])
b = group_by_length(["x", "yy"])
a[1].append("q")
assert b[1] == ["x"]
big = [("x" * (i % 30)) for i in range(100000)]
got = group_by_length(big)
assert sorted(got) == list(range(30)) and sum(len(v) for v in got.values()) == 100000 and len(got[0]) > 3000''',
    solution=r'''def group_by_length(words):
    groups = {}
    for word in words:
        n = len(word)
        if n not in groups:
            groups[n] = []
        groups[n].append(word)
    return groups''',
    explanation=r'''Grouping is counting's sibling: each key holds a **list**. The first time a length is met there is no list for it, so the code makes an empty one with `if n not in groups`, and then appends. Without that check, `groups[n].append(word)` raises `KeyError` on the first word of each length. `collections.defaultdict(list)` does that step for you.

The tests also check that two calls do not share their lists: a function that kept one dictionary outside itself would leak the lists from one call into the next.''',
    hints=[
        r'''The key is `len(word)`, and the value is a list. What does the first word of a new length need?''',
        r'''Check `n not in groups` and put an empty list there, then `append`.''',
        r'''Make the dictionary inside the function, not outside it.''',
    ],
),
P(
    slug='merge-shopping-lists', title='Merge Shopping Lists', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Merge two shopping lists, given as dictionaries from item to quantity, so that an item on both lists has its quantities added.',
    related=[
        {'slug': 'word-frequencies', 'why': 'The same get-and-add step, with a count that starts at 0.'},
        {'slug': 'group-words-by-length', 'why': 'Another new dictionary built from data you must not change.'},
    ],
    statement=r'''Write `merge_lists(first, second)` which returns a **new** dictionary from item to quantity:

- an item on only one list keeps its quantity,
- an item on both lists has the two quantities **added**,
- the keys come in this order: first the items of `first` (in its order), then the items only `second` has (in its order).

Do not change `first` or `second`.

**Examples**

```python
merge_lists({"milk": 1, "eggs": 12}, {"eggs": 6, "tea": 1})
# {'milk': 1, 'eggs': 18, 'tea': 1}
merge_lists({}, {"tea": 2})       # {'tea': 2}
```''',
    starter=r'''def merge_lists(first, second):
    """Return a new dict with the quantities of both lists added."""
    ...''',
    tests=r'''assert merge_lists({"milk": 1, "eggs": 12}, {"eggs": 6, "tea": 1}) == {"milk": 1, "eggs": 18, "tea": 1}
assert list(merge_lists({"milk": 1, "eggs": 12}, {"eggs": 6, "tea": 1})) == ["milk", "eggs", "tea"]
assert list(merge_lists({"b": 1}, {"a": 1, "b": 1})) == ["b", "a"]
assert merge_lists({}, {"tea": 2}) == {"tea": 2}
assert merge_lists({"tea": 2}, {}) == {"tea": 2}
assert merge_lists({}, {}) == {}
assert merge_lists({"a": 0}, {"a": 0}) == {"a": 0}
assert merge_lists({"a": 1.5}, {"a": 2}) == {"a": 3.5}
first = {"x": 1}
second = {"x": 2, "y": 3}
out = merge_lists(first, second)
assert first == {"x": 1} and second == {"x": 2, "y": 3}
out["x"] = 99
assert first == {"x": 1}
big1 = {i: 1 for i in range(50000)}
big2 = {i: 2 for i in range(25000, 75000)}
got = merge_lists(big1, big2)
assert len(got) == 75000 and got[0] == 1 and got[30000] == 3 and got[74999] == 2''',
    solution=r'''def merge_lists(first, second):
    total = dict(first)
    for item, quantity in second.items():
        total[item] = total.get(item, 0) + quantity
    return total''',
    explanation=r'''`dict(first)` makes a **copy**, so adding to `total` does not change `first`. Then for each item of `second`, `total.get(item, 0) + quantity` is the quantity so far (0 if the item is new) plus this one. A new item is added at the end, which is the order the problem asks for.

A mistake to avoid: `total = first` is not a copy, it is a second name for the same dictionary, and the loop would change `first`. The tests check that.''',
    hints=[
        r'''Start from a copy of `first`. Why is `total = first` not enough?''',
        r'''Go through `second.items()`. What is the quantity so far for an item that is not in `total` yet?''',
        r'''`total.get(item, 0) + quantity` reads and adds in one step.''',
    ],
),
]
