# Module 05: Computation Graphs and Reverse-Mode Differentiation by Hand

> **Prerequisites:** [Track 00, Module 04: Neural Network Loss Functions: MSE, BCE, and Cross-Entropy](../04-loss-functions-mse-bce-softmax-cross-entropy/README.md)  
> **Estimated Time:** 70 to 90 minutes with the lab and the programs  
> **Target Audience:** Deep learning engineers who want to know what `loss.backward()` does, and backend engineers who debug training loops that give wrong, doubled or ever-growing gradients

> [!TIP]
> **The Golden Rule of Computation Graphs:** In the backward pass every node must **add** what each of its users sends back ($\bar v_i = \sum_{j \in \text{children}(i)} \bar v_j \, \partial v_j / \partial v_i$). Writing `=` where you meant `+=` keeps only the last user's contribution and the gradient is silently too small: no error, no `nan`, just a network that learns the wrong thing.

---

## Why This Matters

Every deep learning framework is, at its core, a machine that records the arithmetic you run and then walks the record backwards. Andrej Karpathy's `micrograd` shows how small that machine can be: its README calls it "A tiny Autograd engine" that implements "backpropagation (reverse-mode autodiff) over a dynamically built DAG", with the engine and a small neural-network library in "about 100 and 50 lines of code respectively". The engine of section 1.4 below has the same shape, and it is the thing PyTorch's `.backward()` is a large, fast version of.

The rule that makes it correct fits in one sentence, and Stanford's CS231n notes state it as a warning: "Gradients add up at forks", so "we must be careful to use += instead of = to accumulate the gradient", otherwise "we would overwrite it".

The failures are quiet. The PyTorch documentation says that only leaf tensors have gradients accumulated into `.grad`, that `backward()` releases the values the graph saved, and (in the FAQ) that you should not accumulate history across a training loop with `total_loss += loss`. Section 3 measures each on a run: a second `backward()` doubles `.grad`, a third triples it. The cost side comes from the survey of automatic differentiation in machine learning by Baydin, Pearlmutter, Radul and Siskind: a reverse sweep costs a small constant multiple of the original function, which is why one sweep can serve a network with millions of weights.

After this module you will be able to:

- Trace a forward pass and a reverse pass by hand on a graph in which one node has several users, and say where each term comes from.
- Explain why finite differences cost two evaluations per input and what limits their accuracy.
- Write a reverse-mode engine in about 50 lines and check it against the slow way.
- Choose between forward and reverse mode from the shape of the function (inputs against outputs), and give the matrix-multiply rule.
- Recognise gradients that are too small (`=` for `+=`), doubled (no `zero_grad`) or refused (a second `backward`).

---

## 1. Build It Up: From One Derivative to a Reverse-Mode Engine

### 1.1 By Hand: Two Roads Into One Node

Take $f(x, y) = x\,y + x$ at $x = 3$, $y = 2$. Write the arithmetic as steps, each one operation:

$$v_1 = x = 3, \quad v_2 = y = 2, \quad v_3 = v_1 v_2 = 6, \quad v_4 = v_3 + v_1 = 9.$$

The value is $f = 9$. Now ask how much $f$ changes if a node changes, **starting from the output**. The **adjoint** of a node is $\bar v_i = \partial f / \partial v_i$, the slope of the output with respect to that node. The output's own slope is 1, so $\bar v_4 = 1$. Then visit the nodes from the last to the first, and let each node pass its adjoint to the nodes it was computed from, multiplied by the **local slope** of the operation:

- $v_4 = v_3 + v_1$: both local slopes are 1, so $v_3$ receives $1 \cdot 1 = 1$ and $v_1$ receives $1 \cdot 1 = 1$.
- $v_3 = v_1 v_2$: the local slope with respect to $v_1$ is $v_2 = 2$ and with respect to $v_2$ is $v_1 = 3$, so $v_1$ receives $1 \cdot 2 = 2$ more and $v_2$ receives $1 \cdot 3 = 3$.

Node $v_1$ ($x$) has **two users**, $v_3$ and $v_4$, and it received a term from each: $\bar v_1 = 1 + 2 = 3$. Check with calculus: $\partial f / \partial x = y + 1 = 3$ and $\partial f / \partial y = x = 3$. Both match. The two terms are the two roads from $x$ to the output: the direct one through the `+`, and the one through the product. A rule that kept only one of them would give 1 or 2, not 3.

The same walk on a bigger function, $f(x, y, z) = (x + y)\,\sigma(z) + e^{xy}$ at $x = 2$, $y = -1$, $z = 0$. Nine steps (the numbering is the one the program of section 1.4 prints):

| node | computed as | value | adjoint, from the users | adjoint value |
| :--- | :--- | :---: | :--- | :---: |
| $v_1$ | $x$ | 2 | $\bar v_3 \cdot 1 + \bar v_7 \cdot v_2$ | $0.5 + 1\cdot0.135335\cdot(-1) = 0.364665$ |
| $v_2$ | $y$ | $-1$ | $\bar v_3 \cdot 1 + \bar v_7 \cdot v_1$ | $0.5 + 0.135335\cdot 2 = 0.770671$ |
| $v_3$ | $v_1 + v_2$ | 1 | $\bar v_6 \cdot v_5$ | $1 \cdot 0.5 = 0.5$ |
| $v_4$ | $z$ | 0 | $\bar v_5 \cdot \sigma'(0)$ | $1 \cdot 0.25 = 0.25$ |
| $v_5$ | $\sigma(v_4)$ | 0.5 | $\bar v_6 \cdot v_3$ | $1 \cdot 1 = 1$ |
| $v_6$ | $v_3 \cdot v_5$ | 0.5 | $\bar v_9 \cdot 1$ | 1 |
| $v_7$ | $v_1 \cdot v_2$ | $-2$ | $\bar v_8 \cdot e^{v_7}$ | $1 \cdot 0.135335 = 0.135335$ |
| $v_8$ | $\exp(v_7)$ | 0.135335 | $\bar v_9 \cdot 1$ | 1 |
| $v_9$ | $v_6 + v_8$ | 0.635335 | the seed | 1 |

Both $x$ and $y$ are used by an addition and by a product, so each adds two terms. That is the whole algorithm. The rest of this module makes it precise, costs the alternative, and turns it into code.

### 1.2 The Slow Way: Nudge Each Input and Watch the Output

