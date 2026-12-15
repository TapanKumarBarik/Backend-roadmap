# SDE Program, track 04, lecture 32 (Arrays 2). The problem map sets five coding problems for this lecture's day (Day 33): Equilibrium index of an array, Continuous Sum Query and Max Sum
# Contiguous Subarray are on the site already (from the lectures on prefix sums and subarrays). Two are built here from the map's one-line descriptions: Flip (flip one stretch of a binary
# string to get the most ones; the answer is the stretch with the smallest L, then the smallest R) and Pick from both sides! (exactly B items from the two ends with the largest sum).
# Every answer is checked against a slow version that tries everything on small inputs; the big inputs have answers that can be worked out by hand.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-04-02-arrays-2.py
LECTURE = 'sde-program/04-advanced-dsa-1/02-arrays-2/README.md'

PROBLEMS = [
P(
    slug='flip', title='Flip', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Flip one stretch of a binary string so that it has as many 1s as possible: a 0 gains one and a 1 loses one, so the best stretch to flip is the one with the largest sum.',
    related=[
        {'slug': 'max-sum-contiguous-subarray', 'why': 'The best-sum stretch that a flip turns into, once 0 counts +1 and 1 counts -1.'},
        {'slug': 'length-of-longest-consecutive-ones', 'why': 'Another best stretch of a binary string.'},
        {'slug': 'best-time-to-buy-and-sell-stock', 'why': 'Another best later-minus-earlier, found by carrying one value.'},
    ],
    statement=r'''You are given a string `bits` of the characters `'0'` and `'1'`. You may choose **one stretch** of it (consecutive characters) and **flip** it: every `'0'` in the stretch becomes `'1'` and every `'1'` becomes `'0'`. Write `flip(bits)`, which returns the stretch to flip so that the string has the **most** `'1'`s afterwards, as `[L, R]`: the positions of its first and last character, **numbered from 1**.

- If several stretches give the same most 1s, return the one with the **smallest L**, and if there are still several, the one with the smallest R.
- If no flip gives **more** 1s than the string already has (it has no `'0'`), return `[]`.
- `1 <= len(bits) <= 10**5`.
- The large tests have 100,000 characters: trying every stretch is too slow.

**Examples**

```python
flip("010")        # [1, 1]   ("110" has two 1s; so do "011" and "101", but L = 1 is the smallest)
flip("1101001")    # [3, 6]   ("1110111": six 1s; flipping [5, 6] also gives six, but L = 3 is smaller)
flip("0000")       # [1, 4]
flip("1111")       # []
```''',
    starter=r'''def flip(bits):
    """The stretch [L, R] (from 1) to flip for the most ones: smallest L, then smallest R; [] if it cannot help."""
    ...''',
    tests=r'''assert flip("010") == [1, 1]
assert flip("1101001") == [3, 6], "a tie with [5, 6]: the smaller L"
assert flip("0000") == [1, 4]
assert flip("1111") == []
assert flip("0") == [1, 1]
assert flip("1") == []
assert flip("10") == [2, 2]
assert flip("01") == [1, 1]
assert flip("0110") == [1, 1], "ties with [4, 4]"
assert flip("001") == [1, 2], "flipping both zeros gives three ones"
assert flip("1010") == [2, 2], "ties with [2, 4] and [4, 4]: smallest L, then smallest R"
assert flip("100001") == [2, 5]
assert flip("1" * 10) == []

def flipped(s):
    return "".join("1" if c == "0" else "0" for c in s)

def slow(bits):
    best, answer = bits.count("1"), []
    for lo in range(len(bits)):
        for hi in range(lo, len(bits)):
            after = bits[:lo] + flipped(bits[lo:hi + 1]) + bits[hi + 1:]
            if after.count("1") > best:
                best, answer = after.count("1"), [lo + 1, hi + 1]
    return answer

seed = 6
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    word = ""
    for _ in range(1 + seed % 12):
        seed = (seed * 75 + 74) % 65537
        word += "1" if seed % 5 < 2 else "0"
    assert flip(word) == slow(word), word

assert flip("0" * 100000) == [1, 100000], "all zeros"
assert flip("1" * 100000) == [], "all ones"
assert flip("10" * 50000) == [2, 2], "alternating: every 0 alone, the first one"
assert flip("1" * 50000 + "0" + "1" * 49999) == [50001, 50001], "one zero among ones"
assert flip("0" * 40000 + "1" + "0" * 59999) == [1, 100000], "one 1 among zeros: flip it too"
assert flip("0" * 10 + "1" * 30 + "0" * 25) == [41, 65], "the long run of ones is worth more than the zeros before it"''',
    solution=r'''def flip(bits):
    best = here = 1 if bits[0] == "0" else -1
    lo = hi = start = 0
    for i in range(1, len(bits)):
        gain = 1 if bits[i] == "0" else -1
        if here < 0:
            here, start = gain, i
        else:
            here += gain
        if here > best:
            best, lo, hi = here, start, i
    return [lo + 1, hi + 1] if best > 0 else []''',
    explanation=r'''**The idea.** Flipping a stretch changes the number of 1s by **(the 0s in it) minus (the 1s in it)**: each 0 becomes a 1, each 1 becomes a 0. So give every `'0'` the value `+1` and every `'1'` the value `-1`. The change from flipping a stretch is the **sum** of its values, and the best stretch to flip is the stretch with the **largest sum**: the maximum subarray problem, solved by Kadane's algorithm.

**Whether to flip at all.** The largest sum is the number of 1s gained. If there is a `'0'` anywhere it is at least 1; if there is none, every value is `-1` and the largest sum is `-1`. So `best > 0` is exactly "some flip helps".

**The tie-break.** Kadane's rule with a strict `>` keeps the first stretch found, and a stretch that starts again only when the running sum is negative: together that gives the smallest L, and then the smallest R, which the tests check against a slow version that tries every stretch on 300 random strings.

**Checking it.** The tests cover the cases of the lecture (a tie, all zeros, all ones, alternating, a single 1 among zeros, a long run of 1s that is worth more than the zeros before it) and run 100,000 characters.

**Complexity.** O(n) time, O(1) memory. Mistakes to avoid: giving a `'1'` the value `+1`, returning a stretch when nothing improves, taking the last of equal stretches, and answering with positions numbered from 0.''',
    hints=[
        r'''Work out `1101001` by hand: how many 1s does it have, and what does flipping the stretch from position 5 to 6 do? What does flipping a single `'1'` do?''',
        r'''Flipping a stretch adds one for each `'0'` in it and takes one away for each `'1'`. Write `+1` for a `'0'` and `-1` for a `'1'`: the number of 1s gained is the sum of the stretch.''',
        r'''So the best stretch to flip is the stretch with the largest sum: Kadane's algorithm, with the range. Return `[]` when the best sum is not above 0, and remember that the positions are numbered from 1.''',
    ],
),
P(
    slug='pick-from-both-sides', title='Pick from both sides!', topic='arrays-and-hashing', difficulty='beginner', module=LECTURE,
    description='Take exactly B items from the two ends of a list to get the largest sum: start with all B from the front and move one item at a time to the back, changing the total by two numbers.',
    related=[
        {'slug': 'subarray-with-least-average', 'why': 'A fixed-size window slid along the list, by adding one item and dropping one.'},
        {'slug': 'max-sum-contiguous-subarray', 'why': 'Another best sum, over a stretch in the middle instead of at the ends.'},
        {'slug': 'range-sum-queries', 'why': 'Prefix sums, which give the sum of the middle block that is not taken.'},
    ],
    statement=r'''Write `pick_from_both_sides(a, b)`. You must take **exactly `b` items** from the list `a`, each from either end: after taking an item, the next one may be taken from the front or from the back. Return the **largest possible sum** of the items taken.

- `1 <= b <= len(a) <= 10**5`, and each value is between `-10**9` and `10**9`.
- The items taken are always `k` from the front and `b - k` from the back, for some `k` from 0 to `b`. If `b == len(a)` every item is taken.
- Do not change `a`.
- The large tests have 100,000 items and `b` up to 100,000: adding up every choice from scratch is too slow.

**Examples**

```python
pick_from_both_sides([5, -2, 3, 1, 2], 3)    # 8   (5 from the front, 1 + 2 from the back)
pick_from_both_sides([1, 2], 1)              # 2
pick_from_both_sides([-1, -2, -3], 3)        # -6  (all must be taken)
pick_from_both_sides([2, 3, -5, 4, 1], 2)    # 5   (4 + 1 from the back, or 2 + 3 from the front)
```''',
    starter=r'''def pick_from_both_sides(a, b):
    """The largest sum of exactly b items taken from the two ends of a."""
    ...''',
    tests=r'''assert pick_from_both_sides([5, -2, 3, 1, 2], 3) == 8
assert pick_from_both_sides([1, 2], 1) == 2
assert pick_from_both_sides([-1, -2, -3], 3) == -6, "all negative, all taken"
assert pick_from_both_sides([2, 3, -5, 4, 1], 2) == 5
assert pick_from_both_sides([7], 1) == 7
assert pick_from_both_sides([4, 1, 2, 9], 2) == 13, "one from each end"
assert pick_from_both_sides([2, 9, -4, 1, 7, 3], 4) == 21, "two from each end"
assert pick_from_both_sides([1, 2, 3, 4, 5], 2) == 9, "both from the back"
assert pick_from_both_sides([5, 4, 3, 2, 1], 2) == 9, "both from the front"
assert pick_from_both_sides([3, -10, 4], 2) == 7, "one from each end, the dip is never taken"
assert pick_from_both_sides([1, 2, 3, 4], 4) == 10, "b is the length: everything"
assert pick_from_both_sides([-5, 8, -5], 1) == -5
nums = [5, -2, 3, 1, 2]
copy = list(nums)
pick_from_both_sides(nums, 3)
assert nums == copy, "the input must not change"

def slow(a, b):
    return max(sum(a[:k]) + (sum(a[len(a) - (b - k):]) if b - k else 0) for k in range(b + 1))

seed = 8
for _ in range(300):
    items = []
    seed = (seed * 75 + 74) % 65537
    n = 1 + seed % 12
    for _ in range(n):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 21 - 10)
    seed = (seed * 75 + 74) % 65537
    b = 1 + seed % n
    assert pick_from_both_sides(items, b) == slow(items, b), f"{items}, {b}"

assert pick_from_both_sides([1] * 100000, 50000) == 50000, "100,000 items"
assert pick_from_both_sides(list(range(100000)), 3) == 99999 + 99998 + 99997, "the back is the best"
assert pick_from_both_sides([5] * 30000 + [-10**9] * 40000 + [7] * 30000, 60000) == 30000 * 5 + 30000 * 7, "both ends are good, the middle is never touched"
assert pick_from_both_sides(list(range(100000, 0, -1)), 99999) == 5000050000 - 1, "all but one: leave the smallest, at the end"
assert pick_from_both_sides([10**9] * 100000, 100000) == 10**14, "everything"
assert pick_from_both_sides([-1] * 100000, 1) == -1''',
    solution=r'''def pick_from_both_sides(a, b):
    n = len(a)
    total = sum(a[:b])
    best = total
    for k in range(b - 1, -1, -1):
        total += a[n - (b - k)] - a[k]
        if total > best:
            best = total
    return best''',
    explanation=r'''**The idea.** The items taken are `k` from the front and `b - k` from the back, for some `k` from 0 to `b`, so there are only `b + 1` choices. Adding each up from scratch costs `b` items a choice. But two neighbouring choices differ by **two items**: going from `k` from the front to `k - 1` from the front lets go of the front item `a[k - 1]` and takes one more item from the back, `a[n - (b - k + 1)]`. So the total changes by `a[back] - a[front]`, and one pass of `b` moves visits every choice.

**The same thing from the middle.** The items that are not taken are a block of `n - b` consecutive items in the middle, so the best choice is the total of the list minus the smallest such block; prefix sums give the sum of every block. The two views must agree, and the lecture checks that they do.

**Edge cases.** `b == len(a)`: no moves are needed, the answer is the total. `b = 1`: the larger of the two ends. All values negative: the answer is negative, and `best` must start at the first total and not at 0.

**Checking it.** The tests compare with the slow version on 300 random lists and run 100,000 items in five shapes whose answers are worked out by hand.

**Complexity.** O(b) time after the first sum, O(1) memory. Mistakes to avoid: the back index (`n - (b - k)` when `k` are taken from the front), starting `best` at 0, and leaving out the two extremes (all from the front, all from the back).''',
    hints=[
        r'''Work out `[5, -2, 3, 1, 2]` with `b = 3` by hand: list every way to take 3 items from the two ends (k from the front, 3 - k from the back) and add each up.''',
        r'''Compare two neighbouring ways: 2 from the front and 1 from the back, against 1 from the front and 2 from the back. Which items are the same, and which two differ?''',
        r'''Start with all `b` items from the front. Then, for each move, let go of the last front item taken and take the next item from the back: `total += a[back] - a[front]`. Keep the best total seen, including the first.''',
    ],
),
]
