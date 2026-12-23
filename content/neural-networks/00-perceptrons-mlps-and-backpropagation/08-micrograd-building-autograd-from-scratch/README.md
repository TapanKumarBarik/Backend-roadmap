# Module 08: Micrograd: Building Autograd from Scratch

> **Prerequisites:** [Module 06: Backpropagation Step by Step](../06-backpropagation-step-by-step-derivation/README.md) and [Module 07: Universal Approximation and Deep versus Wide Nets](../07-universal-approximation-and-deep-vs-wide-nets/README.md).  
> **Estimated Time:** 75 minutes with the lab and the programs  
> **Target Audience:** Engineers who call `.backward()` every day and want to know what it does: backend developers, ML engineers and anyone about to debug a gradient

> [!TIP]
> **The Golden Rule of Autograd:** A gradient is **added**, never assigned (`+=`), because a number that is used twice receives a share from each use. The shares are sent in **reverse topological order**, so a node passes its gradient on only after every node that uses it has sent its share. And a gradient you did not check is a guess: compare it with finite differences before you train on it.

---

## Why This Matters

Every deep learning framework rests on one idea: record the calculation as a graph while it runs, then walk the graph backwards to get the gradient of the result with respect to every input. How small can that idea be? Andrej Karpathy's [micrograd](https://github.com/karpathy/micrograd) answers it. Its README describes "a tiny Autograd engine" that "implements backpropagation (reverse-mode autodiff) over a dynamically built DAG", in "about 100 and 50 lines of code" for the engine and the small network library on top (the two files had 94 and 60 lines when counted for this lesson). The README gives an expression built from sums, products, powers, a division and two ReLUs, and states what it prints: 24.7041, 138.8338 and 645.5773. The program in section 1.5 rebuilds the engine from the ideas and prints exactly those numbers, and section 3 gives the same expression to PyTorch, which agrees.

The PyTorch documentation also says what happens when you change a number the graph still needs: "Every tensor keeps a version counter, that is incremented every time it is marked dirty in any operation," and `backward()` raises an error if a saved value's counter has moved. Section 3 reproduces that error, then shows the one way around it that raises nothing and returns a wrong gradient. You cannot reason about a failure like that from outside; once you have built the engine, you can.

What you will be able to do after this module:

- Compute a gradient by hand on a small graph, node by node, and say where each number comes from.
- Build a scalar autograd engine of about 70 lines, with the local derivatives of `+`, `*`, `**`, `tanh`, `exp` and `relu`, and train a small network with it.
- Explain why gradients accumulate, why the sweep must run in reverse topological order, and why a training loop must zero the gradients.
- Check any gradient against finite differences, and say what the check can and cannot tell you.

---

## 1. Build It Up: From One Expression to a Training Loop

### 1.1 By Hand: Five Nodes

Take $L = a \cdot b + a \cdot a$ at $a = 3$, $b = 4$. Write each intermediate result as a node: $c = a \cdot b$, $d = a \cdot a$, $L = c + d$.

**Forward**, inputs first: $c = 12$, $d = 9$, $L = 21$.

**Backward**, outputs first. The result $L$ has a gradient of 1 with respect to itself. Every other node gets the gradient of what it feeds, times the *local derivative* of the operation that used it:

| Step | Node that sends | Local derivatives | What it adds |
| :--- | :--- | :--- | :--- |
| 0 | $L$ | seed | $L$.grad $= 1$ |
| 1 | $L = c + d$ | $1$ and $1$ | $c$.grad $+= 1$, $d$.grad $+= 1$ |
| 2 | $d = a \cdot a$ | $a$ and $a$ (each operand is the other one) | $a$.grad $+= 3 \times 1$, and again $+= 3 \times 1$ |
| 3 | $c = a \cdot b$ | $b = 4$ and $a = 3$ | $a$.grad $+= 4 \times 1$, $b$.grad $+= 3 \times 1$ |

The number $a$ is used three times (twice in $d$, once in $c$), so it receives three shares, $3 + 3 + 4 = 10$, and $b$ is used once and gets 3. Check with ordinary calculus: $L = ab + a^2$, so $\partial L / \partial a = b + 2a = 4 + 6 = 10$ and $\partial L / \partial b = a = 3$. The picture shows the same thing, with the amber labels as the shares:

![The graph of L = a*b + a*a at a = 3, b = 4. The inputs a and b feed the products c = 12 and d = 9, which feed L = 21. Going backward, L has gradient 1, c adds 4 to a and 3 to b, and d adds 3 twice to a, so a ends with gradient 10 and b with 3.](images/tape-forward-and-backward.svg)

*One expression, forward and then backward. The word "tape" in the lab below is this record: the order in which the values were made, replayed in reverse.*

The word to keep is **add**: assigned instead, $a$'s gradient would be whichever share arrived last.

### 1.2 The Slow Way: Nudge and Re-run

A gradient is a slope, and a slope can be measured: change one input by a tiny amount, run the whole calculation again, and divide the change in the result by the change in the input. Using a nudge up and a nudge down ($\varepsilon = 10^{-6}$) is the *central difference*, $\bigl(f(x + \varepsilon) - f(x - \varepsilon)\bigr) / 2\varepsilon$. The program does it for the expression of section 1.1 and counts how often it has to evaluate the function. It uses only the standard library, so it runs in the page.

```python
"""The slow way to a gradient: nudge one input at a time and run the whole computation again.

Standard library only, so it runs in the page.
"""

calls = 0  # how many times the function has been evaluated


def counted(fn):
    """Wrap fn so that every call is counted."""
    def wrapper(*args):
        global calls
        calls += 1
        return fn(*args)
    return wrapper


def numeric_gradient(fn, point, eps=1e-6):
    """Central difference: (f(x + eps) - f(x - eps)) / (2 eps), one input after another."""
    grads = []
    for i in range(len(point)):
        up = list(point)
        down = list(point)
        up[i] += eps
        down[i] -= eps
        grads.append((fn(*up) - fn(*down)) / (2 * eps))
    return grads


# 1. The expression of section 1.1 at a = 3, b = 4. By hand the gradient is (10, 3).
f = counted(lambda a, b: a * b + a * a)
g = numeric_gradient(f, [3.0, 4.0])
print(f"gradient of a*b + a*a at (3, 4): ({g[0]:.6f}, {g[1]:.6f}) after {calls} evaluations of f")

# 2. The price grows with the number of inputs: 2 evaluations per input, whatever f does.
print()
print("inputs   evaluations of f")
for n in (2, 37, 1000):
    calls = 0
    total = counted(lambda *xs: sum(x * x for x in xs))
    numeric_gradient(total, [0.5] * n)
    print(f"{n:6d} {calls:12d}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
gradient of a*b + a*a at (3, 4): (10.000000, 3.000000) after 4 evaluations of f

inputs   evaluations of f
     2            4
    37           74
  1000         2000
```