Without adjoints, the only generic way to get a slope is to try it: change one input by a small $h$ and see how the output moves, $\big(f(x + h) - f(x)\big)/h$ (a **forward difference**) or $\big(f(x + h) - f(x - h)\big)/(2h)$ (a **central difference**). The program measures the error against the exact slope of the function above, for a range of $h$, and counts the cost.

```python
"""The slow way to get a gradient: nudge each input and watch the output.

Standard library only, so it runs in the page.
"""
import math


def sigmoid(z):
    return 1.0 / (1.0 + math.exp(-z))


def f(x, y, z):
    return (x + y) * sigmoid(z) + math.exp(x * y)


point = (2.0, -1.0, 0.0)

# exact slopes of f, from calculus (used only to measure the error)
x, y, z = point
exact_x = sigmoid(z) + y * math.exp(x * y)
print(f"f{point} = {f(*point):.6f}   exact df/dx = {exact_x:.9f}")

print("\n      h   forward-difference error   central-difference error")
for exponent in range(1, 13):
    h = 10.0 ** -exponent
    forward = (f(x + h, y, z) - f(x, y, z)) / h
    central = (f(x + h, y, z) - f(x - h, y, z)) / (2 * h)
    print(f"  1e-{exponent:02d}   {abs(forward - exact_x):24.3e}   {abs(central - exact_x):24.3e}")

# the cost: one nudge per input, and central differences use two evaluations per nudge
for n_inputs in (3, 1000, 651_000):
    print(f"{n_inputs:>8} inputs: {2 * n_inputs:>9} evaluations of f for one gradient (central), 1 reverse pass")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
f(2.0, -1.0, 0.0) = 0.635335   exact df/dx = 0.364664717

      h   forward-difference error   central-difference error
  1e-01                  6.547e-03                  2.257e-04
  1e-02                  6.744e-04                  2.256e-06
  1e-03                  6.765e-05                  2.256e-08
  1e-04                  6.767e-06                  2.250e-10
  1e-05                  6.767e-07                  1.279e-12
  1e-06                  6.772e-08                  6.830e-12
  1e-07                  6.099e-09                  6.830e-12
  1e-08                  7.223e-09                  7.223e-09
  1e-09                  2.608e-08                  2.608e-08
  1e-10                  2.481e-07                  2.481e-07
  1e-11                  8.621e-07                  8.621e-07
  1e-12                  4.355e-05                  4.355e-05
       3 inputs:         6 evaluations of f for one gradient (central), 1 reverse pass
    1000 inputs:      2000 evaluations of f for one gradient (central), 1 reverse pass
  651000 inputs:   1302000 evaluations of f for one gradient (central), 1 reverse pass
```

What to notice:

- **The error falls with $h$, then rises again.** The forward difference loses a factor 10 for each factor 10 in $h$ (its error is proportional to $h$) and the central difference a factor 100 (proportional to $h^2$). Below about $10^{-5}$ the two function values are so close that their difference is mostly rounding error, and the error grows as $h$ shrinks. The best central error here is about $10^{-12}$, near $h = 10^{-5}$.
- **The cost is the real problem:** two evaluations of $f$ for every input. A network with 651,000 weights needs 1,302,000 evaluations of the whole network for one gradient, where a reverse sweep needs one forward pass and one backward pass.

![Log-log chart of the error of the forward and central difference estimates of df/dx for h from 1e-1 to 1e-12. The forward error falls to about 1e-8 near h = 1e-7, the central error falls to 1.3e-12 near h = 1e-5, and both rise again below that. A dashed line at the bottom marks the reverse sweep, which has no error at double precision.](images/finite-difference-error.svg)

*The slow way has an error that falls and then rises with $h$. The reverse sweep has neither problem, because it does not use a step.*

Finite differences are still worth having as a check on an engine: a different way to compute the same number (a **gradient check**, used in Section 3).

### 1.3 One Change at a Time: Build the Engine

**Change 1: record the graph while computing.** The forward pass already knows, for every operation, what it used and what its local slope is. Store those two things in the node. For a product the local slopes are the other operand's value:

```ipython
class Node:
    def __init__(self, value, parents=(), local=()):
        self.value = value        # the forward value
        self.parents = parents    # the nodes this one was computed from
        self.local = local        # d(this)/d(parent) for each parent
        self.grad = 0.0           # the adjoint, filled in later

    def __mul__(self, other):
        return Node(self.value * other.value, (self, other), (other.value, self.value))
```

`add`, `exp` and `sigmoid` are the same with different local slopes: $(1, 1)$, $(e^{v},)$ and $(s(1 - s),)$ with $s$ the output. Nothing is differentiated yet; the graph is just written down.

**Change 2: put the nodes in an order in which every node comes after the nodes it uses** (a **topological order**). A depth-first walk from the output that lists a node after its parents does it. It also lists a shared node only once, however many users it has.

**Change 3: seed and walk backwards.** Set the output's adjoint to 1 and visit the nodes in the reverse of that order. When a node is visited all of its users have already been visited, because users come later in the forward order, so its adjoint is complete and it can pass it on:

```ipython
self.grad = 1.0
for node in reversed(order):
    for parent, local in zip(node.parents, node.local):
        parent.grad += node.grad * local
```

**Change 4: the `+=` is the algorithm.** The line above says `+=`. Replace it with `=` and the code still runs, still produces numbers of the right size and shape, and is wrong whenever a node has more than one user: each user overwrites the last. On the lesson's function, with `=`, $\partial f/\partial x$ comes out as 0.500000 instead of 0.364665, because the walk visits $v_7$ first and $v_3$ later, and $v_3$'s term replaces the one from $v_7$. The program in 1.4 runs both versions and prints them.

### 1.4 The Finished Engine

The four changes together, about 50 lines, with the nine-step function of 1.1 and a check against nudging each input by $10^{-6}$:

