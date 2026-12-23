# Module 07: Expressivity, Universal Approximation, and Depth vs. Width

> **Prerequisites:** [Track 00, Module 06: Backpropagation Derived Step by Step Through an MLP](../06-backpropagation-step-by-step-derivation/README.md)  
> **Estimated Reading Time:** 60 minutes  
> **Target Audience:** Learners who have been told that "a neural network can approximate any function" and want to know what that sentence does and does not promise: deep learning engineers choosing an architecture, ML engineers who read the depth-versus-width papers, and backend engineers who will size a model

> [!TIP]
> **The Golden Rule of Expressivity:** **A theorem that a network exists is not a size, and a size is not a training run.** One hidden layer can get as close as you like to any continuous function on a bounded domain, but the theorem does not say how many units that takes, and nothing says gradient descent will find them. Depth can build some functions with exponentially fewer units than width, yet on ordinary data it did not help in the one experiment below. Count units and parameters, and test.

---

## Why This Matters

In 1989 George Cybenko published "Approximation by superpositions of a sigmoidal function". Its abstract says that "finite linear combinations of compositions of a fixed, univariate function and a set of affine functionals can uniformly approximate any continuous function of n real variables with support in the unit hypercube", and that "arbitrary decision regions can be arbitrarily well approximated by continuous feedforward neural networks with only a single internal, hidden layer and any continuous sigmoidal nonlinearity". Read it twice and look for a number: how many terms, in the worst case, for a given accuracy? The abstract does not give one. It is an existence result, and a famous one.

Twenty-seven years later Matus Telgarsky wrote, in the abstract of "Benefits of depth in neural networks", that "for any positive integer $k$, there exist neural networks with $\Theta(k^3)$ layers, $\Theta(1)$ nodes per layer, and $\Theta(1)$ distinct parameters which can not be approximated by networks with $\mathcal{O}(k)$ layers unless they are exponentially large", with $\Omega(2^k)$ nodes. The first result says one layer is enough in principle. The second says that in principle one layer can be exponentially more expensive than several. Both are true, and a model you size from either one alone will be wrong.

Why an engineer cares: someone will propose "one huge hidden layer, because of the universal approximation theorem", or "make it deeper, deeper is always more expressive". This module builds every object by hand so that you can say what each claim covers. In section 1 two ReLU units pass through $x^2$, then $m$ units approximate a sine wave with an error you can predict, then the same unit count is tried in ten dimensions and the cost explodes, then a stack of layers folds a tent function into $2^k$ pieces with $2k$ units. A lab lets you move both sliders. Section 3 counts regions in two dimensions, section 4 trains wide and deep networks on handwritten digits and reports what happened, which is not what the folklore says.

What you will be able to do after this module:

- Construct a one-hidden-layer ReLU network through any set of points on a line, and predict its error from the second derivative.
- State what the universal approximation theorems promise (existence, for a non-polynomial activation) and the three things they leave out (size, search, generalisation).
- Show with a count why a sawtooth needs exponentially many units in one layer and linearly many in a stack.
- Judge claims about depth with the evidence: constructions, typical behaviour of random networks, and a matched-parameter experiment.

---

## 1. Build It Up: From Two Units to a Curve

### 1.1 By Hand: Two ReLU Units Through $x^2$

A **ReLU unit** computes $\text{ReLU}(z) = \max(0, z)$: zero for negative $z$, equal to $z$ for positive $z$. A unit $\text{ReLU}(x - k)$ is flat until $x = k$ and then rises with slope 1, a hinge with its bend at $k$. A network with one hidden layer of such units and a linear output is a sum $\sum_i c_i\,\text{ReLU}(x - k_i)$ plus a constant: a **broken line**, a curve made of straight pieces, which bends only at the points $k_i$.

Make one pass through the parabola $x^2$ at $x = 0$, $\tfrac12$ and $1$, where it has the values $0$, $\tfrac14$ and $1$. The slope of the first piece is $\frac{1/4 - 0}{1/2} = 0.5$ and the slope of the second is $\frac{1 - 1/4}{1/2} = 1.5$. The first unit sits at $x = 0$ and supplies the starting slope, $c_1 = 0.5$; the second sits at $x = \tfrac12$ and must raise the slope by $1.5 - 0.5 = 1$, so $c_2 = 1.0$:

$$f(x) = 0.5\,\text{ReLU}(x) + 1.0\,\text{ReLU}\!\left(x - \tfrac12\right).$$

Check it at five points (the next program prints the same table). Between the three points the line lies **above** the parabola; at $x = 0.25$ the line is at 0.125 and the parabola at 0.0625, a gap of 0.0625, which is $\frac{1}{16}$.

```python
"""A hand-built ReLU network through x*x. One hidden layer, two units, weights written down by hand.
"""
def relu(z):
    return z if z > 0 else 0.0

# Hand-built: y = 0.5 * relu(x) + 1.0 * relu(x - 0.5)
def net(x):
    return 0.5 * relu(x) + 1.0 * relu(x - 0.5)

for x in (0.0, 0.25, 0.5, 0.75, 1.0):
    print(f"x={x:4.2f}  target={x * x:.4f}  net={net(x):.4f}  gap={net(x) - x * x:+.4f}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
x=0.00  target=0.0000  net=0.0000  gap=+0.0000
x=0.25  target=0.0625  net=0.1250  gap=+0.0625
x=0.50  target=0.2500  net=0.2500  gap=+0.0000
x=0.75  target=0.5625  net=0.6250  gap=+0.0625
x=1.00  target=1.0000  net=1.0000  gap=+0.0000
```

![The curve x squared in grey and a red broken line made of 0.5 ReLU(x) plus 1.0 ReLU(x minus 0.5) that touches it at x = 0, 0.5 and 1; the two weighted units are drawn as dashed lines. The red line lies above the curve by 0.0625 at x = 0.25 and at x = 0.75.](images/hand-built-relu-net.svg)

*Two units, three points on the curve, and the gap in between. The dashed lines are the two weighted hinges; their sum is the red line.*

### 1.2 The Slow Way: One Unit per Piece

Now the general recipe for any curve $f$ on $[0, 1]$. Choose $m$ pieces of width $h = 1/m$ and points $x_i = ih$. Let $s_i$ be the slope of the line from $(x_i, f(x_i))$ to $(x_{i+1}, f(x_{i+1}))$. Use one unit with its bend at each $x_i$, $i = 0, \dots, m-1$, and give it the output weight

$$c_0 = s_0, \qquad c_i = s_i - s_{i-1}\ (i \ge 1),$$

plus an output bias $f(0)$. Each unit changes the slope by exactly the amount the curve's line changes there. The network has $m$ hidden units and $3m + 1$ numbers (each unit has an input weight, an input bias, an output weight, plus the output bias); here the input weights are all 1 and the biases $-x_i$ are fixed, and only the $m$ output weights and the output bias matter.

How far is this broken line from the curve? On each piece a standard bound for linear interpolation gives a gap of at most $\frac{h^2}{8}\max|f''|$. For $x^2$ the second derivative is 2, so the gap should be $\frac{1}{4m^2}$; for $\sin(2\pi x)$ the second derivative reaches $(2\pi)^2 = 39.48$, so the gap should approach $4.93/m^2$. The program builds the network for $m = 1, 2, 4, \dots, 64$ and measures the largest gap on 4,001 points. It uses only the standard library, so it runs in the page.

