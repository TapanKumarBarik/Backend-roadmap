# SDE Program, track 05, lecture 48 (Two Pointers). The problem map sets twelve coding problems for this lecture's day (Day 49). Four are on the site already: Subarray with given sum, Container With Most
# Water, 3 Sum Zero (the site's three-sum) and Sort by Color (sort-colors). "Array 3 Pointers" and "Minimize the absolute difference" ask for the same number (the biggest of the three differences of three
# values is the biggest value minus the smallest), so one problem serves both. Seven are built here from the map's one-line descriptions: Count of pairs with the given sum, Pairs with given sum II,
# Pairs with Given Difference, 3Sum (the sum closest to a target), Closest pair from sorted arrays, Array 3 Pointers and Another Count Rectangles. Every answer is checked against a slow version that tries
# everything on small inputs; the big inputs have answers that are worked out another way.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-05-04-two-pointers.py
LECTURE = 'sde-program/05-advanced-dsa-2/04-two-pointers/README.md'

PROBLEMS = [
P(
    slug='count-of-pairs-with-the-given-sum', title='Count of pairs with the given sum', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Count the pairs of a sorted list of different numbers that add up to a target, with a pointer at each end: a sum that is too small gives up the left number, one that is too big the right number.',
    related=[
        {'slug': 'pairs-with-given-sum-ii', 'why': 'The same search for a list that repeats values: the pairs are counted in runs.'},
        {'slug': 'pairs-under-a-limit', 'why': 'The same two ends, counting the pairs whose sum is under a limit.'},
        {'slug': 'three-sum', 'why': 'Fix one number and run this pair search on the rest.'},
    ],
    statement=r'''Write `count_pairs(nums, target)`. `nums` is sorted in **increasing** order and all its numbers are **different**. Return the number of pairs of numbers, at two different places, that add up to `target`.

- `1 <= len(nums) <= 10**5`, each number is between `-10**9` and `10**9`, and `target` is between `-2 * 10**9` and `2 * 10**9`.
- Do not change `nums`.
- Looking at every pair takes up to 5 billion looks. Aim for O(n).

**Examples**

```python
count_pairs([1, 2, 3, 4, 5, 6, 7], 8)   # 3
count_pairs([2, 4, 6, 8], 7)            # 0
count_pairs([1, 3, 5, 7, 9], 12)        # 2
```''',
    starter=r'''def count_pairs(nums, target):
    """The number of pairs that add up to target."""
    ...''',
    tests=r'''assert count_pairs([1, 2, 3, 4, 5, 6, 7], 8) == 3
assert count_pairs([2, 4, 6, 8], 7) == 0
assert count_pairs([1, 3, 5, 7, 9], 12) == 2
assert count_pairs([4], 8) == 0, "a number does not pair with itself"
assert count_pairs([3, 5], 8) == 1
assert count_pairs([3, 5], 9) == 0
assert count_pairs([-5, -3, 0, 3, 5], 0) == 2
assert count_pairs([-10**9, 10**9], 0) == 1
assert count_pairs([-10**9, 0, 10**9], 2 * 10**9) == 0
assert count_pairs([0, 10**9], 10**9) == 1
assert count_pairs([1, 2, 3, 4], 100) == 0


def slow(nums, target):
    return sum(1 for i in range(len(nums)) for j in range(i + 1, len(nums)) if nums[i] + nums[j] == target)


seed = 5
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    values = set()
    while len(values) < seed % 12:
        seed = (seed * 75 + 74) % 65537
        values.add(seed % 40)
    nums = sorted(values)
    for target in range(0, 80, 3):
        assert count_pairs(nums, target) == slow(nums, target), f"{nums}, {target}"

big = list(range(0, 200000, 2))
assert count_pairs(big, 100000) == 25000, "a + b = 100,000 with a < b"
assert count_pairs(big, 1) == 0, "odd target, even numbers"
assert count_pairs(list(range(100000)), 99999) == 50000
assert count_pairs(list(range(100000)), 199997) == 1
assert count_pairs(list(range(100000)), 3) == 2, "0 + 3 and 1 + 2"''',
    solution=r'''def count_pairs(nums, target):
    left, right = 0, len(nums) - 1
    count = 0
    while left < right:
        total = nums[left] + nums[right]
        if total < target:
            left += 1
        elif total > target:
            right -= 1
        else:
            count += 1
            left += 1
            right -= 1
    return count''',
    explanation=r'''**The idea.** The list is sorted, so put one pointer at each end. If the two numbers add up to **too little**, the left number cannot make the target with **any** number that is left: the right number is the biggest of them and is still too small. So the left number is given up and `left` moves on. If they add up to **too much**, the right number is too big for every number that is left, because the left one is the smallest of them, so `right` moves in. If they match, count the pair and move **both** pointers: the numbers are different, so neither can be in another pair.

**Why it finds every pair.** Each move gives up a number that cannot be in a pair with any number that is left; so no pair is lost, and every pair is met when its two numbers are the pointers. Each look moves a pointer, so there are at most `n - 1` looks.

**Checking it.** The tests compare with trying every pair, for 300 random sorted lists of different numbers and many targets, and use lists of 100,000 numbers whose number of pairs is known: the even numbers with the target 100,000 give 25,000 pairs.

**Complexity.** O(n) time and O(1) memory. Mistakes to avoid: moving both pointers after every look (pairs are missed), `left <= right` (a number would pair with itself), starting `right` one place too early, and not counting a hit.''',
    hints=[
        r'''For `[1, 2, 3, 4, 5, 6, 7]` and the target 8 list the pairs by hand. What do you notice about where their numbers stand in the list?''',
        r'''Put one pointer at the smallest number and one at the biggest. If their sum is below the target, what can you say about the smaller number and every other number that is left?''',
        r'''Too little: `left += 1`. Too much: `right -= 1`. A match: count it and move both, because the numbers are different. Stop when the pointers meet.''',
    ],
),
P(
    slug='pairs-with-given-sum-ii', title='Pairs with given sum II', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Count the pairs of a sorted list with repeated values that add up to a target, modulo 10^9 + 7: two pointers from the ends, counting the runs of equal numbers at the pointers.',
    related=[
        {'slug': 'count-of-pairs-with-the-given-sum', 'why': 'The same search for different numbers, where a hit moves both pointers by one.'},
        {'slug': 'pairs-under-a-limit', 'why': 'Another count of pairs from the two ends of a sorted list.'},
        {'slug': 'three-sum', 'why': 'Another two-pointer problem that has to deal with repeated values.'},
    ],
    statement=r'''Write `count_pairs_ii(nums, target)`. `nums` is sorted in **increasing** order and its values can **repeat**. Return the number of pairs of **places** `i < j` whose numbers add up to `target`, **modulo `10**9 + 7`**.

- `1 <= len(nums) <= 10**5`, each number is between `-10**9` and `10**9`, and `target` is between `-2 * 10**9` and `2 * 10**9`.
- Do not change `nums`.
- The count can be about `5 * 10**9`, and looking at every pair is that many looks. Aim for O(n).

**Examples**

```python
count_pairs_ii([1, 1, 2, 2, 3, 3, 4, 4], 5)   # 8
count_pairs_ii([2, 2, 2, 2], 4)               # 6
count_pairs_ii([1, 5, 5, 5, 9], 10)           # 4
```''',
    starter=r'''def count_pairs_ii(nums, target):
    """The number of pairs of places that add up to target, modulo 10**9 + 7."""
    ...''',
    tests=r'''MOD = 10**9 + 7
assert count_pairs_ii([1, 1, 2, 2, 3, 3, 4, 4], 5) == 8
assert count_pairs_ii([2, 2, 2, 2], 4) == 6
assert count_pairs_ii([1, 5, 5, 5, 9], 10) == 4
assert count_pairs_ii([3], 6) == 0
assert count_pairs_ii([3, 3], 6) == 1
assert count_pairs_ii([1, 2, 3], 100) == 0
assert count_pairs_ii([-2, -2, 0, 2, 2], 0) == 4, "-2 with 2, two by two"
assert count_pairs_ii([0, 0, 0], 0) == 3
assert count_pairs_ii([-10**9, -10**9, 10**9, 10**9], 0) == 4


def slow(nums, target):
    return sum(1 for i in range(len(nums)) for j in range(i + 1, len(nums)) if nums[i] + nums[j] == target) % MOD


seed = 7
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    nums = []
    for _ in range(seed % 14):
        seed = (seed * 75 + 74) % 65537
        nums.append(seed % 8 - 2)
    nums.sort()
    if not nums:
        nums = [0]
    for target in range(-6, 14):
        assert count_pairs_ii(nums, target) == slow(nums, target), f"{nums}, {target}"

assert count_pairs_ii([1] * 50000 + [2] * 50000, 3) == 50000 * 50000 % MOD, "every 1 with every 2"
assert count_pairs_ii([7] * 100000, 14) == 100000 * 99999 // 2 % MOD, "every two of the sevens"
assert count_pairs_ii([7] * 100000, 15) == 0
assert count_pairs_ii([0] * 40000 + [5] * 30000 + [9] * 30000, 14) == 30000 * 30000 % MOD
assert count_pairs_ii(list(range(100000)), 99999) == 50000''',
    solution=r'''def count_pairs_ii(nums, target):
    left, right = 0, len(nums) - 1
    count = 0
    while left < right:
        total = nums[left] + nums[right]
        if total < target:
            left += 1
        elif total > target:
            right -= 1
        elif nums[left] == nums[right]:
            m = right - left + 1
            count += m * (m - 1) // 2
            break
        else:
            a, b = nums[left], nums[right]
            run_a = run_b = 0
            while nums[left] == a:
                left += 1
                run_a += 1
            while nums[right] == b:
                right -= 1
                run_b += 1
            count += run_a * run_b
    return count % (10**9 + 7)''',
    explanation=r'''**The idea.** The same two pointers as for different numbers, but when the sum is right there may be a **run** of equal numbers at each pointer, and a pair is made of one number of each run, so counting pairs one at a time could take billions of looks.

**On different values.** If `nums[left]` and `nums[right]` are different and add up to the target, every number of the left run (all equal to `nums[left]`) pairs with every number of the right run: `run_a * run_b` pairs. Count them and jump both pointers past their runs.

**On the same value.** If `nums[left] == nums[right]`, every number between the pointers has that value, so every two of the `m = right - left + 1` numbers make a pair: `m * (m - 1) // 2`, and the search is over.

**The rest is as before:** a sum that is too small moves `left` on, and one that is too big moves `right` in. Each number is passed once.

**The modulus.** The count is taken modulo `10**9 + 7` at the end; Python integers do not overflow, so it can be done once.

**Checking it.** The tests compare with trying every pair, for 300 random lists with many repeated values and negative numbers and every target from -6 to 13, and use lists of 100,000 numbers whose counts are known: 50,000 ones and 50,000 twos with the target 3 give `50000 * 50000` pairs.

**Complexity.** O(n) time and O(1) memory. Mistakes to avoid: counting one pair at a time, using `run_a + run_b`, `m * m // 2` for `m * (m - 1) // 2`, forgetting to jump past the runs, and forgetting the modulus.''',
    hints=[
        r'''In `[1, 1, 2, 2, 3, 3, 4, 4]` how many pairs add up to 5? How many numbers of each kind take part?''',
        r'''Use the two pointers of the last problem. When the sum is right, how many numbers equal to `nums[left]` are there, and how many equal to `nums[right]`? How many pairs do they make? What if the two values are the same?''',
        r'''On a hit with different values, count the length of the run at `left` times the length of the run at `right`, and move both pointers past their runs. On a hit with the same value, count `m * (m - 1) // 2` for the `m` numbers between them and stop.''',
    ],
),
P(
    slug='pairs-with-given-difference', title='Pairs with Given Difference', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Count the different pairs of values of an unsorted list whose difference is k: sort the different values and walk two pointers forward, a gap that is too small moving the far pointer and one that is too big the near one.',
    related=[
        {'slug': 'diffk-ii', 'why': 'Another problem about two numbers that differ by k.'},
        {'slug': 'count-of-pairs-with-the-given-sum', 'why': 'The pair search with a pointer at each end, for a sum instead of a difference.'},
        {'slug': 'subarray-with-given-sum', 'why': 'Another two-pointer problem where both pointers only move forward.'},
    ],
    statement=r'''Write `count_pairs_difference(nums, k)`. `nums` is **not** sorted and can repeat values. Return the number of **different** pairs of **values** `(a, b)` that occur in `nums` with `|a - b| == k`. A pair counts once, whichever places its two values come from and however many times they occur. For `k = 0` a pair is a value that occurs **at least twice**.

- `1 <= len(nums) <= 10**5`, each number is between `-10**9` and `10**9`, and `0 <= k <= 2 * 10**9`.
- Do not change `nums`.
- Looking at every pair takes up to 5 billion looks. Aim for O(n log n).

**Examples**

```python
count_pairs_difference([1, 5, 3, 4, 2], 3)         # 2
count_pairs_difference([1, 1, 1, 1], 0)            # 1
count_pairs_difference([3, 1, 4, 1, 5, 9, 2, 6], 2)  # 4
```''',
    starter=r'''def count_pairs_difference(nums, k):
    """The number of different value pairs with difference k."""
    ...''',
    tests=r'''assert count_pairs_difference([1, 5, 3, 4, 2], 3) == 2, "1 and 4, 2 and 5"
assert count_pairs_difference([1, 1, 1, 1], 0) == 1, "the pair (1, 1)"
assert count_pairs_difference([3, 1, 4, 1, 5, 9, 2, 6], 2) == 4
assert count_pairs_difference([1, 2], 5) == 0
assert count_pairs_difference([7], 0) == 0, "one 7 is not a pair"
assert count_pairs_difference([7, 7], 0) == 1
assert count_pairs_difference([1, 1, 2, 2], 1) == 1, "the pair (1, 2) counts once"
assert count_pairs_difference([5, 1], 4) == 1, "the order does not matter"
assert count_pairs_difference([-3, 0, 3], 3) == 2
assert count_pairs_difference([-10**9, 10**9], 2 * 10**9) == 1
assert count_pairs_difference([1, 2, 3, 3, 3], 0) == 1


def slow(nums, k):
    return len({(min(a, b), max(a, b)) for i, a in enumerate(nums) for b in nums[i + 1:] if abs(a - b) == k})


seed = 9
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    nums = []
    for _ in range(seed % 14):
        seed = (seed * 75 + 74) % 65537
        nums.append(seed % 12)
    if not nums:
        nums = [0]
    for k in range(0, 14):
        assert count_pairs_difference(nums, k) == slow(nums, k), f"{nums}, {k}"

big = list(range(50000))[::-1] * 2
assert count_pairs_difference(big, 7) == 49993, "a pair (a, a + 7) for a from 0 to 49,992"
assert count_pairs_difference(big, 0) == 50000, "every value occurs twice"
assert count_pairs_difference(big, 50000) == 0
assert count_pairs_difference(list(range(100000)), 99999) == 1''',
    solution=r'''def count_pairs_difference(nums, k):
    if k == 0:
        seen = {}
        for x in nums:
            seen[x] = seen.get(x, 0) + 1
        return sum(1 for c in seen.values() if c >= 2)
    values = sorted(set(nums))
    i, j = 0, 1
    count = 0
    while j < len(values):
        gap = values[j] - values[i]
        if gap < k:
            j += 1
        elif gap > k:
            i += 1
            if i == j:
                j += 1
        else:
            count += 1
            i += 1
            j += 1
    return count''',
    explanation=r'''**The idea.** Sort the list and keep each value **once**, so that a different pair of values is simply a pair of places. Now both pointers walk **forward**: `i` is the smaller value and `j` the bigger one. If `values[j] - values[i]` is **too small**, `i` needs a bigger partner: `j` moves on. If it is **too big**, this `values[i]` has no partner among the values that are left (every later one is even bigger): `i` moves on, and `j` is kept ahead of it. If it is exact, count the pair and move both. Neither pointer ever goes back: at most `2 * m` looks for `m` different values.

**Why `k = 0` is separate.** A value is not a pair with itself, so for `k = 0` the pairs are the values that occur at least twice, which a count of each value gives. (The walk above would pair a value with itself when `i == j`.)

**Checking it.** The tests compare with trying every pair of places and keeping the value pairs in a set, for 300 random lists with repeated values and every `k` from 0 to 13, and use a list of 100,000 numbers where each of 0 to 49,999 occurs twice, whose counts are known.

**Complexity.** O(n log n) for the sort and O(n) for the walk, O(n) memory. Mistakes to avoid: counting a pair once for every copy of its values (the values must be made different first), treating `k = 0` like the others, moving the wrong pointer on a gap that is too big, and letting `i` reach `j`.''',
    hints=[
        r'''For `[1, 5, 3, 4, 2]` and `k = 3` find the pairs by hand. What would help you find the partner of a value quickly if the list were sorted?''',
        r'''Sort and remove the repeated values. Then keep two pointers that move forward: if the gap between them is too small, which one has to move? If it is too big?''',
        r'''Gap too small: `j += 1`. Gap too big: `i += 1` (and keep `j` ahead of `i`). Exact: count and move both. Handle `k == 0` separately: the values that occur at least twice.''',
    ],
),
P(
    slug='three-sum-closest', title='3Sum Closest', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Find the sum of three numbers of a list that is closest to a target: sort, fix one number and run two pointers on the rest, keeping the closest sum.',
    related=[
        {'slug': 'three-sum', 'why': 'The version that lists every triple that adds up to zero: the same loop.'},
        {'slug': 'count-of-pairs-with-the-given-sum', 'why': 'The pair search that runs inside this loop.'},
        {'slug': 'closest-pair-from-sorted-arrays', 'why': 'The same walk, for one number from each of two lists.'},
    ],
    statement=r'''Write `three_sum_closest(nums, target)`. Choose three numbers of `nums` from three **different places**, and return their **sum** that is **closest** to `target`. If two sums are equally close, return the **smaller** one.

- `3 <= len(nums) <= 3000` and each number is between `-10**6` and `10**6`.
- Do not change `nums`.
- Trying every three places takes billions of looks for 3,000 numbers. Aim for O(n²).

**Examples**

```python
three_sum_closest([-1, 2, 1, -4], 1)       # 2
three_sum_closest([0, 0, 0], 1)            # 0
three_sum_closest([1, 2, 4, 8, 16, 32], 82)  # 56
```''',
    starter=r'''def three_sum_closest(nums, target):
    """The sum of three numbers that is closest to target."""
    ...''',
    tests=r'''assert three_sum_closest([-1, 2, 1, -4], 1) == 2
assert three_sum_closest([0, 0, 0], 1) == 0
assert three_sum_closest([1, 2, 4, 8, 16, 32], 82) == 56
assert three_sum_closest([1, 1, 1, 0], -100) == 2, "the smallest sum"
assert three_sum_closest([1, 1, 1, 0], 100) == 3, "the biggest sum"
assert three_sum_closest([1, 2, 3], 6) == 6
assert three_sum_closest([1, 2, 3], 0) == 6
assert three_sum_closest([-5, -4, -3], 0) == -12
assert three_sum_closest([10, 20, 30, 40], 70) == 70, "an exact sum"
assert three_sum_closest([10, 20, 30, 40], 75) == 70, "75 is 5 from 70 and 5 from 80: the smaller"
assert three_sum_closest([10, 20, 30, 40], 85) == 80, "85 is 5 from 80 and 5 from 90: the smaller"


def slow(nums, target):
    n = len(nums)
    sums = [nums[i] + nums[j] + nums[k] for i in range(n) for j in range(i + 1, n) for k in range(j + 1, n)]
    return min(sums, key=lambda s: (abs(s - target), s))


seed = 7
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    nums = []
    for _ in range(3 + seed % 8):
        seed = (seed * 75 + 74) % 65537
        nums.append(seed % 21 - 10)
    for target in range(-30, 31, 5):
        assert three_sum_closest(nums, target) == slow(nums, target), f"{nums}, {target}"

tens = [10 * k for k in range(1, 601)]
assert three_sum_closest(tens, 12345) == 12340, "sums are multiples of 10: 12,340 and 12,350 tie, the smaller wins"
assert three_sum_closest(tens, 12346) == 12350
assert three_sum_closest(tens, 6) == 60, "the smallest sum is 10 + 20 + 30"
assert three_sum_closest(tens, 10**9) == 5980 + 5990 + 6000, "the biggest sum"''',
    solution=r'''def three_sum_closest(nums, target):
    nums = sorted(nums)
    best = nums[0] + nums[1] + nums[2]
    for i in range(len(nums) - 2):
        left, right = i + 1, len(nums) - 1
        while left < right:
            total = nums[i] + nums[left] + nums[right]
            gap, best_gap = abs(total - target), abs(best - target)
            if gap < best_gap or (gap == best_gap and total < best):
                best = total
            if total < target:
                left += 1
            elif total > target:
                right -= 1
            else:
                return total
    return best''',
    explanation=r'''**The idea.** The loop of 3 Sum, with a different question. Sort. Fix the first number `nums[i]` and put two pointers on the numbers after it, `left` at the smallest and `right` at the biggest. At every look compare the sum of the three with the best sum so far, by its **distance to the target** (the smaller sum on a tie), and then move the pointer that brings the sum nearer the target: a sum **below** the target needs a bigger number, so `left` moves on; a sum **above** it needs a smaller one, so `right` moves in. An exact hit cannot be beaten, so the search ends.

**Why the pointers may move.** For a fixed `nums[i]` and a sum below the target, the number at `left` cannot do better with any number that is left at `right` or below (the sum would be even smaller, and even further below the target). So it is given up. The same holds for `right` when the sum is above.

**The tie rule.** When two sums are equally close the problem asks for the smaller, so the best is replaced on `gap == best_gap` and `total < best`. A tie is only possible between a sum below and a sum above the target, and both are looked at, one on each side of it.

**Checking it.** The tests compare with trying every triple, for 300 random lists with repeats and negative numbers and many targets, and use 600 multiples of 10, where every sum is a multiple of 10, so 12,345 is 5 from 12,340 and from 12,350: the tie.

**Complexity.** O(n²) time after an O(n log n) sort, O(1) extra memory. Mistakes to avoid: starting the best at 0, `range(len(nums) - 3)` (the last triple is missed), the larger sum on a tie, and moving the wrong pointer.''',
    hints=[
        r'''For `[-1, 2, 1, -4]` and the target 1, list the four sums of three numbers. Which is closest?''',
        r'''Sort, fix one number, and put two pointers on the rest, as in 3 Sum. At each look keep the closest sum so far. Which pointer should move when the sum is below the target?''',
        r'''Below the target: `left += 1`; above: `right -= 1`; equal: return it. Replace the best when the new sum is closer, or equally close and smaller.''',
    ],
),
P(
    slug='closest-pair-from-sorted-arrays', title='Closest pair from sorted arrays', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Choose one number from each of two sorted lists so that their sum is closest to a target, with one pointer at the small end of the first list and one at the big end of the second.',
    related=[
        {'slug': 'count-of-pairs-with-the-given-sum', 'why': 'The same walk with both pointers in one list, for an exact sum.'},
        {'slug': 'three-sum-closest', 'why': 'The sum of three numbers closest to a target, with the same pointer moves.'},
        {'slug': 'array-3-pointers', 'why': 'The same idea with one pointer in each of three sorted lists.'},
    ],
    statement=r'''Two sorted lists `a` and `b` (in **increasing** order, with repeated values allowed) and a number `c` are given. Write `closest_pair(a, b, c)`, which chooses **one number from `a` and one from `b`** so that their sum `x + y` is as **close** to `c` as possible, and returns `[x, y]`. If several choices are equally close, return the one with the **smallest `x`**, and among those the smallest `y`.

- `1 <= len(a), len(b) <= 10**5` and each number, and `c`, is between `-10**9` and `10**9`.
- Do not change `a` or `b`.
- Trying every pair takes up to 10 billion looks. Aim for O(n + m).

**Examples**

```python
closest_pair([1, 4, 5, 8, 10], [2, 3, 6, 9, 12], 15)
# [4, 12]
closest_pair([1, 2, 3], [4, 5, 6], 7)
# [1, 6]
```''',
    starter=r'''def closest_pair(a, b, c):
    """[x, y] with x from a and y from b, x + y closest to c."""
    ...''',
    tests=r'''assert closest_pair([1, 4, 5, 8, 10], [2, 3, 6, 9, 12], 15) == [4, 12], "four sums are 1 away: the smallest x"
assert closest_pair([1, 2, 3], [4, 5, 6], 7) == [1, 6]
assert closest_pair([1, 3, 5], [2, 4, 6], 100) == [5, 6]
assert closest_pair([1, 3, 5], [2, 4, 6], -100) == [1, 2]
assert closest_pair([5], [5], 10) == [5, 5]
assert closest_pair([5], [5], 0) == [5, 5]
assert closest_pair([1, 2, 3], [1, 2, 3], 4) == [1, 3], "x = 1, 2, 3 all reach 4: the smallest"
assert closest_pair([1, 1, 2], [3, 3, 4], 5) == [1, 4]
assert closest_pair([-5, 0, 5], [-5, 0, 5], 0) == [-5, 5]
assert closest_pair([10**9], [10**9], -10**9) == [10**9, 10**9]


def slow(a, b, c):
    best = min((abs(x + y - c), x, y) for x in a for y in b)
    return [best[1], best[2]]


seed = 3
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    lists = []
    for _ in range(2):
        values = []
        for _ in range(1 + seed % 8):
            seed = (seed * 75 + 74) % 65537
            values.append(seed % 30)
        lists.append(sorted(values))
    for c in range(0, 64, 3):
        assert closest_pair(lists[0], lists[1], c) == slow(lists[0], lists[1], c), f"{lists}, {c}"

big_a = list(range(0, 300000, 3))
big_b = list(range(1, 300000, 3))
assert closest_pair(big_a, big_b, 400001) == [100002, 299998], "sums are 3m + 1: 400,000 is 1 away, smallest x with y at most 299,998"
assert closest_pair(big_a, big_b, 0) == [0, 1]
assert closest_pair(big_a, big_b, 10**9) == [299997, 299998]''',
    solution=r'''def closest_pair(a, b, c):
    i, j = 0, len(b) - 1
    best = None
    while i < len(a) and j >= 0:
        total = a[i] + b[j]
        key = (abs(total - c), a[i], b[j])
        if best is None or key < best:
            best = key
        if total < c:
            i += 1
        elif total > c:
            j -= 1
        else:
            break
    return [best[1], best[2]]''',
    explanation=r'''**The idea.** The pair search of the problem with one list, with the two pointers on two **different** lists: `i` at the smallest number of `a` and `j` at the biggest number of `b`. If `a[i] + b[j]` is **below** the target, no number of `b` that is left can bring this `a[i]` closer (`b[j]` is the biggest of them), so this `a[i]` is done: `i` moves on. If it is **above** the target, this `b[j]` is too big for every number of `a` that is left (`a[i]` is the smallest of them): `j` moves in. If it is exact, nothing is closer: stop.

**What is kept.** At every look the pair is compared by the key `(distance, x, y)`, which is exactly the order the problem asks for: the closest sum, then the smallest `x`, then the smallest `y`. The two pointers meet the target from both sides, so for an `x` both the number of `b` just below the target and the one just above it are looked at, and ties between them are not missed.

**Checking it.** The tests compare with trying every pair, for 300 random pairs of lists with repeated values and many targets, and use two lists of 100,000 numbers whose answer is worked out: all the sums are `3m + 1`, so the sum 400,000 is 1 from 400,001, and the smallest `x` that reaches it is 100,002.

**Complexity.** O(n + m) time and O(1) memory. Mistakes to avoid: starting both pointers at the small end, forgetting the tie rule (the key must end with `x` and `y`), stopping when one list is used up too early, and moving the wrong pointer.''',
    hints=[
        r'''For `a = [1, 4, 5, 8, 10]`, `b = [2, 3, 6, 9, 12]` and the target 15 list a few good pairs by hand. Which pairs tie?''',
        r'''Put one pointer at the smallest number of `a` and one at the biggest of `b`. If the sum is below the target, which number can never be part of a closer pair?''',
        r'''Below the target: `i += 1`; above: `j -= 1`; equal: stop. At every look keep the pair with the smallest key `(abs(sum - c), x, y)`.''',
    ],
),
P(
    slug='array-3-pointers', title='Array 3 Pointers', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Choose one number from each of three sorted lists so that the biggest of the three differences between them is as small as possible: advance the pointer of the smallest number.',
    related=[
        {'slug': 'closest-pair-from-sorted-arrays', 'why': 'The same walk with one pointer in each of two lists.'},
        {'slug': 'maximum-absolute-difference', 'why': 'Another problem about the biggest difference between numbers of a list.'},
        {'slug': 'pairs-with-given-difference', 'why': 'Another pointer walk where the pointers only move forward.'},
    ],
    statement=r'''Three sorted lists `a`, `b` and `c` (in **increasing** order, with repeated values allowed) are given. Choose one number from each, `x`, `y` and `z`, so that the **biggest** of the three differences `|x - y|`, `|y - z|` and `|z - x|` is as small as possible, and return that smallest value. (It is the biggest of the three numbers minus the smallest.)

- `1 <= len(a), len(b), len(c) <= 10**5` and each number is between `-10**9` and `10**9`.
- Do not change the lists.
- Trying every triple takes up to 10**15 looks. Aim for O(n + m + k).

**Examples**

```python
array_3_pointers([1, 4, 10], [2, 15, 20], [10, 12])
# 5
array_3_pointers([5], [5], [5])
# 0
```''',
    starter=r'''def array_3_pointers(a, b, c):
    """The smallest possible biggest difference of one number from each list."""
    ...''',
    tests=r'''assert array_3_pointers([1, 4, 10], [2, 15, 20], [10, 12]) == 5
assert array_3_pointers([20, 24, 100], [2, 19, 22, 79, 800], [10, 12, 23, 24, 119]) == 2
assert array_3_pointers([5], [5], [5]) == 0
assert array_3_pointers([1], [4], [10]) == 9
assert array_3_pointers([1, 2, 3], [1, 2, 3], [1, 2, 3]) == 0
assert array_3_pointers([-5, 0], [-4, 7], [-6, 9]) == 2, "-5, -4, -6"
assert array_3_pointers([10**9], [-10**9], [0]) == 2 * 10**9


def slow(a, b, c):
    return min(max(x, y, z) - min(x, y, z) for x in a for y in b for z in c)


seed = 5
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    lists = []
    for _ in range(3):
        values = []
        for _ in range(1 + seed % 6):
            seed = (seed * 75 + 74) % 65537
            values.append(seed % 50)
        lists.append(sorted(values))
    assert array_3_pointers(*lists) == slow(*lists), f"{lists}"

big = [list(range(k, 300000, 3)) for k in range(3)]
assert array_3_pointers(*big) == 2, "consecutive numbers: spread 2"
assert array_3_pointers(list(range(100000)), [10**9], [10**9 + 7]) == 10**9 + 7 - 99999
assert array_3_pointers([0] * 100000, [0] * 100000, [0] * 100000) == 0
assert array_3_pointers(list(range(0, 100000, 2)), list(range(1, 100000, 2)), [50000]) == 1''',
    solution=r'''def array_3_pointers(a, b, c):
    lists = [a, b, c]
    at = [0, 0, 0]
    best = None
    while all(at[k] < len(lists[k]) for k in range(3)):
        items = [lists[k][at[k]] for k in range(3)]
        spread = max(items) - min(items)
        if best is None or spread < best:
            best = spread
        at[items.index(min(items))] += 1
    return best''',
    explanation=r'''**The idea.** The biggest of the three differences is `max(x, y, z) - min(x, y, z)`, the **spread** of the three numbers. Put one pointer in each list, at the start. To make the spread **smaller** the **minimum** has to go up: the maximum cannot come down, since pointers only move on and the lists are sorted. So move the pointer whose number is the smallest, to the next number of its list. The number it leaves is the smallest of the three, and with the other two lists' current numbers (the best partners it can have, since later numbers are bigger and earlier ones are used) it cannot give a smaller spread than the best seen.

**When to stop.** When a pointer runs off the end of its list, that list has nothing bigger to offer, and every further move could only raise the minimum above numbers that no longer exist; the search is over.

**Two problems in one.** The problem map also lists "Minimize the absolute difference" (choose one number from each of three sorted lists to minimise `|max - min|`), which is the same number, so this one problem serves both.

**Checking it.** The tests compare with trying every triple, for 300 random triples of lists with repeats, and use big lists whose answer is known: the lists `0, 3, 6, ...`, `1, 4, 7, ...` and `2, 5, 8, ...` have spread 2, and `0 .. 99,999` with `10**9` and `10**9 + 7` has the spread `10**9 + 7 - 99,999`.

**Complexity.** Every look moves one pointer: O(n + m + k) time and O(1) memory. Mistakes to avoid: advancing the pointer of the biggest number (the spread only grows), updating the best only once, and stopping when only the first list runs out (any list can).''',
    hints=[
        r'''For `[1, 4, 10]`, `[2, 15, 20]` and `[10, 12]` find the best triple by hand. Why is the biggest of the three differences the same as the biggest number minus the smallest?''',
        r'''Put a pointer at the start of each list. To make the spread smaller, which of the three numbers has to change, and in which direction?''',
        r'''Advance the pointer of the smallest number, and keep the smallest spread seen. Stop when any pointer runs off the end of its list.''',
    ],
),
P(
    slug='another-count-rectangles', title='Another Count Rectangles', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Count the ordered pairs of sides of a sorted list whose product is less than a limit, modulo 10^9 + 7: as the first side grows, the end of the prefix of sides that fit only moves down.',
    related=[
        {'slug': 'count-of-pairs-with-the-given-sum', 'why': 'Another count of pairs of a sorted list, with a pointer at each end.'},
        {'slug': 'pairs-under-a-limit', 'why': 'The pairs whose sum is under a limit: the same two pointers.'},
        {'slug': 'find-if-two-rectangles-overlap', 'why': 'Another problem about rectangles.'},
    ],
    statement=r'''`sides` is a list of positive whole numbers sorted in **increasing** order (a number can repeat). A rectangle takes a **length** at place `i` and a **width** at place `j`; the two places may be the same (a square), and the pair `(i, j)` is not the pair `(j, i)`. Write `count_rectangles(sides, limit)`, which returns the number of pairs of places `(i, j)` whose **area** `sides[i] * sides[j]` is **less than `limit`**, **modulo `10**9 + 7`**.

- `1 <= len(sides) <= 10**5`, each side is between `1` and `10**9`, and `1 <= limit <= 10**18`.
- Do not change `sides`.
- Looking at every pair takes up to 10 billion looks. Aim for O(n).

**Examples**

```python
count_rectangles([1, 2, 3, 4, 5], 12)   # 17
count_rectangles([1, 1, 1], 1)          # 0
count_rectangles([2, 3], 100)           # 4
```''',
    starter=r'''def count_rectangles(sides, limit):
    """The number of ordered pairs with area under limit, modulo 10**9 + 7."""
    ...''',
    tests=r'''MOD = 10**9 + 7
assert count_rectangles([1, 2, 3, 4, 5], 12) == 17
assert count_rectangles([1, 1, 1], 1) == 0, "an area of 1 is not less than 1"
assert count_rectangles([2, 3], 100) == 4, "every ordered pair, squares included"
assert count_rectangles([1, 1, 1], 2) == 9
assert count_rectangles([5], 25) == 0
assert count_rectangles([5], 26) == 1, "the square 5 by 5"
assert count_rectangles([1, 2], 3) == 3, "(1, 1), (1, 2) and (2, 1)"
assert count_rectangles([10**9, 10**9], 10**18) == 0
assert count_rectangles([10**9, 10**9], 10**18 + 1) == 4


def slow(sides, limit):
    return sum(1 for a in sides for b in sides if a * b < limit) % MOD


seed = 3
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    sides = []
    for _ in range(seed % 12):
        seed = (seed * 75 + 74) % 65537
        sides.append(1 + seed % 10)
    sides.sort()
    if not sides:
        sides = [1]
    for limit in range(1, 60, 4):
        assert count_rectangles(sides, limit) == slow(sides, limit), f"{sides}, {limit}"

n = 100000
oracle = sum(min(n, (10**9 - 1) // i) for i in range(1, n + 1)) % MOD
assert count_rectangles(list(range(1, n + 1)), 10**9) == oracle, "1 .. 100,000, limit 10**9, counted by division"
assert count_rectangles([1] * n, 2) == n * n % MOD, "every pair of ones"
assert count_rectangles([1] * n, 1) == 0
assert count_rectangles([2] * n, 4) == 0
assert count_rectangles([2] * n, 5) == n * n % MOD''',
    solution=r'''def count_rectangles(sides, limit):
    j = len(sides) - 1
    count = 0
    for i in range(len(sides)):
        while j >= 0 and sides[i] * sides[j] >= limit:
            j -= 1
        count += j + 1
    return count % (10**9 + 7)''',
    explanation=r'''**The idea.** The list is sorted, so for a length `sides[i]` the widths that fit (`sides[i] * sides[j] < limit`) are a **prefix** of the list: the places `0 .. j` for some `j`. The longer the length, the shorter that prefix, so as `i` goes up the end of the prefix, `j`, only moves **down**. Start `j` at the last place; for each `i` move `j` down while the product is too big; all the places `0 .. j` fit, which is `j + 1` rectangles for this length.

**Why it counts every pair.** The pair `(i, j)` is counted for the length `i` exactly when `j` is at most the end of the prefix for `i`. The pointer `j` is never moved past a place that fits a later (longer) length, because a longer length fits fewer widths, so the end of the prefix for the next length is at or below the end for this one.

**The modulus.** The count can be 10 billion; it is taken modulo `10**9 + 7` at the end.

**Checking it.** The tests compare with trying every ordered pair, for 300 random lists with repeats and many limits, and for the sides 1 to 100,000 with the limit `10**9` they compare with a count by division: for each length `i` there are `min(n, (limit - 1) // i)` widths that fit.

**Complexity.** `i` goes up and `j` goes down, never back: at most `2 * n` looks, O(1) extra memory. Mistakes to avoid: `>` in place of `>=` (an area equal to the limit is not allowed), counting `j` and not `j + 1` places, forgetting that `(i, j)` and `(j, i)` are different, and forgetting the modulus.''',
    hints=[
        r'''For `[1, 2, 3, 4, 5]` and the limit 12 count the widths that fit each length: length 1, 2, 3, 4 and 5. What do you notice as the length grows?''',
        r'''For a length, the widths that fit are the first few places of the sorted list. When the length grows, can that group of places grow?''',
        r'''Start `j` at the last place. For each `i`, move `j` down while `sides[i] * sides[j] >= limit`, and add `j + 1`. Take the modulus at the end.''',
    ],
),
]