```python
"""A reverse-mode engine in 50 lines: record the graph while computing, then walk it backwards.

Standard library only, so it runs in the page.
"""
import math


class Node:
    def __init__(self, value, parents=(), local=(), name=""):
        self.value = value          # forward value
        self.parents = parents      # the nodes this one was computed from
        self.local = local          # d(this)/d(parent) for each parent, known at forward time
        self.name = name
        self.grad = 0.0             # the adjoint: d(output)/d(this)

    def __add__(self, other):
        return Node(self.value + other.value, (self, other), (1.0, 1.0), "+")

    def __mul__(self, other):
        return Node(self.value * other.value, (self, other), (other.value, self.value), "*")

    def sigmoid(self):
        s = 1.0 / (1.0 + math.exp(-self.value))
        return Node(s, (self,), (s * (1.0 - s),), "sigmoid")

    def exp(self):
        e = math.exp(self.value)
        return Node(e, (self,), (e,), "exp")

    def backward(self, accumulate=True):
        order, seen = [], set()

        def visit(node):            # depth-first: parents are listed before the node
            if id(node) in seen:
                return
            seen.add(id(node))
            for parent in node.parents:
                visit(parent)
            order.append(node)

        visit(self)
        for node in order:
            node.grad = 0.0
        self.grad = 1.0             # seed: d(output)/d(output)
        for node in reversed(order):
            for parent, local in zip(node.parents, node.local):
                if accumulate:
                    parent.grad += node.grad * local
                else:
                    parent.grad = node.grad * local    # the bug: overwrites
        return order


def leaf(value, name):
    return Node(value, name=name)


x, y, z = leaf(2.0, "x"), leaf(-1.0, "y"), leaf(0.0, "z")
v4 = x + y
v5 = z.sigmoid()
v6 = v4 * v5
v7 = x * y
v8 = v7.exp()
L = v6 + v8

for accumulate in (True, False):
    order = L.backward(accumulate)
    print("accumulate with +=" if accumulate else "overwrite with =")
    for number, node in enumerate(order, start=1):
        label = node.name or "?"
        print(f"  v{number} {label:<8} value {node.value:+.6f}   adjoint {node.grad:+.6f}")
    print(f"  d/dx = {x.grad:+.6f}   d/dy = {y.grad:+.6f}   d/dz = {z.grad:+.6f}\n")

# the same walk checked against nudging each input by 1e-6 (central differences)
def f(a, b, c):
    return (a + b) * (1.0 / (1.0 + math.exp(-c))) + math.exp(a * b)


h = 1e-6
point = (2.0, -1.0, 0.0)
for index, name in enumerate("xyz"):
    up = list(point)
    down = list(point)
    up[index] += h
    down[index] -= h
    print(f"d/d{name} by nudging: {(f(*up) - f(*down)) / (2 * h):+.6f}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
accumulate with +=
  v1 x        value +2.000000   adjoint +0.364665
  v2 y        value -1.000000   adjoint +0.770671
  v3 +        value +1.000000   adjoint +0.500000
  v4 z        value +0.000000   adjoint +0.250000
  v5 sigmoid  value +0.500000   adjoint +1.000000
  v6 *        value +0.500000   adjoint +1.000000
  v7 *        value -2.000000   adjoint +0.135335
  v8 exp      value +0.135335   adjoint +1.000000
  v9 +        value +0.635335   adjoint +1.000000
  d/dx = +0.364665   d/dy = +0.770671   d/dz = +0.250000

overwrite with =
  v1 x        value +2.000000   adjoint +0.500000
  v2 y        value -1.000000   adjoint +0.500000
  v3 +        value +1.000000   adjoint +0.500000
  v4 z        value +0.000000   adjoint +0.250000
  v5 sigmoid  value +0.500000   adjoint +1.000000
  v6 *        value +0.500000   adjoint +1.000000
  v7 *        value -2.000000   adjoint +0.135335
  v8 exp      value +0.135335   adjoint +1.000000
  v9 +        value +0.635335   adjoint +1.000000
  d/dx = +0.500000   d/dy = +0.500000   d/dz = +0.250000

d/dx by nudging: +0.364665
d/dy by nudging: +0.770671
d/dz by nudging: +0.250000
```

What to notice:

- **The adjoints are the hand-walk's.** $\bar v_7 = 0.135335$, $\bar v_3 = 0.5$, and the final slopes $0.364665$, $0.770671$ and $0.25$ for $x$, $y$ and $z$ are the last column of the table in 1.1. They agree with the slow way to the printed six digits.
- **With `=`, $x$ and $y$ are wrong and $z$ is right.** $z$ has one user, so there is nothing to overwrite: the bug hides in every node with one user and shows only at the ones with two. That is why a test that checks only a chain of operations never finds it.

![The computation graph of the function in four columns. Inputs z, x and y on the left; v5 = sigma(z), v3 = x + y and v7 = x times y next; v6 = v3 times v5 and v8 = exp(v7); the output v9 on the right. Each box shows its forward value and its adjoint. The two edges leaving x are drawn in amber (to v3) and red (to v7), and a note says that x receives 0.5000 and -0.1353, which add up to 0.3647.](images/graph-walk.svg)

*The graph of section 1.1 with its forward values and adjoints. Node $x$ has two users, so it receives two terms.*

Step through it yourself. The lab below walks a reverse sweep node by node on three graphs, with the overwrite bug as a check box, and also shows the **forward** sweep that section 2.2 explains: there, one input is seeded and each node gets its slope with respect to that input.

<!-- play: graph-modes-lab -->

![Two bar charts. For the lesson function, the slow way and the add version give 0.3647, 0.7707 and 0.25 for x, y and z; the overwrite version gives 0.5, 0.5 and 0.25. For x times y plus x at (3, 2), the slow way and the add version give 3 and 3; the overwrite version gives 2 and 3.](images/overwrite-vs-add.svg)

*Only the nodes with two users go wrong when `+=` becomes `=`: $z$ is unchanged, $x$ and $y$ are not.*

---

## 2. The Mathematics

### 2.1 The Sum Over the Children

For a node $v_i$ whose users (children) are the nodes $v_j$ computed from it, the chain rule says

$$\bar v_i = \frac{\partial f}{\partial v_i} = \sum_{j \,\in\, \text{children}(i)} \bar v_j \, \frac{\partial v_j}{\partial v_i}.$$

Each term is one road from $v_i$ to the output: the adjoint that already reached $v_j$, times the local slope of the step from $v_i$ to $v_j$. The sum runs over the children because a change in $v_i$ reaches the output through all of them at once. A node that is used twice by the same operation ($v_2 = v_1 \cdot v_1$) counts as two terms. The local slopes of the operations in this module:

| operation | $v_j$ | slope with respect to its inputs |
| :--- | :--- | :--- |
| add | $a + b$ | $1$ and $1$ |
| multiply | $a \cdot b$ | $b$ and $a$ |
| exp | $e^{a}$ | $e^{a} = v_j$ |
| sigmoid | $\sigma(a)$ | $v_j(1 - v_j)$ |
| matrix multiply | $C = A B$ | $\bar A = \bar C B^{\top}$ and $\bar B = A^{\top} \bar C$ |

