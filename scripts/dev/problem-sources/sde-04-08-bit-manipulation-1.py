# SDE Program, track 04, lecture 38 (Bit Manipulation 1). The problem map sets seven coding problems for this lecture's day (Day 39): Single Number, Single Number II, Number of 1 Bits and Add Binary
# Strings are on the site already. Three are built here from the map's one-line descriptions: Interesting Array (a list reduced by XOR moves: only the XOR of the whole list matters), Min XOR value
# (the smallest XOR of a pair is between neighbours of the sorted list) and Different Bits Sum Pairwise (the bits that differ over all ordered pairs, by bit position, modulo 10^9 + 7).
# Every answer is checked against a slow version that tries everything on small inputs; the big inputs have answers that are worked out another way.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-04-08-bit-manipulation-1.py
LECTURE = 'sde-program/04-advanced-dsa-1/08-bit-manipulation-1/README.md'

PROBLEMS = [
P(
    slug='interesting-array', title='Interesting Array', topic='math-and-bits', difficulty='beginner', module=LECTURE,
    description='A move replaces two items of a list by their XOR; decide whether the moves can leave the single item 0. The XOR of the whole list never changes, so only that matters.',
    related=[
        {'slug': 'single-number', 'why': 'Another list that XOR cancels down to one value.'},
        {'slug': 'pairs-with-given-xor', 'why': 'Another question about the XOR of pairs of a list.'},
        {'slug': 'xor-of-all-subarrays', 'why': 'XOR over many parts of a list, answered by parity.'},
    ],
    statement=r'''Write `can_reach_zero(nums)`. `nums` is a list of non-negative whole numbers. One **move** picks any two items, removes both from the list and puts their **XOR** in their place, so the list becomes one item shorter. The moves may be made in any order, until one item is left. Return `True` if the moves can leave the single item **0**, and `False` if they cannot.

- `1 <= len(nums) <= 10**5` and `0 <= nums[i] <= 10**9`.
- A list of one item is already finished: it is `True` only for `[0]`.
- Trying every order of moves visits as many lists as the Bell number (115,975 for 10 items). Think about what a move cannot change.

**Examples**

```python
can_reach_zero([1, 2, 3])    # True    (1 ^ 2 = 3, then 3 ^ 3 = 0)
can_reach_zero([1, 2, 4])    # False   (the last item is always 7)
can_reach_zero([0])          # True
can_reach_zero([5])          # False
```''',
    starter=r'''def can_reach_zero(nums):
    """True if XOR moves can leave the single item 0."""
    ...''',
    tests=r'''assert can_reach_zero([1, 2, 3]) == True
assert can_reach_zero([1, 2, 4]) == False
assert can_reach_zero([0]) == True
assert can_reach_zero([5]) == False
assert can_reach_zero([6, 6]) == True
assert can_reach_zero([6, 7]) == False
assert can_reach_zero([3, 5, 6]) == True
assert can_reach_zero([3, 5, 7]) == False
assert can_reach_zero([0, 0, 0]) == True
assert can_reach_zero([10**9, 10**9]) == True
assert can_reach_zero([10**9, 10**9, 1]) == False
assert can_reach_zero([1, 1, 1]) == False, "three copies leave one 1"
assert can_reach_zero([2, 4, 6]) == True

def search(nums):
    seen = set()
    stack = [tuple(sorted(nums))]
    while stack:
        state = stack.pop()
        if state in seen:
            continue
        seen.add(state)
        if len(state) == 1:
            if state[0] == 0:
                return True
            continue
        for i in range(len(state)):
            for j in range(i + 1, len(state)):
                rest = [x for k, x in enumerate(state) if k not in (i, j)]
                stack.append(tuple(sorted(rest + [state[i] ^ state[j]])))
    return False

seed = 3
for _ in range(400):
    seed = (seed * 75 + 74) % 65537
    items = []
    for _ in range(1 + seed % 7):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 8)
    assert can_reach_zero(items) == search(items), f"{items}"

n = 100000
assert can_reach_zero([7] * n) == (n % 2 == 0), "100,000 equal items: an even number of 7s"
assert can_reach_zero([7] * (n - 1)) == False
assert can_reach_zero(list(range(1, n))) == True, "1 ^ 2 ^ ... ^ 99999 is 0, because 99999 leaves the remainder 3 when divided by 4"
assert can_reach_zero(list(range(1, n + 1))) == False, "1 ^ 2 ^ ... ^ 100000 is 100000"
assert can_reach_zero(list(range(n)) + [0]) == can_reach_zero(list(range(n)))
assert can_reach_zero([3] * (n // 2) + [5] * (n // 2) + [6] * 2) == True''',
    solution=r'''def can_reach_zero(nums):
    total = 0
    for x in nums:
        total ^= x
    return total == 0''',
    explanation=r'''**The idea.** A move replaces `x` and `y` by `x ^ y`. The XOR of the whole list is `x ^ y ^ (the rest)` before the move and `(x ^ y) ^ (the rest)` after it: **the same**, because XOR is associative. A quantity that no move can change is an **invariant**. At the end the list has one item, so that item is the XOR of the original list, **whatever order the moves are made in**.

**So the answer is yes exactly when the XOR of the list is 0.** One pass, one number of memory.

**The search is hopeless.** Trying every pair, then every pair of the shorter list, and so on, visits as many different lists as there are ways to split the items into groups (each group's XOR being one item): the Bell numbers, 115,975 for 10 items and over 5 × 10¹³ for 20.

**Checking it.** The tests compare with that search (remembering the lists already seen) for 400 random lists of up to 7 items, and use large lists with known XORs: 100,000 equal items (the XOR is 0 exactly when the count is even), and `1, 2, ..., n` (whose XOR is 0 when `n` leaves the remainder 3 when divided by 4).

**Complexity.** O(n) time, O(1) memory. Mistakes to avoid: searching, answering `True` for a one-item list that is not 0, and using a sum instead of XOR.''',
    hints=[
        r'''Try [1, 2, 3] and [1, 2, 4] by hand, in every order of moves. What do you notice about the last item of [1, 2, 4]?''',
        r'''A move replaces `x` and `y` by `x ^ y`. Write the XOR of the whole list before and after the move. Does it change?''',
        r'''The last item is the XOR of the original list, whatever the order. Return whether the XOR of all the items is 0.''',
    ],
),
P(
    slug='min-xor-value', title='Min XOR value', topic='math-and-bits', difficulty='intermediate', module=LECTURE,
    description='Find the smallest XOR of any pair in a list: sort it, and the best pair is two neighbours.',
    related=[
        {'slug': 'smallest-xor', 'why': 'Another problem that minimises an XOR, by choosing bits from the top.'},
        {'slug': 'pairs-with-given-xor', 'why': 'Another question about the XOR of pairs.'},
        {'slug': 'single-number-iii', 'why': 'Another problem that splits numbers by a bit where they differ.'},
    ],
    statement=r'''Write `min_xor(nums)`. `nums` is a list of at least two non-negative whole numbers. Return the **smallest value of `a ^ b`** over all pairs of items in **different places** of the list.

- `2 <= len(nums) <= 10**5` and `0 <= nums[i] <= 10**9`.
- Two equal numbers have the XOR 0, the smallest possible.
- Trying every pair is `n * (n - 1) / 2` XORs, about 5 × 10⁹ for the largest list.

**Examples**

```python
min_xor([0, 2, 5, 7])     # 2     (0 ^ 2 and 5 ^ 7)
min_xor([0, 4, 7, 9])     # 3     (4 ^ 7)
min_xor([3, 3])           # 0
min_xor([8, 1, 2, 15, 0]) # 1     (0 ^ 1)
```''',
    starter=r'''def min_xor(nums):
    """The smallest a ^ b over pairs of items in different places."""
    ...''',
    tests=r'''assert min_xor([0, 2, 5, 7]) == 2
assert min_xor([0, 4, 7, 9]) == 3
assert min_xor([3, 3]) == 0
assert min_xor([8, 1, 2, 15, 0]) == 1
assert min_xor([1, 2]) == 3
assert min_xor([12, 4, 8, 9]) == 1
assert min_xor([7, 2, 13, 5]) == 2
assert min_xor([5, 1, 5]) == 0, "a repeated value"
assert min_xor([0, 10**9]) == 10**9
assert min_xor([10**9, 10**9 - 1]) == 10**9 ^ (10**9 - 1)
assert min_xor([2, 3]) == 1
assert min_xor([100, 99, 98]) == 1, "98 ^ 99"

def slow(nums):
    return min(nums[i] ^ nums[j] for i in range(len(nums)) for j in range(i + 1, len(nums)))

seed = 2
for _ in range(600):
    seed = (seed * 75 + 74) % 65537
    items = []
    for _ in range(2 + seed % 9):
        seed = (seed * 75 + 74) % 65537
        items.append(seed % 64)
    assert min_xor(items) == slow(items), f"{items}"

seed = 5
wide = []
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    wide.append(seed * 16411 % 2**30)
assert min_xor(wide) == slow(wide), "500 numbers up to 2**30"
assert min_xor(wide[::-1]) == min_xor(wide), "the order does not matter"

n = 100000
assert min_xor([4 * i for i in range(n)]) == 4, "multiples of 4: the neighbours 4i and 4i + 4"
assert min_xor(list(range(n, 0, -1))) == 1, "consecutive numbers, in reverse"
assert min_xor([2**29 + i * 2**5 for i in range(n // 4)] + [0]) == 2**5, "spaced by 32"
assert min_xor(list(range(0, 2 * n, 2)) + [1]) == 1''',
    solution=r'''def min_xor(nums):
    ordered = sorted(nums)
    best = ordered[0] ^ ordered[1]
    for i in range(1, len(ordered) - 1):
        best = min(best, ordered[i] ^ ordered[i + 1])
    return best''',
    explanation=r'''**The idea.** Read the XOR of two numbers as a number: it is small when they agree in many **high** bits. Take three numbers `a < b < c` and look at the highest bit where `a` and `c` differ: `a` has 0 there, `c` has 1, and above it `a`, `b` and `c` all agree (because `b` lies between them). If `b` has 0 at that bit, then `a ^ b` is below `2^bit` while `a ^ c` is at least `2^bit`. If `b` has 1, then `b ^ c` is below `2^bit`. Either way `a ^ c` is **not** the smallest of the three. So a number between two others always makes a better pair with one of them, and the best pair is two **neighbours** of the sorted list.

**The program.** Sort, and take the minimum XOR over the `n - 1` neighbouring pairs. Equal numbers sit next to each other and give 0.

**Checking it.** The tests compare with trying every pair for 600 random lists of up to 10 numbers below 64, and for 500 numbers up to `2**30`, check that reversing the list changes nothing, and use large lists with known answers: multiples of 4 (the neighbours `4i` and `4i + 4` give 4), consecutive numbers, and numbers spaced by 32.

**Complexity.** O(n log n) time, O(n) memory for the sorted copy. Mistakes to avoid: comparing the neighbours of the unsorted list, skipping equal neighbours, and using it for the **largest** XOR (that needs the highest differing bit, not neighbours).''',
    hints=[
        r'''Find the smallest XOR in [0, 2, 5, 7] by trying every pair. For n = 100,000, how many pairs is that?''',
        r'''The XOR is small when the two numbers agree in many high bits. For three numbers a < b < c, can a ^ c ever be smaller than both a ^ b and b ^ c? Look at the highest bit where a and c differ.''',
        r'''No: so only neighbours in sorted order can be the best pair. Sort, and return the minimum of `nums[i] ^ nums[i + 1]`.''',
    ],
),
P(
    slug='different-bits-sum-pairwise', title='Different Bits Sum Pairwise', topic='math-and-bits', difficulty='intermediate', module=LECTURE,
    description='Sum, over all ordered pairs of a list, the number of bit positions where the two numbers differ, modulo 10^9 + 7: for each bit position it is 2 * ones * zeros.',
    related=[
        {'slug': 'number-of-1-bits', 'why': 'The popcount that the slow way adds up for each pair.'},
        {'slug': 'xor-of-all-subarrays', 'why': 'Another answer found by counting each bit position.'},
        {'slug': 'subarray-or', 'why': 'Another list problem solved one bit position at a time.'},
    ],
    statement=r'''Write `different_bits_sum(nums)`. For two numbers, let `f(a, b)` be the number of bit positions in which `a` and `b` **differ** (in binary, one has a 1 and the other a 0). Return the sum of `f(nums[i], nums[j])` over **all ordered pairs** `(i, j)` with `0 <= i, j < len(nums)`, **modulo `10**9 + 7`**. (A pair with itself adds 0, and `(i, j)` and `(j, i)` are two pairs.)

- `1 <= len(nums) <= 10**5` and `0 <= nums[i] < 2**30`.
- Adding `bin(a ^ b).count("1")` over every pair is `n * n` terms, 10¹⁰ for the largest list.

**Examples**

```python
different_bits_sum([1, 3, 5])      # 8     (the pairs differ in 1, 1 and 2 bits, in both orders)
different_bits_sum([0, 7])         # 6
different_bits_sum([5, 5])         # 0
different_bits_sum([8, 1, 2, 15])  # 30
```''',
    starter=r'''def different_bits_sum(nums):
    """The bits that differ, summed over all ordered pairs, modulo 10**9 + 7."""
    ...''',
    tests=r'''P = 10**9 + 7
assert different_bits_sum([1, 3, 5]) == 8
assert different_bits_sum([0, 7]) == 6
assert different_bits_sum([5, 5]) == 0
assert different_bits_sum([8, 1, 2, 15]) == 30
assert different_bits_sum([6]) == 0, "one number has no pair but itself"
assert different_bits_sum([2, 6]) == 2
assert different_bits_sum([0, 2**30 - 1]) == 2 * 30
assert different_bits_sum([2**29, 0]) == 2, "the top bit position counts"
assert different_bits_sum([0, 1, 2, 3]) == 16
assert different_bits_sum([2**29, 2**29, 0]) == 4

def slow(nums):
    return sum(bin(a ^ b).count("1") for a in nums for b in nums) % P

seed = 6
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    items = []
    for _ in range(1 + seed % 9):
        seed = (seed * 75 + 74) % 65537
        items.append(seed * 16411 % 2**30)
    assert different_bits_sum(items) == slow(items), f"{items}"
seed = 8
wide = []
for _ in range(250):
    seed = (seed * 75 + 74) % 65537
    wide.append(seed * 16411 % 2**30)
assert different_bits_sum(wide) == slow(wide), "250 numbers up to 2**30"
assert different_bits_sum(wide[::-1]) == different_bits_sum(wide), "the order does not matter"

n = 100000
assert different_bits_sum([2**30 - 1, 0] * (n // 2)) == 30 * 2 * (n // 2) * (n // 2) % P, "half all-ones, half zero: every bit position has n/2 of each"
assert different_bits_sum([5] * n) == 0, "100,000 equal numbers"
def ones_below(n, b):
    # how many of 0 .. n - 1 have bit b set: full cycles of 2**(b + 1), then the part of the last one
    return n // 2**(b + 1) * 2**b + max(0, n % 2**(b + 1) - 2**b)

assert different_bits_sum(list(range(n))) == sum(2 * ones_below(n, b) * (n - ones_below(n, b)) for b in range(30)) % P, "0 .. n - 1, counted by cycles of each bit"''',
    solution=r'''MOD = 10**9 + 7

def different_bits_sum(nums):
    n = len(nums)
    total = 0
    for b in range(30):
        ones = sum(1 for x in nums if x >> b & 1)
        total += 2 * ones * (n - ones)
    return total % MOD''',
    explanation=r'''**The idea.** Two numbers differ in a bit position when **exactly one** of them has a 1 there. Look at one position, and let `ones` of the `n` numbers have a 1 there and `zeros = n - ones` have a 0. Every number with a 1 pairs with every number with a 0: `ones * zeros` such pairs, and as **ordered** pairs they come in both orders, so `2 * ones * zeros`. The total is that, added up over the bit positions. No pair is ever looked at.

**Why it matches the slow way.** The slow way adds `popcount(a ^ b)` over every ordered pair (the Hamming distance of two binary strings is the number of ones in their XOR), which is the same count, taken pair by pair instead of position by position.

**The size.** `2 * ones * zeros` reaches 5 × 10⁹ for `n = 100,000`, more than a 32-bit integer holds, and the total over 30 positions reaches 1.5 × 10¹¹, so the remainder is taken at the end (Python's integers do not overflow; in other languages take the remainder at each position).

**Checking it.** The tests compare with adding the popcount of every XOR for 300 random lists of up to 9 numbers and for 250 numbers up to `2**30`, check that reversing the list changes nothing, and use lists with known answers: half all-ones and half zero (every position has `n / 2` of each), equal numbers (0), and `0 .. n - 1` counted position by position another way.

**Complexity.** O(30 n) time, O(1) memory. Mistakes to avoid: counting each pair once when the pairs are ordered, a 32-bit product, and looking at only 29 positions (the bit 29 is the top one).''',
    hints=[
        r'''Find the answer for [1, 3, 5] by hand: how many bits differ for each pair? Count both orders. How many pairs would 100,000 numbers have?''',
        r'''Look at one bit position only. Two numbers differ there exactly when one has a 1 and the other a 0. If `ones` numbers have a 1, how many pairs differ in this position, counting both orders?''',
        r'''For each of the 30 positions, count `ones` and add `2 * ones * (n - ones)`. Take the remainder modulo 10**9 + 7 at the end.''',
    ],
),
]
