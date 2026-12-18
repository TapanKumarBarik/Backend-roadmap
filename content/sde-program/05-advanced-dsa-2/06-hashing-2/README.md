# Hashing 2

<!-- hero: hashing -->
**Track 05: Advanced DSA 2 · Lecture 50 of 182 · Day 51** · Prerequisites: [Hashing 1](../05-hashing-1/README.md) (lecture 49): choosing the key and what the table stores; [More Problems on Hashing](../../03-problem-solving-foundations-2/04-more-problems-on-hashing/README.md) (lecture 20): counting pairs by solving for the partner; [Maths: GCD](../../04-advanced-dsa-1/05-maths-gcd/README.md) (lecture 35): the gcd that writes a fraction in lowest terms

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/05-advanced-dsa-2/06-hashing-2.pdf) (7 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Keys that are not numbers in a list:** the key can be a row, a column, a pair of heights, a direction or a fingerprint of a whole run. What the key is decides what one look-up answers.
> 2. **Count Right Triangles:** the right-angle corner is a point with another point in its row and another in its column, so a point is the corner of `(points in its row - 1) × (points in its column - 1)` triangles: two tables of counts, one pass each. 60 points have 34,220 triples to try; 100,000 points need two passes and have 6,226,654,881 triangles.
> 3. **Count Rectangles:** two corners in one column are a pair of heights; a rectangle is two columns that share the pair, and k columns that share it make `k × (k - 1) / 2`. 40 points have 91,390 sets of four to try; 1,000 points have 499,500 pairs, and a table of column pairs needs only 99,500 keys when the 1,000 points sit in five columns.
> 4. **Points on same line:** fix a point, and the direction to every later point, written as whole numbers in lowest terms and turned one way, is the key. A decimal slope is not safe: `94911150 / 94911151` and `94911151 / 94911152` are equal as decimals and are different slopes.
> 5. **Compare Sorted Subarrays:** give every value a random weight and add the weights of a run, with prefix sums. Equal numbers give equal totals. The plain sum is wrong (`[1, 4]` and `[2, 3]`: 110 wrong answers in 3,000 queries), and the random weights are wrong in none of them.

## Roadmap

Lecture 49 chose keys that were numbers, words and running totals. Here the keys are less obvious: a **row**, a **column**, a **pair of heights**, a **direction**, and a **fingerprint** of a whole run of a list. In each problem the slow way looks at every triple, every four points or every sorted run, and the fast way is one look-up for something the slow way had to search for. Each problem is taught the same way as before: **by hand**, then **the slow way** with its cost counted, then **one change at a time**, each version checked against the one before on random inputs.

The map lists six problems for this day. [Common Elements](/practice/code/common-elements/) was taught in lecture 19 and [Replicating Substring](/practice/code/replicating-substring/) in lecture 27; both are on the site already and are listed at the end. The four new ones are [Count Right Triangles](/practice/code/count-right-triangles/), [Count Rectangles](/practice/code/count-rectangles/), [Points on same line](/practice/code/points-on-same-line/) and [Compare Sorted Subarrays](/practice/code/compare-sorted-subarrays/). The map gives a one-line description of each and not its statement, so the statements on the site are our own: the triangles and rectangles have sides parallel to the axes, and all the points are different.

After this lecture you will be able to:

- count triangles by their corner, with a table of counts for the rows and one for the columns
- count rectangles with a table whose key is a pair of heights, and say when it beats trying every pair of points
- write a direction as whole numbers, so that every point on a line gets the same key
- explain why a decimal slope and a plain sum are unsafe keys, with an input that breaks each
- compare two runs of a list in O(1) with random weights and prefix sums, and say what such a hash can get wrong

> [!key] A key can be the row or column of a point, a pair of heights, a direction in lowest terms or a random fingerprint of a run. A point is the corner of (points in its row - 1) × (points in its column - 1) right triangles; k columns that share a pair of heights make k × (k - 1) / 2 rectangles; the points of one line share a direction from any point on it, written with the gcd and one sign so that it needs no decimals; and two runs have the same numbers when their random weights add up to the same total, which a plain sum of the values cannot tell. A key made of floating-point numbers can merge different things.

## A puzzle: the chess club

Twelve chess pieces stand on a board. A "triangle" is three pieces where one has a friend in its row and another in its column. A teacher asks: how many triangles? One way is to look at every three pieces: 220 triples for twelve pieces. The quicker way: for each piece, count the pieces in its row and in its column, and multiply the two counts (after taking the piece itself out of each). A piece with three others in its row and two in its column is the corner of 6 triangles, and no triangle has two corners, so adding the numbers over all the pieces counts every triangle once. That is the first problem of the day.

## Count Right Triangles: a table for the rows, a table for the columns

[Count Right Triangles](/practice/code/count-right-triangles/): a list of different points `(x, y)`. Count the right triangles that three of them make with **two sides parallel to the axes**: one point is the corner, one of the other two is in its row (the same `y`) and the other in its column (the same `x`).

### By hand

How many triangles do `(1, 1), (1, 4), (5, 1), (5, 4), (3, 3)` make?

<details>
<summary>Answer</summary>

**4**: the four corners of the rectangle, each with its two neighbours: `(1, 1)` with `(1, 4)` and `(5, 1)`; `(1, 4)` with `(1, 1)` and `(5, 4)`; `(5, 1)` with `(1, 1)` and `(5, 4)`; `(5, 4)` with `(1, 4)` and `(5, 1)`. The point `(3, 3)` has nobody in its row or its column.

</details>

### Step 1: the slow way

Look at every three points, and ask whether one of them is the corner.

````carousel

```python
# A right triangle with legs parallel to the axes has a corner p with one
# other point in p's row and the other in p's column. Try every three.
def corner(p, a, b):
    first = a[1] == p[1] and b[0] == p[0]
    return first or (b[1] == p[1] and a[0] == p[0])


def right_slow(points):
    count = 0
    looks = 0
    n = len(points)
    for i in range(n):
        for j in range(i + 1, n):
            for k in range(j + 1, n):
                looks += 1
                a, b, c = points[i], points[j], points[k]
                if corner(a, b, c) or corner(b, a, c) or corner(c, a, b):
                    count += 1
    return count, looks


print(*right_slow([(1, 1), (1, 4), (5, 1), (5, 4), (3, 3)]))

# The cost: 60 points on a 10 x 10 grid.
x = 17
seen = set()
points = []
while len(points) < 60:
    x = (x * 7919 + 13) % 1000003
    p = (x % 10, (x // 10) % 10)
    if p not in seen:
        seen.add(p)
        points.append(p)
print(*right_slow(points))
```

```text
4 10
1699 34220
```

<!-- slide -->

```javascript
// A right triangle with legs parallel to the axes has a corner p with one
// other point in p's row and the other in p's column. Try every three.
const corner = (p, a, b) =>
  (a[1] === p[1] && b[0] === p[0]) || (b[1] === p[1] && a[0] === p[0]);

function rightSlow(points) {
  let count = 0;
  let looks = 0;
  const n = points.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      for (let k = j + 1; k < n; k++) {
        looks += 1;
        const [a, b, c] = [points[i], points[j], points[k]];
        const right = corner(a, b, c) || corner(b, a, c) || corner(c, a, b);
        if (right) count += 1;
      }
    }
  }
  return [count, looks];
}

console.log(...rightSlow([[1, 1], [1, 4], [5, 1], [5, 4], [3, 3]]));

// The cost: 60 points on a 10 x 10 grid.
let x = 17;
const seen = new Set();
const points = [];
while (points.length < 60) {
  x = (x * 7919 + 13) % 1000003;
  const p = [x % 10, Math.floor(x / 10) % 10];
  if (!seen.has(p[0] * 10 + p[1])) {
    seen.add(p[0] * 10 + p[1]);
    points.push(p);
  }
}
console.log(...rightSlow(points));
```

```text
4 10
1699 34220
```

````

The five points have 10 triples, and 60 points have **34,220** (n × (n − 1) × (n − 2) / 6). For 100,000 points it is **166,661,666,700,000**.

### Step 2: count the rows and the columns

Every triangle has exactly one corner, and the corner decides everything: the other two points are **any** point in its row and **any** point in its column. So the key of the first table is `y` (the row), the key of the second is `x` (the column), and both store a count. A point is the corner of `(points in its row − 1) × (points in its column − 1)` triangles (the corner is in its own row and column, so it is taken out of both), and the answer is the sum over all points.

````carousel

```python
# The corner p of a right triangle: the other two points are any point
# in p's row and any point in p's column, so p is the corner of
# (points in its row - 1) * (points in its column - 1) triangles.
def right_triangles(points):
    in_row = {}
    in_col = {}
    for x, y in points:
        in_row[y] = in_row.get(y, 0) + 1
        in_col[x] = in_col.get(x, 0) + 1
    total = 0
    for x, y in points:
        total += (in_row[y] - 1) * (in_col[x] - 1)
    return total


print(right_triangles([(1, 1), (1, 4), (5, 1), (5, 4), (3, 3)]))

# The slow way from step 1, for the check.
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


x = 17
wrong = 0
for t in range(300):
    x = (x * 7919 + 13) % 1000003
    want = x % 14
    seen = set()
    points = []
    while len(points) < want:
        x = (x * 7919 + 13) % 1000003
        p = (x % 5, (x // 5) % 5)
        if p not in seen:
            seen.add(p)
            points.append(p)
    if right_triangles(points) != slow(points):
        wrong += 1
print("wrong:", wrong)

# 100,000 points on a 400 x 400 grid: two passes.
seen = set()
points = []
while len(points) < 100000:
    x = (x * 7919 + 13) % 1000003
    p = (x % 400, (x // 400) % 400)
    if p not in seen:
        seen.add(p)
        points.append(p)
print(right_triangles(points))
```

```text
4
wrong: 0
6226654881
```

<!-- slide -->

```javascript
// The corner p of a right triangle: the other two points are any point
// in p's row and any point in p's column, so p is the corner of
// (points in its row - 1) * (points in its column - 1) triangles.
function rightTriangles(points) {
  const inRow = new Map();
  const inCol = new Map();
  for (const [x, y] of points) {
    inRow.set(y, (inRow.get(y) || 0) + 1);
    inCol.set(x, (inCol.get(x) || 0) + 1);
  }
  let total = 0;
  for (const [x, y] of points) {
    total += (inRow.get(y) - 1) * (inCol.get(x) - 1);
  }
  return total;
}

console.log(rightTriangles([[1, 1], [1, 4], [5, 1], [5, 4], [3, 3]]));

// The slow way from step 1, for the check.
function slow(points) {
  const corner = (p, a, b) => {
    const first = a[1] === p[1] && b[0] === p[0];
    return first || (b[1] === p[1] && a[0] === p[0]);
  };
  const n = points.length;
  let count = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      for (let k = j + 1; k < n; k++) {
        const [a, b, c] = [points[i], points[j], points[k]];
        const right = corner(a, b, c) || corner(b, a, c) || corner(c, a, b);
        if (right) count += 1;
      }
    }
  }
  return count;
}

let x = 17;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  x = (x * 7919 + 13) % 1000003;
  const want = x % 14;
  const seen = new Set();
  const points = [];
  while (points.length < want) {
    x = (x * 7919 + 13) % 1000003;
    const p = [x % 5, Math.floor(x / 5) % 5];
    if (!seen.has(p[0] * 5 + p[1])) {
      seen.add(p[0] * 5 + p[1]);
      points.push(p);
    }
  }
  if (rightTriangles(points) !== slow(points)) wrong++;
}
console.log("wrong:", wrong);

// 100,000 points on a 400 x 400 grid: two passes.
const seen = new Set();
const big = [];
while (big.length < 100000) {
  x = (x * 7919 + 13) % 1000003;
  const p = [x % 400, Math.floor(x / 400) % 400];
  if (!seen.has(p[0] * 400 + p[1])) {
    seen.add(p[0] * 400 + p[1]);
    big.push(p);
  }
}
console.log(rightTriangles(big));
```

```text
4
wrong: 0
6226654881
```

````

For 100,000 points on a 400 × 400 grid the answer is **6,226,654,881**, found with two passes. Checked against step 1 on 300 random sets: **0 wrong**. Nothing is counted twice, because a triangle has one corner; it is a product and not a sum, because the two neighbours are chosen independently.

## Count Rectangles: a table whose key is a pair

[Count Rectangles](/practice/code/count-rectangles/): the same points; count the rectangles with sides parallel to the axes that four of the points make.

### By hand

How many rectangles do `(1, 1), (1, 4), (5, 1), (5, 4), (3, 3), (3, 1)` make?

<details>
<summary>Answer</summary>

**1**: the four corners `(1, 1), (1, 4), (5, 1), (5, 4)`. The points `(3, 3)` and `(3, 1)` are in column 3, which would need another column with the heights 3 and 1.

</details>

### Step 1: the slow way

Look at every four points: they make a rectangle when they use exactly two different `x` values and two different `y` values.

````carousel

```python
# Four different points make a rectangle with sides parallel to the axes
# when they use exactly two different x values and two different y
# values. Try every four points.
def rects_slow(points):
    count = 0
    looks = 0
    n = len(points)
    for i in range(n):
        for j in range(i + 1, n):
            for k in range(j + 1, n):
                for m in range(k + 1, n):
                    looks += 1
                    four = [points[i], points[j], points[k], points[m]]
                    xs = {p[0] for p in four}
                    ys = {p[1] for p in four}
                    if len(xs) == 2 and len(ys) == 2:
                        count += 1
    return count, looks


print(*rects_slow([(1, 1), (1, 4), (5, 1), (5, 4), (3, 3), (3, 1)]))

# The cost: 40 points on a 10 x 10 grid.
x = 17
seen = set()
points = []
while len(points) < 40:
    x = (x * 7919 + 13) % 1000003
    p = (x % 10, (x // 10) % 10)
    if p not in seen:
        seen.add(p)
        points.append(p)
print(*rects_slow(points))
```

```text
1 15
33 91390
```

<!-- slide -->

```javascript
// Four different points make a rectangle with sides parallel to the axes
// when they use exactly two different x values and two different y
// values. Try every four points.
function rectsSlow(points) {
  let count = 0;
  let looks = 0;
  const n = points.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      for (let k = j + 1; k < n; k++) {
        for (let m = k + 1; m < n; m++) {
          looks += 1;
          const four = [points[i], points[j], points[k], points[m]];
          const xs = new Set(four.map((p) => p[0]));
          const ys = new Set(four.map((p) => p[1]));
          if (xs.size === 2 && ys.size === 2) count += 1;
        }
      }
    }
  }
  return [count, looks];
}

const six = [[1, 1], [1, 4], [5, 1], [5, 4], [3, 3], [3, 1]];
console.log(...rectsSlow(six));

// The cost: 40 points on a 10 x 10 grid.
let x = 17;
const seen = new Set();
const points = [];
while (points.length < 40) {
  x = (x * 7919 + 13) % 1000003;
  const p = [x % 10, Math.floor(x / 10) % 10];
  if (!seen.has(p[0] * 10 + p[1])) {
    seen.add(p[0] * 10 + p[1]);
    points.push(p);
  }
}
console.log(...rectsSlow(points));
```

```text
1 15
33 91390
```

````

The six points have 15 sets of four; 40 points have **91,390**; for 1,000 points it is **41,417,124,750**.

### Step 2: two points on a diagonal decide the other two

Put the points in a set. For every **pair** of points with a different `x` and a different `y`, they could be the two ends of a diagonal: the other two corners must be `(x1, y2)` and `(x2, y1)`, and the set says in one look whether both are there. Every rectangle has two diagonals, so it is found twice: divide by 2.

````carousel

```python
# Two points on a diagonal (different x and different y) decide where the
# other two corners must be. Put the points in a set, and for every pair
# ask whether both other corners are there. Every rectangle has two
# diagonals, so it is found twice.
def rectangles(points):
    have = set(points)
    found = 0
    n = len(points)
    for i in range(n):
        x1, y1 = points[i]
        for j in range(i + 1, n):
            x2, y2 = points[j]
            if x1 != x2 and y1 != y2:
                if (x1, y2) in have and (x2, y1) in have:
                    found += 1
    return found // 2


six = [(1, 1), (1, 4), (5, 1), (5, 4), (3, 3), (3, 1)]
print(rectangles(six))

# The slow way from step 1, for the check.
def slow(points):
    n = len(points)
    count = 0
    for i in range(n):
        for j in range(i + 1, n):
            for k in range(j + 1, n):
                for m in range(k + 1, n):
                    four = [points[i], points[j], points[k], points[m]]
                    xs = {p[0] for p in four}
                    ys = {p[1] for p in four}
                    if len(xs) == 2 and len(ys) == 2:
                        count += 1
    return count


x = 17
wrong = 0
for t in range(200):
    x = (x * 7919 + 13) % 1000003
    want = x % 14
    seen = set()
    points = []
    while len(points) < want:
        x = (x * 7919 + 13) % 1000003
        p = (x % 4, (x // 4) % 4)
        if p not in seen:
            seen.add(p)
            points.append(p)
    if rectangles(points) != slow(points):
        wrong += 1
print("wrong:", wrong)

# 1,000 points on a 60 x 60 grid: every pair of points is looked at once.
seen = set()
points = []
while len(points) < 1000:
    x = (x * 7919 + 13) % 1000003
    p = (x % 60, (x // 60) % 60)
    if p not in seen:
        seen.add(p)
        points.append(p)
print(rectangles(points), "rectangles;", 1000 * 999 // 2, "pairs of points")
```

```text
1
wrong: 0
18733 rectangles; 499500 pairs of points
```

<!-- slide -->

```javascript
// Two points on a diagonal (different x and different y) decide where the
// other two corners must be. Put the points in a set, and for every pair
// ask whether both other corners are there. Every rectangle has two
// diagonals, so it is found twice.
const at = (x, y) => x * 2000 + y;

function rectangles(points) {
  const have = new Set(points.map(([x, y]) => at(x, y)));
  let found = 0;
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = points[i];
    for (let j = i + 1; j < n; j++) {
      const [x2, y2] = points[j];
      if (x1 !== x2 && y1 !== y2) {
        if (have.has(at(x1, y2)) && have.has(at(x2, y1))) found += 1;
      }
    }
  }
  return found / 2;
}

const six = [[1, 1], [1, 4], [5, 1], [5, 4], [3, 3], [3, 1]];
console.log(rectangles(six));

// The slow way from step 1, for the check.
function slow(points) {
  const n = points.length;
  let count = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      for (let k = j + 1; k < n; k++) {
        for (let m = k + 1; m < n; m++) {
          const four = [points[i], points[j], points[k], points[m]];
          const xs = new Set(four.map((p) => p[0]));
          const ys = new Set(four.map((p) => p[1]));
          if (xs.size === 2 && ys.size === 2) count += 1;
        }
      }
    }
  }
  return count;
}

let x = 17;
let wrong = 0;
for (let t = 0; t < 200; t++) {
  x = (x * 7919 + 13) % 1000003;
  const want = x % 14;
  const seen = new Set();
  const points = [];
  while (points.length < want) {
    x = (x * 7919 + 13) % 1000003;
    const p = [x % 4, Math.floor(x / 4) % 4];
    if (!seen.has(p[0] * 4 + p[1])) {
      seen.add(p[0] * 4 + p[1]);
      points.push(p);
    }
  }
  if (rectangles(points) !== slow(points)) wrong++;
}
console.log("wrong:", wrong);

// 1,000 points on a 60 x 60 grid: every pair of points is looked at once.
const seen = new Set();
const big = [];
while (big.length < 1000) {
  x = (x * 7919 + 13) % 1000003;
  const p = [x % 60, Math.floor(x / 60) % 60];
  if (!seen.has(p[0] * 60 + p[1])) {
    seen.add(p[0] * 60 + p[1]);
    big.push(p);
  }
}
const pairs = (1000 * 999) / 2;
console.log(rectangles(big), "rectangles;", pairs, "pairs of points");
```

```text
1
wrong: 0
18733 rectangles; 499500 pairs of points
```

````

For 1,000 points on a 60 × 60 grid there are 18,733 rectangles, found by looking at **499,500** pairs. Checked against step 1 on 200 random sets: **0 wrong**. The cost is always every pair of points, however the points lie.

### Step 3: a pair of heights as the key

Look at it by column. Two corners in the same column are a **pair of heights** `(y1, y2)`. A rectangle is two different columns that **both** have the same pair. So for every pair of heights in a column (sorted, so that `(y1, y2)` is written one way) a table counts how many columns have it, and `k` columns with the same pair make `k × (k − 1) / 2` rectangles.

````carousel

```python
# Group the points by x. Two points of one column are a pair (y1, y2);
# if k columns have the same pair, they make k * (k - 1) / 2 rectangles.
# The key is a pair of y values, and the table counts the columns.
def rectangles_by_columns(points):
    column = {}
    for x, y in points:
        column.setdefault(x, []).append(y)
    seen_pair = {}
    keys = 0
    for ys in column.values():
        ys.sort()
        for a in range(len(ys)):
            for b in range(a + 1, len(ys)):
                key = ys[a] * 2000 + ys[b]
                seen_pair[key] = seen_pair.get(key, 0) + 1
                keys += 1
    total = 0
    for k in seen_pair.values():
        total += k * (k - 1) // 2
    return total, keys


six = [(1, 1), (1, 4), (5, 1), (5, 4), (3, 3), (3, 1)]
print(*rectangles_by_columns(six))

# The diagonal version from step 2, for the check.
def diagonals(points):
    have = set(points)
    found = 0
    for i in range(len(points)):
        x1, y1 = points[i]
        for j in range(i + 1, len(points)):
            x2, y2 = points[j]
            if x1 != x2 and y1 != y2:
                if (x1, y2) in have and (x2, y1) in have:
                    found += 1
    return found // 2


x = 17
wrong = 0
for t in range(200):
    x = (x * 7919 + 13) % 1000003
    want = x % 20
    seen = set()
    points = []
    while len(points) < want:
        x = (x * 7919 + 13) % 1000003
        p = (x % 5, (x // 5) % 5)
        if p not in seen:
            seen.add(p)
            points.append(p)
    if rectangles_by_columns(points)[0] != diagonals(points):
        wrong += 1
print("wrong:", wrong)

# 1,000 points in 5 columns, and 1,000 points in 500 columns of two.
few = [(i % 5, i // 5) for i in range(1000)]
many = [(i // 2, i % 2) for i in range(1000)]
print(*rectangles_by_columns(few))
print(*rectangles_by_columns(many))
```

```text
1 3
wrong: 0
199000 99500
124750 500
```

<!-- slide -->

```javascript
// Group the points by x. Two points of one column are a pair (y1, y2);
// if k columns have the same pair, they make k * (k - 1) / 2 rectangles.
// The key is a pair of y values, and the table counts the columns.
function rectanglesByColumns(points) {
  const column = new Map();
  for (const [x, y] of points) {
    if (!column.has(x)) column.set(x, []);
    column.get(x).push(y);
  }
  const seenPair = new Map();
  let keys = 0;
  for (const ys of column.values()) {
    ys.sort((p, q) => p - q);
    for (let a = 0; a < ys.length; a++) {
      for (let b = a + 1; b < ys.length; b++) {
        const key = ys[a] * 2000 + ys[b];
        seenPair.set(key, (seenPair.get(key) || 0) + 1);
        keys += 1;
      }
    }
  }
  let total = 0;
  for (const k of seenPair.values()) total += (k * (k - 1)) / 2;
  return [total, keys];
}

const six = [[1, 1], [1, 4], [5, 1], [5, 4], [3, 3], [3, 1]];
console.log(...rectanglesByColumns(six));

// The diagonal version from step 2, for the check.
function diagonals(points) {
  const have = new Set(points.map(([x, y]) => x * 2000 + y));
  let found = 0;
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i];
    for (let j = i + 1; j < points.length; j++) {
      const [x2, y2] = points[j];
      if (x1 !== x2 && y1 !== y2) {
        const both = have.has(x1 * 2000 + y2) && have.has(x2 * 2000 + y1);
        if (both) found += 1;
      }
    }
  }
  return found / 2;
}

let x = 17;
let wrong = 0;
for (let t = 0; t < 200; t++) {
  x = (x * 7919 + 13) % 1000003;
  const want = x % 20;
  const seen = new Set();
  const points = [];
  while (points.length < want) {
    x = (x * 7919 + 13) % 1000003;
    const p = [x % 5, Math.floor(x / 5) % 5];
    if (!seen.has(p[0] * 5 + p[1])) {
      seen.add(p[0] * 5 + p[1]);
      points.push(p);
    }
  }
  if (rectanglesByColumns(points)[0] !== diagonals(points)) wrong++;
}
console.log("wrong:", wrong);

// 1,000 points in 5 columns, and 1,000 points in 500 columns of two.
const few = [];
const many = [];
for (let i = 0; i < 1000; i++) {
  few.push([i % 5, Math.floor(i / 5)]);
  many.push([Math.floor(i / 2), i % 2]);
}
console.log(...rectanglesByColumns(few));
console.log(...rectanglesByColumns(many));
```

```text
1 3
wrong: 0
199000 99500
124750 500
```

````

For 1,000 points in 5 columns of the same 200 heights there are 199,000 rectangles and only **99,500** keys, where step 2 looks at 499,500 pairs. For 500 columns of two points the table has **500** keys (all the same pair) and 124,750 rectangles. Checked against step 2 on 200 random sets: **0 wrong**. The cost is the sum, over the columns, of the pairs of heights in a column: when points are spread over many columns it is small, and when all the points share one column it is as big as n²/2 (then the rows can be used instead, by turning the points round). That is the lesson of the key: it decides the cost.

## Points on same line: a direction as the key

[Points on same line](/practice/code/points-on-same-line/): a list of different points. Return the most points that lie on one straight line.

### By hand

What is the answer for `(1, 1), (2, 2), (3, 3), (4, 1), (2, 3), (5, 5)`?

<details>
<summary>Answer</summary>

**4**: the points `(1, 1), (2, 2), (3, 3), (5, 5)` are on the line `y = x`.

</details>

### Step 1: the slow way

For every pair of points, count the points on the line through them. A point `q` is on the line through `a` and `b` when the cross product of the two steps is 0: `dx × ey = dy × ex`, where `(dx, dy)` is the step from `a` to `b` and `(ex, ey)` the step from `a` to `q`. It uses only whole numbers.

````carousel

```python
# The most points on one straight line. For every pair of points, count
# the points that lie on the line through them (the cross product of
# the two directions is 0 for a point on the line).
def line_slow(points):
    n = len(points)
    if n < 3:
        return n, 0
    best = 2
    looks = 0
    for i in range(n):
        for j in range(i + 1, n):
            dx = points[j][0] - points[i][0]
            dy = points[j][1] - points[i][1]
            on = 0
            for k in range(n):
                looks += 1
                ex = points[k][0] - points[i][0]
                ey = points[k][1] - points[i][1]
                if dx * ey == dy * ex:
                    on += 1
            best = max(best, on)
    return best, looks


print(*line_slow([(1, 1), (2, 2), (3, 3), (4, 1), (2, 3), (5, 5)]))

# The cost: 100 points on a 30 x 30 grid.
x = 17
seen = set()
points = []
while len(points) < 100:
    x = (x * 7919 + 13) % 1000003
    p = (x % 30, (x // 30) % 30)
    if p not in seen:
        seen.add(p)
        points.append(p)
print(*line_slow(points))
```

```text
4 90
8 495000
```

<!-- slide -->

```javascript
// The most points on one straight line. For every pair of points, count
// the points that lie on the line through them (the cross product of
// the two directions is 0 for a point on the line).
function lineSlow(points) {
  const n = points.length;
  if (n < 3) return [n, 0];
  let best = 2;
  let looks = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dx = points[j][0] - points[i][0];
      const dy = points[j][1] - points[i][1];
      let on = 0;
      for (let k = 0; k < n; k++) {
        looks += 1;
        const ex = points[k][0] - points[i][0];
        const ey = points[k][1] - points[i][1];
        if (dx * ey === dy * ex) on += 1;
      }
      best = Math.max(best, on);
    }
  }
  return [best, looks];
}

console.log(...lineSlow([[1, 1], [2, 2], [3, 3], [4, 1], [2, 3], [5, 5]]));

// The cost: 100 points on a 30 x 30 grid.
let x = 17;
const seen = new Set();
const points = [];
while (points.length < 100) {
  x = (x * 7919 + 13) % 1000003;
  const p = [x % 30, Math.floor(x / 30) % 30];
  if (!seen.has(p[0] * 30 + p[1])) {
    seen.add(p[0] * 30 + p[1]);
    points.push(p);
  }
}
console.log(...lineSlow(points));
```

```text
4 90
8 495000
```

````

The six points need **90** looks (15 pairs against 6 points); 100 points need **495,000**; 500 points about 62 million.

### Step 2: the slope as the key, and a trap

Fix one point. Every other point on a line through it has the same slope `dy / dx` from it, so the slope is the key and a table counts the points; the best line through the fixed point has one more point than the biggest count. A vertical line has `dx = 0` and no slope: it gets a key of its own. Only the points **after** the fixed one are looked at: a line is found from its first point.

````carousel

```python
# Fix one point. Every other point on a line through it has the same
# slope dy / dx, so the slope is the key and the table counts points.
# A vertical line has dx = 0 and no slope: give it a key of its own.
def line_by_slope(points):
    n = len(points)
    if n < 3:
        return n
    best = 2
    for i in range(n):
        count = {}
        for j in range(i + 1, n):
            dx = points[j][0] - points[i][0]
            dy = points[j][1] - points[i][1]
            key = "vertical" if dx == 0 else dy / dx
            count[key] = count.get(key, 0) + 1
            best = max(best, count[key] + 1)
    return best


print(line_by_slope([(1, 1), (2, 2), (3, 3), (4, 1), (2, 3), (5, 5)]))

# The slow way from step 1, for the check.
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


x = 17
wrong = 0
for t in range(300):
    x = (x * 7919 + 13) % 1000003
    want = x % 16
    seen = set()
    points = []
    while len(points) < want:
        x = (x * 7919 + 13) % 1000003
        p = (x % 6, (x // 6) % 6)
        if p not in seen:
            seen.add(p)
            points.append(p)
    if line_by_slope(points) != slow(points):
        wrong += 1
print("wrong:", wrong)

# Three points that are not on one line, with big coordinates.
far = [(0, 0), (94911151, 94911150), (94911152, 94911151)]
a = line_by_slope(far)
print(a, "from the slopes;", slow(far), "from the cross")
same = 94911150 / 94911151 == 94911151 / 94911152
print("equal as floats" if same else "different as floats")
```

```text
4
wrong: 0
3 from the slopes; 2 from the cross
equal as floats
```

<!-- slide -->

```javascript
// Fix one point. Every other point on a line through it has the same
// slope dy / dx, so the slope is the key and the table counts points.
// A vertical line has dx = 0 and no slope: give it a key of its own.
function lineBySlope(points) {
  const n = points.length;
  if (n < 3) return n;
  let best = 2;
  for (let i = 0; i < n; i++) {
    const count = new Map();
    for (let j = i + 1; j < n; j++) {
      const dx = points[j][0] - points[i][0];
      const dy = points[j][1] - points[i][1];
      const key = dx === 0 ? "vertical" : dy / dx;
      count.set(key, (count.get(key) || 0) + 1);
      best = Math.max(best, count.get(key) + 1);
    }
  }
  return best;
}

console.log(lineBySlope([[1, 1], [2, 2], [3, 3], [4, 1], [2, 3], [5, 5]]));

// The slow way from step 1, for the check.
function slow(points) {
  const n = points.length;
  if (n < 3) return n;
  let best = 2;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dx = points[j][0] - points[i][0];
      const dy = points[j][1] - points[i][1];
      let on = 0;
      for (let k = 0; k < n; k++) {
        const ex = points[k][0] - points[i][0];
        const ey = points[k][1] - points[i][1];
        // big whole numbers: a product can pass 2 ** 53, so use BigInt
        if (BigInt(dx) * BigInt(ey) === BigInt(dy) * BigInt(ex)) on += 1;
      }
      best = Math.max(best, on);
    }
  }
  return best;
}

let x = 17;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  x = (x * 7919 + 13) % 1000003;
  const want = x % 16;
  const seen = new Set();
  const points = [];
  while (points.length < want) {
    x = (x * 7919 + 13) % 1000003;
    const p = [x % 6, Math.floor(x / 6) % 6];
    if (!seen.has(p[0] * 6 + p[1])) {
      seen.add(p[0] * 6 + p[1]);
      points.push(p);
    }
  }
  if (lineBySlope(points) !== slow(points)) wrong++;
}
console.log("wrong:", wrong);

// Three points that are not on one line, with big coordinates.
const far = [
  [0, 0],
  [94911151, 94911150],
  [94911152, 94911151],
];
const a = lineBySlope(far);
console.log(a, "from the slopes;", slow(far), "from the cross");
const same = 94911150 / 94911151 === 94911151 / 94911152;
console.log(same ? "equal as floats" : "different as floats");
```

```text
4
wrong: 0
3 from the slopes; 2 from the cross
equal as floats
```

````

It agrees with step 1 on 300 random sets of small points: **0 wrong**. But look at the three far points: `(0, 0)`, `(94911151, 94911150)` and `(94911152, 94911151)` are not on a line, and the slopes from the first point are `94911150 / 94911151` and `94911151 / 94911152`. They are different fractions, and **equal as decimals**, so the slopes say "3 points on a line" and the cross product says 2. Small inputs never show this: a test that passes on small points does not prove a decimal key right. (The cross product itself needs care in JavaScript: with these coordinates a product passes 2⁵³ and loses digits, so the check uses `BigInt`.)

### Step 3: a direction in lowest terms

Write the direction as whole numbers: divide `dx` and `dy` by their greatest common divisor (lecture 35), so that `(2, 4)` and `(1, 2)` become the same key. Then make the direction one way: if `dx < 0`, or `dx = 0` and `dy < 0`, turn it round, so that the points on the two sides of the fixed point have the same key. A vertical line is `(0, 1)`, with no special case, and nothing is divided as a decimal.

<!-- play: line-directions -->
````carousel

```python
# The slope as a fraction in lowest terms: divide dx and dy by their
# greatest common divisor, and make the direction one way (dx > 0, or
# dx = 0 and dy > 0). Whole numbers only, so there is nothing to round.
from math import gcd


def line_by_direction(points):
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
            dx, dy = dx // g, dy // g
            if dx < 0 or (dx == 0 and dy < 0):
                dx, dy = -dx, -dy
            key = (dx, dy)
            count[key] = count.get(key, 0) + 1
            best = max(best, count[key] + 1)
    return best


six = [(1, 1), (2, 2), (3, 3), (4, 1), (2, 3), (5, 5)]
print(line_by_direction(six))
far = [(0, 0), (94911151, 94911150), (94911152, 94911151)]
print(line_by_direction(far), "for the three far points")
upright = [(3, 0), (3, 5), (3, 9), (1, 1)]
print(line_by_direction(upright), "with a vertical line")

# The slow way from step 1, for the check.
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


x = 17
wrong = 0
for t in range(300):
    x = (x * 7919 + 13) % 1000003
    want = x % 16
    seen = set()
    points = []
    while len(points) < want:
        x = (x * 7919 + 13) % 1000003
        p = (x % 7 - 3, (x // 7) % 7 - 3)
        if p not in seen:
            seen.add(p)
            points.append(p)
    if line_by_direction(points) != slow(points):
        wrong += 1
print("wrong:", wrong)

# 1,000 points on a 60 x 60 grid: 499,500 pairs, one key each.
seen = set()
points = []
while len(points) < 1000:
    x = (x * 7919 + 13) % 1000003
    p = (x % 60, (x // 60) % 60)
    if p not in seen:
        seen.add(p)
        points.append(p)
print(line_by_direction(points), "points on the best line")
```

```text
4
2 for the three far points
3 with a vertical line
wrong: 0
28 points on the best line
```

<!-- slide -->

```javascript
// The slope as a fraction in lowest terms: divide dx and dy by their
// greatest common divisor, and make the direction one way (dx > 0, or
// dx = 0 and dy > 0). Whole numbers only, so there is nothing to round.
const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));

function lineByDirection(points) {
  const n = points.length;
  if (n < 3) return n;
  let best = 2;
  for (let i = 0; i < n; i++) {
    const count = new Map();
    for (let j = i + 1; j < n; j++) {
      let dx = points[j][0] - points[i][0];
      let dy = points[j][1] - points[i][1];
      const g = gcd(Math.abs(dx), Math.abs(dy));
      dx /= g;
      dy /= g;
      if (dx < 0 || (dx === 0 && dy < 0)) {
        dx = -dx;
        dy = -dy;
      }
      const key = `${dx},${dy}`;
      count.set(key, (count.get(key) || 0) + 1);
      best = Math.max(best, count.get(key) + 1);
    }
  }
  return best;
}

const six = [[1, 1], [2, 2], [3, 3], [4, 1], [2, 3], [5, 5]];
console.log(lineByDirection(six));
const far = [
  [0, 0],
  [94911151, 94911150],
  [94911152, 94911151],
];
console.log(lineByDirection(far), "for the three far points");
const upright = [[3, 0], [3, 5], [3, 9], [1, 1]];
console.log(lineByDirection(upright), "with a vertical line");

// The slow way from step 1, for the check.
function slow(points) {
  const n = points.length;
  if (n < 3) return n;
  let best = 2;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dx = points[j][0] - points[i][0];
      const dy = points[j][1] - points[i][1];
      let on = 0;
      for (let k = 0; k < n; k++) {
        const ex = points[k][0] - points[i][0];
        const ey = points[k][1] - points[i][1];
        if (dx * ey === dy * ex) on += 1;
      }
      best = Math.max(best, on);
    }
  }
  return best;
}

let x = 17;
let wrong = 0;
for (let t = 0; t < 300; t++) {
  x = (x * 7919 + 13) % 1000003;
  const want = x % 16;
  const seen = new Set();
  const points = [];
  while (points.length < want) {
    x = (x * 7919 + 13) % 1000003;
    const p = [(x % 7) - 3, (Math.floor(x / 7) % 7) - 3];
    if (!seen.has(p[0] * 7 + p[1])) {
      seen.add(p[0] * 7 + p[1]);
      points.push(p);
    }
  }
  if (lineByDirection(points) !== slow(points)) wrong++;
}
console.log("wrong:", wrong);

// 1,000 points on a 60 x 60 grid: 499,500 pairs, one key each.
const seen = new Set();
const big = [];
while (big.length < 1000) {
  x = (x * 7919 + 13) % 1000003;
  const p = [x % 60, Math.floor(x / 60) % 60];
  if (!seen.has(p[0] * 60 + p[1])) {
    seen.add(p[0] * 60 + p[1]);
    big.push(p);
  }
}
console.log(lineByDirection(big), "points on the best line");
```

```text
4
2 for the three far points
3 with a vertical line
wrong: 0
28 points on the best line
```

````

The three far points now give 2, a vertical line gives 3, and checked against step 1 on 300 random sets with negative coordinates: **0 wrong**. For 1,000 points on a 60 × 60 grid the most on one line is 28. The cost is n² look-ups, each with a gcd.

## Compare Sorted Subarrays: a fingerprint of a run

[Compare Sorted Subarrays](/practice/code/compare-sorted-subarrays/): a list and queries `(l1, r1, l2, r2)`. For each query: if the run from `l1` to `r1` and the run from `l2` to `r2` (both ends included) were sorted, would they be equal? That is: do they have the same numbers, as often each?

### By hand

For `[3, 1, 2, 2, 1, 3, 4, 4]`, are the runs 0 to 2 and 3 to 5 equal when sorted? And 0 to 1 and 2 to 3?

<details>
<summary>Answer</summary>

`[3, 1, 2]` and `[2, 1, 3]` are both 1, 2, 3 when sorted: **yes**. `[3, 1]` and `[2, 2]` sort to 1, 3 and 2, 2: **no**.

</details>

### Step 1: the slow way

Sort both runs and compare.

````carousel

```python
# Are two runs of the list the same numbers once they are sorted? A query
# is (l1, r1, l2, r2): the run from l1 to r1 and the run from l2 to r2,
# both ends included. Sort both runs and compare.
def same_slow(nums, queries):
    answers = []
    sorted_items = 0
    for l1, r1, l2, r2 in queries:
        a = sorted(nums[l1:r1 + 1])
        b = sorted(nums[l2:r2 + 1])
        sorted_items += len(a) + len(b)
        answers.append(1 if a == b else 0)
    return answers, sorted_items


nums = [3, 1, 2, 2, 1, 3, 4, 4]
queries = [(0, 2, 3, 5), (0, 1, 2, 3), (1, 2, 3, 4)]
queries += [(6, 7, 0, 1), (0, 5, 0, 5)]
answers, items = same_slow(nums, queries)
print(*answers, "after sorting", items, "items")

# The cost: 2,000 numbers and 1,000 queries about runs of 500.
x = 17
nums = []
for _ in range(2000):
    x = (x * 7919 + 13) % 1000003
    nums.append(x % 10)
queries = []
for _ in range(1000):
    x = (x * 7919 + 13) % 1000003
    l1 = x % 1500
    x = (x * 7919 + 13) % 1000003
    l2 = x % 1500
    queries.append((l1, l1 + 499, l2, l2 + 499))
answers, items = same_slow(nums, queries)
print(sum(answers), "equal;", items, "items sorted")
```

```text
1 0 1 0 1 after sorting 30 items
1 equal; 1000000 items sorted
```

<!-- slide -->

```javascript
// Are two runs of the list the same numbers once they are sorted? A query
// is [l1, r1, l2, r2]: the run from l1 to r1 and the run from l2 to r2,
// both ends included. Sort both runs and compare.
const order = (p, q) => p - q;

function sameSlow(nums, queries) {
  const answers = [];
  let sortedItems = 0;
  for (const [l1, r1, l2, r2] of queries) {
    const a = nums.slice(l1, r1 + 1).sort(order);
    const b = nums.slice(l2, r2 + 1).sort(order);
    sortedItems += a.length + b.length;
    answers.push(a.join() === b.join() ? 1 : 0);
  }
  return [answers, sortedItems];
}

let nums = [3, 1, 2, 2, 1, 3, 4, 4];
let queries = [[0, 2, 3, 5], [0, 1, 2, 3], [1, 2, 3, 4]];
queries.push([6, 7, 0, 1], [0, 5, 0, 5]);
let [answers, items] = sameSlow(nums, queries);
console.log(...answers, "after sorting", items, "items");

// The cost: 2,000 numbers and 1,000 queries about runs of 500.
let x = 17;
nums = [];
for (let i = 0; i < 2000; i++) {
  x = (x * 7919 + 13) % 1000003;
  nums.push(x % 10);
}
queries = [];
for (let i = 0; i < 1000; i++) {
  x = (x * 7919 + 13) % 1000003;
  const l1 = x % 1500;
  x = (x * 7919 + 13) % 1000003;
  const l2 = x % 1500;
  queries.push([l1, l1 + 499, l2, l2 + 499]);
}
[answers, items] = sameSlow(nums, queries);
const equal = answers.reduce((s, v) => s + v, 0);
console.log(equal, "equal;", items, "items sorted");
```

```text
1 0 1 0 1 after sorting 30 items
1 equal; 1000000 items sorted
```

````

The five queries sorted 30 items. For 1,000 queries about runs of 500 numbers it is **1,000,000** items sorted, and for 100,000 queries about runs of 100,000 numbers up to 20,000,000,000.

### Step 2: the sum, a first idea that is wrong

Two runs with the same numbers have the same length and the same sum, and prefix sums give the sum of any run in one step. But `[1, 4]` and `[2, 3]` have the same length and the same sum and are different: many different runs share a sum.

````carousel

```python
# A first idea: two runs with the same numbers have the same length and
# the same sum, and prefix sums give the sum of any run in one step.
def same_by_sum(nums, queries):
    prefix = [0]
    for v in nums:
        prefix.append(prefix[-1] + v)
    answers = []
    for l1, r1, l2, r2 in queries:
        same_length = r1 - l1 == r2 - l2
        first = prefix[r1 + 1] - prefix[l1]
        same_sum = first == prefix[r2 + 1] - prefix[l2]
        answers.append(1 if same_length and same_sum else 0)
    return answers


# The slow way from step 1, for the check.
def slow(nums, queries):
    out = []
    for l1, r1, l2, r2 in queries:
        a = sorted(nums[l1:r1 + 1])
        b = sorted(nums[l2:r2 + 1])
        out.append(1 if a == b else 0)
    return out


# [1, 4] and [2, 3] have the same length and the same sum.
nums = [1, 4, 2, 3]
one = [(0, 1, 2, 3)]
print(same_by_sum(nums, one)[0], "from sums;", slow(nums, one)[0])

x = 17
wrong = 0
asked = 0
for t in range(300):
    nums = []
    for _ in range(12):
        x = (x * 7919 + 13) % 1000003
        nums.append(x % 6)
    queries = []
    for _ in range(10):
        x = (x * 7919 + 13) % 1000003
        size = 1 + x % 5
        x = (x * 7919 + 13) % 1000003
        l1 = x % (13 - size)
        x = (x * 7919 + 13) % 1000003
        l2 = x % (13 - size)
        queries.append((l1, l1 + size - 1, l2, l2 + size - 1))
    fast = same_by_sum(nums, queries)
    right = slow(nums, queries)
    asked += len(queries)
    wrong += sum(1 for a, b in zip(fast, right) if a != b)
print("wrong:", wrong, "of", asked, "queries")
```

```text
1 from sums; 0
wrong: 110 of 3000 queries
```

<!-- slide -->

```javascript
// A first idea: two runs with the same numbers have the same length and
// the same sum, and prefix sums give the sum of any run in one step.
function sameBySum(nums, queries) {
  const prefix = [0];
  for (const v of nums) prefix.push(prefix[prefix.length - 1] + v);
  return queries.map(([l1, r1, l2, r2]) => {
    const sameLength = r1 - l1 === r2 - l2;
    const first = prefix[r1 + 1] - prefix[l1];
    const sameSum = first === prefix[r2 + 1] - prefix[l2];
    return sameLength && sameSum ? 1 : 0;
  });
}

// The slow way from step 1, for the check.
function slow(nums, queries) {
  const order = (p, q) => p - q;
  return queries.map(([l1, r1, l2, r2]) => {
    const a = nums.slice(l1, r1 + 1).sort(order);
    const b = nums.slice(l2, r2 + 1).sort(order);
    return a.join() === b.join() ? 1 : 0;
  });
}

// [1, 4] and [2, 3] have the same length and the same sum.
let nums = [1, 4, 2, 3];
const one = [[0, 1, 2, 3]];
console.log(sameBySum(nums, one)[0], "from sums;", slow(nums, one)[0]);

let x = 17;
let wrong = 0;
let asked = 0;
for (let t = 0; t < 300; t++) {
  nums = [];
  for (let i = 0; i < 12; i++) {
    x = (x * 7919 + 13) % 1000003;
    nums.push(x % 6);
  }
  const queries = [];
  for (let i = 0; i < 10; i++) {
    x = (x * 7919 + 13) % 1000003;
    const size = 1 + (x % 5);
    x = (x * 7919 + 13) % 1000003;
    const l1 = x % (13 - size);
    x = (x * 7919 + 13) % 1000003;
    const l2 = x % (13 - size);
    queries.push([l1, l1 + size - 1, l2, l2 + size - 1]);
  }
  const fast = sameBySum(nums, queries);
  const right = slow(nums, queries);
  asked += queries.length;
  wrong += fast.filter((v, i) => v !== right[i]).length;
}
console.log("wrong:", wrong, "of", asked, "queries");
```

```text
1 from sums; 0
wrong: 110 of 3000 queries
```

````

On 3,000 random queries the sum is wrong **110** times. The sum is a straight line through the numbers, and many different runs lie on it.

### Step 3: a random weight for every value

Give every **value** its own random weight (the same weight every time that value appears) and add up the weights of a run, with prefix sums. Two runs with the same numbers have the same total: they add the same weights. Two runs with different numbers have different totals unless the random weights happen to agree, which with big weights has a tiny chance; two tables of weights make it far smaller. The weights here come from a fixed generator, so the answers are the same on every run (a real program uses a random seed).

````carousel

```python
# Give every value its own "random" weight and add the weights of a run:
# two runs with the same numbers have the same total, and two runs with
# different numbers almost never do. Two tables of weights make a clash
# about as likely as 1 in 10**18. The weights come from a fixed
# generator, so every run gives the same answers.
def make_weights(size, factor, seed):
    out = []
    w = seed
    for _ in range(size):
        w = (w * factor) % 2147483647
        out.append(w)
    return out


def same_by_weights(nums, queries, top):
    w1 = make_weights(top, 48271, 12345)
    w2 = make_weights(top, 69621, 54321)
    p1 = [0]
    p2 = [0]
    for v in nums:
        p1.append(p1[-1] + w1[v])
        p2.append(p2[-1] + w2[v])
    answers = []
    for l1, r1, l2, r2 in queries:
        same1 = p1[r1 + 1] - p1[l1] == p1[r2 + 1] - p1[l2]
        same2 = p2[r1 + 1] - p2[l1] == p2[r2 + 1] - p2[l2]
        answers.append(1 if same1 and same2 else 0)
    return answers


# The slow way from step 1, for the check.
def slow(nums, queries):
    out = []
    for l1, r1, l2, r2 in queries:
        a = sorted(nums[l1:r1 + 1])
        b = sorted(nums[l2:r2 + 1])
        out.append(1 if a == b else 0)
    return out


nums = [1, 4, 2, 3]
one = [(0, 1, 2, 3)]
got = same_by_weights(nums, one, 10)[0]
print(got, "from weights;", slow(nums, one)[0])

x = 17
wrong = 0
asked = 0
for t in range(300):
    nums = []
    for _ in range(12):
        x = (x * 7919 + 13) % 1000003
        nums.append(x % 6)
    queries = []
    for _ in range(10):
        x = (x * 7919 + 13) % 1000003
        size = 1 + x % 5
        x = (x * 7919 + 13) % 1000003
        l1 = x % (13 - size)
        x = (x * 7919 + 13) % 1000003
        l2 = x % (13 - size)
        queries.append((l1, l1 + size - 1, l2, l2 + size - 1))
    fast = same_by_weights(nums, queries, 6)
    right = slow(nums, queries)
    asked += len(queries)
    wrong += sum(1 for a, b in zip(fast, right) if a != b)
print("wrong:", wrong, "of", asked, "queries")

# 10,000 blocks of 10 numbers; each block is the numbers 0 to 9 shuffled.
nums = []
for _ in range(10000):
    block = list(range(10))
    for i in range(9, 0, -1):
        x = (x * 7919 + 13) % 1000003
        j = x % (i + 1)
        block[i], block[j] = block[j], block[i]
    nums += block
queries = []
for _ in range(50000):
    x = (x * 7919 + 13) % 1000003
    a = x % 9000
    x = (x * 7919 + 13) % 1000003
    b = x % 9000
    x = (x * 7919 + 13) % 1000003
    c = 1 + x % 900
    x = (x * 7919 + 13) % 1000003
    shift = 3 * (x % 2)
    first = 10 * a + shift
    last = first + 10 * c - 1
    queries.append((first, last, 10 * b, 10 * b + 10 * c - 1))
answers = same_by_weights(nums, queries, 10)
print(sum(answers), "of", len(queries), "queries have the same numbers")
```

```text
0 from weights; 0
wrong: 0 of 3000 queries
25388 of 50000 queries have the same numbers
```

<!-- slide -->

```javascript
// Give every value its own "random" weight and add the weights of a run:
// two runs with the same numbers have the same total, and two runs with
// different numbers almost never do. Two tables of weights make a clash
// about as likely as 1 in 10**18. The weights come from a fixed
// generator, so every run gives the same answers.
function makeWeights(size, factor, seed) {
  const out = [];
  let w = seed;
  for (let i = 0; i < size; i++) {
    w = (w * factor) % 2147483647;
    out.push(w);
  }
  return out;
}

function sameByWeights(nums, queries, top) {
  const w1 = makeWeights(top, 48271, 12345);
  const w2 = makeWeights(top, 69621, 54321);
  const p1 = [0];
  const p2 = [0];
  for (const v of nums) {
    p1.push(p1[p1.length - 1] + w1[v]);
    p2.push(p2[p2.length - 1] + w2[v]);
  }
  return queries.map(([l1, r1, l2, r2]) => {
    const same1 = p1[r1 + 1] - p1[l1] === p1[r2 + 1] - p1[l2];
    const same2 = p2[r1 + 1] - p2[l1] === p2[r2 + 1] - p2[l2];
    return same1 && same2 ? 1 : 0;
  });
}

// The slow way from step 1, for the check.
function slow(nums, queries) {
  const order = (p, q) => p - q;
  return queries.map(([l1, r1, l2, r2]) => {
    const a = nums.slice(l1, r1 + 1).sort(order);
    const b = nums.slice(l2, r2 + 1).sort(order);
    return a.join() === b.join() ? 1 : 0;
  });
}

let nums = [1, 4, 2, 3];
const one = [[0, 1, 2, 3]];
const got = sameByWeights(nums, one, 10)[0];
console.log(got, "from weights;", slow(nums, one)[0]);

let x = 17;
let wrong = 0;
let asked = 0;
for (let t = 0; t < 300; t++) {
  nums = [];
  for (let i = 0; i < 12; i++) {
    x = (x * 7919 + 13) % 1000003;
    nums.push(x % 6);
  }
  const queries = [];
  for (let i = 0; i < 10; i++) {
    x = (x * 7919 + 13) % 1000003;
    const size = 1 + (x % 5);
    x = (x * 7919 + 13) % 1000003;
    const l1 = x % (13 - size);
    x = (x * 7919 + 13) % 1000003;
    const l2 = x % (13 - size);
    queries.push([l1, l1 + size - 1, l2, l2 + size - 1]);
  }
  const fast = sameByWeights(nums, queries, 6);
  const right = slow(nums, queries);
  asked += queries.length;
  wrong += fast.filter((v, i) => v !== right[i]).length;
}
console.log("wrong:", wrong, "of", asked, "queries");

// 10,000 blocks of 10 numbers; each block is the numbers 0 to 9 shuffled.
nums = [];
for (let b = 0; b < 10000; b++) {
  const block = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  for (let i = 9; i > 0; i--) {
    x = (x * 7919 + 13) % 1000003;
    const j = x % (i + 1);
    [block[i], block[j]] = [block[j], block[i]];
  }
  for (const v of block) nums.push(v);
}
const queries = [];
for (let i = 0; i < 50000; i++) {
  x = (x * 7919 + 13) % 1000003;
  const a = x % 9000;
  x = (x * 7919 + 13) % 1000003;
  const b = x % 9000;
  x = (x * 7919 + 13) % 1000003;
  const c = 1 + (x % 900);
  x = (x * 7919 + 13) % 1000003;
  const shift = 3 * (x % 2);
  const first = 10 * a + shift;
  const last = first + 10 * c - 1;
  queries.push([first, last, 10 * b, 10 * b + 10 * c - 1]);
}
const answers = sameByWeights(nums, queries, 10);
const total = answers.reduce((s, v) => s + v, 0);
console.log(total, "of", queries.length, "queries have the same numbers");
```

```text
0 from weights; 0
wrong: 0 of 3000 queries
25388 of 50000 queries have the same numbers
```

````

Checked against step 1 on 3,000 queries: **0 wrong**. For 100,000 numbers and 50,000 queries the answer is 25,388 queries with the same numbers, and it matches an exact count of every value (done separately for the check). The query itself takes one subtraction per table. A hash can be wrong, and this one is wrong with a probability so small it is ignored; when an answer must always be right, compare the counts of every value instead (that takes memory for each value).

## What you already know

Two of the day's six problems were taught earlier and are on the site:

- **Common Elements**: the key is the number, the stored item its count in each list; the answer is the smaller count. [Solve it](/practice/code/common-elements/) (lecture 19).
- **Replicating Substring**: the key is the letter; the letters can be rearranged into b copies exactly when every count divides by b. [Solve it](/practice/code/replicating-substring/) (lecture 27).

## The day's problems

- **Count Right Triangles**: two tables of counts, a product at each corner; new today. [Solve it](/practice/code/count-right-triangles/).
- **Count Rectangles**: a table of pairs of heights; new today. [Solve it](/practice/code/count-rectangles/).
- **Points on same line**: the direction in lowest terms as the key; new today. [Solve it](/practice/code/points-on-same-line/).
- **Compare Sorted Subarrays**: random weights and prefix sums; new today. [Solve it](/practice/code/compare-sorted-subarrays/).
- **Common Elements** and **Replicating Substring**: on the site already.

## Which tool?

| The problem says | The key | The table stores |
|---|---|---|
| count shapes with a corner on a grid | the row and the column of a point | how many points are in each |
| count rectangles with sides on the axes | the pair of heights in a column | how many columns have the pair |
| the most points on one line | the direction from a fixed point, in lowest terms | how many points have it |
| are two runs the same when sorted | a random weight for every value (prefix sums of them) | the weights, one per value |
| a line, a slope or a ratio | a fraction in lowest terms, not a decimal | a count |
| the answer must always be right | exact counts, not a hash of them | a count per value |

## A recipe

1. **Write the slow way and count its looks:** every triple, every four points, every sorted run.
2. **Say what the part that decides the answer is:** the corner, the pair of heights, the direction, the contents of a run.
3. **Make that part the key,** and make sure equal things get equal keys (sorted heights, one sign, lowest terms).
4. **Make sure different things get different keys:** whole numbers and not decimals, a separator in a made-up string.
5. **For a hash that can be wrong,** say how likely a clash is, and add a second table if that is too big.
6. **Check against the slow way** on many small random inputs, and on one input with big numbers.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| A slope as a key | `(dx, dy)` divided by their gcd, with one sign | `dy / dx` as a decimal: two different slopes can be equal |
| A vertical line | `(0, 1)` after the gcd: no special case | dividing by `dx = 0` |
| Opposite directions from a point | turn the direction round so that `dx > 0` | two keys for one line |
| A cross product in JavaScript with big coordinates | `BigInt`, or smaller numbers | a product past 2⁵³: it loses digits |
| A rectangle found from its diagonals | divide by 2 | counting each rectangle twice |
| A pair of heights as a key | sort the pair | `(3, 1)` and `(1, 3)` as two keys |
| Counting as you add | add what was there **before** the new one | adding after: one too many for each |
| Comparing runs by their sum | random weights per value | the plain sum: `[1, 4]` and `[2, 3]` |
| The same value in a run | the **same** weight every time | a new random weight for each appearance |
| A hash that can be wrong | a fixed seed in a test, a random seed in use | assuming it never fails |

## Cheat sheet

| When you see | Think |
|---|---|
| "right triangle", "points", "axes" | the corner: (row − 1) × (column − 1) |
| "rectangle", "points", "axes" | a pair of heights shared by two columns, or the diagonals |
| "most points on a line" | fix a point; the direction in lowest terms is the key |
| "same when sorted", "queries" | random weights per value, prefix sums |
| "a ratio or a slope as a key" | a fraction in lowest terms, never a decimal |
| "every query in O(1)" | a fingerprint that adds up, with prefix sums |

```mermaid
flowchart TD
  Q["Many triples, fours or<br>runs to compare"] --> W{"What decides<br>the answer?"}
  W -->|"a corner of a shape"| C["Counts of the row<br>and the column"]
  W -->|"a pair shared by groups"| P["Key: the pair, sorted<br>Stores: a count"]
  W -->|"points on a line"| D["Key: the direction in<br>lowest terms, one sign"]
  W -->|"the contents of a run"| F["Random weights,<br>prefix sums"]
  C --> K["Do equal things get one key,<br>and different things two?"]
  P --> K
  D --> K
  F --> K
```

## Real-world examples

- **Maps and games.** Counting the pieces that line up in a row or a column, or the squares and rectangles a set of tiles can make, is the table of counts per row and column of the first two ladders.
- **Collinearity in graphics.** Finding the points that lie on one road, one scan line or one edge, with exact whole-number arithmetic, avoids the rounding of floating-point slopes that makes two nearly parallel lines look the same.
- **Detecting the same contents.** A file or a data block compared by a fingerprint, such as a checksum or a hash, is the random-weight idea: equal contents always give equal fingerprints, and different contents almost never do.
- **Duplicate detection in a stream.** The question "are these two windows of events the same set?" is answered by keeping a running total of per-event random weights, so that a window's fingerprint is updated in O(1) when it slides.
- **Rolling comparisons.** Comparing many pairs of ranges of a big array in a database, a log or a genome is done with prefix sums of a fingerprint, so each query takes one subtraction.

## Practice

### 1. Triangles by hand

For `(0, 0), (0, 3), (4, 0), (4, 3), (0, 5)`, how many right triangles with legs parallel to the axes are there, and what is the count at each corner?

<details>
<summary>Answer</summary>

Rows: y = 0 has `(0, 0), (4, 0)`; y = 3 has `(0, 3), (4, 3)`; y = 5 has `(0, 5)`. Columns: x = 0 has `(0, 0), (0, 3), (0, 5)`; x = 4 has `(4, 0), (4, 3)`. The corners: `(0, 0)`: (2 − 1) × (3 − 1) = 2; `(0, 3)`: 1 × 2 = 2; `(0, 5)`: 0 × 2 = 0; `(4, 0)`: 1 × 1 = 1; `(4, 3)`: 1 × 1 = 1. In all **6**.

</details>

### 2. Rectangles by hand

How many rectangles do the points of a 3 × 3 grid make (nine points `(i, j)` with `i` and `j` from 0 to 2)?

<details>
<summary>Answer</summary>

Two columns out of three (3 ways) and two heights out of three (3 ways): 3 × 3 = **9**. By pairs of heights: each of the 3 columns has the pairs (0, 1), (0, 2), (1, 2); each pair is in 3 columns, which makes 3 rectangles per pair: 3 × 3 = 9.

</details>

### 3. The key

Name the key and what the table stores for: (a) the most points on a line; (b) rectangles from a set of points; (c) two runs equal when sorted.

<details>
<summary>Answer</summary>

(a) the direction in lowest terms with one sign, a count; (b) the sorted pair of heights of a column, a count of columns; (c) a random weight per value, and prefix sums of the weights.

</details>

### 4. Lowest terms

What key do the steps `(-6, -9)`, `(2, 3)` and `(0, -4)` get?

<details>
<summary>Answer</summary>

`(-6, -9)`: the gcd is 3, so `(-2, -3)`, turned round: **(2, 3)**. `(2, 3)`: the gcd is 1: **(2, 3)**, the same key. `(0, -4)`: the gcd is 4, so `(0, -1)`, and `dx = 0` with `dy < 0` is turned round: **(0, 1)**.

</details>

### 5. Where the decimal fails

Why are `94911150 / 94911151` and `94911151 / 94911152` different slopes, and why can a program say they are the same?

<details>
<summary>Answer</summary>

Cross multiplying, 94911150 × 94911152 = 94911151² − 1, so the two fractions are different; but they differ by about 10⁻¹⁶, which is the size of the smallest step of a floating-point number near 1, so both divisions give the same decimal. A key of whole numbers in lowest terms is different for them.

</details>

### 6. The weights

Why does `[1, 4]` against `[2, 3]` fool a sum but not random weights?

<details>
<summary>Answer</summary>

The sums are both 5, so the sum says "equal". With random weights, `w1 + w4` and `w2 + w3` are two unrelated big numbers: they would have to agree by chance, which has a probability of about 1 in the size of the weights.

</details>

### 7. Count as you add

Three columns have the same pair of heights. Counting as you add (adding the number of columns that already had the pair before the new one), what are the three additions and the total?

<details>
<summary>Answer</summary>

0 for the first column, 1 for the second (one column had it), 2 for the third: total **3**, which is 3 × 2 / 2.

</details>

### 8. Find the bug

A solution of Count Rectangles does not sort the heights of a column, so the pair of heights is written in the order the points were listed. For which input does it miss a rectangle?

<details>
<summary>Answer</summary>

For `[(0, 1), (0, 0), (1, 0), (1, 1)]`: column 0 lists the heights 1, 0, so its pair is (1, 0), and column 1 lists 0, 1, so its pair is (0, 1): two different keys, and the rectangle is missed. Sorting each column writes both as (0, 1).

</details>

## Project: a points lab

1. Write Count Right Triangles and check it against trying every three points for all sets of up to 8 points on a 3 × 3 grid.
2. Write Count Rectangles in the diagonal version and in the pair-of-heights version, and count the look-ups of each for points that are all in one column, in one row, and spread evenly on a grid.
3. Make the pair-of-heights version choose to group by rows when there are fewer rows than columns, and check that the answer is the same.
4. Write Points on same line with the decimal slope and find, by search, two different slopes of whole numbers below 10⁹ that give the same decimal.
5. Write the comparison of two runs with one table of random weights and with two, and measure how often a wrong answer happens for weights of 8 bits.
6. A challenge: count the **squares** with sides parallel to the axes, and say what key is cheaper than a pair of heights.
7. A challenge: in Points on same line, what changes if the points can **repeat**?
8. A challenge: answer "are these two runs the same when sorted?" **exactly** with a table of counts per value and prefix sums, and say what it costs in memory.

## Interview questions

> [!interview] "Count the right triangles in a set of points on a grid."
> The corner of such a triangle has one other point in its row and one in its column. Count the points in every row and every column in two hash maps, and for each point add (row count − 1) × (column count − 1). O(n), where trying every three points is O(n³).

> [!interview] "Count the rectangles with sides parallel to the axes."
> Group the points by x. For every pair of y values in a column (sorted) count in a hash map how many columns have the pair; k columns with a pair make k × (k − 1) / 2 rectangles. O(sum of c² over the columns), at most O(n²). The other way is to take every pair as a diagonal and look for the other two corners in a set.

> [!interview] "Find the maximum number of points on one line."
> Fix a point and put the direction to each later point in a hash map. Write the direction as (dx, dy) divided by the gcd, with a fixed sign, so that equal lines give equal keys and nothing is a decimal. The best through the point is the biggest count plus one. O(n²) time with the gcd, O(n) memory.

> [!interview] "Why not use dy / dx as the key?"
> A floating-point division rounds, and two different slopes close to each other can give the same number (94911150 / 94911151 and 94911151 / 94911152 do), so points that are not on a line are put together. A pair of whole numbers in lowest terms is exact. It also avoids dividing by zero for a vertical line.

> [!interview] "Check whether two subarrays are equal after sorting, for many queries."
> Give each distinct value a random 64-bit weight and take prefix sums of the weights; two subarrays with the same elements have the same weight total, and different ones differ with a very high probability. Each query is O(1) after an O(n) setup. A plain sum is not enough (1 + 4 = 2 + 3). The answer can be wrong with a tiny probability; for an exact answer keep prefix counts per value, at a cost in memory.

## Quiz

1. In Count Right Triangles, how many triangles has a point as its corner?
   - A) The number of points in its row plus the number in its column
   - B) (points in its row − 1) × (points in its column − 1)
   - C) The number of points
   - D) Points in its row × points in its column
