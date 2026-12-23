# Module 00: From Biological Neurons to the Artificial Perceptron

> **Prerequisites:** [Track 00 Overview](../README.md) and [Math for ML: Vectors and Linear Transformations](../../../ml/02-math-for-machine-learning/00-vectors-matrices-and-linear-transformations/README.md).  
> **Estimated Time:** 70 to 90 minutes with the lab and the programs  
> **Target Audience:** Engineers who want to know exactly what one artificial neuron computes, how it learns from its mistakes, and what can be proved about it before any calculus is involved

> [!TIP]
> **The Golden Rule of the Perceptron:** A perceptron learns only when it is wrong, and it is **guaranteed to stop** exactly when a straight line (a hyperplane) separates the two classes: the number of mistakes is then at most $(R/\gamma)^2$, where $R$ is how far the data reaches and $\gamma$ is the width of the widest gap. Without such a line it never stops, so always cap the epochs, and never try to train a step activation with gradient descent: its slope is zero almost everywhere.

---

## Why This Matters

In 1958 *The New York Times* reported a US Navy demonstration of a machine built around a new idea, the perceptron of Frank Rosenblatt, a psychologist at the Cornell Aeronautical Laboratory. The report described it as

> "the embryo of an electronic computer that [the Navy] expects will be able to walk, talk, see, write, reproduce itself and be conscious of its existence."

The encyclopedia article on the perceptron quotes that sentence and cites it to the *Times* (the *Times* page is behind a paywall, so the quotation here is second-hand). What Rosenblatt had published that year, in *Psychological Review*, was a model of a learning unit and a rule for changing its weights. The machine usually pictured, the Mark I Perceptron, had 400 photocells in a 20 by 20 grid, 512 "association units" wired to them at random through a plugboard, and 8 response units whose weights were potentiometers turned by electric motors. Only the response units' weights were learned; the random layer in front of them was fixed. (Numbers and dates are from the encyclopedia's Perceptron and Mark I Perceptron articles, which cite Bishop's textbook and the operators' manual. They date the assembly to 1959 and the first public demonstration to June 1960, so the 1958 report was about the idea and a simulation on an IBM 704.)

The distance between that sentence and the machine is the point of this module. A perceptron is a small, well understood object: a weighted sum, a threshold, and a rule that fixes mistakes. What it can and cannot do can be **proved**, and most of a modern network is this unit, repeated and made smooth. In this module you will:

- Compute by hand what one neuron outputs, and run its learning rule on four points until it stops.
- Explain the rule geometrically: the weights are the normal of a line, and each mistake turns that normal toward the point it got wrong.
- State and prove the perceptron convergence theorem, and measure how loose its bound is on a real dataset (Iris).
- Say why the unit stops working when no line separates the classes, and why a step function cannot be trained by gradient descent.

---

## 1. Build It Up: From Four Points to a Convergence Theorem

### 1.1 By Hand: One Neuron, Four Points

A perceptron takes numbers $x_1, x_2$, multiplies each by a **weight**, adds a **bias** $b$, and fires if the total is positive:

$$z = w_1 x_1 + w_2 x_2 + b, \qquad \hat{y} = \begin{cases} +1 & z > 0 \\ -1 & z \le 0 \end{cases}$$

Four labelled points, label $+1$ or $-1$: $A = (2,1)$ is $+1$, $B = (1,3)$ is $-1$, $C = (3,2)$ is $+1$, $D = (0,2)$ is $-1$. The unit is **wrong** on a point when $y \cdot z \le 0$ (a score of exactly 0 counts as wrong, which is what gets a unit with all-zero weights started). Start from $w = (0,0)$, $b = 0$ and use this rule on a mistake, with learning rate $\eta = 1$:

$$w \leftarrow w + y\,x, \qquad b \leftarrow b + y$$

Go through the points in order. Point $A$: $z = 0$, so $y z = 0 \le 0$, a mistake, and $w$ becomes $(0,0) + (+1)(2,1) = (2,1)$, $b$ becomes $1$. Point $B$ with the new weights: $z = 2 \cdot 1 + 1 \cdot 3 + 1 = 6$, but its label is $-1$, so $y z = -6$: a mistake again.

**Pause here.** What are $w$ and $b$ after the update for $B$?

<details><summary>Check your answer</summary>

$w \leftarrow (2,1) + (-1)(1,3) = (1,-2)$ and $b \leftarrow 1 + (-1) = 0$. The program in section 1.4 prints the whole sequence: four updates in the first pass, then a pass with none.

</details>

### 1.2 The Slow Way: Try Every Setting

The direct way to find weights that work is to try them. Let each of $w_1, w_2, b$ take every whole value from $-10$ to $10$ and count the mistakes of each setting. The program uses only the standard library, so it runs in the page.

```python
"""The slow way: try every setting of the dials and count the mistakes. Standard library only, so it runs in the page."""
from itertools import product

# Four labelled points: (x1, x2, label), label +1 or -1.
POINTS = [(2, 1, +1), (1, 3, -1), (3, 2, +1), (0, 2, -1)]


def mistakes(w1, w2, b):
    """How many points the unit  sign(w1*x1 + w2*x2 + b)  gets wrong. A sum of exactly 0 counts as a mistake."""
    return sum(1 for x1, x2, y in POINTS if y * (w1 * x1 + w2 * x2 + b) <= 0)


grid = range(-10, 11)  # every whole-number setting from -10 to 10 for w1, w2 and b
settings = list(product(grid, grid, grid))
perfect = [s for s in settings if mistakes(*s) == 0]
print(f"settings tried: {len(settings)} ({len(grid)} values for each of 3 dials)")
print(f"point checks:   {len(settings) * len(POINTS)}")
print(f"settings with 0 mistakes: {len(perfect)}")
print(f"first one found: w1={perfect[0][0]}, w2={perfect[0][1]}, b={perfect[0][2]}")
print(f"the same search with 6 dials would try {len(grid) ** 6:,} settings")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
settings tried: 9261 (21 values for each of 3 dials)
point checks:   37044
settings with 0 mistakes: 961
first one found: w1=1, w2=-6, b=10
the same search with 6 dials would try 85,766,121 settings
```

It works, at a price: 9,261 settings and 37,044 point checks for three dials and four points. Each extra dial multiplies the work by 21, and a unit with 6 dials would try 85,766,121 settings. A real input has hundreds of dials, so searching is out, and the rule has to *use the mistakes* to know which way to move.

### 1.3 One Change: Move Only After a Mistake

The rule of section 1.1 does exactly that. When the unit is wrong on a point with label $y$, the update adds $y\,x$ to $w$. Look at what that does to the score of that very point: it changes by

$$\Delta z = (y\,x)\cdot x + y = y\,(\lVert x \rVert^2 + 1)$$

