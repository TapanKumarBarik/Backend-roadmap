# SDE Program, track 03, lecture 29 (Problem Solving 3). The problem map sets no coding problem for this lecture's day (Day 30), so the five here are our own: five "fix the bug" problems, one for
# each of five bugs that the Track 03 lectures meet again and again. Each starting code has a bug that passes some of the tests and fails others, so that the learner has to read what fails, work
# out the smallest input that shows it, and fix one thing at a time (two of the five have a second bug that only shows once the first is fixed). Each solution is the code with the bug fixed.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-03-13-problem-solving-3.py
LECTURE = 'sde-program/03-problem-solving-foundations-2/13-problem-solving-3/README.md'

PROBLEMS = [
P(
    slug='fix-top-words', title='Fix the Top Words', topic='debugging', difficulty='beginner', module=LECTURE,
    description='A function that returns the k most frequent words gets the order of equal counts wrong: sorting by the count alone leaves ties in the order the words first appeared.',
    related=[
        {'slug': 'python-dict-grouping-and-counter', 'why': 'Counting with a dict, the first half of this function.'},
        {'slug': 'group-anagrams', 'why': 'Another problem that groups by a key.'},
        {'slug': 'fix-longest-run', 'why': 'Another bug that the tests find only for some inputs.'},
    ],
    statement=r'''`top_words(text, k)` should return the `k` most frequent words of `text`, as a list, the most frequent first. `text` is lowercase words separated by spaces (there may be extra spaces). **Words with the same count must be in alphabetical order**: `"a"` before `"b"`. If there are fewer than `k` different words, return all of them. An empty text gives an empty list.

The code in the editor has a bug. Run the tests, read what fails, and fix it.

- `0 <= k`, and `text` has up to 100,000 words.
- A word's count is the number of times it appears.

**Examples**

```python
top_words("the cat the dog the end", 2)
# ["the", "cat"]
top_words("b a b c a d", 2)  # ["a", "b"]
top_words("hello", 3)  # ["hello"]
```

In the second example `a` and `b` each appear twice, and `a` comes first because it is alphabetically earlier, even though `b` was seen first.

**Observed:** `top_words("the cat the dog the end", 2)` is right, and so is every call where the counts are all different, but `top_words("b a b c a d", 2)` returns `["b", "a"]`.''',
    starter=r'''def top_words(text, k):
    counts = {}
    for word in text.split():
        counts[word] = counts.get(word, 0) + 1
    ranked = sorted(counts, key=counts.get, reverse=True)
    return ranked[:k]''',
    tests=r'''assert top_words("the cat the dog the end", 2) == ["the", "cat"]
assert top_words("b a b c a d", 2) == ["a", "b"]
assert top_words("hello", 3) == ["hello"]
assert top_words("", 2) == []
assert top_words("a b c", 0) == []
assert top_words("a a b", 1) == ["a"]
assert top_words("b b a", 1) == ["b"]
assert top_words("x y z", 3) == ["x", "y", "z"]
assert top_words("z y x", 3) == ["x", "y", "z"], "all counts equal: alphabetical"
assert top_words("b  a   b c  a d", 2) == ["a", "b"], "extra spaces"
assert top_words("one two two three three three", 3) == ["three", "two", "one"]
assert top_words("c c b b a a d", 4) == ["a", "b", "c", "d"]
assert top_words("pear apple pear fig apple fig kiwi", 3) == ["apple", "fig", "pear"]
assert top_words("pear apple pear fig apple fig kiwi", 10) == ["apple", "fig", "pear", "kiwi"]

from collections import Counter

seed = 4
words = []
for _ in range(60000):
    seed = (seed * 75 + 74) % 65537
    words.append("w" + str(seed % 300))
text = " ".join(words)
counts = Counter(words)
expected = sorted(counts, key=lambda w: (-counts[w], w))
assert top_words(text, 25) == expected[:25]
assert top_words(text, 1000) == expected
assert top_words(text, 0) == []''',
    hints=[
        r'''Find an input where the answer is wrong. `top_words("b a b c a d", 2)` returns `["b", "a"]`. What do `a` and `b` have in common, and what is different about how they are ordered in the answer?''',
        r'''When two words have the same count, `sorted(..., key=counts.get, reverse=True)` keeps them in the order the dict has them, which is the order in which each word first appeared. Nothing in the code looks at the words themselves.''',
        r'''Sort by **two** things: the count, biggest first, and then the word, smallest first. A tuple key does this: `key=lambda w: (-counts[w], w)` (the minus makes the biggest count come first without `reverse=True`, which would also reverse the words).''',
    ],
    solution=r'''def top_words(text, k):
    counts = {}
    for word in text.split():
        counts[word] = counts.get(word, 0) + 1
    ranked = sorted(counts, key=lambda w: (-counts[w], w))
    return ranked[:k]''',
    explanation=r'''**The bug class: a sort that does not say what to do with ties.** `sorted(counts, key=counts.get, reverse=True)` compares only the counts. When two words have the same count Python's sort is **stable**: it keeps them in the order they were in before, and that order is the order in which the dict first saw the words. So every test where the counts are all different passes, and a tie gives the order of first appearance and not the alphabetical order the problem asks for. The `reverse=True` in the code does not help with ties: Python keeps equal items in their original order even then. And with a tuple key `(counts[w], w)` it would put the words in reverse alphabetical order, which is why the fix writes the count with its sign changed instead.

**How to find it.** The failing test is `"b a b c a d"` with `k = 2`. Make it smaller: `"b a b a"` already fails. The two words have the same count and the answer has them in the order they were seen. A bug that shows only when two values are equal is nearly always a missing tie-break.

**The fix.** Sort by a **tuple**: the count with its sign changed (so the biggest comes first) and then the word. `key=lambda w: (-counts[w], w)` says "biggest count first, and among equal counts the alphabetically smallest".

**Also in the tests.** Extra spaces (`split()` with no argument already handles them), `k` bigger than the number of different words, `k = 0`, and an empty text.

**Complexity.** O(n) to count and O(m log m) to sort the m different words.''',
),
P(
    slug='fix-insert-position', title='Fix the Insert Position', topic='debugging', difficulty='intermediate', module=LECTURE,
    description='A binary search for where to insert a number into a sorted list has two off-by-one slips: it cannot return a position past the end, and for equal numbers it lands after them.',
    related=[
        {'slug': 'search-in-rotated-sorted-array', 'why': 'Another binary search whose boundaries are easy to get wrong.'},
        {'slug': 'find-minimum-in-rotated-sorted-array', 'why': 'Another binary search on a sorted list that has been turned.'},
        {'slug': 'fix-range-sum', 'why': 'Another off-by-one that shows only at one end.'},
    ],
    statement=r'''`insert_position(a, target)` should return the **index at which `target` can be inserted** into the sorted list `a` (smallest first, repeats allowed) to keep it sorted, and if `target` is already in the list, the index of the **first** copy (insert before the equal numbers). The index can be `len(a)` when `target` is bigger than everything.

The code in the editor has a bug (or two). Run the tests, read what fails, and fix it.

- `0 <= len(a) <= 100,000`, and `a` is sorted from smallest to largest.
- Do it in `O(log n)`: the large tests have 100,000 numbers and many calls.

**Examples**

```python
insert_position([1, 3, 5, 6], 5)  # 2
insert_position([1, 3, 5, 6], 2)  # 1
insert_position([1, 3, 5, 6], 7)  # 4
insert_position([1, 3, 3, 3, 8], 3)  # 1
```

**Observed:** `insert_position([1, 3, 5, 6], 2)` is right, and so is every call where `target` is not in the list and not bigger than everything. But `insert_position([1, 3, 5, 6], 5)` returns 3, `insert_position([1, 3, 5, 6], 7)` returns 3 and `insert_position([1, 3, 3, 3, 8], 3)` returns 4.''',
    starter=r'''def insert_position(a, target):
    lo, hi = 0, len(a) - 1
    while lo < hi:
        mid = (lo + hi) // 2
        if a[mid] <= target:
            lo = mid + 1
        else:
            hi = mid
    return lo''',
    tests=r'''assert insert_position([1, 3, 5, 6], 5) == 2
assert insert_position([1, 3, 5, 6], 2) == 1
assert insert_position([1, 3, 5, 6], 7) == 4
assert insert_position([1, 3, 5, 6], 0) == 0
assert insert_position([1, 3, 3, 3, 8], 3) == 1
assert insert_position([], 5) == 0
assert insert_position([5], 5) == 0
assert insert_position([5], 3) == 0
assert insert_position([5], 7) == 1
assert insert_position([2, 2, 2, 2], 2) == 0
assert insert_position([2, 2, 2, 2], 3) == 4
assert insert_position([2, 2, 2, 2], 1) == 0
assert insert_position([1, 2, 4, 4, 4, 9], 4) == 2
assert insert_position([1, 2, 4, 4, 4, 9], 10) == 6
assert insert_position([-5, -1, 0, 7], -1) == 1
assert insert_position([-5, -1, 0, 7], -9) == 0

from bisect import bisect_left

seed = 5
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    numbers = []
    for _ in range(seed % 12):
        seed = (seed * 75 + 74) % 65537
        numbers.append(seed % 15 - 5)
    numbers.sort()
    for target in range(-7, 12):
        assert insert_position(numbers, target) == bisect_left(numbers, target), f"{numbers}, {target}"

big = [i // 3 for i in range(100000)]
for target in [-1, 0, 1, 500, 33332, 33333, 33334, 50000]:
    assert insert_position(big, target) == bisect_left(big, target), f"target {target}"
a = [1, 3, 5]
insert_position(a, 4)
assert a == [1, 3, 5], "the list is left as it was"''',
    hints=[
        r'''Which calls fail? `insert_position([1, 3, 5, 6], 7)` returns 3 and the answer is 4. What is the biggest index the code could ever return, and what is the biggest index the problem allows?''',
        r'''The search looks at the range `lo` to `hi`, and `hi` starts at `len(a) - 1`. But the answer can be `len(a)`: "after the last number" is a place too. So the range of possible answers is `0` to `len(a)`, and `hi` should start at `len(a)`.''',
        r'''`insert_position([1, 3, 5, 6], 5)` returns 3 too, and 5 is inside the list: that is a second bug. The condition `a[mid] <= target` moves `lo` past the equal numbers. To stop at the **first** one, move `lo` only while `a[mid] < target`. Fix one thing, run the tests, then the other.''',
    ],
    solution=r'''def insert_position(a, target):
    lo, hi = 0, len(a)
    while lo < hi:
        mid = (lo + hi) // 2
        if a[mid] < target:
            lo = mid + 1
        else:
            hi = mid
    return lo''',
    explanation=r'''**The bug class: off-by-one at the boundary of a search.** The binary search keeps the range `lo` to `hi` in which the answer can be, and both ends have to be right. Two slips here:

1. **`hi` starts at `len(a) - 1`.** But "insert after the last number" is a possible answer, so the answer ranges over `0` to `len(a)`, which is `len(a) + 1` places and not `len(a)`. With `hi = len(a) - 1` the function can never return `len(a)`, so every target bigger than the whole list is wrong. A list of one number shows it: `insert_position([5], 7)` returns 0.
2. **`a[mid] <= target`** moves `lo` to the right of an equal number, so for repeats it finds the place **after** them. To find the place **before** the first equal number, move `lo` only while the middle is strictly smaller: `a[mid] < target`. The result is what `bisect_left` returns.

**Two bugs, one at a time.** Fixing only the first leaves the repeats failing, and fixing only the second leaves the large targets failing. A fix that makes some tests pass and leaves others failing is progress, not a failure: each remaining failure points at the next bug.

**How to find them.** Shrink the input: `[5]` with `7` fails, and it has one number. Then look at the code with that input and follow it by hand: `lo = 0`, `hi = 0`, the loop does not run, and the code returns 0.

**Complexity.** O(log n) per call. Mistakes to avoid: `lo = mid` instead of `mid + 1` (an infinite loop), and testing on lists where the target is always inside the range.''',
),
P(
    slug='fix-range-sum', title='Fix the Range Sum', topic='debugging', difficulty='beginner', module=LECTURE,
    description='A prefix-sum class answers range-sum queries correctly everywhere except when the range starts at the first number, where a negative index quietly reads from the end.',
    related=[
        {'slug': 'sum-of-all-subarrays', 'why': 'Another sum over runs of a list, found with running totals.'},
        {'slug': 'minimum-size-subarray-sum', 'why': 'Another problem that uses the sum of a run.'},
        {'slug': 'fix-insert-position', 'why': 'Another off-by-one that shows only at one end.'},
    ],
    statement=r'''`RangeSum(numbers)` should answer questions about a fixed list of integers: `query(l, r)` returns the **sum of `numbers[l]` to `numbers[r]`, both included**. The class keeps running totals, so that each query costs one subtraction and not a loop.

The code in the editor has a bug. Run the tests, read what fails, and fix it.

- `1 <= len(numbers) <= 100,000`, and `0 <= l <= r < len(numbers)`.
- The numbers may be negative.
- The large tests ask 100,000 queries, so a loop over `l..r` for each query is too slow.

**Examples**

```python
rs = RangeSum([2, 5, -1, 4])
rs.query(1, 2)  # 4
rs.query(2, 3)  # 3
rs.query(0, 3)  # 10
rs.query(0, 0)  # 2
```

**Observed:** `query(1, 2)` and `query(2, 3)` are right, but `query(0, 3)` returns 0 and `query(0, 0)` returns -8.''',
    starter=r'''class RangeSum:
    def __init__(self, numbers):
        self.prefix = []
        total = 0
        for x in numbers:
            total += x
            self.prefix.append(total)

    def query(self, l, r):
        return self.prefix[r] - self.prefix[l - 1]''',
    tests=r'''rs = RangeSum([2, 5, -1, 4])
assert rs.query(1, 2) == 4
assert rs.query(2, 3) == 3
assert rs.query(0, 3) == 10
assert rs.query(0, 0) == 2
assert rs.query(3, 3) == 4
assert rs.query(1, 3) == 8
assert rs.query(0, 1) == 7
assert RangeSum([7]).query(0, 0) == 7
assert RangeSum([-3]).query(0, 0) == -3
assert RangeSum([1, 1, 1, 1]).query(0, 3) == 4
assert RangeSum([1, 1, 1, 1]).query(2, 2) == 1
assert RangeSum([5, -5, 5, -5]).query(0, 1) == 0
assert RangeSum([5, -5, 5, -5]).query(0, 2) == 5


def by_loop(numbers, l, r):
    return sum(numbers[l:r + 1])


seed = 6
for _ in range(100):
    seed = (seed * 75 + 74) % 65537
    numbers = []
    for _ in range(1 + seed % 12):
        seed = (seed * 75 + 74) % 65537
        numbers.append(seed % 21 - 10)
    rs = RangeSum(numbers)
    for l in range(len(numbers)):
        for r in range(l, len(numbers)):
            assert rs.query(l, r) == by_loop(numbers, l, r), f"{numbers}, {l}, {r}"

big = []
for _ in range(100000):
    seed = (seed * 75 + 74) % 65537
    big.append(seed % 2001 - 1000)
rs = RangeSum(big)
running = [0]
for x in big:
    running.append(running[-1] + x)
for _ in range(100000):
    seed = (seed * 75 + 74) % 65537
    l = seed % 100000
    seed = (seed * 75 + 74) % 65537
    r = l + seed % (100000 - l)
    assert rs.query(l, r) == running[r + 1] - running[l]
assert rs.query(0, 99999) == sum(big)
assert rs.query(0, 0) == big[0]
numbers = [1, 2, 3]
RangeSum(numbers)
assert numbers == [1, 2, 3], "the list is left as it was"''',
    hints=[
        r'''Which queries fail? `query(0, 0)` returns -8 and the answer is 2. Every query that starts at 0 is wrong, and none of the others. What is special about `l = 0`?''',
        r'''`self.prefix[i]` is the sum of the numbers up to and including index `i`. So the sum from `l` to `r` is `prefix[r]` minus the sum **before** `l`, which is `prefix[l - 1]`. For `l = 0` there is nothing before, but `prefix[-1]` is not "nothing": in Python a negative index counts from the end, so it is the **last** total, and no error is raised.''',
        r'''Either handle `l == 0` as a case, or keep one extra total at the front: let `prefix[0]` be 0 and `prefix[i + 1]` the sum of the first `i + 1` numbers. Then the sum from `l` to `r` is `prefix[r + 1] - prefix[l]`, and there is no case to forget.''',
    ],
    solution=r'''class RangeSum:
    def __init__(self, numbers):
        self.prefix = [0]
        for x in numbers:
            self.prefix.append(self.prefix[-1] + x)

    def query(self, l, r):
        return self.prefix[r + 1] - self.prefix[l]''',
    explanation=r'''**The bug class: an edge case that a negative index hides.** The running totals are right, and the subtraction is right for every range that starts after the first number. For a range that starts at 0 the code reads `self.prefix[l - 1]` which is `self.prefix[-1]`, and in Python that is **the last element**, not an error. So `query(0, r)` subtracts the total of the whole list, and gives a wrong number without any warning. In a language with no negative indexes it would be a crash, which is easier to find.

**How to find it.** Look at which tests fail: all and only the ones with `l = 0`. That is a pattern, and a pattern points at an edge. Then work the smallest one by hand: for `[2]`, `query(0, 0)` is `prefix[0] - prefix[-1]`, which is `2 - 2 = 0`.

**The fix.** Put a **0 at the front** of the running totals: `prefix[0] = 0` and `prefix[i + 1]` is the sum of the first `i + 1` numbers. The sum from `l` to `r` is then `prefix[r + 1] - prefix[l]`, and the empty range before the first number is just `prefix[0]`, so no case is left out. A leading sentinel removes a special case instead of handling it.

**Complexity.** O(n) to build and O(1) for each query. Mistakes to avoid: `prefix[r] - prefix[l]` (which drops the last number), and special-casing `l == 0` in one query method but not in another.''',
),
P(
    slug='fix-combinations', title='Fix the Combinations', topic='debugging', difficulty='intermediate', module=LECTURE,
    description='A recursion that lists all k-element combinations of 1 to n forgets two things the last lectures insisted on: it records the shared list without a copy, and never takes a number back off.',
    related=[
        {'slug': 'subsets', 'why': 'The take or leave recursion, with its undo and its copy.'},
        {'slug': 'permutations', 'why': 'Another list built one choice at a time.'},
        {'slug': 'generate-parentheses', 'why': 'Another search that must undo and record a copy.'},
    ],
    statement=r'''`combinations(n, k)` should return **every way to choose `k` different numbers from `1` to `n`**, as a list of lists. Each list is in increasing order, and the lists are in dictionary order: `[1, 2]` before `[1, 3]` before `[2, 3]`. There are C(n, k) lists.

The code in the editor has a bug (or two). Run the tests, read what fails, and fix it.

- `1 <= n <= 8` and `0 <= k <= 8`. For `k = 0` the answer is `[[]]` (one way: choose nothing); for `k > n` it is `[]`.

**Examples**

```python
combinations(3, 2)  # [[1, 2], [1, 3], [2, 3]]
combinations(4, 1)  # [[1], [2], [3], [4]]
combinations(3, 3)  # [[1, 2, 3]]
combinations(2, 0)  # [[]]
```

**Observed:** `combinations(3, 2)` returns `[[1, 2, 3, 2, 3, 3]]`: one list, far too long, and not the three lists of the example.''',
    starter=r'''def combinations(n, k):
    found = []
    taken = []

    def build(start):
        if len(taken) == k:
            found.append(taken)
            return
        for x in range(start, n + 1):
            taken.append(x)
            build(x + 1)

    build(1)
    return found''',
    tests=r'''from itertools import combinations as every
from math import comb

assert combinations(3, 2) == [[1, 2], [1, 3], [2, 3]]
assert combinations(4, 1) == [[1], [2], [3], [4]]
assert combinations(3, 3) == [[1, 2, 3]]
assert combinations(2, 0) == [[]]
assert combinations(2, 3) == []
assert combinations(1, 1) == [[1]]
assert combinations(4, 2) == [[1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]]
assert combinations(5, 3)[0] == [1, 2, 3] and combinations(5, 3)[-1] == [3, 4, 5]
assert len(combinations(8, 4)) == 70
for n in range(1, 9):
    for k in range(0, 9):
        expected = [list(c) for c in every(range(1, n + 1), k)]
        assert combinations(n, k) == expected, f"n = {n}, k = {k}"
        assert len(expected) == comb(n, k)
first = combinations(3, 2)
first[0].append(99)
assert combinations(3, 2) == [[1, 2], [1, 3], [2, 3]], "new lists each time"''',
    hints=[
        r'''Make it tiny: `combinations(2, 1)` should be `[[1], [2]]` and returns `[[1, 2]]`. Follow the code by hand. After the number 1 has been added and `build` returns, what is in `taken`? What is the next number added after?''',
        r'''After `build(x + 1)` returns, `x` is still in `taken`, so the next number is added after it and the list only grows. Take it back off with `taken.pop()` after the recursive call, so the next choice starts from the list the caller had.''',
        r'''When that is fixed it is still wrong: you may get lists that are all the same, and empty. `found.append(taken)` stores the list the search is still building, not what it holds now. Record a copy: `found.append(list(taken))`. (Two separate bugs, and the second only shows once the first is fixed.)''',
    ],
    solution=r'''def combinations(n, k):
    found = []
    taken = []

    def build(start):
        if len(taken) == k:
            found.append(list(taken))
            return
        for x in range(start, n + 1):
            taken.append(x)
            build(x + 1)
            taken.pop()

    build(1)
    return found''',
    explanation=r'''**The bug class: a shared list that is not undone and not copied.** These are the two rules of every choose, explore, undo recursion, and this code breaks both.

1. **No undo.** After `build(x + 1)` returns, the number `x` is still in `taken`, so the next number is added **after** it and the list only grows. That is what the first symptom shows: `combinations(3, 2)` returns one list with all the numbers in it, because the list never has two numbers again once it is full. The fix is `taken.pop()` after the recursive call.
2. **No copy.** `found.append(taken)` stores the list that the search is still building, so every entry of `found` is the same list. With the undo in place the search ends with `taken` empty, and the result is a list of empty lists. The fix is `found.append(list(taken))`, a copy of what has been built so far.

**One at a time.** Fixing the undo alone changes the symptom: the result becomes a list of identical, empty lists. That is the sign of the second bug. Each fix reveals what is wrong with the next thing.

**How to find them.** Make the input tiny and print: `combinations(2, 1)` should be `[[1], [2]]`. If it prints `[[1, 2]]`, the 2 was added with the 1 still in the list, which is the missing undo. If after that it prints `[[], []]`, the entries are the same list: the missing copy.

**Complexity.** The work is proportional to the output: C(n, k) lists of k numbers. Mistakes to avoid: `start` set to 0, `range(start, n)` (which leaves out n), and recording `taken[:]` before the list is full.''',
),
P(
    slug='fix-longest-run', title='Fix the Longest Run', topic='debugging', difficulty='beginner', module=LECTURE,
    description='A function that finds the longest run of equal neighbours never compares the last run, and when that is fixed the empty list shows a second bug.',
    related=[
        {'slug': 'length-of-longest-consecutive-ones', 'why': 'Another problem about the longest run of one value.'},
        {'slug': 'longest-consecutive-sequence', 'why': 'Another longest-run question, with a different kind of run.'},
        {'slug': 'fix-top-words', 'why': 'Another bug that the tests find only for some inputs.'},
    ],
    statement=r'''`longest_run(items)` should return the **length of the longest run of equal neighbours** in the list `items`: the most items in a row that are all equal. A list with no items has a longest run of 0, and a list with one item has 1.

The code in the editor has a bug (or two). Run the tests, read what fails, and fix it.

- `0 <= len(items) <= 100,000`. The items can be numbers or letters; only `==` is used to compare them.

**Examples**

```python
longest_run([1, 1, 2, 2, 2, 3])  # 3
longest_run([5, 5, 5, 5])  # 4
longest_run(["a", "b", "a"])  # 1
longest_run([])  # 0
```

**Observed:** `longest_run([1, 1, 2, 2, 2, 3])` is right, and so is every call where the longest run is not at the end, but `longest_run([5, 5, 5, 5])` returns 0 and `longest_run([1, 2, 2])` returns 1.''',
    starter=r'''def longest_run(items):
    best = 0
    run = 1
    for i in range(1, len(items)):
        if items[i] == items[i - 1]:
            run += 1
        else:
            best = max(best, run)
            run = 1
    return best''',
    tests=r'''assert longest_run([1, 1, 2, 2, 2, 3]) == 3
assert longest_run([5, 5, 5, 5]) == 4
assert longest_run(["a", "b", "a"]) == 1
assert longest_run([]) == 0
assert longest_run([7]) == 1
assert longest_run([1, 2, 2]) == 2
assert longest_run([2, 2, 1]) == 2
assert longest_run([1, 1, 2, 3, 3, 3]) == 3
assert longest_run([3, 3, 3, 1, 1]) == 3
assert longest_run(list("aabbbcc")) == 3
assert longest_run([0, 0, 0, 1, 0, 0]) == 3
assert longest_run([None, None, 1]) == 2
assert longest_run([1, 2, 3, 4, 5]) == 1


def by_groups(items):
    best = 0
    i = 0
    while i < len(items):
        j = i
        while j < len(items) and items[j] == items[i]:
            j += 1
        best = max(best, j - i)
        i = j
    return best


seed = 7
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    items = []
    for _ in range(seed % 14):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 3)
    assert longest_run(items) == by_groups(items), f"{items}"

big = [i // 7 % 5 for i in range(100000)]
assert longest_run(big) == by_groups(big) == 7
assert longest_run([4] * 100000) == 100000
assert longest_run([1, 2] * 50000) == 1
assert longest_run([1] + [2] * 99999) == 99999
items = [1, 1, 2]
longest_run(items)
assert items == [1, 1, 2], "the list is left as it was"''',
    hints=[
        r'''Which calls fail? `longest_run([5, 5, 5, 5])` returns 0 and `longest_run([1, 2, 2])` returns 1. In both the longest run is the **last** one. What does the code do with the last run?''',
        r'''`best = max(best, run)` happens only when a run **ends**, which is when the next item is different. The last run is never followed by a different item, so it is never compared. Compare once more after the loop, or compare at every step.''',
        r'''When you fix that with `return max(best, run)`, run the tests again: the empty list now returns 1, because `run` starts at 1 and nothing was there. Handle the empty list first: `if not items: return 0`. (The first fix reveals the second bug.)''',
    ],
    solution=r'''def longest_run(items):
    if not items:
        return 0
    best = 1
    run = 1
    for i in range(1, len(items)):
        if items[i] == items[i - 1]:
            run += 1
        else:
            run = 1
        best = max(best, run)
    return best''',
    explanation=r'''**The bug class: the last group is forgotten.** The code compares `run` with `best` when a run **ends**, and a run ends when the next item is different. The last run has no next item, so it is never compared: any list whose longest run is at the end gives the wrong answer (a list of one value gives 0). This is one of the most common bugs in code that walks along a list and keeps a running value, and it is why such code often needs a step after the loop.

**Two fixes in the solution.** The cleanest is to compare at **every** step, right after `run` has been updated, so that there is no "last run" to treat differently: `best = max(best, run)` inside the loop. And `best` and `run` start at 1, which is right for any non-empty list, so the empty list has to be answered first, with `if not items: return 0`. A fix that only adds `max(best, run)` after the loop makes the empty list return 1, which is the second bug that appears.

**How to find it.** The failing tests have the longest run at the end. Try `[5]`, the smallest case: the loop does not run, and the code returns 0.

**Complexity.** O(n) time, O(1) memory. Mistakes to avoid: counting the number of changes and not the lengths of runs, starting `run` at 0, and comparing only at the ends of runs.''',
),
]
