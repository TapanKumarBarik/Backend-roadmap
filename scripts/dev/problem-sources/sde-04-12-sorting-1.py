# SDE Program, track 04, lecture 42 (Sorting 1). The problem map sets six coding problems for this lecture's day (Day 43): Wave Array, Array with consecutive elements and Merge Two Sorted
# Arrays are on the site already. Three are built here from the map's one-line descriptions: Kth Smallest Element
# (sort and read place k - 1), Chocolate Distribution (sort, then the best window of m neighbours) and MaxMod (the second biggest distinct value, in one pass).
# Every answer is checked against a slow version that tries everything on small inputs; the big inputs are shuffles whose answers are worked out another way.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-04-12-sorting-1.py
LECTURE = 'sde-program/04-advanced-dsa-1/12-sorting-1/README.md'

PROBLEMS = [
P(
    slug='kth-smallest-element', title='Kth Smallest Element', topic='binary-search-and-sorting', difficulty='beginner', module=LECTURE,
    description='Find the kth smallest value of a list, counting k from 1 and counting every copy of a repeated value: sort a copy and read place k - 1.',
    related=[
        {'slug': 'kth-largest-element', 'why': 'The same question from the big end, answered with a heap instead of a sort.'},
        {'slug': 'wave-array', 'why': 'Another problem that sorts first and then reads the sorted list.'},
        {'slug': 'minimum-absolute-difference', 'why': 'Another answer that lies between neighbours of the sorted list.'},
    ],
    statement=r'''Write `kth_smallest_element(nums, k)`. Return the **kth smallest** value of `nums`, counting `k` from 1: the 1st smallest is the minimum, and the `len(nums)`th is the maximum. A repeated value counts **once for each copy**, so in `[2, 2, 1, 3]` the 2nd and the 3rd smallest values are both `2`.

- `1 <= k <= len(nums) <= 10**5`, and each value is between `-10**9` and `10**9`. Values can repeat.
- Do not change `nums`.
- Taking the smallest value away `k` times looks at about `k * n` items: for 100,000 values and `k = 50,000` that is 3.75 billion.

**Examples**

```python
kth_smallest_element([7, 10, 4, 3, 20, 15], 3)   # 7
kth_smallest_element([2, 2, 1, 3], 3)            # 2
kth_smallest_element([5], 1)                     # 5
kth_smallest_element([9, 8, 7, 6, 5], 5)         # 9
```''',
    starter=r'''def kth_smallest_element(nums, k):
    """The kth smallest value of nums, with k counted from 1."""
    ...''',
    tests=r'''assert kth_smallest_element([7, 10, 4, 3, 20, 15], 3) == 7
assert kth_smallest_element([2, 2, 1, 3], 3) == 2, "the two 2s are the 2nd and the 3rd smallest"
assert kth_smallest_element([5], 1) == 5
assert kth_smallest_element([9, 8, 7, 6, 5], 5) == 9, "k = n is the maximum"
assert kth_smallest_element([9, 8, 7, 6, 5], 1) == 5, "k = 1 is the minimum"
assert kth_smallest_element([9, 4, 7, 4, 1], 3) == 4
assert kth_smallest_element([9, 9, 5], 2) == 9, "repeated values count once for each copy"
assert kth_smallest_element([-3, -10, 0, 8], 2) == -3
assert kth_smallest_element([4, 4, 4, 4], 3) == 4
assert kth_smallest_element([10**9, -10**9], 1) == -10**9
assert kth_smallest_element([10**9, -10**9], 2) == 10**9

original = [7, 10, 4, 3, 20, 15]
before = list(original)
kth_smallest_element(original, 4)
assert original == before, "nums must not be changed: sort a copy"

def by_removing(values, k):
    values = list(values)
    for _ in range(k - 1):
        values.remove(min(values))
    return min(values)

seed = 5
for _ in range(200):
    seed = (seed * 75 + 74) % 65537
    size = 1 + seed % 12
    values = []
    for _ in range(size):
        seed = (seed * 75 + 74) % 65537
        values.append(seed % 15 - 7)
    seed = (seed * 75 + 74) % 65537
    k = 1 + seed % size
    assert kth_smallest_element(values, k) == by_removing(values, k), f"{values}, k = {k}"

big = [(i * 31) % 100000 - 50000 for i in range(100000)]   # a shuffle of -50000 .. 49999
for k in (1, 2, 50000, 99999, 100000):
    assert kth_smallest_element(big, k) == k - 1 - 50000, f"k = {k}"''',
    solution=r'''def kth_smallest_element(nums, k):
    ordered = sorted(nums)
    return ordered[k - 1]''',
    explanation=r'''**The idea.** In a sorted list the values are in order, so the kth smallest is just **the value at place `k - 1`** (places count from 0). Sort a copy, and read that place. Repeated values need no special care: in `[1, 2, 2, 3]` the places 1 and 2 both hold a 2, so a repeated value is counted once for each copy, which is what the problem asks.

**The slow way.** Find the smallest value, take it away, and do it `k` times: every search looks at everything that is left, so it costs about `k * n` looks. For `n = 100,000` and `k = n / 2` that is 3.75 billion. Sorting costs about `n * log2(n)` comparisons, 1.7 million for 100,000 values, whatever `k` is, so the removing only wins when `k` is below `log2(n)`, which is 17 here.

**Checking it.** The tests compare with the removing way for 200 random lists (with many repeated values and negative numbers), try `k = 1` and `k = n`, check that `nums` is unchanged, and use a shuffle of 100,000 values in which the answer for each `k` is known without sorting: the shuffle holds each of `-50000 .. 49999` once, so the kth smallest is `k - 1 - 50000`.

**Complexity.** O(n log n) time and O(n) memory for the sorted copy. A partition-based search (quickselect) takes O(n) on average, and a later lecture builds the partition it needs. Mistakes to avoid: reading place `k` instead of `k - 1`, `sorted(set(nums))` (it counts a repeated value once), `nums.sort()` (it changes the caller's list), and `ordered[-k]`, which is the kth **largest**.''',
    hints=[
        r'''Write the list sorted. Where is the 3rd smallest value of `[7, 10, 4, 3, 20, 15]` in the sorted list? What about the 1st, and the last?''',
        r'''Places of a list count from 0, but `k` counts from 1. The kth smallest is at place `k - 1` of the sorted list. A repeated value takes one place for each copy, so nothing special is needed.''',
        r'''`sorted(nums)` makes a sorted copy and leaves `nums` alone, while `nums.sort()` changes the list that was passed in. Return `sorted(nums)[k - 1]`.''',
    ],
),
P(
    slug='chocolate-distribution', title='Chocolate Distribution', topic='stacks-heaps-and-intervals', difficulty='intermediate', module=LECTURE,
    description='Give m students one packet each so that the biggest minus the smallest packet given out is as small as possible: sort, and take the best window of m neighbours.',
    related=[
        {'slug': 'minimum-absolute-difference', 'why': 'Another answer that lies between neighbours of the sorted list.'},
        {'slug': 'kth-smallest-element', 'why': 'Another problem that sorts first and then reads the sorted list.'},
        {'slug': 'smallest-gap-pairs', 'why': 'Another search for the closest values by looking at neighbours.'},
    ],
    statement=r'''Write `chocolate_distribution(packets, m)`. The list `packets` holds how many chocolates are in each packet, and `m` students get **one packet each** (a packet goes to at most one student). Return the **smallest possible difference** between the packet with the most chocolates and the packet with the fewest among the `m` that are given out. If there are fewer packets than students (`m > len(packets)`), return `-1`.

- `1 <= m <= 10**5`, `1 <= len(packets) <= 10**5`, and each packet holds between 1 and `10**9` chocolates. Values can repeat.
- Do not change `packets`.
- Trying every choice of `m` packets looks at `C(n, m)` choices: for 100,000 packets and 50,000 students that is more than the number of atoms in the universe.

**Examples**

```python
chocolate_distribution([7, 3, 2, 4, 9, 12, 56], 3)       # 2   (the packets 2, 3 and 4)
chocolate_distribution([3, 4, 1, 9, 56, 7, 9, 12], 5)    # 6   (3, 4, 7, 9, 9)
chocolate_distribution([5, 5, 5], 2)                     # 0
chocolate_distribution([10, 20], 3)                      # -1
```''',
    starter=r'''def chocolate_distribution(packets, m):
    """The smallest (biggest - smallest) over the choices of m packets, or -1."""
    ...''',
    tests=r'''assert chocolate_distribution([7, 3, 2, 4, 9, 12, 56], 3) == 2
assert chocolate_distribution([3, 4, 1, 9, 56, 7, 9, 12], 5) == 6
assert chocolate_distribution([5, 5, 5], 2) == 0
assert chocolate_distribution([10, 20], 3) == -1, "more students than packets"
assert chocolate_distribution([10, 20], 2) == 10, "m = n: every packet is given out"
assert chocolate_distribution([10, 20], 1) == 0, "one student: one packet, no difference"
assert chocolate_distribution([42], 1) == 0
assert chocolate_distribution([4, 4, 4, 9], 3) == 0
assert chocolate_distribution([1, 100, 200, 201, 202], 3) == 2, "the best window is the last one"
assert chocolate_distribution([1, 2, 3, 100, 200], 3) == 2, "the best window is the first one"
assert chocolate_distribution([1, 50, 52, 100, 150], 2) == 2, "the best window is in the middle"
assert chocolate_distribution([202, 1, 200, 100, 201], 3) == 2, "the packets come in any order"
assert chocolate_distribution([10**9, 1], 2) == 10**9 - 1

original = [7, 3, 2, 4, 9, 12, 56]
before = list(original)
chocolate_distribution(original, 3)
assert original == before, "packets must not be changed: sort a copy"

from itertools import combinations

def by_trying_every_choice(values, m):
    if m > len(values):
        return -1
    return min(max(c) - min(c) for c in combinations(values, m))

seed = 8
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    size = 1 + seed % 9
    values = []
    for _ in range(size):
        seed = (seed * 75 + 74) % 65537
        values.append(1 + seed % 40)
    seed = (seed * 75 + 74) % 65537
    m = 1 + seed % (size + 1)
    assert chocolate_distribution(values, m) == by_trying_every_choice(values, m), f"{values}, m = {m}"

big = [(i * 31) % 100000 + 1 for i in range(100000)]   # a shuffle of 1 .. 100000
assert chocolate_distribution(big, 50000) == 49999, "every window of m neighbours of 1 .. 100000 has the gap m - 1"
assert chocolate_distribution(big, 1) == 0
assert chocolate_distribution(big, 100000) == 99999
assert chocolate_distribution(big, 100001) == -1''',
    solution=r'''def chocolate_distribution(packets, m):
    n = len(packets)
    if m > n:
        return -1
    ordered = sorted(packets)
    best = ordered[m - 1] - ordered[0]
    for i in range(1, n - m + 1):
        best = min(best, ordered[i + m - 1] - ordered[i])
    return best''',
    explanation=r'''**The idea.** Take any choice of `m` packets, with the smallest `s` and the biggest `t`. Every packet of the list **between** `s` and `t` could be given out without making the gap wider, and there are at least `m` of them (the `m` packets of the choice are among them). So `m` **neighbours** of the *sorted* list do at least as well: the best choice can always be a **window** of `m` packets next to each other once the list is sorted. The gap of the window that starts at place `i` is `ordered[i + m - 1] - ordered[i]`, its last packet minus its first, and there are `n - m + 1` windows.

**The slow way.** Try every choice of `m` packets and take the biggest minus the smallest of each: `C(n, m)` choices, 35 for 7 packets and 3 students, and hopeless for 100,000 packets. The sort and the windows cost about `n * log2(n) + n`.

**Checking it.** The tests compare with trying every choice (`itertools.combinations`) for 300 random small lists, put the best window first, last and in the middle, give the packets in any order, check that `packets` is unchanged, and use a shuffle of `1 .. 100000`, where every window of `m` neighbours has the gap `m - 1`, so the answer is known without sorting.

**Complexity.** O(n log n) time and O(n) memory. Mistakes to avoid: windows of the **unsorted** list, forgetting the case `m > n` (which has no answer, so `-1`), running the last windows off the end (there are `n - m + 1` windows, and the last starts at place `n - m`), and counting `m = n` as impossible.''',
    hints=[
        r'''Sort `[7, 3, 2, 4, 9, 12, 56]` and look at the packets 2, 3, 4. Would a choice that skips a packet in between ever beat three packets that sit next to each other?''',
        r'''After sorting, the best `m` packets are `m` neighbours. There are `n - m + 1` such windows. What is the gap of the window that starts at place `i`?''',
        r'''Return `-1` first when `m > n`. Then sort a copy and take the smallest `ordered[i + m - 1] - ordered[i]` for `i` from 0 to `n - m`.''',
    ],
),
P(
    slug='maxmod', title='MaxMod', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Find the biggest value of a[i] % a[j] over all pairs of different places: it is the second biggest distinct value, found in one pass without a sort.',
    related=[
        {'slug': 'kth-smallest-element', 'why': 'Another answer that only needs one place of the sorted list.'},
        {'slug': 'array-with-consecutive-elements', 'why': 'Another question answered from the ends of the list, with no sort.'},
        {'slug': 'maximum-difference', 'why': 'Another best pair found in one pass by keeping a running value.'},
    ],
    statement=r'''Write `maxmod(nums)`. Return the **largest** value of `nums[i] % nums[j]` over all pairs of **different places** `i != j`. Every value is at least 1. A list of one value has no pair, and the answer is `0`.

- `1 <= len(nums) <= 10**5` and `1 <= nums[i] <= 10**9`. Values can repeat.
- Trying every pair looks at `n * (n - 1)` pairs: about 10¹⁰ for 100,000 values.
- Two places may hold the same value: `4 % 4` is `0`.

**Examples**

```python
maxmod([3, 5, 9])          # 5      (5 % 9)
maxmod([4, 4, 4])          # 0
maxmod([10, 3, 10, 6])     # 6      (6 % 10)
maxmod([7])                # 0
```''',
    starter=r'''def maxmod(nums):
    """The biggest nums[i] % nums[j] over pairs of different places."""
    ...''',
    tests=r'''assert maxmod([3, 5, 9]) == 5
assert maxmod([4, 4, 4]) == 0
assert maxmod([10, 3, 10, 6]) == 6
assert maxmod([7]) == 0, "one value has no pair"
assert maxmod([1, 2]) == 1, "1 % 2"
assert maxmod([2, 1]) == 1, "the order does not matter"
assert maxmod([9, 9, 5]) == 5, "the second biggest DISTINCT value, not the second from the end"
assert maxmod([5, 9, 9]) == 5
assert maxmod([9, 5, 9]) == 5
assert maxmod([2, 7, 7, 3]) == 3
assert maxmod([1, 1, 1, 1]) == 0
assert maxmod([9, 5, 3]) == 5, "a smaller value later must not lower the answer"
assert maxmod([3, 5, 9, 4]) == 5
assert maxmod([10**9, 10**9 - 1]) == 10**9 - 1
assert maxmod([10**9, 10**9]) == 0
assert maxmod([5] + [10**9] * 4) == 5

def by_trying_every_pair(values):
    best = 0
    for i in range(len(values)):
        for j in range(len(values)):
            if i != j:
                best = max(best, values[i] % values[j])
    return best

seed = 6
for _ in range(400):
    seed = (seed * 75 + 74) % 65537
    size = 1 + seed % 9
    values = []
    for _ in range(size):
        seed = (seed * 75 + 74) % 65537
        values.append(1 + seed % 20)
    assert maxmod(values) == by_trying_every_pair(values), f"{values}"

big = [(i * 31) % 100000 + 1 for i in range(100000)]   # a shuffle of 1 .. 100000
assert maxmod(big) == 99999
assert maxmod([10**9] * 50000 + [7] * 50000) == 7
assert maxmod([7] * 50000 + [10**9] * 50000) == 7''',
    solution=r'''def maxmod(nums):
    top = 0
    second = 0
    for x in nums:
        if x > top:
            second = top
            top = x
        elif second < x < top:
            second = x
    return second''',
    explanation=r'''**The idea.** Let `M` be the **biggest** value and `s` the biggest value **below** `M`. The pair `(s, M)` gives `s % M = s`, because `s` is smaller than `M`. No pair beats it: `x % M` is `x` itself, which is at most `s`, when `x` is below `M`, and it is `0` when `x` is `M`; and `x % y` for a `y` below `M` is **below `y`**, and `y` is at most `s`. So the answer is `s`, the **second biggest distinct value**, and it is `0` when every value is the same (there is no value below `M`).

**The slow way.** Try all `n * (n - 1)` pairs and keep the biggest remainder: about 10¹⁰ for 100,000 values. Sorting the distinct values and reading the one before the last costs `n * log2(n)`, but only the two biggest matter, so one pass can keep them: `top` is the biggest value so far and `second` the biggest value below it. A value above `top` pushes `top` down into `second`, and a value strictly between `second` and `top` replaces `second`.

**Checking it.** The tests compare with trying every pair for 400 random small lists (with many repeated values), check the orders of `[9, 9, 5]` (the second from the end of the sorted list is 9, which is wrong), a smaller value that comes last, and the extremes at `10**9`, and use a shuffle of `1 .. 100000` whose answer is `99999`.

**Complexity.** O(n) time and O(1) memory. Mistakes to avoid: the second from the end of the sorted list when the biggest value repeats, letting a value equal to `top` into `second`, letting `second` go down when a smaller value comes, and forgetting that the values are at least 1 (which is why `0` can stand for "none yet").''',
    hints=[
        r'''Work out every `a[i] % a[j]` for `[3, 5, 9]`. Which pair gives the biggest remainder, and what is special about those two values?''',
        r'''For a value `x` below the biggest value `M`, `x % M` is `x`. And `x % y` is always below `y`. Why can no pair beat "the biggest value below `M`, taken modulo `M`"?''',
        r'''The answer is the second biggest **distinct** value (0 if there is none). Keep `top` and `second` while you look at each value once: a bigger value pushes `top` down into `second`, and a value between them replaces `second`.''',
    ],
),
]