What to notice:

- **It works.** The slow way gives 10 and 3, the numbers of section 1.1, to six decimals.
- **It costs two full evaluations per input.** Two inputs: 4 evaluations. Thirty-seven inputs: 74. A thousand: 2,000. Whatever the function does, every input needs its own pair of runs.

That price is what makes the slow way useless for training. A network has one weight per connection, and each evaluation is a whole forward pass. The chart counts node evaluations on the networks of this module, and the table under it is the output of the figure script, `scripts/figures/nn/n00_08_autograd.py`, which runs the lesson's own engine:

![Log-log chart of node evaluations needed for one full gradient. Finite differences need two forward passes per parameter, so the cost grows with the parameter count: 8,140 evaluations for a 37-parameter network and 8,422,980 for a 1,185-parameter one. Autograd, one forward and one backward sweep, needs 220 and 7,108.](images/cost-of-a-gradient.svg)

*The gap between the two lines is the number of parameters: 1,185 times more work at 1,185 parameters.*

```text
network            parameters  Values in graph  finite differences  autograd (forward + backward)
2-4-4-1                   37              110                8140                            220
2-8-8-1                  105              314               65940                            628
2-16-16-1                337             1010              680740                           2020
2-32-32-1               1185             3554             8422980                           7108
```

The "Values in graph" column counts the nodes one forward pass makes for a single input. Finite differences repeat that pass $2P$ times; autograd does it once and then visits every node once on the way back. Reverse-mode autodiff gets all $P$ slopes for the price of about two passes, and the rest of this module builds that.

### 1.3 One Change: Let Every Number Remember How It Was Made

The slow way treats the calculation as a black box. Open the box: wrap every number in a `Value` that remembers its number (`data`), which `Value`s it was computed from (its parents), and a function that passes a gradient back to them. The product `a * b` can write that function itself, because it knows both operands: the local derivative with respect to $a$ is $b$ and with respect to $b$ is $a$.

The program below is the whole first engine, with `+` and `*` only. Read `__mul__` first: `self.grad += other.data * out.grad` is the chain rule in one line. Then `backward`, which orders the nodes and runs these functions from the output towards the inputs. The second half breaks the engine twice on purpose, because both mistakes are easy to make and neither raises an error.

```python
"""A first autograd engine: numbers that remember how to push a gradient back to their inputs.

Standard library only, so it runs in the page.
"""


class Value:
    """One number in a computation, with its gradient and a closure that applies the chain rule for the operation that made it."""

    def __init__(self, data, parents=(), op=""):
        self.data = float(data)
        self.grad = 0.0              # d(final result) / d(this value), filled in by backward()
        self._parents = parents      # the Values this one was computed from
        self._op = op
        self._backward = lambda: None

    def __add__(self, other):
        out = Value(self.data + other.data, (self, other), "+")

        def _backward():
            self.grad += out.grad    # d(a + b)/da = 1
            other.grad += out.grad   # d(a + b)/db = 1

        out._backward = _backward
        return out

    def __mul__(self, other):
        out = Value(self.data * other.data, (self, other), "*")

        def _backward():
            self.grad += other.data * out.grad   # d(a * b)/da = b
            other.grad += self.data * out.grad   # d(a * b)/db = a

        out._backward = _backward
        return out

    def __repr__(self):
        return f"Value({self.data:g}, grad={self.grad:g})"


def topological_order(root):
    """Every Value reachable from root, each one listed after all the Values it was computed from."""
    order, seen = [], set()

    def visit(node):
        if id(node) not in seen:
            seen.add(id(node))
            for parent in node._parents:
                visit(parent)
            order.append(node)

    visit(root)
    return order


def backward(root):
    root.grad = 1.0                                   # d(root)/d(root) = 1
    for node in reversed(topological_order(root)):    # a Value is visited after everything that uses it
        node._backward()


# 1. The expression of section 1.1: L = a*b + a*a at a = 3, b = 4.
a, b = Value(3), Value(4)
c = a * b
d = a * a
loss = c + d
backward(loss)
print(f"L = {loss.data:g}")
print(f"dL/da = {a.grad:g}, dL/db = {b.grad:g}   (by hand: 10 and 3)")
print("backward visits:", " ".join(f"{n._op or 'leaf'}:{n.data:g}" for n in reversed(topological_order(loss))))

# 2. Bug one: write the gradient with = instead of +=. A Value used twice loses one of its two contributions.
class OverwritingValue(Value):
    def __add__(self, other):
        out = OverwritingValue(self.data + other.data, (self, other), "+")

        def _backward():
            self.grad = out.grad     # WRONG: the second use of a Value replaces the first
            other.grad = out.grad

        out._backward = _backward
        return out


x = OverwritingValue(2)
y = x + x
backward(y)
print()
print(f"y = x + x with '=': dy/dx = {x.grad:g}   (the right answer is 2)")
x = Value(2)
y = x + x
backward(y)
print(f"y = x + x with '+=': dy/dx = {x.grad:g}")

# 3. Bug two: visit the Values in an order that is not reverse-topological.
# The same expression twice: e = g + h and e2 = h + g, with h used by g = h*h and by e itself. Listing each node BEFORE its inputs (a pre-order walk) works for
# one of them and fails for the other, because the walk follows the order the inputs were written in.
def preorder(root):
    order, seen = [], set()

    def visit(node):
        if id(node) not in seen:
            seen.add(id(node))
            order.append(node)
            for parent in node._parents:
                visit(parent)

    visit(root)
    return order


def backward_in(order, root):
    for node in order:
        node.grad = 0.0
    root.grad = 1.0
    for node in order:
        node._backward()


print()
print("e = (w v)^2 + w v at w = 3, v = 2: de/dw = 2 w v^2 + v = 26, de/dv = 2 w^2 v + w = 39")
for name, build in (("g + h", lambda g, h: g + h), ("h + g", lambda g, h: h + g)):
    w, v = Value(3), Value(2)
    h = w * v
    g = h * h
    e = build(g, h)
    backward_in(preorder(e), e)
    print(f"  e = {name}, pre-order: dw = {w.grad:g}, dv = {v.grad:g}")
    backward_in(list(reversed(topological_order(e))), e)
    print(f"  e = {name}, reverse-topological: dw = {w.grad:g}, dv = {v.grad:g}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
L = 21
dL/da = 10, dL/db = 3   (by hand: 10 and 3)
backward visits: +:21 *:9 *:12 leaf:4 leaf:3

y = x + x with '=': dy/dx = 1   (the right answer is 2)
y = x + x with '+=': dy/dx = 2

e = (w v)^2 + w v at w = 3, v = 2: de/dw = 2 w v^2 + v = 26, de/dv = 2 w^2 v + w = 39
  e = g + h, pre-order: dw = 26, dv = 39
  e = g + h, reverse-topological: dw = 26, dv = 39
  e = h + g, pre-order: dw = 2, dv = 3
  e = h + g, reverse-topological: dw = 26, dv = 39
```

