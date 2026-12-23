# Neural networks 00.00 (the perceptron): the learning rule as a class, Novikoff's bound from a given separator, and the pocket idea for data no line separates.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/nn-00-00-perceptron.py
LECTURE = 'neural-networks/00-perceptrons-mlps-and-backpropagation/00-biological-neurons-to-artificial-perceptrons/README.md'

PROBLEMS = [
P(
    slug='nn00-00-perceptron-trainer', title='Perceptron Trainer: Rosenblatt\'s Rule as a Class', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a perceptron that learns only from its mistakes, counts its updates, and says whether it converged.',
    related=[
        {'slug': 'logistic-regression-step', 'why': 'The same weighted sum, with a smooth output and a gradient step.'},
        {'slug': 'mlp-forward-pass', 'why': 'Layers of the same weighted sum, made smooth.'},
    ],
    statement=r'''Write the class `Perceptron`.

- `Perceptron(eta=1.0)`: `eta` is the learning rate and must be a number greater than 0 (a `bool` is not a number here); otherwise raise `ValueError`.
- `fit(points, labels, max_epochs=1000)`: `points` is a non-empty list of equal-length lists or tuples of numbers (at least one number each), `labels` a list of the same length holding the integers `1` and `-1` (not `True`, not `1.0`). Anything else raises `ValueError`, and so does a `max_epochs` that is not an integer of at least 1.

  Start from `w = [0.0, ...]` (one entry per feature) and `b = 0.0`. Make passes over the points **in the given order**. On a point with `label * (w . x + b) <= 0` (a score of exactly 0 counts as a mistake) do `w[i] += eta * label * x[i]` for every `i` and `b += eta * label`, and count one update. A pass with no update ends the run with `converged = True`; if `max_epochs` passes all had an update, stop with `converged = False`. Every call to `fit` starts again from zero.

  `fit` returns the number of updates and sets the attributes `w` (a list), `b`, `updates`, `epochs` (how many passes were made, counting the last, clean one) and `converged`. Before `fit`, `w` and `b` are `None`.
- `predict(x)`: `1` if `w . x + b > 0`, else `-1`. Before `fit` raise `RuntimeError`; an `x` of the wrong length raises `ValueError`.

**Example**

```python
p = Perceptron()
p.fit([(2, 1), (1, 3), (3, 2), (0, 2)], [1, -1, 1, -1])   # 4 updates
p.w, p.b, p.epochs, p.converged                            # ([4.0, -2.0], 0.0, 2, True)
```''',
    starter=r'''class Perceptron:
    def __init__(self, eta=1.0):
        ...

    def fit(self, points, labels, max_epochs=1000):
        ...

    def predict(self, x):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

HAND = [(2, 1), (1, 3), (3, 2), (0, 2)]
HAND_Y = [1, -1, 1, -1]
p = Perceptron()
assert p.w is None and p.b is None
assert p.fit(HAND, HAND_Y) == 4
assert p.w == [4.0, -2.0] and p.b == 0.0 and p.updates == 4 and p.epochs == 2 and p.converged is True
assert all(type(v) is float for v in p.w) and type(p.b) is float
assert [p.predict(x) for x in HAND] == HAND_Y
assert p.predict((0, 0)) == -1 and p.predict((1, 0)) == 1
half1 = Perceptron(eta=0.5)
assert half1.fit([(5,), (7,), (1,), (2,)], [1, 1, -1, -1]) == 8 and half1.w == [0.5] and half1.b == -2.0
whole = Perceptron(eta=1)
whole.fit(HAND, HAND_Y)
assert all(type(v) is float for v in whole.w) and type(whole.b) is float
half = Perceptron(eta=0.5)
assert half.fit(HAND, HAND_Y) == 4 and half.w == [2.0, -1.0] and half.b == 0.0
big = Perceptron(eta=100)
assert big.fit(HAND, HAND_Y) == 4 and big.w == [400.0, -200.0]
assert p.fit(HAND, HAND_Y) == 4 and p.w == [4.0, -2.0]
reordered = Perceptron()
assert reordered.fit([HAND[1], HAND[0], HAND[3], HAND[2]], [-1, 1, -1, 1]) == 4 and reordered.converged and reordered.w == [3.0, -3.0] and reordered.epochs == 3
xor = Perceptron()
assert xor.fit([(0, 0), (0, 1), (1, 0), (1, 1)], [-1, 1, 1, -1], max_epochs=10) == 40
assert xor.converged is False and xor.epochs == 10
assert xor.updates == xor.fit([(0, 0), (0, 1), (1, 0), (1, 1)], [-1, 1, 1, -1], max_epochs=10)
one = Perceptron()
assert one.fit([(5,), (7,), (1,), (2,)], [1, 1, -1, -1]) == 8 and one.converged and one.w == [1.0] and one.b == -4.0
assert one.predict((6,)) == 1 and one.predict((0,)) == -1
single = Perceptron()
assert single.fit([(3, 4)], [-1]) == 1 and single.w == [-3.0, -4.0] and single.b == -1.0 and single.epochs == 2
assert Perceptron().fit([(1, 1)], [1], max_epochs=1) == 1
capped = Perceptron()
capped.fit([(1, 1)], [1], max_epochs=1)
assert capped.converged is False and capped.epochs == 1
floaty = Perceptron(eta=0.25)
floaty.fit([(2.5, 1.0), (-1.0, 3.0)], [1, -1])
assert floaty.converged and all(isinstance(v, float) for v in floaty.w) and isinstance(floaty.b, float)
assert raises(RuntimeError, Perceptron().predict, (1, 2))
assert raises(ValueError, p.predict, (1,)) and raises(ValueError, p.predict, (1, 2, 3))
for bad in (0, -1, True, "1", None):
    assert raises(ValueError, Perceptron, bad), bad
for pts, ys in (([], []), ([(1, 2)], [1, -1]), ([(1, 2), (3,)], [1, 1]), ([(1, 2)], [0]), ([(1, 2)], [True]), ([(1, 2)], [1.0]), ([()], [1]), ([(1, "a")], [1]), ([(1, 2)], [2])):
    assert raises(ValueError, Perceptron().fit, pts, ys), (pts, ys)
for bad in (0, -3, 2.5, True, None):
    assert raises(ValueError, Perceptron().fit, HAND, HAND_Y, bad), bad''',
    solution=r'''class Perceptron:
    def __init__(self, eta=1.0):
        if type(eta) not in (int, float) or eta <= 0:
            raise ValueError("eta must be a number greater than 0")
        self.eta = eta
        self.w = None
        self.b = None
        self.updates = 0
        self.epochs = 0
        self.converged = False

    def fit(self, points, labels, max_epochs=1000):
        if type(max_epochs) is not int or max_epochs < 1:
            raise ValueError("max_epochs must be an integer of at least 1")
        if not isinstance(points, (list, tuple)) or not points or len(points) != len(labels):
            raise ValueError("points and labels must be non-empty and of the same length")
        d = len(points[0]) if isinstance(points[0], (list, tuple)) else 0
        if d < 1:
            raise ValueError("every point needs at least one number")
        for x in points:
            if not isinstance(x, (list, tuple)) or len(x) != d or any(type(v) not in (int, float) for v in x):
                raise ValueError("every point must be a sequence of d numbers")
        for y in labels:
            if type(y) is not int or y not in (1, -1):
                raise ValueError("labels must be the integers 1 and -1")
        w = [0.0] * d
        b = 0.0
        updates = 0
        epochs = 0
        converged = False
        while epochs < max_epochs and not converged:
            epochs += 1
            changed = False
            for x, y in zip(points, labels):
                if y * (sum(wi * xi for wi, xi in zip(w, x)) + b) <= 0:
                    w = [wi + self.eta * y * xi for wi, xi in zip(w, x)]
                    b += self.eta * y
                    updates += 1
                    changed = True
            converged = not changed
        self.w, self.b, self.updates, self.epochs, self.converged = w, b, updates, epochs, converged
        return updates

    def predict(self, x):
        if self.w is None:
            raise RuntimeError("fit must be called first")
        if len(x) != len(self.w):
            raise ValueError("x has the wrong length")
        return 1 if sum(wi * xi for wi, xi in zip(self.w, x)) + self.b > 0 else -1''',
    explanation=r'''The rule is the whole algorithm: score each point, and only when `label * score <= 0` move the weights by `eta * label * x`. Two details carry the lesson. A score of exactly 0 counts as a mistake, because from all-zero weights every score is 0 and a strict `< 0` would never update anything. And `epochs` counts the last, clean pass too: the run ends because a whole pass found nothing to fix, so a run that needs 4 updates in the first pass still takes 2 passes. `predict` uses `> 0`, so a point on the line is classed `-1`.

On data with no separating line (XOR) no pass is ever clean, so the loop must be bounded by `max_epochs` and report `converged = False`.''',
    hints=[
        r'''Validate everything first, then run the passes: one `while` loop that stops at `max_epochs` or after a pass with no update.''',
        r'''The mistake test is `y * (w . x + b) <= 0`, with `<=`: from zero weights every score is 0.''',
        r'''`epochs` includes the final clean pass, and `fit` starts from zero every time it is called.''',
    ],
),
P(
    slug='nn00-00-novikoff-bound', title='Novikoff Bound From a Separator', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Given points, labels and a candidate separating line, compute R, the geometric margin and the mistake bound (R/gamma) squared, or refuse a line that separates nothing.',
    related=[
        {'slug': 'logistic-regression-step', 'why': 'Another model that scores points with w . x + b.'},
        {'slug': 'softmax', 'why': 'Another function that must be checked on bad input before it is trusted.'},
    ],
    statement=r'''Write `novikoff_bound(points, labels, w, b)`.

`points` is a non-empty list of equal-length lists or tuples of numbers, `labels` a list of the integers `1` and `-1` of the same length, `w` a list or tuple of numbers with one entry per feature, and `b` a number. Anything else raises `ValueError` (a `bool` is not a number or a label here), and so does a separator with `w` all zeros and `b == 0`.

Return `(R, gamma, bound)` as floats:

- `R` is the largest length of a point written with an extra input 1: `max(sqrt(|x|^2 + 1))`.
- `gamma` is the smallest `label * (w . x + b)`, divided by the length of the separator `(w, b)`, that is `sqrt(|w|^2 + b^2)`.
- `bound` is `(R / gamma) ** 2`.

If `gamma <= 0`, the line does not separate every point (a point exactly on it does not count as separated): return `None`.

**Example**

```python
novikoff_bound([(2, 1), (1, 3), (3, 2), (0, 2)], [1, -1, 1, -1], (1, -1), 0)   # (3.7416..., 0.7071..., 28.0...)
```''',
    starter=r'''def novikoff_bound(points, labels, w, b):
    ...''',
    tests=r'''import math

def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def close(got, want):
    return abs(got - want) < 1e-9

HAND = [(2, 1), (1, 3), (3, 2), (0, 2)]
HAND_Y = [1, -1, 1, -1]
R, gamma, bound = novikoff_bound(HAND, HAND_Y, (1, -1), 0)
assert close(R, math.sqrt(14)) and close(gamma, 1 / math.sqrt(2)) and close(bound, 28.0)
assert all(type(v) is float for v in (R, gamma, bound))
R, gamma, bound = novikoff_bound(HAND, HAND_Y, [4, -2], 0)
assert close(R, math.sqrt(14)) and close(gamma, 2 / math.sqrt(20)) and close(bound, 70.0)
assert close(novikoff_bound(HAND, HAND_Y, (40, -20), 0)[2], 70.0) and close(novikoff_bound(HAND, HAND_Y, (40, -20), 0)[1], gamma)
R, gamma, bound = novikoff_bound([(1,), (3,)], [-1, 1], [1], -2)
assert close(R, math.sqrt(10)) and close(gamma, 1 / math.sqrt(5)) and close(bound, 50.0)
assert close(novikoff_bound([(0, 0)], [1], (0, 0), 3)[1], 1.0) and close(novikoff_bound([(0, 0)], [1], (0, 0), 3)[0], 1.0)
assert novikoff_bound(HAND, HAND_Y, (-1, 1), 0) is None
assert novikoff_bound(HAND, HAND_Y, (0, 1), -2) is None
assert novikoff_bound([(1, 0), (-1, 0)], [1, -1], (0, 1), 0) is None
assert novikoff_bound([(1, 0), (-1, 0)], [1, -1], (1, 0), 0) is not None
assert novikoff_bound([(0, 0), (0, 1), (1, 0), (1, 1)], [-1, 1, 1, -1], (1, 1), -0.5) is None
assert novikoff_bound([(1, 1), (-1, -1)], [1, -1], (0, 0), 1) is None
assert novikoff_bound([(1, 1), (-1, -1)], [1, -1], (0, 0), -1) is None
for call_args in (([], [], (1,), 0), ([(1,)], [1, -1], (1,), 0), ([(1,), (1, 2)], [1, 1], (1,), 0), ([(1, 2)], [1], (1,), 0), ([(1, 2)], [0], (1, 1), 0), ([(1, 2)], [True], (1, 1), 0), ([(1, 2)], [1], (0, 0), 0), ([(1, 2)], [1], (True, 1), 0), ([(1, 2)], [1], (1, 1), "0"), ([(1, "a")], [1], (1, 1), 0), ([(1, 2)], [1], (1, 1), True), ([(1, 2)], [1], (1, 1, 1), 0)):
    assert raises(ValueError, novikoff_bound, *call_args), call_args''',
    solution=r'''import math


def _number(v):
    return type(v) in (int, float)


def novikoff_bound(points, labels, w, b):
    if not isinstance(points, (list, tuple)) or not points or not isinstance(labels, (list, tuple)) or len(points) != len(labels):
        raise ValueError("points and labels must be non-empty and of the same length")
    if not isinstance(w, (list, tuple)) or not all(_number(v) for v in w) or not _number(b):
        raise ValueError("w must be a sequence of numbers and b a number")
    d = len(w)
    for x in points:
        if not isinstance(x, (list, tuple)) or len(x) != d or not all(_number(v) for v in x):
            raise ValueError("every point must have one number for each entry of w")
    for y in labels:
        if type(y) is not int or y not in (1, -1):
            raise ValueError("labels must be the integers 1 and -1")
    length = math.sqrt(sum(v * v for v in w) + b * b)
    if length == 0:
        raise ValueError("the separator (w, b) must not be all zeros")
    radius = max(math.sqrt(sum(v * v for v in x) + 1) for x in points)
    margin = min(y * (sum(wi * xi for wi, xi in zip(w, x)) + b) for x, y in zip(points, labels)) / length
    if margin <= 0:
        return None
    return float(radius), float(margin), float((radius / margin) ** 2)''',
    explanation=r'''Three things are easy to get wrong. `R` uses the point **with the extra 1**, `sqrt(|x|^2 + 1)`, because the bias is a weight on a constant input. The margin divides by the length of the whole separator `(w, b)`, not of `w` alone, so that `(w, b)` and `(40 w, 40 b)` give the same `gamma`. And a line that leaves any point on the wrong side, or exactly on the line, has `gamma <= 0` and no bound at all: the theorem needs a strict margin, so the function returns `None` rather than a number that means nothing.

For the lesson's four points and the line `x1 - x2 = 0` the margin is `1/sqrt(2)` and the bound 28; the best separator the lesson finds has a margin of about 1.01 and a bound of about 13.6. A better separator gives a smaller bound, and the theorem holds for every separator.''',
    hints=[
        r'''Validate the shapes and types first; a `bool` is an instance of `int`, so test `type(v)`.''',
        r'''`R` is the largest `sqrt(sum of squares + 1)`; the margin is the smallest `label * score`, divided by `sqrt(|w|^2 + b^2)`.''',
        r'''Return `None` when the smallest margin is 0 or negative, before dividing by it.''',
    ],
),
P(
    slug='nn00-00-pocket-perceptron', title='Pocket Perceptron: Best Weights Seen', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Run the perceptron rule on data that no line may separate, and return the weights that made the fewest mistakes on the whole training set.',
    related=[
        {'slug': 'nn00-00-perceptron-trainer', 'why': 'The plain rule, which has no answer when no line separates the data.'},
        {'slug': 'logistic-regression-step', 'why': 'A smooth loss that behaves on overlapping classes.'},
    ],
    statement=r'''Write `pocket(points, labels, epochs)`.

Run Rosenblatt's rule (learning rate 1, from `w = [0.0, ...]` and `b = 0.0`) for at most `epochs` passes over the points **in the given order**: on a point with `label * (w . x + b) <= 0`, do `w[i] += label * x[i]` for every `i` and `b += label`.

After every pass count the points of the **whole** training set with `label * (w . x + b) <= 0` (call them the errors). Keep ("put in the pocket") the weights of the first pass that had **strictly fewer** errors than every earlier one. The weights before any pass, all zeros, have `n` errors (every score is 0) and are the first thing in the pocket. If a pass leaves 0 errors, stop at once.

Return `(w, b, errors)` for the pocket: `w` a list of floats, `b` a float, `errors` an int.

Inputs: `points` a non-empty list of equal-length lists or tuples of numbers (at least one number each, no `bool`s), `labels` the integers `1` and `-1` (not `True`) of the same length, `epochs` an integer of at least 0. Anything else raises `ValueError`.

**Example**

```python
pocket([(2, 1), (1, 3), (3, 2), (0, 2)], [1, -1, 1, -1], 10)   # ([4.0, -2.0], 0.0, 0)
```''',
    starter=r'''def pocket(points, labels, epochs):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def count_errors(points, labels, w, b):
    return sum(1 for x, y in zip(points, labels) if y * (sum(wi * xi for wi, xi in zip(w, x)) + b) <= 0)

HAND = [(2, 1), (1, 3), (3, 2), (0, 2)]
HAND_Y = [1, -1, 1, -1]
assert pocket(HAND, HAND_Y, 10) == ([4.0, -2.0], 0.0, 0)
assert pocket(HAND, HAND_Y, 1) == ([4.0, -2.0], 0.0, 0)
assert pocket(HAND, HAND_Y, 0) == ([0.0, 0.0], 0.0, 4)
XOR = [(0, 0), (0, 1), (1, 0), (1, 1)]
XOR_Y = [-1, 1, 1, -1]
w, b, errors = pocket(XOR, XOR_Y, 50)
assert errors == count_errors(XOR, XOR_Y, w, b) and errors >= 1
assert type(errors) is int and type(b) is float and all(type(v) is float for v in w)
previous = 5
for epochs in range(0, 12):
    w, b, errors = pocket(XOR, XOR_Y, epochs)
    assert errors == count_errors(XOR, XOR_Y, w, b) and errors <= previous
    previous = errors
OVERLAP = [(0.0,), (1.0,), (2.0,), (3.0,), (4.0,), (5.0,)]
OVERLAP_Y = [-1, -1, 1, -1, 1, 1]
w, b, errors = pocket(OVERLAP, OVERLAP_Y, 100)
assert errors == count_errors(OVERLAP, OVERLAP_Y, w, b) and errors == 1
one, one_y = [(5, 5), (6, 5), (1, 1), (2, 1)], [1, 1, -1, -1]
w, b, errors = pocket(one, one_y, 100)
assert errors == 0 and count_errors(one, one_y, w, b) == 0
NOISY = [(-3, 1), (-2, -3), (2, -2), (0, -1), (-2, 3), (3, 0), (-2, 3)]
NOISY_Y = [1, 1, -1, 1, 1, 1, 1]
assert pocket(NOISY, NOISY_Y, 6) == ([0.0, 0.0], 3.0, 1)
assert pocket([(3,)], [1], 5) == ([3.0], 1.0, 0)
assert pocket([(3,)], [-1], 0) == ([0.0], 0.0, 1)
assert pocket(XOR, XOR_Y, 3) == pocket(XOR, XOR_Y, 3)
for bad in (([], [], 1), ([(1, 2)], [1, -1], 1), ([(1, 2), (1,)], [1, 1], 1), ([(1, 2)], [0], 1), ([(1, 2)], [True], 1), ([()], [1], 1), ([(1, True)], [1], 1), ([(1, 2)], [1], -1), ([(1, 2)], [1], 1.5), ([(1, 2)], [1], True)):
    assert raises(ValueError, pocket, *bad), bad''',
    solution=r'''def pocket(points, labels, epochs):
    if not isinstance(points, (list, tuple)) or not points or not isinstance(labels, (list, tuple)) or len(points) != len(labels):
        raise ValueError("points and labels must be non-empty and of the same length")
    if type(epochs) is not int or epochs < 0:
        raise ValueError("epochs must be an integer of at least 0")
    d = len(points[0]) if isinstance(points[0], (list, tuple)) else 0
    if d < 1:
        raise ValueError("every point needs at least one number")
    for x in points:
        if not isinstance(x, (list, tuple)) or len(x) != d or any(type(v) not in (int, float) for v in x):
            raise ValueError("every point must be a sequence of d numbers")
    for y in labels:
        if type(y) is not int or y not in (1, -1):
            raise ValueError("labels must be the integers 1 and -1")

    def score(w, b, x):
        return sum(wi * xi for wi, xi in zip(w, x)) + b

    w = [0.0] * d
    b = 0.0
    best = (list(w), b, len(points))
    for _ in range(epochs):
        for x, y in zip(points, labels):
            if y * score(w, b, x) <= 0:
                w = [wi + y * xi for wi, xi in zip(w, x)]
                b += y
        errors = sum(1 for x, y in zip(points, labels) if y * score(w, b, x) <= 0)
        if errors < best[2]:
            best = (list(w), b, errors)
        if errors == 0:
            break
    return best''',
    explanation=r'''The plain perceptron has nothing to return when no line separates the data: its weights at the end of the last pass can be worse than at an earlier pass (on Iris versicolor against virginica the mistakes per epoch wander between 2 and 4). The pocket changes one thing: after each pass, count the errors of the weights **on the whole set** and keep the best ones seen. That count is a fresh pass over the data, not the number of updates made during the pass, because the updates happen while the weights are changing.

Details that the tests pin down: the zero weights are the first candidate (`n` errors, every score is 0), a pass must be strictly better to replace the pocket (so the earliest of equal weights stays), and a clean pass ends the run. The result never gets worse as `epochs` grows.''',
    hints=[
        r'''The weights change during every pass, so what goes in the pocket is the weights **as they are at the end of the best pass**, not a reference you keep updating.''',
        r'''Count the errors after the pass over the whole set, with the same `<= 0` test.''',
        r'''Compare with `<` (strictly fewer), and start the pocket at the all-zero weights with `n` errors.''',
    ],
),
]
