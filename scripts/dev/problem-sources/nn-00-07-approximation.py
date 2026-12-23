# Neural networks 00.07 (Universal approximation, depth vs width): a ReLU interpolant of a curve, the tent folded by stacked layers, and the regions of one ReLU layer in the plane.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/nn-00-07-approximation.py
LECTURE = 'neural-networks/00-perceptrons-mlps-and-backpropagation/07-universal-approximation-and-deep-vs-wide-nets/README.md'

PROBLEMS = [
P(
    slug='nn00-07-relu-interpolant', title='Interpolate a Curve With ReLU Units', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a class that turns the points of a curve into a one-hidden-layer ReLU network: one unit per kink, output weights equal to the changes of slope.',
    related=[
        {'slug': 'nn00-06-two-layer-backprop', 'why': 'The same one-hidden-layer shape, there with tanh units and trained by gradients instead of written down.'},
    ],
    statement=r'''Write the class `ReluInterpolant` that builds, by hand, the one-hidden-layer ReLU network of the lesson that passes through given points.

`ReluInterpolant(xs, ys)`: `xs` and `ys` are lists of numbers of the same length, at least 2, and `xs` is strictly increasing (`ValueError` otherwise). With `n = len(xs) - 1` pieces, the network has `n` hidden units with `relu(x - k)`, one at each kink `k = xs[0] ... xs[n-1]` (the last point has no unit). Keep:

- `kinks`: a **copy** of `xs` without its last entry.
- `start`: `ys[0]`, the output bias.
- `weights`: the output weights. Let `s[i] = (ys[i+1] - ys[i]) / (xs[i+1] - xs[i])` be the slope of piece `i`. Then `weights[0] = s[0]` and `weights[i] = s[i] - s[i-1]` for `i >= 1`: each unit changes the slope by the amount the curve changes it there.

Methods:

- `__call__(x)`: return `start + sum(weights[i] * max(0.0, x - kinks[i]))` for any number `x`. (Left of `xs[0]` it is flat; right of `xs[-1]` it continues with the last slope.)
- `units()`: the number of hidden units, `n`.
- `parameters()`: the numbers in a 1-`n`-1 network, `3 * n + 1`.
- `pieces()`: the number of straight pieces: `1`, plus one for every weight after the first that is not `0` (a kink where the slope does not change is not a bend).
- `max_gap(f, points)`: the largest `abs(self(x) - f(x))` over `points` equally spaced numbers from `xs[0]` to `xs[-1]`, both ends included. `points` is an integer of at least 2 (`ValueError` otherwise).

**Example**

```python
net = ReluInterpolant([0, 0.5, 1], [0, 0.25, 1])   # the curve x * x at 0, 1/2 and 1
net.weights           # [0.5, 1.0]
net(0.75)             # 0.625   (the curve is 0.5625)
net.parameters()      # 7
net.max_gap(lambda x: x * x, 5)   # 0.0625
```''',
    starter=r'''class ReluInterpolant:
    def __init__(self, xs, ys):
        ...

    def __call__(self, x):
        ...

    def units(self):
        ...

    def parameters(self):
        ...

    def pieces(self):
        ...

    def max_gap(self, f, points):
        ...''',
    tests=r'''def raises(call, *args):
    try:
        call(*args)
    except ValueError:
        return True
    except Exception:
        return False
    return False

net = ReluInterpolant([0, 0.5, 1], [0, 0.25, 1])
assert net.kinks == [0, 0.5] and net.start == 0 and net.weights == [0.5, 1.0]
assert net.units() == 2 and net.parameters() == 7 and net.pieces() == 2
assert [net(x) for x in (0, 0.25, 0.5, 0.75, 1)] == [0, 0.125, 0.25, 0.625, 1]
assert net(-1) == 0 and net(2) == 2.5
assert net.max_gap(lambda x: x * x, 5) == 0.0625
assert net.max_gap(lambda x: x * x, 2) == 0
assert net.max_gap(lambda x: x * x, 3) == 0
assert net.max_gap(lambda x: x * x + 1, 5) == 1.0

line = ReluInterpolant([0, 1, 2, 4], [1, 2, 3, 5])
assert line.weights == [1.0, 0.0, 0.0] and line.start == 1
assert line.units() == 3 and line.parameters() == 10 and line.pieces() == 1
assert line(3) == 4 and line(0) == 1 and line(-7) == 1 and line(10) == 11

down = ReluInterpolant([-1, 0, 2], [1, 0, 4])
assert down.kinks == [-1, 0] and down.start == 1 and down.weights == [-1.0, 3.0]
assert down(-1) == 1 and down(0) == 0 and down(1) == 2 and down(2) == 4 and down(-5) == 1
assert down.pieces() == 2
assert down.max_gap(lambda x: 0, 5) == 4.0

zigzag = ReluInterpolant([0, 1, 2, 3, 4], [0, 1, 0, 1, 0])
assert zigzag.weights == [1.0, -2.0, 2.0, -2.0]
assert zigzag.units() == 4 and zigzag.parameters() == 13 and zigzag.pieces() == 4
assert [zigzag(x) for x in (0.5, 1, 1.5, 2.5, 3, 4)] == [0.5, 1, 0.5, 0.5, 1, 0]
assert zigzag.max_gap(lambda x: 0.5, 9) == 0.5

single = ReluInterpolant([2, 5], [3, 12])
assert single.weights == [3.0] and single.kinks == [2] and single.units() == 1
assert single.parameters() == 4 and single.pieces() == 1
assert single(2) == 3 and single(3.5) == 7.5 and single(1) == 3

xs = [0, 1, 3]
ys = [0, 2, 2]
copy = ReluInterpolant(xs, ys)
xs[0] = 99
ys[0] = 99
assert copy.kinks == [0, 1] and copy.start == 0 and copy(3) == 2
assert copy.weights == [2.0, -2.0] and copy.pieces() == 2

assert raises(ReluInterpolant, [0], [0])
assert raises(ReluInterpolant, [], [])
assert raises(ReluInterpolant, [0, 1], [0])
assert raises(ReluInterpolant, [0, 1, 2], [0, 1])
assert raises(ReluInterpolant, [0, 0, 1], [0, 1, 2])
assert raises(ReluInterpolant, [0, 2, 1], [0, 1, 2])
assert raises(ReluInterpolant, [1, 0], [0, 1])
assert raises(ReluInterpolant, (0, 1), [0, 1])
assert raises(net.max_gap, lambda x: x, 1)
assert raises(net.max_gap, lambda x: x, 0)
assert raises(net.max_gap, lambda x: x, -3)
assert raises(net.max_gap, lambda x: x, 2.5)
assert raises(net.max_gap, lambda x: x, True)''',
    solution=r'''class ReluInterpolant:
    def __init__(self, xs, ys):
        if not isinstance(xs, list) or not isinstance(ys, list) or len(xs) != len(ys) or len(xs) < 2:
            raise ValueError("xs and ys must be lists of the same length, at least 2")
        if any(not xs[i] < xs[i + 1] for i in range(len(xs) - 1)):
            raise ValueError("xs must be strictly increasing")
        n = len(xs) - 1
        slopes = [(ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]) for i in range(n)]
        self.kinks = list(xs[:n])
        self.start = ys[0]
        self.weights = [slopes[0]] + [slopes[i] - slopes[i - 1] for i in range(1, n)]
        self._last = xs[-1]

    def __call__(self, x):
        total = self.start
        for k, w in zip(self.kinks, self.weights):
            total += w * max(0.0, x - k)
        return total

    def units(self):
        return len(self.kinks)

    def parameters(self):
        return 3 * len(self.kinks) + 1

    def pieces(self):
        return 1 + sum(1 for w in self.weights[1:] if w != 0)

    def max_gap(self, f, points):
        if type(points) is not int or points < 2:
            raise ValueError("points must be an integer of at least 2")
        lo = self.kinks[0]
        hi = self._last
        worst = 0.0
        for j in range(points):
            x = lo + (hi - lo) * j / (points - 1)
            worst = max(worst, abs(self(x) - f(x)))
        return worst''',
    explanation=r'''This is the hand-built network of the lesson, written as a class. A ReLU unit `relu(x - k)` is flat to the left of `k` and has slope 1 to the right, so a sum of such units is a broken line whose slope changes only at the kinks. Walking from left to right the slope after kink `i` is the sum of the weights up to `i`; to make that equal to the slope `s[i]` of the curve, `weights[i]` must be `s[i] - s[i - 1]`, and the first weight is the first slope itself. The **start value** is the output bias, because every unit is zero at the left end.

A unit whose weight is `0` is still a unit (it costs three numbers) but it is not a bend, which is why `pieces()` counts only the non-zero changes. Evaluating outside the interval shows what the network does when it is asked about points it was never fitted to: flat on the left, a straight continuation on the right. `max_gap` measures the thing the lesson plots, the largest distance to the target on a grid; for `x * x` and `m` equal pieces it is `1 / (4 m * m)`, reached in the middle of every piece.''',
    hints=[
        r'''Compute the slope of every piece first, then turn slopes into output weights by differences.''',
        r'''Every unit is `max(0.0, x - k)`; the sum starts from the bias `ys[0]`.''',
        r'''`pieces()` is 1 plus the number of non-zero weights after the first one.''',
    ],
),
P(
    slug='nn00-07-tent-network', title='Fold the Tent With Stacked Layers', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Compute the tent function folded k times with k layers of two ReLU units, count the straight pieces from its own values and compare the units with a single hidden layer.',
    related=[
        {'slug': 'nn00-07-relu-interpolant', 'why': 'The one-hidden-layer network this deep one is compared with.'},
    ],
    statement=r'''The **tent** is the function `g(v) = 2v` for `v <= 1/2` and `2 (1 - v)` for `v >= 1/2` on `[0, 1]`. One layer of two ReLU units draws it: with `a = relu(v)` and `b = relu(v - 0.5)`, the value `2 * a - 4 * b` is `g(v)`. Feeding that value to the next layer folds the tent again.

Write four functions.

- `relu(z)`: `z` if it is positive, otherwise `0.0`.
- `fold(v)`: one layer, `2 * relu(v) - 4 * relu(v - 0.5)`.
- `deep_value(x, k)`: apply `fold` `k` times to `x`. `x` must be a number from `0` to `1` including both ends and `k` a non-negative integer, not a `bool` (`ValueError` otherwise). `k = 0` returns `x`.
- `piece_count(k)`: the number of straight pieces of `deep_value(., k)` on `[0, 1]`, **found from the function itself**. Evaluate it on the `2 ** (k + 1) + 1` equally spaced points `j / 2 ** (k + 1)`, take the slope between each neighbouring pair, and return `1` plus the number of places where a slope differs from the one before. (On those points every corner of the function is a grid point and all arithmetic is exact.) Same checks on `k` as above.
- `units(k)`: the pair `(stacked, single)`: the units in `k` stacked layers of two, `2 * k`, and the smallest number of units a single hidden layer could use to bend that often, `2 ** k - 1` (one bend per unit; it is `0` for `k = 0`). Same checks on `k`.

**Example**

```python
deep_value(0.25, 1)    # 0.5
deep_value(0.125, 2)   # 0.5
piece_count(3)         # 8
units(3)               # (6, 7)
```''',
    starter=r'''def relu(z):
    ...


def fold(v):
    ...


def deep_value(x, k):
    ...


def piece_count(k):
    ...


def units(k):
    ...''',
    tests=r'''def raises(call, *args):
    try:
        call(*args)
    except ValueError:
        return True
    except Exception:
        return False
    return False

def tent(v):
    return 2 * v if v <= 0.5 else 2 * (1 - v)

assert relu(2.5) == 2.5 and relu(0) == 0 and relu(-3) == 0 and relu(0.0) == 0.0
assert fold(0.25) == 0.5 and fold(0.5) == 1.0 and fold(0.75) == 0.5 and fold(1) == 0 and fold(0) == 0
assert deep_value(0.25, 1) == 0.5 and deep_value(0.5, 1) == 1.0
assert deep_value(0.125, 2) == 0.5 and deep_value(0.25, 2) == 1.0 and deep_value(0.5, 2) == 0.0
assert deep_value(0.75, 0) == 0.75 and deep_value(0, 0) == 0
assert deep_value(0.0625, 3) == 0.5

for k in range(0, 7):
    for j in range(0, 2 ** (k + 3) + 1):
        x = j / 2 ** (k + 3)
        expected = x
        for _ in range(k):
            expected = tent(expected)
        assert deep_value(x, k) == expected, (x, k)

assert [piece_count(k) for k in range(0, 10)] == [1, 2, 4, 8, 16, 32, 64, 128, 256, 512]
assert piece_count(12) == 4096
assert units(0) == (0, 0) and units(1) == (2, 1) and units(2) == (4, 3) and units(3) == (6, 7)
assert units(8) == (16, 255) and units(20) == (40, 1048575)

for bad in (-1, 1.0, 2.5, True, False, "3", None):
    assert raises(deep_value, 0.5, bad), bad
    assert raises(piece_count, bad), bad
    assert raises(units, bad), bad
for bad in (-0.001, 1.001, 2, -1):
    assert raises(deep_value, bad, 2), bad
assert deep_value(1, 3) == 0 and deep_value(0, 3) == 0
assert deep_value(1, 0) == 1''',
    solution=r'''def relu(z):
    return z if z > 0 else 0.0


def fold(v):
    return 2 * relu(v) - 4 * relu(v - 0.5)


def _check_k(k):
    if type(k) is not int or k < 0:
        raise ValueError("k must be a non-negative integer")


def deep_value(x, k):
    _check_k(k)
    if not 0 <= x <= 1:
        raise ValueError("x must be in [0, 1]")
    v = x
    for _ in range(k):
        v = fold(v)
    return v


def piece_count(k):
    _check_k(k)
    n = 2 ** (k + 1)
    values = [deep_value(j / n, k) for j in range(n + 1)]
    steps = [values[j + 1] - values[j] for j in range(n)]
    return 1 + sum(1 for j in range(1, n) if steps[j] != steps[j - 1])


def units(k):
    _check_k(k)
    return (2 * k, 2 ** k - 1)''',
    explanation=r'''Each `fold` is the whole trick of the lesson: two units, then the next layer reuses the folded value as if it were a fresh input, so one layer of width 2 doubles the number of pieces. After `k` layers the function has `2 ** k` straight pieces while only `2 * k` units were used.

`piece_count` does not use that formula. It measures the pieces from the values, so it would notice a wrong `fold`. The grid has spacing `2 ** -(k + 1)`, finer than the pieces (width `2 ** -k`), so every corner lands on a grid point and the slope on each grid interval is the slope of one piece; the arithmetic involves only multiples of powers of two, so the comparison of slopes with `!=` is exact. `units` is the counting argument: a one-hidden-layer ReLU network with `m` units has at most `m` bends, so `2 ** k` pieces need at least `2 ** k - 1` of them (a lower bound; the lesson's own tent needs one more to start the first slope).''',
    hints=[
        r'''`fold` is one line once `relu` exists: `2 * relu(v) - 4 * relu(v - 0.5)`.''',
        r'''For `piece_count`, build the list of values first, then the list of slopes (differences are enough, the spacing is the same everywhere).''',
        r'''Put the check of `k` in one helper so all three functions reject the same inputs, and reject `bool` explicitly.''',
    ],
),
P(
    slug='nn00-07-layer-regions', title='Count the Regions of a ReLU Layer', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Count the flat patches a one-hidden-layer ReLU network cuts its two-dimensional input into, from the lines the units draw, with exact fractions and merged duplicates.',
    related=[
        {'slug': 'nn00-07-tent-network', 'why': 'Depth makes regions exponentially often; here width adds them, polynomially.'},
    ],
    statement=r'''A hidden ReLU unit `relu(a * x + b * y + c)` of a network with two inputs bends the function along the line `a * x + b * y + c = 0`. A **region** is a patch of the plane cut out by all these lines: inside it every unit is either on or off, so the network is flat there.

Write two functions.

`count_regions(units)`: `units` is a list of triples `(a, b, c)` of Python `int`s (not `bool`; `ValueError` if `units` is not a list or any entry is not a list or tuple of exactly three such ints). Return the number of regions of the plane. Rules:

- A unit with `a == 0 and b == 0` draws no line and is ignored.
- Two units that draw the **same line** (one triple is a non-zero multiple of the other, negative multiples too) count once.
- Parallel lines never meet. Lines through one common point are one meeting point.
- With `L` distinct lines, and for every point where `m >= 2` of them meet, the count is `1 + L + sum of (m - 1)` over those points. Find the meeting points with exact `Fraction`s, never floats.

`max_regions(width, dim)`: the most regions `width` hyperplanes can cut `dim`-dimensional space into, `sum of C(width, j) for j = 0 .. dim`. Both are non-negative ints, not `bool` (`ValueError` otherwise).

**Example**

```python
count_regions([(1, 0, 0), (0, 1, 0)])              # 4   (the two axes)
count_regions([(1, 0, 0), (0, 1, 0), (1, 1, 0)])   # 6   (three lines through the origin)
count_regions([(1, 0, 0), (-2, 0, 0)])             # 2   (the same line twice)
max_regions(6, 2)                                  # 22
```''',
    starter=r'''from fractions import Fraction
from math import comb, gcd


def count_regions(units):
    ...


def max_regions(width, dim):
    ...''',
    tests=r'''def raises(call, *args):
    try:
        call(*args)
    except ValueError:
        return True
    except Exception:
        return False
    return False

assert count_regions([]) == 1
assert count_regions([(1, 0, 0)]) == 2
assert count_regions([(1, 0, 0), (0, 1, 0)]) == 4
assert count_regions([(1, 0, 0), (0, 1, 0), (1, 1, 0)]) == 6
assert count_regions([(1, 0, 0), (-2, 0, 0)]) == 2
assert count_regions([(0, 1, 0), (0, -2, 0)]) == 2
assert count_regions([(2, 4, 3), (1, 2, 1)]) == 3
assert count_regions([(1, 2, 3), (-2, -4, -6), (3, 6, 9)]) == 2
assert count_regions([(0, 0, 5), (0, 0, 0), (1, 0, 0)]) == 2
assert count_regions([(0, 0, 0)]) == 1
assert count_regions([(1, 0, 0), (1, 0, 1), (1, 0, 2)]) == 4
assert count_regions([(1, 0, 0), (1, 0, 1), (0, 1, 0)]) == 6
assert count_regions([(1, 0, 0), (0, 1, 0), (1, 1, -1)]) == 7
assert count_regions([(1, 0, 0), (0, 1, 0), (1, 1, 0), (1, -1, 0)]) == 8
assert count_regions([(1, 1, 0), (1, 1, 5), (1, -1, 0), (1, -1, 5)]) == 9
assert count_regions([(2, 3, 5), (-4, -6, -10), (3, -1, 0), (0, 4, 1), (1, 1, 1)]) == 11
assert count_regions([(1, 0, 0), (0, 1, 0), (1, 1, 1), (1, -1, 1), (2, 1, -3), (1, 3, 7)]) == 21
assert count_regions([(-3, 4, 0), (-4, -3, -3), (-4, 2, -6), (-1, -4, 2), (-2, 0, 0), (-2, 4, -5)]) == 22
assert count_regions([(-1, -1, -6), (3, -2, -2), (0, -4, -4), (2, 4, -1), (1, -2, 5), (4, -4, 1), (4, 2, 0)]) == 29
assert count_regions([(1, 0, 0), (0, 1, 0), (1, 1, 0), (1, -1, 0), (3, 1, 0), (1, 3, 0)]) == 12
assert count_regions([(1, 2, 0), (3, 1, 0), (1, 1, 1), (2, -1, 1), (1, 0, 1)]) == 16
assert count_regions([(1, 0, 0), (0, 1, 0), (1, 1, 0), (1, 1, 1)]) == 9
assert count_regions([(6, 4, 2), (3, 2, 1), (1, 0, 0), (0, 1, 0)]) == 7
assert count_regions([(1, 0, 0), (0, 1, 0), (1, 1, 0), (0, 0, 0), (0, 0, 4)]) == 6
assert count_regions([(3, 5, 1), (5, 3, 1), (2, 7, 3)]) == 7
line_list = [(1, 0, 0), (0, 1, 0)]
count_regions(line_list)
assert line_list == [(1, 0, 0), (0, 1, 0)]
assert raises(count_regions, ((1, 0, 0), (0, 1, 0)))

assert max_regions(6, 2) == 22 and max_regions(12, 2) == 79 and max_regions(5, 1) == 6
assert max_regions(0, 3) == 1 and max_regions(3, 5) == 8 and max_regions(4, 0) == 1
assert max_regions(10, 3) == 176 and max_regions(1, 1) == 2
for width in range(0, 8):
    assert max_regions(width, 2) == 1 + width + width * (width - 1) // 2
assert count_regions([(i, 1, -i * i) for i in range(1, 6)]) <= max_regions(5, 2)

assert raises(count_regions, "abc")
assert raises(count_regions, None)
assert raises(count_regions, [(1, 0)])
assert raises(count_regions, [(1, 0, 0, 0)])
assert raises(count_regions, [(1.0, 0, 0)])
assert raises(count_regions, [(1, 0, True)])
assert raises(count_regions, [5])
assert raises(count_regions, [(1, 0, 0), "xyz"])
assert raises(max_regions, -1, 2)
assert raises(max_regions, 3, -1)
assert raises(max_regions, 2.0, 2)
assert raises(max_regions, 2, 2.0)
assert raises(max_regions, True, 2)
assert raises(max_regions, 2, True)''',
    solution=r'''from fractions import Fraction
from math import comb, gcd


def count_regions(units):
    if not isinstance(units, list):
        raise ValueError("units must be a list")
    lines = []
    for unit in units:
        if not isinstance(unit, (list, tuple)) or len(unit) != 3 or any(type(v) is not int for v in unit):
            raise ValueError("every unit is a triple of ints")
        a, b, c = unit
        if a == 0 and b == 0:
            continue
        g = gcd(gcd(abs(a), abs(b)), abs(c))
        a, b, c = a // g, b // g, c // g
        if a < 0 or (a == 0 and b < 0):
            a, b, c = -a, -b, -c
        if (a, b, c) not in lines:
            lines.append((a, b, c))
    meeting = {}
    for i in range(len(lines)):
        for j in range(i + 1, len(lines)):
            a1, b1, c1 = lines[i]
            a2, b2, c2 = lines[j]
            det = a1 * b2 - a2 * b1
            if det == 0:
                continue
            point = (Fraction(b1 * c2 - b2 * c1, det), Fraction(a2 * c1 - a1 * c2, det))
            meeting.setdefault(point, set()).update((i, j))
    return 1 + len(lines) + sum(len(through) - 1 for through in meeting.values())


def max_regions(width, dim):
    if type(width) is not int or type(dim) is not int or width < 0 or dim < 0:
        raise ValueError("width and dim must be non-negative ints")
    return sum(comb(width, j) for j in range(dim + 1))''',
    explanation=r'''The formula `1 + L + sum of (m - 1)` is the standard way to count the cells of a line arrangement: start with one region, add each line one by one, and a new line adds one region plus one more for every earlier line it crosses at a **new** point. Three lines through one point add `1 + 1 + 1` less than three lines in general position would, which is what the `(m - 1)` per meeting point does: a point where `m` lines meet contributes `m - 1` instead of the `m (m - 1) / 2` pairs it contains.

Three details decide whether the count is right. Duplicates must be merged **before** the pairs are looked at (divide by the gcd and fix the sign), otherwise one line is counted as `L = 2` and "crosses" itself nowhere but adds a region. The meeting points must be exact fractions, since three float lines that really meet at a point rarely give three identical floats. And a unit with `a = b = 0` has no kink at all. `max_regions` is the count for lines in general position (every pair crosses, no three share a point): for two inputs it is `1 + width + width * (width - 1) / 2`, the number the lesson compares with random networks.''',
    hints=[
        r'''Normalise each triple: divide by the gcd of the three numbers, then flip signs so the first non-zero of `a`, `b` is positive. Then equal lines are equal triples.''',
        r'''Solve two lines with Cramer's rule: `det = a1 * b2 - a2 * b1`; `det == 0` means parallel.''',
        r'''Collect, for each meeting point, the set of line indices through it; the point adds `len(set) - 1`.''',
    ],
),
]
