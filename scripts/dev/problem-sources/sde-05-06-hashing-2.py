# SDE Program, track 05, lecture 50 (Hashing 2). The problem map sets six coding problems for this lecture's day (Day 51). Two are on the site already and were taught earlier: Common Elements (lecture 19) and
# Replicating Substring (lecture 27). Four are built here from the map's one-line descriptions: Count Right Triangles (the triangles have legs parallel to the axes), Count Rectangles (sides parallel to the axes),
# Points on same line, and Compare Sorted Subarrays (two runs are equal when sorted). Every answer is checked against a slow version that tries everything on small inputs; the big inputs have answers that are worked out another way.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/sde-05-06-hashing-2.py
LECTURE = 'sde-program/05-advanced-dsa-2/06-hashing-2/README.md'

PROBLEMS = [
P(
    slug='count-right-triangles', title='Count Right Triangles', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Count the right triangles with legs parallel to the axes that three of the given points make: the corner is a point with another point in its row and another in its column.',
    related=[
        {'slug': 'count-rectangles', 'why': 'The same points, with four corners: the key is a pair of heights shared by two columns.'},
        {'slug': 'points-on-same-line', 'why': 'Another question about points that a table of keys answers.'},
        {'slug': 'pairs-with-given-xor', 'why': 'Counting by solving for the partner, as here: the other two points are chosen by their row and column.'},
    ],
    statement=r'''Write `count_right_triangles(points)`. `points` is a list of **different** points `(x, y)`. Return how many **right triangles with two sides parallel to the axes** three of the points make: one point is the corner, with one of the other two in the same row (same `y`) and the other in the same column (same `x`).

- `0 <= len(points) <= 10**5` and `-10**9 <= x, y <= 10**9`. All the points are different.
- Triangles are counted as sets of three points: the same three points are one triangle.
- Trying every three points takes about 1.7 * 10**14 looks for the largest test. Aim for O(n).

**Examples**

```python
count_right_triangles([(1, 1), (1, 4), (5, 1)])         # 1
count_right_triangles([(1, 1), (1, 4), (5, 1), (5, 4)]) # 4
count_right_triangles([(0, 0), (1, 1), (2, 2)])         # 0
```''',
    starter=r'''def count_right_triangles(points):
    """The number of right triangles with legs parallel to the axes."""
    ...''',
    tests=r'''assert count_right_triangles([(1, 1), (1, 4), (5, 1)]) == 1
assert count_right_triangles([(1, 1), (1, 4), (5, 1), (5, 4)]) == 4
assert count_right_triangles([(0, 0), (1, 1), (2, 2)]) == 0
assert count_right_triangles([]) == 0
assert count_right_triangles([(3, 3)]) == 0
assert count_right_triangles([(0, 0), (0, 1), (0, 2)]) == 0, "three points in one column are not a triangle"
assert count_right_triangles([(0, 0), (1, 0), (2, 0)]) == 0
assert count_right_triangles([(0, 0), (0, 5), (7, 0), (7, 9)]) == 2, "two corners: (0, 0) and (7, 0)"
assert count_right_triangles([(-10**9, -10**9), (-10**9, 10**9), (10**9, -10**9)]) == 1


def slow(points):
    def corner(p, a, b):
        first = a[1] == p[1] and b[0] == p[0]
        return first or (b[1] == p[1] and a[0] == p[0])

    n = len(points)
    count = 0
    for i in range(n):
        for j in range(i + 1, n):
            for k in range(j + 1, n):
                a, b, c = points[i], points[j], points[k]
                if corner(a, b, c) or corner(b, a, c) or corner(c, a, b):
                    count += 1
    return count


seed = 5
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    want = seed % 15
    seen = set()
    points = []
    while len(points) < want:
        seed = (seed * 75 + 74) % 65537
        p = (seed % 5 - 2, (seed // 5) % 5 - 2)
        if p not in seen:
            seen.add(p)
            points.append(p)
    assert count_right_triangles(points) == slow(points), f"{points}"

# one row and one column that cross at the corner (0, 0)
cross = [(i, 0) for i in range(50000)] + [(0, j) for j in range(1, 50000)]
assert count_right_triangles(cross) == 49999 * 49999
# a full 300 x 300 grid: every point is the corner of 299 * 299 triangles
grid = [(i, j) for i in range(300) for j in range(300)]
assert count_right_triangles(grid) == 90000 * 299 * 299
assert count_right_triangles([(i, i) for i in range(100000)]) == 0''',
    solution=r'''def count_right_triangles(points):
    in_row = {}
    in_col = {}
    for x, y in points:
        in_row[y] = in_row.get(y, 0) + 1
        in_col[x] = in_col.get(x, 0) + 1
    total = 0
    for x, y in points:
        total += (in_row[y] - 1) * (in_col[x] - 1)
    return total''',
    explanation=r'''**The idea.** A right triangle with legs parallel to the axes has exactly one **corner**: the point where the two legs meet. The other two points are any point in the corner's **row** and any point in its **column**. So a point `p` is the corner of `(points in its row - 1) * (points in its column - 1)` triangles, and the whole answer is the sum over all points. The triangle is counted once, at its corner, so nothing is counted twice.

**The tables.** One pass counts how many points are in each row (keyed by `y`) and in each column (keyed by `x`); a second pass adds the product for every point. Only the counts matter, not which points.

**Checking it.** The tests compare with trying every three points (on 300 random sets of up to 14 points), and use sets of 100,000 points whose answer is known: a row and a column that cross give `49999 * 49999`, and a full 300 x 300 grid gives `90000 * 299 * 299`.

**Complexity.** O(n) time and memory. Mistakes to avoid: forgetting that the corner itself is in its row and its column (the `- 1`), adding the two counts instead of multiplying, and keying the rows by `x`.''',
    hints=[
        r'''Every right triangle with legs parallel to the axes has one corner. Which two points are the other corners?''',
        r'''Fix the corner `p`. How many points can be the one in its row? How many the one in its column? How many triangles does `p` make?''',
        r'''Count the points of each row and of each column in two dictionaries, then add `(row count - 1) * (column count - 1)` for every point.''',
    ],
),
P(
    slug='count-rectangles', title='Count Rectangles', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Count the rectangles with sides parallel to the axes that four of the given points make: group the points by column, and a pair of heights shared by k columns makes k * (k - 1) / 2 rectangles.',
    related=[
        {'slug': 'count-right-triangles', 'why': 'The same points with three corners: rows and columns counted in two tables.'},
        {'slug': 'another-count-rectangles', 'why': 'Rectangles of a different kind: pairs of lengths and widths under a limit.'},
        {'slug': 'anagram-pairs', 'why': 'Another count of pairs by a shared key.'},
    ],
    statement=r'''Write `count_rectangles(points)`. `points` is a list of **different** points `(x, y)`. Return how many **rectangles with sides parallel to the axes** have all four corners in `points`.

- `0 <= len(points) <= 1000` and `-10**9 <= x, y <= 10**9`. All the points are different.
- A rectangle has a positive width and a positive height. Rectangles are counted as sets of four corners.
- Trying every four points takes about 4 * 10**10 looks for the largest test. Aim for O(n²).

**Examples**

```python
count_rectangles([(1, 1), (1, 4), (5, 1), (5, 4)])           # 1
count_rectangles([(1, 1), (1, 4), (5, 1), (5, 4), (3, 3)])   # 1
count_rectangles([(0, 0), (1, 1), (2, 2), (3, 3)])           # 0
```''',
    starter=r'''def count_rectangles(points):
    """The number of axis-parallel rectangles with all four corners in points."""
    ...''',
    tests=r'''assert count_rectangles([(1, 1), (1, 4), (5, 1), (5, 4)]) == 1
assert count_rectangles([(1, 1), (1, 4), (5, 1), (5, 4), (3, 3)]) == 1
assert count_rectangles([(0, 0), (1, 1), (2, 2), (3, 3)]) == 0
assert count_rectangles([]) == 0
assert count_rectangles([(0, 0)]) == 0
assert count_rectangles([(0, 0), (0, 1), (0, 2), (0, 3)]) == 0, "one column"
assert count_rectangles([(0, 0), (1, 0), (2, 0), (3, 0)]) == 0, "one row"
assert count_rectangles([(0, 0), (0, 1), (1, 0), (1, 1), (2, 0), (2, 1)]) == 3
assert count_rectangles([(0, 1), (0, 0), (1, 0), (1, 1)]) == 1, "a column that is not in order"
assert count_rectangles([(-10**9, -10**9), (-10**9, 10**9), (10**9, -10**9), (10**9, 10**9)]) == 1


def slow(points):
    n = len(points)
    count = 0
    for i in range(n):
        for j in range(i + 1, n):
            for k in range(j + 1, n):
                for m in range(k + 1, n):
                    four = [points[i], points[j], points[k], points[m]]
                    if len({p[0] for p in four}) == 2 and len({p[1] for p in four}) == 2:
                        count += 1
    return count


seed = 5
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    want = seed % 15
    seen = set()
    points = []
    while len(points) < want:
        seed = (seed * 75 + 74) % 65537
        p = (seed % 4 - 1, (seed // 4) % 4 - 1)
        if p not in seen:
            seen.add(p)
            points.append(p)
    assert count_rectangles(points) == slow(points), f"{points}"

# 5 columns that all have the heights 0 to 199: C(200, 2) pairs shared by 5 columns, 10 rectangles each
assert count_rectangles([(i % 5, i // 5) for i in range(1000)]) == 199000
# 500 columns of two points at the same two heights: C(500, 2)
assert count_rectangles([(i // 2, i % 2) for i in range(1000)]) == 124750
# a full 25 x 40 grid: C(25, 2) * C(40, 2)
assert count_rectangles([(i, j) for i in range(25) for j in range(40)]) == 300 * 780
assert count_rectangles([(i, i) for i in range(1000)]) == 0''',
    solution=r'''def count_rectangles(points):
    column = {}
    for x, y in points:
        column.setdefault(x, []).append(y)
    seen = {}
    total = 0
    for ys in column.values():
        ys.sort()
        for a in range(len(ys)):
            for b in range(a + 1, len(ys)):
                key = (ys[a], ys[b])
                total += seen.get(key, 0)
                seen[key] = seen.get(key, 0) + 1
    return total''',
    explanation=r'''**The idea.** Two corners of a rectangle that are in the same column are a **pair of heights** `(y1, y2)`. A rectangle is exactly two different columns that both contain the same pair. So group the points by column, take every pair of heights in a column (sorted, so that `(y1, y2)` is always written the same way), and count in a table how many columns have each pair. If `k` columns share a pair, they make `k * (k - 1) / 2` rectangles.

**Counting as you go.** Instead of adding `k * (k - 1) / 2` at the end, add the number of columns that already had the pair **before** the current one is counted: the first column adds 0, the second adds 1, the third adds 2, which is the same total.

**Checking it.** The tests compare with trying every four points (300 random sets of up to 14 points), and use big sets with known answers: five columns with the same 200 heights give `5 choose 2` times `200 choose 2`; a full 25 x 40 grid gives `C(25, 2) * C(40, 2)`.

**Complexity.** O(sum of c² over the columns), at most O(n²). Mistakes to avoid: not sorting the heights of a column (the pair `(3, 1)` and `(1, 3)` would differ), counting a column against itself, and adding one per shared pair instead of the number of columns seen before.''',
    hints=[
        r'''Two corners of a rectangle in the same column have two heights. What do the two columns of a rectangle have in common?''',
        r'''Group the points by `x`. For every pair of heights of a column, count how many columns have that pair.''',
        r'''Sort the heights of a column so that the pair is always written the same way. When a pair has been seen in `k` columns, it makes `k * (k - 1) / 2` rectangles: add the count so far, then increase it.''',
    ],
),
P(
    slug='points-on-same-line', title='Points on same line', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Find the most points that lie on one straight line: fix a point, and the direction to every other point, written as a fraction in lowest terms, is the key of a table of counts.',
    related=[
        {'slug': 'count-rectangles', 'why': 'Another question about points answered with a table of keys.'},
        {'slug': 'longest-equal-zeros-and-ones', 'why': 'Another table that stores a count for a key made of the part that matters.'},
        {'slug': 'greatest-common-divisor', 'why': 'The gcd is what writes a direction in lowest terms.'},
    ],
    statement=r'''Write `max_points_on_line(points)`. `points` is a list of **different** points `(x, y)`. Return the largest number of points that lie on one straight line.

- `0 <= len(points) <= 500` and `-10**9 <= x, y <= 10**9`. All the points are different.
- With one or two points the answer is the number of points. Lines can be vertical.
- Trying every pair of points against every point takes about 6 * 10**7 looks for the largest test; the aim is O(n²).
- The coordinates are big: a slope divided as a decimal number can round two different slopes to one number.

**Examples**

```python
max_points_on_line([(1, 1), (2, 2), (3, 3)])                  # 3
max_points_on_line([(1, 1), (2, 2), (3, 3), (4, 1), (2, 3)])  # 3
max_points_on_line([(0, 0), (0, 5), (0, 9), (1, 1)])          # 3
```''',
    starter=r'''def max_points_on_line(points):
    """The most points of points on one straight line."""
    ...''',
    tests=r'''assert max_points_on_line([(1, 1), (2, 2), (3, 3)]) == 3
assert max_points_on_line([(1, 1), (2, 2), (3, 3), (4, 1), (2, 3)]) == 3
assert max_points_on_line([(0, 0), (0, 5), (0, 9), (1, 1)]) == 3, "a vertical line"
assert max_points_on_line([]) == 0
assert max_points_on_line([(4, 4)]) == 1
assert max_points_on_line([(4, 4), (9, -2)]) == 2
assert max_points_on_line([(0, 0), (1, 5), (2, 1)]) == 2
assert max_points_on_line([(0, 0), (2, 4), (1, 2), (-1, -2)]) == 4, "directions (1, 2) and (2, 4) are the same, and so are the opposite ones"
assert max_points_on_line([(0, 0), (94911151, 94911150), (94911152, 94911151)]) == 2, "three points that are not on a line"
assert max_points_on_line([(-10**9, -10**9), (0, 0), (10**9, 10**9)]) == 3
assert max_points_on_line([(0, 0), (3, 0), (-3, 0), (0, 7)]) == 3, "a horizontal line, the first point in the middle"


def slow(points):
    n = len(points)
    if n < 3:
        return n
    best = 2
    for i in range(n):
        for j in range(i + 1, n):
            dx = points[j][0] - points[i][0]
            dy = points[j][1] - points[i][1]
            on = 0
            for k in range(n):
                ex = points[k][0] - points[i][0]
                ey = points[k][1] - points[i][1]
                if dx * ey == dy * ex:
                    on += 1
            best = max(best, on)
    return best


seed = 5
for _ in range(300):
    seed = (seed * 75 + 74) % 65537
    want = seed % 15
    seen = set()
    points = []
    while len(points) < want:
        seed = (seed * 75 + 74) % 65537
        p = (seed % 7 - 3, (seed // 7) % 7 - 3)
        if p not in seen:
            seen.add(p)
            points.append(p)
    assert max_points_on_line(points) == slow(points), f"{points}"

assert max_points_on_line([(i, 3 * i - 7) for i in range(500)]) == 500
assert max_points_on_line([(i, j) for i in range(22) for j in range(22)]) == 22, "the most in a 22 x 22 grid is a row"
assert max_points_on_line([(5, j) for j in range(500)]) == 500''',
    solution=r'''from math import gcd


def max_points_on_line(points):
    n = len(points)
    if n < 3:
        return n
    best = 2
    for i in range(n):
        count = {}
        for j in range(i + 1, n):
            dx = points[j][0] - points[i][0]
            dy = points[j][1] - points[i][1]
            g = gcd(abs(dx), abs(dy))
            dx //= g
            dy //= g
            if dx < 0 or (dx == 0 and dy < 0):
                dx, dy = -dx, -dy
            key = (dx, dy)
            count[key] = count.get(key, 0) + 1
            if count[key] + 1 > best:
                best = count[key] + 1
    return best''',
    explanation=r'''**The idea.** Fix a point `i`. Every other point that is on a line through `i` has the **same direction** from `i`. So the direction is the key, and a table counts how many points have each: the best line through `i` has `count + 1` points (the `+ 1` is `i` itself). Fixing every point in turn, but only looking at the points **after** it, finds every line, because a line is found from its first point.

**The key.** A decimal slope `dy / dx` can round two different slopes to the same number when the coordinates are big (`94911150 / 94911151` and `94911151 / 94911152` are equal as decimals, and they are different slopes). So the key is made of whole numbers only: divide `dx` and `dy` by their greatest common divisor, and make the direction one way (`dx > 0`, or `dx = 0` and `dy > 0`) so that `(1, 2)` and `(-1, -2)` are one key. A vertical line has `dx = 0` and needs no special case.

**Checking it.** The tests compare with the cross product of every pair against every point (300 random sets of up to 14 points), include the three far points whose slopes round to one number, and use 500 points on one line and a 22 x 22 grid, whose most crowded lines are its rows.

**Complexity.** O(n²) look-ups and gcds, O(n) memory for one table. Mistakes to avoid: decimal slopes, not making the sign the same (one line becomes two keys), a division by zero for a vertical line, and starting at 1 for the points that are on the line (the point `i` itself is not in the counts).''',
    hints=[
        r'''Fix one point. What do all the other points on a line through it have in common?''',
        r'''Their direction from the fixed point is the same. Write the direction as `(dx, dy)` and count each direction in a dictionary.''',
        r'''Divide `dx` and `dy` by `gcd(|dx|, |dy|)` and make the sign one way, so that equal directions give equal keys with whole numbers only. The line has `count + 1` points.''',
    ],
),
P(
    slug='compare-sorted-subarrays', title='Compare Sorted Subarrays', topic='arrays-and-hashing', difficulty='intermediate', module=LECTURE,
    description='Answer queries that ask whether two runs of a list are equal once sorted: give every value a random weight, and two runs with the same numbers have the same total weight.',
    related=[
        {'slug': 'anagram-pairs', 'why': 'Two words are alike when their letters are, the same question for runs of numbers.'},
        {'slug': 'permutations-of-a-in-b', 'why': 'A run of a list that has the same numbers as another is a permutation of it.'},
        {'slug': 'valid-anagram', 'why': 'The question for two words, asked once: here it is asked for many runs.'},
    ],
    statement=r'''Write `compare_sorted(nums, queries)`. Each query is `(l1, r1, l2, r2)` and asks: if the run `nums[l1..r1]` and the run `nums[l2..r2]` (both ends included) are **sorted**, are they equal? In other words, do the two runs contain the **same numbers**, as often each?

- Return a list with `1` for every query where they are equal and `0` where they are not.
- `1 <= len(nums) <= 10**5`, `0 <= len(queries) <= 10**5`, `-10**9 <= nums[i] <= 10**9`, and `0 <= l <= r < len(nums)` in every query. The two runs of a query can have different lengths.
- Sorting both runs for every query takes up to 2 * 10**10 steps. Aim for O(n + q).
- A guess that is wrong with a chance of less than 1 in 10**15 for each query is fine.

**Examples**

```python
compare_sorted([3, 1, 2, 2, 1, 3], [(0, 2, 3, 5)])   # [1]
compare_sorted([1, 4, 2, 3], [(0, 1, 2, 3)])         # [0]
compare_sorted([5, 5, 7], [(0, 0, 1, 1), (0, 1, 1, 2)])  # [1, 0]
```''',
    starter=r'''def compare_sorted(nums, queries):
    """1 for each query whose two runs contain the same numbers, else 0."""
    ...''',
    tests=r'''assert compare_sorted([3, 1, 2, 2, 1, 3], [(0, 2, 3, 5)]) == [1]
assert compare_sorted([1, 4, 2, 3], [(0, 1, 2, 3)]) == [0], "the same sum is not the same numbers"
assert compare_sorted([5, 5, 7], [(0, 0, 1, 1), (0, 1, 1, 2)]) == [1, 0]
assert compare_sorted([9], [(0, 0, 0, 0)]) == [1]
assert compare_sorted([9], []) == []
assert compare_sorted([1, 2, 3, 4], [(0, 1, 2, 2)]) == [0], "runs of different lengths"
assert compare_sorted([1, 1, 2, 2], [(0, 1, 2, 3)]) == [0]
assert compare_sorted([1, 2, 2, 1], [(0, 1, 2, 3), (0, 3, 0, 3), (1, 2, 1, 2), (0, 1, 1, 2)]) == [1, 1, 1, 0]
assert compare_sorted([-10**9, 10**9, 10**9, -10**9], [(0, 1, 2, 3)]) == [1]
assert compare_sorted([0, 0, 0, 1], [(0, 2, 1, 3)]) == [0]


def slow(nums, queries):
    out = []
    for l1, r1, l2, r2 in queries:
        out.append(1 if sorted(nums[l1:r1 + 1]) == sorted(nums[l2:r2 + 1]) else 0)
    return out


seed = 5
for _ in range(300):
    nums = []
    for _ in range(12):
        seed = (seed * 75 + 74) % 65537
        nums.append(seed % 5)
    queries = []
    for _ in range(12):
        seed = (seed * 75 + 74) % 65537
        size1 = 1 + seed % 5
        seed = (seed * 75 + 74) % 65537
        size2 = size1 if seed % 4 else 1 + seed % 5
        seed = (seed * 75 + 74) % 65537
        l1 = seed % (13 - size1)
        seed = (seed * 75 + 74) % 65537
        l2 = seed % (13 - size2)
        queries.append((l1, l1 + size1 - 1, l2, l2 + size2 - 1))
    assert compare_sorted(nums, queries) == slow(nums, queries), f"{nums} {queries}"

# 2,000 blocks of 10 numbers, each block the numbers 0 to 9 shuffled; the exact answer from counts of each value
seed = 17
nums = []
for _ in range(2000):
    block = list(range(10))
    for i in range(9, 0, -1):
        seed = (seed * 7919 + 13) % 1000003
        j = seed % (i + 1)
        block[i], block[j] = block[j], block[i]
    nums += block
prefix = [[0] * 10]
for v in nums:
    row = prefix[-1][:]
    row[v] += 1
    prefix.append(row)
queries = []
for _ in range(10000):
    seed = (seed * 7919 + 13) % 1000003
    a = seed % 1500
    seed = (seed * 7919 + 13) % 1000003
    b = seed % 1500
    seed = (seed * 7919 + 13) % 1000003
    c = 1 + seed % 400
    seed = (seed * 7919 + 13) % 1000003
    shift = 3 * (seed % 2)
    first = 10 * a + shift
    queries.append((first, first + 10 * c - 1, 10 * b, 10 * b + 10 * c - 1))
want = []
for l1, r1, l2, r2 in queries:
    same = all(prefix[r1 + 1][d] - prefix[l1][d] == prefix[r2 + 1][d] - prefix[l2][d] for d in range(10))
    want.append(1 if same else 0)
assert compare_sorted(nums, queries) == want''',
    solution=r'''import random


def compare_sorted(nums, queries):
    rng = random.Random(20241218)
    weight = {}
    prefix = [0]
    for v in nums:
        if v not in weight:
            weight[v] = rng.getrandbits(61)
        prefix.append(prefix[-1] + weight[v])
    answers = []
    for l1, r1, l2, r2 in queries:
        if r1 - l1 != r2 - l2:
            answers.append(0)
        elif prefix[r1 + 1] - prefix[l1] == prefix[r2 + 1] - prefix[l2]:
            answers.append(1)
        else:
            answers.append(0)
    return answers''',
    explanation=r'''**The idea.** Two runs are equal when sorted exactly when they have the same numbers, as often each. Give **every value a random weight** (a big random whole number, the same every time that value is met) and add up the weights of a run. Two runs with the same numbers have the same total, because they add the same weights. Two runs with different numbers almost never do, because the weights are random and big.

**Prefix sums.** The total of a run is then one subtraction of prefix sums, `prefix[r + 1] - prefix[l]`, so each query takes O(1) after one pass over the list.

**Why not the plain sum.** `[1, 4]` and `[2, 3]` have the same length and the same sum, and are different. A sum of the values is a straight line through the numbers, so many different runs share it. Random weights break that: there is no pattern for two different runs to agree on. A run of different length is answered 0 at once.

**A hash can be wrong.** The weights are 61 bits, so two different runs have equal totals only with a chance of about 1 in 2 * 10**18 for a query; with a fixed seed the answers are always the same, and the tests check them against exact counts. For a harder guarantee, use two independent tables of weights.

**Checking it.** The tests compare with sorting both runs (300 random lists with queries of equal and different lengths) and, for 20,000 numbers made of shuffled blocks and 10,000 queries, with the exact count of every value.

**Complexity.** O(n + q) time and O(n) memory. Mistakes to avoid: using the values as weights, giving the same value a new random weight each time it is met, and an off-by-one in the prefix sums.''',
    hints=[
        r'''Two runs have the same sorted order exactly when they have the same numbers. Is the sum of the numbers enough to say that?''',
        r'''No: `[1, 4]` and `[2, 3]` have the same sum. Give every value its own random weight instead, and compare the sums of the weights.''',
        r'''Use one dictionary from value to weight, so that the same value always has the same weight, and prefix sums of the weights, so that any run's total is one subtraction.''',
    ],
),
]