What to notice:

- **The engine gets section 1.1 right.** $L = 21$, $dL/da = 10$, $dL/db = 3$, and `backward` visits the sum first, then the two products, then the inputs.
- **Assigning with `=` loses a share.** For `y = x + x` the answer is 1; with `+=` it is 2. A number used twice sends two gradients to the same place; the second must not erase the first.
- **The visiting order is part of the algorithm.** `h` is used by `g = h*h` and by `e`. A pre-order walk, which lists a node before its inputs, happens to work for `e = g + h` and fails for `e = h + g`, the same function with the terms swapped: 2 and 3 instead of 26 and 39, silently. The right order has every node **after all the nodes that use it**, so its gradient is complete when it passes it on: a **reverse topological order**. Build it with a depth-first walk that appends a node only after all its parents (a post-order walk), then read the list backwards.

![A graph where h = w*v is used twice, by g = h*h and by e = h + g. Visiting the nodes in reverse topological order gives the right gradients, dw 26 and dv 39. A pre-order walk visits h before g has sent its share to h, and gives dw 2 and dv 3.](images/order-of-the-sweep.svg)

*The same graph, two orders. In the red box `h` has already passed its gradient on when `g` finally adds its share to it.*

### 1.4 Try It: The Tape of Any Formula

The lab builds the graph of a formula you type, in exactly the way the engine does: one node for every number, one shared node for a variable that appears twice. Press **Next step** to run the forward pass one node at a time, then the sweep one use at a time, and watch the amber-highlighted edge: each backward step adds *local derivative times the gradient of the node* to the gradient of an input. At the end, the gap to finite differences is the check of section 1.2.

<!-- play: autograd-tape-lab -->

Things to try: load **a*b + a*a** and watch `a` collect 3, 3 and 4. Load **a shared result**: the node `h` has gradient 13, 1 from the sum plus 6 and 6 from `h*h`. Rewrite its formula as `h = w*v; h*h + h` and nothing changes, because the sweep does not depend on how you wrote the sum. Type `x*x*x*x` and then `x^4`: the first makes 4 nodes, the second 2, and the gradient at $x = 2$ is 32 for both.

### 1.5 More Operations and the Finished Engine

Each new operation needs one idea and no other change: its local derivative, computed from its own inputs and output (section 2.2 lists them). The finished program adds powers, negation, subtraction, division, `relu`, `tanh` and `exp`, lets plain numbers stand in as operands, and builds a small network on top (`Neuron`, `MLP`). Then it:

1. runs the README expression, which must print the three numbers the repository states;
2. checks the gradients of another expression (with a `tanh`, an `exp` and a `relu`) against finite differences;
3. doubles a number 30 times, which makes $2^{30}$ paths, and sweeps it;
4. shows what a second `backward()` does, and trains the 37-parameter network of the figure above with the loop every framework uses: forward, zero the gradients, backward, update the numbers.