```python
"""Pass a ReLU network through a curve at m + 1 equally spaced points and measure how far it strays.
"""
import math

def relu(z):
    return z if z > 0 else 0.0

def build(f, m, lo=0.0, hi=1.0):
    """Knots, start value and output weights of the m-unit ReLU interpolant of f."""
    h = (hi - lo) / m
    knots = [lo + i * h for i in range(m + 1)]
    ys = [f(x) for x in knots]
    slopes = [(ys[i + 1] - ys[i]) / h for i in range(m)]
    # unit i has its kink at knots[i]; its output weight is the change of slope there
    weights = [slopes[0]] + [slopes[i] - slopes[i - 1] for i in range(1, m)]
    return knots[:m], ys[0], weights

def evaluate(model, x):
    kinks, y0, weights = model
    return y0 + sum(w * relu(x - k) for k, w in zip(kinks, weights))

def max_error(f, m, lo=0.0, hi=1.0, points=4001):
    model = build(f, m, lo, hi)
    xs = [lo + (hi - lo) * j / (points - 1) for j in range(points)]
    return max(abs(evaluate(model, x) - f(x)) for x in xs)

targets = {
    "x*x": lambda x: x * x,
    "sin(2*pi*x)": lambda x: math.sin(2 * math.pi * x),
}
for name, f in targets.items():
    print(name)
    print("   m  parameters  max error   error * m^2")
    for m in (1, 2, 4, 8, 16, 32, 64):
        e = max_error(f, m)
        print(f"{m:4d}  {3 * m + 1:10d}  {e:9.6f}  {e * m * m:10.4f}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
x*x
   m  parameters  max error   error * m^2
   1           4   0.250000      0.2500
   2           7   0.062500      0.2500
   4          13   0.015625      0.2500
   8          25   0.003906      0.2500
  16          49   0.000977      0.2500
  32          97   0.000244      0.2500
  64         193   0.000061      0.2500
sin(2*pi*x)
   m  parameters  max error   error * m^2
   1           4   1.000000      1.0000
   2           7   1.000000      4.0000
   4          13   0.210514      3.3682
   8          25   0.070378      4.5042
  16          49   0.018846      4.8246
  32          97   0.004792      4.9069
  64         193   0.001203      4.9276
```

What to notice:

- **The parabola follows the formula exactly:** the last column is 0.25 for every $m$, because the gap is $1/(4m^2)$. Doubling the units divides the error by 4.
- **The sine needs more units before the rule applies.** At $m = 1$ and $m = 2$ the broken line sits on zeros of the sine (its points are $(0, 0)$, $(\tfrac12, 0)$, $(1, 0)$) and the gap is 1; from $m = 4$ on the last column climbs towards $(2\pi)^2/8 = 4.93$: 3.37, 4.50, 4.82, 4.91 and 4.93 at $m = 64$. A broken line cannot see structure finer than its pieces, and it has no way to know what happens between its points.
- **Units buy accuracy slowly.** To get the sine within $10^{-4}$ you need $m = 223$ (Exercise 1), 670 numbers, for a function with one oscillation.

Four of these broken lines for the sine wave, with the target in grey:

![Four small charts of one sine period from 0 to 1. A broken line made by a one-hidden-layer ReLU network with m units follows the wave more closely as m grows: the largest gap is 0.211 for m = 4, 0.070 for m = 8, 0.0188 for m = 16 and 0.0048 for m = 32.](images/sine-through-m-units.svg)

*Same target, 4, 8, 16 and 32 units. The picture is the table's rows.*

### 1.3 One Change: More Inputs

The recipe worked because a line has one direction. Take the same recipe to $d$ inputs: cut every axis into $m$ pieces and the input cube into $m^d$ cells, and give the broken surface freedom in every cell. For the tolerance $10^{-4}$ on $x^2$, one input needs $m = 50$ units ($1/(4 \cdot 50^2) = 10^{-4}$). The count of cells for the same $m = 50$ per axis:

| Inputs $d$ | Cells $50^d$ |
| :---: | :---: |
| 1 | 50 |
| 2 | 2,500 |
| 3 | 125,000 |
| 10 | $9.8 \times 10^{16}$ |
| 100 | $7.9 \times 10^{169}$ |

This is the cost of this **construction**, for a function that couples all its inputs, and it is the reason "one hidden layer is enough" cannot be read as a plan. It is not a proof that no cheaper network exists for every function. A function with structure can be much cheaper: $f(x) = \sum_{i=1}^d x_i^2$ is a sum of $d$ one-variable pieces, each built with 50 units, so $d \cdot 50$ units suffice, 500 for $d = 10$ against $50^{10}$ cells. The theorems below cover every continuous function; the engineering question is how much structure your function has, and whether the network can find it.

### 1.4 One Change: Let Training Find the Weights

The construction writes down the weights. A real network learns them. The next program trains networks with $m = 4, 8, 16, 32$ hidden ReLU units on 400 points of $\sin(2\pi x)$ with Adam (float64, 6,000 full-batch steps, 5 seeds for each size), and measures the largest gap on 4,001 points. It does this from two starting points: PyTorch's default initialisation, and one where every unit's bend starts inside $[0, 1]$, spread evenly. The hand-built interpolant of the same size is in the second column.

```python
"""Train one-hidden-layer ReLU networks on a sine wave and compare them with the hand-built interpolant.
"""
import math
import numpy as np
import torch

torch.set_default_dtype(torch.float64)

def target(x):
    return torch.sin(2 * math.pi * x)

x_train = torch.linspace(0, 1, 400).unsqueeze(1)
y_train = target(x_train)
x_test = torch.linspace(0, 1, 4001).unsqueeze(1)
y_test = target(x_test)

def interpolant_error(m):
    knots = np.arange(m + 1) / m
    xs = np.linspace(0, 1, 4001)
    return float(np.max(np.abs(np.interp(xs, knots, np.sin(2 * math.pi * knots)) - np.sin(2 * math.pi * xs))))

def make(m, seed, spread):
    torch.manual_seed(seed)
    net = torch.nn.Sequential(torch.nn.Linear(1, m), torch.nn.ReLU(), torch.nn.Linear(m, 1))
    if spread:
        # every kink -b/w starts inside [0, 1], spread evenly; the sign of w is random
        with torch.no_grad():
            signs = torch.where(torch.rand(m) < 0.5, -1.0, 1.0)
            kinks = (torch.arange(m) + torch.rand(m)) / m
            net[0].weight.copy_(signs.unsqueeze(1))
            net[0].bias.copy_(-signs * kinks)
    return net

def train(m, seed, spread, steps=6000):
    net = make(m, seed, spread)
    opt = torch.optim.Adam(net.parameters(), lr=0.01)
    sched = torch.optim.lr_scheduler.StepLR(opt, step_size=2000, gamma=0.3)
    for _ in range(steps):
        opt.zero_grad()
        loss = torch.mean((net(x_train) - y_train) ** 2)
        loss.backward()
        opt.step()
        sched.step()
    with torch.no_grad():
        return float(torch.max(torch.abs(net(x_test) - y_test)))

print("target sin(2*pi*x) on [0, 1], one hidden layer of m ReLU units, max error over 4001 points")
print("   m  interpolant | PyTorch default start: best  median  worst | kinks spread over [0, 1]: best  median  worst")
for m in (4, 8, 16, 32):
    a = sorted(train(m, seed, False) for seed in range(5))
    b = sorted(train(m, seed, True) for seed in range(5))
    print(f"{m:4d}  {interpolant_error(m):10.4f} | {a[0]:27.4f} {a[2]:7.4f} {a[4]:6.4f} | {b[0]:35.4f} {b[2]:7.4f} {b[4]:6.4f}")
```

**Observed output (Python 3.13.14, PyTorch 2.16.0):**