which has the sign of the label. So after the update the point is closer to being right (a $+1$ point scores higher, a $-1$ point lower). The update does not promise to fix the point, only to push in the right direction by a known amount, and it can spoil points that were right. That is why the rule has to keep going round the data until a whole pass has no mistake.

### 1.4 Run It, and Count the Mistakes

The program below runs the rule on the four points with a printout of every update, checks the claim about the score, and then compares the number of mistakes with a bound due to Novikoff (1962), stated in section 3. The bound uses two numbers: $R$, the largest length of a point written with its extra bias input, $(x_1, x_2, 1)$, and $\gamma$, the margin of the best separating line (a search over directions finds it). It also tries every one of the 24 orders of the four points.

```python
"""The perceptron rule, traced update by update, and Novikoff's bound checked on every order of the data.

Standard library only, so it runs in the page.
"""
import math
from itertools import permutations

POINTS = [((2, 1), +1), ((1, 3), -1), ((3, 2), +1), ((0, 2), -1)]


def run(points, eta=1.0, trace=False, max_epochs=100):
    """Rosenblatt's rule: go through the points in order; on a mistake (y * z <= 0) do w += eta*y*x and b += eta*y.
    Stop after a full pass with no mistake. Returns (w, b, number of mistakes)."""
    w, b, k = [0.0, 0.0], 0.0, 0
    for epoch in range(1, max_epochs + 1):
        changed = False
        for (x1, x2), y in points:
            z = w[0] * x1 + w[1] * x2 + b
            if y * z <= 0:
                w = [w[0] + eta * y * x1, w[1] + eta * y * x2]
                b += eta * y
                k += 1
                changed = True
                if trace:
                    print(f"epoch {epoch}  point ({x1}, {x2}) label {y:+d}  z was {z:+.1f}  ->  w = ({w[0]:+.1f}, {w[1]:+.1f}), b = {b:+.1f}")
        if not changed:
            return w, b, k
    raise RuntimeError("did not converge")


w, b, k = run(POINTS, trace=True)
print(f"converged after {k} mistakes: w = {tuple(w)}, b = {b}")
print("every point right:", all(y * (w[0] * x1 + w[1] * x2 + b) > 0 for (x1, x2), y in POINTS))

# One update raises the score of the point it was made for by eta * |(x1, x2, 1)|^2. The first update (point (2, 1), from w = 0, b = 0):
before = 0.0 * 2 + 0.0 * 1 + 0.0
after = 2.0 * 2 + 1.0 * 1 + 1.0
print(f"score of (2, 1): {before} before the first update, {after} after = {before} + {2 ** 2 + 1 ** 2 + 1}")

# Novikoff: k <= (R / gamma)^2.  R = the largest length of (x1, x2, 1); gamma = the smallest margin of any unit-length separator (w1, w2, b).
R = max(math.sqrt(x1 * x1 + x2 * x2 + 1) for (x1, x2), _ in POINTS)
best, best_w = 0.0, None
for i in range(181):  # polar angle 0..180 degrees, azimuth 0..359 degrees, one degree apart
    for j in range(360):
        t, p = math.radians(i), math.radians(j)
        u = (math.sin(t) * math.cos(p), math.sin(t) * math.sin(p), math.cos(t))
        gamma = min(y * (u[0] * x1 + u[1] * x2 + u[2]) for (x1, x2), y in POINTS)
        if gamma > best:
            best, best_w = gamma, u
print(f"\nR = {R:.4f}, best margin found gamma = {best:.4f}, bound (R/gamma)^2 = {(R / best) ** 2:.2f}")

counts = sorted(run([POINTS[i] for i in order])[2] for order in permutations(range(4)))
print(f"mistakes over all 24 orders of the four points: smallest {counts[0]}, largest {counts[-1]}, never above {math.floor((R / best) ** 2)}: {counts[-1] <= (R / best) ** 2}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
epoch 1  point (2, 1) label +1  z was +0.0  ->  w = (+2.0, +1.0), b = +1.0
epoch 1  point (1, 3) label -1  z was +6.0  ->  w = (+1.0, -2.0), b = +0.0
epoch 1  point (3, 2) label +1  z was -1.0  ->  w = (+4.0, +0.0), b = +1.0
epoch 1  point (0, 2) label -1  z was +1.0  ->  w = (+4.0, -2.0), b = +0.0
converged after 4 mistakes: w = (4.0, -2.0), b = 0.0
every point right: True
score of (2, 1): 0.0 before the first update, 6.0 after = 0.0 + 6

R = 3.7417, best margin found gamma = 1.0140, bound (R/gamma)^2 = 13.61
mistakes over all 24 orders of the four points: smallest 2, largest 5, never above 13: True
```

What to notice:

- **Four updates, then done.** The first pass makes a mistake on every point; the second pass makes none. The end weights are $w = (4,-2)$, $b = 0$, the line $4x_1 - 2x_2 = 0$.
- **The score moves as promised.** The first update raised the score of $(2,1)$ from 0.0 to 6.0, which is $\lVert(2,1,1)\rVert^2 = 6$.
- **The bound holds in every order.** $R = 3.74$ and the widest margin found is $\gamma = 1.01$, so at most $(R/\gamma)^2 = 13.6$ mistakes, and the 24 orders needed between 2 and 5. The bound is a guarantee, not a prediction, and this is the first sign of how loose it can be.

<!-- play: perceptron-trainer -->

---

## 2. Where the Idea Came From: Neuron, Logic Gate, Learner

A neuron in a human brain is one of tens of billions (Azevedo and colleagues counted $86.1 \pm 8.1$ billion neurons on average in adult male brains, in 2009). Its branched **dendrites** collect signals from other cells, and the cell body adds them up. If the total pushes the membrane past a threshold, the neuron sends one all-or-nothing pulse, a **spike**, down its **axon** to the cells it feeds; it does not send a bigger pulse for a bigger total. A perceptron keeps exactly that outline and nothing else:

```mermaid
flowchart TD
    A["Dendrites: many inputs x"] --> B["Cell body: weighted sum z = w.x + b"]
    B --> C["Threshold: fire if z > 0"]
    C --> D["Axon: one output, +1 or -1"]
```