Every local slope is computed from the values the forward pass already had, which is why a reverse sweep needs them: the values are **saved** during the forward pass and used in the backward pass. The matrix rule is the multiply rule with the shapes fixed up: if $A$ is $3 \times 4$, $B$ is $4 \times 2$ and $C$ is $3 \times 2$, then $\bar C$ is $3 \times 2$, $\bar C B^{\top}$ is $3 \times 4$ (the shape of $A$) and $A^{\top}\bar C$ is $4 \times 2$ (the shape of $B$). Workflow 3 checks the rule on real tensors.

### 2.2 Forward Mode and Reverse Mode

There are two ways to run the chain rule over a graph. **Forward mode** carries, next to every value, its slope with respect to **one chosen input** (a **tangent**) and sweeps from the first node to the last. **Reverse mode** carries the slope of **one chosen output** with respect to every node (the adjoint) and sweeps from the last node to the first. For a function with $N$ inputs and $M$ outputs:

| | forward mode | reverse mode |
| :--- | :--- | :--- |
| one sweep gives | one column of the $M \times N$ Jacobian (one input's slope for all outputs) | one row (one output's slope for all inputs) |
| sweeps for the whole Jacobian | $N$ | $M$ |
| a loss ($M = 1$) with $N$ weights | $N$ sweeps | **1 sweep** |
| what must be kept | nothing from earlier nodes | the forward values the local slopes need |

Baydin et al. state the cost: for $f : \mathbb{R}^n \to \mathbb{R}^m$ the Jacobian takes $n \cdot c \cdot \text{ops}(f)$ in forward mode and $m \cdot c \cdot \text{ops}(f)$ in reverse mode, with a constant $c$ that is guaranteed to be below 6 and is typically 2 to 3 (they credit Griewank and Walther, 2008). So reverse mode wins when there are many more inputs than outputs, which is every neural-network loss: Workflow 3 counts 1 sweep against 1,000 for a loss of 1,000 inputs, and the opposite for 2 inputs and 1,000 outputs.

The price of reverse mode is memory: the forward values must be kept until the backward sweep needs them. The same survey reports one way to trade it back, **checkpointing** (store some values and recompute the others): in one recurrent-network example it saved up to 95% of the memory for 33% more computation time.

![Two bar charts on a log scale. With 1000 inputs and 1 output, forward mode needs 1000 sweeps and reverse mode 1. With 2 inputs and 1000 outputs, forward mode needs 2 sweeps and reverse mode 1000.](images/sweeps-needed.svg)

*The shape of the function decides the mode. A network's loss is the left panel.*

---

## 3. Real Case Study: What the Graph Does in a Training Loop

PyTorch's own documentation describes these behaviours, and Workflow 2 shows each on a run. Three facts about the graph decide what a training loop does.

- **Users add.** `b = a + a` followed by `b.backward()` gives `a.grad = 2.0`, the two terms of section 1.1. The engine of 1.4 agrees only with `+=`.
- **`.grad` adds across calls.** For $L = (4w)^2$ at $w = 1.5$ the slope is 48. Three `backward()` calls without clearing leave 144; clearing (`w.grad = None`, or `optimizer.zero_grad()`) restores 48. A loop that forgets trains on a gradient that grows with the step count.
- **`backward()` frees the graph.** The saved values are released when it runs, so a second `backward()` through the same graph is refused (the message is quoted in Workflow 2). That also changes the old advice "never keep the loss tensor": after `backward()` the large activations are gone, and a kept loss holds only a small chain of graph nodes. The FAQ's `total_loss += loss` grows the graph by 6 nodes per step in our run on a small model (8, 62 and 602 nodes after 1, 10 and 100 steps). The big leak is a loss kept from a step that **never** ran `backward()`, such as a validation pass outside `torch.no_grad()`: every saved activation stays alive (5 of 5 in the run).

**Illustrative scenario: a backward written with `=`.** You write a custom operation and, in its backward, assign the incoming gradient instead of adding it. The model still trains and the loss still falls; nothing fails. The only symptom is that on the lesson's function the gradient for $x$ is 0.500000 where the true slope is 0.364665 (the program of 1.4). A **gradient check** finds it in seconds: compute the slope by central differences, compare, and name the input that disagrees. It costs two evaluations per input, so it belongs in tests on a small input, not in training. (The scenario is constructed to show the mechanism; the numbers are from our run, not from an incident.)

---

## 4. Practical Hands-On Verification Workflows (Python 3.13, PyTorch 2.16 CPU)

### Workflow 1: PyTorch Records the Same Graph

```python
"""Workflow 1: PyTorch records the same graph. Compare its gradient with the hand walk."""
import sys

import torch

x = torch.tensor(2.0, requires_grad=True)
y = torch.tensor(-1.0, requires_grad=True)
z = torch.tensor(0.0, requires_grad=True)

v3 = x + y
v5 = torch.sigmoid(z)
v6 = v3 * v5
v7 = x * y
v8 = torch.exp(v7)
L = v6 + v8

print("forward value L          :", f"{L.item():.6f}")
L.backward()
print("x.grad, y.grad, z.grad   :", f"{x.grad.item():.6f} {y.grad.item():.6f} {z.grad.item():.6f}")
print("hand walk (section 1.4)  : 0.364665 0.770671 0.250000")


def walk(fn, depth=0, seen=None):
    """Print the backward graph that PyTorch recorded, one line per node, children indented."""
    seen = set() if seen is None else seen
    name = type(fn).__name__
    again = id(fn) in seen
    print("  " * depth + name + ("  (already shown)" if again else ""))
    if again:
        return
    seen.add(id(fn))
    for child, _ in fn.next_functions:
        if child is not None:
            walk(child, depth + 1, seen)


print("\nthe recorded backward graph, from the output:")
walk(L.grad_fn)

# a check against nudging, the library's own tool for it
a = torch.tensor([2.0, -1.0, 0.0], dtype=torch.float64, requires_grad=True)
ok = torch.autograd.gradcheck(lambda t: (t[0] + t[1]) * torch.sigmoid(t[2]) + torch.exp(t[0] * t[1]), (a,))
print("\ntorch.autograd.gradcheck :", ok)
print("python", sys.version.split()[0], "| torch", torch.__version__.split("+")[0])
```

**Observed output:**