```text
target sin(2*pi*x) on [0, 1], one hidden layer of m ReLU units, max error over 4001 points
   m  interpolant | PyTorch default start: best  median  worst | kinks spread over [0, 1]: best  median  worst
   4      0.2105 |                      1.1025  1.1030 1.1384 |                              0.1935  0.1958 1.1388
   8      0.0704 |                      0.1840  1.1384 1.1392 |                              0.0800  0.1529 0.1968
  16      0.0188 |                      0.0731  0.1943 0.1958 |                              0.0378  0.0553 0.0651
  32      0.0048 |                      0.0445  0.0697 0.0749 |                              0.0101  0.0141 0.0230
```

![Log-log chart of the largest gap to the target against the number of hidden ReLU units m from 1 to 64. The hand-built interpolants fall as 1 over m squared. Trained networks of the same size end well above that line, for instance 0.014 against 0.0048 at m = 32 when the kinks start spread over the interval, and more when they start from PyTorch defaults.](images/error-against-units.svg)

*Hand-built interpolants against trained networks, on the same axes. The theorem says the units exist; training did not find them.*

What to notice:

- **From $m = 8$ on, the hand-built interpolant beat every trained network of its size.** At $m = 32$ its gap is 0.0048; the median trained network with spread starts reaches 0.0141, about three times worse, and from the default start 0.0697, about fifteen times worse. (At $m = 4$ the best trained network, 0.19, is slightly better than the interpolant, 0.21: a trained network does not have to pass through the points.)
- **The start matters a great deal.** With $m = 4$ from the default start every seed ends at a gap of 1.10 or worse, which is worse than a flat line at zero (a gap of 1.0): the wave was not fitted at all. A side check of those five runs found that at the start only 0 to 2 of the 4 units had their bend inside $[0, 1]$, that in every seed at least one unit was off on the whole interval, and that the bends hardly moved during training: a unit that is off has zero gradient, so gradient descent cannot bring it back. With bends spread over the interval the best seed reaches 0.19.
- **Existence is not search.** Each trained network is a member of the family the theorem is about. The theorem says a good one exists at every size; it is silent about whether the loss landscape lets gradient descent reach it.

### 1.5 One Change: Stack Layers

Width adds one bend per unit. **Depth** reuses bends. Take the **tent** function on $[0, 1]$,

$$g(x) = \begin{cases} 2x & 0 \le x \le \tfrac12 \\ 2(1 - x) & \tfrac12 \le x \le 1 \end{cases}, \qquad g(x) = 2\,\text{ReLU}(x) - 4\,\text{ReLU}\!\left(x - \tfrac12\right) \text{ for } x \in [0, 1],$$

which two units draw. It maps $[0, 1]$ onto $[0, 1]$, so its output can be fed to another copy of itself. Apply it twice and each of its two slopes is folded again: $g(g(x))$ has four straight pieces, $g^{(3)}$ has eight, and in general $g^{(k)}$ has $2^k$ pieces, zigzagging between 0 and 1. A network of $k$ layers with two units each computes it: layer $j$ takes the value $v$ from the layer below and returns $2\,\text{ReLU}(v) - 4\,\text{ReLU}(v - \tfrac12)$. That is $2k$ units, and the number of pieces doubles with every layer.

What would a **single** hidden layer need? Each unit has one bend, so a layer of $m$ units has at most $m$ bends and at most $m + 1$ straight pieces. To draw $2^k$ pieces it needs at least $2^k - 1$ units, and a direct construction shows that $2^k$ suffice: kinks at $j/2^k$, first weight $2^k$, then $\pm 2^{k+1}$ in turn. The program below builds both networks with exact fractions, checks every grid point against the tent iterated $k$ times, and counts the pieces from the values.

```python
"""Fold the tent function k times with k layers of two ReLU units and count the straight pieces."""
from fractions import Fraction

def relu(z):
    return z if z > 0 else Fraction(0)

def tent(x):
    # the triangle on [0, 1]: 2x up to 1/2, then 2(1 - x)
    return 2 * x if x < Fraction(1, 2) else 2 * (1 - x)

def deep_net(x, k):
    """k layers of two ReLU units each: unit a = relu(v), unit b = relu(v - 1/2), v -> 2a - 4b."""
    v = x
    for _ in range(k):
        a = relu(v)
        b = relu(v - Fraction(1, 2))
        v = 2 * a - 4 * b
    return v

def one_layer(x, k):
    """One hidden layer of 2^k units with kinks at j / 2^k: weights 2^k, then +-2^(k+1) in turn."""
    n = 2 ** k
    total = Fraction(0)
    for j in range(n):
        weight = n if j == 0 else (-2 * n if j % 2 == 1 else 2 * n)
        total += weight * relu(x - Fraction(j, n))
    return total

def pieces(values):
    """Number of straight pieces in a polyline sampled on an equally spaced grid."""
    steps = [values[i + 1] - values[i] for i in range(len(values) - 1)]
    return 1 + sum(1 for i in range(1, len(steps)) if steps[i] != steps[i - 1])

print(" k  deep units  pieces  one layer: at least  one layer: built with  both equal the tent iterated k times")
for k in range(1, 9):
    n = 2 ** (k + 1)
    grid = [Fraction(j, n) for j in range(n + 1)]
    values = [deep_net(x, k) for x in grid]
    same = True
    for x, v in zip(grid, values):
        t = x
        for _ in range(k):
            t = tent(t)
        same = same and (t == v) and (one_layer(x, k) == v)
    print(f"{k:2d}  {2 * k:10d}  {pieces(values):6d}  {2 ** k - 1:19d}  {2 ** k:21d}  {same}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
 k  deep units  pieces  one layer: at least  one layer: built with  both equal the tent iterated k times
 1           2       2                    1                      2  True
 2           4       4                    3                      4  True
 3           6       8                    7                      8  True
 4           8      16                   15                     16  True
 5          10      32                   31                     32  True
 6          12      64                   63                     64  True
 7          14     128                  127                    128  True
 8          16     256                  255                    256  True
```

![Left, the tent function composed once to four times: zigzags with 2, 4, 8 and 16 straight pieces. Right, on a logarithmic axis, the units needed: stacked layers of two units use 2k, 16 for k = 8, while a single hidden layer needs at least 2 to the k minus 1, 255 for k = 8, and 256 are enough.](images/tent-folds-and-units.svg)

*The tent folded $k$ times. Left: the function. Right: units needed, stacked against one layer.*

What to notice:

- **Both constructions are exact.** On every grid point both networks equal the tent iterated $k$ times (the last column), and the measured number of pieces is $2^k$.
- **At $k = 1$ and $k = 2$ the two are equal** (2 against 2, 4 against 4). Depth wins from $k = 3$ (6 units against 8) and by $k = 8$ it is 16 against 256: linear against exponential.
- **This is a constructed function.** Telgarsky's abstract extends the count from exact representation to approximation: networks of this kind "can not be approximated by networks with $\mathcal{O}(k)$ layers unless they are exponentially large". Nothing in it says that a function you care about has this shape.

### 1.6 Training on the Tent

The tent folded three times has eight pieces and is built exactly by 3 layers of 2 units: 6 units and 19 parameters. Can training find a network for it? The program below compares the hand-built network, a wide network (one layer of 80 units, 241 parameters) and two deep ones (3 layers of 8 units and 4 layers of 8 units), 5 seeds each.

