# SDE Program, track 03, lecture 20 (More Problems on Hashing). The problem map sets seven problems for this lecture's day (Day 21); Longest Consecutive Sequence is already on the
# site, so these are our own versions of the other six, in the style of an online assessment: the earliest run of positive numbers with a given sum (two pointers), whether words are
# in dictionary order under a made-up alphabet (a rank table), whether two places differ by k, how many pairs have a given XOR (the partner x ^ b), whether a partly filled Sudoku
# board breaks a rule (one set of keys made of parts), and how many different numbers are in each window (a count map that slides).
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-03-04-more-problems-on-hashing.py
LECTURE = 'sde-program/03-problem-solving-foundations-2/04-more-problems-on-hashing/README.md'

PROBLEMS = [
P(
    slug='is-dictionary', title='Is Dictionary?', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Decide whether a list of words is in dictionary order when the alphabet is a made-up order of the 26 letters: keep each letter\'s place in a table and compare neighbours.',
    related=[
        {'slug': 'valid-anagram', 'why': 'Another check on words that is easy once you keep a table of letters.'},
        {'slug': 'group-anagrams', 'why': 'Uses the letters of a word as the key of a table.'},
        {'slug': 'valid-palindrome', 'why': 'A word check where the details of the comparison decide the answer.'},
        {'slug': 'sort-colors', 'why': 'Another problem about putting values into a given order.'},
    ],
    statement=r'''Write `is_dictionary(words, order)`. `order` is a string of the 26 lowercase letters, each once, in a made-up alphabet: the first letter of `order` is the smallest. Return `True` if `words` are in dictionary order under that alphabet, and `False` if they are not.

- Dictionary order compares two words at the first place where their letters differ: the word with the earlier letter comes first.
- A word that is the start of another comes first: `app` before `apple`.
- Equal words are allowed next to each other.
- `1 <= len(words) <= 50_000`, every word has 1 to 10 lowercase letters.
- The large tests have 40,000 words: comparing every pair of words is about 800 million steps.

**Examples**

```python
abc = "abcdefghijklmnopqrstuvwxyz"
keys = "qwertyuiopasdfghjklzxcvbnm"
words = ["eat", "ant", "sit"]
is_dictionary(words, keys)  # True
is_dictionary(words, abc)   # False
is_dictionary(["app", "apple"], abc)  # True
```

In the keyboard order `e` comes before `a`, so `eat` can stand before `ant`; in the usual order it cannot.''',
    starter=r'''def is_dictionary(words, order):
    """True if the words are in dictionary order under the alphabet `order`."""
    ...''',
    tests=r'''import random
ABC = "abcdefghijklmnopqrstuvwxyz"
KEYS = "qwertyuiopasdfghjklzxcvbnm"
def by_sorting(words, order):
    """The same answer another way: turn each word into the places of its letters, and see whether the list equals its sorted self."""
    place = {c: i for i, c in enumerate(order)}
    keys = [tuple(place[c] for c in w) for w in words]
    return keys == sorted(keys)
rng = random.Random(14)
def random_order():
    letters = list(ABC)
    rng.shuffle(letters)
    return "".join(letters)
small = []
for _ in range(600):
    order = random_order()
    words = ["".join(rng.choice("abc") for _ in range(rng.randint(1, 4))) for _ in range(rng.randint(1, 6))]
    if rng.random() < 0.5:
        place = {c: i for i, c in enumerate(order)}
        words.sort(key=lambda w: [place[c] for c in w])
    small.append((words, order))
order = random_order()
place = {c: i for i, c in enumerate(order)}
big = ["".join(rng.choice(ABC) for _ in range(rng.randint(1, 10))) for _ in range(40_000)]
big.sort(key=lambda w: [place[c] for c in w])
j = len(big) - 1
while big[j] == big[j - 1]:
    j -= 1
broken = big[:]
broken[j - 1], broken[j] = broken[j], broken[j - 1]
assert is_dictionary(["eat", "ant", "sit"], KEYS) is True, "e comes before a on a keyboard row"
assert is_dictionary(["eat", "ant", "sit"], ABC) is False, "e comes after a in the usual alphabet"
assert is_dictionary(["app", "apple"], ABC) is True, "a word that starts another comes first"
assert is_dictionary(["apple", "app"], ABC) is False, "no letter differs, and the longer word cannot come first"
assert is_dictionary(["tea"], ABC) is True, "one word"
assert is_dictionary(["tea", "tea", "ten"], ABC) is True, "equal words may touch"
assert is_dictionary(["cat", "car"], ABC) is False, "t comes after r"
assert is_dictionary(["car", "cat"], ABC) is True
assert is_dictionary(["ab", "ba"], ABC) is True, "once a difference is found the rest of the words does not matter"
assert is_dictionary(["ba", "ab"], ABC) is False
assert is_dictionary(["a", "b", "c", "b"], ABC) is False, "only the last pair is out of order"
assert is_dictionary(["b", "a", "c", "d"], ABC) is False, "only the first pair is out of order"
assert is_dictionary(["queen", "quiet", "was"], KEYS) is True
assert is_dictionary(["quiet", "queen", "was"], KEYS) is False
assert is_dictionary(["z", "y"], ABC[::-1]) is True, "a reversed alphabet"
wrong = [(w, o) for w, o in small if is_dictionary(w, o) != by_sorting(w, o)]
assert not wrong, f"{len(wrong)} small lists went wrong, for example {wrong[0]}"
assert is_dictionary(big, order) is True, "40,000 words in order"
assert is_dictionary(broken, order) is False, "40,000 words, two neighbours at the end swapped"''',
    hints=[
        r'''Take `["eat", "ant"]` in the keyboard alphabet. Which letters do you compare, and why can you stop there? Then try `["app", "apple"]`: where do the letters stop differing?''',
        r'''Comparing two words needs "which of these two letters is earlier?" in your alphabet. Build a table that gives each letter its place in `order`, and the question becomes two lookups. Then ask: do you need to compare every pair of words, or are neighbours enough?''',
        r'''Compare each word with the next. Find the first place where their letters differ: if the first word's letter has the later place, return `False`; either way stop looking at that pair. If no letter differs, the shorter word must come first, so `False` when the first word is longer.''',
    ],
    solution=r'''def is_dictionary(words, order):
    place = {letter: i for i, letter in enumerate(order)}
    for a, b in zip(words, words[1:]):
        for x, y in zip(a, b):
            if x != y:
                if place[x] > place[y]:
                    return False
                break
        else:
            if len(a) > len(b):
                return False
    return True''',
    explanation=r'''**The idea.** Dictionary order only ever asks "which of two letters is earlier?", and in a made-up alphabet the answer is not in the letters themselves but in their place in `order`. A table from letter to place turns that into two lookups.

**Only neighbours.** Dictionary order is transitive: if each word is at or before the next, then each is at or before every later word. So n - 1 comparisons are enough, and comparing all n(n - 1) / 2 pairs adds nothing.

**One pair.** Walk the two words together to the first letters that differ and compare their places; stop there, because the later letters cannot change the answer. If the loop ends with no difference, one word is the start of the other (or they are equal), and the shorter word has to come first.

**Complexity.** O(total length of the words) with a table of 26 letters.

**Where it is used.** Sorting text for people uses a collation, which is a rank table with more rules (accents, case); checking that a feed or an index is sorted is the same walk over neighbours.

**Mistakes to avoid.** Treating "no letter differs" as equal when the lengths differ: `apple` before `app` is out of order. Continuing to compare later letters after the first difference. Using the letters' own codes instead of their places in `order`. Comparing every pair.'''
),
P(
    slug='subarray-with-given-sum', title='Subarray with given sum', topic='two-pointers-and-sliding-window', difficulty='beginner', module=LECTURE,
    description='Find the earliest run of positive numbers that adds up to a target with two pointers: grow the run on the right, shrink it from the left while it is too big.',
    related=[
        {'slug': 'subarray-sum-equals-k', 'why': 'Counts the runs with a given sum when the values may be negative, which needs the map of running totals.'},
        {'slug': 'max-sum-contiguous-subarray', 'why': 'Another problem about the sums of runs of a list.'},
        {'slug': 'longest-substring-without-repeating-characters', 'why': 'Another window that grows on the right and shrinks on the left.'},
        {'slug': 'two-sum', 'why': 'The same target, asked of pairs instead of runs.'},
    ],
    statement=r'''Write `find_run(nums, target)`. Every number in `nums` is positive. Return the run of consecutive numbers that adds up to `target`, as a list. If several runs do, return the one that **starts earliest**. If none does, return `[-1]`.

- `1 <= len(nums) <= 10**5`, `1 <= nums[i] <= 10**9` and `1 <= target <= 10**14`.
- A run is one or more consecutive numbers, and the whole list is a run.
- The large tests have 100,000 numbers: adding up every run is about 5 × 10⁹ steps.

**Examples**

```python
find_run([1, 2, 3, 7, 5], 12)  # [2, 3, 7]
find_run([3, 1, 4, 1, 5], 14)  # [3, 1, 4, 1, 5]
find_run([2, 4, 6], 5)         # [-1]
```

In the first example `2, 3, 7` and `7, 5` both add up to 12, and the first starts earlier.''',
    starter=r'''def find_run(nums, target):
    """The earliest run of positive numbers that adds up to target, or [-1]."""
    ...''',
    tests=r'''import random
def by_every_start(values, target):
    """The same answer another way: from every start, add values on until the total reaches or passes the target."""
    for i in range(len(values)):
        total = 0
        for j in range(i, len(values)):
            total += values[j]
            if total == target:
                return values[i:j + 1]
            if total > target:
                break
    return [-1]
def by_totals(values, target):
    """And another: running totals in a map, looking for the total that is `target` less (the first run found ends first, and with positive values also starts first)."""
    first = {0: 0}
    total = 0
    for k, x in enumerate(values, 1):
        total += x
        if total - target in first:
            return values[first[total - target]:k]
        first.setdefault(total, k)
    return [-1]
rng = random.Random(21)
small = [([rng.randint(1, 6) for _ in range(rng.randint(1, 9))], rng.randint(1, 30)) for _ in range(600)]
large = [rng.randint(1, 1000) for _ in range(100_000)]
slice_sum = sum(large[70_000:70_050])
assert find_run([1, 2, 3, 7, 5], 12) == [2, 3, 7], "2 + 3 + 7 starts before 7 + 5"
assert find_run([3, 1, 4, 1, 5], 14) == [3, 1, 4, 1, 5], "the whole list"
assert find_run([2, 4, 6], 5) == [-1]
assert find_run([5], 5) == [5], "one number"
assert find_run([5], 4) == [-1]
assert find_run([4, 5, 6], 4) == [4], "a run at the start"
assert find_run([4, 5, 6], 6) == [6], "a run at the end"
assert find_run([1, 2, 3, 4, 5], 9) == [2, 3, 4], "2 + 3 + 4 starts before 4 + 5"
assert find_run([10**9, 10**9], 2 * 10**9) == [10**9, 10**9], "large values"
assert find_run([1, 1, 1, 1], 3) == [1, 1, 1], "the earliest of two runs"
assert find_run([7, 7, 7], 21) == [7, 7, 7]
assert find_run([6, 1, 1, 5], 7) == [6, 1], "the run is not 1, 1, 5"
assert find_run([9, 1, 2, 3], 6) == [1, 2, 3]
wrong = [(v, t) for v, t in small if find_run(v, t) != by_every_start(v, t)]
assert not wrong, f"{len(wrong)} small lists went wrong, for example {wrong[0]}"
assert find_run(large, slice_sum) == by_totals(large, slice_sum), "100,000 numbers, a run of 50 somewhere in the middle"
assert find_run(large, sum(large)) == large, "the whole list of 100,000"
assert find_run(large, sum(large) + 1) == [-1], "a target larger than every run"''',
    hints=[
        r'''Add up `[1, 2, 3, 7, 5]` from the left until the total reaches 12. What happens to the total when you add another number? What happens when you drop the first one?''',
        r'''Because every number is positive, adding a number on the right can only make the total bigger, and dropping one from the left can only make it smaller. So if the total is too big the only repair is to drop from the left, and you never need to go back.''',
        r'''Keep `left` and a running `total`. For each `right`, add `nums[right]`. While the total is more than the target, subtract `nums[left]` and move `left` on. When the total equals the target, return `nums[left:right + 1]`. The first run you find is the one that starts earliest.''',
    ],
    solution=r'''def find_run(nums, target):
    left = 0
    total = 0
    for right, x in enumerate(nums):
        total += x
        while total > target:
            total -= nums[left]
            left += 1
        if total == target:
            return nums[left:right + 1]
    return [-1]''',
    explanation=r'''**The idea.** With positive numbers, the sum of a run grows when you add a number on the right and shrinks when you drop one on the left, and nothing else moves it. So keep a window `[left, right]`: add the next number, and while the total is too big drop from the left. If the total is exactly the target, the window is the run.

**Why the first run is the earliest.** Two runs with the same sum cannot start at the same place, because positive numbers make the sum strictly bigger with each number added. A run that ends later therefore also starts later, and the scan finds runs in order of where they end.

**Complexity.** Each number enters the window once and leaves once: O(n) time and O(1) extra memory. A map of running totals also works and is the right tool when numbers may be negative, but it costs O(n) memory.

**Where it is used.** Finding a stretch of days whose takings reach a target, a block of bytes of a given size, or the shortest or earliest span that reaches a total, whenever every amount is positive.

**Mistakes to avoid.** Using `if` instead of `while` to shrink: one drop may not be enough. Dropping when the total *equals* the target. Returning `nums[left:right]` and losing the last number. Using this on a list that may hold negative numbers: the window's reasoning fails there, and `[7, -2, 1]` with a target of 6 is the standard counter-example.'''
),
P(
    slug='diffk-ii', title='Diffk II', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Decide whether two different places of a list hold values that differ by k: look up the two partners x - k and x + k among the values already passed.',
    related=[
        {'slug': 'two-sum', 'why': 'The same lookup of a partner, for a sum instead of a difference.'},
        {'slug': 'contains-duplicate', 'why': 'The case k = 0 of this problem is exactly this question.'},
        {'slug': 'good-pair', 'why': 'Another question about a pair of places that a table answers in one pass.'},
        {'slug': 'pairs-within-budget', 'why': 'Pairs of values and a limit on how big they may be together.'},
    ],
    statement=r'''Write `has_difference(nums, k)`. Return `True` if there are two **different places** `i` and `j` with `nums[i] - nums[j] == k`, and `False` if there are not.

- `k` can be positive, zero or negative.
- With `k = 0` the two places must be different: one number does not pair with itself, but two equal numbers do.
- `1 <= len(nums) <= 10**5` and `-10**9 <= nums[i], k <= 10**9`.
- The large tests have 100,000 numbers: trying every pair is about 5 × 10⁹ steps.

**Examples**

```python
has_difference([8, 3], 5)   # True
has_difference([8, 3], -5)  # True
has_difference([5], 0)      # False
has_difference([5, 5], 0)   # True
```

In the first example 8 - 3 = 5, and in the second 3 - 8 = -5.''',
    starter=r'''def has_difference(nums, k):
    """True if some two different places have nums[i] - nums[j] == k."""
    ...''',
    tests=r'''import random
from collections import Counter
def by_pairs(values, k):
    """The same answer another way: try every pair of different places, in both orders."""
    return any(values[i] - values[j] == k for i in range(len(values)) for j in range(len(values)) if i != j)
def by_counts(values, k):
    """And another: count the values; k = 0 needs a value twice, any other k needs x and x + |k| both present."""
    count = Counter(values)
    if k == 0:
        return any(c >= 2 for c in count.values())
    return any(x + abs(k) in count for x in count)
rng = random.Random(33)
small = [([rng.randint(-6, 6) for _ in range(rng.randint(1, 8))], rng.randint(-8, 8)) for _ in range(800)]
evens = [2 * i - 90_000 for i in range(100_000)]
planted = evens[:]
planted[70_000] = evens[12_345] + 7
assert has_difference([8, 3], 5) is True
assert has_difference([8, 3], -5) is True, "3 - 8 is -5"
assert has_difference([3, 8], 5) is True, "8 - 3 is 5, with the bigger value later"
assert has_difference([3, 8], -5) is True
assert has_difference([8, 3], 4) is False
assert has_difference([5], 0) is False, "one number does not pair with itself"
assert has_difference([5, 5], 0) is True
assert has_difference([5, 9, 5], 4) is True
assert has_difference([1, 2, 3], 0) is False, "no repeated value"
assert has_difference([1, 2, 3, 2], 0) is True, "a repeat that is not next to its twin"
assert has_difference([4, 4, 4], 4) is False, "equal values differ by 0, not 4"
assert has_difference([-5, 5], 10) is True, "negative numbers"
assert has_difference([-5, 5], -10) is True
assert has_difference([10**9, -10**9], 2 * 10**9) is True, "large values"
assert has_difference([10, 20, 30], 25) is False
wrong = [(v, k) for v, k in small if has_difference(v, k) != by_pairs(v, k)]
assert not wrong, f"{len(wrong)} small lists went wrong, for example {wrong[0]}"
assert has_difference(evens, 3) is False, "100,000 even numbers and an odd k: no pair, so every value is looked at"
assert has_difference(evens, -3) is False
assert has_difference(planted, 7) == by_counts(planted, 7) and has_difference(planted, 7) is True, "one pair hidden among 100,000 numbers"
assert has_difference(planted, -7) is True, "the same pair, asked the other way round"
assert has_difference(evens, 0) is False, "100,000 different numbers and k = 0"''',
    hints=[
        r'''For `[8, 3]` and `k = 5`, which pair of places works? What about `k = -5`? What does that tell you about the sign of `k`?''',
        r'''For each number `x`, the other number of a pair is `x - k` or `x + k`, depending on which one is bigger. Ask whether either has been seen before. A set answers "have I seen it?" in one look.''',
        r'''Go through the list once. For each `x`, return `True` if `x - k` or `x + k` is in the set of earlier numbers; only then add `x` to the set. Adding after the look is what stops `[5]` with `k = 0` from pairing with itself.''',
    ],
    solution=r'''def has_difference(nums, k):
    seen = set()
    for x in nums:
        if x - k in seen or x + k in seen:
            return True
        seen.add(x)
    return False''',
    explanation=r'''**The idea.** A pair with `a - b = k` has a partner for each of its members: given `x`, the other value is `x - k` (if `x` is the bigger) or `x + k` (if `x` is the smaller). So for each `x` ask whether either partner is among the values already passed. A set answers in one look.

**The sign of `k`.** The pair (i, j) has the difference `k` and the pair (j, i) has `-k`, so a pair exists for `k` exactly when one exists for `-k`. Looking at both `x - k` and `x + k` handles both signs without a special case.

**k = 0.** The partners `x - 0` and `x + 0` are `x` itself. Because `x` is added to the set only after the look, a lone number never finds itself, and a repeated value does find its earlier copy, which is exactly "two different places with the same value".

**Complexity.** O(n) on average, O(n) memory. Trying all pairs is O(n²); sorting and moving two pointers is O(n log n) with no table.

**Where it is used.** Finding two readings that differ by a fixed amount, two timestamps a fixed gap apart, or duplicate detection (the case k = 0).

**Mistakes to avoid.** Looking on one side only, so a pair with the bigger value first is missed. Adding `x` to the set before looking, which makes `k = 0` true for every list. Forgetting that equal numbers at different places do count for `k = 0`.'''
),
P(
    slug='pairs-with-given-xor', title='Pairs With Given Xor', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Count the pairs of places whose values have a given XOR: XOR undoes itself, so the partner of x is x ^ b, looked up among the values already passed.',
    related=[
        {'slug': 'two-sum', 'why': 'The same lookup of a partner, for a sum instead of an XOR.'},
        {'slug': 'single-number', 'why': 'Uses the same fact: a value XOR-ed with itself is 0.'},
        {'slug': 'smallest-xor', 'why': 'Another problem built on the properties of XOR.'},
        {'slug': 'xor-queries', 'why': 'XOR of runs of a list, using running XORs the way this lecture uses running totals.'},
    ],
    statement=r'''Write `count_xor_pairs(nums, b)`. Count the pairs of places `i < j` for which `nums[i] ^ nums[j] == b`, and return the count.

- `^` is the bitwise XOR of whole numbers.
- Numbers can repeat, and each pair of places counts separately: with `nums = [4, 4, 4]` and `b = 0` there are 3 pairs.
- `1 <= len(nums) <= 10**5` and `0 <= nums[i], b < 2**30`.
- The count can be large (about n² / 2): 100,000 equal numbers and `b = 0` make 4,999,950,000 pairs.
- The large tests have 100,000 numbers: trying every pair is about 5 × 10⁹ steps.

**Examples**

```python
count_xor_pairs([2, 4, 4, 6], 6)  # 2
count_xor_pairs([2, 4, 4, 6], 0)  # 1
count_xor_pairs([5], 3)           # 0
```

For `b = 6`: 2 ^ 4 = 6 happens at the places (0, 1) and (0, 2).''',
    starter=r'''def count_xor_pairs(nums, b):
    """How many pairs of places i < j have nums[i] ^ nums[j] == b."""
    ...''',
    tests=r'''import random
from collections import Counter
def by_pairs(values, b):
    """The same answer another way: try every pair of places."""
    return sum(1 for i in range(len(values)) for j in range(i + 1, len(values)) if values[i] ^ values[j] == b)
def by_counts(values, b):
    """And another: for b = 0 a value seen c times makes c(c - 1) / 2 pairs; for any other b the values x and x ^ b make count[x] * count[x ^ b] pairs, once for each unordered pair of values."""
    count = Counter(values)
    if b == 0:
        return sum(c * (c - 1) // 2 for c in count.values())
    return sum(count[x] * count.get(x ^ b, 0) for x in count if x < x ^ b)
rng = random.Random(40)
small = [([rng.randint(0, 15) for _ in range(rng.randint(1, 9))], rng.randint(0, 15)) for _ in range(800)]
many = [rng.randint(0, 2**30 - 1) for _ in range(100_000)]
pairs_in = many[:50_000] + [x ^ 123_456_789 for x in many[:50_000]]
rng.shuffle(pairs_in)
same = [7] * 100_000
assert count_xor_pairs([2, 4, 4, 6], 6) == 2, "2 ^ 4 at the places (0, 1) and (0, 2)"
assert count_xor_pairs([2, 4, 4, 6], 0) == 1, "the two 4s"
assert count_xor_pairs([5], 3) == 0, "one number"
assert count_xor_pairs([4, 4, 4], 0) == 3, "three equal numbers make three pairs"
assert count_xor_pairs([1, 1, 1, 1], 0) == 6, "four equal numbers make six pairs"
assert count_xor_pairs([1, 2, 3], 0) == 0, "no repeated number"
assert count_xor_pairs([1, 2], 3) == 1, "1 ^ 2 is 3"
assert count_xor_pairs([3, 1, 2], 3) == 1, "the pair is (1, 2): 3 ^ 1 is 2, but 3 ^ 2 is 1, not 3"
assert count_xor_pairs([5, 1, 5, 1], 4) == 4, "each 5 pairs with each 1"
assert count_xor_pairs([0, 0], 0) == 1
assert count_xor_pairs([0, 7], 7) == 1, "a number and 0"
assert count_xor_pairs([2**29, 2**29 - 1], 2**30 - 1) == 1, "large values"
assert count_xor_pairs([6, 4, 2], 6) == 1, "only 4 ^ 2 is 6: the last two places"
assert count_xor_pairs([2, 4, 6], 6) == 1, "the order of the list does not matter"
wrong = [(v, b) for v, b in small if count_xor_pairs(v, b) != by_pairs(v, b)]
assert not wrong, f"{len(wrong)} small lists went wrong, for example {wrong[0]}"
assert count_xor_pairs(same, 0) == 4_999_950_000, "100,000 equal numbers: n(n - 1) / 2 pairs"
assert count_xor_pairs(same, 5) == 0
assert count_xor_pairs(many, 987_654_321) == by_counts(many, 987_654_321), "100,000 random numbers"
assert count_xor_pairs(pairs_in, 123_456_789) == by_counts(pairs_in, 123_456_789), "100,000 numbers made of 50,000 pairs"''',
    hints=[
        r'''Try `[2, 4, 4, 6]` with `b = 6` by hand. For the value 2, which other value completes a pair? Then try the same for 4 and 6.''',
        r'''XOR undoes itself: if `x ^ y = b` then `y = x ^ b`, because `x ^ x ^ b = b`. So for each `x` the one value that completes a pair is `x ^ b`. Count how many copies of it you have already seen.''',
        r'''Keep a dictionary from value to how many times it has been seen. For each `x`, add the count of `x ^ b` to the answer, and only then add one to the count of `x`. Looking first means a number pairs only with earlier ones, and for `b = 0` it pairs with earlier copies of itself, never with itself.''',
    ],
    solution=r'''def count_xor_pairs(nums, b):
    seen = {}
    pairs = 0
    for x in nums:
        pairs += seen.get(x ^ b, 0)
        seen[x] = seen.get(x, 0) + 1
    return pairs''',
    explanation=r'''**The idea.** XOR is its own inverse: if `x ^ y = b` then `y = x ^ b`. So for each number there is exactly one partner value that completes a pair, and the problem becomes "how many earlier numbers equal `x ^ b`?".

**Why a count and not a set.** Every earlier copy of the partner makes its own pair, so the table stores how many times each value has appeared. With `[5, 1, 5, 1]` and `b = 4`, each 5 pairs with each 1: four pairs, and a set would say one.

**Why look first.** Looking before storing means only earlier places are in the table, so each pair of places is counted once, when its later place is reached, and a number never pairs with itself. For `b = 0` the partner of `x` is `x`, and the program counts pairs of equal values: `c` copies make `c(c - 1) / 2` pairs.

**Complexity.** O(n) on average, O(n) memory. Trying every pair is O(n²). The answer can reach about n² / 2, which is more than a 32-bit integer holds: Python's integers have no limit, but in a language with fixed sizes the counter must be 64-bit.

**Where it is used.** XOR is how RAID parity recovers a lost block from the others and how checksums combine data: solving for the missing partner is the same step.

**Mistakes to avoid.** Storing the number before looking it up (every number pairs with itself when `b = 0`). Using a set, which counts a value once however many copies there are. Counting ordered pairs and doubling the answer. Using `+` or `-` for the partner.'''
),
P(
    slug='valid-sudoku', title='Valid Sudoku', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Check whether a partly filled 9 x 9 Sudoku board breaks a rule: one set of keys made of a digit, a kind of unit and which unit finds a repeat in a row, a column or a box.',
    related=[
        {'slug': 'contains-duplicate', 'why': 'The same question, "have I seen this?", asked of one group of values.'},
        {'slug': 'group-anagrams', 'why': 'Another problem where the key of the table is built from the data.'},
        {'slug': 'valid-anagram', 'why': 'Another check that is easy with a table of what you have seen.'},
        {'slug': 'longest-consecutive-sequence', 'why': 'Another problem where a set answers "is it there?" in one look.'},
    ],
    statement=r'''Write `is_valid_sudoku(board)`. `board` is a list of 9 strings of 9 characters: a digit `"1"` to `"9"`, or `"."` for an empty cell. Return `True` if no digit appears twice in any row, in any column, or in any of the nine 3 × 3 boxes, and `False` otherwise.

- Only the filled cells matter. The board does not have to be solvable.
- The boxes are the nine blocks of 3 rows and 3 columns: rows 0 to 2 with columns 0 to 2, and so on.
- The board is always 9 × 9.

**Example**

```python
board = [
    ".23..6..9",
    "4...89.23",
    "78.......",
    "..4.6.8..",
    "5678....4",
    ".9.23..6.",
    "3..67...2",
    "6....2.4.",
    ".1.3....8",
]
is_valid_sudoku(board)  # True
```

Changing row 2 to `"782......"` makes it `False`: no row or column has two 2s, but the top left box does.''',
    starter=r'''def is_valid_sudoku(board):
    """True if no digit repeats in a row, a column or a 3 x 3 box."""
    ...''',
    tests=r'''import random
def rows_of(grid):
    return ["".join(str(v) if v else "." for v in row) for row in grid]
def units_of(board):
    """Every row, every column and every box, as the list of digits in it."""
    units = []
    for r in range(9):
        units.append([board[r][c] for c in range(9)])
    for c in range(9):
        units.append([board[r][c] for r in range(9)])
    for br in range(0, 9, 3):
        for bc in range(0, 9, 3):
            units.append([board[r][c] for r in range(br, br + 3) for c in range(bc, bc + 3)])
    return units
def by_units(board):
    """The same answer another way: in each of the 27 units the filled cells must all be different."""
    for unit in units_of(board):
        digits = [d for d in unit if d != "."]
        if len(digits) != len(set(digits)):
            return False
    return True
def broken_kinds(board):
    """Which kinds of unit have a repeat: a subset of row, column, box."""
    kinds = set()
    for n, unit in enumerate(units_of(board)):
        digits = [d for d in unit if d != "."]
        if len(digits) != len(set(digits)):
            kinds.add("row" if n < 9 else "column" if n < 18 else "box")
    return kinds
rng = random.Random(52)
def solved():
    """A full valid board: a standard pattern, with the digits renamed and the rows and columns shuffled within their bands."""
    base = [[(3 * (r % 3) + r // 3 + c) % 9 + 1 for c in range(9)] for r in range(9)]
    names = list(range(1, 10))
    rng.shuffle(names)
    base = [[names[v - 1] for v in row] for row in base]
    order = [b * 3 + i for b in rng.sample(range(3), 3) for i in rng.sample(range(3), 3)]
    base = [base[r] for r in order]
    cols = [b * 3 + i for b in rng.sample(range(3), 3) for i in rng.sample(range(3), 3)]
    return [[row[c] for c in cols] for row in base]
def blank(grid, keep):
    return [[v if rng.random() < keep else 0 for v in row] for row in grid]
valid = [rows_of(blank(solved(), rng.choice([0.2, 0.45, 0.7, 1.0]))) for _ in range(300)]
mixed = []
for _ in range(1500):
    grid = blank(solved(), rng.choice([0.3, 0.6]))
    for _ in range(rng.randint(1, 2)):
        r, c = rng.randrange(9), rng.randrange(9)
        grid[r][c] = rng.randint(1, 9)
    mixed.append(rows_of(grid))
only = {}
for board in mixed:
    kinds = broken_kinds(board)
    if len(kinds) == 1:
        only.setdefault(next(iter(kinds)), []).append(board)
example = [".23..6..9", "4...89.23", "78.......", "..4.6.8..", "5678....4", ".9.23..6.", "3..67...2", "6....2.4.", ".1.3....8"]
assert is_valid_sudoku(example) is True
assert is_valid_sudoku(example[:2] + ["782......"] + example[3:]) is False, "a 2 twice in the top left box, and in no row or column"
assert is_valid_sudoku(["." * 9] * 9) is True, "an empty board"
assert is_valid_sudoku(example[:4] + ["56788...4"] + example[5:]) is False, "an 8 twice in row 4"
assert is_valid_sudoku(example[:8] + ["4........"]) is False, "a 4 in the last row and a 4 already in the first column"
assert all(is_valid_sudoku(b) is True for b in valid), "a valid board, however much of it is filled in"
assert all(is_valid_sudoku(b) is by_units(b) for b in mixed), "1,500 boards with one or two cells changed"
assert len(only.get("row", [])) > 5 and len(only.get("column", [])) > 5 and len(only.get("box", [])) > 5, "the tests need boards that break one kind of rule only"
assert all(is_valid_sudoku(b) is False for b in only["row"]), "a repeat in a row only"
assert all(is_valid_sudoku(b) is False for b in only["column"]), "a repeat in a column only"
assert all(is_valid_sudoku(b) is False for b in only["box"]), "a repeat in a box only"
last_row = ["." * 9] * 8 + ["1.......1"]
last_col = ["........1"] + ["." * 9] * 7 + ["........1"]
last_box = ["." * 9] * 6 + ["......1.."] + ["." * 9] + ["........1"]
assert is_valid_sudoku(last_row) is False, "a repeat in the last row"
assert is_valid_sudoku(last_col) is False, "a repeat in the last column"
assert is_valid_sudoku(last_box) is False, "a repeat in the last box"
assert is_valid_sudoku(["1........", ".1.......", "..1......"] + ["." * 9] * 6) is False, "the same digit three times in the top left box, on a diagonal"
assert is_valid_sudoku(["1" + "." * 8, "." * 9, "." * 9, "." * 9, "." * 9, "." * 9, "." * 9, "." * 9, "." * 8 + "2"]) is True, "different digits in the opposite corners"''',
    hints=[
        r'''Take the board of the example and put a second 2 at row 2, column 2. Which of the three rules does it break, and which two does it not break? What do you have to remember to notice?''',
        r'''Each filled cell is in one row, one column and one 3 × 3 box, and the rule says the digit must be new in each of the three. A set can remember "digit d is already in row r". The box of the cell at row `r`, column `c` is number `r // 3 * 3 + c // 3`.''',
        r'''Make one set of keys. For each filled cell, build three keys: `(d, "row", r)`, `(d, "column", c)` and `(d, "box", box)`. If any is already in the set, return `False`; otherwise add all three. The kind of unit must be in the key, or the digit in row 3 and the digit in column 3 would look like a repeat.''',
    ],
    solution=r'''def is_valid_sudoku(board):
    seen = set()
    for r in range(9):
        for c in range(9):
            d = board[r][c]
            if d == ".":
                continue
            box = r // 3 * 3 + c // 3
            for key in ((d, "row", r), (d, "column", c), (d, "box", box)):
                if key in seen:
                    return False
                seen.add(key)
    return True''',
    explanation=r'''**The idea.** There are 27 units (9 rows, 9 columns, 9 boxes), every filled cell is in exactly three of them, and the rule is that no digit repeats in a unit. So for each filled cell, ask three times "have I seen this digit in this unit?". One set of keys answers all three: a key is the digit, the kind of unit and which unit.

**The box number.** Rows and columns are numbered 0 to 8, and the box of the cell at row `r` and column `c` is `r // 3 * 3 + c // 3`, which numbers the boxes 0 to 8 from the top left, row by row.

**Why the kind is in the key.** Rows, columns and boxes are all numbered from 0. Without the kind, the digit 5 in row 3 and the digit 5 in column 3 would be the same key and would be reported as a repeat that does not exist.

**Complexity.** 81 cells with 3 lookups each: constant time for a board of fixed size, and at most 243 keys.

**Where it is used.** The same structure, a set of keys made of a value and the group it belongs to, is what a uniqueness rule over several columns of a table checks, and what a scheduler uses to ask whether a person is already booked at a time.

**Mistakes to avoid.** Treating `"."` as a digit, so two empty cells in a row look like a repeat. A wrong box formula such as `r // 3 + c // 3`, which gives different boxes the same number. Checking only rows and columns. Leaving the kind out of the key.'''
),
P(
    slug='distinct-numbers-in-window', title='Distinct Numbers in Window', topic='two-pointers-and-sliding-window', difficulty='intermediate', module=LECTURE,
    description='Count the different numbers in every window of k neighbours with a map of counts that gains one number and loses one at each step, deleting a key when its count reaches zero.',
    related=[
        {'slug': 'longest-substring-without-repeating-characters', 'why': 'Another window over a list whose contents a table keeps track of.'},
        {'slug': 'find-all-anagrams', 'why': 'A window of fixed size whose letter counts are updated as it slides.'},
        {'slug': 'minimum-window-substring', 'why': 'A window whose counts decide when it is big enough.'},
        {'slug': 'contains-duplicate', 'why': 'Asks whether a repeat exists, which is what the count of a key says.'},
    ],
    statement=r'''Write `distinct_in_windows(nums, k)`. For every window of `k` consecutive numbers, from the left to the right, count how many **different** numbers it contains, and return the counts as a list.

- There are `len(nums) - k + 1` windows. If `k` is larger than the list there are none: return `[]`.
- `1 <= k`, `1 <= len(nums) <= 10**5` and `1 <= nums[i] <= 10**9`.
- The large tests have 100,000 numbers and windows of up to 50,000: building a set for each window is about 2.5 × 10⁹ steps.

**Examples**

```python
nums = [1, 2, 1, 3, 4, 2, 3]
distinct_in_windows(nums, 4)  # [3, 4, 4, 3]
distinct_in_windows(nums, 1)  # [1, 1, 1, 1, 1, 1, 1]
distinct_in_windows(nums, 9)  # []
```

The windows of 4 are `[1, 2, 1, 3]`, `[2, 1, 3, 4]`, `[1, 3, 4, 2]` and `[3, 4, 2, 3]`.''',
    starter=r'''def distinct_in_windows(nums, k):
    """The number of different values in each window of k neighbours."""
    ...''',
    tests=r'''import random
def by_sets(values, k):
    """The same answer another way: build a set for every window."""
    return [len(set(values[i:i + k])) for i in range(len(values) - k + 1)]
def by_previous_places(values, k):
    """And another, in one pass without a map of counts: a number is the first of its kind in a window when its previous equal number lies before the window, so each window's answer is how many such numbers it holds."""
    n = len(values)
    last = {}
    prev = []
    for i, x in enumerate(values):
        prev.append(last.get(x, -1))
        last[x] = i
    after = [n] * n
    for i, p in enumerate(prev):
        if p >= 0:
            after[p] = i
    if k > n:
        return []
    # the first window
    counted = sum(1 for i in range(k) if prev[i] < 0)
    answers = [counted]
    for s in range(1, n - k + 1):
        # the number at s - 1 leaves: it was counted, since its previous equal number lies before it
        counted -= 1
        # the next equal number, if it is inside the window, is now the first of its kind there
        if after[s - 1] <= s + k - 2:
            counted += 1
        # the new number at s + k - 1 enters, and counts if no equal number is in the window
        if prev[s + k - 1] < s:
            counted += 1
        answers.append(counted)
    return answers
rng = random.Random(61)
small = [([rng.randint(1, 5) for _ in range(rng.randint(1, 12))], rng.randint(1, 8)) for _ in range(800)]
period = [i % 1000 + 1 for i in range(100_000)]
varied = [rng.randint(1, 30) for _ in range(100_000)]
assert distinct_in_windows([1, 2, 1, 3, 4, 2, 3], 4) == [3, 4, 4, 3]
assert distinct_in_windows([1, 2, 1, 3, 4, 2, 3], 1) == [1] * 7, "windows of one number"
assert distinct_in_windows([1, 2, 1, 3, 4, 2, 3], 7) == [4], "one window, the whole list"
assert distinct_in_windows([1, 2, 1, 3, 4, 2, 3], 9) == [], "the window is longer than the list"
assert distinct_in_windows([4, 5, 4, 6, 6, 6], 3) == [2, 3, 2, 1], "a key goes when its count reaches 0"
assert distinct_in_windows([7, 7, 7, 7, 7], 2) == [1, 1, 1, 1]
assert distinct_in_windows([1, 2, 3, 4], 2) == [2, 2, 2], "all different"
assert distinct_in_windows([1, 1, 2, 2], 2) == [1, 2, 1], "a pair of equal numbers, then a mixed pair"
assert distinct_in_windows([5], 1) == [1]
assert distinct_in_windows([1, 2, 1, 2, 1, 2], 3) == [2, 2, 2, 2], "an old copy leaves while a new one comes in"
assert distinct_in_windows([9, 8, 9, 8], 3) == [2, 2]
assert distinct_in_windows([10**9, 1, 10**9], 3) == [2], "large values"
wrong = [(v, k) for v, k in small if distinct_in_windows(v, k) != by_sets(v, k)]
assert not wrong, f"{len(wrong)} small lists went wrong, for example {wrong[0]}"
assert distinct_in_windows(period, 1000) == [1000] * 99_001, "100,000 numbers in a repeating pattern of 1,000"
assert distinct_in_windows(period, 400) == [400] * 99_601
assert distinct_in_windows(varied, 50_000) == by_previous_places(varied, 50_000), "100,000 numbers and windows of 50,000"
assert distinct_in_windows(varied, 5) == by_sets(varied, 5), "100,000 numbers and windows of 5"
assert distinct_in_windows(varied, 100_000) == [len(set(varied))], "one window of 100,000 numbers"''',
    hints=[
        r'''Write the windows of 4 of `[1, 2, 1, 3, 4, 2, 3]` one under another. What changes from one window to the next? How much of the window stays the same?''',
        r'''Keep a dictionary from each number to how many times it is in the current window. When the window slides, one number enters (add one to its count) and one leaves (subtract one). The answer for a window is how many numbers are in the dictionary.''',
        r'''After subtracting for the number that leaves, check its count: if it is 0, **delete** the key, or the dictionary will still count a number that is no longer in the window. The window is full once `i >= k - 1`, and the number that leaves at step `i` is `nums[i - k]`.''',
    ],
    solution=r'''def distinct_in_windows(nums, k):
    count = {}
    answers = []
    for i, x in enumerate(nums):
        count[x] = count.get(x, 0) + 1
        if i >= k:
            old = nums[i - k]
            count[old] -= 1
            if count[old] == 0:
                del count[old]
        if i >= k - 1:
            answers.append(len(count))
    return answers''',
    explanation=r'''**The idea.** Neighbouring windows overlap in all but two numbers: the next window gains one on the right and loses one on the left. Keep a map from each number to how many times it is in the window, change two entries per step, and the number of keys is the number of different numbers.

**The deletion.** When the leaving number's count falls to 0 it is no longer in the window, so its key must go; a key with count 0 would still be counted by `len(count)`.

**Which number leaves.** At step `i` the window is `nums[i - k + 1 .. i]` after the new number is added, so the number that has just left is `nums[i - k]`, and nothing leaves until `i >= k`. The first answer is written when the window is full, at `i = k - 1`.

**Complexity.** One addition and at most one removal per number: O(n) on average, and memory for at most `k` keys. Building a set for every window is O(n · k).

**Where it is used.** The number of different users, products or error codes in the last k events of a stream.

**Mistakes to avoid.** Leaving a key with count 0 in the map. Removing `nums[i - k + 1]` or `nums[i - k - 1]`. Writing an answer before the window is full, or one step late. Using a set instead of counts: a number that appears twice in the window must stay when one copy leaves.'''
),
]