2. Why is a triangle not counted twice in the row-and-column count?
   - A) The points are sorted
   - B) A right triangle with legs parallel to the axes has exactly one corner
   - C) Because of the product
   - D) It is counted twice and then divided
3. In the pair-of-heights count, k columns share a pair. How many rectangles do they make?
   - A) k
   - B) k × k
   - C) k × (k − 1) / 2
   - D) 2 × k
4. Why does the diagonal version of Count Rectangles divide by 2?
   - A) Each rectangle has two diagonals, so it is found twice
   - B) The points are counted twice
   - C) The set has two copies
   - D) It does not
5. Why is `dy / dx` a risky key for a slope?
   - A) It is slow
   - B) Two different slopes with big numbers can round to the same decimal, and `dx = 0` divides by zero
   - C) It is negative
   - D) A map cannot hold decimals
6. What does writing the direction with the gcd and one sign give?
   - A) The same key for every point on a line through the fixed point, with whole numbers only
   - B) A shorter key
   - C) A sorted list
   - D) Nothing
7. Why do `[1, 4]` and `[2, 3]` fool a sum?
   - A) The sums are equal and the runs are different
   - B) They are sorted
   - C) They have different lengths
   - D) They have equal products
8. Why does the same value need the same weight every time?
   - A) To save memory
   - B) Equal runs must add up the same weights
   - C) It does not
   - D) To keep the weights small