```python
"""Train wide and deep ReLU networks on the tent folded three times and compare them with the hand-built network.
"""
import torch

torch.set_default_dtype(torch.float64)

def tent(x):
    return torch.where(x < 0.5, 2 * x, 2 * (1 - x))

def iterate(x, k):
    for _ in range(k):
        x = tent(x)
    return x

K = 3  # 2^3 = 8 straight pieces
x_train = torch.linspace(0, 1, 400).unsqueeze(1)
y_train = iterate(x_train, K)
x_test = torch.linspace(0, 1, 4001).unsqueeze(1)
y_test = iterate(x_test, K)

def mlp(width, depth):
    layers, size = [], 1
    for _ in range(depth):
        layers += [torch.nn.Linear(size, width), torch.nn.ReLU()]
        size = width
    layers.append(torch.nn.Linear(size, 1))
    return torch.nn.Sequential(*layers)

def count(net):
    return sum(p.numel() for p in net.parameters())

def train(width, depth, seed, steps=8000):
    torch.manual_seed(seed)
    net = mlp(width, depth)
    opt = torch.optim.Adam(net.parameters(), lr=0.01)
    sched = torch.optim.lr_scheduler.StepLR(opt, step_size=2500, gamma=0.3)
    for _ in range(steps):
        opt.zero_grad()
        loss = torch.mean((net(x_train) - y_train) ** 2)
        loss.backward()
        opt.step()
        sched.step()
    with torch.no_grad():
        return float(torch.mean((net(x_test) - y_test) ** 2))

# the hand-built network: 3 layers of 2 units, weights written down in the lesson
hand = torch.nn.Sequential(
    torch.nn.Linear(1, 2), torch.nn.ReLU(),
    torch.nn.Linear(2, 2), torch.nn.ReLU(),
    torch.nn.Linear(2, 2), torch.nn.ReLU(),
    torch.nn.Linear(2, 1))
with torch.no_grad():
    mix = torch.tensor([2.0, -4.0])        # v = 2a - 4b
    hand[0].weight.copy_(torch.tensor([[1.0], [1.0]]))
    hand[0].bias.copy_(torch.tensor([0.0, -0.5]))
    for i in (2, 4):
        hand[i].weight.copy_(torch.stack([mix, mix]))
        hand[i].bias.copy_(torch.tensor([0.0, -0.5]))
    hand[6].weight.copy_(mix.unsqueeze(0))
    hand[6].bias.zero_()
with torch.no_grad():
    hand_mse = float(torch.mean((hand(x_test) - y_test) ** 2))
print(f"target: the tent iterated {K} times ({2 ** K} straight pieces)")
print(f"hand-built, 3 layers of 2 units ({count(hand)} parameters): test MSE {hand_mse:.2e}")
print("trained from random starts, 5 seeds each (test MSE: best / median / worst)")
for label, width, depth in [("1 layer  x 80 units", 80, 1), ("3 layers x  8 units", 8, 3), ("4 layers x  8 units", 8, 4)]:
    net = mlp(width, depth)
    mses = sorted(train(width, depth, seed) for seed in range(5))
    print(f"{label}  {count(net):4d} params   {mses[0]:.2e} / {mses[2]:.2e} / {mses[4]:.2e}")
```

**Observed output (Python 3.13.14, PyTorch 2.16.0):**

```text
target: the tent iterated 3 times (8 straight pieces)
hand-built, 3 layers of 2 units (19 parameters): test MSE 0.00e+00
trained from random starts, 5 seeds each (test MSE: best / median / worst)
1 layer  x 80 units   241 params   4.96e-08 / 3.59e-07 / 2.86e-02
3 layers x  8 units   169 params   5.84e-02 / 7.69e-02 / 8.34e-02
4 layers x  8 units   241 params   5.24e-07 / 6.67e-02 / 8.34e-02
```

What to notice:

- **The hand-built network is exact** (mean squared error 0 on 4,001 test points), with 19 parameters.
- **The wide network found it**, in at least three of the five seeds (median 3.6e-07 with 241 parameters, one seed at 2.9e-02). A single hidden layer with 80 units has bends to spare for eight pieces, and training placed them.
- **The deep, narrow networks mostly did not.** The 3 by 8 network ended at 0.058 to 0.083 in all five seeds. The 4 by 8 network reached 5.2e-07 in its best seed, 0.067 in the median seed and 0.083 in the worst. The number 0.0834 is what a flat line at the mean scores: the target's variance, about $1/12$. The worst seeds learned nothing about the zigzag.
- **So the exponential saving is a statement about what a deep network can represent, not about what training finds.** This run does not show that depth is worse; it shows that a depth advantage in representation can disappear when you ask gradient descent to find the weights.

### 1.7 Try It: Width and Depth

<!-- play: nn-relu-bumps -->

The lab above is sections 1.2 and 1.5. **Width** mode: pick a target, move the slider and watch the broken line close in; the readout gives the units, the parameters, the number of pieces, the largest gap, and that gap times $m^2$. On the parabola the last cell stays at 0.250; on the sine wave it climbs to 4.9; on the narrow bump it is much larger (16 at $m = 32$), because that curve bends sharply and its second derivative is large. **Depth** mode folds the tent: move the slider to see the pieces double while the deep network grows by two units, and compare with the units a single hidden layer would need.

---

## 2. What the Approximation Theorems Say and Leave Out

The result of the opening is one of a family. Cybenko (1989) proved it for sigmoidal activations. In the same year Hornik, Stinchcombe and White published "Multilayer feedforward networks are universal approximators", and in 1991 Hornik published "Approximation capabilities of multilayer feedforward networks". Leshno, Lin, Pinkus and Schocken (1993) then gave the clean general statement in the title of their paper, "Multilayer feedforward networks with a nonpolynomial activation function can approximate any function": for a one-hidden-layer network, the activation has to be something other than a polynomial, and that is enough. In symbols: for any continuous $f$ on a compact set $K \subset \mathbb{R}^d$ and any $\varepsilon > 0$ there are $m$, weights $w_i$, biases $b_i$ and output weights $c_i$ with

$$\sup_{x \in K}\Bigl|\,f(x) - \sum_{i=1}^{m} c_i\,\sigma(w_i^T x + b_i)\Bigr| < \varepsilon$$

when $\sigma$ is, for example, a sigmoid, tanh or ReLU. Section 1.2 is the proof for ReLU on a line, with $m$ computed.

Three things the statement leaves out:

1. **The size.** $m$ is only said to exist. Section 1.3 showed what the construction costs, and the theorem does not say any construction can avoid it for a general function.
2. **The search.** The theorem says the weights exist, not that training finds them. In section 1.4 the hand-built network beat all the trained ones of the same size from $m = 8$ on.
3. **Generalisation.** The target is a function you know everywhere. With data you know it at a few points, and a network that interpolates them can be wildly wrong between them. The theorem is about the function, not about learning it from samples.

It also leaves out the domain. The result holds on a **compact** set (a bounded, closed region); outside it nothing is promised, and a ReLU network continues in a straight line. The interpolant of section 1.2 is flat to the left of its first point and continues with its last slope to the right.

**Why a polynomial activation fails.** If $\sigma(z) = z^2$, every unit $(w^Tx + b)^2$ is a polynomial of degree 2 in $x$, so the whole one-hidden-layer network is a polynomial of degree at most 2 however many units it has, and the polynomials of degree at most 2 are a small family. For $f(x) = |x|$ on $[-1, 1]$ the best such polynomial is $x^2 + \tfrac18$, which stays $\tfrac18$ away from $|x|$ at $x = 0$, at $x = \pm\tfrac12$ and at $x = \pm 1$, and no polynomial of degree 2 does better (Exercise 4). Stacking $L$ layers of squares raises the degree to at most $2^L$, so fixed depth also caps it: the family is never dense.

---

## 3. Counting Regions: Width Against Depth in Two Inputs

A ReLU network is piecewise linear: it cuts its input space into **linear regions**, on each of which it is one straight line, plane or hyperplane. The pieces of section 1 are the regions in one dimension. In two dimensions a hidden unit $\text{ReLU}(a x + b y + c)$ bends the surface along the line $ax + by + c = 0$, and a layer of $W$ units draws $W$ lines. The most regions $W$ lines in general position can cut the plane into is

