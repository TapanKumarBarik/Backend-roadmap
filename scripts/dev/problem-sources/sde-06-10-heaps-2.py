# SDE Program, track 06, lecture 69 (Heaps 2). The problem map sets seven coding problems for this lecture's day (Day 72); the lecture teaches four of them in full: Running Median (the middle of a stream, with two
# heaps), K Places Apart (a nearly sorted list, with a heap of the next b + 1 numbers), Merge K Sorted Lists (a heap of fronts; already on the site) and N max pair combinations (the n largest sums of pairs, with
# a heap of candidate pairs), so three are new here. The map gives a one-line description and not a statement, so ours are our own. Every answer is checked against a slow version on small inputs, and the big
# tests (100,000 numbers) are checked against a different method: Running Median by keeping a sorted list with bisect.insort, and N max pair combinations by heapq.merge over the rows of the table of sums.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-06-10-heaps-2.py
LECTURE = 'sde-program/06-advanced-dsa-3/10-heaps-2/README.md'

PROBLEMS = [
P(
    slug='running-median', title='Running Median', topic='stacks-heaps-and-intervals', difficulty='intermediate', module=LECTURE,
    description='Report the median of a stream of numbers after every number, by keeping the smaller half in a max-heap and the larger half in a min-heap.',
    related=[
        {'slug': 'kth-largest-element', 'why': 'A heap that keeps only the part of the numbers that the answer depends on.'},
        {'slug': 'k-places-apart', 'why': 'Another problem where a heap holds only the few numbers that could come next.'},
        {'slug': 'merge-k-sorted-lists', 'why': 'A heap of candidates from which the smallest is taken again and again.'},
        {'slug': 'matrix-median', 'why': 'The median of a whole table at once, found by binary search on the value instead of by heaps.'},
    ],
    statement=r'''Numbers arrive one at a time. After **each** number, report the **median** of all the numbers that have arrived so far: the middle number when they are sorted. When the count is even there are two middle numbers, and the answer is the **smaller** of them.

Write `running_median(stream)`, which returns a list with the median after each number: the first item is the median of the first number, the second item the median of the first two, and so on.

- `1 <= len(stream) <= 100,000`, and each number is a whole number between `-1,000,000,000` and `1,000,000,000`. Numbers can repeat.
- Do not change `stream`.
- Sorting everything again after every number takes about `n * n * log n` steps, and even keeping a sorted list shifts about `n * n / 4` numbers, which is far too slow.

**Examples**

```python
running_median([2, 7, 4, 1, 8])   # [2, 2, 4, 2, 4]
running_median([5, 15, 1, 3])     # [5, 5, 5, 3]
running_median([9])               # [9]
```

For the first: `2` gives 2; `2 7` has the middle numbers 2 and 7, and the smaller is 2; `2 4 7` gives 4; `1 2 4 7` has the middle numbers 2 and 4, so 2; `1 2 4 7 8` gives 4.''',
    starter=r'''def running_median(stream):
    """Return the median (the smaller middle one for an even count) after each number."""
    ...''',
    tests=r'''assert running_median([2, 7, 4, 1, 8]) == [2, 2, 4, 2, 4]
assert running_median([5, 15, 1, 3]) == [5, 5, 5, 3]
assert running_median([9]) == [9]
assert running_median([9, 1, 7]) == [9, 1, 7]
assert running_median([1, 2, 3, 4, 5, 6, 7]) == [1, 1, 2, 2, 3, 3, 4]
assert running_median([7, 6, 5, 4, 3, 2, 1]) == [7, 6, 6, 5, 5, 4, 4]
assert running_median([4, 4, 4, 4]) == [4, 4, 4, 4]
assert running_median([-5, 5, -10, 10]) == [-5, -5, -5, -5]
assert running_median([1000000000, -1000000000]) == [1000000000, -1000000000]
assert running_median([3, 3, 1, 1, 2, 2]) == [3, 3, 3, 1, 2, 2]

state = [4242]


def rnd(m):
    state[0] = (state[0] * 7919 + 13) % 1000003
    return state[0] % m


def slow(stream):
    out = []
    for k in range(len(stream)):
        out.append(sorted(stream[:k + 1])[k // 2])
    return out


for _ in range(400):
    n = 1 + rnd(14)
    stream = [rnd(20) - 10 for _ in range(n)]
    assert running_median(list(stream)) == slow(stream), stream

state = [777]
big = [rnd(1000000) * 1000 + rnd(1000) for _ in range(100000)]
got = running_median(big)
assert len(got) == 100000
assert got[0] == 153058679
assert got[49999] == 504483908
assert got[-1] == 502098147
assert sum(got) % 1000000007 == 740028254
small = [5, 3, 9, 1]
running_median(small)
assert small == [5, 3, 9, 1], 'the stream must not be changed'
''',
    solution=r'''import heapq
def running_median(stream):
    low = []
    high = []
    out = []
    for v in stream:
        heapq.heappush(low, -v)
        heapq.heappush(high, -heapq.heappop(low))
        if len(high) > len(low):
            heapq.heappush(low, -heapq.heappop(high))
        out.append(-low[0])
    return out''',
    explanation=r'''**The slow way.** Keep every number so far in a sorted list: a new number goes in its place and the numbers after it shift along, about half of them each time, so `n` numbers cost about `n * n / 4` moves. For 100,000 numbers that is about 2,500,000,000.

**The observation.** The median needs only **one number**: the largest of the smaller half. Keep the numbers in two heaps: the **lower half** in a **max-heap** (Python's `heapq` is a min-heap, so store the negatives) and the **upper half** in a **min-heap**. Two rules hold after every number: no number of the lower half is larger than a number of the upper half, and the lower half has the same count as the upper half or **one more**. Then the median (the smaller middle number when the count is even) is the top of the lower half.

**The step.** For a new number: push it into the lower half; move the largest of the lower half to the upper half (this keeps the first rule whatever the number was); if the upper half now has more numbers than the lower half, move its smallest back (this keeps the second rule). That is at most 5 heap operations of `O(log n)` each.

**Checking it.** The tests compare with sorting each prefix (400 random small streams) and, for 100,000 numbers, with a different method: a sorted list kept with `bisect.insort`.

**Complexity.** O(n log n) time for the whole stream, and O(n) memory. A mistake to avoid: using the **upper** half for an even count, which gives the larger of the two middle numbers.''',
    hints=[
        r'''The median needs one number: the middle one. What if the numbers were kept as two halves, and only the edge of each half had to be known?''',
        r'''The lower half needs its **largest** number at hand, and the upper half its **smallest**. Which kind of heap gives each? (Python's `heapq` is a min-heap, so store negatives for the lower half.)''',
        r'''Push the new number into the lower half, move the lower half's largest to the upper half, and if the upper half is now bigger, move its smallest back. The median is the top of the lower half.''',
    ],
),
P(
    slug='k-places-apart', title='K Places Apart', topic='stacks-heaps-and-intervals', difficulty='beginner', module=LECTURE,
    description='Sort a list in which every number is at most b places from its place in the sorted list, with a min-heap of b + 1 numbers instead of a full sort.',
    related=[
        {'slug': 'merge-k-sorted-lists', 'why': 'A heap that holds the few numbers that could come next, and gives the smallest of them.'},
        {'slug': 'running-median', 'why': 'Heaps that hold only the numbers that the answer depends on.'},
        {'slug': 'connect-ropes', 'why': 'A min-heap from which the smallest is taken again and again.'},
    ],
    statement=r'''A list `nums` is **nearly sorted**: every number is at most `b` places away from the place it would have if the list were sorted. (If equal numbers can be put in either order, some order of them must keep every number within `b` places.)

Write `sort_k_apart(nums, b)`, which returns the list **sorted in ascending order**.

- `0 <= b`, `0 <= len(nums) <= 100,000`, and each number is a whole number between `-1,000,000,000` and `1,000,000,000`. `b` can be larger than the list.
- Do not change `nums`.
- Looking at the next `b + 1` numbers every time takes about `len(nums) * b` steps, and `b` can be 1,000, which is too slow.

**Examples**

```python
sort_k_apart([3, 2, 1, 5, 4], 2)   # [1, 2, 3, 4, 5]
sort_k_apart([2, 1, 4, 3], 1)      # [1, 2, 3, 4]
sort_k_apart([1, 2, 3], 0)         # [1, 2, 3]
```

For the first: the smallest number belongs at place 0 and is at most 2 places away, so it is among the first three numbers `3 2 1`.''',
    starter=r'''def sort_k_apart(nums, b):
    """Return nums sorted, when every number is at most b places from its sorted place."""
    ...''',
    tests=r'''assert sort_k_apart([3, 2, 1, 5, 4], 2) == [1, 2, 3, 4, 5]
assert sort_k_apart([2, 1, 4, 3], 1) == [1, 2, 3, 4]
assert sort_k_apart([1, 2, 3], 0) == [1, 2, 3]
assert sort_k_apart([], 3) == []
assert sort_k_apart([5], 0) == [5]
assert sort_k_apart([2, 1], 1) == [1, 2]
assert sort_k_apart([4, 1, 2, 3], 3) == [1, 2, 3, 4]
assert sort_k_apart([2, 3, 4, 1], 3) == [1, 2, 3, 4]
assert sort_k_apart([3, 1, 2], 10 ** 9) == [1, 2, 3]
assert sort_k_apart([2, 2, 1, 1, 3], 2) == [1, 1, 2, 2, 3]
assert sort_k_apart([-1, -3, -2, 0], 1) == [-3, -2, -1, 0]

state = [4242]


def rnd(m):
    state[0] = (state[0] * 7919 + 13) % 1000003
    return state[0] % m


def near_sorted(n, b, top):
    # sorted, then each block of b + 1 numbers is shuffled inside itself
    a = sorted(rnd(top) for _ in range(n))
    for start in range(0, n, b + 1):
        block = a[start:start + b + 1]
        for i in range(len(block) - 1, 0, -1):
            j = rnd(i + 1)
            block[i], block[j] = block[j], block[i]
        a[start:start + b + 1] = block
    return a


for _ in range(400):
    b = rnd(6)
    nums = near_sorted(rnd(25), b, 12)
    assert sort_k_apart(list(nums), b) == sorted(nums), (nums, b)

state = [31]
big = near_sorted(100000, 1000, 1000000000)
assert sort_k_apart(big, 1000) == sorted(big)
assert sort_k_apart(big, 10 ** 9) == sorted(big)
again = near_sorted(100000, 7, 50)
assert sort_k_apart(again, 7) == sorted(again)
small = [3, 2, 1, 5, 4]
sort_k_apart(small, 2)
assert small == [3, 2, 1, 5, 4], 'the list must not be changed'
''',
    solution=r'''import heapq
def sort_k_apart(nums, b):
    heap = []
    out = []
    for v in nums:
        heapq.heappush(heap, v)
        if len(heap) > b:
            out.append(heapq.heappop(heap))
    out += [heapq.heappop(heap) for _ in range(len(heap))]
    return out''',
    explanation=r'''**The slow way.** Every number is at most `b` places from its sorted place, so the number that comes next is always one of the next `b + 1` numbers that have not been taken. Look at all of them each time and take the smallest: about `len(nums) * b` looks, which is 100,000,000 for 100,000 numbers and `b = 1,000`.

**The observation.** Each step asks "which of the next `b + 1` numbers is smallest?", and then **one** number leaves and **one** arrives. That is a **min-heap**. Push each number; when the heap holds `b + 1` numbers, pop the smallest into the answer, because no number that has not yet arrived can be smaller than it (it is more than `b` places ahead). When the list is read, pop what is left, which comes out in order.

**Checking it.** The tests compare with `sorted` on 400 random nearly sorted lists (built by shuffling blocks of `b + 1` numbers of a sorted list, which keeps every number within `b` places), on 100,000 numbers with `b = 1,000`, and with a `b` larger than the list, where the loop is a heap sort.

**Complexity.** O(n log b) time and O(b) memory: each number is pushed once and popped once on a heap of at most `b + 1` numbers. A mistake to avoid: a heap of `b` numbers, which can pop a number before a smaller one `b` places ahead has arrived: `[2, 1]` with `b = 1` would give `[2, 1]`.''',
    hints=[
        r'''The number that belongs at place 0 is at most `b` places away. Which numbers can it be?''',
        r'''It is one of the first `b + 1` numbers. After you take it, the next number of the answer is one of the next `b + 1` that are left. Which structure gives the smallest of a few numbers while one leaves and one arrives?''',
        r'''A min-heap: push each number, and as soon as the heap holds `b + 1` numbers, pop the smallest into the answer. At the end, pop everything that is left.''',
    ],
),
P(
    slug='n-max-pair-combinations', title='N max pair combinations', topic='stacks-heaps-and-intervals', difficulty='intermediate', module=LECTURE,
    description='Return the n largest sums of one number from each of two lists of n numbers, without making all n times n sums, by keeping a heap of candidate pairs.',
    related=[
        {'slug': 'merge-k-sorted-lists', 'why': 'The same loop: every row of the table of sums is a sorted list, and the answer is the front of their merge.'},
        {'slug': 'running-median', 'why': 'Heaps that hold only the few candidates for the next answer.'},
        {'slug': 'kth-largest-element', 'why': 'A heap that avoids sorting everything when only the best few are wanted.'},
        {'slug': 'connect-ropes', 'why': 'A heap from which the best is taken again and again, and new values are put back.'},
    ],
    statement=r'''Two lists `a` and `b` each have `n` numbers. A **pair** is one number of `a` and one number of `b`, chosen by their places, and its **sum** is their total. There are `n * n` pairs.

Write `max_pair_sums(a, b)`, which returns the `n` **largest sums**, largest first. Equal sums are kept: two different pairs with the same sum count twice.

- `1 <= n <= 100,000`, `len(a) == len(b)`, and each number is a whole number between `-1,000,000,000` and `1,000,000,000`.
- Do not change `a` or `b`.
- Making all `n * n` sums and sorting them takes 10,000,000,000 sums for `n = 100,000`, which is far too slow.

**Examples**

```python
max_pair_sums([1, 4, 2, 3], [2, 5, 1, 6])   # [10, 9, 9, 8]
max_pair_sums([5, 1], [4, 3])               # [9, 8]
max_pair_sums([7], [3])                     # [10]
```

For the first: the largest numbers are 4 and 6, giving 10; the next sums are `3 + 6` and `4 + 5`, both 9; then 8.''',
    starter=r'''def max_pair_sums(a, b):
    """Return the n largest sums a[i] + b[j], largest first."""
    ...''',
    tests=r'''assert max_pair_sums([1, 4, 2, 3], [2, 5, 1, 6]) == [10, 9, 9, 8]
assert max_pair_sums([5, 1], [4, 3]) == [9, 8]
assert max_pair_sums([7], [3]) == [10]
assert max_pair_sums([10, 9, 2, 1, 0], [10, 9, 2, 1, 0]) == [20, 19, 19, 18, 12]
assert max_pair_sums([5, 5], [5, 5]) == [10, 10]
assert max_pair_sums([-3, -1], [-2, -5]) == [-3, -5]
assert max_pair_sums([1000000000, -1000000000], [1000000000, 0]) == [2000000000, 1000000000]
assert max_pair_sums([1, 2, 3], [1, 2, 3]) == [6, 5, 5]
assert max_pair_sums([0, 0, 0], [1, 1, 1]) == [1, 1, 1]

state = [4242]


def rnd(m):
    state[0] = (state[0] * 7919 + 13) % 1000003
    return state[0] % m


def slow(a, b):
    return sorted((p + q for p in a for q in b), reverse=True)[:len(a)]


for _ in range(400):
    n = 1 + rnd(8)
    a = [rnd(30) - 10 for _ in range(n)]
    b = [rnd(30) - 10 for _ in range(n)]
    assert max_pair_sums(list(a), list(b)) == slow(a, b), (a, b)

state = [555]
a = [rnd(1000000) * 1000 + rnd(1000) for _ in range(100000)]
b = [rnd(1000000) * 1000 + rnd(1000) for _ in range(100000)]
got = max_pair_sums(a, b)
assert len(got) == 100000
assert got[0] == 1999991328
assert got[49999] == 1996674080
assert got[-1] == 1995282787
assert sum(got) % 1000000007 == 948554581
small_a, small_b = [1, 4, 2, 3], [2, 5, 1, 6]
max_pair_sums(small_a, small_b)
assert small_a == [1, 4, 2, 3] and small_b == [2, 5, 1, 6], 'the lists must not be changed'
''',
    solution=r'''import heapq
def max_pair_sums(a, b):
    n = len(a)
    a = sorted(a, reverse=True)
    b = sorted(b, reverse=True)
    heap = [(-(a[0] + b[0]), 0, 0)]
    seen = {0}
    out = []
    while len(out) < n:
        total, i, j = heapq.heappop(heap)
        out.append(-total)
        for ni, nj in ((i + 1, j), (i, j + 1)):
            if ni < n and nj < n and ni * n + nj not in seen:
                seen.add(ni * n + nj)
                heapq.heappush(heap, (-(a[ni] + b[nj]), ni, nj))
    return out''',
    explanation=r'''**The slow way.** Make all `n * n` sums, sort them and take the first `n`. For `n = 100,000` that is 10,000,000,000 sums.

**The observation.** Sort both lists **largest first**. The sum of the pair `(i, j)` is then no larger than the sum of the pair above it, `(i - 1, j)`, and no larger than the pair on its left, `(i, j - 1)`. So the largest sum is `a[0] + b[0]`, and the **largest pair not yet taken** always has both of those neighbours already taken: it is already in the heap. Each row of the table of sums is a sorted list, so this is a `k`-way merge in which the lists are never written down.

**The step.** Keep a **max-heap of candidate pairs** `(sum, i, j)` (Python's `heapq` is a min-heap, so store the negative sum), starting with the pair `(0, 0)`. Pop the largest pair into the answer, and push `(i + 1, j)` and `(i, j + 1)` when they are inside the lists. The pair `(i + 1, j + 1)` is the neighbour of two pairs, so a **set of the pairs pushed** (key `i * n + j`) keeps it from going in twice and being reported twice. Stop after `n` pops.

**Checking it.** The tests compare with making and sorting all the sums (400 random small cases) and, for 100,000 numbers in each list, with a different method: `heapq.merge` over the rows of the table of sums.

**Complexity.** O(n log n) time (the sorts, and at most `3n` heap operations) and O(n) memory. A mistake to avoid: leaving out the set, which reports the sum of a pair that is reached from two sides twice.''',
    hints=[
        r'''Sort both lists largest first. Which pair has the largest sum? Which pairs can have the second largest?''',
        r'''The pair `(i, j)` is never larger than `(i - 1, j)` or `(i, j - 1)`. So after a pair comes out, the pairs that could come next are its two neighbours `(i + 1, j)` and `(i, j + 1)`.''',
        r'''Keep a max-heap of candidate pairs, starting with `(0, 0)`. Pop one, and push its two neighbours. A pair has two parents, so use a set to push each pair only once.''',
    ],
),
]
