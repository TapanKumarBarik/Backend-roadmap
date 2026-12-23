# Day 74. Build with scripts/dev/code-problem-builder.py.
PROBLEMS = [
    P(
        slug='combination-sum-ii',
        title='Combination Sum II',
        topic='graphs-and-backtracking',
        module='sde-program/06-advanced-dsa-3/12-backtracking-1/README.md',
        difficulty='intermediate',
        description='Find all unique combinations summing to a target, using each element at most once.',
        statement=r'''Write `single_use(nums, target)`. Return all distinct combinations summing to target. Use each position at most once. Sort each combination and the outer list lexicographically. Up to 18 positive integers of at most 1000, target from 0 to 10000. For zero return [[]].

**Examples**

```python
single_use([1,1,2,3],3)  # [[1, 2], [3]]
single_use([2,5,2,1,2],5)  # [[1, 2, 2], [5]]
```''',
        starter=r'''def single_use(nums, target):
    ...''',
        tests=r'''assert single_use([1,1,2,3],3) == [[1, 2], [3]]
assert single_use([2,5,2,1,2],5) == [[1, 2, 2], [5]]
assert single_use([1],2) == []
assert single_use([],0) == [[]]
assert single_use([2,2,2],4) == [[2, 2]]
assert single_use([10,1,2,7,6,1,5],8) == [[1, 1, 6], [1, 2, 5], [1, 7], [2, 6]]
assert single_use([4,7],3) == []''',
        solution=r'''def single_use(nums, target):
    a = sorted(nums)
    path, out = [], []
    def visit(start, left):
        if left == 0:
            out.append(path[:])
            return
        for i in range(start, len(a)):
            if a[i] > left:
                break
            if i > start and a[i] == a[i-1]:
                continue
            path.append(a[i])
            visit(i+1, left-a[i])
            path.pop()
    visit(0, target)
    return out''',
        hints=['Sort candidates to bring duplicates together.', 'After choosing i recurse from i+1.', 'Skip an equal predecessor only among siblings.'],
        explanation='Every recursive call owns a suffix. Choosing the first available copy leaves the largest possible suffix for a given value. Later equal choices at the same depth would repeat its results. O(n·2^n) worst-case time, O(n) working space beyond results.',
    ),
    P(
        slug='sixlets',
        title='SIXLETS',
        topic='graphs-and-backtracking',
        module='sde-program/06-advanced-dsa-3/12-backtracking-1/README.md',
        difficulty='beginner',
        description='Count subsequences of size B whose sum is at most 1000.',
        statement=r'''Write `sixlets(nums, b)`. Count subsequences of exactly b positions whose sum is at most 1000. Equal values at different indices count separately. Up to 20 nonnegative integers each at most 5000. 0 ≤ b ≤ 20. The empty subsequence counts for b = 0.

**Examples**

```python
sixlets([500,500,600],2)  # 1
sixlets([1,1,1,1],2)  # 6
```''',
        starter=r'''def sixlets(nums, b):
    ...''',
        tests=r'''assert sixlets([500,500,600],2) == 1
assert sixlets([1,1,1,1],2) == 6
assert sixlets([],0) == 1
assert sixlets([9],2) == 0
assert sixlets([1000,0,0],3) == 1
assert sixlets([1001,2000],1) == 0
assert sixlets([0,0,0],0) == 1
assert sixlets([700,300,200,100],3) == 2''',
        solution=r'''def sixlets(nums, b):
    def count(i, need, budget):
        if budget < 0 or len(nums)-i < need:
            return 0
        if need == 0:
            return 1
        return count(i+1, need-1, budget-nums[i]) + count(i+1, need, budget)
    return count(0, b, 1000)''',
        hints=['At each position choose or skip.', 'Keep the remaining number of picks and budget.', 'Stop when the suffix is too short.'],
        explanation='Every index set makes one sequence of take and skip decisions. Overspending is irreversible because inputs are nonnegative. Returning one immediately when no picks remain avoids counting ignored suffixes repeatedly. O(2^n) time and O(n) stack space.',
    ),
    P(
        slug='number-of-squareful-arrays',
        title='Number of Squareful Arrays',
        topic='graphs-and-backtracking',
        module='sde-program/06-advanced-dsa-3/12-backtracking-1/README.md',
        difficulty='intermediate',
        description='Count permutations where every pair of adjacent elements sums to a perfect square.',
        statement=r'''Write `squareful(nums)`. Count distinct value permutations in which every adjacent sum is a perfect square, including zero. The nonempty list contains at most 9 integers in [0,10^9]. A singleton has one arrangement.

**Examples**

```python
squareful([1,17,8])  # 2
squareful([2,2,2])  # 1
```''',
        starter=r'''def squareful(nums):
    ...''',
        tests=r'''assert squareful([1,17,8]) == 2
assert squareful([2,2,2]) == 1
assert squareful([0,0]) == 1
assert squareful([1]) == 1
assert squareful([1,2,3]) == 0
assert squareful([1,8,8,1]) == 3
assert squareful([0,1,3]) == 2
assert squareful([2,7,2]) == 3''',
        solution=r'''def squareful(nums):
    from collections import Counter
    from math import isqrt
    counts = Counter(nums)
    def visit(last, left):
        if not left:
            return 1
        ways = 0
        for x in counts:
            if not counts[x]:
                continue
            if last is not None:
                total = x + last
                if isqrt(total)**2 != total:
                    continue
            counts[x] -= 1
            ways += visit(x, left-1)
            counts[x] += 1
        return ways
    return visit(None, len(nums))''',
        hints=['Remember the last chosen value.', 'Use a frequency per value, so identical copies make one branch.', 'Verify a square by squaring the integer square root.'],
        explanation='Only the new adjacent pair changes on extension. Iterate distinct remaining values and restore each frequency on return. A full path is a unique value sequence. Worst-case O(n·n!) time with O(n) working space.',
    ),
    P(
        slug='letter-phone',
        title='Letter Phone',
        topic='graphs-and-backtracking',
        module='sde-program/06-advanced-dsa-3/12-backtracking-1/README.md',
        difficulty='intermediate',
        description="Return all letter combinations a phone number's digits could represent.",
        statement=r'''Write `phone_words(digits)`. Return all possible strings in lexicographic order. Digits 2 through 9 map respectively to abc, def, ghi, jkl, mno, pqrs, tuv and wxyz. Keep 0 and 1 literally. Up to 7 digits. Return [] for empty input.

**Examples**

```python
phone_words('23')  # ['ad', 'ae', 'af', 'bd', 'be', 'bf', 'cd', 'ce', 'cf']
phone_words('10')  # ['10']
```''',
        starter=r'''def phone_words(digits):
    ...''',
        tests=r'''assert phone_words('23') == ['ad', 'ae', 'af', 'bd', 'be', 'bf', 'cd', 'ce', 'cf']
assert phone_words('10') == ['10']
assert phone_words('') == []
assert phone_words('7') == ['p', 'q', 'r', 's']
assert phone_words('09') == ['0w', '0x', '0y', '0z']
assert phone_words('201') == ['a01', 'b01', 'c01']
assert phone_words('79') == ['pw', 'px', 'py', 'pz', 'qw', 'qx', 'qy', 'qz', 'rw', 'rx', 'ry', 'rz', 'sw', 'sx', 'sy', 'sz']
assert phone_words('468') == ['gmt', 'gmu', 'gmv', 'gnt', 'gnu', 'gnv', 'got', 'gou', 'gov', 'hmt', 'hmu', 'hmv', 'hnt', 'hnu', 'hnv', 'hot', 'hou', 'hov', 'imt', 'imu', 'imv', 'int', 'inu', 'inv', 'iot', 'iou', 'iov']''',
        solution=r'''def phone_words(digits):
    letters = ["0", "1", "abc", "def", "ghi", "jkl", "mno", "pqrs", "tuv", "wxyz"]
    if not digits:
        return []
    out, path = [], []
    def visit(i):
        if i == len(digits):
            out.append(''.join(path))
            return
        for ch in letters[int(digits[i])]:
            path.append(ch)
            visit(i+1)
            path.pop()
    visit(0)
    return out''',
        hints=['Each level corresponds to one digit.', 'Try its letters in order.', 'Append a complete string only after the final digit.'],
        explanation='The choices form a Cartesian product. Increasing letter order gives lexicographic output because all strings have equal length. For P emitted strings of length n the cost is O(nP), with O(n) path storage.',
    ),
]