$$1 + W + \binom{W}{2} = 22 \ \text{ for } W = 6, \qquad 79 \ \text{ for } W = 12,$$

and in $d$ dimensions $\sum_{j=0}^{d}\binom{W}{j}$, a polynomial in $W$ of degree $d$. Width adds regions polynomially. For deep networks, Montúfar, Pascanu, Cho and Bengio show in their abstract that "the compositional structure of these functions enables them to re-use pieces of computation exponentially often in terms of the network's depth": the tent of section 1.5 is the one-dimensional picture of that.

How many regions do **typical** networks have? The next program draws random networks with two inputs and counts the different on/off patterns of their units on a 1,200 by 1,200 grid over $[-6, 6]^2$, which is the number of regions found in that window.

```python
"""Count the linear regions of random ReLU networks with two inputs.
"""
import numpy as np

gx, gy = np.meshgrid(np.linspace(-6, 6, 1200), np.linspace(-6, 6, 1200))
pts = np.stack([gx.ravel(), gy.ravel()], axis=1)

def patterns(widths, seed):
    """How many different on/off patterns do the ReLU units show over the grid?"""
    r = np.random.default_rng(seed)
    h, sizes, codes = pts, 2, []
    for w in widths:
        W = r.normal(size=(sizes, w)); b = r.normal(size=w)
        z = h @ W + b
        codes.append(z > 0)
        h = np.maximum(z, 0)
        sizes = w
    code = np.concatenate(codes, axis=1)
    return len(np.unique(code, axis=0))

print("random ReLU networks with 2 inputs, regions found on a 1200 x 1200 grid over [-6, 6]^2")
for widths in ([6], [6, 6], [6, 6, 6], [12]):
    counts = [patterns(widths, s) for s in range(10)]
    print(f"hidden widths {str(widths):12s}  regions over 10 random nets: min {min(counts):3d}  max {max(counts):3d}")
print("one layer of 6 lines in general position: 1 + 6 + 15 =", 1 + 6 + 15)
print("one layer of 12 lines in general position: 1 + 12 + 66 =", 1 + 12 + 66)
```

**Observed output (Python 3.13.14, NumPy 2.5.5):**

```text
random ReLU networks with 2 inputs, regions found on a 1200 x 1200 grid over [-6, 6]^2
hidden widths [6]           regions over 10 random nets: min  16  max  22
hidden widths [6, 6]        regions over 10 random nets: min  49  max 101
hidden widths [6, 6, 6]     regions over 10 random nets: min  79  max 189
hidden widths [12]          regions over 10 random nets: min  60  max  74
one layer of 6 lines in general position: 1 + 6 + 15 = 22
one layer of 12 lines in general position: 1 + 12 + 66 = 79
```

What to notice:

- **One layer of 6 units found 16 to 22 regions**, and never more than the formula's 22. Some of the 6 random lines cross outside the window, and a grid can miss a very small region, so these counts are lower bounds on the true numbers; the upper end reached the maximum.
- **Two layers of 6 reached up to 101 regions, more than the 79 of one layer of 12** with the same 12 units. Depth can beat width here, but only in some networks: the smallest count was 49, fewer than the 60 of the weakest 12-wide network. With three layers of 6 the range is 79 to 189.
- **The growth is not exponential in random networks.** Hanin and Rolnick prove that for networks at initialisation "the average number of regions along any one-dimensional subspace grows linearly in the total number of neurons, far below the exponential upper bound", and they conclude that "the practical expressivity of neural networks is likely far below that of the theoretical maximum". The exponential counts are possible, as the tent shows, but they are built, not typical.

---

## 4. Wide or Deep on Real Data

The next program compares two networks for the handwritten digits (`sklearn.datasets.load_digits`: 1,797 images of 8 by 8 pixels, scaled to 0 to 1, split 70 percent to 30 percent, stratified): one hidden layer of 64 units (4,810 parameters) against three hidden layers of 32 units (4,522 parameters, 6 percent fewer). Both train for 60 epochs of Adam at learning rate 0.003 with batches of 64, five seeds each.

```python
"""Wide or deep at about the same number of parameters: the handwritten digits.
"""
import numpy as np
import torch
from sklearn.datasets import load_digits
from sklearn.model_selection import train_test_split

torch.set_default_dtype(torch.float64)
X, y = load_digits(return_X_y=True)
X = X / 16.0
Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.3, random_state=0, stratify=y)
Xtr, Xte = torch.tensor(Xtr), torch.tensor(Xte)
ytr, yte = torch.tensor(ytr), torch.tensor(yte)

def mlp(sizes):
    layers = []
    for a, b in zip(sizes[:-1], sizes[1:]):
        layers += [torch.nn.Linear(a, b), torch.nn.ReLU()]
    return torch.nn.Sequential(*layers[:-1])

def run(sizes, seed, epochs=60):
    torch.manual_seed(seed)
    net = mlp(sizes)
    opt = torch.optim.Adam(net.parameters(), lr=0.003)
    for _ in range(epochs):
        perm = torch.randperm(len(Xtr))
        for i in range(0, len(Xtr), 64):
            idx = perm[i:i + 64]
            opt.zero_grad()
            torch.nn.functional.cross_entropy(net(Xtr[idx]), ytr[idx]).backward()
            opt.step()
    with torch.no_grad():
        return float((net(Xte).argmax(1) == yte).double().mean())

shapes = {"wide:  64-64-10": [64, 64, 10], "deep:  64-32-32-32-10": [64, 32, 32, 32, 10]}
print(f"digits: {len(Xtr)} train, {len(Xte)} test, 60 epochs of Adam, 5 seeds each")
for name, sizes in shapes.items():
    n = sum(p.numel() for p in mlp(sizes).parameters())
    accs = [run(sizes, s) for s in range(5)]
    print(f"{name:22s} {n:5d} parameters  test accuracy: mean {np.mean(accs):.4f}  min {min(accs):.4f}  max {max(accs):.4f}")
```

**Observed output (Python 3.13.14, NumPy 2.5.5, scikit-learn 1.10, PyTorch 2.16.0):**

```text
digits: 1257 train, 540 test, 60 epochs of Adam, 5 seeds each
wide:  64-64-10         4810 parameters  test accuracy: mean 0.9756  min 0.9704  max 0.9796
deep:  64-32-32-32-10   4522 parameters  test accuracy: mean 0.9626  min 0.9537  max 0.9741
```

On this task **the wide, shallow network did better**: mean test accuracy 0.9756 against 0.9626, and even the worst wide seed (0.9704) is above the mean of the deep one. The sets of seeds overlap (the best deep seed, 0.9741, beats the worst wide one), so the claim is only that depth did not help here, at this size. That is not a contradiction of section 1.5, which is about specially built functions, and it is not a general claim that wide beats deep: for images, speech and text, deep architectures are what work, with convolutions, attention and residual connections doing the heavy lifting, and the theory says little about those.

One more result completes the picture of width. Lu, Pu, Wang, Hu and Wang show in their abstract that "width-$(n+4)$ ReLU networks, where $n$ is the input dimension, are universal approximators", and that "except for a measure zero set, all functions cannot be approximated by width-$n$ ReLU networks". So there is a phase transition in how narrow a deep network can be. For ten inputs, width 14 is enough in principle, with whatever depth it takes; again a statement about existence.

A second depth result, by Eldan and Shamir, shows there is a function expressible by a small 3-layer network that no 2-layer network can approximate to more than a constant accuracy unless its width is exponential in the dimension, and that "depth -- even if increased by 1 -- can be exponentially more valuable than width for standard feedforward neural networks". Like the tent, it is a statement about a specific function, here one that is roughly radial.