```text
forward value L          : 0.635335
x.grad, y.grad, z.grad   : 0.364665 0.770671 0.250000
hand walk (section 1.4)  : 0.364665 0.770671 0.250000

the recorded backward graph, from the output:
AddBackward0
  MulBackward0
    AddBackward0
      AccumulateGrad
      AccumulateGrad
    SigmoidBackward0
      AccumulateGrad
  ExpBackward0
    MulBackward0
      AccumulateGrad  (already shown)
      AccumulateGrad  (already shown)

torch.autograd.gradcheck : True
python 3.13.14 | torch 2.16.0
```

What to notice:

- **Same numbers as the hand walk:** `0.364665 0.770671 0.250000`, and `torch.autograd.gradcheck` (a central-difference check) agrees.
- **The recorded graph is the one in the figure.** `grad_fn` is the last node and `next_functions` are the edges. The `AccumulateGrad` nodes of `x` and `y` are reached twice: first below the `AddBackward0` of $x + y$, then again below the `MulBackward0` of $x \cdot y$, where they print as `(already shown)`. It is one leaf reached by two roads, and that leaf is where the two terms are added.

### Workflow 2: Accumulation, Freeing and Kept Graphs

```python
"""Workflow 2: where the accumulation shows up in a training loop: .grad adds up, and a kept loss keeps its graph."""
import weakref

import torch

# 1. b = a + a: the same node is used twice, so its adjoint is 2, not 1
a = torch.tensor(3.0, requires_grad=True)
b = a + a
b.backward()
print("b = a + a              : a.grad =", a.grad.item())

# 2. .grad adds up across backward() calls until you clear it
w = torch.tensor(1.5, requires_grad=True)
for call in (1, 2, 3):
    loss = (w * 4.0) ** 2          # d loss / d w = 2 * (4w) * 4 = 48 at w = 1.5
    loss.backward()
    print(f"backward call {call}      : w.grad = {w.grad.item()}")
w.grad = None
loss = (w * 4.0) ** 2
loss.backward()
print("after clearing         : w.grad =", w.grad.item())

# 3. a second backward through the same graph is refused, because the graph's saved tensors were freed
w.grad = None
loss = (w * 4.0) ** 2
loss.backward()
try:
    loss.backward()
except RuntimeError as error:
    print("second backward        :", str(error))

# 4. does keeping the loss tensor keep the activations alive? It depends on whether backward() ran on that graph
torch.manual_seed(0)
model = torch.nn.Linear(4, 4)
data = torch.randn(8, 4)


def run(label, do_backward, keep_tensor, no_grad=False):
    history, probes = [], []
    for step in range(5):
        with torch.set_grad_enabled(not no_grad):
            hidden = torch.tanh(model(data))
            probes.append(weakref.ref(hidden))     # a weak reference does not keep the tensor alive
            loss = hidden.pow(2).mean()
        if do_backward:
            loss.backward()
        history.append(loss if keep_tensor else loss.item())
        del hidden, loss
    alive = sum(1 for p in probes if p() is not None)
    print(f"{label:<52}: {alive} of 5 activations still in memory")


run("train step, backward(), keep the loss tensor", True, True)
run("train step, backward(), keep loss.item()", True, False)
run("validation step, no backward, keep the loss tensor", False, True)
run("validation step, no backward, keep loss.item()", False, False)
run("validation step under no_grad, keep the loss tensor", False, True, no_grad=True)


# 5. the PyTorch FAQ's own example: total_loss += loss. How many graph nodes does total_loss reach after n steps?
def count_nodes(fn):
    seen, stack = set(), [fn]
    while stack:
        node = stack.pop()
        if node is None or id(node) in seen:
            continue
        seen.add(id(node))
        stack.extend(child for child, _ in node.next_functions)
    return len(seen)


total = 0.0
sizes = {}
for step in range(1, 101):
    loss = torch.tanh(model(data)).pow(2).mean()
    loss.backward()
    total = total + loss                       # the FAQ's mistake: loss still has its history
    if step in (1, 10, 100):
        sizes[step] = count_nodes(total.grad_fn)
print("total_loss += loss        : graph nodes reachable after 1, 10, 100 steps:", sizes)

total = 0.0
for step in range(100):
    loss = torch.tanh(model(data)).pow(2).mean()
    loss.backward()
    total = total + loss.item()
print("total_loss += loss.item() : a", type(total).__name__, "with no graph")
```

**Observed output:**

```text
b = a + a              : a.grad = 2.0
backward call 1      : w.grad = 48.0
backward call 2      : w.grad = 96.0
backward call 3      : w.grad = 144.0
after clearing         : w.grad = 48.0
second backward        : Trying to backward through the graph a second time (or directly access saved tensors after they have already been freed). Saved intermediate values of the graph are freed when you call .backward() or autograd.grad(). Specify retain_graph=True if you need to backward through the graph a second time or if you need to access saved tensors after calling backward.
train step, backward(), keep the loss tensor        : 0 of 5 activations still in memory
train step, backward(), keep loss.item()            : 0 of 5 activations still in memory
validation step, no backward, keep the loss tensor  : 5 of 5 activations still in memory
validation step, no backward, keep loss.item()      : 0 of 5 activations still in memory
validation step under no_grad, keep the loss tensor : 0 of 5 activations still in memory
total_loss += loss        : graph nodes reachable after 1, 10, 100 steps: {1: 8, 10: 62, 100: 602}
total_loss += loss.item() : a float with no graph
```

What to notice:

- **`b = a + a` gives 2.0, and `.grad` goes 48, 96, 144** until it is cleared, then 48 again.
- **A second `backward()` is refused** after the first one released the saved values. The message names the cure (`retain_graph=True`).
- **A kept loss after `backward()` holds no activations** (0 of 5), but a loss kept from a step with no `backward()` holds all of them (5 of 5), and `loss.item()` or `torch.no_grad()` makes the difference disappear. `total_loss += loss` grows by 6 nodes a step.

### Workflow 3: How Many Sweeps, and the Matrix Rule