```python
"""The finished scalar autograd engine and a small network on top of it, in the spirit of Karpathy's micrograd.

Standard library only, so it runs in the page.
"""
import math
import random


class Value:
    def __init__(self, data, parents=(), op=""):
        self.data = float(data)
        self.grad = 0.0
        self._parents = parents
        self._op = op
        self._backward = lambda: None

    def __add__(self, other):
        other = other if isinstance(other, Value) else Value(other)
        out = Value(self.data + other.data, (self, other), "+")

        def _backward():
            self.grad += out.grad
            other.grad += out.grad

        out._backward = _backward
        return out

    def __mul__(self, other):
        other = other if isinstance(other, Value) else Value(other)
        out = Value(self.data * other.data, (self, other), "*")

        def _backward():
            self.grad += other.data * out.grad
            other.grad += self.data * out.grad

        out._backward = _backward
        return out

    def __pow__(self, power):                       # power is a plain number, not a Value
        out = Value(self.data ** power, (self,), f"**{power}")

        def _backward():
            self.grad += power * self.data ** (power - 1) * out.grad

        out._backward = _backward
        return out

    def relu(self):
        out = Value(max(0.0, self.data), (self,), "relu")

        def _backward():
            self.grad += (out.data > 0) * out.grad

        out._backward = _backward
        return out

    def tanh(self):
        t = math.tanh(self.data)
        out = Value(t, (self,), "tanh")

        def _backward():
            self.grad += (1 - t * t) * out.grad     # the derivative reuses the forward result

        out._backward = _backward
        return out

    def exp(self):
        out = Value(math.exp(self.data), (self,), "exp")

        def _backward():
            self.grad += out.data * out.grad

        out._backward = _backward
        return out

    def backward(self):
        order, seen = [], set()

        def visit(node):
            if id(node) not in seen:
                seen.add(id(node))
                for parent in node._parents:
                    visit(parent)
                order.append(node)

        visit(self)
        self.grad = 1.0
        for node in reversed(order):
            node._backward()
        return len(order)                           # how many Values the sweep visited

    def __neg__(self): return self * -1
    def __sub__(self, other): return self + (-other)
    def __rsub__(self, other): return (-self) + other
    def __radd__(self, other): return self + other
    def __rmul__(self, other): return self * other
    def __truediv__(self, other): return self * other ** -1
    def __rtruediv__(self, other): return self ** -1 * other


# 1. An example from the micrograd README (github.com/karpathy/micrograd): it prints 24.7041, 138.8338 and 645.5773 there.
a, b = Value(-4.0), Value(2.0)
c = a + b
d = a * b + b ** 3
c += c + 1
c += 1 + c + (-a)
d += d * 2 + (b + a).relu()
d += 3 * d + (b - a).relu()
e = c - d
f = e ** 2
g = f / 2.0
g += 10.0 / f
visited = g.backward()
print(f"README example: g = {g.data:.4f}, dg/da = {a.grad:.4f}, dg/db = {b.grad:.4f}   ({visited} Values visited)")

# 2. Check against finite differences: f(x, y) = (x*y + tanh(x^2)) / (exp(y) + relu(x)) at (1.5, 0.8).
def formula(x, y):
    return (x * y + (x ** 2).tanh()) / (y.exp() + x.relu())


def formula_plain(x, y):
    return (x * y + math.tanh(x ** 2)) / (math.exp(y) + max(0.0, x))


x, y = Value(1.5), Value(0.8)
formula(x, y).backward()
eps = 1e-6
num_x = (formula_plain(1.5 + eps, 0.8) - formula_plain(1.5 - eps, 0.8)) / (2 * eps)
num_y = (formula_plain(1.5, 0.8 + eps) - formula_plain(1.5, 0.8 - eps)) / (2 * eps)
print(f"d/dx: autograd {x.grad:.8f}, finite difference {num_x:.8f}")
print(f"d/dy: autograd {y.grad:.8f}, finite difference {num_y:.8f}")
print(f"largest difference {max(abs(x.grad - num_x), abs(y.grad - num_y)):.1e}")
print(f"autograd to 14 decimals: d/dx {x.grad:.14f}, d/dy {y.grad:.14f}")

# 3. Many paths, one sweep: doubling a number 30 times with y = y + y gives 2**30 paths from x to y, and the sweep visits 31 Values.
x = Value(1.0)
y = x
for _ in range(30):
    y = y + y
visited = y.backward()
print(f"y doubled 30 times: dy/dx = {x.grad:.0f}, 2**30 = {2 ** 30}, found by visiting {visited} Values")

# 4. Gradients add up: a second backward() without zeroing the first one doubles them.
w = Value(3.0)
loss = w * w
loss.backward()
first = w.grad
loss.backward()
print(f"dL/dw = {first:g} after one backward, {w.grad:g} after two: zero the gradients before each step")
a, b = Value(3.0), Value(4.0)
loss = a * b + a * a                                # the graph of section 1.1
loss.backward()
first = a.grad
loss.backward()
print(f"section 1.1 graph: dL/da = {first:g} after one backward, {a.grad:g} after two (the nodes in between keep their gradients too)")


# 5. A small network and a training loop.
class Neuron:
    def __init__(self, n_in, rng):
        self.w = [Value(rng.uniform(-1, 1)) for _ in range(n_in)]
        self.b = Value(0.0)

    def __call__(self, x):
        return sum((wi * xi for wi, xi in zip(self.w, x)), self.b).tanh()

    def parameters(self):
        return self.w + [self.b]


class MLP:
    def __init__(self, sizes, rng):
        self.layers = [[Neuron(sizes[i], rng) for _ in range(sizes[i + 1])] for i in range(len(sizes) - 1)]

    def __call__(self, x):
        for layer in self.layers:
            x = [neuron(x) for neuron in layer]
        return x[0]

    def parameters(self):
        return [p for layer in self.layers for neuron in layer for p in neuron.parameters()]


xs = [[2.0, 3.0], [-1.0, -1.5], [-2.0, 2.5], [1.5, -2.0]]
ys = [1.0, -1.0, -1.0, 1.0]
net = MLP([2, 4, 4, 1], random.Random(42))
params = net.parameters()
print()
print(f"network 2-4-4-1 with {len(params)} parameters")
print("step      loss   predictions")
for step in range(61):
    preds = [net(x) for x in xs]
    loss = sum((p - t) ** 2 for p, t in zip(preds, ys))
    for p in params:
        p.grad = 0.0                                # zero the gradients, then
    loss.backward()                                 # fill them in
    for p in params:
        p.data -= 0.08 * p.grad                     # one step of gradient descent on the numbers themselves
    if step in (0, 1, 5, 10, 20, 40, 60):
        print(f"{step:4d} {loss.data:9.5f}   " + " ".join(f"{p.data:+.3f}" for p in preds))
print("targets:                 " + " ".join(f"{t:+.3f}" for t in ys))
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
README example: g = 24.7041, dg/da = 138.8338, dg/db = 645.5773   (39 Values visited)
d/dx: autograd 0.09281193, finite difference 0.09281193
d/dy: autograd 0.05338930, finite difference 0.05338930
largest difference 3.3e-11
autograd to 14 decimals: d/dx 0.09281193310634, d/dy 0.05338930397457
y doubled 30 times: dy/dx = 1073741824, 2**30 = 1073741824, found by visiting 31 Values
dL/dw = 6 after one backward, 12 after two: zero the gradients before each step
section 1.1 graph: dL/da = 10 after one backward, 30 after two (the nodes in between keep their gradients too)

network 2-4-4-1 with 37 parameters
step      loss   predictions
   0   2.87130   -0.085 +0.020 -0.407 +0.452
   1   0.19323   +0.802 -0.814 -0.828 +0.700
   5   0.03579   +0.896 -0.880 -0.937 +0.918
  10   0.01931   +0.928 -0.913 -0.950 +0.935
  20   0.01013   +0.951 -0.938 -0.961 +0.951
  40   0.00524   +0.966 -0.956 -0.971 +0.964
  60   0.00355   +0.972 -0.965 -0.975 +0.970
targets:                 +1.000 -1.000 -1.000 +1.000
```

![Two panels. Top: the loss of the network on four points, on a log scale, falls from 2.87 to 0.0036 in 60 steps. Bottom: the four predictions move from near 0 towards their targets of plus and minus 1, drawn as dashed lines.](images/training-loss-and-predictions.svg)

*The run above, plotted: the loss and the four predictions at every step.*

What to notice:

- **The three numbers of the README appear.** 24.7041, 138.8338 and 645.5773, from a graph of 39 nodes.
- **The check agrees to $10^{-10}$.** The largest difference between autograd and finite differences is $3.3 \times 10^{-11}$. Most of that is the error of the *finite differences* (truncation and rounding in the central difference): Workflow 1 gives PyTorch the same expression, and PyTorch's `float64` gradient is the same 14 decimals as the engine's, `0.09281193310634` and `0.05338930397457`. So the check tells you that the two agree to about ten digits, not how exact either one is.
- **One sweep beats many paths.** There are $2^{30} = 1{,}073{,}741{,}824$ paths from `x` to `y`, and the sweep finds their total, 1,073,741,824, after visiting 31 nodes. Reverse mode does not list paths; it shares work, like dynamic programming over the graph.
- **A second `backward()` adds to what is already there.** On `w * w` the gradient went from 6 to 12; on the graph of section 1.1, from 10 to 30, because the nodes in between keep their old gradients as well. Accumulating is what lets a number be used twice, and it is why the loop sets every gradient to zero first.
- **The network learns.** The loss goes from 2.87130 to 0.00355 in 60 steps and the four predictions end within 0.04 of $\pm 1$. The data are four made-up points: this shows that the gradients are right and says nothing about generalisation.

---

## 2. The Mathematics: Local Derivatives and the Order of the Sweep

### 2.1 The Rule the Engine Applies

Let the calculation produce nodes $v_1, v_2, \dots, v_M$, each computed from earlier ones, with $v_M = L$ the scalar loss. Write $\bar v_i = \partial L / \partial v_i$ for the gradient of node $i$ (its "adjoint"). The multivariate chain rule says that a node's gradient is the sum over the nodes $u$ that use it:

$$\bar v_i = \sum_{u \,\text{uses}\, v_i} \bar u \cdot \frac{\partial u}{\partial v_i}$$

Every term is a product of a number that is already known (the gradient of the user) and a **local derivative** that only needs the operation and its inputs. The sum is the `+=`. If $u$ uses $v_i$ twice (as in $a \cdot a$) it counts twice, once per use.

The recursion needs one thing to work: when we compute $\bar v_i$, all the $\bar u$ must be final. Order the nodes so that every node comes after its inputs (a topological order, which the creation order already is). In the **reverse** of that order every node comes after all of its users, and the induction is immediate: $\bar v_M = 1$; if every node after $v_i$ in the reverse order is final, then all users of $v_i$ are final (they come later in the reverse order), they have each added their share, and so $\bar v_i$ is final by the time we reach it. The pre-order walk of section 1.3 breaks exactly that step.

### 2.2 The Local Derivatives

| Operation | Forward | Local derivatives (what the backward closure uses) |
| :--- | :--- | :--- |
| Addition | $z = x + y$ | $\partial z/\partial x = 1$, $\partial z/\partial y = 1$: the gradient is copied to both |
| Product | $z = x y$ | $\partial z/\partial x = y$, $\partial z/\partial y = x$: each side gets the gradient times the *other* side |
| Power (constant $k$) | $z = x^k$ | $\partial z/\partial x = k x^{k-1}$ |
| Negation, subtraction | $-x = x \cdot (-1)$, $x - y = x + (-y)$ | built from the product and the sum |
| Division | $x / y = x \cdot y^{-1}$ | $\partial z/\partial x = 1/y$, $\partial z/\partial y = -x/y^2$, by the power and product rules |
| ReLU | $z = \max(0, x)$ | $1$ if $x > 0$, else $0$ (the engine uses 0 at exactly $x = 0$) |
| Tanh | $z = \tanh x$ | $1 - z^2$, from the *output* |
| Exponential | $z = e^x$ | $z$, the output itself |

The derivative of $\tanh$ comes from the quotient rule on $\tanh x = (e^x - e^{-x})/(e^x + e^{-x})$:

$$\frac{d}{dx}\tanh x = \frac{(e^x + e^{-x})^2 - (e^x - e^{-x})^2}{(e^x + e^{-x})^2} = 1 - \tanh^2 x$$

so the closure reuses the number the forward pass made (`t` in the code). The ReLU is a *gate*: where the input was not positive the local derivative is 0 and nothing passes through to the nodes behind it.

### 2.3 Reverse Mode and Forward Mode

There are two ways to apply the chain rule to a graph. **Forward mode** carries a derivative along with every value, and answers "how does everything change if I nudge *this one input*?": one pass per input. **Reverse mode**, which this engine implements, answers "how does *this one output* change with every input?" in one pass. For a function with $n$ inputs and $m$ outputs the full Jacobian costs $n$ forward-mode passes or $m$ reverse-mode passes. A training loss has $m = 1$ and $n$ equal to the number of parameters, so reverse mode wins by a factor of $n$: the chart of section 1.2 is that factor, measured.

The price is memory. The backward sweep needs the forward values (the `tanh` output, the operands of a product), so everything computed in the forward pass stays alive until the sweep has used it. The graph of the 37-parameter network for one input has 110 nodes; for a large network the stored activations are most of the memory of training. That is also why changing a stored number in place is dangerous, which is the next section's subject.

---

## 3. A Real Case Study: Does Our Engine Agree with PyTorch?

An engine of 70 lines is a toy only if it gives different numbers from the real one. Workflow 1 gives PyTorch the same two problems: the README expression, and the 37-parameter network with the *same* initial weights (drawn from the same seeded generator in the same order), the same four points, the same learning rate and the same loss. Workflow 2 then breaks PyTorch's graph in the ways of section 1.3, and shows what the framework catches.

### Workflow 1: The Same Numbers in PyTorch (Python 3.13, PyTorch 2.16)

```python
import random

import torch

torch.set_default_dtype(torch.float64)

# 1. The micrograd README example, written with tensors.
a = torch.tensor(-4.0, requires_grad=True)
b = torch.tensor(2.0, requires_grad=True)
c = a + b
d = a * b + b ** 3
c = c + (c + 1)
c = c + (1 + c + (-a))
d = d + (d * 2 + (b + a).relu())
d = d + (3 * d + (b - a).relu())
e = c - d
f = e ** 2
g = f / 2.0
g = g + 10.0 / f
g.backward()
print(f"README example in PyTorch: g = {g.item():.4f}, dg/da = {a.grad.item():.4f}, dg/db = {b.grad.item():.4f}")

# 1b. The expression of the finite-difference check, at (1.5, 0.8), printed to 14 decimals.
x = torch.tensor(1.5, requires_grad=True)
y = torch.tensor(0.8, requires_grad=True)
((x * y + (x ** 2).tanh()) / (y.exp() + x.relu())).backward()
print(f"check expression in PyTorch: d/dx {x.grad.item():.14f}, d/dy {y.grad.item():.14f}")

# 2. The 37-parameter network of section 1.5: the same random numbers, the same data, the same learning rate.
rng = random.Random(42)
sizes = [2, 4, 4, 1]
layers = []
for i in range(len(sizes) - 1):
    W = torch.tensor([[rng.uniform(-1, 1) for _ in range(sizes[i])] for _ in range(sizes[i + 1])], requires_grad=True)  # one row per neuron, drawn neuron by neuron
    bias = torch.zeros(sizes[i + 1], requires_grad=True)
    layers.append((W, bias))
params = [p for pair in layers for p in pair]
print(f"parameters: {sum(p.numel() for p in params)}")

X = torch.tensor([[2.0, 3.0], [-1.0, -1.5], [-2.0, 2.5], [1.5, -2.0]])
Y = torch.tensor([1.0, -1.0, -1.0, 1.0])


def forward(x):
    for W, bias in layers:
        x = torch.tanh(x @ W.T + bias)
    return x[:, 0]


opt = torch.optim.SGD(params, lr=0.08)
print("step      loss")
for step in range(61):
    loss = ((forward(X) - Y) ** 2).sum()
    opt.zero_grad()
    loss.backward()
    opt.step()
    if step in (0, 1, 5, 10, 20, 40, 60):
        print(f"{step:4d} {loss.item():9.5f}")
```

**Observed Output:**

```text
README example in PyTorch: g = 24.7041, dg/da = 138.8338, dg/db = 645.5773
check expression in PyTorch: d/dx 0.09281193310634, d/dy 0.05338930397457
parameters: 37
step      loss
   0   2.87130
   1   0.19323
   5   0.03579
  10   0.01931
  20   0.01013
  40   0.00524
  60   0.00355
```

What to notice:

- **The README expression: 24.7041, 138.8338, 645.5773.** The same three numbers as the engine of section 1.5 and as the README of the repository.
- **The loss curve is identical to five decimals at every printed step:** 2.87130, 0.19323, 0.03579, 0.01931, 0.01013, 0.00524, 0.00355. Same graph, same arithmetic, in `float64`. The only difference between the programs is who wrote the backward functions.

### Workflow 2: Changing a Number the Graph Still Needs

The sweep of section 1.3 reads the values saved in the forward pass. What if a saved value is changed after it was saved? Here $y = e^x$ is computed and `exp` saves its output, because its local derivative *is* its output. The loss is $\sum y^2$, whose correct gradient is $2e^{2x}$.

```python
import torch

torch.set_default_dtype(torch.float64)
x0 = [0.5, 1.0, 1.5]


def fresh():
    return torch.tensor(x0, requires_grad=True)


# 1. The reference: y = exp(x), then loss = sum(y * y). Its gradient is 2 * exp(2x).
x = fresh()
y = x.exp()
(y * y).sum().backward()
print("correct gradient       ", [round(v, 4) for v in x.grad.tolist()])
print("2 * exp(2x)            ", [round(2 * torch.exp(torch.tensor(2 * v)).item(), 4) for v in x0])

# 2. Change y in place after exp() has saved it: add 1 to every entry. The version counter notices.
x = fresh()
y = x.exp()
print("version of y before    ", y._version)
y += 1
print("version of y after += 1", y._version)
try:
    (y * y).sum().backward()
except RuntimeError as error:
    print("RuntimeError:", str(error).split(" Hint")[0])

# 3. Change the same numbers through .data: the counter is not told, nothing is raised, and the gradient is wrong.
x = fresh()
y = x.exp()
y.data += 1
print("version after .data += 1", y._version)
(y * y).sum().backward()
print("gradient, silently wrong", [round(v, 4) for v in x.grad.tolist()])

# 4. The fix: make a new tensor instead of changing the saved one.
x = fresh()
y = x.exp()
z = y + 1
(z * z).sum().backward()
print("out of place, correct   ", [round(v, 4) for v in x.grad.tolist()], "  expected 2 * (exp(x) + 1) * exp(x):", [round(2 * (torch.exp(torch.tensor(v)).item() + 1) * torch.exp(torch.tensor(v)).item(), 4) for v in x0])
```

**Observed Output:**

```text
correct gradient        [5.4366, 14.7781, 40.1711]
2 * exp(2x)             [5.4366, 14.7781, 40.1711]
version of y before     0
version of y after += 1 1
RuntimeError: one of the variables needed for gradient computation has been modified by an inplace operation: [torch.DoubleTensor [3]], which is output 0 of Exp, is at version 1; expected version 0 instead.
version after .data += 1 0
gradient, silently wrong [14.0314, 27.6512, 60.0978]
out of place, correct    [8.734, 20.2147, 49.1345]   expected 2 * (exp(x) + 1) * exp(x): [8.734, 20.2147, 49.1345]
```

What to notice:

- **The version counter catches the in-place change.** `y += 1` raises the counter from 0 to 1, and `backward()` refuses to run: the message names the saved tensor and the two versions.
- **`.data` goes around the counter.** The same change made through `y.data` leaves the version at 0, raises nothing, and returns the gradient `[14.03, 27.65, 60.10]` instead of `[5.44, 14.78, 40.17]`: finite numbers, no error, wrong. This is the failure to fear in a real training run, and nothing in the output of the run would reveal it. A gradient check does.
- **The cure is to make a new tensor.** `z = y + 1` keeps `y` intact, and the gradient `[8.73, 20.21, 49.13]` equals the hand formula $2(e^x + 1)e^x$.

---

## 4. Hands-On Exercises and Independent Challenge

### Practical Exercises

1. **By hand.** For $f = (x + y) \cdot x$ at $x = 2$, $y = 3$, write the nodes, their values and the gradients after each backward step. Which node receives two shares?
2. **Add a node.** Write a `sigmoid` method for `Value` ($\sigma(x) = 1/(1 + e^{-x})$) and check its gradient at $x = 0.5$ against a finite difference.
3. **Forget to zero.** Delete the lines that zero the gradients in the training loop of section 1.5 and train 60 steps at learning rates 0.01, 0.08 and 0.3. Report the loss at steps 0, 10, 30 and 60, with and without zeroing.
4. **The cost.** From the table of section 1.2, how many node evaluations does a finite-difference gradient need for the 2-16-16-1 network, how many does autograd need, and how does the ratio compare with the number of parameters?
5. **Overwrite.** Change `+=` to `=` in `__mul__` of the first engine. What is the gradient of `a` in `d = a * a` at $a = 3$, and why?

<details><summary>Answers</summary>

1. $s = x + y = 5$ and $f = s \cdot x = 10$. The product adds $x \times 1 = 2$ to $s$.grad and $s \times 1 = 5$ to $x$.grad; then the sum passes $s$.grad $= 2$ to both operands: $x$.grad $+= 2$, $y$.grad $+= 2$. Final: $x$ 7, $y$ 2, $s$ 2, which is what the engine gives, and calculus agrees ($f = x^2 + xy$, so $2x + y = 7$ and $x = 2$). Node $x$ receives two shares, 5 and 2.
2. ```python
   def sigmoid(self):
       out = Value(1 / (1 + math.exp(-self.data)), (self,), "sigmoid")

       def _backward():
           self.grad += out.data * (1 - out.data) * out.grad

       out._backward = _backward
       return out
   ```
   The derivative is $\sigma' = \sigma(1 - \sigma)$, from the output. At $x = 0.5$ the value is 0.6225 and the gradient 0.23500371, the same as the finite difference to $1.1 \times 10^{-11}$.
3. From the run of the exercise (same network, data and seed as section 1.5):

   | Learning rate | Zeroed? | Loss at step 0 | 10 | 30 | 60 | Largest loss after step 5 |
   | :---: | :--- | ---: | ---: | ---: | ---: | ---: |
   | 0.01 | yes | 2.87130 | 0.30116 | 0.06726 | 0.02917 | 0.60632 |
   | 0.01 | no | 2.87130 | 0.00274 | 0.00558 | 0.00000 | 0.03736 |
   | 0.08 | yes | 2.87130 | 0.01931 | 0.00690 | 0.00355 | 0.03054 |
   | 0.08 | no | 2.87130 | 0.01862 | 0.00000 | 0.00000 | 3.42697 |
   | 0.3 | yes | 2.87130 | 0.00090 | 0.00054 | 0.00035 | 0.00105 |
   | 0.3 | no | 2.87130 | 4.00000 | 4.00000 | 4.00000 | 4.00000 |

   Zeroed, the loss falls steadily and a larger rate is faster. Not zeroed, the step is the running sum of every earlier gradient, a momentum that never forgets, which is a different algorithm: faster at 0.01 (0.00000 against 0.02917 at step 60), up to 3.43 after step 5 at 0.08, and stuck at 4.00000 at 0.3. It is not that "the gradients explode".