---

## 5. Hands-On Exercises and Independent Challenge

### Practical Exercises

1. **Units for a tolerance.** The gap of an $m$-piece interpolant is at most $\frac{h^2}{8}\max|f''|$ with $h = 1/m$. How many units does the construction of section 1.2 need for a gap of $10^{-4}$ on (a) $x^2$ and (b) $\sin(2\pi x)$? Check (b) against a run.
2. **Regions.** (a) What is the largest number of regions that 6 units, and 12 units, can cut the plane into? (b) Three lines through the origin: how many regions? (c) Using the numbers of section 3, can a network with 2 layers of 6 units have more regions than a network with one layer of 12? Does it always?
3. **Parity.** The parity of $n$ bits is 1 if the number of ones is odd. A textbook claim says a single hidden layer needs $2^{n-1}$ units. Build a one-hidden-layer ReLU network with $n$ units that computes it, and check it on all inputs.
4. **A polynomial activation.** A network with one hidden layer and $\sigma(z) = z^2$ has any number of units. What is the smallest largest-gap it can reach for $|x|$ on $[-1, 1]$, and why?
5. **Count the tent.** For $k = 10$ folds: how many pieces, how many units and parameters in the stacked network, how many units and parameters in the one-layer construction? At which $k$ does the stacked network first use fewer units?

<details><summary>Answers</summary>

1. (a) For $x^2$, $\max|f''| = 2$, so the gap is $\frac{2}{8m^2} = \frac{1}{4m^2}$ and $m = 50$ gives exactly $10^{-4}$ (a run on 20,001 points gives $1.0000 \times 10^{-4}$). (b) For the sine, $\max|f''| = (2\pi)^2 = 39.48$, so $m \ge \sqrt{39.48 / (8 \times 10^{-4})} = 222.1$, i.e. **$m = 223$**. A run on 20,001 points gives a gap of $9.92 \times 10^{-5}$ at $m = 223$ and $1.0013 \times 10^{-4}$ at $m = 222$: the bound is tight to the unit. With 3 numbers per unit that is **670** parameters ($3 \times 223 + 1$).
2. (a) $1 + 6 + 15 = $ **22** and $1 + 12 + 66 = $ **79**. (b) Three lines through one point: **6** regions (two lines make 4, and the third cuts each of the opposite pairs; in general position three lines would make 7). (c) Yes, it can: in section 3 two layers of 6 reached up to **101** regions against at most 79 for 12 units in one layer. No, not always: the smallest of the 10 random two-layer networks had 49 regions, fewer than the 60 of the weakest single layer of 12.
3. Parity depends only on the sum $s$ of the bits, and it is a zigzag in $s$: 0, 1, 0, 1, ... at $s = 0, 1, 2, 3, \dots$. A zigzag with $n + 1$ points needs $n$ bends, so $n$ units with bends at $s = 0, 1, \dots, n-1$ and output weights $1, -2, +2, -2, \dots$: $\text{ReLU}(s) - 2\,\text{ReLU}(s - 1) + 2\,\text{ReLU}(s - 2) - \dots$. Each unit is a ReLU of a linear function of the bits (input weights all 1, bias $-k$). The program below checks all $2^n$ inputs for $n = 2$ to 12 and prints `all correct: True` in every line.

```python
"""Parity of n bits with ONE hidden layer of n ReLU units, checked on every input.
"""
from itertools import product

def relu(z):
    return z if z > 0 else 0

def parity_net(bits):
    """One hidden layer of n ReLU units. Only the sum s of the bits matters.
    Unit k (k = 0..n-1) sees s - k and the output weights are 1, -2, +2, -2, ... so the
    network draws a zigzag through (0, 0), (1, 1), (2, 0), (3, 1), ..."""
    n = len(bits)
    s = sum(bits)
    out = 0
    for k in range(n):
        weight = 1 if k == 0 else (-2 if k % 2 == 1 else 2)
        out += weight * relu(s - k)
    return out

for n in range(2, 13):
    ok = all(parity_net(b) == sum(b) % 2 for b in product((0, 1), repeat=n))
    print(f"n = {n:2d}  hidden units = {n:2d}  inputs checked = {2 ** n:5d}  all correct: {ok}")
```

```text
n =  2  hidden units =  2  inputs checked =     4  all correct: True
n =  3  hidden units =  3  inputs checked =     8  all correct: True
n =  4  hidden units =  4  inputs checked =    16  all correct: True
n =  5  hidden units =  5  inputs checked =    32  all correct: True
n =  6  hidden units =  6  inputs checked =    64  all correct: True
n =  7  hidden units =  7  inputs checked =   128  all correct: True
n =  8  hidden units =  8  inputs checked =   256  all correct: True
n =  9  hidden units =  9  inputs checked =   512  all correct: True
n = 10  hidden units = 10  inputs checked =  1024  all correct: True
n = 11  hidden units = 11  inputs checked =  2048  all correct: True
n = 12  hidden units = 12  inputs checked =  4096  all correct: True
```

So one hidden layer needs **$n$** units, not $2^{n-1}$; the exponential bounds in the literature are for restricted models (for example threshold circuits of bounded depth or weights of limited size), not for one hidden layer of ReLU units with free weights. A 64-bit parity is 64 units.
4. Every unit $(w x + b)^2$ is a polynomial of degree at most 2, so whatever the number of units the output is $c_0 + c_1 x + c_2 x^2$. The best such polynomial for $|x|$ is $x^2 + \frac18$, with a gap of **0.125**: the gap $|x| - x^2 - \frac18$ equals $-\frac18, +\frac18, -\frac18, +\frac18, -\frac18$ at $x = 0, \pm\frac12, \pm 1$ (the pattern that marks the best polynomial). A linear program over a grid of 401 points gave the same polynomial, coefficients $(0.125, 0, 1)$. No amount of width gets below 0.125, which is why the theorems need a non-polynomial activation.
5. **1,024 pieces** ($2^{10}$). The stacked network has 10 layers of 2: **20 units**, $4 + 9 \times 6 + 3 = $ **61 parameters** (the first layer has $2 \times 1 + 2 = 4$, each further layer $2 \times 2 + 2 = 6$, the output $2 + 1 = 3$). One layer needs at least 1,023 units, and the construction uses **1,024** units and $3 \times 1024 + 1 = $ **3,073 parameters**: 50 times as many. The stacked network first uses fewer units at **$k = 3$** (6 against 8); at $k = 2$ both use 4.

</details>

### Independent Challenge

Build $g^{(2)}$, the tent folded twice (four pieces), with **one** hidden layer. (1) Give the units' bends and output weights. (2) Verify it numerically against two layers of two units. (3) Why does the lower bound of section 1.5 say "at least 3 units" while your construction uses 4, and could 3 do it?

<details><summary>Answer</summary>

1. Bends at $0, \tfrac14, \tfrac12, \tfrac34$. The slopes of the four pieces are $4, -4, 4, -4$, so the weights are $4$, then the changes of slope $-8, +8, -8$:
$$g^{(2)}(x) = 4\,\text{ReLU}(x) - 8\,\text{ReLU}(x - \tfrac14) + 8\,\text{ReLU}(x - \tfrac12) - 8\,\text{ReLU}(x - \tfrac34).$$
2. On 1,025 equally spaced points the largest difference from $g(g(x))$ is **0.0** (exact in floating point, since all numbers are multiples of powers of two). The same construction for $k = 3$ has 8 units with weights $8, -16, +16, -16, +16, -16, +16, -16$ and also matches exactly.
3. The bound counts bends only: a broken line with 4 pieces has 3 interior bends, and every unit supplies at most one, so at least 3 units are needed. The construction uses a 4th unit, with its bend at 0, to supply the starting slope 4, which none of the three interior units can give (each is flat to the left of its bend, as built here). Whether some cleverer choice of 3 units, for example with units that are flat on the right, could do it was **not** settled here; the lesson claims only the lower bound of 3 and the upper bound of 4.

