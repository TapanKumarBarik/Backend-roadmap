# SDE Program, track 02, lecture 06 (Arrays and Dynamic Arrays): the coding problems its day sets (MAX - MIN and Max Min share one
# problem, Max and Min; Rotation Game is the existing rotate-array; Max Sum Contiguous Subarray and Subarray with Least Average belong
# to later lectures), and one online-assessment style problem on rotating by an offset.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-02-06-arrays-and-dynamic-arrays.py
LECTURE = 'sde-program/02-problem-solving-foundations-1/06-arrays-and-dynamic-arrays/README.md'

PROBLEMS = [
P(
    slug='reverse-the-array', title='Reverse the Array', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Reverse a list in place with two pointers, using O(1) extra space and returning nothing.',
    related=[
        {'slug': 'rotate-array', 'why': 'Three reversals of parts of the list rotate it in place.'},
        {'slug': 'valid-palindrome', 'why': 'The same two pointers from the ends, comparing instead of swapping.'},
        {'slug': 'reverse-linked-list', 'why': 'Reversing when you cannot jump to the other end: rewire the links instead.'},
        {'slug': 'move-zeroes', 'why': 'Another in-place rewrite of a list with two indexes.'},
    ],
    statement=r'''Write `reverse_in_place(nums)`. Reverse the list **in place**: change `nums` itself, so that the caller's list is reversed, and return `None`, as Python's own `list.reverse()` does.

- `0 <= len(nums) <= 10**5`.
- Use O(1) extra space: swap values, do not build a second list.

**Examples**

```python
a = [1, 2, 3, 4, 5]
reverse_in_place(a)     # returns None
a                       # [5, 4, 3, 2, 1]

b = [7, 8]
reverse_in_place(b)
b                       # [8, 7]
```

Writing `nums = nums[::-1]` inside the function does **not** work: it makes a new list and points the local name at it, and the caller's list stays as it was.''',
    starter=r'''def reverse_in_place(nums):
    """Reverse nums itself; return None."""
    ...''',
    tests=r'''a = [1, 2, 3, 4, 5]
result = reverse_in_place(a)
assert a == [5, 4, 3, 2, 1], "the caller's list must be reversed"
assert result is None, "change the list and return None, like list.reverse()"
b = [7, 8]
reverse_in_place(b)
assert b == [8, 7]
c = [1, 2, 3, 4, 5, 6]
reverse_in_place(c)
assert c == [6, 5, 4, 3, 2, 1], "an even length has no middle item"
d = []
assert reverse_in_place(d) is None and d == [], "an empty list stays empty"
e = [42]
reverse_in_place(e)
assert e == [42]
f = [3, 3, 1, 3]
reverse_in_place(f)
assert f == [3, 1, 3, 3]
g = ["x", "y", "z"]
reverse_in_place(g)
assert g == ["z", "y", "x"], "any values, not only numbers"
h = [1, 2, 3]
alias = h
reverse_in_place(h)
assert alias == [3, 2, 1] and alias is h, "the same list object, changed"
big = list(range(10**5))
reverse_in_place(big)
assert big[0] == 10**5 - 1 and big[-1] == 0 and big[50000] == 49999
reverse_in_place(big)
assert big == list(range(10**5)), "reversing twice gives the original back"''',
    hints=[
        r'''Use two indexes: `lo` at the start and `hi` at the end. Swap `nums[lo]` and `nums[hi]`.''',
        r'''After each swap, move `lo` one step right and `hi` one step left. Stop when `lo >= hi`: they have met in the middle, and the middle item of an odd length never moves.''',
        r'''In Python, `nums[lo], nums[hi] = nums[hi], nums[lo]` swaps two items in one line. That is n / 2 swaps: O(n) time and O(1) extra space.''',
    ],
    solution=r'''def reverse_in_place(nums):
    lo, hi = 0, len(nums) - 1
    while lo < hi:                       # stop when they meet
        nums[lo], nums[hi] = nums[hi], nums[lo]
        lo += 1
        hi -= 1''',
    explanation=r'''**The idea.** The first item and the last item swap places, then the second and the second-to-last, and so on inwards. Two indexes, `lo` from the start and `hi` from the end, do exactly that. When they meet (odd length) or cross (even length), every item is in its reversed position.

**Complexity.** n / 2 swaps: O(n) time. Only two indexes are created, so the extra space is O(1). That is the point of "in place".

**Where it is used.** Reversing a part of a list (pass `lo` and `hi` as parameters) is the building block of rotating in place with three reversals, of the "next permutation" algorithm, and of reversing the words in a sentence. Python's `list.reverse()` and JavaScript's `Array.prototype.reverse()` are this loop, written in C.

**Mistakes to avoid.** Writing `nums = nums[::-1]`: it builds a new list and rebinds the local name, so the caller sees no change. Looping `i` over the **whole** list and swapping `nums[i]` with `nums[n - 1 - i]`: every pair is swapped twice, which puts the list back as it was. Returning the list as well as changing it, which invites callers to think they got a copy.'''
),
P(
    slug='multiple-left-rotations-of-the-array', title='Multiple Left Rotations', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Rotate the same list left by several amounts, each up to a billion, and return every result.',
    related=[
        {'slug': 'rotate-array', 'why': 'The in-place version: a right rotation with O(1) extra space.'},
        {'slug': 'rotate-and-query', 'why': 'When you only need to read the rotated list: no copies at all.'},
        {'slug': 'search-in-rotated-sorted-array', 'why': 'Binary search on a sorted list that has been rotated.'},
        {'slug': 'find-minimum-in-rotated-sorted-array', 'why': 'Find where the rotation happened, in O(log n).'},
    ],
    statement=r'''Write `left_rotations(nums, ks)`. For each `k` in `ks`, rotate the **original** `nums` left by `k` places and collect the result. Return the list of results, in the order of `ks`.

Rotating left by 1 moves every item one place towards the front, and the first item to the end: `[1, 2, 3, 4]` becomes `[2, 3, 4, 1]`.

- `1 <= len(nums) <= 1000` and `1 <= len(ks) <= 1000`.
- `0 <= k <= 10**9`: rotations can be far bigger than the list.
- Do not change `nums`.

**Examples**

```python
left_rotations([1, 2, 3, 4, 5], [2, 3])
# [[3, 4, 5, 1, 2], [4, 5, 1, 2, 3]]

left_rotations([1, 2, 3], [0, 3, 7])
# [[1, 2, 3], [1, 2, 3], [2, 3, 1]]
```''',
    starter=r'''def left_rotations(nums, ks):
    """For each k: nums rotated left by k places (a new list)."""
    ...''',
    tests=r'''assert left_rotations([1, 2, 3, 4, 5], [2, 3]) == [[3, 4, 5, 1, 2], [4, 5, 1, 2, 3]], "each k rotates the ORIGINAL list"
assert left_rotations([1, 2, 3], [0, 3, 7]) == [[1, 2, 3], [1, 2, 3], [2, 3, 1]], "rotating by n changes nothing: use k % n"
assert left_rotations([1, 2, 3, 4], [1]) == [[2, 3, 4, 1]], "left: the first item goes to the end"
assert left_rotations([9], [0, 1, 10**9]) == [[9], [9], [9]], "one item never changes"
assert left_rotations([1, 2], [10**9 + 1]) == [[2, 1]], "10**9 + 1 is odd"
assert left_rotations([5, 6, 7, 8, 9, 10, 11], [1000000007]) == [[11, 5, 6, 7, 8, 9, 10]], "1000000007 % 7 = 6"
nums = [1, 2, 3, 4]
out = left_rotations(nums, [1, 2, 3])
assert nums == [1, 2, 3, 4], "do not change the input"
assert out == [[2, 3, 4, 1], [3, 4, 1, 2], [4, 1, 2, 3]]
out = left_rotations([1, 2, 3], [1, 1])
assert out == [[2, 3, 1], [2, 3, 1]] and out[0] is not out[1], "one new list per rotation"
big = list(range(1000))
ks = list(range(0, 10**9, 10**6 + 1))
out = left_rotations(big, ks)
assert len(out) == 1000 and all(len(r) == 1000 for r in out)
assert out[1][0] == 1 and out[7][999] == 6, "k = 7,000,007 is a rotation by 7"
assert all(out[j][i] == (i + ks[j]) % 1000 for j in range(0, 1000, 97) for i in range(0, 1000, 13))''',
    hints=[
        r'''Rotating by n, the length of the list, gives the list back unchanged. So rotating by k is the same as rotating by `k % n`, and `k % n` is always smaller than n.''',
        r'''After rotating left by k, the list starts with `nums[k:]` and ends with `nums[:k]`. Slicing builds new lists, so `nums` itself stays as it was.''',
        r'''For each k: `k %= len(nums)`, then append `nums[k:] + nums[:k]` to the answer. Each result costs O(n), so q rotations cost O(n × q), which is also the size of the answer.''',
    ],
    solution=r'''def left_rotations(nums, ks):
    n = len(nums)
    out = []
    for k in ks:
        k %= n                           # rotating by n changes nothing
        out.append(nums[k:] + nums[:k])  # a new list; nums unchanged
    return out''',
    explanation=r'''**The idea.** A left rotation by k puts `nums[k], ..., nums[n - 1]` first and `nums[0], ..., nums[k - 1]` after them. Two slices joined together build that list, and slicing never changes `nums`, so each k starts from the original as asked. Reduce k first: rotating by n is a full circle, so only `k % n` matters.

**Complexity.** Each rotation builds a list of n items: O(n) time and O(n) space per k, so O(n × q) in total for q values of k. That is the size of the output, so no method can do better while returning every rotated list.

**Where it is used.** Rotations show up in scheduling (whose turn is it after k rounds), in cyclic buffers, and in string problems ("is one string a rotation of another?" asks whether it appears in the string written twice). When you only need to **read** the rotated list, you can avoid building it at all: see Rotate and Query.

**Mistakes to avoid.** Forgetting `k % n`: for k bigger than n, `nums[k:]` is empty and `nums[:k]` is the whole list, so you return the list unrotated. Rotating the previous result instead of the original, which adds the rotations up. Rotating right (`nums[-k:] + nums[:-k]`) instead of left.'''
),
P(
    slug='leaders-in-an-array', title='Leaders in an Array', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Find every value that is bigger than everything to its right, in one pass from the right end.',
    related=[
        {'slug': 'best-time-to-buy-and-sell-stock', 'why': 'Also carries a running best value through one pass.'},
        {'slug': 'product-of-array-except-self', 'why': 'Facts about everything to the right, built in one backward pass.'},
        {'slug': 'time-to-equality', 'why': 'Another one-pass answer that needs the maximum.'},
        {'slug': 'daily-temperatures', 'why': 'The next step: for each day, the next bigger value to its right.'},
    ],
    statement=r'''A value in a list is a **leader** if it is **strictly greater** than every value to its right. The last value is always a leader, because nothing is to its right.

Write `leaders(nums)`. Return all the leaders, in the order they appear in `nums` (left to right).

- `1 <= len(nums) <= 10**5`, and each value is between `-10**9` and `10**9`.
- The large tests have 100,000 values: comparing each value with everything to its right is too slow.

**Examples**

```python
leaders([16, 17, 4, 3, 5, 2])   # [17, 5, 2]
leaders([5, 4, 3])              # [5, 4, 3]
leaders([1, 2, 3])              # [3]
leaders([7, 7])                 # [7]
```

In the last example, the first 7 is not a leader: the 7 after it is not smaller.''',
    starter=r'''def leaders(nums):
    """Values strictly greater than everything to their right."""
    ...''',
    tests=r'''assert leaders([16, 17, 4, 3, 5, 2]) == [17, 5, 2]
assert leaders([5, 4, 3]) == [5, 4, 3], "a falling list: every value is a leader"
assert leaders([1, 2, 3]) == [3], "a rising list: only the last value"
assert leaders([7, 7]) == [7], "strictly greater: an equal value to the right stops a leader"
assert leaders([42]) == [42], "the last value is always a leader"
assert leaders([-5, -9, -3, -4]) == [-3, -4], "negative values work the same way"
assert leaders([3, 1, 3, 2, 2]) == [3, 2], "the first 3 has an equal value to its right"
assert leaders([10, 1, 9, 2, 8, 3, 7]) == [10, 9, 8, 7], "leaders come out left to right"
assert leaders([0, 0, 0, 1]) == [1]
nums = [4, 2, 3]
assert leaders(nums) == [4, 3] and nums == [4, 2, 3], "do not change the input"
falling = list(range(10**5, 0, -1))
assert leaders(falling) == falling, "100,000 leaders, in one pass"
rising = list(range(10**5))
assert leaders(rising) == [10**5 - 1]
saw = [i % 1000 for i in range(10**5)]
assert leaders(saw) == [999]
peaks = [10**9 - i if i % 2 == 0 else 0 for i in range(10**5)]
assert leaders(peaks) == [10**9 - i for i in range(0, 10**5, 2)] + [0]''',
    hints=[
        r'''Whether a value is a leader depends only on the values to its **right**. So walk from the right end, where you already know everything to the right.''',
        r'''Keep `best`, the largest value seen so far from the right. A value is a leader exactly when it is greater than `best`; then it becomes the new `best`.''',
        r'''Walking right to left collects the leaders in reverse order. Reverse the answer once at the end (one O(n) pass), rather than inserting each leader at the front, which is O(n) per insert.''',
    ],
    solution=r'''def leaders(nums):
    out = []
    best = None                    # largest value to the right
    for x in reversed(nums):
        if best is None or x > best:
            out.append(x)          # x beats everything to its right
            best = x
    out.reverse()                  # collected right to left
    return out''',
    explanation=r'''**The idea.** A value is a leader when it is bigger than the **maximum** of everything to its right. Walking from the right end, that maximum is a single number you can carry along: `best`. Each value is compared with `best` once; if it is bigger, it is a leader and becomes the new `best`. This "carry a value along as you walk" pattern is called **carry forward**, and lectures 11 and 12 are built on it.

**Complexity.** One pass from the right and one reversal: O(n) time. Besides the answer, only `best` is kept: O(1) extra space. The brute force, checking `x > max(nums[i + 1:])` for every i, is O(n²): 5 × 10⁹ steps for the large tests, far too slow.

**Where it is used.** "Is this the highest value from here to the end?" is the question behind a skyline's visible buildings (seen from the right), stock prices that never come back, and the high-water marks of a time series.

**Mistakes to avoid.** Using `>=`, which makes the first of two equal values a leader. Returning the leaders right to left. Inserting each leader at index 0 to keep the order: correct, but O(n²) for a falling list. Starting `best` at 0, which drops negative leaders.'''
),
P(
    slug='noble-integer', title='Noble Integer', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Decide whether some value p has exactly p values greater than it, with duplicates handled correctly.',
    related=[
        {'slug': 'leaders-in-an-array', 'why': 'Also asks how many values beat this one, from one ordered pass.'},
        {'slug': 'contains-duplicate', 'why': 'Duplicates are the trap here; sorting brings them together.'},
        {'slug': 'majority-element', 'why': 'Another counting question with a neat one-pass answer.'},
        {'slug': 'missing-number', 'why': 'Uses the values themselves as positions in a range, like the counting method.'},
    ],
    statement=r'''Write `has_noble(nums)`. Return `True` if some value `p` in `nums` has **exactly `p` values greater than it** (strictly greater) in the list, and `False` otherwise.

- `1 <= len(nums) <= 10**5`, and each value is between `-10**9` and `10**9`.
- Duplicates count: in `[3, 3, 1]` there are two values greater than 1.
- The large tests have 100,000 values: counting with a loop inside a loop is too slow.

**Examples**

```python
has_noble([3, 2, 1, 3])   # True: two values beat 2
has_noble([1, 1, 3, 3])   # False
has_noble([2, 2, 2])      # False: none beat 2
has_noble([0])            # True: none beat 0
has_noble([-1, -2])       # False
```''',
    starter=r'''def has_noble(nums):
    """True if some p has exactly p values greater than it."""
    ...''',
    tests=r'''assert has_noble([3, 2, 1, 3]) is True, "2 has exactly two greater values: the two 3s"
assert has_noble([1, 1, 3, 3]) is False
assert has_noble([2, 2, 2]) is False, "equal values are not greater: 2 has none above it"
assert has_noble([0]) is True, "0 values are greater than 0"
assert has_noble([-1, -2]) is False, "a count is never negative"
assert has_noble([5, 6, 2]) is True, "2 has 5 and 6 above it"
assert has_noble([1, 2, 2]) is False, "1 has two greater values, 2 has none"
assert has_noble([1, 1, 2]) is True, "each 1 has exactly one greater value: the 2"
assert has_noble([7, 3, 16, 10]) is True, "3 has three greater values"
assert has_noble([0, 0, 0, 0]) is True
assert has_noble([1, 1, 1, 1]) is False
assert has_noble([4, 4, 4, 4, 0]) is False, "0 has four greater values, each 4 has none"
assert has_noble([2, 2, 2, 5, 9]) is True, "2 has exactly two greater values: 5 and 9"
assert has_noble([10**9, -10**9]) is False
nums = [3, 2, 1, 3]
has_noble(nums)
assert sorted(nums) == [1, 2, 3, 3], "keep the same values (sorting a copy is fine)"
big = list(range(10**5))
assert has_noble(big) is False, "p would need 99,999 - p greater values: no whole p works"
big1 = list(range(1, 10**5 + 1))
assert has_noble(big1) is True, "50,000 has exactly 50,000 greater values"
big2 = [10**9 - i for i in range(10**5)]
assert has_noble(big2) is False
big3 = [7] * 50000 + [8] * 50000
assert has_noble(big3) is False
big4 = [3] * 99997 + [5, 6, 7]
assert has_noble(big4) is True, "3 has exactly three greater values"''',
    hints=[
        r'''Sort the values. In a sorted list of length n, the values greater than `nums[i]` are the ones after the **last** copy of `nums[i]`.''',
        r'''Walk the sorted list. When `nums[i]` is the last copy of its value (it is the last item, or `nums[i + 1] > nums[i]`), exactly `n - 1 - i` values are greater than it. Check whether that equals `nums[i]`.''',
        r'''Skipping every index that is not the last copy of its value is what handles duplicates: `[2, 2, 2]` has no value greater than 2, even though the first 2 has two items after it. Sorting is O(n log n); the walk is O(n).''',
    ],
    solution=r'''def has_noble(nums):
    a = sorted(nums)                     # a copy; nums is unchanged
    n = len(a)
    for i in range(n):
        if i + 1 < n and a[i + 1] == a[i]:
            continue                     # not the last copy of a[i]
        if a[i] == n - 1 - i:            # values after the last copy
            return True
    return False''',
    explanation=r'''**The idea.** After sorting, the values greater than `a[i]` sit to its right, but only those after the **last** copy of `a[i]`: equal values are not greater. So at each index that is the last copy of its value, the count of greater values is simply `n - 1 - i`, the number of positions after it. If that count equals the value itself, it is noble.

**Complexity.** Sorting is O(n log n) time and O(n) space for the sorted copy; the walk is O(n). A counting method is O(n): only values from 0 to n can be noble (a count is never negative and never above n - 1), so count how often each of them appears, then add the counts up from the top to know how many values are greater than each p.

**Where it is used.** The same reasoning is the **h-index** of a researcher: the largest h such that h papers have at least h citations each, computed by sorting citation counts or by counting them into buckets 0 to n.

**Mistakes to avoid.** Using `n - 1 - i` at every index, which counts equal values as greater: `[2, 2, 2]` would wrongly return `True`. Counting "greater or equal" instead of "greater". Forgetting that negative values can never be noble, and that 0 is noble when it is the largest value.'''
),
P(
    slug='time-to-equality', title='Time to Equality', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Find the seconds needed to raise every value to the largest one, one unit per second, in one pass.',
    related=[
        {'slug': 'max-and-min', 'why': 'Finding the largest value is the first half of this problem.'},
        {'slug': 'leaders-in-an-array', 'why': 'Another answer built on a running maximum.'},
        {'slug': 'range-sum', 'why': 'Turning a loop of additions into one formula.'},
    ],
    statement=r'''Every second you may increase **one** value of the list by 1. Write `time_to_equality(nums)`: the least number of seconds after which all values are equal.

- `1 <= len(nums) <= 10**5`, and each value is between `-10**9` and `10**9`.
- You can only increase values, never decrease them.

**Examples**

```python
time_to_equality([2, 4, 1, 3, 2])   # 8
time_to_equality([5])               # 0
time_to_equality([3, 3, 3])         # 0
```

In the first example the largest value is 4: the others need 2 + 3 + 1 + 2 = 8 more.''',
    starter=r'''def time_to_equality(nums):
    """Seconds to make every value equal, adding 1 per second."""
    ...''',
    tests=r'''assert time_to_equality([2, 4, 1, 3, 2]) == 8
assert time_to_equality([5]) == 0, "one value is already equal to itself"
assert time_to_equality([3, 3, 3]) == 0
assert time_to_equality([1, 10]) == 9
assert time_to_equality([10, 1]) == 9, "the largest value can be anywhere"
assert time_to_equality([-5, -1, -3]) == 6, "raise everything to the largest, -1"
assert time_to_equality([0, -10**9, 10**9]) == 3 * 10**9
assert time_to_equality([7, 7, 2]) == 5
nums = [1, 2, 3]
assert time_to_equality(nums) == 3 and nums == [1, 2, 3], "do not change the input"
big = [-(10**9)] * (10**5 - 1) + [10**9]
assert time_to_equality(big) == (10**5 - 1) * 2 * 10**9, "big answers: up to about 2 * 10**14"
ramp = list(range(10**5))
assert time_to_equality(ramp) == sum(10**5 - 1 - x for x in ramp)''',
    hints=[
        r'''Values can only go up, so every value has to reach the **largest** value. Raising everything any higher only costs more seconds.''',
        r'''Each value x needs `max - x` seconds. Add those up over the list.''',
        r'''In one formula: `max(nums) * len(nums) - sum(nums)`. Two O(n) passes (or one, if you track the maximum and the sum together) and O(1) extra space.''',
    ],
    solution=r'''def time_to_equality(nums):
    top = max(nums)                      # everything must reach it
    return top * len(nums) - sum(nums)   # = sum of (top - x)''',
    explanation=r'''**The idea.** Since values can only increase, the final common value is at least the largest one, and stopping exactly there costs least. Each value x then needs `top - x` seconds, one second per unit, and the total is the sum of those gaps. Adding them up is the same as `top × n - sum(nums)`.

**Complexity.** One pass for the maximum and one for the sum: O(n) time, O(1) extra space. The answer can reach 2 × 10⁹ × 10⁵ = 2 × 10¹⁴: Python's integers grow as needed; in C++ or Java you would need a 64-bit integer, and in JavaScript it still fits under 2⁵³.

**Where it is used.** "How much do I need to top everything up to the highest level?" appears as levelling inventory, padding records to the longest length, and computing how many updates a lagging replica needs.

**Mistakes to avoid.** Using the minimum instead of the maximum. Starting a hand-written maximum at 0, which is wrong when every value is negative. Overflowing a 32-bit integer in other languages: the totals exceed 2³¹.'''
),
P(
    slug='multiplication-of-previous-and-next', title='Multiplication of Previous and Next', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Replace every value with the product of its neighbours, in place, without losing the values you still need.',
    related=[
        {'slug': 'product-of-array-except-self', 'why': 'Products of everything to the left and right, built in two passes.'},
        {'slug': 'adjacent-differences-array', 'why': 'Another list computed from neighbouring pairs.'},
        {'slug': 'reverse-the-array', 'why': 'Another in-place change with O(1) extra space.'},
    ],
    statement=r'''Write `prev_next_product(nums)`. Replace every value **in place** with the product of the values next to it, using the **original** values:

- each middle value becomes (the one before it) × (the one after it)
- the first value becomes `nums[0] * nums[1]`
- the last value becomes `nums[-2] * nums[-1]`

Change `nums` itself and return it.

- `2 <= len(nums) <= 10**5`, and each value is between `-10**4` and `10**4`.
- Use O(1) extra space: no copy of the list.

**Examples**

```python
prev_next_product([1, 2, 3, 4, 5])
# [2, 3, 8, 15, 20]
prev_next_product([2, 3])
# [6, 6]
```

For `[1, 2, 3, 4, 5]`: 1 × 2 = 2, 1 × 3 = 3, 2 × 4 = 8, 3 × 5 = 15, 4 × 5 = 20.''',
    starter=r'''def prev_next_product(nums):
    """Each value -> product of its neighbours (original values)."""
    ...''',
    tests=r'''a = [1, 2, 3, 4, 5]
out = prev_next_product(a)
assert out == [2, 3, 8, 15, 20], "use the ORIGINAL neighbours, not the ones you already replaced"
assert out is a, "change the list in place and return it"
assert prev_next_product([2, 3]) == [6, 6], "with two values, both ends are 2 * 3"
assert prev_next_product([5, 1, 7]) == [5, 35, 7]
assert prev_next_product([-2, 3, -4, 5]) == [-6, 8, 15, -20], "signs follow the original values"
assert prev_next_product([0, 9, 9, 0]) == [0, 0, 0, 0]
assert prev_next_product([1, 1, 1, 1, 1, 1]) == [1, 1, 1, 1, 1, 1]
assert prev_next_product([3, 4, 5, 6]) == [12, 15, 24, 30], "the last is 5 * 6, the ORIGINAL second-to-last"
big = [1, 2] * 50000
out = prev_next_product(big)
assert out[0] == 2 and out[1] == 1 and out[2] == 4 and out[-1] == 2 and out[-2] == 4
assert all(out[i] == (4 if i % 2 == 0 else 1) for i in range(2, 10**5 - 2))
ramp = list(range(1, 10**5 + 1))
prev_next_product(ramp)
assert ramp[1] == 3 and ramp[50000] == 50000 * 50002 and ramp[-1] == 10**5 * (10**5 - 1)''',
    hints=[
        r'''If you write the new value into `nums[i]` and then move on, the next step needs the **old** `nums[i]` as its "previous" value, and it is gone.''',
        r'''Keep the old value in a variable before you overwrite it: `prev` holds the original value of the item before the current one.''',
        r'''Handle the first value separately: save `prev = nums[0]`, set `nums[0] = nums[0] * nums[1]`. Then for each middle index: `old = nums[i]`, `nums[i] = prev * nums[i + 1]`, `prev = old`. Last: `nums[-1] = prev * nums[-1]`. One pass, O(1) extra.''',
    ],
    solution=r'''def prev_next_product(nums):
    n = len(nums)
    prev = nums[0]                      # original value before i
    nums[0] = nums[0] * nums[1]
    for i in range(1, n - 1):
        old = nums[i]                   # keep it: next step needs it
        nums[i] = prev * nums[i + 1]
        prev = old
    nums[n - 1] = prev * nums[n - 1]    # prev = original nums[n - 2]
    return nums''',
    explanation=r'''**The idea.** Walking left to right, the value **after** `nums[i]` is still original when you reach i, but the value **before** it has already been replaced. So save each original value in `prev` just before you overwrite it, and use `prev` as the left neighbour on the next step. The two ends follow the same rule with the one neighbour they have.

**Complexity.** One pass: O(n) time. Two extra variables, `prev` and `old`: O(1) extra space. Making a copy of the list first would also be correct, but O(n) extra.

**Where it is used.** Any in-place update that reads neighbours has this problem: smoothing a signal (each sample becomes the average of its neighbours), updating cells of a game board, image filters. The usual fixes are the same three: keep the old values you need in variables, write into a second buffer, or walk in the direction that leaves the values you need untouched.

**Mistakes to avoid.** Using `nums[i - 1]` after it has been overwritten: `[1, 2, 3, 4, 5]` then gives `[2, 6, 24, 120, 600]` instead of `[2, 3, 8, 15, 20]`, because each wrong value feeds the next. Computing the last value from the already-replaced `nums[n - 2]`. Returning a new list instead of changing `nums`.'''
),
P(
    slug='good-pair', title='Good Pair', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Tell whether two values at different positions add up to a target, in one pass with a set.',
    related=[
        {'slug': 'two-sum', 'why': 'The same question, returning the two positions instead of yes or no.'},
        {'slug': 'count-close-pairs', 'why': 'Counting pairs on a sorted list with two pointers.'},
        {'slug': 'contains-duplicate', 'why': 'The simplest use of a set of values seen so far.'},
    ],
    statement=r'''Write `has_good_pair(nums, target)`. Return `True` if there are two **different positions** `i != j` with `nums[i] + nums[j] == target`, and `False` otherwise.

- `1 <= len(nums) <= 10**5`, and each value is between `-10**9` and `10**9`.
- The same position cannot be used twice: in `[5]`, 5 + 5 is not a pair.
- The large tests have 100,000 values: checking every pair is too slow.

**Examples**

```python
has_good_pair([1, 2, 3, 4], 7)   # True: 3 + 4
has_good_pair([1, 2, 4], 4)      # False
has_good_pair([1, 2, 2], 4)      # True: 2 + 2
has_good_pair([5], 10)           # False
```''',
    starter=r'''def has_good_pair(nums, target):
    """True if nums[i] + nums[j] == target for some i != j."""
    ...''',
    tests=r'''assert has_good_pair([1, 2, 3, 4], 7) is True
assert has_good_pair([1, 2, 4], 4) is False, "2 + 2 needs two 2s"
assert has_good_pair([1, 2, 2], 4) is True, "two different positions can hold the same value"
assert has_good_pair([5], 10) is False, "one value cannot pair with itself"
assert has_good_pair([3, 3], 6) is True
assert has_good_pair([-3, 8, 11], 5) is True, "negative values: -3 + 8"
assert has_good_pair([0, 0], 0) is True
assert has_good_pair([0], 0) is False
assert has_good_pair([10**9, 10**9], 2 * 10**9) is True
assert has_good_pair([1, 5, 9], 2) is False
assert has_good_pair([4, 1, 9, 2], 3) is True, "the pair can be anywhere: 1 + 2"
nums = [3, 1, 2]
has_good_pair(nums, 100)
assert nums == [3, 1, 2], "do not change the input"
big = list(range(0, 2 * 10**5, 2))
assert has_good_pair(big, 3) is False, "100,000 even numbers never add up to an odd number"
assert has_good_pair(big, 4 * 10**5 - 6) is True, "the two largest values"
assert has_good_pair(big, 4 * 10**5 - 2) is False, "the largest value cannot be used twice"
big2 = [7] * 99999 + [8]
assert has_good_pair(big2, 15) is True and has_good_pair(big2, 16) is False''',
    hints=[
        r'''For each value x, the partner it needs is `target - x`. The question becomes: have I already seen that partner at an **earlier** position?''',
        r'''Keep a set of the values seen so far. For each x: if `target - x` is in the set, you have a pair; otherwise add x and move on.''',
        r'''Check **before** adding x, so that x never pairs with itself; a second copy of the same value still finds the first one. One pass with O(1) average set operations: O(n) time and O(n) extra space.''',
    ],
    solution=r'''def has_good_pair(nums, target):
    seen = set()                       # values at earlier positions
    for x in nums:
        if target - x in seen:         # its partner came earlier
            return True
        seen.add(x)                    # add AFTER the check: i != j
    return False''',
    explanation=r'''**The idea.** A pair (i, j) with i < j is found while looking at j: its partner `target - nums[j]` must be among the earlier values. A set of the values seen so far answers "is it there?" in O(1) on average. Checking before adding the current value is what stops a value pairing with itself, while two equal values at different positions still find each other.

**Complexity.** One pass: O(n) time on average, O(n) extra space for the set. Checking all pairs is O(n²) time and O(1) space: 5 × 10⁹ pair checks for the large tests. Sorting and walking two pointers inwards is O(n log n) time and works too, the trade from lecture 8: memory for time, or time for memory.

**Where it is used.** This is the famous Two Sum in its yes-or-no form. The same "have I seen the complement?" idea finds matching transactions that cancel out, pairs of products within a budget, and reconciliation entries that sum to a total.

**Mistakes to avoid.** Adding x to the set before checking, which makes `[5]` with target 10 return `True`. Building the set of all values first and then checking `target - x in seen`, with the same bug. Returning `False` as soon as one x has no partner, instead of after the whole list.'''
),
P(
    slug='copy-the-array', title='Copy the Array', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Return a new list with a number added to every value, leaving the original list untouched.',
    related=[
        {'slug': 'fix-shallow-copy', 'why': 'When a copy is not deep enough: shared inner lists.'},
        {'slug': 'multiplication-of-previous-and-next', 'why': 'The opposite request: change the list in place.'},
        {'slug': 'adjacent-differences-array', 'why': 'Another new list built from the old one.'},
    ],
    statement=r'''Write `add_to_all(nums, b)`. Return a **new** list whose i-th value is `nums[i] + b`. The caller's list must not change: it may still be in use elsewhere.

- `0 <= len(nums) <= 10**5`, and every value and `b` are between `-10**9` and `10**9`.

**Examples**

```python
add_to_all([1, 2, 3], 10)   # [11, 12, 13]
add_to_all([5, -5], -5)     # [0, -10]
add_to_all([], 7)           # []
```

The tests check that `nums` keeps its values and that the list you return is a different list object.''',
    starter=r'''def add_to_all(nums, b):
    """A NEW list: nums[i] + b. Leave nums unchanged."""
    ...''',
    tests=r'''assert add_to_all([1, 2, 3], 10) == [11, 12, 13]
assert add_to_all([5, -5], -5) == [0, -10]
assert add_to_all([], 7) == [], "an empty list gives an empty list"
assert add_to_all([4], 0) == [4]
nums = [1, 2, 3]
out = add_to_all(nums, 100)
assert nums == [1, 2, 3], "the caller's list must keep its values"
assert out == [101, 102, 103]
assert out is not nums, "return a NEW list, not the same one"
out.append(999)
assert nums == [1, 2, 3], "changing the answer must not change the input"
empty = []
out2 = add_to_all(empty, 1)
assert out2 == [] and out2 is not empty, "a new list even when it is empty"
assert add_to_all([10**9, -10**9], 10**9) == [2 * 10**9, 0]
big = list(range(10**5))
out3 = add_to_all(big, -1)
assert out3[0] == -1 and out3[-1] == 10**5 - 2 and len(out3) == 10**5
assert big[0] == 0 and big[-1] == 10**5 - 1''',
    hints=[
        r'''`out = nums` does not copy anything: `out` and `nums` would be two names for the same list, and changing one changes the other.''',
        r'''Build a new list and append `x + b` for each `x` in `nums`, or write it as a list comprehension: `[x + b for x in nums]`.''',
        r'''O(n) time, and O(n) space for the new list, which is the output. The input is never written to.''',
    ],
    solution=r'''def add_to_all(nums, b):
    return [x + b for x in nums]       # a new list; nums untouched''',
    explanation=r'''**The idea.** A list comprehension (or a loop with `append`) builds a brand-new list, so the caller's list is never written to. That is the whole problem, and it is the habit that matters: decide whether a function changes its input or returns a new value, and do exactly one of the two.

**Complexity.** O(n) time; O(n) space for the new list, which is the output itself, so the extra space besides it is O(1).

**Where it is used.** Every time code must not surprise its caller: pure functions in data pipelines, React state updates (a new array, never a changed one, so the change can be detected), and request handlers that receive shared configuration. In JavaScript, `nums.map((x) => x + b)` returns a new array the same way.

**Mistakes to avoid.** `out = nums` followed by `out[i] += b`: the caller's list changes too, because `out` is not a copy. `nums[i] += b` in a loop and `return nums`, for the same reason. Thinking `out = nums` "copies" because it looks like an assignment of a value: for lists, it copies only the reference.'''
),
P(
    slug='max-and-min', title='Max and Min', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Find the largest and the smallest value together in one pass, without starting from a value that may not be in the list.',
    related=[
        {'slug': 'time-to-equality', 'why': 'Uses the largest value to compute a total.'},
        {'slug': 'leaders-in-an-array', 'why': 'A running maximum, carried from the right.'},
        {'slug': 'best-time-to-buy-and-sell-stock', 'why': 'A running minimum, and the best gap above it.'},
    ],
    statement=r'''Write `max_and_min(nums)`. Return a pair `(largest, smallest)` of the values in `nums`, found in **one pass**.

- `1 <= len(nums) <= 10**5`, and each value is between `-10**9` and `10**9`.

**Examples**

```python
max_and_min([3, 9, -2, 7])   # (9, -2)
max_and_min([5])             # (5, 5)
max_and_min([-4, -8])        # (-4, -8)
```

From the pair, MAX - MIN is `largest - smallest` (11 in the first example) and the sum is `largest + smallest` (7).''',
    starter=r'''def max_and_min(nums):
    """Return (largest, smallest), in one pass."""
    ...''',
    tests=r'''assert max_and_min([3, 9, -2, 7]) == (9, -2)
assert max_and_min([5]) == (5, 5), "one value is both the largest and the smallest"
assert max_and_min([-4, -8]) == (-4, -8), "all negative: the largest is -4, not 0"
assert max_and_min([4, 8]) == (8, 4), "all positive: the smallest is 4, not 0"
assert max_and_min([2, 2, 2]) == (2, 2)
assert max_and_min([10**9, -10**9, 0]) == (10**9, -10**9)
assert max_and_min([1, 2, 3, 4, 5]) == (5, 1)
assert max_and_min([5, 4, 3, 2, 1]) == (5, 1)
big, small = max_and_min([3, 9, -2, 7])
assert big - small == 11 and big + small == 7
nums = [3, 1, 2]
max_and_min(nums)
assert nums == [3, 1, 2], "do not change the input (no sorting it)"
ramp = [(i * 7919) % 100003 - 50000 for i in range(10**5)]
assert max_and_min(ramp) == (max(ramp), min(ramp))''',
    hints=[
        r'''Start both answers from a value that is really in the list: `nums[0]`. Starting from 0 is wrong whenever every value is negative (for the maximum) or positive (for the minimum).''',
        r'''Walk the rest of the list once, updating `largest` when a value is bigger and `smallest` when a value is smaller.''',
        r'''One pass, O(n) time, O(1) extra space. Sorting would also find both, but it is O(n log n) and either changes the list or copies it.''',
    ],
    solution=r'''def max_and_min(nums):
    largest = smallest = nums[0]       # a real value, never 0
    for x in nums[1:]:
        if x > largest:
            largest = x
        elif x < smallest:
            smallest = x
    return largest, smallest''',
    explanation=r'''**The idea.** Carry two running answers through one pass. Both start at `nums[0]`, a value that really is in the list, so they are correct from the first step, whatever the signs. Each later value can raise `largest` or lower `smallest`; it cannot do both unless it equals the first value, so `elif` is safe.

**Complexity.** One pass: O(n) time, O(1) extra space (the slice `nums[1:]` copies the list, which you can avoid by looping over indexes from 1). Python's `max(nums), min(nums)` is two passes and also O(n). Comparing the values in pairs, the smaller of each pair against `smallest` and the larger against `largest`, needs about 3n/2 comparisons instead of 2n: a classic interview follow-up.

**Where it is used.** Range checks on sensor readings, the spread (max - min) of response times in a monitoring window, normalising values to 0..1 with (x - min) / (max - min) in data preparation, and the axis limits of every chart.

**Mistakes to avoid.** Starting `largest = 0` or `smallest = 0`. Sorting the caller's list to read its ends, which changes their data. Using `float('inf')` and forgetting the empty-list case in your own code (here the list is never empty).'''
),
P(
    slug='primal-power', title='Primal Power', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Count the prime values in a list, using a square-root primality test on each and treating 0, 1 and negatives correctly.',
    related=[
        {'slug': 'is-prime', 'why': 'The primality test on its own, up to 10^12.'},
        {'slug': 'count-primes', 'why': 'Counting every prime below n: the sieve beats testing each number.'},
        {'slug': 'fast-power', 'why': 'Another number-theory building block from this track.'},
    ],
    statement=r'''Write `count_primes_in(nums)`. Return how many values in `nums` are **prime**. A prime is a whole number greater than 1 whose only divisors are 1 and itself; 0, 1 and negative numbers are not prime. Repeated values each count.

- `1 <= len(nums) <= 1000`, and each value is between `-10**6` and `10**6`.

**Examples**

```python
count_primes_in([2, 3, 4, 5, 6, 7])   # 4
count_primes_in([1, 0, -7, 9])        # 0
count_primes_in([7, 7, 7])            # 3
```''',
    starter=r'''def count_primes_in(nums):
    """How many values of nums are prime."""
    ...''',
    tests=r'''assert count_primes_in([2, 3, 4, 5, 6, 7]) == 4
assert count_primes_in([1, 0, -7, 9]) == 0, "0, 1 and negative numbers are not prime"
assert count_primes_in([7, 7, 7]) == 3, "repeated values each count"
assert count_primes_in([2]) == 1, "2 is the only even prime"
assert count_primes_in([4, 9, 25, 49]) == 0, "squares of primes are not prime: test d * d <= n"
assert count_primes_in([97, 91, 89]) == 2, "91 = 7 * 13"
assert count_primes_in([-2, -3, 2, 3]) == 2
assert count_primes_in([999983, 999981]) == 1, "999983 is the largest prime below 10**6"
assert count_primes_in([1000000, 999999]) == 0
assert count_primes_in([961, 841, 529]) == 0, "31 * 31, 29 * 29, 23 * 23"
nums = [3, 4, 5]
assert count_primes_in(nums) == 2 and nums == [3, 4, 5]
many = [999983] * 1000
assert count_primes_in(many) == 1000, "1000 tests of a large prime: stop at the square root"
mixed = list(range(-500, 500))
assert count_primes_in(mixed) == 95, "95 primes below 500"''',
    hints=[
        r'''Write a helper `is_prime(x)`. Anything below 2 is not prime.''',
        r'''If x has a divisor other than 1 and x, it has one no bigger than √x: divisors come in pairs d × (x / d), and one of each pair is at most √x. So test d = 2, 3, 4, ... while `d * d <= x`.''',
        r'''Count the values for which `is_prime` is true. Each test is O(√v), at most 1,000 steps for values up to 10⁶, so the whole list costs at most about 10⁶ steps.''',
    ],
    solution=r'''def is_prime(x):
    if x < 2:
        return False                   # 0, 1 and negatives
    d = 2
    while d * d <= x:                  # a divisor <= sqrt(x) exists?
        if x % d == 0:
            return False
        d += 1
    return True


def count_primes_in(nums):
    return sum(1 for x in nums if is_prime(x))''',
    explanation=r'''**The idea.** Test each value on its own. A number below 2 is not prime. Otherwise, try divisors from 2 while `d * d <= x`: if x had a divisor bigger than √x, its partner x / d would be smaller than √x and would have been found already. No divisor found means prime.

**Complexity.** Each test is O(√v) for a value v: up to 1,000 steps for values near 10⁶. For n values that is O(n √v), about 10⁶ steps here. When there are many values up to a known limit, a **sieve of Eratosthenes** marks every prime up to the limit once, in O(V log log V), after which each check is O(1): see Count Primes.

**Where it is used.** Primality checks guard hash table sizes (some implementations prefer prime capacities), the parameters of cryptographic keys (with much faster probabilistic tests for huge numbers), and many interview warm-ups.

**Mistakes to avoid.** Treating 1 as prime. Stopping at `d * d < x`, which misses perfect squares such as 9 and 25. Taking the absolute value of negative numbers. Testing up to x itself: correct but O(v), a million steps for each large prime.'''
),
P(
    slug='fizzbuzz', title='FizzBuzz', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='Build the classic FizzBuzz list from 1 to n, checking the both-divisible case first.',
    related=[
        {'slug': 'primal-power', 'why': 'Another check that uses the remainder operator on every value.'},
        {'slug': 'copy-the-array', 'why': 'Another new list built in one pass.'},
        {'slug': 'is-prime', 'why': 'Divisibility again, tested more cleverly.'},
    ],
    statement=r'''Write `fizzbuzz(n)`. Return a list of `n` strings for the numbers 1 to `n`, in order:

- `"FizzBuzz"` if the number is divisible by both 3 and 5
- `"Fizz"` if it is divisible by 3 only
- `"Buzz"` if it is divisible by 5 only
- otherwise the number itself, **as a string**

`1 <= n <= 10**5`.

**Examples**

```python
fizzbuzz(5)
# ["1", "2", "Fizz", "4", "Buzz"]
fizzbuzz(15)[-1]   # "FizzBuzz"
```''',
    starter=r'''def fizzbuzz(n):
    """Strings for 1..n: Fizz, Buzz, FizzBuzz or the number."""
    ...''',
    tests=r'''assert fizzbuzz(5) == ["1", "2", "Fizz", "4", "Buzz"]
assert fizzbuzz(1) == ["1"], "the list starts at 1, not 0"
assert fizzbuzz(3) == ["1", "2", "Fizz"]
assert fizzbuzz(15) == ["1", "2", "Fizz", "4", "Buzz", "Fizz", "7", "8", "Fizz", "Buzz", "11", "Fizz", "13", "14", "FizzBuzz"], "check 15 before 3 and 5"
assert fizzbuzz(16)[-1] == "16", "numbers are strings: '16', not 16"
assert all(isinstance(s, str) for s in fizzbuzz(30)), "every item is a string"
assert fizzbuzz(30)[29] == "FizzBuzz" and fizzbuzz(30)[24] == "Buzz" and fizzbuzz(30)[26] == "Fizz"
big = fizzbuzz(10**5)
assert len(big) == 10**5, "exactly n items"
assert big.count("FizzBuzz") == 6666 and big.count("Fizz") == 26667 and big.count("Buzz") == 13334
assert big[-1] == "Buzz" and big[99998] == "Fizz" and big[99996] == "99997"''',
    hints=[
        r'''Loop i from 1 to n **inclusive**: `range(1, n + 1)`.''',
        r'''Check divisibility by 15 (both 3 and 5) **first**. If you check 3 first, 15 is caught as "Fizz" and never reaches the "FizzBuzz" branch.''',
        r'''Otherwise append `str(i)`. The list has exactly n items: O(n) time, and the list is the output.''',
    ],
    solution=r'''def fizzbuzz(n):
    out = []
    for i in range(1, n + 1):
        if i % 15 == 0:                # both 3 and 5: check it first
            out.append("FizzBuzz")
        elif i % 3 == 0:
            out.append("Fizz")
        elif i % 5 == 0:
            out.append("Buzz")
        else:
            out.append(str(i))
    return out''',
    explanation=r'''**The idea.** One pass over 1 to n, with the conditions in the right order: the most specific one, divisible by 15, first. A number divisible by both 3 and 5 is divisible by 15, because 3 and 5 share no factor.

**Complexity.** O(n) time, and the n strings are the output. Building the list with `append` is O(1) amortised per item, as lecture 8 showed; `[None] * n` filled by index is the same O(n).

**Where it is used.** FizzBuzz is famous as a screening question: it tests loops, the remainder operator and the order of conditions, the same ingredients as feature-flag rules and pricing rules where the most specific rule must win.

**Mistakes to avoid.** Checking 3 before 15. Starting at 0 (0 is divisible by everything) or stopping at n - 1. Appending the number instead of its string. Writing `i % 3 == 0 and i % 5 == 0` correctly but after the single checks, where it can never be reached.'''
),
P(
    slug='rotate-and-query', title='Rotate and Query', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Process 200,000 rotations and reads on a large list by tracking one offset instead of moving any items (online assessment).',
    related=[
        {'slug': 'multiple-left-rotations-of-the-array', 'why': 'Building each rotated list: fine when the lists are small.'},
        {'slug': 'rotate-array', 'why': 'Rotating in place, when you do need the items moved.'},
        {'slug': 'search-in-rotated-sorted-array', 'why': 'Reading a rotated list through index arithmetic, with binary search.'},
        {'slug': 'remove-adjacent-pairs', 'why': 'The other online-assessment problem of this track: a large input that punishes repeated copying.'},
    ],
    statement=r'''You get a list `nums` and a list of operations `ops`, each a pair:

- `("L", k)`: rotate the list **left** by k places
- `("R", k)`: rotate it **right** by k places
- `("Q", i)`: ask for the value now at index i

Write `rotate_and_query(nums, ops)`. Return the answers to the `"Q"` operations, in order.

- `1 <= len(nums) <= 2 * 10**5` and `1 <= len(ops) <= 2 * 10**5`.
- `0 <= k <= 10**18` and `0 <= i < len(nums)`.
- An online-assessment problem: the large tests have 200,000 items and 200,000 operations. Moving the items on every rotation runs out of time.

**Examples**

```python
nums = [10, 20, 30, 40, 50]
ops = [("Q", 0), ("L", 2), ("Q", 0),
       ("R", 3), ("Q", 4)]
rotate_and_query(nums, ops)
# [10, 30, 40]
```

After `("L", 2)` the list reads `[30, 40, 50, 10, 20]`; after `("R", 3)` it reads `[50, 10, 20, 30, 40]`.''',
    starter=r'''def rotate_and_query(nums, ops):
    """Answers to the ("Q", i) operations, in order."""
    ...''',
    tests=r'''assert rotate_and_query([10, 20, 30, 40, 50], [("Q", 0), ("L", 2), ("Q", 0), ("R", 3), ("Q", 4)]) == [10, 30, 40]
assert rotate_and_query([1, 2, 3], [("Q", 0), ("Q", 1), ("Q", 2)]) == [1, 2, 3], "no rotation: the list as it is"
assert rotate_and_query([1, 2, 3, 4], [("L", 1), ("Q", 0), ("Q", 3)]) == [2, 1], "left by 1: [2, 3, 4, 1]"
assert rotate_and_query([1, 2, 3, 4], [("R", 1), ("Q", 0), ("Q", 1)]) == [4, 1], "right by 1: [4, 1, 2, 3]"
assert rotate_and_query([1, 2, 3, 4], [("L", 3), ("R", 3), ("Q", 0)]) == [1], "left then right by the same amount cancel"
assert rotate_and_query([1, 2, 3, 4, 5], [("R", 2), ("R", 4), ("Q", 0)]) == [5], "right by 6 on 5 items is right by 1"
assert rotate_and_query([5, 6, 7], [("L", 10**18), ("Q", 0)]) == [6], "10**18 % 3 = 1"
assert rotate_and_query([5, 6, 7], [("R", 10**18 + 1), ("Q", 0)]) == [6], "right by (10**18 + 1) % 3 = 2: [6, 7, 5]"
assert rotate_and_query([9], [("L", 4), ("R", 7), ("Q", 0)]) == [9]
assert rotate_and_query([1, 2], [("L", 1)]) == [], "no queries, no answers"
nums = [1, 2, 3, 4]
rotate_and_query(nums, [("L", 1), ("Q", 0)])
assert nums == [1, 2, 3, 4], "reading does not need the list changed"
n = 2 * 10**5
big = list(range(n))
ops, shift, want = [], 0, []
for t in range(10**5):
    k = (t * 7919 + 13) % (3 * n)
    if t % 2 == 0:
        ops.append(("L", k)); shift += k
    else:
        ops.append(("R", k)); shift -= k
    i = (t * 104729) % n
    ops.append(("Q", i)); want.append((i + shift) % n)
assert rotate_and_query(big, ops) == want, "200,000 operations on 200,000 items: keep an offset, do not move items"''',
    hints=[
        r'''You never need the rotated list itself, only single values from it. After rotating left by s in total, index i holds the item that was at `(i + s) % n`.''',
        r'''Keep one number, `shift`: add k for `"L"`, subtract k for `"R"`, and reduce it with `% n`. Python's `%` always returns a value from 0 to n - 1, even for negative numbers.''',
        r'''Each operation is then O(1): a rotation changes `shift`, a query reads `nums[(i + shift) % n]`. Total O(n + q) time and O(1) extra space besides the answers; moving the items would be O(n) per rotation, about 2 × 10¹⁰ steps here.''',
    ],
    solution=r'''def rotate_and_query(nums, ops):
    n = len(nums)
    shift = 0                          # total left rotation, mod n
    out = []
    for op, x in ops:
        if op == "L":
            shift = (shift + x) % n
        elif op == "R":
            shift = (shift - x) % n    # Python's % is never negative
        else:                          # "Q": read through the offset
            out.append(nums[(x + shift) % n])
    return out''',
    explanation=r'''**The idea.** A rotation does not change any value, only where you start reading. So do not move anything: keep the total left rotation `shift`, reduced mod n. A left rotation adds k, a right rotation subtracts k, and the value now at index i is the one stored at `(i + shift) % n`. The list itself is never touched.

**Complexity.** O(1) per operation, O(n + q) in total with q operations, and O(1) extra space besides the answers. Rotating the list for real, with slicing or three reversals, is O(n) per rotation: 10⁵ rotations × 2 × 10⁵ items = 2 × 10¹⁰ item moves, which is what the large test is built to catch.

**Where it is used.** This is how a **ring buffer** works: a fixed block of memory and a moving start index, behind Linux pipes, audio buffers, network card queues and Python's `deque(maxlen=N)`. Circular schedules and "whose turn is it after k rounds" are the same arithmetic.

**Mistakes to avoid.** Rotating the list on every operation. Reading `nums[(i - shift) % n]`, which rotates the wrong way. In JavaScript, Java or C++, writing `(shift - k) % n` and getting a negative index: use `((x % n) + n) % n` there. Letting `shift` grow without the `% n` in a fixed-width integer language, where it can overflow.'''
),
]
