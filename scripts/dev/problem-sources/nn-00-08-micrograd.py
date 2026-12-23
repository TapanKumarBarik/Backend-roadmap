# Neural networks 00.08 (Micrograd): a scalar autograd Value, the backward order of a graph without recursion, and a finite-difference gradient checker.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/nn-00-08-micrograd.py
LECTURE = 'neural-networks/00-perceptrons-mlps-and-backpropagation/08-micrograd-building-autograd-from-scratch/README.md'

PROBLEMS = [
P(
    slug='nn00-08-autograd-value', title='Autograd Value with Power, Tanh and Subtraction', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Build the scalar autograd node of the lesson: sums, differences, products, powers and tanh, with a backward() that adds each use of a node into its gradient.',
    related=[
        {'slug': 'scalar-reverse-autograd', 'why': 'The smaller version: sums, products and relu only.'},
        {'slug': 'mlp-forward-pass', 'why': 'The forward pass of the networks this engine trains.'},
    ],
    statement=r'''Write the class `Value`, a number that remembers how it was made, so that `backward()` can compute the gradient of one result with respect to every number that went into it.

- `Value(data)` stores `data` as a `float` in `.data` and starts with `.grad = 0.0`. Anything that is not an `int` or a `float` (a `bool` or a string, say) raises `TypeError`.
- Operators `+`, `-`, `*` and unary `-` work between two `Value`s and between a `Value` and an `int` or `float`, on either side (`2 * v`, `5 - v`). Anything else (a string, `None`) raises `TypeError`.
- `v ** p` takes a plain `int` or `float` power `p`; a `Value` or any other power raises `TypeError`. A negative base with a power that is not a whole number raises `ValueError`. `v ** 0` is the constant 1.0 and its gradient is 0 for every `v`, including 0.
- `v.tanh()` is `math.tanh`; its local derivative is `1 - tanh(x) ** 2`.
- `v.backward()` sets `v.grad = 1.0` and then sends gradients back through the graph: each operation **adds** (`+=`) its local derivative times the gradient of its output into the gradient of each of its inputs. If the same `Value` is an input twice (`a * a`), it gets two shares. `backward()` never resets any other gradient, so a second call adds to what is already there.
- Visit every node **after all the nodes that use it** (reverse topological order), and do not use recursion: the graph may be a chain of thousands of operations.

**Examples**

```python
a = Value(3.0)
b = Value(4.0)
loss = a * b + a * a
loss.backward()
(loss.data, a.grad, b.grad)      # (21.0, 10.0, 3.0)
```''',
    starter=r'''import math


class Value:
    def __init__(self, data):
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
    return abs(a - b) < 1e-9

def run(build, *numbers):
    # build the result from fresh Values, call backward(), and return (result.data, [gradient of each input], result)
    inputs = [Value(n) for n in numbers]
    out = build(*inputs)
    out.backward()
    return out.data, [v.grad for v in inputs], out

assert run(lambda a, b: a * b + a * a, 3.0, 4.0)[:2] == (21.0, [10.0, 3.0]) and run(lambda a, b: a * b + a * a, 3.0, 4.0)[2].grad == 1.0
assert Value(3).data == 3.0 and type(Value(3).data) is float and Value(3).grad == 0.0
assert run(lambda x: x + x, 2.0)[:2] == (4.0, [2.0])
assert run(lambda x: x * x * x, 5.0)[:2] == (125.0, [75.0])
data, grads, _ = run(lambda x1, w1, x2, w2, b: (x1 * w1 + x2 * w2 + b).tanh(), 2.0, -3.0, 0.0, 1.0, 6.8813735870195432)
assert close(data, 0.7071067811865476) and all(close(g, e) for g, e in zip(grads, [-1.5, 1.0, 0.5, 0.0, 0.5]))
assert run(lambda p, q: p - q, 7.0, 2.0)[:2] == (5.0, [1.0, -1.0])
assert run(lambda p: 10 - p, 3.0)[:2] == (7.0, [-1.0])
assert run(lambda p: 2 * p + 1, 3.0)[:2] == (7.0, [2.0])
assert run(lambda p: 1 + p, 3.0)[:2] == (4.0, [1.0])
assert run(lambda p: p * 4 - 2 * p, 3.0)[:2] == (6.0, [2.0])
assert run(lambda p: -p, 3.0)[:2] == (-3.0, [-1.0])
assert run(lambda x: x ** 3, 2.0)[:2] == (8.0, [12.0])
assert run(lambda x: x ** -1, 2.0)[:2] == (0.5, [-0.25])
assert run(lambda x: x ** 0.5, 4.0)[0] == 2.0 and close(run(lambda x: x ** 0.5, 4.0)[1][0], 0.25)
assert run(lambda x: x ** 0, 0.0)[:2] == (1.0, [0.0])
assert run(lambda x: x ** 2, -2.0)[:2] == (4.0, [-4.0])
assert run(lambda x: (x ** 2) * 3, 2.0)[:2] == (12.0, [12.0])
assert run(lambda x: x ** 2 + x ** 3, 2.0)[:2] == (12.0, [16.0])
assert (Value(0.0) ** 0.5).data == 0.0 and (Value(0.0) ** 2).data == 0.0 and (Value(-8.0) ** 3).data == -512.0
data, grads, _ = run(lambda x: x.tanh(), 0.5)
assert close(data, math.tanh(0.5)) and close(grads[0], 1 - math.tanh(0.5) ** 2)
assert close(run(lambda x: x.tanh() * 2, 0.5)[1][0], 2 * (1 - math.tanh(0.5) ** 2)) and close(run(lambda x: x.tanh() + x.tanh(), 0.5)[1][0], 2 * (1 - math.tanh(0.5) ** 2))
assert run(lambda x: x.tanh(), 1000.0)[:2] == (1.0, [0.0])
w, v = Value(3.0), Value(2.0)
h = w * v
e1 = h + h * h
e1.backward()
assert (e1.data, w.grad, v.grad, h.grad) == (42.0, 26.0, 39.0, 13.0)
assert run(lambda w, v: (lambda h: h * h + h)(w * v), 3.0, 2.0)[:2] == (42.0, [26.0, 39.0])
a, b = Value(3.0), Value(4.0)
loss = a * b + a * a
loss.backward()
loss.backward()
assert (a.grad, b.grad) == (30.0, 9.0)
chain = Value(0.0)
one = Value(1.0)
for _ in range(3000):
    chain = chain + one
chain.backward()
assert chain.data == 3000.0 and one.grad == 3000.0
deep = Value(1.0)
base = deep
for _ in range(2000):
    base = base * 1.0
base.backward()
assert deep.grad == 1.0
assert raises(TypeError, Value, "3") and raises(TypeError, Value, None) and raises(TypeError, Value, True) and raises(TypeError, Value, [1])
assert raises(TypeError, lambda: Value(1.0) + "x") and raises(TypeError, lambda: "x" + Value(1.0)) and raises(TypeError, lambda: Value(1.0) * None)
assert raises(TypeError, lambda: Value(1.0) - "x") and raises(TypeError, lambda: Value(2.0) ** Value(2.0)) and raises(TypeError, lambda: Value(2.0) ** "2")
assert raises(ValueError, lambda: Value(-8.0) ** 0.5) and raises(ZeroDivisionError, lambda: Value(0.0) ** -1)''',
    solution=r'''import math


def _number(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool)


class Value:
    def __init__(self, data):
        if not _number(data):
            raise TypeError("data must be an int or a float")
        self.data = float(data)
        self.grad = 0.0
        self._parents = ()
        self._backward = lambda: None

    @staticmethod
    def _wrap(other):
        if isinstance(other, Value):
            return other
        if _number(other):
            return Value(other)
        return None

    def _make(self, data, parents, backward):
        out = Value(data)
        out._parents = parents
        out._backward = backward(out)
        return out

    def __add__(self, other):
        other = self._wrap(other)
        if other is None:
            return NotImplemented

        def backward(out):
            def run():
                self.grad += out.grad
                other.grad += out.grad
            return run

        return self._make(self.data + other.data, (self, other), backward)

    __radd__ = __add__

    def __mul__(self, other):
        other = self._wrap(other)
        if other is None:
            return NotImplemented

        def backward(out):
            def run():
                self.grad += other.data * out.grad
                other.grad += self.data * out.grad
            return run

        return self._make(self.data * other.data, (self, other), backward)

    __rmul__ = __mul__

    def __neg__(self):
        return self * -1.0

    def __sub__(self, other):
        other = self._wrap(other)
        if other is None:
            return NotImplemented
        return self + (-other)

    def __rsub__(self, other):
        other = self._wrap(other)
        if other is None:
            return NotImplemented
        return other + (-self)

    def __pow__(self, power):
        if not _number(power):
            raise TypeError("the power must be an int or a float")
        if self.data < 0 and power != int(power):
            raise ValueError("a negative base needs a whole-number power")
        value = self.data ** power

        def backward(out):
            def run():
                if power != 0:
                    self.grad += power * self.data ** (power - 1) * out.grad
            return run

        return self._make(value, (self,), backward)

    def tanh(self):
        t = math.tanh(self.data)

        def backward(out):
            def run():
                self.grad += (1 - t * t) * out.grad
            return run

        return self._make(t, (self,), backward)

    def backward(self):
        order, seen, stack = [], {id(self)}, [(self, iter(self._parents))]
        while stack:
            node, parents = stack[-1]
            for parent in parents:
                if id(parent) not in seen:
                    seen.add(id(parent))
                    stack.append((parent, iter(parent._parents)))
                    break
            else:
                order.append(node)
                stack.pop()
        self.grad = 1.0
        for node in reversed(order):
            node._backward()
''',
    explanation=r'''Each operation builds the output `Value` and a small function that knows its own local derivative: a sum passes the gradient on unchanged, a product hands each operand the gradient times the other operand, `x ** p` multiplies by `p * x ** (p - 1)`, and `tanh` by `1 - tanh(x) ** 2`, reusing the forward result. The function always adds (`+=`), because a node used twice must receive both shares (`a * a` gives `2a`).

`backward()` needs an order in which every node comes after all the nodes that use it. A post-order depth-first walk (a node is appended once all its parents are) read backwards is exactly that. The walk uses an explicit stack, so a chain of 3,000 additions does not hit Python's recursion limit. Subtraction and negation are built from the sum and the product, and a number on either side is wrapped in a `Value` first (returning `NotImplemented` for anything else makes Python raise `TypeError`).''',
    hints=[
        r'''Give every operation a local `_backward` function that does `self.grad += local_derivative * out.grad` for each input. For `a * a` both inputs are the same node, so it runs twice.''',
        r'''Order the nodes with a depth-first walk that appends a node only after its parents, then call the `_backward` functions in the reverse of that list. Use a stack of (node, iterator over its parents) instead of recursion.''',
        r'''`x ** 0` is the constant 1: do not evaluate `0 * x ** -1`, which divides by zero at `x = 0`. Check the negative base with a fractional power before computing it, because Python would return a complex number.''',
    ],
),
P(
    slug='nn00-08-backward-order', title='Backward Order of a Computation Graph', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Given a computation graph as a dictionary, return the order in which a backward sweep must visit the nodes, without recursion, and reject cycles and unknown names.',
    related=[
        {'slug': 'scalar-reverse-autograd', 'why': 'Uses the same ordering inside an autograd engine.'},
        {'slug': 'nn00-08-autograd-value', 'why': 'The engine whose backward() needs this order.'},
    ],
    statement=r'''A computation graph is a dictionary that maps each node's name to the list of names of the nodes it was computed from (its inputs). An input node maps to an empty list. The same name may appear twice in a list (`a * a`).

Write `backward_order(graph, root)`, which returns the list of names in the order a backward sweep must visit them: **every node comes before all of its inputs**, and only nodes reachable from `root` appear, each exactly once.

To make the answer unique, build it this way: walk depth first from `root`, visiting each node's inputs **in the order they are listed**, and append a node to a list when all of its inputs have been appended (a post-order walk). The answer is that list **reversed**.

- Do not use recursion: a graph may be a chain of 5,000 nodes.
- If `root` is not a key of `graph`, or some node lists an input that is not a key of `graph`, raise `ValueError`.
- If the graph has a cycle reachable from `root`, raise `ValueError`.
- A node that is not reachable from `root` is not in the result. The input dictionary must not be changed.

**Examples**

```python
graph = {"e": ["h", "g"], "g": ["h", "h"], "h": ["w", "v"], "w": [], "v": []}
backward_order(graph, "e")     # ['e', 'g', 'h', 'v', 'w']
```''',
    starter=r'''def backward_order(graph, root):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

import random

graph = {"e": ["h", "g"], "g": ["h", "h"], "h": ["w", "v"], "w": [], "v": []}
assert backward_order(graph, "e") == ["e", "g", "h", "v", "w"]
graph2 = {"e": ["g", "h"], "g": ["h", "h"], "h": ["w", "v"], "w": [], "v": []}
assert backward_order(graph2, "e") == ["e", "g", "h", "v", "w"]
assert backward_order({"x": []}, "x") == ["x"]
assert backward_order({"a": ["a0", "b"], "a0": [], "b": []}, "a") == ["a", "b", "a0"]
assert backward_order({"s": ["a", "a"], "a": []}, "s") == ["s", "a"]
assert backward_order({"L": ["c", "d"], "c": ["a", "b"], "d": ["a", "a"], "a": [], "b": []}, "L") == ["L", "d", "c", "b", "a"]
assert backward_order({"o": ["n"], "n": ["s", "b"], "s": ["p", "q"], "p": ["x1", "w1"], "q": ["x2", "w2"], "x1": [], "w1": [], "x2": [], "w2": [], "b": []}, "o") == ["o", "n", "b", "s", "q", "w2", "x2", "p", "w1", "x1"]
assert backward_order({"a": [], "b": ["a"], "unused": ["a"], "c": ["b"]}, "c") == ["c", "b", "a"]
assert backward_order({"a": [], "b": ["a"], "unused": ["a"], "c": ["b"]}, "b") == ["b", "a"]
frozen = {"e": ["h", "g"], "g": ["h", "h"], "h": ["w", "v"], "w": [], "v": []}
backward_order(frozen, "e")
assert frozen == {"e": ["h", "g"], "g": ["h", "h"], "h": ["w", "v"], "w": [], "v": []}
big = {"n0": []}
for i in range(1, 5001):
    big[f"n{i}"] = [f"n{i - 1}"]
order = backward_order(big, "n5000")
assert len(order) == 5001 and order[0] == "n5000" and order[-1] == "n0" and order[2500] == "n2500"
wide = {"top": [f"leaf{i}" for i in range(300)]}
for i in range(300):
    wide[f"leaf{i}"] = []
assert backward_order(wide, "top") == ["top"] + [f"leaf{i}" for i in range(299, -1, -1)]
rng = random.Random(7)
for trial in range(40):
    size = rng.randint(2, 25)
    dag = {}
    for i in range(size):
        dag[i] = [rng.randrange(i) for _ in range(rng.randint(0, min(i, 3)))] if i else []
    result = backward_order(dag, size - 1)
    position = {node: k for k, node in enumerate(result)}
    assert len(position) == len(result)
    for node in result:
        for inp in dag[node]:
            assert position[node] < position[inp], (node, inp)
    reachable, todo = set(), [size - 1]
    while todo:
        node = todo.pop()
        if node not in reachable:
            reachable.add(node)
            todo.extend(dag[node])
    assert set(result) == reachable
assert raises(ValueError, backward_order, {"a": ["a"]}, "a")
assert raises(ValueError, backward_order, {"a": ["b"], "b": ["c"], "c": ["a"]}, "a")
assert raises(ValueError, backward_order, {"r": ["a"], "a": ["b"], "b": ["a"]}, "r")
assert raises(ValueError, backward_order, {"a": []}, "z")
assert raises(ValueError, backward_order, {"a": ["ghost"]}, "a")
assert backward_order({"a": ["ghost"], "b": []}, "b") == ["b"]
assert backward_order({"d": ["l", "r"], "l": ["x"], "r": ["x"], "x": []}, "d") == ["d", "r", "l", "x"]''',
    solution=r'''def backward_order(graph, root):
    if root not in graph:
        raise ValueError(f"unknown root: {root!r}")
    order = []
    state = {root: 1}                              # 1 = on the current path, 2 = finished
    stack = [(root, iter(graph[root]))]
    while stack:
        node, inputs = stack[-1]
        for name in inputs:
            if name not in graph:
                raise ValueError(f"unknown input: {name!r}")
            if state.get(name) == 1:
                raise ValueError("the graph has a cycle")
            if name not in state:
                state[name] = 1
                stack.append((name, iter(graph[name])))
                break
        else:
            state[node] = 2
            order.append(node)
            stack.pop()
    order.reverse()
    return order
''',
    explanation=r'''A post-order walk lists a node only after all of its inputs, so the reverse lists every node before its inputs: the order a backward sweep needs. The walk is written with an explicit stack of `(node, iterator over its inputs)` pairs. Taking the next unfinished input pushes it and breaks out of the loop; when the iterator is exhausted the node is done, goes to the output list and is popped.

A node is marked 1 while it is on the current path and 2 when it is finished. Meeting a node marked 1 again means the path came back to itself: a cycle. Meeting a node marked 2 is just a shared node (the same name listed twice, or reached by two paths), and it is skipped, which is what makes each node appear once. Names are checked when they are first looked at, so an unknown input that is not reachable from the root is ignored.''',
    hints=[
        r'''Keep a stack of `(node, iterator over its inputs)`. Look at the top; if the iterator gives an input you have not started, push it and look again; if it is exhausted, append the node to the output and pop.''',
        r'''Reverse the output at the end. Use a small state per node (on the path, finished) to tell a shared node, which is fine, from a cycle, which must raise.''',
    ],
),
P(
    slug='nn00-08-gradient-check', title='Finite-Difference Gradient Checker', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a central-difference numerical gradient and a checker that compares it with a hand-written gradient by relative error, so a wrong backward pass is caught.',
    related=[
        {'slug': 'linear-regression-gradient-descent', 'why': 'A gradient you could check with this function.'},
        {'slug': 'nn00-08-autograd-value', 'why': 'The engine whose gradients this checks.'},
    ],
    statement=r'''Gradient checking tests a hand-written gradient against the slope measured by nudging each input.

Write two functions. `f` takes a **list** of floats and returns a float.

- `numerical_gradient(f, xs, eps=1e-6)`: a list with, for every position `i`, the central difference `(f(xs with xs[i] + eps) - f(xs with xs[i] - eps)) / (2 * eps)`. It must not change `xs`.
- `check_gradient(f, grad, xs, eps=1e-6, tol=1e-5)`: `grad` takes a list and returns the analytic gradient as a list. Return the tuple `(ok, error)` where `error` is the relative error `norm(a - n) / (norm(a) + norm(n))` between the analytic gradient `a` and the numerical one `n` (`norm` is the Euclidean length; if the denominator is 0 the error is `0.0`) and `ok` is `error <= tol`.

Raise `ValueError` if `eps <= 0`, if `tol <= 0`, or if `grad` returns a list whose length is not `len(xs)`. An empty `xs` returns `(True, 0.0)`.

**Examples**

```python
f = lambda v: v[0] ** 2 + 3 * v[0] * v[1]
numerical_gradient(f, [1.0, 2.0])                               # about [8.0, 3.0]
check_gradient(f, lambda v: [2 * v[0] + 3 * v[1], 3 * v[0]], [1.0, 2.0])   # (True, tiny)
```''',
    starter=r'''import math


def numerical_gradient(f, xs, eps=1e-6):
    ...


def check_gradient(f, grad, xs, eps=1e-6, tol=1e-5):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def close(a, b, tol=1e-6):
    return abs(a - b) <= tol

f = lambda v: v[0] ** 2 + 3 * v[0] * v[1]
g = numerical_gradient(f, [1.0, 2.0])
assert len(g) == 2 and close(g[0], 8.0) and close(g[1], 3.0)
xs = [1.0, 2.0]
numerical_gradient(f, xs)
assert xs == [1.0, 2.0]
assert numerical_gradient(lambda v: 5.0, [1.0, 2.0, 3.0]) == [0.0, 0.0, 0.0]
assert numerical_gradient(lambda v: 0.0, []) == []
cube = numerical_gradient(lambda v: v[0] ** 3, [2.0], eps=1e-3)
assert close(cube[0], 12.0 + 1e-6, 1e-6) and not close(cube[0], 12.0, 1e-9)
seen = []
def spy(v):
    seen.append(list(v))
    return sum(v)
numerical_gradient(spy, [1.0, 2.0], eps=0.5)
assert seen == [[1.5, 2.0], [0.5, 2.0], [1.0, 2.5], [1.0, 1.5]]
ok, err = check_gradient(f, lambda v: [2 * v[0] + 3 * v[1], 3 * v[0]], [1.0, 2.0])
assert ok is True and 0 <= err < 1e-8
ok, err = check_gradient(f, lambda v: [2 * v[0], 3 * v[0]], [1.0, 2.0])
assert ok is False and err > 0.1
ok, err = check_gradient(f, lambda v: [-(2 * v[0] + 3 * v[1]), -3 * v[0]], [1.0, 2.0])
assert ok is False and close(err, 1.0, 1e-6)
ok, err = check_gradient(f, lambda v: [2 * (2 * v[0] + 3 * v[1]), 2 * 3 * v[0]], [1.0, 2.0])
assert ok is False and close(err, 1 / 3, 1e-6)
ok, err = check_gradient(lambda v: math.exp(v[0]) * v[1], lambda v: [math.exp(v[0]) * v[1], math.exp(v[0])], [0.3, -1.2])
assert ok is True and err < 1e-8
ok, err = check_gradient(f, lambda v: [8.0 + 1e-3, 3.0], [1.0, 2.0])
assert ok is False and 1e-5 < err < 1e-4
ok, err = check_gradient(f, lambda v: [8.0 + 1e-3, 3.0], [1.0, 2.0], tol=1e-3)
assert ok is True and 1e-5 < err < 1e-4
ok, err = check_gradient(lambda v: 3 * v[0] + 4 * v[1], lambda v: [4.0, 5.0], [1.0, 2.0])
assert ok is False and close(err, 0.124019, 1e-5)
ok, err = check_gradient(f, lambda v: [8.0 + 1e-3, 3.0], [1.0, 2.0])
assert check_gradient(f, lambda v: [8.0 + 1e-3, 3.0], [1.0, 2.0], tol=err)[0] is True
ok, err = check_gradient(lambda v: 7.0, lambda v: [0.0, 0.0], [1.0, 2.0])
assert ok is True and err == 0.0
assert check_gradient(lambda v: 0.0, lambda v: [], []) == (True, 0.0)
ok, err = check_gradient(lambda v: v[0] ** 3, lambda v: [3 * v[0] ** 2], [2.0], eps=1e-3, tol=1e-9)
assert ok is False and 0 < err < 1e-6
ok, err = check_gradient(lambda v: v[0] ** 3, lambda v: [3 * v[0] ** 2], [2.0], eps=1e-3, tol=1e-6)
assert ok is True
assert raises(ValueError, check_gradient, f, lambda v: [1.0], [1.0, 2.0])
assert raises(ValueError, check_gradient, f, lambda v: [1.0, 2.0, 3.0], [1.0, 2.0])
assert raises(ValueError, check_gradient, f, lambda v: [8.0, 3.0], [1.0, 2.0], 0.0)
assert raises(ValueError, check_gradient, f, lambda v: [8.0, 3.0], [1.0, 2.0], -1e-6)
assert raises(ValueError, check_gradient, f, lambda v: [8.0, 3.0], [1.0, 2.0], 1e-6, 0.0)
assert raises(ValueError, check_gradient, f, lambda v: [8.0, 3.0], [1.0, 2.0], 1e-6, -1.0)''',
    solution=r'''import math


def numerical_gradient(f, xs, eps=1e-6):
    grads = []
    for i in range(len(xs)):
        up = list(xs)
        down = list(xs)
        up[i] += eps
        down[i] -= eps
        grads.append((f(up) - f(down)) / (2 * eps))
    return grads


def check_gradient(f, grad, xs, eps=1e-6, tol=1e-5):
    if eps <= 0 or tol <= 0:
        raise ValueError("eps and tol must be positive")
    analytic = list(grad(list(xs)))
    if len(analytic) != len(xs):
        raise ValueError("the gradient must have one entry per input")
    numeric = numerical_gradient(f, xs, eps)
    diff = math.sqrt(sum((a - n) ** 2 for a, n in zip(analytic, numeric)))
    scale = math.sqrt(sum(a * a for a in analytic)) + math.sqrt(sum(n * n for n in numeric))
    error = diff / scale if scale > 0 else 0.0
    return error <= tol, error
''',
    explanation=r'''The central difference nudges one input at a time up and down by `eps` on a copy of the list (so the caller's list is never changed) and divides the change in `f` by `2 * eps`. Its error shrinks with `eps` squared, which is why it is exact for a quadratic and why the cubic in the tests shows a visible bias at `eps = 1e-3` (the error is $\varepsilon^2 f^{(3)}/6$, here $10^{-6}$).

The checker turns the two gradients into one number: the Euclidean length of their difference over the sum of their lengths. That relative error is 0 for identical gradients, 1 when one is the negative of the other, and 1/3 when one is twice the other. The test is `error <= tol`, and a zero denominator (both gradients zero) counts as a perfect match. The inputs are validated first, so a wrong-length gradient or a non-positive `eps` raises before any work is done.''',
    hints=[
        r'''Copy `xs` twice for each position (`list(xs)`), add `eps` to one copy and subtract it from the other, and call `f` on both.''',
        r'''The relative error is `sqrt(sum of squared differences) / (norm of analytic + norm of numeric)`. When that denominator is 0, return 0.0 as the error.''',
        r'''Validate `eps`, `tol` and the length of the analytic gradient before comparing. Return the tuple `(error <= tol, error)`.''',
    ],
),
]
