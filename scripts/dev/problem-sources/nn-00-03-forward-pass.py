# Neural networks, track 00, module 03 (the forward pass as matrix multiplication): a batched forward pass that names the layer that fails, a cost counter, and the memory kept for backward.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/nn-00-03-forward-pass.py
LECTURE = 'neural-networks/00-perceptrons-mlps-and-backpropagation/03-forward-pass-as-matrix-multiplication/README.md'

PROBLEMS = [
P(
    slug='nn00-03-batch-forward', title='Batched Forward Pass with Shape Checks', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Push a batch of rows through dense layers, Z = A W + b with an optional ReLU, and raise an error that names the first layer whose shapes do not fit.',
    related=[
        {'slug': 'nn00-02-stable-activations', 'why': 'The activation functions that sit between the layers.'},
        {'slug': 'nn00-06-dense-layer-backward', 'why': 'The same layer, run backwards in module 06.'},
    ],
    statement=r'''Write `forward(X, layers)`, the forward pass of a multi-layer perceptron for a whole batch at once.

- `X` is the batch: a list of rows, one per sample, all of the same length (the number of features).
- `layers` is a list of `(W, b, act)` tuples. `W` is a list of `d_in` rows of `d_out` numbers (a matrix of shape `(d_in, d_out)`), `b` is a list of `d_out` numbers, and `act` is `"relu"` or `"none"`.
- Each layer computes $Z = AW + b$ (every row of the product gets the same `b` added), then `A = max(0, Z)` for `"relu"` or `A = Z` for `"none"`. The first `A` is `X`.
- Return the final `A` as a list of rows of floats. With no layers, return `X` with every entry as a float. Do not change `X` or any `W` or `b`.

Shape errors must be named. Raise `ValueError` with these messages, checking the layers in order and stopping at the first problem:

- if `X` is not a non-empty list of non-empty lists of the same length, the message starts with `input`;
- for layer number `k` (counting from 1), the message starts with `layer k` (for example `layer 2: ...`) when `act` is not `"relu"` or `"none"`, when `W` is empty or its rows differ in length, when the number of columns of `A` is not `d_in`, or when `len(b)` is not `d_out`.

**Example**

```python
X = [[1, 2, 3], [0, -1, 2]]
W1 = [[1, 0, -1, 2], [2, 1, 0, -1], [0, 1, 1, 1]]
b1 = [0, -1, 1, 0]
W2 = [[1, -1], [0, 2], [1, 0], [-1, 1]]
b2 = [1, 0]
forward(X, [(W1, b1, "relu"), (W2, b2, "none")])   # [[6.0, 6.0], [1.0, 3.0]]
```''',
    starter=r'''def forward(X, layers):
    ...''',
    tests=r'''def raises(prefix, X, layers):
    try:
        forward(X, layers)
    except ValueError as error:
        return str(error).startswith(prefix)
    except Exception:
        return False
    return False

def close(M, N):
    return len(M) == len(N) and all(len(r) == len(s) and all(abs(a - b) < 1e-12 for a, b in zip(r, s)) for r, s in zip(M, N))

X = [[1, 2, 3], [0, -1, 2]]
W1 = [[1, 0, -1, 2], [2, 1, 0, -1], [0, 1, 1, 1]]
b1 = [0, -1, 1, 0]
W2 = [[1, -1], [0, 2], [1, 0], [-1, 1]]
b2 = [1, 0]
net = [(W1, b1, "relu"), (W2, b2, "none")]
out = forward(X, net)
assert close(out, [[6.0, 6.0], [1.0, 3.0]]) and all(type(v) is float for row in out for v in row)
assert close(forward(X, [(W1, b1, "none")]), [[5, 4, 3, 3], [-2, 0, 3, 3]])
assert close(forward(X, [(W1, b1, "relu")]), [[5, 4, 3, 3], [0, 0, 3, 3]])
# the batch is independent rows: a batch of two equals two batches of one
assert close(out, [forward([row], net)[0] for row in X])
# a relu at exactly 0 stays 0, and negatives are cut
assert close(forward([[1.0, -1.0]], [([[1.0, 1.0], [1.0, 1.0]], [0.0, -2.0], "relu")]), [[0.0, 0.0]])
assert close(forward([[2.0, 1.0]], [([[1.0], [-1.0]], [-0.5], "relu")]), [[0.5]])
assert close(forward([[1.0]], [([[-1.0]], [0.5], "relu"), ([[2.0]], [1.0], "none")]), [[1.0]])
assert close(forward([[1, 2]], []), [[1.0, 2.0]]) and type(forward([[1, 2]], [])[0][0]) is float
# bias added to every row, not only the first
assert close(forward([[0, 0], [0, 0], [0, 0]], [([[1, 1], [1, 1]], [3, -3], "none")]), [[3, -3]] * 3)
# the inputs are not changed
X0 = [[1, 2, 3], [0, -1, 2]]
W0 = [[row[:] for row in W1], b1[:]]
forward(X0, [(W0[0], W0[1], "relu"), (W2, b2, "none")])
assert X0 == [[1, 2, 3], [0, -1, 2]] and W0 == [W1, b1]
# a wider batch and a deeper stack
big = forward([[i, 1] for i in range(5)], [([[1, 0, 2], [0, 1, -1]], [0, 0, 0], "relu"), ([[1], [1], [1]], [0], "relu")])
assert close(big, [[1.0], [3.0], [6.0], [9.0], [12.0]])
# errors name the layer
assert raises("layer 1", [[1, 2]], [(W1, b1, "relu")])                       # 2 columns against d_in = 3
assert raises("layer 1", [[1, 2, 3]], [([[1, 2], [3, 4]], [0, 0], "relu")])
assert raises("layer 2", X, [(W1, b1, "relu"), ([[1, 2], [3, 4]], [0, 0], "none")])   # A has 4 columns, d_in is 2
assert raises("layer 2", X, [(W1, b1, "relu"), (W2, [1], "none")])           # bias of length 1 for 2 units
assert raises("layer 1", X, [(W1, b1[:3], "relu")])
assert raises("layer 1", X, [(W1, b1 + [0], "relu")])
assert raises("layer 3", X, [(W1, b1, "relu"), (W2, b2, "relu"), ([[1.0]], [0.0], "none")])
assert raises("layer 1", X, [(W1, b1, "tanh")]) and raises("layer 2", X, [(W1, b1, "relu"), (W2, b2, "RELU")])
assert raises("layer 1", X, [([], [], "relu")]) and raises("layer 1", X, [([[1, 2, 3, 4], [1, 2, 3], [1, 2, 3]], b1, "relu")])
assert raises("layer 1", X, [([[]], [], "relu")]) and raises("layer 1", [[1.0]], [([[]], [], "relu")])
# a bad batch is an input error, before any layer is looked at
assert raises("input", [], [(W1, b1, "relu")]) and raises("input", [[1, 2, 3], [1, 2]], [(W1, b1, "relu")])
assert raises("input", [[]], [(W1, b1, "relu")]) and raises("input", [], []) and raises("input", ([1, 2, 3],), [(W1, b1, "relu")])
# the first problem is the one reported
assert raises("layer 1", [[1, 2]], [(W1, b1, "relu"), (W2, [1], "none")])''',
    solution=r'''def forward(X, layers):
    if not isinstance(X, list) or not all(isinstance(row, list) and row for row in X) or len({len(row) for row in X}) != 1:
        raise ValueError("input: X must be a non-empty list of non-empty rows of the same length")
    A = [[float(v) for v in row] for row in X]
    for k, (W, b, act) in enumerate(layers, start=1):
        if act not in ("relu", "none"):
            raise ValueError(f"layer {k}: unknown activation {act!r}")
        if not W or not W[0] or any(len(row) != len(W[0]) for row in W):
            raise ValueError(f"layer {k}: W must be a non-empty matrix with rows of equal length")
        d_in, d_out = len(W), len(W[0])
        if len(A[0]) != d_in:
            raise ValueError(f"layer {k}: cannot multiply ({len(A)}, {len(A[0])}) by ({d_in}, {d_out}): {len(A[0])} != {d_in}")
        if len(b) != d_out:
            raise ValueError(f"layer {k}: bias has {len(b)} numbers but the layer has {d_out} outputs")
        columns = list(zip(*W))
        Z = [[sum(a * w for a, w in zip(row, col)) + bj for col, bj in zip(columns, b)] for row in A]
        A = [[max(0.0, z) for z in row] for row in Z] if act == "relu" else Z
    return A''',
    explanation=r'''A layer for a batch is one matrix product. With `A` of shape `(B, d_in)` and `W` of shape `(d_in, d_out)`, entry `(i, j)` of the product is the dot product of row `i` of `A` with column `j` of `W`: `zip(*W)` turns the columns of `W` into rows so the inner expression is a `zip` of two lists. The bias `b` has `d_out` numbers and is added to every row, which is the broadcasting that NumPy does with `A @ W + b`.

The checks are the point of the exercise. The product is defined only when the columns of `A` equal the rows of `W`, and the bias must match the number of outputs; a check that says which layer failed, and with which shapes, turns a bug that would take an hour to find into one line of text. Checking the layers in order, and stopping at the first, means the message always points at the earliest mistake, which is usually the cause of the later ones.

Two details keep the function honest. It builds new lists (`float(v)` for the input, a fresh `Z` and `A` for every layer), so the caller's `X`, `W` and `b` are not changed. And ReLU is `max(0.0, z)`, which leaves exactly 0 at 0 and cuts negatives.''',
    hints=[
        r'''Entry `(i, j)` of `A @ W` is `sum(a * w for a, w in zip(A[i], column_j))`, where `column_j` comes from `zip(*W)`.''',
        r'''Check, in this order for each layer: the activation name, the shape of `W`, `len(A[0]) == d_in`, then `len(b) == d_out`. Put the layer number in the message.''',
        r'''Check `X` once, before the loop, and copy it into floats so that you never change what the caller passed in.''',
    ],
),
P(
    slug='nn00-03-layer-cost', title='Parameters and Multiply-Adds of an MLP', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Count the parameters and multiply-adds of a stack of dense layers for a batch, find the heaviest layer, and find the batch at which each weight is reused enough.',
    related=[
        {'slug': 'nn00-03-batch-forward', 'why': 'The forward pass whose cost is counted here.'},
    ],
    statement=r'''A dense layer with `d_in` inputs and `d_out` outputs, run on a batch of `B` samples, has `d_in * d_out` weights, `d_out` biases (if it has a bias), and does `B * d_in * d_out` multiply-adds (one multiplication and one addition each). Count them for a whole network.

Write `mlp_cost(widths, batch, bias=True)`. `widths` is the list of layer widths, input first (so `[64, 32, 16, 10]` has three layers), `batch` is the number of samples and `bias` says whether the layers have a bias vector. Return a dict with these keys:

- `"params_per_layer"` and `"macs_per_layer"`: lists with one entry per layer, in order (`macs` = multiply-adds);
- `"params"` and `"multiply_adds"`: the two totals;
- `"flops"`: `2 * multiply_adds` (the bias additions are not counted);
- `"heaviest_layer"`: the number, counting from 1, of the layer with the most multiply-adds; on a tie, the first.

Also write `min_batch(target, bytes_per_weight)`: each weight is read from memory once per batch and used in `2 * B` FLOPs, so the work per weight byte is `2 * B / bytes_per_weight`. Return the smallest whole `B >= 1` for which that is at least `target`.

Bad input raises `ValueError`: `widths` must be a list of at least two positive integers (a `bool` is not an integer here), `batch` a positive integer, `bias` a `bool`; `target` must be a positive number and `bytes_per_weight` a positive integer.

**Example**

```python
mlp_cost([64, 32, 16, 10], 5)["params"]            # 2778
mlp_cost([64, 32, 16, 10], 5)["multiply_adds"]     # 13600
min_batch(200, 4)                                  # 400
```''',
    starter=r'''import math


def mlp_cost(widths, batch, bias=True):
    ...


def min_batch(target, bytes_per_weight):
    ...''',
    tests=r'''def raises(call, *args, **kwargs):
    try:
        call(*args, **kwargs)
    except ValueError:
        return True
    except Exception:
        return False
    return False

def names(word, call, *args, **kwargs):
    try:
        call(*args, **kwargs)
    except ValueError as error:
        return word in str(error)
    except Exception:
        return False
    return False

c = mlp_cost([64, 32, 16, 10], 5)
assert c["params_per_layer"] == [2080, 528, 170] and c["params"] == 2778
assert c["macs_per_layer"] == [10240, 2560, 800] and c["multiply_adds"] == 13600 and c["flops"] == 27200
assert c["heaviest_layer"] == 1
d = mlp_cost([64, 256, 128, 10], 256)
assert d["params"] == 50826 and d["multiply_adds"] == 12910592 and d["flops"] == 25821184
assert d["macs_per_layer"] == [4194304, 8388608, 327680] and d["heaviest_layer"] == 2
e = mlp_cost([784, 512, 256, 10], 128)
assert e["params_per_layer"] == [401920, 131328, 2570] and e["macs_per_layer"] == [51380224, 16777216, 327680]
assert e["params"] == 535818 and e["multiply_adds"] == 68485120 and e["heaviest_layer"] == 1
nb = mlp_cost([64, 32, 16, 10], 5, bias=False)
assert nb["params_per_layer"] == [2048, 512, 160] and nb["params"] == 2720 and nb["multiply_adds"] == 13600
assert mlp_cost([3, 4, 5], 1)["macs_per_layer"] == [12, 20] and mlp_cost([3, 4, 5], 1)["params_per_layer"] == [16, 25]
one = mlp_cost([10, 5], 7)
assert one["params"] == 55 and one["multiply_adds"] == 350 and one["heaviest_layer"] == 1 and one["params_per_layer"] == [55]
assert mlp_cost([2, 3, 3, 2], 1)["macs_per_layer"] == [6, 9, 6] and mlp_cost([2, 3, 3, 2], 1)["heaviest_layer"] == 2
assert mlp_cost([2, 2, 2], 3)["heaviest_layer"] == 1 and mlp_cost([10, 2, 9], 1)["heaviest_layer"] == 1
assert type(c["flops"]) is int and isinstance(c["params_per_layer"], list)
# the batch multiplies the multiply-adds and leaves the parameters alone
assert mlp_cost([64, 32, 16, 10], 50)["multiply_adds"] == 10 * 13600 and mlp_cost([64, 32, 16, 10], 50)["params"] == 2778
assert names("widths", mlp_cost, [64], 5) and raises(mlp_cost, [], 5) and raises(mlp_cost, [64, 0, 10], 5) and raises(mlp_cost, [64, -2], 5)
assert raises(mlp_cost, [64, 2.0], 5) and raises(mlp_cost, [True, 10], 5) and raises(mlp_cost, (64, 10), 5) and raises(mlp_cost, "64", 5)
assert raises(mlp_cost, [64, 10], 0) and raises(mlp_cost, [64, 10], -1) and raises(mlp_cost, [64, 10], 2.5) and raises(mlp_cost, [64, 10], True)
assert raises(mlp_cost, [64, 10], 5, bias=1) and raises(mlp_cost, [64, 10], 5, bias=None)
assert min_batch(200, 4) == 400 and min_batch(200, 1) == 100 and min_batch(1, 4) == 2 and min_batch(1, 1) == 1
assert min_batch(0.5, 1) == 1 and min_batch(0.25, 4) == 1 and min_batch(32, 4) == 64 and min_batch(33, 4) == 66
assert min_batch(100, 2) == 100 and min_batch(7, 2) == 7 and min_batch(7, 4) == 14 and min_batch(3, 3) == 5
assert type(min_batch(200, 4)) is int
assert raises(min_batch, 0, 4) and raises(min_batch, -1, 4) and raises(min_batch, 10, 0) and raises(min_batch, 10, 2.0)
assert raises(min_batch, 10, True) and raises(min_batch, "10", 4) and raises(min_batch, True, 4) and raises(min_batch, float("nan"), 4)''',
    solution=r'''import math


def _positive_int(x):
    return type(x) is int and x > 0


def mlp_cost(widths, batch, bias=True):
    if not isinstance(widths, list) or len(widths) < 2 or not all(_positive_int(w) for w in widths):
        raise ValueError("widths must be a list of at least two positive integers")
    if not _positive_int(batch):
        raise ValueError("batch must be a positive integer")
    if type(bias) is not bool:
        raise ValueError("bias must be a bool")
    pairs = list(zip(widths, widths[1:]))
    params = [a * b + (b if bias else 0) for a, b in pairs]
    macs = [batch * a * b for a, b in pairs]
    return {
        "params_per_layer": params,
        "macs_per_layer": macs,
        "params": sum(params),
        "multiply_adds": sum(macs),
        "flops": 2 * sum(macs),
        "heaviest_layer": macs.index(max(macs)) + 1,
    }


def min_batch(target, bytes_per_weight):
    if type(target) not in (int, float) or not target > 0:
        raise ValueError("target must be a positive number")
    if not _positive_int(bytes_per_weight):
        raise ValueError("bytes_per_weight must be a positive integer")
    return math.ceil(target * bytes_per_weight / 2)''',
    explanation=r'''The counts are three products. A layer has `d_in * d_out` weights plus `d_out` biases, and for a batch of `B` it does `B * d_in * d_out` multiply-adds: every sample meets every weight once. Summing over the pairs `zip(widths, widths[1:])` gives the totals. The batch multiplies the work and leaves the parameters alone, which is the whole reason to batch.

`index(max(...))` returns the first position of the maximum, which is the tie rule asked for. In the `[784, 512, 256, 10]` example the first layer does 75% of the multiply-adds: the widest layer next to the input usually dominates, which is why the input width is the first number to question when a model is too slow.

`min_batch` states the arithmetic of reuse. A weight of `bytes_per_weight` bytes is fetched once per batch and then used for one multiply-add (2 FLOPs) per sample, so the FLOPs per byte fetched are `2 * B / bytes_per_weight`, and the smallest batch that reaches `target` is the ceiling of `target * bytes_per_weight / 2` (a positive number, so at least 1). With 4-byte weights and a target of 200 FLOPs per byte that is 400 samples. Halving the bytes per weight halves the batch you need, which is one reason inference engines shrink their weights.

Note that `bool` is a subclass of `int` in Python, so `isinstance(True, int)` is true; the checks use `type(x) is int` to refuse it.''',
    hints=[
        r'''`zip(widths, widths[1:])` gives the `(d_in, d_out)` pair of every layer.''',
        r'''Per layer: weights `a * b`, biases `b` only when `bias` is true, multiply-adds `batch * a * b`.''',
        r'''`min_batch` is a ceiling: `math.ceil(target * bytes_per_weight / 2)`, and at least 1. Refuse a `bool` with `type(x) is int`.''',
    ],
),
P(
    slug='nn00-03-kept-for-backward', title='Memory Kept for the Backward Pass', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Count the bytes that autograd keeps for the backward pass of an MLP for a batch, which depend on the activation, and find the largest batch that fits a budget.',
    related=[
        {'slug': 'nn00-03-layer-cost', 'why': 'The parameter and multiply-add counts that go with this memory count.'},
        {'slug': 'nn00-06-two-layer-backprop', 'why': 'The backward pass that uses what is kept here.'},
    ],
    statement=r'''Training keeps some of what the forward pass computed, because the backward pass needs it. For a network of dense layers with an activation after every layer except the last, PyTorch keeps, measured per sample:

- the input and the output of **every** layer (the output of a hidden layer is the activation `A`; for the last layer it is a tensor of the same size that the loss function keeps), each as `widths[k]` numbers;
- and, for the activations `"leaky_relu"`, `"gelu"` and `"silu"` only, the **input** `Z` of every hidden activation as well, `widths[k]` numbers for each hidden layer `k` (not the input and not the last layer). The activations `"relu"`, `"tanh"` and `"sigmoid"` do not need it.

Write `kept_bytes(widths, batch, activation, dtype_bytes=4)`: the number of bytes kept for a batch of `batch` samples, `batch` times the per-sample count times `dtype_bytes`. The parameters, the labels and the loss are not counted.

Write `largest_batch(widths, activation, budget_bytes, dtype_bytes=4)`: the largest batch whose `kept_bytes` is at most `budget_bytes`, or `0` if even one sample does not fit.

Bad input raises `ValueError`: `widths` must be a list of at least two positive integers, `activation` one of the five names above, `batch` a positive integer, `dtype_bytes` a positive integer, and `budget_bytes` a non-negative integer (a `bool` is never accepted as an integer).

**Example**

```python
kept_bytes([64, 256, 128, 10], 256, "relu")   # 468992
kept_bytes([64, 256, 128, 10], 256, "gelu")   # 862208
```''',
    starter=r'''def kept_bytes(widths, batch, activation, dtype_bytes=4):
    ...


def largest_batch(widths, activation, budget_bytes, dtype_bytes=4):
    ...''',
    tests=r'''def raises(call, *args, **kwargs):
    try:
        call(*args, **kwargs)
    except ValueError:
        return True
    except Exception:
        return False
    return False

W = [64, 256, 128, 10]
assert kept_bytes(W, 256, "relu") == 468992 and kept_bytes(W, 256, "tanh") == 468992 and kept_bytes(W, 256, "sigmoid") == 468992
assert kept_bytes(W, 256, "gelu") == 862208 and kept_bytes(W, 256, "silu") == 862208 and kept_bytes(W, 256, "leaky_relu") == 862208
assert kept_bytes(W, 64, "relu") == 117248 and kept_bytes(W, 1024, "relu") == 1875968
assert kept_bytes(W, 1, "relu") == 1832 and kept_bytes(W, 1, "gelu") == 3368
assert kept_bytes(W, 256, "relu", 2) == 234496 and kept_bytes(W, 256, "gelu", 8) == 1724416
assert kept_bytes([3, 4, 2], 1, "relu") == 4 * 9 and kept_bytes([3, 4, 2], 1, "gelu") == 4 * (9 + 4)
assert kept_bytes([5, 7], 2, "gelu") == 4 * 2 * 12 and kept_bytes([5, 7], 2, "relu") == 4 * 2 * 12
assert kept_bytes([2, 3, 4, 5], 1, "silu", 1) == 14 + 7 and kept_bytes([2, 3, 4, 5], 1, "relu", 1) == 14
assert type(kept_bytes(W, 3, "relu")) is int
# linear in the batch
assert kept_bytes(W, 300, "gelu") == 300 * kept_bytes(W, 1, "gelu")
assert largest_batch(W, "relu", 1048576) == 572 and largest_batch(W, "gelu", 1048576) == 311
assert largest_batch(W, "relu", 1832) == 1 and largest_batch(W, "relu", 1831) == 0 and largest_batch(W, "relu", 0) == 0
assert largest_batch(W, "relu", 3663) == 1 and largest_batch(W, "relu", 3664) == 2
assert largest_batch(W, "relu", 468992) == 256 and largest_batch(W, "relu", 468991) == 255
assert largest_batch(W, "relu", 468992, 2) == 512 and largest_batch([3, 4, 2], "relu", 36, 4) == 1
assert kept_bytes(W, largest_batch(W, "gelu", 10**7), "gelu") <= 10**7 < kept_bytes(W, largest_batch(W, "gelu", 10**7) + 1, "gelu")
assert type(largest_batch(W, "relu", 5000)) is int
assert raises(kept_bytes, [64], 8, "relu") and raises(kept_bytes, [], 8, "relu") and raises(kept_bytes, [64, 0, 10], 8, "relu")
assert raises(kept_bytes, [64, 10.0], 8, "relu") and raises(kept_bytes, (64, 10), 8, "relu") and raises(kept_bytes, [True, 10], 8, "relu")
assert raises(kept_bytes, W, 0, "relu") and raises(kept_bytes, W, -3, "relu") and raises(kept_bytes, W, 2.0, "relu") and raises(kept_bytes, W, True, "relu")
assert raises(kept_bytes, W, 8, "softmax") and raises(kept_bytes, W, 8, "ReLU") and raises(kept_bytes, W, 8, None)
assert raises(kept_bytes, W, 8, "relu", 0) and raises(kept_bytes, W, 8, "relu", 4.0) and raises(kept_bytes, W, 8, "relu", True)
assert raises(largest_batch, W, "relu", -1) and raises(largest_batch, W, "relu", 1.5) and raises(largest_batch, W, "relu", True)
assert raises(largest_batch, W, "mish", 100) and raises(largest_batch, [5], "relu", 100) and raises(largest_batch, W, "relu", 100, 0)''',
    solution=r'''def _positive_int(x):
    return type(x) is int and x > 0


_KEEPS_Z = ("leaky_relu", "gelu", "silu")
_KEEPS_OUTPUT_ONLY = ("relu", "tanh", "sigmoid")


def _per_sample(widths, activation):
    if not isinstance(widths, list) or len(widths) < 2 or not all(_positive_int(w) for w in widths):
        raise ValueError("widths must be a list of at least two positive integers")
    if activation not in _KEEPS_Z + _KEEPS_OUTPUT_ONLY:
        raise ValueError("unknown activation")
    count = sum(widths)
    if activation in _KEEPS_Z:
        count += sum(widths[1:-1])
    return count


def kept_bytes(widths, batch, activation, dtype_bytes=4):
    per_sample = _per_sample(widths, activation)
    if not _positive_int(batch):
        raise ValueError("batch must be a positive integer")
    if not _positive_int(dtype_bytes):
        raise ValueError("dtype_bytes must be a positive integer")
    return batch * per_sample * dtype_bytes


def largest_batch(widths, activation, budget_bytes, dtype_bytes=4):
    per_sample = _per_sample(widths, activation)
    if type(budget_bytes) is not int or budget_bytes < 0:
        raise ValueError("budget_bytes must be a non-negative integer")
    if not _positive_int(dtype_bytes):
        raise ValueError("dtype_bytes must be a positive integer")
    return budget_bytes // (per_sample * dtype_bytes)''',
    explanation=r'''What the backward pass needs depends on the formulas of the layers. A dense layer `Z = A W + b` needs its input `A` to compute the gradient of `W`; ReLU, tanh and sigmoid can write their slope from their own **output** (the slope of tanh is `1 - tanh^2`, of the sigmoid `s(1 - s)`, of ReLU is read from the sign of the output), and that output is the next layer's input, which is kept anyway, so they cost nothing extra. Leaky ReLU, GELU and SiLU need their **input** `Z`, a second tensor of the same size per hidden layer. The lesson measured this with PyTorch's `saved_tensors_hooks`: 468,992 bytes (plus 2,052 for the labels and the loss) with ReLU and 862,208 (plus the same) with GELU, for the network and batch of the example.

So the count per sample is `sum(widths)` for the first group and `sum(widths) + sum(widths[1:-1])` for the second: the slice `widths[1:-1]` is exactly the hidden layers. The memory is linear in the batch, so `largest_batch` is one integer division by the bytes per sample. Parameters are not in the count because they do not grow with the batch; the activations are, and for a large batch they are what runs the GPU out of memory.''',
    hints=[
        r'''Per sample, the input and every layer's output are `sum(widths)` numbers. The hidden layers are `widths[1:-1]`.''',
        r'''Only `leaky_relu`, `gelu` and `silu` add `sum(widths[1:-1])` more per sample. Multiply by the batch and by `dtype_bytes`.''',
        r'''Memory is linear in the batch, so the largest batch is `budget_bytes // (bytes per sample)`. That is 0 when one sample does not fit.''',
    ],
),
]