4. 337 parameters and 1,010 nodes: finite differences need $2 \times 337 \times 1010 = 680{,}740$ node evaluations, autograd $2 \times 1010 = 2{,}020$, a ratio of 337, the number of parameters.
5. **3, not 6.** Both operands of `a * a` are the same node, so the closure runs `self.grad = other.data * out.grad` and then `other.grad = self.data * out.grad`: the second assignment replaces the first and `a` keeps one share (3) instead of two. The run gives 3.0 with `=` and 6.0 with `+=`.

</details>

### Independent Challenge

The `backward` of section 1.5 builds its order with a recursive function. Build a chain `chain = chain + one` 3,000 times and call `backward()`: what happens? Rewrite the walk **iteratively** (an explicit stack) so that it returns the same order, and show that the chain now works and the gradient of `one` is 3,000.

<details><summary>Answer</summary>

Python's default limit is 1,000 nested calls, and the recursive walk goes one call deeper for every node of the chain, so on a chain of 3,000 additions it raises `RecursionError: maximum recursion depth exceeded` (the run of the exercise checks, limit 1,000). An iterative post-order walk keeps an explicit stack of `(node, iterator over its parents)` pairs, so the depth of the graph costs memory, not Python frames:

```python
"""The iterative walk: the same order of work as the recursive one, with an explicit stack.

Standard library only, so it runs in the page.
"""


class Value:
    def __init__(self, data, parents=()):
        self.data, self.grad, self._parents = float(data), 0.0, parents
        self._backward = lambda: None

    def __add__(self, other):
        out = Value(self.data + other.data, (self, other))

        def _backward():
            self.grad += out.grad
            other.grad += out.grad

        out._backward = _backward
        return out

    def backward(self):
        order, seen, stack = [], {id(self)}, [(self, iter(self._parents))]
        while stack:                                   # a post-order walk without recursion
            node, parents = stack[-1]
            for parent in parents:
                if id(parent) not in seen:
                    seen.add(id(parent))
                    stack.append((parent, iter(parent._parents)))
                    break
            else:                                      # every parent is done: this node is next in the order
                order.append(node)
                stack.pop()
        self.grad = 1.0
        for node in reversed(order):
            node._backward()
        return len(order)


chain, one = Value(0.0), Value(1.0)
for _ in range(3000):
    chain = chain + one
visited = chain.backward()
print(f"a chain of 3000 additions: {visited} Values visited, gradient of the number added each time: {one.grad:g}")

# the same walk on the shared graph of section 1.1: a*b + a*a would need * ; here a + a + a
a = Value(2.0)
total = a + a + a
total.backward()
print(f"a + a + a: gradient of a = {a.grad:g}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
a chain of 3000 additions: 3002 Values visited, gradient of the number added each time: 3000
a + a + a: gradient of a = 3
```

The chain has 3,002 nodes (3,000 sums, the starting zero and the number that is added), the sweep visits all of them, and the number added each time collects 3,000 shares of 1.

</details>

---

## 5. Common Mistakes and Troubleshooting

### Mistake 1: `=` Instead of `+=` in a Backward Function

A gradient assigned by each use keeps only the last share (Exercise 5: 3 instead of 6, `x + x` gives 1 instead of 2). It never raises an error and it only shows on a graph where a node is used twice, which is every residual connection. Test: `y = x + x` must give 2.

### Mistake 2: A Visiting Order That Is Not Reverse Topological

Section 1.3 showed it: the same function, written with its terms swapped, gave 2 and 3 instead of 26 and 39. Build the order with a post-order walk and reverse it, and test a graph with a shared node.

### Mistake 3: Not Zeroing the Gradients

The usual warning is "the gradients explode", and on this network that is not what happens (Exercise 3). Without zeroing, the update uses the *running sum of every earlier gradient*, which behaves like a momentum that never forgets. On the four-point network that helped at learning rate 0.01, made the loss rise to 3.43 at 0.08, and left it stuck at 4.0 at 0.3. Whichever it does, it is a different algorithm from the one you meant to run, and you will not see a message. Zero first, then backward.

### Mistake 4: Changing a Saved Value

PyTorch's version counter catches `y += 1` and refuses to run. It does not see a change made through `.data` (Workflow 2), and then the gradient is wrong with no message. Prefer out-of-place operations; check a gradient on a small input when you write a custom operation.

### Mistake 5: Updating Values Instead of Numbers

The training loop changes `p.data`. Writing `p = p - lr * p.grad` with `Value`s would add the update itself to the graph, keep every earlier step alive and grow without bound.

---

## Problems to Solve in the Code Editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Autograd Value with Power, Tanh and Subtraction](/practice/code/nn00-08-autograd-value/):** the engine of this module as a class: `+`, `-`, `*`, `**`, `tanh`, `backward`, with the gradients checked against hand results.
- **[Backward Order of a Computation Graph](/practice/code/nn00-08-backward-order/):** given a graph as a dictionary, produce a reverse topological order without recursion.
- **[Finite-Difference Gradient Checker](/practice/code/nn00-08-gradient-check/):** write the central-difference gradient and a checker that accepts a correct gradient and rejects a wrong one.

---

## Checkpoints and Quiz

<details><summary><strong>Checkpoint 1: A teammate's custom layer trains, but the loss falls more slowly than expected. How do you find out whether its backward function is right?</strong></summary>

Run a gradient check: compute the gradient with the backward function, compute the same gradient with central differences on a tiny input (a few numbers, `float64`), and compare with a relative error. A correct implementation agrees to many digits (the engine here agreed to $3 \times 10^{-11}$); a wrong one disagrees in the first or second digit. A model that trains slowly does not tell you the gradient is right: gradient descent with a wrong direction that is still downhill on average makes progress.

</details>

<details><summary><strong>Checkpoint 2: Your graph has a node used twice, and its gradient is exactly half what you expect. Name two causes.</strong></summary>

The backward function assigns (`=`) instead of adding (`+=`) so one of the two shares is lost, or the nodes were visited in an order in which the node passed its gradient on before the second user had sent its share. Test each with `y = x + x` and with a graph whose shared node is used by two paths of different lengths.

</details>

### Checkpoint Quiz

Take the full quiz set [The autograd engine: order and accumulation](/practice/quiz/nn00-08-autograd-engine/) (16 questions).

---

## Interview Practice

> [!interview]
> Why does a deep learning framework use reverse-mode differentiation, and what does it cost?

<details><summary>What a strong answer covers</summary>

