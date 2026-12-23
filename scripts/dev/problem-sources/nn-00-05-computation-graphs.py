# Neural networks 00.05 (Computation graphs): a reverse pass over a recorded program, a gradient tape with accumulation and a freed graph, and a topological order.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/nn-00-05-computation-graphs.py
LECTURE = 'neural-networks/00-perceptrons-mlps-and-backpropagation/05-computation-graphs-and-chain-rule-by-hand/README.md'

PROBLEMS = [
P(
    slug='nn00-05-reverse-pass', title='Reverse Pass Over a Recorded Program', topic='ml-from-scratch', difficulty='intermediate', module=LECTURE,
    description='Evaluate a straight-line program forward, then walk it backwards once and return the adjoint of every node, adding the contributions of every use.',
    related=[
        {'slug': 'scalar-reverse-autograd', 'why': 'The same walk, written as a class with operators.'},
        {'slug': 'softmax', 'why': 'A function you could record as a program of exp, add and a division.'},
    ],
    statement=r'''A **program** is a list of nodes. Node `k` is a tuple whose first item names the operation:

| node | meaning | uses |
| :--- | :--- | :--- |
| `('input',)` | the next number of `inputs`, in order | nothing |
| `('add', i, j)` | `values[i] + values[j]` | nodes `i` and `j` |
| `('mul', i, j)` | `values[i] * values[j]` | nodes `i` and `j` |
| `('exp', i)` | `e ** values[i]` | node `i` |
| `('sigmoid', i)` | `1 / (1 + e ** -values[i])` | node `i` |

The numbers `i` and `j` are positions of **earlier** nodes (`0 <= i < k`), and `i` and `j` may be the same node.

Write `reverse_pass(program, inputs)` that returns `(values, adjoints)`, two lists of floats with one entry per node:

- `values[k]` is the value of node `k`;
- `adjoints[k]` is the slope of the **last** node with respect to node `k`: the last node gets `1.0`, then the nodes are visited from the last to the first and every node **adds** its adjoint times the local slope to each node it used. A node used twice, or by two different nodes, receives both contributions. A node that the last node does not depend on has adjoint `0.0`.

`sigmoid` must not overflow: `sigmoid` of `-800.0` is `0.0` and of `800.0` is `1.0`, not an error.

Raise `ValueError` for: a program that is not a non-empty list or tuple; a node that is not a tuple or list, has an unknown name or the wrong number of items; an index that is not an `int` (a `bool` is not), or is not the position of an earlier node; `inputs` that is not a list or tuple, holds anything but finite numbers (a `bool` is not a number), or whose length differs from the number of `('input',)` nodes; a value that overflows (`('exp', i)` of `1000.0`).

**Example**

```python
program = [('input',), ('add', 0, 0)]          # b = a + a
reverse_pass(program, [3.0])                    # ([3.0, 6.0], [2.0, 1.0])
```''',
    starter=r'''import math


def reverse_pass(program, inputs):
    """Return (values, adjoints) for a straight-line program."""
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False


def close(a, b):
    return abs(a - b) < 1e-12


def sig(z):
    return 1.0 / (1.0 + math.exp(-z))


F = [('input',), ('input',), ('add', 0, 1), ('input',), ('sigmoid', 3), ('mul', 2, 4), ('mul', 0, 1), ('exp', 6), ('add', 5, 7)]
for x, y, z in ((2.0, -1.0, 0.0), (0.5, 1.5, -2.0), (-1.0, 0.3, 4.0), (0, 1, 2)):
    values, adj = reverse_pass(F, [x, y, z])
    assert len(values) == 9 and len(adj) == 9
    assert close(values[8], (x + y) * sig(z) + math.exp(x * y))
    assert close(adj[0], sig(z) + y * math.exp(x * y)), (x, y, z)
    assert close(adj[1], sig(z) + x * math.exp(x * y)), (x, y, z)
    assert close(adj[3], (x + y) * sig(z) * (1 - sig(z))), (x, y, z)
    assert adj[8] == 1.0 and close(adj[7], 1.0) and close(adj[5], 1.0) and close(adj[2], sig(z)) and close(adj[4], x + y)
values, adj = reverse_pass(F, [2, -1, 0])
assert abs(adj[0] - 0.364664716763) < 1e-9 and abs(adj[1] - 0.770670566) < 1e-8 and abs(adj[3] - 0.25) < 1e-12
assert all(type(v) is float for v in values) and all(type(a) is float for a in adj)
assert reverse_pass([('input',), ('add', 0, 0)], [3.0]) == ([3.0, 6.0], [2.0, 1.0])
assert reverse_pass([('input',), ('mul', 0, 0)], [5.0]) == ([5.0, 25.0], [10.0, 1.0])
assert reverse_pass([('input',), ('input',), ('mul', 0, 1), ('add', 2, 0)], [3, 2]) == ([3.0, 2.0, 6.0, 9.0], [3.0, 3.0, 1.0, 1.0])
assert reverse_pass([('input',)], [4.5]) == ([4.5], [1.0])
assert reverse_pass([('input',), ('input',), ('add', 0, 0)], [1.0, 9.0])[1] == [2.0, 0.0, 1.0]
assert reverse_pass([('input',), ('input',), ('mul', 0, 0), ('add', 2, 2)], [3.0, 7.0])[1] == [12.0, 0.0, 2.0, 1.0]
values, adj = reverse_pass([('input',), ('exp', 0), ('exp', 1), ('exp', 2)], [0.1])
assert close(values[3], math.exp(math.exp(math.exp(0.1)))) and close(adj[0], values[1] * values[2] * values[3])
assert reverse_pass([('input',), ('input',), ('add', 0, 1)], [2.0, 0.0])[0][2] == 2.0
values, adj = reverse_pass([('input',), ('sigmoid', 0)], [-800.0])
assert values[1] == 0.0 and adj[0] == 0.0
values, adj = reverse_pass([('input',), ('sigmoid', 0)], [800.0])
assert values[1] == 1.0 and adj[0] == 0.0
assert reverse_pass((('input',),), (2.0,)) == ([2.0], [1.0])
assert reverse_pass([('input',), ('input',), ('mul', 0, 1), ('mul', 2, 1)], [2.0, 3.0]) == ([2.0, 3.0, 6.0, 18.0], [9.0, 12.0, 3.0, 1.0])
big = [('input',)] + [('add', k, k) for k in range(0, 40)]
values, adj = reverse_pass(big, [1.0])
assert values[-1] == 2.0 ** 40 and adj[0] == 2.0 ** 40
inputs = [1.0, 2.0]
program = [('input',), ('input',), ('mul', 0, 1)]
reverse_pass(program, inputs)
assert inputs == [1.0, 2.0] and program == [('input',), ('input',), ('mul', 0, 1)]
for bad in (None, [], (), "abc", 5, {}):
    assert raises(ValueError, reverse_pass, bad, [1.0]), bad
assert raises(ValueError, reverse_pass, [], []) and raises(ValueError, reverse_pass, (), ())
for bad_node in (('nope',), ('add', 0), ('add', 0, 0, 0), ('exp',), ('exp', 0, 0), ('input', 0), (), "add", 7, None, ['exp', 0, 1], ('sigmoid', 0, 0), (['exp'], 0), (1, 0)):
    assert raises(ValueError, reverse_pass, [('input',), bad_node], [1.0]), bad_node
for bad_index in (1, 2, -1, True, False, 0.0, "0", None, [0], 5):
    assert raises(ValueError, reverse_pass, [('input',), ('exp', bad_index)], [1.0]), bad_index
assert raises(ValueError, reverse_pass, [('input',), ('add', 0, 1)], [1.0])
assert raises(ValueError, reverse_pass, [('add', 0, 0)], [])
assert raises(ValueError, reverse_pass, [('input',), ('input',), ('add', 0, 1)], [1.0])
assert raises(ValueError, reverse_pass, [('input',), ('input',), ('add', 0, 1)], [1.0, 2.0, 3.0])
assert raises(ValueError, reverse_pass, [('input',), ('exp', 0)], [])
assert reverse_pass([('input',), ('exp', 0)], [0.0])[0] == [0.0, 1.0]
for bad_inputs in (None, "1", 3, [float("nan")], [float("inf")], [float("-inf")], [True], [False], ["1.0"], [None], [[1.0]]):
    assert raises(ValueError, reverse_pass, [('input',), ('exp', 0)], bad_inputs), bad_inputs
assert raises(ValueError, reverse_pass, [('input',), ('exp', 0)], [1000.0])
assert raises(ValueError, reverse_pass, [('input',), ('input',), ('mul', 0, 1)], [1e200, 1e200])''',
    solution=r'''import math

ARITY = {'input': 0, 'add': 2, 'mul': 2, 'exp': 1, 'sigmoid': 1}


def _is_number(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def _sigmoid(z):
    if z >= 0:
        return 1.0 / (1.0 + math.exp(-z))
    e = math.exp(z)
    return e / (1.0 + e)


def reverse_pass(program, inputs):
    if not isinstance(program, (list, tuple)) or not program:
        raise ValueError("program must be a non-empty list")
    if not isinstance(inputs, (list, tuple)) or not all(_is_number(v) for v in inputs):
        raise ValueError("inputs must be a list of finite numbers")
    values = []
    taken = 0
    for k, node in enumerate(program):
        if not isinstance(node, (list, tuple)) or not node or not isinstance(node[0], str) or node[0] not in ARITY:
            raise ValueError("unknown node")
        op = node[0]
        if len(node) - 1 != ARITY[op]:
            raise ValueError("wrong number of arguments")
        for a in node[1:]:
            if isinstance(a, bool) or not isinstance(a, int) or not 0 <= a < k:
                raise ValueError("a node can only use earlier nodes")
        try:
            if op == 'input':
                if taken >= len(inputs):
                    raise ValueError("not enough inputs")
                value = float(inputs[taken])
                taken += 1
            elif op == 'add':
                value = values[node[1]] + values[node[2]]
            elif op == 'mul':
                value = values[node[1]] * values[node[2]]
            elif op == 'exp':
                value = math.exp(values[node[1]])
            else:
                value = _sigmoid(values[node[1]])
        except OverflowError:
            raise ValueError("value overflows")
        if not math.isfinite(value):
            raise ValueError("value overflows")
        values.append(value)
    if taken != len(inputs):
        raise ValueError("too many inputs")
    adjoints = [0.0] * len(program)
    adjoints[-1] = 1.0
    for k in range(len(program) - 1, -1, -1):
        node = program[k]
        op = node[0]
        g = adjoints[k]
        if op == 'add':
            adjoints[node[1]] += g
            adjoints[node[2]] += g
        elif op == 'mul':
            adjoints[node[1]] += g * values[node[2]]
            adjoints[node[2]] += g * values[node[1]]
        elif op == 'exp':
            adjoints[node[1]] += g * values[k]
        elif op == 'sigmoid':
            adjoints[node[1]] += g * values[k] * (1.0 - values[k])
    return values, adjoints''',
    explanation=r'''The forward loop is the program run once; it keeps every value because the backward loop needs them (a `mul` node's slope with respect to one input is the other input's value, an `exp` node's slope is its own value). The backward loop starts from the seed `1.0` at the last node and visits the nodes from last to first. Because every node uses only earlier nodes, that order is a reverse topological order: by the time a node is visited, every node that uses it has already added its contribution, so its adjoint is complete.

The one line that matters is `+=`. In `('add', 0, 0)` the same node is used twice and must receive the contribution twice; in the lesson's function `x` is used by an `add` and a `mul` and receives one term from each. With `=` the last writer wins and the gradient is silently too small. The tests also pin down the edges: a node the output does not use keeps `0.0`, a `sigmoid` of `-800` uses the `exp(z) / (1 + exp(z))` form so it cannot overflow, and an `exp` of `1000.0` is reported as a `ValueError` rather than escaping as `OverflowError`.''',
    hints=[
        r'''Keep the forward values in a list as you go: the backward loop reads them. Check every node (name, arity, indices) while you build it, before anything depends on it.''',
        r'''Backward: `adjoints[-1] = 1.0`, then `for k in range(n - 1, -1, -1)`. For `mul`, node `i` receives `adjoints[k] * values[j]` and node `j` receives `adjoints[k] * values[i]`. Use `+=`.''',
        r'''`('add', 0, 0)` uses node 0 twice, so `adjoints[0]` must receive `adjoints[k]` twice. For the sigmoid, the local slope is `s * (1 - s)` with `s = values[k]`; compute `s` as `exp(z) / (1 + exp(z))` when `z < 0`.''',
    ],
),
P(
    slug='nn00-05-gradient-tape', title='A Gradient Tape That Adds Up and Frees Its Graph', topic='ml-from-scratch', difficulty='advanced', module=LECTURE,
    description='A class that records add and mul, accumulates leaf gradients across backward calls until zero_grad, and refuses a second backward through a freed graph.',
    related=[
        {'slug': 'scalar-reverse-autograd', 'why': 'The operator-overloading version, without accumulation across calls.'},
        {'slug': 'nn00-05-reverse-pass', 'why': 'The single walk that backward repeats.'},
    ],
    statement=r'''Write the class `Tape` that records scalar arithmetic and differentiates it, with the two behaviours of PyTorch's `.grad` that surprise people: gradients **add up** across calls to `backward`, and a graph is **freed** by `backward` unless you ask to keep it.

Nodes are plain `int` ids, numbered `0, 1, 2, ...` in the order they are created.

- `var(value)` creates a leaf holding a finite number (`int` or `float`, not `bool`) and returns its id.
- `add(a, b)` and `mul(a, b)` create a node from two existing ids (they may be the same id) and return its id. The value is computed at once and stored as a `float`.
- `value(node)` returns the stored value.
- `grad(node)` returns the gradient stored at a **leaf**, a `float` that starts at `0.0`. Only leaves keep a gradient: asking for a non-leaf raises `ValueError`.
- `zero_grad()` sets the gradient of every leaf to `0.0`.
- `backward(node, retain_graph=False)` seeds `node` with `1.0`, walks the nodes `node` depends on from the newest to the oldest, and **adds** each leaf's result to the gradient it already holds. Then, unless `retain_graph` is true, it marks every **non-leaf** that it walked as freed. Leaves are never freed.
- If `node`, or anything it depends on, is a freed non-leaf, `backward` raises `RuntimeError` **before changing any gradient**. A node that was not walked is not freed: its graph can still be used. Creating new nodes from freed nodes is allowed.

Any id that does not exist (not an `int`, a `bool`, negative, or too large) raises `ValueError` in every method that takes one. `retain_graph` is any truthy or falsy value.

**Example**

```python
t = Tape()
x = t.var(3.0)
y = t.mul(x, x)           # 9.0
t.backward(y, retain_graph=True)
t.grad(x)                 # 6.0
t.backward(y)             # a second call adds again
t.grad(x)                 # 12.0
t.backward(y)             # RuntimeError: y was freed by the call before
```''',
    starter=r'''import math


class Tape:
    """Records add and mul on scalars and differentiates them."""
    ...''',
    tests=r'''def raises(error, call, *args, **kwargs):
    try:
        call(*args, **kwargs)
    except error:
        return True
    except Exception:
        return False
    return False


def sum_and_product():
    t = Tape()
    x, y = t.var(2.0), t.var(-1.0)
    assert (x, y) == (0, 1)
    s = t.add(x, y)
    p = t.mul(x, y)
    f = t.add(s, p)
    assert (s, p, f) == (2, 3, 4)
    assert [t.value(k) for k in range(5)] == [2.0, -1.0, 1.0, -2.0, -1.0]
    assert type(t.value(x)) is float and type(t.value(f)) is float
    assert t.grad(x) == 0.0 and t.grad(y) == 0.0 and type(t.grad(x)) is float
    return True


def adds_up_and_zero_grad():
    t = Tape()
    x, y = t.var(2.0), t.var(-1.0)
    f = t.add(t.add(x, y), t.mul(x, y))
    t.backward(f, retain_graph=True)
    assert (t.grad(x), t.grad(y)) == (0.0, 3.0)
    t.backward(f, retain_graph=True)
    assert (t.grad(x), t.grad(y)) == (0.0, 6.0)
    t.zero_grad()
    assert (t.grad(x), t.grad(y)) == (0.0, 0.0)
    t.backward(f)
    assert (t.grad(x), t.grad(y)) == (0.0, 3.0)
    return True


def freed_after_backward():
    t = Tape()
    x, y = t.var(2.0), t.var(-1.0)
    s = t.add(x, y)
    p = t.mul(x, y)
    f = t.add(s, p)
    t.backward(f)
    assert raises(RuntimeError, t.backward, f)
    assert raises(RuntimeError, t.backward, s) and raises(RuntimeError, t.backward, p)
    assert (t.grad(x), t.grad(y)) == (0.0, 3.0)
    assert t.value(f) == -1.0
    return True


def one_node_used_twice():
    t = Tape()
    a = t.var(3.0)
    b = t.add(a, a)
    t.backward(b)
    assert t.grad(a) == 2.0
    c = t.mul(a, a)
    t.backward(c, retain_graph=True)
    assert t.grad(a) == 8.0
    t.backward(c, retain_graph=False)
    assert t.grad(a) == 14.0
    assert raises(RuntimeError, t.backward, c)
    d = t.mul(c, b)
    assert t.value(d) == 54.0
    assert raises(RuntimeError, t.backward, d)
    assert t.grad(a) == 14.0
    return True


def two_branches():
    t = Tape()
    u, v = t.var(1.5), t.var(4.0)
    left = t.mul(u, v)
    right = t.add(u, v)
    t.backward(left)
    assert (t.grad(u), t.grad(v)) == (4.0, 1.5)
    assert raises(RuntimeError, t.backward, left)
    t.backward(right)
    assert (t.grad(u), t.grad(v)) == (5.0, 2.5)
    top = t.add(left, right)
    assert raises(RuntimeError, t.backward, top)
    assert (t.grad(u), t.grad(v)) == (5.0, 2.5)
    fresh = t.mul(u, u)
    t.backward(fresh)
    assert t.grad(u) == 8.0 and t.grad(v) == 2.5
    return True


def only_the_walked_part_is_freed():
    t = Tape()
    q, r = t.var(2.0), t.var(5.0)
    unused = t.mul(r, r)
    used = t.mul(q, q)
    t.backward(used)
    assert t.grad(q) == 4.0 and t.grad(r) == 0.0
    t.backward(unused)
    assert t.grad(r) == 10.0
    return True


def a_leaf_is_never_freed():
    t = Tape()
    lone = t.var(7.0)
    t.backward(lone)
    t.backward(lone)
    assert t.grad(lone) == 2.0
    t.backward(lone, retain_graph=True)
    assert t.grad(lone) == 3.0
    return True


def a_training_loop():
    t = Tape()
    w = t.var(1.5)
    for call in range(3):
        loss = t.mul(t.mul(w, t.var(4.0)), t.mul(w, t.var(4.0)))
        t.backward(loss)
        assert t.grad(w) == 48.0 * (call + 1)
    t.zero_grad()
    loss = t.mul(t.mul(w, t.var(4.0)), t.mul(w, t.var(4.0)))
    t.backward(loss)
    assert t.grad(w) == 48.0
    return True


def retain_graph_is_truthiness_and_ints_become_floats():
    t = Tape()
    k = t.var(2)
    m = t.mul(k, k)
    assert t.value(k) == 2.0 and type(t.value(k)) is float and t.value(m) == 4.0
    t.backward(m, 1)
    assert t.grad(k) == 4.0
    t.backward(m, 1)
    assert t.grad(k) == 8.0
    t.backward(m, 0)
    assert t.grad(k) == 12.0
    assert raises(RuntimeError, t.backward, m, retain_graph=True)
    assert raises(ValueError, t.grad, m)
    assert t.grad(k) == 12.0
    return True


def bad_ids_and_values():
    t = Tape()
    leaf = t.var(1.0)
    node = t.add(leaf, leaf)
    for method in (t.value, t.grad, t.backward):
        for bad in (-1, 2, 99, True, False, 1.0, "0", None, [0]):
            assert raises(ValueError, method, bad), (method.__name__, bad)
    assert raises(ValueError, t.add, 0, 5) and raises(ValueError, t.add, 5, 0)
    assert raises(ValueError, t.mul, -1, 0) and raises(ValueError, t.mul, 0, True)
    assert t.value(0) == 1.0 and t.value(1) == 2.0 and raises(ValueError, t.value, 2)
    assert t.add(leaf, node) == 2 and t.value(2) == 3.0
    for bad in (True, False, "1.0", None, float("nan"), float("inf"), [1.0]):
        assert raises(ValueError, t.var, bad), bad
    assert t.var(-3) == 3 and t.value(3) == -3.0 and t.var(0) == 4
    t.backward(2)
    assert t.grad(leaf) == 3.0
    assert raises(RuntimeError, t.backward, node) and raises(RuntimeError, t.backward, 2)
    return True


assert sum_and_product()
assert adds_up_and_zero_grad()
assert freed_after_backward()
assert one_node_used_twice()
assert two_branches()
assert only_the_walked_part_is_freed()
assert a_leaf_is_never_freed()
assert a_training_loop()
assert retain_graph_is_truthiness_and_ints_become_floats()
assert bad_ids_and_values()''',
    solution=r'''import math


class Tape:
    def __init__(self):
        self._value = []
        self._op = []
        self._grad = []
        self._freed = []

    def _check(self, node):
        if isinstance(node, bool) or not isinstance(node, int) or not 0 <= node < len(self._value):
            raise ValueError("unknown node")

    def var(self, value):
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
            raise ValueError("a leaf needs a finite number")
        self._value.append(float(value))
        self._op.append(("leaf",))
        self._grad.append(0.0)
        self._freed.append(False)
        return len(self._value) - 1

    def _binary(self, kind, a, b):
        self._check(a)
        self._check(b)
        x, y = self._value[a], self._value[b]
        self._value.append(x + y if kind == "add" else x * y)
        self._op.append((kind, a, b))
        self._grad.append(0.0)
        self._freed.append(False)
        return len(self._value) - 1

    def add(self, a, b):
        return self._binary("add", a, b)

    def mul(self, a, b):
        return self._binary("mul", a, b)

    def value(self, node):
        self._check(node)
        return self._value[node]

    def grad(self, node):
        self._check(node)
        if self._op[node][0] != "leaf":
            raise ValueError("only leaves keep a gradient")
        return self._grad[node]

    def zero_grad(self):
        self._grad = [0.0] * len(self._grad)

    def backward(self, node, retain_graph=False):
        self._check(node)
        reach, stack = set(), [node]
        while stack:
            k = stack.pop()
            if k in reach:
                continue
            reach.add(k)
            stack.extend(self._op[k][1:])
        if any(self._freed[k] for k in reach):
            raise RuntimeError("the graph was already freed")
        adjoint = {k: 0.0 for k in reach}
        adjoint[node] = 1.0
        for k in sorted(reach, reverse=True):
            op = self._op[k]
            g = adjoint[k]
            if op[0] == "add":
                adjoint[op[1]] += g
                adjoint[op[2]] += g
            elif op[0] == "mul":
                adjoint[op[1]] += g * self._value[op[2]]
                adjoint[op[2]] += g * self._value[op[1]]
            else:
                self._grad[k] += g
        if not retain_graph:
            for k in reach:
                if self._op[k][0] != "leaf":
                    self._freed[k] = True''',
    explanation=r'''`backward` does one reverse pass over the nodes it reaches, with the adjoints in a temporary dictionary, and only then touches the leaves' stored gradients: `self._grad[k] += g`. That `+=` is why two calls give twice the gradient and why a training loop needs `zero_grad()`. Node ids grow in creation order and every node uses only older ones, so walking the reachable ids from the largest to the smallest is a reverse topological order and needs no sort of the graph.

The freeing rule is the second lesson. The check for freed nodes runs on everything reachable **before** any gradient changes, so a refused call leaves nothing half done. Only the nodes that were walked are marked, so a sibling branch can still be differentiated, and leaves are never freed, so new expressions built on them work. This mirrors PyTorch, where the saved tensors are released by `backward()` and a second call raises an error unless `retain_graph=True`.''',
    hints=[
        r'''Collect the ids reachable from `node` first (a stack; ids can repeat when a node is used twice, so keep a set). Check them all for "freed" before changing anything.''',
        r'''Because ids grow with creation, `sorted(reach, reverse=True)` is a valid backward order. Keep adjoints in a temporary dict, and add them into the leaves' stored gradients at the end of each leaf's turn.''',
        r'''Free only the non-leaf nodes you reached, and only when `retain_graph` is false. Validate every id with a helper that rejects `bool` (`True` is an `int`).''',
    ],
),
P(
    slug='nn00-05-topological-order', title='A Topological Order That Names Its Cycle', topic='ml-from-scratch', difficulty='intermediate', module=LECTURE,
    description='Order the nodes of a graph so that every node comes after its parents, deterministically, without recursion, and reject a cycle or an unknown parent.',
    related=[
        {'slug': 'nn00-05-reverse-pass', 'why': 'The reverse of this order is the order of the backward walk.'},
        {'slug': 'scalar-reverse-autograd', 'why': 'Builds the same order with a depth-first search.'},
    ],
    statement=r'''A computation graph is stored as a dict `parents` that maps each node name (a `str`) to the list or tuple of names of the nodes it was computed from. The same parent may be listed more than once (`b = a + a` lists `a` twice).

Write `topological_order(parents)` that returns a list of every node in an order where each node comes **after all its parents**, chosen like this: repeatedly output, among the nodes that are not output yet and whose parents are all output, the one that appears **first in the dict**. (The result is therefore unique.)

- An empty dict returns `[]`.
- It must work for a chain of 5,000 nodes, so it cannot recurse once per node.
- Raise `ValueError` if the graph has a cycle (a node that is its own parent counts), if a node lists a parent that is not a key, or if `parents` is not a dict, a key is not a `str`, or a value is not a list or tuple of `str`.

**Example**

```python
topological_order({'L': ['p', 'q'], 'p': ['x'], 'q': ['x', 'x'], 'x': []})   # ['x', 'p', 'q', 'L']
```''',
    starter=r'''import heapq


def topological_order(parents):
    """Return the nodes so that every node comes after its parents."""
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False


def valid(graph, order):
    position = {name: i for i, name in enumerate(order)}
    return len(order) == len(graph) == len(position) and all(position[p] < position[n] for n, ps in graph.items() for p in ps)


assert topological_order({}) == []
assert topological_order({'a': []}) == ['a']
assert topological_order({'L': ['p', 'q'], 'p': ['x'], 'q': ['x', 'x'], 'x': []}) == ['x', 'p', 'q', 'L']
assert topological_order({'x': [], 'y': [], 'z': []}) == ['x', 'y', 'z']
assert topological_order({'z': [], 'y': [], 'x': []}) == ['z', 'y', 'x']
assert topological_order({'c': ['a', 'b'], 'b': [], 'a': []}) == ['b', 'a', 'c']
assert topological_order({'c': ['b'], 'b': ['a'], 'a': []}) == ['a', 'b', 'c']
assert topological_order({'b': ['a'], 'a': [], 'c': []}) == ['a', 'b', 'c']
assert topological_order({'a': [], 'b': ['a'], 'c': []}) == ['a', 'b', 'c']
assert topological_order({'a': [], 'c': [], 'b': ['a']}) == ['a', 'c', 'b']
assert topological_order({'d': ['b', 'c'], 'b': ['a'], 'c': ['a'], 'a': []}) == ['a', 'b', 'c', 'd']
assert topological_order({'b': ['a'], 'c': ['a'], 'd': ['b', 'c'], 'a': []}) == ['a', 'b', 'c', 'd']
assert topological_order({'out': ('u', 'v'), 'u': (), 'v': ('u',)}) == ['u', 'v', 'out']
assert topological_order({'k': ['a', 'a', 'a'], 'a': []}) == ['a', 'k']
f = {'v9': ['v6', 'v8'], 'v8': ['v7'], 'v7': ['v1', 'v2'], 'v6': ['v4', 'v5'], 'v5': ['v3'], 'v4': ['v1', 'v2'], 'v3': [], 'v2': [], 'v1': []}
order = topological_order(f)
assert valid(f, order) and order == ['v3', 'v5', 'v2', 'v1', 'v7', 'v8', 'v4', 'v6', 'v9']
chain = {'n%d' % i: (['n%d' % (i - 1)] if i else []) for i in range(5000)}
assert topological_order(chain) == ['n%d' % i for i in range(5000)]
backwards = {'n%d' % i: (['n%d' % (i + 1)] if i < 4999 else []) for i in range(5000)}
assert topological_order(backwards) == ['n%d' % i for i in range(4999, -1, -1)]
wide = {'root': ['leaf%d' % i for i in range(3000)]}
wide.update({'leaf%d' % i: [] for i in range(3000)})
order = topological_order(wide)
assert order[-1] == 'root' and order[:3] == ['leaf0', 'leaf1', 'leaf2'] and len(order) == 3001
graph = {'m': ['a', 'b'], 'n': ['m'], 'a': [], 'b': ['a'], 'o': ['n', 'b']}
before = {k: list(v) for k, v in graph.items()}
order = topological_order(graph)
assert valid(graph, order) and order == ['a', 'b', 'm', 'n', 'o'] and graph == before and list(graph) == ['m', 'n', 'a', 'b', 'o']
assert type(topological_order(graph)) is list
for cyc in ({'a': ['a']}, {'a': ['b'], 'b': ['a']}, {'a': ['b'], 'b': ['c'], 'c': ['a']}, {'x': [], 'a': ['b'], 'b': ['a'], 'y': ['x']}, {'r': ['a'], 'a': ['b'], 'b': ['c'], 'c': ['b']}, {'a': ['a', 'a']}):
    assert raises(ValueError, topological_order, cyc), cyc
assert raises(ValueError, topological_order, {'a': ['ghost']}) and raises(ValueError, topological_order, {'a': [], 'b': ['a', 'ghost']})
loop = {'n%d' % i: ['n%d' % (i - 1)] for i in range(1, 5000)}
loop['n0'] = ['n4999']
assert raises(ValueError, topological_order, loop)
for bad in (None, [], (), "a", 5, [('a', [])]):
    assert raises(ValueError, topological_order, bad), bad
for bad in ({1: []}, {'a': None}, {'a': 'b', 'b': []}, {'a': [1]}, {'a': [None]}, {'a': {'b'}, 'b': []}, {'a': [['b']], 'b': []}, {None: []}):
    assert raises(ValueError, topological_order, bad), bad
assert topological_order({'a': ('b',), 'b': []}) == ['b', 'a']''',
    solution=r'''import heapq


def topological_order(parents):
    if not isinstance(parents, dict):
        raise ValueError("parents must be a dict")
    position = {}
    for i, (name, plist) in enumerate(parents.items()):
        if not isinstance(name, str) or not isinstance(plist, (list, tuple)) or not all(isinstance(p, str) for p in plist):
            raise ValueError("names are strings and parents are lists of names")
        position[name] = i
    waiting = {}
    children = {name: [] for name in parents}
    for name, plist in parents.items():
        unique = set(plist)
        for p in unique:
            if p not in position:
                raise ValueError("unknown parent")
            children[p].append(name)
        waiting[name] = len(unique)
    ready = [position[name] for name in parents if waiting[name] == 0]
    heapq.heapify(ready)
    names = list(parents)
    order = []
    while ready:
        name = names[heapq.heappop(ready)]
        order.append(name)
        for child in children[name]:
            waiting[child] -= 1
            if waiting[child] == 0:
                heapq.heappush(ready, position[child])
    if len(order) != len(parents):
        raise ValueError("the graph has a cycle")
    return order''',
    explanation=r'''This is Kahn's algorithm with a priority queue. Each node counts its **distinct** parents that are not output yet (a parent listed twice must be counted once, or `b = a + a` would never become ready). Nodes with count zero sit in a heap keyed by their position in the dict, so the earliest-listed ready node always goes next; that rule makes the answer unique and testable. When a node is output, each child's count drops by one, and a child that reaches zero joins the heap.

If the loop ends with fewer nodes than the graph has, the rest are on a cycle or hang from one, so the graph has a cycle. There is no recursion, so a chain of 5,000 nodes is no problem in Pyodide, whose stack is small. In a network the backward pass walks this order in reverse, which is why a cycle can never be differentiated: no node could be visited after all the nodes that use it.''',
    hints=[
        r'''Count, for each node, how many distinct parents are not output yet. A node whose count is 0 is ready. Use a `set` of the parents so a parent listed twice counts once.''',
        r'''Keep the ready nodes in a `heapq` of their positions in the dict, so the earliest-listed one is always popped first. When you output a node, decrement its children.''',
        r'''If you output fewer nodes than the graph has, some are on a cycle: raise `ValueError`. Validate the types before using the data, and check every parent is a key.''',
    ],
),
]