```python
"""Workflow 3: how many passes each mode needs, and the matrix-multiply rule, checked on real tensors."""
import warnings

import torch

warnings.filterwarnings("ignore", category=FutureWarning)   # torch.func still uses the deprecated jit.script inside
from torch.func import jvp, vjp

torch.manual_seed(0)
dtype = torch.float64

# --- 1. many inputs, one output (a loss): reverse mode needs 1 pass, forward mode needs one per input
n_inputs = 1000
W = torch.randn(n_inputs, dtype=dtype) / n_inputs ** 0.5
v = torch.randn(n_inputs, dtype=dtype)


def loss(t):
    return torch.tanh(t * W).sum() + (t * v).pow(2).sum() * 1e-3


theta = torch.randn(n_inputs, dtype=dtype)

output, pullback = vjp(loss, theta)
(g_reverse,) = pullback(torch.ones(()).to(dtype))        # one backward pass seeded with 1
reverse_passes = 1

g_forward = torch.empty(n_inputs, dtype=dtype)
forward_passes = 0
for i in range(n_inputs):                                  # one forward pass per input direction
    direction = torch.zeros(n_inputs, dtype=dtype)
    direction[i] = 1.0
    _, tangent = jvp(loss, (theta,), (direction,))
    g_forward[i] = tangent
    forward_passes += 1

print(f"{n_inputs} inputs, 1 output")
print(f"  reverse mode: {reverse_passes} pass; forward mode: {forward_passes} passes")
print("  the two gradients agree to 1e-12:", bool(torch.allclose(g_reverse, g_forward, atol=1e-12)))

# --- 2. few inputs, many outputs: the other way round
n_outputs = 1000
A = torch.randn(n_outputs, 2, dtype=dtype)


def many(t):
    return torch.tanh(A @ t)


t0 = torch.randn(2, dtype=dtype)
forward_passes = 0
columns = []
for i in range(2):
    direction = torch.zeros(2, dtype=dtype)
    direction[i] = 1.0
    _, column = jvp(many, (t0,), (direction,))
    columns.append(column)
    forward_passes += 1
J_forward = torch.stack(columns, dim=1)

_, pullback = vjp(many, t0)
rows = []
reverse_passes = 0
for k in range(n_outputs):
    seed = torch.zeros(n_outputs, dtype=dtype)
    seed[k] = 1.0
    (row,) = pullback(seed)
    rows.append(row)
    reverse_passes += 1
J_reverse = torch.stack(rows, dim=0)

print("2 inputs, 1000 outputs")
print(f"  forward mode: {forward_passes} passes; reverse mode: {reverse_passes} passes")
print("  the two Jacobians agree to 1e-12:", bool(torch.allclose(J_forward, J_reverse, atol=1e-12)))

# --- 3. the matrix-multiply node: C = A B, adjoint of C is Cbar
A = torch.randn(3, 4, dtype=dtype, requires_grad=True)
B = torch.randn(4, 2, dtype=dtype, requires_grad=True)
C = A @ B
Cbar = torch.randn(3, 2, dtype=dtype)
C.backward(Cbar)
print("matrix multiply, shapes A 3x4, B 4x2, C 3x2")
print("  A.grad equals Cbar @ B.T :", torch.allclose(A.grad, Cbar @ B.detach().T))
print("  B.grad equals A.T @ Cbar :", torch.allclose(B.grad, A.detach().T @ Cbar))
print("  shapes of A.grad and B.grad:", tuple(A.grad.shape), tuple(B.grad.shape))
```

**Observed output:**

```text
1000 inputs, 1 output
  reverse mode: 1 pass; forward mode: 1000 passes
  the two gradients agree to 1e-12: True
2 inputs, 1000 outputs
  forward mode: 2 passes; reverse mode: 1000 passes
  the two Jacobians agree to 1e-12: True
matrix multiply, shapes A 3x4, B 4x2, C 3x2
  A.grad equals Cbar @ B.T : True
  B.grad equals A.T @ Cbar : True
  shapes of A.grad and B.grad: (3, 4) (4, 2)
```

What to notice:

- **The counts are the table of 2.2:** 1 reverse sweep against 1,000 forward ones for 1,000 inputs and one output; 2 against 1,000 the other way. The gradients (or Jacobians) agree, so the modes differ in cost, not in the answer.
- **The matrix rule holds:** `A.grad` is `Cbar @ B.T` and `B.grad` is `A.T @ Cbar`, with the shapes of $A$ and $B$.

---

## 5. Hands-On Exercises and Independent Challenge

### Practical Exercises

1. **A trigonometric polynomial.** For $f(a, b) = a^2 b + \sin(ab)$ at $a = 2$, $b = \pi/2$: write the nodes, the forward values, and the adjoints of $a$ and $b$, showing the two terms each receives.
2. **A node used four times.** $f(x) = x^3 + x^2 + 2x$, built as $v_2 = v_1 v_1$, $v_3 = v_2 v_1$, $v_4 = 2 v_1$, $v_5 = v_3 + v_2$, $v_6 = v_5 + v_4$. Find $\bar v_1$ at $x = 3$ as a sum of terms and compare it with $3x^2 + 2x + 2$.
3. **Count the sweeps.** A network $1000 \to 500 \to 250 \to 100 \to 10$ with a scalar loss has $1000{\cdot}500 + 500{\cdot}250 + 250{\cdot}100 + 100{\cdot}10$ weights. How many sweeps does forward mode need for the gradient, and reverse mode? And for the Jacobian of its 10 outputs with respect to its 1000 inputs?
4. **The matrix rule.** $A = \begin{pmatrix}1&2\\3&4\end{pmatrix}$, $B = \begin{pmatrix}5&6\\7&8\end{pmatrix}$, $C = AB$, and the adjoint of $C$ is $\bar C = \begin{pmatrix}1&0\\0&2\end{pmatrix}$. Find $\bar A$ and $\bar B$.
5. **Find the bug.** An engine that uses `=` instead of `+=` differentiates $f(x) = x \cdot x$ at $x = 3$. What does it return, and what should it return?

<details><summary>Answers</summary>