- A training loss has one output and as many inputs as parameters. Reverse mode gets all the gradients in one backward sweep; forward mode needs a pass per parameter (1,185 times more node evaluations at 1,185 parameters, section 1.2).
- The price is memory: the forward values the local derivatives need stay alive until the sweep reaches them.
- It does not enumerate paths: $2^{30}$ paths, 31 nodes visited.

</details>

> [!interview]
> The loss looks fine, but the model does not generalise and you suspect the gradients. What do you check, in what order?

<details><summary>What a strong answer covers</summary>

- A gradient check on a tiny `float64` input against central differences.
- Whether the gradients are zeroed before each backward, and whether anything changes a tensor in place or through `.data`.
- Whether a node used twice (a residual connection, a shared weight) gets both shares.
- Only then the data, the learning rate and the architecture: a wrong gradient is cheap to rule out and expensive to miss.

</details>

> [!interview]
> What does `.backward()` actually do?

<details><summary>What a strong answer covers</summary>

- It starts at the scalar output with gradient 1 and walks the recorded graph in reverse topological order. At each node it multiplies the node's gradient by the local derivative of its operation and adds the product into the gradients of the inputs.
- The graph was built during the forward pass, and each node stored what its local derivative needs. Leaves accumulate in `.grad`, which is why the loop zeroes them.

</details>

### Senior Drills: Proof and Sizing

### Drill 1: Why a Reverse Topological Order Gives Complete Gradients

**Question:** Prove that when the sweep reaches node $v$ in reverse topological order, $\bar v$ is final.

<details>
<summary>View Detailed Solution</summary>

A topological order $v_1, \dots, v_M$ puts every node after its inputs, so every user of $v_i$ has an index $j > i$. Induct downwards from the seed $\bar v_M = 1$. Suppose every $v_j$ with $j > i$ is final when visited. All users of $v_i$ are among them, each has added its whole contribution $\bar v_j \, \partial v_j / \partial v_i$, and so when the sweep reaches $v_i$ its gradient is the full sum of section 2.1. The pre-order walk of section 1.3 visited $h$ while its user $g$ was still waiting, which is exactly the failure of the inductive step.

</details>

### Drill 2: Sizing Forward Mode Against Reverse Mode

**Question:** A model has $N = 7 \times 10^{10}$ parameters and one forward pass takes 20 ms. (These two figures are assumptions for the arithmetic, not measurements.) How long would a full gradient take by forward-mode differentiation with one pass per parameter, and what does that say?

<details>
<summary>View Detailed Solution</summary>

Forward mode needs $N$ passes: $7 \times 10^{10} \times 0.020\ \text{s} = 1.4 \times 10^{9}$ s, about $1.4 \times 10^9 / 31{,}557{,}600 \approx 44$ years for one gradient step. Reverse mode takes one forward and one backward sweep; for dense layers the backward sweep does two matrix products where the forward pass does one (module 09), so about three forward passes in all, a fraction of a second under the same assumption. The ratio is of the order of $N$, the chart of section 1.2 at another scale.

</details>

---

## Further Reading and Sources

- [Karpathy, micrograd (GitHub)](https://github.com/karpathy/micrograd): the engine, the network library and the README example whose numbers section 1.5 reproduces.
- [Karpathy, "The spelled-out intro to neural networks and backpropagation: building micrograd" (YouTube)](https://www.youtube.com/watch?v=VMj-3S1tku0): the lecture the repository goes with.
- [Rumelhart, Hinton and Williams, "Learning representations by back-propagating errors", *Nature* 323:533 to 536 (1986)](https://doi.org/10.1038/323533a0): the paper that brought backpropagation to neural networks (record confirmed through Crossref).
- [Baydin, Pearlmutter, Radul and Siskind, "Automatic differentiation in machine learning: a survey", *Journal of Machine Learning Research* 18(153) (2018)](https://jmlr.org/papers/v18/17-468.html): forward and reverse mode, and why reverse mode suits training.
- [PyTorch documentation: Autograd mechanics](https://docs.pytorch.org/docs/stable/notes/autograd.html): the section "In-place correctness checks" quoted in the introduction and reproduced in Workflow 2.

## Cheat Sheet

> [!cheatsheet] Autograd from scratch
> ### The moves
> - Wrap numbers in a node with `data`, `grad`, its parents and a `_backward` closure.
> - In every closure: `input.grad += local_derivative * out.grad`.
> - `backward()`: build a post-order list of the graph, set the output's `grad = 1`, then run the closures over the list reversed.
> - Training step: forward, zero every `p.grad`, `loss.backward()`, `p.data -= lr * p.grad`.
> - Check: central difference $(f(x+\varepsilon) - f(x-\varepsilon)) / 2\varepsilon$ at $\varepsilon = 10^{-6}$.
>
> ### Decide
> - Gradient with respect to many inputs, one output: reverse mode.
> - A node is used twice: accumulate with `+=`, never `=`.
> - A long chain graph: build the order with an explicit stack, not recursion.
> - A custom operation in a framework: gradient-check it on a small `float64` input.
>
> ### Numbers worth remembering
> - Section 1.1: $a = 3$, $b = 4$ gives $L = 21$, $dL/da = 10$, $dL/db = 3$.
> - micrograd README: 24.7041, 138.8338, 645.5773.
> - 37 parameters: finite differences 74 evaluations of the function for 37 inputs; at 1,185 parameters, 1,185 times more node evaluations than autograd.
> - $2^{30}$ paths, 31 nodes visited.
> - Autograd against finite differences: $3.3 \times 10^{-11}$ apart.
>
> ### Traps
> - `=` instead of `+=`: `x + x` gives 1.
> - A pre-order visit: `h + g` gives 2 and 3 instead of 26 and 39.
> - No zeroing: a different algorithm, not always a crash (loss rose to 3.43, or stuck at 4.0).
> - `y.data += 1` changes a saved value and PyTorch raises nothing.
>
> ### Before you ship
> - [ ] `y = x + x` has gradient 2 in your engine or layer.
> - [ ] A shared node in a graph gets both shares.
> - [ ] Gradients are zeroed before each backward.
> - [ ] A finite-difference check agrees to about $10^{-6}$ or better on a small input.

## Next

Continue to **[Module 09: Capstone: An MLP from Scratch in NumPy](../09-capstone-mlp-from-scratch-in-numpy/README.md)**, which keeps these rules and moves them from single numbers to matrices: a dense layer, a numerically safe softmax cross-entropy and an optimizer, then trains on the 1,797 handwritten digits of scikit-learn.

[← Previous Module](../07-universal-approximation-and-deep-vs-wide-nets/README.md) | [Track Overview](../README.md) | [Next Module →](../09-capstone-mlp-from-scratch-in-numpy/README.md)
