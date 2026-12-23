# Neural networks 00.04 (Loss functions): softmax cross-entropy with label smoothing from logits, a binary cross-entropy head with a cache, and a gradient checker.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/nn-00-04-loss-functions.py
LECTURE = 'neural-networks/00-perceptrons-mlps-and-backpropagation/04-loss-functions-mse-bce-softmax-cross-entropy/README.md'

PROBLEMS = [
P(
    slug='nn00-04-softmax-cross-entropy', title='Softmax Cross-Entropy With Label Smoothing', topic='ml-from-scratch', difficulty='intermediate', module=LECTURE,
    description='From raw logits, return the cross-entropy loss and its gradient with respect to the logits, stable for huge logits and with label smoothing.',
    related=[
        {'slug': 'softmax', 'why': 'The same shift by the largest value, without the loss.'},
        {'slug': 'logistic-regression-step', 'why': 'The two-class case: a sigmoid and its log loss.'},
    ],
    statement=r'''Write `cross_entropy(logits, target, smoothing=0.0)` for one example.

- `logits` is a non-empty list or tuple of finite numbers (`int` or `float`, not `bool`), one per class.
- `target` is the index of the right class: an `int` (not `bool`) from `0` to `len(logits) - 1`.
- `smoothing` is a number from `0.0` to `1.0` (not `bool`). The target distribution is `t[k] = smoothing / K + (1 - smoothing)` for the right class and `smoothing / K` for every other class, where `K = len(logits)`.

Return `(loss, gradient)`:

- `loss = -sum(t[k] * ln p[k])`, where `p` is the softmax of the logits, as a `float`;
- `gradient[k] = p[k] - t[k]`, a new list of `K` floats.

The function must work for logits of any size: `[1000, 1002, 995]` must not overflow and `[-1000.0, 0.0]` must not take the log of 0. Do not form `ln p` by taking the log of a probability: use `ln p[k] = z[k] - c - ln(sum(exp(z - c)))` with `c = max(logits)`.

Raise `ValueError` for any input that breaks the rules above.

**Examples**

```python
loss, grad = cross_entropy([2.0, 1.0, 0.1], 0)
round(loss, 6)                       # 0.41703
[round(g, 6) for g in grad]          # [-0.340999, 0.242433, 0.098566]
cross_entropy([-1000.0, 0.0], 0)[0]  # 1000.0
```''',
    starter=r'''import math


def cross_entropy(logits, target, smoothing=0.0):
    """Return (loss, gradient) for one example, computed from the logits."""
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False


def naive(logits, k, a):
    exps = [math.exp(z) for z in logits]
    s = sum(exps)
    p = [e / s for e in exps]
    t = [a / len(logits) + ((1 - a) if j == k else 0) for j in range(len(logits))]
    return -sum(tj * math.log(pj) for tj, pj in zip(t, p)), [pj - tj for pj, tj in zip(p, t)]


loss, grad = cross_entropy([2.0, 1.0, 0.1], 0)
assert type(loss) is float and abs(loss - 0.41703001627783354) < 1e-12
assert isinstance(grad, list) and len(grad) == 3 and all(abs(g - w) < 1e-12 for g, w in zip(grad, [-0.34099886111408, 0.24243297070471, 0.09856589040932]))
for logits, k, a in (([0.5, -1.5, 2.0, 0.0], 2, 0.0), ([0.5, -1.5, 2.0, 0.0], 1, 0.1), ([3.0, 1.0, -1.0], 0, 0.3), ([-4.0, 4.0], 0, 1.0), ([1, 2, 3], 2, 0.2)):
    want_loss, want_grad = naive(logits, k, a)
    got_loss, got_grad = cross_entropy(logits, k, a)
    assert abs(got_loss - want_loss) < 1e-12 and all(abs(g - w) < 1e-12 for g, w in zip(got_grad, want_grad)), (logits, k, a)
assert abs(cross_entropy([1000, 1002, 995], 1)[0] - 0.12773) < 1e-5
assert cross_entropy([-1000.0, 0.0], 0)[0] == 1000.0 and cross_entropy([0.0, -1000.0], 0)[0] == 0.0
assert cross_entropy([5000.0, 5000.0], 1)[0] == math.log(2) and cross_entropy([5000.0, 5000.0], 1)[1] == [0.5, -0.5]
assert abs(cross_entropy([-1e4, 0.0, 0.0], 0, 0.1)[1][0] + 0.9 + 0.1 / 3) < 1e-12
a, b = cross_entropy([1.0, 2.0, 3.0], 1), cross_entropy([101.0, 102.0, 103.0], 1)
assert abs(a[0] - b[0]) < 1e-9 and all(abs(x - y) < 1e-9 for x, y in zip(a[1], b[1]))
assert abs(sum(cross_entropy([0.3, -2.0, 4.0, 1.1], 3, 0.25)[1])) < 1e-12
assert cross_entropy([7.0], 0) == (0.0, [0.0]) and cross_entropy([7.0], 0, 0.5) == (0.0, [0.0])
assert cross_entropy((1.0, 2.0), 1)[0] == cross_entropy([1.0, 2.0], 1)[0]
gap = math.log((10 * (1 - 0.2) + 0.2) / 0.2)
assert max(abs(g) for g in cross_entropy([gap] + [0.0] * 9, 0, 0.2)[1]) < 1e-12
uniform = cross_entropy([3.0, 3.0, 3.0, 3.0], 2, 1.0)
assert abs(uniform[0] - math.log(4)) < 1e-12 and all(abs(g) < 1e-12 for g in uniform[1])
smooth_loss = cross_entropy([4.0, 0.0, 0.0], 0, 0.2)[0]
assert smooth_loss > cross_entropy([4.0, 0.0, 0.0], 0, 0.0)[0] and abs(smooth_loss - naive([4.0, 0.0, 0.0], 0, 0.2)[0]) < 1e-12
seen = [1.0, 2.0, 3.0]
cross_entropy(seen, 0, 0.1)
assert seen == [1.0, 2.0, 3.0]
first, second = cross_entropy(seen, 1)[1], cross_entropy(seen, 1)[1]
first[0] = 99.0
assert second[0] != 99.0
for bad in ([], (), None, "abc", 5, [1.0, "x"], [1.0, None], [1.0, float("nan")], [1.0, float("inf")], [float("-inf"), 0.0], [True, 1.0], [[1.0], [2.0]]):
    assert raises(ValueError, cross_entropy, bad, 0), bad
for bad in (-1, 3, 2.0, True, False, "0", None, [0], 10):
    assert raises(ValueError, cross_entropy, [1.0, 2.0, 3.0], bad), bad
assert cross_entropy([1.0, 2.0], 0)[0] > 0 and cross_entropy([1.0, 2.0], 1)[0] > 0
assert raises(ValueError, cross_entropy, [1.0, 2.0], 2)
for bad in (-0.1, 1.1, float("nan"), True, "0.1", None, float("inf")):
    assert raises(ValueError, cross_entropy, [1.0, 2.0], 0, bad), bad
assert cross_entropy([1.0, 2.0], 0, 0)[0] == cross_entropy([1.0, 2.0], 0)[0] and cross_entropy([1.0, 2.0], 0, 1)[0] > 0
assert type(cross_entropy([1, 2], 0)[0]) is float''',
    solution=r'''import math


def _is_number(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def cross_entropy(logits, target, smoothing=0.0):
    if not isinstance(logits, (list, tuple)) or not logits or not all(_is_number(z) for z in logits):
        raise ValueError("logits must be a non-empty list of finite numbers")
    k = len(logits)
    if not isinstance(target, int) or isinstance(target, bool) or not 0 <= target < k:
        raise ValueError("target must be a class index")
    if not _is_number(smoothing) or not 0.0 <= smoothing <= 1.0:
        raise ValueError("smoothing must be between 0 and 1")
    c = max(logits)
    shifted = [z - c for z in logits]
    log_sum = math.log(sum(math.exp(s) for s in shifted))
    log_p = [s - log_sum for s in shifted]
    probs = [math.exp(lp) for lp in log_p]
    targets = [smoothing / k + ((1.0 - smoothing) if j == target else 0.0) for j in range(k)]
    loss = -sum(t * lp for t, lp in zip(targets, log_p)) + 0.0
    return float(loss), [p - t for p, t in zip(probs, targets)]''',
    explanation=r'''The loss of one example is `LSE(z) - z[target]` when the target is one-hot, and the gradient is `p - t`. Both come from the log-probabilities, `ln p[k] = (z[k] - c) - ln(sum(exp(z - c)))` with `c = max(z)`, so no exponent is ever positive and no probability is turned back into a log. Label smoothing only changes `t`, so the same two lines serve every smoothing from 0 (the usual one-hot loss) to 1 (a uniform target, whose gradient is zero when all logits are equal).

Three details the tests check: the gradient entries add up to zero; shifting every logit by the same constant changes nothing; and a smoothed target is reached at a finite logit gap, `ln((K(1 - a) + a) / a)`. Checking the inputs first (a `bool` is an `int` in Python, so it needs its own test) keeps a bad call from turning into a silent wrong number.''',
    hints=[
        r'''Subtract `max(logits)` before any `math.exp`. Then every exponent is at most 0.''',
        r'''Work with log-probabilities: `log_p[k] = shifted[k] - log(sum(exp(shifted)))`. The probabilities for the gradient are `exp(log_p[k])`, and the loss never needs `log(p)`.''',
        r'''Build the smoothed target as `smoothing / K` for every class and add `1 - smoothing` to the right class. `isinstance(True, int)` is `True`, so reject `bool` explicitly.''',
    ],
),
P(
    slug='nn00-04-bce-logits-head', title='A Binary Loss Head That Remembers Its Batch', topic='ml-from-scratch', difficulty='intermediate', module=LECTURE,
    description='A class with forward and backward: the stable binary cross-entropy from logits with an optional positive weight, and its gradient for the last batch.',
    related=[
        {'slug': 'logistic-regression-step', 'why': 'The same slope, sigmoid(z) - y, inside a training step.'},
        {'slug': 'nn00-04-softmax-cross-entropy', 'why': 'The many-class sibling of this loss.'},
    ],
    statement=r'''Write the class `BinaryHead(pos_weight=1.0)`, a binary cross-entropy that takes **logits** and remembers the last batch so that `backward` can return its gradient, the way a layer of a network does.

- `pos_weight` is a positive number (not `bool`, finite). Raise `ValueError` otherwise.
- `forward(logits, targets)` takes two lists (or tuples) of the same non-zero length. Every logit is a finite number (not `bool`); every target is a number from `0` to `1` (soft targets are allowed). Raise `ValueError` for anything else. It stores a **copy** of both, and returns the **mean** over the batch of

  `loss = -( pos_weight * y * ln(sigmoid(z)) + (1 - y) * ln(1 - sigmoid(z)) )`

  as a `float`. It must be exact for any logit, so `forward([-1000.0], [1.0])` is `1000.0` and no call may overflow.
- `backward()` returns a new list with the gradient of that mean loss with respect to each logit of the last `forward`: `(c * sigmoid(z) - pos_weight * y) / n`, where `c = 1 + (pos_weight - 1) * y` and `n` is the batch size. (With `pos_weight = 1` this is `(sigmoid(z) - y) / n`.) Calling it before any `forward` raises `RuntimeError`. It can be called again with the same result.

**Example**

```python
head = BinaryHead()
head.forward([0.0, 2.0], [1.0, 0.0])   # 1.4100... (the mean of ln 2 and 2.1269)
head.backward()                         # [-0.25, 0.4403...]
```''',
    starter=r'''import math


class BinaryHead:
    """Binary cross-entropy from logits, with a cache of the last batch."""
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False


def sig(z):
    return 1.0 / (1.0 + math.exp(-z))


def reference(zs, ys, pw=1.0):
    return sum(-(pw * y * math.log(sig(z)) + (1 - y) * math.log(1 - sig(z))) for z, y in zip(zs, ys)) / len(zs)


head = BinaryHead()
value = head.forward([0.0, 2.0], [1.0, 0.0])
assert type(value) is float and abs(value - (math.log(2) + math.log(1 + math.exp(2))) / 2) < 1e-12
assert all(abs(g - w) < 1e-12 for g, w in zip(head.backward(), [-0.25, sig(2.0) / 2]))
for zs, ys, pw in (([0.3, -1.2, 2.5, 0.0], [1, 0, 1, 0], 1.0), ([0.3, -1.2, 2.5, 0.0], [0.2, 1, 0.5, 0], 1.0), ([-3.0, 4.0, 0.5], [1, 1, 0], 3.0), ([2.0], [0.7], 0.5)):
    h = BinaryHead(pos_weight=pw)
    assert abs(h.forward(zs, ys) - reference(zs, ys, pw)) < 1e-12, (zs, ys, pw)
    eps = 1e-6
    for i in range(len(zs)):
        up, down = list(zs), list(zs)
        up[i] += eps
        down[i] -= eps
        numeric = (BinaryHead(pw).forward(up, ys) - BinaryHead(pw).forward(down, ys)) / (2 * eps)
        h.forward(zs, ys)
        assert abs(h.backward()[i] - numeric) < 1e-7, (zs, ys, pw, i)
assert BinaryHead().forward([-1000.0], [1.0]) == 1000.0 and BinaryHead().forward([1000.0], [0.0]) == 1000.0
assert BinaryHead().forward([1000.0], [1.0]) == 0.0 and BinaryHead().forward([-1000.0], [0.0]) == 0.0
big = BinaryHead()
big.forward([-1000.0, 1000.0, 0.0], [1.0, 0.0, 1.0])
assert big.backward() == [-1 / 3, 1 / 3, -1 / 6]
assert abs(BinaryHead(pos_weight=4).forward([0.0], [1.0]) - 4 * math.log(2)) < 1e-12 and abs(BinaryHead(pos_weight=4).forward([0.0], [0.0]) - math.log(2)) < 1e-12
weighted = BinaryHead(pos_weight=4)
weighted.forward([-2.0], [1.0])
assert abs(weighted.backward()[0] - 4 * (sig(-2.0) - 1)) < 1e-12
weighted.forward([-2.0], [0.0])
assert abs(weighted.backward()[0] - sig(-2.0)) < 1e-12
mean = BinaryHead()
one = BinaryHead().forward([1.0], [1])
assert abs(mean.forward([1.0, 1.0, 1.0, 1.0], [1, 1, 1, 1]) - one) < 1e-12
assert len(mean.backward()) == 4 and abs(mean.backward()[0] - (sig(1.0) - 1) / 4) < 1e-12
assert BinaryHead().forward((0.0, 1.0), (1, 0)) == BinaryHead().forward([0.0, 1.0], [1, 0])
cache = BinaryHead()
zs = [0.5, -0.5]
cache.forward(zs, [1.0, 0.0])
zs[0] = 50.0
want = [(sig(0.5) - 1) / 2, sig(-0.5) / 2]
assert all(abs(g - w) < 1e-12 for g, w in zip(cache.backward(), want))
out = cache.backward()
out[0] = 123.0
assert cache.backward()[0] != 123.0 and cache.backward() == cache.backward()
cache.forward([1.0], [1.0])
assert len(cache.backward()) == 1
assert raises(RuntimeError, BinaryHead().backward)
failed = BinaryHead()
failed.forward([1.0], [1.0])
assert raises(ValueError, failed.forward, [1.0, 2.0], [1.0]) and len(failed.backward()) == 1
for bad in (0, -1.0, float("nan"), float("inf"), True, "1", None):
    assert raises(ValueError, BinaryHead, bad), bad
for zs, ys in (([], []), ([1.0], [1.0, 0.0]), ([1.0, 2.0], [1.0]), ([1.0], [1.5]), ([1.0], [-0.1]), ([1.0], [float("nan")]), ([float("nan")], [1.0]), ([float("inf")], [1.0]), ([True], [1.0]), ([1.0], [True]), ("ab", [1, 0]), ([1.0, 2.0], {0: 1, 1: 0}), (None, [1.0]), ([1.0], None), ([1.0], ["1"])):
    assert raises(ValueError, BinaryHead().forward, zs, ys), (zs, ys)
assert BinaryHead().forward([0.0], [0]) > 0 and BinaryHead().forward([0.0], [1]) > 0 and BinaryHead().forward([0.0], [0.5]) > 0''',
    solution=r'''import math


def _is_number(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def _sigmoid(z):
    if z >= 0:
        return 1.0 / (1.0 + math.exp(-z))
    e = math.exp(z)
    return e / (1.0 + e)


class BinaryHead:
    def __init__(self, pos_weight=1.0):
        if not _is_number(pos_weight) or pos_weight <= 0:
            raise ValueError("pos_weight must be a positive number")
        self.pos_weight = float(pos_weight)
        self._z = None
        self._y = None

    def forward(self, logits, targets):
        if not isinstance(logits, (list, tuple)) or not isinstance(targets, (list, tuple)):
            raise ValueError("logits and targets must be lists")
        if not logits or len(logits) != len(targets):
            raise ValueError("need the same, non-zero, number of logits and targets")
        if not all(_is_number(z) for z in logits):
            raise ValueError("logits must be finite numbers")
        if not all(_is_number(y) and 0 <= y <= 1 for y in targets):
            raise ValueError("targets must be numbers between 0 and 1")
        z_copy = [float(z) for z in logits]
        y_copy = [float(y) for y in targets]
        total = 0.0
        for z, y in zip(z_copy, y_copy):
            c = 1.0 + (self.pos_weight - 1.0) * y
            total += (1.0 - y) * z + c * (max(-z, 0.0) + math.log1p(math.exp(-abs(z))))
        self._z = z_copy
        self._y = y_copy
        return total / len(z_copy)

    def backward(self):
        if self._z is None:
            raise RuntimeError("call forward first")
        n = len(self._z)
        return [((1.0 + (self.pos_weight - 1.0) * y) * _sigmoid(z) - self.pos_weight * y) / n for z, y in zip(self._z, self._y)]''',
    explanation=r'''The loss of one example is `(1 - y) * z + c * softplus(-z)` with `c = 1 + (pos_weight - 1) * y`, and `softplus(-z) = max(-z, 0) + ln(1 + exp(-|z|))`: the exponent is never positive, so a logit of -1000 gives 1000.0 instead of an overflow. Differentiating gives `c * sigmoid(z) - pos_weight * y`, which is `sigmoid(z) - y` when `pos_weight` is 1: probability minus target, divided by the batch size because the loss is a mean.

Two details are about being a layer and not a function: `forward` stores copies (the caller may change its lists afterwards), and a failed `forward` must leave the previous batch in place, which is why the new state is assigned only after every check has passed. `backward` builds a new list each time, so changing the answer does not change the next one.''',
    hints=[
        r'''Write the loss as `(1 - y) * z + c * (max(-z, 0) + log1p(exp(-abs(z))))`. Check it by hand for `z = 0`, where both labels give `ln 2` when `pos_weight = 1`.''',
        r'''The sigmoid itself overflows for very negative `z` if you write `1 / (1 + exp(-z))`; use `exp(z) / (1 + exp(z))` when `z < 0`.''',
        r'''Validate everything first and assign `self._z` and `self._y` last, as copies, so a rejected call does not damage the stored batch.''',
    ],
),
P(
    slug='nn00-04-gradient-check', title='Gradient Check for a Loss', topic='ml-from-scratch', difficulty='intermediate', module=LECTURE,
    description='Compare an analytic gradient with central differences and report the largest relative error and the entries that disagree.',
    related=[
        {'slug': 'scalar-reverse-autograd', 'why': 'The engine whose gradients this kind of check is used on.'},
        {'slug': 'linear-regression-gradient-descent', 'why': 'A hand-written gradient that deserves a check.'},
    ],
    statement=r'''Write `check_gradient(f, grad, x, eps=1e-6, tol=1e-6)`, the test you run on a loss you have just differentiated by hand.

- `f(point)` returns the loss at a list of numbers; `grad(point)` returns the list of partial derivatives claimed for that point.
- `x` is a non-empty list or tuple of finite numbers (not `bool`). `eps` and `tol` are finite numbers greater than 0 (not `bool`). Raise `ValueError` otherwise.
- Call `grad` once with a **copy** of `x`. It must return a list or tuple of finite numbers, one per entry of `x`; otherwise raise `ValueError`.
- For each index `i`, in order, build two **new** lists of floats, `x` with `eps` added to entry `i` and `x` with `eps` subtracted, call `f` on each, and take the **central difference** `numeric = (f_up - f_down) / (2 * eps)`. If `f` returns anything that is not a finite number, raise `ValueError`. Never change `x`, and never let a change `f` makes to its argument leak into the next call.
- The **relative error** of entry `i` is `abs(analytic - numeric) / max(abs(analytic), abs(numeric))`, or `0.0` when that maximum is `0`.

Return `(worst, bad)`: the largest relative error over all entries (a `float`), and the list of indices, in increasing order, whose relative error is **greater than** `tol`.

**Example**

```python
f = lambda v: sum(t * t for t in v)
check_gradient(f, lambda v: [2 * t for t in v], [1.0, -2.0, 0.5])    # (a tiny number, [])
check_gradient(f, lambda v: [2 * v[0], 3 * v[1], 2 * v[2]], [1.0, -2.0, 0.5])   # (0.3333..., [1])
```''',
    starter=r'''import math


def check_gradient(f, grad, x, eps=1e-6, tol=1e-6):
    """Return (largest relative error, indices whose relative error is above tol)."""
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False


def sig(z):
    return 1.0 / (1.0 + math.exp(-z))


square = lambda v: sum(t * t for t in v)
right = lambda v: [2 * t for t in v]
x = [1.0, -2.0, 0.5]
worst, bad = check_gradient(square, right, x)
assert type(worst) is float and worst < 1e-8 and bad == []
worst, bad = check_gradient(square, lambda v: [2 * v[0], 3 * v[1], 2 * v[2]], x)
assert abs(worst - 1 / 3) < 1e-6 and bad == [1]
worst, bad = check_gradient(square, lambda v: [-2 * t for t in v], [1.0, 0.0, 2.0])
assert bad == [0, 2] and abs(worst - 2.0) < 1e-6
assert check_gradient(square, lambda v: [2 * v[0], 0.0, 2 * v[2]], [1.0, 3.0, 2.0])[1] == [1]
assert check_gradient(square, right, [1, 2, 3])[1] == [] and check_gradient(square, right, (1.0, 2.0))[1] == []
mse_loss = lambda v: 0.5 * (sig(v[0]) - 1) ** 2
mse_ok = lambda v: [(sig(v[0]) - 1) * sig(v[0]) * (1 - sig(v[0]))]
mse_bug = lambda v: [sig(v[0]) - 1]
assert check_gradient(mse_loss, mse_ok, [-2.0])[1] == [] and check_gradient(mse_loss, mse_bug, [-2.0])[1] == [0]
bce_loss = lambda v: -math.log(sig(v[0]))
assert check_gradient(bce_loss, lambda v: [sig(v[0]) - 1], [-2.0])[1] == [] and check_gradient(bce_loss, mse_ok, [-2.0])[1] == [0]
cube = lambda v: v[0] ** 3
worst, bad = check_gradient(cube, lambda v: [3 * v[0] ** 2], [1.0], eps=0.1)
assert bad == [0] and abs(worst - 0.01 / 3.01) < 1e-9
assert check_gradient(cube, lambda v: [3 * v[0] ** 2], [1.0], eps=0.1, tol=0.01)[1] == []
assert check_gradient(square, lambda v: [2 * v[0]], [1.0], eps=0.1)[1] == [] and check_gradient(square, lambda v: [2 * v[0]], [1.0], eps=0.1)[0] < 1e-12
assert check_gradient(lambda v: v[0], lambda v: [2.0], [0.0], tol=0.5)[1] == [] and check_gradient(lambda v: v[0], lambda v: [2.0], [0.0], tol=0.4999)[1] == [0]
assert check_gradient(lambda v: 1e-8 * v[0], lambda v: [2e-8], [0.0])[1] == [0]
assert check_gradient(lambda v: 3.0, lambda v: [1.0], [1.0])[1] == [0] and check_gradient(lambda v: v[0] ** 2, lambda v: [0.0], [1.0])[1] == [0]
assert check_gradient(lambda v: 3.0, lambda v: [0.0, 0.0], [1.0, 2.0]) == (0.0, [])
mine = [1.0, 2.0]
def f_mutating(v):
    total = v[0] ** 2 + v[1] ** 2
    v[0] = 99.0
    v[1] = -99.0
    return total
def g_mutating(v):
    out = [2 * v[0], 2 * v[1]]
    v[0] = 7.0
    return out
assert check_gradient(f_mutating, g_mutating, mine)[1] == [] and mine == [1.0, 2.0]
tup = (1.0, 2.0)
assert check_gradient(square, right, tup)[1] == [] and tup == (1.0, 2.0)
calls = []
def f_record(v):
    calls.append(list(v))
    return sum(v)
check_gradient(f_record, lambda v: [1.0, 1.0], [1.0, 5.0], eps=0.5)
assert calls == [[1.5, 5.0], [0.5, 5.0], [1.0, 5.5], [1.0, 4.5]]
for bad_x in ([], (), None, "ab", 3, [1.0, "a"], [float("nan")], [float("inf")], [True], [None]):
    assert raises(ValueError, check_gradient, square, right, bad_x), bad_x
for eps in (0, -1e-6, float("nan"), float("inf"), True, "1e-6", None):
    assert raises(ValueError, check_gradient, square, right, [1.0], eps), eps
for tol in (0, -1.0, float("nan"), True, None):
    assert raises(ValueError, check_gradient, square, right, [1.0], 1e-6, tol), tol
for wrong in ([1.0], [1.0, 2.0, 3.0], None, 5, "ab", [float("nan"), 1.0], [float("inf"), 1.0], [True, 1.0]):
    assert raises(ValueError, check_gradient, square, lambda v, w=wrong: w, [1.0, 2.0]), wrong
for value in (float("nan"), float("inf"), None, "1", True):
    assert raises(ValueError, check_gradient, lambda v, r=value: r, lambda v: [1.0], [1.0]), value''',
    solution=r'''import math


def _finite(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def check_gradient(f, grad, x, eps=1e-6, tol=1e-6):
    if not isinstance(x, (list, tuple)) or not x or not all(_finite(v) for v in x):
        raise ValueError("x must be a non-empty list of finite numbers")
    if not _finite(eps) or eps <= 0 or not _finite(tol) or tol <= 0:
        raise ValueError("eps and tol must be positive numbers")
    analytic = grad(list(x))
    if not isinstance(analytic, (list, tuple)) or len(analytic) != len(x) or not all(_finite(g) for g in analytic):
        raise ValueError("grad must return one finite number per entry of x")
    worst = 0.0
    bad = []
    for i in range(len(x)):
        up = [float(v) for v in x]
        down = list(up)
        up[i] += eps
        down[i] -= eps
        f_up, f_down = f(up), f(down)
        if not _finite(f_up) or not _finite(f_down):
            raise ValueError("f must return finite numbers")
        numeric = (f_up - f_down) / (2.0 * eps)
        scale = max(abs(analytic[i]), abs(numeric))
        error = 0.0 if scale == 0.0 else abs(analytic[i] - numeric) / scale
        worst = max(worst, error)
        if error > tol:
            bad.append(i)
    return worst, bad''',
    explanation=r'''The central difference `(f(x + eps) - f(x - eps)) / (2 eps)` has an error of order `eps**2` and a rounding error of order `1e-16 / eps`, which is why the default `eps` is near `1e-6` and not smaller. The forward difference is only accurate to order `eps`, and the tests include a case (`x**2` with `eps = 0.1`) where the two methods disagree.

The relative error `|a - n| / max(|a|, |n|)` is the one used in the CS231n notes: an absolute error of `1e-8` is huge for a gradient of size `2e-8` and nothing for a gradient of size `1`. The two edge cases are a gradient that is exactly 0 on both sides (error 0, nothing to flag) and one that is 0 on only one side (error 1, flagged), which is what a gradient that returns zeros by mistake looks like. Passing fresh lists to `f` and a copy to `grad` keeps a function that edits its argument from corrupting the check.''',
    hints=[
        r'''Build `up` and `down` as new lists of floats for every index, so one call's changes cannot reach another.''',
        r'''The error of an entry is `0.0` when `max(abs(a), abs(n))` is `0`; otherwise `abs(a - n)` divided by that maximum. Flag it only when it is **greater** than `tol`.''',
        r'''`worst` is the maximum over all entries, not the last entry's error, and `bad` lists indices in increasing order.''',
    ],
),
]