1. Nodes: $v_1 = a = 2$, $v_2 = b = \pi/2$, $v_3 = v_1^2 = 4$, $v_4 = v_3 v_2 = 2\pi = 6.283185$, $v_5 = v_1 v_2 = \pi$, $v_6 = \sin v_5 = 0$, $v_7 = v_4 + v_6 = 6.283185$. Adjoints: $\bar v_7 = \bar v_4 = \bar v_6 = 1$; $\bar v_5 = \cos\pi = -1$; $\bar v_3 = \bar v_4 v_2 = \pi/2$. Then $\bar a = \bar v_3 \cdot 2v_1 + \bar v_5 \cdot v_2 = 2\pi - \pi/2 =$ **4.712389** ($= 3\pi/2$) and $\bar b = \bar v_4 v_3 + \bar v_5 v_1 = 4 - 2 =$ **2**. A run of the same function in PyTorch gives 4.71238898 and 2.0.
2. $\bar v_6 = 1$, $\bar v_5 = \bar v_4 = 1$. From $v_5 = v_3 + v_2$: $\bar v_3 = 1$, and $v_2$ gets 1. From $v_3 = v_2 v_1$: $v_2$ gets $v_1 = 3$ more, so $\bar v_2 = 4$, and $v_1$ gets $v_2 = 9$. From $v_2 = v_1 v_1$: $v_1$ gets $v_1 + v_1 = 6$ per unit of $\bar v_2$, so $4 \cdot 6 = 24$. From $v_4 = 2 v_1$: $v_1$ gets 2. Sum: $9 + 24 + 2 =$ **35** $= 3\cdot 9 + 6 + 2$. (A run gives $f(3) = 42$ and slope 35.0.)
3. Weights: $500{,}000 + 125{,}000 + 25{,}000 + 1{,}000 =$ **651,000**. Forward mode: **651,000** sweeps. Reverse mode: **1**. The Jacobian of the 10 outputs with respect to the 1000 inputs: reverse needs **10** sweeps, forward needs **1,000**.
4. $\bar A = \bar C B^{\top} = \begin{pmatrix}1&0\\0&2\end{pmatrix}\begin{pmatrix}5&7\\6&8\end{pmatrix} =$ **$\begin{pmatrix}5&7\\12&16\end{pmatrix}$** and $\bar B = A^{\top}\bar C = \begin{pmatrix}1&3\\2&4\end{pmatrix}\begin{pmatrix}1&0\\0&2\end{pmatrix} =$ **$\begin{pmatrix}1&6\\2&8\end{pmatrix}$**. (A run on these tensors gives the same two matrices.)
5. The node $v_2 = v_1 \cdot v_1$ uses $v_1$ twice, and each use writes $1 \cdot 3$. With `=` the second write replaces the first and the result is **3.0**. It should be $3 + 3 =$ **6.0** ($= 2x$). A run of the engine gives 3.0 with `=` and 6.0 with `+=`.

</details>

### Independent Challenge

Add a `tanh` node to the engine of 1.4 (the local slope is $1 - \tanh^2$ of the input) and check $\tanh(wx + b)$ against central differences at five points of your choice. Report the largest difference over both slopes.

<details><summary>Answer</summary>

```ipython
def tanh(self):
    t = math.tanh(self.value)
    return Node(t, (self,), (1.0 - t * t,))
```

At the five points $(w, b, x)$ = (0.5, -0.2, 1.5), (-1, 0.3, 2), (2, 0, -0.4), (0.1, 1, 3) and (1.2, -1.1, 0.9) the largest difference between the engine and central differences with $h = 10^{-6}$ is $8.3 \times 10^{-11}$, over both $\partial/\partial w$ and $\partial/\partial b$. For example at the first point $\partial/\partial w = 1.124219$ and $\partial/\partial b = 0.749480$ from both. Any points will do; what the check tests is that the local slope is right.

</details>

---

## 6. Common Mistakes and Troubleshooting

| Mistake | What you see | Cause | Fix |
| :--- | :--- | :--- | :--- |
| **`=` instead of `+=` in a backward** | A gradient too small at nodes with several users; training works, badly | Each user overwrites the one before | Always add; test on a node used twice (`b = a + a` must give 2) |
| **No `zero_grad()` between steps** | A gradient that grows with the number of steps (48, 96, 144) | `backward()` adds into `.grad` | Clear `.grad` (or `optimizer.zero_grad()`) before each backward |
| **A second `backward()` on the same graph** | `RuntimeError: Trying to backward through the graph a second time` | The first call released the saved values | Rebuild the graph with a new forward pass, or `retain_graph=True` if you really need two sweeps |
| **Keeping tensors that carry history** | Memory that grows; a validation loop that holds every activation (5 of 5) | The loss was kept from a step with no `backward()`, or `total_loss += loss` links the graphs | `loss.item()`, `.detach()`, and `torch.no_grad()` for evaluation |
| **Changing a saved tensor in place** | `RuntimeError: one of the variables needed for gradient computation has been modified by an inplace operation` | The backward pass needs the value the forward pass saved | Do not modify tensors the graph saved; make a new one |
| **Forward mode for a training gradient** | One sweep per weight (651,000 for a small network) | The mode was chosen without counting inputs and outputs | Reverse mode for a scalar loss |

---

## 7. Operational Validation Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: A custom operation's gradient is correct for a chain but wrong inside a residual block. Where do you look?</strong></summary>

At nodes with more than one user: a residual connection makes a node feed both the block and the skip. Test the operation on `b = a + a` and on $x \cdot x + x$; the correct gradients are 2 and $2x + 1$. If the backward assigns (`=`), it passes every chain test and fails these.

</details>

### Checkpoint Quiz

1. What is the adjoint of a node, and what does a node do with it during the backward sweep?
2. Why must the backward pass visit the nodes in reverse topological order?
3. Why does a reverse sweep need the forward values, and what does that cost?
4. For $f : \mathbb{R}^N \to \mathbb{R}^M$, how many sweeps does each mode need for the whole Jacobian?

<details><summary>Answers</summary>

1. $\bar v_i = \partial f / \partial v_i$, the slope of the output with respect to that node. A visited node multiplies it by each local slope and adds the result to the adjoint of the node it used.
2. A node's adjoint is complete only when every user has added its term. Users come after the node in forward order, so the reverse order visits them first.
3. The local slopes (the other factor of a product, $e^{a}$, $s(1-s)$) are functions of forward values, so the values are saved. The cost is memory, which grows with the graph; checkpointing trades it for recomputation.
4. Forward: $N$. Reverse: $M$. A scalar loss has $M = 1$.

</details>

For more practice, take the full quiz set [Reading and building a computation graph](/practice/quiz/nn00-05-computation-graphs/) (16 questions).

---

## 8. Interview Practice

> [!interview]
> Why do deep learning frameworks use reverse-mode differentiation, and when would you not?

<details><summary>What a strong answer covers</summary>

- Cost shape: a Jacobian takes $N$ sweeps in forward mode and $M$ in reverse, each a small constant multiple of the function's cost ($c < 6$, typically 2 to 3, in the Baydin survey). A loss has $M = 1$ and $N$ in the millions.
- Price: the forward values are kept until the backward sweep needs them; checkpointing trades memory for recomputation.
- When not: few inputs and many outputs (a Jacobian of 2 inputs and 1,000 outputs is 2 forward sweeps against 1,000 reverse ones), and Jacobian-vector products, which forward mode gives in one sweep.