It throws away most of the biology: time (a real neuron's output is a train of spikes, not one number), dendrite shape, chemistry. It models *one idea* about neurons, not a neuron.

- **McCulloch and Pitts (1943)** wrote that idea as logic: a unit with binary inputs and a threshold that fires when enough excitatory inputs are on. With thresholds chosen by hand such units compute AND, OR and NOT, and networks of them compute any Boolean function. Nothing is learned: a person sets every threshold.
- **Hebb (1949)** proposed how connections might change: "When an axon of cell A is near enough to excite a cell B and repeatedly or persistently takes part in firing it, some growth process or metabolic change takes place in one or both cells such that A's efficiency, as one of the cells firing B, is increased." In code, "fire together, wire together" is a rule that adds $y\,x$ to the weights **every time**, right or wrong.
- **Rosenblatt (1958)** changed one thing: add $y\,x$ only after a **mistake**. That makes the rule supervised (it needs the label) and makes it stop.

The program below shows the difference on five points, two of class $+1$ near the origin and three of class $-1$ farther out, after one, ten and a hundred passes. It also builds the McCulloch-Pitts AND and OR units.

```python
"""From a neuron to a learner: a McCulloch-Pitts unit with hand-set weights, then two ways to change weights from data.

Standard library only, so it runs in the page.
"""


def mp_unit(inputs, threshold):
    """McCulloch-Pitts (1943): binary inputs, every excitatory input counts 1, the unit fires when enough of them are on. Nothing is learned."""
    return 1 if sum(inputs) >= threshold else 0


print("x1 x2   AND  OR   (thresholds 2 and 1, set by hand)")
for x1 in (0, 1):
    for x2 in (0, 1):
        print(f" {x1}  {x2}     {mp_unit((x1, x2), 2)}    {mp_unit((x1, x2), 1)}")

# Two weight-update rules on the same five labelled points: two of class +1 near the origin, three of class -1 farther out.
POINTS = [((1, 1), +1), ((4, 5), -1), ((1, 2), +1), ((5, 4), -1), ((5, 6), -1)]


def train(rule, epochs):
    w, b = [0.0, 0.0], 0.0
    updates = 0
    for _ in range(epochs):
        for (x1, x2), y in POINTS:
            z = w[0] * x1 + w[1] * x2 + b
            if rule == "hebb" or y * z <= 0:  # Hebb: always strengthen; perceptron: only after a mistake
                w = [w[0] + y * x1, w[1] + y * x2]
                b += y
                updates += 1
    wrong = sum(1 for (x1, x2), y in POINTS if y * (w[0] * x1 + w[1] * x2 + b) <= 0)
    return w, b, updates, wrong


print("\nrule        epochs  updates  points wrong   w                  b")
for rule in ("hebb", "perceptron"):
    for epochs in (1, 10, 100):
        w, b, n, wrong = train(rule, epochs)
        print(f"{rule:<11} {epochs:5d} {n:8d} {wrong:8d}       ({w[0]:7.1f}, {w[1]:7.1f}) {b:7.1f}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
x1 x2   AND  OR   (thresholds 2 and 1, set by hand)
 0  0     0    0
 0  1     0    1
 1  0     0    1
 1  1     1    1

rule        epochs  updates  points wrong   w                  b
hebb            1        5        2       (  -12.0,   -12.0)    -1.0
hebb           10       50        2       ( -120.0,  -120.0)   -10.0
hebb          100      500        2       (-1200.0, -1200.0)  -100.0
perceptron      1        3        2       (   -2.0,    -2.0)     1.0
perceptron     10        8        0       (   -3.0,     0.0)     4.0
perceptron    100        8        0       (   -3.0,     0.0)     4.0
```

What to notice:

- **The hand-set units compute AND and OR** with thresholds 2 and 1, and learn nothing.
- **The Hebb-style rule never stops and never repairs.** After a hundred passes it has made 500 updates, its weights are $(-1200, -1200)$ and it is still wrong on 2 of the 5 points: it strengthens whatever fires together, including its own errors.
- **The mistake-driven rule stops.** After 10 passes it had made 8 updates in all, and the next 90 passes added none.

---

## 3. The Geometry and the Convergence Theorem

### 3.1 The Weight Vector Is the Normal of the Line

The decision boundary is the set of points where $z = 0$, that is $w^\top x + b = 0$: a line in the plane, a plane in 3D, a **hyperplane** in general. Take two points $x_A, x_B$ on it. Subtracting $w^\top x_A + b = 0$ and $w^\top x_B + b = 0$ gives $w^\top(x_A - x_B) = 0$: $w$ is perpendicular to every direction along the boundary, so it is the boundary's **normal**, and it points to the $+1$ side. The signed distance of a point $x_0$ to the boundary follows by writing $x_0 = x_p + d\,w/\lVert w \rVert$ with $x_p$ on the boundary:

$$d(x_0) = \frac{w^\top x_0 + b}{\lVert w \rVert}, \qquad d(\mathbf{0}) = \frac{b}{\lVert w \rVert}$$

so the bias moves the line away from the origin, and without it the boundary must pass through the origin. The **geometric margin** of a labelled set is the distance of the closest point on its correct side, $\min_i y_i\, d(x_i)$. The figure shows the line the perceptron ended with in section 1.4.

![The four points with the line 4 x1 minus 2 x2 equals 0, an arrow for the weight vector perpendicular to the line, a segment showing the distance 1.79 from the point (3, 2) to the line, and dashed lines at 0.447 on both sides touching the point (1, 3).](images/hyperplane-geometry.svg)

*The weights $(4,-2)$ are the normal. The point $(3,2)$ is 1.79 from the line; the closest point, $(1,3)$, is 0.447 away, so this line's margin is 0.447.*

The picture of the learning in section 1.4, one update at a time:

![Four small scatter plots of the same four points. In each the decision line has moved after one more update and the point that caused the update is ringed. After the fourth update the line separates the two classes.](images/boundary-steps.svg)

*Each update adds the label times the point to the normal $w$, which turns the line toward getting that point right.*

### 3.2 The Convergence Theorem (Novikoff, 1962)

Absorb the bias into the weights: write $\tilde{x} = (x_1, x_2, 1)$ and $\tilde{w} = (w_1, w_2, b)$, so $z = \tilde{w}^\top \tilde{x}$, and run the rule with $\eta = 1$ from $\tilde{w}_0 = \mathbf{0}$.

**Theorem.** Suppose every point has $\lVert\tilde{x}_i\rVert \le R$, and some unit vector $\tilde{w}^*$ has $y_i\,\tilde{w}^{*\top}\tilde{x}_i \ge \gamma > 0$ for every $i$. Then the number $k$ of mistakes the rule makes, in any order of the data and however many passes it takes, satisfies

$$k \le \left(\frac{R}{\gamma}\right)^2$$

**Proof.** Two bounds on $\tilde{w}_k$, the weights after the $k$-th mistake on point $(\tilde{x}, y)$.

*It grows in the direction of $\tilde{w}^*$.* The update is $\tilde{w}_k = \tilde{w}_{k-1} + y\tilde{x}$, so $\tilde{w}_k^\top \tilde{w}^* = \tilde{w}_{k-1}^\top \tilde{w}^* + y\,\tilde{w}^{*\top}\tilde{x} \ge \tilde{w}_{k-1}^\top \tilde{w}^* + \gamma$. Starting from 0, after $k$ mistakes $\tilde{w}_k^\top \tilde{w}^* \ge k\gamma$.

*It grows slowly in length.* $\lVert\tilde{w}_k\rVert^2 = \lVert\tilde{w}_{k-1}\rVert^2 + 2y\,\tilde{w}_{k-1}^\top\tilde{x} + \lVert\tilde{x}\rVert^2$. A mistake means $y\,\tilde{w}_{k-1}^\top\tilde{x} \le 0$, so the middle term is at most 0, and $\lVert\tilde{w}_k\rVert^2 \le \lVert\tilde{w}_{k-1}\rVert^2 + R^2$. After $k$ mistakes $\lVert\tilde{w}_k\rVert^2 \le kR^2$.

*Put them together.* By Cauchy-Schwarz, since $\lVert\tilde{w}^*\rVert = 1$: $k\gamma \le \tilde{w}_k^\top\tilde{w}^* \le \lVert\tilde{w}_k\rVert \le \sqrt{k}\,R$. Dividing by $\sqrt{k}\,\gamma$ gives $\sqrt{k} \le R/\gamma$. $\blacksquare$

Three things follow, and two of them are about what the theorem does not say:

- **The guarantee is about mistakes, not epochs or accuracy.** A pass that finds no mistake ends the run, so the number of passes is at most $k + 1$.
- **It depends on the data and not on the number of points or features.** $R$ is the reach of the data and $\gamma$ the width of the gap: halve the margin and the bound quadruples.
- **The learning rate is irrelevant from zero weights.** With $\tilde{w}_0 = \mathbf{0}$, using $\eta$ instead of 1 multiplies every weight by $\eta$, which multiplies every score by $\eta > 0$ and changes no sign. The same points are wrong in the same order (Exercise 3 checks it).

### 3.3 Why the Step Cannot Be Trained by Gradient Descent

Modern networks learn by following the slope of a loss. For the unit $\hat{y} = \Theta(w^\top x + b)$ with the step $\Theta(z) = 1$ if $z \ge 0$ else $0$, the chain rule gives

$$\frac{\partial \mathcal{L}}{\partial w} = \frac{\partial \mathcal{L}}{\partial \hat{y}} \cdot \Theta'(z) \cdot x, \qquad \Theta'(z) = 0 \text{ for every } z \ne 0$$

so the gradient is zero wherever it exists, and gradient descent would never move. Rosenblatt's rule is not a gradient: it is a hand-made correction that works because the step has the sign of $z$. Workflow 3 shows what a framework does with the same unit. The fix that makes backpropagation possible, a smooth unit in place of the step, is the subject of module 02.

---

## 4. Real Data: Iris, One Species at a Time

The Iris data (Fisher, 1936; 150 flowers, four measurements in centimetres, three species, shipped with scikit-learn) has a famous property: setosa is separable from the other two species by a line, and versicolor and virginica are not. That makes it a clean test of the theorem. The program below runs the rule, measures $R$, finds $\gamma$ with a linear support vector machine (a very large penalty makes it the widest-margin separator), and tries 200 random orders. Then it takes the two species that no line separates.

```python
"""The perceptron on a real dataset: Iris (Fisher 1936, as shipped with scikit-learn), setosa against versicolor, then versicolor against virginica."""
import numpy as np
from sklearn.datasets import load_iris
from sklearn.linear_model import LogisticRegression, Perceptron
from sklearn.svm import SVC


def fit_perceptron(X, y, order, max_epochs=1000, eta=1.0):
    """Rosenblatt's rule on rows visited in `order`. Returns w, b, the mistakes of each epoch."""
    w, b, history = np.zeros(X.shape[1]), 0.0, []
    for _ in range(max_epochs):
        mistakes = 0
        for i in order:
            if y[i] * (X[i] @ w + b) <= 0:
                w, b, mistakes = w + eta * y[i] * X[i], b + eta * y[i], mistakes + 1
        history.append(mistakes)
        if mistakes == 0:
            break
    return w, b, history


iris = load_iris()
X_all, t = iris.data, iris.target                      # 150 flowers, 4 measurements in cm; classes 0 setosa, 1 versicolor, 2 virginica
print("features:", iris.feature_names)

keep = t < 2                                           # setosa (0) against versicolor (1): 100 flowers
X, y = X_all[keep], np.where(t[keep] == 0, -1, 1)
order = np.arange(len(X))
w, b, history = fit_perceptron(X, y, order)
print(f"\nsetosa vs versicolor, {len(X)} flowers, 4 features, rows in file order")
print(f"mistakes per epoch: {history}   total updates: {sum(history)}")
print(f"w = {np.round(w, 2).tolist()}, b = {b:.1f}, training accuracy {np.mean(np.sign(X @ w + b) == y):.0%}")

# Novikoff: R from the data (with the extra 1 for the bias), gamma from the widest-margin separator, found with a linear SVM at a huge C.
aug = np.hstack([X, np.ones((len(X), 1))])
R = np.linalg.norm(aug, axis=1).max()
svm = SVC(kernel="linear", C=1e6).fit(X, y)
u = np.append(svm.coef_[0], svm.intercept_[0])
gamma = (y * (aug @ u)).min() / np.linalg.norm(u)
print(f"R = {R:.3f}, gamma = {gamma:.3f}, bound (R/gamma)^2 = {(R / gamma) ** 2:.1f}")

rng = np.random.default_rng(0)
counts = [sum(fit_perceptron(X, y, rng.permutation(len(X)))[2]) for _ in range(200)]
print(f"200 random orders: mistakes between {min(counts)} and {max(counts)} (median {int(np.median(counts))}); all within the bound: {max(counts) <= (R / gamma) ** 2}")

# The same thing with scikit-learn: same rule, same order, no shuffling, no stopping rule other than the epoch limit.
skl = Perceptron(eta0=1.0, shuffle=False, tol=None, max_iter=50, penalty=None, alpha=0.0).fit(X, y)
print(f"scikit-learn Perceptron: w = {np.round(skl.coef_[0], 2).tolist()}, b = {skl.intercept_[0]:.1f}; same as ours: {np.allclose(skl.coef_[0], w) and np.isclose(skl.intercept_[0], b)}")

# Not separable: versicolor (1) against virginica (2), all four features.
keep = t > 0
X2, y2 = X_all[keep], np.where(t[keep] == 1, -1, 1)
w2, b2, history2 = fit_perceptron(X2, y2, np.arange(len(X2)), max_epochs=200)
print(f"\nversicolor vs virginica, {len(X2)} flowers, 200 epochs")
print(f"mistakes in epochs 1-10:   {history2[:10]}")
print(f"mistakes in epochs 191-200: {history2[190:]}")
print(f"fewest mistakes in any epoch: {min(history2)} (epoch {history2.index(min(history2)) + 1}); epochs with zero mistakes: {history2.count(0)}")


def pocket(X, y, epochs):
    """Gallant's pocket idea: run the same rule, but keep the weights that make the fewest mistakes on the whole training set."""
    w, b = np.zeros(X.shape[1]), 0.0
    best = (np.inf, w, b)
    for _ in range(epochs):
        for i in range(len(X)):
            if y[i] * (X[i] @ w + b) <= 0:
                w, b = w + y[i] * X[i], b + y[i]
        wrong = int(np.sum(y * (X @ w + b) <= 0))
        if wrong < best[0]:
            best = (wrong, w.copy(), b)
    return best


wrong, wp, bp = pocket(X2, y2, 200)
print(f"pocket after 200 epochs: {wrong} of {len(X2)} flowers wrong on the training data")
lr = LogisticRegression(max_iter=1000).fit(X2, y2)
print(f"logistic regression on the same data: {int(np.sum(lr.predict(X2) != y2))} of {len(X2)} wrong")
```

**Observed output (Python 3.13.14, NumPy 2.5.5, scikit-learn 1.10; no Run button: NumPy does not run in the page yet):**

```text
features: ['sepal length (cm)', 'sepal width (cm)', 'petal length (cm)', 'petal width (cm)']

setosa vs versicolor, 100 flowers, 4 features, rows in file order
mistakes per epoch: [2, 2, 1, 0]   total updates: 5
w = [-1.3, -4.1, 5.2, 2.2], b = -1.0, training accuracy 100%
R = 9.191, gamma = 0.526, bound (R/gamma)^2 = 304.9
200 random orders: mistakes between 2 and 23 (median 7); all within the bound: True
scikit-learn Perceptron: w = [-1.3, -4.1, 5.2, 2.2], b = -1.0; same as ours: True

versicolor vs virginica, 100 flowers, 200 epochs
mistakes in epochs 1-10:   [2, 2, 2, 2, 2, 2, 2, 2, 2, 2]
mistakes in epochs 191-200: [3, 2, 2, 4, 4, 4, 3, 2, 2, 4]
fewest mistakes in any epoch: 2 (epoch 1); epochs with zero mistakes: 0
pocket after 200 epochs: 2 of 100 flowers wrong on the training data
logistic regression on the same data: 4 of 100 wrong
```

![A histogram of the updates the perceptron needed to separate setosa from versicolor over 200 random orders of the 100 flowers. The counts run from 2 to 23 with a median of 7, and the Novikoff bound, 304.9, lies far to the right of every bar.](images/mistakes-vs-bound.svg)

*The same 100 flowers in 200 orders. The bound never fails, and it is more than ten times the worst order.*

![A line chart of mistakes per epoch. For setosa against versicolor it falls to zero in epoch 4. For versicolor against virginica it stays between 2 and 4 for all 200 epochs.](images/no-line-no-stop.svg)

*With a separating line the count reaches zero and the run ends. Without one it wanders for ever.*

What to notice:

- **Setosa and versicolor: 5 updates and a clean fourth pass**, in the order the file lists them, and 100% training accuracy. The scikit-learn `Perceptron`, switched to the same rule (`shuffle=False, tol=None, penalty=None`), ends with identical weights; its defaults (shuffled data, a stopping tolerance) differ from the textbook rule, so a result that differs from yours is usually a default.
- **The bound is true and loose.** $R = 9.19$, $\gamma = 0.526$, so at most 304.9 mistakes. Over 200 random orders the count ranged from 2 to 23, with a median of 7. A bound that only knows $R$ and $\gamma$ cannot know which order is lucky.
- **Versicolor and virginica: no clean pass in 200.** The mistakes per epoch stay between 2 and 4, and never reach zero. The last weights are not the best ones: the epochs wander. A cheap remedy is the **pocket** idea, run the same rule but remember the weights with the fewest training mistakes; after 200 epochs the pocket has 2 of 100 flowers wrong. (Logistic regression, which minimises a smooth loss and not the number of errors, has 4 of 100 wrong on the same training data; that is a statement about the training count, not about which method generalises better.)

---

## 5. Hands-On Workflow: What PyTorch Says About a Step Unit (PyTorch 2.16)

The perceptron workflow itself is section 4's program. This one asks a framework about the step unit of section 3.3.

```python
"""Why the step function cannot be trained by gradient descent: ask PyTorch for the gradient."""
import torch

x = torch.tensor([2.0, 1.0])
y = 1.0                                         # the label we want: the unit should fire
w = torch.tensor([-0.5, 0.2], requires_grad=True)
b = torch.tensor(0.1, requires_grad=True)

z = w @ x + b                                   # the weighted sum
print(f"z = {z.item():.2f}")

# Step unit: the output is 0 or 1, and a step is flat except at 0.
out = (z >= 0).float()                          # comparing to 0 gives a tensor with no gradient path
print(f"step output {out.item():.0f}, requires_grad: {out.requires_grad}")

# What a finite difference says: nudge z by 0.001 and the step output does not move, so the slope it measures is 0.
nudge = 1e-3
print(f"finite-difference slope of the step at z = {z.item():.2f}: {(((z + nudge) >= 0).float() - (z >= 0).float()).item() / nudge:.1f}")

# Ask for the step's derivative: write the step as a function PyTorch knows and ask.
z2 = (w @ x + b).clone().detach().requires_grad_(True)
heaviside = torch.heaviside(z2, torch.tensor(1.0))
try:
    heaviside.backward()
    print("gradient of heaviside:", z2.grad.item())
except RuntimeError as error:
    print("heaviside.backward() fails:", str(error).split(".")[0])

# Sigmoid: the same unit with a smooth output has a gradient everywhere.
p = torch.sigmoid(w @ x + b)
loss = (p - y) ** 2
loss.backward()
print(f"sigmoid output {p.item():.3f}, loss {loss.item():.3f}, gradient of the loss w.r.t. w: {[round(g, 3) for g in w.grad.tolist()]}, b: {b.grad.item():.3f}")
```

**Observed output (PyTorch 2.16; no Run button):**

```text
z = -0.70
step output 0, requires_grad: False
finite-difference slope of the step at z = -0.70: 0.0
heaviside.backward() fails: derivative for aten::heaviside is not implemented
sigmoid output 0.332, loss 0.446, gradient of the loss w.r.t. w: [-0.593, -0.296], b: -0.296
```

What to notice:

- **A comparison has no gradient path.** `(z >= 0).float()` is a tensor with `requires_grad` False: autograd cannot see through the comparison.
- **A finite difference sees a slope of 0.** Nudging $z$ by 0.001 does not change the output.
- **PyTorch refuses to differentiate `heaviside`.** The operator has no derivative implemented, which is the honest answer, since it is 0 or undefined everywhere.
- **The sigmoid, the same unit with a smooth output, has a gradient everywhere**, and a loss on it moves the weights.

---

## 6. Hands-On Exercises

The programs that produced the numbers in the answers are in one place:

```python
"""Checks for the answers to the exercises. Standard library only."""
import math


def perceptron(points, eta=1.0, verbose=False):
    w, b, k = [0.0, 0.0], 0.0, 0
    for epoch in range(1000):
        changed = False
        for (x1, x2), y in points:
            z = w[0] * x1 + w[1] * x2 + b
            if y * z <= 0:
                w, b, k, changed = [w[0] + eta * y * x1, w[1] + eta * y * x2], b + eta * y, k + 1, True
                if verbose:
                    print(f"  point ({x1}, {x2}) label {y:+d}: z was {z:+.1f}, now w = ({w[0]:+.1f}, {w[1]:+.1f}), b = {b:+.1f}")
        if not changed:
            return w, b, k
    raise RuntimeError


print("Exercise 2: eta = 0.5, one pass over three points")
three = [((2, 1), +1), ((1, 3), -1), ((3, 2), +1)]
w, b = [0.0, 0.0], 0.0
for (x1, x2), y in three:
    z = w[0] * x1 + w[1] * x2 + b
    if y * z <= 0:
        w, b = [w[0] + 0.5 * y * x1, w[1] + 0.5 * y * x2], b + 0.5 * y
    print(f"  point ({x1}, {x2}) label {y:+d}: z was {z:+.1f}, now w = ({w[0]:+.1f}, {w[1]:+.1f}), b = {b:+.1f}")

print("\nExercise 1: R = 10, gamma = 0.5, and the same data doubled")
print("  bound:", (10 / 0.5) ** 2, "  bound for doubled data:", (20 / 1.0) ** 2)

print("\nExercise 3: the learning rate on the four points of section 1")
points = [((2, 1), +1), ((1, 3), -1), ((3, 2), +1), ((0, 2), -1)]
for eta in (0.01, 1.0, 100.0):
    w, b, k = perceptron(points, eta)
    print(f"  eta = {eta:>6}: {k} mistakes, w = ({w[0]:g}, {w[1]:g}), b = {b:g}")

print("\nExercise 4: a boundary that does not pass through the origin, with and without a bias")
shifted = [((6, 6), +1), ((7, 8), +1), ((8, 6), +1), ((5, 5), -1), ((4, 6), -1), ((6, 4), -1)]


def no_bias(points, epochs):
    w = [0.0, 0.0]
    for e in range(1, epochs + 1):
        changed = 0
        for (x1, x2), y in points:
            if y * (w[0] * x1 + w[1] * x2) <= 0:
                w = [w[0] + y * x1, w[1] + y * x2]
                changed += 1
        if not changed:
            return e, changed
    return epochs, changed


print("  without a bias: (epochs run, mistakes in the last epoch) =", no_bias(shifted, 1000))
w, b, k = perceptron(shifted)
print(f"  with a bias: {k} mistakes, w = ({w[0]:g}, {w[1]:g}), b = {b:g}")
mean = [sum(p[0][i] for p in shifted) / len(shifted) for i in (0, 1)]
centred = [((x1 - mean[0], x2 - mean[1]), y) for (x1, x2), y in shifted]
w, b, k = perceptron(centred)
print(f"  with a bias, after subtracting the mean {tuple(round(m, 2) for m in mean)} from every point: {k} mistakes")

print("\nCommon mistake: a strict test y * z < 0 from w = 0, b = 0")
w, b, updates = [0.0, 0.0], 0.0, 0
for _ in range(1000):
    for (x1, x2), y in points:
        if y * (w[0] * x1 + w[1] * x2 + b) < 0:
            w, b, updates = [w[0] + y * x1, w[1] + y * x2], b + y, updates + 1
print(f"  after 1000 passes: {updates} updates, w = ({w[0]:g}, {w[1]:g}), b = {b:g}")
```

```text
Exercise 2: eta = 0.5, one pass over three points
  point (2, 1) label +1: z was +0.0, now w = (+1.0, +0.5), b = +0.5
  point (1, 3) label -1: z was +3.0, now w = (+0.5, -1.0), b = +0.0
  point (3, 2) label +1: z was -0.5, now w = (+2.0, +0.0), b = +0.5

Exercise 1: R = 10, gamma = 0.5, and the same data doubled
  bound: 400.0   bound for doubled data: 400.0

Exercise 3: the learning rate on the four points of section 1
  eta =   0.01: 4 mistakes, w = (0.04, -0.02), b = 0
  eta =    1.0: 4 mistakes, w = (4, -2), b = 0
  eta =  100.0: 4 mistakes, w = (400, -200), b = 0

Exercise 4: a boundary that does not pass through the origin, with and without a bias
  without a bias: (epochs run, mistakes in the last epoch) = (1000, 3)
  with a bias: 246 mistakes, w = (2, 2), b = -22
  with a bias, after subtracting the mean (6.0, 5.83) from every point: 2 mistakes

Common mistake: a strict test y * z < 0 from w = 0, b = 0
  after 1000 passes: 0 updates, w = (0, 0), b = 0
```

1. **A bound by hand.** All augmented inputs satisfy $\lVert\tilde{x}\rVert \le 10$ and an oracle tells you a separator has margin $\gamma = 0.5$. At most how many updates can the perceptron make? What happens to the bound if every coordinate of every $\tilde{x}$ (bias input included) is doubled?
2. **Update by hand with $\eta = 0.5$.** Start from $w = (0,0)$, $b = 0$. Process $(2,1)$ with label $+1$, $(1,3)$ with label $-1$, $(3,2)$ with label $+1$ once each, in order, and give $w$ and $b$ after each.
3. **The learning rate.** Explain why $\eta = 0.01$, $1$ and $100$ give the same mistakes in the same order on the four points of section 1.
4. **A boundary away from the origin.** Six points, three of class $+1$ at $(6,6), (7,8), (8,6)$ and three of class $-1$ at $(5,5), (4,6), (6,4)$ are separated by a line that does not go through the origin. What happens to a perceptron with no bias, and what to one with a bias?

<details><summary>Answers</summary>

1. $(R/\gamma)^2 = (10/0.5)^2 = $ **400** updates. With every coordinate doubled $R$ becomes 20 and $\gamma$ becomes 1.0, so the bound is $(20/1)^2 = $ **400** again: the bound does not change when the whole space is scaled. (Scaling only the features and leaving the bias input at 1 is not the same: it changes $R$ and $\gamma$ by different factors.)
2. After $(2,1)$: $w = (1.0, 0.5)$, $b = 0.5$ (the score was 0, a mistake). After $(1,3)$: the score was $+3.0$ for a $-1$ point, a mistake, and $w = (0.5, -1.0)$, $b = 0$. After $(3,2)$: the score was $-0.5$ for a $+1$ point, a mistake, and $w = (2.0, 0.0)$, $b = 0.5$.
3. From $w = 0$, $b = 0$, every weight after $k$ updates is $\eta$ times what it is for $\eta = 1$ (induction: the update adds $\eta\,y\,\tilde{x}$ and the scores are $\eta$ times the old scores). A positive factor does not change the sign of $y z$, so the same points are mistakes in the same order. The program shows 4 mistakes for each rate and weights $(0.04,-0.02)$, $(4,-2)$ and $(400,-200)$: one line, three scales. This is not so for gradient descent, where the rate sets how far to go along a curved surface.
4. Without a bias every candidate line passes through $(0,0)$ and none of them separates these points: after 1000 passes the unit still makes 3 mistakes in the last pass and never stops. With a bias it stops, after **246** updates, at $w = (2,2)$, $b = -22$, the line $x_1 + x_2 = 11$. That count is large because the points are far from the origin compared with the gap between the classes, which makes $R/\gamma$ large; subtracting the mean from every point first makes the same unit stop after **2** updates.
</details>

---

## 7. Common Mistakes and Troubleshooting

### Anti-Pattern 1: No Bias Input

Without $b$ the boundary must pass through the origin. If the classes are separable only by a line that does not, the unit never converges (Exercise 4: 3 mistakes in the last of 1000 passes). Absorb the bias with an extra constant input, or keep a separate $b$ and update it too.

### Anti-Pattern 2: A Test That Cannot Start

Testing $y\,z < 0$ instead of $y\,z \le 0$ looks like the same rule. From $w = 0$, $b = 0$ every score is exactly 0, nothing is "wrong", and the program makes 0 updates in 1000 passes and ends at $w = (0,0)$. The same trap hides in a stopping rule such as "stop when accuracy is 100%" evaluated with a prediction that returns +1 at 0.

### Anti-Pattern 3: `while True` on Data Nobody Checked

Novikoff's theorem needs a margin. On noisy or overlapping data (versicolor and virginica above) the loop never ends. Cap the epochs, return the best weights seen (pocket), and report whether the run converged.

```python
import numpy as np


def fit_safe(X, y, max_epochs=1000):
    w, b = np.zeros(X.shape[1]), 0.0
    best = (len(X) + 1, w.copy(), b)
    for _ in range(max_epochs):
        for xi, yi in zip(X, y):
            if yi * (xi @ w + b) <= 0:
                w, b = w + yi * xi, b + yi
        wrong = int(np.sum(y * (X @ w + b) <= 0))
        if wrong < best[0]:
            best = (wrong, w.copy(), b)
        if wrong == 0:
            return w, b, True      # separated
    return best[1], best[2], False  # the pocket: the fewest training mistakes seen
```

---

## 8. Problems to Solve in the Code Editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Perceptron Trainer](/practice/code/nn00-00-perceptron-trainer/):** a class that runs Rosenblatt's rule, counts its updates and reports whether it converged.
- **[Novikoff Bound From a Separator](/practice/code/nn00-00-novikoff-bound/):** compute $R$, the margin of a given separator and the bound $(R/\gamma)^2$, or refuse a line that separates nothing.
- **[Pocket Perceptron](/practice/code/nn00-00-pocket-perceptron/):** keep the weights with the fewest mistakes on data that no line separates.

---

## 9. Operational Validation Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: A perceptron training job has run for an hour without finishing. What do you check, in order?</strong></summary>

First whether the data can be separated by a line at all: with noisy labels or overlapping classes the theorem gives no stopping guarantee, and the loop is working as designed (Iris versicolor and virginica: 200 epochs, never a clean pass). Then the bias (no bias input means a line through the origin), then the test (`<` against `<=` from zero weights), then the labels (they must be $\pm 1$). Put a cap on the epochs, return the best weights seen, and report `converged`.

</details>

### Checkpoint Quiz

1. What is the update rule, when does it fire, and what does it do to the score of the point it was made for?
2. What does the perceptron convergence theorem promise, and what does it assume?
3. What two numbers set the bound, and what happens to it when the margin halves?
4. Why does the perceptron never stop on versicolor against virginica, and what would you do about it?
5. Why can a unit with a step activation not be trained by gradient descent?

<details><summary>Answers</summary>

1. On a point with $y\,z \le 0$ it adds $y\,x$ to $w$ and $y$ to $b$. It raises $y z$ for that point by $\lVert x\rVert^2 + 1$, so the unit moves toward being right on it (and may spoil others).
2. If some hyperplane separates the classes with margin $\gamma > 0$ and every point has $\lVert\tilde{x}\rVert \le R$, the rule makes at most $(R/\gamma)^2$ mistakes in any order and then stops. It assumes a separating hyperplane exists; it says nothing about data that has none.
3. $R$ (the radius of the augmented data) and $\gamma$ (the margin of a separator). Halving the margin quadruples the bound.
4. No line separates them, so there is no margin and no guarantee: every pass makes mistakes (2 to 4 in the run above). Cap the epochs and keep the pocket, or switch to a smooth loss such as logistic regression.
5. The step is flat except at 0, so its derivative is 0 where it exists and the gradient of the loss is 0: nothing tells the weights which way to move.

</details>

For more practice, take the quiz set [The perceptron rule, margins and the mistake bound](/practice/quiz/nn00-00-perceptron-rule-and-margin/) (16 questions).

---

## 10. Interview Practice

> [!interview]
> Explain how the perceptron learns, and why you can be sure it stops on some datasets.

<details><summary>What a strong answer covers</summary>

- The unit predicts the sign of $z = w^\top x + b$. On a mistake it adds $y\,x$ to $w$ and $y$ to $b$; on a correct point it does nothing.
- The proof: the weights' component along a separating direction grows by at least $\gamma$ per mistake, their length by at most $R$ in squared terms. Linear against square-root growth forces $k \le (R/\gamma)^2$.
- The assumption (a margin exists) and the limits: the bound can be very loose (305 against a worst case of 23 on Iris setosa and versicolor) and says nothing about overlapping classes.

</details>

> [!interview]
> A perceptron-style classifier "never converges" on a new customer's data. What are the likely causes and what do you ship?

<details><summary>What a strong answer covers</summary>

- Most likely the classes are not linearly separable in the given features (label noise, a missing feature, an interaction such as XOR), so "no mistakes" can never fire. Check the code traps too: no bias, `<` against `<=`, labels not $\pm 1$, badly scaled features.
- Ship an epoch cap, the pocket (best weights seen), a `converged` flag, and consider a smooth loss (logistic regression).

</details>

> [!interview]
> Why did the move from step activations to smooth ones matter for deep learning?

<details><summary>What a strong answer covers</summary>

- A step has a zero derivative almost everywhere, so there is no gradient, and Rosenblatt's rule works only for one unit that sees its own mistake.
- A smooth activation gives a loss with a gradient for every weight, and the chain rule carries it through many layers (modules 05 and 06). Evidence: `torch.heaviside` has no derivative implemented, while `torch.sigmoid` backpropagates.

</details>

### Senior Drill: The Weights Are a Sum of Mistakes

**Question:** Show that after a run, $w = \sum_i \alpha_i\,y_i\,x_i$ and $b = \sum_i \alpha_i\,y_i$, where $\alpha_i$ is the number of times point $i$ caused an update, and use it on the four points of section 1.4. Why does this matter?

<details><summary>View Detailed Solution</summary>

Every update adds $y_i x_i$ to $w$ and $y_i$ to $b$ for the point that caused it, and nothing else changes the weights, so after the run each point has contributed $y_i x_i$ once per mistake: $w = \sum_i \alpha_i y_i x_i$ and $b = \sum_i \alpha_i y_i$. In section 1.4 every point caused exactly one update, so $\alpha = (1,1,1,1)$ and $w = (2,1) - (1,3) + (3,2) - (0,2) = (4,-2)$, $b = 1 - 1 + 1 - 1 = 0$: the weights the program printed.

It matters because the score of a new point, $z = \sum_i \alpha_i y_i\,(x_i \cdot x) + b$, uses the data only through dot products with the training points. Replace the dot product with a kernel and the same mistake-driven rule learns curved boundaries (the kernel perceptron), and a count of the points with $\alpha_i > 0$ tells you which examples the boundary depends on.

</details>

---

## Further Reading and Sources

- [Rosenblatt, "The Perceptron: A Probabilistic Model for Information Storage and Organization in the Brain", *Psychological Review* 65(6):386 to 408 (1958)](https://doi.org/10.1037/h0042519): the model and the learning idea (Crossref-confirmed record; the publisher's page refuses automated requests).
- [The Perceptron (Wikipedia)](https://en.wikipedia.org/wiki/Perceptron) and [Mark I Perceptron (Wikipedia)](https://en.wikipedia.org/wiki/Mark_I_Perceptron): the 1958 press report and its quotation, the machine's 400 photocells, 512 association units and 8 response units, and the dates of its assembly and demonstration, with their sources.
- [Olazaran, "A Sociological Study of the Official History of the Perceptrons Controversy", *Social Studies of Science* 26(3):611 to 659 (1996)](https://doi.org/10.1177/030631296026003005): a careful account of what was claimed, by whom and when (Crossref-confirmed record).
- [McCulloch and Pitts, "A Logical Calculus of the Ideas Immanent in Nervous Activity", *Bulletin of Mathematical Biophysics* 5:115 to 133 (1943)](https://doi.org/10.1007/BF02478259): the threshold unit of section 2.
- [Hebbian theory (Wikipedia)](https://en.wikipedia.org/wiki/Hebbian_theory): Hebb's 1949 statement, quoted from page 62 of *The Organization of Behavior*.
- [Azevedo and others, "Equal numbers of neuronal and nonneuronal cells make the human brain an isometrically scaled-up primate brain", *Journal of Comparative Neurology* 513(5):532 to 541 (2009)](https://doi.org/10.1002/cne.21974): the 86 billion neurons (Crossref-confirmed record).
- [Collins, "Convergence Proof for the Perceptron Algorithm" (Columbia University lecture notes)](https://www.cs.columbia.edu/~mcollins/courses/6998-2012/notes/perc.converge.pdf): the proof of section 3.2 in a form you can compare. Novikoff's original is "On convergence proofs on perceptrons", *Symposium on the Mathematical Theory of Automata* 12:615 to 622 (1962).
- [Fisher, "The Use of Multiple Measurements in Taxonomic Problems", *Annals of Eugenics* 7(2):179 to 188 (1936)](https://doi.org/10.1111/j.1469-1809.1936.tb02137.x) and the [UCI Iris dataset page](https://archive.ics.uci.edu/dataset/53/iris): the data of section 4 (Crossref-confirmed record).
- [`sklearn.linear_model.Perceptron`](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.Perceptron.html) and [`torch.heaviside`](https://pytorch.org/docs/stable/generated/torch.heaviside.html): the library routines of the workflows.

## Cheat Sheet

> [!cheatsheet] The perceptron
> ### The moves
> - Score $z = w^\top x + b$; predict $+1$ if $z > 0$, else $-1$.
> - Mistake when $y z \le 0$: $w \leftarrow w + \eta\,y\,x$, $b \leftarrow b + \eta\,y$. Labels must be $\pm 1$.
> - Loop over the data until a whole pass has no mistake; always cap the epochs.
> - $w$ is the normal of the boundary; distance of $x$ to it is $(w^\top x + b)/\lVert w \rVert$.
> - Weights are a sum of mistakes: $w = \sum_i \alpha_i y_i x_i$.
>
> ### Decide
> - Classes separable by a line with a margin: the rule stops after at most $(R/\gamma)^2$ mistakes.
> - Not separable, or you do not know: cap epochs, keep the pocket, report `converged`, or use a smooth loss (logistic regression).
> - Boundary away from the origin: use a bias (a constant extra input of 1).
> - Need gradients through the unit: replace the step with a smooth activation.
>
> ### Numbers worth remembering
> - Four points: 4 updates, then a clean pass; end at $w = (4,-2)$, $b = 0$.
> - Same four points: $R = 3.74$, $\gamma = 1.01$, bound 13.6, all 24 orders took 2 to 5.
> - Iris setosa and versicolor: 5 updates; bound 304.9; 200 orders took 2 to 23, median 7.
> - Iris versicolor and virginica: 200 epochs, 2 to 4 mistakes in every one.
> - The grid search of section 1.2: 9,261 settings for three dials.
>
> ### Traps
> - No bias: the line is forced through the origin.
> - `y * z < 0` from zero weights: nothing ever updates.
> - Labels 0 and 1 with the $y z$ test: class 0 never updates.
> - Hebb-style "always add" never stops and never repairs an error.
> - A step activation has no gradient: autograd cannot train it.
>
> ### Before you ship
> - [ ] Labels are $\pm 1$ and there is a bias.
> - [ ] The loop has an epoch cap and returns whether it converged.
> - [ ] You looked at whether the classes are separable at all.
> - [ ] Library defaults (shuffle, tolerance) are known, not assumed.

## Next

Continue to **[Module 01: Linear Separability, the XOR Problem, and Hidden Layers](../01-xor-problem-and-multi-layer-perceptrons/README.md)**, which shows exactly what a single unit cannot do, and how adding a hidden layer folds the space so that it can.

[← Previous Module](../README.md) | [Track Overview](../README.md) | [Next Module →](../01-xor-problem-and-multi-layer-perceptrons/README.md)
