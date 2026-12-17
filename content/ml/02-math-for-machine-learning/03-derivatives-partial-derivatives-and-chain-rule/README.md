# Module 03: Derivatives, Partial Derivatives, and the Multivariable Chain Rule

> **Prerequisites:** [Track 02, Module 02: Eigenvalues, Eigenvectors, and SVD](../02-eigenvalues-eigenvectors-and-svd/README.md). Single-variable calculus, vector spaces, and matrix-vector operations.  
> **Estimated Time:** 110-130 minutes with the lab and the programs  
> **Target Audience:** Machine learning engineers, deep learning framework developers, and backend engineers writing custom autograd kernels, physics-informed neural network (PINN) loss functions, or optimization loops who require exact multivariable differentiation mechanics.

> [!TIP]
> **The Golden Rule of Differentiation:** A derivative is not a static formula or algebraic table lookup: it is the unique linear operator that locally approximates a non-linear function, and when composing functions in computational graphs, every path multiplies its local sensitivities while divergent paths sum their contributions. Never trust a hand-written gradient until it has been compared with two-sided central finite differences in double precision: a flipped sign still gives a finite, non-zero, correctly shaped gradient, and the only visible symptom is a loss that climbs (Build It Up and Section 3 show it).

---

## Why This Matters

Every neural network, gradient-boosted tree, and logistic regression model learns by descending the gradient of a scalar loss function. Frameworks such as PyTorch and JAX compute that gradient for you, but you still write custom backward passes (fused kernels, new losses, physics constraints), and a wrong gradient does not crash: it compiles, returns numbers of the right shape, and trains badly.

That is why the Stanford CS231n course notes on neural networks spend a whole section on the **gradient check**. Their advice, which this module reproduces on real data: compare with a relative error, not a difference; read a relative error above 1e-2 as "the gradient is probably wrong" and one of 1e-7 or below as "be happy"; use double precision, because they report relative errors falling "from 1e-2 to 1e-8 by switching to double precision" with a correct gradient; and do not assume smaller steps are better. The same notes warn about kinks: an SVM on CIFAR-10 contains up to 450,000 max(0, x) terms, so a finite difference may cross one.

Below, nothing is taken on trust. One real tumour from the Wisconsin breast cancer data gives a loss you can differentiate by hand; the chain rule, a short reverse-mode autograd and central differences all give the same three numbers; and then we plant a sign bug of our own (a bug we plant, not a reported incident) and watch a unit test that checks shape, finiteness and non-zero pass while the training loss climbs from 0.693 to 207.8.

---

## Build It Up: One Tumour, Three Ways to Get a Gradient

### By Hand: A Loss You Can Differentiate on Paper

Real data: tumour 0 of scikit-learn's `load_breast_cancer` (Wolberg, Street and Mangasarian, UCI): a malignant tumour with mean radius 17.99 and mean texture 10.38. Standardised over the 569 tumours and rounded, its two features are $x_1 = 1.10$ and $x_2 = -2.07$. A one-unit logistic model scores it with $z = w_1 x_1 + w_2 x_2 + b$, turns the score into a probability $p = \sigma(z) = 1/(1 + e^{-z})$ and pays the loss $L = -\ln p$ (the label is malignant, $y = 1$). Take $w_1 = 0.5$, $w_2 = -0.3$, $b = 0.1$.

