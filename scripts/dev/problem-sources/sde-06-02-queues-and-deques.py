# SDE Program, track 06, lecture 61 (Queues and Deques). The problem map sets three coding problems for this lecture's day (Day 62): Parking Ice Cream Truck (the maximum of every sliding window), Sum of Min and Max (the
# sum of the largest and the smallest of every window, modulo 1,000,000,007) and Unique Letter (for every prefix of a stream, the first letter that has not repeated). The map gives a one-line description and not a
# statement, so ours are our own. Every answer is checked against a slow version on small inputs, and the big tests (100,000 numbers) are checked against a different O(n) method and are too big for the slow way.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-06-02-queues-and-deques.py
LECTURE = 'sde-program/06-advanced-dsa-3/02-queues-and-deques/README.md'

PROBLEMS = [
P(
    slug='parking-ice-cream-truck', title='Parking Ice Cream Truck', topic='stacks-heaps-and-intervals', difficulty='intermediate', module=LECTURE,
    description='Report the largest crowd in every stretch of B parking spots with a deque of positions whose crowds go down from the front to the back, so that every spot goes in once and out at most once.',
    related=[
        {'slug': 'sum-of-min-and-max', 'why': 'The same deque, kept twice: once for the largest and once for the smallest of every window.'},
        {'slug': 'max-and-min-of-all-subarrays', 'why': 'The largest and smallest of every subarray of one size, which is what the two deques give in one pass.'},
        {'slug': 'task-scheduling', 'why': 'Another queue where a front item is dropped or sent round when it has no use any more.'},
    ],
    statement=r'''An ice cream truck drives along a street with `n` parking spots in a row. The list `a` gives, for each spot, how many people are waiting there. From any place the truck can reach the `b` spots that start there, and it always parks where the crowd is largest.

Write `window_maxima(a, b)`, which returns a list with the **largest value in every window of `b` consecutive spots**, from the first window to the last: `len(a) - b + 1` values.

- `1 <= b <= len(a) <= 100,000`, and the values can be negative.
- Looking at every spot of every window takes `b` steps per window, which is far too slow when `b` is large.

**Examples**

```python
window_maxima([1, 3, -1, -3, 5, 3, 6, 7], 3)    # [3, 3, 5, 5, 6, 7]
window_maxima([4, 2, 12, 11, -5], 2)            # [4, 12, 12, 11]
window_maxima([9, 7, 5], 3)                     # [9]
```''',
    starter=r'''def window_maxima(a, b):
    """Return the largest value of every window of b consecutive values of a."""
    ...''',
    tests=r'''assert window_maxima([1, 3, -1, -3, 5, 3, 6, 7], 3) == [3, 3, 5, 5, 6, 7]
assert window_maxima([4, 2, 12, 11, -5], 2) == [4, 12, 12, 11]
assert window_maxima([9, 7, 5], 3) == [9]
assert window_maxima([5], 1) == [5]
assert window_maxima([2, 2, 2, 2], 2) == [2, 2, 2]
assert window_maxima([1, 2, 3, 4, 5], 1) == [1, 2, 3, 4, 5]
assert window_maxima([5, 4, 3, 2, 1], 3) == [5, 4, 3]
assert window_maxima([1, 2, 3, 4, 5], 3) == [3, 4, 5]
assert window_maxima([-3, -1, -2], 2) == [-1, -1]

state = [12345]


def rnd(m):
    state[0] = (state[0] * 7919 + 13) % 1000003
    return state[0] % m


for _ in range(400):
    n = 1 + rnd(14)
    a = [rnd(9) - 4 for _ in range(n)]
    b = 1 + rnd(n)
    assert window_maxima(a, b) == [max(a[s:s + b]) for s in range(n - b + 1)], (a, b)


def blocks(a, b):
    """A different O(n) method: cut the list into blocks of b, and combine a suffix maximum with a prefix maximum."""
    n = len(a)
    left = [0] * n
    right = [0] * n
    for i in range(n):
        left[i] = a[i] if i % b == 0 else max(left[i - 1], a[i])
    for i in range(n - 1, -1, -1):
        right[i] = a[i] if i == n - 1 or (i + 1) % b == 0 else max(right[i + 1], a[i])
    return [max(right[s], left[s + b - 1]) for s in range(n - b + 1)]


assert blocks([1, 3, -1, -3, 5, 3, 6, 7], 3) == [3, 3, 5, 5, 6, 7]
big = [(rnd(100000) - 50000) * 7919 for _ in range(100000)]
for b in (1, 2, 3, 99, 1000, 33333, 50000, 99999, 100000):
    got = window_maxima(big, b)
    assert len(got) == 100000 - b + 1, b
    assert got == blocks(big, b), b
assert window_maxima(sorted(big), 40000) == blocks(sorted(big), 40000)
assert window_maxima(sorted(big, reverse=True), 40000) == blocks(sorted(big, reverse=True), 40000)''',
    solution=r'''from collections import deque
def window_maxima(a, b):
    out = []
    dq = deque()
    for i, v in enumerate(a):
        while dq and a[dq[-1]] <= v:
            dq.pop()
        dq.append(i)
        if dq[0] <= i - b:
            dq.popleft()
        if i >= b - 1:
            out.append(a[dq[0]])
    return out''',
    explanation=r'''**The slow way.** For every window, look at all `b` numbers and keep the largest: `(n - b + 1) * b` looks. For 3,000 numbers and windows of 1,000 that is 2,001,000 looks, and for 100,000 numbers and windows of 50,000 it is about 2.5 billion.

**The observation.** When a new number `v` arrives, every number before it in the window that is **not larger than `v`** can never be the answer again: `v` is at least as big, and it stays in the window **longer**. So keep a **deque of positions**, with the values at those positions going **down** from the front to the back. A new number drops from the back every position whose value is not larger than it, and then goes in at the back. The **front** of the deque is then the largest number of the window. The only other change is at the front: when the front's position has left the window (it is `b` or more behind the new number), drop it.

**Checking it.** The tests compare with looking at every window (400 random small lists), and with a different O(n) method (a prefix maximum and a suffix maximum in blocks of `b`) on 100,000 numbers with several window sizes, and on a sorted list and a reverse-sorted one, which are the two shapes that make the deque as long and as short as possible.

**Complexity.** O(n) time: each position goes in once and comes out at most once, so there are at most `2n` moves, however large `b` is. O(b) memory for the deque. A mistake to avoid: keeping values in the deque and not positions, because then there is no way to see that the front has left the window.''',
    hints=[
        r'''When a new number arrives, which numbers already in the window can never be the largest of any later window?''',
        r'''Keep the positions of the numbers that still could be the largest, with the biggest value at the front. Which end do you drop from when a new, bigger number arrives, and which end when a position leaves the window?''',
        r'''Store positions, not values: the position tells you when the front has left the window, and `a[position]` gives the value.''',
    ],
),
P(
    slug='sum-of-min-and-max', title='Sum of Min and Max', topic='stacks-heaps-and-intervals', difficulty='intermediate', module=LECTURE,
    description='Add up the largest plus the smallest value of every window of B numbers, modulo 1,000,000,007, by keeping two deques of positions at once, one for the largest and one for the smallest.',
    related=[
        {'slug': 'parking-ice-cream-truck', 'why': 'The largest of every window with one deque: this problem keeps a second one for the smallest.'},
        {'slug': 'max-and-min-of-all-subarrays', 'why': 'The same largest and smallest of every subarray of one size, asked as one total.'},
        {'slug': 'unique-letter', 'why': 'Another stream where a queue drops the items from the front that have stopped being an answer.'},
    ],
    statement=r'''Write `sum_min_max(a, b)`, which looks at every window of `b` consecutive values of `a` and returns the **sum, over all the windows, of the largest value plus the smallest value** of the window, **modulo 1,000,000,007**.

- `1 <= b <= len(a) <= 100,000`. The values can be negative and as large as 10^9 in size. The result is in the range 0 to 1,000,000,006 (a negative total is brought into that range).
- Finding the largest and the smallest of every window by looking at all its numbers is far too slow when `b` is large.

**Examples**

```python
sum_min_max([2, 5, -1, 7, -3, -1, -2], 4)    # 18
sum_min_max([1, 2, 3], 1)                    # 12
sum_min_max([-5, -5], 2)                     # 999999997
```

For the first one the four windows have (largest, smallest) = (7, -1), (7, -3), (7, -3) and (7, -3), which add up to 6 + 4 + 4 + 4 = 18. For the last one the only window gives -10, and -10 is 999,999,997 modulo 1,000,000,007.''',
    starter=r'''def sum_min_max(a, b):
    """Return the sum of (largest + smallest) over all windows of b consecutive values, modulo 1000000007."""
    ...''',
    tests=r'''assert sum_min_max([2, 5, -1, 7, -3, -1, -2], 4) == 18
assert sum_min_max([1, 2, 3], 1) == 12
assert sum_min_max([-5, -5], 2) == 999999997
assert sum_min_max([7], 1) == 14
assert sum_min_max([3, 1, 2], 3) == 4

state = [4321]


def rnd(m):
    state[0] = (state[0] * 7919 + 13) % 1000003
    return state[0] % m


def slow(a, b):
    return sum(max(a[s:s + b]) + min(a[s:s + b]) for s in range(len(a) - b + 1)) % 1000000007


for _ in range(400):
    n = 1 + rnd(14)
    a = [rnd(9) - 4 for _ in range(n)]
    b = 1 + rnd(n)
    assert sum_min_max(a, b) == slow(a, b), (a, b)
for _ in range(100):
    n = 1 + rnd(12)
    a = [(rnd(2001) - 1000) * 1000000 for _ in range(n)]
    b = 1 + rnd(n)
    assert sum_min_max(a, b) == slow(a, b), (a, b)


def blocks(a, b):
    """A different O(n) method for the largest and the smallest: block prefix and suffix, once with max and once with min."""
    n = len(a)
    total = 0
    for f in (max, min):
        left = [0] * n
        right = [0] * n
        for i in range(n):
            left[i] = a[i] if i % b == 0 else f(left[i - 1], a[i])
        for i in range(n - 1, -1, -1):
            right[i] = a[i] if i == n - 1 or (i + 1) % b == 0 else f(right[i + 1], a[i])
        total += sum(f(right[s], left[s + b - 1]) for s in range(n - b + 1))
    return total % 1000000007


big = [(rnd(1000001) - 500000) * 2000 for _ in range(100000)]
for b in (2, 33333, 100000):
    assert sum_min_max(big, b) == blocks(big, b), b
assert sum_min_max(sorted(big), 40000) == blocks(sorted(big), 40000)
huge = [10 ** 9 if i % 2 else -(10 ** 9) for i in range(20000)]
assert sum_min_max(huge, 3) == blocks(huge, 3)''',
    solution=r'''from collections import deque
def sum_min_max(a, b):
    mod = 10 ** 9 + 7
    big, small = deque(), deque()
    total = 0
    for i, v in enumerate(a):
        while big and a[big[-1]] <= v:
            big.pop()
        while small and a[small[-1]] >= v:
            small.pop()
        big.append(i)
        small.append(i)
        if big[0] <= i - b:
            big.popleft()
        if small[0] <= i - b:
            small.popleft()
        if i >= b - 1:
            total = (total + a[big[0]] + a[small[0]]) % mod
    return total''',
    explanation=r'''**The slow way.** For every window take the `max` and the `min` of its `b` numbers: about `2b` looks per window, which is 1,821,400 looks for 2,000 numbers and windows of 700.

**The observation.** It is the last problem twice. A deque of positions with the values going **down** gives the largest of the window at its front, and a second deque with the values going **up** gives the smallest at its front. Both are updated on every new number, and both drop the front when it has left the window. Once the window is full, add `a[big[0]] + a[small[0]]` to the total.

**The traps.** The total is taken **modulo 1,000,000,007** at every step, so it never grows large. And the sum can be negative before the modulo: Python's `%` already returns a number from 0 up, but in a language where `%` of a negative number is negative, add the modulus and take it again.

**Checking it.** The tests compare with the slow way on 400 small lists and on 100 lists of large values (up to 10^9 in size), and with a different O(n) method on 100,000 numbers with several window sizes, on a sorted list (an extreme shape of the deques), and on a list that alternates between -10^9 and 10^9.

**Complexity.** O(n) time (each position goes into each deque once and leaves at most once) and O(b) memory. A mistake to avoid: popping from the wrong comparison, `<=` for the largest and `>=` for the smallest, which makes one of the two deques useless.''',
    hints=[
        r'''Solve the largest first, with the deque from the last problem. What would the deque for the smallest look like?''',
        r'''Keep two deques of positions at once: one with the values going down (the largest at the front) and one with the values going up (the smallest at the front). Both drop the front when it has left the window.''',
        r'''Once the window is full, add the front of both, and take the sum modulo 1,000,000,007 at every step.''',
    ],
),
P(
    slug='unique-letter', title='Unique Letter', topic='stacks-heaps-and-intervals', difficulty='intermediate', module=LECTURE,
    description='For every prefix of a stream of letters, report the first letter that has not appeared again, or # if there is none, by keeping a queue of the letters seen once and dropping the front while it has repeated.',
    related=[
        {'slug': 'first-repeating-element', 'why': 'The mirror problem: the first element that does repeat, found with a dictionary of counts.'},
        {'slug': 'task-scheduling', 'why': 'Another queue where the front is dealt with before anything behind it.'},
        {'slug': 'queue-using-two-stacks', 'why': 'The queue that this problem uses, built out of two stacks.'},
    ],
    statement=r'''Letters arrive one at a time. After each letter, you must say which letter is the **first one that has not been repeated** among the letters that have arrived so far: the first letter, in the order they arrived, that appears **exactly once** in the stream up to now. If every letter so far has appeared at least twice, the answer is `#`.

Write `first_unique(s)`, which takes a string `s` of lowercase letters and returns a string of the **same length**: character `i` is the answer after the letters `s[0]` to `s[i]` have arrived.

- `1 <= len(s) <= 100,000`. Counting the letters of every prefix again from the start takes far too long for the large tests.

**Examples**

```python
first_unique("abadbc")    # "aabbdd"
first_unique("aabb")      # "a#b#"
first_unique("z")         # "z"
```

For `abadbc`: after `a` the answer is a; after `ab` it is a; after `aba` the a has repeated, so it is b; after `abad` it is still b; after `abadb` both a and b have repeated, so it is d; and after `abadbc` it is still d.''',
    starter=r'''def first_unique(s):
    """Return, for every prefix of s, the first letter that appears once in it, or # if there is none."""
    ...''',
    tests=r'''assert first_unique("abadbc") == "aabbdd"
assert first_unique("aabb") == "a#b#"
assert first_unique("z") == "z"
assert first_unique("aa") == "a#"
assert first_unique("abcabc") == "aaabc#"
assert first_unique("aabcc") == "a#bbb"

state = [999]


def rnd(m):
    state[0] = (state[0] * 7919 + 13) % 1000003
    return state[0] % m


def slow(s):
    out = []
    for end in range(1, len(s) + 1):
        p = s[:end]
        out.append(next((c for c in p if p.count(c) == 1), "#"))
    return "".join(out)


for _ in range(400):
    s = "".join("abcd"[rnd(4)] for _ in range(1 + rnd(14)))
    assert first_unique(s) == slow(s), s
for _ in range(100):
    s = "".join("abcdefghijklmnopqrstuvwxyz"[rnd(26)] for _ in range(1 + rnd(60)))
    assert first_unique(s) == slow(s), s


def by_heap(s):
    """A different method: a heap of the first positions of the letters seen, with the repeated ones dropped from the top."""
    import heapq
    count = {}
    heap = []
    out = []
    for i, ch in enumerate(s):
        count[ch] = count.get(ch, 0) + 1
        if count[ch] == 1:
            heapq.heappush(heap, (i, ch))
        while heap and count[heap[0][1]] > 1:
            heapq.heappop(heap)
        out.append(heap[0][1] if heap else "#")
    return "".join(out)


letters = "abcdefghijklmnopqrstuvwxyz"
big = "".join(letters[rnd(26)] for _ in range(100000))
assert first_unique(big) == by_heap(big)
assert first_unique(letters * 3846) == by_heap(letters * 3846)
assert first_unique(letters + letters[::-1] + "q" * 99000) == by_heap(letters + letters[::-1] + "q" * 99000)
assert first_unique("a" * 100000) == "a" + "#" * 99999
assert first_unique(letters) == letters[0] * 26''',
    solution=r'''from collections import deque
def first_unique(s):
    count = {}
    queue = deque()
    out = []
    for ch in s:
        count[ch] = count.get(ch, 0) + 1
        queue.append(ch)
        while queue and count[queue[0]] > 1:
            queue.popleft()
        out.append(queue[0] if queue else "#")
    return "".join(out)''',
    explanation=r'''**The slow way.** After every letter, count the letters of the prefix and look for the first one that appears once: about `2 * k` looks for a prefix of length `k`, which is 4,002,000 looks for 2,000 letters and about 10^10 for 100,000.

**The observation.** Keep a **count** of every letter, and a **queue** of the letters in the order they arrived. The answer is the first letter in the queue that has still not repeated. A letter that has repeated can **never be an answer again**, because its count only grows. So after each new letter, drop letters from the **front** of the queue while the front's count is more than 1. What is left at the front, if anything, is the answer; if the queue is empty the answer is `#`. Every letter goes into the queue once and leaves at most once.

**Checking it.** The tests compare with counting every prefix (400 small strings over 4 letters, 100 over 26 letters), and with a different method (a heap of the first positions of the letters, with the repeated ones dropped from the top) on 100,000 letters, on the alphabet repeated, on a string where one letter fills nearly all the stream, and on 100,000 equal letters.

**Complexity.** O(n) time and O(alphabet) memory for the counts, and the queue holds at most `n` letters. A mistake to avoid: dropping only one letter from the front instead of all the repeated ones, or looking at the front's count before the new letter has been counted.''',
    hints=[
        r'''Once a letter has appeared twice, can it ever be the answer again?''',
        r'''Keep a count for every letter and a queue of the letters in the order they arrived. Which letters do you drop from the queue, and from which end?''',
        r'''After counting the new letter and putting it in the queue, drop letters from the front while the front's count is more than 1.''',
    ],
),
]
