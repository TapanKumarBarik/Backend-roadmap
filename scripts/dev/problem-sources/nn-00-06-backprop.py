# Neural networks 00.06 (Backpropagation): a dense layer with a forward and a backward pass, a gradient checker, and the gradients of a two-layer tanh network.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/nn-00-06-backprop.py
LECTURE = 'neural-networks/00-perceptrons-mlps-and-backpropagation/06-backpropagation-step-by-step-derivation/README.md'

PROBLEMS = [
P(
    slug='nn00-06-dense-layer-backward', title='Backward Pass of a Dense Layer', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a Dense layer: forward caches the batch, backward returns the error for the layer below and keeps the weight and bias gradients averaged over the batch once.',
    related=[
        {'slug': 'lld-config-builder', 'why': 'Another class that validates its inputs at once and keeps its own copy of what it is given.'},
    ],
    statement=r'''Write the class `Dense` for one linear layer, with no activation function (equations E2 to E4 of the lesson, for a batch).

`Dense(weights, biases)`: `weights` is a list of `d_in` rows, each a list of `d_out` numbers (so `weights[i][k]` joins input `i` to output `k`); `biases` is a list of `d_out` numbers. Raise `ValueError` when `weights` is empty, has an empty row or rows of different lengths, or when `biases` does not have `d_out` entries. The layer keeps **its own copy** of both, as the attributes `W` and `b`.

- `forward(batch)`: `batch` is a non-empty list of rows with `d_in` numbers each (`ValueError` otherwise). Remember the batch and return the list of rows `z = row @ W + b`.
- `backward(delta)`: `delta` has one row per example of the last `forward` and `d_out` numbers per row (`ValueError` otherwise; `RuntimeError` if `forward` has not run). Set `self.dW` to the `d_in` by `d_out` matrix `(1/B) * batch^T @ delta` and `self.db` to the list of `d_out` numbers `(1/B) * (the column sums of delta)`, where `B` is the number of examples. Return the error for the layer below: the rows `delta @ W^T` (this one is **not** divided by `B`).
- `step(rate)`: subtract `rate` times `dW` from `W` and `rate` times `db` from `b`. `RuntimeError` if `backward` has not run.

**Example**

```python
layer = Dense([[0.5, -0.5], [1.0, 0.0]], [0.0, 0.0])
layer.forward([[1.0, 2.0], [0.0, 1.0]])   # [[2.5, -0.5], [1.0, 0.0]]
layer.backward([[2.0, -1.0], [4.0, 0.0]]) # [[1.5, 2.0], [2.0, 4.0]]
layer.dW                                  # [[1.0, -0.5], [4.0, -1.0]]
layer.db                                  # [3.0, -0.5]
```''',
    starter=r'''class Dense:
    def __init__(self, weights, biases):
        ...

    def forward(self, batch):
        ...

    def backward(self, delta):
        ...

    def step(self, rate):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

layer = Dense([[0.5, -0.5], [1.0, 0.0]], [0.0, 0.0])
assert layer.forward([[1.0, 2.0], [0.0, 1.0]]) == [[2.5, -0.5], [1.0, 0.0]]
assert layer.backward([[2.0, -1.0], [4.0, 0.0]]) == [[1.5, 2.0], [2.0, 4.0]]
assert layer.dW == [[1.0, -0.5], [4.0, -1.0]]
assert layer.db == [3.0, -0.5]
layer.step(0.5)
assert layer.W == [[0.0, -0.25], [-1.0, 0.5]] and layer.b == [-1.5, 0.25]
biased = Dense([[1.0, 2.0, 3.0]], [0.5, -0.5, 1.0])
assert biased.forward([[2.0], [-1.0]]) == [[2.5, 3.5, 7.0], [-0.5, -2.5, -2.0]]
assert biased.backward([[1.0, 0.0, 2.0], [3.0, 1.0, -1.0]]) == [[7.0], [2.0]]
assert biased.dW == [[(2.0 * 1.0 + -1.0 * 3.0) / 2, (2.0 * 0.0 + -1.0 * 1.0) / 2, (2.0 * 2.0 + -1.0 * -1.0) / 2]]
assert biased.db == [2.0, 0.5, 0.5]
rect = Dense([[1.0, 0.0], [0.0, 1.0], [1.0, 1.0]], [0.0, 0.0])
assert rect.forward([[1.0, 2.0, 3.0]]) == [[4.0, 5.0]]
assert rect.backward([[1.0, 2.0]]) == [[1.0, 2.0, 3.0]]
assert rect.dW == [[1.0, 2.0], [2.0, 4.0], [3.0, 6.0]] and rect.db == [1.0, 2.0]
one = Dense([[1.0, -1.0], [2.0, 0.5]], [0.0, 0.0])
one.forward([[1.0, 3.0]])
one.backward([[2.0, 4.0]])
two = Dense([[1.0, -1.0], [2.0, 0.5]], [0.0, 0.0])
two.forward([[1.0, 3.0], [1.0, 3.0], [1.0, 3.0], [1.0, 3.0]])
two.backward([[2.0, 4.0]] * 4)
assert one.dW == two.dW and one.db == two.db
assert two.backward([[2.0, 4.0]] * 4) == [[-2.0, 6.0]] * 4
weights = [[1.0, 2.0], [3.0, 4.0]]
biases = [1.0, 1.0]
copy = Dense(weights, biases)
weights[0][0] = 99.0
biases[0] = 99.0
assert copy.forward([[1.0, 0.0]]) == [[2.0, 3.0]] and copy.W == [[1.0, 2.0], [3.0, 4.0]] and copy.b == [1.0, 1.0]
batch = [[1.0, 1.0]]
copy.forward(batch)
batch[0][0] = 50.0
copy.backward([[1.0, 1.0]])
assert copy.dW == [[1.0, 1.0], [1.0, 1.0]]
latest = Dense([[1.0]], [0.0])
latest.forward([[5.0]])
latest.forward([[1.0], [3.0]])
latest.backward([[1.0], [1.0]])
assert latest.dW == [[2.0]] and latest.db == [1.0]
steps = Dense([[1.0]], [0.0])
steps.forward([[2.0]])
assert steps.backward([[3.0]]) == [[3.0]]
steps.step(0.1)
assert abs(steps.W[0][0] - 0.4) < 1e-12 and abs(steps.b[0] + 0.3) < 1e-12
steps.forward([[2.0]])
assert abs(steps.backward([[3.0]])[0][0] - 1.2) < 1e-12
assert raises(ValueError, Dense, [], [])
assert raises(ValueError, Dense, [[]], [])
assert raises(ValueError, Dense, [[1.0, 2.0], [3.0]], [0.0, 0.0])
assert raises(ValueError, Dense, [[1.0, 2.0]], [0.0])
assert raises(ValueError, Dense, [[1.0, 2.0]], [0.0, 0.0, 0.0])
fresh = Dense([[1.0, 2.0]], [0.0, 0.0])
assert raises(RuntimeError, fresh.backward, [[1.0, 1.0]])
assert raises(RuntimeError, fresh.step, 0.1)
fresh.forward([[1.0]])
assert raises(RuntimeError, fresh.step, 0.1)
assert raises(ValueError, fresh.forward, [])
assert raises(ValueError, fresh.forward, [[1.0, 2.0]])
assert raises(ValueError, fresh.forward, [[1.0], [1.0, 2.0]])
fresh.forward([[1.0], [2.0]])
assert raises(ValueError, fresh.backward, [[1.0, 1.0]])
assert raises(ValueError, fresh.backward, [[1.0], [1.0]])
assert raises(ValueError, fresh.backward, [[1.0, 1.0], [1.0]])''',
    solution=r'''class Dense:
    def __init__(self, weights, biases):
        if not isinstance(weights, list) or not weights or any(not isinstance(row, list) or not row for row in weights):
            raise ValueError("weights must be a non-empty list of non-empty rows")
        d_out = len(weights[0])
        if any(len(row) != d_out for row in weights):
            raise ValueError("every row of weights must have the same length")
        if not isinstance(biases, list) or len(biases) != d_out:
            raise ValueError("biases needs one entry per output")
        self.W = [list(row) for row in weights]
        self.b = list(biases)
        self.d_in = len(weights)
        self.d_out = d_out
        self._batch = None
        self.dW = None
        self.db = None

    def forward(self, batch):
        if not isinstance(batch, list) or not batch or any(not isinstance(row, list) or len(row) != self.d_in for row in batch):
            raise ValueError("batch must be a non-empty list of rows with d_in numbers")
        self._batch = [list(row) for row in batch]
        return [[sum(row[i] * self.W[i][k] for i in range(self.d_in)) + self.b[k] for k in range(self.d_out)] for row in self._batch]

    def backward(self, delta):
        if self._batch is None:
            raise RuntimeError("forward has not run")
        size = len(self._batch)
        if not isinstance(delta, list) or len(delta) != size or any(not isinstance(row, list) or len(row) != self.d_out for row in delta):
            raise ValueError("delta needs one row per example and d_out numbers per row")
        self.dW = [[sum(self._batch[n][i] * delta[n][k] for n in range(size)) / size for k in range(self.d_out)] for i in range(self.d_in)]
        self.db = [sum(delta[n][k] for n in range(size)) / size for k in range(self.d_out)]
        return [[sum(delta[n][k] * self.W[i][k] for k in range(self.d_out)) for i in range(self.d_in)] for n in range(size)]

    def step(self, rate):
        if self.dW is None:
            raise RuntimeError("backward has not run")
        for i in range(self.d_in):
            for k in range(self.d_out):
                self.W[i][k] -= rate * self.dW[i][k]
        for k in range(self.d_out):
            self.b[k] -= rate * self.db[k]''',
    explanation=r'''Everything here is three lines of the lesson. The weight gradient is the transposed batch times the delta, so the **sum over the batch is the inner dimension** of the product and the result has the shape of `W`; it is divided by the batch size exactly once. The bias gradient is the same sum without the input. The error handed to the layer below is the delta times the *transposed* weights, `sum over k of delta[n][k] * W[i][k]`: the sum runs over the second index of `W`, which is where the transpose comes from. It is **not** averaged, because the layer below divides by the batch size itself when it forms its own gradients.

The layer caches the batch because `dW` needs it, and copies what it is given because a caller who edits a list afterwards must not change the layer. The tests use a square weight matrix on purpose: a missing transpose has the right shape there and only the numbers give it away.''',
    hints=[
        r'''`dW[i][k]` is the sum over examples `n` of `batch[n][i] * delta[n][k]`, divided by the number of examples.''',
        r'''The error for the layer below uses the weights the other way round: `sum(delta[n][k] * W[i][k] for k)` for each input `i`.''',
        r'''Copy the weights, the biases and the batch with `list(row)` so the caller's lists are never shared.''',
    ],
),
P(
    slug='nn00-06-gradient-checker', title='Gradient Check With Central Differences', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write numeric_gradient and check_gradient: nudge every parameter both ways on a copy, compare with the claimed gradient and return the indices that disagree.',
    related=[
        {'slug': 'nn00-06-dense-layer-backward', 'why': 'The backward pass this checker is meant to test.'},
    ],
    statement=r'''Write two functions, the slow way of the lesson and the check built on it.

`numeric_gradient(f, params, eps=1e-6)`: `f` takes a list of numbers and returns one number (a loss). Return the list whose entry `i` is `(f(up) - f(down)) / (2 * eps)`, where `up` and `down` are copies of `params` with entry `i` moved by `+eps` and `-eps`. Every call to `f` gets a **fresh list**, and `params` itself is never changed (even if `f` modifies the list it is given). Raise `ValueError` if `params` is empty or `eps <= 0`.

`check_gradient(f, params, grads, eps=1e-6, tol=1e-6)`: compare `grads` with `numeric_gradient(f, params, eps)`. An entry **disagrees** when its difference is not within the tolerance: `abs(g - n) <= tol * max(1.0, abs(g), abs(n))` is false (so the test is absolute for small gradients and relative for large ones, and a `nan` always disagrees). Return the sorted list of indices that disagree: an empty list means the gradient passes. Raise `ValueError` if `grads` and `params` differ in length, if `tol <= 0`, and for the same reasons as above.

**Example**

```python
f = lambda w: w[0] * w[1] + w[1] ** 2
check_gradient(f, [2.0, 3.0], [3.0, 8.0])   # []        (the true gradient is [w1, w0 + 2 * w1])
check_gradient(f, [2.0, 3.0], [3.0, 7.0])   # [1]
```''',
    starter=r'''def numeric_gradient(f, params, eps=1e-6):
    ...


def check_gradient(f, params, grads, eps=1e-6, tol=1e-6):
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

square = lambda w: sum(x * x for x in w)
numeric = numeric_gradient(square, [1.0, -2.0, 0.5])
assert len(numeric) == 3 and all(abs(a - b) < 1e-6 for a, b in zip(numeric, [2.0, -4.0, 1.0]))
product = lambda w: w[0] * w[1] + math.sin(w[2])
assert all(abs(a - b) < 1e-6 for a, b in zip(numeric_gradient(product, [2.0, 3.0, 0.5]), [3.0, 2.0, math.cos(0.5)]))
assert abs(numeric_gradient(lambda w: w[0] ** 3, [2.0], 1e-3)[0] - 12.0) < 1e-4
coarse = numeric_gradient(lambda w: w[0] ** 3, [2.0], 1e-1)[0]
assert abs(coarse - 12.01) < 1e-9
original = [1.0, 2.0]
numeric_gradient(square, original)
assert original == [1.0, 2.0]
seen = []

def spy(w):
    seen.append(w)
    w[0] += 100.0
    return w[1] ** 2

values = [1.0, 3.0]
assert abs(numeric_gradient(spy, values)[1] - 6.0) < 1e-6 and abs(numeric_gradient(spy, values)[0]) < 1e-6
assert values == [1.0, 3.0] and all(a is not b for i, a in enumerate(seen) for b in seen[i + 1:]) and all(a is not values for a in seen)
f = lambda w: w[0] * w[1] + w[1] ** 2
assert check_gradient(f, [2.0, 3.0], [3.0, 8.0]) == []
assert check_gradient(f, [2.0, 3.0], [3.0, 7.0]) == [1]
assert check_gradient(f, [2.0, 3.0], [4.0, 7.0]) == [0, 1]
assert check_gradient(f, [2.0, 3.0], [3.0, 8.0 + 1e-3]) == [1]
assert check_gradient(f, [2.0, 3.0], [3.0, 8.0 + 1e-9]) == []
big = lambda w: 1e6 * w[0] ** 2
assert check_gradient(big, [1.0], [2e6 + 0.5]) == []
assert check_gradient(big, [1.0], [2e6 + 5.0]) == [0]
assert check_gradient(big, [1.0], [2e6 + 5.0], tol=1e-5) == []
assert check_gradient(f, [2.0, 3.0], [3.0, 7.9], tol=0.2) == []
assert check_gradient(f, [2.0, 3.0], [3.0, 7.9], tol=0.01) == [1]
matrix = lambda w: 3.0 * w[1] + 5.0 * w[2]
assert check_gradient(matrix, [0.1, 0.2, 0.3, 0.4], [0.0, 3.0, 5.0, 0.0]) == []
assert check_gradient(matrix, [0.1, 0.2, 0.3, 0.4], [0.0, 5.0, 3.0, 0.0]) == [1, 2]
assert check_gradient(f, [2.0, 3.0], [float("nan"), 8.0]) == [0]
assert check_gradient(lambda w: w[0], [0.0], [1.0]) == []
assert check_gradient(lambda w: 0.0, [1.0, 2.0], [0.0, 1e-9]) == []
assert check_gradient(lambda w: w[0] ** 2, [1e-3], [2e-3 + 1e-4], eps=1e-6) == [0]
assert check_gradient(lambda w: w[0] ** 3, [2.0], [12.0], eps=1e-1, tol=1e-6) == [0]
assert check_gradient(lambda w: w[0] ** 3, [2.0], [12.0], eps=1e-3, tol=1e-6) == []
assert raises(ZeroDivisionError, check_gradient, lambda w: 1 / 0, [1.0], [0.0])
assert raises(ValueError, numeric_gradient, square, [])
assert raises(ValueError, numeric_gradient, square, [1.0], 0)
assert raises(ValueError, numeric_gradient, square, [1.0], -1e-6)
assert raises(ValueError, check_gradient, square, [1.0, 2.0], [2.0])
assert raises(ValueError, check_gradient, square, [1.0], [2.0, 4.0])
assert raises(ValueError, check_gradient, square, [1.0], [2.0], 1e-6, 0)
assert raises(ValueError, check_gradient, square, [1.0], [2.0], 0, 1e-6)
assert raises(ValueError, check_gradient, square, [], [])''',
    solution=r'''def numeric_gradient(f, params, eps=1e-6):
    if len(params) == 0:
        raise ValueError("nothing to check")
    if eps <= 0:
        raise ValueError("eps must be positive")
    result = []
    for i in range(len(params)):
        up = list(params)
        down = list(params)
        up[i] += eps
        down[i] -= eps
        result.append((f(up) - f(down)) / (2 * eps))
    return result


def check_gradient(f, params, grads, eps=1e-6, tol=1e-6):
    if len(grads) != len(params):
        raise ValueError("grads and params must have the same length")
    if tol <= 0:
        raise ValueError("tol must be positive")
    numeric = numeric_gradient(f, params, eps)
    bad = []
    for i, (g, n) in enumerate(zip(grads, numeric)):
        if not abs(g - n) <= tol * max(1.0, abs(g), abs(n)):
            bad.append(i)
    return bad''',
    explanation=r'''The check is the lesson's slow way, kept small enough to run on a toy network. Two choices matter. Each call to `f` receives a **fresh copy** of the parameters, so a loss function that edits its argument (or a nudge that is forgotten and not undone) cannot leak into the next call. And the comparison is `abs(g - n) <= tol * max(1, |g|, |n|)`, written as a test that *passes*, so that a `nan` (which makes every comparison false) is reported as a failure rather than slipping through: the version `abs(g - n) > tol * ...` is false for `nan` and silently accepts it.

The scale factor `max(1, |g|, |n|)` makes the test relative for large gradients (a gradient of two million is allowed to be off by two, at `tol = 1e-6`) and absolute for tiny ones (a gradient that should be 0 is not failed for being `1e-9` off). The transposed-matrix test is the lesson's bug in miniature: the gradient of a 2 by 2 matrix flattened with its entries swapped has the right length and the wrong numbers, and the checker names the two entries.''',
    hints=[
        r'''Build `up` and `down` with `list(params)` inside the loop, then change one entry of each.''',
        r'''Write the comparison as "is within tolerance" and report the index when that is not true, so `nan` fails.''',
        r'''Validate lengths and `tol` before you call `f`; `numeric_gradient` validates `params` and `eps`.''',
    ],
),
P(
    slug='nn00-06-two-layer-backprop', title='Backprop for a Two-Layer Network', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write the forward and backward pass of a tanh hidden layer and a linear output with squared error, for one example, and return every gradient in pure Python.',
    related=[
        {'slug': 'nn00-06-gradient-checker', 'why': 'The check to run on this function.'},
        {'slug': 'nn00-06-dense-layer-backward', 'why': 'The same equations for a batch, one layer at a time.'},
    ],
    statement=r'''Write `backprop(x, y, W1, b1, W2, b2)` for one example and the network `h = tanh(x @ W1 + b1)`, `out = h @ W2 + b2`, with the loss `L = 0.5 * sum((out_k - y_k) ** 2)`.

Shapes: `x` has `d_in` numbers, `W1` is `d_in` rows of `d_h` numbers, `b1` has `d_h`, `W2` is `d_h` rows of `d_out` numbers, `b2` has `d_out`, `y` has `d_out`. Raise `ValueError` if any list is empty or the shapes do not fit together.

Return a dict with these keys:

- `'loss'`: the number `L`.
- `'dW1'`, `'db1'`, `'dW2'`, `'db2'`: the gradients of `L`, each with the shape of its parameter.
- `'dx'`: the gradient of `L` with respect to the input `x`.

Do not change the lists you are given. Use `math.tanh`, and remember that its slope can be written with the activation itself: `1 - h ** 2`.

**Example**

```python
r = backprop([1.0], [0.5], [[0.0]], [0.0], [[2.0]], [1.0])
r['loss']   # 0.125   (h = 0, out = 1, so out - y = 0.5)
r['db2']    # [0.5]
r['dW1']    # [[1.0]]  (delta1 = 2 * 0.5 * (1 - 0) = 1.0)
```''',
    starter=r'''import math


def backprop(x, y, W1, b1, W2, b2):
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

def loss_of(x, y, W1, b1, W2, b2):
    h = [math.tanh(sum(x[i] * W1[i][j] for i in range(len(x))) + b1[j]) for j in range(len(b1))]
    out = [sum(h[j] * W2[j][k] for j in range(len(h))) + b2[k] for k in range(len(b2))]
    return 0.5 * sum((o - t) ** 2 for o, t in zip(out, y))

x, y = [1.0, -0.5], [0.3, -0.2, 0.9]
W1 = [[0.4, -0.3, 0.2], [0.2, 0.7, -0.5]]
b1 = [0.1, -0.1, 0.05]
W2 = [[0.6, -0.5, 0.1], [-0.4, 0.3, 0.2], [0.25, 0.5, -0.7]]
b2 = [0.05, 0.0, -0.1]
r = backprop(x, y, W1, b1, W2, b2)
assert set(r) == {"loss", "dW1", "db1", "dW2", "db2", "dx"}
assert abs(r["loss"] - loss_of(x, y, W1, b1, W2, b2)) < 1e-12
assert len(r["dW1"]) == 2 and all(len(row) == 3 for row in r["dW1"]) and len(r["db1"]) == 3
assert len(r["dW2"]) == 3 and all(len(row) == 3 for row in r["dW2"]) and len(r["db2"]) == 3 and len(r["dx"]) == 2
eps = 1e-6

def numeric(which, index):
    args = [list(x), list(y), [list(row) for row in W1], list(b1), [list(row) for row in W2], list(b2)]
    def value(delta):
        trial = [list(args[0]), args[1], [list(row) for row in args[2]], list(args[3]), [list(row) for row in args[4]], list(args[5])]
        if which == "W1":
            trial[2][index[0]][index[1]] += delta
        elif which == "W2":
            trial[4][index[0]][index[1]] += delta
        elif which == "x":
            trial[0][index] += delta
        elif which == "b1":
            trial[3][index] += delta
        else:
            trial[5][index] += delta
        return loss_of(*trial)
    return (value(eps) - value(-eps)) / (2 * eps)

assert all(abs(r["dW1"][i][j] - numeric("W1", (i, j))) < 1e-7 for i in range(2) for j in range(3))
assert all(abs(r["dW2"][j][k] - numeric("W2", (j, k))) < 1e-7 for j in range(3) for k in range(3))
assert all(abs(r["db1"][j] - numeric("b1", j)) < 1e-7 for j in range(3))
assert all(abs(r["db2"][k] - numeric("b2", k)) < 1e-7 for k in range(3))
assert all(abs(r["dx"][i] - numeric("x", i)) < 1e-7 for i in range(2))
zero = backprop([2.0, 3.0], [1.0], [[0.0], [0.0]], [0.0], [[5.0]], [0.5])
assert zero["loss"] == 0.5 * 0.5 ** 2 and zero["dW2"] == [[0.0]] and zero["db2"] == [-0.5]
assert zero["dW1"] == [[-5.0], [-7.5]] and zero["db1"] == [-2.5]
assert zero["dx"] == [0.0, 0.0]
exact = backprop([1.0], [0.0], [[0.0]], [0.0], [[1.0]], [2.0])
assert exact["loss"] == 2.0 and exact["db2"] == [2.0] and exact["dW2"] == [[0.0]] and exact["db1"] == [2.0] and exact["dW1"] == [[2.0]] and exact["dx"] == [0.0]
saturated = backprop([100.0], [1.0], [[1.0]], [0.0], [[3.0]], [0.0])
assert abs(saturated["dW1"][0][0]) < 1e-12 and abs(saturated["db1"][0]) < 1e-12 and abs(saturated["dW2"][0][0] - 2.0) < 1e-12
single = backprop([0.5], [0.2], [[1.0, -1.0]], [0.0, 0.0], [[1.0], [1.0]], [0.0])
assert abs(single["loss"] - 0.5 * (math.tanh(0.5) + math.tanh(-0.5) - 0.2) ** 2) < 1e-12
assert abs(single["db1"][0] - (-0.2) * (1 - math.tanh(0.5) ** 2)) < 1e-12 and abs(single["db1"][1] - (-0.2) * (1 - math.tanh(-0.5) ** 2)) < 1e-12
assert abs(single["dx"][0]) < 1e-12
keep = ([1.0, 2.0], [0.0], [[0.5], [0.5]], [0.1], [[1.0]], [0.0])
snapshot = ([1.0, 2.0], [0.0], [[0.5], [0.5]], [0.1], [[1.0]], [0.0])
backprop(*keep)
assert keep == snapshot
a = backprop(*keep)
b = backprop(*keep)
assert a == b and a["dW1"] is not b["dW1"]
assert raises(ValueError, backprop, [], [0.0], [], [0.0], [[1.0]], [0.0])
assert raises(ValueError, backprop, [1.0], [0.0], [[1.0, 2.0]], [0.0], [[1.0]], [0.0])
assert raises(ValueError, backprop, [1.0], [0.0], [[1.0]], [0.0], [[1.0], [2.0]], [0.0])
assert raises(ValueError, backprop, [1.0, 2.0], [0.0], [[1.0]], [0.0], [[1.0]], [0.0])
assert raises(ValueError, backprop, [1.0], [0.0, 1.0], [[1.0]], [0.0], [[1.0]], [0.0])
assert raises(ValueError, backprop, [1.0], [0.0], [[1.0]], [0.0, 0.0], [[1.0]], [0.0])
assert raises(ValueError, backprop, [1.0], [0.0], [[1.0]], [0.0], [[1.0]], [0.0, 1.0])
assert raises(ValueError, backprop, [1.0], [0.0], [[1.0], [2.0]], [0.0], [[1.0]], [0.0])''',
    solution=r'''import math


def backprop(x, y, W1, b1, W2, b2):
    d_in, d_h, d_out = len(x), len(b1), len(b2)
    if d_in == 0 or d_h == 0 or d_out == 0:
        raise ValueError("no list may be empty")
    if len(W1) != d_in or any(len(row) != d_h for row in W1):
        raise ValueError("W1 must be d_in rows of d_h numbers")
    if len(W2) != d_h or any(len(row) != d_out for row in W2):
        raise ValueError("W2 must be d_h rows of d_out numbers")
    if len(y) != d_out:
        raise ValueError("y must have d_out numbers")
    z1 = [sum(x[i] * W1[i][j] for i in range(d_in)) + b1[j] for j in range(d_h)]
    h = [math.tanh(z) for z in z1]
    out = [sum(h[j] * W2[j][k] for j in range(d_h)) + b2[k] for k in range(d_out)]
    delta2 = [out[k] - y[k] for k in range(d_out)]
    delta1 = [sum(W2[j][k] * delta2[k] for k in range(d_out)) * (1 - h[j] ** 2) for j in range(d_h)]
    return {
        "loss": 0.5 * sum(d * d for d in delta2),
        "dW1": [[x[i] * delta1[j] for j in range(d_h)] for i in range(d_in)],
        "db1": list(delta1),
        "dW2": [[h[j] * delta2[k] for k in range(d_out)] for j in range(d_h)],
        "db2": list(delta2),
        "dx": [sum(W1[i][j] * delta1[j] for j in range(d_h)) for i in range(d_in)],
    }''',
    explanation=r'''This is section 1 of the lesson with a vector output and a different pair of functions. The output delta is `out - y` (a linear output with half squared error gives the same clean form as softmax with cross-entropy). The hidden delta is the output delta pulled back through the weights, `sum over k of W2[j][k] * delta2[k]`, times the slope of `tanh`, `1 - h ** 2`, which is written with the activation `h` that the forward pass already has. Each weight gradient is the value that went in times the delta of the unit it feeds, and each bias gradient is its delta. The input gradient is one more pull-back, through `W1`, with no activation slope because the input is not the output of an activation.

The tests compare every entry with finite differences computed inside the test, which is the check of the lesson applied to the answer, and add exact cases: zero weights (where the hidden activations are 0 and the gradients can be done by hand) and a saturated `tanh` (a pre-activation of 100, where the slope is 0 and the gradients of the first layer vanish).''',
    hints=[
        r'''Compute `z1`, `h`, `out` and `delta2 = out - y` first; every gradient reuses them.''',
        r'''`delta1[j]` is `sum(W2[j][k] * delta2[k] for k)` times `1 - h[j] ** 2`.''',
        r'''`dW1[i][j] = x[i] * delta1[j]`, `dW2[j][k] = h[j] * delta2[k]`, and the input gradient pulls `delta1` back through `W1`.''',
    ],
),
]