On paper: find $z$, $p$ and $L$. Then find the slope of the loss at each node going backwards, $\partial L/\partial p$, $\partial L/\partial z$ (use $\sigma'(z) = p(1-p)$) and finally $\partial L/\partial w_1$, $\partial L/\partial w_2$ and $\partial L/\partial b$.

**Pause here.** Do it before you open the answer.

<details><summary>Check your answer</summary>

$z = 0.5 \cdot 1.10 + (-0.3)(-2.07) + 0.1 = 1.271$, so $p = \sigma(1.271) = 0.7809$ and $L = -\ln 0.7809 = 0.2473$. Going backwards: $\partial L/\partial p = -1/p$, times $p(1-p)$ gives $\partial L/\partial z = p - 1 = -0.2191$. Each weight's slope is that number times the input it multiplies: $\partial L/\partial w_1 = -0.2191 \cdot 1.10 = -0.2410$, $\partial L/\partial w_2 = -0.2191 \cdot (-2.07) = 0.4535$, $\partial L/\partial b = -0.2191 \cdot 1 = -0.2191$. The program below prints the same numbers. The sign of each weight's slope is the sign of $x$ times $(p - 1)$: raising $w_1$ raises $z$ for this tumour (since $x_1 > 0$) and lowers the loss, so the slope is negative.

</details>

### The Slow Way: Nudge Every Weight Twice

Without calculus you can still get a slope: nudge a weight up and down by a small $h$, rerun the model, and divide the change in loss by $2h$. That costs two full forward passes per weight. For a chain of $d$ layers with one weight each, a forward pass costs $d$ multiplications, so all the slopes cost $2d \cdot d$ multiplications, growing with the square of the depth. One forward and one backward pass cost about $2d$ in total. The program counts them.

### One Change at a Time: From Nudging to the Chain Rule to Autograd

Three changes turn the slow way into the real one, and the standard-library program below makes each in turn so you can run it here:

1. **Use a central difference, and pick $h$.** The forward difference $(L(w+h) - L(w))/h$ has error proportional to $h$; the central difference has error proportional to $h^2$ but both are spoiled by rounding when $h$ is tiny. The table shows both on this tumour.
2. **Replace the nudge with the chain rule.** Multiply the local slopes along the path from $L$ back to each weight: that is $(p - y) \cdot x$.
3. **Let a program do the multiplying.** A `Node` that remembers its parents and the local slopes to each, and a backward pass in reverse dependency order that adds each path's contribution, is a complete reverse-mode autograd for scalars.

Then the sign bug: the same chain rule with $y - p$ in place of $p - y$.

```python
"""One tumour, one logistic unit, three ways to get a gradient. Real data: tumour 0 of scikit-learn's breast cancer set (Wolberg, Street and
Mangasarian, UCI): mean radius 17.99 and mean texture 10.38, both standardised over the 569 tumours and rounded to 1.10 and -2.07; it is malignant (y = 1).
Standard library only."""
import math

X1, X2, Y = 1.10, -2.07, 1


def sigmoid(z):
    return 1 / (1 + math.exp(-z))


def loss(w1, w2, b):
    """Negative log-likelihood of the true label: -ln p when y = 1."""
    p = sigmoid(w1 * X1 + w2 * X2 + b)
    return -math.log(p) if Y == 1 else -math.log(1 - p)


def analytic(w1, w2, b):
    """The chain rule written out: dL/dw = dL/dp * dp/dz * dz/dw, and the first two factors collapse to p - y."""
    p = sigmoid(w1 * X1 + w2 * X2 + b)
    dz = p - Y
    return dz * X1, dz * X2, dz


print("== by hand: the numbers ==")
w1, w2, b = 0.5, -0.3, 0.1
z = w1 * X1 + w2 * X2 + b
p = sigmoid(z)
print(f"z = {w1}*{X1} + {w2}*{X2} + {b} = {z:.4f}")
print(f"p = sigmoid(z) = {p:.4f}, loss = -ln p = {-math.log(p):.4f}")
print(f"dL/dz = p - y = {p - Y:.4f}")
g = analytic(w1, w2, b)
print(f"dL/dw1 = {g[0]:.4f}, dL/dw2 = {g[1]:.4f}, dL/db = {g[2]:.4f}")

print()
print("== the slow way: count the multiplications ==")
# a chain f = tanh(w_d * ... tanh(w_1 * x)); every w is 0.9 and x is the tumour's standardised radius
def chain(ws, x, counter):
    for w in ws:
        x = math.tanh(w * x)
        counter[0] += 1  # one multiplication per layer
    return x


print(f"{'layers d':>9} {'central differences':>20} {'one backward pass':>18}")
for d in (2, 10, 50, 200):
    ws = [0.9] * d
    counter = [0]
    for i in range(d):
        for sign in (+1, -1):
            trial = list(ws)
            trial[i] += sign * 1e-5
            chain(trial, X1, counter)
    # reverse mode: one forward pass (d multiplications) and one backward pass (about d more)
    print(f"{d:9d} {counter[0]:20d} {2 * d:18d}")

print()
print("== one change: how big a step h? ==")
point = (0.5, -0.3, 0.1)
exact = analytic(*point)[0]
print(f"analytic dL/dw1 = {exact:.12f}")
print(f"{'h':>8} {'forward diff error':>20} {'central diff error':>20}")
for k in (1, 2, 3, 4, 5, 6, 8, 10, 12, 14):
    h = 10.0 ** -k
    fwd = (loss(point[0] + h, point[1], point[2]) - loss(*point)) / h
    ctr = (loss(point[0] + h, point[1], point[2]) - loss(point[0] - h, point[1], point[2])) / (2 * h)
    print(f"1e-{k:02d} {abs(fwd - exact):20.2e} {abs(ctr - exact):20.2e}")


def numeric(f, params, h=1e-5):
    out = []
    for i in range(len(params)):
        up = list(params); up[i] += h
        dn = list(params); dn[i] -= h
        out.append((f(*up) - f(*dn)) / (2 * h))
    return out


def rel_error(a, b):
    return max(abs(x - y) / max(abs(x), abs(y), 1e-12) for x, y in zip(a, b))


print()
print("== a tiny reverse-mode autograd gives the same numbers ==")
class Node:
    def __init__(self, value, parents=(), grads=()):
        self.value, self.parents, self.grads, self.grad = value, parents, grads, 0.0

    def __add__(self, o):
        o = o if isinstance(o, Node) else Node(o)
        return Node(self.value + o.value, (self, o), (1.0, 1.0))

    def __mul__(self, o):
        o = o if isinstance(o, Node) else Node(o)
        return Node(self.value * o.value, (self, o), (o.value, self.value))

    def sigmoid(self):
        s = sigmoid(self.value)
        return Node(s, (self,), (s * (1 - s),))

    def neglog(self):
        return Node(-math.log(self.value), (self,), (-1 / self.value,))

    def backward(self):
        order, seen = [], set()
        def visit(n):
            if id(n) not in seen:
                seen.add(id(n))
                for q in n.parents:
                    visit(q)
                order.append(n)
        visit(self)
        self.grad = 1.0
        for n in reversed(order):  # a node is finished before any of its parents
            for q, local in zip(n.parents, n.grads):
                q.grad += n.grad * local  # paths add up


W1, W2, B = Node(point[0]), Node(point[1]), Node(point[2])
out = (W1 * X1 + W2 * X2 + B).sigmoid().neglog()
out.backward()
auto = [W1.grad, W2.grad, B.grad]
by_rule = list(analytic(*point))
by_diff = numeric(loss, list(point))
print(f"chain rule     : {by_rule[0]:.6f} {by_rule[1]:.6f} {by_rule[2]:.6f}")
print(f"autograd       : {auto[0]:.6f} {auto[1]:.6f} {auto[2]:.6f}")
print(f"central diff   : {by_diff[0]:.6f} {by_diff[1]:.6f} {by_diff[2]:.6f}")
print(f"relative error, chain rule vs central difference: {rel_error(by_rule, by_diff):.1e}")

print()
print("== a planted bug: the sign of p - y flipped ==")
def buggy(w1, w2, b):
    p = sigmoid(w1 * X1 + w2 * X2 + b)
    dz = Y - p  # the wrong way round
    return dz * X1, dz * X2, dz


bad = buggy(*point)
print(f"buggy gradient : {bad[0]:.6f} {bad[1]:.6f} {bad[2]:.6f}")
print(f"all finite: {all(math.isfinite(v) for v in bad)}; right length: {len(bad) == 3}; any nonzero: {any(v != 0 for v in bad)}")
print(f"relative error against central difference: {rel_error(bad, by_diff):.2f}")
params = list(point)
for name, fn in (("correct", analytic), ("buggy", buggy)):
    q = list(point)
    for step in range(1, 51):
        gr = fn(*q)
        q = [v - 0.5 * g for v, g in zip(q, gr)]
        if step in (1, 10, 50):
            print(f"{name:8s} after {step:2d} steps of 0.5: loss {loss(*q):.4f}")
```

Observed output:

```text
== by hand: the numbers ==
z = 0.5*1.1 + -0.3*-2.07 + 0.1 = 1.2710
p = sigmoid(z) = 0.7809, loss = -ln p = 0.2473
dL/dz = p - y = -0.2191
dL/dw1 = -0.2410, dL/dw2 = 0.4535, dL/db = -0.2191

== the slow way: count the multiplications ==
 layers d  central differences  one backward pass
        2                    8                  4
       10                  200                 20
       50                 5000                100
      200                80000                400

== one change: how big a step h? ==
analytic dL/dw1 = -0.240994728301
       h   forward diff error   central diff error
1e-01             1.01e-02             2.13e-04
1e-02             1.03e-03             2.13e-06
1e-03             1.03e-04             2.13e-08
1e-04             1.04e-05             2.13e-10
1e-05             1.04e-06             7.96e-12
1e-06             1.04e-07             3.85e-11
1e-08             2.08e-08             5.51e-09
1e-10             1.67e-06             8.37e-07
1e-12             2.08e-05             6.94e-06
1e-14             4.79e-04             1.87e-03

== a tiny reverse-mode autograd gives the same numbers ==
chain rule     : -0.240995 0.453508 -0.219086
autograd       : -0.240995 0.453508 -0.219086
central diff   : -0.240995 0.453508 -0.219086
relative error, chain rule vs central difference: 4.0e-11

== a planted bug: the sign of p - y flipped ==
buggy gradient : 0.240995 -0.453508 0.219086
all finite: True; right length: True; any nonzero: True
relative error against central difference: 2.00
correct  after  1 steps of 0.5: loss 0.1290
correct  after 10 steps of 0.5: loss 0.0263
correct  after 50 steps of 0.5: loss 0.0059
buggy    after  1 steps of 0.5: loss 0.4520
buggy    after 10 steps of 0.5: loss 25.2577
buggy    after 50 steps of 0.5: loss 155.1557
```

What to read in it. The by-hand numbers (z 1.2710, p 0.7809, loss 0.2473, slopes -0.2410, 0.4535, -0.2191) are what you computed. The cost table: at 200 layers central differences take 80,000 multiplications against 400. The step-size table: the central difference is best at 1e-5 (error 8e-12), and at 1e-14 it is worse (1.9e-3) than at 1e-1 (2.1e-4). The chain rule, the autograd and the central differences agree to 6 decimals, with a relative error of 4.0e-11. The planted bug returns three finite, non-zero numbers of the right count, so a test that asserts exactly that passes; its relative error against the central difference is 2.00 (every entry has the opposite sign), and 50 steps of 0.5 raise the loss from 0.2473 to 155.2 where the correct gradient lowers it to 0.0059.

### Try It: Move the Weights, Plant the Bug

The chart shows the loss of this one tumour as the first weight moves, with the other two held where you set them. The solid line is the true tangent from central differences. The tables list every node's value and slope and the chain rule next to the central difference. Tick the box to flip the sign of the slope at $z$: the three weight slopes flip too, the dashed line shows the tangent the buggy gradient claims, and "Take 10 steps" shows what descent then does.

<!-- play: m2-chain-rule-lab -->

Things to try:

- **Start values (w1 = 0.5, w2 = -0.3, b = 0.1).** z = 1.2710, p = 0.7809, loss 0.2473; the slopes are -0.2410, 0.4535 and -0.2191 and the largest relative error is about 4e-11. Ten steps of 0.5 take the loss to 0.0263.
- **Tick the bug.** The slopes change sign and the largest relative error becomes 2.00 ("probably wrong"). Ten steps now take the loss to 25.2577.
- **All weights zero.** p = 0.5, loss 0.6931, dL/dz = -0.5000; ten steps give 0.0278 with the right gradient and 30.2722 with the bug.
- **Weights (-2, 0, 0).** The model is confident and wrong: p = 0.0998, loss 2.3051, dL/dz = -0.9002, and the slope of the loss against w1 is -0.9903. A confidently wrong tumour has a steep slope.
- **Weights (2, -2, 1).** z = 7.34, p = 0.9994, loss 0.0006, every slope near 1e-3: the sigmoid is saturated. Ten steps with the bug move the loss only from 0.0006 to 0.0007, so when a unit is saturated, a sign bug hides for a long time even though the check, with a relative error of 2, still catches it.

---

## 1. Architectural Mental Model

To understand multivariable calculus, we must move past high-school heuristics of "derivatives as slopes" and adopt the modern geometric view: **a derivative is the best local linear approximation of a function**.

**Part 1: Forward Computational Graph (Binary Logistic Loss)**

```mermaid
flowchart TD
    W1["w1"] --> Z["Linear: z = w1*x1 + w2*x2 + b"]
    X1["x1"] --> Z
    W2["w2"] --> Z
    X2["x2"] --> Z
    B["b"] --> Z
    Z -->|"Forward"| Sig["Sigmoid: a = sigma(z)"]
    Sig -->|"Forward"| Loss["BCE Loss:<br/>L = -[y log(a) + (1-y) log(1-a)]"]
    Y["y (label)"] --> Loss
```

**Part 2: Reverse-Mode Sensitivity Flow (Backpropagation)**

```mermaid
flowchart TD
    Loss["BCE Loss: L"] -->|"dL/da = (a - y) / (a(1-a))"| GradSig["Adjoint at Activation"]
    GradSig -->|"dL/dz = (dL/da)(da/dz) = a - y"| GradZ["Adjoint at Linear Node"]
    GradZ -->|"dL/dw1 = (dL/dz) * x1"| GradW1["Grad w1"]
    GradZ -->|"dL/dw2 = (dL/dz) * x2"| GradW2["Grad w2"]
    GradZ -->|"dL/db = (dL/dz) * 1"| GradB["Grad b"]
```

### The Derivative as a Local Linear Map

For a single-variable function $f: \mathbb{R} \to \mathbb{R}$, Taylor's theorem states:

$$f(x + \Delta x) = f(x) + f'(x) \Delta x + \mathcal{O}(\Delta x^2)$$

The scalar $f'(x)$ is the linear multiplier that maps an input perturbation $\Delta x$ to the predicted output perturbation $\Delta y$.

For a multivariable function $f: \mathbb{R}^n \to \mathbb{R}$, an input perturbation is a displacement vector $\Delta \mathbf{x} \in \mathbb{R}^n$. The local linear approximation becomes:

$$f(\mathbf{x} + \Delta \mathbf{x}) \approx f(\mathbf{x}) + \nabla f(\mathbf{x})^\top \Delta \mathbf{x}$$

where $\nabla f(\mathbf{x})$ is the **gradient vector**, packing all first-order partial derivatives into a single linear functional.

```
       3D Surface z = f(x, y)                       Local Linear Approximation (Tangent Plane)
               ^                                                   ^
             /   \                                               /   \
            /     \                                      -------+-----+-------  Tangent Plane:
           /   *   \                                            |  *  |         z = f(x0) + grad^T (x - x0)
          /  /   \  \                                           \     /
         +-----------+                                           +---+
```

### Partial Derivatives: Slicing Along Coordinate Axes

When we compute the partial derivative $\frac{\partial f}{\partial x_1}(\mathbf{x})$, we freeze all other coordinates ($x_2, x_3, \dots, x_n$) as immutable constants and measure the rate of change solely along the axis of $x_1$.
Geometrically, this corresponds to slicing the multidimensional surface with a two-dimensional vertical plane parallel to the $x_1$ axis and measuring the slope of the resulting cross-sectional curve.

However, moving strictly along coordinate axes is an arbitrary restriction. What if we move along an arbitrary diagonal direction? This leads directly to the **directional derivative**.

### Directional Derivatives & The Direction of Steepest Ascent

Let $\mathbf{u} \in \mathbb{R}^n$ be any unit vector ($\|\mathbf{u}\|_2 = 1$). The directional derivative $D_{\mathbf{u}} f(\mathbf{x})$ measures the instantaneous rate of change of $f$ when moving in the exact direction of $\mathbf{u}$.

As we will prove in Section 2, the directional derivative is the dot product of the gradient with the direction vector:

$$D_{\mathbf{u}} f(\mathbf{x}) = \nabla f(\mathbf{x})^\top \mathbf{u}$$

By the Cauchy-Schwarz inequality, this dot product is maximized when $\mathbf{u}$ is aligned with $\nabla f(\mathbf{x})$. This single geometric relation proves why **the gradient vector points in the direction of steepest ascent**, and why gradient descent must step in the direction of $-\nabla f(\mathbf{x})$ to achieve maximum local loss reduction.

### The Computation Graph DAG & The Path Summation Rule

In complex systems (such as deep neural networks), functions are composed of hundreds of elementary mathematical operations. We represent these compositions as a **Directed Acyclic Graph (DAG)**:
- **Nodes** represent variables (inputs, parameters, intermediate activations, or loss).
- **Edges** represent elementary mathematical dependencies ($+, \times, \exp, \log, \sin$).

#### The Fundamental Chain Rule on DAGs
If an input parameter $w$ influences the final scalar loss $L$ through multiple distinct pathways in the graph, the total sensitivity $\frac{\partial L}{\partial w}$ obeys the **Path Summation Rule**:

$$\frac{\partial L}{\partial w} = \sum_{p \in \text{Paths}(w \to L)} \prod_{(u, v) \in p} \frac{\partial v}{\partial u}$$

To compute the total derivative:
1. **Along any single path:** Multiply all the local partial derivatives on the edges of that path.
2. **Across multiple branching paths:** Sum the contributions of all distinct paths.

```
                     +--> [ Node u1 ] --(du1/dx)--> [ Node v1 ] --+
                     |                                            |
    [ Input x ] -----+                                            +-----> [ Output L ]
                     |                                            |
                     +--> [ Node u2 ] --(du2/dx)--> [ Node v2 ] --+

    dL/dx = (Path 1: dL/dv1 * dv1/du1 * du1/dx) + (Path 2: dL/dv2 * dv2/du2 * du2/dx)
```

---

## 2. Mathematical Foundation & Geometric Intuition

### 2.1 Single-Variable Limits and Finite Difference Truncation

The mathematical definition of the derivative of $f: \mathbb{R} \to \mathbb{R}$ at point $x$ is:

$$f'(x) = \lim_{h \to 0} \frac{f(x + h) - f(x)}{h}$$

In practical computation on digital computers, we cannot take $h \to 0$ infinitely because of floating-point roundoff error. We must approximate the limit using a small, finite step size $h$.

#### 1. Forward Difference Quotient (First-Order Error)
$$f_{\text{fwd}}'(x) = \frac{f(x + h) - f(x)}{h}$$

Using Taylor's series expansion:

$$f(x + h) = f(x) + h f'(x) + \frac{h^2}{2} f''(x) + \mathcal{O}(h^3)$$

Substituting into the forward difference formula:

$$\frac{f(x + h) - f(x)}{h} = \frac{h f'(x) + \frac{h^2}{2} f''(x) + \mathcal{O}(h^3)}{h} = f'(x) + \frac{h}{2} f''(x) + \mathcal{O}(h^2)$$

The truncation error is:

$$\text{Error}_{\text{fwd}} = \left| \frac{f(x + h) - f(x)}{h} - f'(x) \right| = \mathcal{O}(h)$$

The error shrinks only linearly with $h$. If $h = 10^{-4}$, the truncation error is on the order of $10^{-4}$ (only 4 digits of accuracy).

#### 2. Central Difference Quotient (Second-Order Error)
$$f_{\text{central}}'(x) = \frac{f(x + h) - f(x - h)}{2h}$$

Expand both $f(x + h)$ and $f(x - h)$ to third order:

$$f(x + h) = f(x) + h f'(x) + \frac{h^2}{2} f''(x) + \frac{h^3}{6} f'''(x) + \mathcal{O}(h^4)$$

$$f(x - h) = f(x) - h f'(x) + \frac{h^2}{2} f''(x) - \frac{h^3}{6} f'''(x) + \mathcal{O}(h^4)$$

Subtracting the two equations cancels both $f(x)$ and the second-order term $\frac{h^2}{2} f''(x)$:

$$f(x + h) - f(x - h) = 2h f'(x) + \frac{h^3}{3} f'''(x) + \mathcal{O}(h^5)$$

Dividing by $2h$:

$$\frac{f(x + h) - f(x - h)}{2h} = f'(x) + \frac{h^2}{6} f'''(x) + \mathcal{O}(h^4)$$

The truncation error is:

$$\text{Error}_{\text{central}} = \mathcal{O}(h^2)$$

The error shrinks quadratically with $h$! If $h = 10^{-5}$, the truncation error is $\mathcal{O}(10^{-10})$, yielding 10 digits of precision. This is why **all production numerical gradient checkers strictly use two-sided central differences**.

#### The Truncation vs. Roundoff Tradeoff
Why not choose $h = 10^{-20}$? In IEEE 754 floating-point arithmetic, if $h$ is smaller than machine epsilon $\epsilon_{\text{mach}} \approx 10^{-16}$, then $(x + h)$ and $(x - h)$ round to identical floating-point representations ($x + h = x$). The subtraction $f(x+h) - f(x-h)$ suffers from **catastrophic cancellation**, resulting in `0.0 / (2 * h) = 0.0`.

The total numerical error combines truncation error and floating-point roundoff:

$$\text{Total Error}(h) \approx \frac{h^2}{6} |f'''(x)| + \frac{\epsilon_{\text{mach}}}{h}$$

Setting the derivative of total error with respect to $h$ to zero gives the optimal step size for central differences:

$$h^* \approx \sqrt[3]{\epsilon_{\text{mach}}} \approx (10^{-16})^{1/3} \approx 10^{-5} \text{ to } 10^{-6}$$

### 2.2 Partial Derivatives & Total Differentials

Let $f: \mathbb{R}^n \to \mathbb{R}$ be a scalar field. The partial derivative with respect to coordinate $x_i$ is defined formally as:

$$\frac{\partial f}{\partial x_i}(\mathbf{x}) = \lim_{h \to 0} \frac{f(\mathbf{x} + h \mathbf{e}_i) - f(\mathbf{x})}{h}$$

where $\mathbf{e}_i = [0, \dots, 0, 1, 0, \dots, 0]^\top$ is the standard basis unit vector with 1 in the $i$-th position.

The **total differential** $df$ represents the infinitesimal change in the function value induced by simultaneous infinitesimal perturbations across all coordinates $d\mathbf{x} = [dx_1, dx_2, \dots, dx_n]^\top$:

$$df = \sum_{i=1}^n \frac{\partial f}{\partial x_i} dx_i = \begin{bmatrix} \frac{\partial f}{\partial x_1} & \frac{\partial f}{\partial x_2} & \dots & \frac{\partial f}{\partial x_n} \end{bmatrix} \begin{bmatrix} dx_1 \\ dx_2 \\ \vdots \\ dx_n \end{bmatrix} = \nabla f(\mathbf{x})^\top d\mathbf{x}$$

### 2.3 Directional Derivatives: Formal Derivation

Let $\mathbf{u} \in \mathbb{R}^n$ be a unit vector ($\|\mathbf{u}\|_2 = 1$). The directional derivative of $f$ at point $\mathbf{x}$ in the direction of $\mathbf{u}$ is:

$$D_{\mathbf{u}} f(\mathbf{x}) = \lim_{h \to 0} \frac{f(\mathbf{x} + h \mathbf{u}) - f(\mathbf{x})}{h}$$

#### Proof that $D_{\mathbf{u}} f(\mathbf{x}) = \nabla f(\mathbf{x})^\top \mathbf{u}$
Define a single-variable auxiliary function $g(t) = f(\mathbf{x} + t \mathbf{u})$ for $t \in \mathbb{R}$.
Notice that:

$$g'(0) = \lim_{t \to 0} \frac{g(t) - g(0)}{t} = \lim_{t \to 0} \frac{f(\mathbf{x} + t \mathbf{u}) - f(\mathbf{x})}{t} = D_{\mathbf{u}} f(\mathbf{x})$$

Now, write $\mathbf{z}(t) = \mathbf{x} + t \mathbf{u}$. In coordinate form, $z_i(t) = x_i + t u_i$.
Applying the multivariable chain rule to $g(t) = f(\mathbf{z}(t))$:

$$g'(t) = \sum_{i=1}^n \frac{\partial f}{\partial z_i} \frac{dz_i}{dt}$$

Since $z_i(t) = x_i + t u_i$, we have $\frac{dz_i}{dt} = u_i$. Evaluating at $t = 0$ where $\mathbf{z}(0) = \mathbf{x}$:

$$g'(0) = \sum_{i=1}^n \frac{\partial f}{\partial x_i}(\mathbf{x}) \cdot u_i = \nabla f(\mathbf{x})^\top \mathbf{u} \quad \blacksquare$$

#### Derivation of the Steepest Ascent Direction
By the geometric property of the dot product:

$$D_{\mathbf{u}} f(\mathbf{x}) = \nabla f(\mathbf{x})^\top \mathbf{u} = \|\nabla f(\mathbf{x})\|_2 \|\mathbf{u}\|_2 \cos \theta = \|\nabla f(\mathbf{x})\|_2 \cos \theta$$

where $\theta$ is the angle between $\nabla f(\mathbf{x})$ and direction $\mathbf{u}$.
Since $\cos \theta \le 1$:
- The directional derivative achieves its maximum value $+\|\nabla f(\mathbf{x})\|_2$ when $\theta = 0^\circ$ ($\cos \theta = 1$). This occurs when $\mathbf{u}$ points in the exact direction of the gradient:
  $$\mathbf{u}_{\text{ascent}} = \frac{\nabla f(\mathbf{x})}{\|\nabla f(\mathbf{x})\|_2}$$
- The directional derivative achieves its minimum value $-\|\nabla f(\mathbf{x})\|_2$ when $\theta = 180^\circ$ ($\cos \theta = -1$). This occurs when $\mathbf{u}$ points in the opposite direction:
  $$\mathbf{u}_{\text{descent}} = -\frac{\nabla f(\mathbf{x})}{\|\nabla f(\mathbf{x})\|_2}$$

### 2.4 The Multivariable Chain Rule

Let $\mathbf{y} = g(\mathbf{x})$ be a differentiable map from $\mathbb{R}^n \to \mathbb{R}^m$, and let $z = f(\mathbf{y})$ be a differentiable scalar function from $\mathbb{R}^m \to \mathbb{R}$.

The composite function is $h(\mathbf{x}) = (f \circ g)(\mathbf{x}) = f(g(\mathbf{x}))$.

To compute how a change in input coordinate $x_j$ affects the scalar output $z$, we apply the chain rule across all $m$ intermediate variables $y_1, y_2, \dots, y_m$:

$$\frac{\partial z}{\partial x_j} = \sum_{i=1}^m \frac{\partial z}{\partial y_i} \frac{\partial y_i}{\partial x_j}$$

In matrix-vector notation, this is a vector-Jacobian product:

$$\nabla_{\mathbf{x}} z = J_g(\mathbf{x})^\top \nabla_{\mathbf{y}} z$$

where $J_g(\mathbf{x}) \in \mathbb{R}^{m \times n}$ is the Jacobian matrix whose $(i, j)$-th entry is $\frac{\partial y_i}{\partial x_j}$.

### 2.5 Forward-Mode vs. Reverse-Mode Automatic Differentiation

Consider a composite computation evaluating a function $f: \mathbb{R}^n \to \mathbb{R}^m$ through a sequence of intermediate variables:

$$\mathbf{x} \to \mathbf{v}_1 \to \mathbf{v}_2 \to \dots \to \mathbf{v}_K \to \mathbf{y}$$

Let $J_k$ be the Jacobian matrix representing the local derivative of step $k$: $J_k = \frac{\partial \mathbf{v}_k}{\partial \mathbf{v}_{k-1}}$. The total Jacobian of the pipeline is the matrix product:

$$J = J_K \cdot J_{K-1} \cdots J_2 \cdot J_1$$

Matrix multiplication is associative: $(A \cdot B) \cdot C = A \cdot (B \cdot C)$. The grouping we choose dictates the computational cost:

#### 1. Forward-Mode (Tangent Mode)
Evaluate products from right to left:

$$J \cdot \mathbf{v} = J_K \cdot \left( J_{K-1} \cdot \left( \cdots (J_1 \cdot \mathbf{v}) \right) \right)$$

Each intermediate product is a **matrix-vector product** ($J_k \cdot \mathbf{t}$), costing $\mathcal{O}(\text{dim})$.
- Computes one column of the total Jacobian per pass.
- To compute the full Jacobian for $n$ inputs requires $n$ separate forward passes.
- **Optimal when:** Number of inputs $n \ll$ Number of outputs $m$ (e.g., parametric curves $f: \mathbb{R} \to \mathbb{R}^{1000}$).

#### 2. Reverse-Mode (Adjoint Mode / Backpropagation)
Evaluate products from left to right:

$$\mathbf{w}^\top \cdot J = \left( \left( (\mathbf{w}^\top \cdot J_K) \cdot J_{K-1} \right) \cdots \right) \cdot J_1$$

Each intermediate product is a **vector-matrix product** ($\bar{\mathbf{v}}^\top \cdot J_k$).
- Computes one row of the total Jacobian per pass.
- To compute the full gradient of a scalar loss function ($m = 1$), reverse-mode requires **exactly one backward pass**, regardless of whether $n = 10$ or $n = 175,000,000,000$ parameters!
- **Optimal when:** Number of outputs $m \ll$ Number of inputs $n$ (the universal setting of Machine Learning loss functions).

---

## 3. Real Case Study: What a Gradient Check Catches, Following the CS231n Notes

The Stanford CS231n notes on gradient checking are a documented, practical record of what goes wrong with hand-written gradients. Four of their points are testable, and this section tests them on the 569 tumours of the breast cancer data (a logistic regression with 30 standardised features and a bias, so 31 parameters).

| The note says | What we measured (Workflow 1) |
| :--- | :--- |
| Compare with a relative error, $\lvert f'_a - f'_n \rvert / \max(\lvert f'_a \rvert, \lvert f'_n \rvert)$; above 1e-2 usually means the gradient is wrong | Correct gradient, float64, $h = 10^{-5}$: largest relative error 3.0e-10 over 31 parameters. Sign flipped: 2.00 |
| Use double precision; single precision can give errors "as high as 1e-2" with a correct gradient | Same correct gradient in float32: 7.4e-05 at $h = 10^{-2}$, 6.8e-04 at $h = 10^{-3}$ and 1.2e-01 at $h = 10^{-5}$ |
| Smaller $h$ is not always better | Build It Up table: the central difference is best at $h = 10^{-5}$ and worse at every smaller step |
| Check at a characteristic point, not only at initialisation | A saturated unit hides a sign bug for a long time (last item of the lab) |

### What the Planted Bug Looked Like

The bug is the one a person makes when rederiving $\partial L/\partial z$ by hand: $y - p$ where it should be $p - y$. We planted it ourselves; it is not a reported incident. Against the 31-parameter model its gradient was finite, had the right length and a non-zero norm (1.6950, the same as the correct gradient's 1.6950, since only the sign differs), so tests of those three properties pass. Gradient descent with step 0.5 from zero weights took the correct version to a loss of 0.0793 in 50 steps and the flipped version to 207.8: no exception, no NaN.

![Training loss with the correct gradient and with its sign flipped](images/flipped-sign-training.svg)

The check that catches it takes 62 loss evaluations of 569 rows, once, before training. The figure shows why nothing short of comparing the numbers catches it: both versions have the same length and the same norm.

![Hand-written gradient against central differences for a correct and a sign-flipped implementation](images/gradient-agreement.svg)

### What to Take From It

- A gradient check compares numbers; checks of shape, finiteness and non-zero cannot see a sign.
- Run it in float64, at a step near $10^{-5}$ (see Exercise 3 for the best step in each precision), on a few data points, after a short burn-in rather than at zero weights.
- A saturated or kinked unit makes the check harder to read: the CS231n notes' example is a max(0, x) term where $f(x+h)$ and $f(x-h)$ fall on two sides of the kink.

---

## 4. Hands-On Verification Workflows (Python 3.13 + NumPy)

The programs in this module's Build It Up use the standard library so they run in the page. The workflows below need NumPy and scikit-learn, which do not run in the page yet, so each shows the output that was captured when the program ran.

### Workflow 1: A Gradient Check on 569 Real Tumours

```python
"""A gradient check on real data: logistic regression on the 569 tumours of scikit-learn's breast cancer set, 30 standardised features.
Needs numpy and scikit-learn. The loss is the mean log loss, the parameters are 30 weights and a bias."""
import numpy as np
from scipy.special import expit
from sklearn.datasets import load_breast_cancer
from sklearn.linear_model import LogisticRegression

X, t = load_breast_cancer(return_X_y=True)
y = (t == 0).astype(float)  # 1 = malignant
X = (X - X.mean(0)) / X.std(0)
n, d = X.shape


def loss(theta, X=X):
    z = X @ theta[:d] + theta[d]
    return float(np.mean(np.logaddexp(0, z) - y * z))  # log(1 + e^z) - y z, stable for large |z|


def gradient(theta, flip=False, X=X):
    z = X @ theta[:d] + theta[d]
    p = expit(z)
    r = (y - p) if flip else (p - y)
    return np.append(X.T @ r / n, r.mean())


def numeric(theta, h=1e-5, X=X):
    g = np.zeros_like(theta)
    for i in range(theta.size):
        up, dn = theta.copy(), theta.copy()
        up[i] += h
        dn[i] -= h
        g[i] = (loss(up, X) - loss(dn, X)) / (2 * h)
    return g


def rel(a, b):
    return np.abs(a - b) / np.maximum(np.maximum(np.abs(a), np.abs(b)), 1e-12)


rng = np.random.default_rng(0)
theta = rng.normal(0, 0.3, d + 1)
g, gn = gradient(theta), numeric(theta)
print("== analytic against central differences, 31 parameters, float64 ==")
print(f"loss at the random start: {loss(theta):.4f}")
print(f"largest relative error: {rel(g, gn).max():.1e} (parameter {int(rel(g, gn).argmax())})")
bad = gradient(theta, flip=True)
print(f"sign flipped: largest relative error {rel(bad, gn).max():.2f}, all finite {bool(np.isfinite(bad).all())}, norm {np.linalg.norm(bad):.4f} against {np.linalg.norm(g):.4f}")

print()
print("== the same check in float32 ==")
X32 = X.astype(np.float32)
for h in (1e-2, 1e-3, 1e-5):
    worst = 0.0
    th32 = theta.astype(np.float32)
    for i in range(d + 1):
        up, dn = th32.copy(), th32.copy()
        up[i] += np.float32(h)
        dn[i] -= np.float32(h)
        z_up, z_dn = X32 @ up[:d] + up[d], X32 @ dn[:d] + dn[d]
        l_up = np.mean(np.logaddexp(0, z_up) - y.astype(np.float32) * z_up)
        l_dn = np.mean(np.logaddexp(0, z_dn) - y.astype(np.float32) * z_dn)
        num = (l_up - l_dn) / np.float32(2 * h)
        worst = max(worst, float(abs(num - g[i]) / max(abs(num), abs(g[i]), 1e-12)))
    print(f"float32, h = {h:.0e}: largest relative error {worst:.1e}")

print()
print("== at the fitted model the gradient is zero ==")
fit = LogisticRegression(alpha=1e-6, max_iter=5000).fit(X, y)
th_fit = np.append(fit.coef_.ravel(), fit.intercept_)
print(f"loss {loss(th_fit):.5f}, gradient norm {np.linalg.norm(gradient(th_fit)):.1e}, numeric gradient norm {np.linalg.norm(numeric(th_fit)):.1e}")

print()
print("== the planted bug under gradient descent (step 0.5, 50 steps from zero) ==")
curves = {}
for name, flip in (("correct", False), ("sign flipped", True)):
    th = np.zeros(d + 1)
    ls = [loss(th)]
    for _ in range(50):
        th = th - 0.5 * gradient(th, flip=flip)
        ls.append(loss(th))
    curves[name] = ls
    print(f"{name}: loss at step 0, 10, 50 = {ls[0]:.4f}, {ls[10]:.4f}, {ls[50]:.4f}")

print()
print("== a chain of sigmoids shrinks the gradient ==")
s = lambda z: 1 / (1 + np.exp(-z))
print(f"largest slope of the sigmoid: {s(0) * (1 - s(0)):.2f}")
for layers in (1, 5, 10, 20):
    print(f"{layers:2d} sigmoid layers, best case: slope product {0.25 ** layers:.1e}")
```

Observed output:

```text
== analytic against central differences, 31 parameters, float64 ==
loss at the random start: 0.8780
largest relative error: 3.0e-10 (parameter 11)
sign flipped: largest relative error 2.00, all finite True, norm 1.6950 against 1.6950

== the same check in float32 ==
float32, h = 1e-02: largest relative error 7.4e-05
float32, h = 1e-03: largest relative error 6.8e-04
float32, h = 1e-05: largest relative error 1.2e-01

== at the fitted model the gradient is zero ==
loss 0.00492, gradient norm 2.3e-04, numeric gradient norm 2.3e-04

== the planted bug under gradient descent (step 0.5, 50 steps from zero) ==
correct: loss at step 0, 10, 50 = 0.6931, 0.1232, 0.0793
sign flipped: loss at step 0, 10, 50 = 0.6931, 39.4487, 207.8133

== a chain of sigmoids shrinks the gradient ==
largest slope of the sigmoid: 0.25
 1 sigmoid layers, best case: slope product 2.5e-01
 5 sigmoid layers, best case: slope product 9.8e-04
10 sigmoid layers, best case: slope product 9.5e-07
20 sigmoid layers, best case: slope product 9.1e-13
```

How to read it:

- **float64:** the vectorised gradient $X^\top(p - y)/n$ matches 31 central differences to 3.0e-10; the flipped one gives 2.00, which is the largest possible value for a gradient that is exactly reversed.
- **float32:** the same check is meaningful only with a large step. At $h = 10^{-2}$ the error is 7.4e-05; at $h = 10^{-5}$ it is 1.2e-01, because the loss changes by less than float32 can resolve.
- **At the fitted model** (scikit-learn with a very weak penalty) the gradient norm is 2.3e-04, not exactly zero because the solver stops at a tolerance, and the numeric gradient agrees.
- **The chain of sigmoids:** the sigmoid's slope is at most 0.25, so ten sigmoid layers can pass at most $0.25^{10} = 9.5 \times 10^{-7}$ of a gradient backwards (a best case: it assumes every weight is 1).

![Error of forward and central differences against the step size](images/step-size-error.svg)

![Multiplications needed by finite differences and by a backward pass against chain length](images/cost-of-gradients.svg)

### Workflow 2: The Four Exercises, Computed

```python
"""The four exercises of this module, computed. Needs numpy only."""
import numpy as np

print("== Exercise 1: z = u^2 sin(v), u = x e^y, v = x - y at (1.5, 0.5) ==")
def z(x, y):
    return (x * np.exp(y)) ** 2 * np.sin(x - y)
x, y = 1.5, 0.5
dzdx = 2 * x * np.exp(2 * y) * np.sin(x - y) + x ** 2 * np.exp(2 * y) * np.cos(x - y)
dzdy = 2 * x ** 2 * np.exp(2 * y) * np.sin(x - y) - x ** 2 * np.exp(2 * y) * np.cos(x - y)
h = 1e-6
print(f"formula : dz/dx = {dzdx:.6f}, dz/dy = {dzdy:.6f}")
print(f"central : dz/dx = {(z(x + h, y) - z(x - h, y)) / (2 * h):.6f}, dz/dy = {(z(x, y + h) - z(x, y - h)) / (2 * h):.6f}")

print()
print("== Exercise 2: f = x^2 y - 3 y^2 at P = (2, 1), towards Q = (5, 5) ==")
def f(p):
    return p[0] ** 2 * p[1] - 3 * p[1] ** 2
P = np.array([2.0, 1.0])
grad = np.array([2 * P[0] * P[1], P[0] ** 2 - 6 * P[1]])
u = (np.array([5.0, 5.0]) - P)
u /= np.linalg.norm(u)
print(f"gradient {grad}, directional derivative {grad @ u:.4f}")
print(f"steepest descent direction {-grad / np.linalg.norm(grad)}, rate {-np.linalg.norm(grad):.4f}")
t = 1e-6
print(f"central check of the directional derivative: {(f(P + t * u) - f(P - t * u)) / (2 * t):.4f}")

print()
print("== Exercise 3: the best step for central differences ==")
for name, eps in (("float32", 1.19e-7), ("float64", 2.22e-16)):
    hs = (3 * eps / 2.0) ** (1 / 3)
    err = hs ** 2 / 6 * 2.0 + eps / hs
    print(f"{name}: h* = {hs:.3g}, smallest error {err:.3g}")

print()
print("== Exercise 4: the softmax Jacobian diag(s) - s s^T ==")
zz = np.array([2.0, 1.0, -1.0])
def softmax(v):
    e = np.exp(v - v.max())
    return e / e.sum()
s = softmax(zz)
J = np.diag(s) - np.outer(s, s)
num = np.stack([(softmax(zz + 1e-6 * np.eye(3)[j]) - softmax(zz - 1e-6 * np.eye(3)[j])) / 2e-6 for j in range(3)], axis=1)
print(f"s = {np.round(s, 4)}")
print(f"largest difference between the formula and central differences: {np.abs(J - num).max():.1e}")
print(f"each row of J sums to {np.round(J.sum(axis=1), 12)}")
```

Observed output:

```text
== Exercise 1: z = u^2 sin(v), u = x e^y, v = x - y at (1.5, 0.5) ==
formula : dz/dx = 10.166627, dz/dy = 6.988537
central : dz/dx = 10.166627, dz/dy = 6.988537

== Exercise 2: f = x^2 y - 3 y^2 at P = (2, 1), towards Q = (5, 5) ==
gradient [ 4. -2.], directional derivative 0.8000
steepest descent direction [-0.89442719  0.4472136 ], rate -4.4721
central check of the directional derivative: 0.8000

== Exercise 3: the best step for central differences ==
float32: h* = 0.00563, smallest error 3.17e-05
float64: h* = 6.93e-06, smallest error 4.8e-11

== Exercise 4: the softmax Jacobian diag(s) - s s^T ==
s = [0.7054 0.2595 0.0351]
largest difference between the formula and central differences: 3.4e-11
each row of J sums to [-0. -0.  0.]
```

The solutions in Section 6 use these values. Exercise 4's Jacobian $\operatorname{diag}(s) - s s^\top$ matches central differences to 3.4e-11 and each of its rows sums to zero, because adding the same constant to every logit does not change the softmax.

---

## 5. Common Pitfalls & Anti-Patterns

| Anti-Pattern / Naive Approach | Consequence in Production | Production-Grade Fix |
| :--- | :--- | :--- |
| **One-Sided Finite Differences:**<br>`(f(x + h) - f(x)) / h` | First-order error $\mathcal{O}(h)$ is too coarse; fails strict CI/CD precision checks even when analytical gradients are correct. | Use two-sided central differences: `(f(x + h) - f(x - h)) / (2 * h)`, yielding $\mathcal{O}(h^2)$ precision. |
| **Extreme Step Size ($h = 10^{-16}$):**<br>`h = 1e-16` | Catastrophic floating-point cancellation causes $(x+h) - (x-h) = 0.0$, generating false zero gradients. | Select a step near $h \approx \epsilon_{\text{mach}}^{1/3}$: about $7 \times 10^{-6}$ for `float64` and $6 \times 10^{-3}$ for `float32` (Exercise 3; Workflow 1 measured the float32 case). |
| **Overwriting Adjoints in DAGs:**<br>`node.grad = parent.grad * local_deriv` | Overwrites gradients when a node branches to multiple consumers, violating the multivariable path summation rule. | Always accumulate adjoints with addition: `node.grad += parent.grad * local_deriv`. |
| **Using Forward-Mode for Deep Networks:**<br>Computing Jacobians column-by-column | Requires $N$ forward passes for $N$ model parameters, so the cost grows with the number of parameters (Build It Up counts 80,000 multiplications against 400 at 200 layers). | Use reverse-mode automatic differentiation (backpropagation), which computes all parameter gradients in a single pass. |
| **Unprotected Division in Softmax/Loss:**<br>`grad = num / (denom)` without guard | Outlier samples or extreme logits cause `denom = 0.0`, injecting `NaN` into gradients and corrupting weight tensors. | Enforce numerical stability floors: `denom = np.maximum(denom, 1e-12)` or compute in log-space. |

### Code Comparison: Fragile vs. Robust Backpropagation

```python
# -------------------------------------------------------------------------
# DANGEROUS & NAIVE: Overwrites branching gradients, risks division by zero
# -------------------------------------------------------------------------
class NaiveNode:
    def __init__(self, val):
        self.val = val
        self.grad = 0.0
        self.parents = []

    def backward(self, upstream_grad):
        # BUG: Assigning with '=' overwrites gradients from other branches!
        # If this node feeds into two operations, one gradient is lost!
        self.grad = upstream_grad
        for parent, local_deriv in self.parents:
            parent.backward(self.grad * local_deriv)


# -------------------------------------------------------------------------
# PRODUCTION-GRADE: Topological sort execution, path summation accumulation
# -------------------------------------------------------------------------
class RobustNode:
    def __init__(self, val: float):
        self.val = float(val)
        self.grad = 0.0
        self._backward = lambda: None
        self._prev = set()

    def accumulate_gradient(self, delta: float):
        # Correct: Path summation rule accumulates across all divergent paths
        self.grad += delta

    def backward(self):
        # 1. Linearize DAG via topological sort to guarantee each node's
        # total upstream gradient is fully accumulated before propagating
        topo = []
        visited = set()
        def build_topo(v):
            if v not in visited:
                visited.add(v)
                for child in v._prev:
                    build_topo(child)
                topo.append(v)
        build_topo(self)
        
        self.grad = 1.0
        for node in reversed(topo):
            node._backward()
```

---

## 6. Self-Check & Exercises

### Conceptual and Calculation Drills

The computed answers to all four drills are in Workflow 2 of Section 4.

1. **Multivariable Chain Rule Calculation:**
   Let $z = u^2 \sin(v)$, where intermediate variables $u$ and $v$ depend on independent variables $x$ and $y$:
   $$u(x, y) = x e^y, \quad v(x, y) = x - y$$
   - Find the analytical expressions for partial derivatives $\frac{\partial z}{\partial x}$ and $\frac{\partial z}{\partial y}$ in terms of $x$ and $y$.
   - Evaluate both partial derivatives at $(x = 1.5, y = 0.5)$.

2. **Directional Derivative on a Loss Surface:**
   An engineer investigates a 2D loss surface $f(x, y) = x^2 y - 3y^2$.
   - Find the gradient vector $\nabla f(x, y)$.
   - Evaluate the gradient at point $P = (2, 1)$.
   - What is the directional derivative of $f$ at point $P$ in the direction pointing toward point $Q = (5, 5)$?
   - What is the direction of steepest descent at point $P$, and what is the rate of change in that direction?

3. **Optimal Finite Difference Step Size Proof:**
   In single-precision IEEE 754 arithmetic (`float32`), machine precision is $\epsilon_{\text{mach}} \approx 1.19 \times 10^{-7}$.
   Suppose the third derivative of a function is bounded by $|f'''(x)| \le 2.0$.
   - Using the central difference error model $\text{Total Error}(h) \approx \frac{h^2}{6} |f'''(x)| + \frac{\epsilon_{\text{mach}}}{h}$, derive the theoretical optimal step size $h^*$.
   - What is the minimum achievable numerical error at $h^*$?

4. **Jacobian of the Softmax Function:**
   The softmax activation function maps a logit vector $\mathbf{z} \in \mathbb{R}^d$ to a probability distribution $\mathbf{s} \in \mathbb{R}^d$:
   $$s_i = \frac{e^{z_i}}{\sum_{j=1}^d e^{z_j}}$$
   - Using the quotient rule, show that the entries of the Jacobian matrix $J_{ij} = \frac{\partial s_i}{\partial z_j}$ satisfy:
     $$\frac{\partial s_i}{\partial z_j} = s_i (\delta_{ij} - s_j)$$
     where $\delta_{ij}$ is the Kronecker delta ($\delta_{ij} = 1$ if $i = j$, and $0$ if $i \ne j$).

---

### Detailed Solutions

<details><summary>Click to expand solution for Exercise 1</summary>

**Given:**
$$z = u^2 \sin(v), \quad u = x e^y, \quad v = x - y$$

1. **Local partial derivatives of $z$ with respect to intermediate variables:**
   $$\frac{\partial z}{\partial u} = 2u \sin(v)$$
   $$\frac{\partial z}{\partial v} = u^2 \cos(v)$$

2. **Local partial derivatives of $u$ and $v$ with respect to $x$ and $y$:**
   $$\frac{\partial u}{\partial x} = e^y, \quad \frac{\partial u}{\partial y} = x e^y$$
   $$\frac{\partial v}{\partial x} = 1, \quad \frac{\partial v}{\partial y} = -1$$

3. **Multivariable Chain Rule for $\frac{\partial z}{\partial x}$:**
   $$\frac{\partial z}{\partial x} = \frac{\partial z}{\partial u} \frac{\partial u}{\partial x} + \frac{\partial z}{\partial v} \frac{\partial v}{\partial x} = \left( 2u \sin(v) \right)(e^y) + \left( u^2 \cos(v) \right)(1)$$
   Substitute $u = x e^y$ and $v = x - y$:
   $$\frac{\partial z}{\partial x} = 2(x e^y)\sin(x - y)e^y + (x e^y)^2 \cos(x - y) = 2x e^{2y} \sin(x - y) + x^2 e^{2y} \cos(x - y)$$

4. **Multivariable Chain Rule for $\frac{\partial z}{\partial y}$:**
   $$\frac{\partial z}{\partial y} = \frac{\partial z}{\partial u} \frac{\partial u}{\partial y} + \frac{\partial z}{\partial v} \frac{\partial v}{\partial y} = \left( 2u \sin(v) \right)(x e^y) + \left( u^2 \cos(v) \right)(-1)$$
   $$\frac{\partial z}{\partial y} = 2(x e^y)\sin(x - y)(x e^y) - (x e^y)^2 \cos(x - y) = 2x^2 e^{2y} \sin(x - y) - x^2 e^{2y} \cos(x - y)$$

5. **Evaluation at $(x = 1.5, y = 0.5)$:**
   - $x - y = 1.5 - 0.5 = 1.0$
   - $e^{2y} = e^{1.0} \approx 2.718282$
   - $\sin(1.0) \approx 0.841471, \quad \cos(1.0) \approx 0.540302$
   - $\frac{\partial z}{\partial x} = 2(1.5)(2.718282)(0.841471) + (1.5)^2(2.718282)(0.540302) = 6.862066 + 3.304561 \approx 10.166627$
   - $\frac{\partial z}{\partial y} = 2(1.5)^2(2.718282)(0.841471) - (1.5)^2(2.718282)(0.540302) = 10.293099 - 3.304561 \approx 6.988537$
</details>

<details><summary>Click to expand solution for Exercise 2</summary>

**Given:** $f(x, y) = x^2 y - 3y^2$, point $P = (2, 1)$, target point $Q = (5, 5)$.

1. **Gradient Vector $\nabla f(x, y)$:**
   $$\nabla f(x, y) = \begin{bmatrix} \frac{\partial f}{\partial x} \\ \frac{\partial f}{\partial y} \end{bmatrix} = \begin{bmatrix} 2xy \\ x^2 - 6y \end{bmatrix}$$

2. **Evaluate at Point $P = (2, 1)$:**
   $$\nabla f(2, 1) = \begin{bmatrix} 2(2)(1) \\ 2^2 - 6(1) \end{bmatrix} = \begin{bmatrix} 4 \\ -2 \end{bmatrix}$$

3. **Direction Vector toward $Q = (5, 5)$:**
   $$\mathbf{d} = Q - P = \begin{bmatrix} 5 - 2 \\ 5 - 1 \end{bmatrix} = \begin{bmatrix} 3 \\ 4 \end{bmatrix}$$
   Normalize to unit length:
   $$\|\mathbf{d}\|_2 = \sqrt{3^2 + 4^2} = 5 \implies \mathbf{u} = \begin{bmatrix} 3/5 \\ 4/5 \end{bmatrix} = \begin{bmatrix} 0.6 \\ 0.8 \end{bmatrix}$$

4. **Directional Derivative $D_{\mathbf{u}} f(P)$:**
   $$D_{\mathbf{u}} f(P) = \nabla f(P)^\top \mathbf{u} = 4(0.6) + (-2)(0.8) = 2.4 - 1.6 = 0.8000$$

5. **Direction of Steepest Descent:**
   $$\mathbf{u}_{\text{descent}} = -\frac{\nabla f(P)}{\|\nabla f(P)\|_2} = -\frac{1}{\sqrt{4^2 + (-2)^2}} \begin{bmatrix} 4 \\ -2 \end{bmatrix} = -\frac{1}{\sqrt{20}} \begin{bmatrix} 4 \\ -2 \end{bmatrix} = \begin{bmatrix} -2/\sqrt{5} \\ 1/\sqrt{5} \end{bmatrix} \approx \begin{bmatrix} -0.8944 \\ 0.4472 \end{bmatrix}$$
   The rate of change in this direction is $-\|\nabla f(P)\|_2 = -\sqrt{20} \approx -4.4721$.
</details>

<details><summary>Click to expand solution for Exercise 3</summary>

**Given:** Total error model:
$$E(h) = \frac{h^2}{6} M + \frac{\epsilon_{\text{mach}}}{h}, \quad M = 2.0, \quad \epsilon_{\text{mach}} = 1.19 \times 10^{-7}$$

1. **Find Minimum by Setting $\frac{dE}{dh} = 0$:**
   $$\frac{dE}{dh} = \frac{2h}{6} M - \frac{\epsilon_{\text{mach}}}{h^2} = \frac{M h}{3} - \frac{\epsilon_{\text{mach}}}{h^2} = 0$$
   $$\frac{M h}{3} = \frac{\epsilon_{\text{mach}}}{h^2} \implies h^3 = \frac{3 \epsilon_{\text{mach}}}{M}$$
   $$h^* = \left( \frac{3 \epsilon_{\text{mach}}}{M} \right)^{1/3}$$

2. **Numerical Calculation:**
   $$h^* = \left( \frac{3 \times 1.19 \times 10^{-7}}{2.0} \right)^{1/3} = \left( 1.785 \times 10^{-7} \right)^{1/3} \approx 5.63 \times 10^{-3}$$

3. **Minimum Achievable Error at $h^*$:**
   $$E(h^*) = \frac{(5.63 \times 10^{-3})^2}{6}(2.0) + \frac{1.19 \times 10^{-7}}{5.63 \times 10^{-3}} \approx 1.057 \times 10^{-5} + 2.114 \times 10^{-5} \approx 3.17 \times 10^{-5}$$
   In `float32`, central differences can achieve at best around $3 \times 10^{-5}$ accuracy. In contrast, `float64` ($\epsilon_{\text{mach}} \approx 2.22 \times 10^{-16}$) achieves $h^* \approx 6.9 \times 10^{-6}$ with minimum error on the order of $10^{-11}$.
</details>

<details><summary>Click to expand solution for Exercise 4</summary>

**Given:**
$$s_i = \frac{e^{z_i}}{\sum_{k=1}^d e^{z_k}} = \frac{u_i}{v}, \quad \text{where } u_i = e^{z_i}, \quad v = \sum_{k=1}^d e^{z_k}$$

We want to find $J_{ij} = \frac{\partial s_i}{\partial z_j}$ using the quotient rule:
$$\frac{\partial s_i}{\partial z_j} = \frac{\frac{\partial u_i}{\partial z_j} v - u_i \frac{\partial v}{\partial z_j}}{v^2}$$

1. **Case 1: Diagonal entries ($i = j$):**
   - $\frac{\partial u_i}{\partial z_i} = \frac{\partial}{\partial z_i}(e^{z_i}) = e^{z_i} = u_i$
   - $\frac{\partial v}{\partial z_i} = \frac{\partial}{\partial z_i}\left(\sum_{k=1}^d e^{z_k}\right) = e^{z_i} = u_i$
   $$\frac{\partial s_i}{\partial z_i} = \frac{u_i v - u_i(u_i)}{v^2} = \frac{u_i}{v} \left( \frac{v - u_i}{v} \right) = \frac{u_i}{v} \left( 1 - \frac{u_i}{v} \right) = s_i (1 - s_i)$$

2. **Case 2: Off-diagonal entries ($i \ne j$):**
   - Since $i \ne j$, $u_i = e^{z_i}$ does not depend on $z_j$, so $\frac{\partial u_i}{\partial z_j} = 0$.
   - $\frac{\partial v}{\partial z_j} = e^{z_j} = u_j$
   $$\frac{\partial s_i}{\partial z_j} = \frac{0 \cdot v - u_i (u_j)}{v^2} = -\left( \frac{u_i}{v} \right) \left( \frac{u_j}{v} \right) = -s_i s_j$$

3. **Unification with Kronecker Delta:**
   Combining both cases using $\delta_{ij}$:
   $$\frac{\partial s_i}{\partial z_j} = \begin{cases} s_i(1 - s_i) & \text{if } i = j \\ -s_i s_j & \text{if } i \ne j \end{cases} = s_i (\delta_{ij} - s_j) \quad \blacksquare$$

In matrix form, the Softmax Jacobian is $J_{\text{softmax}} = \text{diag}(\mathbf{s}) - \mathbf{s}\mathbf{s}^\top$.
</details>

---


---

## 7. Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: A teammate's custom loss passes tests that check the gradient's shape, that it is finite and that it is non-zero. Is it safe to train?</strong></summary>

No. A gradient with its sign flipped has all three properties. In Workflow 1 it also has the same norm as the correct gradient (1.6950), and training with it took the loss from 0.693 to 207.8 in 50 steps. Ask for a comparison with central differences in float64 and a relative error below about 1e-7.

</details>

<details><summary><strong>Checkpoint 2: Your float32 gradient check reports a relative error of 0.12. Is the gradient wrong?</strong></summary>

Not necessarily. In Workflow 1 a correct gradient gave 0.12 at $h = 10^{-5}$ in float32 and 7.4e-05 at $h = 10^{-2}$. Repeat the check in float64 and with a larger step before you conclude anything.

</details>

<details><summary><strong>Checkpoint 3: A model has 200 layers with one weight each. Why not use central differences for training?</strong></summary>

They cost 80,000 multiplications per gradient against 400 for one forward and one backward pass in the Build It Up count, and the gap grows with the square of the depth. Use backpropagation for training and central differences only to check it.

</details>

### Checkpoint Quiz

1. State the multivariable chain rule for $z = g(u(x, y), v(x, y))$, and what happens when two paths lead from $x$ to $z$.
2. Why is the central difference more accurate than the forward difference, and why can $h$ not be made arbitrarily small?
3. In the Build It Up, what is $\partial L/\partial z$ and why does it equal $p - 1$ when $y = 1$?
4. What relative error would you accept for a correct gradient in float64, and what would make you suspicious?
5. Why does the autograd code write `q.grad += ...` and not `q.grad = ...`?
6. At weights $(2, -2, 1)$ ten steps with the sign-flipped gradient barely move the loss. Why, and does the gradient check still catch the bug?

<details><summary>Answers</summary>

1. $\partial z/\partial x = \partial z/\partial u \cdot \partial u/\partial x + \partial z/\partial v \cdot \partial v/\partial x$: multiply the slopes along each path and add the paths.
2. Taylor expansion cancels the $h^2$ term in the central difference, leaving an error proportional to $h^2$ against $h$. Below a limit rounding error, which grows like $1/h$, takes over: the Build It Up error fell to 8e-12 at $h = 10^{-5}$ and rose to 1.9e-3 at $10^{-14}$.
3. $\partial L/\partial p = -1/p$ and $\partial p/\partial z = p(1-p)$, so $\partial L/\partial z = -(1-p) = p - 1$ (here -0.2191).
4. The Build It Up gave 4.0e-11 and Workflow 1 gave 3.0e-10. The CS231n notes read 1e-7 or less as good and above 1e-2 as probably wrong; anything between deserves a closer look (a kink, float32, or a poor step).
5. A node can feed several consumers; each path contributes, and the contributions add. Assigning would keep only the last.
6. The unit is saturated ($p = 0.9994$), so every slope is about 1e-3 and descent barely moves the weights, whichever sign it has. The check compares the numbers directly, so a relative error of 2 is still found.

</details>

---

## 8. Interview Practice

> [!interview]
> You wrote a custom backward pass and the loss goes up. How do you find the bug?

<details><summary>What a strong answer covers</summary>

- Shrink to two or three data points, in float64, and compare every parameter's gradient with central differences using a relative error, not a difference.
- Say which relative error you would accept and why (1e-7 or below in float64; above 1e-2 is a bug), and mention kinks and saturation as reasons for false alarms or false comfort.
- Mention that checks of shape, finiteness and non-zero cannot see a flipped sign.

</details>

> [!interview]
> Why does backpropagation use the reverse mode and not the forward mode?

<details><summary>What a strong answer covers</summary>

- A loss is one output of many parameters: reverse mode gives all the slopes in one backward pass, while forward mode or finite differences need a pass per parameter.
- Quote a count: 80,000 multiplications against 400 at 200 layers in the Build It Up.
- Mention the price: reverse mode stores the forward values it needs.

</details>

> [!interview]
> Derive the gradient of the softmax cross-entropy with respect to the logits.

<details><summary>What a strong answer covers</summary>

- Use the softmax Jacobian $\operatorname{diag}(s) - s s^\top$ and the loss $-\ln s_y$ to get $s - e_y$, the same "prediction minus truth" form as $p - y$ for logistic regression.
- Check it with a central difference (Exercise 4 does for the Jacobian).

</details>

---

## Further Reading and Sources

- [Stanford CS231n: Neural Networks Part 3, "Gradient checks"](https://cs231n.github.io/neural-networks-3/) — the relative-error thresholds, float32 and kink warnings used in Section 3.
- [Stanford CS231n: Optimization 2, backpropagation](https://cs231n.github.io/optimization-2/) — the chain rule as local gradients multiplied along a graph.
- [Baydin, Pearlmutter, Radul and Siskind, "Automatic Differentiation in Machine Learning: a Survey" (JMLR 18, 2018)](https://jmlr.org/papers/v18/17-468.html) — forward and reverse mode, and why reverse mode fits machine learning.
- [scikit-learn: breast cancer dataset](https://scikit-learn.org/stable/datasets/toy_dataset.html#breast-cancer-dataset) and the [UCI page for Breast Cancer Wisconsin (Diagnostic)](https://archive.ics.uci.edu/dataset/17/breast+cancer+wisconsin+diagnostic) — the 569 tumours used throughout.
- [PyTorch: Gradcheck mechanics](https://docs.pytorch.org/docs/stable/notes/gradcheck.html) — how the framework's own `gradcheck` compares analytical and numerical Jacobians, the check of Workflow 1 at framework scale.

## Cheat Sheet

> [!cheatsheet] Derivatives and the chain rule
> ### The moves
> - Chain rule: multiply the local slopes along a path, add the paths.
> - Logistic loss with label $y$: $\partial L/\partial z = p - y$, then $\partial L/\partial w = (p - y) x$.
> - Central difference: `(f(x + h) - f(x - h)) / (2 * h)`, two loss evaluations per parameter.
> - Relative error: `abs(a - n) / max(abs(a), abs(n))`, and treat 0 and 0 as a pass.
> - Autograd: accumulate with `+=`, visit nodes in reverse dependency order.
>
> ### Decide
> - Training a model: backpropagation, because it costs about $2d$ against $2d^2$ multiplications for a chain of $d$ layers.
> - Testing a hand-written gradient: central differences in float64 on two or three data points.
> - Step size for float64: about $10^{-5}$; for float32 the check needs about $10^{-2}$.
> - Error below 1e-7 is good; above 1e-2 is probably wrong.
>
> ### Numbers worth remembering
> - One tumour, $w = (0.5, -0.3)$, $b = 0.1$: loss 0.2473, slopes -0.2410, 0.4535, -0.2191.
> - Central difference error at $h = 10^{-5}$: 8e-12; at $10^{-14}$: 1.9e-3.
> - 200 layers: 80,000 multiplications by differences, 400 by one backward pass.
> - 569 tumours, 31 parameters: correct gradient 3.0e-10, sign flipped 2.00.
> - Sign bug, 50 steps of 0.5: loss 0.693 to 207.8 against 0.0793 for the correct gradient.
> - Sigmoid slope is at most 0.25: ten sigmoid layers pass at most 9.5e-07 at best.
>
> ### Traps
> - A flipped sign passes shape, finite and non-zero checks and the loss climbs without any error.
> - Float32 with $h = 10^{-5}$ gave a relative error of 0.12 on a correct gradient.
> - Assigning `grad = ...` where paths join keeps only the last path.
> - A saturated unit ($p = 0.9994$) hides a sign bug for ten steps.
> - Kinks (max(0, x)): the difference can cross the kink and disagree with a correct gradient.
>
> ### Before you ship
> - [ ] Compare every custom gradient with central differences in float64.
> - [ ] Use a relative error, with a symmetric denominator.
> - [ ] Check at a point after a short burn-in, not at zero weights.
> - [ ] Keep the check as a test that fails below your threshold.

## Next

Continue to **[Module 04: Gradients, Jacobians, Hessians, and Convexity](../04-gradients-jacobians-and-hessians/README.md)**, where the slope of the slope tells you how far a gradient step can safely go.
