# SDE Program, track 03, lecture 17 (Introduction to Sorting). The problem map's code problems for this lecture's day that the site did not have yet
# (Largest Number, Elements Removal; Noble Integer, Arithmetic Progression? and Sort by Color exist already as noble-integer, arithmetic-progression and
# sort-colors), and one online-assessment style problem: every pair with the smallest gap, among up to 200,000 values.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-03-01-introduction-to-sorting.py
LECTURE = 'sde-program/03-problem-solving-foundations-2/01-introduction-to-sorting/README.md'

PROBLEMS = [
P(
    slug='largest-number', title='Largest Number', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Write a list of numbers one after another to make the largest number: sort by a comparator of your own, a before b when a + b is the larger text.',
    related=[
        {'slug': 'merge-intervals', 'why': 'Also sorts by a rule of your own first, then makes one pass.'},
        {'slug': 'noble-integer', 'why': 'Another answer you read off a sorted list.'},
        {'slug': 'sort-colors', 'why': 'When the values come from a tiny set, no comparator is needed at all.'},
        {'slug': 'kth-largest-element', 'why': 'Sorting everything is one way to find a large value; there are faster ones.'},
    ],
    statement=r'''Write `largest_number(nums)`. Write all the numbers of `nums` one after another, in any order you like, to make the largest number you can. Return it as a **string**: it can be far too long for an integer.

- `1 <= len(nums) <= 10**5` and `0 <= nums[i] <= 10**9`.
- If every number is 0, return `"0"`, not `"000"`.
- Do not change `nums`.
- The large test has 30,000 numbers: trying every order is hopeless (n! of them), and sorting by value or by text is not right either.

**Examples**

```python
largest_number([10, 2])             # "210"
largest_number([3, 30, 34, 5, 9])   # "9534330"
largest_number([0, 0])              # "0"
```

In the second example sorting by value, largest first, would give `3430953`, and sorting the text from largest to smallest would give `9534303`. The best order puts `3` before `30`, because `330` is larger than `303`.''',
    starter=r'''def largest_number(nums):
    """The largest number made by writing the numbers one after another, as a string."""
    ...''',
    tests=r'''import random
from fractions import Fraction
from itertools import permutations, product
def best_by_trying_every_order(values):
    return str(max(int("".join(map(str, order))) for order in permutations(values)))
def by_repeating_decimal(values):
    """The same answer another way: sort by the repeating decimal 0.sss... of each number's text, largest first."""
    texts = sorted(map(str, values), key=lambda s: Fraction(int(s), 10 ** len(s) - 1), reverse=True)
    joined = "".join(texts)
    return "0" if joined[0] == "0" else joined
pool = [0, 1, 2, 9, 10, 12, 21, 121]
rng = random.Random(5)
five = [[rng.choice([0, 1, 5, 9, 10, 34, 30, 3, 121, 12, 100, 824, 8247]) for _ in range(5)] for _ in range(250)]
many = [rng.choice([rng.randint(0, 999), rng.randint(0, 10**9), 10**9, 10**8, 0]) for _ in range(30_000)]
assert largest_number([10, 2]) == "210"
assert largest_number([3, 30, 34, 5, 9]) == "9534330", "3 before 30: 330 is larger than 303"
assert largest_number([0, 0]) == "0", "all zeros: one 0, not 00"
assert largest_number([0]) == "0"
assert largest_number([7]) == "7"
assert largest_number([0, 0, 0, 0]) == "0"
assert largest_number([824, 8247]) == "8248247", "824 + 8247 beats 8247 + 824"
assert largest_number([12, 121]) == "12121", "12 + 121 beats 121 + 12"
assert largest_number([121, 12]) == "12121", "the order of the input does not matter"
assert largest_number([20, 1]) == "201"
assert largest_number([0, 1]) == "10", "a zero goes last, not first"
assert largest_number([0, 0, 1]) == "100"
assert largest_number([5, 5, 5]) == "555"
assert largest_number([10, 100]) == "10100"
assert largest_number([432, 43243]) == "43243432"
assert largest_number([999999999, 9, 99, 999]) == "9" * 15, "all nines"
assert largest_number([10**9, 10**8]) == "1000000001000000000", "100000000 + 1000000000 beats 1000000000 + 100000000"
kept = [3, 30, 34, 5, 9]
largest_number(kept)
assert kept == [3, 30, 34, 5, 9], "the list you were given is left alone"
wrong = [v for size in range(1, 5) for v in product(pool, repeat=size) if largest_number(list(v)) != best_by_trying_every_order(v)]
assert not wrong, f"{len(wrong)} small lists went wrong, for example {list(wrong[0])}"
wrong = [v for v in five if largest_number(v) != best_by_trying_every_order(v)]
assert not wrong, f"{len(wrong)} lists of five went wrong, for example {wrong[0]}"
assert largest_number(many) == by_repeating_decimal(many), "30,000 numbers"''',
    hints=[
        r'''Which of two numbers should come first? Try `3` and `30`: written as `330` or as `303`. And `824` and `8247`: `8248247` or `8247824`. The answer depends on how the two **combine**, not on which is bigger or longer.''',
        r'''Put `a` before `b` when the text `a + b` is larger than the text `b + a`. That is a rule about a **pair**, so it is a comparator, not a key. In Python, wrap it with `functools.cmp_to_key`; in JavaScript pass it to `sort`.''',
        r'''Sort the numbers as **text** with that rule, then join them. One special case: if the first piece of the result is `"0"`, every number was 0, and the answer is `"0"`, not a row of zeros.''',
    ],
    solution=r'''from functools import cmp_to_key


def largest_number(nums):
    texts = [str(x) for x in nums]

    def before(a, b):                  # a goes first when a + b is the larger text
        if a + b > b + a:
            return -1
        if a + b < b + a:
            return 1
        return 0

    texts.sort(key=cmp_to_key(before))
    result = "".join(texts)
    return "0" if result[0] == "0" else result''',
    explanation=r'''**The idea.** Neither sorting by value nor sorting by text is right: for `3` and `30` the value order puts 30 first and the text order (largest first) does too, but `330` beats `303`. What matters is how two numbers **combine**. Put `a` before `b` when `a + b` (the two written one after another) is larger than `b + a`, and sort by that rule.

**Why that rule is a valid order.** Say `a` has p digits and `b` has q digits. Then `a + b` is `a * 10^q + b` and `b + a` is `b * 10^p + a`, and the first is larger exactly when `a / (10^p - 1)` is larger than `b / (10^q - 1)`: the repeating decimals `0.aaa...` and `0.bbb...`. That compares two ordinary numbers, so the rule cannot go in a circle: if `a` goes before `b` and `b` before `c`, then `a` goes before `c`. A comparator that is not consistent like this gives an unpredictable order. And since sorting by this rule puts a larger piece in front of a smaller one wherever they sit, swapping any two neighbours that are the wrong way round can only make the number larger: that is the exchange argument that the sorted order is best.

**The zeros.** If the first piece of the result is `"0"`, then every piece is `"0"` (a larger piece would have come first), and the answer is `"0"`.

**Complexity.** O(n log n) comparisons, each comparing two strings of at most 10 characters, so O(n log n) time in all, and O(n) extra memory for the texts. For numbers up to 10⁹ there is also a key that needs no comparator: repeat each text ten times (`s * 10`) and sort by that, largest first.

**Where it is used.** The same "sort by a rule about a pair" appears whenever the best order depends on how two items combine: scheduling jobs by a ratio, merging files, ordering the parts of a name. In an interview, the point is to say why value order and text order fail, and to give the counter-example `3` and `30`.

**Mistakes to avoid.** Sorting by value or by plain text. A JavaScript comparator that returns `a + b > b + a`, a true or false value, instead of a number. Forgetting the all-zeros case. Comparing the numbers as integers, so that `330` and `303` are never looked at.'''
),
P(
    slug='elements-removal', title='Elements Removal', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Remove the elements one at a time, each removal costing the sum of what is still in the list; the cheapest order is largest first, which an exchange argument proves.',
    related=[
        {'slug': 'meeting-rooms-ii', 'why': 'Another greedy answer that only appears after the events are sorted.'},
        {'slug': 'merge-intervals', 'why': 'Also sorts first so that the right choice sits next to the last one.'},
        {'slug': 'noble-integer', 'why': 'Another answer you read off a sorted list.'},
    ],
    statement=r'''Write `min_removal_cost(A)`. You remove the elements of `A` one at a time, in any order, until none are left. Removing an element costs the **sum of everything still in the list, including that element**. Return the smallest total cost.

- `1 <= len(A) <= 10**5` and `0 <= A[i] <= 10**9`.
- The answer can be far larger than 10⁹; Python's integers hold it exactly.
- Do not change `A`.
- The large tests have 100,000 values: trying every order is hopeless (n! of them).

**Examples**

```python
min_removal_cost([2, 5, 3])   # 17
min_removal_cost([7])         # 7
min_removal_cost([1, 2])      # 4
```

In the first example the sum is 10. Removing 5, then 3, then 2 costs 10 + 5 + 2 = 17. Removing 2, then 3, then 5 costs 10 + 8 + 5 = 23.''',
    starter=r'''def min_removal_cost(A):
    """The smallest total cost of removing every element, where each removal costs the sum still in the list."""
    ...''',
    tests=r'''import random
from itertools import accumulate, permutations
def cost_of(order):
    left, total = sum(order), 0
    for v in order:
        total += left
        left -= v
    return total
def best_by_trying_every_order(values):
    return min(cost_of(order) for order in permutations(values))
rng = random.Random(3)
small = [[rng.randint(0, 20) for _ in range(rng.randint(1, 6))] for _ in range(300)]
big = [rng.randint(0, 10**9) for _ in range(100_000)]
assert min_removal_cost([2, 5, 3]) == 17, "5, then 3, then 2: 10 + 5 + 2"
assert min_removal_cost([7]) == 7
assert min_removal_cost([1, 2]) == 4
assert min_removal_cost([1, 2, 3, 4]) == 20, "4, 3, 2, 1: 10 + 6 + 3 + 1"
assert min_removal_cost([4, 4]) == 12
assert min_removal_cost([0, 0, 0]) == 0
assert min_removal_cost([0, 5]) == 5, "the 5 first costs 5, then the 0 costs 0"
assert min_removal_cost([3, 1, 2]) == min_removal_cost([1, 2, 3]), "the order of the input does not matter"
kept = [2, 5, 3]
min_removal_cost(kept)
assert kept == [2, 5, 3], "the list you were given is left alone"
wrong = [v for v in small if min_removal_cost(v) != best_by_trying_every_order(v)]
assert not wrong, f"{len(wrong)} small lists went wrong, for example {wrong[0]}"
assert min_removal_cost([10**9] * 100_000) == 10**9 * 100_000 * 100_001 // 2, "100,000 equal values"
assert min_removal_cost(big) == sum(accumulate(sorted(big))), "100,000 random values"''',
    hints=[
        r'''Take just two neighbours in the order, `x` removed right before `y`, and let `S` be the sum of the list just before `x` goes. What do the two removals cost? What do they cost if you swap them?''',
        r'''In that order they cost `S + (S - x)`; swapped they cost `S + (S - y)`. The second is smaller when `y` is larger than `x`. So whenever a smaller value is removed right before a larger one, swapping them helps: the best order removes the **largest first**.''',
        r'''Sort from largest to smallest. The element at position `i` (counting from 0) is counted in the sum for its own removal and for every removal before it: `i + 1` times. So the total is the sum of `(i + 1) * value`.''',
    ],
    solution=r'''def min_removal_cost(A):
    # Largest first. The element at position i of the sorted order is
    # still in the list for its own removal and the i removals before it.
    ordered = sorted(A, reverse=True)
    return sum((i + 1) * v for i, v in enumerate(ordered))''',
    explanation=r'''**The idea.** Look at any two neighbours in the order of removals: `x` removed right before `y`, with `x < y`. Let `S` be the sum of the list just before `x` is removed. In that order the two removals cost `S + (S - x)`. Swap them and they cost `S + (S - y)`, which is smaller because `y > x`. Nothing else changes: the removals before them and after them see the same sums. So whenever a smaller value is removed right before a larger one, swapping them makes the total smaller, and the best order has no such pair: it is in **descending order**. This is called an **exchange argument**, and it is the usual way to justify a greedy order.

**Counting the cost.** In that order, the element at position `i` (from 0) is part of the sum at its own removal and at each of the `i` removals before it, so it is counted `i + 1` times, and the total is the sum of `(i + 1) * value`. Equivalent: the total is the sum of the prefix sums of the list sorted from smallest to largest.

**Complexity.** O(n log n) for the sort, then one pass: O(n log n) time and O(n) extra memory for the sorted copy. The answer can be about n² / 2 times the largest value, so it needs more than 32 bits: 5 × 10¹⁸ for the largest test here.

**Where it is used.** The same argument orders jobs by a ratio, picks which lists to merge first (always the two smallest, as in Huffman coding) and decides in which order to pay off debts. In an interview the proof matters as much as the code: say "swap two neighbours that are the wrong way round and it can only get better".

**Mistakes to avoid.** Removing the smallest first. Leaving out the element itself, so the cost is the sum of the rest (that counts `i` times instead of `i + 1`). Counting `n - i` times, which is the ascending order. A 32-bit integer for the total.'''
),
P(
    slug='smallest-gap-pairs', title='Smallest Gap Pairs', topic='binary-search-and-sorting', difficulty='intermediate', module=LECTURE,
    description='An online-assessment problem: list every pair of values with the smallest difference, among up to 200,000 distinct values. Sort, find the smallest neighbour gap, collect the neighbours that have it.',
    related=[
        {'slug': 'minimum-absolute-difference', 'why': 'The easier question: just the smallest gap, not the pairs that have it.'},
        {'slug': 'count-close-pairs', 'why': 'Another sorted-list question about how far apart two values are.'},
        {'slug': 'contains-duplicate', 'why': 'A gap of 0 is a repeat: sorting finds both.'},
        {'slug': 'merge-intervals', 'why': 'Also sorts first and then looks only at neighbours.'},
    ],
    statement=r'''Write `closest_pairs(values)`. `values` holds **distinct** whole numbers. Return every pair `[a, b]` with `a < b` whose difference `b - a` is the **smallest** difference between any two of the values. List the pairs in increasing order of `a`.

- `2 <= len(values) <= 2 * 10**5` and each value is between `-10**9` and `10**9`.
- Do not change `values`.
- The large tests have 200,000 values: comparing every pair is about 2 × 10¹⁰ steps. And the answer itself can hold 199,999 pairs, so it is built in one pass, not by searching for each pair.

**Examples**

```python
closest_pairs([4, 2, 1, 3])        # [[1, 2], [2, 3], [3, 4]]
closest_pairs([1, 3, 6, 10, 15])   # [[1, 3]]
closest_pairs([8, -2])             # [[-2, 8]]
```

In the first example every neighbour pair is 1 apart, and all three are returned. In the second the smallest gap is 2, between 1 and 3 only.''',
    starter=r'''def closest_pairs(values):
    """Every pair [a, b], a < b, with the smallest difference between any two values, in increasing order of a."""
    ...''',
    tests=r'''import random
def by_trying_every_pair(values):
    pairs = [sorted((a, b)) for i, a in enumerate(values) for b in values[i + 1:]]
    smallest = min(b - a for a, b in pairs)
    return sorted(p for p in pairs if p[1] - p[0] == smallest)
rng = random.Random(11)
small = [rng.sample(range(-20, 21), rng.randint(2, 9)) for _ in range(400)]
steps = list(range(0, 600_000, 3))
rng.shuffle(steps)
apart = [10 * i for i in range(200_000)]
apart[1000] = apart[999] + 1
rng.shuffle(apart)
assert closest_pairs([4, 2, 1, 3]) == [[1, 2], [2, 3], [3, 4]], "every neighbour pair is 1 apart"
assert closest_pairs([1, 3, 6, 10, 15]) == [[1, 3]]
assert closest_pairs([8, -2]) == [[-2, 8]], "two values: that pair"
assert closest_pairs([-5, -3, 0]) == [[-5, -3]], "negative values"
assert closest_pairs([10, 1, 4, 7]) == [[1, 4], [4, 7], [7, 10]], "unsorted input, gap 3 everywhere"
assert closest_pairs([1, 10, 11, 20, 21]) == [[10, 11], [20, 21]], "two separate pairs, gap 1"
assert closest_pairs([0, 100, 99, 50]) == [[99, 100]]
assert closest_pairs([-10**9, 10**9]) == [[-10**9, 10**9]]
kept = [4, 2, 1, 3]
closest_pairs(kept)
assert kept == [4, 2, 1, 3], "the list you were given is left alone"
wrong = [v for v in small if closest_pairs(v) != by_trying_every_pair(v)]
assert not wrong, f"{len(wrong)} small lists went wrong, for example {wrong[0]}"
pairs = closest_pairs(steps)
assert len(pairs) == 199_999 and pairs[0] == [0, 3] and pairs[-1] == [599_994, 599_997], "200,000 values, every neighbour pair has the smallest gap"
assert closest_pairs(apart) == [[9990, 9991]], "200,000 values, one pair at distance 1"''',
    hints=[
        r'''If two values are the closest pair, can there be a third value between them? What does that say about where the pair sits once the values are in order?''',
        r'''After sorting, the two values of any closest pair are **neighbours**: a value between them would be closer to both. So only the `n - 1` gaps between neighbours matter. Find the smallest of them.''',
        r'''Make a second pass over the neighbours and keep every pair whose gap equals that smallest gap. They come out already in increasing order of `a`, because the list is sorted. Do not change the list you were given: sort a copy.''',
    ],
    solution=r'''def closest_pairs(values):
    ordered = sorted(values)                    # a copy: values is left alone
    smallest = min(b - a for a, b in zip(ordered, ordered[1:]))
    return [[a, b] for a, b in zip(ordered, ordered[1:]) if b - a == smallest]''',
    explanation=r'''**The idea.** If two values `a < b` are a closest pair, no third value can lie strictly between them: it would be closer to one of them. So in the sorted order they are **neighbours**, and only the `n - 1` neighbour gaps can be the smallest gap. Sort once, take the smallest gap between neighbours, and list every neighbour pair that has it. Comparing every pair would be about n² / 2 steps; here it is one sort and two passes.

**The output.** Every neighbour pair with the smallest gap is returned. There can be many: if the values are 0, 3, 6, 9, ..., all `n - 1` pairs qualify. Equal gaps can also be apart from each other, as in `[1, 10, 11, 20, 21]`. Since the list is sorted, the pairs come out in increasing order of `a`, with no second sort.

**Complexity.** O(n log n) for the sort, then two O(n) passes: O(n log n) time. O(n) extra memory for the sorted copy, and the answer itself.

**Where it is used.** The closest pair in one dimension is the first thing to try in any "nearest" question: the nearest timestamps in a log, the two closest prices, the smallest gap between booked times. In an online assessment this is the "sort, then compare neighbours" pattern with one twist, the output of more than one pair.

**Mistakes to avoid.** Comparing every pair. Returning only the first pair with the smallest gap. Sorting `values` in place when the statement says not to. Writing the pair as `[b, a]`. Finding the smallest gap in the same pass that collects the pairs and forgetting to clear what was collected when a smaller gap shows up (the two-pass version above avoids this).'''
),
]
