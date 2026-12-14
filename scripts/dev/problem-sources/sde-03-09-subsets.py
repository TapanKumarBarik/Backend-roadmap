# SDE Program, track 03, lecture 25 (Subsets). The problem map sets three coding problems for this lecture's day (Day 26): Sum of All Subarrays is already on the site, and the other two are
# our own versions. Maximum Difference splits the numbers into a group of b and the rest, as far apart as possible: the answer is the b smallest or the b biggest, and the tests check
# it against every group on small lists (negatives included) and against a heap on a list of 100,000. Optimal Partitioning splits a list of up to 16 numbers into two groups as close as
# possible: every group has to be tried, and the 16-number answers were worked out with a set of reachable sums, a different algorithm from the mask loop of the solution.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-03-09-subsets.py
LECTURE = 'sde-program/03-problem-solving-foundations-2/09-subsets/README.md'

PROBLEMS = [
P(
    slug='maximum-difference', title='Maximum Difference', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Split the numbers into a group of exactly b and a group of the rest, so that the two sums are as far apart as possible: sort, and the group is the b smallest or the b biggest.',
    related=[
        {'slug': 'sum-of-all-subarrays', 'why': 'Another answer found by counting what each number contributes, with no listing.'},
        {'slug': 'minimum-absolute-difference', 'why': 'Another problem about differences, solved by sorting.'},
        {'slug': 'subsets', 'why': 'The slow way to check this one: try every group of b with a mask.'},
    ],
    statement=r'''You are given a list `a` of `n` integers and a number `b`.

Split **all** the numbers into two groups: one with exactly `b` numbers and one with the other `n - b`. The **difference** of a split is the absolute value of the sum of one group minus the sum of the other. Write `maximum_difference(a, b)` that returns the largest difference any split can give.

- `1 <= b <= n <= 10**5`.
- `-10**9 <= a[i] <= 10**9`, so there can be negative numbers.
- If `b == n` the second group is empty and has the sum 0.
- Trying every group of `b` numbers is about `2**n` work. There is a much faster way.

**Examples**

```python
a = [3, 1, 4, 1, 5, 9, 2, 6]
maximum_difference(a, 3)  # 23
maximum_difference([4, 1, 7, 2], 2)  # 8
maximum_difference([5], 1)  # 5
maximum_difference([-3, -1, -4], 1)  # 6
```

For the first example the group `{1, 1, 2}` has the sum 4 and the rest has 27: the difference is 23, and no split of 3 and 5 numbers does better.''',
    starter=r'''def maximum_difference(a, b):
    """Return the largest |sum of one group - sum of the other|."""
    ...''',
    tests=r'''from itertools import combinations
import heapq

assert maximum_difference([3, 1, 4, 1, 5, 9, 2, 6], 3) == 23
assert maximum_difference([4, 1, 7, 2], 2) == 8
assert maximum_difference([5], 1) == 5
assert maximum_difference([-3, -1, -4], 1) == 6
assert maximum_difference([7, 7, 7], 2) == 7
assert maximum_difference([1, 2, 3], 3) == 6, "the other group is empty"
assert maximum_difference([-5, 5], 1) == 10
assert maximum_difference([0, 0, 0], 1) == 0
assert maximum_difference([10 ** 9, -10 ** 9], 1) == 2 * 10 ** 9


def every_group(a, b):
    total = sum(a)
    return max(abs(2 * sum(c) - total) for c in combinations(a, b))


seed = 1
for _ in range(250):
    seed = (seed * 75 + 74) % 65537
    n = 1 + seed % 9
    numbers = []
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        numbers.append(seed % 41 - 20)
    seed = (seed * 75 + 74) % 65537
    b = 1 + seed % n
    assert maximum_difference(numbers, b) == every_group(numbers, b), f"{numbers}, b = {b}"

seed = 7
big = []
for _ in range(100000):
    seed = (seed * 75 + 74) % 65537
    big.append(seed * 3000 - 98000000)
total = sum(big)
for b, expected in [(1, 21338432000), (50000, 4918011546000), (99999, 21338432000), (100000, 21142432000)]:
    assert maximum_difference(big, b) == expected, f"100,000 numbers, b = {b}"
    assert expected == max(abs(2 * sum(heapq.nlargest(b, big)) - total), abs(2 * sum(heapq.nsmallest(b, big)) - total))
a = [3, 1, 4, 1, 5, 9, 2, 6]
maximum_difference(a, 3)
assert a == [3, 1, 4, 1, 5, 9, 2, 6], "the list is left as it was"
assert isinstance(maximum_difference([1, 2], 1), int)''',
    hints=[
        r'''Call the sum of the group of `b` numbers `g` and the total `t`. What is the sum of the other group, and so what is the difference in terms of `g` and `t`?''',
        r'''The difference is `|2 * g - t|`. As the group changes, `g` goes between a smallest value and a largest value. Where on that range is `|2 * g - t|` biggest: in the middle, or at an end?''',
        r'''So the best group is the `b` smallest numbers or the `b` biggest. Sort the list, add up the first `b` and the last `b`, and take the larger of the two differences. Take care with `s[-b:]`: it is the last `b` numbers.''',
    ],
    solution=r'''def maximum_difference(a, b):
    s = sorted(a)
    total = sum(s)
    smallest = sum(s[:b])
    biggest = sum(s[-b:])
    return max(abs(2 * smallest - total), abs(2 * biggest - total))''',
    explanation=r'''**The idea.** If the group of `b` has the sum `g` and all the numbers have the sum `t`, the other group has `t - g` and the difference is `|g - (t - g)| = |2g - t|`. This is a line in `g`, so over all the possible groups it is biggest where `g` is smallest or biggest. The smallest `g` is the sum of the `b` smallest numbers, and the largest is the sum of the `b` biggest. So only two groups matter, whatever the signs of the numbers.

**Why not try every group?** There are `C(n, b)` groups, up to about `2**n` for `n = 10**5`. Sorting costs `O(n log n)`.

**Checking it.** The tests compare the answer with every group of `b` on 250 small lists with negative numbers, and with a heap on a list of 100,000. Writing the slow, obviously right version and testing the clever one against it is how to be sure of a greedy rule.

**Complexity.** O(n log n) time for the sort, O(n) memory for the sorted copy. Taking the two groups from the ends of a sorted list needs no further work.

**Mistakes to avoid.** Taking only the `b` biggest numbers: with negative numbers the smallest group can be the better one (`[-3, -1, -4]` with `b = 1`). Forgetting the 2 in `2 * g - t`. Using `s[-b:]` with `b = 0`, which is the whole list. Sorting the caller's list in place.''',
),
P(
    slug='optimal-partitioning', title='Optimal Partitioning', topic='graphs-and-backtracking', difficulty='intermediate', module=LECTURE,
    description='Split up to 16 numbers into two groups, either of which may be empty, so that the two sums are as close as possible: try every group with a mask, one addition for each.',
    related=[
        {'slug': 'subsets', 'why': 'Listing every subset, with recursion and with masks: the search this problem is.'},
        {'slug': 'partition-equal-subset-sum', 'why': 'The same split, asking only whether the difference can be 0.'},
        {'slug': 'maximum-difference', 'why': 'The opposite question: the groups as far apart as possible, which has a greedy answer.'},
    ],
    statement=r'''You are given a list `a` of `n` non-negative integers. Split **all** of them into two groups (either group may be empty) so that the two sums are as close to each other as possible. Write `smallest_difference(a)` that returns the smallest possible value of `|sum of one group - sum of the other|`.

- `1 <= n <= 16`.
- `0 <= a[i] <= 10**6`.
- There is no rule that always picks the best split. With `n` this small, **try every group**: there are `2**n` of them, at most 65,536. The sum of a group costs one addition if you build it from the group without its lowest number.

**Examples**

```python
smallest_difference([1, 2, 3, 4])  # 0
smallest_difference([100, 1, 1])  # 98
smallest_difference([10])  # 10
smallest_difference([8, 7, 6, 5, 4])  # 0
smallest_difference([3, 1, 4, 1, 5, 9, 2, 6])  # 1
```

`[1, 2, 3, 4]` splits as `{1, 4}` and `{2, 3}`, both 5. The last list has the total 31, which is odd, so the groups cannot be equal, and 15 against 16 is possible.''',
    starter=r'''def smallest_difference(a):
    """Return the smallest difference between the sums of two groups."""
    ...''',
    tests=r'''assert smallest_difference([1, 2, 3, 4]) == 0
assert smallest_difference([100, 1, 1]) == 98
assert smallest_difference([10]) == 10
assert smallest_difference([8, 7, 6, 5, 4]) == 0
assert smallest_difference([3, 1, 4, 1, 5, 9, 2, 6]) == 1
assert smallest_difference([5, 5, 5]) == 5
assert smallest_difference([7, 3, 2, 5, 8]) == 1
assert smallest_difference([0]) == 0
assert smallest_difference([0, 0, 4]) == 4
assert smallest_difference([6, 6]) == 0
assert smallest_difference([1, 1, 1, 1, 1]) == 1


def reference(a):
    total = sum(a)
    reachable = {0}
    for x in a:
        reachable |= {s + x for s in reachable}
    return min(abs(total - 2 * s) for s in reachable)


seed = 3
for _ in range(120):
    seed = (seed * 75 + 74) % 65537
    n = 1 + seed % 10
    numbers = []
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        numbers.append(seed % 60)
    assert smallest_difference(numbers) == reference(numbers), f"{numbers}"
assert smallest_difference([n * n for n in range(1, 17)]) == 0
assert smallest_difference(list(range(1, 17))) == 0
assert smallest_difference([2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53]) == 1
assert smallest_difference([999983, 5, 123456, 654321, 77777, 88888, 1000000, 31415, 27182, 16180, 14142, 17320, 22360, 26457, 28284, 30000]) == 150838
assert smallest_difference([1000000] + [1] * 15) == 999985
assert smallest_difference([0] * 16) == 0
assert smallest_difference([1] * 15) == 1
a = [4, 9, 2]
smallest_difference(a)
assert a == [4, 9, 2], "the list is left as it was"''',
    hints=[
        r'''Work out `[1, 2, 3, 4]` by hand. If one group has the sum `g` and the total is `t`, what is the difference, and which groups have to be tried?''',
        r'''Every group is a mask from 0 to `2**n - 1`: bit `i` says whether `a[i]` is in the group. The difference for a mask is `|t - 2 * sum_of_group|`. Keep the smallest.''',
        r'''Do not add up the group from scratch each time. The sum for `mask` is the sum for `mask` without its lowest 1 bit, plus the number at that bit: `low = mask & -mask`, and the number is `a[low.bit_length() - 1]`. Keep the sums in a list indexed by mask.''',
    ],
    solution=r'''def smallest_difference(a):
    n = len(a)
    total = sum(a)
    sums = [0] * (1 << n)
    best = total
    for mask in range(1, 1 << n):
        low = mask & -mask
        sums[mask] = sums[mask ^ low] + a[low.bit_length() - 1]
        best = min(best, abs(total - 2 * sums[mask]))
    return best''',
    explanation=r'''**The idea.** One group is a subset, and the other is everything else. If a group has the sum `g` and all the numbers add up to `t`, the difference is `|t - 2g|`. So the task is to try every subset, with `n <= 16` there are at most 65,536, and keep the smallest.

**Cheap sums.** A mask is a subset. The sum of a mask is the sum of the mask without its lowest 1 bit plus the number at that bit, `sums[mask ^ low] + a[...]`, so every subset costs one addition, not `n`. Those sums are already worked out because a mask without a bit is a smaller number.

**The empty group.** The empty group is allowed, so the answer is never more than the total: `best` starts at `t` (the split of everything against nothing), which is also the answer for `[10]`.

**Beyond 16.** A search over `2**n` groups does not scale to `n = 40`. The same question, with the sums bounded, is solved by dynamic programming over the sums that can be reached, and meet in the middle halves the exponent; in general the problem is NP-complete. The tests here were worked out with a set of reachable sums, which is that second kind of answer.

**Complexity.** O(2**n) time and memory. Mistakes to avoid: forgetting the absolute value, starting `best` at 0 (which says every list can be split evenly), adding up the group from scratch for every mask, and reading `a[low.bit_length()]` where the item number is one less.''',
),
]