<details>
<summary>Show Answer Key</summary>

1. **B**: the corner itself is in its row and column and is taken out of both.
2. **B**: the corner is where the two legs meet, and there is only one.
3. **C**: every two of the k columns make a rectangle.
4. **A**: the two diagonals of a rectangle both find it.
5. **B**: rounding merges different slopes, and a vertical line has no slope.
6. **A**: the gcd puts equal directions in lowest terms and the sign puts opposite directions together.
7. **A**: 1 + 4 = 2 + 3 = 5.
8. **B**: two runs with the same numbers must have the same total.

</details>

For more practice, take the full quiz set [Hashing 2: corners, pairs of heights, directions and fingerprints of runs](/practice/quiz/hashing-2-corners-pairs-of-heights-directions-and-fingerprints-of-runs/) (16 questions).

## Glossary

- **Corner (of a right triangle):** the point where the two perpendicular sides meet.
- **Pair of heights:** the two y values of two points in one column, written in sorted order as a key.
- **Direction:** the step from one point to another, `(dx, dy)`, which for a line through a fixed point is the same for every point on it once it is in lowest terms and one sign.
- **Lowest terms:** a fraction or a direction divided by the gcd of its parts, so that equal ones are written the same way.
- **Cross product (of two steps):** `dx × ey − dy × ex`, which is 0 when the two steps are on one line.
- **Fingerprint:** a short number that is the same for equal contents and, with a very high probability, different for different contents.
- **Random weight:** a big random number given to each value, so that sums of weights tell runs apart.
- **Collision:** two different things that get the same key or the same fingerprint.