</details>

---

## 6. Common Mistakes and Troubleshooting

| Mistake | What you see | Cause and fix |
| :--- | :--- | :--- |
| **"The universal approximation theorem says one layer is enough"** | A proposal for one huge hidden layer, say $50 \to 100{,}000 \to 1$ (5,200,001 parameters) | The theorem gives existence on a bounded domain, no size. Section 1.3: the construction needs a number of units that grows like $m^d$. Prefer architectures that match the structure of the data, and test by training |
| **Assuming the network the theorem promises can be trained** | A model that reaches a high loss, flat or stuck, however long it trains (the 4 by 8 tent networks stuck at 0.067 to 0.083) | Existence is not search. Change the start (spread the bends), the width, the optimiser or the architecture, and compare with a hand-built network on a toy |
| **Reading depth-separation theorems as typical behaviour** | Expecting exponential gains from every extra layer | The tent is constructed. Random networks have far fewer regions than the bound (section 3), and on the digits the wide network won |
| **Expecting depth to help on every task** | A 4-layer network no better than a 2-layer one | Compare at matched parameters, with several seeds (section 4). Depth earns its place on compositional data such as images, speech and text, not by default |
| **A polynomial activation** ($z^2$, a polynomial of degree 3) | The gap does not go to 0 however wide the layer | A network of polynomial units is a polynomial of bounded degree. Use a non-polynomial activation: ReLU, tanh, GELU |
| **Trusting a fit outside the data** | A ReLU network continues in a straight line beyond the training range | The theorems are for a compact set. Test on the range you will see in production, and do not extrapolate |
| **Comparing a wide and a deep network at equal depth or width but not equal size** | "The deeper one wins" with twice the parameters | Match the number of parameters (4,810 against 4,522 in section 4, and say so) |
| **Quoting "parity needs exponentially many units"** | An unchecked claim in a design doc | One hidden layer of $n$ ReLU units computes $n$-bit parity (Exercise 3). The exponential bounds apply to restricted models |

---

## 7. Operational Validation Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: A colleague says "by universal approximation, our model is expressive enough, so the training error must be a data problem". What do you answer?</strong></summary>

The theorem says a one-hidden-layer network with a non-polynomial activation exists that is close to the target on a bounded domain. Your model has a fixed size, and the theorem does not say that size is enough: section 1.2 needs 223 units for a gap of $10^{-4}$ on a single sine period, and section 1.3's construction needs exponentially many for a function of many inputs that couples them. Nor does it say gradient descent finds the weights: in section 1.4 every trained network of 8 to 32 units was worse than the hand-built one of the same size. High training error can come from size, from optimisation (learning rate, start), or from the data; the theorem rules out none of these.

</details>

<details><summary><strong>Checkpoint 2: Why does a one-hidden-layer ReLU network with $m$ units draw at most $m + 1$ pieces on a line, and why can $2k$ units in $k$ layers draw $2^k$?</strong></summary>

Each unit $\text{ReLU}(wx + b)$ is linear except at one point, $x = -b/w$, so a sum of $m$ of them has at most $m$ bends and $m + 1$ pieces. In a stack the second layer's input is the first layer's output, a function with bends of its own; each bend of the first layer is a place where the second layer's input crosses the second layer's own bend, so every piece is cut again. Pieces multiply from layer to layer, while units only add.

</details>

<details><summary><strong>Checkpoint 3: Random 12-unit networks in the plane had between 49 and 101 regions with two layers and between 60 and 74 with one. What do you conclude?</strong></summary>

That depth *can* give more regions for the same number of units (up to 101 found, against a one-layer maximum of 79), but not always: the ranges overlap, and the weakest two-layer network had fewer regions than the weakest one-layer network. The exponential growth of the theory needs weights chosen on purpose, like the tent's. Hanin and Rolnick's result for random networks (linear growth in the number of neurons along a line) agrees with this.

</details>

### Checkpoint Quiz

1. What does the universal approximation theorem guarantee, for which activations, and on what kind of set?
2. Name three things it does not say.
3. How many units does a one-hidden-layer ReLU network need to pass through $m + 1$ points on a line, and how does the error of the $m$-unit interpolant of $x^2$ on $[0, 1]$ fall as $m$ grows?
4. The tent function folded $k$ times: how many pieces, how many units in $k$ stacked layers of two, and what is the lower bound for one hidden layer?
5. On the digits, a wide and a deep network of about 4,800 parameters: which did better, and what does that say about the tent result?

<details><summary>Answers</summary>

1. That for any continuous function on a compact set and any tolerance, a one-hidden-layer network with a non-polynomial activation (sigmoid, tanh, ReLU, GELU) can get within the tolerance. Existence only.
2. How many units it takes, whether training can find them, and whether the network will generalise from samples. Also nothing outside the bounded domain.
3. $m$ units, with bends at the $m$ left points and output weights equal to the changes of slope. For $x^2$ the gap is exactly $1/(4m^2)$: it falls by a factor of 4 each time $m$ doubles.
4. $2^k$ pieces; $2k$ units; at least $2^k - 1$ units (one bend per unit), and $2^k$ units suffice.
5. The wide one (mean test accuracy 0.9756 against 0.9626, five seeds, with the ranges overlapping). The tent result is about what a deep network can represent, for a function built for the purpose; it does not say deep networks are better at every task, or that training finds the folded solution (section 1.6).

</details>

For more practice, take the full quiz set [Width, depth and what approximation theorems say](/practice/quiz/nn00-07-width-depth-and-approximation/) (16 questions).

---

## 8. Interview Practice

> [!interview]
> A teammate says a single hidden layer is enough because of the universal approximation theorem. Do you agree?

<details><summary>What a strong answer covers</summary>

- State what the theorem says: for a non-polynomial activation, a one-hidden-layer network can approximate any continuous function on a compact set to any accuracy. Existence only.
- Say what it leaves out: the size (a construction through $m$ pieces on a line needs $m$ units; in $d$ dimensions the same recipe needs about $m^d$), the search (trained networks were worse than hand-built ones of the same size) and generalisation.
- Give the other side honestly: a specific function (the tent folded $k$ times) needs $2^k - 1$ units in one layer and $2k$ stacked, so depth can be exponentially cheaper; and on the digits a wide network beat a deep one of similar size. Neither fact decides your problem.
- End with what you would do: compare at matched parameters, several seeds, and pick the architecture that matches the structure of the data.

</details>

> [!interview]
> Why is depth thought to be more efficient than width, and what evidence is there that it matters in practice?

<details><summary>What a strong answer covers</summary>

- Constructions: Telgarsky's tent family and Eldan and Shamir's radial function, where a small deep network cannot be matched by a shallow one without exponential size.
- Counting: linear regions. A layer of $W$ units gives at most $\sum_{j \le d}\binom{W}{j}$ regions, polynomial in $W$; stacked layers can multiply regions.
- The caveat: random and trained networks at the sizes in use have far fewer regions than the maximum (Hanin and Rolnick), and the exponential gap is for specially built functions.
- Practice: depth helps with compositional data (edges to parts to objects, phonemes to words), where each layer reuses the one below. That is an argument from structure and experience, not a theorem about all functions.

</details>

> [!interview]
> A tabular problem has 50 features and a colleague wants one hidden layer of 100,000 units. What do you ask?