</details>

> [!interview]
> Your training loss goes down, but a gradient check says the gradient of one custom operation is wrong by a factor that depends on the input. How do you find it?

<details><summary>What a strong answer covers</summary>

- Test the operation alone against central differences on a small input, and name the entries that disagree. A wrong local slope shows on every input; a gradient wrong only inside some graphs points at accumulation.
- Test a node with two users: `b = a + a` must give 2 and $x \cdot x$ must give $2x$. Overwriting passes chain tests and fails these.

</details>

> [!interview]
> Memory grows during training, and someone suggests the loss is being kept. What do you check, and what do you say if backward is called every step?

<details><summary>What a strong answer covers</summary>

- After `backward()` the saved activations are released, so a kept loss holds only a few graph nodes (6 per step in a measured `total_loss += loss`). Do not promise a large leak from that alone; measure.
- The large leak is a graph kept from a step with no `backward()` (evaluation outside `no_grad`), or `retain_graph=True` in a loop.
- Fix: `.item()` or `.detach()` for logging, `torch.no_grad()` for evaluation; measure before and after.

</details>

**Senior drill: why does the gradient of a node used twice come out as a sum, not a product or an average?** Argue from the definition of the derivative.

<details><summary>Answer</summary>

A small change $\delta$ in $v_i$ changes each child by (local slope) $\cdot\ \delta$, and the output is a function of all of its children, so to first order the output changes by the sum over the children of (slope of the output in that child) $\cdot$ (local slope) $\cdot\ \delta$. The sum is the total derivative: first-order effects of separate paths add. A product would double count and an average would divide by the number of paths for no reason. In section 1.1, $\bar x = 1 + 2 = 3$ is exactly what $d(xy + x)/dx = y + 1$ says.

</details>

---

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Reverse Pass Over a Recorded Program](/practice/code/nn00-05-reverse-pass/):** evaluate a straight-line program, then return the adjoint of every node.
- **[A Gradient Tape That Adds Up and Frees Its Graph](/practice/code/nn00-05-gradient-tape/):** a class that accumulates leaf gradients across calls and refuses a second backward through a freed graph.
- **[A Topological Order That Names Its Cycle](/practice/code/nn00-05-topological-order/):** order the nodes of a graph after their parents, without recursion, and reject a cycle.

---

## Further Reading and Sources

- [Karpathy, `micrograd`](https://github.com/karpathy/micrograd) and the video [The spelled-out intro to neural networks and backpropagation](https://www.youtube.com/watch?v=VMj-3S1tku0): a reverse-mode engine in about 100 lines, built from scratch; the README is the source of the line counts quoted above.
- [Baydin, Pearlmutter, Radul and Siskind, "Automatic Differentiation in Machine Learning: a Survey", JMLR 18 (2018)](https://www.jmlr.org/papers/v18/17-468.html): forward and reverse mode, their costs ($n \cdot c \cdot \text{ops}(f)$ and $m \cdot c \cdot \text{ops}(f)$, $c < 6$), and checkpointing.
- [PyTorch, Autograd mechanics](https://docs.pytorch.org/docs/stable/notes/autograd.html): leaf tensors, accumulation into `.grad`, saved tensors and `retain_graph`.
- [PyTorch FAQ, "Don't accumulate history across your training loop"](https://docs.pytorch.org/docs/stable/notes/faq.html): the `total_loss += loss` example.
- [Rumelhart, Hinton and Williams, "Learning representations by back-propagating errors", Nature 323 (1986)](https://doi.org/10.1038/323533a0): the 1986 Nature paper on back-propagation.
- [Stanford CS231n, Backpropagation, Intuitions](https://cs231n.github.io/optimization-2/): the same walk on small circuits, and the passage "Gradients add up at forks" quoted above.

## Cheat Sheet

> [!cheatsheet] Computation graphs and the chain rule
> ### The moves
> - Forward: compute every node, save its value and its local slopes.
> - Seed: the output's adjoint is 1.
> - Backward: visit the nodes last to first; each adds $\bar v_j \cdot \partial v_j / \partial v_i$ to every node it used.
> - Add, multiply: slopes $1, 1$ and $b, a$. Exp: $v$. Sigmoid: $v(1 - v)$.
> - Matrix multiply $C = AB$: $\bar A = \bar C B^{\top}$, $\bar B = A^{\top}\bar C$.
>
> ### Decide
> - Many inputs, one output (a loss): reverse mode, 1 sweep.
> - Few inputs, many outputs: forward mode, $N$ sweeps against $M$.
> - A custom operation: write the backward, then gradient-check it on `b = a + a` and on a small input.
>
> ### Numbers worth remembering
> - $f = (x+y)\sigma(z) + e^{xy}$ at $(2, -1, 0)$: $0.635335$; slopes $0.364665$, $0.770671$, $0.25$.
> - With `=`: $x$ and $y$ both give 0.5, wrong; $z$ is unchanged.
> - Central differences: best error near $10^{-12}$ at $h \approx 10^{-5}$; $2N$ evaluations.
> - Reverse cost: a constant $c < 6$, typically 2 to 3, times one evaluation, per output.
> - `.grad` after 1, 2, 3 backward calls: 48, 96, 144.
>
> ### Traps
> - `=` where `+=` belongs: wrong at nodes with two users, right everywhere else.
> - No `zero_grad()`: gradients grow with the step count.
> - A second `backward()`: refused unless `retain_graph=True`.
> - A graph kept from a step with no `backward()` keeps its activations.
> - Changing a saved tensor in place: an error at backward time.
>
> ### Before you ship
> - [ ] `b = a + a` gives a gradient of 2 in the custom code.
> - [ ] A gradient check on a small input passes.
> - [ ] `zero_grad()` runs once per step.
> - [ ] Logged losses are `.item()`, evaluation runs under `no_grad`.

## Next

Continue to **[Module 06: Backpropagation: A Step-by-Step Derivation](../06-backpropagation-step-by-step-derivation/README.md)**, which applies this walk to a network with weights: the adjoints become the deltas of each layer, and the matrix rule of this module is the line that moves them backwards.

[← Previous Module](../04-loss-functions-mse-bce-softmax-cross-entropy/README.md) | [Track Overview](../README.md) | [Next Module →](../06-backpropagation-step-by-step-derivation/README.md)