## Practice problems for this lecture

The problem map sets 6 coding problems for this lecture's day. Four are new, and two were taught earlier and are on the site:

| Problem | Level | |
|---|---|---|
| Count Right Triangles: the row and column counts | Intermediate | [Solve it now](/practice/code/count-right-triangles/) |
| Count Rectangles: a pair of heights as the key | Intermediate | [Solve it now](/practice/code/count-rectangles/) |
| Points on same line: a direction in lowest terms | Intermediate | [Solve it now](/practice/code/points-on-same-line/) |
| Compare Sorted Subarrays: random weights | Intermediate | [Solve it now](/practice/code/compare-sorted-subarrays/) |
| Common Elements | Beginner | [Solve it now](/practice/code/common-elements/) |
| Replicating Substring | Beginner | [Solve it now](/practice/code/replicating-substring/) |

The tests check the answers, not the method. Write the slow way first and check the fast one against it on small inputs. For a practice quiz, take [Hashing 2: corners, pairs of heights, directions and fingerprints of runs](/practice/quiz/hashing-2-corners-pairs-of-heights-directions-and-fingerprints-of-runs/) (16 questions).

## Go deeper on the site

- [Hashing 1](../05-hashing-1/README.md): choosing the key and what the table stores
- [Introduction to Hashing](../../03-problem-solving-foundations-2/03-introduction-to-hashing/README.md): sets, maps and counting
- [Maths: GCD](../../04-advanced-dsa-1/05-maths-gcd/README.md): the gcd that writes a direction in lowest terms
- [Prefix Sums and Carry Forward 1](../../02-problem-solving-foundations-1/08-prefix-sums-and-carry-forward-1/README.md): the sum of any run in one step
- The [problem map](/practice/problem-map/#lecture-50): this lecture's place in the program

## Further reading & sources

- [Cross product](https://en.wikipedia.org/wiki/Cross_product) (Wikipedia) - if two vectors are parallel, their cross product is the zero vector: the reason that `dx × ey = dy × ex` tests whole-number steps for three points on one line.
- [Floating-point arithmetic](https://en.wikipedia.org/wiki/Floating-point_arithmetic) (Wikipedia) - a floating-point number has a limited number of digits, so a result is rounded (in five-digit decimal arithmetic 12.345 + 1.0001 = 13.3451 may be rounded to 13.345): why two slightly different slopes can come out as one decimal.

## Next