<details><summary>What a strong answer covers</summary>

- The parameters: $50 \times 100{,}000 + 100{,}000 + 100{,}000 + 1 = 5{,}200{,}001$, for a problem that may have a few thousand rows. Ask how many training examples there are.
- What structure the target has: if it is close to a sum of one-feature effects or low-order interactions, a few hundred units or a gradient-boosted tree model is enough (section 1.3: $d \times 50$ units for a sum of $d$ terms).
- That the theorem is no argument for the size: the 100,000 comes from nowhere in it.
- A plan: start small, plot validation error against width and depth, and stop when more units do not help.

</details>

### Senior Drills: Counting Parameters and Pieces

### Drill 1: Matched Parameters

A $64 \to 64 \to 10$ network and a $64 \to 32 \to 32 \to 32 \to 10$ network: how many parameters does each have? Can you choose the hidden width of the first to match the second exactly?

<details><summary>Answer</summary>

The first: $64 \times 64 + 64 + 64 \times 10 + 10 = 4{,}096 + 64 + 650 = $ **4,810**. The second: $64 \times 32 + 32 = 2{,}080$, twice $32 \times 32 + 32 = 1{,}056$ (2,112), and $32 \times 10 + 10 = 330$: **4,522**. A one-hidden-layer network with $W$ units has $W(64 + 10 + 1) + 10 = 75W + 10$ parameters, so matching 4,522 needs $W = 60.16$: no whole number matches exactly. $W = 60$ gives 4,510 and $W = 61$ gives 4,585. State the sizes you used and do not claim they are equal.

</details>

### Drill 2: Where One Layer Runs Out

A one-hidden-layer ReLU network has 40 units. What is the largest $k$ for which the tent folded $k$ times can be built exactly by the construction of section 1.5, and how many units would the stacked network use for the smallest $k$ that one layer of 40 cannot reach?

<details><summary>Answer</summary>

The construction uses $2^k$ units, so $2^k \le 40$ gives $k \le 5$ (32 units). For $k = 6$ the lower bound $2^6 - 1 = 63$ exceeds 40, so 40 units cannot make 64 pieces, and the stacked network uses $2 \times 6 = $ **12** units.

</details>

---

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. Each one uses what this module taught.

- **[Interpolate a Curve With ReLU Units](/practice/code/nn00-07-relu-interpolant/):** the class of section 1.2: kinks, output weights as changes of slope, the number of pieces and the largest gap to a target.
- **[Fold the Tent With Stacked Layers](/practice/code/nn00-07-tent-network/):** `fold`, `deep_value` and a `piece_count` found from the function's own values, next to the units a single layer would need (section 1.5).
- **[Count the Regions of a ReLU Layer](/practice/code/nn00-07-layer-regions/):** the regions of one layer in the plane from the lines its units draw, with exact fractions and merged duplicates (section 3).

## Further Reading and Sources

- [Cybenko, "Approximation by superpositions of a sigmoidal function", *Mathematics of Control, Signals, and Systems* 2:303 to 314 (1989)](https://doi.org/10.1007/BF02551274): the opening result, quoted from its abstract on the publisher's page.
- [Hornik, Stinchcombe and White, "Multilayer feedforward networks are universal approximators", *Neural Networks* 2:359 to 366 (1989)](https://doi.org/10.1016/0893-6080(89)90020-8): the other classical paper (the record was confirmed through Crossref; the text is behind a paywall, so the lesson relies on its title).
- [Leshno, Lin, Pinkus and Schocken, "Multilayer feedforward networks with a nonpolynomial activation function can approximate any function", *Neural Networks* 6:861 to 867 (1993)](https://doi.org/10.1016/S0893-6080(05)80131-5): the non-polynomial condition of section 2 (record and title confirmed through Crossref).
- [Telgarsky, "Benefits of depth in neural networks" (2016)](https://arxiv.org/abs/1602.04485): the depth separation of sections 1.5 and 1.6, quoted from the abstract.
- [Eldan and Shamir, "The Power of Depth for Feedforward Neural Networks" (2016)](https://arxiv.org/abs/1512.03965): a function a small 3-layer network computes and no 2-layer network approximates without exponential width.
- [Montúfar, Pascanu, Cho and Bengio, "On the Number of Linear Regions of Deep Neural Networks" (2014)](https://arxiv.org/abs/1402.1869): the region count of section 3.
- [Hanin and Rolnick, "Complexity of Linear Regions in Deep Networks" (2019)](https://arxiv.org/abs/1901.09021): why typical networks are far below the exponential bound.
- [Lu, Pu, Wang, Hu and Wang, "The Expressive Power of Neural Networks: A View from the Width" (2017)](https://arxiv.org/abs/1709.02540): width $n + 4$ and the phase transition at width $n$.
- [`sklearn.datasets.load_digits`](https://scikit-learn.org/stable/modules/generated/sklearn.datasets.load_digits.html): the data of section 4.

## Cheat Sheet

> [!cheatsheet] Universal approximation, width and depth
> ### The moves
> - A ReLU hinge $\text{ReLU}(x - k)$ bends a line at $k$; a sum of $m$ hinges is a broken line with at most $m + 1$ pieces.
> - Through $m + 1$ points: $m$ units, output weights $s_0$ and the changes of slope $s_i - s_{i-1}$, bias $f(0)$; $3m + 1$ parameters.
> - Gap of the interpolant: at most $\frac{h^2}{8}\max|f''|$, so it falls like $1/m^2$.
> - Tent folded $k$ times: $2^k$ pieces from $2k$ stacked units; one layer needs at least $2^k - 1$ and $2^k$ suffice.
> - Hyperplanes in general position cut $d$-space into at most $\sum_{j \le d}\binom{W}{j}$ regions.
>
> ### Decide
> - Someone cites the universal approximation theorem for an architecture: ask for the size and the search; the theorem gives neither.
> - Choosing wide or deep: compare at matched parameters, five seeds, on your data; expect depth to matter for compositional inputs.
> - A function with additive structure ($\sum f_i(x_i)$) costs $d \times m$ units, not $m^d$.
> - A fit that is flat or stuck: spread the bends of the start (or change the optimiser) before adding units.
>
> ### Numbers worth remembering
> - $x^2$ with $m$ units: gap $1/(4m^2)$; 50 units give $10^{-4}$.
> - $\sin(2\pi x)$ within $10^{-4}$: 223 units, 670 parameters.
> - Region count, 2 inputs: 22 for 6 units, 79 for 12.
> - Parity of $n$ bits: $n$ ReLU units in one layer.
> - Digits, about 4,800 parameters: wide 0.9756, deep 0.9626 (mean of 5 seeds).
>
> ### Traps
> - "One layer is enough": existence, not size.
> - A network the theorem promises is not one training finds (trained tent nets stuck at 0.067 to 0.083).
> - A polynomial activation: the family is capped at fixed degree.
> - Exponential depth bounds are for constructed functions, random networks are far below them.
> - Comparing wide and deep at unequal parameter counts.
>
> ### Before you ship
> - [ ] The architecture is justified by a validation curve, not by a theorem.
> - [ ] Wide and deep variants were compared at matched parameters with several seeds.
> - [ ] The model is only trusted on the range of the training data.

## Next

Continue to **[Module 08: Micrograd, Building Autograd From Scratch](../08-micrograd-building-autograd-from-scratch/README.md)**, which turns the backward pass of module 06 into a small automatic-differentiation engine.

[← Previous Module](../06-backpropagation-step-by-step-derivation/README.md) | [Track Overview](../README.md) | [Next Module →](../08-micrograd-building-autograd-from-scratch/README.md)
