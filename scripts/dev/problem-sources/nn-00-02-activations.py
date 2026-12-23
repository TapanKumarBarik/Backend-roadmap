# Neural networks, track 00, module 02 (activation functions): activations that stay finite, a checker for vanishing gradients, and a monitor for dead units.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/nn-00-02-activations.py
LECTURE = 'neural-networks/00-perceptrons-mlps-and-backpropagation/02-activation-functions-sigmoid-tanh-relu-gelu-swiglu/README.md'

PROBLEMS = [
P(
    slug='nn00-02-stable-activations', title='Activations That Do Not Overflow', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write sigmoid, softplus, SiLU and GELU so that none of them overflows, loses its tail to rounding, or fails on infinity.',
    related=[
        {'slug': 'nn00-04-softmax-cross-entropy', 'why': 'The same care with exp, in the softmax of module 04.'},
    ],
    statement=r'''Write four functions of one number `z`. Each must return a finite, correct answer for **every** finite `float`, including `1000.0` and `-1000.0`, where the textbook formulas fail.

- `sigmoid(z)`: $1 / (1 + e^{-z})$. No overflow: `sigmoid(-1000.0)` is `0.0` and `sigmoid(1000.0)` is `1.0`. Also `sigmoid(0.0)` is `0.5`.
- `softplus(z)`: $\ln(1 + e^{z})$, the smooth cousin of ReLU. `softplus(1000.0)` is `1000.0`, `softplus(-1000.0)` is `0.0`, `softplus(0.0)` is $\ln 2$.
- `silu(z)`: $z \cdot \sigma(z)$.
- `gelu(z)`: $z \cdot \Phi(z)$, with $\Phi$ the standard normal distribution function, $\Phi(z) = \tfrac12 \operatorname{erfc}(-z/\sqrt2)$. The tail must keep its relative accuracy: `gelu(-10.0)` is about `-7.62e-23`, not `0.0`.

Infinity is allowed as input: `sigmoid(inf)` is `1.0`, `sigmoid(-inf)` is `0.0`, `softplus(inf)` is `inf`, `softplus(-inf)` is `0.0`, `silu(inf)` and `gelu(inf)` are `inf`, and `silu(-inf)` and `gelu(-inf)` are `0.0`.

Bad input: a `bool` or anything that is not an `int` or `float` raises `TypeError`; `nan` raises `ValueError`.

**Example**

```python
sigmoid(2.0)    # 0.8807970779778823
gelu(1.0)       # 0.8413447460685429
```''',
    starter=r'''import math


def sigmoid(z):
    ...


def softplus(z):
    ...


def silu(z):
    ...


def gelu(z):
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

inf = float("inf")
assert sigmoid(0.0) == 0.5 and sigmoid(0) == 0.5
assert abs(sigmoid(2.0) - 0.8807970779778823) < 1e-12 and abs(sigmoid(-3.0) - 0.04742587317756678) < 1e-12
assert sigmoid(1000.0) == 1.0 and sigmoid(-1000.0) == 0.0 and sigmoid(inf) == 1.0 and sigmoid(-inf) == 0.0
assert sigmoid(-745.0) > 0.0 and abs(sigmoid(-700.0) / 9.85967654375977e-305 - 1) < 1e-9
assert all(abs(sigmoid(z) + sigmoid(-z) - 1.0) < 1e-12 for z in (0.1, 1.0, 5.0, 20.0, 36.0))
assert abs(softplus(0.0) - math.log(2)) < 1e-15 and abs(softplus(1.0) - 1.3132616875182228) < 1e-12
assert softplus(1000.0) == 1000.0 and softplus(-1000.0) == 0.0 and softplus(inf) == inf and softplus(-inf) == 0.0
assert abs(softplus(-30.0) / 9.357622968839299e-14 - 1) < 1e-9 and softplus(40.0) == 40.0 + math.log1p(math.exp(-40.0))
assert abs(softplus(5.0) - softplus(-5.0) - 5.0) < 1e-12
assert silu(0.0) == 0.0 and abs(silu(1.0) - 0.7310585786300049) < 1e-12 and abs(silu(-1.0) + 0.2689414213699951) < 1e-12
assert silu(1000.0) == 1000.0 and silu(-1000.0) == 0.0 and silu(inf) == inf and silu(-inf) == 0.0
assert abs(silu(-1.278) - (-0.27846454276107373)) < 1e-6
assert gelu(0.0) == 0.0 and abs(gelu(1.0) - 0.8413447460685429) < 1e-12 and abs(gelu(-1.0) + 0.15865525393145707) < 1e-12
assert abs(gelu(2.0) - 1.9544997361036416) < 1e-12 and abs(gelu(-0.752) - (-0.16999)) < 1e-4
assert abs(gelu(-10.0) / -7.619853024160527e-23 - 1) < 1e-9
assert abs(gelu(-6.0) / -5.919525870226167e-09 - 1) < 1e-8
assert gelu(1000.0) == 1000.0 and gelu(-1000.0) == 0.0 and gelu(inf) == inf and gelu(-inf) == 0.0
assert type(sigmoid(1)) is float and type(softplus(1)) is float and type(gelu(1)) is float
for f in (sigmoid, softplus, silu, gelu):
    assert raises(TypeError, f, True) and raises(TypeError, f, "1.0") and raises(TypeError, f, None) and raises(TypeError, f, [1.0])
    assert raises(ValueError, f, float("nan"))''',
    solution=r'''import math


def _check(z):
    if type(z) not in (int, float):
        raise TypeError("z must be an int or a float")
    if z != z:
        raise ValueError("z must not be nan")
    return float(z)


def sigmoid(z):
    z = _check(z)
    if z >= 0:
        return 1.0 / (1.0 + math.exp(-z))
    e = math.exp(z)
    return e / (1.0 + e)


def softplus(z):
    z = _check(z)
    return max(z, 0.0) + math.log1p(math.exp(-abs(z)))


def silu(z):
    z = _check(z)
    if z == float("-inf"):
        return 0.0
    return z * sigmoid(z)


def gelu(z):
    z = _check(z)
    if z == float("-inf"):
        return 0.0
    return z * 0.5 * math.erfc(-z / math.sqrt(2.0))''',
    explanation=r'''The textbook sigmoid `1 / (1 + exp(-z))` raises `OverflowError` for `z = -1000`, because `exp(1000)` is bigger than any float. The fix is to never exponentiate a large positive number: for `z >= 0` use `exp(-z)`, which is at most 1, and for `z < 0` rewrite the same value as `exp(z) / (1 + exp(z))`. The two forms are algebraically equal and each is safe on its side.

`softplus` has the same problem and a neater cure. $\ln(1 + e^z) = \max(z, 0) + \ln(1 + e^{-|z|})$: the exponent is always at most 0, and `log1p` keeps the digits when `exp(-|z|)` is tiny (for `z = -30` the answer is 9.36e-14, which `log(1 + 9.36e-14)` would round badly).

`gelu` is the lesson of the tail. Writing $\Phi(z)$ as $\tfrac12 (1 + \operatorname{erf}(z/\sqrt2))$ subtracts two numbers that are almost equal when `z` is very negative: `erf(-7.07)` is `-1.0` to the last digit, so `1 + erf` is exactly 0 and `gelu(-10)` comes out as 0 instead of -7.6e-23. `erfc` computes the tail directly, so the relative accuracy survives. The one place left to guard is $-\infty$, where `z * 0.0` would be `nan`.''',
    hints=[
        r'''For `z >= 0` the expression `exp(-z)` is safe. For `z < 0` write the sigmoid as `e / (1 + e)` with `e = exp(z)`.''',
        r'''`softplus(z) = max(z, 0) + log1p(exp(-abs(z)))` never exponentiates a positive number.''',
        r'''`math.erfc(x)` is `1 - erf(x)` computed without the subtraction. Use `erfc(-z / sqrt(2))` for the normal distribution function.''',
    ],
),
P(
    slug='nn00-02-gradient-flow-checker', title='Find Where the Gradient Vanishes', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='From the pre-activation of each layer and an activation, compute how much of the gradient reaches every layer, and list the layers below a floor.',
    related=[
        {'slug': 'nn00-02-stable-activations', 'why': 'The activations whose slopes are multiplied here.'},
    ],
    statement=r'''Backpropagation multiplies the gradient by the slope of the activation at each layer it crosses. Given the pre-activation of every layer, you can say how much of the gradient survives to each layer, from the activations alone.

Write two functions.

`gradient_factors(pre_activations, name)` takes `pre_activations`, a list of numbers `[z_1, ..., z_L]` (one per layer, layer 1 next to the input), and `name`, one of `"sigmoid"`, `"tanh"`, `"relu"`. It returns a list of `L` floats: entry `k - 1` is the product of the slopes at layers `k, k+1, ..., L`. That is the factor by which the gradient at the output has been multiplied when it arrives at layer `k`.

- sigmoid slope: $\sigma(z)(1 - \sigma(z))$. tanh slope: $1 - \tanh^2 z$. ReLU slope: `1.0` if `z > 0`, else `0.0`.

`vanishing_layers(pre_activations, name, floor)` returns the layer numbers (counting from 1, in increasing order) whose factor is **strictly below** `floor`.

Bad input raises `ValueError`: an empty list, an unknown `name`, an entry that is not an `int` or `float` (or is a `bool` or `nan`), and a `floor` that is not a number above 0.

**Example**

```python
gradient_factors([0, 0, 0], "sigmoid")            # [0.015625, 0.0625, 0.25]
vanishing_layers([0] * 10, "sigmoid", 1e-3)       # [1, 2, 3, 4, 5, 6]
```''',
    starter=r'''import math


def gradient_factors(pre_activations, name):
    ...


def vanishing_layers(pre_activations, name, floor):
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

assert gradient_factors([0, 0, 0], "sigmoid") == [0.015625, 0.0625, 0.25]
assert gradient_factors([0.0], "tanh") == [1.0] and gradient_factors([2.0], "relu") == [1.0] and gradient_factors([-2.0], "relu") == [0.0]
assert gradient_factors([0, 0, 0, 0], "tanh") == [1.0, 1.0, 1.0, 1.0]
f = gradient_factors([1.0, 2.0, 3.0], "tanh")
slopes = [1 - math.tanh(z) ** 2 for z in (1.0, 2.0, 3.0)]
assert len(f) == 3 and abs(f[2] - slopes[2]) < 1e-15 and abs(f[1] - slopes[1] * slopes[2]) < 1e-15 and abs(f[0] - slopes[0] * slopes[1] * slopes[2]) < 1e-15
g = gradient_factors([3.0, -3.0], "sigmoid")
s3 = 1 / (1 + math.exp(-3.0))
assert abs(g[1] - s3 * (1 - s3)) < 1e-15 and abs(g[0] - g[1] * s3 * (1 - s3)) < 1e-15
assert gradient_factors([1, 2, -1, 3], "relu") == [0.0, 0.0, 0.0, 1.0]
assert gradient_factors([1, 2, 0, 3], "relu") == [0.0, 0.0, 0.0, 1.0]
assert gradient_factors([5.0, 1.0, 2.0], "relu") == [1.0, 1.0, 1.0]
assert gradient_factors([0.0, 0.0], "relu") == [0.0, 0.0]
zs = [0.5, -0.5, 1.5]
assert gradient_factors(zs, "sigmoid")[0] == gradient_factors(zs[:], "sigmoid")[0] and zs == [0.5, -0.5, 1.5]
assert abs(gradient_factors([800.0, -800.0, 0.0], "sigmoid")[0]) < 1e-300
assert vanishing_layers([0] * 10, "sigmoid", 1e-3) == [1, 2, 3, 4, 5, 6]
assert vanishing_layers([0] * 10, "sigmoid", 0.25) == [1, 2, 3, 4, 5, 6, 7, 8, 9]
assert vanishing_layers([0] * 10, "sigmoid", 0.2500001) == list(range(1, 11))
assert vanishing_layers([0] * 10, "sigmoid", 1e-30) == []
assert vanishing_layers([0] * 10, "tanh", 0.5) == []
assert vanishing_layers([1, 2, -1, 3], "relu", 0.5) == [1, 2, 3]
assert vanishing_layers([1, 2, 3, 4], "relu", 0.5) == []
assert vanishing_layers([-1, 2, 3, 4], "relu", 0.5) == [1]
assert vanishing_layers([3.0] * 6, "sigmoid", 1e-3) == [1, 2, 3, 4]
assert vanishing_layers([2.5], "tanh", 0.5) == [1]
assert vanishing_layers((0, 0, 0), "sigmoid", 0.1) == [1, 2]
for bad in ([], (), None):
    assert raises(ValueError, gradient_factors, bad, "relu") and raises(ValueError, vanishing_layers, bad, "relu", 0.1)
for name in ("gelu", "", "Sigmoid", None, 3):
    assert raises(ValueError, gradient_factors, [0.0], name) and raises(ValueError, vanishing_layers, [0.0], name, 0.1)
for bad in ([True], ["1"], [None], [float("nan")], [0.0, float("nan")], [1.0, True, 2.0]):
    assert raises(ValueError, gradient_factors, bad, "sigmoid") and raises(ValueError, vanishing_layers, bad, "sigmoid", 0.1)
for floor in (0, -1, -0.5, "0.1", None, True, float("nan")):
    assert raises(ValueError, vanishing_layers, [0.0, 1.0], "sigmoid", floor), floor''',
    solution=r'''import math

def _sigmoid_slope(z):
    e = math.exp(-abs(z))
    return e / (1.0 + e) ** 2


_SLOPES = {
    "sigmoid": _sigmoid_slope,
    "tanh": lambda z: 1.0 - math.tanh(z) ** 2,
    "relu": lambda z: 1.0 if z > 0 else 0.0,
}


def _number(x):
    return type(x) in (int, float) and x == x


def gradient_factors(pre_activations, name):
    if name not in _SLOPES:
        raise ValueError("unknown activation")
    zs = list(pre_activations) if isinstance(pre_activations, (list, tuple)) else None
    if not zs:
        raise ValueError("need at least one layer")
    if not all(_number(z) for z in zs):
        raise ValueError("every pre-activation must be a number")
    slope = _SLOPES[name]
    factors = [0.0] * len(zs)
    running = 1.0
    for k in range(len(zs) - 1, -1, -1):
        running *= slope(float(zs[k]))
        factors[k] = running
    return factors


def vanishing_layers(pre_activations, name, floor):
    if not _number(floor) or floor <= 0:
        raise ValueError("floor must be a number above 0")
    factors = gradient_factors(pre_activations, name)
    return [k + 1 for k, f in enumerate(factors) if f < floor]''',
    explanation=r'''The factor at layer `k` is a running product from the output back, so one backward loop fills the whole list: start at 1.0, multiply by the slope of layer `L`, store, multiply by the slope of layer `L - 1`, store, and so on. That is exactly the shape of backpropagation.

Two details carry the tests. The sigmoid slope is written as $e/(1+e)^2$ with $e = e^{-|z|}$, which is the same number for `z` and `-z` and never exponentiates a large positive number, the same care as the previous problem, so a pre-activation of -800 gives 0 instead of an `OverflowError`. And the comparison with the floor is *strictly* below: a layer that sits exactly on the floor is not reported.

In the lesson's network the same list, computed from the real pre-activations, is what the gradient table shows at initialisation: factors that fall by a constant ratio per layer are the signature of a vanishing gradient.''',
    hints=[
        r'''Loop from the last layer to the first, keeping a running product.''',
        r'''Validate before computing: the name, the list, every entry (`bool` is an `int` in Python, so check `type(x)`), then the floor.''',
        r'''`vanishing_layers` is `gradient_factors` plus a filter with `<`, and layer numbers start at 1.''',
    ],
),
P(
    slug='nn00-02-dead-unit-monitor', title='Dead Unit Monitor', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Build a class that watches batches of pre-activations go by and reports the ReLU units that were never above zero on any example.',
    related=[
        {'slug': 'nn00-02-gradient-flow-checker', 'why': 'The other health check of this module: the gradient per layer.'},
    ],
    statement=r'''A ReLU unit is **dead on the data seen so far** if its pre-activation was never above `0` on any example. Write `UnitMonitor`, which watches the pre-activations of one layer batch by batch.

- `UnitMonitor(n_units)`: `n_units` is an `int` of at least 1 (not a `bool`); otherwise `ValueError`.
- `update(batch)`: `batch` is a list of rows; each row is a list or tuple of exactly `n_units` numbers (one per unit, `int` or `float`, not `bool`, not `nan`). It records the batch. An empty batch, a row of the wrong length, or a bad entry raises `ValueError` and records **nothing** from that batch, even the rows before the bad one.
- `examples_seen`: the number of rows recorded so far (a property).
- `dead_units()`: the sorted list of unit indices (from 0) that were never strictly above `0` in any recorded row. A pre-activation of exactly `0.0` does not count as active. If nothing has been recorded, raise `RuntimeError`.
- `fraction_dead()`: `len(dead_units()) / n_units`.
- `reset()`: forget everything.

**Example**

```python
m = UnitMonitor(3)
m.update([[1.0, -2.0, 0.0], [0.5, -1.0, 0.0]])
m.dead_units()      # [1, 2]
m.update([[-1.0, 3.0, 0.0]])
m.dead_units()      # [2]
```''',
    starter=r'''class UnitMonitor:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

m = UnitMonitor(3)
assert m.examples_seen == 0 and raises(RuntimeError, m.dead_units) and raises(RuntimeError, m.fraction_dead)
m.update([[1.0, -2.0, 0.0], [0.5, -1.0, 0.0]])
assert m.examples_seen == 2 and m.dead_units() == [1, 2]
m.update([[-1.0, 3.0, 0.0]])
assert m.examples_seen == 3 and m.dead_units() == [2]
assert abs(m.fraction_dead() - 1 / 3) < 1e-12
m.update([(0.0, 0.0, 1e-300)])
assert m.dead_units() == [] and m.fraction_dead() == 0.0
m.reset()
assert m.examples_seen == 0 and raises(RuntimeError, m.dead_units)
m.update([[-1, -2, -3]])
assert m.dead_units() == [0, 1, 2] and m.fraction_dead() == 1.0
n = UnitMonitor(2)
n.update([[1, -1]])
n.update([[-1, -1], [-1, -1]])
assert n.dead_units() == [1] and n.examples_seen == 3
n.update([[0, 0]])
assert n.dead_units() == [1] and n.examples_seen == 4
o = UnitMonitor(2)
assert raises(ValueError, o.update, [[5.0, 5.0], [1.0]]) and o.examples_seen == 0
assert raises(ValueError, o.update, [[5.0, 5.0], [1.0, float("nan")]]) and o.examples_seen == 0
assert raises(ValueError, o.update, [[5.0, 5.0], [1.0, True]]) and o.examples_seen == 0
o.update([[-1.0, -1.0]])
assert raises(ValueError, o.update, [[2.0, 2.0], [3.0, "x"]]) and o.examples_seen == 1 and o.dead_units() == [0, 1]
for bad in ([], (), [[]], [[1.0, 2.0, 3.0]], [[1.0]], [None], [1.0, 2.0], "ab", [[1.0, None]], [[1.0, [2.0]]]):
    assert raises(ValueError, o.update, bad), bad
assert o.examples_seen == 1 and o.dead_units() == [0, 1]
p = UnitMonitor(1)
p.update([[float("inf")]])
assert p.dead_units() == []
q = UnitMonitor(1)
q.update([[float("-inf")]])
assert q.dead_units() == [0]
for bad in (0, -1, 2.0, "3", None, True, False):
    assert raises(ValueError, UnitMonitor, bad), bad
a, b = UnitMonitor(2), UnitMonitor(2)
a.update([[1.0, -1.0]])
assert b.examples_seen == 0 and a.examples_seen == 1
r = UnitMonitor(2)
rows = [[1.0, -1.0], [-1.0, -1.0]]
r.update(rows)
rows[0][1] = 5.0
assert r.dead_units() == [1]''',
    solution=r'''class UnitMonitor:
    def __init__(self, n_units):
        if type(n_units) is not int or n_units < 1:
            raise ValueError("n_units must be an int of at least 1")
        self._n = n_units
        self.reset()

    def reset(self):
        self._active = [False] * self._n
        self._count = 0

    @property
    def examples_seen(self):
        return self._count

    def update(self, batch):
        if not isinstance(batch, (list, tuple)) or not batch:
            raise ValueError("a batch is a non-empty list of rows")
        seen = [False] * self._n
        for row in batch:
            if not isinstance(row, (list, tuple)) or len(row) != self._n:
                raise ValueError("every row needs one number per unit")
            for i, x in enumerate(row):
                if type(x) not in (int, float) or x != x:
                    raise ValueError("pre-activations must be numbers, not bool or nan")
                if x > 0:
                    seen[i] = True
        self._active = [a or s for a, s in zip(self._active, seen)]
        self._count += len(batch)

    def dead_units(self):
        if self._count == 0:
            raise RuntimeError("no examples seen yet")
        return [i for i, a in enumerate(self._active) if not a]

    def fraction_dead(self):
        return len(self.dead_units()) / self._n''',
    explanation=r'''The monitor keeps one flag per unit, "has been above 0 at least once", and nothing else: memory is `n_units` booleans however many examples go by, which is what you want when the monitor sits inside a training loop.

Atomic updates are the part worth thinking about. A batch with a bad row in the middle must not leave the earlier rows half recorded, or the counts silently disagree with the data. The solution validates and accumulates into a local `seen` list and only then merges it into the real state. The comparison is `x > 0`, strict, because a ReLU unit at exactly 0 has slope 0 under the usual convention and so does not receive a gradient: a unit whose pre-activation is always exactly 0 is dead.

This is the check the lesson runs on real networks: units whose input never exceeds 0 on the training set cannot be moved by training.''',
    hints=[
        r'''Keep a list of booleans, one per unit, set to `True` the first time a unit is above 0.''',
        r'''Validate the whole batch before touching the state: build the new flags in a local list and merge at the end.''',
        r'''`type(x) in (int, float)` rejects `bool`; `x != x` is how you spot `nan`.''',
    ],
),
]
