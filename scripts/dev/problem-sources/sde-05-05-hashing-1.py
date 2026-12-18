# SDE Program, track 05, lecture 49 (Hashing 1). The problem map sets eight coding problems for this lecture's day (Day 50). Seven are on the site already and were taught in lectures 19 and 20
# (Longest Consecutive Sequence, Shaggy and distances, Sub-array with 0 sum, Largest Continuous Sequence Zero Sum, Distinct Numbers in Window, Colorful Number, Check Palindrome - II). One is new:
# Sort Array in given Order. The lecture also uses Group Anagrams (on the site) and adds one problem of its own, the longest run with as many 0s as 1s, which turns a count of two values into a zero-sum run.
# Every answer is checked against a slow version that tries everything on small inputs; the big inputs have answers that are worked out another way.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-05-05-hashing-1.py
LECTURE = 'sde-program/05-advanced-dsa-2/05-hashing-1/README.md'

PROBLEMS = [
P(
    slug='sort-array-in-given-order', title='Sort Array in given Order', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Sort a list so that its numbers come in the order of a second list, and the numbers that are not in the second list come last, smallest first: count each number once, then walk the order.',
    related=[
        {'slug': 'group-anagrams', 'why': 'Another table whose key says where an item goes: here the key is the place in the order, there the sorted letters.'},
        {'slug': 'anagram-pairs', 'why': 'Counting letters into a table is the same step that decides whether two words are alike.'},
        {'slug': 'common-elements', 'why': 'Two lists compared through a table of counts.'},
    ],
    statement=r'''Write `sort_in_order(a, b)`. Return the numbers of `a` sorted by this rule:

- The numbers that appear in `b` come first, **in the order of `b`**, and each is written as many times as it appears in `a`.
- The numbers of `a` that are not in `b` come after them, **smallest first**, with their repeats.
- `b` has **different** numbers, and may have numbers that are not in `a` (they give nothing). `a` can repeat numbers.
- `0 <= len(a), len(b) <= 10**5` and `-10**9 <= value <= 10**9`. Do not change `a` or `b`.
- Trying every number of `b` against all of `a` takes up to 10 billion looks. Aim for O(n log n) at most.

**Examples**

```python
sort_in_order([5, 3, 9, 3, 7, 5, 1, 9], [9, 3, 5])
# [9, 9, 3, 3, 5, 5, 1, 7]
sort_in_order([4, 2, 2, 8], [2, 3])     # [2, 2, 4, 8]
sort_in_order([6, 1, 6], [])            # [1, 6, 6]
```''',
    starter=r'''def sort_in_order(a, b):
    """The numbers of a: first those of b in b's order, then the rest, smallest first."""
    ...''',
    tests=r'''assert sort_in_order([5, 3, 9, 3, 7, 5, 1, 9], [9, 3, 5]) == [9, 9, 3, 3, 5, 5, 1, 7]
assert sort_in_order([4, 2, 2, 8], [2, 3]) == [2, 2, 4, 8]
assert sort_in_order([6, 1, 6], []) == [1, 6, 6]
assert sort_in_order([], [1, 2]) == []
assert sort_in_order([], []) == []
assert sort_in_order([3, 1, 2], [3, 1, 2]) == [3, 1, 2]
assert sort_in_order([3, 1, 2], [2, 1, 3]) == [2, 1, 3]
assert sort_in_order([2, 2, 2], [2]) == [2, 2, 2]
assert sort_in_order([-1, 5, -3, 5], [5]) == [5, 5, -3, -1]
assert sort_in_order([10**9, -10**9, 0], [0]) == [0, -10**9, 10**9]
assert sort_in_order([7, 7, 1], [8, 9]) == [1, 7, 7], "values of b that are not in a give nothing"
a = [4, 1, 4]
b = [4]
sort_in_order(a, b)
assert a == [4, 1, 4] and b == [4], "do not change the inputs"


def slow(a, b):
    out = []
    left = list(a)
    for x in b:
        out += [y for y in left if y == x]
        left = [y for y in left if y != x]
    return out + sorted(left)


seed = 5
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    n = seed % 14
    a = []
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        a.append(seed % 9 - 3)
    b = []
    for v in range(-4, 7):
        seed = (seed * 75 + 74) % 65537
        if seed % 3 == 0:
            b.append(v)
    seed = (seed * 75 + 74) % 65537
    if seed % 2 == 0:
        b.reverse()
    assert sort_in_order(a, b) == slow(a, b), f"{a}, {b}"

# 100,000 numbers from 0 to 4,999 and an order of 1,000 values.
seed = 17
a = []
for _ in range(100000):
    seed = (seed * 7919 + 13) % 1000003
    a.append(seed % 5000)
b = list(range(4995, -1, -5))
rank = {v: i for i, v in enumerate(b)}
assert sort_in_order(a, b) == sorted(a, key=lambda v: (rank.get(v, len(b)), v))
assert sort_in_order(list(range(100000, 0, -1)), []) == list(range(1, 100001))
assert sort_in_order([7] * 100000, [7]) == [7] * 100000''',
    solution=r'''def sort_in_order(a, b):
    count = {}
    for x in a:
        count[x] = count.get(x, 0) + 1
    out = []
    for x in b:
        if x in count:
            out += [x] * count[x]
            del count[x]
    for x in sorted(count):
        out += [x] * count[x]
    return out''',
    explanation=r'''**The idea.** Where a number goes depends only on **which number it is**, not on where it stood in `a`. So count each number once in a table (a dictionary from a number to how often it appears), and the order of `a` stops mattering.

**Walking the order.** Go through `b`. For each number that is in the table, write it as many times as it was counted, then delete it from the table: what is left in the table afterwards is exactly the numbers of `a` that are not in `b`. Write those smallest first, again as often as they were counted.

**Why delete.** Deleting is what separates "in `b`" from "not in `b`" without a second look-up, and it makes the last step free of any number already written.

**Checking it.** The tests compare with picking the items of `a` out for each number of `b` (the slow way), on 300 random lists with repeats, negative numbers and values of `b` that are not in `a`, and with 100,000 numbers checked against one sort with the key (place in `b`, value).

**Complexity.** O(n + m) for the counting and the walk, plus O(r log r) for the r different numbers that are not in `b`: at most O(n log n). Mistakes to avoid: writing a number of `b` once instead of as often as it was counted, forgetting to delete (the number is written again with the rest), and sorting the rest by the order it was first seen instead of by value.''',
    hints=[
        r'''Does the place of a number in `a` matter, or only which number it is? What could you keep instead of the list?''',
        r'''Count each number of `a` in a dictionary. Then go through `b`: write each number as often as you counted it.''',
        r'''After the walk, delete each number you wrote from the dictionary. What is left is what is not in `b`: write those in sorted order.''',
    ],
),
P(
    slug='longest-equal-zeros-and-ones', title='Longest run with equal 0s and 1s', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Find the longest run of a list of 0s and 1s that has as many 0s as 1s: change every 0 to -1 and the run is a zero-sum run, found with the first place of each running total.',
    related=[
        {'slug': 'largest-continuous-sequence-zero-sum', 'why': 'The same search once the 0s are written as -1: the longest run that adds up to 0.'},
        {'slug': 'sub-array-with-0-sum', 'why': 'The yes-or-no form of the same two equal running totals.'},
        {'slug': 'longest-consecutive-sequence', 'why': 'Another longest-run question answered with one table.'},
    ],
    statement=r'''Write `longest_equal(bits)`. `bits` is a list of 0s and 1s. Return the **length** of the longest run of neighbouring items that has as many 0s as 1s. Return `0` if there is no such run.

- `0 <= len(bits) <= 10**5`. A run has one or more items, and the whole list is a run.
- A run with as many 0s as 1s has an even length.
- Trying every start and end takes about 5 billion looks for the largest test. Aim for O(n).

**Examples**

```python
longest_equal([1, 1, 0, 1, 0, 0, 0, 1])   # 8
longest_equal([1, 1, 1, 0])                # 2
longest_equal([0, 0, 0])                   # 0
```''',
    starter=r'''def longest_equal(bits):
    """The length of the longest run with as many 0s as 1s, or 0."""
    ...''',
    tests=r'''assert longest_equal([1, 1, 0, 1, 0, 0, 0, 1]) == 8
assert longest_equal([1, 1, 1, 0]) == 2
assert longest_equal([0, 0, 0]) == 0
assert longest_equal([]) == 0
assert longest_equal([1]) == 0
assert longest_equal([0, 1]) == 2
assert longest_equal([1, 0, 0]) == 2
assert longest_equal([0, 0, 1, 0, 1, 1, 1]) == 6
assert longest_equal([1, 1, 0, 0, 1, 1, 1, 1]) == 4
assert longest_equal([1, 0, 1, 1, 0, 0]) == 6


def slow(bits):
    best = 0
    for s in range(len(bits)):
        zeros = ones = 0
        for e in range(s, len(bits)):
            if bits[e] == 0:
                zeros += 1
            else:
                ones += 1
            if zeros == ones:
                best = max(best, e - s + 1)
    return best


seed = 5
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    n = seed % 16
    bits = []
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        bits.append(seed % 2)
    assert longest_equal(bits) == slow(bits), f"{bits}"

assert longest_equal([0, 1] * 50000) == 100000
assert longest_equal([1] * 99999 + [0]) == 2
assert longest_equal([1] * 50000 + [0] * 50000) == 100000
assert longest_equal([1] * 100000) == 0
assert longest_equal([1] * 60000 + [0] * 40000) == 80000''',
    solution=r'''def longest_equal(bits):
    first = {0: -1}
    total = 0
    best = 0
    for i, b in enumerate(bits):
        total += 1 if b == 1 else -1
        if total in first:
            best = max(best, i - first[total])
        else:
            first[total] = i
    return best''',
    explanation=r'''**The idea.** Write every 0 as -1. A run has as many 0s as 1s exactly when its items now add up to 0. The longest run that adds up to 0 is the problem of the last lecture on hashing: two **equal running totals** as far apart as possible.

**Keeping the table.** Keep the running total, and a dictionary from each total to the **first** place it was seen. The total 0 is there before the first item, at place -1, so a run that starts at the very beginning is found. When the total has been seen before, the run between the two places adds up to 0: its length is the difference of the places. Do not overwrite the first place: the earlier the place, the longer the run.

**Checking it.** The tests compare with counting 0s and 1s for every start and end, on 300 random lists, and use lists of 100,000 items whose answer is known: `[0, 1]` repeated gives the whole list; 60,000 ones then 40,000 zeros give 80,000 (the 40,000 zeros with the 40,000 ones next to them).

**Complexity.** O(n) time and O(n) memory. Mistakes to avoid: starting with an empty table (a run from the first item is lost), writing a later place over an earlier one, and counting the 0s as 0 instead of -1.''',
    hints=[
        r'''If every 0 counted as -1 and every 1 as +1, what would "as many 0s as 1s" mean for the sum of a run?''',
        r'''A run adds up to 0 when two running totals are equal. Remember the first place each total was seen, in a dictionary.''',
        r'''Start the dictionary with the total 0 at place -1, so that a run that starts at the first item counts. When a total repeats, the length is the difference of the places.''',
    ],
),
]
