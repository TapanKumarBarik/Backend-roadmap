# SDE Program, track 03, lecture 19 (Introduction to Hashing). The problem map sets eight problems for this lecture's day (Day 20), none of them on the site, so these are our own
# versions of them, in the style of an online assessment: a colorful number (a set of products), the first repeating element (counts, then a scan), the common elements of two
# lists (counts spent against a second list), the sum of the values that occur exactly k times, a palindrome check (toggling a set), the smallest distance between two equal values
# (the last place each value was seen), and the two running-total problems: does a run add up to zero, and how long is the longest one.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-03-03-introduction-to-hashing.py
LECTURE = 'sde-program/03-problem-solving-foundations-2/03-introduction-to-hashing/README.md'

PROBLEMS = [
P(
    slug='colorful-number', title='Colorful Number', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Decide whether a number is colorful: the products of all the contiguous groups of its digits are all different. Keep the products you have seen in a set.',
    related=[
        {'slug': 'contains-duplicate', 'why': 'The same question, "have I seen this?", asked of a list of values.'},
        {'slug': 'valid-anagram', 'why': 'Another check that is easy once you count or remember what you have seen.'},
        {'slug': 'count-duplicates', 'why': 'Counts the repeats instead of stopping at the first.'},
    ],
    statement=r'''Write `is_colorful(n)`. A number is **colorful** if the products of all the contiguous groups of its digits are different from each other. A group is one digit or several digits side by side, and the whole number is a group too.

- `0 <= n <= 10**9`, so there are at most 10 digits.
- A digit 0 makes every group that contains it multiply to 0.
- Return `True` or `False`.

**Examples**

```python
is_colorful(3245)  # True
is_colorful(326)   # False
is_colorful(7)     # True
```

For 3245 the groups are 3, 2, 4, 5 and 3×2 = 6, 2×4 = 8, 4×5 = 20 and 3×2×4 = 24, 2×4×5 = 40 and the whole number, 120: ten different products. For 326 the group 3×2 is 6, and so is the digit 6.''',
    starter=r'''def is_colorful(n):
    """True if every group of digits has its own product."""
    ...''',
    tests=r'''import random
from math import prod
def by_slicing(n):
    """The same answer another way: cut every slice out of the digits, take its product, and look for a repeat."""
    d = [int(c) for c in str(n)]
    products = [prod(d[i:j]) for i in range(len(d)) for j in range(i + 1, len(d) + 1)]
    return len(products) == len(set(products))
rng = random.Random(4)
many = [rng.randint(0, 10**9) for _ in range(3000)]
assert is_colorful(3245), "the products 3, 2, 4, 5, 6, 8, 20, 24, 40, 120 are all different"
assert not is_colorful(326), "3 * 2 and the digit 6 are both 6"
assert is_colorful(7), "one digit"
assert is_colorful(0), "the digit 0 on its own"
assert is_colorful(23)
assert not is_colorful(22), "the same digit twice"
assert not is_colorful(10), "the digit 0 and the group 1, 0 both multiply to 0"
assert not is_colorful(100)
assert is_colorful(235)
assert not is_colorful(236), "2 * 3 is 6"
assert is_colorful(987654321) == by_slicing(987654321)
assert not is_colorful(10**9), "a 1 and nine 0s"
assert not is_colorful(99)
wrong = [n for n in range(5000) if is_colorful(n) != by_slicing(n)]
assert not wrong, f"{len(wrong)} numbers went wrong, for example {wrong[0]}"
wrong = [n for n in many if is_colorful(n) != by_slicing(n)]
assert not wrong, f"{len(wrong)} big numbers went wrong, for example {wrong[0]}"''',
    hints=[
        r'''List the groups of 326 by hand: 3, 2, 6, then 3×2 and 2×6, then 3×2×6. What is the first product that appears twice?''',
        r'''You need to remember every product you have made so far and ask, for each new one, "have I seen this?". That is a set.''',
        r'''Take the digits one at a time as the start of a group. From each start, keep a running product as the group grows to the right. Stop as soon as a product is already in the set.''',
    ],
    solution=r'''def is_colorful(n):
    digits = [int(c) for c in str(n)]
    seen = set()
    for i in range(len(digits)):
        product = 1
        for j in range(i, len(digits)):
            product *= digits[j]
            if product in seen:
                return False
            seen.add(product)
    return True''',
    explanation=r'''**The idea.** The number has at most 10 digits, so it has at most 55 groups. For each group, take the product of its digits and ask whether an earlier group already had that product. "Have I seen this?" is what a set answers in one look, so the check costs nothing extra.

**How the groups are made.** Choose where a group starts, `i`, and extend it to the right one digit at a time, `j`. The product of the group from `i` to `j` is the product of the group from `i` to `j - 1` times the next digit, so one running product per start is enough and no group is multiplied out from scratch.

**Complexity.** At most 55 products for 10 digits: O(d²) for d digits, with a set of up to 55 products. A number of 10⁹ has d = 10, so this is tiny; the problem is about the set, not about speed.

**Where it is used.** Remembering what has been produced so far, and stopping at the first repeat, is the pattern behind de-duplication, cycle detection and "have I processed this id?" checks.

**Mistakes to avoid.** Adding sums instead of products. Forgetting the groups that end at the last digit, or the whole number. Forgetting that a 0 makes every group that contains it multiply to 0, so a number with two groups containing a 0 (the digit 0 and any group around it) is never colorful.'''
),
P(
    slug='first-repeating-element', title='First Repeating Element', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Find the repeated value whose first appearance comes earliest, or -1 if nothing repeats: count every value, then scan from the left.',
    related=[
        {'slug': 'contains-duplicate', 'why': 'Asks only whether some value repeats, which a set answers while scanning.'},
        {'slug': 'count-duplicates', 'why': 'Counts the values that repeat, using the same table of counts.'},
        {'slug': 'majority-element', 'why': 'Another question about which value has a large count.'},
        {'slug': 'single-number', 'why': 'The opposite question: the one value that does not repeat.'},
    ],
    statement=r'''Write `first_repeating(nums)`. Return the repeated value whose **first appearance** comes earliest in the list. Return `-1` if no value appears more than once.

- `1 <= len(nums) <= 10**5` and `1 <= nums[i] <= 10**9`.
- A value repeats if it appears at two or more positions.
- This is not "the value whose second copy comes first": in the first example 3 is repeated first, but 5 is the answer.
- The large tests have 100,000 values: comparing every pair is about 5 × 10⁹ steps.

**Examples**

```python
first_repeating([10, 5, 3, 4, 3, 5, 6])  # 5
first_repeating([6, 10, 5, 4, 9, 120])   # -1
first_repeating([3, 3])                  # 3
```

In the first example 5 first appears at index 1 and 3 at index 2, and both repeat, so the answer is 5.''',
    starter=r'''def first_repeating(nums):
    """The repeated value that appears first in the list, or -1."""
    ...''',
    tests=r'''import random
def by_looking_right(values):
    """The same answer another way: the first position whose value shows up again further right."""
    for i in range(len(values)):
        if values[i] in values[i + 1:]:
            return values[i]
    return -1
def by_sorting(values):
    """And another: sort (value, position) pairs, and from each value that appears twice or more keep where it first appeared."""
    pairs = sorted((v, i) for i, v in enumerate(values))
    best = None
    for k in range(len(pairs) - 1):
        if pairs[k][0] == pairs[k + 1][0] and (k == 0 or pairs[k - 1][0] != pairs[k][0]):
            if best is None or pairs[k][1] < best[0]:
                best = (pairs[k][1], pairs[k][0])
    return -1 if best is None else best[1]
rng = random.Random(8)
small = [[rng.randint(1, 8) for _ in range(rng.randint(1, 9))] for _ in range(500)]
distinct = list(range(1, 100_001))
rng.shuffle(distinct)
many = [rng.randint(1, 60_000) for _ in range(100_000)]
late = list(range(1, 100_000)) + [1]
assert first_repeating([10, 5, 3, 4, 3, 5, 6]) == 5, "3 is the first value to repeat, but 5 appeared first"
assert first_repeating([6, 10, 5, 4, 9, 120]) == -1
assert first_repeating([3, 3]) == 3
assert first_repeating([1]) == -1, "one value"
assert first_repeating([7, 7, 7]) == 7, "three copies of one value"
assert first_repeating([1, 2, 3, 2, 1]) == 1, "the first value, repeated at the very end"
assert first_repeating([4, 1, 2, 2, 4, 1]) == 4
assert first_repeating([9, 8, 8, 9, 7, 7]) == 9, "the second copies come in a different order"
assert first_repeating([2, 3, 4, 3, 2]) == 2
assert first_repeating([10**9, 1, 10**9]) == 10**9, "a large value"
assert first_repeating([5, 6, 7, 8, 9, 5]) == 5
wrong = [v for v in small if first_repeating(v) != by_looking_right(v)]
assert not wrong, f"{len(wrong)} small lists went wrong, for example {wrong[0]}"
assert first_repeating(distinct) == -1, "100,000 different values"
assert first_repeating(late) == 1, "the repeat is the last value"
assert first_repeating(many) == by_sorting(many), "100,000 values with many repeats"''',
    hints=[
        r'''In `[10, 5, 3, 4, 3, 5, 6]` both 3 and 5 repeat. Which one's **first copy** is earlier in the list?''',
        r'''Scanning left to right and stopping when you meet a value you have seen finds the value whose second copy comes first, which is a different question. You need to know the **total** count before you decide.''',
        r'''Count every value in one pass with a dictionary. Then scan the list again from the left, and return the first value whose count is more than 1.''',
    ],
    solution=r'''def first_repeating(nums):
    count = {}
    for x in nums:
        count[x] = count.get(x, 0) + 1
    for x in nums:
        if count[x] > 1:
            return x
    return -1''',
    explanation=r'''**The idea.** Whether a value repeats depends on the whole list, so first count every value. Then the answer is the first value in list order whose count is more than 1: scanning from the left means the first copy found is the first appearance.

**Two questions that sound alike.** "The value whose second copy comes first" is found in one pass with a set, stopping at the first value already in the set. In `[10, 5, 3, 4, 3, 5, 6]` that is 3. "The repeated value that appeared first" is 5. This problem asks for the second, so the counts must be complete before the scan.

**Complexity.** Two passes, each of n dictionary operations: O(n) on average. Comparing every pair is O(n²), about 5 × 10⁹ steps for 100,000 values.

**Where it is used.** Counting first and asking questions second is the pattern behind frequency tables, majority and mode questions, and finding the first unique character in a string.

**Mistakes to avoid.** Returning at the first value found twice while scanning. Scanning the counts dictionary instead of the list, which gives an order that is not the list's. Returning 0 when nothing repeats.'''
),
P(
    slug='common-elements', title='Common Elements', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Return the elements two lists share, each as many times as it appears in both, in sorted order: count one list and spend the counts with the other.',
    related=[
        {'slug': 'valid-anagram', 'why': 'Two lists of characters with the same counts, checked with the same kind of table.'},
        {'slug': 'contains-duplicate', 'why': 'The same table of seen values, asked a simpler question.'},
        {'slug': 'top-k-frequent-elements', 'why': 'Another problem you answer from a table of counts.'},
    ],
    statement=r'''Write `common_elements(a, b)`. Return a **sorted** list of the elements the two lists have in common. A value that appears `p` times in `a` and `q` times in `b` appears `min(p, q)` times in the result.

- `0 <= len(a), len(b) <= 10**5` and `-10**9 <= value <= 10**9`.
- Either list can be empty. Do not change `a` or `b`.
- The large tests have 100,000 values in each list: checking every value of `a` against every value of `b` is about 10¹⁰ steps.

**Examples**

```python
common_elements([2, 2], [2, 2, 2])  # [2, 2]
common_elements([4, 5], [6, 7])     # []
common_elements([1, 3, 3], [3, 1])  # [1, 3]
```

In the first example 2 appears twice in `a` and three times in `b`, so it counts twice. In the third, 3 appears twice in `a` but once in `b`, so it counts once.''',
    starter=r'''def common_elements(a, b):
    """The shared elements, each min(count in a, count in b) times, sorted."""
    ...''',
    tests=r'''import random
from collections import Counter
def by_removing(a, b):
    """The same answer another way: for each value of a, remove one matching value from a copy of b."""
    rest, out = list(b), []
    for x in a:
        if x in rest:
            rest.remove(x)
            out.append(x)
    return sorted(out)
def by_counter(a, b):
    return sorted((Counter(a) & Counter(b)).elements())
rng = random.Random(15)
small = [([rng.randint(0, 5) for _ in range(rng.randint(0, 8))], [rng.randint(0, 5) for _ in range(rng.randint(0, 8))]) for _ in range(500)]
big_a = [rng.randint(-1000, 1000) for _ in range(100_000)]
big_b = [rng.randint(-1000, 1000) for _ in range(100_000)]
assert common_elements([2, 2], [2, 2, 2]) == [2, 2], "2 appears twice in the first list and three times in the second"
assert common_elements([1, 3, 3], [3, 1]) == [1, 3], "3 appears once in the second list"
assert common_elements([1, 2, 2, 3], [2, 2, 2, 1]) == [1, 2, 2]
assert common_elements([4, 5], [6, 7]) == []
assert common_elements([3, 3, 3], [3]) == [3], "one copy in the second list"
assert common_elements([], [1, 2]) == [], "an empty list"
assert common_elements([1, 2], []) == []
assert common_elements([], []) == []
assert common_elements([1, 2, 3], [3, 2, 1]) == [1, 2, 3], "the result is sorted"
assert common_elements([5, 5, 5, 5], [5, 5]) == [5, 5], "the smaller count wins"
assert common_elements([1, 2, 2, 3, 4, 2], [2, 2, 5, 3, 2, 2, 1]) == [1, 2, 2, 2, 3]
assert common_elements([-3, -3, 0, 7], [7, -3, 0, 0]) == [-3, 0, 7], "negative values and zero"
assert common_elements([10**9, -10**9], [-10**9, 10**9, 10**9]) == [-10**9, 10**9]
a, b = [3, 1, 2], [2, 3, 1]
common_elements(a, b)
assert a == [3, 1, 2] and b == [2, 3, 1], "the lists you were given are left alone"
wrong = [(x, y) for x, y in small if common_elements(x, y) != by_removing(x, y)]
assert not wrong, f"{len(wrong)} small pairs went wrong, for example {wrong[0]}"
assert common_elements(big_a, big_b) == by_counter(big_a, big_b), "100,000 values in each list"''',
    hints=[
        r'''For `[1, 2, 2, 3]` and `[2, 2, 2, 1]`, how many 2s can you pair up between the two lists? What limits it?''',
        r'''Think of the first list as a bag of values you may spend. Walk through the second list, and for each value, if the bag still has one, take it out and keep the value.''',
        r'''Build the bag as a dictionary from value to count. Spending a value means `count - 1`; a value with count 0 (or not in the dictionary) cannot be spent. Sort the kept values at the end.''',
    ],
    solution=r'''def common_elements(a, b):
    left = {}
    for x in a:
        left[x] = left.get(x, 0) + 1
    out = []
    for x in b:
        if left.get(x, 0) > 0:
            left[x] -= 1
            out.append(x)
    return sorted(out)''',
    explanation=r'''**The idea.** A value can be shared as many times as it appears in both lists, which is the smaller of its two counts. Count the first list into a dictionary, then walk the second: each value found in the dictionary with a count above 0 is a match, and it spends one count so it cannot be matched again.

**Why spending works.** After `k` matches of a value, the dictionary holds `count - k` for it. Once that reaches 0, further copies in the second list find nothing left. So the number of matches is exactly `min(count in a, count in b)`.

**Complexity.** One pass over each list: O(n + m) on average, plus the sort of the result. Sorting both lists and walking them together costs O((n + m) log) and needs no dictionary; that is the alternative when memory is tight.

**Where it is used.** Finding what two sets of records have in common, merging two lists of ids, and the check inside "is this an anagram of that".

**Mistakes to avoid.** Using sets, which lose the counts. Using `max` instead of `min`. Allowing the count to go below 0 by testing `>= 0`. Forgetting to sort the result, or changing the input lists.'''
),
P(
    slug='k-occurrences', title='K Occurrences', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Sum the distinct values that occur exactly k times in a list, or return -1 if there are none: count the values, then add up the ones with count k.',
    related=[
        {'slug': 'count-duplicates', 'why': 'Another question answered from a table of counts.'},
        {'slug': 'top-k-frequent-elements', 'why': 'Asks for the values with the largest counts, from the same table.'},
        {'slug': 'single-number', 'why': 'The case k = 1 when every other value occurs twice.'},
        {'slug': 'majority-element', 'why': 'Another question about which value has a large count.'},
    ],
    statement=r'''Write `sum_exactly_k(nums, k)`. Return the sum of the **distinct** values that occur exactly `k` times in `nums`, each value counted once. Return `-1` if no value occurs exactly `k` times.

- `1 <= len(nums) <= 10**5`, `0 <= nums[i] <= 10**9` and `1 <= k <= len(nums)`.
- If the only value that occurs `k` times is 0, the sum is 0, not -1.
- The large tests have 100,000 values: counting each value with a scan of the list is about 10¹⁰ steps.

**Examples**

```python
sum_exactly_k([10, 5, 3, 4, 3, 5, 6], 2)  # 8
sum_exactly_k([10, 5, 3, 4, 3, 5, 6], 3)  # -1
sum_exactly_k([0, 0], 2)                  # 0
```

In the first example 5 and 3 each occur twice, and 5 + 3 = 8. Nothing occurs three times, so the second answer is -1.''',
    starter=r'''def sum_exactly_k(nums, k):
    """The sum of the distinct values that occur exactly k times, or -1."""
    ...''',
    tests=r'''import random
from itertools import groupby
def by_counting_each(values, k):
    """The same answer another way: ask the list how many times each distinct value occurs."""
    hits = [v for v in sorted(set(values)) if values.count(v) == k]
    return sum(hits) if hits else -1
def by_sorting(values, k):
    """And another: sort, and look at the length of each run of equal values."""
    hits = [key for key, group in groupby(sorted(values)) if len(list(group)) == k]
    return sum(hits) if hits else -1
rng = random.Random(23)
small = [([rng.randint(0, 6) for _ in range(rng.randint(1, 10))], 0) for _ in range(500)]
small = [(v, rng.randint(1, len(v))) for v, _ in small]
many = [rng.randint(0, 40_000) for _ in range(100_000)]
assert sum_exactly_k([10, 5, 3, 4, 3, 5, 6], 2) == 8, "5 and 3 occur twice"
assert sum_exactly_k([10, 5, 3, 4, 3, 5, 6], 3) == -1, "nothing occurs three times"
assert sum_exactly_k([0, 0], 2) == 0, "the value 0 occurs twice: the sum is 0, not -1"
assert sum_exactly_k([5], 1) == 5
assert sum_exactly_k([1, 2, 3], 1) == 6, "every value once"
assert sum_exactly_k([4, 4, 4], 3) == 4, "each value counted once, not once per copy"
assert sum_exactly_k([4, 4, 4], 2) == -1, "more than k does not count"
assert sum_exactly_k([4, 4, 5, 5, 5], 2) == 4, "at least k is not exactly k"
assert sum_exactly_k([1, 1, 2, 2, 3], 2) == 3, "1 + 2"
assert sum_exactly_k([7, 7, 0, 0, 9], 2) == 7, "a zero among the values that occur k times"
assert sum_exactly_k([10**9, 10**9], 2) == 10**9
assert sum_exactly_k([2, 2, 3, 3, 3, 3], 4) == 3
wrong = [(v, k) for v, k in small if sum_exactly_k(v, k) != by_counting_each(v, k)]
assert not wrong, f"{len(wrong)} small lists went wrong, for example {wrong[0]}"
for k in (1, 2, 3, 5, 9):
    assert sum_exactly_k(many, k) == by_sorting(many, k), f"100,000 values with k = {k}"''',
    hints=[
        r'''In `[10, 5, 3, 4, 3, 5, 6]`, how many times does each distinct value occur? Write it as a table.''',
        r'''A dictionary from value to count answers "how many times?" for every value after one pass. Then you only need to look at the table, not the list.''',
        r'''Add up the keys whose count is exactly `k`. If there are no such keys, return -1. Be careful to tell "no values" from "the values add up to 0".''',
    ],
    solution=r'''def sum_exactly_k(nums, k):
    count = {}
    for x in nums:
        count[x] = count.get(x, 0) + 1
    hits = [x for x, c in count.items() if c == k]
    return sum(hits) if hits else -1''',
    explanation=r'''**The idea.** One pass builds a table from each value to how many times it occurs. The answer is then read from the table: the keys whose count is exactly `k`, added up. No value is counted twice because the table has each value once.

**"None" and "0" are different answers.** The sum of an empty set of values is 0, and so is the sum of the single value 0. The answer `-1` means "no value occurs `k` times", so the code tests whether there were any hits, not whether their sum is 0. Writing `sum(hits) or -1` is a classic slip: it turns a real 0 into -1.

**Complexity.** O(n) on average for the pass and O(distinct values) for the sum. Calling `nums.count` for each value is O(n²).

**Where it is used.** Frequency tables are behind histograms, mode and majority questions, and finding the values that are unique or that occur a particular number of times.

**Mistakes to avoid.** Using "at least k". Adding the value once for every copy. Returning 0 for "none". Confusing the sum with the count of values.'''
),
P(
    slug='check-palindrome-ii', title='Check Palindrome - II', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Decide whether the letters of a string can be rearranged into a palindrome: toggle each letter in a set, and at most one may be left over.',
    related=[
        {'slug': 'valid-palindrome', 'why': 'Checks a string that is already in order; this one asks about any rearrangement.'},
        {'slug': 'valid-anagram', 'why': 'Another question about whether two strings have the same letters.'},
        {'slug': 'longest-palindromic-substring', 'why': 'A harder palindrome problem on the same string.'},
    ],
    statement=r'''Write `can_form_palindrome(s)`. Return `True` if the characters of `s` can be **rearranged** into a palindrome (a string that reads the same forwards and backwards), and `False` if not.

- `1 <= len(s) <= 10**5`, and `s` has only lowercase letters `a` to `z`.
- You only decide whether a rearrangement exists; you do not build it.
- The large tests have 100,000 characters.

**Examples**

```python
can_form_palindrome("carrace")  # True
can_form_palindrome("hello")    # False
can_form_palindrome("aabb")     # True
```

`carrace` can be rearranged into `racecar`. `hello` has the letters h, e and o once each, and only one letter can be in the middle.''',
    starter=r'''def can_form_palindrome(s):
    """True if some rearrangement of s reads the same both ways."""
    ...''',
    tests=r'''import random
from itertools import permutations
def by_permutations(s):
    """The same answer another way: try every rearrangement (only for short strings)."""
    return any(p == p[::-1] for p in set(permutations(s)))
rng = random.Random(11)
small = ["".join(rng.choice("abc") for _ in range(rng.randint(1, 7))) for _ in range(300)]
assert can_form_palindrome("carrace") is True, "racecar"
assert can_form_palindrome("hello") is False, "h, e and o are left over"
assert can_form_palindrome("aabb") is True, "abba: no letter in the middle"
assert can_form_palindrome("a") is True, "one letter"
assert can_form_palindrome("ab") is False
assert can_form_palindrome("aa") is True
assert can_form_palindrome("aab") is True, "aba"
assert can_form_palindrome("abc") is False
assert can_form_palindrome("abcabc") is True
assert can_form_palindrome("abcabcd") is True, "d in the middle"
assert can_form_palindrome("aabbccdde") is True
assert can_form_palindrome("aabbccddef") is False, "e and f"
assert can_form_palindrome("zyxwv") is False
wrong = [s for s in small if can_form_palindrome(s) != by_permutations(s)]
assert not wrong, f"{len(wrong)} small strings went wrong, for example {wrong[0]!r}"
assert can_form_palindrome("a" * 50_000 + "b" * 50_000) is True
assert can_form_palindrome("a" * 50_000 + "b" * 49_999 + "c") is False, "b and c both occur an odd number of times"
assert can_form_palindrome("a" * 49_999 + "b" * 50_000 + "a") is True
assert can_form_palindrome("abcdefghijklmnopqrstuvwxyz" * 3846 + "ab") is False, "many letters, an odd number of most of them"''',
    hints=[
        r'''Write out `racecar` and `abba`. In each, how many letters appear an odd number of times?''',
        r'''A palindrome is made of matching pairs around a middle, which is empty for an even length and one letter for an odd length. So at most one letter can occur an odd number of times.''',
        r'''Go through the string with a set. If a letter is not in the set, add it; if it is, remove it. What is left is the letters that occurred an odd number of times. Check that the set holds at most one letter.''',
    ],
    solution=r'''def can_form_palindrome(s):
    odd = set()
    for c in s:
        if c in odd:
            odd.remove(c)
        else:
            odd.add(c)
    return len(odd) <= 1''',
    explanation=r'''**The idea.** In a palindrome every letter matches a partner on the other side, except possibly one letter in the middle. So a rearrangement exists exactly when at most one letter occurs an odd number of times.

**The toggle.** Instead of counting, keep a set of the letters seen an odd number of times so far. A letter's first appearance adds it, the second removes it, the third adds it again, and so on. When the string ends the set holds exactly the letters with an odd count.

**Complexity.** O(n) for one pass, and the set has at most 26 letters. Trying every rearrangement is n! and only fits strings of a handful of letters.

**Where it is used.** Parity tricks like this one appear in checks that pair things up (matching brackets of one kind, XOR of a list), and in questions of the form "can these be arranged symmetrically".

**Mistakes to avoid.** Requiring no odd count at all, which rejects odd-length palindromes such as `aba`. Requiring exactly one, which rejects `abba`. Allowing two. Forgetting the last character.'''
),
P(
    slug='shaggy-and-distances', title='Shaggy and Distances', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Find the smallest distance between two equal values in a list, or -1 if no value repeats: remember the last place each value was seen.',
    related=[
        {'slug': 'two-sum', 'why': 'Also remembers what you passed in a table, and looks up a partner.'},
        {'slug': 'good-pair', 'why': 'Another question about a pair of positions in one list.'},
        {'slug': 'contains-duplicate', 'why': 'Asks only whether any value repeats.'},
        {'slug': 'first-missing-positive', 'why': 'Another question that is easier once the values are looked up by value.'},
    ],
    statement=r'''Write `min_distance(nums)`. Find two **different positions** `i < j` with `nums[i] == nums[j]` and the smallest possible `j - i`, and return that distance. Return `-1` if no value appears twice.

- `1 <= len(nums) <= 10**5` and `-10**9 <= nums[i] <= 10**9`.
- The distance is the difference of the positions, not of the values.
- The large tests have 100,000 values: comparing every pair is about 5 × 10⁹ steps.

**Examples**

```python
min_distance([1, 2, 1, 4, 5, 4, 4])  # 1
min_distance([1, 2, 3])              # -1
min_distance([7, 1, 7])              # 2
```

In the first example the 1s are 2 apart, the 4s at positions 3, 5 and 6 are 2 and 1 apart, and the smallest is 1.''',
    starter=r'''def min_distance(nums):
    """The smallest j - i over positions i < j with equal values, or -1."""
    ...''',
    tests=r'''import random
def by_all_pairs(values):
    """The same answer another way: look at every pair of positions."""
    best = -1
    for i in range(len(values)):
        for j in range(i + 1, len(values)):
            if values[i] == values[j] and (best == -1 or j - i < best):
                best = j - i
    return best
def by_sorting(values):
    """And another: sort (value, position) pairs; equal values are then next to each other, in position order."""
    pairs = sorted((v, i) for i, v in enumerate(values))
    gaps = [pairs[k + 1][1] - pairs[k][1] for k in range(len(pairs) - 1) if pairs[k][0] == pairs[k + 1][0]]
    return min(gaps) if gaps else -1
rng = random.Random(5)
small = [[rng.randint(0, 6) for _ in range(rng.randint(1, 9))] for _ in range(500)]
distinct = list(range(100_000))
rng.shuffle(distinct)
many = [rng.randint(0, 70_000) for _ in range(100_000)]
assert min_distance([1, 2, 1, 4, 5, 4, 4]) == 1, "the two 4s at the end"
assert min_distance([1, 2, 3]) == -1
assert min_distance([7, 1, 7]) == 2
assert min_distance([5]) == -1, "one value"
assert min_distance([5, 5]) == 1, "next to each other"
assert min_distance([3, 1, 3, 3]) == 1, "the nearest pair is not the first pair"
assert min_distance([4, 9, 9, 4]) == 1, "the 9s are closer than the 4s"
assert min_distance([6, 1, 2, 6, 1, 2]) == 3
assert min_distance([1, 1, 5, 1]) == 1, "the last copy is farther than the earlier gap"
assert min_distance([-4, 2, -4]) == 2, "negative values"
assert min_distance([8, 3, 8, 3, 8]) == 2
assert min_distance([2, 7, 7, 7, 2]) == 1
wrong = [v for v in small if min_distance(v) != by_all_pairs(v)]
assert not wrong, f"{len(wrong)} small lists went wrong, for example {wrong[0]}"
assert min_distance(distinct) == -1, "100,000 different values"
assert min_distance(many) == by_sorting(many), "100,000 values with many repeats"
assert min_distance([1] + list(range(2, 100_000)) + [1]) == 99_999, "the only repeat is the first and last value"''',
    hints=[
        r'''In `[3, 1, 3, 3]` the 3 appears at positions 0, 2 and 3. Which pair of positions gives the smallest distance, and why not the first one?''',
        r'''For the nearest equal partner of a position, you only need the **closest earlier** copy of the same value. That is the most recent place the value was seen.''',
        r'''Keep a dictionary from value to the last position it was seen at. At each position, if the value is in the dictionary, `i - last[value]` is a candidate distance: keep the smallest. Then update the dictionary with the new position.''',
    ],
    solution=r'''def min_distance(nums):
    last = {}
    best = -1
    for i, x in enumerate(nums):
        if x in last and (best == -1 or i - last[x] < best):
            best = i - last[x]
        last[x] = i
    return best''',
    explanation=r'''**The idea.** For each position, the closest earlier position with the same value is the **most recent** one. So one pass is enough: remember, for each value, where it was last seen, and compare the gap to the best so far.

**Why only the last place matters.** If a value was seen at positions p < q and appears again at r, then r - q < r - p, so q is always a better partner for r than p. The dictionary therefore keeps only the latest position and overwrites it each time.

**Complexity.** One pass, with a dictionary lookup per position: O(n) on average. Comparing every pair of positions is O(n²).

**Where it is used.** "Last seen" tables answer questions about the gap between repeats: the shortest time between two requests from the same user, the nearest equal pair, and the sliding-window problems that ask whether a value appeared within the last k positions.

**Mistakes to avoid.** Keeping the first position instead of the latest, which measures to a farther copy. Returning the last distance found instead of the smallest. Starting the best at 0, which no distance can beat. Returning 0 instead of -1 when nothing repeats.'''
),
P(
    slug='sub-array-with-0-sum', title='Sub-array with 0 sum', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Decide whether any non-empty run of consecutive values adds up to zero: a running total that appears twice means the values between add up to zero.',
    related=[
        {'slug': 'subarray-sum-equals-k', 'why': 'Counts the runs with a given sum, the next step on the same idea.'},
        {'slug': 'even-sum-subarrays', 'why': 'Another question about the sums of runs, answered from running totals.'},
        {'slug': 'two-sum', 'why': 'Also looks up what it has already passed in a table.'},
        {'slug': 'contains-duplicate', 'why': 'The same "have I seen this?" check, applied to running totals.'},
    ],
    statement=r'''Write `has_zero_sum_subarray(nums)`. Return `True` if some **non-empty run of consecutive values** of `nums` adds up to 0, and `False` if not.

- `1 <= len(nums) <= 10**5` and `-10**9 <= nums[i] <= 10**9`.
- A single value 0 is a run that adds up to 0.
- The large tests have 100,000 values: adding up every run is about 5 × 10⁹ steps.

**Examples**

```python
has_zero_sum_subarray([4, 2, -3, 1, 6])  # True
has_zero_sum_subarray([1, 2, 3])         # False
has_zero_sum_subarray([2, 3, -5])        # True
```

In the first example 2 + (-3) + 1 = 0. In the third the whole list adds up to 0.''',
    starter=r'''def has_zero_sum_subarray(nums):
    """True if some non-empty run of consecutive values sums to 0."""
    ...''',
    tests=r'''import random
def by_every_run(values):
    """The same answer another way: add up every run, one start at a time."""
    for i in range(len(values)):
        total = 0
        for j in range(i, len(values)):
            total += values[j]
            if total == 0:
                return True
    return False
rng = random.Random(17)
small = [[rng.randint(-4, 4) for _ in range(rng.randint(1, 8))] for _ in range(500)]
positive = [rng.randint(1, 10**9) for _ in range(100_000)]
at_the_end = [1] * 99_999 + [-99_999]
alternating = [5, -5] * 50_000
assert has_zero_sum_subarray([4, 2, -3, 1, 6]) is True, "2 + -3 + 1"
assert has_zero_sum_subarray([1, 2, 3]) is False
assert has_zero_sum_subarray([2, 3, -5]) is True, "the whole list"
assert has_zero_sum_subarray([0]) is True, "a single zero"
assert has_zero_sum_subarray([1]) is False, "a single value that is not zero"
assert has_zero_sum_subarray([-1, 1]) is True
assert has_zero_sum_subarray([5, 0, 5]) is True, "a zero in the middle"
assert has_zero_sum_subarray([1, 2, -3, 4]) is True, "the run starts at the first value"
assert has_zero_sum_subarray([4, 1, 2, -3]) is True, "the run ends at the last value"
assert has_zero_sum_subarray([3, 4, 5, 6]) is False
assert has_zero_sum_subarray([10**9, -10**9]) is True, "large values"
assert has_zero_sum_subarray([-3, -4, 8]) is False, "negative values that do not cancel"
assert has_zero_sum_subarray([1, -1, 1]) is True
wrong = [v for v in small if has_zero_sum_subarray(v) != by_every_run(v)]
assert not wrong, f"{len(wrong)} small lists went wrong, for example {wrong[0]}"
assert has_zero_sum_subarray(positive) is False, "100,000 positive values"
assert has_zero_sum_subarray(at_the_end) is True, "the only run is the whole list"
assert has_zero_sum_subarray(alternating) is True''',
    hints=[
        r'''Write the running totals of `[4, 2, -3, 1, 6]`: 0, 4, 6, 3, 4, 10. Two of them are equal. What does the run between them add up to?''',
        r'''The sum of the values between two positions is the difference of the two running totals there. It is 0 exactly when the totals are **equal**. So you are asking whether a running total ever repeats.''',
        r'''Keep a set of the totals seen so far, starting with the total 0 (the sum of no values yet). For each value, add it to the total, and if the total is already in the set, return `True`; otherwise add it to the set.''',
    ],
    solution=r'''def has_zero_sum_subarray(nums):
    seen = {0}
    total = 0
    for x in nums:
        total += x
        if total in seen:
            return True
        seen.add(total)
    return False''',
    explanation=r'''**The idea.** Let `P[k]` be the sum of the first `k` values, with `P[0] = 0`. The values from position `l` to `r` add up to `P[r + 1] - P[l]`, which is 0 exactly when the two running totals are equal. So the question becomes: does any running total appear twice?

**Why the set starts with 0.** The total 0 exists before any value is added. Without it, a run that begins at the first value, such as the whole list `[2, 3, -5]`, would never be found, because its start total, 0, would be missing from the set.

**Complexity.** One pass with a set lookup per value: O(n) on average and O(n) memory. Adding up every run is O(n²).

**Where it is used.** The same repeated-total idea finds a stretch of days with zero net change in a balance, a segment of a signal that cancels, and, with counts instead of a set, every run with a given sum.

**Mistakes to avoid.** Starting with an empty set. Adding the total before checking for it, which finds a "repeat" at once. Checking whether the single value or the total is 0, which misses runs in the middle. Using an empty run.'''
),
P(
    slug='largest-continuous-sequence-zero-sum', title='Largest Continuous Sequence Zero Sum', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Find the length of the longest run of consecutive values that adds up to zero: remember the first place each running total appeared, and measure back to it.',
    related=[
        {'slug': 'subarray-sum-equals-k', 'why': 'Counts the runs with a given sum, a step on from this one.'},
        {'slug': 'longest-consecutive-sequence', 'why': 'Another "longest run" problem solved with a table of what you have seen.'},
        {'slug': 'even-sum-subarrays', 'why': 'Another question about the sums of runs, answered from running totals.'},
        {'slug': 'two-sum', 'why': 'Also looks up what it has already passed in a table.'},
    ],
    statement=r'''Write `longest_zero_sum(nums)`. Return the **length** of the longest run of consecutive values of `nums` that adds up to 0. Return `0` if no run adds up to 0.

- `1 <= len(nums) <= 10**5` and `-10**9 <= nums[i] <= 10**9`.
- A run is one or more consecutive values. A single value 0 is a run of length 1.
- The large tests have 100,000 values: adding up every run is about 5 × 10⁹ steps.

**Examples**

```python
longest_zero_sum([4, -3, 1, 2, -1, 5])  # 3
longest_zero_sum([1, 2, 3])             # 0
longest_zero_sum([1, -1, 1, -1])        # 4
```

In the first example the run -3, 1, 2 adds up to 0 and has 3 values, and no longer run does.''',
    starter=r'''def longest_zero_sum(nums):
    """The length of the longest run of consecutive values that sums to 0."""
    ...''',
    tests=r'''import random
def by_every_run(values):
    """The same answer another way: add up every run and keep the longest that reaches 0."""
    best = 0
    for i in range(len(values)):
        total = 0
        for j in range(i, len(values)):
            total += values[j]
            if total == 0:
                best = max(best, j - i + 1)
    return best
def by_first_and_last(values):
    """And another: a total that appears at places a < b gives a run of length b - a, so take, for each total, its first and last place."""
    totals = [0]
    for v in values:
        totals.append(totals[-1] + v)
    first, last = {}, {}
    for k, t in enumerate(totals):
        first.setdefault(t, k)
        last[t] = k
    return max(last[t] - first[t] for t in first)
rng = random.Random(29)
small = [[rng.randint(-4, 4) for _ in range(rng.randint(1, 9))] for _ in range(500)]
positive = [rng.randint(1, 10**9) for _ in range(100_000)]
alternating = [1, -1] * 50_000
walk = [rng.randint(-3, 3) for _ in range(100_000)]
assert longest_zero_sum([4, -3, 1, 2, -1, 5]) == 3, "-3, 1, 2"
assert longest_zero_sum([3, 4, -7, 1, 3, 3, 1, -4, 5]) == 4, "-7, 1, 3, 3"
assert longest_zero_sum([1, 2, 3]) == 0
assert longest_zero_sum([1, -1, 1, -1]) == 4, "the whole list: keep the first place of each total"
assert longest_zero_sum([0]) == 1, "a single zero"
assert longest_zero_sum([5]) == 0
assert longest_zero_sum([1, -1]) == 2, "a run that starts at the first value"
assert longest_zero_sum([2, 1, -1, 3]) == 2, "a run in the middle"
assert longest_zero_sum([3, 1, 2, -3]) == 3, "a run that ends at the last value"
assert longest_zero_sum([1, 2, -3, 3, -1, 2, -2]) == 3, "1, 2, -3"
assert longest_zero_sum([2, 3, -5, 7]) == 3, "a run that ends in the middle"
assert longest_zero_sum([0, 0, 0]) == 3, "all zeros"
assert longest_zero_sum([-2, 2, 4, -4]) == 4
assert longest_zero_sum([10**9, -10**9, 5]) == 2, "large values"
wrong = [v for v in small if longest_zero_sum(v) != by_every_run(v)]
assert not wrong, f"{len(wrong)} small lists went wrong, for example {wrong[0]}"
assert longest_zero_sum(positive) == 0, "100,000 positive values"
assert longest_zero_sum(alternating) == 100_000, "the whole list"
assert longest_zero_sum(walk) == by_first_and_last(walk), "100,000 values in -3 to 3"''',
    hints=[
        r'''Write the running totals of `[3, 4, -7, 1, 3, 3, 1, -4, 5]`: 0, 3, 7, 0, 1, 4, 7, 8, 4, 9. Where do totals repeat, and how long is the run between each repeat?''',
        r'''When a total appears at two places a < b, the values from place a to place b - 1 add up to 0, and the run has `b - a` values. For the **longest** run you want the earliest place the total has ever been.''',
        r'''Keep a dictionary from each total to the first place it appeared, starting with total 0 at place 0. For each new total, if it is in the dictionary measure the run back to it; otherwise record the place. Never overwrite a place you have recorded.''',
    ],
    solution=r'''def longest_zero_sum(nums):
    first = {0: 0}
    total = 0
    best = 0
    for k, x in enumerate(nums, 1):
        total += x
        if total in first:
            best = max(best, k - first[total])
        else:
            first[total] = k
    return best''',
    explanation=r'''**The idea.** With running totals `P[0] = 0` and `P[k]` the sum of the first `k` values, the values between places `a` and `b` add up to `P[b] - P[a]`. That is 0 when the two totals are equal, and the run then has `b - a` values. So the longest zero-sum run is the largest gap between two places with the same total.

**Why the first place.** For a given total, the longest run goes from its earliest place to the current one. If you overwrote the recorded place with a later one, you would measure to a nearer start and get a shorter run. So a total's place is recorded once, when first seen, and never changed.

**Why start with 0.** The total 0 exists at place 0, before any value. It is what lets a run that begins at the first value count.

**Complexity.** One pass with a dictionary lookup per value: O(n) on average. Adding up every run is O(n²).

**Where it is used.** The longest stretch with zero net change, equal numbers of two kinds of events (map one to +1 and the other to -1), and the longest run with a given sum if you look up `total - target` instead.

**Mistakes to avoid.** Overwriting the first place. Starting with an empty dictionary. An off-by-one in the length: it is `b - a`, not `b - a + 1` or `b - a - 1`, when places count the values taken. Keeping the shortest run, or the first one found, instead of the longest.'''
),
]
