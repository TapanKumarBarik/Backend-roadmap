# Neural networks 00.01 (XOR and hidden layers): stacked linear layers collapse into one, counting the Boolean functions one unit can compute, and building a parity network from step units.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/nn-00-01-xor.py
LECTURE = 'neural-networks/00-perceptrons-mlps-and-backpropagation/01-xor-problem-and-multi-layer-perceptrons/README.md'

PROBLEMS = [
P(
    slug='nn00-01-collapse-linear-layers', title='Collapse Stacked Linear Layers Into One', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Turn a list of linear layers with no activation between them into the single weight matrix and bias that compute the same thing.',
    related=[
        {'slug': 'matrix-multiplication', 'why': 'The collapse is a chain of matrix products.'},
        {'slug': 'mlp-forward-pass', 'why': 'A forward pass with an activation between the layers cannot be collapsed this way.'},
    ],
    statement=r'''Write `collapse(layers)`.

`layers` is a non-empty list or tuple of pairs `(W, b)`. `W` is a non-empty list of rows (lists), all of the same length, holding numbers; it has one row per input of the layer and one column per output. `b` is a list of numbers with one entry per output. A layer maps a row vector `x` to `x @ W + b`. The layers are applied in order, so the number of columns of one layer's `W` must equal the number of rows of the next.

Return `(W, b)` for the single layer that gives the same result as applying all of them in order, as new lists (do not return, or change, the lists you were given). Use ordinary `+` and `*`, so integers stay integers.

Anything else raises `ValueError`: `layers` not a non-empty list or tuple, a layer that is not a pair, a `W` that is empty, ragged or not a list of lists, a `b` of the wrong length, layers whose shapes do not fit together, or an entry that is not an `int` or a `float` (a `bool` is not a number here).

**Example**

```python
collapse([([[1, 2], [3, 4]], [1, 0]), ([[1], [1]], [5])])   # ([[3], [7]], [6])
```

For `x = (x1, x2)` the first layer gives `(x1 + 3*x2 + 1, 2*x1 + 4*x2)`, and the second adds the two and 5: `3*x1 + 7*x2 + 6`.''',
    starter=r'''def collapse(layers):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def forward(layers, x):
    for W, b in layers:
        x = [sum(x[i] * W[i][j] for i in range(len(W))) + b[j] for j in range(len(b))]
    return x

assert collapse([([[1, 2], [3, 4]], [1, 0]), ([[1], [1]], [5])]) == ([[3], [7]], [6])
one = ([[1, 2, 3], [4, 5, 6]], [7, 8, 9])
got = collapse([one])
assert got == ([[1, 2, 3], [4, 5, 6]], [7, 8, 9])
assert got[0] is not one[0] and got[0][0] is not one[0][0] and got[1] is not one[1]
got[0][0][0] = 99
got[1][0] = 99
assert one == ([[1, 2, 3], [4, 5, 6]], [7, 8, 9])
swap = collapse([([[0, 1], [1, 0]], [0, 0]), ([[1, 0], [0, 2]], [10, 20])])
assert swap == ([[0, 2], [1, 0]], [10, 20])
deep = [([[1, 0, 2], [0, 1, -1]], [1, 2, 3]), ([[2, 1], [0, 1], [1, 1]], [0, -1]), ([[1], [-2]], [4])]
assert collapse(deep) == ([[-2], [-1]], [-1])
for x in ([0, 0], [1, 0], [0, 1], [1, 1], [3, -2], [-5, 7]):
    W, b = collapse(deep)
    assert forward([(W, b)], x) == forward(deep, x), x
assert collapse(deep)[1] == forward(deep, [0, 0])
flo = [([[0.5, 1.5], [2.0, -0.25]], [0.5, 1.0]), ([[2.0], [4.0]], [0.25])]
W, b = collapse(flo)
for x in ([0, 0], [1, 1], [2.0, -4.0], [0.5, 0.25]):
    assert forward([(W, b)], x) == forward(flo, x), x
assert all(type(v) is float for row in W for v in row) and type(b[0]) is float
ints = collapse([([[1]], [2]), ([[3]], [4])])
assert ints == ([[3]], [10]) and type(ints[0][0][0]) is int and type(ints[1][0]) is int
wide = [([[1, 2, 3, 4]], [0, 0, 0, 0]), ([[1], [1], [1], [1]], [0])]
assert collapse(wide) == ([[10]], [0])
assert collapse(tuple(wide)) == ([[10]], [0])
many = [([[1, 1], [0, 1]], [1, 0])] * 5
W, b = collapse(many)
for x in ([1, 0], [0, 1], [2, 3]):
    assert forward([(W, b)], x) == forward(many, x)
assert W == [[1, 5], [0, 1]] and b == [5, 10]
for bad in ([], (), None, "ab", 5, {}):
    assert raises(ValueError, collapse, bad), bad
OK = ([[1, 2], [3, 4]], [1, 0])
for bad in ([5], [(OK[0],)], [(OK[0], OK[1], 1)], [([], [1])], [([[]], [])], [([[1, 2], [3]], [1, 2])], [([1, 2], [1, 2])], [([[1, 2], [3, 4]], [1])], [([[1, 2], [3, 4]], [1, 2, 3])], [([[1, 2], [3, 4]], 7)], [([[1, 2], [3, 4]], (1, 2))], [([[1, 2], 3], [1, 2])], [OK, ([[1], [1], [1]], [0])], [OK, ([[1, 2, 3]], [0, 0, 0])], [([[True, 2], [3, 4]], [1, 0])], [([[1, 2], [3, 4]], [1, True])], [([["1", 2], [3, 4]], [1, 0])], [([[1, 2], [3, 4]], [None, 0])], [([[1, 2], [3, 4]], [1, 0]), ([[1], [1]], ["5"])]):
    assert raises(ValueError, collapse, bad), bad''',
    solution=r'''def _number(v):
    return type(v) in (int, float)


def _check(layer):
    if not isinstance(layer, (list, tuple)) or len(layer) != 2:
        raise ValueError("a layer is a pair (W, b)")
    W, b = layer
    if not isinstance(W, list) or not W or not isinstance(b, list):
        raise ValueError("W must be a non-empty list of rows and b a list")
    cols = len(W[0]) if isinstance(W[0], list) else 0
    if cols < 1 or len(b) != cols:
        raise ValueError("b needs one entry per column of W")
    for row in W:
        if not isinstance(row, list) or len(row) != cols or not all(_number(v) for v in row):
            raise ValueError("W must be a rectangle of numbers")
    if not all(_number(v) for v in b):
        raise ValueError("b must hold numbers")
    return W, b


def collapse(layers):
    if not isinstance(layers, (list, tuple)) or not layers:
        raise ValueError("layers must be a non-empty list")
    W, b = _check(layers[0])
    W = [list(row) for row in W]
    b = list(b)
    for layer in layers[1:]:
        W2, b2 = _check(layer)
        if len(W2) != len(W[0]):
            raise ValueError("the layers do not fit together")
        cols = len(W2[0])
        W = [[sum(row[k] * W2[k][j] for k in range(len(W2))) for j in range(cols)] for row in W]
        b = [sum(b[k] * W2[k][j] for k in range(len(W2))) + b2[j] for j in range(cols)]
    return W, b''',
    explanation=r'''A layer is `x -> x @ W + b`. Feed that into a second layer `(W2, b2)` and you get `(x @ W + b) @ W2 + b2 = x @ (W @ W2) + (b @ W2 + b2)`: the weights multiply and the bias is carried through the next layer's weights, and then the next layer's own bias is added. Fold the list from the left, one layer at a time, and the answer is one matrix and one bias.

This is why a network of linear layers with nothing between them is no more expressive than one layer: it cannot compute XOR, however deep it is. The tests pin the order of the product (`W @ W2`, not `W2 @ W`), the carried bias, the shape checks between layers, and that the result is built from copies.''',
    hints=[
        r'''Fold from the left. Keep the current `(W, b)` and merge the next layer into it.''',
        r'''The new weights are the matrix product `W @ W2`, in that order (row `i` of `W` times column `j` of `W2`).''',
        r'''The old bias goes through the next layer's weights too: `new_b[j] = sum(b[k] * W2[k][j]) + b2[j]`.''',
    ],
),
P(
    slug='nn00-01-count-threshold-functions', title='Count the Boolean Functions One Unit Can Compute', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Brute-force every small setting of one threshold unit and count how many different truth tables it can produce for n inputs.',
    related=[
        {'slug': 'logistic-regression-step', 'why': 'The same weighted sum of the inputs plus a bias.'},
        {'slug': 'counting-bits', 'why': 'Another problem about the 0/1 patterns of a few bits.'},
    ],
    statement=r'''Write `count_threshold_functions(n, limit)`.

A threshold unit with `n` inputs has an integer weight `w[i]` for each input and an integer bias `b`. On a 0/1 input `x` it answers `1` if `sum(w[i] * x[i]) + b > 0` and `0` otherwise (a sum of exactly 0 answers `0`). Its **truth table** is the tuple of its answers on all `2 ** n` inputs.

Try every unit whose weights are integers from `-limit` to `limit` (both included) and whose bias is an integer from `-n * limit` to `n * limit` (both included), and return how many **different** truth tables they produce.

`n` must be an integer from 1 to 4 and `limit` an integer of at least 0 (a `bool` is not an integer here); anything else raises `ValueError`.

**Example**

```python
count_threshold_functions(1, 1)   # 4: always 0, always 1, "x" and "not x"
count_threshold_functions(2, 1)   # 14: every two-input function except XOR and XNOR
```''',
    starter=r'''def count_threshold_functions(n, limit):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert count_threshold_functions(1, 0) == 1
assert count_threshold_functions(1, 1) == 4
assert count_threshold_functions(2, 0) == 1
assert count_threshold_functions(2, 1) == 14
assert count_threshold_functions(2, 2) == 14
assert count_threshold_functions(2, 5) == 14
assert count_threshold_functions(3, 0) == 1
assert count_threshold_functions(3, 1) == 56
assert count_threshold_functions(3, 2) == 104
assert count_threshold_functions(3, 3) == 104
assert count_threshold_functions(3, 4) == 104
assert count_threshold_functions(4, 0) == 1
assert count_threshold_functions(4, 1) == 218
assert count_threshold_functions(4, 2) == 986
assert count_threshold_functions(4, 3) == 1882
assert type(count_threshold_functions(2, 1)) is int
for bad in ((0, 1), (5, 1), (-1, 1), (2, -1), (True, 1), (2, True), (2.0, 1), (2, 1.0), ("2", 1), (2, None), (None, 1)):
    assert raises(ValueError, count_threshold_functions, *bad), bad''',
    solution=r'''from itertools import product


def count_threshold_functions(n, limit):
    if type(n) is not int or type(limit) is not int or not 1 <= n <= 4 or limit < 0:
        raise ValueError("n must be an integer from 1 to 4 and limit an integer of at least 0")
    inputs = list(product((0, 1), repeat=n))
    tables = set()
    reach = n * limit
    for w in product(range(-limit, limit + 1), repeat=n):
        sums = [sum(wi * xi for wi, xi in zip(w, x)) for x in inputs]
        for b in range(-reach, reach + 1):
            tables.add(tuple(1 if s + b > 0 else 0 for s in sums))
    return len(tables)''',
    explanation=r'''Each setting of the dials gives one truth table; many settings give the same one, so collect the tables in a **set** of tuples and count the set. The weighted sums do not depend on the bias, so compute them once per weight vector and only add `b` inside the loop over biases.

The numbers are the ones in the lesson: with `n = 2` all 14 functions that one unit can compute already appear with weights in `-1..1` (XOR and XNOR never do, at any `limit`); with `n = 3` the full 104 needs weights up to 2, and with `n = 4` the full 1,882 needs weights up to 3. Count only what the dials can reach: a smaller `limit` gives a smaller answer, which is why the tests pin the smaller limits too. With `limit = 0` every weight is 0 and the only bias is 0, so the single unit always answers 0 and the count is 1.''',
    hints=[
        r'''Turn each setting into a tuple of answers over `product((0, 1), repeat=n)` and put it in a set.''',
        r'''`range(-limit, limit + 1)` includes `limit`; the bias range is `-n * limit` to `n * limit`, also both included.''',
        r'''`product(range(...), repeat=n)` walks every weight vector.''',
    ],
),
P(
    slug='nn00-01-parity-network', title='Build a Parity Network With Step Units', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write the weights of a network of step units with one hidden layer that computes the parity of n bits, using at most n hidden units.',
    related=[
        {'slug': 'mlp-forward-pass', 'why': 'The same two-layer forward pass, here with a step in place of a smooth activation.'},
        {'slug': 'maximum-xor', 'why': 'Another problem where xor and parity of bits do the work.'},
    ],
    statement=r'''Write `parity_network(n)`.

It returns `(hidden, out)` describing a network of step units. `hidden` is a list of `(weights, bias)` pairs, one per hidden unit, where `weights` is a list of `n` numbers; `out` is a pair `(weights, bias)` with one weight per hidden unit. A unit answers `1` if `sum(weights[i] * inputs[i]) + bias > 0` and `0` otherwise (a sum of exactly 0 answers `0`). The output unit's inputs are the answers of the hidden units, in order.

The network must answer `1` when an odd number of the `n` input bits are 1 and `0` when the number is even, **for all `2 ** n` inputs**, and it must have **at most `n` hidden units**.

`n` must be an integer from 1 to 8 (a `bool` is not an integer here); anything else raises `ValueError`. Any correct network is accepted.

**Example**

```python
hidden, out = parity_network(2)   # for example 2 hidden units: "at least 1 bit on", "at least 2 bits on"
```''',
    starter=r'''def parity_network(n):
    ...''',
    tests=r'''from itertools import product

def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def step(z):
    return 1 if z > 0 else 0

def run(net, bits):
    hidden, (ow, ob) = net
    h = [step(sum(w * x for w, x in zip(ws, bits)) + b) for ws, b in hidden]
    return step(sum(w * v for w, v in zip(ow, h)) + ob)

for n in range(1, 9):
    net = parity_network(n)
    hidden, out = net
    assert 1 <= len(hidden) <= n, (n, len(hidden))
    assert all(len(ws) == n for ws, b in hidden), n
    assert len(out[0]) == len(hidden), n
    for bits in product((0, 1), repeat=n):
        assert run(net, bits) == sum(bits) % 2, (n, bits)
net1 = parity_network(1)
assert run(net1, (0,)) == 0 and run(net1, (1,)) == 1
net3 = parity_network(3)
assert [run(net3, b) for b in product((0, 1), repeat=3)] == [0, 1, 1, 0, 1, 0, 0, 1]
assert parity_network(4) is not parity_network(4)
a = parity_network(2)
a[0][0][0][0] = 123
assert run(parity_network(2), (1, 0)) == 1
for bad in (0, 9, -1, True, 2.0, "2", None, [3]):
    assert raises(ValueError, parity_network, bad), bad''',
    solution=r'''def parity_network(n):
    if type(n) is not int or not 1 <= n <= 8:
        raise ValueError("n must be an integer from 1 to 8")
    # Hidden unit k (k = 1..n) answers 1 when at least k inputs are on. The output unit adds them with signs +1, -1, +1, ...:
    # with s inputs on the running sum is 1 for odd s and 0 for even s.
    hidden = [([1] * n, -(k - 0.5)) for k in range(1, n + 1)]
    out = ([1 if k % 2 == 1 else -1 for k in range(1, n + 1)], -0.5)
    return hidden, out''',
    explanation=r'''The construction from the lesson: hidden unit `k` fires when at least `k` of the `n` inputs are on, which is a weighted sum with all weights 1 and a bias of `-(k - 0.5)`. If `s` inputs are on, units `1..s` fire and the rest stay off. The output unit adds the hidden answers with alternating signs `+1, -1, +1, ...`: the sum of the first `s` signs is 1 when `s` is odd and 0 when `s` is even, so a bias of `-0.5` makes the step answer the parity.

That shows `n` hidden units are enough. It does not show that fewer cannot do it, so the tests only demand **at most** `n` and accept any network that is right on every input. A fresh network is built on every call, so editing one does not change the next.''',
    hints=[
        r'''Let hidden unit `k` answer "at least `k` inputs are on": all weights 1 and a bias chosen so that the sum is above 0 for `k` inputs on and not above 0 for `k - 1`.''',
        r'''Count `s` inputs on: the first `s` hidden units are 1 and the rest 0. Choose output weights so that the sum is 1 when `s` is odd and 0 when it is even.''',
        r'''Alternating output weights `+1, -1, +1, ...` do it, and a bias of `-0.5` turns the sum 0 or 1 into the answer.''',
    ],
),
]
